/** Gol marcado por un jugador durante un partido. */
export interface Goal {
  /** UUID generado en el cliente. */
  id: number;
  /** Referencia al evento del partido en el que se marcó el gol. */
  eventId: number;
  /** Referencia a `Player.id`. */
  playerId: number;
  /** Minuto del partido en el que se marcó el gol. */
  goalTime: number;
}
