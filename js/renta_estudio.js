/* =========================================================
   EN VIVO Tycoon — Tu estudio (pedido de Dimitry, 24 dic 2026)
   Un juego paralelo: un estudio con equipos PROPIOS (cámaras, luces, grúas, pantalla verde, pantallas LED...), aparte de los
   que compras para tus eventos. Empiezas grabando podcasts y creces hasta que las grandes cadenas hacen ahí su noticiero.
   Ver docs/RENTA_ESTUDIO.md.
   - Equipos: 9 líneas (LINEAS) que se mejoran por niveles. No están en Game.CATALOG: no ocupan bodega, no van a eventos ni al
     mercado, no se gastan y no cuentan para el tamaño del local.
   - Etapas: cada estrella de un cliente suma prestigio; con prestigio subes de etapa, llegan clientes más grandes, puedes comprar
     niveles más altos y tienes más sets (grabaciones a la vez).
   - Cada cliente pide algo para el fondo: el jugador elige (pared, escenografía, pantalla verde o LED). Acertar da más estrellas.
   - Problemas de estudio (sombras en el croma, rayas en la pantalla LED...): se resuelven con un mini reto de js/retos.js, pagando
     a un técnico o dejándolo así.
   - Lo único compartido con el resto del juego es el dinero (y un poco de fama con 5 estrellas).
   - Todo local, sin servidor. Estado: s.renta (ver estado()). El azar sale de un hash propio: no gasta tiradas de s.seed.
   - Los intentos en línea (s.intento) nunca lo usan ni lo cambian.
   API: window.RentaEstudio = { acceso, clic, tira, abrir, cerrar, estado, desbloqueado, etapa, plan, aceptar, rechazar, cancelar,
     mejorar, precio, resolver, cupos, LINEAS, TIPOS, ETAPAS, PROBLEMAS, AJUSTE, TRAD, t }
   ========================================================= */
