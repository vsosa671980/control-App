using AppControl.Application.Common;
using AppControl.Application.Teams;
using AppControl.Domain.Teams;
using AppControl.Infrastructure.Auth;
using AppControl.Infrastructure.Entities;
using AppControl.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace AppControl.Infrastructure.Services;

public sealed class TeamService(
    AppControlDbContext db, ICurrentUser currentUser, IJwtTokenService tokenService) : ITeamService
{
    public async Task<CreateTeamResult> CreateAsync(SaveTeamRequest request, CancellationToken ct)
    {
        var team = new Team { Name = request.Name.Trim(), CrestUrl = Normalize(request.CrestUrl) };
        team.TeamMembers.Add(new TeamMember { UserId = currentUser.UserId, Role = TeamRoles.Owner });
        db.Teams.Add(team);
        await db.SaveChangesAsync(ct);

        // Devolvemos un JWT nuevo con team_id: el usuario no tiene que volver a iniciar sesión.
        var user = await db.Users
            .AsNoTracking()
            .Where(u => u.Id == currentUser.UserId)
            .Select(u => new { u.Email, Roles = u.UserRoles.Select(ur => ur.Rol.Description).ToArray() })
            .SingleAsync(ct);
        var token = tokenService.Create(currentUser.UserId, user.Email, team.Id, TeamRoles.Owner, user.Roles);

        return new CreateTeamResult(ToDto(team), token.Token, token.ExpiresAt, TeamRoles.Owner, user.Roles);
    }

    public async Task<TeamDto> GetCurrentAsync(CancellationToken ct)
    {
        var team = await FindCurrentAsync(ct);
        return ToDto(team);
    }

    public async Task<TeamDto> UpdateCurrentAsync(SaveTeamRequest request, CancellationToken ct)
    {
        RequireOwner();
        var team = await FindCurrentAsync(ct);
        team.Name = request.Name.Trim();
        team.CrestUrl = Normalize(request.CrestUrl);
        await db.SaveChangesAsync(ct);

        return ToDto(team);
    }

    public async Task<IReadOnlyList<TeamMemberDto>> GetMembersAsync(CancellationToken ct)
    {
        var teamId = currentUser.TeamId;
        return await db.TeamMembers
            .AsNoTracking()
            .Where(m => m.TeamId == teamId)
            .OrderBy(m => m.User.Email)
            .Select(m => new TeamMemberDto(m.UserId, m.User.Email, m.Role))
            .ToListAsync(ct);
    }

    public async Task<TeamMemberDto> AddMemberAsync(AddTeamMemberRequest request, CancellationToken ct)
    {
        RequireOwner();
        var teamId = currentUser.TeamId;
        var email = request.Email.Trim().ToLowerInvariant();

        var user = await db.Users.SingleOrDefaultAsync(u => u.Email == email, ct)
            ?? throw new NotFoundException("No hay ningún usuario registrado con ese correo.");

        if (await db.TeamMembers.AnyAsync(m => m.TeamId == teamId && m.UserId == user.Id, ct))
        {
            throw new ConflictException("El usuario ya pertenece al equipo.");
        }

        db.TeamMembers.Add(new TeamMember { UserId = user.Id, TeamId = teamId, Role = request.Role });
        await db.SaveChangesAsync(ct);

        return new TeamMemberDto(user.Id, user.Email, request.Role);
    }

    public async Task RemoveMemberAsync(int userId, CancellationToken ct)
    {
        RequireOwner();
        var teamId = currentUser.TeamId;

        var member = await db.TeamMembers.SingleOrDefaultAsync(m => m.TeamId == teamId && m.UserId == userId, ct)
            ?? throw new NotFoundException("El usuario no pertenece al equipo.");

        if (member.Role == TeamRoles.Owner &&
            !await db.TeamMembers.AnyAsync(m => m.TeamId == teamId && m.UserId != userId && m.Role == TeamRoles.Owner, ct))
        {
            throw new ConflictException("No se puede quitar al único owner del equipo.");
        }

        db.TeamMembers.Remove(member);
        await db.SaveChangesAsync(ct);
    }

    private async Task<Team> FindCurrentAsync(CancellationToken ct)
    {
        var teamId = currentUser.TeamId;
        return await db.Teams.SingleOrDefaultAsync(t => t.Id == teamId, ct)
            ?? throw new NotFoundException("El equipo no existe.");
    }

    private void RequireOwner()
    {
        if (currentUser.TeamRole != TeamRoles.Owner)
        {
            throw new ForbiddenException("Solo el owner del equipo puede hacer esto.");
        }
    }

    private static string? Normalize(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static TeamDto ToDto(Team t) => new(t.Id, t.Name, t.CrestUrl, DateTimes.AsUtc(t.CreatedAt));

    public async Task<List<TeamDto>> GetTeamsOfUserAsync(int userId, CancellationToken ct)
    {
        var userTeams = await db.TeamMembers
            .AsNoTracking()
            .Where(m => m.UserId == userId)
            .OrderBy(m => m.TeamId)
            .Select(m => m.Team)
            .ToListAsync(ct);
        return userTeams.Select(ToDto).ToList();
    }
}
