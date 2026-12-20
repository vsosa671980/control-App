using AppControl.Api.Contracts.Auth;
using AppControl.Application.Auth;
using AppControl.Infrastructure.Auth;
using AppControl.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace AppControl.Api.Controllers;

[ApiController]
[Route("api/auth")]
[Tags("Auth")]
public sealed class AuthController(
    AppControlDbContext db,
    IPasswordHasher passwordHasher,
    IJwtTokenService tokenService) : ControllerBase
{
    /// <summary>Valida email y contraseña y devuelve un JWT con el equipo del usuario, si tiene uno.</summary>
    [HttpPost("login")]
    [AllowAnonymous]
    [ProducesResponseType<LoginResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Login(LoginRequest request, CancellationToken ct)
    {
        var email = request.Email.Trim().ToLowerInvariant();

        var user = await db.Users
           .AsNoTracking()
           .Include(u => u.TeamMembers)
           .Include(u => u.UserRoles)
               .ThenInclude(ur => ur.Rol)
           .SingleOrDefaultAsync(u => u.Email == email, ct);

        // Mismo mensaje si no existe el usuario o la contraseña es incorrecta,
        // para no revelar qué emails están registrados.
        if (user is null || !passwordHasher.Verify(request.Password, user.PasswordHash))
        {
            return Problem(
                statusCode: StatusCodes.Status401Unauthorized,
                title: "Email o contraseña incorrectos.");
        }

        // El selector permite cambiar después a cualquier equipo del usuario.
        var membership = user.TeamMembers.OrderBy(m => m.TeamId).FirstOrDefault();  

        var appRoles = user.UserRoles
            .Select(ur => ur.Rol.Description)
            .Distinct()
            .ToArray();
        var token = tokenService.Create(
            user.Id, user.Email, membership?.TeamId, membership?.Role, appRoles);

        return Ok(new LoginResponse(token.Token, token.ExpiresAt, membership?.TeamId, membership?.Role, appRoles));
    }

    /// <summary>Selecciona un equipo al que pertenece el usuario y devuelve un JWT para ese equipo.</summary>
    [HttpPost("team/{teamId:int}")]
    [Authorize]
    [ProducesResponseType<LoginResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> SelectTeam(int teamId, CancellationToken ct)
    {
        if (!int.TryParse(User.FindFirst("sub")?.Value, out var userId))
            return Unauthorized();

        var user = await db.Users
            .AsNoTracking()
            .Include(u => u.TeamMembers)
            .Include(u => u.UserRoles)
                .ThenInclude(ur => ur.Rol)
            .SingleOrDefaultAsync(u => u.Id == userId, ct);

        var membership = user?.TeamMembers.SingleOrDefault(m => m.TeamId == teamId);
        if (membership is null)
            return Forbid();

        var appRoles = user!.UserRoles.Select(ur => ur.Rol.Description).Distinct().ToArray();
        var token = tokenService.Create(user.Id, user.Email, membership.TeamId, membership.Role, appRoles);
        return Ok(new LoginResponse(token.Token, token.ExpiresAt, membership.TeamId, membership.Role, appRoles));
    }

    //[HttpGet("recoverPassword")]
    //public IActionResult RecoverPassword([FromBody] RecoverPasswordRequest request)
    //{
    //    // find if user exists
    //    var user = db.Users.SingleOrDefault(u => u.Email == email);
    //    if (user is null)
    //    {
    //        return Problem(
    //            statusCode: StatusCodes.Status404NotFound,
    //            title: "No se encontró un usuario con ese email.");

    //    }

    //}

    /// <summary>Datos del token actual. Sirve para comprobar que el JWT funciona.</summary>
    [HttpGet("me")]
    [Authorize]
    [ProducesResponseType<MeResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public IActionResult Me()
    {
        var teamId = User.FindFirst(JwtTokenService.TeamIdClaim)?.Value;
        return Ok(new MeResponse(
            int.Parse(User.FindFirst("sub")!.Value),
            User.FindFirst("email")?.Value ?? string.Empty,
            teamId is null ? null : int.Parse(teamId),
            User.FindFirst("role")?.Value,
            User.FindAll("app_role").Select(c => c.Value).ToArray()));
    }
}
