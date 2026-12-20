import { MatchEvent } from '../models/match-event';

const keyOf = (matchId: number, eventId: number) => `${matchId}:${eventId}`;

/** Indica si un evento ha sido anulado por un evento `void`. */
export function isVoided(events: readonly MatchEvent[], matchId: number, eventId: number): boolean {
  return events.some(
    (event) =>
      event.type === 'void' && event.matchId === matchId && event.targetEventId === eventId,
  );
}

/** Eventos que siguen contando: sin los de anulación ni los que han sido anulados. */
export function activeEvents(events: readonly MatchEvent[]): MatchEvent[] {
  const voided = new Set<string>();
  for (const event of events) {
    if (event.type === 'void') {
      voided.add(keyOf(event.matchId, event.targetEventId));
    }
  }
  return events.filter(
    (event) => event.type !== 'void' && !voided.has(keyOf(event.matchId, event.id)),
  );
}

/** Último evento activo del partido que cumple la condición, o `undefined` si no hay ninguno. */
export function latestActiveEvent(
  events: readonly MatchEvent[],
  matchId: number,
  matches: (event: MatchEvent) => boolean,
): MatchEvent | undefined {
  return activeEvents(events)
    .filter((event) => event.matchId === matchId && matches(event))
    .sort((a, b) => a.id - b.id)
    .at(-1);
}
