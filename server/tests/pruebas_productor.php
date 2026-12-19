<?php
// SOLO PRUEBAS (nunca en el servidor del juego). Productor del Año (server/src/ProductorAnio.php, ProductorApi.php, bin/productor.php y la
// pestaña "Productor" del Centro de Control), con base SQLite TEMPORAL:
//   A) la clase directa con el reloj congelado (ProductorAnio::fijarReloj, el mismo que pone ENVIVO_PRUEBA_AHORA):
//      calendario (una edición de 7 días cada 28, desde el lunes 4 ene 2027, hora de Ecuador, cambiar la primera desde el ajuste),
//      puntos de cada fuente (intentos en línea del libro de XP, duelos ganados, Gran Producción) con su tope por día y el tope
//      diario de 100, lo que NO cuenta (misiones, equipo de copa, duelos perdidos, defender, sospechosos, fuera de la edición),
//      el día de Ecuador en el borde de la medianoche, ranking por servidor (servidores separados) y desempates,
//      cierre una sola vez (idempotente), premios por el buzón en los 10 idiomas, decoración, título y trofeos, mínimos de
//      participación y de podio, encendido/apagado y cierre perezoso.
//   B) por HTTP con php -S + router.php: GET /api/productor (sin y con sesión, caché privada), POST sin sesión 401, sin X-Envivo 403,
//      GET a /visto 405, marcar visto, y el Centro de Control (pestaña Productor, CSRF, apagar, cerrar a mano, auditoría).
// Uso:  php server/tests/pruebas_productor.php        (GUARDAR_TMP=1 para dejar la base)
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
error_reporting(E_ALL);
putenv('no_proxy=127.0.0.1,localhost'); putenv('NO_PROXY=127.0.0.1,localhost');

$RAIZ = dirname(__DIR__, 2);
$TMP = sys_get_temp_dir() . '/envivo_pda_' . bin2hex(random_bytes(4));
mkdir($TMP . '/datos', 0777, true);
function puerto_libre(): int { $s = stream_socket_server('tcp://127.0.0.1:0'); $p = (int) substr(strrchr(stream_socket_get_name($s, false), ':'), 1); fclose($s); return $p; }
$P = (int) (getenv('P_APP') ?: 0) ?: puerto_libre();
$USUARIO = 'jefe_pda';
$CLAVE = 'Pda-' . bin2hex(random_bytes(5));
$HASH = password_hash($CLAVE, PASSWORD_BCRYPT);
file_put_contents($TMP . '/config.env', "; SOLO PRUEBAS\nENVIVO_DB=$TMP/datos/envivo.sqlite\nENVIVO_ZONA=America/Guayaquil\nENVIVO_URL=http://127.0.0.1:$P\nENVIVO_ADMIN_USUARIO=$USUARIO\nENVIVO_ADMIN_CLAVE_HASH=$HASH\n");
putenv('ENVIVO_CONFIG=' . $TMP . '/config.env');
$_SERVER['REMOTE_ADDR'] = '10.4.0.1';
require dirname(__DIR__) . '/src/arranque.php';

use EnVivo\{Ajustes, Buzon, Db, Fallo, ProductorAnio as P, TextosSistema};

$OK = 0; $FALLAS = 0;
function titulo(string $t): void { echo "\n== $t\n"; }
function check(string $n, mixed $esperado, mixed $salio): void
{
    global $OK, $FALLAS;
    if ($esperado === $salio) { $OK++; echo "  OK    $n\n"; return; }
    $FALLAS++;
    echo "  FALLA $n — esperado " . json_encode($esperado, JSON_UNESCAPED_UNICODE) . ', salió ' . json_encode($salio, JSON_UNESCAPED_UNICODE) . "\n";
}
function falla(callable $f): array
{
    try { $f(); return [200, null]; } catch (Fallo $e) { return [$e->getCode(), $e->extra['codigo'] ?? null]; }
}
$PIDS = [];
register_shutdown_function(function () use (&$PIDS, $TMP) {
    foreach ($PIDS as $p) { proc_terminate($p); }
    if (getenv('GUARDAR_TMP') === '1') echo "Archivos de la prueba en $TMP\n";
    else exec('rm -rf ' . escapeshellarg($TMP));
});

Db::pdo();
P::preparar();
\EnVivo\Universos::preparar();   // servidores 1, 2 y 3
$ts = fn(string $f) => (new \DateTimeImmutable($f, new \DateTimeZone('America/Guayaquil')))->getTimestamp();
$num = 0;
$nuevo = function (string $nombre, int $srv = 1, ?int $creado = null) use (&$num): int {
    $num++;
    Db::q('INSERT INTO jugadores (email, nombre, clave_hash, creado, servidor_id, ultimo_ingreso) VALUES (?, ?, ?, ?, ?, ?)',
        ['pda' . $num . '@prueba.example', $nombre, 'x', $creado ?? (time() - 1000 - $num), $srv, time()]);
    return Db::ultimoId();
};
$xp = function (int $j, string $fuente, string $cuando, string $ref = '') use ($ts): void {
    static $n = 0; $n++;
    $t = $ts($cuando);
    Db::q('INSERT INTO pase_xp (jugador_id, temporada, fuente, ref, xp, dia, creado) VALUES (?, 1, ?, ?, 40, ?, ?)', [$j, $fuente, $ref ?: $fuente . ':t' . $n, date('Y-m-d', $t), $t]);
};
$duelo = function (int $ret, int $def, string $cerrado, string $ganador = 'retador', array $o = []) use ($ts): void {
    $t = $ts($cerrado);
    Db::q("INSERT INTO duelos (temporada, dia, servidor_id, retador_id, defensor_id, nivel, semilla, contrato_json, contexto_json, intento_retador_json, intento_defensor_json, decisiones_defensor_json,
           calidad_defensor, estrellas_defensor, estado, ganador, motivo, sospechoso, creado, vence, cerrado) VALUES ('2027-01', ?, 1, ?, ?, 'facil', 1, '{}', '{}', '{}', '{}', '{}', 50, 3, 'cerrado', ?, ?, ?, ?, ?, ?)",
        [date('Y-m-d', $t), $ret, $def, $ganador, $o['motivo'] ?? null, $o['sospechoso'] ?? 0, $t - 600, $t + 86400, $t]);
};
$aporte = function (int $j, string $cuando) use ($ts): void {
    Db::q("INSERT INTO gp_aportes (produccion_id, asociacion_id, jugador_id, frente, cantidad, creado) VALUES ('gp-1', 1, ?, 'personal', 1, ?)", [$j, $ts($cuando)]);
};
$releer = fn() => Ajustes::set('prueba_releer', (string) microtime(true));
Db::q('DELETE FROM intentos');

