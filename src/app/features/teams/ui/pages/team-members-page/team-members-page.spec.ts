import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../../../environments/environment';
import { seedAuthenticatedSession } from '../../../../../core/auth/testing/seed-auth-session';
import { TeamMembersPage } from './team-members-page';

const BASE_URL = `${environment.apiBaseUrl}/teams/me/members`;

describe('TeamMembersPage', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    seedAuthenticatedSession();
    await TestBed.configureTestingModule({
      imports: [TeamMembersPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('muestra los miembros del equipo', () => {
    const fixture = TestBed.createComponent(TeamMembersPage);
    fixture.detectChanges();

    http.expectOne(BASE_URL).flush([{ userId: 1, email: 'owner@example.com', role: 'owner' }]);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('owner@example.com');
    expect(element.textContent).toContain('owner');
  });

  it('añade un miembro nuevo', () => {
    const fixture = TestBed.createComponent(TeamMembersPage);
    fixture.detectChanges();
    http.expectOne(BASE_URL).flush([]);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const email = element.querySelector('[formControlName="email"]') as HTMLInputElement;
    email.value = 'nuevo@example.com';
    email.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    element
      .querySelector('form')
      ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    const request = http.expectOne(BASE_URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toMatchObject({ email: 'nuevo@example.com', role: 'delegate' });
    request.flush({ userId: 2, email: 'nuevo@example.com', role: 'delegate' });
    fixture.detectChanges();

    expect(element.textContent).toContain('nuevo@example.com');
  });
});
