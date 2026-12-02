import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatchesStore } from '../../../state/matches-store';

@Component({
  selector: 'app-match-create-page',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './match-create-page.html',
  styleUrl: './match-create-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MatchCreatePage {
  private readonly router = inject(Router);
  private readonly matchesStore = inject(MatchesStore);
  protected readonly matchStatus = this.matchesStore.status;

  protected readonly form = new FormGroup({
    date: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    address: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/)],
    }),
    duration: new FormControl<number | null>(null, [
      Validators.required,
      Validators.min(1),
      Validators.pattern(/^\d+$/),
    ]),
  });

  protected save(): void {
    if (this.matchStatus() !== 'ready') {
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { date, address, duration } = this.form.getRawValue();
    if (duration === null) {
      throw new Error('La duración no puede estar vacía en un formulario válido.');
    }

    this.matchesStore.add(date, address.trim(), duration, this.matchesStore.getTestTeam(1));
    void this.router.navigateByUrl('/partidos');
  }

  protected retryLoad(): void {
    this.matchesStore.load();
  }
}
