import { ChangeDetectorRef, Component, Input, OnDestroy, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ACCESO, CAMBIO_CUENTA, CUENTAS, ESCENARIOS, EXPORTACION, EventoSimulado, Fuente, Indicador,
} from './escenarios';

type EstadoAlerta = 'Abierta' | 'Incidente' | 'Cerrada sin incidente';
type ReglaId = 'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R6';
type Evento = EventoSimulado & { id: number; paso: number };

interface Regla {
  nombre: string;
  severidad: 'Crítica' | 'Alta' | 'Media';
  descripcion: string;
  pregunta: string;
  activa: boolean;
  umbral?: { valor: number; min: number; max: number; paso: number };
}

interface Alerta {
  id: number;
  regla: ReglaId;
  entidad: string;
  eventos: Evento[];
  paso: number;
  ultimoPaso: number;
  estado: EstadoAlerta;
}

const PASOS_POR_MINUTO = 2;
const PASOS_TURNO = 100;
const INICIO_UTC = Date.UTC(2026, 9, 26, 12, 30);

@Component({
  selector: 'app-simulador-siem',
  imports: [FormsModule],
  templateUrl: './simulador-siem.html',
  styleUrl: './simulador-siem.scss',
})
export class SimuladorSiemComponent implements OnDestroy {
  private readonly cdr = inject(ChangeDetectorRef);
  private temporizador: ReturnType<typeof setInterval> | undefined;
  private fallos = new Map<string, Evento[]>();
  private semilla = ESCENARIOS[0].semilla;

  @Input() set activo(valor: boolean) {
    if (!valor) this.pausar();
  }

  readonly escenarios = ESCENARIOS;
  readonly fuentes: Fuente[] = ['Autenticación', 'Clab', 'Firewall', 'Correo', 'Inteligencia'];
  readonly idsReglas: ReglaId[] = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6'];
  readonly reglas: Record<ReglaId, Regla> = {
    R1: {
      nombre: 'Fallos repetidos de acceso', severidad: 'Alta', activa: true,
      descripcion: 'Fallos de una misma cuenta en 5 minutos.',
      pregunta: '¿Los intentos vienen de la IP habitual? ¿Hubo un acceso exitoso después?',
      umbral: { valor: 5, min: 3, max: 10, paso: 1 },
    },
    R2: {
      nombre: 'Acceso exitoso tras varios fallos', severidad: 'Alta', activa: true,
      descripcion: 'Acceso exitoso de una cuenta con al menos 3 fallos en los últimos 10 minutos.',
      pregunta: '¿Coinciden el equipo y la ubicación de los intentos? ¿Qué permisos tiene la cuenta?',
    },
    R3: {
      nombre: 'Cuenta privilegiada desde ubicación inusual', severidad: 'Crítica', activa: true,
      descripcion: 'Acceso exitoso con privilegios elevados desde fuera de Ecuador.',
      pregunta: '¿El viaje está autorizado? ¿Qué acciones siguieron al acceso?',
    },
    R4: {
      nombre: 'Exportación masiva de reportes', severidad: 'Alta', activa: true,
      descripcion: 'Exportación que alcanza el umbral de registros en una operación.',
      pregunta: '¿La exportación corresponde a un respaldo aprobado? ¿Incluye datos personales?',
      umbral: { valor: 300, min: 100, max: 6000, paso: 100 },
    },
    R5: {
      nombre: 'Coincidencia con un indicador de compromiso', severidad: 'Crítica', activa: true,
      descripcion: 'La IP o el dominio del evento coincide con el listado de IoC.',
      pregunta: '¿Qué cuenta o equipo estuvo involucrado? ¿La conexión llegó a completarse?',
    },
    R6: {
      nombre: 'Intento de acceso de cuenta deshabilitada', severidad: 'Media', activa: true,
      descripcion: 'Intento de autenticación con una cuenta deshabilitada.',
      pregunta: '¿Hay más eventos de esta cuenta o IP?',
    },
  };

  escenario = 0;
  fuente = '';
  busqueda = '';
  panel: 'alertas' | 'reglas' | 'indicadores' = 'alertas';
  velocidad = 1;
  excluirRespaldo = false;
  paso = 0;
  cerrado = false;
  viendoInforme = false;
  eventos: Evento[] = [];
  alertas: Alerta[] = [];
  indicadores: Indicador[] = [...ESCENARIOS[0].indicadores];
  seleccionada: Alerta | undefined;

  get reproduciendo(): boolean { return this.temporizador !== undefined; }
  get minutos(): number { return this.paso / PASOS_POR_MINUTO; }

  get eventosVisibles(): Evento[] {
    const texto = this.busqueda.trim().toLowerCase();
    return this.eventos.filter(evento =>
      (!this.fuente || evento.fuente === this.fuente) &&
      [evento.equipo, evento.usuario, evento.accion, evento.resultado, this.contexto(evento), evento.ip]
        .join(' ').toLowerCase().includes(texto),
    ).reverse();
  }

