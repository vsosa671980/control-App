/** Registro de entrada o salida de un jugador del campo durante un partido. */
export interface MatchTimeRecord {
  id: number;
  /** Referencia a `Match.id`. */
  matchId: number;
  /** Referencia a `Player.id`. */
  playerId: string;
  /** true si el jugador entra al campo; false si sale. */
  isEntry: boolean;
  /** Instante del registro en formato ISO 8601. */
  timestamp: string;
}
