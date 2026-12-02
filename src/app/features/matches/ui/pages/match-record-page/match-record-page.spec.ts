import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { routes } from '../../../../../app.routes';
import { PlayersStore } from '../../../../players/state/players-store';
import { InMemoryMatchSessionRepository } from '../../../data/in-memory-match-session-repository';
import { MatchSessionRepository } from '../../../data/match-session-repository';
import { MatchJson, MatchService } from '../../../services/match-service';
import { MatchesStore } from '../../../state/matches-store';

const matches: MatchJson[] = [
  {
    id: 1,
    date: '2026-04-19T11:30:00',
    address: 'Campo A',
    duration: 60,
    teamId: 1,
    state: 'scheduled',
  },
];

describe('MatchRecordPage', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-04-19T11:30:00'));
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: MatchService, useValue: { getMatches: () => of(matches) } },
        {
          provide: MatchSessionRepository,
          useValue: {
            load: () => ({ matchStates: {}, events: [], timeRecords: [] }),
            save: () => {},
          },
        },
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  function groupByTitle(page: HTMLElement, title: string): Element | undefined {
    return Array.from(page.querySelectorAll('.group')).find(
      (group) => group.querySelector('.group-title')?.textContent?.trim() === title,
    );
  }

  it('muestra el tiempo de cada jugador y lo actualiza cada segundo', async () => {
    TestBed.inject(MatchesStore).start(1);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/partidos/1/registro');
    const page = harness.routeNativeElement as HTMLElement;

    const goalkeeper = () => groupByTitle(page, 'Portero')?.querySelector('.player-time');
    harness.detectChanges();
    expect(goalkeeper()?.textContent?.trim()).toBe('00:00');
    expect(page.querySelector('.match-clock')?.textContent?.trim()).toBe('00:00');

    vi.advanceTimersByTime(65_000);
    harness.detectChanges();

    expect(goalkeeper()?.textContent?.trim()).toBe('01:05');
    expect(page.querySelector('.match-clock')?.textContent?.trim()).toBe('01:05');
    expect(goalkeeper()?.getAttribute('aria-label')).toBe('Tiempo de juego: 1 minutos 5 segundos');
  });

  it('muestra 00:00 a los suplentes y nada a delegado y entrenador', async () => {
    TestBed.inject(PlayersStore).add('Nuevo', 'Suplente', 7, 14);
    TestBed.inject(MatchesStore).start(1);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/partidos/1/registro');
    const page = harness.routeNativeElement as HTMLElement;

    vi.advanceTimersByTime(30_000);
    harness.detectChanges();

    expect(groupByTitle(page, 'Suplente')?.querySelector('.player-time')?.textContent?.trim()).toBe(
      '00:00',
    );
    expect(groupByTitle(page, 'Delegado')?.querySelector('.player-time')).toBeNull();
    expect(groupByTitle(page, 'Entrenador')?.querySelector('.player-time')).toBeNull();
  });

  it('avisa si el partido no está en curso', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/partidos/1/registro');
    harness.detectChanges();

    expect(harness.routeNativeElement?.textContent).toContain(
      'No se ha encontrado un partido en curso',
    );
    expect(harness.routeNativeElement?.querySelector('.group')).toBeNull();
  });

  it('avisa si el partido figura en curso pero no tiene registro de inicio', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        {
          provide: MatchService,
          useValue: { getMatches: () => of([{ ...matches[0], state: 'in_progress' }]) },
        },
        { provide: MatchSessionRepository, useFactory: () => new InMemoryMatchSessionRepository() },
      ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/partidos/1/registro');
    harness.detectChanges();
    const page = harness.routeNativeElement as HTMLElement;

    expect(page.textContent).toContain('no tiene registro de inicio');
    expect(page.querySelector('.match-clock')).toBeNull();
    expect(page.querySelector('.player-time')).toBeNull();
  });

  describe('cambio de posición', () => {
    async function open(): Promise<{ harness: RouterTestingHarness; page: HTMLElement }> {
      TestBed.inject(MatchesStore).start(1);
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/partidos/1/registro');
      harness.detectChanges();
      return { harness, page: harness.routeNativeElement as HTMLElement };
    }

    function row(page: HTMLElement, name: string): HTMLElement {
      const found = Array.from(page.querySelectorAll('.player')).find((item) =>
        item.querySelector('.name')?.textContent?.includes(name),
      );
      if (!found) {
        throw new Error(`No hay fila para ${name}`);
      }
      return found as HTMLElement;
    }

    function choose(harness: RouterTestingHarness, name: string, positionId: number): void {
      const select = row(harness.routeNativeElement as HTMLElement, name).querySelector(
        'select',
      ) as HTMLSelectElement;
      select.value = String(positionId);
      select.dispatchEvent(new Event('change'));
      harness.detectChanges();
    }

    const timeOf = (page: HTMLElement, name: string) =>
      row(page, name).querySelector('.player-time')?.textContent?.trim();

    it('al pasar a suplente se congela el tiempo y se mueve al grupo Suplente', async () => {
      const { harness, page } = await open();
      vi.advanceTimersByTime(60_000);
      harness.detectChanges();
      expect(timeOf(page, 'Mateo')).toBe('01:00');

      choose(harness, 'Mateo', 7);
      vi.advanceTimersByTime(30_000);
      harness.detectChanges();

      expect(timeOf(page, 'Mateo')).toBe('01:00');
      expect(
        row(page, 'Mateo').closest('.group')?.querySelector('.group-title')?.textContent,
      ).toContain('Suplente');
      expect((row(page, 'Mateo').querySelector('select') as HTMLSelectElement).value).toBe('7');
    });

    it('al pasar un suplente al campo empieza a contar y al volver suma lo acumulado', async () => {
      const { harness, page } = await open();
      vi.advanceTimersByTime(60_000);
      harness.detectChanges();
      expect(timeOf(page, 'Mateo')).toBe('01:00');
      choose(harness, 'Mateo', 7);
      vi.advanceTimersByTime(60_000);
      harness.detectChanges();

      choose(harness, 'Mateo', 2);
      vi.advanceTimersByTime(30_000);
      harness.detectChanges();

      expect(timeOf(page, 'Mateo')).toBe('01:30');
    });

    it('un suplente que entra por primera vez empieza desde cero', async () => {
      const { harness, page } = await open();
      vi.advanceTimersByTime(60_000);
      harness.detectChanges();
      const bench = Array.from(page.querySelectorAll('.group'))
        .find((group) => group.querySelector('.group-title')?.textContent?.includes('Suplente'))
        ?.querySelector('.name')?.textContent;
      expect(bench).toBeTruthy();

      choose(harness, 'Carlos Delgado Rubio'.slice(0, 6), 4);
      vi.advanceTimersByTime(10_000);
      harness.detectChanges();

      const moved = Array.from(page.querySelectorAll('.group'))
        .find((group) => group.querySelector('.group-title')?.textContent?.includes('Delantero'))
        ?.querySelectorAll('.player-time');
      expect(Array.from(moved ?? []).map((el) => el.textContent?.trim())).toContain('00:10');
    });

    it('no ofrece cambiar la posición de delegado ni de entrenador', async () => {
      const { page } = await open();

      for (const title of ['Delegado', 'Entrenador']) {
        const group = Array.from(page.querySelectorAll('.group')).find((item) =>
          item.querySelector('.group-title')?.textContent?.includes(title),
        );
        expect(group?.querySelector('select')).toBeNull();
      }
    });

    it('el selector solo ofrece posiciones de juego y banquillo', async () => {
      const { page } = await open();

      const options = Array.from(row(page, 'Mateo').querySelectorAll('option')).map((o) =>
        o.textContent?.trim(),
      );
      expect(options).toEqual(['Portero', 'Defensa', 'Centrocampista', 'Delantero', 'Suplente']);
    });
  });
});
