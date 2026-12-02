import { changePosition } from './change-position';
import { Match } from './models/match';
import { MatchEvent } from './models/match-event';
import { MatchTimeRecord } from './models/match-time-record';
import { playedSeconds } from './played-time';
import { Player } from '../../players/domains/models/player';
import { POSITIONS } from '../../players/domains/models/position';

function player(id: string, positionId: number): Player {
  const position = POSITIONS.find((item) => item.id === positionId);
  if (!position) {
    throw new Error(`Posición desconocida: ${positionId}`);
  }
  return {
    id,
    name: id,
    surname: '',
    position,
    team: 1,
    dorsal: null,
    photo: null,
    state: 'active',
  };
}

function match(state: Match['state'] = 'in_progress'): Match {
  return {
    id: 1,
    date: '2026-04-19T11:30:00',
    address: 'Campo',
    duration: 60,
    state,
    team: {
      id: 1,
      name: 'Equipo',
      players: [player('df', 2), player('sub', 7), player('del', 5), player('co', 6)],
    },
  };
}

const at = (time: string) => new Date(`2026-04-19T${time}.000Z`);

describe('changePosition', () => {
  it('campo a suplente: registra la salida y deja de contar', () => {
    const { event, records } = changePosition(match(), [], 'df', 7, at('11:40:00'), 10);

    expect(event).toMatchObject({
      id: 10,
      type: 'position_change',
      playerId: 'df',
      fromPositionId: 2,
      toPositionId: 7,
    });
    expect(records).toEqual([
      {
        id: 11,
        matchId: 1,
        playerId: 'df',
        isEntry: false,
        timestamp: '2026-04-19T11:40:00.000Z',
      },
    ]);
  });

  it('suplente a campo: registra la entrada', () => {
    const { event, records } = changePosition(match(), [], 'sub', 4, at('11:40:00'), 10);

    expect(event).toMatchObject({ fromPositionId: 7, toPositionId: 4 });
    expect(records).toMatchObject([{ id: 11, playerId: 'sub', isEntry: true }]);
  });

  it('campo a campo: solo el evento, sin registros de tiempo', () => {
    const { event, records } = changePosition(match(), [], 'df', 4, at('11:40:00'), 10);

    expect(event).toMatchObject({ fromPositionId: 2, toPositionId: 4 });
    expect(records).toEqual([]);
  });

  it('usa la posición vigente en el partido, no la de plantilla', () => {
    const first = changePosition(match(), [], 'df', 7, at('11:40:00'), 10);
    const events: MatchEvent[] = [first.event];

    const second = changePosition(match(), events, 'df', 3, at('11:50:00'), 20);

    expect(second.event.fromPositionId).toBe(7);
    expect(second.records).toMatchObject([{ isEntry: true }]);
  });

  it('el tiempo se suma al volver a entrar y se congela mientras está en el banquillo', () => {
    const records: MatchTimeRecord[] = [
      { id: 1, matchId: 1, playerId: 'df', isEntry: true, timestamp: '2026-04-19T11:30:00.000Z' },
    ];
    const out = changePosition(match(), [], 'df', 7, at('11:40:00'), 10);
    records.push(...out.records);
    const back = changePosition(match(), [out.event], 'df', 2, at('11:50:00'), 20);
    records.push(...back.records);

    expect(playedSeconds(records, 1, 'df', at('11:45:00'))).toBe(600);
    expect(playedSeconds(records, 1, 'df', at('11:55:00'))).toBe(600 + 300);
  });

  it.each(['scheduled', 'half_time', 'finished'] as const)(
    'rechaza un partido en estado %s',
    (state) => {
      expect(() => changePosition(match(state), [], 'df', 7, at('11:40:00'), 1)).toThrow();
    },
  );

  it('rechaza jugadores ajenos, posiciones no permitidas y cambios sin efecto', () => {
    const run = (playerId: string, to: number) =>
      changePosition(match(), [], playerId, to, at('11:40:00'), 1);

    expect(() => run('nadie', 7)).toThrow();
    expect(() => run('df', 5)).toThrow();
    expect(() => run('df', 6)).toThrow();
    expect(() => run('df', 99)).toThrow();
    expect(() => run('df', 2)).toThrow();
    expect(() => run('del', 2)).toThrow();
    expect(() => run('co', 2)).toThrow();
  });
});
