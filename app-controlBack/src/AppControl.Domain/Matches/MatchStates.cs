namespace AppControl.Domain.Matches;

/// <summary>Estados de un partido (columna app.matches.state).</summary>
public static class MatchStates
{
    public const string Scheduled = "scheduled";
    public const string InProgress = "in_progress";
    public const string HalfTime = "half_time";
    public const string Finished = "finished";

    public static readonly IReadOnlySet<string> All =
        new HashSet<string> { Scheduled, InProgress, HalfTime, Finished };
}
