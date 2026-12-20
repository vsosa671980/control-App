using AppControl.Api.Authorization;
using AppControl.Application.Matches;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AppControl.Api.Controllers;

[ApiController]
[Route("api/matches")]
[Tags("Matches")]
[Authorize(Policy = Policies.TeamMember)]
public sealed class MatchesController(IMatchService matches, IMatchEventService events) : ControllerBase
{
    /// <param name="state">scheduled, in_progress, half_time o finished.</param>
    /// <param name="from">Desde esta fecha (ISO 8601 con zona horaria).</param>
    /// <param name="to">Hasta esta fecha (ISO 8601 con zona horaria).</param>
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<MatchDto>>(StatusCodes.Status200OK)]
    public async Task<IReadOnlyList<MatchDto>> GetAll(
        [FromQuery] string? state, [FromQuery] DateTime? from, [FromQuery] DateTime? to, CancellationToken ct) =>
        await matches.GetAllAsync(state, from, to, ct);

    [HttpGet("{id:int}")]
    [ProducesResponseType<MatchDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<MatchDto> Get(int id, CancellationToken ct) => await matches.GetAsync(id, ct);

    /// <summary>Con templateId, la dirección y la duración que no se indiquen se copian de la plantilla.</summary>
    [HttpPost]
    [Authorize(Policy = Policies.ManageTeam)]
    [ProducesResponseType<MatchDto>(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Create(CreateMatchRequest request, CancellationToken ct)
    {
        var match = await matches.CreateAsync(request, ct);
        return CreatedAtAction(nameof(Get), new { id = match.Id }, match);
    }

    /// <summary>Solo partidos sin empezar. El estado cambia con los eventos, no aquí.</summary>
    [HttpPut("{id:int}")]
    [Authorize(Policy = Policies.ManageTeam)]
    [ProducesResponseType<MatchDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<MatchDto> Update(int id, UpdateMatchRequest request, CancellationToken ct) =>
        await matches.UpdateAsync(id, request, ct);

    /// <summary>Solo partidos sin empezar.</summary>
    [HttpDelete("{id:int}")]
    [Authorize(Policy = Policies.ManageTeam)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await matches.DeleteAsync(id, ct);
        return NoContent();
    }

    // --- Convocatoria -----------------------------------------------------

    [HttpGet("{id:int}/squad")]
    [ProducesResponseType<IReadOnlyList<SquadPlayerDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IReadOnlyList<SquadPlayerDto>> GetSquad(int id, CancellationToken ct) =>
        await matches.GetSquadAsync(id, ct);

    /// <summary>Sustituye la convocatoria completa. Solo partidos sin empezar.</summary>
    [HttpPut("{id:int}/squad")]
    [Authorize(Policy = Policies.ManageTeam)]
    [ProducesResponseType<IReadOnlyList<SquadPlayerDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IReadOnlyList<SquadPlayerDto>> ReplaceSquad(
        int id, UpdateSquadRequest request, CancellationToken ct) =>
        await matches.ReplaceSquadAsync(id, request, ct);

    // --- Eventos (solo se añaden) ----------------------------------------

    /// <param name="id">Partido.</param>
    /// <param name="active">true: excluye los eventos anulados.</param>
    /// <param name="ct"></param>
    [HttpGet("{id:int}/events")]
    [ProducesResponseType<IReadOnlyList<MatchEventDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IReadOnlyList<MatchEventDto>> GetEvents(
        int id, [FromQuery] bool active, CancellationToken ct) =>
        await events.GetAllAsync(id, active, ct);

    /// <summary>
    /// Lote de eventos en orden, idempotente por clientUuid: reenviar el
    /// mismo lote no duplica nada. Entran todos o ninguno. Para corregir un
    /// evento se envía uno de tipo void (no hay PUT ni DELETE).
    /// </summary>
    [HttpPost("{id:int}/events")]
    [Authorize(Policy = Policies.ManageTeam)]
    [ProducesResponseType<CreateMatchEventsResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<CreateMatchEventsResponse> AddEvents(
        int id, CreateMatchEventsRequest request, CancellationToken ct) =>
        await events.AddAsync(id, request, ct);
}