// =====================================================================
titulo('A1) Calendario (una edición de 7 días cada 28, hora de Ecuador)');
$f = fn(array $e) => [date('Y-m-d H:i:s', $e['desde']), date('Y-m-d H:i:s', $e['hasta']), $e['numero'], $e['id']];
check('Edición 1: lunes 4 ene 2027 a domingo 10 ene 23:59:59', ['2027-01-04 00:00:00', '2027-01-10 23:59:59', 1, '2027-01-04'], $f(P::edicion(0)));
check('Edición 2: 4 semanas después (1 – 7 feb)', ['2027-02-01 00:00:00', '2027-02-07 23:59:59', 2, '2027-02-01'], $f(P::edicion(1)));
check('Edición 3: 1 – 7 mar', ['2027-03-01 00:00:00', '2027-03-07 23:59:59', 3, '2027-03-01'], $f(P::edicion(2)));
check('Hora de Ecuador: la edición 1 empieza 00:00 -05', $ts('2027-01-04 00:00:00'), P::edicion(0)['desde']);
P::fijarReloj($ts('2026-12-19 10:00:00'));
$v = P::ventanas();
check('19 dic 2026 (antes de la primera): sin edición en curso, la próxima es la 1', [null, null, 1], [$v['actual'], $v['ultima'], $v['proxima']['numero']]);
P::fijarReloj($ts('2027-01-04 00:00:00'));
check('Lunes 4 ene 00:00:00: ya está en curso', [1, null, 2], [P::ventanas()['actual']['numero'], P::ventanas()['ultima'], P::ventanas()['proxima']['numero']]);
P::fijarReloj($ts('2027-01-03 23:59:59'));
check('Domingo 3 ene 23:59:59: todavía no', null, P::ventanas()['actual']);
P::fijarReloj($ts('2027-01-10 23:59:59'));
check('Domingo 10 ene 23:59:59: último segundo de la edición 1', 1, P::ventanas()['actual']['numero']);
P::fijarReloj($ts('2027-01-11 00:00:00'));
check('Lunes 11 ene: terminó; la última es la 1 y la próxima la 2 (1 feb)', [null, 1, 2, '2027-02-01'], [P::ventanas()['actual'], P::ventanas()['ultima']['numero'], P::ventanas()['proxima']['numero'], P::ventanas()['proxima']['id']]);
P::fijarReloj($ts('2027-02-03 12:00:00'));
check('3 feb: en curso la edición 2', [2, 1], [P::ventanas()['actual']['numero'], P::ventanas()['ultima']['numero']]);
P::fijarReloj($ts('2027-02-20 12:00:00'));
check('20 feb: entre ediciones, la próxima en 9 días (1 mar)', [null, 2, 3, 9], [P::ventanas()['actual'], P::ventanas()['ultima']['numero'], P::ventanas()['proxima']['numero'], P::estado(null)['proxima_en_dias']]);
Ajustes::set('pda_epoca', '2027-03-01');
check('Ajuste pda_epoca (lunes 1 mar): la edición 1 pasa a ser esa semana', '2027-03-01', P::edicion(0)['id']);
Ajustes::set('pda_epoca', '2027-03-02');
check('Una fecha que no es lunes se ignora (vuelve al 4 ene)', '2027-01-04', P::edicion(0)['id']);
Ajustes::set('pda_epoca', '');
check('Cambiar la primera edición desde el panel: solo lunes', [400, 'fecha_invalida'], falla(fn() => P::guardar(['epoca' => '2027-03-02'], 'prueba')));

