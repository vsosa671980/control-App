using System;
using System.Collections.Generic;

namespace AppControl.Infrastructure.Entities;

public partial class Card
{
    public int Id { get; set; }

    public string Description { get; set; } = null!;

    public virtual ICollection<MatchEvent> MatchEvents { get; set; } = new List<MatchEvent>();
}
