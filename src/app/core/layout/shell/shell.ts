import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { Header } from '../header/header';
import { AuthStore } from '../../auth/auth-store';
import {
  ChartNoAxesCombined,
  Dumbbell,
  LucideAngularModule,
  Settings,
  UsersRound,
} from 'lucide-angular';

@Component({
  selector: 'app-shell',
  imports: [Header, RouterOutlet, RouterLink, RouterLinkActive, LucideAngularModule],
  templateUrl: './shell.html',
  styleUrls: ['./shell.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Shell {
  protected readonly authStore = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  protected readonly showNav = computed(
    () =>
      this.authStore.teamId() !== null &&
      this.router.parseUrl(this.currentUrl()).root.children['primary']?.segments[0]?.path !==
        'equipos',
  );

  protected readonly links = [
    { path: '/partidos', label: 'Partidos', icon: null },
    { path: '/entrenamientos', label: 'Entrenamientos', icon: Dumbbell },
    { path: '/jugadores', label: 'Plantilla', icon: UsersRound },
    { path: '/estadisticas', label: 'Estadísticas', icon: ChartNoAxesCombined },
    { path: '/configuracion', label: 'Configuración', icon: Settings },
  ];
}
