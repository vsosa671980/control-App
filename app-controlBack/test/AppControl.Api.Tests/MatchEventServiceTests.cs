using AppControl.Application.Common;
using AppControl.Application.Matches;
using AppControl.Infrastructure.Services;

namespace AppControl.Api.Tests;

public class MatchEventServiceTests : ServiceTestBase
{
    private static readonly DateTime T0 = new(2026, 3, 15, 10, 30, 0, DateTimeKind.Utc);

    private static CreateMatchEventRequest Ev(
        string type, int minute, int? player = null, int? card = null, int? from = null, int? to = null,
        int? targetId = null, Guid? targetUuid = null, Guid? uuid = null) =>
        new(uuid ?? Guid.NewGuid(), type, T0.AddMinutes(minute), player, from, to, card, targetId, targetUuid);

    [Fact]
    public async Task Add_FullMatch_UpdatesStateAndScore()
    {
        var match = AddMatch(TeamA);
        var player = AddPlayer(TeamA, 4, 9);
        var service = new MatchEventService(Db, UserOf(TeamA));

        var result = await service.AddAsync(match.Id, new CreateMatchEventsRequest(
        [
            Ev("start", 0),
            Ev("goal", 10, player: player.Id),
            Ev("opponent_goal", 20),
            Ev("half_time", 25),
            Ev("resume", 35),
            Ev("card", 40, player: player.Id, card: 1),
            Ev("position_change", 45, player: player.Id, from: 4, to: 7),
            Ev("end", 60),
        ]), CancellationToken.None);

        Assert.Equal("finished", result.MatchState);
        Assert.Equal(new ScoreDto(1, 1), result.Score);
        Assert.All(result.Events, e => Assert.True(e.Created));
        Assert.Equal("finished", Db.Matches.Single(m => m.Id == match.Id).State);
    }

    [Fact]
    public async Task Add_SameBatchTwice_IsIdempotent()
    {
        var match = AddMatch(TeamA);
        var service = new MatchEventService(Db, UserOf(TeamA));
        var batch = new CreateMatchEventsRequest([Ev("start", 0), Ev("opponent_goal", 5)]);

        var first = await service.AddAsync(match.Id, batch, CancellationToken.None);
        var second = await service.AddAsync(match.Id, batch, CancellationToken.None);

        Assert.Equal(2, Db.MatchEvents.Count());
        Assert.All(second.Events, e => Assert.False(e.Created));
        Assert.Equal(first.Events.Select(e => e.Id), second.Events.Select(e => e.Id));
        Assert.Equal(new ScoreDto(0, 1), second.Score);
    }

    [Fact]
    public async Task Add_InvalidEvent_RejectsWholeBatch()
    {
        var match = AddMatch(TeamA);
        var service = new MatchEventService(Db, UserOf(TeamA));

        // Un gol sin jugador invalida el lote: tampoco entra el start.
        await Assert.ThrowsAsync<ValidationException>(() => service.AddAsync(match.Id,
            new CreateMatchEventsRequest([Ev("start", 0), Ev("goal", 5)]), CancellationToken.None));

        Assert.Empty(Db.MatchEvents);
        Assert.Equal("scheduled", Db.Matches.Single(m => m.Id == match.Id).State);
    }

    [Fact]
    public async Task Add_EventBeforeStart_IsRejected()
    {
        var match = AddMatch(TeamA);

        await Assert.ThrowsAsync<ValidationException>(() => new MatchEventService(Db, UserOf(TeamA)).AddAsync(
            match.Id, new CreateMatchEventsRequest([Ev("opponent_goal", 0)]), CancellationToken.None));
    }

    [Fact]
    public async Task Add_PlayerOfAnotherTeam_IsRejected()
    {
        var match = AddMatch(TeamA, "in_progress");
        var foreign = AddPlayer(TeamB, 4);

        await Assert.ThrowsAsync<ValidationException>(() => new MatchEventService(Db, UserOf(TeamA)).AddAsync(
            match.Id, new CreateMatchEventsRequest([Ev("goal", 1, player: foreign.Id)]), CancellationToken.None));
    }

