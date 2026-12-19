# Qué mejorar para que EN VIVO Tycoon siga atractivo (revisión 19 dic 2026)

## 1. Cómo está el juego hoy (datos reales del servidor, 18 dic 2026)

| Medida | Número |
|---|---|
| Instalaciones desde octubre | 86 (oct 6 · nov 63 · dic 17) |
| Cuentas creadas | 6 |
| Jugadores por día (DAU) | entre 0 y 4 |
| Jugadores en el último mes (MAU) | 50 |
| Compras | 1 (Fondo de crecimiento, $19,99, App Store) |
| Errores del juego reportados | 1 (audio en un celular, sin importancia) |

Lo que dicen estos números:

- **En español el juego engancha:** de 14 instalaciones en español, 6 volvieron otro día y 4 siguieron jugando una semana o más.
- **En otros idiomas nadie vuelve:** de 72 instalaciones en inglés, portugués, ruso, francés y turco, solo 1 volvió. Parte puede ser revisores automáticos de las tiendas, pero hay que comprobarlo.
- **El juego ya tiene mucho contenido** (90 equipos, más de 30 tipos de evento, ligas, copa, mercado, pase, sede…). **El problema principal no es que falte contenido, es que falta gente.** Lo nuevo rinde más si primero llegan jugadores.

## 2. Mejoras ordenadas por prioridad

### A. Que llegue gente (lo más importante)

1. **Anunciar el juego en las transmisiones de QF Producciones.** Un cartel o código QR de "Juega EN VIVO Tycoon" en los vivos de fútbol. Público perfecto y sin costo. (Esfuerzo: muy bajo.)
2. **Campaña pequeña solo en español** (Ecuador y Latinoamérica), en Google o TikTok, con $3–5 al día durante 2 semanas, para medir cuánto cuesta cada jugador que vuelve. La guía ya está en `EN VIVO Tycoon - ideas y guia Google Ads.md`. (Esfuerzo: bajo.)
3. **Revisar la entrada en inglés:** jugar las primeras 10 minutos en inglés en un celular simulado y ver dónde se pierde la gente (pasos de la guía por idioma en `analitica_embudo`). (Esfuerzo: bajo.)
4. **Terminar lo pendiente de lanzamiento** que depende de Dimitry: servidor de Discord, correo de soporte, Google Play en producción (si todavía está en prueba). Lista completa en `PLAN.md`, sección "Pendiente para salir".

### B. Que los jugadores no se vayan

5. **Llenar los huecos del calendario de eventos.** Hoy hay semanas sin nada especial:
   - **7 al 30 de enero** (después de Reyes no hay nada hasta Carnaval). Propuesta: "Verano en la Costa" (conciertos y playas) o "Pretemporada de fútbol".
   - **Abril a mediados de mayo**. Propuesta: "Graduaciones" o "Debate electoral".
   - **26 de julio al 23 de octubre (3 meses).** Propuesta: "Fiestas patrias" (agosto), "Temporada de bodas" (septiembre), "Festival de música" (octubre).
   Son eventos reales que una productora transmite, y cada uno trae clientes, imprevistos y decoración propios.
6. **Decoración de San Valentín** (pendiente desde Navidad, en `BLOC_DE_NOTAS.md`). Tiene que estar lista antes del **7 de febrero**.
7. **Historia después de la final** ("Temporada 2"). Hoy la historia termina cerca del día 210 y después solo queda el modo libre. Propuesta: capítulos 7 a 10, la productora sale al exterior y MegaVisión vuelve con dueño nuevo.

### C. Contenido nuevo divertido (ya estaba planeado y no se hizo)

8. **Minijuego "Switcher en Vivo":** el jugador corta entre cámaras en tiempo real durante una jugada (gol, penal, festejo) y gana puntos si elige bien. Es lo más divertido que se puede sumar, porque es lo que hace un productor de verdad.
9. **Productor del Año:** premio cada 4 semanas para el mejor del servidor (ya está escrito en `docs/DISCORD.md`).
10. **Copas internacionales servidor contra servidor** (cuando haya más jugadores; con 6 cuentas todavía no tiene sentido).

### D. Arreglos técnicos encontrados

11. **"Taller compartido" no hace nada:** la investigación de asociación promete "−% en el costo de reparar", pero esa regla nunca se conectó en `js/logic.js` (no se usa `AyudaAsoc.multReparar`). Los jugadores gastan puntos por nada. Hay que conectarlo.
12. **Pruebas que fallan según la fecha** (`test_eventos_servidor`, `pruebas_eventos_servidor`, `pruebas_estrellas`): arreglarlas para que pasen cualquier día.
13. **Decisión pendiente de Dimitry:** precio para compradores del exterior (cobrar sin IVA o igual). Ver `BLOC_DE_NOTAS.md`.

## 3. Avance

Dimitry eligió hacer todo en este orden (19 dic 2026).

- [x] 11 · Taller compartido conectado (v58)
- [x] 12 · Pruebas que fallaban según la fecha (v58)
- [x] 5 · Evento de enero: "Verano y pretemporada" (v58)
- [x] 6 · Decoración de San Valentín (v58)
- [x] 8 · Minijuego Switcher en Vivo (v62)
- [x] 7 · Historia Temporada 2 (capítulos 7 a 10) (v62)
- [x] 5 · Resto del calendario (abril–mayo, julio–octubre) y 9 · Productor del Año (v63)
- [x] 1 · Cartel con QR para las transmisiones e imagen para historias (en la carpeta mejoras del proyecto)
- [x] 3 · Revisar la entrada en inglés: casi todo son robots de revisión de las tiendas, no gente que se va
- [ ] 2 · Campaña pequeña de anuncios (necesita presupuesto de Dimitry)

## 4. Orden recomendado

| Cuándo | Qué |
|---|---|
| Esta semana | 11 (arreglo), 12 (pruebas), 5 (evento de enero) y 6 (San Valentín) |
| Enero | 1, 2 y 3 (gente) + 8 (Switcher en Vivo) |
| Febrero–marzo | 7 (Temporada 2), resto del calendario (5) y 9 (Productor del Año) |
| Cuando haya +100 jugadores activos | 10 (copas internacionales) |
