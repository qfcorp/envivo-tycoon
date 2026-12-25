/* Prueba del tema de Fin de Año (js/tema.js 'finanio', 26 dic - 6 ene; CSS en index.html; sede en js/art.js y js/hub.js).
   - Fechas: 25 dic es Navidad, 26 dic - 6 ene es Fin de Año, 7 ene no hay tema; ?tema=finanio lo fuerza.
   - Saludo: "¡Feliz Fin de Año!" hasta el 31 y "¡Feliz Año 2027!" desde el 1 (y vuelve a salir aunque se cerrara el primero).
   - Sede: fuegos, luces, año y muñeco (globos desde el 1 ene), sin nieve; en las 4 etapas, de día y de noche.
   - Interruptor de ⋯ Más, los 10 idiomas y la app que queda abierta la noche del 25.
   Capturas en /home/claude/shots/finanio/ (o TEMA_SHOTS=carpeta).
   Uso: NODE_PATH=/opt/node22/lib/node_modules node tests/test_tema_fin_anio.js */
'use strict';
const path = require('path');
const fs = require('fs');
require('./lib_sin_promo');
const { chromium } = require('playwright');
const G = require('../js/logic.js');
const Art = require('../js/art.js') && globalThis.Art;

const RAIZ = path.resolve(__dirname, '..');
const OUT = process.env.TEMA_SHOTS || '/home/claude/shots/finanio';
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://envivo.test';
let fallas = 0, aciertos = 0;
const bien = (c, m) => { if (c) { aciertos++; console.log('✅', m); } else { fallas++; console.error('❌', m); } };
const ETAPAS = ['garaje', 'oficina', 'estudio', 'centro'];
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };

function partida(etapa, noche) {
  const s = G.newGame(11);
  if (etapa > 0) {
    s.chapter = Math.min(4, etapa + 1); s.day = noche ? 20 : 21; s.money = 20000; s.rep = 40 + etapa * 10;
    s.stats.events = 30; s.stats.fiveStars = 10; s.productora = 'Tukán Producciones';
    for (let i = 1; i < [1, 3, 5, 8][etapa]; i++) s.staff.push({ id: 100 + i, name: 'Persona ' + i, role: ['camarografo', 'asistente', 'tecnico'][i % 3], tier: 'junior', skill: 2, wage: 15, morale: 90, events: 1 });
    let k = 0;
    while (s.staff.length + s.equip.length < [0, 15, 23, 31][etapa] + 1) s.equip.push({ id: 1000 + k++, type: 'mics', condition: 90 });
  } else if (noche) s.day = 2;
  return G.serialize(s);
}

