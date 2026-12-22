
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { readFileSync } from 'node:fs';

let serviceAccount;

if (process.env.NODE_ENV === 'production') {
  serviceAccount = {
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n')
  };
} else {
  serviceAccount = JSON.parse(
    readFileSync(
      new URL('../../serviceAccountKey.json', import.meta.url),
      'utf8'
    )
  );
}

const adminApp = initializeApp({
  credential: cert(serviceAccount)
});

const adminAuth = getAuth(adminApp);
const adminDb = getFirestore(adminApp);

export { adminAuth, adminDb };
