-- =====================================================================
-- App Control - esquema de base de datos (PostgreSQL 16)
-- =====================================================================
-- Tablas, constraints, triggers, catálogos, rol de aplicación para el
-- backend .NET y datos de prueba. Idempotente: se puede volver a
-- ejecutar sin romper nada.
--
-- Ejecutar contra el contenedor (desde Db/):
--   docker exec -i app-control-db psql -U <POSTGRES_USER> -d appf_control --       -v app_password=<contraseña del rol app_backend> --       < init/001_schema.sql
--
-- Si no se pasa -v app_password, se usa un valor de ejemplo solo apto
-- para desarrollo local.
--
-- La parte de PostgREST (esquema api, roles anon/authenticated, RLS)
-- está aparte en 002_postgrest_optional.sql y no se usa con el backend.
-- =====================================================================

\set ON_ERROR_STOP on

\if :{?app_password}
\else
  \set app_password changeme_dev_only
\endif

-- =====================================================================
-- 1. Extensiones
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =====================================================================
-- 2. Esquemas
-- =====================================================================

CREATE SCHEMA IF NOT EXISTS app;

-- =====================================================================
-- 3. Tablas de dominio (esquema app)
-- =====================================================================

-- --- Equipos -----------------------------------------------------------

CREATE TABLE IF NOT EXISTS app.teams (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name        text NOT NULL,
  crest_url   text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- --- Usuarios y membresía por equipo -----------------------------------

CREATE TABLE IF NOT EXISTS app.users (
  id             integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email          text NOT NULL UNIQUE,
  password_hash  text NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app.team_members (
  user_id  integer NOT NULL REFERENCES app.users (id) ON DELETE CASCADE,
  team_id  integer NOT NULL REFERENCES app.teams (id) ON DELETE CASCADE,
  role     text NOT NULL DEFAULT 'coach'
             CHECK (role IN ('owner', 'coach', 'delegate')),
  PRIMARY KEY (user_id, team_id)
);

-- --- Catálogos -----------------------------------------------------------

CREATE TABLE IF NOT EXISTS app.positions (
  id             integer PRIMARY KEY,
  name           text NOT NULL,
  plays_on_field boolean NOT NULL DEFAULT true,
  changeable     boolean NOT NULL DEFAULT true
);

INSERT INTO app.positions (id, name, plays_on_field, changeable) VALUES
  (1, 'Portero',         true,  true),
  (2, 'Defensa',         true,  true),
  (3, 'Centrocampista',  true,  true),
  (4, 'Delantero',       true,  true),
  (5, 'Delegado',        false, false),
  (6, 'Entrenador',      false, false),
  (7, 'Suplente',        false, true)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS app.cards (
  id          integer PRIMARY KEY,
  description text NOT NULL
);

INSERT INTO app.cards (id, description) VALUES
  (1, 'Amarilla'),
  (2, 'Roja')
ON CONFLICT (id) DO NOTHING;

-- --- Jugadores -----------------------------------------------------------

CREATE TABLE IF NOT EXISTS app.players (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  team_id     integer NOT NULL REFERENCES app.teams (id) ON DELETE CASCADE,
  name        text NOT NULL,
  surname     text NOT NULL,
  position_id integer NOT NULL REFERENCES app.positions (id),
  dorsal      integer,
  photo_url   text,
  state       text NOT NULL DEFAULT 'active'
                CHECK (state IN ('active', 'inactive')),
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Un dorsal no se repite dentro del mismo equipo (ignorando NULL)
CREATE UNIQUE INDEX IF NOT EXISTS players_team_dorsal_key
  ON app.players (team_id, dorsal)
  WHERE dorsal IS NOT NULL;

-- --- Plantillas de partido -------------------------------------------------

CREATE TABLE IF NOT EXISTS app.match_templates (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  team_id       integer NOT NULL REFERENCES app.teams (id) ON DELETE CASCADE,
  name          text NOT NULL,
  address       text,
  duration_min  integer NOT NULL DEFAULT 60,
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- --- Partidos --------------------------------------------------------------

CREATE TABLE IF NOT EXISTS app.matches (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  team_id       integer NOT NULL REFERENCES app.teams (id) ON DELETE CASCADE,
  template_id   integer REFERENCES app.match_templates (id) ON DELETE SET NULL,
  match_date    timestamptz NOT NULL,
  address       text NOT NULL,
  duration_min  integer NOT NULL,
  state         text NOT NULL DEFAULT 'scheduled'
                  CHECK (state IN ('scheduled', 'in_progress', 'half_time', 'finished')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  -- Permite a match_events referenciar (id, team_id) y así garantizar
  -- que un evento no mezcle datos de equipos distintos.
  UNIQUE (id, team_id)
);

-- --- Convocatoria (no existía como entidad en el front) --------------------

CREATE TABLE IF NOT EXISTS app.match_squad (
  match_id    integer NOT NULL,
  team_id     integer NOT NULL,
  player_id   integer NOT NULL REFERENCES app.players (id) ON DELETE CASCADE,
  is_starter  boolean NOT NULL DEFAULT false,
  position_id integer REFERENCES app.positions (id),
  PRIMARY KEY (match_id, player_id),
  FOREIGN KEY (match_id, team_id) REFERENCES app.matches (id, team_id) ON DELETE CASCADE
);

-- --- Eventos de partido ------------------------------------------------

CREATE TABLE IF NOT EXISTS app.match_events (
  id                integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- Idempotencia para sincronización offline: el cliente genera este UUID
  -- al crear el evento; el id entero lo asigna el servidor al sincronizar.
  client_uuid       uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  match_id          integer NOT NULL,
  team_id           integer NOT NULL,
  type              text NOT NULL CHECK (type IN (
                      'start', 'half_time', 'resume', 'end',
                      'position_change', 'goal', 'opponent_goal',
                      'card', 'void'
                    )),
  event_time        timestamptz NOT NULL,
  player_id         integer REFERENCES app.players (id),
  from_position_id  integer REFERENCES app.positions (id),
  to_position_id    integer REFERENCES app.positions (id),
  card_id           integer REFERENCES app.cards (id),
  target_event_id   integer REFERENCES app.match_events (id),
  created_at        timestamptz NOT NULL DEFAULT now(),

  FOREIGN KEY (match_id, team_id) REFERENCES app.matches (id, team_id) ON DELETE CASCADE,

  -- Cada tipo de evento exige/prohíbe sus columnas propias
  CONSTRAINT match_events_fields_by_type CHECK (
    CASE type
      WHEN 'start'          THEN player_id IS NULL AND from_position_id IS NULL AND to_position_id IS NULL AND card_id IS NULL AND target_event_id IS NULL
      WHEN 'half_time'      THEN player_id IS NULL AND from_position_id IS NULL AND to_position_id IS NULL AND card_id IS NULL AND target_event_id IS NULL
      WHEN 'resume'         THEN player_id IS NULL AND from_position_id IS NULL AND to_position_id IS NULL AND card_id IS NULL AND target_event_id IS NULL
      WHEN 'end'            THEN player_id IS NULL AND from_position_id IS NULL AND to_position_id IS NULL AND card_id IS NULL AND target_event_id IS NULL
      WHEN 'position_change' THEN player_id IS NOT NULL AND from_position_id IS NOT NULL AND to_position_id IS NOT NULL AND card_id IS NULL AND target_event_id IS NULL
      WHEN 'goal'           THEN player_id IS NOT NULL AND from_position_id IS NULL AND to_position_id IS NULL AND card_id IS NULL AND target_event_id IS NULL
      WHEN 'opponent_goal'  THEN player_id IS NULL AND from_position_id IS NULL AND to_position_id IS NULL AND card_id IS NULL AND target_event_id IS NULL
      WHEN 'card'           THEN player_id IS NOT NULL AND from_position_id IS NULL AND to_position_id IS NULL AND card_id IS NOT NULL AND target_event_id IS NULL
      WHEN 'void'           THEN player_id IS NULL AND from_position_id IS NULL AND to_position_id IS NULL AND card_id IS NULL AND target_event_id IS NOT NULL
    END
  )
);

CREATE INDEX IF NOT EXISTS match_events_match_id_idx ON app.match_events (match_id);
CREATE INDEX IF NOT EXISTS match_events_target_event_id_idx ON app.match_events (target_event_id);

-- Solo se puede anular goal, opponent_goal, card o position_change,
-- y el evento anulado debe ser del mismo partido.
CREATE OR REPLACE FUNCTION app.check_void_target()
RETURNS trigger AS $$
DECLARE
  target_type text;
  target_match_id integer;
BEGIN
  IF NEW.type = 'void' THEN
    SELECT type, match_id INTO target_type, target_match_id
    FROM app.match_events WHERE id = NEW.target_event_id;

    IF target_type IS NULL THEN
      RAISE EXCEPTION 'target_event_id % no existe', NEW.target_event_id;
    END IF;

    IF target_type NOT IN ('goal', 'opponent_goal', 'card', 'position_change') THEN
      RAISE EXCEPTION 'Solo se puede anular goal, opponent_goal, card o position_change (tipo: %)', target_type;
    END IF;

    IF target_match_id <> NEW.match_id THEN
      RAISE EXCEPTION 'El evento anulado debe pertenecer al mismo partido';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS match_events_check_void_target ON app.match_events;
CREATE TRIGGER match_events_check_void_target
  BEFORE INSERT ON app.match_events
  FOR EACH ROW EXECUTE FUNCTION app.check_void_target();

-- Los eventos son de solo añadir: ni se editan ni se borran.
CREATE OR REPLACE FUNCTION app.forbid_event_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'app.match_events es de solo añadir: usa un evento void en lugar de % %', TG_OP, OLD.id;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS match_events_forbid_update ON app.match_events;
CREATE TRIGGER match_events_forbid_update
  BEFORE UPDATE OR DELETE ON app.match_events
  FOR EACH ROW EXECUTE FUNCTION app.forbid_event_mutation();

-- Vista de apoyo para calcular minutos jugados, goles, etc.:
-- eventos vigentes (no anulados por ningún evento void).
CREATE OR REPLACE VIEW app.match_events_active AS
SELECT e.*
FROM app.match_events e
WHERE NOT EXISTS (
  SELECT 1 FROM app.match_events v
  WHERE v.type = 'void' AND v.target_event_id = e.id
);

-- --- Entrenamientos y asistencia ---------------------------------------

CREATE TABLE IF NOT EXISTS app.trainings (
  id             integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  team_id        integer NOT NULL REFERENCES app.teams (id) ON DELETE CASCADE,
  training_date  date NOT NULL,
  location       text,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS app.training_attendance (
  training_id    integer NOT NULL REFERENCES app.trainings (id) ON DELETE CASCADE,
  player_id      integer NOT NULL REFERENCES app.players (id) ON DELETE CASCADE,
  attended       boolean NOT NULL DEFAULT false,
  justification  text,
  PRIMARY KEY (training_id, player_id)
);

-- =====================================================================
-- 4. Rol de aplicación para el backend .NET
-- =====================================================================
-- El backend se conecta con este rol, no con el superusuario.
-- Las variables de psql no se sustituyen dentro de bloques $$, por eso
-- se usa \gexec para crear el rol con la contraseña recibida.

SELECT 'CREATE ROLE app_backend LOGIN'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_backend')
\gexec

ALTER ROLE app_backend WITH LOGIN PASSWORD :'app_password';

GRANT CONNECT ON DATABASE appf_control TO app_backend;
GRANT USAGE ON SCHEMA app TO app_backend;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA app TO app_backend;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA app TO app_backend;

-- Catálogos: solo lectura
REVOKE INSERT, UPDATE, DELETE ON app.positions, app.cards FROM app_backend;

-- Tablas que se creen más adelante con este mismo usuario
ALTER DEFAULT PRIVILEGES IN SCHEMA app
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_backend;
ALTER DEFAULT PRIVILEGES IN SCHEMA app
  GRANT USAGE, SELECT ON SEQUENCES TO app_backend;

-- =====================================================================
-- 5. Datos de prueba (opcional, equivalentes a los del front)
-- =====================================================================

DO $$
DECLARE
  v_team_id integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM app.teams WHERE name = 'Equipo de prueba') THEN
    INSERT INTO app.teams (name) VALUES ('Equipo de prueba') RETURNING id INTO v_team_id;

    INSERT INTO app.players (team_id, name, surname, position_id, dorsal, state) VALUES
      (v_team_id, 'Lucas',  'Martín Ruiz',    1, 1,    'active'),
      (v_team_id, 'Hugo',   'García López',   1, 13,   'active'),
      (v_team_id, 'Mateo',  'Sánchez Gil',    2, 2,    'active'),
      (v_team_id, 'Daniel', 'Pérez Mora',     2, 4,    'active'),
      (v_team_id, 'Pablo',  'Romero Díaz',    2, 5,    'active'),
      (v_team_id, 'Álvaro', 'Torres Vega',    3, 8,    'active'),
      (v_team_id, 'Adrián', 'Navarro Cano',   3, 10,   'active'),
      (v_team_id, 'Diego',  'Molina Ortiz',   4, 9,    'active'),
      (v_team_id, 'Iván',   'Ramos Serrano',  4, 11,   'active'),
      (v_team_id, 'Javier', 'Ortega Blanco',  5, NULL, 'active'),
      (v_team_id, 'Carlos', 'Delgado Rubio',  6, NULL, 'active'),
      (v_team_id, 'Carlos', 'Delgado Rubio',  7, NULL, 'active'),
      (v_team_id, 'Carlos', 'Delgado Rubio',  7, NULL, 'active');
  END IF;
END
$$;
