import { Player } from './models/player';
import { Position } from './models/position';

export interface PositionGroup {
  position: Position;
  players: Player[];
}

/**
 * Agrupa jugadores por posición. Los grupos siguen el orden de `positions`, se omiten los vacíos
 * y dentro de cada grupo se respeta el orden de entrada.
 */
export function groupByPosition(
  players: readonly Player[],
  positions: readonly Position[],
): PositionGroup[] {
  return positions
    .map((position) => ({
      position,
      players: players.filter((player) => player.position.id === position.id),
    }))
    .filter((group) => group.players.length > 0);
}
