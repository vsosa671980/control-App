import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthStore } from '../../../core/auth/auth-store';
import { Player } from '../domains/models/player';
import {
  CreatePlayerInput,
  PlayerRepository,
  UpdatePlayerInput,
} from '../domains/player-repository';
import { CreatePlayerRequest, PlayerDto, UpdatePlayerRequest } from './player-dto';

const BASE_URL = `${environment.apiBaseUrl}/players`;

function toPlayer(dto: PlayerDto, team: number): Player {
  return {
    id: String(dto.id),
    name: dto.name,
    surname: dto.surname,
    position: { id: dto.positionId, name: dto.positionName },
    team,
    dorsal: dto.dorsal,
    photo: dto.photoUrl,
    state: dto.state,
  };
}

function toCreateRequest(input: CreatePlayerInput): CreatePlayerRequest {
  return {
    name: input.name,
    surname: input.surname,
    positionId: input.positionId,
    dorsal: input.dorsal,
    photoUrl: null,
  };
}

function toUpdateRequest(input: UpdatePlayerInput): UpdatePlayerRequest {
  return {
    name: input.name,
    surname: input.surname,
    positionId: input.positionId,
    dorsal: input.dorsal,
    photoUrl: input.photoUrl,
    state: input.state,
  };
}

/** Implementación real de `PlayerRepository`, contra `/api/players`. El equipo lo infiere el JWT. */
@Injectable({ providedIn: 'root' })
export class HttpPlayerRepository implements PlayerRepository {
  private readonly http = inject(HttpClient);
  private readonly authStore = inject(AuthStore);

  getAll(state?: 'active' | 'inactive'): Observable<Player[]> {
    const team = this.currentTeam();
    const params = state ? { state } : undefined;
    return this.http
      .get<PlayerDto[]>(BASE_URL, { params })
      .pipe(map((players) => players.map((dto) => toPlayer(dto, team))));
  }

  get(id: string): Observable<Player> {
    const team = this.currentTeam();
    return this.http.get<PlayerDto>(`${BASE_URL}/${id}`).pipe(map((dto) => toPlayer(dto, team)));
  }

  create(input: CreatePlayerInput): Observable<Player> {
    const team = this.currentTeam();
    return this.http
      .post<PlayerDto>(BASE_URL, toCreateRequest(input))
      .pipe(map((dto) => toPlayer(dto, team)));
  }

  update(id: string, input: UpdatePlayerInput): Observable<Player> {
    const team = this.currentTeam();
    return this.http
      .put<PlayerDto>(`${BASE_URL}/${id}`, toUpdateRequest(input))
      .pipe(map((dto) => toPlayer(dto, team)));
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${BASE_URL}/${id}`);
  }

  private currentTeam(): number {
    return this.authStore.teamId() ?? 0;
  }
}
