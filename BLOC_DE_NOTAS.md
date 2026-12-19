## Mejoras 2027 — parte 1 HECHA (19 dic 2026, envivo-v58)
Dimitry eligió hacer todo en orden. Parte 1 lista:
- **Taller compartido** de la asociación ya baja el costo de reparar (`js/premium.js` `costoReparar`, se suma al descuento VIP).
- **Verano y pretemporada** (7–31 ene): 3 eventos nuevos, imprevisto del calor, premio sombrilla en la sede (`docs/TEMPORADAS.md`).
- **Decoración de San Valentín** (7–14 feb): `js/tema.js` + CSS `data-tema="sanvalentin"` en `index.html`.
- Pruebas que fallaban por la fecha arregladas: `test_eventos_servidor` (adviento de diciembre) y `pruebas_estrellas` (contrato vencido).
- Textos traducidos a los 10 idiomas.
- **Falta:** minijuego Switcher en Vivo · Historia Temporada 2 (cap. 7–10) · resto del calendario (abril–mayo, julio–octubre) · Productor del Año.

## Revisión de mejoras (19 dic 2026) — propuesta
- Plan completo: `docs/MEJORAS_2027.md` (datos reales del servidor + 13 mejoras ordenadas).
- Hallazgo principal: hay mucho contenido pero pocos jugadores (86 instalaciones, 6 cuentas, 1–4 jugadores al día). En español el juego engancha; en otros idiomas casi nadie vuelve.
- Arreglo encontrado: la investigación "Taller compartido" de la asociación no tiene efecto (falta conectar `AyudaAsoc.multReparar` en `js/logic.js`).
- Huecos sin evento especial: 7–30 ene, abril–mediados de mayo y 26 jul–23 oct.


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
