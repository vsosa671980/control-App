import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Player } from '../../../domains/models/player';
import { POSITIONS, Position } from '../../../domains/models/position';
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

  protected readonly players = this.playersStore.players;
  protected readonly Pencil = Pencil;
  protected readonly editingPlayerId = signal<string | null>(null);
  protected readonly dorsalDraft = signal('');

  protected startEditing(player: Player): void {
    this.editingPlayerId.set(player.id);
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

    this.playersStore.updateDorsal(playerId, dorsal);
    this.editingPlayerId.set(null);
  }

  /** Jugadores agrupados por posición, en el orden de POSITIONS y sin grupos vacíos. */
  protected readonly groups = computed<PositionGroup[]>(() =>
    POSITIONS.map((position) => ({
      position,
      players: this.players()
        .filter((p) => p.position.id === position.id)
        .sort((a, b) => (a.dorsal ?? Infinity) - (b.dorsal ?? Infinity)),
    })).filter((group) => group.players.length > 0),
  );
}
