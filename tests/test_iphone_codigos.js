/* App de iPhone SIN canjear códigos (revisión de Apple 2.1 del 30-nov-2026) en el juego real, celular de 360x780, Playwright.
   El servidor se imita aquí (como tests/test_iphone.js). Casos:
     ios_ua      – User-Agent con «TukanIOS»: el buzón abre y muestra sus mensajes y regalos, pero sin «Canjear», sin la palabra
                   «código» y sin campo para escribir un código (#bz-codigo); un mensaje viejo de tipo «codigo» sale como regalo;
                   aunque se pida la vista «canjear» se queda en la lista; la Tienda → Cuenta no tiene «Canjear código»;
                   el registro no tiene «Código de creador»; «Mis invitados» no muestra códigos ni el botón de canjear;
                   nunca se pide /api/buzon/canjear ni /api/aliados/codigo; /canjear.html no muestra nada de códigos y vuelve al juego.
     ios_origen  – sin User-Agent, con ?origen=ios: lo mismo en el buzón, y /api/buzon lleva X-EnVivo-Canal: ios.
     web         – sin TukanIOS todo sigue igual: «Canjear código» en el buzón y en la Tienda → Cuenta, el campo de creador en el
                   registro y /canjear.html con su formulario.
   Uso:  NODE_PATH=/opt/npm-tools/node_modules node tests/test_iphone_codigos.js   (capturas en tests/capturas/iphone_codigos_*.png) */
'use strict';
const FECHA_FIJA = () => { window.__ENVIVO_FECHA = '2026-06-10'; };
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const RAIZ = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'capturas');
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://envivo.test';
const pagina = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
const canjearHtml = fs.readFileSync(path.join(RAIZ, 'server/public/canjear.html'), 'utf8');
const UA_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 TukanIOS/1.0.0';
// Nada de canjear códigos en el iPhone, en ningún idioma de los que se prueban
const PROHIBIDO = /canje|c[óo]digo|redeem|gift code|promo code|\bcode\b/i;

let fallas = 0, aciertos = 0;
function bien(c, msg) { if (c) { aciertos++; console.log('✅', msg); } else { fallas++; console.error('❌', msg); } }

const BUZON = {
  ok: true,
  mensajes: [
    { id: 11, tipo: 'compensacion', titulo: 'Disculpa por la caída del servidor', cuerpo: 'Te dejamos un regalo.', remitente: 'Equipo EN VIVO', creado: '2026-06-09T15:00:00Z', estado: 'sin_leer', reclamable: true, vence_seg: 86400 * 5, adjuntos: [{ tipo: 'creditos', cantidad: 50 }] },
    { id: 12, tipo: 'aviso', titulo: 'Mantenimiento el domingo', cuerpo: 'El juego se detiene 10 minutos.', remitente: 'Equipo EN VIVO', creado: '2026-06-08T15:00:00Z', estado: 'leido', reclamable: false, adjuntos: [] },
    // Mensaje viejo de un código canjeado en la web: en el iPhone se ve como «Regalo»
    { id: 13, tipo: 'codigo', titulo: 'Regalo de la feria', cuerpo: '', remitente: 'Equipo EN VIVO', creado: '2026-06-07T15:00:00Z', estado: 'reclamado', reclamable: false, adjuntos: [{ tipo: 'dinero', cantidad: 500 }] },
  ],
};
const INVITAR = {
  ok: true, activa: true, codigo: 'p7', enlace: BASE + '/?ref=p7', amigos: [], activos: 0, total: 0, tope: 30,
  metas: [{ n: 1, premios: [{ tipo: 'creditos', cantidad: 20 }], distintivo: null, logrado: false }],
  etapas: [{ clave: 'capitulo2', premios: [{ tipo: 'creditos', cantidad: 10 }] }], bienvenida: [{ tipo: 'dinero', cantidad: 300 }],
  mi_invitacion: null, puede_vincular: false, distintivos: [], asociacion: null, creador: null,
  aliado: { codigo: 'PRODUCTOR-QF', jugadores: 3, creditos_mes: 100 },
};

