
import { Router } from 'express';
import { createOrder } from '../controllers/orders.controller.js';

const router = Router();

// Crear una orden (público)
router.post('/', createOrder);

export default router;
