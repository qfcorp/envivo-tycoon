# 📒 PLAN DEL PROYECTO — EN VIVO Tycoon (nombre provisional)

Juego de gestión (tipo "tycoon") de una productora de eventos y transmisiones en vivo.
Inspirado en la idea de Kingshot, pero un solo jugador al inicio.

## 🎯 Idea del juego

Empiezas con una productora pequeña en un garaje. Buscas clientes, contratas
personal (camarógrafos, operador de vMix, sonidista, técnico de streaming),
compras equipos y cubres eventos. Durante cada evento pasan imprevistos
(se rompe un cable, se cae el internet, llueve, el camarógrafo llega tarde)
y tú decides cómo resolverlos. Con el dinero y la fama creces hasta
transmitir finales en estadios.

## 🔁 Ciclo del juego

1. Clientes: llegan ofertas de eventos (pago, requisitos, dificultad).
2. Preparar: eliges qué personal y qué equipos llevar.
3. En vivo: imprevistos aleatorios con decisiones.
4. Resultado: cobras, estrellas del cliente, sube o baja la fama.
5. Crecer: comprar/reparar equipo, contratar mejor personal, capítulos de historia.
6. Día: hasta 3 eventos por día (mañana, tarde y noche). Los gastos fijos se cobran una vez, al "Cerrar el día" (o solos al usar los 3 turnos), y se reparten entre los eventos de ese día.

## 🧱 Tecnología

- HTML + CSS + JavaScript puro (sin instalar nada). Se abre en el navegador del celular.
- `js/logic.js` → reglas del juego (se puede probar con Node sin navegador).
- `js/ui.js` → pantallas.
- Guardado automático en el mismo navegador (localStorage).
- Pruebas: `tests/` (simulación de cientos de partidas + prueba en celular simulado).

## 🗺️ Fases

### Fase 1 — Prototipo jugable ✅ (22 oct 2026)
- [x] Bloc de notas del plan (este archivo)
- [x] Lógica: dinero, fama, días, 6 capítulos de historia (Don Ramiro, rival MegaVisión)
- [x] Clientes: 9 tipos de evento (misa → final de campeonato) con requisitos
- [x] Buscar clientes: redes, anuncio pagado, visitar en persona
- [x] Personal: 4 roles, contratar, despedir, habilidad que sube, moral y renuncias
- [x] Equipos: 12 equipos en tienda, desgaste, reparar, vender, repuestos
- [x] Evento en vivo con 11 tipos de imprevistos y 2-3 decisiones cada uno
- [x] Interfaz para celular (5 pestañas) con consejo de qué falta
- [x] Guardado automático (si cierras en pleno evento, sigue donde quedó)
- [x] Pruebas: 400 partidas simuladas sin errores + celular simulado OK
- [x] Versión de un solo archivo (dist/) y enlace para jugar
- [x] Subido a GitHub: qfcorp/envivo-tycoon

### Pendientes de ajuste (balance)
- [x] Capítulos 4→5→6 se completaban muy seguido (~4 días entre ellos). Rediseñados (ver abajo).
- [ ] Revisar si el inicio es muy difícil para alguien que no contrata personal.
- [x] El bot ganaba todos los duelos contra MegaVisión y el juego era muy fácil. Rebalanceado (ver "Dificultad" abajo).
- [ ] Probar con jugadores reales si el capítulo 4 (crecer sin quebrar) se siente justo.

### Historia (6 capítulos) · ritmo medido con el bot (día mediano en que se completa)
| Cap. | Personaje | Objetivo | Día (antes) | Día (ahora) |
|---|---|---|---|---|
| 1 · El garaje | Don Ramiro | 3 eventos | 4 | 4 |
| 2 · Armando el equipo | Don Ramiro | 2 cámaras, 3 contratados, 15 de fama | 32 | ~50 |
| 3 · El gran lanzamiento | Lucía Mena (marca) | 2 lanzamientos de marca con 4⭐+ | 45 | ~70 |
| 4 · La rival | Germán Vélez (MegaVisión) | 3 duelos ganados + 40 de fama + ganar $6.000 en el capítulo | 60 | ~125 |
| 5 · Al estadio | Don Aurelio (dirigente) | Switcher de producción (calidad 4+) + 2 partidos de LigaPrima con 4⭐+ | 79 | ~160 |
| 6 · La final | Don Ramiro | Final de campeonato con 5⭐ (65 de fama) | ~103 | ~210 |

Reglas nuevas:
- Ofertas de la historia: el evento que pide el capítulo (lanzamiento, LigaPro, final) ya no aparece al azar; llega como oferta especial cada cierto tiempo (cap. 3: cada 6 días; cap. 5: cada 10; cap. 6: la final a los 18 días y luego cada 10). MegaVisión no puede robarlas.
- LigaPro solo aparece desde el capítulo 5 y la final desde el 6 (en modo libre, siempre).
- Contratos disputados (desde el capítulo 4): 20% de las ofertas de dificultad 2+. Pagan 30% más y son 1 punto más difíciles. Cada uno muestra la calidad que promete MegaVisión (entre 45 y 95, sube con el capítulo y la dificultad). Ganas el duelo solo si tu calidad final la supera (+3 fama extra); si no, lo pierdes (-4 fama extra). Ya no hay empates.
- Lo que pide cada capítulo (lanzamientos, partidos, duelos) cuenta desde que empieza ese capítulo.

### Temporada 2 · capítulos 7 a 10 (`js/saga2.js`, pruebas: `tests/test_temporada2.js`)
Empieza cuando termina la historia de 6 capítulos. Es una capa aparte (`s.saga2 = { cap, hecho, prog, pend... }`, extensión de la lógica, gancho nuevo `alHistoria`): **no cambia `storyDone` ni `CHAPTERS`** (el pago, los contratos, la rival y los internacionales dependen de `storyDone`). Una partida vieja que ya terminó la historia la empieza al cargar, con una ventana de bienvenida. No se aplica a los intentos en línea.
| Cap. | Personaje | Objetivo | Premio | Cómo llegan las ofertas |
|---|---|---|---|---|
| 7 · Rumbo al exterior | Lucía Mena | 6 contratos internacionales con 3⭐+ | $8.000, +3 fama, trofeo "Pasaporte de oro" | un internacional cada 14 días (los de siempre llegan cada 18 a 30) |
| 8 · MegaVisión vuelve | Valeria Escudero (nueva dueña, retrato nuevo) | 8 duelos ganados + 75 de fama | $10.000, +2 fama | siempre hay 1 contrato disputado (cada 6 días) y MegaVisión llega con +4 de calidad |
| 9 · La gran cadena | Don Aurelio | 5 eventos de dificultad 5 con 4⭐+, con 3 cámaras de calidad 4+ y 4 personas Senior o mejor | $14.000, +2 fama, decoración "pantalla" de la sede | una "Final" de Cadena Meridiana cada 14 días (oferta de la historia) |
| 10 · Productora del continente | Don Ramiro | "Final Continental" (tipo `saga2_continental`, como la final pero con 6 a 7 cámaras y una exigencia de -8 puntos de calidad) con 5⭐ | $25.000, +5 fama, trofeo "Copa del continente", decoración "bufandas" | una oferta cada 14 días, con 70 de fama |
Ritmo con el bot (100 partidas, 95 llegan al final de la historia): 84% termina la Temporada 2, mediana 146 días más (cap. 7: 54 · 8: 44 · 9: 18 · 10: 15). Las quiebras no suben por la temporada (4 de 95 sin ella, 3 con ella, en los mismos 146 días). Los números están en `AJ` de `js/saga2.js`.
- Mensajes cortos de los personajes en el registro (Lucía Mena, Germán Vélez, Don Aurelio, Don Ramiro).

### Dificultad (23 oct 2026) · el juego gratis tiene que exigir, pero se puede terminar sin pagar
Todos los números están juntos en `BALANCE`, al inicio de `js/logic.js`, para ajustarlos fácil (y más adelante sumar equipos mejores).

Qué cambió:
- **Los 3 primeros eventos siguen suaves:** 1 solo imprevisto, sin "suerte del día", sin imprevistos que cuestan plata, sin pagos atrasados ni pérdida de fama.
- **MegaVisión es una rival de verdad:** su calidad aparece en el contrato disputado y hay que superarla (ver arriba).
- **Más imprevistos en eventos grandes:** dificultad 1-2: 1; dificultad 3: 2; dificultad 4-5: 3 (más 1 si llevas equipo gastado y 35% de chance de 1 extra; máximo 5). Los errores pesan más en eventos grandes (+15% por punto de dificultad).
- **Imprevistos nuevos:** permiso del local y flete urgente (cuestan entre 8% y 10% del pago del evento), robo de un equipo, señal que se traba, cambio de guion y gente tapando la cámara. Los tres últimos dependen del nivel de tu técnico, director o camarógrafo.
- **Gastos diarios que crecen con la empresa** (`dailyCost`): local según el tamaño (personas + equipos): garaje $20, oficina $60 (13+), estudio $160 (16+), centro de producción $310 (19+). Más $2 por persona, 3% de los sueldos y 0,3% del valor de los equipos cada día. Crecer muy rápido puede quebrarte.
- **Sueldos:** cada nivel que sube una persona le sube $15 el sueldo; en eventos grandes cobran más (+15% por punto de dificultad sobre 1); a veces piden aumento y, si el equipo está desmotivado, hay reclamo y baja la moral de todos.
- **Ánimo del equipo:** los eventos grandes cansan; un día sin evento lo recupera. Un equipo cansado resta hasta 5 puntos de calidad.
- **Clientes:** a veces cancelan una oferta (5% al día) o pagan la mitad ahora y la otra mitad a los 3 días (25% de los eventos de dificultad 2+).
- **Fama:** -1 cada 3 días sin trabajar. Los clientes exigen más cuanto más famoso eres (-0,18 puntos por cada punto de fama).
- **Equipos:** se gastan más en eventos grandes y fallan con menos de 40% de estado.
- **Habilidad:** cuesta más subir (4, 7, 11 y 16 eventos para cada nivel).
- **Ofertas de la historia:** vienen con apoyo del personaje (lanzamiento +6, LigaPro +9, final +24 de calidad) para que la historia se pueda terminar.

Resultado con el bot (400 partidas, 400 días, 4 semillas):
| Medida | Antes | Ahora | Meta |
|---|---|---|---|
| Quiebras | 0% | 7% a 10,5% | 6% a 15% |
| Termina la historia | 100% | 75% a 83% | 60% a 85% |
| Día mediano de la final | 103 | 202 a 214 | 150 a 220 |
| Duelos perdidos | 0% | ~61% | 25% o más |
| Estrellas promedio cap. 3 a 6 | ~4,8 | ~3,5 (3,8 / 3,7 / 3,8 / 3,2) | 3,0 a 3,8 |

Nota: el bot es "razonable" pero no muy fino. Un bot que solo acepta duelos con más margen pierde ~36%. Una persona que repara, descansa al equipo y elige bien sus duelos debería ir mejor que el bot.

### Fase 2 — Juego bonito (en curso)
- [x] Íconos propios dibujados (equipos, roles, eventos, menú)
- [x] Retratos de personajes: Don Ramiro, Germán Vélez (MegaVisión), Lucía Mena, Don Aurelio
- [x] Sede que crece: garaje → oficina → estudio → centro de producción (con cámaras y unidad móvil)
- [x] Escena animada del evento en vivo con efectos por imprevisto (lluvia, apagón, chispa, gol, acople...)
- [x] 22 efectos de sonido hechos por código + ambiente de público, con botón para silenciar
- [x] Música de fondo (7 temas, botón propio)
- [x] Más imprevistos y más tipos de evento (16 eventos)
- [ ] Productora rival con historia propia

### Fase 3 — App en Google Play (lista para generar y subir)
- [x] Paso previo: app instalable desde el navegador (ícono, modo sin internet, botón Instalar)
- [x] Empaquetar como app Android (TWA con pagos de Google: `android/`, guía `docs/ANDROID_GOOGLE_PLAY.md`); falta generarla en qfone y subirla
- [x] Ícono, capturas y fichas en 10 idiomas (`assets/promo/`, `docs/play_store/`); falta llenar Play Console

### Fase 4 — Venta con dinero real y servidor (en curso)
Decisiones (23 oct 2026): VPS de OVH, dirección **juego.tukanec.com** (luego un dominio propio), cobro con **Pago Plux**
(portado de TuPass), venta de paquetes de créditos, paquete de inicio, Pase VIP 30 días y equipos exclusivos.
- [x] Contrato juego ↔ servidor: `server/API.md`
- [x] Servidor PHP 8.3 + SQLite: cuentas, sesiones, partida en la nube, monedero de créditos con libro, entregas, VIP con bono diario (`server/`)
- [x] Cobro con Pago Plux: pago normal, OTP, 3DS, webhook opcional; nunca se guarda la tarjeta; idempotente
- [x] Panel de ventas `admin.php` (totales, CSV para facturar, dar créditos a mano) y páginas legales (borrador para abogado)
- [x] Instalador para el VPS (`server/deploy/instalar.sh`) y guía paso a paso `docs/DESPLIEGUE.md`
- [x] En el juego: pestaña Tienda, crear cuenta / entrar, comprar, canjear, bono VIP, elegir partida nube vs celular
- [x] Equipos exclusivos (Dron 4K, grúa, unidad móvil, generador) y equipos solo VIP (guardados si se vence el VIP)
- [x] Pruebas: `bash server/tests/correr.sh` (230 + 32) y `bash tests/tienda_e2e.sh` (compra de punta a punta desde el juego)
- [ ] Publicar en el VPS (lo hace Dimitry con `docs/DESPLIEGUE.md`) y agregar `/var/lib/envivo` y `/etc/envivo` al respaldo restic
- [ ] **Pendiente para salir en vivo:** poner las claves de PRODUCCIÓN de Plux (Paso 4 de `docs/PASOS_DEMO_VPS.md`). El demo arranca SIN Plux (decisión de Dimitry 2026-10-23: que nadie pague por error). Sin claves el servidor rechaza todo pago (`plux_no_disponible`). Para demos: créditos a mano desde el Centro de Control.
- [ ] Completar RUC/correo/dirección en las páginas legales (sin WhatsApp: soporte solo por correo y en el juego) y revisión de abogado (también de los nombres de marcas)

