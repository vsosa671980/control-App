using System;
using System.Collections.Generic;

namespace AppControl.Infrastructure.Entities;

public partial class Player
{
    public int Id { get; set; }

    public int TeamId { get; set; }

    public string Name { get; set; } = null!;

    public string Surname { get; set; } = null!;

    public int PositionId { get; set; }

    public int? Dorsal { get; set; }        

    public string? PhotoUrl { get; set; }

    public string State { get; set; } = null!;

    public DateTime CreatedAt { get; set; }

    public virtual ICollection<MatchEvent> MatchEvents { get; set; } = new List<MatchEvent>();

    public virtual ICollection<MatchSquad> MatchSquads { get; set; } = new List<MatchSquad>();

    public virtual Position Position { get; set; } = null!;

    public virtual Team Team { get; set; } = null!;

    public virtual ICollection<TrainingAttendance> TrainingAttendances { get; set; } = new List<TrainingAttendance>();
}
    