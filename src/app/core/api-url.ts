import { environment } from '../../environments/environment';

export const API_URL = `${environment.apiBaseUrl}/auth/login`;
export const API_CREATE_TEAM = `${environment.apiBaseUrl}/teams`;
export const API_GET_TEAMS_OF_USER = `${environment.apiBaseUrl}/teams/me/teams`;
