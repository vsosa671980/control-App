import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../../app.routes';
import { HttpMatchRepository } from '../../data/http-match-repository';
import { MatchesStore } from '../../state/matches-store';
import { FakePlayerRepository } from '../../../players/domains/testing/fake-player-repository';
import { PlayerRepository } from '../../../players/domains/player-repository';
import { MatchTemplateRepository } from '../../../match-templates/domains/match-template-repository';
import { FakeMatchTemplateRepository } from '../../../match-templates/domains/testing/fake-match-template-repository';
import { clearMatchSession, FakeMatchApi, seedMatchSession } from './match-test-helpers';
import { TeamsApi } from '../../../../core/teams/teams-api';
import { AuthApi } from '../../../../core/auth/auth-api';
import { of } from 'rxjs';

describe('Rutas de partidos', () => {
  afterEach(() => clearMatchSession());

  it('abre el alta y muestra el partido creado al volver al listado', async () => {
    seedMatchSession();
    TestBed.configureTestingModule({
      providers: [
        { provide: HttpMatchRepository, useFactory: () => new FakeMatchApi() },
        { provide: PlayerRepository, useFactory: () => new FakePlayerRepository() },
        { provide: MatchTemplateRepository, useFactory: () => new FakeMatchTemplateRepository() },
        { provide: TeamsApi, useValue: { getMyTeams: () => of([]) } },
        { provide: AuthApi, useValue: {} },
        provideRouter(routes),
      ],
    });
    const harness = await RouterTestingHarness.create('/equipos');
    await harness.navigateByUrl('/partidos/nuevo');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement;
    if (!page) {
      throw new Error('No se ha mostrado el formulario de partido.');
    }

    for (const [name, value] of [
      ['date', '2026-03-15T11:30'],
      ['address', 'Campo municipal'],
      ['duration', '90'],
    ]) {
      const input = page.querySelector(`[formControlName="${name}"]`) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    page
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(TestBed.inject(MatchesStore).matches()).toHaveLength(1);
    expect(harness.routeNativeElement?.textContent).toContain('Campo municipal');
    const link = harness.routeNativeElement?.querySelector<HTMLAnchorElement>('a.match-state-scheduled');
    expect(link).toBeTruthy();
    link!.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('Seleccionar convocatoria');
  });
});
