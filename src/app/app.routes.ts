import { Routes } from '@angular/router';
import { Shell } from './core/layout/shell/shell';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/login/login').then((m) => m.Login),
  },
  {
    path: '',
    component: Shell,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'partidos' },
      {
        path: 'partidos',
        loadComponent: () =>
          import('./features/matches/ui/pages/matches-page/matches-page').then(
            (m) => m.MatchesPage,
          ),
      },
      {
        path: 'entrenamientos',
        loadComponent: () =>
          import('./features/trainings/ui/pages/trainings-page/trainings-page').then(
            (m) => m.TrainingsPage,
          ),
      },
      {
        path: 'jugadores',
        loadComponent: () =>
          import('./features/players/ui/pages/players-page/players-page').then(
            (m) => m.PlayersPage,
          ),
      },
      {
        path: 'configuracion',
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: () =>
              import('./features/configuration/configuration').then((m) => m.Configuration),
          },
          {
            path: 'equipos',
            children: [
              {
                path: 'nuevo',
                loadComponent: () =>
                  import('./features/teams/ui/pages/team-create-page/team-create-page').then(
                    (m) => m.TeamCreatePage,
                  ),
              },
            ],
          },
          {
            path: 'jugadores',
            children: [
              {
                path: 'nuevo',
                loadComponent: () =>
                  import('./features/players/ui/pages/player-create-page/player-create-page').then(
                    (m) => m.PlayerCreatePage,
                  ),
              },
            ],
          },
        ],
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