### Fase 5 — Mercado entre jugadores (listo)
Reglas: `server/MERCADO.md`. Comisión 5% (se quema), solo quien compró créditos, máx. 10 publicaciones, vencen a los 7 días,
equipos con número de serie, los créditos nunca se convierten en dinero real.
- [x] En el juego: inventario del servidor sincronizado con la bodega (`js/premium.js`, `tests/test_premium.js`)
- [x] Servidor: inventario, publicar / comprar / retirar, ganancias retenidas 7 días, moderación en el Centro de Control
- [x] Pantalla del mercado en el juego

### Fase 6 — Comunidad y eventos en línea (primera parte lista)
Diseño completo: documento "Eventos en línea entre productoras" (Claude Docs). Contrato técnico: `server/SOCIAL.md`.
- [x] Servidores (reinos), asociaciones, chat de servidor y de asociación con moderación, reportes y bloqueo
- [x] Liga Semanal y Desafío Técnico del Día
- [x] Mega Festival y Duelo de Productoras (el servidor repite cada jugada con `server/validador/`)
- [ ] Productor del Año, Switcher en Vivo (minijuego) y Pase de Temporada
- [ ] Gran Licitación en coalición (tiempo real), Copas internacionales servidor contra servidor, Desafío de Cadenas Internacionales

### Fase 7 — Realismo (listo)
Plan: `docs/REALISMO.md`. Investigación: `docs/EQUIPOS_REALES.md`. Datos y textos: `js/datos.js`. Reglas: `js/logic.js`.
- [x] Catálogo de equipos reales con marcas cambiadas: 90 equipos en 19 categorías (de handycam a cámara de sistema con lente box 122x, PTZ, cámara lenta, drones, grúa, steadicam, switchers hasta la unidad móvil, repeticiones, gráficos, audio, boom y diademas de comentarista, intercom, bonding, video inalámbrico, fibra, energía, lluvia, maletas, vehículos y alquileres por evento). Requisitos reales: lentes, fibra, adaptador y soporte pesado para el lente box, shader, piloto de dron, operadores.
- [x] Personal por evento (mínimo / ideal por rol, 14 roles) con semáforo, ahorro en sueldos y riesgo al ir con menos gente (más imprevistos de ese rol, más graves y menos calidad); con la plantilla completa igual puede salir algo mal
- [x] Niveles de experiencia del personal (Junior, Semi-senior, Senior, Internacional) con ascensos, eventos nacionales e internacionales
- [x] Plan de cámaras por evento (tribuna principal con lente box, cerrada, detrás de cada arco, al hombro, contraplano, súper lenta, dron y arañacam en la final; ring con 4 lados y cenital...) con ajuste de cada cámara a su posición
- [x] Eventos nuevos: boxeo, lucha libre, funeral (sin dron, errores más caros), lanzamiento de autos, IRL con influencers; contratos internacionales (6 tipos, con requisitos, viaje y caída de fama)
- [x] Todos los textos en `js/datos.js` con claves y {parámetros} (listos para los 10 idiomas)
- [x] Pantalla: preparar evento con semáforo por rol y plan de cámaras dibujado, tienda por categorías, contratos internacionales (la lógica ya expone `crewPlan`, `cameraPlan`, `CATEGORIAS`, `shopByCategory`, `requisitosInternacional`, `takeAvisos`, `venue`)
- [x] Gráficos semirrealistas y rápidos; íconos de los 14 puestos y eventos nuevos

## 📝 Bitácora

- 2026-10-22: se crea el proyecto y el plan.
- 2026-10-22: publicada versión jugable en Claude: https://claude.ai/artifact/3Sr6tCaVc7Yg3DyYfpPq47
- 2026-10-22: prototipo completo y probado. Balance medido con bot: gana la historia en ~53 días de juego (mediana), 0 quiebras en 400 partidas.
- 2026-10-23: rediseño del ritmo de la historia. Cada capítulo tiene personaje (retrato en la pantalla), ofertas de la historia espaciadas y la rival MegaVisión con contratos disputados. Bot: capítulos en días 4 / 32 / 45 / 60 / 79 / 103 (mediana), 0% quiebras, 100% termina la historia en 400 días. La prueba ahora falla si el ritmo se rompe.
- 2026-10-23: parte gráfica (íconos, retratos, sede, escena animada), sonidos y app instalable. Todo subido a GitHub.
- 2026-10-23: juego más difícil (para que luego tenga sentido comprar mejor equipo). MegaVisión con calidad propia en los duelos, más imprevistos y algunos que cuestan plata, gastos que crecen con la empresa, sueldos más altos, pagos atrasados, cancelaciones y pérdida de fama sin trabajar. Los 3 primeros eventos siguen suaves. Bot: capítulos en días 4 / 50 / 70 / 126 / 160 / 212, 8% quiebras, 79,5% termina la historia, pierde el 61% de los duelos, 3,5⭐ promedio en los capítulos 3 a 6. Números en `BALANCE` (js/logic.js). Guardado v2 (las partidas v1 cargan bien).
- 2026-10-23: servidor de venta terminado (cuentas, nube, créditos, VIP, Plux en sandbox, panel, instalador) y probado de punta a punta desde el juego. Diseño de eventos en línea, chat, copas entre servidores y cadenas internacionales. Plan de realismo (personal por evento, equipos reales). Demo previsto para las ~09:00.
- 2026-10-23 (madrugada): mercado y chat (pantallas), soporte solo por correo y dentro del juego, música (7 temas), validador anti-trampas en el servidor (repite cada evento con la misma lógica; 3660 comprobaciones, 100% de resultados falsos detectados) y módulo visual del plan de personal y cámaras por recinto (17 tipos de lugar). Falta conectarlos a la pantalla principal cuando termine la traducción a 10 idiomas.
- 2026-10-23: realismo en la lógica: catálogo de 90 equipos con marcas parodia (vMax, Blackmagia ATOM, LigaPrima...), 14 roles con plantilla mínima e ideal por evento, niveles Junior a Internacional, plan de cámaras, 5 eventos nuevos y contratos internacionales. Capítulo 4 ahora pide ganar $6.000 en el capítulo (antes juntar $12.000); locales más suaves ($20 / $60 / $120 / $200); un evento grande con 1-2⭐ casi no se cobra; las opciones seguras de los imprevistos cuestan algo. Bot con personal y equipos realistas (400 partidas, 3 semillas): capítulos en días 4 / 21 / 53 / 77 / 108 / 165-176, 6,8% a 8,3% quiebras, 65% a 67,5% termina la historia, pierde el 29,5% a 31% de los duelos, 3,5⭐ promedio en los capítulos 3 a 6. Guardado v3 (las v1 y v2 cargan bien).
- 2026-10-23 (04:00): todo conectado en la pantalla v6: tienda por categorías, plan de cuadrilla y cámaras, resumen del día, pestaña En línea (Liga, Festival, Duelos, Desafío, vincular Discord), juego completo en 10 idiomas con carga solo del idioma en uso, arreglos de rendimiento y de QA. Servidor v2 con Centro de Control (`/control/`), Discord, Google Play, borrar cuenta, arreglos de la auditoría de seguridad, límites de nginx, respaldos y alertas por Telegram. Pruebas del servidor: más de 1.300 en verde.
- 2026-10-26: **varios eventos por día** (decisión de Dimitry: "todavía incomoda eso"; antes 1 evento = 1 día y cada evento cargaba todos los gastos fijos, casi todos se veían en pérdida).
  - Hasta 3 eventos por día (mañana, tarde y noche) con el mismo personal y equipos. Los eventos grandes (dificultad 4 o más: lanzamiento de autos, concierto, LigaPrima, final) y los internacionales cierran el día al terminar (los internacionales además pasan sus días de viaje). Se avisa en Clientes ("Todo el día") y en la preparación.
  - "Cerrar el día" (antes "Descansar") funciona siempre; los gastos fijos se cobran una sola vez al cerrarlo (también sin eventos). El 3er evento cierra el día solo.
  - Resultado: la cifra grande es lo que dejó el evento (pago − sueldos − movilización − viaje). Aparte: "Gastos fijos del día $X: se cobran al cerrar el día. Repartidos entre los N eventos de hoy, a este le tocan $Y", cuánto bajaría con un evento más y la ganancia con su parte. La fama ("+N → ahora X") sigue igual; el olvido de fama solo corre al cerrar el día.
  - Al cerrar el día sale UNA ventana "Resumen del día": eventos, lo que dejaron, gastos fijos, resultado del día y los avisos (temporadas, pagos, renuncias...). Día sin eventos y sin avisos: solo un aviso corto.
  - Lo diario sigue una vez por día (olvido de fama, ofertas que vencen, cobros pendientes, ánimo, aumentos, quiebra, `alNuevoDia` de sede, decoración, movilización, logros, misiones, temporadas); lo de cada evento sigue por evento. Los intentos en línea (liga, festival, duelos) y el validador del servidor no cambian (el evento ocupa el día y usan la exigencia de antes).
  - Guardado v4 (`s.hoy`, `s.resumenDia`); las partidas v1-v3 cargan y empiezan el día con 0 eventos.
  - Balance (bot de `tests/test_logic.js`, 400 partidas; main = antes, semillas 1000 / 5000 / 9000):
    - Quiebras en la historia: antes 4,5 / 5,3 / 4,5 % → ahora 3,0 / 3,3 / 2,8 %. Modo libre: antes 27,8 / 32,0 / 23,5 % → ahora 8,3 / 10,3 / 10,3 %. Historia completada 97 % (antes 95,5 %).
    - Solo partir los gastos no alcanzaba: la fama sube más rápido (1,7 eventos por día) y, con la exigencia de la fama, una productora famosa sacaba 1-2⭐ en los eventos chicos y se quedaba sin trabajo (historia 5,5-6,8 %). Cambios: 1 oferta nueva segura cada día (`dia.ofertas` 0-1 → 1), exigencia en eventos chicos `expectSmall` 0,05 → 0,035 y tope `expectMaxRep` 85. Los intentos en línea usan los números de antes (`expectIntento`).
    - Eventos que se ven en pérdida (ganancia del evento − su parte de los gastos): inicio 4,8 % (antes 5,6 %), historia 8,9 % (antes 10,7 %), libre 17,0 % (antes 27,8 %). Con todo el gasto del día en el evento (como se veía antes) serían 6,0 / 17,7 / 25,4 %.
    - Días: la historia dura ~79 días (antes ~105; los eventos son los mismos). Estrellas: capítulos 5 y 6 ~4,0⭐ (antes 3,8 / 3,7), capítulos 3-6 3,84⭐; la rival gana el 26,7 % de los duelos.
    - Jugador "humano" simple (contrata 6 personas, lleva todo lo sugerido, toma lo que sale con 2⭐ o más; 1000 partidas de 60 días): quiebras 21,6 % → 13,6 %.
    - Topes de la prueba cambiados a propósito: quiebras historia 1-7 % (antes 1-11 %), modo libre máx. 15 % (antes 30 %), estrellas por capítulo hasta 4,1 (antes 3,9) y capítulos 3-6 hasta 3,95 (antes 3,8), historia 70-130 días (antes 90-150), mínimos entre capítulos [0, 6, 10, 10, 15, 15]; nuevo: eventos en pérdida con su parte máx. 8 % al inicio y 15 % en la historia. Sin cambios en las ventajas pagadas.
  - Textos nuevos solo en español (los otros idiomas los muestran en español hasta la traducción final). Cambiaron de sentido en español y hay que retraducir: ayuda `dia`, `gastos` y `ganancia` (js/ayuda.js). Prueba nueva `tests/test_varios_eventos.js` (capturas `varios_resultado.png` y `varios_resumen.png`).
- 2026-10-26: **lo comprado con diamantes funciona siempre + nuevas ventajas del Pase VIP + combo completo con diamantes** (rama `vip-siempre`). Decisión de Dimitry: "Que funcione siempre: lo comprado con diamantes se debe quedar. Busca otros incentivos para el VIP" y "si permites comprar cosas con diamantes, deberías poder comprar todo el combo que se necesita".
  - Equipos VIP (`vip_cam8k`, `vip_switcher`, `vip_satelital`): se **canjean** con el Pase VIP activo, pero después son tuyos y **funcionan siempre** (historia, preparación, "Elegir lo mejor", al aire y en línea: Festival, Copa, Duelos, Liga, validador). Se quitó todo el bloqueo (`Premium.bloqueado` siempre false, sin "Necesita el Pase VIP", sin `equipo_vip_sin_vip` en el validador, sin `vip_requerido` en `Festival::revisarEquipo`, Duelos los lleva siempre).
  - Techo de ventaja pagada (MONETIZACION.md §1) intacto: los equipos VIP que lleva un equipo se cobran del bono de ventajas en Copa y Duelos (`Ventajas::recorteVip`, 2 puntos por cámara/switcher VIP, 1 el satélite; 4 cámaras + switcher + satélite = 11 de 12). Simulación con `batalla.js`: todo VIP solo +19,5 %; todo VIP + bono máximo recortado +21,5 % (≤ 25 %). Ojo: una estrella DENTRO del equipo además de todo lo VIP puede pasar el techo (ya pasaba antes con el Pase activo).
  - **Ventajas del Pase VIP según el nivel VIP** (solo mientras el Pase está activo; con nivel 0 cuenta como VIP 1; tabla en `js/premium.js PASE_VIP` = `server/src/Vip.php Vip::PASE`, la prueba revisa que sean iguales):
    - VIP 1–2: 4 eventos por día · reparaciones −30 % · obras de la Sede oficial −10 % de tiempo · bono diario $150 + 10 créditos + 1 cable
    - VIP 3–4: 4 eventos · −35 % · obras −15 % · $250 + 10 créditos + 2 cables + 1 batería
    - VIP 5–6: 5 eventos · −40 % · obras −20 % · $400 + 15 créditos + 2 cables + 2 baterías
    - VIP 7–8: 5 eventos · −45 % · obras −25 % · $600 + 15 créditos + 3 cables + 3 baterías
    - VIP 9–10: 5 eventos · −50 % · obras −30 % · $800 + 20 créditos + 4 cables + 4 baterías + todo el equipo al 100 %
    - Siguen: 1 oferta extra al día, +1 intento en Desafío y Duelos, +1 pase de Festival, asociación gratis, distintivo. Las reparaciones son instantáneas, así que "más rápido" se aplicó a las obras de la Sede oficial (servidor, al empezar la obra). Más eventos por día es solo modo historia (los intentos en línea no usan extensiones). Bono y obras: en el servidor.
    - La Tienda muestra la tabla "Con el Pase VIP (según tu nivel VIP)" en la tarjeta del Pase con tu fila marcada.
  - **Combo completo con diamantes**: a un equipo canjeado con créditos (ej. Vizart Motor 3D AR Oro con fama 33) le falta algo que con dinero pide más fama (Zony HDK-3200, 45): cada pieza tiene precio en 💎 (su Edición Exclusiva si existe; si no, la pieza normal a 4 × raíz del precio, ej. HDK-3200 = 460 💎) y un botón "Canjear todo el combo (N 💎)" en el aviso de canje, en "Ya es tuyo" y en la preparación ("Les falta algo para funcionar"). Personal que con tu fama aún no aparece (ej. piloto de dron con fama < 10): contratar uno ya por 150 💎 (habilidad 2, junior); si ya aparece, "Contratar …" abre Personal con el rol elegido. Servidor: `POST /api/gastar` con `juego:<clave>` / `personal:<rol>` (`Monedero::gastarCombo`): solo piezas del combo (`CatalogoJuego::COMBOS`, generado de `Game.comboDe`) de un equipo de crédito que está en tu bodega, tope 4 por pieza / 2 por rol. Llega como entrega `equipo` (vuelve en partida nueva). En línea sigue la regla de fama de siempre (Festival y Copa revisan la fama pública).
  - Textos nuevos solo en español.
