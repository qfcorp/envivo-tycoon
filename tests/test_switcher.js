/* Prueba del minijuego "Switcher en vivo" (js/switcher.js).
   Node: puntos, estrellas, límite diario con cambio de fecha, premios, migración de una partida vieja, sin efecto en intentos.
   Navegador 390x844 (Playwright): se bloquea antes del capítulo 1, se abre después, "cómo se juega", una ronda completa tocando
   (con un corte equivocado y uno tarde), premio, guardado, ronda sin premio, sin desborde horizontal ni errores de JS.
   Capturas en /home/claude/shots/switcher/.
   Uso:  NODE_PATH=/opt/node22/lib/node_modules node tests/test_switcher.js */
'use strict';
const path = require('path');
const fs = require('fs');
const G = require('../js/logic.js');
const SW = require('../js/switcher.js');

const RAIZ = path.resolve(__dirname, '..');
const OUT = '/home/claude/shots/switcher';
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://envivo.test';
let fallas = 0, aciertos = 0;
function bien(c, msg) { if (c) { aciertos++; console.log('✅', msg); } else { fallas++; console.error('❌', msg); } }

function partida(o) {
  const s = G.newGame(11);
  s.chapter = o.chapter === undefined ? 1 : o.chapter; s.stats.events = o.events === undefined ? 12 : o.events; s.stats.earned = o.earned === undefined ? 12 * 600 : o.earned;
  s.day = 5; s.money = 5000; s.rep = 20;
  if (o.switcher) s.switcher = o.switcher;
  return s;
}

