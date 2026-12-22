
import {
  getAllServicesModel,
  getServiceByIdModel,
  createServiceModel,
  updateServiceModel,
  deleteServiceModel
} from '../models/services.model.js';

const allowedFields = [
  'nombre',
  'precio',
  'categoria',
  'descripcion',
  'descripcionLarga',
  'img'
];

const validateText = (value, field) => {
  if (typeof value !== 'string') {
    throw new Error(`VALIDATION_ERROR: ${field} debe ser un texto`);
  }
  return value.trim();
};

const validatePrice = (value) => {
  if (
    value === null ||
    value === undefined ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    throw new Error('VALIDATION_ERROR: El precio es obligatorio');
  }

  const price = Number(value);

  if (!Number.isFinite(price) || price < 0) {
    throw new Error('VALIDATION_ERROR: El precio debe ser un número válido');
  }

  return price;
};

// LISTAR
export const getAllServicesService = async () => {
  return await getAllServicesModel();
};

// BUSCAR POR ID
export const getServiceByIdService = async (id) => {
  return await getServiceByIdModel(id);
};

// CREAR
export const createServiceService = async (serviceData) => {
  if (!serviceData || typeof serviceData !== 'object' || Array.isArray(serviceData)) {
    throw new Error('VALIDATION_ERROR: Los datos del servicio no son válidos');
  }

  const nombre = validateText(serviceData.nombre, 'El nombre');

  if (!nombre) {
    throw new Error('VALIDATION_ERROR: El nombre es obligatorio');
  }

  const newService = {
    nombre,
    precio: validatePrice(serviceData.precio),
    categoria: serviceData.categoria || 'general',
    descripcion: serviceData.descripcion || '',
    descripcionLarga: serviceData.descripcionLarga || '',
    img: serviceData.img || ''
  };

  for (const field of ['categoria', 'descripcion', 'descripcionLarga', 'img']) {
    if (typeof newService[field] !== 'string') {
      throw new Error(`VALIDATION_ERROR: ${field} debe ser un texto`);
    }
  }

  return await createServiceModel(newService);
};

// ACTUALIZAR
export const updateServiceService = async (id, serviceData) => {
  if (!serviceData || typeof serviceData !== 'object' || Array.isArray(serviceData)) {
    throw new Error('VALIDATION_ERROR: Los datos del servicio no son válidos');
  }

  const existingService = await getServiceByIdModel(id);

  if (!existingService) {
    return null;
  }

  const updatedData = {};

  for (const field of allowedFields) {
    if (serviceData[field] !== undefined) {
      updatedData[field] = serviceData[field];
    }
  }

  if (Object.keys(updatedData).length === 0) {
    throw new Error('VALIDATION_ERROR: No hay datos para actualizar');
  }

  if ('nombre' in updatedData) {
    updatedData.nombre = validateText(updatedData.nombre, 'El nombre');

    if (!updatedData.nombre) {
      throw new Error('VALIDATION_ERROR: El nombre no puede estar vacío');
    }
  }

  if ('precio' in updatedData) {
    updatedData.precio = validatePrice(updatedData.precio);
  }

  for (const field of ['categoria', 'descripcion', 'descripcionLarga', 'img']) {
    if (field in updatedData) {
      updatedData[field] = validateText(updatedData[field], field);
    }
  }

  return await updateServiceModel(id, updatedData);
};

// ELIMINAR
export const deleteServiceService = async (id) => {
  return await deleteServiceModel(id);
};
