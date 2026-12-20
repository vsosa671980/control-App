import { computed, Injectable, signal } from '@angular/core';
import { AuthSession, LoginResponse, TeamRole } from './auth.model';

@Injectable({ providedIn: 'root' })
export class AuthStore {
  private readonly STORAGE_KEY = 'appcontrol.auth';
  private readonly session = signal<AuthSession | null>(this.readFromStorage());

  readonly sessionSnapshot = this.session.asReadonly();

  readonly isAuthenticated = computed(() => this.session() !== null && !this.isExpired());
  readonly token = computed(() => this.session()?.token ?? null);
  readonly teamId = computed(() => this.session()?.teamId ?? null);

  hasValidSession(): boolean {
    return this.session() !== null && !this.isExpired();
  }

  /** Rol del usuario en su equipo (owner, coach, delegate), o null si no tiene equipo. */
  readonly teamRole = computed<TeamRole | null>(() => this.session()?.teamRole ?? null);

  /** Roles de aplicación (p. ej. "admin"), independientes del equipo. */
  readonly appRoles = computed(() => this.session()?.appRoles ?? []);

  /** true si el rol en el equipo es owner o coach: puede crear/editar jugadores, partidos, etc. */
  readonly canManageTeam = computed(() => {
    const role = this.teamRole();
    return role === 'owner' || role === 'coach';
  });

  /** true si es el owner del equipo: gestionar miembros, renombrar el equipo... */
  readonly isOwner = computed(() => this.teamRole() === 'owner');

  save(response: LoginResponse): void {
    const session: AuthSession = {
      token: response.token,
      expiresAt: response.expiresAt,
      teamId: response.teamId,
      teamRole: response.teamRole,
      appRoles: response.appRoles,
    };
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(session));
    this.session.set(session);
  }

  /** Igual que save(), pero tras crear un equipo (team_id ya no puede ser null). */
  saveWithTeam(token: string, expiresAt: string, teamId: number, teamRole: TeamRole, appRoles: string[]): void {
    this.save({ token, expiresAt, teamId, teamRole, appRoles });
  }

  clear(): void {
    localStorage.removeItem(this.STORAGE_KEY);
    this.session.set(null);
  }

  hasAppRole(role: string): boolean {
    return this.appRoles().includes(role);
  }

  private isExpired(): boolean {
    const session = this.session();
    return session === null || new Date(session.expiresAt) <= new Date();
  }

  private readFromStorage(): AuthSession | null {
    const raw = localStorage.getItem(this.STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  }
}
