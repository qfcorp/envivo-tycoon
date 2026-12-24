/* Prueba de la Temporada 2 (js/saga2.js): capítulos 7 a 10 de la historia, después de la historia de 6 capítulos.
   1) Lógica (Node): empieza al terminar la historia sin tocar storyDone ni CHAPTERS; cada capítulo avanza, da su premio UNA vez
      y pasa al siguiente; una partida vieja que ya terminó la historia empieza la Temporada 2 al cargar; las ofertas de cada
      capítulo llegan; es determinista con la misma semilla; no hace nada en los intentos en línea (s.intento).
   2) Balance (Node): un bot razonable (tests/lib_bot.js, el de test_logic.js que además compra las cámaras que pide el capítulo 9)
      juega la historia y la Temporada 2: cuántos la terminan, en cuántos días y cuánto tarda cada capítulo.
      GAMES=100 node tests/test_temporada2.js para una muestra más grande (por defecto 60); SEED=1000 cambia la semilla.
   3) Pantalla (Playwright, celular 390x844): la tarjeta de Inicio con el capítulo y las ventanas de bienvenida, inicio y fin de
      capítulo. Capturas en /home/claude/shots/temporada2/ (o T2_SHOTS=carpeta).
   Uso:  NODE_PATH=/opt/node22/lib/node_modules node tests/test_temporada2.js */
'use strict';
const path = require('path');
const fs = require('fs');
const G = require('../js/logic.js');
const S2 = require('../js/saga2.js');
const B = require('./lib_bot.js');
require('../js/problemas_reales.js'); // lo que ve un jugador de verdad: sin estos dos, la dificultad se mide más fácil de lo que es
require('../js/retos.js');

const RAIZ = path.resolve(__dirname, '..');
const OUT = process.env.T2_SHOTS || '/home/claude/shots/temporada2';
let fallas = 0, aciertos = 0;
const ok = (c, m) => { if (c) { aciertos++; console.log('✓ ' + m); } else { fallas++; console.error('❌ ' + m); } };
const median = (a) => { const x = a.slice().sort((p, q) => p - q); return x.length ? x[x.length >> 1] : NaN; };

/* La partida de un bot hasta que termina la historia (o quiebra). Con `dias`, sigue ese tiempo más. */
function jugar(seed, dias) {
  const s = G.newGame(seed);
  let win = null;
  for (let t = 0; t < 9000 && !s.gameOver && s.day <= 420; t++) {
    B.botTurn(s);
    if (s.storyDone && win === null) win = s.day;
    if (win !== null && s.day >= win + (dias || 0)) break;
  }
  return { s, win };
}
const copia = (s) => G.deserialize(G.serialize(s));

console.log('--- 1) Lógica ---');
const base = jugar(1000, 0);
const s0 = base.s;
ok(!G.newGame(1).saga2, 'una partida nueva no tiene Temporada 2');
ok(s0.storyDone === true && G.CHAPTERS.length === 6, 'la historia sigue siendo de 6 capítulos y storyDone no cambió de significado');
ok(s0.saga2 && s0.saga2.cap === 0 && !s0.saga2.hecho, 'al terminar la historia empieza la Temporada 2 (capítulo 7)');
ok(s0.saga2.pend.length === 2 && s0.saga2.pend[0].t === 'bienvenida' && s0.saga2.pend[1].t === 'intro', 'quedan pendientes la bienvenida y la intro del capítulo 7');

// Partida vieja que ya terminó la historia (sin s.saga2): empieza al cargar
const vieja = JSON.parse(G.serialize(s0));
delete vieja.saga2;
vieja.day += 150;
const cargada = G.deserialize(JSON.stringify(vieja));
ok(cargada && cargada.saga2 && cargada.saga2.cap === 0 && cargada.saga2.pend[0].t === 'bienvenida' && cargada.saga2.inicio === vieja.day, 'una partida vieja ya terminada empieza la Temporada 2 al cargar, con su bienvenida');
const ida = copia(cargada);
ok(JSON.stringify(ida.saga2) === JSON.stringify(cargada.saga2), 'guardar y cargar no cambia la Temporada 2');
const sinHistoria = JSON.parse(G.serialize(G.newGame(3)));
ok(!G.deserialize(JSON.stringify(sinHistoria)).saga2, 'una partida que no terminó la historia no tiene Temporada 2');

