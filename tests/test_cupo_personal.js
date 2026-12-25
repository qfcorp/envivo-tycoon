/* Cupos al doble (envivo-v70): 36 personas (42 con la escuela) y 160 equipos en la bodega (184 con la sede).
     1. Lógica: una partida guardada con 18 personas (el tope viejo) sigue contratando hasta 36 y ahí se detiene;
        la escuela suma +2 cada 3 mejoras (tope +6); la partida guardada sigue muy por debajo de los 300 KB del servidor.
     2. Pantalla (390 px): 18/36 sin el aviso de lleno, "Contratar" funciona, 36/36 con el aviso, y la preparación de un
        evento abre con las 36 personas. Sin errores de JS ni desplazamiento horizontal.
     3. Bodega: de 80 (el tope viejo) se compra hasta 160 y ahí se detiene; la tienda deja comprar con 80 y con 160 no.
   Uso:  NODE_PATH=/opt/npm-tools/node_modules node tests/test_cupo_personal.js */
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('./lib_sin_promo.js');
const RAIZ = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'capturas');
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://envivo-cupo.test';
let fallas = 0;
const bien = (c, m) => { if (!c) fallas++; console.log(c ? '✅' : '❌', m); };

globalThis.window = globalThis;
require(path.join(RAIZ, 'js/datos.js'));
const G = require(path.join(RAIZ, 'js/logic.js')) || globalThis.Game;
const Sede = require(path.join(RAIZ, 'js/sede.js')) || globalThis.Sede;

function contratarHasta(s, n) {
  for (let i = 0; i < 400 && s.staff.length < n; i++) {
    s.money = 1e6;
    if (!s.candidates.length) G.searchStaff(s);
    if (!s.candidates.length || !G.hire(s, s.candidates[0].id).ok) break;
  }
}
function partidaCon(n) {
  const s = G.newGame(7);
  Object.assign(s, { day: 60, chapter: 2, chapterSeen: 2, money: 1e6, rep: 97 });
  ['cam_basic', 'cam_basic', 'cam_pro', 'audio_basic', 'switch_basic', 'mics', 'encoder', 'router4g'].forEach((k) => { if (G.CATALOG[k]) G.buy(s, k); });
  contratarHasta(s, n);
  return s;
}

const s18 = partidaCon(18);
bien(G.maxStaff(s18) === 36, `El cupo es 36 (${G.maxStaff(s18)})`);
const g18 = G.serialize(s18);
const sc = partidaCon(18);
contratarHasta(sc, 99);
bien(sc.staff.length === 36, `De 18 se llega a 36 y ahí se detiene (${sc.staff.length})`);
if (!sc.candidates.length) G.searchStaff(sc);
const no = G.hire(sc, sc.candidates[0].id);
bien(!no.ok && /36/.test(no.msg), `La persona 37 no entra: "${no.msg}"`);
const g36 = G.serialize(sc);
bien(g36.length < 150 * 1024, `La partida con 36 personas pesa ${Math.round(g36.length / 1024)} KB (tope del servidor: 300)`);
if (Sede && Sede.AJUSTE) {
  const b = Sede.AJUSTE.bono;
  bien(b.staffPor === 2 && b.staffMax === 6, 'Escuela de personal: +2 cada 3 mejoras, tope +6 (42 en total)');
} else bien(false, 'No se pudo leer AJUSTE de js/sede.js');

/* ---------- Bodega ---------- */
function llenarBodega(s, n) {
  const tipos = Object.keys(G.CATALOG);
  for (let v = 0; v < 400 && G.cuentaBodega(s) < n; v++) {
    const antes = G.cuentaBodega(s);
    for (const k of tipos) { if (G.cuentaBodega(s) >= n) break; s.money = 1e7; G.buy(s, k); }
    if (G.cuentaBodega(s) === antes) break;
  }
}
const b80 = partidaCon(18); llenarBodega(b80, 80); b80.money = 1e6;
bien(G.cuentaBodega(b80) === 80 && G.maxEquip(b80) === 160, `Bodega: con 80 equipos el cupo es 160 (${G.cuentaBodega(b80)}/${G.maxEquip(b80)})`);
const gb80 = G.serialize(b80);
const b160 = partidaCon(36); llenarBodega(b160, 999); b160.money = 1e6;
bien(G.cuentaBodega(b160) === 160, `Bodega: se llena en 160 (${G.cuentaBodega(b160)})`);
const noB = G.buy(b160, 'cam_basic');
bien(!noB.ok && /llena/.test(noB.msg), `El equipo 161 no entra: "${noB.msg}"`);
const gb160 = G.serialize(b160);
bien(gb160.length < 150 * 1024, `La partida con 36 personas y 160 equipos pesa ${Math.round(gb160.length / 1024)} KB (tope del servidor: 300)`);
if (Sede && Sede.AJUSTE) bien(Sede.AJUSTE.bono.equipPor === 4 && Sede.AJUSTE.bono.equipMax === 24, 'Bodega de la sede: +4 cada 3 mejoras, tope +24 (184 en total)');

