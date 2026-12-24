<?php
// SOLO PRUEBAS: lo incluye pruebas.php después de pruebas_tienda_cuenta.php (usa sus ayudas: $pagador, $darCreditos, $canjear, $multi; $accion es de pruebas_tienda_cuenta.php).
// Pase de cambio ($4, un solo cambio) y cambios equipo por equipo (server/MERCADO.md).
if (PHP_SAPI !== 'cli' || !isset($pagador)) { http_response_code(404); exit; }
$encender = fn(int $si) => $exec("INSERT INTO productos_ajustes (producto, precio, creditos, activo, actualizado) VALUES ('pase_cambio', 4, 0, ?, ?) ON CONFLICT (producto) DO UPDATE SET activo = excluded.activo", [$si, time()]);
$pases = fn(int $j) => array_column(Db_todas($pdo, 'SELECT estado FROM pases_cambio WHERE jugador_id = ? ORDER BY compra_id', [$j]), 'estado');
$dueno = fn(int $inv) => (int) $val('SELECT jugador_id FROM inventario WHERE id = ?', [$inv]);

titulo('Pase de cambio: apagado hasta que el dueño lo encienda');
[$ana, $JANA] = $pagador('Ana Ofrece');
[$beto, $JBETO] = $pagador('Beto Recibe');
foreach ([$JANA, $JBETO] as $j) $darCreditos($j, 10000);
$inv = fn(Nav $n, string $item) => (int) ($canjear($n, $item)['item']['id'] ?? 0);
$grua = $inv($ana, 'grua'); $dron = $inv($beto, 'dron4k'); $lluvia = $inv($beto, 'ex_lluvia'); $dron2 = $inv($beto, 'dron4k');
$e = $beto->apiGet('/api/estado');
check('Apagado: no sale en la tienda ni en estado.mercado', [false, false], [in_array('pase_cambio', array_column($e['tienda']['productos'], 'id'), true), isset($e['mercado']['pase'])]);
$r = $beto->api('/api/orden', ['producto' => 'pase_cambio']);
check('Apagado: no se puede comprar (409)', [409, 'producto_inactivo'], [$beto->http, $r['codigo'] ?? null]);
$r = $ana->api('/api/mercado/publicar', ['inventario_id' => $grua, 'busca' => ['dron4k']]);
check('Apagado: no se publican cambios (409)', [409, 'cambio_no_disponible'], [$ana->http, $r['codigo'] ?? null]);

titulo('Pase de cambio: encendido');
$encender(1);
$e = $beto->apiGet('/api/estado');
check('estado.mercado.pase: $4 y 0 pases', ['producto' => 'pase_cambio', 'precio' => 4, 'tengo' => 0], $e['mercado']['pase'] ?? null);
foreach (['vacío' => [], 'texto' => 'dron4k', 'no existe' => ['nave'], 'vale mucho menos' => ['ex_lluvia'], 'más de 5' => ['dron4k', 'unidad_movil', 'generador', 'ex_audio', 'ex_soporte', 'ex_encoder'], 'aún no sale' => ['nv_unidad_4k']] as $k => $malo) {
    $r = $ana->api('/api/mercado/publicar', ['inventario_id' => $grua, 'busca' => $malo]);
    check("Pedir a cambio ($k) -> 400", [400, 'busca_invalida'], [$ana->http, $r['codigo'] ?? null]);
}
$r = $beto->api('/api/mercado/publicar', ['inventario_id' => $grua, 'busca' => ['dron4k']]);
check('Publicar el equipo de otro -> 404', 404, $beto->http);
$r = $ana->api('/api/mercado/publicar', ['inventario_id' => $grua, 'busca' => ['dron4k', 'unidad_movil']]);
$pub = (int) ($r['publicacion']['id'] ?? 0);
check('Ana ofrece su grúa por un dron o una móvil (sin pase): sale de su bodega', [200, ['dron4k', 'unidad_movil'], 'publicado'], [$ana->http, $r['publicacion']['busca'] ?? null, $val('SELECT estado FROM inventario WHERE id = ?', [$grua])]);
$m = $beto->apiGet('/api/mercado?item=grua');
check('Beto la ve con lo que busca; no cuenta como precio publicado', [['dron4k', 'unidad_movil'], null], [array_column($m['publicaciones'], 'busca', 'id')[$pub] ?? null, $m['precios']['grua']['minimo_publicado']]);
check('…y qué se puede pedir por una grúa: dron sí, cobertor de lluvia no', [true, false], [in_array('dron4k', $m['aceptables']['grua'], true), in_array('ex_lluvia', $m['aceptables']['grua'], true)]);
$r = $beto->api('/api/mercado/cambiar', ['publicacion_id' => $pub, 'inventario_id' => $dron]);
check('Sin pase -> 402 y nada cambia de dueño', [402, 'pase_requerido', $JANA, $JBETO], [$beto->http, $r['codigo'] ?? null, $dueno($grua), $dueno($dron)]);

