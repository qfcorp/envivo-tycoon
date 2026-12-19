/* =========================================================
   EN VIVO Tycoon — Minijuego "Switcher en vivo"
   Eres el director en el switcher durante una jugada de fútbol. Pasan momentos (ataque, tiro, gol, festejo, repetición...)
   y en cada uno hay que tocar la cámara correcta para ponerla AL AIRE antes de que se acabe la barra de tiempo.
   - Todo local, sin servidor. Estado en la partida: s.switcher = { dia, jugadas, mejor, total, visto }
       dia = fecha de hoy (como js/tema.js fechaHoy: window.__ENVIVO_FECHA y ?fecha=AAAA-MM-DD sirven para probar),
       jugadas = rondas hechas hoy, mejor = mejor puntaje, total = rondas de siempre, visto = ya vio el "cómo se juega".
   - Premio: las 3 primeras rondas del día. Dinero del juego = % del pago típico del jugador (promedio de lo que cobró
     por evento) según las estrellas, y +1 de fama con 5 estrellas. Nunca créditos. Después sigue siendo gratis jugar, sin premio.
   - Se abre después del capítulo 1 (primeros 3 eventos). Los intentos en línea (s.intento) nunca lo usan ni lo cambian.
   - Módulo de Inicio (window.EnVivoInicio, id 'switcher', hub: 'misiones'). Pantalla propia #sw-panel con ✕.
   - Se dibuja con SVG/CSS (sin imágenes). Respeta prefers-reduced-motion.
   API: window.Switcher = { tarjeta, clic, abrir, cerrar, desbloqueado, estado, jugadasHoy, premioDe, puntosCorte, maxPuntos,
     estrellas, cerrarRonda, fechaHoy, JUGADAS, MOMENTOS, TRAD, t }
   ========================================================= */
