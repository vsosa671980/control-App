import { at, iso, match } from '../testing/fixtures';
import { startMatch } from './start-match';

describe('startMatch', () => {
  const now = at('11:30:05');

  it('pasa el partido a in_progress y registra el inicio', () => {
    const result = startMatch(match('scheduled'), now, 10);

    expect(result.match.state).toBe('in_progress');
    expect(result.event).toEqual({
      id: 10,
      matchId: 1,
      type: 'start',
      timestamp: iso('11:30:05'),
    });
  });

  it('no modifica el partido original', () => {
    const original = match('scheduled');
    startMatch(original, now, 1);

    expect(original.state).toBe('scheduled');
  });

  it.each(['in_progress', 'half_time', 'finished'] as const)(
    'rechaza un partido en estado %s',
    (state) => {
      expect(() => startMatch(match(state), now, 1)).toThrow();
    },
  );
});
