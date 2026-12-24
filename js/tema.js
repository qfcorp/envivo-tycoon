/* EN VIVO Tycoon — Tema de temporada (línea gráfica navideña, de fin de año y de San Valentín).
   Se carga SÍNCRONO en el <head> (justo después de js/pwa.js) para que el atributo data-tema ya esté puesto antes de la
   primera pintura (si no, la pantalla parpadearía del tema normal al navideño). No hay scripts en línea (CSP).
   - Navidad: del 1 al 26 de diciembre. Fin de Año ('finanio'): del 27 de diciembre al 6 de enero (desde el 1 de enero
     el saludo pasa a "¡Feliz Año!"). San Valentín ('sanvalentin'): del 7 al 14 de febrero.
     (fecha del celular; igual que js/ui.js acepta window.__ENVIVO_FECHA y ?fecha=AAAA-MM-DD).
   - ?tema=navidad, ?tema=finanio o ?tema=sanvalentin lo fuerza, ?tema=normal lo apaga (sin guardar nada: es para demos y pruebas).
   - Preferencia del jugador en localStorage 'envivo_tema': 'auto' (por defecto) o 'normal' (sin decoración).
   - window.EnVivoTema = { activo() → 'navidad'|'finanio'|'sanvalentin'|null, enTemporada() → boolean, cual() → tema de la fecha o null,
     pref() → 'auto'|'normal', set(pref), temporadaId(), anioNuevo() → el año que se celebra, yaEsAnioNuevo() → boolean }.
   - Si la app queda abierta de un día para otro, al volver a ella se revisa la fecha otra vez.
   Todo el diseño vive en index.html, bajo html[data-tema="..."]: fuera de temporada no cambia nada. */
(function (root) {
  'use strict';
  const KEY = 'envivo_tema';
  const COLOR_NORMAL = '#0d0f14';
  const COLORES = { navidad: '#0b1a1c', finanio: '#0c0d24', sanvalentin: '#1c0b14' };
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
  // Tema que toca por la fecha (compara mes-día como texto): Navidad 1 – 26 dic; Fin de Año 27 dic – 6 ene; San Valentín 7 – 14 feb
  function cual() {
    const md = fechaHoy().slice(5);
    if (md >= '12-27' || md <= '01-06') return 'finanio';
    if (md >= '12-01') return 'navidad';
    if (md >= '02-07' && md <= '02-14') return 'sanvalentin';
    return null;
  }
  function enTemporada() { return cual() !== null; }

  function pref() { try { return root.localStorage.getItem(KEY) === 'normal' ? 'normal' : 'auto'; } catch (e) { return 'auto'; } }

  function activo() {
    const url = q('tema');
    if (url && Object.prototype.hasOwnProperty.call(COLORES, url)) return url;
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

  // Fin de Año: el año que se celebra (en diciembre, el que viene; en enero, el actual) y si ya llegó
  function yaEsAnioNuevo() { return Number(fechaHoy().slice(5, 7)) < 7; }
  function anioNuevo() { return Number(fechaHoy().slice(0, 4)) + (yaEsAnioNuevo() ? 0 : 1); }

  // Clave de la temporada actual ('navidad-2026', 'sanvalentin-2027'): para avisos que se cierran una vez.
  // Fin de Año tiene dos: 'finanio-2027' (27–31 dic) y 'finanio-2027-nuevo' (desde el 1 ene), así el "¡Feliz Año!" sale aunque se haya cerrado el primero
  function temporadaId() {
    const t = activo() || cual() || 'navidad';
    if (t === 'finanio') return 'finanio-' + anioNuevo() + (yaEsAnioNuevo() ? '-nuevo' : '');
    return t + '-' + fechaHoy().slice(0, 4);
  }
  root.EnVivoTema = { activo, enTemporada, cual, pref, set, temporadaId, anioNuevo, yaEsAnioNuevo };
  aplicar();
  // La app del celular puede quedar abierta varios días: al volver, si la fecha cambió de tema (o llegó el Año Nuevo), se
  // pone el nuevo y Inicio se vuelve a pintar (EnVivoRepintar de js/ui.js; nunca en medio de un evento en vivo)
  try {
    const clave = () => activo() + ' ' + temporadaId();
    let puesta = clave();
    root.document.addEventListener('visibilitychange', () => {
      if (root.document.hidden || clave() === puesta) return;
      puesta = clave();
      aplicar();
      if (root.EnVivoRepintar) root.EnVivoRepintar();
    });
  } catch (e) { /* sin documento */ }
})(window);
