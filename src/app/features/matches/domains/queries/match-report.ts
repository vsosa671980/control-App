import { Player } from '../../../players/domains/models/player';
import { POSITIONS } from '../../../players/domains/models/position';
import { playsOnField } from '../../../players/domains/plays-on-field';
import { CARDS, RED_CARD_ID } from '../models/card';
import { Match } from '../models/match';
import { MatchEvent } from '../models/match-event';
import { activeEvents } from './active-events';
import { matchElapsedSeconds } from './elapsed-time';
import { matchScore, MatchScore } from './match-score';
import { playedSeconds } from './played-time';
import { playerMatchStats } from './player-status';
import { positionInMatch } from './position-in-match';

/** Dos cambios de posición del mismo partido a menos de esto se consideran una sustitución. */
const SUBSTITUTION_WINDOW_MS = 60_000;

export type ReportEntryKind =
  | 'start'
  | 'half_time'
  | 'resume'
  | 'end'
  | 'goal'
  | 'opponent_goal'
  | 'yellow'
  | 'red'
  | 'substitution'
  | 'position_change';

export interface ReportEntry {
  /** Evento(s) de origen; una sustitución agrupa dos cambios de posición. */
  eventIds: number[];
  kind: ReportEntryKind;
  /** Marca de tiempo ISO del evento. */
  timestamp: string;
  /** Segundos de partido transcurridos (sin descanso) en el momento del evento. */
  elapsedSeconds: number;
  /** Texto que se muestra en la cronología. */
  text: string;
}

export interface PlayerReportRow {
  player: Player;
  /** Posición con la que empezó el partido (la de la plantilla). */
  startingPosition: string;
  playedSeconds: number;
  goals: number;
  yellowCards: number;
  redCards: number;
}

export interface MatchReport {
  match: Match;
  score: MatchScore;
  /** Segundos de partido sin contar el descanso. */
  totalSeconds: number;
  timeline: ReportEntry[];
  players: PlayerReportRow[];
}

const nameOf = (player: Player | undefined, fallback: string) =>
  player ? `${player.name} ${player.surname}`.trim() : fallback;

const positionName = (id: number) => POSITIONS.find((position) => position.id === id)?.name ?? '';

type PositionChange = Extract<MatchEvent, { type: 'position_change' }>;

const onField = (positionId: number) =>
  playsOnField(POSITIONS.find((position) => position.id === positionId) ?? POSITIONS[6]);

/**
 * Empareja cambios de posición consecutivos como sustitución: un jugador de campo que pasa a
 * suplente y otro suplente que pasa a una posición de campo, con menos de un minuto de
 * diferencia. Es una inferencia: el modelo registra cambios individuales, no sustituciones.
 * Solo se empareja cuando no hay ambigüedad (una salida y una entrada); si no, los cambios se
 * muestran sueltos. Devuelve, por cada salida emparejada, el id de la entrada.
 */
function pairSubstitutions(changes: PositionChange[]): Map<number, number> {
  const isOut = (change: PositionChange) =>
    onField(change.fromPositionId) && !onField(change.toPositionId);
  const isIn = (change: PositionChange) =>
    !onField(change.fromPositionId) && onField(change.toPositionId);
  const near = (a: PositionChange, b: PositionChange) =>
    Math.abs(Date.parse(a.timestamp) - Date.parse(b.timestamp)) < SUBSTITUTION_WINDOW_MS;

  const pairs = new Map<number, number>();
  for (const out of changes.filter(isOut)) {
    const ins = changes.filter((other) => isIn(other) && near(out, other));
    const outs =
      ins.length === 1 ? changes.filter((other) => isOut(other) && near(other, ins[0])) : [];
    if (ins.length === 1 && outs.length === 1) {
      pairs.set(out.id, ins[0].id);
    }
  }
  return pairs;
}

/**
 * Informe de un partido: cronología de lo ocurrido (sin eventos anulados), marcador final y
 * minutos jugados por cada jugador. Función pura: no depende de Angular.
 */
export function buildMatchReport(
  match: Match,
  events: readonly MatchEvent[],
  now: Date,
): MatchReport {
  const active = activeEvents(events)
    .filter((event) => event.matchId === match.id)
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp) || a.id - b.id);
  const playersById = new Map(match.team.players.map((player) => [player.id, player]));
  const elapsedAt = (event: MatchEvent) =>
    matchElapsedSeconds(
      active.filter((other) => other.id <= event.id),
      match.id,
      new Date(event.timestamp),
    );

  const changes = active.filter(
    (event): event is PositionChange => event.type === 'position_change',
  );
  const pairs = pairSubstitutions(changes);
  const pairedIn = new Set(pairs.values());

  const timeline: ReportEntry[] = [];
  const add = (
    event: MatchEvent,
    kind: ReportEntryKind,
    text: string,
    eventIds: number[] = [event.id],
  ) =>
    timeline.push({
      eventIds,
      kind,
      timestamp: event.timestamp,
      elapsedSeconds: elapsedAt(event),
      text,
    });

  for (const event of active) {
    switch (event.type) {
      case 'start':
        add(event, 'start', 'Inicio del partido');
        break;
      case 'half_time':
        add(event, 'half_time', 'Fin de la primera parte');
        break;
      case 'resume':
        add(event, 'resume', 'Inicio de la segunda parte');
        break;
      case 'end':
        add(event, 'end', 'Final del partido');
        break;
      case 'goal':
        add(event, 'goal', `Gol de ${nameOf(playersById.get(event.playerId), event.playerId)}`);
        break;
      case 'opponent_goal':
        add(event, 'opponent_goal', 'Gol del rival');
        break;
      case 'card': {
        const card = CARDS.find((item) => item.id === event.cardId);
        add(
          event,
          event.cardId === RED_CARD_ID ? 'red' : 'yellow',
          `Tarjeta ${(card?.description ?? '').toLowerCase()} a ${nameOf(
            playersById.get(event.playerId),
            event.playerId,
          )}`,
        );
        break;
      }
      case 'position_change': {
        if (pairedIn.has(event.id)) {
          break;
        }
        const incoming = changes.find((change) => change.id === pairs.get(event.id));
        const who = nameOf(playersById.get(event.playerId), event.playerId);
        if (incoming) {
          const inName = nameOf(playersById.get(incoming.playerId), incoming.playerId);
          add(event, 'substitution', `Cambio: sale ${who}, entra ${inName}`, [
            event.id,
            incoming.id,
          ]);
        } else {
          add(
            event,
            'position_change',
            `${who} pasa de ${positionName(event.fromPositionId)} a ${positionName(event.toPositionId)}`,
          );
        }
        break;
      }
      case 'void':
        break;
    }
  }

  const players = match.team.players
    .filter((player) => player.position.id !== 5 && player.position.id !== 6)
    .map<PlayerReportRow>((player) => {
      const stats = playerMatchStats(events, match.id, player.id);
      return {
        player,
        startingPosition: player.position.name,
        playedSeconds: playedSeconds(player, match.id, events, now),
        goals: stats.goals,
        yellowCards: stats.yellowCards,
        redCards: stats.redCards,
      };
    });

  return {
    match,
    score: matchScore(events, match.id),
    totalSeconds: matchElapsedSeconds(events, match.id, now),
    timeline,
    players,
  };
}

/** Posición con la que el jugador acabó el partido, para mostrarla junto a sus minutos. */
export function finalPosition(
  player: Player,
  matchId: number,
  events: readonly MatchEvent[],
): string {
  return positionInMatch(player, matchId, events).name;
}
