/* Problemas de producciones reales (js/problemas_reales.js).
   Parte 1, lógica (Node):
     - cada problema sale solo cuando toca según lo que se lleva (sin intercom ≥ 2 cámaras, inalámbrico, encoder...)
     - ninguno entra en los primeros eventos ni en los intentos en línea (el validador no los conoce)
     - siempre hay una opción que se puede elegir; todas las salidas tienen texto; llevar el equipo abre su opción
     - las radios baratas quitan "Nadie trajo cómo comunicarse" pero no valen como intercom profesional
     - una mala salida sin intercom trae el siguiente problema (la cámara que se mueve al aire)
     - lista "Lo que te falta llevar": avisa lo que falta y desaparece al llevarlo
   Parte 2, navegador (celular 390x844): el aviso en Preparar evento, el problema en vivo y sin desborde ni errores.
   Uso:  NODE_PATH=/opt/node22/lib/node_modules node tests/test_problemas_reales.js      (SOLO_LOGICA=1: sin navegador) */
'use strict';
const path = require('path');
const fs = require('fs');
const RAIZ = path.resolve(__dirname, '..');
globalThis.window = globalThis;
require(path.join(RAIZ, 'js/datos.js'));
const G = require(path.join(RAIZ, 'js/logic.js'));
const PR = require(path.join(RAIZ, 'js/problemas_reales.js'));
const I = require(path.join(RAIZ, 'server/validador/intento.js'));

let fallas = 0, aciertos = 0;
function bien(c, m) { if (c) { aciertos++; console.log('✅', m); } else { fallas++; console.error('❌', m); } }

/* Un evento listo para salir al aire. o: { type, cams, diff, stream, audio, outdoor, equipos: [tipos], roles: [roles], imprevistos } */
function evento(o, semilla) {
  const s = G.newGame(semilla || 11);
  s.stats.events = o.eventos === undefined ? 8 : o.eventos;
  s.rep = 90; s.chapter = 3; s.chapterSeen = 3; s.money = 90000; s.stock.cable = 2; s.equip = [];
  let id = 9000;
  const tipos = Array(o.cams || 3).fill('cam_basic').concat(o.equipos || []);
  tipos.forEach((t) => s.equip.push({ id: id++, type: t, condition: 100 }));
  (o.roles || ['director', 'camarografo', 'camarografo', 'sonidista', 'tecnico_transmision', 'runner', 'productor', 'coordinador_piso'])
    .forEach((r, i) => s.staff.push({ id: id++, name: 'P' + i, role: r, skill: 4, wage: 50, morale: 80, tier: 'semi_senior' }));
  const c = s.contracts[0];
  Object.assign(c, { type: o.type || 'barrial', diff: o.diff || 3, cams: o.cams || 3, stream: o.stream !== false, audio: o.audio !== false, outdoor: !!o.outdoor, pay: 2000,
    rival: false, story: false, internacional: false, daysLeft: 5 });
  if (o.imprevistos) c.imprevistos = o.imprevistos; else delete c.imprevistos;
  s.contracts = [c];
  return { s, c };
}
function empezar(o, semilla) {
  const { s, c } = evento(o, semilla);
  const r = G.startEvent(s, c.id, s.staff.map((p) => p.id), s.equip.map((e) => e.id));
  if (!r.ok) throw new Error(r.msg);
  return s;
}
const sale = (k, o) => empezar(Object.assign({}, o, { imprevistos: [k] })).currentEvent.incidents.some((i) => i.key === k);

