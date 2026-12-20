import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthStore } from '../../../../../core/auth/auth-store';
import { Player } from '../../../../players/domains/models/player';
import { PlayersStore } from '../../../../players/state/players-store';
import { TrainingsStore } from '../../../state/trainings-store';
import { HttpTrainingRepository } from '../../../data/http-training-repository';
import { TrainingRepository } from '../../../domains/training-repository';

@Component({
  selector: 'app-trainings-creation-page',
  imports: [ReactiveFormsModule, RouterLink],
  providers: [TrainingsStore, { provide: TrainingRepository, useExisting: HttpTrainingRepository }],
  templateUrl: './trainings-creation-page.html',
  styleUrl: './trainings-creation-page.css',
})
export class TrainingsCreationPage {
  protected readonly playersStore = inject(PlayersStore);
  protected readonly auth = inject(AuthStore);
  private readonly initialToken = this.auth.token();
  private readonly initialTeam = this.auth.teamId();
  private readonly router = inject(Router);
  protected readonly trainingsStore = inject(TrainingsStore);

  protected readonly form = new FormGroup({
    date: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    location: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(200)] }),
  });

  protected readonly teamPlayers = computed(() =>
    this.playersStore.players().filter((player) => player.team === this.initialTeam),
  );
  private readonly reviewedPlayerIds = signal<string[] | null>(null);
  protected readonly rosterChanged = computed(() => {
    const reviewed = this.reviewedPlayerIds();
    if (reviewed === null || this.playersStore.status() !== 'ready') return false;
    const current = this.teamPlayers().map((player) => player.id).sort();
    return reviewed.length !== current.length || reviewed.some((id, index) => id !== current[index]);
  });

  protected readonly selectedPlayerIds = signal<string[]>([]);
  protected readonly justifications = signal<Record<string, string>>({});
  protected readonly justificationPlayer = signal<Player | null>(null);
  protected readonly justificationDraft = signal('');

  constructor() {
    if (this.playersStore.status() === 'ready') this.playersStore.load();
    effect(() => {
      if (this.playersStore.status() === 'ready' && this.reviewedPlayerIds() === null) {
        const ids = this.teamPlayers().map((player) => player.id).sort();
        untracked(() => this.reviewedPlayerIds.set(ids));
      }
    });
  }

  protected reviewRoster(): void {
    const ids = this.teamPlayers().map((player) => player.id).sort();
    this.selectedPlayerIds.update((selected) => selected.filter((id) => ids.includes(id)));
    this.justifications.update((values) =>
      Object.fromEntries(Object.entries(values).filter(([id]) => ids.includes(id))),
    );
    this.reviewedPlayerIds.set(ids);
  }

  protected togglePlayer(playerId: string, checked: boolean): void {
    this.selectedPlayerIds.update((ids) =>
      checked
        ? ids.includes(playerId)
          ? ids
          : [...ids, playerId]
        : ids.filter((id) => id !== playerId),
    );
  }

  protected openJustification(player: Player, dialog: HTMLDialogElement): void {
    this.justificationPlayer.set(player);
    this.justificationDraft.set(this.justifications()[player.id] ?? '');
    dialog.showModal();
  }

  protected saveJustification(playerId: string, dialog: HTMLDialogElement): void {
    this.justifications.update((values) => ({
      ...values,
      [playerId]: this.justificationDraft().trim(),
    }));
    dialog.close();
  }

  protected async save(): Promise<void> {
    if (!this.canSave()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { date, location } = this.form.getRawValue();
    const saved = await this.trainingsStore.add(
      {
        trainingDate: date,
        location: location.trim() || null,
        attendance: this.teamPlayers().map((player) => ({
          playerId: Number(player.id),
          attended: this.selectedPlayerIds().includes(player.id),
          justification: this.selectedPlayerIds().includes(player.id)
            ? null
            : this.justifications()[player.id]?.trim() || null,
        })),
      },
      this.initialToken!,
      this.initialTeam!,
    );
    if (saved) {
      void this.router.navigateByUrl('/entrenamientos');
    }
  }

  protected canSave(): boolean {
    return (
      this.auth.isAuthenticated() &&
      !!this.initialToken &&
      this.initialTeam !== null &&
      this.auth.token() === this.initialToken &&
      this.auth.teamId() === this.initialTeam &&
      this.auth.canManageTeam() &&
      this.playersStore.status() === 'ready' &&
      this.reviewedPlayerIds() !== null &&
      !this.rosterChanged() &&
      !this.trainingsStore.saving() &&
      !this.trainingsStore.uncertain() &&
      this.playersStore.players().every((player) => player.team === this.initialTeam) &&
      this.teamPlayers().every(
        (player) =>
          /^[1-9]\d*$/.test(player.id) &&
          Number.isSafeInteger(Number(player.id)) &&
          Number(player.id) <= 2147483647,
      ) &&
      Object.values(this.justifications()).every((value) => value.length <= 500)
    );
  }
}
