/* Prueba del lente que se pone solo (pedido de Dimitry, 24 dic 2026: "cómo sé qué lente me falta; si es que tengo me debería
   elegir automático o decirme qué falta"). Celular de 390x844, en la preparación de un evento:
     tengo    – marcar la Blackmagia Estudio Cam lleva solo su lente MFT; desmarcar la cámara lo devuelve; quitarle el lente
                a mano se respeta y sale "Llevar lente", que lo arregla.
     falta    – con lentes de otra montura: dice cuál le sirve, que los otros no encajan, y "Comprar lo que falta" lo arregla.
     ocupado  – dos cámaras y un solo lente: dice que ya lo usa otra cámara.
     elegir   – con lentes de varias medidas: lleva el mejor, «Cambiar lente» y, sin lente, escoger cuál llevar.
     box      – elegir un lente box lleva también su adaptador y su soporte.
     rentado  – el lente está rentado en tu estudio: no se lleva y se dice por qué.
     sistema  – la cámara de sistema lleva sola su lente B4 y su fibra.
   Uso:  NODE_PATH=/opt/node22/lib/node_modules node tests/test_lente_auto.js */
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('./lib_sin_promo.js');
const RAIZ = path.resolve(__dirname, '..'), OUT = path.join(__dirname, 'capturas');
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://envivo-lente.test', SAVE = 'envivo_tycoon_save_v1';
let fallas = 0;
const bien = (c, m) => { if (!c) fallas++; console.log(c ? '✅' : '❌', m); };
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' };
const CAM = 'cam_blackmagia_estudio_4k_g3', MFT = 'lente_kit_mft', ENG = 'lente_kanon_kx21x8_2';

const G = require('../js/logic.js');
const fibra = () => Object.keys(G.CATALOG).find((k) => G.CATALOG[k].subtipo === 'cable_fibra_smpte' && !G.CATALOG[k].premium && !G.CATALOG[k].exclusivo);

