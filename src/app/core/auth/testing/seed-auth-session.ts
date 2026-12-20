import { AuthSession } from '../auth.model';

/**
 * Siembra en localStorage una sesión autenticada y con equipo, para que las
 * pruebas que navegan por rutas reales (provideRouter(routes)) no choquen
 * con authGuard/teamGuard. Llamar antes de crear el TestBed/harness.
 */
export function seedAuthenticatedSession(teamId: number | null = 1): void {
  const session: AuthSession = {
    token: 'test-token',
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    teamId,
    teamRole: teamId === null ? null : 'owner',
    appRoles: ['user'],
  };
  localStorage.setItem('appcontrol.auth', JSON.stringify(session));
}

export function clearAuthenticatedSession(): void {
  localStorage.removeItem('appcontrol.auth');
}
