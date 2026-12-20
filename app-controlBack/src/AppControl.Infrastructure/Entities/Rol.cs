using System;
using System.Collections.Generic;
using System.Text;

namespace AppControl.Infrastructure.Entities
{
    public partial class Rol
    {
        public int Id { get; set; }

        public string Description { get; set; } = null!;

        public ICollection<UserRol> UserRoles { get; set; } = new List<UserRol>();
    }
}