$orden = $ordenar($beto, 'pase_cambio');
$r = $pagar($beto, $orden, '4540639936908783');
check('Beto paga el pase ($4,00) -> 1 pase libre', ['success', 4.0, ['libre']], [$r['status'] ?? null, (float) $val("SELECT total FROM compras WHERE jugador_id = ? AND producto = 'pase_cambio'", [$JBETO]), $pases($JBETO)]);
$r = $beto->api('/api/mercado/cambiar', ['publicacion_id' => $pub, 'inventario_id' => $lluvia]);
check('Ofrecer algo que Ana no busca -> 409, el pase sigue libre', [409, 'equipo_no_aceptado', ['libre']], [$beto->http, $r['codigo'] ?? null, $pases($JBETO)]);
$r = $beto->api('/api/mercado/cambiar', ['publicacion_id' => $pub, 'inventario_id' => $grua]);
check('Ofrecer un equipo ajeno -> 404', 404, $beto->http);
$r = $beto->api('/api/mercado/comprar', ['publicacion_id' => $pub]);
check('Comprar por créditos algo que se cambia -> 409, sin gastar el pase', [409, 'equipo_no_aceptado', ['libre']], [$beto->http, $r['codigo'] ?? null, $pases($JBETO)]);
$sa = $saldo($JANA); $sb = $saldo($JBETO);
$r = $beto->api('/api/mercado/cambiar', ['publicacion_id' => $pub, 'inventario_id' => $dron]);
check('Cambio: la grúa es de Beto, el dron es de Ana, los dos en bodega', [200, $grua, $JBETO, $JANA, 'bodega', 'bodega'], [$beto->http, $r['item']['id'] ?? null, $dueno($grua), $dueno($dron), $val('SELECT estado FROM inventario WHERE id = ?', [$grua]), $val('SELECT estado FROM inventario WHERE id = ?', [$dron])]);
check('…se gastó 1 pase y nadie movió créditos', [['usado'], $sa, $sb, 0], [$pases($JBETO), $saldo($JANA), $saldo($JBETO), (int) $val('SELECT COUNT(*) FROM mercado_retenciones WHERE publicacion_id = ?', [$pub])]);
$r = $beto->api('/api/mercado/cambiar', ['publicacion_id' => $pub, 'inventario_id' => $dron2]);
check('Un pase sirve para UN solo cambio: el siguiente pide otro', [402, 'pase_requerido'], [$beto->http, $r['codigo'] ?? null]);

titulo('Pase de cambio: comprar con créditos también lo gasta');
$gen = $inv($ana, 'generador');
$pubG = (int) $ana->api('/api/mercado/publicar', ['inventario_id' => $gen, 'precio' => 300])['publicacion']['id'];
$r = $beto->api('/api/mercado/comprar', ['publicacion_id' => $pubG]);
check('Con créditos pero sin pase -> 402, sin cobrar', [402, 'pase_requerido', $sb], [$beto->http, $r['codigo'] ?? null, $saldo($JBETO)]);
$pagar($beto, $ordenar($beto, 'pase_cambio'), '4540639936908783');
$pagar($beto, $ordenar($beto, 'pase_cambio'), '4540639936908783');
$r = $beto->api('/api/mercado/comprar', ['publicacion_id' => $pubG]);
check('Con pase: compra, -300 créditos y un pase menos', [200, $sb - 300, ['usado', 'usado', 'libre']], [$beto->http, $saldo($JBETO), $pases($JBETO)]);

