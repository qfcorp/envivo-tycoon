#!/usr/bin/env node
/**
 * EN VIVO Tycoon · Deja listo el Discord oficial de una sola vez (lo llama instalar.sh en el VPS)
 * ------------------------------------------------------------------------------------------------
 * Solo necesita el token del bot (variable DISCORD_TOKEN). Lo demás lo pregunta a Discord:
 *   1. Reconoce la aplicación (ID y llave pública) y el servidor donde está el bot. Si el bot todavía no está en
 *      ninguno, muestra el enlace para invitarlo y espera.
 *   2. Corre configurar_servidor.js --inicio (o el diseño completo con --completo).
 *   3. Pone el ícono del juego (si el servidor no tiene), crea los webhooks y la invitación que nunca vence.
 *   4. Guarda todo en /etc/envivo/config.env (con copia antes), recarga PHP, conecta los comandos del bot y los registra.
 * Se puede correr las veces que haga falta: no repite webhooks ni invitaciones y nunca borra nada.
 * El token y los webhooks nunca se imprimen.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const CONF = process.env.ENVIVO_CONFIG || '/etc/envivo/config.env';
const ESTADO = process.env.DISCORD_ESTADO || path.join(path.dirname(CONF), 'discord-estado.json');
const WEB = (process.env.ENVIVO_WEB || 'https://juego.tukanec.com').replace(/\/+$/, '');
const RECARGAR_PHP = process.env.RECARGAR_PHP || 'systemctl reload php8.3-fpm';
const REGISTRAR = process.env.REGISTRAR_COMANDOS || `runuser -u www-data -- php ${path.join(DIR, '..', 'server', 'bin', 'discord_comandos.php')}`;
const ESPERA_MS = Number(process.env.ESPERA_MS || 5000);
const ESPERAS = Number(process.env.ESPERAS || 180);          // 180 x 5 s = 15 minutos para invitar al bot
const leerEstado = () => { try { return JSON.parse(fs.readFileSync(ESTADO, 'utf8')); } catch { return {}; } };
const NOMBRE_SERVIDOR = 'EN VIVO Tycoon · Oficial';
const NOMBRE_WEBHOOK = 'EN VIVO Tycoon';
const WEBHOOKS = { anuncios: 'DISCORD_WEBHOOK_ANUNCIOS', 'eventos-en-curso': 'DISCORD_WEBHOOK_EVENTOS', 'estado-servidor': 'DISCORD_WEBHOOK_ESTADO' };

const token = String(process.env.DISCORD_TOKEN || '').trim().replace(/^Bot\s+/i, '');
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const ocultar = (t) => (token ? String(t).split(token).join('***') : String(t)).replace(/\/webhooks\/(\d+)\/[\w.-]+/g, '/webhooks/$1/***');
const log = (t = '') => console.log(ocultar(t));
class Alto extends Error {}

let base = 'https://discord.com/api/v10';
if (process.env.DISCORD_API_BASE) {      // solo para las pruebas: un Discord falso en esta computadora
  const u = new URL(process.env.DISCORD_API_BASE);
  if (!['127.0.0.1', 'localhost'].includes(u.hostname)) { console.error('❌ DISCORD_API_BASE solo puede ser esta computadora.'); process.exit(1); }
  base = process.env.DISCORD_API_BASE.replace(/\/+$/, '');
}

async function pedir(metodo, ruta, cuerpo) {
  for (let intento = 0; intento < 8; intento++) {
    let res;
    try {
      res = await fetch(base + ruta, {
        method: metodo, signal: AbortSignal.timeout(30000), body: cuerpo ? JSON.stringify(cuerpo) : undefined,
        headers: { Authorization: `Bot ${token}`, 'User-Agent': 'DiscordBot (https://juego.tukanec.com, 1.0) EnVivoConectar', ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) },
      });
    } catch (e) {
      if (intento >= 3) throw new Alto(`No se pudo conectar con Discord (${e.cause?.code || e.name}).`);
      await dormir(1000 * 2 ** intento); continue;
    }
    const datos = await res.json().catch(() => null);
    if (res.status === 429) { await dormir(Math.min(Number(datos?.retry_after) || 1, 300) * 1000 + 50); continue; }
    if (res.status >= 500 && intento < 4) { await dormir(1000 * 2 ** intento); continue; }
    if (res.status === 401) throw new Alto('Discord no aceptó el token. Ve a Developer Portal → tu bot → Bot → Reset Token, cópialo entero y vuelve a correr este comando.');
    if (!res.ok) throw Object.assign(new Error(`Discord respondió ${res.status}: ${datos?.message || ''} ${datos?.errors ? JSON.stringify(datos.errors).slice(0, 300) : ''}`), { status: res.status });
    return datos;
  }
  throw new Alto('Discord pidió esperar demasiadas veces. Prueba otra vez en unos minutos.');
}

const leerConf = () => fs.readFileSync(CONF, 'utf8');
const valorConf = (clave) => {
  // Si la línea está repetida vale la última, igual que en server/src/Config.php
  const m = [...leerConf().matchAll(new RegExp(`^[ \\t]*${clave}[ \\t]*=[ \\t]*(.*)$`, 'gm'))].at(-1);
  return m ? m[1].trim().replace(/^(["'])(.*)\1$/, '$2') : '';
};
let copiaHecha = false;
/** Cambia o agrega CLAVE=valor sin tocar las demás líneas. Conserva dueño y permisos del archivo. */
function guardarConf(valores) {
  const antes = leerConf();
  let t = antes;
  for (const [k, v] of Object.entries(valores)) {
    if (/[\r\n]/.test(v)) throw new Alto(`Valor inválido para ${k}`);
    const re = new RegExp(`^[ \\t]*${k}[ \\t]*=.*$`, 'gm');
    t = t.search(re) >= 0 ? t.replace(re, () => `${k}=${v}`) : `${t.replace(/\n*$/, '\n')}${k}=${v}\n`;
  }
  if (t === antes) return;
  if (!copiaHecha) {
    const f = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
    fs.writeFileSync(`${CONF}.antes-discord-${f}`, antes, { mode: 0o600 });
    copiaHecha = true;
  }
  // Se escribe aparte y se cambia de golpe: el juego nunca lee el archivo a medias
  const { uid, gid, mode } = fs.statSync(CONF);
  const nuevo = `${CONF}.nuevo-${process.pid}`;
  fs.writeFileSync(nuevo, t, { mode: 0o600 });
  fs.chownSync(nuevo, uid, gid);
  fs.chmodSync(nuevo, mode & 0o777);
  fs.renameSync(nuevo, CONF);
}

