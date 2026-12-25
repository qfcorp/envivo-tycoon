<?php
declare(strict_types=1);

namespace EnVivo;

/**
 * Pase de cambio de equipo (producto "pase_cambio", $4 con dinero real). Decisión de Dimitry (24 dic 2026): quien RECIBE un
 * equipo especial de otro jugador necesita el pase, y cada pase sirve para UN solo cambio.
 * - Una fila por compra (tabla pases_cambio). No vence: queda guardado hasta que se usa.
 * - Lo gasta Mercado al comprar o cambiar, dentro de la misma transacción: si el cambio falla, el pase no se pierde.
 * - El producto nace APAGADO (Catalogo: 'apagado'). Mientras esté apagado el mercado sigue como antes: comprar con créditos no
 *   pide pase y no hay cambios. Se enciende en el Centro de Control → Productos.
 */
final class PaseCambio
{
    public const PRODUCTO = 'pase_cambio';

    /** ¿Está a la venta? (encendido en el Centro de Control) Entonces el mercado lo exige. */
    public static function activo(): bool { return (bool) (Catalogo::producto(self::PRODUCTO)['activo'] ?? false); }

    /** Pases sin usar del jugador. */
    public static function libres(int $jugador): int
    {
        return (int) Db::valor("SELECT COUNT(*) FROM pases_cambio WHERE jugador_id = ? AND estado = 'libre'", [$jugador]);
    }

    /** Lo que ve el juego: precio y cuántos pases tiene. */
    public static function resumen(?int $jugador): array
    {
        return ['producto' => self::PRODUCTO, 'precio' => (float) Catalogo::producto(self::PRODUCTO)['precio'], 'tengo' => $jugador === null ? 0 : self::libres($jugador)];
    }

    /** Entrega (Compras::entregarCompra, dentro de su transacción): una fila por compra, nunca dos. */
    public static function entregar(int $jugador, int $compra): void
    {
        Db::q("INSERT OR IGNORE INTO pases_cambio (compra_id, jugador_id, estado, creado) VALUES (?, ?, 'libre', ?)", [$compra, $jugador, time()]);
    }

    /** Lanza 402 pase_requerido si no tiene ninguno. */
    public static function exigir(int $jugador): void
    {
        Fallo::si(self::libres($jugador) < 1, 'Para recibir un equipo de otro jugador necesitas un Pase de cambio.', 402, ['codigo' => 'pase_requerido']);
    }

    /** Gasta el pase más antiguo en esa publicación. Debe ir dentro de la transacción del cambio. */
    public static function usar(int $jugador, int $publicacion): void
    {
        self::exigir($jugador);
        $n = Db::q("UPDATE pases_cambio SET estado = 'usado', usado = ?, publicacion_id = ? WHERE estado = 'libre' AND compra_id =
                      (SELECT compra_id FROM pases_cambio WHERE jugador_id = ? AND estado = 'libre' ORDER BY creado, compra_id LIMIT 1)", [time(), $publicacion, $jugador])->rowCount();
        if ($n !== 1) throw new \RuntimeException('El pase de cambio cambió durante la operación.');
    }

    /** Reembolso o contracargo: se quita un pase sin usar; si ya usó todos queda un aviso. Devuelve 'quitado', 'usado' o ''. */
    public static function revertir(int $compra): string
    {
        $f = Db::fila('SELECT * FROM pases_cambio WHERE compra_id = ?', [$compra]);
        if (!$f || $f['estado'] === 'revertido') return '';
        Db::q("UPDATE pases_cambio SET estado = 'revertido' WHERE compra_id = ?", [$compra]);
        if ($f['estado'] !== 'usado') return 'quitado';
        // Ya usado, pero le queda otro pase sin usar: ese pasa a pagar aquel cambio (si no, tendría un cambio gratis)
        $n = Db::q("UPDATE pases_cambio SET estado = 'usado', usado = ?, publicacion_id = ? WHERE estado = 'libre' AND compra_id =
                      (SELECT compra_id FROM pases_cambio WHERE jugador_id = ? AND estado = 'libre' ORDER BY creado, compra_id LIMIT 1)", [$f['usado'], $f['publicacion_id'], $f['jugador_id']])->rowCount();
        if ($n === 1) return 'quitado';
        Db::aviso('pase_cambio_usado', 'Se devolvió el dinero de un Pase de cambio que el jugador ' . $f['jugador_id'] . ' YA usó en la publicación N° ' . $f['publicacion_id'] . ' del mercado. Revisar la cuenta.', $compra);
        return 'usado';
    }
}
