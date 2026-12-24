/* Prueba de los mini retos (js/retos.js) y de la variedad de imprevistos (js/logic.js pesoVariedad).
   Node: textos en los 10 idiomas, sorteo (al menos un reto, sin repetir, menos cable y micrófono), notas, recarga, intentos en línea.
   Navegador 390x844 (Playwright): abre CADA reto desde un evento de verdad y lo juega con toques reales; también deja que se
   acabe el tiempo; revisa la nota, que el evento termine, sin desborde ni errores de JS. Capturas en /home/claude/shots/retos/.
   Uso:  NODE_PATH=/opt/node22/lib/node_modules node tests/test_retos.js      (SOLO_LOGICA=1: sin navegador) */
'use strict';
const path = require('path');
const fs = require('fs');
globalThis.window = globalThis;
require('../js/datos.js');
const G = require('../js/logic.js');
const base = Object.keys(G.INCIDENTS);
const RT = require('../js/retos.js');
delete globalThis.window;

const RAIZ = path.resolve(__dirname, '..');
const OUT = '/home/claude/shots/retos';
const BASE = 'http://envivo.test';
let fallas = 0, aciertos = 0;
function bien(c, msg) { if (c) { aciertos++; console.log('✅', msg); } else { fallas++; console.error('❌', msg); } }
const CLAVES = Object.keys(RT.IMPREVISTOS);

function partida(seed) {
  const s = G.newGame(seed || 11);
  s.chapter = 2; s.stats.events = 12; s.stats.earned = 7200; s.day = 5; s.money = 20000; s.rep = 30;
  ['camarografo', 'director', 'sonidista', 'tecnico_transmision', 'coordinador_piso'].forEach((role, i) => s.staff.push({ id: 900 + i, name: 'P' + i, role, skill: 3, tier: 'junior', wage: 20, morale: 80, events: 3 }));
  ['cam_basic', 'cam_basic', 'switch_basic', 'audio_basic', 'encoder'].forEach((type, i) => s.equip.push({ id: 950 + i, type, condition: 95 }));
  return s;
}
function empezar(s, type) {
  s.contracts = [];
  const c = G.addContract(s, type, 1, { noRival: true });
  return G.startEvent(s, c.id, s.staff.map((p) => p.id), s.equip.map((e) => e.id));
}

