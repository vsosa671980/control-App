export interface Position {
  id: number;
  /** Texto que se muestra en pantalla (castellano). */
  name: string;
  playsOnField?: boolean;
  changeable?: boolean;
}

export const POSITIONS: readonly Position[] = [
  { id: 1, name: 'Portero', playsOnField: true, changeable: true },
  { id: 2, name: 'Defensa', playsOnField: true, changeable: true },
  { id: 3, name: 'Centrocampista', playsOnField: true, changeable: true },
  { id: 4, name: 'Delantero', playsOnField: true, changeable: true },
  { id: 5, name: 'Delegado', playsOnField: false, changeable: false },
  { id: 6, name: 'Entrenador', playsOnField: false, changeable: false },
  { id: 7, name: 'Suplente', playsOnField: false, changeable: true },
];
