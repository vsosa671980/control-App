import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../../../../../environments/environment';
import { AuthStore } from '../../../../../core/auth/auth-store';
import { HttpMatchTemplateRepository } from '../../../data/http-match-template-repository';
import { MatchTemplateRepository } from '../../../domains/match-template-repository';
import { MatchTemplateFormPage } from './match-template-form-page';

const url = `${environment.apiBaseUrl}/match-templates`;

describe('MatchTemplateFormPage', () => {
  let http: HttpTestingController;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  const canManage = signal(true);

  beforeEach(async () => {
    canManage.set(true);
    params = new BehaviorSubject(convertToParamMap({ id: '1' }));
    await TestBed.configureTestingModule({
      imports: [MatchTemplateFormPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ActivatedRoute, useValue: { paramMap: params } },
        {
          provide: AuthStore,
          useValue: {
            canManageTeam: canManage,
            isAuthenticated: signal(true),
            teamId: signal(1),
            token: signal('token'),
          },
        },
        { provide: MatchTemplateRepository, useClass: HttpMatchTemplateRepository },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('carga una ruta directa y guarda los valores editados solo una vez', async () => {
    const fixture = TestBed.createComponent(MatchTemplateFormPage);
    fixture.detectChanges();
    http.expectOne(url).flush([]);
    expect(fixture.nativeElement.textContent).toContain('Cargando plantilla');
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    http.expectOne(`${url}/1`).flush({ id: 1, name: 'Casa', address: 'Campo', durationMin: 60 });
    fixture.detectChanges();
    const name = fixture.nativeElement.querySelector(
      '[formControlName="name"]',
    ) as HTMLInputElement;
    expect(name.value).toBe('Casa');
    name.value = ' Casa editada ';
    name.dispatchEvent(new Event('input'));
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const request = http.expectOne(`${url}/1`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      name: 'Casa editada',
      address: 'Campo',
      durationMin: 60,
    });
    request.flush('Error', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No se ha podido guardar');
    expect(name.value).toBe(' Casa editada ');
  });

  it('gestiona errores, reintentos y cambios de id sin usar respuestas antiguas', () => {
    const fixture = TestBed.createComponent(MatchTemplateFormPage);
    fixture.detectChanges();
    http.expectOne(url).flush([]);
    const old = http.expectOne(`${url}/1`);
    params.next(convertToParamMap({ id: '2' }));
    expect(old.cancelled).toBe(true);
    http.expectOne(`${url}/2`).flush('No', { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No se ha encontrado la plantilla');
    fixture.nativeElement.querySelector('button').click();
    http.expectOne(`${url}/2`).flush({ id: 2, name: 'Fuera', address: null, durationMin: 90 });
    fixture.detectChanges();
    expect(
      (fixture.nativeElement.querySelector('[formControlName="name"]') as HTMLInputElement).value,
    ).toBe('Fuera');
    params.next(convertToParamMap({ id: 'abc' }));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Identificador de plantilla no válido');
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
  });

  it('impide gestionar mediante una ruta directa sin permisos', () => {
    canManage.set(false);
    const fixture = TestBed.createComponent(MatchTemplateFormPage);
    fixture.detectChanges();
    http.expectOne(url).flush([]);
    http.expectOne(`${url}/1`).flush({ id: 1, name: 'Casa', address: null, durationMin: 60 });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No tienes permiso');
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
  });

  it('valida y crea una plantilla con dirección opcional', async () => {
    params.next(convertToParamMap({}));
    const fixture = TestBed.createComponent(MatchTemplateFormPage);
    fixture.detectChanges();
    http.expectOne(url).flush([]);
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Escribe el nombre');
    http.expectNone(url);
    const name = fixture.nativeElement.querySelector(
      '[formControlName="name"]',
    ) as HTMLInputElement;
    name.value = ' Plantilla ';
    name.dispatchEvent(new Event('input'));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const request = http.expectOne(url);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ name: 'Plantilla', address: null, durationMin: 90 });
    request.flush({ id: 3, name: 'Plantilla', address: null, durationMin: 90 });
    await fixture.whenStable();
  });
});
