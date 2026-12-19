<?php
declare(strict_types=1);

namespace EnVivo;

/**
 * Productor del Año: competencia entre las productoras de un mismo servidor, cada 4 semanas y durante 7 días
 * (docs/DISCORD.md: "Cada 4 semanas: Productor del Año (7 días)"). Contrato: server/INTEGRAR_PRODUCTOR.md.
 * Tablas: migraciones/productor_anio.sql. Rutas: ProductorApi.php. Panel: public/control/lib/productor.php.
 * Tarea programada: bin/productor.php (cierra las ediciones que ya terminaron).
 *
 *  - Calendario: ediciones numeradas desde EPOCA (un lunes, ajuste pda_epoca). La edición k empieza EPOCA + 28 k días a las 00:00
 *    (hora de Ecuador) y dura 7 días (lunes a domingo 23:59:59). Los otros 21 días no hay edición: la tarjeta cuenta los días
 *    que faltan y muestra a los ganadores de la última.
 *  - Puntos: SOLO de lo que el servidor ya validó o registró. Nada de lo que dice la partida local (fama_publica, estrellas
 *    del guardado...) cuenta:
 *      · intentos en línea validados (libro de XP del Pase, pase_xp, que escriben Liga, Mega Festival, Copa, Duelos, Desafío
 *        del Día, obras de la asociación y donaciones a la investigación): PUNTOS[fuente] por intento, hasta 'max' al día;
 *      · duelos ganados como retador (tabla duelos, cerrado, sin sospecha): 4 puntos, hasta 5 al día;
 *      · aportes a la Gran Producción de la asociación (gp_aportes): 3 puntos, hasta 3 al día;
 *      · un bono por día jugado (DIA_ACTIVO) para premiar la constancia.
 *    Cada día se suma como máximo TOPE_DIA puntos (nadie gana solo por jugar 20 horas). El día es el de Ecuador.
 *    Las misiones del día y registrar el equipo de la copa NO cuentan (son demasiado fáciles).
 *  - Ranking por servidor: más puntos primero; en empate, quien llegó antes a esos puntos (su última acción es más vieja);
 *    y si todavía empatan, la cuenta más antigua. Así el puesto siempre es único y el premio nunca se reparte dos veces.
 *  - Cierre (una sola vez por edición, idempotente por la fila de pda_ediciones): guarda el resultado de cada servidor
 *    (pda_resultados), manda los premios por el buzón (con textos en los 10 idiomas), pone la decoración de sede del podio
 *    (evs_cosmeticos) y deja el título vigente hasta que se cierre la siguiente edición.
 *      · Podio (puestos 1 a 3 con al menos MIN_PODIO puntos): créditos + dinero del juego + trofeo de sede + título.
 *        Los créditos siguen la escala de los premios gratis que ya existen (el objetivo común de los eventos del servidor da 20).
 *      · Participación (al menos MIN_PARTICIPAR puntos): dinero del juego y baterías.
 *  - Encendido/apagado y cierre a mano desde el Centro de Control (pestaña "Productor"). Apagado: no hay tarjeta ni cierre.
 *  - Pruebas: fijarReloj($t) (también lo pone ENVIVO_PRUEBA_AHORA con server/tests/reloj_prueba.php).
 */
final class ProductorAnio
{
    public const ZONA = 'America/Guayaquil';
    public const EPOCA = '2027-01-04';         // lunes en que empieza la edición 1 (ajuste pda_epoca, AAAA-MM-DD, debe ser lunes)
    public const CICLO_DIAS = 28;
    public const DURACION_DIAS = 7;
    public const TOPE_DIA = 100;               // puntos máximos que suma un jugador por día
    public const DIA_ACTIVO = 5;               // bono por cada día con al menos una acción que puntúa
    public const MIN_PARTICIPAR = 15;          // puntos para entrar a los resultados y recibir el premio de participación
    public const MIN_PODIO = 40;               // puntos para ganar un puesto del podio
    public const TOP = 10;                     // filas de la tabla que se muestran
    public const DIAS_TITULO_AVISO = 7;        // la tarjeta muestra a los ganadores hasta que empieza otra edición

