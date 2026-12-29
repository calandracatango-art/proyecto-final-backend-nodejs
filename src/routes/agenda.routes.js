
import { Router } from 'express';

import {
  getAgendaConfig,
  saveAgendaConfig
} from '../controllers/agenda.controller.js';

import { verifyToken } from '../middlewares/auth.middleware.js';

const router = Router();

// CONSULTA PÚBLICA: obtener disponibilidad semanal
router.get('/', getAgendaConfig);

// OPERACIÓN PROTEGIDA: guardar configuración (solo administrador)
router.put('/', verifyToken, saveAgendaConfig);

export default router;
