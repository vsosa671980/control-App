using AppControl.Application.Common;
using AppControl.Application.Teams;
using AppControl.Application.Trainings;
using AppControl.Infrastructure.Entities;
using AppControl.Infrastructure.Services;

namespace AppControl.Api.Tests;

public class TeamServiceTests : ServiceTestBase
{
    [Fact]
    public async Task Create_MakesCurrentUserOwner_AndReturnsTokenWithTeamAndRole()
    {
        Db.Users.Add(new User { Id = 10, Email = "a@a.test", PasswordHash = "x" });
        Db.SaveChanges();

        var result = await new TeamService(Db, UserOf(TeamA, userId: 10), CreateTokenService())
            .CreateAsync(new SaveTeamRequest("Nuevo", null), CancellationToken.None);

        var member = Assert.Single(Db.TeamMembers, m => m.TeamId == result.Team.Id);
        Assert.Equal(10, member.UserId);
        Assert.Equal("owner", member.Role);
        Assert.Equal("owner", result.TeamRole);
        Assert.NotEmpty(result.Token);

        var jwt = new System.IdentityModel.Tokens.Jwt.JwtSecurityTokenHandler().ReadJwtToken(result.Token);
        Assert.Equal(result.Team.Id.ToString(), jwt.Claims.Single(c => c.Type == "team_id").Value);
        Assert.Equal("owner", jwt.Claims.Single(c => c.Type == "role").Value);
    }

    [Fact]
    public async Task UpdateAndMembers_RequireOwner()
    {
        var coach = new TeamService(Db, UserOf(TeamA, "coach"), CreateTokenService());

        await Assert.ThrowsAsync<ForbiddenException>(
            () => coach.UpdateCurrentAsync(new SaveTeamRequest("X", null), CancellationToken.None));
        await Assert.ThrowsAsync<ForbiddenException>(
            () => coach.AddMemberAsync(new AddTeamMemberRequest("b@b.test", "coach"), CancellationToken.None));
    }

    [Fact]
    public async Task AddAndRemoveMember_CannotRemoveLastOwner()
    {
        Db.Users.AddRange(
            new User { Id = 10, Email = "owner@a.test", PasswordHash = "x" },
            new User { Id = 11, Email = "coach@a.test", PasswordHash = "x" });
        Db.TeamMembers.Add(new TeamMember { UserId = 10, TeamId = TeamA, Role = "owner" });
        Db.SaveChanges();
        var owner = new TeamService(Db, UserOf(TeamA, "owner", 10), CreateTokenService());

        var added = await owner.AddMemberAsync(new AddTeamMemberRequest(" Coach@A.test ", "coach"), CancellationToken.None);
        Assert.Equal(11, added.UserId);
        await Assert.ThrowsAsync<ConflictException>(
            () => owner.AddMemberAsync(new AddTeamMemberRequest("coach@a.test", "coach"), CancellationToken.None));
        await Assert.ThrowsAsync<NotFoundException>(
            () => owner.AddMemberAsync(new AddTeamMemberRequest("nadie@a.test", "coach"), CancellationToken.None));

        await Assert.ThrowsAsync<ConflictException>(() => owner.RemoveMemberAsync(10, CancellationToken.None));
        await owner.RemoveMemberAsync(11, CancellationToken.None);
        Assert.Single(Db.TeamMembers);
    }
}

public class TrainingServiceTests : ServiceTestBase
{
    [Fact]
    public async Task CreateAndReplaceAttendance_OnlyTeamPlayers()
    {
        var p1 = AddPlayer(TeamA, name: "Uno");
        var p2 = AddPlayer(TeamA, name: "Dos");
        var foreign = AddPlayer(TeamB);
        var service = new TrainingService(Db, UserOf(TeamA));

        await Assert.ThrowsAsync<ValidationException>(() => service.CreateAsync(
            new CreateTrainingRequest(new DateOnly(2026, 1, 10), "Campo", [new AttendanceEntry(foreign.Id, true, null)]),
            CancellationToken.None));

        var training = await service.CreateAsync(new CreateTrainingRequest(
            new DateOnly(2026, 1, 10), " Campo ",
            [new AttendanceEntry(p1.Id, true, "ignorada"), new AttendanceEntry(p2.Id, false, "Enfermo")]),
            CancellationToken.None);

        Assert.Equal("Campo", training.Location);
        Assert.Null(training.Attendance.Single(a => a.PlayerId == p1.Id).Justification);
        Assert.Equal("Enfermo", training.Attendance.Single(a => a.PlayerId == p2.Id).Justification);

        var replaced = await service.ReplaceAttendanceAsync(
            training.Id, new UpdateAttendanceRequest([new AttendanceEntry(p2.Id, true, null)]), CancellationToken.None);
        Assert.True(Assert.Single(replaced.Attendance).Attended);

        var list = await service.GetAllAsync(null, null, CancellationToken.None);
        Assert.Equal(1, Assert.Single(list).AttendedCount);
    }

    [Fact]
    public async Task TrainingOfAnotherTeam_IsNotFound()
    {
        var training = new Training { TeamId = TeamB, TrainingDate = new DateOnly(2026, 1, 1) };
        Db.Trainings.Add(training);
        Db.SaveChanges();
        var service = new TrainingService(Db, UserOf(TeamA));

        await Assert.ThrowsAsync<NotFoundException>(() => service.GetAsync(training.Id, CancellationToken.None));
        await Assert.ThrowsAsync<NotFoundException>(() => service.DeleteAsync(training.Id, CancellationToken.None));
    }
}
