
import { Router } from 'express';

import {
  recibirNotificacionMP,
  diagnosticarOrdenMP
} from '../controllers/webhooks.controller.js';

const router = Router();

router.post('/mercadopago', recibirNotificacionMP);

router.get('/diagnostico-orden', diagnosticarOrdenMP);

export default router;
