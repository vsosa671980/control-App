namespace AppControl.Infrastructure.Auth;

/// <summary>Configuración del JWT (sección "Jwt" de la configuración).</summary>
public sealed class JwtOptions
{
    public const string SectionName = "Jwt";

    public string Issuer { get; set; } = "AppControl";

    public string Audience { get; set; } = "AppControl";

    /// <summary>Clave HMAC-SHA256. Mínimo 32 caracteres. Va en user-secrets, nunca en el repo.</summary>
    public string Secret { get; set; } = string.Empty;

    public int ExpirationMinutes { get; set; } = 480;
}
