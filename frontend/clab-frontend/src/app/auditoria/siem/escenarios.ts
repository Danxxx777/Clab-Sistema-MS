export type Fuente = 'Autenticación' | 'Clab' | 'Firewall' | 'Correo' | 'Inteligencia';

export interface EventoSimulado {
  fuente: Fuente;
  equipo: string;
  accion: string;
  usuario?: string;
  ip?: string;
  ubicacion?: string;
  resultado?: 'Exitoso' | 'Fallido';
  detalle?: string;
  dominio?: string;
  registros?: number;
  malicioso?: boolean;
  explicacion?: string;
}

export interface Indicador {
  valor: string;
  aviso: string;
}

interface Escenario {
  nombre: string;
  semilla: number;
  indicadores: readonly Indicador[];
  aviso?: { paso: number; indicadores: readonly Indicador[] };
  eventos: Readonly<Partial<Record<number, readonly EventoSimulado[]>>>;
}

export const ACCESO = 'Inicio de sesión';
export const EXPORTACION = 'Exportación de reportes';
export const CAMBIO_CUENTA = 'Cambio de correo de recuperación';

export const CUENTAS: Partial<Record<string, { rol: string; privilegiada?: boolean; servicio?: boolean; deshabilitada?: boolean }>> = {
  'admin.lab': { rol: 'Administrador', privilegiada: true },
  'admin.clab': { rol: 'Administrador', privilegiada: true },
  'svc-respaldo': { rol: 'Cuenta de servicio de respaldos', servicio: true },
  'ex.usuario': { rol: 'Cuenta deshabilitada', deshabilitada: true },
  'j.vera': { rol: 'Encargado de laboratorio' },
  'd.torres': { rol: 'Docente' },
};

function acceso(usuario: string, resultado: 'Exitoso' | 'Fallido', contexto: Partial<EventoSimulado> = {}): EventoSimulado {
  return {
    fuente: 'Autenticación', equipo: 'SRV-CLAB', accion: ACCESO,
    usuario, ip: '192.0.2.15', ubicacion: 'Campus', resultado, ...contexto,
  };
}

const olvido = { explicacion: 'Los intentos y el acceso posterior vienen del equipo habitual del campus. El usuario confirmó un error al ingresar su contraseña.' };
const compromiso = {
  ip: '203.0.113.45', ubicacion: 'País no habitual', malicioso: true,
  explicacion: 'Los fallos contra una cuenta privilegiada precedieron un acceso exitoso desde una ubicación no habitual.',
};
const respaldo: EventoSimulado = {
  fuente: 'Clab', equipo: 'SRV-BD', accion: EXPORTACION, usuario: 'svc-respaldo',
  ip: '192.0.2.40', registros: 5000, detalle: '5.000 registros del respaldo programado',
  explicacion: 'La cuenta de servicio ejecutó un respaldo aprobado y documentado.',
};
const viaje = acceso('admin.clab', 'Exitoso', {
  ip: '198.51.100.77', ubicacion: 'Colombia', detalle: 'MFA verificado',
  explicacion: 'El administrador confirmó el viaje por un canal confiable y se verificó el segundo factor.',
});
const deshabilitada = acceso('ex.usuario', 'Fallido', {
  ip: '192.0.2.61', detalle: 'Cuenta deshabilitada',
  explicacion: 'Un antiguo usuario intentó acceder con su cuenta deshabilitada. Se documentó el intento.',
});
const falloHabitual = acceso('d.torres', 'Fallido', olvido);
const falloPrivilegiado = acceso('admin.lab', 'Fallido', compromiso);
const dominioClab = 'cdn-actualiza.example';
const dominioPhishing = 'acceso-clab.example';
const ipAvisada = '203.0.113.80';
const avisoPrevio = { valor: dominioClab, aviso: 'Aviso previo del CSIRT' };
const avisoPhishing = [dominioPhishing, ipAvisada].map(valor => ({ valor, aviso: 'Aviso del CSIRT durante el turno' }));
const explicaPhishing = 'El dominio del enlace coincide con un indicador del aviso del CSIRT.';
const explicaCuenta = 'El acceso y el cambio de recuperación se registraron desde la IP del aviso tras el contacto con el dominio.';

export const ESCENARIOS: readonly Escenario[] = [
  {
    nombre: 'Credencial privilegiada comprometida', semilla: 11,
    indicadores: [avisoPrevio, { valor: '198.51.100.250', aviso: 'Aviso previo del CSIRT' }],
    eventos: {
      20: [falloPrivilegiado, falloPrivilegiado],
      21: [falloPrivilegiado, falloPrivilegiado],
      22: [falloPrivilegiado, falloPrivilegiado],
      23: [falloPrivilegiado, falloPrivilegiado],
      25: [acceso('admin.lab', 'Exitoso', compromiso)],
      30: [{
        fuente: 'Clab', equipo: 'SRV-CLAB', accion: EXPORTACION, usuario: 'admin.lab',
        ip: compromiso.ip, registros: 480, detalle: '480 registros de reservas con datos personales',
        malicioso: true, explicacion: 'La cuenta comprometida exportó reservas con datos personales. Se debe preservar la evidencia e informar al responsable de protección de datos.',
      }],
      33: [{
        fuente: 'Firewall', equipo: 'SRV-CLAB', accion: 'Conexión saliente', ip: '192.0.2.50',
        dominio: dominioClab, detalle: 'Conexión permitida', malicioso: true,
        explicacion: 'El servidor estableció una conexión con un dominio que ya figuraba en el aviso del CSIRT.',
      }],
      40: [respaldo], 58: [viaje], 70: [deshabilitada],
    },
  },
  {
    nombre: 'Campaña de phishing con aviso del CSIRT', semilla: 22, indicadores: [],
    aviso: { paso: 4, indicadores: avisoPhishing },
    eventos: {
      10: ['m.lopez', 'j.vera', 'd.torres', 'a.mora'].map(usuario => ({
        fuente: 'Correo', equipo: 'Correo institucional', accion: 'Correo recibido con enlace',
        usuario, dominio: dominioPhishing, malicioso: true, explicacion: explicaPhishing,
      })),
      15: [{
        fuente: 'Firewall', equipo: 'LAB-05', accion: 'Conexión saliente', usuario: 'j.vera',
        ip: '192.0.2.25', dominio: dominioPhishing, detalle: 'Conexión permitida',
        malicioso: true, explicacion: explicaPhishing,
      }],
      22: [acceso('j.vera', 'Exitoso', {
        ip: ipAvisada, ubicacion: 'País no habitual', malicioso: true, explicacion: explicaCuenta,
      })],
      26: [{
        fuente: 'Clab', equipo: 'SRV-CLAB', accion: CAMBIO_CUENTA, usuario: 'j.vera',
        ip: ipAvisada, malicioso: true, explicacion: explicaCuenta,
      }],
      35: [falloHabitual, falloHabitual, falloHabitual],
      36: [falloHabitual, falloHabitual],
      37: [acceso('d.torres', 'Exitoso', olvido)],
      45: [respaldo],
    },
  },
  {
    nombre: 'Turno normal sin incidentes', semilla: 33, indicadores: [avisoPrevio],
    eventos: {
      30: [falloHabitual, falloHabitual, falloHabitual],
      31: [falloHabitual, falloHabitual],
      32: [acceso('d.torres', 'Exitoso', olvido)],
      40: [respaldo], 55: [viaje], 70: [deshabilitada],
    },
  },
];
