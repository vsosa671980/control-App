using System;
using System.Collections.Generic;

namespace AppControl.Infrastructure.Entities;

public partial class TeamMember
{
    public int UserId { get; set; }

    public int TeamId { get; set; }

    public string Role { get; set; } = null!;

    public virtual Team Team { get; set; } = null!;

    public virtual User User { get; set; } = null!;
}
