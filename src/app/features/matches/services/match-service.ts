import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map, shareReplay } from 'rxjs';
import { Match } from '../domains/models/match';
import { MatchEvent } from '../domains/models/match-event';

export type MatchJson = Omit<Match, 'team'> & { teamId: number };

interface TestData {
  matches: MatchJson[];
  /** Historial de ejemplo de los partidos, con la misma forma que los eventos del registro. */
  matchEvents?: MatchEvent[];
}

@Injectable({ providedIn: 'root' })
export class MatchService {
  private readonly http = inject(HttpClient);
  /** Una sola lectura del fichero, compartida por los partidos y sus eventos de ejemplo. */
  private readonly data$ = this.http
    .get<TestData>('TestJsonData/matches.json')
    .pipe(shareReplay({ bufferSize: 1, refCount: false }));

  getMatches() {
    return this.data$.pipe(map((data) => data.matches));
  }

  /** Eventos de ejemplo; vacío si el fichero no los incluye. */
  getSampleEvents() {
    return this.data$.pipe(map((data) => data.matchEvents ?? []));
  }
}
