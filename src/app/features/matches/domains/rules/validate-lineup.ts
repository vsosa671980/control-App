export interface LineupEntry {
  playerId: string;
  positionId: number | null;
}

const GOALKEEPER_ID = 1;
const BENCH_ID = 7;
const FIELD_IDS: readonly number[] = [1, 2, 3, 4];
export const MAX_STARTERS = 11;

/** Devuelve avisos (no bloqueantes) sobre la alineación inicial. */
export function validateLineup(entries: readonly LineupEntry[]): string[] {
  const warnings: string[] = [];
  if (entries.some((entry) => entry.positionId === null)) {
    warnings.push('Hay jugadores sin posición asignada.');
  }
  const starters = entries.filter(
    (entry) => entry.positionId !== null && FIELD_IDS.includes(entry.positionId),
  );
  if (!starters.some((entry) => entry.positionId === GOALKEEPER_ID)) {
    warnings.push('No hay portero titular.');
  }
  if (starters.length > MAX_STARTERS) {
    warnings.push(`Hay ${starters.length} titulares; el máximo habitual es ${MAX_STARTERS}.`);
  }
  return warnings;
}

export const isStarterPosition = (positionId: number): boolean => positionId !== BENCH_ID;
