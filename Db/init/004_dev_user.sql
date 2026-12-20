-- =====================================================================
-- App Control - usuario de prueba (SOLO DESARROLLO LOCAL)
-- =====================================================================
-- Crea (o actualiza la contraseña de) un usuario owner del
-- "Equipo de prueba" para probar el login y la API desde Swagger.
-- El hash es bcrypt (pgcrypto, coste 12), compatible con BCrypt.Net.
--
-- Requiere 001_schema.sql y 003_roles.sql. Idempotente.
--
-- Ejecutar contra el contenedor (desde Db/):
--   docker exec -i app-control-db psql -U <POSTGRES_USER> -d appf_control \
--       -v dev_email=entrenador@ejemplo.test \
--       -v dev_password=<contraseña> \
--       < init/004_dev_user.sql
--
-- No ejecutar en producción.
-- =====================================================================

\set ON_ERROR_STOP on

\if :{?dev_email}
\else
  \set dev_email entrenador@ejemplo.test
\endif

\if :{?dev_password}
\else
  \echo 'Falta -v dev_password=<contraseña>'
  \quit
\endif

INSERT INTO app.users (email, password_hash)
VALUES (lower(trim(:'dev_email')), crypt(:'dev_password', gen_salt('bf', 12)))
ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash;

INSERT INTO app.user_roles (user_id, rol_id)
SELECT u.id, r.id
FROM app.users u, app.roles r
WHERE u.email = lower(trim(:'dev_email')) AND r.description = 'user'
ON CONFLICT DO NOTHING;

INSERT INTO app.team_members (user_id, team_id, role)
SELECT u.id, t.id, 'owner'
FROM app.users u, app.teams t
WHERE u.email = lower(trim(:'dev_email')) AND t.name = 'Equipo de prueba'
ON CONFLICT DO NOTHING;

SELECT u.id, u.email, tm.team_id, tm.role
FROM app.users u
LEFT JOIN app.team_members tm ON tm.user_id = u.id
WHERE u.email = lower(trim(:'dev_email'));
