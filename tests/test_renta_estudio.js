/* Prueba de "Tu estudio" (js/renta_estudio.js): el juego paralelo del estudio con equipos propios.
   Node: textos en 10 idiomas, cuándo se abre, equipos por niveles y etapas, fondo, cobro, problemas de estudio, cupos, vencimientos,
   partidas de envivo-v76 (usaban los equipos de los eventos), viejas o dañadas, sin efecto en intentos en línea ni en la bodega.
   Navegador 390x844 (Playwright): acceso en Inicio, franja en Clientes, mejorar, pedido, fondo, grabar, problema con mini reto y con
   técnico, cobrar, estudio al máximo, 9 idiomas sin desborde, sin errores de JS. Capturas en /home/claude/shots/renta/.
   Uso:  NODE_PATH=/opt/node22/lib/node_modules node tests/test_renta_estudio.js */
'use strict';
const path = require('path');
const fs = require('fs');
const G = require('../js/logic.js');
const RE = require('../js/renta_estudio.js');
const Retos = require('../js/retos.js');
const RAIZ = path.resolve(__dirname, '..');
const OUT = '/home/claude/shots/renta';
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://envivo.test';
let fallas = 0, aciertos = 0;
function bien(c, msg) { if (c) { aciertos++; console.log('✅', msg); } else { fallas++; console.error('❌', msg); } }
const IDIOMAS = ['en', 'pt-BR', 'fr', 'de', 'it', 'ru', 'tr', 'id', 'zh-CN'];
const LS = Object.keys(RE.LINEAS), TS = Object.keys(RE.TIPOS);

// Partida con Oficina (o garaje con gente: 3)
function partida(o) {
  o = o || {};
  const s = G.newGame(o.semilla || 11);
  s.chapter = 2; s.stats.events = 12; s.stats.earned = 12 * 600; s.day = 20; s.money = 9000; s.rep = 40; s.lastWorkDay = 20;
  s.equip = [];
  for (let i = 0; i < (o.kit === undefined ? 12 : o.kit); i++) { s.idc = (s.idc || 0) + 1; s.equip.push({ id: s.idc, type: ['cam_basic', 'mics', 'audio_basic', 'sop_tripode_basico'][i % 4], condition: 95 }); }
  for (let i = s.staff.length; i < (o.gente || 6); i++) { s.idc++; s.staff.push({ id: s.idc, name: 'Persona ' + i, role: ['camarografo', 'sonidista', 'director', 'tecnico_transmision'][i % 4], tier: 'junior', skill: 3, wage: 40, morale: 90, xp: 0, events: 0 }); }
  if (!o.cerrado) { const r = RE.estado(s); r.abierto = 1; if (o.etapa) { r.etapa = o.etapa; r.prest = RE.ETAPAS[o.etapa - 1].pide; } if (o.eq) LS.forEach((l) => { r.eq[l] = Math.min(RE.LINEAS[l].p.length, o.eq); }); }
  return s;
}
const pedido = (s, tipo, x) => { const r = RE.estado(s); const p = Object.assign({ id: ++r.idc, tipo, cli: 'Cliente X', dias: 1, vence: s.day + 4, pago: 100 }, x); r.pedidos.push(p); return p; };
// Sin problemas al azar (los que se prueban se ponen a mano)
const PROB = RE.AJUSTE.probProblema;
const sinProb = (f) => { RE.AJUSTE.probProblema = 0; try { return f(); } finally { RE.AJUSTE.probProblema = PROB; } };

