import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthApi } from '../../../../../core/auth/auth-api';
import { AuthStore } from '../../../../../core/auth/auth-store';
import { AuthSession } from '../../../../../core/auth/auth.model';
import { TeamsApi } from '../../../../../core/teams/teams-api';
import { TeamDto } from '../../../../../core/teams/teams.model';

@Component({
  selector: 'app-team-select-page',
  imports: [RouterLink],
  templateUrl: './team-select-page.html',
  styleUrl: './team-select-page.css',
})
export class TeamSelectPage {
  private readonly auth = inject(AuthStore);
  private readonly authApi = inject(AuthApi);
  private readonly teamsApi = inject(TeamsApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly initialSession = this.auth.sessionSnapshot();
  private observedSession = this.initialSession;
  private errorSession: AuthSession | null = null;
  private fallbackBlocked = false;
  private request = new Subscription();
  private generation = 0;

  protected readonly teamId = this.auth.teamId;
  protected readonly online = signal(navigator.onLine);
  protected readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly teams = signal<TeamDto[]>([]);
  protected readonly selecting = signal<number | null>(null);
  protected readonly errorKind = signal<'offline' | 'transient' | 'denied' | 'invalid' | 'session'>(
    'session',
  );

  constructor() {
    const updateConnection = () => this.online.set(navigator.onLine);
    window.addEventListener('online', updateConnection);
    window.addEventListener('offline', updateConnection);
    this.destroyRef.onDestroy(() => {
      this.generation++;
      this.request.unsubscribe();
      window.removeEventListener('online', updateConnection);
      window.removeEventListener('offline', updateConnection);
    });

    effect(() => {
      const session = this.auth.sessionSnapshot();
      if (session !== this.observedSession) {
        this.observedSession = session;
        this.fallbackBlocked = false;
      }
      this.online();
      this.loadTeams();
    });
  }

  protected loadTeams(): void {
    const generation = ++this.generation;
    this.request.unsubscribe();
    this.selecting.set(null);
    this.teams.set([]);
    if (!this.auth.hasValidSession()) {
      this.showError('session');
      return;
    }
    if (!this.online()) {
      this.showError('offline');
      return;
    }

    const session = this.auth.sessionSnapshot();
    this.state.set('loading');
    this.request = this.teamsApi
      .getMyTeams()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (teams) => {
          if (!this.isCurrent(generation, session)) return;
          this.teams.set(teams);
          this.state.set('ready');
        },
        error: (error: unknown) => {
          if (this.isCurrent(generation, session)) this.handleError(error);
        },
      });
  }

  protected selectTeam(team: TeamDto): void {
    if (this.state() !== 'ready' || this.selecting() !== null || !this.online()) return;
    if (!this.auth.hasValidSession() || !this.teams().some((item) => item.id === team.id)) return;

    const generation = ++this.generation;
    const session = this.auth.sessionSnapshot();
    this.selecting.set(team.id);
    this.request.unsubscribe();
    this.request = this.authApi
      .selectTeam(team.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          if (!this.isCurrent(generation, session)) return;
          if (response.teamId !== team.id) {
            this.selecting.set(null);
            this.fallbackBlocked = true;
            this.showError('invalid');
            return;
          }
          const destination = this.destination(session, team.id);
          this.auth.save(response);
          void this.router.navigateByUrl(destination);
        },
        error: (error: unknown) => {
          if (!this.isCurrent(generation, session)) return;
          this.selecting.set(null);
          this.teams.set([]);
          this.handleError(error);
        },
      });
  }

  protected continueCurrentTeam(): void {
    if (this.state() === 'error' && this.canContinue()) {
      void this.router.navigateByUrl(
        this.destination(this.auth.sessionSnapshot(), this.auth.teamId()),
      );
    }
  }

  protected canContinue(): boolean {
    return (
      !this.fallbackBlocked &&
      (this.errorKind() === 'offline' || this.errorKind() === 'transient') &&
      this.auth.sessionSnapshot() === this.errorSession &&
      this.auth.hasValidSession() &&
      this.auth.teamId() !== null
    );
  }

  private handleError(error: unknown): void {
    const transient =
      error instanceof HttpErrorResponse &&
      (error.status === 0 || (error.status >= 500 && error.status <= 599));
    if (!transient) this.fallbackBlocked = true;
    this.showError(transient ? 'transient' : 'denied');
  }

  private showError(kind: 'offline' | 'transient' | 'denied' | 'invalid' | 'session'): void {
    this.errorSession = this.auth.sessionSnapshot();
    this.errorKind.set(kind);
    this.state.set('error');
  }

  private destination(session: AuthSession | null, teamId: number | null): string {
    const url = this.route.snapshot.queryParamMap.get('returnUrl');
    if (session !== this.initialSession || teamId === null || session?.teamId !== teamId || !url) {
      return '/partidos';
    }

    try {
      const rawPath = url.split(/[?#]/, 1)[0];
      const path = decodeURIComponent(rawPath);
      if (
        !path.startsWith('/') ||
        path.startsWith('//') ||
        /[\\\u0000-\u0020\u007f()]/.test(path) ||
        path.split('/').some((segment) => segment === '.' || segment === '..') ||
        /[\u0000-\u001f\u007f\\]/.test(url)
      )
        return '/partidos';
      const tree = this.router.parseUrl(url);
      const primary = tree.root.children['primary'];
      const target = primary?.segments.map((segment) => segment.path).join('/') ?? '';
      if (
        !/^(?:home|partidos(?:\/nuevo|\/[^/]+\/(?:alineacion|convocatoria|registro|informe))?|entrenamientos(?:\/nuevo)?|jugadores|configuracion(?:\/equipo|\/jugadores\/nuevo|\/plantillas(?:\/[^/]+)?)?)$/.test(
          target,
        ) ||
        Object.keys(tree.root.children).length !== 1 ||
        (primary?.children && Object.keys(primary.children).length > 0)
      ) {
        return '/partidos';
      }
      return url;
    } catch {
      return '/partidos';
    }
  }

  private isCurrent(generation: number, session: AuthSession | null): boolean {
    return (
      generation === this.generation &&
      this.online() &&
      this.auth.hasValidSession() &&
      this.auth.sessionSnapshot() === session
    );
  }
}
