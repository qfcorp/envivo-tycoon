/* =========================================================
   EN VIVO Tycoon — Mercado entre jugadores (pantalla)
   Reglas: server/MERCADO.md. El servidor decide todo (precios, dueños, créditos);
   esta pantalla solo muestra y pide. Se usa desde ui.js:
     Mercado.render(elemento, ctx)   ctx = { Api, G, Pm, A, estado(), toast, ask, openModal, closeModal, sincronizar, snd }
   ========================================================= */
(function (root) {
  'use strict';
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Idiomas (js/i18n.js): T() textos de esta pantalla, TL() textos del servidor o de la lógica (en español)
  const T = (k, p) => (root.I18N ? root.I18N.T(k, p) : k);
  const TL = (t) => (root.I18N ? root.I18N.TL(t) : t);
  const num = (n) => (root.I18N ? root.I18N.num(n || 0) : Number(n || 0).toLocaleString('es-EC'));
  const serie = (n) => (n ? ' #' + String(n).padStart(4, '0') : '');
  let filtro = '', orden = 'precio', datos = null, cargando = false, error = '';
  let porOfrecer = null;   // equipo que se tocó en la Bodega ("Cambiar"): se abre su ventana al cargar el mercado

  /* Pase de cambio (server/src/PaseCambio.php): si está a la venta, quien recibe un equipo gasta uno. null = no está a la venta */
  const pase = (ctx) => ((ctx.Api.estado || {}).mercado || {}).pase || null;
  const pasesTengo = (ctx) => (pase(ctx) || {}).tengo || 0;
  const puedeRecibir = (ctx) => (pase(ctx) ? true : !!datos.puede);   // sin pase, el botón lleva a comprarlo
  const enUso = (s, e) => !!(s.currentEvent && s.currentEvent.equipIds.includes(e.id));
  const mios = (ctx) => { const s = ctx.estado(); return s.equip.filter((e) => e.srvId !== undefined && !enUso(s, e)); };
  function faltaPase(ctx, el) {
    if (!pase(ctx) || pasesTengo(ctx) > 0) return false;
    ctx.toast(T('cambio.falta_pase')); ctx.snd.play('error');
    const c = el.querySelector('.merc-pase');
    if (c) { c.classList.add('resalta'); c.scrollIntoView({ block: 'center' }); }
    return true;
  }
  function tarjetaPase(ctx) {
    const p = pase(ctx);
    if (!p) return '';
    const boton = ctx.botonCompra(p.producto, { usd: p.precio });
    return `<div class="card merc-pase"><h3>${ctx.A.icon('refresh', 'sm')} ${T('cambio.pase_t')}</h3>
      <p class="small muted">${T('cambio.pase_det')}</p>
      <p class="small"><b>${T('cambio.pase_tengo', { n: p.tengo })}</b></p>
      ${boton || `<p class="small muted">${T('cambio.pase_no_aqui')}</p>`}</div>`;
  }

  function nombre(ctx, item) { const it = ctx.G.CATALOG[item]; return TL(it ? it.name : item); }
  function dibujo(ctx, item) {
    try { if (ctx.A.item) return ctx.A.item(item, 64); } catch (e) { /* sin ilustración */ }
    return `<div class="tile t-amber">${ctx.A.icon(item)}</div>`;
  }
  function vence(iso) {
    const ms = Date.parse(iso) - Date.now();
    if (!(ms > 0)) return T('mercado.vence_pronto');
    const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24;
    return d > 0 ? T('mercado.vence_dh', { d, h }) : T('mercado.vence_h', { h });
  }

  async function cargar(ctx, el) {
    if (cargando) return;
    cargando = true; error = '';
    try { datos = await ctx.Api.mercado(filtro, orden); } catch (e) { error = TL(e.message); porOfrecer = null; }
    cargando = false;
    pintar(ctx, el);
  }

  // Publicación de cambio: qué busca el dueño y si tienes algo de eso
  function tarjetaCambio(ctx, p, mia) {
    const tengo = mios(ctx).some((e) => p.busca.includes(e.type));
    return `<div class="card prod merc-cambio"><div class="row">${dibujo(ctx, p.item)}
        <div class="grow"><h3>${esc(nombre(ctx, p.item))}<span class="muted small">${serie(p.serie)}</span></h3>
          <div class="small muted">${mia ? T('mercado.tu_publicacion') : T('cambio.de', { nombre: esc(p.vendedor) })} · ${vence(p.vence)}</div></div></div>
      <p class="small" style="margin:10px 0 0"><b>${T('cambio.busca')}</b> ${p.busca.map((k) => esc(nombre(ctx, k))).join(' · ')}</p>
      <div class="row between" style="margin-top:10px"><span class="small muted">${mia || tengo ? '' : T('cambio.no_tienes')}</span>
        ${mia ? `<button class="btn sm" data-merc="retirar" data-id="${p.id}">${T('mercado.retirar')}</button>`
              : `<button class="btn sm main" data-merc="cambiar" data-id="${p.id}" ${tengo ? '' : 'disabled'}>${ctx.A.icon('refresh', 'sm')}${T('cambio.cambiar')}</button>`}</div></div>`;
  }

  function tarjeta(ctx, p, mia) {
    if (p.busca) return tarjetaCambio(ctx, p, mia);
    const st = datos && datos.precios && datos.precios[p.item];
    return `<div class="card prod"><div class="row">${dibujo(ctx, p.item)}
        <div class="grow"><h3>${esc(nombre(ctx, p.item))}<span class="muted small">${serie(p.serie)}</span></h3>
          <div class="small muted">${mia ? T('mercado.tu_publicacion') : T('mercado.vende', { nombre: esc(p.vendedor) })} · ${vence(p.vence)}</div>
          ${st && st.ultimo ? `<div class="small muted">${T('mercado.ultima_venta', { n: st.ultimo })}</div>` : ''}</div></div>
      <div class="row between" style="margin-top:10px"><span class="cr">${ctx.A.icon('gem', 'sm')} ${num(p.precio)}</span>
        ${mia ? `<button class="btn sm" data-merc="retirar" data-id="${p.id}">${T('mercado.retirar')}</button>`
              : `<button class="btn sm main" data-merc="comprar" data-id="${p.id}" ${puedeRecibir(ctx) ? '' : 'disabled'}>${T('tienda.comprar')}</button>`}</div></div>`;
  }

  function pintar(ctx, el) {
    const E = ctx.Api.estado || {};
    if (!E.logueado) { el.innerHTML = `<div class="card muted">${T('mercado.entra')}</div>`; return; }
    if (!datos && !error) { el.innerHTML = `<div class="card muted">${T('mercado.abriendo')}</div>`; cargar(ctx, el); return; }
    if (error) {
      el.innerHTML = `<div class="card"><p class="small neg">${esc(error)}</p><button class="btn sm" data-merc="recargar">${T('comun.reintentar')}</button></div>`;
      return;
    }
    const tipos = Object.keys(ctx.G.CATALOG).filter((k) => ctx.G.CATALOG[k].premium && (!ctx.G.enVenta || ctx.G.enVenta(ctx.estado(), k)));
    const vendibles = mios(ctx);
    const ajenas = (datos.publicaciones || []).filter((p) => !p.mia);
    el.innerHTML = `${tarjetaPase(ctx)}
      ${datos.puede ? '' : `<div class="card" style="border-color:var(--amber)"><p class="small">${ctx.A.icon('lock', 'sm')} ${esc(datos.motivo ? TL(datos.motivo) : T('mercado.motivo'))}</p></div>`}
      <div class="card">
        <label class="field">${T('mercado.equipo')}<select id="merc-filtro"><option value="">${T('mercado.todos')}</option>${tipos.map((k) => `<option value="${k}" ${k === filtro ? 'selected' : ''}>${esc(nombre(ctx, k))}</option>`).join('')}</select></label>
        <label class="field">${T('mercado.ordenar')}<select id="merc-orden"><option value="precio" ${orden === 'precio' ? 'selected' : ''}>${T('mercado.mas_barato')}</option><option value="reciente" ${orden === 'reciente' ? 'selected' : ''}>${T('mercado.mas_reciente')}</option></select></label>
        <p class="small muted">${T('mercado.comision', { n: Math.round((datos.comision || 0.05) * 100) })}</p>
      </div>
      <div class="sectitle">${T('mercado.en_venta', { n: ajenas.length })}</div>
      ${ajenas.map((p) => tarjeta(ctx, p, false)).join('') || `<div class="card muted small">${T('mercado.nadie')}</div>`}
      <div class="sectitle">${T('mercado.tus_publicaciones', { n: (datos.mis_publicaciones || []).length, max: 10 })}</div>
      ${(datos.mis_publicaciones || []).map((p) => tarjeta(ctx, p, true)).join('') || `<div class="card muted small">${T('mercado.sin_publicaciones')}</div>`}
      <div class="sectitle">${T(pase(ctx) ? 'cambio.ofrecer_tuyo' : 'mercado.vender_tuyo')}</div>
      ${vendibles.map((e) => `<div class="card"><div class="row">${dibujo(ctx, e.type)}
          <div class="grow"><b>${esc(nombre(ctx, e.type))}</b><span class="muted small">${serie(e.serie)}</span></div>
          <button class="btn sm" data-merc="publicar" data-id="${e.srvId}" ${datos.puede ? '' : 'disabled'}>${T('mercado.publicar')}</button></div></div>`).join('')
        || `<div class="card muted small">${T('mercado.solo_exclusivos')}</div>`}`;
    const f = el.querySelector('#merc-filtro'), o = el.querySelector('#merc-orden');
    if (f) f.onchange = () => { filtro = f.value; datos = null; pintar(ctx, el); };
    if (o) o.onchange = () => { orden = o.value; datos = null; pintar(ctx, el); };
    if (!document.getElementById('merc-cont')) porOfrecer = null;   // se fue a otra pantalla antes de que cargara
    if (porOfrecer !== null && el.isConnected) {
      const id = porOfrecer; porOfrecer = null;
      if (!vendibles.some((e) => e.srvId === id)) ctx.toast(T('cambio.en_uso'));
      else if (!datos.puede) ctx.toast(datos.motivo ? TL(datos.motivo) : T('mercado.motivo'));
      else ofrecer(ctx, id);
    }
  }

  // Ofrecer un equipo: con el pase a la venta se elige entre cambiarlo o venderlo por créditos; si no, solo venderlo
  function ofrecer(ctx, id) {
    const e = ctx.estado().equip.find((x) => x.srvId === id);
    if (!e) return;
    if (!pase(ctx)) { ventanaVender(ctx, e); return; }
    ctx.openModal(`<h2>${esc(nombre(ctx, e.type)) + serie(e.serie)}</h2>
      <p class="small muted">${T('cambio.como')}</p>
      <button class="btn main" data-merc="elegir-cambio" data-id="${id}">${ctx.A.icon('refresh', 'sm')}${T('cambio.por_equipo')}</button>
      <button class="btn" data-merc="elegir-venta" data-id="${id}">${ctx.A.icon('gem', 'sm')}${T('cambio.por_creditos')}</button>
      <button class="btn" data-act="close">${T('comun.cancelar')}</button>`);
  }
  function ventanaCambio(ctx, e) {
    const max = datos.limites.max_busca, tipos = datos.aceptables[e.type] || [];
    ctx.openModal(`<h2>${T('cambio.titulo', { item: esc(nombre(ctx, e.type)) + serie(e.serie) })}</h2>
      <p class="small muted">${T('cambio.elige', { n: max })}</p>
      <div id="merc-busca">${tipos.map((k) => `<label class="card vd-it"><input type="checkbox" value="${esc(k)}">${dibujo(ctx, k)}<b class="grow">${esc(nombre(ctx, k))}</b></label>`).join('')}</div>
      <p class="small muted">${T('mercado.publicar_det', { n: datos.limites.dias })}</p>
      <div class="vd-pie"><button class="btn main" data-merc="confirmar-cambio" data-id="${e.srvId}" disabled>${T('cambio.publicar')}</button></div>`);
    const caja = document.getElementById('merc-busca');
    caja.onchange = () => {
      const n = caja.querySelectorAll('input:checked').length;
      caja.querySelectorAll('input:not(:checked)').forEach((x) => { x.disabled = n >= max; });
      document.querySelector('[data-merc="confirmar-cambio"]').disabled = !n;
    };
  }
  function ventanaVender(ctx, e) {
    const id = e.srvId, st = datos.precios && datos.precios[e.type];
    const max = ((datos.limites || {}).precio_max_item || {})[e.type] || 100000;
    const sug = Math.min(max, (st && (st.minimo_publicado || st.ultimo)) || 100);
    ctx.openModal(`<h2>${T('mercado.vender_t', { item: esc(nombre(ctx, e.type)) + serie(e.serie) })}</h2>
      <label class="field">${T('mercado.precio_lbl', { min: 10, max })}<input id="merc-precio" type="number" inputmode="numeric" min="10" max="${max}" step="1" value="${sug}"></label>
      <p class="small muted" id="merc-recibes"></p>
      <p class="small muted">${T('mercado.publicar_det', { n: 7 })}</p>
      <button class="btn main" data-merc="confirmar-publicar" data-id="${id}">${T('mercado.publicar')}</button>
      <button class="btn" data-act="close">${T('comun.cancelar')}</button>`);
    const inp = document.getElementById('merc-precio'), rec = document.getElementById('merc-recibes');
    const upd = () => { const v = Math.floor(Number(inp.value) || 0); rec.textContent = v >= 10 ? T('mercado.recibiras', { n: Math.floor(v * (1 - (datos.comision || 0.05))) }) : T('mercado.minimo', { n: 10 }); };
    inp.oninput = upd; upd();
  }
  // Qué equipo tuyo entregas a cambio
  function ventanaEntregar(ctx, p) {
    const xs = mios(ctx).filter((e) => p.busca.includes(e.type));
    ctx.openModal(`<h2>${T('cambio.recibes', { item: esc(nombre(ctx, p.item)) + serie(p.serie) })}</h2>
      <p class="small muted">${T('cambio.que_entregas')}</p>
      ${xs.map((e) => `<button class="btn merc-doy" data-merc="entregar" data-id="${p.id}" data-inv="${e.srvId}">${dibujo(ctx, e.type)}<span class="grow">${esc(nombre(ctx, e.type)) + serie(e.serie)}</span></button>`).join('')}
      <button class="btn" data-act="close">${T('comun.cancelar')}</button>`);
  }

  async function despues(ctx, el, msg) {
    try { await ctx.Api.refrescar(); } catch (e) { /* se reintenta al volver */ }
    ctx.sincronizar();
    if (msg) ctx.toast(msg);
    datos = null; pintar(ctx, el);
  }

  // Si falla, se relee el estado: el pase pudo encenderse o apagarse (Centro de Control) con el juego abierto
  const fallo = (ctx, el, e) => { ctx.toast(TL(e.message)); ctx.snd.play('error'); return despues(ctx, el); };

  function clic(ctx, el, b) {
    const acc = b.dataset.merc, id = Number(b.dataset.id);
    if (acc === 'recargar') { datos = null; error = ''; pintar(ctx, el); return; }
    if (acc === 'comprar') {
      const p = (datos.publicaciones || []).find((x) => x.id === id);
      if (!p) return;
      const cr = (ctx.Api.estado || {}).creditos || 0;
      if (faltaPase(ctx, el)) return;
      if (cr < p.precio) { ctx.toast(T('tienda.faltan_n', { n: p.precio - cr })); ctx.snd.play('error'); return; }
      ctx.ask(`${T('mercado.comprar_q', { item: `<b>${esc(nombre(ctx, p.item))}${serie(p.serie)}</b>`, n: p.precio })}<br><span class="small muted">${T('mercado.te_quedan', { n: cr - p.precio })}${pase(ctx) ? ' ' + T('cambio.usa_pase') : ''}</span>`, T('mercado.comprar_si'), async () => {
        try { await ctx.Api.comprarMercado(id); ctx.snd.play('buy'); await despues(ctx, el, T('mercado.compra_hecha')); }
        catch (e) { await fallo(ctx, el, e); }
      });
      return;
    }
    if (acc === 'retirar') {
      ctx.ask(T('mercado.retirar_q'), T('mercado.retirar_si'), async () => {
        try { await ctx.Api.retirar(id); await despues(ctx, el, T('mercado.retirado')); } catch (e) { ctx.toast(TL(e.message)); }
      });
      return;
    }
    if (acc === 'publicar') { ofrecer(ctx, id); return; }
    if (acc === 'elegir-cambio' || acc === 'elegir-venta') {
      const e = ctx.estado().equip.find((x) => x.srvId === id);
      if (e) (acc === 'elegir-cambio' ? ventanaCambio : ventanaVender)(ctx, e);
      return;
    }
    if (acc === 'confirmar-cambio') {
      const busca = [...document.querySelectorAll('#merc-busca input:checked')].map((x) => x.value);
      if (!busca.length) return;
      ctx.Api.publicarCambio(id, busca).then(async () => { ctx.closeModal(); ctx.snd.play('logo'); await despues(ctx, el, T('cambio.publicado')); })
        .catch((err) => fallo(ctx, el, err));
      return;
    }
    if (acc === 'cambiar' || acc === 'entregar') {
      const p = (datos.publicaciones || []).find((x) => x.id === id);
      if (!p || faltaPase(ctx, el)) return;
      if (acc === 'cambiar') { ventanaEntregar(ctx, p); return; }
      const inv = Number(b.dataset.inv), e = ctx.estado().equip.find((x) => x.srvId === inv);
      if (!e) return;
      ctx.ask(`${T('cambio.confirma', { doy: `<b>${esc(nombre(ctx, e.type))}${serie(e.serie)}</b>`, recibo: `<b>${esc(nombre(ctx, p.item))}${serie(p.serie)}</b>` })}<br><span class="small muted">${T('cambio.usa_pase')}</span>`, T('cambio.confirma_si'), async () => {
        try { await ctx.Api.cambiarMercado(id, inv); ctx.snd.play('buy'); await despues(ctx, el, T('cambio.hecho')); }
        catch (err) { await fallo(ctx, el, err); }
      });
      return;
    }
    if (acc === 'confirmar-publicar') {
      const v = Math.floor(Number(document.getElementById('merc-precio').value) || 0);
      const max = Number(document.getElementById('merc-precio').max);
      if (v < 10 || v > max) { ctx.toast(T('mercado.precio_rango', { min: 10, max })); return; }
      ctx.Api.publicar(id, v).then(async () => { ctx.closeModal(); ctx.snd.play('logo'); await despues(ctx, el, T('mercado.publicado')); })
        .catch((err) => ctx.toast(TL(err.message)));
    }
  }

  root.Mercado = {
    render(el, ctx) {
      pintar(ctx, el);
      el.onclick = (ev) => { const b = ev.target.closest('[data-merc]'); if (b && !b.disabled && el.contains(b)) clic(ctx, el, b); };
    },
    // El botón de confirmar está en la ventana (fuera del elemento): ui.js reenvía estos clics
    clicVentana(ctx, el, b) { clic(ctx, el, b); },
    invalidar() { datos = null; error = ''; porOfrecer = null; },
    // Desde la Bodega: abre la ventana de ese equipo cuando cargue el mercado
    ofrecer(srvId) { porOfrecer = srvId; },
  };
})(typeof window !== 'undefined' ? window : globalThis);
