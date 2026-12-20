namespace AppControl.Application.Common;

/// <summary>
/// Usuario de la petición actual, leído del JWT. Todas las consultas de
/// datos de equipo se filtran por <see cref="TeamId"/>: sustituye a RLS.
/// </summary>
public interface ICurrentUser
{
    int UserId { get; }

    /// <summary>Equipo activo (claim team_id). Lanza ForbiddenException si no tiene.</summary>
    int TeamId { get; }

    /// <summary>Rol en el equipo (owner, coach, delegate) o null.</summary>
    string? TeamRole { get; }
}
