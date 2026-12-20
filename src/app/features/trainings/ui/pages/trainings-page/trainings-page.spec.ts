import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { environment } from '../../../../../../environments/environment';
import { AuthStore } from '../../../../../core/auth/auth-store';
import { seedAuthenticatedSession } from '../../../../../core/auth/testing/seed-auth-session';
import { HttpPlayerRepository } from '../../../../players/data/http-player-repository';
import { PlayerRepository } from '../../../../players/domains/player-repository';
import { TrainingsCreationPage } from '../trainings-creation-page/trainings-creation-page';
import { TrainingsPage } from './trainings-page';

const base = `${environment.apiBaseUrl}/trainings`;
const players = `${environment.apiBaseUrl}/players`;
const detail = {
  id: 8,
  trainingDate: '2026-12-04',
  location: null,
  attendance: [
    { playerId: 3, name: 'Ana', surname: 'López', attended: false, justification: 'Enferma' },
  ],
};

describe('Entrenamientos con API', () => {
  let http: HttpTestingController;
  beforeEach(async () => {
    localStorage.clear();
    seedAuthenticatedSession(42);
    await TestBed.configureTestingModule({
      imports: [TrainingsPage, TrainingsCreationPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PlayerRepository, useClass: HttpPlayerRepository },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('carga detalles, filtra por fecha y no modifica los datos locales', () => {
    localStorage.setItem('appcontrol.trainings', '{');
    const fixture = TestBed.createComponent(TrainingsPage);
    fixture.detectChanges();
    http.expectOne(base).flush([{ id: 8, attendedCount: 0, totalCount: 1 }]);
    http.expectOne(`${base}/8`).flush(detail);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Ana López');
    expect(el.textContent).toContain('Enferma');
    expect(el.textContent).toContain('Se conservan sin migrar');
    const input = el.querySelector('input[type=date]') as HTMLInputElement;
    input.value = '2026-12-05';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(el.textContent).not.toContain('Ana López');
    expect(localStorage.getItem('appcontrol.trainings')).toBe('{');
  });

  it('actualiza fecha, lugar y asistencia mediante los endpoints existentes', async () => {
    const fixture = TestBed.createComponent(TrainingsPage);
    fixture.detectChanges();
    http.expectOne(base).flush([{ id: 8 }]);
    http.expectOne(`${base}/8`).flush(detail);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    Array.from(root.querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === 'Editar')
      ?.click();
    fixture.detectChanges();
    const location = root.querySelector('.training-edit input[type=text]') as HTMLInputElement;
    location.value = 'Campo nuevo';
    location.dispatchEvent(new Event('input'));
    const attended = root.querySelector('.training-edit input[type=checkbox]') as HTMLInputElement;
    attended.checked = true;
    attended.dispatchEvent(new Event('change'));
    Array.from(root.querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === 'Guardar cambios')
      ?.click();

    const update = http.expectOne(`${base}/8`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual({ trainingDate: '2026-12-04', location: 'Campo nuevo' });
    update.flush({ ...detail, location: 'Campo nuevo' });
    await Promise.resolve();
    const attendance = http.expectOne(`${base}/8/attendance`);
    expect(attendance.request.method).toBe('PUT');
    expect(attendance.request.body).toEqual({
      attendance: [{ playerId: 3, attended: true, justification: null }],
    });
    attendance.flush({
      ...detail,
      location: 'Campo nuevo',
      attendance: [{ ...detail.attendance[0], attended: true, justification: null }],
    });
    await Promise.resolve();
    http.expectOne(base).flush([{ id: 8 }]);
    http
      .expectOne(`${base}/8`)
      .flush({
        ...detail,
        location: 'Campo nuevo',
        attendance: [{ ...detail.attendance[0], attended: true, justification: null }],
      });
    fixture.detectChanges();
    expect(root.textContent).toContain('Campo nuevo');
    expect(root.textContent).toContain('Asistió');
  });

  it('muestra errores de detalle y permite reintentar sin mostrar una lista parcial', () => {
    const fixture = TestBed.createComponent(TrainingsPage);
    fixture.detectChanges();
    http.expectOne(base).flush([{ id: 8 }]);
    http
      .expectOne(`${base}/8`)
      .flush({ detail: 'No disponible' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No disponible');
    expect(fixture.nativeElement.textContent).not.toContain('Todavía no hay');
    fixture.nativeElement.querySelector('[role=alert] + button').click();
    http.expectOne(base).flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Todavía no hay');
  });

  it('no muestra la respuesta anterior cuando cambia la sesión durante la recarga', () => {
    const fixture = TestBed.createComponent(TrainingsPage);
    fixture.detectChanges();
    const first = http.expectOne(base);
    TestBed.inject(AuthStore).save({
      token: 'nueva-sesion',
      expiresAt: new Date(Date.now() + 60000).toISOString(),
      teamId: 7,
      teamRole: 'owner',
      appRoles: [],
    });
    fixture.detectChanges();
    const second = http.expectOne(base);
    second.flush([]);
    first.flush([{ id: 8 }]);
    http.expectNone(`${base}/8`);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Ana López');
    expect(fixture.nativeElement.textContent).toContain('Todavía no hay entrenamientos');
  });

  it('envía asistencia del equipo actual y navega solo tras confirmación', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(TrainingsCreationPage);
    http.expectOne(players).flush([
      {
        id: 3,
        name: 'Ana',
        surname: 'López',
        positionId: 1,
        positionName: 'Portero',
        dorsal: 1,
        photoUrl: null,
        state: 'active',
      },
    ]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const date = el.querySelector('#training-date') as HTMLInputElement;
    date.value = '2026-12-04';
    date.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne(base);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      trainingDate: '2026-12-04',
      location: null,
      attendance: [{ playerId: 3, attended: false, justification: null }],
    });
    expect(navigate).not.toHaveBeenCalled();
    request.flush(detail);
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith('/entrenamientos');
  });

  it('conserva el formulario ante errores y bloquea dobles envíos', async () => {
    const fixture = TestBed.createComponent(TrainingsCreationPage);
    http.expectOne(players).flush([]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const date = el.querySelector('#training-date') as HTMLInputElement;
    date.value = '2026-12-04';
    date.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne(base);
    request.flush({ detail: 'Fecha no válida' }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(date.value).toBe('2026-12-04');
    expect(el.textContent).toContain('Fecha no válida');
  });

  it('impide registrar a un delegado y si falla la carga de jugadores', () => {
    const auth = TestBed.inject(AuthStore);
    auth.save({
      token: 'test',
      expiresAt: new Date(Date.now() + 60000).toISOString(),
      teamId: 42,
      teamRole: 'delegate',
      appRoles: [],
    });
    const fixture = TestBed.createComponent(TrainingsCreationPage);
    http.expectOne(players).flush({}, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No tienes permiso');
    expect(fixture.nativeElement.textContent).toContain('No se pudieron cargar los jugadores');
    expect(fixture.nativeElement.querySelector('button[type=submit]').disabled).toBe(true);
  });

  it('bloquea el formulario si cambia el equipo durante la carga', () => {
    const fixture = TestBed.createComponent(TrainingsCreationPage);
    const request = http.expectOne(players);
    TestBed.inject(AuthStore).save({
      token: 'otro',
      expiresAt: new Date(Date.now() + 60000).toISOString(),
      teamId: 7,
      teamRole: 'owner',
      appRoles: [],
    });
    request.flush([]);
    fixture.detectChanges();
    http.expectOne(players).flush([]);
    expect(fixture.nativeElement.querySelector('button[type=submit]').disabled).toBe(true);
  });

  it('no permite reintentar un registro con resultado incierto', async () => {
    const fixture = TestBed.createComponent(TrainingsCreationPage);
    http.expectOne(players).flush([]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const date = el.querySelector('#training-date') as HTMLInputElement;
    date.value = '2026-12-04';
    date.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    http.expectOne(base).error(new ProgressEvent('error'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('No se pudo confirmar');
    expect((el.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(true);
  });
});
