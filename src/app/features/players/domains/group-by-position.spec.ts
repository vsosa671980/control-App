import { groupByPosition } from './group-by-position';
import { Player } from './models/player';
import { POSITIONS } from './models/position';

function player(id: string, positionId: number, dorsal: number | null = null): Player {
  const position = POSITIONS.find((item) => item.id === positionId);
  if (!position) {
    throw new Error(`Posición desconocida: ${positionId}`);
  }
  return { id, name: id, surname: '', position, team: 1, dorsal, photo: null, state: 'active' };
}

describe('groupByPosition', () => {
  it('agrupa por posición siguiendo el orden de las posiciones y omite los grupos vacíos', () => {
    const groups = groupByPosition(
      [player('a', 4), player('b', 1), player('c', 4), player('d', 2)],
      POSITIONS,
    );

    expect(groups.map((group) => group.position.id)).toEqual([1, 2, 4]);
    expect(groups.map((group) => group.players.map((p) => p.id))).toEqual([
      ['b'],
      ['d'],
      ['a', 'c'],
    ]);
  });

  it('mantiene el orden de entrada dentro del grupo sin ordenar por dorsal', () => {
    const groups = groupByPosition(
      [player('a', 2, 9), player('b', 2, 3), player('c', 2, null)],
      POSITIONS,
    );

    expect(groups[0].players.map((p) => p.id)).toEqual(['a', 'b', 'c']);
  });
});
