import { Observable, of } from 'rxjs';
import {
  MatchTemplateRepository,
  SaveMatchTemplateInput,
} from '../match-template-repository';
import { MatchTemplate } from '../models/match-template';

export class FakeMatchTemplateRepository implements MatchTemplateRepository {
  private nextId = 100;

  constructor(private templates: MatchTemplate[] = []) {}

  getAll(): Observable<MatchTemplate[]> {
    return of(this.templates);
  }

  get(id: number): Observable<MatchTemplate> {
    const found = this.templates.find((item) => item.id === id);
    if (!found) {
      throw new Error(`Unknown template id: ${id}`);
    }
    return of(found);
  }

  create(input: SaveMatchTemplateInput): Observable<MatchTemplate> {
    const created: MatchTemplate = {
      id: this.nextId++,
      name: input.name,
      address: input.address,
      durationMin: input.durationMin,
    };
    this.templates = [...this.templates, created];
    return of(created);
  }

  update(id: number, input: SaveMatchTemplateInput): Observable<MatchTemplate> {
    const updated: MatchTemplate = {
      id,
      name: input.name,
      address: input.address,
      durationMin: input.durationMin,
    };
    this.templates = this.templates.map((item) => (item.id === id ? updated : item));
    return of(updated);
  }

  delete(id: number): Observable<void> {
    this.templates = this.templates.filter((item) => item.id !== id);
    return of(undefined);
  }
}
