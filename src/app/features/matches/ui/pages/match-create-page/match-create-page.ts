import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthStore } from '../../../../../core/auth/auth-store';
import { MatchTemplatesStore } from '../../../../match-templates/state/match-templates-store';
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
  private readonly templatesStore = inject(MatchTemplatesStore);
  protected readonly canManage = inject(AuthStore).canManageTeam;
  protected readonly matchStatus = this.matchesStore.status;
  protected readonly storageError = this.matchesStore.error;
  protected readonly templates = this.templatesStore.templates;
  protected readonly templateStatus = this.templatesStore.status;
  protected readonly saving = signal(false);
  protected readonly error = signal('');

  protected readonly form = new FormGroup({
    templateId: new FormControl<number | null>(null),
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
      Validators.max(240),
      Validators.pattern(/^\d+$/),
    ]),
  });

  protected selectTemplate(): void {
    const template = this.templates().find((item) => item.id === this.form.controls.templateId.value);
    if (template && this.templateStatus() === 'ready') {
      this.form.patchValue({ address: template.address ?? '', duration: template.durationMin });
    }
  }

  protected async save(): Promise<void> {
    if (this.saving() || !this.canManage()) return;
    if (this.matchStatus() !== 'ready') {
      return;
    }

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { date, address, duration, templateId } = this.form.getRawValue();
    if (templateId !== null && (this.templateStatus() !== 'ready' ||
      !this.templates().some((template) => template.id === templateId))) {
      this.error.set('La plantilla seleccionada ya no está disponible. Selecciona otra o continúa sin plantilla.');
      return;
    }
    if (duration === null) {
      throw new Error('La duración no puede estar vacía en un formulario válido.');
    }

    this.saving.set(true);
    this.error.set('');
    try {
      await this.matchesStore.add(date, address.trim(), duration, templateId);
      await this.router.navigateByUrl('/partidos');
    } catch {
      this.error.set('No se pudo confirmar el alta. Comprueba la conexión y revisa la lista antes de reintentar.');
    } finally {
      this.saving.set(false);
    }
  }

  protected retryLoad(): void {
    this.matchesStore.load();
  }

  protected retryTemplates(): void {
    this.templatesStore.load();
  }
}
