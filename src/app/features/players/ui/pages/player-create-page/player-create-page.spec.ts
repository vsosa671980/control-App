import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../../../environments/environment';
import { seedAuthenticatedSession } from '../../../../../core/auth/testing/seed-auth-session';
import { CatalogRepository } from '../../../../../core/catalogs/catalog-repository';
import { HttpCatalogRepository } from '../../../../../core/catalogs/http-catalog-repository';
import { HttpPlayerRepository } from '../../../data/http-player-repository';
import { PlayerRepository } from '../../../domains/player-repository';
import { PlayerCreatePage } from './player-create-page';

const BASE_URL = `${environment.apiBaseUrl}/players`;

@Component({ standalone: true, template: '' })
class EmptyPage {}

describe('PlayerCreatePage', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    seedAuthenticatedSession();
    await TestBed.configureTestingModule({
      imports: [PlayerCreatePage],
      providers: [
        provideRouter([{ path: 'jugadores', component: EmptyPage }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PlayerRepository, useClass: HttpPlayerRepository },
        { provide: CatalogRepository, useClass: HttpCatalogRepository },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('creates a player from the completed form', async () => {
    const fixture = TestBed.createComponent(PlayerCreatePage);
    fixture.detectChanges();
    http.expectOne(BASE_URL).flush([]);
    http
      .expectOne(`${environment.apiBaseUrl}/positions`)
      .flush([{ id: 33, name: 'Centrocampista', playsOnField: true, changeable: true }]);
    http.expectOne(`${environment.apiBaseUrl}/cards`).flush([]);
    fixture.detectChanges();

    const name = fixture.nativeElement.querySelector(
      '[formControlName="name"]',
    ) as HTMLInputElement;
    const surname = fixture.nativeElement.querySelector(
      '[formControlName="surname"]',
    ) as HTMLInputElement;
    const position = fixture.nativeElement.querySelector(
      '[formControlName="positionId"]',
    ) as HTMLSelectElement;
    const dorsal = fixture.nativeElement.querySelector(
      '[formControlName="dorsal"]',
    ) as HTMLInputElement;

    name.value = 'Nora';
    name.dispatchEvent(new Event('input'));
    surname.value = 'Sánchez';
    surname.dispatchEvent(new Event('input'));
    position.value = Array.from(position.options).find(
      (option) => option.textContent?.trim() === 'Centrocampista',
    )!.value;
    position.dispatchEvent(new Event('change'));
    dorsal.value = '14';
    dorsal.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    fixture.nativeElement
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    const request = http.expectOne(BASE_URL);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toMatchObject({
      name: 'Nora',
      surname: 'Sánchez',
      positionId: 33,
      dorsal: 14,
    });
    request.flush({
      id: 20,
      name: 'Nora',
      surname: 'Sánchez',
      positionId: 3,
      positionName: 'Centrocampista',
      dorsal: 14,
      photoUrl: null,
      state: 'active',
    });

    await fixture.whenStable();
  });

  it('shows validation messages without creating an incomplete player', () => {
    const fixture = TestBed.createComponent(PlayerCreatePage);
    fixture.detectChanges();
    http.expectOne(BASE_URL).flush([]);
    http.expectOne(`${environment.apiBaseUrl}/positions`).flush([]);
    http.expectOne(`${environment.apiBaseUrl}/cards`).flush([]);
    fixture.nativeElement
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('[role="alert"]').length).toBe(4);
    http.expectNone(BASE_URL);
  });

  it('no crea con posiciones locales o una selección que ya no existe', () => {
    const fixture = TestBed.createComponent(PlayerCreatePage);
    fixture.detectChanges();
    http.expectOne(BASE_URL).flush([]);
    http
      .expectOne(`${environment.apiBaseUrl}/positions`)
      .flush(null, { status: 503, statusText: 'Offline' });
    http.expectOne(`${environment.apiBaseUrl}/cards`).flush([]);
    const component = fixture.componentInstance as unknown as {
      form: { setValue: (value: object) => void };
      save: () => void;
    };
    component.form.setValue({ name: 'Ana', surname: 'Paz', positionId: 5, dorsal: 12 });
    component.save();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No se pudieron cargar las posiciones');
    http.expectNone(BASE_URL);
  });

  it('usa la propiedad real de la posición para retirar el dorsal', () => {
    const fixture = TestBed.createComponent(PlayerCreatePage);
    fixture.detectChanges();
    http.expectOne(BASE_URL).flush([]);
    http.expectOne(`${environment.apiBaseUrl}/positions`).flush([
      { id: 53, name: 'Cuerpo técnico', playsOnField: false, changeable: false },
      { id: 5, name: 'Líbero', playsOnField: true, changeable: true },
    ]);
    http.expectOne(`${environment.apiBaseUrl}/cards`).flush([]);
    const component = fixture.componentInstance as unknown as {
      form: { setValue: (value: object) => void };
      save: () => void;
    };
    component.form.setValue({ name: 'Ana', surname: 'Paz', positionId: 53, dorsal: 12 });
    component.save();
    const request = http.expectOne(BASE_URL);
    expect(request.request.body).toMatchObject({ positionId: 53, dorsal: null });
    request.flush({
      id: 1,
      name: 'Ana',
      surname: 'Paz',
      positionId: 53,
      positionName: 'Cuerpo técnico',
      dorsal: null,
      photoUrl: null,
      state: 'active',
    });
  });
});
