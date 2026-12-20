import { Player } from '../../../players/domains/models/player';
import { POSITIONS, Position } from '../../../players/domains/models/position';
import { MatchEvent } from '../models/match-event';
import { activeEvents } from './active-events';

/**
 * Posición vigente de un jugador en un partido: la de la plantilla, modificada por sus cambios
 * de posición en orden cronológico.
 */
export function positionInMatch(
  player: Player,
  matchId: number,
  events: readonly MatchEvent[],
): Position {
  const changes = activeEvents(events)
    .filter(
      (event) =>
        event.type === 'position_change' &&
        event.matchId === matchId &&
        event.playerId === player.id,
    )
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp) || a.id - b.id);
  const last = changes.at(-1);
  if (last?.type !== 'position_change') {
    return player.position;
  }

  return POSITIONS.find((position) => position.id === last.toPositionId) ?? player.position;
}