  get alertasOrdenadas(): Alerta[] {
    return this.alertas.slice().sort((a, b) =>
      Number(b.estado === 'Abierta') - Number(a.estado === 'Abierta') || b.id - a.id,
    );
  }

  get metricas() {
    const decididas = this.alertas.filter(alerta => alerta.estado !== 'Abierta');
    const correctas = decididas.filter(alerta => this.esCorrecta(alerta)).length;
    const detectadas = this.alertas.filter(alerta => this.esIncidente(alerta));
    const primerEvento = this.eventos.find(evento => evento.malicioso);
    const primeraAlerta = detectadas[0];
    return {
      abiertas: this.alertas.length - decididas.length,
      incidentes: decididas.filter(alerta => alerta.estado === 'Incidente').length,
      correctas, decididas: decididas.length,
      precision: decididas.length ? Math.round(correctas * 100 / decididas.length) : null,
      detecciones: detectadas.length,
      falsosPositivos: this.alertas.length - detectadas.length,
      actividadMaliciosa: primerEvento !== undefined,
      deteccion: primerEvento && primeraAlerta ? (primeraAlerta.paso - primerEvento.paso) / PASOS_POR_MINUTO : null,
    };
  }

  get eventosSinAlerta(): Evento[] {
    const cubiertos = new Set(this.alertas.flatMap(alerta => alerta.eventos));
    return this.eventos.filter(evento => evento.malicioso && !cubiertos.has(evento));
  }

  get lecciones(): string[] {
    const omitidos = this.eventosSinAlerta;
    const lecciones: string[] = [];
    if (this.alertas.some(alerta => alerta.regla === 'R4' && !this.esIncidente(alerta))) {
      lecciones.push('El respaldo documentado generó un falso positivo. Prueba la excepción de R4 para esa cuenta.');
    }
    if (omitidos.some(evento => evento.accion === EXPORTACION)) {
      lecciones.push('Revisa el umbral y la activación de R4 para cubrir la exportación omitida.');
    }
    if (omitidos.some(evento => evento.accion === CAMBIO_CUENTA)) {
      lecciones.push('Considera correlacionar cambios de recuperación con accesos sospechosos.');
    }
    if (omitidos.some(evento => evento.accion === ACCESO)) {
      lecciones.push('Revisa las reglas de acceso y sus umbrales para cubrir los accesos omitidos.');
    }
    if (omitidos.some(evento => evento.dominio || evento.ip && this.indicadores.some(i => i.valor === evento.ip))) {
      lecciones.push('Revisa que R5 esté activa y que el listado de indicadores esté actualizado.');
    }
    if (this.alertas.some(alerta => alerta.estado === 'Abierta')) {
      lecciones.push('Completa el triaje de las alertas pendientes para decidir si requieren contención.');
    }
    return lecciones;
  }

  hora(paso: number): string {
    return new Date(INICIO_UTC + paso * 60_000 / PASOS_POR_MINUTO).toISOString().slice(11, 19);
  }

  contexto(evento: EventoSimulado): string {
    return [evento.detalle, evento.dominio, evento.ubicacion].filter(Boolean).join(' · ');
  }

  cuenta(evento: Evento): string {
    if (!evento.usuario) return '';
    const rol = CUENTAS[evento.usuario]?.rol;
    return rol ? `${evento.usuario} (${rol})` : evento.usuario;
  }

  alertasPorRegla(regla: ReglaId): number {
    return this.alertas.filter(alerta => alerta.regla === regla).length;
  }

  cambiarEscenario(escenario: number): void {
    this.escenario = escenario;
    this.reiniciar();
  }

  alternarReproduccion(): void {
    if (this.reproduciendo) this.pausar();
    else if (!this.cerrado) this.reproducir();
  }

  cambiarVelocidad(velocidad: number): void {
    this.velocidad = velocidad;
    if (this.reproduciendo) {
      this.pausar();
      this.reproducir();
    }
  }

  avanzarMinuto(): void {
    for (let paso = 0; paso < PASOS_POR_MINUTO && !this.cerrado; paso++) this.avanzar();
  }

  reiniciar(): void {
    this.pausar();
    this.paso = 0;
    this.cerrado = false;
    this.viendoInforme = false;
    this.eventos = [];
    this.alertas = [];
    this.seleccionada = undefined;
    this.fallos.clear();
    const escenario = ESCENARIOS[this.escenario];
    this.indicadores = [...escenario.indicadores];
    this.semilla = escenario.semilla;
  }

  terminar(): void {
    this.pausar();
    this.cerrado = true;
    this.viendoInforme = true;
  }

  decidir(alerta: Alerta, estado: Exclude<EstadoAlerta, 'Abierta'>): void {
    if (alerta.estado === 'Abierta') alerta.estado = estado;
  }

