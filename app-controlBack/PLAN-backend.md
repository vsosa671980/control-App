# Plan: backend de App Control (.NET)

Estado: **CRUD principal implementado y probado contra Postgres real**. Este documento recoge las decisiones tomadas, lo que ya existe y lo que queda pendiente.

> Sustituye a un plan anterior en Node/Express/Prisma, que se ha descartado en favor de .NET.

## 1. Decisiones tomadas

| Tema | Decisión |
|---|---|
| Arquitectura | Backend propio completo, **sin PostgREST** |
| Lenguaje y runtime | C# / .NET 10 |
| Framework HTTP | ASP.NET Core Web API, con controllers |
| Acceso a datos | Entity Framework Core + `Npgsql.EntityFrameworkCore.PostgreSQL` (PostgreSQL 16, contenedor `app-control-db`, base `appf_control`) |
| Autenticación | JWT propio (`BCrypt.Net-Next` + `System.IdentityModel.Tokens.Jwt`). No se usa ASP.NET Core Identity. |
| Organización | Solución `AppControl.slnx` con 4 proyectos en `src/`: Api, Application, Domain, Infrastructure |
| Tests | xUnit. Dominio: funciones puras. Servicios: EF Core InMemory con dos equipos sembrados, para comprobar el aislamiento |
| Ubicación | `app-controlBack/` |
| IDs | Enteros `IDENTITY` en todas las tablas. Los eventos de partido llevan además `client_uuid` (UUID único) para que la sincronización offline sea idempotente |

## 2. Estructura real de la solución

```
app-controlBack/
  AppControl.slnx
  src/
    AppControl.Api/
      Controllers/          AuthController, RegisterController, CatalogsController,
                             TeamsController, PlayersController, MatchTemplatesController,
                             MatchesController (incluye squad y events), TrainingsController
      Contracts/Auth/        LoginRequest, RegisterRequest (los DTOs de los demás recursos
                             viven en Application, no en Api)
      Authorization/         HttpCurrentUser (ICurrentUser leído del JWT), políticas
      Errors/                AppExceptionHandler (ProblemDetails + errores de Postgres)
      OpenApi/               BearerSecuritySchemeTransformer (botón Authorize en Swagger)
      Program.cs
    AppControl.Application/   Sin EF Core ni ASP.NET. Por recurso: contratos (DTOs +
                             DataAnnotations) e interfaz de servicio (Catalogs, Teams,
                             Players, MatchTemplates, Matches, Trainings, Auth)
      Common/                AppException (NotFound/Validation/Conflict/Forbidden),
                             ICurrentUser, DateTimes (exige timestamptz con zona horaria)
    AppControl.Domain/        Reglas puras, con tests, sin dependencias
      Matches/               MatchStates, MatchEventTypes, MatchEventRules (equivale al
                             CHECK match_events_fields_by_type y al trigger de void),
                             MatchScore (marcador a partir de eventos)
      Players/ Teams/        Constantes de estado (PlayerStates, TeamRoles)
    AppControl.Infrastructure/ EF Core
      Persistence/           AppControlDbContext (scaffold), UserRepository
      Services/              Implementación de cada I*Service de Application
      Auth/                  JwtTokenService, PasswordHasher, JwtOptions
      Entities/              Team, User, Player, Match, MatchEvent, Rol, UserRol...
  test/
    AppControl.Domain.Tests/  Reglas de eventos y marcador (29 tests)
    AppControl.Api.Tests/     Login, registro, UserRepository, y por cada servicio:
                             aislamiento por equipo, reglas de negocio, idempotencia (40 tests)
```

Dependencias entre proyectos: `Api → Application, Infrastructure` · `Infrastructure → Application, Domain` · `Application → Domain` · `Domain` no depende de nada.

No hay capa `Domain/Entities`: las entidades EF viven en `Infrastructure/Entities` (scaffold database-first). `Domain` solo tiene las reglas de negocio puras.

## 3. Autenticación y autorización

