-- Pase de cambio (server/src/PaseCambio.php, server/MERCADO.md): cada compra de "pase_cambio" es una fila y sirve para recibir
-- UN equipo de otro jugador. Seguro de correr otra vez.
CREATE TABLE IF NOT EXISTS pases_cambio (
    compra_id INTEGER PRIMARY KEY,
    jugador_id INTEGER NOT NULL REFERENCES jugadores(id) ON DELETE CASCADE,
    estado TEXT NOT NULL DEFAULT 'libre' CHECK (estado IN ('libre', 'usado', 'revertido')),
    publicacion_id INTEGER,                                           -- en qué cambio o compra se usó
    creado INTEGER NOT NULL,
    usado INTEGER
);
CREATE INDEX IF NOT EXISTS pases_cambio_jugador ON pases_cambio (jugador_id, estado);

-- Publicaciones de cambio: "busca" = tipos de equipo que acepta el dueño (",grua,dron4k,"); NULL = venta por créditos.
-- En un cambio "precio" es solo el valor de referencia del equipo: nadie lo paga.
ALTER TABLE mercado_publicaciones ADD COLUMN busca TEXT;
ALTER TABLE mercado_publicaciones ADD COLUMN cambio_inventario_id INTEGER;
