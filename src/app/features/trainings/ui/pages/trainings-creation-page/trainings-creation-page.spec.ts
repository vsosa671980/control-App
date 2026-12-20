import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { environment } from '../../../../../../environments/environment';
import { seedAuthenticatedSession } from '../../../../../core/auth/testing/seed-auth-session';
import { HttpPlayerRepository } from '../../../../players/data/http-player-repository';
import { PlayerRepository } from '../../../../players/domains/player-repository';
import { PlayersStore } from '../../../../players/state/players-store';
import { TrainingsCreationPage } from './trainings-creation-page';

const BASE_URL = `${environment.apiBaseUrl}/players`;
const TRAININGS_URL = `${environment.apiBaseUrl}/trainings`;

const SEED_PLAYERS = [
  {
    id: 1,
    name: 'Lucas',
    surname: 'Martín Ruiz',
    positionId: 1,
    positionName: 'Portero',
    dorsal: 1,
    photoUrl: null,
    state: 'active' as const,
  },
  {
    id: 2,
    name: 'Hugo',
    surname: 'García López',
    positionId: 1,
    positionName: 'Portero',
    dorsal: 13,
    photoUrl: null,
    state: 'active' as const,
  },
];

describe('TrainingsCreationPage', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    seedAuthenticatedSession();
    await TestBed.configureTestingModule({
      imports: [TrainingsCreationPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PlayerRepository, useClass: HttpPlayerRepository },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('muestra los jugadores del equipo sin agrupar y permite marcar asistencia', () => {
    const fixture = TestBed.createComponent(TrainingsCreationPage);
    http.expectOne(BASE_URL).flush(SEED_PLAYERS);
    fixture.detectChanges();

    const rows = fixture.nativeElement.querySelectorAll('.player') as NodeListOf<HTMLElement>;
    expect(rows.length).toBe(2);
    expect(rows[0].querySelector('.name')?.textContent?.trim()).toBe('Lucas Martín Ruiz');
    expect(rows[0].querySelector('.dorsal')?.textContent?.trim()).toBe('1');

    const checkbox = rows[0].querySelector('input[type="checkbox"]') as HTMLInputElement;
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(checkbox.checked).toBe(true);
    expect((rows[1].querySelector('input') as HTMLInputElement).checked).toBe(false);
  });

  it('guarda las justificaciones por jugador y descarta los cambios cancelados', () => {
    const fixture = TestBed.createComponent(TrainingsCreationPage);
    http.expectOne(BASE_URL).flush(SEED_PLAYERS);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const dialog = element.querySelector('dialog') as HTMLDialogElement;
    dialog.showModal = vi.fn();
    dialog.close = vi.fn();
    const buttons = element.querySelectorAll<HTMLButtonElement>('.player button');

    buttons[0].click();
    fixture.detectChanges();
    let textarea = dialog.querySelector('textarea') as HTMLTextAreaElement;
    textarea.value = 'Cita médica';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (dialog.querySelectorAll('button')[1] as HTMLButtonElement).click();

    buttons[1].click();
    fixture.detectChanges();
    textarea = dialog.querySelector('textarea') as HTMLTextAreaElement;
    expect(textarea.value).toBe('');
    textarea.value = 'Cambio cancelado';
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (dialog.querySelectorAll('button')[0] as HTMLButtonElement).click();

    buttons[0].click();
    fixture.detectChanges();
    expect((dialog.querySelector('textarea') as HTMLTextAreaElement).value).toBe('Cita médica');
    buttons[1].click();
    fixture.detectChanges();
    expect((dialog.querySelector('textarea') as HTMLTextAreaElement).value).toBe('');
  });

  it('recarga jugadores en caché al abrir y espera la respuesta antes de permitir guardar', () => {
    TestBed.inject(PlayersStore);
    http.expectOne(BASE_URL).flush([SEED_PLAYERS[0]]);
    const fixture = TestBed.createComponent(TrainingsCreationPage);
    const reload = http.expectOne(BASE_URL);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect((element.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(true);
    reload.flush(SEED_PLAYERS);
    fixture.detectChanges();
    expect(element.querySelectorAll('.player').length).toBe(2);
    expect((element.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(false);
  });

  it('exige revisar cambios de plantilla tras una recarga y conserva la asistencia restante', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(TrainingsCreationPage);
    http.expectOne(BASE_URL).flush(SEED_PLAYERS);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const date = element.querySelector('#training-date') as HTMLInputElement;
    date.value = '2026-12-04';
    date.dispatchEvent(new Event('input'));
    const checkbox = element.querySelector('.player input') as HTMLInputElement;
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change'));
    const dialog = element.querySelector('dialog') as HTMLDialogElement;
    dialog.showModal = vi.fn();
    dialog.close = vi.fn();
    element.querySelectorAll<HTMLButtonElement>('.player button')[1].click();
    fixture.detectChanges();
    const reason = dialog.querySelector('textarea') as HTMLTextAreaElement;
    reason.value = 'Lesionado';
    reason.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    dialog.querySelectorAll('button')[1].click();

    TestBed.inject(PlayersStore).load();
    fixture.detectChanges();
    expect((element.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(true);
    http.expectOne(BASE_URL).flush([SEED_PLAYERS[1]]);
    fixture.detectChanges();
    expect(element.textContent).toContain('La lista de jugadores ha cambiado');
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    http.expectNone(TRAININGS_URL);
    const review = Array.from(element.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('He revisado la asistencia'),
    );
    expect(review).toBeTruthy();
    review!.click();
    fixture.detectChanges();
    element.querySelector('form')!.dispatchEvent(new Event('submit'));
    const request = http.expectOne(TRAININGS_URL);
    expect(request.request.body.attendance).toEqual([
      { playerId: 2, attended: false, justification: 'Lesionado' },
    ]);
    request.flush({ id: 1, trainingDate: '2026-12-04', location: null, attendance: [] });
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith('/entrenamientos');
  });
});
