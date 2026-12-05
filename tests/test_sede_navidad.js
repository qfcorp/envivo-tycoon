/* Prueba de la sede en Navidad (Art.hq en js/art.js): nieve, luces, corona, arbolito y gorro de Papá Noel.
   - Node: con el tema forzado (Art.temaNavidad / estado.temaNavidad) aparecen los elementos navideños; apagado no sale nada.
   - Navegador (390x844): data-tema="navidad" puesto antes de que cargue el juego; el SVG es válido, los textos
     del letrero y las insignias siguen, y se sacan capturas de día y noche en /home/claude/shots/sede/.
   Uso:  NODE_PATH=/opt/node22/lib/node_modules node tests/test_sede_navidad.js */
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const G = require('../js/logic.js');
const D = require('../js/decoracion.js');
const Art = require('../js/art.js') && globalThis.Art;

const RAIZ = path.resolve(__dirname, '..');
const OUT = '/home/claude/shots/sede';
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://envivo.test';
let fallas = 0, aciertos = 0;
function bien(c, msg) { if (c) { aciertos++; console.log('✅', msg); } else { fallas++; console.error('❌', msg); } }
const bal = (svg) => { const o = (svg.match(/<(?!\/|!|\?)[a-zA-Z][^>]*[^/]>/g) || []).filter((t) => !/^<(path|circle|rect|ellipse|stop|use|line)\b/.test(t)).length; const c = (svg.match(/<\/[a-zA-Z]+>/g) || []).length; return o === c; };

