import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ClipboardList, LucideAngularModule, UserRoundPlus, UsersRound } from 'lucide-angular';

@Component({
  selector: 'app-configuration',
  imports: [LucideAngularModule, RouterLink],
  templateUrl: './configuration.html',
  styleUrls: ['./configuration.css'],
})
export class Configuration {
  protected readonly UserRoundPlus = UserRoundPlus;
  protected readonly UsersRound = UsersRound;
  protected readonly ClipboardList = ClipboardList;
}
