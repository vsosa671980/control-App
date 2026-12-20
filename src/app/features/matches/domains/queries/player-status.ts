import { RED_CARD_ID, YELLOW_CARD_ID } from '../models/card';
import { CardEvent, MatchEvent } from '../models/match-event';
import { activeEvents } from './active-events';

export interface PlayerMatchStats {
  goals: number;
  yellowCards: number;
  redCards: number;
  expelled: boolean;
}

/** Indica si el jugador ha sido expulsado (tarjeta roja) en el partido. */
export function isExpelled(
  events: readonly MatchEvent[],
  matchId: number,
  playerId: string,
): boolean {
  return activeEvents(events).some(
    (event) =>
      event.type === 'card' &&
      event.matchId === matchId &&
      event.playerId === playerId &&
      event.cardId === RED_CARD_ID,
  );
}

/** Goles y tarjetas de un jugador en un partido, derivados de los eventos. */
export function playerMatchStats(
  events: readonly MatchEvent[],
  matchId: number,
  playerId: string,
): PlayerMatchStats {
  const own = activeEvents(events).filter((event) => event.matchId === matchId);
  const cards = own.filter(
    (event): event is CardEvent => event.type === 'card' && event.playerId === playerId,
  );
  const redCards = cards.filter((card) => card.cardId === RED_CARD_ID).length;
  return {
    goals: own.filter((event) => event.type === 'goal' && event.playerId === playerId).length,
    yellowCards: cards.filter((card) => card.cardId === YELLOW_CARD_ID).length,
    redCards,
    expelled: redCards > 0,
  };
}
