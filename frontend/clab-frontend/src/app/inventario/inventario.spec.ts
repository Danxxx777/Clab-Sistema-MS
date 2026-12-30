import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Equipo } from '../interfaces/Equipo.model';
import { InventarioComponent } from './inventario';

const API = 'http://localhost:8080/equipos';

/**
 * Pruebas de caracterización de guardarEquipo().
 * Solo usan los mensajes que ve el usuario y las peticiones HTTP, por eso se
 * ejecutan sin cambios sobre la versión anterior y la posterior a la reingeniería.
 */
describe('Inventario de equipos: guardarEquipo()', () => {
  let componente: InventarioComponent;
  let http: HttpTestingController;

  const equipo: Equipo = {
    id: 5, noSerie: 'SN-001', nombre: 'Computadora', marca: 'Dell', modelo: 'OptiPlex 7090',
    idTipoEquipo: 3, nombreTipoEquipo: 'Computadoras', codLaboratorio: 2, nombreLaboratorio: 'Redes',
    estado: 'OPERATIVO', fechaAdquisicion: '2026-03-18', ubicacionFisica: 'Puesto 01',
  };

  const datosEnviados = {
    numeroSerie: 'SN-001', nombreEquipo: 'Computadora', marca: 'Dell', modelo: 'OptiPlex 7090',
    idTipoEquipo: 3, codLaboratorio: 2, estado: 'OPERATIVO', ubicacionFisica: 'Puesto 01',
    fechaAdquisicion: '2026-03-18',
  };

  const abrirAlta = () => {
    componente.abrirModalEquipo();
    componente.formEquipo = { ...equipo, id: 0 };
  };
  const abrirEdicion = () => componente.editarEquipo(equipo);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    componente = TestBed.createComponent(InventarioComponent).componentInstance;
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('INV-01 registra un equipo con todos sus datos y su laboratorio', () => {
    abrirAlta();
    componente.guardarEquipo();

    const peticion = http.expectOne(API);
    expect(peticion.request.method).toBe('POST');
    expect(peticion.request.body).toEqual(datosEnviados);
    peticion.flush(null);
    http.expectOne({ method: 'GET', url: API }).flush([]);

    expect(componente.toastMensaje).toBe('✅ Equipo creado correctamente');
    expect(componente.toastTipo).toBe('success');
    expect(componente.mostrarModalEquipo).toBe(false);
  });

  it('INV-02 edita el equipo seleccionado y conserva los datos no modificados', () => {
    abrirEdicion();
    componente.formEquipo.nombre = 'Computadora editada';
    componente.guardarEquipo();

    const peticion = http.expectOne(`${API}/5`);
    expect(peticion.request.method).toBe('PUT');
    expect(peticion.request.body).toEqual({ ...datosEnviados, nombreEquipo: 'Computadora editada' });
    peticion.flush(null);
    http.expectOne({ method: 'GET', url: API }).flush([]);

    expect(componente.toastMensaje).toBe('✅ Equipo actualizado correctamente');
    expect(componente.toastTipo).toBe('success');
    expect(componente.mostrarModalEquipo).toBe(false);
  });

  it('INV-03 envía el laboratorio nuevo cuando se cambia en la edición', () => {
    abrirEdicion();
    componente.formEquipo.codLaboratorio = 4;
    componente.guardarEquipo();
    expect(http.expectOne(`${API}/5`).request.body).toEqual({ ...datosEnviados, codLaboratorio: 4 });
  });

  const obligatorios: [keyof Equipo, unknown, string][] = [
    ['noSerie', '  ', 'El número de serie es obligatorio'],
    ['nombre', '  ', 'El nombre es obligatorio'],
    ['marca', '  ', 'La marca es obligatoria'],
    ['modelo', '  ', 'El modelo es obligatorio'],
    ['idTipoEquipo', 0, 'Seleccione un tipo de equipo'],
    ['codLaboratorio', 0, 'Seleccione un laboratorio'],
    ['fechaAdquisicion', '', 'La fecha de adquisición es obligatoria'],
    ['ubicacionFisica', '  ', 'La ubicación física es obligatoria'],
  ];

  const comprobarRechazo = (mensaje: string) => {
    componente.guardarEquipo();
    expect(componente.toastMensaje).toBe(mensaje);
    expect(componente.toastTipo).toBe('error');
    expect(componente.mostrarModalEquipo).toBe(true);
  };

  it.each(obligatorios)('INV-04 el alta exige %s', (campo, valor, mensaje) => {
    abrirAlta();
    Object.assign(componente.formEquipo, { [campo]: valor });
    comprobarRechazo(mensaje);
  });

  it.each(obligatorios)('INV-05 la edición exige %s', (campo, valor, mensaje) => {
    abrirEdicion();
    Object.assign(componente.formEquipo, { [campo]: valor });
    comprobarRechazo(mensaje);
  });

  it('INV-06 rechaza un número de serie con caracteres no permitidos', () => {
    abrirAlta();
    componente.formEquipo.noSerie = 'SN 001#';
    comprobarRechazo('El número de serie solo puede contener letras, números y guiones');
  });

  it('INV-07 muestra primero el error del primer campo incompleto', () => {
    componente.abrirModalEquipo();
    comprobarRechazo('El número de serie es obligatorio');
  });

  it.each([
    ['INV-08 informa el error del alta', abrirAlta, API, 'Error al crear equipo'],
    ['INV-09 informa el error de la edición', abrirEdicion, `${API}/5`, 'Error al actualizar equipo'],
  ])('%s y conserva el formulario', (_caso, abrir, url, mensaje) => {
    abrir();
    componente.guardarEquipo();
    http.expectOne(url).flush({}, { status: 400, statusText: 'Bad Request' });

    expect(componente.toastMensaje).toBe(mensaje);
    expect(componente.toastTipo).toBe('error');
    expect(componente.mostrarModalEquipo).toBe(true);
  });
});
