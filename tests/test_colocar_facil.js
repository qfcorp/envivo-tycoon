/* Prueba de "colocar cámaras debe ser más amigable" y "se borran los operadores que elegí" (dimi, 24-dic-2026).
   Partido barrial con dron y su piloto (el caso de la captura), en computadora y en celular:
     1. Con un dron en el plan, las otras cámaras se pueden elegir, poner y mover (antes todo decía "no va").
     2. Al elegir una cámara de la lista, el plano sube entero a la vista; el panel ofrece las tomas, la mejor primero.
     3. Flechas: la cámara sube y, al topar con la cancha, pasa al siguiente sitio libre.
     4. Donde no puede ir, la lista dice por qué.
     5. Arrastrar: con mouse desde la lista (el plano sube solo) y con el dedo desde el plano.
     6. Personas, equipos y plan elegidos a mano se quedan al cambiar de paso, cerrar y volver, salir a la Bodega o a
        contratar y recargar; "Elegir lo mejor" en Equipos no toca al personal. Al salir al aire se usan esas personas.
   Capturas en tests/capturas/facil_*.png.   Uso: NODE_PATH=/opt/node22/lib/node_modules node tests/test_colocar_facil.js */
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const RAIZ = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'capturas');
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://envivo-facil.test';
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
    return Object.assign(pl, { camaras: window.Game.cameraPlan(s, s.contracts[0], pl.equipIds, pl.staffIds, pl.colocacion).camaras });
  });
  const visible = (page) => page.evaluate(() => {
    const s = document.querySelector('#prepCalcC svg.pe-dia').getBoundingClientRect(), t = document.querySelector('.prep-top').getBoundingClientRect(), p = document.querySelector('#prepPie').getBoundingClientRect();
    return s.top >= t.bottom - 1 && s.bottom <= p.top + 1;
  });
  const sinToma = (pl) => pl.camaras.find((c) => !c.en);
  const marcados = (page, a) => page.evaluate((a) => [...document.querySelectorAll(`#modal [data-act="${a}"]`)].filter((x) => x.checked).map((x) => +x.dataset.id).sort((x, y) => x - y).join(), a);

  try {
    await Promise.all([false, true].map(async (movil) => {
      const cual = movil ? 'celular' : 'computadora';
      const { ctx, page } = await abrir(movil);
      // Todas las cámaras a la preparación
      await paso(page, 'equipos');
      await page.evaluate(() => { document.querySelectorAll('#modal input[data-act="tog-equip"]').forEach((x) => { if (!x.checked) x.click(); }); });
      await paso(page, 'camaras');
      let pl = await plan(page);
      bien(pl.positions.some((p) => p.key === 'dron' && p.equipId), `[${cual}] El dron está en el plan (el caso del error)`);
      const libre = sinToma(pl);
      bien(!!libre, `[${cual}] Hay una cámara sin posición`);
      await page.locator(`#prepCalcC .pe-cc[data-id="${libre.equipId}"]`).click();
      await page.waitForTimeout(120);
      const botones = await page.locator('#prepCalcC .pe-qb').count();
      bien(botones >= 2, `[${cual}] El panel ofrece ${botones} tomas para la cámara (antes: "no va" en todas)`);
      bien(await visible(page), `[${cual}] Al elegirla en la lista, el plano sube entero a la vista`);
      const motivo = await page.locator('#prepCalcC button.pe-clr[data-k="dron"]').innerText();
      bien(/Aquí solo va un dron/.test(motivo), `[${cual}] Donde no va, dice por qué: "${motivo.replace(/\s+/g, ' ')}"`);
      await page.screenshot({ path: path.join(OUT, `facil_${cual}_1_panel.png`) });
      // Ponerla con un toque
      const k = await page.locator('#prepCalcC .pe-qb').first().getAttribute('data-k');
      await page.locator('#prepCalcC .pe-qb').first().click();
      await page.waitForTimeout(120);
      pl = await plan(page);
      bien(pl.positions.find((p) => p.key === k).equipId === libre.equipId, `[${cual}] Un toque en el panel la pone en «${k}»`);
      // Flechas: subirla
      await page.locator(`#prepCalcC .pe-cc[data-id="${pl.positions[0].equipId}"]`).click();
      const y0 = pl.positions[0].y;
      await page.locator('#prepCalcC [data-pe-act="mover"][data-k="arriba"]').click();
      const y1 = (await plan(page)).positions[0].y;
      bien(y1 < y0, `[${cual}] La flecha ▲ sube la cámara (${y0} → ${y1})`);
      let y = y1;
      for (let n = 0; n < 8 && y > 20; n++) { await page.locator('#prepCalcC [data-pe-act="mover"][data-k="arriba"]').click(); y = (await plan(page)).positions[0].y; }
      bien(y <= 20, `[${cual}] Subiéndola más, pasa la cancha y llega al otro lado (${y})`);
      await page.screenshot({ path: path.join(OUT, `facil_${cual}_2_flechas.png`) });
      await page.locator('#prepCalcC .pe-qk').click();
      // Arrastrar
      const centro = (b) => [b.x + b.width / 2, b.y + b.height / 2];
      const pant = (x, y) => page.evaluate(([x, y]) => { const s = document.querySelector('#prepCalcC svg.pe-dia'), pt = s.createSVGPoint(); pt.x = x * 3.6; pt.y = y * 2.64; const q = pt.matrixTransform(s.getScreenCTM()); return [q.x, q.y]; }, [x, y]);
      if (movil) {
        await page.evaluate(() => { document.querySelector('#modal').scrollTop = 0; });
        const id = (await plan(page)).positions[0].equipId;
        const [ax, ay] = centro(await page.locator(`#prepCalcC g[data-pe-act="sel"][data-id="${id}"] .pe-hit`).boundingBox());
        const [bx, by] = await pant(25, 90);
        const cdp = await ctx.newCDPSession(page);
        const t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
        await t('touchStart', ax, ay);
        for (let n = 1; n <= 10; n++) await t('touchMove', ax + (bx - ax) * n / 10, ay + (by - ay) * n / 10);
        await t('touchEnd');
        await page.waitForTimeout(150);
        const o = (await plan(page)).positions.find((p) => p.equipId === id);
        bien(Math.abs(o.x - 25) <= 1 && Math.abs(o.y - 90) <= 1, `[${cual}] Se arrastra con el dedo hasta (${o.x}, ${o.y})`);
      } else {
        const c = (await plan(page)).camaras.filter((x) => x.cuerpo === 'mano').pop();
        const el = page.locator(`#prepCalcC .pe-cc[data-id="${c.equipId}"]`);
        await el.evaluate((x) => x.scrollIntoView({ block: 'center' }));   // al centro: la barra fija de abajo no la tapa
        const [ax, ay] = centro(await el.boundingBox());
        await page.mouse.move(ax, ay); await page.mouse.down(); await page.mouse.move(ax + 20, ay - 20, { steps: 3 });
        bien(await visible(page), `[${cual}] Al arrastrar desde la lista, el plano sube solo`);
        const [bx, by] = await pant(25, 90);
        await page.mouse.move(bx, by, { steps: 6 }); await page.mouse.up();
        await page.waitForTimeout(150);
        const o = (await plan(page)).positions.find((p) => p.equipId === c.equipId);
        bien(o && Math.abs(o.x - 25) <= 1 && Math.abs(o.y - 90) <= 1, `[${cual}] La cámara queda donde se suelta (${o && o.x}, ${o && o.y})`);
      }

      /* Lo elegido a mano no se borra */
      const col = JSON.stringify((await plan(page)).colocacion);
      await paso(page, 'personal');
      const quien = await page.evaluate(() => { const f = (n) => window.__game.state.staff.find((p) => p.name === n).id; return { rosa: f('Rosa Vera'), ana: f('Ana Lema') }; });
      for (const [id, si] of [[quien.rosa, true], [quien.ana, false]]) await page.locator(`#st-${id}`).evaluate((x, si) => { if (x.checked !== si) x.click(); }, si);
      const mio = await marcados(page, 'tog-staff'), eq = await marcados(page, 'tog-equip');
      const tiene = (t) => t.split(',').includes(String(quien.rosa)) && !t.split(',').includes(String(quien.ana));
      bien(tiene(mio), `[${cual}] Marco a Rosa y quito a Ana`);
      await paso(page, 'equipos'); await paso(page, 'camaras');
      bien((await marcados(page, 'tog-staff')) === mio, `[${cual}] Al pasar a Cámaras siguen los que elegí`);
      const ops = await page.evaluate(() => window.__game.prepPlan().staffIds.slice().sort((a, b) => a - b).join());
      bien(ops === mio, `[${cual}] El plan de cámaras usa a esas personas`);
      const igual = async (como) => bien((await marcados(page, 'tog-staff')) === mio && (await marcados(page, 'tog-equip')) === eq, `[${cual}] ${como}: siguen las personas y los equipos que elegí`);
      await page.locator('.prep-top [data-act="close"]').click(); await preparar(page); await igual('Cerrar y volver a entrar');
      const mismas = (a, b) => { const f = (t) => JSON.parse(t).map((z) => [z.p, z.e, z.x, z.y].join()).sort().join('|'); return f(a) === f(b); };
      bien(mismas(col, JSON.stringify((await plan(page)).colocacion)), `[${cual}] También sigue el plan de cámaras`);
      await page.reload(); await page.waitForFunction(() => window.__game && window.__game.state); await page.waitForTimeout(300); await cerrarAvisos(page);
      await preparar(page); await igual('Recargar el juego');
      // Contratar a alguien nuevo mientras tanto: no borra lo elegido
      await page.locator('.prep-top [data-act="close"]').click();
      await page.evaluate(() => { const s = window.__game.state; s.idc++; s.staff.push({ id: s.idc, name: 'Nueva Persona', role: 'camarografo', skill: 1, tier: 'junior', wage: 30, morale: 90, events: 0 }); });
      await preparar(page);
      bien(tiene(await marcados(page, 'tog-staff')), `[${cual}] Contratar a alguien no borra lo elegido`);
      const antes = await marcados(page, 'tog-staff');
      await paso(page, 'equipos');
      await page.locator('.prep-paso[data-paso="equipos"] [data-act="auto"]').click();
      bien((await marcados(page, 'tog-staff')) === antes, `[${cual}] «Elegir lo mejor» en Equipos no cambia las personas`);
      await page.click('[data-act="go-live"]');
      await page.waitForFunction(() => window.__game.state.currentEvent);
      const aire = await page.evaluate(() => ({ s: window.__game.state.currentEvent.staffIds.slice().sort((a, b) => a - b).join(), m: localStorage.getItem('envivo_prep') }));
      bien(aire.s === antes && aire.m === '{}', `[${cual}] Al aire salen las personas que elegí`);
      await ctx.close();
    }));
  } catch (e) { fallas++; console.error('❌ Error:', e.message); }
  bien(!errores.length, `Sin errores de JavaScript ${errores.slice(0, 3).join(' | ')}`);
  await browser.close();
  console.log(`\n${buenas} bien, ${fallas} mal`);
  process.exit(fallas ? 1 : 0);
})();
