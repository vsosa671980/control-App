import sampleJson from '../../../../../../TestJsonData/matches.json';
import { SAMPLE_PLAYERS as INITIAL_PLAYERS } from '../../../players/domains/testing/sample-players';
import { Match } from '../models/match';
import { MatchEvent } from '../models/match-event';
import { buildMatchReport } from './match-report';

/** Valida el JSON de ejemplo real contra las reglas del dominio. */
interface SampleMatch extends Omit<Match, 'team'> {
  teamId: number;
}

interface SampleFile {
  matches: SampleMatch[];
  matchEvents: MatchEvent[];
}

const file = sampleJson as unknown as SampleFile;

function matchOf(id: number): Match {
  const found = file.matches.find((item) => item.id === id);
  if (!found) {
    throw new Error(`No hay partido ${id} en el JSON de ejemplo.`);
  }
  const { teamId, ...rest } = found;
  return { ...rest, team: { id: teamId, name: 'Equipo de prueba', players: INITIAL_PLAYERS } };
}

const reportOf = (id: number) =>
  buildMatchReport(matchOf(id), file.matchEvents, new Date('2026-12-01T00:00:00Z'));

describe('datos de ejemplo (TestJsonData/matches.json)', () => {
  it('cada evento tiene tipo, partido y marca de tiempo válidos', () => {
    for (const event of file.matchEvents) {
      expect(event.type).toBeTruthy();
      expect(file.matches.some((match) => match.id === event.matchId)).toBe(true);
      expect(Number.isNaN(Date.parse(event.timestamp))).toBe(false);
    }
  });

  it('los ids de evento son únicos por partido', () => {
    const keys = file.matchEvents.map((event) => `${event.matchId}:${event.id}`);

    expect(new Set(keys).size).toBe(keys.length);
  });

  it('los jugadores citados existen en la plantilla', () => {
    const known = new Set(INITIAL_PLAYERS.map((player) => player.id));

    for (const event of file.matchEvents) {
      if ('playerId' in event) {
        expect(known.has(event.playerId)).toBe(true);
      }
    }
  });

  it('las anulaciones apuntan a eventos del mismo partido', () => {
    for (const event of file.matchEvents) {
      if (event.type === 'void') {
        expect(
          file.matchEvents.some(
            (other) => other.matchId === event.matchId && other.id === event.targetEventId,
          ),
        ).toBe(true);
      }
    }
  });

  it('cada partido empieza por un inicio y acaba según su estado', () => {
    const lastType = { finished: 'end', half_time: 'half_time' } as const;

    for (const match of file.matches.filter((item) => item.state !== 'scheduled')) {
      const own = file.matchEvents
        .filter((event) => event.matchId === match.id)
        .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp) || a.id - b.id);

      expect(own[0].type).toBe('start');
      expect(own.at(-1)?.type).toBe(lastType[match.state as keyof typeof lastType]);
    }
  });

  it('el partido programado no tiene eventos', () => {
    const scheduled = file.matches.filter((match) => match.state === 'scheduled');

    for (const match of scheduled) {
      expect(file.matchEvents.some((event) => event.matchId === match.id)).toBe(false);
    }
  });

  it.each([
    [1, { own: 3, opponent: 1 }],
    [2, { own: 2, opponent: 3 }],
    [3, { own: 1, opponent: 1 }],
  ])('el informe del partido %i da el marcador esperado', (id, score) => {
    expect(reportOf(id).score).toEqual(score);
  });

  it('el partido 1 no cuenta el gol anulado y muestra el cambio y la tarjeta', () => {
    const texts = reportOf(1).timeline.map((entry) => entry.text);

    expect(texts).toContain('Tarjeta amarilla a Daniel Pérez Mora');
    expect(texts.some((text) => text.startsWith('Cambio: sale Pablo'))).toBe(true);
    expect(texts.filter((text) => text.startsWith('Gol de Iván'))).toHaveLength(1);
  });

  it('el partido 2 recoge la roja y deja al expulsado con menos minutos que el resto', () => {
    const report = reportOf(2);
    const mateo = report.players.find((row) => row.player.id === '3');
    const lucas = report.players.find((row) => row.player.id === '1');

    expect(mateo?.redCards).toBe(1);
    expect(mateo?.playedSeconds).toBeLessThan(lucas?.playedSeconds ?? 0);
    expect(report.timeline.map((entry) => entry.text)).toContain(
      'Tarjeta roja a Mateo Sánchez Gil',
    );
  });

  it('el partido 4, en descanso, termina en el descanso y recoge el cambio de posición', () => {
    const texts = reportOf(4).timeline.map((entry) => entry.text);

    expect(texts.at(-1)).toBe('Fin de la primera parte');
    expect(texts).toContain('Álvaro Torres Vega pasa de Centrocampista a Delantero');
  });
});
