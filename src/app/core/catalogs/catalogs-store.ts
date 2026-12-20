import { computed, effect, Injectable, inject, signal, untracked } from '@angular/core';
import { Subscription } from 'rxjs';
import { Card } from '../../features/matches/domains/models/card';
import { Position } from '../../features/players/domains/models/position';
import { AuthStore } from '../auth/auth-store';
import { CatalogRepository } from './catalog-repository';

type LoadState = 'idle' | 'loading' | 'ready' | 'error';

@Injectable({ providedIn: 'root' })
export class CatalogsStore {
  private readonly repository = inject(CatalogRepository, { optional: true });
  private readonly authStore = inject(AuthStore);
  private readonly sessionKey = computed(() =>
    this.authStore.isAuthenticated()
      ? JSON.stringify([this.authStore.token(), this.authStore.teamId()])
      : null,
  );
  private readonly activeKey = signal<string | null>(null);
  private requests = new Subscription();
  private readonly positionList = signal<readonly Position[]>([]);
  private readonly cardList = signal<readonly Card[]>([]);
  private readonly positionState = signal<LoadState>('idle');
  private readonly cardState = signal<LoadState>('idle');

  readonly positions = computed(() => (this.isCurrent() ? this.positionList() : []));
  readonly cards = computed(() => (this.isCurrent() ? this.cardList() : []));
  readonly positionsStatus = computed<LoadState>(() =>
    this.isCurrent() ? this.positionState() : 'idle',
  );
  readonly cardsStatus = computed<LoadState>(() => (this.isCurrent() ? this.cardState() : 'idle'));
  readonly status = computed<LoadState>(() => {
    const states = [this.positionsStatus(), this.cardsStatus()];
    if (states.includes('loading')) return 'loading';
    if (states.includes('error')) return 'error';
    return states.every((state) => state === 'ready') ? 'ready' : 'idle';
  });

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
    if (!this.repository) {
      this.positionState.set('error');
      this.cardState.set('error');
      return;
    }

    const key = this.activeKey();
    if (this.positionState() !== 'loading') {
      this.positionState.set('loading');
      this.requests.add(
        this.repository.getPositions().subscribe({
          next: (positions) => {
            if (key !== this.sessionKey()) return;
            if (
              !Array.isArray(positions) ||
              positions.some(
                (p) =>
                  !p ||
                  !Number.isInteger(p.id) ||
                  typeof p.name !== 'string' ||
                  typeof p.playsOnField !== 'boolean' ||
                  typeof p.changeable !== 'boolean',
              ) ||
              new Set(positions.map((p) => p.id)).size !== positions.length
            ) {
              this.positionState.set('error');
              return;
            }
            this.positionList.set(positions);
            this.positionState.set('ready');
          },
          error: () => {
            if (key === this.sessionKey()) this.positionState.set('error');
          },
        }),
      );
    }
    if (this.cardState() !== 'loading') {
      this.cardState.set('loading');
      this.requests.add(
        this.repository.getCards().subscribe({
          next: (cards) => {
            if (key !== this.sessionKey()) return;
            if (
              !Array.isArray(cards) ||
              cards.some(
                (c) => !c || !Number.isInteger(c.id) || typeof c.description !== 'string',
              ) ||
              new Set(cards.map((c) => c.id)).size !== cards.length
            ) {
              this.cardState.set('error');
              return;
            }
            this.cardList.set(cards);
            this.cardState.set('ready');
          },
          error: () => {
            if (key === this.sessionKey()) this.cardState.set('error');
          },
        }),
      );
    }
  }

  private isCurrent(): boolean {
    const key = this.sessionKey();
    return key !== null && this.activeKey() === key;
  }

  private syncSession(): void {
    const key = this.sessionKey();
    if (key === this.activeKey()) return;
    this.requests.unsubscribe();
    this.requests = new Subscription();
    this.activeKey.set(key);
    this.positionList.set([]);
    this.cardList.set([]);
    this.positionState.set('idle');
    this.cardState.set('idle');
    if (key !== null) this.load();
  }
}
