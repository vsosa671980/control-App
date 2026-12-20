import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { HttpMatchRepository } from './http-match-repository';

describe('HttpMatchRepository', () => {
  let repository: HttpMatchRepository;
  let http: HttpTestingController;
  const url = `${environment.apiBaseUrl}/matches`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    repository = TestBed.inject(HttpMatchRepository);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('uses the backend contracts for listing, creating and squad replacement', () => {
    repository.getAll().subscribe();
    http.expectOne(url).flush([]);
    const input = { matchDate: '2026-01-01T10:00:00Z', address: 'Campo', durationMin: 60 };
    repository.create(input).subscribe();
    const create = http.expectOne(url);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(input);
    create.flush({ id: 1 });
    repository.getSquad(1).subscribe();
    http.expectOne(`${url}/1/squad`).flush([]);
    repository.replaceSquad(1, [{ playerId: 2, isStarter: true, positionId: 3 }]).subscribe();
    const squad = http.expectOne(`${url}/1/squad`);
    expect(squad.request.method).toBe('PUT');
    expect(squad.request.body).toEqual({ players: [{ playerId: 2, isStarter: true, positionId: 3 }] });
    squad.flush([]);
  });

  it('requests the complete event history and sends event batches unchanged', () => {
    repository.getEvents(1).subscribe();
    const history = http.expectOne((request) => request.url === `${url}/1/events`);
    expect(history.request.params.get('active')).toBe('false');
    history.flush([]);
    const events = [{ clientUuid: 'uuid', type: 'start', eventTime: '2026-01-01T10:00:00Z' }];
    repository.addEvents(1, events).subscribe();
    const request = http.expectOne(`${url}/1/events`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ events });
    request.flush({ events: [], matchState: 'in_progress', score: { own: 0, opponent: 0 } });
  });
});
