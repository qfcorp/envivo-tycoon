/* Prueba de "qué hace cada uno, una mini descripción" (dimi, 24-dic-2026).
     1. Datos: los 14 puestos tienen su frase (rol.<clave>.uso, máx. 90 caracteres) en los 10 idiomas, sin repetir.
     2. Computadora y celular: la frase y el "?" salen en Mi equipo, Contratar (también al elegir el puesto), Capacitar y
        al armar un evento; el "?" abre la hoja, no marca a la persona y nada se sale de la pantalla.
     3. En inglés, alemán y ruso se ve traducida.
   Capturas en tests/capturas/puestos_*.png.   Uso: NODE_PATH=/opt/node22/lib/node_modules node tests/test_puestos.js */
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const RAIZ = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'capturas');
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://envivo-puestos.test';
let fallas = 0, buenas = 0;
const bien = (c, m) => { if (c) { buenas++; console.log('✅', m); } else { fallas++; console.error('❌', m); } };
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };

(async () => {
  const browser = await chromium.launch();
  const errores = [];
  async function cerrarAvisos(page) {
    for (let k = 0; k < 6; k++) {
      const b = page.locator('#overlay.on [data-act="close"], #overlay.on [data-act="close-dia"], #overlay.on [data-act="close-story"]');
      if (!(await b.count())) break;
      await b.first().click(); await page.waitForTimeout(80);
    }
  }
  const paso = async (page, k) => { await page.click(`#prepPasos [data-k="${k}"]`); await page.waitForTimeout(120); };
  const preparar = async (page) => { await page.click('nav button[data-tab="clientes"]'); await page.locator('[data-act="prep"]').first().click(); await page.waitForSelector('#prepPie'); };
  async function abrir(movil) {
    const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block', locale: 'es-EC' }, movil ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } }));
    await ctx.addInitScript(() => { window.__ENVIVO_FECHA = '2026-06-10'; });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route(BASE + '/**', (r) => {
      const p = new URL(r.request().url()).pathname;
      if (p === '/vacia.html') return r.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
      const f = path.join(RAIZ, decodeURIComponent(p).replace(/^\/+/, '') || 'index.html');
      if (p.startsWith('/api/') || !f.startsWith(RAIZ + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return r.abort('failed');
      return r.fulfill({ contentType: TIPOS[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => errores.push(e.message));
    await page.goto(BASE + '/index.html');
    await page.waitForFunction(() => window.__game && window.__game.state);
    const st = await page.evaluate(() => {
      const G = window.Game, s = G.newGame(7);
      s.chapter = 3; s.chapterSeen = 3; s.rep = 40; s.money = 90000; s.stats.events = 5;
      s.equip = [];
      const id = () => { s.idc = (s.idc || 0) + 1; return s.idc; };
      ['cam_zony_hxr_mk2500', 'cam_zony_hxr_mk2500', 'cam_zony_hxr_mk2500', 'cam_zony_pxv_z760', 'dron_dgi_micro_4_pro', 'sw_vmax_pro_pc', 'cam_blackmagia_estudio_4k_g3', 'lente_kit_mft', 'audio_pro', 'mics', 'encoder', 'router4g', 'ups', 'cam_zony_hdk_3200', 'cam_zony_hxr_mk2500', 'cam_blackmagia_estudio_4k_g3'].forEach((type) => s.equip.push({ id: id(), type, condition: 95 }));
      const ROLES = ['tecnico_transmision', 'operador_repeticion', 'runner', 'shader', 'coordinador_piso', 'operador_graficos', 'director', 'cablero', 'piloto_dron', 'camarografo', 'operador_ptz', 'microfonista', 'sonidista', 'productor', 'camarografo', 'sonidista', 'director', 'camarografo'];
      ROLES.forEach((role, i) => s.staff.push({ id: id(), name: 'Persona ' + (i + 1), role, skill: 1 + (i % 5), tier: 'semi_senior', wage: 60, morale: 90, events: 10, eventos_nacionales: 10, eventos_internacionales: 0 }));
      s.contracts = [];
      const c = G.addContract(s, 'barrial');
      Object.assign(c, { cams: 2, daysLeft: 5, rival: false, story: false, outdoor: true });
      return G.serialize(s);
    });
    await page.goto(BASE + '/vacia.html');
    await page.evaluate((x) => localStorage.setItem('envivo_tycoon_save_v1', x), st);
    await page.goto(BASE + '/index.html');
    await page.waitForFunction(() => window.__game && window.__game.state && window.__game.state.rep === 40);
    await page.waitForTimeout(300);
    await cerrarAvisos(page);
    await preparar(page);
    return { ctx, page };
  }

  // 1. Datos
  const D = require('../js/datos.js');
  const G = require('../js/logic.js');
  const roles = Object.keys(G.ROLES), IDIOMAS = ['de', 'en', 'fr', 'id', 'it', 'pt-BR', 'ru', 'tr', 'zh-CN'];
  globalThis.I18N_JUEGO = {};
  IDIOMAS.forEach((l) => require('../js/lang/juego/' + l + '.js'));
  const tablas = Object.assign({ es: D.TEXTOS }, globalThis.I18N_JUEGO);
  bien(roles.length === 14 && Object.keys(tablas).length === 10, `${roles.length} puestos en ${Object.keys(tablas).length} idiomas`);
  Object.keys(tablas).forEach((l) => {
    const fr = roles.map((k) => tablas[l]['rol.' + k + '.uso']);
    bien(fr.every((x) => x && [...x].length <= 90) && new Set(fr).size === roles.length && (l === 'es' || fr.every((x, i) => x !== D.TEXTOS['rol.' + roles[i] + '.uso'])), `${l}: cada puesto con su frase corta`);
  });

  for (const movil of [false, true]) {
    const donde = movil ? 'celular' : 'computadora';
    const { ctx, page } = await abrir(movil);
    const cabe = async (d) => bien(await page.evaluate(() => { const m = document.getElementById('modal'); return document.documentElement.scrollWidth <= window.innerWidth && m.scrollWidth <= m.clientWidth + 1; }), `${donde}: ${d}: nada se sale de la pantalla`);
    // Fichas con su puesto: la frase que se ve es la del puesto, completa
    const frases = (caja, uso) => page.evaluate(([c, u]) => [...document.querySelectorAll(c)].map((n) => {
      const q = n.querySelector('[data-ayuda-item^="rol:"]'), x = n.querySelector(u), k = q && q.dataset.ayudaItem.slice(4);
      return { k, bien: !!(x && k && x.textContent === window.Game.ROLES[k].uso && x.getBoundingClientRect().height > 10 && x.scrollHeight <= x.clientHeight + 1 && q.getAttribute('aria-label')) };
    }), [caja, uso]);
    const revisar = async (d, caja, uso) => { const f = await frases(caja, uso), malas = f.filter((x) => !x.bien); bien(f.length && !malas.length, `${donde}: ${d}: ${f.length} fichas con su frase completa ${malas.map((x) => x.k).join()}`); return f; };
    const hoja = async (d, loc) => {
      await loc.click(); await page.waitForSelector('.ay-velo .ay-item'); await page.waitForTimeout(300);
      const t = await page.locator('.ay-velo .ay-item').innerText();
      const r = await page.evaluate(() => window.Game.ROLES.runner);
      bien([r.name, r.uso, r.desc, r.siFalta].every((x) => t.includes(x)), `${donde}: ${d}: el «?» del runner explica qué hace y qué pasa si falta`);
    };
    const cerrarHoja = () => page.locator('.ay-velo .btn.main').click();

    // Armar un evento
    const P = '.prep-paso[data-paso="personal"]';
    const f = await revisar('armar evento', `${P} label.pick`, '.pkuso');
    bien(new Set(f.map((x) => x.k)).size === 14, `${donde}: armar evento: están los 14 puestos`);
    await cabe('armar evento');
    const fila = page.locator(`${P} label.pick:has([data-ayuda-item="rol:runner"])`).first(), era = await fila.locator('input').isChecked();
    await hoja('armar evento', fila.locator('[data-ayuda-item]')); await cerrarHoja();
    bien(await fila.locator('input').isChecked() === era, `${donde}: el «?» no marca ni desmarca a la persona`);
    await fila.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(OUT, `puestos_evento_${donde}.png`) });
    await page.locator('#modal [data-act="close"]').first().click();

    // Mi equipo
    await page.evaluate(() => window.EnVivoIr('personal', 'equipo'));
    await page.waitForSelector('#tab-personal .sgrid');
    await revisar('Mi equipo', '#tab-personal .staffc', '.roluso');
    await cabe('Mi equipo');
    const run = page.locator('#tab-personal .staffc [data-ayuda-item="rol:runner"]').first();
    await run.evaluate((n) => n.closest('.staffc').scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT, `puestos_equipo_${donde}.png`) });
    await hoja('Mi equipo', run);
    await page.screenshot({ path: path.join(OUT, `puestos_hoja_${donde}.png`) });
    await cerrarHoja();

    // Contratar
    await page.evaluate(() => window.EnVivoIr('personal', 'contratar'));
    await page.waitForSelector('#rolBuscar');
    if (await page.locator('#tab-personal .cand').count()) await revisar('Contratar', '#tab-personal .cand', '.roluso');
    bien(!(await page.locator('#rolBuscarUso').isVisible()), `${donde}: sin puesto elegido no sale frase`);
    await page.selectOption('#rolBuscar', 'shader');
    bien(await page.locator('#rolBuscarUso').innerText() === D.TEXTOS['rol.shader.uso'], `${donde}: al elegir un puesto para buscar dice qué hace`);
    await page.locator('#tab-personal [data-act="search-staff"]').click();
    await page.waitForTimeout(200);
    bien(await page.locator('#rolBuscarUso').isVisible(), `${donde}: la frase sigue después de buscar`);
    await revisar('Contratar tras buscar', '#tab-personal .cand', '.roluso');
    await cabe('Contratar');
    await page.evaluate(() => { const t = document.getElementById('toast'); if (t) t.style.display = 'none'; window.scrollTo(0, 0); });
    await page.screenshot({ path: path.join(OUT, `puestos_contratar_${donde}.png`) });

    // Capacitar
    await page.evaluate(() => window.EnVivoIr('personal', 'capacitar'));
    await page.waitForTimeout(200);
    if (await page.locator('#tab-personal .capc').count()) { await revisar('Capacitar', '#tab-personal .capc', '.roluso'); await cabe('Capacitar'); }

    // Otros idiomas
    for (const l of ['en', 'de', 'ru']) {
      await page.evaluate((x) => { window.I18N.setIdioma(x); return window.I18N.listo; }, l);
      await page.waitForFunction((x) => window.I18N.idioma === x && window.Game.ROLES.runner.uso !== 'x', l);
      await cerrarAvisos(page);
      await page.evaluate(() => window.EnVivoIr('personal', 'equipo'));
      const esperado = tablas[l]['rol.runner.uso'];
      await page.waitForFunction((x) => [...document.querySelectorAll('#tab-personal .roluso')].some((n) => n.textContent === x), esperado).catch(() => {});
      bien((await page.locator('#tab-personal .roluso').allTextContents()).includes(esperado), `${donde}: ${l}: la frase sale traducida`);
      await cabe(l);
    }
    await ctx.close();
  }
  bien(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
  await browser.close();
  console.log(`\n${buenas} bien, ${fallas} mal`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
