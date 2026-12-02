import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PlayersPage } from './players-page';

describe('PlayersPage', () => {
  let element: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PlayersPage],
      providers: [provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(PlayersPage);
    await fixture.whenStable();
    element = fixture.nativeElement as HTMLElement;
  });

  it('muestra un grupo por posición, en orden', () => {
    const titles = Array.from(element.querySelectorAll('.group-title')).map((t) =>
      t.textContent?.trim(),
    );
    expect(titles).toEqual([
      'Portero',
      'Defensa',
      'Centrocampista',
      'Delantero',
      'Delegado',
      'Entrenador',
      'Suplente',
    ]);
  });

  it('ordena los jugadores de cada grupo por dorsal', () => {
    const defenseDorsals = Array.from(
      element.querySelectorAll('.group')[1].querySelectorAll('.dorsal'),
    ).map((d) => d.textContent?.trim());
    expect(defenseDorsals).toEqual(['2', '4', '5']);
  });

  it('muestra un guion cuando no hay dorsal', () => {
    const staffDorsal = element.querySelectorAll('.group')[4].querySelector('.dorsal');
    expect(staffDorsal?.textContent?.trim()).toBe('–');
  });

  it('permite editar el dorsal desde el botón de edición', () => {
    const fixture = TestBed.createComponent(PlayersPage);
    fixture.detectChanges();
    const playerRow = fixture.nativeElement.querySelector('.player') as HTMLElement;
    const editButton = playerRow.querySelector('.edit-button') as HTMLButtonElement;

    editButton.click();
    fixture.detectChanges();

    const input = playerRow.querySelector<HTMLInputElement>('.dorsal-input');
    expect(input?.value).toBe('1');

    if (!input) {
      throw new Error('Dorsal input was not rendered');
    }

    input.value = '12';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new FocusEvent('blur'));
    fixture.detectChanges();

    expect(playerRow.querySelector('.dorsal')?.textContent?.trim()).toBe('12');
  });

  it('muestra nombre y apellidos', () => {
    expect(element.querySelector('.name')?.textContent?.trim()).toBe('Lucas Martín Ruiz');
  });
});
