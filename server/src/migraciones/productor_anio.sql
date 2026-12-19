-- Productor del Año (server/src/ProductorAnio.php, contrato en server/INTEGRAR_PRODUCTOR.md).
-- Seguro de correr otra vez. Los puntos NO se guardan mientras la edición está en curso: se calculan de lo que el servidor ya
-- registró (libro de XP del Pase, duelos, Gran Producción). Al cerrar la edición se guarda el resultado de cada servidor.
-- Edición = su primer día 'AAAA-MM-DD' (hora de Ecuador). Fechas en segundos Unix.

-- Una fila por edición cerrada: la fila ES el candado (INSERT OR IGNORE): una edición nunca se cierra dos veces.
CREATE TABLE IF NOT EXISTS pda_ediciones (
    id TEXT PRIMARY KEY,
    numero INTEGER NOT NULL,
    desde INTEGER NOT NULL,
    hasta INTEGER NOT NULL,
    cerrada INTEGER NOT NULL,
    participantes INTEGER NOT NULL DEFAULT 0,
    premiados INTEGER NOT NULL DEFAULT 0,       -- los del podio (1 a 3)
    quien TEXT NOT NULL DEFAULT 'cron'
);

-- Resultado de cada participante (al menos MIN_PARTICIPAR puntos) en su servidor. premio: oro | plata | bronce | participacion.
CREATE TABLE IF NOT EXISTS pda_resultados (
    edicion TEXT NOT NULL REFERENCES pda_ediciones(id) ON DELETE CASCADE,
    jugador_id INTEGER NOT NULL REFERENCES jugadores(id) ON DELETE CASCADE,
    servidor_id INTEGER NOT NULL,
    puntos INTEGER NOT NULL,
    puesto INTEGER NOT NULL,
    premio TEXT NOT NULL CHECK (premio IN ('oro', 'plata', 'bronce', 'participacion')),
    buzon_id INTEGER,
    visto INTEGER NOT NULL DEFAULT 0,
    creado INTEGER NOT NULL,
    PRIMARY KEY (edicion, jugador_id)
);
CREATE INDEX IF NOT EXISTS pda_resultados_servidor ON pda_resultados (edicion, servidor_id, puesto);
CREATE INDEX IF NOT EXISTS pda_resultados_jugador ON pda_resultados (jugador_id, edicion);
