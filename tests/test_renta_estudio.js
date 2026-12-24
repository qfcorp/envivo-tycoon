/* Prueba de "Renta tu estudio" (js/renta_estudio.js).
   Node: textos en 10 idiomas, cuándo se abre, elección de equipos y motivos de lo que falta, equipos bloqueados (eventos, venta,
   reciclaje), cobro, desgaste, garantía, cupos, vencimientos, partidas viejas o dañadas, sin efecto en intentos en línea.
   Navegador 390x844 (Playwright): acceso en Inicio, franja en Clientes, lista, pedido, paquetes, cambiar, rentar, preparación y bodega,
   pasar los días y cobrar, lo que falta → tienda, 9 idiomas sin desborde, sin errores de JS. Capturas en /home/claude/shots/renta/.
   Uso:  NODE_PATH=/opt/node22/lib/node_modules node tests/test_renta_estudio.js */
'use strict';
const path = require('path');
const fs = require('fs');
const G = require('../js/logic.js');
const Sede = require('../js/sede.js');
const RE = require('../js/renta_estudio.js');
const RAIZ = path.resolve(__dirname, '..');
const OUT = '/home/claude/shots/renta';
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://envivo.test';
let fallas = 0, aciertos = 0;
function bien(c, msg) { if (c) { aciertos++; console.log('✅', msg); } else { fallas++; console.error('❌', msg); } }

const eq = (s, type, condition) => { s.idc = (s.idc || 0) + 1; const e = { id: s.idc, type, condition: condition === undefined ? 95 : condition }; s.equip.push(e); return e; };
const KIT = ['cam_basic', 'cam_pro', 'cam_cine', 'cam_cine', 'mics', 'mic_shur_sm59', 'audio_basic', 'audio_pro', 'switch_basic', 'sw_vmax_pro_pc', 'encoder', 'router4g', 'sop_tripode_basico', 'sop_manfrotti_504x', 'lente_kit_mft', 'gfx_kasparcg_pc', 'mon_blackmagia_multivista_16', 'ups', 'raincover', 'mic_shur_sm59', 'cam_basic'];
function partida(o) {
  o = o || {};
  const s = G.newGame(o.semilla || 11);
  s.chapter = 2; s.stats.events = 12; s.stats.earned = 12 * 600; s.day = 20; s.money = 9000; s.rep = o.rep === undefined ? 40 : o.rep; s.lastWorkDay = 20;
  s.equip = [];
  (o.kit || KIT).forEach((k) => eq(s, k));
  for (let i = s.staff.length; i < (o.gente || 6); i++) { s.idc++; s.staff.push({ id: s.idc, name: 'Persona ' + i, role: ['camarografo', 'sonidista', 'director', 'tecnico_transmision'][i % 4], tier: 'junior', skill: 3, wage: 40, morale: 90, xp: 0, events: 0 }); }
  return s;
}
const pedido = (s, tipo, x) => { const r = RE.estado(s); r.abierto = 1; const p = Object.assign({ id: ++r.idc, tipo, cli: 'Cliente X', dias: 1, vence: s.day + 4, pago: 100 }, x); r.pedidos.push(p); return p; };
const quitar = (s, f) => { s.equip = s.equip.filter((e) => !f(G.CATALOG[e.type])); };

