
import { Order } from 'mercadopago';

import client from '../config/mercadopago.js';
import { adminDb } from '../config/firebase-admin.js';
import { FieldValue } from 'firebase-admin/firestore';

const orderClient = new Order(client);

// =====================================================
// WEBHOOK MERCADO PAGO
// =====================================================

export const recibirNotificacionMP = async (req, res) => {
  try {
    const dataId =
      req.query?.['data.id'] ||
      req.body?.data?.id;

    if (!dataId) {
      console.warn('Webhook recibido sin ID de orden');
      return res.sendStatus(400);
    }

    const orderId = String(dataId);

    // Consultar directamente la orden en Mercado Pago.
    const ordenMP = await orderClient.get({
      id: orderId
    });

    if (
      !ordenMP?.id ||
      String(ordenMP.id) !== orderId ||
      !ordenMP.external_reference
    ) {
      console.error('Datos de orden inválidos devueltos por MP');
      return res.sendStatus(409);
    }

    const referencia = String(ordenMP.external_reference);

    // Buscar la orden en Firestore.
    const ordenFirestore = await adminDb
      .collection('ordenes')
      .doc(referencia)
      .get();

    if (!ordenFirestore.exists) {
      console.error('No se encontró la orden en Firestore:', referencia);
      return res.sendStatus(404);
    }

    const ordenLocal = ordenFirestore.data();

    // Verificar que los identificadores coincidan.
    if (
      String(ordenLocal.mercadoPago?.orderId) !== orderId
    ) {
      console.error('No coincide el ID de Mercado Pago con Firestore');
      return res.sendStatus(409);
    }

    const estadoMP = ordenMP.status;
    const detalleMP = ordenMP.status_detail || null;
    const pagos = ordenMP.transactions?.payments || [];

    const pagoAcreditado =
      estadoMP === 'processed' &&
      (
        detalleMP === 'accredited' ||
        pagos.some(
          pago =>
            pago.status === 'processed' &&
            pago.status_detail === 'accredited'
        )
      );

    const actualizacion = {
      'mercadoPago.estado': estadoMP,
      'mercadoPago.estadoMP': estadoMP,
      'mercadoPago.statusDetail': detalleMP,
      'mercadoPago.actualizadoEn': FieldValue.serverTimestamp(),
      actualizadoEn: FieldValue.serverTimestamp()
    };

    if (pagoAcreditado) {
      actualizacion.estado = 'pagada';
      actualizacion['mercadoPago.fechaAcreditacion'] =
        FieldValue.serverTimestamp();

    } else if (estadoMP === 'canceled') {
      actualizacion.estado = 'cancelada';
    }

    await ordenFirestore.ref.update(actualizacion);

    console.log('WEBHOOK PROCESADO CORRECTAMENTE:', {
      ordenFirestore: referencia,
      ordenMercadoPago: orderId,
      estadoMP,
      detalleMP,
      pagoAcreditado,
      estadoInterno: actualizacion.estado || ordenLocal.estado
    });

    return res.sendStatus(200);

  } catch (error) {
    console.error('ERROR PROCESANDO WEBHOOK:', {
      nombre: error.name,
      mensaje: error.message,
      status: error.status
    });

    return res.sendStatus(500);
  }
};


// =====================================================
// DIAGNÓSTICO Y RECONCILIACIÓN DE ORDEN EXISTENTE
// =====================================================

export const diagnosticarOrdenMP = async (req, res) => {
  try {
    // Orden que ya fue pagada y acreditada.
    const orderId = 'ORDTST01MAYQ28W2F7N8VVA6RR9BFSNT';

    // Consultar directamente Mercado Pago.
    const ordenMP = await orderClient.get({
      id: orderId
    });

    if (
      !ordenMP?.id ||
      String(ordenMP.id) !== orderId ||
      !ordenMP.external_reference
    ) {
      return res.status(409).json({
        actualizado: false,
        mensaje: 'Los datos de Mercado Pago no coinciden.'
      });
    }

    const referencia = String(ordenMP.external_reference);

    // Buscar la orden existente en Firestore.
    const ordenFirestore = await adminDb
      .collection('ordenes')
      .doc(referencia)
      .get();

    if (!ordenFirestore.exists) {
      return res.status(404).json({
        actualizado: false,
        mensaje: 'No se encontró la orden en Firestore.'
      });
    }

    const ordenLocal = ordenFirestore.data();

    // Comprobar correspondencia de IDs.
    if (
      String(ordenLocal.mercadoPago?.orderId) !== orderId
    ) {
      return res.status(409).json({
        actualizado: false,
        mensaje: 'El ID de Mercado Pago no coincide con Firestore.'
      });
    }

    const pagos = ordenMP.transactions?.payments || [];

    const pagoAcreditado =
      ordenMP.status === 'processed' &&
      (
        ordenMP.status_detail === 'accredited' ||
        pagos.some(
          pago =>
            pago.status === 'processed' &&
            pago.status_detail === 'accredited'
        )
      );

    if (!pagoAcreditado) {
      return res.status(409).json({
        actualizado: false,
        mensaje: 'Mercado Pago no confirma el pago acreditado.'
      });
    }

    // Actualizar Firestore.
    await ordenFirestore.ref.update({
      estado: 'pagada',
      'mercadoPago.estado': ordenMP.status,
      'mercadoPago.estadoMP': ordenMP.status,
      'mercadoPago.statusDetail': ordenMP.status_detail,
      'mercadoPago.fechaAcreditacion':
        FieldValue.serverTimestamp(),
      'mercadoPago.actualizadoEn':
        FieldValue.serverTimestamp(),
      actualizadoEn: FieldValue.serverTimestamp()
    });

    console.log('ORDEN RECONCILIADA CORRECTAMENTE:', {
      ordenFirestore: referencia,
      ordenMercadoPago: orderId,
      estado: 'pagada'
    });

    return res.status(200).json({
      actualizado: true,
      estado: 'pagada',
      ordenFirestore: referencia,
      ordenMercadoPago: orderId,
      importe: pagos[0]?.paid_amount
    });

  } catch (error) {
    console.error('ERROR AL RECONCILIAR ORDEN:', {
      nombre: error.name,
      mensaje: error.message,
      status: error.status
    });

    return res.status(500).json({
      actualizado: false,
      error: error.message
    });
  }
};
