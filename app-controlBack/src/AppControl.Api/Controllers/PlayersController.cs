using AppControl.Api.Authorization;
using AppControl.Application.Players;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AppControl.Api.Controllers;

[ApiController]
[Route("api/players")]
[Tags("Players")]
[Authorize(Policy = Policies.TeamMember)]
public sealed class PlayersController(IPlayerService players) : ControllerBase
{
    /// <param name="state">Filtro opcional: active o inactive.</param>
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<PlayerDto>>(StatusCodes.Status200OK)]
    public async Task<IReadOnlyList<PlayerDto>> GetAll([FromQuery] string? state, CancellationToken ct) =>
        await players.GetAllAsync(state, ct);

    [HttpGet("{id:int}")]
    [ProducesResponseType<PlayerDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<PlayerDto> Get(int id, CancellationToken ct) => await players.GetAsync(id, ct);

    [HttpPost]
    [Authorize(Policy = Policies.ManageTeam)]
    [ProducesResponseType<PlayerDto>(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Create(CreatePlayerRequest request, CancellationToken ct)
    {
        var player = await players.CreateAsync(request, ct);
        return CreatedAtAction(nameof(Get), new { id = player.Id }, player);
    }

    /// <summary>Actualiza todos los datos. Para dar de baja: state = inactive.</summary>
    [HttpPut("{id:int}")]
    [Authorize(Policy = Policies.ManageTeam)]
    [ProducesResponseType<PlayerDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<PlayerDto> Update(int id, UpdatePlayerRequest request, CancellationToken ct) =>
        await players.UpdateAsync(id, request, ct);

    /// <summary>Solo si el jugador no tiene historial; si lo tiene, 409 y hay que darlo de baja.</summary>
    [HttpDelete("{id:int}")]
    [Authorize(Policy = Policies.ManageTeam)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await players.DeleteAsync(id, ct);
        return NoContent();
    }
}
