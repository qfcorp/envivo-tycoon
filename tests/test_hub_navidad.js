/* Prueba de la Navidad en el hub de Inicio (Hub.escena en js/hub.js).
   - Node: con Art.temaNavidad(true) la escena trae nieve, luces, corona, arbolito, gorro y ~22 copos; apagado no hay nada "hqn-".
   - Navegador 390x844: ?fecha=2026-12-10 (tema) y ?fecha=2026-11-20 (sin tema); las etiquetas, insignias y el botón "⋯" siguen
     ahí, se pueden tocar, no hay errores de JS. Capturas en /home/claude/shots/hub/.
   Uso:  NODE_PATH=/opt/node22/lib/node_modules node tests/test_hub_navidad.js */
'use strict';
const path = require('path');
const fs = require('fs');
require('./lib_sin_promo'); // sin la ventana de la promo de referidos (la prueba no trata de eso)
const { chromium } = require('playwright');
const G = require('../js/logic.js');
const D = require('../js/decoracion.js');

const RAIZ = path.resolve(__dirname, '..');
const OUT = '/home/claude/shots/hub';
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://envivo.test';
let fallas = 0, aciertos = 0;
function bien(c, msg) { if (c) { aciertos++; console.log('✅', msg); } else { fallas++; console.error('❌', msg); } }
const ETAPAS = ['garaje', 'oficina', 'estudio', 'centro'];
const TAM = [0, 15, 23, 31];
const GENTE = [1, 3, 5, 8];
function partida(etapa, o) {
  o = o || {};
  const s = G.newGame(11);
  if (etapa > 0) {
    s.chapter = Math.min(4, etapa + 1); s.day = o.noche ? 20 : 21; s.money = 20000; s.rep = 40 + etapa * 10;
    s.stats.events = 30; s.stats.fiveStars = 10;
    s.productora = 'Tukán Producciones';
    for (let i = 1; i < GENTE[etapa]; i++) s.staff.push({ id: 100 + i, name: 'Persona ' + i, role: ['camarografo', 'asistente', 'tecnico'][i % 3], tier: 'junior', skill: 2, wage: 15, morale: 90, events: 1 });
    ['cam_basic', 'cam_pro', 'cam_cine'].slice(0, Math.min(etapa + 1, 3)).forEach((c, i) => s.equip.push({ id: 900 + i, type: c, condition: 90 }));
    if (etapa >= 2) s.equip.push({ id: 1500, type: etapa === 3 ? 'veh_sprinto_ob_usada' : 'veh_camioneta_carga', condition: 90 });
    let k = 0;
    while (s.staff.length + s.equip.length < TAM[etapa] + 1) s.equip.push({ id: 1000 + k++, type: 'mics', condition: 90 });
    ['cafetera', 'flores', 'sofa'].concat(etapa >= 2 ? ['neon', 'tv'] : []).forEach((x) => D.comprar(s, x));
  }
  if (o.danado) s.equip[0].condition = 15;
  if (o.sinOfertas) s.contracts = [];
  return { save: G.serialize(s), venue: G.venue(s) };
}


async function abrir(browser, save, fecha) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'es-EC' });
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', (e) => errores.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon|fonts\.g|ERR_/.test(m.text())) errores.push(m.text()); });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await ctx.route(BASE + '/**', async (route) => {
    const u = new URL(route.request().url());
    const json = (st, d) => route.fulfill({ status: st, contentType: 'application/json', body: JSON.stringify(d) });
    if (u.pathname === '/' || u.pathname === '/index.html') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(RAIZ, 'index.html')) });
    if (u.pathname.startsWith('/api/')) {
      if (u.pathname === '/api/estado') return json(200, { ok: true, tienda: { productos: [], premium: [] }, logueado: false, entregas: [], inventario: [], plux: { disponible: false, ambiente: 'sandbox' } });
      if (u.pathname === '/api/partida') return json(200, { ok: true, datos: null });
      if (u.pathname === '/api/chat') return json(200, { ok: true, mensajes: [] });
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
      localStorage.setItem('envivo_lang', 'es'); localStorage.setItem('envivo_tycoon_save_v1', sv);
      localStorage.setItem('envivo_aviso_cuenta', '3'); localStorage.setItem('envivo_guia_v1', '"hecha"');
    } catch (e) { /* nada */ }
  }, save);
  await page.goto(BASE + '/?fecha=' + fecha, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.hubcard svg.hub-svg', { timeout: 8000 });
  await page.waitForTimeout(700);
  for (let i = 0; i < 6; i++) { const x = await page.$('#overlay.on [data-act^="close"]') || await page.$('#overlay.on button:has-text("Entendido")'); if (!x) break; await x.click(); await page.waitForTimeout(150); }
  await page.click('nav button[data-tab="inicio"]');
  await page.waitForTimeout(250);
  await page.evaluate(() => window.scrollTo(0, 0));
  return { ctx, page, errores };
}
const congelar = (page) => page.evaluate(() => { const t = document.getElementById('toast'); if (t) t.style.display = 'none'; document.getAnimations().forEach((a) => { try { a.pause(); a.currentTime = 2500; } catch (e) { /* nada */ } }); });

