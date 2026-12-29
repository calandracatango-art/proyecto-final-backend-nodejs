
import { adminDb } from '../config/firebase-admin.js';
import { FieldValue } from 'firebase-admin/firestore';

const agendaConfigDoc = adminDb
  .collection('configuracion_agenda')
  .doc('disponibilidad_semanal');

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
