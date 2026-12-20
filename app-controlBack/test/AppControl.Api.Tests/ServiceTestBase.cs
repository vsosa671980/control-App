using AppControl.Application.Common;
using AppControl.Infrastructure.Auth;
using AppControl.Infrastructure.Entities;
using AppControl.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace AppControl.Api.Tests;

/// <summary>
/// Base de datos en memoria con dos equipos (1 y 2) y los catálogos, como
/// los de 001_schema.sql. Los servicios se prueban con el usuario de un
/// equipo para comprobar que no ven datos del otro.
/// </summary>
public abstract class ServiceTestBase : IDisposable
{
    protected const int TeamA = 1;
    protected const int TeamB = 2;

    protected AppControlDbContext Db { get; }

    protected ServiceTestBase()
    {
        var options = new DbContextOptionsBuilder<AppControlDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        Db = new AppControlDbContext(options);
        Seed();
    }

    protected static ICurrentUser UserOf(int teamId, string role = "owner", int userId = 10) =>
        new FakeCurrentUser(userId, teamId, role);

    protected static IJwtTokenService CreateTokenService() => new JwtTokenService(Options.Create(new JwtOptions
    {
        Secret = "test-secret-with-at-least-32-characters",
    }));

    protected Player AddPlayer(int teamId, int positionId = 3, int? dorsal = null, string name = "Jugador")
    {
        var player = new Player
        {
            TeamId = teamId, Name = name, Surname = "Prueba", PositionId = positionId, Dorsal = dorsal, State = "active",
        };
        Db.Players.Add(player);
        Db.SaveChanges();
        return player;
    }

    protected Match AddMatch(int teamId, string state = "scheduled")
    {
        var match = new Match
        {
            TeamId = teamId, MatchDate = DateTime.UtcNow, Address = "Campo", DurationMin = 60, State = state,
        };
        Db.Matches.Add(match);
        Db.SaveChanges();
        return match;
    }

    private void Seed()
    {
        Db.Teams.AddRange(new Team { Id = TeamA, Name = "A" }, new Team { Id = TeamB, Name = "B" });
        Db.Positions.AddRange(
            new Position { Id = 1, Name = "Portero", PlaysOnField = true, Changeable = true },
            new Position { Id = 2, Name = "Defensa", PlaysOnField = true, Changeable = true },
            new Position { Id = 3, Name = "Centrocampista", PlaysOnField = true, Changeable = true },
            new Position { Id = 4, Name = "Delantero", PlaysOnField = true, Changeable = true },
            new Position { Id = 5, Name = "Delegado", PlaysOnField = false, Changeable = false },
            new Position { Id = 6, Name = "Entrenador", PlaysOnField = false, Changeable = false },
            new Position { Id = 7, Name = "Suplente", PlaysOnField = false, Changeable = true });
        Db.Cards.AddRange(new Card { Id = 1, Description = "Amarilla" }, new Card { Id = 2, Description = "Roja" });
        Db.SaveChanges();
    }

    public void Dispose()
    {
        Db.Dispose();
        GC.SuppressFinalize(this);
    }

    private sealed record FakeCurrentUser(int UserId, int TeamId, string? TeamRole) : ICurrentUser;
}
