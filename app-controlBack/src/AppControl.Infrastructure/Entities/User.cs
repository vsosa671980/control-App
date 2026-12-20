using System;
using System.Collections.Generic;

namespace AppControl.Infrastructure.Entities;

public partial class User
{
    public int Id { get; set; }

    public string Email { get; set; } = null!;

    public string PasswordHash { get; set; } = null!;

    public DateTime CreatedAt { get; set; }

    public virtual ICollection<TeamMember> TeamMembers { get; set; } = new List<TeamMember>();

    public ICollection<UserRol> UserRoles { get; set; } = new List<UserRol>();
}
