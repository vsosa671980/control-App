import { RED_CARD_ID, YELLOW_CARD_ID } from '../models/card';
import { MatchEvent } from '../models/match-event';
import { matchScore } from '../queries/match-score';
import { playedSeconds } from '../queries/played-time';
import { isExpelled, playerMatchStats } from '../queries/player-status';
import { positionInMatch } from '../queries/position-in-match';
import { at, ev, iso, match, player } from '../testing/fixtures';
import { voidEvent } from './void-event';

const start = ev.start(1, '11:30:00');
const df = player('df', 2);

describe('voidEvent', () => {
  it('devuelve el evento de anulación sin modificar los demás', () => {
    const events = [start, ev.goal(10, '11:35:00', 'df')];

    const result = voidEvent(match(), events, 10, at('11:40:00'), 11);

    expect(result).toEqual({
      id: 11,
      matchId: 1,
      type: 'void',
      timestamp: iso('11:40:00'),
      targetEventId: 10,
    });
    expect(events).toHaveLength(2);
  });

  it('anula un gol: baja el marcador y deja de contar al goleador', () => {
    const events: MatchEvent[] = [start, ev.goal(10, '11:35:00', 'df')];
    expect(matchScore(events, 1).own).toBe(1);

    const after = [...events, voidEvent(match(), events, 10, at('11:40:00'), 11)];

    expect(matchScore(after, 1).own).toBe(0);
    expect(playerMatchStats(after, 1, 'df').goals).toBe(0);
  });

  it('anula un gol del rival', () => {
    const events: MatchEvent[] = [start, ev.opponentGoal(10, '11:35:00')];

    const after = [...events, voidEvent(match(), events, 10, at('11:40:00'), 11)];

    expect(matchScore(after, 1).opponent).toBe(0);
  });

  it('anula una amarilla', () => {
    const events: MatchEvent[] = [start, ev.card(10, '11:35:00', 'df', YELLOW_CARD_ID)];

    const after = [...events, voidEvent(match(), events, 10, at('11:40:00'), 11)];

    expect(playerMatchStats(after, 1, 'df').yellowCards).toBe(0);
  });

  it('anular la segunda amarilla deja la primera', () => {
    const events: MatchEvent[] = [
      start,
      ev.card(10, '11:33:00', 'df', YELLOW_CARD_ID),
      ev.card(11, '11:35:00', 'df', YELLOW_CARD_ID),
    ];

    const after = [...events, voidEvent(match(), events, 11, at('11:40:00'), 12)];

    expect(playerMatchStats(after, 1, 'df').yellowCards).toBe(1);
  });

  describe('anular una roja', () => {
    const red = ev.card(30, '11:40:00', 'df', RED_CARD_ID);

    it('deja de estar expulsado', () => {
      const events: MatchEvent[] = [start, red];
      expect(isExpelled(events, 1, 'df')).toBe(true);

      const after = [...events, voidEvent(match(), events, 30, at('11:45:00'), 40)];

      expect(isExpelled(after, 1, 'df')).toBe(false);
    });

    it('recupera el tiempo perdido en la misma parte', () => {
      const events: MatchEvent[] = [start, red];
      const after = [...events, voidEvent(match(), events, 30, at('11:45:00'), 40)];

      expect(playedSeconds(df, 1, events, at('11:45:00'))).toBe(600);
      expect(playedSeconds(df, 1, after, at('11:45:00'))).toBe(900);
    });

    it('recupera el tiempo sin contar el descanso', () => {
      const events: MatchEvent[] = [start, red, ev.half(31, '11:50:00'), ev.resume(32, '12:05:00')];
      const after = [...events, voidEvent(match(), events, 30, at('12:10:00'), 40)];

      expect(playedSeconds(df, 1, after, at('12:20:00'))).toBe(1200 + 900);
    });

    it('anulada en el descanso, vuelve a contar al reanudar', () => {
      const events: MatchEvent[] = [start, red, ev.half(31, '11:50:00')];
      const voided = voidEvent(match('half_time'), events, 30, at('11:55:00'), 40);
      const after = [...events, voided, ev.resume(41, '12:05:00')];

      expect(playedSeconds(df, 1, after, at('12:15:00'))).toBe(1200 + 600);
    });

    it('si el jugador estaba en el banquillo no genera tiempo', () => {
      const sub = player('sub', 7);
      const events: MatchEvent[] = [start, ev.card(30, '11:40:00', 'sub', RED_CARD_ID)];
      const after = [...events, voidEvent(match(), events, 30, at('11:45:00'), 40)];

      expect(playedSeconds(sub, 1, after, at('11:50:00'))).toBe(0);
    });
  });

  describe('anular un cambio de posición', () => {
    it('devuelve al jugador a su posición anterior y corrige el tiempo', () => {
      const events: MatchEvent[] = [start, ev.change(10, '11:40:00', 'df', 2, 7)];
      expect(playedSeconds(df, 1, events, at('11:50:00'))).toBe(600);

      const after = [...events, voidEvent(match(), events, 10, at('11:45:00'), 11)];

      expect(positionInMatch(df, 1, after).id).toBe(2);
      expect(playedSeconds(df, 1, after, at('11:50:00'))).toBe(1200);
    });

    it('un suplente cuyo cambio al campo se anula no suma tiempo', () => {
      const sub = player('sub', 7);
      const events: MatchEvent[] = [start, ev.change(10, '11:40:00', 'sub', 7, 4)];

      const after = [...events, voidEvent(match(), events, 10, at('11:45:00'), 11)];

      expect(playedSeconds(sub, 1, after, at('11:50:00'))).toBe(0);
    });

    it('solo se puede anular el último cambio activo del jugador', () => {
      const events: MatchEvent[] = [
        start,
        ev.change(10, '11:40:00', 'df', 2, 7),
        ev.change(11, '11:45:00', 'df', 7, 4),
      ];

      expect(() => voidEvent(match(), events, 10, at('11:50:00'), 12)).toThrow(/último cambio/);
      expect(() => voidEvent(match(), events, 11, at('11:50:00'), 12)).not.toThrow();
    });

    it('tras anular el último, se puede anular el anterior', () => {
      const events: MatchEvent[] = [
        start,
        ev.change(10, '11:40:00', 'df', 2, 7),
        ev.change(11, '11:45:00', 'df', 7, 4),
        ev.void(12, '11:50:00', 11),
      ];

      expect(() => voidEvent(match(), events, 10, at('11:55:00'), 13)).not.toThrow();
    });

    it('rechaza anularlo si el jugador ha marcado o recibido tarjeta después', () => {
      const withGoal: MatchEvent[] = [
        start,
        ev.change(10, '11:40:00', 'sub', 7, 4),
        ev.goal(11, '11:45:00', 'sub'),
      ];
      const withCard: MatchEvent[] = [
        start,
        ev.change(10, '11:40:00', 'sub', 7, 4),
        ev.card(11, '11:45:00', 'sub', YELLOW_CARD_ID),
      ];

      expect(() => voidEvent(match(), withGoal, 10, at('11:50:00'), 12)).toThrow(/anula antes/);
      expect(() => voidEvent(match(), withCard, 10, at('11:50:00'), 12)).toThrow(/anula antes/);
    });

    it('permite anularlo si el gol posterior ya estaba anulado', () => {
      const events: MatchEvent[] = [
        start,
        ev.change(10, '11:40:00', 'sub', 7, 4),
        ev.goal(11, '11:45:00', 'sub'),
        ev.void(12, '11:46:00', 11),
      ];

      expect(() => voidEvent(match(), events, 10, at('11:50:00'), 13)).not.toThrow();
    });

    it('los goles de otros jugadores no impiden anularlo', () => {
      const events: MatchEvent[] = [
        start,
        ev.change(10, '11:40:00', 'sub', 7, 4),
        ev.goal(11, '11:45:00', 'gk'),
      ];

      expect(() => voidEvent(match(), events, 10, at('11:50:00'), 12)).not.toThrow();
    });
  });

  it('se puede anular en el descanso', () => {
    const events = [start, ev.goal(10, '11:35:00', 'df'), ev.half(11, '11:50:00')];

    expect(() => voidEvent(match('half_time'), events, 10, at('11:55:00'), 12)).not.toThrow();
  });

  it('rechaza partidos no iniciados o terminados', () => {
    const events = [ev.goal(10, '11:35:00', 'df')];

    expect(() => voidEvent(match('scheduled'), events, 10, at('11:40:00'), 11)).toThrow();
    expect(() => voidEvent(match('finished'), events, 10, at('11:40:00'), 11)).toThrow();
  });

  it('rechaza eventos inexistentes, de otro partido, de otro tipo o ya anulados', () => {
    const goal = ev.goal(10, '11:35:00', 'df');
    const events: MatchEvent[] = [start, goal, ev.goal(50, '11:35:00', 'df', 2)];
    const run = (eventId: number, list: MatchEvent[] = events) =>
      voidEvent(match(), list, eventId, at('11:40:00'), 99);

    expect(() => run(404)).toThrow();
    expect(() => run(50)).toThrow();
    expect(() => run(1)).toThrow();
    expect(() => run(10, [...events, run(10)])).toThrow();
  });

  it('no se puede anular una anulación', () => {
    const goal = ev.goal(10, '11:35:00', 'df');
    const first = voidEvent(match(), [start, goal], 10, at('11:40:00'), 11);

    expect(() => voidEvent(match(), [start, goal, first], 11, at('11:41:00'), 12)).toThrow();
  });
});