- 2026-10-28: **historial de la partida en la nube** (rama `partidas-historial`). Por qué: la partida de Dimitry (fama 100) quedó pisada por el guardado de otro aparato (fama 9) y solo había los respaldos de cada noche.
  - Antes de cada guardado, en la misma transacción, la versión anterior se copia a `partidas_historial` (`src/migraciones/partidas_historial.sql`, se aplica sola). Motivo `tomar` si la pisó un guardado con "tomar" y `retroceso` si la nueva tiene menos fama o menos días.
  - Se conservan por jugador: las últimas 30, la más nueva de cada día de los últimos 60 días y las de `tomar` / `retroceso` / `antes_de_restaurar` por 90 días (máx. 100). Lo demás se borra en el mismo guardado. Borrar la cuenta borra el historial.
  - Centro de Control → ficha del jugador → "Partidas guardadas (historial)": fecha, rev, dispositivo, fama, día, dinero y motivo de cada versión, con "Restaurar esta" (pide confirmación): la vuelve la partida actual con rev + 1 (la actual pasa antes al historial), borra el dispositivo activo para que todos los aparatos carguen la de la nube y queda en la auditoría.
  - Pruebas: `pruebas_partida.php` (copia, tomar/retroceso, poda, restaurar y que el juego la vea como "más nueva") y `pruebas_control.php` (bloque, CSRF, restaurar).
  - Causa del problema: un juego viejo (v45) en la caché de un celular, con una partida del día 28, reemplazó la del día 72. Decisión de Dimitry: **nunca se puede reemplazar la partida con una de menos avance**. El servidor compara eventos, luego día, luego capítulo: con menos avance → 409 `partida_retroceso` siempre (ni con "tomar"); con más avance se guarda aunque la versión de la nube haya cambiado (se jugó sin internet) y la pisada queda en el historial (`otro_avance`). Volver atrás: solo "Restaurar esta" en el panel. Única excepción del juego: después de la quiebra la partida nueva (día 1) sube con `nueva: true` y se acepta solo si la de la nube terminó (`gameOver: true`); la terminada queda en el historial (`nueva`).
  - Versión mínima del juego: `js/api.js` manda `X-EnVivo-Version` (= `VERSION` de `sw.js`, ahora `envivo-v47`); guardar o tomar la partida con un juego más viejo o sin la cabecera → 426 `cliente_viejo` ("Hay una versión nueva del juego. Se va a actualizar."). Se cambia con `ENVIVO_MIN_CLIENTE` en config.env.
- 2026-11-10: **Cerrar sesión y Cambiar contraseña a la vista** (rama `cuenta-sesion-clave`). Dimitry no encontraba cómo cerrar sesión (solo estaba en Tienda → Tu cuenta) y no había cómo cambiar la contraseña con la sesión abierta.
  - Tarjeta "Tu cuenta" (nombre, correo, **Cambiar contraseña**, **Cerrar sesión**, "Más opciones de la cuenta") en Inicio → **⋯ Más** (primera opción) y en Inicio → **Tu sede**; la Tienda → Tu cuenta conserva "Cerrar sesión" (el botón "Más opciones de la cuenta" lleva ahí: borrar cuenta, Discord, etc.). Sin sesión, ⋯ Más muestra "Entrar a tu cuenta".
  - Cerrar sesión respeta la nube: la partida queda en el aparato y desde que se toca no se sube nada (se cancela el guardado pendiente); al volver a entrar se revisa la nube desde cero.
  - Servidor: `POST /api/cuenta/clave {actual, nueva}` (`Cuentas::cambiarClave`): mismas reglas y bcrypt que el registro, pide la actual, cierra las **otras** sesiones (esta sigue), anula enlaces de recuperación, auditoría `clave_cambiada` / `clave_cambio_fallido`, correo "tu contraseña cambió", límite 10 por cuenta y 30 por conexión cada 10 min. Códigos nuevos `clave_actual_falta` y `clave_igual` (en español en todos los idiomas hasta la traducción final).
  - Pruebas: `server/tests/pruebas_cuenta_clave.php` (en `correr.sh`) y `tests/test_cuenta_clave.js`. Versión del juego `envivo-v48` (MIN_CLIENTE sigue en v47).
- 2026-11-13: **Arreglos de la auditoría del cliente** (rama `arreglos-cliente`, versión `envivo-v51`). Regla del dueño: fácil y nunca frustrante.
  - CRÍTICO: si la partida guardada no se puede abrir, ya no se empieza una nueva encima. Se copia tal cual a `envivo_tycoon_save_roto` (3 últimas, va en el diagnóstico de soporte) y sale "No pudimos abrir tu partida": Reintentar / Recuperar desde la nube (si hubo cuenta) / Empezar partida nueva; no se guarda nada hasta elegir. `deserialize` migra paso por paso (un campo raro ya no tira la partida).
  - Fama: protección de principiante (en los primeros 10 eventos la fama no baja, ni por olvido; aviso en Clientes y en el resultado), 1★ resta poco (`starsRep[1]` −5 → −1,5: −1 en un evento chico), piso de fama 5 (estrellas y olvido no bajan de la fama de inicio; duelos e internacionales sí). Meta del capítulo 2 sin cambios (15).
  - Ofertas: estrellas esperadas en cada tarjeta, "Recomendado" (mismo cálculo que el bot: `G.estimarOferta` / `G.ofertaRecomendada`), y las que no puedes armar (faltan cámaras, switcher, transmisión o personal) marcadas con "Te falta: …" y al final.
  - Medido (60 partidas, fama tras 20 eventos, mediana): jugador descuidado (primera oferta, nunca repara) 0 → 5; cuidadoso (compra lo que falta, contrata los roles) 15 → 19, fama 15 en ~17 eventos (~día 7). Bot de test_logic: capítulo 2 día 9 (igual), historia completada 98%.
  - Reparar: "Reparar todo" repara lo que alcanza (lo más gastado primero, "Reparar 2 de 5 ($X)"); al cerrar el resultado, si algo de lo que llevaste quedó bajo el 25%, aviso con un botón; la Bodega abre en "Mis equipos" si hay equipos en riesgo.
  - Servidor: gzip para JS, CSS, JSON, manifiesto y SVG en `nginx-sitio.sh`; `actualizar.sh` (paso 6) vuelve a escribir el sitio de nginx solo si la plantilla cambió, con `nginx -t` y vuelta atrás si falla (ya no hace falta `instalar.sh` para esto).
  - Service worker: precarga solo español (+ el idioma elegido, que la página anota en la caché `envivo-idioma`); los otros idiomas se guardan al elegirlos. Actualización en segundo plano con `cache: 'no-cache'`; aviso "Hay una versión nueva — Actualizar".
  - Varios: el VIP guarda por `save()`; aviso único si no se puede guardar + `navigator.storage.persist()`; la nube ilegible ya no se trata como vacía (no se sube la de aquí encima); "?" y casillas con zona de toque ≥ 44 px; el resultado muestra UNA ganancia (detalle plegado); en la tienda lo de solo VIP va después para quien no es VIP; "Cerrar el día" chico y con confirmación el día 1 sin eventos; el buzón no revisa con la app en segundo plano. Pruebas `test_nube_proteger`, `test_pase` y `test_plan_evento` con esperas de verdad (no fallan con carga). Prueba nueva `tests/test_arreglos_cliente.js`.
  - ✅ Traducciones hechas el mismo día (ver la entrada "Traducción completa a los 9 idiomas").

- 2026-11-13: **Arreglos del servidor por la auditoría** (rama `arreglos-servidor`; hallazgos C1, A1, A2, A3, M1, M5 y L1).
  - **C1 respaldo nocturno**: `actualizar.sh` e `instalar.sh` ahora corren `deploy/ops/instalar_ops.sh` si falta algo (scripts de respaldo y salud, cron de root, logrotate) o si cambió un script en el repo; no duplica nada y hace un respaldo enseguida. Al final imprimen un **AVISO GRANDE** si el respaldo no está instalado o el último falló / es de hace más de 26 h (`comun.sh`: `asegurar_ops`, `aviso_respaldo`).
  - **A2 cron de www-data**: el bloque de tareas salió de `instalar.sh` a `comun.sh` (`cron_juego` / `instalar_cron_juego`) y lo llaman los dos scripts: reemplaza solo las líneas del juego (las que llaman a `server/bin/`), deja las demás, y si ya estaba igual no lo toca. Así el VPS recibe `google_anulados` (reembolsos de Google), facturación, push y analítica aunque se instaló antes.
  - **A1 compras de PRUEBA de Google** (licencias de prueba, `purchaseType 0`): se aprueban ya con `pagado_por = "Google Play (PRUEBA, sin cobro)"`, así `Facturacion::alAprobar` NO crea factura del SRI y `PanelVentas` las anota con `prueba=1`. Nueva herramienta `php server/bin/google_pruebas.php` (solo lista) con las facturas o envíos al Panel que ya se hicieron por compras de prueba antes del arreglo: **Dimitry debe correrla en el VPS** y revisar con el contador las autorizadas (no se anula nada solo).
  - **M5**: una compra de Google ya cobrada se entrega aunque la tienda esté en mantenimiento o la cuenta suspendida/baneada (antes se rechazaba y Google la reembolsaba a los 3 días); queda el aviso `google_entregada_con_tienda_cerrada` en el Centro de Control.
  - **L1**: un producto de una sola vez que ya tenía (p. ej. el paquete de inicio por la web y otra vez en la app) ya no se confirma a Google → Google devuelve el dinero solo; el jugador ve «Ya tienes … Google Play te devolverá el dinero automáticamente» (409 `google_ya_comprado`) y queda el aviso `google_una_vez_duplicado`.
  - **A3 (parte)**: la app ya revisaba las compras sin confirmar al abrir; ahora también al volver a la app desde segundo plano (como mucho cada 10 s). Prueba `tests/test_play_restaurar.js`. Versión del juego `envivo-v50`.
  - Pruebas: `server/tests/pruebas_deploy.sh` (nuevo, en `correr.sh`), casos nuevos en `pruebas_soporte_google.php` y `pruebas_tienda_cuenta.php`.

- 2026-11-13: **Traducción completa a los 9 idiomas** (en, pt-BR, fr, de, it, ru, tr, id, zh-CN): 975 claves por idioma (287 de Interfaz + 688 del Juego), los códigos de error del servidor (rama `trad-errores` + `tools/fusionar_errores.py`) y los 37 textos nuevos de v51. `node tools/pendientes_traduccion.js --resumen` → "Nada pendiente". Unido en `main` junto con `arreglos-cliente` (v51). Falta solo: Dimitry corre `actualizar.sh` en el VPS.
- 2026-11-13: **Eventos de todo el servidor + calendario de adviento + eventos de fútbol 2027** (ideas 1 y 11 de las propuestas), rama `eventos-servidor`. Calendario anual en hora de Ecuador (Navidad, Gran Final Nacional, Fin de Año y Pase del Niño, Carnaval, San Valentín, Semana Santa, Día de la Madre, Semana de Finales, Copa Global Femenina solo 2027, Halloween, Final Continental de Clubes; Viernes Negro solo en el calendario, sin duplicar Black Friday). Cada evento: tienda de temporada con fichas que se ganan jugando (5 al día, 2-3 por evento hasta 12/día, 3 por partida en línea validada hasta 5/día; nada pagado ni al azar) con decoración de sede exclusiva, objetivo común por servidor con premio para todos (mitad y meta), oferta especial con productos que ya existen y tabla especial del evento. Adviento 1–25 dic (un regalo fijo por día; se recupera solo el de ayer). Temporadas nuevas dentro de la partida con clientes inventados e imprevistos propios (VAR que se cae, aguacero, bengalas, pantalla gigante, mariachi) y 12 decoraciones nuevas en la sede. Centro de Control → **Eventos**: encender/apagar, cambiar fechas y meta (sirve para probar adelantando la fecha), avance por servidor, vista previa. Textos de Play Console → Contenido promocional hasta dic 2027 (es/en) en `docs/play_store/contenido_promocional.md`. Ver `server/INTEGRAR_EVENTOS_SERVIDOR.md`. Pruebas: `pruebas_eventos_servidor.php` y `tests/test_eventos_servidor.js`. Falta: traducir `evs.*` y textos nuevos de `js/datos.js`; crear las tarjetas en Play Console con sus imágenes.

- 2026-11-13 (10:30): Dimitry pidió **hacer todas las ideas de la guía menos la 2** (precios por país). En marcha, una rama por grupo:
  `eventos-servidor` (ideas 1 + 11: calendario de eventos del servidor, adviento, fútbol 2027 con nombres inventados, textos de Contenido promocional),
  `regreso-avisos` (3 + 7: avisos por etapa, correo a los 7 días, "¡Volviste!"), `ruta-novato` (4: primeros 7 días + oferta de novato),
  `invitar-creadores` (5 + 8: premios por invitar + Productores Aliados), `pase-mejoras` (6), `clip-vertical` (9: video para compartir),
  `gran-produccion` (10: evento semanal de asociación). Después: unir, traducir los textos nuevos a 9 idiomas, crear en Play Console los productos nuevos y un solo `actualizar.sh`.

