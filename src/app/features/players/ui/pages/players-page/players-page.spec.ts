import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../../../environments/environment';
import { seedAuthenticatedSession } from '../../../../../core/auth/testing/seed-auth-session';
import { HttpPlayerRepository } from '../../../data/http-player-repository';
import { PlayerRepository } from '../../../domains/player-repository';
import { PlayersStore } from '../../../state/players-store';
import { PlayersPage } from './players-page';

const BASE_URL = `${environment.apiBaseUrl}/players`;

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
    id: 3,
    name: 'Mateo',
    surname: 'Sánchez Gil',
    positionId: 2,
    positionName: 'Defensa',
    dorsal: 2,
    photoUrl: null,
    state: 'active' as const,
  },
  {
    id: 4,
    name: 'Daniel',
    surname: 'Pérez Mora',
    positionId: 2,
    positionName: 'Defensa',
    dorsal: 4,
    photoUrl: null,
    state: 'active' as const,
  },
  {
    id: 5,
    name: 'Pablo',
    surname: 'Romero Díaz',
    positionId: 2,
    positionName: 'Defensa',
    dorsal: 5,
    photoUrl: null,
    state: 'active' as const,
  },
  {
    id: 6,
    name: 'Álvaro',
    surname: 'Torres Vega',
    positionId: 3,
    positionName: 'Centrocampista',
    dorsal: 8,
    photoUrl: null,
    state: 'active' as const,
  },
  {
    id: 8,
    name: 'Diego',
    surname: 'Molina Ortiz',
    positionId: 4,
    positionName: 'Delantero',
    dorsal: 9,
    photoUrl: null,
    state: 'active' as const,
  },
  {
    id: 10,
    name: 'Javier',
    surname: 'Ortega Blanco',
    positionId: 5,
    positionName: 'Delegado',
    dorsal: null,
    photoUrl: null,
    state: 'active' as const,
  },
  {
    id: 11,
    name: 'Carlos',
    surname: 'Delgado Rubio',
    positionId: 6,
    positionName: 'Entrenador',
    dorsal: null,
    photoUrl: null,
    state: 'active' as const,
  },
];

describe('PlayersPage', () => {
  let element: HTMLElement;
  let fixture: ReturnType<typeof TestBed.createComponent<PlayersPage>>;
  let http: HttpTestingController;

  beforeEach(async () => {
    seedAuthenticatedSession();
    await TestBed.configureTestingModule({
      imports: [PlayersPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PlayerRepository, useClass: HttpPlayerRepository },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PlayersPage);
    http.expectOne(BASE_URL).flush(SEED_PLAYERS);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => http.verify());

  it('muestra un grupo por posición, en orden', () => {
    const titles = Array.from(element.querySelectorAll('.group-title')).map((t) =>
      t.textContent?.trim(),
    );
    expect(titles).toEqual([
      'Portero',
      'Defensa',
      'Centrocampista',
      'Delantero',
      'Delegado',
      'Entrenador',
    ]);
  });

  it('ordena los jugadores de cada grupo por dorsal', () => {
    const defenseDorsals = Array.from(
      element.querySelectorAll('.group')[1].querySelectorAll('.dorsal'),
    ).map((d) => d.textContent?.trim());
    expect(defenseDorsals).toEqual(['2', '4', '5']);
  });

  it('muestra un guion cuando no hay dorsal', () => {
    const staffDorsal = element.querySelectorAll('.group')[4].querySelector('.dorsal');
    expect(staffDorsal?.textContent?.trim()).toBe('–');
  });

  it('permite editar el dorsal desde el botón de edición', async () => {
    const playerRow = element.querySelector('.player') as HTMLElement;
    const editButton = playerRow.querySelector('.edit-button') as HTMLButtonElement;

    editButton.click();
    fixture.detectChanges();

    const input = playerRow.querySelector<HTMLInputElement>('.dorsal-input');
    expect(input?.value).toBe('1');

    if (!input) {
      throw new Error('Dorsal input was not rendered');
    }

    input.value = '12';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new FocusEvent('blur'));
    fixture.detectChanges();

    const request = http.expectOne(`${BASE_URL}/1`);
    expect(request.request.method).toBe('PUT');
    request.flush({ ...SEED_PLAYERS[0], dorsal: 12 });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(playerRow.querySelector('.dorsal')?.textContent?.trim()).toBe('12');
  });

  it('muestra nombre y apellidos', () => {
    expect(element.querySelector('.name')?.textContent?.trim()).toBe('Lucas Martín Ruiz');
  });

  it('muestra jugadores con posiciones no incluidas en el catálogo', () => {
    const store = TestBed.inject(PlayersStore);
    store.load();
    http
      .expectOne(BASE_URL)
      .flush([{ ...SEED_PLAYERS[0], positionId: 99, positionName: 'Líbero' }]);
    fixture.detectChanges();
    expect(element.querySelector('.group-title')?.textContent).toContain('Líbero');
    expect(element.querySelector('.name')?.textContent).toContain('Lucas');
  });

  it('informa si falla la actualización del dorsal', async () => {
    (element.querySelector('.edit-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const input = element.querySelector('.dorsal-input') as HTMLInputElement;
    input.value = '12';
    input.dispatchEvent(new FocusEvent('blur'));
    http.expectOne(`${BASE_URL}/1`).flush(null, { status: 503, statusText: 'Offline' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('No se pudo guardar');
  });
});
