import { TestBed } from '@angular/core/testing';
import { PlayersStore } from './players-store';

describe('PlayersStore', () => {
  it('adds a player with the selected position and dorsal', () => {
    const store = TestBed.inject(PlayersStore);

    store.add('Nora', 'Sánchez', 3, 14);

    expect(store.players().at(-1)).toMatchObject({
      name: 'Nora',
      surname: 'Sánchez',
      position: { id: 3, name: 'Centrocampista' },
      team: 1,
      dorsal: 14,
      photo: null,
    });
  });

  it('adds staff without a dorsal', () => {
    const store = TestBed.inject(PlayersStore);

    store.add('Marta', 'López', 6, null);

    expect(store.players().at(-1)).toMatchObject({
      name: 'Marta',
      position: { id: 6, name: 'Entrenador' },
      dorsal: null,
    });
  });
});
