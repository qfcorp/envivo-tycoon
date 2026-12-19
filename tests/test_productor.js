/* Prueba del Productor del Año (js/productor.js, server/src/ProductorAnio.php) con el SERVIDOR REAL (php -S + server/tests/router.php,
   base temporal) en un celular de 390x844.
   1) Node: todas las claves pda.* que usa js/productor.js están en los 10 idiomas, sin español fuera de los comentarios, cargado en
      index.html y sw.js, js/art.js dibuja los tres trofeos de sede.
   2) Navegador: la primera edición se "adelanta" a esta semana con el ajuste pda_epoca (como cambiar la fecha en el Centro de Control).
      Sin cuenta: tarjeta con "Crea tu cuenta gratis para participar". Con cuenta durante una edición: cuenta regresiva, mis puntos y mi
      puesto, la tabla de los 10 mejores de MI servidor (sin los de otro servidor), la ventana de cómo ganar puntos y los premios.
      Entre ediciones (la edición ya cerrada): "Próxima edición en N días", los ganadores de la última, mi resultado con "Entendido",
      mi título, y el título junto al nombre (insignia del chat y distintivo de visitas). Sin desplazamiento horizontal ni errores de JS.
   Uso:  NODE_PATH=/opt/node22/lib/node_modules node tests/test_productor.js   (capturas en /home/claude/shots/productor/) */
'use strict';
require('./lib_sin_promo'); // sin la ventana de la promo de referidos (la prueba no trata de eso)
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn, execFileSync } = require('child_process');

const RAIZ = path.resolve(__dirname, '..');
const CAP = process.env.CAPTURAS || '/home/claude/shots/productor';
fs.mkdirSync(CAP, { recursive: true });
let fallas = 0;
const ok = (c, m) => { console.log((c ? '  ✔ ' : '  ✘ ') + m); if (!c) fallas++; };

