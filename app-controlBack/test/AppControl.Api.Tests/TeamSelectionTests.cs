using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using AppControl.Api.Contracts.Auth;
using AppControl.Api.Controllers;
using AppControl.Application.Auth;
using AppControl.Application.Teams;
using AppControl.Infrastructure.Entities;
using AppControl.Infrastructure.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace AppControl.Api.Tests;

public class TeamSelectionTests : ServiceTestBase
{
    [Fact]
    public async Task Mine_ReturnsOnlyAuthenticatedUsersTeams_WithoutTeamClaim()
    {
        Db.Users.AddRange(
            new User { Id = 10, Email = "a@example.com", PasswordHash = "x" },
            new User { Id = 11, Email = "b@example.com", PasswordHash = "x" });
        Db.TeamMembers.AddRange(
            new TeamMember { UserId = 10, TeamId = TeamA, Role = "coach" },
            new TeamMember { UserId = 11, TeamId = TeamB, Role = "owner" });
        await Db.SaveChangesAsync();
        var controller = new TeamsController(new TeamService(Db, UserOf(TeamB), CreateTokenService()));
        controller.ControllerContext = Context("10");

        var result = await controller.GetMine(CancellationToken.None);

        var team = Assert.Single(Assert.IsType<List<TeamDto>>(Assert.IsType<OkObjectResult>(result).Value));
        Assert.Equal(TeamA, team.Id);
        Assert.Equal("A", team.Name);
        Db.TeamMembers.Add(new TeamMember { UserId = 10, TeamId = TeamB, Role = "delegate" });
        await Db.SaveChangesAsync();
        var multiple = await controller.GetMine(CancellationToken.None);
        Assert.Equal(new[] { TeamA, TeamB }, Assert.IsType<List<TeamDto>>(
            Assert.IsType<OkObjectResult>(multiple).Value).Select(t => t.Id));
        controller.ControllerContext = Context("12");
        var empty = await controller.GetMine(CancellationToken.None);
        Assert.Empty(Assert.IsType<List<TeamDto>>(Assert.IsType<OkObjectResult>(empty).Value));
    }

    [Fact]
    public async Task SelectTeam_UsesDatabaseMembershipAndRoles_NotOldTokenClaims()
    {
        var user = new User { Id = 10, Email = "fresh@example.com", PasswordHash = "x" };
        user.UserRoles.Add(new UserRol { RolId = 1, Rol = new Rol { Id = 1, Description = "user" } });
        user.UserRoles.Add(new UserRol { RolId = 2, Rol = new Rol { Id = 2, Description = "admin" } });
        user.TeamMembers.Add(new TeamMember { TeamId = TeamA, Role = "owner" });
        user.TeamMembers.Add(new TeamMember { TeamId = TeamB, Role = "coach" });
        Db.Users.Add(user);
        await Db.SaveChangesAsync();
        var controller = new AuthController(Db, new UnusedPasswordHasher(), CreateTokenService());
        controller.ControllerContext = Context("10", new Claim("team_id", "1"),
            new Claim("role", "owner"), new Claim("app_role", "stale"), new Claim("email", "old@example.com"));

        var result = await controller.SelectTeam(TeamB, CancellationToken.None);

        var response = Assert.IsType<LoginResponse>(Assert.IsType<OkObjectResult>(result).Value);
        Assert.Equal(TeamB, response.TeamId);
        Assert.Equal("coach", response.TeamRole);
        Assert.Equal(new[] { "admin", "user" }, response.AppRoles.OrderBy(r => r));
        var jwt = new JwtSecurityTokenHandler().ReadJwtToken(response.Token);
        Assert.Equal("10", jwt.Claims.Single(c => c.Type == "sub").Value);
        Assert.Equal("fresh@example.com", jwt.Claims.Single(c => c.Type == "email").Value);
        Assert.Equal("2", jwt.Claims.Single(c => c.Type == "team_id").Value);
        Assert.Equal("coach", jwt.Claims.Single(c => c.Type == "role").Value);
        Assert.Equal(new[] { "admin", "user" }, jwt.Claims.Where(c => c.Type == "app_role")
            .Select(c => c.Value).OrderBy(r => r));
        Assert.True(response.ExpiresAt > DateTime.UtcNow);

        controller.ControllerContext = Context("10");
        var unscoped = await controller.SelectTeam(TeamA, CancellationToken.None);
        var unscopedResponse = Assert.IsType<LoginResponse>(Assert.IsType<OkObjectResult>(unscoped).Value);
        Assert.Equal(TeamA, unscopedResponse.TeamId);
        Assert.Equal("owner", unscopedResponse.TeamRole);
    }

    [Fact]
    public async Task SelectTeam_RejectsNonMember_EvenWhenOldTokenClaimsMembership()
    {
        Db.Users.Add(new User { Id = 10, Email = "a@example.com", PasswordHash = "x" });
        Db.TeamMembers.Add(new TeamMember { UserId = 11, TeamId = TeamB, Role = "owner" });
        await Db.SaveChangesAsync();
        var controller = new AuthController(Db, new UnusedPasswordHasher(), CreateTokenService());
        controller.ControllerContext = Context("10", new Claim("team_id", "2"), new Claim("role", "owner"));

        Assert.IsType<ForbidResult>(await controller.SelectTeam(TeamB, CancellationToken.None));
        Assert.IsType<ForbidResult>(await controller.SelectTeam(999, CancellationToken.None));
        controller.ControllerContext = Context("999");
        Assert.IsType<ForbidResult>(await controller.SelectTeam(TeamB, CancellationToken.None));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("invalid")]
    public async Task Endpoints_RejectMissingOrInvalidSubject(string? subject)
    {
        var teams = new TeamsController(new TeamService(Db, UserOf(TeamA), CreateTokenService()))
            { ControllerContext = Context(subject) };
        var auth = new AuthController(Db, new UnusedPasswordHasher(), CreateTokenService())
            { ControllerContext = Context(subject) };

        Assert.IsType<UnauthorizedResult>(await teams.GetMine(CancellationToken.None));
        Assert.IsType<UnauthorizedResult>(await auth.SelectTeam(TeamA, CancellationToken.None));
    }

    [Fact]
    public void Endpoints_RequireAuthentication_AndExposeExpectedRoutes()
    {
        var mine = typeof(TeamsController).GetMethod(nameof(TeamsController.GetMine))!;
        var select = typeof(AuthController).GetMethod(nameof(AuthController.SelectTeam))!;
        Assert.NotEmpty(mine.GetCustomAttributes(typeof(AuthorizeAttribute), true));
        Assert.NotEmpty(select.GetCustomAttributes(typeof(AuthorizeAttribute), true));
        Assert.Equal("mine", Assert.Single(mine.GetCustomAttributes(typeof(HttpGetAttribute), true)
            .Cast<HttpGetAttribute>()).Template);
        Assert.Equal("team/{teamId:int}", Assert.Single(select.GetCustomAttributes(typeof(HttpPostAttribute), true)
            .Cast<HttpPostAttribute>()).Template);
    }

    private static ControllerContext Context(string? subject, params Claim[] claims)
    {
        var allClaims = claims.ToList();
        if (subject is not null)
            allClaims.Add(new Claim("sub", subject));
        return new ControllerContext
        {
            HttpContext = new DefaultHttpContext
            {
                User = new ClaimsPrincipal(new ClaimsIdentity(allClaims, "test"))
            }
        };
    }

    private sealed class UnusedPasswordHasher : IPasswordHasher
    {
        public string Hash(string password) => throw new NotSupportedException();
        public bool Verify(string password, string passwordHash) => throw new NotSupportedException();
    }
}
