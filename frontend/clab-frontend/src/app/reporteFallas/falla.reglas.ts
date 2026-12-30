import { ReporteFallaDTO } from '../services/reporte-fallas.service';

/** Laboratorio y equipo de la falla. Los <select> del formulario entregan texto. */
export interface UbicacionFalla {
  codLaboratorio: number | string;
  idEquipo: number | string;
}

/** Convierte los datos del formulario al formato que espera la API. */
export function construirReporteDto(
  ubicacion: UbicacionFalla, descripcionFalla: string, idUsuario: number
): ReporteFallaDTO {
  return {
    codLaboratorio: Number(ubicacion.codLaboratorio),
    idEquipo: Number(ubicacion.idEquipo),
    descripcionFalla,
    idUsuario
  };
}
