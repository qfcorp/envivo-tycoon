/* =========================================================
   EN VIVO Tycoon — Productor del Año (server/src/ProductorAnio.php, server/INTEGRAR_PRODUCTOR.md)
     GET  /api/productor           { activo, fase: 'activa'|'pronto'|'apagado', edicion: {numero, desde, hasta, quedan_seg}, proxima: {numero, desde,
                                     empieza_en_seg}, proxima_en_dias, servidor, mis: {puntos, puesto, hoy, dias, participa, en_podio, para_podio},
                                     top: [{puesto, nombre, puntos, tu}], participantes, como: [{fuente, pts, max}], tope_dia, dia_activo,
                                     min_participar, min_podio, premios: {podio, participacion}, ultima: {numero, podio, mio}, titulo, cosmeticos }
     POST /api/productor/visto     { edicion }   ya viste el resultado de esa edición
   Qué hace:
     - Tarjeta de Inicio (window.EnVivoInicio, id 'productor', orden 9, pizarra de Misiones): cuenta regresiva, tus puntos y tu puesto, la tabla de los
       10 mejores de tu servidor, "Cómo ganar puntos" y los premios (ventana). Entre ediciones: "Próxima edición en N días", los ganadores
       de la última y tu resultado. Sin cuenta: "Crea tu cuenta gratis para participar".
     - Los puntos los calcula el servidor con lo que ya validó (intentos en línea, duelos ganados, Gran Producción): este archivo no manda puntos.
     - El título (podio de la última edición) sale junto al nombre en el chat y en las visitas; el trofeo de sede llega como decoración
       (s.temporada.cosmeticos, js/art.js lo dibuja).
   Textos: claves pda.* en js/lang/es.js. API para pruebas: window.ProductorAnio = { datos, cargar, invalidar, insignia, distintivosHtml, trofeoHtml }.
   ========================================================= */
