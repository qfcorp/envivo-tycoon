/* Prueba: la fama no tiene tope (pedido de Dimitry: «la fama no debería tener tope, debería seguir subiendo»).
   1) Lógica: con 100, 129, 250 y 5.000 de fama un evento de 4 o 5 estrellas siempre suma y uno malo resta; hasta 100 suma
      igual que antes; el pago y los candidatos se quedan en su máximo de 100 de fama; los días sin trabajar restan 1.
   2) Navegador 390x844 y 360x740: la fama de 4 cifras se ve completa arriba y la ayuda lo explica.
   Uso:  NODE_PATH=/opt/node22/lib/node_modules node tests/test_fama_sin_tope.js   (capturas: tests/capturas/fama_*.png) */
'use strict';
const path = require('path');
const fs = require('fs');
const RAIZ = path.resolve(__dirname, '..');
let fallas = 0;
const bien = (c, m) => { if (c) console.log('✅', m); else { fallas++; console.error('❌', m); } };
const G = require('../js/logic.js');
globalThis.Game = G;

/* ---------- 1) Lógica ---------- */
// Termina un evento común con la calidad que se pida (sin imprevistos que muevan la fama)
function evento(rep, calidad, diff) {
  const s = G.newGame(7);
  s.stats.events = 30; s.storyDone = true; s.chapter = G.CHAPTERS.length - 1; s.rep = rep; s.money = 1e6;
  const c = s.contracts[0];
  Object.assign(c, { diff, cams: 1, audio: false, stream: false, outdoor: false, rival: false, daysLeft: 5 });
  const lo = G.suggestLoadout(s, c.id);
  const r0 = G.startEvent(s, c.id, lo.staffIds, lo.equipIds);
  if (!r0.ok) throw new Error('no inicia: ' + r0.msg);
  Object.assign(s.currentEvent, { incidents: [], step: 0, deltas: [], base: calidad });
  const f = G.finishEvent(s);
  if (!f.ok) throw new Error('no termina: ' + f.msg);
  return { s, r: f.result, d: s.rep - rep };
}
for (const rep of [100, 129, 130, 250, 5000]) {
  const ds = [1, 2, 3, 4, 5].map((d) => evento(rep, 100, d));
  bien(ds.every((x) => x.r.stars === 5 && x.d >= 1 && x.r.fama === rep + x.d), `Fama ${rep}: 5 estrellas siempre suma (${ds.map((x) => '+' + x.d).join(' ')})`);
  bien([1, 5].every((d) => { const x = evento(rep, G.BALANCE.stars[1], d); return x.r.stars === 4 && x.d >= 1; }), `Fama ${rep}: 4 estrellas también suma`);
  bien(evento(rep, 0, 3).d < 0, `Fama ${rep}: un evento malo resta`);
}
bien([10, 40, 70, 99].every((rep) => evento(rep, 100, 3).d === Math.round(G.BALANCE.starsRep[5] * 0.95 * (1 - rep / 130))), 'Hasta 100 sube al mismo ritmo de antes');
{
  let s = 95; for (let i = 0; i < 60; i++) s += evento(s, 100, 3).d;
  bien(s >= 150, `60 eventos de 5 estrellas seguidos desde 95: llega a ${s}`);
}
{
  const s = G.newGame(3); s.stats.events = 30; s.rep = 340; s.day = 10; s.lastWorkDay = 10 + 1 - G.BALANCE.fameDecay.every;
  G.nextDay(s); bien(s.rep === 339, `Días sin trabajar: baja 1 (340 → ${s.rep}), no vuelve a 100`);
}
{
  // Mismas semillas con 100 y con 3.000: mismos candidatos y mismas ofertas de pago
  const con = (rep) => { const s = G.newGame(21); s.stats.events = 30; s.storyDone = true; s.chapter = G.CHAPTERS.length - 1; s.lastWorkDay = 9999; s.rep = rep; s.money = 1e6; for (let i = 0; i < 25; i++) G.nextDay(s); return s; };
  const a = con(100), b = con(3000), v = (s) => JSON.stringify([s.contracts.map((c) => [c.type, c.pay]), s.candidates.map((c) => [c.role, c.tier, c.skill])]);
  bien(b.rep >= 2990 && v(a) === v(b), 'Con 3.000 de fama los pagos y los candidatos son los mismos que con 100');
}

/* ---------- 2) Navegador ---------- */
(async () => {
  require('./lib_sin_promo');
  const { chromium } = require('playwright');
  const OUT = path.join(__dirname, 'capturas');
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const [w, h] of [[390, 844], [360, 740]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-EC' });
      const page = await ctx.newPage();
      const errores = [];
      page.on('pageerror', (e) => errores.push(e.message));
      await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
      await page.addInitScript(() => { try { localStorage.setItem('envivo_guia_v1', '"hecha"'); } catch (e) { /* nada */ } });
      const cerrar = async () => {
        for (let k = 0; k < 6; k++) {
          const b = page.locator('#overlay.on [data-act="close"], #overlay.on [data-act="close-dia"], #overlay.on [data-act="close-story"]');
          if (await b.count()) { await b.first().click().catch(() => {}); await page.waitForTimeout(150); } else break;
        }
      };
      await page.goto('file://' + path.join(RAIZ, 'index.html'), { waitUntil: 'load' });
      await page.waitForFunction(() => window.__game && window.__game.state);
      await page.waitForTimeout(400); await cerrar();
      await page.evaluate(() => { const s = window.__game.state; s.rep = 2350; s.money = 1234567; s.day = 20; });
      await page.click('nav button[data-tab="bodega"]'); await page.click('nav button[data-tab="inicio"]');
      const v = await page.evaluate(() => { const b = document.getElementById('hRep'); return { t: b.textContent, corta: b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().right > document.getElementById('cRep').getBoundingClientRect().right, des: document.documentElement.scrollWidth - innerWidth }; });
      bien(v.t === '2350' && !v.corta && v.des <= 0, `${w}px: arriba se ve ${v.t} completo (${JSON.stringify(v)})`);
      await page.screenshot({ path: path.join(OUT, `fama_${w}.png`) });
      await page.click('#cRep'); await page.waitForTimeout(300);
      bien(/No tiene tope/.test(await page.evaluate(() => document.body.innerText)), `${w}px: la ayuda dice que no tiene tope`);
      await page.screenshot({ path: path.join(OUT, `fama_ayuda_${w}.png`) });
      bien(!errores.length, `${w}px: sin errores de JavaScript ${errores.join(' | ')}`);
      await ctx.close();
    }
  } finally { await browser.close(); }
  console.log(fallas ? `❌ ${fallas} fallas` : '✅ Todo bien');
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
