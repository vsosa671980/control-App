import { RED_CARD_ID } from '../models/card';
import { MatchEvent } from '../models/match-event';
import { playedSeconds } from '../queries/played-time';
import { at, ev, iso, match, player } from '../testing/fixtures';
import { pauseMatch, resumeMatch } from './pause-resume';

describe('pauseMatch', () => {
  it('pasa a half_time y registra el evento', () => {
    const result = pauseMatch(match(), at('12:00:00'), 10);

    expect(result.match.state).toBe('half_time');
    expect(result.event).toEqual({
      id: 10,
      matchId: 1,
      type: 'half_time',
      timestamp: iso('12:00:00'),
    });
  });

  it.each(['scheduled', 'half_time', 'finished'] as const)('rechaza el estado %s', (state) => {
    expect(() => pauseMatch(match(state), at('12:00:00'), 1)).toThrow();
  });
});

describe('resumeMatch', () => {
  it('pasa a in_progress y registra el evento', () => {
    const result = resumeMatch(match('half_time'), at('12:15:00'), 20);

    expect(result.match.state).toBe('in_progress');
    expect(result.event).toEqual({
      id: 20,
      matchId: 1,
      type: 'resume',
      timestamp: iso('12:15:00'),
    });
  });

  it.each(['scheduled', 'in_progress', 'finished'] as const)('rechaza el estado %s', (state) => {
    expect(() => resumeMatch(match(state), at('12:15:00'), 1)).toThrow();
  });
});

describe('descanso y segunda parte', () => {
  const gk = player('gk', 1);
  const start = ev.start(1, '11:30:00');

  it('el descanso no suma tiempo y la segunda parte retoma el acumulado', () => {
    const paused = pauseMatch(match(), at('11:50:00'), 10);
    const resumed = resumeMatch(paused.match, at('12:10:00'), 20);
    const events: MatchEvent[] = [start, paused.event, resumed.event];

    expect(playedSeconds(gk, 1, events.slice(0, 2), at('12:00:00'))).toBe(1200);
    expect(playedSeconds(gk, 1, events, at('12:15:00'))).toBe(1200 + 300);
  });

  it('respeta los cambios de posición hechos en el descanso', () => {
    const df = player('df', 2);
    const sub = player('sub', 7);
    const events: MatchEvent[] = [
      start,
      ev.half(2, '11:50:00'),
      ev.change(3, '11:55:00', 'sub', 7, 4),
      ev.change(4, '11:56:00', 'df', 2, 7),
      ev.resume(5, '12:05:00'),
    ];

    expect(playedSeconds(sub, 1, events, at('12:15:00'))).toBe(600);
    expect(playedSeconds(df, 1, events, at('12:15:00'))).toBe(1200);
  });

  it('un expulsado no vuelve a contar tiempo al reanudar', () => {
    const df = player('df', 2);
    const events: MatchEvent[] = [
      start,
      ev.card(2, '11:40:00', 'df', RED_CARD_ID),
      ev.half(3, '11:50:00'),
      ev.resume(4, '12:05:00'),
    ];

    expect(playedSeconds(df, 1, events, at('12:30:00'))).toBe(600);
  });
});
