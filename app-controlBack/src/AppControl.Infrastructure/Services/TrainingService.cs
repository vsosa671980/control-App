using AppControl.Application.Common;
using AppControl.Application.Trainings;
using AppControl.Infrastructure.Entities;
using AppControl.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace AppControl.Infrastructure.Services;

public sealed class TrainingService(AppControlDbContext db, ICurrentUser currentUser) : ITrainingService
{
    public async Task<IReadOnlyList<TrainingDto>> GetAllAsync(DateOnly? from, DateOnly? to, CancellationToken ct)
    {
        var teamId = currentUser.TeamId;
        var query = db.Trainings.AsNoTracking().Where(t => t.TeamId == teamId);
        if (from is not null)
        {
            query = query.Where(t => t.TrainingDate >= from);
        }
        if (to is not null)
        {
            query = query.Where(t => t.TrainingDate <= to);
        }

        return await query
            .OrderByDescending(t => t.TrainingDate)
            .ThenByDescending(t => t.Id)
            .Select(t => new TrainingDto(
                t.Id,
                t.TrainingDate,
                t.Location,
                t.TrainingAttendances.Count(a => a.Attended),
                t.TrainingAttendances.Count))
            .ToListAsync(ct);
    }

    public async Task<TrainingDetailDto> GetAsync(int id, CancellationToken ct)
    {
        var training = await FindAsync(id, ct);
        return await ToDetailAsync(training, ct);
    }

    public async Task<TrainingDetailDto> CreateAsync(CreateTrainingRequest request, CancellationToken ct)
    {
        var teamId = currentUser.TeamId;
        var training = new Training
        {
            TeamId = teamId,
            TrainingDate = request.TrainingDate!.Value,
            Location = Normalize(request.Location),
        };

        if (request.Attendance is { Count: > 0 } attendance)
        {
            await ValidateAttendanceAsync(teamId, attendance, ct);
            foreach (var entry in attendance)
            {
                training.TrainingAttendances.Add(ToEntity(entry));
            }
        }

        db.Trainings.Add(training);
        await db.SaveChangesAsync(ct);

        return await ToDetailAsync(training, ct);
    }

    public async Task<TrainingDetailDto> UpdateAsync(int id, UpdateTrainingRequest request, CancellationToken ct)
    {
        var training = await FindAsync(id, ct);
        training.TrainingDate = request.TrainingDate!.Value;
        training.Location = Normalize(request.Location);
        await db.SaveChangesAsync(ct);

        return await ToDetailAsync(training, ct);
    }

    public async Task<TrainingDetailDto> ReplaceAttendanceAsync(
        int id, UpdateAttendanceRequest request, CancellationToken ct)
    {
        var training = await FindAsync(id, ct);
        await ValidateAttendanceAsync(training.TeamId, request.Attendance, ct);

        db.TrainingAttendances.RemoveRange(db.TrainingAttendances.Where(a => a.TrainingId == id));
        db.TrainingAttendances.AddRange(request.Attendance.Select(entry =>
        {
            var row = ToEntity(entry);
            row.TrainingId = id;
            return row;
        }));
        await db.SaveChangesAsync(ct);

        return await ToDetailAsync(training, ct);
    }

    public async Task DeleteAsync(int id, CancellationToken ct)
    {
        var training = await FindAsync(id, ct);
        db.TrainingAttendances.RemoveRange(db.TrainingAttendances.Where(a => a.TrainingId == id));
        db.Trainings.Remove(training);
        await db.SaveChangesAsync(ct);
    }

    private async Task<Training> FindAsync(int id, CancellationToken ct)
    {
        var teamId = currentUser.TeamId;
        return await db.Trainings.SingleOrDefaultAsync(t => t.Id == id && t.TeamId == teamId, ct)
            ?? throw new NotFoundException("El entrenamiento no existe.");
    }

    private async Task ValidateAttendanceAsync(int teamId, IReadOnlyList<AttendanceEntry> entries, CancellationToken ct)
    {
        var duplicated = entries.GroupBy(e => e.PlayerId).FirstOrDefault(g => g.Count() > 1);
        if (duplicated is not null)
        {
            throw new ValidationException($"El jugador {duplicated.Key} aparece repetido.");
        }

        var ids = entries.Select(e => e.PlayerId).ToList();
        var found = await db.Players
            .AsNoTracking()
            .Where(p => p.TeamId == teamId && ids.Contains(p.Id))
            .Select(p => p.Id)
            .ToListAsync(ct);

        var missing = ids.Except(found).FirstOrDefault();
        if (missing != 0)
        {
            throw new ValidationException($"El jugador {missing} no existe en el equipo.");
        }
    }

    private async Task<TrainingDetailDto> ToDetailAsync(Training t, CancellationToken ct)
    {
        var attendance = await db.TrainingAttendances
            .AsNoTracking()
            .Where(a => a.TrainingId == t.Id)
            .OrderBy(a => a.Player.Surname)
            .ThenBy(a => a.Player.Name)
            .Select(a => new AttendanceDto(a.PlayerId, a.Player.Name, a.Player.Surname, a.Attended, a.Justification))
            .ToListAsync(ct);

        return new TrainingDetailDto(t.Id, t.TrainingDate, t.Location, attendance);
    }

    private static TrainingAttendance ToEntity(AttendanceEntry e) => new()
    {
        PlayerId = e.PlayerId,
        Attended = e.Attended,
        // La justificación solo tiene sentido si no asistió.
        Justification = e.Attended || string.IsNullOrWhiteSpace(e.Justification) ? null : e.Justification.Trim(),
    };

    private static string? Normalize(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
