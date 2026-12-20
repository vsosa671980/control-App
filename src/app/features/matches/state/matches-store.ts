import { DestroyRef, Injectable, computed, effect, inject, signal } from '@angular/core';
import { firstValueFrom, forkJoin, of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthStore } from '../../../core/auth/auth-store';
import { PlayerRepository } from '../../players/domains/player-repository';
import { Player } from '../../players/domains/models/player';
import { POSITIONS } from '../../players/domains/models/position';
import { HttpMatchRepository } from '../data/http-match-repository';
import { ScopedMatchStorage } from '../data/scoped-match-storage';
import { acknowledgeEventBatch, prepareEventBatch, StoredMatchEvent } from '../data/event-sync';
import { MatchDto, MatchEventDto, SquadPlayerDto } from '../domains/match-repository';
import { Match } from '../domains/models/match';
import { MatchEvent } from '../domains/models/match-event';
import { changePosition } from '../domains/rules/change-position';
import { endMatch } from '../domains/rules/end-match';
import { pauseMatch, resumeMatch } from '../domains/rules/pause-resume';
import { recordCard, recordGoal, recordOpponentGoal } from '../domains/rules/record-events';
import { startMatch } from '../domains/rules/start-match';
import { voidEvent } from '../domains/rules/void-event';

interface Snapshot {
  version: 1;
  matches: Match[];
  events: StoredMatchEvent[];
  players: Player[];
}

const emptySnapshot = (): Snapshot => ({ version: 1, matches: [], events: [], players: [] });

