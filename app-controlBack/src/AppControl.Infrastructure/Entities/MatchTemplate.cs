using System;
using System.Collections.Generic;

namespace AppControl.Infrastructure.Entities;

public partial class MatchTemplate
{
    public int Id { get; set; }

    public int TeamId { get; set; }

    public string Name { get; set; } = null!;

    public string? Address { get; set; }

    public int DurationMin { get; set; }

    public DateTime CreatedAt { get; set; }

    public virtual ICollection<Match> Matches { get; set; } = new List<Match>();

    public virtual Team Team { get; set; } = null!;
}
