import { Component, OnDestroy, signal } from '@angular/core';

@Component({
  selector: 'app-team-create-page',
  imports: [],
  templateUrl: './team-create-page.html',
  styleUrl: './team-create-page.css',
})
export class TeamCreatePage implements OnDestroy {
  protected readonly crestFile = signal<File | null>(null);
  protected readonly crestPreviewUrl = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);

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