- 2026-11-13 (tarde): **v52 lista** — unidas en `main` las 7 ramas de las ideas 1 y 3-11 (`clip-vertical`, `eventos-servidor`, `invitar-creadores`, `regreso-avisos`, `ruta-novato`, `pase-mejoras`, `gran-produccion`) y traducidos sus textos a los 9 idiomas (`trad2-*`, incluidos errores, push, correo de regreso y avisos del chat de Gran Producción). Pruebas: servidor 131 grupos, Fallas 0; navegador 74/74. **Creados y activos en Play Console**: `oferta_novato` $0,99, `pase_semanal` $1,49, `regreso_s` $0,99, `regreso_m` $4,99, `regreso_l` $9,99 (opción `comprar`, compatible con versiones anteriores).
  - Rama `trad3-buzon`: los mensajes automáticos del buzón (invitaciones, Productores Aliados, Black Friday, ruta de novato, Gran Producción, texto del código sin mensaje) y los avisos del sistema en el chat (Copa, cofres de regalo, fusiones y traslados, festival, liga, duelos, desafío, asociación, sanciones) salen en el idioma del jugador. Plantillas en `server/src/TextosSistema.php` (10 idiomas, mismos marcadores); columna nueva `buzon.textos_json` (migración en buzon.sql) y `chat_mensajes.textos_json`; el español sigue en las columnas de siempre. Difusiones y códigos escritos a mano en el Centro de Control quedan tal cual. Prueba nueva `pruebas_buzon_idiomas.php`.
  - Falta (Dimitry): correr `actualizar.sh` en el VPS; crear en Play Console → Contenido promocional la tarjeta "Viernes Negro" antes del 20-nov (textos en `docs/play_store/contenido_promocional.md`); crear los primeros Productores Aliados en Centro de Control; opcional `SOPORTE_CORREO` en /etc/envivo/config.env para recibir postulaciones por correo.
  - Pendiente técnico menor: mensajes del buzón (premios de Gran Producción, invitaciones, novato) y avisos de chat de Copas/Regalos siguen solo en español.
- 2026-11-13 (rama `clip-vertical`): **Jugada del día en video vertical** (idea 9). Nuevo `js/clip_video.js` (`window.ClipVideo`): tras un evento de 5⭐ o un imprevisto salvado (calidad −2 o mejor, con ≥3⭐) el resultado ofrece «Compartir video». Arma en un canvas 1080x1920 (720x1280 y 24 fps si el aparato tiene ≤3 GB o ≤4 núcleos) un clip de 10 s: la escena de `js/escena.js` como imagen con paneo y cortes CAM 1/CAM 2, el efecto del imprevisto (lluvia, apagón «SIN SEÑAL», señal con ruido, golazo con destello, público que salta), «¡Salvado!», productora, evento, estrellas, calidad y el enlace con `?ref=` de `Compartir.enlace()`. Graba con MediaRecorder (mp4 si se puede, si no webm) en segundo plano: pastilla arriba con avance y «Cancelar», se puede seguir jugando. Listo → «Compartir video» (Web Share con archivo) o «Descargar video»; sin MediaRecorder/captureStream o si falla → la imagen PNG de siempre (`Compartir.clic('img-res')`). Textos en `es.js` (bloque `// clip_video`, claves `clip.*`, falta traducir). Ganchos: 1 línea en `ui.js` (resultado), `index.html`, `sw.js`. Prueba `tests/test_clip_video.js` (Blob mp4 1080x1920 de 10,0 s, Web Share, cancelar, modo lento, descarga, respaldo sin MediaRecorder). Falta: traducir `clip.*`; probarlo en un celular Android real dentro de la TWA (compartir a estados).

- 2026-11-13 (rama `ruta-novato`): **"Tus primeros 7 días"** (idea 4 de las propuestas). Hoja aparte solo para partidas y cuentas
  nuevas: 7 días con 5 o 6 tareas cada uno, un día nuevo por día real (los anteriores se completan después), premio fijo por día
  y **premio grande visible desde el primer minuto**: un camarógrafo internacional de habilidad 4 (+ $5.000 y 50 créditos con cuenta).
  Las tareas en línea (cuenta, asociación, evento en línea, Duelo) traen su alternativa sin red. **Oferta de novato** `oferta_novato`
  $0,99 solo las primeras 72 h (no sale en la tienda general). Acceso en Inicio debajo de la productora (gancho `acceso(ctx)` y hoja
  propia `hub: <id>` en `js/hub.js`), nunca durante la guía del primer evento; solo mira las misiones, no las cambia.
  Servidor: `RutaNovato.php` + `RutaNovatoApi.php` (`/api/novato*`), valida días por su reloj, una vez por cuenta y el premio grande
  solo con los 7 días reclamados en el servidor (entrega `personal_intl`). Analítica `novato_dia` (inicio/completo/reclamado/final) y
  tabla en Centro de Control → Analítica. Pruebas: `server/tests/pruebas_novato.php`, `tests/test_novato.js`.
  **Falta:** crear `oferta_novato` ($0,99) en Play Console; traducir las claves `nov.*` en la pasada final.
- 2026-11-13: **Gran Producción de Asociación** (idea 10, rama `gran-produccion`; detalle en `server/INTEGRAR_GRAN_PRODUCCION.md`). Evento de equipo semanal: por defecto viernes 18:00 (Ecuador), 48 h; cada asociación cubre un mega evento inventado que rota (concierto de 3 noches en el Estadio del Sol, Gran Final del Torneo Nacional Relámpago, festival en la playa, gala, maratón, feria). Cada miembro aporta sin gastar nada de su partida: **personal** y **equipos** con un turno al empezar y otro cada 4 h (se acumulan, un toque manda todos; máx. 8 + 8) y **transmisiones** automáticas con los eventos que juega en su partida (las cuenta el servidor con `stats.events` de la partida en la nube; máx. 12). Meta fija al empezar según los miembros activos (4/4/6 por activo): una asociación chica llega igual que una grande. Validado en el servidor: turnos por tiempo, tope por productora, una sola asociación por producción, 24 h en la asociación. Niveles con premios fijos y visibles antes (Participación 1 %, Bronce 30 %, Plata 60 %, Oro 100 %, Leyenda 150 %) al buzón de todos los que aportaron + créditos extra para los puestos 1-3 de la tabla del servidor. Pantalla propia (progreso con niveles, 3 frentes, mi aporte, aportes por miembro, tabla, premios, reloj), franja en Inicio y en la pestaña Asociación del chat, avisos en el chat de la asociación y push de inicio y "faltan 2 h" (categoría Liga, con los límites de siempre; el de 2 h solo a quien aún tiene aportes). Centro de Control → pestaña **Gran Producción**: en curso con su tabla por servidor, pausar/reanudar (el final se corre), cancelar (sin premios), horario y mega evento de la próxima, premios e historial. Pruebas: `pruebas_gran_produccion.php` (109) y `tests/test_gran_produccion.js` (28). Falta: traducir los textos `gp.*`/`error.gp_*` y los push (solo español), subir `VERSION` al unir, opcional poner `server/bin/gran_produccion.php` en el cron cada 5 min (sin eso abre/cierra al pasar cualquier jugador, el panel o el envío de push).

- 2026-12-05: **Navidad 2026: línea gráfica navideña + eventos nuevos** (rama `navidad-2026`, versión `envivo-v57`).
  - **Tema navideño automático** del 1 de diciembre al 6 de enero (fecha del celular; `?tema=navidad` / `?tema=normal` y `?fecha=` para demos). `js/tema.js` pone `<html data-tema="navidad">`; todo el CSS está bajo `html[data-tema="navidad"]` al final del `<style>` de `index.html`, así en enero vuelve solo a la línea normal sin actualizar nada.
  - Qué cambia: colores (noche azul-verde, rojo, verde pino y dorado), gorro de Papá Noel en el punto EN VIVO, luces de colores bajo la barra de arriba, nieve suave en toda la pantalla (solo CSS; se apaga con "reducir movimiento"), bordes de bastón de caramelo en las ventanas, 🎁 en Tienda, saludo "¡Felices fiestas!" en la primera ventana y en Inicio (en Inicio se cierra con ✕ y no vuelve hasta la próxima temporada).
  - **Sede navideña** en Inicio (`js/hub.js`, `navHub`) y en `Art.hq` (`js/art.js`, `navidadSede`): nieve en techos y calle, copos cayendo, luces que parpadean en el techo y el letrero, corona, arbolito decorado y gorro en la antena. Los nombres de los cuartos y los avisos no se tapan.
  - **Interruptor** para el jugador: Inicio → ⋯ Más → "Decoración navideña: Automática / Apagada" (`localStorage envivo_tema`). Solo sale en temporada.
  - **Eventos nuevos** (`js/temporadas.js`): Navidad → Concierto navideño, Novena navideña (fácil, para novatos), Misa de Gallo, Desfile navideño. Fin de año → Transmisión de Año Nuevo (cuenta regresiva) y Gala de Fin de Año. **Temporada nueva Día de Reyes** (2 al 6 de enero) con la Cabalgata de Reyes, trofeo y adorno de pesebre. 5 imprevistos nuevos: coro con micrófonos que se interfieren, Papá Noel que llega tarde, apagón por las luces (pide generador o UPS), humo de los fuegos que ciega al dron y red celular saturada a medianoche (pide mochila de bonding). Navidad y Fin de año suben a 10 ofertas por temporada.
  - Traducido a los 10 idiomas (45 textos nuevos). Pruebas nuevas: `tests/test_tema_navidad.js`, `tests/test_sede_navidad.js`, `tests/test_hub_navidad.js`; `tests/test_temporadas.js` ampliada.
  - El servidor no cambió (los eventos del servidor y el adviento de Navidad siguen igual).
- 2026-12-19: **Mejoras 2027, parte 1** (versión `envivo-v58`; plan completo en `docs/MEJORAS_2027.md`, con datos reales del servidor).
  - Arreglo: la investigación de asociación **"Taller compartido"** no tenía efecto; ahora `js/premium.js` (`costoReparar`) multiplica por `AyudaAsoc.multReparar()` antes del descuento VIP. Prueba en `tests/test_premium.js`.
  - Temporada nueva **Verano y pretemporada** (7–31 ene): presentación del club, festival en la playa y amistoso de pretemporada; imprevisto `tmp_calor`; premio con sombrilla en la sede.
  - **Tema de San Valentín** (7–14 feb) en `js/tema.js` + CSS `html[data-tema="sanvalentin"]`; saludo y botón con sus textos (`tema.sv_*`).
  - Pruebas que fallaban según la fecha: `tests/test_eventos_servidor.js` (en diciembre el adviento va primero en la franja) y `server/tests/pruebas_estrellas.php` (el contrato de la estrella vencía con la hora real).

## ⏭️ Pendiente (después del demo)
- [ ] Dimitry: subir al VPS (`docs/DESPLIEGUE.md`), instalar respaldos y alertas (`docs/OPERACION.md`), proteger `/control/` con 2FA y lista de IPs
- [ ] Dimitry: crear el correo de soporte y completar RUC/correo/dirección en las páginas legales; revisión de abogado (también nombres parodia)
- [ ] Dimitry: certificación de Plux para el dominio; Discord (`docs/DISCORD.md` y `docs/DISCORD_BOT.md`); Google Play (`docs/ANDROID_GOOGLE_PLAY.md`)
- [ ] Unificar el trato en francés y ruso (menús con "vous/вы", historia con "tu/ты")
- [ ] Copas internacionales servidor contra servidor, Gran Licitación en coalición, cadenas internacionales, Pase de Temporada
- [ ] Borrar la rama de respaldo `wip-dificultad` en GitHub (todo ya está en main; desde aquí no se pudo borrar)

- 2026-10-23 (06:00): balance final para el demo (capítulo 3 en ~19 días, quiebra con aviso y contando lo que te deben, trabajar bien rinde más), textos del juego traducidos, enlace de demo con partida del capítulo 4. Guías `docs/DEMO.md` y `docs/DESPLIEGUE.md`. Economía del final ajustada (bot: caja al día 120 de $149k a $56k).
- 2026-10-23 (07:30): fechas especiales (Halloween, Navidad, Pase del Niño, Fin de año, San Valentín, Semana Santa, Carnaval), mejoras de la sede estilo Kingshot (30 niveles con materiales), 3 servidores por universo con reparto parejo, Copa de Servidores semanal (motor determinista, equipo de la casa = mediano del universo, bono mixto), salud diaria y fusión de servidores abandonados (solo con aprobación), mudanza voluntaria, pestaña Servidores en el Centro de Control, datos de demo que se borran con un comando.
- Pendiente menor: si se recarga la página justo después de contratar y completar un capítulo, a veces no vuelve a salir la ventana "Capítulo completado" (el premio sí se cobra). La prueba del navegador lo detecta a veces.

