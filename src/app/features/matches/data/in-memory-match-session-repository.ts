import { MatchSession, MatchSessionRepository } from './match-session-repository';

/** Repositorio en memoria para tests: no toca `localStorage`. */
export class InMemoryMatchSessionRepository extends MatchSessionRepository {
  saved: MatchSession | null = null;

  constructor(private readonly initial: MatchSession | null = null) {
    super();
  }

  load(): MatchSession {
    const session = this.saved ?? this.initial;
    return session ? structuredClone(session) : { matchStates: {}, events: [], timeRecords: [] };
  }

  save(session: MatchSession): void {
    this.saved = structuredClone(session);
  }
}
