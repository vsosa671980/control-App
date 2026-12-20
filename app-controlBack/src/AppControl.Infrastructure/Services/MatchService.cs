using AppControl.Application.Common;
using AppControl.Application.Matches;
using AppControl.Domain.Matches;
using AppControl.Domain.Players;
using AppControl.Infrastructure.Entities;
using AppControl.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace AppControl.Infrastructure.Services;

public sealed class MatchService(AppControlDbContext db, ICurrentUser currentUser) : IMatchService
{
    public async Task<IReadOnlyList<MatchDto>> GetAllAsync(
        string? state, DateTime? from, DateTime? to, CancellationToken ct)
    {
        if (state is not null && !MatchStates.All.Contains(state))
        {
            throw new ValidationException("Estado no válido. Usa scheduled, in_progress, half_time o finished.");
        }

        var teamId = currentUser.TeamId;
        var query = db.Matches.AsNoTracking().Where(m => m.TeamId == teamId);
        if (state is not null)
        {
            query = query.Where(m => m.State == state);
        }
        if (from is not null)
        {
            var fromUtc = DateTimes.ToUtc(from.Value, "from");
            query = query.Where(m => m.MatchDate >= fromUtc);
        }
        if (to is not null)
        {
            var toUtc = DateTimes.ToUtc(to.Value, "to");
            query = query.Where(m => m.MatchDate <= toUtc);
        }

        var matches = await query.OrderByDescending(m => m.MatchDate).ToListAsync(ct);
        var scores = await ScoresAsync(matches.Select(m => m.Id).ToList(), ct);

        return matches.Select(m => ToDto(m, scores.GetValueOrDefault(m.Id, new Score(0, 0)))).ToList();
    }

    public async Task<MatchDto> GetAsync(int id, CancellationToken ct)
    {
        var match = await FindAsync(id, ct);
        return await ToDtoAsync(match, ct);
    }

    public async Task<MatchDto> CreateAsync(CreateMatchRequest request, CancellationToken ct)
    {
        var teamId = currentUser.TeamId;
        var address = Normalize(request.Address);
        var duration = request.DurationMin;

        // Se copia la configuración de la plantilla: editarla después no cambia el partido.
        if (request.TemplateId is not null)
        {
            var template = await db.MatchTemplates
                .AsNoTracking()
                .SingleOrDefaultAsync(t => t.Id == request.TemplateId && t.TeamId == teamId, ct)
                ?? throw new ValidationException("La plantilla no existe.");
            address ??= template.Address;
            duration ??= template.DurationMin;
        }

        if (address is null)
        {
            throw new ValidationException("La dirección es obligatoria (o indica una plantilla que la tenga).");
        }
        if (duration is null)
        {
            throw new ValidationException("La duración es obligatoria (o indica una plantilla).");
        }

        var match = new Match
        {
            TeamId = teamId,
            TemplateId = request.TemplateId,
            MatchDate = DateTimes.ToUtc(request.MatchDate!.Value, "matchDate"),
            Address = address,
            DurationMin = duration.Value,
            State = MatchStates.Scheduled,
        };
        db.Matches.Add(match);
        await db.SaveChangesAsync(ct);

        return ToDto(match, new Score(0, 0));
    }

    public async Task<MatchDto> UpdateAsync(int id, UpdateMatchRequest request, CancellationToken ct)
    {
        var match = await FindAsync(id, ct);
        RequireScheduled(match, "editar");

        match.MatchDate = DateTimes.ToUtc(request.MatchDate!.Value, "matchDate");
        match.Address = request.Address.Trim();
        match.DurationMin = request.DurationMin;
        await db.SaveChangesAsync(ct);

        return ToDto(match, new Score(0, 0));
    }

