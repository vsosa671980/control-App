import { Component} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideAngularModule, ShieldPlus, UserRoundPlus } from 'lucide-angular';


@Component({
  selector: 'app-configuration',
  imports: [LucideAngularModule, RouterLink],
  templateUrl: './configuration.html',
  styleUrls: ['./configuration.css'],
})
export class Configuration {

  protected readonly ShieldPlus = ShieldPlus;
  protected readonly UserRoundPlus = UserRoundPlus;
  
}
