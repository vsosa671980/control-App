import { Player } from '../../../players/domains/models/player';
import { POSITIONS } from '../../../players/domains/models/position';
import { MatchEvent } from '../models/match-event';
import { positionInMatch } from './position-in-match';

const defender: Player = {
  id: 'p1',
  name: 'Mateo',
  surname: '',
  position: POSITIONS[1],
  team: 1,
  dorsal: 2,
  photo: null,
  state: 'active',
};

function change(id: number, time: string, to: number, playerId = 'p1', matchId = 1): MatchEvent {
  return {
    id,
    matchId,
    type: 'position_change',
    timestamp: `2026-04-19T${time}`,
    playerId,
    fromPositionId: 0,
    toPositionId: to,
  };
}

describe('positionInMatch', () => {
  it('devuelve la posición de plantilla si no hay cambios', () => {
    expect(positionInMatch(defender, 1, []).id).toBe(2);
  });

  it('devuelve la posición del último cambio, sin importar el orden de los eventos', () => {
    const events = [change(2, '11:50:00', 4), change(1, '11:40:00', 7)];

    expect(positionInMatch(defender, 1, events).id).toBe(4);
  });

  it('ignora los cambios de otros jugadores y de otros partidos', () => {
    const events = [change(1, '11:40:00', 7, 'p2'), change(2, '11:41:00', 7, 'p1', 2)];

    expect(positionInMatch(defender, 1, events).id).toBe(2);
  });

  it('ignora los eventos que no son cambios de posición', () => {
    const events: MatchEvent[] = [
      { id: 1, matchId: 1, type: 'start', timestamp: '2026-04-19T11:30:00' },
    ];

    expect(positionInMatch(defender, 1, events).id).toBe(2);
  });
});
