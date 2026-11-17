import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuditoriaComponent } from '../auditoria';
import { SimuladorSiemComponent } from './simulador-siem';

describe('Simulador SIEM de Auditoría', () => {
  function simularTurno(siem: SimuladorSiemComponent): void {
    for (let minuto = 0; minuto < 50; minuto++) siem.avanzarMinuto();
  }

  it('correlaciona la credencial comprometida, permite el triaje y muestra el informe', () => {
    const fixture = TestBed.createComponent(SimuladorSiemComponent);
    const siem = fixture.componentInstance;
    simularTurno(siem);

    expect(siem.minutos).toBe(50);
    expect(siem.alertas.map(alerta => alerta.regla)).toEqual(['R1', 'R2', 'R3', 'R4', 'R5', 'R4', 'R3', 'R6']);
    expect(siem.metricas.deteccion).toBe(1);
    expect(siem.eventosSinAlerta).toHaveLength(0);
    siem.decidir(siem.alertas[0], 'Incidente');
    siem.decidir(siem.alertas.find(alerta => alerta.entidad === 'svc-respaldo')!, 'Cerrada sin incidente');
    expect(siem.metricas).toMatchObject({ incidentes: 1, correctas: 2, decididas: 2 });

    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Informe del turno');
    siem.avanzarMinuto();
    expect(siem.minutos).toBe(50);
  });

  it('actualiza los IoC y refleja el alcance de las reglas en cada escenario', () => {
    const siem = TestBed.createComponent(SimuladorSiemComponent).componentInstance;
    siem.cambiarEscenario(1);
    expect(siem.indicadores).toHaveLength(0);
    siem.reglas.R5.activa = false;
    siem.excluirRespaldo = true;
    simularTurno(siem);
    expect(siem.indicadores.map(indicador => indicador.valor)).toEqual(['acceso-clab.example', '203.0.113.80']);
    expect(siem.alertas.map(alerta => alerta.regla)).toEqual(['R1', 'R2']);
    expect(siem.eventosSinAlerta).toHaveLength(7);

    siem.cambiarEscenario(2);
    expect(siem.eventos).toHaveLength(0);
    simularTurno(siem);
    expect(siem.metricas.detecciones).toBe(0);
    expect(siem.eventosSinAlerta).toHaveLength(0);
  });

  it('abre la pestaña desde Auditoría y conserva el turno al volver desde Registros', () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(AuditoriaComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne('http://localhost:8080/auditoria/listar').flush([]);
    http.expectOne('http://localhost:8080/auditoria/sesiones-activas').flush([]);
    http.expectOne('http://localhost:8080/auditoria/stats-bd').flush({});

    const vista: HTMLElement = fixture.nativeElement;
    const abrir = (nombre: string) => {
      [...vista.querySelectorAll<HTMLButtonElement>('.tab')].find(tab => tab.textContent?.trim() === nombre)!.click();
      fixture.detectChanges();
    };
    abrir('Simulador SIEM');
    const simulador = vista.querySelector<HTMLElement>('app-simulador-siem')!;
    expect(simulador.hidden).toBe(false);
    expect(vista.querySelector('.stats-bar')).toBeNull();
    const controles = [...simulador.querySelectorAll<HTMLButtonElement>('button')];
    controles.find(boton => boton.textContent?.trim() === 'Avanzar 1 minuto')!.click();
    fixture.detectChanges();
    expect(simulador.textContent).toContain('1 / 50 min');
    controles.find(boton => boton.textContent?.trim() === 'Reanudar')!.click();
    fixture.detectChanges();
    abrir('Registros');
    expect(simulador.hidden).toBe(true);
    expect(vista.querySelector('.stats-bar')).not.toBeNull();
    abrir('Simulador SIEM');
    expect(simulador.textContent).toContain('Reanudar');
    expect(simulador.textContent).toContain('1 / 50 min');
    http.verify();
  });
});
