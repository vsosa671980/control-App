import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { environment } from '../../../../../../environments/environment';
import { AuthStore } from '../../../../../core/auth/auth-store';
import { authErrorInterceptor, authInterceptor } from '../../../../../core/auth/auth-interceptor';
import {
  clearAuthenticatedSession,
  seedAuthenticatedSession,
} from '../../../../../core/auth/testing/seed-auth-session';
import { TeamSelectPage } from './team-select-page';

const teamsUrl = `${environment.apiBaseUrl}/teams/mine`;
const selectionUrl = `${environment.apiBaseUrl}/auth/team/2`;
const teams = [
  { id: 1, name: 'Local', crestUrl: null, createdAt: '2026-01-01' },
  { id: 2, name: 'Visitante', crestUrl: null, createdAt: '2026-01-01' },
];

describe('TeamSelectPage', () => {
  let http: HttpTestingController;
  let online: boolean;

  beforeEach(async () => {
    online = true;
    vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online);
    seedAuthenticatedSession();
    await TestBed.configureTestingModule({
      imports: [TeamSelectPage],
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor, authErrorInterceptor])),
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  afterEach(() => {
    http.verify();
    clearAuthenticatedSession();
    vi.restoreAllMocks();
  });

  it('carga los equipos autenticados y selecciona mediante el servidor', () => {
    const fixture = TestBed.createComponent(TeamSelectPage);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Cargando tus equipos');
    const list = http.expectOne(teamsUrl);
    expect(list.request.method).toBe('GET');
    expect(list.request.headers.get('Authorization')).toBe('Bearer test-token');
    list.flush(teams);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Equipo actual');
    (fixture.nativeElement.querySelectorAll('.team')[1] as HTMLButtonElement).click();
    const selection = http.expectOne(selectionUrl);
    expect(selection.request.method).toBe('POST');
    expect(selection.request.headers.get('Authorization')).toBe('Bearer test-token');
    expect(TestBed.inject(AuthStore).teamId()).toBe(1);
    selection.flush({
      token: 'new-token',
      expiresAt: '2099-01-01T00:00:00Z',
      teamId: 2,
      teamRole: 'coach',
      appRoles: ['user'],
    });
    expect(TestBed.inject(AuthStore).teamId()).toBe(2);
    expect(TestBed.inject(AuthStore).token()).toBe('new-token');
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/partidos');
    fixture.destroy();
  });

  it('ofrece crear equipo cuando no hay membresías', () => {
    const fixture = TestBed.createComponent(TeamSelectPage);
    fixture.detectChanges();
    http.expectOne(teamsUrl).flush([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Todavía no perteneces');
    expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toBe('/equipos/nuevo');
  });

  it('sin conexión permite continuar solo con el equipo vigente', () => {
    online = false;
    const fixture = TestBed.createComponent(TeamSelectPage);
    fixture.detectChanges();
    http.expectNone(teamsUrl);
    expect(fixture.nativeElement.textContent).toContain('sin conexión');
    (fixture.nativeElement.querySelector('.primary') as HTMLButtonElement).click();
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/partidos');
  });

  it('vuelve al detalle solicitado sin conexión cuando conserva el equipo inicial', () => {
    online = false;
    vi.spyOn(TestBed.inject(ActivatedRoute).snapshot.queryParamMap, 'get').mockReturnValue(
      '/partidos/42/registro?x=1#hoy',
    );
    const fixture = TestBed.createComponent(TeamSelectPage);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.primary') as HTMLButtonElement).click();
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith(
      '/partidos/42/registro?x=1#hoy',
    );
  });

  it('respeta returnUrl al seleccionar de nuevo el equipo actual', () => {
    vi.spyOn(TestBed.inject(ActivatedRoute).snapshot.queryParamMap, 'get').mockReturnValue(
      '/partidos/42/informe?x=1',
    );
    const fixture = TestBed.createComponent(TeamSelectPage);
    fixture.detectChanges();
    http.expectOne(teamsUrl).flush(teams);
    fixture.detectChanges();
    (fixture.nativeElement.querySelectorAll('.team')[0] as HTMLButtonElement).click();
    http
      .expectOne(`${environment.apiBaseUrl}/auth/team/1`)
      .flush({
        token: 'new',
        expiresAt: '2099-01-01T00:00:00Z',
        teamId: 1,
        teamRole: 'owner',
        appRoles: [],
      });
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/partidos/42/informe?x=1');
  });

  it('ignora returnUrl al cambiar de equipo', () => {
    vi.spyOn(TestBed.inject(ActivatedRoute).snapshot.queryParamMap, 'get').mockReturnValue(
      '/partidos/42/registro',
    );
    const fixture = TestBed.createComponent(TeamSelectPage);
    fixture.detectChanges();
    http.expectOne(teamsUrl).flush(teams);
    fixture.detectChanges();
    (fixture.nativeElement.querySelectorAll('.team')[1] as HTMLButtonElement).click();
    http
      .expectOne(selectionUrl)
      .flush({
        token: 'new',
        expiresAt: '2099-01-01T00:00:00Z',
        teamId: 2,
        teamRole: 'coach',
        appRoles: [],
      });
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/partidos');
  });

  it.each([
    '//evil.test',
    'https://evil.test',
    '/%2f%2fevil.test',
    '/\\evil.test',
    '/equipos?returnUrl=/partidos',
    '/%65quipos',
    '/login',
    '/',
    '/desconocido',
    '/partidos/../equipos',
    '/partidos(aux:equipos)',
    '/partidos/%zz',
  ])('rechaza returnUrl insegura o que produce bucles: %s', (url) => {
    online = false;
    vi.spyOn(TestBed.inject(ActivatedRoute).snapshot.queryParamMap, 'get').mockReturnValue(url);
    const fixture = TestBed.createComponent(TeamSelectPage);
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.primary') as HTMLButtonElement).click();
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/partidos');
  });

  it('no usa returnUrl de una sesión anterior aunque tenga el mismo equipo', () => {
    online = false;
    vi.spyOn(TestBed.inject(ActivatedRoute).snapshot.queryParamMap, 'get').mockReturnValue(
      '/partidos/42/registro',
    );
    const fixture = TestBed.createComponent(TeamSelectPage);
    fixture.detectChanges();
    TestBed.inject(AuthStore).save({
      token: 'other',
      expiresAt: '2099-01-01T00:00:00Z',
      teamId: 1,
      teamRole: 'owner',
      appRoles: [],
    });
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.primary') as HTMLButtonElement).click();
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/partidos');
  });

  it('no ofrece continuar sin equipo o con sesión caducada', () => {
    online = false;
    const auth = TestBed.inject(AuthStore);
    auth.save({
      token: 'expired',
      expiresAt: '2000-01-01T00:00:00Z',
      teamId: 1,
      teamRole: 'owner',
      appRoles: [],
    });
    const fixture = TestBed.createComponent(TeamSelectPage);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.primary')).toBeNull();
    auth.save({
      token: 'valid',
      expiresAt: '2099-01-01T00:00:00Z',
      teamId: null,
      teamRole: null,
      appRoles: [],
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.primary')).toBeNull();
  });

  it('tras fallar la selección solo permite continuar con el equipo anterior', () => {
    const fixture = TestBed.createComponent(TeamSelectPage);
    fixture.detectChanges();
    http.expectOne(teamsUrl).flush(teams);
    fixture.detectChanges();
    (fixture.nativeElement.querySelectorAll('.team')[1] as HTMLButtonElement).click();
    http.expectOne(selectionUrl).flush('error', { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.team')).toHaveLength(0);
    expect(fixture.nativeElement.textContent).toContain('último equipo activo');
    expect(TestBed.inject(AuthStore).teamId()).toBe(1);
    (fixture.nativeElement.querySelector('.primary') as HTMLButtonElement).click();
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/partidos');
  });

  it('permite reintentar después de un error al cargar', () => {
    const fixture = TestBed.createComponent(TeamSelectPage);
    fixture.detectChanges();
    http.expectOne(teamsUrl).flush('error', { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('último equipo activo');
    (fixture.nativeElement.querySelector('.retry') as HTMLButtonElement).click();
    http.expectOne(teamsUrl).flush(teams);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.team')).toHaveLength(2);
  });

  it('permite continuar tras un error de red', () => {
    const fixture = TestBed.createComponent(TeamSelectPage);
    fixture.detectChanges();
    http.expectOne(teamsUrl).error(new ProgressEvent('error'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.primary')).not.toBeNull();
  });

  it.each([400, 403, 404, 429])(
    'no permite continuar tras error de cliente %s al cargar ni al desconectarse',
    (status) => {
      const fixture = TestBed.createComponent(TeamSelectPage);
      fixture.detectChanges();
      http.expectOne(teamsUrl).flush('error', { status, statusText: 'Error' });
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('permisos');
      expect(fixture.nativeElement.querySelector('.primary')).toBeNull();
      online = false;
      window.dispatchEvent(new Event('offline'));
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.primary')).toBeNull();
      expect(TestBed.inject(Router).navigateByUrl).not.toHaveBeenCalled();
    },
  );

  it('no permite continuar tras un 403 al seleccionar', () => {
    const fixture = TestBed.createComponent(TeamSelectPage);
    fixture.detectChanges();
    http.expectOne(teamsUrl).flush(teams);
    fixture.detectChanges();
    (fixture.nativeElement.querySelectorAll('.team')[1] as HTMLButtonElement).click();
    http.expectOne(selectionUrl).flush('forbidden', { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('permisos');
    expect(fixture.nativeElement.querySelector('.primary')).toBeNull();
  });

  it('no restaura la continuación tras un rechazo seguido de un fallo transitorio', () => {
    const fixture = TestBed.createComponent(TeamSelectPage);
    fixture.detectChanges();
    http.expectOne(teamsUrl).flush('forbidden', { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.retry') as HTMLButtonElement).click();
    http.expectOne(teamsUrl).flush('unavailable', { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.primary')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('permisos');
  });

  it('no permite continuar tras un 401', () => {
    const fixture = TestBed.createComponent(TeamSelectPage);
    fixture.detectChanges();
    http.expectOne(teamsUrl).flush('unauthorized', { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.primary')).toBeNull();
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/login');
  });

  it('descarta una respuesta que no corresponde al equipo solicitado', () => {
    const fixture = TestBed.createComponent(TeamSelectPage);
    fixture.detectChanges();
    http.expectOne(teamsUrl).flush(teams);
    fixture.detectChanges();
    (fixture.nativeElement.querySelectorAll('.team')[1] as HTMLButtonElement).click();
    http.expectOne(selectionUrl).flush({
      token: 'wrong',
      expiresAt: '2099-01-01T00:00:00Z',
      teamId: 1,
      teamRole: 'owner',
      appRoles: [],
    });
    fixture.detectChanges();
    expect(TestBed.inject(AuthStore).token()).toBe('test-token');
    expect(fixture.nativeElement.textContent).toContain('confirmar el equipo');
    expect(fixture.nativeElement.querySelector('.primary')).toBeNull();
    expect(TestBed.inject(Router).navigateByUrl).not.toHaveBeenCalled();
  });

  it('cancela una selección al perder la conexión', () => {
    const fixture = TestBed.createComponent(TeamSelectPage);
    fixture.detectChanges();
    http.expectOne(teamsUrl).flush(teams);
    fixture.detectChanges();
    (fixture.nativeElement.querySelectorAll('.team')[1] as HTMLButtonElement).click();
    const request = http.expectOne(selectionUrl);
    online = false;
    window.dispatchEvent(new Event('offline'));
    fixture.detectChanges();
    expect(request.cancelled).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('sin conexión');
    expect(TestBed.inject(AuthStore).teamId()).toBe(1);
  });

  it('descarta y cancela la selección pendiente al cambiar la sesión', () => {
    const fixture = TestBed.createComponent(TeamSelectPage);
    fixture.detectChanges();
    http.expectOne(teamsUrl).flush(teams);
    fixture.detectChanges();
    (fixture.nativeElement.querySelectorAll('.team')[1] as HTMLButtonElement).click();
    const oldRequest = http.expectOne(selectionUrl);
    TestBed.inject(AuthStore).save({
      token: 'other-user',
      expiresAt: '2099-01-01T00:00:00Z',
      teamId: 3,
      teamRole: 'owner',
      appRoles: [],
    });
    oldRequest.flush({
      token: 'stale',
      expiresAt: '2099-01-01T00:00:00Z',
      teamId: 2,
      teamRole: 'coach',
      appRoles: [],
    });
    expect(TestBed.inject(AuthStore).token()).toBe('other-user');
    expect(TestBed.inject(Router).navigateByUrl).not.toHaveBeenCalled();
    fixture.detectChanges();
    http.expectOne(teamsUrl).flush([]);
  });

  it('un 401 obsoleto no cierra una sesión nueva', () => {
    const fixture = TestBed.createComponent(TeamSelectPage);
    fixture.detectChanges();
    const request = http.expectOne(teamsUrl);
    TestBed.inject(AuthStore).save({
      token: 'other-user',
      expiresAt: '2099-01-01T00:00:00Z',
      teamId: 3,
      teamRole: 'owner',
      appRoles: [],
    });
    request.flush('unauthorized', { status: 401, statusText: 'Unauthorized' });
    expect(TestBed.inject(AuthStore).token()).toBe('other-user');
    expect(TestBed.inject(Router).navigateByUrl).not.toHaveBeenCalled();
    fixture.detectChanges();
    http.expectOne(teamsUrl).flush([]);
  });
});
