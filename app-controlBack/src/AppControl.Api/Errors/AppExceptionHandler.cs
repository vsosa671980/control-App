using AppControl.Application.Common;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace AppControl.Api.Errors;

/// <summary>
/// Traduce las excepciones de negocio y los errores de PostgreSQL a
/// respuestas ProblemDetails. El resto sigue al manejador por defecto (500).
/// </summary>
public sealed class AppExceptionHandler(
    IProblemDetailsService problemDetails,
    ILogger<AppExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken ct)
    {
        var (status, title) = exception switch
        {
            AppException app => (app.StatusCode, app.Message),
            UnauthorizedAccessException => (StatusCodes.Status401Unauthorized, exception.Message),
            DbUpdateException { InnerException: PostgresException pg } => FromPostgres(pg),
            PostgresException pg => FromPostgres(pg),
            _ => (0, string.Empty),
        };

        if (status == 0)
        {
            return false;
        }

        if (status >= 500)
        {
            logger.LogError(exception, "Error de base de datos no esperado");
        }

        context.Response.StatusCode = status;
        return await problemDetails.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = context,
            Exception = exception,
            ProblemDetails = new ProblemDetails { Status = status, Title = title },
        });
    }

    /// <summary>Defensa en profundidad: si la base de datos rechaza algo que el servicio no detectó.</summary>
    private static (int, string) FromPostgres(PostgresException pg) => pg.SqlState switch
    {
        PostgresErrorCodes.UniqueViolation => (StatusCodes.Status409Conflict, pg.ConstraintName switch
        {
            "players_team_dorsal_key" => "El dorsal ya lo lleva otro jugador del equipo.",
            "users_email_key" => "Ya existe un usuario con ese correo.",
            "match_events_client_uuid_key" => "Ese clientUuid ya está registrado.",
            _ => "El registro ya existe.",
        }),
        PostgresErrorCodes.ForeignKeyViolation =>
            (StatusCodes.Status409Conflict, "El registro está relacionado con otros datos y no se puede cambiar o borrar."),
        PostgresErrorCodes.CheckViolation =>
            (StatusCodes.Status400BadRequest, "Los datos no cumplen las reglas de la base de datos."),
        // RAISE EXCEPTION de los triggers (void y eventos de solo añadir).
        PostgresErrorCodes.RaiseException => (StatusCodes.Status400BadRequest, pg.MessageText),
        _ => (0, string.Empty),
    };
}
