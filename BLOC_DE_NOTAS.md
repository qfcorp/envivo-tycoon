## Todo el juego traducido a los 10 idiomas (24 dic 2026) — envivo-v101
- Pedido de Dimitry: traducir los textos nuevos.
- **Hecho:** no queda nada pendiente (`node tools/pendientes_traduccion.js`). Son 246 textos por idioma: plan de cámaras (elegir lugar, cámaras extra, sin cable, el «?» del porcentaje), premios por constancia, sede con 💎, invitar amigos y ganar VIP, compras del App Store y los avisos de lo que llega a la bodega.
- **Lo más importante:** la pantalla de Inicio (los cuartos del edificio, los avisos y «qué hacer ahora») salía en español en todos los idiomas. La lista de pendientes no la veía, porque esos textos estaban dentro del código. Ahora están en `js/lang/` (`hub.*`, `mision.*`, `sedehq.dm_*`, `prem.*`, `pe.*`).
- Se revisó jugando en alemán en un celular simulado y buscando español a la vista.
- Dimitry dio el sí. **Instalada en el servidor** el 24 dic 2026 (PR #47).

## Vender equipos y cambiar los súper especiales (24 dic 2026) — envivo-v100
- Pedido de Dimitry: un botón para vender los equipos normales, y que los súper especiales se cambien con otros jugadores con un pase de $4 que paga quien recibe.
- **Vender equipos:** Bodega → Mis equipos → «Vender equipos». Se marcan varios y se venden juntos por dinero del juego (hasta el 40 % de lo que costaron, según su estado). Los especiales no salen ahí.
- **Súper especiales:** su tarjeta tiene un botón que lleva al Mercado. Con el pase encendido se cambian equipo por equipo (se marcan hasta 5 que aceptarías) o se venden por créditos.
- **Pase de cambio, $4:** sirve para **un solo cambio** (lo eligió Dimitry). No vence. Quien ofrece no lo paga.
- **Está APAGADO: nadie puede comprarlo todavía.** Mientras tanto el mercado sigue como antes, por créditos.
- **Arreglo de paso:** la cámara del Paquete de inicio se podía vender por dinero del juego y volvía a aparecer. Ya no.
- **Falta, en este orden:** 1) crear `pase_cambio` en Google Play y `envivo.pase_cambio` en App Store Connect; 2) el sí de Dimitry; 3) encenderlo en Centro de Control → Productos. Reglas: `server/MERCADO.md`.
- Pruebas: `tests/test_vender_cambiar.js` y `server/tests/pruebas_pase_cambio.php`. En los 10 idiomas.

## Eventos internacionales más seguidos y viajes con tu móvil (24 dic 2026) — envivo-v99
- Pedido de Dimitry: «eventos internacionales más seguidos, no han salido hasta ahora» e ir a otro país con la móvil, con días, costos y un contrato que los cubra.
- **Por qué no salían:** se abrían en el capítulo 4 y la primera tardaba 10 a 20 días más; además, con 7 ofertas en la lista la internacional no entraba.
- **Hecho:** la primera llega en 2 a 5 días y las demás cada 6 a 10. También se abren antes del capítulo 4 con 50 de fama. Con la lista llena, sale la oferta normal que vence primero. Clientes dice en cuántos días llega la próxima.
- **Viajes con tu móvil:** si tienes una unidad móvil propia te llaman cada 9 a 14 días de Pasto, Cali, Medellín, Bogotá, Piura o Lima (boxeo, concierto, autos y partido). Son 3, 5 o 7 días en total. Se ve cada costo: combustible y peajes, hotel, comida, aduana, bus y flete.
- **Contrato:** el cliente adelanta el viaje y los gastos fijos de esos días, y el pago crece con los días que ocupa.
- **Dificultad medida (180 partidas antes y después):** el final de la historia llega casi el mismo día (78 y 83 antes, 81 y 86 ahora). Para compensar, el nivel Internacional ahora pide 6 eventos afuera (antes 3).
- Los km son aproximados, por carretera desde Quito. Prueba: `tests/test_viaje_movil.js`. En los 10 idiomas.
- Dimitry dio el sí para unirla e instalarla (tarjeta, 24 dic 2026).

## El dron que decía «Sin piloto» teniendo pilotos (24 dic 2026) — envivo-v98
- Reporte de Dimitry: con dos pilotos marcados, un dron salía en «Cámaras que no se pueden usar» con «Sin piloto».
- **Causa:** cada piloto vuela un solo dron y él tiene 3 drones con 2 pilotos marcados. El aviso contaba todos los de la bodega, aunque no se hubieran elegido.
- **Arreglo:** un equipo que no elegiste y que sí podría funcionar ya no sale en esa lista. Si eliges más drones que pilotos, dice «Falta otro piloto», explica por qué y trae el botón para llevar al que está sin marcar (o contratar otro). Lo mismo con la fibra (cada cable sirve para 2 cámaras). En los 10 idiomas.
- «Elegir lo mejor» ahora lleva un piloto por cada dron que elige.
- Prueba: `tests/test_dron_piloto.js`.

