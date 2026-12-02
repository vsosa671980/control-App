/** Tarjeta mostrada a un jugador en un partido. */
export interface MatchCard {
  /** UUID generado en el cliente. */
  id: number;
  /** Referencia a `Card.id`. */
  cardId: number;
  /** Referencia a `Match.id`. */
  matchId: number;
  /** Referencia a `Player.id`. */
  playerId: number;
}
