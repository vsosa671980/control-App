-- Posición asignada a cada convocado para un partido concreto (NULL = la de su ficha).
ALTER TABLE app.match_squad
  ADD COLUMN IF NOT EXISTS position_id integer REFERENCES app.positions (id);
