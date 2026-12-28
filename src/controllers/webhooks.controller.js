
import {
  WebhookSignatureValidator,
  InvalidWebhookSignatureError
} from 'mercadopago';

import { adminDb } from '../config/firebase-admin.js';
import { FieldValue } from 'firebase-admin/firestore';

export const recibirNotificacionMP = async (req, res) => {
  try {
    // 1. Identificar la notificación.
    const tipo = req.body?.type || req.query?.type;
    const accion = req.body?.action;

    if (
      (tipo && tipo !== 'order') ||
      (accion && !accion.startsWith('order.'))
    ) {
      return res.sendStatus(200);
    }

    // 2. Mercado Pago envía data.id como parámetro de consulta.
    const dataId = req.query?.['data.id'];

    if (!dataId) {
      console.warn('Webhook recibido sin data.id');
      return res.sendStatus(400);
    }

    // 3. Obtener la clave secreta.
    const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;

    if (!secret) {
      console.error('Falta MERCADOPAGO_WEBHOOK_SECRET');
      return res.sendStatus(500);
    }

    // 4. Validar la firma.
    const xSignature = req.headers['x-signature'];
    const xRequestId = req.headers['x-request-id'];

    if (!xSignature || !xRequestId) {
      console.warn('Faltan encabezados de firma');
      return res.sendStatus(400);
    }

    try {
      WebhookSignatureValidator.validate({
        xSignature,
        xRequestId,
        dataId: String(dataId),
        secret
      });
    } catch (error) {
      if (error instanceof InvalidWebhookSignatureError) {
        console.error('Firma de webhook inválida');
        return res.sendStatus(401);
      }

      throw error;
    }

    // 5. Utilizar los datos de la notificación validada.
    const datosOrden = req.body?.data;

    if (
      !datosOrden?.id ||
      String(datosOrden.id) !== String(dataId)
    ) {
      console.error('El ID del cuerpo no coincide con data.id');
      return res.sendStatus(400);
    }

    const estadoMP = datosOrden.status;
    const detalleMP = datosOrden.status_detail || null;

    if (!estadoMP) {
      console.warn('Notificación sin estado de orden');
      return res.sendStatus(200);
    }

    // 6. Localizar nuestra orden en Firestore.
    const ordenesCollection = adminDb.collection('ordenes');

    let ordenSnapshot;

    const referencia = datosOrden.external_reference;

    if (referencia) {
      ordenSnapshot = await ordenesCollection.doc(
        String(referencia)
      ).get();
    }

    // Alternativa: buscar por ID de orden de Mercado Pago.
    if (!ordenSnapshot?.exists) {
      const resultado = await ordenesCollection
        .where('mercadoPago.orderId', '==', String(dataId))
        .limit(1)
        .get();

      if (!resultado.empty) {
        ordenSnapshot = resultado.docs[0];
      }
    }

    if (!ordenSnapshot?.exists) {
      console.error('No se encontró la orden en Firestore:', dataId);
      return res.sendStatus(404);
    }

    const ordenLocal = ordenSnapshot.data();

    // 7. Verificar que coincidan los identificadores.
    if (
      String(ordenLocal.mercadoPago?.orderId) !==
      String(dataId)
    ) {
      console.error('No coincide el ID de Mercado Pago');
      return res.sendStatus(409);
    }

    // 8. Preparar actualización.
    const actualizacion = {
      'mercadoPago.estado': estadoMP,
      'mercadoPago.estadoMP': estadoMP,
      'mercadoPago.statusDetail': detalleMP,
      'mercadoPago.actualizadoEn': FieldValue.serverTimestamp(),
      actualizadoEn: FieldValue.serverTimestamp()
    };

    // 9. Actualizar el estado interno.
    if (ordenLocal.estado === 'pagada') {
      actualizacion.estado = 'pagada';

    } else if (
      estadoMP === 'processed' &&
      detalleMP === 'accredited'
    ) {
      actualizacion.estado = 'pagada';

      actualizacion['mercadoPago.fechaAcreditacion'] =
        FieldValue.serverTimestamp();

    } else if (estadoMP === 'canceled') {
      actualizacion.estado = 'cancelada';
    }

    // 10. Guardar en Firestore.
    await ordenSnapshot.ref.update(actualizacion);

    console.log('Webhook procesado correctamente:', {
      ordenFirestore: ordenSnapshot.id,
      ordenMercadoPago: dataId,
      estadoMP,
      detalleMP,
      estadoInterno: actualizacion.estado || ordenLocal.estado
    });

    return res.sendStatus(200);

  } catch (error) {
    console.error('Error procesando webhook:', {
      nombre: error.name,
      mensaje: error.message
    });

    return res.sendStatus(500);
  }
};
