# Temporadas: eventos especiales por fecha

Pedido del dueño (23 oct 2026): "el juego nunca debe simplemente terminar". Las temporadas traen eventos especiales
en fechas reales (Halloween, Navidad, Pase del Niño, Fin de año, Día de Reyes, San Valentín, Semana Santa y Carnaval). Funcionan
durante la historia y también en el modo libre, después del día ~105.

Código: `js/temporadas.js`, con los textos en `js/datos.js` (TEXTOS `temp.*`, `ev.tmp_*`, `inc.tmp_*`), en `js/lang/juego/*.js`
y en `js/lang/*.js` (pantalla). Pruebas: `tests/test_temporadas.js`.

## Cómo funciona

- **La fecha la pone la pantalla, nunca la lógica.** `ui.js` llama a `Temporadas.setFecha(isoFecha, S)` al cargar,
  al empezar una partida y cada vez que pasa el día. Usa la fecha del celular, o `?fecha=AAAA-MM-DD` en la URL para
  demos. La fecha queda en la partida (`s.temporada.fecha`), y la lógica solo mira ese valor. Con la misma semilla y la misma fecha,
  la partida sale igual. Las fechas se calculan con aritmética: no hay `Date`, `Date.now` ni `Math.random`.
- **Con una temporada activa** llega una oferta especial cada `cada` días de juego, hasta `max` ofertas por temporada.
  Las ofertas especiales nunca son disputadas. Si las ofertas están llenas, la oferta especial reemplaza a la oferta
  normal que vence primero. Cuando la temporada termina, sus ofertas se retiran.
- **Eventos especiales:** son grandes y difíciles, pagan más (`pago`) y tienen requisitos especiales (`req`: cámaras, dron,
  grúa). Cada requisito suma +3 a la calidad si se cumple y resta −8 si falta, y sale en "Ver cómo se calcula". También tienen
  imprevistos propios (luces del árbol, frío, cuenta regresiva, humo de los fuegos, multitud, espuma, niebla, anillos)
  y un dibujo encima de la escena (nieve y árbol, fuegos, corazones, calabazas, estrellas, velas, confeti).
- **Meta de la temporada:** cubre `meta.n` eventos especiales. El premio se entrega **una sola vez** por temporada y año
  (`s.temporada.prog['navidad-2026'].premio`). Trae dinero, fama, un trofeo (`s.temporada.trofeos`) y un adorno
  para la sede (`s.temporada.cosmeticos`), que `Art.hq()` dibuja.
- **Inicio:** con una temporada activa se ve una tarjeta con la cuenta regresiva, el avance y los premios. Sin temporada,
  se ve un aviso ("Próximo evento especial: Navidad en N días"). El botón "Trofeos de temporada" (en modo libre o con
  trofeos) abre la lista de trofeos y el calendario.
- **Intentos en línea** (duelos, desafío, liga, festival): no aplican extensiones (`s.intento`), así el servidor
  repite el intento igual.

## Cómo agregar una temporada

Todo está en un solo arreglo, `TEMPORADAS`, en `js/temporadas.js`:

```js
{ key: 'dia_madre', icon: '💐', desde: '05-03', hasta: '05-10',      // o calcular: (año) => ({ desde: 'MM-DD', hasta: 'MM-DD' })
  overlay: 'corazones', pago: 1.4, cada: 2, max: 5,
  meta: { n: 2 }, premios: { dinero: 2000, fama: 3, cosmetico: 'corazones' },
  eventos: {
    tmp_serenata_madre: { icon: '💐', escena: 'concierto', posDe: 'concierto', cams: [3, 4], audio: true, stream: 1, outdoor: 0.3,
      diff: 4, pay: [1800, 3800], clients: ['...'], crew: 'director 1/1, camarografo 3/4, sonidista 1/1, tecnico_transmision 1/1',
      positions: [['foh', 'tribuna'], ['abierta', 'fija'], ['foso', 'hombro']], req: [{ t: 'cams', n: 3 }, { t: 'grua' }] },
  } },
```

1. Agrega los textos en `js/datos.js` TEXTOS: `temp.<key>.nombre`, `temp.<key>.premio` y `temp.<key>.trofeo`, y
   `ev.<tipo>` por cada evento. Tradúcelos en `js/lang/juego/<idioma>.js`. `tests/test_traduccion_juego.js` avisa si falta alguno.
2. `escena` es la escena base de `art.js`. `posDe` reutiliza los nombres de las posiciones de cámara de otro evento.
   `overlay` y `cosmetico` usan los dibujos que ya existen en `art.js` (`overlayTemporada` y `cosmeticosSede`). Para uno
   nuevo, agrega su caso ahí.
3. Para un imprevisto propio, usa `imprevisto('tmp_x', { when: deTemp('dia_madre'), rol: 'productor', q: [bien, mal, aguantar] })`
   y sus textos `inc.tmp_x.t/.o0/.o1/.r0/.r1/.r2`.
4. Agrega la fecha a `tests/test_temporadas.js`.

## Temporadas desde el servidor (más adelante)

Las temporadas son datos, así que el servidor podría mandarlas en JSON, por ejemplo en `/api/estado`. Cada una tendría
la forma de arriba, con `desde`/`hasta` en lugar de `calcular`, plantillas `crew` como texto y los textos ya traducidos
(`nombre`, `premio`, `trofeo` y `def.nombre` de cada evento por idioma). Al recibirla, la pantalla haría `Temporadas.TEMPORADAS.push(def)`
y llamaría a `Game.registrarTipoEvento(tipo, def)` por cada evento: un tipo nuevo nunca pisa un evento del juego base, y su
`def.nombre` se usa cuando no hay clave en TEXTOS. Los imprevistos y dibujos se elegirían de los que ya existen. Como la fecha
y el progreso viven en la partida, la temporada sigue siendo determinista. Los duelos y desafíos no se ven afectados,
porque los intentos en línea nunca aplican extensiones.

