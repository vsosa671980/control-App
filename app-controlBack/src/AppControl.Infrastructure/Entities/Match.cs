using System;
using System.Collections.Generic;

namespace AppControl.Infrastructure.Entities;

public partial class Match
{
    public int Id { get; set; }

    public int TeamId { get; set; }

    public int? TemplateId { get; set; }

    public DateTime MatchDate { get; set; }

    public string Address { get; set; } = null!;

    public int DurationMin { get; set; }

    public string State { get; set; } = null!;

    public DateTime CreatedAt { get; set; }

    public virtual ICollection<MatchEvent> MatchEvents { get; set; } = new List<MatchEvent>();

    public virtual ICollection<MatchSquad> MatchSquads { get; set; } = new List<MatchSquad>();

    public virtual Team Team { get; set; } = null!;

    public virtual MatchTemplate? Template { get; set; }
}
