import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../../environments/environment';
import {
  CreateMatchEvent,
  EventSyncResponse,
  MatchDto,
  MatchEventDto,
  MatchRepository,
  SquadPlayerDto,
} from '../domains/match-repository';

const BASE_URL = `${environment.apiBaseUrl}/matches`;

@Injectable({ providedIn: 'root' })
export class HttpMatchRepository extends MatchRepository {
  private readonly http = inject(HttpClient);

  getAll() {
    return this.http.get<MatchDto[]>(BASE_URL);
  }

  create(input: {
    matchDate: string;
    address: string;
    durationMin: number;
    templateId?: number | null;
  }) {
    return this.http.post<MatchDto>(BASE_URL, input);
  }

  getSquad(matchId: number) {
    return this.http.get<SquadPlayerDto[]>(`${BASE_URL}/${matchId}/squad`);
  }

  replaceSquad(
    matchId: number,
    players: { playerId: number; isStarter: boolean; positionId?: number }[],
  ) {
    return this.http.put<SquadPlayerDto[]>(`${BASE_URL}/${matchId}/squad`, { players });
  }

  getEvents(matchId: number) {
    return this.http.get<MatchEventDto[]>(`${BASE_URL}/${matchId}/events`, {
      params: { active: false },
    });
  }

  addEvents(matchId: number, events: CreateMatchEvent[]) {
    return this.http.post<EventSyncResponse>(`${BASE_URL}/${matchId}/events`, { events });
  }
}
