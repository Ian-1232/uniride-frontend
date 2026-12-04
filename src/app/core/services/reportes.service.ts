import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { timeout } from 'rxjs';
import { HistoryExportFilters, localIsoDate } from '../models/exportar-historial.models';
import { environment } from '../../../environments/environment';
import {
  AnalisisSemanalRespuesta,
  EstadisticasRespuesta,
  RankingRutasRespuesta,
} from '../models/reportes.models';

@Injectable({ providedIn: 'root' })
export class ReportesService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/estadisticas`;

  resumen() {
    return this.http.get<EstadisticasRespuesta>(this.url);
  }
  semana() {
    return this.http.get<AnalisisSemanalRespuesta>(`${this.url}/semana`);
  }
  rutas() {
    return this.http.get<RankingRutasRespuesta>(`${this.url}/rutas`);
  }

  exportarHistorial(filters: HistoryExportFilters) {
    let params = new HttpParams().set('tipo', filters.tipo);
    for (const clave of ['desde', 'hasta'] as const) {
      const fecha = filters[clave];
      if (fecha) params = params.set(clave, fecha instanceof Date ? localIsoDate(fecha) : fecha);
    }
    return this.http
      .get(`${environment.apiUrl}/historial/pdf`, {
        params,
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(timeout(30_000));
  }
}
