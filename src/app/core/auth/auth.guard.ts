import { CanActivateFn, Router } from '@angular/router';
import { AuthStore } from './auth-store';
import { inject } from '@angular/core';

/** Exige sesión iniciada; si no, redirige a /login. */
export const authGuard: CanActivateFn = (_route, state) => {
  const authStore = inject(AuthStore);
  const router = inject(Router);

  if (!authStore.hasValidSession()) {
    return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  }

  const path = router.parseUrl(state.url).root.children['primary']?.segments
    .map((segment) => segment.path)
    .join('/');
  // Keep the team-scoped token intact, including for offline use.
  if (
    !router.navigated &&
    path !== 'equipos' &&
    !(path === 'equipos/nuevo' && authStore.teamId() === null)
  ) {
    return router.createUrlTree(['/equipos'], { queryParams: { returnUrl: state.url } });
  }
  return true;
};

/**
 * Exige un equipo asignado antes de acceder a sus datos.
 */
export const teamGuard: CanActivateFn = () => {
  const authStore = inject(AuthStore);
  const router = inject(Router);

  if (authStore.teamId() !== null) return true;
  return router.createUrlTree(['/equipos']);
};
