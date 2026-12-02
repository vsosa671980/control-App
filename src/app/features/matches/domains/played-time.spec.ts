import { MatchTimeRecord } from './models/match-time-record';
import { formatClock, playedSeconds } from './played-time';

let nextId = 1;
function record(isEntry: boolean, time: string, playerId = 'p1', matchId = 1): MatchTimeRecord {
  return { id: nextId++, matchId, playerId, isEntry, timestamp: `2026-04-12T${time}` };
}

describe('playedSeconds', () => {
  const now = new Date('2026-04-12T11:40:00');

  it('devuelve 0 sin registros', () => {
    expect(playedSeconds([], 1, 'p1', now)).toBe(0);
  });

  it('cuenta hasta ahora un tramo abierto', () => {
    expect(playedSeconds([record(true, '11:30:00')], 1, 'p1', now)).toBe(600);
  });

  it('suma tramos cerrados y el tramo abierto', () => {
    const records = [
      record(true, '11:00:00'),
      record(false, '11:10:00'),
      record(true, '11:30:00'),
      record(false, '11:35:00'),
      record(true, '11:38:00'),
    ];

    expect(playedSeconds(records, 1, 'p1', now)).toBe(600 + 300 + 120);
  });

  it('no depende del orden de los registros', () => {
    const records = [record(false, '11:10:00'), record(true, '11:00:00')];

    expect(playedSeconds(records, 1, 'p1', now)).toBe(600);
  });

  it('ignora otros jugadores y otros partidos', () => {
    const records = [
      record(true, '11:00:00', 'p2'),
      record(true, '11:00:00', 'p1', 2),
      record(true, '11:35:00'),
    ];

    expect(playedSeconds(records, 1, 'p1', now)).toBe(300);
  });

  it('no devuelve tiempo negativo si now es anterior a la entrada', () => {
    expect(playedSeconds([record(true, '11:50:00')], 1, 'p1', now)).toBe(0);
  });
});

describe('formatClock', () => {
  it('formatea mm:ss y sigue contando pasada la hora', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(754)).toBe('12:34');
    expect(formatClock(4503)).toBe('75:03');
  });
});
