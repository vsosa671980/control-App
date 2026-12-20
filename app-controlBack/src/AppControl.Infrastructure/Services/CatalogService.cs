using AppControl.Application.Catalogs;
using AppControl.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace AppControl.Infrastructure.Services;

public sealed class CatalogService(AppControlDbContext db) : ICatalogService
{
    public async Task<IReadOnlyList<PositionDto>> GetPositionsAsync(CancellationToken ct) =>
        await db.Positions
            .AsNoTracking()
            .OrderBy(p => p.Id)
            .Select(p => new PositionDto(p.Id, p.Name, p.PlaysOnField, p.Changeable))
            .ToListAsync(ct);

    public async Task<IReadOnlyList<CardDto>> GetCardsAsync(CancellationToken ct) =>
        await db.Cards
            .AsNoTracking()
            .OrderBy(c => c.Id)
            .Select(c => new CardDto(c.Id, c.Description))
            .ToListAsync(ct);
}