## Problemas de producciones reales (24 dic 2026) — envivo-v96
- Pedido de Dimitry: que no llevar algo (por ejemplo, comunicación) traiga problemas, con casos de producciones reales.
- **Hecho:** 11 problemas nuevos que dependen de lo que llevas, radios portátiles baratas ($180) y el aviso «Lo que te falta llevar» en Preparar evento → Equipos. Tres se resuelven jugando (memorizar cámaras, cortar a tiempo y sostener la cámara). En los 10 idiomas. Casos y fuentes: `docs/PROBLEMAS_REALES.md`.
- **Dificultad medida:** 400 partidas simuladas antes y después: la historia la terminan 93 % y 92,8 %; quiebra 6,5 % en las dos.
- Prueba: `tests/test_problemas_reales.js`.
- Dimitry dio el sí para unirla e instalarla (24 dic 2026).
- **Falta:** la próxima tanda de casos: al final de `docs/PROBLEMAS_REALES.md`.

## La fama ya llega al servidor (24 dic 2026) — solo servidor
- Error que ya venía de antes: el juego nunca mandaba la fama, así que todos tenían 0 en los rankings, las asociaciones, los duelos y la sede oficial.
- **Arreglo:** el servidor toma la fama de cada partida que se guarda (`Social::aplicarFama`, desde `Partidas::guardar`). No hay que actualizar el juego.
- Sigue el máximo contra trampas de +15 por día, ahora contado por cada día que pasó. Las cuentas de antes recuperan su fama al guardar.
- Prueba: `server/tests/pruebas_partida.php`.
- Dimitry dio el sí para unir e instalar (tarjeta, 24 dic 2026).

## La fama ya no tiene tope (24 dic 2026) — envivo-v94
- Pedido de Dimitry: «la fama no debería tener tope, debería seguir subiendo».
- Antes paraba en 100. Ahora un evento de 4 o 5 estrellas siempre suma, y también los premios (temporadas, historia, duelos, Switcher en Vivo y Tu estudio). Un evento malo o pasar días sin trabajar la siguen bajando.
- Hasta 100 sube al mismo ritmo de antes. Desde 100 cada evento de 4 o 5 estrellas da +1 o +2.
- El pago por fama y el nivel de los candidatos se quedan en su máximo de 100, para no romper la economía.
- Los concursos en línea no cambian. El «?» de la fama lo explica en los 10 idiomas. Prueba: `tests/test_fama_sin_tope.js`.
- Dimitry dio el sí para unir e instalar el 24 dic 2026.

## Un «?» que explica el porcentaje de cada cámara (24 dic 2026) — envivo-v93
- Pedido de Dimitry: «explicar qué es ese porcentaje con algún signo de pregunta».
- **Hecho:** en Cámaras, «Tomas clave», cada cámara tiene un «?» que dice qué mide el número, de dónde sale y cómo subirlo. En las cámaras extra aclara que con 60 % ya dan todos sus puntos.
- «Fuera de su marca» ahora dice «Movida por ti», y ya no sale en las cámaras extra (van donde el jugador quiera).
- Prueba: `tests/test_camaras_extra.js`.
- Textos traducidos en la envivo-v101. Instalada.

## Equipos nuevos cada 15 días (24 dic 2026) — envivo-v88
- Pedido de Dimitry: cada 15 días entran equipos nuevos, unos **normales** (dinero del juego) y uno **exclusivo que solo se consigue con diamantes** (Edición Platino).
- Ya están cargadas **6 entregas** (12 normales + 6 Platino). Salen solas por fecha: 27 dic 2026, 11 ene, 26 ene, 10 feb, 25 feb y 12 mar 2027. No hay que actualizar el juego en cada una.
- En la tienda: pestaña «Nuevos», etiqueta NUEVO y la fecha de la próxima entrega. En Inicio, un aviso que se va al verlo. En los 10 idiomas.
- Los Platino no dan más calidad que lo mejor de su clase: se gastan y se reparan a la mitad y ocupan menos bultos.
- El servidor tampoco los vende antes de su fecha (hora de Ecuador).
- **Falta:** cargar más entregas antes del **27 mar 2027**. Cómo hacerlo: `docs/EQUIPOS_NUEVOS.md`. Prueba: `tests/test_equipos_nuevos.js`.

