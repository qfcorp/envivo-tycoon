# Productor del Año (integración)

Premio por servidor, cada 4 semanas (edición de lunes a domingo, hora de Ecuador).
Primera edición: 2027-01-04 (ajuste `pda_epoca`, debe ser lunes). Se enciende en Centro de Control > Productor.

- Puntos: se calculan al vuelo con datos que el servidor ya validó (`pase_xp`, `duelos` ganados, `gp_aportes`). No hay ruta nueva que escriba puntos.
- Tope de 100 puntos por día. Para participar: 15 puntos. Para el podio: 40.
- Premios por buzón (ref `pda:<edición>`): 1.º 20 créditos + $15.000 + trofeo oro; 2.º 15 + $10.000 plata; 3.º 10 + $7.500 bronce; todos los que participan: $2.500 + 2 baterías.
- Cierre: perezoso en `estado()` y por cron `bin/productor.php` (cada 15 min). Es idempotente (`pda_ediciones` es el candado).
- API: `GET /api/productor`, `POST /api/productor/visto`. Errores: `productor_edicion`, `productor_en_curso`.
- Pruebas: `server/tests/pruebas_productor.php`, `tests/test_productor.js`.
