import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PlayerCreatePage } from './player-create-page';
import { PlayersStore } from '../../../state/players-store';

@Component({ standalone: true, template: '' })
class EmptyPage {}

describe('PlayerCreatePage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PlayerCreatePage],
      providers: [provideRouter([{ path: 'jugadores', component: EmptyPage }])],
    }).compileComponents();
  });

  it('creates a player from the completed form', async () => {
    const fixture = TestBed.createComponent(PlayerCreatePage);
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
    await fixture.whenStable();

    expect(TestBed.inject(PlayersStore).players().at(-1)).toMatchObject({
      name: 'Nora',
      surname: 'Sánchez',
      position: { id: 3 },
      dorsal: 14,
    });
  });

  it('shows validation messages without creating an incomplete player', () => {
    const fixture = TestBed.createComponent(PlayerCreatePage);
    fixture.detectChanges();
    fixture.nativeElement
      .querySelector('form')
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('[role="alert"]').length).toBe(3);
    expect(TestBed.inject(PlayersStore).players()).toHaveLength(13);
  });
});
