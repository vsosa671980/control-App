using System.ComponentModel.DataAnnotations;

namespace AppControl.Api.Contracts.Auth;

public sealed record LoginRequest(
    [Required, EmailAddress] string Email,
    [Required] string Password);

public sealed record LoginResponse(
    string Token, DateTime ExpiresAt, int? TeamId, string? TeamRole, IReadOnlyList<string> AppRoles);

public sealed record MeResponse(int UserId, string Email, int? TeamId, string? TeamRole, IReadOnlyList<string> AppRoles);
