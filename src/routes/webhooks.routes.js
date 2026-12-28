

import { Router } from 'express';

import {
  recibirNotificacionMP
} from '../controllers/webhooks.controller.js';

const router = Router();

router.post('/mercadopago', recibirNotificacionMP);

export default router;
