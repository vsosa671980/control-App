namespace AppControl.Domain.Matches;

/// <summary>Tipos de evento de partido (columna app.match_events.type).</summary>
public static class MatchEventTypes
{
    public const string Start = "start";
    public const string HalfTime = "half_time";
    public const string Resume = "resume";
    public const string End = "end";
    public const string PositionChange = "position_change";
    public const string Goal = "goal";
    public const string OpponentGoal = "opponent_goal";
    public const string Card = "card";
    public const string Void = "void";

    public static readonly IReadOnlySet<string> All = new HashSet<string>
    {
        Start, HalfTime, Resume, End, PositionChange, Goal, OpponentGoal, Card, Void,
    };

    /// <summary>Tipos que se pueden anular con un evento void.</summary>
    public static readonly IReadOnlySet<string> Voidable = new HashSet<string>
    {
        Goal, OpponentGoal, Card, PositionChange,
    };
}