/* ---------- Node ---------- */
function nodo() {
  // Textos: los 10 idiomas tienen las mismas claves y los mismos {parámetros}
  const es = SW.TRAD.es, ks = Object.keys(es);
  ['en', 'pt-BR', 'fr', 'de', 'it', 'ru', 'tr', 'id', 'zh-CN'].forEach((c) => {
    const d = SW.TRAD[c];
    const falta = ks.filter((k) => typeof d[k] !== 'string' || !d[k]);
    const sobra = Object.keys(d).filter((k) => !(k in es));
    const ph = (x) => (String(x).match(/\{\w+\}/g) || []).sort().join();
    const malPh = ks.filter((k) => d[k] && ph(d[k]) !== ph(es[k]));
    bien(!falta.length && !sobra.length && !malPh.length, `textos ${c}: ${ks.length} claves${falta.length ? ' faltan ' + falta : ''}${sobra.length ? ' sobran ' + sobra : ''}${malPh.length ? ' parámetros distintos ' + malPh : ''}`);
  });
  // Momentos: cámara perfecta válida, jugadas con texto
  const cams = SW.CAMS;
  bien(Object.keys(SW.MOMENTOS).every((k) => SW.MOMENTOS[k].ok.length === 1 && SW.MOMENTOS[k].ok.concat(SW.MOMENTOS[k].alt).every((c) => cams.includes(c)) && es['m_' + k]), 'cada momento tiene cámara perfecta válida y texto');
  bien(SW.JUGADAS.every((j) => j.cortes.length >= 6 && j.cortes.length <= 10 && j.cortes.every((c) => SW.MOMENTOS[c])), 'las jugadas tienen de 6 a 10 cortes');
  // Puntos
  const a = SW.puntosCorte('ok', 1, 0), b = SW.puntosCorte('ok', 0, 0), c = SW.puntosCorte('ok', 1, 5);
  bien(a.pts === 130 && b.pts === 100 && a.combo === 1, `acierto rápido 130, lento 100 (${a.pts}, ${b.pts})`);
  bien(c.pts === 170 && c.combo === 6, 'el combo suma hasta +40');
  bien(SW.puntosCorte('mal', 1, 4).pts === -40 && SW.puntosCorte('mal', 1, 4).combo === 0, 'cámara equivocada: -40 y se acaba el combo');
  bien(SW.puntosCorte('tarde', 0, 4).pts === -30 && SW.puntosCorte('tarde', 0, 4).combo === 0, 'tarde: -30 y se acaba el combo');
  const alt = SW.puntosCorte('alt', 0.5, 3);
  bien(alt.pts === 45 && alt.combo === 3, 'cámara aceptable: pocos puntos, el combo sigue');
  // Estrellas
  const n = 8, mx = SW.maxPuntos(n);
  let perf = 0, combo = 0; for (let i = 0; i < n; i++) { const x = SW.puntosCorte('ok', 0.6, combo); perf += x.pts; combo = x.combo; }
  bien(SW.estrellas(mx, n) === 5 && SW.estrellas(perf, n) === 5, `perfecto con 60% de tiempo: ${perf}/${mx} = 5 estrellas`);
  bien(SW.estrellas(0, n) === 1 && SW.estrellas(-50, n) === 1, 'cero puntos: 1 estrella');
  bien(SW.estrellas(mx * 0.5, n) === 3 && SW.estrellas(mx * 0.7, n) === 4 && SW.estrellas(mx * 0.3, n) === 2, 'umbrales 30/50/70 % = 2/3/4 estrellas');
  // Premio escalado con el progreso
  const nuevo = partida({ events: 3, earned: 900 }), grande = partida({ events: 80, earned: 80 * 4000 });
  const pn = SW.premioDe(nuevo, 5), pg = SW.premioDe(grande, 5);
  bien(pn.dinero > 0 && pg.dinero > pn.dinero * 5 && pg.dinero <= 4000 * 0.06 + 5, `premio sube con el progreso: ${pn.dinero} → ${pg.dinero} (6 % de un pago típico de 4000 = 240)`);
  bien(SW.premioDe(nuevo, 1).dinero < pn.dinero && SW.premioDe(nuevo, 5).fama === 1 && SW.premioDe(nuevo, 4).fama === 0, 'más estrellas = más dinero; solo 5 estrellas dan +1 de fama');
  bien(Object.keys(SW.premioDe(nuevo, 5)).sort().join() === 'dinero,fama', 'el premio no tiene créditos');
  // Desbloqueo
  bien(!SW.desbloqueado(partida({ chapter: 0 })) && SW.desbloqueado(partida({ chapter: 1 })), 'se abre al pasar el capítulo 1');
  // Límite diario con cambio de fecha
  globalThis.__ENVIVO_FECHA = '2026-12-10';
  const s = partida({}); const m0 = s.money, r0 = s.rep;
  const r1 = SW.cerrarRonda(s, { score: 900, estrellas: 5 });
  bien(r1.premiado && r1.dinero > 0 && r1.fama === 1 && r1.record && s.money === m0 + r1.dinero && s.rep === r0 + 1, `ronda 1 con premio: +${r1.dinero} y +1 de fama (quedan ${r1.quedan})`);
  const r2 = SW.cerrarRonda(s, { score: 400, estrellas: 2 });
  bien(r2.premiado && r2.fama === 0 && !r2.record && s.rep === r0 + 1, 'ronda 2 con premio, sin fama con 2 estrellas, sin récord');
  const r3 = SW.cerrarRonda(s, { score: 700, estrellas: 4 });
  bien(r3.premiado && r3.quedan === 0 && SW.jugadasHoy(s) === 3, 'ronda 3 con premio: ya no quedan');
  const mAntes = s.money, rAntes = s.rep;
  const r4 = SW.cerrarRonda(s, { score: 1000, estrellas: 5 });
  bien(!r4.premiado && r4.dinero === 0 && s.money === mAntes && s.rep === rAntes && s.switcher.mejor === 1000 && s.switcher.total === 4, 'ronda 4 sin premio (ni dinero ni fama), pero guarda el récord');
  globalThis.__ENVIVO_FECHA = '2026-12-10';
  bien(SW.jugadasHoy(s) === 4 && SW.rondasPremioQuedan(s) === 0, 'mismo día: sigue sin premios');
  globalThis.__ENVIVO_FECHA = '2026-12-11';
  bien(SW.jugadasHoy(s) === 0 && SW.rondasPremioQuedan(s) === 3, 'día siguiente: otra vez 3 rondas con premio');
  const r5 = SW.cerrarRonda(s, { score: 500, estrellas: 3 });
  bien(r5.premiado && s.switcher.dia === '2026-12-11' && s.switcher.jugadas === 1, 'la primera ronda del día nuevo paga y cuenta 1');
  globalThis.__ENVIVO_FECHA = '2026-12-09';
  bien(SW.jugadasHoy(s) === 1, 'reloj atrasado: no se regalan rondas (sigue contando el día guardado)');
  SW.cerrarRonda(s, { score: 100, estrellas: 1 }); SW.cerrarRonda(s, { score: 100, estrellas: 1 });
  const mm = s.money; SW.cerrarRonda(s, { score: 100, estrellas: 1 });
  bien(s.money === mm, 'reloj atrasado: tras 3 rondas tampoco paga');
  globalThis.__ENVIVO_FECHA = '2026-12-10';
  // Partida vieja sin s.switcher
  const vieja = JSON.parse(G.serialize(partida({}))); delete vieja.switcher;
  const cargada = G.deserialize(JSON.stringify(vieja));
  bien(cargada && cargada.switcher && cargada.switcher.jugadas === 0 && cargada.switcher.mejor === 0, 'una partida vieja se abre con s.switcher en cero');
  const rara = JSON.parse(G.serialize(partida({}))); rara.switcher = { dia: 5, jugadas: 'x', mejor: -3, total: null, visto: 'sí' };
  const c2 = G.deserialize(JSON.stringify(rara));
  bien(c2 && c2.switcher.dia === '' && c2.switcher.jugadas === 0 && c2.switcher.mejor === 0 && c2.switcher.visto === 1, 'un s.switcher dañado se arregla');
  const guard = G.deserialize(G.serialize(s));
  bien(guard.switcher.total === s.switcher.total && guard.switcher.mejor === s.switcher.mejor, 'se guarda y se carga igual');
  // Intentos en línea
  const it = partida({}); it.intento = true; const jsonAntes = JSON.stringify(it);
  const ri = SW.cerrarRonda(it, { score: 900, estrellas: 5 });
  bien(!ri.premiado && it.money === 5000 && it.rep === 20 && JSON.stringify(it) === jsonAntes && !SW.desbloqueado(it), 's.intento: no se abre, no paga y no cambia nada');
  const it2 = G.newGame(3); it2.day = 1; it2.storyDone = true; it2.stats.events = 100; it2.stats.earned = 0;
  bien(!SW.desbloqueado(it2) && !SW.cerrarRonda(it2, { score: 900, estrellas: 5 }).premiado, 'un estado con forma de intento tampoco');
  // Opciones: siempre 4, con la cámara perfecta, sin repetir
  let rng = (() => { let x = 7; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; })(), okOpc = true;
  Object.keys(SW.MOMENTOS).forEach((k) => { for (let i = 0; i < 20; i++) { const o = SW.opcionesDe(SW.MOMENTOS[k], rng); if (o.length !== 4 || new Set(o).size !== 4 || !o.includes(SW.MOMENTOS[k].ok[0])) okOpc = false; } });
  bien(okOpc, 'cada corte muestra 4 cámaras distintas con la perfecta');
}

