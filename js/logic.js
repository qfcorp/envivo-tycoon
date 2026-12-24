/* =========================================================
   EN VIVO Tycoon — Lógica del juego
   Este archivo NO toca la pantalla. Solo reglas.
   Los DATOS (catálogo, roles, eventos, posiciones de cámara, contratos internacionales)
   y TODOS los textos en español viven en js/datos.js (se carga antes que este archivo).
   Se puede probar con Node:  node tests/test_logic.js

   ---------------------------------------------------------
   API PARA LA PANTALLA (además de lo que ya existía)
   ---------------------------------------------------------
   Textos / idiomas
     Game.TEXTOS                       textos en español (clave → plantilla con {parámetros})
     Game.tx(clave, params)            → texto ya armado (usa el traductor si hay uno)
     Game.setTraductor(fn)             fn(clave, params) → texto o null; vuelve a armar nombres
                                       de ROLES, CATALOG, EVENT_TYPES, CATEGORIAS y CHAPTERS.
     Cada entrada del registro (s.log) guarda { day, text, k, p }: k = clave, p = parámetros.
     Los imprevistos y resultados devuelven también k / p para traducir después.

   Datos
     Game.CATEGORIAS   [{ key, nombre, icon }] en el orden de la tienda
     Game.shopByCategory(s) → [{ key, nombre, items: [{ key, ...CATALOG[key], locked, owned }] }]
     Game.CATALOG[k]   { name, desc, uso, icon, cat, subtipo, q (1-6), price, minRep, rareza, durabilidad,
                         requiere: [...], acepta: [...], alquiler (bool, se usa en un evento y se va), eventos: [...] }
                       uso = para qué sirve, en una frase corta y sencilla (item.<clave>.uso, máx. 90 caracteres);
                       desc = el detalle técnico (item.<clave>.desc)
     Game.ROLES[k]     { key, name, uso (qué hace, frase corta), desc, siFalta, icon, wageMul, orden }  (14 roles; las claves viejas
                         cam / dir / audio / stream siguen funcionando como alias ocultos)
     Game.TIERS[k]     { key, name, mul, base, bonus, skill: [min, max] }  junior, semi_senior, senior, internacional
     Game.EVENT_TYPES[k] { name, icon, cams, diff, pay, minRep, crew: { rol: [min, ideal] }, crewReal, positions,
                           deporte, sensible, sinDron, soloInternacional, ... }
     Game.INTL_KINDS   tipos de contrato internacional

   Plan del evento
     Game.crewPlan(s, contract, staffIds, equipIds?) →
       { roles: [{ key, nombre, desc, si_falta, min, ideal, asignados (número), personas: [{id,name,skill,tier}],
                   estado: 'falta'|'justo'|'completo', riesgo (0..1), dobleRol (bool), sueldo }],
         wages, idealWages, savings, falta, justo, completo }
     Game.cameraPlan(s, contract, equipIds, staffIds?, colocacion?) →
       { positions: [{ key, nombre, ideal, perfil, opcional, asignado (clave de CATALOG o null), equipId, equipo (nombre),
                       lente (clave o null), q, fit, ajuste (0..1,2), operado, operador: {id,name,skill}|null,
                       razones: [{ k, p, pct, texto }], mods (puntos %) }],
         cubiertas, total, ajusteMedio (0..1), bloqueados: [{ equipId, tipo, motivo, texto }], usados: [ids],
         manual (bool), combos: [{ k, texto, pts }], puntosCombos, camaras: [cámaras listas para colocar] }
     colocacion (plan de cámaras a mano): [{ p: clave de posición, e: id del equipo, o?: id de la persona (0 = nadie) }]
       o null = automático. Game.validarColocacion(s, contract, equipIds, staffIds, colocacion) → { ok, motivo?, msg? }
       startEvent(s, id, staffIds, equipIds, colocacion?) la valida y la guarda en ev.colocacion.
     Game.requisitosInternacional(s, contract, staffIds, equipIds) → [{ key, texto, ok, obligatorio }]
     startEvent guarda ev.crewPlan y ev.cameraPlan; finishEvent().result trae crewPlan, cameraPlan y type.

   Personal
     persona: { id, name, role, skill, tier, wage, morale, events, eventos_nacionales, eventos_internacionales, owner? }
     Game.searchStaff(s, rol?)  publica una vacante (si das un rol, llegan 2 candidatos de ese rol)
     Game.cursoIntl(s, id) / searchStaffIntl(s, rol) / ayudaIntl(s, contrato)  personal con experiencia internacional

   Movilización y flota (ver la sección MOVILIZACIÓN)
     Game.planTransporte(s, contract, staffIds, equipIds, eleccion?) → { km, personas, bultos, vehiculos, resto, opciones,
       eleccion, app, combustible, total, incluido, soloFlota }   (eleccion: 'economico' | 'xl' | 'carga'; si no, contract.movil)
     contract.movil = clave elegida (la guarda la pantalla); startEvent guarda ev.transporte y finishEvent lo cobra:
     result.transporte = { total, app, combustible, eleccion, km, vehiculos, autos, fletes, ... } (y result.net ya lo descuenta)
     Game.flota(s) → vehículos con capacidad (asientos, carga, mant por día, estado, enTaller)
     dailyCostBreakdown(s).vehiculos = mantenimiento y seguro diario de la flota

   Contratos internacionales (c.internacional === true)
     { pais, mult, travelDays, travelCost, repRisk, kind, requisitos: [{ key, texto, ok, obligatorio }] }
     Si falta un requisito obligatorio (personal con experiencia internacional), startEvent no deja salir.
   ========================================================= */
(function (root) {
  'use strict';

  const D = (typeof module !== 'undefined' && module.exports && typeof require === 'function') ? require('./datos.js') : root.Datos;
  if (!D) throw new Error('Falta js/datos.js: cárgalo antes que js/logic.js');

  // v3: catálogo realista, 14 roles, niveles de experiencia, plan de personal y de cámaras, contratos internacionales.
  // v4: varios eventos por día (turnos mañana / tarde / noche: s.hoy) y resumen al cerrar el día (s.resumenDia).
  // Las partidas v1, v2 y v3 se siguen cargando (los roles viejos se convierten; s.hoy se arma solo).
  const SAVE_VERSION = 4;

  /* =========================================================
     BALANCE: todos los números de la economía en un solo lugar.
     Para ajustar la dificultad, cambia estos valores y corre
     node tests/test_logic.js para ver cómo queda el ritmo.
     ========================================================= */
  const BALANCE = {
    start: { money: 1500, rep: 5 },
    bankruptAt: -300,            // límite de deuda de una productora chica (ver bankruptLimit: crece con los gastos diarios)
    // Quiebra: el límite es -(máx(300, gastos diarios × perDailyCost)); cuentan los cobros pendientes que llegan pronto
    // y hay unos días de gracia en rojo (con aviso) antes de quebrar.
    bankrupt: { perDailyCost: 3, pendingDays: 4, graceDays: 2 },
    tutorialEvents: 3,           // los 3 primeros eventos son suaves (1 imprevisto, sin sorpresas)
    maxContracts: 7,
    // Varios eventos por día (v4): hasta 3 (mañana, tarde y noche) si te alcanza el personal y los equipos.
    // Los gastos fijos del día se cobran UNA vez, al cerrar el día (botón "Cerrar el día", o solo al usar los 3 turnos).
    // En el resultado se muestra la parte de esos gastos que le toca a cada evento (repartidos entre los eventos de hoy).
    dia: {
      franjas: 3,                // turnos por día: mañana, tarde y noche
      jornadaDesde: 4,           // eventos de dificultad 4 o más (concierto, LigaPrima, final...) e internacionales ocupan el día entero
      ofertas: [1, 1],           // ofertas nuevas cada día (al azar entre estos dos; antes 0-1) + 1 con 25 de fama + 1 si tienes pocas
      pocas: 2,                  // "pocas ofertas": menos que esto
      llamada: { si: 2, chance: 0.5 }, // al terminar un evento (sin cerrar el día) y con menos de `si` ofertas: a veces llama un cliente
    },
    maxStaff: 36,                // personas en la productora (contándote a ti); 18 hasta envivo-v67
    maxEquip: 160,               // equipos en la bodega; 80 hasta envivo-v67
    candidates: 5,
    // Gastos fijos de cada día (ver dailyCost)
    daily: {
      // Local según el tamaño (personas + equipos, sin contar alquileres): [tamaño mínimo, costo por día, clave del nombre]
      rent: [[0, 20, 'sede.garaje'], [15, 55, 'sede.oficina'], [23, 100, 'sede.estudio'], [31, 160, 'sede.centro']],
      perStaff: 5,               // por cada persona contratada (sin contarte a ti)
      equipShare: 0.002,         // seguro y bodega: 0,2% del valor de tus equipos cada día
      payrollShare: 0.03,        // parte del sueldo de cada persona que se paga aunque no haya evento
    },
    // Personal: sueldo = base del nivel × peso del rol + (habilidad - 1) × perSkill + azar
    wage: { perSkill: 5, random: 8, raisePerLevel: 10, hireFeeDays: 2,
            perDiff: 0.18 },     // en eventos grandes el personal cobra más: +18% por punto de dificultad sobre 1 (jornadas largas, viáticos)
    skillUp: [0, 4, 7, 11, 16],  // eventos para pasar del nivel 1 al 2, del 2 al 3, etc.
    // Ascensos de nivel: eventos trabajados y habilidad mínima
    promote: { semi_senior: { events: 15, skill: 2 }, senior: { events: 45, skill: 3 }, internacional: { intl: 6, skill: 4 }, wageShare: 0.35 },
    // Candidatos: probabilidad de cada nivel según la fama
    hiring: { semiBase: 0.15, semiPerRep: 1 / 120, seniorFrom: 18, seniorPerRep: 1 / 110, intlFrom: 45, intlBase: 0.04, intlPerRep: 1 / 600 },
    // Ánimo del equipo: los eventos grandes cansan (por punto de dificultad sobre 2); descansar un día lo recupera
    morale: { fatigue: 3, rest: 6, neutral: 60, perPoint: 8, min: -5, max: 3 },
    raise: { chance: 0.025, minStaff: 3, minDay: 25, pct: 0.1 }, // el equipo pide aumento
    // Equipos
    wear: { min: 2, perDiffMin: 0, max: 5, perDiffMax: 1.5 }, // desgaste por evento según dificultad
    wearByDurability: [1, 1.5, 1.25, 1, 0.85, 0.7],            // durabilidad 1..5 del equipo
    repairFactor: 0.3, sellFactor: 0.4, rentalRefund: 0.8,
    worn: 40,                    // con menos de esto, el equipo puede fallar en vivo
    // Calidad del evento
    stars: [85, 70, 55, 40],     // calidad mínima para 5, 4, 3 y 2 estrellas
    starsPay: [0, 0.1, 0.7, 1.0, 1.15, 1.3],
    starsPayBig: [0, 0.15, 0.5, 1.0, 1.15, 1.35], // dificultad 3 o más: un evento grande mal hecho casi no se cobra
    bigFrom: 3,
    // Los primeros 10 eventos: 1 estrella en un evento chico paga como antes (40%) y la fama NUNCA baja (protección de
    // principiante, auditoría 13-nov: el jugador nuevo veía caer su fama a 0 en la primera sesión)
    learn: { events: 10, pay1: 0.4 },
    // Fama por estrellas (× (0,5 + 0,15 × dificultad)): 1★ resta poco (antes -5: con la cámara de inicio se caía a 0),
    // 2★ casi nada, 3★ o más suma. Regla del dueño: el juego debe ser fácil y nunca frustrante.
    starsRep: [0, -1.5, -0.5, 2, 4, 6],
    // La fama no tiene tope: sigue subiendo siempre. Hasta famaPlena cuesta cada vez más; desde ahí el ritmo ya no baja
    // y lo que depende de la fama (pago y nivel de los candidatos) se queda en su máximo, para no romper la economía
    famaPlena: 100,
    famaPiso: 5,                 // las estrellas y el olvido nunca bajan la fama de aquí (la de inicio); duelos e internacionales sí
    diffPenalty: [0, 4, 8, 32, 42, 44], // puntos que resta la dificultad 1..5 del evento
    quality: {
      base: 25, cover: 25,       // plan de cámaras: hasta 25 puntos si cada posición tiene la cámara ideal y operador
      camPerQ: 3,              // calidad de las cámaras (calidad efectiva 1-6 × esto)
      extraPos: 2, extraMax: 2, libreMax: 4,  // tomas extra (dron, súper lenta...) cubiertas
      dirSkill: 3, swPerQ: 1.1, noSwitcher: [6, 3],
      audioBase: 4, audioSkill: 2, consPerQ: 1.1, consOnly: 3, noConsole: [6, 3], micBase: 1, micPerQ: 1,
      streamBase: 6, streamSkill: 2, encoderBonus: 2, streamOnly: 3, noStream: [8, 4],
      replayBase: 1, replayPerQ: 0.7, gfxBase: 1, gfxPerQ: 0.6, missingSpecial: [2, 1], gearNoOp: 2,
      shader: 3, shaderPerCam: 1, shaderOk: 1, // cámaras de sistema sin shader: -(shader + cámaras × shaderPerCam)
      intercom: 2,
      intlReq: 5,                // cada requisito (no obligatorio) de un contrato internacional que no cumples
    },
    skillPts: { dir: 3, audio: 2, stream: 2, team: 3 },
    // Falta de personal (plantilla mínima / ideal por rol)
    crew: { falta: 3, faltaDiff: 1, faltaCap: 2, justo: 1, justoMinDiff: 3 },
    // Riesgo de los imprevistos de cada rol: completo = base; entre mínimo e ideal = justo; bajo el mínimo = falta
    risk: { base: 0.08, justo: 0.2, falta: 0.45, perSkill: 0.06, perTier: 0.08, minFactor: 0.45,
            sevFalta: 1.5, sevJusto: 1.15, extraIncident: 1 },
    sensible: 1.6,               // en eventos sensibles (funeral) los errores pesan más
    expectPerRep: 0.16,          // cuanto más famoso eres, más te exige el cliente: -(fama * (esto + expectSmall * (5 - dificultad))) puntos
    expectSmall: 0.035,          // a una productora famosa le exigen más en un evento chico (v4: antes 0,05)
    // La exigencia deja de crecer desde esta fama (v4: con varios eventos por día la fama sube más rápido y, sin tope,
    // una productora muy famosa ya no podía cumplirle a nadie en los eventos chicos y quebraba). Ver PLAN.md, Bitácora.
    expectMaxRep: 85,
    // Los intentos en línea (liga, festival, duelos) usan la exigencia de antes: el servidor los repite igual que siempre
    expectIntento: { small: 0.05, maxRep: 100 },
    // Las ofertas de la historia vienen con apoyo del personaje (escenario, fibra, luz del estadio...)
    storySupport: { lanzamiento: 14, ligapro: 10, final: 10 },
    expectStoryCap: 4,           // en las ofertas de la historia, lo que exige tu fama resta como mucho esto
    luck: [-2, 2],               // "suerte del día": entre -(a + b * dif) y +(a + b * dif) puntos (más en eventos grandes)
    // Imprevistos
    // negMult (imprevistos v2): lo que restan las malas salidas de las fichas, calibrado con el bot para que la dificultad
    // quede como antes del rediseño (más opciones con riesgo, cadenas y "largo" al inicio pegaban un poco más)
    incidents: { byDiff: [1, 1, 1, 2, 3, 3], extraChance: 0.35, max: 5, severityPerDiff: 0.15, negMult: 0.85,
                 // negPartida: con la variedad salen menos cables rotos (los que más restaban); esto deja la dificultad como antes. No toca los intentos en línea
                 negPartida: 1.12,
                 // Variedad (24-dic-2026, solo en la partida): lo que salió hace poco pesa menos. vistos: cuántos se recuerdan;
                 // reciente = los últimos 5, antes = el resto; clasico = los de cable y micrófono que salían siempre
                 vistos: 14, reciente: 0.06, antes: 0.35, clasico: 0.6, maxRetos: 2, retoSolo: 0.7,
                 retoQ: [4, -2, -8], // calidad de un mini reto: perfecto, a medias, no salió
                 skillBase: 0.3, skillPer: 0.12 }, // imprevistos de habilidad: éxito = base + (nivel + bono del nivel) * per
    // Clientes
    // Pago: precio × factor de fama × (1 + perDiff × (dificultad - 1)). Factor de fama: repMin con 0 de fama, 1 con repFull
    // (la fama inicial) y después 1 + (fama - repFull) / repBonus
    pay: { repMin: 0.85, repFull: 5, repBonus: 300, perDiff: 0 },
    // Confianza de los clientes: si tus últimos eventos salen casi todos con 1 estrella, pagan menos y llaman menos
    trust: { last: 6, minEvents: 10, badAvg: 1.6, payMul: 0.5 },
    latePay: { chance: 0.25, minDiff: 2, share: 0.5, days: 3 },
    cancelChance: 0.05,          // un cliente cancela una oferta pendiente
    // Fama
    fameDecay: { every: 3 },     // -1 de fama cada 3 días sin trabajar
    // MegaVisión
    rival: {
      fromChapter: 3,            // capítulo 4 (se cuenta desde 0)
      contestedChance: 0.2, payBoost: 1.3, diffBoost: 1,
      contestedChapter: 0.4,     // en el capítulo 4 (el de la rival) MegaVisión pelea más contratos
      stealChance: 0.15,
      // calidad de MegaVisión = base + capítulo * perChapter + dificultad * perDiff + azar (entre spread)
      quality: { base: 38, perChapter: 3, perDiff: 3, spread: [-6, 8], min: 45, max: 95,
                 libre: 4 },             // modo libre: MegaVisión también contrata gente con experiencia internacional
      winRep: 3, loseRep: 4,
    },
    // Contratos internacionales: llegan cada cierto tiempo desde el capítulo 4
    // Movilización: cómo llegan el personal y los equipos al evento (ver planTransporte). Precios en USD de Ecuador:
    // carreras por aplicación ($3-12 un auto, $8-20 una XL) y flete con chofer ($25-60 por viaje). Ida y vuelta = 2 viajes.
    // No usa números al azar: la distancia sale del cliente (cada cliente queda siempre a la misma distancia).
    transporte: {
      km: { misa: [3, 8], funeral: [3, 8], boda: [4, 14], prensa: [3, 9], irl: [3, 10], barrial: [4, 12], graduacion: [4, 11],
        lucha_libre: [5, 12], lanzamiento: [5, 13], boxeo: [5, 14], lanzamiento_autos: [6, 18], concierto: [6, 20], ligapro: [6, 18],
        final: [8, 22], def: [4, 12] },
      kmTutorial: 3,             // los primeros eventos quedan cerca del garaje (un taxi de ~$5 ida y vuelta)
      viajes: 2,
      // Opciones de la aplicación (por auto y por viaje: base + km × precio, mínimo min). asientos sin contar al chofer.
      // max: autos como mucho. carga: un flete (camioneta con chofer) y autos económicos para el resto de la gente.
      app: {
        economico: { asientos: 4, carga: 5, maxBulto: 2, base: 1.8, km: 0.42, min: 2.5, max: 4, eta: 3 },
        xl: { asientos: 6, carga: 10, maxBulto: 3, base: 3.5, km: 0.7, min: 5, max: 4, eta: 6 },
        carga: { asientos: 2, carga: 30, maxBulto: 99, base: 20, km: 1.6, min: 25, max: 4, eta: 14 },
      },
      // Bultos (cajas, maletas, trípodes) de cada equipo: por subtipo y, si no está, por categoría
      bultosCat: { cam: 1, lens: 0.5, support: 1, switcher: 1, replay: 2, graphics: 1, monitor: 1, audio: 1, mics: 0.5, intercom: 1,
        encoder: 0.5, internet: 0.5, wireless: 0.5, cable: 1, power: 2, rain: 0.5, case: 2, vehicle: 0, service: 0 },
      bultosSub: { eng_hombro: 2, ptz_broadcast: 2, sistema: 3, sistema_4k: 3, super_lenta: 3, ultra_movimiento: 2, dron_cine: 2, grua: 4,
        lente_eng: 1, lente_box: 3, adaptador_lente_box: 2, soporte_pesado: 3, steadicam: 2, jib: 4, dolly: 4,
        sdi: 2, sdi_me: 3, grande_me: 6, servidor_medio: 2, servidor_broadcast: 3, cg_3d: 2, cg_ar: 2,
        digital: 2, digital_superficie: 3, digital_grande: 4, broadcast: 4, inalambrico_digital: 2, bonding_broadcast: 1,
        cable_fibra_smpte: 2, generador_portatil: 3, generador_diesel: 8, satelite: 3, maletas: 2 },
      // Las cotizaciones incluyen la movilización: los clientes pagan un 3% más (así la movilización queda en proporción a lo
      // que cobras: ~2-5% del pago). Lo que ahorras con tu flota es ganancia.
      cotiza: 0.03,
      // Nunca un evento sale en pérdida solo por la movilización: se cobra como mucho el 10% del pago acordado y nunca más
      // de lo que te deja el evento (pago - sueldos - viaje); lo demás lo cubre el cliente como "movilización extra".
      topePago: 0.1,
      // Vehículos rotulados con el nombre de la productora: publicidad en la calle, los clientes pagan un poco más
      // (por vehículo de la flota con mantenimiento propio; el sedán la mitad). Tope: +3%.
      publicidad: { porVehiculo: 0.01, sedan: 0.005, max: 0.03 },
      taller: 20,                // un vehículo con menos estado que esto está en el taller (no sale)
      desgaste: { base: 1, porKm: 1 / 15 }, // estado que pierde un vehículo por evento (ida y vuelta)
      repairFactor: 0.12,        // reparar un vehículo (mecánico) cuesta menos que un equipo de video
    },
    chapter4Earn: 6000,          // capítulo 4: ganancia neta de eventos durante el capítulo
    // (desde el capítulo 4 o, antes, con `fama` de fama). Pedido del dueño, dic. 2026: "más seguidos, no han salido hasta ahora":
    // la primera llega en 2-5 días (antes 10-20) y las demás cada 6-10 (antes 18-30).
    intl: { fromChapter: 3, fama: 50, famaExtra: 20, first: [2, 5], every: [6, 10], daysLeft: 5, latePayDays: 10 },
    /* Viajes a otro país con tu unidad móvil (INTERNACIONALES con movil: true; ver costoViaje). Solo te llaman si tienes una
       unidad móvil propia. Costos en USD: combustible (FLOTA) y peajes por km, hotel por noche y comida por día de cada
       persona, papeles de aduana y seguro por vehículo, bus para quien no entra y flete para la carga que no entra.
       El cliente adelanta el viaje: lo que cuesta con el equipo recomendado + un margen + los gastos fijos de los días que
       pasas fuera. Pago = evento parecido de aquí × (días que ocupa todo el viaje) × porDia. */
    viajeMovil: { first: [1, 3], every: [9, 14], kmDia: 650, hotel: 35, comida: 20, peajeKm: 0.05, aduana: 280, busKm: 0.06, fleteKm: 0.8,
      margen: 1.1, porDia: 1.1, daysLeft: 6, desgasteKm: 250 },
    /* Personal internacional (reporte del dueño, oct. 2026: "¿cómo consigo personal internacional? estoy estancado"):
       - Capacitación internacional: un Semi-senior o Senior (o tú) hace un curso afuera y queda con experiencia internacional
         (1 evento internacional en su hoja de vida; el nivel Internacional sigue saliendo solo de eventos de verdad).
         Costo = sueldo base de un Internacional (150) × peso del rol × cursoFactor (× cursoSemi si es Semi-senior).
       - Buscar personal internacional: vacante para un puesto que trae SIEMPRE a alguien con experiencia internacional
         (desde el capítulo 4 o con una oferta internacional en la mesa), sin esperar los 45 de fama. */
    intlPersonal: { cursoFactor: 3, cursoSemi: 1.25, buscar: 400, wageExtra: 0.1 },
  };

  /* ---------- Números aleatorios (con semilla, para poder probar y repetir en el servidor) ---------- */
  function rnd(s) {
    s.seed = (s.seed + 0x6D2B79F5) | 0;
    let t = s.seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const randInt = (s, a, b) => a + Math.floor(rnd(s) * (b - a + 1));

  /* ---------- Extensiones (temporadas, sede...) ----------
     Un módulo se registra con registrarExtension({ id, migrar, alNuevoDia, alTerminarEvento, bonoCalidad, multPago,
     multGastos, limites ({ turnos, staff, equip, xpEvento }), contratosExtra, cobrosDelDia (entra dinero antes de revisar la quiebra),
     alHistoria (la historia de 6 capítulos acaba de terminar) }). Todo es opcional. Los intentos en línea (estado armado por intento.js:
     s.intento = true) NUNCA aplican extensiones: el servidor repite el intento sin ellas y tiene que dar lo mismo. */
  const extensiones = [];
  function registrarExtension(ext) {
    if (!ext || typeof ext !== 'object') return false;
    if (ext.id) { const i = extensiones.findIndex((e) => e.id === ext.id); if (i >= 0) { extensiones[i] = ext; return true; } }
    extensiones.push(ext);
    return true;
  }
  // Estado de un intento en línea: lo marca intento.js; por si acaso también se reconoce su forma (día 1, historia
  // terminada, 100 eventos y nada ganado: una partida real nunca está así)
  function esIntento(s) {
    if (!s) return false;
    if (s.intento === true) return true;
    return s.day === 1 && s.storyDone === true && !!s.stats && s.stats.events === 100 && s.stats.earned === 0;
  }
  let armando = 0; // > 0 mientras newGame arma la partida: los ganchos esperan a migrar() al final
  function extActivas(s) { return extensiones.length > 0 && !!s && !armando && !esIntento(s); }
  // Llama al gancho `nombre` de cada extensión (los errores de una extensión no rompen el juego)
  function cadaExt(s, nombre, fn) {
    if (!extActivas(s)) return;
    extensiones.forEach((e) => {
      if (typeof e[nombre] !== 'function') return;
      try { fn(e[nombre].bind(e)); } catch (err) { if (typeof console !== 'undefined') console.error('[extension ' + (e.id || '?') + '] ' + nombre, err); }
    });
  }
  function extMult(s, nombre, arg) {
    let f = 1;
    cadaExt(s, nombre, (h) => { const v = Number(h(s, arg)); if (isFinite(v) && v > 0) f *= v; });
    return f;
  }
  function extLimite(s, campo) {
    let n = 0;
    cadaExt(s, 'limites', (h) => { const l = h(s) || {}; const v = Number(l[campo]); if (isFinite(v)) n += Math.round(v); });
    return n;
  }
  // Gastos fijos en dólares de las extensiones (decoración: café, agua, luz). No los toca multGastos.
  function extSuma(s, nombre) { let n = 0; cadaExt(s, nombre, (h) => { const v = Number(h(s)); if (isFinite(v) && v > 0) n += v; }); return Math.round(n); }
  // Turnos (eventos) por día en el modo historia: 3 + lo que den las extensiones (Pase VIP: +1 o +2), nunca más de 5
  function franjasDia(s) { return clamp(BALANCE.dia.franjas + extLimite(s, 'turnos'), 1, 5); }
  function maxStaff(s) { return BALANCE.maxStaff + extLimite(s, 'staff'); }
  function maxEquip(s) { return BALANCE.maxEquip + extLimite(s, 'equip'); }
  /* Lo que ocupa lugar en la bodega: lo comprado con diamantes (exclusivos, VIP, premium) NO cuenta para el tope (decisión de Dimitry) */
  function esDeDiamantes(e) { const it = CATALOG[e && e.type]; return !!(it && (it.premium || it.vip || it.exclusivo)); }
  // (lo que está montado en una unidad móvil tampoco: ocupa un espacio de la móvil)
  function cuentaBodega(s) { return (s && Array.isArray(s.equip) ? s.equip : []).filter((e) => !esDeDiamantes(e) && !e.regalo && !montadoEn(s, e)).length; }

  /* ---------- Unidades móviles por dentro (js/datos.js MOVILES) ----------
     Cada móvil trae su equipo instalado (dentro), un puesto por cámara (camaras: cámara, lente y trípode juntos)
     y espacios para lo demás (extras).
     - Lo de adentro no está en s.equip: se suma al calcular un evento al que va la móvil (conDentro), como piezas { fijo: true,
       movil: id }. No se vende, no pesa y se gasta y repara con la móvil. Repeticiones y gráficos solo cuentan si va su
       operador (sin él se quedan apagados y no restan).
     - Un equipo extra es un equipo tuyo de siempre con e.movil = id de la móvil: no ocupa la bodega y, si va la móvil, no
       suma bultos. Si la móvil ya no está (se vendió), vuelve solo a contar en la bodega.
     Los intentos en línea no usan nada de esto: el servidor los repite igual que siempre. */
  const movilDe = (type) => (D.MOVILES || {})[type] || null;
  const DENTRO_ROL = { replay: 'operador_repeticion', graphics: 'operador_graficos' };
  function montadoEn(s, e) {
    if (!e || !e.movil) return null;
    return (s.equip || []).find((v) => v.id === e.movil && movilDe(v.type) && movilDe(v.type).extras > 0) || null;
  }
  const extrasDe = (s, vanId) => (s.equip || []).filter((e) => e.movil === vanId && montadoEn(s, e));
  // Qué ocupa un equipo: 'cam', 'lens' o 'tripode' van juntos en un puesto de cámara; lo demás (grúas, drones, cables...) es 'otros'
  const APARTE = ['dron', 'dron_cine', 'grua', 'camara_aerea_cables', 'jib', 'dolly'];
  function lugarEnMovil(it) {
    if (!it || APARTE.includes(it.subtipo)) return 'otros';
    return it.cat === 'cam' || it.cat === 'lens' ? it.cat : it.cat === 'support' ? 'tripode' : 'otros';
  }
  /* Para la pantalla: [{ k: 'cam' (puestos de cámara) u 'otros', n: ocupados, max, cant: { cam, lens, tripode } }]
     Un puesto lleva una cámara, un lente y un trípode. Los que sobran van con los otros equipos. */
  function puestosMovil(s, van) {
    const m = van && movilDe(van.type);
    if (!m) return [];
    const cant = { cam: 0, lens: 0, tripode: 0, otros: 0 };
    extrasDe(s, van.id).forEach((e) => { cant[lugarEnMovil(CATALOG[e.type])]++; });
    let otros = cant.otros;
    const en = {};
    ['cam', 'lens', 'tripode'].forEach((k) => { en[k] = Math.min(cant[k], m.camaras); otros += cant[k] - en[k]; });
    return [{ k: 'cam', n: Math.max(en.cam, en.lens, en.tripode), max: m.camaras, cant: en }, { k: 'otros', n: otros, max: m.extras }];
  }
  // Cuántos equipos más de ese tipo entran. Cámaras, solo tantas como maneja la móvil
  function espaciosMovil(s, van, type) {
    const [c, o] = puestosMovil(s, van), k = lugarEnMovil(CATALOG[type]);
    if (!c) return 0;
    const libres = Math.max(0, o.max - o.n);
    return k === 'otros' ? libres : c.max - c.cant[k] + (k === 'cam' ? 0 : libres);
  }
  const sePuedeMontar = (it) => !!it && !it.alquiler && it.cat !== 'vehicle' && it.cat !== 'service';
  /* Lo de adentro se puede mejorar: van.mejoras = { ranura: tipo }. Se entrega el equipo que trae (a precio de usado) y se
     paga la diferencia. Lo mejorado se va con la móvil: al venderla, su valor de usado se suma al precio. */
  const ranuraDe = (it) => (it.cat === 'monitor' ? 'monitor_' + it.subtipo : it.cat);
  function equipoDentro(van) {
    const m = van && movilDe(van.type), mej = (van && van.mejoras) || {};
    return (m ? m.dentro : []).filter((k) => CATALOG[k]).map((k) => {
      const up = mej[ranuraDe(CATALOG[k])];
      return CATALOG[up] && CATALOG[up].q > CATALOG[k].q ? up : k;
    });
  }
  const usadoDe = (type, condition) => sellPrice({ type, condition });
  // Lo que suman las mejoras al vender la móvil
  function valorMejoras(van) {
    const m = van && van.mejoras && movilDe(van.type);
    if (!m) return 0;
    const hoy = equipoDentro(van), base = m.dentro.filter((k) => CATALOG[k]);
    return hoy.reduce((n, k, i) => n + (k === base[i] ? 0 : Math.max(0, usadoDe(k, van.condition) - usadoDe(base[i], van.condition))), 0);
  }
  // Por cuáles se puede cambiar una pieza de adentro: [{ type, precio, usado, paga, fama (la que pide, si te falta) }]
  function mejorasDentro(s, van, type) {
    const it = CATALOG[type];
    if (!it || !movilDe(van.type) || !movilDe(van.type).extras || it.cat === 'cable' || !equipoDentro(van).includes(type)) return [];
    return Object.keys(CATALOG).filter((k) => {
      const x = CATALOG[k];
      return ranuraDe(x) === ranuraDe(it) && x.q > it.q && x.price > 0 && !x.premium && !x.exclusivo && !x.alquiler && enVenta(s, k);
    }).sort((a, b) => CATALOG[a].q - CATALOG[b].q || CATALOG[a].price - CATALOG[b].price).map((k) => {
      const precio = CATALOG[k].price, usado = Math.min(precio, usadoDe(type, van.condition));
      return { type: k, precio, usado, paga: precio - usado, fama: CATALOG[k].minRep > s.rep ? CATALOG[k].minRep : 0 };
    });
  }
  function mejorarDentro(s, vanId, viejo, nuevo) {
    const van = s.equip.find((e) => e.id === vanId), op = van ? mejorasDentro(s, van, viejo).find((x) => x.type === nuevo) : null;
    if (!op || s.currentEvent) return { ok: false, msg: tx('msg.no_existe') };
    if (op.fama) return { ok: false, msg: tx('msg.fama_para_comprar', { n: op.fama }) };
    if (s.money < op.paga) return { ok: false, msg: tx('msg.falta_dinero', { monto: money(op.paga) }) };
    s.money -= op.paga;
    van.mejoras = Object.assign({}, van.mejoras, { [ranuraDe(CATALOG[nuevo])]: nuevo });
    log(s, 'log.movil_mejora', { movil: itemP(van.type), viejo: itemP(viejo), item: itemP(nuevo), monto: money(op.paga) });
    return { ok: true, msg: tx('msg.movil_mejoro', { item: CATALOG[nuevo].name, movil: equipName(van) }) };
  }
  // Las piezas de adentro de una móvil que funcionan con ese personal
  function fijosDe(van, staff) {
    const m = van && movilDe(van.type);
    if (!m) return [];
    const va = (rol) => (staff || []).some((p) => normRole(p.role) === rol);
    return equipoDentro(van).map((type, i) => ({ id: `m${van.id}-${i}`, type, condition: van.condition, movil: van.id, fijo: true, sinGfx: !va('operador_graficos') }))
      .filter((e) => { const it = CATALOG[e.type]; return it && (!DENTRO_ROL[it.cat] || va(DENTRO_ROL[it.cat])); });
  }
  function conDentro(s, equip, staff) {
    if (esIntento(s) || equip.some((e) => e.fijo)) return equip;
    const f = [];
    equip.forEach((e) => { if (movilDe(e.type)) f.push(...fijosDe(e, staff)); });
    return f.length ? equip.concat(f) : equip;
  }
  /* Para la pantalla: qué trae adentro una móvil ({ type, mejoras }). staff (opcional): el personal que va, para saber si alguien lo maneja.
     [{ type, rol (quién lo maneja o null), listo }] */
  function dentroDe(van, staff) {
    return equipoDentro(van).map((k) => {
      const it = CATALOG[k], rol = DENTRO_ROL[it.cat] || ROL_DE_CAT[it.cat] || (it.requiere || []).map(normRole).find((x) => ROLE_KEYS.includes(x)) || null;
      return { type: k, rol, listo: !rol || !staff || staff.some((p) => normRole(p.role) === rol) };
    });
  }
  function montar(s, vanId, equipId) {
    const van = s.equip.find((e) => e.id === vanId), e = s.equip.find((x) => x.id === equipId);
    if (!van || !movilDe(van.type) || !e || !sePuedeMontar(CATALOG[e.type])) return { ok: false, msg: tx('msg.no_existe') };
    if (e.movil === vanId) return { ok: true, msg: '' };
    if (!espaciosMovil(s, van, e.type)) return { ok: false, msg: tx('msg.movil_llena', { movil: equipName(van) }) };
    e.movil = vanId;
    return { ok: true, msg: tx('msg.movil_subio', { item: equipName(e), movil: equipName(van) }) };
  }
  function desmontar(s, equipId) {
    const e = s.equip.find((x) => x.id === equipId);
    if (!e || !e.movil) return { ok: false, msg: tx('msg.no_existe') };
    if (montadoEn(s, e) && !esDeDiamantes(e) && !e.regalo && cuentaBodega(s) >= maxEquip(s)) return { ok: false, msg: tx('msg.bodega_llena') };
    delete e.movil;
    return { ok: true, msg: tx('msg.movil_bajo', { item: equipName(e) }) };
  }
  function migrarExt(s) { cadaExt(s, 'migrar', (h) => h(s)); return s; }
  const pick = (s, arr) => arr[Math.floor(rnd(s) * arr.length)];
  const chance = (s, p) => rnd(s) < p;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const money = (n) => '$' + Math.round(n).toLocaleString('es-EC');
  const r2 = (v) => Math.round(v * 100) / 100;

  /* ---------- Textos ---------- */
  const TEXTOS = D.TEXTOS;
  let traductor = null;
  // Un parámetro puede ser otro texto con clave: { k, p } (se arma en el idioma actual)
  function subParams(p) {
    if (!p || typeof p !== 'object') return p;
    let out = null;
    Object.keys(p).forEach((x) => {
      const v = p[x];
      if (v && typeof v === 'object' && typeof v.k === 'string') { out = out || Object.assign({}, p); out[x] = tx(v.k, v.p || undefined); }
    });
    return out || p;
  }
  function tx(key, p) {
    p = subParams(p);
    let t = null;
    if (traductor) { try { t = traductor(key, p); } catch (e) { t = null; } }
    if (typeof t !== 'string') t = Object.prototype.hasOwnProperty.call(TEXTOS, key) ? TEXTOS[key] : key;
    return p ? t.replace(/\{(\w+)\}/g, (m, k) => (p[k] !== undefined && p[k] !== null ? String(p[k]) : m)) : t;
  }

  /* ---------- Datos (se arman desde js/datos.js) ---------- */
  const ROLE_ALIAS = D.ROLE_ALIAS; // claves viejas → nuevas
  const normRole = (r) => (ROLE_ALIAS[r] || r);
  const ROLES = {};
  D.ROLES_DATA.forEach((r, i) => { ROLES[r.key] = Object.assign({ key: r.key, orden: i }, r); });
  // Alias ocultos (no salen en Object.keys) para que las claves viejas sigan funcionando
  Object.keys(ROLE_ALIAS).forEach((old) => Object.defineProperty(ROLES, old, { value: ROLES[ROLE_ALIAS[old]], enumerable: false, configurable: true }));
  const ROLE_KEYS = D.ROLES_DATA.map((r) => r.key);

  const TIERS = {};
  D.TIERS_DATA.forEach((t, i) => { TIERS[t.key] = Object.assign({ orden: i }, t); });
  const TIER_KEYS = D.TIERS_DATA.map((t) => t.key);
  const tierOf = (p) => TIERS[p && p.tier] || TIERS.junior;
  const tierBonus = (p) => tierOf(p).bonus;

  const CATALOG = {};
  Object.keys(D.CATALOGO).forEach((k) => { CATALOG[k] = Object.assign({ key: k }, D.CATALOGO[k]); });
  const CATEGORIAS = D.CATEGORIAS.map((c) => ({ key: c.key, icon: c.icon }));
  const CONSUMABLES = {};
  Object.keys(D.CONSUMIBLES).forEach((k) => { CONSUMABLES[k] = Object.assign({ key: k }, D.CONSUMIBLES[k]); });
  const EVENT_TYPES = {};
  Object.keys(D.EVENTOS).forEach((k) => { EVENT_TYPES[k] = Object.assign({ key: k }, D.EVENTOS[k]); });
  const INTL_KINDS = D.INTERNACIONALES;
  const CLASE = D.CLASE_CAMARA;
  const FIT = D.AJUSTE;

  function aplicarTextos() {
    ROLE_KEYS.forEach((k) => {
      const r = ROLES[k];
      r.name = tx('rol.' + k + '.nombre'); r.desc = tx('rol.' + k + '.desc'); r.siFalta = tx('rol.' + k + '.falta'); r.uso = tx('rol.' + k + '.uso');
    });
    TIER_KEYS.forEach((k) => { TIERS[k].name = tx('nivel.' + k); });
    Object.keys(CATALOG).forEach((k) => {
      if (!Object.prototype.hasOwnProperty.call(TEXTOS, 'item.' + k + '.nombre')) return; // los de premium.js traen su propio nombre
      CATALOG[k].name = tx('item.' + k + '.nombre'); CATALOG[k].desc = tx('item.' + k + '.desc');
      if (Object.prototype.hasOwnProperty.call(TEXTOS, 'item.' + k + '.uso')) CATALOG[k].uso = tx('item.' + k + '.uso');
    });
    CATEGORIAS.forEach((c) => { c.nombre = tx('cat.' + c.key); c.name = c.nombre; });
    Object.keys(CONSUMABLES).forEach((k) => { CONSUMABLES[k].name = tx('cons.' + k + '.nombre'); CONSUMABLES[k].desc = tx('cons.' + k + '.desc'); });
    Object.keys(EVENT_TYPES).forEach((k) => { if (!EVENT_TYPES[k].nombre || Object.prototype.hasOwnProperty.call(TEXTOS, 'ev.' + k)) EVENT_TYPES[k].name = tx('ev.' + k); });
    CHAPTERS.forEach((ch, i) => {
      ['title', 'intro', 'goal', 'done'].forEach((f) => { ch[f] = tx('cap.' + i + '.' + f); });
    });
  }
  /* Tipo de evento que trae una extensión (por ejemplo, los de temporada). def como en datos.js EVENTOS;
     con temporada: '<clave>' no sale entre las ofertas normales. El nombre sale de TEXTOS 'ev.<clave>'
     (o de def.nombre si la extensión trae su propio texto, por ejemplo una temporada que manda el servidor). */
  function registrarTipoEvento(key, def) {
    if (!key || !def || D.EVENTOS[key]) return null; // nunca pisa un evento del juego base
    const t = Object.assign({ key, peso: 1, minRep: 0, clients: [def.cliente || key] }, def);
    if (typeof t.crew === 'string') t.crew = plantillaDe(t.crew);
    if (typeof t.crewReal === 'string') t.crewReal = plantillaDe(t.crewReal);
    if (!t.crewReal) t.crewReal = t.crew;
    EVENT_TYPES[key] = t;
    t.name = Object.prototype.hasOwnProperty.call(TEXTOS, 'ev.' + key) || !def.nombre ? tx('ev.' + key) : def.nombre;
    return t;
  }
  function plantillaDe(txt) {
    const o = {};
    String(txt).split(',').forEach((p) => { const m = p.trim().match(/^(\w+) (\d+)\/(\d+)$/); if (m) o[m[1]] = [Number(m[2]), Number(m[3])]; });
    return o;
  }
  function setTraductor(fn) { traductor = typeof fn === 'function' ? fn : null; aplicarTextos(); }

  const FIRST_NAMES = D.NOMBRES;
  const LAST_NAMES = D.APELLIDOS;
  const STARS_PAY = BALANCE.starsPay;
  const STARS_REP = BALANCE.starsRep;

  /* ---------- Historia (capítulos) ---------- */
  // character: quién habla en el capítulo (la pantalla dibuja su retrato)
  //   'ramiro' = Don Ramiro (mentor) · 'mega' = Germán Vélez, dueño de MegaVisión (rival)
  //   'marca' = Lucía Mena (gerente de marketing) · 'dirigente' = Don Aurelio (dirigente de club)
  // target: tipo de evento que pide el capítulo. offer: cada cuántos días llega una oferta
  //   "de la historia" de ese tipo (first = días hasta la primera, every = días entre ofertas).
  // Los textos están en datos.js (claves cap.N.title / intro / goal / done / prog).
  const good = (s, type) => (s.chapterStats && s.chapterStats.good[type]) || 0;
  const duelsWon = (s) => (s.chapterStats && s.chapterStats.duels) || 0;
  const earnedCh = (s) => (s.chapterStats && s.chapterStats.earned) || 0; // ganancia neta de eventos en el capítulo
  // Capítulo 5: un switcher de producción de calidad 4 o más (el ATOM 2 M/E o mejor, o una unidad móvil)
  const hasProSwitcher = (s) => s.equip.some((e) => CATALOG[e.type] && ((CATALOG[e.type].cat === 'switcher' && CATALOG[e.type].q >= 4) || (CATALOG[e.type].cat === 'vehicle' && /^ob/.test(CATALOG[e.type].subtipo))));
  const CHAPTERS = [
    {
      character: 'ramiro',
      check: (s) => s.stats.events >= 3,
      progress: (s) => tx('cap.0.prog', { n: Math.min(s.stats.events, 3) }),
      reward: 400,
    },
    {
      character: 'ramiro',
      check: (s) => countCat(s, 'cam') >= 2 && s.staff.length >= 4 && s.rep >= 15,
      progress: (s) => tx('cap.1.prog', { cams: Math.min(countCat(s, 'cam'), 2), staff: Math.min(s.staff.length - 1, 3), fama: Math.min(Math.floor(s.rep), 15) }),
      reward: 800,
    },
    {
      character: 'marca',
      target: 'lanzamiento',
      offer: { first: 3, every: 5 },
      check: (s) => good(s, 'lanzamiento') >= 2,
      progress: (s) => tx('cap.2.prog', { n: Math.min(good(s, 'lanzamiento'), 2) }),
      reward: 1500,
    },
    {
      character: 'mega',
      check: (s) => duelsWon(s) >= 3 && s.rep >= 40 && earnedCh(s) >= BALANCE.chapter4Earn,
      progress: (s) => tx('cap.3.prog', { duelos: Math.min(duelsWon(s), 3), fama: Math.min(Math.floor(s.rep), 40), dinero: money(clamp(earnedCh(s), 0, BALANCE.chapter4Earn)), meta: money(BALANCE.chapter4Earn) }),
      reward: 2000,
    },
    {
      character: 'dirigente',
      target: 'ligapro',
      offer: { first: 8, every: 12 },
      check: (s) => hasProSwitcher(s) && good(s, 'ligapro') >= 2,
      progress: (s) => tx('cap.4.prog', { sw: hasProSwitcher(s) ? '✅' : '❌', n: Math.min(good(s, 'ligapro'), 2) }),
      reward: 3000,
    },
    {
      character: 'ramiro',
      target: 'final',
      offer: { first: 18, every: 12 },
      check: (s) => (s.stats.best.final || 0) >= 5,
      progress: (s) => {
        const best = s.stats.best.final || 0;
        const offered = s.contracts.some((c) => c.type === 'final');
        const left = Math.max(0, (s.storyNext || 0) - s.day);
        const when = offered ? tx('cap.5.llego') : s.rep < EVENT_TYPES.final.minRep ? tx('cap.5.fama', { fama: Math.floor(s.rep), min: EVENT_TYPES.final.minRep })
          : left > 0 ? tx(left > 1 ? 'cap.5.dias' : 'cap.5.dia', { n: left }) : tx('cap.5.pronto');
        return tx('cap.5.prog', { best, when });
      },
      reward: 5000,
    },
  ];

  /* ---------- Ayudantes ---------- */
  function countCat(s, cat) { return s.equip.filter((e) => CATALOG[e.type] && CATALOG[e.type].cat === cat).length; }
  function nextId(s) { s.idc = (s.idc || 0) + 1; return s.idc; }
  /* Nombres que se muestran: el dueño y la cámara de Don Ramiro se arman con su clave (así cambian con el idioma,
     también en partidas viejas que guardaron el nombre en español). Para los parámetros de los textos se usa
     nm(p): el dueño va como { k } (tx lo traduce al armar el texto, también después en la pantalla). */
  function nombrePersona(p) { return p && p.owner ? tx('persona.duenio') : (p && p.name) || ''; }
  const nm = (p) => (p && p.owner ? { k: 'persona.duenio' } : (p && p.name) || '');
  const itemP = (type) => (Object.prototype.hasOwnProperty.call(TEXTOS, 'item.' + type + '.nombre') ? { k: 'item.' + type + '.nombre' } : (CATALOG[type] || {}).name || type);
  function equipName(e) { return e && e.starter ? tx('equipo.camara_ramiro') : e ? (e.nick || itemOf(e).name) : ''; }
  /* País de un contrato internacional: clave pais.<slug> (si existe) para traducirlo */
  const paisSlug = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const paisKey = (t) => { const k = 'pais.' + paisSlug(t); return Object.prototype.hasOwnProperty.call(TEXTOS, k) ? k : null; };
  function paisNombre(c) { const k = c && (c.paisK || paisKey(c.pais)); return k ? tx(k) : (c && c.pais) || ''; }
  const paisP = (c) => { const k = c && (c.paisK || paisKey(c.pais)); return k ? { k } : (c && c.pais) || ''; };
  function log(s, key, p) {
    s.log.unshift({ day: s.day, text: tx(key, p), k: key, p: p || null });
    if (s.log.length > 80) s.log.length = 80;
  }
  /* Avisos: cosas importantes que pasaron (para mostrar un resumen del día). También van al registro. */
  function aviso(s, tipo, key, p) {
    log(s, key, p);
    if (!Array.isArray(s.avisos)) s.avisos = [];
    s.avisos.push({ day: s.day, tipo, k: key, p: p || null, text: s.log[0].text });
    if (s.avisos.length > 40) s.avisos.splice(0, s.avisos.length - 40);
  }
  /* Devuelve los avisos pendientes y los borra */
  function takeAvisos(s) { const a = Array.isArray(s.avisos) ? s.avisos : []; s.avisos = []; return a; }
  /* Capítulos completados que la pantalla todavía no mostró (por evento, compra o contratación) */
  function takeChapterDone(s) { const a = Array.isArray(s.capCompletados) ? s.capCompletados : []; s.capCompletados = []; return a; }
  function staffName(s) { return pick(s, FIRST_NAMES) + ' ' + pick(s, LAST_NAMES); }
  function itemOf(e) { return CATALOG[e.type] || CATALOG.cam_basic; }
  function repairCost(e) {
    const it = itemOf(e);
    const f = typeof it.mant === 'number' ? BALANCE.transporte.repairFactor : BALANCE.repairFactor;
    // repairBase: los de Edición Exclusiva se reparan más barato que lo que cuestan
    return it.alquiler ? 0 : Math.round((typeof it.repairBase === 'number' ? it.repairBase : it.price) * f * (100 - e.condition) / 100);
  }
  function sellPrice(e) {
    const it = itemOf(e);
    if (it.alquiler) return Math.round(it.price * BALANCE.rentalRefund);
    return Math.round(it.price * BALANCE.sellFactor * e.condition / 100) + valorMejoras(e);
  }
  const owned = (s) => s.equip.filter((e) => !itemOf(e).alquiler);

  /* Gastos fijos de cada día: local, personal (aunque no haya evento) y equipos.
     Cuanto más grande la productora, más cuesta mantenerla. Los alquileres por evento no cuentan. */
  // Vehículos de la flota con mantenimiento propio (mant por día): no pagan el 0,2% de seguro de equipos
  const conMant = (e) => typeof itemOf(e).mant === 'number';
  // valor: lo que vale para el seguro (Edición Exclusiva: el del mejor equipo normal de su categoría, no su precio en dinero del juego)
  // e.regalo: equipo regalado (día 7 del premio diario): no paga seguro ni mantenimiento, no ocupa cupo y no se vende (js/premium.js)
  const equipValueOf = (s) => owned(s).filter((e) => !conMant(e) && !e.regalo).reduce((a, e) => a + (typeof itemOf(e).valor === 'number' ? itemOf(e).valor : itemOf(e).price), 0);
  function vehiclesDaily(s) { return owned(s).filter((e) => conMant(e) && !e.regalo).reduce((a, e) => a + itemOf(e).mant, 0); }
  /* Publicidad de la flota rotulada: cuánto más pagan los clientes (0 a 0,06) */
  function publicidadFlota(s) {
    const P = BALANCE.transporte.publicidad;
    if (!s || !Array.isArray(s.equip)) return 0;
    const v = owned(s).filter(conMant).reduce((a, e) => a + (itemOf(e).subtipo === 'sedan' ? P.sedan : P.porVehiculo), 0);
    return Math.min(P.max, Math.round(v * 1000) / 1000);
  }
  function dailyCost(s) {
    const d = BALANCE.daily;
    const hired = s.staff.filter((p) => !p.owner);
    const payroll = hired.reduce((a, p) => a + p.wage, 0) * d.payrollShare;
    return Math.round((rentFor(s) + d.perStaff * hired.length + equipValueOf(s) * d.equipShare + vehiclesDaily(s) + payroll) * extMult(s, 'multGastos')) + extSuma(s, 'gastoFijo');
  }
  function rentTier(s) {
    const size = s.staff.length + owned(s).length;
    return BALANCE.daily.rent.reduce((r, t) => (size >= t[0] ? t : r), BALANCE.daily.rent[0]);
  }
  function rentFor(s) { return rentTier(s)[1]; }
  /* El local de la productora: un solo nombre para toda la pantalla (dibujo y gastos) */
  function venue(s) {
    const t = rentTier(s);
    return { key: t[2], name: tx(t[2]), rent: t[1], size: s.staff.length + owned(s).length, nivel: BALANCE.daily.rent.indexOf(t) };
  }
  function venueName(s) { return venue(s).name; }
  /* Detalle de los gastos diarios (para mostrar en pantalla) */
  function dailyCostBreakdown(s) {
    const d = BALANCE.daily;
    const hired = s.staff.filter((p) => !p.owner);
    const tier = rentTier(s);
    const all = d.rent;
    const next = all[all.indexOf(tier) + 1] || null;
    const size = s.staff.length + owned(s).length;
    const out = {
      place: tx(tier[2]), placeKey: tier[2], rent: tier[1], size,
      nextPlace: next ? tx(next[2]) : null, nextAt: next ? next[0] : null, nextRent: next ? next[1] : null,
      staff: d.perStaff * hired.length,
      payroll: Math.round(hired.reduce((a, p) => a + p.wage, 0) * d.payrollShare),
      equip: Math.round(equipValueOf(s) * d.equipShare),
      vehiculos: Math.round(vehiclesDaily(s)), // mantenimiento, seguro y matrícula de la flota
    };
    out.total = dailyCost(s);
    out.fijoExt = extSuma(s, 'gastoFijo');
    const fx = extMult(s, 'multGastos');
    if (fx !== 1) { const base = out.total - out.fijoExt; out.ext = { mult: r2(fx), monto: base - Math.round(base / fx) }; } // lo que suman o ahorran las extensiones
    return out;
  }
  /* Sueldo de una persona en un evento (cobra más en eventos grandes) */
  function eventWage(p, diff) {
    return Math.round(p.wage * (1 + BALANCE.wage.perDiff * Math.max(0, diff - 1)));
  }
  /* Sueldo base de alguien nuevo según rol, nivel y habilidad */
  function baseWage(role, tier, skill) {
    const r = ROLES[normRole(role)] || ROLES.camarografo;
    const t = TIERS[tier] || TIERS.junior;
    return Math.round(t.base * r.wageMul + (skill - 1) * BALANCE.wage.perSkill);
  }

  /* Cuánto paga un cliente según tu fama y el tamaño del evento:
     con poca fama (menos de la inicial) pagan menos; los eventos grandes pagan más por punto de dificultad */
  function payFactor(s, diff) {
    const P = BALANCE.pay;
    const rep = Math.min(s.rep || 0, BALANCE.famaPlena);
    const f = rep >= P.repFull ? 1 + (rep - P.repFull) / P.repBonus : P.repMin + (1 - P.repMin) * rep / P.repFull;
    return f * (1 + P.perDiff * Math.max(0, (diff || 1) - 1)) * (badStreak(s) ? BALANCE.trust.payMul : 1)
      * (1 + BALANCE.transporte.cotiza + publicidadFlota(s));
  }
  /* Tus últimos eventos salieron casi todos con 1 estrella: los clientes desconfían */
  function badStreak(s) {
    const T = BALANCE.trust, r = s.recentStars;
    if (!Array.isArray(r) || r.length < T.last || (s.stats && s.stats.events) < T.minEvents) return false;
    return r.reduce((a, b) => a + b, 0) / r.length < T.badAvg;
  }
  /* Parte del pago que cobras según las estrellas (los eventos grandes mal hechos casi no se cobran) */
  function payMult(c, stars, s) {
    const m = (c.diff >= BALANCE.bigFrom ? BALANCE.starsPayBig : STARS_PAY)[clamp(stars, 0, 5)];
    // Mientras aprendes (primeros eventos), un evento chico con 1 estrella todavía se cobra un poco más
    if (stars === 1 && s && s.stats && s.stats.events < BALANCE.learn.events && c.diff < BALANCE.bigFrom) return Math.max(m, BALANCE.learn.pay1);
    return m;
  }

  /* Calidad que promete MegaVisión en un contrato disputado (sube con el capítulo y la dificultad) */
  function rivalQualityFor(s, c) {
    const r = BALANCE.rival.quality;
    const ch = s.storyDone ? CHAPTERS.length - 1 : s.chapter;
    return clamp(Math.round(r.base + r.perChapter * ch + r.perDiff * c.diff + (s.storyDone ? r.libre || 0 : 0) + randInt(s, r.spread[0], r.spread[1])), r.min, r.max);
  }
  function inTutorial(s) { return s.stats.events < BALANCE.tutorialEvents; }

  /* ---------- Juego nuevo ---------- */
  function newGame(seed) {
    armando++;
    try { return newGame0(seed); } finally { armando--; }
  }
  function newGame0(seed) {
    const s = {
      v: SAVE_VERSION,
      seed: (seed === undefined ? Date.now() : seed) | 0,
      idc: 0,
      day: 1,
      money: BALANCE.start.money,
      rep: BALANCE.start.rep,
      chapter: 0,
      chapterSeen: -1,
      storyDone: false,
      gameOver: false,
      staff: [],
      candidates: [],
      equip: [],
      stock: { cable: 1, battery: 0 },
      contracts: [],
      currentEvent: null,
      lastResult: null,
      daily: { redes: 0, anuncio: 0 },
      stats: { events: 0, fiveStars: 0, earned: 0, best: {}, good: {}, duels: { won: 0, lost: 0 }, intl: 0 },
      storyNext: 0, // día en que llega la próxima oferta de la historia (si el capítulo tiene target)
      chapterStats: { good: {}, duels: 0 }, // avance dentro del capítulo actual
      pending: [], // cobros que llegan después: { day, amount, client }
      avisos: [], // cosas importantes que pasaron (Game.takeAvisos)
      capCompletados: [], // capítulos completados que falta mostrar (Game.takeChapterDone)
      lastWorkDay: 1, // último día con evento (para el desgaste de fama)
      hoy: { dia: 1, n: 0, pagos: 0, ganancia: 0, eventos: [] }, // turnos de hoy (varios eventos por día)
      resumenDia: null, // resumen del último día cerrado (Game.takeResumenDia)
      intlNext: 0, // día de la próxima oferta internacional (0 = todavía no se programa)
      movilNext: 0, // lo mismo para los viajes a otro país con tu unidad móvil
      log: [],
    };
    s.staff.push({ id: nextId(s), name: tx('persona.duenio'), role: 'camarografo', tier: 'semi_senior', skill: 2, wage: 0, morale: 100, events: 0,
      eventos_nacionales: 0, eventos_internacionales: 0, owner: true });
    s.equip.push({ id: nextId(s), type: 'cam_basic', condition: 75, nick: tx('equipo.camara_ramiro'), starter: true });
    // Las 3 primeras ofertas son fáciles: sin transmisión por internet
    ['misa', 'boda', 'misa'].forEach((k) => { const c = addContract(s, k); c.stream = false; c.outdoor = false; c.cams = 1; c.daysLeft = 4; });
    refreshCandidates(s);
    log(s, 'log.inicio');
    armando--;
    try { migrarExt(s); } finally { armando++; }
    return s;
  }

  /* ---------- Clientes / contratos ---------- */
  function availableTypes(s) {
    const ch = !s.storyDone && CHAPTERS[s.chapter];
    return Object.keys(EVENT_TYPES).filter((k) => {
      const t = EVENT_TYPES[k];
      if (t.soloInternacional) return false;
      if (t.temporada) return false; // los eventos de temporada solo llegan por su extensión
      if (t.minRep > s.rep) return false;
      if (!s.storyDone && t.minChapter && s.chapter < t.minChapter) return false;
      // El evento que pide el capítulo solo llega como oferta de la historia
      if (ch && ch.target === k) return false;
      return true;
    });
  }

  // La rival pelea contratos desde el capítulo 4 (y en modo libre)
  function rivalActive(s) { return s.storyDone || s.chapter >= BALANCE.rival.fromChapter; }

  function addContract(s, typeKey, payBoost, opts) {
    opts = opts || {};
    if (s.contracts.length >= BALANCE.maxContracts) return null;
    const types = availableTypes(s);
    if (!typeKey) {
      // Un poco más de probabilidad de los eventos más grandes que ya desbloqueaste (las finales y LigaPrima son raras: ver peso)
      const weights = types.map((k, i) => (1 + i * 0.4) * (EVENT_TYPES[k].peso || 1));
      const total = weights.reduce((a, b) => a + b, 0);
      let r = rnd(s) * total;
      typeKey = types[types.length - 1];
      for (let i = 0; i < types.length; i++) { r -= weights[i]; if (r <= 0) { typeKey = types[i]; break; } }
    }
    const t = EVENT_TYPES[typeKey];
    const c = {
      id: nextId(s),
      type: typeKey,
      client: pick(s, t.clients),
      cams: randInt(s, t.cams[0], t.cams[1]),
      audio: t.audio,
      stream: chance(s, t.stream),
      outdoor: chance(s, t.outdoor),
      diff: t.diff,
      pay: Math.round(randInt(s, t.pay[0], t.pay[1]) * payFactor(s, t.diff) * (payBoost || 1) / 10) * 10,
      daysLeft: randInt(s, 2, 4),
      rival: false, // true = "disputado": MegaVisión también lo quiere
      story: !!opts.story, // true = oferta de la historia (la pide el capítulo)
    };
    if (c.story) c.daysLeft = randInt(s, 4, 5);
    if (opts.especial) Object.assign(c, opts.especial); // campos extra de una extensión (temporada, etc.)
    const fp = extMult(s, 'multPago', c);
    if (fp !== 1) c.pay = Math.round(c.pay * fp / 10) * 10;
    // Disputado: MegaVisión también lo quiere, así que el cliente exige más (dificultad +1) y paga más
    const R = BALANCE.rival;
    const pc = !s.storyDone && s.chapter === R.fromChapter ? R.contestedChapter : R.contestedChance;
    if (!c.story && !opts.noRival && t.diff >= 2 && rivalActive(s) && (opts.rival || chance(s, pc))) {
      c.rival = true;
      c.diff = Math.min(5, c.diff + R.diffBoost);
      c.pay = Math.round(c.pay * R.payBoost / 10) * 10;
      c.rivalQuality = rivalQualityFor(s, c); // la calidad que tienes que superar
    }
    s.contracts.push(c);
    return c;
  }

  /* Oferta especial que pide el capítulo actual (llega cada cierto tiempo) */
  function storyOffer(s) {
    const ch = CHAPTERS[s.chapter];
    if (s.storyDone || !ch || !ch.target || !ch.offer) return;
    if (s.day < (s.storyNext || 0)) return;
    if (EVENT_TYPES[ch.target].minRep > s.rep) return;
    if (s.contracts.some((c) => c.type === ch.target && c.story)) return;
    if (s.contracts.length >= BALANCE.maxContracts) {
      // Hace espacio quitando la oferta normal que vence primero
      const normal = s.contracts.filter((c) => !c.story && !c.internacional).sort((a, b) => a.daysLeft - b.daysLeft)[0];
      if (!normal) return;
      s.contracts = s.contracts.filter((c) => c !== normal);
    }
    const c = addContract(s, ch.target, 1, { story: true });
    if (!c) return;
    s.storyNext = s.day + ch.offer.every;
    log(s, 'historia.llamada.' + ch.target, { cliente: c.client });
  }

  /* ---------- Contratos internacionales ---------- */
  // ¿Ya te pueden llamar de otro país? Desde el capítulo 4 o, antes, con mucha fama
  function intlAbierto(s) { return !!s.storyDone || s.chapter >= BALANCE.intl.fromChapter || s.rep >= BALANCE.intl.fama; }
  function intlEligible(s, movil) {
    const ch = s.storyDone ? CHAPTERS.length : s.chapter;
    return Object.keys(INTL_KINDS).filter((k) => {
      const K = INTL_KINDS[k];
      if (!!K.movil !== !!movil) return false;
      if (K.storyDone && !s.storyDone) return false;
      return s.rep >= K.minRep && (ch >= K.fromChapter || s.rep >= Math.max(BALANCE.intl.fama, K.minRep + BALANCE.intl.famaExtra));
    });
  }
  // Unidades móviles tuyas que pueden viajar (ni alquiladas ni en el taller)
  const puedeViajar = (e) => !!e && !!CATALOG[e.type] && itemOf(e).cat === 'vehicle' && /^ob/.test(itemOf(e).subtipo) && !itemOf(e).alquiler && e.condition >= BALANCE.transporte.taller;
  const movilesViaje = (s) => (s.equip || []).filter(puedeViajar);
  // Hace espacio quitando la oferta normal que vence primero (nunca de la historia, internacionales, Temporada 2 ni de temporada)
  function espacioOferta(s) {
    if (s.contracts.length < BALANCE.maxContracts) return true;
    const normal = s.contracts.filter((c) => !c.story && !c.internacional && !c.saga2 && !c.temporada).sort((a, b) => a.daysLeft - b.daysLeft)[0];
    if (!normal) return false;
    s.contracts = s.contracts.filter((c) => c !== normal);
    return true;
  }
  /* Lo que cuesta un viaje con tu móvil para ese personal y esos equipos:
     { km (solo ida), ida (días), dias (ida + evento + vuelta), personas, vehiculos, combustible, hotel, comida, aduana, bus, flete, total } */
  function costoViaje(s, c, staffIds, equipIds) {
    const V = BALANCE.viajeMovil, km = c.kmViaje, ida = Math.max(1, Math.ceil(km / V.kmDia)), dias = ida * 2 + 1;
    const personas = staffOf(s, staffIds).length;
    const eq = equipOf(s, equipIds);
    const vs = eq.filter(esVehiculoFlota).map((e) => flotaDe(itemOf(e)));
    const asientos = vs.reduce((a, f) => a + f.asientos, 0), carga = vs.reduce((a, f) => a + f.carga, 0);
    const bultos = eq.reduce((a, e) => a + (vaMontado(s, e, equipIds) ? 0 : bultosDe(itemOf(e))), 0);
    const sobra = Math.max(0, bultos - carga);
    const o = { km, ida, dias, personas, vehiculos: vs.length,
      combustible: Math.round(vs.reduce((a, f) => a + f.km + V.peajeKm, 0) * km * 2),
      hotel: personas * V.hotel * (dias - 1), comida: personas * V.comida * dias,
      aduana: V.aduana * vs.length,
      bus: Math.round(Math.max(0, personas - asientos) * V.busKm * km * 2),
      flete: Math.round(Math.ceil(sobra / BALANCE.transporte.app.carga.carga) * V.fleteKm * km * 2) };
    o.total = o.combustible + o.hotel + o.comida + o.aduana + o.bus + o.flete;
    return o;
  }
  function addIntlContract(s, kindKey) {
    if (s.contracts.length >= BALANCE.maxContracts) return null;
    const keys = Array.isArray(kindKey) ? kindKey : kindKey ? [kindKey] : intlEligible(s);
    if (!keys.length) return null;
    if (!kindKey || Array.isArray(kindKey)) {
      const ws = keys.map((k) => INTL_KINDS[k].peso);
      let r = rnd(s) * ws.reduce((a, b) => a + b, 0);
      kindKey = keys[keys.length - 1];
      for (let i = 0; i < keys.length; i++) { r -= ws[i]; if (r <= 0) { kindKey = keys[i]; break; } }
    }
    const K = INTL_KINDS[kindKey];
    const t = EVENT_TYPES[K.type];
    const ref = EVENT_TYPES[K.ref];
    const opt = pick(s, K.clientes);
    const c = {
      id: nextId(s),
      type: K.type,
      client: opt[0],
      pais: opt[1],
      paisK: paisKey(opt[1]) || undefined,
      cams: randInt(s, t.cams[0], t.cams[1]),
      audio: t.audio,
      stream: true,
      outdoor: chance(s, t.outdoor),
      diff: Math.min(5, t.diff + (K.diffBoost || 0)),
      pay: Math.round(randInt(s, ref.pay[0], ref.pay[1]) * K.mult * payFactor(s, ref.diff) / 10) * 10,
      daysLeft: BALANCE.intl.daysLeft,
      rival: false,
      story: false,
      internacional: true,
      kind: kindKey,
      mult: K.mult,
      travelDays: K.travelDays,
      repRisk: K.repRisk,
      payLaterShare: K.payLater || 0,
    };
    if (K.movil) {
      const V = BALANCE.viajeMovil;
      Object.assign(c, { movilViaje: true, ciudad: opt[2], kmViaje: opt[3], daysLeft: V.daysLeft });
      c.travelDays = Math.max(1, Math.ceil(c.kmViaje / V.kmDia)) * 2;
      c.mult = Math.round((c.travelDays + 1) * V.porDia * K.mult * 10) / 10;
      c.pay = Math.round(c.pay / K.mult * c.mult / 10) * 10;
    }
    const fpi = extMult(s, 'multPago', c);
    if (fpi !== 1) c.pay = Math.round(c.pay * fpi / 10) * 10;
    c.travelCost = Math.round(c.pay * (K.travelShare || 0) / 10) * 10;
    c.requisitos = requisitosInternacional(s, c, s.staff.map((p) => p.id), s.equip.map((e) => e.id));
    s.contracts.push(c);
    if (K.movil) {
      // El adelanto del cliente: el viaje con el equipo recomendado (con margen) y tus gastos fijos mientras estás fuera
      const lo = suggestLoadout(s, c.id);
      c.travelCost = costoViaje(s, c, lo.staffIds, lo.equipIds).total;
      c.anticipo = Math.ceil((c.travelCost * BALANCE.viajeMovil.margen + dailyCost(s) * c.travelDays) / 50) * 50;
      aviso(s, 'internacional', 'log.movil_oferta', { cliente: c.client, ciudad: c.ciudad, pais: paisP(c), monto: money(c.pay), dias: c.travelDays + 1 });
      return c;
    }
    aviso(s, 'internacional', 'log.intl_oferta', { cliente: c.client, pais: paisP(c), monto: money(c.pay) });
    return c;
  }
  // Dos relojes: los internacionales de siempre (intlNext) y los viajes con tu móvil (movilNext, solo si tienes una)
  function intlTick(s) {
    if (!intlAbierto(s)) return;
    const reloj = (campo, B, movil) => {
      // Sin fecha, o una fecha de antes (cuando tardaban hasta 30 días): se pone una cercana
      if (!s[campo] || s[campo] > s.day + B.every[1]) { s[campo] = s.day + randInt(s, B.first[0], B.first[1]); return; }
      if (s.day < s[campo] || s.contracts.some((c) => c.internacional && !!c.movilViaje === movil)) return;
      const keys = intlEligible(s, movil);
      // Con la lista llena (7 ofertas) antes no entraba nunca: ahora le deja el lugar una oferta normal
      if (!keys.length || !espacioOferta(s)) return;
      if (addIntlContract(s, keys)) s[campo] = s.day + randInt(s, B.every[0], B.every[1]);
    };
    reloj('intlNext', BALANCE.intl, false);
    if (movilesViaje(s).length) reloj('movilNext', BALANCE.viajeMovil, true);
  }
  /* Para la pantalla de Clientes: { abierto, fama (la que lo abre antes del capítulo 4), oferta, dias (para la próxima; null si
     todavía no hay fecha), movil: { tienes, taller, oferta, dias } } */
  function estadoIntl(s) {
    const hay = (m) => s.contracts.some((c) => c.internacional && !!c.movilViaje === m);
    const dias = (campo, B, m) => (hay(m) || !intlEligible(s, m).length ? null : !s[campo] || s[campo] > s.day + B.every[1] ? B.first[1] + 1 : Math.max(1, s[campo] - s.day));
    const mias = (s.equip || []).filter((e) => CATALOG[e.type] && itemOf(e).cat === 'vehicle' && /^ob/.test(itemOf(e).subtipo));
    return { abierto: intlAbierto(s), fama: BALANCE.intl.fama, oferta: hay(false), dias: dias('intlNext', BALANCE.intl, false),
      movil: { tienes: mias.length > 0, taller: mias.length > 0 && !movilesViaje(s).length, oferta: hay(true), dias: dias('movilNext', BALANCE.viajeMovil, true) } };
  }

  /* Requisitos de un contrato internacional con ese personal y esos equipos */
  function requisitosInternacional(s, c, staffIds, equipIds) {
    const K = c && INTL_KINDS[c.kind];
    if (!K) return [];
    const staff = s.staff.filter((p) => (staffIds || []).includes(p.id));
    const equip = conDentro(s, s.equip.filter((e) => (equipIds || []).includes(e.id)), staff);
    const ctx = { s, c, staff, equip };
    return K.requisitos.map((key) => {
      const R = REQUISITOS[key];
      const p = R.params ? R.params(K) : null;
      return { key, texto: tx('req.' + key, p), ok: !!R.ok(ctx, K), obligatorio: !!R.obligatorio };
    });
  }
  const isIntlExp = (p) => p.tier === 'internacional' || (p.eventos_internacionales || 0) > 0;
  const eqOf = (ctx, f) => ctx.equip.filter((e) => CATALOG[e.type] && f(CATALOG[e.type], e));
  const REQUISITOS = {
    dir_intl: { obligatorio: true, ok: (x) => x.staff.some((p) => normRole(p.role) === 'director' && isIntlExp(p)) },
    equipo_intl: { obligatorio: true, params: (K) => ({ n: K.intlExtra }),
      ok: (x, K) => x.staff.filter((p) => normRole(p.role) !== 'director' && isIntlExp(p)).length >= K.intlExtra },
    senior3: { ok: (x) => x.staff.filter((p) => tierOf(p).orden >= 2).length >= 3 },
    hombro4k: { ok: (x) => eqOf(x, (it) => it.cat === 'cam' && it.q >= 4).length >= 2 },
    cams4k: { ok: (x) => eqOf(x, (it) => it.cat === 'cam' && it.q >= 4).length >= 3 },
    cams3: { ok: (x) => eqOf(x, (it) => it.cat === 'cam' && it.q >= 3).length >= 3 },
    sistema3: { ok: (x) => eqOf(x, (it) => it.cat === 'cam' && CLASE[it.subtipo] === 'sistema').length >= 3 },
    box2: { ok: (x) => eqOf(x, (it) => it.cat === 'lens' && it.subtipo === 'lente_box').length >= 2 },
    replay5: { ok: (x) => eqOf(x, (it) => it.cat === 'replay' && it.q >= 5).length >= 1 },
    movil_propia: { obligatorio: true, ok: (x) => x.equip.some(puedeViajar) },
    ob: { ok: (x) => eqOf(x, (it) => (it.cat === 'vehicle' && /^ob/.test(it.subtipo)) || it.subtipo === 'ob_alquiler').length >= 1 },
    generador: { ok: (x) => eqOf(x, (it) => it.subtipo === 'generador_diesel').length >= 1 },
    enlace: { ok: (x) => eqOf(x, (it) => (it.cat === 'encoder' && it.q >= 5) || it.subtipo === 'satelite').length >= 1 },
    satelite: { ok: (x) => eqOf(x, (it) => it.subtipo === 'satelite').length >= 1 },
    diadema: { ok: (x) => eqOf(x, (it) => it.subtipo === 'diadema_comentarista').length >= 1 },
    grua: { ok: (x) => eqOf(x, (it) => it.subtipo === 'grua' || it.subtipo === 'jib').length >= 1 },
    ptz: { ok: (x) => eqOf(x, (it) => CLASE[it.subtipo] === 'ptz').length >= 1 },
    encoder2: { ok: (x) => eqOf(x, (it) => it.cat === 'encoder').length >= 2 },
    graficos: { ok: (x) => eqOf(x, (it) => it.cat === 'graphics').length >= 1 && x.staff.some((p) => normRole(p.role) === 'operador_graficos') },
    intercom: { ok: (x) => eqOf(x, (it) => (it.cat === 'intercom' && it.subtipo !== 'radio') || (it.cat === 'vehicle' && /^ob/.test(it.subtipo))).length >= 1 },
    maletas: { ok: (x) => eqOf(x, (it) => it.cat === 'case').length >= 1 },
    bonding: { ok: (x) => eqOf(x, (it) => it.cat === 'encoder' && /bonding/.test(it.subtipo)).length >= 1 },
    iso: { ok: (x) => eqOf(x, (it) => it.cat === 'switcher' && it.q >= 2).length >= 1 },
  };

  /* Acciones para conseguir clientes */
  function marketing(s, kind) {
    if (s.currentEvent || s.gameOver) return { ok: false, msg: tx('msg.ahora_no') };
    if (kind === 'redes') {
      if (s.daily.redes >= 1) return { ok: false, msg: tx('msg.redes_hoy') };
      if (s.money < 40) return { ok: false, msg: tx('msg.no_tienes', { monto: money(40) }) };
      if (s.contracts.length >= BALANCE.maxContracts) return { ok: false, msg: tx('msg.muchas_ofertas') };
      s.money -= 40; s.daily.redes++;
      const c = addContract(s);
      log(s, 'log.redes', { cliente: c.client });
      return { ok: true, msg: tx('msg.redes', { cliente: c.client }) };
    }
    if (kind === 'anuncio') {
      if (s.daily.anuncio >= 1) return { ok: false, msg: tx('msg.anuncio_hoy') };
      if (s.money < 200) return { ok: false, msg: tx('msg.no_tienes', { monto: money(200) }) };
      if (s.contracts.length >= 6) return { ok: false, msg: tx('msg.muchas_ofertas') };
      s.money -= 200; s.daily.anuncio++;
      addContract(s, null, 1.15); addContract(s, null, 1.15);
      log(s, 'log.anuncio');
      return { ok: true, msg: tx('msg.anuncio') };
    }
    if (kind === 'visitar') {
      if (s.contracts.length >= 6) return { ok: false, msg: tx('msg.muchas_ofertas') };
      log(s, 'log.visitar');
      nextDay(s);
      addContract(s); addContract(s);
      return { ok: true, msg: tx('msg.visitar') };
    }
    return { ok: false, msg: tx('msg.desconocida') };
  }

  /* ---------- Personal ---------- */
  function rollTier(s) {
    const H = BALANCE.hiring;
    const rep = Math.min(s.rep, BALANCE.famaPlena);
    const pIntl = rep >= H.intlFrom ? H.intlBase + (rep - H.intlFrom) * H.intlPerRep : 0;
    const pSenior = rep >= H.seniorFrom ? (rep - H.seniorFrom) * H.seniorPerRep : 0;
    const pSemi = H.semiBase + rep * H.semiPerRep;
    const r = rnd(s);
    if (r < pIntl) return 'internacional';
    if (r < pIntl + pSenior) return 'senior';
    if (r < pIntl + pSenior + pSemi) return 'semi_senior';
    return 'junior';
  }
  function makeCandidate(s, role) {
    const tier = rollTier(s);
    const T = TIERS[tier];
    const skill = randInt(s, T.skill[0], T.skill[1]);
    return {
      id: nextId(s),
      name: staffName(s),
      role,
      tier,
      skill,
      wage: baseWage(role, tier, skill) + randInt(s, 0, BALANCE.wage.random),
      morale: 80,
      events: 0,
      eventos_nacionales: 0,
      eventos_internacionales: tier === 'internacional' ? randInt(s, 3, 12) : 0,
    };
  }
  // Los roles especializados aparecen cuando la productora ya tiene algo de fama
  function candidateRoles(s) {
    return D.ROLES_DATA.filter((r) => s.rep >= (r.fama || 0)).map((r) => [r.key, r.peso || 1]);
  }
  function refreshCandidates(s, wantRole) {
    s.candidates = [];
    const pool = candidateRoles(s);
    const tot = pool.reduce((a, b) => a + b[1], 0);
    for (let i = 0; i < BALANCE.candidates; i++) {
      let role;
      if (wantRole && i < 2) role = wantRole;
      else if (i === 0) role = 'camarografo';
      else {
        let r = rnd(s) * tot;
        role = pool[pool.length - 1][0];
        for (const [k, w] of pool) { r -= w; if (r <= 0) { role = k; break; } }
      }
      s.candidates.push(makeCandidate(s, role));
    }
  }

  function hire(s, candId) {
    const i = s.candidates.findIndex((c) => c.id === candId);
    if (i < 0) return { ok: false, msg: tx('msg.ya_no_esta') };
    const c = s.candidates[i];
    const fee = c.wage * BALANCE.wage.hireFeeDays;
    if (s.staff.length >= maxStaff(s)) return { ok: false, msg: tx('msg.oficina_llena', { n: maxStaff(s) }) };
    if (s.money < fee) return { ok: false, msg: tx('msg.necesitas_contratar', { monto: money(fee) }) };
    s.money -= fee;
    s.candidates.splice(i, 1);
    s.staff.push(c);
    log(s, 'log.contrataste', { nombre: c.name, rol: { k: 'rol.' + normRole(c.role) + '.nombre' }, nivel: { k: 'nivel.' + (c.tier || 'junior') }, monto: money(fee) });
    const chapterDone = checkChapter(s);
    return { ok: true, msg: tx('msg.se_unio', { nombre: nm(c) }), chapterDone };
  }

  function fire(s, staffId) {
    const i = s.staff.findIndex((p) => p.id === staffId);
    if (i < 0 || s.staff[i].owner) return { ok: false, msg: tx('msg.no_se_puede') };
    const p = s.staff[i];
    s.staff.splice(i, 1);
    log(s, 'log.despediste', { nombre: nm(p) });
    return { ok: true, msg: tx('msg.despediste', { nombre: nm(p) }) };
  }

  function searchStaff(s, role) {
    if (s.money < 30) return { ok: false, msg: tx('msg.vacante_plata') };
    s.money -= 30;
    refreshCandidates(s, role && ROLES[normRole(role)] ? normRole(role) : null);
    return { ok: true, msg: tx('msg.candidatos') };
  }

  /* ---------- Personal internacional (capacitación y búsqueda) ---------- */
  // Desde el capítulo 4 (o si ya te llegó una oferta internacional)
  function intlPersonalDisponible(s) {
    return !!(intlAbierto(s) || (s.contracts || []).some((c) => c.internacional));
  }
  const round10 = (x) => Math.round(x / 10) * 10;
  function cursoIntlCosto(p) {
    const r = ROLES[normRole(p.role)] || ROLES.camarografo;
    const P = BALANCE.intlPersonal;
    return round10(TIERS.internacional.base * r.wageMul * P.cursoFactor * ((p.tier || 'junior') === 'semi_senior' ? P.cursoSemi : 1));
  }
  // ¿Puede hacer el curso? { ok, motivo (clave de texto) }
  function puedeCursoIntl(s, p) {
    if (!p) return { ok: false, motivo: 'msg.ya_no_esta' };
    if (isIntlExp(p)) return { ok: false, motivo: 'msg.curso_ya' };
    if (!intlPersonalDisponible(s)) return { ok: false, motivo: 'msg.curso_cap4' };
    if (tierOf(p).orden < 1) return { ok: false, motivo: 'msg.curso_junior' };
    return { ok: true };
  }
  // Da la experiencia internacional del curso (también la usa la entrega con créditos, js/premium.js)
  function darCursoIntl(s, p) {
    p.eventos_internacionales = Math.max(1, p.eventos_internacionales || 0);
    p.cursoIntl = true;
    s.contracts.forEach((c) => { if (c.internacional) c.requisitos = requisitosInternacional(s, c, s.staff.map((x) => x.id), s.equip.map((e) => e.id)); });
  }
  function cursoIntl(s, staffId) {
    if (s.currentEvent || s.gameOver) return { ok: false, msg: tx('msg.ahora_no') };
    const p = s.staff.find((x) => x.id === staffId);
    const v = puedeCursoIntl(s, p);
    if (!v.ok) return { ok: false, msg: tx(v.motivo, { nombre: nm(p) }) };
    const costo = cursoIntlCosto(p);
    if (s.money < costo) return { ok: false, msg: tx('msg.falta_dinero', { monto: money(costo) }) };
    s.money -= costo;
    darCursoIntl(s, p);
    log(s, 'log.curso_intl', { nombre: nm(p), monto: money(costo) });
    return { ok: true, msg: tx('msg.curso_listo', { nombre: nm(p) }) };
  }
  // Candidato con experiencia internacional (al menos Semi-senior, 1 o 2 eventos afuera; con mucha fama puede ser Internacional)
  function makeCandidateIntl(s, role) {
    const c = makeCandidate(s, role);
    if (c.tier === 'junior') {
      c.tier = 'semi_senior';
      c.skill = randInt(s, TIERS.semi_senior.skill[0], TIERS.semi_senior.skill[1]);
      c.wage = baseWage(role, c.tier, c.skill) + randInt(s, 0, BALANCE.wage.random);
    }
    if (!c.eventos_internacionales) c.eventos_internacionales = randInt(s, 1, 2);
    c.wage = Math.round(c.wage * (1 + BALANCE.intlPersonal.wageExtra));
    return c;
  }
  function searchStaffIntl(s, role) {
    if (s.currentEvent || s.gameOver) return { ok: false, msg: tx('msg.ahora_no') };
    if (!intlPersonalDisponible(s)) return { ok: false, msg: tx('msg.curso_cap4') };
    const r = role && ROLES[normRole(role)] ? normRole(role) : 'director';
    const costo = BALANCE.intlPersonal.buscar;
    if (s.money < costo) return { ok: false, msg: tx('msg.falta_dinero', { monto: money(costo) }) };
    s.money -= costo;
    refreshCandidates(s, r);
    const c = makeCandidateIntl(s, r);
    s.candidates[0] = c;
    log(s, 'log.busca_intl', { rol: { k: 'rol.' + r + '.nombre' }, monto: money(costo) });
    return { ok: true, msg: tx('msg.busca_intl', { nombre: c.name }), candidato: c.id };
  }
  /* Qué hacer cuando un contrato internacional pide experiencia internacional y no la tienes (nunca un callejón sin salida):
     [{ key: 'dir_intl'|'equipo_intl', falta (personas), rol (para buscar), curso: [{ id, costo }] (los que pueden hacer el
       curso, el más barato primero), cand: [ids de candidatos con experiencia internacional], juniors: [ids que primero
       deben subir a Semi-senior], buscar (costo) }] — vacío si ya cumples. Con todo tu personal. */
  function ayudaIntl(s, c) {
    const K = c && c.internacional && INTL_KINDS[c.kind];
    if (!K) return [];
    const out = [];
    const esDir = (p) => normRole(p.role) === 'director';
    const armar = (key, falta, rol, filtro) => {
      const sin = s.staff.filter((p) => filtro(p) && !isIntlExp(p));
      out.push({ key, falta, rol,
        curso: sin.filter((p) => tierOf(p).orden >= 1).map((p) => ({ id: p.id, costo: cursoIntlCosto(p) })).sort((a, b) => a.costo - b.costo),
        juniors: sin.filter((p) => tierOf(p).orden < 1).map((p) => p.id),
        cand: (s.candidates || []).filter((x) => filtro(x) && isIntlExp(x)).map((x) => x.id),
        buscar: BALANCE.intlPersonal.buscar, disponible: intlPersonalDisponible(s) });
    };
    if (K.requisitos.includes('dir_intl') && !s.staff.some((p) => esDir(p) && isIntlExp(p))) armar('dir_intl', 1, 'director', esDir);
    if (K.requisitos.includes('equipo_intl')) {
      const n = s.staff.filter((p) => !esDir(p) && isIntlExp(p)).length;
      if (n < K.intlExtra) armar('equipo_intl', K.intlExtra - n, 'camarografo', (p) => !esDir(p));
    }
    return out;
  }

  /* ---------- Tienda / bodega ---------- */
  /* Equipos nuevos cada 15 días (docs/EQUIPOS_NUEVOS.md): los del catálogo con "sale" llegan ese día. La fecha es la de la
     partida (s.temporada.fecha, la pone la pantalla); sin fecha todavía no han llegado. */
  const NOVEDAD_DIAS = 15;
  const fechaDe = (s) => (s && s.temporada && typeof s.temporada.fecha === 'string' ? s.temporada.fecha : null);
  const diasEntre = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
  function enVenta(s, key) {
    const it = CATALOG[key];
    if (!it || !it.sale) return !!it;
    const f = fechaDe(s);
    return !!f && it.sale <= f;
  }
  // { fecha, items } de la entrega de los últimos 15 días (o fecha null) y proxima { fecha, dias } (o null)
  function novedades(s) {
    const f = fechaDe(s), out = { fecha: null, items: [], proxima: null };
    if (!f) return out;
    const fechas = [...new Set(Object.keys(CATALOG).map((k) => CATALOG[k].sale).filter(Boolean))].sort();
    const ult = fechas.filter((x) => x <= f).pop(), prox = fechas.find((x) => x > f);
    if (ult && diasEntre(ult, f) < NOVEDAD_DIAS) { out.fecha = ult; out.items = Object.keys(CATALOG).filter((k) => CATALOG[k].sale === ult); }
    if (prox) out.proxima = { fecha: prox, dias: diasEntre(f, prox) };
    return out;
  }
  function shopByCategory(s) {
    return CATEGORIAS.map((c) => ({
      key: c.key, nombre: c.nombre, icon: c.icon,
      items: Object.keys(CATALOG).filter((k) => CATALOG[k].cat === c.key && !CATALOG[k].premium && enVenta(s, k))
        .sort((a, b) => CATALOG[a].price - CATALOG[b].price)
        .map((k) => Object.assign({}, CATALOG[k], { key: k, locked: CATALOG[k].minRep > s.rep, owned: s.equip.filter((e) => e.type === k).length })),
    })).filter((c) => c.items.length);
  }
  // movilId (opcional): lo comprado queda montado en esa unidad móvil (no necesita lugar en la bodega)
  function buy(s, type, movilId) {
    const it = CATALOG[type];
    if (!it || !enVenta(s, type)) return { ok: false, msg: tx('msg.no_existe') };
    if (it.minRep > s.rep) return { ok: false, msg: tx('msg.fama_para_comprar', { n: it.minRep }) };
    if (s.money < it.price) return { ok: false, msg: tx('msg.falta_dinero', { monto: money(it.price) }) };
    const van = movilId && sePuedeMontar(it) ? s.equip.find((e) => e.id === movilId && movilDe(e.type)) : null;
    if (van && !espaciosMovil(s, van, type)) return { ok: false, msg: tx('msg.movil_llena', { movil: equipName(van) }) };
    if (!van && cuentaBodega(s) >= maxEquip(s)) return { ok: false, msg: tx('msg.bodega_llena') };
    s.money -= it.price;
    s.equip.push(Object.assign({ id: nextId(s), type, condition: 100 }, van ? { movil: van.id } : null));
    log(s, it.alquiler ? 'log.alquilaste' : 'log.compraste', { item: itemP(type), monto: money(it.price) });
    const chapterDone = checkChapter(s);
    return { ok: true, msg: tx(it.alquiler ? 'msg.alquilaste' : 'msg.compraste', { item: it.name }), chapterDone };
  }

  function buyConsumable(s, key, qty) {
    const it = CONSUMABLES[key];
    qty = qty || 1;
    if (!it) return { ok: false, msg: tx('msg.no_existe') };
    if (s.money < it.price * qty) return { ok: false, msg: tx('msg.falta_dinero', { monto: money(it.price * qty) }) };
    s.money -= it.price * qty;
    s.stock[key] = (s.stock[key] || 0) + qty;
    return { ok: true, msg: tx('msg.compraste_n', { n: qty, item: it.name }) };
  }

  function repair(s, equipId) {
    const e = s.equip.find((x) => x.id === equipId);
    if (!e) return { ok: false, msg: tx('msg.no_existe') };
    const cost = repairCost(e);
    if (cost <= 0) return { ok: false, msg: tx('msg.como_nuevo') };
    if (s.money < cost) return { ok: false, msg: tx('msg.reparar_cuesta', { monto: money(cost) }) };
    s.money -= cost;
    e.condition = 100;
    log(s, 'log.reparaste', { item: itemP(e.type), monto: money(cost) });
    return { ok: true, msg: tx('msg.quedo_nuevo') };
  }

  function sell(s, equipId) {
    const i = s.equip.findIndex((x) => x.id === equipId);
    if (i < 0) return { ok: false, msg: tx('msg.no_existe') };
    const e = s.equip[i];
    const p = sellPrice(e);
    s.money += p;
    s.equip.splice(i, 1);
    log(s, itemOf(e).alquiler ? 'log.cancelaste_alquiler' : 'log.vendiste', { item: itemP(e.type), monto: money(p) });
    return { ok: true, msg: tx('msg.vendido', { monto: money(p) }) };
  }

  /* ---------- Turnos del día (v4: varios eventos por día) ----------
     s.hoy = { dia, n (eventos hechos hoy), pagos, ganancia (suma de lo que dejó cada evento), eventos: [{ t, e, g }] }
     Se arma solo si falta o es de otro día (partidas viejas, pruebas que cambian s.day a mano). */
  function hoyDe(s) {
    if (!s.hoy || typeof s.hoy !== 'object' || s.hoy.dia !== s.day || !Array.isArray(s.hoy.eventos)) {
      s.hoy = { dia: s.day, n: 0, pagos: 0, ganancia: 0, eventos: [] };
    }
    return s.hoy;
  }
  // Ocupa el día entero: los internacionales (viajas) y los eventos grandes (dificultad del tipo 4 o más)
  function jornadaCompleta(c) {
    if (!c) return false;
    if (c.internacional) return true;
    const t = EVENT_TYPES[c.type];
    return !!t && (t.jornada === true || (t.jornada !== false && (t.diff || 1) >= BALANCE.dia.jornadaDesde));
  }
  /* Turno del día para la pantalla: { n (eventos hechos hoy), max, libres, turno (0 mañana, 1 tarde, 2 noche),
     gastos (gastos fijos de hoy, se cobran al cerrar el día), parte (lo que le toca a cada evento de hoy, null sin eventos),
     conOtro (lo que le tocaría a cada uno con un evento más; null si ya no quedan turnos), pagos, ganancia } */
  function turnoDia(s) {
    const H = hoyDe(s), max = franjasDia(s);
    const g = dailyCost(s), n = H.n;
    return { n, max, libres: Math.max(0, max - n), turno: Math.min(n, max - 1), gastos: g,
      parte: n ? Math.round(g / n) : null, conOtro: n < max ? Math.round(g / (n + 1)) : null, pagos: H.pagos, ganancia: H.ganancia };
  }
  /* Resumen del último día cerrado (la pantalla lo muestra una vez):
     { dia, eventos, pagos, ganancia, gastos (gastos fijos cobrados; con días de viaje, todos), dias, resultado, lista } */
  function takeResumenDia(s) { const r = s && s.resumenDia ? s.resumenDia : null; if (s) s.resumenDia = null; return r; }

  /* ---------- Pasar el día (cerrar el día) ---------- */
  function nextDay(s, opts) {
    if (s.gameOver) return;
    opts = opts || {};
    const intento = esIntento(s);
    const H = intento ? null : hoyDe(s);
    const cerrado = s.day;
    s.day++;
    s.daily = { redes: 0, anuncio: 0 };
    const gasto = dailyCost(s);
    s.money -= gasto;
    if (!intento) {
      // Resumen del día que se cierra (los días de viaje de un internacional se suman al mismo resumen)
      const R0 = s.resumenDia;
      if (opts.travel && R0 && typeof R0 === 'object') { R0.gastos += gasto; R0.dias = (R0.dias || 1) + 1; R0.resultado = R0.ganancia - R0.gastos; }
      else {
        s.resumenDia = { dia: cerrado, eventos: H.n, pagos: H.pagos, ganancia: H.ganancia, gastos: gasto, dias: 1,
          resultado: H.ganancia - gasto, lista: H.eventos.slice(0, 5) };
      }
      s.hoy = { dia: s.day, n: 0, pagos: 0, ganancia: 0, eventos: [] };
    }
    // Cobros pendientes que llegan hoy
    s.pending = s.pending || [];
    const due = s.pending.filter((p) => p.day <= s.day);
    if (due.length) {
      due.forEach((p) => { s.money += p.amount; aviso(s, 'pago', 'log.pago_pendiente', { cliente: p.client, monto: money(p.amount) }); });
      s.pending = s.pending.filter((p) => p.day > s.day);
    }
    if (!intento) cadaExt(s, 'cobrosDelDia', (h) => h(s));   // antes de revisar la quiebra: lo que entra hoy cuenta
    // Fama: si pasas días sin trabajar, la gente se olvida de ti
    const idle = s.day - (s.lastWorkDay || s.day);
    if (idle > 0 && idle % BALANCE.fameDecay.every === 0 && s.rep > 0 && s.stats.events >= BALANCE.learn.events && s.rep > BALANCE.famaPiso) {   // (protección de principiante: no en los primeros 10 eventos; nunca bajo el piso)
      s.rep = Math.max(0, s.rep - 1);
      aviso(s, 'fama', 'log.olvido', { n: idle });
    }
    // Ofertas que vencen
    s.contracts.forEach((c) => { c.daysLeft--; });
    const expired = s.contracts.filter((c) => c.daysLeft <= 0);
    if (expired.length) aviso(s, 'vencidas', 'log.vencieron', { n: expired.length });
    s.contracts = s.contracts.filter((c) => c.daysLeft > 0);
    if (!opts.travel) {
      // Nuevas ofertas según la fama
      // (con muy poca fama, por hacer mal los eventos, los clientes dejan de buscarte)
      // (los intentos en línea usan los números de siempre: el servidor los repite igual que antes)
      const OF = intento ? [0, 1] : BALANCE.dia.ofertas, pocas = intento ? 2 : BALANCE.dia.pocas;
      const n = randInt(s, OF[0], OF[1]) + (s.rep >= 25 ? 1 : 0) + (s.contracts.length < pocas && !badStreak(s) ? 1 : 0);
      for (let i = 0; i < n; i++) addContract(s);
      cadaExt(s, 'contratosExtra', (h) => h(s));
      // A veces un cliente cancela (nunca las ofertas de la historia ni las internacionales)
      const cancelable = s.contracts.filter((c) => !c.story && !c.internacional);
      if (!inTutorial(s) && cancelable.length && chance(s, BALANCE.cancelChance)) {
        const c = pick(s, cancelable);
        s.contracts = s.contracts.filter((x) => x !== c);
        aviso(s, 'cancelacion', 'log.cancelo', { cliente: c.client });
      }
      // Si el capítulo pide un evento especial, llega cada cierto tiempo
      storyOffer(s);
      // De vez en cuando, un contrato internacional
      intlTick(s);
      // La rival roba clientes (desde el capítulo 4), nunca las ofertas de la historia ni las internacionales
      const stealable = s.contracts.filter((c) => !c.story && !c.internacional);
      if (rivalActive(s) && stealable.length > 1 && chance(s, BALANCE.rival.stealChance)) {
        const c = pick(s, stealable);
        s.contracts = s.contracts.filter((x) => x !== c);
        aviso(s, 'rival', 'log.robo_rival', { cliente: c.client });
        if (chance(s, 0.3)) log(s, pick(s, D.TAUNTS.stolen));
      }
    }
    // Requisitos internacionales al día (con todo tu personal y tus equipos)
    s.contracts.forEach((c) => { if (c.internacional) c.requisitos = requisitosInternacional(s, c, s.staff.map((p) => p.id), s.equip.map((e) => e.id)); });
    // Moral y renuncias: descansar un día (sin evento) recupera el ánimo
    const rested = s.lastWorkDay !== s.day && !opts.travel;
    s.staff.forEach((p) => { if (!p.owner) p.morale = clamp(p.morale + (p.morale < 60 ? 2 : 0) + (rested ? BALANCE.morale.rest : 0), 0, 100); });
    s.staff.forEach((p) => {
      if (!p.owner && p.morale < 30 && (p.avisoMoral || -99) < s.day - 3) { p.avisoMoral = s.day; aviso(s, 'animo', 'log.animo_bajo', { nombre: nm(p), n: p.morale }); }
    });
    const quitter = s.staff.find((p) => !p.owner && p.morale < 20 && chance(s, 0.4));
    if (quitter) {
      s.staff = s.staff.filter((p) => p !== quitter);
      aviso(s, 'renuncia', 'log.renuncio', { nombre: nm(quitter) });
    }
    // El personal pide aumento: si no se lo das, se desmotiva
    const R = BALANCE.raise;
    const hired = s.staff.filter((p) => !p.owner);
    if (hired.length >= R.minStaff && s.day >= R.minDay && chance(s, R.chance)) {
      const p = pick(s, hired);
      const more = Math.max(5, Math.round(p.wage * R.pct));
      if (p.morale >= 50) {
        p.wage += more;
        aviso(s, 'sueldo', 'log.aumento', { nombre: nm(p), monto: money(p.wage) });
      } else {
        hired.forEach((x) => { x.morale = clamp(x.morale - 12, 0, 100); });
        p.wage += more;
        aviso(s, 'sueldo', 'log.reclamo', { nombre: nm(p), monto: money(p.wage) });
      }
    }
    if (s.day % 3 === 1) refreshCandidates(s);
    // Quiebra: cuentan los cobros que llegan pronto y hay días de gracia en rojo (con aviso cada día)
    const bk = bankruptInfo(s);
    if (bk.enPeligro) {
      s.redDays = (s.redDays || 0) + 1;
      if (s.redDays > BALANCE.bankrupt.graceDays) {
        s.gameOver = true;
        aviso(s, 'quiebra', 'log.quiebra', { monto: money(-bk.limit) });
      } else {
        const left = BALANCE.bankrupt.graceDays - s.redDays + 1;
        aviso(s, 'quiebra_aviso', left > 1 ? 'log.quiebra_aviso' : 'log.quiebra_aviso1', { monto: money(-bk.limit), n: left });
      }
    } else s.redDays = 0;
    if (!s.gameOver) cadaExt(s, 'alNuevoDia', (h) => h(s, !!opts.travel));   // true = día de viaje internacional
  }

  /* Límite de quiebra: crece con los gastos diarios (una productora grande aguanta más deuda) */
  function bankruptLimit(s) {
    return -Math.max(-BALANCE.bankruptAt, Math.round(BALANCE.bankrupt.perDailyCost * dailyCost(s)));
  }
  /* Estado de la caja frente a la quiebra:
     { limit, pending (cobros que llegan en los próximos días), efectivo (caja + esos cobros), enPeligro,
       redDays (días seguidos en peligro), graceLeft (días que quedan antes de quebrar),
       manana (caja después de los gastos de mañana + cobros que llegan mañana), mananaPeligro } */
  function bankruptInfo(s) {
    const B = BALANCE.bankrupt;
    const limit = bankruptLimit(s);
    const pend = (s.pending || []);
    const pending = pend.filter((p) => p.day <= s.day + B.pendingDays).reduce((a, p) => a + p.amount, 0);
    const efectivo = s.money + pending;
    const manana = s.money - dailyCost(s) + pend.filter((p) => p.day <= s.day + 1).reduce((a, p) => a + p.amount, 0);
    const mananaEfectivo = s.money - dailyCost(s) + pend.filter((p) => p.day <= s.day + 1 + B.pendingDays).reduce((a, p) => a + p.amount, 0);
    const redDays = s.redDays || 0;
    return { limit, pending, efectivo, enPeligro: efectivo < limit, redDays,
      graceLeft: Math.max(0, B.graceDays - redDays + 1), manana, mananaPeligro: mananaEfectivo < limit };
  }

  /* =========================================================
     PLAN DEL EVENTO: personal por rol y plan de cámaras
     ========================================================= */
  const staffOf = (s, ids) => s.staff.filter((p) => (ids || []).includes(p.id));
  const equipOf = (s, ids) => s.equip.filter((e) => (ids || []).includes(e.id) && CATALOG[e.type]);
  const roleCount = (staff, role) => staff.filter((p) => normRole(p.role) === role).length;
  const bestOf = (staff, role) => staff.filter((p) => normRole(p.role) === role)
    .sort((a, b) => (b.skill + tierBonus(b)) - (a.skill + tierBonus(a)))[0] || null;
  const isCamLike = (it) => (it.cat === 'cam' || it.cat === 'service') && !!CLASE[it.subtipo];
  const isSystem = (it) => CLASE[it.subtipo] === 'sistema' || it.subtipo === 'super_lenta';
  const isOB = (it) => (it.cat === 'vehicle' && /^ob/.test(it.subtipo)) || it.subtipo === 'ob_alquiler';
  const hasReplayGear = (equip) => equip.some((e) => itemOf(e).cat === 'replay') || equip.some((e) => itemOf(e).cat === 'switcher' && itemOf(e).subtipo === 'software' && itemOf(e).q >= 3);
  const hasGfxGear = (equip) => equip.some((e) => itemOf(e).cat === 'graphics') || equip.some((e) => itemOf(e).cat === 'switcher' && itemOf(e).q >= 3 && !e.sinGfx);

  /* Plantilla de personal del contrato: { rol: [min, ideal] } (depende de lo que pide y de lo que llevas) */
  function crewReq(c, equip) {
    const t = EVENT_TYPES[c.type] || EVENT_TYPES.misa;
    const req = {};
    Object.keys(t.crew).forEach((r) => { req[r] = t.crew[r].slice(); });
    const set = (r, min, ideal) => { req[r] = [min, Math.max(min, ideal)]; };
    const cap = (r, n) => { if (req[r]) set(r, Math.min(req[r][0], n), Math.min(req[r][1], n)); };
    cap('camarografo', Math.max(1, c.cams));
    if (c.cams < 2) cap('director', 0);
    if (!c.audio) { cap('sonidista', 0); cap('microfonista', 0); }
    if (!c.stream) cap('tecnico_transmision', 0);
    equip = equip || [];
    const n = (f) => equip.filter((e) => f(itemOf(e))).length;
    const ptz = n((it) => CLASE[it.subtipo] === 'ptz');
    const sys = n((it) => isSystem(it));
    const drones = n((it) => CLASE[it.subtipo] === 'dron');
    const shot = n((it) => (it.requiere || []).includes('microfonista'));
    // Lo que llevas pide su operador (sube el ideal: sin él rinde menos o sale el imprevisto de ese rol)
    const raise = (r, m) => { const cur = req[r] || [0, 0]; set(r, cur[0], Math.max(cur[1], m)); };
    if (ptz) raise('operador_ptz', Math.ceil(ptz / 4));
    if (sys) raise('shader', 1);
    if (drones) raise('piloto_dron', 1);
    if (shot) raise('microfonista', 1);
    if (equip.some((e) => itemOf(e).cat === 'replay')) raise('operador_repeticion', 1);
    if (equip.some((e) => itemOf(e).cat === 'graphics')) raise('operador_graficos', 1);
    return req;
  }

  /* Riesgo (0..1) de los imprevistos de un rol según cuánta gente llevas y su experiencia */
  function roleRisk(estado, best) {
    const K = BALANCE.risk;
    const base = estado === 'falta' ? K.falta : estado === 'justo' ? K.justo : K.base;
    if (!best) return base;
    const f = clamp(1 - K.perSkill * (best.skill - 1) - K.perTier * tierOf(best).bonus, K.minFactor, 1);
    return r2(base * f);
  }

  function refWage(role, diff) {
    return Math.round(baseWage(role, 'junior', 2) * (1 + BALANCE.wage.perDiff * Math.max(0, diff - 1)));
  }

  function crewPlan(s, c, staffIds, equipIds) {
    if (!c) return { roles: [], wages: 0, idealWages: 0, savings: 0, falta: 0, justo: 0, completo: 0 };
    const staff = staffOf(s, staffIds);
    return crewPlanOf(c, staff, equipIds ? conDentro(s, equipOf(s, equipIds), staff) : []);
  }
  function crewPlanOf(c, staff, equip) {
    const req = crewReq(c, equip);
    const diff = c.diff || 1;
    const roles = [];
    let idealWages = 0;
    const wages = staff.reduce((a, p) => a + eventWage(p, diff), 0);
    ROLE_KEYS.forEach((key) => {
      const rq = req[key] || [0, 0];
      const people = staff.filter((p) => normRole(p.role) === key);
      let a = people.length;
      let dobleRol = false;
      // El dueño hace de productor cuando no llevas uno (doble rol)
      if (key === 'productor' && !a && rq[1] > 0 && staff.some((p) => p.owner)) { a = 1; dobleRol = true; }
      if (!rq[1] && !a) return;
      const estado = a < rq[0] ? 'falta' : a < rq[1] ? 'justo' : 'completo';
      const best = people.sort((x, y) => (y.skill + tierBonus(y)) - (x.skill + tierBonus(x)))[0] || null;
      const sueldo = people.reduce((acc, p) => acc + eventWage(p, diff), 0);
      idealWages += Math.max(0, rq[1] - a) * refWage(key, diff);
      roles.push({
        key, nombre: ROLES[key].name, desc: ROLES[key].desc, si_falta: ROLES[key].siFalta,
        min: rq[0], ideal: rq[1], asignados: a,
        personas: people.map((p) => ({ id: p.id, name: nombrePersona(p), skill: p.skill, tier: p.tier || 'junior', owner: !!p.owner })),
        estado, riesgo: roleRisk(estado, best || (dobleRol ? staff.find((p) => p.owner) : null)), dobleRol, sueldo,
      });
    });
    idealWages += wages;
    const cnt = (e) => roles.filter((r) => r.estado === e && (r.ideal > 0 || r.min > 0)).length;
    return { roles, wages, idealWages, savings: Math.max(0, idealWages - wages), falta: cnt('falta'), justo: cnt('justo'), completo: cnt('completo') };
  }

  /* Posiciones de cámara del contrato: las primeras `cams` son obligatorias; hasta 2 más son tomas extra */
  function positionsFor(c) {
    const t = EVENT_TYPES[c.type] || EVENT_TYPES.misa;
    const list = t.positions.slice();
    const out = [];
    const N = Math.max(1, c.cams || 1);
    for (let i = 0; i < N + BALANCE.quality.extraMax; i++) {
      let p = list[i];
      if (!p && i >= N) break;
      if (!p) p = ['extra_' + (i + 1), 'fija'];
      if (t.sinDron && p[1] === 'aerea') continue;
      const nk = 'pos.' + (t.posDe || c.type) + '.' + p[0]; // posDe: usa los nombres de posición de otro evento
      const has = Object.prototype.hasOwnProperty.call(TEXTOS, nk);
      out.push({ key: p[0], perfil: p[1], opcional: i >= N,
        nombre: has ? tx(nk) : tx('pos.extra', { n: i + 1 }), ideal: has ? tx(nk + '.ideal') : tx('pos.extra.ideal') });
    }
    // Tomas a mano (fútbol, 28-oct): siempre opcionales y solo en "Tu plan" (el automático no las llena); solo = los
    // cuerpos de cámara que pueden ir (las minicámaras de la red)
    (t.aMano || []).forEach((p) => {
      if (out.some((q) => q.key === p[0])) return;
      const nk = ['pos.' + (t.posDe || c.type) + '.' + p[0], 'pos.futbol.' + p[0]].find((k) => Object.prototype.hasOwnProperty.call(TEXTOS, k));
      out.push({ key: p[0], perfil: p[1], opcional: true, aMano: true, solo: p[2] || null,
        nombre: nk ? tx(nk) : p[0], ideal: nk && Object.prototype.hasOwnProperty.call(TEXTOS, nk + '.ideal') ? tx(nk + '.ideal') : '' });
    });
    // Cámaras propias (24-dic, el dueño: "deberíamos poder poner más cámaras en el plan personal"): en cualquier evento,
    // hasta `libreMax` cámaras más de las que pide, donde el jugador quiera. Solo en "Tu plan"; nunca son obligatorias.
    for (let i = 1; i <= BALANCE.quality.libreMax; i++) {
      out.push({ key: 'libre_' + i, perfil: 'libre', opcional: true, aMano: true, libre: true, solo: null,
        nombre: tx('pos.libre', { n: i }), ideal: tx('pos.libre.ideal') });
    }
    return out;
  }

  // Puesto que maneja una cámara de esa clase (null: va sola)
  const manejaCamara = (it, clase) => (it.alquiler || clase === 'pov' || clase === 'accion' ? null : clase === 'ptz' ? 'operador_ptz' : clase === 'dron' ? 'piloto_dron' : 'camarografo');
  /* Prepara las cámaras usables con sus lentes y accesorios */
  function readyCams(equip, staff) {
    const pool = (f) => equip.filter((e) => f(itemOf(e))).sort((a, b) => (itemOf(b).q * 100 + b.condition) - (itemOf(a).q * 100 + a.condition));
    const lenses = pool((it) => it.cat === 'lens' && it.subtipo !== 'adaptador_lente_box');
    let adapters = pool((it) => it.subtipo === 'adaptador_lente_box').length;
    let heavy = pool((it) => it.subtipo === 'soporte_pesado').length;
    const fibras = pool((it) => it.subtipo === 'cable_fibra_smpte').length, pilotos = roleCount(staff, 'piloto_dron');
    let fiberCap = fibras * 2; // un cable híbrido atiende 2 cámaras
    let pilots = pilotos;      // cada piloto vuela un solo dron
    const hasReplay = equip.some((e) => itemOf(e).cat === 'replay');
    const hasRepOp = roleCount(staff, 'operador_repeticion') > 0;
    const hasGen = equip.some((e) => itemOf(e).subtipo === 'generador_diesel');
    const usedLens = new Set();
    const ready = [], blocked = [];
    const takeLens = (f) => { const L = lenses.find((l) => !usedLens.has(l.id) && f(itemOf(l))); if (L) usedLens.add(L.id); return L || null; };
    pool((it) => isCamLike(it)).forEach((e) => {
      const it = itemOf(e);
      const rq = it.requiere || [];
      let clase = CLASE[it.subtipo];
      let lens = null, box = false, motivo = null;
      if (it.incluyeLente) {
        box = isSystem(it); // trae su propio lente (edición VIP)
      } else if (rq.includes('lente_b4')) {
        if (isSystem(it) && adapters > 0 && heavy > 0) {
          lens = takeLens((L) => L.subtipo === 'lente_box' && (!(L.requiere || []).includes('cam_sistema_4k') || it.subtipo === 'sistema_4k' || it.subtipo === 'super_lenta'));
          if (lens) { box = true; adapters--; heavy--; }
        }
        if (!lens) lens = takeLens((L) => L.subtipo === 'lente_eng');
        if (!lens) motivo = 'sin_lente';
      } else if (rq.includes('lente_cine')) {
        lens = takeLens((L) => L.subtipo === 'lente_cine'); if (!lens) motivo = 'sin_lente';
      } else if (rq.includes('lente_mft')) {
        lens = takeLens((L) => L.subtipo === 'lente_mft'); if (!lens) motivo = 'sin_lente';
      }
      if (!motivo && rq.includes('cable_fibra_smpte') && !it.incluyeFibra) { if (fiberCap > 0) fiberCap--; else motivo = 'sin_fibra'; }
      if (!motivo && rq.includes('piloto_dron')) { if (pilots > 0) pilots--; else motivo = 'sin_piloto'; }
      if (!motivo && rq.includes('generador') && !hasGen) motivo = 'sin_generador';
      if (!motivo && rq.includes('operador_repeticion') && !hasRepOp) motivo = 'sin_operador_repeticion';
      if (!motivo && rq.includes('servidor_repeticion') && !hasReplay) clase = 'sistema'; // sin servidor la súper lenta es una cámara de sistema normal
      if (motivo) {
        if (lens) usedLens.delete(lens.id);
        // Llevas pilotos (o fibra), pero ya los usan otras cámaras: se dice eso y no "sin piloto"
        const ocupado = motivo === 'sin_piloto' && pilotos ? 'piloto_ocupado' : motivo === 'sin_fibra' && fibras ? 'fibra_ocupada' : null;
        blocked.push({ equipId: e.id, tipo: e.type, motivo, ocupado, texto: tx('bloq.' + (ocupado || motivo), { item: it.name, n: ocupado === 'piloto_ocupado' ? pilotos : fibras }) });
        return;
      }
      const effQ = lens ? Math.min(it.q, itemOf(lens).q + 1) : it.q;
      ready.push({ e, it, clase, lens, box, effQ, cond: 0.5 + e.condition / 200,
        needs: manejaCamara(it, clase) });
    });
    const usados = [];
    ready.forEach((r) => { usados.push(r.e.id); if (r.lens) usados.push(r.lens.id); });
    return { ready, blocked, usedLens };
  }

  function fitOf(perfil, r) {
    const row = FIT[perfil] || FIT.fija;
    let f = row[r.clase] !== undefined ? row[r.clase] : 0.3;
    if (r.box && (perfil === 'tribuna' || perfil === 'cerrada' || perfil === 'lenta')) f = 1;
    return f;
  }

  function cameraPlan(s, c, equipIds, staffIds, col) {
    if (!c) return { positions: [], cubiertas: 0, total: 0, ajusteMedio: 0, bloqueados: [], usados: [], combos: [], puntosCombos: 0, camaras: [], manual: false };
    const staff = staffIds ? staffOf(s, staffIds) : s.staff.slice();
    const equip = conDentro(s, equipOf(s, equipIds), staff);
    return planCams(c, equip, staff, col);
  }

  /* ---------- Plan de cámaras: reglas de cada posición y combos ----------
     Cada posición valora cosas distintas de la cámara (alcance del lente, cuerpo de hombro / trípode / robótica / dron,
     inalámbrica, cámara lenta, sensor con poca luz) y del operador. El ajuste de la posición (0-1) sale del tipo de cámara,
     los accesorios y el operador; las reglas y combos suman o restan puntos de calidad y dejan una razón que se ve en el
     plano ("Lente corto: no llega a la cancha −4"). El automático elige solo por el tipo de cámara (lo de siempre): un
     plan pensado a mano, con los combos, rinde más. Ver PLAN.md, Bitácora (28-oct). */
  const CAMR = {
    tope: 1.1,              // ajuste máximo de una posición (cámara ideal + operador experto)
    op: 0,                  // % de ajuste por cada nivel del operador sobre (o bajo) 3, en las posiciones importantes
    // Puntos de calidad
    cortoLejos: 4,          // lente sin zoom (celular, acción, POV) en una posición lejana
    zoomCorto: [3, 5],      // por cada nivel de alcance que falta: [posición lejana, cerrada]
    principalLarga: 1,      // deporte: principal alta con lente largo
    ptzReaccion: 3,         // robótica (PTZ) para reacciones de cerca
    sinCable: 1, sinCableMax: 2,  // cámara que el jugador puso sin cable (con un transmisor) en cualquier otra toma
    inalambrica: 1, inalambricaMax: 2, // cámara inalámbrica al hombro o en movimiento (deportes, ring, escenario)
    dronAfuera: 2, dronAdentro: 4,
    lentaRepe: 3,           // súper lenta en su sitio con operador de repeticiones
    lentaFuera: 2,          // súper lenta en una posición que no es la suya
    gruaPrincipal: 3,       // grúa o jib con una principal de lente largo
    esquinas: 3,            // ring: dos cámaras al hombro en las dos esquinas
    estrella: 5,            // tu mejor camarógrafo en la posición clave
    sensorChico: 3, sensorMax: 6, // con poca luz (concierto, lucha libre)
    manoSola: 4,            // cámara al hombro o en movimiento sin nadie que la maneje
    cable: 2, cableMax: 4,  // cámara al hombro con cable en la cancha, el ring o el foso sin cablero que la siga
    aire: 2,                // peso de la principal y de la posición clave en la calidad de las cámaras (salen más al aire)
    // Cámara sin operador: una fija "dejada" en su sitio todavía da el plano; una de mano o una cerrada casi no sirve
    sinOp: { fija: 0.6, robotica: 0.6, pov: 0.6, tribuna: 0.45, otra: 0.25 },
    set: 3, sinGeneral: 5,  // abierta + cerrada + reacción · sin plano general (eventos de 2+ cámaras)
    maxColocacion: 20,
    topeGeo: 1.15,          // ajuste máximo con lo que suma el sitio (en alto, más cerca...)
    eje: 3, ejeMax: 6,      // cámaras libres: una cerrada del otro lado de la principal (cruza el eje)
    sitio: 3, sitioMax: 6,  // cámaras libres: una cámara en un sitio mejor que su marca sugerida (por cámara, por plan)
    // Fútbol, tomas a mano (28-oct): contracampo para el VAR / repeticiones (con operador y equipo de repeticiones, o
    // sin ellos), bancos y cambios, y minicámaras en la red (por cámara: +1, +1 con repeticiones, +1 en LigaPrima, final
    // e internacional; tope por plan)
    var: 3, varSolo: 1, bancos: 2, miniArco: 1, miniMax: 3,
    // Cámaras propias ("Tu plan"): puntos de la 1.ª, 2.ª, 3.ª y 4.ª que da un ángulo nuevo (cada una suma menos), separación
    // mínima con las demás cámaras (px del plano) y propina del cliente por cada una si el evento sale bien (4+ estrellas)
    libre: [2, 2, 1, 1], libreSep: 26, librePago: 0.03,
  };
  // La posición clave de cada evento (la que cuenta la jugada o las reacciones que no se repiten): ahí va tu mejor camarógrafo
  const CLAVE = { barrial: 'cerrada', ligapro: 'cerrada', final: 'cerrada2', internacional_host: 'cerrada2', boxeo: 'cerrada', lucha_libre: 'hombro_izq',
    concierto: 'foh', boda: 'gimbal', prensa: 'reaccion', graduacion: 'reaccion_familias', lanzamiento: 'gimbal_invitados', lanzamiento_autos: 'gimbal_auto',
    internacional_unilateral: 'zona_mixta' };
  const CUERPO = { consumo: 'mano', camcorder: 'mano', camcorder_sdi: 'mano', hombro: 'mano', movil: 'bolsillo', bolsillo: 'bolsillo',
    accion: 'mini', pov: 'mini', estudio: 'tripode', sistema: 'tripode', lenta: 'tripode', cine: 'cine', ptz: 'ptz', dron: 'dron',
    grua: 'grua', aerea_cables: 'aerea', riel: 'riel' };
  const REACCION = /^(reaccion|reaccion_familias|photocall|esquina[12]|zona_mixta|presentador|foso|cancha|gimbal_invitados|gimbal_auto|hombro_(izq|der)|steadicam)$/;
  const LEJANA = /^(foh|frontal|frontal_mesa|contraplano_fondo|contraplano|rampa)$/;
  const OSCURO = ['concierto', 'lucha_libre'];
  const GRANDE = ['ligapro', 'final', 'internacional_host', 'concierto'];
  const ESQUINAS = { boxeo: ['esquina1', 'esquina2'], lucha_libre: ['hombro_izq', 'hombro_der'] };
  const INALAMBRICA = ['movil', 'bolsillo', 'accion', 'dron'];
  const SENSOR_CHICO = ['consumo', 'movil', 'accion', 'bolsillo', 'pov'];
  // Lo que físicamente no se puede: una cámara de mano en el aire, un dron o un cablecam en el piso
  function posicionImposible(perfil, clase) {
    if (perfil === 'aerea') return !['dron', 'aerea_cables', 'grua'].includes(clase);
    if (clase === 'dron') return perfil !== 'grua';
    return clase === 'aerea_cables';
  }
  // Alcance del lente: 0 = sin zoom, 1 = zoom de cámara de mano, 2 = lente largo (ENG o de sistema), 3 = lente box
  function alcanceDe(r) {
    if (r.box) return 3;
    if (r.lens && itemOf(r.lens).subtipo === 'lente_eng') return 2;
    if (['movil', 'bolsillo', 'accion', 'pov', 'dron', 'aerea_cables', 'grua'].includes(r.clase)) return 0;
    return r.clase === 'sistema' || r.clase === 'lenta' ? 2 : 1;
  }
  const esLejana = (p) => p.perfil === 'tribuna' || p.perfil === 'cerrada' || LEJANA.test(p.key);
  const esReaccion = (p) => REACCION.test(p.key);
  const esImportante = (p, i) => i === 0 || p.perfil === 'cerrada' || p.perfil === 'lenta' || esReaccion(p);
  const rankOp = (a, b) => ((b.skill + tierBonus(b)) - (a.skill + tierBonus(a))) || (a.id - b.id);

  /* ---------- Cámaras libres (28-oct): dónde está cada cámara en el plano ----------
     Cada toma (posición) tiene una marca de piso sugerida (js/datos.js CAM_GEO) y hacia dónde mira. Una cámara puede ir
     en cualquier sitio libre del plano (cuadrícula de 1 %: x, y de 0 a 100); desde ahí rinde según la distancia a lo que
     filma (con su lente), el ángulo, si algo la tapa y si está en alto. Todo se mide CONTRA la marca sugerida: en la marca
     la cámara rinde exactamente lo de siempre (así el automático y el plan "por posiciones" no cambian), y moverla bien
     (más cerca con un lente corto, en alto para un plano general...) rinde más; moverla mal, menos. */
  const GEO = D.CAM_GEO || null;
  const GW = GEO ? GEO.W : 360, GH = GEO ? GEO.H : 264;
  const aPx = (x, y) => [x * GW / 100, y * GH / 100];
  const aPct = (px, py) => [clamp(Math.round(px * 100 / GW), 0, 100), clamp(Math.round(py * 100 / GH), 0, 100)];
  const TOMA_DE = {};
  if (GEO) Object.keys(GEO.tipoToma).forEach((k) => GEO.tipoToma[k].forEach((p) => { TOMA_DE[p] = k; }));
  const geoCache = {};
  // La geometría de un evento: lugar (zonas), y por toma: marca sugerida (en % de la cuadrícula), objetivo (px) y tipo
  // Marca sugerida de una cámara propia: el sitio permitido, con vista a la acción, más lejos de las demás marcas
  function sitioLibre(lugar, marcas) {
    const T = lugar.centro, ya = Object.keys(marcas).filter((k) => marcas[k].kind !== 'aereo').map((k) => aPx(marcas[k].nx, marcas[k].ny));
    let mejor = null, md = -1;
    for (let y = 10; y <= 90; y += 4) for (let x = 6; x <= 94; x += 4) {
      const P = aPx(x, y);
      if (lugar.zonas.some((z) => (['bloqueo', 'alto', 'gente'].includes(z.t) && dentro(z, P[0], P[1])) || (z.t === 'obstaculo' && (dentro(z, P[0], P[1]) || corta(z, P, T))))) continue;
      const d = Math.min(...ya.map((q) => Math.hypot(q[0] - P[0], q[1] - P[1])), 90) - Math.hypot(P[0] - T[0], P[1] - T[1]) / 20;
      if (d > md) { md = d; mejor = P; }
    }
    return mejor ? [mejor[0], mejor[1], T[0], T[1]] : null;
  }
  function geoEvento(c) {
    if (!GEO || !c) return null;
    const ev = GEO.eventos[c.type] || GEO.eventos.misa;
    const lugar = GEO.lugares[ev.lugar];
    if (!lugar) return null;
    const pos = positionsFor(c);
    const ck = c.type + ':' + pos.map((p) => p.key).join(',');
    if (geoCache[ck]) return geoCache[ck];
    const tabla = ev.pos === 'futbol' ? GEO.futbol : ev.pos;
    const libres = lugar.libres.slice();
    const marcas = {};
    pos.forEach((p, i) => {
      const t = EVENT_TYPES[c.type] || {};
      let m = tabla[p.key] || (p.libre ? sitioLibre(lugar, marcas) : null);
      if (!m) { const l = libres.shift() || [20 + (i * 23) % 320, 252]; m = [l[0], l[1], lugar.centro[0], lugar.centro[1]]; }
      const [nx, ny] = aPct(m[0], m[1]);
      const kind = p.libre ? 'libre' : p.perfil === 'aerea' || TOMA_DE[p.key] === 'aereo' ? 'aereo' : TOMA_DE[p.key] || (/^extra_/.test(p.key) ? 'general' : 'especial');
      marcas[p.key] = { nx, ny, tx: m[2], ty: m[3], kind, eje: !!(lugar.eje && t.deporte && (kind === 'general' || kind === 'cerrado') && !/^(contraplano|arco_|baja_|robotica_arco|var$|bancos$|mini_)/.test(p.key)) };
    });
    geoCache[ck] = { lugar: ev.lugar, zonas: lugar.zonas, centro: lugar.centro, eje: lugar.eje || null, marcas };
    return geoCache[ck];
  }
  const dentro = (z, x, y) => {
    if (z.r) return x >= z.r[0] && x <= z.r[0] + z.r[2] && y >= z.r[1] && y <= z.r[1] + z.r[3];
    if (z.c) return Math.hypot(x - z.c[0], y - z.c[1]) <= z.c[2];
    if (z.s) { const [x1, y1, x2, y2, w] = z.s; const L2 = (x2 - x1) ** 2 + (y2 - y1) ** 2; const u = clamp(((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / L2, 0, 1); return Math.hypot(x - (x1 + u * (x2 - x1)), y - (y1 + u * (y2 - y1))) <= w; }
    return false;
  };
  // ¿El segmento P→T atraviesa la zona? (se muestrea cada 2 px; P y T dentro de la zona no cuentan)
  function corta(z, P, T) {
    if (dentro(z, P[0], P[1]) || dentro(z, T[0], T[1])) return false;
    const n = Math.max(2, Math.ceil(Math.hypot(T[0] - P[0], T[1] - P[1]) / 2));
    for (let i = 1; i < n; i++) { const u = i / n; if (dentro(z, P[0] + u * (T[0] - P[0]), P[1] + u * (T[1] - P[1]))) return true; }
    return false;
  }
  // ¿Puede ir una cámara con ese cuerpo en (x, y)%? null = sí; si no, [motivo, zona]
  // inal: la cámara va sin cable (con transmisor o porque ya transmite sola): entra donde un cable estorba o no llega
  function puntoInvalido(g, cuerpo, x, y, inal) {
    const [px, py] = aPx(x, y);
    // Un hueco que abre el bloqueo para ciertos cuerpos (la red de un arco: solo minicámaras)
    if (g.zonas.some((z) => z.abre && dentro(z, px, py) && (z.deja || []).includes(cuerpo))) return null;
    for (const z of g.zonas) {
      if (!dentro(z, px, py)) continue;
      if (z.t === 'bloqueo' && !(z.deja || []).includes(cuerpo) && !(inal && (z.inal || []).includes(cuerpo))) return ['punto', z.k];
      if (z.t === 'alto' && cuerpo === 'grua') return ['grua_alto', z.k];
    }
    return null;
  }
  // Cómo rinde la cámara en (x, y) para la toma `m`, comparado con la marca sugerida. Devuelve los factores (1 = como en la
  // marca), el nivel de lente que pide desde ahí (0-3) y si cruza el eje se calcula aparte (necesita la principal).
  function geoToma(g, m, cuerpo, x, y) {
    const P = aPx(x, y), N = aPx(m.nx, m.ny), T = [m.tx, m.ty];
    const out = { factor: 1, terms: [], r: 1, alto: false, tapada: null, publico: false };
    const alto = (Q) => g.zonas.some((z) => z.t === 'alto' && dentro(z, Q[0], Q[1]));
    out.alto = alto(P);
    if (m.kind === 'aereo' || (x === m.nx && y === m.ny)) return out;
    const term = (k, f, p) => { if (Math.abs(f - 1) >= 0.005) { out.terms.push({ k, f, p: p || null }); out.factor *= f; } };
    const d = Math.hypot(P[0] - T[0], P[1] - T[1]), dN = Math.hypot(N[0] - T[0], N[1] - T[1]);
    out.r = d / Math.max(dN, 40);
    // Ángulo: hacia dónde mira la toma desde la marca contra desde aquí
    const ang = (Q) => Math.atan2(Q[1] - T[1], Q[0] - T[0]);
    let da = Math.abs(ang(P) - ang(N)) * 180 / Math.PI; if (da > 180) da = 360 - da;
    if (d < 4) da = 0;
    const TOL = { general: 35, cerrado: 45, reaccion: 80, especial: 60 }[m.kind] || 60;
    if (m.kind !== 'libre') term('cam.g.angulo', da <= TOL ? 1 : Math.max(0.4, 1 - (da - TOL) / 150));
    // Algo en medio (pilar, torre de sonido, parlante): la mitad; entre el público de pie, una fija a ras del piso
    const tapa = (Q) => g.zonas.find((z) => z.t === 'obstaculo' && corta(z, Q, T)) || null;
    const tP = tapa(P), tN = tapa(N);
    if (tP && (!tN || m.kind === 'libre')) { term('cam.g.tapada', 0.5, { que: { k: 'cam.o.' + tP.o } }); out.tapada = tP.o; }
    const fijaPiso = ['tripode', 'cine', 'riel', 'grua'].includes(cuerpo);
    const gente = (Q) => fijaPiso && !alto(Q) && g.zonas.some((z) => z.t === 'gente' && dentro(z, Q[0], Q[1]));
    if (gente(P) && !gente(N)) { term('cam.g.publico', 0.85); out.publico = true; }
    if (m.kind === 'libre') { out.r = 1; return out; }   // una cámara propia no tiene un sitio "correcto": cualquier ángulo despejado vale
    // En alto: el plano general gana; las reacciones (caras) pierden
    const ALTO = { general: 1.12, cerrado: 1.05, reaccion: 0.94, especial: 1 }[m.kind] || 1;
    const aP = out.alto ? ALTO : 1, aN = alto(N) ? ALTO : 1;
    if (aP !== aN) term(m.kind === 'reaccion' ? (aP < aN ? 'cam.g.alto_caras' : 'cam.g.caras') : aP > aN ? 'cam.g.alto' : 'cam.g.bajo', aP / aN);
    // Un plano general muy cerca ya no entra todo; las demás tomas ganan un poco más cerca (caras, detalle, plano más
    // limpio), pero demasiado encima estorban y pierden la acción
    if (m.kind === 'general' && out.r < 0.55) term('cam.g.cerca', 0.65 + 0.35 * (out.r / 0.55));
    else if (m.kind !== 'general' && out.r < 0.25) term('cam.g.encima', 0.85);
    else if (m.kind !== 'general' && out.r < 0.7) term('cam.g.cerca_bien', { reaccion: 1.08, cerrado: 1.05 }[m.kind] || 1.03);
    return out;
  }
  // Nivel de lente que pide la toma desde (x, y): el de la marca (lejana = nec) ± según la distancia
  function lenteGeo(m, needOld, geo) {
    if (!geo || m.kind === 'aereo') return needOld;
    const r = geo.r;
    let n = needOld + (r > 1.5 ? 1 : 0) + (r > 2.5 ? 1 : 0);
    if (m.kind !== 'general') n -= (r < 0.7 ? 1 : 0) + (r < 0.45 ? 1 : 0);
    return clamp(n, 0, 3);
  }
  /* Para la pantalla: el lugar (zonas en px del dibujo) y las marcas sugeridas de cada toma de un contrato */
  function camGeo(c) {
    const g = geoEvento(c);
    if (!g) return null;
    return { W: GW, H: GH, lugar: g.lugar, centro: g.centro.slice(), eje: g.eje, zonas: g.zonas.map((z) => Object.assign({}, z)),
      marcas: Object.keys(g.marcas).map((k) => Object.assign({ key: k }, g.marcas[k])) };
  }

  // Nombre corto de la toma (lista de tomas clave): el del evento, el general o el de la posición
  function nombreToma(c, p, i) {
    const k1 = 'toma.' + c.type + '.' + p.key, k2 = 'toma.' + p.key;
    if (Object.prototype.hasOwnProperty.call(TEXTOS, k1)) return tx(k1);
    if (Object.prototype.hasOwnProperty.call(TEXTOS, k2)) return tx(k2);
    if (/^extra_/.test(p.key)) return tx('toma.extra', { n: i + 1 });
    return p.nombre;
  }

  const transmiteSola = (r) => INALAMBRICA.includes(r.clase) || r.it.subtipo === 'camcorder_streaming';
  const contarTx = (equip) => equip.filter((e) => itemOf(e).subtipo === 'tx_video').length;

  /* Colocación a mano: posición → cámara (y operador). Lo inválido se salta y queda el primer error. */
  function leerColocacion(pos, ready, staff, col, g, nTx) {
    const asg = new Map();
    let error = null;
    const fail = (m, p) => { if (!error) error = [m, p || null]; };
    const camUsada = new Set(), opUsado = new Set(), ptzUso = {};
    let txUsados = 0;
    (Array.isArray(col) ? col : []).forEach((x, n) => {
      if (n >= CAMR.maxColocacion) return fail('formato');
      if (!x || typeof x !== 'object' || typeof x.p !== 'string' || !Number.isInteger(x.e)) return fail('formato');
      const p = pos.find((q) => q.key === x.p);
      if (!p) return fail('posicion', { pos: x.p.slice(0, 40) });
      if (asg.has(p)) return fail('posicion_repetida', { pos: p.nombre });
      const r = ready.find((q) => q.e.id === x.e);
      if (!r) return fail('camara', { id: x.e });
      if (camUsada.has(r)) return fail('camara_repetida', { item: equipName(r.e) });
      if (posicionImposible(p.perfil, r.clase) || (p.solo && !p.solo.includes(CUERPO[r.clase] || 'mano'))) return fail('imposible', { item: equipName(r.e), pos: p.nombre });
      // Conexión (opcional): w 1 = sin cable, con uno de los transmisores que llevas; 0 = con cable; sin w, lo decide el juego
      if (x.w !== undefined && x.w !== 0 && x.w !== 1) return fail('formato');
      const propia = transmiteSola(r);
      if (x.w === 1 && !propia) {
        if (r.clase === 'aerea_cables') return fail('sin_tx', { item: equipName(r.e) });
        if (txUsados >= (nTx || 0)) return fail('transmisor', { item: equipName(r.e) });
        txUsados++;
      }
      // Dónde está en el plano (opcional): x, y enteros de 0 a 100; sin ellos, en la marca sugerida de la toma
      let gx = null, gy = null;
      if (x.x !== undefined || x.y !== undefined) {
        if (!Number.isInteger(x.x) || !Number.isInteger(x.y) || x.x < 0 || x.x > 100 || x.y < 0 || x.y > 100 || !g) return fail('formato');
        const m = g.marcas[p.key];
        if (!(m && m.nx === x.x && m.ny === x.y)) {
          const mal = puntoInvalido(g, CUERPO[r.clase] || 'mano', x.x, x.y, propia || x.w === 1);
          if (mal) return fail(mal[0], { item: equipName(r.e), zona: { k: 'cam.z.' + mal[1] } });
          gx = x.x; gy = x.y;
        }
      }
      let o;
      if (r.needs === 'piloto_dron') o = undefined;   // el dron lo vuela su piloto (sin piloto no llega aquí): no se elige a mano
      else if (x.o === 0 || x.o === null) o = 0;
      else if (x.o !== undefined) {
        const op = Number.isInteger(x.o) ? staff.find((q) => q.id === x.o) : null;
        const rol = op ? normRole(op.role) : null;
        const ok = op && (r.needs === 'camarografo' || r.needs === 'operador_ptz') && rol === r.needs
          && (rol === 'camarografo' ? !opUsado.has(op.id) : (ptzUso[op.id] || 0) < 4);
        if (!ok) fail('operador', { item: equipName(r.e) });
        else { o = op.id; if (rol === 'camarografo') opUsado.add(op.id); else ptzUso[op.id] = (ptzUso[op.id] || 0) + 1; }
      }
      camUsada.add(r);
      asg.set(p, { r, o, orden: pos.indexOf(p), x: gx, y: gy, w: propia ? undefined : x.w });
    });
    return { asg, error };
  }

  /* Automático: la mejor pareja posición-cámara por el tipo de cámara (como siempre) */
  function colocarAuto(pos, ready, staff, legado) {
    const left = ready.slice();
    // Operadores: se reparten mientras se eligen las cámaras, así una cámara que se quedaría sin nadie que la maneje
    // (una PTZ sin operador de robóticas, una segunda cámara sin segundo camarógrafo) no le quita el puesto a otra que sí rinde.
    let camOps = roleCount(staff, 'camarografo');
    let ptzCap = roleCount(staff, 'operador_ptz') * 4;
    const canOp = (r) => (r.needs === 'camarografo' ? camOps > 0 : r.needs === 'operador_ptz' ? ptzCap > 0 : true);
    // Puntaje de una cámara en una posición: cuánto encaja, su calidad y su estado; si nadie la puede manejar vale
    // mucho menos (rinde la mitad y además deja sin puesto a una que sí tendría operador)
    // Una cámara que nadie va a manejar solo se deja fija (en la mano o en una cerrada no sirve y resta)
    // (legado: el automático de antes del 28-oct, para los intentos en línea sin colocación)
    const score = legado ? (p, r) => fitOf(p.perfil, r) * (2 + r.effQ) * r.cond * (canOp(r) ? 1 : 0.25)
      : (p, r) => (posicionImposible(p.perfil, r.clase) || (!canOp(r) && (CAMR.sinOp[p.perfil] || CAMR.sinOp.otra) < 0.5) ? 0 : fitOf(p.perfil, r)) * (2 + r.effQ) * r.cond * (canOp(r) ? 1 : 0.25);
    const b0 = legado ? -1 : 0;
    const asg = new Map();
    let orden = 0;
    const tomar = (p, r) => {
      left.splice(left.indexOf(r), 1);
      if (canOp(r) && r.needs === 'camarografo') camOps--;
      else if (canOp(r) && r.needs === 'operador_ptz') ptzCap--;
      asg.set(p, { r, o: undefined, orden: orden++ });
    };
    // Posiciones obligatorias: cada vez la mejor pareja posición-cámara de todas (así la cámara de hombro va a la
    // posición al hombro y no a la fija, donde cualquier otra sirve)
    const pend = pos.filter((p) => !p.opcional);
    while (pend.length && left.length) {
      let bp = null, br = null, bs = b0;
      pend.forEach((p) => left.forEach((r) => { const sc = score(p, r); if (sc > bs) { bs = sc; bp = p; br = r; } }));
      if (!br) break;
      tomar(bp, br);
      pend.splice(pend.indexOf(bp), 1);
    }
    // Tomas extra (opcionales), en orden: con una cámara que encaje y que alguien maneje; sin nadie que la maneje, solo
    // si encaja casi perfecto (con su trípode o soporte llega a 1: una cámara "dejada" en su sitio rinde la mitad, pero suma como toma extra)
    pos.filter((p) => p.opcional && !p.aMano).forEach((p) => {
      let best = null, bs = b0;
      left.forEach((r) => { const sc = score(p, r); if (sc > bs) { bs = sc; best = r; } });
      const f = best ? fitOf(p.perfil, best) : 0;
      if (best && (canOp(best) ? f >= 0.5 : f >= 0.85)) tomar(p, best);
    });
    return asg;
  }

  /* Operadores: los elegidos a mano y, para el resto, los mejores libres en orden (primero las posiciones que se eligieron antes) */
  function asignarOperadores(asg, staff) {
    const de = (rol) => staff.filter((p) => normRole(p.role) === rol).sort(rankOp);
    const libres = { camarografo: de('camarografo'), piloto_dron: de('piloto_dron') };
    const ptz = de('operador_ptz');
    const ptzUso = {};
    asg.forEach((a) => {
      if (!(a.o > 0)) return;
      a.op = staff.find((p) => p.id === a.o) || null;
      if (!a.op) return;
      if (a.r.needs === 'camarografo') libres.camarografo = libres.camarografo.filter((p) => p.id !== a.o);
      else ptzUso[a.o] = (ptzUso[a.o] || 0) + 1;
    });
    [...asg.values()].sort((x, y) => x.orden - y.orden).forEach((a) => {
      if (a.op || a.o === 0) return;
      const nd = a.r.needs;
      if (nd === 'camarografo' || nd === 'piloto_dron') a.op = libres[nd].shift() || null;
      else if (nd === 'operador_ptz') {
        const op = ptz.find((q) => (ptzUso[q.id] || 0) < 4);
        if (op) { a.op = op; ptzUso[op.id] = (ptzUso[op.id] || 0) + 1; }
      }
    });
    // El piloto ya se contó al preparar el dron (sin piloto, el dron no vuela)
    asg.forEach((a) => { a.operado = !a.r.needs || a.r.needs === 'piloto_dron' || !!a.op; });
  }

  /* legado = true: un intento en línea sin colocación se evalúa como antes del 28-oct (automático, sin puntos de combos
     ni peso al aire, sin operador = la mitad), así el balance de la liga, copas y duelos no cambia hasta que se pueda colocar en línea */
  function planCams(c, equip, staff, col, legado) {
    const pos = positionsFor(c);
    const { ready, blocked } = readyCams(equip, staff);
    const t = EVENT_TYPES[c.type] || {};
    const manual = Array.isArray(col);
    const g = geoEvento(c);
    const leido = manual ? leerColocacion(pos, ready, staff, col, g, contarTx(equip)) : null;
    const asg = manual ? leido.asg : colocarAuto(pos, ready, staff, legado);
    asignarOperadores(asg, staff);
    const usados = [];
    // Accesorios: trípodes, gimbal, estabilizador corporal, jib y dolly mejoran el ajuste de su posición; los
    // transmisores de video vuelven inalámbrica una cámara al hombro (en el orden de las posiciones)
    const sup = (f) => equip.filter((e) => f(itemOf(e))).length;
    const S = { tripode: sup((it) => /^tripode/.test(it.subtipo)), gimbal: sup((it) => it.subtipo === 'gimbal'), steadicam: sup((it) => it.subtipo === 'steadicam'),
      jib: sup((it) => it.subtipo === 'jib'), dolly: sup((it) => it.subtipo === 'dolly'), tx: contarTx(equip) };
    const txTotal = S.tx;
    asg.forEach((a) => { if (a.w === 1) S.tx--; });   // primero, las que el jugador puso sin cable
    const repe = roleCount(staff, 'operador_repeticion') > 0;
    const cablero = roleCount(staff, 'cablero') > 0;
    const nec = GRANDE.includes(c.type) ? 2 : 1;
    const mueve = t.deporte || t.escenario || c.type === 'concierto';
    // Minicámaras (red del arco): si no llevas ninguna, la más barata de la tienda (para la pista "hay en la Bodega")
    const hayMini = ready.some((r) => CUERPO[r.clase] === 'mini');
    const miniTienda = hayMini || !(t.aMano || []).some((x) => x[2]) ? null : Object.keys(CATALOG)
      .filter((k) => !CATALOG[k].premium && !CATALOG[k].alquiler && !CATALOG[k].exclusivo && CUERPO[CLASE[CATALOG[k].subtipo]] === 'mini')
      .sort((x, y) => (CATALOG[x].minRep || 0) - (CATALOG[y].minRep || 0) || CATALOG[x].price - CATALOG[y].price || (x < y ? -1 : 1))[0] || null;
    let sysCams = 0;
    const out = pos.map((p, i) => {
      const m = g ? g.marcas[p.key] : null;
      const o = { key: p.key, nombre: p.nombre, ideal: p.ideal, perfil: p.perfil, opcional: p.opcional, toma: nombreToma(c, p, i),
        asignado: null, equipId: null, equipo: null, lente: null, q: 0, fit: 0, base: 0, ajuste: 0, mods: 0, operado: false, operador: null, razones: [],
        x: m ? m.nx : null, y: m ? m.ny : null, nx: m ? m.nx : null, ny: m ? m.ny : null, tx: m ? r2(m.tx * 100 / GW) : null, ty: m ? r2(m.ty * 100 / GH) : null,
        kind: m ? m.kind : null, movida: false, geo: 1, lenteFalta: false, aMano: !!p.aMano, libre: !!p.libre,
        nota: p.libre ? tx('cam.n.libre') : p.aMano ? tx(/^mini_/.test(p.key) ? 'cam.n.mini' : 'cam.n.contrario') : '' };
      if (p.solo && p.solo.includes('mini') && !hayMini && miniTienda) Object.assign(o, { compra: miniTienda, compraTexto: tx('cam.n.comprar', { item: CATALOG[miniTienda].name }) });
      const a = asg.get(p);
      if (!a) return o;
      const r = a.r;
      const R = [];
      const add = (k, pct, pp) => { R.push({ k, pct: Math.round(pct), p: pp || null }); };   // % de ajuste de la posición
      const pts = (k, n, pp) => { R.push({ k, pts: n, p: pp || null }); };                   // puntos de calidad
      const base = fitOf(p.perfil, r);
      let fit = base;
      const supOk = !['ptz', 'pov', 'dron', 'grua', 'aerea_cables', 'riel'].includes(r.clase);
      const subeA = (v) => { const d = Math.round((Math.min(1, v) - fit) * 100); fit = Math.min(1, Math.max(fit, v)); return d; };
      if (supOk && ['fija', 'tribuna', 'cerrada'].includes(p.perfil) && !r.box && S.tripode > 0) { S.tripode--; const d = subeA(fit + 0.1); if (d) add('cam.r.tripode', d); }
      else if (supOk && ['gimbal', 'movil'].includes(p.perfil) && S.gimbal > 0) { S.gimbal--; const d = subeA(fit + 0.15); if (d) add('cam.r.gimbal', d); }
      else if (supOk && p.perfil === 'hombro' && S.steadicam > 0) { S.steadicam--; const d = subeA(fit + 0.15); if (d) add('cam.r.estabilizador', d); }
      else if (supOk && p.perfil === 'grua' && S.jib > 0) { S.jib--; const d = subeA(0.85); if (d) add('cam.r.jib', d); }
      else if (supOk && p.perfil === 'riel' && S.dolly > 0) { S.dolly--; const d = subeA(0.85); if (d) add('cam.r.dolly', d); }
      const al = alcanceDe(r), cu = CUERPO[r.clase] || 'mano';
      const propia = transmiteSola(r);
      let inal = propia || a.w === 1;
      if (!inal && a.w !== 0 && S.tx > 0 && (cu === 'mano' || cu === 'cine') && ['hombro', 'gimbal', 'movil'].includes(p.perfil)) { S.tx--; inal = true; }
      const op = a.op || null;
      if (op && r.needs !== 'piloto_dron' && esImportante(p, i)) {
        const pct = Math.round((op.skill + tierBonus(op) - 3) * CAMR.op);
        if (pct) add(pct > 0 ? 'cam.r.op_bueno' : 'cam.r.op_flojo', pct, { nombre: nm(op), n: op.skill });
      }
      const fSinOp = legado ? 0.5 : CAMR.sinOp[p.perfil] || CAMR.sinOp.otra;
      if (!a.operado) add(fSinOp >= 0.6 ? 'cam.r.fija_sola' : 'cam.r.sin_operador', -Math.round((1 - fSinOp) * 100));
      // Dónde está en el plano (cámaras libres): factores contra la marca sugerida
      const gt = a.x != null && m ? geoToma(g, m, cu, a.x, a.y) : null;
      if (gt) {
        o.x = a.x; o.y = a.y; o.movida = true;
        gt.terms.forEach((x) => add(x.k, (x.f - 1) * 100, x.p));
      }
      // Reglas de la posición (puntos de calidad). El lente que pide la toma depende de la distancia (cámaras libres)
      const need0 = esLejana(p) ? nec : 0;
      const need = gt ? lenteGeo(m, need0, gt) : need0;
      if (need > 0) {
        if (al === 0) pts(need0 > 0 ? (t.deporte ? 'cam.r.corto_cancha' : 'cam.r.corto') : 'cam.g.lejos', -CAMR.cortoLejos);
        else if (al < need) pts('cam.r.zoom_corto', -(need - al) * CAMR.zoomCorto[p.perfil === 'cerrada' ? 1 : 0]);
      }
      o.lenteFalta = need > 0 && al < need;
      if (gt && need < need0 && (al === 0 || al < need0)) add('cam.g.llega', 0);
      o.geo = gt ? r2(clamp(gt.factor, 0.2, 1.15)) : 1;
      // Un sitio mejor que la marca sugerida suma puntos (lo que se nota al aire); uno peor resta por el ajuste
      if (gt && o.geo > 1.02 && a.operado) pts('cam.g.sitio', Math.min(CAMR.sitio, Math.round((o.geo - 1) * 20)) || 1);
      o.alto = gt ? gt.alto : null;
      o.tapada = gt ? gt.tapada : null;
      o.publico = gt ? gt.publico : false;
      if (i === 0 && t.deporte && p.perfil === 'tribuna' && al >= 2 && a.operado) pts('cam.r.principal_larga', CAMR.principalLarga);
      if (cu === 'ptz' && esReaccion(p)) pts('cam.r.ptz_reaccion', -CAMR.ptzReaccion);
      if (inal && mueve && a.operado && ['hombro', 'gimbal', 'movil'].includes(p.perfil) && cu !== 'dron') pts('cam.r.inalambrica', CAMR.inalambrica);
      else if (a.w === 1 && a.operado) pts('cam.r.sin_cable', CAMR.sinCable);
      if (p.perfil === 'aerea' && r.clase === 'dron') { if (c.outdoor) pts('cam.r.dron_afuera', CAMR.dronAfuera); else pts('cam.r.dron_adentro', -CAMR.dronAdentro); }
      if (r.clase === 'lenta' && !p.libre) { if (p.perfil !== 'lenta') pts('cam.r.lenta_fuera', -CAMR.lentaFuera); else if (repe && a.operado) pts('cam.r.lenta_repe', CAMR.lentaRepe); }
      if (OSCURO.includes(c.type) && !p.libre && p.perfil !== 'pov' && p.perfil !== 'movil' && SENSOR_CHICO.includes(r.clase)) pts('cam.r.sensor_chico', -CAMR.sensorChico);
      if (!a.operado && ['hombro', 'gimbal', 'movil'].includes(p.perfil) && r.needs) pts('cam.r.mano_sola', -CAMR.manoSola);
      if (a.operado && !inal && !cablero && (t.deporte || c.type === 'concierto') && p.perfil === 'hombro' && (cu === 'mano' || cu === 'cine')) pts('cam.r.cable', -CAMR.cable);
      if (isSystem(r.it)) sysCams++;
      usados.push(r.e.id); if (r.lens) usados.push(r.lens.id);
      return Object.assign(o, { asignado: r.e.type, equipId: r.e.id, equipo: equipName(r.e), lente: r.lens ? r.lens.type : null,
        q: r.effQ, cond: r.cond, base: r2(base), fit: r2(fit), operado: a.operado, box: r.box, alcance: al, cuerpo: cu, inalambrica: inal, propia, transmisor: inal && !propia, w: a.w,
        clase: r.clase, needs: r.needs, operador: op ? { id: op.id, name: nombrePersona(op), skill: op.skill, tier: op.tier || 'junior', owner: !!op.owner } : null,
        elegido: a.o, razones: R });
    });
    // Combos entre posiciones
    const p0 = out[0];
    const largo0 = p0 && p0.asignado && p0.alcance >= 2 && p0.operado;
    out.forEach((o) => {
      if (o.asignado && o.perfil === 'grua' && o.fit >= 0.8 && o.operado && largo0) o.razones.push({ k: 'cam.r.combo_grua', pts: CAMR.gruaPrincipal, p: null });
    });
    const esq = ESQUINAS[c.type];
    if (esq) {
      const e2 = esq.map((k) => out.find((o) => o.key === k));
      if (e2.every((o) => o && o.asignado && o.cuerpo === 'mano' && o.operado)) e2.forEach((o, n) => o.razones.push({ k: 'cam.r.combo_esquinas', pts: n ? 0 : CAMR.esquinas, p: null, par: true }));
    }
    // Fútbol, tomas a mano (28-oct): del lado contrario solo rinde lo que no es el juego en vivo (contracampo para el VAR
    // y las repeticiones, bancos y cambios); las minicámaras de la red dan el gol desde adentro del arco
    const sirve = (o) => o.asignado && o.aMano && o.fit * (o.geo || 1) >= 0.6;
    const repeOk = repe && hasReplayGear(equip);
    out.forEach((o) => {
      if (!sirve(o)) return;
      if (o.key === 'var' && o.operado) o.razones.push(repeOk ? { k: 'cam.r.var', pts: CAMR.var, p: null } : { k: 'cam.r.var_solo', pts: CAMR.varSolo, p: null });
      if (o.key === 'bancos' && o.operado) o.razones.push({ k: 'cam.r.bancos', pts: CAMR.bancos, p: null });
      if (/^mini_arco_/.test(o.key) && o.cuerpo === 'mini') o.razones.push({ k: 'cam.r.mini_arco', pts: CAMR.miniArco + (repeOk ? 1 : 0) + (GRANDE.includes(c.type) ? 1 : 0), p: null });
    });
    // Cámaras propias: suma cada una que alguien maneja, con vista despejada y en un ángulo nuevo (lejos de las demás)
    let nLibres = 0;
    out.forEach((o) => {
      if (!o.libre || !o.asignado) return;
      const P = aPx(o.x, o.y);
      o.repetida = out.some((q) => q !== o && q.asignado && q.kind !== 'aereo' && q.x != null && (!q.libre || out.indexOf(q) < out.indexOf(o))
        && Math.hypot(aPx(q.x, q.y)[0] - P[0], aPx(q.x, q.y)[1] - P[1]) < CAMR.libreSep);
      if (o.operado && !o.repetida && sirve(o)) o.razones.push({ k: 'cam.r.libre', pts: CAMR.libre[nLibres++] || 0, p: null });
    });
    // Cámaras libres: en deportes, la principal y las cerradas del mismo lado de la cancha o del ring (si una cruza el
    // eje, la acción cambia de dirección al cortar entre ellas)
    if (g && g.eje && p0 && p0.asignado) {
      const lado = (o) => { const py = o.y * GH / 100; return py < g.centro[1] - 14 ? -1 : py > g.centro[1] + 14 ? 1 : 0; };
      const l0 = lado(p0);
      if (l0) out.forEach((o, i) => { if (i > 0 && o.asignado && (o.movida || p0.movida) && g.marcas[o.key] && g.marcas[o.key].eje && lado(o) === -l0) { o.ejeCruzado = true; o.razones.push({ k: 'cam.g.eje', pts: -CAMR.eje, p: null }); } });
    }
    // Tu mejor camarógrafo en la posición clave (la cerrada en el fútbol, la torre en un concierto...)
    const clave = out.find((o) => o.key === CLAVE[c.type]) || null;
    const camOps = staff.filter((q0) => normRole(q0.role) === 'camarografo');
    if (clave && clave.asignado && clave.operador && clave.needs === 'camarografo' && camOps.length >= 2 && (c.cams || 1) >= 2) {
      // Solo cuenta si hay camarógrafos de distinto nivel (con todos iguales no hay a quién elegir)
      const niv = (q0) => q0.skill + tierBonus(q0);
      const top = Math.max(...camOps.map(niv));
      const yo = staff.find((q0) => q0.id === clave.operador.id);
      if (yo && niv(yo) >= top && camOps.some((q0) => niv(q0) < top)) clave.razones.push({ k: 'cam.r.estrella', pts: CAMR.estrella, p: { nombre: nm(yo) } });
    }
    // Ajuste final: el tipo de cámara + accesorios + operador (hasta el tope); sin nadie que la maneje rinde la mitad
    out.forEach((o) => {
      if (!o.asignado) return;
      o.mods = o.razones.filter((x) => typeof x.pct === 'number' && /^cam\.r\.op_/.test(x.k)).reduce((s0, x) => s0 + x.pct, 0);
      o.ajuste = r2(Math.min(CAMR.topeGeo, clamp(o.fit + o.mods / 100, 0, CAMR.tope) * (o.geo || 1)) * (o.operado ? 1 : legado ? 0.5 : (CAMR.sinOp[o.perfil] || CAMR.sinOp.otra)));
      o.razones.forEach((x) => { x.texto = tx(x.k, x.p || undefined); });
    });
    // Combos y fallas del plan (puntos de calidad), con los topes; más los del plan entero
    const combos = [];
    const suma = (k, n, posK, texto) => {
      let cb = combos.find((y) => y.k === k);
      if (!cb) { cb = { k, texto, pts: 0, pos: [] }; combos.push(cb); }
      cb.pts += n; if (posK && !cb.pos.includes(posK)) cb.pos.push(posK);
    };
    out.forEach((o) => o.razones.forEach((x) => { if (typeof x.pts === 'number') suma(x.k, x.pts, o.key, x.texto); }));
    combos.forEach((cb) => {
      if (cb.k === 'cam.r.inalambrica') cb.pts = Math.min(cb.pts, CAMR.inalambricaMax);
      if (cb.k === 'cam.r.sin_cable') cb.pts = Math.min(cb.pts, CAMR.sinCableMax);
      if (cb.k === 'cam.r.sensor_chico') cb.pts = Math.max(cb.pts, -CAMR.sensorMax);
      if (cb.k === 'cam.r.cable') cb.pts = Math.max(cb.pts, -CAMR.cableMax);
      if (cb.k === 'cam.g.eje') cb.pts = Math.max(cb.pts, -CAMR.ejeMax);
      if (cb.k === 'cam.g.sitio') cb.pts = Math.min(cb.pts, CAMR.sitioMax);
      if (cb.k === 'cam.r.mini_arco') cb.pts = Math.min(cb.pts, CAMR.miniMax);
    });
    const ok6 = (o) => o.asignado && o.ajuste >= 0.6;
    if ((c.cams || 1) >= 2) {
      const abierta = p0 && ok6(p0);
      const cerrada = out.some((o, i) => i > 0 && ok6(o) && (esLejana(o) || o.perfil === 'cerrada') && o.alcance >= nec);
      const reaccion = out.some((o, i) => i > 0 && ok6(o) && (esReaccion(o) || ['hombro', 'gimbal', 'movil'].includes(o.perfil)));
      if (abierta && cerrada && reaccion) suma('cam.c.completo', CAMR.set, null, tx('cam.c.completo'));
      if (!p0 || !p0.asignado || p0.ajuste < 0.4) suma('cam.c.sin_general', -CAMR.sinGeneral, p0 ? p0.key : null, tx('cam.c.sin_general'));
    }
    // Peso "al aire" de cada posición: la principal y la posición clave salen más (ahí conviene la mejor cámara)
    out.forEach((o, i) => { o.aire = i === 0 || o.key === CLAVE[c.type] ? CAMR.aire : 1; });
    // Tomas clave (la lista con ✓ / ✗ del plano): bien cubierta si rinde 60 % o más, el lente llega y no cruza el eje;
    // si no, lo primero que conviene arreglar
    out.forEach((o) => {
      const gk = (k) => o.razones.some((x) => x.k === k && x.pct < 0);
      o.ok = !!(o.asignado && o.ajuste >= 0.6 && !o.lenteFalta && !o.ejeCruzado && !o.tapada && !o.repetida && !(o.libre && !o.operado));
      o.pista = !o.asignado ? 'sin_cam' : !o.operado ? 'operador' : o.lenteFalta ? 'lente' : o.tapada ? 'tapada' : o.repetida ? 'repetida' : o.ejeCruzado ? 'eje'
        : o.publico ? 'publico' : gk('cam.g.angulo') ? 'angulo' : gk('cam.g.cerca') ? 'cerca' : gk('cam.g.bajo') ? 'bajo' : o.fit < 0.6 ? 'tipo' : null;
      o.pistaTexto = o.pista ? tx('cam.p.' + o.pista, { ideal: o.ideal || '' }) : '';
    });
    const req = out.filter((p) => !p.opcional);
    const cubiertas = req.filter((p) => p.asignado).length;
    const camaras = ready.map((r) => ({ equipId: r.e.id, tipo: r.e.type, nombre: equipName(r.e), clase: r.clase, cuerpo: CUERPO[r.clase] || 'mano',
      alcance: alcanceDe(r), lente: r.lens ? r.lens.type : null, lenteId: r.lens ? r.lens.id : null, needs: r.needs, q: r.effQ, propia: transmiteSola(r), en: (out.find((o) => o.equipId === r.e.id) || {}).key || null }));
    return {
      positions: out, cubiertas, total: req.length,
      ajusteMedio: req.length ? r2(req.reduce((a, p) => a + p.ajuste, 0) / req.length) : 0,
      bloqueados: blocked, usados, sistema: sysCams, sinOperador: req.filter((p) => p.asignado && !p.operado).length,
      manual, error: leido && leido.error ? { motivo: leido.error[0], texto: tx('msg.col.' + leido.error[0], leido.error[1] || undefined) } : null,
      libres: nLibres, tx: { total: txTotal, usados: out.filter((o) => o.transmisor).length }, combos, puntosCombos: combos.reduce((a, x) => a + x.pts, 0), camaras,
      colocacion: out.filter((o) => o.asignado).map((o) => Object.assign({ p: o.key, e: o.equipId }, o.needs === 'piloto_dron' ? {} : { o: o.operador ? o.operador.id : 0 }, o.movida ? { x: o.x, y: o.y } : {}, o.w !== undefined ? { w: o.w } : {})),
      tomasOk: req.filter((p) => p.ok).length, lugar: g ? g.lugar : null,
    };
  }

  /* ¿Se puede salir al aire con esta colocación? (lo usan startEvent y el validador de intentos en línea)
     Cámaras que no llevas, que no funcionan, repetidas, en una posición imposible o con un operador que no sirve. */
  function validarColocacion(s, c, equipIds, staffIds, col) {
    if (col === null || col === undefined) return { ok: true };
    const mal = (motivo, p) => ({ ok: false, motivo, msg: tx('msg.col.' + motivo, p || undefined) });
    if (!c) return mal('formato');
    if (!Array.isArray(col) || col.length > CAMR.maxColocacion) return mal('formato');
    const ids = Array.isArray(equipIds) ? equipIds : [];
    for (const x of col) {
      if (!x || typeof x !== 'object' || !Number.isInteger(x.e)) return mal('formato');
      const e = s.equip.find((q) => q.id === x.e);
      if (!e || !ids.includes(x.e)) return mal('no_llevado', { id: x.e });
      if (!CATALOG[e.type] || !isCamLike(itemOf(e))) return mal('no_camara', { item: equipName(e) });
    }
    const staff = staffIds ? staffOf(s, staffIds) : s.staff.slice();
    const equip = conDentro(s, equipOf(s, ids), staff);
    const { ready } = readyCams(equip, staff);
    const { error } = leerColocacion(positionsFor(c), ready, staff, col, geoEvento(c), contarTx(equip));
    return error ? mal(error[0], error[1]) : { ok: true };
  }

  /* ---------- Ayudas para el jugador: qué cámara o qué lente le falta y dónde conseguirlo ---------- */
  const LENTE_DE = { lente_b4: 'lente_eng', lente_cine: 'lente_cine', lente_mft: 'lente_mft' };
  const enTienda = (k) => { const it = CATALOG[k]; return it && !it.premium && !it.exclusivo && !it.alquiler; };
  // El lente que necesita una cámara de ese tipo y que todavía no tienes (o null si no necesita o ya hay uno libre).
  // extra = 1 cuando la cámara aún no es tuya (antes de comprarla). Devuelve { subtipo, key (el más barato de la tienda),
  // bloqueado (falta fama), precio }.
  function lenteFaltante(s, type, extra) {
    const it = CATALOG[type];
    if (!it || it.incluyeLente) return null;
    const rq = (it.requiere || []).find((r) => LENTE_DE[r]);
    if (!rq) return null;
    const sub = LENTE_DE[rq];
    const lentes = s.equip.filter((e) => CATALOG[e.type] && CATALOG[e.type].subtipo === sub).length;
    const camaras = s.equip.filter((e) => { const c = CATALOG[e.type]; return c && !c.incluyeLente && (c.requiere || []).includes(rq); }).length + (extra || 0);
    if (lentes >= camaras) return null;
    const ops = Object.keys(CATALOG).filter((k) => enTienda(k) && enVenta(s, k) && CATALOG[k].subtipo === sub)
      .sort((a, b) => ((CATALOG[a].minRep > s.rep) - (CATALOG[b].minRep > s.rep)) || CATALOG[a].price - CATALOG[b].price);
    const key = ops[0] || null;
    return { subtipo: sub, key, bloqueado: key ? CATALOG[key].minRep > s.rep : true, precio: key ? CATALOG[key].price : 0, minRep: key ? CATALOG[key].minRep : 0 };
  }
  /* Lo que le falta a un equipo para funcionar, contando lo que ya tienes: lentes, el cuerpo de cámara de un lente, la
     fibra, el adaptador y el soporte del lente box, el generador, la unidad móvil y el personal que lo maneja.
     extra = 1 cuando el equipo todavía no es tuyo (antes de comprarlo). Devuelve una lista (vacía si no falta nada):
       { req, tipo: 'equipo', key (lo más barato de la tienda, primero lo que ya desbloqueaste), precio, minRep, bloqueado,
         cat (categoría de la Bodega), creditos: [claves que también lo cubren y se canjean con créditos] }
       { req, tipo: 'personal', rol }
     No cambia nada del estado. */
  const LENTE_B4 = (it) => it.subtipo === 'lente_eng';
  const CAM_SIS = (it) => it.cat === 'cam' && isSystem(it) && !it.incluyeLente;
  const DEPS = {
    lente_b4: { da: LENTE_B4, modo: 'suma', salta: (it) => it.incluyeLente },
    lente_cine: { da: (it) => it.subtipo === 'lente_cine', modo: 'suma', salta: (it) => it.incluyeLente },
    lente_mft: { da: (it) => it.subtipo === 'lente_mft', modo: 'suma', salta: (it) => it.incluyeLente },
    cable_fibra_smpte: { da: (it) => it.subtipo === 'cable_fibra_smpte', modo: 'suma', por: 2, salta: (it) => it.incluyeFibra },
    montura_b4: { da: (it) => it.cat === 'cam' && (it.requiere || []).includes('lente_b4') && !it.incluyeLente, modo: 'suma' },
    cam_sistema: { da: CAM_SIS, modo: 'max' },
    cam_sistema_4k: { da: (it) => CAM_SIS(it) && (it.subtipo === 'sistema_4k' || it.subtipo === 'super_lenta'), modo: 'uno' },
    adaptador_lente_box: { da: (it) => it.subtipo === 'adaptador_lente_box', modo: 'max' },
    soporte_pesado: { da: (it) => it.subtipo === 'soporte_pesado', modo: 'max' },
    vehiculo_ob: { da: (it) => isOB(it), modo: 'uno' },
    generador: { da: (it) => it.subtipo === 'generador_diesel', modo: 'uno' },
  };
  // ¿Alcanza lo que hay (tienen) para lo que piden los equipos de `piden` de ese requisito? it0: el equipo que se mira
  function cubreReq(req, it0, piden0, tienen) {
    const d = DEPS[req];
    const piden = piden0.filter((it) => (it.requiere || []).includes(req) && !(d.salta && d.salta(it)));
    let need;
    if (d.modo === 'suma') need = piden.length;
    else if (d.modo === 'max') { const g = {}; piden.forEach((it) => { g[it.subtipo] = (g[it.subtipo] || 0) + 1; }); need = Math.max(0, ...Object.values(g)); }
    else need = piden.length ? 1 : 0;
    let have = tienen.filter((it) => d.da(it)).length * (d.por || 1);
    // Un lente box también sirve de lente B4 para una cámara de sistema (si hay con qué montarlo)
    if (req === 'lente_b4' && isSystem(it0)) have += Math.min(tienen.filter((it) => it.subtipo === 'lente_box').length, tienen.filter(CAM_SIS).length);
    return have >= need;
  }
  // Lo que cubre un requisito en la tienda: primero lo que ya desbloqueaste y lo más barato
  const masBarato = (s, d) => Object.keys(CATALOG).filter((k) => enTienda(k) && enVenta(s, k) && d.da(CATALOG[k]))
    .sort((a, b) => ((CATALOG[a].minRep > s.rep) - (CATALOG[b].minRep > s.rep)) || CATALOG[a].price - CATALOG[b].price);
  function dependencias(s, type, extra) {
    const it0 = CATALOG[type];
    if (!it0 || !s) return [];
    const mios = (s.equip || []).map((e) => CATALOG[e.type]).filter(Boolean);
    (s.equip || []).forEach((e) => dentroDe(e).forEach((x) => mios.push(CATALOG[x.type])));
    if (extra) mios.push(it0);
    const out = [];
    (it0.requiere || []).forEach((req) => {
      const rol = ROLE_KEYS.includes(normRole(req)) ? normRole(req) : null;
      if (rol) {
        if (!(s.staff || []).some((p) => normRole(p.role) === rol)) out.push({ req, tipo: 'personal', rol });
        return;
      }
      const d = DEPS[req];
      if (!d || (d.salta && d.salta(it0))) return;
      if (cubreReq(req, it0, mios, mios)) return;
      const ops = masBarato(s, d);
      const key = ops[0] || null;
      const creditos = Object.keys(CATALOG).filter((k) => { const x = CATALOG[k]; return enVenta(s, k) && (x.premium || x.exclusivo) && !x.vip && Number(x.creditos) > 0 && d.da(x); });
      out.push({ req, tipo: 'equipo', key, precio: key ? CATALOG[key].price : 0, minRep: key ? CATALOG[key].minRep : 0,
        bloqueado: key ? CATALOG[key].minRep > s.rep : true, cat: key ? CATALOG[key].cat : (creditos[0] ? CATALOG[creditos[0]].cat : null), creditos });
    });
    return out;
  }
  /* Lo que le falta a una unidad móvil para salir a trabajar, según las cámaras y equipos que lleva montados (dimi, 24-dic):
     lentes, trípodes, fibra (una por cada 2 cámaras de sistema), lo que pide la propia móvil (generador) y lo que siempre se
     usa (micrófonos, internet, energía y protección para la lluvia). Cuenta lo de adentro. Devuelve solo lo que falta:
     [{ req (requisito) o cat (categoría), n (lleva), max (necesita), mios: [ids sueltos en la bodega que sirven, el mejor
     primero], key (lo más barato de la tienda, o null), precio, fama (la que pide, si te falta) }] */
  const CON_TRIPODE = ['consumo', 'camcorder', 'camcorder_sdi', 'estudio', 'cine', 'sistema', 'lenta'];
  function faltaMovil(s, van) {
    const m = van && movilDe(van.type);
    if (!m || !m.extras) return [];
    const lleva = equipoDentro(van).map((k) => CATALOG[k]).concat(extrasDe(s, van.id).map(itemOf));
    const cams = lleva.filter((it) => lugarEnMovil(it) === 'cam');
    const sueltos = s.equip.filter((e) => CATALOG[e.type] && sePuedeMontar(itemOf(e)) && !montadoEn(s, e))
      .sort((a, b) => (itemOf(b).q * 100 + b.condition) - (itemOf(a).q * 100 + a.condition));
    const out = [];
    const mira = (id, da, max, extra) => {
      const n = lleva.filter(da).length + (extra || 0);
      if (n >= max) return;
      const key = masBarato(s, { da })[0] || null;
      out.push(Object.assign({}, id, { n, max, mios: sueltos.filter((e) => da(itemOf(e))).map((e) => e.id), key, precio: key ? CATALOG[key].price : 0,
        fama: key && CATALOG[key].minRep > s.rep ? CATALOG[key].minRep : 0 }));
    };
    mira({ cat: 'cam' }, (it) => lugarEnMovil(it) === 'cam', 1);
    const box = Math.min(...['lente_box', 'adaptador_lente_box', 'soporte_pesado'].map((x) => lleva.filter((it) => it.subtipo === x).length), cams.filter(CAM_SIS).length);
    ['lente_b4', 'lente_cine', 'lente_mft', 'cable_fibra_smpte', 'adaptador_lente_box', 'soporte_pesado', 'generador'].forEach((req) => {
      const d = DEPS[req], piden = lleva.concat(CATALOG[van.type]).filter((it) => (it.requiere || []).includes(req) && !(d.salta && d.salta(it))).length;
      if (piden) mira({ req }, d.da, d.modo === 'uno' ? 1 : Math.ceil(piden / (d.por || 1)), req === 'lente_b4' ? box : 0);
    });
    mira({ cat: 'support' }, (it) => lugarEnMovil(it) === 'tripode', cams.filter((it) => CON_TRIPODE.includes(CLASE[it.subtipo])).length);
    ['mics', 'internet', 'power', 'rain'].forEach((cat) => { if (cat !== 'power' || !out.some((x) => x.req === 'generador')) mira({ cat }, (it) => it.cat === cat, 1); });
    return out;
  }
  /* Combo con créditos (js/datos.js COMBO_CREDITOS): las piezas de la tienda y los roles que puede necesitar un equipo
     (lo que pide y lo que piden esas piezas, hasta 3 niveles). Es una lista amplia (todas las opciones que sirven, no solo
     la más barata). El servidor usa lo mismo (server/bin/catalogo_juego.php → CatalogoJuego::COMBOS). { equipos, roles } */
  function opcionesDependencia(req) {
    const d = DEPS[req];
    return d ? Object.keys(CATALOG).filter((k) => enTienda(k) && d.da(CATALOG[k])).sort() : [];
  }
  /* Qué necesita cada equipo tuyo para usarse en este evento y si ya va (para la lista de la preparación). Devuelve
     { id: [{ rol | key, estado }] }: 'va' (está elegido y le alcanza), 'tienes' (es tuyo pero falta elegirlo), 'ocupado'
     (los que tienes ya los usa otro equipo elegido) o 'falta' (no lo tienes). key = la pieza: la elegida, la tuya sin elegir o la más barata de la tienda.
     plan: el plan de cámaras ya calculado (opcional). No cambia nada del estado. */
  const ROL_DE_CAT = { switcher: 'director', audio: 'sonidista', encoder: 'tecnico_transmision' };
  function rolesDeEquipo(it) {
    const out = (it.requiere || []).map(normRole).filter((r) => ROLE_KEYS.includes(r));
    const op = isCamLike(it) ? manejaCamara(it, CLASE[it.subtipo]) : ROL_DE_CAT[it.cat];
    if (op && !out.includes(op)) out.push(op);
    return out;
  }
  function necesidades(s, c, equipIds, staffIds, plan) {
    const van = new Set(equipIds), genteVa = new Set(staffIds);
    const libres = (s.equip || []).filter((e) => CATALOG[e.type]);
    const puestos = libres.filter((e) => van.has(e.id));
    const dentro = conDentro(s, puestos, s.staff.filter((p) => genteVa.has(p.id))).filter((e) => e.fijo);   // lo que ya trae la móvil que va
    const pl = plan && Array.isArray(plan.bloqueados) && Array.isArray(plan.positions) ? plan : cameraPlan(s, c, [...van], [...genteVa]);
    const bloq = {}; (pl.bloqueados || []).forEach((b) => { bloq[b.equipId] = b.motivo; });
    const operadas = new Set((pl.positions || []).filter((p) => p.asignado && p.operado).map((p) => p.equipId));
    const out = {};
    libres.forEach((e) => {
      const it = itemOf(e), va = van.has(e.id), lista = [];
      const con = (va ? puestos : puestos.concat(e)).concat(dentro);   // lo elegido, contando este equipo
      (it.requiere || []).forEach((req) => {
        const d = DEPS[req];
        if (!d || (d.salta && d.salta(it))) return;
        const sinLente = bloq[e.id] === 'sin_lente' && !!LENTE_DE[req];
        const alcanza = (xs) => cubreReq(req, it, con.map(itemOf), xs.map(itemOf));
        const mia = libres.find((x) => !van.has(x.id) && x.id !== e.id && d.da(itemOf(x)));
        let estado = 'falta', key = null;
        // Una cámara elegida que el plan sí puede usar ya tiene sus piezas, aunque a otra igual le falten
        if ((va && isCamLike(it) && !bloq[e.id]) || (!sinLente && alcanza(con))) { estado = 'va'; key = (con.find((x) => x.id !== e.id && d.da(itemOf(x))) || {}).type || null; }
        else if (mia && (sinLente || alcanza(libres))) { estado = 'tienes'; key = mia.type; }
        else { const usada = libres.find((x) => x.id !== e.id && d.da(itemOf(x))); if (usada) { estado = 'ocupado'; key = usada.type; } }
        if (!key) key = masBarato(s, d)[0] || Object.keys(CATALOG).find((k) => d.da(CATALOG[k])) || null;   // lo que no está en la tienda también se nombra
        if (key) lista.push({ key, estado });
      });
      rolesDeEquipo(it).forEach((rol) => {
        // Camarógrafos y pilotos manejan una cámara cada uno; un operador PTZ, cuatro; los demás puestos, uno basta
        const cam = isCamLike(it) && manejaCamara(it, CLASE[it.subtipo]) === rol;
        const need = cam ? Math.ceil(con.filter((x) => isCamLike(itemOf(x)) && rolesDeEquipo(itemOf(x)).includes(rol)).length / (rol === 'operador_ptz' ? 4 : 1)) : 1;
        const gente = (s.staff || []).filter((p) => normRole(p.role) === rol);
        const llevas = gente.filter((p) => genteVa.has(p.id)).length;
        lista.push({ rol, estado: (cam && va && operadas.has(e.id)) || llevas >= need ? 'va' : gente.length > llevas ? 'tienes' : gente.length ? 'ocupado' : 'falta' });
      });
      out[e.id] = lista;
    });
    return out;
  }
  /* Piezas TUYAS (de la bodega, sin marcar) que hacen funcionar una cámara elegida que no se puede usar: su lente y, si
     también le falta, la fibra (o el generador / el servidor de repeticiones). Prueba con el plan de verdad: primero la
     de mejor calidad. Devuelve los ids que hay que agregar, o [] si con lo que tienes no alcanza (entonces hay que comprar).
     No cambia nada del estado. */
  const PIEZA_DE = {
    sin_lente: (it, cam) => (cam.requiere || []).some((r) => LENTE_DE[r] && it.subtipo === LENTE_DE[r]),
    sin_fibra: (it) => it.subtipo === 'cable_fibra_smpte',
    sin_generador: (it) => it.subtipo === 'generador_diesel',
  };
  function piezasParaCamara(s, c, equipIds, staffIds, camId) {
    const cam = (s.equip || []).find((e) => e.id === camId);
    if (!c || !cam || !CATALOG[cam.type]) return [];
    const ids = [...new Set(equipIds.concat(camId))], extra = [];
    const bloqueos = () => cameraPlan(s, c, ids.concat(extra), staffIds).bloqueados;
    let bl = bloqueos();
    for (let n = 0; n < 4; n++) {
      const b = bl.find((x) => x.equipId === camId);
      if (!b) return extra;
      const sirve = PIEZA_DE[b.motivo];
      if (!sirve) return [];
      const pieza = s.equip.filter((e) => CATALOG[e.type] && !ids.includes(e.id) && !extra.includes(e.id) && sirve(itemOf(e), itemOf(cam)))
        .sort((x, y) => (itemOf(y).q * 100 + y.condition) - (itemOf(x).q * 100 + x.condition))[0];
      if (!pieza) return [];
      extra.push(pieza.id);
      bl = bloqueos();
    }
    return bl.some((x) => x.equipId === camId) ? [] : extra;
  }
  /* Los lentes TUYOS que puede llevar una cámara elegida, para que el jugador escoja: uno por modelo (el de mejor estado),
     del mejor al más simple. [{ type, id, ids (el lente y lo que haga falta: adaptador, soporte, fibra), q, condition }]
     cambiar = true: la cámara ya lleva un lente y se buscan otros modelos que de verdad le quedarían puestos a ella. */
  function opcionesLente(s, c, equipIds, staffIds, camId, cambiar) {
    const cam = (s.equip || []).find((e) => e.id === camId), it = cam && CATALOG[cam.type];
    const rq = it && !it.incluyeLente && (it.requiere || []).find((r) => LENTE_DE[r]);
    if (!c || !rq) return [];
    let ids = [...new Set(equipIds.concat(camId))];
    const actual = cambiar ? (cameraPlan(s, c, ids, staffIds).camaras.find((x) => x.equipId === camId) || {}).lenteId : null;
    if (cambiar && !actual) return [];
    const tipoActual = actual ? s.equip.find((e) => e.id === actual).type : null;
    ids = ids.filter((x) => x !== actual);
    const libres = (f) => s.equip.filter((e) => CATALOG[e.type] && !ids.includes(e.id) && f(itemOf(e))).sort((a, b) => b.condition - a.condition);
    const modelos = new Set(), out = [];
    libres((x) => x.subtipo === LENTE_DE[rq] || (rq === 'lente_b4' && isSystem(it) && x.subtipo === 'lente_box')).forEach((e) => {
      if (modelos.has(e.type) || e.type === tipoActual) return;
      modelos.add(e.type);
      const pone = [e.id];
      if (itemOf(e).subtipo === 'lente_box') {
        // Cada lente box usa su adaptador y su soporte: se suma uno de cada uno si queda libre
        ['adaptador_lente_box', 'soporte_pesado'].forEach((sub) => { const x = libres((y) => y.subtipo === sub)[0]; if (x) pone.push(x.id); });
      }
      const con = ids.concat(pone), resto = piezasParaCamara(s, c, con, staffIds, camId);
      const queda = cameraPlan(s, c, con.concat(resto), staffIds).camaras.find((x) => x.equipId === camId);
      if (!queda || ((cambiar || itemOf(e).subtipo === 'lente_box') && queda.lenteId !== e.id)) return;
      out.push({ type: e.type, id: e.id, ids: pone.concat(resto), quita: actual, q: itemOf(e).q, condition: e.condition });
    });
    return out.sort((a, b) => b.q - a.q || b.condition - a.condition);
  }
  function comboDe(type) {
    const equipos = new Set(), roles = new Set();
    let cola = [type];
    const visto = new Set([type]);
    for (let n = 0; n < 3 && cola.length; n++) {
      const sig = [];
      cola.forEach((t) => ((CATALOG[t] && CATALOG[t].requiere) || []).forEach((req) => {
        const rol = ROLE_KEYS.includes(normRole(req)) ? normRole(req) : null;
        if (rol) { roles.add(rol); return; }
        opcionesDependencia(req).forEach((k) => { equipos.add(k); if (!visto.has(k)) { visto.add(k); sig.push(k); } });
      }));
      cola = sig;
    }
    return { equipos: [...equipos].sort(), roles: [...roles].sort() };
  }
  const creditosJuego = (k) => (CATALOG[k] && enTienda(k) && typeof D.creditosJuego === 'function' ? D.creditosJuego(CATALOG[k].price) : 0);
  // La cámara de la tienda que mejor cubre una posición de ese perfil y que ya puedes comprar (fama), sin lentes ni
  // accesorios aparte: la que mejor encaja y, entre iguales, la más barata. null si ninguna encaja mejor que `minFit`.
  function camaraParaPerfil(s, perfil, minFit) {
    const row = FIT[perfil] || FIT.fija;
    let best = null, bf = typeof minFit === 'number' ? minFit : 0;
    Object.keys(CATALOG).filter((k) => enTienda(k) && enVenta(s, k) && CATALOG[k].cat === 'cam' && CATALOG[k].minRep <= s.rep && !(CATALOG[k].requiere || []).length)
      .sort((a, b) => CATALOG[a].price - CATALOG[b].price)
      .forEach((k) => { const f = row[CLASE[CATALOG[k].subtipo]] || 0; if (f > bf + 1e-9) { bf = f; best = k; } });
    return best ? { key: best, fit: bf, precio: CATALOG[best].price } : null;
  }

  /* ---------- Calidad base del evento ---------- */
  const STORY_SUPPORT_KEY = { lanzamiento: 'parte.apoyo.lanzamiento', ligapro: 'parte.apoyo.ligapro', final: 'parte.apoyo.final' };
  function computeQuality(s, contract, staff, equip, col) {
    const Q = BALANCE.quality;
    const parts = [];
    const add = (key, pts, p) => { parts.push([tx(key, p), pts, key]); return pts; };
    let q = add('parte.base', Q.base);
    staff = staff.filter((p) => p);
    equip = equip.filter((e) => CATALOG[e.type]);
    const propio = equip;
    equip = conDentro(s, equip, staff);   // lo que trae adentro la unidad móvil también cuenta
    const diff = contract.diff || 1;
    const t = EVENT_TYPES[contract.type] || EVENT_TYPES.misa;
    // Plan de cámaras
    const legado = esIntento(s) && !Array.isArray(col);
    const plan = planCams(contract, equip, staff, col, legado);
    const req = plan.positions.filter((p) => !p.opcional);
    const N = Math.max(1, req.length);
    const cover = Math.round(Q.cover * req.reduce((a, p) => a + p.ajuste, 0) / N);
    q += add('parte.camaras', cover, { a: plan.cubiertas, n: N, p: Math.round(plan.ajusteMedio * 100) });
    if (plan.sinOperador) parts.push([tx('parte.sin_operador', { n: plan.sinOperador }), 0, 'parte.sin_operador']);
    // Combos del plan de cámaras entero (abierta + cerrada + reacción, sin plano general)
    if (!legado) plan.combos.forEach((cb) => { if (cb.pts) q += add(cb.k, cb.pts); });
    plan.bloqueados.slice(0, 3).forEach((b) => parts.push([b.texto, 0, 'bloq.' + b.motivo]));
    const asg = req.filter((p) => p.asignado);
    // La calidad de las cámaras pesa según cuánto sale al aire cada posición (la principal y la clave, el doble)
    const aire = (p) => (legado ? 1 : p.aire || 1);
    const pesoAire = asg.reduce((a, p) => a + aire(p), 0);
    const camQ = asg.length ? asg.reduce((a, p) => a + p.q * p.cond * aire(p), 0) / pesoAire : 0;
    q += add('parte.calidad_camaras', Math.round(camQ * Q.camPerQ));
    // (las tomas a mano del fútbol tienen sus propios puntos: contracampo, bancos, minicámaras)
    const extras = plan.positions.filter((p) => p.opcional && !p.aMano && p.asignado && p.ajuste >= 0.5).length;
    if (extras) q += add('parte.extras', Math.min(Q.extraMax, extras) * Q.extraPos, { n: extras });

    const maxQ = (f) => equip.filter((e) => f(itemOf(e))).reduce((m, e) => Math.max(m, itemOf(e).q), 0);
    const ob = maxQ((it) => isOB(it));
    if (contract.cams >= 2) {
      const d = bestOf(staff, 'director');
      const sw = Math.max(maxQ((it) => it.cat === 'switcher'), ob);
      let pts, key;
      if (d && sw) { pts = Math.round((d.skill + tierBonus(d)) * Q.dirSkill + sw * Q.swPerQ); key = 'parte.director_switcher'; }
      else if (sw) { pts = 0; key = 'parte.switcher_sin_director'; }
      else { pts = -(Q.noSwitcher[0] + diff * Q.noSwitcher[1]); key = 'parte.sin_switcher'; }
      q += add(key, pts);
    }
    if (contract.audio) {
      const a = bestOf(staff, 'sonidista');
      const cons = Math.max(maxQ((it) => it.cat === 'audio'), ob ? ob - 1 : 0);
      let pts, key;
      if (cons && a) { pts = Q.audioBase + (a.skill + tierBonus(a)) * Q.audioSkill + cons * Q.consPerQ; key = 'parte.sonidista_consola'; }
      else if (cons) { pts = Q.consOnly; key = 'parte.consola_sin_sonidista'; }
      else { pts = -(Q.noConsole[0] + diff * Q.noConsole[1]); key = 'parte.sin_consola'; }
      const mic = maxQ((it) => it.cat === 'mics');
      if (mic) pts += Q.micBase + mic * Q.micPerQ;
      q += add(key, Math.round(pts));
    }
    if (contract.stream) {
      const tt = bestOf(staff, 'tecnico_transmision');
      const enc = equip.some((e) => itemOf(e).cat === 'encoder' || itemOf(e).subtipo === 'satelite');
      const canSend = enc || equip.some((e) => itemOf(e).cat === 'switcher') || ob > 0;
      let pts, key;
      if (canSend && tt) { pts = Q.streamBase + (tt.skill + tierBonus(tt)) * Q.streamSkill + (enc ? Q.encoderBonus : 0); key = 'parte.tecnico_equipo'; }
      else if (canSend) { pts = Q.streamOnly; key = 'parte.equipo_sin_tecnico'; }
      else { pts = -(Q.noStream[0] + diff * Q.noStream[1]); key = 'parte.sin_equipo_transmision'; }
      q += add(key, Math.round(pts));
    }
    // Repeticiones y gráficos (lo piden los deportes y los eventos con marcador)
    const rq = crewReq(contract, equip);
    const special = (role, has, gearQ, kOk, kNoOp, kNone, base, perQ) => {
      const need = (rq[role] || [0, 0]);
      const op = bestOf(staff, role);
      if (!need[1] && !has) return;
      if (has && op) q += add(kOk, Math.round(base + Math.max(1, gearQ) * perQ + tierBonus(op)));
      else if (has && !op) q += add(kNoOp, -Q.gearNoOp);
      else if (need[0] >= 1) q += add(kNone, -(Q.missingSpecial[0] + diff * Q.missingSpecial[1]));
    };
    special('operador_repeticion', hasReplayGear(equip), maxQ((it) => it.cat === 'replay'), 'parte.repeticiones', 'parte.repeticiones_sin_operador', 'parte.sin_repeticiones', Q.replayBase, Q.replayPerQ);
    special('operador_graficos', hasGfxGear(equip), maxQ((it) => it.cat === 'graphics'), 'parte.graficos', 'parte.graficos_sin_operador', 'parte.sin_graficos', Q.gfxBase, Q.gfxPerQ);
    // Cámaras de sistema: sin shader se ven con colores distintos
    if (plan.sistema) {
      if (bestOf(staff, 'shader')) q += add('parte.shader', Q.shaderOk);
      else q += add('parte.sin_shader', -(Q.shader + plan.sistema * Q.shaderPerCam), { n: plan.sistema });
    }
    // Intercom en eventos grandes
    if (diff >= 4 && contract.cams >= 3) {
      const ic = equip.some((e) => itemOf(e).cat === 'intercom' && itemOf(e).subtipo !== 'radio') || ob > 0; // las radios no bastan
      q += add(ic ? 'parte.intercom' : 'parte.sin_intercom', ic ? Q.intercom : -Q.intercom);
    }
    // Falta de personal (roles que no se cuentan arriba)
    const C = BALANCE.crew;
    const counted = ['camarografo', 'director', 'sonidista', 'tecnico_transmision', 'operador_repeticion', 'operador_graficos', 'shader', 'operador_ptz', 'piloto_dron'];
    ROLE_KEYS.forEach((role) => {
      if (counted.includes(role)) return;
      const need = rq[role];
      if (!need || !need[1]) return;
      let a = roleCount(staff, role);
      if (role === 'productor' && !a && staff.some((p) => p.owner)) a = 1; // el dueño hace de productor
      if (a < need[0]) {
        const miss = Math.min(C.faltaCap, need[0] - a);
        q += add('parte.falta_rol', -Math.round(miss * (C.falta + diff * C.faltaDiff)), { rol: ROLES[role].name, a, min: need[0] });
      } else if (a < need[1] && diff >= C.justoMinDiff) {
        q += add('parte.justo_rol', -C.justo, { rol: ROLES[role].name, a, ideal: need[1] });
      }
    });
    // Contrato internacional: lo que no cumples (sin contar lo obligatorio) resta
    if (contract.internacional && INTL_KINDS[contract.kind]) {
      const ctx = { c: contract, staff, equip };
      INTL_KINDS[contract.kind].requisitos.forEach((k) => {
        const R = REQUISITOS[k];
        if (!R.obligatorio && !R.ok(ctx, INTL_KINDS[contract.kind])) q += add('parte.req_intl', -Q.intlReq, { req: tx('req.' + k, R.params ? R.params(INTL_KINDS[contract.kind]) : null) });
      });
    }
    const avgSkill = staff.length ? staff.reduce((a, p) => a + p.skill, 0) / staff.length : 0;
    q += add('parte.experiencia', Math.round(avgSkill * BALANCE.skillPts.team));
    // Ánimo: un equipo cansado o molesto trabaja peor (el dueño no cuenta)
    const hiredStaff = staff.filter((p) => !p.owner);
    if (hiredStaff.length) {
      const M = BALANCE.morale;
      const avgMorale = hiredStaff.reduce((a, p) => a + p.morale, 0) / hiredStaff.length;
      const mp = clamp(Math.round((avgMorale - M.neutral) / M.perPoint), M.min, M.max);
      if (mp) q += add(mp < 0 ? 'parte.cansado' : 'parte.animo', mp);
    }
    q += add('parte.dificultad', -BALANCE.diffPenalty[clamp(diff, 1, 5)], { n: diff });
    const sup = contract.story ? (BALANCE.storySupport[contract.type] || 0) : 0;
    if (sup) q += add(STORY_SUPPORT_KEY[contract.type] || 'parte.apoyo', sup);
    // (los intentos en línea, con la exigencia de antes: el servidor los repite igual que siempre)
    const EXI = esIntento(s) ? BALANCE.expectIntento : { small: BALANCE.expectSmall, maxRep: BALANCE.expectMaxRep || 100 };
    let ex = -Math.round(Math.min(s.rep || 0, EXI.maxRep) * (BALANCE.expectPerRep + EXI.small * (5 - clamp(diff, 1, 5))));
    // En las ofertas de la historia el cliente te buscó a ti: la fama casi no suma exigencia (si no, ser famoso lo haría más difícil)
    if (contract.story) ex = Math.max(ex, -BALANCE.expectStoryCap);
    if (ex) q += add('parte.fama', ex);
    if (t.sensible) parts.push([tx('parte.sensible'), 0, 'parte.sensible']);
    cadaExt(s, 'bonoCalidad', (h) => {
      (h(s, contract, staff, propio) || []).forEach((b) => {
        const pts = Math.round(Number(b && b.pts) || 0);
        if (!b || !b.k) return;
        parts.push([tx(b.k, b.p || undefined), pts, b.k]);
        q += pts;
      });
    });
    const qq = clamp(Math.round(q), 0, 100);
    return { q: qq, parts, cameraPlan: plan, rango: qualityRange(s, contract, qq, equip, staff) };
  }

  /* Rango esperado de la calidad final: la base más lo que suelen restar los imprevistos y la suerte.
     { min, max, esperado, imprevistos } (imprevistos = cuántos se esperan) */
  function qualityRange(s, c, q, equip, staff) {
    const BI = BALANCE.incidents, K = BALANCE.risk;
    const diff = clamp(c.diff || 1, 1, 5);
    if (inTutorial(s)) return { min: clamp(q - 12, 0, 100), max: clamp(q + 5, 0, 100), esperado: clamp(q - 3, 0, 100), imprevistos: 1 };
    const crew = crewPlanOf(c, staff, equip);
    const falta = crew.roles.filter((r) => r.estado === 'falta' && r.min > 0).length;
    const worn = equip.some((e) => e.condition < BALANCE.worn) ? 1 : 0;
    const n = Math.min(BI.max, BI.byDiff[diff] + worn + BI.extraChance + (falta ? K.extraIncident : 0));
    let sev = 1 + BI.severityPerDiff * (diff - 1);
    if ((EVENT_TYPES[c.type] || {}).sensible) sev *= BALANCE.sensible;
    const riskAvg = crew.roles.length ? crew.roles.reduce((a, r) => a + r.riesgo, 0) / crew.roles.length : K.base;
    const per = -(2.2 + 10 * riskAvg) * sev; // lo que suele restar cada imprevisto (medido con el bot)
    const L = Math.max(0, Math.round(BALANCE.luck[0] + BALANCE.luck[1] * diff));
    return {
      min: clamp(Math.round(q + n * -12 * sev - L), 0, 100),
      max: clamp(Math.round(q + Math.min(2, n) * 5 + L), 0, 100),
      esperado: clamp(Math.round(q + n * per), 0, 100),
      imprevistos: Math.round(n * 10) / 10,
    };
  }

  /* Elegir automáticamente lo mejor para un evento: la plantilla ideal y lo que pide el plan de cámaras */
  function suggestLoadout(s, contractId) {
    const c = s.contracts.find((x) => x.id === contractId);
    if (!c) return { staffIds: [], equipIds: [] };
    // Sin operador de robóticas, las PTZ se quedan en la bodega (salvo que no haya otra cámara)
    const hasR = (r) => s.staff.some((p) => normRole(p.role) === r);
    const skip = (it) => CLASE[it.subtipo] === 'ptz' && !hasR('operador_ptz');
    let avail = s.equip.filter((e) => CATALOG[e.type]);
    const camsOk = avail.filter((e) => isCamLike(itemOf(e)) && !skip(itemOf(e)));
    if (camsOk.length) avail = avail.filter((e) => !isCamLike(itemOf(e)) || !skip(itemOf(e)));
    // Equipos: primero las cámaras (con lentes, fibra y soportes), luego el resto
    const req0 = crewReq(c, []);
    const staffAll = s.staff.slice();
    // La unidad móvil (eventos medianos y grandes) va con lo que trae adentro: eso no hace falta llevarlo aparte
    const movil = c.diff >= 3 ? avail.filter((e) => isOB(itemOf(e)) && (!c.movilViaje || puedeViajar(e))).sort((a, b) => (itemOf(b).q * 100 + b.condition) - (itemOf(a).q * 100 + a.condition))[0] || null : null;
    const dentro = movil && !esIntento(s) ? fijosDe(movil, staffAll) : [];
    const plan = planCams(c, avail.concat(dentro), staffAll);
    const equipIds = plan.usados.slice();
    const byCat = (f) => avail.filter((e) => !equipIds.includes(e.id) && f(itemOf(e)))
      .sort((a, b) => (itemOf(b).q * 100 + b.condition) - (itemOf(a).q * 100 + a.condition));
    const take = (f, n) => byCat(f).slice(0, n || 1).forEach((e) => equipIds.push(e.id));
    // Lo mismo, salvo que la móvil ya traiga uno igual o mejor (un switcher por software se lleva igual: da repeticiones)
    const takeSalvo = (f) => {
      const mio = byCat(f)[0], q = dentro.filter((e) => f(itemOf(e))).reduce((m, e) => Math.max(m, itemOf(e).q), 0);
      if (mio && (itemOf(mio).q > q || (itemOf(mio).subtipo === 'software' && itemOf(mio).q >= 3))) take(f);
    };
    const usedEq = () => avail.filter((e) => equipIds.includes(e.id));
    // Accesorios de las cámaras usadas
    const cams = usedEq().filter((e) => isCamLike(itemOf(e)));
    const sys = cams.filter((e) => isSystem(itemOf(e)) && !itemOf(e).incluyeFibra).length;
    const fibras = Math.ceil(sys / 2) - dentro.filter((e) => itemOf(e).subtipo === 'cable_fibra_smpte').length;
    if (fibras > 0) take((it) => it.subtipo === 'cable_fibra_smpte', fibras);
    const boxes = plan.positions.filter((p) => p.box && p.lente).length;
    if (boxes) { take((it) => it.subtipo === 'adaptador_lente_box', boxes); take((it) => it.subtipo === 'soporte_pesado', boxes); }
    const perf = (k) => plan.positions.filter((p) => p.asignado && p.perfil === k).length;
    take((it) => /^tripode/.test(it.subtipo), perf('fija') + perf('tribuna') + perf('cerrada'));
    take((it) => it.subtipo === 'gimbal', perf('gimbal') + perf('movil'));
    take((it) => it.subtipo === 'steadicam', perf('hombro'));
    take((it) => it.subtipo === 'jib', perf('grua'));
    take((it) => it.subtipo === 'dolly', perf('riel'));
    if (c.cams >= 2 || c.stream) takeSalvo((it) => it.cat === 'switcher');
    if (movil && !equipIds.includes(movil.id)) equipIds.push(movil.id);
    if (c.audio) { takeSalvo((it) => it.cat === 'audio'); take((it) => it.cat === 'mics' && !(it.requiere || []).length); }
    if (c.audio && (req0.microfonista || [0, 0])[1] > 0 && s.staff.some((p) => normRole(p.role) === 'microfonista')) take((it) => it.cat === 'mics' && (it.requiere || []).includes('microfonista'));
    if (c.stream) { takeSalvo((it) => it.cat === 'encoder'); take((it) => it.cat === 'internet'); }
    if (c.stream && c.diff >= 4) take((it) => it.subtipo === 'satelite');
    const has = (r) => s.staff.some((p) => normRole(p.role) === r);
    if ((req0.operador_repeticion || [0, 0])[1] > 0 && has('operador_repeticion')) takeSalvo((it) => it.cat === 'replay');
    if ((req0.operador_graficos || [0, 0])[1] > 0 && has('operador_graficos')) takeSalvo((it) => it.cat === 'graphics');
    if (c.cams >= 2) takeSalvo((it) => it.cat === 'intercom');
    if (c.diff >= 3 && cams.length >= 3) takeSalvo((it) => it.subtipo === 'multiviewer');
    if (sys && has('shader')) takeSalvo((it) => it.subtipo === 'referencia');
    if (perf('hombro') && c.diff >= 3) take((it) => it.cat === 'wireless');
    take((it) => it.cat === 'power' && (c.outdoor ? it.subtipo !== 'ups' : true));
    if (c.outdoor) take((it) => it.cat === 'rain');
    if (c.internacional && c.travelDays) take((it) => it.cat === 'case');
    if (c.internacional) {
      const K = INTL_KINDS[c.kind];
      if (K && K.requisitos.includes('encoder2')) take((it) => it.cat === 'encoder');
      if (K && K.requisitos.includes('diadema')) take((it) => it.subtipo === 'diadema_comentarista');
    }
    // Lo que montaste en la móvil va con ella (las cámaras y lentes ya los eligió el plan; lo que nadie sabe manejar se queda apagado)
    if (movil && !esIntento(s)) extrasDe(s, movil.id).forEach((e) => {
      const it = itemOf(e);
      if (!equipIds.includes(e.id) && !isCamLike(it) && it.cat !== 'lens' && rolesDeEquipo(it).every(has)) equipIds.push(e.id);
    });
    // Personal: la plantilla ideal con lo que llevas (los mejores de cada rol)
    const req = crewReq(c, usedEq());
    const staffIds = [];
    const owner = s.staff.find((p) => p.owner);
    if (owner) staffIds.push(owner.id);
    ROLE_KEYS.forEach((role) => {
      // Cada dron elegido lleva su piloto (si no, el automático dejaría uno en tierra)
      const need = Math.max((req[role] || [0, 0])[1], role === 'piloto_dron' ? cams.filter((e) => (itemOf(e).requiere || []).includes('piloto_dron')).length : 0);
      if (!need) return;
      const already = staffIds.filter((id) => normRole(s.staff.find((p) => p.id === id).role) === role).length;
      // En un contrato internacional va primero quien tiene experiencia internacional (es requisito)
      const pIntl = (p) => (c.internacional && isIntlExp(p) ? 10 : 0);
      s.staff.filter((p) => !p.owner && normRole(p.role) === role)
        .sort((a, b) => (b.skill + tierBonus(b) + pIntl(b)) - (a.skill + tierBonus(a) + pIntl(a)))
        .slice(0, Math.max(0, need - already)).forEach((p) => staffIds.push(p.id));
    });
    // Internacional: si faltan personas con experiencia internacional (además del realizador), se suman las que tengas
    const KI = c.internacional && INTL_KINDS[c.kind];
    if (KI && KI.intlExtra) {
      const esDir = (p) => normRole(p.role) === 'director';
      const lleva = () => s.staff.filter((p) => staffIds.includes(p.id) && !esDir(p) && isIntlExp(p)).length;
      s.staff.filter((p) => !staffIds.includes(p.id) && !esDir(p) && isIntlExp(p))
        .forEach((p) => { if (lleva() < KI.intlExtra) staffIds.push(p.id); });
    }
    return { staffIds, equipIds };
  }

  /* =========================================================
     MOVILIZACIÓN: cómo llegan el personal y los equipos al evento
     - Tu flota (todos tus vehículos con capacidad: sedán, camioneta, van, furgón, unidades OB) se usa sola: se elige la
       combinación más barata (combustible) y cada vehículo necesita a alguien del personal que maneje.
     - Lo que no entra va por la aplicación de transporte: Económico (autos), XL o Carga (flete con chofer + autos).
       El jugador puede elegir (contrato.movil = 'economico' | 'xl' | 'carga'); si no, va la opción válida más barata.
     - Se calcula al salir al aire (startEvent → ev.transporte) y se cobra al terminar (finishEvent → result.transporte).
     - Contratos internacionales: el transporte va incluido en los gastos de viaje (no se cobra dos veces).
     - Los intentos en línea (s.intento) no tienen movilización: el servidor repite el evento sin ella.
     Nunca usa números al azar (no cambia los imprevistos ni la calidad).
     ========================================================= */
  const TRP = () => BALANCE.transporte;
  // Número fijo de 0 a 1 a partir de un texto (así cada cliente queda siempre a la misma distancia)
  function hashTxt(t) {
    let h = 2166136261;
    const str = String(t || '');
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }
  /* Distancia (km) del garaje al lugar del evento */
  function distanciaKm(s, c) {
    if (!c) return 0;
    if (typeof c.km === 'number' && isFinite(c.km) && c.km > 0) return c.km;
    const T = TRP();
    const r = T.km[c.type] || T.km.def;
    let km = Math.round((r[0] + hashTxt(c.type + '|' + c.client) * (r[1] - r[0])) * 2) / 2;
    if (s && s.stats && inTutorial(s)) km = Math.min(km, T.kmTutorial);
    return Math.max(1, km);
  }
  /* Bultos que ocupa un equipo (los alquileres los lleva la empresa que alquila) */
  function bultosDe(it) {
    if (!it || it.alquiler) return 0;
    const T = TRP();
    if (typeof it.bultos === 'number' && it.bultos >= 0) return it.bultos;   // propio del equipo (Edición Exclusiva: más compacto)
    if (Object.prototype.hasOwnProperty.call(T.bultosSub, it.subtipo)) return T.bultosSub[it.subtipo];
    if (Object.prototype.hasOwnProperty.call(T.bultosCat, it.cat)) return T.bultosCat[it.cat];
    return 1;
  }
  /* Capacidad de un vehículo (o null si no es de la flota) */
  function flotaDe(it) {
    if (!it || it.cat !== 'vehicle' || it.alquiler) return null;
    const f = (D.FLOTA || {})[it.subtipo];
    return f ? Object.assign({}, f, it.flota || {}) : null;
  }
  const esVehiculoFlota = (e) => !!(e && CATALOG[e.type] && flotaDe(itemOf(e)));
  /* Tu flota: [{ id, type, nombre, asientos, carga, maxBulto, km (combustible por km), mant (por día), condition,
     enTaller, reparar (costo para sacarlo del taller) }] */
  function flota(s) {
    return (s.equip || []).filter(esVehiculoFlota).map((e) => {
      const it = itemOf(e), f = flotaDe(it);
      return { id: e.id, type: e.type, nombre: equipName(e), asientos: f.asientos, carga: f.carga, maxBulto: f.maxBulto, km: f.km,
        mant: typeof it.mant === 'number' ? it.mant : Math.round(it.price * BALANCE.daily.equipShare), condition: e.condition,
        enTaller: e.condition < TRP().taller, reparar: repairCost(e) };
    });
  }
  /* Precio de un auto de la aplicación en un viaje */
  function tarifaApp(op, km) { const t = TRP().app[op]; return Math.round(Math.max(t.min, t.base + t.km * km) * 10) / 10; }
  /* Opciones de la aplicación para llevar P personas y U bultos (el más grande: big) a km kilómetros */
  function opcionesApp(P, U, big, km, seed) {
    const T = TRP(), A = T.app, V = T.viajes;
    if (P <= 0 && U <= 0) return [];
    const out = [];
    const eta = (k) => A[k].eta + Math.floor(hashTxt(seed + '|' + k) * 6);
    const mk = (key, autos, fletes, ok, motivo) => {
      const porViaje = Math.round((autos * tarifaApp(key === 'carga' ? 'economico' : key, km) + fletes * tarifaApp('carga', km)) * 10) / 10;
      const asientos = key === 'carga' ? fletes * A.carga.asientos + autos * A.economico.asientos : autos * A[key].asientos;
      const carga = key === 'carga' ? fletes * A.carga.carga : autos * A[key].carga;
      out.push({ key, autos, fletes, asientos, carga, porViaje, precio: Math.round(porViaje * V), eta: eta(key), ok, motivo: ok ? null : motivo });
    };
    // Autos: los asientos que quedan libres también llevan bultos (una maleta en el asiento de atrás)
    const autos = (o) => Math.max(1, Math.ceil(P / o.asientos), Math.ceil((P + U) / (o.asientos + o.carga)));
    const nE = autos(A.economico);
    mk('economico', nE, 0, big <= A.economico.maxBulto && nE <= A.economico.max, big > A.economico.maxBulto ? 'grande' : 'muchos');
    const nX = autos(A.xl);
    mk('xl', nX, 0, big <= A.xl.maxBulto && nX <= A.xl.max, big > A.xl.maxBulto ? 'grande' : 'muchos');
    if (U > 0) {
      const f = Math.max(1, Math.ceil(U / A.carga.carga));
      const resto = Math.max(0, P - f * A.carga.asientos);
      mk('carga', Math.ceil(resto / A.economico.asientos), f, true, null);
    }
    return out;
  }
  /* Plan de movilización para ese personal y esos equipos.
     { km, personas, bultos, grande, vehiculos: [{ id, type, nombre, asientos, carga, combustible }], resto: { personas, bultos, grande },
       opciones: [{ key, autos, fletes, asientos, carga, porViaje, precio (ida y vuelta), eta (min), ok, motivo }],
       eleccion (clave de la opción que va) , app (lo de la aplicación), combustible, total, incluido ('viaje' si va en el viaje
       internacional), soloFlota (todo va en tus vehículos) } */
  // Montado en una móvil que también va: viaja adentro y no suma bultos
  function vaMontado(s, e, equipIds) { const v = montadoEn(s, e); return !!v && (equipIds || []).includes(v.id); }
  function planTransporte(s, c, staffIds, equipIds, eleccion) {
    const T = TRP();
    const staff = staffOf(s, staffIds);
    const equip = equipOf(s, equipIds);
    const km = distanciaKm(s, c);
    const bultosArr = equip.map((e) => (vaMontado(s, e, equipIds) ? 0 : bultosDe(itemOf(e)))).filter((b) => b > 0);
    const personas = staff.length;
    const bultos = Math.round(bultosArr.reduce((a, b) => a + b, 0) * 10) / 10;
    const grande = bultosArr.reduce((m, b) => Math.max(m, b), 0);
    const out = { km, personas, bultos, grande, vehiculos: [], resto: { personas, bultos, grande }, opciones: [], eleccion: null,
      app: 0, combustible: 0, total: 0, incluido: null, soloFlota: false, tutorial: !!(s && s.stats && inTutorial(s)) };
    if (!c) return out;
    if (c.internacional && c.travelCost) { out.incluido = 'viaje'; out.resto = { personas: 0, bultos: 0, grande: 0 }; return out; }
    // Combinación de tu flota más barata (los que vas a llevar como equipo, por ejemplo la unidad móvil, van siempre)
    const cand = flota(s).filter((v) => !v.enTaller).sort((a, b) => (b.carga + b.asientos) - (a.carga + a.asientos)).slice(0, 8);
    const forced = cand.filter((v) => (equipIds || []).includes(v.id));
    const libres = cand.filter((v) => !forced.includes(v));
    let mejor = null;
    const prueba = (sub) => {
      if (sub.length > personas) return; // cada vehículo necesita quien lo maneje
      const asientos = sub.reduce((a, v) => a + v.asientos, 0);
      // Los asientos que sobran también llevan bultos
      const carga = sub.reduce((a, v) => a + v.carga, 0) + Math.max(0, asientos - personas);
      const maxB = sub.reduce((m, v) => Math.max(m, v.maxBulto), 0);
      // Lo que no entra en la flota: los bultos más grandes que cualquier vehículo y lo que sobra de carga
      // (la flota se llena primero con los bultos grandes; los chicos son los que van en la aplicación)
      let cap = carga;
      const app = bultosArr.filter((b) => b > maxB);
      bultosArr.filter((b) => b <= maxB).sort((a, b) => b - a).forEach((b) => { if (b <= cap + 1e-9) cap -= b; else app.push(b); });
      const U = Math.round(app.reduce((a, b) => a + b, 0) * 10) / 10;
      const P = Math.max(0, personas - asientos);
      const big = app.reduce((m, b) => Math.max(m, b), 0);
      const comb = Math.round(sub.reduce((a, v) => a + v.km * km * T.viajes, 0) * 100) / 100;
      const ops = opcionesApp(P, U, big, km, c.client);
      const val = ops.filter((o) => o.ok);
      const barata = val.length ? val.reduce((a, o) => (o.precio < a.precio ? o : a)) : null;
      if (ops.length && !barata) return;
      const costo = comb + (barata ? barata.precio : 0);
      if (!mejor || costo < mejor.costo - 0.001 || (Math.abs(costo - mejor.costo) <= 0.001 && sub.length < mejor.sub.length)) {
        mejor = { sub, costo, comb, ops, barata, resto: { personas: P, bultos: U, grande: big } };
      }
    };
    for (let m = 0; m < (1 << libres.length); m++) prueba(forced.concat(libres.filter((v, i) => m & (1 << i))));
    if (!mejor) { // ni con toda la flota (muchísima gente): todo por la aplicación
      const ops = opcionesApp(personas, bultos, grande, km, c.client);
      mejor = { sub: [], comb: 0, ops, barata: ops.find((o) => o.ok) || ops[ops.length - 1] || null, resto: { personas, bultos, grande } };
    }
    out.vehiculos = mejor.sub.map((v) => ({ id: v.id, type: v.type, nombre: v.nombre, asientos: v.asientos, carga: v.carga,
      combustible: Math.round(v.km * km * T.viajes * 100) / 100 }));
    out.resto = mejor.resto;
    out.opciones = mejor.ops;
    out.combustible = Math.round(mejor.comb);
    const elegida = mejor.ops.find((o) => o.ok && o.key === (eleccion !== undefined ? eleccion : c.movil)) || mejor.barata;
    out.eleccion = elegida ? elegida.key : null;
    out.app = elegida ? elegida.precio : 0;
    out.total = out.app + out.combustible;
    out.tope = topeTransporte(c);
    out.cobro = Math.min(out.total, out.tope); // lo que se cobra (si el evento deja ganancia)
    out.pctPago = c.pay > 0 ? Math.round(out.cobro / c.pay * 1000) / 10 : 0;
    out.soloFlota = !mejor.ops.length && out.vehiculos.length > 0;
    return out;
  }
  /* Lo más que se cobra de movilización en un evento (parte del pago acordado) */
  function topeTransporte(c) { return Math.max(0, Math.round((c && c.pay || 0) * TRP().topePago)); }
  /* Desgaste de un vehículo por evento (ida y vuelta) */
  function desgasteVehiculo(km) { const W = TRP().desgaste; return Math.max(1, Math.round(W.base + km * TRP().viajes * W.porKm)); }
  /* Lo que se guarda en el resultado del evento (chico: el resultado se guarda en la partida) */
  function resumenTransporte(tp, total, cubre) {
    const op = (tp.opciones || []).find((o) => o.key === tp.eleccion) || null;
    return { total, costo: tp.total || 0, cubreCliente: cubre || 0, app: tp.app || 0, combustible: tp.combustible || 0, eleccion: tp.eleccion || null, km: tp.km, personas: tp.personas, bultos: tp.bultos,
      vehiculos: (tp.vehiculos || []).map((v) => ({ id: v.id, type: v.type, nombre: v.nombre })), autos: op ? op.autos : 0, fletes: op ? op.fletes : 0,
      incluido: tp.incluido || null, soloFlota: !!tp.soloFlota };
  }

  /* =========================================================
     IMPREVISTOS (v2, oct. 2026)
     Reclamo del dueño: "todos los imprevistos se resuelven apretando la primera opción". Ahora:
     - Cada opción es una ficha (ops): costo en dinero, probabilidad VISIBLE de salir bien, calidad si sale bien (si)
       o mal (no), fama, desgaste de un equipo, repuesto que gasta y, a veces, un imprevisto que sigue (cadena).
     - Lo mejor depende de lo que el jugador ve: el equipo y el personal que llevó, el tipo de evento y el lugar,
       el clima, la caja, el cliente y el momento de la transmisión (lo que se pierde "por el resto del evento" —largo—
       pesa más al inicio y poco al final).
     - Las opciones que piden un equipo o una persona solo aparecen si los llevaste (solo / quien / gasta); las que
       cuestan dinero se ven, pero bloqueadas si no alcanza la caja.
     - El orden de los botones se baraja en cada imprevisto con un hash de la semilla del evento (no gasta tiradas:
       el servidor lo repite igual). La decisión que se manda es la posición en pantalla.
     - Cadenas (sigue): una mala salida puede traer otro imprevisto enseguida (solo en la partida: en los intentos en
       línea los dos lados tienen que jugar la misma lista, así que la cadena se cambia por -3 de calidad).
     - Oportunidades (bueno: true): momentos buenos con decisiones de verdad (una toma extra pagada, una celebridad...).
     Textos: inc.<clave>.t (y variantes), etiquetas inc.<clave>.<k> y resultados inc.<clave>.<r> en datos.js.
     ========================================================= */
  const camsOf = (ev) => ev.equip.filter((e) => isCamLike(itemOf(e)));
  const hasCat = (ev, cat) => ev.equip.some((e) => itemOf(e).cat === cat);
  const nCat = (ev, cat) => ev.equip.filter((e) => itemOf(e).cat === cat).length;
  const hasSub = (ev, f) => ev.equip.some((e) => f(itemOf(e)));
  const bestRole = (ev, role) => bestOf(ev.staff, normRole(role));
  const R = (q, k, p) => ({ q, k, p: p || null, msg: tx(k, p) });
  const NEED = (k, p) => [k, p || null];
  const tipoDe = (ev) => ev.contract.type;
  const isSport = (ev) => !!(EVENT_TYPES[tipoDe(ev)] || {}).deporte;
  const isFutbol = (ev) => ['barrial', 'ligapro', 'final', 'internacional_host', 'internacional_unilateral'].includes(tipoDe(ev));
  const isRing = (ev) => ['boxeo', 'lucha_libre'].includes(tipoDe(ev));
  const isFuneral = (ev) => !!(EVENT_TYPES[tipoDe(ev)] || {}).sensible;
  const isIRL = (ev) => tipoDe(ev) === 'irl';
  const isIglesia = (ev) => ['misa', 'funeral'].includes(tipoDe(ev));
  const isEstadio = (ev) => ['ligapro', 'final', 'internacional_host', 'internacional_unilateral', 'concierto'].includes(tipoDe(ev));
  const isLanz = (ev) => ['lanzamiento', 'lanzamiento_autos'].includes(tipoDe(ev));
  const hayVoz = (ev) => !!(EVENT_TYPES[tipoDe(ev)] || {}).entrevistas || ['misa', 'funeral', 'prensa', 'graduacion', 'boda'].includes(tipoDe(ev));
  const importante = (ev) => !!(ev.contract.story || ev.contract.rival || ev.contract.internacional || ev.contract.diff >= 4);
  const tplHas = (ev, role) => ((crewReq(ev.contract, ev.equip)[role] || [0, 0])[1] > 0);
  const canReplay = (s, ev) => (bestRole(ev, 'operador_repeticion') && hasReplayGear(ev.equip)) || (bestRole(ev, 'director') && hasSub(ev, (it) => it.cat === 'switcher' && it.q >= 3));
  const conUps = (ev) => hasSub(ev, (it) => it.cat === 'power' && it.subtipo === 'ups');
  const conGenerador = (ev) => hasSub(ev, (it) => it.cat === 'power' && /generador/.test(it.subtipo || ''));
  const conGraficos = (ev) => !!bestRole(ev, 'operador_graficos') && hasGfxGear(ev.equip);
  const nivelDe = (p) => (p ? p.skill + tierBonus(p) : 0);
  // Cámaras de sobra: más de las que pide el contrato
  const camsSobra = (ev) => camsOf(ev).length > (ev.contract.cams || 1);
  // Lo que se pierde "por el resto del evento" según el momento (inicio, mitad, final)
  const LARGO = { inicio: 1.3, medio: 1, final: 0.45 };
  const faseDe = (i, n) => (n <= 1 ? 'medio' : i === 0 ? 'inicio' : i >= n - 1 ? 'final' : 'medio');
  // Plata de un imprevisto: crece con el tamaño del evento
  const montoEv = (ev, base, share) => Math.max(base, Math.round((ev.contract.pay || 0) * share / 10) * 10);
  // Hash entero (no gasta tiradas): barajar opciones y el clima
  function mezclar(a, b) {
    let h = (a ^ Math.imul((b | 0) + 0x9E3779B9, 0x85EBCA6B)) | 0;
    h = Math.imul(h ^ (h >>> 16), 0x7FEB352D);
    h = Math.imul(h ^ (h >>> 15), 0x846CA68B);
    return (h ^ (h >>> 16)) >>> 0;
  }
  // Clima de un evento al aire libre (lo ve el jugador; pesa en la lluvia)
  function climaDe(seed, c) {
    if (!c.outdoor) return null;
    // Sin el id del contrato: en un duelo los dos lados (con equipos distintos, ids distintos) tienen que ver el mismo clima
    let k = c.diff || 1;
    String((c.type || '') + '|' + (c.client || '')).split('').forEach((ch) => { k = (Math.imul(k, 31) + ch.charCodeAt(0)) | 0; });
    const h = mezclar(seed, k) % 100;
    return h < 45 ? 'sol' : h < 78 ? 'nublado' : 'lluvioso';
  }
  // Una opción con probabilidad se resuelve igual que antes (nivel de la persona) si no trae p fijo
  function probQuien(p, extra) { const I = BALANCE.incidents; return clamp(I.skillBase + I.skillPer * nivelDe(p) + (extra || 0), 0.05, 0.97); }
  const cam1 = (ev, x) => { const cs = camsOf(ev); return cs.length ? cs[clamp(((x && x.cam) || 1) - 1, 0, cs.length - 1)] : null; };

  const INCIDENTS = {
    cable: {
      rol: 'cablero',
      weight: (s, ev) => 3 + camsOf(ev).length * 0.5,
      when: (s, ev) => camsOf(ev).length > 0 && !isIRL(ev),
      setup: (s, ev) => ({ cam: randInt(s, 1, camsOf(ev).length) }),
      text: (ev, x) => ['inc.cable.t', { cam: x.cam }],
      ops: [
        { k: 'o3', gasta: 'cable', si: { q: -1, r: 'r0' } },
        { k: 'o4', costo: (s, ev) => montoEv(ev, 40, 0.03), si: { q: -6, r: 'r1' } },
        { k: 'o5', quien: 'cablero', si: { q: -2, r: 'r5' }, no: { q: -8, r: 'r6' } },
        { k: 'o6', largo: true, si: { q: (s, ev) => (camsOf(ev).length >= 3 ? -3 : camsOf(ev).length === 2 ? -7 : -13), r: 'r7' } },
        { k: 'o7', solo: (s, ev) => hasCat(ev, 'wireless'), falta: 'need.wireless', si: { q: -1, r: 'r8', desg: { cat: 'wireless', n: 8 } } },
      ],
    },
    cable_pisado: {
      rol: 'cablero',
      weight: (s, ev) => 2 + camsOf(ev).length * 0.4,
      when: (s, ev) => camsOf(ev).length >= 2 && ev.contract.diff >= 2,
      setup: (s, ev) => ({ cam: randInt(s, 1, camsOf(ev).length) }),
      text: (ev, x) => ['inc.cable_pisado.t', { cam: x.cam }],
      ops: [
        { k: 'o0', quien: 'cablero', si: { q: -1, r: 'r0' }, no: { q: -6, r: 'r1' } },
        { k: 'o3', gasta: 'cable', si: { q: -4, r: 'r2' } },
        { k: 'o2', largo: true, si: { q: -8, r: 'r3' } },
        { k: 'o4', p: 0.55, si: { q: -2, r: 'r4' }, no: { q: -7, r: 'r5', desg: { cat: 'cam', n: 10 } } },
      ],
    },
    internet: {
      rol: 'tecnico_transmision',
      weight: () => 4,
      when: (s, ev) => ev.contract.stream && !isIRL(ev),
      text: () => ['inc.internet.t'],
      ops: [
        { k: 'o3', solo: (s, ev) => hasCat(ev, 'internet') || hasSub(ev, (it) => /bonding/.test(it.subtipo)), falta: 'need.internet', costo: 30, si: { q: -2, r: 'r0' } },
        { k: 'o1', p: 0.5, si: { q: -3, r: 'r1' }, no: { q: -12, r: 'r2', sigue: 'chat_enojado' } },
        { k: 'o4', quien: 'tecnico_transmision', si: { q: -1, r: 'r5' }, no: { q: -9, r: 'r6', sigue: 'chat_enojado' } },
        { k: 'o5', largo: true, si: { q: -12, r: 'r3', fama: (s, ev) => (importante(ev) ? -2 : 0) } },
      ],
    },
    chat_enojado: { // cadena: después de un corte largo de la transmisión
      cadena: true, rol: 'tecnico_transmision',
      text: () => ['inc.chat_enojado.t'],
      ops: [
        { k: 'o0', solo: (s, ev) => conGraficos(ev) || hasCat(ev, 'graphics'), falta: 'need.graficos_equipo', si: { q: 2, r: 'r0', fama: 1 } },
        { k: 'o1', solo: (s, ev) => ev.contract.audio, si: { q: 0, r: 'r1' } },
        { k: 'o2', si: { q: 0, r: 'r2', fama: -2 } },
      ],
    },
    cobertura: { // IRL: en la calle la señal del celular va y viene
      rol: 'tecnico_transmision',
      weight: () => 7,
      when: (s, ev) => isIRL(ev),
      text: () => ['inc.cobertura.t'],
      ops: [
        { k: 'o0', solo: (s, ev) => hasSub(ev, (it) => /bonding/.test(it.subtipo)), falta: 'need.bonding', si: { q: -1, r: 'r0' } },
        { k: 'o1', solo: (s, ev) => hasCat(ev, 'internet'), falta: 'need.internet', p: 0.6, si: { q: -4, r: 'r1' }, no: { q: -9, r: 'r2' } },
        { k: 'o2', p: 0.45, si: { q: -2, r: 'r4' }, no: { q: -12, r: 'r3' } },
        { k: 'o3', largo: true, si: { q: -7, r: 'r5' } },
      ],
    },
    senal_irl: {
      rol: 'tecnico_transmision',
      weight: () => 5,
      when: (s, ev) => isIRL(ev),
      text: () => ['inc.senal_irl.t'],
      ops: [
        { k: 'o0', quien: 'tecnico_transmision', si: { q: 1, r: 'r0' }, no: { q: -7, r: 'r1' } },
        { k: 'o1', si: { q: -8, r: 'r2' } },
        { k: 'o2', largo: true, si: { q: -5, r: 'r3' } },
      ],
    },
    luz: {
      rol: 'runner',
      weight: (s, ev) => (isEstadio(ev) ? 1.5 : 2.5),
      when: (s, ev) => !isIRL(ev),
      text: () => ['inc.luz.t'],
      ops: [
        { k: 'o3', solo: (s, ev) => conUps(ev), falta: 'need.ups', p: (s, ev, x) => ({ inicio: 0.35, medio: 0.6, final: 0.92 })[x.fase || 'medio'],
          si: { q: -1, r: 'r5', desg: { cat: 'power', n: 8 } }, no: { q: -10, r: 'r6', desg: { cat: 'power', n: 15 } } },
        { k: 'o4', solo: (s, ev) => conGenerador(ev), falta: 'need.generador', costo: 15, si: { q: -2, r: 'r7', desg: { cat: 'power', n: 12 } } },
        { k: 'o5', costo: (s, ev) => montoEv(ev, 60, 0.06), si: { q: -5, r: 'r1' } },
        { k: 'o6', p: (s, ev) => (isEstadio(ev) ? 0.75 : isIglesia(ev) ? 0.35 : 0.45), si: { q: 0, r: 'r2' }, no: { q: -14, r: 'r3', sigue: 'luz_pico' } },
      ],
    },
    luz_pico: { // cadena: la luz vuelve con un pico de voltaje
      cadena: true, rol: 'runner',
      text: () => ['inc.luz_pico.t'],
      ops: [
        { k: 'o0', solo: (s, ev) => conUps(ev), falta: 'need.ups', si: { q: 0, r: 'r0', desg: { cat: 'power', n: 10 } } },
        { k: 'o1', si: { q: -4, r: 'r1' } },
        { k: 'o2', p: 0.6, si: { q: 1, r: 'r2' }, no: { q: -5, r: 'r3', desg: { cat: 'switcher', n: 25 } } },
      ],
    },
    lluvia: {
      weight: (s, ev) => ({ sol: 1.5, nublado: 5, lluvioso: 11 })[ev.clima || 'nublado'] || 5,
      when: (s, ev) => ev.contract.outdoor,
      setup: (s, ev) => ({ cam: camsOf(ev).length ? randInt(s, 1, camsOf(ev).length) : 1 }),
      text: () => ['inc.lluvia.t'],
      ops: [
        { k: 'o3', solo: (s, ev) => hasCat(ev, 'rain'), falta: 'need.rain', p: (s, ev) => Math.min(1, nCat(ev, 'rain') / Math.max(1, camsOf(ev).length)),
          lp: (s, ev) => ({ n: nCat(ev, 'rain'), m: camsOf(ev).length }),
          si: { q: -1, r: 'r0', desg: { cat: 'rain', n: 20 } }, no: { q: -5, r: 'r4', desg: { cat: 'cam', n: 20 } } },
        { k: 'o1', p: 0.6, si: { q: -4, r: 'r2' }, no: { q: -8, r: 'r1', desg: { cat: 'cam', n: 30 } } },
        { k: 'o2', largo: true, si: { q: -9, r: 'r3' } },
        { k: 'o4', p: 0.45, si: { q: -2, r: 'r5' }, no: { q: -5, r: 'r6', desg: { cat: 'cam', n: 40 }, sigue: 'camara_mojada' } },
      ],
    },
    camara_mojada: { // cadena: la cámara que se mojó se empaña
      cadena: true, rol: 'camarografo',
      setup: (s, ev) => ({ cam: camsOf(ev).length ? randInt(s, 1, camsOf(ev).length) : 1 }),
      text: (ev, x) => ['inc.camara_mojada.t', { cam: x.cam }],
      ops: [
        { k: 'o0', p: 0.6, si: { q: -1, r: 'r0' }, no: { q: -6, r: 'r1' } },
        { k: 'o1', solo: (s, ev) => camsOf(ev).length >= 2, falta: 'need.dos_camaras', largo: true, si: { q: -4, r: 'r2' } },
        { k: 'o2', largo: true, si: { q: -7, r: 'r3' } },
      ],
    },
    tarde: {
      rol: 'camarografo',
      weight: () => 2.5,
      when: (s, ev) => ev.staff.some((p) => normRole(p.role) === 'camarografo' && !p.owner),
      setup: (s, ev) => ({ who: pick(s, ev.staff.filter((p) => normRole(p.role) === 'camarografo' && !p.owner)).id }),
      text: (ev, x) => ['inc.tarde.t', { nombre: x.who && ev.staff.find((p) => p.id === x.who) ? nm(ev.staff.find((p) => p.id === x.who)) : { k: 'persona.tu_camarografo' } }],
      ops: [
        { k: 'o0', si: { q: (s, ev) => (camsOf(ev).length >= 3 ? -3 : -6), r: 'r0' } },
        { k: 'o1', p: (s, ev) => (importante(ev) ? 0.35 : 0.65), si: { q: 0, r: 'r1' }, no: { q: -6, r: 'r2', fama: -1 } },
        { k: 'o2', si: { q: -3, r: 'r3', animo: -15 } },
        { k: 'o3', costo: (s, ev) => montoEv(ev, 50, 0.05), si: { q: -2, r: 'r5' } },
      ],
    },
    acople: {
      rol: 'sonidista',
      weight: () => 3,
      when: (s, ev) => ev.contract.audio,
      text: () => ['inc.acople.t'],
      ops: [
        { k: 'o3', quien: 'sonidista', p: (s, ev) => probQuien(bestRole(ev, 'sonidista'), hasSub(ev, (it) => it.cat === 'audio' && it.q >= 3) ? 0.15 : 0),
          si: { q: 1, r: 'r3' }, no: { q: -5, r: 'r4' } },
        { k: 'o1', largo: true, si: { q: -5, r: 'r1' } },
        { k: 'o4', si: { q: (s, ev) => (hayVoz(ev) ? -9 : -2), r: (s, ev) => (hayVoz(ev) ? 'r5' : 'r6') } },
        { k: 'o2', p: 0.3, si: { q: -1, r: 'r7' }, no: { q: -14, r: 'r2' } },
      ],
    },
    entrevista: {
      rol: 'microfonista',
      weight: () => 2.5,
      when: (s, ev) => ev.contract.audio && !!(EVENT_TYPES[tipoDe(ev)] || {}).entrevistas,
      text: () => ['inc.entrevista.t'],
      ops: [
        { k: 'o3', quien: 'microfonista', si: { q: 3, r: 'r0' }, no: { q: -4, r: 'r1' } },
        { k: 'o1', solo: (s, ev) => hasCat(ev, 'mics'), falta: 'need.mics', si: { q: -2, r: 'r2' } },
        { k: 'o2', si: { q: (s, ev) => (ev.contract.outdoor ? -10 : -5), r: 'r3' } },
        { k: 'o4', p: 0.6, si: { q: 1, r: 'r4' }, no: { q: -5, r: 'r5' } },
      ],
    },
    bateria: {
      rol: 'cablero',
      weight: () => 2.5,
      when: (s, ev) => camsOf(ev).length > 0,
      text: () => ['inc.bateria.t'],
      ops: [
        { k: 'o3', gasta: 'battery', si: { q: -1, r: 'r0' } },
        { k: 'o1', p: (s, ev) => (ev.contract.outdoor ? 0.5 : 0.85), si: { q: -2, r: 'r1' }, no: { q: -7, r: 'r3' } },
        { k: 'o2', largo: true, si: { q: (s, ev) => (camsOf(ev).length >= 3 ? -3 : camsOf(ev).length === 2 ? -6 : -11), r: 'r2' } },
      ],
    },
    logo: {
      rol: 'operador_graficos',
      weight: () => 2,
      when: (s, ev) => ev.contract.diff >= 2 && !isFuneral(ev),
      text: () => ['inc.logo.t'],
      ops: [
        { k: 'o3', quien: 'operador_graficos', solo: (s, ev) => hasGfxGear(ev.equip), falta: 'need.graficos', si: { q: 5, r: 'r0', fama: 1 }, no: { q: -2, r: 'r1' } },
        { k: 'o4', quien: 'director', solo: (s, ev) => hasCat(ev, 'switcher'), falta: 'need.director_switcher', si: { q: 3, r: 'r2' }, no: { q: -3, r: 'r3' } },
        { k: 'o2', p: 0.4, si: { q: 3, r: 'r5' }, no: { q: -8, r: 'r6' } },
        { k: 'o5', si: { q: 0, r: 'r7', fama: (s, ev) => (importante(ev) ? -2 : -1) } },
      ],
    },
    marcador: {
      rol: 'operador_graficos',
      weight: () => 2.5,
      when: (s, ev) => isSport(ev) && ev.contract.diff >= 2,
      text: (ev) => [isRing(ev) ? 'inc.marcador.t.ring' : 'inc.marcador.t'],
      ops: [
        { k: 'o3', quien: 'operador_graficos', solo: (s, ev) => hasGfxGear(ev.equip), falta: 'need.graficos', si: { q: 1, r: 'r0' }, no: { q: -5, r: 'r1' } },
        { k: 'o1', largo: true, si: { q: -8, r: 'r2' } },
        { k: 'o4', solo: (s, ev) => ev.contract.audio, p: 0.7, si: { q: -2, r: 'r3' }, no: { q: -5, r: 'r4' } },
        { k: 'o5', solo: (s, ev) => hasCat(ev, 'switcher'), falta: 'need.switcher', largo: true, si: { q: -3, r: 'r5' } },
      ],
    },
    falla: {
      weight: () => 6,
      when: (s, ev) => ev.equip.some((e) => !e.fijo && e.condition < BALANCE.worn),
      setup: (s, ev) => ({ eq: pick(s, ev.equip.filter((e) => !e.fijo && e.condition < BALANCE.worn)).id }),
      text: (ev, x) => ['inc.falla.t', { item: itemOf(ev.equip.find((e) => e.id === x.eq) || { type: 'cam_basic' }).name }],
      ops: [
        { k: 'o0', p: 0.5, si: { q: -2, r: 'r0' }, no: { q: -12, r: 'r1' } },
        { k: 'o1', p: 0.35, si: { q: -2, r: 'r2', desg: { cat: 'eq', n: 10 } }, no: { q: -11, r: 'r3', desg: { cat: 'eq', n: 10 } } },
        { k: 'o2', largo: true, si: { q: -8, r: 'r4' } },
        { k: 'o3', solo: (s, ev, x) => { const e = ev.equip.find((y) => y.id === x.eq); return !!e && ev.equip.filter((y) => itemOf(y).cat === itemOf(e).cat).length >= 2; },
          falta: 'need.repuesto_equipo', si: { q: -3, r: 'r5' } },
        { k: 'o4', quien: 'tecnico_transmision', si: { q: -3, r: 'r6' }, no: { q: -9, r: 'r7' } },
      ],
    },
    epico: {
      rol: 'operador_repeticion', bueno: true,
      weight: () => 2.5,
      when: (s, ev) => !isFuneral(ev),
      text: (ev) => [isFutbol(ev) ? 'inc.epico.t.futbol' : isRing(ev) ? 'inc.epico.t.ring' : tipoDe(ev) === 'concierto' ? 'inc.epico.t.concierto'
        : tipoDe(ev) === 'boda' ? 'inc.epico.t.boda' : isIRL(ev) ? 'inc.epico.t.irl' : 'inc.epico.t'],
      ops: [
        { k: 'o0', solo: (s, ev) => canReplay(s, ev), falta: 'need.repeticion', si: { q: (s, ev, x) => (x.fase === 'final' ? 9 : 7), r: 'r0' } },
        { k: 'o1', solo: (s, ev) => camsOf(ev).length >= 2, falta: 'need.dos_camaras', si: { q: 4, r: 'r1' } },
        { k: 'o2', si: { q: 2, r: 'r2' } },
        { k: 'o3', solo: (s, ev) => ev.contract.stream, p: (s, ev) => (hasCat(ev, 'internet') || isIRL(ev) ? 0.75 : 0.5),
          si: { q: 3, r: 'r3', fama: (s, ev) => (isIRL(ev) || importante(ev) ? 2 : 1) }, no: { q: -2, r: 'r4' } },
      ],
    },
    sin_repeticion: {
      rol: 'operador_repeticion',
      weight: () => 3,
      when: (s, ev) => isSport(ev) && ev.contract.diff >= 2,
      text: (ev) => [isRing(ev) ? 'inc.sin_repeticion.t.ring' : 'inc.sin_repeticion.t'],
      ops: [
        { k: 'o3', quien: 'operador_repeticion', solo: (s, ev) => hasReplayGear(ev.equip), falta: 'need.operador_repeticion', si: { q: 4, r: 'r0' }, no: { q: -3, r: 'r1' } },
        { k: 'o4', quien: 'director', solo: (s, ev) => hasCat(ev, 'switcher'), falta: 'need.director_switcher', si: { q: -2, r: 'r2' }, no: { q: -5, r: 'r4' } },
        { k: 'o2', si: { q: -9, r: 'r3' } },
        { k: 'o5', solo: (s, ev) => camsOf(ev).length >= 3, falta: 'need.tres_camaras', p: 0.6, si: { q: 1, r: 'r5' }, no: { q: -6, r: 'r6' } },
      ],
    },
    colores: {
      rol: 'shader',
      weight: (s, ev) => 1.5 + ev.equip.filter((e) => isSystem(itemOf(e))).length,
      when: (s, ev) => camsOf(ev).length >= 2 && ev.contract.diff >= 2,
      text: () => ['inc.colores.t'],
      ops: [
        { k: 'o3', quien: 'shader', si: { q: 1, r: 'r0' }, no: { q: -4, r: 'r1' } },
        { k: 'o4', quien: 'director', si: { q: -3, r: 'r2' }, no: { q: -8, r: 'r3' } },
        { k: 'o2', largo: true, si: { q: -9, r: 'r4' } },
        { k: 'o5', p: 0.5, si: { q: -2, r: 'r5' }, no: { q: -7, r: 'r6' } },
      ],
    },
    ptz_fija: {
      rol: 'operador_ptz',
      weight: () => 3,
      when: (s, ev) => ev.equip.some((e) => CLASE[itemOf(e).subtipo] === 'ptz'),
      text: () => ['inc.ptz_fija.t'],
      ops: [
        { k: 'o3', quien: 'operador_ptz', si: { q: 1, r: 'r0' }, no: { q: -5, r: 'r1' } },
        { k: 'o1', largo: true, si: { q: -7, r: 'r2' } },
        { k: 'o2', p: 0.45, si: { q: -2, r: 'r3' }, no: { q: -6, r: 'r4' } },
      ],
    },
    dron: {
      rol: 'piloto_dron',
      weight: () => 3,
      when: (s, ev) => ev.equip.some((e) => CLASE[itemOf(e).subtipo] === 'dron') && !!bestRole(ev, 'piloto_dron'),
      text: () => ['inc.dron.t'],
      ops: [
        { k: 'o3', quien: 'piloto_dron', si: { q: 5, r: 'r0' }, no: { q: -9, r: 'r1', desg: { cat: 'dron', n: 35 } } },
        { k: 'o1', si: { q: -2, r: 'r2' } },
        { k: 'o2', p: 0.5, si: { q: 2, r: 'r3' }, no: { q: -4, r: 'r4' } },
      ],
    },
    entrada: {
      rol: 'coordinador_piso',
      weight: () => 2.5,
      when: (s, ev) => !!(EVENT_TYPES[tipoDe(ev)] || {}).escenario,
      text: () => ['inc.entrada.t'],
      ops: [
        { k: 'o3', quien: 'coordinador_piso', si: { q: 2, r: 'r0' }, no: { q: -5, r: 'r1' } },
        { k: 'o1', si: { q: -8, r: 'r2' } },
        { k: 'o2', quien: 'director', p: (s, ev) => (camsOf(ev).length >= 2 ? 0.85 : 0.5), si: { q: -3, r: 'r3' }, no: { q: -7, r: 'r4' } },
      ],
    },
    pieza: {
      rol: 'runner',
      weight: () => 2,
      when: (s, ev) => ev.contract.diff >= 2 && ev.contract.audio,
      text: () => ['inc.pieza.t'],
      ops: [
        { k: 'o3', quien: 'runner', p: 1, si: { q: -1, r: 'r0' } },
        { k: 'o4', costo: 40, si: { q: -5, r: 'r1' } },
        { k: 'o2', largo: true, si: { q: -7, r: 'r2' } },
      ],
    },
    // Imprevistos que cuestan plata: el monto crece con el tamaño del evento
    permiso: {
      rol: 'productor',
      weight: () => 2,
      when: (s, ev) => ev.contract.diff >= 2,
      setup: (s, ev) => ({ cost: montoEv(ev, 50, 0.1) }),
      text: (ev, x) => ['inc.permiso.t', { monto: money(x.cost) }],
      ops: [
        { k: 'o3', costo: (s, ev, x) => x.cost, si: { q: 0, r: 'r0' } },
        { k: 'o1', p: (s, ev) => { const pr = bestRole(ev, 'productor'); return clamp(0.45 + (pr ? 0.08 * nivelDe(pr) : 0), 0.05, 0.95); },
          si: { q: -2, r: 'r1' }, no: { q: -6, r: 'r2', din: (s, ev, x) => -Math.round(x.cost / 2) } },
        { k: 'o2', largo: true, si: { q: -10, r: 'r3' } },
        { k: 'o4', p: (s, ev) => (importante(ev) ? 0.7 : 0.5), si: { q: 0, r: 'r4' }, no: { q: -3, r: 'r5', fama: -2 } },
        { k: 'o5', p: 0.45, si: { q: 0, r: 'r6' }, no: { q: -5, r: 'r7', sigue: 'policia' } },
      ],
    },
    policia: { // cadena: trabajar sin permiso
      cadena: true, rol: 'productor',
      setup: (s, ev) => ({ cost: montoEv(ev, 80, 0.15) }),
      text: (ev, x) => ['inc.policia.t', { monto: money(x.cost) }],
      ops: [
        { k: 'o0', costo: (s, ev, x) => x.cost, si: { q: -2, r: 'r0' } },
        { k: 'o1', p: (s, ev) => { const pr = bestRole(ev, 'productor'); return clamp(0.35 + (pr ? 0.1 * nivelDe(pr) : 0), 0.05, 0.95); },
          si: { q: -1, r: 'r1' }, no: { q: -12, r: 'r2', fama: -1 } },
        { k: 'o2', largo: true, si: { q: -10, r: 'r3' } },
      ],
    },
    transporte: {
      rol: 'productor',
      weight: (s, ev) => 1 + ev.contract.diff * 0.4,
      when: (s, ev) => ev.contract.diff >= 3,
      setup: (s, ev) => ({ cost: montoEv(ev, 80, 0.08) }),
      text: () => ['inc.transporte.t'],
      ops: [
        { k: 'o2', costo: (s, ev, x) => x.cost, si: { q: -2, r: 'r0' } },
        { k: 'o1', p: 0.35, si: { q: -4, r: 'r1' }, no: { q: -14, r: 'r2' } },
        { k: 'o3', si: { q: (s, ev) => (camsOf(ev).length >= 3 ? -6 : -9), r: 'r3' } },
      ],
    },
    robo: {
      weight: () => 1.2,
      when: (s, ev) => ev.contract.diff >= 3 && ev.equip.some((e) => !e.fijo && ['mics', 'encoder', 'internet', 'wireless'].includes(itemOf(e).cat)),
      setup: (s, ev) => ({ eq: pick(s, ev.equip.filter((e) => !e.fijo && ['mics', 'encoder', 'internet', 'wireless'].includes(itemOf(e).cat))).id }),
      text: (ev, x) => ['inc.robo.t', { item: itemOf(ev.equip.find((e) => e.id === x.eq) || { type: 'mics' }).name }],
      ops: [
        { k: 'o0', p: 0.5, si: { q: -3, r: 'r0' }, no: { q: -6, r: 'r1', pierde: true } },
        { k: 'o1', si: { q: (s, ev) => (ev.staff.length >= 6 ? -5 : -9), r: 'r2' } },
        { k: 'o2', p: 0.4, si: { q: -4, r: 'r3' }, no: { q: -8, r: 'r4', pierde: true } },
      ],
    },
    // Imprevistos de habilidad: salir bien depende del nivel de tu gente
    senal: {
      rol: 'tecnico_transmision',
      weight: () => 2.5,
      when: (s, ev) => ev.contract.stream && ev.contract.diff >= 3,
      text: () => ['inc.senal.t'],
      ops: [
        { k: 'o3', quien: 'tecnico_transmision', si: { q: 2, r: 'r0' }, no: { q: -10, r: 'r1' } },
        { k: 'o1', si: { q: -8, r: 'r2' } },
        { k: 'o2', largo: true, si: { q: -5, r: 'r3' } },
      ],
    },
    guion: {
      rol: 'productor',
      weight: () => 2.5,
      when: (s, ev) => ev.contract.diff >= 3,
      text: () => ['inc.guion.t'],
      ops: [
        { k: 'o3', quien: 'productor', si: { q: 3, r: 'r0' }, no: { q: -7, r: 'r1' } },
        { k: 'o4', quien: 'director', si: { q: 2, r: 'r2' }, no: { q: -9, r: 'r3' } },
        { k: 'o2', largo: true, si: { q: -8, r: 'r4' } },
      ],
    },
    multitud: {
      rol: 'camarografo',
      weight: () => 2,
      when: (s, ev) => ev.contract.diff >= 3 && camsOf(ev).length >= 2,
      text: () => ['inc.multitud.t'],
      ops: [
        { k: 'o3', quien: 'camarografo', si: { q: 1, r: 'r0' }, no: { q: -9, r: 'r1' } },
        { k: 'o1', p: (s, ev) => (isEstadio(ev) || importante(ev) ? 0.75 : 0.5), si: { q: -2, r: 'r2' }, no: { q: -9, r: 'r3' } },
        { k: 'o2', solo: (s, ev) => camsOf(ev).length >= 3, falta: 'need.tres_camaras', largo: true, si: { q: -3, r: 'r5' } },
      ],
    },
    vip: {
      rol: 'coordinador_piso',
      weight: () => 2,
      when: (s, ev) => ev.contract.diff >= 2 && !isIRL(ev),
      text: () => ['inc.vip.t'],
      ops: [
        { k: 'o2', quien: 'camarografo', si: { q: 3, r: 'r1', fama: (s, ev) => (importante(ev) ? 1 : 0) }, no: { q: -3, r: 'r2' } },
        { k: 'o1', si: { q: (s, ev) => (camsOf(ev).length >= 3 ? 1 : -2), r: 'r3' } },
        { k: 'o3', solo: (s, ev) => ev.equip.some((e) => CLASE[itemOf(e).subtipo] === 'dron') && !!bestRole(ev, 'piloto_dron'), falta: 'need.dron',
          p: 0.7, si: { q: 5, r: 'r4', fama: 1 }, no: { q: -4, r: 'r5' } },
      ],
    },
    ring: { // lucha libre y boxeo: la pelea se va fuera del ring
      rol: 'cablero',
      weight: () => 3,
      when: (s, ev) => isRing(ev),
      text: () => ['inc.ring.t'],
      ops: [
        { k: 'o3', quien: 'cablero', si: { q: 4, r: 'r0' }, no: { q: -4, r: 'r1' } },
        { k: 'o1', si: { q: -7, r: 'r2' } },
        { k: 'o2', solo: (s, ev) => hasSub(ev, (it) => it.cat === 'support' && /gimbal|steadicam/.test(it.subtipo || '')), falta: 'need.gimbal', si: { q: 3, r: 'r3', desg: { cat: 'cam', n: 6 } } },
        { k: 'o4', solo: (s, ev) => camsOf(ev).length >= 3, falta: 'need.tres_camaras', si: { q: -2, r: 'r4' } },
      ],
    },
    // Funeral: todo con calma y respeto. Los errores pesan más.
    funeral_familia: {
      rol: 'productor',
      weight: () => 4,
      when: (s, ev) => isFuneral(ev),
      text: () => ['inc.funeral_familia.t'],
      ops: [
        { k: 'o0', si: { q: 3, r: 'r0' } },
        { k: 'o1', si: { q: -10, r: 'r1' } },
        { k: 'o2', si: { q: (s, ev) => (ev.contract.stream ? -3 : 1), r: (s, ev) => (ev.contract.stream ? 'r2' : 'r3') } },
      ],
    },
    funeral_emotivo: {
      rol: 'camarografo',
      weight: () => 3,
      when: (s, ev) => isFuneral(ev),
      text: () => ['inc.funeral_emotivo.t'],
      ops: [
        { k: 'o0', si: { q: (s, ev) => (camsOf(ev).length >= 2 ? 4 : 2), r: 'r0' } },
        { k: 'o1', si: { q: -9, r: 'r1' } },
        { k: 'o2', si: { q: (s, ev) => (camsOf(ev).length >= 2 ? 1 : 3), r: 'r2' } },
      ],
    },

    /* ---------- Imprevistos propios de cada tipo de evento ---------- */
    bengalas: { // fútbol: el humo de las bengalas tapa la cancha
      rol: 'camarografo',
      weight: () => 3,
      when: (s, ev) => isFutbol(ev) && ev.contract.outdoor,
      text: () => ['inc.bengalas.t'],
      ops: [
        { k: 'o0', solo: (s, ev) => canReplay(s, ev), falta: 'need.repeticion', si: { q: 1, r: 'r0' } },
        { k: 'o1', p: 0.6, si: { q: 2, r: 'r1' }, no: { q: -5, r: 'r2', fama: -1 } },
        { k: 'o2', solo: (s, ev) => camsOf(ev).length >= 2, falta: 'need.dos_camaras', si: { q: -3, r: 'r3' } },
        { k: 'o3', si: { q: -8, r: 'r4' } },
      ],
    },
    narrador: { // deportes con transmisión: el narrador se quedó sin retorno
      rol: 'sonidista',
      weight: () => 2.5,
      when: (s, ev) => isSport(ev) && ev.contract.stream && ev.contract.audio,
      text: () => ['inc.narrador.t'],
      ops: [
        { k: 'o0', quien: 'sonidista', si: { q: 1, r: 'r0' }, no: { q: -5, r: 'r1' } },
        { k: 'o1', si: { q: -3, r: 'r2' } },
        { k: 'o2', largo: true, si: { q: -6, r: 'r3' } },
        { k: 'o3', solo: (s, ev) => hasCat(ev, 'intercom'), falta: 'need.intercom', si: { q: 0, r: 'r4' } },
      ],
    },
    boda_retraso: {
      rol: 'productor',
      weight: () => 3.5,
      when: (s, ev) => tipoDe(ev) === 'boda',
      setup: (s, ev) => ({ cost: montoEv(ev, 60, 0.15) }),
      text: () => ['inc.boda_retraso.t'],
      ops: [
        { k: 'o0', si: { q: (s, ev) => (camsOf(ev).length >= 2 ? 2 : -1), r: (s, ev) => (camsOf(ev).length >= 2 ? 'r0' : 'r1') } },
        { k: 'o1', lp: (s, ev, x) => ({ monto: money(x.cost) }), p: 0.6, si: { q: 0, r: 'r2', din: (s, ev, x) => x.cost }, no: { q: -1, r: 'r3', fama: -2 } },
        { k: 'o2', si: { q: -3, r: 'r4' } },
        { k: 'o3', solo: (s, ev) => hasCat(ev, 'mics'), falta: 'need.mics', p: 0.7, si: { q: 4, r: 'r5' }, no: { q: -2, r: 'r6' } },
      ],
    },
    boda_celulares: {
      rol: 'camarografo',
      weight: () => 3,
      when: (s, ev) => tipoDe(ev) === 'boda' || tipoDe(ev) === 'graduacion',
      text: () => ['inc.boda_celulares.t'],
      ops: [
        { k: 'o0', quien: 'camarografo', si: { q: 2, r: 'r0' }, no: { q: -5, r: 'r1' } },
        { k: 'o1', solo: (s, ev) => ev.contract.audio && hasCat(ev, 'audio'), falta: 'need.consola', p: 0.7, si: { q: 1, r: 'r2' }, no: { q: -3, r: 'r3', fama: -1 } },
        { k: 'o2', p: 0.75, si: { q: -1, r: 'r4' }, no: { q: -4, r: 'r5', desg: { cat: 'cam', n: 12 } } },
        { k: 'o3', si: { q: -6, r: 'r6' } },
      ],
    },
    concierto_setlist: {
      rol: 'director',
      weight: () => 3,
      when: (s, ev) => tipoDe(ev) === 'concierto',
      text: () => ['inc.concierto_setlist.t'],
      ops: [
        { k: 'o0', quien: 'director', si: { q: 3, r: 'r0' }, no: { q: -6, r: 'r1' } },
        { k: 'o1', quien: 'productor', si: { q: 1, r: 'r2' }, no: { q: -4, r: 'r3' } },
        { k: 'o2', largo: true, si: { q: -5, r: 'r4' } },
      ],
    },
    pirotecnia: {
      rol: 'camarografo',
      weight: () => 2.5,
      when: (s, ev) => ['concierto', 'final', 'lanzamiento_autos'].includes(tipoDe(ev)),
      setup: (s, ev) => ({ cam: camsOf(ev).length ? randInt(s, 1, camsOf(ev).length) : 1 }),
      text: () => ['inc.pirotecnia.t'],
      ops: [
        { k: 'o0', solo: (s, ev) => camsOf(ev).length >= 2, falta: 'need.dos_camaras', si: { q: -1, r: 'r0' } },
        { k: 'o1', p: 0.5, si: { q: 5, r: 'r1' }, no: { q: -6, r: 'r2', desg: { cat: 'cam', n: 20 } } },
        { k: 'o2', si: { q: -3, r: 'r3' } },
      ],
    },
    coro: { // misa y boda: el coro no se escucha
      rol: 'sonidista',
      weight: () => 3,
      when: (s, ev) => ['misa', 'boda', 'graduacion'].includes(tipoDe(ev)) && ev.contract.audio,
      text: () => ['inc.coro.t'],
      ops: [
        { k: 'o0', quien: 'sonidista', si: { q: 2, r: 'r0' }, no: { q: -3, r: 'r1' } },
        { k: 'o1', solo: (s, ev) => nCat(ev, 'mics') >= 1, falta: 'need.mics', si: { q: 0, r: 'r2' } },
        { k: 'o2', p: 0.5, si: { q: 0, r: 'r3' }, no: { q: -4, r: 'r4', sigue: 'acople' } },
        { k: 'o3', largo: true, si: { q: -5, r: 'r5' } },
      ],
    },
    silencio: { // misa y funeral: no mover las cámaras en el momento central
      rol: 'camarografo',
      weight: () => 3,
      when: (s, ev) => isIglesia(ev),
      text: (ev) => [isFuneral(ev) ? 'inc.silencio.t.funeral' : 'inc.silencio.t'],
      ops: [
        { k: 'o0', si: { q: 2, r: 'r0' } },
        { k: 'o1', solo: (s, ev) => ev.equip.some((e) => CLASE[itemOf(e).subtipo] === 'ptz'), falta: 'need.ptz', si: { q: 4, r: 'r1' } },
        { k: 'o2', p: 0.4, si: { q: 3, r: 'r2' }, no: { q: -7, r: 'r3', fama: -2 } },
      ],
    },
    prensa_pregunta: {
      rol: 'productor',
      weight: () => 3.5,
      when: (s, ev) => tipoDe(ev) === 'prensa',
      text: () => ['inc.prensa_pregunta.t'],
      ops: [
        { k: 'o0', si: { q: -2, r: 'r0', fama: 1 } },
        { k: 'o1', p: 0.5, si: { q: 3, r: 'r1', fama: 1 }, no: { q: -2, r: 'r2', fama: -3 } },
        { k: 'o2', si: { q: -3, r: 'r3' } },
      ],
    },
    ko_rapido: { // boxeo y lucha: la pelea estelar terminó en un minuto
      rol: 'productor',
      weight: () => 2.5,
      when: (s, ev) => isRing(ev),
      text: () => ['inc.ko_rapido.t'],
      ops: [
        { k: 'o0', solo: (s, ev) => canReplay(s, ev), falta: 'need.repeticion', si: { q: 4, r: 'r0' } },
        { k: 'o1', solo: (s, ev) => hasCat(ev, 'mics') || !!bestRole(ev, 'microfonista'), falta: 'need.mics', p: 0.7, si: { q: 3, r: 'r1', fama: 1 }, no: { q: -3, r: 'r2' } },
        { k: 'o2', quien: 'productor', si: { q: 1, r: 'r3' }, no: { q: -4, r: 'r4' } },
        { k: 'o3', si: { q: -6, r: 'r5' } },
      ],
    },
    demo_falla: { // lanzamientos: el producto falla en plena demostración
      rol: 'director',
      weight: () => 3,
      when: (s, ev) => isLanz(ev),
      text: (ev) => [tipoDe(ev) === 'lanzamiento_autos' ? 'inc.demo_falla.t.autos' : 'inc.demo_falla.t'],
      ops: [
        { k: 'o0', quien: 'director', si: { q: 2, r: 'r0', fama: 1 }, no: { q: -4, r: 'r1' } },
        { k: 'o1', solo: (s, ev) => conGraficos(ev), falta: 'need.graficos', si: { q: 0, r: 'r2' } },
        { k: 'o2', p: 0.25, si: { q: 4, r: 'r3', fama: 1 }, no: { q: -6, r: 'r4', fama: -2 } },
      ],
    },
    lista_eterna: { // graduación: la lista de nombres no termina nunca
      rol: 'operador_graficos',
      weight: () => 3.5,
      when: (s, ev) => tipoDe(ev) === 'graduacion',
      text: () => ['inc.lista_eterna.t'],
      ops: [
        { k: 'o0', solo: (s, ev) => conGraficos(ev), falta: 'need.graficos', si: { q: 4, r: 'r0', fama: 1 } },
        { k: 'o1', solo: (s, ev) => camsOf(ev).length >= 2, falta: 'need.dos_camaras', si: { q: 2, r: 'r1' } },
        { k: 'o2', largo: true, si: { q: -4, r: 'r2' } },
      ],
    },
    formato_intl: { // internacional: el canal extranjero pide otro formato de señal
      rol: 'tecnico_transmision',
      weight: () => 5,
      when: (s, ev) => !!ev.contract.internacional || tipoDe(ev) === 'internacional_unilateral' || tipoDe(ev) === 'internacional_host',
      text: () => ['inc.formato_intl.t'],
      ops: [
        { k: 'o0', quien: 'tecnico_transmision', si: { q: 1, r: 'r0' }, no: { q: -8, r: 'r1' } },
        { k: 'o1', solo: (s, ev) => hasSub(ev, (it) => (it.cat === 'switcher' || it.cat === 'encoder') && it.q >= 3), falta: 'need.equipo_pro', si: { q: -1, r: 'r2' } },
        { k: 'o2', p: 0.4, si: { q: -2, r: 'r3' }, no: { q: -10, r: 'r4', fama: -3 } },
      ],
    },
    irl_prohibido: { // IRL: un guardia no deja grabar
      rol: 'productor',
      weight: () => 4,
      when: (s, ev) => isIRL(ev),
      text: () => ['inc.irl_prohibido.t'],
      ops: [
        { k: 'o0', quien: 'productor', si: { q: 2, r: 'r0' }, no: { q: -4, r: 'r1' } },
        { k: 'o1', largo: true, si: { q: -4, r: 'r2' } },
        { k: 'o2', p: 0.5, si: { q: 3, r: 'r3' }, no: { q: -5, r: 'r4', fama: -2 } },
        { k: 'o3', p: 0.65, si: { q: 4, r: 'r5', fama: 1 }, no: { q: -3, r: 'r6' } },
      ],
    },
    tormenta_electrica: { // al aire libre con mal clima: rayos cerca
      rol: 'productor',
      weight: () => 3,
      when: (s, ev) => ev.contract.outdoor && ev.clima === 'lluvioso' && ev.contract.diff >= 2 && !isIRL(ev),
      text: () => ['inc.tormenta_electrica.t'],
      ops: [
        { k: 'o0', si: { q: -6, r: 'r0', fama: 1 } },
        { k: 'o1', p: 0.7, si: { q: 0, r: 'r1' }, no: { q: -8, r: 'r2', desg: { cat: 'switcher', n: 30 } } },
        { k: 'o2', solo: (s, ev) => conUps(ev) || conGenerador(ev), falta: 'need.power', si: { q: -2, r: 'r3' } },
      ],
    },

    /* ---------- Oportunidades: momentos buenos con decisiones de verdad ---------- */
    op_toma_extra: {
      rol: 'camarografo', bueno: true,
      weight: () => 1.8,
      when: (s, ev) => ev.contract.diff >= 2 && !isFuneral(ev) && !isIRL(ev),
      setup: (s, ev) => ({ cost: montoEv(ev, 60, 0.12) }),
      text: (ev, x) => ['inc.op_toma_extra.t', { monto: money(x.cost) }],
      ops: [
        { k: 'o0', solo: (s, ev) => camsSobra(ev), falta: 'need.camara_sobra', si: { q: 2, r: 'r0', din: (s, ev, x) => x.cost } },
        { k: 'o1', solo: (s, ev) => camsOf(ev).length >= 2, falta: 'need.dos_camaras', p: 0.6, si: { q: -1, r: 'r1', din: (s, ev, x) => x.cost }, no: { q: -6, r: 'r2', din: (s, ev, x) => x.cost } },
        { k: 'o2', si: { q: 0, r: 'r3' } },
      ],
    },
    op_celebridad: {
      rol: 'microfonista', bueno: true,
      weight: () => 1.8,
      when: (s, ev) => ev.contract.diff >= 2 && ev.contract.audio && !isFuneral(ev) && (!!(EVENT_TYPES[tipoDe(ev)] || {}).entrevistas || !!(EVENT_TYPES[tipoDe(ev)] || {}).escenario),
      text: () => ['inc.op_celebridad.t'],
      ops: [
        { k: 'o0', quien: 'microfonista', si: { q: 5, r: 'r0', fama: 2 }, no: { q: -3, r: 'r1', fama: -1 } },
        { k: 'o1', solo: (s, ev) => hasCat(ev, 'mics'), falta: 'need.mics', p: 0.55, si: { q: 4, r: 'r2', fama: 1 }, no: { q: -4, r: 'r3', sigue: 'celebridad_enojada' } },
        { k: 'o2', si: { q: 1, r: 'r4' } },
        { k: 'o3', si: { q: 0, r: 'r5' } },
      ],
    },
    celebridad_enojada: { // cadena: la entrevista salió mal
      cadena: true, rol: 'productor',
      text: () => ['inc.celebridad_enojada.t'],
      ops: [
        { k: 'o0', si: { q: -1, r: 'r0' } },
        { k: 'o1', si: { q: -2, r: 'r1', fama: 1 } },
        { k: 'o2', si: { q: 0, r: 'r2', fama: -3 } },
      ],
    },
    op_patrocinador: {
      rol: 'operador_graficos', bueno: true,
      weight: () => 1.6,
      when: (s, ev) => ev.contract.diff >= 2 && !isFuneral(ev) && !isIglesia(ev) && ev.contract.stream,
      setup: (s, ev) => ({ cost: montoEv(ev, 80, 0.1) }),
      text: (ev, x) => ['inc.op_patrocinador.t', { monto: money(x.cost) }],
      ops: [
        { k: 'o0', quien: 'operador_graficos', solo: (s, ev) => hasGfxGear(ev.equip), falta: 'need.graficos', si: { q: 0, r: 'r0', din: (s, ev, x) => x.cost, fama: (s, ev) => (importante(ev) ? -1 : 0) },
          no: { q: -4, r: 'r1', din: (s, ev, x) => x.cost, fama: -1 } },
        { k: 'o1', solo: (s, ev) => hasCat(ev, 'switcher'), falta: 'need.switcher', p: 0.6, si: { q: -1, r: 'r2', din: (s, ev, x) => x.cost, fama: (s, ev) => (importante(ev) ? -1 : 0) },
          no: { q: -5, r: 'r3', din: (s, ev, x) => x.cost, fama: -1 } },
        { k: 'o2', p: (s, ev) => (importante(ev) ? 0.35 : 0.5), si: { q: 0, r: 'r4', din: (s, ev, x) => x.cost, fama: 1 }, no: { q: 0, r: 'r5' } },
        { k: 'o3', si: { q: 0, r: 'r6' } },
      ],
    },
  };
  // Etiquetas de las opciones: inc.<clave>.<k> (k = o0, o1...). Las fichas (ops) se vuelven opciones con need/run.
  Object.keys(INCIDENTS).forEach((k) => prepararImprevisto(k, INCIDENTS[k]));

  /* Arma las opciones de un imprevisto desde sus fichas (ops) o desde choices (formato viejo: need/run). */
  function prepararImprevisto(key, def) {
    def.key = key;
    if (Array.isArray(def.ops)) def.choices = def.ops.map((op) => Object.assign({}, op, { k: 'inc.' + key + '.' + op.k, ficha: op }));
    def.choices.forEach((c, i) => {
      if (!c.k) c.k = 'inc.' + key + '.o' + i;
      if (!Object.getOwnPropertyDescriptor(c, 'label')) Object.defineProperty(c, 'label', { get: () => tx(c.k), enumerable: true });
    });
    if (!def.weight) def.weight = () => 3;
    if (!def.when) def.when = () => false;
  }
  const valDe = (v, s, ev, x) => (typeof v === 'function' ? v(s, ev, x || {}) : v);
  // Probabilidad de salir bien (1 = seguro)
  function probOp(c, s, ev, x) {
    const f = c.ficha;
    if (!f) return null;
    if (f.p !== undefined) return clamp(valDe(f.p, s, ev, x), 0, 1);
    if (f.quien && f.no) return probQuien(bestRole(ev, f.quien));
    return 1;
  }
  // ¿Se muestra la opción? (las que piden un equipo, una persona o un repuesto solo aparecen si los llevas)
  function visibleOp(c, s, ev, x) {
    const f = c.ficha;
    if (!f) return true;
    if (f.quien && !bestRole(ev, f.quien)) return false;
    if (f.gasta && !((s.stock && s.stock[f.gasta]) > 0)) return false;
    if (f.solo && !f.solo(s, ev, x || {})) return false;
    return true;
  }
  function faltaOp(c, s, ev, x) {
    const f = c.ficha;
    if (!f) return null;
    if (f.quien && !bestRole(ev, f.quien)) return NEED('need.rol', { rol: (ROLES[normRole(f.quien)] || {}).name || f.quien });
    if (f.gasta && !((s.stock && s.stock[f.gasta]) > 0)) return NEED(f.gasta === 'cable' ? 'need.cable' : 'need.battery');
    return f.falta ? NEED(f.falta) : NEED('need.equipo');
  }
  // Motivo para bloquear una opción visible (por ahora: la caja no alcanza)
  function needOp(c, s, ev, x) {
    if (c.need) return c.need(s, ev, x);
    const f = c.ficha;
    if (!f) return null;
    const costo = valDe(f.costo, s, ev, x) || 0;
    if (costo > 0 && s.money < costo) return NEED('need.dinero', { monto: money(costo) });
    return null;
  }
  // Parámetros de la etiqueta: {monto}, {n} (repuestos que quedan), {nombre} (quién lo hace)
  function labelP(c, s, ev, x) {
    const f = c.ficha;
    if (!f) return null;
    const p = {};
    const costo = valDe(f.costo, s, ev, x) || 0;
    if (costo) p.monto = money(costo);
    if (f.gasta) p.n = (s.stock && s.stock[f.gasta]) || 0;
    if (f.quien) { const per = bestRole(ev, f.quien); if (per) p.nombre = nm(per); }
    if (f.lp) Object.assign(p, f.lp(s, ev, x || {}));
    return Object.keys(p).length ? p : null;
  }
  // El equipo que se gasta: 'cam' (la cámara del imprevisto), 'eq' (el equipo del imprevisto) o una categoría
  function blancoDesg(d, ev, x) {
    if (!d) return null;
    if (d.cat === 'cam') return cam1(ev, x);
    if (d.cat === 'eq') return ev.equip.find((e) => e.id === x.eq) || null;
    if (d.cat === 'dron') return ev.equip.find((e) => CLASE[itemOf(e).subtipo] === 'dron') || null;
    const e = ev.equip.find((x) => itemOf(x).cat === d.cat) || null;
    return e && e.fijo ? ev.equip.find((x) => x.id === e.movil) || null : e;   // lo de adentro se gasta con su móvil
  }
  // Calidad de una salida (lo "largo" pesa según el momento de la transmisión)
  function qSalida(f, o, s, ev, x) {
    let q = valDe(o.q, s, ev, x) || 0;
    if (f.largo || o.largo) q = q * (LARGO[(x && x.fase) || 'medio'] || 1);
    if (q < 0) q *= (BALANCE.incidents.negMult || 1) * (esIntento(s) ? 1 : BALANCE.incidents.negPartida);
    return Math.round(q);
  }
  // Juega una ficha (tira los dados si tiene probabilidad)
  function correrFicha(def, c, s, ev, x) {
    const f = c.ficha;
    const costo = valDe(f.costo, s, ev, x) || 0;
    if (costo) s.money -= costo;
    if (f.gasta) s.stock[f.gasta] = Math.max(0, (s.stock[f.gasta] || 0) - 1);
    const pr = probOp(c, s, ev, x);
    const sale = pr >= 1 ? true : pr <= 0 ? false : chance(s, pr);
    const o = sale || !f.no ? f.si : f.no;
    const q = qSalida(f, o, s, ev, x);
    const per = f.quien ? bestRole(ev, f.quien) : null;
    const p = {};
    if (per) p.nombre = nm(per);
    if (costo) p.monto = money(costo);
    if (x && x.eq) { const e = ev.equip.find((y) => y.id === x.eq); if (e) p.item = itemOf(e).name; }
    // Desgaste de un equipo
    const d = o.desg || f.desg;
    const bl = blancoDesg(d, ev, x);
    if (bl) { bl.condition = clamp(bl.condition - d.n, 1, 100); p.item = itemOf(bl).name; }
    // Ánimo de la persona del imprevisto
    if (o.animo && x && x.who) { const w = s.staff.find((y) => y.id === x.who); if (w) w.morale = clamp(w.morale + o.animo, 0, 100); }
    // Dinero que entra (o sale) por la salida
    const din = Math.round(valDe(o.din, s, ev, x) || 0);
    if (din) { s.money += din; p.monto = money(Math.abs(din)); }
    // Equipo que se pierde (robo)
    if (o.pierde && x && x.eq) s.equip = s.equip.filter((e) => e.id !== x.eq);
    if (f.lp) Object.assign(p, f.lp(s, ev, x || {}));
    const rk = valDe(o.r, s, ev, x);
    const r = R(q, 'inc.' + def.key + '.' + rk, Object.keys(p).length ? p : null);
    r.salio = sale;
    const fama = Math.round(valDe(o.fama, s, ev, x) || 0);
    if (fama) r.fama = fama;
    if (o.sigue) r.sigue = o.sigue;
    return r;
  }
  // Lo que vale una opción en promedio (calidad + dinero + fama + desgaste, en puntos de calidad).
  // Lo usan el bot de las pruebas y el fantasma de los duelos: mira lo mismo que el jugador (equipo, %, costo, caja, momento).
  function valorOpcion(s, ev, def, c, x, sev) {
    const f = c.ficha;
    if (!f) return 0;
    const intento = esIntento(s);
    const porQ = Math.max(4, (ev.contract.pay || 0) * 0.012) * (s.money < 300 ? 0.5 : 1); // con poca caja, la plata pesa el doble
    const pr = probOp(c, s, ev, x);
    const una = (o) => {
      let q = qSalida(f, o, s, ev, x);
      if (q < 0) q *= sev;
      if (intento) return q - (o.sigue ? 3 : 0);
      const d = o.desg || f.desg, bl = blancoDesg(d, ev, x);
      const precio = bl ? itemOf(bl).price || 0 : 0;
      let v = q + (valDe(o.fama, s, ev, x) || 0) * 3 + (valDe(o.din, s, ev, x) || 0) / porQ - (o.sigue ? 4 : 0);
      if (bl && !itemOf(bl).alquiler) v -= precio * d.n / 100 * 0.6 / porQ;
      if (o.pierde && x && x.eq) { const e = ev.equip.find((y) => y.id === x.eq); if (e) v -= (itemOf(e).price || 0) * e.condition / 100 * 0.6 / porQ; }
      return v;
    };
    let v = pr * una(f.si) + (1 - pr) * una(f.no || f.si);
    if (!intento) {
      v -= (valDe(f.costo, s, ev, x) || 0) / porQ;
      if (f.gasta) v -= ((CONSUMABLES[f.gasta] || {}).price || 40) / porQ;
    }
    return Math.round(v * 10) / 10;
  }

  /* Imprevisto que trae una extensión (mismo formato que INCIDENTS: ops, o choices con need/run; textos inc.<clave>.t / .o<i> / .r<i>).
     Su when() debe mirar un campo que solo tienen los contratos de la extensión (por ejemplo contract.temporada):
     así nunca entra en el sorteo de un intento en línea. */
  function registrarImprevisto(key, def) {
    if (!key || !def || INCIDENTS[key] || !(Array.isArray(def.choices) || Array.isArray(def.ops))) return false;
    def.weight = def.weight || (() => 3);
    INCIDENTS[key] = def;
    prepararImprevisto(key, def);
    return true;
  }
  const incAyuda = { R: (q, k, p) => R(q, k, p), NEED: (k, p) => NEED(k, p), skillCheck: (s, p, ok, bad) => skillCheck(s, p, ok, bad),
    bestRole: (ev, role) => bestRole(ev, role), hasCat: (ev, cat) => hasCat(ev, cat), camsOf: (ev) => camsOf(ev), itemOf: (e) => itemOf(e),
    randInt: (s, a, b) => randInt(s, a, b), chance: (s, p) => chance(s, p), pick: (s, a) => pick(s, a), clamp, money, nm: (p) => nm(p) };
  /* Prueba de habilidad: cuanto más nivel y experiencia tiene la persona, más probable que salga bien */
  function skillCheck(s, p, ok, bad) {
    const I = BALANCE.incidents;
    return chance(s, I.skillBase + I.skillPer * (p.skill + tierBonus(p))) ? ok(p) : bad(p);
  }

  /* Variedad de los imprevistos (dimi, 24-dic-2026: "no siempre los mismos, el cable, el micrófono"). Solo en la partida:
     en un intento en línea el sorteo no cambia (el servidor lo repite igual). s.incVistos = claves que salieron, la última al final. */
  const FAMILIA = { cable_pisado: 'cable', pieza: 'bateria', senal: 'internet', tmp_red: 'internet', evs_bengalas: 'bengalas', evs_lluvia: 'lluvia',
    real_sin_intercom: 'rt_intercom', real_intercom_mudo: 'rt_intercom', real_al_aire: 'rt_intercom', real_router: 'internet', real_pc_congelada: 'internet', real_tribuna: 'rt_viento', real_cabina_muda: 'narrador' };
  const CLASICOS = ['cable', 'cable_pisado', 'acople', 'bateria', 'pieza', 'entrevista'];
  const familiaInc = (k) => FAMILIA[k] || k;
  function pesoVariedad(s, k) {
    if (esIntento(s)) return 1;
    const BI = BALANCE.incidents, v = Array.isArray(s.incVistos) ? s.incVistos : [];
    const i = v.map(familiaInc).lastIndexOf(familiaInc(k));
    const hace = i < 0 ? Infinity : v.length - i; // 1 = el último que salió
    return (hace <= 5 ? BI.reciente : hace <= BI.vistos ? BI.antes : 1) * (CLASICOS.includes(k) ? BI.clasico : 1);
  }
  function recordarImprevistos(s, claves) {
    if (esIntento(s)) return;
    s.incVistos = (Array.isArray(s.incVistos) ? s.incVistos : []).filter((k) => typeof k === 'string').concat(claves).slice(-BALANCE.incidents.vistos);
  }

  /* ---------- Evento en vivo ---------- */
  function startEvent(s, contractId, staffIds, equipIds, colocacion) {
    if (s.currentEvent) return { ok: false, msg: tx('msg.evento_en_curso') };
    if (s.gameOver) return { ok: false, msg: tx('msg.juego_terminado') };
    const contract = s.contracts.find((c) => c.id === contractId);
    if (!contract) return { ok: false, msg: tx('msg.oferta_no_existe') };
    staffIds = staffIds || []; equipIds = equipIds || [];
    const staff = s.staff.filter((p) => staffIds.includes(p.id));
    const equip = s.equip.filter((e) => equipIds.includes(e.id) && CATALOG[e.type]);
    if (!staff.length) return { ok: false, msg: tx('msg.lleva_persona') };
    if (!equip.some((e) => itemOf(e).cat === 'cam')) return { ok: false, msg: tx('msg.lleva_camara') };
    // Ya usaste los turnos de hoy (no debería pasar: el día se cierra solo al usar el último)
    if (!esIntento(s) && hoyDe(s).n >= franjasDia(s)) return { ok: false, msg: tx('msg.dia_lleno', { n: franjasDia(s) }) };
    staff.forEach((p) => { p.role = normRole(p.role); if (!p.tier) p.tier = 'junior'; });
    if (esIntento(s)) s.intento = true; // se queda marcado para todo el intento (finishEvent cambia stats y día)
    if (contract.internacional) {
      const reqs = requisitosInternacional(s, contract, staffIds, equipIds);
      const falta = reqs.find((r) => r.obligatorio && !r.ok);
      if (falta) return { ok: false, msg: tx('msg.intl_falta', { req: falta.texto }) };
      if (contract.movilViaje) {
        const v = costoViaje(s, contract, staffIds, equipIds), pide = v.total - (contract.anticipo || 0);
        if (s.money < pide) return { ok: false, msg: tx('msg.intl_viaje', { monto: money(pide) }) };
      } else if (s.money < (contract.travelCost || 0)) return { ok: false, msg: tx('msg.intl_viaje', { monto: money(contract.travelCost) }) };
    }
    // Plan de cámaras a mano (o null = automático): todo lo que se coloca tiene que ser posible
    const col = colocacion === undefined || colocacion === null ? null : colocacion;
    const vc = validarColocacion(s, contract, equip.map((e) => e.id), staff.map((p) => p.id), col);
    if (!vc.ok) return { ok: false, msg: vc.msg, motivo: vc.motivo };
    const wages = staff.reduce((a, p) => a + eventWage(p, contract.diff), 0);
    const base = computeQuality(s, contract, staff, equip, col);
    const tutorial = inTutorial(s);
    // Suerte del día: el público, el clima, el lugar... (no en los primeros eventos)
    if (!tutorial && BALANCE.luck) {
      const L = Math.max(0, Math.round(BALANCE.luck[0] + BALANCE.luck[1] * contract.diff));
      const luck = randInt(s, -L, L);
      base.parts.push([tx('parte.suerte'), luck, 'parte.suerte']);
      base.q = clamp(base.q + luck, 0, 100);
    }
    const crew = crewPlan(s, contract, staffIds, equipIds);
    const ev = {
      contract: Object.assign({}, contract),
      staffIds: staff.map((p) => p.id),
      equipIds: equip.map((e) => e.id),
      base: base.q,
      parts: base.parts,
      wages,
      deltas: [],
      incidents: [],
      step: 0,
      tutorial,
      crewPlan: crew,
      cameraPlan: base.cameraPlan,
      colocacion: col ? col.map((x) => Object.assign({ p: x.p, e: x.e, o: x.o === undefined ? undefined : x.o }, x.x !== undefined ? { x: x.x, y: x.y } : {})) : null,
    };
    // Movilización (se cobra al terminar). Los intentos en línea no la tienen: el servidor los repite sin ella.
    if (!esIntento(s)) ev.transporte = planTransporte(s, contract, ev.staffIds, ev.equipIds);
    if (contract.movilViaje) {
      ev.viaje = costoViaje(s, contract, ev.staffIds, ev.equipIds);
      ev.travelCost = ev.viaje.total; ev.anticipo = contract.anticipo || 0;
      s.money += ev.anticipo - ev.travelCost;
      log(s, 'log.movil_viaje', { ciudad: contract.ciudad, pais: paisP(contract), dias: ev.viaje.dias, monto: money(ev.travelCost), adelanto: money(ev.anticipo) });
    } else if (contract.internacional && contract.travelCost) {
      s.money -= contract.travelCost;
      ev.travelCost = contract.travelCost;
      log(s, 'log.intl_viaje', { monto: money(contract.travelCost), pais: paisP(contract) });
    }
    // Imprevistos v2: clima (al aire libre) y la mezcla del orden de las opciones. Hash de la semilla: no gasta tiradas.
    ev.mezcla = mezclar(s.seed, contract.id || 0);
    ev.clima = climaDe(s.seed, contract);
    // Elegir imprevistos
    const view = { contract: ev.contract, staff, equip: conDentro(s, equip, staff), clima: ev.clima, camPlan: esIntento(s) && !col ? null : base.cameraPlan };
    const worn = equip.filter((e) => e.condition < BALANCE.worn).length;
    const BI = BALANCE.incidents;
    const faltan = crew.roles.filter((r) => r.estado === 'falta' && r.min > 0).length;
    const nInc = tutorial ? 1
      : clamp(BI.byDiff[contract.diff] + (worn ? 1 : 0) + (chance(s, BI.extraChance) ? 1 : 0) + (faltan ? BALANCE.risk.extraIncident : 0), 1, BI.max);
    // En los primeros eventos no hay imprevistos que cuestan plata
    const gentle = ['permiso', 'transporte', 'robo', 'op_toma_extra', 'op_celebridad', 'op_patrocinador', 'tormenta_electrica'];
    const pool = Object.keys(INCIDENTS).filter((k) => INCIDENTS[k].when(s, view) && !(tutorial && gentle.includes(k)));
    const roleW = (k) => {
      const rol = INCIDENTS[k].rol;
      const r = rol && crew.roles.find((x) => x.key === rol);
      return r && !tutorial ? r.riesgo / BALANCE.risk.base : 1;
    };
    // Duelos y desafío diario: el servidor manda la lista de imprevistos ya sorteada (los dos lados tienen los mismos)
    if (Array.isArray(contract.imprevistos)) {
      contract.imprevistos.filter((k, i, a) => INCIDENTS[k] && pool.includes(k) && a.indexOf(k) === i)
        .forEach((key) => { const def = INCIDENTS[key]; ev.incidents.push({ key, x: def.setup ? def.setup(s, view) : {}, done: false, result: null }); });
    } else {
    // Mini retos (js/retos.js, solo en la partida): al menos uno por evento (si hay un solo imprevisto, casi siempre) y máximo maxRetos
    const esReto = (k) => !!INCIDENTS[k].reto;
    let retos = 0;
    const conReto = !tutorial && pool.some(esReto) && (nInc > 1 || chance(s, BI.retoSolo));
    for (let i = 0; i < nInc && pool.length; i++) {
      const soloRetos = conReto && i === 0;
      const ws = pool.map((k) => (esReto(k) ? (tutorial || (!soloRetos && retos >= BI.maxRetos) ? 0 : 1) : soloRetos ? 0 : 1) * INCIDENTS[k].weight(s, view) * roleW(k) * pesoVariedad(s, k));
      const tot = ws.reduce((a, b) => a + b, 0);
      let r = rnd(s) * tot, idx = pool.length - 1;
      for (let j = 0; j < pool.length; j++) { r -= ws[j]; if (r <= 0 && ws[j] > 0) { idx = j; break; } }
      const key = pool.splice(idx, 1)[0];
      const def = INCIDENTS[key];
      if (def.reto) retos++;
      ev.incidents.push({ key, x: def.setup ? def.setup(s, view) : {}, done: false, result: null });
    }
    }
    // El reto que se sorteó primero no tiene que salir siempre primero
    if (ev.incidents.length > 1 && ev.incidents.some((i) => INCIDENTS[i.key].reto)) {
      const j = randInt(s, 0, ev.incidents.length - 1), a = ev.incidents[0]; ev.incidents[0] = ev.incidents[j]; ev.incidents[j] = a;
    }
    recordarImprevistos(s, ev.incidents.map((i) => i.key));
    // Momento de la transmisión de cada imprevisto (lo que se pierde "por el resto del evento" pesa según cuánto falta)
    ev.incidents.forEach((inc, i) => { inc.x = inc.x || {}; inc.x.fase = faseDe(i, ev.incidents.length); });
    s.contracts = s.contracts.filter((c) => c.id !== contractId);
    s.currentEvent = ev;
    return { ok: true, msg: tx('msg.evento_iniciado') };
  }

  function evView(s) {
    const ev = s.currentEvent;
    const staff = s.staff.filter((p) => ev.staffIds.includes(p.id));
    return {
      contract: ev.contract,
      staff,
      equip: conDentro(s, s.equip.filter((e) => ev.equipIds.includes(e.id) && CATALOG[e.type]), staff),
      clima: ev.clima || null,
    };
  }
  const textOf = (def, view, x) => { const t = def.text(view, x); return { text: tx(t[0], t[1]), k: t[0], p: t[1] || null }; };

  /* Opciones en pantalla: índices de def.choices, solo las visibles y barajadas con la mezcla del evento
     (la misma en el celular y en el validador). La decisión de un jugador es la posición en esta lista. */
  function opcionesEnPantalla(s, ev, inc, def, view) {
    let vis = [];
    def.choices.forEach((c, o) => { if (visibleOp(c, s, view, inc.x)) vis.push(o); });
    if (!vis.length) vis = def.choices.map((c, o) => o);
    const m = ((ev.mezcla !== undefined ? ev.mezcla : (ev.contract.id || 0)) ^ Math.imul(ev.step + 1, 0x27D4EB2F)) | 0;
    return vis.sort((a, b) => mezclar(m, a) - mezclar(m, b) || a - b);
  }
  // Cuánto más pesan los errores (evento grande, rol incompleto, evento delicado)
  function sevMult(ev, def) {
    if (ev.tutorial) return 1;
    let mult = 1 + BALANCE.incidents.severityPerDiff * (ev.contract.diff - 1);
    const rr = def.rol && ev.crewPlan && ev.crewPlan.roles.find((x) => x.key === def.rol);
    if (rr && rr.estado === 'falta') mult *= BALANCE.risk.sevFalta;
    else if (rr && rr.estado === 'justo') mult *= BALANCE.risk.sevJusto;
    if ((EVENT_TYPES[ev.contract.type] || {}).sensible) mult *= BALANCE.sensible;
    return mult;
  }
  // Lo que el jugador ve alrededor del imprevisto: momento, clima, caja y cliente
  function contextoImprevisto(s, ev, inc) {
    const out = [];
    const fase = (inc.x && inc.x.fase) || 'medio';
    out.push({ k: 'ctx.fase.' + fase, p: null, tipo: 'fase' });
    if (ev.clima) out.push({ k: 'ctx.clima.' + ev.clima, p: null, tipo: 'clima' });
    out.push({ k: 'ctx.caja', p: { monto: money(s.money) }, tipo: 'caja' });
    if (ev.contract.story || ev.contract.rival || ev.contract.internacional) out.push({ k: 'ctx.cliente_clave', p: null, tipo: 'cliente' });
    else if (ev.contract.diff >= 4) out.push({ k: 'ctx.cliente_exigente', p: null, tipo: 'cliente' });
    if (inc.cadena) out.push({ k: 'ctx.cadena', p: null, tipo: 'cadena' });
    return out.map((c) => Object.assign(c, { text: tx(c.k, c.p) }));
  }

  function currentIncident(s) {
    const ev = s.currentEvent;
    if (!ev || ev.step >= ev.incidents.length) return null;
    const inc = ev.incidents[ev.step];
    const def = INCIDENTS[inc.key];
    const view = evView(s);
    const t = textOf(def, view, inc.x);
    const r = def.rol && ev.crewPlan && ev.crewPlan.roles.find((x) => x.key === def.rol);
    const orden = opcionesEnPantalla(s, ev, inc, def, view);
    const sev = sevMult(ev, def);
    return {
      n: ev.step + 1,
      total: ev.incidents.length,
      key: inc.key,
      rol: def.rol || null,
      estadoRol: r ? r.estado : null, // 'falta' | 'justo' | 'completo' | null
      bueno: !!def.bueno,              // una oportunidad o un momento bueno (no un problema)
      cadena: inc.cadena || null,      // viene de una mala salida de este imprevisto
      fase: (inc.x && inc.x.fase) || 'medio',
      ctx: contextoImprevisto(s, ev, inc),
      // Mini reto (js/retos.js): el jugador lo puede resolver con sus manos. usado = ya lo empezó (no se repite al recargar)
      reto: def.reto && !esIntento(s) ? Object.assign({ usado: !!(inc.x && inc.x.retoUsado), diff: ev.contract.diff }, valDe(def.reto, s, view, inc.x)) : null,
      text: t.text, k: t.k, p: t.p,
      // i = posición en pantalla (lo que se manda), o = opción original. prob: probabilidad de salir bien (null = seguro).
      choices: orden.map((o, i) => {
        const c = def.choices[o], f = c.ficha;
        const w = needOp(c, s, view, inc.x);
        const lp = labelP(c, s, view, inc.x);
        const pr = probOp(c, s, view, inc.x);
        return { i, o, label: tx(c.k, lp), k: c.k, p: lp, ok: !w, why: w ? tx(w[0], w[1]) : null, whyK: w ? w[0] : null, whyP: w ? w[1] : null,
          prob: pr !== null && pr < 1 ? Math.round(pr * 100) / 100 : null,
          costo: f ? valDe(f.costo, s, view, inc.x) || 0 : 0,
          equipo: !!(f && (f.solo || f.gasta)), quien: f && f.quien ? normRole(f.quien) : null,
          valor: valorOpcion(s, view, def, c, inc.x, sev) };
      }),
      // Opciones que tendrías con otro equipo o personal (para aprender para la próxima)
      ocultas: def.choices.filter((c) => !orden.includes(def.choices.indexOf(c))).map((c) => {
        const w = faltaOp(c, s, view, inc.x) || NEED('need.equipo');
        return { k: c.k, label: tx(c.k, labelP(c, s, view, inc.x)), why: tx(w[0], w[1]), whyK: w[0], whyP: w[1] };
      }),
    };
  }

  /* Una opción razonable con lo que se ve: la que más vale en promedio (el bot de las pruebas y el fantasma de los duelos).
     prudente = castiga un poco las apuestas (prob baja). Devuelve la posición en pantalla. */
  function elegirOpcion(s, inc, modo) {
    inc = inc || currentIncident(s);
    if (!inc) return -1;
    let best = null;
    inc.choices.forEach((c) => {
      if (!c.ok) return;
      const v = c.valor - (modo === 'prudente' && c.prob !== null ? (1 - c.prob) * 3 : 0);
      if (!best || v > best.v) best = { i: c.i, v };
    });
    return best ? best.i : (inc.choices[0] ? inc.choices[0].i : 0);
  }

  // El jugador empezó el mini reto: queda guardado para que recargar la página no dé otra oportunidad
  function empezarReto(s) {
    const inc = currentIncident(s);
    if (!inc || !inc.reto || inc.reto.usado) return false;
    const i = s.currentEvent.incidents[s.currentEvent.step];
    i.x = Object.assign({}, i.x, { retoUsado: 1 });
    return true;
  }
  /* Resuelve el imprevisto con lo que hizo el jugador en el mini reto. nota: 2 = perfecto, 1 = a medias, 0 = no salió.
     Textos: inc.<clave>.rb (perfecto), reto.medio (a medias) e inc.<clave>.rf (no salió). */
  function resolverReto(s, nota) {
    const ev = s.currentEvent;
    if (!ev || ev.step >= ev.incidents.length) return { ok: false, msg: tx('msg.no_imprevisto') };
    const inc = ev.incidents[ev.step], def = INCIDENTS[inc.key];
    if (!def.reto || esIntento(s) || !(inc.x && inc.x.retoUsado) || ![0, 1, 2].includes(nota)) return { ok: false, msg: tx('msg.opcion_invalida') };
    const Q = def.retoQ || BALANCE.incidents.retoQ;
    const r = R(Q[2 - nota], nota === 1 ? 'reto.medio' : 'inc.' + inc.key + (nota === 2 ? '.rb' : '.rf'), null);
    r.q = Math.round(r.q * (r.q < 0 ? (BALANCE.incidents.negMult || 1) * BALANCE.incidents.negPartida * sevMult(ev, def) : 1));
    r.op = 'reto.hacer'; r.opP = null; r.nota = nota;
    inc.done = true; inc.result = r;
    ev.deltas.push(r.q); ev.step++;
    return { ok: true, q: r.q, msg: r.msg, k: r.k, p: r.p, fama: 0, din: 0, desg: null, sigue: null, nota };
  }

  function resolveIncident(s, choiceIndex) {
    const ev = s.currentEvent;
    if (!ev || ev.step >= ev.incidents.length) return { ok: false, msg: tx('msg.no_imprevisto') };
    const inc = ev.incidents[ev.step];
    const def = INCIDENTS[inc.key];
    const view = evView(s);
    const orden = opcionesEnPantalla(s, ev, inc, def, view);
    if (!Number.isInteger(choiceIndex) || choiceIndex < 0 || choiceIndex >= orden.length) return { ok: false, msg: tx('msg.opcion_invalida') };
    const ch = def.choices[orden[choiceIndex]];
    if (!ch) return { ok: false, msg: tx('msg.opcion_invalida') };
    const w = needOp(ch, s, view, inc.x);
    if (w) return { ok: false, msg: tx(w[0], w[1]) };
    // Lo que tenía antes (para mostrar después qué hizo la decisión: dinero, desgaste, repuestos)
    const din0 = s.money;
    const cond0 = {};
    view.equip.forEach((e) => { cond0[e.id] = e.condition; });
    const stock0 = Object.assign({}, s.stock);
    const prob = probOp(ch, s, view, inc.x);
    const lp = labelP(ch, s, view, inc.x);
    const r = ch.ficha ? correrFicha(def, ch, s, view, inc.x) : ch.run(s, view, inc.x);
    if (r.q < 0) r.q = Math.round(r.q * sevMult(ev, def)); // en eventos grandes y con el rol incompleto los errores pesan más
    // Cadena: una mala salida trae otro imprevisto enseguida (en un intento en línea, -3 de calidad: la lista es fija)
    if (r.sigue && INCIDENTS[r.sigue]) {
      const yaEsta = ev.incidents.some((i) => i.key === r.sigue);
      if (esIntento(s) || yaEsta || ev.incidents.length >= BALANCE.incidents.max + 2) { r.q -= 3; r.sigueQ = -3; r.sigue = null; }
      else {
        const d2 = INCIDENTS[r.sigue];
        const x2 = d2.setup ? d2.setup(s, view) : {};
        x2.fase = (inc.x && inc.x.fase) === 'inicio' ? 'medio' : (inc.x && inc.x.fase) || 'medio';
        ev.incidents.splice(ev.step + 1, 0, { key: r.sigue, x: x2, done: false, result: null, cadena: inc.key });
      }
    }
    // Lo que hizo la decisión (para la pantalla y el resultado)
    r.op = ch.k; r.opP = lp || null;
    if (prob !== null && prob < 1) r.prob = Math.round(prob * 100) / 100;
    const din = s.money - din0;
    if (din) r.din = din;
    const desg = [];
    view.equip.filter((e) => !e.fijo).forEach((e) => {
      const real = s.equip.find((y) => y.id === e.id);
      if (!real) desg.push({ type: e.type, n: -cond0[e.id], perdido: true });
      else if (real.condition < cond0[e.id]) desg.push({ type: e.type, n: real.condition - cond0[e.id] });
    });
    if (desg.length) r.desg = desg;
    const gasto = Object.keys(stock0).filter((k) => (s.stock[k] || 0) < stock0[k]);
    if (gasto.length) r.repuesto = gasto;
    inc.done = true;
    inc.result = r;
    ev.deltas.push(r.q);
    ev.step++;
    return { ok: true, q: r.q, msg: r.msg, k: r.k, p: r.p, fama: r.fama || 0, din: r.din || 0, desg: r.desg || null, sigue: r.sigue || null, salio: r.salio };
  }

  /* Subidas de habilidad y ascensos: { k, p, text } (la pantalla los vuelve a armar en el idioma elegido) */
  const upTxt = (k, p) => ({ k, p, text: tx(k, p), toString() { return this.text; } });
  /* Experiencia y ascensos de nivel después de un evento */
  function gainExperience(s, p, intl, ups) {
    if (intl) p.eventos_internacionales = (p.eventos_internacionales || 0) + 1;
    else p.eventos_nacionales = (p.eventos_nacionales || 0) + 1;
    const P = BALANCE.promote;
    const tot = (p.eventos_nacionales || 0) + (p.eventos_internacionales || 0);
    const cur = p.tier || 'junior';
    let next = null;
    if (cur === 'junior' && tot >= P.semi_senior.events && p.skill >= P.semi_senior.skill) next = 'semi_senior';
    else if (cur === 'semi_senior' && tot >= P.senior.events && p.skill >= P.senior.skill) next = 'senior';
    else if (cur === 'senior' && (p.eventos_internacionales || 0) >= P.internacional.intl && p.skill >= P.internacional.skill) next = 'internacional';
    if (!next) return;
    p.tier = next;
    if (!p.owner) {
      const r = ROLES[normRole(p.role)] || ROLES.camarografo;
      p.wage += Math.round((TIERS[next].base - TIERS[cur].base) * r.wageMul * P.wageShare);
      ups.push(upTxt('up.nivel', { nombre: p.name, nivel: { k: 'nivel.' + next }, monto: money(p.wage) }));
    } else ups.push(upTxt('up.nivel_duenio', { nivel: { k: 'nivel.' + next } }));
  }

  function finishEvent(s) {
    const ev = s.currentEvent;
    const avisos0 = Array.isArray(s.avisos) ? s.avisos.length : 0;
    if (!ev) return { ok: false, msg: tx('msg.no_evento') };
    if (ev.step < ev.incidents.length) return { ok: false, msg: tx('msg.faltan_imprevistos') };
    const c = ev.contract;
    const t = EVENT_TYPES[c.type];
    const famaAntes = s.rep;
    const quality = clamp(ev.base + ev.deltas.reduce((a, b) => a + b, 0), 0, 100);
    const B = BALANCE.stars;
    const stars = quality >= B[0] ? 5 : quality >= B[1] ? 4 : quality >= B[2] ? 3 : quality >= B[3] ? 2 : 1;
    // Cámaras propias en "Tu plan": si el evento sale bien, el cliente da una propina por cada ángulo de más
    const nLibres = stars >= 4 && ev.cameraPlan ? clamp(ev.cameraPlan.libres || 0, 0, BALANCE.quality.libreMax) : 0;
    const bonoCamaras = Math.round(c.pay * payMult(c, stars, s) * CAMR.librePago * nLibres);
    const pay = Math.round(c.pay * payMult(c, stars, s)) + bonoCamaras;
    const repRaw = STARS_REP[stars] * (0.5 + c.diff * 0.15);
    // Cuanta más fama tienes, más cuesta seguir subiendo (desde famaPlena ya no cuesta más: nunca deja de subir)
    let repDelta = Math.round(repRaw > 0 ? repRaw * (1 - Math.min(s.rep, BALANCE.famaPlena) / 130) : repRaw);
    // Imprevistos v2: lo que hicieron tus decisiones con la fama (una disculpa, un cliente molesto, una entrevista...)
    const famaImprevistos = ev.incidents.reduce((a, i) => a + ((i.result && i.result.fama) || 0), 0);
    repDelta += famaImprevistos;
    // Protección de principiante: en los primeros 10 eventos la fama no baja (salvo un internacional o un duelo, que no llegan tan pronto)
    const protegido = s.stats.events < BALANCE.learn.events && repDelta < 0 && !c.internacional && !c.rival;
    if (protegido) repDelta = 0;
    // Piso: un evento flojo no te baja de la fama de inicio (sin duelo ni internacional)
    if (repDelta < 0 && !c.internacional && !c.rival) repDelta = Math.max(repDelta, Math.min(0, Math.ceil(BALANCE.famaPiso - s.rep)));
    // Contrato internacional que sale mal: la caída de fama es grande
    let intlFail = false;
    if (c.internacional && stars <= 2) { repDelta -= (c.repRisk || 10); intlFail = true; }
    // Contrato disputado: ganas el duelo solo si tu calidad final supera la de MegaVisión
    let duel = null, rivalQuality = null;
    if (c.rival) {
      rivalQuality = typeof c.rivalQuality === 'number' ? c.rivalQuality : rivalQualityFor(s, c);
      if (quality > rivalQuality) { duel = 'won'; repDelta += BALANCE.rival.winRep; }
      else { duel = 'lost'; repDelta -= BALANCE.rival.loseRep; }
    }
    // Algunos clientes pagan la mitad ahora y el resto unos días después
    const LP = BALANCE.latePay;
    let payNow = pay, payLater = 0, laterDays = 0;
    if (c.internacional && c.payLaterShare && pay > 0) {
      payLater = Math.round(pay * c.payLaterShare); payNow = pay - payLater; laterDays = BALANCE.intl.latePayDays;
    } else if (!ev.tutorial && !c.story && !c.internacional && c.diff >= LP.minDiff && pay > 0 && chance(s, LP.chance)) {
      payLater = Math.round(pay * (1 - LP.share));
      payNow = pay - payLater;
      laterDays = LP.days;
    }
    if (payLater) { s.pending = s.pending || []; s.pending.push({ day: s.day + laterDays, amount: payLater, client: c.client }); }
    // Movilización: aplicación de transporte + combustible de tu flota (ida y vuelta)
    const tp = ev.transporte && !esIntento(s) ? ev.transporte : null;
    const tpTotal = tp ? Math.max(0, Math.round(tp.total || 0)) : 0;
    const transporte = Math.min(tpTotal, topeTransporte(c), Math.max(0, pay - ev.wages - (ev.travelCost || 0)));
    const cubreCliente = tpTotal - transporte;
    s.money += payNow - ev.wages - transporte;
    s.rep = Math.max(0, s.rep + repDelta);
    s.lastWorkDay = s.day + 1; // hoy se trabajó (al cerrar el día, el día nuevo cuenta como el siguiente a un día con evento)
    // Desgaste de equipos (más en eventos grandes y en equipos frágiles), experiencia y moral del personal
    const view = evView(s);
    const W = BALANCE.wear;
    view.equip.forEach((e) => {
      const it = itemOf(e);
      if (it.alquiler || e.fijo) return;
      // desgaste: multiplicador propio (Edición Exclusiva: 0,5 = se gasta la mitad)
      const k = BALANCE.wearByDurability[clamp(it.durabilidad || 3, 1, 5)] * (typeof it.desgaste === 'number' ? clamp(it.desgaste, 0.1, 1) : 1);
      e.condition = clamp(Math.round(e.condition - randInt(s, W.min + c.diff * W.perDiffMin, W.max + c.diff * W.perDiffMax) * k), 1, 100);
    });
    // La ruta hasta otro país también gasta los vehículos que llevaste
    if (ev.viaje) view.equip.filter(esVehiculoFlota).forEach((e) => { e.condition = clamp(e.condition - Math.round(ev.viaje.km * 2 / BALANCE.viajeMovil.desgasteKm), 1, 100); });
    // Los alquileres por evento se devuelven
    const rented = view.equip.filter((e) => itemOf(e).alquiler);
    if (rented.length) s.equip = s.equip.filter((e) => !rented.includes(e));
    // Los vehículos de la flota que fueron (y no se llevaron como equipo) también se gastan, según la distancia
    if (tp) (tp.vehiculos || []).forEach((v) => {
      if (view.equip.some((e) => e.id === v.id)) return;
      const e = s.equip.find((x) => x.id === v.id);
      if (e) e.condition = clamp(e.condition - desgasteVehiculo(tp.km), 1, 100);
    });
    const ups = [];
    // Experiencia por evento: 1 + lo que den las extensiones (regreso del jugador: doble experiencia), nunca más de 3
    const xpEvento = 1 + clamp(extLimite(s, 'xpEvento'), 0, 2);
    view.staff.forEach((p) => {
      p.events++;
      const tired = BALANCE.morale.fatigue * Math.max(0, c.diff - 2);
      if (!p.owner) p.morale = clamp(p.morale + (stars >= 4 ? 6 : stars <= 2 ? -10 : 1) - tired, 0, 100);
      p.xp = (p.xp || 0) + xpEvento;
      if (p.skill < 5 && p.xp >= BALANCE.skillUp[p.skill]) {
        p.skill++;
        p.xp = 0;
        if (!p.owner) p.wage += BALANCE.wage.raisePerLevel;
        ups.push(p.owner ? upTxt('up.habilidad_duenio', { n: p.skill }) : upTxt('up.habilidad', { nombre: p.name, n: p.skill, monto: money(p.wage) }));
      }
      gainExperience(s, p, !!c.internacional, ups);
    });
    s.stats.events++;
    s.recentStars = (Array.isArray(s.recentStars) ? s.recentStars : []).concat([stars]).slice(-BALANCE.trust.last);
    if (stars === 5) s.stats.fiveStars++;
    s.stats.earned += pay;
    s.stats.best[c.type] = Math.max(s.stats.best[c.type] || 0, stars);
    s.stats.good = s.stats.good || {};
    if (stars >= 4) s.stats.good[c.type] = (s.stats.good[c.type] || 0) + 1;
    s.stats.duels = s.stats.duels || { won: 0, lost: 0 };
    if (duel === 'won') s.stats.duels.won++;
    if (duel === 'lost') s.stats.duels.lost++;
    if (c.internacional) s.stats.intl = (s.stats.intl || 0) + 1;
    s.chapterStats = s.chapterStats || { good: {}, duels: 0 };
    if (stars >= 4) s.chapterStats.good[c.type] = (s.chapterStats.good[c.type] || 0) + 1;
    if (duel === 'won') s.chapterStats.duels++;
    s.chapterStats.earned = (s.chapterStats.earned || 0) + pay - ev.wages - (ev.travelCost || 0) + (ev.anticipo || 0) - transporte;
    const title = tx('res.titulo', { icon: t.icon, evento: t.name, cliente: c.client });
    const result = {
      title, type: c.type,
      quality, stars, pay, bonoCamaras, camarasExtra: nLibres, wages: ev.wages, net: pay - ev.wages - (ev.travelCost || 0) + (ev.anticipo || 0) - transporte, repDelta, ups,
      protegido, // la fama habría bajado, pero la protección de principiante la dejó igual (el resultado lo explica)
      protegidoQuedan: Math.max(0, BALANCE.learn.events - s.stats.events), // eventos que quedan con la protección
      // Movilización: { total, app, combustible, eleccion ('economico' | 'xl' | 'carga' | null), km, personas, bultos,
      //   vehiculos: [{ id, type, nombre }], autos, fletes, incluido ('viaje' en un internacional), soloFlota } o null
      transporte: tp ? resumenTransporte(tp, transporte, cubreCliente) : null,
      rival: !!c.rival, duel, // duel: 'won' | 'lost' | null
      rivalQuality, // calidad de MegaVisión en un contrato disputado (o null)
      payNow, payLater, payLaterDays: laterDays, // cobro en dos partes
      dailyCost: dailyCost(s),
      base: ev.base, parts: ev.parts,
      incidents: ev.incidents.map((i) => { const tt = textOf(INCIDENTS[i.key], view, i.x); return { key: i.key, text: tt.text, k: tt.k, p: tt.p, result: i.result, cadena: i.cadena || null, bueno: !!INCIDENTS[i.key].bueno }; }),
      famaImprevistos, // fama que sumaron o restaron las decisiones (ya va dentro de repDelta)
      crewPlan: ev.crewPlan || null, cameraPlan: ev.cameraPlan || null,
      internacional: !!c.internacional, travelCost: ev.travelCost || 0, anticipo: ev.anticipo || 0, viaje: ev.viaje || null, travelDays: c.internacional ? (c.travelDays || 0) : 0, intlFail,
    };
    log(s, 'log.resultado', { estrellas: '⭐'.repeat(stars), evento: { k: 'ev.' + c.type }, cliente: c.client, monto: money(payNow),
      despues: payLater ? { k: 'log.resultado_despues', p: { monto: money(payLater), n: laterDays } } : '', sueldos: money(ev.wages), fama: (repDelta >= 0 ? '+' : '') + repDelta });
    if (payLater) log(s, 'log.pago_mitad', { cliente: c.client, n: laterDays });
    if (transporte > 0) log(s, 'log.transporte', { cliente: c.client, km: tp.km, monto: money(transporte) });
    ups.forEach((u) => log(s, 'log.subio', { texto: { k: u.k, p: u.p } }));
    if (intlFail) log(s, 'log.intl_fallo', { cliente: c.client, n: c.repRisk || 10 });
    else if (c.internacional) log(s, 'log.intl_ok', { cliente: c.client, pais: paisP(c) });
    if (duel === 'won') log(s, 'log.duelo_ganado', { q: quality, rq: rivalQuality, n: BALANCE.rival.winRep, frase: { k: pick(s, D.TAUNTS.duelWin) } });
    if (duel === 'lost') log(s, 'log.duelo_perdido', { q: quality, rq: rivalQuality, n: BALANCE.rival.loseRep, frase: { k: pick(s, D.TAUNTS.duelLose) } });
    storyMilestone(s, c.type, stars, duel);
    cadaExt(s, 'alTerminarEvento', (h) => h(s, result, c));
    s.currentEvent = null;
    s.lastResult = result;
    // El premio del capítulo entra antes de pasar el día (así cuenta para la caja frente a la quiebra)
    result.chapterDone = checkChapter(s);
    if (esIntento(s)) {
      // Intentos en línea: igual que siempre (el evento ocupa el día; el servidor lo repite así)
      nextDay(s);
      for (let i = 0; i < result.travelDays && !s.gameOver; i++) { log(s, 'log.viajando', { pais: paisP(c) }); nextDay(s, { travel: true }); }
    } else {
      // Varios eventos por día: este evento usa un turno (mañana, tarde o noche). El día se cierra solo al usar el
      // último turno o con un evento que ocupa el día entero; si no, sigue el mismo día (los gastos fijos se cobran al cerrar).
      const H = hoyDe(s), DIA = BALANCE.dia, FR = franjasDia(s);
      H.n++; H.pagos += pay; H.ganancia += result.net;
      H.eventos.push({ t: c.type, e: stars, g: result.net });
      const jornada = jornadaCompleta(c);
      const cierra = jornada || H.n >= FR;
      result.dia = { turno: H.n - 1, n: H.n, max: FR, jornada, cerrado: cierra, gastos: dailyCost(s), dias: 1, parte: 0, conOtro: null };
      if (cierra) {
        if (jornada && !c.internacional) log(s, 'log.dia_completo', { evento: { k: 'ev.' + c.type } });
        nextDay(s);
        // Días de viaje: no puedes tomar otros contratos (los días pasan solos)
        for (let i = 0; i < result.travelDays && !s.gameOver; i++) { log(s, 'log.viajando', { pais: paisP(c) }); nextDay(s, { travel: true }); }
        // Al volver de otro país las ofertas de antes ya vencieron: te esperan algunas nuevas
        if (c.movilViaje && !s.gameOver) while (s.contracts.length < 3 && addContract(s)) { /* hasta 3 */ }
        // Lo que se cobró de verdad al cerrar (con los días de viaje, todos esos días)
        if (s.resumenDia) { result.dia.gastos = s.resumenDia.gastos; result.dia.dias = s.resumenDia.dias || 1; }
      } else {
        result.dia.conOtro = Math.round(result.dia.gastos / (H.n + 1));
        // Con pocas ofertas, a veces llama un cliente con un evento para más tarde
        const L = DIA.llamada;
        if (L && s.contracts.length < L.si && !inTutorial(s) && chance(s, L.chance)) {
          const k = addContract(s);
          if (k) log(s, 'log.llamada', { cliente: k.client, evento: { k: 'ev.' + k.type } });
        }
      }
      result.dia.parte = Math.round(result.dia.gastos / H.n);
    }
    if (!result.chapterDone) result.chapterDone = checkChapter(s);
    result.avisos = (s.avisos || []).slice(Math.min(avisos0, (s.avisos || []).length));
    // Fama antes y la que queda de verdad (con lo que sumaron las extensiones y el día que pasó): la que muestra el resultado
    result.famaAntes = famaAntes;
    result.fama = s.rep;
    return { ok: true, result };
  }

  /* ---------- Historia ---------- */
  function checkChapter(s) {
    if (s.storyDone) return null;
    const ch = CHAPTERS[s.chapter];
    if (!ch || !ch.check(s)) return null;
    s.money += ch.reward;
    aviso(s, 'capitulo', 'log.capitulo', { titulo: { k: 'cap.' + s.chapter + '.title' }, texto: { k: 'cap.' + s.chapter + '.done' } });
    const done = { chapter: s.chapter, title: ch.title, text: ch.done, reward: ch.reward, day: s.day };
    if (!Array.isArray(s.capCompletados)) s.capCompletados = [];
    s.capCompletados.push(done);
    if (s.chapter >= CHAPTERS.length - 1) {
      s.storyDone = true;
      cadaExt(s, 'alHistoria', (h) => h(s)); // la Temporada 2 (js/saga2.js) empieza aquí
    } else {
      s.chapter++;
      s.chapterStats = { good: {}, duels: 0 };
      const next = CHAPTERS[s.chapter];
      s.storyNext = next.offer ? s.day + next.offer.first : 0;
    }
    return done;
  }

  /* Mensajes cortos de la historia a mitad de capítulo */
  function storyMilestone(s, type, stars, duel) {
    if (s.storyDone) return;
    const g = good(s, type);
    if (s.chapter === 2 && type === 'lanzamiento') {
      if (stars >= 4 && g === 1) log(s, 'historia.lucia_bien');
      else if (stars < 4) log(s, 'historia.lucia_regular');
    }
    if (s.chapter === 3 && duel === 'won' && duelsWon(s) === 1) log(s, 'historia.ramiro_duelo');
    if (s.chapter === 4 && type === 'ligapro') {
      if (stars >= 4 && g === 1) log(s, 'historia.aurelio_bien');
      else if (stars < 4) log(s, 'historia.aurelio_mal');
    }
    if (s.chapter === 5 && type === 'final' && stars < 5) log(s, 'historia.ramiro_final');
  }

  /* ---------- Guardar / cargar ---------- */
  function migrateStaff(p) {
    p.role = normRole(p.role);
    if (!ROLES[p.role]) p.role = 'camarografo';
    if (!p.tier) p.tier = p.owner ? 'semi_senior' : p.skill >= 4 ? 'senior' : p.skill >= 3 ? 'semi_senior' : 'junior';
    if (typeof p.eventos_nacionales !== 'number') p.eventos_nacionales = p.events || 0;
    if (typeof p.eventos_internacionales !== 'number') p.eventos_internacionales = 0;
  }
  function serialize(s) { return JSON.stringify(s); }
  /* Cargar una partida guardada. Cada paso de la migración va por separado (auditoría 13-nov): si un campo viejo o raro
     hace fallar un paso, ese paso se salta y la partida igual se abre (antes cualquier error devolvía null y el juego
     empezaba una partida nueva encima). null solo si no es JSON, no es una partida (sin staff) o la guardó un juego más
     nuevo (v mayor que SAVE_VERSION): ahí la pantalla "No pudimos abrir tu partida" la guarda aparte y pregunta. */
  function deserialize(str) {
    let s;
    try { s = JSON.parse(str); } catch (e) { return null; }
    if (!s || typeof s !== 'object' || !(s.v === 1 || s.v === 2 || s.v === 3 || s.v === SAVE_VERSION) || !Array.isArray(s.staff)) return null;
    const fallos = [];
    const paso = (k, fn) => { try { fn(); } catch (e) { fallos.push(k); } };
    // Rellenar campos nuevos en partidas guardadas antes
    paso('stats', () => {
      if (!s.stats || typeof s.stats !== 'object') s.stats = { events: 0, fiveStars: 0, earned: 0, best: {} };
      if (typeof s.stats.events !== 'number') s.stats.events = Number(s.stats.events) || 0;
      s.stats.best = s.stats.best && typeof s.stats.best === 'object' ? s.stats.best : {};
      if (!s.stats.good) {
        s.stats.good = {};
        Object.keys(s.stats.best).forEach((k) => { if (s.stats.best[k] >= 4) s.stats.good[k] = 1; });
      }
      s.stats.duels = s.stats.duels || { won: 0, lost: 0 };
      if (typeof s.stats.intl !== 'number') s.stats.intl = 0;
    });
    paso('chapterStats', () => {
      if (!s.chapterStats) {
        // Partida vieja: lo mejor que se sabe es el mejor resultado de cada tipo
        s.chapterStats = { good: {}, duels: 0 };
        const ch = CHAPTERS[s.chapter];
        if (ch && ch.target && (s.stats.best[ch.target] || 0) >= 4) s.chapterStats.good[ch.target] = 1;
      }
    });
    paso('storyNext', () => {
      if (typeof s.storyNext !== 'number') {
        const ch = CHAPTERS[s.chapter];
        s.storyNext = ch && ch.offer ? s.day + 1 : 0;
      }
    });
    paso('contracts', () => {
      s.contracts = (Array.isArray(s.contracts) ? s.contracts : []).filter((c) => c && typeof c === 'object');
      s.contracts.forEach((c) => {
        c.rival = !!c.rival; c.story = !!c.story;
        if (c.rival && typeof c.rivalQuality !== 'number') c.rivalQuality = rivalQualityFor(s, c);
      });
    });
    paso('rivalActual', () => {
      if (s.currentEvent && s.currentEvent.contract && s.currentEvent.contract.rival && typeof s.currentEvent.contract.rivalQuality !== 'number') {
        s.currentEvent.contract.rivalQuality = rivalQualityFor(s, s.currentEvent.contract);
      }
    });
    paso('varios', () => {
      if (!Array.isArray(s.pending)) s.pending = [];
      if (typeof s.lastWorkDay !== 'number') s.lastWorkDay = s.day;
    });
    // v3: roles nuevos, niveles de experiencia, equipos que ya no existen
    paso('staff', () => {
      s.staff = s.staff.filter((p) => p && typeof p === 'object');
      s.staff.forEach((p) => paso('staff1', () => migrateStaff(p)));
    });
    paso('candidates', () => {
      s.candidates = (Array.isArray(s.candidates) ? s.candidates : []).filter((p) => p && typeof p === 'object');
      s.candidates.forEach(migrateStaff);
    });
    paso('equip', () => {
      s.equip = (Array.isArray(s.equip) ? s.equip : []).filter((e) => e && typeof e.type === 'string');
      s.equip.forEach((e) => { if (D.ITEM_ALIAS[e.type]) e.type = D.ITEM_ALIAS[e.type]; });
      // La cámara de Don Ramiro (partidas de antes de la marca starter): el nombre se arma con su clave al mostrarla
      s.equip.forEach((e) => { if (e.nick && !e.starter && (e.nick === TEXTOS['equipo.camara_ramiro'] || (e.id === 2 && e.type === 'cam_basic'))) e.starter = true; });
    });
    paso('listas', () => {
      if (typeof s.redDays !== 'number') s.redDays = 0;
      if (!Array.isArray(s.recentStars)) s.recentStars = [];
      if (typeof s.intlNext !== 'number') s.intlNext = 0;
      if (typeof s.movilNext !== 'number') s.movilNext = 0;
      if (!Array.isArray(s.avisos)) s.avisos = [];
      if (!Array.isArray(s.capCompletados)) s.capCompletados = [];
    });
    // v4: turnos del día (una partida vieja empieza el día de hoy sin eventos hechos)
    paso('hoy', () => { hoyDe(s); });
    paso('resumenDia', () => { if (s.resumenDia && typeof s.resumenDia !== 'object') s.resumenDia = null; });
    paso('eventoActual', () => {
      if (s.currentEvent && !s.currentEvent.crewPlan) {
        s.currentEvent.crewPlan = crewPlan(s, s.currentEvent.contract, s.currentEvent.staffIds, s.currentEvent.equipIds);
        s.currentEvent.cameraPlan = cameraPlan(s, s.currentEvent.contract, s.currentEvent.equipIds, s.currentEvent.staffIds, s.currentEvent.colocacion || null);
      }
      if (s.currentEvent) s.currentEvent.incidents = s.currentEvent.incidents.filter((i) => INCIDENTS[i.key]);
    });
    // Un evento en curso que no se pudo arreglar se descarta (mejor que no poder abrir la partida)
    if (fallos.includes('eventoActual') || fallos.includes('rivalActual')) {
      paso('sinEvento', () => { if (s.currentEvent && !(s.currentEvent.contract && Array.isArray(s.currentEvent.incidents))) s.currentEvent = null; });
    }
    paso('log', () => { s.log = (Array.isArray(s.log) ? s.log : []).filter((l) => l && typeof l.text === 'string'); });
    s.v = SAVE_VERSION;
    paso('extensiones', () => migrarExt(s));
    // Lo mínimo para jugar: si esto no está, la partida no sirve (null: se guarda aparte y se pregunta)
    if (!s.stats || typeof s.stats.events !== 'number' || !Array.isArray(s.equip) || !Array.isArray(s.contracts) || !s.staff.some((p) => p && p.owner)) return null;
    if (fallos.length) {
      try { Object.defineProperty(s, '__migracion', { value: fallos, enumerable: false }); } catch (e) { /* nada */ }
      if (typeof console !== 'undefined' && console.warn) console.warn('[partida] pasos de la migración que fallaron:', fallos.join(', '));
    }
    return s;
  }

  /* ---------- Cuánto rinde una oferta (tarjetas de Clientes, bot de la demo y de las pruebas) ----------
     Con lo que propone "Elegir lo mejor" (suggestLoadout): estrellas esperadas (rango.esperado de computeQuality), lo
     que se espera ganar y si se puede hacer de verdad. `falta`: lo que falta para hacerlo bien (claves de texto
     of.falta.*): cámaras, switcher, consola, transmisión, repeticiones, gráficos o personal.
     { stars, esperado, net, staffIds, equipIds, falta: [...], puede } — puede = false si con lo que tienes no se puede
     armar (faltan cámaras, switcher, equipo de transmisión o personal mínimo) y sale 1★. */
  const FALTA_GRAVE = ['camaras', 'switcher', 'transmision', 'personal'];
  const FALTA_PARTE = { 'parte.sin_switcher': 'switcher', 'parte.sin_consola': 'consola', 'parte.sin_equipo_transmision': 'transmision',
    'parte.sin_repeticiones': 'repeticiones', 'parte.sin_graficos': 'graficos', 'parte.falta_rol': 'personal', 'parte.sin_shader': 'personal' };
  function estrellasDe(q) { const B = BALANCE.stars; return q >= B[0] ? 5 : q >= B[1] ? 4 : q >= B[2] ? 3 : q >= B[3] ? 2 : 1; }
  function estimarOferta(s, c) {
    if (!c) return null;
    const lo = suggestLoadout(s, c.id);
    const staff = s.staff.filter((p) => lo.staffIds.includes(p.id));
    const equip = s.equip.filter((e) => lo.equipIds.includes(e.id));
    const falta = [];
    if (!equip.some((e) => isCamLike(itemOf(e)))) {
      return { stars: 1, esperado: 0, net: -1, staffIds: lo.staffIds, equipIds: lo.equipIds, falta: ['camaras'], puede: false };
    }
    const cq = computeQuality(s, c, staff, equip);
    const esperado = cq.rango.esperado, stars = estrellasDe(esperado);
    const req = cq.cameraPlan.positions.filter((p) => !p.opcional);
    if (req.some((p) => !p.asignado)) falta.push('camaras');
    cq.parts.forEach((x) => { const f = FALTA_PARTE[x[2]]; if (f && x[1] < 0 && !falta.includes(f)) falta.push(f); });
    if (c.internacional && requisitosInternacional(s, c, lo.staffIds, lo.equipIds).some((r) => r.obligatorio && !r.ok) && !falta.includes('personal')) falta.push('personal');
    const net = Math.round(c.pay * payMult(c, stars, s) - staff.reduce((a, p) => a + eventWage(p, c.diff), 0)
      - (c.movilViaje ? costoViaje(s, c, lo.staffIds, lo.equipIds).total - (c.anticipo || 0) : c.travelCost || 0));
    return { stars, esperado, net, staffIds: lo.staffIds, equipIds: lo.equipIds, falta, puede: !(stars <= 1 && falta.some((k) => FALTA_GRAVE.includes(k))) };
  }
  // La oferta recomendada: la que más rinde entre las que se pueden hacer con 2★ o más (la historia y los duelos que se
  // pueden ganar pesan más). null si ninguna conviene. `est`: { id: estimarOferta } ya calculadas (opcional).
  function ofertaRecomendada(s, est) {
    let best = null;
    (s.contracts || []).forEach((c) => {
      const e = (est && est[c.id]) || estimarOferta(s, c);
      if (!e || !e.puede || e.stars < 2) return;
      if (c.internacional && e.falta.length) return;
      if (e.net <= 0 && !c.story) return;
      if (c.rival && e.esperado < (c.rivalQuality || 0) + 5) return;
      const score = Math.max(1, e.net) * (c.story ? 2 : 1) * (e.stars >= 3 ? 1 : 0.5);
      if (!best || score > best.score) best = { id: c.id, score };
    });
    return best ? best.id : null;
  }

  /* ---------- Partida de demostración (?demo=cap4) ----------
     Se arma jugando con las mismas reglas (un bot sencillo compra, contrata y cubre eventos) hasta llegar al
     capítulo 4; después se agregan con las funciones de la lógica un contrato disputado por MegaVisión y una
     oferta internacional para mostrarlos. Siempre sale igual (semilla fija). */
  const DEMO_COMPRAS = ['audio_basic', 'cam_basic', 'switch_basic', 'encoder', 'mics', 'sop_tripode_basico', 'router4g', 'raincover', 'ups',
    'cam_pro', 'audio_pro', 'sop_tripode_basico', 'cam_cine', 'ic_hollyband_solidkom_c2', 'gfx_kasparcg_pc', 'sw_vmax_pro_pc', 'enc_kilovista_p3', 'cam_cine'];
  function demoTurn(s) {
    const dc = dailyCost(s);
    if (s.stock.cable < 2 && s.money > 300) buyConsumable(s, 'cable', 1);
    s.equip.filter((e) => e.condition < 45).forEach((e) => { if (s.money > repairCost(e) + 400) repair(s, e.id); });
    const owned = {};
    s.equip.forEach((e) => { owned[e.type] = (owned[e.type] || 0) + 1; });
    const want = {};
    for (const k of DEMO_COMPRAS) {
      want[k] = (want[k] || 0) + 1;
      if ((owned[k] || 0) >= want[k]) continue;
      const it = CATALOG[k];
      if (it.minRep <= s.rep && s.money > it.price + 900 + 6 * dc) buy(s, k);
      break;
    }
    const cams = countCat(s, 'cam');
    const need = { camarografo: Math.min(cams - 1, s.rep < 10 ? 1 : 2), director: cams >= 2 ? 1 : 0, sonidista: 1, tecnico_transmision: countCat(s, 'encoder') ? 1 : 0,
      cablero: cams >= 3 ? 1 : 0, coordinador_piso: s.rep >= 12 ? 1 : 0, productor: s.rep >= 14 ? 1 : 0, operador_graficos: countCat(s, 'graphics') ? 1 : 0 };
    s.candidates.slice().sort((a, b) => b.skill - a.skill).forEach((c) => {
      const r = normRole(c.role);
      const have = s.staff.filter((p) => !p.owner && normRole(p.role) === r).length;
      if (have < (need[r] || 0) && c.tier !== 'internacional' && s.staff.length < 10 && s.money > c.wage * 2 + 500 + 3 * dc) hire(s, c.id);
    });
    if (s.contracts.length < 2 && s.money > 600) marketing(s, 'redes');
    let best = null;
    s.contracts.forEach((c) => {
      if (c.internacional) return;
      const lo = suggestLoadout(s, c.id);
      const equip = s.equip.filter((e) => lo.equipIds.includes(e.id));
      if (!equip.some((e) => itemOf(e).cat === 'cam')) return;
      const est = estimarOferta(s, c), q = est.esperado, st = est.stars, net = est.net;
      if (net <= 0 && !c.story) return;
      if (c.rival && q < c.rivalQuality + 8) return;
      const score = net * (c.story ? 2 : 1) * (st >= 3 ? 1 : 0.4);
      if (!best || score > best.score) best = { c, lo, score };
    });
    if (!best) { nextDay(s); return; }
    startEvent(s, best.c.id, best.lo.staffIds, best.lo.equipIds);
    let inc, guard = 0;
    while ((inc = currentIncident(s)) && guard++ < 10) resolveIncident(s, inc.choices.find((x) => x.ok).i);
    finishEvent(s);
  }
  function demoGame(kind, seed) {
    if (kind !== 'cap4') return null;
    const s = newGame(seed === undefined ? 56 : seed);
    for (let i = 0; i < 400 && !s.gameOver && !s.storyDone && s.chapter < 3; i++) demoTurn(s);
    if (s.gameOver || s.chapter !== 3) return null;
    // Lo que se quiere mostrar: un duelo con MegaVisión y una oferta internacional
    s.contracts = s.contracts.filter((c) => !c.internacional).slice(0, BALANCE.maxContracts - 3);
    // El duelo: de varias ofertas disputadas posibles se queda la que mejor se puede pelear con lo que tienes
    const cands = ['lucha_libre', 'graduacion', 'barrial', 'boxeo'].filter((k) => EVENT_TYPES[k].minRep <= s.rep)
      .map((k) => addContract(s, k, 1, { rival: true })).filter(Boolean).map((c) => {
        const lo = suggestLoadout(s, c.id);
        const q = computeQuality(s, c, s.staff.filter((p) => lo.staffIds.includes(p.id)), s.equip.filter((e) => lo.equipIds.includes(e.id))).rango.esperado;
        return { c, m: q - c.rivalQuality };
      }).sort((x, y) => y.m - x.m);
    cands.slice(1).forEach((x) => { s.contracts = s.contracts.filter((c) => c !== x.c); });
    const kinds = intlEligible(s);
    addIntlContract(s, kinds.length ? null : 'regional');
    s.intlNext = s.day + BALANCE.intl.every[0];
    s.avisos = []; s.capCompletados = []; s.lastResult = null;
    s.chapterSeen = s.chapter - 1; // se muestra la presentación del capítulo 4
    s.demo = kind;
    return s;
  }

  /* ---------- Imprevistos del plan de cámaras (28-oct) ----------
     Dependen de dónde pusiste cada cámara (view.camPlan, el plan con el que se salió al aire): un plan con posiciones
     flojas hace más probable que "no se vea la jugada"; uno con combos, que una cámara capte el momento perfecto. */
  const debiles = (cp) => (cp && Array.isArray(cp.positions) ? cp.positions.filter((p) => !p.opcional && (!p.asignado || p.ajuste < 0.5)) : []);
  // (la minicámara en la red va primero: en el fútbol la toma perfecta es el gol desde adentro del arco)
  const COMBOS_TOMA = ['cam.r.estrella', 'cam.r.combo_esquinas', 'cam.r.combo_grua', 'cam.r.lenta_repe', 'cam.r.dron_afuera', 'cam.r.var', 'cam.r.mini_arco'];
  const combosToma = (cp) => {
    const l = cp && Array.isArray(cp.combos) ? cp.combos.filter((cb) => COMBOS_TOMA.includes(cb.k) && cb.pts > 0) : [];
    const gol = l.find((cb) => cb.k === 'cam.r.mini_arco');
    return gol ? [gol].concat(l.filter((cb) => cb !== gol)) : l;
  };
  const reqCams = (cp) => (cp && Array.isArray(cp.positions) ? cp.positions.filter((p) => !p.opcional).length : 0);
  registrarImprevisto('plano_perdido', {
    rol: 'camarografo',
    weight: (s, ev) => 0.5 + 6 * debiles(ev.camPlan).length / Math.max(1, reqCams(ev.camPlan)),
    when: (s, ev) => !!ev.camPlan && !isFuneral(ev) && reqCams(ev.camPlan) >= 2 && debiles(ev.camPlan).length > 0,
    setup: (s, ev) => { const d = debiles(ev.camPlan); return { pos: d.length ? d[0].nombre : '' }; },
    text: (ev, x) => [isSport(ev) ? 'inc.plano_perdido.t.deporte' : 'inc.plano_perdido.t', { pos: (x && x.pos) || '' }],
    ops: [
      { k: 'o0', solo: (s, ev) => canReplay(s, ev), falta: 'need.repeticion', si: { q: -2, r: 'r0' } },
      { k: 'o1', solo: (s, ev) => camsOf(ev).length >= 2, falta: 'need.dos_camaras', si: { q: -5, r: 'r1' } },
      { k: 'o2', quien: 'camarografo', si: { q: -1, r: 'r3' }, no: { q: -9, r: 'r2' } },
    ],
  });
  registrarImprevisto('toma_combo', {
    bueno: true,
    weight: () => 0.5,
    when: (s, ev) => !!ev.camPlan && !isFuneral(ev) && combosToma(ev.camPlan).length > 0,
    setup: (s, ev) => { const cb = combosToma(ev.camPlan); return { combo: cb.length ? cb[0].k : '' }; },
    text: (ev, x) => (x && x.combo === 'cam.r.mini_arco' ? ['inc.toma_combo.t.gol'] : ['inc.toma_combo.t', { combo: x && x.combo ? { k: x.combo } : '' }]),
    ops: [
      { k: 'o0', si: { q: 2, r: 'r0' } },
      { k: 'o1', solo: (s, ev) => canReplay(s, ev), falta: 'need.repeticion', si: { q: 3, r: 'r1' } },
      { k: 'o2', si: { q: 0, r: 'r2' } },
    ],
  });

  aplicarTextos();

  const API = {
    ROLES, CATALOG, CONSUMABLES, EVENT_TYPES, CHAPTERS, INCIDENTS, CATEGORIAS, TIERS, INTL_KINDS, TEXTOS,
    ROLE_ALIAS, ROLE_KEYS, TIER_KEYS,
    newGame, addContract, addIntlContract, costoViaje, estadoIntl, marketing, refreshCandidates, hire, fire, searchStaff,
    // Personal internacional
    cursoIntl, cursoIntlCosto, puedeCursoIntl, darCursoIntl, searchStaffIntl, ayudaIntl, intlPersonalDisponible, isIntlExp, nuevoNombre: staffName, INTL_CREDITOS: D.INTL_CREDITOS,
    buy, buyConsumable, repair, sell, repairCost, sellPrice, nextDay, shopByCategory, enVenta, novedades,
    computeQuality, camGeo, suggestLoadout, estimarOferta, ofertaRecomendada, estrellasDe, lenteFaltante, dependencias, necesidades, opcionesDependencia, piezasParaCamara, opcionesLente, comboDe, creditosJuego, COMBO_CREDITOS: D.COMBO_CREDITOS, camaraParaPerfil, startEvent, currentIncident, resolveIncident, finishEvent,
    empezarReto, resolverReto, // mini retos (js/retos.js)
    elegirOpcion, // imprevistos v2: la opción razonable (bot de pruebas y fantasma de los duelos)
    crewPlan, cameraPlan, validarColocacion, CAMARAS_REGLAS: CAMR, crewReq, requisitosInternacional, normRole, baseWage,
    canonRole: normRole, // nombre anterior (lo usan premium.js y duelos.js)
    checkChapter, countCat, serialize, deserialize, money, tx, setTraductor,
    takeAvisos, takeChapterDone, venue, venueName, qualityRange,
    // Varios eventos por día
    turnoDia, jornadaCompleta, takeResumenDia,
    BALANCE, dailyCost, dailyCostBreakdown, eventWage, rivalQualityFor, SAVE_VERSION,
    staffName: nombrePersona, equipName, paisNombre, bankruptLimit, bankruptInfo, payFactor, payMult, demoGame,
    // Extensiones
    equipoOcupado: () => false,   // solo por si una pantalla vieja (envivo-v76) sigue en la caché del navegador
    registrarExtension, extensiones, franjasDia, esIntento, extActivas, extSuma, maxStaff, maxEquip, cuentaBodega, esDeDiamantes, rnd, log, aviso, registrarTipoEvento,
    registrarImprevisto, incAyuda, itemOf,
    // Unidades móviles por dentro
    movilDe, dentroDe, conDentro, montadoEn, extrasDe, puestosMovil, espaciosMovil, mejorasDentro, mejorarDentro, valorMejoras, faltaMovil, sePuedeMontar, montar, desmontar,
    // Movilización y flota
    planTransporte, vaMontado, distanciaKm, bultosDe, flota, flotaDe, esVehiculoFlota, tarifaApp, desgasteVehiculo, vehiclesDaily, publicidadFlota, topeTransporte,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.Game = API;
})(typeof window !== 'undefined' ? window : globalThis);
