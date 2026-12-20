using AppControl.Application.Common;
using AppControl.Application.Matches;
using AppControl.Domain.Matches;
using AppControl.Infrastructure.Entities;
using AppControl.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace AppControl.Infrastructure.Services;

/// <summary>
/// Eventos de partido: solo se añaden (corregir = evento void). Las reglas
/// están en <see cref="MatchEventRules"/>; la base de datos las vuelve a
/// comprobar con su CHECK y sus triggers.
/// </summary>
public sealed class MatchEventService(AppControlDbContext db, ICurrentUser currentUser) : IMatchEventService
{
    public async Task<IReadOnlyList<MatchEventDto>> GetAllAsync(int matchId, bool activeOnly, CancellationToken ct)
    {
        var teamId = currentUser.TeamId;
        if (!await db.Matches.AnyAsync(m => m.Id == matchId && m.TeamId == teamId, ct))
        {
            throw new NotFoundException("El partido no existe.");
        }

        var events = await db.MatchEvents
            .AsNoTracking()
            .Where(e => e.MatchId == matchId && e.TeamId == teamId)
            .OrderBy(e => e.EventTime)
            .ThenBy(e => e.Id)
            .ToListAsync(ct);

        var voided = events
            .Where(e => e.Type == MatchEventTypes.Void && e.TargetEventId is not null)
            .Select(e => e.TargetEventId!.Value)
            .ToHashSet();

        // Igual que la vista app.match_events_active: quita los eventos
        // anulados, pero conserva los propios void.
        return events
            .Where(e => !activeOnly || !voided.Contains(e.Id))
            .Select(e => new MatchEventDto(
                e.Id, e.ClientUuid, e.Type, DateTimes.AsUtc(e.EventTime), e.PlayerId, e.FromPositionId,
                e.ToPositionId, e.CardId, e.TargetEventId, voided.Contains(e.Id)))
            .ToList();
    }

