/* =========================================================
   EN VIVO Tycoon — Renta tu estudio (pedido de Dimitry, 24 dic 2026)
   Con tu Estudio propio, clientes del juego te lo rentan CON los equipos que ya tienes para grabar podcasts, comerciales,
   videoclips, entrevistas... Ver docs/RENTA_ESTUDIO.md.
   - Cada pedido dice qué equipos necesita. El juego los elige solo (y se pueden cambiar) o dice qué falta y por qué.
   - Dos paquetes: "básico" (lo más sencillo que cumple; lo mejor queda libre para tus eventos) y "completo" (lo mejor que
     tienes más los extras: paga más y deja mejores estrellas).
   - Los equipos rentados se quedan en el estudio: no van a eventos ni se venden hasta que el cliente termina
     (gancho equipoOcupado de js/logic.js). Si hoy ya hiciste un evento, el cliente graba desde mañana.
   - Todo local, sin servidor. Estado: s.renta (ver estado()). El azar sale de un hash propio: no gasta tiradas de s.seed.
   - Los intentos en línea (s.intento) nunca lo usan ni lo cambian.
   API: window.RentaEstudio = { tarjeta, acceso, clic, tira, abrir, cerrar, estado, desbloqueado, plan, aceptar, rechazar, cancelar,
     ocupado, cupos, TIPOS, AJUSTE, TRAD, t }
   ========================================================= */
