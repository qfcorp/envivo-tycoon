/* =========================================================
   EN VIVO Tycoon — Temporada 2 (capítulos 7 a 10 de la historia)
   Empieza cuando termina la historia de 6 capítulos (s.storyDone) y es una capa aparte: NO cambia storyDone ni CHAPTERS
   (el pago, los contratos, la rival y los internacionales dependen de storyDone). Se registra como extensión de la lógica
   (Game.registrarExtension) y se pinta en Inicio donde sale el capítulo de la historia (window.Saga2, usado por js/ui.js).
   Los intentos en línea (s.intento) no aplican extensiones (lo controla logic.js).

   Estado en la partida: s.saga2 = { v, cap (0 a 3), hecho, inicio (día en que empezó), capInicio, prog: {...}, pend: [...] }
     prog: lo que cuenta el capítulo actual ({ n, prox (día de la próxima oferta), best... }); se reinicia en cada capítulo.
     pend: ventanas que la pantalla todavía no mostró: { t: 'bienvenida' | 'intro' | 'fin', cap, dinero, fama, ... }.
   Capítulos (textos saga2.<7..10>.title / intro / goal / prog / done en js/datos.js):
     7  Rumbo al exterior     · cubrir 4 contratos internacionales (3★ o más). Llegan más seguido que de costumbre.
     8  MegaVisión vuelve     · ganar 5 contratos disputados (la rival llega con más calidad) y llegar a 75 de fama.
     9  La gran cadena        · 3 eventos de dificultad 5 con 4★ o más, con 3 cámaras de calidad 4+ y 4 personas Senior o mejor.
     10 Productora del continente · la "Final Continental" (tipo saga2_continental) con 5★.
   Todo es determinista (sin reloj; las ofertas salen por día y con los números al azar de la partida).
   ========================================================= */