// Un estado dañado se arregla
const rota = JSON.parse(G.serialize(s0)); rota.saga2 = { cap: 99, prog: 'x', pend: 'y' };
const arreglada = G.deserialize(JSON.stringify(rota));
ok(arreglada.saga2.cap === 3 && arreglada.saga2.prog.n === 0 && Array.isArray(arreglada.saga2.pend), 'una Temporada 2 dañada se arregla al cargar');

// Textos de los 4 capítulos
for (let i = 0; i < 4; i++) {
  const s = copia(s0); s.saga2.cap = i;
  const d = S2.info(s);
  ok(d && d.num === 7 + i && ['title', 'intro', 'goal', 'progreso'].every((k) => typeof d[k] === 'string' && d[k].length > 0 && !/^saga2\./.test(d[k]) && !/[—–]/.test(d[k])) && d.progreso.length < 110, `capítulo ${7 + i}: título, historia, objetivo y progreso con texto (${d.progreso})`);
  ok(G.tx('saga2.' + (7 + i) + '.done').length > 20, `capítulo ${7 + i}: tiene mensaje de fin`);
}

// Progreso y premios: cada capítulo da su premio UNA vez
{
  const s = copia(s0);
  s.rep = 90; s.money = 50000;
  s.temporada = s.temporada || {};
  const Z = s.saga2;
  Z.pend = [];
  // 3 cámaras de calidad 4+ y 4 personas Senior para el capítulo 9
  for (let i = 0; i < 3; i++) s.equip.push({ id: 9000 + i, type: 'cam_panasonika_aw_uv170', condition: 100 });
  let sr = S2.seniors(s);
  for (let i = 0; sr < 4; i++, sr++) s.staff.push({ id: 9100 + i, name: 'Prueba', role: 'camarografo', tier: 'senior', skill: 3, wage: 10, morale: 100, events: 0, eventos_nacionales: 0, eventos_internacionales: 0 });
  const eventos = [
    { c: { internacional: true, diff: 3, type: 'boxeo' }, r: { stars: 4, intlFail: false }, n: S2.AJ.exterior.n },
    { c: { diff: 4, type: 'concierto', rival: true }, r: { stars: 4, duel: 'won' }, n: S2.AJ.rival.n },
    { c: { diff: 5, type: 'final' }, r: { stars: 4 }, n: S2.AJ.cadena.n },
    { c: { diff: 5, type: 'saga2_continental' }, r: { stars: 5 }, n: 1 },
  ];
  eventos.forEach((e, i) => {
    // un evento que NO cuenta no avanza
    const noCuenta = { stars: 2, duel: 'lost', intlFail: true };
    S2.EXT.alTerminarEvento(s, Object.assign({}, noCuenta), Object.assign({}, e.c, i === 2 ? { diff: 4 } : i === 3 ? { type: 'final' } : i === 1 ? {} : {}));
    ok(Z.cap === i && Z.prog.n === 0 && Z.prog.best === 0, `capítulo ${7 + i}: un evento que no cuenta no avanza`);
    const dinero = s.money, fama = s.rep, trofeos = (s.temporada.trofeos || []).length;
    for (let k = 0; k < e.n; k++) {
      ok(Z.cap === i, `capítulo ${7 + i}: sigue abierto antes del evento ${k + 1}/${e.n}`);
      const res = Object.assign({ extras: [] }, e.r);
      S2.EXT.alTerminarEvento(s, res, Object.assign({}, e.c));
      ok(res.extras.length > 0, `capítulo ${7 + i}: el resultado del evento ${k + 1} muestra el avance`);
    }
    ok(s.money - dinero === S2.PREMIOS[i].dinero, `capítulo ${7 + i}: da su premio de dinero ($${S2.PREMIOS[i].dinero})`);
    ok(Math.round(s.rep - fama) === Math.min(S2.PREMIOS[i].fama, 100 - fama), `capítulo ${7 + i}: da su fama`);
    ok(s.temporada.trofeos.length - trofeos === (S2.PREMIOS[i].trofeo ? 1 : 0), `capítulo ${7 + i}: ${S2.PREMIOS[i].trofeo ? 'da su trofeo' : 'no da trofeo'}`);
    const despues = s.money;
    S2.revisar(s, null); S2.EXT.alNuevoDia(s);
    ok(s.money === despues, `capítulo ${7 + i}: el premio no se repite`);
    const fin = Z.pend.filter((p) => p.t === 'fin' && p.cap === i);
    ok(fin.length === 1 && fin[0].dinero === S2.PREMIOS[i].dinero, `capítulo ${7 + i}: queda UN aviso de capítulo completado`);
  });
  ok(Z.hecho === true && Z.cap === 3, 'al terminar el capítulo 10 la Temporada 2 queda hecha');
  ok(Z.pend.filter((p) => p.t === 'intro').length === 3 && Z.pend[Z.pend.length - 1].ultimo === true, 'se pidieron las intros de los capítulos 8, 9 y 10 y el último fin es el de la temporada');
  ok(s.temporada.trofeos.map((t) => t.key).join() === 'saga2_exterior,saga2_continente' && ['evs_pantalla', 'evs_bufandas'].every((k) => s.temporada.cosmeticos.includes(k)), 'dos trofeos y dos decoraciones de la sede (las que ya existen)');
  const antes = s.money;
  S2.EXT.alTerminarEvento(s, { stars: 5, extras: [] }, { diff: 5, type: 'saga2_continental' });
  ok(s.money === antes, 'terminada la temporada, un evento más no da nada');
  ok(S2.pendiente(s) && S2.pendiente(s).t === 'fin', 'la pantalla ve primero el aviso pendiente más viejo');
  while (S2.pendiente(s)) S2.quitarPendiente(s);
  ok(S2.pendiente(s) === null, 'se pueden quitar todos los avisos');
  ok(S2.info(s).hecho === true, 'info() de la temporada terminada');
  // No hay modales rotos en ningún idioma base (español)
  const ctx = { T: (k, p) => G.tx(k, p), TL: (x) => x, esc: (x) => x, M: G.money, I: () => '', A: { portrait: () => '', PORTRAIT_NAMES: {} }, S: () => s };
  const todos = [{ t: 'bienvenida', cap: 0 }, { t: 'intro', cap: 1 }, { t: 'fin', cap: 2, dinero: 1 }, { t: 'fin', cap: 3, ultimo: true, trofeo: 'saga2_continente' }];
  ok(todos.every((p) => { const h = S2.modal(ctx, p); return /data-act="saga2-ok"/.test(h) && !/undefined|\[object/.test(h); }), 'las ventanas se arman sin errores');
}

// Las ofertas de cada capítulo llegan
{
  const casos = [
    [0, (c) => c.internacional, 'un contrato internacional (más seguido que de costumbre)'],
    [1, (c) => c.rival && c.saga2r, 'un contrato disputado reforzado'], // el del capítulo o uno normal que ya había llegado (saga2.js lo refuerza y no suma otro)
    [2, (c) => c.type === 'final' && c.story && c.saga2 === 9, 'un evento de dificultad 5 de la cadena'],
    [3, (c) => c.type === 'saga2_continental' && c.story && c.saga2 === 10, 'la Final Continental'],
  ];
  casos.forEach(([i, f, que]) => {
    const s = copia(s0); s.saga2.cap = i; s.saga2.pend = []; s.saga2.prog.prox = 0; s.rep = 100; s.money = 200000; s.contracts = []; s.currentEvent = null;
    let dia = null;
    for (let d = 0; d < 20 && dia === null; d++) { G.nextDay(s); if (s.contracts.some(f)) dia = d + 1; }
    ok(dia !== null && dia <= 3, `capítulo ${7 + i}: llega ${que} (en ${dia} días)`);
    const c = s.contracts.find(f);
    if (i === 1 && c) ok(c.rivalQuality <= G.BALANCE.rival.quality.max && c.saga2r === true, 'MegaVisión llega reforzada y dentro del tope');
    if (i === 3 && c) ok(c.cams >= 6 && c.diff === 5 && G.EVENT_TYPES.saga2_continental.soloInternacional === true, 'la Final Continental es un evento de dificultad 5 que no sale como oferta normal');
    // La final del continente exige más
    if (i === 3 && c) {
      const lo = G.suggestLoadout(s, c.id);
      const cq = G.computeQuality(s, c, s.staff.filter((p) => lo.staffIds.includes(p.id)), s.equip.filter((e) => lo.equipIds.includes(e.id)));
      ok(cq.parts.some((x) => x[2] === 'saga2.parte.exigencia' && x[1] < 0), 'la Final Continental muestra su exigencia en el detalle de calidad');
    }
  });
  const s = copia(s0); s.saga2.cap = 3; s.saga2.prog.prox = 0; s.rep = 40; s.contracts = [];
  for (let d = 0; d < 10; d++) G.nextDay(s);
  ok(!s.contracts.some((c) => c.type === 'saga2_continental'), 'sin la fama pedida no llega la Final Continental');
}

// Imprevistos propios de la Final Continental: satélite, relatos cruzados, penales y la copa
{
  require('../js/temporadas.js');
  ok(G.EVENT_TYPES.saga2_continental.escena === 'final', 'la Final Continental se dibuja en el estadio (no en una rueda de prensa)');
  const PROPIOS = ['cont_satelite', 'cont_audios', 'cont_penales', 'cont_trofeo'];
  ok(PROPIOS.every((k) => ['t', 'o0', 'o1', 'r0', 'r1', 'r2'].every((x) => !/^inc\./.test(G.tx('inc.' + k + '.' + x)))), 'los 4 imprevistos de la Final Continental tienen sus textos');
  // Empieza n veces el evento `type` y cuenta los imprevistos propios; los resuelve con la opción `op` (o la que se pueda)
  const correr = (type, n, op) => {
    const r = { eventos: 0, conPropio: 0, vistos: new Set(), malos: 0 };
    for (let i = 0; i < n; i++) {
      const s = copia(s0); s.seed = (s.seed + i * 7919) >>> 0; s.rep = 90; s.money = 200000; s.contracts = []; s.currentEvent = null; s.saga2.cap = 3; s.saga2.pend = [];
      const c = G.addContract(s, type, 1, { story: true, noRival: true });
      const lo = G.suggestLoadout(s, c.id);
      if (!G.startEvent(s, c.id, lo.staffIds, lo.equipIds).ok) continue;
      r.eventos++;
      const mios = s.currentEvent.incidents.filter((x) => PROPIOS.includes(x.key));
      if (mios.length) r.conPropio++;
      mios.forEach((x) => r.vistos.add(x.key));
      for (let g = 0, inc; g < 12 && (inc = G.currentIncident(s)); g++) {
        const libres = inc.choices.filter((x) => x.ok);
        if (!G.resolveIncident(s, (libres[op] || libres[0]).i).ok) r.malos++;
      }
      if (s.currentEvent.incidents.some((x) => !x.done)) r.malos++;
      G.finishEvent(s);
      if (s.currentEvent) r.malos++;
    }
    return r;
  };
  const a = correr('saga2_continental', 80, 0), b = correr('saga2_continental', 80, 1), f = correr('final', 80, 0);
  ok(a.eventos > 60 && a.conPropio >= a.eventos * 0.5 && a.conPropio < a.eventos, `salen seguido pero no siempre (${a.conPropio} de ${a.eventos} finales)`);
  ok(PROPIOS.every((k) => a.vistos.has(k) || b.vistos.has(k)), 'salen los cuatro: ' + [...a.vistos].join(', '));
  ok(a.malos === 0 && b.malos === 0, `todos se resuelven con cualquiera de las dos opciones y el evento termina (${a.malos}, ${b.malos})`);
  ok(f.eventos > 60 && f.conPropio === 0, 'en una final normal no sale ninguno');
}

// Determinismo con la misma semilla
{
  const a = jugar(1002, 45), b = jugar(1002, 45);
  const sig = (x) => JSON.stringify([x.s.day, x.s.money, x.s.rep, x.s.saga2, x.s.stats.events]);
  ok(a.win && sig(a) === sig(b), `misma semilla, misma Temporada 2 (día ${a.s.day}, capítulo ${a.s.saga2 && a.s.saga2.cap + 7}, ${a.s.stats.events} eventos)`);
  const c = jugar(1003, 45);
  ok(sig(a) !== sig(c), 'otra semilla, otra partida');
}

// Los intentos en línea no aplican la Temporada 2
{
  const s = G.newGame(5);
  s.intento = true; s.storyDone = true; s.chapter = 5;
  for (let i = 0; i < 6; i++) G.nextDay(s);
  ok(!s.saga2 && !G.extActivas(s), 's.intento: no se crea la Temporada 2 ni se aplican extensiones');
  const t = copia(s0); t.intento = true; t.saga2.cap = 0; t.saga2.prog.n = 0; t.contracts = [];
  const antes = JSON.stringify(t.saga2);
  for (let i = 0; i < 8; i++) G.nextDay(t);
  ok(JSON.stringify(t.saga2) === antes && !t.contracts.some((c) => c.saga2), 's.intento: ni ofertas ni avance de la Temporada 2');
  // La misma forma que reconoce intento.js (día 1, historia terminada, 100 eventos, nada ganado)
  const u = G.newGame(6); u.storyDone = true; u.day = 1; u.stats.events = 100; u.stats.earned = 0;
  ok(G.esIntento(u) && !G.extActivas(u), 'el estado armado por intento.js tampoco la activa');
}

console.log('--- 2) Balance con el bot ---');
const GAMES = Number(process.env.GAMES) || 60, SEED = Number(process.env.SEED) || 1000;
const rows = [];
for (let g = 0; g < GAMES; g++) {
  const s = G.newGame(SEED + g);
  let win = null; const marcas = []; let lastCap = -1;
  for (let t = 0; t < 9000 && !s.gameOver && s.day <= 420; t++) {
    B.botTurn(s);
    if (s.storyDone && win === null) win = s.day;
    if (s.saga2) {
      const c = s.saga2.hecho ? 4 : s.saga2.cap;
      while (lastCap < c - 1) { lastCap++; marcas.push(s.day - win); }
      if (s.saga2.hecho) break;
    }
  }
  if (win === null) continue;
  rows.push({ g, win, hecho: !!(s.saga2 && s.saga2.hecho), quiebra: s.gameOver, dias: s.day - win, marcas, cap: s.saga2 ? (s.saga2.hecho ? 4 : s.saga2.cap) : 0 });
}
const conHistoria = rows.length, terminan = rows.filter((r) => r.hecho);
const tasa = terminan.length / Math.max(1, conHistoria);
const dias = terminan.map((r) => r.dias);
const porCap = [0, 1, 2, 3].map((c) => terminan.map((r) => r.marcas[c] - (c ? r.marcas[c - 1] : 0)));
console.log(`Partidas: ${GAMES} · llegan al final de la historia: ${conHistoria} · terminan la Temporada 2: ${terminan.length} (${(100 * tasa).toFixed(0)}%) · quiebras después: ${rows.filter((r) => r.quiebra).length}`);
console.log(`Días de la Temporada 2 (desde el fin de la historia): mediana ${median(dias)} · mín ${Math.min(...dias)} · máx ${Math.max(...dias)}`);
console.log('Días por capítulo (mediana · mín · máx): ' + porCap.map((d, i) => `${7 + i}: ${median(d)} · ${Math.min(...d)} · ${Math.max(...d)}`).join(' | '));
console.log('Capítulo donde se quedaron los que no terminaron: ' + JSON.stringify(rows.filter((r) => !r.hecho).reduce((o, r) => { const k = (r.quiebra ? 'quiebra en ' : 'sin terminar en ') + (7 + r.cap); o[k] = (o[k] || 0) + 1; return o; }, {})));
ok(B.errores.length === 0, 'el bot jugó sin errores de la lógica ' + (B.errores[0] || ''));
ok(conHistoria >= GAMES * 0.8, `casi todos los bots terminan la historia (${conHistoria}/${GAMES})`);
ok(tasa >= 0.6 && tasa <= 0.9, `terminan la Temporada 2 entre el 60% y el 90% de los bots que terminaron la historia (${(100 * tasa).toFixed(0)}%)`);
ok(median(dias) >= 110 && median(dias) <= 210, `la mediana está en ~120-200 días de juego más (${median(dias)})`);
ok(porCap.every((d) => d.length > 0 && median(d) >= 8 && median(d) <= 90), 'ningún capítulo es instantáneo ni un muro (mediana por capítulo entre 8 y 90 días)');
const p90 = dias.slice().sort((a, b) => a - b)[Math.floor(dias.length * 0.9)];
ok(p90 <= 260, `9 de cada 10 que la terminan lo hacen en 260 días o menos (${p90}; el que más tarda ${Math.max(...dias)})`);

/* ---------- 3) Pantalla ---------- */
async function pantalla() {
  let chromium;
  try { ({ chromium } = require('playwright')); } catch (e) { console.log('(sin Playwright: se salta la prueba de pantalla. NODE_PATH=/opt/node22/lib/node_modules)'); return; }
  console.log('--- 3) Pantalla (390x844) ---');
  fs.mkdirSync(OUT, { recursive: true });
  const BASE = 'http://envivo-saga2.test';
  const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
  const browser = await chromium.launch();
  const errores = [];
  async function abrir(partida, fecha) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'es-EC' });
    await ctx.addInitScript((c) => {
      window.__ENVIVO_FECHA = c.fecha;
      try {
        if (sessionStorage.getItem('__t2_init')) return;
        sessionStorage.setItem('__t2_init', '1');
        localStorage.setItem('envivo_guia_v1', '"hecha"');
        ['bodega', 'personal', 'prep', 'flota', 'sede', 'tienda', 'online'].forEach((k) => localStorage.setItem('envivo_guias_v1_' + k, '1'));
        localStorage.setItem('envivo_aviso_cuenta', '9');
        localStorage.setItem('envivo_lang', 'es');
        localStorage.setItem('envivo_tycoon_save_v1', c.partida);
      } catch (e) { /* nada */ }
    }, { partida, fecha });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route(BASE + '/**', (route) => {
      const u = new URL(route.request().url());
      const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html';
      const f = path.join(RAIZ, rel);
      if (rel.startsWith('api/') || !f.startsWith(RAIZ + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return route.abort('failed');
      return route.fulfill({ status: 200, contentType: TIPOS[path.extname(f).toLowerCase()] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errores.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|Failed to load resource|ERR_|favicon/.test(m.text())) errores.push('console: ' + m.text()); });
    await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__game && window.__game.state, null, { timeout: 15000 });
    await page.waitForTimeout(700);
    return { ctx, page };
  }
  const overlayOn = (page) => page.evaluate(() => document.getElementById('overlay').classList.contains('on'));
  const modalTxt = (page) => page.evaluate(() => document.getElementById('modal').innerText);
  // ¿El botón de la ventana se ve entero en la pantalla (sin tener que bajar)?
  const botonVisible = (page) => page.evaluate(() => { const b = document.querySelector('#modal [data-act="saga2-ok"]'); if (!b) return null; const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; });
  const hScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

  // A) Partida vieja que ya terminó la historia: bienvenida → intro del capítulo 7 → Inicio con la tarjeta
  const vieja2 = JSON.parse(G.serialize(s0)); delete vieja2.saga2; vieja2.day += 120; vieja2.chapterSeen = 5; vieja2.capCompletados = []; vieja2.currentEvent = null; vieja2.avisos = [];
  for (const [fecha, tag] of [['2026-06-10', 'junio'], ['2026-12-19', 'diciembre']]) {
    const { ctx, page } = await abrir(JSON.stringify(vieja2), fecha);
    ok(await overlayOn(page), `[${tag}] al cargar la partida vieja sale una ventana`);
    let t = await modalTxt(page);
    ok(/Temporada 2/i.test(t) && /La historia contin/i.test(t) && /Don Ramiro/i.test(t), `[${tag}] primero la bienvenida de la Temporada 2`);
    await page.screenshot({ path: path.join(OUT, `bienvenida_${tag}.png`) });
    ok(await botonVisible(page), `[${tag}] el botón de la bienvenida se ve sin bajar`);
    await page.click('#modal [data-act="saga2-ok"]'); await page.waitForTimeout(350);
    ok(await overlayOn(page), `[${tag}] después sale la intro del capítulo 7`);
    t = await modalTxt(page);
    ok(/Cap[ií]tulo 7 · Rumbo al exterior/i.test(t) && /Luc[ií]a Mena/i.test(t) && /Cubre 6 contratos/i.test(t) && /Objetivo/i.test(t), `[${tag}] la intro trae título, personaje y objetivo (${t.replace(/\s+/g, ' ').slice(0, 80)}...)`);
    await page.screenshot({ path: path.join(OUT, `intro_cap7_${tag}.png`) });
    ok(await botonVisible(page), `[${tag}] el botón de la intro se ve sin bajar`);
    await page.click('#modal [data-act="saga2-ok"]'); await page.waitForTimeout(350);
    ok(!(await overlayOn(page)), `[${tag}] las ventanas se cierran y no vuelven`);
    ok(await page.evaluate(() => window.__game.state.saga2.pend.length === 0), `[${tag}] las ventanas vistas se quitan de la partida`);
    await page.screenshot({ path: path.join(OUT, `inicio_${tag}.png`) });
    // La tarjeta del capítulo está en la hoja de la historia (hub de Inicio)
    const cap = await page.$('.hub-cap');
    ok(!!cap, `[${tag}] el monitor de Inicio muestra el capítulo actual`);
    const monitor = cap ? await cap.innerText() : '';
    ok(/Temporada 2/i.test(monitor) && /Rumbo al exterior/i.test(monitor) && /Contratos internacionales: 0\/6/i.test(monitor), `[${tag}] el monitor dice Temporada 2, el capítulo y el progreso (${monitor.replace(/\s+/g, ' ')})`);
    if (cap) { await cap.click(); await page.waitForTimeout(400); }
    const tarjeta = await page.$('.saga2-card');
    ok(!!tarjeta, `[${tag}] la tarjeta de la Temporada 2 está donde estaba el capítulo de la historia`);
    if (tarjeta) {
      const tt = await tarjeta.innerText();
      ok(/Temporada 2/i.test(tt) && /Capítulo 7/i.test(tt) && /Objetivo/i.test(tt) && /Progreso/i.test(tt) && /Premio/i.test(tt) && /\$8\.000/.test(tt), `[${tag}] la tarjeta trae título, objetivo, progreso y premio`);
      await page.screenshot({ path: path.join(OUT, `tarjeta_${tag}.png`) });
    }
    ok((await hScroll(page)) <= 1, `[${tag}] sin desplazamiento horizontal`);
    await ctx.close();
  }

  // B) Capítulo completado: aviso de fin con premio y después la intro del siguiente (y el fin de la temporada)
  const lista = copia(s0); lista.rep = 90; lista.currentEvent = null; lista.avisos = []; lista.capCompletados = []; lista.chapterSeen = 5;
  lista.saga2.pend = [];
  for (let i = 0; i < 3; i++) lista.equip.push({ id: 9000 + i, type: 'cam_panasonika_aw_uv170', condition: 100 });
  const seq = [
    [{ internacional: true, diff: 3, type: 'boxeo' }, { stars: 4, intlFail: false }, S2.AJ.exterior.n],
    [{ diff: 4, type: 'concierto', rival: true }, { stars: 4, duel: 'won' }, S2.AJ.rival.n],
  ];
  seq.forEach(([c, r, n]) => { for (let k = 0; k < n; k++) S2.EXT.alTerminarEvento(lista, Object.assign({ extras: [] }, r), Object.assign({}, c)); });
  ok(lista.saga2.cap === 2 && lista.saga2.pend.map((p) => p.t + p.cap).join() === 'fin0,intro1,fin1,intro2', 'se armó una partida con los capítulos 7 y 8 recién completados');
  {
    const { ctx, page } = await abrir(G.serialize(lista), '2026-06-10');
    const vistas = [];
    for (let i = 0; i < 6 && (await overlayOn(page)); i++) {
      const t = await modalTxt(page);
      vistas.push(t.replace(/\s+/g, ' ').slice(0, 60));
      await page.screenshot({ path: path.join(OUT, `cap_${i + 1}.png`) });
      ok(await botonVisible(page) !== false, 'el botón de cada ventana se ve sin bajar');
      await page.click('#modal [data-act="saga2-ok"]'); await page.waitForTimeout(350);
    }
    ok(vistas.length === 4 && /Cap[ií]tulo completado/i.test(vistas[0]) && /Rumbo al exterior/i.test(vistas[0]) && /Nuevo cap/i.test(vistas[1]) && /MegaVisión vuelve/i.test(vistas[1]) && /MegaVisión vuelve/i.test(vistas[2]) && /La gran cadena/i.test(vistas[3]),
      'salen en orden: fin del 7, intro del 8, fin del 8, intro del 9 (' + vistas.length + ' ventanas)');
    await page.click('.hub-cap'); await page.waitForTimeout(400);
    ok(/La gran cadena/i.test(await page.locator('.saga2-card').innerText()) && /Cámaras de calidad 4\+ 3\/3/i.test(await page.locator('.saga2-card').innerText()), 'la tarjeta pasó al capítulo 9 con su progreso (cámaras 3/3)');
    await page.screenshot({ path: path.join(OUT, 'tarjeta_cap9.png') });
    await ctx.close();
  }
  // C) La temporada terminada
  const fin = copia(s0); fin.currentEvent = null; fin.avisos = []; fin.capCompletados = []; fin.chapterSeen = 5; fin.saga2.cap = 3; fin.saga2.hecho = true; fin.saga2.pend = [{ t: 'fin', cap: 3, dinero: 25000, fama: 5, ultimo: true, trofeo: 'saga2_continente' }];
  {
    const { ctx, page } = await abrir(G.serialize(fin), '2026-06-10');
    const t = await modalTxt(page);
    ok(/Temporada 2 completa/i.test(t) && /Productora del continente/i.test(t) && /Don Ramiro/i.test(t) && /\$25\.000/.test(t) && /Copa del continente/i.test(t), 'el fin de la temporada: título, Don Ramiro, premio y trofeo');
    await page.screenshot({ path: path.join(OUT, 'fin_temporada.png') });
    await page.click('#modal [data-act="saga2-ok"]'); await page.waitForTimeout(350);
    await page.click('.hub-cap'); await page.waitForTimeout(400);
    ok(/Temporada 2 completa/i.test(await page.locator('.saga2-card').innerText()), 'la tarjeta queda con "Temporada 2 completa"');
    await page.screenshot({ path: path.join(OUT, 'tarjeta_fin.png') });
    await ctx.close();
  }
  // D) Una oferta de la temporada en Clientes
  const conOferta = copia(s0); conOferta.currentEvent = null; conOferta.avisos = []; conOferta.capCompletados = []; conOferta.chapterSeen = 5; conOferta.saga2.pend = []; conOferta.saga2.cap = 3; conOferta.rep = 100; conOferta.contracts = []; conOferta.saga2.prog.prox = 0;
  for (let d = 0; d < 4 && !conOferta.contracts.some((c) => c.saga2); d++) G.nextDay(conOferta);
  conOferta.avisos = []; conOferta.resumenDia = null;
  ok(conOferta.contracts.some((c) => c.saga2 === 10), 'se armó una partida con la Final Continental en Clientes');
  {
    const { ctx, page } = await abrir(G.serialize(conOferta), '2026-06-10');
    await page.click('nav button[data-tab="clientes"]'); await page.waitForTimeout(400);
    const of = page.locator('.ofc:has-text("Temporada 2")');
    ok((await of.count()) >= 1 && /Cap[ií]tulo 10/i.test(await of.first().innerText()) && /Confederaci/i.test(await of.first().innerText()), 'la oferta lleva la marca "Temporada 2 · Capítulo 10" y su cliente');
    await of.first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(OUT, 'oferta_clientes.png') });
    ok((await hScroll(page)) <= 1, 'Clientes sin desplazamiento horizontal');
    await ctx.close();
  }
  ok(errores.length === 0, 'sin errores de JS en la pantalla ' + errores.slice(0, 3).join(' | '));
  await browser.close();
}

pantalla().catch((e) => { fallas++; console.error('❌ pantalla: ' + (e.stack || e)); }).then(() => {
  console.log(`\n${aciertos} bien, ${fallas} mal`);
  process.exit(fallas ? 1 : 0);
});