function nodo() {
  const es = G.TEXTOS, ks = Object.keys(es).filter((k) => /^(inc\.rt_|reto\.)/.test(k));
  bien(CLAVES.every((k) => ['t', 'o0', 'o1', 'r0', 'r1', 'r2', 'rb', 'rf'].every((x) => es['inc.' + k + '.' + x])), `los ${CLAVES.length} imprevistos tienen todos sus textos`);
  const ph = (x) => (String(x).match(/\{\w+\}/g) || []).sort().join();
  ['en', 'pt-BR', 'fr', 'de', 'it', 'ru', 'tr', 'id', 'zh-CN'].forEach((c) => {
    const d = require(`../js/lang/juego/${c}.js`);
    const mal = ks.filter((k) => !d[k] || ph(d[k]) !== ph(es[k]));
    bien(!mal.length, `textos ${c}: ${ks.length} claves ${mal.join(' ')}`);
  });
  bien(CLAVES.every((k) => RT.JUEGOS[RT.IMPREVISTOS[k].reto]) && Object.keys(RT.JUEGOS).every((j) => CLAVES.some((k) => RT.IMPREVISTOS[k].reto === j)), 'cada imprevisto tiene su juego y cada juego se usa');

  // Sorteo: 240 eventos seguidos en la misma partida
  const s = partida(5); let con = 0, n = 0, rep = 0, muchos = 0, clas = 0, tot = 0, ant = []; const vistos = new Set();
  const tipos = ['boda', 'concierto', 'barrial', 'graduacion'].filter((t) => G.EVENT_TYPES[t]);
  for (let i = 0; i < 240; i++) {
    s.money = 20000; s.day = 5 + i; s.hoy = undefined; s.gameOver = false; s.staff.forEach((p) => { p.morale = 80; }); s.equip.forEach((e) => { e.condition = 95; });
    const r = empezar(s, tipos[i % tipos.length]); if (!r.ok) continue;
    const l = s.currentEvent.incidents.map((x) => x.key); n++; tot += l.length;
    const nr = l.filter((k) => CLAVES.includes(k)).length; if (nr) con++; if (nr > 2) muchos++;
    l.forEach((k) => { if (ant.includes(k)) rep++; if (/^(cable|cable_pisado|acople|bateria|pieza|entrevista)$/.test(k)) clas++; if (CLAVES.includes(k)) vistos.add(k); });
    ant = l; s.currentEvent = null;
  }
  bien(n >= 230 && con / n >= 0.8, `casi todos los eventos traen un reto (${con} de ${n})`);
  bien(muchos === 0, 'nunca más de 2 retos por evento');
  bien(rep / tot < 0.05, `casi nunca se repite uno del evento anterior (${rep} de ${tot})`);
  bien(clas / tot < 0.2, `cable, micrófono y batería ya no mandan (${(100 * clas / tot).toFixed(1)} %)`);
  bien(vistos.size >= 13, `salen ${vistos.size} retos distintos en eventos nacionales`);
  bien(s.incVistos.length <= G.BALANCE.incidents.vistos && G.deserialize(G.serialize(s)).incVistos.length === s.incVistos.length, 'la memoria de imprevistos es corta y se guarda con la partida');

  // Notas y recarga
  const q = [2, 1, 0].map((nota) => {
    const a = partida(9); empezar(a, 'boda'); a.currentEvent.incidents = [{ key: 'rt_enfoque', x: { fase: 'medio' }, done: false, result: null }];
    bien(!G.resolverReto(a, nota).ok, `sin empezar el reto no se puede cobrar la nota ${nota}`);
    G.empezarReto(a);
    const b = G.deserialize(G.serialize(a)), inc = G.currentIncident(b);
    bien(inc.reto.usado && !G.empezarReto(b) && inc.choices.some((c) => c.ok), 'recargar no da otro intento, pero quedan las otras salidas');
    const r = G.resolverReto(a, nota); bien(r.ok && G.finishEvent(a).ok && !!r.msg, `nota ${nota}: calidad ${r.q} y el evento termina`);
    return r.q;
  });
  bien(q[0] > 0 && q[1] < 0 && q[2] < q[1], `perfecto suma, a medias resta poco, fallar resta más (${q})`);
  // Tutorial e intentos en línea
  const t = partida(3); t.stats.events = 0; empezar(t, 'boda');
  bien(t.currentEvent.incidents.every((x) => base.includes(x.key)), 'en los primeros eventos no salen retos');
  const o = partida(3); o.intento = true; empezar(o, 'boda');
  bien(o.currentEvent.incidents.every((x) => base.includes(x.key)) && !o.incVistos, 'en un intento en línea no salen ni se guarda nada (el servidor lo repite igual)');
}

