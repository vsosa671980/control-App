import { Injectable, inject, signal } from '@angular/core';
import { map } from 'rxjs';
import { Match } from '../domains/models/match';
import { MatchEvent } from '../domains/models/match-event';
import { MatchTimeRecord } from '../domains/models/match-time-record';
import { changePosition } from '../domains/change-position';
import { startMatch } from '../domains/start-match';
import { MatchSessionRepository } from '../data/match-session-repository';
import { Team } from '../../teams/domains/models/team';
import { PlayersStore } from '../../players/state/players-store';
import { MatchService } from '../services/match-service';

@Injectable({ providedIn: 'root' })
export class MatchesStore {
  private readonly matchService = inject(MatchService);
  private readonly playersStore = inject(PlayersStore);
  private readonly sessionRepository = inject(MatchSessionRepository);
  private readonly session = this.sessionRepository.load();
  private readonly eventList = signal<MatchEvent[]>(this.session.events);
  private readonly timeRecordList = signal<MatchTimeRecord[]>(this.session.timeRecords);
  private readonly matchList = signal<Match[]>([]);
  private readonly loadState = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  private nextId = 1;

  readonly matches = this.matchList.asReadonly();
  readonly status = this.loadState.asReadonly();
  readonly events = this.eventList.asReadonly();
  readonly timeRecords = this.timeRecordList.asReadonly();

  constructor() {
    this.load();
  }

  load(): void {
    if (this.loadState() === 'loading' || this.loadState() === 'ready') {
      return;
    }

    this.loadState.set('loading');
    this.matchService
      .getMatches()
      .pipe(
        map((matches) =>
          matches.map(({ teamId, ...match }) => ({
            ...match,
            state: this.session.matchStates[match.id] ?? match.state,
            team: this.getTestTeam(teamId),
          })),
        ),
      )
      .subscribe({
        next: (matches) => {
          this.nextId = matches.reduce((nextId, match) => Math.max(nextId, match.id + 1), 1);
          this.matchList.set(matches);
          this.loadState.set('ready');
        },
        error: (error: unknown) => {
          console.error('Error al cargar los partidos:', error);
          this.loadState.set('error');
        },
      });
  }

  getTestTeam(teamId: number): Team {
    if (teamId !== 1) {
      throw new Error(`Equipo de prueba desconocido: ${teamId}`);
    }

    return {
      id: teamId,
      name: 'Equipo de prueba',
      players: this.playersStore.players().filter((player) => player.team === teamId),
    };
  }

  add(date: string, address: string, duration: number, team: Team): void {
    if (this.loadState() !== 'ready') {
      throw new Error('Los partidos deben cargarse antes de guardar uno nuevo.');
    }

    const match: Match = {
      id: this.nextId++,
      date,
      address,
      duration,
      state: 'scheduled',
      team: team,
    };
    this.matchList.update((matches) => [...matches, match]);
  }

  /** Primer identificador libre para eventos y registros de tiempo. */
  private nextRecordId(): number {
    return (
      Math.max(0, ...this.eventList().map((e) => e.id), ...this.timeRecordList().map((r) => r.id)) +
      1
    );
  }

  private persist(): void {
    this.sessionRepository.save({
      matchStates: this.session.matchStates,
      events: this.eventList(),
      timeRecords: this.timeRecordList(),
    });
  }

  private findMatch(matchId: number): Match {
    const match = this.matchList().find((item) => item.id === matchId);
    if (!match) {
      throw new Error(`Partido desconocido: ${matchId}`);
    }
    return match;
  }

  /** Inicia un partido programado y guarda el registro en el dispositivo. */
  start(matchId: number, now: Date = new Date()): void {
    const match = this.findMatch(matchId);
    const started = startMatch(match, now, this.nextRecordId());
    this.matchList.update((matches) =>
      matches.map((item) => (item.id === matchId ? started.match : item)),
    );
    this.eventList.update((events) => [...events, started.event]);
    this.timeRecordList.update((records) => [...records, ...started.records]);
    this.session.matchStates[matchId] = started.match.state;
    this.persist();
  }

  /**
   * Cambia la posición de un jugador solo durante este partido. Pasar a suplente detiene su
   * tiempo y pasar a una posición de campo lo reanuda, conservando lo acumulado.
   */
  changePlayerPosition(
    matchId: number,
    playerId: string,
    toPositionId: number,
    now: Date = new Date(),
  ): void {
    const match = this.findMatch(matchId);
    const change = changePosition(
      match,
      this.eventList(),
      playerId,
      toPositionId,
      now,
      this.nextRecordId(),
    );
    this.eventList.update((events) => [...events, change.event]);
    this.timeRecordList.update((records) => [...records, ...change.records]);
    this.persist();
  }

  setPlayersWorking() {
    try {
    } catch (error) {
      console.error('Error al establecer los jugadores como trabajando:', error);
    }
  }
}
