using System;
using System.Collections.Generic;

namespace AppControl.Infrastructure.Entities;

public partial class TrainingAttendance
{
    public int TrainingId { get; set; }

    public int PlayerId { get; set; }

    public bool Attended { get; set; }

    public string? Justification { get; set; }

    public virtual Player Player { get; set; } = null!;

    public virtual Training Training { get; set; } = null!;
}
