import { ScopedMatchStorage } from './scoped-match-storage';

describe('ScopedMatchStorage', () => {
  const scope = { api: 'https://example.test/api', userId: '1', teamId: 3 };
  beforeEach(() => localStorage.clear());

  it('isolates users, teams and API instances without touching the old key', () => {
    localStorage.setItem('appcontrol.match-session', 'legacy');
    const writer = new ScopedMatchStorage(localStorage, scope);
    writer.load();
    writer.save({ events: [1] });
    expect(new ScopedMatchStorage(localStorage, scope).load()).toEqual({ events: [1] });
    expect(new ScopedMatchStorage(localStorage, { ...scope, teamId: 4 }).load()).toBeNull();
    expect(new ScopedMatchStorage(localStorage, { ...scope, userId: '2' }).load()).toBeNull();
    expect(new ScopedMatchStorage(localStorage, { ...scope, api: 'other' }).load()).toBeNull();
    expect(localStorage.getItem('appcontrol.match-session')).toBe('legacy');
  });

  it('does not hide storage failures or accept an invalid scope', () => {
    expect(() => new ScopedMatchStorage(localStorage, { ...scope, userId: '' })).toThrow();
    const storage = new ScopedMatchStorage(localStorage, scope);
    storage.load();
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    try {
      expect(() => storage.save({})).toThrow('quota');
    } finally {
      spy.mockRestore();
    }
  });
});
