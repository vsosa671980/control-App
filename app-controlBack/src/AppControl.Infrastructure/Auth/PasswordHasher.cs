using AppControl.Application.Auth;

namespace AppControl.Infrastructure.Auth;

/// <summary>Hash de contraseñas con bcrypt.</summary>
public sealed class PasswordHasher : IPasswordHasher
{
    private const int WorkFactor = 12;

    public string Hash(string password) => BCrypt.Net.BCrypt.HashPassword(password, WorkFactor);

    public bool Verify(string password, string passwordHash)
    {
        try
        {
            return BCrypt.Net.BCrypt.Verify(password, passwordHash);
        }
        catch (BCrypt.Net.SaltParseException)
        {
            // Hash guardado con un formato que no es bcrypt: credenciales inválidas.
            return false;
        }
    }
}
