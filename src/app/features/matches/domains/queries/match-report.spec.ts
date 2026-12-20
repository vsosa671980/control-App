import { RED_CARD_ID, YELLOW_CARD_ID } from '../models/card';
import { MatchEvent } from '../models/match-event';
import { at, ev, match, player } from '../testing/fixtures';
import { buildMatchReport, finalPosition } from './match-report';

const lucas = { ...player('gk', 1), name: 'Lucas', surname: 'Martín' };
const mateo = { ...player('df', 2), name: 'Mateo', surname: 'Gil' };
const carlos = { ...player('sub', 7), name: 'Carlos', surname: 'Ruiz' };
const delegado = { ...player('del', 5), name: 'Javier', surname: 'Ortega' };
const team = [lucas, mateo, carlos, delegado];

const report = (events: MatchEvent[], now = '13:00:00') =>
  buildMatchReport(match('finished', team), events, at(now));
const texts = (events: MatchEvent[]) => report(events).timeline.map((entry) => entry.text);

describe('buildMatchReport', () => {
  const start = ev.start(1, '11:30:00');

  describe('cronología', () => {
    it('describe el inicio, el descanso, la segunda parte y el final', () => {
      const events = [
        start,
        ev.half(2, '11:50:00'),
        ev.resume(3, '12:05:00'),
        ev.end(4, '12:25:00'),
      ];

      expect(texts(events)).toEqual([
        'Inicio del partido',
        'Fin de la primera parte',
        'Inicio de la segunda parte',
        'Final del partido',
      ]);
    });

    it('recoge goles, goles del rival y tarjetas con el nombre del jugador', () => {
      const events = [
        start,
        ev.goal(2, '11:35:00', 'df'),
        ev.opponentGoal(3, '11:36:00'),
        ev.card(4, '11:37:00', 'gk', YELLOW_CARD_ID),
        ev.card(5, '11:38:00', 'df', RED_CARD_ID),
      ];

      expect(texts(events).slice(1)).toEqual([
        'Gol de Mateo Gil',
        'Gol del rival',
        'Tarjeta amarilla a Lucas Martín',
        'Tarjeta roja a Mateo Gil',
      ]);
    });

    it('ordena por tiempo aunque los eventos lleguen desordenados', () => {
      const events = [ev.end(4, '12:25:00'), ev.goal(2, '11:35:00', 'df'), start];

      expect(texts(events)).toEqual([
        'Inicio del partido',
        'Gol de Mateo Gil',
        'Final del partido',
      ]);
    });

    it('no incluye los eventos anulados ni las propias anulaciones', () => {
      const events = [
        start,
        ev.goal(2, '11:35:00', 'df'),
        ev.void(3, '11:36:00', 2),
        ev.card(4, '11:37:00', 'gk', YELLOW_CARD_ID),
      ];

      expect(texts(events)).toEqual(['Inicio del partido', 'Tarjeta amarilla a Lucas Martín']);
    });

    it('ignora los eventos de otros partidos', () => {
      const events = [start, ev.goal(2, '11:35:00', 'df', 2)];

      expect(texts(events)).toEqual(['Inicio del partido']);
    });

    it('indica el minuto de partido sin contar el descanso', () => {
      const events = [
        start,
        ev.half(2, '11:50:00'),
        ev.resume(3, '12:05:00'),
        ev.goal(4, '12:10:00', 'df'),
      ];

      const goal = report(events).timeline.at(-1);

      expect(goal?.elapsedSeconds).toBe(1200 + 300);
    });
  });

  describe('cambios', () => {
    it('empareja una salida y una entrada consecutivas como sustitución', () => {
      const events = [
        start,
        ev.change(2, '11:40:00', 'df', 2, 7),
        ev.change(3, '11:40:20', 'sub', 7, 2),
      ];

      const entries = report(events).timeline;

      expect(entries.map((entry) => entry.text)).toEqual([
        'Inicio del partido',
        'Cambio: sale Mateo Gil, entra Carlos Ruiz',
      ]);
      expect(entries[1]).toMatchObject({ kind: 'substitution', eventIds: [2, 3] });
    });

    it('la entrada puede registrarse antes que la salida', () => {
      const events = [
        start,
        ev.change(2, '11:40:00', 'sub', 7, 2),
        ev.change(3, '11:40:20', 'df', 2, 7),
      ];

      expect(texts(events)[1]).toBe('Cambio: sale Mateo Gil, entra Carlos Ruiz');
    });

    it('muestra sueltos los cambios que están a más de un minuto', () => {
      const events = [
        start,
        ev.change(2, '11:40:00', 'df', 2, 7),
        ev.change(3, '11:50:00', 'sub', 7, 2),
      ];

      expect(texts(events).slice(1)).toEqual([
        'Mateo Gil pasa de Defensa a Suplente',
        'Carlos Ruiz pasa de Suplente a Defensa',
      ]);
    });

    it('muestra el cambio entre posiciones de campo como un cambio de posición', () => {
      const events = [start, ev.change(2, '11:40:00', 'df', 2, 4)];

      const entry = report(events).timeline[1];

      expect(entry).toMatchObject({
        kind: 'position_change',
        text: 'Mateo Gil pasa de Defensa a Delantero',
      });
    });

    it('no empareja cuando hay ambigüedad (dos salidas y una entrada)', () => {
      const events = [
        start,
        ev.change(2, '11:40:00', 'df', 2, 7),
        ev.change(3, '11:40:10', 'gk', 1, 7),
        ev.change(4, '11:40:20', 'sub', 7, 2),
      ];

      const kinds = report(events).timeline.map((entry) => entry.kind);

      expect(kinds).not.toContain('substitution');
      expect(kinds.filter((kind) => kind === 'position_change')).toHaveLength(3);
    });

    it('un cambio anulado desaparece y no forma sustitución', () => {
      const events = [
        start,
        ev.change(2, '11:40:00', 'df', 2, 7),
        ev.change(3, '11:40:20', 'sub', 7, 2),
        ev.void(4, '11:41:00', 3),
      ];

      expect(texts(events)[1]).toBe('Mateo Gil pasa de Defensa a Suplente');
    });
  });

  describe('marcador y resumen', () => {
    it('calcula el marcador final sin contar los goles anulados', () => {
      const events = [
        start,
        ev.goal(2, '11:35:00', 'df'),
        ev.goal(3, '11:36:00', 'gk'),
        ev.void(4, '11:37:00', 3),
        ev.opponentGoal(5, '11:38:00'),
      ];

      expect(report(events).score).toEqual({ own: 1, opponent: 1 });
    });

    it('los minutos totales no cuentan el descanso y se congelan al final', () => {
      const events = [
        start,
        ev.half(2, '11:50:00'),
        ev.resume(3, '12:05:00'),
        ev.end(4, '12:25:00'),
      ];

      expect(report(events, '15:00:00').totalSeconds).toBe(1200 + 1200);
    });

    it('resume minutos, goles y tarjetas de cada jugador, sin cuerpo técnico', () => {
      const events = [
        start,
        ev.goal(2, '11:35:00', 'df'),
        ev.goal(3, '11:36:00', 'df'),
        ev.card(4, '11:37:00', 'gk', YELLOW_CARD_ID),
        ev.card(5, '11:40:00', 'df', RED_CARD_ID),
        ev.end(6, '12:00:00'),
      ];

      const rows = report(events).players;

      expect(rows.map((row) => row.player.id)).toEqual(['gk', 'df', 'sub']);
      expect(rows[0]).toMatchObject({ playedSeconds: 1800, yellowCards: 1, goals: 0 });
      expect(rows[1]).toMatchObject({ playedSeconds: 600, goals: 2, redCards: 1 });
      expect(rows[2]).toMatchObject({ playedSeconds: 0, startingPosition: 'Suplente' });
    });

    it('un suplente que entra suma sus minutos', () => {
      const events = [start, ev.change(2, '11:40:00', 'sub', 7, 4), ev.end(3, '12:00:00')];

      expect(report(events).players.find((row) => row.player.id === 'sub')?.playedSeconds).toBe(
        1200,
      );
    });

    it('los eventos anulados no afectan a los minutos ni a las estadísticas', () => {
      const events = [
        start,
        ev.card(2, '11:40:00', 'df', RED_CARD_ID),
        ev.void(3, '11:41:00', 2),
        ev.end(4, '12:00:00'),
      ];

      const row = report(events).players.find((item) => item.player.id === 'df');

      expect(row).toMatchObject({ playedSeconds: 1800, redCards: 0 });
    });
  });

  describe('finalPosition', () => {
    it('devuelve la posición con la que el jugador acabó el partido', () => {
      const events = [start, ev.change(2, '11:40:00', 'df', 2, 4)];

      expect(finalPosition(mateo, 1, events)).toBe('Delantero');
      expect(finalPosition(lucas, 1, events)).toBe('Portero');
    });
  });
});