    /** Puntos por acción y máximo de acciones que cuentan por día. 'pase' = fuente del libro de XP del Pase. */
    public const PUNTOS = [
        'desafio'    => ['pts' => 12, 'max' => 1, 'pase' => true],
        'liga'       => ['pts' => 6, 'max' => 6, 'pase' => true],
        'festival'   => ['pts' => 5, 'max' => 6, 'pase' => true],
        'copa'       => ['pts' => 6, 'max' => 4, 'pase' => true],
        'duelo'      => ['pts' => 6, 'max' => 6, 'pase' => true],
        'duelo_gana' => ['pts' => 4, 'max' => 5, 'pase' => false],
        'obra_ayuda' => ['pts' => 3, 'max' => 4, 'pase' => true],
        'asoc_donar' => ['pts' => 3, 'max' => 2, 'pase' => true],
        'gran_prod'  => ['pts' => 3, 'max' => 3, 'pase' => false],
    ];

    /** Premios (mismos tipos que el buzón: creditos, dinero, consumible). deco = decoración de sede (evs_cosmeticos). */
    public const PREMIOS = [
        1 => ['clave' => 'oro', 'deco' => 'pda_oro', 'adjuntos' => [['tipo' => 'creditos', 'item' => '-', 'cantidad' => 20], ['tipo' => 'dinero', 'item' => '-', 'cantidad' => 15000]]],
        2 => ['clave' => 'plata', 'deco' => 'pda_plata', 'adjuntos' => [['tipo' => 'creditos', 'item' => '-', 'cantidad' => 15], ['tipo' => 'dinero', 'item' => '-', 'cantidad' => 10000]]],
        3 => ['clave' => 'bronce', 'deco' => 'pda_bronce', 'adjuntos' => [['tipo' => 'creditos', 'item' => '-', 'cantidad' => 10], ['tipo' => 'dinero', 'item' => '-', 'cantidad' => 7500]]],
    ];
    public const PARTICIPACION = [['tipo' => 'dinero', 'item' => '-', 'cantidad' => 2500], ['tipo' => 'consumible', 'item' => 'battery', 'cantidad' => 2]];
    public const DECORACIONES = ['pda_oro' => 'Trofeo dorado del Productor del Año', 'pda_plata' => 'Trofeo plateado del Productor del Año', 'pda_bronce' => 'Trofeo de bronce del Productor del Año'];
    public const TITULOS = [1 => 'Productor del Año', 2 => 'Segundo productor del Año', 3 => 'Tercer productor del Año'];
    private const FUENTES_PASE = ['desafio', 'liga', 'festival', 'copa', 'duelo', 'obra_ayuda', 'asoc_donar'];
    private const VENTANA_CIERRE_DIAS = 35;      // el cierre por tarea o por la primera visita solo mira ediciones de las últimas 5 semanas

    private static ?int $reloj = null;
    private static bool $listo = false;
    private static ?array $podio = null;         // memoria de títulos vigentes (una consulta por pedido)

    public static function fijarReloj(?int $t): void { self::$reloj = $t; self::$podio = null; }
    public static function ahora(): int { return self::$reloj ?? time(); }

    public static function preparar(): void
    {
        if (self::$listo) return;
        Db::pdo();
        $n = (int) Db::valor("SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name IN ('pda_ediciones', 'pda_resultados')");
        if ($n < 2) Migraciones::aplicar('productor_anio.sql');
        self::$listo = true;
    }

    // ------------------------------------------------------------------------------------------ fechas (hora de Ecuador)
    private static function zona(): \DateTimeZone { return new \DateTimeZone(self::ZONA); }
    public static function dia(?int $t = null): string { return (new \DateTimeImmutable('@' . ($t ?? self::ahora())))->setTimezone(self::zona())->format('Y-m-d'); }
    private static function inicioDia(string $dia): int { return (new \DateTimeImmutable($dia . ' 00:00:00', self::zona()))->getTimestamp(); }
    private static function sumarDias(int $t, int $n): int { return (new \DateTimeImmutable('@' . $t))->setTimezone(self::zona())->modify(($n >= 0 ? '+' : '') . $n . ' days')->getTimestamp(); }