(function (root) {
  'use strict';
  const ID = 'switcher';
  const G = root.Game || (typeof require === 'function' ? require('./logic.js') : null);

  /* ---------- Números para ajustar ---------- */
  const AJUSTE = {
    rondasPremio: 3,            // rondas con premio por día
    base: 100,                  // puntos por cortar bien
    rapido: 30,                 // más puntos si cortas rápido (hasta)
    comboPaso: 10,              // más puntos por cada acierto seguido...
    comboMax: 40,               // ...hasta este tope
    alt: 40,                    // cámara aceptable (no la mejor): puntos base
    mal: -40,                   // cámara equivocada
    tarde: -30,                 // se acabó el tiempo
    ventana: [4300, 3000],      // tiempo para cortar: del primer corte al último (ms)
    pasoMs: 1250,               // pausa para leer el aviso antes del siguiente corte
    pctPremio: [0.01, 0.02, 0.03, 0.045, 0.06], // % del pago típico de un evento, por estrellas (1 a 5)
    premioMin: 10, pagoDefecto: 300, pagoMin: 150, pagoMax: 150000,
    famaCinco: 1,
    cortarEstrellas: [0.25, 0.45, 0.65, 0.85], // % del puntaje máximo para 2, 3, 4 y 5 estrellas
  };
  const CAMS = ['principal', 'cerrada', 'arco', 'hombro', 'lenta', 'dron'];

  /* ---------- Las jugadas (momento = qué pasa; ok = cámara perfecta; alt = cámara aceptable) ----------
     Cancha 200 × 120, el arco rival a la derecha. b = balón, a = atacantes (rojo), d = defensas (azul), k = arquero,
     r = árbitro, f = punto de interés (para las cámaras cerradas), ms = duración del movimiento. Cada [x1,y1,x2,y2] va de A a B. */
  const MOMENTOS = {
    saque: { ok: ['dron'], alt: ['principal'], ms: 2200, f: [100, 60], b: [100, 60, 88, 64],
      a: [[100, 60, 92, 62], [104, 48, 106, 46], [104, 72, 106, 74], [84, 60, 80, 60]], d: [[116, 55, 114, 55], [116, 67, 114, 67], [130, 60, 128, 60], [100, 28, 100, 30]], k: [192, 60, 192, 60] },
    construccion: { ok: ['principal'], alt: ['dron'], ms: 2600, f: [78, 60], b: [60, 70, 86, 56],
      a: [[60, 70, 86, 56], [72, 40, 92, 38], [40, 60, 62, 64], [90, 86, 104, 80]], d: [[96, 52, 90, 56], [102, 70, 98, 68], [114, 44, 110, 46], [112, 82, 110, 80]], k: [192, 60, 192, 60] },
    avance: { ok: ['principal'], alt: ['dron'], ms: 2400, f: [130, 52], b: [96, 62, 140, 48],
      a: [[96, 62, 106, 58], [128, 50, 142, 46], [118, 74, 134, 70], [108, 30, 128, 34]], d: [[142, 52, 144, 52], [148, 66, 148, 64], [152, 40, 152, 42], [132, 60, 138, 58]], k: [192, 60, 192, 60] },
    encara: { ok: ['cerrada'], alt: [], ms: 2400, f: [154, 54], b: [138, 50, 160, 56],
      a: [[138, 50, 160, 56], [128, 72, 148, 72], [132, 34, 150, 36], [116, 60, 138, 60]], d: [[152, 50, 156, 52], [156, 66, 162, 64], [160, 40, 164, 42], [146, 58, 150, 58]], k: [192, 60, 190, 60] },
    tiro: { ok: ['arco'], alt: ['cerrada'], ms: 2000, f: [178, 56], ev: 'gol', b: [162, 56, 198, 54],
      a: [[162, 56, 163, 56], [150, 72, 166, 72], [152, 38, 166, 40]], d: [[170, 52, 172, 52], [172, 64, 172, 64], [166, 42, 166, 44]], k: [192, 60, 195, 48] },
    gol: { ok: ['cerrada'], alt: ['hombro'], ms: 2400, f: [184, 70], b: [198, 54, 198, 54],
      a: [[164, 56, 186, 84], [152, 72, 172, 90], [152, 38, 172, 60]], d: [[170, 52, 172, 54], [172, 64, 174, 66], [166, 42, 168, 44]], k: [195, 48, 194, 52] },
    festejo: { ok: ['hombro'], alt: ['cerrada'], ms: 2800, f: [186, 100], b: [198, 54, 198, 54],
      a: [[186, 84, 188, 104], [172, 90, 184, 102], [172, 60, 180, 98], [160, 40, 176, 94]], d: [[170, 54, 168, 56], [174, 66, 172, 66], [168, 44, 168, 46]], k: [194, 52, 194, 52] },
    repe: { ok: ['lenta'], alt: [], ms: 2600, f: [176, 58], ev: 'gol', b: [148, 70, 198, 52],
      a: [[148, 70, 150, 70], [146, 44, 160, 46], [130, 60, 150, 60]], d: [[162, 62, 164, 62], [168, 50, 168, 52], [170, 72, 170, 72]], k: [192, 60, 195, 46] },
    falta: { ok: ['principal'], alt: ['dron'], ms: 2200, f: [120, 62], b: [118, 60, 118, 60],
      a: [[112, 60, 122, 62], [100, 40, 104, 42], [96, 76, 100, 76]], d: [[124, 62, 124, 72], [132, 50, 130, 52], [136, 70, 134, 70]], r: [130, 50, 128, 54], k: [192, 60, 192, 60] },
    reclamo: { ok: ['cerrada'], alt: ['hombro'], ms: 2200, f: [130, 60], b: [118, 66, 118, 66],
      a: [[116, 54, 126, 58], [110, 70, 124, 64], [118, 44, 128, 54]], d: [[140, 52, 134, 58], [142, 68, 134, 64]], r: [130, 60, 130, 60], k: [192, 60, 192, 60] },
    penal_listo: { ok: ['principal'], alt: ['dron'], ms: 2200, f: [176, 60], b: [178, 60, 178, 60],
      a: [[170, 60, 172, 60], [156, 40, 158, 42], [156, 80, 158, 78]], d: [[158, 52, 158, 52], [158, 70, 158, 70], [162, 30, 162, 32]], r: [150, 60, 152, 62], k: [196, 60, 196, 60] },
    penal_tiro: { ok: ['arco'], alt: ['cerrada'], ms: 1900, f: [180, 58], ev: 'gol', b: [178, 60, 198, 53],
      a: [[170, 60, 177, 60], [156, 40, 158, 42], [156, 80, 158, 78]], d: [[158, 52, 158, 52], [158, 70, 158, 70], [162, 30, 162, 32]], k: [196, 60, 196, 70] },
    corner: { ok: ['cerrada'], alt: ['principal'], ms: 2400, f: [190, 10], b: [196, 4, 196, 4],
      a: [[196, 4, 195, 5], [176, 50, 178, 52], [182, 64, 182, 62], [170, 72, 174, 70]], d: [[180, 56, 180, 56], [176, 62, 178, 62], [186, 46, 186, 48], [172, 54, 172, 56]], k: [192, 60, 192, 58] },
    centro: { ok: ['principal'], alt: ['dron'], ms: 2000, f: [178, 52], b: [196, 4, 178, 54],
      a: [[196, 4, 196, 4], [176, 50, 178, 54], [182, 64, 184, 60], [170, 72, 172, 66]], d: [[180, 56, 180, 58], [176, 62, 176, 62], [186, 46, 184, 48], [172, 54, 174, 56]], k: [192, 60, 190, 56] },
    cabezazo: { ok: ['arco'], alt: ['cerrada'], ms: 2000, f: [182, 54], ev: 'gol', b: [178, 54, 198, 56],
      a: [[176, 54, 178, 52], [184, 64, 184, 64], [170, 72, 172, 70]], d: [[180, 58, 180, 58], [176, 62, 176, 62], [186, 46, 186, 48]], k: [192, 60, 195, 66] },
  };
  const JUGADAS = [
    { id: 'gol', cortes: ['saque', 'construccion', 'avance', 'encara', 'tiro', 'gol', 'festejo', 'repe'] },
    { id: 'penal', cortes: ['falta', 'reclamo', 'penal_listo', 'penal_tiro', 'gol', 'festejo', 'repe'] },
    { id: 'corner', cortes: ['construccion', 'corner', 'centro', 'cabezazo', 'gol', 'festejo', 'repe'] },
  ];

  /* ---------- Textos (español primero; 9 idiomas más) ---------- */
  const TRAD = {};
  TRAD.es = {
    titulo: 'Switcher en vivo', tarjeta_desc: 'Eres el director: pon la cámara correcta al aire.', jugar: 'Jugar', cerrar: 'Cerrar', como: '¿Cómo se juega?',
    como_1: 'Mira la jugada en el monitor AL AIRE.', como_2: 'Toca la cámara correcta antes de que se acabe la barra.',
    como_3: 'Acierta seguido para subir el combo. Si fallas o llegas tarde, pierdes puntos.', como_4: 'Cada día tienes {m} rondas con premio. Después puedes jugar por diversión.',
    entendido: '¡A dirigir!', hoy_n: 'Rondas con premio hoy: {n} de {m}', premio_rango: 'Premio por ronda: de {a} a {b}. Con 5 estrellas, +1 de fama.',
    sin_premio_hoy: 'Hoy ya usaste tus rondas con premio. Juega por diversión.', mejor: 'Mejor: {n}', corte_n: 'Corte {n}/{m}', combo: 'Combo x{n}', al_aire: 'AL AIRE',
    f_perfecto: '¡Corte perfecto!', f_bueno: 'Buen corte, pero aquí iba mejor: {cam}.', f_mal: 'Cámara equivocada: aquí iba {cam}. {uso}', f_tarde: 'Tarde: «{m}» salió en la cámara equivocada.',
    fin_t: '¡Fin de la transmisión!', puntos_fin: '{n} puntos', aciertos: 'Aciertos: {a} de {n}', record: '¡Récord nuevo!', premio_ok: 'Premio: {m}', premio_fama: 'Premio: {m} y +1 de fama',
    sin_premio: 'Esta ronda fue por diversión: ya usaste tus rondas con premio de hoy.', queda: 'Rondas con premio que te quedan hoy: {n}', otra: 'Otra ronda', salir: 'Salir',
    c_principal: 'Principal (tribuna)', c_cerrada: 'Cerrada', c_arco: 'Detrás del arco', c_hombro: 'Al hombro / cancha', c_lenta: 'Súper lenta', c_dron: 'Dron',
    u_principal: 'La principal muestra toda la jugada.', u_cerrada: 'La cerrada muestra la cara y el gesto.', u_arco: 'Detrás del arco se ve el remate.',
    u_hombro: 'La del hombro da la emoción del festejo.', u_lenta: 'La súper lenta sirve para repetir la jugada.', u_dron: 'El dron muestra el estadio completo.',
    m_saque: 'Saque inicial: el estadio lleno', m_construccion: 'Salen jugando desde atrás', m_avance: 'Pase largo al área', m_encara: 'El 9 encara solo', m_tiro: '¡Remate al arco!',
    m_gol: '¡Gol! El goleador corre', m_festejo: 'Festejo con todo el equipo', m_repe: 'Hay que repetir el gol', m_falta: 'Falta dentro del área', m_reclamo: 'Todos reclaman al árbitro',
    m_penal_listo: 'El balón en el punto penal', m_penal_tiro: '¡Patea el penal!', m_corner: 'Tiro de esquina: el cobrador', m_centro: 'El centro vuela al área', m_cabezazo: '¡Cabezazo!',
  };
  TRAD.en = {
    titulo: 'Live Switcher', tarjeta_desc: 'You are the director: put the right camera on air.', jugar: 'Play', cerrar: 'Close', como: 'How to play',
    como_1: 'Watch the play on the ON AIR monitor.', como_2: 'Tap the right camera before the bar runs out.',
    como_3: 'Get them right in a row to raise your combo. If you miss or are late, you lose points.', como_4: 'Every day you get {m} rounds with prizes. After that you can play for fun.',
    entendido: 'Let’s direct!', hoy_n: 'Prize rounds today: {n} of {m}', premio_rango: 'Prize per round: {a} to {b}. With 5 stars, +1 fame.',
    sin_premio_hoy: 'You used all your prize rounds today. Play for fun.', mejor: 'Best: {n}', corte_n: 'Cut {n}/{m}', combo: 'Combo x{n}', al_aire: 'ON AIR',
    f_perfecto: 'Perfect cut!', f_bueno: 'Good cut, but better here: {cam}.', f_mal: 'Wrong camera: this needed {cam}. {uso}', f_tarde: 'Late: “{m}” went out on the wrong camera.',
    fin_t: 'End of the broadcast!', puntos_fin: '{n} points', aciertos: 'Hits: {a} of {n}', record: 'New record!', premio_ok: 'Prize: {m}', premio_fama: 'Prize: {m} and +1 fame',
    sin_premio: 'This round was for fun: you already used today’s prize rounds.', queda: 'Prize rounds left today: {n}', otra: 'Another round', salir: 'Exit',
    c_principal: 'Main (stand)', c_cerrada: 'Close-up', c_arco: 'Behind the goal', c_hombro: 'Handheld / pitch', c_lenta: 'Super slow-mo', c_dron: 'Drone',
    u_principal: 'The main camera shows the whole play.', u_cerrada: 'The close-up shows the face and the reaction.', u_arco: 'Behind the goal you see the shot.',
    u_hombro: 'The handheld gives the celebration its energy.', u_lenta: 'Super slow-mo is for replaying the play.', u_dron: 'The drone shows the whole stadium.',
    m_saque: 'Kick-off: packed stadium', m_construccion: 'Building up from the back', m_avance: 'Long pass into the box', m_encara: 'The 9 runs in alone', m_tiro: 'Shot on goal!',
    m_gol: 'Goal! The scorer runs off', m_festejo: 'Whole team celebrates', m_repe: 'We need to replay the goal', m_falta: 'Foul inside the box', m_reclamo: 'Everyone protests to the referee',
    m_penal_listo: 'Ball on the penalty spot', m_penal_tiro: 'He takes the penalty!', m_corner: 'Corner kick: the taker', m_centro: 'The cross flies into the box', m_cabezazo: 'Header!',
  };
  TRAD['pt-BR'] = {
    titulo: 'Switcher ao vivo', tarjeta_desc: 'Você é o diretor: ponha a câmera certa no ar.', jugar: 'Jogar', cerrar: 'Fechar', como: 'Como jogar',
    como_1: 'Veja a jogada no monitor NO AR.', como_2: 'Toque na câmera certa antes que a barra acabe.',
    como_3: 'Acerte em sequência para subir o combo. Se errar ou chegar tarde, perde pontos.', como_4: 'Todo dia você tem {m} rodadas com prêmio. Depois pode jogar por diversão.',
    entendido: 'Vamos dirigir!', hoy_n: 'Rodadas com prêmio hoje: {n} de {m}', premio_rango: 'Prêmio por rodada: de {a} a {b}. Com 5 estrelas, +1 de fama.',
    sin_premio_hoy: 'Hoje você já usou suas rodadas com prêmio. Jogue por diversão.', mejor: 'Melhor: {n}', corte_n: 'Corte {n}/{m}', combo: 'Combo x{n}', al_aire: 'NO AR',
    f_perfecto: 'Corte perfeito!', f_bueno: 'Bom corte, mas aqui era melhor: {cam}.', f_mal: 'Câmera errada: aqui era {cam}. {uso}', f_tarde: 'Tarde: «{m}» saiu na câmera errada.',
    fin_t: 'Fim da transmissão!', puntos_fin: '{n} pontos', aciertos: 'Acertos: {a} de {n}', record: 'Novo recorde!', premio_ok: 'Prêmio: {m}', premio_fama: 'Prêmio: {m} e +1 de fama',
    sin_premio: 'Esta rodada foi por diversão: você já usou as rodadas com prêmio de hoje.', queda: 'Rodadas com prêmio que restam hoje: {n}', otra: 'Outra rodada', salir: 'Sair',
    c_principal: 'Principal (arquibancada)', c_cerrada: 'Fechada', c_arco: 'Atrás do gol', c_hombro: 'No ombro / campo', c_lenta: 'Super lenta', c_dron: 'Drone',
    u_principal: 'A principal mostra toda a jogada.', u_cerrada: 'A fechada mostra o rosto e a reação.', u_arco: 'Atrás do gol se vê a finalização.',
    u_hombro: 'A do ombro dá a emoção da comemoração.', u_lenta: 'A super lenta serve para repetir a jogada.', u_dron: 'O drone mostra o estádio inteiro.',
    m_saque: 'Pontapé inicial: estádio lotado', m_construccion: 'Saem jogando lá de trás', m_avance: 'Lançamento para a área', m_encara: 'O 9 parte sozinho', m_tiro: 'Chute ao gol!',
    m_gol: 'Gol! O artilheiro corre', m_festejo: 'Comemoração com o time todo', m_repe: 'É preciso repetir o gol', m_falta: 'Falta dentro da área', m_reclamo: 'Todos reclamam com o árbitro',
    m_penal_listo: 'A bola na marca do pênalti', m_penal_tiro: 'Ele bate o pênalti!', m_corner: 'Escanteio: o cobrador', m_centro: 'A cruzada voa para a área', m_cabezazo: 'Cabeceio!',
  };
  TRAD.fr = {
    titulo: 'Switcher en direct', tarjeta_desc: 'Vous êtes le réalisateur : mettez la bonne caméra à l’antenne.', jugar: 'Jouer', cerrar: 'Fermer', como: 'Comment jouer',
    como_1: 'Regardez l’action sur le moniteur À L’ANTENNE.', como_2: 'Touchez la bonne caméra avant la fin de la barre.',
    como_3: 'Enchaînez les bonnes réponses pour monter le combo. Si vous vous trompez ou êtes en retard, vous perdez des points.', como_4: 'Chaque jour, vous avez {m} manches avec récompense. Ensuite, vous pouvez jouer pour le plaisir.',
    entendido: 'À la réalisation !', hoy_n: 'Manches avec récompense aujourd’hui : {n} sur {m}', premio_rango: 'Récompense par manche : de {a} à {b}. Avec 5 étoiles, +1 de renommée.',
    sin_premio_hoy: 'Vous avez utilisé toutes vos manches avec récompense aujourd’hui. Jouez pour le plaisir.', mejor: 'Meilleur : {n}', corte_n: 'Coupe {n}/{m}', combo: 'Combo x{n}', al_aire: 'À L’ANTENNE',
    f_perfecto: 'Coupe parfaite !', f_bueno: 'Bonne coupe, mais ici il fallait : {cam}.', f_mal: 'Mauvaise caméra : ici il fallait {cam}. {uso}', f_tarde: 'Trop tard : « {m} » est passé sur la mauvaise caméra.',
    fin_t: 'Fin de la diffusion !', puntos_fin: '{n} points', aciertos: 'Réussites : {a} sur {n}', record: 'Nouveau record !', premio_ok: 'Récompense : {m}', premio_fama: 'Récompense : {m} et +1 de renommée',
    sin_premio: 'Cette manche était pour le plaisir : vous avez déjà utilisé vos manches avec récompense du jour.', queda: 'Manches avec récompense restantes aujourd’hui : {n}', otra: 'Une autre manche', salir: 'Quitter',
    c_principal: 'Principale (tribune)', c_cerrada: 'Gros plan', c_arco: 'Derrière le but', c_hombro: 'Épaule / terrain', c_lenta: 'Super ralenti', c_dron: 'Drone',
    u_principal: 'La principale montre toute l’action.', u_cerrada: 'Le gros plan montre le visage et la réaction.', u_arco: 'Derrière le but, on voit le tir.',
    u_hombro: 'La caméra épaule donne l’émotion de la fête.', u_lenta: 'Le super ralenti sert à rejouer l’action.', u_dron: 'Le drone montre tout le stade.',
    m_saque: 'Coup d’envoi : stade plein', m_construccion: 'Relance depuis l’arrière', m_avance: 'Longue passe dans la surface', m_encara: 'Le 9 file seul', m_tiro: 'Tir au but !',
    m_gol: 'But ! Le buteur court', m_festejo: 'Toute l’équipe fête le but', m_repe: 'Il faut rejouer le but', m_falta: 'Faute dans la surface', m_reclamo: 'Tout le monde proteste auprès de l’arbitre',
    m_penal_listo: 'Le ballon sur le point de penalty', m_penal_tiro: 'Il tire le penalty !', m_corner: 'Corner : le tireur', m_centro: 'Le centre arrive dans la surface', m_cabezazo: 'Tête !',
  };
  TRAD.de = {
    titulo: 'Live-Switcher', tarjeta_desc: 'Du bist der Regisseur: Schalte die richtige Kamera auf Sendung.', jugar: 'Spielen', cerrar: 'Schließen', como: 'So wird gespielt',
    como_1: 'Sieh dir die Spielszene auf dem Monitor ON AIR an.', como_2: 'Tippe die richtige Kamera, bevor der Balken abläuft.',
    como_3: 'Triff mehrmals hintereinander, um die Combo zu steigern. Bei Fehlern oder zu spät verlierst du Punkte.', como_4: 'Jeden Tag hast du {m} Runden mit Preis. Danach kannst du aus Spaß spielen.',
    entendido: 'Los geht’s!', hoy_n: 'Preisrunden heute: {n} von {m}', premio_rango: 'Preis pro Runde: {a} bis {b}. Mit 5 Sternen +1 Ruf.',
    sin_premio_hoy: 'Heute hast du alle Preisrunden benutzt. Spiele aus Spaß.', mejor: 'Beste: {n}', corte_n: 'Schnitt {n}/{m}', combo: 'Combo x{n}', al_aire: 'ON AIR',
    f_perfecto: 'Perfekter Schnitt!', f_bueno: 'Guter Schnitt, aber hier war besser: {cam}.', f_mal: 'Falsche Kamera: hier gehörte {cam} hin. {uso}', f_tarde: 'Zu spät: „{m}“ lief mit der falschen Kamera.',
    fin_t: 'Ende der Übertragung!', puntos_fin: '{n} Punkte', aciertos: 'Treffer: {a} von {n}', record: 'Neuer Rekord!', premio_ok: 'Preis: {m}', premio_fama: 'Preis: {m} und +1 Ruf',
    sin_premio: 'Diese Runde war nur zum Spaß: Du hast die Preisrunden von heute schon benutzt.', queda: 'Verbleibende Preisrunden heute: {n}', otra: 'Noch eine Runde', salir: 'Beenden',
    c_principal: 'Hauptkamera (Tribüne)', c_cerrada: 'Nahaufnahme', c_arco: 'Hinter dem Tor', c_hombro: 'Schulterkamera / Platz', c_lenta: 'Superzeitlupe', c_dron: 'Drohne',
    u_principal: 'Die Hauptkamera zeigt die ganze Szene.', u_cerrada: 'Die Nahaufnahme zeigt Gesicht und Reaktion.', u_arco: 'Hinter dem Tor sieht man den Schuss.',
    u_hombro: 'Die Schulterkamera bringt die Freude des Jubels.', u_lenta: 'Die Superzeitlupe zeigt die Szene noch einmal.', u_dron: 'Die Drohne zeigt das ganze Stadion.',
    m_saque: 'Anstoß: volles Stadion', m_construccion: 'Aufbau von hinten', m_avance: 'Langer Pass in den Strafraum', m_encara: 'Der Neuner läuft allein los', m_tiro: 'Schuss aufs Tor!',
    m_gol: 'Tor! Der Torschütze läuft', m_festejo: 'Die ganze Mannschaft jubelt', m_repe: 'Das Tor muss wiederholt werden', m_falta: 'Foul im Strafraum', m_reclamo: 'Alle protestieren beim Schiedsrichter',
    m_penal_listo: 'Der Ball auf dem Elfmeterpunkt', m_penal_tiro: 'Er schießt den Elfmeter!', m_corner: 'Eckball: der Schütze', m_centro: 'Die Flanke fliegt in den Strafraum', m_cabezazo: 'Kopfball!',
  };
  TRAD.it = {
    titulo: 'Switcher dal vivo', tarjeta_desc: 'Sei il regista: metti in onda la telecamera giusta.', jugar: 'Gioca', cerrar: 'Chiudi', como: 'Come si gioca',
    como_1: 'Guarda l’azione sul monitor IN ONDA.', como_2: 'Tocca la telecamera giusta prima che la barra finisca.',
    como_3: 'Indovina di seguito per alzare il combo. Se sbagli o sei in ritardo, perdi punti.', como_4: 'Ogni giorno hai {m} partite con premio. Poi puoi giocare per divertimento.',
    entendido: 'Si va in regia!', hoy_n: 'Partite con premio oggi: {n} su {m}', premio_rango: 'Premio per partita: da {a} a {b}. Con 5 stelle, +1 fama.',
    sin_premio_hoy: 'Oggi hai finito le partite con premio. Gioca per divertimento.', mejor: 'Migliore: {n}', corte_n: 'Taglio {n}/{m}', combo: 'Combo x{n}', al_aire: 'IN ONDA',
    f_perfecto: 'Taglio perfetto!', f_bueno: 'Bel taglio, ma qui andava meglio: {cam}.', f_mal: 'Telecamera sbagliata: qui serviva {cam}. {uso}', f_tarde: 'Tardi: «{m}» è andato in onda con la telecamera sbagliata.',
    fin_t: 'Fine della trasmissione!', puntos_fin: '{n} punti', aciertos: 'Giuste: {a} su {n}', record: 'Nuovo record!', premio_ok: 'Premio: {m}', premio_fama: 'Premio: {m} e +1 fama',
    sin_premio: 'Questa partita era per divertimento: hai già usato quelle con premio di oggi.', queda: 'Partite con premio rimaste oggi: {n}', otra: 'Un’altra partita', salir: 'Esci',
    c_principal: 'Principale (tribuna)', c_cerrada: 'Primo piano', c_arco: 'Dietro la porta', c_hombro: 'A spalla / campo', c_lenta: 'Super slow motion', c_dron: 'Drone',
    u_principal: 'La principale mostra tutta l’azione.', u_cerrada: 'Il primo piano mostra il volto e la reazione.', u_arco: 'Dietro la porta si vede il tiro.',
    u_hombro: 'La telecamera a spalla dà l’emozione dell’esultanza.', u_lenta: 'La super slow motion serve per rivedere l’azione.', u_dron: 'Il drone mostra tutto lo stadio.',
    m_saque: 'Calcio d’inizio: stadio pieno', m_construccion: 'Si costruisce da dietro', m_avance: 'Lancio lungo in area', m_encara: 'Il 9 parte da solo', m_tiro: 'Tiro in porta!',
    m_gol: 'Gol! Il marcatore corre', m_festejo: 'Esulta tutta la squadra', m_repe: 'Bisogna rivedere il gol', m_falta: 'Fallo in area', m_reclamo: 'Tutti protestano con l’arbitro',
    m_penal_listo: 'Il pallone sul dischetto', m_penal_tiro: 'Batte il rigore!', m_corner: 'Calcio d’angolo: chi batte', m_centro: 'Il cross vola in area', m_cabezazo: 'Colpo di testa!',
  };
  TRAD.ru = {
    titulo: 'Свитчер в эфире', tarjeta_desc: 'Вы режиссёр: выведите нужную камеру в эфир.', jugar: 'Играть', cerrar: 'Закрыть', como: 'Как играть',
    como_1: 'Смотрите на эпизод на мониторе В ЭФИРЕ.', como_2: 'Нажмите нужную камеру, пока не закончилась полоса.',
    como_3: 'Попадайте подряд, чтобы поднять комбо. Ошибка или опоздание — минус очки.', como_4: 'Каждый день у вас {m} раунда с призом. Потом можно играть для удовольствия.',
    entendido: 'К режиссуре!', hoy_n: 'Раундов с призом сегодня: {n} из {m}', premio_rango: 'Приз за раунд: от {a} до {b}. За 5 звёзд — +1 к известности.',
    sin_premio_hoy: 'Сегодня вы использовали все раунды с призом. Играйте для удовольствия.', mejor: 'Лучший: {n}', corte_n: 'Склейка {n}/{m}', combo: 'Комбо x{n}', al_aire: 'В ЭФИРЕ',
    f_perfecto: 'Идеальная склейка!', f_bueno: 'Хорошо, но здесь лучше подходила: {cam}.', f_mal: 'Не та камера: здесь нужна {cam}. {uso}', f_tarde: 'Поздно: «{m}» вышел не с той камеры.',
    fin_t: 'Конец трансляции!', puntos_fin: 'Очков: {n}', aciertos: 'Попаданий: {a} из {n}', record: 'Новый рекорд!', premio_ok: 'Приз: {m}', premio_fama: 'Приз: {m} и +1 к известности',
    sin_premio: 'Этот раунд был для удовольствия: раунды с призом на сегодня уже использованы.', queda: 'Осталось раундов с призом сегодня: {n}', otra: 'Ещё раунд', salir: 'Выйти',
    c_principal: 'Главная (трибуна)', c_cerrada: 'Крупный план', c_arco: 'За воротами', c_hombro: 'С плеча / поле', c_lenta: 'Суперзамедленная', c_dron: 'Дрон',
    u_principal: 'Главная камера показывает весь эпизод.', u_cerrada: 'Крупный план показывает лицо и эмоции.', u_arco: 'За воротами хорошо виден удар.',
    u_hombro: 'Камера с плеча передаёт радость праздника.', u_lenta: 'Суперзамедленная нужна для повтора эпизода.', u_dron: 'Дрон показывает весь стадион.',
    m_saque: 'Начальный удар: полный стадион', m_construccion: 'Игра от своих ворот', m_avance: 'Длинная передача в штрафную', m_encara: 'Девятый выходит один на один', m_tiro: 'Удар по воротам!',
    m_gol: 'Гол! Автор гола бежит', m_festejo: 'Вся команда празднует', m_repe: 'Нужно повторить гол', m_falta: 'Фол в штрафной', m_reclamo: 'Все спорят с судьёй',
    m_penal_listo: 'Мяч на точке пенальти', m_penal_tiro: 'Он бьёт пенальти!', m_corner: 'Угловой: исполнитель', m_centro: 'Подача летит в штрафную', m_cabezazo: 'Удар головой!',
  };
  TRAD.tr = {
    titulo: 'Canlı Switcher', tarjeta_desc: 'Yönetmen sensin: doğru kamerayı yayına ver.', jugar: 'Oyna', cerrar: 'Kapat', como: 'Nasıl oynanır?',
    como_1: 'Pozisyonu YAYINDA monitöründen izle.', como_2: 'Çubuk bitmeden doğru kameraya dokun.',
    como_3: 'Üst üste doğru bilirsen kombo artar. Yanlış yaparsan ya da geç kalırsan puan kaybedersin.', como_4: 'Her gün {m} ödüllü turun var. Sonra eğlence için oynayabilirsin.',
    entendido: 'Yönetelim!', hoy_n: 'Bugünkü ödüllü turlar: {n} / {m}', premio_rango: 'Tur başına ödül: {a} ile {b} arası. 5 yıldızda +1 şöhret.',
    sin_premio_hoy: 'Bugünkü ödüllü turlarını bitirdin. Eğlence için oyna.', mejor: 'En iyi: {n}', corte_n: 'Kesme {n}/{m}', combo: 'Kombo x{n}', al_aire: 'YAYINDA',
    f_perfecto: 'Mükemmel kesme!', f_bueno: 'İyi kesme, ama burada daha iyisi: {cam}.', f_mal: 'Yanlış kamera: burada {cam} gerekirdi. {uso}', f_tarde: 'Geç kaldın: “{m}” yanlış kamerayla yayına çıktı.',
    fin_t: 'Yayın bitti!', puntos_fin: '{n} puan', aciertos: 'Doğru: {a} / {n}', record: 'Yeni rekor!', premio_ok: 'Ödül: {m}', premio_fama: 'Ödül: {m} ve +1 şöhret',
    sin_premio: 'Bu tur eğlence içindi: bugünkü ödüllü turları zaten kullandın.', queda: 'Bugün kalan ödüllü tur: {n}', otra: 'Bir tur daha', salir: 'Çık',
    c_principal: 'Ana kamera (tribün)', c_cerrada: 'Yakın plan', c_arco: 'Kalenin arkası', c_hombro: 'Omuz / saha', c_lenta: 'Süper ağır çekim', c_dron: 'Dron',
    u_principal: 'Ana kamera pozisyonun tamamını gösterir.', u_cerrada: 'Yakın plan yüzü ve tepkiyi gösterir.', u_arco: 'Kalenin arkasından şut iyi görünür.',
    u_hombro: 'Omuz kamerası kutlamanın heyecanını verir.', u_lenta: 'Süper ağır çekim pozisyonu tekrar göstermek içindir.', u_dron: 'Dron tüm stadyumu gösterir.',
    m_saque: 'Başlama vuruşu: dolu stadyum', m_construccion: 'Arkadan oyun kuruyorlar', m_avance: 'Ceza sahasına uzun pas', m_encara: '9 numara tek başına çıkıyor', m_tiro: 'Kaleye şut!',
    m_gol: 'Gol! Golcü koşuyor', m_festejo: 'Tüm takım kutluyor', m_repe: 'Golü tekrar göstermek lazım', m_falta: 'Ceza sahasında faul', m_reclamo: 'Herkes hakeme itiraz ediyor',
    m_penal_listo: 'Top penaltı noktasında', m_penal_tiro: 'Penaltıyı atıyor!', m_corner: 'Korner: atışı yapan', m_centro: 'Orta ceza sahasına uçuyor', m_cabezazo: 'Kafa vuruşu!',
  };
  TRAD.id = {
    titulo: 'Switcher Langsung', tarjeta_desc: 'Kamu sutradaranya: tayangkan kamera yang tepat.', jugar: 'Main', cerrar: 'Tutup', como: 'Cara bermain',
    como_1: 'Lihat aksinya di monitor TAYANG.', como_2: 'Ketuk kamera yang tepat sebelum bilah waktu habis.',
    como_3: 'Benar berturut-turut untuk menaikkan kombo. Kalau salah atau terlambat, poin berkurang.', como_4: 'Setiap hari ada {m} ronde berhadiah. Setelah itu boleh main untuk senang-senang.',
    entendido: 'Ayo menyutradarai!', hoy_n: 'Ronde berhadiah hari ini: {n} dari {m}', premio_rango: 'Hadiah per ronde: {a} sampai {b}. Dengan 5 bintang, +1 ketenaran.',
    sin_premio_hoy: 'Ronde berhadiah hari ini sudah habis. Main untuk senang-senang.', mejor: 'Terbaik: {n}', corte_n: 'Potong {n}/{m}', combo: 'Kombo x{n}', al_aire: 'TAYANG',
    f_perfecto: 'Potongan sempurna!', f_bueno: 'Potongan bagus, tapi di sini lebih tepat: {cam}.', f_mal: 'Kamera salah: di sini harusnya {cam}. {uso}', f_tarde: 'Terlambat: “{m}” tayang dengan kamera yang salah.',
    fin_t: 'Siaran selesai!', puntos_fin: '{n} poin', aciertos: 'Benar: {a} dari {n}', record: 'Rekor baru!', premio_ok: 'Hadiah: {m}', premio_fama: 'Hadiah: {m} dan +1 ketenaran',
    sin_premio: 'Ronde ini untuk senang-senang: ronde berhadiah hari ini sudah terpakai.', queda: 'Sisa ronde berhadiah hari ini: {n}', otra: 'Ronde lagi', salir: 'Keluar',
    c_principal: 'Utama (tribun)', c_cerrada: 'Close-up', c_arco: 'Di belakang gawang', c_hombro: 'Di bahu / lapangan', c_lenta: 'Super slow motion', c_dron: 'Drone',
    u_principal: 'Kamera utama menampilkan seluruh aksi.', u_cerrada: 'Close-up menampilkan wajah dan reaksi.', u_arco: 'Dari belakang gawang tembakan terlihat jelas.',
    u_hombro: 'Kamera bahu memberi suasana perayaan.', u_lenta: 'Super slow motion dipakai untuk ulangan aksi.', u_dron: 'Drone menampilkan seluruh stadion.',
    m_saque: 'Kick-off: stadion penuh', m_construccion: 'Membangun serangan dari belakang', m_avance: 'Umpan panjang ke kotak penalti', m_encara: 'Nomor 9 maju sendirian', m_tiro: 'Tembakan ke gawang!',
    m_gol: 'Gol! Pencetak gol berlari', m_festejo: 'Seluruh tim merayakan', m_repe: 'Gol perlu diulang', m_falta: 'Pelanggaran di kotak penalti', m_reclamo: 'Semua protes ke wasit',
    m_penal_listo: 'Bola di titik penalti', m_penal_tiro: 'Dia menendang penalti!', m_corner: 'Tendangan sudut: sang penendang', m_centro: 'Umpan silang melayang ke kotak penalti', m_cabezazo: 'Sundulan!',
  };
  TRAD['zh-CN'] = {
    titulo: '现场切换', tarjeta_desc: '你是导播：把正确的机位切到直播。', jugar: '开始', cerrar: '关闭', como: '怎么玩',
    como_1: '在“直播中”监视器上看比赛画面。', como_2: '在进度条走完之前，点击正确的机位。',
    como_3: '连续选对可以提高连击。选错或太慢会扣分。', como_4: '每天有 {m} 轮有奖励。之后可以免费随便玩。',
    entendido: '开始导播！', hoy_n: '今天的奖励轮数：{n}/{m}', premio_rango: '每轮奖励：{a} 到 {b}。5 星另加 1 点名气。',
    sin_premio_hoy: '今天的奖励轮数已用完。可以随便玩玩。', mejor: '最佳：{n}', corte_n: '第 {n}/{m} 次切换', combo: '连击 x{n}', al_aire: '直播中',
    f_perfecto: '切得漂亮！', f_bueno: '切得不错，不过这里更适合：{cam}。', f_mal: '机位不对：这里应该用{cam}。{uso}', f_tarde: '太晚了：“{m}”播出时用错了机位。',
    fin_t: '直播结束！', puntos_fin: '{n} 分', aciertos: '答对：{a}/{n}', record: '新纪录！', premio_ok: '奖励：{m}', premio_fama: '奖励：{m} 和 +1 名气',
    sin_premio: '这一轮是随便玩的：今天的奖励轮数已经用完。', queda: '今天剩余奖励轮数：{n}', otra: '再来一轮', salir: '退出',
    c_principal: '主机位（看台）', c_cerrada: '特写', c_arco: '球门后', c_hombro: '肩扛 / 场边', c_lenta: '超慢动作', c_dron: '无人机',
    u_principal: '主机位能看到整个过程。', u_cerrada: '特写能看到表情和反应。', u_arco: '在球门后面能看清射门。',
    u_hombro: '肩扛机位能拍出庆祝的热闹。', u_lenta: '超慢动作用来回放精彩镜头。', u_dron: '无人机能看到整个球场。',
    m_saque: '开球：座无虚席', m_construccion: '从后场组织进攻', m_avance: '长传进禁区', m_encara: '9 号单刀突进', m_tiro: '射门！',
    m_gol: '进球！进球者狂奔', m_festejo: '全队一起庆祝', m_repe: '需要回放这个进球', m_falta: '禁区内犯规', m_reclamo: '大家都在向裁判抗议',
    m_penal_listo: '球放在点球点上', m_penal_tiro: '他主罚点球！', m_corner: '角球：主罚球员', m_centro: '传中球飞向禁区', m_cabezazo: '头球！',
  };

  const idioma = () => { try { const c = root.I18N && root.I18N.idioma; return c && TRAD[c] ? c : 'es'; } catch (e) { return 'es'; } };
  function t(k, p) {
    const d = TRAD[idioma()];
    let s = d[k] !== undefined ? d[k] : TRAD.es[k] !== undefined ? TRAD.es[k] : k;
    if (p) s = String(s).replace(/\{(\w+)\}/g, (m, x) => (p[x] !== undefined && p[x] !== null ? p[x] : m));
    return s;
  }
  const esc = (x) => String(x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dinero = (n) => (root.I18N && root.I18N.money ? root.I18N.money(n) : '$' + Math.round(n).toLocaleString('es-EC'));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* =========================================================
     Reglas (sin pantalla: se prueban en Node)
     ========================================================= */
  // Fecha de hoy, igual que js/tema.js (window.__ENVIVO_FECHA y ?fecha=AAAA-MM-DD sirven para probar)
  function fechaHoy() {
    try {
      if (typeof root.__ENVIVO_FECHA === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(root.__ENVIVO_FECHA)) return root.__ENVIVO_FECHA;
      const m = root.location && /[?&]fecha=([^&#]*)/.exec(root.location.search);
      if (m && /^\d{4}-\d{2}-\d{2}$/.test(decodeURIComponent(m[1]))) return decodeURIComponent(m[1]);
    } catch (e) { /* sigue con el reloj */ }
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  const esIntento = (s) => !!(s && (s.intento === true || (G && typeof G.esIntento === 'function' && G.esIntento(s))));
  // Se abre al terminar el capítulo 1 (primeros 3 eventos); nunca en un intento en línea
  function desbloqueado(s) { return !!s && !esIntento(s) && (s.storyDone === true || (s.chapter || 0) >= 1); }
  // Estado guardado (se crea o se arregla si falta o viene raro de una partida vieja)
  function estado(s) {
    if (!s || typeof s !== 'object') return null;
    let w = s.switcher;
    if (!w || typeof w !== 'object' || Array.isArray(w)) w = s.switcher = {};
    const n = (v) => { v = Math.floor(Number(v)); return isFinite(v) && v > 0 ? v : 0; };
    w.dia = typeof w.dia === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(w.dia) ? w.dia : '';
    w.jugadas = n(w.jugadas); w.mejor = n(w.mejor); w.total = n(w.total); w.visto = w.visto ? 1 : 0;
    return w;
  }
  // Rondas hechas hoy. Si el reloj del celular se atrasa (dia guardado > hoy) no se regalan rondas: sigue contando el día guardado
  function jugadasHoy(s) {
    const w = estado(s); if (!w) return 0;
    return w.dia && w.dia >= fechaHoy() ? w.jugadas : 0;
  }
  const rondasPremioQuedan = (s) => Math.max(0, AJUSTE.rondasPremio - jugadasHoy(s));
  // Lo que cobra de típico por evento: promedio de lo ganado (con unas pocas partidas, un valor de partida)
  function pagoTipico(s) {
    const st = (s && s.stats) || {};
    const p = st.events >= 3 && st.earned > 0 ? st.earned / st.events : AJUSTE.pagoDefecto;
    return clamp(p, AJUSTE.pagoMin, AJUSTE.pagoMax);
  }
  // Premio de una ronda con premio, según estrellas (1 a 5): dinero del juego y fama
  function premioDe(s, estrellas) {
    const e = clamp(Math.round(Number(estrellas) || 1), 1, 5);
    const dinero$ = Math.max(AJUSTE.premioMin, Math.round(pagoTipico(s) * AJUSTE.pctPremio[e - 1] / 5) * 5);
    return { dinero: dinero$, fama: e >= 5 ? AJUSTE.famaCinco : 0 };
  }
  // Puntos de un corte. tipo: 'ok' | 'alt' | 'mal' | 'tarde'; restante: 0 a 1 del tiempo que sobraba; combo: aciertos seguidos antes
  function puntosCorte(tipo, restante, combo) {
    const r = clamp(Number(restante) || 0, 0, 1), c = Math.max(0, combo | 0);
    if (tipo === 'ok') return { pts: AJUSTE.base + Math.round(AJUSTE.rapido * r) + Math.min(AJUSTE.comboMax, AJUSTE.comboPaso * c), combo: c + 1 };
    if (tipo === 'alt') return { pts: AJUSTE.alt + Math.round(10 * r), combo: c };
    if (tipo === 'tarde') return { pts: AJUSTE.tarde, combo: 0 };
    return { pts: AJUSTE.mal, combo: 0 };
  }
  // Puntaje perfecto (todo bien, al instante) de una ronda de n cortes
  function maxPuntos(n) {
    let m = 0;
    for (let i = 0; i < n; i++) m += AJUSTE.base + AJUSTE.rapido + Math.min(AJUSTE.comboMax, AJUSTE.comboPaso * i);
    return m;
  }
  function estrellas(puntaje, n) {
    const m = maxPuntos(n || 8) || 1, p = Math.max(0, puntaje) / m, C = AJUSTE.cortarEstrellas;
    return p >= C[3] ? 5 : p >= C[2] ? 4 : p >= C[1] ? 3 : p >= C[0] ? 2 : 1;
  }
  /* Termina una ronda: cuenta el día, guarda el mejor puntaje y, si todavía hay rondas con premio hoy, paga.
     Un intento en línea no se toca. Devuelve { premiado, dinero, fama, record, quedan } */
  function cerrarRonda(s, res) {
    if (!s || esIntento(s)) return { premiado: false, dinero: 0, fama: 0, record: false, quedan: 0, intento: true };
    const w = estado(s), hoy = fechaHoy();
    const antes = jugadasHoy(s);
    if (!w.dia || w.dia < hoy) { w.dia = hoy; w.jugadas = 0; }
    const puntaje = Math.max(0, Math.round(Number(res && res.score) || 0));
    const est = clamp(Math.round(Number(res && res.estrellas) || 1), 1, 5);
    const premiado = antes < AJUSTE.rondasPremio;
    const record = puntaje > w.mejor;
    if (record) w.mejor = puntaje;
    w.jugadas++; w.total++;
    let dinero$ = 0, fama = 0;
    if (premiado) {
      const p = premioDe(s, est); dinero$ = p.dinero; fama = p.fama;
      s.money = (Number(s.money) || 0) + dinero$;
      if (fama) s.rep = clamp((Number(s.rep) || 0) + fama, 0, 100);
    }
    return { premiado, dinero: dinero$, fama, record, quedan: rondasPremioQuedan(s) };
  }
  // Extensión de la lógica: solo arregla el estado al cargar (los intentos en línea no la aplican)
  function registrarExt() {
    if (!G || typeof G.registrarExtension !== 'function') return;
    G.registrarExtension({ id: ID, migrar: (s) => { estado(s); } });
  }
  registrarExt();

  // Opciones de un corte: la cámara perfecta y 3 más al azar, mezcladas
  function barajar(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  function opcionesDe(m, rng) {
    const otras = barajar(CAMS.filter((c) => c !== m.ok[0]), rng).slice(0, 3);
    return barajar([m.ok[0]].concat(otras), rng);
  }
  const ventanaMs = (i, n) => Math.round(AJUSTE.ventana[0] + (AJUSTE.ventana[1] - AJUSTE.ventana[0]) * (n > 1 ? i / (n - 1) : 0));

  const API = { AJUSTE, CAMS, MOMENTOS, JUGADAS, TRAD, t, fechaHoy, desbloqueado, estado, jugadasHoy, rondasPremioQuedan, pagoTipico, premioDe, puntosCorte, maxPuntos,
    estrellas, cerrarRonda, opcionesDe, ventanaMs };
  root.Switcher = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof document === 'undefined') return; // en Node solo las reglas

  /* =========================================================
     Pantalla
     ========================================================= */
  const st = { ctx: null, abierto: false, vista: 'menu', r: null, rng: Math.random, fin: null };
  const S = () => { try { return st.ctx && st.ctx.S ? st.ctx.S() : null; } catch (e) { return null; } };
  const reducir = () => { try { return root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const sonido = (n, x) => { try { const sn = (st.ctx && st.ctx.snd) || root.Sound; if (sn && sn.play) sn.play(n, x); } catch (e) { /* sin sonido */ } };
  const $ = (id) => document.getElementById(id);
  const ahora = () => (root.performance && root.performance.now ? root.performance.now() : Date.now());

  /* ---------- Dibujo de la cancha ---------- */
  const CANCHA = (() => {
    let b = '<rect x="-20" y="-20" width="240" height="160" fill="#1c6b34"/>';
    for (let i = 0; i < 10; i++) if (i % 2) b += `<rect x="${i * 20}" y="0" width="20" height="120" fill="#1f7a3b"/>`;
    b += '<g fill="none" stroke="#ffffffcc" stroke-width="1">'
      + '<rect x="4" y="4" width="192" height="112"/><path d="M100 4v112"/><circle cx="100" cy="60" r="14"/>'
      + '<rect x="160" y="24" width="36" height="72"/><rect x="180" y="40" width="16" height="40"/><rect x="4" y="24" width="36" height="72"/><rect x="4" y="40" width="16" height="40"/>'
      + '</g><circle cx="100" cy="60" r="1.2" fill="#fff"/><circle cx="178" cy="60" r="1.2" fill="#fff"/>'
      + '<rect class="sw-arco" x="196" y="50" width="6" height="20" fill="#ffffff22" stroke="#fff" stroke-width="1"/>'
      + '<rect x="-2" y="50" width="6" height="20" fill="#ffffff22" stroke="#fff" stroke-width="1"/>';
    return b;
  })();
  // Cada cámara muestra una parte distinta de la cancha (viewBox centrado en f)
  function vista(cam, f) {
    const ven = (w, h, cx, cy) => { const x = clamp(cx - w / 2, -6, 206 - w), y = clamp(cy - h / 2, -4, 124 - h); return `${x.toFixed(1)} ${y.toFixed(1)} ${w} ${h}`; };
    const fx = f ? f[0] : 100, fy = f ? f[1] : 60;
    if (cam === 'cerrada') return ven(56, 33.6, fx, fy);
    if (cam === 'arco') return ven(70, 42, 166, 60);
    if (cam === 'hombro') return ven(104, 62.4, fx, fy);
    if (cam === 'lenta') return ven(84, 50.4, fx, fy);
    if (cam === 'dron') return '-14 -9 228 137';
    return '-2 -2 204 124';
  }
  function svgEscena(m, cam, dl) {
    const mv = (c, cls, r, extra) => `<circle class="${cls}" cx="${c[0]}" cy="${c[1]}" r="${r}" style="--dx:${c[2] - c[0]}px;--dy:${c[3] - c[1]}px"${extra || ''}/>`;
    let g = '';
    (m.d || []).forEach((c) => { g += mv(c, 'sw-j sw-d', 3.4); });
    if (m.k) g += mv(m.k, 'sw-j sw-k', 3.4);
    (m.a || []).forEach((c, i) => { g += mv(c, 'sw-j sw-a', 3.4) + ''; if (i === 0) g += mv(c, 'sw-j sw-foco', 5.6); });
    if (m.r) g += mv(m.r, 'sw-j sw-r', 3.2);
    g += mv(m.b, 'sw-bal', 2);
    const slow = cam === 'lenta' ? 2.4 : 1;
    return `<svg class="sw-svg" viewBox="${vista(cam, m.f)}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" data-cam="${cam}"${m.ev === 'gol' ? ' data-gol="1"' : ''}`
      + ` style="--ms:${m.ms}ms;--k:${slow};--dl:${Math.round(dl)}ms">${CANCHA}${g}</svg>`;
  }

  /* ---------- Estilos ---------- */
  function css() {
    if ($('sw-css')) return;
    const s = document.createElement('style');
    s.id = 'sw-css';
    s.textContent = `
      #sw-panel{position:fixed;inset:0;z-index:26;background:var(--bg);display:flex;flex-direction:column;padding-top:env(safe-area-inset-top,0px);overflow:hidden}
      #sw-panel[hidden]{display:none}
      .sw-top{display:flex;align-items:center;gap:8px;padding:8px max(14px,env(safe-area-inset-right,0px)) 4px max(14px,env(safe-area-inset-left,0px))}
      .sw-top h2{flex:1;min-width:0;margin:0;font-size:19px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .sw-x{flex:none;width:44px;height:44px;border-radius:12px;border:1px solid var(--line);background:var(--panel2);color:var(--text);font-size:18px;padding:0}
      .sw-cuerpo{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;padding:8px max(16px,env(safe-area-inset-right,0px)) calc(18px + env(safe-area-inset-bottom,0px)) max(16px,env(safe-area-inset-left,0px))}
      .sw-cuerpo .btn{margin-top:10px;min-height:48px;font-size:16px}
      .sw-hero{display:block;width:100%;border-radius:12px;border:1px solid var(--line);overflow:hidden;aspect-ratio:5/3;max-height:34vh;background:#0b0d12;margin:0 auto 10px}
      .sw-hero .sw-svg{width:100%;height:100%;display:block}
      .sw-pasos{margin:8px 0;padding:0;list-style:none;counter-reset:p}
      .sw-pasos li{counter-increment:p;display:flex;gap:10px;align-items:flex-start;margin:9px 0;font-size:15px;line-height:1.35}
      .sw-pasos li::before{content:counter(p);flex:none;width:26px;height:26px;border-radius:50%;background:var(--red);color:#fff;font-weight:800;display:grid;place-items:center;font-size:14px}
      .sw-rondas{display:flex;gap:8px;align-items:center;margin:8px 0}
      .sw-rondas i{width:16px;height:16px;border-radius:50%;border:2px solid var(--amber);display:inline-block}
      .sw-rondas i.on{background:var(--amber)}
      .sw-hud{display:flex;align-items:center;gap:8px;justify-content:space-between;padding:2px max(16px,env(safe-area-inset-right,0px)) 6px max(16px,env(safe-area-inset-left,0px));font-size:14px;font-weight:700}
      .sw-hud .pts{font-family:var(--f-mono);font-size:20px;color:var(--amber)}
      .sw-hud .cb{color:var(--green);min-width:78px;text-align:end}
      .sw-juego{flex:1;min-height:0;display:flex;flex-direction:column;padding:0 max(12px,env(safe-area-inset-right,0px)) calc(10px + env(safe-area-inset-bottom,0px)) max(12px,env(safe-area-inset-left,0px))}
      .sw-mon{position:relative;width:min(100%,calc(36vh * 5 / 3));aspect-ratio:5/3;margin:0 auto;border-radius:10px;overflow:hidden;border:2px solid #2a3242;background:#000;flex:none}
      .sw-mon.on{border-color:var(--red);box-shadow:0 0 0 1px #ff3b3b66,0 0 18px #ff3b3b44}
      .sw-mon .sw-svg{width:100%;height:100%;display:block}
      .sw-mon[data-cam=hombro] .sw-svg{transform:rotate(-2.5deg) scale(1.2)}
      .sw-air{position:absolute;left:8px;top:8px;background:#000b;color:#fff;font:700 11px/1 var(--f-body);letter-spacing:.5px;padding:5px 8px;border-radius:6px;display:flex;gap:6px;align-items:center;max-width:80%}
      .sw-air::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--red);box-shadow:0 0 8px var(--red);flex:none}
      .sw-lt{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(90deg,#0d1b3ef0,#0d1b3eb0);border-top:2px solid var(--amber);color:#fff;font:700 15px/1.2 var(--f-head);padding:6px 10px;text-transform:uppercase;letter-spacing:.4px}
      .sw-pop{position:absolute;right:10px;top:34px;font:800 26px/1 var(--f-mono);text-shadow:0 2px 6px #000;pointer-events:none;opacity:0}
      .sw-pop.up{animation:sw-pop 1s ease-out both}
      .sw-pop.ok{color:#5dff9a}.sw-pop.mal{color:#ff6b6b}
      @keyframes sw-pop{0%{opacity:0;transform:translateY(8px) scale(.8)}20%{opacity:1;transform:translateY(0) scale(1.15)}100%{opacity:0;transform:translateY(-18px) scale(1)}}
      .sw-bar{height:10px;border-radius:5px;background:var(--panel2);margin:8px 2px 0;overflow:hidden;flex:none}
      .sw-bar i{display:block;height:100%;width:100%;background:linear-gradient(90deg,var(--green),var(--amber) 60%,var(--red));transform-origin:left;transition:none}
      .sw-fb{flex:none;min-height:46px;display:flex;align-items:center;justify-content:center;text-align:center;font-weight:700;font-size:15px;line-height:1.25;padding:6px 4px;border-radius:8px;margin:6px 0 2px}
      .sw-fb.ok{color:#5dff9a}.sw-fb.alt{color:var(--amber)}.sw-fb.mal{color:#ff8a8a}
      .sw-tiles{display:grid;grid-template-columns:1fr 1fr;gap:8px;flex:1;min-height:0;align-content:start}
      .sw-tile{position:relative;display:flex;flex-direction:column;min-width:0;padding:0;border-radius:10px;border:2px solid var(--line);background:var(--panel);overflow:hidden;color:var(--text);text-align:start}
      .sw-tile:active{transform:scale(.98)}
      .sw-pv{display:block;height:clamp(54px,14.5vh,124px);background:#000;overflow:hidden}
      .sw-pv .sw-svg{width:100%;height:100%;display:block}
      .sw-tile[data-cam=hombro] .sw-pv .sw-svg{transform:rotate(-2.5deg) scale(1.2)}
      .sw-nm{display:flex;align-items:center;gap:6px;min-height:44px;padding:4px 8px;font-weight:700;font-size:13px;line-height:1.15}
      .sw-nm i{flex:none;width:20px;height:20px;border-radius:5px;background:var(--panel2);border:1px solid var(--line);font-style:normal;font-size:12px;display:grid;place-items:center}
      .sw-tile.ok{border-color:#2ecc71;box-shadow:0 0 0 2px #2ecc7166}
      .sw-tile.mal{border-color:#ff3b3b;box-shadow:0 0 0 2px #ff3b3b66}
      .sw-tile.alt{border-color:var(--amber)}
      .sw-tile[disabled]{opacity:1}
      .sw-tile.apaga{opacity:.55}
      .sw-tag{position:absolute;right:6px;top:6px;font:800 10px/1 var(--f-body);background:#000b;color:#fff;padding:3px 5px;border-radius:4px;letter-spacing:.5px}
      .sw-mon[data-cam=dron]::after,.sw-pv[data-cam=dron]::after{content:"";position:absolute;inset:0;pointer-events:none;box-shadow:inset 0 0 28px #000c}
      .sw-pv{position:relative}
      .sw-estrellas{display:flex;justify-content:center;gap:6px;font-size:40px;line-height:1;margin:8px 0;color:#3a4458}
      .sw-estrellas b{display:inline-block;font-weight:400}
      .sw-estrellas b.on{color:var(--amber);text-shadow:0 0 14px #ffb02088;animation:sw-star .5s ease-out both;animation-delay:calc(var(--i) * .16s)}
      @keyframes sw-star{0%{transform:scale(.2) rotate(-40deg);opacity:0}70%{transform:scale(1.3) rotate(8deg);opacity:1}100%{transform:scale(1) rotate(0)}}
      .sw-fin{text-align:center}
      .sw-fin .grande{font:800 44px/1.1 var(--f-mono);color:var(--amber);margin:4px 0}
      .sw-fin .record{color:var(--green);font-weight:800}
      .sw-premio{border:1px solid var(--amber);background:#221c0e;border-radius:12px;padding:12px;margin:12px 0;font-weight:700}
      /* Movimiento de la jugada: cada jugador y el balón van de A a B (--dx, --dy). --dl adelanta la animación si la cámara cambia a la mitad */
      .sw-j,.sw-bal{animation:sw-mov calc(var(--ms) * var(--k)) cubic-bezier(.4,0,.3,1) both;animation-delay:calc(var(--dl) * -1)}
      @keyframes sw-mov{from{transform:translate(0,0)}to{transform:translate(var(--dx),var(--dy))}}
      .sw-a{fill:#ff4d4d;stroke:#fff;stroke-width:.8}.sw-d{fill:#4da3ff;stroke:#fff;stroke-width:.8}.sw-k{fill:#ffd34d;stroke:#222;stroke-width:.8}.sw-r{fill:#111;stroke:#ffd34d;stroke-width:.8}
      .sw-foco{fill:none;stroke:#ffe27a;stroke-width:.8;stroke-dasharray:2 1.6}
      .sw-bal{fill:#fff;stroke:#111;stroke-width:.6}
      .sw-svg[data-gol] .sw-arco{animation:sw-red calc(var(--ms) * var(--k) * .5) steps(1) calc(var(--ms) * var(--k) * .75 - var(--dl)) both}
      @keyframes sw-red{from{fill:#ffffff22}to{fill:#fff}}
      .sw-svg[data-cam=lenta]{filter:saturate(.8) contrast(1.1)}
      .sw-rm .sw-j,.sw-rm .sw-bal{animation:none;transform:translate(var(--dx),var(--dy))}
      .sw-rm .sw-pop.up,.sw-rm .sw-estrellas b.on{animation:none;opacity:1}
      .sw-rm .sw-pop{display:none}
      @media (prefers-reduced-motion:reduce){.sw-j,.sw-bal{animation:none;transform:translate(var(--dx),var(--dy))}.sw-pop.up,.sw-estrellas b.on{animation:none}.sw-pop{display:none}.sw-estrellas b.on{opacity:1}.sw-tile:active{transform:none}}
      @media (max-height:700px){.sw-mon{width:min(100%,calc(30vh * 5 / 3))}.sw-fb{min-height:40px}}`;
    document.head.appendChild(s);
  }

  /* ---------- Pantallas ---------- */
  function construir() {
    css();
    if ($('sw-panel')) return;
    const p = document.createElement('div');
    p.id = 'sw-panel'; p.hidden = true; p.setAttribute('role', 'dialog'); p.setAttribute('aria-modal', 'true'); p.setAttribute('aria-label', t('titulo'));
    document.body.appendChild(p);
  }
  const cabecera = () => `<div class="sw-top"><h2>🎬 ${esc(t('titulo'))}</h2><button type="button" class="sw-x" data-sw="cerrar" aria-label="${esc(t('cerrar'))}">✕</button></div>`;
  function puntos(n) { return root.I18N && root.I18N.num ? root.I18N.num(n) : String(n); }
  const hero = (cam) => `<div class="sw-hero">${svgEscena(MOMENTOS.tiro, cam || 'principal', 0)}</div>`;
  function pintarIntro() {
    return `${cabecera()}<div class="sw-cuerpo">${hero('principal')}<h3>${esc(t('como'))}</h3>
      <ol class="sw-pasos"><li>${esc(t('como_1'))}</li><li>${esc(t('como_2'))}</li><li>${esc(t('como_3'))}</li><li>${esc(t('como_4', { m: AJUSTE.rondasPremio }))}</li></ol>
      <button type="button" class="btn main" data-sw="entendido">${esc(t('entendido'))}</button></div>`;
  }
  function pintarMenu() {
    const s = S(), w = estado(s), hoy = jugadasHoy(s), quedan = rondasPremioQuedan(s);
    const pts = [1, 2, 3].map((n) => `<i class="${n <= Math.min(AJUSTE.rondasPremio, hoy) ? 'on' : ''}"></i>`).join('');
    const pa = premioDe(s, 1).dinero, pb = premioDe(s, 5).dinero;
    return `${cabecera()}<div class="sw-cuerpo">${hero('principal')}
      <p style="margin:6px 0">${esc(t('tarjeta_desc'))}</p>
      <div class="sw-rondas" aria-hidden="true">${pts}</div>
      <p class="small" style="margin:4px 0"><b>${esc(t('hoy_n', { n: Math.min(hoy, AJUSTE.rondasPremio), m: AJUSTE.rondasPremio }))}</b></p>
      <p class="small muted" style="margin:4px 0">${esc(quedan > 0 ? t('premio_rango', { a: dinero(pa), b: dinero(pb) }) : t('sin_premio_hoy'))}</p>
      <p class="small muted num" style="margin:4px 0">${esc(t('mejor', { n: puntos(w ? w.mejor : 0) }))}</p>
      <button type="button" class="btn main" data-sw="jugar">▶ ${esc(t('jugar'))}</button>
      <button type="button" class="btn" data-sw="como">${esc(t('como'))}</button></div>`;
  }
  function pintarJuego() {
    return `${cabecera()}<div class="sw-hud"><span id="sw-corte"></span><span class="pts" id="sw-pts">0</span><span class="cb" id="sw-combo"></span></div>
      <div class="sw-juego"><div class="sw-mon on" id="sw-mon"></div><div class="sw-bar"><i id="sw-bar"></i></div>
      <div class="sw-fb" id="sw-fb" role="status" aria-live="polite"></div><div class="sw-tiles" id="sw-tiles"></div></div>`;
  }
  function pintarFin() {
    const f = st.fin; if (!f) return '';
    const est = [1, 2, 3, 4, 5].map((n) => `<b class="${n <= f.estrellas ? 'on' : ''}" style="--i:${n}">★</b>`).join('');
    const prem = f.res.premiado ? `<div class="sw-premio">🎁 ${esc(f.res.fama ? t('premio_fama', { m: dinero(f.res.dinero) }) : t('premio_ok', { m: dinero(f.res.dinero) }))}</div>`
      : `<div class="sw-premio" style="border-color:var(--line);background:var(--panel)">${esc(t('sin_premio'))}</div>`;
    return `${cabecera()}<div class="sw-cuerpo sw-fin"><h3>${esc(t('fin_t'))}</h3><div class="sw-estrellas" aria-label="${f.estrellas}/5">${est}</div>
      <div class="grande num">${esc(t('puntos_fin', { n: puntos(f.score) }))}</div>
      ${f.res.record ? `<div class="record">${esc(t('record'))}</div>` : `<div class="small muted num">${esc(t('mejor', { n: puntos(estado(S()).mejor) }))}</div>`}
      <div class="small muted" style="margin-top:4px">${esc(t('aciertos', { a: f.aciertos, n: f.n }))}</div>${prem}
      ${f.res.quedan > 0 ? `<p class="small muted">${esc(t('queda', { n: f.res.quedan }))}</p>` : ''}
      <button type="button" class="btn main" data-sw="jugar">${esc(t('otra'))}</button><button type="button" class="btn" data-sw="menu">${esc(t('salir'))}</button></div>`;
  }
  function pintar() {
    const p = $('sw-panel'); if (!p || !st.abierto) return;
    p.classList.toggle('sw-rm', reducir());
    p.innerHTML = st.vista === 'intro' ? pintarIntro() : st.vista === 'juego' ? pintarJuego() : st.vista === 'fin' ? pintarFin() : pintarMenu();
    const c = p.querySelector('.sw-cuerpo'); if (c) c.scrollTop = 0;
  }

  /* ---------- La ronda ---------- */
  function limpiarRonda() {
    const r = st.r; if (!r) return;
    if (r.iv) clearInterval(r.iv); if (r.to) clearTimeout(r.to);
    r.iv = r.to = null;
  }
  function jugar() {
    limpiarRonda();
    const J = JUGADAS[Math.floor(st.rng() * JUGADAS.length)];
    st.r = { jugada: J.id, cortes: J.cortes.slice(), n: J.cortes.length, i: 0, score: 0, combo: 0, aciertos: 0, prog: 'principal', estado: '', iv: null, to: null, t0: 0, ventana: 0, opc: [], m: null, hist: [] };
    st.vista = 'juego'; pintar();
    mostrarCorte();
  }
  function camNombre(c) { return t('c_' + c); }
  function pintarMonitor(dl) {
    const r = st.r, mon = $('sw-mon'); if (!mon) return;
    mon.dataset.cam = r.prog;
    mon.innerHTML = svgEscena(r.m, r.prog, dl) + `<span class="sw-air">${esc(t('al_aire'))} · ${esc(camNombre(r.prog))}</span><span class="sw-lt">${esc(t('m_' + r.cortes[r.i]))}</span><span class="sw-pop" id="sw-pop"></span>`;
  }
  function mostrarCorte() {
    const r = st.r; if (!r || !st.abierto) return;
    const id = r.cortes[r.i];
    r.m = MOMENTOS[id]; r.opc = opcionesDe(r.m, st.rng); r.ventana = ventanaMs(r.i, r.n); r.estado = 'espera';
    pintarMonitor(0);
    $('sw-tiles').innerHTML = r.opc.map((c, k) => `<button type="button" class="sw-tile" data-sw="cam" data-cam="${c}"><span class="sw-pv" data-cam="${c}">${svgEscena(r.m, c, 0)}</span>`
      + `<span class="sw-nm"><i>${k + 1}</i><span>${esc(camNombre(c))}</span></span></button>`).join('');
    $('sw-fb').className = 'sw-fb'; $('sw-fb').textContent = '';
    $('sw-corte').textContent = t('corte_n', { n: r.i + 1, m: r.n });
    $('sw-pts').textContent = puntos(r.score);
    $('sw-combo').textContent = r.combo >= 2 ? t('combo', { n: r.combo }) : '';
    const bar = $('sw-bar'); bar.style.transform = 'scaleX(1)';
    r.t0 = ahora();
    r.iv = setInterval(() => {
      const f = 1 - (ahora() - r.t0) / r.ventana;
      if (bar) bar.style.transform = `scaleX(${clamp(f, 0, 1).toFixed(3)})`;
      if (f <= 0) { clearInterval(r.iv); r.iv = null; resolver('tarde', null); }
    }, 50);
  }
  function resolver(tipo, cam) {
    const r = st.r; if (!r || r.estado !== 'espera') return;
    if (r.iv) { clearInterval(r.iv); r.iv = null; }
    r.estado = 'aviso';
    const m = r.m, id = r.cortes[r.i];
    const restante = clamp(1 - (ahora() - r.t0) / r.ventana, 0, 1);
    const x = puntosCorte(tipo, restante, r.combo);
    const antes = r.score;
    r.score = Math.max(0, r.score + x.pts); r.combo = x.combo;
    if (tipo === 'ok') r.aciertos++;
    r.hist.push(tipo);
    let txt, cls;
    if (tipo === 'ok') { txt = t('f_perfecto') + (r.combo >= 3 ? ' · ' + t('combo', { n: r.combo }) : ''); cls = 'ok'; sonido('good'); }
    else if (tipo === 'alt') { txt = t('f_bueno', { cam: camNombre(m.ok[0]) }); cls = 'alt'; sonido('tap'); }
    else if (tipo === 'tarde') { txt = t('f_tarde', { m: t('m_' + id) }); cls = 'mal'; sonido('bad'); }
    else { txt = t('f_mal', { cam: camNombre(m.ok[0]), uso: t('u_' + m.ok[0]) }); cls = 'mal'; sonido('bad'); }
    if (cam) { r.prog = cam; pintarMonitor(Math.min(m.ms, ahora() - r.t0)); }
    const fb = $('sw-fb'); fb.className = 'sw-fb ' + cls; fb.textContent = txt;
    const pop = $('sw-pop');
    if (pop) { const d = r.score - antes; pop.textContent = (d >= 0 ? '+' : '') + d; pop.className = 'sw-pop up ' + (d >= 0 ? 'ok' : 'mal'); }
    $('sw-pts').textContent = puntos(r.score);
    $('sw-combo').textContent = r.combo >= 2 ? t('combo', { n: r.combo }) : '';
    document.querySelectorAll('#sw-tiles .sw-tile').forEach((b) => {
      b.disabled = true;
      const c = b.dataset.cam;
      if (m.ok.indexOf(c) >= 0) b.classList.add('ok'); else if (m.alt.indexOf(c) >= 0 && c === cam) b.classList.add('alt');
      else if (c === cam) b.classList.add('mal'); else b.classList.add('apaga');
    });
    r.to = setTimeout(() => { r.to = null; if (r.i + 1 >= r.n) terminar(); else { r.i++; mostrarCorte(); } }, AJUSTE.pasoMs);
  }
  function elegir(cam) {
    const r = st.r; if (!r || r.estado !== 'espera') return;
    const m = r.m;
    resolver(m.ok.indexOf(cam) >= 0 ? 'ok' : m.alt.indexOf(cam) >= 0 ? 'alt' : 'mal', cam);
  }
  function terminar() {
    const r = st.r; if (!r) return;
    limpiarRonda();
    const est = estrellas(r.score, r.n);
    const s = S();
    const res = cerrarRonda(s, { score: r.score, estrellas: est });
    try { if (st.ctx && st.ctx.save) st.ctx.save(); if (st.ctx && st.ctx.render && res.premiado) st.ctx.render(); } catch (e) { /* se guarda la próxima vez */ }
    st.fin = { score: r.score, estrellas: est, res, aciertos: r.aciertos, n: r.n, jugada: r.jugada };
    st.r = null; st.vista = 'fin'; pintar();
    sonido('stars', est);
  }

  /* ---------- Abrir y cerrar ---------- */
  function abrir(ctx) {
    if (ctx) st.ctx = ctx;
    const s = S();
    if (!desbloqueado(s)) return false;
    construir();
    const w = estado(s);
    st.abierto = true; st.fin = null; st.vista = w.visto ? 'menu' : 'intro';
    $('sw-panel').hidden = false;
    pintar();
    return true;
  }
  function cerrar() {
    limpiarRonda(); st.r = null; st.abierto = false;
    const p = $('sw-panel'); if (p) { p.hidden = true; p.innerHTML = ''; }
  }
  function alClic(ev) {
    const b = ev.target.closest && ev.target.closest('[data-sw]');
    if (!b || b.disabled || !st.abierto) return;
    ev.preventDefault();
    const k = b.dataset.sw;
    if (k === 'cam') { elegir(b.dataset.cam); return; }
    sonido('tap');
    if (k === 'cerrar') cerrar();
    else if (k === 'entendido') { const w = estado(S()); if (w) { w.visto = 1; try { st.ctx.save(); } catch (e) { /* nada */ } } st.vista = 'menu'; pintar(); }
    else if (k === 'como') { st.vista = 'intro'; pintar(); }
    else if (k === 'menu') { st.vista = 'menu'; pintar(); }
    else if (k === 'jugar') jugar();
  }
  function alTeclado(ev) {
    if (!st.abierto) return;
    if (ev.key === 'Escape') { cerrar(); return; }
    if (st.vista === 'juego' && /^[1-4]$/.test(ev.key) && st.r && st.r.estado === 'espera') elegir(st.r.opc[Number(ev.key) - 1]);
  }
  document.addEventListener('click', alClic);
  document.addEventListener('keydown', alTeclado);

  /* ---------- Tarjeta de Inicio ---------- */
  function tarjeta(ctx) {
    const s = ctx && ctx.S ? ctx.S() : null;
    if (!desbloqueado(s)) return '';
    st.ctx = ctx; css();
    const hoy = Math.min(jugadasHoy(s), AJUSTE.rondasPremio);
    return `<div class="card sw-card" data-switcher="tarjeta"><div class="story-tag">🎬 ${esc(t('titulo'))}</div>
      <p class="small" style="margin:6px 0">${esc(t('tarjeta_desc'))}</p>
      <div class="row between small" style="align-items:center;gap:8px"><span class="muted">${esc(t('hoy_n', { n: hoy, m: AJUSTE.rondasPremio }))}</span></div>
      <button type="button" class="btn main" data-ext="${ID}" data-acc="abrir" style="min-height:48px">▶ ${esc(t('jugar'))}</button></div>`;
  }
  function clic(ctx, acc) { if (acc === 'abrir') abrir(ctx); }

  API.tarjeta = tarjeta; API.clic = clic; API.abrir = abrir; API.cerrar = cerrar;
  API.semilla = (n) => { let a = (n >>> 0) || 1; st.rng = () => { a = (a + 0x6D2B79F5) | 0; let x = Math.imul(a ^ (a >>> 15), a | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; };
  API.actual = () => (st.r && st.r.m ? { id: st.r.cortes[st.r.i], ok: st.r.m.ok.slice(), alt: st.r.m.alt.slice(), opciones: st.r.opc.slice(), estado: st.r.estado, i: st.r.i, n: st.r.n, score: st.r.score } : null);
  root.EnVivoInicio = root.EnVivoInicio || [];
  if (!root.EnVivoInicio.some((m) => m && m.id === ID)) root.EnVivoInicio.push({ id: ID, orden: 6, hub: 'misiones', tarjeta, clic });
})(typeof window !== 'undefined' ? window : globalThis);
