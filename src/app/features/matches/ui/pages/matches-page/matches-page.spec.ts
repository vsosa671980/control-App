import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HttpMatchRepository } from '../../../data/http-match-repository';
import { MatchesStore } from '../../../state/matches-store';
import { MatchesPage } from './matches-page';
import { FakePlayerRepository } from '../../../../players/domains/testing/fake-player-repository';
import { PlayerRepository } from '../../../../players/domains/player-repository';
import { clearMatchSession, FakeMatchApi, seedMatchSession } from '../match-test-helpers';

describe('MatchesPage', () => {
  beforeEach(async () => {
    seedMatchSession();
    await TestBed.configureTestingModule({
      imports: [MatchesPage],
      providers: [
        { provide: HttpMatchRepository, useFactory: () => new FakeMatchApi() },
        { provide: PlayerRepository, useFactory: () => new FakePlayerRepository() },
        provideRouter([]),
      ],
    }).compileComponents();
  });

  afterEach(() => clearMatchSession());

  it('muestra los cinco partidos más recientes en orden descendente', async () => {
    const fixture = TestBed.createComponent(MatchesPage);
    fixture.detectChanges();
    await fixture.whenStable();
    const store = TestBed.inject(MatchesStore);
    for (const day of [2, 6, 1, 5, 3, 4]) {
      await store.add(`2026-03-0${day}T12:00`, `Campo ${day}`, 90);
    }

    fixture.detectChanges();

    const rows = Array.from(
      fixture.nativeElement.querySelectorAll('.match') as NodeListOf<HTMLElement>,
    );
    expect(rows).toHaveLength(5);
    expect(rows.map((row) => row.querySelector('time')?.getAttribute('datetime'))).toEqual(
      [6, 5, 4, 3, 2].map((day) => new Date(`2026-03-0${day}T12:00`).toISOString()),
    );
  });

  it('busca todos los partidos de un día y permite limpiar el filtro', async () => {
    const fixture = TestBed.createComponent(MatchesPage);
    fixture.detectChanges();
    await fixture.whenStable();
    const store = TestBed.inject(MatchesStore);
    for (let hour = 8; hour < 14; hour++) {
      await store.add(
        `2026-03-02T${hour.toString().padStart(2, '0')}:00`,
        'Campo',
        90,
      );
    }
    await store.add('2026-03-03T12:00', 'Otro campo', 90);

    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('#match-date') as HTMLInputElement;
    input.value = '2026-03-02';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.match')).toHaveLength(6);
    expect(fixture.nativeElement.textContent).not.toContain('Otro campo');

    input.value = '2026-03-04';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No hay partidos para esta fecha.');

    (fixture.nativeElement.querySelector('.search button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(input.value).toBe('');
    expect(fixture.nativeElement.querySelectorAll('.match')).toHaveLength(5);
  });

  it('busca por fecha local aunque el partido esté guardado con zona UTC', async () => {
    const fixture = TestBed.createComponent(MatchesPage);
    fixture.detectChanges();
    await fixture.whenStable();
    const store = TestBed.inject(MatchesStore);
    await store.add(new Date(2026, 2, 2, 0, 30).toISOString(), 'Campo local', 90);

    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('#match-date') as HTMLInputElement;
    input.value = '2026-03-02';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.match')).toHaveLength(1);
    expect(fixture.nativeElement.textContent).toContain('Campo local');
  });

  it('muestra un icono y una etiqueta según el estado del partido', async () => {
    TestBed.resetTestingModule();
    const states = ['scheduled', 'in_progress', 'half_time', 'finished'] as const;
    const matches = states.map((state, index) => ({
      id: index + 1,
      matchDate: `2026-03-0${index + 1}T12:00`,
      address: `Campo ${index + 1}`,
      durationMin: 60,
      templateId: null,
      score: { own: 0, opponent: 0 },
      state,
    }));
    TestBed.configureTestingModule({
      imports: [MatchesPage],
      providers: [
        { provide: HttpMatchRepository, useFactory: () => new FakeMatchApi(matches) },
        { provide: PlayerRepository, useFactory: () => new FakePlayerRepository() },
        provideRouter([]),
      ],
    });

    const fixture = TestBed.createComponent(MatchesPage);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => expect(TestBed.inject(MatchesStore).status()).toBe('ready'));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('.match-state .state-icon')).toHaveLength(4);
    expect(root.querySelector('.match-state-scheduled')?.textContent).toContain('Programado');
    expect(root.querySelector('.match-state-in-progress')?.textContent).toContain('Registrando');
    expect(root.querySelector('.match-state-half-time')?.textContent).toContain('Descanso');
    expect(root.querySelector('.match-state-finished')?.textContent).toContain('Finalizado');

    const buttons = root.querySelectorAll('a.match-state-scheduled');
    expect(buttons).toHaveLength(1);
    expect(buttons[0].getAttribute('aria-label')).toBe('Empezar registro del partido');

    expect(root.querySelector('a.match-state-in-progress')?.getAttribute('href')).toBe(
      '/partidos/2/registro',
    );
    expect(root.querySelector('a.match-state-half-time')?.getAttribute('href')).toBe(
      '/partidos/3/registro',
    );

    expect(root.querySelector('a.match-state-finished')?.getAttribute('href')).toBe(
      '/partidos/4/informe',
    );

    const links = Array.from(root.querySelectorAll('a.match-link'));
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/partidos/1/convocatoria']);
  });
});