// =====================================================================
titulo('A2) Puntos de cada fuente, topes por día y lo que no cuenta');
$ED = P::edicion(0);   // 4 – 10 ene 2027
P::fijarReloj($ts('2027-01-06 12:00:00'));
$A = $nuevo('Ana'); $B = $nuevo('Beto'); $C = $nuevo('Caro'); $D = $nuevo('Dani', 2); $E = $nuevo('Eli'); $F = $nuevo('Fer'); $G = $nuevo('Gus');
$pts = fn(int $j) => P::tablaEdicion($ED, null);
$de = function (int $j) use ($ED) { foreach (P::tablaEdicion($ED, null) as $f) if ($f['jugador_id'] === $j) return $f['puntos']; return 0; };
$xp($A, 'liga', '2027-01-04 09:00:00');
check('1 intento de Liga el lunes: 6 + 5 del día = 11', 11, $de($A));
$xp($A, 'festival', '2027-01-04 10:00:00'); $xp($A, 'copa', '2027-01-04 10:30:00'); $xp($A, 'duelo', '2027-01-04 11:00:00'); $xp($A, 'desafio', '2027-01-04 12:00:00'); $xp($A, 'obra_ayuda', '2027-01-04 12:30:00'); $xp($A, 'asoc_donar', '2027-01-04 13:00:00');
check('Cada fuente suma lo suyo: liga 6 + festival 5 + copa 6 + duelo 6 + desafío 12 + obra 3 + donación 3 + día 5 = 46', 46, $de($A));
for ($i = 1; $i <= 8; $i++) $xp($B, 'liga', '2027-01-04 08:00:00', 'intento:b' . $i);
check('8 intentos de Liga el mismo día: cuentan 6 (tope por fuente) → 36 + 5 = 41', 41, $de($B));
// Tope diario de 100: liga 6 (36) + festival 6 (30) + copa 4 (24) + duelo 6 (36) = 126 + 5
foreach (['liga' => 6, 'festival' => 6, 'copa' => 4, 'duelo' => 6] as $fu => $n) for ($i = 1; $i <= $n + 2; $i++) $xp($C, $fu, '2027-01-05 09:00:00', $fu . ':c' . $i);
check('Tope diario: 126 + bono se recorta a 100 puntos', 100, $de($C));
$xp($C, 'liga', '2027-01-06 09:00:00');
check('Al día siguiente vuelve a sumar (100 + 11)', 111, $de($C));
// Lo que NO cuenta
$xp($E, 'misiones', '2027-01-04 09:00:00'); $xp($E, 'copa_equipo', '2027-01-04 09:30:00');
check('Misiones del día y equipo de copa no cuentan', 0, $de($E));
$xp($E, 'liga', '2027-01-03 23:59:59', 'antes'); $xp($E, 'liga', '2027-01-11 00:00:00', 'despues');
check('Un intento del domingo anterior (23:59:59) y uno del lunes siguiente (00:00) no cuentan', 0, $de($E));
$xp($E, 'liga', '2027-01-10 23:59:59', 'ultimo');
check('El último segundo de la edición sí cuenta (11)', 11, $de($E));
// Duelos ganados como retador
$duelo($F, $G, '2027-01-04 15:00:00');
check('Duelo ganado como retador: 4 + 5 del día = 9', 9, $de($F));
$duelo($F, $G, '2027-01-04 15:10:00', 'defensor'); $duelo($G, $F, '2027-01-04 15:20:00', 'retador'); $duelo($F, $G, '2027-01-04 15:30:00', 'empate');
$duelo($F, $G, '2027-01-04 15:40:00', 'retador', ['sospechoso' => 1]); $duelo($F, $G, '2027-01-04 15:50:00', 'retador', ['motivo' => 'vencido']);
check('Duelo perdido, empatado, sospechoso o vencido no suman; defender no suma al defensor (F sigue en 9)', 9, $de($F));
check('El que defiende y gana no suma por eso; G solo suma lo de retador (4 + 5 = 9)', 9, $de($G));
for ($i = 0; $i < 7; $i++) $duelo($F, $G, '2027-01-05 10:0' . $i . ':00');
check('Duelos ganados: tope 5 por día (7 ganados el martes → 20 + 5)', 9 + 25, $de($F));
// Gran Producción
$H = $nuevo('Hugo');
for ($i = 0; $i < 5; $i++) $aporte($H, '2027-01-07 11:00:00');
check('Aportes a la Gran Producción: 3 puntos, tope 3 por día (3 × 3 + 5 = 14)', 14, $de($H));
// Borde de la medianoche de Ecuador: 04:59 UTC del martes = 23:59 del lunes en Ecuador
$I = $nuevo('Ivan');
$t0 = $ts('2027-01-04 23:59:30');
Db::q("INSERT INTO pase_xp (jugador_id, temporada, fuente, ref, xp, dia, creado) VALUES (?, 1, 'liga', 'b1', 40, '2027-01-04', ?), (?, 1, 'liga', 'b2', 40, '2027-01-05', ?)", [$I, $t0, $I, $t0 + 60]);
$dI = P::tablaEdicion($ED, null); $mi = array_values(array_filter($dI, fn($x) => $x['jugador_id'] === $I))[0];
check('Medianoche de Ecuador: un intento a las 23:59 del lunes y otro a las 00:00:30 del martes son dos días (11 + 11)', [22, 2], [$mi['puntos'], count($mi['dias'])]);
check('puntosDia: sin acciones 0; solo fuentes desconocidas 0', [0, 0], [P::puntosDia([]), P::puntosDia(['misiones' => 5])]);

// =====================================================================
titulo('A3) Ranking por servidor y desempates');
$srv1 = P::tablaEdicion($ED, 1);
check('Servidor 1: ordenado por puntos (Caro 111, Ana 46, ...); Dani (servidor 2) no aparece', true, $srv1[0]['jugador_id'] === $C && $srv1[1]['jugador_id'] === $A && !in_array($D, array_column($srv1, 'jugador_id'), true));
// Dani en el servidor 2 con más puntos que todos
for ($i = 1; $i <= 6; $i++) { $xp($D, 'liga', '2027-01-04 09:00:00', 'intento:d' . $i); $xp($D, 'duelo', '2027-01-04 09:30:00', 'intento:dd' . $i); }
$srv2 = P::tablaEdicion($ED, 2);
check('Servidor 2: solo Dani (servidores separados)', [1, 77, $D], [count($srv2), $srv2[0]['puntos'], $srv2[0]['jugador_id']]);
check('Sin filtro (cierre) aparecen todos; ninguno se mezcla', true, count(P::tablaEdicion($ED, null)) === count($srv1) + 1);
// Empates: J y K con los mismos puntos; gana quien llegó antes
$J = $nuevo('Juan'); $K = $nuevo('Kari'); $L = $nuevo('Luz', 1, time() - 99999);
$xp($K, 'liga', '2027-01-08 10:00:00'); $xp($J, 'liga', '2027-01-08 11:00:00');
$orden = array_column(array_filter(P::tablaEdicion($ED, 1), fn($x) => in_array($x['jugador_id'], [$J, $K], true)), 'jugador_id');
check('Empate a 11 puntos: gana quien llegó antes (Kari 10:00 antes que Juan 11:00)', [$K, $J], array_values($orden));
$xp($L, 'liga', '2027-01-08 10:00:00');
$orden = array_column(array_filter(P::tablaEdicion($ED, 1), fn($x) => in_array($x['jugador_id'], [$J, $K, $L], true)), 'jugador_id');
check('Mismo puntos y misma hora: gana la cuenta más antigua (Luz)', [$L, $K, $J], array_values($orden));
check('Orden estable: pedir otra vez da lo mismo', array_column(P::tablaEdicion($ED, 1), 'jugador_id'), array_column(P::tablaEdicion($ED, 1), 'jugador_id'));

