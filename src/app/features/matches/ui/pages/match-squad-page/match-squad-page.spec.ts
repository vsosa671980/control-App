import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../../../app.routes';
import { MatchDto, SquadPlayerDto } from '../../../domains/match-repository';
import { HttpMatchRepository } from '../../../data/http-match-repository';
import { MatchesStore } from '../../../state/matches-store';
import { FakePlayerRepository } from '../../../../players/domains/testing/fake-player-repository';
import { PlayerRepository } from '../../../../players/domains/player-repository';
import { clearMatchSession, FakeMatchApi, sampleSquad, seedMatchSession } from '../match-test-helpers';

const matches: MatchDto[] = [
  {
    id: 1,
    matchDate: '2026-04-19T11:30:00',
    address: 'Campo A',
    durationMin: 60,
    templateId: null,
    score: { own: 0, opponent: 0 },
    state: 'scheduled',
  },
  {
    id: 2,
    matchDate: '2026-04-12T11:30:00',
    address: 'Campo B',
    durationMin: 60,
    templateId: null,
    score: { own: 0, opponent: 0 },
    state: 'finished',
  },
];

describe('MatchSquadPage', () => {
  let squad: SquadPlayerDto[];

  beforeEach(() => {
    seedMatchSession();
    squad = [...sampleSquad];
    harness = undefined;
    TestBed.configureTestingModule({
      providers: [
        { provide: HttpMatchRepository, useFactory: () => new FakeMatchApi([...matches], squad) },
        { provide: PlayerRepository, useFactory: () => new FakePlayerRepository() },
        provideRouter(routes),
      ],
    });
  });

  afterEach(() => clearMatchSession());

  let harness: RouterTestingHarness | undefined;

  async function open(url: string): Promise<HTMLElement> {
    harness ??= await RouterTestingHarness.create('/equipos');
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    harness.detectChanges();
    return harness.routeNativeElement as HTMLElement;
  }

  function groupByTitle(page: HTMLElement, title: string): Element | undefined {
    return Array.from(page.querySelectorAll('.group')).find(
      (group) => group.querySelector('.group-title')?.textContent?.trim() === title,
    );
  }

  it('agrupa los jugadores por posición, con delegado y entrenador al final', async () => {
    const page = await open('/partidos/1/convocatoria');

    const titles = Array.from(page.querySelectorAll('.group-title')).map((el) =>
      el.textContent?.trim(),
    );
    expect(titles).toEqual([
      'Portero',
      'Defensa',
      'Centrocampista',
      'Delantero',
      'Suplente',
      'Delegado',
      'Entrenador',
    ]);
  });

  it('marca con icono de registro a quien juega y sin icono a delegado y entrenador', async () => {
    const page = await open('/partidos/1/convocatoria');

    for (const title of ['Portero', 'Defensa', 'Centrocampista', 'Delantero']) {
      const rows = Array.from(groupByTitle(page, title)?.querySelectorAll('.player') ?? []);
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        expect(row.querySelector('[aria-label="Registrando tiempo"]')).not.toBeNull();
      }
    }
    for (const title of ['Delegado', 'Entrenador']) {
      expect(groupByTitle(page, title)?.querySelector('.player-state')).toBeNull();
    }
    const bench = groupByTitle(page, 'Suplente');
    expect(bench?.querySelectorAll('[aria-label="En el banquillo"]').length).toBe(
      bench?.querySelectorAll('.player').length,
    );
  });

  it('muestra el icono de banquillo a los suplentes', async () => {
    squad.push({ playerId: 14, name: 'Nuevo', surname: 'Suplente', positionId: 4, dorsal: 14, isStarter: false });
    const page = await open('/partidos/1/convocatoria');

    const group = groupByTitle(page, 'Suplente');
    expect(group).toBeDefined();
    expect(group?.textContent).toContain('Nuevo Suplente');
    expect(group?.querySelector('[aria-label="En el banquillo"]')).not.toBeNull();
    expect(group?.querySelector('[aria-label="Registrando tiempo"]')).toBeNull();
  });

  it('avisa si el partido no existe o ya no está programado', async () => {
    for (const url of ['/partidos/99/convocatoria', '/partidos/2/convocatoria']) {
      const page = await open(url);
      expect(page.textContent).toContain('No se ha encontrado un partido programado');
      expect(page.querySelector('.group')).toBeNull();
    }
  });

  it('abre la pantalla de alineación sin iniciar el partido', async () => {
    const page = await open('/partidos/1/convocatoria');

    (page.querySelector('button.start') as HTMLButtonElement).click();
    await harness?.fixture.whenStable();
    harness?.detectChanges();

    expect(TestBed.inject(MatchesStore).matches()[0].state).toBe('scheduled');
    expect(TestBed.inject(Router).url).toBe('/partidos/1/alineacion');
  });
});
