
import {
  WebhookSignatureValidator,
  InvalidWebhookSignatureError
} from 'mercadopago';

import { createHmac, timingSafeEqual } from 'node:crypto';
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

    const dataId = req.query?.['data.id'];

    if (!dataId) {
      console.warn('Webhook recibido sin data.id');
      return res.sendStatus(400);
    }

    // 2. Obtener el secreto.
    const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;

    if (!secret) {
      console.error('Falta MERCADOPAGO_WEBHOOK_SECRET');
      return res.sendStatus(500);
    }

    // 3. Obtener los encabezados.
    const xSignature = req.headers['x-signature'];
    const xRequestId = req.headers['x-request-id'];

    if (!xSignature || !xRequestId) {
      console.warn('Faltan encabezados de firma:', {
        tieneSignature: Boolean(xSignature),
        tieneRequestId: Boolean(xRequestId)
      });

      return res.sendStatus(400);
    }

    // 4. Normalizar el ID para validar la firma.
    const dataIdFirma = String(dataId).toLowerCase();
    const secretoLimpio = secret.trim();

    const partes = Object.fromEntries(
      String(xSignature)
        .split(',')
        .map(parte => parte.trim().split('='))
    );

    const ts = partes.ts;
    const v1 = partes.v1;

    if (!ts || !v1) {
      console.error('Formato de firma incompleto');
      return res.sendStatus(401);
    }

    // 5. Diagnóstico manual HMAC-SHA256.
    const manifest =
      `id:${dataIdFirma};request-id:${xRequestId};ts:${ts};`;

    const firmaCalculada = createHmac('sha256', secretoLimpio)
      .update(manifest)
      .digest('hex');

    const firmaRecibidaValida =
      /^[a-f0-9]{64}$/i.test(v1);

    const coincideFirma =
      firmaRecibidaValida &&
      timingSafeEqual(
        Buffer.from(firmaCalculada, 'hex'),
        Buffer.from(v1, 'hex')
      );

    console.log('DIAGNÓSTICO DE FIRMA MP:', {
      tieneDataId: Boolean(dataId),
      tieneRequestId: Boolean(xRequestId),
      tieneTimestamp: Boolean(ts),
      tieneV1: Boolean(v1),
      firmaRecibidaValida,
      coincideFirma,
      idNormalizado: dataIdFirma !== String(dataId),
      secretoConEspaciosExternos: secretoLimpio !== secret
    });

    // 6. Validación oficial del SDK.
    try {
      WebhookSignatureValidator.validate({
        xSignature,
        xRequestId,
        dataId: dataIdFirma,
        secret: secretoLimpio
      });

    } catch (error) {
      console.error('ERROR DE VALIDACIÓN MP:', {
        nombre: error.name,
        mensaje: error.message,
        coincideFirmaManual: coincideFirma
      });

      if (error instanceof InvalidWebhookSignatureError) {
        return res.sendStatus(401);
      }

      throw error;
    }

    // 7. Procesar los datos de la orden.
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

    // 8. Buscar la orden en Firestore.
    const ordenesCollection = adminDb.collection('ordenes');

    let ordenSnapshot;
    const referencia = datosOrden.external_reference;

    if (referencia) {
      ordenSnapshot = await ordenesCollection
        .doc(String(referencia))
        .get();
    }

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

    // 9. Verificar el identificador original.
    if (
      String(ordenLocal.mercadoPago?.orderId) !==
      String(dataId)
    ) {
      console.error('No coincide el ID de Mercado Pago');
      return res.sendStatus(409);
    }

    // 10. Preparar actualización.
    const actualizacion = {
      'mercadoPago.estado': estadoMP,
      'mercadoPago.estadoMP': estadoMP,
      'mercadoPago.statusDetail': detalleMP,
      'mercadoPago.actualizadoEn': FieldValue.serverTimestamp(),
      actualizadoEn: FieldValue.serverTimestamp()
    };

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

    // 11. Guardar en Firestore.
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
