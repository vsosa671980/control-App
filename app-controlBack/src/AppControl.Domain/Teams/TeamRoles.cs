namespace AppControl.Domain.Teams;

/// <summary>Rol de un usuario dentro de un equipo (columna app.team_members.role).</summary>
public static class TeamRoles
{
    public const string Owner = "owner";
    public const string Coach = "coach";
    public const string Delegate = "delegate";

    public static readonly IReadOnlySet<string> All = new HashSet<string> { Owner, Coach, Delegate };
}
