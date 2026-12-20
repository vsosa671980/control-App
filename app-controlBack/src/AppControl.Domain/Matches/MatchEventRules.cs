namespace AppControl.Domain.Matches;

/// <summary>Datos de un evento nuevo que hay que validar.</summary>
public sealed record MatchEventData(
    string Type,
    int? PlayerId = null,
    int? FromPositionId = null,
    int? ToPositionId = null,
    int? CardId = null,
    int? TargetEventId = null);

/// <summary>Evento al que apunta un void.</summary>
public sealed record VoidTarget(int MatchId, string Type, bool AlreadyVoided);

/// <summary>
/// Reglas puras de los eventos de partido. Equivalen al CHECK
/// match_events_fields_by_type y al trigger check_void_target del SQL,
/// más la máquina de estados del partido. Devuelven el mensaje de error
/// (en castellano) o null si el evento es válido.
/// </summary>
public static class MatchEventRules
{
    /// <summary>Cada tipo exige o prohíbe sus campos propios.</summary>
    public static string? ValidateFields(MatchEventData e)
    {
        if (!MatchEventTypes.All.Contains(e.Type))
        {
            return $"Tipo de evento desconocido: '{e.Type}'.";
        }

        bool player = e.PlayerId is not null;
        bool positions = e.FromPositionId is not null || e.ToPositionId is not null;
        bool card = e.CardId is not null;
        bool target = e.TargetEventId is not null;

        return e.Type switch
        {
            MatchEventTypes.Start or MatchEventTypes.HalfTime or MatchEventTypes.Resume
                or MatchEventTypes.End or MatchEventTypes.OpponentGoal
                => player || positions || card || target
                    ? $"Un evento '{e.Type}' no lleva jugador, posiciones, tarjeta ni evento anulado."
                    : null,

            MatchEventTypes.Goal
                => !player ? "Un gol necesita playerId."
                : positions || card || target ? "Un gol solo lleva playerId."
                : null,

            MatchEventTypes.Card
                => !player || !card ? "Una tarjeta necesita playerId y cardId."
                : positions || target ? "Una tarjeta solo lleva playerId y cardId."
                : null,

            MatchEventTypes.PositionChange
                => !player || e.FromPositionId is null || e.ToPositionId is null
                    ? "Un cambio de posición necesita playerId, fromPositionId y toPositionId."
                : card || target ? "Un cambio de posición no lleva tarjeta ni evento anulado."
                : e.FromPositionId == e.ToPositionId ? "La posición de origen y destino son la misma."
                : null,

            MatchEventTypes.Void
                => !target ? "Un void necesita targetEventId."
                : player || positions || card ? "Un void solo lleva el evento anulado."
                : null,

            _ => $"Tipo de evento desconocido: '{e.Type}'.",
        };
    }

    /// <summary>
    /// Comprueba si el evento se puede registrar en el estado actual del
    /// partido y devuelve el estado resultante.
    /// </summary>
    public static string? TryApply(string currentState, string type, out string newState)
    {
        newState = currentState;

        switch (type)
        {
            case MatchEventTypes.Start:
                if (currentState != MatchStates.Scheduled)
                {
                    return "El partido ya ha empezado.";
                }
                newState = MatchStates.InProgress;
                return null;

            case MatchEventTypes.HalfTime:
                if (currentState != MatchStates.InProgress)
                {
                    return "Solo se puede pasar al descanso con el partido en juego.";
                }
                newState = MatchStates.HalfTime;
                return null;

            case MatchEventTypes.Resume:
                if (currentState != MatchStates.HalfTime)
                {
                    return "Solo se puede reanudar un partido que está en el descanso.";
                }
                newState = MatchStates.InProgress;
                return null;

            case MatchEventTypes.End:
                if (currentState is not (MatchStates.InProgress or MatchStates.HalfTime))
                {
                    return "Solo se puede terminar un partido en juego o en el descanso.";
                }
                newState = MatchStates.Finished;
                return null;

            case MatchEventTypes.Goal:
            case MatchEventTypes.OpponentGoal:
            case MatchEventTypes.Card:
            case MatchEventTypes.PositionChange:
                return currentState is MatchStates.InProgress or MatchStates.HalfTime
                    ? null
                    : "Este evento solo se puede registrar con el partido en juego o en el descanso.";

            // Las correcciones se permiten también con el partido terminado.
            case MatchEventTypes.Void:
                return currentState == MatchStates.Scheduled
                    ? "No hay nada que anular: el partido no ha empezado."
                    : null;

            default:
                return $"Tipo de evento desconocido: '{type}'.";
        }
    }

    /// <summary>El evento anulado debe existir, ser del mismo partido, anulable y no estar ya anulado.</summary>
    public static string? ValidateVoidTarget(int matchId, VoidTarget? target)
    {
        if (target is null)
        {
            return "El evento a anular no existe.";
        }
        if (target.MatchId != matchId)
        {
            return "El evento anulado debe pertenecer al mismo partido.";
        }
        if (!MatchEventTypes.Voidable.Contains(target.Type))
        {
            return $"Solo se puede anular goal, opponent_goal, card o position_change (tipo: {target.Type}).";
        }
        if (target.AlreadyVoided)
        {
            return "El evento ya está anulado.";
        }
        return null;
    }
}