async function abrir(browser, caso) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'es-EC' }, caso.ua ? { userAgent: caso.ua } : {}));
  await ctx.addInitScript(FECHA_FIJA);
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', (e) => errores.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errores.push('console: ' + m.text()); });
  const srv = { pedidas: {}, canalBuzon: [] };
  const logueado = caso.logueado !== false;
  const estado = () => {
    const e = { ok: true, tienda: { productos: [], premium: [] }, logueado, entregas: [], inventario: [], plux: { disponible: false } };
    if (logueado) Object.assign(e, { jugador: { id: 7, nombre: 'QF Producciones', email: 'qf@envivo.test' }, creditos: 1340, vip_activo: false, vip_nivel: 1, regalos_pendientes: 0, servidor: { id: 1, nombre: 'Servidor 1' } });
    return e;
  };
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await ctx.route(BASE + '/**', async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    const json = (st, d) => route.fulfill({ status: st, contentType: 'application/json', body: JSON.stringify(d) });
    if (u.pathname === '/' || u.pathname === '/index.html') {
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: pagina });
    }
    if (u.pathname === '/canjear.html') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: canjearHtml });
    if (u.pathname.startsWith('/pago-assets/')) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (u.pathname.startsWith('/api/')) {
      srv.pedidas[u.pathname] = (srv.pedidas[u.pathname] || 0) + 1;
      if (u.pathname === '/api/buzon') srv.canalBuzon.push((req.headers()['x-envivo-canal'] || '').toLowerCase());
      if (u.pathname === '/api/estado') return json(200, estado());
      if (u.pathname === '/api/partida') return json(200, { ok: true, datos: null });
      if (u.pathname === '/api/chat') return json(200, { ok: true, mensajes: [] });
      if (u.pathname === '/api/buzon') return json(200, BUZON);
      if (u.pathname === '/api/invitar') return json(200, INVITAR);
      if (u.pathname === '/api/buzon/canjear' || u.pathname === '/api/aliados/codigo') return json(200, { ok: true });
      return json(404, { ok: false, error: 'No existe', codigo: 'no_existe' });
    }
    const rel = decodeURIComponent(u.pathname).replace(/^\//, '');
    if ((caso.sinModulos || []).includes(rel)) return route.fulfill({ status: 404, body: '' });
    const f = path.join(RAIZ, rel);
    if (f.startsWith(RAIZ) && fs.existsSync(f) && fs.statSync(f).isFile()) {
      const tipo = { '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.json': 'application/json' }[path.extname(f)] || 'application/octet-stream';
      return route.fulfill({ status: 200, contentType: tipo, body: fs.readFileSync(f) });
    }
    return route.fulfill({ status: 404, body: '' });
  });
  return { ctx, page, errores, srv };
}

async function entrarAlJuego(o, query) {
  const { page } = o;
  await page.goto(BASE + '/' + (query || ''), { waitUntil: 'domcontentloaded' });
  try { await page.waitForSelector('#overlay.on [data-act="close"], #overlay.on [data-act="close-dia"]', { timeout: 4000 }); } catch (e) { /* sin bienvenida */ }
  for (let k = 0; k < 5; k++) {
    const b = page.locator('#overlay.on [data-act="close-dia"], #overlay.on [data-act="close-story"], #overlay.on [data-act="close"]');
    if (!(await b.count())) break;
    await b.first().click().catch(() => {});
    await page.waitForTimeout(120);
  }
  await page.waitForFunction(() => window.Api && window.Api.disponible !== null, null, { timeout: 15000 });
  await page.waitForTimeout(600);
}
const cerrarModal = (page) => page.evaluate(() => { const b = document.querySelector('#overlay.on [data-act="close"]'); if (b) b.click(); });
// Un clic en un botón con data-ext/data-acc (como los que pinta cada módulo), puesto a mano en la página
const clicExt = (page, ext, acc) => page.evaluate(([e, a]) => {
  const b = document.createElement('button'); b.dataset.ext = e; b.dataset.acc = a; b.style.display = 'none';
  (document.getElementById('app') || document.body).appendChild(b); b.click(); b.remove();
}, [ext, acc]);

