import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SolicitudesReservaComponent } from './solicitudes-reserva';

const API = 'http://localhost:8080';

/**
 * Pruebas de caracterización de guardarSolicitud().
 * Solo usan lo que el usuario ve (alertas) y lo que se envía por HTTP, por eso
 * se ejecutan sin cambios sobre la versión anterior y la posterior a la reingeniería.
 */
describe('Solicitudes de reserva: guardarSolicitud()', () => {
  let componente: SolicitudesReservaComponent;
  let http: HttpTestingController;

  const bloqueo = (cambios = {}) => ({
    codLaboratorio: 3, estado: 'Activo', fechaInicio: '2030-05-10', fechaFin: '2030-05-12', ...cambios,
  });

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    componente = TestBed.createComponent(SolicitudesReservaComponent).componentInstance;
    http = TestBed.inject(HttpTestingController);

    componente.idUsuario = 7;
    componente.mostrarModal = true;
    componente.tipos = [
      { id_tipo_reserva: 1, nombre_tipo: 'Clase', requiereAsignatura: true },
      { id_tipo_reserva: 2, nombre_tipo: 'Evento', requiereAsignatura: false },
    ];
    componente.solicitudActual = {
      ...componente.nuevaSolicitud(),
      cod_laboratorio: 3, id_asignatura: 5, id_periodo: 1, id_tipo_reserva: 1,
      fecha: '2030-05-20', horaInicio: '08:00', horaFin: '10:00',
      cantidadEstudiantes: 25, motivo: 'Práctica de laboratorio',
    };
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('CP-01 registra una solicitud válida', () => {
    componente.guardarSolicitud();
    expect(componente.guardando).toBe(true);
    http.expectOne(`${API}/bloqueos`).flush([]);

    const registro = http.expectOne(`${API}/reservas/crear`);
    expect(registro.request.method).toBe('POST');
    expect(registro.request.body).toEqual({
      codLaboratorio: 3, idUsuario: 7, idPeriodo: 1, idHorarioAcademico: null, idAsignatura: 5,
      idTipoReserva: 1, fechaReserva: '2030-05-20', horaInicio: '08:00', horaFin: '10:00',
      motivo: 'Práctica de laboratorio', numeroEstudiantes: 25, descripcion: '',
    });
    registro.flush(null);
    http.expectOne(`${API}/reservas/usuario/7`).flush([]);

    expect(componente.notificacionTitulo).toBe('¡Solicitud enviada!');
    expect(componente.mostrarModal).toBe(false);
    expect(componente.guardando).toBe(false);
  });

  it('CP-02 informa que el horario está ocupado y conserva el formulario', () => {
    componente.guardarSolicitud();
    http.expectOne(`${API}/bloqueos`).flush([]);
    http.expectOne(`${API}/reservas/crear`).flush(
      { status: 400, error: 'Error de validación', mensaje: 'El laboratorio ya está reservado en ese horario' },
      { status: 400, statusText: 'Bad Request' },
    );

    expect(componente.notificacionTitulo).toBe('No se pudo reservar');
    expect(componente.notificacionMensaje).toBe('❌ Este laboratorio ya está reservado en ese horario. Elige otro horario.');
    expect(componente.mostrarModal).toBe(true);
    expect(componente.guardando).toBe(false);
  });

  it('CP-03 no registra si el laboratorio está bloqueado en esa fecha', () => {
    componente.solicitudActual.fecha = '2030-05-11';
    componente.guardarSolicitud();
    http.expectOne(`${API}/bloqueos`).flush([bloqueo()]);

    http.expectNone(`${API}/reservas/crear`);
    expect(componente.notificacionTitulo).toBe('Laboratorio bloqueado');
    expect(componente.guardando).toBe(false);
  });

  it.each([
    'cod_laboratorio', 'id_asignatura', 'id_periodo', 'fecha', 'horaInicio', 'horaFin', 'cantidadEstudiantes', 'motivo',
  ])('CP-04 rechaza la solicitud si falta %s', campo => {
    componente.solicitudActual[campo] = campo === 'motivo' ? '   ' : null;
    componente.guardarSolicitud();
    expect(componente.notificacionTitulo).toBe('Campos incompletos');
    expect(componente.guardando).toBe(false);
  });

  it.each([['10:00', '08:00'], ['08:00', '08:00']])('CP-05 rechaza el intervalo %s a %s', (inicio, fin) => {
    componente.solicitudActual.horaInicio = inicio;
    componente.solicitudActual.horaFin = fin;
    componente.guardarSolicitud();
    expect(componente.notificacionTitulo).toBe('Hora inválida');
  });

  it('CP-06 impide solicitar a un usuario bloqueado, antes de cualquier otra validación', () => {
    componente.usuarioBloqueado = true;
    componente.solicitudActual = componente.nuevaSolicitud();
    componente.guardarSolicitud();
    expect(componente.notificacionTitulo).toBe('🔒 Usuario bloqueado');
  });

  it.each([
    ['primer día del bloqueo', '2030-05-10', {}, true],
    ['último día del bloqueo', '2030-05-12', {}, true],
    ['día siguiente al bloqueo', '2030-05-13', {}, false],
    ['bloqueo inactivo', '2030-05-11', { estado: 'Inactivo' }, false],
    ['bloqueo de otro laboratorio', '2030-05-11', { codLaboratorio: 4 }, false],
  ])('CP-07 evalúa la disponibilidad: %s', (_caso, fecha, cambios, bloqueado) => {
    componente.solicitudActual.fecha = fecha;
    componente.guardarSolicitud();
    http.expectOne(`${API}/bloqueos`).flush([bloqueo(cambios)]);
    expect(http.match(`${API}/reservas/crear`)).toHaveLength(bloqueado ? 0 : 1);
  });

  it('CP-08 acepta un tipo de reserva que no requiere asignatura', () => {
    componente.solicitudActual.id_tipo_reserva = 2;
    componente.guardarSolicitud();
    http.expectOne(`${API}/bloqueos`).flush([]);
    expect(http.expectOne(`${API}/reservas/crear`).request.body.idAsignatura).toBeNull();
  });

  it.each([
    ['Laboratorio bloqueado por mantenimiento', '❌ El laboratorio está bloqueado en esa fecha.'],
    ['El período no está activo', '❌ El período no está activo'],
  ])('CP-09 traduce el error del servidor "%s"', (mensaje, esperado) => {
    componente.guardarSolicitud();
    http.expectOne(`${API}/bloqueos`).flush([]);
    http.expectOne(`${API}/reservas/crear`).flush({ mensaje }, { status: 400, statusText: 'Bad Request' });
    expect(componente.notificacionMensaje).toBe(esperado);
  });
});
