
import { adminDb } from '../config/firebase-admin.js';

const servicesCollection = adminDb.collection('servicios');

// Obtener todos los servicios
export const getAllServicesModel = async () => {
  const snapshot = await servicesCollection.get();

  return snapshot.docs.map((document) => ({
    ...document.data(),
    id: document.id
  }));
};

// Obtener un servicio por ID
export const getServiceByIdModel = async (id) => {
  // Primera búsqueda: ID del documento de Firestore
  const snapshot = await servicesCollection.doc(id).get();

  if (snapshot.exists) {
    return {
      ...snapshot.data(),
      id: snapshot.id
    };
  }

  // Segunda búsqueda: campo id numérico
  const numericId = parseInt(id, 10);

  if (!Number.isNaN(numericId)) {
    const querySnapshot = await servicesCollection
      .where('id', '==', numericId)
      .limit(1)
      .get();

    if (!querySnapshot.empty) {
      const document = querySnapshot.docs[0];

      return {
        ...document.data(),
        id: document.id
      };
    }
  }

  return null;
};

// Crear un servicio
export const createServiceModel = async (serviceData) => {
  const docRef = await servicesCollection.add(serviceData);

  return {
    ...serviceData,
    id: docRef.id
  };
};

// Actualizar un servicio
export const updateServiceModel = async (id, serviceData) => {
  const serviceDoc = servicesCollection.doc(id);

  await serviceDoc.update(serviceData);

  return {
    id,
    ...serviceData
  };
};

// Eliminar un servicio
export const deleteServiceModel = async (id) => {
  const serviceDoc = servicesCollection.doc(id);
  const snapshot = await serviceDoc.get();

  if (!snapshot.exists) {
    return false;
  }

  await serviceDoc.delete();

  return true;
};