async function buzon(o) {
  const { page } = o;
  await page.waitForSelector('#buzonBtn:not([hidden])', { timeout: 8000 }).catch(() => null);
  await page.click('#buzonBtn').catch(() => clicExt(page, 'buzon', 'abrir'));
  await page.waitForSelector('#overlay.on [data-buzon="lista"] .bz-item', { timeout: 8000 }).catch(() => null);
  await page.waitForTimeout(300);
  return page.$eval('#overlay.on', (el) => ({ t: el.innerText, h: el.innerHTML, form: el.querySelectorAll('#bz-codigo, [data-acc="canjear-enviar"], [data-acc="canjear"]').length,
    items: el.querySelectorAll('.bz-item').length, reclamar: el.querySelectorAll('[data-acc="reclamar"], [data-acc="todo"]').length })).catch(() => ({ t: '', h: '', form: -1, items: 0, reclamar: 0 }));
}
async function tiendaCuenta(page) {
  await page.click('nav button[data-tab="tienda"]');
  await page.waitForTimeout(700);
  const ks = await page.$$eval('#tab-tienda .subnav [data-act="sub"]', (l) => l.map((b) => b.dataset.k));
  let botones = 0; let txt = '';
  for (const k of ks.length ? ks : [null]) {
    if (k) { await page.click(`#tab-tienda .subnav [data-act="sub"][data-k="${k}"]`); await page.waitForTimeout(300); }
    const r = await page.$eval('#tab-tienda', (el) => ({ n: el.querySelectorAll('[data-ext="buzon"][data-acc="canjear"]').length, t: el.innerText }));
    botones += r.n; txt += '\n' + r.t;
  }
  return { botones, txt };
}

