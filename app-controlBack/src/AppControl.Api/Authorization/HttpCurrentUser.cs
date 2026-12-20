using System.Globalization;
using AppControl.Application.Common;
using AppControl.Infrastructure.Auth;

namespace AppControl.Api.Authorization;

/// <summary>Lee el usuario y su equipo de los claims del JWT de la petición.</summary>
public sealed class HttpCurrentUser(IHttpContextAccessor accessor) : ICurrentUser
{
    public int UserId => ReadInt("sub")
        ?? throw new UnauthorizedAccessException("El token no identifica al usuario.");

    public int TeamId => ReadInt(JwtTokenService.TeamIdClaim)
        ?? throw new ForbiddenException("El usuario no pertenece a ningún equipo. Crea uno o pide que te añadan.");

    public string? TeamRole => accessor.HttpContext?.User.FindFirst("role")?.Value;

    private int? ReadInt(string claimType)
    {
        var value = accessor.HttpContext?.User.FindFirst(claimType)?.Value;
        return int.TryParse(value, NumberStyles.None, CultureInfo.InvariantCulture, out var id) ? id : null;
    }
}
