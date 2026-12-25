/* Prueba de "Vender equipos" (Bodega) y de los cambios de equipos especiales con el Pase de cambio (Mercado).
   Servidor simulado, celular 390x844. Las reglas del servidor se prueban en server/tests/pruebas_pase_cambio.php.
   Uso:  NODE_PATH=/opt/node22/lib/node_modules node tests/test_vender_cambiar.js   (capturas: tests/capturas/cambio_*.png) */
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const RAIZ = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'capturas');
const BASE = 'https://juego.prueba';
let fallas = 0;
const bien = (c, m) => { if (c) console.log('✅', m); else { fallas++; console.error('❌', m); } };
fs.mkdirSync(OUT, { recursive: true });

async function abrir(browser, { conPase, idioma }) {
  const srv = { creditos: 900, tengo: 0, pedidos: [], inventario: [{ id: 11, item: 'dron4k', serie: 7, origen: 'canje', estado: 'bodega' }, { id: 12, item: 'ex_monitor', serie: 3, origen: 'canje', estado: 'bodega' }, { id: 14, item: 'cam_pro', serie: 1, origen: 'compra', estado: 'bodega' }] };
  let pubs = [{ id: 50, item: 'grua', serie: 2, precio: 650, busca: ['dron4k', 'unidad_movil'], vendedor: 'Ana P.', mia: false }, { id: 51, item: 'unidad_movil', serie: 4, precio: 900, busca: ['vip_switcher'], vendedor: 'Luis R.', mia: false },
    { id: 52, item: 'generador', serie: 9, precio: 300, vendedor: 'Eva M.', mia: false }].map((p) => Object.assign({ vence: new Date(Date.now() + 5 * 864e5).toISOString(), estado: 'activa' }, p));
  if (!conPase) pubs = pubs.filter((p) => !p.busca);
  const merc = () => Object.assign({ puede: true, motivo: '', comision: 0.05 }, conPase ? { pase: { producto: 'pase_cambio', precio: 4, tengo: srv.tengo } } : {});
  const estado = () => ({ ok: true, logueado: true, jugador: { id: 1, email: 'a@b.c', nombre: 'Prueba' }, creditos: srv.creditos, tienda: { productos: [], premium: [] }, entregas: [], inventario: srv.inventario, mercado: merc(),
    plux: { disponible: true, ambiente: 'produccion' }, terminos: { aceptados: true }, vip_activo: false });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-EC', serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await page.route('**/*', async (route) => {
    const req = route.request(), u = new URL(req.url());
    const json = (status, o) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o) });
    if (u.origin !== BASE) return route.abort();
    if (u.pathname === '/') return route.fulfill({ status: 200, contentType: 'text/html', body: fs.readFileSync(path.join(RAIZ, 'index.html')) });
    if (u.pathname.startsWith('/api/')) {
      const b = req.method() === 'POST' ? JSON.parse(req.postData() || '{}') : null;
      if (b && /mercado|orden/.test(u.pathname)) srv.pedidos.push([u.pathname, b]);
      if (u.pathname === '/api/estado') return json(200, estado());
      if (u.pathname === '/api/partida') return json(200, { ok: true, partida: null, version: 0 });
      if (u.pathname === '/api/mercado') return json(200, Object.assign({ ok: true, publicaciones: pubs, mis_publicaciones: pubs.filter((p) => p.mia), precios: {}, aceptables: { dron4k: ['grua', 'unidad_movil', 'generador', 'vip_cam8k', 'ex_audio', 'ex_encoder', 'ex_soporte'], ex_monitor: ['generador'] },
        limites: { max_busca: 5, dias: 7, precio_max_item: { dron4k: 1350 } } }, merc()));
      if (u.pathname === '/api/mercado/publicar') {
        const i = srv.inventario.find((x) => x.id === b.inventario_id);
        srv.inventario = srv.inventario.filter((x) => x !== i);
        pubs.push(Object.assign({ id: 60, item: i.item, serie: i.serie, precio: b.precio || 1, vendedor: 'Prueba', mia: true, vence: new Date(Date.now() + 7 * 864e5).toISOString() }, b.busca ? { busca: b.busca } : {}));
        return json(200, { ok: true });
      }
      if (u.pathname === '/api/mercado/cambiar') {
        if (!srv.tengo) return json(402, { ok: false, codigo: 'pase_requerido', error: 'x' });
        srv.tengo--; const p = pubs.find((x) => x.id === b.publicacion_id); pubs = pubs.filter((x) => x !== p);
        srv.inventario = srv.inventario.filter((x) => x.id !== b.inventario_id).concat({ id: 90, item: p.item, serie: p.serie, origen: 'mercado', estado: 'bodega' });
        return json(200, { ok: true });
      }
      return json(404, { ok: false, error: 'No existe', codigo: 'no_existe' });
    }
    const f = path.join(RAIZ, decodeURIComponent(u.pathname));
    if (!fs.existsSync(f) || !fs.statSync(f).isFile()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ status: 200, contentType: { '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml' }[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  await page.addInitScript(() => { try { localStorage.setItem('envivo_guia_v1', '"hecha"'); } catch (e) { /* nada */ } });
  await page.goto(BASE + '/?fecha=2026-12-20', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__game && window.__game.state && window.Api && window.Api.disponible !== null);
  if (idioma) { await page.evaluate((i) => window.I18N.setIdioma(i), idioma); await page.waitForFunction((i) => window.I18N.idioma === i, idioma); }
  for (let k = 0; k < 5; k++) {
    const b = page.locator('#overlay.on [data-act="close"], #overlay.on [data-act="close-dia"], #overlay.on [data-act="close-story"]');
    if (await b.count()) await b.first().click().catch(() => {}); else break;
    await page.waitForTimeout(150);
  }
  await page.evaluate(() => { const s = window.__game.state, G = window.Game; s.rep = 60; s.money = 200000; s.currentEvent = null;
    ['cam_pro', 'cam_basic', 'cam_basic', 'switch_basic', 'audio_basic'].forEach((k) => { if (G.CATALOG[k]) G.buy(s, k); }); s.equip.find((e) => e.srvId === undefined).condition = 50; s.money = 1000; });
  await page.click('nav button[data-tab="bodega"]');
  await page.click('#tab-bodega .subnav [data-k="equipos"]');
  return { ctx, page, errores, srv };
}
const cabe = async (page, que) => {
  const r = await page.evaluate(() => { const on = document.querySelector('#overlay.on #modal'); const t = on || document.querySelector('section.on, .tab.on, #tab-tienda'); const txt = t ? t.innerText : '';
    return { mas: document.documentElement.scrollWidth - innerWidth, modal: on ? on.scrollWidth - on.clientWidth : 0, claves: txt.match(/\b(venta|cambio|bodega|mercado)\.[a-z_]+\b|\{\w+\}/g) || [] }; });
  bien(r.mas <= 0 && r.modal <= 0 && !r.claves.length, `${que}: cabe en el celular y sin textos sin traducir ${r.claves.join()}`);
};
const foto = async (page, n) => { await page.waitForTimeout(350); await page.screenshot({ path: path.join(OUT, `cambio_${n}.png`) }); };

