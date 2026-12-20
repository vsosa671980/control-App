namespace AppControl.Domain.Matches;

/// <summary>Evento mínimo para calcular el marcador.</summary>
public sealed record ScoreEvent(int Id, string Type, int? TargetEventId);

public sealed record Score(int Own, int Opponent);

/// <summary>Marcador calculado a partir de los eventos (sin guardar contadores).</summary>
public static class MatchScore
{
    public static Score Calculate(IEnumerable<ScoreEvent> events)
    {
        var list = events.ToList();
        var voided = list
            .Where(e => e.Type == MatchEventTypes.Void && e.TargetEventId is not null)
            .Select(e => e.TargetEventId!.Value)
            .ToHashSet();

        var active = list.Where(e => !voided.Contains(e.Id)).ToList();

        return new Score(
            active.Count(e => e.Type == MatchEventTypes.Goal),
            active.Count(e => e.Type == MatchEventTypes.OpponentGoal));
    }
}
