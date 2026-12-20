using AppControl.Api.Authorization;
using AppControl.Application.Trainings;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AppControl.Api.Controllers;

[ApiController]
[Route("api/trainings")]
[Tags("Trainings")]
[Authorize(Policy = Policies.TeamMember)]
public sealed class TrainingsController(ITrainingService trainings) : ControllerBase
{
    /// <param name="from">Desde esta fecha (YYYY-MM-DD).</param>
    /// <param name="to">Hasta esta fecha (YYYY-MM-DD).</param>
    /// <param name="ct"></param>
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<TrainingDto>>(StatusCodes.Status200OK)]
    public async Task<IReadOnlyList<TrainingDto>> GetAll(
        [FromQuery] DateOnly? from, [FromQuery] DateOnly? to, CancellationToken ct) =>
        await trainings.GetAllAsync(from, to, ct);

    [HttpGet("{id:int}")]
    [ProducesResponseType<TrainingDetailDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<TrainingDetailDto> Get(int id, CancellationToken ct) => await trainings.GetAsync(id, ct);

    /// <summary>La asistencia es opcional al crear; se puede enviar después con PUT attendance.</summary>
    [HttpPost]
    [Authorize(Policy = Policies.ManageTeam)]
    [ProducesResponseType<TrainingDetailDto>(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Create(CreateTrainingRequest request, CancellationToken ct)
    {
        var training = await trainings.CreateAsync(request, ct);
        return CreatedAtAction(nameof(Get), new { id = training.Id }, training);
    }

    [HttpPut("{id:int}")]
    [Authorize(Policy = Policies.ManageTeam)]
    [ProducesResponseType<TrainingDetailDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<TrainingDetailDto> Update(int id, UpdateTrainingRequest request, CancellationToken ct) =>
        await trainings.UpdateAsync(id, request, ct);

    /// <summary>Sustituye la asistencia completa.</summary>
    [HttpPut("{id:int}/attendance")]
    [Authorize(Policy = Policies.ManageTeam)]
    [ProducesResponseType<TrainingDetailDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<TrainingDetailDto> ReplaceAttendance(
        int id, UpdateAttendanceRequest request, CancellationToken ct) =>
        await trainings.ReplaceAttendanceAsync(id, request, ct);

    [HttpDelete("{id:int}")]
    [Authorize(Policy = Policies.ManageTeam)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await trainings.DeleteAsync(id, ct);
        return NoContent();
    }
}
