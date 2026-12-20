import { Component, inject, OnDestroy, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthStore } from '../../../../../core/auth/auth-store';
import { TeamsApi } from '../../../../../core/teams/teams-api';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-team-create-page',
  imports: [FormsModule],
  templateUrl: './team-create-page.html',
  styleUrl: './team-create-page.css',
})
export class TeamCreatePage implements OnDestroy {
  private readonly teamsApi = inject(TeamsApi);
  private readonly authStore = inject(AuthStore);
  private readonly router = inject(Router);

  protected readonly crestFile = signal<File | null>(null);
  protected readonly crestPreviewUrl = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly loading = signal(false);

  private objectUrl: string | null = null;
  protected readonly teamName = signal('');

  protected updateTeamName(value: string): void {
    this.teamName.set(value);
  }

  protected onCrestChange(event: Event): void {
    const input = event.target;

    if (!(input instanceof HTMLInputElement)) {
      return;
    }

    const file = input.files?.item(0);

    if (!file) {
      return;
    }

    if (!file.type.startsWith('image/')) {
      this.crestFile.set(null);
      this.clearPreview();
      this.formError.set('Selecciona un archivo de imagen.');
      input.value = '';
      return;
    }

    this.formError.set(null);
    this.crestFile.set(file);
    this.clearPreview();

    this.objectUrl = URL.createObjectURL(file);
    this.crestPreviewUrl.set(this.objectUrl);
  }

  protected submit(): void {
    const name = this.teamName().trim();
    if (name.length < 2) {
      this.formError.set('El nombre del equipo debe tener al menos 2 caracteres.');
      return;
    }

    this.loading.set(true);
    this.formError.set(null);

    // TODO: subir crestFile() a un almacenamiento y enviar su URL cuando
    // exista un endpoint de subida de imágenes en el backend.
    this.teamsApi.createTeam({ name, crestUrl: null }).subscribe({
      next: (response) => {
        this.authStore.saveWithTeam(
          response.token,
          response.expiresAt,
          response.team.id,
          response.teamRole,
          response.appRoles,
        );
        this.router.navigateByUrl('/partidos');
      },
      error: () => {
        this.formError.set('No se ha podido crear el equipo. Inténtalo de nuevo.');
        this.loading.set(false);
      },
    });
  }

  ngOnDestroy(): void {
    this.clearPreview();
  }

  private clearPreview(): void {
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }

    this.crestPreviewUrl.set(null);
  }
}
