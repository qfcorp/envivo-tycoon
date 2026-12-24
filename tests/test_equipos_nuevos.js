/* Prueba de los equipos nuevos cada 15 días (docs/EQUIPOS_NUEVOS.md).
   1) Datos: entregas cada 15 días exactos, cada una con equipos normales y al menos uno solo con créditos; ninguno supera la
      calidad máxima que ya había en su categoría; js/premium.js y server/src/Catalogo.php coinciden (fecha, costo, nombre).
   2) Lógica: antes de su fecha no se ven ni se compran; ese día sí; los de créditos nunca se compran con dinero.
   3) Navegador 390x844: franja de Inicio, categoría "Nuevos", compra normal, tarjeta solo con créditos, próxima entrega.
   Uso:  NODE_PATH=/opt/node22/lib/node_modules node tests/test_equipos_nuevos.js   (capturas: tests/capturas/nuevos_*.png) */
'use strict';
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const RAIZ = path.resolve(__dirname, '..');
let fallas = 0;
const bien = (c, m) => { if (c) console.log('✅', m); else { fallas++; console.error('❌', m); } };

const G = require('../js/logic.js');
globalThis.Game = G;
require('../js/premium.js');
const C = G.CATALOG;
const nuevos = Object.keys(C).filter((k) => C[k].sale);
const fechas = [...new Set(nuevos.map((k) => C[k].sale))].sort();
const dia = (f) => Date.parse(f + 'T00:00:00Z') / 86400000;

/* ---------- 1) Datos ---------- */
bien(fechas.length >= 6 && fechas.every((f, i) => !i || dia(f) - dia(fechas[i - 1]) === 15), `${fechas.length} entregas, una cada 15 días: ${fechas.join(', ')}`);
bien(fechas.every((f) => { const l = nuevos.filter((k) => C[k].sale === f); return l.some((k) => C[k].soloCred) && l.some((k) => !C[k].premium && C[k].price > 0); }), 'Cada entrega trae equipos normales y uno solo con créditos');
const maxQ = {};
Object.keys(C).filter((k) => !C[k].sale && !C[k].vip).forEach((k) => { maxQ[C[k].cat] = Math.max(maxQ[C[k].cat] || 0, C[k].q); });
const fuertes = nuevos.filter((k) => C[k].q > maxQ[C[k].cat]);
bien(!fuertes.length, 'Ninguno supera la mejor calidad de su categoría' + (fuertes.length ? ': ' + fuertes.map((k) => `${k} q${C[k].q} > ${maxQ[C[k].cat]}`).join(', ') : ''));
const php = JSON.parse(execFileSync('php', ['-r', `require ${JSON.stringify(path.join(RAIZ, 'server/src/Catalogo.php'))}; date_default_timezone_set('America/Guayaquil');
  $o = []; foreach (\\EnVivo\\Catalogo::PREMIUM as $k => $p) { if (empty($p['sale'])) continue; $v = [];
    foreach (['-1 second', '+0 second'] as $d) { \\EnVivo\\Catalogo::$reloj = strtotime($p['sale'] . ' 00:00:00 ' . $d); $v[] = \\EnVivo\\Catalogo::premium($k)['activo']; }
    \\EnVivo\\Catalogo::$reloj = strtotime($p['sale'] . ' -1 day'); $v[] = in_array($k, array_column(\\EnVivo\\Catalogo::tienda()['premium'], 'id'), true);
    $o[$k] = [$p['sale'], $p['creditos'], $p['nombre'], $v]; }
  echo json_encode($o);`], { encoding: 'utf8' }));
const plat = nuevos.filter((k) => C[k].soloCred);
const dif = plat.filter((k) => !php[k] || php[k][0] !== C[k].sale || php[k][1] !== C[k].creditos || php[k][2] !== C[k].name);
bien(!dif.length && Object.keys(php).length === plat.length, 'Juego y servidor coinciden en fecha, costo y nombre' + (dif.length ? ': ' + dif.join(', ') : ''));
bien(plat.every((k) => php[k] && JSON.stringify(php[k][3]) === '[false,true,false]'), 'El servidor los vende desde las 00:00 de su día (hora de Ecuador), ni un segundo antes');

/* ---------- 2) Lógica ---------- */
const s = G.newGame({ seed: 5 });
s.rep = 99; s.money = 9e6;
const enTienda = (k) => G.shopByCategory(s).some((c) => c.items.some((i) => i.key === k));
const poner = (f) => { s.temporada = Object.assign({}, s.temporada, { fecha: f }); };
s.temporada = undefined;
bien(!nuevos.some((k) => enTienda(k) || G.enVenta(s, k)), 'Sin fecha no sale ninguno');
const malos = [];
fechas.forEach((f) => {
  const l = nuevos.filter((k) => C[k].sale === f);
  poner(new Date((dia(f) - 1) * 86400000).toISOString().slice(0, 10));
  l.forEach((k) => { if (enTienda(k) || G.buy(s, k).ok) malos.push(k + ' antes'); });
  poner(f);
  l.forEach((k) => { const v = C[k].soloCred ? !enTienda(k) && !G.buy(s, k).ok : enTienda(k) && G.buy(s, k).ok; if (!v) malos.push(k + ' el día'); });
  if (G.novedades(s).items.slice().sort().join() !== l.slice().sort().join()) malos.push(f + ' novedades');
});
bien(!malos.length, 'Antes de su fecha no se compran; ese día sí, y los de créditos nunca con dinero' + (malos.length ? ': ' + malos.join(', ') : ''));
const ult = fechas[fechas.length - 1];
poner(new Date((dia(ult) + 15) * 86400000).toISOString().slice(0, 10));
bien(!G.novedades(s).items.length && enTienda(nuevos.find((k) => C[k].sale === ult && !C[k].premium)), 'A los 15 días dejan de ser "nuevos" pero siguen en la tienda');

