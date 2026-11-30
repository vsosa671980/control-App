import { Component, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { POSITIONS } from '../../../domains/models/position';
import { PlayersStore } from '../../../state/players-store';

@Component({
  selector: 'app-player-create-page',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './player-create-page.html',
  styleUrl: './player-create-page.css',
})
export class PlayerCreatePage {
  private readonly router = inject(Router);
  private readonly playersStore = inject(PlayersStore);

  protected readonly positions = POSITIONS;
  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(50)],
    }),
    surname: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(80)],
    }),
    positionId: new FormControl<number | null>(null, Validators.required),
    dorsal: new FormControl<number | null>(null, [Validators.min(0), Validators.pattern(/^\d+$/)]),
  });

  protected isStaffPosition(): boolean {
    const positionId = this.form.controls.positionId.value;
    return positionId === 5 || positionId === 6;
  }

  protected onPositionChange(): void {
    if (this.isStaffPosition()) {
      this.form.controls.dorsal.setValue(null);
    }
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { name, surname, positionId, dorsal } = this.form.getRawValue();
    if (positionId === null) {
      return;
    }

    this.playersStore.add(
      name.trim(),
      surname.trim(),
      positionId,
      this.isStaffPosition() ? null : dorsal,
    );
    void this.router.navigateByUrl('/jugadores');
  }
}
