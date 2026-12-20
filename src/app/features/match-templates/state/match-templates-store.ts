import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Observable, Subscription } from 'rxjs';
import { AuthStore } from '../../../core/auth/auth-store';
import { MatchTemplate } from '../domains/models/match-template';
import {
  MatchTemplateRepository,
  SaveMatchTemplateInput,
} from '../domains/match-template-repository';

@Injectable({ providedIn: 'root' })
export class MatchTemplatesStore {
  private readonly repository = inject(MatchTemplateRepository);
  private readonly auth = inject(AuthStore);
  private readonly sessionKey = computed(() =>
    this.auth.isAuthenticated() && this.auth.teamId() !== null
      ? JSON.stringify([this.auth.token(), this.auth.teamId()])
      : null,
  );
  private readonly activeKey = signal<string | null>(null);
  private loadRequest = new Subscription();

  private readonly templateList = signal<MatchTemplate[]>([]);
  private readonly loadState = signal<'idle' | 'loading' | 'ready' | 'error'>('idle');
  private readonly errorMessage = signal<string | null>(null);
  private revision = 0;

  readonly templates = computed(() => (this.isCurrent() ? this.templateList() : []));
  readonly status = computed(() => (this.isCurrent() ? this.loadState() : 'idle'));
  readonly error = computed(() => (this.isCurrent() ? this.errorMessage() : null));

  constructor() {
    this.syncSession();
    effect(() => {
      this.sessionKey();
      untracked(() => this.syncSession());
    });
  }

  load(): void {
    if (this.activeKey() !== this.sessionKey()) {
      this.syncSession();
      return;
    }
    if (!this.isCurrent()) return;
    if (this.loadState() === 'loading') {
      return;
    }

    this.loadState.set('loading');
    this.errorMessage.set(null);
    const revision = this.revision;
    const key = this.activeKey();
    this.loadRequest = this.repository.getAll().subscribe({
      next: (templates) => {
        if (key !== this.sessionKey()) return;
        if (revision !== this.revision) {
          this.loadState.set('idle');
          this.load();
          return;
        }
        this.templateList.set(templates);
        this.loadState.set('ready');
      },
      error: () => {
        if (key !== this.sessionKey()) return;
        this.loadState.set('error');
        this.errorMessage.set('No se pudieron cargar las plantillas de partido.');
      },
    });
  }

  get(id: number): Observable<MatchTemplate> {
    return this.repository.get(id);
  }

  create(input: SaveMatchTemplateInput): Promise<MatchTemplate> {
    if (!this.isCurrent()) return Promise.reject(new Error('No hay una sesión de equipo activa.'));
    const key = this.activeKey();
    return new Promise((resolve, reject) => {
      this.repository.create(input).subscribe({
        next: (template) => {
          if (key !== this.sessionKey()) {
            reject(new Error('La sesión ha cambiado.'));
            return;
          }
          this.revision++;
          this.templateList.update((templates) => [...templates, template]);
          resolve(template);
        },
        error: (error: unknown) => reject(error as Error),
      });
    });
  }

  update(id: number, input: SaveMatchTemplateInput): Promise<MatchTemplate> {
    if (!this.isCurrent()) return Promise.reject(new Error('No hay una sesión de equipo activa.'));
    const key = this.activeKey();
    return new Promise((resolve, reject) => {
      this.repository.update(id, input).subscribe({
        next: (template) => {
          if (key !== this.sessionKey()) {
            reject(new Error('La sesión ha cambiado.'));
            return;
          }
          this.revision++;
          this.templateList.update((templates) =>
            templates.some((item) => item.id === id)
              ? templates.map((item) => (item.id === id ? template : item))
              : [...templates, template],
          );
          resolve(template);
        },
        error: (error: unknown) => reject(error as Error),
      });
    });
  }

  delete(id: number): Promise<void> {
    if (!this.isCurrent()) return Promise.reject(new Error('No hay una sesión de equipo activa.'));
    const key = this.activeKey();
    return new Promise((resolve, reject) => {
      this.repository.delete(id).subscribe({
        next: () => {
          if (key !== this.sessionKey()) {
            reject(new Error('La sesión ha cambiado.'));
            return;
          }
          this.revision++;
          this.templateList.update((templates) => templates.filter((item) => item.id !== id));
          resolve();
        },
        error: (error: unknown) => reject(error as Error),
      });
    });
  }

  private isCurrent(): boolean {
    const key = this.sessionKey();
    return key !== null && key === this.activeKey();
  }

  private syncSession(): void {
    const key = this.sessionKey();
    if (key === this.activeKey()) return;
    this.loadRequest.unsubscribe();
    this.activeKey.set(key);
    this.templateList.set([]);
    this.loadState.set('idle');
    this.errorMessage.set(null);
    if (key !== null) this.load();
  }
}
