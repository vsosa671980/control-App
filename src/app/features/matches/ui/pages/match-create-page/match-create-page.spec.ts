import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { HttpMatchRepository } from '../../../data/http-match-repository';
import { MatchesStore } from '../../../state/matches-store';
import { MatchCreatePage } from './match-create-page';
import { FakePlayerRepository } from '../../../../players/domains/testing/fake-player-repository';
import { PlayerRepository } from '../../../../players/domains/player-repository';
import { clearMatchSession, FakeMatchApi, seedMatchSession } from '../match-test-helpers';
import { MatchTemplateRepository } from '../../../../match-templates/domains/match-template-repository';
import { FakeMatchTemplateRepository } from '../../../../match-templates/domains/testing/fake-match-template-repository';

@Component({ template: '' })
class EmptyPage {}

describe('MatchCreatePage', () => {
  beforeEach(async () => {
    seedMatchSession();
    await TestBed.configureTestingModule({
      imports: [MatchCreatePage],
      providers: [
        { provide: HttpMatchRepository, useFactory: () => new FakeMatchApi() },
        { provide: PlayerRepository, useFactory: () => new FakePlayerRepository() },
        { provide: MatchTemplateRepository, useFactory: () => new FakeMatchTemplateRepository() },
        provideRouter([{ path: 'partidos', component: EmptyPage }]),
      ],
    }).compileComponents();
  });

  afterEach(() => clearMatchSession());

  it('guarda el partido y vuelve al listado', async () => {
    const fixture = TestBed.createComponent(MatchCreatePage);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => expect(TestBed.inject(MatchesStore).status()).toBe('ready'));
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
        date: new Date('2026-03-15T11:30').toISOString(),
        address: 'Campo municipal',
        duration: 90,
        state: 'scheduled',
        team: expect.objectContaining({ id: 1, name: 'Mi equipo' }),
      },
    ]);
    expect(TestBed.inject(Router).url).toBe('/partidos');
  });

  it('rechaza campos vacíos y duraciones no enteras o menores que uno', async () => {
    const fixture = TestBed.createComponent(MatchCreatePage);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => expect(TestBed.inject(MatchesStore).status()).toBe('ready'));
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
