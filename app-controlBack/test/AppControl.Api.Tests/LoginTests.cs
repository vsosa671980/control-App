using System.IdentityModel.Tokens.Jwt;
using AppControl.Api.Contracts.Auth;
using AppControl.Api.Controllers;
using AppControl.Application.Auth;
using AppControl.Infrastructure.Auth;
using AppControl.Infrastructure.Entities;
using AppControl.Infrastructure.Persistence;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace AppControl.Api.Tests;

public class LoginTests
{
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Login_ReturnsTokenWithOptionalTeam(bool hasTeam)
    {
        await using var db = CreateContext();
        var user = new User { Id = 1, Email = "user@example.com", PasswordHash = "hash" };
        user.UserRoles.Add(new UserRol { UserId = 1, RolId = 1, Rol = new Rol { Id = 1, Description = "User" } });
        user.UserRoles.Add(new UserRol { UserId = 1, RolId = 2, Rol = new Rol { Id = 2, Description = "Admin" } });
        if (hasTeam)
        {
            user.TeamMembers.Add(new TeamMember { UserId = 1, TeamId = 4, Role = "coach" });
        }
        db.Users.Add(user);
        await db.SaveChangesAsync();

        var controller = new AuthController(db, new TestPasswordHasher(), CreateTokenService());
        var result = await controller.Login(new LoginRequest(" USER@example.com ", "secret1"), CancellationToken.None);

        var response = Assert.IsType<LoginResponse>(Assert.IsType<OkObjectResult>(result).Value);
        Assert.Equal(hasTeam ? 4 : null, response.TeamId);
        var jwt = new JwtSecurityTokenHandler().ReadJwtToken(response.Token);
        Assert.Equal("1", jwt.Claims.Single(claim => claim.Type == JwtRegisteredClaimNames.Sub).Value);
        Assert.Equal("user@example.com", jwt.Claims.Single(claim => claim.Type == JwtRegisteredClaimNames.Email).Value);
        Assert.Equal(new[] { "Admin", "User" }, jwt.Claims
            .Where(claim => claim.Type == "app_role")
            .Select(claim => claim.Value)
            .OrderBy(value => value));
        if (hasTeam)
        {
            Assert.Equal("4", jwt.Claims.Single(claim => claim.Type == JwtTokenService.TeamIdClaim).Value);
            Assert.Equal("coach", jwt.Claims.Single(claim => claim.Type == "role").Value);
        }
        else
        {
            Assert.DoesNotContain(jwt.Claims, claim => claim.Type == JwtTokenService.TeamIdClaim || claim.Type == "role");
        }
    }

    [Theory]
    [InlineData("user@example.com", "wrong")]
    [InlineData("missing@example.com", "secret1")]
    public async Task Login_RejectsInvalidCredentials(string email, string password)
    {
        await using var db = CreateContext();
        db.Users.Add(new User { Id = 1, Email = "user@example.com", PasswordHash = "hash" });
        await db.SaveChangesAsync();
        var controller = new AuthController(db, new TestPasswordHasher(), CreateTokenService());

        var result = await controller.Login(new LoginRequest(email, password), CancellationToken.None);

        Assert.Equal(StatusCodes.Status401Unauthorized, Assert.IsType<ObjectResult>(result).StatusCode);
    }

    [Fact]
    public void Token_DoesNotGrantRoleWithoutTeam()
    {
        var token = CreateTokenService().Create(1, "user@example.com", null, "coach");
        var jwt = new JwtSecurityTokenHandler().ReadJwtToken(token.Token);

        Assert.DoesNotContain(jwt.Claims, claim => claim.Type == JwtTokenService.TeamIdClaim || claim.Type == "role");
    }

    private static AppControlDbContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<AppControlDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppControlDbContext(options);
    }

    private static JwtTokenService CreateTokenService() => new(Options.Create(new JwtOptions
    {
        Secret = "test-secret-with-at-least-32-characters"
    }));

    private sealed class TestPasswordHasher : IPasswordHasher
    {
        public string Hash(string password) => "hash";

        public bool Verify(string password, string passwordHash) => password == "secret1" && passwordHash == "hash";
    }
}
