using AppControl.Application.Common;
using AppControl.Application.Players;
using AppControl.Domain.Players;
using AppControl.Infrastructure.Entities;
using AppControl.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace AppControl.Infrastructure.Services;

public sealed class PlayerService(AppControlDbContext db, ICurrentUser currentUser) : IPlayerService
{
    public async Task<IReadOnlyList<PlayerDto>> GetAllAsync(string? state, CancellationToken ct)
    {
        if (state is not null && !PlayerStates.All.Contains(state))
        {
            throw new ValidationException("El estado debe ser active o inactive.");
        }

        var teamId = currentUser.TeamId;
        var query = db.Players.AsNoTracking().Where(p => p.TeamId == teamId);
        if (state is not null)
        {
            query = query.Where(p => p.State == state);
        }

        return await query
            .OrderBy(p => p.PositionId)
            .ThenBy(p => p.Dorsal == null)
            .ThenBy(p => p.Dorsal)
            .ThenBy(p => p.Surname)
            .Select(p => new PlayerDto(
                p.Id, p.Name, p.Surname, p.PositionId, p.Position.Name, p.Dorsal, p.PhotoUrl, p.State))
            .ToListAsync(ct);
    }

    public async Task<PlayerDto> GetAsync(int id, CancellationToken ct)
    {
        var player = await FindAsync(id, ct);
        return await ToDtoAsync(player, ct);
    }

    public async Task<PlayerDto> CreateAsync(CreatePlayerRequest request, CancellationToken ct)
    {
        var teamId = currentUser.TeamId;
        var dorsal = await ValidateAsync(teamId, null, request.PositionId, request.Dorsal, ct);

        var player = new Player
        {
            TeamId = teamId,
            Name = request.Name.Trim(),
            Surname = request.Surname.Trim(),
            PositionId = request.PositionId,
            Dorsal = dorsal,
            PhotoUrl = Normalize(request.PhotoUrl),
            State = PlayerStates.Active,
        };
        db.Players.Add(player);
        await db.SaveChangesAsync(ct);

        return await ToDtoAsync(player, ct);
    }

    public async Task<PlayerDto> UpdateAsync(int id, UpdatePlayerRequest request, CancellationToken ct)
    {
        var player = await FindAsync(id, ct);
        var dorsal = await ValidateAsync(player.TeamId, player.Id, request.PositionId, request.Dorsal, ct);

        player.Name = request.Name.Trim();
        player.Surname = request.Surname.Trim();
        player.PositionId = request.PositionId;
        player.Dorsal = dorsal;
        player.PhotoUrl = Normalize(request.PhotoUrl);
        player.State = request.State;
        await db.SaveChangesAsync(ct);

        return await ToDtoAsync(player, ct);
    }

    public async Task DeleteAsync(int id, CancellationToken ct)
    {
        var player = await FindAsync(id, ct);

        var hasHistory =
            await db.MatchEvents.AnyAsync(e => e.PlayerId == id, ct) ||
            await db.MatchSquads.AnyAsync(s => s.PlayerId == id, ct) ||
            await db.TrainingAttendances.AnyAsync(a => a.PlayerId == id, ct);
        if (hasHistory)
        {
            throw new ConflictException(
                "El jugador tiene partidos o entrenamientos registrados. Dalo de baja (state = inactive) en lugar de borrarlo.");
        }

        db.Players.Remove(player);
        await db.SaveChangesAsync(ct);
    }

    private async Task<Player> FindAsync(int id, CancellationToken ct)
    {
        var teamId = currentUser.TeamId;
        return await db.Players.SingleOrDefaultAsync(p => p.Id == id && p.TeamId == teamId, ct)
            ?? throw new NotFoundException("El jugador no existe.");
    }

    /// <summary>Comprueba posición y dorsal. Devuelve el dorsal a guardar.</summary>
    private async Task<int?> ValidateAsync(int teamId, int? playerId, int positionId, int? dorsal, CancellationToken ct)
    {
        var position = await db.Positions.AsNoTracking().SingleOrDefaultAsync(p => p.Id == positionId, ct)
            ?? throw new ValidationException("La posición no existe.");

        // Delegado y entrenador (no juegan) no llevan dorsal.
        if (!position.PlaysOnField)
        {
            if (dorsal is not null)
            {
                throw new ValidationException($"Un {position.Name.ToLowerInvariant()} no lleva dorsal.");
            }
            return null;
        }

        if (dorsal is not null &&
            await db.Players.AnyAsync(p => p.TeamId == teamId && p.Dorsal == dorsal && p.Id != playerId, ct))
        {
            throw new ConflictException($"El dorsal {dorsal} ya lo lleva otro jugador del equipo.");
        }

        return dorsal;
    }

    private async Task<PlayerDto> ToDtoAsync(Player p, CancellationToken ct)
    {
        var positionName = await db.Positions
            .Where(x => x.Id == p.PositionId)
            .Select(x => x.Name)
            .SingleAsync(ct);
        return new PlayerDto(p.Id, p.Name, p.Surname, p.PositionId, positionName, p.Dorsal, p.PhotoUrl, p.State);
    }

    private static string? Normalize(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