function logica() {
  const claves = PR.CLAVES;
  bien(claves.length === 11, `${claves.length} problemas reales registrados`);
  const T = G.TEXTOS;
  // Textos de todas las salidas
  const faltan = [];
  claves.forEach((k) => {
    if (!T[`inc.${k}.t`]) faltan.push(k + '.t');
    G.INCIDENTS[k].ops.forEach((op) => {
      if (!T[`inc.${k}.${op.k}`]) faltan.push(k + '.' + op.k);
      [op.si, op.no].filter(Boolean).forEach((x) => { if (typeof x.r === 'string' && !T[`inc.${k}.${x.r}`]) faltan.push(k + '.' + x.r); if (x.sigue && !G.INCIDENTS[x.sigue]) faltan.push(k + ' → ' + x.sigue); });
      if (op.falta && !T[op.falta]) faltan.push(op.falta);
    });
  });
  bien(!faltan.length, 'todos los textos existen' + (faltan.length ? ': ' + faltan.join(', ') : ''));

  // Cuándo sale cada uno
  const radio = 'ic_radios_motorala', inter = 'ic_hollyband_solidkom_c2', inal = Object.keys(G.CATALOG).find((k) => G.CATALOG[k].cat === 'wireless');
  bien(sale('real_sin_intercom', {}) && sale('real_al_aire', {}), 'sin intercom y con 3 cámaras: salen los problemas de comunicación');
  bien(!sale('real_sin_intercom', { equipos: [radio] }) && !sale('real_sin_intercom', { equipos: [inter] }), 'con radios o con intercom: ya no sale');
  bien(!sale('real_sin_intercom', { cams: 1 }), 'con una sola cámara: no sale');
  const ob = Object.keys(G.CATALOG).find((k) => /^ob_/.test(G.CATALOG[k].subtipo || ''));
  bien(!sale('real_sin_intercom', { equipos: [ob] }), 'con unidad móvil (trae intercom): no sale');
  bien(sale('real_intercom_mudo', { equipos: [inter] }) && !sale('real_intercom_mudo', { equipos: [radio] }), 'el intercom mudo solo le pasa a quien lleva intercom');
  bien(sale('real_humedad', { outdoor: true, equipos: [inal] }) && !sale('real_humedad', { outdoor: true }) && !sale('real_humedad', { equipos: [inal] }), 'la humedad: solo con video inalámbrico y al aire libre');
  bien(sale('real_frecuencias', { equipos: [inal, 'mics'] }) && !sale('real_frecuencias', { equipos: [inal] }), 'el choque de frecuencias: solo con inalámbrico y micrófonos');
  bien(sale('real_pc_congelada', { equipos: ['encoder'] }) && !sale('real_pc_congelada', { equipos: ['encoder'], stream: false }), 'la PC congelada: solo si se transmite');
  bien(sale('real_tribuna', { type: 'concierto' }) && !sale('real_tribuna', { type: 'misa' }), 'la tribuna que tiembla: deporte y conciertos, nunca en misa');
  bien(!sale('real_hora', { type: 'funeral' }), 'en un funeral no se adelanta la hora');
  bien(claves.every((k) => !sale(k, { eventos: 1, equipos: [inal, 'mics', 'encoder', inter], outdoor: true })), 'en los 3 primeros eventos no sale ninguno');

  // Intentos en línea: la lista tiene que ser la misma con y sin este archivo
  let online = 0;
  for (let i = 0; i < 40; i++) {
    const e = I.crearEstado(G, { seed: 500 + i * 7919, equipo: { staff: [{ role: 'camarografo', skill: 3, owner: true }, { role: 'director', skill: 3 }, { role: 'sonidista', skill: 3 }],
      equip: ['cam_basic', 'cam_basic', 'cam_basic', 'switch_basic', 'encoder', 'mics'].filter((t) => G.CATALOG[t]).map((type) => ({ type, condition: 90 })) },
    contrato: { type: 'barrial', diff: 3, cams: 3, pay: 900, outdoor: true, stream: true, audio: true }, contexto: { fama: 30, dinero: 900, stock: { cable: 1, battery: 1 } } });
    G.startEvent(e.s, e.contractId, e.staffIds, e.equipIds);
    if (e.s.currentEvent.incidents.some((x) => /^real_/.test(x.key))) online++;
  }
  bien(online === 0, 'en los intentos en línea no entra ninguno (40 intentos)');

  // Siempre hay salida, y cada una da un resultado con texto
  const malas = []; let cadenas = 0;
  claves.forEach((k) => {
    for (let n = 0; n < 60; n++) {
      const pobre = n % 2 === 0;
      const base = { type: k === 'real_tribuna' || k === 'real_cabina_muda' ? 'barrial' : 'concierto', outdoor: true, imprevistos: [k],
        roles: pobre ? ['camarografo'] : undefined,
        equipos: { real_humedad: [inal], real_frecuencias: [inal, 'mics'], real_pc_congelada: ['encoder'], real_intercom_mudo: [inter] }[k] || [] };
      if (k === 'real_sin_comer') delete base.roles;
      const s = empezar(base, 100 + n);
      if (pobre) { s.money = 0; s.stock.cable = 0; }
      const inc = G.currentIncident(s);
      if (!inc || inc.key !== k) { malas.push(k + ' no salió'); break; }
      const ops = inc.choices.filter((c) => c.ok);
      if (!ops.length) { malas.push(k + ' sin opciones'); break; }
      const r = G.resolveIncident(s, ops[n % ops.length].i);
      if (!r.ok || !T[r.k] || /[{}]/.test(r.msg)) malas.push(k + ': ' + r.k + ' ' + r.msg);
      if (r.sigue === 'real_al_aire' && G.currentIncident(s).key === 'real_al_aire') cadenas++;
    }
  });
  bien(!malas.length, 'siempre se puede elegir algo y cada decisión da su resultado (660 jugadas)' + (malas.length ? ': ' + [...new Set(malas)].slice(0, 5).join(' | ') : ''));
  bien(cadenas > 0, `sin intercom, una mala salida trae la cámara que se mueve al aire (${cadenas} veces)`);

  // Lo que llevas abre su opción
  const ve = (k, op, o) => G.currentIncident(empezar(Object.assign({ imprevistos: [k] }, o))).choices.some((c) => c.k === `inc.${k}.${op}`);
  bien(ve('real_intercom_mudo', 'o0', { equipos: [inter, radio] }) && !ve('real_intercom_mudo', 'o0', { equipos: [inter] }), 'las radios sirven de respaldo cuando el intercom se queda mudo');
  bien(ve('real_pc_congelada', 'o0', { equipos: ['encoder', 'encoder'] }) && !ve('real_pc_congelada', 'o0', { equipos: ['encoder'] }), 'el segundo encoder abre su opción');

  // Los que se resuelven jugando (js/retos.js) tienen juego y textos de ganar y perder
  const Retos = require(path.join(RAIZ, 'js/retos.js'));
  const conReto = claves.filter((k) => G.INCIDENTS[k].reto);
  bien(conReto.length === 3 && conReto.every((k) => Retos.JUEGOS[G.INCIDENTS[k].reto().tipo] && T[`inc.${k}.rb`] && T[`inc.${k}.rf`]), 'tres se resuelven jugando: ' + conReto.join(', '));
  const sj = empezar({ imprevistos: ['real_sin_intercom'] });
  G.empezarReto(sj); const rj = G.resolverReto(sj, 2);
  bien(rj.ok && rj.k === 'inc.real_sin_intercom.rb' && rj.q > 0, 'jugarlo perfecto suma calidad');
  bien(!sale('rt_intercom', {}) && sale('rt_intercom', { equipos: [inter] }), 'el reto «El intercom se corta» solo le sale a quien llevó intercom');

  // Las radios no son intercom profesional
  const parte = (eq) => { const { s, c } = evento({ type: 'concierto', diff: 4, equipos: eq }); return G.computeQuality(s, c, s.staff, s.equip).parts.map((p) => String(p[0].k || p[0])).join('|'); };
  bien(/[Ss]in.intercom/.test(parte([radio])) && !/[Ss]in.intercom/.test(parte([inter])), 'en un evento grande las radios no reemplazan al intercom');

  // Aviso antes de salir
  const a = evento({ outdoor: true, equipos: [] });
  const k1 = PR.riesgos(a.s, a.c, a.s.staff, a.s.equip).map((r) => r.k);
  bien(['comunicacion', 'internet', 'energia', 'lluvia'].every((k) => k1.includes(k)), 'avisa comunicación, internet, energía y lluvia: ' + k1.join(', '));
  const b = evento({ outdoor: true, equipos: [radio, 'router4g', 'ups', 'raincover'] });
  bien(PR.riesgos(b.s, b.c, b.s.staff, b.s.equip).length === 0, 'si llevas todo, no avisa nada');
  const sinRadio = b.s.equip.filter((e) => e.type !== radio);
  bien(PR.riesgos(b.s, b.c, b.s.staff, sinRadio).some((r) => r.k === 'comunicacion' && r.tiene), 'si las radios están en la bodega, dice que las marques');
}

