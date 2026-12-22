
import { createOrderService } from '../services/orders.service.js';
import { crearOrdenPagoMP } from '../services/mercadopago.service.js';
import { updateOrderPaymentModel } from '../models/orders.model.js';

export const createOrder = async (req, res) => {
  let nuevaOrden;

  try {
    // 1. Crear y guardar la orden en Firestore
    nuevaOrden = await createOrderService(req.body);

    // 2. Crear el checkout en Mercado Pago
    const pagoMP = await crearOrdenPagoMP(nuevaOrden);

    // 3. Guardar los datos del pago en Firestore
    const ordenActualizada = await updateOrderPaymentModel(
      nuevaOrden.id,
      pagoMP
    );

    // 4. Responder al frontend
    return res.status(201).json({
      mensaje: 'Orden y checkout creados correctamente',
      orden: ordenActualizada,
      checkoutUrl: pagoMP.checkoutUrl
    });

  } catch (error) {
    console.error('Error al crear orden:', error.message);

    if (error.message.startsWith('VALIDATION_ERROR:')) {
      return res.status(400).json({
        error: error.message.replace('VALIDATION_ERROR: ', '')
      });
    }

    if (error.message.startsWith('NOT_FOUND:')) {
      return res.status(404).json({
        error: error.message.replace('NOT_FOUND: ', '')
      });
    }

    if (error.message === 'PAYMENT_CREATION_ERROR') {
      return res.status(502).json({
        error: 'La orden se guardó, pero no se pudo iniciar el pago.',
        ordenId: nuevaOrden?.id
      });
    }

    return res.status(500).json({
      error: 'No se pudo crear la orden'
    });
  }
};
