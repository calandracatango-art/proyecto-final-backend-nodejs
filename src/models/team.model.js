
import { adminDb } from '../config/firebase-admin.js';

const teamCollection = adminDb.collection('equipo');

// Obtener todos los integrantes del equipo
export const getAllTeamModel = async () => {
  const snapshot = await teamCollection.get();

  return snapshot.docs.map((document) => ({
    ...document.data(),
    id: document.id
  }));
};
