import { TeamRole } from '../auth/auth.model';

export interface SaveTeamRequest {
  name: string;
  crestUrl: string | null;
}

export interface TeamDto {
  id: number;
  name: string;
  crestUrl: string | null;
  createdAt: string;
}

/** Respuesta de POST /api/teams: incluye un JWT nuevo ya con team_id. */
export interface CreateTeamResponse {
  team: TeamDto;
  token: string;
  expiresAt: string;
  teamRole: TeamRole;
  appRoles: string[];
}

export interface TeamMemberDto {
  userId: number;
  email: string;
  role: TeamRole;
}

export interface AddTeamMemberRequest {
  email: string;
  role: TeamRole;
}