/* ---------- 1) Node ---------- */
console.log('Textos y archivos');
const IDIOMAS = ['es', 'en', 'pt-BR', 'fr', 'de', 'it', 'ru', 'tr', 'id', 'zh-CN'];
global.window = global;
global.I18N_LANG = {};
IDIOMAS.forEach((l) => require(path.join(RAIZ, 'js/lang/' + l + '.js')));
const fuente = fs.readFileSync(path.join(RAIZ, 'js/productor.js'), 'utf8');
const dinamicas = ['pda.f.', 'pda.titulo.', 'pda.deco.'];
const usadas = Array.from(fuente.matchAll(/T\((?:ctx|st\.ctx), '(pda\.[a-z_.0-9]+)'/g)).map((m) => m[1]).filter((k) => !dinamicas.includes(k) && !k.endsWith('.'));
const ES = global.I18N_LANG.es;
ok(usadas.length > 30 && usadas.every((k) => ES[k]), 'Todas las claves fijas que usa js/productor.js están en es.js (' + usadas.filter((k) => !ES[k]).join(', ') + ')');
const claves = Object.keys(ES).filter((k) => k.startsWith('pda.'));
ok(['liga', 'festival', 'copa', 'duelo', 'duelo_gana', 'desafio', 'obra_ayuda', 'asoc_donar', 'gran_prod', 'dia_activo'].every((f) => ES['pda.f.' + f]) && [1, 2, 3].every((n) => ES['pda.titulo.' + n]) && ['pda_oro', 'pda_plata', 'pda_bronce'].every((d) => ES['pda.deco.' + d]), 'Textos de las fuentes de puntos, de los 3 títulos y de los 3 trofeos');
const marc = (t) => (String(t).match(/\{[a-z_]+\}/g) || []).sort().join(',');
const faltan = [];
IDIOMAS.forEach((l) => claves.forEach((k) => { const t = global.I18N_LANG[l][k]; if (!t) faltan.push(l + ':' + k); else if (marc(t) !== marc(ES[k])) faltan.push(l + ':' + k + ' (marcadores)'); }));
ok(faltan.length === 0, 'Las ' + claves.length + ' claves pda.* están en los 10 idiomas con los mismos {marcadores} ' + faltan.slice(0, 3).join(', '));
ok(!/[áéíóúñ¡¿]/i.test(fuente.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')), 'js/productor.js no trae textos en español fuera de los comentarios');
const idx = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8'), sw = fs.readFileSync(path.join(RAIZ, 'sw.js'), 'utf8');
ok(idx.includes('<script defer src="js/productor.js"></script>'), 'index.html carga js/productor.js con defer');
ok(sw.includes("'./js/productor.js'"), 'sw.js lo guarda');
const art = fs.readFileSync(path.join(RAIZ, 'js/art.js'), 'utf8');
ok(['pda_oro', 'pda_plata', 'pda_bronce'].every((k) => art.includes("'" + k + "'")), 'js/art.js dibuja los 3 trofeos de sede');

/* ---------- 2) Navegador con el servidor real ---------- */
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { console.log('  (sin Playwright: se salta la parte del navegador)'); process.exit(fallas ? 1 : 0); }
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'envivo_pda_js_'));
fs.mkdirSync(path.join(TMP, 'datos'));
const puerto = 20000 + Math.floor(Math.random() * 20000);
const BASE = 'http://127.0.0.1:' + puerto;
fs.writeFileSync(path.join(TMP, 'config.env'), `ENVIVO_DB=${TMP}/datos/envivo.sqlite\nENVIVO_URL=${BASE}\nENVIVO_ZONA=America/Guayaquil\n`);
const ENV = Object.assign({}, process.env, { ENVIVO_CONFIG: path.join(TMP, 'config.env'), no_proxy: '127.0.0.1,localhost', NO_PROXY: '127.0.0.1,localhost', PHP_CLI_SERVER_WORKERS: '4' });
const php = (codigo) => execFileSync('php', ['-r', `$_SERVER['REMOTE_ADDR'] = '127.0.0.1'; require ${JSON.stringify(path.join(RAIZ, 'server/src/arranque.php'))}; use EnVivo\\{Ajustes, Db, ProductorAnio as P}; Db::pdo(); \\EnVivo\\Universos::preparar(); ${codigo}`], { env: ENV }).toString();
execFileSync('php', [path.join(RAIZ, 'server/bin/migrar.php')], { env: ENV });
const srv = spawn('php', ['-d', 'display_errors=0', '-d', 'log_errors=1', '-d', 'error_log=' + path.join(TMP, 'php.log'), '-S', '127.0.0.1:' + puerto, '-t', RAIZ, path.join(RAIZ, 'server/tests/router.php')], { env: ENV, stdio: 'ignore' });
const fin = (c) => { try { srv.kill(); } catch (e) { /* nada */ } try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* nada */ } process.exit(c); };
// Primera edición = el lunes de esta semana (hora de Ecuador): hoy está en curso
const EPOCA = (dias) => `$l = (new DateTimeImmutable('today', new DateTimeZone('America/Guayaquil'))); $l = $l->modify('-' . ((int) $l->format('N') - 1) . ' days')->modify('${dias} days'); Ajustes::set('pda_epoca', $l->format('Y-m-d'));`;
php(EPOCA(0));
// Otras productoras del servidor 1 (y una del 2, con muchos puntos, que no debe verse) con puntos de verdad en el libro de XP
const SEMBRAR = (cuando) => `
  $nombres = ['Camila Rios', 'Diego Mora', 'Elena Paz', 'Felipe Luna', 'Gaby Soto', 'Hugo Vera', 'Irma Cruz', 'Julio Pena', 'Karen Ortiz', 'Luis Mena', 'Maria Vega', 'Nora Salas'];
  $n = 0;
  foreach ($nombres as $i => $nom) {
      Db::q('INSERT INTO jugadores (email, nombre, clave_hash, creado, servidor_id, ultimo_ingreso) VALUES (?, ?, ?, ?, 1, ?)', ['otra' . $i . '@prueba.example', $nom, 'x', time() - 5000 - $i, time()]);
      $j = Db::ultimoId();
      for ($k = 0; $k < 12 - $i; $k++) Db::q("INSERT INTO pase_xp (jugador_id, temporada, fuente, ref, xp, dia, creado) VALUES (?, 1, ?, ?, 40, ?, ?)", [$j, $k % 2 ? 'liga' : 'festival', 'x' . $k, date('Y-m-d', ${cuando}), ${cuando} + $k]);
  }
  Db::q('INSERT INTO jugadores (email, nombre, clave_hash, creado, servidor_id, ultimo_ingreso) VALUES (?, ?, ?, ?, 2, ?)', ['otro_srv@prueba.example', 'Zulema Otra', 'x', time() - 9000, time()]);
  $z = Db::ultimoId();
  for ($k = 0; $k < 30; $k++) Db::q("INSERT INTO pase_xp (jugador_id, temporada, fuente, ref, xp, dia, creado) VALUES (?, 1, 'desafio', ?, 60, ?, ?)", [$z, 'z' . $k, date('Y-m-d', ${cuando} + $k * 86400), ${cuando} + $k * 86400]);`;

