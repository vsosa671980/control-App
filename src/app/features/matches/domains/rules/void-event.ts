import { Match } from '../models/match';
import { MatchEvent, PositionChangeEvent, VoidEvent } from '../models/match-event';
import { activeEvents, isVoided } from '../queries/active-events';
import { assertState } from './guards';

/** Tipos de evento que se pueden anular. */
const VOIDABLE_TYPES: readonly MatchEvent['type'][] = [
  'goal',
  'opponent_goal',
  'card',
  'position_change',
];

const byTime = (a: MatchEvent, b: MatchEvent) =>
  Date.parse(a.timestamp) - Date.parse(b.timestamp) || a.id - b.id;

/** Eventos activos del jugador posteriores al cambio de posición dado. */
function laterEventsOf(events: readonly MatchEvent[], change: PositionChangeEvent): MatchEvent[] {
  return activeEvents(events).filter(
    (event) =>
      event.matchId === change.matchId &&
      byTime(event, change) > 0 &&
      (event.type === 'goal' || event.type === 'card' || event.type === 'position_change') &&
      event.playerId === change.playerId,
  );
}

/**
 * Un cambio de posición solo se puede anular si es el último activo de ese jugador y si el
 * jugador no ha marcado ni recibido tarjeta después. Si no, los eventos posteriores quedarían
 * incoherentes (por ejemplo, un suplente figuraría como goleador).
 */
function assertChangeCanBeVoided(events: readonly MatchEvent[], change: PositionChangeEvent) {
  const later = laterEventsOf(events, change);
  if (later.some((event) => event.type === 'position_change')) {
    throw new Error('Solo se puede deshacer el último cambio de posición del jugador.');
  }
  if (later.length > 0) {
    throw new Error(
      'El jugador ha marcado o recibido una tarjeta después del cambio: anula antes esos eventos.',
    );
  }
}

/**
 * Anula un gol, un gol del rival, una tarjeta o un cambio de posición. Se admite en juego y en
 * el descanso. El evento anulado no se borra: se añade un `void` y deja de contar. El tiempo
 * jugado se corrige solo, porque se calcula desde los eventos activos.
 */
export function voidEvent(
  match: Match,
  events: readonly MatchEvent[],
  targetEventId: number,
  now: Date,
  nextId: number,
): VoidEvent {
  assertState(match, ['in_progress', 'half_time'], 'anular un evento');
  const target = events.find((item) => item.matchId === match.id && item.id === targetEventId);
  if (!target) {
    throw new Error(`El evento ${targetEventId} no existe en este partido.`);
  }
  if (!VOIDABLE_TYPES.includes(target.type)) {
    throw new Error(`No se puede anular un evento de tipo ${target.type}.`);
  }
  if (isVoided(events, match.id, targetEventId)) {
    throw new Error(`El evento ${targetEventId} ya está anulado.`);
  }
  if (target.type === 'position_change') {
    assertChangeCanBeVoided(events, target);
  }

  return {
    id: nextId,
    matchId: match.id,
    type: 'void',
    timestamp: now.toISOString(),
    targetEventId,
  };
}
