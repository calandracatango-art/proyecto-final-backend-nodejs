
import {
  Order,
  WebhookSignatureValidator,
  InvalidWebhookSignatureError
} from 'mercadopago';

import client from '../config/mercadopago.js';
import { adminDb } from '../config/firebase-admin.js';
import { FieldValue } from 'firebase-admin/firestore';

const orderClient = new Order(client);

// =====================================================
// WEBHOOK MERCADO PAGO
// =====================================================

export const recibirNotificacionMP = async (req, res) => {
  try {
    // 1. Verificar que exista la clave secreta.
    const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;

    if (!secret) {
      console.error(
        'ERROR: falta MERCADOPAGO_WEBHOOK_SECRET en el servidor'
      );
      return res.sendStatus(500);
    }

    // 2. Obtener los datos originales de la notificación.
    const xSignature = req.headers['x-signature'];
    const xRequestId = req.headers['x-request-id'];
    const dataId = req.query?.['data.id'];

    if (
      typeof xSignature !== 'string' ||
      typeof xRequestId !== 'string' ||
      typeof dataId !== 'string'
    ) {
      console.warn('Webhook rechazado: faltan datos de firma');
      return res.sendStatus(401);
    }

    // 3. Validar la firma criptográfica de Mercado Pago.
    try {
      WebhookSignatureValidator.validate({
        xSignature,
        xRequestId,
        dataId: dataId.toLowerCase(),
        secret,
        toleranceSeconds: 300
      });

    } catch (error) {
      if (error instanceof InvalidWebhookSignatureError) {
        console.error(
          'WEBHOOK RECHAZADO: firma de Mercado Pago inválida'
        );
        return res.sendStatus(401);
      }

      throw error;
    }

    console.log('FIRMA DE MERCADO PAGO VALIDADA');

    // 4. Consultar la orden directamente en Mercado Pago.
    const orderId = dataId;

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

    // 5. Buscar la orden en Firestore.
    const ordenFirestore = await adminDb
      .collection('ordenes')
      .doc(referencia)
      .get();

    if (!ordenFirestore.exists) {
      console.error(
        'No se encontró la orden en Firestore:',
        referencia
      );
      return res.sendStatus(404);
    }

    const ordenLocal = ordenFirestore.data();

    // 6. Verificar que los identificadores coincidan.
    if (
      String(ordenLocal.mercadoPago?.orderId) !== orderId
    ) {
      console.error(
        'No coincide el ID de Mercado Pago con Firestore'
      );
      return res.sendStatus(409);
    }

    // 7. Comprobar el estado real del pago.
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
      'mercadoPago.actualizadoEn':
        FieldValue.serverTimestamp(),
      actualizadoEn: FieldValue.serverTimestamp()
    };

    if (pagoAcreditado) {
      actualizacion.estado = 'pagada';
      actualizacion['mercadoPago.fechaAcreditacion'] =
        FieldValue.serverTimestamp();

    } else if (estadoMP === 'canceled') {
      actualizacion.estado = 'cancelada';
    }

    // 8. Actualizar Firestore.
    await ordenFirestore.ref.update(actualizacion);

    console.log('WEBHOOK PROCESADO CORRECTAMENTE:', {
      ordenFirestore: referencia,
      ordenMercadoPago: orderId,
      firmaValidada: true,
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