(function (root) {
  'use strict';
  const ID = 'productor';
  const RUTA = '/api/productor';
  const CADA_MS = 60000;

  const st = { datos: null, cargando: false, cargadoEn: 0, errorEn: 0, ocupado: false, cuenta: undefined, noDisponible: false, ctx: null };

  const T = (ctx, k, p) => { try { if (ctx && typeof ctx.T === 'function') return ctx.T(k, p); if (root.I18N) return root.I18N.T(k, p); } catch (e) { /* abajo */ } return k; };
  const escH = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ApiDe = (ctx) => (ctx && ctx.Api) || root.Api || {};
  const conServidor = (ctx) => ApiDe(ctx).disponible === true;
  const logueado = (ctx) => { try { const A = ApiDe(ctx); return !!(A.logueado && A.logueado()); } catch (e) { return false; } };
  const cuentaId = (ctx) => { try { const e = ApiDe(ctx).estado; return e && e.jugador ? e.jugador.id : null; } catch (e) { return null; } };
  const num = (n) => { try { return Number(n || 0).toLocaleString((root.I18N && root.I18N.idioma) || 'es-EC'); } catch (e) { return String(n); } };
  const MEDALLA = { 1: '🥇', 2: '🥈', 3: '🥉' };
  const COLOR = { 1: '#ffd27a', 2: '#c5ccd6', 3: '#d9905a' };

  async function pedir(ctx, metodo, ruta, cuerpo) {
    if (ctx && typeof ctx.pedir === 'function') return ctx.pedir(metodo, ruta, cuerpo);
    const r = await fetch(ruta, { method: metodo, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Envivo': '1' },
      body: metodo === 'GET' ? undefined : JSON.stringify(cuerpo || {}) });
    let j = null;
    try { j = await r.json(); } catch (e) { j = null; }
    if (!r.ok || !j || j.ok === false) { const e = new Error((j && j.error) || 'Error'); e.status = r.status; e.codigo = j && j.codigo; throw e; }
    return j;
  }

  async function cargar(ctx) {
    if (st.cargando) return st.datos;
    st.cargando = true;
    try {
      const r = await pedir(ctx, 'GET', RUTA);
      st.datos = r && typeof r.fase === 'string' ? r : null;
      st.cargadoEn = Date.now();
      ponerCosmeticos(ctx);
    } catch (e) {
      if (e && e.status === 404) st.noDisponible = true;
      st.errorEn = Date.now();
    } finally { st.cargando = false; }
    return st.datos;
  }
  function invalidar() { st.cargadoEn = 0; st.errorEn = 0; }
  function repintar(ctx) { try { if (ctx && typeof ctx.render === 'function') ctx.render(); } catch (e) { /* nada */ } }

  function alDia(ctx) {
    st.ctx = ctx;
    const c = logueado(ctx) ? cuentaId(ctx) : null;
    if (c !== st.cuenta) { st.cuenta = c; st.cargadoEn = 0; }
    if (!conServidor(ctx) || st.noDisponible || st.cargando) return;
    const ahora = Date.now();
    if (ahora - st.cargadoEn < CADA_MS || ahora - st.errorEn < CADA_MS) return;
    const antes = JSON.stringify(st.datos);
    cargar(ctx).then(() => { if (JSON.stringify(st.datos) !== antes) repintar(ctx); }).catch(() => {});
  }

  /* ---------- Trofeo de sede ganado → la partida (js/art.js lo dibuja) ---------- */
  function ponerCosmeticos(ctx) {
    try {
      const d = st.datos, s = ctx && typeof ctx.S === 'function' ? ctx.S() : null;
      if (!d || !s || !Array.isArray(d.cosmeticos) || !d.cosmeticos.length) return;
      if (!s.temporada || typeof s.temporada !== 'object') return;
      if (!Array.isArray(s.temporada.cosmeticos)) s.temporada.cosmeticos = [];
      let cambio = false;
      d.cosmeticos.forEach((k) => { if (typeof k === 'string' && !s.temporada.cosmeticos.includes(k)) { s.temporada.cosmeticos.push(k); cambio = true; } });
      if (cambio && typeof ctx.save === 'function') ctx.save();
    } catch (e) { /* nada */ }
  }

  /* ---------- Estilos ---------- */
  function ponerCss() {
    const doc = root.document;
    if (!doc || doc.getElementById('pda-css')) return;
    const s = doc.createElement('style');
    s.id = 'pda-css';
    s.textContent = `.pda-card{position:relative;overflow:hidden;border:1px solid #ffd27a66;background:linear-gradient(135deg,#241a05 0%,#0d0f14 62%,#1a1406 100%)}
      .pda-card::before{content:"";position:absolute;inset:0 0 auto;height:3px;background:linear-gradient(90deg,#ffd27a,#ff8a3d,#ffd27a)}
      .pda-tag{display:inline-block;font-family:var(--f-head);font-size:11px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:#241a05;background:#ffd27a;border-radius:6px;padding:1px 7px}
      .pda-t{margin:6px 0 2px;font-size:18px;line-height:1.2;overflow-wrap:anywhere}
      .pda-cnt{font-weight:800;color:var(--amber,#ffd27a);white-space:nowrap}
      .pda-mis{display:flex;gap:8px;margin:8px 0}
      .pda-mis>div{flex:1 1 0;min-width:0;border:1px solid #ffffff1f;border-radius:10px;padding:6px 8px;background:#ffffff08;text-align:center}
      .pda-mis b{display:block;font-size:20px;line-height:1.1;color:var(--amber,#ffd27a)}.pda-mis small{display:block;font-size:11px;color:var(--muted,#8b95a8)}
      .pda-tabla{width:100%;border-collapse:collapse;font-size:13px;margin:4px 0 0}.pda-tabla td{padding:4px 2px;border-top:1px solid #ffffff14;overflow-wrap:anywhere}
      .pda-tabla td:first-child{width:30px}.pda-tabla td:last-child{text-align:right;white-space:nowrap}.pda-tabla tr.tu td{color:var(--amber,#ffd27a);font-weight:700}
      .pda-row{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}.pda-row .btn{margin:0;flex:1 1 140px}
      .pda-fila{display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-top:1px solid #ffffff14;font-size:13px}.pda-fila span:last-child{text-align:right;color:var(--muted,#8b95a8)}
      .pda-dias{display:flex;align-items:flex-end;gap:5px;height:64px;margin:6px 0 2px}.pda-dias>div{flex:1 1 0;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%;font-size:10px;color:var(--muted,#8b95a8)}
      .pda-dias i{display:block;width:100%;min-height:2px;border-radius:3px 3px 0 0;background:#ffd27a}.pda-dias .fut i{background:#ffffff22}
      .pda-podio{padding:6px 0;border-top:1px solid #ffffff14}.pda-ins{display:inline-block;font-size:12px;margin-left:3px}
      .vis-tag.pda-tag2{border-color:#ffd27a;color:#ffd27a;font-weight:700}`;
    (doc.head || doc.documentElement).appendChild(s);
  }

  /* ---------- Textos de tiempo ---------- */
  function duracion(ctx, seg) {
    seg = Math.max(0, Math.floor(seg));
    const d = Math.floor(seg / 86400), h = Math.floor((seg % 86400) / 3600), m = Math.floor((seg % 3600) / 60);
    if (d > 0) return T(ctx, 'pda.t_dh', { d, h });
    if (h > 0) return T(ctx, 'pda.t_hm', { h, m });
    return T(ctx, 'pda.t_m', { m: Math.max(1, m) });
  }
  // Los segundos que dice el servidor valen desde que se pidió: se descuenta lo que pasó
  function segRestantes(base) { return Math.max(0, base - Math.floor((Date.now() - st.cargadoEn) / 1000)); }
  function proximaTxt(ctx, d) {
    const n = d.proxima_en_dias;
    return n <= 0 ? T(ctx, 'pda.proxima_hoy') : n === 1 ? T(ctx, 'pda.proxima_manana') : T(ctx, 'pda.proxima', { n });
  }
  function fecha(iso) {
    try {
      const L = root.I18N && root.I18N.idiomas && root.I18N.idiomas.find((x) => x.code === root.I18N.idioma);
      return new Date(iso).toLocaleDateString((L && L.locale) || 'es-EC', { day: 'numeric', month: 'short', timeZone: 'America/Guayaquil' });
    } catch (e) { return String(iso || '').slice(5, 10); }
  }
  const tituloDe = (ctx, puesto) => T(ctx, 'pda.titulo.' + puesto);

  /* ---------- Tarjeta de Inicio ---------- */
  function tablaHtml(ctx, filas, esc) {
    return `<table class="pda-tabla" data-pda="tabla">${filas.map((f) => `<tr${f.tu ? ' class="tu"' : ''}><td>${MEDALLA[f.puesto] || f.puesto + '.'}</td><td>${esc(f.nombre)}</td><td>${esc(T(ctx, 'pda.pts', { n: num(f.puntos) }))}</td></tr>`).join('')}</table>`;
  }
  function ultimaHtml(ctx, d, esc) {
    const u = d.ultima;
    if (!u) return '';
    let h = '';
    if (u.podio && u.podio.length) h += `<div class="pda-podio" data-pda="ultima"><b class="small">${esc(T(ctx, 'pda.ultima', { n: u.numero }))}</b>${tablaHtml(ctx, u.podio, esc)}</div>`;
    if (u.mio && !u.mio.visto) {
      const podio = u.mio.premio !== 'participacion';
      h += `<div class="pda-podio" data-pda="resultado"><p class="small" style="margin:0 0 6px">${esc(T(ctx, podio ? 'pda.resultado_podio' : 'pda.resultado', { n: u.mio.puesto, puntos: num(u.mio.puntos) }))} ${esc(T(ctx, 'pda.premio_buzon'))}</p>
        <button class="btn sm" data-ext="${ID}" data-acc="visto" data-id="${esc(u.id)}" data-pda="visto"${st.ocupado ? ' disabled' : ''}>${esc(T(ctx, 'pda.entendido'))}</button></div>`;
    }
    return h;
  }
  function tarjeta(ctx) {
    alDia(ctx);
    const d = st.datos;
    if (!d || !conServidor(ctx) || st.noDisponible || d.fase === 'apagado') return '';
    ponerCss();
    const esc = ctx.esc || escH;
    const log = logueado(ctx);
    const activa = d.fase === 'activa' && d.edicion;
    const cuando = activa ? T(ctx, 'pda.termina_en', { t: duracion(ctx, segRestantes(d.edicion.quedan_seg)) }) : proximaTxt(ctx, d);
    let cuerpo = '';
    if (!log) {
      cuerpo = `<p class="small muted" style="margin:2px 0 6px">${esc(T(ctx, 'pda.lema'))}</p>
        <div class="pda-row"><button class="btn main" data-act="cuenta" data-modo="registro" data-pda="crear">${esc(T(ctx, 'pda.crear_cuenta'))}</button>
        <button class="btn" data-ext="${ID}" data-acc="abrir" data-pda="abrir">${esc(T(ctx, 'pda.ver'))}</button></div>`;
    } else if (!d.servidor) {
      cuerpo = `<p class="small muted" style="margin:2px 0 6px">${esc(T(ctx, 'pda.sin_servidor'))}</p>
        <div class="pda-row"><button class="btn" data-ext="${ID}" data-acc="abrir" data-pda="abrir">${esc(T(ctx, 'pda.ver'))}</button></div>`;
    } else if (activa) {
      const m = d.mis || { puntos: 0, puesto: null, hoy: 0 };
      const est = m.puesto ? (m.en_podio ? T(ctx, 'pda.en_podio') : m.para_podio > 0 ? T(ctx, 'pda.para_podio', { n: num(m.para_podio) }) : '') : T(ctx, 'pda.sin_puntos');
      cuerpo = `<div class="pda-mis"><div><b data-pda="puntos">${num(m.puntos)}</b><small>${esc(T(ctx, 'pda.tus_puntos'))}</small></div>
          <div><b data-pda="puesto">${m.puesto ? '#' + m.puesto : '—'}</b><small>${esc(T(ctx, 'pda.tu_puesto'))}</small></div>
          <div><b>${num(m.hoy)}</b><small>${esc(T(ctx, 'pda.hoy', { max: d.tope_dia }))}</small></div></div>
        ${est ? `<p class="small" style="margin:0 0 4px;color:${m.en_podio ? 'var(--green,#7dff9a)' : 'var(--muted,#8b95a8)'}">${esc(est)}</p>` : ''}
        <p class="small muted" style="margin:6px 0 0">${esc(T(ctx, 'pda.top', { servidor: d.servidor.nombre }))}</p>
        ${d.top.length ? tablaHtml(ctx, d.top, esc) : `<p class="small muted" style="margin:4px 0">${esc(T(ctx, 'pda.vacio'))}</p>`}
        <div class="pda-row"><button class="btn main" data-ext="${ID}" data-acc="abrir" data-pda="abrir">${esc(T(ctx, 'pda.ver'))}</button></div>`;
    } else {
      cuerpo = `${ultimaHtml(ctx, d, esc)}<p class="small muted" style="margin:6px 0 0">${esc(T(ctx, 'pda.lema'))}</p>
        <div class="pda-row"><button class="btn" data-ext="${ID}" data-acc="abrir" data-pda="abrir">${esc(T(ctx, 'pda.ver'))}</button></div>`;
    }
    const titulo = log && d.titulo ? `<p class="small" style="margin:4px 0 0;color:var(--amber,#ffd27a)" data-pda="titulo">🏅 ${esc(T(ctx, 'pda.tu_titulo', { titulo: tituloDe(ctx, d.titulo.puesto) }))}</p>` : '';
    const nro = activa ? d.edicion.numero : d.proxima.numero;
    return `<div class="card pda-card" data-pda-card="productor">
      <div class="row between"><span class="pda-tag">${esc(T(ctx, 'pda.tag'))}</span><span class="small pda-cnt" data-pda="cuenta">${esc(cuando)}</span></div>
      <h2 class="pda-t">🏆 ${esc(T(ctx, activa ? 'pda.edicion_n' : 'pda.proxima_n', { n: nro }))}</h2>${titulo}${cuerpo}</div>`;
  }

  /* ---------- Ventana: cómo ganar puntos, premios y tus días ---------- */
  function cabecera(ctx, titulo) {
    const esc = ctx.esc || escH, I = ctx.I || (() => '✕');
    return `<div class="row between"><h2>${titulo}</h2><button class="btn sm" data-act="close" aria-label="${esc(T(ctx, 'comun.cerrar'))}">${I('close', 'sm')}</button></div>`;
  }
  function ventana(ctx) {
    const d = st.datos;
    if (!d) return null;
    const esc = ctx.esc || escH;
    const activa = d.fase === 'activa' && d.edicion;
    const e = activa ? d.edicion : d.proxima;
    const como = d.como.map((c) => `<div class="pda-fila"><span>${esc(T(ctx, 'pda.f.' + c.fuente))}</span><span>${esc(T(ctx, 'pda.fila', { pts: c.pts, max: c.max }))}</span></div>`).join('')
      + `<div class="pda-fila"><span>${esc(T(ctx, 'pda.f.dia_activo'))}</span><span>${esc(T(ctx, 'pda.fila_dia', { pts: d.dia_activo }))}</span></div>`;
    const p = d.premios;
    const premios = p.podio.map((x) => `<div class="pda-fila"><span>${MEDALLA[x.puesto]} ${esc(T(ctx, 'pda.puesto_n', { n: x.puesto }))}</span>
        <span>${esc(T(ctx, 'pda.premio_podio', { creditos: x.creditos, dinero: num(x.dinero) }))}<br>${esc(T(ctx, 'pda.deco.' + x.deco))}</span></div>`).join('')
      + `<div class="pda-fila"><span>${esc(T(ctx, 'pda.participacion', { min: d.min_participar }))}</span><span>${esc(T(ctx, 'pda.premio_part', { dinero: num(p.participacion.dinero), baterias: p.participacion.baterias }))}</span></div>`;
    let mios = '';
    if (activa && d.mis) {
      const max = Math.max(10, ...d.mis.dias.map((x) => x.puntos));
      mios = `<div class="sectitle">${esc(T(ctx, 'pda.tus_dias'))}</div><div class="pda-dias" data-pda="dias">${d.mis.dias.map((x) => `<div class="${x.futuro ? 'fut' : ''}"><i style="height:${Math.round(Math.max(3, x.puntos * 100 / max))}%"></i>${x.puntos || ''}</div>`).join('')}</div>`;
    }
    const tabla = activa && d.top.length ? `<div class="sectitle">${esc(T(ctx, 'pda.top', { servidor: d.servidor ? d.servidor.nombre : '' }))}</div>${tablaHtml(ctx, d.top, esc)}` : '';
    return `${cabecera(ctx, '🏆 ' + esc(T(ctx, 'pda.tag')))}
      <p class="small muted" style="margin:0 0 6px">${esc(T(ctx, 'pda.edicion_n', { n: e.numero }))} · ${esc(fecha(e.desde))} – ${esc(fecha(e.hasta))}${activa ? ' · ' + esc(T(ctx, 'pda.termina_en', { t: duracion(ctx, segRestantes(e.quedan_seg)) })) : ' · ' + esc(proximaTxt(ctx, d))}</p>
      ${logueado(ctx) ? '' : `<p class="small">${esc(T(ctx, 'pda.crear_cuenta'))}</p>`}
      ${tabla}${mios}
      <div class="sectitle">${esc(T(ctx, 'pda.como'))}</div><p class="small muted" style="margin:2px 0">${esc(T(ctx, 'pda.como_txt', { tope: d.tope_dia }))}</p>${como}
      <div class="sectitle">${esc(T(ctx, 'pda.premios'))}</div><p class="small muted" style="margin:2px 0">${esc(T(ctx, 'pda.premios_txt', { min: d.min_podio }))}</p>${premios}
      <p class="small muted" style="margin:8px 0 0">${esc(T(ctx, 'pda.nota'))}</p>`;
  }
  function abrirVentana(ctx) { const h = ventana(ctx); if (h && typeof ctx.openModal === 'function') { ponerCss(); ctx.openModal(h); } }

  /* ---------- Acciones ---------- */
  async function visto(ctx, id) {
    if (st.ocupado) return;
    st.ocupado = true;
    repintar(ctx);
    try {
      await pedir(ctx, 'POST', RUTA + '/visto', { edicion: id });
      if (st.datos && st.datos.ultima && st.datos.ultima.mio) st.datos.ultima.mio.visto = true;
    } catch (e) {
      if (e && e.status === 404 && st.datos && st.datos.ultima && st.datos.ultima.mio) st.datos.ultima.mio.visto = true;
    }
    st.ocupado = false;
    repintar(ctx);
  }
  function clic(ctx, acc, el) {
    st.ctx = ctx;
    const ds = (el && el.dataset) || {};
    if (acc === 'abrir') { abrirVentana(ctx); return; }
    if (acc === 'visto') visto(ctx, ds.id);
  }

  /* ---------- Título junto al nombre (chat y visitas) ---------- */
  function insignia(puesto) {
    const p = Number(puesto);
    if (!(p >= 1 && p <= 3)) return '';
    const tx = tituloDe(st.ctx, p);
    return `<span class="pda-ins" data-pda-ins="${p}" title="${escH(tx)}" aria-label="${escH(tx)}">${MEDALLA[p]}</span>`;
  }
  function distintivosHtml(v) {
    ponerCss();
    return ((v && v.distintivos) || []).filter((x) => x && x.clave === 'productor_anio' && x.puesto >= 1 && x.puesto <= 3)
      .map((x) => `<span class="vis-tag pda-tag2" data-pda-dist="${x.puesto}">${MEDALLA[x.puesto]} ${escH(tituloDe(st.ctx, x.puesto))}</span>`).join('');
  }
  function trofeoHtml(t) {
    const c = COLOR[t.puesto] || COLOR[3];
    const svg = `<svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true"><path d="M12 6h16v8a8 8 0 01-16 0z" fill="${c}"/><path d="M12 9H7a5 5 0 005 7M28 9h5a5 5 0 01-5 7" fill="none" stroke="${c}" stroke-width="2"/><rect x="18" y="21" width="4" height="7" fill="${c}"/><rect x="13" y="28" width="14" height="5" rx="1" fill="${c}"/></svg>`;
    return `<div class="vis-tr" data-trofeo="productor">${svg}<b>${escH(tituloDe(st.ctx, t.puesto))}</b>${escH(T(st.ctx, 'pda.edicion_n', { n: t.numero }))}</div>`;
  }

  root.ProductorAnio = { get datos() { return st.datos; }, cargar: (ctx) => cargar(ctx || st.ctx), invalidar, insignia, distintivosHtml, trofeoHtml };
  root.EnVivoInicio = root.EnVivoInicio || [];
  if (!root.EnVivoInicio.some((m) => m && m.id === ID)) root.EnVivoInicio.push({ id: ID, orden: 9, hub: 'misiones', tarjeta, clic, titulo: (ctx) => T(ctx, 'pda.tag') });
})(typeof window !== 'undefined' ? window : globalThis);
