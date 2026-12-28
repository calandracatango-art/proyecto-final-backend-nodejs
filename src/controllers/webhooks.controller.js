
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

    // Consultar directamente a Mercado Pago.
    const ordenMP = await orderClient.get({
      id: orderId
    });

    if (!ordenMP?.id || String(ordenMP.id) !== orderId) {
      console.error('La API de Mercado Pago devolvió otro ID');
      return res.sendStatus(409);
    }

    console.log('ORDEN CONSULTADA DIRECTAMENTE A MP:', {
      orderId: ordenMP.id,
      estado: ordenMP.status,
      detalle: ordenMP.status_detail,
      referenciaExterna: ordenMP.external_reference
    });

    // Buscar la orden local.
    const referencia = ordenMP.external_reference;

    if (!referencia) {
      console.error('La orden de Mercado Pago no tiene external_reference');
      return res.sendStatus(400);
    }

    const ordenFirestore = await adminDb
      .collection('ordenes')
      .doc(String(referencia))
      .get();

    if (!ordenFirestore.exists) {
      console.error('No se encontró la orden en Firestore:', referencia);
      return res.sendStatus(404);
    }

    const ordenLocal = ordenFirestore.data();

    // Verificar correspondencia de identificadores.
    if (
      String(ordenLocal.mercadoPago?.orderId) !== orderId
    ) {
      console.error('No coincide el ID de orden guardado en Firestore');

      return res.sendStatus(409);
    }

    const estadoMP = ordenMP.status;
    const detalleMP = ordenMP.status_detail || null;

    const actualizacion = {
      'mercadoPago.estado': estadoMP,
      'mercadoPago.estadoMP': estadoMP,
      'mercadoPago.statusDetail': detalleMP,
      'mercadoPago.actualizadoEn': FieldValue.serverTimestamp(),
      actualizadoEn: FieldValue.serverTimestamp()
    };

    // Comprobar acreditación.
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

    if (pagoAcreditado) {
      actualizacion.estado = 'pagada';

      actualizacion['mercadoPago.fechaAcreditacion'] =
        FieldValue.serverTimestamp();

    } else if (estadoMP === 'canceled') {
      actualizacion.estado = 'cancelada';
    }

    // Actualizar Firestore.
    await ordenFirestore.ref.update(actualizacion);

    console.log('WEBHOOK PROCESADO CORRECTAMENTE:', {
      ordenFirestore: ordenFirestore.id,
      ordenMercadoPago: orderId,
      estadoMP,
      detalleMP,
      pagoAcreditado,
      estadoInterno: actualizacion.estado || ordenLocal.estado
    });

    return res.sendStatus(200);

  } catch (error) {
    console.error('ERROR CONSULTANDO O PROCESANDO ORDEN MP:', {
      nombre: error.name,
      mensaje: error.message,
      status: error.status
    });

    return res.sendStatus(500);
  }
};


// =====================================================
// DIAGNÓSTICO TEMPORAL DE ORDEN EXISTENTE
// No modifica Firestore ni genera pagos.
// =====================================================

export const diagnosticarOrdenMP = async (req, res) => {
  try {
    const orderId = 'ORDTST01MAYQ28W2F7N8VVA6RR9BFSNT';

    const respuesta = await orderClient.get({
      id: orderId
    });

    console.log('DIAGNÓSTICO DE CONSULTA MP:', {
      id: respuesta.id,
      status: respuesta.status,
      status_detail: respuesta.status_detail,
      external_reference: respuesta.external_reference
    });

    return res.status(200).json({
      consultaExitosa: true,
      id: respuesta.id,
      status: respuesta.status,
      status_detail: respuesta.status_detail,
      external_reference: respuesta.external_reference,
      transactions: respuesta.transactions
    });

  } catch (error) {
    console.error('ERROR DIAGNÓSTICO MP:', {
      nombre: error.name,
      mensaje: error.message,
      status: error.status
    });

    return res.status(500).json({
      consultaExitosa: false,
      error: error.message,
      status: error.status
    });
  }
};