/* ---------- 3) Navegador ---------- */
(async () => {
  const { chromium } = require('playwright');
  const OUT = path.join(__dirname, 'capturas');
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const abrir = async (fecha, idioma) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-EC' });
    const page = await ctx.newPage();
    const errores = [];
    page.on('pageerror', (e) => errores.push(e.message));
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await page.addInitScript(() => { try { localStorage.setItem('envivo_guia_v1', '"hecha"'); } catch (e) { /* nada */ } });
    await page.goto('file://' + path.join(RAIZ, 'index.html') + '?fecha=' + fecha, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__game && window.__game.state);
    if (idioma) await page.evaluate((i) => window.I18N.setIdioma(i), idioma);
    await page.waitForTimeout(400);
    for (let k = 0; k < 6; k++) {
      const b = page.locator('#overlay.on [data-act="close"], #overlay.on [data-act="close-dia"], #overlay.on [data-act="close-story"]');
      if (await b.count()) { await b.first().click().catch(() => {}); await page.waitForTimeout(150); } else break;
    }
    await page.evaluate(() => { const s = window.__game.state; s.rep = 99; s.money = 99999; s.day = 5; });
    await page.click('nav button[data-tab="bodega"]');
    await page.click('nav button[data-tab="inicio"]');
    return { ctx, page, errores };
  };
  try {
    const o = await abrir('2026-12-28');
    bien(await o.page.locator('[data-novedades="2026-12-27"]').isVisible(), 'Inicio: sale la franja de equipos nuevos');
    await o.page.locator('[data-novedades]').scrollIntoViewIfNeeded();
    await o.page.screenshot({ path: path.join(OUT, 'nuevos_inicio.png') });
    await o.page.click('[data-novedades] [data-act="ir-bodega"]');
    await o.page.waitForSelector('#shopGrid .nv-tag');
    const r = await o.page.evaluate(() => ({ ex: [...document.querySelectorAll('#shopGrid [data-ex]')].map((x) => x.dataset.ex), cred: document.querySelectorAll('#shopGrid .ex-cred').length,
      libre: document.querySelectorAll('#shopGrid .ex-free').length, norm: [...document.querySelectorAll('#shopGrid [data-act="buy"]')].map((x) => x.dataset.k), txt: document.getElementById('shopGrid').innerText,
      desborde: document.documentElement.scrollWidth - innerWidth }));
    bien(r.ex.join() === 'nv_ptz_4k' && r.cred === 1 && r.libre === 0, 'Nuevos: el exclusivo solo tiene botón de créditos');
    bien(r.norm.slice().sort().join() === 'cam_gopra_heroe14,gfx_vmax_titulos', 'Nuevos: los dos normales con botón de dinero');
    bien(/11 de enero/.test(r.txt) && !/novedades\.|\{\w+\}/.test(r.txt), 'Dice cuándo llegan los próximos (11 de enero)');
    bien(r.desborde <= 0, 'Sin desborde horizontal');
    await o.page.screenshot({ path: path.join(OUT, 'nuevos_tienda.png'), fullPage: true });
    await o.page.click('#shopGrid [data-act="buy"][data-k="cam_gopra_heroe14"]');
    bien(await o.page.evaluate(() => window.__game.state.equip.some((e) => e.type === 'cam_gopra_heroe14')), 'Comprar el normal lo deja en la bodega');
    await o.page.click('nav button[data-tab="inicio"]');
    bien(!(await o.page.locator('[data-novedades]').count()), 'La franja se va cuando ya los viste');
    bien(!o.errores.length, 'Sin errores de JavaScript' + (o.errores.length ? ': ' + o.errores.join(' | ') : ''));
    await o.ctx.close();
    const a = await abrir('2026-12-26');
    await a.page.click('nav button[data-tab="bodega"]');
    await a.page.click('#tab-bodega .subnav [data-k="tienda"]');
    bien(!(await a.page.locator('[data-novedades], [data-act="cat"][data-k="nuevos"], [data-k="cam_gopra_heroe14"], [data-ex^="nv_"]').count()), 'Un día antes no se ve nada');
    await a.ctx.close();
  } finally { await browser.close(); }
  console.log(fallas ? `❌ ${fallas} fallas` : '✅ Todo bien');
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
