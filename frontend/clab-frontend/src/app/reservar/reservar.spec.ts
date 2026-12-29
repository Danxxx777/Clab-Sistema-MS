import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ReservarComponent } from './reservar';

const API = 'http://localhost:8080';

/** Regresión de guardarReserva() (vista del administrador), que comparte la consulta de bloqueos. */
describe('Reservas del administrador: guardarReserva()', () => {
  let componente: ReservarComponent;
  let http: HttpTestingController;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    componente = TestBed.createComponent(ReservarComponent).componentInstance;
    http = TestBed.inject(HttpTestingController);
    componente.tabActiva = 1;
    componente.resetFormularios();
    Object.assign(componente.formularioReserva, {
      cod_laboratorio: 3, id_periodo: 1, fecha_reserva: '2030-05-11', hora_inicio: '08:00', hora_fin: '10:00',
    });
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  it('CP-10 registra una reserva válida', () => {
    componente.guardarReserva();
    http.expectOne(`${API}/bloqueos`).flush([]);
    http.expectOne(`${API}/reservas/crear-admin`).flush(null);
    http.expectOne(`${API}/reservas/listar`).flush([]);
    expect(componente.toastMensaje).toBe('✅ Reserva creada exitosamente');
  });

  it('CP-11 informa que el horario está ocupado', () => {
    componente.guardarReserva();
    http.expectOne(`${API}/bloqueos`).flush([]);
    http.expectOne(`${API}/reservas/crear-admin`).flush(
      { mensaje: 'El laboratorio ya está reservado en ese horario' }, { status: 400, statusText: 'Bad Request' },
    );
    expect(componente.toastMensaje).toBe('❌ El laboratorio ya está reservado en ese horario');
  });

  it('CP-12 no registra si el laboratorio está bloqueado', () => {
    componente.guardarReserva();
    http.expectOne(`${API}/bloqueos`).flush([
      { codLaboratorio: 3, estado: 'Activo', fechaInicio: '2030-05-10', fechaFin: '2030-05-12' },
    ]);
    http.expectNone(`${API}/reservas/crear-admin`);
    expect(componente.toastMensaje).toBe('❌ El laboratorio está bloqueado en esa fecha');
  });
});
