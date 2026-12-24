/* Prueba de los drones y sus pilotos (reporte de dimi, 24 dic 2026: "tengo dos pilotos colocados y aun así me dice que no
   tengo piloto"; tiene 3 drones). Celular de 390x844, en la preparación de un evento:
     sin_elegir – 3 drones y 2 pilotos: el dron que no se eligió no sale en «no se pueden usar».
     tercero    – con los 3 elegidos: dice que cada piloto vuela un solo dron y ofrece llevar al que está sin marcar.
     contratar  – 3 drones y solo 2 pilotos en el personal: ofrece contratar otro.
     auto       – «Elegir lo mejor» lleva un piloto por dron.
     fibra      – 3 cámaras de sistema y 1 cable (sirve para 2): lo mismo con la fibra.
   Uso:  NODE_PATH=/opt/node22/lib/node_modules node tests/test_dron_piloto.js */
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('./lib_sin_promo.js');
const RAIZ = path.resolve(__dirname, '..'), OUT = path.join(__dirname, 'capturas');
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://envivo-dron.test', SAVE = 'envivo_tycoon_save_v1';
let fallas = 0;
const bien = (c, m) => { if (!c) fallas++; console.log(c ? '✅' : '❌', m); };
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' };

const ENG = 'lente_kanon_kx21x8_2';
const G = require('../js/logic.js');
const fibra = () => Object.keys(G.CATALOG).find((k) => G.CATALOG[k].subtipo === 'cable_fibra_smpte' && !G.CATALOG[k].premium && !G.CATALOG[k].exclusivo);

