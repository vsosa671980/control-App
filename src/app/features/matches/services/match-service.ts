import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { Match } from '../domains/models/match';

export type MatchJson = Omit<Match, 'team'> & { teamId: number };

interface TestData {
  matches: MatchJson[];
}

@Injectable({ providedIn: 'root' })
export class MatchService {
  private readonly http = inject(HttpClient);

  getMatches() {
    return this.http.get<TestData>('TestJsonData/matches.json').pipe(map((data) => data.matches));
  }
}
