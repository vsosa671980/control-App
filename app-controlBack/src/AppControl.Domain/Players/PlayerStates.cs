namespace AppControl.Domain.Players;

/// <summary>Estados de un jugador (columna app.players.state).</summary>
public static class PlayerStates
{
    public const string Active = "active";
    public const string Inactive = "inactive";

    public static readonly IReadOnlySet<string> All = new HashSet<string> { Active, Inactive };
}
