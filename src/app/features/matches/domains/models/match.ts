import { Team } from '../../../teams/domains/models/team';

export interface Match {
  id: number;
  /** Fecha y hora de inicio en formato ISO 8601 (por ejemplo, 2026-03-15T11:30:00). */
  date: string;
  /** Lugar donde se juega el partido. */
  address: string;
  /** Duración prevista del partido en minutos. */
  duration: number;
  /** Equipo que participa en el partido. */
  team: Team;

  state: 'scheduled' | 'in_progress' | 'finished' | 'half_time';
}
