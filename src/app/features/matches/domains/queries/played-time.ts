import { Player } from '../../../players/domains/models/player';
import { POSITIONS } from '../../../players/domains/models/position';
import { playsOnField } from '../../../players/domains/plays-on-field';
import { RED_CARD_ID } from '../models/card';
import { MatchEvent } from '../models/match-event';
import { activeEvents } from './active-events';

/**
 * Segundos jugados por un jugador en un partido, calculados solo desde los eventos activos.
 *
 * Un jugador cuenta tiempo mientras el balón está en juego (desde `start` o `resume` hasta
 * `half_time` o `end`), su posición en el partido es de campo y no está expulsado. Como no hay
 * contadores guardados, anular un evento corrige el tiempo por sí solo. Si el partido sigue en
 * juego, el último tramo cuenta hasta `now`.
 */
export function playedSeconds(
  player: Player,
  matchId: number,
  events: readonly MatchEvent[],
  now: Date,
): number {
  const timeline = activeEvents(events)
    .filter((event) => event.matchId === matchId)
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp) || a.id - b.id);

  let position = player.position;
  let ballInPlay = false;
  let expelled = false;
  let milliseconds = 0;
  let last = 0;
  const counting = () => ballInPlay && playsOnField(position) && !expelled;

  for (const event of timeline) {
    const at = Date.parse(event.timestamp);
    if (counting()) {
      milliseconds += at - last;
    }
    last = at;

    switch (event.type) {
      case 'start':
      case 'resume':
        ballInPlay = true;
        break;
      case 'half_time':
      case 'end':
        ballInPlay = false;
        break;
      case 'position_change':
        if (event.playerId === player.id) {
          position = POSITIONS.find((item) => item.id === event.toPositionId) ?? position;
        }
        break;
      case 'card':
        if (event.playerId === player.id && event.cardId === RED_CARD_ID) {
          expelled = true;
        }
        break;
    }
  }
  if (counting()) {
    milliseconds += Math.max(0, now.getTime() - last);
  }

  return Math.floor(milliseconds / 1000);
}

/** Formatea segundos como `mm:ss`; pasada la hora sigue contando minutos (por ejemplo `75:03`). */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  return `${minutes.toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
}
