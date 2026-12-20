import { Match } from '../models/match';
import { EndEvent } from '../models/match-event';
import { assertState } from './guards';

export interface EndedMatch {
  match: Match;
  event: EndEvent;
}

/**
 * Finaliza el partido, en juego o en el descanso. El balón deja de estar en juego, así que el
 * cronómetro y el tiempo de todos los jugadores se congelan. No se puede deshacer.
 */
export function endMatch(match: Match, now: Date, nextId: number): EndedMatch {
  assertState(match, ['in_progress', 'half_time'], 'finalizar');

  const event: EndEvent = {
    id: nextId,
    matchId: match.id,
    type: 'end',
    timestamp: now.toISOString(),
  };

  return { match: { ...match, state: 'finished' }, event };
}
