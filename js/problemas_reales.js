/* =========================================================
   EN VIVO Tycoon — Problemas de producciones reales
   Pedido del dueño (24 dic 2026): "si no se lleva comunicación puede ser un problema, cosas así; investiga las producciones
   reales". Cada caso sale de algo que le pasó a un equipo de verdad (fuentes en docs/PROBLEMAS_REALES.md) y depende de lo
   que el jugador llevó o dejó en la bodega.

   Es una extensión: usa Game.registrarImprevisto con el mismo formato de fichas (ops) que js/logic.js.
   - Solo en la partida normal: en los intentos en línea (duelos, liga, copas) no entran, porque el validador del servidor
     repite la jugada solo con js/logic.js y las dos listas tienen que ser iguales.
   - Tampoco en los 3 primeros eventos (tutorial).
   - Textos: TEXTOS inc.real_* y real.riesgo.* en js/datos.js y en js/lang/juego/<código>.js.
   Tres se pueden resolver jugando (reto, juegos de js/retos.js; textos .rb = perfecto y .rf = no salió).
   También arma la lista "Lo que te falta llevar" de Preparar evento (ProblemasReales.riesgos, usada por js/ui.js).
   ========================================================= */
(function (root) {
  'use strict';
  const G = root.Game || (typeof require === 'function' ? require('./logic.js') : null);
  if (!G || typeof G.registrarImprevisto !== 'function') return;
  const H = G.incAyuda;

  /* ---------- Lo que hay en el evento ---------- */
  const tipo = (ev) => G.EVENT_TYPES[ev.contract.type] || {};
  const cat = (ev, c) => ev.equip.filter((e) => H.itemOf(e).cat === c);
  const sub = (ev, f) => ev.equip.some((e) => f(H.itemOf(e).subtipo || ''));
  const camaras = (ev) => H.camsOf(ev).length;
  const conOB = (ev) => sub(ev, (t) => /^ob_/.test(t));              // la unidad móvil trae intercom adentro
  const conRadios = (ev) => sub(ev, (t) => t === 'radio');
  const conIntercom = (ev) => conOB(ev) || cat(ev, 'intercom').some((e) => H.itemOf(e).subtipo !== 'radio');
  const conComunicacion = (ev) => conIntercom(ev) || conRadios(ev);
  const callado = (ev) => !!tipo(ev).sensible || ['misa', 'funeral', 'boda'].includes(ev.contract.type); // no se puede gritar
  const publicoSalta = (ev) => !!tipo(ev).deporte || ev.contract.type === 'concierto';
  const normal = (s) => !G.esIntento(s) && s.stats.events >= G.BALANCE.tutorialEvents;
  const camAzar = (s, ev) => ({ cam: H.randInt(s, 1, Math.max(1, camaras(ev))) });
  const conCam = (key) => (ev, x) => ['inc.' + key + '.t', { cam: (x && x.cam) || 1 }];
  const porTamano = (ev, base, parte) => Math.max(base, Math.round((ev.contract.pay || 0) * parte / 10) * 10);

  function problema(key, def) {
    const when = def.when;
    G.registrarImprevisto(key, Object.assign({ text: () => ['inc.' + key + '.t'] }, def, { when: (s, ev) => normal(s) && when(s, ev) }));
  }

  /* ---------- Comunicación del equipo ---------- */
  problema('real_sin_intercom', { // el director no tiene cómo hablar con las cámaras
    rol: 'director',
    weight: (s, ev) => 2 + camaras(ev) * 1.2,
    when: (s, ev) => camaras(ev) >= 2 && !conComunicacion(ev),
    setup: camAzar, text: conCam('real_sin_intercom'),
    reto: () => ({ tipo: 'secuencia', var: 'camaras' }), // memorizar el orden de las cámaras (js/retos.js)
    ops: [
      { k: 'o0', p: 0.6, si: { q: -1, r: 'r0' }, no: { q: -7, r: 'r1', sigue: 'real_al_aire' } },
      { k: 'o1', quien: 'runner', si: { q: -2, r: 'r2' }, no: { q: -6, r: 'r3' } },
      { k: 'o2', si: { q: (s, ev) => (callado(ev) ? -9 : -4), r: (s, ev) => (callado(ev) ? 'r5' : 'r4'), fama: (s, ev) => (callado(ev) ? -1 : 0) } },
      { k: 'o3', largo: true, si: { q: -6, r: 'r6' } },
    ],
  });
  problema('real_al_aire', { // sin aviso de "estás al aire", el camarógrafo se mueve
    rol: 'camarografo',
    weight: () => 2,
    when: (s, ev) => camaras(ev) >= 2 && !conComunicacion(ev),
    setup: camAzar, text: conCam('real_al_aire'),
    reto: () => ({ tipo: 'pulso', var: '' }), // cortar a tiempo
    ops: [
      { k: 'o0', quien: 'director', si: { q: 0, r: 'r0' }, no: { q: -5, r: 'r1' } },
      { k: 'o1', p: 0.65, si: { q: 1, r: 'r2' }, no: { q: -6, r: 'r3' } },
      { k: 'o2', largo: true, si: { q: -4, r: 'r4' } },
    ],
  });
  problema('real_intercom_mudo', { // el sistema de comunicación se cae a mitad del evento
    rol: 'director',
    weight: () => 1.6,
    when: (s, ev) => camaras(ev) >= 2 && conIntercom(ev),
    ops: [
      { k: 'o0', solo: (s, ev) => conRadios(ev), falta: 'need.radios', si: { q: 1, r: 'r0' } },
      { k: 'o1', p: 0.7, si: { q: -1, r: 'r1' }, no: { q: -6, r: 'r2' } },
      { k: 'o2', quien: 'sonidista', si: { q: 0, r: 'r3' }, no: { q: -6, r: 'r4' } },
      { k: 'o3', solo: (s, ev) => ev.contract.stream && !callado(ev), si: { q: -3, r: 'r5' } },
      { k: 'o4', largo: true, si: { q: -5, r: 'r6' } },
    ],
  });
  problema('real_cabina_muda', { // el partido sale sin relatores
    rol: 'sonidista',
    weight: () => 2,
    when: (s, ev) => !!tipo(ev).deporte && ev.contract.stream && ev.contract.audio,
    ops: [
      { k: 'o0', solo: (s, ev) => cat(ev, 'mics').length > 0, falta: 'need.mics', p: 0.75, si: { q: 2, r: 'r0' }, no: { q: -3, r: 'r1' } },
      { k: 'o1', si: { q: -3, r: 'r2' } },
      { k: 'o2', quien: 'sonidista', si: { q: 1, r: 'r3' }, no: { q: -7, r: 'r4' } },
    ],
  });

  /* ---------- Video inalámbrico ---------- */
  problema('real_humedad', { // la humedad y el frío cortan el transmisor
    rol: 'tecnico_transmision',
    weight: () => 4,
    when: (s, ev) => ev.contract.outdoor && cat(ev, 'wireless').length > 0,
    setup: camAzar, text: conCam('real_humedad'),
    ops: [
      { k: 'o0', gasta: 'cable', si: { q: -1, r: 'r0' } },
      { k: 'o1', solo: (s, ev) => cat(ev, 'rain').length > 0, falta: 'need.rain', p: 0.75, si: { q: 1, r: 'r1' }, no: { q: -5, r: 'r2' } },
      { k: 'o2', quien: 'tecnico_transmision', si: { q: 0, r: 'r3' }, no: { q: -6, r: 'r4', desg: { cat: 'wireless', n: 10 } } },
      { k: 'o3', largo: true, si: { q: -5, r: 'r5' } },
    ],
  });
  problema('real_frecuencias', { // micrófonos y video inalámbrico pelean por la misma frecuencia
    rol: 'sonidista',
    weight: () => 3,
    when: (s, ev) => ev.contract.audio && cat(ev, 'wireless').length > 0 && cat(ev, 'mics').length > 0,
    ops: [
      { k: 'o0', quien: 'sonidista', si: { q: 2, r: 'r0' }, no: { q: -5, r: 'r1' } },
      { k: 'o1', p: 0.6, si: { q: 0, r: 'r2' }, no: { q: -4, r: 'r3' } },
      { k: 'o2', solo: (s, ev) => sub(ev, (t) => t === 'dinamico'), falta: 'need.mic_cable', si: { q: 0, r: 'r4' } },
      { k: 'o3', largo: true, si: { q: -6, r: 'r5' } },
    ],
  });

  /* ---------- Transmisión y red ---------- */
  problema('real_pc_congelada', { // se congela la computadora que manda la señal
    rol: 'tecnico_transmision',
    weight: () => 2.5,
    when: (s, ev) => ev.contract.stream && cat(ev, 'encoder').length > 0,
    ops: [
      { k: 'o0', solo: (s, ev) => cat(ev, 'encoder').length >= 2, falta: 'need.encoder2', si: { q: 1, r: 'r0' } },
      { k: 'o1', p: 0.6, si: { q: -3, r: 'r1' }, no: { q: -10, r: 'r2', sigue: 'chat_enojado' } },
      { k: 'o2', quien: 'tecnico_transmision', si: { q: -1, r: 'r3' }, no: { q: -8, r: 'r4' } },
      { k: 'o3', largo: true, si: { q: -6, r: 'r5' } },
    ],
  });
  problema('real_router', { // el local cambió el router y los equipos se quedaron sin red
    rol: 'tecnico_transmision',
    weight: () => 2.5,
    when: (s, ev) => ev.contract.stream && ev.contract.type !== 'irl' && ev.contract.diff >= 2,
    ops: [
      { k: 'o0', solo: (s, ev) => cat(ev, 'internet').length > 0, falta: 'need.internet', costo: 30, si: { q: 0, r: 'r0' } },
      { k: 'o1', quien: 'tecnico_transmision', si: { q: 1, r: 'r1' }, no: { q: -7, r: 'r2' } },
      { k: 'o2', p: 0.5, si: { q: -2, r: 'r3' }, no: { q: -8, r: 'r4' } },
    ],
  });

  /* ---------- Producción ---------- */
  problema('real_hora', { // adelantaron el evento una hora y nadie avisó
    rol: 'productor',
    weight: () => 2.5,
    when: (s, ev) => !tipo(ev).sensible && ev.contract.diff >= 2 && ev.contract.type !== 'irl',
    ops: [
      { k: 'o0', si: { q: (s, ev) => (camaras(ev) >= 3 ? -5 : -3), r: 'r0' } },
      { k: 'o1', costo: (s, ev) => porTamano(ev, 50, 0.05), si: { q: -1, r: 'r1' } },
      { k: 'o2', quien: 'productor', si: { q: 1, r: 'r2' }, no: { q: -6, r: 'r3', fama: -1 } },
      { k: 'o3', solo: (s, ev) => ev.contract.stream, p: 0.7, si: { q: -1, r: 'r4' }, no: { q: -5, r: 'r5' } },
    ],
  });
  problema('real_tribuna', { // la gente salta, la tribuna tiembla y el zoom vibra
    rol: 'camarografo',
    weight: () => 2.5,
    when: (s, ev) => publicoSalta(ev),
    setup: camAzar, text: conCam('real_tribuna'),
    reto: () => ({ tipo: 'equilibrio', var: 'camara' }), // sostener la cámara firme
    ops: [
      { k: 'o0', si: { q: -2, r: 'r0' } },
      { k: 'o1', quien: 'camarografo', si: { q: 2, r: 'r1' }, no: { q: -5, r: 'r2' } },
      { k: 'o2', solo: (s, ev) => camaras(ev) >= 2, falta: 'need.dos_camaras', p: 0.7, si: { q: 1, r: 'r3' }, no: { q: -4, r: 'r4' } },
    ],
  });
  problema('real_sin_comer', { // montaje desde la madrugada y nadie pensó en la comida
    rol: 'productor',
    weight: () => 2,
    when: (s, ev) => ev.contract.diff >= 3 && ev.staff.length >= 4,
    ops: [
      { k: 'o0', costo: (s, ev) => Math.max(30, ev.staff.length * 8), si: { q: 1, r: 'r0' } },
      { k: 'o1', quien: 'coordinador_piso', si: { q: 0, r: 'r1' }, no: { q: -4, r: 'r2' } },
      { k: 'o2', largo: true, si: { q: -5, r: 'r3' } },
    ],
  });

  /* ---------- "Lo que te falta llevar" (Preparar evento) ----------
     Avisa solo de lo que de verdad cambia un problema del evento. Devuelve [{ k, mal }]: k = texto real.riesgo.<k>;
     mal = true si es lo más grave. "tiene" dice si el jugador ya lo tiene en la bodega (solo falta marcarlo). */
  function riesgos(s, contract, staff, equip) {
    if (!s || !contract || !equip.length || !normal(s)) return [];
    const ev = { contract, staff, equip: G.conDentro(s, equip, staff) }; // lo que la unidad móvil trae adentro también va
    const enBodega = (f) => s.equip.some((e) => !equip.some((x) => x.id === e.id) && f(H.itemOf(e)));
    const out = [];
    const pon = (k, c, mal) => out.push({ k, mal: !!mal, tiene: enBodega((it) => it.cat === c) });
    if (camaras(ev) >= 2 && !conComunicacion(ev)) pon('comunicacion', 'intercom', true);
    if (contract.stream && !cat(ev, 'internet').length && !sub(ev, (t) => /bonding/.test(t))) pon('internet', 'internet');
    if (contract.type !== 'irl' && !cat(ev, 'power').length) pon('energia', 'power');
    if (contract.outdoor && !cat(ev, 'rain').length) pon('lluvia', 'rain');
    return out;
  }

  const API = { riesgos, conComunicacion, CLAVES: Object.keys(G.INCIDENTS).filter((k) => /^real_/.test(k)) };
  root.ProblemasReales = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
