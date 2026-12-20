using AppControl.Api.Authorization;
using AppControl.Application.Catalogs;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AppControl.Api.Controllers;

/// <summary>Catálogos de solo lectura.</summary>
[ApiController]
[Route("api")]
[Tags("Catalogs")]
[Authorize]
public sealed class CatalogsController(ICatalogService catalogs) : ControllerBase
{
    [HttpGet("positions")]
    [ProducesResponseType<IReadOnlyList<PositionDto>>(StatusCodes.Status200OK)]
    public async Task<IReadOnlyList<PositionDto>> GetPositions(CancellationToken ct) =>
        await catalogs.GetPositionsAsync(ct);

    [HttpGet("cards")]
    [ProducesResponseType<IReadOnlyList<CardDto>>(StatusCodes.Status200OK)]
    public async Task<IReadOnlyList<CardDto>> GetCards(CancellationToken ct) =>
        await catalogs.GetCardsAsync(ct);
}
