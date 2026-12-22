
import {
  getAllServicesService,
  getServiceByIdService,
  createServiceService,
  updateServiceService,
  deleteServiceService
} from '../services/services.service.js';

// GET: listar servicios
export const getAllServices = async (req, res) => {
  try {
    const services = await getAllServicesService();
    res.status(200).json(services);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// GET: buscar servicio por ID
export const getServiceById = async (req, res) => {
  try {
    const service = await getServiceByIdService(req.params.id);

    if (!service) {
      return res.status(404).json({ error: 'Servicio no encontrado' });
    }

    res.status(200).json(service);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// POST: crear servicio
export const createService = async (req, res) => {
  try {
    const service = await createServiceService(req.body);
    res.status(201).json(service);
  } catch (error) {
    const status = error.message.startsWith('VALIDATION_ERROR:') ? 400 : 500;
    res.status(status).json({ error: error.message });
  }
};

// PUT: actualizar servicio
export const updateService = async (req, res) => {
  try {
    const service = await updateServiceService(req.params.id, req.body);

    if (!service) {
      return res.status(404).json({ error: 'Servicio no encontrado' });
    }

    res.status(200).json(service);
  } catch (error) {
    const status = error.message.startsWith('VALIDATION_ERROR:') ? 400 : 500;
    res.status(status).json({ error: error.message });
  }
};

// DELETE: eliminar servicio
export const deleteService = async (req, res) => {
  try {
    const deleted = await deleteServiceService(req.params.id);

    if (!deleted) {
      return res.status(404).json({ error: 'Servicio no encontrado' });
    }

    res.status(200).json({ message: 'Servicio eliminado correctamente' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};
