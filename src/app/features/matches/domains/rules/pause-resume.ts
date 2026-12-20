import { Match } from '../models/match';
import { HalfTimeEvent, ResumeEvent } from '../models/match-event';
import { assertState } from './guards';

export interface PausedMatch {
  match: Match;
  event: HalfTimeEvent;
}

/** Fin de la primera parte: el balón deja de estar en juego y el tiempo de todos se congela. */
export function pauseMatch(match: Match, now: Date, nextId: number): PausedMatch {
  assertState(match, ['in_progress'], 'pasar al descanso');

  const event: HalfTimeEvent = {
    id: nextId,
    matchId: match.id,
    type: 'half_time',
    timestamp: now.toISOString(),
  };

  return { match: { ...match, state: 'half_time' }, event };
}

export interface ResumedMatch {
  match: Match;
  event: ResumeEvent;
}

/**
 * Inicio de la segunda parte: el balón vuelve a estar en juego. Cuentan tiempo quienes estén en
 * una posición de campo y no estén expulsados, según los eventos hasta ese momento.
 */
export function resumeMatch(match: Match, now: Date, nextId: number): ResumedMatch {
  assertState(match, ['half_time'], 'reanudar');

  const event: ResumeEvent = {
    id: nextId,
    matchId: match.id,
    type: 'resume',
    timestamp: now.toISOString(),
  };

  return { match: { ...match, state: 'in_progress' }, event };
}
