/* =========================================================
   EN VIVO Tycoon — Mini retos: imprevistos que se resuelven con las manos
   Pedido de dimi (24-dic-2026): "en los eventos cambiemos los imprevistos, no siempre los mismos, el cable, el micrófono;
   hagamos algo más interactivo". Cada imprevisto de aquí se puede resolver jugando un reto corto (8 a 18 segundos) o,
   como siempre, con una decisión (que lo haga alguien del equipo, o aguantar).
   - Los imprevistos se registran con Game.registrarImprevisto y traen `reto: { tipo, var }`. js/logic.js pone al menos uno
     por evento (BALANCE.incidents.maxRetos / retoSolo), nunca en el tutorial ni en un intento en línea.
   - La nota del reto (2 perfecto, 1 a medias, 0 no salió) la aplica Game.resolverReto (BALANCE.incidents.retoQ).
   - Al empezar queda guardado (Game.empezarReto): recargar la página no da otra oportunidad, pero siguen las otras opciones.
   - Textos en TEXTOS (js/datos.js) y js/lang/juego/*.js: inc.<clave>.t/.o0/.o1/.r0/.r1/.r2/.rb/.rf y reto.*
   - El reloj solo corre con la pantalla a la vista (si entra una llamada, el reto espera).
   API: window.Retos = { IMPREVISTOS, JUEGOS, nota, montar(caja, reto, { empieza, fin }), actual() }
   ========================================================= */
