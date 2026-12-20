namespace AppControl.Application.Auth;

public interface IUserRepository
{
    Task CreateIfEmailNotExistsAsync(string email, string passwordHash, CancellationToken cancellationToken);
}