/* ---------- Navegador ---------- */
async function abrirPagina(browser, save, fecha, errores) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'es-EC' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errores.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon|fonts\.g|ERR_/.test(m.text())) errores.push('console: ' + m.text()); });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await ctx.route(BASE + '/**', async (route) => {
    const u = new URL(route.request().url());
    const json = (st, d) => route.fulfill({ status: st, contentType: 'application/json', body: JSON.stringify(d) });
    if (u.pathname === '/' || u.pathname === '/index.html') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(RAIZ, 'index.html')) });
    if (u.pathname.startsWith('/api/')) {
      if (u.pathname === '/api/estado') return json(200, { ok: true, tienda: { productos: [], premium: [] }, logueado: false, entregas: [], inventario: [], plux: { disponible: false, ambiente: 'sandbox' } });
      if (u.pathname === '/api/partida') return json(200, { ok: true, datos: null });
      return json(404, { ok: false });
    }
    const f = path.join(RAIZ, decodeURIComponent(u.pathname).replace(/^\//, ''));
    if (f.startsWith(RAIZ) && fs.existsSync(f) && fs.statSync(f).isFile()) {
      const tipo = { '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.json': 'application/json' }[path.extname(f)] || 'application/octet-stream';
      return route.fulfill({ status: 200, contentType: tipo, body: fs.readFileSync(f) });
    }
    return route.fulfill({ status: 404, body: '' });
  });
  await page.addInitScript((sv) => {
    try {
      if (sessionStorage.getItem('__sw_init')) return;
      sessionStorage.setItem('__sw_init', '1');
      localStorage.setItem('envivo_lang', 'es'); localStorage.setItem('envivo_tycoon_save_v1', sv);
      localStorage.setItem('envivo_aviso_cuenta', '3'); localStorage.setItem('envivo_guia_v1', '"hecha"');
      ['bodega', 'personal', 'prep', 'flota', 'sede', 'tienda', 'online'].forEach((k) => localStorage.setItem('envivo_guias_v1_' + k, '1'));
    } catch (e) { /* nada */ }
  }, save);
  await page.goto(BASE + '/?fecha=' + fecha, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.hubcard svg.hub-svg', { timeout: 10000 });
  await page.waitForTimeout(600);
  for (let i = 0; i < 6; i++) { const x = await page.$('#overlay.on [data-act^="close"]') || await page.$('#overlay.on button:has-text("Entendido")'); if (!x) break; await x.click(); await page.waitForTimeout(150); }
  await page.click('nav button[data-tab="inicio"]');
  await page.waitForTimeout(250);
  return { ctx, page };
}
const sinDesborde = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && document.body.scrollWidth <= window.innerWidth + 1
  && (!document.getElementById('sw-panel') || document.getElementById('sw-panel').scrollWidth <= window.innerWidth + 1));
