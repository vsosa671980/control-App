import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Card } from '../../features/matches/domains/models/card';
import { Position } from '../../features/players/domains/models/position';
import { CatalogRepository } from './catalog-repository';

@Injectable({ providedIn: 'root' })
export class HttpCatalogRepository implements CatalogRepository {
  private readonly http = inject(HttpClient);

  getPositions(): Observable<Position[]> {
    return this.http.get<Position[]>(`${environment.apiBaseUrl}/positions`);
  }

  getCards(): Observable<Card[]> {
    return this.http.get<Card[]>(`${environment.apiBaseUrl}/cards`);
  }
}
