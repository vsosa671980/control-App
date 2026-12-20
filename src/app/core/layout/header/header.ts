import { HttpBackend, HttpClient } from '@angular/common/http';
import { Component, computed, effect, inject, Input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthStore } from '../../auth/auth-store';
import { AuthSession } from '../../auth/auth.model';
import { API_CREATE_TEAM } from '../../api-url';
import { TeamDto } from '../../teams/teams.model';

@Component({
  selector: 'app-header',
  imports: [RouterLink],
  templateUrl: './header.html',
  styleUrl: './header.css',
})
export class Header {
  protected readonly authStore = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly backend = inject(HttpBackend, { optional: true });
  private readonly currentCrest = signal<{ session: AuthSession; url: string } | null>(null);
  protected readonly crest = computed(() => {
    const crest = this.currentCrest();
    return crest?.session === this.authStore.sessionSnapshot() ? (crest?.url ?? null) : null;
  });

  @Input() logoSrc = 'images/xirivella.png';

  constructor() {
    effect((onCleanup) => {
      const session = this.authStore.sessionSnapshot();
      this.currentCrest.set(null);
      if (!session || !this.authStore.hasValidSession() || session.teamId === null) return;

      let userId: string;
      try {
        const payload = session.token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        const claims = JSON.parse(atob(payload)) as { sub?: unknown; team_id?: unknown };
        if (
          typeof claims.sub !== 'string' ||
          !/^\d+$/.test(claims.sub) ||
          Number(claims.team_id) !== session.teamId
        )
          return;
        userId = claims.sub;
      } catch {
        return;
      }

      const key = `appcontrol.crest.${userId}.${session.teamId}`;
      const isCurrent = () =>
        this.authStore.sessionSnapshot() === session && this.authStore.hasValidSession();
      try {
        const cached = JSON.parse(localStorage.getItem(key) ?? 'null') as {
          url?: unknown;
          image?: unknown;
        } | null;
        if (typeof cached?.url === 'string' && /^https?:\/\//i.test(cached.url)) {
          this.currentCrest.set({
            session,
            url:
              typeof cached.image === 'string' && cached.image.startsWith('data:image/')
                ? cached.image
                : cached.url,
          });
        }
      } catch {
        // A missing or corrupt optional cache must not prevent navigation.
      }

      if (!this.backend) return;
      const abort = new AbortController();
      const request = new HttpClient(this.backend)
        .get<TeamDto>(`${API_CREATE_TEAM}/me`, {
          headers: { Authorization: `Bearer ${session.token}` },
        })
        .subscribe({
          next: (team) => {
            if (!isCurrent() || team.id !== session.teamId) return;
            let url: string | null = null;
            try {
              if (team.crestUrl) {
                const parsed = new URL(team.crestUrl, document.baseURI);
                if (parsed.protocol === 'https:' || parsed.protocol === 'http:') url = parsed.href;
              }
            } catch {
              /* Invalid crest URL. */
            }
            if (!url) {
              this.currentCrest.set(null);
              try {
                localStorage.removeItem(key);
              } catch {
                /* Optional cache. */
              }
              return;
            }
            this.currentCrest.set({ session, url });
            try {
              const previous = JSON.parse(localStorage.getItem(key) ?? 'null') as {
                url?: string;
                image?: string;
              } | null;
              localStorage.setItem(key, JSON.stringify(previous?.url === url ? previous : { url }));
            } catch {
              /* Optional cache. */
            }

            // Cross-origin servers must permit CORS for an offline image copy.
            void fetch(url, { signal: abort.signal, credentials: 'omit' })
              .then(async (response) => {
                if (!response.ok) return;
                const blob = await response.blob();
                if (
                  !isCurrent() ||
                  abort.signal.aborted ||
                  !blob.type.startsWith('image/') ||
                  blob.size > 1_000_000
                )
                  return;
                const reader = new FileReader();
                reader.onload = () => {
                  if (!isCurrent() || abort.signal.aborted || typeof reader.result !== 'string')
                    return;
                  try {
                    localStorage.setItem(key, JSON.stringify({ url, image: reader.result }));
                  } catch {
                    /* Optional cache. */
                  }
                };
                reader.readAsDataURL(blob);
              })
              .catch(() => {});
          },
          error: () => {},
        });
      onCleanup(() => {
        abort.abort();
        request.unsubscribe();
      });
    });
  }

  protected onCrestError(): void {
    this.currentCrest.set(null);
  }

  logout(): void {
    this.authStore.clear();
    this.router.navigateByUrl('/login');
  }
}
