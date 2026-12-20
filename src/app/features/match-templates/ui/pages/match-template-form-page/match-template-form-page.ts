import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  Subject,
  catchError,
  distinctUntilChanged,
  map,
  of,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import { AuthStore } from '../../../../../core/auth/auth-store';
import { MatchTemplatesStore } from '../../../state/match-templates-store';

@Component({
  selector: 'app-match-template-form-page',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './match-template-form-page.html',
  styleUrl: './match-template-form-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MatchTemplateFormPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly store = inject(MatchTemplatesStore);
  protected readonly canManage = inject(AuthStore).canManageTeam;

  protected readonly templateId = signal<number | null>(null);
  protected readonly loadState = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly loadError = signal<string | null>(null);
  private readonly retry = new Subject<void>();
  private routeVersion = 0;
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);

  protected readonly form = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)],
    }),
    address: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(200)] }),
    durationMin: new FormControl<number | null>(90, [
      Validators.required,
      Validators.min(1),
      Validators.max(240),
      Validators.pattern(/^\d+$/),
    ]),
  });

  constructor() {
    this.route.paramMap
      .pipe(
        map((params) => params.get('id')),
        distinctUntilChanged(),
        tap(() => {
          this.routeVersion++;
          this.saving.set(false);
          this.saveError.set(null);
          this.form.reset({ name: '', address: '', durationMin: 90 });
        }),
        switchMap((raw) => {
          this.templateId.set(null);
          this.loadError.set(null);
          if (raw === null) {
            this.loadState.set('ready');
            return of(null);
          }
          const id = Number(raw);
          if (!/^\d+$/.test(raw) || !Number.isSafeInteger(id) || id < 1) {
            this.loadState.set('error');
            this.loadError.set('Identificador de plantilla no válido.');
            return of(null);
          }
          this.templateId.set(id);
          return this.retry.pipe(
            startWith(undefined),
            switchMap(() => this.loadTemplate(id)),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((template) => {
        if (template) {
          this.form.setValue({
            name: template.name,
            address: template.address ?? '',
            durationMin: template.durationMin,
          });
          this.loadState.set('ready');
        }
      });
  }

  protected save(): void {
    if (!this.canManage() || this.loadState() !== 'ready' || this.saving()) {
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { name, address, durationMin } = this.form.getRawValue();
    if (durationMin === null) {
      return;
    }

    const input = {
      name: name.trim(),
      address: address.trim() === '' ? null : address.trim(),
      durationMin,
    };

    this.saving.set(true);
    this.saveError.set(null);
    const routeVersion = this.routeVersion;
    const templateId = this.templateId();

    const operation =
      templateId === null ? this.store.create(input) : this.store.update(templateId, input);

    operation
      .then(() => {
        if (routeVersion === this.routeVersion) {
          return this.router.navigateByUrl('/configuracion/plantillas');
        }
        return false;
      })
      .catch(() => {
        if (routeVersion === this.routeVersion) {
          this.saving.set(false);
          this.saveError.set('No se ha podido guardar la plantilla. Inténtalo de nuevo.');
        }
      });
  }

  protected retryLoad(): void {
    this.retry.next();
  }

  private loadTemplate(id: number) {
    this.loadState.set('loading');
    this.loadError.set(null);
    return this.store.get(id).pipe(
      catchError((error: unknown) => {
        this.loadState.set('error');
        this.loadError.set(
          error instanceof HttpErrorResponse && error.status === 404
            ? 'No se ha encontrado la plantilla.'
            : 'No se ha podido cargar la plantilla. Inténtalo de nuevo.',
        );
        return of(null);
      }),
    );
  }
}
