import { Router } from 'express';

import {
  getAgendaConfig,
  saveAgendaConfig,
  getAgendaExceptions,
  saveAgendaException,
  deleteAgendaException
} from '../controllers/agenda.controller.js';

import { verifyToken } from '../middlewares/auth.middleware.js';

const router = Router();

// ==========================================
// CONFIGURACIÓN SEMANAL
// ==========================================

// Consulta pública
router.get('/', getAgendaConfig);

// Guardado protegido: administrador
router.put('/', verifyToken, saveAgendaConfig);

// ==========================================
// EXCEPCIONES POR FECHA
// ==========================================

// Consulta pública por período
router.get('/excepciones', getAgendaExceptions);

// Crear o modificar excepción: administrador
router.put('/excepciones/:fecha', verifyToken, saveAgendaException);

// Eliminar excepción: administrador
router.delete('/excepciones/:fecha', verifyToken, deleteAgendaException);

export default router;