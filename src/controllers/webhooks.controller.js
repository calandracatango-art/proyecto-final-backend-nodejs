
import {
  Order,
  WebhookSignatureValidator,
  InvalidWebhookSignatureError
} from 'mercadopago';

import client from '../config/mercadopago.js';
import { adminDb } from '../config/firebase-admin.js';
import { FieldValue } from 'firebase-admin/firestore';

const orderClient = new Order(client);

export const recibirNotificacionMP = async (req, res) => {
  try {
    // 1. Identificar el tipo de notificación y la orden.
    const tipo = req.body?.type || req.query?.type;

    const dataId =
      req.query?.['data.id'] ||
      req.body?.data?.id;

    // Ignorar notificaciones que no correspondan a Orders.
    if (tipo && tipo !== 'order') {
      return res.sendStatus(200);
    }

    if (!dataId) {
      console.warn('Notificación recibida sin ID de orden');
      return res.sendStatus(400);
    }

    // 2. Obtener la clave secreta del webhook.
    const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;

    if (!secret) {
      console.error('Falta configurar MERCADOPAGO_WEBHOOK_SECRET');
      return res.sendStatus(500);
    }

    // 3. Obtener encabezados de seguridad.
    const xSignature = req.headers['x-signature'];
    const xRequestId = req.headers['x-request-id'];

    if (!xSignature || !xRequestId) {
      console.warn('Faltan encabezados de validación');
      return res.sendStatus(400);
    }

    // 4. Validar firma de Mercado Pago.
    try {
      WebhookSignatureValidator.validate({
        xSignature,
        xRequestId,
        dataId: String(dataId),
        secret
      });
    } catch (error) {
      if (error instanceof InvalidWebhookSignatureError) {
        console.error('Firma de notificación inválida');
        return res.sendStatus(401);
      }

      throw error;
    }

    // 5. Consultar la orden directamente en Mercado Pago.
    const ordenMP = await orderClient.get({
      id: String(dataId)
    });

    if (!ordenMP?.id || !ordenMP?.external_reference) {
      console.error(
        'La orden de Mercado Pago no tiene los datos esperados'
      );
      return res.sendStatus(422);
    }

    // 6. Recuperar nuestra orden de Firestore.
    const referencia = String(ordenMP.external_reference);

    const ordenRef = adminDb
      .collection('ordenes')
      .doc(referencia);

    const ordenSnapshot = await ordenRef.get();

    if (!ordenSnapshot.exists) {
      console.error('No existe la orden en Firestore:', referencia);
      return res.sendStatus(404);
    }

    const ordenLocal = ordenSnapshot.data();

    // 7. Comprobar que ambas órdenes coincidan.
    if (
      String(ordenLocal.mercadoPago?.orderId) !==
      String(ordenMP.id)
    ) {
      console.error(
        'No coincide el ID de la orden de Mercado Pago'
      );

      return res.sendStatus(409);
    }

    // 8. Determinar el estado real informado por Mercado Pago.
    const estadoMP = ordenMP.status || 'unknown';
    const detalleMP = ordenMP.status_detail || null;

    // Verificar también la transacción de pago.
    const pagos = ordenMP.transactions?.payments || [];

    const pagoAcreditado =
      estadoMP === 'processed' &&
      detalleMP === 'accredited' &&
      pagos.some(
        (pago) =>
          pago.status === 'processed' &&
          pago.status_detail === 'accredited'
      );

    const pagoCancelado = estadoMP === 'canceled';

    // 9. Preparar actualización de Firestore.
    const actualizacion = {
      'mercadoPago.estado': estadoMP,
      'mercadoPago.estadoMP': estadoMP,
      'mercadoPago.statusDetail': detalleMP,
      'mercadoPago.actualizadoEn':
        FieldValue.serverTimestamp(),
      actualizadoEn: FieldValue.serverTimestamp()
    };

    // Una orden pagada nunca vuelve a un estado anterior.
    if (ordenLocal.estado === 'pagada') {
      // Mantener el estado interno pagado.
      actualizacion.estado = 'pagada';

    } else if (pagoAcreditado) {
      actualizacion.estado = 'pagada';
      actualizacion['mercadoPago.fechaAcreditacion'] =
        FieldValue.serverTimestamp();

    } else if (pagoCancelado) {
      actualizacion.estado = 'cancelada';
    }

    // 10. Guardar los cambios.
    await ordenRef.update(actualizacion);

    console.log('Webhook procesado correctamente:', {
      ordenFirestore: referencia,
      ordenMercadoPago: ordenMP.id,
      estadoMP,
      detalleMP,
      estadoInterno: actualizacion.estado || ordenLocal.estado
    });

    return res.sendStatus(200);

  } catch (error) {
    console.error(
      'Error al procesar webhook de Mercado Pago:',
      error.message
    );

    return res.sendStatus(500);
  }
};