## Las móviles: puestos de cámara, mejoras y lo que falta (24 dic 2026) — envivo-v97
- Pedido de Dimitry: cámara, lente y trípode son un solo puesto; tantos puestos como cámaras maneja la móvil; aparte, espacios para generador, grúas, dron y transmisores; equipo de fábrica según el precio, que se pueda mejorar entregando el usado; la más moderna con lo mejor; y que diga qué le falta (por ejemplo, fibra).
- **Puestos de cámara / otros equipos:** Sprinto usada 4 / 8, equipada 6 / 12, 4K 8 / 16, tráiler HD 12 / 22, tráiler UHD 20 / 30. Los lentes y trípodes de más van con los otros equipos.
- **Equipo de fábrica:** sube con el precio. El tráiler UHD trae la calidad más alta que hay en switcher, audio, intercom, encoder, repeticiones y gráficos. La 4K y los tráileres traen fibra para todas sus cámaras.
- **Mejorar:** en «Equipar por dentro». Recibes el equipo viejo a precio de usado (igual que al vender en la Bodega) y pagas la diferencia. Pide la fama de la tienda. Al vender la móvil, la mejora se paga como usada.
- **Lo que le falta:** lentes, trípodes, fibra (una por cada 2 cámaras de sistema), generador si la móvil lo pide, micrófonos, internet, energía y lluvia. Se sube de la bodega o se compra ahí mismo.
- Los duelos, copas y liga en línea no cambian. En los 10 idiomas. Prueba: `tests/test_moviles.js`. Todo se ajusta en `MOVILES` de `js/datos.js`.
- Dimitry aprobó instalarla el 24 dic 2026 (PR #43).

## Unidades móviles por dentro (24 dic 2026) — envivo-v95
- Pedido de Dimitry («¿qué saco llevando la móvil? debería tener ya dentro equipo… y poder poner extra equipación»).
- **Trae equipo adentro** y cuenta solo al llevarla: switcher, audio, intercom, monitores y encoder; las equipadas también repeticiones y gráficos (con su operador; sin él quedan apagados y no restan). No traen cámaras.
- **Espacios para equipo extra:** (los números cambiaron en la v97, ver arriba). Bodega → la móvil → «Equipar por dentro»: subir de la bodega o comprar directo para ella. Lo montado no ocupa la bodega, no suma bultos y se marca solo al llevar la móvil.
- «Elegir lo mejor» ya no lleva aparte lo que la móvil trae igual o mejor.
- Los intentos en línea (duelos, copas, liga) no cambian. En los 10 idiomas.
- Prueba: `tests/test_moviles.js`. Los equipos de cada móvil se cambian en `MOVILES` de `js/datos.js`.
- **Instalada en el servidor** el 24 dic 2026 (PR #41).

## Empleados y equipos juntos, y qué necesita cada equipo (24 dic 2026) — envivo-v87
- Pedido de Dimitry: «los empleados deberían estar juntos por la función que tienen», «las cámaras también, las mismas juntas, e indicar qué más necesitas para usar».
- **Personal:** Dirección y producción, Cámaras, Sonido, Video y transmisión. Al armar un evento cada área dice cuántos llevas (2/5). Igual en «Mi equipo»; Contratar y Capacitar siguen el mismo orden.
- **Equipos:** por categoría y los iguales seguidos, al armar un evento y en la Bodega (lo dañado va arriba).
- **Qué necesita:** cada equipo dice sus piezas y quién lo maneja: ya va, lo tienes y falta marcarlo, el tuyo está en uso, o te falta. En la Bodega sale lo que falta comprar.
- No cambia reglas ni costos. 10 idiomas. Prueba: `tests/test_personal_funcion.js`.
- Dimitry aprobó instalarla el 24 dic 2026.

## Más cámaras en «Tu plan» y cámaras sin cable (24 dic 2026) — envivo-v86
- Pedidos de Dimitry: «deberíamos poder poner más cámaras en el plan personal, si no qué saca tener las mismas que nos indican» y «para qué hay transmisores inalámbricos si no me deja colocar ninguna cámara inalámbricamente».
- **Tus cámaras extra:** hasta 4 más por evento, donde el jugador quiera. Suman +2, +2, +1 y +1 de calidad (tope +6) y, con 4 o 5 estrellas, el cliente paga 3 % más por cada una. Tienen que tener quien las maneje, con vista despejada y lejos de las otras cámaras. Nunca son obligatorias y el automático no las usa.
- **Transmisores:** antes el juego los usaba solo y sin decirlo, en cámaras al hombro. Ahora se toca la cámara y se elige «Con cable» o «Sin cable» (un transmisor por cámara). Suma +1 (tope +2) y deja entrar una cámara de mano donde el cable no puede: pasillos, afuera de la iglesia, junto a los novios, edificios de la calle, pista de autos. La cancha sigue cerrada.
- Equilibrio: con 60 partidas del bot, la economía y las estrellas del automático salen iguales que antes.
- Prueba: `tests/test_camaras_extra.js` (lógica, computadora y celular).
- Textos traducidos en la envivo-v101. **Instalada en el servidor** el 24 dic 2026.

## Las compras de prueba ya no se suman (24 dic 2026) — solo servidor
- Pedido de Dimitry: que el Centro de Control no sume las compras de prueba («exacto no se suman»). Solo hay una: Fondo de crecimiento $19,99 del 2 dic, Sandbox del App Store.
- No cuentan en: Resumen (tarjetas, gráfico, más vendidos, canales, ARPPU, pagadores), Analítica, «Pagó» de cada jugador, totales de Compras, CSV del SRI, ventas con PayPal, comisiones de creadores ni estadísticas de códigos. Ya no se facturaban.
- No se borran: siguen en la pestaña Compras con la etiqueta PRUEBA, y el Resumen dice cuántas hay sin sumar. El jugador conserva lo entregado.
- Se reconocen por la marca que queda al aprobarlas (`Compras::esPrueba`): Google, App Store, PayPal, Plux y Tukán Pagos. Si Tukán Pagos no contesta en qué modo está, la compra cuenta como venta.
- La Analítica de días pasados se corrige con `bin/analitica.php` (el cron de las 0:40 rehace 35 días).
- Dimitry dio el sí para unir e instalar (tarjeta, 24 dic 2026).

## Tu estudio: un juego paralelo con equipos propios (24 dic 2026) — envivo-v85
- Pedido de Dimitry: que el estudio tenga equipos solo del estudio (luces, cámaras, grúas, pantalla verde, pantallas LED), que se crezca desde podcasts hasta que grandes cadenas hagan ahí su noticiero, mirando cómo trabajan los estudios de verdad.
- **Hecho:** 9 líneas de equipos con 37 mejoras, 5 etapas, 14 grabaciones, el fondo que elige el jugador, 9 problemas de estudio con mini reto y un dibujo que crece con cada mejora. Se abre con la Oficina. 10 idiomas. Detalle y fuentes: `docs/RENTA_ESTUDIO.md`.
- **Cambia la v76:** los equipos de los eventos ya no se rentan. Las partidas conservan lo ganado y las estrellas; la renta en curso paga lo acordado.
- Prueba: `tests/test_renta_estudio.js`.
- Instalada en el servidor el 24 dic 2026 (con el sí de Dimitry).


## Equipo caro de regalo al entrar 7 días (24 dic 2026) — envivo-v82
- Pedido de Dimitry: un equipo bueno y normalmente caro a los 7 días de entrar, siempre.
- Va dentro del **Premio diario** que ya existía (`js/diario.js`, `server/src/Diario.php`): el día 7, además del dinero y los materiales, da un equipo de $5.450 a $12.500. Se ve desde el día 1 («Día 7: … vale $7.650»).
- Uno distinto cada semana: switcher Rozz Carbonita, mochila LiveYou LU900, cámara robótica Panasonika UV170, consola Yamaka KL5, intercom ClearKom, furgón de carga, consola Kalrek Brío y furgoneta Sprinto. Al acabar la lista vuelve a empezar (`EQUIPOS`, igual en los dos archivos).
- Los días no tienen que ser seguidos: si faltas uno, sigues donde ibas. Vale con cuenta y sin cuenta.
- El regalo llega aunque falte fama, no ocupa cupo de bodega, no paga seguro y no se vende.
- Dificultad con el bot (60 partidas, el regalo el día 5 del juego): termina la historia 58 contra 59 sin regalo; mediana 78 días contra 80.
- Pruebas: `tests/test_diario.js` y `server/tests/pruebas_diario.php`. En los 10 idiomas.
- Instalada en el servidor el 24 dic 2026, junto con la v85.

## «Llevar lente» y elegir cuál (24 dic 2026) — envivo-v80
- Pedido de Dimitry: «si es que tengo me debería poner ahí llevar lente y elegir qué lente en caso que sean de varias medidas».
- **Hecho:** en «Cámaras que no se pueden usar» sale «Llevar lente»; si tienes varios modelos que le sirven, se escoge cuál. «Lentes de tus cámaras» permite cambiar el que se puso solo. El lente box lleva también su adaptador y su soporte.
- Prueba: `tests/test_lente_auto.js`.
- **Instalada en el servidor** el 24 dic 2026.

## El lente se pone solo o el juego dice cuál falta (24 dic 2026) — envivo-v77
- Pedido de Dimitry: «si es que tengo me debería elegir automático o decirme qué falta».
- **Hecho:** en la preparación, al marcar una cámara se marcan solos el lente y la fibra que ya tienes. Si no tienes, dice cuál le sirve, si los otros no encajan o si ya lo usa otra cámara, y ofrece comprarlo. Si le quitas el lente a mano, sale el botón «Ponérselo». En los 10 idiomas.
- Prueba: `tests/test_lente_auto.js`.
- **Instalada en el servidor** el 24 dic 2026.

## Renta tu estudio con tus equipos (24 dic 2026) — envivo-v76
- Pedido de Dimitry: rentar nuestro propio estudio, con el equipo que se tiene, para que clientes filmen comerciales, podcasts y eso.
- **Hecho:** 9 tipos de grabación, equipos elegidos solos (o dice qué falta y por qué), paquete básico o completo, equipos ocupados mientras graban, cobro al terminar. Se abre con el Estudio propio (23 entre personas y equipos). En los 10 idiomas. Detalle: `docs/RENTA_ESTUDIO.md`.
- Medido con el bot: con un juego sencillo de equipos para el estudio, la caja sube 6 % al día 120 y la historia tarda lo mismo.
- Prueba: `tests/test_renta_estudio.js`.
- Instalada en el servidor el 24 dic 2026. Reemplazada por la v85 (arriba).

## Desafío del día: se entienden los números (24 dic 2026) — envivo-v75
- Pedido de Dimitry: «qué son esos números, no se entiende». Son los puntos que cuesta llevar a cada persona o equipo.
- Ahora dice «4 pts» en vez de «4», explica arriba qué son los puntos, cuántos quedan o por cuántos te pasaste, cuántas cámaras llevas y qué significan las ★. No cambian costos ni reglas.
- 10 idiomas. Prueba: `tests/test_duelos_desafio.js`.
- **Instalada en el servidor** el 24 dic 2026.

## Colocar cámaras más fácil y lo que eliges ya no se borra (24 dic 2026) — envivo-v74
- Reportado por Dimitry con dos capturas («no puedo colocar la cámara», «cuando ya señalé los operadores luego se borran»).
- **Error principal:** con un dron en el plan, el juego rechazaba cualquier cambio de cámaras («no va» en todas y el aviso del operador del dron). Arreglado en `js/logic.js`.
- **Más amigable:** al elegir una cámara el plano sube solo a la vista; debajo sale un panel con las tomas donde puede ir («Mejor lugar» primero), flechas para moverla y, donde no va, el motivo. En el celular las cámaras del plano se arrastran con el dedo.
- **Lo elegido se recuerda:** personas, equipos y plan de cámaras siguen al cerrar, ir a contratar, ir a la Bodega o recargar (en ese aparato). «Elegir lo mejor» solo cambia el paso donde se toca. Si quitas a un camarógrafo, su cámara ya no vuelve a la marca.
- Prueba: `tests/test_colocar_facil.js` (computadora y celular).
- Textos traducidos en la envivo-v101. Instalada en el servidor el 24 dic 2026.

## Imprevistos variados y mini retos (24 dic 2026) — envivo-v72
- Pedido de Dimitry: que no salgan siempre los mismos (cable, micrófono) y que sea más interactivo.
- **16 imprevistos nuevos que se resuelven jugando** (`js/retos.js`), con 11 juegos distintos de 9 a 20 segundos: mezclar el sonido, igualar luces, enfocar, memorizar botones, nombres con su persona, cortar a tiempo, seguir la jugada, encontrar el monitor malo o al colado, limpiar el chat de trolls, aguantar el viento, ordenar el guion, atrapar al perro y reventar globos. Quien no quiera jugar puede dejarlo a su equipo.
- Un solo intento por reto (recargar no da otro). Perfecto suma calidad, a medias resta poco, fallar resta más.
- **Memoria:** el juego recuerda los últimos 14 imprevistos y evita repetirlos. En partidas simuladas, cable + micrófono + batería bajaron de 36 % a 9 % y los repetidos del evento anterior de 12 % a menos de 1 %.
- La dificultad quedó como antes (`negPartida` en `js/logic.js`). En los primeros eventos y en Liga, Duelos y Festival no salen retos: el servidor repite esas jugadas.
- 10 idiomas. Prueba: `tests/test_retos.js`. La analítica guarda qué reto se jugó y cómo salió (`m_reto_vivo`).
- **Instalada en el servidor** el 24 dic 2026.

## Personal y bodega al doble (24 dic 2026) — envivo-v70
- Pedido de Dimitry. El cupo de personal pasa de **18 a 36** para todos los jugadores (`maxStaff` en `js/logic.js`). La escuela de personal de la sede también da el doble: +2 cada 3 mejoras, tope +6 (`js/sede.js`), o sea **42** como máximo. Vale para las partidas ya empezadas, sin hacer nada.
- **Bodega:** de **80 a 160** equipos (`maxEquip`); la bodega de la sede da +4 cada 3 mejoras, tope +24, o sea **184** como máximo. Lo comprado con diamantes sigue sin ocupar lugar.
- No cambian los topes de los modos en línea (Liga y Duelos 12, Copas y Festival 8): los valida el servidor y son iguales para todos.
- Prueba: `tests/test_cupo_personal.js`.

## Discord en un solo comando (24 dic 2026)
- Hecho: `sudo bash /var/www/envivo/discord/instalar.sh` arma el servidor (22 canales para arrancar) y lo conecta con el juego. Solo pide el token del bot. Guía corta: `docs/DISCORD_RAPIDO.md`.
- **Hecho el 24 dic 2026:** servidor «EN VIVO Tycoon · Oficial» y «EN VIVO Bot» (privado) creados; Dimitry corrió el instalador: 22 canales, roles, mensajes, ícono, invitación y comandos.
- **Dos avisos del instalador, ya corregidos en el código:** la regla de menciones (Discord lista una de fábrica que da 404: ahora se crea la nuestra) y las preguntas al entrar (máximo 12 opciones por pregunta; con 12 servidores se quita «Todavía no juego»). Pruebas: `node discord/test.js` (96 bien).
- **Terminado el 24 dic 2026:** arreglo instalado en el servidor, instalador corrido otra vez sin avisos (regla de menciones y preguntas al entrar creadas), bot sin **Administrador** (solo **Gestionar roles**), canales `general` y `General` borrados y `/vincular` probado de verdad (dio «Jugador verificado» y «Servidor 5 · Loja»).
- **Invitación para compartir (no vence):** https://discord.gg/GA8tMWHeYx
- **Cuenta vinculada:** el Discord de Dimitry quedó con su productora «dimitry F.» (Servidor 1 · Quito). `/desvincular` también probado: el bot quita y da roles sin ser Administrador.
- **Reglas antes de escribir:** activado el 24 dic 2026 (Ajustes del servidor → Acceso → Normas del servidor): 8 en español y 8 en inglés, el máximo de Discord (16).
- **Falta:** compartir la invitación.
- Después: abrir todos los canales con `--completo` cuando haya unas 100 personas.

## PayPal encendido en la tienda web (20 dic 2026)
- Pedido de dimi: cobrar también por PayPal usando la cuenta que ya está activa en **Tukán Tienda**.
- El código ya existía (`server/src/PayPal.php`, guía `docs/PAYPAL.md`); faltaban las llaves. Se usaron las llaves **Live** de Tukán Tienda (misma cuenta y misma app de PayPal) y se creó en esa app el aviso (webhook) `https://juego.tukanec.com/api/paypal/webhook` con los 6 eventos.
- En el servidor del juego: `/etc/envivo/config.env` con `PAYPAL_AMBIENTE=produccion`, las 3 llaves y `PAYPAL_MINIMO=4.99` (respaldo `config.env.bak_paypal_*`). Conexión con PayPal comprobada (token OK).
- Solo en la web (juego.tukanec.com), productos desde $4,99; nunca en las apps de Android/iPhone. Comisión 5,4 % + $0,30.
- Pruebas: `server/tests/pruebas_paypal.php` 96/0.
- **Falta:** una compra real de $4,99 con PayPal y su reembolso para ver la entrega y la reversión de punta a punta.

## Mejoras 2027 — partes 1 y 2 HECHAS (19 dic 2026, envivo-v62)
Dimitry eligió hacer todo en orden. Listo:
- **Taller compartido** de la asociación ya baja el costo de reparar (`js/premium.js` `costoReparar`, se suma al descuento VIP).
- **Verano y pretemporada** (7–31 ene): 3 eventos nuevos, imprevisto del calor, premio sombrilla en la sede (`docs/TEMPORADAS.md`).
- **Decoración de San Valentín** (7–14 feb): `js/tema.js` + CSS `data-tema="sanvalentin"` en `index.html`.
- Pruebas que fallaban por la fecha arregladas: `test_eventos_servidor` (adviento de diciembre) y `pruebas_estrellas` (contrato vencido).
- Textos traducidos a los 10 idiomas.
- **Minijuego Switcher en Vivo** (`js/switcher.js`): cortar cámaras en una jugada de fútbol; 3 rondas con premio al día (1–6 % del pago típico, +1 fama con 5★). En Inicio → Misiones, desde el capítulo 2. Prueba `tests/test_switcher.js`.
- **Temporada 2** (`js/saga2.js`, capítulos 7–10 después de la final): Rumbo al exterior, MegaVisión vuelve (Valeria Escudero), La gran cadena, Productora del continente. Bot: 84 % la termina, mediana 146 días más. Números en `AJ` de `saga2.js`. Prueba `tests/test_temporada2.js`.
- **Parte 3 (v63):** temporadas nuevas Esports (10 abr–1 may), Fiestas de agosto (1–15 ago), Bodas y graduaciones (1–20 sep) y Festival de octubre (1–20 oct), con imprevistos y adornos propios. **Productor del Año** (`server/src/ProductorAnio.php`, `js/productor.js`): cada 4 semanas, lunes a domingo, primera edición 2027-01-04; puntos solo de lo que el servidor valida, tope 100 por día; premios por buzón (1.º 20 créditos + $15.000, 2.º 15 + $10.000, 3.º 10 + $7.500, todos $2.500). Cron nuevo cada 15 min (`bin/productor.php`).
- **Traer jugadores:** cartel con QR para las transmisiones de QF (`cartel_transmision_1920x1080.png`, fondo transparente para vMix/OBS) e imagen de historia (1080x1920), en los archivos del proyecto (carpeta mejoras). La mayoría de instalaciones en inglés parecen robots de revisión de las tiendas (sin versión, se van en la primera pantalla el mismo día). Embudo real: 87 instalaciones → 78 ven la primera pantalla → 29 tocan Clientes → 15 terminan la guía.
- **Banner animado 1080x150 para las transmisiones** (20 dic 2026): `assets/promo/banner/banner_envivo_1080x150.mp4` (22,7 s en bucle, 30 fps): presentación → 5 imágenes del juego → final con QR de iPhone y Android. Se vuelve a generar con `python3 assets/promo/src/banner_transmision.py assets/promo/screens_es assets/promo/icon_512.png <salida> <enlace_app_store> <enlace_google_play>` (necesita `pip install qrcode pillow` y ffmpeg). **Pendiente:** el QR de iPhone apunta a una búsqueda del App Store hasta tener el enlace real de la app (apps.apple.com/app/id...).
- **Falta:** anuncios pagados (decisión y presupuesto de Dimitry).

## Estadísticas: cuánto jugó cada uno y por dónde entra (24 dic 2026) — envivo-v67
- Pedido de Dimitry. Centro de Control → **Analítica** → «Cuánto jugó cada uno»: tiempo por jugador (7, 30 o 90 días), por dónde entra (Google Play, iPhone o Web), veces, días, país y última vez; y un resumen por plataforma.
- **Arreglo:** la app de iPhone se contaba como Web. Ahora sale aparte, y los aparatos viejos se corrigen solos al volver a abrir el juego.
- **Límite:** los eventos se guardan 90 días; el navegador de un celular cuenta como Web.
- **Instalada en el servidor** el 24 dic 2026.

## Imprevistos propios de la Final Continental (21 dic 2026) — envivo-v66
- Pedido de Dimitry («pon esa mejora»). 4 imprevistos nuevos en `js/temporadas.js`: el satélite pierde fuerza (`cont_satelite`, técnico de transmisión), relatos cruzados entre países (`cont_audios`, sonidista), la final se va a penales y los canales quieren cortar (`cont_penales`, productor) y los fotógrafos tapan la copa (`cont_trofeo`, director).
- Salen en la Final Continental de la historia (Temporada 2, capítulo 10) y en la Final Continental de Clubes (13–22 nov, desde 2027). En los 10 idiomas.
- Arreglo: la Final Continental de la historia se dibujaba como rueda de prensa; ahora sale el estadio (`escena: 'final'` en `js/saga2.js`).
- Dificultad medida con el bot (120 partidas): el capítulo 10 tarda lo mismo que antes.
- Prueba: `tests/test_temporada2.js` (salen seguido pero no siempre, se resuelven con las dos opciones, no salen en una final normal).

## Revisión del 21 dic 2026 (monitoreo semanal) — envivo-v65
- **Números:** 89 instalaciones y 7 cuentas en total. Del 17 al 19 dic entraron 1, 6 y 3 jugadores; el 20 y el 21, ninguno (en el servidor solo se ven robots; el juego carga bien). 0 invitaciones, 0 casos de soporte abiertos, 1 error viejo sin importancia.
- **Hallazgo:** los QR ya llevaban `?utm_source=qf_transmision`, pero el juego no guardaba ese dato: no se podía saber si las transmisiones traen gente.
- **Hecho:** `js/analitica.js` manda `fuente` en `app_abierta` (utm_source, o `invitacion` si llega con `?ref=`) y el Centro de Control → Analítica muestra «De dónde llegan los jugadores» (`Analitica::fuentes`): instalaciones, primer evento, volvieron y cuentas por origen. Sirve para cualquier enlace: `juego.tukanec.com/?utm_source=tiktok`, `=facebook`, `=whatsapp`.
- **Límite:** quien escanea y después instala la app de la tienda cuenta aparte. El banner animado lleva a las tiendas, así que sus visitas no se miden aquí.
- **Instalada en el servidor el 21 dic 2026.** **Sigue:** 1) usar el QR en cada transmisión y mirar esa tabla; 2) anuncios pagados (presupuesto de Dimitry).

