import {
  getAgendaConfigService,
  saveAgendaConfigService,
  getAgendaExceptionsService,
  saveAgendaExceptionService,
  deleteAgendaExceptionService
} from '../services/agenda.service.js';

// ==========================================
// CONFIGURACIÓN SEMANAL
// ==========================================

// GET: consultar configuración semanal
export const getAgendaConfig = async (req, res) => {
  try {
    const configuracion = await getAgendaConfigService();

    return res.status(200).json(configuracion);

  } catch (error) {
    console.error('Error al consultar la agenda:', error);

    return res.status(500).json({
      error: 'No se pudo obtener la configuración de agenda'
    });
  }
};

// PUT: guardar configuración semanal
export const saveAgendaConfig = async (req, res) => {
  try {
    const configuracion = await saveAgendaConfigService(req.body);

    return res.status(200).json({
      mensaje: 'Configuración de agenda guardada correctamente',
      configuracion
    });

  } catch (error) {
    console.error('Error al guardar la agenda:', error);

    const status = error.message.startsWith('VALIDATION_ERROR:')
      ? 400
      : 500;

    return res.status(status).json({
      error: error.message.replace('VALIDATION_ERROR: ', '')
    });
  }
};

// ==========================================
// EXCEPCIONES POR FECHA
// ==========================================

// GET: consultar excepciones dentro de un período
// Ejemplo: /api/agenda/excepciones?desde=2026-12-01&hasta=2026-12-31
export const getAgendaExceptions = async (req, res) => {
  try {
    const { desde, hasta } = req.query;

    const excepciones = await getAgendaExceptionsService(
      desde,
      hasta
    );

    return res.status(200).json({
      excepciones
    });

  } catch (error) {
    console.error('Error al consultar excepciones:', error);

    const status = error.message.startsWith('VALIDATION_ERROR:')
      ? 400
      : 500;

    return res.status(status).json({
      error: error.message.replace('VALIDATION_ERROR: ', '')
    });
  }
};

// PUT: crear o actualizar una excepción puntual
export const saveAgendaException = async (req, res) => {
  try {
    const { fecha } = req.params;

    const excepcion = await saveAgendaExceptionService(
      fecha,
      req.body
    );

    return res.status(200).json({
      mensaje: 'Excepción de agenda guardada correctamente',
      excepcion
    });

  } catch (error) {
    console.error('Error al guardar excepción:', error);

    const status = error.message.startsWith('VALIDATION_ERROR:')
      ? 400
      : 500;

    return res.status(status).json({
      error: error.message.replace('VALIDATION_ERROR: ', '')
    });
  }
};

// DELETE: eliminar una excepción y recuperar la regla semanal
export const deleteAgendaException = async (req, res) => {
  try {
    const { fecha } = req.params;

    const eliminada = await deleteAgendaExceptionService(fecha);

    if (!eliminada) {
      return res.status(404).json({
        error: 'No existe una excepción para esa fecha'
      });
    }

    return res.status(200).json({
      mensaje: 'Excepción eliminada. Se recupera la disponibilidad semanal habitual.'
    });

  } catch (error) {
    console.error('Error al eliminar excepción:', error);

    const status = error.message.startsWith('VALIDATION_ERROR:')
      ? 400
      : 500;

    return res.status(status).json({
      error: error.message.replace('VALIDATION_ERROR: ', '')
    });
  }
};