/** A scope must come from an authenticated user and team, not from match IDs. */
export interface MatchStorageScope {
  api: string;
  userId: string;
  teamId: number;
}

/** Storage errors are deliberately propagated so callers cannot report an unsaved event as safe. */
export class ScopedMatchStorage<T> {
  private lastRead: string | null | undefined;
  constructor(
    private readonly storage: Storage,
    private readonly scope: MatchStorageScope,
  ) {
    if (!scope.api || !scope.userId || !Number.isSafeInteger(scope.teamId) || scope.teamId <= 0) {
      throw new Error('La sesión y el equipo son obligatorios para guardar partidos.');
    }
  }

  private get key(): string {
    return `appcontrol.match-session.v2:${encodeURIComponent(this.scope.api)}:${encodeURIComponent(this.scope.userId)}:${this.scope.teamId}`;
  }

  load(): T | null {
    const raw = this.storage.getItem(this.key);
    this.lastRead = raw;
    return raw === null ? null : (JSON.parse(raw) as T);
  }

  save(value: T): void {
    if (this.lastRead === undefined || this.storage.getItem(this.key) !== this.lastRead) {
      throw new Error('Los partidos han cambiado en otra pestaña. Recarga antes de continuar.');
    }
    const raw = JSON.stringify(value);
    this.storage.setItem(this.key, raw);
    this.lastRead = raw;
  }
}