- 2026-10-23 (09:00): parte pagada para competencia con techo de ventaja 20–25 % (medido: Copa 23 %, Duelos 19,5 %): VIP 1–10 por compras acumuladas, regalos para toda la asociación, Mecenas, ofertas por logros, pase de temporada (gratis + $4.99 / $9.99), sede oficial en el servidor con aceleradores y ayudas, personal estrella (créditos o fichas gratis), Pase de Copa. Tienda nueva con precios reales por canal. Ensayo de instalación completo `tests/ensayo_vps.sh` 55/55. Servidor `correr.sh` 75/0.
- 2026-10-23: Paso 1 del demo hecho: en Cloudflare quedó `juego.tukanec.com` → A `149.56.111.193` (Solo DNS, nube gris). Comprobado: la dirección ya responde con esa IP. Siguiente: Paso 2 (instalar en el VPS, `docs/PASOS_DEMO_VPS.md`).
- 2026-10-23 (10:00): Paso 2 hecho en el VPS (RESULTADO todo bien: API 200, código protegido 404, HTTPS sí, validador activo). Decisión de Dimitry: **Plux directo en PRODUCCIÓN** (misma integración certificada de TuPass; comparado línea por línea: mismas direcciones y pasos). `instalar.sh` y `config.env.ejemplo` ahora dejan `PLUX_AMBIENTE=produccion`; guías actualizadas; prueba real con la Oferta de bienvenida ($0,99). Ensayo del VPS 58/58.
- 2026-10-23 (10:02): el demo arranca SIN claves de Plux (se salta el Paso 4; queda pendiente para salir en vivo). En el VPS `PLUX_AMBIENTE` quedó en sandbox y vacío: al poner las claves, cambiar también a `produccion`.
- 2026-10-23 (10:30): por lo que Dimitry vio jugando el demo: **guía "toca aquí"** del primer evento (`js/guia.js`, mano animada + Don Ramiro, se puede saltar, solo partida nueva; prueba 41/41); **aviso de cuenta** (tarjeta en Inicio + ventana 3 veces en todo el juego: fin del tutorial, día 15, capítulo 4; prueba 48/48 con flechas); **botones "?"** con explicaciones (`js/ayuda.js`: dinero, fama, día, gastos, personal, calidad, ganancia; los números de arriba se pueden tocar); tabla de personal con "Llevas / Mínimo / Ideal" y leyenda del semáforo; detalle de los **gastos del día** en el resultado; **flechas ‹ ›** en la fila de categorías de la tienda de equipos.
- Pendiente menor: 145 códigos de error del servidor (módulos nuevos) sin traducir en `errores.json` (`tests/test_traducciones.js`): en español se ven bien; en otros idiomas salen en español.
- En curso: dibujos distintos para cada tipo de equipo (cámara de acción, de bolsillo con gimbal, minicámara POV, etc.).
- 2026-10-23 (10:50): Inicio **plegable** (filas con resumen y etiqueta "Nuevo"); **créditos 💎 arriba** (con cuenta; tocarlos abre la Tienda); **nombre de la productora** (botón en Inicio; sale en el letrero del local); Centro de Control → Jugadores → **"Dar dinero del juego"** (para demos; llega al abrir/recargar). Pruebas: servidor 75/0, juego todo verde.
- En curso (ayudantes): **movilización** (taxi tipo app con precios, comprar vehículos, flota con mantenimiento, animación del personal cargando la furgoneta con el nombre de la productora) y **decoración** del local (flores que se marchitan, sillón, cafetera, letrero de neón… mejoran las ofertas de clientes).
- 2026-10-23 (13:30): con 6 ayudantes: **movilización y flota** (app parodia "Llévame" con Económico/XL/Carga; transporte ≈3–6 % del pago en eventos chicos, tope 10 %, el tutorial nunca pierde; 4 vehículos con mantenimiento diario y combustible; animación del personal cargando la furgoneta con el nombre de la productora; las cotizaciones suben 3 % para compensar el transporte), **vida en el local** (gente, taxi, nubes, estrellas, antena, vapor), **escena animada del evento en vivo** (por tipo de evento, monitor EN VIVO, reacciones), **Liga para nuevos** (Unirme de un toque, barra para crear asociación), **mensajes de error en 10 idiomas** (147 códigos), prueba del navegador estable (por http). Todas las pruebas: servidor 75/0 y 26 pruebas del juego en verde.
- 2026-10-23 (12:50): Dimitry aprobó que las cotizaciones suban 3 % para compensar el transporte (BALANCE.transporte.cotiza).
- 2026-10-23 (14:10): **Edición Exclusiva** en cada categoría (14 equipos nuevos con créditos 💎, de 100 a 950): misma calidad que el mejor normal + se gasta la mitad, reparar a mitad, menos bultos, acabado dorado; también se consiguen gratis (dinero del juego con más fama, o en el mercado). Salen primero en cada categoría de Bodega. Tope de ventaja en la Copa sin cambios. Pruebas: servidor 75/0, 28 pruebas del juego en verde.
- 2026-10-23 (14:30): la barra de arriba (dinero, fama, créditos, día) ahora SÍ queda fija al bajar (overflow-x:hidden en body rompía position:sticky) y queda encima de las ventanas abiertas, para ver cuánto tienes al comprar.
- 2026-10-23 (14:40): decisión de Dimitry: el juego arranca en el idioma del celular/navegador (como estaba); el jugador puede cambiarlo con 🌐.
- 2026-10-23 (16:30): **avisos de equipos dañados** (resultado, Inicio, Bodega, preparación) y **partida en la nube con versión + un solo dispositivo activo** (una pestaña vieja ya no pisa el progreso; 'Tu partida se abrió en otro dispositivo'). Servidor 77/0, pruebas del juego y de dos dispositivos en verde. En curso: 20 ayudantes con las fases 1–4 del documento de lanzamiento (RUC 1793135099001, edad 16+, sin Brasil al inicio, Discord sí).
- 2026-10-23 (17:30): **fases 1–4 del lanzamiento, con 20 ayudantes**, ya unidas en main:
  - Cuenta: borrar cuenta, términos y edad mínima de 16 años.
  - Facturación SRI de cada venta, para el ERP (HMAC, `docs/FACTURACION_SRI.md`).
  - Reporte de errores y analítica propia (retención, embudo), cada una con su pestaña en el Centro de Control.
  - Notificaciones push, correo para recuperar la contraseña (`docs/CORREO.md`), misiones del día y de la semana, premio diario de 7 días.
  - Logros y libro de combos, buzón con códigos de regalo para influencers (`/canjear.html`).
  - Impulsos: equipo de obra extra, Fondo de crecimiento y Tarjeta semanal.
  - Visitar la productora de otros jugadores y aplaudirla.
  - Ayuda de asociación con un toque, investigación y tienda de fichas.
  - Contenido por edad del servidor (Duelos día 3, Festival día 5, Copa día 7) y Copa con tema por día.
  - Guías por sección, páginas legales completas (RUC, 16+, 27 traducciones, `docs/LEGAL_REVISION.md`).
  - Operación: pool PHP propio, Cloudflare, simulacro de respaldo, `/api/salud`, modo mantenimiento, prueba de carga.
  - Nombre en Google Play: **"EN VIVO Tycoon: Productora TV"**. Marca "Tycoon" revisada: riesgo bajo, salvo México (`docs/MARCA_NOMBRE.md`).
- Herramienta nueva: `python3 tools/fusionar_errores.py` copia `docs/traducciones/errores_nuevos/*.json` a `errores.json` y a `js/lang`.

## ⏭️ Pendiente para salir (lanzamiento)
- [ ] Google Play: notificaciones en tiempo real (RTDN, Pub/Sub → `/api/google/rtdn`) para enterarse de compras aunque la app no llame a verificar (auditoría A3; por ahora solo la app al abrir y al volver).
- [ ] Contador (auditoría M1): ¿se factura al consumidor final cada venta de Google Play (`FACTURACION_GOOGLE=1`, hoy por defecto) aunque Google es quien cobra (merchant of record) y con el precio del catálogo, no el que cobró Google en cada país? ¿O `FACTURACION_GOOGLE=0` y facturar/declarar según los pagos que liquida Google? No se cambió nada hasta tener la respuesta.
- [ ] Dimitry en el VPS: `sudo bash /var/www/envivo/server/deploy/actualizar.sh` (instala el respaldo y el cron que faltaban) y luego `sudo -u www-data env ENVIVO_CONFIG=/etc/envivo/config.env php /var/www/envivo/server/bin/google_pruebas.php`.
- [ ] Dimitry: dirección de la empresa para [DIRECCIÓN] en los términos y la privacidad; revisión de abogado (`docs/LEGAL_REVISION.md`).
- [ ] Dimitry: crear el servidor de Discord (`docs/DISCORD_CREAR_SERVIDOR.md`).
- [ ] Dimitry: correo (Cloudflare Email Routing + Brevo, `docs/CORREO.md`).
- [ ] Dimitry: claves push (`sudo php server/bin/push_claves.php --escribir`).
- [ ] Dimitry: clave de facturación para el ERP (`FACTURACION_CLAVE`).
- [ ] Dimitry: Cloudflare naranja (`docs/CLOUDFLARE_PRODUCCION.md`).
- [ ] Dimitry: UptimeRobot y Healthchecks (`docs/MONITOREO.md`).
- [ ] Dimitry: Google Play (`docs/PUBLICAR_GOOGLE_PLAY.md`), con productos nuevos `equipo_obra_2`, `fondo_crecimiento` y `tarjeta_semanal`.
- [ ] Dimitry: registrar la marca en SENADI (clases 9 y 41).
- [ ] Dimitry: claves de Plux de producción al salir en vivo.
- [ ] Preguntar al contador: ¿las ventas de Google Play se facturan al jugador (consumidor final) o a Google? ¿Cómo se devuelven las de consumidor final?
- [ ] Capturas de la tienda sin marcas reales (en curso); cambiar "Steadicam" por un término genérico en los textos (en curso).
- [ ] Publicar las traducciones legales (`/terminos_en.html`, etc.: falta su `location` en nginx).
- [ ] Hook de `repairCost` en `logic.js` para la investigación "Taller compartido" de la asociación (hoy no tiene efecto).
- 2026-10-23 (17:45): todo probado junto: servidor `correr.sh` 104/0, 48 pruebas del juego en verde, ensayo del VPS 87/0. Esta vez se actualiza con `instalar.sh` (agrega las tareas programadas nuevas, las páginas `/recuperar.html` y `/canjear.html` en nginx, el grupo PHP propio y los límites). Capturas nuevas de Google Play (8 × 10 idiomas).
- 2026-10-23 (18:10): sin marcas reales en textos visibles: Steadicam → estabilizador corporal (10 idiomas); Osmo → Ozmo; Steadikam Aéreo → Estabilio Aéreo; Smart-UPS → VoltGuard; Rosco → Rozz. dist/ reconstruido.
- 2026-10-25: **para qué sirve cada equipo** (pedido de Dimitry): frase corta y sencilla (máx. 90 caracteres, `item.<clave>.uso` en `js/datos.js`) en las tarjetas de la tienda, tus equipos de la Bodega y la preparación del evento; el botón "?" de cada equipo abre la frase, el detalle técnico, la calidad y lo que necesita. Solo en español (los demás idiomas la muestran en español hasta la traducción final). Prueba `tests/test_descripciones.js`.
- 2026-11-06 (noche, 2): **La factura igual que en todos los sistemas** (pedido de Dimitry). Cada venta aprobada (tarjeta, PayPal, Google Play) se manda firmada al Panel Tukán (`src/PanelVentas.php` → `ventas_api.php`), que la anota en Cobros y facturas y la factura con TuFactura (cédula/RUC o consumidor final hasta $50; ventas de prueba no se facturan; reembolso = cobro anulado + aviso de nota de crédito). Con `FACTURACION_POR_PANEL=1` la facturación propia del juego se apaga sola. Cola con reintento en `bin/tareas.php`. Conectar con `deploy/conectar_central.sh` (comando del Panel). Pruebas: `pruebas_panel_ventas.php` 25/0 (juego → Panel de verdad → TuFactura de mentira); Panel 1966/0.
- [ ] Dimitry: en el Panel, Programas → Agregar → EN VIVO Tycoon y pegar el comando en el VPS del ERP (149.56.111.193) (`server/TUKAN_PAGOS.md`, sección Factura).
- 2026-11-06 (noche): **Pagos unidos con Tukán Pagos** (pedido de Dimitry: «hay que unir los pagos del juego»). Módulo con interruptor `TUKAN_PAGOS_ACTIVO`: la tarjeta se paga en pagos.tukanec.com (cobro `envivo-compra-<id>`, aviso firmado HMAC o consulta del servidor al volver; monto exacto; una sola entrega; misma factura SRI con TuFactura). Apagado = Plux propio como antes. PayPal y Google Play sin cambios. Guía `server/TUKAN_PAGOS.md`; conectar con `deploy/configurar_tukanpagos.sh`. Pruebas: `server/tests/pruebas_tukanpagos.php` 46/0 (Tukán Pagos falso + navegador); PayPal 96/0, Facturación 110/0, VIP 165/0, Soporte/Google 84/0.
- [ ] Dimitry: crear el programa `envivo` en pagos.tukanec.com, actualizar el juego y correr `configurar_tukanpagos.sh` (pasos en `server/TUKAN_PAGOS.md`).
- 2026-10-23 (19:00): **PayPal** en la tienda web (no en la app de Google Play): redirección a PayPal, captura y verificación en el servidor, webhook firmado (reembolso, reverso o disputa → se revierte la compra), mínimo $4.99 (PAYPAL_MINIMO), factura SRI con forma de pago 20. Guía `docs/PAYPAL.md`. Servidor 106/0, ensayo VPS 87/0.
- 2026-10-23 (18:50): arreglo: en 'Equipos dañados' del resultado, al reparar, la barra y el número ahora muestran cómo quedó (p. ej. 81% → 100%).
- 2026-10-25: arreglo (reporte del dueño en el celular, con cuenta): la fama del resultado se "reiniciaba" al cerrarlo y las reparaciones volvían a verse dañadas. Causa: la partida en la nube confundía el guardado propio (lento o sin respuesta, al volver a la app o en la revisión de cada minuto) con "otro dispositivo", dejaba de guardar y "Usar la partida más nueva" abría una versión vieja. Ahora reconoce su propio guardado, espera a que termine antes de revisar y, si hay avance aquí, pregunta antes de reemplazar. El resultado dice "Fama +10 → ahora 23" y arriba se actualiza al instante. Prueba `tests/test_fama.js`.

## ⏸️ EN PAUSA (viernes 23-oct-2026, 19:40) — seguir el lunes
**Regla de Dimitry (23-oct): los textos nuevos se escriben SOLO en español mientras se desarrolla; la traducción a los otros 9 idiomas se hace una sola vez al final, con la versión aprobada. Las pruebas de traducción deben avisar "pendiente de traducir" en vez de fallar hasta esa fase (ajustarlo el lunes).**
- Hecho: lo que falta en otro idioma sale en español (nunca la clave) y las pruebas `test_i18n`, `test_traducciones` y `test_traduccion_juego` lo avisan como "pendiente de traducir" sin fallar. Fase final: `TRADUCCION_ESTRICTA=1` vuelve falla lo pendiente; la lista completa para traducir de una vez sale con `node tools/pendientes_traduccion.js` (`--json=archivo` para pasarla a traducir).
**Regla de Dimitry (23-oct): primero terminar el JUEGO para poder probarlo y publicarlo; manuales, guías y trámites van después. El lunes: 1) varios eventos por día, 2) lo que salga al probarlo.**
**Lo que está en main y en el servidor:** todo lo de arriba, ya probado.
- Servidor 106/0, ensayo del VPS 87/0.
- PayPal listo pero sin claves.
- Arreglo de la barra de equipos reparados.

**Hecho (26-oct): "Varios eventos por día"** — rama `varios-eventos` (ver Bitácora del 26-oct). Falta que Dimitry lo pruebe en el celular.

**Pendientes de Dimitry (no dependen de programar):**
- Crear el Discord (`docs/DISCORD_CREAR_SERVIDOR.md`).
- Correo de soporte y SMTP (`docs/CORREO.md`).
- PayPal Business y claves (`docs/PAYPAL.md`).
- Marca en SENADI (`docs/MARCA_NOMBRE.md`).
- Abogado (`docs/LEGAL_REVISION.md`).
- Contador: cómo facturar las ventas de Google Play.
- Claves de producción de Plux al salir en vivo.