## Revisión de mejoras (19 dic 2026) — propuesta
- Plan completo: `docs/MEJORAS_2027.md` (datos reales del servidor + 13 mejoras ordenadas).
- Hallazgo principal: hay mucho contenido pero pocos jugadores (86 instalaciones, 6 cuentas, 1–4 jugadores al día). En español el juego engancha; en otros idiomas casi nadie vuelve.
- Arreglo encontrado: la investigación "Taller compartido" de la asociación no tiene efecto (falta conectar `AyudaAsoc.multReparar` en `js/logic.js`).
- Huecos sin evento especial: 7–30 ene, abril–mediados de mayo y 26 jul–23 oct.

## Promo «Invita y gana VIP» (19 dic 2026) — HECHO (falta subirlo al servidor)

## Promo «Invita y gana VIP» (19 dic 2026) — HECHO y en el servidor (PR #7, arreglo PR #8)
- **Qué es:** cada jugador ya tiene su enlace de invitación (código `p…`, en Inicio → Sala → «Invita a tu equipo»). Cuando el amigo invitado crea su cuenta y juega **24 horas acumuladas**, el amigo recibe **VIP 7 días** y quien lo invitó **VIP 30 días**. El VIP del que invita se acumula **hasta 3 meses** (90 días por delante; si ya tiene más, recibe lo que cabe o nada y le llega un aviso).
- **Reglas anti-trampa:** cuenta el tiempo real de juego (analítica `sesion_fin`): cada sesión como mucho 4 h y cada día como mucho 10 h (día en que llega al servidor), así nadie llega a 24 h en menos de 3 días. Hay 60 días desde la invitación para llegar. Valen las mismas reglas de siempre: no el mismo aparato, no aparatos repetidos, máximo 2 invitados por conexión.
- **Ventana emergente:** a todos los jugadores nuevos (partida de día 2 a 60, sin terminar la historia) les sale UNA vez una ventana que explica la promo. Con cuenta: «Invitar por WhatsApp» y «Mis invitados»; sin cuenta: «Crear cuenta gratis».
- **En el juego:** la tarjeta y «Mis invitados» muestran la promo, el avance de cada amigo («VIP: 12/24 h» o «VIP ganado») y el invitado ve «Llevas N de 24 h». El mensaje de WhatsApp anuncia el VIP gratis.
- **Centro de Control** → «Invitar y aliados»: cuántos llegaron a 24 h, columna «Promo VIP» en las últimas invitaciones y botón **Apagar/Encender promo VIP**.
- Avisos del buzón en los 10 idiomas. Versión del juego **`envivo-v59`**.
- Pruebas: `server/tests/pruebas_invitar.php` (126 bien) y `tests/test_invitar.js` (navegador de celular, todo bien).
- Arreglo (PR #8, `envivo-v61`): el aviso del premio diario sale primero y la ventana de la promo espera a que se cierre (`Diario.avisoPendiente`). En pruebas automáticas la ventana no sale sola (solo con `window.__ENVIVO_PROMO_VIP = true`), para no tapar otras pruebas.
- Al 19 dic 2026 había 6 cuentas (3 nuevas en 30 días), 48 instalaciones en 30 días y 0 invitaciones.


## Qué hace cada empleado (24 dic 2026) — envivo-v91
- Pedido de Dimitry: «deberíamos poner qué hace cada uno, una mini descripción, qué es un runner por ejemplo».
- **Hecho:** los 14 puestos tienen una frase corta y sencilla en Mi equipo, Contratar, Capacitar y al armar un evento. Al elegir el puesto que buscas también dice qué hace. El «?» explica más y dice qué pasa si nadie cubre ese puesto.
- No cambia reglas ni costos. 10 idiomas. Los textos están en `rol.<puesto>.uso` (`js/datos.js` y `js/lang/juego/`). Prueba: `tests/test_puestos.js`.
- **Falta:** unir e instalar en el servidor (con el sí de Dimitry). La v90 la usa el PR #36.

## Temática de Fin de Año (24 dic 2026) — envivo-v89
- **Qué es:** del **26 de diciembre al 6 de enero** (Dimitry lo adelantó un día el 25 dic 2026) el juego cambia solo de Navidad a Fin de Año: noche azul y dorada, fuegos artificiales, luces, confeti, el letrero «2027» y el año viejo en la vereda. Desde el 1 de enero el saludo dice «¡Feliz Año 2027!» y salen globos. El 7 de enero vuelve el diseño normal. Se repite cada año.
- Navidad ahora termina el 25 de diciembre. Los eventos especiales de Fin de Año y Reyes no cambian.
- El jugador la puede apagar en Inicio → ⋯. Está en los 10 idiomas.
- Pruebas: `tests/test_tema_fin_anio.js` (celular y computadora simulados, 93 bien). Para verla antes: `juego.tukanec.com/?tema=finanio`.
- **Arreglo de las guirnaldas (reportado por Dimitry):** las luces tapaban el borde de arriba de las pestañas (Mi equipo / Contratar / Capacitar, y las de Clientes y Bodega). Ahora quedan separadas, en Navidad, Fin de Año y San Valentín. La nieve y el confeti pasan por detrás de textos y botones.
- Instalada en el servidor el 24 dic 2026 (v89); el cambio de fecha al 26 va en `envivo-v102`.

## Navidad 2026 (5 dic 2026) — HECHO
- Línea gráfica navideña automática (1 dic – 6 ene), sede con nieve y luces, saludo de fiestas, interruptor para apagarla.
- Eventos nuevos: Concierto navideño, Novena, Misa de Gallo, Desfile navideño, Transmisión de Año Nuevo, Gala de Fin de Año y la temporada Día de Reyes (Cabalgata). 5 imprevistos nuevos.
- Traducido a los 10 idiomas, probado en celular simulado. Detalle en PLAN.md (bitácora 2026-12-05) y docs/TEMPORADAS.md.
- Para actualizar el servidor: `sudo bash /var/www/envivo/server/deploy/actualizar.sh`
- **Falta (ideas para después):** decoración de San Valentín con el mismo sistema de `js/tema.js` (agregar otra ventana de fechas y su CSS).

## País y Ciudad en los datos de la factura (27 nov 2026)
- La página de pago (`Facturacion::htmlPago`, `public/assets/factura.js`) pide **País** (por defecto Ecuador, visible) y **Ciudad**; el comprador los puede cambiar. `Facturacion::datosDePago` los limpia y los guarda en `facturacion_datos_compra` (sin migración: es JSON).
- `PanelVentas::datosVenta` los manda al Panel (`comprador.pais/ciudad`, `factura.pais/ciudad/tipo_id`) y aplica la regla de exterior (`src/Exterior.php`, copia de tufactura): cédula o RUC ecuatoriano válido => con IVA; si no, país distinto de Ecuador => exterior; si no, ciudad/dirección con país extranjero; si no, tipo 08.
- Para el exterior el Panel exige subtotal = total (si no, 422): solo en lo que se le informa al Panel se manda subtotal = total y `exterior: true`. **El cobro, el catálogo y el precio NO cambian.** Google Play y PayPal no cambian (sin datos: consumidor final, País Ecuador).
- **PENDIENTE (decisión de Dimitry): ajuste de precio para extranjeros.** Hoy el extranjero paga el mismo precio con IVA incluido ($4,99) y el Panel lo registra y factura al 0 % por ese total. Falta decidir si el precio publicado «+ IVA» se cobra sin IVA (ej. $4,34 en vez de $4,99) como en los demás programas. No se tocó hasta que él lo decida.
- Pruebas: `server/tests/pruebas_facturacion.php` (sección País y Ciudad) y `pruebas_panel_ventas.php` (venta del exterior contra el Panel de verdad).
