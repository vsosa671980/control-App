import { Routes } from '@angular/router';
import { Shell } from './core/layout/shell/shell';
import { authGuard, teamGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/login/login').then((m) => m.Login),
  },
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'equipos' },
      { path: 'home', loadComponent: () => import('./core/layout/home/home').then((m) => m.Home) },
      {
        path: 'equipos',
        loadComponent: () =>
          import('./features/teams/ui/pages/team-select-page/team-select-page').then(
            (m) => m.TeamSelectPage,
          ),
      },
      {
        path: 'equipos/nuevo',
        loadComponent: () =>
          import('./features/teams/ui/pages/team-create-page/team-create-page').then(
            (m) => m.TeamCreatePage,
          ),
      },
      {
        path: 'partidos',
        canActivate: [teamGuard],
        loadComponent: () =>
          import('./features/matches/ui/pages/matches-page/matches-page').then(
            (m) => m.MatchesPage,
          ),
      },
      {
        path: 'partidos/nuevo',
        canActivate: [teamGuard],
        loadComponent: () =>
          import('./features/matches/ui/pages/match-create-page/match-create-page').then(
            (m) => m.MatchCreatePage,
          ),
      },
      {
        path: 'partidos/:id/alineacion',
        canActivate: [teamGuard],
        loadComponent: () =>
          import('./features/matches/ui/pages/match-lineup-page/match-lineup-page').then(
            (m) => m.MatchLineupPage,
          ),
      },
      {
        path: 'partidos/:id/convocatoria',
        canActivate: [teamGuard],
        loadComponent: () =>
          import('./features/matches/ui/pages/match-squad-page/match-squad-page').then(
            (m) => m.MatchSquadPage,
          ),
      },
      {
        path: 'partidos/:id/registro',
        canActivate: [teamGuard],
        loadComponent: () =>
          import('./features/matches/ui/pages/match-record-page/match-record-page').then(
            (m) => m.MatchRecordPage,
          ),
      },
      {
        path: 'partidos/:id/informe',
        canActivate: [teamGuard],
        loadComponent: () =>
          import('./features/matches/ui/pages/match-report-page/match-report-page').then(
            (m) => m.MatchReportPage,
          ),
      },
      {
        path: 'entrenamientos',
        canActivate: [teamGuard],
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: () =>
              import('./features/trainings/ui/pages/trainings-page/trainings-page').then(
                (m) => m.TrainingsPage,
              ),
          },
          {
            path: 'nuevo',
            loadComponent: () =>
              import('./features/trainings/ui/pages/trainings-creation-page/trainings-creation-page').then(
                (m) => m.TrainingsCreationPage,
              ),
          },
        ],
      },
      {
        path: 'estadisticas',
        canActivate: [teamGuard],
        loadComponent: () =>
          import('./features/statistics/statistics-page').then((m) => m.StatisticsPage),
      },
      {
        path: 'jugadores',
        canActivate: [teamGuard],
        loadComponent: () =>
          import('./features/players/ui/pages/players-page/players-page').then(
            (m) => m.PlayersPage,
          ),
      },
      {
        path: 'configuracion',
        canActivate: [teamGuard],
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: () =>
              import('./features/configuration/configuration').then((m) => m.Configuration),
          },
          {
            path: 'equipo',
            loadComponent: () =>
              import('./features/teams/ui/pages/team-members-page/team-members-page').then(
                (m) => m.TeamMembersPage,
              ),
          },
          {
            path: 'plantillas',
            children: [
              {
                path: '',
                pathMatch: 'full',
                loadComponent: () =>
                  import('./features/match-templates/ui/pages/match-templates-page/match-templates-page').then(
                    (m) => m.MatchTemplatesPage,
                  ),
              },
              {
                path: 'nueva',
                loadComponent: () =>
                  import('./features/match-templates/ui/pages/match-template-form-page/match-template-form-page').then(
                    (m) => m.MatchTemplateFormPage,
                  ),
              },
              {
                path: ':id',
                loadComponent: () =>
                  import('./features/match-templates/ui/pages/match-template-form-page/match-template-form-page').then(
                    (m) => m.MatchTemplateFormPage,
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
