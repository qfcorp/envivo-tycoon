<?php
declare(strict_types=1);

// Pestaña "Productor" del Centro de Control (src/ProductorAnio.php, server/INTEGRAR_PRODUCTOR.md):
// encender/apagar el Productor del Año, ver la edición en curso (o la próxima), las posiciones de cada servidor,
// las ediciones ya cerradas y cerrar a mano una edición que ya terminó. Todo por POST con CSRF;
// ProductorAnio::guardar y ::cerrar dejan línea de auditoría (accion "productor_anio" / "productor_cierre").
defined('ENVIVO_CONTROL') || exit;

use EnVivo\{ProductorAnio as PDA, Fallo};

function cc_pda_rango(array $e): string { return date('d/m/Y', $e['desde']) . ' – ' . date('d/m/Y', $e['hasta']); }

function cc_t_productor(): string
{
    PDA::preparar();
    $c = PDA::config();
    $t = PDA::ahora();
    $v = PDA::ventanas($t);
    $h = '<section class="panel" id="panel-productor"><h1>Productor del Año</h1>'
       . '<p class="tenue">Competencia entre las productoras de cada servidor: una edición de ' . PDA::DURACION_DIAS . ' días cada ' . PDA::CICLO_DIAS . ' días (de lunes a domingo, hora de Ecuador). '
       . 'Los puntos salen solo de lo que el servidor ya validó (intentos en línea, duelos ganados, Gran Producción), con tope de ' . PDA::TOPE_DIA . ' puntos por día. '
       . 'Al terminar, el podio de cada servidor (puestos 1 a 3, desde ' . PDA::MIN_PODIO . ' puntos) recibe título, trofeo de sede y premio en el buzón; '
       . 'todos los que llegan a ' . PDA::MIN_PARTICIPAR . ' puntos reciben un premio de participación.</p>';
    $h .= cc_form('productor_general', [], 'form form-producto', '¿Guardar el estado del Productor del Año?')
        . '<label class="check"><input type="checkbox" name="activo" value="1"' . ($c['activo'] ? ' checked' : '') . '> Productor del Año encendido (apagado: sin tarjeta en el juego y sin cierre)</label>'
        . '<label>Primera edición (lunes, AAAA-MM-DD; vacío = ' . e(PDA::EPOCA) . ')<input type="date" name="epoca" value="' . e(trim(\EnVivo\Ajustes::get('pda_epoca', ''))) . '"></label>'
        . '<p class="tenue">Cambiar la fecha mueve todas las ediciones (la edición 1 es esa semana, la 2 es 4 semanas después, y así). No cambia las que ya se cerraron.</p>'
        . '<div class="botones"><button class="btn" type="submit">Guardar</button></div></form></section>';

    // ---- edición en curso (o la próxima) y posiciones
    $ed = $v['actual'];
    $h .= '<section class="panel" id="panel-productor-curso"><h2>' . ($ed ? 'Edición en curso' : 'Próxima edición') . '</h2>';
    $e = $ed ?? $v['proxima'];
    $h .= '<div class="kpis">' . cc_tarjeta('Edición', '#' . (int) $e['numero'], cc_pda_rango($e), 'kpi-pda-edicion')
        . cc_tarjeta('Estado', $c['activo'] ? ($ed ? 'EN CURSO' : 'programada') : 'APAGADO', $ed ? 'termina ' . date('d/m H:i', $e['hasta'] + 1) : 'empieza ' . date('d/m H:i', $e['desde']), 'kpi-pda-estado') . '</div>';
    if ($ed) {
        $pos = PDA::posiciones($ed);
        if (!$pos) $h .= '<p class="tenue">Todavía nadie tiene puntos.</p>';
        foreach ($pos as $s) {
            $h .= '<h3>' . e($s['servidor']) . ' <span class="tenue">· ' . cc_num($s['participantes']) . ' con puntos</span></h3>'
                . cc_tabla(['Puesto', 'Productora', 'Puntos'], array_map(fn($f) => [(int) $f['puesto'], e($f['nombre']), cc_num($f['puntos'])], $s['top']), 'Sin puntos.', 'tabla-pda-posiciones');
        }
    }
    // ---- cierre a mano de lo que ya terminó y no se cerró
    $pend = PDA::pendientes();
    $h .= '<h3>Cierre</h3>';
    if (!$pend) $h .= '<p class="tenue">No hay ediciones terminadas por cerrar. (La tarea programada cierra sola cada 15 minutos.)</p>';
    foreach ($pend as $p)
        $h .= '<p>Edición #' . (int) $p['numero'] . ' (' . e(cc_pda_rango($p)) . ') ya terminó y no se ha cerrado. '
            . cc_boton('productor_cerrar', ['id' => $p['id']], 'Cerrar ahora y repartir premios', 'btn btn-chico', '¿Cerrar la edición ' . $p['numero'] . ' y mandar los premios por el buzón? Se hace una sola vez.') . '</p>';
    $h .= '</section>';

    // ---- ediciones cerradas
    $h .= '<section class="panel" id="panel-productor-cerradas"><h2>Ediciones cerradas</h2>';
    $filas = [];
    foreach (PDA::cerradas(6) as $x) {
        $gan = implode('<br>', array_map(fn($g) => e($g['servidor']) . ': ' . (int) $g['puesto'] . '.º ' . e($g['nombre']) . ' (' . cc_num($g['puntos']) . ')', array_filter($x['ganadores'], fn($g) => $g['puesto'] === 1)));
        $filas[] = ['#' . $x['numero'], e(cc_pda_rango($x)), cc_fecha($x['cerrada']) . ' · ' . e($x['quien']), cc_num($x['participantes']), cc_num($x['podio']), $gan ?: '—'];
    }
    $h .= cc_tabla(['Edición', 'Fechas', 'Cerrada', 'Participantes', 'En el podio', 'Ganadores (1.er puesto)'], $filas, 'Todavía no se cerró ninguna edición.', 'tabla-pda-cerradas') . '</section>';
    return $h;
}

function cc_a_productor(string $accion, string $q): string
{
    switch ($accion) {
        case 'productor_general':
            $c = PDA::guardar(['activo' => cc_post('activo') === '1', 'epoca' => cc_post('epoca')], $q);
            return 'Productor del Año: ' . ($c['activo'] ? 'encendido' : 'APAGADO') . ', primera edición ' . date('d/m/Y', PDA::epoca()) . '.';
        case 'productor_cerrar':
            $r = PDA::cerrar(cc_post('id'), $q);
            return $r['ya'] ? 'Esa edición ya estaba cerrada.' : 'Edición ' . $r['edicion'] . ' cerrada: ' . $r['participantes'] . ' participantes, ' . $r['podio'] . ' en el podio.';
    }
    throw new Fallo('Acción desconocida.', 400);
}
