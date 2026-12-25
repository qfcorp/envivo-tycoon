/* Unidades móviles por dentro (dimi, 24-dic-2026): cada móvil trae su equipo, cuenta en el evento, y se le monta equipo extra.
   Lógica (Node) y pantallas (Chromium, computadora y celular). Capturas en tests/capturas/movil_*.png.
   Uso: NODE_PATH=/opt/node22/lib/node_modules node tests/test_moviles.js */
'use strict';
const path = require('path');
const fs = require('fs');
const G = require('../js/logic.js');
global.Game = G;
require('../js/premium.js');   // las móviles que se canjean con créditos
let fallas = 0, buenas = 0;
const bien = (c, m) => { if (c) { buenas++; console.log('✅', m); } else { fallas++; console.error('❌', m); } };

/* ---------- Lógica ---------- */
function partida(movil, roles) {
  const s = G.newGame(7);
  Object.assign(s, { money: 500000, rep: 60, storyDone: true, chapter: 5, saga2: { pend: [] } });
  s.stats.events = 20;
  let id = 900;
  const mas = (type) => { s.equip.push({ id: ++id, type, condition: 100 }); return id; };
  ['cam_pro', 'cam_pro', 'cam_pro'].forEach(mas);
  const van = movil ? mas(movil) : null;
  (roles || ['camarografo', 'camarografo', 'camarografo', 'director', 'sonidista', 'tecnico_transmision', 'operador_repeticion', 'operador_graficos', 'cablero', 'coordinador_piso']).forEach((role) => s.staff.push({ id: ++id, name: 'P' + id, role, skill: 3, tier: 'junior', wage: 50, morale: 80, xp: 0, events: 0 }));
  s.idc = id;
  G.addContract(s, 'ligapro', 1);
  const c = s.contracts[s.contracts.length - 1];
  Object.assign(c, { cams: 3, audio: true, stream: true, diff: 4, rival: false });
  return { s, c, van };
}
const calidad = (s, c, ids, staff) => G.computeQuality(s, c, staff || s.staff, s.equip.filter((e) => ids.includes(e.id)));
const tiene = (q, k) => q.parts.some((p) => p[2] === k);
{
  Object.keys(G.CATALOG).filter((k) => /^ob/.test(G.CATALOG[k].subtipo || '')).forEach((k) => {
    const m = G.movilDe(k);
    bien(m && m.dentro.length && m.dentro.every((x) => G.CATALOG[x] && G.sePuedeMontar(G.CATALOG[x])), `${G.CATALOG[k].name}: trae ${m ? m.dentro.length : 0} equipos y ${m ? m.extras : 0} espacios`);
    if (m) bien(m.dentro.every((x) => G.CATALOG[x].cat !== 'switcher' || G.CATALOG[x].q <= G.CATALOG[k].q), `${k}: su switcher de fábrica no pasa la calidad de la móvil`);
  });
  const { s, c, van } = partida('unidad_movil');
  const cams = s.equip.filter((e) => e.type === 'cam_pro').map((e) => e.id);
  const sin = calidad(s, c, cams), con = calidad(s, c, cams.concat(van));
  bien(!tiene(sin, 'parte.repeticiones') && tiene(con, 'parte.repeticiones') && tiene(con, 'parte.graficos') && tiene(con, 'parte.intercom'), 'la móvil sola da repeticiones, gráficos e intercom');
  bien(con.q > sin.q, `la calidad sube al llevarla (${sin.q} → ${con.q})`);
  const sinOp = s.staff.filter((p) => !/repeticion|graficos/.test(p.role));
  bien(!tiene(calidad(s, c, cams.concat(van), sinOp), 'parte.repeticiones_sin_operador') && !tiene(calidad(s, c, cams.concat(van), sinOp), 'parte.graficos_sin_operador'), 'sin operadores, lo de adentro queda apagado y no resta');
  bien(s.equip.length === 5 && G.countCat(s, 'replay') === 0, 'lo de adentro no aparece como equipo suelto (no se vende)');
  // Montar y bajar
  const antes = G.cuentaBodega(s);
  const cam = cams[0];
  bien(G.montar(s, van, cam).ok && G.cuentaBodega(s) === antes - 1, 'montar una cámara libera un lugar de la bodega');
  bien(!G.montar(s, van, van).ok && !G.montar(s, cam, cams[1]).ok, 'no se monta una móvil dentro de otra ni un equipo en una cámara');
  const ids = s.equip.map((e) => e.id), st = s.staff.map((p) => p.id);
  const con1 = G.planTransporte(s, c, st, ids).bultos; G.desmontar(s, cam); const con0 = G.planTransporte(s, c, st, ids).bultos;
  bien(con0 - con1 === G.bultosDe(G.CATALOG.cam_pro), `lo montado no suma bultos (${con0} → ${con1})`);
  G.montar(s, van, cam);
  bien(G.planTransporte(s, c, st, ids.filter((x) => x !== van)).bultos > con1, 'si la móvil no va, lo montado sí es un bulto');
  // Comprar directo, con la bodega llena y hasta llenar los espacios
  while (G.cuentaBodega(s) < G.maxEquip(s)) s.equip.push({ id: ++s.idc, type: 'raincover', condition: 100 });
  bien(!G.buy(s, 'raincover').ok, 'bodega llena: no se compra suelto');
  let n = 0; while (G.buy(s, 'mic_shur_sm59', van).ok && n < 50) n++;
  const vv = s.equip.find((e) => e.id === van);
  bien(n === 12 && G.extrasDe(s, van).length === 13 && !G.espaciosMovil(s, vv, 'mic_shur_sm59') && G.espaciosMovil(s, vv, 'cam_pro') === 5, 'se compra directo para la móvil: 12 equipos varios, y la cámara no les quita lugar');
  bien(!G.desmontar(s, cam).ok, 'con la bodega llena no se puede bajar (no hay dónde ponerlo)');
  const d = G.deserialize(G.serialize(s));
  bien(G.extrasDe(d, van).length === 13, 'lo montado sigue ahí al guardar y abrir la partida');
  s.equip = s.equip.filter((e) => e.type !== 'raincover' && e.id !== van);
  bien(G.extrasDe(s, van).length === 0 && G.cuentaBodega(s) === s.equip.length, 'si la móvil se vende, lo montado vuelve a contar en la bodega');
}
{
  // Un puesto de cámara lleva cámara, lente y trípode; aparte, los espacios para otras cosas (dimi, 24-dic)
  const APARTE = ['generador', 'grua', 'dron4k', 'sop_jib_proeme_4m', 'tx_terradek_rayo_6', 'fib_cable_smpte_100m', 'mic_shur_sm59'];
  Object.entries({ veh_sprinto_ob_usada: [4, 8], unidad_movil: [6, 12], nv_unidad_4k: [8, 16], veh_trailer_ob_hd12: [12, 22], veh_trailer_ob_uhd20: [20, 30] }).forEach(([k, [n, ex]]) => {
    const { s, van } = partida(k), v = s.equip.find((e) => e.id === van);
    const pone = (type) => { s.equip.push({ id: ++s.idc, type, condition: 100 }); return G.montar(s, van, s.idc).ok; };
    let ok = true;
    ['cam_zony_hdk_3600', 'lente_kit_mft', 'sop_manfrotti_608'].forEach((x) => { for (let i = 0; i < n; i++) ok = pone(x) && ok; });
    const [c, o] = G.puestosMovil(s, v);
    ok = ok && c.n === n && c.max === n && o.n === 0 && !pone('cam_pro');
    for (let i = 0; i < ex; i++) ok = pone(APARTE[i % APARTE.length]) && ok;
    bien(ok && APARTE.concat('cam_pro', 'lente_kit_mft', 'sop_manfrotti_608').every((x) => !pone(x)), `${k}: ${n} cámaras con su lente y su trípode, más ${ex} equipos aparte; ni uno más`);
  });
  const { s, van } = partida('unidad_movil'), v = s.equip.find((e) => e.id === van);
  for (let i = 0; i < 8; i++) { s.equip.push({ id: ++s.idc, type: 'lente_kit_mft', condition: 100 }); G.montar(s, van, s.idc); }
  const [c, o] = G.puestosMovil(s, v);
  bien(c.n === 6 && o.n === 2 && G.espaciosMovil(s, v, 'cam_pro') === 6, 'los lentes de más van con los otros equipos y no les quitan lugar a las cámaras');
}
{
  // Equipo de fábrica según el precio, y lo mejor de cada cosa en la más moderna
  const cats = ['switcher', 'audio', 'intercom', 'encoder', 'replay', 'graphics'], q = (k, c) => Math.max(0, ...G.movilDe(k).dentro.map((x) => G.CATALOG[x]).filter((x) => x.cat === c).map((x) => x.q));
  const orden = ['veh_sprinto_ob_usada', 'unidad_movil', 'nv_unidad_4k', 'veh_trailer_ob_hd12', 'veh_trailer_ob_uhd20'];
  bien(orden.every((k, i) => !i || cats.every((x) => q(k, x) >= q(orden[i - 1], x))), 'cada móvil trae equipo igual o mejor que la anterior');
  bien(cats.every((x) => q('veh_trailer_ob_uhd20', x) === Math.max(...Object.values(G.CATALOG).filter((y) => y.cat === x).map((y) => y.q))), 'la más moderna trae lo mejor que existe de cada cosa');
}
{
  // Lo que le falta a la móvil según lo que lleva (dimi, 24-dic: «debería indicar qué falta para la móvil, por ejemplo cables de fibra»)
  const { s, van } = partida('unidad_movil'), v = s.equip.find((e) => e.id === van);
  s.equip = [v];
  const pone = (type, n) => { for (let i = 0; i < (n || 1); i++) { s.equip.push({ id: ++s.idc, type, condition: 100 }); G.montar(s, van, s.idc); } };
  const f = (k) => G.faltaMovil(s, v).find((x) => (x.req || x.cat) === k), falta = (k) => (f(k) ? f(k).max - f(k).n : 0);
  bien(falta('cam') === 1 && ['mics', 'internet', 'power', 'rain'].every((k) => falta(k) === 1) && !falta('support'), 'vacía: pide cámara, micrófonos, internet, energía y lluvia');
  pone('cam_zony_hdk_3600', 5);
  bien(!falta('cam') && falta('cable_fibra_smpte') === 3 && falta('lente_b4') === 5 && falta('support') === 5, 'con 5 cámaras de sistema pide 3 fibras, 5 lentes y 5 trípodes');
  bien(f('cable_fibra_smpte').key === 'fib_cable_smpte_100m' && !f('cable_fibra_smpte').mios.length, 'dice qué fibra comprar');
  s.equip.push({ id: ++s.idc, type: 'fib_cable_smpte_100m', condition: 100 });
  bien(f('cable_fibra_smpte').mios[0] === s.idc && G.montar(s, van, s.idc).ok && falta('cable_fibra_smpte') === 2, 'si ya tienes una suelta, la ofrece; al subirla queda faltando una menos');
  pone('fib_cable_smpte_100m', 2); pone('lente_kanon_kx21x8_2', 5); pone('sop_manfrotti_504x', 5); ['mics', 'router4g', 'ups', 'raincover'].forEach((k) => pone(k));
  bien(!G.faltaMovil(s, v).length, 'completa: ya no falta nada');
  const t = partida('veh_trailer_ob_uhd20'), tv = t.s.equip.find((e) => e.id === t.van);
  for (let i = 0; i < 20; i++) { t.s.equip.push({ id: ++t.s.idc, type: 'cam_zony_hdk_3600', condition: 100 }); G.montar(t.s, t.van, t.s.idc); }
  const ft = G.faltaMovil(t.s, tv);
  bien(ft.some((x) => x.req === 'generador') && !ft.some((x) => x.req === 'cable_fibra_smpte'), 'el tráiler de 20 pide su generador; su fibra de fábrica alcanza para las 20');
  bien(!G.faltaMovil(s, { id: 1, type: 'srv_unidad_movil_4cam' }).length, 'la alquilada no pide nada');
}
{
  // Mejorar lo de adentro: se entrega lo usado y se paga la diferencia
  const { s, c, van } = partida('veh_sprinto_ob_usada'), v = s.equip.find((e) => e.id === van);
  const cams = s.equip.map((e) => e.id), q0 = calidad(s, c, cams).q, viejo = 'sw_blackmagia_atom_tv_estudio_hd9_iso', venta0 = G.sellPrice(v);
  const op = G.mejorasDentro(s, v, viejo).find((x) => x.type === 'sw_rosco_carbonita_ultra'), plata0 = s.money;
  bien(op && op.usado === G.sellPrice({ type: viejo, condition: 100 }) && op.paga === op.precio - op.usado, `por el switcher usado te dan ${op.usado}; pagas ${op.paga} de ${op.precio}`);
  bien(G.mejorarDentro(s, van, viejo, op.type).ok && s.money === plata0 - op.paga && G.dentroDe(v).some((x) => x.type === op.type) && !G.dentroDe(v).some((x) => x.type === viejo), 'la mejora se cobra y reemplaza al que traía');
  bien(calidad(s, c, cams).q > q0, `el switcher nuevo cuenta en el evento (${q0} → ${calidad(s, c, cams).q})`);
  bien(!G.mejorarDentro(s, van, viejo, op.type).ok && !G.mejorarDentro(s, van, op.type, viejo).ok, 'no se paga dos veces ni se cambia por uno peor');
  const d = G.deserialize(G.serialize(s));
  bien(G.dentroDe(d.equip.find((e) => e.id === van)).some((x) => x.type === op.type), 'la mejora sigue ahí al guardar y abrir la partida');
  const suma = G.sellPrice(v) - venta0;
  bien(suma > 0 && suma < op.paga, `al vender la móvil te pagan también la mejora, como usada (+${suma}), sin que sea negocio`);
  v.condition = 40;
  const barata = G.mejorasDentro(s, v, 'audio_pro')[0];
  v.condition = 100;
  bien(barata.usado < G.mejorasDentro(s, v, 'audio_pro')[0].usado, 'si la móvil está gastada, te dan menos por lo usado');
  s.rep = 5;
  const f = G.mejorasDentro(s, v, 'audio_pro').find((x) => x.fama);
  bien(f && !G.mejorarDentro(s, van, 'audio_pro', f.type).ok, 'pide la misma fama que la tienda');
  s.rep = 60; s.money = 10;
  bien(!G.mejorarDentro(s, van, 'audio_pro', barata.type).ok && s.money === 10, 'sin dinero no se cambia');
  const top = partida('veh_trailer_ob_uhd20'), tv = top.s.equip.find((e) => e.id === top.van), al = partida('srv_unidad_movil_4cam'), av = al.s.equip.find((e) => e.id === al.van);
  bien(G.dentroDe(tv).every((x) => !G.mejorasDentro(top.s, tv, x.type).length) && G.dentroDe(av).every((x) => !G.mejorasDentro(al.s, av, x.type).length), 'la más moderna no tiene nada que mejorar, y la alquilada no se toca');
}
{
  // El tráiler lleno (20 cámaras con todo) sale a un evento de 3 cámaras y no baja la calidad ni se rompe nada
  const { s, c, van } = partida('veh_trailer_ob_uhd20');
  const sin = G.suggestLoadout(s, c.id), qSin = calidad(s, c, sin.equipIds, s.staff.filter((p) => sin.staffIds.includes(p.id))).q;
  ['cam_pro', 'lente_kit_mft', 'sop_manfrotti_608'].forEach((t) => { for (let i = 0; i < 20; i++) { s.equip.push({ id: ++s.idc, type: t, condition: 100 }); G.montar(s, van, s.idc); } });
  const lo = G.suggestLoadout(s, c.id), qLo = calidad(s, c, lo.equipIds, s.staff.filter((p) => lo.staffIds.includes(p.id))).q;
  const todo = [...new Set(lo.equipIds.concat(G.extrasDe(s, van).map((e) => e.id)))], qTodo = calidad(s, c, todo, s.staff.filter((p) => lo.staffIds.includes(p.id))).q;
  bien(qLo >= qSin && qTodo >= qLo, `tráiler lleno con 60 piezas: la calidad no baja (${qSin} → automático ${qLo}, con todo marcado ${qTodo})`);
  bien(G.planTransporte(s, c, lo.staffIds, todo).bultos <= G.planTransporte(s, c, lo.staffIds, lo.equipIds).bultos, 'las 60 piezas no suman bultos');
  bien(G.startEvent(s, c.id, lo.staffIds, todo).ok, 'el evento sale al aire con las 60 piezas');
}
{
  // Elegir lo mejor: la móvil va, con lo suyo, y no se lleva aparte lo que ya trae
  const { s, c, van } = partida('unidad_movil');
  ['switch_basic', 'audio_basic', 'encoder', 'mic_shur_sm59'].forEach((k) => s.equip.push({ id: ++s.idc, type: k, condition: 100 }));
  const mic = s.equip.find((e) => e.type === 'mic_shur_sm59').id;
  G.montar(s, van, mic);
  const lo = G.suggestLoadout(s, c.id), tipos = s.equip.filter((e) => lo.equipIds.includes(e.id)).map((e) => e.type);
  bien(lo.equipIds.includes(van) && lo.equipIds.includes(mic) && !tipos.includes('switch_basic') && !tipos.includes('audio_basic') && !tipos.includes('encoder'), `Elegir lo mejor: lleva la móvil y lo montado, no lo repetido (${tipos.join(', ')})`);
}
{
  // Muchos eventos completos con cada móvil: nada se rompe y lo de adentro no se queda en la bodega
  let hechos = 0, mal = 0;
  ['veh_sprinto_ob_usada', 'unidad_movil', 'nv_unidad_4k', 'veh_trailer_ob_hd12', 'veh_trailer_ob_uhd20', 'srv_unidad_movil_4cam'].forEach((k) => {
    for (let i = 0; i < 60; i++) {
      const { s, c, van } = partida(k);
      s.seed = 1000 + i * 77;
      s.equip.find((e) => e.id === van).condition = i % 3 ? 100 : 25;
      const lo = G.suggestLoadout(s, c.id), n0 = s.equip.length;
      if (!G.startEvent(s, c.id, lo.staffIds, lo.equipIds).ok) { mal++; continue; }
      let inc, g = 0;
      while ((inc = G.currentIncident(s)) && g++ < 20) { if (inc.reto && G.empezarReto) { /* se responde con una opción */ } const op = inc.choices.filter((x) => x.ok); if (!G.resolveIncident(s, op[i % op.length].i).ok) { mal++; break; } }
      const r = G.finishEvent(s);
      if (!r.ok || !Number.isFinite(s.money) || s.equip.some((e) => e.fijo || typeof e.id !== 'number' || !(e.condition >= 1)) || s.equip.length > n0) mal++; else hechos++;
    }
  });
  bien(mal === 0, `${hechos} eventos completos con las 6 móviles, sin errores`);
}
{
  // Intentos en línea: igual que antes (el servidor los repite)
  const { s, c, van } = partida('unidad_movil');
  s.intento = true;
  bien(G.esIntento(s) && !tiene(calidad(s, c, s.equip.map((e) => e.id)), 'parte.repeticiones'), 'en los intentos en línea no cambia nada');
}

