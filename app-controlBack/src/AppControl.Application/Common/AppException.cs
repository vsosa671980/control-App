namespace AppControl.Application.Common;

/// <summary>
/// Error de negocio que la API traduce a ProblemDetails
/// (ver AppExceptionHandler en AppControl.Api).
/// </summary>
public abstract class AppException(string message) : Exception(message)
{
    public abstract int StatusCode { get; }
}

/// <summary>404. También se usa para recursos de otro equipo, para no revelar que existen.</summary>
public sealed class NotFoundException(string message) : AppException(message)
{
    public override int StatusCode => 404;
}

/// <summary>400. Datos válidos en forma pero que incumplen una regla de negocio.</summary>
public sealed class ValidationException(string message) : AppException(message)
{
    public override int StatusCode => 400;
}

/// <summary>409. Choca con el estado actual (dorsal repetido, partido ya empezado...).</summary>
public sealed class ConflictException(string message) : AppException(message)
{
    public override int StatusCode => 409;
}

/// <summary>403. Autenticado pero sin permiso para la acción.</summary>
public sealed class ForbiddenException(string message) : AppException(message)
{
    public override int StatusCode => 403;
}
