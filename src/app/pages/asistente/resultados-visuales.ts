import { ResultadoAgente } from '../../core/models/agente.models';
import { HistoryTripType, parseLocalIsoDate } from '../../core/models/exportar-historial.models';
import {
  CursoRespuesta,
  DIAS_CURSO,
  diaCurso,
  segundosHora,
} from '../../core/models/horarios.models';
import { isPdfFilename } from '../reportes/shared/historial-pdf';

export interface DescargaHistorial {
  readonly nombreArchivo: string;
  readonly desde: string | null;
  readonly hasta: string | null;
  readonly tipo: HistoryTripType;
  readonly periodo: string;
}

const fecha = new Intl.DateTimeFormat('es-PE', { dateStyle: 'long' });

export function leerDescarga(datos: unknown): DescargaHistorial | null {
  if (!datos || typeof datos !== 'object') return null;
  const { nombreArchivo, desde, hasta, tipo, urlDescarga } = datos as Record<string, unknown>;
  if (
    !isPdfFilename(nombreArchivo) ||
    (tipo !== 'todos' && tipo !== 'conductor' && tipo !== 'pasajero')
  )
    return null;
  const inicio = parseLocalIsoDate(desde);
  const fin = parseLocalIsoDate(hasta);
  if ((desde != null && !inicio) || (hasta != null && !fin) || (inicio && fin && inicio > fin))
    return null;

  const prefijo = '/api/historial/pdf?';
  if (
    typeof urlDescarga !== 'string' ||
    !urlDescarga.startsWith(prefijo) ||
    urlDescarga.includes('#')
  )
    return null;
  const recibidos = new URLSearchParams(urlDescarga.slice(prefijo.length));
  const esperados = new URLSearchParams({ tipo });
  if (typeof desde === 'string') esperados.set('desde', desde);
  if (typeof hasta === 'string') esperados.set('hasta', hasta);
  if (
    recibidos.size !== esperados.size ||
    [...esperados].some(([clave, valor]) => recibidos.get(clave) !== valor)
  )
    return null;

  const periodo =
    inicio && fin
      ? fecha.formatRange(inicio, fin)
      : inicio
        ? 'Desde el ' + fecha.format(inicio)
        : fin
          ? 'Hasta el ' + fecha.format(fin)
          : 'Historial completo';
  return {
    nombreArchivo,
    desde: esperados.get('desde'),
    hasta: esperados.get('hasta'),
    tipo,
    periodo,
  };
}

export function leerCursos(items: readonly unknown[]) {
  const cursos = new Map<number, CursoRespuesta>();
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const { id, nombre, dia, horaInicio, horaFin } = item as Record<string, unknown>;
    const diaCanonico = typeof dia === 'string' ? diaCurso(dia) : '';
    if (
      typeof id !== 'number' ||
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      cursos.has(id) ||
      typeof nombre !== 'string' ||
      !nombre.trim() ||
      !DIAS_CURSO.some((valido) => valido === diaCanonico) ||
      typeof horaInicio !== 'string' ||
      typeof horaFin !== 'string' ||
      !(segundosHora(horaInicio) < segundosHora(horaFin))
    )
      continue;
    cursos.set(id, { id, nombre, dia: diaCanonico, horaInicio, horaFin });
  }
  return { cursos: [...cursos.values()], omitidos: items.length - cursos.size };
}

export function itemsPagina(datos: unknown): readonly unknown[] | null {
  return datos && typeof datos === 'object' && 'items' in datos && Array.isArray(datos.items)
    ? datos.items
    : null;
}

export function leerPaginacion(datos: unknown) {
  const items = itemsPagina(datos);
  if (!items) return null;
  const { pagina, tamano, total, hayMas } = datos as Record<string, unknown>;
  if (
    typeof pagina !== 'number' ||
    !Number.isSafeInteger(pagina) ||
    pagina < 0 ||
    typeof tamano !== 'number' ||
    !Number.isSafeInteger(tamano) ||
    tamano <= 0 ||
    typeof total !== 'number' ||
    !Number.isSafeInteger(total) ||
    total < 0
  )
    return null;
  const inicio = pagina * tamano;
  const restantes = total - inicio;
  const haySiguiente = restantes > tamano;
  if (
    !Number.isSafeInteger(inicio) ||
    items.length !== Math.max(0, Math.min(tamano, restantes)) ||
    hayMas !== haySiguiente
  )
    return null;
  return { pagina, total, hayMas, mostrados: items.length };
}

/** El backend también agrupa las tarjetas de todas las consultas en listas de nivel superior. */
export function agruparTarjetas<T extends object>(
  tarjetas: readonly T[],
  resultados: readonly ResultadoAgente[],
  tipos: readonly string[],
  claves: readonly (keyof T)[],
) {
  const asociadas = new Set<T>();
  const grupos: { items: readonly T[]; paginacion: ReturnType<typeof leerPaginacion> }[] = [];
  for (const resultado of resultados) {
    if (!tipos.includes(resultado.tipo)) continue;
    const items = itemsPagina(resultado.datos);
    if (!items?.length) continue;
    const visibles = new Set<T>();
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const tarjeta = tarjetas.find((t) =>
        claves.every((clave) => t[clave] === (item as Partial<T>)[clave]),
      );
      if (tarjeta) visibles.add(tarjeta);
    }
    if (!visibles.size) continue;
    for (const tarjeta of visibles) asociadas.add(tarjeta);
    grupos.push({
      items: [...visibles],
      paginacion: visibles.size === items.length ? leerPaginacion(resultado.datos) : null,
    });
  }
  // Una tarjeta puede aparecer en varias consultas y repetirse en el DTO de nivel superior.
  const asignadas = [...asociadas];
  const sinGrupo = tarjetas.filter(
    (tarjeta) => !asignadas.some((otra) => claves.every((clave) => tarjeta[clave] === otra[clave])),
  );
  if (sinGrupo.length) grupos.push({ items: sinGrupo, paginacion: null });
  return grupos;
}