    public async Task DeleteAsync(int id, CancellationToken ct)
    {
        var match = await FindAsync(id, ct);
        RequireScheduled(match, "borrar");

        db.MatchSquads.RemoveRange(db.MatchSquads.Where(s => s.MatchId == id));
        db.Matches.Remove(match);
        await db.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<SquadPlayerDto>> GetSquadAsync(int matchId, CancellationToken ct)
    {
        await FindAsync(matchId, ct);
        return await QuerySquadAsync(matchId, ct);
    }

    public async Task<IReadOnlyList<SquadPlayerDto>> ReplaceSquadAsync(
        int matchId, UpdateSquadRequest request, CancellationToken ct)
    {
        var match = await FindAsync(matchId, ct);
        RequireScheduled(match, "cambiar la convocatoria de");

        var entries = request.Players;
        var duplicated = entries.GroupBy(e => e.PlayerId).FirstOrDefault(g => g.Count() > 1);
        if (duplicated is not null)
        {
            throw new ValidationException($"El jugador {duplicated.Key} aparece repetido.");
        }

        var ids = entries.Select(e => e.PlayerId).ToList();
        var players = await db.Players
            .AsNoTracking()
            .Where(p => p.TeamId == match.TeamId && ids.Contains(p.Id))
            .Select(p => new { p.Id, p.State, p.Position.PlaysOnField })
            .ToDictionaryAsync(p => p.Id, ct);

        var positionIds = entries.Where(e => e.PositionId.HasValue).Select(e => e.PositionId!.Value).Distinct().ToList();
        var validPositions = positionIds.Count == 0
            ? new HashSet<int>()
            : (await db.Positions.AsNoTracking().Where(p => positionIds.Contains(p.Id)).Select(p => p.Id).ToListAsync(ct)).ToHashSet();

        foreach (var entry in entries)
        {
            if (entry.PositionId is { } positionId && !validPositions.Contains(positionId))
            {
                throw new ValidationException($"La posición {positionId} no existe.");
            }
            if (!players.TryGetValue(entry.PlayerId, out var player))
            {
                throw new ValidationException($"El jugador {entry.PlayerId} no existe en el equipo.");
            }
            if (player.State != PlayerStates.Active)
            {
                throw new ValidationException($"El jugador {entry.PlayerId} está de baja.");
            }
            if (entry.IsStarter && !player.PlaysOnField)
            {
                throw new ValidationException($"El jugador {entry.PlayerId} no juega (delegado o entrenador) y no puede ser titular.");
            }
        }

        db.MatchSquads.RemoveRange(db.MatchSquads.Where(s => s.MatchId == matchId));
        db.MatchSquads.AddRange(entries.Select(e => new MatchSquad
        {
            MatchId = matchId,
            TeamId = match.TeamId,
            PlayerId = e.PlayerId,
            IsStarter = e.IsStarter,
            PositionId = e.PositionId,
        }));
        await db.SaveChangesAsync(ct);

        return await QuerySquadAsync(matchId, ct);
    }

    private async Task<IReadOnlyList<SquadPlayerDto>> QuerySquadAsync(int matchId, CancellationToken ct) =>
        await db.MatchSquads
            .AsNoTracking()
            .Where(s => s.MatchId == matchId)
            .OrderByDescending(s => s.IsStarter)
            .ThenBy(s => s.Player.PositionId)
            .ThenBy(s => s.Player.Dorsal)
            .Select(s => new SquadPlayerDto(
                s.PlayerId, s.Player.Name, s.Player.Surname, s.PositionId ?? s.Player.PositionId, s.Player.Dorsal, s.IsStarter))
            .ToListAsync(ct);

    private async Task<Match> FindAsync(int id, CancellationToken ct)
    {
        var teamId = currentUser.TeamId;
        return await db.Matches.SingleOrDefaultAsync(m => m.Id == id && m.TeamId == teamId, ct)
            ?? throw new NotFoundException("El partido no existe.");
    }

    private static void RequireScheduled(Match match, string action)
    {
        if (match.State != MatchStates.Scheduled)
        {
            throw new ConflictException($"No se puede {action} un partido que ya ha empezado.");
        }
    }

    private async Task<Dictionary<int, Score>> ScoresAsync(IReadOnlyCollection<int> matchIds, CancellationToken ct)
    {
        if (matchIds.Count == 0)
        {
            return [];
        }

        var events = await db.MatchEvents
            .AsNoTracking()
            .Where(e => matchIds.Contains(e.MatchId) &&
                (e.Type == MatchEventTypes.Goal || e.Type == MatchEventTypes.OpponentGoal || e.Type == MatchEventTypes.Void))
            .Select(e => new { e.MatchId, e.Id, e.Type, e.TargetEventId })
            .ToListAsync(ct);

        return events
            .GroupBy(e => e.MatchId)
            .ToDictionary(
                g => g.Key,
                g => MatchScore.Calculate(g.Select(e => new ScoreEvent(e.Id, e.Type, e.TargetEventId))));
    }

    private async Task<MatchDto> ToDtoAsync(Match match, CancellationToken ct)
    {
        var scores = await ScoresAsync([match.Id], ct);
        return ToDto(match, scores.GetValueOrDefault(match.Id, new Score(0, 0)));
    }

    private static MatchDto ToDto(Match m, Score score) => new(
        m.Id, m.TemplateId, DateTimes.AsUtc(m.MatchDate), m.Address, m.DurationMin, m.State,
        new ScoreDto(score.Own, score.Opponent));

    private static string? Normalize(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
