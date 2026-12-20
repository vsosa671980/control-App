import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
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
];

describe('MatchRecordPage', () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-04-19T11:30:00'));
    await setupMatchPage(matches);
  });

  afterEach(() => {
    vi.useRealTimers();
    clearMatchPageSession();
  });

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
    await setupMatchPage([{ ...matches[0], state: 'in_progress' }]);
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

  describe('descanso, goles y tarjetas', () => {
    let harness: RouterTestingHarness;
    let page: HTMLElement;

    beforeEach(async () => {
      TestBed.inject(MatchesStore).start(1);
      harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/partidos/1/registro');
      harness.detectChanges();
      page = harness.routeNativeElement as HTMLElement;
    });

    const text = (selector: string) => page.querySelector(selector)?.textContent?.trim();

    function button(label: string): HTMLButtonElement {
      const found = Array.from(page.querySelectorAll('button')).find((item) =>
        item.textContent?.trim().includes(label),
      );
      if (!found) {
        throw new Error(`No hay botón "${label}"`);
      }
      return found;
    }

    function click(label: string): void {
      button(label).click();
      harness.detectChanges();
    }

    function pick(name: string): void {
      const option = Array.from(page.querySelectorAll('.panel-player')).find((item) =>
        item.textContent?.includes(name),
      ) as HTMLButtonElement | undefined;
      if (!option) {
        throw new Error(`No hay jugador "${name}" en el panel`);
      }
      option.click();
      harness.detectChanges();
    }

    function row(name: string): HTMLElement {
      return Array.from(page.querySelectorAll('.player')).find((item) =>
        item.querySelector('.name')?.textContent?.includes(name),
      ) as HTMLElement;
    }

    function tick(ms: number): void {
      vi.advanceTimersByTime(ms);
      harness.detectChanges();
    }

    it('empieza en la 1ª parte con el marcador a cero', () => {
      expect(text('[data-test="phase"]')).toBe('1ª parte');
      expect(text('[data-test="score-own"]')).toBe('0');
      expect(text('[data-test="score-opponent"]')).toBe('0');
    });

    it('al acabar la 1ª parte se congelan cronómetro y tiempos, y al reanudar se retoman', () => {
      tick(60_000);
      click('Fin 1ª parte');
      tick(120_000);

      expect(text('[data-test="phase"]')).toBe('Descanso');
      expect(text('.match-clock')).toBe('01:00');
      expect(row('Mateo').querySelector('.player-time')?.textContent?.trim()).toBe('01:00');

      click('Empezar 2ª parte');
      tick(30_000);

      expect(text('[data-test="phase"]')).toBe('2ª parte');
      expect(text('.match-clock')).toBe('01:30');
      expect(row('Mateo').querySelector('.player-time')?.textContent?.trim()).toBe('01:30');
    });

    it('en el descanso el gol propio y el del rival están desactivados', () => {
      click('Fin 1ª parte');

      expect(button('Gol rival').disabled).toBe(true);
      expect(button('Gol').disabled).toBe(true);
      expect(button('Amarilla').disabled).toBe(false);
    });

    it('anota un gol del rival y actualiza el marcador', () => {
      click('Gol rival');
      click('Gol rival');

      expect(text('[data-test="score-opponent"]')).toBe('2');
      expect(text('[data-test="score-own"]')).toBe('0');
    });

    it('anota un gol de un jugador, suma al marcador y lo muestra en su fila', () => {
      click('Gol');
      pick('Mateo');

      expect(text('[data-test="score-own"]')).toBe('1');
      expect(row('Mateo').querySelector('[aria-label^="1 gol"]')).not.toBeNull();
      expect(page.querySelector('.panel')).toBeNull();

      click('Gol');
      pick('Mateo');

      expect(text('[data-test="score-own"]')).toBe('2');
      expect(row('Mateo').querySelector('[aria-label^="2 goles"]')?.textContent).toContain('×2');
    });

    it('el panel de gol solo ofrece a quienes están en el campo y se puede cancelar', () => {
      click('Gol');
      const names = Array.from(page.querySelectorAll('.panel-player')).map((item) =>
        item.textContent?.replace(/\s+/g, ' ').trim(),
      );

      expect(names.length).toBeGreaterThan(0);
      expect(names.some((name) => name?.includes('Javier'))).toBe(false);
      expect(names.some((name) => name?.includes('Carlos Delgado Rubio'))).toBe(false);

      click('Cancelar');

      expect(page.querySelector('.panel')).toBeNull();
      expect(text('[data-test="score-own"]')).toBe('0');
    });

    it('anota tarjetas amarillas y las muestra en el listado', () => {
      click('Amarilla');
      pick('Daniel');
      click('Amarilla');
      pick('Daniel');

      expect(row('Daniel').querySelector('[aria-label^="2 tarjetas amarillas"]')).not.toBeNull();
      expect(row('Daniel').querySelector('select')).not.toBeNull();
    });

    it('una tarjeta roja expulsa: congela el tiempo y quita el selector de posición', () => {
      tick(60_000);
      click('Roja');
      pick('Pablo');
      tick(60_000);

      expect(row('Pablo').querySelector('[aria-label^="Expulsado"]')).not.toBeNull();
      expect(row('Pablo').querySelector('select')).toBeNull();
      expect(row('Pablo').querySelector('.player-time')?.textContent?.trim()).toBe('01:00');

      click('Gol');
      const names = Array.from(page.querySelectorAll('.panel-player')).map((item) =>
        item.textContent?.trim(),
      );
      expect(names.some((name) => name?.includes('Pablo'))).toBe(false);
    });

    it('al reanudar no vuelve a contar el tiempo de un expulsado', () => {
      tick(60_000);
      click('Roja');
      pick('Pablo');
      click('Fin 1ª parte');
      click('Empezar 2ª parte');
      tick(60_000);

      expect(row('Pablo').querySelector('.player-time')?.textContent?.trim()).toBe('01:00');
      expect(row('Mateo').querySelector('.player-time')?.textContent?.trim()).toBe('02:00');
    });

    it('un cambio de posición en el descanso se aplica al reanudar', () => {
      tick(60_000);
      click('Fin 1ª parte');
      const select = row('Mateo').querySelector('select') as HTMLSelectElement;
      select.value = '7';
      select.dispatchEvent(new Event('change'));
      harness.detectChanges();
      click('Empezar 2ª parte');
      tick(60_000);

      expect(row('Mateo').querySelector('.player-time')?.textContent?.trim()).toBe('01:00');
      expect(row('Daniel').querySelector('.player-time')?.textContent?.trim()).toBe('02:00');
    });

    it('cierra el panel con Escape', () => {
      click('Roja');
      const panel = page.querySelector('.panel') as HTMLElement;
      panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      harness.detectChanges();

      expect(page.querySelector('.panel')).toBeNull();
    });
  });

  describe('anulación desde la fila del jugador', () => {
    let harness: RouterTestingHarness;
    let page: HTMLElement;

    beforeEach(async () => {
      TestBed.inject(MatchesStore).start(1);
      harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/partidos/1/registro');
      harness.detectChanges();
      page = harness.routeNativeElement as HTMLElement;
    });

    const text = (selector: string) => page.querySelector(selector)?.textContent?.trim();

    function press(label: string): void {
      const found = Array.from(page.querySelectorAll('button')).find((item) =>
        item.textContent?.trim().includes(label),
      );
      if (!found) {
        throw new Error(`No hay botón "${label}"`);
      }
      found.click();
      harness.detectChanges();
    }

    function pick(name: string): void {
      (
        Array.from(page.querySelectorAll('.panel-player')).find((item) =>
          item.textContent?.includes(name),
        ) as HTMLButtonElement
      ).click();
      harness.detectChanges();
    }

    function row(name: string): HTMLElement {
      return Array.from(page.querySelectorAll('.player')).find((item) =>
        item.querySelector('.name')?.textContent?.includes(name),
      ) as HTMLElement;
    }

    function badge(name: string, label: string): HTMLButtonElement | null {
      return row(name).querySelector(`[aria-label^="${label}"]`);
    }

    function confirmVoid(): void {
      (page.querySelector('.panel-confirm') as HTMLButtonElement).click();
      harness.detectChanges();
    }

    it('anula el gol de un jugador tras confirmarlo y baja el marcador', () => {
      press('Gol');
      pick('Mateo');
      expect(text('[data-test="score-own"]')).toBe('1');

      badge('Mateo', '1 gol')?.click();
      harness.detectChanges();

      expect(page.querySelector('.panel-title')?.textContent).toContain('¿Anular el último gol');
      expect(text('[data-test="score-own"]')).toBe('1');

      confirmVoid();

      expect(text('[data-test="score-own"]')).toBe('0');
      expect(badge('Mateo', '1 gol')).toBeNull();
      expect(page.querySelector('.panel')).toBeNull();
    });

    it('cancelar la anulación no cambia nada', () => {
      press('Gol');
      pick('Mateo');

      badge('Mateo', '1 gol')?.click();
      harness.detectChanges();
      press('Cancelar');

      expect(text('[data-test="score-own"]')).toBe('1');
      expect(badge('Mateo', '1 gol')).not.toBeNull();
    });

    it('con dos goles, anula solo el último', () => {
      press('Gol');
      pick('Mateo');
      press('Gol');
      pick('Mateo');

      badge('Mateo', '2 goles')?.click();
      harness.detectChanges();
      confirmVoid();

      expect(text('[data-test="score-own"]')).toBe('1');
      expect(badge('Mateo', '1 gol')).not.toBeNull();
    });

    it('anula una amarilla', () => {
      press('Amarilla');
      pick('Daniel');

      badge('Daniel', '1 tarjeta amarilla')?.click();
      harness.detectChanges();
      confirmVoid();

      expect(badge('Daniel', '1 tarjeta amarilla')).toBeNull();
    });

    it('anular una roja devuelve el tiempo perdido y los selectores', () => {
      vi.advanceTimersByTime(60_000);
      press('Roja');
      pick('Pablo');
      vi.advanceTimersByTime(60_000);
      harness.detectChanges();
      expect(row('Pablo').querySelector('.player-time')?.textContent?.trim()).toBe('01:00');
      expect(row('Pablo').querySelector('select')).toBeNull();

      badge('Pablo', 'Expulsado')?.click();
      harness.detectChanges();
      confirmVoid();
      vi.advanceTimersByTime(30_000);
      harness.detectChanges();

      expect(badge('Pablo', 'Expulsado')).toBeNull();
      expect(row('Pablo').querySelector('select')).not.toBeNull();
      expect(row('Pablo').querySelector('.player-time')?.textContent?.trim()).toBe('02:30');
    });

    it('anula un gol del rival desde el marcador y solo aparece si hay goles', () => {
      expect(page.querySelector('.void-button')).toBeNull();

      press('Gol rival');
      press('Gol rival');
      expect(text('[data-test="score-opponent"]')).toBe('2');

      (page.querySelector('.void-button') as HTMLButtonElement).click();
      harness.detectChanges();
      confirmVoid();

      expect(text('[data-test="score-opponent"]')).toBe('1');
    });

    it('se puede anular en el descanso y el tiempo se recupera al reanudar', () => {
      vi.advanceTimersByTime(60_000);
      press('Roja');
      pick('Pablo');
      press('Fin 1ª parte');

      badge('Pablo', 'Expulsado')?.click();
      harness.detectChanges();
      confirmVoid();
      press('Empezar 2ª parte');
      vi.advanceTimersByTime(30_000);
      harness.detectChanges();

      expect(badge('Pablo', 'Expulsado')).toBeNull();
      expect(row('Pablo').querySelector('.player-time')?.textContent?.trim()).toBe('01:30');
    });

    it('Escape cierra la confirmación sin anular', () => {
      press('Gol');
      pick('Mateo');
      badge('Mateo', '1 gol')?.click();
      harness.detectChanges();

      (page.querySelector('.panel') as HTMLElement).dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
      harness.detectChanges();

      expect(page.querySelector('.panel')).toBeNull();
      expect(text('[data-test="score-own"]')).toBe('1');
    });
  });

  describe('finalizar y deshacer cambios', () => {
    let harness: RouterTestingHarness;
    let page: HTMLElement;

    beforeEach(async () => {
      TestBed.inject(MatchesStore).start(1);
      harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/partidos/1/registro');
      harness.detectChanges();
      page = harness.routeNativeElement as HTMLElement;
    });

    function press(label: string): void {
      const found = Array.from(page.querySelectorAll('button')).find((item) =>
        item.textContent?.trim().includes(label),
      );
      if (!found) {
        throw new Error(`No hay botón "${label}"`);
      }
      found.click();
      harness.detectChanges();
    }

    function row(name: string): HTMLElement {
      return Array.from(page.querySelectorAll('.player')).find((item) =>
        item.querySelector('.name')?.textContent?.includes(name),
      ) as HTMLElement;
    }

    function move(name: string, positionId: number): void {
      const select = row(name).querySelector('select') as HTMLSelectElement;
      select.value = String(positionId);
      select.dispatchEvent(new Event('change'));
      harness.detectChanges();
    }

    const undo = (name: string) =>
      row(name).querySelector('[aria-label^="Deshacer"]') as HTMLButtonElement | null;

    it('pide confirmación antes de finalizar y cancelar no cambia nada', () => {
      press('Finalizar partido');

      expect(page.querySelector('#end-title')?.textContent).toContain('¿Finalizar el partido?');
      expect(TestBed.inject(MatchesStore).matches()[0].state).toBe('in_progress');

      press('Cancelar');

      expect(page.querySelector('.panel')).toBeNull();
      expect(TestBed.inject(MatchesStore).matches()[0].state).toBe('in_progress');
    });

    it('al confirmar finaliza el partido y abre el informe', async () => {
      const router = TestBed.inject(Router);
      press('Finalizar partido');

      (page.querySelector('.panel-confirm') as HTMLButtonElement).click();
      await vi.waitFor(() => expect(router.url).toBe('/partidos/1/informe'));
      harness.detectChanges();

      expect(TestBed.inject(MatchesStore).matches()[0].state).toBe('finished');
      expect(harness.routeNativeElement?.textContent).toContain('Informe del partido');
    });

    it('se puede finalizar desde el descanso', () => {
      press('Fin 1ª parte');
      press('Finalizar partido');

      (page.querySelector('.panel-confirm') as HTMLButtonElement).click();

      expect(TestBed.inject(MatchesStore).matches()[0].state).toBe('finished');
    });

    it('un partido finalizado ya no se puede registrar', async () => {
      TestBed.inject(MatchesStore).end(1);
      await harness.navigateByUrl('/partidos/1/registro');
      harness.detectChanges();

      expect(harness.routeNativeElement?.textContent).toContain(
        'No se ha encontrado un partido en curso',
      );
    });

    it('solo ofrece deshacer el cambio a quien ha cambiado de posición', () => {
      expect(undo('Mateo')).toBeNull();

      move('Mateo', 7);

      expect(undo('Mateo')).not.toBeNull();
      expect(undo('Daniel')).toBeNull();
    });

    it('deshacer el cambio devuelve al jugador a su posición, tras confirmarlo', () => {
      move('Mateo', 7);
      const group = () =>
        row('Mateo').closest('.group')?.querySelector('.group-title')?.textContent;
      expect(group()).toContain('Suplente');

      undo('Mateo')?.click();
      harness.detectChanges();

      expect(page.querySelector('.panel-title')?.textContent).toContain(
        '¿Anular el último cambio de posición de Mateo?',
      );
      (page.querySelector('.panel-confirm') as HTMLButtonElement).click();
      harness.detectChanges();

      expect(group()).toContain('Defensa');
      expect(undo('Mateo')).toBeNull();
    });

    it('con dos cambios, deshace primero el último', () => {
      move('Mateo', 7);
      move('Mateo', 4);

      undo('Mateo')?.click();
      harness.detectChanges();
      (page.querySelector('.panel-confirm') as HTMLButtonElement).click();
      harness.detectChanges();

      expect(row('Mateo').closest('.group')?.querySelector('.group-title')?.textContent).toContain(
        'Suplente',
      );
      expect(undo('Mateo')).not.toBeNull();
    });

    it('rechaza deshacer el cambio si el jugador ha marcado después y lo explica', () => {
      move('Carlos', 4);
      press('Gol');
      (
        Array.from(page.querySelectorAll('.panel-player')).find((item) =>
          item.textContent?.includes('Carlos'),
        ) as HTMLButtonElement
      ).click();
      harness.detectChanges();
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});

      undo('Carlos')?.click();
      harness.detectChanges();
      (page.querySelector('.panel-confirm') as HTMLButtonElement).click();
      harness.detectChanges();

      expect(page.querySelector('[role="alert"].action-error')?.textContent).toContain(
        'anula antes',
      );
      expect(row('Carlos').closest('.group')?.querySelector('.group-title')?.textContent).toContain(
        'Delantero',
      );
      log.mockRestore();
    });
  });
});