// =====================================================================
titulo('A4) Estado para el juego (GET /api/productor)');
P::fijarReloj($ts('2027-01-08 12:00:00'));
$s = P::estado(null);
check('Sin sesión: fase activa, cuenta regresiva, cómo se gana, premios; sin tabla ni puntos', ['activa', 1, null, [], true, 100, 3], [$s['fase'], $s['edicion']['numero'], $s['mis'], $s['top'], count($s['como']) === 9, $s['tope_dia'], count($s['premios']['podio'])]);
check('Quedan 3 días: el cierre es el domingo 10 a las 23:59:59 (quedan_seg = 2 d 12 h)', 3 * 86400 - 12 * 3600, $s['edicion']['quedan_seg']);
check('Premios del podio: créditos 20/15/10, dinero 15000/10000/7500; participación $2.500 y 2 baterías', [[20, 15000], [15, 10000], [10, 7500], ['dinero' => 2500, 'baterias' => 2]],
    [[$s['premios']['podio'][0]['creditos'], $s['premios']['podio'][0]['dinero']], [$s['premios']['podio'][1]['creditos'], $s['premios']['podio'][1]['dinero']], [$s['premios']['podio'][2]['creditos'], $s['premios']['podio'][2]['dinero']], $s['premios']['participacion']]);
$s = P::estado($A);
check('Con sesión (Ana): 46 puntos, puesto 2 en el servidor 1, el top tiene su fila marcada', [46, 2, true, 'Ana'], [$s['mis']['puntos'], $s['mis']['puesto'], !empty(array_filter($s['top'], fn($f) => $f['tu'])), $s['top'][1]['nombre']]);
check('Ana está en el podio; días de la edición: 7 con lunes = 46', [true, 7, 46, 0], [$s['mis']['en_podio'], count($s['mis']['dias']), $s['mis']['dias'][0]['puntos'], $s['mis']['hoy']]);
$s = P::estado($E);
check('Puntos y puesto de quien tiene pocos: puede ver cuántos le faltan para el podio', true, $s['mis']['puesto'] > 3 && $s['mis']['para_podio'] > 0 && !$s['mis']['en_podio']);
$Z = $nuevo('Zoe');
$s = P::estado($Z);
check('Sin puntos: puesto null, 0 puntos, no participa', [0, null, false], [$s['mis']['puntos'], $s['mis']['puesto'], $s['mis']['participa']]);
check('El servidor del jugador va en la respuesta', true, ($s['servidor']['id'] ?? 0) === 1);
check('Nombres públicos (sin correo)', 0, preg_match('/@/', json_encode(P::estado($A)['top'])));

// =====================================================================
titulo('A5) Cierre: una sola vez, premios por el buzón, decoración y título');
check('Cerrar una edición en curso -> productor_en_curso', [409, 'productor_en_curso'], falla(fn() => P::cerrar($ED['id'])));
check('Cerrar una edición que no existe -> productor_edicion', [404, 'productor_edicion'], falla(fn() => P::cerrar('2027-01-05')));
check('Antes de terminar no hay nada pendiente', [], P::pendientes());
// Participación y podio: M con 14 puntos (no llega), N con 15 exactos (participa, no podio por menos de 40... tiene que estar fuera del top 3)
$M = $nuevo('Mia'); $N = $nuevo('Nico');
for ($i = 1; $i <= 2; $i++) $xp($M, 'obra_ayuda', '2027-01-09 10:00:00', 'm' . $i);       // 3 + 3 + 5 = 11
$xp($N, 'obra_ayuda', '2027-01-09 10:00:00', 'n1'); $xp($N, 'obra_ayuda', '2027-01-09 10:01:00', 'n2'); $xp($N, 'asoc_donar', '2027-01-09 10:02:00', 'n3');   // 3 + 3 + 3 + 5 = 14
$xp($N, 'copa', '2027-01-10 10:00:00', 'n4');   // + 6 + 5 = 25
$O = $nuevo('Omar'); $xp($O, 'obra_ayuda', '2027-01-09 12:00:00', 'o1'); $xp($O, 'asoc_donar', '2027-01-09 12:10:00', 'o2'); $xp($O, 'asoc_donar', '2027-01-09 12:20:00', 'o3');   // 3 + 3 + 3 + 5 = 14 → no llega a 15
check('Mia 11 y Omar 14 (no llegan a 15), Nico 25', [11, 14, 25], [$de($M), $de($O), $de($N)]);
$antesCierre = $de($A);
P::fijarReloj($ts('2027-01-11 00:05:00'));
check('Pendientes: la edición 1 ya terminó y no está cerrada', ['2027-01-04'], array_column(P::pendientes(), 'id'));
$r = P::cerrar($ED['id'], 'prueba');
$tot = count(P::tablaEdicion($ED, null));
check('Cerrar: no estaba cerrada; participantes = los que llegan a 15 puntos', [false, true], [$r['ya'], $r['participantes'] > 0 && $r['participantes'] < $tot]);
check('Una fila de edición y una fila de resultado por participante', [1, $r['participantes']], [(int) Db::valor('SELECT COUNT(*) FROM pda_ediciones'), (int) Db::valor('SELECT COUNT(*) FROM pda_resultados')]);
$res = fn(int $j) => Db::fila('SELECT * FROM pda_resultados WHERE edicion = ? AND jugador_id = ?', [$ED['id'], $j]);
check('Servidor 1: Caro 1.º (oro), Ana 2.º (plata), Bego 3.º? (Beto 41 → bronce)', ['oro', 'plata', 'bronce'], [$res($C)['premio'], $res($A)['premio'], $res($B)['premio']]);
check('Puestos y puntos guardados (111, 46, 41)', [[1, 111], [2, 46], [3, 41]], [[(int) $res($C)['puesto'], (int) $res($C)['puntos']], [(int) $res($A)['puesto'], (int) $res($A)['puntos']], [(int) $res($B)['puesto'], (int) $res($B)['puntos']]]);
check('Dani, solo en el servidor 2, gana su propio oro', ['oro', 1, 2], [$res($D)['premio'], (int) $res($D)['puesto'], (int) $res($D)['servidor_id']]);
check('Los demás del servidor 1 con 15+ puntos reciben participación (Nico 25, Hugo 14 no)', ['participacion', null], [$res($N)['premio'], $res($H)]);
check('Con menos de 15 puntos no hay resultado ni premio (Mia, Omar, Zoe)', [null, null, null], [$res($M), $res($O), $res($Z)]);
$bz = fn(int $j) => Db::fila('SELECT * FROM buzon WHERE jugador_id = ? AND ref = ?', [$j, 'pda:' . $ED['id']]);
$adj = fn(int $j) => json_decode((string) $bz($j)['adjuntos_json'], true);
check('Premio de Caro (oro) en el buzón: 20 créditos y $15.000', [['creditos', 20], ['dinero', 15000]], array_map(fn($a) => [$a['tipo'], $a['cantidad']], $adj($C)));
check('Plata: 15 créditos y $10.000; bronce: 10 créditos y $7.500', [[15, 10000], [10, 7500]], [[$adj($A)[0]['cantidad'], $adj($A)[1]['cantidad']], [$adj($B)[0]['cantidad'], $adj($B)[1]['cantidad']]]);
check('Participación (Nico): $2.500 y 2 baterías', [['dinero', 2500], ['consumible', 2]], array_map(fn($a) => [$a['tipo'], $a['cantidad']], $adj($N)));
check('Sin premio de buzón para quien no participó', [false, false], [(bool) $bz($M), (bool) $bz($Z)]);
$tx = json_decode((string) $bz($C)['textos_json'], true);
check('Buzón en los 10 idiomas, con el puesto en cada uno', [10, true], [count($tx), count(array_filter($tx, fn($x) => str_contains($x['titulo'], '1') || str_contains($x['cuerpo'], '1')))
    === 10]);