async function navegador() {
  const { chromium } = require('playwright');
  const OUT = path.join(__dirname, 'capturas');
  fs.mkdirSync(OUT, { recursive: true });
  const BASE = 'http://envivo.test';
  const { s, c } = evento({ type: 'barrial', outdoor: true, equipos: ['ic_radios_motorala'], imprevistos: ['real_sin_intercom', 'real_hora'] });
  s.day = 9;
  const radioId = s.equip.find((e) => e.type === 'ic_radios_motorala').id;
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(String(e)));
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route(BASE + '/**', async (route) => {
      const u = new URL(route.request().url());
      if (u.pathname.startsWith('/api/')) return route.fulfill({ status: 404, contentType: 'application/json', body: '{"ok":false}' });
      const f = path.join(RAIZ, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
      if (f.startsWith(RAIZ) && fs.existsSync(f) && fs.statSync(f).isFile()) {
        const tipo = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' }[path.extname(f)] || 'application/octet-stream';
        return route.fulfill({ status: 200, contentType: tipo, body: fs.readFileSync(f) });
      }
      return route.fulfill({ status: 404, body: '' });
    });
    await page.addInitScript((partida) => {
      window.__ENVIVO_FECHA = '2026-06-10';
      if (localStorage.getItem('__prueba_init')) return;
      localStorage.setItem('__prueba_init', '1');
      localStorage.setItem('envivo_guia_v1', '"hecha"');
      localStorage.setItem('envivo_aviso_cuenta', '9');
      localStorage.setItem('envivo_lang', 'es');
      localStorage.setItem('envivo_tycoon_save_v1', partida);
    }, G.serialize(s));
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__game && window.__game.state, null, { timeout: 8000 });
    await page.waitForTimeout(500);
    for (let i = 0; i < 6; i++) {
      const b = await page.$('#overlay.on [data-act="close-story"], #overlay.on [data-act="close-dia"], #overlay.on [data-act="close"]');
      if (!b) break;
      await b.click(); await page.waitForTimeout(250);
    }
    await page.click('nav button[data-tab="clientes"]');
    await page.click(`[data-act="prep"][data-id="${c.id}"]`);
    await page.click('#modal .pp-k[data-k="equipos"]');
    for (const e of s.equip) {
      const quiero = e.id !== radioId;
      if ((await page.isChecked(`#eq-${e.id}`)) !== quiero) { await page.click(`label:has(#eq-${e.id}) .grow b`); await page.waitForTimeout(120); }
    }
    await page.click('#modal .pp-k[data-k="personal"]');
    for (const p of s.staff) if (!(await page.isChecked(`#st-${p.id}`))) { await page.click(`label:has(#st-${p.id}) .grow b`); await page.waitForTimeout(80); }
    await page.click('#modal .pp-k[data-k="equipos"]');
    const aviso = await page.innerText('#modal .riesgos-real');
    bien(/no puede hablar con las cámaras/.test(aviso) && /en la bodega/.test(aviso), 'Preparar evento avisa que no llevas comunicación y que las radios están en la bodega');
    const desborde = () => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1 || [...document.querySelectorAll('#modal .choice, #modal .riesgos-real')].some((x) => x.scrollWidth > x.clientWidth + 1));
    bien(!(await desborde()), 'el aviso no se sale de la pantalla');
    await page.evaluate(() => document.querySelector('#modal .riesgos-real').scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: path.join(OUT, 'real_aviso.png') });
    await page.click('#modal [data-act="go-live"]');
    await page.waitForSelector('#modal [data-act="choose"]', { timeout: 15000 });
    const vivo = await page.innerText('#modal');
    bien(/Nadie trajo cómo comunicarse/.test(vivo) && !/\{\w+\}|inc\.real/.test(vivo), 'en vivo sale el problema de comunicación con sus opciones');
    bien(!(await desborde()), 'el problema no se sale de la pantalla');
    await page.screenshot({ path: path.join(OUT, 'real_en_vivo.png') });
    await page.click('#modal [data-act="choose"][data-k="inc.real_sin_intercom.o1"]');
    await page.waitForSelector('#modal .efx', { timeout: 5000 });
    bien(/Calidad/.test(await page.innerText('#modal .efx')), 'se ve lo que costó la decisión');
    await page.screenshot({ path: path.join(OUT, 'real_efecto.png') });
    bien(!errores.length, 'sin errores en la página' + (errores.length ? ': ' + errores.slice(0, 3).join(' | ') : ''));
  } finally { await browser.close(); }
}

(async () => {
  logica();
  if (process.env.SOLO_LOGICA !== '1') await navegador();
  console.log(`\n${aciertos} bien, ${fallas} mal`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error('❌', e); process.exit(1); });
