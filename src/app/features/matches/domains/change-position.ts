import { playsOnField } from '../../players/domains/plays-on-field';
import { POSITIONS } from '../../players/domains/models/position';
import { Match } from './models/match';
import { MatchEvent, PositionChangeEvent } from './models/match-event';
import { MatchTimeRecord } from './models/match-time-record';
import { positionInMatch } from './position-in-match';

/** Posiciones entre las que se puede mover a un jugador durante el partido. */
export const CHANGEABLE_POSITION_IDS: readonly number[] = [1, 2, 3, 4, 7];

export interface PositionChange {
  event: PositionChangeEvent;
  /** Registros de tiempo a añadir: salida del campo, entrada o ninguno. */
  records: MatchTimeRecord[];
}

/**
 * Cambia la posición de un jugador durante un partido en curso.
 * - Campo a suplente: registra su salida y deja de contar tiempo.
 * - Suplente a campo: registra su entrada y empieza a contar; el tiempo anterior se conserva.
 * - Campo a campo: solo registra el evento, sin interrumpir el tiempo.
 * `nextId` es el primer identificador libre; los registros usan ids consecutivos desde él.
 */
export function changePosition(
  match: Match,
  events: readonly MatchEvent[],
  playerId: string,
  toPositionId: number,
  now: Date,
  nextId: number,
): PositionChange {
  if (match.state !== 'in_progress') {
    throw new Error(`Solo se puede cambiar la posición en un partido en curso (${match.state}).`);
  }
  const player = match.team.players.find((item) => item.id === playerId);
  if (!player) {
    throw new Error(`El jugador ${playerId} no pertenece al equipo del partido.`);
  }
  const target = POSITIONS.find((position) => position.id === toPositionId);
  if (!target || !CHANGEABLE_POSITION_IDS.includes(target.id)) {
    throw new Error(`No se puede asignar la posición ${toPositionId} durante el partido.`);
  }
  const current = positionInMatch(player, match.id, events);
  if (!CHANGEABLE_POSITION_IDS.includes(current.id)) {
    throw new Error(`El jugador ${current.name} no se puede cambiar de posición.`);
  }
  if (current.id === target.id) {
    throw new Error('El jugador ya tiene esa posición.');
  }

  const timestamp = now.toISOString();
  const event: PositionChangeEvent = {
    id: nextId,
    matchId: match.id,
    type: 'position_change',
    timestamp,
    playerId,
    fromPositionId: current.id,
    toPositionId: target.id,
  };
  const wasOnField = playsOnField(current);
  const willBeOnField = playsOnField(target);
  const records: MatchTimeRecord[] =
    wasOnField === willBeOnField
      ? []
      : [{ id: nextId + 1, matchId: match.id, playerId, isEntry: willBeOnField, timestamp }];

  return { event, records };
}