check('Los textos del podio y de participación no dejan marcadores sin llenar', 0, preg_match('/\{[a-z]+\}/', json_encode(Db::todas("SELECT textos_json FROM buzon WHERE ref = ?", ['pda:' . $ED['id']]), JSON_UNESCAPED_UNICODE)));
check('Español del podio', true, str_starts_with((string) $bz($C)['titulo'], '🏆 Productor del Año: puesto 1'));
$marcadores = fn(string $t) => TextosSistema::marcadores($t);
$mismos = true; foreach (['pda_podio_t', 'pda_podio_c', 'pda_part_t', 'pda_part_c'] as $k) { $ref = $marcadores(TextosSistema::T['es'][$k]); sort($ref); foreach (TextosSistema::IDIOMAS as $L) { $m = $marcadores(TextosSistema::T[$L][$k] ?? ''); sort($m); if ($m !== $ref) $mismos = false; } }
check('Los 4 textos del buzón tienen los mismos {marcadores} en los 10 idiomas', true, $mismos);
check('Decoraciones de sede del podio (oro, plata, bronce) y ninguna para la participación', [['pda_oro'], ['pda_plata'], ['pda_bronce'], []],
    array_map(fn($j) => array_column(Db::todas("SELECT clave FROM evs_cosmeticos WHERE jugador_id = ? AND clave LIKE 'pda\\_%' ESCAPE '\\'", [$j]), 'clave'), [$C, $A, $B, $N]));
check('Título vigente: Caro 1.º, Ana 2.º, Beto 3.º; Nico (participación) no tiene', [[1, 1], [2, 1], [3, 1], null], [[P::tituloDe($C)['puesto'], P::tituloDe($C)['numero']], [P::puestoVigente($A), 1], [P::puestoVigente($B), 1], P::tituloDe($N)]);
check('Distintivo para la vitrina y trofeo', [['productor_anio', 'Productor del Año', 1], [['tipo' => 'productor', 'puesto' => 1, 'numero' => 1]]], [[P::distintivos($C)[0]['clave'], P::distintivos($C)[0]['nombre'], P::distintivos($C)[0]['puesto']], P::trofeos($C)]);
check('Auditoría del cierre', true, (bool) Db::valor("SELECT 1 FROM auditoria WHERE accion = 'productor_cierre' AND quien = 'prueba'"));
// Idempotencia
$bzAntes = (int) Db::valor('SELECT COUNT(*) FROM buzon'); $cosAntes = (int) Db::valor('SELECT COUNT(*) FROM evs_cosmeticos'); $resAntes = (int) Db::valor('SELECT COUNT(*) FROM pda_resultados');
$r2 = P::cerrar($ED['id'], 'cron');
check('Cerrar otra vez: ya estaba cerrada, no repite nada', [true, 0], [$r2['ya'], $r2['participantes']]);
P::cerrarPendientes(); P::tareaProgramada();
check('Ni la tarea ni la primera visita repiten premios, resultados ni decoraciones', [$bzAntes, $cosAntes, $resAntes, 1], [(int) Db::valor('SELECT COUNT(*) FROM buzon'), (int) Db::valor('SELECT COUNT(*) FROM evs_cosmeticos'), (int) Db::valor('SELECT COUNT(*) FROM pda_resultados'), (int) Db::valor('SELECT COUNT(*) FROM pda_ediciones')]);
// Los puntos se congelan en el resultado aunque lleguen datos nuevos
$xp($A, 'liga', '2027-01-09 20:00:00', 'tarde');
check('Lo que se guardó no cambia (Ana sigue en 46 puntos guardados)', 46, (int) $res($A)['puntos']);
// Estado después del cierre
$s = P::estado($C);
check('Después del cierre: entre ediciones, resultado de la última con el podio del servidor y el título', ['pronto', 1, [1, 2, 3], 1, false, 1], [$s['fase'], $s['ultima']['numero'], array_column($s['ultima']['podio'], 'puesto'), $s['ultima']['mio']['puesto'], $s['ultima']['mio']['visto'], $s['titulo']['puesto']]);
check('El podio mostrado es el de SU servidor (Dani no sale en el servidor 1; en el 2 Dani es 1.º)', [false, 'Dani'], [in_array('Dani', array_column($s['ultima']['podio'], 'nombre'), true), P::estado($D)['ultima']['podio'][0]['nombre']]);
check('Premio de Caro en la respuesta del juego: decoración pda_oro', ['pda_oro'], $s['cosmeticos']);
check('Próxima edición en 21 días (1 feb 00:00 desde el 11 ene 00:05)', 21, $s['proxima_en_dias']);
check('Marcar visto: la edición del resultado', true, P::visto($C, $ED['id'])['ok'] && P::estado($C)['ultima']['mio']['visto']);
check('Marcar visto de una edición sin resultado para ti -> productor_edicion', [404, 'productor_edicion'], falla(fn() => P::visto($Z, $ED['id'])));
check('Fecha rara -> productor_edicion', [404, 'productor_edicion'], falla(fn() => P::visto($C, 'abc')));
// Chat y vitrina por HTTP-less
check('Chat: el mensaje de un jugador del podio trae pda (1 y null)', [1, null], [P::puestoVigente($C), P::puestoVigente($N)]);

