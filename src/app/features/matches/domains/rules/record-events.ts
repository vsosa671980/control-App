import { playsOnField } from '../../../players/domains/plays-on-field';
import { CHANGEABLE_POSITION_IDS } from '../constants';
import { CARDS } from '../models/card';
import { Match } from '../models/match';
import { CardEvent, GoalEvent, MatchEvent, OpponentGoalEvent } from '../models/match-event';
import { isExpelled } from '../queries/player-status';
import { positionInMatch } from '../queries/position-in-match';
import { assertState, findPlayer } from './guards';

/** Anota un gol de un jugador que esté en el campo y no esté expulsado. */
export function recordGoal(
  match: Match,
  events: readonly MatchEvent[],
  playerId: string,
  now: Date,
  nextId: number,
): GoalEvent {
  assertState(match, ['in_progress'], 'anotar un gol');
  const player = findPlayer(match, playerId);
  if (isExpelled(events, match.id, playerId)) {
    throw new Error(`El jugador ${player.name} está expulsado.`);
  }
  if (!playsOnField(positionInMatch(player, match.id, events))) {
    throw new Error(`El jugador ${player.name} no está en el campo.`);
  }

  return { id: nextId, matchId: match.id, type: 'goal', timestamp: now.toISOString(), playerId };
}

/** Anota un gol del equipo contrario. */
export function recordOpponentGoal(match: Match, now: Date, nextId: number): OpponentGoalEvent {
  assertState(match, ['in_progress'], 'anotar un gol del rival');

  return { id: nextId, matchId: match.id, type: 'opponent_goal', timestamp: now.toISOString() };
}

/**
 * Anota una tarjeta. La roja expulsa al jugador: deja de contar tiempo y no puede volver, algo
 * que se deduce del evento sin guardar nada más. Las tarjetas se admiten en juego y en el
 * descanso, a jugadores y suplentes.
 */
export function recordCard(
  match: Match,
  events: readonly MatchEvent[],
  playerId: string,
  cardId: number,
  now: Date,
  nextId: number,
): CardEvent {
  assertState(match, ['in_progress', 'half_time'], 'anotar una tarjeta');
  const player = findPlayer(match, playerId);
  if (!CARDS.some((card) => card.id === cardId)) {
    throw new Error(`Tarjeta desconocida: ${cardId}`);
  }
  if (!CHANGEABLE_POSITION_IDS.includes(positionInMatch(player, match.id, events).id)) {
    throw new Error(`${player.name} no puede recibir tarjetas.`);
  }
  if (isExpelled(events, match.id, playerId)) {
    throw new Error(`El jugador ${player.name} ya está expulsado.`);
  }

  return {
    id: nextId,
    matchId: match.id,
    type: 'card',
    timestamp: now.toISOString(),
    playerId,
    cardId,
  };
}
