import { adminDb } from '../config/firebase-admin.js';
import { FieldValue } from 'firebase-admin/firestore';

const agendaConfigDoc = adminDb
  .collection('configuracion_agenda')
  .doc('disponibilidad_semanal');

const excepcionesCollection = adminDb.collection('excepciones_agenda');

// ==========================================
// CONFIGURACIÓN SEMANAL
// ==========================================

// Obtener configuración semanal
export const getAgendaConfigModel = async () => {
  const snapshot = await agendaConfigDoc.get();

  if (!snapshot.exists) {
    return null;
  }

  return snapshot.data();
};

// Guardar configuración semanal
export const saveAgendaConfigModel = async (configuracion) => {
  await agendaConfigDoc.set({
    ...configuracion,
    actualizadoEn: FieldValue.serverTimestamp()
  });

  const snapshot = await agendaConfigDoc.get();

  return snapshot.data();
};

// ==========================================
// EXCEPCIONES POR FECHA
// ==========================================

// Obtener excepciones dentro de un período
export const getAgendaExceptionsModel = async (desde, hasta) => {
  const snapshot = await excepcionesCollection
    .where('fecha', '>=', desde)
    .where('fecha', '<=', hasta)
    .get();

  return snapshot.docs.map((doc) => ({
    id: doc.id,
    ...doc.data()
  }));
};

// Obtener una excepción puntual
export const getAgendaExceptionModel = async (fecha) => {
  const snapshot = await excepcionesCollection.doc(fecha).get();

  if (!snapshot.exists) {
    return null;
  }

  return {
    id: snapshot.id,
    ...snapshot.data()
  };
};

// Crear o actualizar una excepción
export const saveAgendaExceptionModel = async (fecha, excepcion) => {
  const referencia = excepcionesCollection.doc(fecha);

  await referencia.set({
    fecha,
    ...excepcion,
    actualizadoEn: FieldValue.serverTimestamp()
  });

  const snapshot = await referencia.get();

  return {
    id: snapshot.id,
    ...snapshot.data()
  };
};

// Eliminar una excepción
export const deleteAgendaExceptionModel = async (fecha) => {
  const referencia = excepcionesCollection.doc(fecha);
  const snapshot = await referencia.get();

  if (!snapshot.exists) {
    return false;
  }

  await referencia.delete();

  return true;
};