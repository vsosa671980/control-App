import { Observable } from 'rxjs';

export interface MatchDto {
  id: number;
  templateId: number | null;
  matchDate: string;
  address: string;
  durationMin: number;
  state: 'scheduled' | 'in_progress' | 'half_time' | 'finished';
  score: { own: number; opponent: number };
}

export interface SquadPlayerDto {
  playerId: number;
  name: string;
  surname: string;
  positionId: number;
  dorsal: number | null;
  isStarter: boolean;
}

export interface MatchEventDto {
  id: number;
  clientUuid: string;
  type: string;
  eventTime: string;
  playerId: number | null;
  fromPositionId: number | null;
  toPositionId: number | null;
  cardId: number | null;
  targetEventId: number | null;
  voided: boolean;
}

export interface CreateMatchEvent {
  clientUuid: string;
  type: string;
  eventTime: string;
  playerId?: number;
  fromPositionId?: number;
  toPositionId?: number;
  cardId?: number;
  targetEventId?: number;
  targetClientUuid?: string;
}

export interface EventSyncResponse {
  events: { clientUuid: string; id: number; created: boolean }[];
  matchState: MatchDto['state'];
  score: MatchDto['score'];
}

export abstract class MatchRepository {
  abstract getAll(): Observable<MatchDto[]>;
  abstract create(input: {
    matchDate: string;
    address: string;
    durationMin: number;
    templateId?: number | null;
  }): Observable<MatchDto>;
  abstract getSquad(matchId: number): Observable<SquadPlayerDto[]>;
  abstract replaceSquad(
    matchId: number,
    players: { playerId: number; isStarter: boolean; positionId?: number }[],
  ): Observable<SquadPlayerDto[]>;
  abstract getEvents(matchId: number): Observable<MatchEventDto[]>;
  abstract addEvents(matchId: number, events: CreateMatchEvent[]): Observable<EventSyncResponse>;
}