function nodo() {
  const es = RE.TRAD.es, ks = Object.keys(es), ph = (x) => (String(x).match(/\{\w+\}/g) || []).sort().join();
  IDIOMAS.forEach((c) => {
    const d = RE.TRAD[c] || {}, mal = ks.filter((k) => !d[k] || ph(d[k]) !== ph(es[k])).concat(Object.keys(d).filter((k) => !(k in es)));
    bien(!mal.length, `textos ${c}: ${ks.length} claves ${mal}`);
  });
  bien(TS.every((k) => es['tp.' + k] && es['q.' + k]) && LS.every((l) => es['l.' + l] && es['d.' + l] && RE.LINEAS[l].p.every((x, i) => es[`i.${l}.${i + 1}`])) && Object.keys(RE.PROBLEMAS).every((k) => es[`pr.${k}.t`] && es[`pr.${k}.d`]) && RE.ETAPAS.every((x, i) => es['et.' + (i + 1)]), 'todo tiene su texto');
  bien(Object.values(RE.PROBLEMAS).every((p) => Retos.JUEGOS[p.reto]), 'cada problema tiene un mini reto que existe');
  bien(TS.every((k) => { const T = RE.TIPOS[k]; return Object.keys(T.req).every((l) => T.req[l] <= RE.LINEAS[l].p.length && RE.etapaPara(T.req[l]) <= T.e); }), 'todo lo que pide un cliente se puede comprar en su etapa');
  bien(TS.every((k) => RE.TIPOS[k].fondo.length === 2 && RE.TIPOS[k].fondo.every((f) => f in RE.FONDOS)), 'cada grabación tiene fondo ideal y alternativa');
  bien([1, 2, 3, 4, 5].every((e) => TS.some((k) => RE.TIPOS[k].e === e)) && RE.TIPOS.podcast.e === 1 && RE.TIPOS.noticiero.e === 5, 'se empieza con podcasts y se llega al noticiero de una gran cadena');
  bien(LS.every((l) => !G.CATALOG[l]) && LS.every((l) => RE.LINEAS[l].p.every((x, i, a) => !i || x > a[i - 1])), 'los equipos del estudio no están en la tienda de eventos y cada nivel cuesta más');

  // Se abre con la Oficina
  let s = partida({ kit: 6, gente: 3, cerrado: true }); G.nextDay(s); bien(!RE.desbloqueado(s) && !s.renta.pedidos.length, 'en el garaje todavía no se abre');
  s = partida({ cerrado: true }); bien(G.venue(s).nivel === 1, 'la partida de prueba tiene Oficina');
  G.nextDay(s); bien(RE.desbloqueado(s) && s.renta.pedidos.length >= 2 && s.avisos.some((a) => a.k === 'renta.log_abre'), 'con la Oficina se abre, avisa y llegan 2 pedidos');
  bien(s.renta.eq.cam === 1 && s.renta.eq.audio === 1 && s.renta.eq.luces === 1 && s.renta.eq.led === 0, 'viene con cámara, micrófono y luz propios');
  bien(s.renta.pedidos.every((p) => !RE.plan(s, p, 'pared').faltan.length), 'los primeros pedidos se pueden hacer sin comprar nada');

  // Mejorar equipos: no toca la bodega de los eventos
  s = partida(); const eq0 = JSON.stringify(s.equip), local0 = G.venue(s).size, m0 = s.money;
  let r = RE.mejorar(s, 'croma'); bien(r.ok && s.renta.eq.croma === 1 && s.money === m0 - RE.LINEAS.croma.p[0] && JSON.stringify(s.equip) === eq0 && G.venue(s).size === local0, 'comprar pantalla verde: cobra, sube de nivel y no toca la bodega ni el tamaño del local');
  RE.mejorar(s, 'cam'); r = RE.mejorar(s, 'cam'); bien(!r.ok && r.k === 'pide_etapa' && s.renta.eq.cam === 2, 'el nivel 3 pide la etapa 2');
  s.money = 10; r = RE.mejorar(s, 'luces'); bien(!r.ok && r.k === 'falta_dinero' && s.money === 10, 'sin dinero no se compra');
  s = partida({ etapa: 5, eq: 9 }); bien(LS.every((l) => RE.precio(s, l) === null) && RE.mejorar(s, 'cam').k === 'al_maximo', 'al máximo no se cobra más');

  // Fondo: acertar da más estrellas; equivocarse, menos y paga menos
  s = partida({ etapa: 2, eq: 2 }); let p = pedido(s, 'curso');
  const f2 = RE.plan(s, p, 'croma'), f1 = RE.plan(s, p, 'led'), f0 = RE.plan(s, p, 'pared');
  bien(f2.estrellas > f1.estrellas && f1.estrellas > f0.estrellas && f0.pago < f1.pago && f1.pago === f2.pago, `el fondo cuenta: ${f2.estrellas}★ / ${f1.estrellas}★ / ${f0.estrellas}★`);
  bien(!RE.plan(s, p).ok && RE.aceptar(s, p.id).k === 'fondo_elige', 'sin elegir fondo no se graba');
  s = partida(); p = pedido(s, 'podcast'); bien(!RE.plan(s, p, 'led').ok && !RE.aceptar(s, p.id, 'led').ok, 'un fondo que no tienes no se puede usar');
  p = pedido(s, 'entrevista'); r = RE.plan(s, p, 'pared'); bien(r.faltan.map((x) => x.l).sort().join() === 'cam,luces,set' && RE.aceptar(s, p.id, 'pared').k === 'falta_msg', 'dice qué línea falta mejorar');
  const basico = partida(), mejor = partida({ etapa: 3, eq: 4 }); bien(RE.plan(mejor, pedido(mejor, 'podcast'), 'set').pago > RE.plan(basico, pedido(basico, 'podcast'), 'pared').pago, 'con mejores equipos te pagan más');

  // Grabar, cobrar y sumar prestigio (en paralelo a los eventos)
  sinProb(() => {
    s = partida(); s.hoy = { dia: s.day, n: 1, pagos: 0, ganancia: 0, eventos: [] }; p = pedido(s, 'podcast', { dias: 2 });
    r = RE.aceptar(s, p.id, 'pared');
    bien(r.ok && r.renta.desde === s.day && r.renta.hasta === s.day + 2 && !s.renta.pedidos.includes(p), 'graba desde hoy aunque ya hiciste un evento');
    G.addContract(s, 'barrial'); const con = s.contracts[s.contracts.length - 1], sug = G.suggestLoadout(s, con.id);
    bien(sug.equipIds.length > 0 && G.startEvent(s, con.id, sug.staffIds, sug.equipIds).ok, 'mientras graban puedes llevar tus equipos a un evento'); s.currentEvent = null;
    G.nextDay(s); bien(s.renta.activas.length === 1 && s.renta.hechas === 0, 'al primer día sigue grabando');
    G.nextDay(s);
    bien(!s.renta.activas.length && s.renta.hechas === 1 && s.renta.total === r.renta.pago && s.renta.prest === r.renta.est, `al terminar paga $${r.renta.pago} y deja ${r.renta.est}★`);
    bien(s.avisos.some((a) => a.k === 'renta.log_fin' && a.p && /\$/.test(a.p.monto)), 'avisa en el resumen del día');
    // Subir de etapa
    s = partida(); s.renta.prest = 14; RE.aceptar(s, pedido(s, 'fotos').id, 'pared'); G.nextDay(s);
    bien(s.renta.etapa === 2 && s.avisos.some((a) => a.k === 'renta.log_etapa'), 'con 15 estrellas sube a la etapa 2 y avisa');
    // Cupos
    [1, 1, 2, 2, 3].forEach((n, i) => { const x = partida({ etapa: i + 1, eq: 2 }); bien(RE.cupos(x) === n, `etapa ${i + 1}: ${n} set${n > 1 ? 's' : ''}`); });
    s = partida(); RE.aceptar(s, pedido(s, 'fotos').id, 'pared'); bien(RE.aceptar(s, pedido(s, 'casting').id, 'pared').k === 'lleno', 'con el set ocupado no se acepta otra');
    // Propina, cobro antes de la quiebra
    s = partida({ etapa: 4, eq: 4 }); r = RE.aceptar(s, pedido(s, 'podcast').id, 'set'); bien(r.renta.est === 5, 'fondo perfecto y buenos equipos: 5★'); G.nextDay(s); bien(s.renta.total === r.renta.pago + Math.round(r.renta.pago * RE.AJUSTE.propina), 'con 5★ deja propina');
    s = partida(); RE.aceptar(s, pedido(s, 'fotos', { pago: 90000 }).id, 'pared'); s.money = -50000; s.redDays = 99; G.nextDay(s); bien(!s.gameOver && s.money > 0, 'una grabación que termina hoy te salva de la quiebra');
    // Rechazar, cancelar, vencer
    s = partida(); p = pedido(s, 'fotos'); bien(RE.rechazar(s, p.id).ok && !s.renta.pedidos.length && !RE.rechazar(s, p.id).ok, 'rechazar quita el pedido');
    r = RE.aceptar(s, pedido(s, 'fotos').id, 'pared'); const m1 = s.money; bien(RE.cancelar(s, r.renta.id).ok && s.money === m1 && s.renta.hechas === 0 && s.renta.opiniones === 1 && s.renta.prest === 0, 'cancelar: no cobra y no suma prestigio');
    p = pedido(s, 'casting', { vence: s.day + 1 }); G.nextDay(s); bien(!s.renta.pedidos.includes(p), 'un pedido vence');
  });

  // Problemas de estudio
  const con = (k) => sinProb(() => { const x = partida({ etapa: 3, eq: 3 }); const a = RE.aceptar(x, pedido(x, 'curso', { dias: 2 }).id, 'croma').renta; a.est = 3; a.prob = { k, int: 0 }; return [x, a]; });
  let [x, a] = con('sombras'); let d0 = a.pago;
  bien(!RE.resolver(x, a.id, 'reto', 2).ok && a.prob, 'no se cobra un reto que no se jugó');
  bien(RE.empezarReto(x, a.id) && !RE.empezarReto(x, a.id), 'el mini reto tiene un solo intento');
  r = RE.resolver(x, a.id, 'reto', 2); bien(r.ok && a.est === 4 && !a.prob && a.pago === d0 + r.monto, 'perfecto: una estrella más y premio, que se cobra al terminar');
  [x, a] = con('sombras'); a.est = 5; RE.empezarReto(x, a.id); r = RE.resolver(x, a.id, 'reto', 2); bien(a.est === 5 && r.k === 'pr_fin2_5', 'con 5★ no promete otra estrella');
  [x, a] = con('sombras'); RE.empezarReto(x, a.id); RE.resolver(x, a.id, 'reto', 0); bien(a.est === 2, 'si no sale: una estrella menos');
  [x, a] = con('guion'); d0 = x.money; r = RE.resolver(x, a.id, 'tecnico'); bien(r.ok && a.est === 3 && x.money === d0 - r.monto && r.monto >= 20, 'el técnico cobra y la grabación sigue igual');
  [x, a] = con('guion'); x.money = 0; bien(!RE.resolver(x, a.id, 'tecnico').ok && a.prob, 'sin dinero no viene el técnico');
  [x, a] = con('guion'); RE.resolver(x, a.id, 'nada'); bien(a.est === 2, 'dejarlo así: una estrella menos');
  [x, a] = con('guion'); sinProb(() => G.nextDay(x)); bien(a.est === 2 && !a.prob && x.avisos.some((v) => v.k === 'renta.log_nadie'), 'si pasas el día sin atenderlo, el cliente lo nota');
  { // Viaje internacional: no salen problemas que no puedes atender
    RE.AJUSTE.probProblema = 1;
    const v = partida({ etapa: 3, eq: 3 }), av = RE.aceptar(v, pedido(v, 'curso', { dias: 9 }).id, 'croma').renta; av.prob = null; const e0 = av.est;
    for (let i = 0; i < 4; i++) G.nextDay(v, { travel: true });
    bien(!av.prob && av.est === e0, 'en los días de viaje no salen problemas'); G.nextDay(v); bien(!!av.prob, 'al volver, sí');
    RE.AJUSTE.probProblema = PROB;
  }
  sinProb(() => { // Clientes de etapas anteriores suman menos para la etapa
    const suma = (e) => { const v = partida({ etapa: e, eq: 2 }), p0 = v.renta.prest; RE.aceptar(v, pedido(v, 'podcast').id, 'set'); G.nextDay(v); return v.renta.prest - p0; };
    const n1 = suma(1), n2 = suma(2), n3 = suma(3); bien(n1 > n2 && n2 > n3 && n3 === 1, `un podcast suma ${n1}, ${n2} y ${n3} según tu etapa`);
  });
  const vistos = new Set(); TS.forEach((tp) => Object.keys(RE.FONDOS).forEach((f) => Object.keys(RE.PROBLEMAS).forEach((k) => { if (RE.PROBLEMAS[k].si({ tipo: tp, fondo: f })) vistos.add(k); })));
  bien(vistos.size === Object.keys(RE.PROBLEMAS).length && !RE.PROBLEMAS.sombras.si({ tipo: 'curso', fondo: 'led' }), 'todos los problemas pueden salir y solo donde tienen sentido');

  // Partidas de envivo-v76, guardado y datos dañados
  s = partida({ cerrado: true }); const camV = s.equip[0];
  s.renta = { sem: 5, n: 3, idc: 9, abierto: 1, pedidos: [{ id: 8, tipo: 'podcast', cli: 'Viejo', dias: 1, vence: 30, pago: 100 }], activas: [{ id: 7, tipo: 'comercial', cli: 'Helados Nevado', desde: 20, hasta: 21, eq: [camV.id], pago: 300, est: 4 }], total: 900, hechas: 6, opiniones: 6, estrellas: 24, famaDia: 3 };
  s = G.deserialize(G.serialize(s));
  bien(s.renta.v === 2 && s.renta.total === 900 && s.renta.hechas === 6 && s.renta.prest === 24 && s.renta.etapa === 2 && s.renta.pedidos.length === 2 && s.renta.pedidos.every((q) => q.cli !== 'Viejo'), 'una partida de la v76 conserva lo ganado y las estrellas, y recibe pedidos nuevos');
  bien(G.sell(s, s.equip[0].id).ok, 'los equipos que estaban rentados quedan libres');
  d0 = s.renta.total; sinProb(() => G.nextDay(s)); bien(s.renta.total === d0 + 300 && !s.gameOver, 'la renta que estaba en curso paga lo acordado');
  s = partida({ etapa: 3, eq: 3 }); RE.aceptar(s, pedido(s, 'curso', { dias: 3 }).id, 'croma'); let g = G.deserialize(G.serialize(s)); bien(JSON.stringify(g.renta) === JSON.stringify(s.renta), 'se guarda y se carga igual');
  const vieja = JSON.parse(G.serialize(partida())); delete vieja.renta; bien(G.deserialize(JSON.stringify(vieja)).renta.pedidos.length === 0, 'una partida vieja se abre');
  vieja.renta = { v: 2, eq: { cam: 99, led: -4, set: 'x', nada: 3 }, etapa: 88, prest: 'x', pedidos: [{ tipo: 'nada' }, null, 5, { id: 1, tipo: 'constructor', cli: 'x', pago: 1, dias: 1, vence: 3 }], activas: [{ id: 1, tipo: 'fotos', cli: 'x', pago: 'a' }, { id: 2, tipo: 'fotos', cli: 'x', pago: 5, desde: 1, hasta: 2, est: 3, fondo: 'nada', prob: { k: 'toString' } }], total: 'x', hechas: -4 };
  g = G.deserialize(JSON.stringify(vieja)).renta; bien(g.eq.cam === 5 && g.eq.led === 0 && g.eq.set === 0 && !('nada' in g.eq) && g.etapa === 5 && g.prest === 0 && !g.pedidos.length && g.activas.length === 1 && g.activas[0].fondo === 'pared' && g.activas[0].prob === null && g.total === 0, 'un s.renta dañado se arregla');
  s = partida(); s.intento = true; const ren = JSON.stringify(s.renta); G.nextDay(s); bien(!RE.desbloqueado(s) && JSON.stringify(s.renta) === ren, 's.intento: nada cambia');
  s = partida(); const sem = s.seed; for (let i = 0; i < 20; i++) RE.nuevoPedido(s, s.renta); bien(s.seed === sem, 'no gasta tiradas del azar del juego');
  // 200 días jugando: se llega al noticiero de una gran cadena
  s = partida(); let maxP = 0, noti = 0, probs = 0;
  for (let i = 0; i < 200; i++) {
    s.money = 30000; G.nextDay(s); maxP = Math.max(maxP, s.renta.pedidos.length);
    s.renta.activas.forEach((q) => { if (q.prob) { probs++; RE.resolver(s, q.id, 'tecnico'); } });
    LS.forEach((l) => RE.mejorar(s, l));
    s.renta.pedidos.slice().forEach((q) => { const y = RE.aceptar(s, q.id, RE.TIPOS[q.tipo].fondo[0]); if (y.ok && q.tipo === 'noticiero') noti++; });
  }
  bien(maxP <= 3 && s.renta.etapa === 5 && noti > 0 && probs > 10 && Number.isInteger(s.renta.total), `200 días: ${s.renta.hechas} grabaciones, etapa ${s.renta.etapa}, ${noti} noticieros de cadena, ${probs} problemas, $${s.renta.total}`);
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
  const listo = (s) => { s.hoy = { dia: s.day, n: 0, pagos: 0, ganancia: 0, eventos: [] }; return s; };
  const guardado = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('envivo_tycoon_save_v1')));
  const ok = async (page) => !await desborde(page) && !await chicos(page);
  try {
    let a = await abrirPagina(browser, G.serialize(partida({ kit: 6, gente: 5, cerrado: true })), errores), page = a.page;
    bien(/11 de 15/.test(await page.textContent('.re-acc.cerrado')), 'en el garaje dice cuánto falta para la Oficina');
    await a.ctx.close();

    let s = listo(partida()); s.contracts = []; G.addContract(s, 'barrial'); pedido(s, 'podcast', { cli: 'Café y Fútbol' }); pedido(s, 'curso', { cli: 'Chef Marcela', dias: 2, pago: 160 });
    a = await abrirPagina(browser, G.serialize(s), errores); page = a.page;
    await page.locator('.re-acc').scrollIntoViewIfNeeded(); await foto(page, '01_inicio');
    await page.click('nav button[data-tab="clientes"]'); bien(await page.isVisible('#tab-clientes .re-acc'), 'en Clientes sale la franja del estudio');
    await page.click('#tab-clientes .re-acc'); await page.waitForSelector('#re-panel .card[data-pedido]');
    bien((await page.$$('#re-panel .card[data-pedido]')).length === 2 && await ok(page), 'lista con 2 pedidos, sin desborde y botones de 44 px'); await foto(page, '02_estudio');
    // Equipos
    await page.click('[data-re="tab"][data-k="equipos"]'); bien((await page.$$('.re-linea')).length === LS.length && await ok(page), `${LS.length} líneas de equipos propios`); await foto(page, '03_equipos');
    await page.dblclick('[data-linea="set"] [data-re="mejorar"]'); let sv = await guardado(page); bien(sv.renta.eq.set === 1 && sv.money === 9000 - RE.LINEAS.set.p[0], 'comprar escenografía se guarda, y un doble toque compra un solo nivel');
    await page.click('[data-re="tab"][data-k="grabar"]'); await page.waitForTimeout(700);
    // Pedido con algo que falta: se compra ahí mismo
    await page.click('.card[data-pedido]:nth-of-type(n) [data-re="ver"] >> nth=1'); bien(await page.isDisabled('[data-re="grabar"]') && await page.isVisible('[data-req="prompter"].falta'), 'el pedido dice qué falta'); await foto(page, '04_falta');
    await page.click('[data-req="prompter"] [data-re="mejorar"]'); bien(!await page.$('.re-eq.falta') && await page.isDisabled('[data-re="grabar"]'), 'se compra ahí mismo; falta elegir el fondo');
    await page.click('[data-re="volver"]');
    // Podcast: elegir fondo y grabar
    await page.click('.card[data-pedido] [data-re="ver"] >> nth=0'); await page.click('[data-re="fondo"][data-k="set"]');
    bien(await page.isEnabled('[data-re="grabar"]') && await ok(page), 'con fondo elegido se puede grabar'); await foto(page, '05_fondo');
    await page.evaluate(() => { window.RentaEstudio.AJUSTE.probProblema = 1; });
    await page.click('[data-re="grabar"]'); await page.waitForSelector('[data-re="pr_yo"]'); await page.waitForTimeout(200);
    sv = await guardado(page); bien(sv.renta.activas[0].prob && await ok(page), 'grabando, con un problema en el set: ' + sv.renta.activas[0].prob.k); await foto(page, '06_problema');
    // Mini reto
    await page.click('[data-re="pr_yo"]'); await page.waitForSelector('#re-reto [data-reto="empezar"]'); await foto(page, '07_reto');
    await page.click('#re-reto [data-reto="empezar"]'); await page.waitForTimeout(600); await foto(page, '08_reto_jugando');
    bien((await guardado(page)).renta.activas[0].prob.int === 1 && !await page.$('[data-re="cerrar"]'), 'al empezar se gasta el único intento');
    await page.waitForSelector('[data-re="prob_fin"]', { timeout: 40000 }); sv = await guardado(page); bien(!sv.renta.activas[0].prob, 'al terminar el reto el problema queda resuelto'); await foto(page, '09_reto_fin');
    await page.click('[data-re="prob_fin"]'); bien(await page.isVisible('[data-activa]'), 'vuelve a la lista con la grabación en curso'); await foto(page, '10_grabando');
    await page.click('[data-re="cerrar"]');
    // Los equipos de eventos siguen libres
    await page.click('nav button[data-tab="bodega"]'); bien(!await page.$('#tab-bodega [data-act="sell"][disabled]'), 'los equipos de tus eventos siguen libres');
    // Pasar el día: cobra
    await page.click('nav button[data-tab="inicio"]'); await page.click('[data-act="next-day"]').catch(() => page.click('[data-act="nextday"]')); await page.waitForTimeout(500);
    const si = await page.$('#overlay.on [data-act="ask-yes"], #overlay.on [data-act="ask-ok"], #overlay.on [data-act="ask-si"]'); if (si) { await si.click(); await page.waitForTimeout(500); }
    bien(/terminó de grabar en tu estudio/.test(await page.textContent('#overlay')), 'el resumen del día cuenta la grabación'); await foto(page, '11_resumen');
    sv = await guardado(page); bien(sv.renta.hechas === 1 && sv.renta.total > 0, `cobró $${sv.renta.total}`);
    await a.ctx.close();

    // Problema con técnico, aviso en Inicio y no perderlo al recargar
    s = listo(partida({ etapa: 4, eq: 3 })); sinProb(() => { const y = RE.aceptar(s, pedido(s, 'clima', { cli: 'Tele Cumbre', dias: 3, pago: 1500 }).id, 'croma').renta; y.prob = { k: 'sombras', int: 1 }; });
    a = await abrirPagina(browser, G.serialize(s), errores); page = a.page;
    bien(await page.isVisible('.re-acc.mal'), 'Inicio avisa que hay un problema'); await page.click('.re-acc.mal'); await foto(page, '12_clima');
    await page.click('[data-re="atender"]'); bien(await page.isDisabled('[data-re="pr_yo"]'), 'el intento gastado no vuelve al recargar');
    await page.click('[data-re="pr_tec"]'); await page.waitForSelector('[data-re="prob_fin"]'); sv = await guardado(page); bien(!sv.renta.activas[0].prob && sv.money < 9000, 'el técnico cobra y lo arregla');
    await a.ctx.close();

    // Estudio al máximo con el noticiero de una gran cadena
    s = listo(partida({ etapa: 5, eq: 9 })); sinProb(() => { RE.aceptar(s, pedido(s, 'noticiero', { cli: 'Cadena Continental', dias: 8, pago: 12000 }).id, 'led'); RE.aceptar(s, pedido(s, 'elecciones', { cli: 'Red Mundo', dias: 2, pago: 3400 }).id, 'croma'); }); pedido(s, 'concurso', { cli: 'Gana Ya', dias: 2, pago: 1560 });
    const max = G.serialize(s);
    a = await abrirPagina(browser, max, errores); page = a.page; await page.click('.re-acc'); bien(await ok(page), 'estudio al máximo sin desborde'); await foto(page, '13_noticiero');
    await page.click('[data-re="tab"][data-k="equipos"]'); bien(!await page.$('[data-re="mejorar"]'), 'al máximo no hay nada que comprar'); await a.ctx.close();

    // Otros idiomas en un celular angosto: lista, equipos, pedido y problema
    s = listo(partida({ etapa: 4, eq: 2 })); s.money = 1200; pedido(s, 'noticiero_local', { cli: 'Noticias del Valle', dias: 5, pago: 3500 }); pedido(s, 'curso', { cli: 'Chef Marcela', dias: 2 }); sinProb(() => { RE.aceptar(s, pedido(s, 'entrevista').id, 'set').renta.prob = { k: 'intercom', int: 0 }; });
    for (const lang of IDIOMAS) {
      a = await abrirPagina(browser, G.serialize(s), errores, { lang, ancho: 340 }); page = a.page; await page.click('.re-acc'); const mal = [];
      const mira = async (n) => { if (!await ok(page)) mal.push(n); if (['de', 'ru', 'en'].includes(lang)) await foto(page, `20_${lang}_${n}`); };
      await mira('lista'); await page.click('[data-re="tab"][data-k="equipos"]'); await mira('equipos'); await page.click('[data-re="tab"][data-k="grabar"]');
      await page.click('.card[data-pedido] [data-re="ver"] >> nth=0'); await mira('pedido'); await page.click('[data-re="volver"]');
      await page.click('[data-re="atender"]'); await mira('problema');
      bien(!mal.length && (await page.textContent('#re-panel h2')) === RE.TRAD[lang].problema, `${lang}: traducido y sin desborde a 340 px ${mal}`);
      await a.ctx.close();
    }
  } finally { await browser.close(); }
  bien(!errores.length, 'sin errores de JS ' + errores.slice(0, 3).join(' | '));
}

(async () => {
  nodo();
  if (!process.env.SOLO_NODE) await navegador();
  console.log(`\n${fallas ? '❌' : '✅'} Tu estudio: ${aciertos} bien, ${fallas} fallas (capturas en ${OUT})`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
