
import {
  getAgendaConfigService,
  saveAgendaConfigService
} from '../services/agenda.service.js';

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
