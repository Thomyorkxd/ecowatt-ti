CREATE TABLE IF NOT EXISTS salas(id SERIAL PRIMARY KEY, nombre TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS equipos(id SERIAL PRIMARY KEY, nombre TEXT UNIQUE NOT NULL,
  sala_id INT NOT NULL REFERENCES salas(id), creado TIMESTAMPTZ NOT NULL DEFAULT now());
-- Una fila = "el equipo estuvo encendido durante intervalo_s segundos consumiendo 'watts'"
CREATE TABLE IF NOT EXISTS lecturas(id BIGSERIAL PRIMARY KEY,
  equipo_id INT NOT NULL REFERENCES equipos(id) ON DELETE CASCADE,
  ts TIMESTAMPTZ NOT NULL DEFAULT now(), cpu REAL, watts REAL NOT NULL,
  fuente TEXT NOT NULL DEFAULT 'estimado', intervalo_s INT NOT NULL DEFAULT 60);
CREATE INDEX IF NOT EXISTS lecturas_eq_ts ON lecturas(equipo_id, ts);
-- kWh = Σ watts × segundos / 3.600.000
CREATE OR REPLACE VIEW consumo_diario AS
SELECT d.dia, d.sala, d.equipo, d.kwh, d.horas_encendido,
       EXTRACT(isodow FROM d.dia) >= 6 AS fin_de_semana
FROM (SELECT (l.ts AT TIME ZONE 'America/Santiago')::date AS dia, s.nombre AS sala, e.nombre AS equipo,
             SUM(l.watts*l.intervalo_s)/3600000.0 AS kwh, SUM(l.intervalo_s)/3600.0 AS horas_encendido
      FROM lecturas l JOIN equipos e ON e.id=l.equipo_id JOIN salas s ON s.id=e.sala_id
      GROUP BY 1,2,3) d;
CREATE TABLE IF NOT EXISTS usuarios(id SERIAL PRIMARY KEY, nombre TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL, pass_hash TEXT NOT NULL, creado TIMESTAMPTZ NOT NULL DEFAULT now());