/** Los servidores que existen en el juego ("Servidor 2 · Guayaquil"): cada uno necesita su rol para que /vincular lo dé. */
function servidoresDelJuego() {
  const db = valorConf('ENVIVO_DB') || '/var/lib/envivo/envivo.sqlite';
  const r = spawnSync('php', ['-r', '$p = new PDO("sqlite:" . $argv[1], null, null, [PDO::SQLITE_ATTR_OPEN_FLAGS => PDO::SQLITE_OPEN_READONLY]);'
    + 'echo json_encode($p->query("SELECT nombre FROM servidores ORDER BY id")->fetchAll(PDO::FETCH_COLUMN), JSON_UNESCAPED_UNICODE);', '--', db], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('no se pudo leer la lista de servidores del juego');
  return JSON.parse(r.stdout).map((n) => n.match(/^Servidor (\d+) · (.+)$/)).filter(Boolean).map((m) => ({ numero: Number(m[1]), ciudad: m[2] }));
}

async function buscarServidor(app) {
  for (let i = 0; i <= ESPERAS; i++) {
    const lista = await pedir('GET', '/users/@me/guilds');
    const previo = valorConf('DISCORD_GUILD_ID');
    const elegido = lista.find((g) => g.id === previo) || lista.find((g) => /en vivo tycoon/i.test(g.name));
    if (elegido) return elegido;
    // Nunca se toca un servidor con otro nombre: podría ser uno ajeno elegido por error
    if (lista.length) throw new Alto(`El bot está en «${lista.map((g) => g.name).join('», «')}», que no se llama «${NOMBRE_SERVIDOR}», y no se cambió nada.\n   Si es el correcto, ponle ese nombre. Si no, saca al bot de ahí. Después vuelve a correr este comando.`);
    if (i === 0) {
      log('\n👉 Falta meter el bot a tu servidor. Abre este enlace, elige «EN VIVO Tycoon · Oficial» y toca Autorizar:\n');
      log(`   https://discord.com/oauth2/authorize?client_id=${app.id}&scope=bot+applications.commands&permissions=268435464&integration_type=0\n`);
      log('   Deja esta ventana abierta: sigue sola cuando el bot entre (espera hasta 15 minutos)...');
    }
    await dormir(ESPERA_MS);
  }
  throw new Alto('El bot no entró a ningún servidor. Abre el enlace de arriba y vuelve a correr este comando.');
}

const avisos = [];
/** Un paso que, si falla, no detiene a los demás: queda anotado. */
async function intentar(que, f) {
  try { return await f(); } catch (e) { if (e instanceof Alto) throw e; avisos.push(`${que}: ${e.message}`); log(`   ⚠️  ${que}: ${e.message}`); return null; }
}
const comando = (c) => {
  const r = spawnSync('bash', ['-c', c], { encoding: 'utf8', env: { ...process.env, ENVIVO_CONFIG: CONF } });
  if (r.status !== 0) throw new Error((r.stderr || r.stdout || r.error?.message || 'falló').trim());
  return r.stdout.trim();
};

async function main() {
  if (token.split('.').length !== 3) throw new Alto('Eso no parece el token del bot (son 3 partes separadas por puntos). Developer Portal → Bot → Reset Token → Copy.');
  if (!fs.existsSync(CONF)) throw new Alto(`No está ${CONF}. Este comando se corre en el VPS del juego.`);

  log('1/5 Reconociendo el bot...');
  const app = await pedir('GET', '/applications/@me');
  log(`   Aplicación: ${app.name}`);
  if (app.bot_public) avisos.push('Apaga «Public Bot» en Developer Portal → Bot, para que nadie más pueda agregarlo a otro servidor.');
  const guild = await buscarServidor(app);
  log(`   Servidor: ${guild.name}`);

  log('\n2/5 Armando canales, roles, reglas y filtros (2 a 5 minutos)...');
  // Si ya se abrió completo una vez, se queda completo
  const completo = process.argv.includes('--completo') || (leerEstado().guild_id === guild.id && leerEstado().modo === 'completo');
  const juego = await intentar('Servidores del juego', async () => servidoresDelJuego());
  const r = spawnSync(process.execPath, [path.join(DIR, 'configurar_servidor.js'), ...(completo ? [] : ['--inicio']), '--estado', ESTADO],
    { stdio: 'inherit', env: { ...process.env, DISCORD_TOKEN: token, DISCORD_GUILD_ID: guild.id, ...(juego?.length ? { SERVIDORES_JUEGO: JSON.stringify(juego) } : {}) } });
  if (r.status !== 0) throw new Alto('No se pudo armar el servidor (mira el mensaje de arriba). Arréglalo y vuelve a correr este comando: sigue donde quedó.');
  const { canales, avisos: pendientes = [] } = leerEstado();
  avisos.push(...pendientes);

  log('\n3/5 Ícono, avisos automáticos del juego e invitación...');
  await intentar('Ícono', async () => {
    if ((await pedir('GET', `/guilds/${guild.id}`)).icon) return;
    const png = fs.readFileSync(path.join(DIR, '..', 'icons', 'icon-512.png')).toString('base64');
    await pedir('PATCH', `/guilds/${guild.id}`, { icon: `data:image/png;base64,${png}` });
  });
  const valores = { DISCORD_APP_ID: app.id, DISCORD_PUBLIC_KEY: app.verify_key, DISCORD_BOT_TOKEN: token, DISCORD_GUILD_ID: guild.id };
  for (const [clave, variable] of Object.entries(WEBHOOKS)) {
    await intentar(`Avisos en ${clave}`, async () => {
      const lista = await pedir('GET', `/channels/${canales[clave]}/webhooks`);
      const w = lista.find((x) => x.application_id === app.id && x.token) || await pedir('POST', `/channels/${canales[clave]}/webhooks`, { name: NOMBRE_WEBHOOK });
      valores[variable] = `https://discord.com/api/webhooks/${w.id}/${w.token}`;
    });
  }
  const invitacion = await intentar('Invitación', async () => {
    const lista = await pedir('GET', `/channels/${canales.bienvenida}/invites`);
    const i = lista.find((x) => x.max_age === 0 && x.max_uses === 0 && !x.temporary) || await pedir('POST', `/channels/${canales.bienvenida}/invites`, { max_age: 0, max_uses: 0, unique: true });
    return `https://discord.gg/${i.code}`;
  });
  if (invitacion) valores.DISCORD_INVITACION = invitacion;

  log('\n4/5 Conectando el juego con el Discord...');
  guardarConf(valores);
  await intentar('Recargar PHP', async () => comando(RECARGAR_PHP));
  await intentar('Dirección de los comandos', async () => {
    const url = `${WEB}/discord/interacciones`;
    if (app.interactions_endpoint_url !== url) await pedir('PATCH', '/applications/@me', { interactions_endpoint_url: url });
  });

  log('\n5/5 Registrando /vincular, /perfil, /ranking, /eventos y /ayuda...');
  await intentar('Comandos', async () => log(`   ${comando(REGISTRAR)}`));

  log(`\n${avisos.length ? '⚠️  Terminó, con avisos:' : '✅ ¡Discord listo y conectado al juego!'}`);
  for (const a of avisos) log(`   - ${a}`);
  if (invitacion) log(`\n🔗 Invitación para compartir (nunca vence): ${invitacion}`);
  log('\n👉 Último paso, por seguridad: Ajustes del servidor → Roles → EN VIVO Bot → Permisos → apaga «Administrador»');
  log('   y revisa que «Gestionar roles» esté encendido. Guarda los cambios.');
  return avisos.length ? 2 : 0;
}

main().then((c) => { process.exitCode = c; }, (e) => { console.error(ocultar(`\n❌ ${e.message}`)); process.exitCode = 1; });
