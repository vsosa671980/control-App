import { Observable, of } from 'rxjs';
import { Player } from '../models/player';
import { CreatePlayerInput, PlayerRepository, UpdatePlayerInput } from '../player-repository';
import { SAMPLE_PLAYERS } from './sample-players';

/**
 * Doble de prueba de `PlayerRepository`, sin HTTP. Útil en specs de otras features (p. ej.
 * matches) que dependen de `PlayersStore` pero no son specs de la propia feature de jugadores.
 */
export class FakePlayerRepository implements PlayerRepository {
  constructor(private players: Player[] = SAMPLE_PLAYERS) {}

  getAll(): Observable<Player[]> {
    return of(this.players);
  }

  get(id: string): Observable<Player> {
    const player = this.players.find((item) => item.id === id);
    if (!player) {
      throw new Error(`Unknown player id: ${id}`);
    }
    return of(player);
  }

  create(input: CreatePlayerInput): Observable<Player> {
    const player: Player = {
      id: crypto.randomUUID(),
      name: input.name,
      surname: input.surname,
      position: { id: input.positionId, name: '' },
      team: 1,
      dorsal: input.dorsal,
      photo: null,
      state: 'active',
    };
    this.players = [...this.players, player];
    return of(player);
  }

  update(id: string, input: UpdatePlayerInput): Observable<Player> {
    const existing = this.players.find((item) => item.id === id);
    if (!existing) {
      throw new Error(`Unknown player id: ${id}`);
    }
    const updated: Player = {
      ...existing,
      name: input.name,
      surname: input.surname,
      position: { id: input.positionId, name: existing.position.name },
      dorsal: input.dorsal,
      state: input.state,
    };
    this.players = this.players.map((item) => (item.id === id ? updated : item));
    return of(updated);
  }

  delete(): Observable<void> {
    return of(undefined);
  }
}