/* ---------- Pantallas ---------- */
(async () => {
  const { chromium } = require('playwright');
  const RAIZ = path.resolve(__dirname, '..'), OUT = path.join(__dirname, 'capturas');
  fs.mkdirSync(OUT, { recursive: true });
  const BASE = 'http://envivo-moviles.test';
  const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
  const { s, c } = partida('unidad_movil');
  c.daysLeft = 5; c.story = false;
  s.chapterSeen = s.chapter; s.contracts = [c];
  ['mic_shur_sm59', 'raincover'].forEach((k) => s.equip.push({ id: ++s.idc, type: k, condition: 100 }));
  const guardado = G.serialize(s), van = s.equip.find((e) => e.type === 'unidad_movil').id, cam = s.equip.find((e) => e.type === 'cam_pro').id;
  const browser = await chromium.launch();
  await Promise.all([false, true].map(async (movil) => {
    const donde = movil ? 'celular' : 'computadora', errores = [];
    const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block', locale: 'es-EC' }, movil ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } }));
    await ctx.addInitScript(() => { window.__ENVIVO_FECHA = '2026-06-10'; });
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route(BASE + '/**', (r) => {
      const p = decodeURIComponent(new URL(r.request().url()).pathname);
      if (p === '/vacia.html') return r.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
      if (p.startsWith('/api/')) return r.abort();
      const f = path.join(RAIZ, p);
      return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ contentType: TIPOS[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' });
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(6000);
    page.on('pageerror', (e) => errores.push(e.message));
    await page.goto(BASE + '/vacia.html');
    await page.evaluate((x) => localStorage.setItem('envivo_tycoon_save_v1', x), guardado);
    await page.goto(BASE + '/index.html');
    await page.waitForFunction(() => window.__game && window.__game.state && window.__game.state.rep === 60);
    await page.waitForTimeout(300);
    for (let k = 0; k < 6; k++) { const b = page.locator('#overlay.on [data-act="close"], #overlay.on [data-act="close-dia"], #overlay.on [data-act="close-story"]'); if (!(await b.count())) break; await b.first().click(); await page.waitForTimeout(80); }
    const foto = (n) => page.screenshot({ path: path.join(OUT, `movil_${n}_${donde}.png`) });
    const mont = () => page.evaluate((v) => window.Game.extrasDe(window.__game.state, v).length, van);
    await page.evaluate(() => window.EnVivoIr('bodega', 'equipos'));
    await page.locator(`[data-act="movil-abrir"][data-id="${van}"]`).first().click();
    await page.waitForSelector('#movilSheet');
    bien(await page.locator('.mv-pz').count() === 7, `${donde}: la ventana muestra los 7 equipos de adentro`);
    await page.waitForTimeout(200); await foto('dentro');
    await page.locator(`[data-act="movil-subir"][data-id="${cam}"]`).first().click();
    bien(await mont() === 1 && await page.locator('#movilN').innerText() === '1/18' && await page.locator('[data-puesto="cam"] > .num').innerText() === '1/6', `${donde}: «Subir» monta la cámara (1/6 puestos)`);
    const faltan = () => page.locator('.mv-falta').count();
    const f0 = await faltan();
    await page.locator('[data-falta="internet"] [data-act="movil-compra-falta"]').first().click();
    await page.waitForTimeout(100);
    bien(f0 >= 4 && await faltan() === f0 - 1 && await mont() === 2, `${donde}: dice lo que le falta (${f0} cosas) y se compra ahí mismo`);
    await page.locator('[data-act="movil-subir-falta"]').click();
    await page.waitForTimeout(100);
    bien(await mont() === 4 && await page.locator('[data-falta="mics"], [data-falta="rain"]').count() === 0, `${donde}: «Subir lo que ya tengo» sube el micrófono y el cobertor`);
    await page.evaluate(() => { document.getElementById('modal').scrollTop = 0; }); await page.waitForTimeout(150); await foto('falta');
    await page.locator('[data-act="movil-mejoras"][data-k="switch_pro"]').click();
    await page.waitForSelector('#mejoraSheet'); await page.waitForTimeout(200); await foto('mejora');
    await page.locator('[data-act="movil-mejorar"][data-n="sw_rosco_carbonita_ultra"]').click();
    await page.waitForSelector('#movilSheet');
    bien(await page.evaluate((v) => window.Game.dentroDe(window.__game.state.equip.find((e) => e.id === v)).some((x) => x.type === 'sw_rosco_carbonita_ultra'), van), `${donde}: «Mejorar» cambia el switcher y vuelve a la ventana`);
    await page.locator('[data-act="movil-comprar"]').click();
    bien(await page.locator('.mv-banner').count() === 1, `${donde}: la tienda avisa que se compra para la móvil`);
    await page.locator('[data-act="cat"][data-k="audio"]').click();
    await foto('tienda');
    await page.locator('[data-act="buy"][data-k="audio_basic"]').first().click();
    await page.waitForTimeout(100);
    bien(await mont() === 5, `${donde}: lo comprado queda montado en la móvil`);
    await page.locator('[data-act="movil-listo"]').click();
    await page.waitForSelector('#movilSheet');
    await page.locator('#movilN').scrollIntoViewIfNeeded(); await page.waitForTimeout(150); await foto('extras');
    bien(await page.evaluate(() => { const m = document.getElementById('modal'); return m.scrollWidth <= m.clientWidth + 1 && document.documentElement.scrollWidth <= window.innerWidth; }), `${donde}: nada se sale de la pantalla`);
    await page.locator('#modal [data-act="close"]').first().click();
    await page.click('nav button[data-tab="clientes"]');
    await page.locator('[data-act="prep"]').first().click();
    await page.click('#prepPasos [data-k="equipos"]');
    const chk = (i) => page.locator(`#eq-${i}`).isChecked();
    if (await chk(van)) await page.locator(`#eq-${van}`).click();
    bien(!(await chk(cam)), `${donde}: al dejar la móvil también se queda lo montado`);
    await page.locator(`#eq-${van}`).click();
    bien(await chk(cam) && await chk(van), `${donde}: al marcar la móvil se marca lo montado`);
    bien(await page.locator(`[data-movil="${van}"] .nec-va`).count() >= 5, `${donde}: la fila dice lo que ya cuenta`);
    await page.locator(`[data-movil="${van}"]`).scrollIntoViewIfNeeded(); await page.waitForTimeout(150); await foto('evento');
    await page.locator('[data-act="go-live"]').click();
    await page.waitForFunction(() => !!window.__game.state.currentEvent);
    bien(await page.evaluate(([v, k]) => { const e = window.__game.state.currentEvent; return e.equipIds.includes(v) && e.equipIds.includes(k) && e.parts.some((p) => p[2] === 'parte.repeticiones'); }, [van, cam]), `${donde}: el evento sale al aire con lo de adentro contando`);
    bien(!errores.length, `${donde}: sin errores de JavaScript ${errores.join(' | ')}`);
    await ctx.close();
  }));
  await browser.close();
  console.log(`\n${buenas} bien, ${fallas} mal`);
  process.exit(fallas ? 1 : 0);
})();
