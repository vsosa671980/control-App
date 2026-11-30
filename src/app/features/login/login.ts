import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Header } from '../../core/layout/header/header';

@Component({
  selector: 'app-login',
  imports: [Header, RouterLink],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {}
