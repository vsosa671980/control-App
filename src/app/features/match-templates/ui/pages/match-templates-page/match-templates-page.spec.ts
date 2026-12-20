import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { AuthStore } from '../../../../../core/auth/auth-store';
import { MatchTemplateRepository } from '../../../domains/match-template-repository';
import { FakeMatchTemplateRepository } from '../../../domains/testing/fake-match-template-repository';
import { MatchTemplatesPage } from './match-templates-page';

const auth = (canManage: boolean) => ({
  canManageTeam: signal(canManage),
  isAuthenticated: signal(true),
  teamId: signal(1),
  token: signal('token'),
});

describe('MatchTemplatesPage', () => {
  it('muestra las plantillas y permite eliminarlas', async () => {
    await TestBed.configureTestingModule({
      imports: [MatchTemplatesPage],
      providers: [
        provideRouter([]),
        { provide: AuthStore, useValue: auth(true) },
        {
          provide: MatchTemplateRepository,
          useFactory: () =>
            new FakeMatchTemplateRepository([
              { id: 1, name: 'Casa F7', address: 'Campo Sur', durationMin: 60 },
            ]),
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(MatchTemplatesPage);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.textContent).toContain('Casa F7');
    expect(element.textContent).toContain('Campo Sur');
    expect(element.textContent).toContain('60 min');

    element.querySelector<HTMLButtonElement>('.remove-button')?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(element.textContent).toContain('Todavía no hay plantillas de partido.');
  });

  it('mantiene la plantilla y permite reintentar si falla el borrado', async () => {
    const repository = new FakeMatchTemplateRepository([
      { id: 1, name: 'Casa', address: null, durationMin: 60 },
    ]);
    const pending = new Subject<void>();
    const remove = vi.spyOn(repository, 'delete').mockReturnValueOnce(pending);
    await TestBed.configureTestingModule({
      imports: [MatchTemplatesPage],
      providers: [
        provideRouter([]),
        { provide: AuthStore, useValue: auth(true) },
        { provide: MatchTemplateRepository, useValue: repository },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(MatchTemplatesPage);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const button = element.querySelector<HTMLButtonElement>('.remove-button')!;
    button.click();
    fixture.detectChanges();
    expect(button.disabled).toBe(true);
    button.click();
    expect(remove).toHaveBeenCalledTimes(1);
    pending.error(new Error());
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.textContent).toContain('No se ha podido eliminar');
    expect(element.textContent).toContain('Casa');
    button.click();
    await fixture.whenStable();
    expect(remove).toHaveBeenCalledTimes(2);
    fixture.detectChanges();
    expect(element.textContent).toContain('Todavía no hay plantillas');
  });

  it('oculta las acciones a un delegado', async () => {
    await TestBed.configureTestingModule({
      imports: [MatchTemplatesPage],
      providers: [
        provideRouter([]),
        { provide: AuthStore, useValue: auth(false) },
        {
          provide: MatchTemplateRepository,
          useValue: new FakeMatchTemplateRepository([
            { id: 1, name: 'Casa', address: null, durationMin: 60 },
          ]),
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(MatchTemplatesPage);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Casa');
    expect(element.querySelector('.actions')).toBeNull();
    expect(element.querySelector('a')).toBeNull();
  });
});
