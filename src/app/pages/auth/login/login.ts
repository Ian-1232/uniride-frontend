import { authError } from '../../../core/services/auth-error';
import { ChangeDetectorRef, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ReactiveFormsModule, FormGroup, FormControl, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { HttpErrorResponse } from '@angular/common/http';
import { finalize, TimeoutError } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatCheckboxModule,
    MatCardModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './login.html',
  styleUrl: './login.css'
})
export class LoginComponent {
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);

  readonly verified = inject(ActivatedRoute).snapshot.queryParamMap.get('verificado') === 'true';
  hidePassword = true;
  readonly isLoading = signal(false);
  readonly showWaitingMessage = signal(false);
  showErrorBanner = false;
  showUnverifiedBanner = false;
  errorMessage = '';
  unverifiedMessage = '';

  loginForm = new FormGroup({
    correo: new FormControl('', [
      Validators.required,
      Validators.email,
      Validators.pattern(/^[A-Za-z0-9._%+-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+edu(?:\.[A-Za-z]{2})?$/)
    ]),
    contrasena: new FormControl('', [
      Validators.required,
      Validators.minLength(8)
    ]),
    recordarDispositivo: new FormControl(false)
  });

  togglePasswordVisibility(): void {
    this.hidePassword = !this.hidePassword;
  }

  dismissAlert(type: 'error' | 'unverified'): void {
    if (type === 'error') {
      this.showErrorBanner = false;
    } else {
      this.showUnverifiedBanner = false;
    }
    this.cdr.detectChanges();
  }

  onSubmit(): void {
    if (this.loginForm.invalid || this.isLoading()) {
      this.loginForm.markAllAsTouched();
      return;
    }

    const { correo, contrasena, recordarDispositivo } = this.loginForm.getRawValue();
    if (!correo || !contrasena) return;

    this.isLoading.set(true);
    this.showErrorBanner = false;
    this.showUnverifiedBanner = false;
    const waitingMessageTimer = setTimeout(() => this.showWaitingMessage.set(true), 15_000);

    this.authService.login({ correo: correo.trim().toLowerCase(), contrasena, recordarDispositivo: !!recordarDispositivo })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          clearTimeout(waitingMessageTimer);
          this.showWaitingMessage.set(false);
          this.isLoading.set(false);
        }),
      )
      .subscribe({
        next: (res) => {
          const targetRole = res.usuario!.rol;
          if (targetRole === 'CONDUCTOR') {
            this.router.navigate(['/conductor/dashboard']);
          } else {
            this.router.navigate(['/pasajero/dashboard']);
          }
        },
        error: (err: HttpErrorResponse | TimeoutError) => {
          if (err instanceof TimeoutError) {
            this.showErrorBanner = true;
            this.errorMessage = 'El servidor tardó demasiado en responder. Intenta iniciar sesión nuevamente.';
          } else if (err.status === 409) {
            this.showUnverifiedBanner = true;
            this.unverifiedMessage = authError(err, 'Verifica tu correo antes de iniciar sesión.');
          } else {
            this.showErrorBanner = true;
            this.errorMessage = authError(err, 'No se pudo iniciar sesión. Verifica tus credenciales.');
          }
        },
      });
  }
}
