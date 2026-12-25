/* Bot de pruebas compartido (copiado de tests/test_logic.js): juega "razonablemente bien" con personal y equipos
   realistas. Lo usa tests/test_temporada2.js; test_logic.js tiene su propia copia con contadores extra.
   Extra para la Temporada 2: `metaSaga` (opcional) da más puntaje a lo que pide el capítulo actual y compra lo que pide. */
'use strict';
const G = require('../js/logic.js');
const errores = [];
const check = (c, m) => { if (!c && errores.length < 50) errores.push(m); };
const idle = { descanso: 0, sinOferta: 0, noRinde: 0, falta: 0 };
const faltaRol = {};
const intlUso = { curso: 0, busca: 0, contrato: 0 };
const crewStats = { events: 0, falta: 0 };
let intlSeen = 0, intlPlayed = 0, camCuenta = 0;
const camMuestras = [], CAM_MAX = 0, NCH = G.CHAPTERS.length;
const starsByChapter = G.CHAPTERS.map(() => []).concat([[]]);
const verPerdida = {};
// Bot que juega "razonablemente bien" con personal y equipos realistas:
// arma la plantilla que piden los eventos (cablero, coordinador, repeticiones, gráficos, shader...),
// compra lentes para las cámaras de hombro y de sistema, fibra, intercom, etc.
const R = (r) => (s) => s.staff.filter((p) => G.canonRole(p.role) === r).length;
const own = (s, k) => s.equip.filter((e) => e.type === k).length;
const camsN = (s) => G.countCat(s, 'cam');
// [clave, condición] en orden de prioridad (solo compra si le sobra plata)
const WISHES = [
  ['audio_basic', (s) => G.countCat(s, 'audio') < 1],
  ['cam_basic', (s) => camsN(s) < 2],
  ['switch_basic', (s) => G.countCat(s, 'switcher') < 1],
  ['encoder', (s) => G.countCat(s, 'encoder') < 1],
  ['raincover', (s) => G.countCat(s, 'rain') < 1],
  ['router4g', (s) => G.countCat(s, 'internet') < 1],
  ['ups', (s) => G.countCat(s, 'power') < 1],
  ['mics', (s) => G.countCat(s, 'mics') < 1],
  ['sop_tripode_basico', (s) => own(s, 'sop_tripode_basico') < 2],
  ['cam_pro', (s) => camsN(s) < 3 && s.rep >= 6],
  ['audio_pro', (s) => s.rep >= 10 && own(s, 'audio_pro') < 1],
  ['cam_cine', (s) => s.rep >= 14 && own(s, 'cam_cine') < 2],
  ['ic_radios_motorala', (s) => G.countCat(s, 'cam') >= 2 && G.countCat(s, 'intercom') < 1],
  ['ic_hollyband_solidkom_c2', (s) => s.rep >= 16 && !s.equip.some((e) => /^ic_(holly|clear)/.test(e.type))],
  ['gfx_kasparcg_pc', (s) => s.rep >= 18 && G.countCat(s, 'graphics') < 1],
  ['sw_vmax_pro_pc', (s) => s.rep >= 18 && own(s, 'sw_vmax_pro_pc') < 1],
  ['switch_pro', (s) => s.rep >= 28 && own(s, 'switch_pro') < 1],
  ['enc_kilovista_p3', (s) => s.rep >= 22 && own(s, 'enc_kilovista_p3') < 1],
  ['rep_vmax_repeticion', (s) => s.rep >= 30 && G.countCat(s, 'replay') < 1],
  ['cam_blackmagia_urso_broadcast_g3', (s) => s.rep >= 30 && own(s, 'cam_blackmagia_urso_broadcast_g3') < 2],
  ['lente_kanon_kx21x8_2', (s) => own(s, 'lente_kanon_kx21x8_2') < own(s, 'cam_blackmagia_urso_broadcast_g3') + own(s, 'cam_zony_hdk_3200')],
  ['au_behringa_x33_rack', (s) => s.rep >= 30 && own(s, 'au_behringa_x33_rack') < 1],
  ['pw_jonda_eu2300i', (s) => s.rep >= 30 && own(s, 'pw_jonda_eu2300i') < 1],
  ['sop_manfrotti_504x', (s) => s.rep >= 30 && own(s, 'sop_manfrotti_504x') < 2],
  ['tx_terradek_rayo_6', (s) => s.rep >= 40 && G.countCat(s, 'wireless') < 1],
  ['cam_zony_hdk_3200', (s) => s.rep >= 50 && own(s, 'cam_zony_hdk_3200') < 1 && own(s, 'switch_pro') > 0],
  ['fib_cable_smpte_100m', (s) => own(s, 'cam_zony_hdk_3200') > own(s, 'fib_cable_smpte_100m')],
  ['cam_cine', (s) => s.rep >= 40 && own(s, 'cam_cine') < 3],
];
// Personal que quiere tener según la fama (la plantilla de los eventos que puede tomar)
function wantStaff(s) {
  const r = s.rep, cams = camsN(s);
  const has = (cat) => G.countCat(s, cat) > 0;
  return {
    camarografo: Math.min(cams - 1, r < 10 ? 1 : r < 30 ? 2 : 3),
    director: cams >= 2 ? 1 : 0, sonidista: has('audio') ? 1 : 0, tecnico_transmision: has('encoder') ? 1 : 0,
    cablero: cams >= 3 ? 1 : 0,
    coordinador_piso: r >= 12 ? 1 : 0,
    microfonista: r >= 35 ? 1 : 0,
    operador_graficos: has('graphics') ? 1 : 0,
    operador_repeticion: has('replay') || own(s, 'sw_vmax_pro_pc') ? 1 : 0,
    shader: own(s, 'cam_zony_hdk_3200') ? 1 : 0,
  };
}
function botTurn(s) {
  // Mantener repuestos
  if (s.stock.cable < 2 && s.money > 300) G.buyConsumable(s, 'cable', 1);
  if (s.stock.battery < 1 && s.money > 400) G.buyConsumable(s, 'battery', 1);
  // Reparar equipo gastado
  s.equip.filter((e) => e.condition < 45).forEach((e) => { if (s.money > G.repairCost(e) + 300) G.repair(s, e.id); });
  // Comprar según necesidad
  for (const [type, need] of WISHES) {
    const it = G.CATALOG[type];
    if (need(s) && it.minRep <= s.rep && s.money > it.price + 800 + 6 * G.dailyCost(s)) { G.buy(s, type); break; }
  }
  // Temporada 2, capítulo 9: una persona que lee el objetivo compra las cámaras de calidad 4+ que faltan
  if (s.saga2 && !s.saga2.hecho && s.saga2.cap === 2) {
    const it = G.CATALOG.cam_panasonika_aw_uv170;
    if (require('../js/saga2.js').camsBuenas(s) < 3 && it.minRep <= s.rep && s.money > it.price + 800 + 6 * G.dailyCost(s)) G.buy(s, 'cam_panasonika_aw_uv170');
  }
  // Contratar según necesidad (el que llega con mejor nivel primero)
  const want = wantStaff(s);
  for (const c of s.candidates.slice().sort((a, b) => b.skill - a.skill)) {
    const role = G.canonRole(c.role);
    const have = s.staff.filter((p) => G.canonRole(p.role) === role && !p.owner).length;
    const cap = s.rep < 12 ? 6 : s.rep < 30 ? 8 : s.rep < 45 ? 10 : 12;
    const core = ['camarografo', 'director', 'sonidista', 'tecnico_transmision'].includes(role);
    const reserve = core ? 300 + 2 * G.dailyCost(s) : 600 + 4 * G.dailyCost(s);
    if (have < (want[role] || 0) && s.staff.length < cap && c.tier !== 'internacional' && s.money > c.wage * 2 + reserve) G.hire(s, c.id);
  }
  // Si falta alguien que quiere y no hay candidatos de ese rol, publica una vacante para ese rol
  const missing = Object.keys(want).filter((r) => (want[r] || 0) > s.staff.filter((p) => G.canonRole(p.role) === r && !p.owner).length && !s.candidates.some((c) => c.role === r));
  if (missing.length && s.day % 4 === 0 && s.money > 1500 + 3 * G.dailyCost(s)) G.searchStaff(s, missing[0]);
  // Despedir desmotivados
  s.staff.filter((p) => !p.owner && p.morale < 15).forEach((p) => G.fire(s, p.id));
  if (s.contracts.length < 2 && s.money > 600) G.marketing(s, 'redes');
  // Si el equipo está muy cansado, descansa un día (lo que haría una persona)
  const hired = s.staff.filter((p) => !p.owner);
  if (hired.length && hired.reduce((a, p) => a + p.morale, 0) / hired.length < 45 && !s.contracts.some((c) => c.story && c.daysLeft <= 1)) { idle.descanso++; G.nextDay(s); return; }
  // Contrato internacional sin la experiencia internacional que pide: el camino del juego (Game.ayudaIntl): contratar a un
  // candidato que ya la tiene, capacitar a alguien del equipo o buscar uno (lo que haría una persona con la plata que tiene)
  s.contracts.filter((c) => c.internacional).forEach((c) => {
    const reserve = 1200 + 3 * G.dailyCost(s);
    G.ayudaIntl(s, c).forEach((f) => {
      let n = f.falta;
      f.cand.forEach((id) => {
        const x = s.candidates.find((k) => k.id === id);
        if (n > 0 && x && s.money > x.wage * 2 + reserve && G.hire(s, id).ok) { n--; intlUso.contrato++; }
      });
      f.curso.forEach((o) => { if (n > 0 && s.money > o.costo + reserve && G.cursoIntl(s, o.id).ok) { n--; intlUso.curso++; } });
      if (n > 0 && f.disponible && !f.cand.length && s.money > f.buscar + reserve + 400 && G.searchStaffIntl(s, f.rol).ok) intlUso.busca++;
    });
  });
  // Elegir el mejor contrato según calidad esperada
  let best = null;
  for (const c of s.contracts) {
    if (c.internacional) { intlSeen++; }
    const lo = G.suggestLoadout(s, c.id);
    // En eventos chicos lleva solo el mínimo de los roles de apoyo (ahorra sueldos)
    if (c.diff <= 2) {
      const plan = G.crewPlan(s, c, lo.staffIds, lo.equipIds);
      plan.roles.forEach((r) => {
        if (['camarografo', 'director', 'sonidista', 'tecnico_transmision'].includes(r.key)) return;
        r.personas.filter((p) => !p.owner).slice(r.min).forEach((p) => { lo.staffIds = lo.staffIds.filter((id) => id !== p.id); });
      });
    }
    if (c.internacional && G.requisitosInternacional(s, c, lo.staffIds, lo.equipIds).some((r) => r.obligatorio && !r.ok)) continue;
    if (c.internacional && s.money < (c.travelCost || 0)) continue;   // sin plata para el viaje, todavía no
    const staff = s.staff.filter((p) => lo.staffIds.includes(p.id));
    const equip = s.equip.filter((e) => lo.equipIds.includes(e.id));
    if (!equip.some((e) => G.CATALOG[e.type].cat === 'cam')) continue;
    const cq = G.computeQuality(s, c, staff, equip);
    const q = cq.q;
    // Lo que espera ganar: el pago según las estrellas que cree que va a sacar, menos los sueldos
    const est = cq.rango.esperado;
    const B = G.BALANCE;
    const st = est >= B.stars[0] ? 5 : est >= B.stars[1] ? 4 : est >= B.stars[2] ? 3 : est >= B.stars[3] ? 2 : 1;
    const wages = staff.reduce((a, p) => a + G.eventWage(p, c.diff), 0) + (c.travelCost || 0);
    const net = c.pay * (c.diff >= B.bigFrom ? B.starsPayBig : B.starsPay)[st] - wages;
    if (net <= 0 && !c.story) { idle.noRinde++; continue; }
    // Semáforo en rojo (falta gente bajo el mínimo) en un evento grande: no se arriesga, salvo la historia
    const cpl = G.crewPlan(s, c, lo.staffIds, lo.equipIds);
    if (c.diff >= 3 && !c.story && cpl.falta > 0) { idle.falta++; cpl.roles.filter((r) => r.estado === 'falta' && r.min > 0).forEach((r) => { faltaRol[r.key] = (faltaRol[r.key] || 0) + 1; }); continue; }
    let score = Math.max(1, net + 0.35 * c.pay * (q / 100)) * (st >= 2 ? 1 : 0.3);
    // Perseguir la historia: ofertas del capítulo y duelos contra la rival (si se pueden ganar)
    if (c.story && q >= 60) score *= 2;
    // Duelos: el contrato muestra la calidad que promete MegaVisión; el bot solo se arriesga si cree que le gana
    if (c.rival) score *= q >= c.rivalQuality + 10 ? (s.chapter === 3 && !s.storyDone ? 1.6 : 1) : 0.3;
    if (!best || score > best.score) best = { c, lo, score };
  }
  if (!best) { idle.sinOferta++; G.nextDay(s); return; }
  // Antes de un evento de la historia, deja todo el equipo como nuevo (lo que haría una persona)
  if (best.c.story) s.equip.filter((e) => e.condition < 80).forEach((e) => { if (s.money > G.repairCost(e) + 200) G.repair(s, e.id); });
  // Muestras para medir el plan de cámaras a mano (automático vs. pensado vs. malo): 1 de cada 29 eventos
  if (camMuestras.length < CAM_MAX && camCuenta++ % (s.storyDone ? 97 : 9) === 0) camMuestras.push({ st: G.serialize(s), id: best.c.id, staffIds: best.lo.staffIds.slice(), equipIds: best.lo.equipIds.slice(), ch: s.storyDone ? NCH : s.chapter });
  const r = G.startEvent(s, best.c.id, best.lo.staffIds, best.lo.equipIds);
  check(r.ok, 'startEvent falló: ' + r.msg);
  if (!r.ok) { G.nextDay(s); return; }
  const ev = s.currentEvent;
  check(ev.crewPlan && Array.isArray(ev.crewPlan.roles) && ev.cameraPlan && Array.isArray(ev.cameraPlan.positions), 'el evento no guardó los planes');
  crewStats.events++;
  crewStats.falta += ev.crewPlan.falta;
  let inc, guard = 0;
  while ((inc = G.currentIncident(s)) && guard++ < 14) {
    check(inc.choices.some((ch) => ch.ok), 'imprevisto sin ninguna opción disponible: ' + inc.text);
    check(typeof inc.k === 'string' && G.TEXTOS[inc.k] !== undefined, 'imprevisto sin clave de texto: ' + inc.key);
    // Imprevistos v2: el bot decide con lo que se ve (equipo, % de salir bien, costo, caja, momento), no "el primer botón"
    const ch = inc.choices[G.elegirOpcion(s, inc)];
    check(ch && ch.ok, 'elegirOpcion devolvió una opción no disponible: ' + inc.key);
    const rr = G.resolveIncident(s, ch.i);
    check(rr.ok && typeof rr.msg === 'string' && G.TEXTOS[rr.k] !== undefined, 'resolveIncident falló o sin clave de texto: ' + inc.key);
  }
  const chBefore = s.storyDone ? NCH : s.chapter;
  const f = G.finishEvent(s);
  check(f.ok && f.result.stars >= 1 && f.result.stars <= 5, 'finishEvent falló');
  if (f.ok) {
    starsByChapter[chBefore].push(f.result.stars);
    // Varios eventos por día: cuántos eventos se ven en pérdida (ganancia del evento - su parte de los gastos fijos)
    if (f.result.dia) {
      const cap = chBefore < 2 ? 'inicio' : chBefore < NCH ? 'historia' : 'libre';
      verPerdida[cap] = verPerdida[cap] || [0, 0, 0]; verPerdida[cap][0]++;
      if (f.result.net - f.result.dia.parte < 0) verPerdida[cap][1]++;
      if (f.result.net - f.result.dailyCost < 0) verPerdida[cap][2]++; // como se veía antes (todo el gasto del día en un evento)
      check(f.result.dia.parte >= 0 && f.result.dia.n >= 1 && f.result.dia.n <= G.BALANCE.dia.franjas, 'resultado: turno del día inválido');
    }
    check(f.result.crewPlan && f.result.cameraPlan && f.result.type === best.c.type && Array.isArray(f.result.avisos), 'el resultado no trae los planes, el tipo o los avisos');
    if (best.c.internacional) intlPlayed++;
    if (f.result.rival) {
      check(typeof f.result.rivalQuality === 'number' && (f.result.duel === 'won') === (f.result.quality > f.result.rivalQuality),
        'duelo: el resultado no coincide con la calidad de MegaVisión');
    }
    check(f.result.payNow + f.result.payLater === f.result.pay, 'cobro en dos partes no suma el total');
  }
}
module.exports = { errores, botTurn, WISHES, wantStaff, own, camsN, idle, intlUso };
