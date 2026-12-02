import { MatchTimeRecord } from './models/match-time-record';

/**
 * Segundos jugados por un jugador en un partido, calculados desde los registros de entrada y
 * salida. Un tramo sin salida sigue abierto y cuenta hasta `now`.
 */
export function playedSeconds(
  records: readonly MatchTimeRecord[],
  matchId: number,
  playerId: string,
  now: Date,
): number {
  const own = records
    .filter((record) => record.matchId === matchId && record.playerId === playerId)
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));

  let milliseconds = 0;
  let enteredAt: number | null = null;
  for (const record of own) {
    const at = Date.parse(record.timestamp);
    if (record.isEntry) {
      enteredAt ??= at;
    } else if (enteredAt !== null) {
      milliseconds += at - enteredAt;
      enteredAt = null;
    }
  }
  if (enteredAt !== null) {
    milliseconds += Math.max(0, now.getTime() - enteredAt);
  }

  return Math.floor(milliseconds / 1000);
}

/** Formatea segundos como `mm:ss`; pasada la hora sigue contando minutos (por ejemplo `75:03`). */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  return `${minutes.toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
}
