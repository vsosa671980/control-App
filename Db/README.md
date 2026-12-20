# Base de datos - PostgreSQL + pgAdmin

Stack local de desarrollo para la base de datos de la aplicación, gestionado con Docker Compose.

## Servicios

- **postgres**: base de datos PostgreSQL 16. Los datos se guardan en `Db/data/` (bind mount) para sobrevivir a la recreación del contenedor.
- **pgadmin**: interfaz web de administración de PostgreSQL, disponible en `http://localhost:5050`.

## Uso

```bash
cd Db
docker compose up -d
```

## Acceso a pgAdmin

1. Abre `http://localhost:5050`.
2. Inicia sesión con las credenciales definidas en `PGADMIN_DEFAULT_EMAIL` / `PGADMIN_DEFAULT_PASSWORD` (ver `Db/.env`, no versionado).

## Conectar pgAdmin a la base de datos

La primera vez hay que añadir el servidor manualmente (clic derecho en "Servers" → "Register" → "Server..."):

| Campo | Valor |
|---|---|
| Server Name | `App Control DB` (o el nombre que prefieras) |
| Nombre/Dirección de servidor | `postgres` (nombre del servicio en `docker-compose.yml`, no `localhost`) |
| Puerto | `5432` |
| Base de Datos | `appf_control` |
| Usuario | `XXX` (ver `POSTGRES_USER` en `Db/.env`) |
| Contraseña | `XXX` (ver `POSTGRES_PASSWORD` en `Db/.env`) |
| Rol | vacío |

> Importante: usa `postgres` como host, no `localhost`. Desde dentro del contenedor de pgAdmin, `localhost` apunta al propio contenedor de pgAdmin; `postgres` es el nombre del servicio que Docker Compose resuelve a la IP interna del contenedor de la base de datos, ya que ambos comparten la misma red.

## Variables de entorno

Las credenciales reales viven en `Db/.env` (no versionado, ver `.gitignore`). `Db/.env.example` documenta las variables necesarias sin valores:

- `POSTGRES_DB`
- `POSTGRES_USER`
- `POSTGRES_PASSWORD`
- `PGADMIN_DEFAULT_EMAIL`
- `PGADMIN_DEFAULT_PASSWORD`

## Esquema de la base de datos

- `init/001_schema.sql`: tablas del esquema `app`, constraints, triggers
  de eventos, catálogos, rol `app_backend` (con el que se conecta el
  backend .NET) y datos de prueba. Es idempotente.
- `init/002_postgrest_optional.sql`: capa para PostgREST (esquema `api`,
  roles, RLS). **No se usa**; se conserva como referencia.
- `init/003_roles.sql`: tablas `app.roles` y `app.user_roles` (rol de
  aplicación del usuario: `user`, `admin`), que usa el claim `app_role`
  del JWT. No confundir con `app.team_members.role` (owner/coach/delegate
  dentro de un equipo). Requiere haber ejecutado antes `001_schema.sql`.
  Idempotente.
- `init/004_dev_user.sql`: crea (o actualiza la contraseña de) un usuario
  owner del "Equipo de prueba", para probar el login y la API desde
  Swagger. **Solo desarrollo local**, no ejecutar en producción.
- `init/005_match_squad_position.sql`: añade la posición de cada jugador
  en la convocatoria. Ejecutar también en bases de datos ya creadas.

Como el clúster de `Db/data/` ya está inicializado, Postgres **no**
ejecuta automáticamente nada en `docker-entrypoint-initdb.d`. Hay que
lanzar los scripts a mano contra el contenedor en marcha, en orden:

```bash
cd Db
docker compose up -d
docker exec -i app-control-db psql -U <POSTGRES_USER> -d appf_control \
  -v app_password=<contraseña del rol app_backend> \
  < init/001_schema.sql
docker exec -i app-control-db psql -U <POSTGRES_USER> -d appf_control \
  < init/003_roles.sql
docker exec -i app-control-db psql -U <POSTGRES_USER> -d appf_control \
  -v dev_email=entrenador@ejemplo.test \
  -v dev_password=<contraseña de prueba> \
  < init/004_dev_user.sql
docker exec -i app-control-db psql -U <POSTGRES_USER> -d appf_control \
  -v ON_ERROR_STOP=1 < init/005_match_squad_position.sql
```

Si no se pasa `app_password`, se usa `changeme_dev_only` (solo para
desarrollo local).

El script `001_schema.sql` inserta, si no existen, un equipo "Equipo de
prueba" y sus 13 jugadores, equivalentes a los datos de prueba del front
(`INITIAL_PLAYERS`). `004_dev_user.sql` deja al usuario indicado como
`owner` de ese equipo, listo para hacer login.

## Pendiente

- Migrar el front: hoy `Player.id` y `TrainingRecord.id` son UUID en
  TypeScript; el esquema usa enteros `IDENTITY` para todas las tablas.

