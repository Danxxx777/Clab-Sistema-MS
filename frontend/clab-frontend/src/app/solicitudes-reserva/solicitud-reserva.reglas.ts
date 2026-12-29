import { ReservaDTO } from '../services/reserva.service';

export interface ErrorSolicitud {
  titulo: string;
  mensaje: string;
}

export function validarSolicitud(s: any, sinAsignatura: boolean, usuarioBloqueado: boolean): ErrorSolicitud | null {
  if (usuarioBloqueado) {
    return {
      titulo: '🔒 Usuario bloqueado',
      mensaje: 'Tienes 2 inasistencias consecutivas. No puedes realizar solicitudes de reserva hasta ser desbloqueado.'
    };
  }
  if (!s.cod_laboratorio || (!sinAsignatura && !s.id_asignatura) || !s.id_periodo ||
    !s.fecha || !s.horaInicio || !s.horaFin ||
    !s.cantidadEstudiantes || !s.motivo?.trim()) {
    return { titulo: 'Campos incompletos', mensaje: 'Completa todos los campos obligatorios.' };
  }
  if (s.horaInicio >= s.horaFin) {
    return { titulo: 'Hora inválida', mensaje: 'La hora de inicio debe ser anterior a la hora de fin.' };
  }
  return null;
}

export function construirReservaDto(s: any, sinAsignatura: boolean, idUsuario: number): ReservaDTO {
  return {
    codLaboratorio: s.cod_laboratorio,
    idUsuario,
    idPeriodo: s.id_periodo,
    idHorarioAcademico: s.id_horario_academico || null,
    idAsignatura: sinAsignatura ? null : (s.id_asignatura || null),
    idTipoReserva: s.id_tipo_reserva || null,
    fechaReserva: s.fecha,
    horaInicio: s.horaInicio,
    horaFin: s.horaFin,
    motivo: s.motivo,
    numeroEstudiantes: s.cantidadEstudiantes,
    descripcion: s.descripcion || ''
  };
}

export function traducirErrorRegistro(err: any): string {
  const rawMsg: string = err.error?.mensaje || err.error?.message || err.error?.error || err.message || '';
  const texto = `${rawMsg} ${JSON.stringify(err.error || '')}`.toLowerCase();

  if (texto.includes('ya está reservado') || texto.includes('ya esta reservado')) {
    return '❌ Este laboratorio ya está reservado en ese horario. Elige otro horario.';
  }
  if (texto.includes('bloqueado')) return '❌ El laboratorio está bloqueado en esa fecha.';
  return rawMsg ? '❌ ' + rawMsg : 'No se pudo enviar la solicitud.';
}
