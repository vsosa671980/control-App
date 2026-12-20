import { of } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { SAMPLE_PLAYERS } from '../../../players/domains/testing/sample-players';
import { CreateMatchEvent, MatchDto, SquadPlayerDto } from '../../domains/match-repository';

const storageKey = `appcontrol.match-session.v2:${encodeURIComponent(environment.apiBaseUrl)}:987654:1`;

export function seedMatchSession(): void {
  localStorage.removeItem(storageKey);
  const token = `test.${btoa(JSON.stringify({ sub: '987654', team_id: 1 }))}.signature`;
  localStorage.setItem('appcontrol.auth', JSON.stringify({
    token,
    expiresAt: new Date(Date.now() + 3600000).toISOString(),
    teamId: 1,
    teamRole: 'owner',
    appRoles: ['user'],
  }));
}

export function clearMatchSession(): void {
  localStorage.removeItem('appcontrol.auth');
  localStorage.removeItem(storageKey);
}

export const sampleSquad: SquadPlayerDto[] = SAMPLE_PLAYERS.map((player) => ({
  playerId: Number(player.id),
  name: player.name,
  surname: player.surname,
  positionId: player.position.id,
  dorsal: player.dorsal,
  isStarter: player.position.id <= 4,
}));

export class FakeMatchApi {
  constructor(private matches: MatchDto[] = [], private squad: SquadPlayerDto[] = []) {}

  getAll() { return of([...this.matches]); }
  getSquad() { return of([...this.squad]); }
  getEvents() { return of([]); }
  create(input: { matchDate: string; address: string; durationMin: number }) {
    const match: MatchDto = {
      ...input, id: this.matches.length + 1, templateId: null,
      state: 'scheduled', score: { own: 0, opponent: 0 },
    };
    this.matches.push(match);
    return of(match);
  }
  addEvents(_matchId: number, events: CreateMatchEvent[]) {
    return of({
      events: events.map((event, index) => ({ clientUuid: event.clientUuid, id: index + 1, created: true })),
      matchState: 'in_progress' as const,
      score: { own: 0, opponent: 0 },
    });
  }
}
