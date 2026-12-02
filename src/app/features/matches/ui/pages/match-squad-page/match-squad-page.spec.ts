import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { routes } from '../../../../../app.routes';
import { PlayersStore } from '../../../../players/state/players-store';
import { MatchJson, MatchService } from '../../../services/match-service';
import { MatchesStore } from '../../../state/matches-store';
import { InMemoryMatchSessionRepository } from '../../../data/in-memory-match-session-repository';
import { MatchSessionRepository } from '../../../data/match-session-repository';

const matches: MatchJson[] = [
  {
    id: 1,
    date: '2026-04-19T11:30:00',
    address: 'Campo A',
    duration: 60,
    teamId: 1,
    state: 'scheduled',
  },
  {
    id: 2,
    date: '2026-04-12T11:30:00',
    address: 'Campo B',
    duration: 60,
    teamId: 1,
    state: 'finished',
  },
];

describe('MatchSquadPage', () => {
  beforeEach(() => {
    harness = undefined;
    TestBed.configureTestingModule({
      providers: [
        { provide: MatchSessionRepository, useFactory: () => new InMemoryMatchSessionRepository() },
        provideRouter(routes),
        { provide: MatchService, useValue: { getMatches: () => of(matches) } },
      ],
    });
  });

  let harness: RouterTestingHarness | undefined;

  async function open(url: string): Promise<HTMLElement> {
    harness ??= await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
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
    TestBed.inject(PlayersStore).add('Nuevo', 'Suplente', 7, 14);
    const page = await open('/partidos/1/convocatoria');

    const group = groupByTitle(page, 'Suplente');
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

  it('inicia el partido y abre la pantalla de registro', async () => {
    const page = await open('/partidos/1/convocatoria');

    (page.querySelector('button.start') as HTMLButtonElement).click();
    await harness?.fixture.whenStable();
    harness?.detectChanges();

    expect(TestBed.inject(MatchesStore).matches()[0].state).toBe('in_progress');
    expect(TestBed.inject(Router).url).toBe('/partidos/1/registro');
    expect(harness?.routeNativeElement?.textContent).toContain('Registro del partido');
  });
});