// =====================================================================
titulo('A6) Encendido y apagado, y el cierre cuando se enciende tarde');
P::fijarReloj($ts('2027-02-03 12:00:00'));   // edición 2 en curso
$xp($A, 'liga', '2027-02-02 09:00:00', 'e2');
check('Edición 2 en curso: Ana suma 11', 11, (function () use ($A) { foreach (P::tablaEdicion(P::edicion(1), 1) as $f) if ($f['jugador_id'] === $A) return $f['puntos']; return 0; })());
P::guardar(['activo' => false], 'prueba');
$releer();
$s = P::estado($A);
check('Apagado: fase "apagado", sin edición ni tabla', ['apagado', false, null, []], [$s['fase'], $s['activo'], $s['mis'], $s['top']]);
P::fijarReloj($ts('2027-02-08 00:10:00'));
check('Apagado: la tarea no cierra nada (la edición 2 termina y queda sin cerrar)', [0, 0], [P::cerrarPendientes(), (int) Db::valor("SELECT COUNT(*) FROM pda_ediciones WHERE id = '2027-02-01'")]);
check('Auditoría del cambio de estado', true, (bool) Db::valor("SELECT 1 FROM auditoria WHERE accion = 'productor_anio'"));
P::fijarReloj($ts('2027-02-20 10:00:00'));
P::guardar(['activo' => true], 'prueba');
$releer();
check('Se enciende el 20 feb: lo que terminó mientras estaba apagado ya no se cierra (la 2 se queda sin premio)', [[], 0], [P::pendientes(), P::cerrarPendientes()]);
check('…aunque desde el panel se puede cerrar a mano', true, P::cerrar('2027-02-01', 'control:prueba')['ya'] === false);
P::fijarReloj($ts('2027-03-08 00:10:00'));
Db::q("UPDATE ajustes SET valor = ? WHERE clave = 'pda_config'", [json_encode(['activo' => true, 'desde' => 0])]); $releer();
$xp($A, 'liga', '2027-03-02 09:00:00', 'e3');
$s = P::estado($A);   // la primera visita cierra la edición 3
check('Cierre perezoso con la primera visita (sin tarea): la edición 3 queda cerrada', [1, 'pronto'], [(int) Db::valor("SELECT COUNT(*) FROM pda_ediciones WHERE id = '2027-03-01'"), $s['fase']]);
check('El título vigente pasa a ser el de la edición 3 (Ana la ganó sola con 11 puntos, que no alcanza el podio: sin título)', [null, null], [P::tituloDe($A), P::tituloDe($C)]);
P::fijarReloj($ts('2027-06-01 10:00:00'));
check('Pasadas más de 5 semanas, una edición sin cerrar ya no se cierra sola (solo quedan pendientes las 2 últimas)', ['2027-04-26', '2027-05-24'], array_column(P::pendientes(), 'id'));

// =====================================================================
titulo('B) Por HTTP: /api/productor* y el Centro de Control');
P::fijarReloj(null);
Db::q('DELETE FROM intentos');
// El servidor de la prueba corre con la hora real: la primera edición pasa a ser esta semana (lunes de hoy)
$lunes = (new \DateTimeImmutable('monday this week', new \DateTimeZone('America/Guayaquil')))->format('Y-m-d');
if ((int) (new \DateTimeImmutable('now', new \DateTimeZone('America/Guayaquil')))->format('N') === 1) $lunes = (new \DateTimeImmutable('today', new \DateTimeZone('America/Guayaquil')))->format('Y-m-d');
Ajustes::set('pda_epoca', $lunes);
Ajustes::set('pda_config', json_encode(['activo' => true, 'desde' => 0]));
$env = array_merge(getenv(), ['ENVIVO_CONFIG' => $TMP . '/config.env', 'PHP_CLI_SERVER_WORKERS' => '3']);
$PIDS[] = proc_open(['php', '-d', 'error_log=' . $TMP . '/php_errores.log', '-d', 'log_errors=1', '-d', 'display_errors=0', '-d', 'error_reporting=-1', '-S', '127.0.0.1:' . $P, '-t', $RAIZ, $RAIZ . '/server/tests/router.php'],
    [0 => ['file', '/dev/null', 'r'], 1 => ['file', $TMP . '/srv.log', 'a'], 2 => ['file', $TMP . '/srv.log', 'a']], $pp, $RAIZ, $env);
