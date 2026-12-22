
import { adminDb } from '../config/firebase-admin.js';
import { FieldValue } from 'firebase-admin/firestore';

const ordersCollection = adminDb.collection('ordenes');
const servicesCollection = adminDb.collection('servicios');

// Obtener servicios reales de Firestore por sus IDs
export const getServicesByIdsModel = async (ids) => {
  const services = [];

  for (const id of ids) {
    const snapshot = await servicesCollection.doc(id).get();

    if (!snapshot.exists) {
      return null;
    }

    services.push({
      ...snapshot.data(),
      id: snapshot.id
    });
  }

  return services;
};

// Crear una orden en Firestore
export const createOrderModel = async (orderData) => {
  const docRef = await ordersCollection.add({
    ...orderData,
    date: FieldValue.serverTimestamp()
  });

  return {
    id: docRef.id,
    ...orderData
  };
};

// Actualizar una orden con los datos del pago de Mercado Pago
export const updateOrderPaymentModel = async (orderId, paymentData) => {
  await ordersCollection.doc(orderId).update({
    mercadoPago: {
      orderId: paymentData.id,
      checkoutUrl: paymentData.checkoutUrl,
      estado: paymentData.estado
    },
    estado: 'pendiente_pago'
  });

  return {
    id: orderId,
    mercadoPago: paymentData,
    estado: 'pendiente_pago'
  };
};
