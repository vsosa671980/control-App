import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NEVER, Subject, of, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthStore } from '../../../core/auth/auth-store';
import { PlayerRepository } from '../../players/domains/player-repository';
import { FakePlayerRepository } from '../../players/domains/testing/fake-player-repository';
import { SAMPLE_PLAYERS } from '../../players/domains/testing/sample-players';
import { HttpMatchRepository } from '../data/http-match-repository';
import { StoredMatchEvent } from '../data/event-sync';
import { MatchDto, MatchEventDto } from '../domains/match-repository';
import { Match } from '../domains/models/match';
import { MatchesStore } from './matches-store';

describe('MatchesStore', () => {
  const key = `appcontrol.match-session.v2:${encodeURIComponent(environment.apiBaseUrl)}:981:987`;
  const otherKey = `appcontrol.match-session.v2:${encodeURIComponent(environment.apiBaseUrl)}:981:988`;
  const legacyKey = 'appcontrol.match-session';
  const token = `x.${btoa(JSON.stringify({ sub: '981', team_id: 987 }))}.x`;
  const auth = { token: signal<string | null>(token), teamId: signal<number | null>(987) };
  const scheduled: MatchDto = {
    id: 3,
    matchDate: '2026-04-19T11:30:00Z',
    address: 'Campo',
    durationMin: 60,
    state: 'scheduled',
    templateId: null,
    score: { own: 0, opponent: 0 },
  };
  const squad = SAMPLE_PLAYERS.map((player) => ({
    playerId: Number(player.id),
    name: player.name,
    surname: player.surname,
    positionId: player.position.id,
    dorsal: player.dorsal,
    isStarter: player.position.id <= 4,
  }));
  const t0 = new Date('2026-04-19T11:30:00.000Z');
  const t1 = new Date('2026-04-19T11:40:00.000Z');
  const t2 = new Date('2026-04-19T11:45:00.000Z');
  let api: {
    getAll: ReturnType<typeof vi.fn>;
    getSquad: ReturnType<typeof vi.fn>;
    getEvents: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    addEvents: ReturnType<typeof vi.fn>;
  };
  let oldLegacy: string | null;
  let oldScoped: string | null;
  let oldOtherScoped: string | null;

  const settle = async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  };
  const saved = (): { matches: Match[]; events: StoredMatchEvent[] } =>
    JSON.parse(localStorage.getItem(key)!);
  const lastEventId = (store: MatchesStore) => store.events().at(-1)!.id;
  const idsAreUnique = (store: MatchesStore) => {
    const ids = store.events().map((event) => event.id);
    return new Set(ids).size === ids.length;
  };

  function configure(): MatchesStore {
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthStore, useValue: auth },
        { provide: HttpMatchRepository, useValue: api },
        { provide: PlayerRepository, useFactory: () => new FakePlayerRepository() },
      ],
    });
    const store = TestBed.inject(MatchesStore);
    TestBed.tick();
    return store;
  }

  async function loaded(): Promise<MatchesStore> {
    const store = configure();
    await settle();
    return store;
  }

  async function started(): Promise<MatchesStore> {
    const store = await loaded();
    store.start(3, t0);
    return store;
  }

  async function reload(): Promise<MatchesStore> {
    TestBed.resetTestingModule();
    return loaded();
  }

  beforeEach(() => {
    oldLegacy = localStorage.getItem(legacyKey);
    oldScoped = localStorage.getItem(key);
    oldOtherScoped = localStorage.getItem(otherKey);
    localStorage.removeItem(legacyKey);
    localStorage.removeItem(key);
    localStorage.removeItem(otherKey);
    auth.token.set(token);
    auth.teamId.set(987);
    api = {
      getAll: vi.fn(() => of([scheduled])),
      getSquad: vi.fn(() => of(squad)),
      getEvents: vi.fn(() => of([])),
      create: vi.fn(),
      addEvents: vi.fn(() => NEVER),
    };
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    if (oldScoped === null) localStorage.removeItem(key);
    else localStorage.setItem(key, oldScoped);
    if (oldOtherScoped === null) localStorage.removeItem(otherKey);
    else localStorage.setItem(otherKey, oldOtherScoped);
    if (oldLegacy === null) localStorage.removeItem(legacyKey);
    else localStorage.setItem(legacyKey, oldLegacy);
    vi.restoreAllMocks();
  });

  it('carga partidos y plantilla de la API y usa el identificador asignado al crear', async () => {
    api.getAll.mockReturnValue(
      of([
        { ...scheduled, id: 5 },
        { ...scheduled, id: 2, state: 'finished' },
      ]),
    );
    api.create.mockReturnValue(
      of({ ...scheduled, id: 6, address: 'Nuevo campo', durationMin: 90 }),
    );
    const store = configure();
    expect(store.status()).toBe('loading');
    await settle();
    expect(store.status()).toBe('ready');
    expect(store.matches()[0].team).toMatchObject({ id: 987, name: 'Mi equipo' });
    expect(store.matches()[0].team.players.length).toBeGreaterThan(0);
    await store.add('2026-04-20T12:00', 'Nuevo campo', 90);
    expect(api.create).toHaveBeenCalledWith({
      matchDate: new Date('2026-04-20T12:00').toISOString(),
      address: 'Nuevo campo',
      durationMin: 90,
    });
    expect(store.matches().map((match) => match.id)).toEqual([5, 2, 6]);
    expect(saved().matches.map((match) => match.id)).toEqual([5, 2, 6]);
  });

  it('muestra el error de carga y permite reintentar', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    api.getAll.mockReturnValueOnce(throwError(() => new Error('red')));
    const store = await loaded();
    expect(store.status()).toBe('error');
    expect(store.error()).toContain('No se pudieron cargar');
    expect(log).toHaveBeenCalled();
    store.load();
    await settle();
    expect(store.status()).toBe('ready');
    expect(store.matches()).toHaveLength(1);
  });

  it('rechaza acceder sin una sesión de equipo válida', async () => {
    auth.teamId.set(2);
    const store = await loaded();
    expect(store.status()).toBe('error');
    expect(store.matches()).toEqual([]);
    expect(api.getAll).not.toHaveBeenCalled();
  });

  it('oculta inmediatamente datos, estados y errores al cambiar de equipo', async () => {
    localStorage.setItem(legacyKey, 'registro anterior');
    const store = await started();
    expect(store.matches()).toHaveLength(1);
    expect(store.players().length).toBeGreaterThan(0);
    expect(store.events()).toHaveLength(1);
    expect(store.error()).toContain('sin asignar a un equipo');
    expect(store.syncStatus()).toBe('syncing');
    const originalEvents = saved().events;

    const otherToken = `x.${btoa(JSON.stringify({ sub: '981', team_id: 988 }))}.x`;
    auth.token.set(otherToken);
    auth.teamId.set(988);
    expect(store.matches()).toEqual([]);
    expect(store.events()).toEqual([]);
    expect(store.players()).toEqual([]);
    expect(store.status()).toBe('idle');
    expect(store.error()).toBe('');
    expect(store.syncStatus()).toBe('idle');
    expect(saved().events).toEqual(originalEvents);

    api.getAll.mockReturnValue(NEVER);
    TestBed.tick();
    expect(store.matches()).toEqual([]);
    expect(store.status()).toBe('loading');
    expect(saved().events).toEqual(originalEvents);
  });

  it('reinicia una carga bloqueada al renovar el token e ignora su respuesta anterior', async () => {
    const previous = new Subject<MatchDto[]>();
    api.getAll.mockReturnValueOnce(previous).mockReturnValueOnce(of([{ ...scheduled, id: 8 }]));
    const store = configure();
    const refreshed = `${token}-refreshed`;
    auth.token.set(refreshed);
    previous.next([{ ...scheduled, id: 9 }]);
    previous.complete();
    await settle();
    expect(store.matches()).toEqual([]);
    TestBed.tick();
    await settle();
    expect(api.getAll).toHaveBeenCalledTimes(2);
    expect(store.matches().map((match) => match.id)).toEqual([8]);
    expect(store.status()).toBe('ready');
  });

  it('una carga anterior tardía no modifica ni desbloquea la carga renovada', async () => {
    const previous = new Subject<MatchDto[]>();
    const current = new Subject<MatchDto[]>();
    api.getAll.mockReturnValueOnce(previous).mockReturnValueOnce(current);
    const store = configure();
    auth.token.set(`${token}-refreshed`);
    TestBed.tick();

    previous.next([{ ...scheduled, id: 9 }]);
    previous.complete();
    await settle();
    expect(store.matches()).toEqual([]);
    expect(store.status()).toBe('loading');
    store.load();
    expect(api.getAll).toHaveBeenCalledTimes(2);

    current.next([{ ...scheduled, id: 8 }]);
    current.complete();
    await settle();
    expect(store.matches().map((match) => match.id)).toEqual([8]);
    expect(store.status()).toBe('ready');
  });

  it('reanuda la sincronización bloqueada con el mismo UUID al renovar el token', async () => {
    const previous = new Subject<unknown>();
    const next = new Subject<unknown>();
    api.addEvents.mockReturnValueOnce(previous).mockReturnValueOnce(next);
    const store = await started();
    store.recordOpponentGoal(3, t1);
    const events = store.events();
    expect(events).toHaveLength(2);
    auth.token.set(`${token}-refreshed`);
    expect(store.events()).toEqual(events);
    TestBed.tick();
    await settle();
    expect(api.addEvents).toHaveBeenCalledTimes(2);
    expect(api.addEvents.mock.calls[1][1].map((event: { clientUuid: string }) => event.clientUuid))
      .toEqual(events.map((event) => event.clientUuid));

    previous.next({ events: [{ clientUuid: events[0].clientUuid, id: 99, created: true }],
      matchState: 'finished', score: { own: 0, opponent: 0 } });
    previous.complete();
    await settle();
    expect(store.events()).toEqual(events);
    expect(store.syncStatus()).toBe('syncing');

    next.next({ events: events.map((event, index) => ({ clientUuid: event.clientUuid, id: 42 + index, created: true })),
      matchState: 'in_progress', score: { own: 0, opponent: 1 } });
    next.complete();
    await settle();
    expect(store.events().map((event) => event.clientUuid)).toEqual(events.map((event) => event.clientUuid));
    expect(store.events().every((event) => event.synced)).toBe(true);
    expect(saved().events).toEqual(store.events());
    expect(store.syncStatus()).toBe('idle');
  });

  it('inicia un partido, registra el inicio y lo guarda pendiente de sincronización', async () => {
    const store = await started();
    expect(store.matches()[0].state).toBe('in_progress');
    expect(store.events()).toHaveLength(1);
    expect(store.events()[0]).toMatchObject({ matchId: 3, type: 'start', synced: false });
    expect(store.events()[0].clientUuid).toBeTruthy();
    expect(saved().matches[0].state).toBe('in_progress');
    expect(saved().events).toEqual(store.events());
    expect(store.syncStatus()).toBe('syncing');
  });

  it('recupera el estado y los eventos guardados al volver a cargar', async () => {
    const first = await started();
    const second = await reload();
    expect(second.matches()[0].state).toBe('in_progress');
    expect(second.events()).toEqual(first.events());
  });

  it('no inicia un partido inexistente ni uno que ya está en curso', async () => {
    const store = await started();
    expect(() => store.start(99)).toThrow();
    expect(() => store.start(3)).toThrow();
    expect(store.events()).toHaveLength(1);
  });

  it('no importa ni modifica registros antiguos sin equipo asignado', async () => {
    const legacy = JSON.stringify({
      matchStates: { '3': 'in_progress' },
      events: [{ id: 1, matchId: 3, type: 'start' }],
      timeRecords: [{ id: 2 }],
    });
    localStorage.setItem(legacyKey, legacy);
    const store = await loaded();
    expect(store.matches()[0].state).toBe('scheduled');
    expect(store.events()).toEqual([]);
    expect(store.error()).toContain('sin asignar a un equipo');
    expect(localStorage.getItem(legacyKey)).toBe(legacy);
  });

  describe('changePlayerPosition', () => {
    it('registra el cambio y lo guarda', async () => {
      const store = await started();
      store.changePlayerPosition(3, '3', 7, t1);
      expect(store.events().at(-1)).toMatchObject({
        type: 'position_change',
        playerId: '3',
        fromPositionId: 2,
        toPositionId: 7,
      });
      expect(saved().events).toEqual(store.events());
    });

    it('recupera los cambios al volver a cargar y mantiene ids únicos', async () => {
      const first = await started();
      first.changePlayerPosition(3, '3', 7, t1);
      first.changePlayerPosition(3, '12', 2, t1);
      const second = await reload();
      expect(second.events()).toEqual(first.events());
      expect(idsAreUnique(second)).toBe(true);
    });

    it('rechaza partidos desconocidos, no iniciados y cambios inválidos', async () => {
      const store = await loaded();
      expect(() => store.changePlayerPosition(99, '3', 7)).toThrow();
      expect(() => store.changePlayerPosition(3, '3', 7)).toThrow();
      store.start(3, t0);
      expect(() => store.changePlayerPosition(3, '3', 2)).toThrow();
      expect(() => store.changePlayerPosition(3, '10', 2)).toThrow();
      expect(store.events()).toHaveLength(1);
    });
  });

  describe('descanso, goles y tarjetas', () => {
    it('pausa y reanuda guardando el estado y el evento', async () => {
      const store = await started();
      store.pause(3, t1);
      expect(store.matches()[0].state).toBe('half_time');
      expect(store.events().at(-1)).toMatchObject({ type: 'half_time' });
      expect(saved().matches[0].state).toBe('half_time');
      store.resume(3, t2);
      expect(store.matches()[0].state).toBe('in_progress');
      expect(store.events().at(-1)).toMatchObject({ type: 'resume' });
      expect(saved().matches[0].state).toBe('in_progress');
    });

    it('recupera el descanso al volver a cargar', async () => {
      const first = await started();
      first.pause(3, t1);
      const second = await reload();
      expect(second.matches()[0].state).toBe('half_time');
      expect(second.events()).toEqual(first.events());
    });

    it('anota goles propios y del rival', async () => {
      const store = await started();
      store.recordGoal(3, '3', t1);
      store.recordOpponentGoal(3, t1);
      expect(store.events().slice(-2)).toMatchObject([
        { type: 'goal', playerId: '3' },
        { type: 'opponent_goal' },
      ]);
      expect(saved().events).toEqual(store.events());
    });

    it('anota tarjetas amarillas y rojas', async () => {
      const store = await started();
      store.recordCard(3, '3', 1, t1);
      store.recordCard(3, '4', 2, t1);
      expect(store.events().slice(-2)).toMatchObject([
        { type: 'card', playerId: '3', cardId: 1 },
        { type: 'card', playerId: '4', cardId: 2 },
      ]);
    });

    it('mantiene identificadores únicos y rechaza acciones no permitidas', async () => {
      const store = await started();
      store.recordGoal(3, '3', t1);
      store.recordCard(3, '4', 2, t1);
      store.pause(3, t1);
      store.resume(3, t2);
      expect(idsAreUnique(store)).toBe(true);
      expect(() => store.recordGoal(3, '4', t2)).toThrow();
      expect(() => store.resume(3, t2)).toThrow();
      expect(() => store.recordGoal(99, '3')).toThrow();
    });
  });

  describe('anulación de eventos', () => {
    it('anula un gol, lo guarda y sobrevive a recargar', async () => {
      const store = await started();
      store.recordGoal(3, '3', t1);
      const goalId = lastEventId(store);
      store.voidEvent(3, goalId, t2);
      expect(store.events().at(-1)).toMatchObject({ type: 'void', targetEventId: goalId });
      expect(saved().events).toEqual(store.events());
      expect((await reload()).events()).toEqual(store.events());
    });

    it('anular una roja permite volver a usar al jugador', async () => {
      const store = await started();
      store.recordCard(3, '4', 2, t1);
      expect(() => store.changePlayerPosition(3, '4', 7, t1)).toThrow();
      store.voidEvent(3, lastEventId(store), t2);
      expect(() => store.changePlayerPosition(3, '4', 7, t2)).not.toThrow();
    });

    it('anula un cambio de posición y deja al jugador como estaba', async () => {
      const store = await started();
      store.changePlayerPosition(3, '3', 7, t1);
      store.voidEvent(3, lastEventId(store), t2);
      expect(() => store.changePlayerPosition(3, '3', 7, t2)).not.toThrow();
    });

    it('mantiene identificadores únicos y rechaza anulaciones inválidas', async () => {
      const store = await started();
      store.recordCard(3, '4', 2, t1);
      const redId = lastEventId(store);
      store.voidEvent(3, redId, t2);
      expect(idsAreUnique(store)).toBe(true);
      expect(() => store.voidEvent(3, redId, t2)).toThrow();
      expect(() => store.voidEvent(3, 9999, t2)).toThrow();
      expect(() => store.voidEvent(99, redId, t2)).toThrow();
    });
  });

  describe('finalizar el partido', () => {
    it('finaliza desde el juego, lo guarda y sobrevive a recargar', async () => {
      const store = await started();
      store.end(3, t2);
      expect(store.matches()[0].state).toBe('finished');
      expect(store.events().at(-1)).toMatchObject({ type: 'end' });
      expect(saved().matches[0].state).toBe('finished');
      expect((await reload()).matches()[0].state).toBe('finished');
    });

    it('finaliza desde el descanso', async () => {
      const store = await started();
      store.pause(3, t1);
      store.end(3, t2);
      expect(store.matches()[0].state).toBe('finished');
    });

    it('un partido finalizado ya no admite ningún cambio', async () => {
      const store = await started();
      store.recordGoal(3, '3', t1);
      const goalId = lastEventId(store);
      store.end(3, t2);
      const count = store.events().length;
      expect(() => store.end(3, t2)).toThrow();
      expect(() => store.pause(3, t2)).toThrow();
      expect(() => store.recordGoal(3, '3', t2)).toThrow();
      expect(() => store.recordOpponentGoal(3, t2)).toThrow();
      expect(() => store.recordCard(3, '3', 1, t2)).toThrow();
      expect(() => store.changePlayerPosition(3, '3', 7, t2)).toThrow();
      expect(() => store.voidEvent(3, goalId, t2)).toThrow();
      expect(store.events()).toHaveLength(count);
    });

    it('no finaliza un partido sin iniciar ni uno desconocido', async () => {
      const store = await loaded();
      expect(() => store.end(3, t2)).toThrow();
      expect(() => store.end(99, t2)).toThrow();
    });
  });

  describe('eventos remotos y sincronización', () => {
    const remote = (id: number, type: string, playerId: number | null = null): MatchEventDto => ({
      id,
      clientUuid: `remote-${id}`,
      type,
      eventTime: '2026-04-19T11:30:00.000Z',
      playerId,
      fromPositionId: null,
      toPositionId: null,
      cardId: null,
      targetEventId: null,
      voided: false,
    });
    const sample = [remote(11, 'start'), remote(12, 'goal', 8), remote(13, 'end')];

    function withSample(): void {
      api.getAll.mockReturnValue(of([{ ...scheduled, id: 7, state: 'finished' }, scheduled]));
      api.getEvents.mockImplementation((id: number) => of(id === 7 ? sample : []));
    }

    it('carga los eventos de la API junto con los partidos', async () => {
      withSample();
      const store = await loaded();
      expect(store.events().map((event) => event.serverId)).toEqual([11, 12, 13]);
      expect(store.events().every((event) => event.synced)).toBe(true);
      expect(store.matches()[0].state).toBe('finished');
    });

    it('funciona si la API devuelve una lista de eventos vacía', async () => {
      const store = await loaded();
      expect(store.status()).toBe('ready');
      expect(store.events()).toEqual([]);
    });

    it('suma eventos locales sin pisar los identificadores remotos', async () => {
      withSample();
      const store = await loaded();
      store.start(3, t0);
      store.recordGoal(3, '3', t1);
      expect(idsAreUnique(store)).toBe(true);
      expect(
        store
          .events()
          .filter((event) => event.matchId === 3)
          .map((event) => event.id),
      ).toEqual([4, 5]);
      expect(saved().events).toEqual(store.events());
    });

    it('al volver a abrir no duplica los eventos remotos ni pierde los locales', async () => {
      withSample();
      const first = await loaded();
      first.start(3, t0);
      first.recordGoal(3, '3', t1);
      const second = await reload();
      expect(second.events()).toEqual(first.events());
      expect(second.matches().find((match) => match.id === 3)?.state).toBe('in_progress');
    });

    it('una lectura remota confirma el evento local con el mismo UUID sin duplicarlo', async () => {
      const first = await started();
      const event = first.events()[0];
      api.getEvents.mockReturnValue(
        of([
          {
            ...remote(42, 'start'),
            clientUuid: event.clientUuid,
            eventTime: '2026-04-19T12:00:00.000Z',
          },
        ]),
      );
      const second = await reload();
      expect(second.events()).toHaveLength(1);
      expect(second.events()[0]).toMatchObject({ ...event, synced: true, serverId: 42 });
      expect(saved().events).toEqual(second.events());
    });

    it('un partido remoto ya finalizado no admite cambios', async () => {
      withSample();
      const store = await loaded();
      expect(() => store.recordGoal(7, '3', t1)).toThrow();
      expect(() => store.voidEvent(7, 2, t1)).toThrow();
    });

    it('confirma los eventos enviados con su UUID y guarda el ID del servidor', async () => {
      api.addEvents.mockImplementation((_id: number, events: { clientUuid: string }[]) =>
        of({
          events: events.map((event) => ({ clientUuid: event.clientUuid, id: 42, created: true })),
          matchState: 'in_progress',
          score: { own: 0, opponent: 0 },
        }),
      );
      const store = await started();
      const uuid = store.events()[0].clientUuid;
      await settle();
      expect(api.addEvents).toHaveBeenCalledWith(3, [
        expect.objectContaining({ clientUuid: uuid, type: 'start' }),
      ]);
      expect(store.events()[0]).toMatchObject({ clientUuid: uuid, synced: true, serverId: 42 });
      expect(saved().events).toEqual(store.events());
      expect(store.syncStatus()).toBe('idle');
    });

    it('conserva eventos pendientes tras un error y reintenta con el mismo UUID', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      api.addEvents.mockReturnValueOnce(throwError(() => new Error('red')));
      const store = await started();
      await settle();
      const uuid = store.events()[0].clientUuid;
      expect(store.syncStatus()).toBe('error');
      expect(saved().events[0]).toMatchObject({ clientUuid: uuid, synced: false });
      api.addEvents.mockReturnValue(
        of({
          events: [{ clientUuid: uuid, id: 42, created: false }],
          matchState: 'in_progress',
          score: { own: 0, opponent: 0 },
        }),
      );
      store.sync();
      await settle();
      expect(api.addEvents).toHaveBeenLastCalledWith(3, [
        expect.objectContaining({ clientUuid: uuid }),
      ]);
      expect(store.events()[0]).toMatchObject({ clientUuid: uuid, synced: true, serverId: 42 });
      expect(store.syncStatus()).toBe('idle');
    });
  });
});