## 🐞 Correcciones de jugabilidad reportadas por Dimitry (domingo 25-oct-2026) — PRIORIDAD
1. Selección de cámaras: por defecto siempre sale la cámara de "Don Ramiro"; al cambiarla por una mejor, el juego no lo registra y baja la probabilidad.
2. Descripciones de equipos: cada aparato debe tener una descripción corta que diga para qué sirve.
3. Bloqueo por "cámara al hombro": el juego la exige siempre, pero no está en el inventario y al inicio (sin fama) no se puede desbloquear ni comprar.
4. Marcador de estado/batería: después de reparar tras un evento, el porcentaje no se actualiza y sigue como dañado.
5. Fama: al terminar el evento dice +10, pero al cerrar la pantalla vuelve a 3 o 0.
- 2026-10-25: arreglados los 5 puntos de Dimitry:
  - Cámaras: la mejor va primero, el cambio se respeta y la probabilidad sube; aviso de lente que falta con "cámara + lente"; cámara al hombro Zony HXR-MK2500 desde fama 0.
  - Descripciones "para qué sirve" en los 115 equipos, con botón "?".
  - Fama y equipos reparados: la partida en la nube creía que su propio guardado era de otro dispositivo y recargaba una versión vieja. El resultado dice "Fama +N → ahora X".
  - Temporada de Halloween: ya no tapa el inicio con "Resumen del día"; las pruebas usan una fecha fija.
  - El precio de reparación cobrado ahora es igual al mostrado (equipos un 25 % más baratos de reparar).
  - Textos nuevos solo en español; `node tools/pendientes_traduccion.js` lista lo que falta traducir.
  - Pruebas: servidor 106/0 y 53 pruebas del juego en verde.
- 2026-10-26: decisión de Dimitry: bodega al doble (40 → 80 equipos) y personal +50 % (12 → 18 personas). Bot sin cambios (4,5 % quiebras en historia).
- 2026-10-26: pedido de Dimitry ("no me gusta ir abriendo cada cosa"): **Inicio es la productora por dentro** (`js/hub.js`). El edificio cortado muestra 9 cuartos + antena, letrero y buzón; cada uno se toca y abre lo mismo que abría su fila (Clientes, Personal, Bodega, Registro como pestaña; Logros, Historia, Misiones/premio diario/temporadas, Sala/decoración/visitas, Flota, En línea, Tu sede, Buzón como hoja de abajo). Avisos en cada lugar (ofertas, equipos por reparar, "!" para reclamar, punto de novedades) en vez de "Nuevo". Cambia con el local (garaje → oficina → estudio → centro): fachada, letrero, antena, muebles, vehículo propio, trofeos y la sala de control "en obra" hasta el Estudio. Debajo: qué hacer ahora, el capítulo y pasar el día. Un módulo nuevo elige su lugar con `{ hub: '<lugar>' }`; si no, va a "Más". Prueba `tests/test_sede_hub.js`.
- 2026-10-26: unidos en main (todo en verde: servidor 106/0 y las 56 pruebas del juego):
  - Varios eventos por día con gastos prorrateados.
  - Inicio nuevo: la productora por dentro (js/hub.js).
  - Cámara VIP y combos de compra: lo que falta se ofrece en combo y en la preparación; el equipo VIP funciona solo con el Pase VIP activo, y la preparación lo explica.
  - Pruebas del servidor con reloj fijo.
  - La cuenta regresiva del Festival ya no se detiene cuando la pantalla se repinta.
- PREGUNTA ABIERTA para Dimitry: el equipo VIP comprado con diamantes funciona solo mientras el Pase VIP de 30 días está activo. ¿Se queda así o debe funcionar siempre?
- 2026-10-26: VIP: lo comprado con diamantes funciona siempre; el Pase VIP da beneficios por nivel (4-5 eventos por día, descuento de reparación 30-50 %, obras más rápidas, bono diario); combos completos con diamantes aunque falte fama; contratar personal con diamantes. Bodega: botón 'Reparar todo' con el costo total.
- 2026-10-26: decisión de Dimitry: lo pagado vale, pero con punto medio: todo VIP + ventaja pagada máxima ≈ +30 % en la Copa (Ventajas::RECORTE_VIP_PARTE = 0.6; medido +29,2 %).
- 2026-10-26: lo comprado con diamantes (exclusivo, VIP, premium) no ocupa cupo en la bodega (Game.cuentaBodega).
- 2026-10-26: pedido de Dimitry ("a los F2P demos regalos si hacen misiones"): **premios por constancia** en la hoja de Misiones (la pizarra de Inicio). Un día cuenta cuando abres el cofre de 60 puntos. **Cofre de la semana** con 5 de 7 días: $2.000 + materiales y, con cuenta, 25 créditos + el **premio de la semana** (rota cada lunes: equipo de obra extra 24 h → personal estrella 2 partidos → prueba del Pase VIP 1 día). **Ruta del mes**: 7 días (20 créditos + materiales), 14 días (30 créditos + materiales), 21 días (un **equipo de Edición Exclusiva permanente**, rota cada mes entre los 6 más baratos). Sin cuenta: dinero y materiales. Barras de avance de la semana y del mes. Topes: 10 créditos/día (cofres del día, igual) y nuevo 120/semana (`misiones_creditos_semana`). Economía: un F2P constante pasa de ~240 a ~400 créditos/mes (≈ $3,20; el paquete más barato es 250 por $1,99; la Tarjeta mensual da 600 por $4,99). Ventajas en línea sin cambios. Detalle en `server/MONETIZACION.md` §6. Pruebas: `server/tests/pruebas_misiones.php` y `tests/test_misiones_f2p.js`.
- 2026-10-26: reporte de Dimitry (fama 33, capítulo 4): "¿Cómo consigo personal internacional? Estoy estancado, ni con diamantes puedo". Causa: los contratos internacionales piden realizador (y más gente) con experiencia internacional; con menos de 45 de fama no llegaban candidatos así y tu personal solo la ganaba haciendo internacionales (callejón sin salida; el bot jugaba 0 internacionales en 400 partidas). Arreglo (rama `personal-intl`):
  - **Capacitación internacional** (Personal y en la tarjeta del contrato): un Semi-senior o Senior (o tú) hace un curso y queda con experiencia internacional (1 evento internacional; el nivel Internacional sigue saliendo de eventos de verdad). Precio = 150 × peso del rol × 3 (× 1,25 si es Semi-senior): director $630–790, camarógrafo $450–560, cablero $270–340. Inmediato. Los Junior no pueden (se avisa y se ofrece buscar). Con 💎: 60 (`curso_intl:<rol>:<id>`).
  - **Buscar personal internacional** ($400, desde el capítulo 4 o con una oferta internacional, sin esperar 45 de fama): trae seguro un candidato del puesto con experiencia internacional (mínimo Semi-senior, sueldo +10 %). Con 💎: 180 por un Semi-senior de habilidad 3 con experiencia internacional (`personal_intl:<rol>`, tope 2 por rol; no da ventaja en Duelos).
  - En Clientes y en la preparación, si falta `dir_intl`/`equipo_intl` sale "Así lo consigues": Capacita a X ($), o con 💎, Contratar a <candidato>, Buscar <rol> con experiencia internacional, <rol> ya con 💎, y "Llevar a X" si ya lo tienes y no lo marcaste. La preparación sigue abierta. "Elegir lo mejor" lleva primero a quien tiene experiencia internacional.
  - Servidor: `Monedero::gastarIntl` (`POST /api/gastar`), `CatalogoJuego::INTL` generado de `js/datos.js` INTL_CREDITOS. Guardado sin cambio de versión (campo opcional `cursoIntl`).
  - Balance (bot de `tests/test_logic.js`, 400 partidas, el bot ahora usa el camino): ~720 capacitaciones, ~12 búsquedas, ~170 contratados con experiencia internacional; juega ~4.900 internacionales (antes 0). Historia completada 97,8 % (antes 97,0 %), quiebras historia 2,3 % (3,0 %), libre 8,8 % (8,3 %), capítulos 3–6 3,85⭐ (3,84⭐), modo libre 4,19⭐ (4,01⭐). Los duelos bajaban a 20,4 % perdidos (gente que asciende a Internacional): MegaVisión +4 de calidad en modo libre (`BALANCE.rival.quality.libre`) → 27,1 % (antes 26,7 %).
  - Pruebas: `tests/test_personal_intl.js` (28), `server/tests/pruebas_vip.php` (personal internacional con créditos).
- 2026-10-27: pedido de Dimitry: "Para mejorar la sede se debería poder comprar con diamantes" (rama `sede-diamantes`). En la sede oficial (con cuenta): **Completar materiales con 💎 (N)** compra exacto lo que falta (3 💎 por material común, 30 por chip 4K; algo más caro que los packs con dinero real, que siguen siendo lo más conveniente) y empieza la obra; **Terminar ya con 💎 (N)** (1 💎 cada 6 min que falten, mínimo 5: barato abajo, caro arriba); **Mejorar ya con 💎 (N)** = las dos cosas en un toque, sin necesitar equipo libre. Siempre se confirma el total antes de cobrar; el servidor valida (`confirmar_costo`), cobra por `Monedero` con libro y repetir no cobra dos veces. Con 💎 no se salta la fama ni las mejoras del nivel. Sin cuenta: los botones se ven con candado "con cuenta" y explican por qué. Ventajas en línea sin cambios. Precios en `server/MONETIZACION.md` §1. Pruebas: `server/tests/pruebas_sede_oficial.php` (con 💎) y `tests/test_sede_diamantes.js`.
- 2026-10-28: reclamo de Dimitry: "Está muy repetitivo y aburre rápido. Todos los imprevistos básicamente se resuelven apretando la primera opción" (rama `imprevistos-v2`). **Imprevistos v2**:
  - Cada opción es una ficha: costo, **probabilidad visible** ("70 % de salir bien" / "Seguro"), calidad si sale bien o mal, fama, desgaste de un equipo, repuesto que gasta y a veces un imprevisto que sigue. Lo mejor depende de lo que se ve: equipo y personal que llevaste, tipo de evento y lugar (estadio, iglesia, al aire libre), **clima** (sol / nublado / lluvia, sale de la semilla, el tipo y el cliente: igual para los dos lados de un duelo; pesa en la lluvia y trae tormenta eléctrica), **caja**, cliente (clave / exigente) y **momento** de la transmisión (lo que se pierde "por el resto del evento" pesa ×1,3 al inicio y ×0,45 al final; la UPS aguanta 35 % al inicio y 92 % al final).
  - Las opciones con equipo, persona o repuesto **solo aparecen si los llevas** ("Prender el generador que trajiste", "Aguantar con la UPS", "Cambiarlo por un cable de repuesto (te quedan 2)", "Que Ana lo empalme"); abajo se avisa qué equipo te habría dado más opciones. Las caras se ven bloqueadas sin caja.
  - **El orden de los botones se baraja** en cada imprevisto con un hash de la semilla del evento (no gasta tiradas: el servidor lo repite igual). La decisión que se manda es la posición en pantalla.
  - 54 imprevistos (antes 33; 5 son cadenas y 3 oportunidades): propios de fútbol (bengalas, narrador sin retorno), boda (la novia llega tarde, celulares en el primer baile), concierto (cambio de canciones, pirotecnia), misa/funeral (el coro no se escucha, cámaras quietas), prensa (pregunta incómoda), boxeo/lucha (nocaut en un minuto), lanzamientos (falla la demostración), graduación (lista eterna), internacional (otro formato de señal), IRL (prohibido grabar). **Cadenas**: esperar la luz → pico de voltaje; seguir con lluvia → cámara empañada; sin permiso → policía; corte largo → chat enojado; entrevista fallida → celebridad molesta (en los intentos en línea la cadena no agrega imprevistos: -3 de calidad, así los dos lados de un duelo juegan la misma lista). **Oportunidades** con decisiones de verdad: toma extra pagada, llega una celebridad, patrocinador que ofrece un cintillo.
  - Pantalla: fichas de contexto arriba (momento, clima, caja, cliente), % / "Seguro" / "Lo trajiste" en cada botón; después de elegir, lo que hizo la decisión (calidad, dinero, fama, desgaste, repuesto, "esto trae otro imprevisto"); en el resultado, **"Tus decisiones"** con lo elegido y su efecto. La fama de las decisiones entra en la fama del evento (`result.famaImprevistos`).
  - Medido con `node tools/medir_imprevistos.js` (300 eventos con equipos armados de verdad, cada opción jugada 16 veces): el primer botón era la mejor opción el **83 %** de las veces (perdía 1,0 punto por imprevisto frente a la mejor; al azar 5,4) → ahora el **35 %** (≈ al azar; pierde 4,0 puntos; decidiendo con el contexto 0,8). Calidad final del evento: antes siempre el primero 44,8 (al azar 36,0) → ahora siempre el primero 45,4, al azar 45,2 y **decidiendo con el contexto 53,8** (también más dinero: $875 contra $625).
  - El bot de `tests/test_logic.js` ya no aprieta "el primero": usa `Game.elegirOpcion` (la opción que más vale con lo que se ve). El fantasma "prudente" de los duelos (`server/eventos/motor.js`) también. `BALANCE.incidents.negMult = 0,85` calibra lo que restan las malas salidas para que la dificultad quede como antes (con 1,0: quiebras en la historia 6,3 % con la semilla 5000). Umbrales sin cambios.
  - Balance (bot de `tests/test_logic.js`, 400 partidas, semillas 1000 / 5000 / 9000, antes = main): quiebras en la historia 2,3 / 5,0 / 3,3 % → 3,3 / 1,8 / 3,3 %; modo libre 8,8 / 9,8 / 5,8 % → 9,3 / 9,5 / 9,3 %; historia completada 97,8 / 94,8 / 96,8 % → 96,3 / 98,3 / 96,8 %; estrellas capítulos 3-6 3,85 / 3,84 / 3,86 → 3,79 / 3,80 / 3,79; historia en 79 / 80 / 78 → 76 / 76 / 77 días; el bot pierde el 26-27 % de los duelos (igual).
  - Validador: `js/intento.js` = `server/validador/intento.js` sin cambios (repite con js/logic.js); `server/validador/test.js` usa opciones fuera de rango ≥ 7 (ahora hay hasta 5 botones). Partidas viejas con un evento a medias cargan (sin mezcla ni momento: orden por el id del contrato, momento "a mitad").
  - Pruebas: `tests/test_imprevistos_v2.js` (lógica + pantalla en 390x844). Textos nuevos solo en español.