    public async Task<CreateMatchEventsResponse> AddAsync(
        int matchId, CreateMatchEventsRequest request, CancellationToken ct)
    {
        var teamId = currentUser.TeamId;
        var items = request.Events;

        var repeated = items.GroupBy(e => e.ClientUuid!.Value).FirstOrDefault(g => g.Count() > 1);
        if (repeated is not null)
        {
            throw new ValidationException($"El clientUuid {repeated.Key} aparece repetido en el lote.");
        }

        var isRelational = db.Database.IsRelational();
        await using var transaction = isRelational ? await db.Database.BeginTransactionAsync(ct) : null;

        // Bloquea la fila del partido: dos lotes simultáneos del mismo
        // partido se aplican uno detrás de otro (estado e idempotencia).
        // (ToListAsync sin más operadores: EF no envuelve el SQL en una subconsulta.)
        var match = isRelational
            ? (await db.Matches
                .FromSql($"SELECT * FROM app.matches WHERE id = {matchId} AND team_id = {teamId} FOR UPDATE")
                .ToListAsync(ct)).SingleOrDefault()
            : await db.Matches.SingleOrDefaultAsync(m => m.Id == matchId && m.TeamId == teamId, ct);
        if (match is null)
        {
            throw new NotFoundException("El partido no existe.");
        }

        // --- Idempotencia: eventos que ya se habían recibido -------------
        var uuids = items.Select(e => e.ClientUuid!.Value).ToList();
        var existing = await db.MatchEvents
            .AsNoTracking()
            .Where(e => uuids.Contains(e.ClientUuid))
            .Select(e => new { e.ClientUuid, e.Id, e.MatchId })
            .ToDictionaryAsync(e => e.ClientUuid, ct);

        var foreign = existing.Values.FirstOrDefault(e => e.MatchId != matchId);
        if (foreign is not null)
        {
            throw new ConflictException($"El clientUuid {foreign.ClientUuid} ya se usó en otro partido.");
        }

        var pending = items.Where(e => !existing.ContainsKey(e.ClientUuid!.Value)).ToList();

        // --- Datos de referencia para validar ----------------------------
        var playerIds = pending.Where(e => e.PlayerId is not null).Select(e => e.PlayerId!.Value).Distinct().ToList();
        var teamPlayers = (await db.Players
            .AsNoTracking()
            .Where(p => p.TeamId == teamId && playerIds.Contains(p.Id))
            .Select(p => p.Id)
            .ToListAsync(ct)).ToHashSet();

        var changeablePositions = (await db.Positions
            .AsNoTracking()
            .Where(p => p.Changeable)
            .Select(p => p.Id)
            .ToListAsync(ct)).ToHashSet();

        var cardIds = (await db.Cards.AsNoTracking().Select(c => c.Id).ToListAsync(ct)).ToHashSet();

        // Eventos ya guardados de este partido, para resolver los void.
        var stored = await db.MatchEvents
            .AsNoTracking()
            .Where(e => e.MatchId == matchId)
            .Select(e => new { e.Id, e.ClientUuid, e.Type, e.TargetEventId })
            .ToListAsync(ct);
        var storedById = stored.ToDictionary(e => e.Id);
        var storedByUuid = stored.ToDictionary(e => e.ClientUuid);
        var voidedIds = stored
            .Where(e => e.Type == MatchEventTypes.Void && e.TargetEventId is not null)
            .Select(e => e.TargetEventId!.Value)
            .ToHashSet();

        // --- Validación y creación, en orden ------------------------------
        var state = match.State;
        var created = new Dictionary<Guid, MatchEvent>();
        var voidedInBatch = new HashSet<Guid>();

        for (var i = 0; i < items.Count; i++)
        {
            var item = items[i];
            var uuid = item.ClientUuid!.Value;
            if (existing.ContainsKey(uuid))
            {
                continue;
            }

            string Prefix() => $"Evento {i + 1} ({item.Type}, {uuid}): ";

            if (item.TargetEventId is not null && item.TargetClientUuid is not null)
            {
                throw new ValidationException(Prefix() + "indica targetEventId o targetClientUuid, no los dos.");
            }

            var data = new MatchEventData(
                item.Type, item.PlayerId, item.FromPositionId, item.ToPositionId, item.CardId,
                item.TargetEventId ?? (item.TargetClientUuid is null ? null : 0));
            Fail(Prefix(), MatchEventRules.ValidateFields(data));

            if (item.PlayerId is not null && !teamPlayers.Contains(item.PlayerId.Value))
            {
                throw new ValidationException(Prefix() + $"el jugador {item.PlayerId} no existe en el equipo.");
            }
            if (item.FromPositionId is not null && !changeablePositions.Contains(item.FromPositionId.Value))
            {
                throw new ValidationException(Prefix() + $"la posición {item.FromPositionId} no existe o no admite cambios.");
            }
            if (item.ToPositionId is not null && !changeablePositions.Contains(item.ToPositionId.Value))
            {
                throw new ValidationException(Prefix() + $"la posición {item.ToPositionId} no existe o no admite cambios.");
            }
            if (item.CardId is not null && !cardIds.Contains(item.CardId.Value))
            {
                throw new ValidationException(Prefix() + $"la tarjeta {item.CardId} no existe.");
            }

            Fail(Prefix(), MatchEventRules.TryApply(state, item.Type, out var newState));

            var entity = new MatchEvent
            {
                ClientUuid = uuid,
                MatchId = matchId,
                TeamId = teamId,
                Type = item.Type,
                EventTime = DateTimes.ToUtc(item.EventTime!.Value, "eventTime"),
                PlayerId = item.PlayerId,
                FromPositionId = item.FromPositionId,
                ToPositionId = item.ToPositionId,
                CardId = item.CardId,
            };

            if (item.Type == MatchEventTypes.Void)
            {
                ResolveVoidTarget(item, entity, Prefix());
            }

            created[uuid] = entity;
            db.MatchEvents.Add(entity);
            state = newState;
        }

        match.State = state;
        await db.SaveChangesAsync(ct);
        if (transaction is not null)
        {
            await transaction.CommitAsync(ct);
        }

        var mappings = items
            .Select(e => e.ClientUuid!.Value)
            .Select(uuid => existing.TryGetValue(uuid, out var old)
                ? new MatchEventMapping(uuid, old.Id, false)
                : new MatchEventMapping(uuid, created[uuid].Id, true))
            .ToList();

        var score = await CalculateScoreAsync(matchId, ct);
        return new CreateMatchEventsResponse(mappings, match.State, new ScoreDto(score.Own, score.Opponent));

        // Resuelve el evento anulado: guardado (por id o uuid) o del mismo lote.
        void ResolveVoidTarget(CreateMatchEventRequest item, MatchEvent entity, string prefix)
        {
            if (item.TargetClientUuid is { } targetUuid && created.TryGetValue(targetUuid, out var inBatch))
            {
                Fail(prefix, MatchEventRules.ValidateVoidTarget(
                    matchId, new VoidTarget(matchId, inBatch.Type, voidedInBatch.Contains(targetUuid))));
                entity.TargetEvent = inBatch;
                voidedInBatch.Add(targetUuid);
                return;
            }

            var target = item.TargetEventId is { } targetId
                ? storedById.GetValueOrDefault(targetId)
                : storedByUuid.GetValueOrDefault(item.TargetClientUuid!.Value);

            if (target is null)
            {
                // Puede existir pero ser de otro partido: se informa igual que el trigger.
                Fail(prefix, item.TargetEventId is not null && db.MatchEvents.Any(e => e.Id == item.TargetEventId)
                    ? "El evento anulado debe pertenecer al mismo partido."
                    : "El evento a anular no existe.");
            }

            Fail(prefix, MatchEventRules.ValidateVoidTarget(
                matchId, new VoidTarget(matchId, target!.Type, voidedIds.Contains(target.Id))));
            entity.TargetEventId = target.Id;
            voidedIds.Add(target.Id);
        }
    }

    private static void Fail(string prefix, string? error)
    {
        if (error is not null)
        {
            throw new ValidationException(prefix + error);
        }
    }

    private async Task<Score> CalculateScoreAsync(int matchId, CancellationToken ct)
    {
        var events = await db.MatchEvents
            .AsNoTracking()
            .Where(e => e.MatchId == matchId &&
                (e.Type == MatchEventTypes.Goal || e.Type == MatchEventTypes.OpponentGoal || e.Type == MatchEventTypes.Void))
            .Select(e => new ScoreEvent(e.Id, e.Type, e.TargetEventId))
            .ToListAsync(ct);
        return MatchScore.Calculate(events);
    }
}
