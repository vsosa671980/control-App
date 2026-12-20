using System.ComponentModel.DataAnnotations;

namespace AppControl.Application.Trainings;

public sealed record TrainingDto(
    int Id,
    DateOnly TrainingDate,
    string? Location,
    int AttendedCount,
    int TotalCount);

public sealed record AttendanceDto(
    int PlayerId,
    string Name,
    string Surname,
    bool Attended,
    string? Justification);

public sealed record TrainingDetailDto(
    int Id,
    DateOnly TrainingDate,
    string? Location,
    IReadOnlyList<AttendanceDto> Attendance);

public sealed record AttendanceEntry(
    [Range(1, int.MaxValue, ErrorMessage = "playerId no es válido.")]
    int PlayerId,
    bool Attended,
    [StringLength(500, ErrorMessage = "La justificación no puede superar 500 caracteres.")]
    string? Justification);

public sealed record CreateTrainingRequest(
    [Required(ErrorMessage = "La fecha es obligatoria.")]
    DateOnly? TrainingDate,
    [StringLength(200, ErrorMessage = "El lugar no puede superar 200 caracteres.")]
    string? Location,
    IReadOnlyList<AttendanceEntry>? Attendance);

public sealed record UpdateTrainingRequest(
    [Required(ErrorMessage = "La fecha es obligatoria.")]
    DateOnly? TrainingDate,
    [StringLength(200, ErrorMessage = "El lugar no puede superar 200 caracteres.")]
    string? Location);

public sealed record UpdateAttendanceRequest(
    [Required(ErrorMessage = "La lista de asistencia es obligatoria.")]
    IReadOnlyList<AttendanceEntry> Attendance);

public interface ITrainingService
{
    Task<IReadOnlyList<TrainingDto>> GetAllAsync(DateOnly? from, DateOnly? to, CancellationToken ct);

    Task<TrainingDetailDto> GetAsync(int id, CancellationToken ct);

    Task<TrainingDetailDto> CreateAsync(CreateTrainingRequest request, CancellationToken ct);

    Task<TrainingDetailDto> UpdateAsync(int id, UpdateTrainingRequest request, CancellationToken ct);

    /// <summary>Sustituye la asistencia completa.</summary>
    Task<TrainingDetailDto> ReplaceAttendanceAsync(int id, UpdateAttendanceRequest request, CancellationToken ct);

    Task DeleteAsync(int id, CancellationToken ct);
}