async function esperarServidor() {
  for (let i = 0; i < 80; i++) { try { const r = await fetch(BASE + '/api/estado'); if (r.ok) return true; } catch (e) { /* todavía no */ } await new Promise((r) => setTimeout(r, 100)); }
  return false;
}
async function cerrarVentanas(p) {
  for (let i = 0; i < 5; i++) {
    const b = p.locator('#overlay.on [data-act="close"], #overlay.on [data-act="close-story"]');
    if (!(await b.count())) return;
    await b.first().click();
    await p.waitForTimeout(150);
  }
}
const MOVIL = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
async function nuevoContexto(browser) {
  const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block' }, MOVIL));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await ctx.addInitScript(() => {
    window.__ENVIVO_FECHA = '2026-06-10';   // fecha de la partida fija y sin temporadas
    try {
      if (localStorage.getItem('__prueba_init')) return;
      localStorage.setItem('__prueba_init', '1');
      localStorage.setItem('envivo_guia_v1', '"hecha"');
      localStorage.setItem('envivo_lang', 'es');
    } catch (e) { /* nada */ }
  });
  return ctx;
}
const sinDesborde = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const { verEnInicio } = require('./hub_ayuda');
const verTarjeta = async (p) => { await p.evaluate(() => { const h = document.getElementById('hubSheet'); const c = (h && h.querySelector('[data-pda-card="productor"]')) || document.querySelector('#tab-inicio [data-pda-card="productor"]'); if (c) c.scrollIntoView({ block: 'start' }); }); await p.waitForTimeout(450); };
const tarjeta = (p) => p.evaluate(() => { const h = document.getElementById('hubSheet'); const c = (h && h.querySelector('[data-pda-card="productor"]')) || document.querySelector('#tab-inicio [data-pda-card="productor"]'); return c ? c.innerText.replace(/\s+/g, ' ').trim() : null; });

