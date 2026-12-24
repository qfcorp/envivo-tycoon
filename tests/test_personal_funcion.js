/* Prueba de "los empleados deberían estar juntos por la función que tienen" (dimi, 24-dic-2026).
   Con una plantilla mezclada, en computadora y en celular:
     1. Preparar evento y Mi equipo: áreas en orden, cada puesto seguido y nadie falta ni se repite.
     2. El contador de cada área cambia al marcar y con «Elegir lo mejor»; lo marcado se queda al cerrar y volver.
     3. El orden guardado de la partida (S.staff) no cambia.
   Capturas en tests/capturas/funcion_*.png.   Uso: NODE_PATH=/opt/node22/lib/node_modules node tests/test_personal_funcion.js */
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const RAIZ = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'capturas');
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://envivo-funcion.test';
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
      ['cam_zony_hxr_mk2500', 'cam_zony_hxr_mk2500', 'cam_zony_hxr_mk2500', 'cam_zony_pxv_z760', 'dron_dgi_micro_4_pro', 'sw_vmax_pro_pc', 'audio_pro', 'mics', 'encoder', 'router4g', 'ups'].forEach((type) => s.equip.push({ id: id(), type, condition: 95 }));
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

  // Áreas de una lista: [{ k, n, roles, ids }] en el orden en que se ven
  const areas = (page, caja, ficha) => page.evaluate(([c, f]) => {
    const s = window.__game.state, out = [];
    document.querySelectorAll(`${c} .areat, ${c} ${f}`).forEach((n) => {
      if (n.matches('.areat')) { out.push({ k: n.dataset.area, n: n.querySelector('b').textContent, t: n.querySelector('span').textContent, roles: [], marcados: 0 }); return; }
      const i = n.querySelector('input'), nom = (n.querySelector('b, h3') || {}).textContent;
      const p = i ? s.staff.find((x) => x.id === Number(i.dataset.id)) : s.staff.find((x) => nom.startsWith(x.name) && (nom === x.name || !/\d/.test(nom[x.name.length] || '')));
      const a = out[out.length - 1];
      a.roles.push(p ? window.Game.normRole(p.role) : '?'); if (i && i.checked) a.marcados++;
    });
    return out;
  }, [caja, ficha]);
  const seguidos = (roles) => roles.every((r, i) => i === 0 || roles[i - 1] === r || !roles.slice(0, i).includes(r));
  for (const movil of [false, true]) {
    const donde = movil ? 'celular' : 'computadora';
    const { ctx, page } = await abrir(movil);
    const orden = await page.evaluate(() => window.__game.state.staff.map((p) => p.id).join());
    const total = orden.split(',').length;
    const P = '.prep-paso[data-paso="personal"]';
    let a = await areas(page, P, '.pick');
    bien(a.map((x) => x.k).join() === 'direccion,camaras,sonido,video', `${donde}: las áreas salen en orden (${a.map((x) => x.t).join(' · ')})`);
    bien(a.reduce((n, x) => n + x.roles.length, 0) === total, `${donde}: están las ${total} personas, una vez cada una`);
    bien(a.every((x) => x.roles.length && !x.roles.includes('?') && seguidos(x.roles)), `${donde}: cada puesto va seguido (${a.map((x) => x.roles.join(',')).join(' | ')})`);
    const cuadra = (z) => z.every((x) => x.n === `${x.marcados}/${x.roles.length}`);
    bien(cuadra(a), `${donde}: el contador dice los marcados (${a.map((x) => x.n).join(' ')})`);
    const casilla = page.locator(`${P} .pick input`).nth(6);
    const eraId = await casilla.getAttribute('id'), era = await casilla.isChecked();
    await casilla.click();
    const b = await areas(page, P, '.pick');
    bien(cuadra(b) && b.map((x) => x.n).join() !== a.map((x) => x.n).join(), `${donde}: al tocar una persona cambia el contador (${b.map((x) => x.n).join(' ')})`);
    await page.locator(`${P} .areat`).first().scrollIntoViewIfNeeded();
    await page.evaluate((q) => { const m = document.getElementById('modal'), t = document.querySelector(q + ' .areat'); m.scrollTop += t.getBoundingClientRect().top - document.querySelector('.prep-top').getBoundingClientRect().bottom - 4; }, P);
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT, `funcion_evento_${donde}.png`) });
    await page.locator('#modal [data-act="close"]').first().click();
    await preparar(page);
    bien(await page.locator('#' + eraId).isChecked() === !era, `${donde}: lo marcado a mano sigue al cerrar y volver`);
    await page.locator(`${P} [data-act="auto"]`).click();
    a = await areas(page, P, '.pick');
    bien(cuadra(a), `${donde}: «Elegir lo mejor» deja bien el contador (${a.map((x) => x.n).join(' ')})`);
    await page.locator('#modal [data-act="close"]').first().click();
    await page.evaluate(() => window.EnVivoIr('personal', 'equipo'));
    await page.waitForSelector('#tab-personal .areat');
    a = await areas(page, '#tab-personal', '.staffc');
    bien(a.map((x) => x.k).join() === 'direccion,camaras,sonido,video' && a.every((x) => x.n === String(x.roles.length) && seguidos(x.roles)) && a.reduce((n, x) => n + x.roles.length, 0) === total, `${donde}: Mi equipo también va por función (${a.map((x) => x.n).join(' ')})`);
    await page.screenshot({ path: path.join(OUT, `funcion_equipo_${donde}.png`) });
    await page.locator('#tab-personal [data-act="filtro"][data-k="camarografo"]').click();
    bien(await page.locator('#tab-personal .areat').count() === 0 && await page.locator('#tab-personal .staffc').count() === 4, `${donde}: el filtro por puesto sigue funcionando`);
    bien(await page.evaluate(() => window.__game.state.staff.map((p) => p.id).join()) === orden, `${donde}: el orden guardado de la partida no cambia`);
    bien(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${donde}: nada se sale de la pantalla`);
    await ctx.close();
  }
  bien(!errores.length, 'sin errores de JavaScript ' + errores.join(' | '));
  await browser.close();
  console.log(`\n${buenas} bien, ${fallas} mal`);
  process.exit(fallas ? 1 : 0);
})();