- `POST /api/auth/register`: registra un usuario sin equipo. Responde igual exista o no el email (no revela qué correos están registrados). El rol de aplicación `user` se asigna automáticamente (`app.roles` / `app.user_roles`, ver `Db/init/003_roles.sql`).
- `POST /api/auth/login`: verifica con bcrypt, incluye el primer equipo del usuario (si tiene) y sus roles de aplicación. Mismo mensaje si el email no existe o la contraseña es incorrecta.
- `GET /api/auth/me` (`[Authorize]`): devuelve los claims del token. Sirve para comprobar que el JWT funciona.
- Claims del JWT: `sub`, `email`, `jti`, `team_id` y `role` (team role: owner/coach/delegate) si tiene equipo, y uno o más `app_role`.
- **`ICurrentUser`** (`HttpCurrentUser` en Api, interfaz en Application) expone `UserId`, `TeamId` y `TeamRole` leídos del JWT. Todos los servicios filtran por `TeamId`: sustituye a RLS. Si el usuario no tiene equipo, `TeamId` lanza `ForbiddenException` (403).
- Políticas (`AuthorizationExtensions`):
  - `Administrador`: claim `app_role=admin`.
  - `GestionarEquipo`: tiene `team_id` y `role` es `owner` o `coach`. Para escribir.
  - `MiembroEquipo`: igual, más `delegate`. Para solo lectura.
- Swagger UI tiene botón **Authorize** (esquema Bearer declarado en `BearerSecuritySchemeTransformer`, aplicado solo a los endpoints con `[Authorize]`).
- El secreto JWT **no tiene valor por defecto** en el código (`JwtOptions.Secret = ""`); `Program.cs` falla al arrancar si no se configura (user-secrets `Jwt:Secret` o env var `Jwt__Secret`), con al menos 32 caracteres.

## 4. Endpoints implementados

Todos bajo `/api`, salvo `/health`. Todos piden `Authorization: Bearer <jwt>` excepto `auth/login` y `auth/register`.

| Método | Ruta | Política | Descripción |
|---|---|---|---|
| POST | `/api/auth/register` | anónimo | `{ email, password }` |
| POST | `/api/auth/login` | anónimo | `{ email, password }` → `{ token, expiresAt, teamId }` |
| GET | `/api/auth/me` | autenticado | Claims del token |
| POST | `/api/teams` | autenticado | Crea equipo, el usuario queda como owner |
| GET / PUT | `/api/teams/me` | MiembroEquipo / GestionarEquipo | Equipo actual |
| GET / POST | `/api/teams/me/members` | MiembroEquipo / GestionarEquipo | Miembros del equipo |
| DELETE | `/api/teams/me/members/{userId}` | GestionarEquipo | No se puede quitar al único owner |
| GET | `/api/positions`, `/api/cards` | MiembroEquipo | Catálogos de solo lectura |
| GET / POST | `/api/players` | MiembroEquipo / GestionarEquipo | `?state=active\|inactive` |
| GET / PUT / DELETE | `/api/players/{id}` | — | DELETE solo si no tiene historial (si no, 409: dar de baja) |
| GET / POST | `/api/match-templates` | — | |
| GET / PUT / DELETE | `/api/match-templates/{id}` | — | Borrar dejar `template_id = null` en los partidos |
| GET / POST | `/api/matches` | — | `?state=&from=&to=`. POST con `templateId` copia dirección/duración |
| GET / PUT / DELETE | `/api/matches/{id}` | — | PUT/DELETE solo si `state = scheduled` |
| GET / PUT | `/api/matches/{id}/squad` | — | PUT sustituye la convocatoria completa |
| GET | `/api/matches/{id}/events?active=` | — | `active=true` excluye los anulados |
| POST | `/api/matches/{id}/events` | — | Lote idempotente por `clientUuid`, en transacción |
| GET / POST | `/api/trainings` | — | `?from=&to=` |
| GET / PUT / DELETE | `/api/trainings/{id}` | — | |
| PUT | `/api/trainings/{id}/attendance` | — | Sustituye la asistencia completa |

No hay `PATCH` ni `DELETE` para eventos de partido: son de solo añadir. Para corregir uno se registra un evento `void` (`targetEventId` o `targetClientUuid` si el original va en el mismo lote).

## 5. Reglas de negocio de eventos (`AppControl.Domain.Matches`)

