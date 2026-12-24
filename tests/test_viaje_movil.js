/* Eventos internacionales más seguidos y viajes a otro país con tu unidad móvil (pedido del dueño, 24 dic 2026:
   "deberíamos poder tener eventos internacionales más seguidos, no han salido hasta ahora; poder ir con la móvil, cuántos
   días, los costos de transporte y movilización y que el contrato sea bueno para cubrir esos").
     lógica   – calendario (también una partida vieja con la fecha lejana y con la lista llena), solo con móvil propia,
                costos que suman, el adelanto cubre el viaje y los gastos fijos de esos días, días que pasan y ofertas al volver.
     pantalla – celular 390x844: aviso de cuándo llega, tarjeta con días y costos, preparación, salir y resultado.
   Capturas: tests/capturas/viaje_*.png · Uso: NODE_PATH=/opt/node22/lib/node_modules node tests/test_viaje_movil.js */
'use strict';
const path = require('path');
const fs = require('fs');
const RAIZ = path.resolve(__dirname, '..');
const G = require(path.join(RAIZ, 'js/logic.js'));
let mal = 0, n = 0;
const ok = (c, m) => { n++; if (c) console.log('✅', m); else { mal++; console.error('❌', m); } };
const MOVILES = Object.keys(G.INTL_KINDS).filter((k) => G.INTL_KINDS[k].movil);

function partida(op) {
  op = op || {};
  const s = G.newGame(op.seed || 7);
  s.chapter = op.cap === undefined ? 4 : op.cap; s.chapterSeen = s.chapter; s.rep = op.fama === undefined ? 80 : op.fama; s.money = 30000; s.stats.events = 60; s.day = 46; s.lastWorkDay = 46;
  s.contracts = []; s.candidates = [];
  ['director', 'productor', 'camarografo', 'camarografo', 'camarografo', 'camarografo', 'camarografo', 'cablero', 'sonidista', 'operador_repeticion', 'operador_graficos', 'tecnico_transmision', 'coordinador_piso', 'shader', 'microfonista']
    .forEach((role, i) => { s.idc++; s.staff.push({ id: s.idc, name: 'Persona ' + (i + 1), role, tier: 'senior', skill: 4, wage: 120, morale: 95, events: 40, eventos_nacionales: 40, eventos_internacionales: 1 }); });
  [op.movil === undefined ? 'veh_trailer_ob_hd12' : op.movil, 'cam_pro', 'cam_pro', 'cam_cine', 'cam_cine', 'cam_cine', 'cam_cine', 'switch_pro', 'audio_pro', 'mics', 'encoder', 'router4g', 'gfx_kasparcg_pc', 'rep_vmax_repeticion']
    .filter(Boolean).forEach((type) => { s.idc++; s.equip.push({ id: s.idc, type, condition: 100 }); });
  return s;
}
const hastaOferta = (s, movil, max) => { for (let d = 1; d <= max; d++) { G.nextDay(s); s.staff.forEach((p) => { p.morale = 95; }); if (s.contracts.some((c) => c.internacional && !!c.movilViaje === movil)) return d; } return null; };

// ---------- Calendario ----------
const primeras = [], viajes = [];
for (let k = 1; k <= 40; k++) { primeras.push(hastaOferta(partida({ seed: k * 13, movil: null }), false, 30)); viajes.push(hastaOferta(partida({ seed: k * 13 }), true, 30)); }
ok(primeras.every((d) => d && d <= 6), `la primera internacional llega en 6 días o menos (máx ${Math.max(...primeras)})`);
ok(viajes.every((d) => d && d <= 4), `con móvil propia, el primer viaje llega en 4 días o menos (máx ${Math.max(...viajes)})`);
{ const s = partida({ movil: null }); s.intlNext = 59; s.day = 46; const d = hastaOferta(s, false, 30); ok(d && d <= 6, `partida de antes con la oferta puesta para el día 59: ahora llega en ${d} días`); }
{ const s = partida({ movil: null }); const lleno = () => { while (G.addContract(s)) { /* llena */ } s.contracts.forEach((c) => { c.daysLeft = 9; }); };
  s.intlNext = 47; lleno(); ok(s.contracts.length === G.BALANCE.maxContracts, 'lista llena de ofertas'); G.nextDay(s);
  ok(s.contracts.some((c) => c.internacional) && s.contracts.length <= G.BALANCE.maxContracts, 'con la lista llena la internacional entra igual (sin pasar del máximo)'); }
{ const s = partida({ cap: 1, fama: 20 }); ok(hastaOferta(s, false, 20) === null && hastaOferta(s, true, 5) === null && !G.estadoIntl(s).abierto, 'capítulo 2 con 20 de fama: todavía cerrado'); }
{ const s = partida({ cap: 1, fama: 60 }); ok(hastaOferta(s, false, 12) !== null, 'capítulo 2 con 60 de fama: ya te llaman'); }
{ const s = partida({ movil: null }); ok(hastaOferta(s, true, 30) === null && !G.estadoIntl(s).movil.tienes, 'sin unidad móvil propia no llegan viajes'); }
{ const s = partida(); s.equip.find((e) => e.type === 'veh_trailer_ob_hd12').condition = 10; ok(hastaOferta(s, true, 15) === null && G.estadoIntl(s).movil.taller, 'con la móvil en el taller no llegan viajes'); }

