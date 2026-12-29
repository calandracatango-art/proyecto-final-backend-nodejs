
import {
  getAgendaConfigModel,
  saveAgendaConfigModel
} from '../models/agenda.model.js';

const DIAS = [
  'lunes',
  'martes',
  'miercoles',
  'jueves',
  'viernes',
  'sabado',
  'domingo'
];

const CONFIG_DEFAULT = {
  duracionClaseMinutos: 60,
  intervaloInicioMinutos: 30,
  descansoEntreClasesMinutos: 0,
  dias: Object.fromEntries(
    DIAS.map((dia) => [
      dia,
      {
        habilitado: false,
        franjas: []
      }
    ])
  )
};

const validationError = (message) => {
  throw new Error(`VALIDATION_ERROR: ${message}`);
};

const validarMinutos = (valor, campo, minimo = 0) => {
  const numero = Number(valor);

  if (
    !Number.isInteger(numero) ||
    numero < minimo ||
    numero > 1440
  ) {
    validationError(`${campo} debe ser un número entero válido`);
  }

  return numero;
};

const validarHora = (hora, campo) => {
  if (
    typeof hora !== 'string' ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)
  ) {
    validationError(`${campo} debe tener formato HH:mm`);
  }

  return hora;
};

const horaAMinutos = (hora) => {
  const [horas, minutos] = hora.split(':').map(Number);
  return horas * 60 + minutos;
};

const validarDias = (dias) => {
  if (!dias || typeof dias !== 'object' || Array.isArray(dias)) {
    validationError('La configuración de días no es válida');
  }

  const diasConfigurados = {};

  for (const dia of DIAS) {
    const configDia = dias[dia];

    if (
      !configDia ||
      typeof configDia.habilitado !== 'boolean' ||
      !Array.isArray(configDia.franjas)
    ) {
      validationError(`La configuración de ${dia} no es válida`);
    }

    const franjas = configDia.franjas.map((franja) => {
      if (!franja || typeof franja !== 'object') {
        validationError(`Una franja de ${dia} no es válida`);
      }

      const inicio = validarHora(franja.inicio, 'La hora de inicio');
      const fin = validarHora(franja.fin, 'La hora de fin');

      const inicioMinutos = horaAMinutos(inicio);
      const finMinutos = horaAMinutos(fin);

      if (finMinutos <= inicioMinutos) {
        validationError(`La hora de fin debe ser posterior al inicio en ${dia}`);
      }

      return {
        inicio,
        fin,
        inicioMinutos,
        finMinutos
      };
    });

    franjas.sort((a, b) => a.inicioMinutos - b.inicioMinutos);

    for (let i = 1; i < franjas.length; i++) {
      if (franjas[i].inicioMinutos < franjas[i - 1].finMinutos) {
        validationError(`Hay franjas horarias superpuestas en ${dia}`);
      }
    }

    diasConfigurados[dia] = {
      habilitado: configDia.habilitado,
      franjas: franjas.map(({ inicio, fin }) => ({
        inicio,
        fin
      }))
    };
  }

  return diasConfigurados;
};

// Obtener configuración semanal
export const getAgendaConfigService = async () => {
  const configuracion = await getAgendaConfigModel();

  if (!configuracion) {
    return CONFIG_DEFAULT;
  }

  return configuracion;
};

// Validar y guardar configuración semanal
export const saveAgendaConfigService = async (data) => {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    validationError('Los datos de configuración no son válidos');
  }

  const configuracion = {
    duracionClaseMinutos: validarMinutos(
      data.duracionClaseMinutos,
      'La duración de clase',
      1
    ),
    intervaloInicioMinutos: validarMinutos(
      data.intervaloInicioMinutos,
      'El intervalo de inicio',
      1
    ),
    descansoEntreClasesMinutos: validarMinutos(
      data.descansoEntreClasesMinutos,
      'El descanso entre clases'
    ),
    dias: validarDias(data.dias)
  };

  return await saveAgendaConfigModel(configuracion);
};
