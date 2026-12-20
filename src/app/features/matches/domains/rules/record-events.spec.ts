import { RED_CARD_ID, YELLOW_CARD_ID } from '../models/card';
import { MatchEvent } from '../models/match-event';
import { playedSeconds } from '../queries/played-time';
import { at, ev, iso, match, player } from '../testing/fixtures';
import { recordCard, recordGoal, recordOpponentGoal } from './record-events';

describe('recordGoal', () => {
  it('anota el gol de un jugador que está en el campo', () => {
    const event = recordGoal(match(), [], 'df', at('11:40:00'), 7);

    expect(event).toEqual({
      id: 7,
      matchId: 1,
      type: 'goal',
      timestamp: iso('11:40:00'),
      playerId: 'df',
    });
  });

  it('rechaza suplentes, cuerpo técnico, ajenos, expulsados y otros estados', () => {
    expect(() => recordGoal(match(), [], 'sub', at('11:40:00'), 1)).toThrow();
    expect(() => recordGoal(match(), [], 'del', at('11:40:00'), 1)).toThrow();
    expect(() => recordGoal(match(), [], 'nadie', at('11:40:00'), 1)).toThrow();
    expect(() =>
      recordGoal(match(), [ev.card(1, '11:35:00', 'df', RED_CARD_ID)], 'df', at('11:40:00'), 2),
    ).toThrow();
    expect(() => recordGoal(match('half_time'), [], 'df', at('11:40:00'), 1)).toThrow();
    expect(() => recordGoal(match('scheduled'), [], 'df', at('11:40:00'), 1)).toThrow();
  });

  it('usa la posición del partido: un suplente que entra puede marcar', () => {
    const events = [ev.change(1, '11:35:00', 'sub', 7, 4)];

    expect(recordGoal(match(), events, 'sub', at('11:40:00'), 2).playerId).toBe('sub');
  });
});

describe('recordOpponentGoal', () => {
  it('anota el gol del rival en un partido en curso', () => {
    expect(recordOpponentGoal(match(), at('11:40:00'), 3)).toEqual({
      id: 3,
      matchId: 1,
      type: 'opponent_goal',
      timestamp: iso('11:40:00'),
    });
  });

  it.each(['scheduled', 'half_time', 'finished'] as const)('rechaza el estado %s', (state) => {
    expect(() => recordOpponentGoal(match(state), at('11:40:00'), 1)).toThrow();
  });
});

describe('recordCard', () => {
  it('anota una amarilla', () => {
    const event = recordCard(match(), [], 'df', YELLOW_CARD_ID, at('11:40:00'), 8);

    expect(event).toMatchObject({ id: 8, type: 'card', playerId: 'df', cardId: 1 });
  });

  it('anota una roja', () => {
    const event = recordCard(match(), [], 'df', RED_CARD_ID, at('11:40:00'), 8);

    expect(event).toMatchObject({ id: 8, type: 'card', playerId: 'df', cardId: 2 });
  });

  it('se admite a un suplente', () => {
    expect(() => recordCard(match(), [], 'sub', RED_CARD_ID, at('11:40:00'), 8)).not.toThrow();
  });

  it('se admite en el descanso, pero no antes de empezar ni al terminar', () => {
    const run = (state: 'half_time' | 'scheduled' | 'finished') =>
      recordCard(match(state), [], 'df', YELLOW_CARD_ID, at('12:00:00'), 1);

    expect(() => run('half_time')).not.toThrow();
    expect(() => run('scheduled')).toThrow();
    expect(() => run('finished')).toThrow();
  });

  it('rechaza tarjetas desconocidas, cuerpo técnico, ajenos y expulsados', () => {
    const run = (playerId: string, cardId: number, events: MatchEvent[] = []) =>
      recordCard(match(), events, playerId, cardId, at('11:40:00'), 1);

    expect(() => run('df', 99)).toThrow();
    expect(() => run('del', YELLOW_CARD_ID)).toThrow();
    expect(() => run('nadie', YELLOW_CARD_ID)).toThrow();
    expect(() => run('df', YELLOW_CARD_ID, [ev.card(1, '11:35:00', 'df', RED_CARD_ID)])).toThrow();
  });

  it('un expulsado conserva el tiempo jugado hasta la roja', () => {
    const start = ev.start(1, '11:30:00');
    const red = recordCard(match(), [start], 'df', RED_CARD_ID, at('11:40:00'), 8);

    expect(playedSeconds(player('df', 2), 1, [start, red], at('12:30:00'))).toBe(600);
  });
});