// ---------- Costos y contrato ----------
ok(MOVILES.length >= 4, `hay ${MOVILES.length} tipos de viaje`);
MOVILES.forEach((k) => {
  let cubre = true, suma = true, peor = true, dias = true, vuelta = true;
  for (let sd = 1; sd <= 12; sd++) ['veh_sprinto_ob_usada', 'veh_trailer_ob_uhd20'].forEach((mv) => {
    const s = partida({ seed: sd * 31, movil: mv }), c = G.addIntlContract(s, k), lo = G.suggestLoadout(s, c.id);
    const v = G.costoViaje(s, c, lo.staffIds, lo.equipIds), fijos = G.dailyCost(s) * c.travelDays, m0 = s.money, d0 = s.day;
    if (v.total !== v.combustible + v.hotel + v.comida + v.aduana + v.bus + v.flete || v.total < 500) suma = false;
    if (c.anticipo < v.total + fijos) cubre = false;
    if (v.dias !== c.travelDays + 1 || v.dias < 3) dias = false;
    const r = G.startEvent(s, c.id, lo.staffIds, lo.equipIds);
    if (!r.ok || s.money !== m0 + c.anticipo - v.total) { suma = false; console.error(k, r.msg); return; }
    const movil = s.equip.find((e) => e.type === mv);
    s.currentEvent.incidents = []; s.currentEvent.base = 5;           // lo peor: 1 estrella
    const f = G.finishEvent(s).result;
    if (f.stars !== 1 || f.net !== f.pay - f.wages - f.travelCost + f.anticipo || f.net < f.pay - f.wages + fijos) peor = false;
    if (s.day !== d0 + v.dias) dias = false;
    if (s.contracts.length < 3 || movil.condition >= 100) vuelta = false;
  });
  ok(suma, `${k}: los costos suman y al salir se cobra el viaje y entra el adelanto`);
  ok(cubre, `${k}: el adelanto cubre el viaje y los gastos fijos de los días fuera`);
  ok(peor, `${k}: aunque salga con 1 estrella, el viaje no te cuesta nada`);
  ok(dias, `${k}: pasan los días que dice el contrato`);
  ok(vuelta, `${k}: al volver hay ofertas nuevas y la ruta gastó la móvil`);
});
{ const s = partida(), c = G.addIntlContract(s, 'movil_concierto'), lo = G.suggestLoadout(s, c.id);
  const sin = lo.equipIds.filter((id) => s.equip.find((e) => e.id === id).type !== 'veh_trailer_ob_hd12');
  ok(!G.startEvent(s, c.id, lo.staffIds, sin).ok, 'sin llevar tu móvil no se puede salir');
  s.money = 0; ok(G.startEvent(s, c.id, lo.staffIds, lo.equipIds).ok, 'con la caja en 0 se puede ir: el cliente adelanta el viaje');
  const t = G.deserialize(G.serialize(s)); ok(t && t.currentEvent.anticipo === c.anticipo && t.currentEvent.viaje.total > 0, 'el viaje en curso se guarda y se carga'); }

