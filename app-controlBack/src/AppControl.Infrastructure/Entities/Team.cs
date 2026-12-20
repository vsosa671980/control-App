using System;
using System.Collections.Generic;

namespace AppControl.Infrastructure.Entities;

public partial class Team
{
    public int Id { get; set; }

    public string Name { get; set; } = null!;

    public string? CrestUrl { get; set; }

    public DateTime CreatedAt { get; set; }

    public virtual ICollection<MatchTemplate> MatchTemplates { get; set; } = new List<MatchTemplate>();

    public virtual ICollection<Match> Matches { get; set; } = new List<Match>();

    public virtual ICollection<Player> Players { get; set; } = new List<Player>();

    public virtual ICollection<TeamMember> TeamMembers { get; set; } = new List<TeamMember>();

    public virtual ICollection<Training> Training { get; set; } = new List<Training>();
}
