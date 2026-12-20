import { computed, effect, Injectable, inject, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { Player } from '../domains/models/player';
import { CreatePlayerInput, PlayerRepository } from '../domains/player-repository';

@Injectable({ providedIn: 'root' })
export class PlayersStore {
  private readonly repository = inject(PlayerRepository);
  private readonly auth = inject(AuthStore);
  private readonly sessionKey = computed(() =>
    this.auth.isAuthenticated() && this.auth.teamId() !== null
      ? JSON.stringify([this.auth.token(), this.auth.teamId()])
      : null,
  );
  private readonly activeKey = signal<string | null>(null);
  private loadRequest = new Subscription();

  private readonly playerList = signal<Player[]>([]);
  private readonly loadState = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  private readonly errorMessage = signal<string | null>(null);

  readonly players = computed(() =>
    this.isCurrent() ? this.playerList().filter((player) => player.state !== 'inactive') : [],
  );
  readonly status = computed(() => (this.isCurrent() ? this.loadState() : 'idle'));
  readonly error = computed(() => (this.isCurrent() ? this.errorMessage() : null));

  constructor() {
    this.syncSession();
    effect(() => {
      this.sessionKey();
      untracked(() => this.syncSession());
    });
  }

  load(): void {
    if (this.activeKey() !== this.sessionKey()) {
      this.syncSession();
      return;
    }
    if (!this.isCurrent()) return;
    if (this.loadState() === 'loading') {
      return;
    }

    this.loadState.set('loading');
    this.errorMessage.set(null);
    const key = this.activeKey();
    this.loadRequest = this.repository.getAll().subscribe({
      next: (players) => {
        if (key !== this.sessionKey()) return;
        this.playerList.set(players);
        this.loadState.set('ready');
      },
      error: () => {
        if (key !== this.sessionKey()) return;
        this.loadState.set('error');
        this.errorMessage.set('No se pudieron cargar los jugadores.');
      },
    });
  }

  /** Da de alta un jugador. Resuelve cuando el backend confirma la creación. */
  add(name: string, surname: string, positionId: number, dorsal: number | null): Promise<Player> {
    if (!this.isCurrent()) return Promise.reject(new Error('No hay una sesión de equipo activa.'));
    const key = this.activeKey();
    const input: CreatePlayerInput = { name, surname, positionId, dorsal };
    return new Promise((resolve, reject) => {
      this.repository.create(input).subscribe({
        next: (player) => {
          if (key !== this.sessionKey()) {
            reject(new Error('La sesión ha cambiado.'));
            return;
          }
          this.playerList.update((players) => [...players, player]);
          resolve(player);
        },
        error: (error: unknown) => reject(error as Error),
      });
    });
  }

  /** Actualiza el dorsal manteniendo el resto de datos del jugador. */
  updateDorsal(playerId: string, dorsal: number | null): Promise<void> {
    const player = this.players().find((item) => item.id === playerId);
    if (!player) {
      return Promise.reject(new Error('No se encuentra el jugador en el equipo actual.'));
    }
    if (player.state === null) {
      return Promise.reject(new Error('No se conoce el estado del jugador.'));
    }

    const state = player.state;
    const key = this.activeKey();
    return new Promise((resolve, reject) => {
      this.repository
        .update(playerId, {
          name: player.name,
          surname: player.surname,
          positionId: player.position.id,
          dorsal,
          state,
          photoUrl: player.photo,
        })
        .subscribe({
          next: (updated) => {
            if (key !== this.sessionKey()) {
              reject(new Error('La sesión ha cambiado.'));
              return;
            }
            this.playerList.update((players) =>
              players.map((item) => (item.id === playerId ? updated : item)),
            );
            resolve();
          },
          error: (error: unknown) => reject(error as Error),
        });
    });
  }

  deactivate(playerId: string): Promise<void> {
    const player = this.players().find((item) => item.id === playerId);
    if (!player) return Promise.reject(new Error('No se encuentra el jugador.'));
    const key = this.activeKey();
    return new Promise((resolve, reject) => {
      this.repository.update(playerId, {
        name: player.name,
        surname: player.surname,
        positionId: player.position.id,
        dorsal: player.dorsal,
        state: 'inactive',
        photoUrl: player.photo,
      }).subscribe({
        next: (updated) => {
          if (key !== this.sessionKey()) {
            reject(new Error('La sesión ha cambiado.'));
            return;
          }
          this.playerList.update((players) =>
            players.map((item) => item.id === playerId ? updated : item),
          );
          resolve();
        },
        error: (error: unknown) => reject(error),
      });
    });
  }

  private isCurrent(): boolean {
    const key = this.sessionKey();
    return key !== null && key === this.activeKey();
  }

  private syncSession(): void {
    const key = this.sessionKey();
    if (key === this.activeKey()) return;
    this.loadRequest.unsubscribe();
    this.activeKey.set(key);
    this.playerList.set([]);
    this.loadState.set('idle');
    this.errorMessage.set(null);
    if (key !== null) this.load();
  }
}
