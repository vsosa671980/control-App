import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { formatClock } from '../../../domains/queries/played-time';
import { buildMatchReport } from '../../../domains/queries/match-report';
import { MatchesStore } from '../../../state/matches-store';

@Component({
  selector: 'app-match-report-page',
  imports: [DatePipe, RouterLink],
  templateUrl: './match-report-page.html',
  styleUrl: './match-report-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MatchReportPage {
  private readonly matchesStore = inject(MatchesStore);
  private readonly matchId = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => Number(params.get('id')))),
    { initialValue: NaN },
  );

  protected readonly matchStatus = this.matchesStore.status;
  protected readonly storageError = this.matchesStore.error;
  protected readonly syncStatus = this.matchesStore.syncStatus;
  protected sync(): void { this.matchesStore.sync(); }
  /** Solo los partidos finalizados tienen informe. */
  protected readonly report = computed(() => {
    const match = this.matchesStore.matches().find((item) => item.id === this.matchId());
    return match?.state === 'finished'
      ? buildMatchReport(match, this.matchesStore.events(), new Date())
      : undefined;
  });
  protected readonly clock = formatClock;

  protected print(): void {
    window.print();
  }

  protected retryLoad(): void {
    this.matchesStore.load();
  }
}
