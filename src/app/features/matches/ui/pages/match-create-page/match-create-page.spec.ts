import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { MatchService } from '../../../services/match-service';
import { MatchesStore } from '../../../state/matches-store';
import { MatchCreatePage } from './match-create-page';
import { InMemoryMatchSessionRepository } from '../../../data/in-memory-match-session-repository';
import { MatchSessionRepository } from '../../../data/match-session-repository';

@Component({ template: '' })
class EmptyPage {}

describe('MatchCreatePage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MatchCreatePage],
      providers: [
        { provide: MatchSessionRepository, useFactory: () => new InMemoryMatchSessionRepository() },
        provideRouter([{ path: 'partidos', component: EmptyPage }]),
        { provide: MatchService, useValue: { getMatches: () => of([]) } },
      ],
    }).compileComponents();
  });

  it('guarda el partido y vuelve al listado', async () => {
    const fixture = TestBed.createComponent(MatchCreatePage);
    fixture.detectChanges();

    for (const [name, value] of [
      ['date', '2026-03-15T11:30'],
      ['address', '  Campo municipal  '],
      ['duration', '90'],
    ]) {
      const input = fixture.nativeElement.querySelector(
        `[formControlName="${name}"]`,
      ) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    fixture.nativeElement
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await fixture.whenStable();

    expect(TestBed.inject(MatchesStore).matches()).toEqual([
      {
        id: 1,
        date: '2026-03-15T11:30',
        address: 'Campo municipal',
        duration: 90,
        state: 'scheduled',
        team: expect.objectContaining({ id: 1, name: 'Equipo de prueba' }),
      },
    ]);
    expect(TestBed.inject(Router).url).toBe('/partidos');
  });

  it('rechaza campos vacíos y duraciones no enteras o menores que uno', () => {
    const fixture = TestBed.createComponent(MatchCreatePage);
    fixture.detectChanges();
    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('[role="alert"]')).toHaveLength(3);
    const date = fixture.nativeElement.querySelector(
      '[formControlName="date"]',
    ) as HTMLInputElement;
    const address = fixture.nativeElement.querySelector(
      '[formControlName="address"]',
    ) as HTMLInputElement;
    const duration = fixture.nativeElement.querySelector(
      '[formControlName="duration"]',
    ) as HTMLInputElement;
    date.value = '2026-03-15T11:30';
    date.dispatchEvent(new Event('input'));
    address.value = '   ';
    address.dispatchEvent(new Event('input'));
    duration.value = '1.5';
    duration.dispatchEvent(new Event('input'));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('[role="alert"]')).toHaveLength(2);
    expect(TestBed.inject(MatchesStore).matches()).toHaveLength(0);

    address.value = 'Campo';
    address.dispatchEvent(new Event('input'));
    duration.value = '0';
    duration.dispatchEvent(new Event('input'));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(TestBed.inject(MatchesStore).matches()).toHaveLength(0);
  });
});
