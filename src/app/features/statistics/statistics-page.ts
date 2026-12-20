import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { matchElapsedSeconds } from '../matches/domains/queries/elapsed-time';
import { playedSeconds } from '../matches/domains/queries/played-time';
import { MatchesStore } from '../matches/state/matches-store';
import { PlayersStore } from '../players/state/players-store';
import { HttpTrainingRepository } from '../trainings/data/http-training-repository';
import { TrainingRepository } from '../trainings/domains/training-repository';
import { TrainingsStore } from '../trainings/state/trainings-store';

@Component({
  selector: 'app-statistics-page',
  imports: [FormsModule],
  providers: [TrainingsStore, { provide: TrainingRepository, useExisting: HttpTrainingRepository }],
  templateUrl: './statistics-page.html',
  styleUrl: './statistics-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatisticsPage {
  protected readonly trainings = inject(TrainingsStore);
  protected readonly matches = inject(MatchesStore);
  private readonly players = inject(PlayersStore);
  protected readonly playerId = signal('');
  protected readonly trainingFrom = signal('');
  protected readonly trainingTo = signal('');
  protected readonly matchFrom = signal('');
  protected readonly matchTo = signal('');

  constructor() {
    this.trainings.load();
  }

  protected readonly options = computed(() => {
    const names = new Map<string, string>();
    for (const player of this.players.players()) {
      names.set(player.id, `${player.name} ${player.surname}`.trim());
    }
    for (const training of this.trainings.trainings()) {
      for (const entry of training.attendance) names.set(String(entry.playerId), entry.name);
    }
    return [...names].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  });

  protected readonly attendance = computed(() => {
    const result = { attended: 0, justified: 0, absent: 0 };
    for (const training of this.trainings.trainings()) {
      if (!this.inRange(training.date, this.trainingFrom(), this.trainingTo())) continue;
      const entry = training.attendance.find((item) => String(item.playerId) === this.playerId());
      if (!entry) continue;
      if (entry.attended) result.attended++;
      else if (entry.justification?.trim()) result.justified++;
      else result.absent++;
    }
    return result;
  });

  protected readonly matchStats = computed(() => {
    const selected = this.matches.matches().filter((match) =>
      match.state === 'finished' && this.inRange(match.date, this.matchFrom(), this.matchTo()),
    );
    const events = this.matches.events();
    const now = new Date();
    const total = selected.reduce((sum, match) => sum + matchElapsedSeconds(events, match.id, now), 0);
    const rows = new Map<string, { name: string; seconds: number }>();
    for (const player of this.players.players()) {
      rows.set(player.id, { name: `${player.name} ${player.surname}`.trim(), seconds: 0 });
    }
    for (const match of selected) {
      for (const player of match.team.players) {
        const row = rows.get(player.id) ?? { name: `${player.name} ${player.surname}`.trim(), seconds: 0 };
        row.seconds += playedSeconds(player, match.id, events, now);
        rows.set(player.id, row);
      }
    }
    return {
      count: selected.length,
      total,
      rows: [...rows.entries()].map(([id, row]) => ({
        id,
        ...row,
        percent: total ? Math.round(row.seconds / total * 1000) / 10 : 0,
      })).sort((a, b) => b.seconds - a.seconds || a.name.localeCompare(b.name)),
    };
  });

  private inRange(date: string, from: string, to: string): boolean {
    const day = date.slice(0, 10);
    return (!from || day >= from) && (!to || day <= to);
  }
}
