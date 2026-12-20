using AppControl.Api.Authorization;
using AppControl.Application.Teams;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AppControl.Api.Controllers;

[ApiController]
[Route("api/teams")]
[Tags("Teams")]
public sealed class TeamsController(ITeamService teams) : ControllerBase
{
    /// <summary>
    /// Crea un equipo con el usuario actual como owner. Devuelve también un
    /// JWT nuevo con team_id: no hace falta volver a iniciar sesión.
    /// </summary>
    [HttpPost]
    [Authorize]
    [ProducesResponseType<CreateTeamResult>(StatusCodes.Status201Created)]
    public async Task<IActionResult> Create(SaveTeamRequest request, CancellationToken ct,ITeamService teams)
    {
        var result = await teams.CreateAsync(request, ct);
        return Created("/api/teams/me", result);
    }

    [HttpGet("me")]
    [Authorize(Policy = Policies.TeamMember)]
    [ProducesResponseType<TeamDto>(StatusCodes.Status200OK)]
    public async Task<TeamDto> GetCurrent(CancellationToken ct) => await teams.GetCurrentAsync(ct);

    /// <summary>Solo el owner.</summary>
    [HttpPut("me")]
    [Authorize(Policy = Policies.ManageTeam)]
    [ProducesResponseType<TeamDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<TeamDto> UpdateCurrent(SaveTeamRequest request, CancellationToken ct) =>
        await teams.UpdateCurrentAsync(request, ct);

    [HttpGet("me/members")]
    [Authorize(Policy = Policies.TeamMember)]
    [ProducesResponseType<IReadOnlyList<TeamMemberDto>>(StatusCodes.Status200OK)]
    public async Task<IReadOnlyList<TeamMemberDto>> GetMembers(CancellationToken ct) =>
        await teams.GetMembersAsync(ct);

    /// <summary>Solo el owner. El usuario debe estar registrado.</summary>
    [HttpPost("me/members")]
    [Authorize(Policy = Policies.ManageTeam)]
    [ProducesResponseType<TeamMemberDto>(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IActionResult> AddMember(AddTeamMemberRequest request, CancellationToken ct)
    {
        var member = await teams.AddMemberAsync(request, ct);
        return Created("/api/teams/me/members", member);
    }

    /// <summary>Solo el owner. No se puede quitar al único owner.</summary>
    [HttpDelete("me/members/{userId:int}")]
    [Authorize(Policy = Policies.ManageTeam)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> RemoveMember(int userId, CancellationToken ct)
    {
        await teams.RemoveMemberAsync(userId, ct);
        return NoContent();
    }



    [HttpGet("mine")]
    [Authorize]
    [ProducesResponseType<List<TeamDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> GetMine(CancellationToken ct)
    {
        if (!int.TryParse(User.FindFirst("sub")?.Value, out var userId))
            return Unauthorized();

        return Ok(await teams.GetTeamsOfUserAsync(userId, ct));
    }

    [HttpGet("me/teams/{userId:int}")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> GetTeamsOfUser(int userId, CancellationToken ct)
    {
        if (!int.TryParse(User.FindFirst("sub")?.Value, out var currentUserId))
            return Unauthorized();

        if (userId != currentUserId)
            return Forbid();

        var teamsOfUser = await teams.GetTeamsOfUserAsync(userId, ct);
        return Ok(teamsOfUser);
    }
}
