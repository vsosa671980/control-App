using System.ComponentModel.DataAnnotations;

namespace AppControl.Api.Contracts.Auth;

public sealed record RecoverPasswordRequest(
    [Required(ErrorMessage = "El correo es obligatorio.")]
    [EmailAddress(ErrorMessage = "Introduce un correo válido.")]
    string Email);
