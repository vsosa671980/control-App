import { Match } from '../models/match';
import { StartEvent } from '../models/match-event';
import { assertState } from './guards';

export interface StartedMatch {
  match: Match;
  event: StartEvent;
}

/**
 * Inicia un partido programado: lo pasa a `in_progress` y registra el evento de inicio. El
 * tiempo de cada jugador se calcula desde ese evento, sin guardar nada más.
 * `nextId` es el primer identificador libre.
 */
export function startMatch(match: Match, now: Date, nextId: number): StartedMatch {
  assertState(match, ['scheduled'], 'iniciar');

  const event: StartEvent = {
    id: nextId,
    matchId: match.id,
    type: 'start',
    timestamp: now.toISOString(),
  };

  return { match: { ...match, state: 'in_progress' }, event };
}