- 2026-10-28: pedido de Dimitry: "en los eventos tú como dueño deberías ver qué cámaras y en qué parte las pones… como en Kingshot las mezclas de héroes" (rama `camaras-libres`). **Plan de cámaras a mano** en el paso "Cámaras" de la preparación:
  - Tocar una cámara de la bandeja (luz de tally roja) y luego una posición del plano o de la lista la pone ahí; si había otra, cambian de lugar. Con una cámara elegida, cada posición dice cuánto cambia la calidad (+3 / −5 / "no va"). Tocar una posición abre su detalle: por qué rinde así (tipo de cámara, accesorios, reglas y combos con sus puntos), quién la maneja (elegir camarógrafo u operador de robóticas, o "Nadie") y "Quitar la cámara". Con mouse también se arrastra. Botones **Automático / Tu plan** con la diferencia ("+5 vs. automático"); la barra de abajo actualiza la calidad esperada en vivo. En el primer evento (tutorial) el plano solo se mira y avisa que después se podrán mover las cámaras.
  - Lógica (`js/logic.js`): `cameraPlan(s, c, equipIds, staffIds, colocacion)`, `computeQuality(…, colocacion)`, `startEvent(…, colocacion)` (la guarda en `ev.colocacion`) y `validarColocacion` (cámara que llevas y que funciona, sin repetir, posición que existe y posible —un dron no va en un trípode—, operador que sirve). Colocación = `[{ p: posición, e: id del equipo, o?: id del operador (0 = nadie) }]`; null = automático (el de siempre, que además ya no deja cámaras sin operador en posiciones de mano). Reglas en `CAMARAS_REGLAS`:
    - Ajuste de la posición: tipo de cámara + accesorios (trípode, gimbal, estabilizador corporal, jib, dolly); sin operador una fija rinde 60 %, una de mano o cerrada 25 %.
    - Puntos de calidad: lente corto en una posición lejana −4 (zoom corto −3/−5 por nivel), principal alta con lente largo +1, robótica para reacciones −3, inalámbrica al hombro +1 (máx. +2), dron al aire libre +2 / bajo techo −4, súper lenta + repeticiones +3 / fuera de su sitio −2, grúa + principal con lente largo +3, dos cámaras al hombro en las esquinas del ring +3, tu mejor camarógrafo en la posición clave (cerrada en fútbol y boxeo, torre en concierto, reacciones en boda/prensa/graduación/lanzamientos) +5 (si hay camarógrafos de distinto nivel), sensor pequeño con poca luz −3 (máx. −6), cámara de mano sin nadie −4, con cable y sin cablero −2 (máx. −4), plan con abierta + cerrada + reacción +3, sin plano general −5. La calidad de las cámaras pesa el doble en la principal y la posición clave.
    - Imprevistos nuevos (con fichas de imprevistos v2): "¡No se ve la jugada!" (más probable con posiciones flojas; repetición si la llevas, quedarse en la abierta o que un camarógrafo corra a corregir, con probabilidad) y la oportunidad "toma perfecta" (con combos). El resultado muestra lo que el cliente notó (mejor combo y peor falla).
  - En línea: el intento lleva `colocacion` con índices de `equipo.equip`/`equipo.staff`; `server/validador/intento.js` (y `js/intento.js`) la convierte, la valida (`colocacion_invalida`) y repite el evento con ella; `EnVivoVivo` la usa y la devuelve. Un intento **sin** colocación se evalúa exactamente como antes (automático de antes, sin combos ni imprevistos nuevos: comprobado igual en 1.500 intentos), así no cambia el balance de liga, copas, duelos ni la ventaja pagada. **Pendiente**: que los endpoints PHP (liga, festival, duelos, desafío, copas) la guarden y la manden al validador y una pantalla para colocar en los modos en línea (hoy juegan con el automático).
  - Balance (bot `tests/test_logic.js`, 400 partidas, semilla 1000; main con imprevistos v2 → esta rama): capítulos 3–6 3,81⭐ → 3,83⭐ (cap. 3 3,64 → 3,58, cap. 4 3,53 → 3,60, cap. 5 3,88 → 3,95, cap. 6 4,03 → 4,04), duelos perdidos 26,3 → 26,8 %, quiebras en la historia 2,0 → 4,3 %, historia completada 98,0 → 95,8 %, mediana para ganar 75 → 76 días (sede día 50: nivel 5, igual que main, con "toma perfecta" de peso 0,5). Plan a mano medido en 400 muestras de las partidas (búsqueda local que mueve cámaras y operadores): en eventos de 3+ cámaras un plan pensado rinde **+5,4 %** (mediana; +6 % antes de unir imprevistos v2) sobre el automático y uno malo **−28 %**; en eventos de 2 cámaras casi no hay qué decidir (+0 %). La prueba falla si el pensado sale fuera de +5…+15 % o el malo no baja al menos 10 %.
  - Pruebas: `tests/test_camaras_libres.js` (35), `server/validador/test.js` (sección 1b), `tests/test_logic.js` (plan a mano).
- 2026-10-28: Dimitry probó el plan a mano (captura de una graduación con las marcas 1–4): "No puedo mover a dónde poner la cámara. Solo me deja poner cada cámara, pero no mover la posición." (rama `camaras-mover`). **Cámaras libres**: cada cámara se mueve a cualquier sitio del plano.
  - Pantalla (paso "Cámaras"): arriba Automático / Tu plan y qué hacer; el plano grande; debajo, en una línea, "3 de 4 bien cubiertas · Cerrado al graduado: Acércate o usa lente largo"; el detalle de lo tocado; la bandeja; la lista de **tomas clave** (✓ / ✗ con la pista: acércate o usa lente largo, algo tapa la vista, ponla de frente a la toma, aléjala para que entre todo, pásala al lado de la principal, súbela a una zona alta, nadie la maneja, no es la cámara ideal). Tocar una cámara del plano (o de la bandeja) la elige (luz roja) y pinta en rojo rayado donde esa cámara no puede ir; tocar un sitio libre la mueve ahí; tocar una **marca de piso** (cinta en X, el sitio sugerido de cada toma, con el +/− de calidad) la pone en esa toma; "Volver a la marca" en el detalle. Cada cámara dibuja su campo de visión hacia lo que filma (más angosto con lente largo; si el lente no llega, se corta y sigue punteado). Con mouse se arrastra (de la bandeja o del plano); con teclado, flechas de a 2 %. Un toque en un sitio prohibido no cambia nada: marca roja y el motivo ("… no puede ir en el ring"). Primer evento: solo se mira, como antes. Sin giro manual: cada cámara apunta sola a su toma.
  - Lógica (`js/logic.js`, datos en `js/datos.js` `CAM_GEO`): cada lugar (estadio, barrial, boxeo, lucha, concierto, iglesia, boda, graduación, prensa, lanzamiento, autos, calle) tiene zonas en el dibujo de 360×264: **bloqueo** (cancha: solo dron; ring y mesa de jueces: solo minicámaras; escenario: cámaras de mano, robóticas y de cine; pasillos que deben quedar libres: solo de mano; altar, auto, pista de prueba, edificios…), **alto** (tribunas, graderío, torre FOH, tarimas, coro), **obstáculos** (pilares de la iglesia, columnas del salón de graduación, torre de sonido, parlantes, bancas) y **público de pie**. Cada toma tiene su marca sugerida, hacia dónde mira y su tipo (general, cerrado, reacción, especial, aéreo). La colocación acepta `x, y` (enteros 0–100, cuadrícula de 1 %). Desde ahí la cámara rinde **contra su marca**: ángulo (fuera de la tolerancia del tipo de toma), tapada por un obstáculo (−50 %), fija entre el público (−15 %), en alto (+12 % plano general, +5 % cerrado, −6 % reacciones), plano general muy cerca (hasta −35 %), más cerca de la toma (+8 % reacciones, +5 % cerrado), demasiado encima (−15 %); el lente que pide la toma sube o baja con la distancia (más cerca con un lente corto ya no resta; lejos, sí: "Lejos de la toma: el lente no llega"); en deportes, una cerrada del otro lado de la principal **cruza el eje** (−3, máx. −6); un sitio mejor que la marca suma "Buen sitio" (+1…+3 por cámara, máx. +6). En la marca rinde exactamente lo de siempre, así el automático, las partidas guardadas y los intentos sin coordenadas no cambian. `Game.camGeo(contrato)` da el lugar y las marcas a la pantalla; las posiciones del plan traen `x, y, nx, ny, tx, ty, kind, movida, ok, pista, toma`.
  - Validación: `validarColocacion` (y el validador del servidor, `js/intento.js` = `server/validador/intento.js`) rechaza coordenadas mal formadas (`formato`), un sitio prohibido para esa cámara (`punto`: "… no puede ir en la cancha") o una grúa en una tribuna (`grua_alto`). Los intentos en línea sin colocación siguen con el automático de antes.
  - Balance (bot `tests/test_logic.js`, 400 partidas, semilla 1000): sin cambios en la historia (el bot usa el automático). Plan a mano medido en 400 muestras con una búsqueda que ahora también prueba sitios (más cerca de la toma, a los lados; el malo también lejos y del otro lado): en eventos de 3+ cámaras el pensado rinde **+8,6 %** sobre el automático (antes +5,4 %), el malo **−36,5 %**; en 158 de 365 planes pensados conviene sacar alguna cámara de su marca.
  - Pruebas: `tests/test_camaras_libres.js` (secciones 7–10: mover y su efecto, sitio prohibido, tomas clave, volver a la marca, intento en línea con coordenadas, arrastre con mouse, capturas `tests/capturas/mover_*.png`), `tests/test_logic.js` (marcas de todos los eventos, neutralidad en la marca, más cerca / tapada / cruza el eje / cancha / formatos), `server/validador/test.js` (1c).
- 2026-10-28: Dimitry (trabaja en transmisiones de fútbol): "Cuando usas VAR en fútbol, sí va una al otro lado; o esa cámara, internacionalmente, da técnicos o cambios. Además hay cómo poner las mini atrás del arco." (rama `futbol-var`). **Tomas a mano del fútbol** (barrial, LigaPrima `ligapro`, final, internacional anfitrión):
  - Cuatro tomas nuevas, siempre opcionales y solo en "Tu plan" (`aMano` en `js/datos.js` `FUT_MANO`): **Contracampo VAR** (en el barrial "Contracampo para repeticiones") y **Bancos técnicos y cambios** en la tribuna de enfrente (desde ahí los bancos, el cuarto árbitro y el tablero de cambios se ven de cara), y **Detrás del arco izquierdo / derecho (minicámara)** dentro de la red. El detalle de la toma lo dice: "Lado contrario: solo para repeticiones/VAR o bancos, no para el juego en vivo".
  - "Cruza el eje" (−3, tope −6) ya no cuenta para el contracampo VAR ni los bancos; una cámara del juego en vivo (principal, cerradas) del otro lado lo sigue pagando.
  - Puntos: contracampo +3 con operador de repeticiones y equipo de repeticiones (+1 sin ellos), bancos +2 (las dos con operador y rindiendo 60 % o más); minicámara en la red +1 cada una, +1 con repeticiones, +1 en LigaPrima / final / internacional (tope +3 por plan). Las tomas a mano no cuentan como "tomas extra" (tienen sus propios puntos).
  - Minicámaras: la red de cada arco es una zona nueva del plano (`RED_ARCOS`, `abre`: dentro no cuenta el bloqueo de la cancha) donde solo va una cámara de acción o POV (cuerpo `mini`: GoPra, Marchall POV) o algo que vuela; fija y sin operador. Otras cámaras se rechazan ahí ("no puede ir en el arco") y en la toma de la minicámara (`imposible`). Al elegir una minicámara, la red sale en verde en el plano. La minicámara en la red abre la "toma perfecta" del gol ("⚽ ¡Gol! La minicámara en la red lo capta desde adentro del arco."). Sin minicámara, la toma dice "Hay en la Bodega: GoPra HÉROE 13" con el botón "Comprar en la Bodega".
  - Automático y en línea sin cambios: el automático no llena las tomas a mano (así los intentos en línea sin colocación y el plan automático dan lo mismo que antes); en la vista que solo se mira (resultado, tutorial) las tomas a mano vacías no salen. El validador las acepta en una colocación y rechaza las imposibles.
  - Pruebas: `tests/test_camaras_libres.js` sección 11 (capturas `tests/capturas/var_*.png`), `tests/test_logic.js` (tomas a mano), `server/validador/test.js` 1d. La captura del fútbol de la sección 10 mueve la cámara del arco izquierdo un poco menos (antes quedaba dentro de la red).

## ⏸️ FIN DEL DÍA (lunes 26-oct-2026, 17:15)
Todo está en main y probado (servidor 106/0, 56 pruebas del juego).
- Hecho hoy:
  - Varios eventos por día con gastos prorrateados.
  - Inicio nuevo (la productora por dentro).
  - Bodega 80, personal 18.
  - Botón "Reparar todo".
  - Lo de diamantes funciona siempre y no ocupa bodega.
  - Combos completos con diamantes.
  - Pase VIP por niveles.
  - Ventaja pagada ≈ +30 %.
  - Regalos F2P por misiones (cofre semanal, premio de la semana, ruta del mes).
- 2026-11-07: **Google Play (cuenta de organización "tukan software", fierrodimitry@gmail.com)**. App creada: "EN VIVO Tycoon: Productora TV", paquete com.tukanec.envivo, juego gratis. Versión 1.0.0 (código 1) publicada en prueba interna y lista como borrador en Producción, para todos los países (174). Los 28 productos únicos creados y activos con los mismos IDs y precios de `Catalogo.php` (opción de compra `comprar`, retrocompatible). Hechos: política de privacidad, anuncios (No), ID de publicidad (No), apps gubernamentales (No), finanzas (ninguna), salud (ninguna), clasificación IARC (juego; compras e interacción en línea), categoría Simulación, contacto soporte@tukanec.com, ficha en español con ícono, gráfico y 8 capturas (borrador). Huellas en `.well-known/assetlinks.json` (subida 89:ED…48, Play AE:3F…5E). Llave de subida entregada al dueño (no está en GitHub).
  - **Falta del dueño en Play Console**: Detalles de acceso (cuenta de prueba del revisor), Público objetivo (16-17 y 18+), Seguridad de los datos (respuestas en `docs/play_store/README.md` §2.6), Estado de comerciante de la app, declaración de recursos de IA en la ficha, y luego "Enviar a revisión" en Descripción general de la publicación.
