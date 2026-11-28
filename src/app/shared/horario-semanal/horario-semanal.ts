import { Component, computed, input, signal } from '@angular/core';
import {
  agruparCursos,
  CursoRespuesta,
  FIN_CLASES,
  horaCurso,
  INICIO_CLASES,
  segundosHora,
} from '../../core/models/horarios.models';

const SEGUNDOS_POR_HORA = 3600;
const MARGEN_HORAS = 0.25;

@Component({
  selector: 'app-horario-semanal',
  templateUrl: './horario-semanal.html',
  styleUrl: './horario-semanal.css',
})
export class HorarioSemanal {
  readonly cursos = input.required<readonly CursoRespuesta[]>();
  protected readonly vista = signal<'semana' | 'lista'>('semana');
  protected readonly hora = horaCurso;
  protected readonly dias = computed(() => agruparCursos(this.cursos()));
  protected readonly semana = computed(() => {
    const cursos = this.cursos();
    if (!cursos.length) return null;
    const primero = Math.min(...cursos.map((c) => segundosHora(c.horaInicio))) / SEGUNDOS_POR_HORA;
    const ultimo = Math.max(...cursos.map((c) => segundosHora(c.horaFin))) / SEGUNDOS_POR_HORA;
    const inicioHabitual = segundosHora(INICIO_CLASES) / SEGUNDOS_POR_HORA;
    const finHabitual = segundosHora(FIN_CLASES) / SEGUNDOS_POR_HORA;
    const inicio = Math.floor(Math.min(primero, Math.max(primero - MARGEN_HORAS, inicioHabitual)));
    const fin = Math.ceil(Math.max(ultimo, Math.min(ultimo + MARGEN_HORAS, finHabitual)));
    const horas = Array.from(
      { length: fin - inicio + 1 },
      (_, i) => String(inicio + i).padStart(2, '0') + ':00',
    );

    const dias = this.dias().map(({ dia, cursos }) => {
      const carriles: number[] = [];
      const bloques = cursos.map((curso) => {
        const desde = segundosHora(curso.horaInicio) / SEGUNDOS_POR_HORA;
        const hasta = segundosHora(curso.horaFin) / SEGUNDOS_POR_HORA;
        const disponible = carriles.findIndex((ocupadoHasta) => ocupadoHasta <= desde);
        const carril = disponible < 0 ? carriles.length : disponible;
        carriles[carril] = hasta;
        const nombre = curso.nombre.trim().toLowerCase();
        const color = [...nombre].reduce((suma, letra) => suma + letra.charCodeAt(0), 0) % 4;
        return {
          curso,
          carril,
          color,
          inicio: (100 * (desde - inicio)) / (fin - inicio),
          duracion: (100 * (hasta - desde)) / (fin - inicio),
        };
      });
      return { dia, bloques, carriles: Math.max(1, carriles.length) };
    });
    return { horas, dias };
  });
}
