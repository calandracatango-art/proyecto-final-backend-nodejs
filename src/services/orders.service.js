import {
  getServicesByIdsModel,
  createOrderModel
} from '../models/orders.model.js';

export const createOrderService = async (orderData) => {
  const { comprador, items } = orderData ?? {};

  // Validar datos obligatorios del comprador
  if (
    !comprador ||
    typeof comprador.nombre !== 'string' ||
    !comprador.nombre.trim() ||
    typeof comprador.email !== 'string' ||
    !comprador.email.trim() ||
    typeof comprador.whatsapp !== 'string' ||
    !comprador.whatsapp.trim()
  ) {
    throw new Error(
      'VALIDATION_ERROR: Nombre, email y WhatsApp son obligatorios'
    );
  }

  // Validar formato básico del número de WhatsApp
  const whatsapp = comprador.whatsapp.trim();
  const digitosWhatsApp = whatsapp.replace(/\D/g, '');

  if (
    whatsapp.length > 25 ||
    !/^[+\d\s().-]+$/.test(whatsapp) ||
    digitosWhatsApp.length < 8
  ) {
    throw new Error('VALIDATION_ERROR: Número de WhatsApp inválido');
  }

  // Validar carrito
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('VALIDATION_ERROR: El carrito está vacío');
  }

  for (const item of items) {
    if (
      typeof item.id !== 'string' ||
      !item.id.trim() ||
      !Number.isInteger(item.cantidad) ||
      item.cantidad < 1 ||
      item.cantidad > 20
    ) {
      throw new Error(
        'VALIDATION_ERROR: Producto o cantidad inválidos'
      );
    }
  }

  // Evitar productos duplicados
  const ids = items.map((item) => item.id);

  if (new Set(ids).size !== ids.length) {
    throw new Error(
      'VALIDATION_ERROR: Hay productos duplicados'
    );
  }

  // Consultar los servicios reales en Firestore
  const servicios = await getServicesByIdsModel(ids);

  if (!servicios) {
    throw new Error(
      'NOT_FOUND: Uno o más servicios no existen'
    );
  }

  // Construir los productos usando datos confiables de Firestore
  const itemsVerificados = items.map((item) => {
    const servicio = servicios.find((s) => s.id === item.id);

    if (!servicio) {
      throw new Error(
        'NOT_FOUND: Uno o más servicios no existen'
      );
    }

    const precio = Number(servicio.precio);

    if (!Number.isFinite(precio) || precio < 0) {
      throw new Error(
        'VALIDATION_ERROR: Precio de servicio inválido'
      );
    }

    return {
      id: servicio.id,
      nombre: servicio.nombre,
      precio,
      cantidad: item.cantidad
    };
  });

  // Calcular el total desde los precios de Firestore
  const total = itemsVerificados.reduce(
    (acumulado, item) =>
      acumulado + item.precio * item.cantidad,
    0
  );

  // Preparar la orden
  const nuevaOrden = {
    comprador: {
      nombre: comprador.nombre.trim(),
      email: comprador.email.trim().toLowerCase(),
      whatsapp
    },
    items: itemsVerificados,
    total,
    estado: 'pendiente'
  };

  return await createOrderModel(nuevaOrden);
};