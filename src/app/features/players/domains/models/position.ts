export interface Position {
  id: number;
  /** Texto que se muestra en pantalla (castellano). */
  name: string;
}

export const POSITIONS: readonly Position[] = [
  { id: 1, name: 'Portero' },
  { id: 2, name: 'Defensa' },
  { id: 3, name: 'Centrocampista' },
  { id: 4, name: 'Delantero' },
  { id: 5, name: 'Delegado' },
  { id: 6, name: 'Entrenador' },
  { id: 7, name: 'Suplente' },
];
