import { Position } from './position';

export interface Player {
  id: string;
  name: string;
  surname: string;
  position: Position;
  team: number;
  /** Delegado y entrenador no llevan dorsal. */
  dorsal: number | null;
  /** URL de la foto; null muestra un icono. */
  photo: string | null;
  /** Estado del jugador. */
  state: null | 'active' | 'inactive';
}
