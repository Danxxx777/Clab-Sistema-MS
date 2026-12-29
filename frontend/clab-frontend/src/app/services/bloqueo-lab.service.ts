import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface BloqueoLabDTO {
  codLaboratorio: number;
  idTipoBloqueo: number;
  motivo: string;
  fechaInicio: string;
  fechaFin: string;
  estado: string;
}

@Injectable({
  providedIn: 'root'
})
export class BloqueoLabService {

  private apiUrl = 'http://localhost:8080/bloqueos';

  constructor(private http: HttpClient) {}

  private getHeaders(): HttpHeaders {
    const idUsuario = localStorage.getItem('idUsuario') || '0';
    return new HttpHeaders({ 'id-usuario': idUsuario });
  }

  listar(): Observable<any[]> {
    return this.http.get<any[]>(this.apiUrl);
  }

  estaBloqueado(codLaboratorio: number, fecha: string): Observable<boolean> {
    return this.listar().pipe(
      map(bloqueos => {
        const fechaReserva = new Date(fecha + 'T00:00:00');
        return bloqueos.some(b => {
          if (Number(b.codLaboratorio) !== Number(codLaboratorio)) return false;
          if (b.estado?.toLowerCase() !== 'activo') return false;
          const inicio = new Date(b.fechaInicio + 'T00:00:00');
          const fin    = new Date(b.fechaFin    + 'T00:00:00');
          return fechaReserva >= inicio && fechaReserva <= fin;
        });
      })
    );
  }

  crear(dto: BloqueoLabDTO): Observable<void> {
    return this.http.post<void>(this.apiUrl, dto, { headers: this.getHeaders() });
  }

  actualizar(id: number, dto: BloqueoLabDTO): Observable<void> {
    return this.http.put<void>(`${this.apiUrl}/${id}`, dto, { headers: this.getHeaders() });
  }

  eliminar(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }
}