async function abrirCuarto(page) {
  await page.click('.hs[data-hub="misiones"]');
  await page.waitForSelector('#hubSheet', { timeout: 4000 });
  await page.waitForTimeout(300);
}
async function guardado(page) { return page.evaluate(() => { const s = JSON.parse(localStorage.getItem('envivo_tycoon_save_v1')); return { sw: s.switcher, money: s.money, rep: s.rep }; }); }

async function navegador() {
require('./lib_sin_promo'); // sin la ventana de la promo de referidos (la prueba no trata de eso)
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  const errores = [];
  const HOY = '2026-12-19';
  try {
    // 1) Antes del capítulo 1: no aparece
    let a = await abrirPagina(browser, G.serialize(partida({ chapter: 0, events: 1 })), HOY, errores);
    await abrirCuarto(a.page);
    bien(await a.page.$('[data-switcher="tarjeta"]') === null, 'capítulo 0: la tarjeta no aparece');
    bien(await a.page.evaluate(() => !window.Switcher.abrir({ S: () => JSON.parse(localStorage.getItem('envivo_tycoon_save_v1')) })), 'capítulo 0: abrir() no hace nada');
    await a.ctx.close();

    // 2) Después del capítulo 1: tarjeta, intro, ronda completa
    a = await abrirPagina(browser, G.serialize(partida({})), HOY, errores);
    const page = a.page;
    await abrirCuarto(page);
    bien(await page.$('[data-switcher="tarjeta"]') !== null, 'después del capítulo 1: la tarjeta aparece en el cuarto de misiones');
    await page.evaluate(() => document.querySelector('[data-switcher="tarjeta"]').scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(OUT, '01_tarjeta.png') });
    const antes = await guardado(page);
    await page.click('[data-switcher="tarjeta"] [data-acc="abrir"]');
    await page.waitForSelector('#sw-panel:not([hidden])');
    bien(await page.evaluate(() => /¿Cómo se juega\?/.test(document.getElementById('sw-panel').textContent)), 'la primera vez sale "cómo se juega"');
    const ancho = await page.evaluate(() => document.getElementById('sw-panel').getBoundingClientRect().width);
    bien(ancho >= 389 && await sinDesborde(page), 'el panel ocupa toda la pantalla, sin desborde horizontal');
    await page.screenshot({ path: path.join(OUT, '02_como_se_juega.png') });
    await page.click('[data-sw="entendido"]');
    bien(await page.evaluate(() => /Rondas con premio hoy: 0 de 3/.test(document.getElementById('sw-panel').textContent)), 'menú: rondas con premio hoy 0 de 3');
    await page.screenshot({ path: path.join(OUT, '03_menu.png') });
    bien((await guardado(page)).sw.visto === 1, 'quedó guardado que ya vio "cómo se juega"');
    // x cierra y al abrir de nuevo va directo al menú
    await page.click('[data-sw="cerrar"]');
    bien(await page.evaluate(() => document.getElementById('sw-panel').hidden), 'la ✕ cierra');
    await page.click('[data-switcher="tarjeta"] [data-acc="abrir"]');
    bien(await page.evaluate(() => /Rondas con premio hoy/.test(document.getElementById('sw-panel').textContent)), 'la segunda vez abre directo en el menú');
    // tamaños de toque
    const tam = await page.evaluate(() => [...document.querySelectorAll('#sw-panel button')].map((b) => { const r = b.getBoundingClientRect(); return Math.min(r.width, r.height); }));
    bien(tam.every((x) => x >= 44), 'botones del menú de al menos 44 px');
    await page.evaluate(() => { window.Switcher.semilla(5); });
    await page.click('[data-sw="jugar"]');
    await page.waitForSelector('#sw-tiles .sw-tile');
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT, '04_juego_inicio.png') });
    const tiles = await page.evaluate(() => [...document.querySelectorAll('#sw-tiles .sw-tile')].map((b) => { const r = b.getBoundingClientRect(); return { w: r.width, h: r.height, b: r.bottom }; }));
    bien(tiles.length === 4 && tiles.every((x) => x.w >= 44 && x.h >= 44 && x.b <= 844), 'cuatro cámaras, todas grandes y dentro de la pantalla');
    bien(await sinDesborde(page), 'durante el juego no hay desborde horizontal');
    const n = (await page.evaluate(() => window.Switcher.actual())).n;
    let capturas = 0;
    for (let i = 0; i < n; i++) {
      await page.waitForFunction((k) => { const a = window.Switcher.actual(); return a && a.i === k && a.estado === 'espera'; }, i, { timeout: 8000 });
      const cur = await page.evaluate(() => window.Switcher.actual());
      if (i === 3) { await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, '05_juego_corte4.png') }); }
      if (i === 1) {
        // equivocarse a propósito
        const mala = cur.opciones.find((c) => !cur.ok.includes(c) && !cur.alt.includes(c));
        await page.click(`#sw-tiles [data-cam="${mala}"]`);
        await page.waitForTimeout(250);
        bien(await page.evaluate(() => /Cámara equivocada/.test(document.getElementById('sw-fb').textContent)), 'corte equivocado: avisa cuál iba');
        await page.screenshot({ path: path.join(OUT, '06_juego_error.png') });
        continue;
      }
      if (i === 2) {
        // dejar pasar el tiempo
        await page.waitForFunction(() => /Tarde/.test(document.getElementById('sw-fb').textContent), null, { timeout: 8000 });
        await page.screenshot({ path: path.join(OUT, '07_juego_tarde.png') });
        continue;
      }
      await page.click(`#sw-tiles [data-cam="${cur.ok[0]}"]`);
      await page.waitForTimeout(200);
      if (i === 0) { bien(await page.evaluate(() => /Corte perfecto/.test(document.getElementById('sw-fb').textContent)), 'corte correcto: "¡Corte perfecto!"'); await page.screenshot({ path: path.join(OUT, '08_juego_acierto.png') }); }
      if (i === 5 && !capturas++) await page.screenshot({ path: path.join(OUT, '09_juego_corte6.png') });
      bien(await sinDesborde(page), `corte ${i + 1}: sin desborde`) || 0;
    }
    await page.waitForSelector('.sw-fin', { timeout: 6000 });
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT, '10_fin.png') });
    const fin = await page.evaluate(() => document.getElementById('sw-panel').textContent);
    bien(/Fin de la transmisión/.test(fin) && /puntos/.test(fin) && /Premio:/.test(fin), 'pantalla final con puntos, estrellas y premio');
    bien(await sinDesborde(page), 'pantalla final sin desborde');
    const despues = await guardado(page);
    bien(despues.money > antes.money && despues.sw.jugadas === 1 && despues.sw.total === 1 && despues.sw.mejor > 0 && despues.sw.dia === HOY, `premio guardado en la partida: $${antes.money} → $${despues.money}, s.switcher = ${JSON.stringify(despues.sw)}`);
    bien(despues.rep === antes.rep, 'con menos de 5 estrellas no sube la fama');
    await page.click('[data-sw="menu"]');
    bien(await page.evaluate(() => /Rondas con premio hoy: 1 de 3/.test(document.getElementById('sw-panel').textContent) && /Mejor: [1-9]/.test(document.getElementById('sw-panel').textContent)), 'menú: 1 de 3 y mejor puntaje');
    // sigue ahí después de recargar
    await page.click('[data-sw="cerrar"]');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.hubcard svg.hub-svg');
    await page.waitForTimeout(500);
    const rec = await guardado(page);
    bien(rec.sw.jugadas === 1 && rec.money === despues.money, 'al recargar sigue guardado');
    await a.ctx.close();

    // 3) Ya usó sus 3 rondas hoy: juega sin premio. Una ronda rápida acertando todo = 5 estrellas
    a = await abrirPagina(browser, G.serialize(partida({ switcher: { dia: HOY, jugadas: 3, mejor: 500, total: 9, visto: 1 } })), HOY, errores);
    const p2 = a.page;
    await abrirCuarto(p2);
    await p2.click('[data-switcher="tarjeta"] [data-acc="abrir"]');
    bien(await p2.evaluate(() => /Rondas con premio hoy: 3 de 3/.test(document.getElementById('sw-panel').textContent) && /por diversión/.test(document.getElementById('sw-panel').textContent)), 'menú: 3 de 3 y "juega por diversión"');
    await p2.screenshot({ path: path.join(OUT, '11_menu_sin_premio.png') });
    const a0 = await guardado(p2);
    await p2.evaluate(() => { window.Switcher.AJUSTE.pasoMs = 350; window.Switcher.semilla(9); });
    await p2.click('[data-sw="jugar"]');
    const n2 = (await p2.evaluate(() => window.Switcher.actual())).n;
    for (let i = 0; i < n2; i++) {
      await p2.waitForFunction((k) => { const a = window.Switcher.actual(); return a && a.i === k && a.estado === 'espera'; }, i, { timeout: 8000 });
      await p2.waitForTimeout(150);
      const cur = await p2.evaluate(() => window.Switcher.actual());
      await p2.click(`#sw-tiles [data-cam="${cur.ok[0]}"]`);
    }
    await p2.waitForSelector('.sw-fin', { timeout: 6000 });
    await p2.waitForTimeout(900);
    await p2.screenshot({ path: path.join(OUT, '12_fin_sin_premio.png') });
    const a1 = await guardado(p2);
    bien(/por diversión/.test(await p2.evaluate(() => document.getElementById('sw-panel').textContent)), 'ronda 4: dice que fue por diversión');
    bien(a1.money === a0.money && a1.rep === a0.rep && a1.sw.jugadas === 4 && a1.sw.total === 10, 'ronda 4: sin dinero ni fama, pero cuenta la ronda');
    const est = await p2.evaluate(() => document.querySelectorAll('.sw-estrellas b.on').length);
    bien(est >= 4, `acertando todo salen ${est} estrellas`);
    // otro día: vuelven los premios
    await p2.click('[data-sw="cerrar"]');
    await p2.evaluate(() => { window.__ENVIVO_FECHA = '2026-12-20'; });
    await p2.click('.hubcard .hs[data-hub="misiones"]').catch(() => {});
    await p2.evaluate(() => window.Switcher.abrir({ S: () => JSON.parse(localStorage.getItem('envivo_tycoon_save_v1')), save() {}, snd: null }));
    bien(await p2.evaluate(() => /Rondas con premio hoy: 0 de 3/.test(document.getElementById('sw-panel').textContent)), 'al día siguiente: otra vez 0 de 3');
    await a.ctx.close();

    // 4) Reducir movimiento: sin animaciones y sigue jugable
    const ctxRM = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const pr = await ctxRM.newPage();
    await pr.setContent('<html><body></body></html>');
    await pr.addScriptTag({ path: path.join(RAIZ, 'js/datos.js') }); await pr.addScriptTag({ path: path.join(RAIZ, 'js/logic.js') }); await pr.addScriptTag({ path: path.join(RAIZ, 'js/switcher.js') });
    const rm = await pr.evaluate(() => {
      const s = window.Game.newGame(3); s.chapter = 1; s.switcher.visto = 1;
      window.Switcher.abrir({ S: () => s, save() {}, render() {}, snd: null });
      document.querySelector('[data-sw="jugar"]').click();
      const j = document.querySelector('#sw-mon .sw-j');
      return getComputedStyle(j).animationName;
    });
    bien(rm === 'none', 'con reducir movimiento los jugadores no se animan');
    await ctxRM.close();
  } finally {
    await browser.close();
  }
  bien(errores.length === 0, 'sin errores de JS en la página' + (errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''));
}

(async () => {
  nodo();
  await navegador();
  console.log(`\n${fallas ? '❌' : '✅'} Switcher: ${aciertos} bien, ${fallas} fallas (capturas en ${OUT})`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
