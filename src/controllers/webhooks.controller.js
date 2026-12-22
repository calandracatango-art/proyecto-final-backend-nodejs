
import {
  WebhookSignatureValidator,
  InvalidWebhookSignatureError
} from 'mercadopago';

import { adminDb } from '../config/firebase-admin.js';
import { FieldValue } from 'firebase-admin/firestore';

export const recibirNotificacionMP = async (req, res) => {
  try {
    // 1. Obtener la firma secreta configurada en el entorno
    const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;

    if (!secret) {
      console.error('Falta configurar MERCADOPAGO_WEBHOOK_SECRET');

      return res.status(500).json({
        error: 'Configuración del webhook incompleta'
      });
    }

    // 2. Obtener los datos enviados por Mercado Pago
    const xSignature = req.headers['x-signature'];
    const xRequestId = req.headers['x-request-id'];

    // Mercado Pago envía el ID en data.id
    const dataId = req.query['data.id'];

    if (!xSignature || !xRequestId || !dataId) {
      return res.status(400).json({
        error: 'Faltan datos para validar la notificación'
      });
    }

    // 3. Validar la autenticidad de la notificación
    WebhookSignatureValidator.validate({
      xSignature,
      xRequestId,
      dataId,
      secret,
      toleranceSeconds: 300
    });

    // 4. Consultar la orden directamente en Mercado Pago
    const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;

    if (!accessToken) {
      console.error('Falta configurar MERCADOPAGO_ACCESS_TOKEN');

      return res.status(500).json({
        error: 'Configuración de pagos incompleta'
      });
    }

    const respuesta = await fetch(
      `https://api.mercadopago.com/v1/orders/${encodeURIComponent(dataId)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`
        }
      }
    );

    if (!respuesta.ok) {
      console.error(
        'Error al consultar la orden en Mercado Pago:',
        respuesta.status
      );

      return res.status(502).json({
        error: 'No se pudo verificar la orden en Mercado Pago'
      });
    }

    const ordenMP = await respuesta.json();

    // 5. Recuperar la referencia de nuestra orden en Firestore
    const referencia = ordenMP.external_reference;

    if (!referencia) {
      return res.status(400).json({
        error: 'La orden no tiene referencia externa'
      });
    }

    const ordenRef = adminDb
      .collection('ordenes')
      .doc(referencia);

    const ordenSnapshot = await ordenRef.get();

    if (!ordenSnapshot.exists) {
      return res.status(404).json({
        error: 'No se encontró la orden en Firestore'
      });
    }

    const ordenLocal = ordenSnapshot.data();

    // 6. Comprobar que la orden consultada sea la que creamos
    if (ordenLocal.mercadoPago?.orderId !== ordenMP.id) {
      console.error('No coincide el ID de la orden de Mercado Pago');

      return res.status(409).json({
        error: 'La referencia de la orden no coincide'
      });
    }

    // 7. Comprobar si el pago está acreditado
    const pagos = ordenMP.transactions?.payments || [];

    const pagoAcreditado =
      ordenMP.status === 'processed' &&
      ordenMP.status_detail === 'accredited' &&
      pagos.some(
        (pago) =>
          pago.status === 'processed' &&
          pago.status_detail === 'accredited'
      );

    // 8. Preparar actualización de los datos de Mercado Pago
    const actualizacion = {
      'mercadoPago.estadoMP': ordenMP.status,
      'mercadoPago.statusDetail': ordenMP.status_detail || null,
      'mercadoPago.actualizadoEn': FieldValue.serverTimestamp()
    };

    // 9. Marcar como pagada únicamente si MP confirma la acreditación
    // Nunca volver a cambiar una orden pagada a pendiente.
    if (pagoAcreditado && ordenLocal.estado !== 'pagada') {
      actualizacion.estado = 'pagada';
    }

    // 10. Guardar los cambios en Firestore
    await ordenRef.update(actualizacion);

    console.log(
      `Webhook procesado. Orden: ${referencia}. Estado MP: ${ordenMP.status}`
    );

    return res.status(200).json({
      mensaje: 'Notificación procesada correctamente'
    });

  } catch (error) {
    // Firma inválida
    if (error instanceof InvalidWebhookSignatureError) {
      console.error('Firma de notificación inválida');

      return res.status(401).json({
        error: 'Firma de notificación inválida'
      });
    }

    console.error(
      'Error al procesar webhook:',
      error.message
    );

    return res.status(500).json({
      error: 'No se pudo procesar la notificación'
    });
  }
};