## Tema navideño de la pantalla (diciembre 2026)

Aparte de las temporadas de la partida, `js/tema.js` cambia la **línea gráfica** del 1 al 26 de diciembre (hasta el 6 de enero en la versión original):
pone `<html data-tema="navidad">` y todo el CSS navideño vive bajo `html[data-tema="navidad"]` en `index.html`.
La sede navideña la dibujan `js/hub.js` (`navHub`, Inicio) y `js/art.js` (`navidadSede`, `Art.hq`); los dos usan
`Art.temaNavidad()` (en Node se puede forzar con `Art.temaNavidad(true)`). Para demos: `?tema=navidad`, `?tema=normal`
o `?fecha=AAAA-MM-DD`. El jugador lo apaga en Inicio → ⋯ Más (`localStorage envivo_tema = 'normal'`).
Para otra fecha se agrega su ventana en `cual()` de `js/tema.js` y su bloque de CSS con otro valor de `data-tema`.

**Fin de Año (desde dic. 2026):** del 27 de diciembre al 6 de enero `js/tema.js` pone `data-tema="finanio"`: noche azul y
dorada, destello de fuegos en vez del punto "en vivo", luces doradas y confeti. Sede propia (`finAnioSede` en `js/art.js`, la usan
`Art.hq` y `js/hub.js`): fuegos artificiales, luces, el año que llega en dorado y el "año viejo" (monigote); desde el 1 de enero,
globos. El saludo es "¡Feliz Fin de Año!" y desde el 1 de enero "¡Feliz Año 2027!" (el año sale solo; textos `tema.fa_*`).
Se repite cada año sin tocar nada. Demo: `?tema=finanio` o `?fecha=2026-12-28`. Prueba: `tests/test_tema_fin_anio.js`.
Es solo la decoración: los eventos especiales de Fin de año (26 dic – 1 ene) y Reyes (2 – 6 ene) siguen igual.
Si la app queda abierta y cambia la fecha, el tema se actualiza al volver a ella.

**San Valentín (desde feb. 2027):** del 7 al 14 de febrero `js/tema.js` pone `data-tema="sanvalentin"`: paleta rosada,
corazón que late en vez del punto "en vivo", luces rosadas, corazones que suben y saludo "¡Feliz San Valentín!"
(textos `tema.sv_*` en `js/lang/*.js`). La sede no cambia (solo Navidad y Fin de Año tienen sede propia). Demo: `?tema=sanvalentin`.

## Verano y pretemporada (7 al 31 de enero, desde 2027)

Llena el hueco entre Reyes y Carnaval: noche de presentación del club en su estadio, festival de verano en la playa y
amistoso internacional de pretemporada. Imprevistos: calor que recalienta el encoder (`tmp_calor`), aguacero
(`evs_lluvia`) y bengalas de la hinchada (`evs_bengalas`). Premio (3 eventos): $3.500, +4 de fama, Trofeo Sol de Verano
y una sombrilla de playa en la sede (`sombrilla` en `Art.cosmeticosSede`). Solo en la partida (no es evento del servidor).

## Esports, fiestas de agosto, bodas y festival de octubre (desde 2027)

Cuatro temporadas locales para llenar semanas que estaban vacías (solo en la partida, no son eventos del servidor;
clientes con nombres inventados). Se agregan en `js/temporadas.js` justo antes de "Fechas sin reloj".

| Clave | Fechas | Eventos | Imprevisto propio | Premio (3 eventos) | Decoración de la sede |
|---|---|---|---|---|---|
| `esports` | 10 abr – 1 may | final de torneo en la arena, maratón de streamer (`irl`), copa de colegios (fácil) | `tmp_lag_torneo` | $3.000, +4 fama, Trofeo Control de Oro | `gamer` (silla y control de neón) |
| `fiestas_agosto` | 1 – 15 ago | desfile cívico, concierto de fundación, concurso de bandas | `tmp_banda_tarde` | $3.000, +4 fama, Trofeo Ciudad en Fiesta | `guirnalda` (banderas amarillo-azul-rojo) |
| `bodas` | 1 – 20 sep | boda grande, graduación de instituto, quince años | `tmp_brindis_micro` | $3.000, +4 fama, Trofeo Anillo de Plata | `arco_flores` |
| `festival_octubre` | 1 – 20 oct | festival multiescenario (dificultad 5: dron + grúa), sesión acústica, aniversario de radio | `tmp_cambio_tarima` | $4.000, +5 fama, Trofeo Guitarra de Cristal | `guitarra` |

- Los imprevistos ya existentes que también salen aquí: `tmp_calor` y `tmp_humo` (fiestas), `tmp_multitud` (fiestas y festival),
  `tmp_anillo` (bodas), `tmp_red` (esports y festival).
- Esports se cruza con Semana Santa cuando la Pascua cae tarde (2028: Pascua el 16 de abril); el motor permite temporadas
  solapadas y salen las dos tarjetas.
- No cubren el 10 de junio ni el 10 de noviembre: muchas pruebas usan esas fechas como "día sin temporada".
- Pruebas: `tests/test_temporadas.js` (bloque "Esports, fiestas de agosto, bodas y festival de octubre").

## Imprevistos de la Final Continental (v66)

`cont_satelite`, `cont_audios`, `cont_penales` y `cont_trofeo` salen en `saga2_continental` (Temporada 2, capítulo 10) y en la
temporada `final_continental` (13 – 22 nov). Tienen peso 9 y castigos suaves: así salen seguido sin alargar el capítulo 10 (medido con el bot, 120 partidas): ver `enContinental` en `js/temporadas.js`.
