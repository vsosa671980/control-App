import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AuthStore } from '../../core/auth/auth-store';
import { MatchesStore } from '../matches/state/matches-store';
import { PlayersStore } from '../players/state/players-store';
import { StatisticsPage } from './statistics-page';

describe('StatisticsPage', () => {
  it('abre la pantalla y carga los entrenamientos', async () => {
    await TestBed.configureTestingModule({
      imports: [StatisticsPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthStore,
          useValue: { isAuthenticated: () => true, token: () => 'token', teamId: () => 1 },
        },
        {
          provide: MatchesStore,
          useValue: {
            status: signal('ready'),
            matches: signal([]),
            events: signal([]),
            error: signal(''),
          },
        },
        { provide: PlayersStore, useValue: { players: signal([]) } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(StatisticsPage);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne((request) => request.url.endsWith('/trainings')).flush([]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Estadísticas');
    expect(fixture.nativeElement.textContent).toContain('Asistencia a entrenamientos');
    http.verify();
  });
});