  esCorrecta(alerta: Alerta): boolean {
    return (alerta.estado === 'Incidente') === this.esIncidente(alerta);
  }

  explicacion(alerta: Alerta): string {
    const evidencia = alerta.eventos.find(evento => evento.malicioso) ?? alerta.eventos.find(evento => evento.explicacion);
    return evidencia?.explicacion ?? 'La coincidencia con la regla no presenta otros indicios en el escenario.';
  }

  ngOnDestroy(): void { this.pausar(); }

  private esIncidente(alerta: Alerta): boolean {
    return alerta.eventos.some(evento => evento.malicioso);
  }

  private reproducir(): void {
    this.temporizador = setInterval(() => {
      this.avanzar();
      this.cdr.markForCheck();
    }, 900 / this.velocidad);
  }

  private pausar(): void {
    clearInterval(this.temporizador);
    this.temporizador = undefined;
  }

  private avanzar(): void {
    this.paso++;
    const escenario = ESCENARIOS[this.escenario];
    this.generarActividadHabitual();
    if (escenario.aviso?.paso === this.paso) {
      this.indicadores.push(...escenario.aviso.indicadores);
      this.registrar({
        fuente: 'Inteligencia', equipo: 'CSIRT', accion: 'Aviso de indicadores de compromiso',
        detalle: escenario.aviso.indicadores.map(indicador => indicador.valor).join(', '),
      });
    }
    for (const evento of escenario.eventos[this.paso] ?? []) this.registrar(evento);
    if (this.paso === PASOS_TURNO) this.terminar();
  }

  private generarActividadHabitual(): void {
    this.semilla = (Math.imul(1664525, this.semilla) + 1013904223) >>> 0;
    const usuario = ['m.lopez', 'a.mora', 'c.ruiz', 'k.rios'][(this.semilla >>> 16) % 4];
    const ip = `192.0.2.${10 + (this.semilla >>> 8) % 200}`;
    this.registrar(this.semilla % 3 === 0
      ? { fuente: 'Autenticación', equipo: 'SRV-CLAB', usuario, ip, ubicacion: 'Campus', accion: ACCESO, resultado: 'Exitoso' }
      : { fuente: 'Clab', equipo: 'SRV-CLAB', usuario, ip, accion: this.semilla % 3 === 1 ? 'Consulta de disponibilidad' : 'Consulta de equipos' });
  }

  private registrar(datos: EventoSimulado): void {
    const evento = { ...datos, id: this.eventos.length + 1, paso: this.paso };
    this.eventos.push(evento);
    this.correlacionar(evento);
  }

  private correlacionar(evento: Evento): void {
    const usuario = evento.usuario ?? '';
    const cuenta = CUENTAS[usuario];
    const reglas = this.reglas;
    if (evento.accion === ACCESO && usuario) {
      const fallos = (this.fallos.get(usuario) ?? []).filter(fallo => evento.paso - fallo.paso <= 20);
      if (evento.resultado === 'Fallido') {
        fallos.push(evento);
        this.fallos.set(usuario, fallos);
        const recientes = fallos.filter(fallo => evento.paso - fallo.paso <= 10);
        if (recientes.length >= reglas.R1.umbral!.valor) this.alertar('R1', usuario, recientes);
      }
      if (evento.resultado === 'Exitoso') {
        if (fallos.length >= 3) this.alertar('R2', usuario, [...fallos, evento]);
        this.fallos.delete(usuario);
        if (cuenta?.privilegiada && evento.ubicacion && !['Campus', 'Ecuador'].includes(evento.ubicacion)) {
          this.alertar('R3', usuario, [evento]);
        }
      }
      if (cuenta?.deshabilitada) this.alertar('R6', usuario, [evento]);
    }
    if (evento.accion === EXPORTACION && (evento.registros ?? 0) >= reglas.R4.umbral!.valor &&
        !(this.excluirRespaldo && cuenta?.servicio)) {
      this.alertar('R4', usuario, [evento]);
    }
    const indicador = this.indicadores.find(i => i.valor === evento.dominio || i.valor === evento.ip);
    if (indicador) this.alertar('R5', indicador.valor, [evento]);
  }

  private alertar(regla: ReglaId, entidad: string, eventos: Evento[]): void {
    if (!this.reglas[regla].activa) return;
    const anterior = this.alertas.find(alerta => alerta.regla === regla && alerta.entidad === entidad &&
      alerta.estado === 'Abierta' && this.paso - alerta.ultimoPaso <= 20);
    if (anterior) {
      anterior.eventos = [...new Set([...anterior.eventos, ...eventos])];
      anterior.ultimoPaso = this.paso;
      return;
    }
    this.alertas.push({
      id: this.alertas.length + 1, regla, entidad, eventos, paso: this.paso,
      ultimoPaso: this.paso, estado: 'Abierta',
    });
  }
}