$listo = false;
for ($i = 0; $i < 80 && !$listo; $i++) { $listo = (bool) @fsockopen('127.0.0.1', $P); if (!$listo) usleep(100000); }
check('Arranca el servidor de prueba', true, $listo);

final class Cli {
    public string $cuerpo = ''; public int $http = 0; public array $cab = []; public string $lugar = '';
    private string $jar;
    public function __construct(public string $base, string $n) { $this->jar = sys_get_temp_dir() . '/jar_pda_' . $n . '_' . getmypid(); @unlink($this->jar); }
    public function __destruct() { @unlink($this->jar); }
    public function pedir(string $m, string $ruta, mixed $datos = null, array $cab = []): int {
        $ch = curl_init($this->base . $ruta);
        $this->cab = [];
        curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_COOKIEJAR => $this->jar, CURLOPT_COOKIEFILE => $this->jar, CURLOPT_CUSTOMREQUEST => $m, CURLOPT_HTTPHEADER => $cab, CURLOPT_TIMEOUT => 60,
            CURLOPT_HEADERFUNCTION => function ($c, $h) { $p = explode(':', $h, 2); if (count($p) === 2) $this->cab[strtolower(trim($p[0]))] = trim($p[1]); return strlen($h); }]);
        if ($datos !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, is_string($datos) ? $datos : http_build_query($datos));
        $this->cuerpo = (string) curl_exec($ch);
        $this->http = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $this->lugar = (string) ($this->cab['location'] ?? '');
        return $this->http;
    }
    public function api(string $m, string $ruta, ?array $j = null): array {
        $this->pedir($m, '/api' . $ruta, $j === null ? null : json_encode($j), ['Content-Type: application/json', 'X-Envivo: 1']);
        return json_decode($this->cuerpo, true) ?: [];
    }
    public function tiene(string $t): bool { return str_contains($this->cuerpo, $t); }
    public function csrf(): string { return preg_match('/name="csrf" value="([a-f0-9]{64})"/', $this->cuerpo, $m) ? $m[1] : ''; }
    public function entrar(string $u, string $c): int { $this->pedir('GET', '/control/'); return $this->pedir('POST', '/control/', ['accion' => 'entrar', 'csrf' => $this->csrf(), 'usuario' => $u, 'clave' => $c]); }
    public function accion(array $d, string $desde = '/control/?t=productor'): string {
        $this->pedir('GET', $desde);
        $d += ['csrf' => $this->csrf(), 'volver' => $desde];
        $this->pedir('POST', '/control/', $d);
        if ($this->http !== 303) return 'HTTP ' . $this->http;
        $this->pedir('GET', $this->lugar);
        return preg_match('/<div class="aviso aviso-(ok|error)" id="aviso"[^>]*>(.*?)<\/div>/s', $this->cuerpo, $m) ? $m[1] . ': ' . html_entity_decode($m[2], ENT_QUOTES) : 'sin aviso';
    }
}
$URL = 'http://127.0.0.1:' . $P;
$j = new Cli($URL, 'jugador');
$r = $j->api('GET', '/productor');
check('GET sin sesión: 200, edición en curso, sin tabla ni puntos, caché privada', [200, 'activa', null, [], 'private, max-age=10'], [$j->http, $r['fase'] ?? null, array_key_exists('mis', $r) ? $r['mis'] : 'x', $r['top'] ?? 'x', $j->cab['cache-control'] ?? '']);
$r = $j->api('POST', '/productor/visto', ['edicion' => $lunes]);
check('POST sin sesión -> 401 sesion_requerida', [401, 'sesion_requerida'], [$j->http, $r['codigo'] ?? null]);
$r = $j->api('POST', '/registro', ['email' => 'web.pda@prueba.example', 'nombre' => 'Web Pda', 'clave' => 'ClaveBuena1', 'acepta_terminos' => true, 'edad_16' => true]);
$jid = (int) ($r['jugador']['id'] ?? 0);
check('Registro por HTTP', true, $jid > 0);
$j->pedir('POST', '/api/productor/visto', '{"edicion":"' . $lunes . '"}', ['Content-Type: application/json']);
check('POST sin X-Envivo -> 403', 403, $j->http);
$j->api('GET', '/productor/visto');
check('GET a /productor/visto -> 405', 405, $j->http);
$j->api('POST', '/productor');
check('POST a /productor -> 405', 405, $j->http);
$r = $j->api('POST', '/productor/visto', ['edicion' => $lunes]);
check('Visto de una edición sin resultado -> 404 productor_edicion (texto claro)', [404, 'productor_edicion', true], [$j->http, $r['codigo'] ?? null, str_contains((string) ($r['error'] ?? ''), 'resultado')]);
// El jugador de HTTP suma puntos de verdad (libro de XP con la hora de hoy)
$ahora = time();
Db::q("INSERT INTO pase_xp (jugador_id, temporada, fuente, ref, xp, dia, creado) VALUES (?, 1, 'liga', 'h1', 40, ?, ?), (?, 1, 'desafio', 'h2', 60, ?, ?)", [$jid, date('Y-m-d'), $ahora, $jid, date('Y-m-d'), $ahora]);
$r = $j->api('GET', '/productor');
check('GET con sesión: 6 + 12 + 5 = 23 puntos, puesto 1, tabla con su fila, servidor y premios', [200, 23, 1, true, true, 3], [$j->http, $r['mis']['puntos'] ?? null, $r['mis']['puesto'] ?? null, (bool) array_filter($r['top'] ?? [], fn($f) => $f['tu']), isset($r['servidor']['nombre']), count($r['premios']['podio'] ?? [])]);
check('La respuesta nunca trae correos', 0, preg_match('/@/', $j->cuerpo));

