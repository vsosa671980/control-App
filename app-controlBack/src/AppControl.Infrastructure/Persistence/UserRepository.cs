using AppControl.Application.Auth;
using AppControl.Infrastructure.Entities;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace AppControl.Infrastructure.Persistence;

public sealed class UserRepository(AppControlDbContext db) : IUserRepository
{
    public async Task CreateIfEmailNotExistsAsync(string email, string passwordHash, CancellationToken cancellationToken)
    {
        var rol = await db.Roles
        .AsNoTracking()
        .SingleOrDefaultAsync(r => r.Description == "user", cancellationToken)
        ?? throw new InvalidOperationException("No existe el rol User.");

        var user = new User { Email = email, PasswordHash = passwordHash };
        var userRol = new UserRol { RolId = rol.Id };
        user.UserRoles.Add(userRol);
        db.Users.Add(user);
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (
            exception.InnerException is PostgresException
            {
                SqlState: PostgresErrorCodes.UniqueViolation,
                ConstraintName: "users_email_key"
            })
        {
            db.Entry(user).State = EntityState.Detached;
        }
    }
}
