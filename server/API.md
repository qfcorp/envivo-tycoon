# API del servidor de EN VIVO Tycoon

Mismo dominio que el juego (`https://juego.tukanec.com`). Todo es JSON. La sesión va en una cookie
`envivo_s` (HttpOnly, Secure, SameSite=Lax). Toda petición POST de la API debe traer la cabecera
`X-Envivo: 1` (protección CSRF simple junto con SameSite); si falta → 403.
Errores: `{ "ok": false, "error": "texto para el jugador" }` con código HTTP 4xx/5xx.

## Estado del jugador
`GET /api/estado` →
```json
{
  "ok": true,
  "logueado": true,
  "jugador": { "id": 7, "email": "a@b.com", "nombre": "Dimitry" },
  "creditos": 250,
  "vip_hasta": "2026-11-22T10:00:00-05:00",   // null si nunca compró
  "vip_activo": true,
  "vip_bono_hoy": false,                        // true si ya reclamó el bono VIP de hoy
  "inicio_comprado": false,
  "entregas": [ { "id": 31, "tipo": "item", "item": "dron4k", "cantidad": 1, "creado": "..." } ],
  "tienda": {
    "productos": [ { "id": "creditos_250", "nombre": "...", "detalle": "...", "precio": 1.99, "creditos": 250, "una_vez": false } ],
    "premium":   [ { "id": "dron4k", "nombre": "...", "detalle": "...", "creditos": 450 } ]
  },
  "plux": { "disponible": true, "ambiente": "sandbox" },
  "paypal": { "disponible": true, "ambiente": "sandbox", "minimo": 4.99 }   // solo web (nunca en la app de Google Play)
}
```
Sin sesión: `logueado:false`, `creditos:0`, `entregas:[]`, el resto igual (la tienda siempre viene).

`entregas` = TODAS las entregas del jugador (historial). El juego aplica cada `id` una sola vez y guarda
los ids aplicados dentro de su partida (`s.premium.aplicadas`).

### Tipos de entrega
| tipo | item | cantidad | Qué hace el juego |
|---|---|---|---|
| `item` | clave de equipo (`cam_pro`, `dron4k`, `grua`, `unidad_movil`, `generador`) | 1 | Agrega el equipo a la bodega |
| `consumible` | `cable` / `battery` | n | Suma repuestos |
| `personal` | rol (`cam`, `dir`, `audio`, `stream`) | habilidad (3 o 4) | Contrata gratis a una persona con esa habilidad |
| `dinero` | `-` | monto | Suma dinero del juego |
| `reparar_todo` | `-` | 1 | Repara todos los equipos al 100% |

## Cuenta
- `POST /api/registro` `{ "email", "nombre", "clave", "acepta_terminos": true, "edad_16": true }` → mismo JSON que `/api/estado` (ya con sesión).
  Sin `acepta_terminos: true` → 400 `terminos_requeridos`; sin `edad_16: true` → 400 `edad_requerida` (16 años o más). Ver `INTEGRAR_CUENTA.md`.
  Clave mínimo 8 caracteres. Email único.
- `POST /api/entrar` `{ "email", "clave" }` → estado. Límite de intentos por IP y por email.
- `POST /api/salir` → `{ "ok": true }`
- `POST /api/cuenta/clave` `{ "actual", "nueva", "idioma"? }` (requiere sesión) → `{ "ok": true, "mensaje", "sesiones_cerradas": n }`.
  Cambia la contraseña con la sesión abierta: mismas reglas y hash que el registro (8–200 caracteres, bcrypt). Cierra las
  DEMÁS sesiones del jugador (la de este aparato sigue), anula los enlaces de recuperación pendientes, limpia el bloqueo por
  claves equivocadas de `/api/entrar`, anota `clave_cambiada` en la auditoría (`clave_cambio_fallido` si la actual es mala)
  y manda el correo "tu contraseña cambió" (plantilla `clave_cambiada`, idioma de `idioma` o de `Accept-Language`).
  Errores: 401 `sesion_requerida` · 400 `clave_actual_falta` · 400 `clave_incorrecta` (la actual no es) · 400 `clave_corta`
  (`min`) / `clave_larga` · 400 `clave_igual` (la nueva es la misma) · 429 `limite_intentos` (10 intentos por cuenta y 30 por
  conexión cada 10 minutos) · 403 `cuenta_baneada` / `cuenta_borrada`. El juego: Inicio → ⋯ Más / Tu sede → tarjeta "Tu cuenta".

## Partida en la nube (requiere sesión) — con versión y un solo dispositivo activo (`src/Partidas.php`)
Una partida por cuenta. Cada guardado sube `rev` en 1. `dispositivo` es un código al azar de la pestaña (8–64 de
`A-Z a-z 0-9 - _`; el juego crea uno nuevo cada vez que se abre). Solo el dispositivo activo de la cuenta puede guardar:
así una pestaña vieja (la computadora que quedó abierta mientras se jugaba en el celular) nunca pisa avance más nuevo.
`nube` / meta = `{ "hay": bool, "rev": n, "actualizado": "ISO"|null, "guardo": "<dispositivo>"|null, "activo": { "dispositivo", "desde": "ISO" }|null }`
(+ `"eres_activo": bool` si se pidió con `dispositivo`).
- `GET /api/partida` → `{ "ok": true, "datos": "<texto JSON>" | null, ...meta }`
- `GET /api/partida/meta?dispositivo=<código>` → `{ "ok": true, ...meta, "eres_activo" }` (sin los datos; el juego la mira al
  volver a la pestaña, al volver internet y cada minuto mientras se ve).
