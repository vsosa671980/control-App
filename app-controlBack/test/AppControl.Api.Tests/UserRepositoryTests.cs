using AppControl.Infrastructure.Entities;
using AppControl.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Npgsql;

namespace AppControl.Api.Tests;

public class UserRepositoryTests
{
    [Fact]
    public async Task CreateIfEmailNotExists_IgnoresEmailUniquenessViolation()
    {
        await using var db = CreateContext(PostgresErrorCodes.UniqueViolation, "users_email_key");
        var repository = new UserRepository(db);

        await repository.CreateIfEmailNotExistsAsync("user@example.com", "hash", CancellationToken.None);

        Assert.Empty(db.ChangeTracker.Entries());
    }

    [Theory]
    [InlineData(PostgresErrorCodes.UniqueViolation, "another_constraint")]
    [InlineData(PostgresErrorCodes.NotNullViolation, "users_email_key")]
    public async Task CreateIfEmailNotExists_PropagatesOtherDatabaseErrors(string sqlState, string constraintName)
    {
        await using var db = CreateContext(sqlState, constraintName);
        var repository = new UserRepository(db);

        await Assert.ThrowsAsync<DbUpdateException>(
            () => repository.CreateIfEmailNotExistsAsync("user@example.com", "hash", CancellationToken.None));
    }

    // Base de datos en memoria con el rol 'user' sembrado: así el test no
    // necesita un PostgreSQL real. El interceptor simula el error de Npgsql.
    private static AppControlDbContext CreateContext(string sqlState, string constraintName)
    {
        var databaseName = Guid.NewGuid().ToString();
        using (var seed = new AppControlDbContext(new DbContextOptionsBuilder<AppControlDbContext>()
            .UseInMemoryDatabase(databaseName).Options))
        {
            seed.Roles.Add(new Rol { Id = 1, Description = "user" });
            seed.SaveChanges();
        }

        var error = new PostgresException("Database error", "ERROR", "ERROR", sqlState, constraintName: constraintName);
        var options = new DbContextOptionsBuilder<AppControlDbContext>()
            .UseInMemoryDatabase(databaseName)
            .AddInterceptors(new FailingSaveInterceptor(new DbUpdateException("Save failed", error)))
            .Options;
        return new AppControlDbContext(options);
    }

    private sealed class FailingSaveInterceptor(Exception exception) : SaveChangesInterceptor
    {
        public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData,
            InterceptionResult<int> result,
            CancellationToken cancellationToken = default)
            => throw exception;
    }
}