// Centro de Control
$cc = new Cli($URL, 'panel');
check('Entrar al Centro de Control', 303, $cc->entrar($USUARIO, $CLAVE));
$cc->pedir('GET', '/control/?t=productor');
check('Pestaña Productor: encendido, edición en curso, posiciones, ediciones cerradas', [200, true, true, true, true], [$cc->http, $cc->tiene('id="panel-productor"'), $cc->tiene('EN CURSO'), $cc->tiene('id="tabla-pda-posiciones"'), $cc->tiene('id="tabla-pda-cerradas"')]);
check('La posición de Web Pda aparece en la tabla', true, $cc->tiene('Web Pda') || $cc->tiene('Web P.'));
check('Sin CSRF -> 403', 403, $cc->pedir('POST', '/control/', ['accion' => 'productor_general', 'csrf' => 'mal']));
$av = $cc->accion(['accion' => 'productor_general', 'epoca' => $lunes]);   // sin "activo": apaga
$releer();
check('Apagar desde el panel; el juego ya no ve la edición', [true, false, 'apagado'], [str_contains($av, 'APAGADO'), P::activo(), $j->api('GET', '/productor')['fase'] ?? 'x']);
$av = $cc->accion(['accion' => 'productor_general', 'activo' => '1', 'epoca' => $lunes]);
$releer();
check('Encender otra vez', [true, true, 'activa'], [str_contains($av, 'encendido'), P::activo(), $j->api('GET', '/productor')['fase'] ?? 'x']);
$av = $cc->accion(['accion' => 'productor_general', 'activo' => '1', 'epoca' => '2027-03-02']);
check('Primera edición en un día que no es lunes -> error', true, str_starts_with($av, 'error:'));
$av = $cc->accion(['accion' => 'productor_cerrar', 'id' => $lunes]);
check('Cerrar a mano una edición en curso -> error (todavía en curso)', true, str_starts_with($av, 'error:') && str_contains($av, 'en curso'));
// Dos ediciones que ya terminaron: la 1.ª hace 6 semanas (fuera del margen de 5 semanas: solo se cierra a mano) y la 2.ª hace 2
$haceCuatro = (new \DateTimeImmutable($lunes . ' 00:00:00', new \DateTimeZone('America/Guayaquil')))->modify('-42 days')->format('Y-m-d');
Ajustes::set('pda_epoca', $haceCuatro); $releer();
Db::q('DELETE FROM pda_resultados'); Db::q('DELETE FROM pda_ediciones'); Db::q("DELETE FROM buzon WHERE ref LIKE 'pda:%'");
$ed1 = P::edicion(0);   // hace 5 semanas: terminó
$ts2 = $ed1['desde'] + 3600;
Db::q("INSERT INTO pase_xp (jugador_id, temporada, fuente, ref, xp, dia, creado) VALUES (?, 1, 'liga', 'h9', 40, ?, ?), (?, 1, 'desafio', 'h10', 60, ?, ?)", [$jid, date('Y-m-d', $ts2), $ts2, $jid, date('Y-m-d', $ts2), $ts2 + 60]);
Db::q("UPDATE ajustes SET valor = ? WHERE clave = 'pda_config'", [json_encode(['activo' => true, 'desde' => 0])]); $releer();
$cc->pedir('GET', '/control/?t=productor');
$pend = array_column(P::pendientes(), 'id');
check('Pendientes con la fecha real: la de hace 2 semanas sí; la de hace 6 semanas ya pasó el margen y no se cierra sola', [P::edicion(1)['id']], $pend);
check('El panel ofrece cerrar a mano la pendiente', true, $cc->tiene('Cerrar ahora y repartir premios'));
$av = $cc->accion(['accion' => 'productor_cerrar', 'id' => $ed1['id']]);
$releer();
check('Cerrar a mano desde el panel: 1 participante y 1 en el podio (23 puntos: participa; < 40: sin podio)', [true, 1, 'participacion'], [str_contains($av, 'cerrada: 1 participantes, 0 en el podio'), (int) Db::valor('SELECT COUNT(*) FROM pda_resultados'), Db::valor('SELECT premio FROM pda_resultados LIMIT 1')]);
check('…y el premio llegó al buzón del jugador', 1, (int) Db::valor("SELECT COUNT(*) FROM buzon WHERE jugador_id = ? AND ref = ?", [$jid, 'pda:' . $ed1['id']]));
$av = $cc->accion(['accion' => 'productor_cerrar', 'id' => $ed1['id']]);
check('Cerrar otra vez desde el panel: ya estaba cerrada', true, str_contains($av, 'ya estaba cerrada'));
check('Auditoría: el cierre a mano con quien control:', true, (bool) Db::valor("SELECT 1 FROM auditoria WHERE accion = 'productor_cierre' AND quien LIKE 'control:%'"));
$cc->pedir('GET', '/control/?t=productor');
check('La edición cerrada sale en la tabla de ediciones cerradas (#1 con 1 participante)', true, (bool) preg_match('/id="tabla-pda-cerradas".*?<td>#1<\/td>/s', $cc->cuerpo));
// El jugador ve su resultado
$j->api('GET', '/productor');
$vi = $j->api('POST', '/productor/visto', ['edicion' => $ed1['id']]);
check('Visto por HTTP (tras el cierre)', [200, true], [$j->http, $vi['ok'] ?? false]);

$log = (string) @file_get_contents($TMP . '/php_errores.log') . (string) @file_get_contents($TMP . '/srv.log');
check('Sin errores ni avisos de PHP en el servidor', 0, preg_match_all('/fatal|warning|deprecated|notice|EN VIVO (api|control)/i', $log));
if ($FALLAS) echo substr($log, 0, 3000);

echo "\n----------------------------------------\nPruebas del Productor del Año: $OK correctas, $FALLAS fallas\n";
exit($FALLAS ? 1 : 0);
