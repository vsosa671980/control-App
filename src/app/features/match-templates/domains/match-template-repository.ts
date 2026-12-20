import { Observable } from 'rxjs';
import { MatchTemplate } from './models/match-template';

export interface SaveMatchTemplateInput {
  name: string;
  address: string | null;
  durationMin: number;
}

/** Contrato de acceso a las plantillas de partido del equipo actual (`/api/match-templates`). */
export abstract class MatchTemplateRepository {
  abstract getAll(): Observable<MatchTemplate[]>;

  abstract get(id: number): Observable<MatchTemplate>;

  abstract create(input: SaveMatchTemplateInput): Observable<MatchTemplate>;

  abstract update(id: number, input: SaveMatchTemplateInput): Observable<MatchTemplate>;

  /** Los partidos ya creados a partir de la plantilla se conservan (su templateId pasa a null). */
  abstract delete(id: number): Observable<void>;
}
