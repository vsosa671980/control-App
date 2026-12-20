-- =====================================================================
-- App Control - roles de aplicación (PostgreSQL 16)
-- =====================================================================
-- Tablas app.roles y app.user_roles que usa el backend .NET para el
-- claim "app_role" del JWT (user, admin). No confundir con el rol dentro
-- de un equipo (app.team_members.role: owner, coach, delegate).
--
-- Requiere haber ejecutado antes 001_schema.sql. Idempotente y no toca
-- la contraseña del rol app_backend.
--
-- Ejecutar contra el contenedor (desde Db/):
--   docker exec -i app-control-db psql -U <POSTGRES_USER> -d appf_control \
--       < init/003_roles.sql
-- =====================================================================

\set ON_ERROR_STOP on

CREATE TABLE IF NOT EXISTS app.roles (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  description  text NOT NULL
);

-- Añade la UNIQUE si la tabla ya existía sin ella (creada a mano).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conrelid = 'app.roles'::regclass AND contype = 'u'
  ) THEN
    ALTER TABLE app.roles ADD CONSTRAINT roles_description_key UNIQUE (description);
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS app.user_roles (
  user_id  integer NOT NULL REFERENCES app.users (id) ON DELETE CASCADE,
  rol_id   integer NOT NULL REFERENCES app.roles (id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, rol_id)
);

-- Los valores se comparan tal cual (en minúsculas) en el backend:
-- UserRepository busca 'user' y la política "Administrador" exige 'admin'.
INSERT INTO app.roles (description) VALUES ('user'), ('admin')
ON CONFLICT (description) DO NOTHING;

-- Todo usuario existente sin rol de aplicación recibe 'user'.
INSERT INTO app.user_roles (user_id, rol_id)
SELECT u.id, r.id
FROM app.users u
CROSS JOIN app.roles r
WHERE r.description = 'user'
  AND NOT EXISTS (SELECT 1 FROM app.user_roles ur WHERE ur.user_id = u.id)
ON CONFLICT DO NOTHING;

-- Permisos del backend: roles es un catálogo (solo lectura).
GRANT SELECT ON app.roles TO app_backend;
REVOKE INSERT, UPDATE, DELETE ON app.roles FROM app_backend;
GRANT SELECT, INSERT, DELETE ON app.user_roles TO app_backend;
