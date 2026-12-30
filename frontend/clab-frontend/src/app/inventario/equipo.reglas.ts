import { Equipo } from '../interfaces/Equipo.model';
import { EquipoDTO } from '../services/equipo.service';

/** Devuelve el mensaje de la primera regla incumplida o null si el formulario es válido. */
export function validarEquipo(f: Equipo): string | null {
  const reglas: [boolean, string][] = [
    [!f.noSerie?.trim(), 'El número de serie es obligatorio'],
    [!/^[a-zA-Z0-9\-]+$/.test(f.noSerie), 'El número de serie solo puede contener letras, números y guiones'],
    [!f.nombre?.trim(), 'El nombre es obligatorio'],
    [!f.marca?.trim(), 'La marca es obligatoria'],
    [!f.modelo?.trim(), 'El modelo es obligatorio'],
    [!f.idTipoEquipo, 'Seleccione un tipo de equipo'],
    [!f.codLaboratorio, 'Seleccione un laboratorio'],
    [!f.fechaAdquisicion, 'La fecha de adquisición es obligatoria'],
    [!f.ubicacionFisica?.trim(), 'La ubicación física es obligatoria'],
  ];
  return reglas.find(([incumplida]) => incumplida)?.[1] ?? null;
}

export function construirEquipoDto(f: Equipo): EquipoDTO {
  return {
    numeroSerie: f.noSerie,
    nombreEquipo: f.nombre,
    marca: f.marca,
    modelo: f.modelo,
    idTipoEquipo: f.idTipoEquipo,
    codLaboratorio: f.codLaboratorio,
    estado: f.estado,
    ubicacionFisica: f.ubicacionFisica,
    fechaAdquisicion: f.fechaAdquisicion
  };
}
