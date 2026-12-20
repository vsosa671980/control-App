import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthStore } from '../../../core/auth/auth-store';
import { PlayerRepository } from '../../players/domains/player-repository';
import { ScopedMatchStorage } from '../data/scoped-match-storage';
import { MatchesStore } from './matches-store';

describe('MatchesStore con API y almacenamiento local', () => {
  const url = `${environment.apiBaseUrl}/matches`;
  const token = (user: string, team: number) => `x.${btoa(JSON.stringify({ sub: user, team_id: team }))}.x`;
  const auth = { token: signal<string | null>(null), teamId: signal<number | null>(null) };
  const dto = { id: 3, templateId: null, matchDate: '2026-04-19T11:30:00Z', address: 'Campo',
    durationMin: 60, state: 'scheduled', score: { own: 0, opponent: 0 } };
  let http: HttpTestingController;
  let log: ReturnType<typeof vi.spyOn>;

  function configure(): MatchesStore {
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(),
      { provide: AuthStore, useValue: auth },
      { provide: PlayerRepository, useValue: { getAll: () => of([]) } },
    ] });
    http = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(MatchesStore);
    TestBed.tick();
    return store;
  }

  async function remoteLoad(): Promise<void> {
    http.expectOne(url).flush([dto]);
    await Promise.resolve();
    http.expectOne(`${url}/3/squad`).flush([]);
    http.expectOne((request) => request.url === `${url}/3/events` && request.method === 'GET').flush([]);
    await Promise.resolve();
    await Promise.resolve();
  }

  beforeEach(() => {
    auth.token.set(token('981', 987));
    auth.teamId.set(987);
    log = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    http.verify();
    TestBed.resetTestingModule();
    localStorage.removeItem(`appcontrol.match-session.v2:${encodeURIComponent(environment.apiBaseUrl)}:981:987`);
    localStorage.removeItem(`appcontrol.match-session.v2:${encodeURIComponent(environment.apiBaseUrl)}:982:988`);
    log.mockRestore();
  });

  it('conserva eventos tras fallo de red y recarga, y los confirma al reconectar', async () => {
    let store = configure();
    await remoteLoad();
    store.start(3, new Date('2026-04-19T11:30:00Z'));
    const first = http.expectOne((request) => request.url === `${url}/3/events` && request.method === 'POST');
    const uuid = first.request.body.events[0].clientUuid;
    first.error(new ProgressEvent('error'));
    await Promise.resolve();
    expect(store.syncStatus()).toBe('error');
    expect(store.error()).toContain('Se conservan');
    expect(store.events()[0]).toMatchObject({ clientUuid: uuid, synced: false });

    TestBed.resetTestingModule();
    store = configure();
    expect(store.matches()[0].state).toBe('in_progress');
    expect(store.events()[0].clientUuid).toBe(uuid);
    http.expectOne(url).error(new ProgressEvent('error'));
    await Promise.resolve();
    await Promise.resolve();
    const retry = http.expectOne((request) => request.url === `${url}/3/events` && request.method === 'POST');
    expect(retry.request.body.events[0].clientUuid).toBe(uuid);
    retry.flush({ events: [{ clientUuid: uuid, id: 9, created: true }], matchState: 'in_progress', score: { own: 0, opponent: 0 } });
    await Promise.resolve();
    await Promise.resolve();
    expect(store.events()[0]).toMatchObject({ synced: true, serverId: 9 });
    expect(store.syncStatus()).toBe('idle');
    expect(store.error()).toContain('datos locales');
  });

  it('no publica ni sobrescribe si otra pestaña cambia el almacenamiento', async () => {
    const store = configure();
    await remoteLoad();
    const other = new ScopedMatchStorage<unknown>(localStorage, { api: environment.apiBaseUrl, userId: '981', teamId: 987 });
    const saved = other.load();
    other.save({ changed: saved });
    expect(() => store.start(3)).toThrow('otra pestaña');
    expect(store.events()).toEqual([]);
    expect(other.load()).toEqual({ changed: saved });
  });

  it('no inicia peticiones con una sesión que cambió antes de ejecutar el efecto', async () => {
    const store = configure();
    await remoteLoad();
    auth.token.set(token('982', 988));
    auth.teamId.set(988);
    await expect(store.add('2026-04-19T11:30', 'Campo', 60)).rejects.toThrow('sesión');
    await expect(store.saveSquad(3, [])).rejects.toThrow('sesión');
    http.expectNone((request) => request.method !== 'GET');
  });

  it('rechaza una respuesta incompleta y mantiene el evento pendiente', async () => {
    const store = configure();
    await remoteLoad();
    store.start(3);
    http.expectOne((request) => request.url === `${url}/3/events` && request.method === 'POST')
      .flush({ events: [], matchState: 'in_progress', score: { own: 0, opponent: 0 } });
    await Promise.resolve();
    expect(store.syncStatus()).toBe('error');
    expect(store.events()[0].synced).toBe(false);
  });

  it('aplica el estado confirmado por el servidor tras sincronizar el ultimo evento', async () => {
    const store = configure();
    await remoteLoad();
    store.start(3);
    const post = http.expectOne((request) => request.url === `${url}/3/events` && request.method === 'POST');
    const uuid = post.request.body.events[0].clientUuid;
    post.flush({ events: [{ clientUuid: uuid, id: 22, created: true }], matchState: 'in_progress', score: { own: 0, opponent: 0 } });
    await Promise.resolve();
    expect(store.matches()[0].state).toBe('in_progress');
    expect(store.events()[0]).toMatchObject({ synced: true, serverId: 22 });
  });

  it('reintenta automáticamente al recuperar conexión', async () => {
    const store = configure();
    await remoteLoad();
    store.start(3);
    http.expectOne((request) => request.url === `${url}/3/events` && request.method === 'POST')
      .error(new ProgressEvent('error'));
    await Promise.resolve();
    window.dispatchEvent(new Event('online'));
    await remoteLoad();
    const retry = http.expectOne((request) => request.url === `${url}/3/events` && request.method === 'POST');
    const uuid = retry.request.body.events[0].clientUuid;
    retry.flush({ events: [{ clientUuid: uuid, id: 21, created: false }], matchState: 'in_progress', score: { own: 0, opponent: 0 } });
    await Promise.resolve();
    expect(store.syncStatus()).toBe('idle');
    expect(store.events()[0]).toMatchObject({ clientUuid: uuid, serverId: 21, synced: true });
  });

  it('no publica un evento si falla la escritura local', async () => {
    const store = configure();
    await remoteLoad();
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Sin espacio'); });
    try {
      expect(() => store.start(3)).toThrow('Sin espacio');
      expect(store.matches()[0].state).toBe('scheduled');
      expect(store.events()).toEqual([]);
      http.expectNone((request) => request.method === 'POST');
    } finally {
      write.mockRestore();
    }
  });
});
