/* EN VIVO Tycoon — Tema de temporada (línea gráfica navideña y de San Valentín).
   Se carga SÍNCRONO en el <head> (justo después de js/pwa.js) para que el atributo data-tema ya esté puesto antes de la
   primera pintura (si no, la pantalla parpadearía del tema normal al navideño). No hay scripts en línea (CSP).
   - Navidad: del 1 de diciembre al 6 de enero. San Valentín ('sanvalentin'): del 7 al 14 de febrero.
     (fecha del celular; igual que js/ui.js acepta window.__ENVIVO_FECHA y ?fecha=AAAA-MM-DD).
   - ?tema=navidad o ?tema=sanvalentin lo fuerza, ?tema=normal lo apaga (sin guardar nada: es para demos y pruebas).
   - Preferencia del jugador en localStorage 'envivo_tema': 'auto' (por defecto) o 'normal' (sin decoración).
   - window.EnVivoTema = { activo() → 'navidad'|'sanvalentin'|null, enTemporada() → boolean, cual() → tema de la fecha o null,
     pref() → 'auto'|'normal', set(pref), temporadaId() }.
   Todo el diseño vive en index.html, bajo html[data-tema="..."]: fuera de temporada no cambia nada. */
(function (root) {
  'use strict';
  const KEY = 'envivo_tema';
  const COLOR_NORMAL = '#0d0f14';
  const COLORES = { navidad: '#0b1a1c', sanvalentin: '#1c0b14' };
  const q = (n) => { try { const m = new RegExp('[?&]' + n + '=([^&#]*)').exec(root.location.search); return m ? decodeURIComponent(m[1]) : null; } catch (e) { return null; } };

  function fechaHoy() {
    try {
      if (typeof root.__ENVIVO_FECHA === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(root.__ENVIVO_FECHA)) return root.__ENVIVO_FECHA;
      const f = q('fecha');
      if (f && /^\d{4}-\d{2}-\d{2}$/.test(f)) return f;
    } catch (e) { /* sigue con el reloj */ }
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  // Tema que toca por la fecha (compara mes-día como texto): Navidad 1 dic – 6 ene (Reyes); San Valentín 7 – 14 feb
  function cual() {
    const md = fechaHoy().slice(5);
    if (md >= '12-01' || md <= '01-06') return 'navidad';
    if (md >= '02-07' && md <= '02-14') return 'sanvalentin';
    return null;
  }
  function enTemporada() { return cual() !== null; }

  function pref() { try { return root.localStorage.getItem(KEY) === 'normal' ? 'normal' : 'auto'; } catch (e) { return 'auto'; } }

  function activo() {
    const url = q('tema');
    if (url === 'navidad' || url === 'sanvalentin') return url;
    if (url === 'normal') return null;
    return pref() !== 'normal' ? cual() : null;
  }

  function aplicar() {
    const t = activo();
    const el = root.document.documentElement;
    if (t) el.setAttribute('data-tema', t); else el.removeAttribute('data-tema');
    try {
      const m = root.document.querySelector('meta[name="theme-color"]');
      if (m) m.setAttribute('content', t ? COLORES[t] || COLOR_NORMAL : COLOR_NORMAL);
    } catch (e) { /* sin meta */ }
    return t;
  }

  function set(p) {
    try { if (p === 'normal') root.localStorage.setItem(KEY, 'normal'); else root.localStorage.removeItem(KEY); } catch (e) { /* sin almacenamiento: vale solo esta sesión */ }
    return aplicar();
  }

  // Clave de la temporada actual ('navidad-2026' vale del 1 dic 2026 al 6 ene 2027; 'sanvalentin-2027'): para avisos que se cierran una vez
  function temporadaId() {
    const f = fechaHoy(); const y = Number(f.slice(0, 4));
    const t = activo() || cual() || 'navidad';
    return t === 'navidad' ? 'navidad-' + (f.slice(5) <= '01-06' ? y - 1 : y) : t + '-' + y;
  }
  root.EnVivoTema = { activo, enTemporada, cual, pref, set, temporadaId };
  aplicar();
})(window);
