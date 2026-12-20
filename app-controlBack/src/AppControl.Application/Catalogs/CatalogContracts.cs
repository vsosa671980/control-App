namespace AppControl.Application.Catalogs;

public sealed record PositionDto(int Id, string Name, bool PlaysOnField, bool Changeable);

public sealed record CardDto(int Id, string Description);

/// <summary>Catálogos de solo lectura (posiciones y tarjetas).</summary>
public interface ICatalogService
{
    Task<IReadOnlyList<PositionDto>> GetPositionsAsync(CancellationToken ct);

    Task<IReadOnlyList<CardDto>> GetCardsAsync(CancellationToken ct);
}
