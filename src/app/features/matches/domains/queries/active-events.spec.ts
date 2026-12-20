import { MatchEvent } from '../models/match-event';
import { activeEvents, isVoided, latestActiveEvent } from './active-events';

const iso = (time: string) => `2026-04-19T${time}.000Z`;

const goal = (id: number, playerId: string, matchId = 1): MatchEvent => ({
  id,
  matchId,
  type: 'goal',
  timestamp: iso('11:31:00'),
  playerId,
});
const voiding = (id: number, targetEventId: number, matchId = 1): MatchEvent => ({
  id,
  matchId,
  type: 'void',
  timestamp: iso('11:40:00'),
  targetEventId,
});

describe('activeEvents', () => {
  it('descarta los eventos anulados y los propios eventos de anulación', () => {
    const events = [goal(1, 'a'), goal(2, 'b'), voiding(3, 1)];

    expect(activeEvents(events).map((event) => event.id)).toEqual([2]);
  });

  it('una anulación solo afecta al evento de su propio partido', () => {
    const events = [goal(1, 'a', 1), goal(1, 'a', 2), voiding(2, 1, 1)];

    expect(activeEvents(events).map((event) => [event.matchId, event.id])).toEqual([[2, 1]]);
  });

  it('sin anulaciones devuelve todos los eventos', () => {
    expect(activeEvents([goal(1, 'a'), goal(2, 'b')])).toHaveLength(2);
  });
});

describe('isVoided', () => {
  it('detecta si un evento ha sido anulado', () => {
    const events = [goal(1, 'a'), goal(2, 'b'), voiding(3, 1)];

    expect(isVoided(events, 1, 1)).toBe(true);
    expect(isVoided(events, 1, 2)).toBe(false);
    expect(isVoided(events, 2, 1)).toBe(false);
  });
});

describe('latestActiveEvent', () => {
  it('devuelve el último evento activo que cumple la condición', () => {
    const events = [goal(1, 'a'), goal(2, 'a'), goal(3, 'b')];

    const found = latestActiveEvent(events, 1, (e) => e.type === 'goal' && e.playerId === 'a');

    expect(found?.id).toBe(2);
  });

  it('salta los anulados y devuelve undefined si no queda ninguno', () => {
    const events = [goal(1, 'a'), goal(2, 'a'), voiding(3, 2)];
    const isA = (e: MatchEvent) => e.type === 'goal' && e.playerId === 'a';

    expect(latestActiveEvent(events, 1, isA)?.id).toBe(1);
    expect(latestActiveEvent([...events, voiding(4, 1)], 1, isA)).toBeUndefined();
  });
});
