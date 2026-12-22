
import { adminAuth, adminDb } from '../config/firebase-admin.js';

export const verifyToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        error: 'Token no proporcionado o formato inválido'
      });
    }

    const token = authHeader.split(' ')[1];

    // Verificar token emitido por Firebase Authentication
    const decodedToken = await adminAuth.verifyIdToken(token);

    // Consultar el rol directamente en Firestore
    const userDoc = await adminDb
      .collection('usuarios')
      .doc(decodedToken.uid)
      .get();

    if (!userDoc.exists || userDoc.data().rol !== 'admin') {
      return res.status(403).json({
        error: 'No tenés permisos de administrador'
      });
    }

    req.user = {
      uid: decodedToken.uid,
      email: decodedToken.email,
      role: userDoc.data().rol
    };

    next();

  } catch (error) {
    console.error('Error de autenticación:', error.message);

    return res.status(401).json({
      error: 'Token inválido o expirado'
    });
  }
};