- `POST /api/partida/activar` `{ "base": n, "dispositivo" }` → `{ "ok": true, ...meta }`: este dispositivo pasa a ser el activo
  (al abrir el juego o al elegir "Usar la partida más nueva"). Solo si `base` = `rev` de la nube; si no → 409 `partida_desactualizada`.
- **Versión del juego**: `POST /api/partida` y `POST /api/partida/activar` piden la cabecera `X-EnVivo-Version` (la `VERSION`
  de `sw.js`, ej. `envivo-v47`; la manda `js/api.js`) ≥ `Partidas::MIN_CLIENTE` (`ENVIVO_MIN_CLIENTE` en config.env; `no` la
  apaga). Más vieja, no válida o sin la cabecera → 426 `cliente_viejo` ("Hay una versión nueva del juego. Se va a
  actualizar.", con `minima`). Leer la partida (`GET`) no la pide. Sin sesión → 401 primero.
- `POST /api/partida` `{ "datos": "<texto JSON>", "base": n, "dispositivo", "tomar"?: true, "nueva"?: true }` (máx. 300 KB) → `{ "ok": true, "actualizado": "ISO", "rev": n+1 }`
  - **Avance primero** (se compara `stats.events`, luego `day`, luego `chapter`; un dato que falta no cuenta):
    - Menos avance que la de la nube → SIEMPRE 409 `partida_retroceso` (ni con `tomar`; no hay forma de forzarlo desde el
      juego), con `nube` (meta), `actual` (la de la nube: `dia`, `fama`, `dinero`, `eventos`, `capitulo`, `actualizado`) y
      `nueva` (la de aquí, igual con `actualizado: null`). El juego debe cargar la de la nube. Volver atrás solo se puede
      desde el Centro de Control ("Restaurar esta").
    - MÁS avance → se guarda aunque `base` esté vieja o haya otro dispositivo activo (se jugó sin internet); este dispositivo
      pasa a ser el activo y la que se pisó queda en el historial con motivo `otro_avance`. Excepción: justo después de
      restaurar desde el panel (`guardo` = `panel_restaurar`) rigen `base` y dispositivo hasta que un aparato la cargue.
    - Mismo avance (o no se puede comparar) → las reglas de abajo.
    - Excepción: `"nueva": true` (después de la quiebra el juego reinicia en el día 1) se acepta con menos avance SOLO si la
      de la nube tiene `gameOver: true`, y con las reglas normales de `base` y dispositivo; la terminada queda en el historial
      con motivo `nueva`. Si la de la nube no terminó en quiebra → 409 `partida_retroceso` como siempre.
  - `base` ≠ `rev` de la nube (otro dispositivo guardó) → 409 `partida_desactualizada` con `nube` (no se guarda nada).
  - Hay otro dispositivo activo → 409 `otro_dispositivo` con `nube`, salvo `"tomar": true` (el jugador eligió quedarse con la
    partida de este aparato después de ver las dos; igual exige `base` al día).
  - `base` o `dispositivo` no válidos → 400 `partida_invalida`.
  - Juego viejo (sin `base`, en la caché de algún celular): se acepta solo mientras la cuenta nunca usó el juego con versión
    (la partida no tiene `dispositivo` y no hay activo); si no → 409 `partida_desactualizada` (y queda anotado en el registro
    de PHP como "EN VIVO partida: juego viejo sin versión rechazado"). Aceptarlo siempre volvería a abrir el error.
- **Historial** (`src/migraciones/partidas_historial.sql`, sin cambios para el juego): antes de cada guardado que pasa, en la
  misma transacción, la versión anterior se copia a `partidas_historial` con `motivo` `guardado`, `tomar` (la pisó un
  guardado con `"tomar": true`), `retroceso` (la nueva tiene menos `rep`) `otro_avance` (la pisó otro aparato con más
  avance y versión vieja) o `nueva` (terminó en quiebra y se empezó otra). Se conservan por jugador las últimas
  30, la más nueva de cada día de los últimos 60 días y las especiales (`tomar`, `retroceso`, `otro_avance`, `antes_de_restaurar`) por 90 días
  (máx. 100); lo demás se poda en la misma transacción. Borrar la cuenta borra también el historial.
- **Restaurar** (solo el Centro de Control, ficha del jugador → "Partidas guardadas (historial)" → "Restaurar esta",
  `Partidas::restaurar`): la versión elegida pasa a ser la partida con `rev` = actual + 1 y `dispositivo` = `panel_restaurar`
  (la actual va antes al historial con motivo `antes_de_restaurar`), se borra `partida_activa` y queda en la auditoría
  (`partida_restaurar`). Cada aparato ve `rev` > su `base` y sigue el flujo normal de "partida más nueva"; ninguno puede pisarla.

## Gastar créditos (requiere sesión)
`POST /api/gastar` `{ "item": "dron4k" }` → `{ "ok": true, "creditos": 120, "entrega": { ...entrega creada... } }`
Sin créditos suficientes → 402 con error.

## Bono VIP diario (requiere sesión y VIP activo)
`POST /api/vip/bono` → `{ "ok": true, "creditos": 260, "entrega": { "tipo": "dinero", "cantidad": 150, ... }, "entregas": [ ... ] }`
Una vez por día (zona America/Guayaquil). Crece con el nivel VIP (`Vip::PASE`): VIP 1–2 $150 + 10 créditos + 1 cable;
VIP 3–4 $250 + 10 + 2 cables + 1 batería; VIP 5–6 $400 + 15 + 2 + 2; VIP 7–8 $600 + 15 + 3 + 3; VIP 9–10 $800 + 20 + 4 + 4 +
todo el equipo al 100 %. `entrega` es la del dinero; `entregas` trae todas.

## Comprar con dinero real (requiere sesión)
1. `POST /api/orden` `{ "producto": "creditos_700" }` → `{ "ok": true, "url": "/pago.php?o=<token>" }`
   (el paquete de inicio solo se puede comprar una vez; si Plux no está configurado → 503).
2. El juego abre esa `url` (misma pestaña). La página muestra el producto, el valor fijo con IVA y el
   formulario de tarjeta. La tarjeta se cifra en el navegador (igual que TuPass) y va a
   `POST /api/plux/pago`.
3. Si el banco pide validación 3DS vuelve a `GET /api/plux/3ds` (sin parámetros propios).
4. Al aprobarse: se entregan los créditos / el paquete / el VIP y se redirige a `/?compra=ok`.
   Si falla vuelve a la página de pago con el mensaje.

### Con PayPal (solo en la web; src/PayPal.php, docs/PAYPAL.md)
1. `POST /api/orden` `{ "producto": "creditos_700", "metodo": "paypal" }` → la misma respuesta (compra con canal `web_paypal`).
   Sin llaves de PayPal → 503 `paypal_no_disponible`; producto de menos de `paypal.minimo` (PAYPAL_MINIMO, $4,99) → 409 `paypal_minimo`.
2. `pago.php?o=<token>` muestra el producto, los datos de la factura y «Pagar con PayPal» → `POST /api/paypal/crear`
   `{ "o": "<token>", "factura": { "modo": "consumidor_final" | "otro", ... } }` → `{ "ok": true, "url": "<PayPal>" }`.
3. PayPal vuelve a `GET /api/paypal/volver?token=<orden>`: el servidor CAPTURA, revisa COMPLETED, USD, valor y `custom_id`
   (`EV-<compra>`) y entrega → `/?compra=ok`. Cancelar en PayPal → `GET /api/paypal/cancelado` → pago.php.
4. `POST /api/paypal/webhook` (firmado; lo revisa la API verify-webhook-signature): PAYMENT.CAPTURE.COMPLETED entrega lo que
   quedó pendiente; REFUNDED (total), REVERSED y CUSTOMER.DISPUTE.CREATED revierten la compra (como un reembolso de Plux).

## Catálogo inicial (precios finales con IVA 15 % incluido; editable en `server/src/Catalogo.php`)
| id | Qué es | Precio |
|---|---|---|
| `creditos_250` | 250 créditos | $1,99 |
| `creditos_700` | 700 créditos (+40 % extra) | $4,99 |
| `creditos_1500` | 1.500 créditos (+50 % extra) | $9,99 |
| `creditos_3200` | 3.200 créditos (+60 % extra) | $19,99 |
| `inicio` | Paquete de inicio (una sola vez): cámara profesional, 5 cables, 3 baterías, técnico de streaming nivel 3 y 200 créditos | $2,99 |
| `vip30` | Pase VIP 30 días (no se renueva solo): bono diario de $150 + 10 créditos, reparaciones 30 % más baratas, 1 oferta extra al día, distintivo VIP | $4,99 |

Exclusivos con créditos (nombres de js/datos.js; costo editable en el Centro de Control):
| id | Qué es | Créditos |
|---|---|---|
| `generador` | Kummins 22 kVA diésel insonorizado | 250 |
| `kit_reparacion` | Kit de reparación total (todo al 100 %) | 60 |
| `caja_chica` | $1.000 para tu productora | 120 |
| `estrella` | Camarógrafo estrella nivel 4 (gratis, sin pago inicial) | 300 |
| `dron4k` | DGI Inspira 3X Cine (dron) Exclusivo | 450 |
| `grua` | Grúa telescópica de 12 m con cabeza remota | 650 |
| `unidad_movil` | Sprinto OB equipada (4 a 6 cámaras) | 900 |
| `vip_cam8k`, `vip_switcher`, `vip_satelital` | Equipos VIP (se canjean con el Pase VIP activo; después funcionan siempre) | 800, 1000, 700 |
| `ex_*` (14) | Edición Exclusiva: un equipo top por categoría (lentes, soportes, repeticiones, gráficos, monitor, audio, micrófonos, intercom, encoder, internet, video inalámbrico, fibra, lluvia, maletas). Ver MONETIZACION.md §5 | 100 a 950 |

---

# Agregados (lo de arriba sigue valiendo; esto se SUMA)

## Errores: campo `codigo`
Todo error trae además `"codigo"`: un texto fijo para el juego (el `error` es para mostrar y puede cambiar).
`{ "ok": false, "error": "Tu cuenta está suspendida…", "codigo": "cuenta_suspendida" }`.

**App de iPhone** (User-Agent con `TukanIOS`, o cabecera `X-EnVivo-Canal: ios` que manda el juego cuando se abrió con `?origen=ios`; regla de Apple 3.1.1): `/api/orden`, `/api/plux/pago`, `/api/paypal/crear`, `/api/tukanpagos/crear` y
`/api/google/verificar` responden `403 {"ok": false, "error": "Esta opción no está disponible en esta app.", "codigo": "no_disponible_ios"}`, y
`/pago.php` responde 403 (también con `?origen=ios`). Lo que se paga con créditos o dinero del juego no cambia. Los avisos de los bancos (webhooks) no se tocan.
La app de iPhone NUEVA (con el puente nativo del App Store) compra con **`/api/apple/verificar`**, que SÍ se permite con TukanIOS (ver abajo y `docs/IPHONE_APP_STORE.md`).
**Códigos en el iPhone** (revisión de Apple 2.1, 30-nov-2026): con TukanIOS o `X-EnVivo-Canal: ios`, `/api/buzon/canjear` y `/api/aliados/codigo`
también responden `403 no_disponible_ios`, y `/api/registro` ignora el código de creador (`creador` y `?ref=CREADOR`; la invitación de un amigo por
enlace sí cuenta). El buzón (`/api/buzon`, reclamar, borrar) sigue igual. En la web y en Android los códigos siguen igual.
Si no hay uno propio, sale del código HTTP (`sesion_requerida` 401, `sin_creditos` 402, `prohibido` 403, `no_encontrado` 404,
`conflicto` 409, `limite_intentos` 429, `no_disponible` 503…). Propios, por ejemplo: `producto_inactivo`, `mantenimiento`,
`cuenta_suspendida`, `cuenta_baneada`, `email_en_uso`, `credenciales_invalidas`, `compra_ajena`, `pago_en_proceso`,
`ya_reclamado`, `google_pendiente`, `google_otra_cuenta`. nginx
responde `429` en JSON (`ok:false`, `error`, `Retry-After: 60`) si una IP abusa de `POST /api/entrar`, `/api/registro`,
`/api/plux/pago` o `/api/chat`.

## `/api/estado`: campos nuevos
Los devuelven también `registro`, `entrar`, `cuenta/transferir/confirmar`, `google/verificar` y `apple/verificar`.
| campo | qué es | detalle en |
|---|---|---|
| `inventario`, `mercado`, `creditos_retenidos` | equipos del servidor y mercado; créditos de ventas aún retenidos (7 días) | `MERCADO.md` |
| `servidor`, `asociacion`, `perfil` | servidor, asociación, alias/fama/sanción del chat | `SOCIAL.md` |
| `tarjeta_hasta`, `tarjeta_activa`, `tarjeta_reclamada_hoy` | Tarjeta mensual (20 créditos por día por 30 días) | abajo |
| `cuenta_estado`, `aviso` | `activo` / `suspendido` / `baneado` y el mensaje para el jugador (con el correo de soporte) | abajo |
| `soporte_sin_leer`, `compras_recientes` | respuestas de soporte sin leer; compras para elegir en un caso | `SOPORTE.md` |
| `transferencia` | transferencia de cuenta en curso o `null` | abajo |
| `anuncio`, `mantenimiento` | anuncio del sistema `{id, texto, tipo, hasta}` o `null`; `{activo, mensaje}` | Centro de Control |
| `duelos`, `desafio` | `{rating, liga, restantes, tiene_equipo, defensas_nuevas, en_curso}` y `{dia, modificador, nombre, icono, restantes, jugado_hoy, pases_prensa}`; `null` sin sesión | `INTEGRAR_DUELOS_DESAFIO.md` |
| `discord_vinculado`, `discord_invitacion` | bot de Discord | `INTEGRAR_DISCORD.md` |
| `universo` | `{id, nombre}` del universo del servidor del jugador (`null` sin sesión). Con sesión, `/api/estado` además anota el día jugado (`actividad_diaria`) | `COPAS.md` §1, `INTEGRAR_UNIVERSOS.md` |
| `aviso_fusion` | `null`, o el aviso de que su servidor se unió a otro (14 días, hasta cerrarlo con `/api/servidor/aviso-visto`) | `INTEGRAR_FUSIONES.md` |
| `vip_nivel`, `regalos_pendientes` | nivel VIP para siempre (0..10; distinto de `vip_activo` del Pase VIP de 30 días) y cofres de asociación por abrir. `0` sin sesión o sin el módulo | `INTEGRAR_VIP.md` |
| `pase` | `{temporada: {numero, nombre, icono, fin} \| null, nivel, premium, por_reclamar}` del Pase de Temporada; `null` sin sesión o sin el módulo | `INTEGRAR_PASE.md` |
| `sede_oficial` | `{nivel, bono}` (nivel oficial y bono de competencia 0..6); `null` sin sesión o sin el módulo | `INTEGRAR_SEDE_OFICIAL.md` |
| `terminos` | `{version, aceptados, aceptado_en, edad_minima: 16}`; `null` sin sesión. Con `aceptados: false` el juego pide aceptar una vez antes del chat, mercado y modos en línea | `INTEGRAR_CUENTA.md` |
| `apple_cuenta` | UUID v5 estable del jugador (`null` sin sesión): la app de iPhone lo pasa como `appAccountToken` al comprar en el App Store; el servidor revisa que la compra traiga el de esta cuenta | `docs/IPHONE_APP_STORE.md` |

Las 4 claves de monetización salen SIEMPRE (lo arma `Cuentas::estado`, así llegan en `/api/estado` y en todas las respuestas
con el estado completo); un módulo que falla nunca rompe `/api/estado`.

`creditos` es el saldo real (`creditos - deuda`): puede ser NEGATIVO después de un reembolso o contracargo.
`tienda.premium[]` trae `tipo` (`equipo`, `vip`, `consumo`, `refuerzo`) y `vip`; un exclusivo apagado en el Centro de
Control no sale, y su costo puede cambiar desde ahí (siempre usar el `creditos` que manda el servidor).

## Endpoints nuevos (todos POST con `X-Envivo: 1`, salvo que diga GET)
| ruta | cuerpo | respuesta |
|---|---|---|
| `/api/tarjeta/reclamar` | — | `{creditos, recibidos: 20, tarjeta_reclamada_hoy: true}`; 403 `tarjeta_requerida`, 409 `ya_reclamado` |
| `/api/cuenta/clave` | `{actual, nueva}` | `{ok, mensaje, sesiones_cerradas}`; cambia la contraseña con sesión y cierra las otras sesiones (ver «Cuenta» arriba) |
| `/api/cuenta/borrar` | `{confirmar: "BORRAR", clave}` | `{borrada: true}`; anonimiza la cuenta, conserva las compras (SRI). Página pública: `/borrar-cuenta.html` |
| `/api/cuenta/terminos` | `{acepta_terminos: true, edad_16: true}` (GET: solo consulta) | `{terminos: {version, aceptados, aceptado_en, edad_minima}}`; 400 `terminos_requeridos` / `edad_requerida`. Sin aceptar, `POST /api/chat` → 403 `terminos_pendientes` |
| `/api/cuenta/transferir/iniciar` | `{email_nuevo}` | crea la orden de `transferencia_cuenta` ($9,99) para pagar con `/pago.php` |
| `/api/cuenta/transferir/confirmar` | `{email, codigo, clave, nombre}` | el nuevo dueño entra con sesión (estado completo) |
| `/api/cuenta/transferir/cancelar` | — | cancela la pendiente |
| `/api/google/verificar` | `{producto, purchaseToken, orderId?}` | `{nueva, compra:{id, producto, estado, canal}}` + estado. `orderId` opcional (TWA): se toma de Google; un token se acepta una sola vez (409 si es de otra cuenta). Ver `GOOGLE_PLAY.md` |
| `/api/apple/verificar` | `{producto, jws}` (`jws` = transacción firmada de StoreKit 2; `producto` = id del catálogo, sin «envivo.») | `{nueva, estado_compra: 'entregado'\|'ya_entregado', compra:{id, producto, estado, canal:'apple'}}` + estado. Con sesión; la app de iPhone SÍ puede llamarla. Idempotente por transactionId y originalTransactionId. Errores: 402 `apple_invalida` / `apple_ambiente`, 409 `apple_no_coincide` / `apple_otra_cuenta` (ya entregada a otra cuenta) / `apple_cuenta_distinta` (comprada con otra cuenta abierta: la app no la termina) / `apple_revocada` / `apple_revertido` / `apple_ya_comprado`, 404 `no_existe`, 503 `apple_no_disponible`. Ver `docs/IPHONE_APP_STORE.md` |
| `/api/apple/notificacion` | App Store Server Notifications V2 `{signedPayload}` (sin sesión ni `X-Envivo`: lo manda Apple) | `{ok, resultado}`; `REFUND`/`REVOKE` revierten la compra como un reembolso. 400 si la firma no es de Apple |
| `/api/mercado/*`, `/api/perfil`, `/api/asociaciones/*`, `/api/chat*` | | `MERCADO.md`, `SOCIAL.md` |
| `/api/soporte` (GET y POST), `/api/soporte/responder`, `/api/soporte/leido`, GET `/api/soporte/contacto` | | `SOPORTE.md` (solo dentro del juego y por correo) |
| `/api/discord/codigo`, `/api/discord/desvincular` | — | `INTEGRAR_DISCORD.md` |
| GET `/api/festival`, `/api/festival/intento/iniciar`, `/api/festival/intento/enviar`, `/api/festival/pases/comprar` | | `INTEGRAR_FESTIVAL.md` |
| `/api/liga`, `/api/liga/tomar`, `/abandonar`, `/descartar`, `/intento`, `/completar`, `/tienda` | | `INTEGRAR_LIGA.md` |
| `/api/duelos*`, `/api/desafio*` | | `INTEGRAR_DUELOS_DESAFIO.md` |
| GET `/api/copa`, `/api/copa/equipo`, `/api/copa/intento/iniciar`, `/api/copa/intento/enviar` | | `COPAS.md` §2, `INTEGRAR_COPAS.md` |
| GET `/api/servidor/opciones`, `/api/servidor/trasladar`, `/api/servidor/aviso-visto` | | `COPAS.md` §3, `INTEGRAR_FUSIONES.md` |
| GET `/api/vip`, `/api/vip/regalo/reclamar {id}`, `/api/vip/mensual`, GET `/api/mecenas`, `/api/vip/ajustes {anonimo?, ocultar_mecenas?}` | | `INTEGRAR_VIP.md` |
| GET `/api/pase`, `/api/pase/reclamar {nivel, pista, temporada?}`, `/api/pase/reclamar_todo`, `/api/pase/saltar {niveles}` | | `INTEGRAR_PASE.md` |
| GET `/api/sede`, `/api/sede/mejorar`, `/subir`, `/cofre`, `/acelerar`, `/ayudar`, GET `/ayudas`, `/migrar` | | `INTEGRAR_SEDE_OFICIAL.md` |
| GET `/api/estrellas`, `/api/estrellas/contratar`, `/api/estrellas/asignar`, `/api/pase_copa/comprar` | | `INTEGRAR_ESTRELLAS.md` |

Las rutas de monetización solo responden si su módulo está instalado (si no, 404 como cualquier ruta que no existe).

## Black Friday: VIP 30 días gratis para las primeras 100 cuentas (`src/BlackFriday.php`, `src/BlackFridayApi.php`)
Promo `black_friday_2026`. Por defecto del **27/11/2026 00:00 al 30/11/2026 23:59:59** (America/Guayaquil), cupo **100**,
palabra **`BLACKFRIDAY`**, máximo **3** cuentas por conexión. Todo se cambia en el Centro de Control → **Buzón y códigos** →
bloque «Black Friday» (ajustes `bf_activa`, `bf_desde`, `bf_hasta`, `bf_cupo`, `bf_codigo`, `bf_ip_max`; auditoría `promo_black_friday`).

| ruta | cuerpo | respuesta |
|---|---|---|
| GET `/api/promo/black_friday` | — (sin sesión también) | `{ok, promo, fase: 'apagada'\|'pronto'\|'activa'\|'agotada'\|'terminada', activa, desde, hasta, ahora, cupo, reclamados, quedan, dias: 30, reclamado}`; `reclamado` es `null` sin sesión; con sesión `true/false` (+ `reclamado_en`, `vip_hasta` si ya lo tiene). Nunca dice la palabra ni quién reclamó. `Cache-Control: public, max-age=15` sin sesión, `private, max-age=15` con sesión |
| `/api/promo/black_friday/reclamar` | `{instalacion?: 32 hex}` (sesión y `X-Envivo: 1`) | lo mismo que el GET + `{nuevo: true, vip_antes}`. 401 `sesion_requerida`; 409 `promo_apagada` / `promo_pronto` (`fecha`) / `promo_ya_reclamada` / `promo_dispositivo` / `promo_conexion`; 410 `promo_terminada` / `promo_agotada` (`cupo`); 429 `limite_intentos` (10 por cuenta y 40 por conexión en 10 min); 403 `cuenta_*` |
| `/api/buzon/canjear` con la palabra | `{codigo: "BLACKFRIDAY", instalacion?, canal?}` | mismo cupo y mismas reglas (canal `codigo`, o `web` desde `/canjear.html`): `{ok, codigo, mensaje (aviso del buzón), promo: {…como reclamar}, sin_leer, por_reclamar}`; no cuenta como código equivocado |

- **Entrega:** `Monedero::sumarVip($jugador, 30)`, lo mismo que comprar `vip30` (todas las ventajas del Pase VIP); si ya tenía VIP se suman
  30 días a su vencimiento. No es una compra: no crea fila en `compras`, no sube el nivel VIP, no cuenta como ingreso, nada al azar y
  nada que se cambie por dinero. Deja un aviso sin premios en el buzón (`ref` `promo:black_friday_2026`) y una línea de auditoría
  `promo_black_friday_reclamo`.
- **Una vez por cuenta, por instalación y tope por conexión:** tabla `promo_reclamos` (`migraciones/promo.sql`) con
  `UNIQUE (promo, jugador_id)` y `UNIQUE (promo, instalacion)`; el cupo se cuenta dentro de `Db::tx` (BEGIN IMMEDIATE), así nunca
  pasa de `bf_cupo` aunque lleguen muchas peticiones a la vez. Subir el cupo después de agotarse la vuelve a abrir; no se puede bajar
  de lo ya reclamado.
- **Juego:** `js/black_friday.js` pone una franja arriba de Inicio solo con fase `activa` o `agotada` (contador cada minuto).

## Regreso del jugador y avisos por etapa (`src/Regreso.php`, `src/RegresoApi.php`, `server/INTEGRAR_REGRESO.md`)
| ruta | cuerpo | respuesta |
|---|---|---|
| GET\|POST `/api/regreso` | `{zona?: 'America/Guayaquil'}` (sesión; POST con `X-Envivo: 1`) | `{ok, ausencia: null \| {id, dias, nivel: 7\|14\|30, regalo: {nivel, creditos, entregas: [{tipo, item, cantidad, nombre}]}, ventaja: {dias: 3, pago_pct: 25, xp_mult: 2}, oferta: bool, reclamable: true}, ventaja: null \| {id, hasta, hasta_ms, pago_pct, xp_mult}, oferta: null \| {producto, nombre, detalle, precio, creditos, entregas, vence}}`. Guarda la zona (para no avisar de noche en la hora del jugador) y la señal de vida. 401 `sesion_requerida`, 403 `cabecera_requerida` |
| POST `/api/regreso/reclamar` | `{id}` (sesión y `X-Envivo: 1`) | lo mismo + `{entregas, creditos_recibidos, regalo, creditos}`. Créditos al Monedero (motivo `regreso`, ref `regreso:<id>`); dinero / repuestos / reparar como entregas (origen `regreso:<id>`, las aplica el juego con `/api/estado`). Una vez por ausencia. 404 `regreso_no_disponible`, 409 `regreso_ya_reclamado` / `regreso_apagado`, 400 `datos_invalidos`, 403 `cuenta_*` |
| GET `/api/regreso/baja?t=<32 hex>` | — (enlace del correo, sin sesión) | página HTML con un botón (no da de baja sola: los revisores de enlaces no la activan). 404 si el código no existe |
| POST `/api/regreso/baja` | `t=<32 hex>` (formulario, sin `X-Envivo`) | página «Listo»: no más correos de regreso para esa cuenta (auditoría `regreso_baja_correo`) |

- **Ofertas** `regreso_s` ($0.99, nunca pagó o compraba < $3), `regreso_m` ($4.99, < $8), `regreso_l` ($9.99): tipo `oferta`,
  `oferta_regreso: true` (no salen en la tienda general). `Compras::exigirComprable` → `Regreso::exigirOferta` (409 `oferta_no_disponible`
  si no es la suya, venció a las 72 h o ya la compró); el gancho `compra_aprobada` la marca usada.
- **Push** (categorías `etapa` y `regreso` → interruptor `premio`; `cierre` → `duelo`): máximo `Push::TOPE_REGRESO` (2) al día y silencio
  de 22:00 a 08:00 en la zona del jugador. El recordatorio viejo de `Push` a los 3/7/14 días no sale si Regreso lo cubre.
## Tus primeros 7 días: ruta de novato y oferta de novato (`src/RutaNovato.php`, `src/RutaNovatoApi.php`)
Solo cuentas **nuevas**: la ruta dura **14 días** desde su inicio (`jugadores.creado`, o hasta 3 días antes si la partida empezó
sin cuenta: `POST /api/novato/empezar`). Se abre **un día por día real** (calendario de America/Guayaquil, 1 día de tolerancia por
la zona del celular); los días anteriores se reclaman cuando quieras. Se apaga con el ajuste `novato_activa = 0`.
Tablas `novato_jugadores` y `novato_reclamos` (`migraciones/ruta_novato.sql`, `UNIQUE (jugador_id, clave)`).

| ruta | cuerpo | respuesta |
|---|---|---|
| GET `/api/novato` | — (sesión) | `{ok, activa, elegible, inicio, inicio_t, ahora_t, dia, dias: 7, ventana: 14, reclamados: ['d1',…,'final'], final, premios, premio_final, oferta: {producto: 'oferta_novato', disponible, hasta, hasta_t, comprada, precio, creditos, entregas}}` |
| `/api/novato/empezar` | `{inicio: segundos Unix}` | lo mismo que el GET. Solo la primera vez y sin premios reclamados; nunca más de 3 días antes de crear la cuenta |
| `/api/novato/reclamar` | `{clave: 'd1'…'d7' \| 'final', ya_local?: bool}` | `{ok, clave, premio, ya_local, creditos_dados, entregas, creditos, estado}`. 400 `falta_clave` / `novato_clave`; 409 `novato_bloqueado` (`dia`) / `novato_incompleto` (`hechos`) / `novato_terminado` / `ya_reclamado`; 429 `limite_intentos`; 403 `cuenta_*` |

- **Premios fijos** (`RutaNovato::PREMIOS`, la misma tabla que `js/novato.js`): por día dinero del juego y repuestos (los suma el
  juego) y créditos los días 3, 5 y 7 (10, 15 y 25). **Premio grande** (`final`, solo con los 7 días reclamados en el servidor):
  50 créditos, $5.000 del juego y un **camarógrafo internacional** de habilidad 4 (entrega `personal_intl`, nivel `semi_senior`,
  sin ventaja en Duelos), aviso en el buzón (`ref novato:final`) y auditoría `novato_final`. Con `ya_local` (el juego ya lo dio
  sin cuenta) solo van los créditos. Créditos con motivo `novato` y ref `novato:<clave>`.
- **Oferta de novato** `oferta_novato` ($0,99, una sola vez, tipo `oferta` con entregas fijas: 200 créditos, $3.000, 5 cables y
  3 baterías): solo las primeras **72 horas** desde el inicio (`RutaNovato::exigirOferta` desde `Compras::exigirComprable`: 409
  `oferta_no_disponible`). No sale en la lista general de la tienda (`Catalogo::tienda`), solo en la hoja de la ruta.
- **Analítica**: el juego manda `novato_dia {dia, accion: inicio|completo|reclamado|final, dia_real, cuenta}`; el Centro de
  Control → Analítica muestra la tabla «Tus primeros 7 días» (`RutaNovato::resumen`).

## Monetización (server/MONETIZACION.md)
- **Ganchos** (`src/Ganchos.php`): `Compras::aprobar` emite `compra_aprobada {compra_id, jugador_id, producto, monto_usd,
  canal: 'plux'|'paypal'|'google'}` (dentro de su transacción, cada oyente en un SAVEPOINT; no se emite si no se entregó nada: producto
  desconocido o "una sola vez" pagado dos veces); `Compras::revertir` emite `compra_revertida {compra_id, jugador_id, motivo:
  'reembolso'|'contracargo', detalle, producto}`; `Monedero::mover` emite `creditos_gastados {jugador_id, cantidad, motivo, ref}`
  en cada débito que no es reversión, ajuste del Centro de Control ni cuenta borrada. Un oyente que falla nunca rompe la compra
  (queda un aviso `gancho_fallo`). Los módulos se registran en `src/arranque.php` (una línea cada uno, solo si están).
- **Techo de ventaja pagada** (`Ventajas::bono`, +12 por defecto): Copa = puntos de preparación (calidad + bono + estrellas extra)
  y `bono` por equipo en cada cruce (lo suma `server/eventos/batalla.js` a la calidad ya validada, 0..12, recortado con
  `Estrellas::bonoFinal`); Duelos = bono del retador y del fantasma fijado al retar (`bono_mio`/`bono_rival` en cada duelo cerrado).
  Liga, Festival y Desafío: sin bono.
- **Copa: intentos por día** = 10 + Pase de Copa (+5) + VIP 3/6/9 (+1 cada uno), nunca más de 18 (`intentos_max`; 429 `limite_dia` con `max`).
- **Pase de temporada / Sede oficial**: cada intento validado de Liga, Festival, Copa, Duelos y Desafío suma XP
  (`Pase::sumarXp`) y materiales (`SedeOficial::premioIntento`), idempotente por intento.

**Pases de Prensa: UN solo saldo.** Los que da el Desafío del Día y los del Mega Festival (diarios, VIP, misiones, compra)
son el mismo saldo: libro `festival_pases` (idempotente por `ref`, tope 10; lo que pase del tope no se suma).
`Desafio::pases/sumarPases/gastarPases` escriben ahí; `desafio.pases_prensa` y el `pases` del festival dan lo mismo.

## Catálogo actual (reemplaza la tabla de arriba; se puede cambiar precio/créditos/activo en el Centro de Control)
`creditos_250` $1,99 · `creditos_700` $4,99 · `creditos_1500` $9,99 · `creditos_3200` $19,99 · `bienvenida` $0,99 (una vez:
150 créditos + camarógrafo senior por 3 eventos + 3 cables) · `inicio` $2,99 (una vez) · `tarjeta_mensual` $4,99 (30 días,
20 créditos/día; otra compra suma días) · `vip30` $9,99 · `transferencia_cuenta` $9,99 (no sale en la tienda).
Monetización (los mismos ids en Google Play; cada uno lleva `modulo` y queda apagado y oculto mientras su módulo no esté):
`pase_premium` $4,99, `pase_premium_plus` $9,99 y `pase_semanal` $1,49 (pase de temporada y Mini Pase Semanal; pantalla propia, no salen en la lista general) ·
`pack_obra_s` $1,99 / `pack_obra_m` $4,99 / `pack_obra_l` $9,99 (Sede oficial: aceleradores de obra + materiales, contenido
fijo) · `pase_copa` $2,99 (+5 eventos de preparación por día en la copa de esa semana; también por 300 créditos en
`/api/pase_copa/comprar`; pantalla propia) · ofertas escalonadas del VIP `oferta_vip_s` $1,99, `oferta_vip_m` $4,99,
`oferta_vip_l` $9,99, `oferta_campeon` $4,99, `oferta_sede_5` $4,99, `oferta_sede_10` $9,99 (contenido fijo, solo en la ficha
VIP de quien la desbloqueó, con tope). El personal estrella (`estrella_copa`) es solo por créditos (`/api/estrellas/contratar`).
Las ofertas por tiempo (`oferta: {bono_pct, fin, creditos_extra}`) suman % de créditos; lo pagado con oferta se entrega
aunque la oferta termine. Refuerzos y equipos VIP: `MERCADO.md` y `Catalogo::PREMIUM`. Roles, equipos y tipos de evento que revisa el servidor
(Festival, Liga) salen de `js/datos.js` en `src/CatalogoJuego.php` (generado con `php server/bin/catalogo_juego.php`).

## Reembolsos, contracargos y abuso
Un reembolso o contracargo (Centro de Control, o anulación en Google Play) quita lo que dio la compra (créditos, aunque el
saldo quede negativo; equipos que todavía tenga; días de VIP o tarjeta), sigue el rastro en el mercado (lo retenido al
vendedor no se libera) y suspende la cuenta. Se BANEA con cualquier contracargo o con 2 reembolsos en 180 días (ajustes
`abuso_contracargo_banea`, `abuso_reembolsos`, `abuso_dias`). El mensaje (`aviso`) trae el correo de soporte.

## Pago con tarjeta (cambios de seguridad, auditoría A-02 / A-03)
Cada respuesta 3DS se usa una sola vez, debe ser de la misma transacción y por el mismo monto. Un pago en curso queda
"procesando": un segundo `POST /api/plux/pago` de la misma orden responde 409 `pago_en_proceso` sin volver a llamar a Plux.

## Centro de Control
`/admin.php` redirige (302) a `/control/` (formulario de entrada, TOTP opcional, lista de IPs; ver
`docs/INTEGRAR_CONTROL.md`). `/control/` usa solo métodos del servidor, que auditan en la tabla `auditoria`:
`Catalogo::guardarAjuste / restaurarAjuste / crearOferta / terminarOferta` (y `premium()` lee los ajustes),
`Monedero::ajusteManual` (motivo obligatorio, máx. 100.000 por vez, tope diario `ENVIVO_CONTROL_TOPE_CREDITOS`, 20.000 si
está vacío, 0 = sin tope), `Chat::moderarMensaje / palabra / sancionar(..., $quien) / levantar(..., $quien)`,
`Soporte::guardarRespuesta / borrarRespuesta / plantilla`, `Ajustes::guardar`, `Compras::revertir`,
`Cuentas::cambiarEstado`, `Mercado::moderar`, `Transferencias::cancelar`, `Google::revisarAnuladas / avisosPendientes`.
