using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace AppControl.Infrastructure.Auth;

public sealed record AccessToken(string Token, DateTime ExpiresAt);

public interface IJwtTokenService
{
    AccessToken Create(
        int userId, string email, int? teamId, string? teamRole,
        IEnumerable<string>? appRoles = null);
}

public sealed class JwtTokenService(IOptions<JwtOptions> options) : IJwtTokenService
{
    /// <summary>Claim con el equipo activo; lo usa la autorización por equipo.</summary>
    public const string TeamIdClaim = "team_id";

    private readonly JwtOptions _options = options.Value;

    public AccessToken Create(
        int userId, string email, int? teamId, string? teamRole,
        IEnumerable<string>? appRoles = null)
    {
        var expiresAt = DateTime.UtcNow.AddMinutes(_options.ExpirationMinutes);

        var claims = new List<Claim>
        {
            new Claim(JwtRegisteredClaimNames.Sub, userId.ToString()),
            new Claim(JwtRegisteredClaimNames.Email, email),
            new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
        };

        if (teamId.HasValue)
        {
            claims.Add(new Claim(TeamIdClaim, teamId.Value.ToString()));
            if (teamRole is not null)
            {
                claims.Add(new Claim("role", teamRole));
            }
        }

        if (appRoles is not null)
        {
            foreach (var appRole in appRoles)
            {
                claims.Add(new Claim("app_role", appRole));
            }
        }

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_options.Secret));
        var token = new JwtSecurityToken(
            issuer: _options.Issuer,
            audience: _options.Audience,
            claims: claims,
            expires: expiresAt,
            signingCredentials: new SigningCredentials(key, SecurityAlgorithms.HmacSha256));

        return new AccessToken(new JwtSecurityTokenHandler().WriteToken(token), expiresAt);
    }
}