(function (root) {
  'use strict';
  const ID = 'renta_estudio', PREF = 'renta.';
  const G = root.Game || (typeof require === 'function' ? require('./logic.js') : null);
  if (!G || typeof G.registrarExtension !== 'function') return;

  /* ---------- Números para ajustar ---------- */
  const AJUSTE = {
    nivelLocal: 1,              // se abre con la Oficina (0 garaje, 1 oficina, 2 estudio, 3 centro de producción)
    pedidosMax: 3, vence: [3, 5],
    probPedido: 0.6, probEstrella: 0.07,   // pedidos nuevos por día: 60 % + 7 % por cada estrella de tu promedio
    probFacil: 0.7,             // de los pedidos nuevos, cuántos son seguro de los que ya puedes hacer
    porNivel: 0.06, nivelMax: 5,   // cada nivel de más sobre lo pedido suma 6 % al pago (hasta 5 niveles)
    fondoMalo: 0.85,            // con un fondo que no era, el cliente paga menos
    propina: 0.1,               // con 5 estrellas
    famaCada: 5,                // con 5 estrellas +1 de fama, como mucho una vez cada 5 días
    probProblema: 0.35,         // por día de grabación (uno a la vez)
    tecnico: [0.25, 20],        // pagar a un técnico: 25 % de lo que paga el cliente por día, mínimo $20
    premioReto: 0.1,            // resolverlo perfecto: +10 % de lo que paga por día (se cobra al terminar la grabación)
  };
  // Etapas del estudio: prestigio (estrellas juntadas) para llegar y sets que se pueden usar a la vez
  const ETAPAS = [{ pide: 0, sets: 1 }, { pide: 15, sets: 1 }, { pide: 50, sets: 2 }, { pide: 110, sets: 2 }, { pide: 200, sets: 3 }];
  /* Equipos del estudio: p = precio de cada nivel (0 = viene con el estudio). El nivel n se puede comprar desde la etapa n-1 */
  const LINEAS = {
    cam: { ic: '🎥', p: [0, 700, 2600, 8000, 20000] },
    luces: { ic: '💡', p: [0, 500, 1800, 5500, 12000] },
    audio: { ic: '🎙️', p: [0, 450, 1500, 4500, 10000] },
    set: { ic: '🛋️', p: [250, 1100, 4000, 10000] },
    croma: { ic: '🟩', p: [300, 1600, 8500] },
    led: { ic: '🖥️', p: [900, 4500, 15000] },
    control: { ic: '🎛️', p: [400, 1500, 5000, 13000] },
    prompter: { ic: '📜', p: [350, 1900, 6500] },
    grua: { ic: '🏗️', p: [600, 3000, 9000] },
  };
  const LS = Object.keys(LINEAS);
  /* Fondos: linea que hace falta (pared: ninguna) */
  const FONDOS = { pared: null, set: 'set', croma: 'croma', led: 'led' };
  /* Grabaciones. e = etapa desde la que llegan, pago por día, req: { linea: nivel }, fondo: [el que mejor queda, los que también sirven] */
  const TIPOS = {
    podcast: { ic: '🎙️', e: 1, pago: 60, dias: [1, 1], req: { cam: 1, audio: 1, luces: 1 }, fondo: ['set', 'pared'], cli: ['Sin Filtro', 'La Sobremesa', 'Mentes en Vivo', 'Café y Fútbol'] },
    fotos: { ic: '📸', e: 1, pago: 50, dias: [1, 1], req: { cam: 1, luces: 1 }, fondo: ['pared', 'croma'], cli: ['Zapatería Don Lucho', 'Joyas Amaranta', 'Dulces Mamá Rosa', 'Moda Quilla'] },
    casting: { ic: '🎭', e: 1, pago: 55, dias: [1, 1], req: { cam: 1, audio: 1 }, fondo: ['pared', 'set'], cli: ['Agencia Telón', 'Teatro La Ronda', 'Rostros Casting'] },
    curso: { ic: '🎓', e: 1, pago: 75, dias: [2, 3], req: { cam: 1, audio: 1, luces: 1, prompter: 1 }, fondo: ['croma', 'led'], cli: ['Academia Punto Alto', 'Chef Marcela', 'Yoga Raíces', 'Profe Andrade'] },
    entrevista: { ic: '💬', e: 2, pago: 130, dias: [1, 2], req: { cam: 2, luces: 2, audio: 1, set: 1 }, fondo: ['set', 'led'], cli: ['Revista Mirador', 'Radio Colibrí', 'Canal Barrio'] },
    stream: { ic: '🎮', e: 2, pago: 125, dias: [1, 2], req: { cam: 1, audio: 2, control: 1, croma: 1 }, fondo: ['croma', 'led'], cli: ['Clan Los Pumas', 'NinaGG', 'Torneo Pixel'] },
    videoclip: { ic: '🎸', e: 3, pago: 300, dias: [1, 2], req: { cam: 3, luces: 3, led: 1, grua: 1 }, fondo: ['led', 'croma'], cli: ['Banda Los Faroles', 'DJ Marea', 'Lucía Vera', 'Grupo Chagra'] },
    comercial: { ic: '🛍️', e: 3, pago: 310, dias: [1, 2], req: { cam: 3, luces: 3, croma: 2, audio: 2 }, fondo: ['croma', 'led'], cli: ['Café Andino', 'Helados Nevado', 'Autos Sierra', 'Banco Horizonte'] },
    programa: { ic: '📺', e: 3, pago: 290, dias: [2, 3], req: { cam: 2, audio: 2, set: 2, control: 2, luces: 2 }, fondo: ['set', 'led'], cli: ['Mañanas Contigo', 'La Cancha Grande', 'Noche de Talentos'] },
    clima: { ic: '⛅', e: 4, pago: 480, dias: [3, 5], req: { cam: 3, luces: 3, croma: 3, prompter: 2, control: 2 }, fondo: ['croma', 'led'], cli: ['Canal Barrio', 'Tele Cumbre', 'Radio Colibrí TV'] },
    concurso: { ic: '🏆', e: 4, pago: 650, dias: [2, 3], req: { cam: 4, luces: 4, set: 3, led: 2, grua: 2, control: 3 }, fondo: ['led', 'set'], cli: ['Noche de Talentos', 'Gana Ya', 'La Gran Rueda'] },
    noticiero_local: { ic: '📰', e: 4, pago: 600, dias: [4, 6], req: { cam: 4, luces: 3, audio: 3, set: 3, control: 3, prompter: 2 }, fondo: ['set', 'led'], cli: ['Tele Cumbre', 'Canal Barrio', 'Noticias del Valle'] },
    noticiero: { ic: '🌎', e: 5, pago: 1200, dias: [7, 10], req: { cam: 5, luces: 4, audio: 4, set: 4, led: 3, control: 4, prompter: 3 }, fondo: ['led', 'set'], cli: ['Cadena Continental', 'Red Mundo', 'TeleAmérica Uno'] },
    elecciones: { ic: '🗳️', e: 5, pago: 1400, dias: [2, 3], req: { cam: 5, luces: 5, audio: 4, croma: 3, led: 3, grua: 3, control: 4 }, fondo: ['led', 'croma'], cli: ['Cadena Continental', 'Red Mundo', 'TeleAmérica Uno'] },
  };
  /* Problemas de estudio: linea que tiene que usar la grabación (o tipos) y el mini reto de js/retos.js que los arregla */
  const HABLAN = ['entrevista', 'programa', 'noticiero_local', 'noticiero', 'elecciones'];
  const PROBLEMAS = {
    sombras: { ic: '🟩', reto: 'color', si: (a) => a.fondo === 'croma' },
    rayas: { ic: '🖥️', reto: 'enfocar', si: (a) => a.fondo === 'led' },
    zumbido: { ic: '🎙️', reto: 'perillas', var: 'sonido', si: (a) => !!TIPOS[a.tipo].req.audio },
    guion: { ic: '📜', reto: 'ordenar', si: (a) => !!TIPOS[a.tipo].req.prompter },
    intercom: { ic: '🎧', reto: 'secuencia', var: 'camaras', si: (a) => !!TIPOS[a.tipo].req.control },
    tablero: { ic: '🎛️', reto: 'secuencia', var: 'consola', si: (a) => (TIPOS[a.tipo].req.control || 0) >= 2 },
    grua: { ic: '🏗️', reto: 'seguir', var: 'persona', si: (a) => !!TIPOS[a.tipo].req.grua },
    nombres: { ic: '🪪', reto: 'parejas', si: (a) => HABLAN.includes(a.tipo) },
    master: { ic: '⏱️', reto: 'pulso', si: (a) => ['clima', 'noticiero_local', 'noticiero', 'elecciones'].includes(a.tipo) },
  };

  /* ---------- Textos (español primero; 9 idiomas más) ---------- */
  const TRAD = {};
  TRAD.es = {
    titulo: 'Tu estudio', cerrar: 'Cerrar', volver: 'Volver',
    intro: 'Tu estudio tiene sus propios equipos, aparte de los de tus eventos. Los clientes vienen a grabar y te pagan.',
    'tab.grabar': 'Clientes', 'tab.equipos': 'Equipos',
    acc_pedidos: 'Clientes que quieren grabar: {n}', acc_grabando: 'Grabando ahora: {n}', acc_nada: 'Hoy no hay pedidos. Pasa el día y llegarán más.', acc_problema: '¡Hay un problema en una grabación!',
    acc_cerrado: 'Se abre con la Oficina: personas y equipos {n} de {m}',
    etapa: 'Etapa {n} de {m}', faltan: 'Te faltan {n} estrellas para la etapa {e}', faltan_nota: 'Cada cliente te deja de 1 a 5 estrellas. Los de etapas anteriores suman menos.', tope: 'Llegaste a la etapa más alta.',
    sube_trae: 'En la siguiente etapa llegan: {lista}',
    'et.1': 'Rincón de podcast', 'et.2': 'Estudio de contenido', 'et.3': 'Estudio comercial', 'et.4': 'Estudio de televisión', 'et.5': 'Casa de noticieros',
    ganado: 'Ganado', hechas: 'Grabaciones', promedio: 'Opinión', sin_opinion: 'Sin opiniones',
    en_estudio: 'Grabando en tu estudio', pedidos: 'Quieren grabar', sets: 'Sets libres: {n} de {m}', sin_pedidos: 'Todavía no hay pedidos. Mañana puede llegar un cliente nuevo.',
    dias: 'Días: {n}', vence: 'Vence en (días): {n}', vence_hoy: 'Último día para aceptar', queda: 'Días que faltan: {n}',
    listo: 'Tu estudio tiene todo lo que pide', falta_n: 'Te falta mejorar: {lista}', ver: 'Ver pedido', no_gracias: 'No, gracias',
    cancelar: 'Cancelar', cancelar_q: '¿Cancelar esta grabación? No cobras y baja tu opinión.', cancelar_si: 'Sí, cancelar',
    lleno: 'Tus sets están ocupados. Espera a que termine una grabación.',
    necesita: 'Lo que necesita', pide_nivel: 'Pide nivel {n}', tienes_nivel: 'Tienes nivel {n}', no_tienes: 'Todavía no tienes', de_mas: 'Mejor de lo que pide: paga más',
    fondo: '¿Qué ponemos de fondo?', fondo_pide: 'El cliente dice:', fondo_elige: 'Elige un fondo para poder grabar.', fondo_falta: 'No lo tienes',
    'fo.pared': 'Pared lisa', 'fo.set': 'Escenografía', 'fo.croma': 'Pantalla verde', 'fo.led': 'Pantalla LED',
    te_paga: 'Te paga', grabar: 'Grabar', fondo_r2: '¡Fondo perfecto! {cliente} ya graba en tu estudio.', fondo_r1: 'El fondo sirve. {cliente} ya graba en tu estudio.', fondo_r0: 'No era el fondo que quería {cliente}: paga menos.', rechazada: 'Pedido rechazado.', cancelada: 'Grabación cancelada.', falta_msg: 'Te falta mejorar equipos para este pedido.', no_existe: 'Ese pedido ya no está.',
    eq_intro: 'Estos equipos son solo del estudio: no van a eventos, no ocupan bodega y no se gastan.',
    nivel: 'Nivel {n} de {m}', sin_eq: 'No tienes', sigue: 'Sigue: {item}', comprar: 'Comprar {m}', mejorar: 'Mejorar {m}', al_maximo: 'Ya tienes lo mejor', pide_etapa: 'Se abre en la etapa {n}', falta_dinero: 'Te faltan {m}', comprado: 'Listo: ya tienes {item}.',
    problema: '¡Problema en el set!', atender: 'Resolver', pr_que: '¿Qué haces?', pr_yo: '¡Resolverlo tú!', pr_yo_d: 'Reto rápido. Perfecto: +{m} y una estrella más.', pr_usado: 'Ya usaste tu intento.', pr_tec: 'Llamar a un técnico: {m}', pr_tec_d: 'Lo arregla sin que se note.', pr_nada: 'Dejarlo así', pr_nada_d: 'El cliente lo nota: una estrella menos.',
    pr_fin2: '¡Perfecto! El cliente quedó feliz: +{m} y una estrella más.', pr_fin1: 'Lo resolviste a medias. La grabación sigue.', pr_fin0: 'No salió. El cliente lo notó: una estrella menos.', pr_fintec: 'El técnico lo arregló. La grabación sigue.', pr_finnada: 'La grabación sigue, pero el cliente lo notó.', seguir: 'Seguir', sin_dinero_tec: 'No te alcanza para el técnico.',
    'pr.sombras.t': 'Sombras en la pantalla verde', 'pr.sombras.d': 'La luz no está pareja y se ven sombras y arrugas: el fondo falso sale con manchas. Hay que igualar las luces.',
    'pr.rayas.t': 'Rayas en la pantalla LED', 'pr.rayas.d': 'La cámara capta rayas que se mueven en la pantalla de atrás. Se arregla con el foco justo.',
    'pr.zumbido.t': 'Un zumbido en los micrófonos', 'pr.zumbido.d': 'Los equipos del set ensucian el sonido inalámbrico. Hay que nivelar la consola.',
    'pr.guion.t': 'El teleprompter está desordenado', 'pr.guion.d': 'Las hojas del guion se cargaron mezcladas y el presentador está por salir. Ordénalas.',
    'pr.intercom.t': 'El intercom se quedó mudo', 'pr.intercom.d': 'Las cámaras no escuchan al director. Hay que avisarles con luces cuál sale al aire, en orden.',
    'pr.tablero.t': 'La consola de control se reinició', 'pr.tablero.d': 'Se fue la luz un segundo. Hay que encender todo otra vez en el orden correcto.',
    'pr.grua.t': 'La grúa perdió a la presentadora', 'pr.grua.d': 'Faltaba peso atrás y la grúa se movió sola. Vuelve a encuadrarla.',
    'pr.nombres.t': 'Los nombres salieron cambiados', 'pr.nombres.d': 'Los carteles no corresponden a los invitados. Pon a cada persona el suyo.',
    'pr.master.t': 'La cadena está por darte el pase', 'pr.master.d': 'La señal entra en segundos. Hay que cortar justo a tiempo.',
    log_abre: '¡Tu estudio está listo! Tiene cámara, micrófono y luz propios para grabar podcasts: míralo en Inicio.',
    log_cambio: 'Tu estudio ahora tiene equipos propios. Los de tus eventos ya no se usan ahí.',
    log_acepta: '{cliente} graba en tu estudio ({tipo}): cobrarás {monto}.',
    log_fin: '{cliente} terminó de grabar en tu estudio ({tipo}): te pagó {monto}. Estrellas: {n} de 5.',
    log_etapa: '¡Tu estudio subió de etapa! Ahora es: {etapa}.', log_problema: 'Problema en tu estudio con {cliente}. Resuélvelo antes de pasar el día.', log_nadie: 'Nadie resolvió el problema de {cliente}: el cliente lo notó.',
    'tp.podcast': 'Podcast', 'tp.fotos': 'Fotos de producto', 'tp.casting': 'Casting', 'tp.curso': 'Curso en línea', 'tp.entrevista': 'Entrevista', 'tp.stream': 'Stream de videojuegos',
    'tp.videoclip': 'Videoclip', 'tp.comercial': 'Comercial', 'tp.programa': 'Programa de entrevistas', 'tp.clima': 'El clima', 'tp.concurso': 'Programa de concursos', 'tp.noticiero_local': 'Noticiero local', 'tp.noticiero': 'Noticiero de una gran cadena', 'tp.elecciones': 'Especial de elecciones',
    'q.podcast': '«Queremos sentirnos como en la sala de la casa».', 'q.fotos': '«Que nada distraiga: solo se tiene que ver el producto».', 'q.casting': '«Fondo simple, por favor: solo miramos al actor».', 'q.curso': '«Quiero que mis diapositivas se vean detrás de mí».',
    'q.entrevista': '«Dos sillones, una mesa y un ambiente elegante».', 'q.stream': '«Quiero aparecer dentro del videojuego».', 'q.videoclip': '«Luces y video gigante moviéndose con la música».', 'q.comercial': '«Que parezca que estamos en la playa».',
    'q.programa': '«Necesitamos sala, plantas y un lugar para la banda».', 'q.clima': '«Voy a señalar el mapa que ponen ustedes en computadora».', 'q.concurso': '«El puntaje tiene que verse enorme atrás de los concursantes».', 'q.noticiero_local': '«Queremos una mesa de noticias con nuestro logo».',
    'q.noticiero': '«Video en vivo de nuestros corresponsales detrás de los presentadores».', 'q.elecciones': '«Resultados gigantes que cambian en vivo a espaldas del panel».',
    'l.cam': 'Cámaras', 'l.luces': 'Luces', 'l.audio': 'Sonido', 'l.set': 'Escenografía', 'l.croma': 'Pantalla verde', 'l.led': 'Pantallas LED', 'l.control': 'Sala de control', 'l.prompter': 'Teleprompter', 'l.grua': 'Grúas',
    'd.cam': 'Graban todo. Las grandes cadenas piden cámaras robóticas.', 'd.luces': 'Buena luz quita sombras y hace que todo se vea caro.', 'd.audio': 'Si no se escucha bien, nadie se queda a mirar.', 'd.set': 'Muebles y mesas: el lugar que ve la gente en casa.',
    'd.croma': 'El verde se cambia por cualquier fondo: el clima se hace así.', 'd.led': 'Video real detrás de la gente, sin trucos de computadora.', 'd.control': 'Donde el director elige qué cámara sale.', 'd.prompter': 'El presentador lee el texto mirando a la cámara.', 'd.grua': 'Tomas desde arriba que vuelan por el set.',
    'i.cam.1': 'Cámara compacta con trípode', 'i.cam.2': 'Dos cámaras con buen lente', 'i.cam.3': 'Tres cámaras de cine', 'i.cam.4': 'Cámaras de estudio con ruedas', 'i.cam.5': 'Cámaras robóticas de noticiero',
    'i.luces.1': 'Aro de luz', 'i.luces.2': 'Dos luces suaves', 'i.luces.3': 'Paneles LED de colores', 'i.luces.4': 'Parrilla de luces en el techo', 'i.luces.5': 'Parrilla motorizada con consola de luces',
    'i.audio.1': 'Micrófono de podcast', 'i.audio.2': 'Cuatro micrófonos y consola', 'i.audio.3': 'Micrófonos de solapa inalámbricos', 'i.audio.4': 'Paredes a prueba de ruido', 'i.audio.5': 'Consola digital de televisión',
    'i.set.1': 'Mesa y sillones', 'i.set.2': 'Sala completa con plantas', 'i.set.3': 'Mesa de noticias', 'i.set.4': 'Mesa curva con luces y logo',
    'i.croma.1': 'Tela verde', 'i.croma.2': 'Pared verde sin esquinas', 'i.croma.3': 'Set virtual en 3D',
    'i.led.1': 'Televisor gigante', 'i.led.2': 'Pared de pantallas', 'i.led.3': 'Muro LED curvo y piso LED',
    'i.control.1': 'Computadora con programa de cortes', 'i.control.2': 'Switcher y monitores', 'i.control.3': 'Sala de control con intercom', 'i.control.4': 'Control central con respaldo de energía',
    'i.prompter.1': 'Tableta con el guion', 'i.prompter.2': 'Teleprompter en cada cámara', 'i.prompter.3': 'Guion conectado a la redacción',
    'i.grua.1': 'Riel deslizante', 'i.grua.2': 'Grúa con contrapeso', 'i.grua.3': 'Grúa telescópica gigante',
    nota_pago: 'Si no era el fondo que quería, paga menos. Con 5 estrellas deja propina.', pr_yo_d5: 'Reto rápido. Perfecto: +{m}.', pr_fin2_5: '¡Perfecto! El cliente quedó feliz: +{m}.',
  };
  TRAD.en = {
    titulo: 'Your studio',
    cerrar: 'Close',
    volver: 'Back',
    intro: 'Your studio has its own gear, separate from your event gear. Clients come to record and pay you.',
    'tab.grabar': 'Clients',
    'tab.equipos': 'Gear',
    acc_pedidos: 'Clients who want to record: {n}',
    acc_grabando: 'Recording now: {n}',
    acc_nada: 'No requests today. Pass the day and more will come.',
    acc_problema: 'There’s a problem in a recording!',
    acc_cerrado: 'Unlocks with the Office: people and gear {n} of {m}',
    etapa: 'Stage {n} of {m}',
    faltan: 'You need {n} more stars for stage {e}',
    faltan_nota: 'Each client leaves 1 to 5 stars. Clients from earlier stages count less.',
    tope: 'You reached the highest stage.',
    sube_trae: 'The next stage brings: {lista}',
    'et.1': 'Podcast corner',
    'et.2': 'Content studio',
    'et.3': 'Commercial studio',
    'et.4': 'TV studio',
    'et.5': 'News house',
    ganado: 'Earned',
    hechas: 'Recordings',
    promedio: 'Reviews',
    sin_opinion: 'No reviews',
    en_estudio: 'Recording in your studio',
    pedidos: 'Want to record',
    sets: 'Free sets: {n} of {m}',
    sin_pedidos: 'No requests yet. A new client may show up tomorrow.',
    dias: 'Days: {n}',
    vence: 'Expires in (days): {n}',
    vence_hoy: 'Last day to accept',
    queda: 'Days left: {n}',
    listo: 'Your studio has everything they need',
    falta_n: 'You need to upgrade: {lista}',
    ver: 'View',
    no_gracias: 'No, thanks',
    cancelar: 'Cancel',
    cancelar_q: 'Cancel this recording? You won’t get paid and your rating drops.',
    cancelar_si: 'Yes, cancel',
    lleno: 'Your sets are busy. Wait for a recording to end.',
    necesita: 'What the client needs',
    pide_nivel: 'Needs level {n}',
    tienes_nivel: 'You have level {n}',
    no_tienes: 'You don’t have it yet',
    de_mas: 'Better than asked: pays more',
    fondo: 'What goes in the background?',
    fondo_pide: 'The client says:',
    fondo_elige: 'Pick a background to record.',
    fondo_falta: 'You don’t have it',
    'fo.pared': 'Plain wall',
    'fo.set': 'Set',
    'fo.croma': 'Green screen',
    'fo.led': 'LED screen',
    te_paga: 'Pays you',
    grabar: 'Record',
    fondo_r2: 'Perfect background! {cliente} is now recording in your studio.',
    fondo_r1: 'The background works. {cliente} is now recording in your studio.',
    fondo_r0: 'Not the background {cliente} wanted: pays less.',
    rechazada: 'Request declined.',
    cancelada: 'Recording canceled.',
    falta_msg: 'You need better gear for this request.',
    no_existe: 'That request is gone.',
    eq_intro: 'This gear is only for the studio: it doesn’t go to events, takes no storage and never wears out.',
    nivel: 'Level {n} of {m}',
    sin_eq: 'You don’t have it',
    sigue: 'Next: {item}',
    comprar: 'Buy {m}',
    mejorar: 'Upgrade {m}',
    al_maximo: 'You have the best',
    pide_etapa: 'Unlocks at stage {n}',
    falta_dinero: 'You’re {m} short',
    comprado: 'Done: you now have {item}.',
    problema: 'Trouble on set!',
    atender: 'Fix it',
    pr_que: 'What do you do?',
    pr_yo: 'Fix it yourself!',
    pr_yo_d: 'Quick challenge. Perfect: +{m} and one extra star.',
    pr_usado: 'You already used your try.',
    pr_tec: 'Call a technician: {m}',
    pr_tec_d: 'Fixes it without anyone noticing.',
    pr_nada: 'Leave it',
    pr_nada_d: 'The client notices: one star less.',
    pr_fin2: 'Perfect! The client is happy: +{m} and one extra star.',
    pr_fin1: 'You half fixed it. The recording goes on.',
    pr_fin0: 'It didn’t work. The client noticed: one star less.',
    pr_fintec: 'The technician fixed it. The recording goes on.',
    pr_finnada: 'The recording goes on, but the client noticed.',
    seguir: 'Continue',
    sin_dinero_tec: 'You can’t afford the technician.',
    'pr.sombras.t': 'Shadows on the green screen',
    'pr.sombras.d': 'The light is uneven, with shadows and creases: the fake background comes out blotchy. Even out the lights.',
    'pr.rayas.t': 'Stripes on the LED screen',
    'pr.rayas.d': 'The camera picks up moving stripes on the back screen. Fix it with the right focus.',
    'pr.zumbido.t': 'A buzz in the microphones',
    'pr.zumbido.d': 'Gear on the set is spoiling the wireless sound. Balance the audio console.',
    'pr.guion.t': 'The teleprompter is out of order',
    'pr.guion.d': 'The script pages were loaded mixed up and the host is about to go on. Sort them.',
    'pr.intercom.t': 'The intercom went silent',
    'pr.intercom.d': 'The cameras can’t hear the director. Use lights to show which one goes live, in order.',
    'pr.tablero.t': 'The control desk restarted',
    'pr.tablero.d': 'The power cut out for a second. Turn everything back on in the right order.',
    'pr.grua.t': 'The crane lost the host',
    'pr.grua.d': 'It needed more weight at the back and the crane moved by itself. Frame the shot again.',
    'pr.nombres.t': 'The names got mixed up',
    'pr.nombres.d': 'The name tags don’t match the guests. Give each person the right one.',
    'pr.master.t': 'The network is about to go to you',
    'pr.master.d': 'The signal comes in within seconds. Switch right on time.',
    log_abre: 'Your studio is ready! It has its own camera, microphone and light to record podcasts: check it on Home.',
    log_cambio: 'Your studio now has its own gear. Your event gear is no longer used there.',
    log_acepta: '{cliente} is recording in your studio ({tipo}): you’ll get {monto}.',
    log_fin: '{cliente} finished recording in your studio ({tipo}): paid you {monto}. Stars: {n} of 5.',
    log_etapa: 'Your studio moved up a stage! Now it’s: {etapa}.',
    log_problema: 'Problem in your studio with {cliente}. Fix it before passing the day.',
    log_nadie: 'Nobody fixed {cliente}’s problem: the client noticed.',
    'tp.podcast': 'Podcast',
    'tp.fotos': 'Product photos',
    'tp.casting': 'Casting',
    'tp.curso': 'Online course',
    'tp.entrevista': 'Interview',
    'tp.stream': 'Game stream',
    'tp.videoclip': 'Music video',
    'tp.comercial': 'Commercial',
    'tp.programa': 'Talk show',
    'tp.clima': 'Weather forecast',
    'tp.concurso': 'Game show',
    'tp.noticiero_local': 'Local news',
    'tp.noticiero': 'Big network news',
    'tp.elecciones': 'Election special',
    'q.podcast': '“We want to feel like we’re in our living room at home.”',
    'q.fotos': '“Nothing distracting: only the product should be seen.”',
    'q.casting': '“Simple background, please: we’re only looking at the actor.”',
    'q.curso': '“I want my slides to show behind me.”',
    'q.entrevista': '“Two armchairs, a table and an elegant feel.”',
    'q.stream': '“I want to appear inside the video game.”',
    'q.videoclip': '“Lights and giant video moving with the music.”',
    'q.comercial': '“Make it look like we’re on the beach.”',
    'q.programa': '“We need a lounge, plants and a spot for the band.”',
    'q.clima': '“I’ll be pointing at the map you add by computer.”',
    'q.concurso': '“The score has to look huge behind the contestants.”',
    'q.noticiero_local': '“We want a news desk with our logo.”',
    'q.noticiero': '“Live video from our reporters behind the anchors.”',
    'q.elecciones': '“Giant results changing live behind the panel.”',
    'l.cam': 'Cameras',
    'l.luces': 'Lights',
    'l.audio': 'Sound',
    'l.set': 'Set',
    'l.croma': 'Green screen',
    'l.led': 'LED screens',
    'l.control': 'Control room',
    'l.prompter': 'Teleprompter',
    'l.grua': 'Cranes',
    'd.cam': 'They record everything. Big networks ask for robotic cameras.',
    'd.luces': 'Good light removes shadows and makes everything look expensive.',
    'd.audio': 'If people can’t hear well, nobody stays to watch.',
    'd.set': 'Furniture and desks: the place viewers see at home.',
    'd.croma': 'Green gets swapped for any background: that’s how the weather is done.',
    'd.led': 'Real video behind people, with no computer tricks.',
    'd.control': 'Where the director picks which camera goes out.',
    'd.prompter': 'The host reads the text while looking at the camera.',
    'd.grua': 'Shots from above that fly across the set.',
    'i.cam.1': 'Compact camera with tripod',
    'i.cam.2': 'Two cameras with good lenses',
    'i.cam.3': 'Three cinema cameras',
    'i.cam.4': 'Studio cameras on wheels',
    'i.cam.5': 'Robotic newsroom cameras',
    'i.luces.1': 'Ring light',
    'i.luces.2': 'Two soft lights',
    'i.luces.3': 'Color LED panels',
    'i.luces.4': 'Ceiling lighting grid',
    'i.luces.5': 'Motorized grid with lighting desk',
    'i.audio.1': 'Podcast microphone',
    'i.audio.2': 'Four microphones and mixer',
    'i.audio.3': 'Wireless lapel mics',
    'i.audio.4': 'Soundproof walls',
    'i.audio.5': 'Digital TV audio console',
    'i.set.1': 'Table and armchairs',
    'i.set.2': 'Full living room with plants',
    'i.set.3': 'News desk',
    'i.set.4': 'Curved desk with lights and logo',
    'i.croma.1': 'Green cloth',
    'i.croma.2': 'Seamless green wall',
    'i.croma.3': '3D virtual set',
    'i.led.1': 'Giant TV',
    'i.led.2': 'Video wall',
    'i.led.3': 'Curved LED wall and LED floor',
    'i.control.1': 'Computer with switching software',
    'i.control.2': 'Switcher and monitors',
    'i.control.3': 'Control room with intercom',
    'i.control.4': 'Master control with backup power',
    'i.prompter.1': 'Tablet with the script',
    'i.prompter.2': 'Teleprompter on every camera',
    'i.prompter.3': 'Script linked to the newsroom',
    'i.grua.1': 'Camera slider',
    'i.grua.2': 'Counterweight crane',
    'i.grua.3': 'Giant telescopic crane',
    nota_pago: 'Wrong background: they pay less. With 5 stars they leave a tip.', pr_yo_d5: 'Quick challenge. Perfect: +{m}.', pr_fin2_5: 'Perfect! The client is happy: +{m}.',
  };
  TRAD['pt-BR'] = {
    titulo: 'Seu estúdio',
    cerrar: 'Fechar',
    volver: 'Voltar',
    intro: 'Seu estúdio tem equipamentos próprios, separados dos de eventos. Os clientes vêm gravar e te pagam.',
    'tab.grabar': 'Clientes',
    'tab.equipos': 'Equipamentos',
    acc_pedidos: 'Clientes querendo gravar: {n}',
    acc_grabando: 'Gravando agora: {n}',
    acc_nada: 'Sem pedidos hoje. Passe o dia e chegarão mais.',
    acc_problema: 'Há um problema em uma gravação!',
    acc_cerrado: 'Abre com o Escritório: pessoas e equipamentos {n} de {m}',
    etapa: 'Fase {n} de {m}',
    faltan: 'Faltam {n} estrelas para a fase {e}',
    faltan_nota: 'Cada cliente deixa de 1 a 5 estrelas. Os de etapas anteriores contam menos.',
    tope: 'Você chegou à fase mais alta.',
    sube_trae: 'Na próxima fase chegam: {lista}',
    'et.1': 'Cantinho de podcast',
    'et.2': 'Estúdio de conteúdo',
    'et.3': 'Estúdio comercial',
    'et.4': 'Estúdio de TV',
    'et.5': 'Casa de telejornais',
    ganado: 'Ganho',
    hechas: 'Gravações',
    promedio: 'Opinião',
    sin_opinion: 'Sem opiniões',
    en_estudio: 'Gravando no seu estúdio',
    pedidos: 'Querem gravar',
    sets: 'Sets livres: {n} de {m}',
    sin_pedidos: 'Ainda não há pedidos. Amanhã pode chegar um cliente novo.',
    dias: 'Dias: {n}',
    vence: 'Vence em (dias): {n}',
    vence_hoy: 'Último dia para aceitar',
    queda: 'Dias restantes: {n}',
    listo: 'Seu estúdio tem tudo o que o cliente pede',
    falta_n: 'Falta melhorar: {lista}',
    ver: 'Ver pedido',
    no_gracias: 'Não, valeu',
    cancelar: 'Cancelar',
    cancelar_q: 'Cancelar esta gravação? Você não recebe e sua avaliação cai.',
    cancelar_si: 'Sim, cancelar',
    lleno: 'Seus sets estão ocupados. Espere uma gravação terminar.',
    necesita: 'O que o cliente precisa',
    pide_nivel: 'Pede nível {n}',
    tienes_nivel: 'Você tem nível {n}',
    no_tienes: 'Você ainda não tem',
    de_mas: 'Melhor que o pedido: paga mais',
    fondo: 'O que colocamos no fundo?',
    fondo_pide: 'O cliente diz:',
    fondo_elige: 'Escolha um fundo para gravar.',
    fondo_falta: 'Você não tem',
    'fo.pared': 'Parede lisa',
    'fo.set': 'Cenário',
    'fo.croma': 'Tela verde',
    'fo.led': 'Tela de LED',
    te_paga: 'Te paga',
    grabar: 'Gravar',
    fondo_r2: 'Fundo perfeito! {cliente} já está gravando no seu estúdio.',
    fondo_r1: 'O fundo serve. {cliente} já está gravando no seu estúdio.',
    fondo_r0: 'Não era o fundo que {cliente} queria: paga menos.',
    rechazada: 'Pedido recusado.',
    cancelada: 'Gravação cancelada.',
    falta_msg: 'Falta melhorar equipamentos para este pedido.',
    no_existe: 'Esse pedido não existe mais.',
    eq_intro: 'Estes equipamentos são só do estúdio: não vão a eventos, não ocupam depósito e não se gastam.',
    nivel: 'Nível {n} de {m}',
    sin_eq: 'Você não tem',
    sigue: 'Próximo: {item}',
    comprar: 'Comprar {m}',
    mejorar: 'Melhorar {m}',
    al_maximo: 'Você já tem o melhor',
    pide_etapa: 'Abre na fase {n}',
    falta_dinero: 'Faltam {m}',
    comprado: 'Pronto: você já tem {item}.',
    problema: 'Problema no set!',
    atender: 'Resolver',
    pr_que: 'O que você faz?',
    pr_yo: 'Resolva você!',
    pr_yo_d: 'Desafio rápido. Perfeito: +{m} e uma estrela a mais.',
    pr_usado: 'Você já usou sua tentativa.',
    pr_tec: 'Chamar um técnico: {m}',
    pr_tec_d: 'Conserta sem ninguém notar.',
    pr_nada: 'Deixar assim',
    pr_nada_d: 'O cliente percebe: uma estrela a menos.',
    pr_fin2: 'Perfeito! O cliente ficou feliz: +{m} e uma estrela a mais.',
    pr_fin1: 'Você resolveu pela metade. A gravação continua.',
    pr_fin0: 'Não deu certo. O cliente percebeu: uma estrela a menos.',
    pr_fintec: 'O técnico consertou. A gravação continua.',
    pr_finnada: 'A gravação continua, mas o cliente percebeu.',
    seguir: 'Seguir',
    sin_dinero_tec: 'Não dá para pagar o técnico.',
    'pr.sombras.t': 'Sombras na tela verde',
    'pr.sombras.d': 'A luz está desigual, com sombras e dobras: o fundo falso sai manchado. É preciso igualar as luzes.',
    'pr.rayas.t': 'Listras na tela de LED',
    'pr.rayas.d': 'A câmera pega listras que se mexem na tela de trás. Resolve com o foco certo.',
    'pr.zumbido.t': 'Um zumbido nos microfones',
    'pr.zumbido.d': 'Os aparelhos do set sujam o som sem fio. É preciso ajustar a mesa de som.',
    'pr.guion.t': 'O teleprompter está bagunçado',
    'pr.guion.d': 'As folhas do roteiro foram carregadas misturadas e vão entrar no ar. Coloque em ordem.',
    'pr.intercom.t': 'O intercomunicador ficou mudo',
    'pr.intercom.d': 'As câmeras não ouvem o diretor. Avise com luzes qual vai ao ar, na ordem.',
    'pr.tablero.t': 'A mesa de controle reiniciou',
    'pr.tablero.d': 'A energia caiu um segundo. É preciso ligar tudo de novo na ordem certa.',
    'pr.grua.t': 'A grua perdeu a apresentadora',
    'pr.grua.d': 'Faltava peso atrás e a grua se mexeu sozinha. Enquadre de novo.',
    'pr.nombres.t': 'Os nomes saíram trocados',
    'pr.nombres.d': 'Os nomes na tela não batem com os convidados. Dê a cada pessoa o seu.',
    'pr.master.t': 'A rede vai passar a vez para você',
    'pr.master.d': 'O sinal entra em segundos. Corte na hora certa.',
    log_abre: 'Seu estúdio está pronto! Tem câmera, microfone e luz próprios para gravar podcasts: veja no Início.',
    log_cambio: 'Agora seu estúdio tem equipamentos próprios. Os de eventos não são mais usados lá.',
    log_acepta: '{cliente} está gravando no seu estúdio ({tipo}): você vai receber {monto}.',
    log_fin: '{cliente} terminou de gravar no seu estúdio ({tipo}): pagou {monto}. Estrelas: {n} de 5.',
    log_etapa: 'Seu estúdio subiu de fase! Agora é: {etapa}.',
    log_problema: 'Problema no seu estúdio com {cliente}. Resolva antes de passar o dia.',
    log_nadie: 'Ninguém resolveu o problema de {cliente}: o cliente percebeu.',
    'tp.podcast': 'Podcast',
    'tp.fotos': 'Fotos de produto',
    'tp.casting': 'Casting',
    'tp.curso': 'Curso online',
    'tp.entrevista': 'Entrevista',
    'tp.stream': 'Stream de games',
    'tp.videoclip': 'Videoclipe',
    'tp.comercial': 'Comercial',
    'tp.programa': 'Programa de entrevistas',
    'tp.clima': 'Previsão do tempo',
    'tp.concurso': 'Programa de auditório',
    'tp.noticiero_local': 'Telejornal local',
    'tp.noticiero': 'Telejornal de grande rede',
    'tp.elecciones': 'Especial de eleições',
    'q.podcast': '“Queremos nos sentir como na sala de casa.”',
    'q.fotos': '“Nada que distraia: só o produto deve aparecer.”',
    'q.casting': '“Fundo simples, por favor: só queremos ver quem atua.”',
    'q.curso': '“Quero que meus slides apareçam atrás de mim.”',
    'q.entrevista': '“Duas poltronas, uma mesa e um ambiente elegante.”',
    'q.stream': '“Quero aparecer dentro do videogame.”',
    'q.videoclip': '“Luzes e vídeo gigante se mexendo com a música.”',
    'q.comercial': '“Que pareça que estamos na praia.”',
    'q.programa': '“Precisamos de sala, plantas e um lugar para a banda.”',
    'q.clima': '“Vou apontar para o mapa que vocês colocam pelo computador.”',
    'q.concurso': '“O placar tem que aparecer enorme atrás dos participantes.”',
    'q.noticiero_local': '“Queremos uma bancada de notícias com nosso logo.”',
    'q.noticiero': '“Vídeo ao vivo dos nossos correspondentes atrás dos apresentadores.”',
    'q.elecciones': '“Resultados gigantes mudando ao vivo atrás da bancada.”',
    'l.cam': 'Câmeras',
    'l.luces': 'Luzes',
    'l.audio': 'Som',
    'l.set': 'Cenário',
    'l.croma': 'Tela verde',
    'l.led': 'Telas de LED',
    'l.control': 'Sala de controle',
    'l.prompter': 'Teleprompter',
    'l.grua': 'Gruas',
    'd.cam': 'Gravam tudo. As grandes redes pedem câmeras robóticas.',
    'd.luces': 'Uma boa luz tira sombras e faz tudo parecer caro.',
    'd.audio': 'Se não dá para ouvir bem, ninguém fica assistindo.',
    'd.set': 'Móveis e mesas: o lugar que o público vê em casa.',
    'd.croma': 'O verde vira qualquer fundo: é assim que se faz a previsão do tempo.',
    'd.led': 'Vídeo de verdade atrás das pessoas, sem truques de computador.',
    'd.control': 'Onde o diretor escolhe qual câmera vai ao ar.',
    'd.prompter': 'Quem apresenta lê o texto olhando para a câmera.',
    'd.grua': 'Tomadas de cima que voam pelo set.',
    'i.cam.1': 'Câmera compacta com tripé',
    'i.cam.2': 'Duas câmeras com boas lentes',
    'i.cam.3': 'Três câmeras de cinema',
    'i.cam.4': 'Câmeras de estúdio com rodas',
    'i.cam.5': 'Câmeras robóticas de telejornal',
    'i.luces.1': 'Anel de luz',
    'i.luces.2': 'Duas luzes suaves',
    'i.luces.3': 'Painéis de LED coloridos',
    'i.luces.4': 'Grid de luzes no teto',
    'i.luces.5': 'Grid motorizado com mesa de luz',
    'i.audio.1': 'Microfone de podcast',
    'i.audio.2': 'Quatro microfones e mesa de som',
    'i.audio.3': 'Microfones de lapela sem fio',
    'i.audio.4': 'Paredes à prova de som',
    'i.audio.5': 'Mesa de som digital de TV',
    'i.set.1': 'Mesa e poltronas',
    'i.set.2': 'Sala completa com plantas',
    'i.set.3': 'Bancada de notícias',
    'i.set.4': 'Bancada curva com luzes e logo',
    'i.croma.1': 'Tecido verde',
    'i.croma.2': 'Parede verde sem quinas',
    'i.croma.3': 'Cenário virtual em 3D',
    'i.led.1': 'TV gigante',
    'i.led.2': 'Parede de telas',
    'i.led.3': 'Painel de LED curvo e piso de LED',
    'i.control.1': 'Computador com programa de cortes',
    'i.control.2': 'Mesa de corte e monitores',
    'i.control.3': 'Sala de controle com intercomunicador',
    'i.control.4': 'Controle central com energia reserva',
    'i.prompter.1': 'Tablet com o roteiro',
    'i.prompter.2': 'Teleprompter em cada câmera',
    'i.prompter.3': 'Roteiro ligado à redação',
    'i.grua.1': 'Trilho deslizante',
    'i.grua.2': 'Grua com contrapeso',
    'i.grua.3': 'Grua telescópica gigante',
    nota_pago: 'Se não era o fundo que ele queria, paga menos. Com 5 estrelas, deixa gorjeta.', pr_yo_d5: 'Desafio rápido. Perfeito: +{m}.', pr_fin2_5: 'Perfeito! O cliente ficou feliz: +{m}.',
  };
  TRAD.fr = {
    titulo: 'Ton studio',
    cerrar: 'Fermer',
    volver: 'Retour',
    intro: 'Ton studio a son propre matériel, à part de celui des événements. Les clients viennent tourner et te paient.',
    'tab.grabar': 'Clients',
    'tab.equipos': 'Matériel',
    acc_pedidos: 'Clients qui veulent tourner : {n}',
    acc_grabando: 'Tournages en cours : {n}',
    acc_nada: 'Pas de demande aujourd’hui. Passe la journée, il en viendra.',
    acc_problema: 'Il y a un problème sur un tournage !',
    acc_cerrado: 'S’ouvre avec le Bureau : personnes et matériel {n} sur {m}',
    etapa: 'Étape {n} sur {m}',
    faltan: 'Il te manque {n} étoiles pour l’étape {e}',
    faltan_nota: 'Chaque client laisse de 1 à 5 étoiles. Ceux des étapes précédentes comptent moins.',
    tope: 'Tu as atteint la plus haute étape.',
    sube_trae: 'À l’étape suivante arrivent : {lista}',
    'et.1': 'Coin podcast',
    'et.2': 'Studio de contenu',
    'et.3': 'Studio commercial',
    'et.4': 'Studio de télévision',
    'et.5': 'Maison des JT',
    ganado: 'Gagné',
    hechas: 'Tournages',
    promedio: 'Avis',
    sin_opinion: 'Aucun avis',
    en_estudio: 'En tournage chez toi',
    pedidos: 'Veulent tourner',
    sets: 'Plateaux libres : {n} sur {m}',
    sin_pedidos: 'Pas encore de demandes. Un nouveau client peut venir demain.',
    dias: 'Jours : {n}',
    vence: 'Expire dans (jours) : {n}',
    vence_hoy: 'Dernier jour pour accepter',
    queda: 'Jours restants : {n}',
    listo: 'Ton studio a tout ce qu’il demande',
    falta_n: 'À améliorer : {lista}',
    ver: 'Voir',
    no_gracias: 'Non, merci',
    cancelar: 'Annuler',
    cancelar_q: 'Annuler ce tournage ? Tu n’es pas payé et ta note baisse.',
    cancelar_si: 'Oui, annuler',
    lleno: 'Tes plateaux sont occupés. Attends la fin d’un tournage.',
    necesita: 'Ce qu’il faut au client',
    pide_nivel: 'Demande le niveau {n}',
    tienes_nivel: 'Tu as le niveau {n}',
    no_tienes: 'Tu ne l’as pas encore',
    de_mas: 'Mieux que demandé : paie plus',
    fondo: 'Quel fond on met ?',
    fondo_pide: 'Le client dit :',
    fondo_elige: 'Choisis un fond pour tourner.',
    fondo_falta: 'Tu ne l’as pas',
    'fo.pared': 'Mur uni',
    'fo.set': 'Décor',
    'fo.croma': 'Fond vert',
    'fo.led': 'Écran LED',
    te_paga: 'Te paie',
    grabar: 'Tourner',
    fondo_r2: 'Fond parfait ! {cliente} tourne déjà dans ton studio.',
    fondo_r1: 'Le fond convient. {cliente} tourne déjà dans ton studio.',
    fondo_r0: 'Ce n’était pas le fond voulu par {cliente} : paie moins.',
    rechazada: 'Demande refusée.',
    cancelada: 'Tournage annulé.',
    falta_msg: 'Il te faut un meilleur matériel pour cette demande.',
    no_existe: 'Cette demande n’existe plus.',
    eq_intro: 'Ce matériel sert seulement au studio : il ne va pas aux événements, ne prend pas de place au stock et ne s’use pas.',
    nivel: 'Niveau {n} sur {m}',
    sin_eq: 'Tu n’en as pas',
    sigue: 'Ensuite : {item}',
    comprar: 'Acheter {m}',
    mejorar: 'Améliorer {m}',
    al_maximo: 'Tu as déjà le meilleur',
    pide_etapa: 'S’ouvre à l’étape {n}',
    falta_dinero: 'Il te manque {m}',
    comprado: 'C’est fait : tu as maintenant {item}.',
    problema: 'Problème sur le plateau !',
    atender: 'Régler',
    pr_que: 'Tu fais quoi ?',
    pr_yo: 'Règle-le toi-même !',
    pr_yo_d: 'Défi rapide. Parfait : +{m} et une étoile en plus.',
    pr_usado: 'Tu as déjà utilisé ton essai.',
    pr_tec: 'Appeler un technicien : {m}',
    pr_tec_d: 'Il répare sans que ça se voie.',
    pr_nada: 'Laisser ainsi',
    pr_nada_d: 'Le client le remarque : une étoile en moins.',
    pr_fin2: 'Parfait ! Le client est ravi : +{m} et une étoile en plus.',
    pr_fin1: 'Tu as réglé ça à moitié. Le tournage continue.',
    pr_fin0: 'Raté. Le client l’a remarqué : une étoile en moins.',
    pr_fintec: 'Le technicien a réparé. Le tournage continue.',
    pr_finnada: 'Le tournage continue, mais le client l’a remarqué.',
    seguir: 'Suite',
    sin_dinero_tec: 'Pas assez d’argent pour le technicien.',
    'pr.sombras.t': 'Des ombres sur le fond vert',
    'pr.sombras.d': 'La lumière est inégale, avec des ombres et des plis : le faux fond sort avec des taches. Il faut équilibrer les lumières.',
    'pr.rayas.t': 'Des rayures sur l’écran LED',
    'pr.rayas.d': 'La caméra capte des rayures qui bougent sur l’écran du fond. Ça se règle avec la bonne mise au point.',
    'pr.zumbido.t': 'Un bourdonnement dans les micros',
    'pr.zumbido.d': 'Les appareils du plateau brouillent le son sans fil. Il faut régler la console audio.',
    'pr.guion.t': 'Le prompteur est en désordre',
    'pr.guion.d': 'Les pages du script sont mélangées et on va prendre l’antenne. Remets-les en ordre.',
    'pr.intercom.t': 'L’intercom est muet',
    'pr.intercom.d': 'Les caméras n’entendent plus le réalisateur. Indique avec des voyants laquelle passe à l’antenne, dans l’ordre.',
    'pr.tablero.t': 'La console de régie a redémarré',
    'pr.tablero.d': 'Le courant a sauté une seconde. Il faut tout rallumer dans le bon ordre.',
    'pr.grua.t': 'La grue a perdu l’animatrice',
    'pr.grua.d': 'Il manquait du poids à l’arrière et la grue a bougé toute seule. Recadre.',
    'pr.nombres.t': 'Les noms sont inversés',
    'pr.nombres.d': 'Les noms affichés ne vont pas avec les invités. Rends à chacun le sien.',
    'pr.master.t': 'La chaîne va te passer l’antenne',
    'pr.master.d': 'Le signal arrive dans quelques secondes. Coupe pile à temps.',
    log_abre: 'Ton studio est prêt ! Il a sa caméra, son micro et sa lumière pour tourner des podcasts : va voir dans Accueil.',
    log_cambio: 'Ton studio a maintenant son propre matériel. Celui des événements n’y sert plus.',
    log_acepta: '{cliente} tourne dans ton studio ({tipo}) : tu toucheras {monto}.',
    log_fin: '{cliente} a fini de tourner dans ton studio ({tipo}) et t’a payé {monto}. Étoiles : {n} sur 5.',
    log_etapa: 'Ton studio passe à l’étape suivante ! C’est maintenant : {etapa}.',
    log_problema: 'Problème dans ton studio avec {cliente}. Règle-le avant de passer la journée.',
    log_nadie: 'Personne n’a réglé le problème de {cliente} : le client l’a remarqué.',
    'tp.podcast': 'Podcast',
    'tp.fotos': 'Photos de produit',
    'tp.casting': 'Casting',
    'tp.curso': 'Cours en ligne',
    'tp.entrevista': 'Interview',
    'tp.stream': 'Stream de jeux vidéo',
    'tp.videoclip': 'Clip musical',
    'tp.comercial': 'Publicité',
    'tp.programa': 'Talk-show',
    'tp.clima': 'La météo',
    'tp.concurso': 'Jeu télévisé',
    'tp.noticiero_local': 'JT local',
    'tp.noticiero': 'JT d’une grande chaîne',
    'tp.elecciones': 'Spéciale élections',
    'q.podcast': '« On veut se sentir comme dans le salon à la maison. »',
    'q.fotos': '« Que rien ne distraie : on ne doit voir que le produit. »',
    'q.casting': '« Un fond simple, s’il te plaît : on ne regarde que le jeu. »',
    'q.curso': '« Je veux qu’on voie mes diapos derrière moi. »',
    'q.entrevista': '« Deux fauteuils, une table et une ambiance élégante. »',
    'q.stream': '« Je veux apparaître dans le jeu vidéo. »',
    'q.videoclip': '« Des lumières et une vidéo géante qui bougent avec la musique. »',
    'q.comercial': '« Qu’on ait l’impression d’être à la plage. »',
    'q.programa': '« Il nous faut un salon, des plantes et une place pour le groupe. »',
    'q.clima': '« Je vais montrer la carte que vous ajoutez par ordinateur. »',
    'q.concurso': '« Le score doit s’afficher en énorme derrière les candidats. »',
    'q.noticiero_local': '« On veut une table de JT avec notre logo. »',
    'q.noticiero': '« Nos correspondants en direct, en vidéo, derrière les présentateurs. »',
    'q.elecciones': '« Des résultats géants qui changent en direct derrière les invités. »',
    'l.cam': 'Caméras',
    'l.luces': 'Lumières',
    'l.audio': 'Son',
    'l.set': 'Décor',
    'l.croma': 'Fond vert',
    'l.led': 'Écrans LED',
    'l.control': 'Régie',
    'l.prompter': 'Prompteur',
    'l.grua': 'Grues',
    'd.cam': 'Elles filment tout. Les grandes chaînes demandent des caméras robotisées.',
    'd.luces': 'Un bon éclairage enlève les ombres et donne un air chic à tout.',
    'd.audio': 'Si on entend mal, personne ne reste regarder.',
    'd.set': 'Meubles et tables : le lieu que le public voit chez lui.',
    'd.croma': 'Le vert se remplace par n’importe quel fond : c’est comme ça qu’on fait la météo.',
    'd.led': 'De la vraie vidéo derrière les gens, sans trucage.',
    'd.control': 'Là où le réalisateur choisit la caméra à l’antenne.',
    'd.prompter': 'On lit son texte en regardant la caméra.',
    'd.grua': 'Des plans d’en haut qui survolent le plateau.',
    'i.cam.1': 'Caméra compacte avec trépied',
    'i.cam.2': 'Deux caméras avec bon objectif',
    'i.cam.3': 'Trois caméras de cinéma',
    'i.cam.4': 'Caméras de studio à roulettes',
    'i.cam.5': 'Caméras robotisées de JT',
    'i.luces.1': 'Anneau lumineux',
    'i.luces.2': 'Deux lumières douces',
    'i.luces.3': 'Panneaux LED de couleur',
    'i.luces.4': 'Grill d’éclairage au plafond',
    'i.luces.5': 'Grill motorisé avec console lumière',
    'i.audio.1': 'Micro de podcast',
    'i.audio.2': 'Quatre micros et une console',
    'i.audio.3': 'Micros-cravates sans fil',
    'i.audio.4': 'Murs insonorisés',
    'i.audio.5': 'Console numérique de télévision',
    'i.set.1': 'Table et fauteuils',
    'i.set.2': 'Salon complet avec plantes',
    'i.set.3': 'Table de JT',
    'i.set.4': 'Table courbe avec lumières et logo',
    'i.croma.1': 'Toile verte',
    'i.croma.2': 'Mur vert sans angles',
    'i.croma.3': 'Décor virtuel en 3D',
    'i.led.1': 'Télé géante',
    'i.led.2': 'Mur d’écrans',
    'i.led.3': 'Mur LED courbe et sol LED',
    'i.control.1': 'Ordinateur avec logiciel de montage direct',
    'i.control.2': 'Mélangeur et moniteurs',
    'i.control.3': 'Régie avec intercom',
    'i.control.4': 'Régie centrale avec courant de secours',
    'i.prompter.1': 'Tablette avec le script',
    'i.prompter.2': 'Prompteur sur chaque caméra',
    'i.prompter.3': 'Script relié à la rédaction',
    'i.grua.1': 'Rail coulissant',
    'i.grua.2': 'Grue à contrepoids',
    'i.grua.3': 'Grue télescopique géante',
    nota_pago: 'Si ce n’est pas le fond voulu, il paie moins. Avec 5 étoiles, il laisse un pourboire.', pr_yo_d5: 'Défi rapide. Parfait : +{m}.', pr_fin2_5: 'Parfait ! Le client est ravi : +{m}.',
  };
  TRAD.de = {
    titulo: 'Dein Studio',
    cerrar: 'Schließen',
    volver: 'Zurück',
    intro: 'Dein Studio hat eigene Technik, getrennt von deinen Events. Kunden drehen bei dir und bezahlen dich.',
    'tab.grabar': 'Kunden',
    'tab.equipos': 'Technik',
    acc_pedidos: 'Kunden, die drehen wollen: {n}',
    acc_grabando: 'Aktuelle Drehs: {n}',
    acc_nada: 'Heute keine Anfragen. Beende den Tag, dann kommen neue.',
    acc_problema: 'Problem bei einem Dreh!',
    acc_cerrado: 'Öffnet mit dem Büro: Personen und Technik {n} von {m}',
    etapa: 'Stufe {n} von {m}',
    faltan: 'Sterne bis Stufe {e}: noch {n}',
    faltan_nota: 'Jeder Kunde gibt 1 bis 5 Sterne. Kunden aus früheren Stufen zählen weniger.',
    tope: 'Du hast die höchste Stufe erreicht.',
    sube_trae: 'Neu in der nächsten Stufe: {lista}',
    'et.1': 'Podcast-Ecke',
    'et.2': 'Content-Studio',
    'et.3': 'Werbestudio',
    'et.4': 'Fernsehstudio',
    'et.5': 'Nachrichtenhaus',
    ganado: 'Verdient',
    hechas: 'Drehs',
    promedio: 'Bewertung',
    sin_opinion: 'Keine Bewertungen',
    en_estudio: 'Dreh in deinem Studio',
    pedidos: 'Wollen drehen',
    sets: 'Freie Sets: {n} von {m}',
    sin_pedidos: 'Noch keine Anfragen. Morgen kann ein neuer Kunde kommen.',
    dias: 'Tage: {n}',
    vence: 'Läuft ab in (Tagen): {n}',
    vence_hoy: 'Letzter Tag zum Annehmen',
    queda: 'Verbleibende Tage: {n}',
    listo: 'Du hast alles, was gebraucht wird',
    falta_n: 'Noch verbessern: {lista}',
    ver: 'Ansehen',
    no_gracias: 'Nein, danke',
    cancelar: 'Stornieren',
    cancelar_q: 'Diesen Dreh stornieren? Du bekommst kein Geld und deine Bewertung sinkt.',
    cancelar_si: 'Ja, stornieren',
    lleno: 'Deine Sets sind belegt. Warte, bis ein Dreh endet.',
    necesita: 'Das braucht der Kunde',
    pide_nivel: 'Verlangt Stufe {n}',
    tienes_nivel: 'Du hast Stufe {n}',
    no_tienes: 'Hast du noch nicht',
    de_mas: 'Besser als verlangt: zahlt mehr',
    fondo: 'Welcher Hintergrund?',
    fondo_pide: 'Der Kunde sagt:',
    fondo_elige: 'Wähle einen Hintergrund, um zu drehen.',
    fondo_falta: 'Hast du nicht',
    'fo.pared': 'Glatte Wand',
    'fo.set': 'Kulisse',
    'fo.croma': 'Greenscreen',
    'fo.led': 'LED-Wand',
    te_paga: 'Zahlt dir',
    grabar: 'Drehen',
    fondo_r2: 'Perfekter Hintergrund! {cliente} dreht jetzt in deinem Studio.',
    fondo_r1: 'Der Hintergrund passt. {cliente} dreht jetzt in deinem Studio.',
    fondo_r0: 'Nicht der Wunsch-Hintergrund von {cliente}: zahlt weniger.',
    rechazada: 'Anfrage abgelehnt.',
    cancelada: 'Dreh storniert.',
    falta_msg: 'Für diese Anfrage musst du Technik verbessern.',
    no_existe: 'Diese Anfrage gibt es nicht mehr.',
    eq_intro: 'Diese Technik ist nur fürs Studio: Sie geht nicht zu Events, braucht kein Lager und nutzt sich nicht ab.',
    nivel: 'Stufe {n} von {m}',
    sin_eq: 'Fehlt noch',
    sigue: 'Als Nächstes: {item}',
    comprar: 'Kaufen {m}',
    mejorar: 'Ausbauen {m}',
    al_maximo: 'Du hast schon das Beste',
    pide_etapa: 'Öffnet in Stufe {n}',
    falta_dinero: 'Dir fehlen {m}',
    comprado: 'Fertig: {item} gehört jetzt dir.',
    problema: 'Problem am Set!',
    atender: 'Lösen',
    pr_que: 'Was tust du?',
    pr_yo: 'Selbst lösen!',
    pr_yo_d: 'Schnelle Aufgabe. Perfekt: +{m} und ein Stern mehr.',
    pr_usado: 'Du hattest schon deinen Versuch.',
    pr_tec: 'Techniker rufen: {m}',
    pr_tec_d: 'Wird repariert, ohne dass es auffällt.',
    pr_nada: 'So lassen',
    pr_nada_d: 'Der Kunde merkt es: ein Stern weniger.',
    pr_fin2: 'Perfekt! Der Kunde ist zufrieden: +{m} und ein Stern mehr.',
    pr_fin1: 'Nur halb gelöst. Der Dreh geht weiter.',
    pr_fin0: 'Nicht geschafft. Der Kunde hat es gemerkt: ein Stern weniger.',
    pr_fintec: 'Der Techniker hat es repariert. Der Dreh geht weiter.',
    pr_finnada: 'Der Dreh geht weiter, aber der Kunde hat es gemerkt.',
    seguir: 'Weiter',
    sin_dinero_tec: 'Für den Techniker reicht dein Geld nicht.',
    'pr.sombras.t': 'Schatten auf dem Greenscreen',
    'pr.sombras.d': 'Das Licht ist ungleich, man sieht Schatten und Falten: Der künstliche Hintergrund hat Flecken. Gleiche die Lichter an.',
    'pr.rayas.t': 'Streifen auf der LED-Wand',
    'pr.rayas.d': 'Die Kamera zeigt wandernde Streifen auf der Wand dahinter. Die richtige Schärfe hilft.',
    'pr.zumbido.t': 'Brummen in den Mikrofonen',
    'pr.zumbido.d': 'Geräte am Set stören den Funkton. Pegle das Mischpult ein.',
    'pr.guion.t': 'Der Teleprompter ist durcheinander',
    'pr.guion.d': 'Die Skriptseiten wurden vertauscht geladen, und die Moderation geht gleich los. Sortiere sie.',
    'pr.intercom.t': 'Das Intercom ist stumm',
    'pr.intercom.d': 'Die Kameras hören die Regie nicht. Zeig ihnen mit Lichtern der Reihe nach, welche auf Sendung geht.',
    'pr.tablero.t': 'Das Regiepult ist neu gestartet',
    'pr.tablero.d': 'Der Strom war kurz weg. Schalte alles in der richtigen Reihenfolge wieder ein.',
    'pr.grua.t': 'Der Kran hat die Moderation verloren',
    'pr.grua.d': 'Hinten fehlte Gewicht, und der Kran hat sich von selbst bewegt. Richte das Bild neu aus.',
    'pr.nombres.t': 'Die Namen sind vertauscht',
    'pr.nombres.d': 'Die Einblendungen passen nicht zu den Gästen. Gib jeder Person ihren Namen.',
    'pr.master.t': 'Gleich schaltet der Sender zu dir',
    'pr.master.d': 'Das Signal kommt in Sekunden. Schalte genau rechtzeitig um.',
    log_abre: 'Dein Studio ist bereit! Es hat eigene Kamera, Mikrofon und Licht für Podcasts: Schau auf Start.',
    log_cambio: 'Dein Studio hat jetzt eigene Technik. Die Technik deiner Events wird dort nicht mehr genutzt.',
    log_acepta: '{cliente} dreht in deinem Studio ({tipo}): Du bekommst {monto}.',
    log_fin: '{cliente} ist mit dem Dreh in deinem Studio fertig ({tipo}) und hat {monto} gezahlt. Sterne: {n} von 5.',
    log_etapa: 'Dein Studio ist aufgestiegen! Jetzt ist es: {etapa}.',
    log_problema: 'Problem in deinem Studio mit {cliente}. Löse es, bevor du den Tag beendest.',
    log_nadie: 'Niemand hat das Problem von {cliente} gelöst: Der Kunde hat es gemerkt.',
    'tp.podcast': 'Podcast',
    'tp.fotos': 'Produktfotos',
    'tp.casting': 'Casting',
    'tp.curso': 'Onlinekurs',
    'tp.entrevista': 'Interview',
    'tp.stream': 'Gaming-Stream',
    'tp.videoclip': 'Musikvideo',
    'tp.comercial': 'Werbespot',
    'tp.programa': 'Talkshow',
    'tp.clima': 'Wetterbericht',
    'tp.concurso': 'Quizshow',
    'tp.noticiero_local': 'Lokalnachrichten',
    'tp.noticiero': 'News für großen Sender',
    'tp.elecciones': 'Wahl-Spezial',
    'q.podcast': '„Wir wollen uns wie im Wohnzimmer fühlen.“',
    'q.fotos': '„Nichts soll ablenken: Man soll nur das Produkt sehen.“',
    'q.casting': '„Bitte ganz schlicht: Wir schauen nur auf das Schauspiel.“',
    'q.curso': '„Meine Folien sollen hinter mir zu sehen sein.“',
    'q.entrevista': '„Zwei Sessel, ein Tisch und eine elegante Atmosphäre.“',
    'q.stream': '„Ich will mitten im Videospiel erscheinen.“',
    'q.videoclip': '„Lichter und ein Riesenvideo, die sich zur Musik bewegen.“',
    'q.comercial': '„Es soll aussehen, als wären wir am Strand.“',
    'q.programa': '„Wir brauchen Sofas, Pflanzen und Platz für die Band.“',
    'q.clima': '„Ich zeige auf die Karte, die ihr am Computer einfügt.“',
    'q.concurso': '„Der Punktestand muss riesig hinter den Kandidaten stehen.“',
    'q.noticiero_local': '„Wir wollen einen Nachrichtentisch mit unserem Logo.“',
    'q.noticiero': '„Live-Video unserer Reporter hinter der Moderation.“',
    'q.elecciones': '„Riesige Ergebnisse, die sich hinter der Runde live ändern.“',
    'l.cam': 'Kameras',
    'l.luces': 'Licht',
    'l.audio': 'Ton',
    'l.set': 'Kulisse',
    'l.croma': 'Greenscreen',
    'l.led': 'LED-Wände',
    'l.control': 'Regie',
    'l.prompter': 'Teleprompter',
    'l.grua': 'Kräne',
    'd.cam': 'Sie filmen alles. Große Sender verlangen Roboterkameras.',
    'd.luces': 'Gutes Licht nimmt Schatten weg und lässt alles teuer aussehen.',
    'd.audio': 'Wer schlecht hört, schaut nicht weiter zu.',
    'd.set': 'Möbel und Tische: der Ort, den man zu Hause sieht.',
    'd.croma': 'Grün wird durch jeden Hintergrund ersetzt: So macht man den Wetterbericht.',
    'd.led': 'Echtes Video hinter den Leuten, ohne Computertricks.',
    'd.control': 'Hier wählt die Regie, welche Kamera sendet.',
    'd.prompter': 'Man liest den Text und schaut dabei in die Kamera.',
    'd.grua': 'Aufnahmen von oben, die durchs Set fliegen.',
    'i.cam.1': 'Kompaktkamera mit Stativ',
    'i.cam.2': 'Zwei Kameras mit gutem Objektiv',
    'i.cam.3': 'Drei Kinokameras',
    'i.cam.4': 'Studiokameras auf Rollen',
    'i.cam.5': 'Roboterkameras für Nachrichten',
    'i.luces.1': 'Ringlicht',
    'i.luces.2': 'Zwei weiche Lichter',
    'i.luces.3': 'Farbige LED-Panels',
    'i.luces.4': 'Lichtanlage an der Decke',
    'i.luces.5': 'Motorlichtanlage mit Lichtpult',
    'i.audio.1': 'Podcast-Mikrofon',
    'i.audio.2': 'Vier Mikrofone und Mischpult',
    'i.audio.3': 'Funk-Ansteckmikrofone',
    'i.audio.4': 'Schalldichte Wände',
    'i.audio.5': 'Digitales TV-Mischpult',
    'i.set.1': 'Tisch und Sessel',
    'i.set.2': 'Komplettes Wohnzimmer mit Pflanzen',
    'i.set.3': 'Nachrichtentisch',
    'i.set.4': 'Runder Tisch mit Licht und Logo',
    'i.croma.1': 'Grünes Tuch',
    'i.croma.2': 'Grüne Wand ohne Ecken',
    'i.croma.3': 'Virtuelles 3D-Set',
    'i.led.1': 'Riesenfernseher',
    'i.led.2': 'Wand aus Bildschirmen',
    'i.led.3': 'Gebogene LED-Wand und LED-Boden',
    'i.control.1': 'Computer mit Schnittprogramm',
    'i.control.2': 'Bildmischer und Monitore',
    'i.control.3': 'Regieraum mit Intercom',
    'i.control.4': 'Zentralregie mit Notstrom',
    'i.prompter.1': 'Tablet mit dem Skript',
    'i.prompter.2': 'Teleprompter an jeder Kamera',
    'i.prompter.3': 'Skript direkt aus der Redaktion',
    'i.grua.1': 'Kameraschiene',
    'i.grua.2': 'Kran mit Gegengewicht',
    'i.grua.3': 'Riesiger Teleskopkran',
    nota_pago: 'Falscher Hintergrund: zahlt weniger. Bei 5 Sternen gibt es Trinkgeld.', pr_yo_d5: 'Schnelle Aufgabe. Perfekt: +{m}.', pr_fin2_5: 'Perfekt! Der Kunde ist zufrieden: +{m}.',
  };
  TRAD.it = {
    titulo: 'Il tuo studio',
    cerrar: 'Chiudi',
    volver: 'Indietro',
    intro: 'Il tuo studio ha la sua attrezzatura, separata da quella degli eventi. I clienti vengono a registrare e ti pagano.',
    'tab.grabar': 'Clienti',
    'tab.equipos': 'Attrezzatura',
    acc_pedidos: 'Clienti che vogliono registrare: {n}',
    acc_grabando: 'Registrazioni in corso: {n}',
    acc_nada: 'Oggi nessuna richiesta. Passa il giorno e ne arriveranno altre.',
    acc_problema: 'C’è un problema in una registrazione!',
    acc_cerrado: 'Si apre con l’Ufficio: persone e attrezzature {n} di {m}',
    etapa: 'Fase {n} di {m}',
    faltan: 'Stelle che mancano per la fase {e}: {n}',
    faltan_nota: 'Ogni cliente lascia da 1 a 5 stelle. Quelli delle fasi precedenti contano meno.',
    tope: 'Hai raggiunto la fase più alta.',
    sube_trae: 'Nella prossima fase arrivano: {lista}',
    'et.1': 'Angolo podcast',
    'et.2': 'Studio di contenuti',
    'et.3': 'Studio pubblicitario',
    'et.4': 'Studio televisivo',
    'et.5': 'Casa dei telegiornali',
    ganado: 'Guadagnato',
    hechas: 'Registrazioni',
    promedio: 'Opinione',
    sin_opinion: 'Nessuna opinione',
    en_estudio: 'Si registra nel tuo studio',
    pedidos: 'Vogliono registrare',
    sets: 'Set liberi: {n} di {m}',
    sin_pedidos: 'Ancora nessuna richiesta. Domani può arrivare un nuovo cliente.',
    dias: 'Giorni: {n}',
    vence: 'Scade tra (giorni): {n}',
    vence_hoy: 'Ultimo giorno per accettare',
    queda: 'Giorni rimasti: {n}',
    listo: 'Hai tutto quello che chiede',
    falta_n: 'Devi migliorare: {lista}',
    ver: 'Vedi',
    no_gracias: 'No, grazie',
    cancelar: 'Annulla',
    cancelar_q: 'Annullare questa registrazione? Non vieni pagato e la tua valutazione scende.',
    cancelar_si: 'Sì, annulla',
    lleno: 'I tuoi set sono occupati. Aspetta che finisca una registrazione.',
    necesita: 'Cosa serve al cliente',
    pide_nivel: 'Chiede il livello {n}',
    tienes_nivel: 'Hai il livello {n}',
    no_tienes: 'Non ce l’hai ancora',
    de_mas: 'Meglio di quanto chiede: paga di più',
    fondo: 'Che sfondo mettiamo?',
    fondo_pide: 'Il cliente dice:',
    fondo_elige: 'Scegli uno sfondo per poter registrare.',
    fondo_falta: 'Non ce l’hai',
    'fo.pared': 'Parete liscia',
    'fo.set': 'Scenografia',
    'fo.croma': 'Schermo verde',
    'fo.led': 'Schermo LED',
    te_paga: 'Ti paga',
    grabar: 'Registra',
    fondo_r2: 'Sfondo perfetto! {cliente} registra già nel tuo studio.',
    fondo_r1: 'Lo sfondo va bene. {cliente} registra già nel tuo studio.',
    fondo_r0: 'Non era lo sfondo che voleva {cliente}: paga meno.',
    rechazada: 'Richiesta rifiutata.',
    cancelada: 'Registrazione annullata.',
    falta_msg: 'Devi migliorare l’attrezzatura per questa richiesta.',
    no_existe: 'Quella richiesta non c’è più.',
    eq_intro: 'Questa attrezzatura è solo dello studio: non va agli eventi, non occupa il magazzino e non si usura.',
    nivel: 'Livello {n} di {m}',
    sin_eq: 'Non ce l’hai',
    sigue: 'Prossimo: {item}',
    comprar: 'Compra {m}',
    mejorar: 'Migliora {m}',
    al_maximo: 'Hai già il meglio',
    pide_etapa: 'Si apre nella fase {n}',
    falta_dinero: 'Ti mancano {m}',
    comprado: 'Fatto: ora hai {item}.',
    problema: 'Problema sul set!',
    atender: 'Risolvi',
    pr_que: 'Cosa fai?',
    pr_yo: 'Risolvi tu!',
    pr_yo_d: 'Sfida veloce. Perfetto: +{m} e una stella in più.',
    pr_usado: 'Hai già usato il tuo tentativo.',
    pr_tec: 'Chiama un tecnico: {m}',
    pr_tec_d: 'Sistema tutto senza che si noti.',
    pr_nada: 'Lascia così',
    pr_nada_d: 'Il cliente lo nota: una stella in meno.',
    pr_fin2: 'Perfetto! Il cliente è contento: +{m} e una stella in più.',
    pr_fin1: 'Risolto a metà. La registrazione continua.',
    pr_fin0: 'Non è riuscito. Il cliente l’ha notato: una stella in meno.',
    pr_fintec: 'Il tecnico ha sistemato tutto. La registrazione continua.',
    pr_finnada: 'La registrazione continua, ma il cliente l’ha notato.',
    seguir: 'Avanti',
    sin_dinero_tec: 'Non hai abbastanza soldi per il tecnico.',
    'pr.sombras.t': 'Ombre sullo schermo verde',
    'pr.sombras.d': 'La luce non è uniforme e si vedono ombre e pieghe: lo sfondo finto esce a macchie. Bisogna pareggiare le luci.',
    'pr.rayas.t': 'Righe sullo schermo LED',
    'pr.rayas.d': 'La telecamera riprende righe che si muovono sullo schermo dietro. Si risolve con il fuoco giusto.',
    'pr.zumbido.t': 'Un ronzio nei microfoni',
    'pr.zumbido.d': 'Gli apparecchi del set disturbano l’audio wireless. Bisogna regolare il mixer.',
    'pr.guion.t': 'Il teleprompter è in disordine',
    'pr.guion.d': 'I fogli del copione sono stati caricati mescolati e si sta per andare in onda. Mettili in ordine.',
    'pr.intercom.t': 'L’interfono è muto',
    'pr.intercom.d': 'Le telecamere non sentono il regista. Segnala con le luci, in ordine, quale va in onda.',
    'pr.tablero.t': 'La console di regia si è riavviata',
    'pr.tablero.d': 'È mancata la corrente per un secondo. Bisogna riaccendere tutto nell’ordine giusto.',
    'pr.grua.t': 'La gru ha perso chi conduce',
    'pr.grua.d': 'Mancava peso dietro e la gru si è mossa da sola. Inquadra di nuovo.',
    'pr.nombres.t': 'I nomi sono scambiati',
    'pr.nombres.d': 'Le scritte non corrispondono agli ospiti. Dai a ogni persona il suo nome.',
    'pr.master.t': 'La rete sta per darti la linea',
    'pr.master.d': 'Il segnale entra tra pochi secondi. Stacca al momento giusto.',
    log_abre: 'Il tuo studio è pronto! Ha telecamera, microfono e luce propri per i podcast: guarda in Home.',
    log_cambio: 'Ora il tuo studio ha la sua attrezzatura. Quella degli eventi non si usa più lì.',
    log_acepta: '{cliente} registra nel tuo studio ({tipo}): incasserai {monto}.',
    log_fin: '{cliente} ha finito di registrare nel tuo studio ({tipo}): ti ha pagato {monto}. Stelle: {n} di 5.',
    log_etapa: 'Il tuo studio è salito di fase! Ora è: {etapa}.',
    log_problema: 'Problema nel tuo studio con {cliente}. Risolvilo prima di passare il giorno.',
    log_nadie: 'Nessuno ha risolto il problema di {cliente}: il cliente l’ha notato.',
    'tp.podcast': 'Podcast',
    'tp.fotos': 'Foto di prodotto',
    'tp.casting': 'Casting',
    'tp.curso': 'Corso online',
    'tp.entrevista': 'Intervista',
    'tp.stream': 'Stream di videogiochi',
    'tp.videoclip': 'Videoclip',
    'tp.comercial': 'Spot pubblicitario',
    'tp.programa': 'Talk show',
    'tp.clima': 'Il meteo',
    'tp.concurso': 'Gioco a premi',
    'tp.noticiero_local': 'Telegiornale locale',
    'tp.noticiero': 'TG di una grande rete',
    'tp.elecciones': 'Speciale elezioni',
    'q.podcast': '«Vogliamo sentirci come nel salotto di casa».',
    'q.fotos': '«Niente distrazioni: si deve vedere solo il prodotto».',
    'q.casting': '«Sfondo semplice, per favore: guardiamo solo chi recita».',
    'q.curso': '«Voglio che le mie diapositive si vedano dietro di me».',
    'q.entrevista': '«Due poltrone, un tavolo e un ambiente elegante».',
    'q.stream': '«Voglio apparire dentro il videogioco».',
    'q.videoclip': '«Luci e un video gigante che si muovono con la musica».',
    'q.comercial': '«Deve sembrare che siamo in spiaggia».',
    'q.programa': '«Ci servono salotto, piante e un posto per la band».',
    'q.clima': '«Indicherò la mappa che aggiungete voi al computer».',
    'q.concurso': '«Il punteggio deve vedersi enorme dietro i concorrenti».',
    'q.noticiero_local': '«Vogliamo un banco del telegiornale con il nostro logo».',
    'q.noticiero': '«Video in diretta dei nostri inviati dietro ai conduttori».',
    'q.elecciones': '«Risultati giganti che cambiano in diretta alle spalle degli ospiti».',
    'l.cam': 'Telecamere',
    'l.luces': 'Luci',
    'l.audio': 'Audio',
    'l.set': 'Scenografia',
    'l.croma': 'Schermo verde',
    'l.led': 'Schermi LED',
    'l.control': 'Regia',
    'l.prompter': 'Teleprompter',
    'l.grua': 'Gru',
    'd.cam': 'Riprendono tutto. Le grandi reti vogliono telecamere robotiche.',
    'd.luces': 'Una buona luce toglie le ombre e fa sembrare tutto di lusso.',
    'd.audio': 'Se non si sente bene, nessuno resta a guardare.',
    'd.set': 'Mobili e tavoli: il posto che si vede da casa.',
    'd.croma': 'Il verde si cambia con qualsiasi sfondo: il meteo si fa così.',
    'd.led': 'Video vero dietro le persone, senza trucchi al computer.',
    'd.control': 'Dove il regista sceglie quale telecamera va in onda.',
    'd.prompter': 'Chi conduce legge il testo guardando in camera.',
    'd.grua': 'Riprese dall’alto che volano per il set.',
    'i.cam.1': 'Telecamera compatta con treppiede',
    'i.cam.2': 'Due telecamere con un buon obiettivo',
    'i.cam.3': 'Tre cineprese',
    'i.cam.4': 'Telecamere da studio su ruote',
    'i.cam.5': 'Telecamere robotiche da telegiornale',
    'i.luces.1': 'Anello di luce',
    'i.luces.2': 'Due luci morbide',
    'i.luces.3': 'Pannelli LED colorati',
    'i.luces.4': 'Griglia di luci a soffitto',
    'i.luces.5': 'Griglia motorizzata con console luci',
    'i.audio.1': 'Microfono da podcast',
    'i.audio.2': 'Quattro microfoni e mixer',
    'i.audio.3': 'Microfoni wireless a clip',
    'i.audio.4': 'Pareti insonorizzate',
    'i.audio.5': 'Mixer digitale da televisione',
    'i.set.1': 'Tavolo e poltrone',
    'i.set.2': 'Salotto completo con piante',
    'i.set.3': 'Banco del telegiornale',
    'i.set.4': 'Banco curvo con luci e logo',
    'i.croma.1': 'Telo verde',
    'i.croma.2': 'Parete verde senza angoli',
    'i.croma.3': 'Set virtuale in 3D',
    'i.led.1': 'Televisore gigante',
    'i.led.2': 'Parete di schermi',
    'i.led.3': 'Muro LED curvo e pavimento LED',
    'i.control.1': 'Computer con programma di regia',
    'i.control.2': 'Mixer video e monitor',
    'i.control.3': 'Sala regia con interfono',
    'i.control.4': 'Regia centrale con energia di riserva',
    'i.prompter.1': 'Tablet con il copione',
    'i.prompter.2': 'Teleprompter su ogni telecamera',
    'i.prompter.3': 'Copione collegato alla redazione',
    'i.grua.1': 'Carrello su binario',
    'i.grua.2': 'Gru con contrappeso',
    'i.grua.3': 'Gru telescopica gigante',
    nota_pago: 'Se non era lo sfondo che voleva, paga meno. Con 5 stelle lascia la mancia.', pr_yo_d5: 'Sfida rapida. Perfetto: +{m}.', pr_fin2_5: 'Perfetto! Il cliente è contento: +{m}.',
  };
  TRAD.ru = {
    titulo: 'Твоя студия',
    cerrar: 'Закрыть',
    volver: 'Назад',
    intro: 'У твоей студии своя техника, отдельно от мероприятий. Клиенты приходят снимать и платят тебе.',
    'tab.grabar': 'Клиенты',
    'tab.equipos': 'Техника',
    acc_pedidos: 'Клиентов хотят снимать: {n}',
    acc_grabando: 'Сейчас снимают: {n}',
    acc_nada: 'Сегодня заявок нет. Заверши день, и появятся новые.',
    acc_problema: 'Проблема на съёмке!',
    acc_cerrado: 'Откроется с Офисом: люди и техника {n} из {m}',
    etapa: 'Этап {n} из {m}',
    faltan: 'До этапа {e} не хватает звёзд: {n}',
    faltan_nota: 'Каждый клиент ставит от 1 до 5 звёзд. Клиенты прошлых этапов дают меньше.',
    tope: 'Это самый высокий этап.',
    sube_trae: 'На следующем этапе появятся: {lista}',
    'et.1': 'Уголок подкастов',
    'et.2': 'Контент-студия',
    'et.3': 'Рекламная студия',
    'et.4': 'Телестудия',
    'et.5': 'Дом новостей',
    ganado: 'Заработано',
    hechas: 'Съёмок',
    promedio: 'Оценка',
    sin_opinion: 'Нет отзывов',
    en_estudio: 'Снимают в твоей студии',
    pedidos: 'Хотят снимать',
    sets: 'Свободные площадки: {n} из {m}',
    sin_pedidos: 'Заявок пока нет. Завтра может прийти новый клиент.',
    dias: 'Дней: {n}',
    vence: 'Истекает через (дней): {n}',
    vence_hoy: 'Последний день, чтобы принять',
    queda: 'Осталось дней: {n}',
    listo: 'У тебя есть всё нужное',
    falta_n: 'Нужно улучшить: {lista}',
    ver: 'Открыть',
    no_gracias: 'Нет, спасибо',
    cancelar: 'Отменить',
    cancelar_q: 'Отменить эту съёмку? Оплаты не будет, а твой рейтинг упадёт.',
    cancelar_si: 'Да, отменить',
    lleno: 'Все площадки заняты. Дождись конца одной из съёмок.',
    necesita: 'Что нужно клиенту',
    pide_nivel: 'Нужен уровень: {n}',
    tienes_nivel: 'Твой уровень: {n}',
    no_tienes: 'Пока нет',
    de_mas: 'Лучше, чем просят: платят больше',
    fondo: 'Какой фон поставим?',
    fondo_pide: 'Клиент говорит:',
    fondo_elige: 'Выбери фон, чтобы начать съёмку.',
    fondo_falta: 'У тебя нет',
    'fo.pared': 'Гладкая стена',
    'fo.set': 'Декорации',
    'fo.croma': 'Зелёный экран',
    'fo.led': 'LED-экран',
    te_paga: 'Платит',
    grabar: 'Снимать',
    fondo_r2: 'Отличный фон! {cliente} уже снимает в твоей студии.',
    fondo_r1: 'Фон подходит. {cliente} уже снимает в твоей студии.',
    fondo_r0: '{cliente}: хотелся другой фон, поэтому оплата меньше.',
    rechazada: 'Заявка отклонена.',
    cancelada: 'Съёмка отменена.',
    falta_msg: 'Для этой заявки нужно улучшить технику.',
    no_existe: 'Этой заявки уже нет.',
    eq_intro: 'Эта техника только для студии: она не ездит на мероприятия, не занимает склад и не изнашивается.',
    nivel: 'Уровень {n} из {m}',
    sin_eq: 'Нет',
    sigue: 'Дальше: {item}',
    comprar: 'Купить {m}',
    mejorar: 'Улучшить {m}',
    al_maximo: 'У тебя уже лучшее',
    pide_etapa: 'Откроется на этапе {n}',
    falta_dinero: 'Не хватает: {m}',
    comprado: 'Готово! Куплено: {item}.',
    problema: 'Проблема на площадке!',
    atender: 'Решить',
    pr_que: 'Что будешь делать?',
    pr_yo: 'Решить самому!',
    pr_yo_d: 'Быстрое задание. Идеально: +{m} и ещё звезда.',
    pr_usado: 'Попытка уже использована.',
    pr_tec: 'Вызвать техника: {m}',
    pr_tec_d: 'Всё починит незаметно.',
    pr_nada: 'Оставить так',
    pr_nada_d: 'Клиент заметит: на звезду меньше.',
    pr_fin2: 'Идеально! Клиент доволен: +{m} и ещё звезда.',
    pr_fin1: 'Решено наполовину. Съёмка продолжается.',
    pr_fin0: 'Не вышло. Клиент заметил: на звезду меньше.',
    pr_fintec: 'Техник всё починил. Съёмка продолжается.',
    pr_finnada: 'Съёмка продолжается, но клиент это заметил.',
    seguir: 'Дальше',
    sin_dinero_tec: 'На техника не хватает денег.',
    'pr.sombras.t': 'Тени на зелёном экране',
    'pr.sombras.d': 'Свет неровный, видны тени и складки: на поддельном фоне пятна. Нужно выровнять свет.',
    'pr.rayas.t': 'Полосы на LED-экране',
    'pr.rayas.d': 'Камера ловит бегущие полосы на заднем экране. Поможет точный фокус.',
    'pr.zumbido.t': 'Гул в микрофонах',
    'pr.zumbido.d': 'Техника на площадке мешает беспроводному звуку. Нужно настроить пульт.',
    'pr.guion.t': 'В телесуфлёре беспорядок',
    'pr.guion.d': 'Листы сценария загружены вперемешку, а ведущему уже выходить. Расставь их по порядку.',
    'pr.intercom.t': 'Интерком замолчал',
    'pr.intercom.d': 'Камеры не слышат режиссёра. Покажи им огнями по порядку, какая выходит в эфир.',
    'pr.tablero.t': 'Пульт управления перезагрузился',
    'pr.tablero.d': 'Свет на секунду погас. Нужно снова включить всё в правильном порядке.',
    'pr.grua.t': 'Кран потерял ведущую',
    'pr.grua.d': 'Сзади не хватило веса, и кран поехал сам. Выстрой кадр заново.',
    'pr.nombres.t': 'Имена перепутаны',
    'pr.nombres.d': 'Подписи не совпадают с гостями. Дай каждому его имя.',
    'pr.master.t': 'Канал вот-вот даст тебе эфир',
    'pr.master.d': 'Сигнал пойдёт через секунды. Переключи точно вовремя.',
    log_abre: 'Твоя студия готова! У неё свои камера, микрофон и свет для подкастов: загляни на Главную.',
    log_cambio: 'Теперь у студии своя техника. Техника для мероприятий там больше не используется.',
    log_acepta: '{cliente}: съёмка в твоей студии ({tipo}). Ты получишь {monto}.',
    log_fin: '{cliente}: съёмка в твоей студии окончена ({tipo}), оплата {monto}. Звёзды: {n} из 5.',
    log_etapa: 'Твоя студия выросла! Теперь это: {etapa}.',
    log_problema: 'Проблема в твоей студии, клиент: {cliente}. Реши её, пока не закончился день.',
    log_nadie: '{cliente}: проблему никто не решил, и клиент это заметил.',
    'tp.podcast': 'Подкаст',
    'tp.fotos': 'Предметная съёмка',
    'tp.casting': 'Кастинг',
    'tp.curso': 'Онлайн-курс',
    'tp.entrevista': 'Интервью',
    'tp.stream': 'Стрим видеоигр',
    'tp.videoclip': 'Видеоклип',
    'tp.comercial': 'Рекламный ролик',
    'tp.programa': 'Ток-шоу',
    'tp.clima': 'Прогноз погоды',
    'tp.concurso': 'Игровое шоу',
    'tp.noticiero_local': 'Местные новости',
    'tp.noticiero': 'Новости крупного канала',
    'tp.elecciones': 'Спецвыпуск о выборах',
    'q.podcast': '«Хотим чувствовать себя как дома в гостиной».',
    'q.fotos': '«Пусть ничего не отвлекает: виден должен быть только товар».',
    'q.casting': '«Фон попроще, пожалуйста: смотрим только на актёра».',
    'q.curso': '«Хочу, чтобы мои слайды были видны у меня за спиной».',
    'q.entrevista': '«Два кресла, столик и элегантная обстановка».',
    'q.stream': '«Хочу оказаться прямо внутри видеоигры».',
    'q.videoclip': '«Свет и огромное видео, которые двигаются под музыку».',
    'q.comercial': '«Пусть будет казаться, что мы на пляже».',
    'q.programa': '«Нам нужны диваны, растения и место для группы».',
    'q.clima': '«Я буду показывать на карту, которую вы добавите на компьютере».',
    'q.concurso': '«Счёт должен быть огромным за спинами участников».',
    'q.noticiero_local': '«Хотим стол новостей с нашим логотипом».',
    'q.noticiero': '«Живое видео наших корреспондентов за спинами ведущих».',
    'q.elecciones': '«Огромные результаты, меняющиеся в эфире за спинами гостей».',
    'l.cam': 'Камеры',
    'l.luces': 'Свет',
    'l.audio': 'Звук',
    'l.set': 'Декорации',
    'l.croma': 'Зелёный экран',
    'l.led': 'LED-экраны',
    'l.control': 'Аппаратная',
    'l.prompter': 'Телесуфлёр',
    'l.grua': 'Краны',
    'd.cam': 'Снимают всё. Крупные каналы требуют роботизированные камеры.',
    'd.luces': 'Хороший свет убирает тени, и всё выглядит дорого.',
    'd.audio': 'Если плохо слышно, никто не станет смотреть.',
    'd.set': 'Мебель и столы: то, что видят зрители дома.',
    'd.croma': 'Зелёный меняют на любой фон: так делают прогноз погоды.',
    'd.led': 'Настоящее видео за спинами людей, без компьютерных трюков.',
    'd.control': 'Здесь режиссёр выбирает, какая камера в эфире.',
    'd.prompter': 'Ведущий читает текст, глядя в камеру.',
    'd.grua': 'Кадры сверху, летящие над площадкой.',
    'i.cam.1': 'Компактная камера со штативом',
    'i.cam.2': 'Две камеры с хорошей оптикой',
    'i.cam.3': 'Три кинокамеры',
    'i.cam.4': 'Студийные камеры на колёсах',
    'i.cam.5': 'Новостные камеры-роботы',
    'i.luces.1': 'Кольцевая лампа',
    'i.luces.2': 'Два мягких светильника',
    'i.luces.3': 'Цветные LED-панели',
    'i.luces.4': 'Световые фермы под потолком',
    'i.luces.5': 'Моторные фермы со световым пультом',
    'i.audio.1': 'Микрофон для подкаста',
    'i.audio.2': 'Четыре микрофона и пульт',
    'i.audio.3': 'Беспроводные петлички',
    'i.audio.4': 'Звукоизоляция стен',
    'i.audio.5': 'Цифровой телевизионный пульт',
    'i.set.1': 'Стол и кресла',
    'i.set.2': 'Полная гостиная с растениями',
    'i.set.3': 'Стол новостей',
    'i.set.4': 'Изогнутый стол с подсветкой и логотипом',
    'i.croma.1': 'Зелёная ткань',
    'i.croma.2': 'Зелёная стена без углов',
    'i.croma.3': 'Виртуальная 3D-студия',
    'i.led.1': 'Огромный телевизор',
    'i.led.2': 'Стена из экранов',
    'i.led.3': 'Изогнутая LED-стена и LED-пол',
    'i.control.1': 'Компьютер с программой монтажа',
    'i.control.2': 'Видеомикшер и мониторы',
    'i.control.3': 'Аппаратная с интеркомом',
    'i.control.4': 'Центральная аппаратная с резервным питанием',
    'i.prompter.1': 'Планшет со сценарием',
    'i.prompter.2': 'Суфлёр на каждой камере',
    'i.prompter.3': 'Сценарий прямо из редакции',
    'i.grua.1': 'Слайдер',
    'i.grua.2': 'Кран с противовесом',
    'i.grua.3': 'Гигантский телескопический кран',
    nota_pago: 'Если фон не тот, оплата меньше. За 5 звёзд будут чаевые.', pr_yo_d5: 'Быстрое испытание. Идеально: +{m}.', pr_fin2_5: 'Идеально! Клиент доволен: +{m}.',
  };
  TRAD.tr = {
    titulo: 'Stüdyon',
    cerrar: 'Kapat',
    volver: 'Geri',
    intro: 'Stüdyonun kendi ekipmanı var, etkinliklerinkinden ayrı. Müşteriler çekime gelir ve sana para öder.',
    'tab.grabar': 'Müşteriler',
    'tab.equipos': 'Ekipman',
    acc_pedidos: 'Çekim isteyen müşteri: {n}',
    acc_grabando: 'Şu an çekimde: {n}',
    acc_nada: 'Bugün talep yok. Günü geç, yenileri gelir.',
    acc_problema: 'Bir çekimde sorun var!',
    acc_cerrado: 'Ofis ile açılır: kişi ve ekipman {n}/{m}',
    etapa: 'Aşama {n}/{m}',
    faltan: 'Eksik yıldız: {n} (hedef aşama: {e})',
    faltan_nota: 'Her müşteri 1 ile 5 arası yıldız verir. Önceki aşamaların müşterileri daha az sayılır.',
    tope: 'En yüksek aşamaya ulaştın.',
    sube_trae: 'Sonraki aşamada gelenler: {lista}',
    'et.1': 'Podcast köşesi',
    'et.2': 'İçerik stüdyosu',
    'et.3': 'Reklam stüdyosu',
    'et.4': 'Televizyon stüdyosu',
    'et.5': 'Haber merkezi',
    ganado: 'Kazanç',
    hechas: 'Çekimler',
    promedio: 'Yorumlar',
    sin_opinion: 'Yorum yok',
    en_estudio: 'Stüdyonda çekimde',
    pedidos: 'Çekim isteyenler',
    sets: 'Boş set: {n}/{m}',
    sin_pedidos: 'Henüz talep yok. Yarın yeni bir müşteri gelebilir.',
    dias: 'Gün: {n}',
    vence: 'Süre (gün): {n}',
    vence_hoy: 'Kabul için son gün',
    queda: 'Kalan gün: {n}',
    listo: 'İstediği her şey stüdyonda var',
    falta_n: 'Yükseltmen gereken: {lista}',
    ver: 'Talebi gör',
    no_gracias: 'Hayır, sağ ol',
    cancelar: 'İptal',
    cancelar_q: 'Bu çekim iptal edilsin mi? Ödeme almazsın ve puanın düşer.',
    cancelar_si: 'Evet, iptal et',
    lleno: 'Setlerin dolu. Bir çekimin bitmesini bekle.',
    necesita: 'İhtiyacı olanlar',
    pide_nivel: 'İstenen seviye: {n}',
    tienes_nivel: 'Senin seviyen: {n}',
    no_tienes: 'Henüz sende yok',
    de_mas: 'İstenenden iyi: daha çok öder',
    fondo: 'Arkaya ne koyalım?',
    fondo_pide: 'Müşteri diyor ki:',
    fondo_elige: 'Çekim için bir fon seç.',
    fondo_falta: 'Sende yok',
    'fo.pared': 'Düz duvar',
    'fo.set': 'Dekor',
    'fo.croma': 'Yeşil perde',
    'fo.led': 'LED ekran',
    te_paga: 'Ödeme',
    grabar: 'Çek',
    fondo_r2: 'Fon tam oldu! {cliente} artık stüdyonda çekimde.',
    fondo_r1: 'Fon idare eder. {cliente} artık stüdyonda çekimde.',
    fondo_r0: 'İstenen fon bu değildi ({cliente}): daha az öder.',
    rechazada: 'Talep reddedildi.',
    cancelada: 'Çekim iptal edildi.',
    falta_msg: 'Bu talep için ekipmanını yükseltmelisin.',
    no_existe: 'Bu talep artık yok.',
    eq_intro: 'Bu ekipman sadece stüdyonun: etkinliklere gitmez, depoda yer tutmaz ve yıpranmaz.',
    nivel: 'Seviye {n}/{m}',
    sin_eq: 'Sende yok',
    sigue: 'Sıradaki: {item}',
    comprar: 'Al: {m}',
    mejorar: 'Yükselt: {m}',
    al_maximo: 'En iyisi sende',
    pide_etapa: 'Açılacağı aşama: {n}',
    falta_dinero: 'Eksik para: {m}',
    comprado: 'Tamam, artık sende: {item}.',
    problema: 'Sette sorun var!',
    atender: 'Çöz',
    pr_que: 'Ne yapacaksın?',
    pr_yo: 'Kendin çöz!',
    pr_yo_d: 'Hızlı görev. Kusursuz olursa: +{m} ve bir yıldız daha.',
    pr_usado: 'Hakkını kullandın.',
    pr_tec: 'Teknisyen çağır: {m}',
    pr_tec_d: 'Kimse fark etmeden halleder.',
    pr_nada: 'Böyle bırak',
    pr_nada_d: 'Müşteri fark eder: bir yıldız eksilir.',
    pr_fin2: 'Kusursuz! Müşteri çok mutlu: +{m} ve bir yıldız daha.',
    pr_fin1: 'Yarım yamalak çözdün. Çekim devam ediyor.',
    pr_fin0: 'Olmadı. Müşteri fark etti: bir yıldız eksildi.',
    pr_fintec: 'Teknisyen halletti. Çekim devam ediyor.',
    pr_finnada: 'Çekim devam ediyor ama müşteri fark etti.',
    seguir: 'Devam',
    sin_dinero_tec: 'Teknisyene paran yetmiyor.',
    'pr.sombras.t': 'Yeşil perdede gölgeler',
    'pr.sombras.d': 'Işık eşit değil, gölge ve kırışıklar görünüyor: sahte fon lekeli çıkıyor. Işıkları eşitlemek gerek.',
    'pr.rayas.t': 'LED ekranda çizgiler',
    'pr.rayas.d': 'Kamera, arkadaki ekranda kayan çizgiler yakalıyor. Doğru netlik ayarıyla düzelir.',
    'pr.zumbido.t': 'Mikrofonlarda uğultu',
    'pr.zumbido.d': 'Setteki cihazlar kablosuz sesi bozuyor. Mikseri ayarlamak gerek.',
    'pr.guion.t': 'Prompter karışmış',
    'pr.guion.d': 'Metin sayfaları karışık yüklendi ve sunucu çıkmak üzere. Sıraya diz.',
    'pr.intercom.t': 'İnterkom sustu',
    'pr.intercom.d': 'Kameralar yönetmeni duymuyor. Hangisinin yayında olduğunu sırayla ışıkla göstermek gerek.',
    'pr.tablero.t': 'Kontrol masası yeniden başladı',
    'pr.tablero.d': 'Elektrik bir saniye gitti. Her şeyi doğru sırayla yeniden açmak gerek.',
    'pr.grua.t': 'Vinç kamera sunucuyu kaçırdı',
    'pr.grua.d': 'Arkada ağırlık eksikti, vinç kendi kendine oynadı. Kadrajı yeniden ayarla.',
    'pr.nombres.t': 'İsimler karışmış',
    'pr.nombres.d': 'İsim yazıları konuklarla uyuşmuyor. Herkese kendi ismini ver.',
    'pr.master.t': 'Kanal yayını sana vermek üzere',
    'pr.master.d': 'Sinyal saniyeler içinde giriyor. Tam zamanında geçiş yapmak gerek.',
    log_abre: 'Stüdyon hazır! Podcast çekmek için kendi kamerası, mikrofonu ve ışığı var: Merkez’e bak.',
    log_cambio: 'Stüdyonun artık kendi ekipmanı var. Etkinlik ekipmanların artık orada kullanılmıyor.',
    log_acepta: '{cliente} stüdyonda çekim yapıyor ({tipo}). Alacağın: {monto}.',
    log_fin: '{cliente} stüdyonda çekimi bitirdi ({tipo}) ve {monto} ödedi. Yıldız: {n}/5.',
    log_etapa: 'Stüdyon aşama atladı! Yeni hali: {etapa}.',
    log_problema: 'Stüdyonda sorun var (müşteri: {cliente}). Günü geçmeden çöz.',
    log_nadie: 'Sorunu kimse çözmedi ve müşteri fark etti: {cliente}.',
    'tp.podcast': 'Podcast',
    'tp.fotos': 'Ürün fotoğrafı',
    'tp.casting': 'Oyuncu seçmesi',
    'tp.curso': 'Online kurs',
    'tp.entrevista': 'Röportaj',
    'tp.stream': 'Oyun yayını',
    'tp.videoclip': 'Video klip',
    'tp.comercial': 'Reklam filmi',
    'tp.programa': 'Sohbet programı',
    'tp.clima': 'Hava durumu',
    'tp.concurso': 'Yarışma programı',
    'tp.noticiero_local': 'Yerel haberler',
    'tp.noticiero': 'Büyük kanalın haberleri',
    'tp.elecciones': 'Seçim özel yayını',
    'q.podcast': '“Kendimizi evin salonundaymış gibi hissetmek istiyoruz.”',
    'q.fotos': '“Dikkat dağıtan hiçbir şey olmasın: sadece ürün görünsün.”',
    'q.casting': '“Sade bir arka plan lütfen: sadece oyuncuya bakacağız.”',
    'q.curso': '“Slaytlarım arkamda görünsün istiyorum.”',
    'q.entrevista': '“İki koltuk, bir masa ve şık bir ortam.”',
    'q.stream': '“Video oyununun içinde görünmek istiyorum.”',
    'q.videoclip': '“Müzikle birlikte hareket eden ışıklar ve dev görüntüler.”',
    'q.comercial': '“Plajdaymışız gibi görünsün.”',
    'q.programa': '“Bir oturma alanı, bitkiler ve orkestra için yer lazım.”',
    'q.clima': '“Sizin bilgisayarda ekleyeceğiniz haritayı elimle göstereceğim.”',
    'q.concurso': '“Puanlar yarışmacıların arkasında kocaman görünmeli.”',
    'q.noticiero_local': '“Logomuzun olduğu bir haber masası istiyoruz.”',
    'q.noticiero': '“Sunucuların arkasında muhabirlerimizden canlı görüntü.”',
    'q.elecciones': '“Panelin arkasında canlı değişen dev sonuçlar.”',
    'l.cam': 'Kameralar',
    'l.luces': 'Işıklar',
    'l.audio': 'Ses',
    'l.set': 'Dekor',
    'l.croma': 'Yeşil perde',
    'l.led': 'LED ekranlar',
    'l.control': 'Reji odası',
    'l.prompter': 'Prompter',
    'l.grua': 'Vinçler',
    'd.cam': 'Her şeyi çeker. Büyük kanallar robot kamera ister.',
    'd.luces': 'İyi ışık gölgeleri yok eder, her şey pahalı görünür.',
    'd.audio': 'Ses iyi duyulmazsa kimse izlemez.',
    'd.set': 'Koltuklar ve masalar: evdeki izleyicinin gördüğü yer.',
    'd.croma': 'Yeşil renk istenen fonla değiştirilir: hava durumu böyle yapılır.',
    'd.led': 'Kişilerin arkasında gerçek video, bilgisayar hilesi yok.',
    'd.control': 'Yönetmen yayına hangi kameranın çıkacağını burada seçer.',
    'd.prompter': 'Sunucu kameraya bakarak metni okur.',
    'd.grua': 'Sette süzülen yukarıdan çekimler.',
    'i.cam.1': 'Tripodlu küçük kamera',
    'i.cam.2': 'İyi lensli iki kamera',
    'i.cam.3': 'Üç sinema kamerası',
    'i.cam.4': 'Tekerlekli stüdyo kameraları',
    'i.cam.5': 'Robot haber kameraları',
    'i.luces.1': 'Halka ışık',
    'i.luces.2': 'İki yumuşak ışık',
    'i.luces.3': 'Renkli LED paneller',
    'i.luces.4': 'Tavan ışık ızgarası',
    'i.luces.5': 'Motorlu ızgara ve ışık masası',
    'i.audio.1': 'Podcast mikrofonu',
    'i.audio.2': 'Dört mikrofon ve mikser',
    'i.audio.3': 'Kablosuz yaka mikrofonları',
    'i.audio.4': 'Ses yalıtımlı duvarlar',
    'i.audio.5': 'Dijital televizyon mikseri',
    'i.set.1': 'Masa ve koltuklar',
    'i.set.2': 'Bitkili tam salon',
    'i.set.3': 'Haber masası',
    'i.set.4': 'Işıklı, logolu kavisli masa',
    'i.croma.1': 'Yeşil kumaş',
    'i.croma.2': 'Köşesiz yeşil duvar',
    'i.croma.3': '3D sanal set',
    'i.led.1': 'Dev televizyon',
    'i.led.2': 'Ekran duvarı',
    'i.led.3': 'Kavisli LED duvar ve LED zemin',
    'i.control.1': 'Kurgu programlı bilgisayar',
    'i.control.2': 'Görüntü mikseri ve monitörler',
    'i.control.3': 'İnterkomlu reji odası',
    'i.control.4': 'Yedek güçlü merkez reji',
    'i.prompter.1': 'Metinli tablet',
    'i.prompter.2': 'Her kamerada prompter',
    'i.prompter.3': 'Haber odasına bağlı metin',
    'i.grua.1': 'Kaydırma rayı',
    'i.grua.2': 'Karşı ağırlıklı vinç',
    'i.grua.3': 'Dev teleskopik vinç',
    nota_pago: 'İstediği fon değilse daha az öder. 5 yıldızda bahşiş bırakır.', pr_yo_d5: 'Hızlı görev. Kusursuz: +{m}.', pr_fin2_5: 'Kusursuz! Müşteri çok memnun: +{m}.',
  };
  TRAD.id = {
    titulo: 'Studiomu',
    cerrar: 'Tutup',
    volver: 'Kembali',
    intro: 'Studiomu punya peralatan sendiri, terpisah dari peralatan acaramu. Klien datang merekam dan membayarmu.',
    'tab.grabar': 'Klien',
    'tab.equipos': 'Peralatan',
    acc_pedidos: 'Klien ingin merekam: {n}',
    acc_grabando: 'Sedang merekam: {n}',
    acc_nada: 'Belum ada pesanan hari ini. Lewati hari, nanti datang lagi.',
    acc_problema: 'Ada masalah di sebuah rekaman!',
    acc_cerrado: 'Terbuka dengan Kantor: orang dan peralatan {n} dari {m}',
    etapa: 'Tahap {n} dari {m}',
    faltan: 'Kurang {n} bintang untuk tahap {e}',
    faltan_nota: 'Setiap klien memberi 1 sampai 5 bintang. Klien dari tahap sebelumnya nilainya lebih kecil.',
    tope: 'Kamu sudah di tahap tertinggi.',
    sube_trae: 'Di tahap berikutnya hadir: {lista}',
    'et.1': 'Pojok podcast',
    'et.2': 'Studio konten',
    'et.3': 'Studio komersial',
    'et.4': 'Studio televisi',
    'et.5': 'Rumah berita',
    ganado: 'Pendapatan',
    hechas: 'Rekaman',
    promedio: 'Ulasan',
    sin_opinion: 'Belum ada ulasan',
    en_estudio: 'Direkam di studiomu',
    pedidos: 'Ingin merekam',
    sets: 'Set kosong: {n} dari {m}',
    sin_pedidos: 'Belum ada pesanan. Besok mungkin ada klien baru.',
    dias: 'Hari: {n}',
    vence: 'Berakhir dalam (hari): {n}',
    vence_hoy: 'Hari terakhir untuk menerima',
    queda: 'Sisa hari: {n}',
    listo: 'Studiomu punya semua yang diminta',
    falta_n: 'Perlu ditingkatkan: {lista}',
    ver: 'Lihat',
    no_gracias: 'Tidak usah',
    cancelar: 'Batal',
    cancelar_q: 'Batalkan rekaman ini? Kamu tidak dibayar dan ratingmu turun.',
    cancelar_si: 'Ya, batalkan',
    lleno: 'Semua setmu terpakai. Tunggu satu rekaman selesai.',
    necesita: 'Kebutuhannya',
    pide_nivel: 'Minta level {n}',
    tienes_nivel: 'Levelmu {n}',
    no_tienes: 'Belum punya',
    de_mas: 'Lebih bagus dari permintaan: bayarannya lebih',
    fondo: 'Latar belakangnya apa?',
    fondo_pide: 'Kata klien:',
    fondo_elige: 'Pilih latar untuk mulai merekam.',
    fondo_falta: 'Belum punya',
    'fo.pared': 'Dinding polos',
    'fo.set': 'Dekorasi',
    'fo.croma': 'Layar hijau',
    'fo.led': 'Layar LED',
    te_paga: 'Membayar',
    grabar: 'Rekam',
    fondo_r2: 'Latarnya pas! {cliente} sudah merekam di studiomu.',
    fondo_r1: 'Latarnya lumayan. {cliente} sudah merekam di studiomu.',
    fondo_r0: 'Bukan latar yang diinginkan {cliente}: bayarannya berkurang.',
    rechazada: 'Pesanan ditolak.',
    cancelada: 'Rekaman dibatalkan.',
    falta_msg: 'Tingkatkan peralatanmu dulu untuk pesanan ini.',
    no_existe: 'Pesanan itu sudah tidak ada.',
    eq_intro: 'Peralatan ini khusus studio: tidak dibawa ke acara, tidak makan tempat di gudang, dan tidak aus.',
    nivel: 'Level {n} dari {m}',
    sin_eq: 'Belum punya',
    sigue: 'Berikutnya: {item}',
    comprar: 'Beli {m}',
    mejorar: 'Upgrade {m}',
    al_maximo: 'Sudah yang terbaik',
    pide_etapa: 'Terbuka di tahap {n}',
    falta_dinero: 'Kurang {m}',
    comprado: 'Beres: kamu sekarang punya {item}.',
    problema: 'Ada masalah di set!',
    atender: 'Atasi',
    pr_que: 'Kamu mau apa?',
    pr_yo: 'Atasi sendiri!',
    pr_yo_d: 'Tantangan cepat. Kalau sempurna: +{m} dan satu bintang lagi.',
    pr_usado: 'Kesempatanmu sudah dipakai.',
    pr_tec: 'Panggil teknisi: {m}',
    pr_tec_d: 'Dia membereskannya tanpa ketahuan.',
    pr_nada: 'Biarkan saja',
    pr_nada_d: 'Klien menyadarinya: kurang satu bintang.',
    pr_fin2: 'Sempurna! Klien senang: +{m} dan satu bintang lagi.',
    pr_fin1: 'Baru beres setengah. Rekaman berlanjut.',
    pr_fin0: 'Gagal. Klien menyadarinya: kurang satu bintang.',
    pr_fintec: 'Teknisi sudah membereskan. Rekaman berlanjut.',
    pr_finnada: 'Rekaman berlanjut, tapi klien menyadarinya.',
    seguir: 'Lanjut',
    sin_dinero_tec: 'Uangmu tidak cukup untuk teknisi.',
    'pr.sombras.t': 'Bayangan di layar hijau',
    'pr.sombras.d': 'Cahaya tidak rata, terlihat bayangan dan kerutan: latar palsunya jadi belang. Samakan lampunya.',
    'pr.rayas.t': 'Garis-garis di layar LED',
    'pr.rayas.d': 'Kamera menangkap garis bergerak di layar belakang. Atasi dengan fokus yang pas.',
    'pr.zumbido.t': 'Dengung di mikrofon',
    'pr.zumbido.d': 'Peralatan di set mengganggu suara nirkabel. Atur level mixernya.',
    'pr.guion.t': 'Teleprompter berantakan',
    'pr.guion.d': 'Halaman naskah termuat acak dan presenter segera tampil. Urutkan.',
    'pr.intercom.t': 'Interkom mati',
    'pr.intercom.d': 'Kamera tidak bisa dengar sutradara. Beri tanda lampu, sesuai urutan, kamera mana yang tayang.',
    'pr.tablero.t': 'Panel kontrol mulai ulang',
    'pr.tablero.d': 'Listrik mati sebentar. Nyalakan lagi semuanya dengan urutan yang benar.',
    'pr.grua.t': 'Crane kehilangan presenter',
    'pr.grua.d': 'Pemberat belakang kurang dan crane bergerak sendiri. Bingkai ulang presenternya.',
    'pr.nombres.t': 'Nama-namanya tertukar',
    'pr.nombres.d': 'Label nama tidak cocok dengan tamunya. Pasang nama yang benar untuk tiap orang.',
    'pr.master.t': 'Jaringan TV segera menyambungmu',
    'pr.master.d': 'Sinyal masuk beberapa detik lagi. Pindahkan tepat waktu.',
    log_abre: 'Studiomu siap! Ada kamera, mikrofon, dan lampu sendiri untuk rekam podcast: cek di Beranda.',
    log_cambio: 'Studiomu kini punya peralatan sendiri. Peralatan acaramu tidak dipakai lagi di sana.',
    log_acepta: '{cliente} merekam di studiomu ({tipo}): kamu akan terima {monto}.',
    log_fin: '{cliente} selesai merekam di studiomu ({tipo}) dan membayar {monto}. Bintang: {n} dari 5.',
    log_etapa: 'Studiomu naik tahap! Sekarang jadi: {etapa}.',
    log_problema: 'Ada masalah di studiomu dengan {cliente}. Atasi sebelum lewati hari.',
    log_nadie: 'Tidak ada yang mengatasi masalah {cliente}: klien menyadarinya.',
    'tp.podcast': 'Podcast',
    'tp.fotos': 'Foto produk',
    'tp.casting': 'Casting',
    'tp.curso': 'Kursus online',
    'tp.entrevista': 'Wawancara',
    'tp.stream': 'Stream game',
    'tp.videoclip': 'Video musik',
    'tp.comercial': 'Iklan',
    'tp.programa': 'Acara bincang-bincang',
    'tp.clima': 'Prakiraan cuaca',
    'tp.concurso': 'Acara kuis',
    'tp.noticiero_local': 'Berita lokal',
    'tp.noticiero': 'Berita jaringan TV besar',
    'tp.elecciones': 'Siaran khusus pemilu',
    'q.podcast': '“Kami ingin merasa seperti di ruang tamu rumah.”',
    'q.fotos': '“Jangan ada yang mengalihkan: yang terlihat cuma produknya.”',
    'q.casting': '“Latarnya yang simpel saja: kami hanya melihat aktornya.”',
    'q.curso': '“Saya mau slide saya terlihat di belakang saya.”',
    'q.entrevista': '“Dua sofa, satu meja, dan suasana elegan.”',
    'q.stream': '“Saya mau tampil di dalam gimnya.”',
    'q.videoclip': '“Lampu dan video raksasa yang bergerak ikut musik.”',
    'q.comercial': '“Buat seolah-olah kami di pantai.”',
    'q.programa': '“Kami butuh ruang tamu, tanaman, dan tempat untuk band.”',
    'q.clima': '“Saya akan menunjuk peta yang kalian pasang lewat komputer.”',
    'q.concurso': '“Skornya harus terlihat besar sekali di belakang peserta.”',
    'q.noticiero_local': '“Kami mau meja berita dengan logo kami.”',
    'q.noticiero': '“Video langsung koresponden kami di belakang para presenter.”',
    'q.elecciones': '“Hasil raksasa yang berubah langsung di belakang para panelis.”',
    'l.cam': 'Kamera',
    'l.luces': 'Lampu',
    'l.audio': 'Suara',
    'l.set': 'Dekorasi',
    'l.croma': 'Layar hijau',
    'l.led': 'Layar LED',
    'l.control': 'Ruang kontrol',
    'l.prompter': 'Teleprompter',
    'l.grua': 'Crane',
    'd.cam': 'Merekam semuanya. Jaringan TV besar minta kamera robot.',
    'd.luces': 'Cahaya bagus menghilangkan bayangan dan membuat semua tampak mewah.',
    'd.audio': 'Kalau suaranya tidak jelas, tak ada yang mau menonton.',
    'd.set': 'Sofa dan meja: tempat yang dilihat penonton di rumah.',
    'd.croma': 'Warna hijau diganti latar apa saja: begitulah prakiraan cuaca dibuat.',
    'd.led': 'Video asli di belakang orang, tanpa trik komputer.',
    'd.control': 'Tempat sutradara memilih kamera yang tayang.',
    'd.prompter': 'Presenter membaca naskah sambil menatap kamera.',
    'd.grua': 'Gambar dari atas yang melayang di set.',
    'i.cam.1': 'Kamera kompak dengan tripod',
    'i.cam.2': 'Dua kamera berlensa bagus',
    'i.cam.3': 'Tiga kamera sinema',
    'i.cam.4': 'Kamera studio beroda',
    'i.cam.5': 'Kamera robot berita',
    'i.luces.1': 'Ring light',
    'i.luces.2': 'Dua lampu lembut',
    'i.luces.3': 'Panel LED warna-warni',
    'i.luces.4': 'Rangka lampu di langit-langit',
    'i.luces.5': 'Rangka lampu bermotor dan konsol lampu',
    'i.audio.1': 'Mikrofon podcast',
    'i.audio.2': 'Empat mikrofon dan mixer',
    'i.audio.3': 'Mikrofon jepit nirkabel',
    'i.audio.4': 'Dinding kedap suara',
    'i.audio.5': 'Mixer digital televisi',
    'i.set.1': 'Meja dan sofa',
    'i.set.2': 'Ruang tamu lengkap dengan tanaman',
    'i.set.3': 'Meja berita',
    'i.set.4': 'Meja lengkung berlampu dan berlogo',
    'i.croma.1': 'Kain hijau',
    'i.croma.2': 'Dinding hijau tanpa sudut',
    'i.croma.3': 'Set virtual 3D',
    'i.led.1': 'TV raksasa',
    'i.led.2': 'Dinding layar',
    'i.led.3': 'Dinding LED lengkung dan lantai LED',
    'i.control.1': 'Komputer dengan program switching',
    'i.control.2': 'Video switcher dan monitor',
    'i.control.3': 'Ruang kontrol dengan interkom',
    'i.control.4': 'Kontrol pusat dengan daya cadangan',
    'i.prompter.1': 'Tablet berisi naskah',
    'i.prompter.2': 'Teleprompter di tiap kamera',
    'i.prompter.3': 'Naskah tersambung ke redaksi',
    'i.grua.1': 'Rel geser',
    'i.grua.2': 'Crane dengan pemberat',
    'i.grua.3': 'Crane teleskopik raksasa',
    nota_pago: 'Kalau latarnya salah, bayarannya berkurang. Dengan 5 bintang ada tip.', pr_yo_d5: 'Tantangan cepat. Sempurna: +{m}.', pr_fin2_5: 'Sempurna! Klien senang: +{m}.',
  };
  TRAD['zh-CN'] = {
    titulo: '你的演播室',
    cerrar: '关闭',
    volver: '返回',
    intro: '演播室有自己的设备，和活动设备分开。客户来拍摄，付钱给你。',
    'tab.grabar': '客户',
    'tab.equipos': '设备',
    acc_pedidos: '想拍摄的客户：{n}',
    acc_grabando: '正在拍摄：{n}',
    acc_nada: '今天没有订单。进入下一天会有新订单。',
    acc_problema: '有一场拍摄出问题了！',
    acc_cerrado: '有办公室后开放：人员和设备 {n}/{m}',
    etapa: '阶段 {n}/{m}',
    faltan: '还差 {n} 颗星到阶段 {e}',
    faltan_nota: '每位客户会给 1 到 5 颗星。之前阶段的客户算得更少。',
    tope: '你已达到最高阶段。',
    sube_trae: '下一阶段开放：{lista}',
    'et.1': '播客角',
    'et.2': '内容工作室',
    'et.3': '商业演播室',
    'et.4': '电视演播室',
    'et.5': '新闻中心',
    ganado: '收入',
    hechas: '拍摄数',
    promedio: '评价',
    sin_opinion: '暂无评价',
    en_estudio: '演播室拍摄中',
    pedidos: '想来拍摄',
    sets: '空闲场地：{n}/{m}',
    sin_pedidos: '还没有订单。明天可能会有新客户。',
    dias: '天数：{n}',
    vence: '剩余期限（天）：{n}',
    vence_hoy: '今天是接单最后一天',
    queda: '剩余天数：{n}',
    listo: '所需设备你都有',
    falta_n: '你还需升级：{lista}',
    ver: '查看订单',
    no_gracias: '不用了',
    cancelar: '取消',
    cancelar_q: '取消这次拍摄？你拿不到报酬，评价也会下降。',
    cancelar_si: '是，取消',
    lleno: '场地都占满了。等一场拍摄结束。',
    necesita: '客户需要',
    pide_nivel: '要求 {n} 级',
    tienes_nivel: '你是 {n} 级',
    no_tienes: '你还没有',
    de_mas: '超出要求：报酬更高',
    fondo: '背景用什么？',
    fondo_pide: '客户说：',
    fondo_elige: '选好背景才能开拍。',
    fondo_falta: '你没有',
    'fo.pared': '纯色墙',
    'fo.set': '布景',
    'fo.croma': '绿幕',
    'fo.led': 'LED 屏',
    te_paga: '付给你',
    grabar: '开拍',
    fondo_r2: '背景完美！{cliente}正在你的演播室拍摄。',
    fondo_r1: '背景还行。{cliente}正在你的演播室拍摄。',
    fondo_r0: '这不是{cliente}想要的背景：报酬减少。',
    rechazada: '已拒绝订单。',
    cancelada: '已取消拍摄。',
    falta_msg: '接这个订单需要先升级设备。',
    no_existe: '该订单已不存在。',
    eq_intro: '这些设备只属于演播室：不去活动，不占仓库，也不会磨损。',
    nivel: '等级 {n}/{m}',
    sin_eq: '未拥有',
    sigue: '下一件：{item}',
    comprar: '购买 {m}',
    mejorar: '升级 {m}',
    al_maximo: '已是最好',
    pide_etapa: '阶段 {n} 解锁',
    falta_dinero: '还差 {m}',
    comprado: '好了：你已拥有{item}。',
    problema: '片场出问题了！',
    atender: '处理',
    pr_que: '你怎么办？',
    pr_yo: '自己解决！',
    pr_yo_d: '快速挑战。完美完成：+{m}，再加一颗星。',
    pr_usado: '你已经试过了。',
    pr_tec: '叫技术员：{m}',
    pr_tec_d: '悄悄修好，没人发现。',
    pr_nada: '就这样吧',
    pr_nada_d: '客户会发现：少一颗星。',
    pr_fin2: '完美！客户很满意：+{m}，再加一颗星。',
    pr_fin1: '只解决了一半。拍摄继续。',
    pr_fin0: '没成功。客户发现了：少一颗星。',
    pr_fintec: '技术员修好了。拍摄继续。',
    pr_finnada: '拍摄继续，但客户发现了。',
    seguir: '继续',
    sin_dinero_tec: '钱不够请技术员。',
    'pr.sombras.t': '绿幕上有阴影',
    'pr.sombras.d': '打光不匀，有阴影和褶皱，合成背景出现斑块。需要把灯光调匀。',
    'pr.rayas.t': 'LED 屏出现条纹',
    'pr.rayas.d': '镜头里后面的屏幕有滚动条纹。把焦点对准就能解决。',
    'pr.zumbido.t': '话筒有嗡嗡声',
    'pr.zumbido.d': '片场设备干扰无线声音。需要调好调音台。',
    'pr.guion.t': '提词器内容乱了',
    'pr.guion.d': '稿件页面顺序乱了，主持人马上要上场。快排好顺序。',
    'pr.intercom.t': '通话系统没声了',
    'pr.intercom.d': '摄像师听不到导播。要按顺序亮灯，告诉他们哪台上播。',
    'pr.tablero.t': '控制台重启了',
    'pr.tablero.d': '停电了一秒。要按正确顺序重新开机。',
    'pr.grua.t': '摇臂拍丢了主持人',
    'pr.grua.d': '后面配重不够，摇臂自己动了。重新对好画面。',
    'pr.nombres.t': '人名标错了',
    'pr.nombres.d': '名字条和嘉宾对不上。给每人配上自己的名字。',
    'pr.master.t': '电视台马上切给你',
    'pr.master.d': '信号几秒后接入。必须准时切换。',
    log_abre: '你的演播室准备好了！自带摄像机、话筒和灯，可以录播客：到首页看看。',
    log_cambio: '演播室现在有自己的设备了。活动设备不再在那里使用。',
    log_acepta: '{cliente}在你的演播室拍摄（{tipo}）：将收入 {monto}。',
    log_fin: '{cliente}在你的演播室拍完了（{tipo}）：付给你 {monto}。星级：{n}/5。',
    log_etapa: '你的演播室升级了！现在是：{etapa}。',
    log_problema: '演播室里{cliente}的拍摄出问题了。进入下一天前处理好。',
    log_nadie: '{cliente}的问题没人处理：客户发现了。',
    'tp.podcast': '播客',
    'tp.fotos': '产品拍摄',
    'tp.casting': '试镜',
    'tp.curso': '网课',
    'tp.entrevista': '访谈',
    'tp.stream': '游戏直播',
    'tp.videoclip': '音乐视频',
    'tp.comercial': '广告片',
    'tp.programa': '访谈节目',
    'tp.clima': '天气预报',
    'tp.concurso': '竞赛节目',
    'tp.noticiero_local': '本地新闻',
    'tp.noticiero': '大台新闻',
    'tp.elecciones': '大选特别节目',
    'q.podcast': '“我们想要像在家里客厅一样的感觉。”',
    'q.fotos': '“别有任何干扰：只能看到产品。”',
    'q.casting': '“背景简单点：我们只看演员。”',
    'q.curso': '“我想让我的课件显示在身后。”',
    'q.entrevista': '“两张沙发、一张桌子，环境要雅致。”',
    'q.stream': '“我想出现在游戏里面。”',
    'q.videoclip': '“灯光和巨型画面要跟着音乐动。”',
    'q.comercial': '“要看起来像我们在海滩上。”',
    'q.programa': '“我们需要客厅、绿植，还有乐队的位置。”',
    'q.clima': '“我要指着你们用电脑加上去的地图讲。”',
    'q.concurso': '“比分要在选手身后显示得超大。”',
    'q.noticiero_local': '“我们想要一张带自家台标的新闻桌。”',
    'q.noticiero': '“主播身后要有记者的现场画面。”',
    'q.elecciones': '“嘉宾身后要有实时变化的巨大结果。”',
    'l.cam': '摄像机',
    'l.luces': '灯光',
    'l.audio': '声音',
    'l.set': '布景',
    'l.croma': '绿幕',
    'l.led': 'LED 屏',
    'l.control': '导播间',
    'l.prompter': '提词器',
    'l.grua': '摇臂',
    'd.cam': '拍下一切。大电视台要求机器人摄像机。',
    'd.luces': '好灯光能消除阴影，让一切显得高级。',
    'd.audio': '声音听不清，就没人看。',
    'd.set': '沙发和桌子：观众在家看到的场景。',
    'd.croma': '绿色可换成任何背景：天气预报就是这么做的。',
    'd.led': '人身后是真实画面，不用电脑特效。',
    'd.control': '导演在这里选播哪台摄像机。',
    'd.prompter': '主持人看着镜头念稿。',
    'd.grua': '在片场上空滑行的俯拍镜头。',
    'i.cam.1': '带三脚架的小型摄像机',
    'i.cam.2': '两台好镜头摄像机',
    'i.cam.3': '三台电影摄影机',
    'i.cam.4': '带轮演播室摄像机',
    'i.cam.5': '新闻机器人摄像机',
    'i.luces.1': '环形灯',
    'i.luces.2': '两盏柔光灯',
    'i.luces.3': '彩色 LED 灯板',
    'i.luces.4': '顶棚灯架',
    'i.luces.5': '电动灯架和灯光台',
    'i.audio.1': '播客话筒',
    'i.audio.2': '四支话筒和调音台',
    'i.audio.3': '无线领夹话筒',
    'i.audio.4': '隔音墙',
    'i.audio.5': '电视数字调音台',
    'i.set.1': '桌子和沙发',
    'i.set.2': '带绿植的整套客厅',
    'i.set.3': '新闻桌',
    'i.set.4': '带灯光台标的弧形桌',
    'i.croma.1': '绿布',
    'i.croma.2': '无缝绿墙',
    'i.croma.3': '3D 虚拟布景',
    'i.led.1': '巨型电视',
    'i.led.2': '拼接屏墙',
    'i.led.3': '弧形 LED 墙和 LED 地屏',
    'i.control.1': '装有切换软件的电脑',
    'i.control.2': '切换台和监视器',
    'i.control.3': '带通话系统的导播间',
    'i.control.4': '带备用电源的总控',
    'i.prompter.1': '装稿子的平板',
    'i.prompter.2': '每机配提词器',
    'i.prompter.3': '连通编辑部的稿件',
    'i.grua.1': '滑轨',
    'i.grua.2': '配重摇臂',
    'i.grua.3': '巨型伸缩摇臂',
    nota_pago: '背景不对就少付钱。拿到 5 颗星会给小费。', pr_yo_d5: '快速挑战。完美：+{m}。', pr_fin2_5: '完美！客户很高兴：+{m}。',
  };
  function idioma() {
    let i = null;
    try { i = root.I18N && root.I18N.idioma; } catch (e) { i = null; }
    if (!i || TRAD[i]) return i || 'es';
    const b = String(i).toLowerCase().split('-')[0];
    return Object.keys(TRAD).find((c) => c.toLowerCase().split('-')[0] === b) || 'es';
  }
  const poner = (s, p) => (p ? String(s).replace(/\{(\w+)\}/g, (m, x) => (p[x] !== undefined && p[x] !== null ? p[x] : m)) : s);
  function t(k, p) { const d = TRAD[idioma()] || TRAD.es; return poner(d[k] !== undefined ? d[k] : TRAD.es[k] !== undefined ? TRAD.es[k] : k, p); }
  // Para el registro del juego (avisos con { k, p }): español en Game.TEXTOS y los otros idiomas en los diccionarios ya cargados
  function registrarTextos() {
    Object.keys(TRAD.es).forEach((k) => { G.TEXTOS[PREF + k] = TRAD.es[k]; });
    const J = root.I18N_JUEGO;
    if (J) Object.keys(TRAD).forEach((c) => { if (c !== 'es' && J[c]) Object.keys(TRAD[c]).forEach((k) => { J[c][PREF + k] = TRAD[c][k]; }); });
  }
  registrarTextos();
  const esc = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dinero = (n) => (root.I18N && root.I18N.money ? root.I18N.money(n) : G.money(n));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* =========================================================
     Reglas (sin pantalla: se prueban en Node)
     ========================================================= */
  const ent = (v, a, b, d) => { v = Math.floor(Number(v)); return isFinite(v) ? clamp(v, a, b) : d; };
  const esIntento = (s) => !!(s && (s.intento === true || (G.esIntento && G.esIntento(s))));
  // Número al azar 0..1 propio (hash de la semilla de la renta + contador)
  function azar(r) {
    r.n = (r.n + 1) | 0;
    let h = (r.sem ^ Math.imul(r.n, 0x9E3779B1)) | 0;
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  const entre = (r, a, b) => a + Math.floor(azar(r) * (b - a + 1));
  const elegir = (r, xs) => xs[Math.floor(azar(r) * xs.length)];

  /* s.renta = { v: 2, sem, n (azar), idc, abierto, eq: { linea: nivel }, prest (estrellas juntadas), etapa,
     pedidos: [{ id, tipo, cli, dias, vence (día), pago (base total) }],
     activas: [{ id, tipo, cli, desde, hasta (día en que termina), pago, est, fondo, prob: null | { k, int (ya usó el mini reto) } }],
     total, hechas, opiniones (con las canceladas), estrellas (suma), famaDia }
     v1 (envivo-v76) usaba los equipos de los eventos: al cargar se conservan lo ganado, las opiniones y las rentas en curso (pagan lo
     acordado) y los equipos quedan libres. */
  function estado(s) {
    let r = s.renta;
    if (!r || typeof r !== 'object' || Array.isArray(r)) r = s.renta = {};
    if (!Number.isInteger(r.sem)) r.sem = ((Number(s.seed) || 1) ^ 0x5E27A) | 0;
    r.n = ent(r.n, 0, 2e9, 0); r.idc = ent(r.idc, 0, 2e9, 0);
    r.total = ent(r.total, 0, 1e12, 0); r.hechas = ent(r.hechas, 0, 1e9, 0); r.estrellas = ent(r.estrellas, 0, 5e9, 0); r.opiniones = ent(r.opiniones, 0, 1e9, r.hechas);
    r.famaDia = ent(r.famaDia, -99, 1e9, -99); r.abierto = r.abierto ? 1 : 0;
    const v1 = r.v !== 2 && !!r.abierto;
    if (r.v !== 2) { r.v = 2; r.prest = r.estrellas; r.pedidos = []; }
    r.prest = ent(r.prest, 0, 5e9, 0);
    r.etapa = ent(r.etapa, 1, ETAPAS.length, 1);
    const eq = r.eq && typeof r.eq === 'object' ? r.eq : {};
    r.eq = {};
    LS.forEach((l) => { r.eq[l] = ent(eq[l], LINEAS[l].p[0] === 0 ? 1 : 0, LINEAS[l].p.length, LINEAS[l].p[0] === 0 ? 1 : 0); });
    const ok = (p) => p && typeof p === 'object' && Object.prototype.hasOwnProperty.call(TIPOS, p.tipo) && typeof p.cli === 'string' && Number.isInteger(p.id) && Number.isFinite(p.pago) && p.pago >= 0;
    r.pedidos = (Array.isArray(r.pedidos) ? r.pedidos : []).filter((p) => ok(p) && p.dias >= 1 && Number.isInteger(p.vence)).slice(0, AJUSTE.pedidosMax);
    r.activas = (Array.isArray(r.activas) ? r.activas : []).filter((a) => ok(a) && Number.isInteger(a.desde) && Number.isInteger(a.hasta) && Number.isInteger(a.est) && a.est >= 1 && a.est <= 5).slice(0, 3);
    r.activas.forEach((a) => {
      delete a.eq;
      if (!Object.prototype.hasOwnProperty.call(FONDOS, a.fondo)) a.fondo = 'pared';
      a.prob = a.prob && Object.prototype.hasOwnProperty.call(PROBLEMAS, a.prob.k) ? { k: a.prob.k, int: a.prob.int ? 1 : 0 } : null;
    });
    if (v1) {
      while (r.etapa < ETAPAS.length && r.prest >= ETAPAS[r.etapa].pide) r.etapa++;
      if (!esIntento(s)) { nuevoPedido(s, r, true); nuevoPedido(s, r, true); G.log(s, PREF + 'log_cambio'); }
    }
    return r;
  }
  const nivelLocal = (s) => G.venue(s).nivel;
  function desbloqueado(s) { return !!s && !esIntento(s) && !!s.renta && !!s.renta.abierto; }
  const cupos = (s) => ETAPAS[estado(s).etapa - 1].sets;
  const promedio = (r) => (r.opiniones ? r.estrellas / r.opiniones : 0);

  /* ---------- Equipos del estudio ---------- */
  // Precio del siguiente nivel de una línea (null si ya está al máximo)
  const precio = (s, l) => { const n = estado(s).eq[l]; return n < LINEAS[l].p.length ? LINEAS[l].p[n] : null; };
  const etapaPara = (n) => Math.max(1, n - 1);   // desde qué etapa se compra el nivel n
  function mejorar(s, l) {
    if (!desbloqueado(s) || !LINEAS[l]) return no('no_existe');
    const r = estado(s), m = precio(s, l), n = r.eq[l] + 1;
    if (m === null) return no('al_maximo');
    if (r.etapa < etapaPara(n)) return no('pide_etapa', { n: etapaPara(n) });
    if (s.money < m) return no('falta_dinero', { m: dinero(m - s.money) });
    s.money -= m; r.eq[l] = n;
    return { ok: true, nivel: n, precio: m, msg: t('comprado', { item: t('i.' + l + '.' + n) }) };
  }

  /* ---------- Plan de una grabación ----------
     → { ok, req: [{ l, n (pide), hay, falta }], faltan, fondos: [{ k, hay }], pago, estrellas (si no pasa nada), propina } */
  function plan(s, pedido, fondo) {
    const d = TIPOS[pedido.tipo], eq = estado(s).eq;
    const req = Object.keys(d.req).map((l) => ({ l, n: d.req[l], hay: eq[l], falta: eq[l] < d.req[l] }));
    const faltan = req.filter((x) => x.falta);
    const fondos = Object.keys(FONDOS).map((k) => ({ k, hay: !FONDOS[k] || eq[FONDOS[k]] > 0 }));
    const sobra = req.reduce((a, x) => a + Math.max(0, x.hay - x.n), 0);
    const cae = !fondo ? null : d.fondo[0] === fondo ? 2 : d.fondo.includes(fondo) ? 1 : 0;
    const base = pedido.pago * (1 + AJUSTE.porNivel * Math.min(AJUSTE.nivelMax, sobra)) * (cae === 0 ? AJUSTE.fondoMalo : 1);
    const pago = Math.round(base / 5) * 5;
    const est = clamp(Math.round((cae === 2 ? 4.2 : cae === 0 ? 2.2 : 3.2) + 0.6 * Math.min(1, sobra / req.length)), 1, 5);
    return { ok: !faltan.length && !!fondo && fondos.some((f) => f.k === fondo && f.hay), req, faltan, fondos, cae, pago, estrellas: est, propina: est >= 5 ? Math.round(pago * AJUSTE.propina) : 0 };
  }
  const puede = (r, tipo) => Object.keys(TIPOS[tipo].req).every((l) => r.eq[l] >= TIPOS[tipo].req[l]);

  /* ---------- Pedidos ---------- */
  function nuevoPedido(s, r, facil) {
    const abiertos = r.pedidos.concat(r.activas).map((p) => p.tipo);
    let ks = Object.keys(TIPOS).filter((k) => TIPOS[k].e <= r.etapa && !abiertos.includes(k));
    // La mayoría se puede hacer con lo que tienes; el resto te muestra qué te conviene comprar
    if (facil || azar(r) < AJUSTE.probFacil) { const p = ks.filter((k) => puede(r, k)); if (p.length) ks = p; }
    if (!ks.length) return null;
    // Los clientes de tu etapa llegan más que los de etapas anteriores
    const bolsa = []; ks.forEach((k) => { for (let i = Math.max(1, 4 - 2 * (r.etapa - TIPOS[k].e)); i > 0; i--) bolsa.push(k); });
    const tipo = elegir(r, bolsa), d = TIPOS[tipo], dias = entre(r, d.dias[0], d.dias[1]);
    const pago = Math.round(d.pago * dias * (0.9 + 0.2 * azar(r)) / 5) * 5;
    const p = { id: ++r.idc, tipo, cli: elegir(r, d.cli), dias, vence: s.day + entre(r, AJUSTE.vence[0], AJUSTE.vence[1]), pago };
    r.pedidos.push(p);
    return p;
  }
  function abrirSiToca(s, r) {
    if (r.abierto || nivelLocal(s) < AJUSTE.nivelLocal) return;
    r.abierto = 1;
    nuevoPedido(s, r, true); nuevoPedido(s, r, true);
    G.aviso(s, 'renta', PREF + 'log_abre');
  }
  const ref = (a) => ({ cliente: a.cli, tipo: { k: PREF + 'tp.' + a.tipo } });
  const porDia = (a) => a.pago / Math.max(1, a.hasta - a.desde);
  const costoTecnico = (a) => Math.max(AJUSTE.tecnico[1], Math.round(porDia(a) * AJUSTE.tecnico[0] / 5) * 5);
  const premioReto = (a) => Math.max(5, Math.round(porDia(a) * AJUSTE.premioReto / 5) * 5);
  function quizasProblema(r, a) {
    if (a.prob || azar(r) >= AJUSTE.probProblema) return;
    const ks = Object.keys(PROBLEMAS).filter((k) => k !== a.ult && PROBLEMAS[k].si(a));
    if (ks.length) { a.prob = { k: elegir(r, ks), int: 0 }; a.ult = a.prob.k; }
  }
  const nota = (a, d) => { a.est = clamp(a.est + d, 1, 5); };
  // Estrellas que suman para la etapa: las de clientes de etapas anteriores valen menos (así crecer depende de los equipos)
  const prestigio = (r, a) => { const d = r.etapa - TIPOS[a.tipo].e; return d <= 0 ? a.est : d === 1 ? Math.ceil(a.est / 2) : 1; };
  function terminar(s, r, a) {
    const pago = a.pago + (a.est >= 5 ? Math.round(a.pago * AJUSTE.propina) : 0);
    s.money += pago; r.total += pago; r.hechas++; r.opiniones++; r.estrellas += a.est; r.prest += prestigio(r, a);
    if (a.est >= 5 && s.day - r.famaDia >= AJUSTE.famaCada) { r.famaDia = s.day; s.rep = (Number(s.rep) || 0) + 1; }
    G.aviso(s, 'renta', PREF + 'log_fin', Object.assign(ref(a), { monto: G.money(pago), n: a.est }));
    if (r.etapa < ETAPAS.length && r.prest >= ETAPAS[r.etapa].pide) {
      r.etapa++;
      G.aviso(s, 'renta', PREF + 'log_etapa', { etapa: { k: PREF + 'et.' + r.etapa } });
    }
  }
  // Las grabaciones que terminan se cobran antes de revisar la quiebra
  function cobrosDelDia(s) {
    const r = estado(s);
    r.activas.forEach((a) => { if (a.prob) { nota(a, -1); a.prob = null; G.aviso(s, 'renta', PREF + 'log_nadie', ref(a)); } });
    const fin = r.activas.filter((a) => s.day >= a.hasta);
    r.activas = r.activas.filter((a) => s.day < a.hasta);
    fin.forEach((a) => terminar(s, r, a));
  }
  // viaje: días que pasan seguidos en un evento internacional (el jugador no puede atender el estudio: no salen problemas)
  function alNuevoDia(s, viaje) {
    const r = estado(s);
    abrirSiToca(s, r);
    if (!r.abierto) return;
    r.activas.forEach((a) => { if (s.day >= a.desde) { if (!viaje) quizasProblema(r, a); if (a.prob) G.aviso(s, 'renta', PREF + 'log_problema', ref(a)); } });
    r.pedidos = r.pedidos.filter((p) => s.day < p.vence);
    const nada = !r.pedidos.some((p) => puede(r, p.tipo));
    if (r.pedidos.length < AJUSTE.pedidosMax && azar(r) < AJUSTE.probPedido + AJUSTE.probEstrella * promedio(r)) nuevoPedido(s, r, nada);
  }
  function no(k, p) { return { ok: false, k, msg: t(k, p) }; }
  function aceptar(s, id, fondo) {
    if (!desbloqueado(s)) return no('no_existe');
    const r = estado(s), p = r.pedidos.find((x) => x.id === id);
    if (!p) return no('no_existe');
    if (r.activas.length >= cupos(s)) return no('lleno');
    const pl = plan(s, p, fondo);
    if (pl.faltan.length) return no('falta_msg');
    if (!pl.ok) return no('fondo_elige');
    const a = { id: p.id, tipo: p.tipo, cli: p.cli, desde: s.day, hasta: s.day + p.dias, pago: pl.pago, est: pl.estrellas, fondo, prob: null };
    r.activas.push(a);
    r.pedidos = r.pedidos.filter((x) => x !== p);
    quizasProblema(r, a);
    G.log(s, PREF + 'log_acepta', Object.assign(ref(a), { monto: G.money(pl.pago) }));
    return { ok: true, renta: a, msg: t('fondo_r' + pl.cae, { cliente: p.cli }) };
  }
  function rechazar(s, id) {
    const r = estado(s), n = r.pedidos.length;
    r.pedidos = r.pedidos.filter((p) => p.id !== id);
    return r.pedidos.length < n ? { ok: true, msg: t('rechazada') } : no('no_existe');
  }
  function cancelar(s, id) {
    const r = estado(s), a = r.activas.find((x) => x.id === id);
    if (!a) return no('no_existe');
    r.activas = r.activas.filter((x) => x !== a);
    r.opiniones++; r.estrellas++;
    return { ok: true, msg: t('cancelada') };
  }
  /* ---------- Resolver un problema ----------
     como: 'nada' | 'tecnico' | 'reto' (con la nota 2, 1 o 0 del mini reto; antes hay que llamar a empezarReto) */
  function empezarReto(s, id) {
    const a = estado(s).activas.find((x) => x.id === id);
    if (!a || !a.prob || a.prob.int) return false;
    a.prob.int = 1;
    return true;
  }
  function resolver(s, id, como, n) {
    const a = estado(s).activas.find((x) => x.id === id);
    if (!a || !a.prob) return no('no_existe');
    let k = 'pr_finnada', m = 0;
    if (como === 'tecnico') {
      m = costoTecnico(a);
      if (s.money < m) return no('sin_dinero_tec');
      s.money -= m; k = 'pr_fintec';
    } else if (como === 'reto') {
      if (!a.prob.int) return no('no_existe');
      k = 'pr_fin' + n;
      if (n === 2) { m = premioReto(a); if (a.est >= 5) k = 'pr_fin2_5'; a.pago += m; nota(a, 1); } else if (n === 0) nota(a, -1);
    } else nota(a, -1);
    a.prob = null;
    return { ok: true, k, monto: m, msg: t(k, { m: dinero(m) }) };
  }
  G.registrarExtension({ id: ID, migrar: (s) => { estado(s); }, cobrosDelDia, alNuevoDia });

  const API = { AJUSTE, ETAPAS, LINEAS, FONDOS, TIPOS, PROBLEMAS, TRAD, t, estado, desbloqueado, etapa: (s) => estado(s).etapa, cupos, promedio: (s) => promedio(estado(s)), precio, etapaPara, mejorar, plan, nuevoPedido, aceptar, rechazar, cancelar, empezarReto, resolver, costoTecnico, premioReto };
  root.RentaEstudio = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof document === 'undefined') return;

  /* =========================================================
     Pantalla
     ========================================================= */
  const st = { ctx: null, abierto: false, tab: 'grabar', pedido: null, fondo: null, cancela: null, prob: null, jugando: false, fin: null, compra: 0 };
  const S = () => { try { return st.ctx && st.ctx.S ? st.ctx.S() : null; } catch (e) { return null; } };
  const $ = (id) => document.getElementById(id);
  const ico = (n, c) => { try { return root.Art.icon(n, c) || ''; } catch (e) { return ''; } };
  const sonido = (n) => { try { const x = (st.ctx && st.ctx.snd) || root.Sound; if (x && x.play) x.play(n); } catch (e) { /* sin sonido */ } };
  const estrellas = (n) => `<span class="re-est" role="img" aria-label="${n}/5">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>`;
  const guardar = () => { try { st.ctx.save(); st.ctx.render(); } catch (e) { /* se guarda la próxima vez */ } };
  const aviso = (m) => { try { st.ctx.toast(m); } catch (e) { /* sin aviso */ } };

  function css() {
    if ($('re-css')) return;
    const x = document.createElement('style');
    x.id = 're-css';
    x.textContent = `
      #re-panel{position:fixed;inset:0;z-index:19;background:var(--bg);display:flex;flex-direction:column;padding-top:env(safe-area-inset-top,0px)}
      #re-panel[hidden]{display:none}
      .re-top{display:flex;align-items:center;gap:8px;padding:8px max(14px,env(safe-area-inset-right,0px)) 6px max(14px,env(safe-area-inset-left,0px));width:100%;max-width:640px;margin:0 auto}
      .re-top h2{flex:1;min-width:0;margin:0;font-size:20px;line-height:1.15;overflow-wrap:anywhere}
      .re-x{flex:none;width:44px;height:44px;border-radius:12px;border:1px solid var(--line);background:var(--panel2);color:var(--text);font-size:18px;padding:0}
      .re-cuerpo{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;padding:6px max(16px,env(safe-area-inset-right,0px)) 20px max(16px,env(safe-area-inset-left,0px));width:100%;max-width:640px;margin:0 auto}
      .re-set{display:block;width:100%;height:auto;border-radius:12px;border:1px solid var(--line);margin-bottom:10px}
      .re-tabs{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0}
      .re-tabs button{min-height:46px;border-radius:12px;border:2px solid var(--line);background:var(--panel);color:var(--text);font:700 15.5px/1.2 var(--f-head,inherit);padding:4px 8px}
      .re-tabs button[aria-selected=true]{border-color:var(--amber);background:#221c0e}
      .re-etapa{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:10px 12px}
      .re-etapa small{display:block;color:var(--muted);font-size:13px;line-height:1.35}.re-etapa b{display:block;font-size:17px;line-height:1.25}
      .re-barra{height:10px;border-radius:5px;background:#0b0d12;margin:8px 0 6px;overflow:hidden}.re-barra i{display:block;height:100%;background:var(--amber);border-radius:5px}
      .re-num{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0}
      .re-num div{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:8px;min-width:0}
      .re-num small{display:block;color:var(--muted);font-size:12px;line-height:1.2;overflow-wrap:anywhere;hyphens:auto}
      .re-num b{font:800 17px/1.3 var(--f-mono)}
      .re-est{color:var(--amber);letter-spacing:1px;white-space:nowrap}.re-est i{color:#3a4458;font-style:normal}
      .re-cab{display:flex;align-items:center;gap:10px}
      .re-ic{flex:none;width:44px;height:44px;border-radius:10px;background:#0b0d12;display:grid;place-items:center;font-size:23px}
      .re-cab .grow{min-width:0}.re-cab b{display:block;line-height:1.25}
      .re-pago{font:800 19px/1.1 var(--f-mono);color:var(--green);white-space:nowrap}
      .re-est-l{display:flex;gap:6px;align-items:flex-start;margin:8px 0 0;font-size:14px;line-height:1.35}
      .re-est-l.ok{color:var(--green)}.re-est-l.no{color:var(--amber)}
      .re-bts{display:flex;gap:8px;margin-top:10px}.re-bts .btn{margin:0;min-height:46px;flex:1 1 0;min-width:0}.re-bts .btn.re-no{flex:0 1 40%}
      .re-eq{display:flex;align-items:center;gap:10px;padding:10px;border:1px solid var(--line);border-radius:12px;background:var(--panel);margin-bottom:8px;min-height:62px}
      .re-eq.falta{border-color:var(--amber);background:#221c0e}
      .re-eq .grow{min-width:0;flex:1}.re-eq b{display:block;font-size:15px;line-height:1.25;overflow-wrap:anywhere}.re-eq .small{display:block;line-height:1.35}
      .re-eq .btn{margin:0;flex:none;min-height:46px;width:auto;max-width:42%}
      .re-linea{display:block}.re-linea .re-bts .btn{flex:1}.re-linea.nada .re-ic{opacity:.45}
      .re-niv{display:flex;gap:4px;margin:5px 0 0}.re-niv i{flex:1;max-width:34px;height:7px;border-radius:4px;background:#2a3242}.re-niv i.si{background:var(--green)}
      .re-dice{margin:0 0 8px;font-size:15px;line-height:1.4;background:#1a2233;border-radius:12px;padding:10px 12px}
      .re-fondos{display:grid;grid-template-columns:1fr 1fr;gap:8px}
      .re-fondos button{padding:8px;border-radius:12px;border:2px solid var(--line);background:var(--panel);color:var(--text);min-width:0;font:inherit;text-align:center}
      .re-fondos button[aria-pressed=true]{border-color:var(--amber);background:#221c0e}.re-fondos button[disabled]{opacity:.5}
      .re-fondos svg{display:block;width:100%;height:auto;border-radius:8px}.re-fondos b{display:block;font-size:14.5px;margin-top:6px;line-height:1.2;overflow-wrap:anywhere}.re-fondos small{color:var(--amber);font-size:12.5px}
      .re-op{display:block;width:100%;text-align:start;padding:12px;margin:0 0 8px;border-radius:12px;border:2px solid var(--line);background:var(--panel);color:var(--text);font:inherit;min-height:60px}
      .re-op b{display:block;font-size:16px;line-height:1.25}.re-op small{display:block;color:var(--muted);font-size:13.5px;line-height:1.35;margin-top:2px}
      .re-op.yo{border-color:var(--amber);background:#221c0e}.re-op[disabled]{opacity:.55}
      .re-prob{border-color:var(--red,#ff5b5b)!important}.re-prob .btn{margin-top:10px}
      .re-pie{flex:none;border-top:1px solid var(--line);background:var(--panel);padding:10px max(16px,env(safe-area-inset-right,0px)) calc(12px + env(safe-area-inset-bottom,0px)) max(16px,env(safe-area-inset-left,0px))}
      .re-pie>div{max-width:608px;margin:0 auto}.re-pie .btn{margin:8px 0 0;min-height:50px;font-size:17px}
      .re-rec{animation:re-rec 1.2s steps(2) infinite}@keyframes re-rec{50%{opacity:.2}}
      .re-acc{display:flex;align-items:center;gap:10px;width:100%;margin:0 0 10px;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--text);text-align:start;min-height:56px;position:relative;font:inherit}
      .re-acc.pide{border-color:#4da3ff88}.re-acc.mal{border-color:var(--red,#ff5b5b)}.re-acc .re-ic{width:40px;height:40px;font-size:21px}
      .re-acc small{display:block;color:#8cc4ff;font:800 13px/1.2 var(--f-head);letter-spacing:.4px}.re-acc b{display:block;font-size:14.5px;font-weight:600;line-height:1.3}
      .re-acc .grow{flex:1;min-width:0}.re-acc .ha-fl{font-size:22px;color:var(--muted)}.re-acc.cerrado{opacity:.75}
      @media (prefers-reduced-motion:reduce){.re-rec{animation:none}}`;
    document.head.appendChild(x);
  }

  /* ---------- Dibujo del estudio: crece con cada mejora ---------- */
  const gente = (x, y, c) => `<g transform="translate(${x} ${y})"><path d="M-11 30v-14a11 11 0 0122 0v14z" fill="${c}"/><circle cy="-3" r="7.5" fill="#c98a5e"/><path d="M-7.5-4a7.5 7.5 0 0115 0q-7-3-15 0z" fill="#2a1a14"/></g>`;
  const mesa = '<path d="M112 116h96l6 7h-108z" fill="#8a5a34"/><path d="M118 123h84v20h-84z" fill="#5f3c22"/>';
  const mesaNoti = (logo) => `<path d="M98 116q62 14 124 0l6 8q-68 15-136 0z" fill="#dfe6f2"/><path d="M96 126q64 14 128 0l-6 18q-58 11-116 0z" fill="#1d3f7a"/><path d="M100 131q60 12 120 0" stroke="#5ad1ff" stroke-width="2.5" fill="none"/>${logo ? '<circle cx="160" cy="137" r="6.5" fill="#d42a30"/>' : ''}`;
  const micro = (x) => `<path d="M${x} 116v-15l7-7" stroke="#c5ccd6" stroke-width="2" fill="none"/><rect x="${x + 4}" y="86" width="8" height="12" rx="4" fill="#14171d" stroke="#c5ccd6"/>`;
  const PROP = {
    podcast: gente(132, 92, '#2f6fb3') + gente(188, 92, '#b3402f') + mesa + micro(146) + micro(166),
    fotos: '<rect x="130" y="112" width="60" height="31" rx="3" fill="#e9edf5"/><path d="M140 111q6-22 18-13l22 9q4 2 3 4z" fill="#d42a30"/><path d="M140 111h43" stroke="#fff" stroke-width="3"/>',
    casting: gente(160, 104, '#8a3b8a') + '<circle cx="160" cy="142" r="22" fill="none" stroke="#f5c542" stroke-width="2" stroke-dasharray="5 4" transform="matrix(1 0 0 .25 0 106)"/>',
    curso: gente(190, 104, '#2f8f5b'),
    entrevista: '<rect x="112" y="108" width="40" height="34" rx="9" fill="#3d5f8f"/><rect x="168" y="108" width="40" height="34" rx="9" fill="#3d5f8f"/>' + gente(132, 100, '#b38a2f') + gente(188, 100, '#e9edf5'),
    stream: gente(160, 92, '#7a5cff') + '<rect x="172" y="96" width="34" height="21" rx="2" fill="#14171d" stroke="#7a5cff" stroke-width="2"/>' + mesa,
    videoclip: gente(132, 104, '#d42a30') + gente(160, 98, '#14171d') + gente(188, 104, '#2f6fb3') + '<path d="M148 122l26-10" stroke="#b38a2f" stroke-width="5" stroke-linecap="round"/><ellipse cx="150" cy="122" rx="9" ry="7" fill="#d98a3a"/>',
    comercial: '<rect x="134" y="118" width="52" height="25" rx="3" fill="#e9edf5"/><rect x="149" y="86" width="22" height="32" rx="4" fill="#d42a30"/><rect x="154" y="78" width="12" height="9" rx="2" fill="#f5c542"/><rect x="149" y="97" width="22" height="9" fill="#fff"/>',
    programa: gente(134, 92, '#d42a30') + gente(186, 92, '#2f6fb3') + mesa + '<rect x="136" y="126" width="48" height="13" rx="2" fill="#5ad1ff"/>',
    clima: gente(196, 104, '#1d3f7a') + '<path d="M187 116l-16-12" stroke="#1d3f7a" stroke-width="5" stroke-linecap="round"/>',
    concurso: [126, 160, 194].map((x, i) => gente(x, 90, ['#d42a30', '#f0a91c', '#2f8f5b'][i]) + `<path d="M${x - 14} 114h28l-3 30h-22z" fill="${['#8f1c22', '#a86f08', '#1c5f3b'][i]}"/>`).join(''),
    noticiero_local: gente(160, 92, '#1d3f7a') + mesaNoti(false),
    noticiero: gente(136, 92, '#1d3f7a') + gente(184, 92, '#d42a30') + mesaNoti(true),
    elecciones: gente(128, 92, '#2f6fb3') + gente(160, 92, '#d42a30') + gente(192, 92, '#2f8f5b') + mesaNoti(true),
  };
  /* Lo que se ve atrás. En una grabación con pantalla verde se ve el verde: el fondo lo pone la computadora */
  function pared(fondo, n) {
    if (fondo === 'croma') return `<path d="M88 34h144v84q0 20 14 28H74q14-8 14-28z" fill="${n >= 2 ? '#25a84c' : '#2f9a4c'}"/>${n >= 2 ? '' : '<path d="M104 36v80M140 36v86M178 36v84M214 36v80" stroke="#1f7d3a" stroke-width="2" opacity=".6"/>'}`;
    if (fondo === 'led') {
      const w = n >= 3 ? 168 : n === 2 ? 132 : 92, x = 160 - w / 2, h = n >= 2 ? 68 : 54;
      return `<rect x="${x}" y="32" width="${w}" height="${h}" rx="3" fill="#0b1b3d" stroke="#0b0d12" stroke-width="3"/><path d="M${x + 4} ${32 + h - 10}l${w * 0.22}-24 ${w * 0.18} 14 ${w * 0.24}-30 ${w * 0.3} 40z" fill="#2f7be0"/><circle cx="${x + w - 18}" cy="47" r="7" fill="#ffd166"/>${n >= 2 ? [1, 2, 3].map((i) => `<path d="M${x + w * i / 4} 33v${h - 2}" stroke="#0b0d12" stroke-width="1"/>`).join('') : ''}${n >= 3 ? '<path d="M96 146h128l14 14H82z" fill="#2f7be0" opacity=".45"/>' : ''}`;
    }
    if (fondo === 'set') return n >= 3 ? '<rect x="84" y="34" width="152" height="74" rx="4" fill="#24406f"/><path d="M96 34v74M224 34v74" stroke="#5ad1ff" stroke-width="3"/><rect x="132" y="46" width="56" height="26" rx="3" fill="#f0a91c"/><path d="M140 60h40" stroke="#24406f" stroke-width="5"/>'
      : `<rect x="84" y="36" width="152" height="80" rx="4" fill="#6b4a3a"/><rect x="100" y="46" width="34" height="24" fill="#d9b382"/><rect x="186" y="46" width="34" height="24" fill="#d9b382"/>${n >= 2 ? '<path d="M94 118q-9-26 2-34 10 10 2 34zM226 118q-10-28 0-36 11 10 4 36z" fill="#2f8f5b"/><path d="M88 116h16l-3 14h-10zM220 116h16l-3 14h-10z" fill="#b3603a"/>' : ''}`;
    return '';
  }
  function dibujo(s, a) {
    const eq = estado(s).eq, fondo = a ? a.fondo : eq.led ? 'led' : eq.set ? 'set' : eq.croma ? 'croma' : 'pared';
    const foco = (x, d) => `<g transform="translate(${x} 44) scale(${d} 1)"><path d="M0 0v100M0 100l-10 8M0 100l10 8" stroke="#4a5468" stroke-width="3"/><path d="M-12-14h22l8 26h-34z" fill="#fff3cf"/><path d="M14 12L92 100H20L-14 12z" fill="#ffe9b8" opacity=".13"/></g>`;
    const luces = (eq.luces === 1 ? '<circle cx="42" cy="58" r="13" fill="none" stroke="#fff3cf" stroke-width="5"/><path d="M42 72v72" stroke="#4a5468" stroke-width="3"/>' : foco(40, 1) + foco(280, -1))
      + (eq.luces >= 3 ? '<rect x="14" y="66" width="9" height="44" rx="2" fill="#c46bff"/><rect x="297" y="66" width="9" height="44" rx="2" fill="#5ad1ff"/>' : '')
      + (eq.luces >= 4 ? [84, 122, 160, 198, 236].map((x) => `<path d="M${x} 14v6M${x - 7} 20h14l4 9h-22z" fill="#fff3cf" stroke="#4a5468"/>${eq.luces >= 5 ? `<path d="M${x - 9} 29h18l12 60h-42z" fill="#ffe9b8" opacity=".09"/>` : ''}`).join('') : '');
    const camara = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="${eq.cam >= 4 ? 'M8 16h10v30h-10zM-2 46h30v7h-30z' : 'M10 16l-12 38M10 16l14 38M10 16v36'}" fill="#0b0d12" stroke="#0b0d12" stroke-width="3.5"/><rect x="-4" y="-2" width="34" height="19" rx="3" fill="#0b0d12" stroke="#5b6476"/><rect x="-15" y="2" width="12" height="11" fill="#2a3242"/>${eq.prompter ? '<path d="M-26-4h12v20h-12z" fill="#8fb7e8" stroke="#0b0d12"/>' : ''}${a ? '<circle cx="26" cy="2" r="2.500" fill="#ff3b3b"/>' : ''}</g>`;
    const cams = camara(238, 104, 1) + (eq.cam >= 2 ? `<g transform="translate(320 0) scale(-1 1)">${camara(244, 108, 0.9)}</g>` : '') + (eq.cam >= 3 ? camara(276, 112, 0.8) : '');
    const grua = eq.grua ? (eq.grua === 1 ? '<path d="M96 158h128" stroke="#8a94a8" stroke-width="4"/>' : `<path d="M22 150L${eq.grua >= 3 ? 150 : 116} 34" stroke="#8a94a8" stroke-width="4"/><rect x="${eq.grua >= 3 ? 142 : 108}" y="28" width="18" height="11" rx="2" fill="#0b0d12" stroke="#8a94a8"/><rect x="10" y="144" width="18" height="13" rx="2" fill="#2a3242"/>`) : '';
    return `<svg class="re-set" viewBox="0 0 320 170" aria-hidden="true" focusable="false"><rect width="320" height="170" fill="#141a28"/><path d="M70 0h180v118q0 24 30 30H40q30-6 30-30z" fill="#33425f"/><rect y="146" width="320" height="24" fill="#222b3d"/>
      <path d="M20 14h280" stroke="#4a5468" stroke-width="4"/>${pared(fondo, FONDOS[fondo] ? eq[FONDOS[fondo]] : 0)}${luces}${a ? PROP[a.tipo] : eq.set >= 3 ? mesaNoti(eq.set >= 4) : eq.set ? mesa : ''}${grua}${cams}
      ${a ? '<g><rect x="10" y="150" width="46" height="15" rx="4" fill="#000a"/><circle class="re-rec" cx="19" cy="157.500" r="4" fill="#ff3b3b"/><text x="28" y="161.500" font-size="11" font-weight="800" fill="#fff" font-family="sans-serif">REC</text></g>' : ''}</svg>`;
  }
  const muestra = (k, n) => `<svg viewBox="70 24 180 110" aria-hidden="true" focusable="false"><rect x="70" y="24" width="180" height="110" fill="#33425f"/>${pared(k, Math.max(1, n))}${gente(160, 92, '#8a94a8')}</svg>`;

  /* ---------- Pantallas ---------- */
  const cabecera = (tit, volver) => `<div class="re-top">${volver ? `<button type="button" class="re-x" data-re="volver" aria-label="${esc(t('volver'))}">‹</button>` : ''}<h2>${esc(tit)}</h2><button type="button" class="re-x" data-re="cerrar" aria-label="${esc(t('cerrar'))}">✕</button></div>`;
  const cabPedido = (p, der) => `<div class="re-cab"><span class="re-ic" aria-hidden="true">${TIPOS[p.tipo].ic}</span><div class="grow"><b>${esc(t('tp.' + p.tipo))}</b><span class="small muted">${esc(p.cli)}</span></div>${der}</div>`;
  function cardPedido(s, p) {
    const pl = plan(s, p), v = p.vence - s.day;
    return `<div class="card" data-pedido="${p.id}">${cabPedido(p, `<span class="re-pago">${esc(dinero(pl.faltan.length ? p.pago : pl.pago))}</span>`)}
      <div class="row between small muted" style="margin-top:6px"><span>${esc(t('dias', { n: p.dias }))}</span><span>${esc(v <= 1 ? t('vence_hoy') : t('vence', { n: v }))}</span></div>
      <div class="re-est-l ${pl.faltan.length ? 'no' : 'ok'}">${ico(pl.faltan.length ? 'lock' : 'check', 'sm')}<span>${esc(pl.faltan.length ? t('falta_n', { lista: pl.faltan.map((x) => t('l.' + x.l)).join(', ') }) : t('listo'))}</span></div>
      <div class="re-bts"><button type="button" class="btn re-no" data-re="rechazar" data-id="${p.id}">${esc(t('no_gracias'))}</button><button type="button" class="btn ${pl.faltan.length ? '' : 'main'}" data-re="ver" data-id="${p.id}">${esc(t('ver'))}</button></div></div>`;
  }
  function cardActiva(s, a) {
    const q = st.cancela === a.id;
    return `<div class="card ${a.prob ? 're-prob' : ''}" data-activa="${a.id}">${cabPedido(a, `<span class="re-pago">${esc(dinero(a.pago))}</span>`)}
      <div class="row between small muted" style="margin-top:6px"><span>${esc(t('queda', { n: Math.max(1, a.hasta - s.day) }))}</span>${estrellas(a.est)}</div>
      ${a.prob ? `<div class="re-est-l no"><span aria-hidden="true">⚠️</span><span><b>${esc(t('problema'))}</b> ${esc(t('pr.' + a.prob.k + '.t'))}</span></div><button type="button" class="btn main" data-re="atender" data-id="${a.id}">${esc(t('atender'))}</button>` : ''}
      ${q ? `<p class="small" style="margin:8px 0 0">${esc(t('cancelar_q'))}</p>` : ''}
      <div class="re-bts">${q ? `<button type="button" class="btn" data-re="cancelar_no">${esc(t('volver'))}</button><button type="button" class="btn" data-re="cancelar_si" data-id="${a.id}">${esc(t('cancelar_si'))}</button>` : `<button type="button" class="btn re-no" data-re="cancelar" data-id="${a.id}">${esc(t('cancelar'))}</button>`}</div></div>`;
  }
  function etapaHtml(r) {
    const n = r.etapa, sig = ETAPAS[n], ini = ETAPAS[n - 1].pide;
    const trae = Object.keys(TIPOS).filter((k) => TIPOS[k].e === n + 1).map((k) => t('tp.' + k)).join(', ');
    return `<div class="re-etapa"><small>${esc(t('etapa', { n, m: ETAPAS.length }))}</small><b>${esc(t('et.' + n))}</b>
      ${sig ? `<div class="re-barra"><i style="width:${Math.round(100 * clamp((r.prest - ini) / (sig.pide - ini), 0, 1))}%"></i></div><small>⭐ ${esc(t('faltan', { n: Math.max(1, sig.pide - r.prest), e: n + 1 }))}. ${esc(t('faltan_nota'))}</small><small>${esc(t('sube_trae', { lista: trae }))}</small>` : `<small>${esc(t('tope'))}</small>`}</div>`;
  }
  function filaLinea(s, r, l) {
    const n = r.eq[l], max = LINEAS[l].p.length, m = precio(s, l), et = etapaPara(n + 1), cerrado = m !== null && r.etapa < et, falta = m !== null && !cerrado && s.money < m;
    const puntos = LINEAS[l].p.map((x, i) => `<i class="${i < n ? 'si' : ''}"></i>`).join('');
    return `<div class="card re-linea ${n ? '' : 'nada'}" data-linea="${l}"><div class="re-cab"><span class="re-ic" aria-hidden="true">${LINEAS[l].ic}</span><div class="grow"><b>${esc(t('l.' + l))}</b><span class="small">${esc(n ? t('i.' + l + '.' + n) : t('sin_eq'))}</span><div class="re-niv" role="img" aria-label="${esc(t('nivel', { n, m: max }))}">${puntos}</div></div></div>
      <p class="small muted" style="margin:8px 0 0">${esc(t('d.' + l))}</p>
      ${m === null ? `<div class="re-est-l ok">${ico('check', 'sm')}<span>${esc(t('al_maximo'))}</span></div>` : `<div class="re-est-l"><span>${esc(t('sigue', { item: t('i.' + l + '.' + (n + 1)) }))}</span></div>
      <div class="re-bts"><button type="button" class="btn ${cerrado || falta ? '' : 'main'}" data-re="mejorar" data-l="${l}" ${cerrado || falta ? 'disabled' : ''}>${esc(cerrado ? '🔒 ' + t('pide_etapa', { n: et }) : t(n ? 'mejorar' : 'comprar', { m: dinero(m) }))}</button></div>${falta ? `<div class="small muted" style="margin-top:4px">${esc(t('falta_dinero', { m: dinero(m - s.money) }))}</div>` : ''}`}</div>`;
  }
  function lista(s) {
    const r = estado(s), c = cupos(s), tab = (k) => `<button type="button" role="tab" data-re="tab" data-k="${k}" aria-selected="${st.tab === k}">${esc(t('tab.' + k))}</button>`;
    return `${cabecera(t('titulo'))}<div class="re-cuerpo">${dibujo(s, r.activas[0])}${etapaHtml(r)}
      <div class="re-tabs" role="tablist">${tab('grabar')}${tab('equipos')}</div>
      ${st.tab === 'equipos' ? `<p class="small" style="margin:0 0 10px">${esc(t('eq_intro'))}</p>${LS.map((l) => filaLinea(s, r, l)).join('')}` : `
      ${r.activas.length ? `<div class="sectitle">${esc(t('en_estudio'))}</div>${r.activas.map((a) => cardActiva(s, a)).join('')}` : ''}
      <div class="sectitle">${esc(t('pedidos'))} · ${esc(t('sets', { n: Math.max(0, c - r.activas.length), m: c }))}</div>
      ${r.pedidos.map((p) => cardPedido(s, p)).join('') || `<div class="card muted small">${esc(t('sin_pedidos'))}</div>`}
      <div class="re-num"><div><small>${esc(t('ganado'))}</small><b>${esc(dinero(r.total))}</b></div><div><small>${esc(t('hechas'))}</small><b>${r.hechas}</b></div>
        <div><small>${esc(t('promedio'))}</small>${r.opiniones ? estrellas(clamp(Math.round(promedio(r)), 1, 5)) : `<span class="small">${esc(t('sin_opinion'))}</span>`}</div></div>
      <p class="small muted">${esc(t('intro'))}</p>`}</div>`;
  }
  function filaReq(s, x) {
    const r = estado(s), m = precio(s, x.l), et = etapaPara(x.hay + 1), cerrado = r.etapa < et;
    const bt = !x.falta ? `<span style="color:var(--green)">${ico('check', 'sm')}</span>` : `<button type="button" class="btn sm ${cerrado || s.money < m ? '' : 'main'}" data-re="mejorar" data-l="${x.l}" ${cerrado || s.money < m ? 'disabled' : ''}>${esc(t(x.hay ? 'mejorar' : 'comprar', { m: dinero(m) }))}</button>`;
    const txt = x.falta ? `${t('pide_nivel', { n: x.n })}. ${x.hay ? t('tienes_nivel', { n: x.hay }) : t('no_tienes')}.${cerrado ? ' ' + t('pide_etapa', { n: et }) + '.' : s.money < m ? ' ' + t('falta_dinero', { m: dinero(m - s.money) }) + '.' : ''}` : x.hay > x.n ? t('de_mas') : t('i.' + x.l + '.' + x.hay);
    return `<div class="re-eq ${x.falta ? 'falta' : ''}" data-req="${x.l}"><span class="re-ic" aria-hidden="true">${LINEAS[x.l].ic}</span><div class="grow"><b>${esc(t('l.' + x.l))}</b><span class="small muted">${esc(txt)}</span></div>${bt}</div>`;
  }
  function detalle(s, p) {
    const pl = plan(s, p, st.fondo), eq = estado(s).eq, lleno = estado(s).activas.length >= cupos(s), bloq = pl.faltan.length ? 'falta_msg' : lleno ? 'lleno' : !pl.ok ? 'fondo_elige' : '';
    return `${cabecera(t('tp.' + p.tipo), true)}<div class="re-cuerpo">
      <div class="row between" style="margin-bottom:8px"><b>${esc(p.cli)}</b><span class="small muted">${esc(t('dias', { n: p.dias }))}</span></div>
      <div class="sectitle">${esc(t('necesita'))}</div>${pl.req.slice().sort((a, b) => b.falta - a.falta).map((x) => filaReq(s, x)).join('')}
      <div class="sectitle">${esc(t('fondo'))}</div><p class="re-dice">${esc(t('fondo_pide'))} ${esc(t('q.' + p.tipo))}</p>
      <div class="re-fondos">${pl.fondos.map((f) => `<button type="button" data-re="fondo" data-k="${f.k}" aria-pressed="${st.fondo === f.k}" ${f.hay ? '' : 'disabled'}>${muestra(f.k, FONDOS[f.k] ? eq[FONDOS[f.k]] : 0)}<b>${esc(t('fo.' + f.k))}</b>${f.hay ? '' : `<small>${esc(t('fondo_falta'))}</small>`}</button>`).join('')}</div></div>
      <div class="re-pie"><div><div class="row between"><span class="small muted">${esc(t('te_paga'))}</span><b class="re-pago">${esc(dinero(plan(s, p).pago))}</b></div>
        <div class="small muted">${esc(t('nota_pago'))}</div>
        ${bloq ? `<div class="small" style="color:var(--amber);margin-top:4px" id="re-porque">${esc(t(bloq))}</div>` : ''}
        <button type="button" class="btn main" data-re="grabar" data-id="${p.id}" ${bloq ? 'disabled aria-describedby="re-porque"' : ''}>${esc(t('grabar'))}</button></div></div>`;
  }
  function problema(s, a) {
    if (st.fin) return `${cabecera(t('problema'))}<div class="re-cuerpo">${dibujo(s, a)}<p class="re-dice" role="status">${esc(st.fin)}</p><button type="button" class="btn main" data-re="prob_fin">${esc(t('seguir'))}</button></div>`;
    const pr = PROBLEMAS[a.prob.k], c = costoTecnico(a), reto = !!(root.Retos && root.Retos.montar);
    return `${cabecera(t('problema'), true)}<div class="re-cuerpo">${dibujo(s, a)}
      ${cabPedido(a, '')}<h3 style="margin:12px 0 4px">${pr.ic} ${esc(t('pr.' + a.prob.k + '.t'))}</h3><p style="margin:0 0 12px">${esc(t('pr.' + a.prob.k + '.d'))}</p>
      <div class="sectitle">${esc(t('pr_que'))}</div>
      ${reto ? `<button type="button" class="re-op yo" data-re="pr_yo" ${a.prob.int ? 'disabled' : ''}><b>🎮 ${esc(t('pr_yo'))}</b><small>${esc(a.prob.int ? t('pr_usado') : t(a.est >= 5 ? 'pr_yo_d5' : 'pr_yo_d', { m: dinero(premioReto(a)) }))}</small></button>` : ''}
      <button type="button" class="re-op" data-re="pr_tec" ${s.money < c ? 'disabled' : ''}><b>🔧 ${esc(t('pr_tec', { m: dinero(c) }))}</b><small>${esc(t(s.money < c ? 'sin_dinero_tec' : 'pr_tec_d'))}</small></button>
      <button type="button" class="re-op" data-re="pr_nada"><b>🤷 ${esc(t('pr_nada'))}</b><small>${esc(t('pr_nada_d'))}</small></button></div>`;
  }
  function jugar(s, a) {
    const el = $('re-panel'), pr = PROBLEMAS[a.prob.k], id = a.id;
    el.innerHTML = `${cabecera(t('pr.' + a.prob.k + '.t'), true)}<div class="re-cuerpo"><div id="re-reto"></div></div>`;
    root.Retos.montar($('re-reto'), { tipo: pr.reto, var: pr.var || '', diff: Math.min(5, TIPOS[a.tipo].e) }, {
      empieza: () => {
        const x = S();
        if (!x || !empezarReto(x, id)) return false;
        st.jugando = true; guardar();
        el.querySelectorAll('.re-top .re-x').forEach((b) => b.remove());   // un solo intento: no se sale a la mitad
        return true;
      },
      fin: (n) => {
        st.jugando = false;
        const x = S(), r = x && resolver(x, id, 'reto', n);
        if (r && r.ok) { st.fin = r.msg; sonido(n ? 'good' : 'bad'); guardar(); }
        pintar(true);
      },
    });
  }
  function pintar(arriba) {
    const el = $('re-panel'), s = S();
    if (!el || !st.abierto || !s || st.jugando) return;
    const r = estado(s), p = st.pedido && r.pedidos.find((x) => x.id === st.pedido), a = st.prob && r.activas.find((x) => x.id === st.prob);
    if (!p) st.pedido = null;
    if (!a || (!a.prob && !st.fin)) { st.prob = null; st.fin = null; }
    const c0 = el.querySelector('.re-cuerpo'), y = c0 && !arriba ? c0.scrollTop : 0;
    el.innerHTML = st.prob ? problema(s, a) : p ? detalle(s, p) : lista(s);
    el.querySelector('.re-cuerpo').scrollTop = y;
  }
  function abrir(ctx) {
    if (st.abierto && st.jugando) return true;   // no se corta un mini reto
    if (ctx) st.ctx = ctx;
    if (!desbloqueado(S())) return false;
    css();
    let el = $('re-panel');
    if (!el) { el = document.createElement('div'); el.id = 're-panel'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); document.body.appendChild(el); }
    el.setAttribute('aria-label', t('titulo'));
    el.hidden = false; Object.assign(st, { abierto: true, tab: 'grabar', pedido: null, fondo: null, cancela: null, prob: null, jugando: false, fin: null });
    pintar(true);
    return true;
  }
  function cerrar() { st.abierto = false; st.jugando = false; const el = $('re-panel'); if (el) { el.hidden = true; el.innerHTML = ''; } }
  function hacer(r) { if (r.ok) { sonido('good'); guardar(); } else sonido('bad'); aviso(r.msg); return r.ok; }
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest && ev.target.closest('[data-re]');
    if (!b || b.disabled || !st.abierto) return;
    const s = S(), k = b.dataset.re, id = Number(b.dataset.id);
    if (!s) return;
    if (!['grabar', 'mejorar', 'cancelar_si', 'pr_tec', 'pr_nada'].includes(k)) sonido('tap');
    const yaPagado = (como) => { const r = resolver(s, st.prob, como); if (r.ok) { st.fin = r.msg; sonido(como === 'tecnico' ? 'good' : 'bad'); guardar(); } else aviso(r.msg); };
    if (k === 'cerrar') { cerrar(); return; }
    if (k === 'volver') { st.pedido = null; st.prob = null; }
    else if (k === 'tab') { st.tab = b.dataset.k; pintar(); return; }
    else if (k === 'ver') { st.pedido = id; st.fondo = null; }
    else if (k === 'fondo') { st.fondo = b.dataset.k; pintar(); return; }
    else if (k === 'mejorar') {
      if (Date.now() - st.compra < 700) return;   // un doble toque no compra dos niveles
      st.compra = Date.now(); hacer(mejorar(s, b.dataset.l)); pintar(); return;
    }
    else if (k === 'grabar') {
      const r = aceptar(s, id, st.fondo);
      if (hacer(r)) { st.pedido = null; if (r.renta.prob) st.prob = r.renta.id; }
    }
    else if (k === 'rechazar') { hacer(rechazar(s, id)); pintar(); return; }
    else if (k === 'cancelar') { st.cancela = id; pintar(); return; }
    else if (k === 'cancelar_no') { st.cancela = null; pintar(); return; }
    else if (k === 'cancelar_si') { hacer(cancelar(s, id)); st.cancela = null; }
    else if (k === 'atender') { st.prob = id; st.fin = null; }
    else if (k === 'pr_yo') { const a = estado(s).activas.find((x) => x.id === st.prob); if (a && a.prob && !a.prob.int) { jugar(s, a); return; } }
    else if (k === 'pr_tec') yaPagado('tecnico');
    else if (k === 'pr_nada') yaPagado('nada');
    else if (k === 'prob_fin') { st.prob = null; st.fin = null; }
    pintar(true);
  }, true);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && st.abierto && !st.jugando) { if (st.pedido || st.prob) { st.pedido = null; st.prob = null; st.fin = null; pintar(true); } else cerrar(); } });

  /* ---------- Acceso en Inicio y franja en Clientes ---------- */
  const boton = (cls, ic, txt) => `<button type="button" class="re-acc ${cls}" data-ext="${ID}" data-acc="abrir"><span class="re-ic" aria-hidden="true">${ic}</span><span class="grow"><small>${esc(t('titulo'))}</small><b>${esc(txt)}</b></span><span class="ha-fl" aria-hidden="true">›</span></button>`;
  function acceso(ctx) {
    st.ctx = ctx || st.ctx;
    const s = S();
    if (!s || esIntento(s) || s.gameOver) return '';
    css();
    if (!desbloqueado(s)) {
      const V = G.venue(s), m = (G.BALANCE.daily.rent[AJUSTE.nivelLocal] || [0])[0];
      if (V.nivel >= AJUSTE.nivelLocal || V.size < m - 6) return '';   // recién se anuncia cuando ya falta poco
      return `<div class="re-acc cerrado"><span class="re-ic" aria-hidden="true">🔒</span><span class="grow"><small>${esc(t('titulo'))}</small><b>${esc(t('acc_cerrado', { n: V.size, m }))}</b></span></div>`;
    }
    const r = estado(s), txt = [];
    if (r.activas.some((a) => a.prob)) return boton('mal', '⚠️', t('acc_problema'));
    if (r.activas.length) txt.push(t('acc_grabando', { n: r.activas.length }));
    if (r.pedidos.length) txt.push(t('acc_pedidos', { n: r.pedidos.length }));
    return boton(r.pedidos.length && r.activas.length < cupos(s) ? 'pide' : '', '🎬', txt.join(' · ') || t('acc_nada'));
  }
  function tira(ctx) {
    st.ctx = ctx || st.ctx;
    const s = S();
    if (!desbloqueado(s) || !estado(s).pedidos.length) return '';
    css();
    return boton('pide', '🎬', t('acc_pedidos', { n: s.renta.pedidos.length }));
  }
  function clic(ctx, acc) { if (acc === 'abrir') { sonido('tap'); abrir(ctx); } }
  try { if (root.I18N && root.I18N.onChange) root.I18N.onChange(() => { registrarTextos(); if (st.abierto) pintar(); }); } catch (e) { /* sin idiomas */ }
  Object.assign(API, { acceso, tira, clic, abrir, cerrar });
  root.EnVivoInicio = root.EnVivoInicio || [];
  root.EnVivoInicio.push({ id: ID, orden: 30, hub: 'sala', acceso, clic });
  try { if (typeof root.EnVivoRepintar === 'function') root.EnVivoRepintar(); } catch (e) { /* nada */ }
})(typeof window !== 'undefined' ? window : globalThis);
