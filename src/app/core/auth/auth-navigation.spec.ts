import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, Routes } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { AuthApi } from './auth-api';
import { authGuard, teamGuard } from './auth.guard';
import { AuthStore } from './auth-store';
import { clearAuthenticatedSession, seedAuthenticatedSession } from './testing/seed-auth-session';
import { Shell } from '../layout/shell/shell';
import { Login } from '../../features/login/login';

@Component({ template: 'Selector' })
class SelectorStub {}

@Component({ template: 'Destino' })
class PageStub {}

const testRoutes: Routes = [
  { path: 'login', component: Login },
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'equipos' },
      { path: 'equipos', component: SelectorStub },
      { path: 'equipos/nuevo', component: PageStub },
      { path: 'partidos/nuevo', component: PageStub, canActivate: [teamGuard] },
    ],
  },
];

describe('Navegacion de equipos', () => {
  afterEach(() => clearAuthenticatedSession());

  it('pide seleccionar equipo al abrir un enlace con una sesion guardada sin cambiarla', async () => {
    seedAuthenticatedSession();
    const stored = localStorage.getItem('appcontrol.auth');
    TestBed.configureTestingModule({ providers: [provideRouter(testRoutes)] });
    const harness = await RouterTestingHarness.create('/partidos/nuevo?x=1');
    const router = TestBed.inject(Router);

    expect(router.parseUrl(router.url).queryParams['returnUrl']).toBe('/partidos/nuevo?x=1');
    expect(harness.routeNativeElement?.textContent).toContain('Selector');
    expect(harness.routeNativeElement?.querySelector('.bottom-nav')).toBeNull();
    expect(localStorage.getItem('appcontrol.auth')).toBe(stored);

    await harness.navigateByUrl('/partidos/nuevo');
    expect(router.url).toBe('/partidos/nuevo');
    expect(harness.routeNativeElement?.querySelector('.bottom-nav')).not.toBeNull();
    const shield = harness.routeNativeElement?.querySelector(
      '[aria-label="Seleccionar equipo"]',
    ) as HTMLAnchorElement;
    shield.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(router.url).toBe('/equipos');
    expect(harness.routeNativeElement?.querySelector('.bottom-nav')).toBeNull();
  });

  it('permite crear equipo directamente cuando no hay equipo en la sesion', async () => {
    seedAuthenticatedSession(null);
    TestBed.configureTestingModule({ providers: [provideRouter(testRoutes)] });
    const harness = await RouterTestingHarness.create('/equipos/nuevo');
    expect(TestBed.inject(Router).url).toBe('/equipos/nuevo');
    expect(harness.routeNativeElement?.textContent).toContain('Destino');
  });

  it('sin equipo abre el selector y permite acceder a crear uno', async () => {
    seedAuthenticatedSession(null);
    TestBed.configureTestingModule({ providers: [provideRouter(testRoutes)] });
    const harness = await RouterTestingHarness.create('/');
    const router = TestBed.inject(Router);
    expect(router.url).toBe('/equipos');
    await harness.navigateByUrl('/partidos/nuevo');
    expect(router.url).toBe('/equipos');
    await harness.navigateByUrl('/equipos/nuevo');
    expect(router.url).toBe('/equipos/nuevo');
  });

  it('permite crear equipo desde el selector aunque exista un equipo guardado', async () => {
    seedAuthenticatedSession();
    TestBed.configureTestingModule({ providers: [provideRouter(testRoutes)] });
    const harness = await RouterTestingHarness.create('/equipos');
    await harness.navigateByUrl('/equipos/nuevo');
    expect(TestBed.inject(Router).url).toBe('/equipos/nuevo');
    expect(harness.routeNativeElement?.textContent).toContain('Destino');
  });

  it('redirige al selector despues del login y conserva el destino', async () => {
    clearAuthenticatedSession();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(testRoutes),
        {
          provide: AuthApi,
          useValue: {
            login: () => of({
              token: 'new-token',
              expiresAt: new Date(Date.now() + 3600000).toISOString(),
              teamId: 1,
              teamRole: 'owner',
              appRoles: [],
            }),
          },
        },
      ],
    });
    const harness = await RouterTestingHarness.create('/partidos/nuevo');
    const login = harness.routeDebugElement?.componentInstance as Login;
    login.form.setValue({ email: 'test@example.com', password: 'password' });
    login.submit();
    await harness.fixture.whenStable();

    const router = TestBed.inject(Router);
    expect(router.parseUrl(router.url).root.children['primary'].segments[0].path).toBe('equipos');
    expect(router.parseUrl(router.url).queryParams['returnUrl']).toBe('/partidos/nuevo');
    expect(TestBed.inject(AuthStore).token()).toBe('new-token');
  });
});
