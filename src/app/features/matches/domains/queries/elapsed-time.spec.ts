import { MatchEvent } from '../models/match-event';
import { matchElapsedSeconds } from './elapsed-time';

const at = (time: string) => new Date(`2026-04-19T${time}.000Z`);
const iso = (time: string) => `2026-04-19T${time}.000Z`;

describe('matchElapsedSeconds', () => {
  const start: MatchEvent = { id: 1, matchId: 1, type: 'start', timestamp: iso('11:30:00') };
  const half: MatchEvent = { id: 2, matchId: 1, type: 'half_time', timestamp: iso('11:50:00') };
  const resume: MatchEvent = { id: 3, matchId: 1, type: 'resume', timestamp: iso('12:05:00') };

  it('sin eventos de inicio vale 0', () => {
    expect(matchElapsedSeconds([], 1, at('12:00:00'))).toBe(0);
  });

  it('cuenta desde el inicio durante la primera parte', () => {
    expect(matchElapsedSeconds([start], 1, at('11:40:00'))).toBe(600);
  });

  it('se congela durante el descanso', () => {
    expect(matchElapsedSeconds([start, half], 1, at('11:55:00'))).toBe(1200);
    expect(matchElapsedSeconds([start, half], 1, at('12:30:00'))).toBe(1200);
  });

  it('retoma tras reanudar sin contar el descanso', () => {
    expect(matchElapsedSeconds([start, half, resume], 1, at('12:10:00'))).toBe(1200 + 300);
  });

  it('no depende del orden de los eventos ni cuenta otros partidos', () => {
    const other: MatchEvent = { id: 9, matchId: 2, type: 'start', timestamp: iso('10:00:00') };

    expect(matchElapsedSeconds([resume, other, half, start], 1, at('12:10:00'))).toBe(1500);
  });

  it('el final del partido congela el cronómetro', () => {
    const end: MatchEvent = { id: 4, matchId: 1, type: 'end', timestamp: iso('12:20:00') };

    expect(matchElapsedSeconds([start, half, resume, end], 1, at('13:00:00'))).toBe(1200 + 900);
  });

  it('finalizar desde el descanso no suma el descanso', () => {
    const end: MatchEvent = { id: 4, matchId: 1, type: 'end', timestamp: iso('12:00:00') };

    expect(matchElapsedSeconds([start, half, end], 1, at('13:00:00'))).toBe(1200);
  });
});
