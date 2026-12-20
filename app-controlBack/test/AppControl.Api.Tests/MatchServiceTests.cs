using AppControl.Application.Common;
using AppControl.Application.Matches;
using AppControl.Infrastructure.Entities;
using AppControl.Infrastructure.Services;

namespace AppControl.Api.Tests;

public class MatchServiceTests : ServiceTestBase
{
    private static readonly DateTime Date = new(2026, 3, 15, 10, 30, 0, DateTimeKind.Utc);

    [Fact]
    public async Task Create_FromTemplate_CopiesAddressAndDuration()
    {
        var template = new MatchTemplate { TeamId = TeamA, Name = "Liga", Address = "Campo Municipal", DurationMin = 50 };
        Db.MatchTemplates.Add(template);
        Db.SaveChanges();
        var service = new MatchService(Db, UserOf(TeamA));

        var match = await service.CreateAsync(new CreateMatchRequest(Date, null, null, template.Id), CancellationToken.None);

        Assert.Equal("Campo Municipal", match.Address);
        Assert.Equal(50, match.DurationMin);
        Assert.Equal("scheduled", match.State);

        // Editar la plantilla no cambia el partido ya creado.
        await new MatchTemplateService(Db, UserOf(TeamA)).UpdateAsync(
            template.Id, new("Liga", "Otro campo", 70), CancellationToken.None);
        var reloaded = await service.GetAsync(match.Id, CancellationToken.None);
        Assert.Equal("Campo Municipal", reloaded.Address);
        Assert.Equal(50, reloaded.DurationMin);
    }

    [Fact]
    public async Task Create_WithTemplateOfAnotherTeam_IsRejected()
    {
        var template = new MatchTemplate { TeamId = TeamB, Name = "Ajena", Address = "X", DurationMin = 60 };
        Db.MatchTemplates.Add(template);
        Db.SaveChanges();

        await Assert.ThrowsAsync<ValidationException>(() => new MatchService(Db, UserOf(TeamA))
            .CreateAsync(new CreateMatchRequest(Date, null, null, template.Id), CancellationToken.None));
    }

    [Fact]
    public async Task Create_DateWithoutTimeZone_IsRejected()
    {
        var unspecified = new DateTime(2026, 3, 15, 11, 30, 0, DateTimeKind.Unspecified);

        await Assert.ThrowsAsync<ValidationException>(() => new MatchService(Db, UserOf(TeamA))
            .CreateAsync(new CreateMatchRequest(unspecified, "Campo", 60, null), CancellationToken.None));
    }

    [Fact]
    public async Task UpdateAndDelete_StartedMatch_IsConflict()
    {
        var match = AddMatch(TeamA, "in_progress");
        var service = new MatchService(Db, UserOf(TeamA));

        await Assert.ThrowsAsync<ConflictException>(() => service.UpdateAsync(
            match.Id, new UpdateMatchRequest(Date, "Campo", 60), CancellationToken.None));
        await Assert.ThrowsAsync<ConflictException>(() => service.DeleteAsync(match.Id, CancellationToken.None));
    }

    [Fact]
    public async Task GetAll_OnlyCurrentTeam_AndFiltersByState()
    {
        AddMatch(TeamA, "scheduled");
        AddMatch(TeamA, "finished");
        AddMatch(TeamB, "scheduled");
        var service = new MatchService(Db, UserOf(TeamA));

        Assert.Equal(2, (await service.GetAllAsync(null, null, null, CancellationToken.None)).Count);
        Assert.Single(await service.GetAllAsync("finished", null, null, CancellationToken.None));
        await Assert.ThrowsAsync<ValidationException>(() => service.GetAllAsync("bad", null, null, CancellationToken.None));
    }

    [Fact]
    public async Task ReplaceSquad_ValidatesPlayersAndReplacesList()
    {
        var match = AddMatch(TeamA);
        var p1 = AddPlayer(TeamA, 1, 1);
        var p2 = AddPlayer(TeamA, 3, 8);
        var delegado = AddPlayer(TeamA, 5);
        var foreign = AddPlayer(TeamB, 3, 5);
        var service = new MatchService(Db, UserOf(TeamA));

        await Assert.ThrowsAsync<ValidationException>(() => service.ReplaceSquadAsync(
            match.Id, new UpdateSquadRequest([new SquadEntry(foreign.Id, true)]), CancellationToken.None));
        await Assert.ThrowsAsync<ValidationException>(() => service.ReplaceSquadAsync(
            match.Id, new UpdateSquadRequest([new SquadEntry(delegado.Id, true)]), CancellationToken.None));
        await Assert.ThrowsAsync<ValidationException>(() => service.ReplaceSquadAsync(
            match.Id, new UpdateSquadRequest([new SquadEntry(p1.Id, true), new SquadEntry(p1.Id, false)]), CancellationToken.None));

        await service.ReplaceSquadAsync(match.Id,
            new UpdateSquadRequest([new SquadEntry(p1.Id, true), new SquadEntry(p2.Id, false)]), CancellationToken.None);
        var squad = await service.ReplaceSquadAsync(match.Id,
            new UpdateSquadRequest([new SquadEntry(p2.Id, true), new SquadEntry(delegado.Id, false)]), CancellationToken.None);

        Assert.Equal([p2.Id, delegado.Id], squad.Select(s => s.PlayerId));
        Assert.True(squad[0].IsStarter);
    }

    [Fact]
    public async Task ReplaceSquad_StoresAssignedPositionAndRejectsUnknownOne()
    {
        var match = AddMatch(TeamA);
        var p1 = AddPlayer(TeamA, 1, 1);
        var p2 = AddPlayer(TeamA, 3, 8);
        var service = new MatchService(Db, UserOf(TeamA));
        await Assert.ThrowsAsync<ValidationException>(() => service.ReplaceSquadAsync(
            match.Id, new UpdateSquadRequest([new SquadEntry(p1.Id, true, 999)]), CancellationToken.None));
        var squad = await service.ReplaceSquadAsync(match.Id,
            new UpdateSquadRequest([new SquadEntry(p1.Id, true, 4), new SquadEntry(p2.Id, false)]), CancellationToken.None);
        Assert.Equal(4, squad.Single(s => s.PlayerId == p1.Id).PositionId);
    }
}
