import { MatchEvent } from '../models/match-event';
import { matchElapsedSeconds } from '../queries/elapsed-time';
import { playedSeconds } from '../queries/played-time';
import { at, ev, iso, match, player } from '../testing/fixtures';
import { endMatch } from './end-match';

describe('endMatch', () => {
  it.each(['in_progress', 'half_time'] as const)('finaliza un partido en estado %s', (state) => {
    const result = endMatch(match(state), at('12:30:00'), 10);

    expect(result.match.state).toBe('finished');
    expect(result.event).toEqual({
      id: 10,
      matchId: 1,
      type: 'end',
      timestamp: iso('12:30:00'),
    });
  });

  it.each(['scheduled', 'finished'] as const)('rechaza un partido en estado %s', (state) => {
    expect(() => endMatch(match(state), at('12:30:00'), 1)).toThrow();
  });

  it('no modifica el partido original', () => {
    const original = match();
    endMatch(original, at('12:30:00'), 1);

    expect(original.state).toBe('in_progress');
  });

  it('congela el cronómetro y el tiempo de los jugadores', () => {
    const events: MatchEvent[] = [ev.start(1, '11:30:00'), ev.end(2, '12:00:00')];

    expect(matchElapsedSeconds(events, 1, at('13:00:00'))).toBe(1800);
    expect(playedSeconds(player('gk', 1), 1, events, at('13:00:00'))).toBe(1800);
  });

  it('desde el descanso, el tiempo del descanso no suma', () => {
    const events: MatchEvent[] = [
      ev.start(1, '11:30:00'),
      ev.half(2, '11:50:00'),
      ev.end(3, '12:10:00'),
    ];

    expect(matchElapsedSeconds(events, 1, at('13:00:00'))).toBe(1200);
    expect(playedSeconds(player('gk', 1), 1, events, at('13:00:00'))).toBe(1200);
  });
});
