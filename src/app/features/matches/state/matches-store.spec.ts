import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { InMemoryMatchSessionRepository } from '../data/in-memory-match-session-repository';
import { MatchSessionRepository } from '../data/match-session-repository';
import { MatchesStore } from './matches-store';

describe('MatchesStore', () => {
  let http: HttpTestingController;
  let repository: InMemoryMatchSessionRepository;

  const scheduled = {
    id: 3,
    date: '2026-04-19T11:30:00',
    address: 'Campo',
    duration: 60,
    teamId: 1,
    state: 'scheduled',
  };

  beforeEach(() => {
    repository = new InMemoryMatchSessionRepository();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MatchSessionRepository, useValue: repository },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('carga el JSON, resuelve el equipo y evita identificadores duplicados', () => {
    const store = TestBed.inject(MatchesStore);
    expect(store.status()).toBe('loading');
    expect(() => store.add('2026-04-20T12:00', 'Campo', 90, store.getTestTeam(1))).toThrow();

    http.expectOne('TestJsonData/matches.json').flush({
      cards: [],
      matches: [
        {
          id: 5,
          date: '2026-04-19T11:30:00',
          address: 'Campo',
          duration: 60,
          teamId: 1,
          state: 'scheduled',
        },
        {
          id: 2,
          date: '2026-03-22T10:00:00',
          address: 'Otro campo',
          duration: 60,
          teamId: 1,
          state: 'finished',
        },
      ],
    });

    expect(store.status()).toBe('ready');
    expect(store.matches()[0].team).toMatchObject({ id: 1, name: 'Equipo de prueba' });
    expect(store.matches()[0].team.players.length).toBeGreaterThan(0);
    store.add('2026-04-20T12:00', 'Nuevo campo', 90, store.getTestTeam(1));
    expect(store.matches().map((match) => match.id)).toEqual([5, 2, 6]);
    store.load();
    http.expectNone('TestJsonData/matches.json');
  });

  it('muestra el error de carga y permite reintentar', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const store = TestBed.inject(MatchesStore);
      http
        .expectOne('TestJsonData/matches.json')
        .flush('Error', { status: 500, statusText: 'Error' });
      expect(store.status()).toBe('error');
      expect(log).toHaveBeenCalled();

      store.load();
      http.expectOne('TestJsonData/matches.json').flush({ matches: [] });
      expect(store.status()).toBe('ready');
    } finally {
      log.mockRestore();
    }
  });

  it('rechaza un equipo de prueba desconocido', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const store = TestBed.inject(MatchesStore);
      http.expectOne('TestJsonData/matches.json').flush({
        matches: [
          {
            id: 1,
            date: '2026-03-15T11:30:00',
            address: 'Campo',
            duration: 60,
            teamId: 2,
            state: 'scheduled',
          },
        ],
      });
      expect(store.status()).toBe('error');
      expect(store.matches()).toEqual([]);
    } finally {
      log.mockRestore();
    }
  });

  it('inicia un partido, registra el inicio y las entradas, y lo guarda', () => {
    const store = TestBed.inject(MatchesStore);
    http.expectOne('TestJsonData/matches.json').flush({ matches: [scheduled] });

    store.start(3, new Date('2026-04-19T11:30:00.000Z'));

    expect(store.matches()[0].state).toBe('in_progress');
    expect(store.events()).toHaveLength(1);
    expect(store.events()[0]).toMatchObject({ matchId: 3, type: 'start' });
    expect(store.timeRecords().length).toBeGreaterThan(0);
    expect(store.timeRecords().every((record) => record.isEntry && record.matchId === 3)).toBe(
      true,
    );
    const ids = [...store.events(), ...store.timeRecords()].map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(repository.saved?.matchStates['3']).toBe('in_progress');
  });

  it('recupera el estado y los registros guardados al volver a cargar', () => {
    const first = TestBed.inject(MatchesStore);
    http.expectOne('TestJsonData/matches.json').flush({ matches: [scheduled] });
    first.start(3, new Date('2026-04-19T11:30:00.000Z'));

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MatchSessionRepository, useValue: repository },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const second = TestBed.inject(MatchesStore);
    http.expectOne('TestJsonData/matches.json').flush({ matches: [scheduled] });

    expect(second.matches()[0].state).toBe('in_progress');
    expect(second.events()).toEqual(first.events());
    expect(second.timeRecords()).toEqual(first.timeRecords());
  });

  it('no inicia un partido que no existe ni uno que ya está en curso', () => {
    const store = TestBed.inject(MatchesStore);
    http.expectOne('TestJsonData/matches.json').flush({ matches: [scheduled] });

    expect(() => store.start(99)).toThrow();
    store.start(3);
    expect(() => store.start(3)).toThrow();
    expect(store.events()).toHaveLength(1);
  });

  describe('changePlayerPosition', () => {
    const t0 = new Date('2026-04-19T11:30:00.000Z');
    const t1 = new Date('2026-04-19T11:40:00.000Z');

    function started() {
      const store = TestBed.inject(MatchesStore);
      http.expectOne('TestJsonData/matches.json').flush({ matches: [scheduled] });
      store.start(3, t0);
      return store;
    }

    it('pasar a suplente registra la salida y lo guarda', () => {
      const store = started();

      store.changePlayerPosition(3, '3', 7, t1);

      expect(store.events().at(-1)).toMatchObject({
        type: 'position_change',
        playerId: '3',
        toPositionId: 7,
      });
      expect(store.timeRecords().at(-1)).toMatchObject({ playerId: '3', isEntry: false });
      expect(repository.saved?.events).toEqual(store.events());
      expect(repository.saved?.timeRecords).toEqual(store.timeRecords());
    });

    it('mantiene identificadores únicos en eventos y registros', () => {
      const store = started();
      store.changePlayerPosition(3, '3', 7, t1);
      store.changePlayerPosition(3, '12', 2, t1);

      const ids = [...store.events(), ...store.timeRecords()].map((item) => item.id);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it('recupera los cambios al volver a cargar', () => {
      const first = started();
      first.changePlayerPosition(3, '3', 7, t1);

      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: MatchSessionRepository, useValue: repository },
        ],
      });
      http = TestBed.inject(HttpTestingController);
      const second = TestBed.inject(MatchesStore);
      http.expectOne('TestJsonData/matches.json').flush({ matches: [scheduled] });

      expect(second.events()).toEqual(first.events());
      expect(second.timeRecords()).toEqual(first.timeRecords());
    });

    it('rechaza partidos desconocidos, no iniciados y cambios inválidos', () => {
      const store = TestBed.inject(MatchesStore);
      http.expectOne('TestJsonData/matches.json').flush({ matches: [scheduled] });

      expect(() => store.changePlayerPosition(99, '3', 7)).toThrow();
      expect(() => store.changePlayerPosition(3, '3', 7)).toThrow();
      store.start(3, t0);
      expect(() => store.changePlayerPosition(3, '3', 2)).toThrow();
      expect(() => store.changePlayerPosition(3, '10', 2)).toThrow();
      expect(store.events()).toHaveLength(1);
    });
  });
});
