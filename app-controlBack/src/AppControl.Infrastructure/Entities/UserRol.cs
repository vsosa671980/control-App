using System;
using System.Collections.Generic;
using System.Text;

namespace AppControl.Infrastructure.Entities
{
    public class UserRol
    {
        public int UserId { get; set; }
        public int RolId { get; set; }

        public User User { get; set; } = null!;
        public Rol Rol { get; set; } = null!;
    }
}
