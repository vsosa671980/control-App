import { ApplicationConfig, provideBrowserGlobalErrorListeners, isDevMode } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';

import { routes } from './app.routes';
import { provideServiceWorker } from '@angular/service-worker';
import { LocalStorageMatchSessionRepository } from './features/matches/data/local-storage-match-session-repository';
import { MatchSessionRepository } from './features/matches/data/match-session-repository';
import { authErrorInterceptor, authInterceptor } from './core/auth/auth-interceptor';
import { CatalogRepository } from './core/catalogs/catalog-repository';
import { HttpCatalogRepository } from './core/catalogs/http-catalog-repository';
import { HttpPlayerRepository } from './features/players/data/http-player-repository';
import { PlayerRepository } from './features/players/domains/player-repository';
import { HttpMatchTemplateRepository } from './features/match-templates/data/http-match-template-repository';
import { MatchTemplateRepository } from './features/match-templates/domains/match-template-repository';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(withInterceptors([authInterceptor, authErrorInterceptor])),
    provideRouter(routes),
    { provide: MatchSessionRepository, useClass: LocalStorageMatchSessionRepository },
    { provide: CatalogRepository, useClass: HttpCatalogRepository },
    { provide: PlayerRepository, useClass: HttpPlayerRepository },
    { provide: MatchTemplateRepository, useClass: HttpMatchTemplateRepository },
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
