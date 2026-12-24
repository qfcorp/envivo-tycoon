# Equipos nuevos cada 15 días

Pedido de Dimitry (24 dic 2026): cada 15 días salen equipos nuevos, unos normales (dinero del juego) y otros exclusivos que solo se consiguen con diamantes (créditos 💎).

## Calendario (sale solo, no hay que instalar nada en cada fecha)

| Llega | Normales (dinero · fama) | Solo con 💎 (Edición Platino) |
|---|---|---|
| 27 dic 2026 | GoPra HÉROE 14 ($520 · 4), vMax Títulos Pro ($2.900 · 12) | Robótica 4K AW-UE160 (500) |
| 11 ene 2027 | DGI Ozmo Bolsillo 4 ($620 · 4, se gasta un tercio menos que la 3), Hollyband Solidkom SE ($950 · 4) | Cámara aérea por cables (900) |
| 26 ene 2027 | Kanon Cine-Servo 18-80 ($3.900 · 28), Hollyband Marte 450 ($900 · 12) | Steadikam Volante (350) |
| 10 feb 2027 | Zony FZ9 Cine ($7.400 · 28), Manfrotti 608 Nitro ($1.500 · 12) | Central solar 5 kWh (300) |
| 25 feb 2027 | DGI Micro 5 Pro ($1.900 · 28), Kilovista P5 5G ($3.800 · 28) | Dron DGI Relámpago FPV (550) |
| 12 mar 2027 | Marchall CV568 POV ($1.300 · 12), APZ Smart 2200 ($1.400 · 12) | Sprinto OB 4K (1.100) |

La siguiente entrega sería el **27 mar 2027**: hay que cargar equipos nuevos antes de esa fecha.

## Cómo funciona

- Cada equipo lleva `sale: 'AAAA-MM-DD'`. Antes de esa fecha no se ve ni se compra; después se queda para siempre en la tienda.
- Durante 15 días salen juntos en **Bodega → Tienda → Nuevos**, con la etiqueta «Nuevo» y la fecha de la próxima entrega. En Inicio hay una franja hasta que el jugador entra a verlos (desde el día 3 de su partida).
- Normales: `js/datos.js` (CATALOGO). Solo con créditos: `js/premium.js` (`soloCred: true`) y `server/src/Catalogo.php` (PREMIUM con `'sale'`, EQUIPOS y MERCADO_PRECIO_MAX = 3 veces su costo).
- El servidor decide si un equipo con créditos ya se vende, con la hora de Ecuador (`Catalogo::enVenta`). Los normales usan la fecha del celular, como las temporadas.
- Regla de equilibrio: ningún equipo nuevo supera la calidad máxima que ya había en su categoría.

## Agregar otra entrega

1. Equipos normales en CATALOGO y sus textos `item.<clave>.nombre/.desc/.uso` en `js/datos.js`.
2. El exclusivo en `js/premium.js` y en los tres lugares de `server/src/Catalogo.php`; también en `EQUIPOS_SERVIDOR` de `server/src/Festival.php` y `SRV_CAT` de `js/festival.js`.
3. Traducciones en `js/lang/juego/*.js`.
4. `php server/bin/catalogo_juego.php`, subir la versión y `node tools/build_single.js`.
5. `node tests/test_equipos_nuevos.js`, que revisa el calendario y que cliente y servidor coincidan.
