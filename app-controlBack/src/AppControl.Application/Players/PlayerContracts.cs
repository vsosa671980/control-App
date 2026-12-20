using System.ComponentModel.DataAnnotations;

namespace AppControl.Application.Players;

public sealed record PlayerDto(
    int Id,
    string Name,
    string Surname,
    int PositionId,
    string PositionName,
    int? Dorsal,
    string? PhotoUrl,
    string State);

public sealed record CreatePlayerRequest(
    [Required(ErrorMessage = "El nombre es obligatorio.")]
    [StringLength(50, MinimumLength = 1, ErrorMessage = "El nombre debe tener entre 1 y 50 caracteres.")]
    string Name,
    [Required(ErrorMessage = "Los apellidos son obligatorios.")]
    [StringLength(80, MinimumLength = 1, ErrorMessage = "Los apellidos deben tener entre 1 y 80 caracteres.")]
    string Surname,
    [Range(1, int.MaxValue, ErrorMessage = "La posición es obligatoria.")]
    int PositionId,
    [Range(0, 99, ErrorMessage = "El dorsal debe estar entre 0 y 99.")]
    int? Dorsal,
    [Url(ErrorMessage = "La foto debe ser una URL válida.")]
    [StringLength(500)]
    string? PhotoUrl);

public sealed record UpdatePlayerRequest(
    [Required(ErrorMessage = "El nombre es obligatorio.")]
    [StringLength(50, MinimumLength = 1, ErrorMessage = "El nombre debe tener entre 1 y 50 caracteres.")]
    string Name,
    [Required(ErrorMessage = "Los apellidos son obligatorios.")]
    [StringLength(80, MinimumLength = 1, ErrorMessage = "Los apellidos deben tener entre 1 y 80 caracteres.")]
    string Surname,
    [Range(1, int.MaxValue, ErrorMessage = "La posición es obligatoria.")]
    int PositionId,
    [Range(0, 99, ErrorMessage = "El dorsal debe estar entre 0 y 99.")]
    int? Dorsal,
    [Url(ErrorMessage = "La foto debe ser una URL válida.")]
    [StringLength(500)]
    string? PhotoUrl,
    [Required(ErrorMessage = "El estado es obligatorio.")]
    [RegularExpression("^(active|inactive)$", ErrorMessage = "El estado debe ser active o inactive.")]
    string State);

public interface IPlayerService
{
    Task<IReadOnlyList<PlayerDto>> GetAllAsync(string? state, CancellationToken ct);

    Task<PlayerDto> GetAsync(int id, CancellationToken ct);

    Task<PlayerDto> CreateAsync(CreatePlayerRequest request, CancellationToken ct);

    Task<PlayerDto> UpdateAsync(int id, UpdatePlayerRequest request, CancellationToken ct);

    /// <summary>Solo si no tiene historial (eventos, convocatorias, asistencia). Si lo tiene, hay que darlo de baja.</summary>
    Task DeleteAsync(int id, CancellationToken ct);
}
