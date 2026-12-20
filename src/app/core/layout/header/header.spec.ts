import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthStore } from '../../auth/auth-store';
import { LoginResponse } from '../../auth/auth.model';
import { API_CREATE_TEAM } from '../../api-url';
import { Header } from './header';

const session = (user: string, team: number): LoginResponse => ({
  token: `x.${btoa(JSON.stringify({ sub: user, team_id: team }))}.x`,
  teamId: team,
  teamRole: 'owner',
  appRoles: [],
  expiresAt: new Date(Date.now() + 3600000).toISOString(),
});

describe('Header crest', () => {
  afterEach(() => {
    localStorage.removeItem('appcontrol.auth');
    localStorage.removeItem('appcontrol.crest.1.1');
    localStorage.removeItem('appcontrol.crest.1.2');
    localStorage.removeItem('appcontrol.crest.2.1');
    vi.unstubAllGlobals();
  });

  function setup() {
    TestBed.configureTestingModule({
      imports: [Header],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    const auth = TestBed.inject(AuthStore);
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Header);
    const image = () => (fixture.nativeElement as HTMLElement).querySelector('img')!;
    return { auth, http, fixture, image };
  }

  it('fetches the active crest and keeps the session if that optional request fails', () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const { auth, http, fixture, image } = setup();
    auth.save(session('1', 1));
    fixture.detectChanges();
    const request = http.expectOne(`${API_CREATE_TEAM}/me`);
    expect(request.request.headers.get('Authorization')).toBe(`Bearer ${auth.token()}`);
    request.flush({ id: 1, crestUrl: 'https://example.test/one.png' });
    fixture.detectChanges();
    expect(image().getAttribute('src')).toBe('https://example.test/one.png');
    expect(JSON.parse(localStorage.getItem('appcontrol.crest.1.1')!).url).toBe(
      'https://example.test/one.png',
    );

    auth.save(session('1', 2));
    fixture.detectChanges();
    expect(image().getAttribute('src')).toBe('images/xirivella.png');
    http
      .expectOne(`${API_CREATE_TEAM}/me`)
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    expect(auth.teamId()).toBe(2);
    http.verify();
  });

  it('uses the scoped offline copy and never shows another user or team crest', () => {
    localStorage.setItem(
      'appcontrol.crest.1.1',
      JSON.stringify({
        url: 'https://example.test/one.png',
        image: 'data:image/png;base64,YQ==',
      }),
    );
    const { auth, http, fixture, image } = setup();
    auth.save(session('1', 1));
    fixture.detectChanges();
    expect(image().getAttribute('src')).toBe('data:image/png;base64,YQ==');
    const oldRequest = http.expectOne(`${API_CREATE_TEAM}/me`);

    auth.save(session('2', 1));
    fixture.detectChanges();
    expect(oldRequest.cancelled).toBe(true);
    expect(image().getAttribute('src')).toBe('images/xirivella.png');
    http.expectOne(`${API_CREATE_TEAM}/me`).flush(null, { status: 0, statusText: 'Offline' });
    expect(auth.teamId()).toBe(1);

    auth.save(session('1', 2));
    fixture.detectChanges();
    expect(image().getAttribute('src')).toBe('images/xirivella.png');
    http.expectOne(`${API_CREATE_TEAM}/me`).flush(null, { status: 0, statusText: 'Offline' });

    auth.save(session('1', 1));
    fixture.detectChanges();
    expect(image().getAttribute('src')).toBe('data:image/png;base64,YQ==');
    http.expectOne(`${API_CREATE_TEAM}/me`).flush(null, { status: 0, statusText: 'Offline' });
    auth.clear();
    fixture.detectChanges();
    expect(image().getAttribute('src')).toBe('images/xirivella.png');
    http.verify();
  });

  it('does not trust a response for a different team or an invalid token scope', () => {
    const { auth, http, fixture, image } = setup();
    auth.save(session('1', 1));
    fixture.detectChanges();
    http
      .expectOne(`${API_CREATE_TEAM}/me`)
      .flush({ id: 2, crestUrl: 'https://example.test/two.png' });
    fixture.detectChanges();
    expect(image().getAttribute('src')).toBe('images/xirivella.png');
    auth.save({ ...session('1', 1), teamId: 2 });
    fixture.detectChanges();
    http.expectNone(`${API_CREATE_TEAM}/me`);
    expect(image().getAttribute('src')).toBe('images/xirivella.png');
    http.verify();
  });

  it('stores image bytes for offline use when the image host allows it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        blob: async () => new Blob(['crest'], { type: 'image/png' }),
      }),
    );
    const { auth, http, fixture } = setup();
    auth.save(session('1', 1));
    fixture.detectChanges();
    http.expectOne(`${API_CREATE_TEAM}/me`).flush({
      id: 1,
      crestUrl: 'https://example.test/one.png',
    });
    await vi.waitFor(() => {
      const cached = JSON.parse(localStorage.getItem('appcontrol.crest.1.1')!);
      expect(cached.image).toBe('data:image/png;base64,Y3Jlc3Q=');
    });
    http.verify();
  });
});