    [Fact]
    public async Task Add_MatchOfAnotherTeam_IsNotFound()
    {
        var match = AddMatch(TeamB);

        await Assert.ThrowsAsync<NotFoundException>(() => new MatchEventService(Db, UserOf(TeamA)).AddAsync(
            match.Id, new CreateMatchEventsRequest([Ev("start", 0)]), CancellationToken.None));
    }

    [Fact]
    public async Task Void_ByServerIdAndByClientUuidInSameBatch_UpdatesScore()
    {
        var match = AddMatch(TeamA);
        var player = AddPlayer(TeamA, 4);
        var service = new MatchEventService(Db, UserOf(TeamA));

        var first = await service.AddAsync(match.Id, new CreateMatchEventsRequest(
            [Ev("start", 0), Ev("goal", 5, player: player.Id)]), CancellationToken.None);
        var goalId = first.Events[1].Id;

        var opponentGoal = Guid.NewGuid();
        var result = await service.AddAsync(match.Id, new CreateMatchEventsRequest(
        [
            Ev("void", 6, targetId: goalId),
            Ev("opponent_goal", 7, uuid: opponentGoal),
            Ev("void", 8, targetUuid: opponentGoal),
        ]), CancellationToken.None);

        Assert.Equal(new ScoreDto(0, 0), result.Score);

        var active = await service.GetAllAsync(match.Id, activeOnly: true, CancellationToken.None);
        Assert.DoesNotContain(active, e => e.Type is "goal" or "opponent_goal");
        var all = await service.GetAllAsync(match.Id, activeOnly: false, CancellationToken.None);
        Assert.True(all.Single(e => e.Id == goalId).Voided);
    }

    [Fact]
    public async Task Void_InvalidTargets_AreRejected()
    {
        var match = AddMatch(TeamA);
        var service = new MatchEventService(Db, UserOf(TeamA));
        var start = await service.AddAsync(match.Id,
            new CreateMatchEventsRequest([Ev("start", 0), Ev("opponent_goal", 1)]), CancellationToken.None);

        // No se puede anular un start.
        await Assert.ThrowsAsync<ValidationException>(() => service.AddAsync(match.Id,
            new CreateMatchEventsRequest([Ev("void", 2, targetId: start.Events[0].Id)]), CancellationToken.None));

        // No se puede anular dos veces.
        var goalId = start.Events[1].Id;
        await service.AddAsync(match.Id, new CreateMatchEventsRequest([Ev("void", 3, targetId: goalId)]), CancellationToken.None);
        await Assert.ThrowsAsync<ValidationException>(() => service.AddAsync(match.Id,
            new CreateMatchEventsRequest([Ev("void", 4, targetId: goalId)]), CancellationToken.None));

        // Evento de otro partido.
        var other = AddMatch(TeamA);
        await Assert.ThrowsAsync<ValidationException>(() => service.AddAsync(other.Id,
            new CreateMatchEventsRequest([Ev("start", 0), Ev("void", 1, targetId: goalId)]), CancellationToken.None));
    }

    [Fact]
    public async Task Add_ReusingClientUuidOfAnotherMatch_IsConflict()
    {
        var m1 = AddMatch(TeamA);
        var m2 = AddMatch(TeamA);
        var service = new MatchEventService(Db, UserOf(TeamA));
        var uuid = Guid.NewGuid();
        await service.AddAsync(m1.Id, new CreateMatchEventsRequest([Ev("start", 0, uuid: uuid)]), CancellationToken.None);

        await Assert.ThrowsAsync<ConflictException>(() => service.AddAsync(
            m2.Id, new CreateMatchEventsRequest([Ev("start", 0, uuid: uuid)]), CancellationToken.None));
    }

    [Fact]
    public async Task Add_PositionChangeToNonChangeablePosition_IsRejected()
    {
        var match = AddMatch(TeamA, "in_progress");
        var player = AddPlayer(TeamA, 3);

        await Assert.ThrowsAsync<ValidationException>(() => new MatchEventService(Db, UserOf(TeamA)).AddAsync(
            match.Id,
            new CreateMatchEventsRequest([Ev("position_change", 1, player: player.Id, from: 3, to: 6)]),
            CancellationToken.None));
    }
}
