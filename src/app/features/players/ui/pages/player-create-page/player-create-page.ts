import { Component, effect, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CatalogsStore } from '../../../../../core/catalogs/catalogs-store';
import { AuthStore } from '../../../../../core/auth/auth-store';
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
  private readonly catalogsStore = inject(CatalogsStore);
  private readonly auth = inject(AuthStore);
  private formSession = this.sessionKey();

  protected readonly positions = this.catalogsStore.positions;
  protected readonly positionsStatus = this.catalogsStore.positionsStatus;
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
    dorsal: new FormControl<number | null>(null, [
      Validators.min(0),
      Validators.max(99),
      Validators.pattern(/^\d+$/),
    ]),
  });

  protected readonly saveError = signal<string | null>(null);
  protected readonly saving = signal(false);

  constructor() {
    effect(() => {
      const session = this.sessionKey();
      if (session !== this.formSession) {
        this.formSession = session;
        this.form.reset({ name: '', surname: '', positionId: null, dorsal: null });
        this.saveError.set(null);
      }
    });
  }

  private sessionKey(): string {
    return JSON.stringify([this.auth.isAuthenticated(), this.auth.token(), this.auth.teamId()]);
  }

  protected retryCatalogs(): void {
    this.catalogsStore.load();
  }

  protected isStaffPosition(): boolean {
    const positionId = this.form.controls.positionId.value;
    if (positionId === null) {
      return false;
    }
    const pos = this.positions().find((item) => item.id === positionId);
    return pos?.changeable === false;
  }

  protected onPositionChange(): void {
    if (this.isStaffPosition()) {
      this.form.controls.dorsal.setValue(null);
    }
  }

  protected save(): void {
    if (this.saving()) return;
    if (this.formSession !== this.sessionKey()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { name, surname, positionId, dorsal } = this.form.getRawValue();
    if (
      positionId === null ||
      this.positionsStatus() !== 'ready' ||
      !this.positions().some((p) => p.id === positionId)
    ) {
      this.saveError.set('Selecciona una posición del catálogo actualizado.');
      return;
    }

    this.saveError.set(null);
    this.saving.set(true);
    this.playersStore
      .add(name.trim(), surname.trim(), positionId, this.isStaffPosition() ? null : dorsal)
      .then(() => this.router.navigateByUrl('/jugadores'))
      .catch(() => this.saveError.set('No se pudo guardar el jugador. Inténtalo de nuevo.'))
      .finally(() => this.saving.set(false));
  }
}
