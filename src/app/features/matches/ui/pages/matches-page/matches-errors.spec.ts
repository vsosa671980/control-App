import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MatchesStore } from '../../../state/matches-store';
import { MatchesPage } from './matches-page';

it('muestra errores y permite reintentar la sincronización', () => {
  const sync = vi.fn();
  TestBed.configureTestingModule({ providers: [
    provideRouter([]),
    { provide: MatchesStore, useValue: {
      status: signal('ready'), matches: signal([]),
      error: signal('Los eventos se conservan en este dispositivo.'),
      syncStatus: signal('error'), sync,
    } },
  ] });
  const fixture = TestBed.createComponent(MatchesPage);
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  expect(root.querySelector('[role="alert"]')?.textContent).toContain('se conservan');
  const button = [...root.querySelectorAll('button')].find((item) => item.textContent?.includes('sincronización'));
  expect(button).toBeDefined();
  button!.click();
  expect(sync).toHaveBeenCalledOnce();
});
