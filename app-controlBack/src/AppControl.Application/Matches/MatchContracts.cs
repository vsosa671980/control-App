using System.ComponentModel.DataAnnotations;

namespace AppControl.Application.Matches;

public sealed record ScoreDto(int Own, int Opponent);

public sealed record MatchDto(
    int Id,
    int? TemplateId,
    DateTime MatchDate,
    string Address,
    int DurationMin,
    string State,
    ScoreDto Score);

/// <summary>
/// Si se indica TemplateId, la dirección y la duración que falten se copian
/// de la plantilla. Editar la plantilla después no cambia el partido.
/// </summary>
public sealed record CreateMatchRequest(
    [Required(ErrorMessage = "La fecha es obligatoria.")]
    DateTime? MatchDate,
    [StringLength(200, ErrorMessage = "La dirección no puede superar 200 caracteres.")]
    string? Address,
    [Range(1, 240, ErrorMessage = "La duración debe estar entre 1 y 240 minutos.")]
    int? DurationMin,
    int? TemplateId);

public sealed record UpdateMatchRequest(
    [Required(ErrorMessage = "La fecha es obligatoria.")]
    DateTime? MatchDate,
    [Required(ErrorMessage = "La dirección es obligatoria.")]
    [StringLength(200, MinimumLength = 1, ErrorMessage = "La dirección debe tener entre 1 y 200 caracteres.")]
    string Address,
    [Range(1, 240, ErrorMessage = "La duración debe estar entre 1 y 240 minutos.")]
    int DurationMin);

public sealed record SquadPlayerDto(
    int PlayerId,
    string Name,
    string Surname,
    int PositionId,
    int? Dorsal,
    bool IsStarter);

public sealed record SquadEntry(
    [Range(1, int.MaxValue, ErrorMessage = "playerId no es válido.")]
    int PlayerId,
    bool IsStarter,
    [Range(1, int.MaxValue, ErrorMessage = "positionId no es válido.")]
    int? PositionId = null);

public sealed record UpdateSquadRequest(
    [Required(ErrorMessage = "La lista de jugadores es obligatoria.")]
    IReadOnlyList<SquadEntry> Players);

public interface IMatchService
{
    Task<IReadOnlyList<MatchDto>> GetAllAsync(string? state, DateTime? from, DateTime? to, CancellationToken ct);

    Task<MatchDto> GetAsync(int id, CancellationToken ct);

    Task<MatchDto> CreateAsync(CreateMatchRequest request, CancellationToken ct);

    /// <summary>Solo partidos sin empezar.</summary>
    Task<MatchDto> UpdateAsync(int id, UpdateMatchRequest request, CancellationToken ct);

    /// <summary>Solo partidos sin empezar.</summary>
    Task DeleteAsync(int id, CancellationToken ct);

    Task<IReadOnlyList<SquadPlayerDto>> GetSquadAsync(int matchId, CancellationToken ct);

    /// <summary>Sustituye la convocatoria completa. Solo partidos sin empezar.</summary>
    Task<IReadOnlyList<SquadPlayerDto>> ReplaceSquadAsync(int matchId, UpdateSquadRequest request, CancellationToken ct);
}
