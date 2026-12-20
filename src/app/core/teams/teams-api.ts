import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AddTeamMemberRequest,
  CreateTeamResponse,
  SaveTeamRequest,
  TeamDto,
  TeamMemberDto,
} from './teams.model';
import { API_CREATE_TEAM, API_GET_TEAMS_OF_USER } from '../api-url';

@Injectable({ providedIn: 'root' })
export class TeamsApi {
  private readonly http = inject(HttpClient);

  createTeam(request: SaveTeamRequest): Observable<CreateTeamResponse> {
    return this.http.post<CreateTeamResponse>(`${API_CREATE_TEAM}`, request);
  }

  getMyTeams(): Observable<TeamDto[]> {
    return this.http.get<TeamDto[]>(`${API_CREATE_TEAM}/mine`);
  }

  getTeamsOfUsers(idUser: string): Observable<CreateTeamResponse> {
    return this.http.get<CreateTeamResponse>(`${API_GET_TEAMS_OF_USER}/${idUser}`);
  }

  getMembers(): Observable<TeamMemberDto[]> {
    return this.http.get<TeamMemberDto[]>(`${API_CREATE_TEAM}/me/members`);
  }

  addMember(request: AddTeamMemberRequest): Observable<TeamMemberDto> {
    return this.http.post<TeamMemberDto>(`${API_CREATE_TEAM}/me/members`, request);
  }

  removeMember(userId: number): Observable<void> {
    return this.http.delete<void>(`${API_CREATE_TEAM}/me/members/${userId}`);
  }
}