(function (root) {
  'use strict';
  const G = root.Game || (typeof require === 'function' ? require('./logic.js') : null);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- Los imprevistos ---------- */
  const tipoEv = (ev) => (G.EVENT_TYPES[ev.contract.type] || {});
  const delicado = (ev) => !!tipoEv(ev).sensible;                    // funeral: sin bromas
  const deporte = (ev) => !!tipoEv(ev).deporte;
  const irl = (ev) => ev.contract.type === 'irl';
  const formal = (ev) => ['misa', 'prensa'].includes(ev.contract.type);
  const conDron = (ev) => ev.equip.some((e) => (G.CATALOG[e.type] || {}).subtipo === 'dron');
  const hayCat = (ev, cat) => ev.equip.some((e) => (G.CATALOG[e.type] || {}).cat === cat);
  // Solo se corta el intercom de quien lo llevó (sin intercom salen los de js/problemas_reales.js)
  const conIntercom = (ev) => ev.equip.some((e) => { const it = G.CATALOG[e.type] || {}; return (it.cat === 'intercom' && it.subtipo !== 'radio') || /^ob_/.test(it.subtipo || ''); });
  const nCams = (ev) => ev.equip.filter((e) => (G.CATALOG[e.type] || {}).cat === 'cam').length;

  // rol = quién lo puede resolver si no lo haces tú; tv = variante del texto principal (t2) según el evento
  const IMPREVISTOS = {
    rt_mezcla: { reto: 'perillas', var: 'sonido', rol: 'sonidista', when: (ev) => !!ev.contract.audio },
    rt_luces: { reto: 'color', rol: 'shader', when: (ev) => !irl(ev) && !delicado(ev) },
    rt_enfoque: { reto: 'enfocar', rol: 'camarografo', when: () => true },
    rt_consola: { reto: 'secuencia', var: 'consola', rol: 'director', when: (ev) => hayCat(ev, 'switcher') },
    rt_intercom: { reto: 'secuencia', var: 'camaras', rol: 'director', when: (ev) => nCams(ev) >= 2 && conIntercom(ev) },
    rt_zocalos: { reto: 'parejas', rol: 'operador_graficos', when: (ev) => !irl(ev) && !delicado(ev) },
    rt_conteo: { reto: 'pulso', rol: 'director', when: (ev) => !irl(ev) },
    rt_repeticion: { reto: 'pulso', rol: 'operador_repeticion', when: (ev) => deporte(ev) },
    rt_seguir: { reto: 'seguir', rol: 'camarografo', when: (ev) => !delicado(ev) && !formal(ev), var: (ev) => (deporte(ev) ? 'deporte' : 'persona'), t2: deporte },
    rt_monitor: { reto: 'buscar', var: 'monitor', rol: 'director', when: (ev) => nCams(ev) >= 2 },
    rt_intruso: { reto: 'buscar', var: 'intruso', rol: 'coordinador_piso', when: (ev) => ev.contract.diff >= 2 && !delicado(ev) },
    rt_trolls: { reto: 'moderar', rol: 'tecnico_transmision', when: (ev) => !!ev.contract.stream && !delicado(ev) },
    rt_viento: { reto: 'equilibrio', rol: 'camarografo', when: (ev) => !!ev.contract.outdoor, var: (ev) => (conDron(ev) ? 'dron' : 'camara'), t2: conDron },
    rt_guion: { reto: 'ordenar', rol: 'productor', when: (ev) => !irl(ev) && !deporte(ev) },
    rt_perro: { reto: 'atrapar', var: 'perro', rol: 'coordinador_piso', when: (ev) => !delicado(ev) },
    rt_globos: { reto: 'atrapar', var: 'globos', rol: 'coordinador_piso', when: (ev) => !delicado(ev) && !formal(ev) && !deporte(ev) },
  };
  Object.keys(IMPREVISTOS).forEach((key) => {
    const o = IMPREVISTOS[key];
    G.registrarImprevisto(key, {
      rol: o.rol, weight: () => 4,
      when: (s, ev) => !s.intento && o.when(ev),   // nunca en un intento en línea (el servidor no los conoce)
      reto: (s, ev) => ({ tipo: o.reto, var: typeof o.var === 'function' ? o.var(ev) : o.var || '' }),
      text: (ev) => ['inc.' + key + (o.t2 && o.t2(ev) ? '.t2' : '.t')],
      ops: [
        { k: 'o0', quien: o.rol, si: { q: 1, r: 'r0' }, no: { q: -7, r: 'r1' } },
        { k: 'o1', largo: true, si: { q: -7, r: 'r2' } },
      ],
    });
  });

  /* ---------- Ayudas ---------- */
  const tx = (k, p) => { try { return G.tx('reto.' + k, p); } catch (e) { return k; } };
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const suena = (n) => { try { if (root.Sound) root.Sound.play(n); } catch (e) { /* sin sonido */ } };
  const entre = (a, b) => a + Math.random() * (b - a);
  const enteroDe = (a, b) => Math.floor(entre(a, b + 1));
  function barajar(l) { const a = l.slice(); for (let i = a.length - 1; i > 0; i--) { const j = enteroDe(0, i); const x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  // Toque inmediato con el dedo o el mouse; con teclado o lector de pantalla llega como click sin puntero
  function toca(el, fn) {
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); fn(e); });
    el.addEventListener('click', (e) => { if (e.detail === 0) fn(e); });
  }
  const nota = (p) => (p >= 0.8 ? 2 : p >= 0.45 ? 1 : 0);

  // Escena chiquita para el foco y los monitores (no es simétrica: así se nota si sale al revés)
  const mini = () => `<svg viewBox="0 0 120 72" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="120" height="72" fill="#16305c"/>
    <path d="M12 0l22 50H2zM74 0l30 50H66z" fill="#ffe9a0" opacity=".22"/><rect y="50" width="120" height="22" fill="#5b3a22"/>
    <circle cx="40" cy="26" r="8" fill="#e8b48c"/><path d="M27 56q0-20 13-20t13 20z" fill="#ff4d4d"/><path d="M51 40l13-9" stroke="#e8b48c" stroke-width="4" stroke-linecap="round"/><circle cx="66" cy="29" r="3.4" fill="#dfe5f0"/>
    <rect x="84" y="14" width="26" height="16" rx="2" fill="#ffb020"/><path d="M88 20h18M88 25h11" stroke="#3a2600" stroke-width="2"/></svg>`;
  function persona(conCredencial) {
    const piel = ['#f1c7a1', '#d99a6c', '#a86b42', '#7a4a2c'][enteroDe(0, 3)], ropa = ['#4da3ff', '#2ecc71', '#b07cff', '#ff7a59', '#8b95a8'][enteroDe(0, 4)], pelo = ['#241710', '#5a3a1c', '#c9a227', '#777'][enteroDe(0, 3)];
    return `<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M8 60q0-26 22-26t22 26z" fill="${ropa}"/><circle cx="30" cy="20" r="12" fill="${piel}"/><path d="M18 19q0-13 12-13t12 13q-6-6-12-6t-12 6z" fill="${pelo}"/>
      ${conCredencial ? '<path d="M22 35l8 12 8-12" stroke="#ffd34d" stroke-width="2.4" fill="none"/><rect x="24" y="46" width="12" height="11" rx="1.5" fill="#fff"/><path d="M26 50h8M26 53h5" stroke="#e02a2a" stroke-width="1.6"/>' : ''}</svg>`;
  }

  /* ---------- Los juegos ----------
     seg: duración; fijo: el tiempo no se acorta con la dificultad. crear(c) dibuja en c.area y devuelve
     { paso(dt, t), acaba() } — paso corre en cada cuadro; acaba() da la nota 0..1 si se termina el tiempo; c.fin(p) termina antes. */
  const JUEGOS = {
    // Tres canales de audio: cada nivel dentro de la zona verde al mismo tiempo
    perillas: { seg: 14, crear(c) {
      const tol = 9 - c.diff * 0.6;
      const ch = ['voz', 'musica', 'publico'].map((k) => {
        const gan = entre(0.75, 1.25), meta = entre(35, 75);
        let v = Math.random() < 0.5 ? entre(2, 20) : entre(82, 98);
        if (Math.abs(v * gan - meta) < 22) v = v > 50 ? 4 : 97;
        return { k, gan, meta, v: Math.round(v), f: entre(0, 6) };
      });
      c.area.innerHTML = ch.map((x, i) => `<div class="rt-canal"><b>${esc(tx('canal_' + x.k))}</b><div class="rt-vu"><span class="rt-zona" style="left:${x.meta - tol}%;width:${tol * 2}%"></span><i></i></div>
        <input type="range" min="0" max="100" value="${x.v}" data-i="${i}" aria-label="${esc(tx('canal_' + x.k))}"></div>`).join('');
      const filas = [...c.area.querySelectorAll('.rt-canal')];
      filas.forEach((f, i) => f.querySelector('input').addEventListener('input', (e) => { ch[i].v = Number(e.target.value); }));
      let junto = 0;
      const bienes = () => ch.filter((x) => Math.abs(clamp(x.v * x.gan, 0, 100) - x.meta) <= tol).length;
      return { ch, paso(dt, t) {
        ch.forEach((x, i) => {
          const base = clamp(x.v * x.gan, 0, 100), ok = Math.abs(base - x.meta) <= tol;
          const m = filas[i].querySelector('.rt-vu i'); m.style.width = clamp(base + Math.sin(t * 9 + x.f) * 1.6, 0, 100) + '%';
          filas[i].classList.toggle('ok', ok);
        });
        junto = bienes() === 3 ? junto + dt : 0;
        if (junto >= 0.7) c.fin(1);
      }, acaba: () => [0, 0.25, 0.6, 1][bienes()] };
    } },

    // Luces: igualar el color pedido con tres perillas de 5 pasos
    color: { seg: 20, crear(c) {
      let meta; do meta = [0, 0, 0].map(() => enteroDe(0, 4));
      while (new Set(meta).size === 1 || meta.reduce((a, n) => a + Math.abs(n - 2), 0) < 4); // lejos del punto de partida
      const v = [2, 2, 2];
      const css = (a) => `rgb(${a.map((n) => 25 + n * 57).join(',')})`;
      const cerca = () => 1 - v.reduce((s, x, i) => s + Math.abs(x - meta[i]), 0) / 12;
      c.area.innerHTML = `<div class="rt-luces"><div><span style="background:${css(meta)}"></span><small>${esc(tx('color_pedido'))}</small></div><div><span id="rt-mio"></span><small>${esc(tx('color_tuyo'))}</small></div></div>
        <p class="rt-num" id="rt-cerca"></p>${['#ff4d4d', '#2ecc71', '#4da3ff'].map((q, i) => `<label class="rt-luz" style="--q:${q}"><i></i><input type="range" min="0" max="4" step="1" value="2" data-i="${i}" aria-label="${['R', 'G', 'B'][i]}"></label>`).join('')}`;
      const pinta = () => { c.q('#rt-mio').style.background = css(v); c.q('#rt-cerca').textContent = tx('parecido', { n: Math.round(cerca() * 100) }); };
      c.area.querySelectorAll('input').forEach((x) => {
        x.addEventListener('input', () => { v[Number(x.dataset.i)] = Number(x.value); pinta(); });
        x.addEventListener('change', () => { if (cerca() === 1) c.fin(1); });
      });
      pinta();
      return { meta, paso() {}, acaba: () => (cerca() === 1 ? 1 : cerca() >= 0.82 ? 0.6 : 0.2) };
    } },

    // Foco: mover el anillo hasta que la imagen quede nítida y mandarla al aire (2 veces)
    enfocar: { seg: 14, crear(c) {
      const st = { metas: [enteroDe(20, 85), 0], n: 0, pts: 0, v: 0 };
      st.metas[1] = (st.metas[0] + enteroDe(30, 60)) % 90 + 5;
      c.area.innerHTML = `<div class="rt-foto">${mini()}</div><input type="range" class="rt-anillo" min="0" max="100" value="0" aria-label="${esc(tx('foco'))}"><button type="button" class="btn main rt-ya">${esc(tx('al_aire'))}</button><p class="rt-num"></p>`;
      const foto = c.q('.rt-foto svg'), an = c.q('.rt-anillo'), num = c.q('.rt-num');
      const pinta = () => { foto.style.filter = `blur(${(Math.abs(st.v - st.metas[st.n]) * 0.2).toFixed(2)}px)`; num.textContent = `${st.n + 1} / 2`; };
      an.addEventListener('input', () => { st.v = Number(an.value); pinta(); });
      toca(c.q('.rt-ya'), () => {
        if (st.n > 1) return;
        const e = Math.abs(st.v - st.metas[st.n]), p = e <= 4 ? 1 : clamp(1 - e / 28, 0, 1);
        st.pts += p / 2; suena(p >= 0.8 ? 'good' : 'bad');
        if (st.n === 1) { st.n = 2; c.fin(st.pts); return; }
        st.n = 1; pinta();
      });
      pinta(); st.paso = () => {}; st.acaba = () => st.pts; return st;
    } },

    // Memoria: se encienden los botones en orden y hay que repetirlo
    secuencia: { seg: 12, crear(c) {
      const cam = c.var === 'camaras', n = cam ? 4 : 6, largo = 4 + (c.diff >= 4 ? 1 : 0);
      const sec = []; while (sec.length < largo) { const x = enteroDe(0, n - 1); if (x !== sec[sec.length - 1]) sec.push(x); }
      const st = { sec, modo: 'mira', t: -0.5, i: 0, fallas: 0, pausa: true };
      const ic = ['⏻', '▦', '♪', '◉', '⇄', '▶'];
      c.area.innerHTML = `<p class="rt-num" aria-live="polite"></p><div class="rt-pads n${n}">${Array.from({ length: n }, (_, i) => `<button type="button" class="rt-pad p${i}" data-i="${i}" aria-label="${i + 1}">${cam ? `<small>CAM</small>${i + 1}` : ic[i]}</button>`).join('')}</div>`;
      const pads = [...c.area.querySelectorAll('.rt-pad')], msg = c.q('.rt-num');
      const aviso = () => { msg.textContent = tx(st.modo === 'mira' ? 'mira_orden' : 'repite_orden', { n: st.i, m: largo }); };
      pads.forEach((b, i) => toca(b, () => {
        if (st.modo !== 'juega') return;
        b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 180);
        if (i === sec[st.i]) { st.i++; suena('tap'); if (st.i >= largo) { st.modo = 'fin'; c.fin(st.fallas ? 0.6 : 1); return; } aviso(); return; }
        st.fallas++; suena('bad'); b.classList.add('mal'); setTimeout(() => b.classList.remove('mal'), 350);
        if (st.fallas > 1) { st.modo = 'fin'; c.fin(0.2); return; }
        st.modo = 'mira'; st.i = 0; st.t = -0.7; aviso();
      }));
      aviso();
      st.paso = (dt) => {
        st.pausa = st.modo === 'mira'; if (!st.pausa) return;
        st.t += dt;
        const k = Math.floor(st.t / 0.62), dentro = st.t >= 0 && (st.t % 0.62) < 0.42;
        pads.forEach((b, i) => b.classList.toggle('on', dentro && sec[k] === i));
        if (k >= largo) { st.modo = 'juega'; aviso(); }
      };
      st.acaba = () => (st.i / largo) * 0.5; return st;
    } },

    // Nombres cruzados: cada cartel con su persona
    parejas: { seg: 16, crear(c) {
      const G6 = [['artista', '🧑‍🎤'], ['chef', '🧑‍🍳'], ['medico', '🧑‍⚕️'], ['bombero', '🧑‍🚒'], ['astronauta', '🧑‍🚀'], ['profesor', '🧑‍🏫']];
      const l = barajar(G6).slice(0, 4), st = { ok: 0, mal: 0, sel: null };
      c.area.innerHTML = `<div class="rt-gente">${barajar(l).map((x) => `<button type="button" class="rt-per" data-k="${x[0]}">${x[1]}</button>`).join('')}</div>
        <div class="rt-carteles">${barajar(l).map((x) => `<button type="button" class="rt-cartel" data-k="${x[0]}">${esc(tx('oficio_' + x[0]))}</button>`).join('')}</div>`;
      const marca = () => c.area.querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b === st.sel));
      c.area.querySelectorAll('button').forEach((b) => toca(b, () => {
        if (b.classList.contains('ok')) return;
        const otro = st.sel && st.sel.className.includes('rt-per') !== b.className.includes('rt-per') ? st.sel : null;
        if (!otro) { st.sel = b; suena('tap'); marca(); return; }
        st.sel = null; marca();
        if (otro.dataset.k === b.dataset.k) { [otro, b].forEach((x) => x.classList.add('ok')); st.ok++; suena('good'); if (st.ok === 4) c.fin(1 - st.mal * 0.15); }
        else { st.mal++; suena('bad'); [otro, b].forEach((x) => { x.classList.add('mal'); setTimeout(() => x.classList.remove('mal'), 350); }); }
      }));
      st.paso = () => {}; st.acaba = () => clamp((st.ok - st.mal * 0.4) / 4, 0, 1) * 0.75; return st;
    } },

    // Cortar justo a tiempo: parar la aguja en la zona verde (3 veces)
    pulso: { seg: 14, crear(c) {
      const st = { n: 0, pts: 0, x: 0, fase: 0, zona: 0, ancho: 0, espera: 0 };
      c.area.innerHTML = `<div class="rt-cuenta">3</div><div class="rt-pista"><span class="rt-zona"></span><i></i></div><button type="button" class="btn main rt-ya">${esc(tx('corta'))}</button>`;
      const z = c.q('.rt-zona'), ag = c.q('.rt-pista i'), cu = c.q('.rt-cuenta');
      const nueva = () => { st.ancho = 21 - st.n * 3 - c.diff * 0.8; st.zona = entre(28, 80 - st.ancho); z.style.left = st.zona + '%'; z.style.width = st.ancho + '%'; cu.textContent = 3 - st.n; z.className = 'rt-zona'; };
      toca(c.q('.rt-ya'), () => {
        if (st.n > 2 || st.espera > 0) return;
        const d = Math.abs(st.x - (st.zona + st.ancho / 2)), p = d <= st.ancho / 2 ? 1 : d <= st.ancho ? 0.4 : 0;
        st.pts += p / 3; z.className = 'rt-zona ' + (p === 1 ? 'bien' : 'mal'); suena(p === 1 ? 'good' : 'bad'); st.espera = 0.45; st.n++;
      });
      nueva();
      st.paso = (dt) => {
        if (st.espera > 0) { st.espera -= dt; if (st.espera <= 0) { if (st.n > 2) c.fin(st.pts + 0.001); else nueva(); } return; }
        st.fase += dt * (0.55 + st.n * 0.14 + c.diff * 0.03);
        const f = st.fase % 2; st.x = (f < 1 ? f : 2 - f) * 100; ag.style.left = st.x + '%';
      };
      st.acaba = () => st.pts; return st;
    } },

    // Seguir a la persona con la cámara: arrastrar el cuadro sin perderla
    seguir: { seg: 9, fijo: true, crear(c) {
      const st = { x: 50, y: 50, cx: 50, cy: 50, dentro: 0, total: 0, a: entre(0, 6), b: entre(0, 6) };
      c.area.innerHTML = `<div class="rt-campo ${c.var === 'deporte' ? 'cancha' : 'sala'}"><span class="rt-meta">${c.var === 'deporte' ? '🏃' : '🤵'}</span><span class="rt-cuadro"><b>REC</b></span></div>`;
      const campo = c.q('.rt-campo'), meta = c.q('.rt-meta'), cua = c.q('.rt-cuadro');
      let ult = null;
      campo.addEventListener('pointerdown', (e) => { e.preventDefault(); ult = [e.clientX, e.clientY]; try { campo.setPointerCapture(e.pointerId); } catch (x) { /* nada */ } });
      campo.addEventListener('pointermove', (e) => {
        if (!ult) return;
        const r = campo.getBoundingClientRect();
        st.cx = clamp(st.cx + (e.clientX - ult[0]) / r.width * 115, 12, 88); st.cy = clamp(st.cy + (e.clientY - ult[1]) / r.height * 115, 16, 84); ult = [e.clientX, e.clientY];
      });
      ['pointerup', 'pointercancel'].forEach((n) => campo.addEventListener(n, () => { ult = null; }));
      const vel = 0.75 + c.diff * 0.07;
      st.paso = (dt, t) => {
        const k = Math.min(1, t / 1.2);
        st.x = 50 + 36 * k * Math.sin(t * vel * 1.25 + st.a * k) * Math.cos(t * vel * 0.4); st.y = 50 + 28 * k * Math.sin(t * vel * 0.95 + st.b * k);
        const ok = Math.abs(st.x - st.cx) < 13 && Math.abs(st.y - st.cy) < 19;
        if (t > 1.2) { st.total += dt; if (ok) st.dentro += dt; }
        meta.style.left = st.x + '%'; meta.style.top = st.y + '%'; cua.style.left = st.cx + '%'; cua.style.top = st.cy + '%'; cua.classList.toggle('ok', ok);
      };
      st.acaba = () => (st.total ? clamp(st.dentro / st.total / 0.85, 0, 1) : 0); return st;
    } },

    // Encontrar el distinto: un monitor mal o alguien sin credencial (3 rondas)
    buscar: { seg: 15, crear(c) {
      const st = { n: 0, mal: 0, i: 0 };
      c.area.innerHTML = '<p class="rt-num"></p><div class="rt-malla"></div>';
      const malla = c.q('.rt-malla'), fallas = barajar(['al_reves', 'color', 'torcida']);
      const ronda = () => {
        const n = [6, 9, 12][st.n]; st.i = enteroDe(0, n - 1); c.q('.rt-num').textContent = `${st.n + 1} / 3`;
        malla.innerHTML = Array.from({ length: n }, (_, i) => `<button type="button" class="rt-celda ${c.var} ${c.var === 'monitor' && i === st.i ? fallas[st.n] : ''}" aria-label="${i + 1}">${c.var === 'monitor' ? mini() : persona(i !== st.i)}</button>`).join('');
        [...malla.children].forEach((b, i) => toca(b, () => {
          if (st.n > 2) return;
          if (i !== st.i) { st.mal++; suena('bad'); b.classList.add('mal'); setTimeout(() => b.classList.remove('mal'), 300); return; }
          st.n++; suena('good'); if (st.n > 2) c.fin(1 - st.mal * 0.15); else ronda();
        }));
      };
      ronda(); st.paso = () => {}; st.acaba = () => clamp((st.n - st.mal * 0.4) / 3, 0, 1) * 0.75; return st;
    } },

    // Chat en vivo: tocar solo los mensajes de los trolls
    moderar: { seg: 13, fijo: true, crear(c) {
      const buenos = barajar([1, 2, 3, 4, 5]).map((i) => ['b', i]), malos = barajar([1, 2, 3, 4, 5]).map((i) => ['m', i]);
      const st = { cola: barajar(buenos.concat(malos)), t: 0, ok: 0, mal: 0 };
      c.area.innerHTML = '<div class="rt-chat"></div>';
      const chat = c.q('.rt-chat'), nombres = barajar(['Leo', 'Ana_22', 'Kike', 'Sol', 'Max', 'Nico7', 'Lu', 'Dani', 'Tere', 'Beto']);
      const color = ['#4da3ff', '#2ecc71', '#ffb020', '#b07cff', '#ff7a59'];
      st.paso = (dt) => {
        st.t -= dt; if (st.t > 0) return; st.t = 1.05 - c.diff * 0.03;
        const m = st.cola.shift();
        if (!m) { if (!st.cierre) { st.cierre = 1; st.t = 1.6; } else c.fin(st.acaba()); return; }
        const b = document.createElement('button'); b.type = 'button'; b.className = 'rt-msg'; b.dataset.m = m[0];
        b.innerHTML = `<b style="color:${color[st.cola.length % 5]}">${nombres[st.cola.length % 10]}</b> ${esc(tx('chat_' + m[0] + m[1]))}`;
        toca(b, () => { if (b.classList.contains('fuera') || b.classList.contains('mal')) return; if (m[0] === 'm') { st.ok++; b.classList.add('fuera'); suena('good'); } else { st.mal++; b.classList.add('mal'); suena('bad'); } });
        chat.appendChild(b); while (chat.children.length > 5) chat.removeChild(chat.firstChild);
      };
      st.acaba = () => clamp((st.ok - st.mal) / 5, 0, 1); return st;
    } },

    // Viento: mantener la cámara o el dron derechos con los dos botones
    equilibrio: { seg: 9, fijo: true, crear(c) {
      const st = { x: 0, v: 0, viento: 0, cambio: 0, izq: false, der: false, dentro: 0, total: 0 };
      c.area.innerHTML = `<div class="rt-cielo"><span class="rt-aire"></span><span class="rt-nave">${c.var === 'dron' ? '🚁' : '🎥'}</span><span class="rt-nivel"><u></u><i></i></span></div>
        <div class="rt-dos"><button type="button" class="btn" data-d="izq" aria-label="${esc(tx('izquierda'))}">◀</button><button type="button" class="btn" data-d="der" aria-label="${esc(tx('derecha'))}">▶</button></div>`;
      c.area.querySelectorAll('.rt-dos button').forEach((b) => {
        const d = b.dataset.d, pon = (v) => (e) => { if (e.cancelable && e.type === 'pointerdown') e.preventDefault(); st[d] = v; b.classList.toggle('on', v); };
        b.addEventListener('pointerdown', pon(true)); ['pointerup', 'pointerleave', 'pointercancel'].forEach((n) => b.addEventListener(n, pon(false)));
        b.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') pon(true)(e); }); b.addEventListener('keyup', pon(false));
        b.addEventListener('contextmenu', (e) => e.preventDefault());
      });
      const nave = c.q('.rt-nave'), niv = c.q('.rt-nivel i'), aire = c.q('.rt-aire');
      st.paso = (dt, t) => {
        st.cambio -= dt;
        if (st.cambio <= 0) { st.cambio = entre(0.9, 1.6); st.viento = (st.viento > 0 ? -1 : st.viento < 0 ? 1 : (Math.random() < 0.5 ? -1 : 1)) * entre(0.7, 1.1 + c.diff * 0.05); aire.textContent = (st.viento > 0 ? '›' : '‹').repeat(Math.round(Math.abs(st.viento) * 4)); aire.className = 'rt-aire ' + (st.viento > 0 ? 'der' : 'izq'); }
        st.v += (st.viento + 1.6 * st.x + (st.der ? 2.6 : 0) - (st.izq ? 2.6 : 0)) * dt; st.v *= Math.pow(0.25, dt); st.x += st.v * dt;
        if (Math.abs(st.x) > 1) { st.x = clamp(st.x, -1, 1); st.v = 0; }
        const ok = Math.abs(st.x) < 0.36; if (t > 0.8) { st.total += dt; if (ok) st.dentro += dt; }
        nave.style.transform = `translateX(${st.x * 90}px) rotate(${st.x * 38}deg)`; niv.style.left = 50 + st.x * 50 + '%'; niv.classList.toggle('ok', ok);
      };
      st.acaba = () => (st.total ? clamp(st.dentro / st.total / 0.88, 0, 1) : 0); return st;
    } },

    // Hojas del guion mezcladas: tocarlas por hora, de la primera a la última
    ordenar: { seg: 14, crear(c) {
      const n = 6 + (c.diff >= 3 ? 1 : 0) + (c.diff >= 5 ? 1 : 0), st = { i: 0, mal: 0 };
      let m = 18 * 60 + enteroDe(0, 11) * 5; const horas = Array.from({ length: n }, () => { m += enteroDe(1, 7) * 5; return m; });
      const hh = (x) => Math.floor(x / 60) + ':' + String(x % 60).padStart(2, '0');
      c.area.innerHTML = `<div class="rt-hojas">${barajar(horas).map((h) => `<button type="button" class="rt-hoja" data-h="${h}" style="--g:${enteroDe(-7, 7)}deg"><b>${hh(h)}</b><u></u><u></u><u></u></button>`).join('')}</div>`;
      st.horas = horas;
      c.area.querySelectorAll('.rt-hoja').forEach((b) => toca(b, () => {
        if (b.classList.contains('ok') || st.i >= n) return;
        if (Number(b.dataset.h) !== horas[st.i]) { st.mal++; suena('bad'); b.classList.add('mal'); setTimeout(() => b.classList.remove('mal'), 300); return; }
        b.classList.add('ok'); st.i++; suena('tap'); if (st.i === n) c.fin(1 - st.mal * 0.12);
      }));
      st.paso = () => {}; st.acaba = () => clamp((st.i - st.mal * 0.6) / n, 0, 1) * 0.75; return st;
    } },

    // Atrapar al perro que se metió (5 toques) o reventar los globos que tapan la cámara
    atrapar: { seg: 10, crear(c) {
      const globos = c.var === 'globos', n = globos ? 8 + Math.floor(c.diff / 2) : 1, meta = globos ? n : 5, st = { ok: 0, meta };
      c.area.innerHTML = `<p class="rt-num"></p><div class="rt-campo ${globos ? 'sala' : 'cancha'}">${globos ? `<div class="rt-fondo">${mini()}</div>` : ''}</div>`;
      const campo = c.q('.rt-campo'), num = c.q('.rt-num');
      const pinta = () => { num.textContent = `${st.ok} / ${meta}`; };
      const vel = globos ? 9 : 34 + c.diff * 4;
      const cosas = Array.from({ length: n }, (_, i) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'rt-cosa' + (globos ? '' : ' perro'); b.textContent = globos ? '🎈' : '🐕'; b.setAttribute('aria-label', globos ? '🎈 ' + (i + 1) : '🐕');
        const a = entre(0, 6.28), o = { b, x: globos ? 12 + (i % 4) * 25 : 50, y: globos ? 22 + Math.floor(i / 4) * 28 : 50, vx: Math.cos(a) * vel, vy: Math.sin(a) * vel };
        toca(b, () => {
          if (o.fuera || st.ok >= meta) return;
          st.ok++; suena('good'); pinta();
          if (globos) { o.fuera = true; b.classList.add('pum'); } else { o.x = o.x > 50 ? entre(12, 40) : entre(60, 88); o.y = entre(18, 82); const g = entre(0, 6.28); o.vx = Math.cos(g) * vel * 1.15; o.vy = Math.sin(g) * vel; }
          if (st.ok >= meta) c.fin(1);
        });
        campo.appendChild(b); return o;
      });
      pinta();
      st.paso = (dt) => cosas.forEach((o) => {
        if (o.fuera) return;
        o.x += o.vx * dt; o.y += o.vy * dt;
        if (o.x < 9 || o.x > 91) { o.vx = Math.abs(o.vx) * (o.x < 9 ? 1 : -1); o.x = clamp(o.x, 9, 91); }
        if (o.y < 14 || o.y > 86) { o.vy = Math.abs(o.vy) * (o.y < 14 ? 1 : -1); o.y = clamp(o.y, 14, 86); }
        o.b.style.left = o.x + '%'; o.b.style.top = o.y + '%'; if (!globos) o.b.style.setProperty('--s', o.vx > 0 ? -1 : 1);
      });
      st.acaba = () => (st.ok / meta) * 0.8; return st;
    } },
  };
  const segundos = (reto) => { const J = JUEGOS[reto.tipo]; return Math.round(J.seg * (J.fijo ? 1 : 1 - 0.05 * (clamp(reto.diff || 1, 1, 5) - 1))); };

  /* ---------- Pantalla ---------- */
  let act = null;
  function css() {
    if (document.getElementById('rt-css')) return;
    const s = document.createElement('style'); s.id = 'rt-css';
    s.textContent = `
      .btn.rt-abrir{display:flex;align-items:center;gap:10px;text-align:start;background:linear-gradient(180deg,#ffc24d,#f09a10);border-color:#ffb020;color:#2a1a00;min-height:56px}
      .btn.rt-abrir .ic{font-size:26px;line-height:1}.btn.rt-abrir small{display:block;font-weight:600;font-size:12px;color:#4a3000}
      .btn.rt-abrir[disabled]{background:var(--panel2);color:var(--muted);border-color:var(--line)}.btn.rt-abrir[disabled] small{color:var(--muted)}
      .rt-o{margin:12px 0 0;font-size:13px;color:var(--muted)}
      .rt-como{font-size:16px;line-height:1.4;margin:8px 0 12px}
      .rt-reloj{height:10px;border-radius:5px;background:var(--panel2);overflow:hidden;margin:4px 0 12px}
      .rt-reloj i{display:block;height:100%;background:linear-gradient(90deg,var(--red),var(--amber) 40%,var(--green));transform-origin:left}
      .rt-area{min-height:250px;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;touch-action:manipulation;position:relative}
      .rt-area button{touch-action:manipulation}
      .rt-area input[type=range]{width:100%;height:44px;margin:0;touch-action:none;accent-color:var(--amber);background:transparent}
      .rt-num{text-align:center;font:700 16px/1.3 var(--f-mono);margin:4px 0 8px;color:var(--amber);min-height:21px}
      .rt-sello{position:absolute;inset:0;display:grid;place-items:center;background:#0b0d12cc;border-radius:12px;font:800 30px/1.1 var(--f-head);text-align:center;z-index:5}
      .rt-sello.n2{color:var(--green)}.rt-sello.n1{color:var(--amber)}.rt-sello.n0{color:#ff7a7a}
      .rt-canal{margin:0 0 10px}.rt-canal b{font-size:14px}.rt-canal.ok b{color:var(--green)}
      .rt-vu,.rt-pista{position:relative;height:18px;border-radius:6px;background:#0b0d12;border:1px solid var(--line);overflow:hidden;margin-top:4px}
      .rt-vu i{position:absolute;inset:3px auto 3px 0;background:var(--amber);border-radius:3px}.rt-canal.ok .rt-vu i{background:var(--green)}
      .rt-zona{position:absolute;top:0;bottom:0;background:#2ecc7155;border-inline:2px solid var(--green)}
      .rt-luces{display:flex;gap:12px}.rt-luces div{flex:1;text-align:center}.rt-luces span{display:block;height:84px;border-radius:12px;border:2px solid #ffffff44}
      .rt-luz{display:flex;align-items:center;gap:10px}.rt-luz i{flex:none;width:22px;height:22px;border-radius:50%;background:var(--q)}.rt-luz input{accent-color:var(--q)!important}
      .rt-foto{border-radius:10px;overflow:hidden;border:2px solid var(--red);height:170px}.rt-foto svg{width:100%;height:100%;display:block}
      .rt-ya{min-height:60px;font-size:20px}
      .rt-pads{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.rt-pads.n4{grid-template-columns:1fr 1fr}
      .rt-pad{height:84px;border-radius:14px;border:2px solid var(--line);background:var(--panel2);color:#cfd7e6;font-size:28px;font-weight:800;opacity:.75}.rt-pad small{display:block;font-size:11px;letter-spacing:1px}
      .rt-pad.on{opacity:1;background:var(--amber);color:#2a1a00;border-color:#fff;box-shadow:0 0 22px #ffb02099}
      .rt-area .mal{border-color:var(--red)!important;background:#ff3b3b55!important}
      .rt-gente{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.rt-per{height:80px;font-size:42px;border-radius:12px;border:2px solid var(--line);background:var(--panel2);padding:0}
      .rt-carteles{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px}.rt-cartel{min-height:54px;padding:6px;border-radius:6px;border:2px solid var(--line);border-inline-start:6px solid var(--amber);background:#0d1b3e;color:#fff;font-weight:700;font-size:15px;overflow-wrap:anywhere}
      .rt-area .sel{border-color:var(--amber);box-shadow:0 0 0 2px #ffb02088}.rt-per.ok,.rt-cartel.ok{border-color:var(--green);opacity:.45}
      .rt-cuenta{text-align:center;font:800 76px/1.1 var(--f-mono);color:#fff}
      .rt-pista{height:46px;margin:8px 0 12px}.rt-pista i{position:absolute;top:0;bottom:0;width:5px;margin-left:-2px;background:#fff;box-shadow:0 0 8px #fff}.rt-zona.bien{background:var(--green)}.rt-zona.mal{background:#ff3b3baa!important}
      .rt-campo{position:relative;height:270px;border-radius:12px;overflow:hidden;border:1px solid var(--line);touch-action:none}
      .rt-campo.cancha{background:repeating-linear-gradient(90deg,#1f7a3c 0 40px,#23874380 40px 80px),#1f7a3c}.rt-campo.sala{background:radial-gradient(circle at 50% 20%,#3b2b63,#17122b)}
      .rt-meta,.rt-cuadro,.rt-cosa{position:absolute;transform:translate(-50%,-50%)}.rt-meta{font-size:38px;line-height:1;pointer-events:none}
      .rt-cuadro{width:29%;height:42%;border:3px solid #ff5252;border-radius:8px;pointer-events:none;box-shadow:0 0 0 999px #0006}.rt-cuadro.ok{border-color:var(--green)}.rt-cuadro b{font:700 10px/1 var(--f-mono);color:#fff;background:var(--red);padding:2px 4px;border-radius:3px;position:absolute;top:4px;left:4px}
      .rt-malla{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.rt-celda{padding:0;border:2px solid var(--line);border-radius:8px;background:#0b0d12;overflow:hidden;height:66px}.rt-celda svg{width:100%;height:100%;display:block}
      .rt-celda.al_reves svg{transform:scaleX(-1)}.rt-celda.color svg{filter:hue-rotate(70deg)}.rt-celda.torcida svg{transform:rotate(9deg) scale(1.25)}
      .rt-chat{display:flex;flex-direction:column;justify-content:flex-end;gap:6px;height:290px;overflow:hidden}.rt-msg{flex:none;min-height:50px;text-align:start;padding:7px 12px;border-radius:12px;border:2px solid var(--line);background:var(--panel2);color:var(--text);font-size:15px;line-height:1.25}.rt-msg.fuera{opacity:.3;text-decoration:line-through;border-color:var(--green)}
      .rt-cielo{position:relative;height:190px;border-radius:12px;overflow:hidden;background:linear-gradient(#5b86b8,#a9c6de);display:grid;place-items:center}.rt-nave{font-size:64px;line-height:1}
      .rt-aire{position:absolute;top:12px;font:800 30px/1 var(--f-mono);color:#fff;letter-spacing:4px}.rt-aire.izq{right:16px}.rt-aire.der{left:16px}
      .rt-nivel{position:absolute;left:12%;right:12%;bottom:14px;height:14px;border-radius:7px;background:#0b0d12aa}.rt-nivel u{position:absolute;left:32%;right:32%;top:0;bottom:0;background:#2ecc7199}.rt-nivel i{position:absolute;top:-4px;width:8px;height:22px;margin-left:-4px;border-radius:4px;background:#ff5252}.rt-nivel i.ok{background:#fff}
      .rt-dos{display:grid;grid-template-columns:1fr 1fr;gap:10px}.rt-dos .btn{min-height:76px;font-size:28px;touch-action:none}.rt-dos .btn.on{background:var(--amber);color:#2a1a00}
      .rt-hojas{display:grid;grid-template-columns:repeat(3,1fr);gap:14px 12px;padding:8px 4px}.rt-hoja{height:86px;background:#f6f3e8;color:#1a1d24;border:2px solid #cfc8b0;border-radius:4px;transform:rotate(var(--g));padding:8px}.rt-hoja b{font:800 20px/1 var(--f-mono);display:block;margin-bottom:8px}.rt-hoja u{display:block;height:4px;background:#c9c4b4;margin:5px 4px}.rt-hoja.ok{opacity:.25;border-color:var(--green)}
      .rt-cosa{width:64px;height:64px;padding:0;border:0;background:none;font-size:44px;line-height:64px;touch-action:none}.rt-cosa.perro{transform:translate(-50%,-50%) scaleX(var(--s,1))}.rt-cosa.pum{visibility:hidden}
      .rt-fondo svg{position:absolute;inset:0;width:100%;height:100%}`;
    document.head.appendChild(s);
  }

  // Pantalla del reto dentro de `caja`: cómo se juega → ¡Empezar! → el juego → la nota
  function montar(caja, reto, cb) {
    css();
    const J = JUEGOS[reto.tipo];
    if (!J) return false;
    act = null;
    const seg = segundos(reto);
    caja.innerHTML = `<p class="rt-como">${esc(tx('como_' + reto.tipo + (reto.var && ['intruso', 'globos'].includes(reto.var) ? '_' + reto.var : '')))}</p>
      <p class="small muted">${esc(tx('una_vez', { n: seg }))}</p><button type="button" class="btn main" data-reto="empezar">${esc(tx('empezar'))}</button>`;
    caja.querySelector('[data-reto="empezar"]').addEventListener('click', () => {
      if (cb.empieza && cb.empieza() === false) return;
      correr(caja, reto, seg, cb);
    }, { once: true });
    return true;
  }
  function correr(caja, reto, seg, cb) {
    caja.innerHTML = '<div class="rt-reloj"><i></i></div><div class="rt-area"></div>';
    const area = caja.querySelector('.rt-area'), barra = caja.querySelector('.rt-reloj i');
    const yo = { tipo: reto.tipo, var: reto.var, fin: false, t: 0 };
    const c = { area, diff: clamp(reto.diff || 1, 1, 5), var: reto.var || '', q: (s) => area.querySelector(s),
      fin(p) {
        if (yo.fin) return;
        yo.fin = true; yo.nota = nota(clamp(p, 0, 1));
        const el = document.createElement('div'); el.className = 'rt-sello n' + yo.nota; el.setAttribute('role', 'status'); el.textContent = tx('nota_' + yo.nota);
        area.appendChild(el);
        setTimeout(() => { if (act === yo && caja.isConnected) { act = null; cb.fin(yo.nota); } }, 900);
      } };
    act = yo;
    yo.juego = JUEGOS[reto.tipo].crear(c);
    let ant = null;
    const cuadro = (ms) => {
      if (yo.fin || act !== yo || !caja.isConnected) return;
      const dt = ant === null ? 0 : Math.min(0.1, (ms - ant) / 1000); ant = ms; // con la pantalla tapada no corre
      if (!yo.juego.pausa) yo.t += dt;
      yo.juego.paso(dt, yo.t);
      barra.style.transform = `scaleX(${clamp(1 - yo.t / seg, 0, 1)})`;
      if (!yo.fin && yo.t >= seg) c.fin(yo.juego.acaba());
      else requestAnimationFrame(cuadro);
    };
    requestAnimationFrame(cuadro);
  }

  const API = { IMPREVISTOS, JUEGOS, nota, segundos, montar, css, actual: () => act };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.Retos = API;
})(typeof window !== 'undefined' ? window : globalThis);