(async () => {
  // ---- Node ----
  const Art = require('../js/art.js') && globalThis.Art;
  require('../js/hub.js');
  const Hub = globalThis.Hub;
  if (Hub && Hub.escena) {
    for (let etapa = 0; etapa < 4; etapa++) {
      const st = G.deserialize ? G.deserialize(partida(etapa).save) : null;
      if (!st) break;
      const info = { etapa, nombre: 'Tukán', local: 'Garaje', ofertas: 2, danos: 0 };
      Art.temaNavidad(false); const off = Hub.escena(st, info);
      Art.temaNavidad(true); const on = Hub.escena(st, info);
      Art.temaNavidad(null);
      bien(/hub-svg/.test(off) && !/hqn-|hq-nav/.test(off), `node ${ETAPAS[etapa]}: sin tema no hay nada navideño`);
      const nc = (on.match(/class="hqn-nv"/g) || []).length;
      bien(nc >= 20 && nc <= 25 && /hqn-luz/.test(on) && /hqn-arbol/.test(on) && /hqn-fachada/.test(on) && /hqn-suelo/.test(on), `node ${ETAPAS[etapa]}: con tema salen ${nc} copos, luces, árbol, techo y suelo`);
      bien((on.match(/<(circle|path|rect|g|text)\b/g) || []).length - (off.match(/<(circle|path|rect|g|text)\b/g) || []).length < 220, `node ${ETAPAS[etapa]}: el adorno suma pocos elementos`);
    }
  }
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  try {
    for (let etapa = 0; etapa < 4; etapa++) {
      for (const noche of [false, true]) {
        const tag = `${ETAPAS[etapa]} ${noche ? 'noche' : 'día'}`;
        const save = partida(etapa, { noche }).save;
        for (const [fecha, tema] of [['2026-12-10', true], ['2026-11-20', false]]) {
          const a = await abrir(browser, save, fecha);
          const i = await a.page.evaluate(() => {
            const svg = document.querySelector('.hubcard svg.hub-svg');
            const xml = new DOMParser().parseFromString(svg.outerHTML, 'image/svg+xml');
            const r = (el) => { const b = el.getBoundingClientRect(); return { w: b.width, h: b.height }; };
            return { xmlOk: !xml.querySelector('parsererror'), nav: svg.querySelectorAll('[class*="hqn-"]').length, copos: svg.querySelectorAll('.hqn-nv').length, noche: svg.dataset.noche,
              btn: [...document.querySelectorAll('.hub .hs')].map((b) => ({ k: b.dataset.hub, w: r(b).w, h: r(b).h, t: b.querySelector('.hs-pill').textContent.trim(), badge: (b.querySelector('.hs-b') || {}).textContent || '' })),
              mas: !!document.querySelector('.hub-mas'), tema: document.documentElement.getAttribute('data-tema') };
          });
          bien(i.xmlOk, `${tag} ${tema ? 'con' : 'sin'} tema: el SVG es XML válido`);
          if (tema) {
            bien(i.tema === 'navidad' && i.nav > 40 && i.copos >= 20 && i.copos <= 25, `${tag}: tema activo, ${i.nav} elementos navideños, ${i.copos} copos`);
            bien(i.btn.length === 12 && i.mas && i.btn.every((b) => b.w >= 44 && b.h >= 44 && b.t), `${tag}: los 12 lugares y "⋯" siguen, con etiqueta y 44 px`);
            // Los toques siguen funcionando: Clientes lleva a su pestaña, Misiones abre su hoja y "⋯" abre Más
            await a.page.click('.hs[data-hub="clientes"]'); await a.page.waitForTimeout(150);
            const tab = await a.page.evaluate(() => (document.querySelector('main section.on') || {}).id);
            bien(tab === 'tab-clientes', `${tag}: tocar Clientes abre su pestaña`);
            await a.page.click('nav button[data-tab="inicio"]'); await a.page.waitForTimeout(200);
            await a.page.click('.hs[data-hub="misiones"]'); await a.page.waitForTimeout(200);
            const hoja = await a.page.evaluate(() => { const h = document.getElementById('hubSheet'); return !!(h && h.classList.contains('on')); });
            bien(hoja, `${tag}: tocar Misiones abre su hoja`);
            await a.page.evaluate(() => window.Hub.cerrar());
            await a.page.click('.hub-mas'); await a.page.waitForTimeout(200);
            const mas = await a.page.evaluate(() => { const h = document.getElementById('hubSheet'); return !!(h && h.classList.contains('on') && h.dataset.lugar === 'mas'); });
            bien(mas, `${tag}: tocar "⋯" abre Más`);
            await a.page.evaluate(() => window.Hub.cerrar());
            await a.page.click('nav button[data-tab="inicio"]'); await a.page.waitForTimeout(200);
            await a.page.evaluate(() => window.scrollTo(0, 0));
          } else {
            bien(i.nav === 0 && i.tema !== 'navidad', `${tag}: sin tema no hay nada navideño`);
          }
          bien(a.errores.length === 0, `${tag} ${tema ? 'con' : 'sin'} tema: sin errores de JS ${a.errores.join(' ; ')}`);
          await congelar(a.page);
          await a.page.screenshot({ path: path.join(OUT, `inicio_${ETAPAS[etapa]}_${noche ? 'noche' : 'dia'}_${tema ? 'navidad' : 'normal'}.png`) });
          await a.ctx.close();
        }
      }
    }
  } finally { await browser.close(); }
  console.log(`\n${aciertos} bien, ${fallas} mal`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
