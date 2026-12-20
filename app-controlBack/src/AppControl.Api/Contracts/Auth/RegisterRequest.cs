using System.ComponentModel.DataAnnotations;

namespace AppControl.Api.Contracts.Auth;

public sealed record RegisterRequest(
    [Required(ErrorMessage = "El correo es obligatorio.")]
    [EmailAddress(ErrorMessage = "Introduce un correo válido.")]
    string Email,
    [Required(ErrorMessage = "La contraseña es obligatoria.")]
    [MinLength(6, ErrorMessage = "La contraseña debe tener al menos 6 caracteres.")]
    [RegularExpression(@"^(?=.*[a-zA-Z])(?=.*[0-9]).+$", ErrorMessage = "La contraseña debe contener al menos una letra y un número.")]
    string Password);
