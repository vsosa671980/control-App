using System;
using System.Collections.Generic;

namespace AppControl.Infrastructure.Entities;

public partial class Position
{
    public int Id { get; set; }

    public string Name { get; set; } = null!;

    public bool PlaysOnField { get; set; }

    public bool Changeable { get; set; }

    public virtual ICollection<MatchEvent> MatchEventFromPositions { get; set; } = new List<MatchEvent>();

    public virtual ICollection<MatchEvent> MatchEventToPositions { get; set; } = new List<MatchEvent>();

    public virtual ICollection<Player> Players { get; set; } = new List<Player>();
}