(async () => {
  const browser = await chromium.launch();
  try {
    /* ---------- 1) iPhone por User-Agent ---------- */
    {
      const o = await abrir(browser, { ua: UA_IOS });
      await entrarAlJuego(o);
      bien(await o.page.evaluate(() => window.TukanIOS.activo() && window.Buzon.sinCodigos()), 'iPhone (User-Agent): TukanIOS.activo() y Buzon.sinCodigos()');
      const b = await buzon(o);
      bien(b.items === 3, `iPhone: el buzón sigue con sus mensajes (${b.items})`);
      bien(b.form === 0, 'iPhone: el buzón no tiene campo ni botón para canjear códigos');
      bien(b.t && !PROHIBIDO.test(b.t), 'iPhone: el buzón no dice «Canjear» ni «código»' + (PROHIBIDO.test(b.t) ? ' → ' + (b.t.match(new RegExp('[^\\n]{0,30}(' + PROHIBIDO.source + ')[^\\n]{0,30}', 'i')) || [''])[0] : ''));
      bien(!/canjear\.html/.test(b.h), 'iPhone: sin «También puedes canjear en …/canjear.html»');
      await o.page.screenshot({ path: path.join(OUT, 'iphone_codigos_buzon.png') });
      // La compensación del equipo se sigue reclamando
      await o.page.click('#overlay.on .bz-item[data-id="11"]').catch(() => {});
      await o.page.waitForSelector('#overlay.on [data-buzon="mensaje"]', { timeout: 4000 }).catch(() => null);
      bien(await o.page.$$eval('#overlay.on [data-acc="reclamar"]', (l) => l.length).catch(() => 0) === 1, 'iPhone: los regalos del equipo (compensación) se siguen reclamando');
      await clicExt(o.page, 'buzon', 'volver');
      await o.page.waitForTimeout(200);
      // El mensaje viejo de tipo «codigo» se abre como regalo
      await o.page.click('#overlay.on .bz-item[data-id="13"]').catch(() => {});
      await o.page.waitForSelector('#overlay.on [data-buzon="mensaje"]', { timeout: 4000 }).catch(() => null);
      const m = await o.page.$eval('#overlay.on', (el) => el.innerText).catch(() => '');
      bien(m && !PROHIBIDO.test(m) && /Regalo/.test(m), 'iPhone: un mensaje viejo de tipo «codigo» se ve como «Regalo»');
      await cerrarModal(o.page);
      // Aunque algo pida la vista «canjear» (por ejemplo un botón viejo), se queda en la lista del buzón
      await clicExt(o.page, 'buzon', 'canjear');
      await o.page.waitForTimeout(500);
      const v = await o.page.$eval('#overlay.on', (el) => ({ canje: el.querySelectorAll('[data-buzon="canjear"], #bz-codigo').length, lista: el.querySelectorAll('[data-buzon="lista"]').length, t: el.innerText })).catch(() => ({ canje: -1, lista: 0, t: '' }));
      bien(v.canje === 0 && v.lista === 1 && !PROHIBIDO.test(v.t), 'iPhone: la vista «canjear» no existe (se abre la lista del buzón)');
      await cerrarModal(o.page);
      await clicExt(o.page, 'buzon', 'canjear-enviar');
      await o.page.waitForTimeout(300);
      // Tienda → Cuenta
      const tc = await tiendaCuenta(o.page);
      bien(tc.botones === 0 && !/Canjear c[óo]digo|c[óo]digo de regalo/i.test(tc.txt), 'iPhone: la Tienda → Cuenta no tiene «Canjear código» ni «código de regalo»');
      bien(await o.page.evaluate(() => window.Buzon.botonCanjear() === ''), 'iPhone: Buzon.botonCanjear() no pinta nada');
      // Registro y «Mis invitados»
      bien(await o.page.evaluate(() => !(window.Cuenta && window.Cuenta.camposRegistro ? window.Cuenta.camposRegistro() : '').includes('inv-creador')), 'iPhone: el registro no tiene el campo «Código de creador»');
      await o.page.evaluate(() => window.Invitar && window.Invitar.cargar && window.Invitar.cargar().catch(() => null));
      await clicExt(o.page, 'invitar', 'lista');
      await o.page.waitForSelector('#overlay.on .inv-modal', { timeout: 5000 }).catch(() => null);
      await o.page.waitForTimeout(500);
      const inv = await o.page.$eval('#overlay.on', (el) => ({ t: el.innerText, b: el.querySelectorAll('[data-acc="canjear"], [data-inv="codigo-aliado"]').length })).catch(() => ({ t: '', b: -1 }));
      bien(inv.t && inv.b === 0 && !PROHIBIDO.test(inv.t) && /WhatsApp/.test(inv.t), 'iPhone: «Mis invitados» sin códigos de creador ni «Canjear código» (invitar por enlace sí sigue)');
      await cerrarModal(o.page);
      bien(!o.srv.pedidas['/api/buzon/canjear'] && !o.srv.pedidas['/api/aliados/codigo'], 'iPhone: nunca se pidió /api/buzon/canjear ni /api/aliados/codigo');
      bien(!o.errores.length, 'iPhone: sin errores de JS' + (o.errores.length ? ' → ' + o.errores.slice(0, 3).join(' | ') : ''));
      // /canjear.html dentro de la app: no se ve nada de códigos y vuelve al juego
      await o.page.goto(BASE + '/canjear.html?codigo=DIMI2026', { waitUntil: 'domcontentloaded' });
      await o.page.waitForURL((u) => new URL(u).pathname === '/', { timeout: 8000 }).catch(() => null);
      bien(new URL(o.page.url()).pathname === '/', 'iPhone: /canjear.html vuelve al juego');
      await o.ctx.close();
    }
    {
      // /canjear.html en el iPhone ANTES de volver al juego (aquí sin js/canjear.js, que es el que vuelve): con solo js/ios.js
      // y el CSS de la página se ve «Abrir el juego» y nada de códigos
      const o = await abrir(browser, { ua: UA_IOS, sinModulos: ['js/canjear.js'] });
      await o.page.goto(BASE + '/canjear.html?codigo=DIMI2026', { waitUntil: 'domcontentloaded' });
      await o.page.waitForTimeout(400);
      const t = await o.page.evaluate(() => document.body.innerText).catch(() => '');
      bien(t && !PROHIBIDO.test(t) && /Abrir el juego/.test(t), 'iPhone: /canjear.html no muestra nada de códigos (solo «Abrir el juego»)' + (PROHIBIDO.test(t) ? ' → ' + JSON.stringify(t.slice(0, 160)) : ''));
      bien(!o.srv.pedidas['/api/buzon/canjear'] && !o.srv.pedidas['/api/entrar'], 'iPhone: /canjear.html no pide entrar ni canjear');
      await o.ctx.close();
    }

    /* ---------- 2) iPhone por ?origen=ios ---------- */
    {
      const o = await abrir(browser, {});
      await entrarAlJuego(o, '?origen=ios');
      const b = await buzon(o);
      bien(b.items === 3 && b.form === 0 && !PROHIBIDO.test(b.t), '?origen=ios: buzón con mensajes, sin canjear ni «código»');
      bien(o.srv.canalBuzon.length > 0 && o.srv.canalBuzon.every((c) => c === 'ios'), `?origen=ios: /api/buzon lleva X-EnVivo-Canal: ios (${o.srv.canalBuzon.length})`);
      bien(!o.errores.length, '?origen=ios: sin errores de JS' + (o.errores.length ? ' → ' + o.errores.slice(0, 3).join(' | ') : ''));
      await o.ctx.close();
    }

    /* ---------- 3) Web (sin TukanIOS): todo igual ---------- */
    {
      const o = await abrir(browser, {});
      await entrarAlJuego(o);
      bien(await o.page.evaluate(() => !window.TukanIOS.activo() && !window.Buzon.sinCodigos()), 'Web: sin modo iPhone');
      const b = await buzon(o);
      bien(b.form > 0 && /Canjear c[óo]digo/.test(b.t), 'Web: el buzón sigue con «Canjear código»');
      await cerrarModal(o.page);
      await clicExt(o.page, 'buzon', 'canjear');
      await o.page.waitForSelector('#overlay.on [data-buzon="canjear"]', { timeout: 4000 }).catch(() => null);
      const v = await o.page.$eval('#overlay.on', (el) => el.innerHTML).catch(() => '');
      bien(/bz-codigo/.test(v) && /canjear\.html/.test(v), 'Web: la vista «Canjear código» y «También puedes canjear en …/canjear.html» siguen');
      await o.page.fill('#bz-codigo', 'FERIA2026');
      await o.page.click('#bz-canjear-btn');
      await o.page.waitForTimeout(500);
      bien(o.srv.pedidas['/api/buzon/canjear'] === 1, 'Web: «Canjear» sigue pidiendo /api/buzon/canjear');
      await cerrarModal(o.page);
      const tc = await tiendaCuenta(o.page);
      bien(tc.botones > 0, 'Web: la Tienda → Cuenta sigue con «Canjear código»');
      bien(await o.page.evaluate(() => (window.Cuenta && window.Cuenta.camposRegistro ? window.Cuenta.camposRegistro() : '').includes('inv-creador')), 'Web: el registro sigue con «Código de creador»');
      bien(!o.errores.length, 'Web: sin errores de JS' + (o.errores.length ? ' → ' + o.errores.slice(0, 3).join(' | ') : ''));
      await o.page.goto(BASE + '/canjear.html', { waitUntil: 'domcontentloaded' });
      await o.page.waitForTimeout(800);
      const w = await o.page.evaluate(() => ({ t: document.body.innerText, url: location.pathname, form: !!document.getElementById('cj-codigo') }));
      bien(w.url === '/canjear.html' && /Canjear un c[óo]digo de regalo/.test(w.t) && w.form, 'Web: /canjear.html sigue con su formulario');
      await o.ctx.close();
    }
  } catch (e) {
    fallas++;
    console.error('❌ Error en la prueba:', e);
  } finally {
    await browser.close();
  }
  console.log(`\nApp de iPhone sin códigos: ${aciertos} bien, ${fallas} fallas`);
  process.exit(fallas ? 1 : 0);
})();
