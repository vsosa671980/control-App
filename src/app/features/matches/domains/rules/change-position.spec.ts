import { MatchEvent } from '../models/match-event';
import { playedSeconds } from '../queries/played-time';
import { at, ev, iso, match, player } from '../testing/fixtures';
import { changePosition } from './change-position';

describe('changePosition', () => {
  it('registra el cambio con la posición anterior y la nueva', () => {
    const event = changePosition(match(), [], 'df', 7, at('11:40:00'), 10);

    expect(event).toEqual({
      id: 10,
      matchId: 1,
      type: 'position_change',
      timestamp: iso('11:40:00'),
      playerId: 'df',
      fromPositionId: 2,
      toPositionId: 7,
    });
  });

  it('suplente a campo y campo a campo registran su posición de origen', () => {
    expect(changePosition(match(), [], 'sub', 4, at('11:40:00'), 1)).toMatchObject({
      fromPositionId: 7,
      toPositionId: 4,
    });
    expect(changePosition(match(), [], 'df', 4, at('11:40:00'), 1)).toMatchObject({
      fromPositionId: 2,
      toPositionId: 4,
    });
  });

  it('usa la posición vigente en el partido, no la de plantilla', () => {
    const first = changePosition(match(), [], 'df', 7, at('11:40:00'), 10);

    const second = changePosition(match(), [first], 'df', 3, at('11:50:00'), 20);

    expect(second.fromPositionId).toBe(7);
  });

  it('el tiempo se suma al volver a entrar y se congela mientras está en el banquillo', () => {
    const start = ev.start(1, '11:30:00');
    const out = changePosition(match(), [start], 'df', 7, at('11:40:00'), 10);
    const back = changePosition(match(), [start, out], 'df', 2, at('11:50:00'), 20);
    const events: MatchEvent[] = [start, out, back];
    const df = player('df', 2);

    expect(playedSeconds(df, 1, events, at('11:45:00'))).toBe(600);
    expect(playedSeconds(df, 1, events, at('11:55:00'))).toBe(600 + 300);
  });

  it('se admite en el descanso', () => {
    expect(() => changePosition(match('half_time'), [], 'df', 7, at('12:00:00'), 10)).not.toThrow();
  });

  it.each(['scheduled', 'finished'] as const)('rechaza un partido en estado %s', (state) => {
    expect(() => changePosition(match(state), [], 'df', 7, at('11:40:00'), 1)).toThrow();
  });

  it('rechaza cambiar a un jugador expulsado', () => {
    const events = [ev.card(1, '11:35:00', 'df', 2)];

    expect(() => changePosition(match(), events, 'df', 7, at('11:40:00'), 10)).toThrow();
  });

  it('rechaza jugadores ajenos, posiciones no permitidas y cambios sin efecto', () => {
    const run = (playerId: string, to: number) =>
      changePosition(match(), [], playerId, to, at('11:40:00'), 1);

    expect(() => run('nadie', 7)).toThrow();
    expect(() => run('df', 5)).toThrow();
    expect(() => run('df', 6)).toThrow();
    expect(() => run('df', 99)).toThrow();
    expect(() => run('df', 2)).toThrow();
    expect(() => run('del', 2)).toThrow();
  });
});