async function abrir(browser, query, o = {}) {
  const ctx = await browser.newContext({ viewport: o.pc ? { width: 1440, height: 800 } : { width: 390, height: 844 }, deviceScaleFactor: o.pc ? 1 : 2, isMobile: !o.pc, hasTouch: !o.pc, serviceWorkers: 'block', locale: 'es-EC', reducedMotion: o.quieto ? 'reduce' : 'no-preference' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await ctx.route(BASE + '/**', (route) => {
    const rel = decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\/+/, '') || 'index.html';
    const f = path.join(RAIZ, rel);
    if (rel.startsWith('api/') || !fs.existsSync(f) || !fs.statSync(f).isFile()) return route.abort('failed');
    return route.fulfill({ status: 200, contentType: TIPOS[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) errores.push(m.text()); });
  await page.addInitScript(([sv, lang, hoy]) => {
    if (hoy) window.__ENVIVO_FECHA = hoy;
    try {
      localStorage.setItem('envivo_lang', lang); localStorage.setItem('envivo_aviso_cuenta', '3'); localStorage.setItem('envivo_guia_v1', '"hecha"');
      if (sv && !localStorage.getItem('envivo_tycoon_save_v1')) localStorage.setItem('envivo_tycoon_save_v1', sv);
    } catch (e) { /* nada */ }
  }, [o.save || null, o.lang || 'es', o.hoy || null]);
  await page.goto(BASE + '/index.html?' + query, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(o.espera || 900);
  return { ctx, page, errores };
}
const cerrarVentanas = async (page) => {
  for (let i = 0; i < 6; i++) { const x = await page.$('#overlay.on [data-act^="close"]') || await page.$('#overlay.on button:has-text("Entendido")'); if (!x) break; await x.click(); await page.waitForTimeout(200); }
};
const tema = (page) => page.evaluate(() => document.documentElement.getAttribute('data-tema'));

(async () => {
  // Node: la sede con el tema forzado
  for (let e = 0; e < 4; e++) for (const day of [1, 2]) {
    const st = { chapter: e + 1, day, staff: [{}], equip: [], productora: 'Tukán' };
    Art.temaFinAnio(true); const on = Art.hq(st); Art.temaFinAnio(false); const off = Art.hq(st); Art.temaFinAnio(null);
    bien(/hqf-fx/.test(on) && /hqn-luz/.test(on) && /hqf-viejo|hqf-globos/.test(on) && !/hq-nav|#f4f8ff/.test(on) && !/hqf-|hqn-/.test(off), `node ${ETAPAS[e]} día ${day}: fuegos, luces y muñeco, sin nieve; apagado no hay nada`);
  }
  const browser = await chromium.launch();
  try {
    for (const [q, t, saludo] of [['fecha=2026-12-25', 'navidad', 'Felices fiestas'], ['fecha=2026-12-26', 'finanio', 'Feliz Fin de Año'], ['fecha=2026-12-27', 'finanio', 'Feliz Fin de Año'], ['fecha=2026-12-31', 'finanio', 'Feliz Fin de Año'],
      ['fecha=2027-01-01', 'finanio', 'Feliz Año 2027'], ['fecha=2027-01-06', 'finanio', 'Feliz Año 2027'], ['fecha=2027-01-07', null, null], ['fecha=2027-12-28', 'finanio', 'Feliz Fin de Año'],
      ['fecha=2028-01-02', 'finanio', 'Feliz Año 2028'], ['fecha=2026-06-10&tema=finanio', 'finanio', 'Feliz Año 2026'], ['fecha=2026-12-28&tema=normal', null, null]]) {
      const a = await abrir(browser, q);
      const txt = await a.page.evaluate(() => (document.querySelector('.navi-saludo') || {}).textContent || '');
      bien((await tema(a.page)) === t && (saludo ? txt.includes(saludo) : !txt), `?${q} → ${t}${saludo ? ' · «' + saludo + '»' : ''}`);
      bien(!a.errores.length, `?${q}: sin errores ${a.errores.join(' ; ')}`);
      if (q === 'fecha=2026-12-26') await a.page.screenshot({ path: path.join(OUT, 'bienvenida.png') });
      await a.ctx.close();
    }
    // Las 4 etapas, de día y de noche
    for (let e = 0; e < 4; e++) for (const noche of [false, true]) {
      const a = await abrir(browser, 'fecha=' + (e === 3 ? '2027-01-02' : '2026-12-28'), { save: partida(e, noche) });
      await cerrarVentanas(a.page);
      const i = await a.page.evaluate(() => {
        const svg = document.querySelector('.hubcard svg.hub-svg'); if (!svg) return null;
        const xml = new DOMParser().parseFromString(svg.outerHTML, 'image/svg+xml');
        const lugares = [...document.querySelectorAll('.hub .hs')].map((b) => b.getBoundingClientRect());
        return { xml: !xml.querySelector('parsererror'), fx: svg.querySelectorAll('.hqf-fx').length, anio: (svg.querySelector('.hqf-anio') || {}).textContent, viejo: !!svg.querySelector('.hqf-viejo'), globos: !!svg.querySelector('.hqf-globos'),
          nieve: svg.querySelectorAll('.hq-nav').length, corre: document.getAnimations().filter((x) => x.animationName === 'hqf-fx').length, lugares: lugares.length, ok44: lugares.every((r) => r.width >= 44 && r.height >= 44), ancho: document.documentElement.scrollWidth };
      });
      const tag = `${ETAPAS[e]} ${noche ? 'noche' : 'día'}`;
      bien(i && i.xml && i.fx === 5 && i.corre === 5 && i.anio === '2027' && !i.nieve && (e === 3 ? i.globos && !i.viejo : i.viejo && !i.globos), `${tag}: 5 fuegos en movimiento, el año 2027 y ${e === 3 ? 'globos (enero)' : 'año viejo (diciembre)'} ${JSON.stringify(i)}`);
      bien(i && i.lugares === 12 && i.ok44 && i.ancho <= 390, `${tag}: los 12 lugares siguen y nada se sale de la pantalla`);
      await a.page.click('.hs[data-hub="clientes"]'); await a.page.waitForTimeout(200);
      bien(await a.page.evaluate(() => (document.querySelector('main section.on') || {}).id) === 'tab-clientes', `${tag}: los toques funcionan (Clientes)`);
      if (e === 2 && noche) await a.page.screenshot({ path: path.join(OUT, 'clientes.png') });
      await a.page.click('nav button[data-tab="inicio"]'); await a.page.waitForTimeout(200);
      await a.page.evaluate(() => { window.scrollTo(0, 0); const t = document.getElementById('toast'); if (t) t.style.display = 'none'; document.getAnimations().forEach((x) => { try { x.pause(); x.currentTime = 1500; } catch (err) { /* nada */ } }); });
      await a.page.screenshot({ path: path.join(OUT, `inicio_${ETAPAS[e]}_${noche ? 'noche' : 'dia'}.png`) });
      bien(!a.errores.length, `${tag}: sin errores ${a.errores.join(' ; ')}`);
      await a.ctx.close();
    }
    // Cerrar el saludo, que vuelva el 1 de enero, e interruptor
    {
      const a = await abrir(browser, 'fecha=2026-12-28', { save: partida(1, true) });
      await cerrarVentanas(a.page);
      await a.page.click('.navi-saludo [data-act="saludo_ok"]'); await a.page.waitForTimeout(200);
      const n = () => a.page.locator('.navi-saludo [data-act="saludo_ok"]').count();
      bien(await n() === 0, 'el ✕ cierra el saludo');
      await a.page.goto(BASE + '/index.html?fecha=2026-12-30'); await a.page.waitForTimeout(900);
      bien(await n() === 0, 'el 30 dic sigue cerrado');
      await a.page.goto(BASE + '/index.html?fecha=2027-01-01'); await a.page.waitForTimeout(900);
      bien(await n() === 1, 'el 1 ene sale el saludo nuevo');
      await cerrarVentanas(a.page);
      await a.page.click('.hub-mas'); await a.page.waitForTimeout(300);
      const b = a.page.locator('[data-act="tema"]').first();
      bien(/Decoración de Fin de Año: Autom/.test(await b.textContent()), 'el interruptor dice «Decoración de Fin de Año»');
      await b.click(); await a.page.waitForTimeout(300);
      bien((await tema(a.page)) === null && await a.page.locator('.hqf-fx').count() === 0, 'apagarlo quita la decoración y los fuegos sin recargar');
      await b.click(); await a.page.waitForTimeout(300);
      bien((await tema(a.page)) === 'finanio', 'y se vuelve a prender');
      await a.ctx.close();
    }
    // La app queda abierta el 25 y se vuelve a ella el 26
    {
      const a = await abrir(browser, 'x=1', { save: partida(1, true), hoy: '2026-12-25' });
      await cerrarVentanas(a.page);
      bien((await tema(a.page)) === 'navidad', 'el 25 es Navidad');
      await a.page.evaluate(() => { window.__ENVIVO_FECHA = '2026-12-26'; document.dispatchEvent(new Event('visibilitychange')); });
      bien((await tema(a.page)) === 'finanio', 'app abierta desde el 25: al volver el 26 ya está Fin de Año');
      await a.page.waitForTimeout(300);
      bien(await a.page.locator('.hub-svg .hqf-fx').count() === 5 && await a.page.locator('.hub-svg .hq-nav').count() === 0, 'y la sede también se redibuja');
      await a.page.evaluate(() => { window.__ENVIVO_FECHA = '2027-01-01'; document.dispatchEvent(new Event('visibilitychange')); });
      await a.page.waitForTimeout(300);
      bien(/Feliz Año 2027/.test(await a.page.locator('.navi-saludo').first().textContent()) && await a.page.locator('.hqf-globos').count() === 1, 'y el 1 ene pasa a «¡Feliz Año 2027!» con globos');
      await a.ctx.close();
    }
    // Las luces de la barra no tapan las pestañas de cada sección (arriba y con la página bajada), en celular y en computadora
    for (const pc of [false, true]) for (const [t, fecha] of [['navidad', '2026-12-24'], ['finanio', '2026-12-28'], ['sanvalentin', '2027-02-10']]) {
      const a = await abrir(browser, 'fecha=' + fecha, { save: partida(3, true), pc });
      await cerrarVentanas(a.page);
      let vistas = 0, peor = 99; const donde = [];
      for (const tab of ['clientes', 'personal', 'bodega', 'tienda', 'online']) {
        const btn = a.page.locator(`nav button[data-tab="${tab}"]`); if (!await btn.count()) continue;
        await btn.click(); await a.page.waitForTimeout(250);
        for (const y of [0, 300]) {
          await a.page.evaluate((v) => window.scrollTo(0, v), y); await a.page.waitForTimeout(80);
          const g = await a.page.evaluate(() => { const x = document.querySelector('main section.on .subnav, main section.on .subbar > *'); return x ? x.getBoundingClientRect().top - document.querySelector('header').getBoundingClientRect().bottom : null; });
          if (g !== null) { vistas++; if (g < peor) peor = g; if (g < 3) donde.push(tab + '@' + y + ':' + g.toFixed(1)); }
        }
        if (tab === 'personal') { await a.page.evaluate(() => window.scrollTo(0, 0)); await a.page.waitForTimeout(100); await a.page.screenshot({ path: path.join(OUT, `pestanas_${t}_${pc ? 'pc' : 'celular'}.png`) }); }
      }
      bien(vistas >= 4 && !donde.length, `${t} en ${pc ? 'computadora' : 'celular'}: las luces no tapan las pestañas (${vistas} vistas, separación mínima ${peor.toFixed(1)} px) ${donde.join(' ')}`);
      bien(await a.page.evaluate(() => getComputedStyle(document.body, '::after').zIndex) === '-1', `${t}: lo que cae va detrás del contenido`);
      await a.ctx.close();
    }
    for (const lang of ['es', 'en', 'pt-BR', 'fr', 'de', 'it', 'ru', 'tr', 'id', 'zh-CN']) {
      const a = await abrir(browser, 'fecha=2027-01-01', { lang, save: partida(1, true) });
      const r = await a.page.evaluate(() => { const x = document.querySelector('.navi-saludo'); return x ? { t: x.textContent, w: x.scrollWidth <= x.clientWidth } : null; });
      bien(r && /2027/.test(r.t) && !/tema\.|\{/.test(r.t) && r.w, `${lang}: ${r && r.t}`);
      await a.ctx.close();
    }
    { const a = await abrir(browser, 'fecha=2026-12-28', { save: partida(1, true), quieto: true });
      bien(await a.page.evaluate(() => document.getAnimations().filter((x) => /^(fa-|hqf-|hqn-)/.test(x.animationName || '')).length) === 0, 'con «reducir movimiento» no hay animaciones del tema');
      await a.ctx.close(); }
  } finally { await browser.close(); }
  console.log(`\n${aciertos} bien, ${fallas} mal`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
