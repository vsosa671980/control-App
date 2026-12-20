import { Observable } from 'rxjs';
import { Card } from '../../features/matches/domains/models/card';
import { Position } from '../../features/players/domains/models/position';

/** Contrato de acceso a los catálogos de solo lectura (`/api/positions`, `/api/cards`). */
export abstract class CatalogRepository {
  abstract getPositions(): Observable<Position[]>;

  abstract getCards(): Observable<Card[]>;
}
