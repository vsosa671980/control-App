import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { routes } from '../../../../app.routes';
import { MatchService } from '../../services/match-service';
import { MatchesStore } from '../../state/matches-store';
import { InMemoryMatchSessionRepository } from '../../data/in-memory-match-session-repository';
import { MatchSessionRepository } from '../../data/match-session-repository';

describe('Rutas de partidos', () => {
  it('abre el alta y muestra el partido creado al volver al listado', async () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: MatchSessionRepository, useFactory: () => new InMemoryMatchSessionRepository() },
        provideRouter(routes),
        { provide: MatchService, useValue: { getMatches: () => of([]) } },
      ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/partidos/nuevo');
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
  });
});
