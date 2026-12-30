import { HttpClientModule, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectorRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ReporteFallasComponent } from './reporteFallas';

const API = 'http://localhost:8080';
const DESCRIPCION = 'El monitor no enciende';

/**
 * Pruebas de caracterización del registro de fallas (formulario manual y rápido).
 * Solo usan el formulario, los mensajes que ve el usuario y las peticiones HTTP, por eso
 * se ejecutan sin cambios sobre la versión anterior y la posterior a la reingeniería.
 */
describe('Incidencias: registro de fallas', () => {
  let fixture: ComponentFixture<ReporteFallasComponent>;
  let componente: ReporteFallasComponent;
  let http: HttpTestingController;

  const laboratorio = { codLaboratorio: 2, nombreLab: 'Redes' };
  const equipo = { idEquipo: 5, nombreEquipo: 'Computadora', marca: 'Dell', modelo: 'OptiPlex' };
  const datosEnviados = { codLaboratorio: 2, idEquipo: 5, descripcionFalla: DESCRIPCION, idUsuario: 90 };

  const responderCarga = (reportes: unknown[] = []) => {
    http.expectOne(`${API}/reportes/listar`).flush(reportes);
    http.expectOne(`${API}/equipos/porLaboratorio/2`).flush([equipo]);
  };

  // En la pantalla real, el clic o la escritura avisan a Angular del cambio.
  const refrescar = () => {
    fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
  };

  // Los <select> entregan texto; la API recibe números.
  const abrirManual = () => {
    componente.abrirModal();
    componente.reporteForm.setValue({ codLaboratorio: '2', idEquipo: '5', descripcionFalla: DESCRIPCION });
    refrescar();
  };
  const abrirRapido = () => {
    componente.abrirModalReportarEquipo({ ...equipo, ...laboratorio });
    componente.reporteRapidoForm.setValue({ descripcionFalla: DESCRIPCION });
    refrescar();
  };

  const manual = {
    abrir: abrirManual,
    formulario: () => componente.reporteForm,
    abierto: () => componente.mostrarModal,
    exito: '✅ Reporte creado correctamente',
    error: '❌ Error al crear el reporte',
  };
  const rapido = {
    abrir: abrirRapido,
    formulario: () => componente.reporteRapidoForm,
    abierto: () => componente.mostrarModalReportarEquipo,
    exito: '✅ Reporte enviado correctamente',
    error: '❌ Error al enviar el reporte',
  };
  const formularios = [['manual', manual], ['rápido', rapido]] as const;

  const enviar = () =>
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit', { cancelable: true }));
  const botonGuardar = (): HTMLButtonElement => fixture.nativeElement.querySelector('.btn-guardar');

  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.setItem('idUsuario', '90');
    sessionStorage.setItem('rol', 'Administradorr');
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    // El componente importa el cliente HTTP real; se retira para usar el de pruebas.
    TestBed.overrideComponent(ReporteFallasComponent, { remove: { imports: [HttpClientModule] } });
    fixture = TestBed.createComponent(ReporteFallasComponent);
    componente = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(`${API}/laboratorios/listar`).flush([laboratorio]);
    responderCarga();
  });

  afterEach(() => {
    http.verify();
    vi.clearAllTimers();
    vi.useRealTimers();
    sessionStorage.clear();
  });

  it.each(formularios)('FAL-01 formulario %s: registra una falla válida', (_nombre, f) => {
    f.abrir();
    expect(botonGuardar().disabled).toBe(false);
    enviar();
    expect(componente.cargando).toBe(true);

    const peticion = http.expectOne(`${API}/reportes/crear`);
    expect(peticion.request.method).toBe('POST');
    expect(peticion.request.body).toEqual(datosEnviados);
    peticion.flush(null);
    responderCarga([{ idReporte: 1, equipo, laboratorio }]);
    vi.advanceTimersByTime(100);

    expect(componente.toastMensaje).toBe(f.exito);
    expect(componente.toastTipo).toBe('success');
    expect(f.abierto()).toBe(false);
    expect(componente.cargando).toBe(false);
    expect(componente.todosLosEquipos).toEqual([]); // el equipo reportado sale de la lista
  });

  it.each(formularios)('FAL-02 formulario %s: informa el error del servidor y conserva los datos', (_nombre, f) => {
    f.abrir();
    enviar();
    http.expectOne(`${API}/reportes/crear`).flush({}, { status: 500, statusText: 'Error' });
    vi.advanceTimersByTime(100);

    expect(componente.toastMensaje).toBe(f.error);
    expect(componente.toastTipo).toBe('error');
    expect(f.abierto()).toBe(true);
    expect(f.formulario().value.descripcionFalla).toBe(DESCRIPCION);
    expect(componente.cargando).toBe(false);
  });

  const comprobarRechazo = (f: typeof manual, campo: string, valor: unknown) => {
    f.abrir();
    f.formulario().patchValue({ [campo]: valor });
    refrescar();
    expect(botonGuardar().disabled).toBe(true);
    enviar();

    http.expectNone(`${API}/reportes/crear`);
    expect(f.formulario().get(campo)?.touched).toBe(true);
    expect(f.abierto()).toBe(true);
    expect(componente.cargando).toBe(false);
  };

  it.each(['codLaboratorio', 'idEquipo', 'descripcionFalla'])(
    'FAL-03 formulario manual: no envía sin %s', campo => comprobarRechazo(manual, campo, ''));

  it('FAL-04 formulario rápido: no envía sin descripcionFalla', () =>
    comprobarRechazo(rapido, 'descripcionFalla', ''));

  it('FAL-05 formulario rápido: no envía sin equipo seleccionado', () => {
    abrirRapido();
    componente.equipoSeleccionado = null;
    enviar();
    http.expectNone(`${API}/reportes/crear`);
    expect(componente.cargando).toBe(false);
  });

  const casosLongitud = formularios.flatMap(([nombre, f]) =>
    ([[9, false], [10, true], [500, true], [501, false]] as const).map(
      ([largo, valido]) => [nombre, largo, valido, f] as const));

  it.each(casosLongitud)('FAL-06 formulario %s: descripción de %i caracteres, válida: %s', (_n, largo, valido, f) => {
    if (!valido) return comprobarRechazo(f, 'descripcionFalla', 'a'.repeat(largo));
    f.abrir();
    f.formulario().patchValue({ descripcionFalla: 'a'.repeat(largo) });
    enviar();
    expect(http.expectOne(`${API}/reportes/crear`).request.body.descripcionFalla).toHaveLength(largo);
  });
});
