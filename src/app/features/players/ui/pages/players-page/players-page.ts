import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CatalogsStore } from '../../../../../core/catalogs/catalogs-store';
import { AuthStore } from '../../../../../core/auth/auth-store';
import { Player } from '../../../domains/models/player';
import { Position } from '../../../domains/models/position';
import { PlayersStore } from '../../../state/players-store';
import { LucideAngularModule, Pencil } from 'lucide-angular';

interface PositionGroup {
  position: Position;
  players: Player[];
}

@Component({
  selector: 'app-players-page',
  templateUrl: './players-page.html',
  styleUrl: './players-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LucideAngularModule, RouterLink],
})
export class PlayersPage {
  private readonly playersStore = inject(PlayersStore);
  private readonly catalogsStore = inject(CatalogsStore);
  private readonly auth = inject(AuthStore);

  protected readonly players = this.playersStore.players;
  protected readonly Pencil = Pencil;
  private readonly editing = signal<{
    id: string;
    token: string | null;
    team: number | null;
  } | null>(null);
  protected readonly editingPlayerId = computed(() => {
    const editing = this.editing();
    return editing !== null &&
      this.auth.isAuthenticated() &&
      editing.token === this.auth.token() &&
      editing.team === this.auth.teamId()
      ? editing.id
      : null;
  });
  protected readonly dorsalDraft = signal('');
  protected readonly saveError = signal<string | null>(null);
  protected readonly canManage = this.auth.canManageTeam;
  protected readonly removing = signal<string | null>(null);

  protected async deactivate(player: Player): Promise<void> {
    if (this.removing() || !this.auth.canManageTeam() ||
      !window.confirm(`¿Dar de baja a ${player.name} ${player.surname}? Se conservará su historial.`)) return;
    this.removing.set(player.id);
    this.saveError.set(null);
    try {
      await this.playersStore.deactivate(player.id);
    } catch {
      this.saveError.set('No se pudo dar de baja al jugador. Inténtalo de nuevo.');
    } finally {
      this.removing.set(null);
    }
  }

  protected startEditing(player: Player): void {
    this.saveError.set(null);
    this.editing.set({ id: player.id, token: this.auth.token(), team: this.auth.teamId() });
    this.dorsalDraft.set(player.dorsal?.toString() ?? '');
  }

  protected updateDorsalDraft(value: string): void {
    this.dorsalDraft.set(value);
  }

  protected saveDorsal(playerId: string, input: HTMLInputElement): void {
    if (this.editingPlayerId() !== playerId) {
      return;
    }

    if (!input.checkValidity()) {
      input.reportValidity();
      return;
    }

    const dorsal = input.value === '' ? null : input.valueAsNumber;

    this.editing.set(null);
    void this.playersStore.updateDorsal(playerId, dorsal).catch(() => {
      this.saveError.set('No se pudo guardar el dorsal. Inténtalo de nuevo.');
    });
  }

  protected readonly status = this.playersStore.status;
  protected readonly loadError = this.playersStore.error;

  protected retryLoad(): void {
    this.playersStore.load();
  }

  /** Jugadores agrupados por posición, en el orden del catálogo y sin grupos vacíos. */
  protected readonly groups = computed<PositionGroup[]>(() => {
    const positions = [...this.catalogsStore.positions()];
    const knownIds = new Set(positions.map((position) => position.id));
    for (const player of this.players()) {
      if (!knownIds.has(player.position.id)) {
        positions.push(player.position);
        knownIds.add(player.position.id);
      }
    }
    return positions
      .map((position) => ({
        position,
        players: this.players()
          .filter((p) => p.position.id === position.id)
          .sort((a, b) => (a.dorsal ?? Infinity) - (b.dorsal ?? Infinity)),
      }))
      .filter((group) => group.players.length > 0);
  });
}
