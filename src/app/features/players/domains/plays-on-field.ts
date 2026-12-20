import { Position } from './models/position';

/** Suplente, delegado y entrenador no están en el campo al empezar el partido. */
const OFF_FIELD_POSITION_IDS: readonly number[] = [5, 6, 7];

export function playsOnField(position: Position): boolean {
  return position.playsOnField ?? !OFF_FIELD_POSITION_IDS.includes(position.id);
}
