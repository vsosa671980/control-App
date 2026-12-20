import { MatchEvent } from '../models/match-event';
import { activeEvents } from './active-events';

export interface MatchScore {
  /** Goles del equipo. */
  own: number;
  /** Goles del equipo contrario. */
  opponent: number;
}

/** Marcador del partido a partir de los goles de ambos equipos. */
export function matchScore(events: readonly MatchEvent[], matchId: number): MatchScore {
  const own = activeEvents(events).filter((event) => event.matchId === matchId);
  return {
    own: own.filter((event) => event.type === 'goal').length,
    opponent: own.filter((event) => event.type === 'opponent_goal').length,
  };
}
