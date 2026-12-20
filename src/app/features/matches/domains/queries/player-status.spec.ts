import { RED_CARD_ID, YELLOW_CARD_ID } from '../models/card';
import { MatchEvent } from '../models/match-event';
import { matchScore } from './match-score';
import { isExpelled, playerMatchStats } from './player-status';

const iso = (time: string) => `2026-04-19T${time}.000Z`;

function card(id: number, playerId: string, cardId: number, matchId = 1): MatchEvent {
  return { id, matchId, type: 'card', timestamp: iso('11:35:00'), playerId, cardId };
}

describe('playerMatchStats, matchScore e isExpelled', () => {
  const events: MatchEvent[] = [
    { id: 1, matchId: 1, type: 'goal', timestamp: iso('11:31:00'), playerId: 'df' },
    { id: 2, matchId: 1, type: 'goal', timestamp: iso('11:32:00'), playerId: 'df' },
    { id: 3, matchId: 1, type: 'goal', timestamp: iso('11:33:00'), playerId: 'gk' },
    { id: 4, matchId: 1, type: 'opponent_goal', timestamp: iso('11:34:00') },
    card(5, 'df', YELLOW_CARD_ID),
    card(6, 'df', YELLOW_CARD_ID),
    card(7, 'gk', RED_CARD_ID),
    { id: 8, matchId: 2, type: 'goal', timestamp: iso('11:31:00'), playerId: 'df' },
    { id: 9, matchId: 2, type: 'opponent_goal', timestamp: iso('11:31:00') },
  ];

  it('cuenta goles y tarjetas de un jugador solo en su partido', () => {
    expect(playerMatchStats(events, 1, 'df')).toEqual({
      goals: 2,
      yellowCards: 2,
      redCards: 0,
      expelled: false,
    });
    expect(playerMatchStats(events, 1, 'gk')).toEqual({
      goals: 1,
      yellowCards: 0,
      redCards: 1,
      expelled: true,
    });
    expect(playerMatchStats(events, 1, 'sub')).toEqual({
      goals: 0,
      yellowCards: 0,
      redCards: 0,
      expelled: false,
    });
  });

  it('calcula el marcador de cada partido por separado', () => {
    expect(matchScore(events, 1)).toEqual({ own: 3, opponent: 1 });
    expect(matchScore(events, 2)).toEqual({ own: 1, opponent: 1 });
    expect(matchScore([], 1)).toEqual({ own: 0, opponent: 0 });
  });

  it('isExpelled solo es cierto tras una roja', () => {
    expect(isExpelled(events, 1, 'gk')).toBe(true);
    expect(isExpelled(events, 1, 'df')).toBe(false);
    expect(isExpelled(events, 2, 'gk')).toBe(false);
  });
});
