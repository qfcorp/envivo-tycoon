# Crear el Discord de EN VIVO Tycoon: camino corto (unos 15 minutos)

Tú haces 4 cosas. El programa hace lo demás: canales, roles, reglas, filtros, mensajes, ícono, invitación y la conexión con el juego.
Las guías largas (`DISCORD_CREAR_SERVIDOR.md`, `DISCORD.md`, `DISCORD_BOT.md`) quedan solo como consulta.

> 🔒 **El token del bot es una contraseña.** Se pega solo en el paso 3, en la ventana del servidor. Nunca en un chat, una captura ni GitHub.

## Paso 1. Crear el servidor (1 minuto, celular o PC)

1. Abre Discord con tu cuenta. En la columna izquierda toca **+** → **Crear mi propio servidor** → **Para un club o una comunidad**.
2. Pega este nombre y toca **Crear**:
   ```
   EN VIVO Tycoon · Oficial
   ```

## Paso 2. Crear el bot y copiar su token (5 minutos, mejor en la PC)

1. Entra a <https://discord.com/developers/applications> con la misma cuenta.
2. Toca **New Application**, pega este nombre, acepta los términos y toca **Create**:
   ```
   EN VIVO Bot
   ```
3. En la izquierda toca **Installation**. En **Install Link** elige **None** y toca **Save Changes**.
4. En la izquierda toca **Bot**. Apaga **Public Bot** y toca **Save Changes**.
5. Ahí mismo toca **Reset Token** → **Yes, do it!** → **Copy**. Discord lo muestra una sola vez; si lo pierdes, repite este punto.

## Paso 3. Correr el programa (5 minutos)

1. Entra al servidor del juego con **PuTTY** (PC) o **Termius** (celular).
2. Copia y pega esta línea y presiona Enter:
   ```
   sudo bash /var/www/envivo/discord/instalar.sh
   ```
3. Cuando lo pida, pega el token y presiona Enter. **No se ve nada al pegarlo: es normal.** (En PuTTY se pega con clic derecho.)
4. Va a salir un enlace. Ábrelo en el navegador, elige **EN VIVO Tycoon · Oficial** y toca **Autorizar**. No cierres la otra ventana: sigue sola.
5. **Verás:** `✅ ¡Discord listo y conectado al juego!` y tu enlace de invitación.

Si algo falla, el mensaje dice qué hacer. Corre la misma línea otra vez: sigue donde quedó y no repite nada.
Si ya hiciste el paso 4, enciende **Administrador** otra vez antes de correrla y apágalo al terminar.

## Paso 4. Quitarle el poder total al bot (1 minuto)

En Discord, en la PC: nombre del servidor → **Ajustes del servidor** → **Roles** → **EN VIVO Bot** → **Permisos** → apaga **Administrador**,
revisa que **Gestionar roles** esté encendido (sin eso el bot no puede dar roles) y guarda.

## Probar que funciona

1. En el juego recargado, en **Inicio**, debe salir el botón **Únete a nuestro Discord**.
2. En el juego: **Tienda** → **Tu cuenta** → **Vincular Discord**. Copia el código.
3. En Discord, en **🔗┃vincular-cuenta**, escribe `/vincular` y pega el código. El bot te da tus roles.

## Por qué empieza pequeño

El diseño completo tiene 45 canales. Con pocos jugadores se verían vacíos, así que arranca con 22 (4 son solo para el equipo), en español e inglés.
Crea también un rol por cada servidor que existe en el juego (hoy 12, de Quito a Latacunga). Cuando haya movimiento (unas 100 personas), esta línea abre los demás sin borrar nada:
```
sudo bash /var/www/envivo/discord/instalar.sh --completo
```
Para correrla hay que encender **Administrador** otra vez en el rol del bot y apagarlo al terminar.

## Detalles a mano (cuando quieras)

- Borra el canal `#general` y el de voz `General` que Discord crea al inicio.
- Que acepten las reglas antes de escribir: `docs/DISCORD_CREAR_SERVIDOR.md`, Parte 6.2.
- Verificación en dos pasos en tu cuenta de Discord: **Ajustes** → **Mi cuenta**.