- 2026-11-10: **EN VIVO enviado a revisión de producción en Google Play** (todos los países, versión 1.0.0). Completados: detalles de acceso (cuenta de revisor puesta por el dueño), público objetivo 16-17 y 18+, seguridad de los datos, estado de comerciante, recursos de IA (no etiquetados). Aviso: no disponible en Corea por la clasificación GRAC. También se agregaron "Cerrar sesión" y "Cambiar contraseña" en Inicio → ⋯ Más → Tu cuenta (versión envivo-v48).
- 2026-11-13: **Black Friday: VIP 30 días GRATIS para las primeras 100 cuentas** (pedido del dueño), rama `black-friday`. Del 27/11 00:00 al 30/11 23:59 (Ecuador). Franja grande arriba de Inicio con «quedan N de 100», botón «Reclamar» (sin cuenta: «Crea tu cuenta gratis para reclamar»), «Ya tienes tu VIP gratis» y «Se agotaron los 100 VIP gratis — gracias». También con la palabra **BLACKFRIDAY** en «Canjear código» (mismo cupo, para redes). Da el Pase VIP igual que comprarlo (si ya tiene VIP, +30 días); no es compra ni sube el nivel VIP. Una vez por cuenta, por aparato y máx. 3 cuentas por conexión; nunca más de 100 aunque reclamen a la vez. Se enciende/apaga y se cambian fechas, cupo y palabra en Centro de Control → Buzón y códigos → «Black Friday» (con la lista de quién lo reclamó). Sin aviso push (el sistema de push no tiene campañas programadas). Pruebas: `pruebas_black_friday.php` y `tests/test_black_friday.js`.
- 2026-11-13: **App de iPhone: sin precios ni pagos (regla de Apple 3.1.1), se reconoce por TukanIOS** (rama `app-iphone-sin-precios`).
  La app de iPhone abre `/index.html?origen=ios` y su User-Agent trae `TukanIOS` (ej. `… TukanIOS/1.0.0`). `js/ios.js` (nuevo, el primero de los `defer`
  en `index.html`) da `window.TukanIOS.activo()`, guarda `?origen=ios` en `localStorage` (`envivo_canal`; `?origen=web` lo quita) y pone
  `class="tukan-ios"` en `<html>`. En el iPhone se esconde **toda la tienda de dinero real** (Pago Plux, PayPal y Google Play): ni precios en USD,
  ni botones de comprar o suscribirse, ni ofertas VIP, pase premium, packs, créditos, Pase VIP o Pase de Copa en dinero, ni «$1 = 10 puntos VIP»,
  ni «compra en juego.tukanec.com». Lo que se compra con lo ganado jugando (Exclusivos con créditos, Pase de Copa con créditos, mercado) sigue.
  El servidor (`server/public/api.php`) responde **403 `no_disponible_ios`** a `/api/orden`, `/api/plux/pago`, `/api/paypal/crear`,
  `/api/tukanpagos/crear` y `/api/google/verificar` si el User-Agent trae TukanIOS, y `/pago.php` responde 403. Versión del juego `envivo-v51`
  (MIN_CLIENTE sigue en v47; no se tocó Android). Pruebas: `node tests/test_iphone.js` (nueva) y la parte «3-iPhone» de `server/tests/correr.sh`.
  - 2026-11-14: unida otra vez con `main` (rama `trad3-buzon`: buzón y avisos del chat en el idioma del jugador; solo servidor, sin conflictos).
    Refuerzo: si el juego se abrió con `?origen=ios` (aunque el User-Agent no traiga TukanIOS), `js/api.js` y `js/googleplay.js` mandan la cabecera
    `X-EnVivo-Canal: ios` y `api_es_ios()` (al final de `server/public/api.php`) también la reconoce → 403 `no_disponible_ios`; `/pago.php?origen=ios` → 403.
    Versión del juego **`envivo-v54`** (main sigue en v52; MIN_CLIENTE v47). Pruebas nuevas: en `tests/test_iphone.js` (con `?origen=ios` la cabecera va en
    `/api/estado` y en una orden pedida a la fuerza; en la web nunca) y 2 en «3-iPhone» de `correr.sh` (las 5 rutas con la cabecera → 403; `/pago.php?origen=ios` → 403).
- 2026-11-13: **Invita a tu equipo + Productores Aliados** (ideas 5 y 8 de las propuestas), rama `invitar-creadores`. Detalle en `server/INTEGRAR_INVITAR.md`.
  - Invitar: el `?ref=` que ya compartía `compartir.js` ahora se manda al crear la cuenta (antes el servidor no guardaba nada). El amigo recibe un pack de bienvenida (3 cables, 3 baterías, $1.000; uno por aparato). Quien invita gana premios por etapas cuando el amigo avanza (capítulo 2, 3 días jugados, asociación) y metas de 1/3/5/10 amigos activos (la de 10: **letrero dorado** sobre la sede en la vitrina). Antifraude: mismo aparato, aparato repetido, máx. 2 por conexión, cuenta nueva (≤3 días), nada por reseñas. Tarjeta en la Sala de Inicio («Invitar por WhatsApp», «Mis invitados» con el avance de cada amigo) y botón «Invitar» en la pestaña Asociación del chat («Tu asociación necesita N productoras más»).
  - Aliados: códigos de creador (PRODUCTOR-JUAN) en Centro de Control → «Invitar y aliados»; se usan en «Canjear código», en el registro (campo nuevo) o con `?ref=CÓDIGO`; regalo pequeño del juego (no descuento), uno por cuenta. Insignia «Productor Aliado» en la vitrina del creador y créditos al mes para su cuenta. Panel con jugadores, compradores y compras por mes (Plux/PayPal/Google, USD) × % (10 % por defecto) y «Marcar pagado» (meses cerrados; el pago es aparte, en dinero). Página pública `/aliados.html` con postulación (al panel y por correo a soporte).
  - Pruebas: `pruebas_invitar.php` (94) y `tests/test_invitar.js`. Falta: traducir los textos `inv.*` (pasada final) y que el dueño cree los primeros creadores en el panel; opcional, más adelante, un aviso push cuando un invitado avanza.
- 2026-11-13: **Avisos por etapa y regreso del jugador** (ideas 3 y 7 de las propuestas), rama `regreso-avisos`. Push del día 1 (20 h después de crear la cuenta), día 2 (premio diario, si no lo reclamó), día 3 (MegaVisión), Liga y Duelos a 2 h del cierre (con el puesto) y 3/7/14 días sin entrar; máximo 2 al día, nunca de noche en la hora del jugador (el juego manda su zona), 20 h entre avisos del módulo, nunca repetidos, sin «compra ahora»; el recordatorio viejo de 3/7/14 días ya no sale. Un solo correo a los 7 días («Tu productora te extraña: regalo de créditos») con enlace de baja (página con botón). «¡Volviste!» tras 7+ días: regalo que da el servidor una vez por ausencia (7: 100 créditos…, 14: 150…, 30: 250…), 3 días de ventaja (contratos nuevos +25 % y doble experiencia, extensión determinista de la lógica; gancho `limites → xpEvento` en `finishEvent`; no toca calidad ni intentos en línea, el validador coincide) y oferta de regreso de una sola vez (72 h) según lo que compraba: `regreso_s` $0,99 / `regreso_m` $4,99 / `regreso_l` $9,99. Centro de Control → Notificaciones: enviados, volvieron, ausencias, ofertas compradas e interruptor por tipo. **Falta del dueño**: crear los 3 productos en Play Console (mientras tanto, en la app la oferta no sale). Textos solo en español (push, correo y pantalla). Detalle: `server/INTEGRAR_REGRESO.md`. Pruebas: `pruebas_regreso.php` y `tests/test_regreso.js`.
- 2026-11-13: **Mejoras al Pase de Temporada** (idea 6 de propuestas), rama `pase-mejoras`. Detalle en `server/INTEGRAR_PASE.md` → "Mejoras".
  - Fila gratis con candado: cada nivel muestra el premio premium que te pierdes (celda con 🔒 o sello chico).
  - **Mini Pase Semanal** (`pase_semanal`, $1,49, producto NUEVO de Play): solo esa semana del pase, premio premium de hasta 8 niveles que subas desde que lo compras; sin créditos, cosméticos, personal estrella ni niveles que ya tenías. Uno por semana. 4 Mini cuestan más que el premium.
  - Misiones nuevas de jugar con otros (donar a la investigación de la asociación, "juega con otros": duelos/liga/asociación) y **alternativa sin conexión** para todas: reclamar misiones del juego cumple la del pase con la mitad de XP (en línea después completa el resto).
  - **Ponerse al día**: si empiezas la temporada desde el día 8, 3 días de doble XP de juego (y doble tope).
  - **Banco de premios**: después del nivel 40, un cofre fijo cada 2.000 XP (hasta 10), contenido a la vista.
  - Tema visual por temporada (colores y adornos; tema nuevo «Copa Global Femenina» jun–jul 2027) e **ícono exclusivo de sede** en el nivel 40 premium (se ve en la sede). Título de chat pasa al nivel 30.
  - Pruebas: `server/tests/pruebas_pase_mejoras.php` (71) y `tests/test_pase_mejoras.js`; se ajustaron a propósito 4 líneas de `pruebas_pase.php` (rotación de misiones y premio del nivel 40), 1 de `pruebas_misiones.php` (las misiones del juego ahora cumplen las del pase sin conexión) y 1 de `pruebas_sede_oficial.php` (doble XP de ponerse al día con el reloj real).
  - Falta (dueño): crear en Play Console el producto `pase_semanal` (Mini Pase Semanal, $1,49) y activarlo; traducir los textos `pasem.*`.
- 2026-11-25: **App de iPhone: compras dentro de la app con el App Store (StoreKit 2)** (rama `iphone-compras-apple`). Guía: `docs/IPHONE_APP_STORE.md`.
  La app NUEVA de iPhone trae el puente nativo `window.webkit.messageHandlers.tukanAppStore`; con él el juego se porta como la app de Google Play
  (precios del App Store, comprar, «Restaurar compras»). Sin el puente (app vieja) todo sigue como antes: nada de dinero real. Nunca Plux, PayPal,
  Tukán Pagos, Google Play ni enlaces de pago en el iPhone. `js/ios.js`: `TukanIOS.conTienda()` / `sinTienda()`; `js/appstore.js` (nuevo, misma forma que
  `js/googleplay.js`); `js/ui.js` usa `AppStore` en el iPhone con tienda y `GooglePlay` en Android (`enIOS()` ahora = iPhone SIN tienda); `js/vip.js`,
  `js/pase.js` y `js/regreso.js` igual. Servidor: `server/src/Apple.php` verifica el JWS de StoreKit 2 (cadena x5c hasta la Apple Root CA - G3 del repo,
  ES256, bundle `com.tukanec.envivo`, producto `envivo.<id>`, Production o Sandbox = PRUEBA sin factura, no devuelta, `appAccountToken` = `apple_cuenta`
  del jugador), idempotente por transactionId / originalTransactionId; entrega como Google (canal `apple`); `POST /api/apple/verificar` (permitido con
  TukanIOS) y `POST /api/apple/notificacion` (App Store Server Notifications V2: REFUND/REVOKE revierten). `/api/estado` trae `apple_cuenta`.
  Migración `apple.sql` (columnas `apple_*`, tabla `apple_avisos`; `Db::ampliarCanales` agrega `apple` a la regla del canal). Lista para App Store Connect:
  `php server/bin/apple_productos.php` (28 productos; 5 NON_CONSUMABLE). Centro de Control, facturación (forma de pago 20), Panel (canal «otro») y Aliados
  conocen el canal `apple`. Textos nuevos en español e inglés. Versión del juego **`envivo-v55`**. Pruebas: `server/tests/pruebas_apple.php` (en `correr.sh`)
  y `tests/test_appstore.js`. **Falta (dueño)**: el puente en la app de iPhone, crear los productos en App Store Connect y poner la URL de los avisos de Apple.
- 2026-11-30: **iPhone sin canjear códigos** (rama `iphone-sin-codigos`; Apple preguntó por los «códigos de regalo», guía 2.1). Decisión del dueño:
  en la app de iPhone NO existe ninguna forma de canjear códigos; en Android y la web todo sigue igual. Se reconoce el iPhone con lo mismo de las compras
  (`TukanIOS.activo()`: User-Agent `TukanIOS` o `?origen=ios`; servidor `api_es_ios()`: TukanIOS o `X-EnVivo-Canal: ios`). `js/buzon.js`: sin «Canjear
  código» (buzón y Tienda → Cuenta), sin «También puedes canjear en…», sin la vista canjear, texto «Entra a tu cuenta para usar el buzón» (`entra_ios`, 10
  idiomas), mensajes viejos tipo `codigo` como «Regalo», `/api/buzon` con `X-EnVivo-Canal: ios`; `Buzon.sinCodigos()`. `js/invitar.js`: sin campo «Código de
  creador», sin «¿Te pasaron un código…? / Canjear código» y sin mostrar códigos de creador o de Productor Aliado (invitar por enlace sigue).
  `/canjear.html` en la app: solo «Abrir el juego» y vuelve al juego. Servidor: `403 no_disponible_ios` en `/api/buzon/canjear` y `/api/aliados/codigo`;
  `/api/registro` desde el iPhone no usa el código de creador (`Invitaciones::alRegistrar(..., $conCodigos = false)`). Versión **`envivo-v56`**.
  Pruebas: `tests/test_iphone_codigos.js` (nueva), «3-iPhone» de `correr.sh` y `pruebas_invitar.php`.
- 2026-12-19: **Promo «Invita y gana VIP»** (rama `claude/project-thread-1r3vc6`). Sobre «Invita a tu equipo»: el invitado que juega 24 h acumuladas
  (analítica `sesion_fin`, tope 4 h por sesión y 10 h por día del servidor, plazo 60 días) da VIP 7 días al invitado y 30 a quien invitó (tope: Pase VIP
  a 90 días por delante). `Invitaciones::evaluarVip` / `segundosJugados` / `alJugar` (lo llama `AnaliticaApi` al recibir `sesion_fin`), columnas nuevas
  `segundos`, `horas24`, `vip_invitado`, `vip_invitador` en `invitaciones` (`invitar_creadores.sql`), ajuste `inv_vip_activa` (panel). Juego: ventana
  emergente una vez para los nuevos (día 2–60), promo en la tarjeta y en «Mis invitados», avance por amigo. Versión **`envivo-v59`**.
- Próximo: lo que Dimitry encuentre al probar en el celular. Después, la traducción final (`node tools/pendientes_traduccion.js`) y la publicación.
