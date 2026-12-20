using AppControl.Api.Contracts.Auth;
using AppControl.Application.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AppControl.Api.Controllers;

[ApiController]
[Route("api/auth/register")]
[Tags("Auth")]
[AllowAnonymous]
public sealed class RegisterController(IRegisterUserService registerUserService) : ControllerBase
{
    /// <summary>
    /// Registra un usuario (sin equipo). Responde igual exista o no el
    /// correo, para no revelar qué correos están registrados. Después, el
    /// usuario crea su equipo (POST /api/teams) o un owner lo añade al suyo.
    /// </summary>
    [HttpPost]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Post([FromBody] RegisterRequest request, CancellationToken cancellationToken)
    {
        await registerUserService.RegisterAsync(request.Email, request.Password, cancellationToken);
        return Ok(new { message = "Solicitud de registro recibida." });
    }
}
