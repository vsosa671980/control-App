import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { AuthStore } from '../../../core/auth/auth-store';
import { seedAuthenticatedSession } from '../../../core/auth/testing/seed-auth-session';
import { HttpMatchTemplateRepository } from '../data/http-match-template-repository';
import { MatchTemplateRepository } from '../domains/match-template-repository';
import { MatchTemplatesStore } from './match-templates-store';

const BASE_URL = `${environment.apiBaseUrl}/match-templates`;

describe('MatchTemplatesStore', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    seedAuthenticatedSession();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MatchTemplateRepository, useClass: HttpMatchTemplateRepository },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('carga, crea, edita y elimina plantillas', async () => {
    const store = TestBed.inject(MatchTemplatesStore);
    http
      .expectOne(BASE_URL)
      .flush([{ id: 1, name: 'Casa F7', address: 'Polideportivo Municipal', durationMin: 60 }]);
    expect(store.status()).toBe('ready');
    expect(store.templates()).toHaveLength(1);

    const createPromise = store.create({ name: 'Fuera F11', address: null, durationMin: 90 });
    const post = http.expectOne(BASE_URL);
    expect(post.request.method).toBe('POST');
    post.flush({ id: 2, name: 'Fuera F11', address: null, durationMin: 90 });
    await createPromise;
    expect(store.templates()).toHaveLength(2);

    const updatePromise = store.update(2, {
      name: 'Fuera F11 Editada',
      address: 'Campo Norte',
      durationMin: 80,
    });
    const put = http.expectOne(`${BASE_URL}/2`);
    expect(put.request.method).toBe('PUT');
    put.flush({ id: 2, name: 'Fuera F11 Editada', address: 'Campo Norte', durationMin: 80 });
    await updatePromise;
    expect(store.templates()[1].name).toBe('Fuera F11 Editada');

    const deletePromise = store.delete(1);
    const del = http.expectOne(`${BASE_URL}/1`);
    expect(del.request.method).toBe('DELETE');
    del.flush(null);
    await deletePromise;
    expect(store.templates().map((item) => item.id)).toEqual([2]);
  });

  it('vuelve a cargar si una respuesta antigua llega después de crear', async () => {
    const store = TestBed.inject(MatchTemplatesStore);
    const old = http.expectOne(BASE_URL);
    const created = store.create({ name: 'Nueva', address: null, durationMin: 90 });
    http.expectOne(BASE_URL).flush({ id: 2, name: 'Nueva', address: null, durationMin: 90 });
    await created;
    old.flush([]);
    expect(store.status()).toBe('loading');
    http.expectOne(BASE_URL).flush([{ id: 2, name: 'Nueva', address: null, durationMin: 90 }]);
    expect(store.templates().map((item) => item.name)).toEqual(['Nueva']);
  });

  it('permite reintentar la carga después de un error', () => {
    const store = TestBed.inject(MatchTemplatesStore);
    http.expectOne(BASE_URL).flush('Error', { status: 500, statusText: 'Error' });
    expect(store.status()).toBe('error');
    store.load();
    http.expectOne(BASE_URL).flush([]);
    expect(store.status()).toBe('ready');
    expect(store.error()).toBeNull();
  });

  it('aísla la lista y las operaciones pendientes al cambiar de equipo', async () => {
    const store = TestBed.inject(MatchTemplatesStore);
    http.expectOne(BASE_URL).flush([{ id: 1, name: 'Anterior', address: null, durationMin: 90 }]);
    const created = store.create({ name: 'Pendiente', address: null, durationMin: 90 });
    const request = http.expectOne(BASE_URL);
    const auth = TestBed.inject(AuthStore);
    auth.save({
      token: 'otro',
      teamId: 2,
      teamRole: 'owner',
      appRoles: [],
      expiresAt: new Date(Date.now() + 60000).toISOString(),
    });
    expect(store.templates()).toEqual([]);
    TestBed.tick();
    http
      .expectOne(BASE_URL)
      .flush([{ id: 2, name: 'Nuevo equipo', address: null, durationMin: 60 }]);
    request.flush({ id: 3, name: 'Pendiente', address: null, durationMin: 90 });
    await expect(created).rejects.toThrow('La sesión ha cambiado');
    expect(store.templates().map((item) => item.name)).toEqual(['Nuevo equipo']);
  });
});
