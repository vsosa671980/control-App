import { Observable } from 'rxjs';
import { Player } from './models/player';

export interface CreatePlayerInput {
  name: string;
  surname: string;
  positionId: number;
  dorsal: number | null;
}

export interface UpdatePlayerInput extends CreatePlayerInput {
  state: 'active' | 'inactive';
  photoUrl: string | null;
}

/**
 * Contrato de acceso a los jugadores del equipo actual. La implementación real habla con la API
 * (`/api/players`); el equipo se infiere del JWT, no se pasa explícitamente.
 */
export abstract class PlayerRepository {
  abstract getAll(state?: 'active' | 'inactive'): Observable<Player[]>;

  abstract get(id: string): Observable<Player>;

  abstract create(input: CreatePlayerInput): Observable<Player>;

  abstract update(id: string, input: UpdatePlayerInput): Observable<Player>;

  /** Solo si el jugador no tiene historial; si lo tiene, el backend responde 409 (hay que dar de baja). */
  abstract delete(id: string): Observable<void>;
}