(function (root) {
  'use strict';
  const G = root.Game || (typeof require === 'function' ? require('./logic.js') : null);
  if (!G || typeof G.registrarExtension !== 'function') return;

  /* ---------- Números (se ajustan con tests/test_temporada2.js) ---------- */
  const AJ = {
    exterior: { n: 6, estrellas: 3, cada: 14 },                  // cada: días entre ofertas internacionales (con ninguna abierta)
    rival: { n: 8, fama: 75, cada: 6, extra: 4 },               // extra: puntos de calidad que suma la nueva dueña de MegaVisión
    cadena: { n: 5, estrellas: 4, camQ: 4, cams: 3, senior: 4, cada: 14, dias: 8, pago: 1.15, minRep: 65 },
    continental: { estrellas: 5, cada: 14, dias: 9, pago: 1.0, minRep: 70, apoyo: 0, exigencia: 8 },
  };
  const PREMIOS = [
    { dinero: 8000, fama: 3, trofeo: 'saga2_exterior' },
    { dinero: 10000, fama: 2 },
    { dinero: 14000, fama: 2, cosmetico: 'evs_pantalla' },
    { dinero: 25000, fama: 5, trofeo: 'saga2_continente', cosmetico: 'evs_bufandas' },
  ];
  const PERSONAJES = ['marca', 'escudero', 'dirigente', 'ramiro']; // quién habla en cada capítulo (retratos de js/art.js)
  const NUM0 = 7;                                                 // número del primer capítulo de esta temporada
  const CADENAS = ['Cadena Meridiana Internacional', 'Meridiana Deportes Mundial', 'Red Horizonte Televisión'];

  /* ---------- Tipo de evento de la final del continente ----------
     Como la "Final de campeonato" de la historia, pero la transmite tu productora como anfitriona para todo el continente. */
  if (G.EVENT_TYPES && G.EVENT_TYPES.final && !G.EVENT_TYPES.saga2_continental) {
    G.registrarTipoEvento('saga2_continental', Object.assign({}, G.EVENT_TYPES.final, {
      key: 'saga2_continental', icon: '🌎', escena: 'final', cams: [6, 7], pay: [8500, 14000], peso: 0, minRep: 0, minChapter: undefined, soloInternacional: true, especial: true,
      clients: ['Confederación Continental de Fútbol'] }));
    if (G.BALANCE && G.BALANCE.storySupport && G.BALANCE.storySupport.saga2_continental === undefined) G.BALANCE.storySupport.saga2_continental = AJ.continental.apoyo;
    try {
      const DT = root.Datos || (typeof require === 'function' ? require('./datos.js') : null);
      const GEO = DT && DT.CAM_GEO;
      if (GEO && GEO.eventos && !GEO.eventos.saga2_continental) GEO.eventos.saga2_continental = GEO.eventos.final || { lugar: 'estadio', pos: 'futbol' };
    } catch (e) { /* sin geometría propia: se usa la de siempre */ }
  }

  /* ---------- Conteos que piden los capítulos ---------- */
  const camsBuenas = (s) => s.equip.filter((e) => { const it = G.CATALOG[e.type]; return it && it.cat === 'cam' && it.subtipo !== 'dron' && it.q >= AJ.cadena.camQ; }).length;
  const seniors = (s) => s.staff.filter((p) => !p.owner && G.TIERS[p.tier] && G.TIERS[p.tier].orden >= 2).length;
  const nuevoProg = () => ({ n: 0, prox: 0, best: 0 });

  /* ---------- Estado ---------- */
  function nuevo(s) {
    return { v: 1, cap: 0, hecho: false, inicio: s.day, capInicio: s.day, prog: nuevoProg(), pend: [{ t: 'bienvenida', cap: 0 }, { t: 'intro', cap: 0 }] };
  }
  // Asegura el estado (una partida vieja que ya terminó la historia empieza la Temporada 2 al cargar). null si la historia sigue.
  function migrar(s) {
    if (!s || !s.storyDone) return null;
    if (!s.saga2 || typeof s.saga2 !== 'object') s.saga2 = nuevo(s);
    const Z = s.saga2;
    if (!Number.isFinite(Z.cap) || Z.cap < 0) Z.cap = 0;
    if (Z.cap > PREMIOS.length - 1) Z.cap = PREMIOS.length - 1;
    Z.hecho = !!Z.hecho;
    if (!Z.prog || typeof Z.prog !== 'object') Z.prog = nuevoProg();
    ['n', 'prox', 'best'].forEach((k) => { if (!Number.isFinite(Z.prog[k])) Z.prog[k] = 0; });
    if (!Array.isArray(Z.pend)) Z.pend = [];
    if (!Number.isFinite(Z.inicio)) Z.inicio = s.day;
    if (!Number.isFinite(Z.capInicio)) Z.capInicio = s.day;
    return Z;
  }
  const activo = (s) => G.extActivas(s) && !!s.storyDone;

  /* ---------- Textos de cada capítulo ---------- */
  const k = (i, campo) => 'saga2.' + (NUM0 + i) + '.' + campo;
  const gt = (key, p) => G.tx(key, p);
  // Números que van en el texto del objetivo (así el texto y los números del balance no se desfasan)
  const metas = (i) => (i === 0 ? { n: AJ.exterior.n } : i === 1 ? { n: AJ.rival.n, fama: AJ.rival.fama }
    : i === 2 ? { n: AJ.cadena.n, cams: AJ.cadena.cams, sr: AJ.cadena.senior } : { min: AJ.continental.minRep });
  function progreso(s, Z) {
    const i = Z.cap, P = Z.prog;
    if (i === 0) return gt(k(0, 'prog'), { n: Math.min(P.n, AJ.exterior.n), meta: AJ.exterior.n });
    if (i === 1) return gt(k(1, 'prog'), { duelos: Math.min(P.n, AJ.rival.n), meta: AJ.rival.n, fama: Math.min(Math.floor(s.rep), AJ.rival.fama), min: AJ.rival.fama });
    if (i === 2) return gt(k(2, 'prog'), { n: Math.min(P.n, AJ.cadena.n), meta: AJ.cadena.n, cams: Math.min(camsBuenas(s), AJ.cadena.cams), camsMeta: AJ.cadena.cams,
      sr: Math.min(seniors(s), AJ.cadena.senior), srMeta: AJ.cadena.senior });
    const abierta = s.contracts.some((c) => c.type === 'saga2_continental');
    const quedan = Math.max(0, (P.prox || 0) - s.day);
    const cuando = abierta ? gt(k(3, 'llego')) : s.rep < AJ.continental.minRep ? gt(k(3, 'fama'), { fama: Math.floor(s.rep), min: AJ.continental.minRep })
      : quedan > 0 ? gt(quedan > 1 ? k(3, 'dias') : k(3, 'dia'), { n: quedan }) : gt(k(3, 'pronto'));
    return gt(k(3, 'prog'), { best: P.best, cuando });
  }
  const listo = (s, Z) => {
    const i = Z.cap, P = Z.prog;
    if (i === 0) return P.n >= AJ.exterior.n;
    if (i === 1) return P.n >= AJ.rival.n && s.rep >= AJ.rival.fama;
    if (i === 2) return P.n >= AJ.cadena.n;
    return P.best >= AJ.continental.estrellas;
  };

  /* ---------- Completar capítulos ---------- */
  function completar(s, Z, result) {
    const i = Z.cap, pr = PREMIOS[i];
    s.money += pr.dinero;
    s.rep = (s.rep || 0) + pr.fama;
    const pend = { t: 'fin', cap: i, dinero: pr.dinero, fama: pr.fama, dia: s.day, ultimo: i >= PREMIOS.length - 1 };
    if (pr.trofeo || pr.cosmetico) {
      if (!s.temporada || typeof s.temporada !== 'object') s.temporada = {};
      const T = s.temporada;
      if (!Array.isArray(T.trofeos)) T.trofeos = [];
      if (!Array.isArray(T.cosmeticos)) T.cosmeticos = [];
      if (pr.trofeo) { T.trofeos.push({ id: pr.trofeo, key: pr.trofeo, anio: 0, dia: s.day, fecha: T.fecha || null }); pend.trofeo = pr.trofeo; }
      if (pr.cosmetico && !T.cosmeticos.includes(pr.cosmetico)) { T.cosmeticos.push(pr.cosmetico); pend.cosmetico = pr.cosmetico; }
    }
    Z.pend.push(pend);
    G.aviso(s, 'capitulo', 'log.capitulo', { titulo: { k: k(i, 'title') }, texto: { k: k(i, 'done') } });
    if (result) (result.extras = result.extras || []).push({ icon: 'gift', k: 'saga2.res.cap', p: { titulo: { k: k(i, 'title') }, monto: G.money(pr.dinero) } });
    if (i >= PREMIOS.length - 1) { Z.hecho = true; Z.fin = s.day; return; }
    Z.cap = i + 1;
    Z.prog = nuevoProg();
    Z.capInicio = s.day;
    Z.pend.push({ t: 'intro', cap: Z.cap });
  }
  function revisar(s, result) {
    const Z = migrar(s);
    if (!Z) return;
    for (let g = 0; g < PREMIOS.length && !Z.hecho && listo(s, Z); g++) completar(s, Z, result);
  }

  /* ---------- Ofertas de cada capítulo ---------- */
  // Hace espacio quitando la oferta normal que vence primero (como las ofertas de la historia)
  function espacio(s) {
    if (s.contracts.length < G.BALANCE.maxContracts) return true;
    const normal = s.contracts.filter((c) => !c.story && !c.internacional && !c.saga2 && !c.temporada).sort((a, b) => a.daysLeft - b.daysLeft)[0];
    if (!normal) return false;
    s.contracts = s.contracts.filter((c) => c !== normal);
    return true;
  }
  function avisarOferta(s, c) { G.aviso(s, 'saga2', 'saga2.log.oferta', { cliente: c.client, evento: { k: 'ev.' + c.type } }); }
  function ofertas(s) {
    const Z = migrar(s);
    if (!Z || Z.hecho || s.gameOver) return;
    const P = Z.prog, i = Z.cap;
    if (s.day < P.prox) return;
    if (i === 0) {
      // Internacionales más seguido (los de siempre llegan cada 18 a 30 días); nunca el "host" de la historia terminada
      if (s.contracts.some((c) => c.internacional) || !espacio(s)) return;
      const kinds = Object.keys(G.INTL_KINDS).filter((x) => !G.INTL_KINDS[x].storyDone && !G.INTL_KINDS[x].movil && s.rep >= G.INTL_KINDS[x].minRep);
      if (!kinds.length) return;
      const c = G.addIntlContract(s, kinds[(s.day * 7 + P.n) % kinds.length]);
      if (c) P.prox = s.day + AJ.exterior.cada;
    } else if (i === 1) {
      // La nueva dueña de MegaVisión ataca: siempre hay un contrato disputado y llega con más calidad
      s.contracts.forEach((c) => { if (c.rival && !c.saga2r) { c.saga2r = true; c.rivalQuality = Math.min(G.BALANCE.rival.quality.max, (c.rivalQuality || 0) + AJ.rival.extra); } });
      if (s.contracts.some((c) => c.rival) || !espacio(s)) return;
      const tipos = ['lanzamiento', 'boxeo', 'concierto', 'lanzamiento_autos', 'ligapro'].filter((x) => G.EVENT_TYPES[x] && G.EVENT_TYPES[x].minRep <= s.rep);
      if (!tipos.length) return;
      const c = G.addContract(s, tipos[(s.day + P.n) % tipos.length], 1, { rival: true });
      if (c && c.rival) { c.saga2 = NUM0 + 1; c.saga2r = true; c.rivalQuality = Math.min(G.BALANCE.rival.quality.max, c.rivalQuality + AJ.rival.extra); P.prox = s.day + AJ.rival.cada; }
    } else if (i === 2) {
      if (s.rep < AJ.cadena.minRep || s.contracts.some((c) => c.saga2 === NUM0 + 2) || !espacio(s)) return;
      const c = G.addContract(s, 'final', AJ.cadena.pago, { story: true, noRival: true, especial: { saga2: NUM0 + 2 } });
      if (!c) return;
      c.client = CADENAS[(s.day + P.n) % CADENAS.length];
      c.daysLeft = AJ.cadena.dias;
      P.prox = s.day + AJ.cadena.cada;
      avisarOferta(s, c);
    } else {
      if (s.rep < AJ.continental.minRep || s.contracts.some((c) => c.type === 'saga2_continental') || !espacio(s)) return;
      const c = G.addContract(s, 'saga2_continental', AJ.continental.pago, { story: true, noRival: true, especial: { saga2: NUM0 + 3 } });
      if (!c) return;
      c.daysLeft = AJ.continental.dias;
      P.prox = s.day + AJ.continental.cada;
      avisarOferta(s, c);
    }
  }

  /* ---------- La extensión ---------- */
  const EXT = {
    id: 'saga2',
    migrar,
    alHistoria(s) { migrar(s); },
    contratosExtra: ofertas,
    alNuevoDia(s) { revisar(s, null); },
    // La final del continente exige más que una final normal: puntos menos de calidad (se ve en el detalle del evento)
    bonoCalidad(s, c) {
      return c && c.type === 'saga2_continental' && AJ.continental.exigencia ? [{ k: 'saga2.parte.exigencia', pts: -AJ.continental.exigencia }] : [];
    },
    alTerminarEvento(s, result, c) {
      const Z = migrar(s);
      if (!Z || Z.hecho || !c) return;
      const P = Z.prog, i = Z.cap, antes = P.n + P.best;
      if (i === 0) { if (c.internacional && !result.intlFail) P.n++; }
      else if (i === 1) { if (result.duel === 'won') P.n++; }
      else if (i === 2) { if (c.diff >= 5 && result.stars >= AJ.cadena.estrellas && camsBuenas(s) >= AJ.cadena.cams && seniors(s) >= AJ.cadena.senior) P.n++; }
      else if (c.type === 'saga2_continental') P.best = Math.max(P.best, result.stars);
      if (P.n + P.best !== antes) {
        (result.extras = result.extras || []).push({ icon: 'star', k: 'saga2.res.progreso', p: { titulo: { k: k(i, 'title') }, prog: progreso(s, Z) } });
      }
      revisar(s, result);
    },
  };
  G.registrarExtension(EXT);

  /* ---------- Para la pantalla ---------- */
  // Datos del capítulo actual para Inicio, el hub y los modales (null si la Temporada 2 no está activa)
  function info(s) {
    if (!s || !activo(s)) return null;
    const Z = migrar(s);
    if (!Z) return null;
    if (Z.hecho) return { hecho: true, cap: PREMIOS.length - 1, num: NUM0 + PREMIOS.length - 1, personaje: PERSONAJES[PREMIOS.length - 1] };
    const i = Z.cap;
    return { hecho: false, cap: i, num: NUM0 + i, personaje: PERSONAJES[i], premio: PREMIOS[i], title: gt(k(i, 'title')), intro: gt(k(i, 'intro')),
      goal: gt(k(i, 'goal'), metas(i)), progreso: progreso(s, Z) };
  }
  const pendiente = (s) => { const Z = activo(s) && migrar(s); return Z && Z.pend.length ? Z.pend[0] : null; };
  function quitarPendiente(s) { const Z = activo(s) && migrar(s); if (Z && Z.pend.length) Z.pend.shift(); }

  function premioHtml(ctx, pr) {
    const { T, M } = ctx;
    return `<span class="pay" style="font-size:14px">${M(pr.dinero)}</span>${pr.fama ? ` · +${pr.fama} ${T('head.fama')}` : ''}`;
  }
  // Tarjeta de Inicio (en el lugar del capítulo de la historia)
  function tarjeta(ctx) {
    const s = ctx.S();
    const d = info(s);
    if (!d) return null;
    const { T, TL, A, esc } = ctx;
    if (d.hecho) return `<div class="card saga2-card"><div class="story-tag">${T('saga2.tag')}</div><h2>${T('saga2.completa')}</h2><p class="muted">${T('saga2.libre')}</p></div>`;
    return `<div class="card saga2-card"><div class="story-tag">${T('saga2.tag')}</div><h2>${esc(TL(d.title))}</h2>
      <div class="row" style="align-items:flex-start;margin-top:8px">${A.portrait(d.personaje, 52)}
        <p class="small muted grow" style="margin:0">${esc(TL(d.intro))}</p></div>
      <p><b>${T('historia.objetivo')}</b> ${esc(TL(d.goal))}</p>
      <p class="small">${T('historia.progreso')} <span class="num">${esc(TL(d.progreso))}</span></p>
      <p class="small muted">${T('historia.premio')} ${premioHtml(ctx, d.premio)}</p></div>`;
  }
  // Para el monitor del hub (js/hub.js): { tag, titulo, objetivo, progreso }
  function resumen(ctx) {
    const d = info(ctx.S());
    if (!d) return null;
    const { T, TL } = ctx;
    return d.hecho ? { tag: T('saga2.tag'), titulo: '', objetivo: T('saga2.completa') }
      : { tag: T('saga2.tag'), titulo: TL(d.title), objetivo: TL(d.goal), progreso: TL(d.progreso) };
  }
  const habla = (ctx, key, html) => `<div class="speaker">${ctx.A.portrait(key, 64)}<div class="grow"><div class="who">${ctx.esc(ctx.TL(ctx.A.PORTRAIT_NAMES[key] || ''))}</div></div></div><div class="bubble story">${html}</div>`;
  // Ventana (html del modal) de una ventana pendiente: bienvenida, inicio de capítulo o capítulo completado
  function modal(ctx, p) {
    const { T, TL, esc } = ctx;
    const i = Math.max(0, Math.min(PREMIOS.length - 1, p.cap || 0));
    if (p.t === 'bienvenida') {
      return `<div class="story-tag">${T('saga2.tag')}</div><h2>${T('saga2.bienvenida_titulo')}</h2>
        ${habla(ctx, 'ramiro', esc(TL(gt('saga2.bienvenida'))))}
        <button class="btn main" data-act="saga2-ok">${T('historia.vamos')}</button>`;
    }
    if (p.t === 'fin') {
      const pr = PREMIOS[i];
      const extra = (p.trofeo ? `<p class="small up">${ctx.I('star', 'sm')} ${esc(TL(gt('temp.' + p.trofeo + '.trofeo')))}</p>` : '')
        + (p.ultimo ? `<p class="small muted">${T('saga2.libre')}</p>` : '');
      return `<div class="story-tag">${p.ultimo ? T('saga2.completa') : T('historia.cap_completado')}</div><h2>${esc(TL(gt(k(i, 'title'))))}</h2>
        ${habla(ctx, PERSONAJES[i], esc(TL(gt(k(i, 'done')))))}
        <p>${T('historia.premio')} ${premioHtml(ctx, pr)}</p>${extra}
        <button class="btn main" data-act="saga2-ok">${T('historia.vamos')}</button>`;
    }
    return `<div class="story-tag">${T('saga2.tag')} · ${T('historia.nuevo_cap')}</div><h2>${esc(TL(gt(k(i, 'title'))))}</h2>
      ${habla(ctx, PERSONAJES[i], esc(TL(gt(k(i, 'intro')))))}
      <p><b>${T('historia.objetivo')}</b> ${esc(TL(gt(k(i, 'goal'), metas(i))))}</p>
      <button class="btn main" data-act="saga2-ok">${T('historia.entendido')}</button>`;
  }

  const API = { AJ, PREMIOS, PERSONAJES, EXT, migrar, info, progreso, pendiente, quitarPendiente, tarjeta, resumen, modal, camsBuenas, seniors, revisar, ofertas, NUM0 };
  root.Saga2 = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