function identity(token: string | null, teamId: number | null): string | null {
  if (!token || !teamId) return null;
  try {
    const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(encoded)) as { sub?: unknown; team_id?: unknown };
    return typeof claims.sub === 'string' && /^\d+$/.test(claims.sub) &&
      Number(claims.team_id) === teamId ? claims.sub : null;
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class MatchesStore {
  private readonly api = inject(HttpMatchRepository);
  private readonly playerRepository = inject(PlayerRepository);
  private readonly auth = inject(AuthStore);
  private readonly destroyRef = inject(DestroyRef);
  private storage: ScopedMatchStorage<Snapshot> | null = null;
  private readonly scope = signal('');
  private activeToken: string | null = null;
  private generation = 0;
  private syncing = false;
  private loading = false;
  private snapshot = emptySnapshot();
  private readonly matchList = signal<Match[]>([]);
  private readonly eventList = signal<StoredMatchEvent[]>([]);
  private readonly playerList = signal<Player[]>([]);
  private readonly loadState = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  private readonly errorMessage = signal('');
  private readonly syncError = signal('');
  private readonly legacyWarning = signal('');
  private readonly syncState = signal<'idle' | 'syncing' | 'pending' | 'error'>('idle');
  readonly matches = computed(() => this.scopeIsCurrent() ? this.matchList() : []);
  readonly events = computed(() => this.scopeIsCurrent() ? this.eventList() : []);
  readonly players = computed(() => this.scopeIsCurrent() ? this.playerList() : []);
  readonly status = computed(() => this.scopeIsCurrent() ? this.loadState() : 'idle');
  readonly error = computed(() => this.scopeIsCurrent()
    ? [this.errorMessage(), this.syncError(), this.legacyWarning()].filter(Boolean).join(' ') : '');
  readonly syncStatus = computed(() => this.scopeIsCurrent() ? this.syncState() : 'idle');

  constructor() {
    effect(() => {
      const token = this.auth.token();
      const team = this.auth.teamId();
      const user = identity(token, team);
      const scope = user && team ? `${user}:${team}` : '';
      if (scope === this.scope() && this.storage) {
        if (token === this.activeToken) return;
        this.generation++;
        this.activeToken = token;
        this.loading = false;
        this.syncing = false;
        this.syncError.set('');
        this.updateSyncStatus();
        this.load();
        return;
      }
      this.generation++;
      this.scope.set(scope);
      this.activeToken = token;
      this.storage = null;
      this.loading = false;
      this.syncing = false;
      this.publish(emptySnapshot());
      this.errorMessage.set('');
      this.syncError.set('');
      this.legacyWarning.set('');
      this.syncState.set('idle');
      if (!user || !team) {
        this.loadState.set('error');
        this.errorMessage.set('Inicia sesión con un equipo para acceder a los partidos.');
        return;
      }
      try {
        const storage = new ScopedMatchStorage<Snapshot>(localStorage, {
          api: environment.apiBaseUrl, userId: user, teamId: team,
        });
        const saved = storage.load();
        if (localStorage.getItem('appcontrol.match-session') !== null) {
          this.legacyWarning.set('Hay un registro local anterior sin asignar a un equipo. No se ha modificado ni importado.');
        }
        if (saved && (saved.version !== 1 || !Array.isArray(saved.matches) ||
          !Array.isArray(saved.events) || !Array.isArray(saved.players))) {
          throw new Error('Los datos locales de partidos no tienen un formato válido.');
        }
        this.storage = storage;
        this.publish(saved ?? emptySnapshot());
        this.loadState.set(saved ? 'ready' : 'idle');
        this.updateSyncStatus();
        this.load();
      } catch {
        this.loadState.set('error');
        this.errorMessage.set('No se pueden leer los partidos locales. No se han modificado los datos.');
      }
    });
    const online = () => { this.load(); this.sync(); };
    window.addEventListener('online', online);
    this.destroyRef.onDestroy(() => window.removeEventListener('online', online));
  }

  private publish(snapshot: Snapshot): void {
    this.snapshot = snapshot;
    this.matchList.set(snapshot.matches);
    this.eventList.set(snapshot.events);
    this.playerList.set(snapshot.players);
  }

  private commit(snapshot: Snapshot): void {
    if (!this.storage || !this.hasScope()) {
      throw new Error('La sesión ha cambiado. No se ha guardado la operación.');
    }
    this.storage.save(snapshot);
    this.publish(snapshot);
  }

  private updateSyncStatus(): void {
    this.syncState.set(this.snapshot.events.some((event) => !event.synced) ? 'pending' : 'idle');
  }

  load(): void {
    if (!this.storage || this.loading || this.syncing || !this.hasScope() ||
      this.auth.token() !== this.activeToken) return;
    void this.loadRemote();
  }

  private async loadRemote(): Promise<void> {
    const generation = this.generation;
    const token = this.activeToken;
    this.loading = true;
    if (!this.snapshot.matches.length) this.loadState.set('loading');
    try {
      const [dtos, players] = await firstValueFrom(forkJoin([
        this.api.getAll(), this.playerRepository.getAll(),
      ]));
      if (!this.isCurrentRequest(generation, token)) return;
      const details = await firstValueFrom(dtos.length ? forkJoin(dtos.map((dto) => forkJoin({
        squad: this.api.getSquad(dto.id), events: this.api.getEvents(dto.id),
      }))) : of([]));
      if (!this.isCurrentRequest(generation, token)) return;
      const current = this.snapshot;
      const events = [...current.events];
      const matches = dtos.map((dto, index) => {
        this.mergeServerEvents(events, dto.id, details[index].events);
        const old = current.matches.find((match) => match.id === dto.id);
        const pending = events.some((event) => event.matchId === dto.id && !event.synced);
        return this.toMatch(dto, details[index].squad, players, pending ? old?.state : undefined);
      });
      // Do not discard local matches or events when the server omits them.
      for (const match of current.matches) {
        if (!matches.some((item) => item.id === match.id)) matches.push(match);
      }
      this.commit({ version: 1, matches, events, players });
      this.loadState.set('ready');
      this.errorMessage.set('');
      this.updateSyncStatus();
    } catch (error) {
      if (!this.isCurrentRequest(generation, token)) return;
      this.loadState.set(this.snapshot.matches.length ? 'ready' : 'error');
      this.errorMessage.set(this.snapshot.matches.length
        ? 'No se pudieron actualizar los partidos. Se muestran los datos locales.'
        : 'No se pudieron cargar los partidos. Comprueba la conexión e inténtalo de nuevo.');
      console.error('Error al cargar partidos', error);
    } finally {
      if (this.isCurrentRequest(generation, token)) {
        this.loading = false;
        this.sync();
      }
    }
  }

  private toMatch(dto: MatchDto, squad: SquadPlayerDto[], players: Player[], state?: Match['state']): Match {
    const teamId = this.auth.teamId()!;
    const members = squad.map((entry) => {
      const existing = players.find((player) => player.id === String(entry.playerId));
      const position = POSITIONS.find((item) => item.id === (entry.isStarter ? entry.positionId :
        (entry.positionId <= 4 ? 7 : entry.positionId))) ?? { id: entry.positionId, name: 'Posición' };
      return { id: String(entry.playerId), name: entry.name, surname: entry.surname, dorsal: entry.dorsal,
        photo: existing?.photo ?? null, state: existing?.state ?? 'active', team: teamId, position } as Player;
    });
    return { id: dto.id, date: dto.matchDate, address: dto.address, duration: dto.durationMin,
      state: state ?? dto.state, team: { id: teamId, name: 'Mi equipo', players: members } };
  }

  private mergeServerEvents(events: StoredMatchEvent[], matchId: number, remote: MatchEventDto[]): void {
    const ids = new Map<number, number>();
    let next = Math.max(0, ...events.map((event) => event.id)) + 1;
    for (const item of remote) {
      const local = events.find((event) => event.clientUuid === item.clientUuid);
      if (local && local.matchId !== matchId) throw new Error('UUID duplicado entre partidos.');
      ids.set(item.id, local?.id ?? next++);
    }
    for (const item of remote) {
      const local = events.find((event) => event.clientUuid === item.clientUuid);
      if (local) {
        if (local.serverId && local.serverId !== item.id) throw new Error('ID de servidor incoherente.');
        // A server read also confirms an earlier POST whose response was lost.
        const index = events.indexOf(local);
        events[index] = { ...local, synced: true, serverId: item.id };
        continue;
      }
      const base = { id: ids.get(item.id)!, matchId, timestamp: item.eventTime,
        clientUuid: item.clientUuid, synced: true, serverId: item.id };
      let event: StoredMatchEvent;
      switch (item.type) {
        case 'start': case 'half_time': case 'resume': case 'end': case 'opponent_goal':
          event = { ...base, type: item.type }; break;
        case 'goal':
          if (item.playerId === null) throw new Error('Gol sin jugador.');
          event = { ...base, type: 'goal', playerId: String(item.playerId) }; break;
        case 'card':
          if (item.playerId === null || item.cardId === null) throw new Error('Tarjeta inválida.');
          event = { ...base, type: 'card', playerId: String(item.playerId), cardId: item.cardId }; break;
        case 'position_change':
          if (item.playerId === null || item.fromPositionId === null || item.toPositionId === null) throw new Error('Cambio inválido.');
          event = { ...base, type: 'position_change', playerId: String(item.playerId),
            fromPositionId: item.fromPositionId, toPositionId: item.toPositionId }; break;
        case 'void': {
          const target = item.targetEventId === null ? undefined : ids.get(item.targetEventId);
          if (target === undefined) throw new Error('Anulación sin evento de origen.');
          event = { ...base, type: 'void', targetEventId: target }; break;
        }
        default: throw new Error(`Tipo de evento desconocido: ${item.type}`);
      }
      events.push(event);
    }
  }

  async add(date: string, address: string, duration: number, templateId: number | null = null): Promise<void> {
    const generation = this.generation;
    const token = this.activeToken;
    if (!this.storage || !this.isCurrentRequest(generation, token)) throw new Error('No hay sesión activa.');
    const dto = await firstValueFrom(this.api.create({ matchDate: new Date(date).toISOString(), address, durationMin: duration,
      ...(templateId === null ? {} : { templateId }) }));
    if (!this.isCurrentRequest(generation, token)) throw new Error('La sesión ha cambiado.');
    const match = this.toMatch(dto, [], this.snapshot.players);
    this.commit({ ...this.snapshot, matches: [...this.snapshot.matches, match] });
  }

  async saveSquad(matchId: number, players: { playerId: number; isStarter: boolean; positionId?: number }[]): Promise<void> {
    const generation = this.generation;
    const token = this.activeToken;
    if (!this.storage || !this.isCurrentRequest(generation, token)) throw new Error('No hay sesión activa.');
    this.findMatch(matchId);
    const squad = await firstValueFrom(this.api.replaceSquad(matchId, players));
    if (!this.isCurrentRequest(generation, token)) throw new Error('La sesión ha cambiado.');
    const match = this.findMatch(matchId);
    const dto: MatchDto = { id: match.id, matchDate: match.date, address: match.address,
      durationMin: match.duration, state: match.state, templateId: null, score: { own: 0, opponent: 0 } };
    const updated = this.toMatch(dto, squad, this.snapshot.players);
    this.commit({ ...this.snapshot, matches: this.snapshot.matches.map((item) => item.id === matchId ? updated : item) });
  }

  private findMatch(id: number): Match {
    const match = this.snapshot.matches.find((item) => item.id === id);
    if (!match) throw new Error(`Partido desconocido: ${id}`);
    return match;
  }
  private nextId(): number { return Math.max(0, ...this.snapshot.events.map((event) => event.id)) + 1; }
  private append(event: MatchEvent, match?: Match): void {
    const stored = { ...event, clientUuid: crypto.randomUUID(), synced: false } as StoredMatchEvent;
    this.commit({ ...this.snapshot, events: [...this.snapshot.events, stored],
      matches: match ? this.snapshot.matches.map((item) => item.id === match.id ? match : item) : this.snapshot.matches });
    this.updateSyncStatus();
    this.sync();
  }
  start(id: number, now = new Date()): void { const result = startMatch(this.findMatch(id), now, this.nextId()); this.append(result.event, result.match); }
  end(id: number, now = new Date()): void { const result = endMatch(this.findMatch(id), now, this.nextId()); this.append(result.event, result.match); }
  pause(id: number, now = new Date()): void { const result = pauseMatch(this.findMatch(id), now, this.nextId()); this.append(result.event, result.match); }
  resume(id: number, now = new Date()): void { const result = resumeMatch(this.findMatch(id), now, this.nextId()); this.append(result.event, result.match); }
  changePlayerPosition(id: number, player: string, position: number, now = new Date()): void { this.append(changePosition(this.findMatch(id), this.snapshot.events, player, position, now, this.nextId())); }
  recordGoal(id: number, player: string, now = new Date()): void { this.append(recordGoal(this.findMatch(id), this.snapshot.events, player, now, this.nextId())); }
  recordOpponentGoal(id: number, now = new Date()): void { this.append(recordOpponentGoal(this.findMatch(id), now, this.nextId())); }
  recordCard(id: number, player: string, card: number, now = new Date()): void { this.append(recordCard(this.findMatch(id), this.snapshot.events, player, card, now, this.nextId())); }
  voidEvent(id: number, eventId: number, now = new Date()): void { this.append(voidEvent(this.findMatch(id), this.snapshot.events, eventId, now, this.nextId())); }

  sync(): void {
    if (!this.storage || !this.hasScope() || this.auth.token() !== this.activeToken || this.syncing || this.loading || !this.snapshot.events.some((event) => !event.synced)) return;
    void this.syncPending();
  }

  private async syncPending(): Promise<void> {
    const generation = this.generation;
    const token = this.activeToken;
    this.syncing = true;
    this.syncState.set('syncing');
    try {
      while (this.isCurrentRequest(generation, token)) {
        const pending = this.snapshot.events.find((event) => !event.synced);
        if (!pending) break;
        const batch = prepareEventBatch(this.snapshot.events, pending.matchId);
        const response = await firstValueFrom(this.api.addEvents(pending.matchId, batch));
        if (!this.isCurrentRequest(generation, token)) return;
        const events = acknowledgeEventBatch(this.snapshot.events, batch, response);
        const hasPending = events.some((event) => event.matchId === pending.matchId && !event.synced);
        const matches = hasPending ? this.snapshot.matches : this.snapshot.matches.map((match) =>
          match.id === pending.matchId ? { ...match, state: response.matchState } : match,
        );
        this.commit({ ...this.snapshot, events, matches });
      }
      if (this.isCurrentRequest(generation, token)) { this.syncError.set(''); this.updateSyncStatus(); }
    } catch (error) {
      if (!this.isCurrentRequest(generation, token)) return;
      this.syncState.set('error');
      this.syncError.set('Hay eventos pendientes de sincronizar. Se conservan en este dispositivo.');
      console.error('Error al sincronizar partidos', error);
    } finally {
      if (this.isCurrentRequest(generation, token)) this.syncing = false;
    }
  }

  private hasScope(): boolean {
    return !!this.scope() && this.scopeIsCurrent();
  }

  private scopeIsCurrent(): boolean {
    const team = this.auth.teamId();
    const user = identity(this.auth.token(), team);
    return this.scope() === (user && team ? `${user}:${team}` : '');
  }

  private isCurrentRequest(generation: number, token: string | null): boolean {
    return generation === this.generation && token === this.auth.token() && this.hasScope();
  }
}
