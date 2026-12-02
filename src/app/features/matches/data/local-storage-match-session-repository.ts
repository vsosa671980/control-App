import { Injectable } from '@angular/core';
import { MatchSession, MatchSessionRepository } from './match-session-repository';

export const MATCH_SESSION_KEY = 'appcontrol.match-session';

function emptySession(): MatchSession {
  return { matchStates: {}, events: [], timeRecords: [] };
}

@Injectable()
export class LocalStorageMatchSessionRepository extends MatchSessionRepository {
  load(): MatchSession {
    try {
      const raw = localStorage.getItem(MATCH_SESSION_KEY);
      if (!raw) {
        return emptySession();
      }
      const data = JSON.parse(raw) as Partial<MatchSession>;
      return {
        matchStates: data.matchStates ?? {},
        events: data.events ?? [],
        timeRecords: data.timeRecords ?? [],
      };
    } catch (error) {
      console.error('No se ha podido leer el registro guardado:', error);
      return emptySession();
    }
  }

  save(session: MatchSession): void {
    try {
      localStorage.setItem(MATCH_SESSION_KEY, JSON.stringify(session));
    } catch (error) {
      console.error('No se ha podido guardar el registro:', error);
    }
  }
}
