using System.Text;
using System.Text.Json.Serialization;
using AppControl.Api.Authorization;
using AppControl.Api.Errors;
using AppControl.Api.OpenApi;
using AppControl.Application.Auth;
using AppControl.Application.Catalogs;
using AppControl.Application.Common;
using AppControl.Application.Matches;
using AppControl.Application.MatchTemplates;
using AppControl.Application.Players;
using AppControl.Application.Teams;
using AppControl.Application.Trainings;
using AppControl.Infrastructure.Auth;
using AppControl.Infrastructure.Persistence;
using AppControl.Infrastructure.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

// La cadena de conexión se lee de la configuración: en desarrollo, de
// user-secrets (ConnectionStrings:AppControl); en producción, de una
// variable de entorno (ConnectionStrings__AppControl).
var connectionString =
    builder.Configuration.GetConnectionString("AppControl")
    ?? throw new InvalidOperationException(
        "Falta la cadena de conexión 'ConnectionStrings:AppControl'.");

builder.Services.AddDbContext<AppControlDbContext>(options =>
    options.UseNpgsql(connectionString));

// --- Autenticación JWT ---
// El secreto va en user-secrets (Jwt:Secret) o en la variable de entorno Jwt__Secret.
var jwtSection = builder.Configuration.GetSection(JwtOptions.SectionName);
var jwtOptions = jwtSection.Get<JwtOptions>() ?? new JwtOptions();
if (jwtOptions.Secret.Length < 32)
{
    throw new InvalidOperationException(
        "Falta 'Jwt:Secret' o tiene menos de 32 caracteres.");
}

builder.Services.Configure<JwtOptions>(jwtSection);
builder.Services.AddSingleton<IPasswordHasher, PasswordHasher>();
builder.Services.AddSingleton<IJwtTokenService, JwtTokenService>();
builder.Services.AddScoped<IUserRepository, UserRepository>();
builder.Services.AddScoped<IRegisterUserService, RegisterUserService>();

// --- Usuario actual y servicios de la aplicación ---
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUser, HttpCurrentUser>();
builder.Services.AddScoped<ICatalogService, CatalogService>();
builder.Services.AddScoped<ITeamService, TeamService>();
builder.Services.AddScoped<IPlayerService, PlayerService>();
builder.Services.AddScoped<IMatchTemplateService, MatchTemplateService>();
builder.Services.AddScoped<IMatchService, MatchService>();
builder.Services.AddScoped<IMatchEventService, MatchEventService>();
builder.Services.AddScoped<ITrainingService, TrainingService>();

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.MapInboundClaims = false; // conserva "sub", "team_id"... tal cual
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwtOptions.Issuer,
            ValidateAudience = true,
            ValidAudience = jwtOptions.Audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtOptions.Secret)),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromMinutes(1),
            NameClaimType = "sub",
            RoleClaimType = "role",
        };
    });

builder.Services.AddAppAuthorization();

builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<AppExceptionHandler>();
builder.Services.AddControllers()
    .AddJsonOptions(o => o.JsonSerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.Never);
builder.Services.AddOpenApi(options =>
{
    var bearer = new BearerSecuritySchemeTransformer();
    options.AddDocumentTransformer(bearer);
    options.AddOperationTransformer(bearer);
});

if (builder.Environment.IsDevelopment())
{
    builder.Services.AddCors(options =>
    {
        options.AddPolicy("FrontendLocal", policy =>
            policy.AllowAnyOrigin()
                  .AllowAnyHeader()
                  .AllowAnyMethod());
    });
}

var app = builder.Build();

app.UseExceptionHandler();
app.UseStatusCodePages();

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint("/openapi/v1.json", "AppControl API");
        options.EnablePersistAuthorization(); // conserva el token al recargar
    });
    app.UseCors("FrontendLocal");
}

app.UseHttpsRedirection();

app.UseAuthentication();
app.UseAuthorization();

// Comprueba que la API llega a PostgreSQL. 200 si conecta, 503 si no.
app.MapGet("/health", async (AppControlDbContext db, CancellationToken ct) =>
    await db.Database.CanConnectAsync(ct)
        ? Results.Ok(new { status = "ok", database = "ok" })
        : Results.Json(new { status = "degraded", database = "unreachable" },
            statusCode: StatusCodes.Status503ServiceUnavailable));

app.MapControllers();

app.Run();

/// <summary>Visible para los tests de integración (WebApplicationFactory).</summary>
public partial class Program;