(function (root) {
  'use strict';
  const ID = 'renta_estudio', PREF = 'renta.';
  const G = root.Game || (typeof require === 'function' ? require('./logic.js') : null);
  if (!G || typeof G.registrarExtension !== 'function') return;

  /* ---------- Números para ajustar ---------- */
  const AJUSTE = {
    nivelLocal: 2,              // Estudio propio (0 garaje, 1 oficina, 2 estudio, 3 centro de producción)
    pedidosMax: 3, vence: [3, 5],
    probPedido: 0.55, probEstrella: 0.07,   // pedidos nuevos por día: 55 % + 7 % por cada estrella de tu promedio
    pagoFama: [0.7, 100],       // el pago base se multiplica por 0,7 + fama / 100...
    pagoEvento: [550, 5],       // ...o por lo que sueles ganar por evento / 550 (como mucho 5), lo que sea mayor: así la renta sigue valiendo la pena
    porCalidad: 0.05,           // cada punto de calidad por encima de lo pedido (máximo 2 por equipo)
    porExtra: 0.1,              // cada extra del paquete completo
    propina: 0.1,               // con 5 estrellas
    estadoMin: 40,              // un equipo más gastado no se renta
    desgaste: [1, 3],           // por día de grabación
    probDano: 0.08, dano: [12, 22],   // a veces el cliente golpea un equipo: paga la garantía (lo que cuesta repararlo)
    famaCada: 5,                // con 5 estrellas +1 de fama, como mucho una vez cada 5 días
  };
  // Qué sirve para cada lugar del pedido
  const SIRVE = {
    cam: (it) => it.cat === 'cam' && it.subtipo !== 'dron',
    lens: (it) => it.cat === 'lens' && it.subtipo !== 'adaptador_lente_box',
  };
  const sirve = (c, it) => (SIRVE[c] ? SIRVE[c](it) : it.cat === c);
  /* req: [categoría, calidad mínima, cuántos]; ext: extras (cualquier calidad). pago = base por día */
  const TIPOS = {
    podcast: { ic: '🎙️', fama: 0, pago: 55, dias: [1, 1], req: [['cam', 1, 1], ['mics', 1, 1], ['audio', 1, 1]], ext: ['cam', 'switcher'], cli: ['Sin Filtro', 'La Sobremesa', 'Mentes en Vivo', 'Café y Fútbol'] },
    fotos: { ic: '📸', fama: 0, pago: 45, dias: [1, 1], req: [['cam', 1, 1], ['support', 1, 1]], ext: ['lens', 'monitor'], cli: ['Zapatería Don Lucho', 'Joyas Amaranta', 'Dulces Mamá Rosa', 'Moda Quilla'] },
    casting: { ic: '🎭', fama: 0, pago: 50, dias: [1, 1], req: [['cam', 1, 1], ['mics', 1, 1]], ext: ['cam', 'monitor'], cli: ['Agencia Telón', 'Teatro La Ronda', 'Rostros Casting'] },
    curso: { ic: '🎓', fama: 8, pago: 60, dias: [2, 3], req: [['cam', 1, 1], ['mics', 1, 1], ['audio', 1, 1]], ext: ['switcher', 'graphics'], cli: ['Academia Punto Alto', 'Chef Marcela', 'Yoga Raíces', 'Profe Andrade'] },
    entrevista: { ic: '💬', fama: 14, pago: 72, dias: [1, 2], req: [['cam', 2, 2], ['mics', 1, 1]], ext: ['audio', 'support', 'switcher'], cli: ['Revista Mirador', 'Radio Colibrí', 'Canal Barrio'] },
    stream: { ic: '🎮', fama: 18, pago: 70, dias: [1, 2], req: [['cam', 1, 1], ['switcher', 1, 1], ['encoder', 1, 1], ['mics', 1, 1]], ext: ['graphics', 'internet'], cli: ['Clan Los Pumas', 'NinaGG', 'Torneo Pixel'] },
    videoclip: { ic: '🎸', fama: 28, pago: 95, dias: [1, 2], req: [['cam', 3, 2], ['support', 1, 1]], ext: ['lens', 'support', 'wireless'], cli: ['Banda Los Faroles', 'DJ Marea', 'Lucía Vera', 'Grupo Chagra'] },
    comercial: { ic: '🛍️', fama: 32, pago: 110, dias: [1, 2], req: [['cam', 3, 1], ['support', 1, 1], ['mics', 1, 1]], ext: ['lens', 'monitor', 'cam'], cli: ['Café Andino', 'Helados Nevado', 'Autos Sierra', 'Banco Horizonte'] },
    programa: { ic: '📺', fama: 45, pago: 120, dias: [2, 3], req: [['cam', 2, 3], ['switcher', 2, 1], ['audio', 2, 1], ['mics', 1, 1]], ext: ['graphics', 'intercom', 'monitor'], cli: ['Mañanas Contigo', 'La Cancha Grande', 'Noche de Talentos'] },
  };
  const CATS = ['cam', 'mics', 'audio', 'support', 'lens', 'switcher', 'graphics', 'encoder', 'monitor', 'wireless', 'intercom', 'internet'];

  /* ---------- Textos (español primero; 9 idiomas más) ---------- */
  const TRAD = {};
  TRAD.es = {
    titulo: 'Renta tu estudio', cerrar: 'Cerrar', volver: 'Volver',
    intro: 'Clientes graban en tu estudio con los equipos que ya tienes. Tú cobras y ellos hacen el trabajo.',
    regla: 'Los equipos rentados se quedan en el estudio: no los puedes llevar a eventos hasta que el cliente termine.',
    acc_pedidos: 'Clientes que quieren grabar: {n}', acc_grabando: 'Grabando ahora: {n}', acc_nada: 'Hoy no hay pedidos. Pasa el día y llegarán más.',
    acc_cerrado: 'Se abre con tu Estudio propio: personas y equipos {n} de {m}',
    ganado: 'Ganado con rentas', hechas: 'Rentas hechas', promedio: 'Opinión de los clientes', sin_opinion: 'Sin opiniones',
    en_estudio: 'En tu estudio', pedidos: 'Quieren rentar', sets: 'Sets libres: {n} de {m}', sin_pedidos: 'Todavía no hay pedidos. Mañana puede llegar un cliente nuevo.',
    dias: 'Días: {n}', vence: 'Vence en (días): {n}', vence_hoy: 'Último día para aceptar',
    listo: 'Tienes todo lo que pide', falta_n: 'Te falta: {lista}', ver: 'Ver y rentar', ver_falta: 'Ver qué falta', no_gracias: 'No, gracias',
    graba_manana: 'Empieza a grabar mañana', graba_queda: 'Días que faltan: {n}', cancelar: 'Cancelar', cancelar_q: '¿Cancelar esta renta? No cobras y el cliente te deja 1 estrella.', cancelar_si: 'Sí, cancelar',
    lleno: 'Tu estudio está ocupado. Espera a que termine la renta actual.', en_evento: 'Termina primero el evento que tienes en vivo.',
    paquete: 'Elige el paquete', p_basico: 'Básico', p_completo: 'Completo', p_basico_d: 'Usa lo más sencillo que cumple. Lo mejor queda libre para tus eventos.', p_completo_d: 'Usa lo mejor que tienes y suma extras. Paga más.',
    necesita: 'Lo que necesita el cliente', extras: 'Extras que suman al pago', elegido: 'Elegido para ti', cambiar: 'Cambiar', extra_no: 'No tienes uno libre (no es obligatorio)',
    consejo: 'Consejo: compra una cámara, un micrófono y una consola sencillos solo para el estudio. Así rentas y sales a eventos el mismo día.',
    en_uso: 'Lo pide una de tus ofertas de Clientes',
    f_no: 'Te falta comprarlo', f_calidad: 'El tuyo tiene poca calidad: pide {n} o más', f_gastado: 'El tuyo está muy gastado: repáralo', f_ocupado: 'El tuyo ya está en otra renta', f_mas: 'Necesita uno más',
    tienda: 'Ver en la tienda', bodega: 'Ir a la bodega', calidad: 'Calidad {n}', te_paga: 'Te paga', esperas: 'Opinión esperada:', rentar: 'Rentar por {m}', aviso_manana: 'Hoy ya hiciste un evento: el cliente graba desde mañana.',
    aceptada: 'Listo: {cliente} graba en tu estudio.', rechazada: 'Pedido rechazado.', cancelada: 'Renta cancelada.', falta_msg: 'Te faltan equipos para este pedido.', no_existe: 'Ese pedido ya no está.',
    chip: 'En tu estudio', ocupado_msg: '{item} está rentado en tu estudio. Vuelve cuando el cliente termine.',
    tira: 'También quieren rentar tu estudio: {n}',
    log_abre: '¡Ya tienes estudio propio! Ahora los clientes pueden rentarlo con tus equipos: míralo en Inicio.',
    log_acepta: 'Rentaste tu estudio a {cliente} ({tipo}): cobrarás {monto}.',
    log_fin: '{cliente} terminó de grabar en tu estudio ({tipo}): te pagó {monto}. Estrellas: {n} de 5.',
    log_dano: '{cliente} golpeó {item} mientras grababa. Pagó {monto} de garantía: repáralo en la bodega.',
    'tp.podcast': 'Podcast', 'tp.fotos': 'Fotos de producto', 'tp.casting': 'Casting', 'tp.curso': 'Curso en línea', 'tp.entrevista': 'Entrevista', 'tp.stream': 'Stream de videojuegos',
    'tp.videoclip': 'Videoclip', 'tp.comercial': 'Comercial', 'tp.programa': 'Programa web',
    'c.cam': 'Cámara', 'c.mics': 'Micrófono', 'c.audio': 'Consola de audio', 'c.support': 'Trípode o soporte', 'c.lens': 'Lente', 'c.switcher': 'Switcher', 'c.graphics': 'Gráficos',
    'c.encoder': 'Encoder', 'c.monitor': 'Monitor', 'c.wireless': 'Video inalámbrico', 'c.intercom': 'Intercom', 'c.internet': 'Internet',
  };
  TRAD.en = {
    consejo: 'Tip: buy a simple camera, microphone and audio mixer just for the studio. That way you can rent it out and cover events on the same day.',
    en_uso: 'One of your client offers needs it',
    titulo: 'Rent your studio',
    cerrar: 'Close',
    volver: 'Back',
    intro: 'Clients record in your studio with the gear you already have. You get paid and they do the work.',
    regla: 'Rented gear stays in the studio: you can’t take it to events until the client is done.',
    acc_pedidos: 'Clients who want to record: {n}',
    acc_grabando: 'Recording now: {n}',
    acc_nada: 'No requests today. Pass the day and more will come.',
    acc_cerrado: 'Unlocks with your own Studio: people and gear {n} of {m}',
    ganado: 'Earned from rentals',
    hechas: 'Rentals done',
    promedio: 'Client reviews',
    sin_opinion: 'No reviews',
    en_estudio: 'In your studio',
    pedidos: 'Want to rent',
    sets: 'Free sets: {n} of {m}',
    sin_pedidos: 'No requests yet. A new client may show up tomorrow.',
    dias: 'Days: {n}',
    vence: 'Expires in (days): {n}',
    vence_hoy: 'Last day to accept',
    listo: 'You have everything they need',
    falta_n: 'You’re missing: {lista}',
    ver: 'View and rent',
    ver_falta: 'See what’s missing',
    no_gracias: 'No, thanks',
    graba_manana: 'Starts recording tomorrow',
    graba_queda: 'Days left: {n}',
    cancelar: 'Cancel',
    cancelar_q: 'Cancel this rental? You won’t get paid and the client leaves you 1 star.',
    cancelar_si: 'Yes, cancel',
    lleno: 'Your studio is busy. Wait for the current rental to end.',
    en_evento: 'Finish your live event first.',
    paquete: 'Choose a package',
    p_basico: 'Basic',
    p_completo: 'Full',
    p_basico_d: 'Uses the simplest gear that works. Your best stays free for your events.',
    p_completo_d: 'Uses your best gear and adds extras. Pays more.',
    necesita: 'What the client needs',
    extras: 'Extras that add to the pay',
    elegido: 'Picked for you',
    cambiar: 'Change',
    extra_no: 'You have none free (not required)',
    f_no: 'You need to buy it',
    f_calidad: 'Yours is low quality: needs {n} or more',
    f_gastado: 'Yours is badly worn: repair it',
    f_ocupado: 'Yours is already in another rental',
    f_mas: 'Needs one more',
    tienda: 'See in shop',
    bodega: 'Go to gear',
    calidad: 'Quality {n}',
    te_paga: 'Pays you',
    esperas: 'Expected rating:',
    rentar: 'Rent for {m}',
    aviso_manana: 'You already did an event today: the client records from tomorrow.',
    aceptada: 'Done: {cliente} is recording in your studio.',
    rechazada: 'Request declined.',
    cancelada: 'Rental canceled.',
    falta_msg: 'You’re missing gear for this request.',
    no_existe: 'That request is gone.',
    chip: 'In your studio',
    ocupado_msg: '{item} is rented in your studio. Come back when the client is done.',
    tira: 'Others also want to rent your studio: {n}',
    log_abre: 'You have your own studio now! Clients can rent it with your gear: check it on Home.',
    log_acepta: 'You rented your studio to {cliente} ({tipo}): you’ll get {monto}.',
    log_fin: '{cliente} finished recording in your studio ({tipo}): paid you {monto}. Stars: {n} of 5.',
    log_dano: '{cliente} bumped {item} while recording. Paid a {monto} deposit: repair it in your gear.',
    'tp.podcast': 'Podcast',
    'tp.fotos': 'Product photos',
    'tp.casting': 'Casting',
    'tp.curso': 'Online course',
    'tp.entrevista': 'Interview',
    'tp.stream': 'Game stream',
    'tp.videoclip': 'Music video',
    'tp.comercial': 'Commercial',
    'tp.programa': 'Web show',
    'c.cam': 'Camera',
    'c.mics': 'Microphone',
    'c.audio': 'Audio console',
    'c.support': 'Tripod or support',
    'c.lens': 'Lens',
    'c.switcher': 'Switcher',
    'c.graphics': 'Graphics',
    'c.encoder': 'Encoder',
    'c.monitor': 'Monitor',
    'c.wireless': 'Wireless video',
    'c.intercom': 'Intercom',
    'c.internet': 'Internet',
  };
  TRAD['pt-BR'] = {
    consejo: 'Dica: compre uma câmera, um microfone e uma mesa de áudio simples só para o estúdio. Assim você aluga e faz eventos no mesmo dia.',
    en_uso: 'Uma das suas ofertas de Clientes precisa dele',
    titulo: 'Alugue seu estúdio',
    cerrar: 'Fechar',
    volver: 'Voltar',
    intro: 'Clientes gravam no seu estúdio com os equipamentos que você já tem. Você recebe e eles fazem o trabalho.',
    regla: 'Os equipamentos alugados ficam no estúdio: você não pode levá-los a eventos até o cliente terminar.',
    acc_pedidos: 'Clientes querendo gravar: {n}',
    acc_grabando: 'Gravando agora: {n}',
    acc_nada: 'Sem pedidos hoje. Passe o dia e chegarão mais.',
    acc_cerrado: 'Abre com seu Estúdio próprio: pessoas e equipamentos {n} de {m}',
    ganado: 'Ganho com aluguéis',
    hechas: 'Aluguéis feitos',
    promedio: 'Opinião dos clientes',
    sin_opinion: 'Sem opiniões',
    en_estudio: 'No seu estúdio',
    pedidos: 'Querem alugar',
    sets: 'Sets livres: {n} de {m}',
    sin_pedidos: 'Ainda não há pedidos. Amanhã pode chegar um cliente novo.',
    dias: 'Dias: {n}',
    vence: 'Vence em (dias): {n}',
    vence_hoy: 'Último dia para aceitar',
    listo: 'Você tem tudo o que ele pede',
    falta_n: 'Falta: {lista}',
    ver: 'Ver e alugar',
    ver_falta: 'Ver o que falta',
    no_gracias: 'Não, obrigado',
    graba_manana: 'Começa a gravar amanhã',
    graba_queda: 'Dias restantes: {n}',
    cancelar: 'Cancelar',
    cancelar_q: 'Cancelar este aluguel? Você não recebe e o cliente te dá 1 estrela.',
    cancelar_si: 'Sim, cancelar',
    lleno: 'Seu estúdio está ocupado. Espere o aluguel atual terminar.',
    en_evento: 'Termine primeiro o evento ao vivo.',
    paquete: 'Escolha o pacote',
    p_basico: 'Básico',
    p_completo: 'Completo',
    p_basico_d: 'Usa o mais simples que atende. O melhor fica livre para seus eventos.',
    p_completo_d: 'Usa o melhor que você tem e soma extras. Paga mais.',
    necesita: 'O que o cliente precisa',
    extras: 'Extras que aumentam o pagamento',
    elegido: 'Escolhido para você',
    cambiar: 'Trocar',
    extra_no: 'Você não tem um livre (não é obrigatório)',
    f_no: 'Falta comprar',
    f_calidad: 'O seu tem pouca qualidade: pede {n} ou mais',
    f_gastado: 'O seu está muito gasto: conserte',
    f_ocupado: 'O seu já está em outro aluguel',
    f_mas: 'Precisa de mais um',
    tienda: 'Ver na loja',
    bodega: 'Ir ao depósito',
    calidad: 'Qualidade {n}',
    te_paga: 'Te paga',
    esperas: 'Avaliação esperada:',
    rentar: 'Alugar por {m}',
    aviso_manana: 'Você já fez um evento hoje: o cliente grava a partir de amanhã.',
    aceptada: 'Pronto: {cliente} está gravando no seu estúdio.',
    rechazada: 'Pedido recusado.',
    cancelada: 'Aluguel cancelado.',
    falta_msg: 'Faltam equipamentos para este pedido.',
    no_existe: 'Esse pedido não existe mais.',
    chip: 'No seu estúdio',
    ocupado_msg: '{item} está alugado no seu estúdio. Volte quando o cliente terminar.',
    tira: 'Também querem alugar seu estúdio: {n}',
    log_abre: 'Agora você tem estúdio próprio! Os clientes podem alugá-lo com seus equipamentos: veja no Início.',
    log_acepta: 'Você alugou seu estúdio para {cliente} ({tipo}): vai receber {monto}.',
    log_fin: '{cliente} terminou de gravar no seu estúdio ({tipo}): pagou {monto}. Estrelas: {n} de 5.',
    log_dano: '{cliente} bateu em {item} gravando. Pagou {monto} de garantia: conserte no depósito.',
    'tp.podcast': 'Podcast',
    'tp.fotos': 'Fotos de produto',
    'tp.casting': 'Casting',
    'tp.curso': 'Curso online',
    'tp.entrevista': 'Entrevista',
    'tp.stream': 'Stream de games',
    'tp.videoclip': 'Videoclipe',
    'tp.comercial': 'Comercial',
    'tp.programa': 'Programa web',
    'c.cam': 'Câmera',
    'c.mics': 'Microfone',
    'c.audio': 'Mesa de som',
    'c.support': 'Tripé ou suporte',
    'c.lens': 'Lente',
    'c.switcher': 'Mesa de corte',
    'c.graphics': 'Grafismo',
    'c.encoder': 'Encoder',
    'c.monitor': 'Monitor',
    'c.wireless': 'Vídeo sem fio',
    'c.intercom': 'Intercomunicação',
    'c.internet': 'Internet',
  };
  TRAD.fr = {
    consejo: 'Astuce : achète une caméra, un micro et une console audio simples juste pour le studio. Tu pourras louer et couvrir des événements le même jour.',
    en_uso: 'Une de vos offres clients en a besoin',
    titulo: 'Loue ton studio',
    cerrar: 'Fermer',
    volver: 'Retour',
    intro: 'Des clients tournent dans ton studio avec ton matériel. Tu encaisses et ils font le travail.',
    regla: 'Le matériel loué reste au studio : impossible de l’emmener à un événement avant la fin du client.',
    acc_pedidos: 'Clients qui veulent tourner : {n}',
    acc_grabando: 'Tournages en cours : {n}',
    acc_nada: 'Pas de demande aujourd’hui. Passe la journée, il en viendra.',
    acc_cerrado: 'S’ouvre avec ton propre Studio : personnes et matériel {n} sur {m}',
    ganado: 'Gagné en locations',
    hechas: 'Locations faites',
    promedio: 'Avis des clients',
    sin_opinion: 'Aucun avis',
    en_estudio: 'Dans ton studio',
    pedidos: 'Veulent louer',
    sets: 'Plateaux libres : {n} sur {m}',
    sin_pedidos: 'Pas encore de demandes. Un nouveau client peut venir demain.',
    dias: 'Jours : {n}',
    vence: 'Expire dans (jours) : {n}',
    vence_hoy: 'Dernier jour pour accepter',
    listo: 'Tu as tout ce qu’il demande',
    falta_n: 'Il te manque : {lista}',
    ver: 'Voir et louer',
    ver_falta: 'Voir ce qui manque',
    no_gracias: 'Non, merci',
    graba_manana: 'Le tournage commence demain',
    graba_queda: 'Jours restants : {n}',
    cancelar: 'Annuler',
    cancelar_q: 'Annuler cette location ? Tu n’es pas payé et le client te laisse 1 étoile.',
    cancelar_si: 'Oui, annuler',
    lleno: 'Ton studio est occupé. Attends la fin de la location en cours.',
    en_evento: 'Termine d’abord ton événement en direct.',
    paquete: 'Choisis la formule',
    p_basico: 'Basique',
    p_completo: 'Complète',
    p_basico_d: 'Utilise le plus simple qui convient. Le meilleur reste libre pour tes événements.',
    p_completo_d: 'Utilise ton meilleur matériel avec des extras. Paie plus.',
    necesita: 'Ce qu’il faut au client',
    extras: 'Extras qui augmentent le paiement',
    elegido: 'Choisi pour toi',
    cambiar: 'Changer',
    extra_no: 'Aucun de libre (pas obligatoire)',
    f_no: 'Il faut l’acheter',
    f_calidad: 'Qualité du tien trop basse : il faut {n} ou plus',
    f_gastado: 'Le tien est très usé : répare-le',
    f_ocupado: 'Le tien est déjà dans une autre location',
    f_mas: 'Il en faut un de plus',
    tienda: 'Voir en boutique',
    bodega: 'Voir le matériel',
    calidad: 'Qualité {n}',
    te_paga: 'Te paie',
    esperas: 'Avis attendu :',
    rentar: 'Louer pour {m}',
    aviso_manana: 'Tu as déjà fait un événement aujourd’hui : le client tourne dès demain.',
    aceptada: 'C’est fait : {cliente} tourne dans ton studio.',
    rechazada: 'Demande refusée.',
    cancelada: 'Location annulée.',
    falta_msg: 'Il te manque du matériel pour cette demande.',
    no_existe: 'Cette demande n’existe plus.',
    chip: 'Dans ton studio',
    ocupado_msg: '{item} est loué dans ton studio. Reviens quand le client aura fini.',
    tira: 'D’autres veulent aussi louer ton studio : {n}',
    log_abre: 'Tu as ton propre studio ! Les clients peuvent le louer avec ton matériel : va voir dans Accueil.',
    log_acepta: 'Tu as loué ton studio à {cliente} ({tipo}) : tu toucheras {monto}.',
    log_fin: '{cliente} a fini de tourner dans ton studio ({tipo}) et t’a payé {monto}. Étoiles : {n} sur 5.',
    log_dano: '{cliente} a cogné {item} en tournant. Garantie payée : {monto}. Répare-le dans Matériel.',
    'tp.podcast': 'Podcast',
    'tp.fotos': 'Photos de produit',
    'tp.casting': 'Casting',
    'tp.curso': 'Cours en ligne',
    'tp.entrevista': 'Interview',
    'tp.stream': 'Stream de jeux vidéo',
    'tp.videoclip': 'Clip musical',
    'tp.comercial': 'Publicité',
    'tp.programa': 'Émission web',
    'c.cam': 'Caméra',
    'c.mics': 'Micro',
    'c.audio': 'Console audio',
    'c.support': 'Trépied ou support',
    'c.lens': 'Objectif',
    'c.switcher': 'Mélangeur',
    'c.graphics': 'Habillage',
    'c.encoder': 'Encodeur',
    'c.monitor': 'Moniteur',
    'c.wireless': 'Vidéo sans fil',
    'c.intercom': 'Intercom',
    'c.internet': 'Internet',
  };
  TRAD.de = {
    consejo: 'Tipp: Kauf eine einfache Kamera, ein Mikrofon und ein Mischpult nur fürs Studio. So kannst du am selben Tag vermieten und Events machen.',
    en_uso: 'Eines deiner Kundenangebote braucht das',
    titulo: 'Vermiete dein Studio',
    cerrar: 'Schließen',
    volver: 'Zurück',
    intro: 'Kunden drehen in deinem Studio mit deiner Technik. Du kassierst und sie machen die Arbeit.',
    regla: 'Vermietete Technik bleibt im Studio: Du kannst sie erst wieder zu Events mitnehmen, wenn der Kunde fertig ist.',
    acc_pedidos: 'Kunden, die drehen wollen: {n}',
    acc_grabando: 'Aktuelle Drehs: {n}',
    acc_nada: 'Heute keine Anfragen. Beende den Tag, dann kommen neue.',
    acc_cerrado: 'Öffnet mit eigenem Studio: Personen und Technik {n} von {m}',
    ganado: 'Mit Miete verdient',
    hechas: 'Vermietungen',
    promedio: 'Kundenmeinung',
    sin_opinion: 'Keine Bewertungen',
    en_estudio: 'In deinem Studio',
    pedidos: 'Wollen mieten',
    sets: 'Freie Sets: {n} von {m}',
    sin_pedidos: 'Noch keine Anfragen. Morgen kann ein neuer Kunde kommen.',
    dias: 'Tage: {n}',
    vence: 'Läuft ab in (Tagen): {n}',
    vence_hoy: 'Letzter Tag zum Annehmen',
    listo: 'Du hast alles, was er braucht',
    falta_n: 'Dir fehlt: {lista}',
    ver: 'Ansehen und vermieten',
    ver_falta: 'Sehen, was fehlt',
    no_gracias: 'Nein, danke',
    graba_manana: 'Dreh beginnt morgen',
    graba_queda: 'Verbleibende Tage: {n}',
    cancelar: 'Stornieren',
    cancelar_q: 'Vermietung stornieren? Kein Geld, und der Kunde gibt dir 1 Stern.',
    cancelar_si: 'Ja, stornieren',
    lleno: 'Dein Studio ist belegt. Warte, bis die aktuelle Miete endet.',
    en_evento: 'Beende zuerst dein Live-Event.',
    paquete: 'Wähle das Paket',
    p_basico: 'Basis',
    p_completo: 'Komplett',
    p_basico_d: 'Nutzt die einfachste passende Technik. Die beste bleibt für deine Events frei.',
    p_completo_d: 'Nutzt deine beste Technik plus Extras. Zahlt mehr.',
    necesita: 'Das braucht der Kunde',
    extras: 'Extras mit mehr Bezahlung',
    elegido: 'Für dich gewählt',
    cambiar: 'Ändern',
    extra_no: 'Keins frei (nicht nötig)',
    f_no: 'Du musst es kaufen',
    f_calidad: 'Deins hat zu wenig Qualität: mindestens {n}',
    f_gastado: 'Deins ist stark abgenutzt: reparier es',
    f_ocupado: 'Deins ist schon vermietet',
    f_mas: 'Es braucht noch eins',
    tienda: 'Im Shop ansehen',
    bodega: 'Zum Lager',
    calidad: 'Qualität {n}',
    te_paga: 'Zahlt dir',
    esperas: 'Erwartet:',
    rentar: 'Für {m} vermieten',
    aviso_manana: 'Du hattest heute schon ein Event: Der Kunde dreht ab morgen.',
    aceptada: 'Fertig: {cliente} dreht in deinem Studio.',
    rechazada: 'Anfrage abgelehnt.',
    cancelada: 'Vermietung storniert.',
    falta_msg: 'Dir fehlt Technik für diese Anfrage.',
    no_existe: 'Diese Anfrage gibt es nicht mehr.',
    chip: 'In deinem Studio',
    ocupado_msg: '{item} ist in deinem Studio vermietet. Komm wieder, wenn der Kunde fertig ist.',
    tira: 'Auch andere wollen dein Studio mieten: {n}',
    log_abre: 'Du hast jetzt ein eigenes Studio! Kunden können es mit deiner Technik mieten: Schau auf Start.',
    log_acepta: 'Studio an {cliente} vermietet ({tipo}): Du bekommst {monto}.',
    log_fin: '{cliente} ist mit dem Dreh in deinem Studio fertig ({tipo}) und hat {monto} gezahlt. Sterne: {n} von 5.',
    log_dano: '{cliente} hat beim Dreh {item} angestoßen. Kaution bezahlt: {monto}. Reparier es im Lager.',
    'tp.podcast': 'Podcast',
    'tp.fotos': 'Produktfotos',
    'tp.casting': 'Casting',
    'tp.curso': 'Onlinekurs',
    'tp.entrevista': 'Interview',
    'tp.stream': 'Gaming-Stream',
    'tp.videoclip': 'Musikvideo',
    'tp.comercial': 'Werbespot',
    'tp.programa': 'Webshow',
    'c.cam': 'Kamera',
    'c.mics': 'Mikrofon',
    'c.audio': 'Mischpult',
    'c.support': 'Stativ oder Halterung',
    'c.lens': 'Objektiv',
    'c.switcher': 'Bildmischer',
    'c.graphics': 'Grafik',
    'c.encoder': 'Encoder',
    'c.monitor': 'Monitor',
    'c.wireless': 'Funkvideo',
    'c.intercom': 'Intercom',
    'c.internet': 'Internet',
  };
  TRAD.it = {
    consejo: 'Consiglio: compra una telecamera, un microfono e un mixer semplici solo per lo studio. Così affitti e fai eventi nello stesso giorno.',
    en_uso: 'Serve per una delle tue offerte dei clienti',
    titulo: 'Affitta il tuo studio',
    cerrar: 'Chiudi',
    volver: 'Indietro',
    intro: 'I clienti registrano nel tuo studio con l’attrezzatura che hai già. Tu incassi e loro fanno il lavoro.',
    regla: 'L’attrezzatura affittata resta in studio: non puoi portarla agli eventi finché il cliente non finisce.',
    acc_pedidos: 'Clienti che vogliono registrare: {n}',
    acc_grabando: 'Registrazioni in corso: {n}',
    acc_nada: 'Oggi nessuna richiesta. Passa il giorno e ne arriveranno altre.',
    acc_cerrado: 'Si apre con il tuo Studio: persone e attrezzature {n} di {m}',
    ganado: 'Guadagnato con gli affitti',
    hechas: 'Affitti fatti',
    promedio: 'Opinione dei clienti',
    sin_opinion: 'Nessuna opinione',
    en_estudio: 'Nel tuo studio',
    pedidos: 'Vogliono affittare',
    sets: 'Set liberi: {n} di {m}',
    sin_pedidos: 'Ancora nessuna richiesta. Domani può arrivare un nuovo cliente.',
    dias: 'Giorni: {n}',
    vence: 'Scade tra (giorni): {n}',
    vence_hoy: 'Ultimo giorno per accettare',
    listo: 'Hai tutto quello che chiede',
    falta_n: 'Ti manca: {lista}',
    ver: 'Vedi e affitta',
    ver_falta: 'Vedi cosa manca',
    no_gracias: 'No, grazie',
    graba_manana: 'Inizia a registrare domani',
    graba_queda: 'Giorni rimasti: {n}',
    cancelar: 'Annulla',
    cancelar_q: 'Annullare questo affitto? Non incassi e il cliente ti lascia 1 stella.',
    cancelar_si: 'Sì, annulla',
    lleno: 'Il tuo studio è occupato. Aspetta che finisca l’affitto in corso.',
    en_evento: 'Finisci prima l’evento in diretta.',
    paquete: 'Scegli il pacchetto',
    p_basico: 'Base',
    p_completo: 'Completo',
    p_basico_d: 'Usa il più semplice che basta. Il meglio resta libero per i tuoi eventi.',
    p_completo_d: 'Usa il meglio che hai e aggiunge extra. Paga di più.',
    necesita: 'Cosa serve al cliente',
    extras: 'Extra che aumentano la paga',
    elegido: 'Scelto per te',
    cambiar: 'Cambia',
    extra_no: 'Non ne hai uno libero (non è obbligatorio)',
    f_no: 'Devi comprarlo',
    f_calidad: 'Il tuo ha poca qualità: serve {n} o più',
    f_gastado: 'Il tuo è molto usurato: riparalo',
    f_ocupado: 'Il tuo è già in un altro affitto',
    f_mas: 'Ne serve un altro',
    tienda: 'Vedi nel negozio',
    bodega: 'Vai al magazzino',
    calidad: 'Qualità {n}',
    te_paga: 'Ti paga',
    esperas: 'Voto previsto:',
    rentar: 'Affitta per {m}',
    aviso_manana: 'Oggi hai già fatto un evento: il cliente registra da domani.',
    aceptada: 'Fatto: {cliente} registra nel tuo studio.',
    rechazada: 'Richiesta rifiutata.',
    cancelada: 'Affitto annullato.',
    falta_msg: 'Ti manca attrezzatura per questa richiesta.',
    no_existe: 'Quella richiesta non c’è più.',
    chip: 'Nel tuo studio',
    ocupado_msg: '{item} è affittato nel tuo studio. Torna quando il cliente finisce.',
    tira: 'Anche altri vogliono affittare il tuo studio: {n}',
    log_abre: 'Ora hai uno studio tuo! I clienti possono affittarlo con la tua attrezzatura: guarda in Home.',
    log_acepta: 'Hai affittato lo studio a {cliente} ({tipo}): incasserai {monto}.',
    log_fin: '{cliente} ha finito di registrare nel tuo studio ({tipo}): ti ha pagato {monto}. Stelle: {n} di 5.',
    log_dano: '{cliente} ha urtato {item} registrando. Ha pagato {monto} di garanzia: ripara in magazzino.',
    'tp.podcast': 'Podcast',
    'tp.fotos': 'Foto di prodotto',
    'tp.casting': 'Casting',
    'tp.curso': 'Corso online',
    'tp.entrevista': 'Intervista',
    'tp.stream': 'Stream di videogiochi',
    'tp.videoclip': 'Videoclip',
    'tp.comercial': 'Spot pubblicitario',
    'tp.programa': 'Programma web',
    'c.cam': 'Telecamera',
    'c.mics': 'Microfono',
    'c.audio': 'Mixer audio',
    'c.support': 'Treppiede o supporto',
    'c.lens': 'Obiettivo',
    'c.switcher': 'Mixer video',
    'c.graphics': 'Grafica',
    'c.encoder': 'Encoder',
    'c.monitor': 'Monitor',
    'c.wireless': 'Video wireless',
    'c.intercom': 'Interfonia',
    'c.internet': 'Internet',
  };
  TRAD.ru = {
    consejo: 'Совет: купи простую камеру, микрофон и микшер только для студии. Так можно сдавать её и работать на событиях в один день.',
    en_uso: 'Нужно для одного из ваших предложений',
    titulo: 'Сдай свою студию',
    cerrar: 'Закрыть',
    volver: 'Назад',
    intro: 'Клиенты снимают в твоей студии на твоей технике. Ты получаешь деньги, а работают они.',
    regla: 'Арендованная техника остаётся в студии: брать её на мероприятия нельзя, пока клиент не закончит.',
    acc_pedidos: 'Клиентов хотят снимать: {n}',
    acc_grabando: 'Сейчас снимают: {n}',
    acc_nada: 'Сегодня заявок нет. Заверши день, и появятся новые.',
    acc_cerrado: 'Откроется со своей Студией: люди и техника {n} из {m}',
    ganado: 'Заработано на аренде',
    hechas: 'Сдач в аренду',
    promedio: 'Отзывы клиентов',
    sin_opinion: 'Нет отзывов',
    en_estudio: 'В твоей студии',
    pedidos: 'Хотят арендовать',
    sets: 'Свободные площадки: {n} из {m}',
    sin_pedidos: 'Заявок пока нет. Завтра может прийти новый клиент.',
    dias: 'Дней: {n}',
    vence: 'Истекает через (дней): {n}',
    vence_hoy: 'Последний день, чтобы принять',
    listo: 'У тебя есть всё нужное',
    falta_n: 'Не хватает: {lista}',
    ver: 'Открыть и сдать',
    ver_falta: 'Чего не хватает',
    no_gracias: 'Нет, спасибо',
    graba_manana: 'Съёмка начнётся завтра',
    graba_queda: 'Осталось дней: {n}',
    cancelar: 'Отменить',
    cancelar_q: 'Отменить аренду? Оплаты не будет, а клиент поставит 1 звезду.',
    cancelar_si: 'Да, отменить',
    lleno: 'Студия занята. Дождись конца текущей аренды.',
    en_evento: 'Сначала закончи мероприятие в эфире.',
    paquete: 'Выбери пакет',
    p_basico: 'Базовый',
    p_completo: 'Полный',
    p_basico_d: 'Берёт самое простое из подходящего. Лучшее свободно для твоих мероприятий.',
    p_completo_d: 'Берёт лучшее и добавляет допы. Платят больше.',
    necesita: 'Что нужно клиенту',
    extras: 'Допы, повышающие оплату',
    elegido: 'Выбрано для тебя',
    cambiar: 'Сменить',
    extra_no: 'Свободного нет (не обязательно)',
    f_no: 'Нужно купить',
    f_calidad: 'Качество твоего низкое: нужно {n} или выше',
    f_gastado: 'Твоё сильно изношено: почини',
    f_ocupado: 'Твоё уже в другой аренде',
    f_mas: 'Нужно ещё одно',
    tienda: 'В магазин',
    bodega: 'На склад',
    calidad: 'Качество {n}',
    te_paga: 'Заплатит',
    esperas: 'Ожидаемая оценка:',
    rentar: 'Сдать за {m}',
    aviso_manana: 'Сегодня уже было мероприятие: клиент начнёт снимать завтра.',
    aceptada: 'Готово: {cliente} снимает в твоей студии.',
    rechazada: 'Заявка отклонена.',
    cancelada: 'Аренда отменена.',
    falta_msg: 'Для этой заявки не хватает техники.',
    no_existe: 'Этой заявки уже нет.',
    chip: 'В твоей студии',
    ocupado_msg: '{item}: сейчас в аренде в твоей студии. Вернись, когда клиент закончит.',
    tira: 'Ещё хотят арендовать твою студию: {n}',
    log_abre: 'У тебя своя студия! Клиенты могут арендовать её с твоей техникой: загляни на Главную.',
    log_acepta: 'Аренда студии: {cliente} ({tipo}). Ты получишь {monto}.',
    log_fin: '{cliente}: съёмка в твоей студии окончена ({tipo}), оплата {monto}. Звёзды: {n} из 5.',
    log_dano: '{cliente}: во время съёмки задет предмет {item}. Залог: {monto}. Почини на складе.',
    'tp.podcast': 'Подкаст',
    'tp.fotos': 'Предметная съёмка',
    'tp.casting': 'Кастинг',
    'tp.curso': 'Онлайн-курс',
    'tp.entrevista': 'Интервью',
    'tp.stream': 'Стрим видеоигр',
    'tp.videoclip': 'Видеоклип',
    'tp.comercial': 'Рекламный ролик',
    'tp.programa': 'Веб-шоу',
    'c.cam': 'Камера',
    'c.mics': 'Микрофон',
    'c.audio': 'Звуковой пульт',
    'c.support': 'Штатив или опора',
    'c.lens': 'Объектив',
    'c.switcher': 'Видеомикшер',
    'c.graphics': 'Графика',
    'c.encoder': 'Энкодер',
    'c.monitor': 'Монитор',
    'c.wireless': 'Беспроводное видео',
    'c.intercom': 'Интерком',
    'c.internet': 'Интернет',
  };
  TRAD.tr = {
    consejo: 'İpucu: Sadece stüdyo için basit bir kamera, mikrofon ve ses mikseri al. Böylece aynı gün hem kiralar hem etkinliğe gidersin.',
    en_uso: 'Müşteri tekliflerinden biri bunu istiyor',
    titulo: 'Stüdyonu kirala',
    cerrar: 'Kapat',
    volver: 'Geri',
    intro: 'Müşteriler mevcut ekipmanınla stüdyonda çekim yapar. Parayı sen alırsın, işi onlar yapar.',
    regla: 'Kiralanan ekipman stüdyoda kalır: müşteri bitirene kadar etkinliklere götüremezsin.',
    acc_pedidos: 'Çekim isteyen müşteri: {n}',
    acc_grabando: 'Şu an çekimde: {n}',
    acc_nada: 'Bugün talep yok. Günü geç, yenileri gelir.',
    acc_cerrado: 'Kendi Stüdyonla açılır: kişi ve ekipman {n}/{m}',
    ganado: 'Kiradan kazanılan',
    hechas: 'Yapılan kiralama',
    promedio: 'Müşteri yorumları',
    sin_opinion: 'Yorum yok',
    en_estudio: 'Stüdyonda',
    pedidos: 'Kiralamak isteyenler',
    sets: 'Boş set: {n}/{m}',
    sin_pedidos: 'Henüz talep yok. Yarın yeni bir müşteri gelebilir.',
    dias: 'Gün: {n}',
    vence: 'Süre (gün): {n}',
    vence_hoy: 'Kabul için son gün',
    listo: 'İstediği her şey sende var',
    falta_n: 'Eksiğin: {lista}',
    ver: 'Gör ve kirala',
    ver_falta: 'Eksikleri gör',
    no_gracias: 'Hayır, teşekkürler',
    graba_manana: 'Çekim yarın başlıyor',
    graba_queda: 'Kalan gün: {n}',
    cancelar: 'İptal',
    cancelar_q: 'Kiralama iptal edilsin mi? Para alamazsın ve müşteri 1 yıldız verir.',
    cancelar_si: 'Evet, iptal et',
    lleno: 'Stüdyon dolu. Mevcut kiralamanın bitmesini bekle.',
    en_evento: 'Önce canlı etkinliğini bitir.',
    paquete: 'Paketi seç',
    p_basico: 'Temel',
    p_completo: 'Tam',
    p_basico_d: 'Yeterli olan en basiti kullanır. En iyisi etkinliklerine kalır.',
    p_completo_d: 'En iyilerini ve ekstraları kullanır. Daha çok öder.',
    necesita: 'Müşterinin ihtiyacı',
    extras: 'Ödemeyi artıran ekstralar',
    elegido: 'Senin için seçildi',
    cambiar: 'Değiştir',
    extra_no: 'Boşta olanın yok (zorunlu değil)',
    f_no: 'Satın alman gerek',
    f_calidad: 'Seninkinin kalitesi düşük: en az {n} gerek',
    f_gastado: 'Seninki çok yıpranmış: onar',
    f_ocupado: 'Seninki başka bir kiralamada',
    f_mas: 'Bir tane daha gerek',
    tienda: 'Mağazada gör',
    bodega: 'Depoya git',
    calidad: 'Kalite {n}',
    te_paga: 'Ödeyeceği',
    esperas: 'Beklenen puan:',
    rentar: '{m} karşılığı kirala',
    aviso_manana: 'Bugün zaten etkinlik yaptın: müşteri yarından itibaren çeker.',
    aceptada: 'Tamam: {cliente} stüdyonda çekim yapıyor.',
    rechazada: 'Talep reddedildi.',
    cancelada: 'Kiralama iptal edildi.',
    falta_msg: 'Bu talep için ekipmanın eksik.',
    no_existe: 'Bu talep artık yok.',
    chip: 'Stüdyonda',
    ocupado_msg: '{item} stüdyonda kirada. Müşteri bitirince tekrar gel.',
    tira: 'Stüdyonu kiralamak isteyen başkaları da var: {n}',
    log_abre: 'Artık kendi stüdyon var! Müşteriler onu ekipmanınla kiralayabilir: Merkez’e bak.',
    log_acepta: 'Stüdyonu kiraladın: {cliente} ({tipo}). Alacağın: {monto}.',
    log_fin: '{cliente} stüdyonda çekimi bitirdi ({tipo}) ve {monto} ödedi. Yıldız: {n}/5.',
    log_dano: '{cliente} çekim sırasında {item} ekipmanına çarptı. {monto} depozito ödedi: depoda onar.',
    'tp.podcast': 'Podcast',
    'tp.fotos': 'Ürün fotoğrafı',
    'tp.casting': 'Oyuncu seçmesi',
    'tp.curso': 'Online kurs',
    'tp.entrevista': 'Röportaj',
    'tp.stream': 'Oyun yayını',
    'tp.videoclip': 'Video klip',
    'tp.comercial': 'Reklam filmi',
    'tp.programa': 'Web programı',
    'c.cam': 'Kamera',
    'c.mics': 'Mikrofon',
    'c.audio': 'Ses mikseri',
    'c.support': 'Tripod veya destek',
    'c.lens': 'Lens',
    'c.switcher': 'Görüntü mikseri',
    'c.graphics': 'Grafik',
    'c.encoder': 'Encoder',
    'c.monitor': 'Monitör',
    'c.wireless': 'Kablosuz video',
    'c.intercom': 'İnterkom',
    'c.internet': 'İnternet',
  };
  TRAD.id = {
    consejo: 'Tips: beli kamera, mikrofon, dan mixer audio sederhana khusus untuk studio. Jadi kamu bisa menyewakan dan meliput acara di hari yang sama.',
    en_uso: 'Dibutuhkan salah satu tawaran klienmu',
    titulo: 'Sewakan studiomu',
    cerrar: 'Tutup',
    volver: 'Kembali',
    intro: 'Klien merekam di studiomu dengan peralatan yang sudah kamu punya. Kamu dibayar, mereka yang kerja.',
    regla: 'Peralatan yang disewa tetap di studio: tidak bisa dibawa ke acara sampai klien selesai.',
    acc_pedidos: 'Klien ingin merekam: {n}',
    acc_grabando: 'Sedang merekam: {n}',
    acc_nada: 'Belum ada pesanan hari ini. Lewati hari, nanti datang lagi.',
    acc_cerrado: 'Terbuka dengan Studio sendiri: orang dan peralatan {n} dari {m}',
    ganado: 'Hasil sewa',
    hechas: 'Sewa selesai',
    promedio: 'Ulasan klien',
    sin_opinion: 'Belum ada ulasan',
    en_estudio: 'Di studiomu',
    pedidos: 'Ingin menyewa',
    sets: 'Set kosong: {n} dari {m}',
    sin_pedidos: 'Belum ada pesanan. Besok mungkin ada klien baru.',
    dias: 'Hari: {n}',
    vence: 'Berakhir dalam (hari): {n}',
    vence_hoy: 'Hari terakhir untuk menerima',
    listo: 'Kamu punya semua yang diminta',
    falta_n: 'Kamu kurang: {lista}',
    ver: 'Lihat dan sewakan',
    ver_falta: 'Lihat yang kurang',
    no_gracias: 'Tidak, terima kasih',
    graba_manana: 'Mulai merekam besok',
    graba_queda: 'Sisa hari: {n}',
    cancelar: 'Batal',
    cancelar_q: 'Batalkan sewa ini? Kamu tidak dibayar dan klien memberi 1 bintang.',
    cancelar_si: 'Ya, batalkan',
    lleno: 'Studiomu sedang dipakai. Tunggu sewa sekarang selesai.',
    en_evento: 'Selesaikan dulu acara siaranmu.',
    paquete: 'Pilih paket',
    p_basico: 'Dasar',
    p_completo: 'Lengkap',
    p_basico_d: 'Pakai yang paling sederhana tapi cukup. Yang terbaik tetap bebas untuk acaramu.',
    p_completo_d: 'Pakai yang terbaik plus ekstra. Bayarannya lebih.',
    necesita: 'Kebutuhan klien',
    extras: 'Ekstra yang menambah bayaran',
    elegido: 'Dipilihkan untukmu',
    cambiar: 'Ganti',
    extra_no: 'Tidak ada yang kosong (tidak wajib)',
    f_no: 'Kamu perlu membelinya',
    f_calidad: 'Kualitas milikmu rendah: perlu {n} atau lebih',
    f_gastado: 'Milikmu sudah sangat aus: perbaiki',
    f_ocupado: 'Milikmu sedang disewa lain',
    f_mas: 'Perlu satu lagi',
    tienda: 'Lihat di toko',
    bodega: 'Ke gudang',
    calidad: 'Kualitas {n}',
    te_paga: 'Bayaran',
    esperas: 'Perkiraan nilai:',
    rentar: 'Sewakan {m}',
    aviso_manana: 'Kamu sudah ada acara hari ini: klien merekam mulai besok.',
    aceptada: 'Beres: {cliente} merekam di studiomu.',
    rechazada: 'Pesanan ditolak.',
    cancelada: 'Sewa dibatalkan.',
    falta_msg: 'Peralatanmu kurang untuk pesanan ini.',
    no_existe: 'Pesanan itu sudah tidak ada.',
    chip: 'Di studiomu',
    ocupado_msg: '{item} sedang disewa di studiomu. Kembali setelah klien selesai.',
    tira: 'Ada lagi yang ingin menyewa studiomu: {n}',
    log_abre: 'Kamu sudah punya studio sendiri! Klien bisa menyewanya dengan peralatanmu: cek di Beranda.',
    log_acepta: 'Studiomu disewa {cliente} ({tipo}): kamu akan terima {monto}.',
    log_fin: '{cliente} selesai merekam di studiomu ({tipo}) dan membayar {monto}. Bintang: {n} dari 5.',
    log_dano: '{cliente} menyenggol {item} saat merekam. Membayar jaminan {monto}: perbaiki di gudang.',
    'tp.podcast': 'Podcast',
    'tp.fotos': 'Foto produk',
    'tp.casting': 'Casting',
    'tp.curso': 'Kursus online',
    'tp.entrevista': 'Wawancara',
    'tp.stream': 'Stream game',
    'tp.videoclip': 'Video musik',
    'tp.comercial': 'Iklan',
    'tp.programa': 'Acara web',
    'c.cam': 'Kamera',
    'c.mics': 'Mikrofon',
    'c.audio': 'Mixer audio',
    'c.support': 'Tripod atau penyangga',
    'c.lens': 'Lensa',
    'c.switcher': 'Video switcher',
    'c.graphics': 'Grafis',
    'c.encoder': 'Encoder',
    'c.monitor': 'Monitor',
    'c.wireless': 'Video nirkabel',
    'c.intercom': 'Interkom',
    'c.internet': 'Internet',
  };
  TRAD['zh-CN'] = {
    consejo: '提示：专门为演播室买一套简单的摄像机、麦克风和调音台，这样同一天既能出租又能接活动。',
    en_uso: '你的一个客户邀约需要它',
    titulo: '出租你的演播室',
    cerrar: '关闭',
    volver: '返回',
    intro: '客户用你现有的设备在你的演播室拍摄。你收钱，活儿他们干。',
    regla: '出租的设备要留在演播室：客户结束前不能带去活动。',
    acc_pedidos: '想拍摄的客户：{n}',
    acc_grabando: '正在拍摄：{n}',
    acc_nada: '今天没有订单。进入下一天会有新订单。',
    acc_cerrado: '拥有自己的演播室后开放：人员和设备 {n}/{m}',
    ganado: '出租收入',
    hechas: '完成出租',
    promedio: '客户评价',
    sin_opinion: '暂无评价',
    en_estudio: '在你的演播室',
    pedidos: '想租用',
    sets: '空闲场地：{n}/{m}',
    sin_pedidos: '还没有订单。明天可能会有新客户。',
    dias: '天数：{n}',
    vence: '剩余期限（天）：{n}',
    vence_hoy: '今天是接单最后一天',
    listo: '所需设备你都有',
    falta_n: '你还缺：{lista}',
    ver: '查看并出租',
    ver_falta: '查看缺什么',
    no_gracias: '不用了',
    graba_manana: '明天开始拍摄',
    graba_queda: '剩余天数：{n}',
    cancelar: '取消',
    cancelar_q: '取消这次出租？你将收不到钱，客户会给你 1 星。',
    cancelar_si: '是，取消',
    lleno: '演播室有人在用。请等当前出租结束。',
    en_evento: '请先结束正在直播的活动。',
    paquete: '选择套餐',
    p_basico: '基础',
    p_completo: '完整',
    p_basico_d: '用够用的最简单设备。好设备留给你的活动。',
    p_completo_d: '用你最好的设备并加上附加项。报酬更高。',
    necesita: '客户需要',
    extras: '增加报酬的附加项',
    elegido: '已为你挑选',
    cambiar: '更换',
    extra_no: '没有空闲的（非必需）',
    f_no: '需要购买',
    f_calidad: '你的品质太低：需要 {n} 以上',
    f_gastado: '你的磨损严重：请维修',
    f_ocupado: '你的已在另一单出租中',
    f_mas: '还需要一件',
    tienda: '去商店看看',
    bodega: '去仓库',
    calidad: '品质 {n}',
    te_paga: '付你',
    esperas: '预计评价：',
    rentar: '以 {m} 出租',
    aviso_manana: '今天已办过活动：客户从明天开始拍摄。',
    aceptada: '好了：{cliente} 正在你的演播室拍摄。',
    rechazada: '已拒绝订单。',
    cancelada: '已取消出租。',
    falta_msg: '这个订单你缺少设备。',
    no_existe: '该订单已不存在。',
    chip: '在你的演播室',
    ocupado_msg: '{item}正在演播室出租中。等客户结束后再来。',
    tira: '还有人想租你的演播室：{n}',
    log_abre: '你有自己的演播室了！客户可以连同设备一起租用：到首页看看。',
    log_acepta: '你把演播室租给了{cliente}（{tipo}）：将收入 {monto}。',
    log_fin: '{cliente}在你的演播室拍完了（{tipo}）：付给你 {monto}。星级：{n}/5。',
    log_dano: '{cliente}拍摄时磕到了{item}。已赔付押金 {monto}：请到仓库维修。',
    'tp.podcast': '播客',
    'tp.fotos': '产品拍摄',
    'tp.casting': '试镜',
    'tp.curso': '网课',
    'tp.entrevista': '访谈',
    'tp.stream': '游戏直播',
    'tp.videoclip': '音乐视频',
    'tp.comercial': '广告片',
    'tp.programa': '网络节目',
    'c.cam': '摄像机',
    'c.mics': '话筒',
    'c.audio': '调音台',
    'c.support': '三脚架或支架',
    'c.lens': '镜头',
    'c.switcher': '切换台',
    'c.graphics': '图文包装',
    'c.encoder': '编码器',
    'c.monitor': '监视器',
    'c.wireless': '无线图传',
    'c.intercom': '通话系统',
    'c.internet': '网络',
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

  /* s.renta = { sem, n (azar), idc, abierto, pedidos: [{ id, tipo, cli, dias, vence (día), pago (base total) }],
     activas: [{ id, tipo, cli, desde, hasta (día en que termina), eq: [ids], pago, est }], total, hechas, opiniones (con las canceladas), estrellas (suma), famaDia } */
  function estado(s) {
    let r = s.renta;
    if (!r || typeof r !== 'object' || Array.isArray(r)) r = s.renta = {};
    if (!Number.isInteger(r.sem)) r.sem = ((Number(s.seed) || 1) ^ 0x5E27A) | 0;
    r.n = ent(r.n, 0, 2e9, 0); r.idc = ent(r.idc, 0, 2e9, 0);
    r.total = ent(r.total, 0, 1e12, 0); r.hechas = ent(r.hechas, 0, 1e9, 0); r.estrellas = ent(r.estrellas, 0, 5e9, 0); r.opiniones = ent(r.opiniones, 0, 1e9, r.hechas);
    r.famaDia = ent(r.famaDia, -99, 1e9, -99); r.abierto = r.abierto ? 1 : 0;
    const ok = (p) => p && typeof p === 'object' && TIPOS[p.tipo] && typeof p.cli === 'string' && Number.isInteger(p.id) && Number.isFinite(p.pago) && p.pago >= 0;
    r.pedidos = (Array.isArray(r.pedidos) ? r.pedidos : []).filter((p) => ok(p) && p.dias >= 1 && Number.isInteger(p.vence)).slice(0, AJUSTE.pedidosMax);
    r.activas = (Array.isArray(r.activas) ? r.activas : []).filter((a) => ok(a) && Number.isInteger(a.desde) && Number.isInteger(a.hasta) && Array.isArray(a.eq) && Number.isInteger(a.est) && a.est >= 1 && a.est <= 5).slice(0, 2);
    return r;
  }
  const nivel = (s) => G.venue(s).nivel;
  function desbloqueado(s) { return !!s && !esIntento(s) && !!s.renta && !!s.renta.abierto; }
  // Sets del local: 1 en el Estudio propio, 2 en el Centro de producción (si ya había 2 rentas, terminan aunque el local baje)
  const cupos = (s) => (nivel(s) >= 3 ? 2 : 1);
  const promedio = (r) => (r.opiniones ? r.estrellas / r.opiniones : 0);
  const reservado = (s, id) => !!(s.renta && Array.isArray(s.renta.activas) && s.renta.activas.some((a) => a.eq.includes(id)));
  /* ¿Está ocupado para esto? Sin contrato (vender, reciclar): desde que se acepta. Con contrato: solo los días que graban;
     un internacional dura varios días, así que tampoco puede llevarse lo que se reservó para mañana. */
  function ocupado(s, e, contrato) {
    if (!e || !s.renta || !Array.isArray(s.renta.activas)) return false;
    return s.renta.activas.some((a) => a.eq.includes(e.id) && (!contrato || contrato.internacional || s.day >= a.desde));
  }

  /* ---------- Elegir los equipos de un pedido ---------- */
  const lugares = (tipo) => {
    const d = TIPOS[tipo], out = [];
    d.req.forEach(([c, q, n]) => { for (let i = 0; i < n; i++) out.push({ k: 'r' + out.length, c, q, extra: false }); });
    d.ext.forEach((c) => out.push({ k: 'x' + out.length, c, q: 1, extra: true }));
    return out;
  };
  const itDe = (e) => G.CATALOG[e.type];
  const propios = (s, c) => s.equip.filter((e) => itDe(e) && !itDe(e).alquiler && sirve(c, itDe(e)));
  const libre = (s, e) => e.condition >= AJUSTE.estadoMin && !reservado(s, e.id) && !(s.currentEvent && (s.currentEvent.equipIds || []).includes(e.id));
  // Por qué no hay equipo para un lugar: 'no' | 'mas' | 'calidad' | 'gastado' | 'ocupado'
  function motivo(s, L, usados) {
    const xs = propios(s, L.c);
    if (!xs.length) return 'no';
    const buenos = xs.filter((e) => itDe(e).q >= L.q);
    if (!buenos.length) return 'calidad';
    const resto = buenos.filter((e) => !usados.has(e.id));
    if (!resto.length) return 'mas';
    return resto.some((e) => reservado(s, e.id) || (s.currentEvent && (s.currentEvent.equipIds || []).includes(e.id))) ? 'ocupado' : 'gastado';
  }
  // Equipos que "Elegir lo mejor" llevaría a tus ofertas mejor pagadas (las que entran en un día): rentarlos te cuesta calidad
  function enUso(s) {
    const u = new Set();
    s.contracts.slice().sort((a, b) => b.pay - a.pay).slice(0, G.franjasDia(s)).forEach((c) => G.suggestLoadout(s, c.id).equipIds.forEach((id) => u.add(id)));
    return u;
  }
  /* Plan de una renta. uso: lo de enUso() ya calculado (opcional). paquete: 'basico' | 'completo'; manual: { [lugar]: idEquipo } (lo que cambió el jugador).
     → { ok, lugares: [{ k, c, q, extra, e, falta, uso (lo pide una de tus ofertas), otros (cuántos más hay para cambiar) }], faltan, pago, estrellas, propina, equipos } */
  function plan(s, pedido, paquete, manual, uso) {
    const completo = paquete !== 'basico', U = uso || enUso(s);
    const Ls = lugares(pedido.tipo).filter((L) => completo || !L.extra);
    const usados = new Set();
    const cand = (L) => propios(s, L.c).filter((e) => libre(s, e) && itDe(e).q >= L.q);
    Ls.forEach((L) => {
      const e = manual && manual[L.k] ? cand(L).find((x) => x.id === manual[L.k] && !usados.has(x.id)) : null;
      if (e) { L.e = e; usados.add(e.id); }
    });
    // Primero los lugares que piden más calidad, para que un equipo bueno no se gaste en un lugar fácil
    Ls.filter((L) => !L.e).sort((a, b) => (a.extra - b.extra) || (b.q - a.q)).forEach((L) => {
      const xs = cand(L).filter((e) => !usados.has(e.id)).sort((a, b) => (completo ? itDe(b).q - itDe(a).q : (U.has(a.id) - U.has(b.id)) || itDe(a).q - itDe(b).q) || b.condition - a.condition || a.id - b.id);
      if (xs[0]) { L.e = xs[0]; usados.add(xs[0].id); }
    });
    Ls.forEach((L) => {
      L.uso = !!L.e && U.has(L.e.id);
      L.falta = L.e ? null : motivo(s, L, usados);
      L.otros = L.e ? cand(L).filter((e) => !usados.has(e.id)).length : 0;
    });
    const req = Ls.filter((L) => !L.extra), ext = Ls.filter((L) => L.extra), con = Ls.filter((L) => L.e);
    const sobra = req.reduce((a, L) => a + (L.e ? Math.min(2, itDe(L.e).q - L.q) : 0), 0);
    const nExt = ext.filter((L) => L.e).length;
    const pago = Math.round(pedido.pago * (1 + AJUSTE.porCalidad * sobra + AJUSTE.porExtra * nExt) / 5) * 5;
    const cond = con.length ? con.reduce((a, L) => a + L.e.condition, 0) / con.length : 0;
    const est = clamp(Math.round(2.7 + 0.5 * sobra / req.length + 1.3 * (nExt / TIPOS[pedido.tipo].ext.length) + (cond - 75) / 50), 1, 5);
    const faltan = req.filter((L) => !L.e);
    return { ok: !faltan.length, lugares: Ls, faltan, pago, estrellas: est, propina: est >= 5 ? Math.round(pago * AJUSTE.propina) : 0, equipos: con.map((L) => L.e.id) };
  }
  // El siguiente equipo que sirve para un lugar (botón Cambiar): da la vuelta entre los libres
  function siguiente(s, pl, k) {
    const L = pl.lugares.find((x) => x.k === k);
    if (!L || !L.e) return null;
    const xs = propios(s, L.c).filter((e) => libre(s, e) && itDe(e).q >= L.q && (e.id === L.e.id || !pl.equipos.includes(e.id)))
      .sort((a, b) => itDe(b).q - itDe(a).q || b.condition - a.condition || a.id - b.id);
    return xs.length > 1 ? xs[(xs.indexOf(L.e) + 1) % xs.length] : null;
  }

  /* ---------- Pedidos ---------- */
  function factorPago(s) {
    const F = AJUSTE.pagoFama, E = AJUSTE.pagoEvento, n = (s.stats && s.stats.events) || 0;
    return Math.max(F[0] + clamp(s.rep, 0, 100) / F[1], n >= 10 ? Math.min(E[1], s.stats.earned / n / E[0]) : 0);
  }
  function nuevoPedido(s, r, facil) {
    const abiertos = r.pedidos.concat(r.activas).map((p) => p.tipo);
    let ks = Object.keys(TIPOS).filter((k) => TIPOS[k].fama <= s.rep && !abiertos.includes(k));
    // La mayoría se puede hacer con lo que tienes; el resto te muestra qué te conviene comprar
    if (facil || azar(r) < 0.7) { const p = ks.filter((k) => plan(s, { tipo: k, pago: 0 }, 'basico', null, new Set()).ok); if (p.length) ks = p; }
    if (!ks.length) return null;
    const tipo = elegir(r, ks), d = TIPOS[tipo], dias = entre(r, d.dias[0], d.dias[1]);
    const pago = Math.round(d.pago * dias * factorPago(s) * (0.9 + 0.2 * azar(r)) / 5) * 5;
    const p = { id: ++r.idc, tipo, cli: elegir(r, d.cli), dias, vence: s.day + entre(r, AJUSTE.vence[0], AJUSTE.vence[1]), pago };
    r.pedidos.push(p);
    return p;
  }
  function abrirSiToca(s, r) {
    if (r.abierto || nivel(s) < AJUSTE.nivelLocal) return;
    r.abierto = 1;
    nuevoPedido(s, r, true); nuevoPedido(s, r, true);
    G.aviso(s, 'renta', PREF + 'log_abre');
  }
  const ref = (a) => ({ cliente: a.cli, tipo: { k: PREF + 'tp.' + a.tipo } });
  function terminar(s, r, a) {
    const eq = s.equip.filter((e) => a.eq.includes(e.id) && itDe(e)), dias = Math.max(1, a.hasta - a.desde);
    // Si algo se vendió, se venció o llegó destruido (un evento el mismo día que se aceptó), el cliente lo nota
    const faltan = a.eq.length - eq.length, rotos = eq.filter((e) => e.condition < 20).length;
    const est = clamp(a.est - 2 * faltan - rotos, 1, 5);
    let pago = Math.round(a.pago * Math.max(0, 1 - (faltan + rotos) / Math.max(1, a.eq.length)));
    const W = G.BALANCE.wearByDurability || {};
    eq.forEach((e) => {
      const it = itDe(e), k = (W[clamp(it.durabilidad || 3, 1, 5)] || 1) * (typeof it.desgaste === 'number' ? clamp(it.desgaste, 0.1, 1) : 1);
      e.condition = clamp(Math.round(e.condition - entre(r, AJUSTE.desgaste[0] * dias, AJUSTE.desgaste[1] * dias) * k), 1, 100);
    });
    if (est >= 5) pago += Math.round(a.pago * AJUSTE.propina);
    s.money += pago; r.total += pago; r.hechas++; r.opiniones++; r.estrellas += est;
    if (est >= 5 && s.day - r.famaDia >= AJUSTE.famaCada) { r.famaDia = s.day; s.rep = clamp(s.rep + 1, 0, 100); }
    G.aviso(s, 'renta', PREF + 'log_fin', Object.assign(ref(a), { monto: G.money(pago), n: est }));
    if (eq.length && azar(r) < AJUSTE.probDano) {
      const e = elegir(r, eq), antes = G.repairCost(e);
      e.condition = clamp(e.condition - entre(r, AJUSTE.dano[0], AJUSTE.dano[1]), 1, 100);
      const garantia = Math.max(0, G.repairCost(e) - antes);
      s.money += garantia;
      G.aviso(s, 'renta', PREF + 'log_dano', { cliente: a.cli, item: { k: 'item.' + e.type + '.nombre' }, monto: G.money(garantia) });
    }
  }
  // Las rentas que terminan se cobran antes de revisar la quiebra
  function cobrosDelDia(s) {
    const r = estado(s), fin = r.activas.filter((a) => s.day >= a.hasta);
    r.activas = r.activas.filter((a) => s.day < a.hasta);
    fin.forEach((a) => terminar(s, r, a));
  }
  function alNuevoDia(s) {
    const r = estado(s);
    abrirSiToca(s, r);
    if (!r.abierto) return;
    r.pedidos = r.pedidos.filter((p) => s.day < p.vence);
    if (r.pedidos.length < AJUSTE.pedidosMax && azar(r) < AJUSTE.probPedido + AJUSTE.probEstrella * promedio(r)) nuevoPedido(s, r, !r.pedidos.length);
  }
  const no = (k) => ({ ok: false, k, msg: t(k) });
  function aceptar(s, id, paquete, manual) {
    if (!desbloqueado(s)) return no('no_existe');
    const r = estado(s), p = r.pedidos.find((x) => x.id === id);
    if (!p) return no('no_existe');
    if (s.currentEvent) return no('en_evento');
    if (r.activas.length >= cupos(s)) return no('lleno');
    const pl = plan(s, p, paquete, manual);
    if (!pl.ok) return no('falta_msg');
    const desde = s.day + (trabajoHoy(s) ? 1 : 0);
    const a = { id: p.id, tipo: p.tipo, cli: p.cli, desde, hasta: desde + p.dias, eq: pl.equipos, pago: pl.pago, est: pl.estrellas };
    r.activas.push(a);
    r.pedidos = r.pedidos.filter((x) => x !== p);
    G.log(s, PREF + 'log_acepta', Object.assign(ref(a), { monto: G.money(pl.pago) }));
    return { ok: true, renta: a, msg: t('aceptada', { cliente: p.cli }) };
  }
  // ¿Ya se hizo un evento hoy? Entonces el estudio y los equipos quedan para mañana (así una renta siempre cuesta días de verdad)
  const trabajoHoy = (s) => !!(s.hoy && s.hoy.dia === s.day && s.hoy.n > 0);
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
  G.registrarExtension({ id: ID, migrar: (s) => { estado(s); }, cobrosDelDia, alNuevoDia, equipoOcupado: ocupado });

  const API = { AJUSTE, TIPOS, CATS, TRAD, t, estado, desbloqueado, cupos, promedio: (s) => promedio(estado(s)), ocupado, plan, enUso, siguiente, nuevoPedido, aceptar, rechazar, cancelar, trabajoHoy };
  root.RentaEstudio = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  if (typeof document === 'undefined') return;

  /* =========================================================
     Pantalla
     ========================================================= */
  const st = { ctx: null, abierto: false, pedido: null, paquete: null, manual: {}, cancela: null };
  const S = () => { try { return st.ctx && st.ctx.S ? st.ctx.S() : null; } catch (e) { return null; } };
  const $ = (id) => document.getElementById(id);
  const ico = (n, c) => { try { return root.Art.icon(n, c) || ''; } catch (e) { return ''; } };
  const arte = (type, n) => { try { return root.Art.item(type, n); } catch (e) { return ''; } };
  const nombreEq = (e) => G.tx(e.starter ? 'equipo.camara_ramiro' : 'item.' + e.type + '.nombre');
  const sonido = (n) => { try { const x = (st.ctx && st.ctx.snd) || root.Sound; if (x && x.play) x.play(n); } catch (e) { /* sin sonido */ } };
  const estrellas = (n) => `<span class="re-est" aria-label="${n}/5">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>`;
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
      .re-top h2{flex:1;min-width:0;margin:0;font-size:20px;line-height:1.15}
      .re-x{flex:none;width:44px;height:44px;border-radius:12px;border:1px solid var(--line);background:var(--panel2);color:var(--text);font-size:18px;padding:0}
      .re-cuerpo{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;padding:6px max(16px,env(safe-area-inset-right,0px)) 20px max(16px,env(safe-area-inset-left,0px));width:100%;max-width:640px;margin:0 auto}
      .re-set{display:block;width:100%;height:auto;border-radius:12px;border:1px solid var(--line);margin-bottom:10px}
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
      .re-paq{display:grid;grid-template-columns:1fr 1fr;gap:8px}
      .re-paq button{text-align:start;padding:10px;border-radius:12px;border:2px solid var(--line);background:var(--panel);color:var(--text);min-width:0;font:inherit}
      .re-paq button[aria-pressed=true]{border-color:var(--amber);background:#221c0e}
      .re-paq b{display:block;font-size:16px}.re-paq small{display:block;color:var(--muted);font-size:13px;line-height:1.3;margin-top:4px}
      .re-eq{display:flex;align-items:center;gap:10px;padding:8px;border:1px solid var(--line);border-radius:12px;background:var(--panel);margin-bottom:8px;min-height:62px}
      .re-eq.falta{border-color:var(--amber);background:#221c0e}
      .re-eq .itemart,.re-eq svg{flex:none}.re-eq .grow{min-width:0;flex:1}.re-eq b{display:block;font-size:14.5px;line-height:1.25;overflow-wrap:anywhere}
      .re-eq .btn{margin:0;flex:none;min-height:44px;width:auto;max-width:42%}
      .re-uso{display:block;color:var(--amber);line-height:1.3}
      .re-hueco{flex:none;width:46px;height:46px;border-radius:10px;border:2px dashed var(--amber);display:grid;place-items:center;color:var(--amber);font-weight:800;font-size:20px}
      .re-eq:not(.falta) .re-hueco{border-color:var(--line);color:var(--muted)}
      .re-pie{flex:none;border-top:1px solid var(--line);background:var(--panel);padding:10px max(16px,env(safe-area-inset-right,0px)) calc(12px + env(safe-area-inset-bottom,0px)) max(16px,env(safe-area-inset-left,0px))}
      .re-pie>div{max-width:608px;margin:0 auto}.re-pie .btn{margin:8px 0 0;min-height:50px;font-size:17px}
      .re-rec{animation:re-rec 1.2s steps(2) infinite}@keyframes re-rec{50%{opacity:.2}}
      .re-acc{display:flex;align-items:center;gap:10px;width:100%;margin:0 0 10px;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--text);text-align:start;min-height:56px;position:relative;font:inherit}
      .re-acc.pide{border-color:#4da3ff88}.re-acc .re-ic{width:40px;height:40px;font-size:21px}
      .re-acc small{display:block;color:#8cc4ff;font:800 13px/1.2 var(--f-head);letter-spacing:.4px}.re-acc b{display:block;font-size:14.5px;font-weight:600;line-height:1.3}
      .re-acc .grow{flex:1;min-width:0}.re-acc .ha-fl{font-size:22px;color:var(--muted)}.re-acc.cerrado{opacity:.75}
      @media (prefers-reduced-motion:reduce){.re-rec{animation:none}}`;
    document.head.appendChild(x);
  }

  /* ---------- Dibujo del set ---------- */
  const gente = (x, y, c) => `<g transform="translate(${x} ${y})"><path d="M-11 30v-14a11 11 0 0122 0v14z" fill="${c}"/><circle cy="-3" r="7.5" fill="#c98a5e"/><path d="M-7.5-4a7.5 7.5 0 0115 0q-7-3-15 0z" fill="#2a1a14"/></g>`;
  const mesa = '<path d="M112 116h96l6 7h-108z" fill="#8a5a34"/><path d="M118 123h84v20h-84z" fill="#5f3c22"/>';
  const micro = (x) => `<path d="M${x} 116v-15l7-7" stroke="#c5ccd6" stroke-width="2" fill="none"/><rect x="${x + 4}" y="86" width="8" height="12" rx="4" fill="#14171d" stroke="#c5ccd6"/>`;
  const PROP = {
    podcast: gente(132, 92, '#2f6fb3') + gente(188, 92, '#b3402f') + mesa + micro(146) + micro(166),
    fotos: '<rect x="130" y="112" width="60" height="31" rx="3" fill="#e9edf5"/><path d="M140 111q6-22 18-13l22 9q4 2 3 4z" fill="#d42a30"/><path d="M140 111h43" stroke="#fff" stroke-width="3"/>',
    casting: gente(160, 104, '#8a3b8a') + '<circle cx="160" cy="142" r="22" fill="none" stroke="#f5c542" stroke-width="2" stroke-dasharray="5 4" transform="matrix(1 0 0 .25 0 106)"/>',
    curso: '<rect x="118" y="62" width="62" height="42" rx="3" fill="#1f5b43" stroke="#8a5a34" stroke-width="3"/><path d="M127 74h30M127 83h42M127 92h22" stroke="#e9edf5" stroke-width="2"/>' + gente(196, 104, '#2f8f5b'),
    entrevista: '<rect x="112" y="108" width="40" height="34" rx="9" fill="#3d5f8f"/><rect x="168" y="108" width="40" height="34" rx="9" fill="#3d5f8f"/>' + gente(132, 100, '#b38a2f') + gente(188, 100, '#e9edf5'),
    stream: '<rect x="128" y="84" width="64" height="36" rx="3" fill="#14171d" stroke="#7a5cff" stroke-width="3"/><path d="M140 108l9-14 8 8 9-12 14 18z" fill="#5ad1ff"/>' + mesa,
    videoclip: gente(132, 104, '#d42a30') + gente(160, 98, '#14171d') + gente(188, 104, '#2f6fb3') + '<path d="M148 122l26-10" stroke="#b38a2f" stroke-width="5" stroke-linecap="round"/><ellipse cx="150" cy="122" rx="9" ry="7" fill="#d98a3a"/>',
    comercial: '<rect x="134" y="118" width="52" height="25" rx="3" fill="#e9edf5"/><rect x="149" y="86" width="22" height="32" rx="4" fill="#d42a30"/><rect x="154" y="78" width="12" height="9" rx="2" fill="#f5c542"/><rect x="149" y="97" width="22" height="9" fill="#fff"/>',
    programa: gente(134, 92, '#d42a30') + gente(186, 92, '#2f6fb3') + mesa + '<rect x="136" y="126" width="48" height="13" rx="2" fill="#5ad1ff"/>',
  };
  function dibujo(tipo, grabando) {
    const foco = (x, d) => `<g transform="translate(${x} 44) scale(${d} 1)"><path d="M0 0v100M0 100l-10 8M0 100l10 8" stroke="#4a5468" stroke-width="3"/><path d="M-12-14h22l8 26h-34z" fill="#fff3cf"/><path d="M14 12L92 100H20L-14 12z" fill="#ffe9b8" opacity=".13"/></g>`;
    return `<svg class="re-set" viewBox="0 0 320 170" aria-hidden="true" focusable="false"><rect width="320" height="170" fill="#141a28"/><path d="M70 0h180v118q0 24 30 30H40q30-6 30-30z" fill="#33425f"/><rect y="146" width="320" height="24" fill="#222b3d"/>
      <path d="M20 14h280" stroke="#4a5468" stroke-width="4"/>${foco(40, 1)}${foco(280, -1)}${tipo ? PROP[tipo] : ''}
      <g transform="translate(236 104)"><path d="M10 16l-12 38M10 16l14 38M10 16v36" stroke="#0b0d12" stroke-width="3.5"/><rect x="-4" y="-2" width="34" height="19" rx="3" fill="#0b0d12" stroke="#5b6476"/><rect x="-15" y="2" width="12" height="11" fill="#2a3242"/></g>
      ${grabando ? '<g><rect x="10" y="150" width="46" height="15" rx="4" fill="#000a"/><circle class="re-rec" cx="19" cy="157.500" r="4" fill="#ff3b3b"/><text x="28" y="161.500" font-size="11" font-weight="800" fill="#fff" font-family="sans-serif">REC</text></g>' : ''}</svg>`;
  }

  /* ---------- Pantallas ---------- */
  const cabecera = (tit, volver) => `<div class="re-top">${volver ? `<button type="button" class="re-x" data-re="volver" aria-label="${esc(t('volver'))}">‹</button>` : ''}<h2>${esc(tit)}</h2><button type="button" class="re-x" data-re="cerrar" aria-label="${esc(t('cerrar'))}">✕</button></div>`;
  const cabPedido = (p, der) => `<div class="re-cab"><span class="re-ic" aria-hidden="true">${TIPOS[p.tipo].ic}</span><div class="grow"><b>${esc(t('tp.' + p.tipo))}</b><span class="small muted">${esc(p.cli)}</span></div>${der}</div>`;
  const listaFalta = (pl) => [...new Set(pl.faltan.map((L) => t('c.' + L.c)))].join(', ');
  // De entrada se propone el completo; si ocupa algo que piden tus ofertas, el básico
  const sugerido = (s, p, U) => { const x = plan(s, p, 'completo', null, U); return x.lugares.some((L) => L.uso) ? 'basico' : 'completo'; };
  function cardPedido(s, p, U) {
    const pl = plan(s, p, sugerido(s, p, U), null, U), v = p.vence - s.day;
    return `<div class="card" data-pedido="${p.id}">${cabPedido(p, `<span class="re-pago">${esc(dinero(pl.ok ? pl.pago : p.pago))}</span>`)}
      <div class="row between small muted" style="margin-top:6px"><span>${esc(t('dias', { n: p.dias }))}</span><span>${esc(v <= 1 ? t('vence_hoy') : t('vence', { n: v }))}</span></div>
      <div class="re-est-l ${pl.ok ? 'ok' : 'no'}">${ico(pl.ok ? 'check' : 'lock', 'sm')}<span>${esc(pl.ok ? t('listo') : t('falta_n', { lista: listaFalta(pl) }))}</span></div>
      <div class="re-bts"><button type="button" class="btn re-no" data-re="rechazar" data-id="${p.id}">${esc(t('no_gracias'))}</button><button type="button" class="btn ${pl.ok ? 'main' : ''}" data-re="ver" data-id="${p.id}">${esc(t(pl.ok ? 'ver' : 'ver_falta'))}</button></div></div>`;
  }
  function cardActiva(s, a) {
    const q = st.cancela === a.id;
    return `<div class="card" data-activa="${a.id}">${cabPedido(a, `<span class="re-pago">${esc(dinero(a.pago))}</span>`)}
      <div class="re-est-l"><span>${esc(s.day < a.desde ? t('graba_manana') + ' · ' + t('dias', { n: a.hasta - a.desde }) : t('graba_queda', { n: a.hasta - s.day }))}</span></div>
      ${q ? `<p class="small" style="margin:8px 0 0">${esc(t('cancelar_q'))}</p>` : ''}
      <div class="re-bts">${q ? `<button type="button" class="btn" data-re="cancelar_no">${esc(t('volver'))}</button><button type="button" class="btn" data-re="cancelar_si" data-id="${a.id}">${esc(t('cancelar_si'))}</button>` : `<button type="button" class="btn re-no" data-re="cancelar" data-id="${a.id}">${esc(t('cancelar'))}</button>`}</div></div>`;
  }
  function lista(s) {
    const U = enUso(s), r = estado(s), c = cupos(s), ahora = r.activas.find((a) => s.day >= a.desde);
    return `${cabecera(t('titulo'))}<div class="re-cuerpo">${dibujo(ahora ? ahora.tipo : null, !!ahora)}
      <p class="small" style="margin:0">${esc(t('intro'))}</p>
      <div class="re-num"><div><small>${esc(t('ganado'))}</small><b>${esc(dinero(r.total))}</b></div><div><small>${esc(t('hechas'))}</small><b>${r.hechas}</b></div>
        <div><small>${esc(t('promedio'))}</small>${r.opiniones ? estrellas(clamp(Math.round(promedio(r)), 1, 5)) : `<span class="small">${esc(t('sin_opinion'))}</span>`}</div></div>
      ${r.activas.length ? `<div class="sectitle">${esc(t('en_estudio'))}</div>${r.activas.map((a) => cardActiva(s, a)).join('')}` : ''}
      <div class="sectitle">${esc(t('pedidos'))} · ${esc(t('sets', { n: Math.max(0, c - r.activas.length), m: c }))}</div>
      ${r.pedidos.map((p) => cardPedido(s, p, U)).join('') || `<div class="card muted small">${esc(t('sin_pedidos'))}</div>`}
      <p class="small muted">${esc(t('regla'))}</p><p class="small muted">💡 ${esc(t('consejo'))}</p></div>`;
  }
  function filaEq(L) {
    if (!L.e) {
      const f = L.falta, txt = L.extra ? t('extra_no') : t('f_' + f, { n: L.q });
      const bt = L.extra || f === 'ocupado' ? '' : f === 'gastado' ? `<button type="button" class="btn sm" data-re="salir" data-act="tab" data-tab="bodega" data-sub="equipos">${esc(t('bodega'))}</button>`
        : `<button type="button" class="btn sm main" data-re="salir" data-act="ir-bodega" data-k="${L.c}">${esc(t('tienda'))}</button>`;
      return `<div class="re-eq ${L.extra ? '' : 'falta'}" data-lugar="${L.k}"><span class="re-hueco" aria-hidden="true">${L.extra ? '+' : '!'}</span><div class="grow"><b>${esc(t('c.' + L.c))}</b><span class="small muted">${esc(txt)}</span></div>${bt}</div>`;
    }
    return `<div class="re-eq" data-lugar="${L.k}" data-eq="${L.e.id}">${arte(L.e.type, 46)}<div class="grow"><b>${esc(nombreEq(L.e))}</b><span class="small muted">${esc(t('c.' + L.c))} · ${esc(t('calidad', { n: itDe(L.e).q }))} · ${L.e.condition}%</span>${L.uso ? `<span class="small re-uso">${esc(t('en_uso'))}</span>` : ''}</div>
      ${L.otros ? `<button type="button" class="btn sm" data-re="cambiar" data-k="${L.k}">${esc(t('cambiar'))}</button>` : ''}</div>`;
  }
  function detalle(s, p) {
    const U = enUso(s);
    if (!st.paquete) st.paquete = sugerido(s, p, U);
    const pl = plan(s, p, st.paquete, st.manual, U), lleno = estado(s).activas.length >= cupos(s), bloq = s.currentEvent ? 'en_evento' : lleno ? 'lleno' : !pl.ok ? 'falta_msg' : '';
    const paq = (k) => { const x = plan(s, p, k, null, U); return `<button type="button" data-re="paquete" data-k="${k}" aria-pressed="${st.paquete === k}"><b>${esc(t('p_' + k))}</b><span class="re-pago">${esc(dinero(x.pago))}</span><small>${esc(t('p_' + k + '_d'))}</small></button>`; };
    const ext = pl.lugares.filter((L) => L.extra);
    return `${cabecera(t('tp.' + p.tipo), true)}<div class="re-cuerpo">${dibujo(p.tipo, false)}
      <div class="row between"><b>${esc(p.cli)}</b><span class="small muted">${esc(t('dias', { n: p.dias }))}</span></div>
      <div class="sectitle">${esc(t('paquete'))}</div><div class="re-paq">${paq('basico')}${paq('completo')}</div>
      <div class="sectitle">${esc(t('necesita'))}</div>${pl.lugares.filter((L) => !L.extra).map(filaEq).join('')}
      ${ext.length ? `<div class="sectitle">${esc(t('extras'))}</div>${ext.map(filaEq).join('')}` : ''}
      <p class="small muted">${esc(t('regla'))}</p></div>
      <div class="re-pie"><div><div class="row between"><span class="small muted">${esc(t('esperas'))} ${estrellas(pl.estrellas)}</span><span><span class="small muted">${esc(t('te_paga'))}</span> <b class="re-pago">${esc(dinero(pl.pago))}</b></span></div>
        ${bloq || trabajoHoy(s) ? `<div class="small" style="color:var(--amber);margin-top:4px" id="re-porque">${esc(t(bloq || 'aviso_manana'))}</div>` : ''}
        <button type="button" class="btn main" data-re="rentar" data-id="${p.id}" ${bloq ? 'disabled aria-describedby="re-porque"' : ''}>${esc(t('rentar', { m: dinero(pl.pago) }))}</button></div></div>`;
  }
  function pintar(arriba) {
    const el = $('re-panel'), s = S();
    if (!el || !st.abierto || !s) return;
    const p = st.pedido && estado(s).pedidos.find((x) => x.id === st.pedido);
    if (!p) st.pedido = null;
    const c0 = el.querySelector('.re-cuerpo'), y = c0 && !arriba ? c0.scrollTop : 0;
    el.innerHTML = p ? detalle(s, p) : lista(s);
    el.querySelector('.re-cuerpo').scrollTop = y;
  }
  function abrir(ctx) {
    if (ctx) st.ctx = ctx;
    if (!desbloqueado(S())) return false;
    css();
    let el = $('re-panel');
    if (!el) { el = document.createElement('div'); el.id = 're-panel'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); document.body.appendChild(el); }
    el.setAttribute('aria-label', t('titulo'));
    el.hidden = false; st.abierto = true; st.pedido = null; st.cancela = null;
    pintar(true);
    return true;
  }
  function cerrar() { st.abierto = false; const el = $('re-panel'); if (el) { el.hidden = true; el.innerHTML = ''; } }
  function hacer(r) { if (r.ok) { sonido('good'); guardar(); } else sonido('bad'); aviso(r.msg); return r.ok; }
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest && ev.target.closest('[data-re]');
    if (!b || b.disabled || !st.abierto) return;
    const s = S(), k = b.dataset.re, id = Number(b.dataset.id);
    if (!s) return;
    if (k === 'salir') { cerrar(); return; }   // sigue el data-act de ui.js (tienda o bodega)
    if (k !== 'rentar' && k !== 'cancelar_si') sonido('tap');
    if (k === 'cerrar') { cerrar(); return; }
    if (k === 'volver') st.pedido = null;
    else if (k === 'ver') { st.pedido = id; st.manual = {}; st.paquete = null; }
    else if (k === 'paquete') { st.paquete = b.dataset.k; st.manual = {}; pintar(); return; }
    else if (k === 'cambiar') {
      const p = estado(s).pedidos.find((x) => x.id === st.pedido);
      if (p) {
        const pl = plan(s, p, st.paquete, st.manual), e = siguiente(s, pl, b.dataset.k);
        // Se fija todo lo elegido: cambiar un equipo no mueve los demás
        if (e) { st.manual = {}; pl.lugares.forEach((L) => { if (L.e) st.manual[L.k] = L.e.id; }); st.manual[b.dataset.k] = e.id; }
      }
      pintar(); return;
    } else if (k === 'rentar') { if (hacer(aceptar(s, id, st.paquete, st.manual))) st.pedido = null; }
    else if (k === 'rechazar') { hacer(rechazar(s, id)); pintar(); return; }
    else if (k === 'cancelar') { st.cancela = id; pintar(); return; }
    else if (k === 'cancelar_no') { st.cancela = null; pintar(); return; }
    else if (k === 'cancelar_si') { hacer(cancelar(s, id)); st.cancela = null; }
    pintar(true);
  }, true);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && st.abierto) { if (st.pedido) { st.pedido = null; pintar(true); } else cerrar(); } });

  /* ---------- Acceso en Inicio y franja en Clientes ---------- */
  function acceso(ctx) {
    st.ctx = ctx || st.ctx;
    const s = S();
    if (!s || esIntento(s) || s.gameOver) return '';
    css();
    if (!desbloqueado(s)) {
      const V = G.venue(s), m = (G.BALANCE.daily.rent[AJUSTE.nivelLocal] || [0])[0];
      if (V.nivel !== AJUSTE.nivelLocal - 1) return '';   // recién se anuncia en la oficina, cuando ya falta poco
      return `<div class="re-acc cerrado"><span class="re-ic" aria-hidden="true">🔒</span><span class="grow"><small>${esc(t('titulo'))}</small><b>${esc(t('acc_cerrado', { n: V.size, m }))}</b></span></div>`;
    }
    const r = estado(s), txt = [];
    if (r.activas.length) txt.push(t('acc_grabando', { n: r.activas.length }));
    if (r.pedidos.length) txt.push(t('acc_pedidos', { n: r.pedidos.length }));
    const pide = r.pedidos.length && r.activas.length < cupos(s);
    return `<button type="button" class="re-acc ${pide ? 'pide' : ''}" data-ext="${ID}" data-acc="abrir"><span class="re-ic" aria-hidden="true">🎬</span><span class="grow"><small>${esc(t('titulo'))}</small><b>${esc(txt.join(' · ') || t('acc_nada'))}</b></span><span class="ha-fl" aria-hidden="true">›</span></button>`;
  }
  function tira(ctx) {
    st.ctx = ctx || st.ctx;
    const s = S();
    if (!desbloqueado(s) || !estado(s).pedidos.length) return '';
    css();
    return `<button type="button" class="re-acc pide" data-ext="${ID}" data-acc="abrir"><span class="re-ic" aria-hidden="true">🎬</span><span class="grow"><small>${esc(t('titulo'))}</small><b>${esc(t('tira', { n: s.renta.pedidos.length }))}</b></span><span class="ha-fl" aria-hidden="true">›</span></button>`;
  }
  function clic(ctx, acc) { if (acc === 'abrir') { sonido('tap'); abrir(ctx); } }
  try { if (root.I18N && root.I18N.onChange) root.I18N.onChange(() => { registrarTextos(); if (st.abierto) pintar(); }); } catch (e) { /* sin idiomas */ }
  Object.assign(API, { acceso, tira, clic, abrir, cerrar });
  root.EnVivoInicio = root.EnVivoInicio || [];
  root.EnVivoInicio.push({ id: ID, orden: 30, hub: 'sala', acceso, clic });
  try { if (typeof root.EnVivoRepintar === 'function') root.EnVivoRepintar(); } catch (e) { /* nada */ }
})(typeof window !== 'undefined' ? window : globalThis);
