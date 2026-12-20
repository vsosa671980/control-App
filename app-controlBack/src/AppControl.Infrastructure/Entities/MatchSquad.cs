using System;
using System.Collections.Generic;

namespace AppControl.Infrastructure.Entities;

public partial class MatchSquad
{
    public int MatchId { get; set; }

    public int TeamId { get; set; }

    public int PlayerId { get; set; }

    public bool IsStarter { get; set; }

    public int? PositionId { get; set; }

    public virtual Match Match { get; set; } = null!;

    public virtual Player Player { get; set; } = null!;
}
