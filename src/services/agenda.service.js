import {
  getAgendaConfigModel,
  saveAgendaConfigModel,
  getAgendaExceptionsModel,
  saveAgendaExceptionModel,
  deleteAgendaExceptionModel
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

// ==========================================
// ERRORES Y VALIDACIONES GENERALES
// ==========================================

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

// ==========================================
// VALIDACIÓN DE FRANJAS HORARIAS
// ==========================================

const validarFranjas = (franjas, nombre = 'La disponibilidad') => {
  if (!Array.isArray(franjas)) {
    validationError(`${nombre}: las franjas deben ser una lista`);
  }

  const franjasValidadas = franjas.map((franja) => {
    if (!franja || typeof franja !== 'object' || Array.isArray(franja)) {
      validationError(`${nombre}: una franja horaria no es válida`);
    }

    const inicio = validarHora(franja.inicio, 'La hora de inicio');
    const fin = validarHora(franja.fin, 'La hora de fin');

    const inicioMinutos = horaAMinutos(inicio);
    const finMinutos = horaAMinutos(fin);

    if (finMinutos <= inicioMinutos) {
      validationError('La hora de fin debe ser posterior al inicio');
    }

    return {
      inicio,
      fin,
      inicioMinutos,
      finMinutos
    };
  });

  franjasValidadas.sort(
    (a, b) => a.inicioMinutos - b.inicioMinutos
  );

  for (let i = 1; i < franjasValidadas.length; i++) {
    if (
      franjasValidadas[i].inicioMinutos <
      franjasValidadas[i - 1].finMinutos
    ) {
      validationError(`${nombre}: hay franjas horarias superpuestas`);
    }
  }

  return franjasValidadas.map(({ inicio, fin }) => ({
    inicio,
    fin
  }));
};

// ==========================================
// VALIDACIÓN DE CONFIGURACIÓN SEMANAL
// ==========================================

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

    diasConfigurados[dia] = {
      habilitado: configDia.habilitado,
      franjas: validarFranjas(
        configDia.franjas,
        `La disponibilidad de ${dia}`
      )
    };
  }

  return diasConfigurados;
};

// ==========================================
// VALIDACIÓN DE FECHAS
// ==========================================

const validarFecha = (fecha, campo = 'La fecha') => {
  if (
    typeof fecha !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(fecha)
  ) {
    validationError(`${campo} debe tener formato AAAA-MM-DD`);
  }

  const [anio, mes, dia] = fecha.split('-').map(Number);
  const fechaUTC = new Date(Date.UTC(anio, mes - 1, dia));

  const fechaValida =
    fechaUTC.getUTCFullYear() === anio &&
    fechaUTC.getUTCMonth() === mes - 1 &&
    fechaUTC.getUTCDate() === dia;

  if (!fechaValida) {
    validationError(`${campo} no es válida`);
  }

  return fecha;
};

const validarPeriodo = (desde, hasta) => {
  validarFecha(desde, 'La fecha inicial');
  validarFecha(hasta, 'La fecha final');

  const inicio = new Date(`${desde}T00:00:00.000Z`);
  const fin = new Date(`${hasta}T00:00:00.000Z`);

  if (fin < inicio) {
    validationError('La fecha final no puede ser anterior a la inicial');
  }

  const diferenciaDias =
    (fin.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24);

  if (diferenciaDias > 366) {
    validationError('El período consultado no puede superar los 366 días');
  }
};

// ==========================================
// CONFIGURACIÓN SEMANAL
// ==========================================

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

// ==========================================
// EXCEPCIONES POR FECHA
// ==========================================

// Consultar excepciones dentro de un período
export const getAgendaExceptionsService = async (desde, hasta) => {
  validarPeriodo(desde, hasta);

  return await getAgendaExceptionsModel(desde, hasta);
};

// Crear o actualizar una excepción puntual
export const saveAgendaExceptionService = async (fecha, data) => {
  validarFecha(fecha);

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    validationError('Los datos de la excepción no son válidos');
  }

  const { estado, franjas } = data;

  if (!['cerrado', 'modificado'].includes(estado)) {
    validationError(
      'El estado debe ser cerrado o modificado'
    );
  }

  if (!Array.isArray(franjas)) {
    validationError('Las franjas de la excepción deben ser una lista');
  }

  const franjasValidadas = validarFranjas(
    franjas,
    'La excepción'
  );

  if (estado === 'cerrado' && franjasValidadas.length > 0) {
    validationError(
      'Una fecha cerrada no puede tener franjas disponibles'
    );
  }

  if (estado === 'modificado' && franjasValidadas.length === 0) {
    validationError(
      'Una fecha modificada debe tener al menos una franja horaria'
    );
  }

  const excepcion = {
    estado,
    franjas: franjasValidadas
  };

  return await saveAgendaExceptionModel(fecha, excepcion);
};

// Eliminar una excepción y volver a aplicar la regla semanal
export const deleteAgendaExceptionService = async (fecha) => {
  validarFecha(fecha);

  return await deleteAgendaExceptionModel(fecha);
};