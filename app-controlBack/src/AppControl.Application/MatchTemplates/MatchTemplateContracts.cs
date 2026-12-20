using System.ComponentModel.DataAnnotations;

namespace AppControl.Application.MatchTemplates;

public sealed record MatchTemplateDto(int Id, string Name, string? Address, int DurationMin);

public sealed record SaveMatchTemplateRequest(
    [Required(ErrorMessage = "El nombre es obligatorio.")]
    [StringLength(100, MinimumLength = 1, ErrorMessage = "El nombre debe tener entre 1 y 100 caracteres.")]
    string Name,
    [StringLength(200, ErrorMessage = "La dirección no puede superar 200 caracteres.")]
    string? Address,
    [Range(1, 240, ErrorMessage = "La duración debe estar entre 1 y 240 minutos.")]
    int DurationMin);

public interface IMatchTemplateService
{
    Task<IReadOnlyList<MatchTemplateDto>> GetAllAsync(CancellationToken ct);

    Task<MatchTemplateDto> GetAsync(int id, CancellationToken ct);

    Task<MatchTemplateDto> CreateAsync(SaveMatchTemplateRequest request, CancellationToken ct);

    Task<MatchTemplateDto> UpdateAsync(int id, SaveMatchTemplateRequest request, CancellationToken ct);

    /// <summary>Los partidos creados desde la plantilla se conservan (template_id pasa a null).</summary>
    Task DeleteAsync(int id, CancellationToken ct);
}
