
// Cargar variables de entorno antes de las demás importaciones
import 'dotenv/config';

import express from 'express';
import cors from 'cors';

// Importación de rutas
import productsRoutes from './src/routes/products.routes.js';
import authRoutes from './src/routes/auth.routes.js';
import servicesRoutes from './src/routes/services.routes.js';
import ordersRoutes from './src/routes/orders.routes.js';
import teamRoutes from './src/routes/team.routes.js';
import webhooksRoutes from './src/routes/webhooks.routes.js';
import agendaRoutes from './src/routes/agenda.routes.js';

// Inicializar Express
const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares globales
app.use(cors());
app.use(express.json());

// Ruta de bienvenida
app.get('/', (req, res) => {
  res.json({
    message: 'API REST funcionando correctamente'
  });
});

// Rutas de la API
app.use('/api/products', productsRoutes);
app.use('/api/services', servicesRoutes);
app.use('/api/orders', ordersRoutes);
app.use('/api/webhooks', webhooksRoutes);
app.use('/api/agenda', agendaRoutes);
app.use('/auth', authRoutes);
app.use('/api/team', teamRoutes);

// Middleware para rutas inexistentes
app.use((req, res) => {
  res.status(404).json({
    error: 'Ruta no encontrada'
  });
});

// Iniciar servidor en desarrollo local
if (process.env.NODE_ENV !== 'production') {
  app.listen(PORT, () => {
    console.log(`Servidor corriendo en http://localhost:${PORT}`);
  });
}

// Exportar aplicación
export default app;
