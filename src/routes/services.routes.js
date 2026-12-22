
import { Router } from 'express';

import {
  getAllServices,
  getServiceById,
  createService,
  updateService,
  deleteService
} from '../controllers/services.controller.js';

import { verifyToken } from '../middlewares/auth.middleware.js';

const router = Router();

// CONSULTAS PÚBLICAS
router.get('/', getAllServices);

// PRUEBA DE AUTENTICACIÓN: SOLO ADMINISTRADOR
router.get('/admin-check', verifyToken, (req, res) => {
  res.json({
    mensaje: 'Autenticación correcta',
    usuario: req.user
  });
});

// CONSULTA INDIVIDUAL
router.get('/:id', getServiceById);

// OPERACIONES PROTEGIDAS: SOLO ADMINISTRADOR
router.post('/', verifyToken, createService);
router.put('/:id', verifyToken, updateService);
router.delete('/:id', verifyToken, deleteService);

export default router;
