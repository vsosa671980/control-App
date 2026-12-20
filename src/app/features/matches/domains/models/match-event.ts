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

/** Fin de la primera parte: el partido pasa al descanso. */
export interface HalfTimeEvent extends MatchEventBase {
  type: 'half_time';
}

/** Inicio de la segunda parte: el partido sale del descanso. */
export interface ResumeEvent extends MatchEventBase {
  type: 'resume';
}

/** Final del partido: el balón deja de estar en juego y ya no se puede registrar nada más. */
export interface EndEvent extends MatchEventBase {
  type: 'end';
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

/** Gol de un jugador del equipo. */
export interface GoalEvent extends MatchEventBase {
  type: 'goal';
  /** Referencia a `Player.id` del goleador. */
  playerId: string;
}

/** Gol del equipo contrario. */
export interface OpponentGoalEvent extends MatchEventBase {
  type: 'opponent_goal';
}

/** Tarjeta mostrada a un jugador del equipo. */
export interface CardEvent extends MatchEventBase {
  type: 'card';
  /** Referencia a `Player.id`. */
  playerId: string;
  /** Referencia a `Card.id`. */
  cardId: number;
}

/**
 * Anulación de un gol o una tarjeta. El evento anulado sigue guardado, pero deja de contar:
 * los eventos son solo de añadir, así que un error se corrige con otro evento.
 */
export interface VoidEvent extends MatchEventBase {
  type: 'void';
  /** Referencia a `MatchEvent.id` del evento anulado. */
  targetEventId: number;
}

/** Evento ocurrido durante un partido. Solo se añaden; no se editan. */
export type MatchEvent =
  | StartEvent
  | HalfTimeEvent
  | ResumeEvent
  | EndEvent
  | PositionChangeEvent
  | GoalEvent
  | OpponentGoalEvent
  | CardEvent
  | VoidEvent;
