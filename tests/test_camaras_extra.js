/* Prueba de "deberíamos poder poner más cámaras en el plan personal" (dimi, 24-dic-2026): hasta 4 cámaras propias por
   evento, donde el jugador quiera; suman calidad y una propina del cliente. Y de "para qué hay transmisores inalámbricos si no
   me deja colocar ninguna cámara inalámbricamente": cada cámara se pone sin cable con un transmisor. Lógica, computadora y celular.
   Capturas en tests/capturas/extra_*.png.   Uso: NODE_PATH=/opt/node22/lib/node_modules node tests/test_camaras_extra.js */
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const G = require('../js/logic.js');

const RAIZ = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'capturas');
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://envivo-extra.test';
let fallas = 0, buenas = 0;
const bien = (c, m) => { if (c) { buenas++; console.log('✅', m); } else { fallas++; console.error('❌', m); } };
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };

/* ---------- Lógica ---------- */
{
  const s = G.newGame(7); let n = 100;
  s.equip = []; s.staff = [];
  const eq = (type) => { s.equip.push({ id: ++n, type, condition: 100 }); return n; };
  for (let i = 0; i < 14; i++) eq('cam_zony_hxr_mk2500');
  const dron = eq('dron_dgi_micro_4_pro');
  for (let i = 0; i < 14; i++) s.staff.push({ id: ++n, name: 'Cam ' + i, role: 'camarografo', skill: 3, tier: 'junior', wage: 50, morale: 90, events: 5 });
  s.staff.push({ id: ++n, name: 'Piloto', role: 'piloto_dron', skill: 3, tier: 'junior', wage: 50, morale: 90, events: 5 });
  const E = s.equip.map((e) => e.id), P = s.staff.map((p) => p.id);
  const crudo = (c, col, staff) => G.computeQuality(s, c, staff || s.staff, s.equip, col).parts.reduce((a, p) => a + p[1], 0);
  let total = true, autoLimpio = true, cerca = true, sinNadie = true;
  Object.keys(G.EVENT_TYPES).forEach((type) => {
    const c = { type, cams: G.EVENT_TYPES[type].cams[1], diff: 3, outdoor: true };
    const a = G.cameraPlan(s, c, E, P);
    if (a.libres || a.positions.some((p) => p.libre && p.asignado) || a.positions.filter((p) => p.libre).length !== 4) autoLimpio = false;
    const usadas = new Set(a.colocacion.map((x) => x.e)), quedan = E.filter((e) => e !== dron && !usadas.has(e));
    const col = a.colocacion.concat([1, 2, 3, 4].map((i) => ({ p: 'libre_' + i, e: quedan[i - 1] })));
    if (!G.validarColocacion(s, c, E, P, col).ok || crudo(c, col) - crudo(c) !== 6) { total = false; console.error(type, crudo(c, col) - crudo(c)); }
    // Pegada a otra (1 % al lado de la primera propia) no suma y lo dice; sin nadie que la maneje, tampoco
    const m = G.cameraPlan(s, c, E, P, col).positions.find((p) => p.key === 'libre_1');
    const col2 = a.colocacion.concat([{ p: 'libre_1', e: quedan[0] }, { p: 'libre_2', e: quedan[1], x: m.x + 1, y: m.y }]);
    const p2 = G.cameraPlan(s, c, E, P, col2);
    if (p2.libres !== 1 || p2.positions.find((p) => p.key === 'libre_2').pista !== 'repetida') { cerca = false; console.error(type, p2.libres); }
    if (G.cameraPlan(s, c, E, P, a.colocacion.concat([{ p: 'libre_1', e: quedan[0], o: 0 }])).libres) sinNadie = false;
  });
  bien(autoLimpio, 'Todos los eventos tienen 4 cámaras extra y el automático no las llena');
  bien(total, 'Las 4 cámaras extra suman +6 de calidad en todos los eventos');
  bien(cerca, 'Una cámara pegada a otra no suma y avisa que la alejes');
  bien(sinNadie, 'Una cámara extra sin nadie que la maneje no suma');
  const c = { type: 'boda', cams: 1, diff: 1 };
  bien(!G.validarColocacion(s, c, E, P, [{ p: 'libre_1', e: dron }]).ok, 'El dron no va en una cámara extra de piso');
  // Sin cable: un transmisor por cámara; suma, y entra donde un cable no puede
  {
    const g = JSON.parse(JSON.stringify(s)); g.equip.push({ id: 9001, type: 'tx_hollyband_marte_4k', condition: 100 });
    const E2 = g.equip.map((e) => e.id), v = (k, col, eqs) => G.validarColocacion(g, k, eqs || E2, P, col);
    const q = (k, col) => G.computeQuality(g, k, g.staff, g.equip, col).parts.reduce((a, p) => a + p[1], 0);
    const [a, b] = E, misa = { type: 'misa', cams: 1, diff: 1 };
    bien(q(misa, [{ p: 'fondo', e: a, w: 1 }]) === q(misa, [{ p: 'fondo', e: a, w: 0 }]) + 1, 'Una cámara sin cable suma +1');
    bien(v(misa, [{ p: 'fondo', e: a, w: 1 }, { p: 'libre_1', e: b, w: 1 }]).motivo === 'transmisor', 'Dos cámaras sin cable con un solo transmisor: no, y dice por qué');
    bien(v(misa, [{ p: 'fondo', e: a, w: 1 }], E).motivo === 'transmisor', 'Sin llevar el transmisor no se puede');
    const fuera = (w) => v(misa, [{ p: 'libre_1', e: a, x: 8, y: 50, w }]);
    bien(fuera(1).ok && fuera(0).motivo === 'punto', 'Fuera de la iglesia: sin cable sí, con cable no');
    bien(v(misa, [{ p: 'fondo', e: a, w: 2 }]).motivo === 'formato', 'Un valor raro de conexión se rechaza');
    // En el barrial el juego ya le daba solo el transmisor a la cámara de la cancha; si el jugador lo pide para otra, manda él
    const ba = { type: 'barrial', cams: 2, diff: 2, outdoor: true }, au = G.cameraPlan(g, ba, E2, P).colocacion;
    const pl = G.cameraPlan(g, ba, E2, P, au.map((x) => (x.p === 'principal' ? Object.assign({}, x, { w: 1 }) : x)));
    bien(pl.positions[0].transmisor && pl.tx.usados === 1 && !pl.positions.find((p) => p.key === 'cancha').transmisor, 'El transmisor va a la cámara que elige el jugador');
  }
  // Propina: el mismo evento con y sin cámaras extra
  const jugar = (extras) => {
    const g = JSON.parse(JSON.stringify(s)); g.idc = 5000; g.contracts = [];
    ['sw_vmax_pro_pc', 'audio_pro', 'mics', 'encoder'].forEach((type) => g.equip.push({ id: ++n, type, condition: 100 }));
    [['sonidista'], ['tecnico_transmision'], ['director']].forEach(([role]) => g.staff.push({ id: ++n, name: role, role, skill: 5, tier: 'senior', wage: 50, morale: 90, events: 50 }));
    g.stats.events = 20; g.rep = 40;
    const k = G.addContract(g, 'boda'); Object.assign(k, { cams: 1, rival: false, story: false, daysLeft: 5, pay: 1000 });
    const eqs = g.equip.filter((e) => e.id !== dron).map((e) => e.id), per = g.staff.filter((p) => p.role !== 'piloto_dron').map((p) => p.id).slice(-10);
    const au = G.cameraPlan(g, k, eqs, per), us = new Set(au.colocacion.map((x) => x.e));
    const q = au.camaras.filter((x) => !us.has(x.equipId)).map((x) => x.equipId);
    const col = au.colocacion.concat(Array.from({ length: extras }, (_, i) => ({ p: 'libre_' + (i + 1), e: q[i] })));
    const r = G.startEvent(g, k.id, per, eqs, col);
    if (r && r.ok === false) throw new Error(r.msg);
    g.currentEvent.incidents = []; g.currentEvent.step = 0; g.currentEvent.deltas = []; g.currentEvent.base = 95;
    return G.finishEvent(g).result;
  };
  const r0 = jugar(0), r4 = jugar(4);
  bien(r0.bonoCamaras === 0 && r4.camarasExtra === 4 && r4.bonoCamaras === Math.round(r0.pay * 0.12) && r4.pay === r0.pay + r4.bonoCamaras, `El cliente paga 12 % más con 4 cámaras extra (${r0.pay} → ${r4.pay})`);
}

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
      ['cam_zony_hxr_mk2500', 'cam_zony_hxr_mk2500', 'cam_zony_hxr_mk2500', 'cam_zony_pxv_z760', 'dron_dgi_micro_4_pro', 'sw_vmax_pro_pc', 'audio_pro', 'mics', 'encoder', 'router4g', 'ups'].forEach((type) => s.equip.push({ id: id(), type, condition: 95 }));
      [['Ana Lema', 'camarografo', 5], ['Kevin Toapanta', 'camarografo', 2], ['Luis Pazmiño', 'camarografo', 2], ['Rosa Vera', 'camarografo', 1], ['Diego Andrade', 'piloto_dron', 3], ['Carla Ortiz', 'director', 4], ['Diego Salazar', 'sonidista', 3], ['Mishell Cedeño', 'tecnico_transmision', 3]]
        .forEach(([name, role, skill]) => s.staff.push({ id: id(), name, role, skill, tier: 'semi_senior', wage: 60, morale: 90, events: 10, eventos_nacionales: 10, eventos_internacionales: 0 }));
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
  const plan = (page) => page.evaluate(() => {
    const pl = window.__game.prepPlan(), s = window.__game.state;
    const cp = window.Game.cameraPlan(s, s.contracts[0], pl.equipIds, pl.staffIds, pl.colocacion);
    return { q: pl.crudo, camaras: cp.camaras, libres: cp.libres, tx: cp.tx, positions: cp.positions };
  });
  try {
    await Promise.all([false, true].map(async (movil) => {
      const cual = movil ? 'celular' : 'computadora';
      const { ctx, page } = await abrir(movil);
      await page.evaluate(() => {
        const s = window.__game.state;
        s.idc++; s.equip.push({ id: s.idc, type: 'tx_hollyband_marte_4k', condition: 100 });
        for (let i = 0; i < 3; i++) { s.idc++; s.equip.push({ id: s.idc, type: 'cam_zony_hxr_mk2500', condition: 100 }); s.idc++; s.staff.push({ id: s.idc, name: 'Extra ' + i, role: 'camarografo', skill: 2, tier: 'junior', wage: 30, morale: 90, events: 3 }); }
      });
      await page.locator('.prep-top [data-act="close"]').click(); await preparar(page);   // la lista con las cámaras nuevas
      await paso(page, 'camaras');
      const aviso = () => page.locator('#prepCalcC .pe-ex').first().innerText();
      bien(/0 de 4/i.test(await aviso()) && /marca una cámara más en Equipos|cámara sin usar/.test(await aviso()), `[${cual}] El plan explica las cámaras extra: ${(await aviso()).replace(/\s+/g, ' ')}`);
      for (const [p, a] of [['personal', 'tog-staff'], ['equipos', 'tog-equip']]) { await paso(page, p); await page.evaluate((a) => { document.querySelectorAll(`#modal input[data-act="${a}"]`).forEach((x) => { if (!x.checked) x.click(); }); }, a); }
      await paso(page, 'camaras');
      let pl = await plan(page);
      const q0 = pl.q;
      bien((await page.locator('#prepCalcC button.pe-clr[data-k^="libre_"]').count()) === 1, `[${cual}] La lista enseña solo la siguiente cámara extra vacía`);
      const quedan = pl.camaras.filter((x) => !x.en).map((x) => x.equipId);
      bien(quedan.length >= 2, `[${cual}] Sobran ${quedan.length} cámaras del plan indicado`);
      await page.screenshot({ path: path.join(OUT, `extra_${cual}_1_antes.png`) });
      // La primera, con un toque en el panel; la segunda, tocando el plano
      await page.locator(`#prepCalcC .pe-cc[data-id="${quedan[0]}"]`).click(); await page.waitForTimeout(120);
      await page.locator('#prepCalcC .pe-qb[data-k^="libre_"]').first().click(); await page.waitForTimeout(120);
      pl = await plan(page);
      bien(pl.libres === 1 && pl.q === q0 + 2, `[${cual}] La primera cámara extra sube la calidad +2 (${q0} → ${pl.q})`);
      if (await page.locator('#prepCalcC .pe-qk').count()) await page.locator('#prepCalcC .pe-qk').click();
      await page.locator(`#prepCalcC .pe-cc[data-id="${quedan[1]}"]`).click(); await page.waitForTimeout(150);
      const [x, y] = await page.evaluate(() => { const s = document.querySelector('#prepCalcC svg.pe-dia'), pt = s.createSVGPoint(); pt.x = 12 * 3.6; pt.y = 93 * 2.64; const q = pt.matrixTransform(s.getScreenCTM()); return [q.x, q.y]; });
      if (movil) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
      await page.waitForTimeout(150);
      pl = await plan(page);
      const o = pl.positions.find((p) => p.equipId === quedan[1]);
      bien(!!o && Math.abs(o.x - 12) <= 1 && Math.abs(o.y - 93) <= 1, `[${cual}] La segunda queda donde toco el plano (${o && o.key} en ${o && o.x}, ${o && o.y})`);
      bien(pl.libres === 2 && /2 de 4/i.test(await aviso()) && /\+4 de calidad · \+6 % de pago/.test(await aviso()), `[${cual}] El aviso dice cuánto suman: ${(await aviso()).replace(/\s+/g, ' ')}`);
      const ancho = await page.evaluate(() => { const m = document.querySelector('#modal'); return m.scrollWidth <= m.clientWidth + 1; });
      bien(ancho, `[${cual}] Nada se sale de la pantalla`);
      await page.locator('#prepCalcC .pe-ex').first().evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: path.join(OUT, `extra_${cual}_2_aviso.png`) });
      await page.locator('#prepCalcC svg.pe-dia').evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: path.join(OUT, `extra_${cual}_3_plano.png`) });
      // El "?" del porcentaje: qué mide, de dónde sale y cómo subirlo
      const listo = page.locator('#prepCalcC .pe-qk'); if (await listo.count()) await listo.click();
      const quien = (k) => page.locator(`#prepCalcC .pe-qm-b[data-k="${k}"]`);
      await quien('principal').click(); await page.waitForTimeout(100);
      let pq = await page.locator('#prepCalcC .pe-pq').innerText();
      bien(/lo bien que trabaja esta cámara/.test(pq) && /De dónde sale/i.test(pq) && /Para subirlo/i.test(pq) && /ideal aquí/.test(pq), `[${cual}] «?» de la principal: ${pq.replace(/\s+/g, ' ')}`);
      await page.locator('#prepCalcC .pe-pq').evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: path.join(OUT, `extra_${cual}_5_porque.png`) });
      await quien(o.key).click(); await page.waitForTimeout(100);
      pq = await page.locator('#prepCalcC .pe-pq').innerText();
      bien((await page.locator('#prepCalcC .pe-pq').count()) === 1 && /basta con 60 %/.test(pq) && /donde tú la pusiste/.test(pq), `[${cual}] «?» de una cámara extra: ${pq.replace(/\s+/g, ' ')}`);
      bien(!/Movida por ti|Fuera de su marca/.test(await page.locator(`#prepCalcC button.pe-clr[data-k="${o.key}"]`).innerText()), `[${cual}] Una cámara extra ya no dice que está fuera de su marca`);
      bien(await page.evaluate(() => { const m = document.querySelector('#modal'); return m.scrollWidth <= m.clientWidth + 1; }), `[${cual}] Con el «?» abierto nada se sale de la pantalla`);
      await page.locator('#prepCalcC .pe-pq [data-pe-act="porque"]').click(); await page.waitForTimeout(100);
      bien((await page.locator('#prepCalcC .pe-pq').count()) === 0, `[${cual}] «Entendido» lo cierra`);
      // Sin cable: tocar la cámara principal del plano y elegir «Sin cable»
      const sel = page.locator('#prepCalcC .pe-qk'); if (await sel.count()) await sel.click();
      await page.locator('#prepCalcC button.pe-clr[data-k="principal"]').click(); await page.waitForTimeout(100);
      await page.locator('#prepCalcC [data-pe-act="inal"][data-id="1"]').click(); await page.waitForTimeout(100);
      pl = await plan(page);
      bien(pl.positions[0].transmisor && pl.tx.usados === 1 && (await page.locator('#prepCalcC .pe-onda').count()) === 1, `[${cual}] «Sin cable» usa el transmisor y el plano muestra la señal`);
      bien(/1 de 1 en uso/.test(await page.locator('#prepCalcC .pe-ex-tx').innerText()), `[${cual}] El aviso cuenta los transmisores en uso`);
      await page.locator('#prepCalcC svg.pe-dia').evaluate((e) => e.scrollIntoView({ block: 'start' }));
      await page.locator('#prepCalcC [data-pe-act="inal"]').first().evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: path.join(OUT, `extra_${cual}_4_sin_cable.png`) });
      // Quitar el transmisor en Equipos: vuelve al cable sin romper el plan
      const txs = page.locator('#modal label.pick:has(input[data-act="tog-equip"])').filter({ hasText: 'Hollyband Marte' }).locator('input');
      await paso(page, 'equipos'); await txs.evaluate((x) => x.click()); await paso(page, 'camaras');
      pl = await plan(page);
      bien(!pl.positions[0].inalambrica && pl.libres === 2 && pl.tx.total === 0, `[${cual}] Al quitar el transmisor, la cámara vuelve al cable y el plan sigue`);
      if (!(await page.locator('#prepCalcC .pe-dt').count())) await page.locator('#prepCalcC button.pe-clr[data-k="principal"]').click();
      await page.waitForTimeout(100);
      bien(/transmisor de video inalámbrico en Equipos/.test(await page.locator('#prepCalcC .pe-dt').innerText()), `[${cual}] Sin transmisor, dice qué llevar`);
      await paso(page, 'equipos'); await txs.evaluate((x) => x.click()); await paso(page, 'camaras');
      await page.click('[data-act="go-live"]');
      await page.waitForFunction(() => window.__game.state.currentEvent);
      bien((await page.evaluate(() => window.__game.state.currentEvent.cameraPlan.libres)) === 2, `[${cual}] Sale al aire con las 2 cámaras extra`);
      await ctx.close();
    }));
  } catch (e) { fallas++; console.error('❌ Error:', e.message); }
  bien(!errores.length, `Sin errores de JavaScript ${errores.slice(0, 3).join(' | ')}`);
  await browser.close();
  console.log(`\n${buenas} bien, ${fallas} mal`);
  process.exit(fallas ? 1 : 0);
})();
