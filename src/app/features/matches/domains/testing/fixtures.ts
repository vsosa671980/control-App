import { Player } from '../../../players/domains/models/player';
import { POSITIONS } from '../../../players/domains/models/position';
import { Match } from '../models/match';
import { MatchEvent } from '../models/match-event';

/** Utilidades compartidas por los tests del dominio. No se importan desde código de la app. */

export function player(id: string, positionId: number): Player {
  const position = POSITIONS.find((item) => item.id === positionId);
  if (!position) {
    throw new Error(`Posición desconocida: ${positionId}`);
  }
  return {
    id,
    name: id,
    surname: '',
    position,
    team: 1,
    dorsal: null,
    photo: null,
    state: 'active',
  };
}

/** Equipo de prueba: portero `gk`, defensa `df`, suplente `sub` y delegado `del`. */
export function match(state: Match['state'] = 'in_progress', players?: Player[]): Match {
  return {
    id: 1,
    date: '2026-04-19T11:30:00',
    address: 'Campo',
    duration: 60,
    state,
    team: {
      id: 1,
      name: 'Equipo',
      players: players ?? [player('gk', 1), player('df', 2), player('sub', 7), player('del', 5)],
    },
  };
}

export const at = (time: string) => new Date(`2026-04-19T${time}.000Z`);
export const iso = (time: string) => `2026-04-19T${time}.000Z`;

/** Constructores de eventos con marca de tiempo del día de prueba. */
export const ev = {
  start: (id: number, time: string, matchId = 1): MatchEvent => ({
    id,
    matchId,
    type: 'start',
    timestamp: iso(time),
  }),
  half: (id: number, time: string, matchId = 1): MatchEvent => ({
    id,
    matchId,
    type: 'half_time',
    timestamp: iso(time),
  }),
  resume: (id: number, time: string, matchId = 1): MatchEvent => ({
    id,
    matchId,
    type: 'resume',
    timestamp: iso(time),
  }),
  end: (id: number, time: string, matchId = 1): MatchEvent => ({
    id,
    matchId,
    type: 'end',
    timestamp: iso(time),
  }),
  change: (
    id: number,
    time: string,
    playerId: string,
    fromPositionId: number,
    toPositionId: number,
    matchId = 1,
  ): MatchEvent => ({
    id,
    matchId,
    type: 'position_change',
    timestamp: iso(time),
    playerId,
    fromPositionId,
    toPositionId,
  }),
  goal: (id: number, time: string, playerId: string, matchId = 1): MatchEvent => ({
    id,
    matchId,
    type: 'goal',
    timestamp: iso(time),
    playerId,
  }),
  opponentGoal: (id: number, time: string, matchId = 1): MatchEvent => ({
    id,
    matchId,
    type: 'opponent_goal',
    timestamp: iso(time),
  }),
  card: (id: number, time: string, playerId: string, cardId: number, matchId = 1): MatchEvent => ({
    id,
    matchId,
    type: 'card',
    timestamp: iso(time),
    playerId,
    cardId,
  }),
  void: (id: number, time: string, targetEventId: number, matchId = 1): MatchEvent => ({
    id,
    matchId,
    type: 'void',
    timestamp: iso(time),
    targetEventId,
  }),
};
