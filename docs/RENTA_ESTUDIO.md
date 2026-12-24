# Tu estudio (juego paralelo)

Pedido de Dimitry (24 dic 2026): que el estudio tenga equipos propios (iluminación, cámaras, grúas, pantalla verde, pantallas LED), que no sean los ya comprados para eventos, y que sea como un juego paralelo: empezar con podcasts y crecer hasta que las grandes cadenas hagan ahí su noticiero. Reemplaza la primera versión (envivo-v76), que rentaba los equipos de los eventos.

Código: `js/renta_estudio.js` (reglas, pantalla y textos en 10 idiomas). Prueba: `tests/test_renta_estudio.js`.

## Cómo funciona para el jugador

- **Se abre con la Oficina** (15 entre personas y equipos) y ya trae cámara, micrófono y luz: el primer podcast se graba sin comprar nada.
- **Dónde está:** botón «Tu estudio» en Inicio y una franja en Clientes.
- **Equipos solo del estudio:** 9 líneas (cámaras, luces, sonido, escenografía, pantalla verde, pantallas LED, sala de control, teleprompter y grúas), 37 mejoras. No van a eventos, no ocupan bodega y no se gastan. El dibujo del estudio cambia con cada mejora.
- **5 etapas:** Rincón de podcast, Estudio de contenido, Estudio comercial, Estudio de televisión y Casa de noticieros. Se sube con las estrellas que dejan los clientes (15, 50, 110 y 200); los clientes de etapas anteriores suman menos, así crecer depende de los equipos. Cada etapa trae clientes más grandes, deja comprar mejores equipos y da más sets (1, 1, 2, 2 y 3 grabaciones a la vez).
- **14 grabaciones:** podcast, fotos, casting, curso, entrevista, stream, videoclip, comercial, programa de entrevistas, el clima, concursos, noticiero local, noticiero de una gran cadena y especial de elecciones.
- **El fondo:** el cliente dice cómo lo quiere y tú eliges pared, escenografía, pantalla verde o pantalla LED. Acertar da más estrellas; equivocarse, menos estrellas y 15 % menos de pago.
- **Problemas de estudio:** a veces algo falla en plena grabación. Se resuelve con un mini reto (un intento; perfecto da premio y una estrella), con un técnico que cobra, o se deja así (una estrella menos). Si pasas el día sin atenderlo, el cliente lo nota.
- **No quita tiempo a tus eventos:** los clientes graban aunque ese día hayas salido a un evento. Lo único compartido es el dinero.

## De dónde salieron las ideas

Vistos el 24 dic 2026 en TikTok («detrás de cámaras noticiero estudio», «estudio pantalla verde podcast») e Instagram (#tvstudio): estudios con mesa curva, pared LED, parrilla de luces, cámaras con teleprompter, grúas, cabinas de dirección y sets de podcast hechos con pantalla verde. Problemas reales y dónde se explican:

- Sombras y arrugas en la pantalla verde: https://www.videomaker.com/article/c13/18075-green-screen-lighting-mistakes-and-how-to-fix-them/
- Rayas (moiré) al grabar una pantalla LED: https://www.redsharknews.com/10-reasons-why-your-virtual-production-failed-the-biggest-mistakes-broadcasters-make
- Pantallas LED que ensucian los micrófonos inalámbricos: https://tzaudios.com/blogs/prevent-wireless-microphone-interference-cameras-intercoms-broadcast
- Intercom mudo: https://www.sportsvideo.org/2026/03/10/svg-rewind-radio-silence-how-the-buffalo-sabres-broadcast-team-produced-a-game-after-losing-comms/

## Números

Todo está en `AJUSTE`, `ETAPAS`, `LINEAS` y `TIPOS`. Con el bot (24 partidas, 150 días): llega a la etapa 4 cerca del día 60 y a la 5 entre los días 90 y 120, gasta unos $145.000 en equipos y al día 150 ya ganó entre $143.000 y $156.000. O sea: la caja baja mientras invierte y el estudio recupera lo gastado cerca del día 150.

## Por dentro

- Estado en `s.renta` (`v: 2`). Una partida de la v76 conserva lo ganado, las opiniones (cuentan como estrellas para la etapa) y la renta en curso, que paga lo acordado; sus equipos quedan libres.
- Los equipos del estudio **no** están en `Game.CATALOG`, así que no se mezclan con los que salen cada 15 días para eventos.
- Azar propio: no gasta tiradas de `s.seed`. Los intentos en línea (`s.intento`) no lo usan.
- Gancho `cobrosDelDia(s)` en `js/logic.js` (entra dinero antes de revisar la quiebra). `alNuevoDia(s, viaje)`: en los días de viaje internacional no salen problemas, porque el jugador no puede atenderlos. El gancho `equipoOcupado` de la v76 se quitó.
