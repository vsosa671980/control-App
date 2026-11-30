import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Header } from '../header/header';
import {
  CalendarDays,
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
  protected readonly links = [
    { path: '/partidos', label: 'Partidos', icon: CalendarDays },
    { path: '/entrenamientos', label: 'Entrenamientos', icon: Dumbbell },
    { path: '/jugadores', label: 'Plantilla', icon: UsersRound },
    { path: '/estadisticas', label: 'Estadísticas', icon: ChartNoAxesCombined },
    { path: '/configuracion', label: 'Configuración', icon: Settings },
  ];
}
