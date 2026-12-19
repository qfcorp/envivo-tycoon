<?php
declare(strict_types=1);

// Tarea del Productor del Año (cron de www-data cada 15 minutos, ver server/INTEGRAR_PRODUCTOR.md):
//  - cierra las ediciones que ya terminaron (resultados por servidor, premios por el buzón, decoraciones y títulos).
// Es idempotente: si una edición ya se cerró, no hace nada. La primera visita al juego hace lo mismo "perezosamente".
// Se puede correr a mano:   sudo -u www-data php /var/www/envivo/server/bin/productor.php

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require dirname(__DIR__) . '/src/arranque.php';

use EnVivo\{Db, ProductorAnio};

try {
    Db::pdo();
    $r = ProductorAnio::tareaProgramada();
    echo date('Y-m-d H:i') . ' productor OK: ' . ($r['activo'] ? $r['cerradas'] . ' ediciones cerradas' : 'apagado') . "\n";
} catch (\Throwable $e) {
    fwrite(STDERR, 'ERROR en productor: ' . $e->getMessage() . "\n");
    exit(1);
}
