using System.Text.Json;
using AppControl.Api.Contracts.Auth;
using AppControl.Api.Controllers;
using AppControl.Application.Auth;
using AppControl.Infrastructure.Auth;
using Microsoft.AspNetCore.Mvc;

namespace AppControl.Api.Tests;

public class RegistrationTests
{
    [Fact]
    public async Task Register_NormalizesEmailAndStoresPasswordHashWithoutReplacingExistingUser()
    {
        var users = new InMemoryUserRepository();
        var hasher = new PasswordHasher();
        var service = new RegisterUserService(users, hasher);
        using var cancellation = new CancellationTokenSource();

        await service.RegisterAsync("  User@Example.com  ", "secret1", cancellation.Token);
        await service.RegisterAsync("user@example.com", "other2", cancellation.Token);

        var stored = Assert.Single(users.PasswordHashes);
        Assert.Equal("user@example.com", stored.Key);
        Assert.NotEqual("secret1", stored.Value);
        Assert.True(hasher.Verify("secret1", stored.Value));
        Assert.False(hasher.Verify("other2", stored.Value));
        Assert.Equal(cancellation.Token, users.LastCancellationToken);
    }

    [Fact]
    public async Task Post_ReturnsSameResponseForNewAndExistingEmail()
    {
        var users = new InMemoryUserRepository();
        var service = new RegisterUserService(users, new PasswordHasher());
        var controller = new RegisterController(service);
        var request = new RegisterRequest("user@example.com", "secret1");

        var first = Assert.IsType<OkObjectResult>(await controller.Post(request, CancellationToken.None));
        var second = Assert.IsType<OkObjectResult>(await controller.Post(request, CancellationToken.None));

        Assert.Equal(JsonSerializer.Serialize(first.Value), JsonSerializer.Serialize(second.Value));
        Assert.Single(users.PasswordHashes);
    }

    [Fact]
    public async Task Register_PropagatesRepositoryFailures()
    {
        var service = new RegisterUserService(new FailingUserRepository(), new PasswordHasher());

        await Assert.ThrowsAsync<InvalidOperationException>(
            () => service.RegisterAsync("user@example.com", "secret1", CancellationToken.None));
    }

    private sealed class InMemoryUserRepository : IUserRepository
    {
        public Dictionary<string, string> PasswordHashes { get; } = new();
        public CancellationToken LastCancellationToken { get; private set; }

        public Task CreateIfEmailNotExistsAsync(string email, string passwordHash, CancellationToken cancellationToken)
        {
            LastCancellationToken = cancellationToken;
            PasswordHashes.TryAdd(email, passwordHash);
            return Task.CompletedTask;
        }
    }

    private sealed class FailingUserRepository : IUserRepository
    {
        public Task CreateIfEmailNotExistsAsync(string email, string passwordHash, CancellationToken cancellationToken)
            => throw new InvalidOperationException("Persistence failed.");
    }
}
