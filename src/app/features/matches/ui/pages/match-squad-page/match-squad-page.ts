import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { groupByPosition } from '../../../../players/domains/group-by-position';
import { POSITIONS } from '../../../../players/domains/models/position';
import { playsOnField } from '../../../../players/domains/plays-on-field';
import { Player } from '../../../../players/domains/models/player';
import { MatchesStore } from '../../../state/matches-store';

const POSITION_ORDER = [1, 2, 3, 4, 7, 5, 6]
  .map((id) => POSITIONS.find((position) => position.id === id))
  .filter((position) => position !== undefined);

const BENCH_POSITION_ID = 7;

@Component({
  selector: 'app-match-squad-page',
  imports: [DatePipe, RouterLink],
  templateUrl: './match-squad-page.html',
  styleUrl: './match-squad-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MatchSquadPage {
  private readonly router = inject(Router);
  private readonly matchesStore = inject(MatchesStore);
  private readonly matchId = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => Number(params.get('id')))),
    { initialValue: NaN },
  );

  protected readonly matchStatus = this.matchesStore.status;
  protected readonly storageError = this.matchesStore.error;
  protected readonly availablePlayers = computed(() =>
    this.matchesStore.players().filter((player) => player.state !== 'inactive'),
  );
  protected readonly saving = signal(false);
  protected readonly dirty = signal(false);
  protected readonly error = signal('');
  protected readonly selection = signal<Record<string, boolean>>({});
  protected readonly starters = signal<Record<string, boolean>>({});
  protected readonly match = computed(() => {
    const match = this.matchesStore.matches().find((item) => item.id === this.matchId());
    return match?.state === 'scheduled' ? match : undefined;
  });
  protected readonly groups = computed(() =>
    groupByPosition(this.match()?.team.players ?? [], POSITION_ORDER),
  );

  protected iconFor(player: Player): 'recording' | 'bench' | null {
    if (player.position.id === BENCH_POSITION_ID) {
      return 'bench';
    }
    return playsOnField(player.position) ? 'recording' : null;
  }

  protected goToLineup(matchId: number): void {
    void this.router.navigate(['/partidos', matchId, 'alineacion']);
  }

  protected selected(player: Player): boolean {
    return this.selection()[player.id] ?? !!this.match()?.team.players.some((item) => item.id === player.id);
  }

  protected starter(player: Player): boolean {
    const saved = this.match()?.team.players.find((item) => item.id === player.id);
    return this.starters()[player.id] ?? (saved ? playsOnField(saved.position) : playsOnField(player.position));
  }

  protected select(player: Player, selected: boolean): void {
    this.selection.update((current) => ({ ...current, [player.id]: selected }));
    this.dirty.set(true);
  }

  protected setStarter(player: Player, starter: boolean): void {
    this.starters.update((current) => ({ ...current, [player.id]: starter }));
    this.dirty.set(true);
  }

  protected async saveSquad(matchId: number): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      await this.matchesStore.saveSquad(matchId, this.availablePlayers().filter((player) => this.selected(player))
        .map((player) => ({ playerId: Number(player.id), isStarter: this.starter(player) })));
      this.selection.set({});
      this.starters.set({});
      this.dirty.set(false);
    } catch {
      this.error.set('No se pudo confirmar la convocatoria. Comprueba la conexión e inténtalo de nuevo.');
    } finally {
      this.saving.set(false);
    }
  }

  protected retryLoad(): void {
    this.matchesStore.load();
  }
}