function nodo() {
  const es = RE.TRAD.es, ks = Object.keys(es), ph = (x) => (String(x).match(/\{\w+\}/g) || []).sort().join();
  ['en', 'pt-BR', 'fr', 'de', 'it', 'ru', 'tr', 'id', 'zh-CN'].forEach((c) => {
    const d = RE.TRAD[c] || {}, mal = ks.filter((k) => !d[k] || ph(d[k]) !== ph(es[k])).concat(Object.keys(d).filter((k) => !(k in es)));
    bien(!mal.length, `textos ${c}: ${ks.length} claves ${mal}`);
  });
  bien(Object.keys(RE.TIPOS).every((k) => es['tp.' + k] && RE.TIPOS[k].req.every(([c]) => es['c.' + c]) && RE.TIPOS[k].ext.every((c) => es['c.' + c])), 'cada tipo de grabación tiene nombre y equipos con nombre');

  // Se abre con el Estudio propio
  let s = partida({ kit: KIT.slice(0, 6), gente: 3 });
  G.nextDay(s); bien(!RE.desbloqueado(s) && !s.renta.pedidos.length, 'en el garaje no se renta');
  s = partida(); bien(G.venue(s).nivel >= 2, 'la partida de prueba tiene Estudio propio');
  G.nextDay(s);
  bien(RE.desbloqueado(s) && s.renta.pedidos.length >= 2 && s.avisos.some((a) => a.k === 'renta.log_abre'), 'con el Estudio propio se abre, avisa y llegan 2 pedidos');
  bien(s.renta.pedidos.slice(0, 2).every((p) => RE.plan(s, p, 'basico').ok), 'los 2 primeros se pueden hacer con lo que tienes');

  // Elección de equipos
  s = partida(); s.contracts = []; let p = pedido(s, 'podcast');
  const b = RE.plan(s, p, 'basico'), c = RE.plan(s, p, 'completo');
  const q = (pl) => pl.lugares.filter((L) => L.e && !L.extra).reduce((a, L) => a + G.CATALOG[L.e.type].q, 0);
  bien(b.ok && c.ok && c.pago > b.pago && c.estrellas > b.estrellas && q(c) > q(b), `el completo usa lo mejor y paga más ($${b.pago} ${b.estrellas}★ → $${c.pago} ${c.estrellas}★)`);
  bien(new Set(c.equipos).size === c.equipos.length && b.equipos.length === 3, 'ningún equipo se usa dos veces');
  const L0 = c.lugares[0], otro = RE.siguiente(s, c, L0.k);
  const cambiado = RE.plan(s, p, 'completo', { [L0.k]: otro.id });
  bien(otro && cambiado.lugares[0].e.id === otro.id, 'se puede cambiar un equipo');
  bien(RE.plan(s, p, 'completo', { [L0.k]: 99999 }).ok, 'un cambio inválido se ignora');
  // En el básico, lo que piden tus ofertas queda para el final
  s = partida(); p = pedido(s, 'fotos'); const uso = RE.enUso(s);
  const libreCam = s.equip.some((e) => G.CATALOG[e.type].cat === 'cam' && !uso.has(e.id));
  bien(!libreCam || !RE.plan(s, p, 'basico').lugares[0].uso, 'el básico prefiere lo que no piden tus ofertas');

  // Qué falta y por qué
  const falta = (pr, tipo, cat) => { const x = partida(); pr(x); const pl = RE.plan(x, pedido(x, tipo), 'basico'); const L = pl.lugares.find((l) => l.c === cat && !l.e); return !pl.ok && L ? L.falta : null; };
  bien(falta((x) => quitar(x, (i) => i.cat === 'mics'), 'podcast', 'mics') === 'no', 'falta: no lo tienes');
  bien(falta((x) => quitar(x, (i) => i.cat === 'cam' && i.q >= 3), 'comercial', 'cam') === 'calidad', 'falta: el tuyo tiene poca calidad');
  bien(falta((x) => x.equip.forEach((e) => { if (G.CATALOG[e.type].cat === 'audio') e.condition = 20; }), 'podcast', 'audio') === 'gastado', 'falta: está muy gastado');
  bien(falta((x) => { quitar(x, (i) => i.cat === 'cam' && i.q >= 3); eq(x, 'cam_cine'); }, 'videoclip', 'cam') === 'mas', 'falta: necesita uno más');
  bien(falta((x) => { x.staff.length = 6; const a = RE.aceptar(x, pedido(x, 'curso').id, 'basico'); quitar(x, () => false); x.equip = x.equip.filter((e) => G.CATALOG[e.type].cat !== 'audio' || a.renta.eq.includes(e.id)); }, 'podcast', 'audio') === 'ocupado', 'falta: está en otra renta');

  // Aceptar, bloquear, cobrar
  s = partida(); p = pedido(s, 'podcast', { dias: 2 });
  let r = RE.aceptar(s, p.id, 'basico');
  bien(r.ok && r.renta.desde === s.day && r.renta.hasta === s.day + 2 && !s.renta.pedidos.includes(p), 'aceptar: graba desde hoy, 2 días');
  const id = r.renta.eq[0], e0 = s.equip.find((e) => e.id === id);
  bien(!G.sell(s, id).ok && s.equip.includes(e0), 'no se puede vender lo rentado');
  bien(!Sede.reciclables(s).some((x) => r.renta.eq.includes(x.e.id)), 'no se puede reciclar lo rentado');
  G.addContract(s, 'barrial'); const con = s.contracts[s.contracts.length - 1];
  bien(!G.suggestLoadout(s, con.id).equipIds.some((x) => r.renta.eq.includes(x)), '«Elegir lo mejor» no usa lo rentado');
  const camLibre = s.equip.find((e) => G.CATALOG[e.type].cat === 'cam' && !r.renta.eq.includes(e.id));
  const mal = G.startEvent(s, con.id, [s.staff[0].id], [camLibre.id, id]);
  bien(!mal.ok && /rentado en tu estudio/.test(mal.msg) && !s.currentEvent, 'un evento no puede llevar lo rentado: ' + mal.msg);
  bien(G.startEvent(s, con.id, [s.staff[0].id], [camLibre.id]).ok, 'con lo demás sí sale al aire');
  bien(RE.aceptar(s, pedido(s, 'fotos').id, 'basico').k === 'en_evento', 'en pleno evento no se acepta una renta');
  s.currentEvent = null;
  G.nextDay(s); bien(s.renta.activas.length === 1 && s.renta.hechas === 0, 'al primer día sigue grabando');
  s.money = 0; const cond = e0.condition, pend = (s.pending || []).reduce((a, x) => a + x.amount, 0);
  const gasto = G.dailyCost(s); G.nextDay(s);
  const pagado = r.renta.pago + (r.renta.est >= 5 ? Math.round(r.renta.pago * 0.1) : 0);
  bien(!s.renta.activas.length && s.renta.hechas === 1 && s.renta.total === pagado && s.money >= pagado - gasto - 5 && !pend, `al terminar paga $${pagado}`);
  bien(e0.condition < cond && G.sell(s, id).ok, 'se desgasta un poco y vuelve a estar libre');
  bien(s.avisos.some((a) => a.k === 'renta.log_fin' && a.p && /\$/.test(a.p.monto)), 'avisa en el resumen del día');

  // Ya trabajaste hoy → desde mañana; los equipos siguen libres hoy, menos para un viaje internacional o vender
  s = partida(); s.hoy = { dia: s.day, n: 1, pagos: 0, ganancia: 0, eventos: [] }; r = RE.aceptar(s, pedido(s, 'podcast').id, 'basico');
  const x0 = s.equip.find((e) => e.id === r.renta.eq[0]);
  bien(r.renta.desde === s.day + 1 && !G.equipoOcupado(s, x0, { type: 'barrial' }) && G.equipoOcupado(s, x0, { internacional: true }) && G.equipoOcupado(s, x0), 'con un evento hecho hoy, graba desde mañana');
  G.nextDay(s); bien(G.equipoOcupado(s, x0, { type: 'barrial' }) && s.renta.hechas === 0, 'mañana sí está ocupado y todavía no cobra');

  // Cupos
  s = partida(); const cu = RE.cupos(s); RE.aceptar(s, pedido(s, 'fotos').id, 'basico'); if (cu === 2) RE.aceptar(s, pedido(s, 'casting').id, 'basico');
  bien(RE.aceptar(s, pedido(s, 'podcast').id, 'basico').k === 'lleno', `sets llenos (${cu}): no acepta más`);
  // Rechazar, cancelar, vencer
  s = partida(); p = pedido(s, 'fotos'); bien(RE.rechazar(s, p.id).ok && !s.renta.pedidos.length && !RE.rechazar(s, p.id).ok, 'rechazar quita el pedido');
  r = RE.aceptar(s, pedido(s, 'fotos').id, 'basico'); const m0 = s.money;
  bien(RE.cancelar(s, r.renta.id).ok && s.money === m0 && s.renta.hechas === 0 && s.renta.opiniones === 1 && s.renta.estrellas === 1 && !G.equipoOcupado(s, s.equip.find((e) => e.id === r.renta.eq[0])), 'cancelar: no cobra, 1 estrella y libera los equipos');
  p = pedido(s, 'casting', { vence: s.day + 1 }); G.nextDay(s); bien(!s.renta.pedidos.includes(p), 'un pedido vence');
  // Garantía por golpes
  s = partida(); const pd = RE.AJUSTE.probDano; RE.AJUSTE.probDano = 1; r = RE.aceptar(s, pedido(s, 'fotos').id, 'basico'); G.nextDay(s); RE.AJUSTE.probDano = pd;
  bien(s.avisos.some((a) => a.k === 'renta.log_dano'), 'si golpean un equipo, avisa y paga la garantía');
  // Desaparece un equipo rentado (equipo VIP vencido)
  s = partida(); r = RE.aceptar(s, pedido(s, 'fotos').id, 'basico'); s.equip = s.equip.filter((e) => !r.renta.eq.includes(e.id)); G.nextDay(s);
  bien(s.renta.hechas === 1 && s.renta.total === 0 && s.renta.estrellas === 1, 'si los equipos rentados ya no están, termina sin pago y con 1 estrella');
  // El cobro llega antes de revisar la quiebra
  s = partida(); r = RE.aceptar(s, pedido(s, 'fotos', { pago: 90000 }).id, 'basico'); s.money = -50000; s.redDays = 99; G.nextDay(s);
  bien(!s.gameOver && s.money > 0, 'una renta que termina hoy te salva de la quiebra');

  // Guardado, partida vieja y dañada
  s = partida(); RE.aceptar(s, pedido(s, 'curso', { dias: 3 }).id, 'basico'); const g = G.deserialize(G.serialize(s));
  bien(JSON.stringify(g.renta) === JSON.stringify(s.renta), 'se guarda y se carga igual');
  const vieja = JSON.parse(G.serialize(partida())); delete vieja.renta; bien(G.deserialize(JSON.stringify(vieja)).renta.pedidos.length === 0, 'una partida vieja se abre');
  vieja.renta = { pedidos: [{ tipo: 'nada' }, null, 5], activas: [{ id: 1, tipo: 'fotos', cli: 'x', pago: 'a' }], total: 'x', hechas: -4 };
  const d = G.deserialize(JSON.stringify(vieja)); bien(d && !d.renta.pedidos.length && !d.renta.activas.length && d.renta.total === 0 && d.renta.hechas === 0, 'un s.renta dañado se arregla');
  // Intentos en línea y azar
  s = partida(); s.intento = true; const ren = JSON.stringify(s.renta); G.nextDay(s); bien(!RE.desbloqueado(s) && JSON.stringify(s.renta) === ren, 's.intento: nada cambia');
  s = partida(); s.renta.abierto = 1; const sem = s.seed; for (let i = 0; i < 20; i++) RE.nuevoPedido(s, s.renta); bien(s.seed === sem, 'no gasta tiradas del azar del juego');
  // 200 días: nunca más de 3 pedidos, números válidos
  s = partida(); let maxP = 0; for (let i = 0; i < 200; i++) { s.money = 9000; s.equip.forEach((e) => { e.condition = 95; }); G.nextDay(s); s.rep = 60; maxP = Math.max(maxP, s.renta.pedidos.length); s.renta.pedidos.slice().forEach((x) => { RE.aceptar(s, x.id, i % 2 ? 'basico' : 'completo'); }); }
  bien(maxP <= 3 && s.renta.hechas > 60 && Number.isFinite(s.money) && Number.isInteger(s.renta.total), `200 días: ${s.renta.hechas} rentas, promedio ${(s.renta.estrellas / s.renta.opiniones).toFixed(1)}★, $${s.renta.total}`);
}