async function abrir(browser, partida, vp) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, serviceWorkers: 'block' });
  await ctx.addInitScript((p) => {
    window.__ENVIVO_FECHA = '2026-06-10';
    try {
      localStorage.setItem('envivo_guia_v1', '"hecha"');
      ['bodega', 'personal', 'prep', 'flota', 'sede', 'tienda', 'online'].forEach((k) => localStorage.setItem('envivo_guias_v1_' + k, '1'));
      localStorage.setItem('envivo_aviso_cuenta', '9'); localStorage.setItem('envivo_lang', 'es');
      if (!localStorage.getItem('envivo_tycoon_save_v1')) localStorage.setItem('envivo_tycoon_save_v1', p);
    } catch (e) { /* nada */ }
  }, partida);
  const page = await ctx.newPage(); const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await ctx.route(BASE + '/**', (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith('/api/')) return route.fulfill({ status: 404, contentType: 'application/json', body: '{"ok":false}' });
    const f = path.join(RAIZ, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
    if (!f.startsWith(RAIZ) || !fs.existsSync(f)) return route.fulfill({ status: 404, body: '' });
    const tipo = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }[path.extname(f)] || 'application/octet-stream';
    return route.fulfill({ status: 200, contentType: tipo, body: fs.readFileSync(f) });
  });
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__game && window.__game.state, null, { timeout: 15000 });
  await page.waitForTimeout(700);
  for (let i = 0; i < 6; i++) {
    const b = await page.$('#overlay.on [data-act="close-story"], #overlay.on [data-act="close-dia"], #overlay.on [data-act="after-result"], #overlay.on [data-act="close"]');
    if (!b) break;
    await b.click(); await page.waitForTimeout(250);
  }
  return { ctx, page, errores };
}
const irContratar = async (page) => { await page.click('nav button[data-tab="personal"]'); await page.click('#tab-personal .subnav [data-k="contratar"]'); await page.waitForTimeout(300); };
const texto = (page) => page.locator('#tab-personal').innerText();
const ancho = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

(async () => {
  const browser = await chromium.launch();
  try {
    const a = await abrir(browser, g18, { width: 390, height: 844 });
    await irContratar(a.page);
    let t = await texto(a.page);
    bien(/18\/36/.test(t) && !/lleno/i.test(t), 'Pantalla: 18/36 y sin el aviso de lleno');
    await a.page.screenshot({ path: path.join(OUT, 'cupo_18_de_36.png') });
    await a.page.locator('#tab-personal [data-act="hire"]').first().click(); await a.page.waitForTimeout(400);
    bien(await a.page.evaluate(() => window.__game.state.staff.length) === 19, 'El botón "Contratar" suma la persona 19');
    bien(!a.errores.length, 'Sin errores de JS (18)' + a.errores.join(' | '));
    await a.ctx.close();

    const b = await abrir(browser, g36, { width: 390, height: 844 });
    await irContratar(b.page);
    t = await texto(b.page);
    bien(/36\/36/.test(t) && /lleno/i.test(t), 'Pantalla: con 36 sale el aviso de lleno (36/36)');
    bien(await ancho(b.page) <= 1, 'Sin desplazamiento horizontal en Personal');
    await b.page.click('#tab-personal .subnav [data-k="equipo"]'); await b.page.waitForTimeout(300);
    bien(await b.page.locator('#tab-personal .staffc').count() === 36, 'Mi equipo muestra las 36 tarjetas');
    await b.page.click('nav button[data-tab="clientes"]'); await b.page.waitForTimeout(300);
    await b.page.locator('#tab-clientes [data-act="prep"]').first().click(); await b.page.waitForTimeout(500);
    bien(await b.page.locator('[data-act="tog-staff"]').count() === 36, `La preparación del evento ofrece las 36 personas (${await b.page.locator('[data-act="tog-staff"]').count()})`);
    bien(await ancho(b.page) <= 1, 'Sin desplazamiento horizontal en la preparación');
    await b.page.screenshot({ path: path.join(OUT, 'cupo_prep_36.png') });
    bien(!b.errores.length, 'Sin errores de JS (36)' + b.errores.join(' | '));
    await b.ctx.close();

    for (const [g, n] of [[gb80, 80], [gb160, 160]]) {
      const c = await abrir(browser, g, { width: 390, height: 844 });
      await c.page.click('nav button[data-tab="bodega"]'); await c.page.waitForTimeout(300);
      await c.page.click('#tab-bodega .subnav [data-k="tienda"]'); await c.page.waitForTimeout(300);
      const libres = await c.page.locator('#tab-bodega [data-act="buy"]:not([disabled])').count();
      bien(n === 80 ? libres > 0 : libres === 0, `Tienda con ${n} equipos: ${n === 80 ? 'deja comprar' : 'ya no deja comprar'} (${libres} botones activos)`);
      if (n === 80) { await c.page.locator('#tab-bodega [data-act="buy"]:not([disabled])').first().click(); await c.page.waitForTimeout(400);
        bien(await c.page.evaluate(() => window.Game.cuentaBodega(window.__game.state)) === 81, 'El botón de comprar suma el equipo 81'); }
      await c.page.screenshot({ path: path.join(OUT, `cupo_bodega_${n}.png`) });
      bien(await ancho(c.page) <= 1 && !c.errores.length, `Bodega con ${n}: sin desplazamiento horizontal ni errores ${c.errores.join(' | ')}`);
      if (n === 160) {
        await c.page.click('nav button[data-tab="clientes"]'); await c.page.waitForTimeout(300);
        const t0 = Date.now();
        await c.page.locator('#tab-clientes [data-act="prep"]').first().click();
        await c.page.waitForSelector('[data-act="tog-staff"]', { state: 'attached', timeout: 10000 });
        const ms = Date.now() - t0;
        bien(ms < 3000 && !c.errores.length, `La preparación abre con 36 personas y 160 equipos (${ms} ms)`);
      }
      await c.ctx.close();
    }
  } finally { await browser.close(); }
  console.log(fallas ? `\n❌ ${fallas} fallas` : '\n✅ Cupos de personal y bodega OK');
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