// ---- Node ----
const ETAPAS = ['garaje', 'oficina', 'estudio', 'centro'];
for (let etapa = 0; etapa < 4; etapa++) {
  for (const dia of [1, 2]) {
    const st = { chapter: etapa + 1, day: dia, staff: [{}], equip: [], productora: 'Tukán' };
    const tag = `${ETAPAS[etapa]} ${dia % 2 ? 'día' : 'noche'}`;
    Art.temaNavidad(false);
    const off = Art.hq(st);
    Art.temaNavidad(true);
    const on = Art.hq(st);
    Art.temaNavidad(null);
    bien(!/hq-nav|hqn-/.test(off), `${tag}: sin tema no hay nada navideño`);
    bien(/hqn-copos/.test(on) && /hqn-luz/.test(on) && /hqn-arbol/.test(on) && /hqn-fachada/.test(on) && /hqn-suelo/.test(on), `${tag}: con el tema salen nieve, luces, árbol, suelo y fachada`);
    bien((on.match(/class="hqn-nv"/g) || []).length >= 20 && (on.match(/class="hqn-nv"/g) || []).length <= 30, `${tag}: entre 20 y 30 copos`);
    bien(on.includes('>TUKÁN<') || on.includes('TUKÁN'), `${tag}: el letrero sigue`);
    bien(bal(on) && on.startsWith('<svg') && on.trim().endsWith('</svg>'), `${tag}: SVG con etiquetas balanceadas`);
    const sinId = (x) => x.replace(/(id="|url\(#)[A-Za-z0-9_-]+/g, '$1X');
    bien(sinId(Art.hq(Object.assign({}, st, { temaNavidad: true }))) === sinId(on) && sinId(Art.hq(Object.assign({}, st, { temaNavidad: false }))) === sinId(off), `${tag}: el campo temaNavidad del estado también fuerza el tema`);
  }
}
{ // con el árbol de temporada no se encima
  const st = { chapter: 2, day: 1, staff: [{}], equip: [], temaNavidad: true, temporada: { cosmeticos: ['arbol'] } };
  const a = Art.hq(st), b = Art.hq(Object.assign({}, st, { temporada: { cosmeticos: [] } }));
  bien(/hq-arbol/.test(a) && /translate\(22 141\)/.test(a) && /translate\(336 141\)/.test(b), 'con el árbol de temporada el arbolito navideño se corre a la izquierda');
}
bien(Art.temaNavidad(null) === false, 'en Node sin documento el tema está apagado por defecto');

function partida(etapa, noche) {
  const s = G.newGame(7);
  s.chapter = Math.min(4, etapa + 1); s.day = 20 + (noche ? 0 : 1); s.money = 20000; s.rep = 40;
  s.stats.events = 30; s.stats.fiveStars = 10; s.productora = 'Tukán Producciones';
  for (let i = 1; i < [1, 3, 5, 8][etapa]; i++) s.staff.push({ id: 100 + i, name: 'Persona ' + i, role: 'asistente', tier: 'junior', skill: 2, wage: 15, morale: 90, events: 1 });
  let k = 0; const TAM = [0, 15, 23, 31];
  while (s.staff.length + s.equip.length < TAM[etapa] + 1) s.equip.push({ id: 1000 + k++, type: 'mics', condition: 90 });
  ['cafetera', 'flores', 'sofa'].forEach((x) => D.comprar(s, x));
  return G.serialize(s);
}

async function abrir(browser, save, tema) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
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
      const tipo = { '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' }[path.extname(f)] || 'application/octet-stream';
      return route.fulfill({ status: 200, contentType: tipo, body: fs.readFileSync(f) });
    }
    return route.fulfill({ status: 404, body: '' });
  });
  await page.addInitScript(([sv, t]) => {
    window.__ENVIVO_FECHA = t ? '2026-12-10' : '2026-06-10';   // fecha fija: el tema no depende del día en que se corre la prueba
    try {
      localStorage.setItem('envivo_lang', 'es'); localStorage.setItem('envivo_tycoon_save_v1', sv);
      localStorage.setItem('envivo_aviso_cuenta', '3'); localStorage.setItem('envivo_guia_v1', '"hecha"');
    } catch (e) { /* nada */ }
    if (t) { const poner = () => document.documentElement.setAttribute('data-tema', 'navidad'); if (document.documentElement) poner(); else new MutationObserver((m, o) => { if (document.documentElement) { poner(); o.disconnect(); } }).observe(document, { childList: true }); }
  }, [save, tema]);
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.hqcard svg.hq', { timeout: 8000 });
  await page.waitForTimeout(600);
  for (let i = 0; i < 6; i++) { const x = await page.$('#overlay.on [data-act^="close"]'); if (!x) break; await x.click(); await page.waitForTimeout(200); }
  await page.evaluate(() => window.scrollTo(0, 0));
  return { ctx, page, errores };
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  try {
    for (let etapa = 0; etapa < 4; etapa++) {
      for (const noche of [false, true]) {
        const tag = `${ETAPAS[etapa]} ${noche ? 'noche' : 'día'}`;
        const save = partida(etapa, noche);
        const a = await abrir(browser, save, true);
        // La sede de Inicio la dibuja js/hub.js; Art.hq se ve en otros lados (aviso de cuenta, compartir, visitas): se pinta aparte
        await a.page.evaluate(() => { const d = document.createElement('div'); d.id = 'nav-prueba'; d.style.cssText = 'position:fixed;left:0;top:0;width:390px;z-index:99999;background:#0d0f14;padding:6px'; d.innerHTML = window.Art.hq(window.__game.state); document.body.appendChild(d); });
        const info = await a.page.evaluate(() => {
          const svg = document.querySelector('#nav-prueba svg.hq');
          const fx = new DOMParser().parseFromString(svg.outerHTML, 'image/svg+xml');
          return { xmlOk: !fx.querySelector('parsererror'), copos: svg.querySelectorAll('.hqn-nv').length, luces: svg.querySelectorAll('.hqn-luz').length, arbol: !!svg.querySelector('.hqn-arbol'),
            texto: [...svg.querySelectorAll('text')].map((t) => t.textContent).join('|'), anim: document.getAnimations().filter((x) => x.effect && x.effect.target && svg.contains(x.effect.target) && /hqn-/.test(x.animationName || '')).length,
            css: !!document.getElementById('art-hq-navidad'), hubTxt: document.querySelector('.hqcard') ? document.querySelector('.hqcard').innerText : '' };
        });
        bien(info.xmlOk, `${tag}: el SVG de la página es XML válido`);
        bien(info.copos >= 20 && info.luces >= 20 && info.arbol && info.css, `${tag}: ${info.copos} copos, ${info.luces} luces, árbol y CSS en la página`);
        bien(info.anim >= 20, `${tag}: ${info.anim} animaciones navideñas corriendo`);
        bien(/TUKÁN PRODUCCIONES/.test(info.texto) || /EN VIVO/.test(info.texto) || /PRODUCTORA/.test(info.texto), `${tag}: el letrero sigue legible`);
        bien(a.errores.length === 0, `${tag}: sin errores de JS ${a.errores.join(' ; ')}`);
        await a.page.locator('#nav-prueba').screenshot({ path: path.join(OUT, `sede_${ETAPAS[etapa]}_${noche ? 'noche' : 'dia'}.png`) });
        await a.page.evaluate(() => document.getElementById('nav-prueba').remove());
        await a.page.locator('.hqcard').first().screenshot({ path: path.join(OUT, `inicio_${ETAPAS[etapa]}_${noche ? 'noche' : 'dia'}.png`) });
        if (etapa === 3 && !noche) await a.page.screenshot({ path: path.join(OUT, 'pantalla_inicio_dia.png') });
        await a.ctx.close();
        if (etapa === 1) { // sin tema: nada navideño en el juego real
          const b = await abrir(browser, save, false);
          const n = await b.page.evaluate(() => document.querySelectorAll('svg.hq [class*="hqn-"], .hq-nav').length);
          bien(n === 0, `${tag}: sin data-tema no sale nada navideño`);
          await b.ctx.close();
        }
      }
    }
  } finally { await browser.close(); }
  console.log(`\n${aciertos} bien, ${fallas} mal`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
