# Renta tu estudio

Pedido de Dimitry (24 dic 2026): rentar nuestro propio estudio, con el equipo que se tiene, para que clientes filmen comerciales, podcasts y eso.

Código: `js/renta_estudio.js` (reglas, pantalla y textos en 10 idiomas). Prueba: `tests/test_renta_estudio.js`.

## Cómo funciona para el jugador

- **Se abre con el Estudio propio** (23 entre personas y equipos). En la oficina, Inicio ya dice cuánto falta.
- **Dónde está:** botón «Renta tu estudio» en Inicio y una franja en Clientes.
- **Pedidos:** podcast, fotos de producto, casting, curso, entrevista, stream, videoclip, comercial y programa web. Hasta 3 a la vez; los mejores llegan con más fama. Duran de 1 a 3 días.
- **Los equipos se eligen solos** y se pueden cambiar. Si falta algo, dice qué y por qué (no lo tienes, poca calidad, gastado, en otra renta, necesita otro más), con botón a la tienda o a la bodega.
- **Paquete básico:** lo más sencillo que cumple, evitando lo que piden tus ofertas. **Completo:** lo mejor que tienes y extras; paga más y deja más estrellas.
- **Lo rentado se queda en el estudio:** no va a eventos ni se vende hasta que el cliente termina. Si hoy ya hiciste un evento, graba desde mañana.
- **Al terminar:** cobras, los equipos se gastan un poco, y con 5 estrellas hay 10 % de propina y a veces +1 de fama. A veces el cliente golpea un equipo y paga la garantía.
- Un set en el Estudio propio, dos en el Centro de producción. Cancelar: no cobras y te dejan 1 estrella.

## Números

Todo está en `AJUSTE` y `TIPOS`. El pago sube con la fama o con lo que ganas por evento (lo que sea mayor, tope 5 veces).
Medido con el bot (60 partidas, día 120): comprando un juego sencillo de cámaras, micrófono y consola solo para el estudio, la caja sube
de $180.600 a $190.800 (6 %) y la historia tarda lo mismo. Rentar los únicos equipos que tienes hace perder eventos: por eso el juego avisa
«Lo pide una de tus ofertas» y aconseja comprar un juego para el estudio.

## Por dentro

- Estado en `s.renta`. Azar propio: no gasta tiradas de `s.seed`. Los intentos en línea (`s.intento`) no lo usan.
- Ganchos nuevos en `js/logic.js`: `equipoOcupado(s, equipo, contrato)` y `cobrosDelDia(s)` (entra dinero antes de revisar la quiebra).
