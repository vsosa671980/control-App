import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthStore } from '../../../../../core/auth/auth-store';
import { TeamsApi } from '../../../../../core/teams/teams-api';
import { TeamMemberDto } from '../../../../../core/teams/teams.model';

@Component({
  selector: 'app-team-members-page',
  imports: [ReactiveFormsModule],
  templateUrl: './team-members-page.html',
  styleUrl: './team-members-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeamMembersPage {
  private readonly teamsApi = inject(TeamsApi);
  protected readonly authStore = inject(AuthStore);

  protected readonly members = signal<TeamMemberDto[]>([]);
  protected readonly status = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  protected readonly loadError = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly removeError = signal<string | null>(null);
  protected readonly saving = signal(false);

  protected readonly form = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    role: new FormControl<'owner' | 'coach' | 'delegate'>('delegate', {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.status.set('loading');
    this.loadError.set(null);
    this.teamsApi.getMembers().subscribe({
      next: (members) => {
        this.members.set(members);
        this.status.set('ready');
      },
      error: () => {
        this.status.set('error');
        this.loadError.set('No se han podido cargar los miembros del equipo.');
      },
    });
  }

  protected addMember(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { email, role } = this.form.getRawValue();
    this.saving.set(true);
    this.formError.set(null);
    this.teamsApi.addMember({ email: email.trim(), role }).subscribe({
      next: (member) => {
        this.members.update((members) => [...members, member]);
        this.form.reset({ email: '', role: 'delegate' });
        this.saving.set(false);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.formError.set(this.messageFor(error, 'No se ha podido añadir al miembro.'));
      },
    });
  }

  protected removeMember(userId: number): void {
    this.removeError.set(null);
    this.teamsApi.removeMember(userId).subscribe({
      next: () => {
        this.members.update((members) => members.filter((member) => member.userId !== userId));
      },
      error: (error: unknown) => {
        this.removeError.set(this.messageFor(error, 'No se ha podido quitar al miembro.'));
      },
    });
  }

  private messageFor(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 404) {
        return 'No existe ningún usuario registrado con ese correo.';
      }
      if (error.status === 409) {
        return 'No se puede quitar al único propietario del equipo.';
      }
      const detail = (error.error as { title?: string } | null)?.title;
      if (detail) {
        return detail;
      }
    }
    return fallback;
  }
}
