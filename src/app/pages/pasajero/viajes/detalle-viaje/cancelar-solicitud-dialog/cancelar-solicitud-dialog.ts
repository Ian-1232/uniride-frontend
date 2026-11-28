import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { finalize } from 'rxjs';
import { SolicitudesPasajeroService } from '../../../../../core/services/solicitudes-pasajero.service';
import { ReportesStatePanel } from '../../../../reportes/shared/reportes-state-panel/reportes-state-panel';
import { segundosParaSalida } from '../../../../../core/models/coordinacion.models';
import { SolicitudRespuesta } from '../../../../../core/models/viajes.models';
import { pasajeroError } from '../../shared/pasajero-query';
export interface CancelacionResultado {
  readonly solicitud?: SolicitudRespuesta;
  readonly refrescar?: boolean;
}
@Component({
  selector: 'app-cancelar-solicitud-dialog',
  imports: [MatDialogModule, ReportesStatePanel],
  templateUrl: './cancelar-solicitud-dialog.html',
  styleUrl: './cancelar-solicitud-dialog.css',
})
export class CancelarSolicitudDialog {
  protected readonly solicitud = inject<SolicitudRespuesta>(MAT_DIALOG_DATA);
  protected readonly aceptada = this.solicitud.estado === 'ACEPTADA';
  private readonly ref = inject(MatDialogRef<CancelarSolicitudDialog, CancelacionResultado>);
  private readonly service = inject(SolicitudesPasajeroService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly missing = signal(false);
  protected cancelar(): void {
    if (!this.busy()) this.ref.close();
  }
  protected actualizar(): void {
    if (!this.busy()) this.ref.close({ refrescar: true });
  }
  protected confirmar(): void {
    if (this.busy() || this.missing() || (!this.aceptada && this.solicitud.estado !== 'PENDIENTE'))
      return;
    if (!(segundosParaSalida(this.solicitud) > 0)) {
      this.error.set('La hora de salida ya pasó. Actualiza los datos del viaje.');
      this.missing.set(true);
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.ref.disableClose = true;
    this.service
      .cancelar(this.solicitud.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.busy.set(false);
          this.ref.disableClose = false;
        }),
      )
      .subscribe({
        next: (solicitud) => {
          if (
            solicitud?.estado === 'CANCELADA' &&
            solicitud.id === this.solicitud.id &&
            solicitud.viajeId === this.solicitud.viajeId
          ) {
            this.ref.close({ solicitud });
          } else {
            this.error.set('No se pudo verificar la cancelación. Actualiza los datos.');
            this.missing.set(true);
          }
        },
        error: (error: HttpErrorResponse) => {
          this.error.set(pasajeroError(error));
          this.missing.set(error.status === 404);
        },
      });
  }
}
