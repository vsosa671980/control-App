using AppControl.Api.Authorization;
using AppControl.Application.MatchTemplates;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AppControl.Api.Controllers;

[ApiController]
[Route("api/match-templates")]
[Tags("MatchTemplates")]
[Authorize(Policy = Policies.TeamMember)]
public sealed class MatchTemplatesController(IMatchTemplateService templates) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<MatchTemplateDto>>(StatusCodes.Status200OK)]
    public async Task<IReadOnlyList<MatchTemplateDto>> GetAll(CancellationToken ct) =>
        await templates.GetAllAsync(ct);

    [HttpGet("{id:int}")]
    [ProducesResponseType<MatchTemplateDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<MatchTemplateDto> Get(int id, CancellationToken ct) => await templates.GetAsync(id, ct);

    [HttpPost]
    [Authorize(Policy = Policies.ManageTeam)]
    [ProducesResponseType<MatchTemplateDto>(StatusCodes.Status201Created)]
    public async Task<IActionResult> Create(SaveMatchTemplateRequest request, CancellationToken ct)
    {
        var template = await templates.CreateAsync(request, ct);
        return CreatedAtAction(nameof(Get), new { id = template.Id }, template);
    }

    /// <summary>No cambia los partidos ya creados desde la plantilla.</summary>
    [HttpPut("{id:int}")]
    [Authorize(Policy = Policies.ManageTeam)]
    [ProducesResponseType<MatchTemplateDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<MatchTemplateDto> Update(int id, SaveMatchTemplateRequest request, CancellationToken ct) =>
        await templates.UpdateAsync(id, request, ct);

    [HttpDelete("{id:int}")]
    [Authorize(Policy = Policies.ManageTeam)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await templates.DeleteAsync(id, ct);
        return NoContent();
    }
}