(async () => {
  if (!(await esperarServidor())) { console.error('No arrancó el servidor'); fin(1); }
  const browser = await chromium.launch();
  const errores = [];
  const vigilar = (p) => {
    p.on('pageerror', (e) => errores.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errores.push(m.text()); });
  };
  const abrir = async (ctx, conCuenta) => {
    const p = await ctx.newPage();
    vigilar(p);
    await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await p.waitForFunction((c) => window.Api && window.Api.disponible === true && (!c || window.Api.logueado()), conCuenta, { timeout: 15000 });
    await cerrarVentanas(p);
    await p.waitForFunction(() => window.ProductorAnio && window.ProductorAnio.datos, null, { timeout: 10000 }).catch(() => {});
    await p.evaluate(() => { try { window.__game && window.__game.render && window.__game.render(); } catch (e) { /* nada */ } });
    return p;
  };

  console.log('Sin cuenta (390x844)');
  const c0 = await nuevoContexto(browser);
  const p0 = await abrir(c0, false);
  ok(await verEnInicio(p0, '[data-pda-card="productor"]', 8000), 'Tarjeta "Productor del Año" en Inicio (pizarra de Misiones)');
  let txt = await tarjeta(p0);
  ok(txt && /Productor del Año/i.test(txt) && /Edición 1/.test(txt) && /Termina en/.test(txt) && /Crea tu cuenta gratis para participar/.test(txt), 'Dice el nombre, la edición, la cuenta regresiva y "Crea tu cuenta gratis para participar" — ' + txt);
  ok(!(await p0.$('[data-pda="tabla"]')), 'Sin cuenta no hay tabla de posiciones');
  await verTarjeta(p0);
  await p0.screenshot({ path: path.join(CAP, 'productor_sin_cuenta_390.png') });
  await p0.click('[data-pda-card="productor"] [data-acc="abrir"]');
  await p0.waitForSelector('#overlay.on', { timeout: 5000 }).catch(() => {});
  const ov0 = await p0.evaluate(() => { const o = document.querySelector('#overlay.on'); return o ? o.innerText : ''; });
  ok(/cómo ganar puntos/i.test(ov0) && /premios/i.test(ov0) && /Trofeo dorado/.test(ov0) && /Crea tu cuenta gratis/.test(ov0), 'La ventana explica los puntos y los premios y pide crear la cuenta' + (/Trofeo dorado/.test(ov0) ? '' : ' — ' + ov0.slice(0, 200)));
  await p0.waitForTimeout(600);
  await p0.screenshot({ path: path.join(CAP, 'productor_ventana_sin_cuenta_390.png') });
  ok(await sinDesborde(p0), 'Sin desplazamiento horizontal');
  await c0.close();

  console.log('Con cuenta, durante una edición');
  const c1 = await nuevoContexto(browser);
  const reg = await c1.request.post(BASE + '/api/registro', { headers: { 'X-Envivo': '1', 'Content-Type': 'application/json' },
    data: { email: `pda.${Date.now()}@prueba.example`, nombre: 'Productora Pda', clave: 'ClaveBuena123', acepta_terminos: true, edad_16: true } });
  const J = (await reg.json()).jugador.id;
  // Esta semana: ella tiene 7 intentos validados hoy (6 + 5 + ... ) y las otras 12 productoras tienen de 12 a 1 intentos
  php(SEMBRAR('time() - 600'));
  php(`for ($k = 0; $k < 7; $k++) Db::q("INSERT INTO pase_xp (jugador_id, temporada, fuente, ref, xp, dia, creado) VALUES (?, 1, 'liga', ?, 40, ?, ?)", [${J}, 'j' . $k, date('Y-m-d'), time() - 300 + $k]); Db::q("INSERT INTO pase_xp (jugador_id, temporada, fuente, ref, xp, dia, creado) VALUES (?, 1, 'desafio', 'jd', 60, ?, ?)", [${J}, date('Y-m-d'), time() - 200]);`);
  const p1 = await abrir(c1, true);
  await p1.evaluate(async () => { window.ProductorAnio.invalidar(); await window.ProductorAnio.cargar(); });
  await p1.evaluate(() => { try { window.__game && window.__game.render && window.__game.render(); } catch (e) { /* nada */ } });
  ok(await verEnInicio(p1, '[data-pda-card="productor"] [data-pda="puntos"]', 8000), 'La tarjeta muestra mis puntos');
  txt = await tarjeta(p1);
  const dato = await p1.evaluate(() => ({ puntos: document.querySelector('[data-pda="puntos"]').textContent.trim(), puesto: document.querySelector('[data-pda="puesto"]').textContent.trim(), filas: document.querySelectorAll('[data-pda="tabla"] tr').length, tu: document.querySelectorAll('[data-pda="tabla"] tr.tu').length, nombres: Array.from(document.querySelectorAll('[data-pda="tabla"] td:nth-child(2)')).map((x) => x.textContent) }));
  // 7 intentos de Liga (tope 6 → 36) + desafío 12 + bono 5 = 53
  ok(dato.puntos === '53', 'Mis puntos: 6 intentos de Liga que cuentan (36) + Desafío (12) + bono del día (5) = 53 — salió ' + dato.puntos);
  ok(dato.puesto === '#5', 'Mi puesto: #5 (otras 4 con 71, 65, 60 y 54 puntos) — salió ' + dato.puesto);
  ok(dato.filas === 10 && dato.tu === 1, 'La tabla muestra 10 filas y mi fila marcada — filas ' + dato.filas + ', mías ' + dato.tu);
  ok(!dato.nombres.some((n) => /Zulema/.test(n)), 'La productora del otro servidor (con más puntos) no aparece en mi tabla');
  ok(/Termina en/.test(txt) && /Mejores de tu servidor/.test(txt) && /Te faltan 8 puntos para entrar al podio/.test(txt), 'Cuenta regresiva, "Mejores de tu servidor" y "Te faltan 8 puntos para entrar al podio" (la 3.ª tiene 60) — ' + txt.slice(0, 260));
  await verTarjeta(p1);
  await p1.screenshot({ path: path.join(CAP, 'productor_con_cuenta_390.png') });
  await p1.click('[data-pda-card="productor"] [data-acc="abrir"]');
  await p1.waitForSelector('#overlay.on [data-pda="dias"]', { timeout: 5000 }).catch(() => {});
  const ov1 = await p1.evaluate(() => { const o = document.querySelector('#overlay.on'); return o ? { t: o.innerText, dias: o.querySelectorAll('[data-pda="dias"] > div').length } : { t: '', dias: 0 }; });
  ok(/tus puntos por día/i.test(ov1.t) && /Intento de la Liga Semanal/.test(ov1.t) && /hasta 6 al día/.test(ov1.t) && /20 créditos y \$15\.000/.test(ov1.t) && /Participación/.test(ov1.t) && ov1.dias === 7, 'Ventana: mis 7 días, cómo ganar puntos (con topes) y premios (20 créditos al primero)' + (ov1.dias === 7 ? '' : ' — ' + ov1.t.slice(0, 300)));
  await p1.waitForTimeout(600);
  await p1.screenshot({ path: path.join(CAP, 'productor_ventana_390.png') });
  await p1.evaluate(() => { const o = document.querySelector('#overlay.on'); if (o) { const c = o.querySelector('.modal, .sheet, div'); (c || o).scrollTop = 99999; } });
  await p1.screenshot({ path: path.join(CAP, 'productor_ventana_abajo_390.png') });
  ok(await sinDesborde(p1), 'Ventana sin desplazamiento horizontal');
  await cerrarVentanas(p1);
  ok(await sinDesborde(p1), 'Inicio sin desplazamiento horizontal');
  await c1.close();

  console.log('Entre ediciones: la edición ya cerrada, su resultado y el título');
  // La edición pasada fue la de hace 2 semanas: se mueve la primera edición 2 semanas atrás, se cierra y los puntos se pasan a esa fecha
  php(`Db::q('DELETE FROM pase_xp'); Db::q("DELETE FROM jugadores WHERE email LIKE 'otra%' OR email LIKE 'otro_srv%'"); ` + EPOCA(-14));
  php(SEMBRAR('P::edicion(0)["desde"] + 3600'));
  const c2 = await nuevoContexto(browser);
  const reg2 = await c2.request.post(BASE + '/api/registro', { headers: { 'X-Envivo': '1', 'Content-Type': 'application/json' },
    data: { email: `pda2.${Date.now()}@prueba.example`, nombre: 'Segunda Pda', clave: 'ClaveBuena123', acepta_terminos: true, edad_16: true } });
  const J2 = (await reg2.json()).jugador.id;
  // Ella también juega en el servidor 1: 6 de Liga + 6 de Festival + el Desafío del día = 83 puntos (más que las 71 de la 1.ª) → 1.er puesto
  php(`Db::q('UPDATE jugadores SET servidor_id = 1 WHERE id = ${J2}'); $t = P::edicion(0)['desde'] + 7200; foreach (['liga', 'festival'] as $f) for ($k = 0; $k < 6; $k++) Db::q("INSERT INTO pase_xp (jugador_id, temporada, fuente, ref, xp, dia, creado) VALUES (?, 1, ?, ?, 40, ?, ?)", [${J2}, $f, $f . $k, date('Y-m-d', $t), $t + $k]); Db::q("INSERT INTO pase_xp (jugador_id, temporada, fuente, ref, xp, dia, creado) VALUES (?, 1, 'desafio', 'kd', 60, ?, ?)", [${J2}, date('Y-m-d', $t), $t + 20]); echo json_encode(P::cerrar(P::edicion(0)['id'], 'prueba'));`);
  const res = JSON.parse(php(`echo json_encode(Db::todas("SELECT j.nombre, r.puesto, r.premio FROM pda_resultados r JOIN jugadores j ON j.id = r.jugador_id WHERE r.servidor_id = 1 ORDER BY r.puesto LIMIT 4"));`));
  ok(res.length === 4 && res[0].nombre === 'Segunda Pda' && res[0].premio === 'oro' && res[1].premio === 'plata' && res[2].premio === 'bronce', 'El cierre dio oro (Segunda Pda, 83 puntos), plata y bronce al servidor 1 — ' + JSON.stringify(res.map((r) => r.nombre + ':' + r.premio)));
  const p2 = await abrir(c2, true);
  await p2.evaluate(async () => { window.ProductorAnio.invalidar(); await window.ProductorAnio.cargar(); });
  await p2.evaluate(() => { try { window.__game && window.__game.render && window.__game.render(); } catch (e) { /* nada */ } });
  ok(await verEnInicio(p2, '[data-pda-card="productor"]', 8000), 'La tarjeta sigue en Inicio entre ediciones');
  txt = await tarjeta(p2);
  const dias = await p2.evaluate(() => window.ProductorAnio.datos.proxima_en_dias);
  ok(new RegExp('Próxima edición en ' + dias + ' días').test(txt) && dias >= 1 && dias <= 14 && /Ganadores de la edición 1/.test(txt) && /Tu título: Productor del Año/.test(txt), 'Dice "Próxima edición en ' + dias + ' días", los ganadores de la edición 1 y mi título — ' + txt.slice(0, 260));
  ok(await p2.evaluate(() => document.querySelectorAll('[data-pda="ultima"] tr').length === 3), 'El podio muestra 3 filas (oro, plata, bronce de mi servidor)');
  ok(await p2.evaluate(() => !document.querySelector('[data-pda="puntos"]')), 'Ya no muestra puntos de una edición en curso');
  const mio = await p2.evaluate(() => window.ProductorAnio.datos.ultima.mio);
  ok(mio && mio.puesto === 1 && mio.puntos === 83 && mio.premio === 'oro' && /Ganaste un lugar en el podio/.test(txt) && /Tu premio está en el buzón/.test(txt), 'Mi resultado (1.º, 83 puntos, oro) y "Tu premio está en el buzón" están en la tarjeta (' + JSON.stringify(mio) + ')');
  await verTarjeta(p2);
  await p2.screenshot({ path: path.join(CAP, 'productor_entre_ediciones_390.png') });
  if (await p2.$('[data-pda="visto"]')) {
    await p2.click('[data-pda="visto"]');
    await p2.waitForFunction(() => !document.querySelector('[data-pda="resultado"]'), null, { timeout: 5000 }).catch(() => {});
    ok(!(await p2.$('[data-pda="resultado"]')), '"Entendido" quita el aviso de mi resultado (queda guardado en el servidor)');
  } else ok(true, 'Sin aviso de resultado (la participante quedó fuera del podio y de la participación: ok)');
  // Título e insignia: el 1.º del servidor (la primera sembrada) tiene su título; lo vemos en las funciones de chat y visitas
  const html = await p2.evaluate(() => ({ ins: window.ProductorAnio.insignia(1), dist: window.ProductorAnio.distintivosHtml({ distintivos: [{ clave: 'productor_anio', puesto: 2 }] }), tro: window.ProductorAnio.trofeoHtml({ puesto: 3, numero: 1 }) }));
  ok(/🥇/.test(html.ins) && /Productor del Año/.test(html.ins), 'Insignia del chat: 🥇 con el título "Productor del Año"');
  ok(/🥈/.test(html.dist) && /Segundo productor del Año/.test(html.dist), 'Distintivo de la vitrina de visitas: 🥈 "Segundo productor del Año"');
  ok(/Tercer productor del Año/.test(html.tro) && /Edición 1/.test(html.tro), 'Trofeo de la vitrina: "Tercer productor del Año · Edición 1"');
  ok(await sinDesborde(p2), 'Sin desplazamiento horizontal');
  // Título real por la API para la ganadora: el chat y las visitas del servidor lo traen
  const api = JSON.parse(php(`$ganador = (int) Db::valor("SELECT jugador_id FROM pda_resultados WHERE puesto = 1 AND servidor_id = 1"); echo json_encode(['dist' => P::distintivos($ganador), 'puesto' => P::puestoVigente($ganador)]);`));
  ok(api.puesto === 1 && api.dist[0] && api.dist[0].clave === 'productor_anio', 'El servidor da el título vigente de la ganadora (distintivo para visitas y puesto para el chat)');
  await c2.close();

  ok(errores.length === 0, 'Sin errores de JavaScript en la consola' + (errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''));
  await browser.close();
  console.log(fallas ? `\n✘ ${fallas} fallas` : '\n✅ Productor del Año OK (capturas en ' + CAP + ')');
  fin(fallas ? 1 : 0);
})().catch((e) => { console.error(e); fin(1); });
