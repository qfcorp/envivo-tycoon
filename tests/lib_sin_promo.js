/* Para las pruebas del navegador que NO tratan de la promo «Invita y gana VIP» (js/invitar.js, desde envivo-v59):
   esa ventana sale sola una vez a los jugadores nuevos y tapa los botones que la prueba quiere tocar.
   Al requerir este archivo, cada contexto de Chromium arranca con la promo marcada como vista (localStorage envivo_promo_vip_visto).
   La promo misma se prueba en tests/test_invitar.js (sin este archivo). */
'use strict';
const pw = require('playwright');
const VISTO = () => { try { localStorage.setItem('envivo_promo_vip_visto', String(Date.now())); } catch (e) { /* sin almacenamiento */ } };
if (!pw.chromium.__sinPromo) {
  const launch = pw.chromium.launch.bind(pw.chromium);
  pw.chromium.launch = async (...a) => {
    const b = await launch(...a);
    const newContext = b.newContext.bind(b);
    b.newContext = async (...o) => { const c = await newContext(...o); await c.addInitScript(VISTO); return c; };
    b.newPage = async (o) => { const c = await b.newContext(o); return c.newPage(); };
    return b;
  };
  pw.chromium.__sinPromo = true;
}
module.exports = pw;
