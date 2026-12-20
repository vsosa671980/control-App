import { MatchEvent } from '../models/match-event';

/**
 * Segundos de partido transcurridos sin contar el descanso. Se detiene mientras el partido está
 * en el descanso y al finalizar, y se calcula siempre desde los eventos.
 */
export function matchElapsedSeconds(
  events: readonly MatchEvent[],
  matchId: number,
  now: Date,
): number {
  const timeline = events
    .filter(
      (event) =>
        event.matchId === matchId && ['start', 'half_time', 'resume', 'end'].includes(event.type),
    )
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp) || a.id - b.id);

  let milliseconds = 0;
  let runningSince: number | null = null;
  for (const event of timeline) {
    const at = Date.parse(event.timestamp);
    if (event.type === 'half_time' || event.type === 'end') {
      if (runningSince !== null) {
        milliseconds += at - runningSince;
        runningSince = null;
      }
    } else {
      runningSince ??= at;
    }
  }
  if (runningSince !== null) {
    milliseconds += Math.max(0, now.getTime() - runningSince);
  }

  return Math.floor(milliseconds / 1000);
}
