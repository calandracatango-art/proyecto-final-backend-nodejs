
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { readFileSync } from 'node:fs';

// Leer credenciales privadas desde la raíz del backend
const serviceAccount = JSON.parse(
  readFileSync(
    new URL('../../serviceAccountKey.json', import.meta.url),
    'utf8'
  )
);

// Inicializar Firebase Admin
const adminApp = initializeApp({
  credential: cert(serviceAccount)
});

// Servicios administrativos
const adminAuth = getAuth(adminApp);
const adminDb = getFirestore(adminApp);

export { adminAuth, adminDb };
