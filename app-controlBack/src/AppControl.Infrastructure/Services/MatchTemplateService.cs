using AppControl.Application.Common;
using AppControl.Application.MatchTemplates;
using AppControl.Infrastructure.Entities;
using AppControl.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace AppControl.Infrastructure.Services;

public sealed class MatchTemplateService(AppControlDbContext db, ICurrentUser currentUser) : IMatchTemplateService
{
    public async Task<IReadOnlyList<MatchTemplateDto>> GetAllAsync(CancellationToken ct)
    {
        var teamId = currentUser.TeamId;
        return await db.MatchTemplates
            .AsNoTracking()
            .Where(t => t.TeamId == teamId)
            .OrderBy(t => t.Name)
            .Select(t => new MatchTemplateDto(t.Id, t.Name, t.Address, t.DurationMin))
            .ToListAsync(ct);
    }

    public async Task<MatchTemplateDto> GetAsync(int id, CancellationToken ct) =>
        ToDto(await FindAsync(id, ct));

    public async Task<MatchTemplateDto> CreateAsync(SaveMatchTemplateRequest request, CancellationToken ct)
    {
        var template = new MatchTemplate
        {
            TeamId = currentUser.TeamId,
            Name = request.Name.Trim(),
            Address = Normalize(request.Address),
            DurationMin = request.DurationMin,
        };
        db.MatchTemplates.Add(template);
        await db.SaveChangesAsync(ct);

        return ToDto(template);
    }

    public async Task<MatchTemplateDto> UpdateAsync(int id, SaveMatchTemplateRequest request, CancellationToken ct)
    {
        var template = await FindAsync(id, ct);
        template.Name = request.Name.Trim();
        template.Address = Normalize(request.Address);
        template.DurationMin = request.DurationMin;
        await db.SaveChangesAsync(ct);

        return ToDto(template);
    }

    public async Task DeleteAsync(int id, CancellationToken ct)
    {
        var template = await FindAsync(id, ct);

        // En Postgres lo hace ON DELETE SET NULL; se repite aquí para que
        // el contexto quede coherente (y para los tests en memoria).
        await foreach (var match in db.Matches.Where(m => m.TemplateId == id).AsAsyncEnumerable().WithCancellation(ct))
        {
            match.TemplateId = null;
        }

        db.MatchTemplates.Remove(template);
        await db.SaveChangesAsync(ct);
    }

    private async Task<MatchTemplate> FindAsync(int id, CancellationToken ct)
    {
        var teamId = currentUser.TeamId;
        return await db.MatchTemplates.SingleOrDefaultAsync(t => t.Id == id && t.TeamId == teamId, ct)
            ?? throw new NotFoundException("La plantilla no existe.");
    }

    private static string? Normalize(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static MatchTemplateDto ToDto(MatchTemplate t) => new(t.Id, t.Name, t.Address, t.DurationMin);
}
