import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { POSITIONS } from '../../../../players/domains/models/position';
import { Player } from '../../../../players/domains/models/player';
import { CHANGEABLE_POSITION_IDS } from '../../../domains/constants';
import { isStarterPosition, validateLineup } from '../../../domains/rules/validate-lineup';
import { MatchesStore } from '../../../state/matches-store';

@Component({
  selector: 'app-match-lineup-page',
  imports: [DatePipe, RouterLink],
  templateUrl: './match-lineup-page.html',
  styleUrl: './match-lineup-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MatchLineupPage {
  private readonly router = inject(Router);
  private readonly matchesStore = inject(MatchesStore);
  private readonly matchId = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => Number(params.get('id')))),
    { initialValue: NaN },
  );

  protected readonly matchStatus = this.matchesStore.status;
  protected readonly storageError = this.matchesStore.error;
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly overrides = signal<Record<string, number>>({});
  protected readonly match = computed(() => {
    const match = this.matchesStore.matches().find((item) => item.id === this.matchId());
    return match?.state === 'scheduled' ? match : undefined;
  });
  protected readonly players = computed(() => this.match()?.team.players ?? []);
  protected readonly warnings = computed(() =>
    validateLineup(this.players().map((p) => ({ playerId: p.id, positionId: this.positionOf(p) }))),
  );

  protected optionsFor(player: Player) {
    const ids = CHANGEABLE_POSITION_IDS.includes(player.position.id)
      ? CHANGEABLE_POSITION_IDS
      : [...CHANGEABLE_POSITION_IDS, player.position.id];
    return POSITIONS.filter((position) => ids.includes(position.id));
  }

  protected positionOf(player: Player): number {
    return this.overrides()[player.id] ?? player.position.id;
  }

  protected setPosition(player: Player, value: string): void {
    this.overrides.update((current) => ({ ...current, [player.id]: Number(value) }));
  }

  protected async start(matchId: number): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      await this.matchesStore.saveSquad(
        matchId,
        this.players().map((player) => {
          const positionId = this.positionOf(player);
          return {
            playerId: Number(player.id),
            isStarter: isStarterPosition(positionId),
            positionId,
          };
        }),
      );
      this.matchesStore.start(matchId);
      void this.router.navigate(['/partidos', matchId, 'registro']);
    } catch (error) {
      this.error.set(
        error instanceof Error && error.message.includes('inicio')
          ? error.message
          : 'No se pudo guardar la alineación. Comprueba la conexión e inténtalo de nuevo.',
      );
    } finally {
      this.saving.set(false);
    }
  }

  protected retryLoad(): void {
    this.matchesStore.load();
  }
}
