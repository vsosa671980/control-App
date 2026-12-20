import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { NEVER, of } from 'rxjs';
import { routes } from '../../../../../app.routes';
import { environment } from '../../../../../../environments/environment';
import { PlayerRepository } from '../../../../players/domains/player-repository';
import { FakePlayerRepository } from '../../../../players/domains/testing/fake-player-repository';
import { SAMPLE_PLAYERS } from '../../../../players/domains/testing/sample-players';
import { HttpMatchRepository } from '../../../data/http-match-repository';
import { MatchDto } from '../../../domains/match-repository';
import { MatchesStore } from '../../../state/matches-store';

const storageKey = `appcontrol.match-session.v2:${encodeURIComponent(environment.apiBaseUrl)}:1:1`;

export function clearMatchPageSession(): void {
  localStorage.removeItem(storageKey);
  localStorage.removeItem('appcontrol.auth');
}

export async function setupMatchPage(matches: MatchDto[]): Promise<void> {
  clearMatchPageSession();
  const token = `test.${btoa(JSON.stringify({ sub: '1', team_id: 1 }))}.signature`;
  localStorage.setItem(
    'appcontrol.auth',
    JSON.stringify({
      token,
      expiresAt: '2099-01-01T00:00:00.000Z',
      teamId: 1,
      teamRole: 'owner',
      appRoles: ['user'],
    }),
  );
  const squad = SAMPLE_PLAYERS.map((player) => ({
    playerId: Number(player.id),
    name: player.name,
    surname: player.surname,
    positionId: player.position.id,
    dorsal: player.dorsal,
    isStarter: player.position.id !== 7,
  }));
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      { provide: PlayerRepository, useFactory: () => new FakePlayerRepository() },
      {
        provide: HttpMatchRepository,
        useValue: {
          getAll: () => of(matches),
          getSquad: () => of(squad),
          getEvents: () => of([]),
          // Keep writes pending so page tests exercise the local offline state.
          addEvents: () => NEVER,
        },
      },
    ],
  });
  // These page tests start after the user has left the team selector.
  await TestBed.inject(Router).navigateByUrl('/equipos');
  const store = TestBed.inject(MatchesStore);
  TestBed.tick();
  await Promise.resolve();
  await Promise.resolve();
  if (store.status() !== 'ready') {
    throw new Error('No se han cargado los partidos de prueba.');
  }
}
