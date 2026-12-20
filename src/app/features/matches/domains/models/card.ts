export interface Card {
  id: number;
  /** Texto que se muestra en pantalla (castellano), por ejemplo "Amarilla". */
  description: string;
}

export const YELLOW_CARD_ID = 1;
export const RED_CARD_ID = 2;

/** Catálogo de tarjetas; coincide con la tabla `cards` de `TestJsonData/matches.json`. */
export const CARDS: readonly Card[] = [
  { id: YELLOW_CARD_ID, description: 'Amarilla' },
  { id: RED_CARD_ID, description: 'Roja' },
];
