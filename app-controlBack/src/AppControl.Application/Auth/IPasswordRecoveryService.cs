namespace AppControl.Application.Auth;

public interface IPasswordRecoveryService
{
    Task RequestAsync(string email, CancellationToken cancellationToken);
}
