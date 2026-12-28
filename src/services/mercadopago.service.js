
import { randomUUID } from 'node:crypto';
import { Order } from 'mercadopago';
import client from '../config/mercadopago.js';

const orderClient = new Order(client);

export const crearOrdenPagoMP = async (orden) => {
  try {
    const respuesta = await orderClient.create({
      body: {
        type: 'online',
        total_amount: Number(orden.total).toFixed(2),
        external_reference: orden.id,
        processing_mode: 'manual',
        capture_mode: 'automatic_async',

        payer: {
          email: orden.comprador.email,
          first_name: orden.comprador.nombre
        },

        items: orden.items.map((item) => ({
          title: item.nombre,
          quantity: item.cantidad,
          unit_price: Number(item.precio).toFixed(2)
        })),

        config: {
          online: {
            callback_url:
              'https://radiant-cendol-5ba04e.netlify.app/cursos',

            success_url:
              'https://radiant-cendol-5ba04e.netlify.app/pago/exito',

            failure_url:
              'https://radiant-cendol-5ba04e.netlify.app/pago/error',

            pending_url:
              'https://radiant-cendol-5ba04e.netlify.app/pago/pendiente',

            auto_return: 'approved'
          }
        }
      },

      requestOptions: {
        idempotencyKey: randomUUID()
      }
    });

    return {
      id: respuesta.id,
      checkoutUrl: respuesta.checkout_url,
      estado: respuesta.status
    };

  } catch (error) {
    console.error(
      'Error al crear orden en Mercado Pago:',
      error.message
    );

    throw new Error('PAYMENT_CREATION_ERROR');
  }
};