titulo('Pase de cambio: dos toques a la vez, retirar y reembolso');
$g1 = $inv($ana, 'grua'); $g2 = $inv($ana, 'grua');
$p1 = (int) $ana->api('/api/mercado/publicar', ['inventario_id' => $g1, 'busca' => ['dron4k']])['publicacion']['id'];
$p2 = (int) $ana->api('/api/mercado/publicar', ['inventario_id' => $g2, 'busca' => ['dron4k']])['publicacion']['id'];
$dron3 = $inv($beto, 'dron4k');
$tok = $beto->token();
$rs = $multi([[$tok, '/api/mercado/cambiar', ['publicacion_id' => $p1, 'inventario_id' => $dron2]], [$tok, '/api/mercado/cambiar', ['publicacion_id' => $p2, 'inventario_id' => $dron3]]]);
$cod = array_column($rs, 0); sort($cod);
check('Dos cambios a la vez con un solo pase -> solo uno sale', [[200, 402], ['usado', 'usado', 'usado']], [$cod, $pases($JBETO)]);
$queda = (int) $val("SELECT id FROM mercado_publicaciones WHERE id IN (?, ?) AND estado = 'activa'", [$p1, $p2]);
$ana->api('/api/mercado/retirar', ['publicacion_id' => $queda]);
check('Ana retira la que queda: vuelve a su bodega', [200, 'bodega'], [$ana->http, $val('SELECT i.estado FROM inventario i JOIN mercado_publicaciones p ON p.inventario_id = i.id WHERE p.id = ?', [$queda])]);
$pagar($ana, $ordenar($ana, 'pase_cambio'), '4540639936908783');
$cid = (int) $val("SELECT id FROM compras WHERE jugador_id = ? AND producto = 'pase_cambio'", [$JANA]);
$r = $accion('revertir', ['compra' => $cid, 'tipo' => 'reembolso', 'motivo' => 'prueba']);
check('Reembolso de un pase sin usar: se quita', [true, ['revertido']], [$r['ok'], $pases($JANA)]);
$cid = (int) $val("SELECT MIN(id) FROM compras WHERE jugador_id = ? AND producto = 'pase_cambio'", [$JBETO]);
$r = $accion('revertir', ['compra' => $cid, 'tipo' => 'reembolso', 'motivo' => 'prueba']);
check('Reembolso de un pase ya usado: queda un aviso', [true, 1], [$r['ok'], (int) $val("SELECT COUNT(*) FROM avisos WHERE tipo = 'pase_cambio_usado' AND compra_id = ?", [$cid])]);

titulo('Pase de cambio: devoluciones con otro pase guardado y equipos recién comprados');
[$caro, $JCARO] = $pagador('Caro Compra');
[$dani, $JDANI] = $pagador('Dani Vende');
$darCreditos($JDANI, 5000);
$darCreditos($JCARO, 5000);
$pagar($caro, $ordenar($caro, 'pase_cambio'), '4540639936908783');
$pagar($caro, $ordenar($caro, 'pase_cambio'), '4540639936908783');
$pagar($caro, $ordenar($caro, 'pase_cambio'), '4540639936908783');
$g3 = $inv($dani, 'grua'); $g4 = $inv($dani, 'grua');
$p3 = (int) $dani->api('/api/mercado/publicar', ['inventario_id' => $g3, 'precio' => 300])['publicacion']['id'];
$p4 = (int) $dani->api('/api/mercado/publicar', ['inventario_id' => $g4, 'busca' => ['grua', 'dron4k']])['publicacion']['id'];
$caro->api('/api/mercado/comprar', ['publicacion_id' => $p3]);
$r = $caro->api('/api/mercado/cambiar', ['publicacion_id' => $p4, 'inventario_id' => $g3]);
check('Comprado con créditos aún retenidos: no se entrega en un cambio (409) y el pase sigue', [409, 'equipo_reciente', $JCARO, ['usado', 'libre', 'libre']], [$caro->http, $r['codigo'] ?? null, $dueno($g3), $pases($JCARO)]);
$r = $caro->api('/api/mercado/publicar', ['inventario_id' => $g3, 'busca' => ['dron4k']]);
check('…ni se ofrece a cambio', [409, 'equipo_reciente'], [$caro->http, $r['codigo'] ?? null]);
$exec("UPDATE mercado_retenciones SET libera = ? WHERE publicacion_id = ?", [time() - 5, $p3]);
$r = $caro->api('/api/mercado/cambiar', ['publicacion_id' => $p4, 'inventario_id' => $g3]);
check('Pasados los 7 días sí se cambia', [200, $JCARO, $JDANI], [$caro->http, $dueno($g4), $dueno($g3)]);
$pagar($caro, $ordenar($caro, 'inicio'), '4540639936908783');
$cam = (int) $val("SELECT id FROM inventario WHERE jugador_id = ? AND item = 'cam_pro'", [$JCARO]);
$acepta = array_slice($caro->apiGet('/api/mercado')['aceptables']['cam_pro'] ?? [], 0, 1);
$r = $caro->api('/api/mercado/publicar', ['inventario_id' => $cam, 'busca' => $acepta]);
check('La cámara del Paquete de inicio recién pagado tampoco se cambia', [true, 409, 'equipo_reciente'], [$cam > 0, $caro->http, $r['codigo'] ?? null]);
$cid = (int) $val("SELECT MIN(id) FROM compras WHERE jugador_id = ? AND producto = 'pase_cambio'", [$JCARO]);
$accion('revertir', ['compra' => $cid, 'tipo' => 'reembolso', 'motivo' => 'prueba']);
check('Reembolso de un pase usado con otro guardado: se quita el guardado (no queda un cambio gratis)', [['revertido', 'usado', 'usado'], 0], [$pases($JCARO), (int) $val("SELECT COUNT(*) FROM avisos WHERE tipo = 'pase_cambio_usado' AND compra_id = ?", [$cid])]);
$exec("DELETE FROM productos_ajustes WHERE producto = 'pase_cambio'");
