using System;
using System.Collections.Generic;

namespace AppControl.Infrastructure.Entities;

public partial class MatchEventsActive
{
    public int? Id { get; set; }

    public Guid? ClientUuid { get; set; }

    public int? MatchId { get; set; }

    public int? TeamId { get; set; }

    public string? Type { get; set; }

    public DateTime? EventTime { get; set; }

    public int? PlayerId { get; set; }

    public int? FromPositionId { get; set; }

    public int? ToPositionId { get; set; }

    public int? CardId { get; set; }

    public int? TargetEventId { get; set; }

    public DateTime? CreatedAt { get; set; }
}