(async () => {
  const browser = await chromium.launch();
  const errores = [];
  async function abrir(tipos, rep, pilotos, cams, ev) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'es-EC' });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route(BASE + '/**', (route) => {
      const u = new URL(route.request().url());
      if (u.pathname === '/vacia.html') return route.fulfill({ status: 200, contentType: TIPOS['.html'], body: '<!doctype html><title>vacía</title>' });
      const f = path.join(RAIZ, decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html');
      if (u.pathname.startsWith('/api/') || !fs.existsSync(f) || !fs.statSync(f).isFile()) return route.abort('failed');
      return route.fulfill({ status: 200, contentType: TIPOS[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errores.push(e.message));
    await page.addInitScript(() => { window.__ENVIVO_FECHA = '2026-06-10'; try { localStorage.setItem('envivo_guia_v1', '"hecha"'); } catch (e) { /* nada */ } });
    await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__game && window.__game.state);
    const st = await page.evaluate((o) => {
      const Gm = window.Game, s = Gm.newGame(7);
      s.chapter = 3; s.chapterSeen = 3; s.rep = o.rep; s.money = 90000; s.stats.events = 12; s.day = 36;
      s.equip = [];
      o.tipos.forEach((t) => { s.idc = (s.idc || 0) + 1; s.equip.push({ id: s.idc, type: t, condition: 100 }); });
      ['camarografo', 'camarografo', 'camarografo', 'director', 'shader'].concat(Array(o.pilotos).fill('piloto_dron')).forEach((r, i) => { s.idc++; s.staff.push({ id: s.idc, name: 'Persona ' + (i + 1), role: r, tier: 'senior', skill: 4, wage: 60, morale: 100, events: 3 }); });
      s.contracts = [];
      const c = Gm.addContract(s, o.ev || 'boda'); c.daysLeft = 5; c.cams = o.cams || 2;
      return Gm.serialize(s);
    }, { tipos, rep, pilotos, cams, ev });
    await page.goto(BASE + '/vacia.html');
    await page.evaluate(([k, x]) => localStorage.setItem(k, x), [SAVE, st]);
    await page.goto(BASE + '/index.html', { waitUntil: 'load' });
    await page.waitForFunction((r) => window.__game && window.__game.state && window.__game.state.rep === r, rep);
    await page.waitForTimeout(400);
    for (let k = 0; k < 6; k++) {
      const b = page.locator('#overlay.on [data-act="close"], #overlay.on [data-act="close-dia"], #overlay.on [data-act="close-story"]');
      if (await b.count()) { await b.first().click().catch(() => {}); await page.waitForTimeout(100); } else break;
    }
    await page.click('nav button[data-tab="clientes"]');
    await page.click('[data-act="prep"]');
    await page.waitForSelector('#modal [data-act="go-live"]');
    await page.click('#modal .pp-k[data-k="equipos"]');
    // Se empieza sin nada marcado
    await page.evaluate(() => { let x; for (let n = 0; n < 50 && (x = document.querySelector('#modal input[data-act="tog-equip"]:checked')); n++) x.click(); });
    const ids = await page.evaluate(() => window.__game.state.equip.map((e) => e.id));
    const pil = await page.evaluate(() => window.__game.state.staff.filter((p) => p.role === 'piloto_dron').map((p) => p.id));
    return { ctx, page, ids, pil };
  }
  const pon = (page, pre, id, si) => page.evaluate(([p, x, v]) => { const e = document.getElementById(p + x); if (e.checked !== v) e.click(); }, [pre, id, si]);
  const bloq = (page) => page.evaluate(() => [...document.querySelectorAll('#modal .bloq:not(.lentes):not(.bloq-otros) .bq')].map((x) => x.innerText.replace(/\s+/g, ' ')));
  const foto = async (page, n) => { await page.evaluate(() => { const e = document.querySelector('#modal .bloq'); if (e) e.scrollIntoView({ block: 'center' }); }); await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, n) }); };
  const D = 'dron4k';
  const dosPilotos = async (page, pil) => { for (let i = 0; i < pil.length; i++) await pon(page, 'st-', pil[i], i < 2); };

  try {
    { // sin_elegir y tercero
      const { ctx, page, ids, pil } = await abrir([D, D, D, 'cam_basic'], 50, 3);
      await dosPilotos(page, pil);
      let t = await bloq(page);
      bien(!t.length, 'sin_elegir: sin drones elegidos no sale ningún aviso: ' + t.join(' | '));
      await pon(page, 'eq-', ids[0], true); await pon(page, 'eq-', ids[1], true);
      t = await bloq(page);
      bien(!t.length, 'sin_elegir: con 2 drones y sus 2 pilotos, el tercero no sale como «sin piloto»: ' + t.join(' | '));
      await pon(page, 'eq-', ids[2], true);
      t = await bloq(page);
      bien(t.length === 1 && /Falta otro piloto/.test(t[0]) && /Cada piloto vuela un solo dron/.test(t[0]) && /Pilotos que llevas: 2/.test(t[0]) && /Llevar a/.test(t[0]) && !/Sin piloto/i.test(t[0]), 'tercero: explica por qué y ofrece al piloto libre: ' + t.join(' | '));
      await foto(page, 'dron_falta_otro_piloto.png');
      await page.click('#modal .bloq [data-act="intl-llevar"]');
      await page.waitForTimeout(200);
      bien(!(await bloq(page)).length && await page.evaluate((x) => document.getElementById('st-' + x).checked, pil[2]), 'tercero: «Llevar a…» marca al piloto y los 3 drones se pueden usar');
      await ctx.close();
    }
    { // contratar
      const { ctx, page, ids, pil } = await abrir([D, D, D, 'cam_basic'], 50, 2);
      await dosPilotos(page, pil);
      for (const x of ids.slice(0, 3)) await pon(page, 'eq-', x, true);
      const t = await bloq(page);
      bien(t.length === 1 && /Contratar/.test(t[0]) && await page.locator('#modal .bloq [data-act="ir-personal"][data-k="piloto_dron"]').count() === 1, 'contratar: sin piloto libre ofrece contratar otro: ' + t.join(' | '));
      await ctx.close();
    }
    { // sin pilotos: sigue el aviso de siempre, aunque el dron no se elija
      const { ctx, page } = await abrir([D, 'cam_basic'], 50, 0);
      const t = await bloq(page);
      bien(t.length === 1 && /Sin piloto/i.test(t[0]), 'sin pilotos en tu personal: sigue diciendo «Sin piloto»: ' + t.join(' | '));
      await ctx.close();
    }
    { // auto
      const { ctx, page } = await abrir([D, D, D], 60, 3, 4, 'lanzamiento_autos');
      await page.click('#modal .prep-paso:not([hidden]) [data-act="auto"]');
      await page.waitForTimeout(200);
      const n = await page.evaluate(() => { const S = window.__game.state, q = (p) => (x) => (document.getElementById(p + x.id) || {}).checked; return [S.equip.filter((e) => e.type === 'dron4k' && q('eq-')(e)).length, S.staff.filter((p) => p.role === 'piloto_dron' && q('st-')(p)).length]; });
      bien(n[0] === 2 && n[1] === 2 && !(await bloq(page)).length, `auto: lleva un piloto por dron (${n[0]} drones, ${n[1]} pilotos)`);
      await ctx.close();
    }
    { // fibra
      const Z = 'cam_zony_hdk_3200';
      const { ctx, page, ids } = await abrir([Z, Z, Z, ENG, ENG, ENG, fibra()], 50, 0);
      await pon(page, 'eq-', ids[0], true); await pon(page, 'eq-', ids[1], true);
      let t = await bloq(page);
      bien(!t.length, 'fibra: la tercera cámara sin elegir no sale en la lista: ' + t.join(' | '));
      for (const x of [2, 3, 4, 5]) await pon(page, 'eq-', ids[x], true);   // la cámara y todos los lentes
      t = await bloq(page);
      bien(t.length === 1 && /Falta otra fibra/.test(t[0]) && /sirve para 2 cámaras/.test(t[0]), 'fibra: con las 3 explica que el cable ya está ocupado: ' + t.join(' | '));
      await ctx.close();
    }
    bien(!errores.length, 'Sin errores de JavaScript ' + errores.join(' | '));
  } catch (e) { fallas++; console.log('❌', e.stack); }
  await browser.close();
  console.log(fallas ? `\n${fallas} fallas` : '\nTodo bien');
  process.exit(fallas ? 1 : 0);
})();
