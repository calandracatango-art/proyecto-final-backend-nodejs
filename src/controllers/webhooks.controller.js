
import {
  WebhookSignatureValidator,
  InvalidWebhookSignatureError
} from 'mercadopago';

import { adminDb } from '../config/firebase-admin.js';
import { FieldValue } from 'firebase-admin/firestore';

export const recibirNotificacionMP = async (req, res) => {
  try {
    // 1. Obtener la clave secreta del webhook
    const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;

    if (!secret) {
      console.error('Falta configurar MERCADOPAGO_WEBHOOK_SECRET');
      return res.status(500).json({
        error: 'Configuración del webhook incompleta'
      });
    }

    // 2. Obtener los datos de la notificación
    const xSignature = req.headers['x-signature'];
    const xRequestId = req.headers['x-request-id'];
    const dataId = req.query['data.id'];

    if (!xSignature || !xRequestId || !dataId) {
      console.warn('Notificación incompleta recibida');
      return res.status(400).json({
        error: 'Faltan datos para validar la notificación'
      });
    }

    // 3. Validar la firma de Mercado Pago
    WebhookSignatureValidator.validate({
      xSignature,
      xRequestId,
      dataId,
      secret
    });

    // 4. Obtener el Access Token
    const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN;

    if (!accessToken) {
      console.error('Falta configurar MERCADOPAGO_ACCESS_TOKEN');
      return res.status(500).json({
        error: 'Configuración de pagos incompleta'
      });
    }

    // 5. Consultar la orden directamente en Mercado Pago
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

    // 6. Recuperar la referencia de nuestra orden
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

    // 7. Comprobar que coincidan ambas órdenes
    if (ordenLocal.mercadoPago?.orderId !== ordenMP.id) {
      console.error('No coincide el ID de la orden de Mercado Pago');

      return res.status(409).json({
        error: 'La referencia de la orden no coincide'
      });
    }

    // 8. Comprobar que el pago esté acreditado
    const pagos = ordenMP.transactions?.payments || [];

    const pagoAcreditado =
      ordenMP.status === 'processed' &&
      ordenMP.status_detail === 'accredited' &&
      pagos.some(
        (pago) =>
          pago.status === 'processed' &&
          pago.status_detail === 'accredited'
      );

    // 9. Preparar actualización de Firestore
    const actualizacion = {
      'mercadoPago.estadoMP': ordenMP.status,
      'mercadoPago.statusDetail': ordenMP.status_detail || null,
      'mercadoPago.actualizadoEn': FieldValue.serverTimestamp()
    };

    // Solo marcar como pagada si Mercado Pago confirma la acreditación
    if (pagoAcreditado && ordenLocal.estado !== 'pagada') {
      actualizacion.estado = 'pagada';
    }

    // 10. Guardar los cambios
    await ordenRef.update(actualizacion);

    console.log(
      `Webhook procesado correctamente. Orden: ${referencia}. Estado: ${ordenMP.status}`
    );

    return res.status(200).json({
      mensaje: 'Notificación procesada correctamente'
    });

  } catch (error) {
    if (error instanceof InvalidWebhookSignatureError) {
      console.error('Firma de notificación inválida');

      return res.status(401).json({
        error: 'Firma de notificación inválida'
      });
    }

    console.error('Error al procesar webhook:', error.message);

    return res.status(500).json({
      error: 'No se pudo procesar la notificación'
    });
  }
};
