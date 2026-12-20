import { validateLineup } from './validate-lineup';

const e = (positionId: number | null, i = 0) => ({ playerId: String(i), positionId });

describe('validateLineup', () => {
  it('returns no warnings for a valid lineup', () => {
    const entries = [e(1, 1), ...Array.from({ length: 10 }, (_, i) => e(2, i + 2)), e(7, 20)];
    expect(validateLineup(entries)).toEqual([]);
  });
  it('warns when there is no starting goalkeeper', () => {
    expect(validateLineup([e(2, 1), e(7, 2)])).toEqual(['No hay portero titular.']);
  });
  it('warns when there are more than 11 starters', () => {
    const entries = [e(1, 1), ...Array.from({ length: 11 }, (_, i) => e(3, i + 2))];
    expect(validateLineup(entries)).toEqual(['Hay 12 titulares; el máximo habitual es 11.']);
  });
  it('warns about unassigned positions', () => {
    expect(validateLineup([e(1, 1), e(null, 2)])).toEqual(['Hay jugadores sin posición asignada.']);
  });
});
