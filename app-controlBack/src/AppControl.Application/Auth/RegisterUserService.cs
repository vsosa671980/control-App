namespace AppControl.Application.Auth;

public sealed class RegisterUserService(
    IUserRepository users,
    IPasswordHasher passwordHasher) : IRegisterUserService
{
    public Task RegisterAsync(string email, string password, CancellationToken cancellationToken)
    {
        var normalizedEmail = email.Trim().ToLowerInvariant();
        var passwordHash = passwordHasher.Hash(password);

        return users.CreateIfEmailNotExistsAsync(normalizedEmail, passwordHash, cancellationToken);
    }
}
