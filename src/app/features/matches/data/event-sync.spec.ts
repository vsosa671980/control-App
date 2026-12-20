import { acknowledgeEventBatch, prepareEventBatch, StoredMatchEvent } from './event-sync';

describe('event sync', () => {
  const events: StoredMatchEvent[] = [
    {
      id: 1,
      matchId: 7,
      type: 'goal',
      playerId: '4',
      timestamp: '2026-01-01T10:00:00Z',
      clientUuid: 'goal',
      synced: false,
    },
    {
      id: 2,
      matchId: 7,
      type: 'void',
      targetEventId: 1,
      timestamp: '2026-01-01T10:01:00Z',
      clientUuid: 'void',
      synced: false,
    },
  ];

  it('sends an unsynced void by target UUID and retains the local IDs', () => {
    const batch = prepareEventBatch(events, 7);
    expect(batch[1].targetClientUuid).toBe('goal');
    const result = acknowledgeEventBatch(events, batch, {
      events: [
        { clientUuid: 'goal', id: 101, created: false },
        { clientUuid: 'void', id: 102, created: true },
      ],
      matchState: 'in_progress',
      score: { own: 0, opponent: 0 },
    });
    expect(result[0]).toMatchObject({ id: 1, synced: true, serverId: 101 });
    expect(result[1]).toMatchObject({ id: 2, targetEventId: 1, synced: true, serverId: 102 });
    expect(events[0].synced).toBe(false);
  });

  it('uses the server ID for an already synced target', () => {
    const batch = prepareEventBatch([{ ...events[0], synced: true, serverId: 101 }, events[1]], 7);
    expect(batch[0]).toMatchObject({ targetEventId: 101 });
    expect(batch[0].targetClientUuid).toBeUndefined();
  });

  it('rejects incomplete acknowledgements without changing the events', () => {
    expect(() =>
      acknowledgeEventBatch(events, prepareEventBatch(events, 7), {
        events: [{ clientUuid: 'goal', id: 101, created: true }],
        matchState: 'in_progress',
        score: { own: 0, opponent: 0 },
      }),
    ).toThrow();
    expect(events.every((event) => !event.synced)).toBe(true);
  });

  it('does not resolve a void against another match', () => {
    expect(() => prepareEventBatch([{ ...events[0], matchId: 8 }, events[1]], 7)).toThrow();
  });
});
