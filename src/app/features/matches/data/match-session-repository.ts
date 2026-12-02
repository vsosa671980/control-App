import { Match } from '../domains/models/match';
import { MatchEvent } from '../domains/models/match-event';
import { MatchTimeRecord } from '../domains/models/match-time-record';

/** Datos del registro de partidos que se guardan en el dispositivo. */
export interface MatchSession {
  /** Estado de cada partido que ha cambiado respecto a los datos de origen, por `Match.id`. */
  matchStates: Record<string, Match['state']>;
  events: MatchEvent[];
  timeRecords: MatchTimeRecord[];
}

/** Contrato de persistencia local del registro; permite cambiar el almacenamiento. */
export abstract class MatchSessionRepository {
  abstract load(): MatchSession;
  abstract save(session: MatchSession): void;
}
