import { POSITIONS } from '../../../players/domains/models/position';
import { Match } from '../models/match';
import { MatchEvent, PositionChangeEvent } from '../models/match-event';
import { CHANGEABLE_POSITION_IDS } from '../constants';
import { isExpelled } from '../queries/player-status';
import { positionInMatch } from '../queries/position-in-match';

/**
 * Cambia la posición de un jugador durante un partido en curso o en el descanso. Solo registra
 * el evento: el tiempo se calcula desde él (pasar a suplente lo congela, volver al campo lo
 * retoma y sumar a lo acumulado; durante el descanso el efecto se aplica al reanudar).
 * `nextId` es el primer identificador libre.
 */
export function changePosition(
  match: Match,
  events: readonly MatchEvent[],
  playerId: string,
  toPositionId: number,
  now: Date,
  nextId: number,
): PositionChangeEvent {
  if (match.state !== 'in_progress' && match.state !== 'half_time') {
    throw new Error(`Solo se puede cambiar la posición en un partido en juego (${match.state}).`);
  }
  const player = match.team.players.find((item) => item.id === playerId);
  if (!player) {
    throw new Error(`El jugador ${playerId} no pertenece al equipo del partido.`);
  }
  const target = POSITIONS.find((position) => position.id === toPositionId);
  if (!target || !CHANGEABLE_POSITION_IDS.includes(target.id)) {
    throw new Error(`No se puede asignar la posición ${toPositionId} durante el partido.`);
  }
  if (isExpelled(events, match.id, playerId)) {
    throw new Error(`El jugador ${player.name} está expulsado.`);
  }
  const current = positionInMatch(player, match.id, events);
  if (!CHANGEABLE_POSITION_IDS.includes(current.id)) {
    throw new Error(`El jugador ${current.name} no se puede cambiar de posición.`);
  }
  if (current.id === target.id) {
    throw new Error('El jugador ya tiene esa posición.');
  }

  return {
    id: nextId,
    matchId: match.id,
    type: 'position_change',
    timestamp: now.toISOString(),
    playerId,
    fromPositionId: current.id,
    toPositionId: target.id,
  };
}
