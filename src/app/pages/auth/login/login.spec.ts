import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { LoginComponent } from './login';
import { AuthService } from '../../../core/services/auth.service';
import { AuthRespuesta } from '../../../core/models/auth.models';

describe('LoginComponent (US02 - Iniciar Sesión)', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let component: LoginComponent;
  let authService: AuthService;
  let router: Router;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    authService = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
    fixture.detectChanges();
  }, 30000);

  it('debe crearse correctamente', () => {
    expect(component).toBeTruthy();
  });

  it('el formulario debe ser inválido al inicializarse con campos vacíos', () => {
    expect(component.loginForm.valid).toBe(false);
  });

  it('debe rechazar correos no institucionales (ej. @gmail.com)', () => {
    const correoControl = component.loginForm.controls.correo;
    correoControl.setValue('estudiante@gmail.com');
    expect(correoControl.valid).toBe(false);
    expect(correoControl.hasError('pattern')).toBe(true);
  });

  it('debe aceptar correos con dominio universitario @*.edu.pe', () => {
    const correoControl = component.loginForm.controls.correo;
    correoControl.setValue('u202323115@upc.edu.pe');
    expect(correoControl.valid).toBe(true);
  });

  it('debe alternar la visibilidad de la contraseña', () => {
    expect(component.hidePassword).toBe(true);
    component.togglePasswordVisibility();
    expect(component.hidePassword).toBe(false);
    component.togglePasswordVisibility();
    expect(component.hidePassword).toBe(true);
  });

  it('debe iniciar sesión y redirigir a dashboard de conductor si el rol es CONDUCTOR', () => {
    const navigateSpy = vi.spyOn(router, 'navigate').mockImplementation(async () => true);
    const mockAuthRespuesta: AuthRespuesta = {
      token: 'mock-jwt-conductor',
      mensaje: 'Inicio de sesión exitoso',
      usuario: {
        id: 1,
        correo: 'conductor@upc.edu.pe',
        nombre: 'Carlos',
        rol: 'CONDUCTOR',
        cuentaVerificada: true,
      },
    };

    vi.spyOn(authService, 'login').mockReturnValue(of(mockAuthRespuesta));

    component.loginForm.setValue({
      correo: 'conductor@upc.edu.pe',
      contrasena: 'MoviUni2026!',
      recordarDispositivo: true,
    });

    component.onSubmit();

    expect(authService.login).toHaveBeenCalledWith({
      correo: 'conductor@upc.edu.pe',
      contrasena: 'MoviUni2026!',
      recordarDispositivo: true,
    });
    expect(navigateSpy).toHaveBeenCalledWith(['/conductor/dashboard']);
    expect(component.showErrorBanner).toBe(false);
  });

  it('debe activar banner de cuenta no verificada en error 409', () => {
    vi.spyOn(authService, 'login').mockReturnValue(
      throwError(() => ({
        status: 409,
        error: { mensaje: 'Cuenta no verificada. Ingrese el código enviado por correo.' },
      }))
    );

    component.loginForm.setValue({
      correo: 'no.verificado@upc.edu.pe',
      contrasena: 'MoviUni2026!',
      recordarDispositivo: false,
    });

    component.onSubmit();

    expect(component.showUnverifiedBanner).toBe(true);
    expect(component.unverifiedMessage).toContain('Cuenta no verificada');
    expect(component.showErrorBanner).toBe(false);
  });

  it('debe activar banner de error en credenciales inválidas (401)', () => {
    vi.spyOn(authService, 'login').mockReturnValue(
      throwError(() => ({
        status: 401,
        error: { mensaje: 'Correo o contraseña incorrectos' },
      }))
    );

    component.loginForm.setValue({
      correo: 'alumno@upc.edu.pe',
      contrasena: 'ClaveIncorrecta1!',
      recordarDispositivo: false,
    });

    component.onSubmit();

    expect(component.showErrorBanner).toBe(true);
    expect(component.errorMessage).toContain('Correo o contraseña incorrectos');
  });

  describe('cuando el servidor tarda en responder', () => {
    const credentials = { correo: 'alumna@upc.edu.pe', contrasena: 'MoviUni2026!' };
    const loginUrl = '/api/auth/login';
    let http: HttpTestingController;
    let page: HTMLElement;
    let submitButton: HTMLButtonElement;

    beforeEach(() => {
      http = TestBed.inject(HttpTestingController);
      page = fixture.nativeElement;
      submitButton = page.querySelector<HTMLButtonElement>('button[type="submit"]')!;
      component.loginForm.setValue({ ...credentials, recordarDispositivo: false });
      fixture.detectChanges();
      vi.spyOn(router, 'navigate').mockResolvedValue(true);
      vi.useFakeTimers();
    });

    afterEach(() => {
      try {
        http.verify();
      } finally {
        authService.clearSession();
        vi.useRealTimers();
      }
    });

    it('mantiene un solo POST en curso y acepta una respuesta válida tras 120 segundos', () => {
      const status = page.querySelector('[role="status"]');
      expect(status).not.toBeNull();
      expect(status?.textContent?.trim()).toBe('');

      component.onSubmit();
      fixture.detectChanges();
      const request = http.expectOne({ method: 'POST', url: loginUrl });
      expect(request.request.body).toEqual(credentials);
      expect(submitButton.disabled).toBe(true);

      vi.advanceTimersByTime(14_999);
      fixture.detectChanges();
      expect(status?.textContent?.trim()).toBe('');

      vi.advanceTimersByTime(1);
      fixture.detectChanges();
      expect(status?.textContent).toContain('El servidor podría estar iniciándose. Tu solicitud sigue en curso.');

      component.onSubmit();
      vi.advanceTimersByTime(105_000);
      fixture.detectChanges();
      http.expectNone(loginUrl);
      expect(request.cancelled).toBe(false);
      expect(submitButton.disabled).toBe(true);
      expect(router.navigate).not.toHaveBeenCalled();

      const exp = Math.floor(Date.now() / 1000) + 3600;
      const token = `${btoa('{"alg":"HS256"}')}.${btoa(JSON.stringify({ exp }))}.signature`;
      request.flush({
        token,
        mensaje: 'Inicio de sesión exitoso',
        usuario: {
          id: 7,
          correo: credentials.correo,
          nombre: 'Ana',
          rol: 'PASAJERO',
          cuentaVerificada: true,
        },
      });
      fixture.detectChanges();

      expect(authService.isAuthenticated()).toBe(true);
      expect(status?.textContent?.trim()).toBe('');
      expect(submitButton.disabled).toBe(false);
      expect(router.navigate).toHaveBeenCalledExactlyOnceWith(['/pasajero/dashboard']);
    });

    it('cancela el POST al llegar a 180 segundos y permite reintentar manualmente', () => {
      component.onSubmit();
      const request = http.expectOne({ method: 'POST', url: loginUrl });

      vi.advanceTimersByTime(179_999);
      fixture.detectChanges();
      expect(request.cancelled).toBe(false);
      expect(submitButton.disabled).toBe(true);

      vi.advanceTimersByTime(1);
      fixture.detectChanges();
      expect(request.cancelled).toBe(true);
      expect(page.querySelector('[role="status"]')?.textContent?.trim()).toBe('');
      expect(page.querySelector('.error-alert')?.textContent).toContain(
        'El servidor tardó demasiado en responder. Intenta iniciar sesión nuevamente.',
      );
      expect(submitButton.disabled).toBe(false);
      expect(router.navigate).not.toHaveBeenCalled();
      http.expectNone(loginUrl);

      component.onSubmit();
      fixture.detectChanges();
      expect(page.querySelector('.error-alert')).toBeNull();
      http.expectOne({ method: 'POST', url: loginUrl }).flush(
        { mensaje: 'Correo o contraseña incorrectos' },
        { status: 401, statusText: 'Unauthorized' },
      );
    });

    it('cancela la solicitud y el aviso diferido al destruir la vista', () => {
      component.onSubmit();
      const request = http.expectOne({ method: 'POST', url: loginUrl });
      fixture.destroy();

      expect(request.cancelled).toBe(true);
      vi.advanceTimersByTime(180_000);
      expect(component.isLoading()).toBe(false);
      expect(component.showWaitingMessage()).toBe(false);
      expect(component.showErrorBanner).toBe(false);
      expect(router.navigate).not.toHaveBeenCalled();
      http.expectNone(loginUrl);
    });
  });
});
