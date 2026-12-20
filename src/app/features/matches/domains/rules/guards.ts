import { Player } from '../../../players/domains/models/player';
import { Match } from '../models/match';

/** Lanza un error si el partido no está en uno de los estados permitidos para la acción. */
export function assertState(
  match: Match,
  allowed: readonly Match['state'][],
  action: string,
): void {
  if (!allowed.includes(match.state)) {
    throw new Error(`No se puede ${action} con el partido en estado ${match.state}.`);
  }
}

/** Devuelve el jugador del equipo del partido o lanza un error si no pertenece a él. */
export function findPlayer(match: Match, playerId: string): Player {
  const player = match.team.players.find((item) => item.id === playerId);
  if (!player) {
    throw new Error(`El jugador ${playerId} no pertenece al equipo del partido.`);
  }
  return player;
}
