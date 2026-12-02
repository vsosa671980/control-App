interface MatchEventBase {
  id: number;
  /** Referencia a `Match.id`. */
  matchId: number;
  /** Instante del evento en formato ISO 8601. */
  timestamp: string;
}

/** Inicio del partido. */
export interface StartEvent extends MatchEventBase {
  type: 'start';
}

/** Cambio de posición de un jugador solo durante este partido; la plantilla no cambia. */
export interface PositionChangeEvent extends MatchEventBase {
  type: 'position_change';
  /** Referencia a `Player.id`. */
  playerId: string;
  /** Referencia a `Position.id` anterior al cambio. */
  fromPositionId: number;
  /** Referencia a `Position.id` posterior al cambio. */
  toPositionId: number;
}

/** Evento ocurrido durante un partido. Solo se añaden; no se editan. */
export type MatchEvent = StartEvent | PositionChangeEvent;
