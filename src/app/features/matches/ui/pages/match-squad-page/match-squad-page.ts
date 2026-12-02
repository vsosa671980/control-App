import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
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

  protected startMatch(matchId: number): void {
    this.matchesStore.start(matchId);
    void this.router.navigate(['/partidos', matchId, 'registro']);
  }

  protected retryLoad(): void {
    this.matchesStore.load();
  }
}
