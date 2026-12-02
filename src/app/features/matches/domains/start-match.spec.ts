import { startMatch } from './start-match';
import { Match } from './models/match';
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

function match(state: Match['state'] = 'scheduled'): Match {
  return {
    id: 7,
    date: '2026-04-12T11:30:00',
    address: 'Campo',
    duration: 60,
    state,
    team: {
      id: 1,
      name: 'Equipo',
      players: [
        player('gk', 1),
        player('df', 2),
        player('sub', 7),
        player('del', 5),
        player('co', 6),
      ],
    },
  };
}

describe('startMatch', () => {
  const now = new Date('2026-04-12T11:30:05.000Z');

  it('pasa el partido a in_progress y registra el inicio', () => {
    const result = startMatch(match(), now, 10);

    expect(result.match.state).toBe('in_progress');
    expect(result.event).toEqual({
      id: 10,
      matchId: 7,
      type: 'start',
      timestamp: '2026-04-12T11:30:05.000Z',
    });
  });

  it('registra la entrada solo de quienes empiezan en el campo, con ids consecutivos', () => {
    const { records } = startMatch(match(), now, 10);

    expect(records.map((record) => [record.id, record.playerId])).toEqual([
      [11, 'gk'],
      [12, 'df'],
    ]);
    expect(records.every((record) => record.isEntry && record.matchId === 7)).toBe(true);
    expect(records.every((record) => record.timestamp === now.toISOString())).toBe(true);
  });

  it('no modifica el partido original', () => {
    const original = match();
    startMatch(original, now, 1);

    expect(original.state).toBe('scheduled');
  });

  it.each(['in_progress', 'half_time', 'finished'] as const)(
    'rechaza un partido en estado %s',
    (state) => {
      expect(() => startMatch(match(state), now, 1)).toThrow();
    },
  );
});
