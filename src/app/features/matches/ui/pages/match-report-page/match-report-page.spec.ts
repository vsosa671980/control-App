import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { MatchDto } from '../../../domains/match-repository';
import { MatchesStore } from '../../../state/matches-store';
import { clearMatchPageSession, setupMatchPage } from '../testing/match-page-test-setup';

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
    state: 'scheduled',
  },
];

describe('MatchReportPage', () => {
  const t = (time: string) => new Date(`2026-04-19T${time}.000Z`);

  beforeEach(async () => setupMatchPage(matches));

  afterEach(() => clearMatchPageSession());

  /** Juega un partido completo y lo finaliza; devuelve la pantalla del informe abierta. */
  async function openReport(): Promise<HTMLElement> {
    const store = TestBed.inject(MatchesStore);
    store.start(1, t('11:30:00'));
    store.recordGoal(1, '3', t('11:35:00'));
    store.recordOpponentGoal(1, t('11:36:00'));
    store.recordCard(1, '4', 1, t('11:37:00'));
    store.changePlayerPosition(1, '3', 7, t('11:40:00'));
    store.changePlayerPosition(1, '12', 2, t('11:40:10'));
    store.pause(1, t('11:50:00'));
    store.resume(1, t('12:05:00'));
    store.recordGoal(1, '5', t('12:10:00'));
    store.end(1, t('12:30:00'));

    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/partidos/1/informe');
    harness.detectChanges();
    return harness.routeNativeElement as HTMLElement;
  }

  it('muestra el marcador final y la duración sin contar el descanso', async () => {
    const page = await openReport();

    expect(
      page.querySelector('[data-test="report-score"]')?.textContent?.replace(/\s+/g, ' '),
    ).toContain('2 – 1');
    expect(page.querySelector('.duration')?.textContent).toContain('45:00');
  });

  it('lista la cronología en orden, con el minuto de partido', async () => {
    const page = await openReport();

    const entries = Array.from(page.querySelectorAll('.entry')).map((entry) => [
      entry.querySelector('.entry-time')?.textContent?.trim(),
      entry.querySelector('.entry-text')?.textContent?.trim(),
    ]);

    expect(entries.map(([, text]) => text)).toEqual([
      'Inicio del partido',
      'Gol de Mateo Sánchez Gil',
      'Gol del rival',
      'Tarjeta amarilla a Daniel Pérez Mora',
      'Cambio: sale Mateo Sánchez Gil, entra Carlos Delgado Rubio',
      'Fin de la primera parte',
      'Inicio de la segunda parte',
      'Gol de Pablo Romero Díaz',
      'Final del partido',
    ]);
    expect(entries[1][0]).toBe('05:00');
    expect(entries[7][0]).toBe('25:00');
    expect(entries.at(-1)?.[0]).toBe('45:00');
  });

  it('resume los minutos jugados, los goles y las tarjetas de cada jugador', async () => {
    const page = await openReport();
    const row = (name: string) =>
      Array.from(page.querySelectorAll('.minutes-row')).find((item) =>
        item.querySelector('.minutes-name')?.textContent?.includes(name),
      ) as HTMLElement;

    expect(row('Mateo').querySelector('.minutes-time')?.textContent?.trim()).toBe('10:00');
    expect(row('Mateo').textContent).toContain('1 gol');
    // Entra a las 11:40:10 (10 s después del cambio de Mateo): 9:50 + 25:00.
    expect(row('Carlos').querySelector('.minutes-time')?.textContent?.trim()).toBe('34:50');
    expect(row('Daniel').textContent).toContain('1 amarilla');
    expect(row('Lucas').querySelector('.minutes-time')?.textContent?.trim()).toBe('45:00');
  });

  it('no incluye al delegado ni al entrenador en los minutos', async () => {
    const page = await openReport();

    const names = Array.from(page.querySelectorAll('.minutes-name')).map(
      (item) => item.textContent,
    );

    expect(names.some((name) => name?.includes('Javier'))).toBe(false);
    expect(names.some((name) => name?.includes('Delgado Rubio'))).toBe(true);
  });

  it('el botón de imprimir abre el diálogo de impresión', async () => {
    const page = await openReport();
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});

    (page.querySelector('.print-button') as HTMLButtonElement).click();

    expect(print).toHaveBeenCalledOnce();
    print.mockRestore();
  });

  it('avisa si el partido no existe o no está finalizado', async () => {
    const harness = await RouterTestingHarness.create();

    for (const url of ['/partidos/99/informe', '/partidos/2/informe']) {
      await harness.navigateByUrl(url);
      harness.detectChanges();
      expect(harness.routeNativeElement?.textContent).toContain(
        'No se ha encontrado un partido finalizado',
      );
      expect(harness.routeNativeElement?.querySelector('.timeline')).toBeNull();
    }
  });
});
