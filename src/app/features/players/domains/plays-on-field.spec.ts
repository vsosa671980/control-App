import { POSITIONS } from './models/position';
import { playsOnField } from './plays-on-field';

describe('playsOnField', () => {
  it('solo los jugadores de campo y el portero empiezan en el campo', () => {
    const onField = POSITIONS.filter(playsOnField).map((position) => position.name);

    expect(onField).toEqual(['Portero', 'Defensa', 'Centrocampista', 'Delantero']);
  });
});
