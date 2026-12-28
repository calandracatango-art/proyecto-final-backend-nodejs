
import { Order } from 'mercadopago';

import client from '../config/mercadopago.js';
import { adminDb } from '../config/firebase-admin.js';
import { FieldValue } from 'firebase-admin/firestore';

const orderClient = new Order(client);

export const recibirNotificacionMP = async (req, res) => {
  try {
    // 1. Identificar la orden notificada.
    const dataId =
      req.query?.['data.id'] ||
      req.body?.data?.id;

    if (!dataId) {
      console.warn('Webhook recibido sin ID de orden');
      return res.sendStatus(400);
    }

    const orderId = String(dataId);

    // 2. Consultar la orden directamente a Mercado Pago.
    // No dependemos de la firma del webhook para confirmar el pago.
    const respuestaMP = await orderClient.get({
      id: orderId
    });

    const ordenMP = respuestaMP;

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

    // 3. Buscar nuestra orden usando la referencia devuelta
    // por la API autenticada de Mercado Pago.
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

    // 4. Comprobar que la orden de Mercado Pago corresponde
    // a la orden guardada en nuestro sistema.
    if (
      String(ordenLocal.mercadoPago?.orderId) !== orderId
    ) {
      console.error('No coincide el ID de orden guardado en Firestore', {
        firestore: ordenLocal.mercadoPago?.orderId,
        mercadoPago: orderId
      });

      return res.sendStatus(409);
    }

    // 5. Preparar actualización.
    const estadoMP = ordenMP.status;
    const detalleMP = ordenMP.status_detail || null;

    const actualizacion = {
      'mercadoPago.estado': estadoMP,
      'mercadoPago.estadoMP': estadoMP,
      'mercadoPago.statusDetail': detalleMP,
      'mercadoPago.actualizadoEn': FieldValue.serverTimestamp(),
      actualizadoEn: FieldValue.serverTimestamp()
    };

    // 6. Marcar pagada únicamente cuando Mercado Pago
    // confirma que la orden fue procesada y acreditada.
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

    // 7. Guardar los datos verificados.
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
