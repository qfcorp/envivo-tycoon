#!/usr/bin/env bash
# Deja listo el Discord oficial de una sola vez. Se corre en el VPS del juego:
#   sudo bash /var/www/envivo/discord/instalar.sh              version pequena para arrancar
#   sudo bash /var/www/envivo/discord/instalar.sh --completo   abre todos los canales (cuando haya mas gente)
# Pide el token del bot (no se ve al pegarlo) y llama a conectar.js, que hace todo lo demas.
# Si ya se corrio antes, basta con Enter: usa el token guardado. Guia: docs/DISCORD_RAPIDO.md
set -u
CONF="${ENVIVO_CONFIG:-/etc/envivo/config.env}"
AQUI="$(cd "$(dirname "$0")" && pwd)"
[ -r "$CONF" ] && [ -w "$CONF" ] || { echo "ERROR: correlo en el VPS del juego con sudo:   sudo bash $0"; exit 1; }
command -v node > /dev/null || { echo "ERROR: falta Node.js en este servidor"; exit 1; }
GUARDADO="$(sed -n 's/^[ \t]*DISCORD_BOT_TOKEN[ \t]*=[ \t]*//p' "$CONF" | head -n 1 | tr -d '\r"'"'")"
if [ -n "$GUARDADO" ]; then echo "Ya hay un token guardado. Enter para usarlo, o pega uno nuevo."; fi
printf 'Pega el token del bot y presiona Enter (no se ve nada al pegarlo, es normal): '
IFS= read -rs TOKEN; echo
TOKEN="$(printf '%s' "${TOKEN:-$GUARDADO}" | tr -d '[:space:]')"
[ -n "$TOKEN" ] || { echo "ERROR: no se pego ningun token"; exit 1; }
DISCORD_TOKEN="$TOKEN" exec node "$AQUI/conectar.js" "$@"