/* ---------- Navegador ---------- */
async function abrir(browser, errores, lang) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'es-EC' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errores.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon|fonts\.g|ERR_/.test(m.text())) errores.push('console: ' + m.text()); });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await ctx.route(BASE + '/**', async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith('/api/')) return route.fulfill({ status: u.pathname === '/api/estado' ? 200 : 404, contentType: 'application/json', body: JSON.stringify(u.pathname === '/api/estado' ? { ok: true, tienda: { productos: [], premium: [] }, logueado: false, entregas: [], inventario: [], plux: { disponible: false, ambiente: 'sandbox' } } : { ok: false }) });
    const f = path.join(RAIZ, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
    if (!f.startsWith(RAIZ) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ status: 200, contentType: { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml' }[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const s = partida(21); empezar(s, 'boda');
  await page.addInitScript(([sv, lg]) => {
    if (sessionStorage.getItem('__i')) return; sessionStorage.setItem('__i', '1');
    localStorage.setItem('envivo_lang', lg); localStorage.setItem('envivo_tycoon_save_v1', sv); localStorage.setItem('envivo_aviso_cuenta', '3'); localStorage.setItem('envivo_guia_v1', '"hecha"');
  }, [G.serialize(s), lang || 'es']);
  await page.goto(BASE + '/?fecha=2026-06-10', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-act="choose"], [data-act="next-inc"]', { timeout: 15000 });
  await page.waitForTimeout(400);
  return { ctx, page };
}
// Pone un imprevisto concreto en el evento abierto y lo muestra (como si hubiera tocado ese en el sorteo)
async function poner(page, key, tipo) {
  await page.evaluate(([k, ty]) => {
    const s = window.__game.state, ev = s.currentEvent;
    if (ty) ev.contract.type = ty; ev.contract.outdoor = true; ev.contract.stream = true; ev.contract.audio = true; ev.contract.diff = 2;
    ev.step = 0; ev.incidents = [{ key: k, x: { fase: 'medio' }, done: false, result: null }];
    const b = document.createElement('button'); b.dataset.act = 'next-inc'; b.id = 'tmpver'; document.getElementById('modal').appendChild(b); b.click();
  }, [key, tipo]);
  await page.waitForSelector('[data-act="reto-abrir"]:not([disabled])');
}
const st = (page, f, a) => page.evaluate(`(${f})(window.Retos.actual() && window.Retos.actual().juego, ${JSON.stringify(a === undefined ? null : a)})`);
const vivo = (page) => page.evaluate(() => { const a = window.Retos.actual(); return !!a && !a.fin; });
const espera = (page, ms) => page.waitForTimeout(ms);
async function rango(page, sel, v) { await page.locator(sel).evaluate((e, x) => { e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, v); }

// Jugar bien cada reto, con toques de verdad (el estado interno solo dice dónde está la respuesta)
const JUGAR = {
  async perillas(p) { const l = await st(p, '(j)=>j.ch.map(x=>Math.round(x.meta/x.gan))'); for (let i = 0; i < 3; i++) await rango(p, `.rt-area input[data-i="${i}"]`, l[i]); },
  async color(p) { const m = await st(p, '(j)=>j.meta'); for (let i = 0; i < 3; i++) await rango(p, `.rt-area input[data-i="${i}"]`, m[i]); },
  async enfocar(p) { for (let k = 0; k < 2; k++) { await rango(p, '.rt-anillo', await st(p, '(j)=>j.metas[j.n]')); await p.tap('.rt-ya'); await espera(p, 80); } },
  async secuencia(p) { await p.waitForFunction(() => window.Retos.actual().juego.modo === 'juega', null, { timeout: 9000 }); for (const i of await st(p, '(j)=>j.sec')) { await p.tap(`.rt-pad.p${i}`); await espera(p, 60); } },
  async parejas(p) { const l = await p.$$eval('.rt-per', (b) => b.map((x) => x.dataset.k)); for (const k of l) { await p.tap(`.rt-per[data-k="${k}"]`); await p.tap(`.rt-cartel[data-k="${k}"]`); } },
  async pulso(p) { for (let k = 0; k < 3; k++) { await p.evaluate((n) => new Promise((ok) => { const f = () => { const a = window.Retos.actual(), j = a && a.juego; if (!j || j.n > n) return ok(); if (j.espera <= 0 && j.n === n && Math.abs(j.x - (j.zona + j.ancho / 2)) < j.ancho * 0.3) { document.querySelector('.rt-ya').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); return ok(); } requestAnimationFrame(f); }; f(); }), k); await espera(p, 80); } },
  async seguir(p) {
    const r = await p.locator('.rt-campo').boundingBox(); let mx = r.x + r.width / 2, my = r.y + r.height / 2; await p.mouse.move(mx, my); await p.mouse.down();
    while (await vivo(p)) { const d = await st(p, '(j)=>j?[j.x-j.cx,j.y-j.cy]:[0,0]'); mx += d[0] / 115 * r.width; my += d[1] / 115 * r.height; await p.mouse.move(mx, my); await espera(p, 25); } await p.mouse.up();
  },
  async buscar(p) { for (let k = 0; k < 3; k++) { const i = await st(p, '(j)=>j.i'); await p.locator('.rt-celda').nth(i).tap(); await espera(p, 80); } },
  async moderar(p) { while (await vivo(p)) { const b = p.locator('.rt-msg[data-m="m"]:not(.fuera)').first(); if (await b.count()) await b.dispatchEvent('pointerdown').catch(() => {}); await espera(p, 80); } },
  async equilibrio(p) {
    let a = null; const pulsa = async (d, v) => p.locator(`.rt-dos [data-d="${d}"]`).dispatchEvent(v ? 'pointerdown' : 'pointerup').catch(() => {});
    while (await vivo(p)) { const e = await st(p, '(j)=>j?j.x*1.4+j.v:0'); const q = e > 0.06 ? 'izq' : e < -0.06 ? 'der' : null; if (q !== a) { if (a) await pulsa(a, false); if (q) await pulsa(q, true); a = q; } await espera(p, 25); }
  },
  async ordenar(p) { for (const h of await st(p, '(j)=>j.horas')) await p.tap(`.rt-hoja[data-h="${h}"]`); },
  async atrapar(p) { while (await vivo(p)) { const b = p.locator('.rt-cosa:not(.pum)').first(); if (await b.count()) { const r = await b.boundingBox(); if (r) await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); } await espera(p, 40); } },
};
const ancho = (page) => page.evaluate(() => { const m = document.getElementById('modal'); return document.documentElement.scrollWidth <= innerWidth && m.scrollWidth <= m.clientWidth + 1; });

async function navegador() {
  const { chromium } = require('playwright');
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  const errores = [];
  const solo = process.env.RETO;
  try {
    const { ctx, page } = await abrir(browser, errores);
    for (const k of CLAVES.filter((x) => !solo || x === solo)) {
      const j = RT.IMPREVISTOS[k].reto;
      await poner(page, k, ['rt_repeticion', 'rt_seguir'].includes(k) ? 'barrial' : 'boda');
      if (k === 'rt_mezcla') await page.screenshot({ path: OUT + '/00_imprevisto.png' });
      let w = await ancho(page);
      await page.tap('[data-act="reto-abrir"]'); await page.waitForSelector('[data-reto="empezar"]'); await page.tap('[data-reto="empezar"]');
      await espera(page, 250); if (['seguir', 'moderar', 'equilibrio'].includes(j)) setTimeout(() => page.screenshot({ path: `${OUT}/${k}.png` }).catch(() => {}), 4000); else await page.screenshot({ path: `${OUT}/${k}.png` });
      w = w && await ancho(page);
      const cabe = await page.evaluate(() => { const r = document.querySelector('.rt-area').getBoundingClientRect(); return r.bottom <= innerHeight + 1; });
      await JUGAR[j](page);
      await page.waitForSelector('.efx', { timeout: 20000 });
      const r = await page.evaluate(() => window.__game.state.currentEvent.incidents[0].result);
      bien(r.nota === 2 && r.q > 0, `${k} (${j}): jugado bien da «perfecto» (nota ${r.nota}, calidad ${r.q})`);
      bien(w && cabe, `${k}: cabe en la pantalla del celular${w ? '' : ' (ancho)'}${cabe ? '' : ' (alto)'}`);
      if (k === 'rt_mezcla') await page.screenshot({ path: OUT + '/01_salida.png' });
    }
    if (!solo) {
      // Sin tocar nada: se acaba el tiempo en todos los juegos
      for (const j of Object.keys(RT.JUEGOS)) {
        const k = CLAVES.find((x) => RT.IMPREVISTOS[x].reto === j);
        await poner(page, k, k === 'rt_seguir' ? 'barrial' : 'boda'); await page.tap('[data-act="reto-abrir"]'); await page.tap('[data-reto="empezar"]');
        await page.waitForSelector('.efx', { timeout: 40000 });
        const r = await page.evaluate(() => window.__game.state.currentEvent.incidents[0].result);
        bien(r.nota === 0 && r.q < 0, `${j}: sin tocar nada no se gana (nota ${r.nota}, calidad ${r.q})`);
      }
      // Recargar a mitad del reto
      await poner(page, 'rt_guion', 'boda'); await page.tap('[data-act="reto-abrir"]'); await page.tap('[data-reto="empezar"]'); await espera(page, 200);
      await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForSelector('[data-act="choose"]', { timeout: 15000 });
      bien(await page.locator('[data-act="reto-abrir"][disabled]').count() === 1, 'al recargar a mitad del reto queda usado y siguen las otras salidas');
      await page.locator('[data-act="choose"]:not([disabled])').first().tap(); await page.tap('[data-act="finish"]'); await espera(page, 500);
      bien(await page.evaluate(() => !window.__game.state.currentEvent), 'el evento termina y se cobra');
      await ctx.close();
      // Idiomas largos: el botón y las instrucciones
      for (const lg of ['de', 'ru', 'zh-CN']) {
        const x = await abrir(browser, errores, lg); await espera(x.page, 600); let ok = true;
        for (const k of CLAVES) { await poner(x.page, k, 'boda'); ok = ok && await ancho(x.page); await x.page.tap('[data-act="reto-abrir"]'); await x.page.tap('[data-reto="empezar"]'); await espera(x.page, 60); ok = ok && await ancho(x.page) && !/reto\.\w|inc\.rt/.test(await x.page.innerText('#modal')); }
        bien(ok, `${lg}: los 16 caben y no se ven claves sin traducir`); await x.ctx.close();
      }
    }
  } finally { await browser.close(); }
  bien(!errores.length, 'sin errores de JS ' + errores.slice(0, 5).join(' | '));
}

(async () => {
  nodo();
  if (process.env.SOLO_LOGICA !== '1') await navegador();
  console.log(`\n${aciertos} bien, ${fallas} mal`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
