using System;
using System.Collections.Generic;

namespace AppControl.Infrastructure.Entities;

public partial class Training
{
    public int Id { get; set; }

    public int TeamId { get; set; }

    public DateOnly TrainingDate { get; set; }

    public string? Location { get; set; }

    public DateTime CreatedAt { get; set; }

    public virtual Team Team { get; set; } = null!;

    public virtual ICollection<TrainingAttendance> TrainingAttendances { get; set; } = new List<TrainingAttendance>();
}
