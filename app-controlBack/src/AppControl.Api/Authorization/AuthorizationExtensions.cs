namespace AppControl.Api.Authorization;

public static class Policies
{
    /// <summary>Usuario con rol de aplicación "admin" (claim app_role).</summary>
    public const string Administrator = "Administrador";

    /// <summary>Owner o coach de un equipo: puede gestionar sus datos.</summary>
    public const string ManageTeam = "GestionarEquipo";

    /// <summary>Cualquier miembro de un equipo (owner, coach o delegate): puede consultar.</summary>
    public const string TeamMember = "MiembroEquipo";
}

public static class AuthorizationExtensions
{
    public static IServiceCollection AddAppAuthorization(this IServiceCollection services)
    {
        return services.AddAuthorization(options =>
        {
            options.AddPolicy(Policies.Administrator, policy =>
                policy.RequireAuthenticatedUser()
                      .RequireClaim("app_role", "admin"));

            options.AddPolicy(Policies.ManageTeam, policy =>
                policy.RequireAuthenticatedUser()
                      .RequireClaim("team_id")
                      .RequireClaim("role", "owner", "coach"));

            options.AddPolicy(Policies.TeamMember, policy =>
                policy.RequireAuthenticatedUser()
                      .RequireClaim("team_id")
                      .RequireClaim("role", "owner", "coach", "delegate"));
        });
    }
}