// ---------- Pantalla ----------
(async () => {
  const { chromium } = require('playwright');
  const OUT = path.join(__dirname, 'capturas'); fs.mkdirSync(OUT, { recursive: true });
  const BASE = 'http://envivo-viaje.test', SAVE = 'envivo_tycoon_save_v1';
  const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
  const browser = await chromium.launch(), errores = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'es-EC' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await ctx.route(BASE + '/**', (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === '/vacia.html') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>v</title>' });
    const f = path.join(RAIZ, decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html');
    if (u.pathname.startsWith('/api/') || !f.startsWith(RAIZ + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({ contentType: TIPOS[path.extname(f).toLowerCase()] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errores.push(e.message));
  await page.addInitScript(() => { window.__ENVIVO_FECHA = '2026-06-10'; try { localStorage.setItem('envivo_guia_v1', '"hecha"'); } catch (e) { /* nada */ } });
  const cerrar = async () => { for (let k = 0; k < 8; k++) { const b = page.locator('#overlay.on [data-act="close"], #overlay.on [data-act="close-dia"], #overlay.on [data-act="close-story"]'); if (await b.count()) { await b.first().click().catch(() => {}); await page.waitForTimeout(120); } else break; } };
  const cargar = async (s, enVivo) => {
    await page.goto(BASE + '/vacia.html');
    await page.evaluate(([k, x]) => localStorage.setItem(k, x), [SAVE, G.serialize(s)]);
    await page.goto(BASE + '/index.html', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__game && window.__game.state && window.__game.state.day >= 46);
    await page.waitForTimeout(500); if (enVivo) return; await cerrar();
    await page.click('nav button[data-tab="clientes"]'); await page.waitForTimeout(250);
  };
  const foto = async (nombre, sel) => { if (sel) await page.evaluate((x) => { const el = document.querySelector(x); if (el) el.scrollIntoView({ block: 'center' }); }, sel); await page.waitForTimeout(350); await page.screenshot({ path: path.join(OUT, nombre) }); };
  const cabe = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth <= 1);
  const texto = (sel) => page.evaluate((x) => (document.querySelector(x) || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim(), sel);
  try {
    const s0 = partida({ movil: null }); G.addContract(s0, 'boxeo');
    await cargar(s0);
    ok(/próxima oferta llega en unos \d+ días/.test(await texto('#vmEstado')) && /compra una unidad móvil/.test(await texto('#vmEstado')), 'Clientes dice cuándo llega la próxima y que falta la móvil: ' + await texto('#vmEstado'));
    const s = partida({ seed: 21 }); G.addContract(s, 'boxeo');
    const c = G.addIntlContract(s, 'movil_concierto');
    await cargar(s);
    const tj = await texto(`[data-vm="${c.id}"]`);
    ok(tj.includes(c.ciudad) && /días en total/.test(tj) && /Te quedan/.test(tj), 'la tarjeta muestra la ruta, los días y que el adelanto alcanza: ' + tj.slice(0, 170));
    ok(await cabe(), 'Clientes sin desborde horizontal');
    await foto('viaje_oferta.png', `[data-vm="${c.id}"]`);
    await page.click(`#tab-clientes [data-act="prep"][data-id="${c.id}"]`);
    await page.waitForSelector('#modal [data-act="go-live"]');
    await page.evaluate(() => { const b = document.querySelector('#modal [data-act="prep-paso"][data-k="resumen"]'); b.click(); });
    await page.waitForTimeout(300);
    ok(/Combustible y peajes/.test(await texto('#modal .vm')) && /Hotel/.test(await texto('#modal .vm')) && /Total del viaje/.test(await texto('#modal .vm')), 'la preparación muestra cada costo');
    ok(await page.evaluate(() => [...document.querySelectorAll('#modal .vm')].every((e) => e.scrollWidth <= e.clientWidth + 1)), 'la tabla de costos entra en la pantalla');
    await foto('viaje_costos.png', '#modal .vm');
    ok(await page.evaluate(() => !document.querySelector('#modal [data-act="go-live"]').disabled), '"Salir al aire" está habilitado');
    await page.click('#modal [data-act="go-live"]');
    await page.waitForFunction(() => !!window.__game.state.currentEvent);
    await page.evaluate(() => { window.__game.state.currentEvent.incidents = []; window.__game.state.currentEvent.step = 0; });
    ok(await page.evaluate(() => window.__game.state.currentEvent.viaje.total > 0), 'el evento salió con su viaje');
    // Se termina con la lógica y se abre el resultado guardado
    const s2 = partida({ seed: 21 }), c2 = G.addIntlContract(s2, 'movil_concierto'), lo = G.suggestLoadout(s2, c2.id);
    G.startEvent(s2, c2.id, lo.staffIds, lo.equipIds); s2.currentEvent.incidents = []; s2.currentEvent.base = 85;
    await cargar(s2, true);
    for (let i = 0; i < 40 && !(await page.locator('#resAdelanto').count()); i++) {
      const b = page.locator('#overlay.on [data-act="finish"]');
      if (await b.count()) await b.first().click({ timeout: 1500 }).catch(() => {});
      await page.waitForTimeout(400);
    }
    ok(await page.locator('#resAdelanto').count() === 1, 'el resultado muestra el adelanto y el costo del viaje');
    if (await page.locator('#resAdelanto').count()) { await page.evaluate(() => { document.querySelector('#resCuentas').open = true; }); await foto('viaje_resultado.png', '#resAdelanto'); }
    ok(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
  } catch (e) { ok(false, 'pantalla: ' + e.message); }
  await browser.close();
  console.log(`\n${n - mal} bien, ${mal} fallas`);
  process.exit(mal ? 1 : 0);
})();