1. `MatchEventRules.ValidateFields`: cada `type` exige o prohíbe ciertos campos (equivale al CHECK `match_events_fields_by_type`).
2. `MatchEventRules.TryApply`: máquina de estados del partido (`scheduled → in_progress → half_time → finished`); devuelve el nuevo estado o un error si la transición no es válida.
3. `MatchEventRules.ValidateVoidTarget`: un `void` solo puede apuntar a `goal`, `opponent_goal`, `card` o `position_change` del mismo partido, y no se puede anular dos veces.
4. `MatchScore.Calculate`: marcador a partir de los eventos activos (no anulados). No se guarda, se recalcula.
5. `MatchEventService` (Infrastructure) aplica estas reglas antes de guardar, con `FOR UPDATE` sobre la fila del partido para que dos lotes simultáneos del mismo partido se procesen en orden. La base de datos las vuelve a comprobar con su CHECK y sus triggers (defensa en profundidad); `AppExceptionHandler` traduce esos errores a 400/409.
6. Se valida que jugadores, posiciones y tarjetas pertenezcan al equipo o sean válidos antes de insertar.

## 6. Sincronización offline (pendiente en el front)

1. El front debe añadir `clientUuid` (`crypto.randomUUID()`) a cada evento que guarda en local.
2. Al recuperar la conexión, envía los pendientes con `POST /api/matches/{id}/events`.
3. La respuesta trae `{ events: [{ clientUuid, id, created }], matchState, score }`: con eso marca cada evento como sincronizado y guarda su id de servidor.
4. Reenviar un lote no duplica nada (`created: false` en la respuesta).
5. `ngsw-config.json` no cachea escrituras. La cola de pendientes la gestiona la app, no el service worker.

## 7. Orden de ejecución

1. [x] `001_schema.sql`, `002_postgrest_optional.sql` (sin usar), rol `app_backend`.
2. [x] Solución `AppControl.slnx` (.NET 10), 4 proyectos.
3. [x] `AppControlDbContext` (scaffold), `GET /health`.
4. [x] Auth: registro, login, `GET /auth/me`, roles de aplicación (`003_roles.sql`), sin secreto JWT por defecto.
5. [x] Catálogos, equipo y miembros, jugadores, plantillas, partidos, convocatoria, eventos (lote idempotente), entrenamientos y asistencia. Todo con `ICurrentUser`/`team_id`, políticas por acción, y `ProblemDetails` consistente (`AppExceptionHandler`).
6. [x] Botón Authorize en Swagger (esquema Bearer).
7. [x] Tests: 29 de dominio + 40 de Api.Tests (servicios con aislamiento por equipo, reglas, idempotencia). `dotnet build` y `dotnet test` en verde.
8. [x] Probado de extremo a extremo contra Postgres real (`Db/init/004_dev_user.sql` crea un usuario de desarrollo).
9. [ ] CORS para `http://localhost:4200` (ng serve) y `http://localhost:8080` (build servido). Hoy es `AllowAnyOrigin` en Development; falta acotarlo y configurarlo para producción.
10. [ ] Tests de integración con `WebApplicationFactory` (hoy los servicios se prueban directamente con InMemory, sin pasar por HTTP/autorización real).
11. [ ] Minutos jugados: no hay endpoint ni cálculo todavía (equivalente a `PlayedMinutesCalculator` del plan original).
12. [ ] Front, en tareas aparte:
    - ids a `number`;
    - contratos `PlayerRepository`, `MatchReader` y `MatchWriter` con implementación HTTP;
    - `environment.ts` con la URL de la API;
    - interceptor con el JWT;
    - conectar login, jugadores, partidos y entrenamientos a la API real.
13. [ ] Revisar versiones de paquetes: `Microsoft.Bcl.Cryptography` 10.0.2 tiene una vulnerabilidad conocida (warning NU1903 en el build).

## 8. Preguntas abiertas

- ¿Se añade el backend como servicio en `Db/docker-compose.yml`?
- Repositorio git: `app-control/` tiene su propio `.git`. ¿`app-controlBack/` tendrá el suyo o irá en el de la raíz? Hay que preguntarlo antes de hacer commits.
- ¿Quién puede llamar a `POST /api/auth/register` en producción? Hoy es anónimo, pensado para desarrollo; falta decidir el flujo real (invitación por email, aprobación manual...).
