import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { AuthStore } from '../../../core/auth/auth-store';
import { seedAuthenticatedSession } from '../../../core/auth/testing/seed-auth-session';
import { HttpPlayerRepository } from '../data/http-player-repository';
import { PlayerRepository } from '../domains/player-repository';
import { PlayersStore } from './players-store';

const BASE_URL = `${environment.apiBaseUrl}/players`;

describe('PlayersStore', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    seedAuthenticatedSession();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PlayerRepository, useClass: HttpPlayerRepository },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('carga los jugadores del equipo actual', () => {
    const store = TestBed.inject(PlayersStore);

    http.expectOne(BASE_URL).flush([
      {
        id: 1,
        name: 'Nora',
        surname: 'Sánchez',
        positionId: 3,
        positionName: 'Centrocampista',
        dorsal: 14,
        photoUrl: null,
        state: 'active',
      },
    ]);

    expect(store.status()).toBe('ready');
    expect(store.players()).toMatchObject([{ name: 'Nora', position: { id: 3 } }]);
  });

  it('adds a player with the selected position and dorsal', async () => {
    const store = TestBed.inject(PlayersStore);
    http.expectOne(BASE_URL).flush([]);

    const promise = store.add('Nora', 'Sánchez', 3, 14);
    const request = http.expectOne(BASE_URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toMatchObject({
      name: 'Nora',
      surname: 'Sánchez',
      positionId: 3,
      dorsal: 14,
    });
    request.flush({
      id: 7,
      name: 'Nora',
      surname: 'Sánchez',
      positionId: 3,
      positionName: 'Centrocampista',
      dorsal: 14,
      photoUrl: null,
      state: 'active',
    });

    await promise;

    expect(store.players().at(-1)).toMatchObject({
      name: 'Nora',
      surname: 'Sánchez',
      position: { id: 3, name: 'Centrocampista' },
      dorsal: 14,
      photo: null,
    });
  });

  it('adds staff without a dorsal', async () => {
    const store = TestBed.inject(PlayersStore);
    http.expectOne(BASE_URL).flush([]);

    const promise = store.add('Marta', 'López', 6, null);
    http.expectOne(BASE_URL).flush({
      id: 8,
      name: 'Marta',
      surname: 'López',
      positionId: 6,
      positionName: 'Entrenador',
      dorsal: null,
      photoUrl: null,
      state: 'active',
    });

    await promise;

    expect(store.players().at(-1)).toMatchObject({
      name: 'Marta',
      position: { id: 6, name: 'Entrenador' },
      dorsal: null,
    });
  });

  it('oculta jugadores al cambiar de equipo y cancela la carga anterior', () => {
    const store = TestBed.inject(PlayersStore);
    const pending = http.expectOne(BASE_URL);
    const auth = TestBed.inject(AuthStore);
    auth.save({
      token: 'other',
      teamId: 2,
      teamRole: 'owner',
      appRoles: [],
      expiresAt: '2099-01-01',
    });
    expect(store.players()).toEqual([]);
    TestBed.tick();
    expect(pending.cancelled).toBe(true);
    http.expectOne(BASE_URL).flush([]);
    expect(store.status()).toBe('ready');
  });

  it('no incorpora una escritura confirmada después de cambiar de equipo', async () => {
    const store = TestBed.inject(PlayersStore);
    http.expectOne(BASE_URL).flush([]);
    const result = store.add('Ana', 'Paz', 3, 5);
    const request = http.expectOne(BASE_URL);
    TestBed.inject(AuthStore).save({
      token: 'other',
      teamId: 2,
      teamRole: 'owner',
      appRoles: [],
      expiresAt: '2099-01-01',
    });
    request.flush({
      id: 1,
      name: 'Ana',
      surname: 'Paz',
      positionId: 3,
      positionName: 'Media',
      dorsal: 5,
      photoUrl: null,
      state: 'active',
    });
    await expect(result).rejects.toThrow('La sesión ha cambiado');
    expect(store.players()).toEqual([]);
    TestBed.tick();
    http.expectOne(BASE_URL).flush([]);
  });

  it('mantiene la foto al actualizar un dorsal', async () => {
    const store = TestBed.inject(PlayersStore);
    const player = {
      id: 1,
      name: 'Ana',
      surname: 'Paz',
      positionId: 42,
      positionName: 'Líbero',
      dorsal: 5,
      photoUrl: '/foto',
      state: 'active',
    };
    http.expectOne(BASE_URL).flush([player]);
    const result = store.updateDorsal('1', 10);
    const request = http.expectOne(`${BASE_URL}/1`);
    expect(request.request.body).toMatchObject({ photoUrl: '/foto', positionId: 42 });
    request.flush({ ...player, dorsal: 10 });
    await result;
  });
});
