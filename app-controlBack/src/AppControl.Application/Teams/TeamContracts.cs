using System.ComponentModel.DataAnnotations;

namespace AppControl.Application.Teams;

public sealed record TeamDto(int Id, string Name, string? CrestUrl, DateTime CreatedAt);

/// <summary>Resultado de crear un equipo: incluye un JWT nuevo con team_id, para no pedir login otra vez.</summary>
public sealed record CreateTeamResult(
    TeamDto Team, string Token, DateTime ExpiresAt, string TeamRole, IReadOnlyList<string> AppRoles);

public sealed record SaveTeamRequest(
    [Required(ErrorMessage = "El nombre es obligatorio.")]
    [StringLength(100, MinimumLength = 1, ErrorMessage = "El nombre debe tener entre 1 y 100 caracteres.")]
    string Name,
    [Url(ErrorMessage = "El escudo debe ser una URL válida.")]
    [StringLength(500)]
    string? CrestUrl);

public sealed record TeamMemberDto(int UserId, string Email, string Role);

public sealed record AddTeamMemberRequest(
    [Required(ErrorMessage = "El correo es obligatorio.")]
    [EmailAddress(ErrorMessage = "Introduce un correo válido.")]
    string Email,
    [Required(ErrorMessage = "El rol es obligatorio.")]
    [RegularExpression("^(owner|coach|delegate)$", ErrorMessage = "El rol debe ser owner, coach o delegate.")]
    string Role);

public interface ITeamService
{
    /// <summary>Crea un equipo y deja al usuario actual como owner. Devuelve también un JWT con team_id.</summary>
    Task<CreateTeamResult> CreateAsync(SaveTeamRequest request, CancellationToken ct);

    Task<TeamDto> GetCurrentAsync(CancellationToken ct);

    Task<TeamDto> UpdateCurrentAsync(SaveTeamRequest request, CancellationToken ct);

    Task<IReadOnlyList<TeamMemberDto>> GetMembersAsync(CancellationToken ct);

    /// <summary>Añade al equipo actual un usuario ya registrado.</summary>
    Task<TeamMemberDto> AddMemberAsync(AddTeamMemberRequest request, CancellationToken ct);

    Task RemoveMemberAsync(int userId, CancellationToken ct);

    Task<List<TeamDto>> GetTeamsOfUserAsync(int userId, CancellationToken ct);
}
