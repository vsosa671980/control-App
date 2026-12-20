import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AuthStore } from '../auth/auth-store';
import {
  clearAuthenticatedSession,
  seedAuthenticatedSession,
} from '../auth/testing/seed-auth-session';
import { CatalogRepository } from './catalog-repository';
import { CatalogsStore } from './catalogs-store';
import { HttpCatalogRepository } from './http-catalog-repository';

describe('CatalogsStore', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.removeItem('appcontrol.catalogs');
    seedAuthenticatedSession();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CatalogRepository, useClass: HttpCatalogRepository },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    localStorage.removeItem('appcontrol.catalogs');
    clearAuthenticatedSession();
    http.verify();
  });

  it('carga posiciones y tarjetas desde el backend cuando hay sesión', () => {
    const store = TestBed.inject(CatalogsStore);

    http.expectOne(`${environment.apiBaseUrl}/positions`).flush([
      { id: 1, name: 'Portero', playsOnField: true, changeable: true },
      { id: 7, name: 'Suplente', playsOnField: false, changeable: true },
    ]);
    http.expectOne(`${environment.apiBaseUrl}/cards`).flush([
      { id: 1, description: 'Amarilla' },
      { id: 2, description: 'Roja' },
    ]);

    expect(store.status()).toBe('ready');
    expect(store.positions()).toHaveLength(2);
    expect(store.cards()).toHaveLength(2);
  });

  it('carga tras iniciar sesión e invalida respuestas al cambiar de equipo', () => {
    clearAuthenticatedSession();
    const store = TestBed.inject(CatalogsStore);
    const auth = TestBed.inject(AuthStore);
    expect(store.positions()).toEqual([]);
    auth.save({ token: 'a', teamId: 1, teamRole: 'owner', appRoles: [], expiresAt: '2099-01-01' });
    TestBed.tick();
    const oldPositions = http.expectOne(`${environment.apiBaseUrl}/positions`);
    const oldCards = http.expectOne(`${environment.apiBaseUrl}/cards`);
    auth.save({ token: 'b', teamId: 2, teamRole: 'owner', appRoles: [], expiresAt: '2099-01-01' });
    expect(store.positions()).toEqual([]);
    TestBed.tick();
    expect(oldPositions.cancelled).toBe(true);
    expect(oldCards.cancelled).toBe(true);
    http
      .expectOne(`${environment.apiBaseUrl}/positions`)
      .flush([{ id: 21, name: 'Líbero', playsOnField: true, changeable: true }]);
    http.expectOne(`${environment.apiBaseUrl}/cards`).flush([]);
    expect(store.positions()[0].id).toBe(21);
    auth.clear();
    expect(store.positions()).toEqual([]);
  });

  it('separa errores, acepta listas vacías y no confía en caché anterior', () => {
    localStorage.setItem(
      'appcontrol.catalogs',
      JSON.stringify({ positions: [{ id: 1, name: 'Falsa' }], cards: [] }),
    );
    const store = TestBed.inject(CatalogsStore);
    expect(store.positions()).toEqual([]);
    http.expectOne(`${environment.apiBaseUrl}/positions`).flush([]);
    http
      .expectOne(`${environment.apiBaseUrl}/cards`)
      .flush(null, { status: 503, statusText: 'Offline' });
    expect(store.positionsStatus()).toBe('ready');
    expect(store.cardsStatus()).toBe('error');
    expect(store.positions()).toEqual([]);
    store.load();
    http.expectOne(`${environment.apiBaseUrl}/positions`).flush([{ id: 9, name: 'Incompleta' }]);
    http.expectOne(`${environment.apiBaseUrl}/cards`).flush([]);
    expect(store.positionsStatus()).toBe('error');
  });
});