(async () => {
  const browser = await chromium.launch();
  const errores = [];
  async function abrir(tipos, rep, rentado) {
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
      ['camarografo', 'camarografo', 'camarografo', 'director'].forEach((r, i) => { s.idc++; s.staff.push({ id: s.idc, name: 'Persona ' + (i + 1), role: r, tier: 'senior', skill: 4, wage: 60, morale: 100, events: 3 }); });
      if (o.rentado) {   // ese equipo está grabando con un cliente en tu estudio
        const id = s.equip.find((e) => e.type === o.rentado).id;
        s.renta = { abierto: 1, activas: [{ id: 1, tipo: Object.keys(window.RentaEstudio.TIPOS)[0], cli: 'Cliente', desde: s.day, hasta: s.day + 3, eq: [id], pago: 100, est: 4 }] };
      }
      s.contracts = [];
      const c = Gm.addContract(s, 'graduacion'); c.daysLeft = 5; c.cams = 1;   // 1 cámara: el automático no lleva todas
      return Gm.serialize(s);
    }, { tipos, rep, rentado });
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
    return { ctx, page, ids };
  }
  const toca = (page, id) => page.evaluate((x) => document.getElementById('eq-' + x).click(), id);
  const marcadas = (page) => page.evaluate(() => [...document.querySelectorAll('#modal input[data-act="tog-equip"]')].filter((x) => x.checked).map((x) => +x.dataset.id).sort((a, b) => a - b).join());
  // Texto de la fila de una cámara en «no se pueden usar» ('' si no sale)
  const fila = (page, n) => page.evaluate((t) => { const f = [...document.querySelectorAll('#modal .bloq .bq')].find((x) => x.innerText.includes(t)); return f ? f.innerText.replace(/\s+/g, ' ') : ''; }, n);
  const foto = async (page, n) => { await page.evaluate(() => { const e = document.querySelector('#modal .bloq'); if (e) e.scrollIntoView({ block: 'center' }); }); await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, n) }); };
  const BM = 'Blackmagia Estudio Cam';

  try {
    { // tengo
      const { ctx, page, ids: [cam, eng, mft] } = await abrir([CAM, ENG, MFT, 'cam_basic'], 33);
      await toca(page, cam);
      bien(await marcadas(page) === [cam, mft].join(), 'tengo: al marcar la cámara se marca solo su lente MFT (no el de otra montura)');
      bien((await page.evaluate(() => document.body.innerText)).includes('Le puse lo que necesitaba'), 'tengo: un aviso dice qué lente puso');
      await foto(page, 'lente_auto.png');
      await toca(page, cam);
      bien(await marcadas(page) === '', 'tengo: al desmarcar la cámara el lente vuelve a la bodega');
      await toca(page, cam); await toca(page, mft);
      const t = await fila(page, BM);
      bien(await marcadas(page) === String(cam) && /Ya lo tienes en la bodega/.test(t) && /Llevar lente/.test(t), 'tengo: quitarle el lente a mano se respeta y sale «Llevar lente»: ' + t);
      await foto(page, 'lente_llevar.png');
      await page.click('#modal [data-act="llevar-lente"]');
      bien(await marcadas(page) === [cam, mft].join() && !(await fila(page, BM)), 'tengo: «Llevar lente» le pone el lente y la cámara ya se puede usar');
      await ctx.close();
    }
    { // falta
      const { ctx, page, ids: [cam] } = await abrir([CAM, ENG, 'cam_basic'], 33);
      await toca(page, cam);
      const t = await fila(page, BM);
      bien(/Le falta: Lente kit 14-140/.test(t) && /no encajan/.test(t) && /Comprar lo que falta/.test(t), 'falta: dice cuál lente le sirve, que los otros no encajan y cuánto cuesta: ' + t);
      await foto(page, 'lente_falta.png');
      await page.click('#modal [data-act="buy-falta"]');
      await page.waitForTimeout(200);
      bien(!(await fila(page, BM)) && await page.evaluate((k) => { const e = window.__game.state.equip.find((x) => x.type === k); return !!e && document.getElementById('eq-' + e.id).checked; }, MFT), 'falta: comprarlo desde ahí lo deja puesto');
      await ctx.close();
    }
    { // ocupado
      const { ctx, page, ids: [a, b, mft] } = await abrir([CAM, CAM, MFT], 33);
      await toca(page, a); await toca(page, b);
      const t = await fila(page, BM);
      bien(await marcadas(page) === [a, b, mft].join() && /ya lo usa otra cámara/.test(t) && /Comprar lo que falta/.test(t), 'ocupado: dos cámaras y un lente: ' + t);
      await ctx.close();
    }
    { // sistema
      const { ctx, page, ids: [cam, eng, fib] } = await abrir(['cam_zony_hdk_3200', ENG, fibra(), MFT], 50);
      await toca(page, cam);
      bien(await marcadas(page) === [cam, eng, fib].join(), 'sistema: la cámara de sistema lleva sola su lente B4 y su fibra');
      await ctx.close();
    }
    { // elegir: lentes de varias medidas
      const CX = 'lente_kanon_cx25ex7_5';
      const { ctx, page, ids: [cam, kx, cx] } = await abrir(['cam_blackmagia_urso_broadcast_g3', ENG, CX, MFT], 50);
      await toca(page, cam);
      bien(await marcadas(page) === [cam, cx].join(), 'elegir: al marcar la cámara se lleva el mejor lente');
      bien(await page.locator('#modal .bloq-otros').count() === 0, 'elegir: el lente puesto no sale como «le falta» una cámara aunque tengas más lentes que cámaras');
      await page.click('#modal .bloq.lentes summary');
      await foto(page, 'lente_cambiar.png');
      await page.click(`#modal .bloq.lentes [data-act="llevar-lente"][data-k="${kx}"]`);
      bien(await marcadas(page) === [cam, kx].join(), 'elegir: «Cambiar lente» lo cambia por el de otra medida');
      await toca(page, kx);
      const t = await fila(page, 'Blackmagia');
      bien(/Tienes 2 modelos que le sirven/.test(t) && await page.locator('#modal .bloq:not(.lentes) [data-act="llevar-lente"]').count() === 2, 'elegir: sin lente, deja escoger entre los dos que le sirven (no el MFT): ' + t);
      await foto(page, 'lente_elegir.png');
      await page.click(`#modal [data-act="llevar-lente"][data-k="${kx}"]`);
      bien(await marcadas(page) === [cam, kx].join() && !(await fila(page, 'no tiene lente')), 'elegir: lleva el que se escogió');
      bien(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), 'elegir: nada se sale de la pantalla');
      await ctx.close();
    }
    { // box: el lente box lleva también su adaptador y su soporte
      const de = (sub) => Object.keys(G.CATALOG).find((k) => G.CATALOG[k].subtipo === sub && !G.CATALOG[k].premium && !G.CATALOG[k].exclusivo);
      const { ctx, page, ids: [cam, eng, fib, box, ada, sop] } = await abrir(['cam_zony_hdk_3200', ENG, fibra(), 'lente_box_fujinox_xa23x7', de('adaptador_lente_box'), de('soporte_pesado')], 50);
      await toca(page, cam);
      await page.click('#modal .bloq.lentes summary');
      await page.click(`#modal .bloq.lentes [data-act="llevar-lente"][data-k="${box}"]`);
      bien(await marcadas(page) === [cam, fib, box, ada, sop].join(), 'box: elegir el lente box lleva también su adaptador y su soporte');
      await ctx.close();
    }
    { // rentado
      const { ctx, page, ids: [cam] } = await abrir([CAM, MFT, 'cam_basic'], 33, MFT);
      await toca(page, cam);
      const t = await fila(page, BM);
      bien(await marcadas(page) === String(cam) && /rentado en tu estudio/.test(t) && !/Llevar lente/.test(t), 'rentado: el lente que graba en tu estudio no se pone, y lo dice: ' + t);
      await ctx.close();
    }
    bien(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
  } catch (e) { fallas++; console.error('❌', e.message); }
  await browser.close();
  process.exit(fallas ? 1 : 0);
})();
