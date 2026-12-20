import { Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../../../../../core/auth/auth-store';
import { HttpTrainingRepository } from '../../../data/http-training-repository';
import { TrainingRepository } from '../../../domains/training-repository';
import { TrainingRecord } from '../../../domains/training-repository';
import { TrainingsStore } from '../../../state/trainings-store';

@Component({
  selector: 'app-trainings-page',
  imports: [RouterLink],
  providers: [TrainingsStore, { provide: TrainingRepository, useExisting: HttpTrainingRepository }],
  templateUrl: './trainings-page.html',
  styleUrl: './trainings-page.css',
})
export class TrainingsPage {
  protected readonly auth = inject(AuthStore);
  protected readonly trainingsStore = inject(TrainingsStore);
  protected readonly hasLocalTrainings = (() => {
    try {
      return localStorage.getItem('appcontrol.trainings') !== null;
    } catch {
      return false;
    }
  })();
  constructor() {
    effect(() => {
      this.auth.token();
      this.auth.teamId();
      this.trainingsStore.load();
    });
  }
  protected readonly searchDate = signal('');
  protected readonly editingId = signal<number | null>(null);
  protected readonly editDate = signal('');
  protected readonly editLocation = signal('');
  protected readonly editAttendance = signal<
    Record<number, { attended: boolean; justification: string }>
  >({});

  protected edit(training: TrainingRecord): void {
    this.editingId.set(training.id);
    this.editDate.set(training.date);
    this.editLocation.set(training.location);
    this.editAttendance.set(
      Object.fromEntries(
        training.attendance.map((entry) => [
          entry.playerId,
          {
            attended: entry.attended,
            justification: entry.justification,
          },
        ]),
      ),
    );
  }

  protected setAttendance(id: number, attended: boolean): void {
    this.editAttendance.update((entries) => ({ ...entries, [id]: { ...entries[id], attended } }));
  }

  protected setJustification(id: number, justification: string): void {
    this.editAttendance.update((entries) => ({
      ...entries,
      [id]: { ...entries[id], justification },
    }));
  }

  protected async saveEdit(id: number): Promise<void> {
    const training = this.trainingsStore.trainings().find((item) => item.id === id);
    if (
      !training ||
      !this.editDate() ||
      this.editLocation().length > 200 ||
      training.attendance.some(
        (entry) => (this.editAttendance()[entry.playerId]?.justification.length ?? 0) > 500,
      )
    )
      return;
    const attendance = training.attendance.map((entry) => ({
      playerId: entry.playerId,
      attended: this.editAttendance()[entry.playerId]?.attended ?? entry.attended,
      justification: this.editAttendance()[entry.playerId]?.attended
        ? null
        : this.editAttendance()[entry.playerId]?.justification.trim() || null,
    }));
    if (await this.trainingsStore.update(id, this.editDate(), this.editLocation(), attendance))
      this.editingId.set(null);
  }

  protected async remove(id: number): Promise<void> {
    if (window.confirm('¿Borrar este entrenamiento y su asistencia?'))
      await this.trainingsStore.remove(id);
  }
  protected readonly visibleTrainings = computed(() => {
    const date = this.searchDate();
    return [...this.trainingsStore.trainings()]
      .filter((training) => !date || training.date === date)
      .sort((a, b) => b.date.localeCompare(a.date));
  });
}
