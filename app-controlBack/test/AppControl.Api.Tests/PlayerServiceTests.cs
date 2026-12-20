using AppControl.Application.Common;
using AppControl.Application.Players;
using AppControl.Infrastructure.Entities;
using AppControl.Infrastructure.Services;

namespace AppControl.Api.Tests;

public class PlayerServiceTests : ServiceTestBase
{
    [Fact]
    public async Task GetAll_OnlyReturnsPlayersOfCurrentTeam()
    {
        AddPlayer(TeamA, name: "Mío");
        AddPlayer(TeamB, name: "Ajeno");

        var players = await new PlayerService(Db, UserOf(TeamA)).GetAllAsync(null, CancellationToken.None);

        Assert.Equal("Mío", Assert.Single(players).Name);
    }

    [Fact]
    public async Task Get_PlayerOfAnotherTeam_IsNotFound()
    {
        var other = AddPlayer(TeamB);

        await Assert.ThrowsAsync<NotFoundException>(
            () => new PlayerService(Db, UserOf(TeamA)).GetAsync(other.Id, CancellationToken.None));
    }

    [Fact]
    public async Task Create_RepeatedDorsalInSameTeam_IsConflict_ButAllowedInOtherTeam()
    {
        AddPlayer(TeamA, dorsal: 10);
        AddPlayer(TeamB, dorsal: 7);
        var service = new PlayerService(Db, UserOf(TeamA));

        await Assert.ThrowsAsync<ConflictException>(() => service.CreateAsync(
            new CreatePlayerRequest("Nuevo", "Uno", 3, 10, null), CancellationToken.None));

        var created = await service.CreateAsync(new CreatePlayerRequest("Nuevo", "Dos", 3, 7, null), CancellationToken.None);
        Assert.Equal(7, created.Dorsal);
        Assert.Equal("Centrocampista", created.PositionName);
        Assert.Equal("active", created.State);
    }

    [Fact]
    public async Task Create_StaffWithDorsal_IsRejected()
    {
        var service = new PlayerService(Db, UserOf(TeamA));

        await Assert.ThrowsAsync<ValidationException>(() => service.CreateAsync(
            new CreatePlayerRequest("Pepe", "Delegado", 5, 3, null), CancellationToken.None));

        var staff = await service.CreateAsync(new CreatePlayerRequest("Pepe", "Delegado", 5, null, null), CancellationToken.None);
        Assert.Null(staff.Dorsal);
    }

    [Fact]
    public async Task Create_UnknownPosition_IsRejected()
    {
        await Assert.ThrowsAsync<ValidationException>(() => new PlayerService(Db, UserOf(TeamA)).CreateAsync(
            new CreatePlayerRequest("A", "B", 99, null, null), CancellationToken.None));
    }

    [Fact]
    public async Task Update_KeepsOwnDorsalAndChangesState()
    {
        var player = AddPlayer(TeamA, dorsal: 9);

        var updated = await new PlayerService(Db, UserOf(TeamA)).UpdateAsync(
            player.Id, new UpdatePlayerRequest("Otro", "Nombre", 4, 9, null, "inactive"), CancellationToken.None);

        Assert.Equal("inactive", updated.State);
        Assert.Equal(9, updated.Dorsal);
    }

    [Fact]
    public async Task Delete_WithHistory_IsConflict_WithoutHistory_Deletes()
    {
        var withHistory = AddPlayer(TeamA);
        var clean = AddPlayer(TeamA);
        var training = new Training { TeamId = TeamA, TrainingDate = new DateOnly(2026, 1, 1) };
        training.TrainingAttendances.Add(new TrainingAttendance { PlayerId = withHistory.Id, Attended = true });
        Db.Trainings.Add(training);
        Db.SaveChanges();
        var service = new PlayerService(Db, UserOf(TeamA));

        await Assert.ThrowsAsync<ConflictException>(() => service.DeleteAsync(withHistory.Id, CancellationToken.None));
        await service.DeleteAsync(clean.Id, CancellationToken.None);

        Assert.DoesNotContain(Db.Players, p => p.Id == clean.Id);
    }

    [Fact]
    public async Task UserWithoutTeam_IsForbidden()
    {
        var service = new PlayerService(Db, new NoTeamUser());

        await Assert.ThrowsAsync<ForbiddenException>(() => service.GetAllAsync(null, CancellationToken.None));
    }

    private sealed class NoTeamUser : ICurrentUser
    {
        public int UserId => 1;
        public int TeamId => throw new ForbiddenException("Sin equipo.");
        public string? TeamRole => null;
    }
}
