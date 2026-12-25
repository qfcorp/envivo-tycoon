/* Prueba del tema navideño (js/tema.js + CSS bajo html[data-tema="navidad"]).
   Fechas: 2026-12-01 y 2026-12-25 lo activan; 2026-11-20 no; del 26 dic al 6 ene va Fin de Año (tests/test_tema_fin_anio.js); ?tema=normal lo apaga; el interruptor de ⋯ Más lo apaga y prende sin recargar.
   Capturas (390x844) en /home/claude/shots/tema/ (o TEMA_SHOTS=carpeta).
   Uso: NODE_PATH=/opt/node22/lib/node_modules node tests/test_tema_navidad.js */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

(async () => {
  const RAIZ = path.resolve(__dirname, '..');
  const BASE = 'http://envivo-prueba.test';
  const OUT = process.env.TEMA_SHOTS || '/home/claude/shots/tema';
  fs.mkdirSync(OUT, { recursive: true });
  const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json' };
  const errores = [];
  const ok = (c, m) => { if (!c) { errores.push(m); console.error('❌ ' + m); } else console.log('✓ ' + m); };
  const browser = await chromium.launch();

  async function abrir(query) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'es-EC' }) // en español: las pruebas leen textos en español;
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await ctx.route(BASE + '/**', (route) => {
      const u = new URL(route.request().url());
      const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html';
      const f = path.join(RAIZ, rel);
      if (rel.startsWith('api/') || !f.startsWith(RAIZ + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return route.abort('failed');
      return route.fulfill({ status: 200, contentType: TIPOS[path.extname(f).toLowerCase()] || 'application/octet-stream', body: fs.readFileSync(f) });
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errores.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g/.test(m.text()) && !/ERR_/.test(m.text())) errores.push('console: ' + m.text()); });
    await page.goto(BASE + '/index.html?' + query, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#overlay.on');
    return { ctx, page };
  }
  const tema = (page) => page.evaluate(() => document.documentElement.getAttribute('data-tema'));

  // 1) Fechas
  for (const [q, esperado] of [['fecha=2026-12-10', 'navidad'], ['fecha=2026-11-20', null], ['fecha=2026-12-01', 'navidad'], ['fecha=2026-12-25', 'navidad'], ['fecha=2026-12-26', 'finanio'], ['fecha=2027-01-06', 'finanio'], ['fecha=2027-01-07', null], ['fecha=2026-12-10&tema=normal', null], ['fecha=2026-11-20&tema=navidad', 'navidad'],
    ['fecha=2027-02-07', 'sanvalentin'], ['fecha=2027-02-14', 'sanvalentin'], ['fecha=2027-02-15', null], ['fecha=2027-02-06', null], ['fecha=2026-11-20&tema=sanvalentin', 'sanvalentin']]) {
    const { ctx, page } = await abrir(q);
    ok((await tema(page)) === esperado, `?${q} → data-tema=${esperado}`);
    if (esperado) {
      ok(await page.evaluate(() => document.querySelector('meta[name="theme-color"]').content !== '#0d0f14'), 'theme-color cambia con el tema');
      const re = esperado === 'sanvalentin' ? 'Feliz San Valentín' : esperado === 'finanio' ? 'Feliz (Fin de Año|Año 2027)' : 'Felices fiestas';
      ok(await page.evaluate((r) => new RegExp(r).test(document.getElementById('modal').textContent), re), `la primera ventana trae el saludo (${re})`);
    } else ok(await page.evaluate(() => getComputedStyle(document.body, '::after').content === 'none' || getComputedStyle(document.body, '::after').content === 'normal'), 'sin tema no hay nieve');
    await ctx.close();
  }

  // 2) Interruptor en ⋯ Más y capturas
  for (const modo of ['con', 'sin']) {
    const { ctx, page } = await abrir(modo === 'con' ? 'fecha=2026-12-10' : 'fecha=2026-11-20');
    await page.screenshot({ path: path.join(OUT, `intro_${modo}.png`) });
    await page.click('#overlay [data-act="close"]');
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, `hq_${modo}.png`) });
    await page.click('nav button[data-tab="tienda"]'); await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, `tienda_${modo}.png`) });
    await page.click('nav button[data-tab="inicio"]'); await page.waitForTimeout(200);
    if (modo === 'con') { await page.click('.hub-mas'); await page.waitForTimeout(300); }
    const hayBoton = await page.locator('[data-act="tema"]').count();
    if (modo === 'sin') ok(hayBoton === 0, 'fuera de temporada no se ofrece el interruptor');
    else {
      ok(hayBoton > 0, 'en temporada hay interruptor de decoración');
      await page.locator('[data-act="tema"]').first().scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(OUT, 'mas_con.png') });
      ok(/Autom/.test(await page.locator('[data-act="tema"]').first().textContent()), 'el botón dice Automática');
      await page.locator('[data-act="tema"]').first().click(); await page.waitForTimeout(200);
      ok(/Apagada/.test(await page.locator('[data-act="tema"]').first().textContent()), 'el botón pasa a Apagada');
      ok((await tema(page)) === null, 'el interruptor apaga la decoración sin recargar');
      ok(await page.evaluate(() => localStorage.getItem('envivo_tema') === 'normal'), 'guarda envivo_tema=normal');
      await page.locator('[data-act="tema"]').first().click(); await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(OUT, 'mas_apagada.png') });
      ok((await tema(page)) === 'navidad', 'el interruptor vuelve a prender la decoración');
    }
    await page.evaluate(() => document.getElementById('overlay').classList.remove('on'));
    // una ventana normal (ayuda del día)
    await page.evaluate(() => { const m = document.getElementById('modal'); m.innerHTML = '<h2>Ventana de prueba</h2><p>Texto de ejemplo sobre un panel para revisar el contraste.</p><button class="btn main">Aceptar</button><button class="btn">Cancelar</button>'; document.getElementById('overlay').classList.add('on'); });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, `modal_${modo}.png`) });
    await ctx.close();
  }

  // 3) El saludo de Inicio se cierra con ✕ y no vuelve al recargar (hasta la próxima temporada)
  {
    const { ctx, page } = await abrir('fecha=2026-12-10');
    await page.click('#overlay [data-act="close"]'); await page.waitForTimeout(300);
    ok(await page.locator('main .navi-saludo').count() > 0 || await page.locator('.navi-saludo [data-act="saludo_ok"]').count() > 0, 'Inicio muestra el saludo con ✕');
    await page.click('.navi-saludo [data-act="saludo_ok"]'); await page.waitForTimeout(300);
    ok(await page.locator('.navi-saludo [data-act="saludo_ok"]').count() === 0, 'el ✕ cierra el saludo');
    ok(await page.evaluate(() => localStorage.getItem('envivo_saludo') === 'navidad-2026'), 'guarda envivo_saludo=navidad-2026');
    await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForTimeout(800);
    ok(await page.locator('.navi-saludo [data-act="saludo_ok"]').count() === 0, 'después de recargar el saludo sigue cerrado');
    ok(await page.evaluate(() => window.EnVivoTema.temporadaId()) === 'navidad-2026', 'temporadaId en diciembre');
    await ctx.close();
  }

  await browser.close();
  if (errores.length) { console.error('\n❌ ' + errores.length + ' problemas:\n' + errores.join('\n')); process.exit(1); }
  console.log('\n✅ Tema navideño OK');
})();
