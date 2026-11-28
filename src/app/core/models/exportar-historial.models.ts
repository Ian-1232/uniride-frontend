import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export type HistoryTripType = 'todos' | 'conductor' | 'pasajero';

export type HistoryExportState =
  'disponible' | 'sin-resultados' | 'preparando' | 'descargado' | 'error';

export interface HistoryExportFilters {
  readonly desde: Date | string | null;
  readonly hasta: Date | string | null;
  readonly tipo: HistoryTripType;
}

export function localIsoDate(date: Date): string {
  if (!Number.isFinite(date.getTime())) throw new Error('Fecha inválida');
  return `${String(date.getFullYear()).padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function parseLocalIsoDate(value: unknown): Date | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + 'T12:00:00');
  return Number.isFinite(date.getTime()) && localIsoDate(date) === value ? date : null;
}

function dateOnlyValue(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

export const dateRangeValidator: ValidatorFn = (
  control: AbstractControl,
): ValidationErrors | null => {
  const from = control.get('desde')?.value as Date | null | undefined;
  const to = control.get('hasta')?.value as Date | null | undefined;

  if ([from, to].some((date) => date instanceof Date && !Number.isFinite(date.getTime()))) {
    return { invalidDate: true };
  }

  if (!(from instanceof Date) || !(to instanceof Date)) {
    return null;
  }

  return dateOnlyValue(from) > dateOnlyValue(to) ? { dateRange: true } : null;
};
