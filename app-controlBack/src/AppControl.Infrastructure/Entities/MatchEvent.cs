using System;
using System.Collections.Generic;

namespace AppControl.Infrastructure.Entities;

public partial class MatchEvent
{
    public int Id { get; set; }

    public Guid ClientUuid { get; set; }

    public int MatchId { get; set; }

    public int TeamId { get; set; }

    public string Type { get; set; } = null!;

    public DateTime EventTime { get; set; }

    public int? PlayerId { get; set; }

    public int? FromPositionId { get; set; }

    public int? ToPositionId { get; set; }

    public int? CardId { get; set; }

    public int? TargetEventId { get; set; }

    public DateTime CreatedAt { get; set; }

    public virtual Card? Card { get; set; }

    public virtual Position? FromPosition { get; set; }

    public virtual ICollection<MatchEvent> InverseTargetEvent { get; set; } = new List<MatchEvent>();

    public virtual Match Match { get; set; } = null!;

    public virtual Player? Player { get; set; }

    public virtual MatchEvent? TargetEvent { get; set; }

    public virtual Position? ToPosition { get; set; }
}
