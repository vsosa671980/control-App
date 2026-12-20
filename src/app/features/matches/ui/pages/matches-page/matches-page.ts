import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatchesStore } from '../../../state/matches-store';

function localDate(value: string): string {
  const date = new Date(value);
  const year = date.getFullYear().toString().padStart(4, '0');
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const day = date.getDate().toString().padStart(2, '0');
  return `${year}-${month}-${day}`;
}

@Component({
  selector: 'app-matches-page',
  imports: [DatePipe, RouterLink],
  templateUrl: './matches-page.html',
  styleUrl: './matches-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MatchesPage {
  private readonly matchesStore = inject(MatchesStore);
  protected readonly searchDate = signal('');
  protected readonly matchStatus = this.matchesStore.status;
  protected readonly error = this.matchesStore.error;
  protected readonly syncStatus = this.matchesStore.syncStatus;

  protected sync(): void { this.matchesStore.sync(); }

  protected readonly visibleMatches = computed(() => {
    const date = this.searchDate();
    const matches = [...this.matchesStore.matches()].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );

    return date ? matches.filter((match) => localDate(match.date) === date) : matches.slice(0, 5);
  });

  protected retryLoad(): void {
    this.matchesStore.load();
  }
}
