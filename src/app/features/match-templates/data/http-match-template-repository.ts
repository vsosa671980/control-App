import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { MatchTemplate } from '../domains/models/match-template';
import {
  MatchTemplateRepository,
  SaveMatchTemplateInput,
} from '../domains/match-template-repository';
import { MatchTemplateDto, SaveMatchTemplateRequest } from './match-template-dto';

const BASE_URL = `${environment.apiBaseUrl}/match-templates`;

function toTemplate(dto: MatchTemplateDto): MatchTemplate {
  return { id: dto.id, name: dto.name, address: dto.address, durationMin: dto.durationMin };
}

function toRequest(input: SaveMatchTemplateInput): SaveMatchTemplateRequest {
  return { name: input.name, address: input.address, durationMin: input.durationMin };
}

/** Implementación real de `MatchTemplateRepository`, contra `/api/match-templates`. */
@Injectable({ providedIn: 'root' })
export class HttpMatchTemplateRepository implements MatchTemplateRepository {
  private readonly http = inject(HttpClient);

  getAll(): Observable<MatchTemplate[]> {
    return this.http
      .get<MatchTemplateDto[]>(BASE_URL)
      .pipe(map((templates) => templates.map(toTemplate)));
  }

  get(id: number): Observable<MatchTemplate> {
    return this.http.get<MatchTemplateDto>(`${BASE_URL}/${id}`).pipe(map(toTemplate));
  }

  create(input: SaveMatchTemplateInput): Observable<MatchTemplate> {
    return this.http.post<MatchTemplateDto>(BASE_URL, toRequest(input)).pipe(map(toTemplate));
  }

  update(id: number, input: SaveMatchTemplateInput): Observable<MatchTemplate> {
    return this.http
      .put<MatchTemplateDto>(`${BASE_URL}/${id}`, toRequest(input))
      .pipe(map(toTemplate));
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${BASE_URL}/${id}`);
  }
}
