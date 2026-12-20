using AppControl.Domain.Matches;

namespace AppControl.Domain.Tests;

public class MatchEventRulesTests
{
    [Theory]
    [InlineData(MatchEventTypes.Start)]
    [InlineData(MatchEventTypes.HalfTime)]
    [InlineData(MatchEventTypes.Resume)]
    [InlineData(MatchEventTypes.End)]
    [InlineData(MatchEventTypes.OpponentGoal)]
    public void ValidateFields_EventsWithoutData_AcceptEmptyAndRejectExtraFields(string type)
    {
        Assert.Null(MatchEventRules.ValidateFields(new MatchEventData(type)));
        Assert.NotNull(MatchEventRules.ValidateFields(new MatchEventData(type, PlayerId: 1)));
        Assert.NotNull(MatchEventRules.ValidateFields(new MatchEventData(type, CardId: 1)));
    }

    [Fact]
    public void ValidateFields_Goal_RequiresOnlyPlayer()
    {
        Assert.Null(MatchEventRules.ValidateFields(new MatchEventData(MatchEventTypes.Goal, PlayerId: 1)));
        Assert.NotNull(MatchEventRules.ValidateFields(new MatchEventData(MatchEventTypes.Goal)));
        Assert.NotNull(MatchEventRules.ValidateFields(new MatchEventData(MatchEventTypes.Goal, PlayerId: 1, CardId: 1)));
    }

    [Fact]
    public void ValidateFields_Card_RequiresPlayerAndCard()
    {
        Assert.Null(MatchEventRules.ValidateFields(new MatchEventData(MatchEventTypes.Card, PlayerId: 1, CardId: 2)));
        Assert.NotNull(MatchEventRules.ValidateFields(new MatchEventData(MatchEventTypes.Card, PlayerId: 1)));
        Assert.NotNull(MatchEventRules.ValidateFields(new MatchEventData(MatchEventTypes.Card, CardId: 1)));
    }

    [Fact]
    public void ValidateFields_PositionChange_RequiresPlayerAndDifferentPositions()
    {
        Assert.Null(MatchEventRules.ValidateFields(
            new MatchEventData(MatchEventTypes.PositionChange, PlayerId: 1, FromPositionId: 2, ToPositionId: 7)));
        Assert.NotNull(MatchEventRules.ValidateFields(
            new MatchEventData(MatchEventTypes.PositionChange, PlayerId: 1, FromPositionId: 2)));
        Assert.NotNull(MatchEventRules.ValidateFields(
            new MatchEventData(MatchEventTypes.PositionChange, PlayerId: 1, FromPositionId: 2, ToPositionId: 2)));
    }

    [Fact]
    public void ValidateFields_Void_RequiresOnlyTarget()
    {
        Assert.Null(MatchEventRules.ValidateFields(new MatchEventData(MatchEventTypes.Void, TargetEventId: 5)));
        Assert.NotNull(MatchEventRules.ValidateFields(new MatchEventData(MatchEventTypes.Void)));
        Assert.NotNull(MatchEventRules.ValidateFields(new MatchEventData(MatchEventTypes.Void, PlayerId: 1, TargetEventId: 5)));
    }

    [Fact]
    public void ValidateFields_UnknownType_IsRejected()
    {
        Assert.NotNull(MatchEventRules.ValidateFields(new MatchEventData("penalty")));
    }

    [Theory]
    [InlineData(MatchStates.Scheduled, MatchEventTypes.Start, MatchStates.InProgress)]
    [InlineData(MatchStates.InProgress, MatchEventTypes.HalfTime, MatchStates.HalfTime)]
    [InlineData(MatchStates.HalfTime, MatchEventTypes.Resume, MatchStates.InProgress)]
    [InlineData(MatchStates.InProgress, MatchEventTypes.End, MatchStates.Finished)]
    [InlineData(MatchStates.HalfTime, MatchEventTypes.End, MatchStates.Finished)]
    [InlineData(MatchStates.InProgress, MatchEventTypes.Goal, MatchStates.InProgress)]
    [InlineData(MatchStates.HalfTime, MatchEventTypes.PositionChange, MatchStates.HalfTime)]
    [InlineData(MatchStates.Finished, MatchEventTypes.Void, MatchStates.Finished)]
    public void TryApply_ValidTransitions(string state, string type, string expected)
    {
        Assert.Null(MatchEventRules.TryApply(state, type, out var newState));
        Assert.Equal(expected, newState);
    }

    [Theory]
    [InlineData(MatchStates.InProgress, MatchEventTypes.Start)]
    [InlineData(MatchStates.Scheduled, MatchEventTypes.HalfTime)]
    [InlineData(MatchStates.InProgress, MatchEventTypes.Resume)]
    [InlineData(MatchStates.Scheduled, MatchEventTypes.End)]
    [InlineData(MatchStates.Finished, MatchEventTypes.End)]
    [InlineData(MatchStates.Scheduled, MatchEventTypes.Goal)]
    [InlineData(MatchStates.Finished, MatchEventTypes.Card)]
    [InlineData(MatchStates.Scheduled, MatchEventTypes.Void)]
    public void TryApply_InvalidTransitions_KeepState(string state, string type)
    {
        Assert.NotNull(MatchEventRules.TryApply(state, type, out var newState));
        Assert.Equal(state, newState);
    }

    [Fact]
    public void ValidateVoidTarget_ChecksExistenceMatchTypeAndDoubleVoid()
    {
        Assert.Null(MatchEventRules.ValidateVoidTarget(1, new VoidTarget(1, MatchEventTypes.Goal, false)));
        Assert.NotNull(MatchEventRules.ValidateVoidTarget(1, null));
        Assert.NotNull(MatchEventRules.ValidateVoidTarget(1, new VoidTarget(2, MatchEventTypes.Goal, false)));
        Assert.NotNull(MatchEventRules.ValidateVoidTarget(1, new VoidTarget(1, MatchEventTypes.Start, false)));
        Assert.NotNull(MatchEventRules.ValidateVoidTarget(1, new VoidTarget(1, MatchEventTypes.Goal, true)));
    }
}

public class MatchScoreTests
{
    [Fact]
    public void Calculate_CountsGoalsAndIgnoresVoided()
    {
        var score = MatchScore.Calculate(
        [
            new ScoreEvent(1, MatchEventTypes.Start, null),
            new ScoreEvent(2, MatchEventTypes.Goal, null),
            new ScoreEvent(3, MatchEventTypes.Goal, null),
            new ScoreEvent(4, MatchEventTypes.OpponentGoal, null),
            new ScoreEvent(5, MatchEventTypes.Void, 3),
        ]);

        Assert.Equal(new Score(1, 1), score);
    }

    [Fact]
    public void Calculate_Empty_IsZero()
    {
        Assert.Equal(new Score(0, 0), MatchScore.Calculate([]));
    }
}
