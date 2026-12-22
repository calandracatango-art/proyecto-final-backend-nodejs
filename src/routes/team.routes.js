
import { Router } from 'express';
import { getAllTeam } from '../controllers/team.controller.js';

const router = Router();

// Obtener integrantes del equipo (público)
router.get('/', getAllTeam);

export default router;
