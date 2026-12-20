import { HttpErrorResponse } from '@angular/common/http';
import { computed, Injectable, inject, signal } from '@angular/core';
import { filter, firstValueFrom, forkJoin, of, switchMap } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import {
  TrainingRepository,
  TrainingRecord,
  CreateTrainingInput,
} from '../domains/training-repository';

@Injectable()
export class TrainingsStore {
  private readonly repository = inject(TrainingRepository);
  private readonly auth = inject(AuthStore);
  private request = 0;
  private readonly records = signal<TrainingRecord[]>([]);
  private readonly loadedToken = signal<string | null>(null);
  private readonly loadedTeam = signal<number | null>(null);
  readonly trainings = computed(() =>
    this.auth.isAuthenticated() &&
    this.loadedToken() === this.auth.token() &&
    this.loadedTeam() === this.auth.teamId()
      ? this.records()
      : [],
  );
  readonly error = signal<string | null>(null);
  readonly ready = signal(false);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly uncertain = signal(false);

  load(): void {
    const request = ++this.request;
    const token = this.auth.token();
    const team = this.auth.teamId();
    this.records.set([]);
    this.ready.set(false);
    this.loading.set(false);
    if (!this.auth.isAuthenticated() || !token || team === null) {
      this.error.set('Inicia sesión con un equipo para consultar entrenamientos.');
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.repository
      .getAll()
      .pipe(
        filter(
          () =>
            request === this.request && token === this.auth.token() && team === this.auth.teamId(),
        ),
        switchMap((items) =>
          items.length ? forkJoin(items.map((item) => this.repository.get(item.id))) : of([]),
        ),
      )
      .subscribe({
        next: (records) => {
          if (
            request !== this.request ||
            token !== this.auth.token() ||
            team !== this.auth.teamId()
          )
            return;
          this.records.set(records);
          this.loadedToken.set(token);
          this.loadedTeam.set(team);
          this.ready.set(true);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          if (
            request !== this.request ||
            token !== this.auth.token() ||
            team !== this.auth.teamId()
          )
            return;
          this.loading.set(false);
          this.error.set(this.message(error, 'No se pudieron cargar los entrenamientos.'));
        },
      });
  }

  async add(input: CreateTrainingInput, token: string, team: number): Promise<boolean> {
    if (
      this.saving() ||
      this.uncertain() ||
      !this.auth.isAuthenticated() ||
      !this.auth.canManageTeam() ||
      token !== this.auth.token() ||
      team !== this.auth.teamId()
    )
      return false;
    this.saving.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.repository.create(input));
      return token === this.auth.token() && team === this.auth.teamId();
    } catch (error: unknown) {
      if (token === this.auth.token() && team === this.auth.teamId()) {
        if (!(error instanceof HttpErrorResponse) || error.status === 0 || error.status >= 500) {
          this.uncertain.set(true);
          this.error.set(
            'No se pudo confirmar el registro. Consulta los entrenamientos antes de volver a intentarlo.',
          );
        } else {
          this.error.set(this.message(error, 'No se pudo guardar el entrenamiento.'));
        }
      }
      return false;
    } finally {
      this.saving.set(false);
    }
  }

  async update(
    id: number,
    date: string,
    location: string,
    attendance: CreateTrainingInput['attendance'],
  ): Promise<boolean> {
    if (this.saving() || !this.auth.canManageTeam() || !this.ready()) return false;
    const token = this.auth.token();
    const team = this.auth.teamId();
    if (!token || team === null) return false;
    this.saving.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(
        this.repository.update(id, { trainingDate: date, location: location.trim() || null }),
      );
      if (token !== this.auth.token() || team !== this.auth.teamId()) return false;
      await firstValueFrom(this.repository.replaceAttendance(id, attendance));
      if (token !== this.auth.token() || team !== this.auth.teamId()) return false;
      this.load();
      return true;
    } catch (error) {
      if (token === this.auth.token() && team === this.auth.teamId()) {
        this.error.set(
          this.message(
            error,
            'No se pudo actualizar el entrenamiento. Recarga antes de reintentar.',
          ),
        );
      }
      return false;
    } finally {
      this.saving.set(false);
    }
  }

  async remove(id: number): Promise<boolean> {
    if (this.saving() || !this.auth.canManageTeam() || !this.ready()) return false;
    const token = this.auth.token();
    const team = this.auth.teamId();
    if (!token || team === null) return false;
    this.saving.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.repository.delete(id));
      if (token !== this.auth.token() || team !== this.auth.teamId()) return false;
      this.records.update((records) => records.filter((record) => record.id !== id));
      return true;
    } catch (error) {
      if (token === this.auth.token() && team === this.auth.teamId())
        this.error.set(
          this.message(error, 'No se pudo borrar el entrenamiento. Recarga antes de reintentar.'),
        );
      return false;
    } finally {
      this.saving.set(false);
    }
  }

  private message(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 403) return 'No tienes permiso para realizar esta acción.';
      if (error.status === 401) return 'La sesión ha caducado. Inicia sesión de nuevo.';
      const body: unknown = error.error;
      if (body && typeof body === 'object') {
        const detail = (body as Record<string, unknown>)['detail'];
        if (typeof detail === 'string' && detail.trim()) return detail;
        const errors = (body as Record<string, unknown>)['errors'];
        if (errors && typeof errors === 'object') {
          const messages = Object.values(errors)
            .flat()
            .filter((value): value is string => typeof value === 'string');
          if (messages.length) return messages.join(' ');
        }
      }
    }
    return fallback;
  }
}
