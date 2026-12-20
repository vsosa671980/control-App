export interface LoginRequest {
  email: string;
  password: string;
}

/** owner: dueño del equipo. coach: entrenador. delegate: delegado. */
export type TeamRole = 'owner' | 'coach' | 'delegate';

export interface LoginResponse {
  token: string;
  expiresAt: string; // ISO 8601, viene del backend
  teamId: number | null;
  teamRole: TeamRole | null;
  appRoles: string[];
}

export interface AuthSession {
  token: string;
  expiresAt: string;
  teamId: number | null;
  teamRole: TeamRole | null;
  appRoles: string[];
}
