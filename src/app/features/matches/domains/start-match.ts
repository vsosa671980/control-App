import { Match } from './models/match';
import { MatchEvent } from './models/match-event';
import { MatchTimeRecord } from './models/match-time-record';
import { playsOnField } from '../../players/domains/plays-on-field';

export interface StartedMatch {
  match: Match;
  event: MatchEvent;
  records: MatchTimeRecord[];
}

/**
 * Inicia un partido programado: lo pasa a `in_progress`, registra el evento de inicio y la
 * entrada al campo de cada jugador que empieza jugando.
 * `nextId` es el primer identificador libre; se usan ids consecutivos a partir de él.
 */
export function startMatch(match: Match, now: Date, nextId: number): StartedMatch {
  if (match.state !== 'scheduled') {
    throw new Error(`Solo se puede iniciar un partido programado (estado: ${match.state}).`);
  }

  const timestamp = now.toISOString();
  const event: MatchEvent = { id: nextId, matchId: match.id, type: 'start', timestamp };
  const records = match.team.players
    .filter((player) => playsOnField(player.position))
    .map<MatchTimeRecord>((player, index) => ({
      id: nextId + 1 + index,
      matchId: match.id,
      playerId: player.id,
      isEntry: true,
      timestamp,
    }));

  return { match: { ...match, state: 'in_progress' }, event, records };
}
