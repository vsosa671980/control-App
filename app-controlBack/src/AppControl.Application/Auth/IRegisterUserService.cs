namespace AppControl.Application.Auth;

public interface IRegisterUserService
{
    Task RegisterAsync(string email, string password, CancellationToken cancellationToken);
}
