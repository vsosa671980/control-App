using System.ComponentModel.DataAnnotations;

namespace AppControl.Application.Matches;

public sealed record MatchEventDto(
    int Id,
    Guid ClientUuid,
    string Type,
    DateTime EventTime,
    int? PlayerId,
    int? FromPositionId,
    int? ToPositionId,
    int? CardId,
    int? TargetEventId,
    bool Voided);

/// <summary>
/// Evento nuevo. ClientUuid lo genera el cliente (crypto.randomUUID()) y
/// hace que reenviar el lote no duplique nada.
/// Para anular un evento se usa TargetEventId (id de servidor) o, si el
/// evento anulado va en el mismo lote o aún no se ha sincronizado,
/// TargetClientUuid.
/// </summary>
public sealed record CreateMatchEventRequest(
    [Required(ErrorMessage = "clientUuid es obligatorio.")]
    Guid? ClientUuid,
    [Required(ErrorMessage = "type es obligatorio.")]
    string Type,
    [Required(ErrorMessage = "eventTime es obligatorio.")]
    DateTime? EventTime,
    int? PlayerId,
    int? FromPositionId,
    int? ToPositionId,
    int? CardId,
    int? TargetEventId,
    Guid? TargetClientUuid);

public sealed record CreateMatchEventsRequest(
    [Required(ErrorMessage = "La lista de eventos es obligatoria.")]
    [MinLength(1, ErrorMessage = "Envía al menos un evento.")]
    [MaxLength(500, ErrorMessage = "Máximo 500 eventos por lote.")]
    IReadOnlyList<CreateMatchEventRequest> Events);

/// <summary>Created = false si el evento ya existía (reenvío del mismo lote).</summary>
public sealed record MatchEventMapping(Guid ClientUuid, int Id, bool Created);

public sealed record CreateMatchEventsResponse(
    IReadOnlyList<MatchEventMapping> Events,
    string MatchState,
    ScoreDto Score);

public interface IMatchEventService
{
    /// <param name="activeOnly">true: excluye los eventos anulados por un void.</param>
    Task<IReadOnlyList<MatchEventDto>> GetAllAsync(int matchId, bool activeOnly, CancellationToken ct);

    /// <summary>
    /// Registra un lote de eventos en orden, en una transacción: o entran
    /// todos o ninguno. Idempotente por ClientUuid.
    /// </summary>
    Task<CreateMatchEventsResponse> AddAsync(int matchId, CreateMatchEventsRequest request, CancellationToken ct);
}