    /** Primer día (lunes) de la edición 1 en segundos Unix. El ajuste pda_epoca manda si es una fecha válida de lunes. */
    public static function epoca(): int
    {
        foreach ([trim(Ajustes::get('pda_epoca', '')), self::EPOCA] as $f) {
            if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $f) && (new \DateTimeImmutable($f . ' 00:00:00', self::zona()))->format('N') === '1') return self::inicioDia($f);
        }
        return self::inicioDia(self::EPOCA);
    }

    /** La edición de índice $k (0 = la primera): {id, numero, desde, hasta}. */
    public static function edicion(int $k): array
    {
        $desde = self::sumarDias(self::epoca(), $k * self::CICLO_DIAS);
        $hasta = self::sumarDias($desde, self::DURACION_DIAS) - 1;
        return ['id' => self::dia($desde), 'numero' => $k + 1, 'desde' => $desde, 'hasta' => $hasta];
    }

    /** Índice de la edición cuyo ciclo contiene $t (-1 si todavía no empieza la primera). */
    private static function indice(int $t): int
    {
        $e = self::epoca();
        if ($t < $e) return -1;
        $k = intdiv($t - $e, self::CICLO_DIAS * 86400);
        // Ecuador no cambia de hora, pero por si acaso se ajusta con las fechas reales
        while ($k > 0 && self::edicion($k)['desde'] > $t) $k--;
        while (self::edicion($k + 1)['desde'] <= $t) $k++;
        return $k;
    }

    /** {actual: edición en curso o null, ultima: la última que terminó o null, proxima: la que sigue (siempre)}. */
    public static function ventanas(?int $t = null): array
    {
        $t ??= self::ahora();
        $k = self::indice($t);
        if ($k < 0) return ['actual' => null, 'ultima' => null, 'proxima' => self::edicion(0)];
        $e = self::edicion($k);
        if ($t <= $e['hasta']) return ['actual' => $e, 'ultima' => $k > 0 ? self::edicion($k - 1) : null, 'proxima' => self::edicion($k + 1)];
        return ['actual' => null, 'ultima' => $e, 'proxima' => self::edicion($k + 1)];
    }

    // ------------------------------------------------------------------------------------------ configuración
    /** {activo, desde}: desde = cuándo se encendió por última vez (no se cierran las ediciones que terminaron antes). */
    public static function config(): array
    {
        $c = json_decode(Ajustes::get('pda_config', ''), true);
        $c = is_array($c) ? $c : [];
        return ['activo' => !isset($c['activo']) || (bool) $c['activo'], 'desde' => isset($c['desde']) && is_int($c['desde']) ? $c['desde'] : 0];
    }

    public static function activo(): bool { return self::config()['activo']; }

    /** Cambios desde el Centro de Control: {activo?: bool, epoca?: 'AAAA-MM-DD' (lunes)}. Deja la línea de auditoría "productor_anio". */
    public static function guardar(array $d, string $quien): array
    {
        self::preparar();
        $c = self::config();
        $valores = [];
        if (array_key_exists('activo', $d)) {
            $nuevo = (bool) $d['activo'];
            if ($nuevo && !$c['activo']) $c['desde'] = self::ahora();
            $c['activo'] = $nuevo;
            $valores['pda_config'] = json_encode($c);
        }
        if (array_key_exists('epoca', $d)) {
            $f = trim((string) $d['epoca']);
            if ($f === '') $valores['pda_epoca'] = '';
            else {
                Fallo::si(!preg_match('/^\d{4}-\d{2}-\d{2}$/', $f) || (new \DateTimeImmutable($f . ' 00:00:00', self::zona()))->format('N') !== '1', 'La primera edición debe empezar un lunes (AAAA-MM-DD).', 400, ['codigo' => 'fecha_invalida']);
                $valores['pda_epoca'] = $f;
            }
        }
        if ($valores) Ajustes::guardar($valores, $quien, 'productor_anio');
        return self::config();
    }

    // ------------------------------------------------------------------------------------------ puntos
    private static function tabla(string $n): bool { return (bool) Db::valor("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", [$n]); }
    private static function desfase(): int { return (int) self::zona()->getOffset(new \DateTimeImmutable('@' . self::ahora())); }

    /**
     * Acciones validadas entre $desde y $hasta, ya contadas por jugador, día y fuente:
     * [jugador => [dia => [fuente => n], ...]] y el momento de la última acción de cada uno.
     * $sid / $j filtran por servidor o por jugador.
     */
    private static function acciones(int $desde, int $hasta, ?int $sid, ?int $j): array
    {
        $off = self::desfase();
        $dia = fn(string $col) => "strftime('%Y-%m-%d', $col + $off, 'unixepoch')";
        $filtro = ($sid !== null ? ' AND j.servidor_id = ?' : '') . ($j !== null ? ' AND j.id = ?' : '');
        $extra = array_values(array_filter([$sid, $j], fn($v) => $v !== null));
        $filas = [];
        if (self::tabla('pase_xp')) {
            $q = implode(', ', array_fill(0, count(self::FUENTES_PASE), '?'));
            foreach (Db::todas('SELECT j.id AS j, ' . $dia('p.creado') . ' AS dd, p.fuente AS f, COUNT(*) AS n, MAX(p.creado) AS u FROM pase_xp p JOIN jugadores j ON j.id = p.jugador_id
                                WHERE p.creado BETWEEN ? AND ? AND p.fuente IN (' . $q . ')' . $filtro . ' GROUP BY j.id, dd, p.fuente', array_merge([$desde, $hasta], self::FUENTES_PASE, $extra)) as $f) $filas[] = $f;
        }
        if (self::tabla('duelos')) {
            foreach (Db::todas("SELECT j.id AS j, " . $dia('d.cerrado') . " AS dd, 'duelo_gana' AS f, COUNT(*) AS n, MAX(d.cerrado) AS u FROM duelos d JOIN jugadores j ON j.id = d.retador_id
                                WHERE d.estado = 'cerrado' AND d.ganador = 'retador' AND d.sospechoso = 0 AND d.motivo IS NULL AND d.cerrado BETWEEN ? AND ?" . $filtro . ' GROUP BY j.id, dd', array_merge([$desde, $hasta], $extra)) as $f) $filas[] = $f;
        }
        if (self::tabla('gp_aportes')) {
            foreach (Db::todas("SELECT j.id AS j, " . $dia('a.creado') . " AS dd, 'gran_prod' AS f, COUNT(*) AS n, MAX(a.creado) AS u FROM gp_aportes a JOIN jugadores j ON j.id = a.jugador_id
                                WHERE a.creado BETWEEN ? AND ?" . $filtro . ' GROUP BY j.id, dd', array_merge([$desde, $hasta], $extra)) as $f) $filas[] = $f;
        }
        $o = [];
        foreach ($filas as $f) {
            $id = (int) $f['j'];
            $o[$id]['dias'][(string) $f['dd']][(string) $f['f']] = ($o[$id]['dias'][(string) $f['dd']][(string) $f['f']] ?? 0) + (int) $f['n'];
            $o[$id]['ultimo'] = max($o[$id]['ultimo'] ?? 0, (int) $f['u']);
        }
        return $o;
    }

    /** Puntos de un día a partir de sus acciones [fuente => n]: con el tope por fuente, el bono del día y el tope diario. */
    public static function puntosDia(array $acc): int
    {
        $s = 0; $hubo = false;
        foreach ($acc as $f => $n) {
            $d = self::PUNTOS[$f] ?? null;
            if (!$d || $n <= 0) continue;
            $s += min((int) $n, $d['max']) * $d['pts'];
            $hubo = true;
        }
        return $hubo ? min(self::TOPE_DIA, $s + self::DIA_ACTIVO) : 0;
    }

    /** Resumen de puntos de las acciones de un jugador: {puntos, dias: [dia => puntos], ultimo}. */
    private static function resumen(array $r): array
    {
        $dias = [];
        foreach ($r['dias'] ?? [] as $d => $acc) { $p = self::puntosDia($acc); if ($p > 0) $dias[$d] = $p; }
        return ['puntos' => array_sum($dias), 'dias' => $dias, 'ultimo' => (int) ($r['ultimo'] ?? 0)];
    }

    /**
     * Tabla de una edición: lista ordenada [{jugador_id, servidor_id, puntos, ultimo, creado}] (solo con puntos > 0).
     * $sid = un servidor; null = todos (para el cierre). Desempate: quien llegó antes (última acción más vieja), luego la cuenta más antigua.
     */
    public static function tablaEdicion(array $ed, ?int $sid): array
    {
        $acc = self::acciones($ed['desde'], $ed['hasta'], $sid, null);
        if (!$acc) return [];
        $q = implode(',', array_map('intval', array_keys($acc)));
        $info = array_column(Db::todas("SELECT id, servidor_id, creado FROM jugadores WHERE id IN ($q)"), null, 'id');
        $o = [];
        foreach ($acc as $id => $r) {
            $s = self::resumen($r);
            if ($s['puntos'] <= 0 || !isset($info[$id])) continue;
            $o[] = ['jugador_id' => $id, 'servidor_id' => (int) $info[$id]['servidor_id'], 'puntos' => $s['puntos'], 'ultimo' => $s['ultimo'], 'creado' => (int) $info[$id]['creado'], 'dias' => $s['dias']];
        }
        usort($o, fn($a, $b) => [$b['puntos'], $a['ultimo'], $a['creado'], $a['jugador_id']] <=> [$a['puntos'], $b['ultimo'], $b['creado'], $b['jugador_id']]);
        return $o;
    }

    // ------------------------------------------------------------------------------------------ estado (GET /api/productor)
    private static function servidorDe(int $j): int { return (int) Db::valor('SELECT servidor_id FROM jugadores WHERE id = ?', [$j]); }
    private static function nombreDe(int $j): string
    {
        $f = Db::fila('SELECT alias, nombre FROM jugadores WHERE id = ?', [$j]);
        return Social::nombrePublico($f['alias'] ?? null, $f['nombre'] ?? null);
    }

    private static function edicionJson(array $e, int $t): array
    {
        return ['id' => $e['id'], 'numero' => $e['numero'], 'desde' => Db::iso($e['desde']), 'hasta' => Db::iso($e['hasta']),
                'quedan_seg' => max(0, $e['hasta'] + 1 - $t), 'empieza_en_seg' => max(0, $e['desde'] - $t), 'dias' => self::DURACION_DIAS];
    }

    /** Premios tal como los ve el juego (los textos los pone el juego en cada idioma). */
    public static function premiosJson(): array
    {
        $o = [];
        foreach (self::PREMIOS as $p => $d) {
            $x = ['puesto' => $p, 'deco' => $d['deco']];
            foreach ($d['adjuntos'] as $a) $x[$a['tipo']] = $a['cantidad'];
            $o[] = $x;
        }
        $part = [];
        foreach (self::PARTICIPACION as $a) $part[$a['tipo'] === 'consumible' ? 'baterias' : $a['tipo']] = $a['cantidad'];
        return ['podio' => $o, 'participacion' => $part];
    }

    public static function estado(?int $j = null): array
    {
        self::preparar();
        $t = self::ahora();
        $c = self::config();
        $v = self::ventanas($t);
        $o = ['ok' => true, 'activo' => $c['activo'], 'ahora' => Db::iso($t), 'zona' => self::ZONA, 'hoy' => self::dia($t), 'ciclo_dias' => self::CICLO_DIAS, 'duracion_dias' => self::DURACION_DIAS,
              'tope_dia' => self::TOPE_DIA, 'dia_activo' => self::DIA_ACTIVO, 'min_participar' => self::MIN_PARTICIPAR, 'min_podio' => self::MIN_PODIO,
              'como' => array_map(fn($k, $d) => ['fuente' => $k, 'pts' => $d['pts'], 'max' => $d['max']], array_keys(self::PUNTOS), array_values(self::PUNTOS)),
              'premios' => self::premiosJson(), 'edicion' => null, 'proxima' => self::edicionJson($v['proxima'], $t), 'proxima_en_dias' => max(0, (int) ceil(($v['proxima']['desde'] - $t) / 86400)),
              'fase' => 'pronto', 'servidor' => null, 'mis' => null, 'top' => [], 'ultima' => null, 'titulo' => null, 'cosmeticos' => []];
        if (!$c['activo']) return ['fase' => 'apagado'] + $o;
        if ($v['actual']) { $o['edicion'] = self::edicionJson($v['actual'], $t); $o['fase'] = 'activa'; }
        if (!$j) return $o;
        $sid = self::servidorDe($j);
        if ($sid > 0) { $s = Db::fila('SELECT id, nombre FROM servidores WHERE id = ?', [$sid]); if ($s) $o['servidor'] = ['id' => (int) $s['id'], 'nombre' => (string) $s['nombre']]; }
        self::cerrarPendientes();
        if ($v['actual'] && $sid > 0) {
            $tabla = self::tablaEdicion($v['actual'], $sid);
            $o['participantes'] = count($tabla);
            foreach (array_slice($tabla, 0, self::TOP) as $i => $f) $o['top'][] = ['puesto' => $i + 1, 'nombre' => self::nombreDe($f['jugador_id']), 'puntos' => $f['puntos'], 'tu' => $f['jugador_id'] === $j];
            $yo = null; $puesto = null;
            foreach ($tabla as $i => $f) if ($f['jugador_id'] === $j) { $yo = $f; $puesto = $i + 1; break; }
            $dias = [];
            for ($i = 0; $i < self::DURACION_DIAS; $i++) { $d = self::dia(self::sumarDias($v['actual']['desde'], $i) + 3600); $dias[] = ['dia' => $d, 'puntos' => (int) ($yo['dias'][$d] ?? 0), 'futuro' => $d > self::dia($t)]; }
            $tercero = $tabla[2]['puntos'] ?? null;
            $o['mis'] = ['puntos' => (int) ($yo['puntos'] ?? 0), 'puesto' => $puesto, 'hoy' => (int) ($yo['dias'][self::dia($t)] ?? 0), 'dias' => $dias,
                         'participa' => ($yo['puntos'] ?? 0) >= self::MIN_PARTICIPAR, 'en_podio' => $puesto !== null && $puesto <= 3 && $yo['puntos'] >= self::MIN_PODIO,
                         'para_podio' => $puesto === null || $puesto > 3 ? max(1, ($tercero === null ? self::MIN_PODIO : max($tercero + 1, self::MIN_PODIO)) - (int) ($yo['puntos'] ?? 0)) : 0];
        }
        if ($v['ultima']) $o['ultima'] = self::ultimaJson($v['ultima'], $j, $sid);
        $o['titulo'] = self::tituloDe($j);
        $o['cosmeticos'] = array_map('strval', array_column(Db::todas("SELECT clave FROM evs_cosmeticos WHERE jugador_id = ? AND clave LIKE 'pda\\_%' ESCAPE '\\' ORDER BY creado", [$j]), 'clave'));
        return $o;
    }

    /** Resultado de una edición ya cerrada para el jugador: su puesto y el podio de su servidor. null si todavía no se cierra. */
    private static function ultimaJson(array $e, int $j, int $sid): ?array
    {
        if (!Db::valor('SELECT 1 FROM pda_ediciones WHERE id = ?', [$e['id']])) return null;
        $podio = array_map(fn($f) => ['puesto' => (int) $f['puesto'], 'nombre' => Social::nombrePublico($f['alias'], $f['nombre']), 'puntos' => (int) $f['puntos'], 'tu' => (int) $f['jugador_id'] === $j],
            Db::todas("SELECT r.jugador_id, r.puesto, r.puntos, ju.alias, ju.nombre FROM pda_resultados r JOIN jugadores ju ON ju.id = r.jugador_id
                       WHERE r.edicion = ? AND r.servidor_id = ? AND r.puesto <= 3 AND r.premio IN ('oro', 'plata', 'bronce') ORDER BY r.puesto", [$e['id'], $sid]));
        $m = Db::fila('SELECT puesto, puntos, premio, visto FROM pda_resultados WHERE edicion = ? AND jugador_id = ?', [$e['id'], $j]);
        return ['id' => $e['id'], 'numero' => $e['numero'], 'podio' => $podio,
                'mio' => $m ? ['puesto' => (int) $m['puesto'], 'puntos' => (int) $m['puntos'], 'premio' => (string) $m['premio'], 'visto' => (bool) $m['visto']] : null];
    }

    // ------------------------------------------------------------------------------------------ títulos
    /** Podio de la última edición cerrada: [jugador_id => ['puesto', 'numero', 'edicion']] (un pedido, una consulta). */
    private static function podioVigente(): array
    {
        if (self::$podio !== null) return self::$podio;
        self::$podio = [];
        try {
            self::preparar();
            $ult = Db::fila('SELECT id, numero FROM pda_ediciones ORDER BY desde DESC LIMIT 1');
            if ($ult) foreach (Db::todas("SELECT jugador_id, puesto FROM pda_resultados WHERE edicion = ? AND premio IN ('oro', 'plata', 'bronce')", [$ult['id']]) as $f)
                self::$podio[(int) $f['jugador_id']] = ['puesto' => (int) $f['puesto'], 'numero' => (int) $ult['numero'], 'edicion' => (string) $ult['id']];
        } catch (\Throwable) {}
        return self::$podio;
    }

    /** Título vigente de un jugador ({puesto, numero, edicion}) o null: el podio de la última edición cerrada. */
    public static function tituloDe(int $j): ?array { return self::podioVigente()[$j] ?? null; }

    /** Para el chat y las visitas: los puestos del podio vigente (1 a 3) o null. */
    public static function puestoVigente(int $j): ?int { return self::podioVigente()[$j]['puesto'] ?? null; }

    /** Distintivos para la vitrina de visitas: el título vigente. */
    public static function distintivos(int $j): array
    {
        $t = self::tituloDe($j);
        return $t ? [['clave' => 'productor_anio', 'nombre' => self::TITULOS[$t['puesto']], 'puesto' => $t['puesto'], 'numero' => $t['numero']]] : [];
    }

    /** Trofeos de la vitrina: todos los podios que ganó (los más nuevos primero). */
    public static function trofeos(int $j): array
    {
        try {
            self::preparar();
            return array_map(fn($f) => ['tipo' => 'productor', 'puesto' => (int) $f['puesto'], 'numero' => (int) $f['numero']],
                Db::todas("SELECT r.puesto, e.numero FROM pda_resultados r JOIN pda_ediciones e ON e.id = r.edicion WHERE r.jugador_id = ? AND r.premio IN ('oro', 'plata', 'bronce') ORDER BY e.desde DESC LIMIT 6", [$j]));
        } catch (\Throwable) { return []; }
    }

    // ------------------------------------------------------------------------------------------ acciones del jugador
    private static function limite(int $j): void
    {
        if (Limite::contar('pda:j:' . $j, 60) || Limite::contar('pda:ip:' . Http::ip(), 600))
            throw new Fallo('Demasiados intentos seguidos. Espera unos minutos e intenta de nuevo.', 429, ['codigo' => 'limite_intentos']);
    }

    /** POST /api/productor/visto {edicion}: el jugador ya vio el resultado de esa edición (la tarjeta deja de avisarlo). */
    public static function visto(int $j, string $id): array
    {
        self::preparar();
        self::limite($j);
        Cuentas::exigirActiva($j);
        Fallo::si(!preg_match('/^\d{4}-\d{2}-\d{2}$/', $id), 'Esa edición no existe.', 404, ['codigo' => 'productor_edicion']);
        $n = Db::q('UPDATE pda_resultados SET visto = 1 WHERE edicion = ? AND jugador_id = ?', [$id, $j])->rowCount();
        Fallo::si($n !== 1 && !Db::valor('SELECT 1 FROM pda_resultados WHERE edicion = ? AND jugador_id = ?', [$id, $j]), 'Esa edición no tiene resultado para ti.', 404, ['codigo' => 'productor_edicion']);
        return ['ok' => true, 'edicion' => $id];
    }

    // ------------------------------------------------------------------------------------------ cierre
    /** Ediciones que terminaron y todavía no se cierran (las de las últimas 5 semanas y desde que se encendió el módulo). */
    public static function pendientes(): array
    {
        self::preparar();
        $t = self::ahora();
        $c = self::config();
        $k = self::indice($t);
        $o = [];
        for ($i = max(0, $k - 2); $i <= $k; $i++) {
            $e = self::edicion($i);
            if ($e['hasta'] >= $t || $e['hasta'] < $c['desde'] || $e['hasta'] < $t - self::VENTANA_CIERRE_DIAS * 86400) continue;
            if (!Db::valor('SELECT 1 FROM pda_ediciones WHERE id = ?', [$e['id']])) $o[] = $e;
        }
        return $o;
    }

    /** Cierra las ediciones pendientes (tarea programada y primera visita). Nunca lanza error. Devuelve cuántas cerró. */
    public static function cerrarPendientes(string $quien = 'cron'): int
    {
        if (!self::activo()) return 0;
        $n = 0;
        try {
            foreach (self::pendientes() as $e) if (!self::cerrar($e['id'], $quien)['ya']) $n++;
        } catch (\Throwable $x) {
            error_log('EN VIVO productor cierre: ' . get_class($x) . ' ' . mb_substr($x->getMessage(), 0, 200));
        }
        return $n;
    }

    /**
     * Cierra UNA edición terminada (por su id AAAA-MM-DD): resultados, premios por el buzón, decoraciones y título.
     * Idempotente: si ya se cerró devuelve ['ya' => true] y no toca nada. Fallo 409 si todavía está en curso.
     * Devuelve {ya, edicion, participantes, podio, premiados}.
     */
    public static function cerrar(string $id, string $quien = 'cron'): array
    {
        self::preparar();
        $e = null;
        for ($k = max(0, self::indice(self::ahora()) - 12); $k <= self::indice(self::ahora()) + 1; $k++) if (self::edicion($k)['id'] === $id) { $e = self::edicion($k); break; }
        Fallo::si($e === null, 'Esa edición no existe.', 404, ['codigo' => 'productor_edicion']);
        Fallo::si($e['hasta'] >= self::ahora(), 'Esa edición todavía está en curso.', 409, ['codigo' => 'productor_en_curso']);
        $r = Db::tx(function () use ($e, $quien): array {
            $n = Db::q('INSERT OR IGNORE INTO pda_ediciones (id, numero, desde, hasta, cerrada, quien) VALUES (?, ?, ?, ?, ?, ?)', [$e['id'], $e['numero'], $e['desde'], $e['hasta'], self::ahora(), mb_substr($quien, 0, 60)])->rowCount();
            if ($n !== 1) return ['ya' => true, 'edicion' => $e['id'], 'participantes' => 0, 'podio' => 0, 'premiados' => 0];
            EventosServidor::preparar();
            $porSrv = [];
            foreach (self::tablaEdicion($e, null) as $f) $porSrv[$f['servidor_id']][] = $f;
            $part = 0; $podio = 0; $premiados = 0;
            foreach ($porSrv as $sid => $filas) {
                $puesto = 0;
                foreach ($filas as $f) {
                    if ($f['puntos'] < self::MIN_PARTICIPAR) continue;
                    $puesto++;
                    $j = $f['jugador_id'];
                    $en = $puesto <= 3 && $f['puntos'] >= self::MIN_PODIO ? self::PREMIOS[$puesto] : null;
                    $v = ['n' => $e['numero'], 'puesto' => $puesto, 'puntos' => $f['puntos']];
                    $bid = $en
                        ? Buzon::enviarPlantilla($j, 'pda_podio_t', 'pda_podio_c', $v, $en['adjuntos'], ['tipo' => 'evento', 'ref' => 'pda:' . $e['id'], 'dias' => 30])
                        : Buzon::enviarPlantilla($j, 'pda_part_t', 'pda_part_c', $v, self::PARTICIPACION, ['tipo' => 'evento', 'ref' => 'pda:' . $e['id'], 'dias' => 30]);
                    if ($en) Db::q('INSERT OR IGNORE INTO evs_cosmeticos (jugador_id, clave, origen, creado) VALUES (?, ?, ?, ?)', [$j, $en['deco'], 'productor:' . $e['id'], self::ahora()]);
                    Db::q('INSERT INTO pda_resultados (edicion, jugador_id, servidor_id, puntos, puesto, premio, buzon_id, visto, creado) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)',
                        [$e['id'], $j, $sid, $f['puntos'], $puesto, $en ? $en['clave'] : 'participacion', $bid, self::ahora()]);
                    $part++; $premiados++; if ($en) $podio++;
                }
            }
            Db::q('UPDATE pda_ediciones SET participantes = ?, premiados = ? WHERE id = ?', [$part, $podio, $e['id']]);
            Auditoria::anotar($quien, 'productor_cierre', 'Productor del Año, edición ' . $e['numero'] . ' (' . $e['id'] . '): ' . $part . ' participantes, ' . $podio . ' en el podio');
            return ['ya' => false, 'edicion' => $e['id'], 'participantes' => $part, 'podio' => $podio, 'premiados' => $premiados];
        });
        self::$podio = null;
        return $r;
    }

    /** Tarea programada (bin/productor.php): cierra lo que terminó. */
    public static function tareaProgramada(): array
    {
        self::preparar();
        return ['activo' => self::activo(), 'cerradas' => self::cerrarPendientes('cron')];
    }

    // ------------------------------------------------------------------------------------------ Centro de Control
    /** Ediciones ya cerradas, la más nueva primero, con su ganador de cada servidor: para el panel. */
    public static function cerradas(int $n = 6): array
    {
        self::preparar();
        $o = [];
        foreach (Db::todas('SELECT * FROM pda_ediciones ORDER BY desde DESC LIMIT ?', [$n]) as $e) {
            $g = Db::todas("SELECT r.servidor_id, r.puesto, r.puntos, ju.alias, ju.nombre, s.nombre AS servidor FROM pda_resultados r JOIN jugadores ju ON ju.id = r.jugador_id LEFT JOIN servidores s ON s.id = r.servidor_id
                            WHERE r.edicion = ? AND r.premio IN ('oro', 'plata', 'bronce') ORDER BY r.servidor_id, r.puesto", [$e['id']]);
            $o[] = ['id' => $e['id'], 'numero' => (int) $e['numero'], 'desde' => (int) $e['desde'], 'hasta' => (int) $e['hasta'], 'cerrada' => (int) $e['cerrada'], 'participantes' => (int) $e['participantes'], 'podio' => (int) $e['premiados'], 'quien' => (string) $e['quien'],
                    'ganadores' => array_map(fn($f) => ['servidor' => (string) ($f['servidor'] ?? $f['servidor_id']), 'puesto' => (int) $f['puesto'], 'nombre' => Social::nombrePublico($f['alias'], $f['nombre']), 'puntos' => (int) $f['puntos']], $g)];
        }
        return $o;
    }

    /** Posiciones actuales de la edición en curso (o de la última terminada sin cerrar), por servidor: para el panel. */
    public static function posiciones(array $ed, int $top = 10): array
    {
        $por = [];
        foreach (self::tablaEdicion($ed, null) as $f) $por[$f['servidor_id']][] = $f;
        ksort($por);
        $o = [];
        foreach ($por as $sid => $filas) {
            $nom = (string) (Db::valor('SELECT nombre FROM servidores WHERE id = ?', [$sid]) ?? $sid);
            $o[] = ['servidor' => $nom, 'participantes' => count($filas), 'top' => array_map(fn($f, $i) => ['puesto' => $i + 1, 'nombre' => self::nombreDe($f['jugador_id']), 'puntos' => $f['puntos']], array_slice($filas, 0, $top), array_keys(array_slice($filas, 0, $top)))];
        }
        return $o;
    }
}
