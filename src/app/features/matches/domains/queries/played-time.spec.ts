import { RED_CARD_ID } from '../models/card';
import { MatchEvent } from '../models/match-event';
import { at, ev, player } from '../testing/fixtures';
import { formatClock, playedSeconds } from './played-time';

const gk = player('gk', 1);
const df = player('df', 2);
const sub = player('sub', 7);
const delegate = player('del', 5);

const played = (who: typeof gk, events: MatchEvent[], now: string, matchId = 1) =>
  playedSeconds(who, matchId, events, at(now));

describe('playedSeconds', () => {
  const start = ev.start(1, '11:30:00');

  it('vale 0 si el partido no ha empezado', () => {
    expect(played(gk, [], '11:40:00')).toBe(0);
  });

  it('un titular cuenta desde el inicio hasta ahora', () => {
    expect(played(gk, [start], '11:40:00')).toBe(600);
  });

  it('suplentes y cuerpo técnico no cuentan tiempo', () => {
    expect(played(sub, [start], '11:40:00')).toBe(0);
    expect(played(delegate, [start], '11:40:00')).toBe(0);
  });

  it('no devuelve tiempo negativo si now es anterior al inicio', () => {
    expect(played(gk, [start], '11:20:00')).toBe(0);
  });

  it('el descanso congela el tiempo y la segunda parte lo retoma', () => {
    const events = [start, ev.half(2, '11:50:00'), ev.resume(3, '12:05:00')];

    expect(played(gk, events.slice(0, 2), '12:30:00')).toBe(1200);
    expect(played(gk, events, '12:15:00')).toBe(1200 + 600);
  });

  describe('cambios de posición', () => {
    it('pasar a suplente congela el tiempo y volver al campo lo suma', () => {
      const events = [
        start,
        ev.change(2, '11:40:00', 'df', 2, 7),
        ev.change(3, '11:50:00', 'df', 7, 2),
      ];

      expect(played(df, events.slice(0, 2), '11:45:00')).toBe(600);
      expect(played(df, events, '11:55:00')).toBe(600 + 300);
    });

    it('un suplente que entra empieza desde cero', () => {
      const events = [start, ev.change(2, '11:40:00', 'sub', 7, 4)];

      expect(played(sub, events, '11:45:00')).toBe(300);
    });

    it('pasar de una posición de campo a otra no interrumpe el tiempo', () => {
      const events = [start, ev.change(2, '11:40:00', 'df', 2, 4)];

      expect(played(df, events, '11:50:00')).toBe(1200);
    });

    it('un cambio en el descanso se aplica al reanudar', () => {
      const events = [
        start,
        ev.half(2, '11:50:00'),
        ev.change(3, '11:55:00', 'df', 2, 7),
        ev.change(4, '11:56:00', 'sub', 7, 4),
        ev.resume(5, '12:05:00'),
      ];

      expect(played(df, events, '12:15:00')).toBe(1200);
      expect(played(sub, events, '12:15:00')).toBe(600);
    });

    it('un cambio anulado no cuenta', () => {
      const events = [start, ev.change(2, '11:40:00', 'df', 2, 7), ev.void(3, '11:41:00', 2)];

      expect(played(df, events, '11:50:00')).toBe(1200);
    });
  });

  describe('expulsiones', () => {
    it('una roja congela el tiempo del jugador', () => {
      const events = [start, ev.card(2, '11:40:00', 'df', RED_CARD_ID)];

      expect(played(df, events, '12:30:00')).toBe(600);
    });

    it('una roja anulada devuelve todo el tiempo perdido', () => {
      const events = [start, ev.card(2, '11:40:00', 'df', RED_CARD_ID), ev.void(3, '11:45:00', 2)];

      expect(played(df, events, '11:48:00')).toBe(1080);
    });

    it('al anular una roja tras el descanso no cuenta el descanso', () => {
      const events = [
        start,
        ev.card(2, '11:40:00', 'df', RED_CARD_ID),
        ev.half(3, '11:50:00'),
        ev.resume(4, '12:05:00'),
        ev.void(5, '12:10:00', 2),
      ];

      expect(played(df, events, '12:20:00')).toBe(1200 + 900);
    });

    it('anulada durante el descanso, vuelve a contar al reanudar', () => {
      const events = [
        start,
        ev.card(2, '11:40:00', 'df', RED_CARD_ID),
        ev.half(3, '11:50:00'),
        ev.void(4, '11:55:00', 2),
        ev.resume(5, '12:05:00'),
      ];

      expect(played(df, events, '11:58:00')).toBe(1200);
      expect(played(df, events, '12:15:00')).toBe(1200 + 600);
    });

    it('una roja a un suplente no genera tiempo al anularla', () => {
      const events = [start, ev.card(2, '11:40:00', 'sub', RED_CARD_ID), ev.void(3, '11:45:00', 2)];

      expect(played(sub, events, '11:50:00')).toBe(0);
    });
  });

  it('el final del partido congela el tiempo', () => {
    const events = [start, ev.end(2, '12:00:00')];

    expect(played(gk, events, '12:30:00')).toBe(1800);
  });

  it('ignora otros jugadores y otros partidos', () => {
    const events = [
      start,
      ev.change(2, '11:35:00', 'gk', 1, 7),
      ev.start(3, '10:00:00', 2),
      ev.card(4, '11:36:00', 'df', RED_CARD_ID, 2),
    ];

    expect(played(df, events, '11:40:00')).toBe(600);
  });

  it('no depende del orden en que vienen los eventos', () => {
    const events = [ev.resume(3, '12:05:00'), ev.half(2, '11:50:00'), start];

    expect(played(gk, events, '12:15:00')).toBe(1200 + 600);
  });
});

describe('formatClock', () => {
  it('formatea mm:ss y sigue contando pasada la hora', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(754)).toBe('12:34');
    expect(formatClock(4503)).toBe('75:03');
  });
});
