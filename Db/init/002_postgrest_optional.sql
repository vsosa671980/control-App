-- =====================================================================
-- App Control - capa opcional para PostgREST (NO SE USA)
-- =====================================================================
-- Se descartó PostgREST en favor de un backend .NET. Se conserva como
-- referencia. Requiere haber ejecutado antes 001_schema.sql.
--
--   docker exec -i app-control-db psql -U <POSTGRES_USER> -d appf_control --       -v auth_password=<contraseña authenticator> --       -v jwt_secret=<secreto JWT, mínimo 32 caracteres> --       < init/002_postgrest_optional.sql
-- =====================================================================

\set ON_ERROR_STOP on

\if :{?auth_password}
\else
  \set auth_password changeme_dev_only
\endif
\if :{?jwt_secret}
\else
  \set jwt_secret dev-only-secret-change-me-32-chars-min
\endif

CREATE SCHEMA IF NOT EXISTS api;

-- =====================================================================
-- 4. Roles para PostgREST
-- =====================================================================

SELECT 'CREATE ROLE authenticator NOINHERIT'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticator')
\gexec

ALTER ROLE authenticator WITH PASSWORD :'auth_password';

DO $$
BEGIN

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
END
$$;

GRANT anon TO authenticator;
GRANT authenticated TO authenticator;

-- authenticator necesita LOGIN real para que PostgREST abra la conexión
ALTER ROLE authenticator LOGIN;

-- =====================================================================
-- 5. Esquema api (vistas expuestas por PostgREST)
-- =====================================================================

GRANT USAGE ON SCHEMA api TO anon, authenticated;
GRANT USAGE ON SCHEMA app TO anon, authenticated;

-- Vistas 1:1 sobre app.*, con security_invoker para que apliquen las
-- políticas RLS del rol que llama (anon / authenticated), no las del
-- dueño de la vista.

CREATE OR REPLACE VIEW api.teams WITH (security_invoker = true) AS SELECT * FROM app.teams;
CREATE OR REPLACE VIEW api.positions WITH (security_invoker = true) AS SELECT * FROM app.positions;
CREATE OR REPLACE VIEW api.cards WITH (security_invoker = true) AS SELECT * FROM app.cards;
CREATE OR REPLACE VIEW api.players WITH (security_invoker = true) AS SELECT * FROM app.players;
CREATE OR REPLACE VIEW api.match_templates WITH (security_invoker = true) AS SELECT * FROM app.match_templates;
CREATE OR REPLACE VIEW api.matches WITH (security_invoker = true) AS SELECT * FROM app.matches;
CREATE OR REPLACE VIEW api.match_squad WITH (security_invoker = true) AS SELECT * FROM app.match_squad;
CREATE OR REPLACE VIEW api.match_events WITH (security_invoker = true) AS SELECT * FROM app.match_events;
CREATE OR REPLACE VIEW api.match_events_active WITH (security_invoker = true) AS SELECT * FROM app.match_events_active;
CREATE OR REPLACE VIEW api.trainings WITH (security_invoker = true) AS SELECT * FROM app.trainings;
CREATE OR REPLACE VIEW api.training_attendance WITH (security_invoker = true) AS SELECT * FROM app.training_attendance;

-- Catálogos: solo lectura para todos
GRANT SELECT ON api.positions, api.cards TO anon, authenticated;
GRANT SELECT ON app.positions, app.cards TO anon, authenticated;

-- Resto de vistas: CRUD para authenticated, nada para anon por defecto
GRANT SELECT, INSERT, UPDATE, DELETE ON
  api.teams, api.players, api.match_templates, api.matches,
  api.match_squad, api.match_events, api.trainings, api.training_attendance
  TO authenticated;

GRANT SELECT ON api.match_events_active TO authenticated;

