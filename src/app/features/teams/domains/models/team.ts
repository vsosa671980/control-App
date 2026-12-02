import { Player } from '../../../players/domains/models/player';

export interface Team {
  id: number;
  /** Nombre del equipo. */
  name: string;

  /** PPlayers belonging to the team. */
  players: Player[];
}