async function abrirPagina(browser, save, errores, o) {
  o = o || {};
  const ctx = await browser.newContext({ viewport: { width: o.ancho || 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'es-EC' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errores.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon|fonts\.g|ERR_/.test(m.text())) errores.push('console: ' + m.text()); });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await ctx.route(BASE + '/**', async (route) => {
    const u = new URL(route.request().url());
    const json = (st, d) => route.fulfill({ status: st, contentType: 'application/json', body: JSON.stringify(d) });
    if (u.pathname === '/api/estado') return json(200, { ok: true, tienda: { productos: [], premium: [] }, logueado: false, entregas: [], inventario: [], plux: { disponible: false, ambiente: 'sandbox' } });
    if (u.pathname.startsWith('/api/')) return json(404, { ok: false });
    const f = path.join(RAIZ, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname).replace(/^\//, ''));
    if (!f.startsWith(RAIZ) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return route.fulfill({ status: 404, body: '' });
    const tipo = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' }[path.extname(f)] || 'application/octet-stream';
    return route.fulfill({ status: 200, contentType: tipo, body: fs.readFileSync(f) });
  });
  await page.addInitScript(([sv, lang]) => {
    if (sessionStorage.getItem('__re')) return;
    sessionStorage.setItem('__re', '1');
    localStorage.setItem('envivo_lang', lang); localStorage.setItem('envivo_tycoon_save_v1', sv);
    localStorage.setItem('envivo_aviso_cuenta', '3'); localStorage.setItem('envivo_guia_v1', '"hecha"');
    ['bodega', 'personal', 'prep', 'flota', 'sede', 'tienda', 'online'].forEach((k) => localStorage.setItem('envivo_guias_v1_' + k, '1'));
  }, [save, o.lang || 'es']);
  await page.goto(BASE + '/?fecha=2026-11-20', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.hubcard svg.hub-svg', { timeout: 10000 });
  await page.waitForTimeout(600);
  await cerrarVentanas(page);
  await page.click('nav button[data-tab="inicio"]');
  await page.waitForTimeout(200);
  return { ctx, page };
}
async function cerrarVentanas(page) { for (let i = 0; i < 8; i++) { const x = await page.$('#overlay.on [data-act^="close"]'); if (!x) break; await x.click(); await page.waitForTimeout(150); } }
const desborde = (page) => page.evaluate(() => { const W = window.innerWidth; return document.documentElement.scrollWidth > W + 1 || [...document.querySelectorAll('#re-panel *')].some((n) => { if (n.closest('svg')) return false; const b = n.getBoundingClientRect(); return b.width && (b.right > W + 1 || b.left < -1 || (n.tagName === 'BUTTON' && n.scrollWidth > n.clientWidth + 1)); }); });
const chicos = (page) => page.evaluate(() => [...document.querySelectorAll('#re-panel button')].filter((b) => { const r = b.getBoundingClientRect(); return Math.min(r.width, r.height) < 43.5; }).length);

async function navegador() {
  require('./lib_sin_promo');
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  const errores = [];
  const foto = (page, n) => page.screenshot({ path: path.join(OUT, n + '.png') });
  const save = () => { const s = partida(); s.hoy = { dia: s.day, n: 0, pagos: 0, ganancia: 0, eventos: [] }; s.contracts = []; G.addContract(s, 'barrial'); pedido(s, 'podcast', { cli: 'Café y Fútbol', dias: 1 }); pedido(s, 'comercial', { cli: 'Helados Nevado', dias: 2, pago: 260 }); return s; };
  const guardado = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('envivo_tycoon_save_v1')));
  try {
    // Oficina: anuncia cuánto falta
    const of = partida({ kit: KIT.slice(0, 14), gente: 4 });
    let a = await abrirPagina(browser, G.serialize(of), errores), page = a.page;
    bien(/18 de 23/.test(await page.textContent('.re-acc.cerrado')), 'en la oficina dice cuánto falta para el Estudio propio');
    await a.ctx.close();

    a = await abrirPagina(browser, G.serialize(save()), errores); page = a.page;
    await page.locator('.re-acc').scrollIntoViewIfNeeded(); await foto(page, '01_inicio');
    await page.click('nav button[data-tab="clientes"]');
    bien(await page.isVisible('#tab-clientes .re-acc'), 'en Clientes sale la franja de rentas'); await foto(page, '02_clientes');
    // Todos los equipos marcados a mano antes de rentar: la preparación los recuerda (envivo_prep)
    await page.click('[data-act="prep"]'); await page.click('[data-act="prep-paso"][data-k="equipos"]');
    await page.$$eval('#modal input[data-act="tog-equip"]', (xs) => xs.forEach((x) => { if (!x.checked) x.click(); }));
    const recordados = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('envivo_prep') || '{}')).flatMap((d) => d.equip));
    await page.click('#modal [data-act="close"]');
    await page.click('#tab-clientes .re-acc'); await page.waitForSelector('#re-panel .card[data-pedido]');
    bien((await page.$$('#re-panel .card[data-pedido]')).length === 2 && !await desborde(page) && !await chicos(page), 'lista con 2 pedidos, sin desborde y botones de 44 px'); await foto(page, '03_lista');
    await page.click('#re-panel .card[data-pedido] [data-re="ver"]');
    await page.click('[data-re="paquete"][data-k="basico"]'); const p1 = await page.textContent('.re-pie .re-pago'); await foto(page, '04_basico');
    await page.click('[data-re="paquete"][data-k="completo"]'); const p2 = await page.textContent('.re-pie .re-pago');
    bien(p1 !== p2 && !await desborde(page) && !await chicos(page), `básico ${p1} / completo ${p2}`); await foto(page, '05_completo');
    const antes = await page.getAttribute('.re-eq[data-lugar="r0"]', 'data-eq'), otros = await page.$$eval('.re-eq[data-eq]', (xs) => xs.slice(1).map((x) => x.dataset.eq).join());
    await page.click('.re-eq[data-lugar="r0"] [data-re="cambiar"]');
    bien(await page.getAttribute('.re-eq[data-lugar="r0"]', 'data-eq') !== antes && await page.$$eval('.re-eq[data-eq]', (xs) => xs.slice(1).map((x) => x.dataset.eq).join()) === otros, 'Cambiar pone otro equipo y no mueve los demás');
    await page.click('[data-re="rentar"]'); await page.waitForSelector('[data-activa]'); await page.waitForTimeout(300);
    let sv = await guardado(page); const ren = sv.renta.activas[0];
    bien(ren && ren.eq.length >= 3, 'rentado y guardado en la partida'); await foto(page, '06_grabando');
    await page.click('[data-re="cerrar"]');
    // Bodega y preparación
    await page.click('nav button[data-tab="bodega"]');
    bien(await page.isDisabled(`[data-eq="${ren.eq[0]}"] [data-act="sell"]`) && /En tu estudio/.test(await page.textContent(`[data-eq="${ren.eq[0]}"]`)), 'en la bodega sale «En tu estudio» y no se vende');
    await page.locator(`#tab-bodega [data-eq="${ren.eq[0]}"]`).scrollIntoViewIfNeeded(); await foto(page, '07_bodega');
    await page.click('nav button[data-tab="clientes"]'); await page.click('[data-act="prep"]'); await page.click('[data-act="prep-paso"][data-k="equipos"]');
    bien(await page.isDisabled('#eq-' + ren.eq[0]) && !await page.isChecked('#eq-' + ren.eq[0]), 'en la preparación no se puede elegir');
    bien(ren.eq.every((id) => recordados.includes(id)) && (await page.$$eval('#modal input[data-act="tog-equip"]:disabled', (xs) => xs.filter((x) => x.checked).length)) === 0, 'lo recordado de antes no deja marcado un equipo rentado');
    await page.locator('#eq-' + ren.eq[0]).scrollIntoViewIfNeeded(); await foto(page, '08_preparacion');
    await page.click('#modal [data-act="close"]');
    // Pasar el día: cobra y avisa
    await page.click('nav button[data-tab="inicio"]');
    await page.click('[data-act="next-day"]').catch(() => page.click('[data-act="nextday"]'));
    await page.waitForTimeout(500);
    const si = await page.$('#overlay.on [data-act="ask-yes"], #overlay.on [data-act="ask-ok"], #overlay.on [data-act="ask-si"]'); if (si) { await si.click(); await page.waitForTimeout(500); }
    bien(/terminó de grabar en tu estudio/.test(await page.textContent('#overlay')), 'el resumen del día cuenta la renta'); await foto(page, '09_resumen');
    sv = await guardado(page); bien(sv.renta.hechas === 1 && sv.renta.total > 0, `cobró $${sv.renta.total}`);
    await a.ctx.close();

    // Lo que falta → tienda
    const f = save(); quitar(f, (i) => i.cat === 'mics'); f.renta.hechas = 7; f.renta.opiniones = 7; f.renta.estrellas = 30; f.renta.total = 1240; for (let i = 0; i < 4; i++) eq(f, 'raincover');
    a = await abrirPagina(browser, G.serialize(f), errores); page = a.page;
    await page.click('.re-acc'); bien(/Te falta: Micrófono/.test(await page.textContent('#re-panel')), 'la tarjeta dice qué falta'); await foto(page, '10_falta_lista');
    await page.click('#re-panel [data-re="ver"]'); bien(await page.isDisabled('[data-re="rentar"]'), 'sin lo necesario no se puede rentar'); await foto(page, '11_falta');
    await page.click('.re-eq.falta [data-act="ir-bodega"]'); await page.waitForTimeout(300);
    bien(await page.evaluate(() => document.getElementById('re-panel').hidden && document.querySelector('#tab-bodega').classList.contains('on') && !!document.querySelector('#tab-bodega [data-act="buy"][data-k="mics"]')), '«Ver en la tienda» abre la tienda en micrófonos');
    await a.ctx.close();

    // Otros idiomas en un celular angosto
    for (const lang of ['en', 'pt-BR', 'fr', 'de', 'it', 'ru', 'tr', 'id', 'zh-CN']) {
      a = await abrirPagina(browser, G.serialize(f), errores, { lang, ancho: 340 }); page = a.page;
      await page.click('.re-acc'); const d1 = await desborde(page); if (lang === 'de') await foto(page, '12_de_lista');
      await page.click('#re-panel [data-re="ver"]'); const d2 = await desborde(page); if (['de', 'ru'].includes(lang)) await foto(page, '13_' + lang);
      bien(!d1 && !d2 && (await page.textContent('#re-panel h2')) === RE.TRAD[lang]['tp.podcast'], `${lang}: traducido y sin desborde a 340 px`);
      await a.ctx.close();
    }
  } finally { await browser.close(); }
  bien(!errores.length, 'sin errores de JS ' + errores.slice(0, 3).join(' | '));
}

(async () => {
  nodo();
  if (!process.env.SOLO_NODE) await navegador();
  console.log(`\n${fallas ? '❌' : '✅'} Renta tu estudio: ${aciertos} bien, ${fallas} fallas (capturas en ${OUT})`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