-- Las tablas base también necesitan permisos, porque RLS filtra sobre ellas
GRANT SELECT, INSERT, UPDATE, DELETE ON
  app.teams, app.players, app.match_templates, app.matches,
  app.match_squad, app.match_events, app.trainings, app.training_attendance
  TO authenticated;

GRANT SELECT ON app.match_events_active TO authenticated;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA app TO authenticated;

-- =====================================================================
-- 6. Row Level Security por equipo
-- =====================================================================
-- Las políticas comparan team_id con el claim "team_id" del JWT que
-- PostgREST expone en request.jwt.claims. Para tablas sin team_id propio
-- (match_squad, match_events, training_attendance) se compara a través
-- del match/training/player relacionado.

CREATE OR REPLACE FUNCTION app.current_team_id() RETURNS integer AS $$
  SELECT NULLIF(current_setting('request.jwt.claims', true)::json ->> 'team_id', '')::integer
$$ LANGUAGE sql STABLE;

ALTER TABLE app.teams ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS teams_team_isolation ON app.teams;
CREATE POLICY teams_team_isolation ON app.teams
  USING (id = app.current_team_id());

ALTER TABLE app.players ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS players_team_isolation ON app.players;
CREATE POLICY players_team_isolation ON app.players
  USING (team_id = app.current_team_id());

ALTER TABLE app.match_templates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS match_templates_team_isolation ON app.match_templates;
CREATE POLICY match_templates_team_isolation ON app.match_templates
  USING (team_id = app.current_team_id());

ALTER TABLE app.matches ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS matches_team_isolation ON app.matches;
CREATE POLICY matches_team_isolation ON app.matches
  USING (team_id = app.current_team_id());

ALTER TABLE app.match_squad ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS match_squad_team_isolation ON app.match_squad;
CREATE POLICY match_squad_team_isolation ON app.match_squad
  USING (team_id = app.current_team_id());

ALTER TABLE app.match_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS match_events_team_isolation ON app.match_events;
CREATE POLICY match_events_team_isolation ON app.match_events
  USING (team_id = app.current_team_id());

ALTER TABLE app.trainings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS trainings_team_isolation ON app.trainings;
CREATE POLICY trainings_team_isolation ON app.trainings
  USING (team_id = app.current_team_id());

ALTER TABLE app.training_attendance ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS training_attendance_team_isolation ON app.training_attendance;
CREATE POLICY training_attendance_team_isolation ON app.training_attendance
  USING (EXISTS (
    SELECT 1 FROM app.trainings t
    WHERE t.id = training_attendance.training_id
      AND t.team_id = app.current_team_id()
  ));

-- Catálogos: lectura abierta, sin RLS (positions, cards).

-- team_members: cada usuario solo ve sus propias membresías
ALTER TABLE app.team_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS team_members_self ON app.team_members;
CREATE POLICY team_members_self ON app.team_members
  USING (user_id = NULLIF(current_setting('request.jwt.claims', true)::json ->> 'user_id', '')::integer);

GRANT USAGE ON SCHEMA app TO authenticator;

-- =====================================================================
-- 7. Configuración de PostgREST (a establecer sobre la base de datos)
-- =====================================================================
-- PostgREST necesita estas GUC a nivel de base de datos. El JWT secret
-- se pasa como parámetro (-v jwt_secret=...) para no dejarlo en claro
-- en el repositorio; sustitúyelo en producción.

ALTER DATABASE appf_control SET pgrst.db_schemas = 'api';
ALTER DATABASE appf_control SET pgrst.db_anon_role = 'anon';
SELECT format('ALTER DATABASE appf_control SET "pgrst.jwt_secret" = %L', :'jwt_secret')
\gexec

-- NOTA: la generación del JWT (login) no está resuelta aquí. PostgREST
-- no emite tokens: o el backend (aún sin elegir) firma el JWT con este
-- mismo secreto tras validar email/password contra app.users, o se usa
-- una extensión como pgjwt para una función api.login(email, password)
-- que firme el token en SQL. Queda pendiente decidirlo con el backend.
