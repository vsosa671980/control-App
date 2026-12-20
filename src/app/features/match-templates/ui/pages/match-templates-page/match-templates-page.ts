import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthStore } from '../../../../../core/auth/auth-store';
import { MatchTemplatesStore } from '../../../state/match-templates-store';

@Component({
  selector: 'app-match-templates-page',
  templateUrl: './match-templates-page.html',
  styleUrl: './match-templates-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
})
export class MatchTemplatesPage {
  private readonly store = inject(MatchTemplatesStore);

  protected readonly templates = this.store.templates;
  protected readonly status = this.store.status;
  protected readonly error = this.store.error;
  protected readonly canManage = inject(AuthStore).canManageTeam;
  protected readonly deletingId = signal<number | null>(null);
  protected readonly deleteError = signal<string | null>(null);

  protected retryLoad(): void {
    this.store.load();
  }

  protected async remove(id: number): Promise<void> {
    if (!this.canManage() || this.deletingId() !== null) {
      return;
    }
    this.deletingId.set(id);
    this.deleteError.set(null);
    try {
      await this.store.delete(id);
    } catch {
      this.deleteError.set('No se ha podido eliminar la plantilla. Inténtalo de nuevo.');
    } finally {
      this.deletingId.set(null);
    }
  }
}
