<?php
declare(strict_types=1);

namespace EnVivo;

/**
 * Rutas del Productor del Año (ProductorAnio.php; api.php las llama con UNA línea; contrato en server/INTEGRAR_PRODUCTOR.md):
 *   GET  /api/productor          edición en curso o próxima, cuenta regresiva, cómo se ganan puntos, premios y, con sesión, tus puntos,
 *                                tu puesto, la tabla de tu servidor y el resultado de la última edición. Cache-Control: private, max-age=10.
 *   POST /api/productor/visto    {edicion}   ya viste el resultado de esa edición
 * Los puntos se calculan solos con lo que el servidor valida: no hay ningún POST para sumarlos. Los POST piden sesión y X-Envivo: 1.
 */
final class ProductorApi
{
    public const RUTAS = ['/productor', '/productor/visto'];

    public static function esRuta(string $ruta): bool { return in_array($ruta, self::RUTAS, true); }

    public static function responder(string $ruta, string $metodo, ?int $jugador): never
    {
        if ($ruta === '/productor') {
            if ($metodo !== 'GET') Http::error(405, 'Usa GET.');
            $d = ProductorAnio::estado($jugador ?: null);
            http_response_code(200);
            header('Content-Type: application/json; charset=utf-8');
            header('Cache-Control: private, max-age=10');
            header('Vary: Cookie');
            header('X-Content-Type-Options: nosniff');
            echo json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            exit;
        }
        if ($metodo !== 'POST') Http::error(405, 'Usa POST.');
        if (($_SERVER['HTTP_X_ENVIVO'] ?? '') !== '1') Http::error(403, 'Petición no permitida.', [], 'cabecera_requerida');
        if (!$jugador) Http::error(401, 'Crea tu cuenta gratis (o entra) para participar en el Productor del Año.', [], 'sesion_requerida');
        $in = Http::entrada(4 * 1024);
        Http::json(200, ProductorAnio::visto($jugador, is_string($in['edicion'] ?? null) ? mb_substr($in['edicion'], 0, 12) : ''));
    }
}