async function vender(browser) {
  const { ctx, page, errores } = await abrir(browser, { conPase: false });
  bien(await page.locator('#tab-bodega [data-srv="11"]').textContent().then((t) => /Vender a jugadores/.test(t)), 'Pase apagado: el especial dice "Vender a jugadores"');
  await foto(page, 'bodega');
  await page.click('#venderEq');
  const v = await page.evaluate(() => { const s = window.__game.state, ids = [...document.querySelectorAll('#venderLista input')].map((x) => Number(x.dataset.id)); return { ids: ids.length, esp: ids.some((i) => s.equip.find((e) => e.id === i).srvId !== undefined), normales: s.equip.filter((e) => window.Game.sellPrice(e) > 0 && !window.Game.CATALOG[e.type].alquiler).length }; });
  bien(v.ids > 2 && v.ids === v.normales && !v.esp, `Vender equipos: salen los ${v.ids} normales y ningún especial`);
  bien(await page.locator('[data-act="vender-sel"]').isDisabled(), 'Sin elegir nada, el botón está apagado');
  await page.locator('#venderLista input').nth(0).check(); await page.locator('#venderLista input').nth(1).check();
  await cabe(page, 'Ventana de vender'); await foto(page, 'vender');
  const antes = await page.evaluate(() => { const s = window.__game.state; const ids = [...document.querySelectorAll('#venderLista input:checked')].map((x) => Number(x.dataset.id)); return { m: s.money, n: s.equip.length, t: s.equip.filter((e) => ids.includes(e.id)).reduce((a, e) => a + window.Game.sellPrice(e), 0) }; });
  await page.click('[data-act="vender-sel"]'); await page.click('[data-act="confirm-yes"]');
  const d = await page.evaluate(() => ({ m: window.__game.state.money, n: window.__game.state.equip.length }));
  bien(d.n === antes.n - 2 && d.m === antes.m + antes.t && antes.t > 0, `Vender 2: salen de la bodega y entran $${antes.t}`);
  bien(await page.evaluate(() => { const s = window.__game.state, G = window.Game, e = s.equip.find((x) => x.srvId === 14), m = s.money; return !!e && G.sellPrice(e) === 0 && !G.sell(s, e.id).ok && s.money === m; }), 'La cámara del Paquete de inicio (vive en el servidor) no se vende por dinero del juego');
  await page.click('#tab-bodega [data-srv="11"]');
  await page.waitForSelector('#merc-precio');
  bien(!(await page.locator('.merc-pase').count()) && await page.locator('#merc-precio').getAttribute('max') === '1350', 'Pase apagado: abre la venta por créditos con su precio máximo, sin mencionar el pase');
  bien(!errores.length, 'Vender: sin errores de JavaScript ' + errores.join(' | '));
  await ctx.close();
}
async function cambiar(browser) {
  const { ctx, page, errores, srv } = await abrir(browser, { conPase: true });
  await page.click('#tab-bodega [data-srv="12"]');
  await page.waitForSelector('[data-merc="elegir-cambio"]'); await foto(page, 'elegir');
  await page.click('#overlay [data-act="close"]');
  await cabe(page, 'Mercado'); await foto(page, 'mercado');
  bien(/4[.,]00/.test(await page.locator('.merc-pase').innerText()), 'Se ve el Pase de cambio a $4');
  bien(await page.locator('[data-merc="cambiar"][data-id="50"]').isEnabled() && await page.locator('[data-merc="cambiar"][data-id="51"]').isDisabled(), 'Solo se puede cambiar si tienes lo que busca el dueño');
  await page.click('[data-merc="cambiar"][data-id="50"]');
  bien(await page.locator('.merc-pase.resalta').count() === 1 && !srv.pedidos.length, 'Sin pase: resalta la tarjeta del pase y no pide nada al servidor');
  await page.click('.merc-pase [data-act="comprar"]');
  await page.waitForTimeout(500);
  bien(srv.pedidos.some(([r, b]) => r === '/api/orden' && b.producto === 'pase_cambio'), 'Comprar el pase pide la orden de pase_cambio');
  srv.tengo = 1; await page.evaluate(() => window.Api.refrescar());
  await page.click('nav button[data-tab="inicio"]'); await page.click('nav button[data-tab="tienda"]');
  await page.waitForSelector('[data-merc="cambiar"][data-id="50"]');
  await page.click('[data-merc="cambiar"][data-id="50"]');
  await page.waitForSelector('[data-merc="entregar"]'); await cabe(page, 'Qué entregas'); await foto(page, 'entregar');
  await page.click('[data-merc="entregar"]'); await foto(page, 'confirmar');
  await page.click('[data-act="confirm-yes"]');
  await page.waitForFunction(() => window.__game.state.equip.some((e) => e.type === 'grua'));
  bien(await page.evaluate(() => !window.__game.state.equip.some((e) => e.srvId === 11)), 'Cambio hecho: llega la grúa y sale el dron');
  bien(JSON.stringify(srv.pedidos.at(-1)) === '["/api/mercado/cambiar",{"publicacion_id":50,"inventario_id":11}]', 'Se manda la publicación y el equipo entregado');
  // Ofrecer un cambio desde el Mercado
  srv.inventario.push({ id: 13, item: 'dron4k', serie: 8, origen: 'canje', estado: 'bodega' });
  await page.evaluate(() => window.Api.refrescar());
  await page.click('nav button[data-tab="bodega"]'); await page.evaluate(() => window.Premium.sincronizarInventario(window.__game.state, window.Api.estado.inventario));
  await page.click('nav button[data-tab="inicio"]'); await page.click('nav button[data-tab="bodega"]'); await page.click('#tab-bodega .subnav [data-k="equipos"]');
  await page.click('#tab-bodega [data-srv="13"]');
  await page.waitForSelector('[data-merc="elegir-cambio"]'); await page.click('[data-merc="elegir-cambio"]');
  for (let i = 0; i < 5; i++) await page.locator('#merc-busca input').nth(i).check();
  bien(await page.locator('#merc-busca input').nth(5).isDisabled(), 'No deja marcar más de 5');
  await cabe(page, 'Ofrecer un cambio'); await foto(page, 'ofrecer');
  await page.click('[data-merc="confirmar-cambio"]');
  await page.waitForSelector('[data-merc="retirar"]');
  bien(srv.pedidos.at(-1)[1].busca.length === 5, 'El cambio queda publicado con lo que se marcó');
  bien(!errores.length, 'Cambiar: sin errores de JavaScript ' + errores.join(' | '));
  await ctx.close();
}
async function idioma(browser, code) {
  const { ctx, page, errores } = await abrir(browser, { conPase: true, idioma: code });
  await page.click('#venderEq'); await page.locator('#venderLista input').first().check(); await cabe(page, `${code}: vender`);
  await page.click('#overlay [data-act="close"]');
  await page.click('#tab-bodega [data-srv="11"]'); await page.waitForSelector('[data-merc="elegir-cambio"]'); await cabe(page, `${code}: ofrecer`);
  await page.click('[data-merc="elegir-cambio"]'); await cabe(page, `${code}: qué aceptas`);
  await page.click('#overlay', { position: { x: 5, y: 5 } }).catch(() => {});
  await page.evaluate(() => { document.getElementById('overlay').classList.remove('on'); }); await cabe(page, `${code}: mercado`);
  bien(!errores.length, `${code}: sin errores ${errores.join(' | ')}`);
  await ctx.close();
}
(async () => {
  const browser = await chromium.launch();
  try {
    await Promise.all([vender(browser), cambiar(browser)]);
    const cods = ['en', 'pt-BR', 'fr', 'de', 'it', 'ru', 'tr', 'id', 'zh-CN'];
    for (let i = 0; i < cods.length; i += 3) await Promise.all(cods.slice(i, i + 3).map((c) => idioma(browser, c)));
  } finally { await browser.close(); }
  console.log(fallas ? `❌ ${fallas} fallas` : '✅ Todo bien');
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
