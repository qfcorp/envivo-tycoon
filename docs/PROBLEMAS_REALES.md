# Problemas de producciones reales

Pedido del dueño (24 dic 2026): que lo que se lleva o no a un evento tenga consecuencias como en la vida real, con casos
sacados de producciones de verdad. Código: `js/problemas_reales.js` · Prueba: `tests/test_problemas_reales.js`.

| Problema (clave) | Cuándo sale | De dónde salió |
|---|---|---|
| Nadie trajo cómo comunicarse (`real_sin_intercom`) | 2 cámaras o más, sin intercom, radios ni unidad móvil | Idea del dueño; productoras que explican en TikTok por qué usan intercom |
| La cámara se mueve estando al aire (`real_al_aire`) | Igual, o después de una mala salida del anterior | Consejo de un productor en Instagram (comentarios del caso de ACC Network): respetar la luz de "al aire" y acordar señas |
| El intercom se queda mudo (`real_intercom_mudo`) | Si llevas intercom | [Buffalo Sabres, marzo 2026](https://www.sportsvideo.org/2026/03/10/svg-rewind-radio-silence-how-the-buffalo-sabres-broadcast-team-produced-a-game-after-losing-comms/): siguieron con celulares y pidieron alargar la pausa |
| El partido sale sin relatores (`real_cabina_muda`) | Deporte transmitido con audio | [TNT Sports Chile, noviembre 2025](https://www.encancha.cl/futbol-chileno/primera-b/2025/11/18/el-motivo-que-dejo-a-tnt-sports-sin-relatores-en-duelo-de-la-liguilla-tambien-afecto-a-chv-y-cnn/): sonido ambiente y el periodista de cancha tomó el micrófono |
| La humedad corta el video inalámbrico (`real_humedad`) | Inalámbrico al aire libre | TikTok de ecoproducciones.cl: les fallaron los transmisores en vivo |
| Chocan micrófonos y video inalámbrico (`real_frecuencias`) | Inalámbrico y micrófonos | [TZ Audio](https://tzaudios.com/blogs/prevent-wireless-microphone-interference-cameras-intercoms-broadcast) |
| Se congela la computadora de la transmisión (`real_pc_congelada`) | Transmisión con encoder | TikTok de Pinnacle Group Arg: "transmisión redundante" |
| El router cambió y los equipos no se ven (`real_router`) | Transmisión, dificultad 2 o más | [The Broadcast Bridge](https://www.thebroadcastbridge.com/content/entry/17826/live-ob-tv-its-a-magic-show?cat_id=2): el módem nuevo cambió las direcciones |
| Adelantaron el evento una hora (`real_hora`) | Dificultad 2 o más, nunca en funeral | La misma nota: movieron la carrera de 11 a 10 y pasaron el inicio grabado |
| La tribuna tiembla (`real_tribuna`) | Deporte y conciertos | [Serie Mundial de 1988](https://soc.org/project/well-do-it-live-the-art-and-craft-of-the-live-operator/): el camarógrafo abrió el plano |
| Nadie pensó en la comida (`real_sin_comer`) | Dificultad 3 o más con 4 personas | [Informe de errores frecuentes de VA361](https://va361.com/wp-content/uploads/Whitepaper-Los-Errores-Mas-Frecuentes-en-Produccion-Audiovisual-para-Eventos-y-Como-Evitarlos.pdf): turnos, comidas y descansos |

De TikTok solo se leyeron los textos de los videos (pidió una verificación al abrirlos); de Instagram, los textos y comentarios.

## Reglas
- Tres se pueden resolver jugando con los mini retos de `js/retos.js`: sin comunicación (memorizar el orden de las cámaras), la cámara al aire (cortar a tiempo) y la tribuna que tiembla (sostener la cámara).
- El reto «El intercom se corta» (`rt_intercom`) ahora solo sale si llevaste intercom.
- Solo en la partida normal, después de los 3 primeros eventos. En duelos, liga y copas no salen: el servidor repite la jugada solo con `js/logic.js`.
- **Radios baratas** (`ic_radios_motorala`, $180, sin fama mínima): evitan el problema de comunicación y sirven de respaldo del intercom. En eventos grandes (dificultad 4 o más) y contratos internacionales se sigue pidiendo intercom de verdad.
- **"Lo que te falta llevar"** (Preparar evento → Equipos): avisa comunicación, internet, energía y lluvia, y dice si ya lo tienes en la bodega.

## Ideas para la próxima tanda
- Un espectador se para frente a la cámara justo en el gol y la grada le reclama (transmisión chilena, Instagram).
- Se pierde toda la señal del estadio ocho minutos (ACC Network, Instagram).
- El partido se detiene porque el VAR se quedó sin la señal de la transmisión (River–Instituto, TNT Sports).
