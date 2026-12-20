import { MatchEvent } from '../domains/models/match-event';
import { CreateMatchEvent, EventSyncResponse } from '../domains/match-repository';

export type StoredMatchEvent = MatchEvent & {
  clientUuid: string;
  synced: boolean;
  serverId?: number;
};

/** Prepare events in their recorded order. A void refers to a server ID or a stable client UUID. */
export function prepareEventBatch(
  events: readonly StoredMatchEvent[],
  matchId: number,
): CreateMatchEvent[] {
  const matchEvents = events.filter((event) => event.matchId === matchId);
  if (new Set(matchEvents.map((event) => event.clientUuid)).size !== matchEvents.length) {
    throw new Error('Hay eventos con clientUuid duplicado.');
  }
  const pending = events
    .filter((event) => event.matchId === matchId && !event.synced)
    .slice(0, 500);
  return pending.map((event) => {
    if (!event.clientUuid) throw new Error('El evento no tiene clientUuid.');
    const request: CreateMatchEvent = {
      clientUuid: event.clientUuid,
      type: event.type,
      eventTime: event.timestamp,
    };
    if ('playerId' in event) {
      const id = Number(event.playerId);
      if (!Number.isSafeInteger(id) || id <= 0 || String(id) !== event.playerId) {
        throw new Error('El identificador del jugador no es válido para la API.');
      }
      request.playerId = id;
    }
    if (event.type === 'position_change') {
      request.fromPositionId = event.fromPositionId;
      request.toPositionId = event.toPositionId;
    }
    if (event.type === 'card') request.cardId = event.cardId;
    if (event.type === 'void') {
      const target = events.find(
        (item) => item.matchId === matchId && item.id === event.targetEventId,
      );
      if (!target || !target.clientUuid) throw new Error('No se encuentra el evento anulado.');
      if (target.serverId) request.targetEventId = target.serverId;
      else {
        if (!pending.slice(0, pending.indexOf(event)).includes(target)) {
          throw new Error('El evento anulado no está disponible antes de la anulación.');
        }
        request.targetClientUuid = target.clientUuid;
      }
    }
    return request;
  });
}

/** Reject incomplete or ambiguous acknowledgements before changing any synced flags. */
export function acknowledgeEventBatch(
  events: readonly StoredMatchEvent[],
  batch: readonly CreateMatchEvent[],
  response: EventSyncResponse,
): StoredMatchEvent[] {
  const expected = new Set(batch.map((event) => event.clientUuid));
  const mappings = new Map(response.events.map((event) => [event.clientUuid, event.id]));
  if (
    batch.length === 0 ||
    expected.size !== batch.length ||
    mappings.size !== response.events.length ||
    new Set(response.events.map((event) => event.id)).size !== response.events.length ||
    mappings.size !== expected.size ||
    [...expected].some(
      (uuid) =>
        !Number.isSafeInteger(mappings.get(uuid)) ||
        (mappings.get(uuid) ?? 0) <= 0 ||
        events.filter((event) => event.clientUuid === uuid && !event.synced).length !== 1,
    )
  ) {
    throw new Error('La respuesta de sincronización está incompleta o es inválida.');
  }
  return events.map((event) => {
    const serverId = mappings.get(event.clientUuid);
    return serverId === undefined || event.synced ? event : { ...event, synced: true, serverId };
  });
}
