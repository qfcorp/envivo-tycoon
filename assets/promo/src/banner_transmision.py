#!/usr/bin/env python3
"""Banner animado 1080x150 de EN VIVO Tycoon para las transmisiones.

Uso: python3 hacer_banner.py <carpeta_capturas_es> <icon_512.png> <carpeta_salida> [url_iphone] [url_android]
Saca: banner_envivo_1080x150.mp4 (video), banner_envivo_1080x150.gif y cuadros de muestra.
"""
import os, sys, subprocess, math
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import qrcode

ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
SCR, ICON, OUT = ARGS[0], ARGS[1], ARGS[2]
URL_IOS = ARGS[3] if len(ARGS) > 3 else 'https://apps.apple.com/ec/search?term=EN%20VIVO%20Tycoon'
URL_AND = ARGS[4] if len(ARGS) > 4 else 'https://play.google.com/store/apps/details?id=com.tukanec.envivo'
os.makedirs(OUT, exist_ok=True)

W, H, FPS = 1080, 150, 30
T_INTRO, T_SLIDE, N_SLIDES, T_END = 3.2, 2.3, 5, 8.0
T_GAL = T_SLIDE * N_SLIDES
TOTAL = T_INTRO + T_GAL + T_END
NF = int(round(TOTAL * FPS))

FD = '/usr/share/fonts/opentype/inter/'
def F(peso, t): return ImageFont.truetype(FD + 'Inter-%s.otf' % peso, t)

ROJO = (255, 59, 59); ROSA = (255, 150, 150); BLANCO = (255, 255, 255); GRIS = (200, 204, 214)
AMARILLO = (255, 200, 40); VERDE = (60, 220, 120)

def ease(t):  # 0..1 suave
    t = max(0.0, min(1.0, t)); return 1 - (1 - t) ** 3
def clamp(t): return max(0.0, min(1.0, t))

# ---------- fondo fijo ----------
def fondo():
    im = Image.new('RGB', (W, H))
    d = ImageDraw.Draw(im)
    for x in range(W):  # degradado horizontal
        k = x / W
        d.line([(x, 0), (x, H)], fill=(int(20 + 14 * k), int(21 + 16 * k), int(28 + 22 * k)))
    # rayitas diagonales suaves
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0)); o = ImageDraw.Draw(ov)
    for x in range(-H, W, 22): o.line([(x, H), (x + H, 0)], fill=(255, 255, 255, 7), width=6)
    im.paste(ov, (0, 0), ov)
    d.rectangle([0, 0, W - 1, 2], fill=ROJO); d.rectangle([0, H - 3, W - 1, H - 1], fill=ROJO)
    return im.convert('RGBA')
FONDO = fondo()

def redondear(im, r):
    m = Image.new('L', im.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, im.width - 1, im.height - 1], r, fill=255)
    out = im.convert('RGBA'); out.putalpha(m); return out

def con_borde(im, r, color, ancho=3):
    w, h = im.size
    c = Image.new('RGBA', (w + 2 * ancho, h + 2 * ancho), (0, 0, 0, 0))
    ImageDraw.Draw(c).rounded_rectangle([0, 0, c.width - 1, c.height - 1], r + ancho, fill=color)
    c.alpha_composite(redondear(im, r), (ancho, ancho)); return c

ICONO = redondear(Image.open(ICON).convert('RGBA').resize((112, 112), Image.LANCZOS), 24)
ICONO_P = redondear(Image.open(ICON).convert('RGBA').resize((46, 46), Image.LANCZOS), 10)

def texto(img, xy, s, fuente, color, alpha=1.0, tracking=0):
    if alpha <= 0: return
    capa = Image.new('RGBA', img.size, (0, 0, 0, 0)); d = ImageDraw.Draw(capa)
    if tracking:
        x, y = xy
        for ch in s:
            d.text((x, y), ch, font=fuente, fill=color + (int(255 * alpha),)); x += d.textlength(ch, font=fuente) + tracking
    else:
        d.text(xy, s, font=fuente, fill=color + (int(255 * alpha),))
    img.alpha_composite(capa)

def ancho(s, f, tracking=0):
    return ImageDraw.Draw(Image.new('RGB', (1, 1))).textlength(s, font=f) + tracking * len(s)

def pegar(img, capa, xy, alpha=1.0):
    if alpha <= 0: return
    if alpha < 1:
        capa = capa.copy(); a = capa.getchannel('A').point(lambda v: int(v * alpha)); capa.putalpha(a)
    img.alpha_composite(capa, (int(xy[0]), int(xy[1])))

def pastilla_vivo(img, x, y, t, alpha=1.0):
    f = F('ExtraBold', 15); s = 'EN VIVO'; w = int(ancho(s, f)) + 34
    capa = Image.new('RGBA', (w, 28), (0, 0, 0, 0)); d = ImageDraw.Draw(capa)
    d.rounded_rectangle([0, 0, w - 1, 27], 14, fill=(200, 20, 30, 255))
    on = (math.sin(t * 2 * math.pi * 1.2) > -0.3)
    d.ellipse([10, 9, 20, 19], fill=(255, 255, 255, 255 if on else 90))
    d.text((26, 5), s, font=f, fill=BLANCO + (255,))
    pegar(img, capa, (x, y), alpha)

# ---------- diapositivas con imágenes del juego ----------
def recorte(n, caja):
    return Image.open(os.path.join(SCR, n + '.png')).convert('RGB').crop(caja)
SLIDES = [
    (recorte('04', (88, 804, 984, 1032)), 'Resuelve imprevistos EN VIVO', 'Lluvia, apagones, cables rotos: ¡tú decides!'),
    (recorte('01', (88, 755, 992, 1185)), 'Tu productora, tu nombre', 'Crece de un garaje a un gran centro de producción'),
    (recorte('06', (80, 942, 988, 1434)), 'Cámaras, lentes, drones y grúas', 'Arma tu equipo y consigue piezas de Edición Exclusiva'),
    (recorte('07', (122, 1214, 936, 1736)), 'Copa de Servidores', 'Compite contra otras ciudades cada semana'),
    (recorte('08', (80, 916, 984, 1270)), 'Decora tu local', 'Recepción, neón con tu nombre, trofeos y mucho más'),
]
SL = []
for im, tit, sub in SLIDES:
    h = 118; w = int(im.width * h / im.height)
    if w > 470: w = 470; h = int(im.height * w / im.width)
    SL.append((con_borde(im.resize((w, h), Image.LANCZOS), 10, (255, 59, 59, 255), 2), tit, sub))

# ---------- QR ----------
def version_qr(url):
    q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_L); q.add_data(url); q.make(fit=True); return q.version
VER = max(version_qr(URL_IOS), version_qr(URL_AND))
def qr(url, mod=None):
    mod = mod or max(2, 115 // (17 + 4 * VER + 4))
    q = qrcode.QRCode(version=VER, error_correction=qrcode.constants.ERROR_CORRECT_L, box_size=mod, border=2)
    q.add_data(url); q.make(fit=False)
    return q.make_image(fill_color='black', back_color='white').convert('RGBA'), q.version
def tarjeta_qr(url, etiqueta, color):
    q, v = qr(url)
    tw = max(q.width + 12, 124); th = 144
    c = Image.new('RGBA', (tw, th), (0, 0, 0, 0)); d = ImageDraw.Draw(c)
    d.rounded_rectangle([0, 0, tw - 1, th - 1], 12, fill=(255, 255, 255, 255))
    c.alpha_composite(q, ((tw - q.width) // 2, 4))
    f = F('Black', 13); lw = ancho(etiqueta, f)
    d.rounded_rectangle([6, th - 26, tw - 7, th - 6], 6, fill=color + (255,))
    d.text(((tw - lw) / 2, th - 24), etiqueta, font=f, fill=BLANCO + (255,))
    return c, v
QR_IOS, v1 = tarjeta_qr(URL_IOS, 'iPHONE', (20, 20, 24))
QR_AND, v2 = tarjeta_qr(URL_AND, 'ANDROID', (18, 150, 80))
print('QR versiones', v1, v2, 'tamaños', QR_IOS.size, QR_AND.size)

# ---------- cuadro ----------
def cuadro(i):
    t = i / FPS
    img = FONDO.copy()
    # brillo que recorre el banner
    sx = ((t % 4.0) / 4.0) * (W + 400) - 200
    br = Image.new('RGBA', (W, H), (0, 0, 0, 0)); ImageDraw.Draw(br).polygon([(sx, 0), (sx + 60, 0), (sx + 20, H), (sx - 40, H)], fill=(255, 255, 255, 10))
    img.alpha_composite(br)

    # INTRO
    if t < T_INTRO:
        a_out = 1 - clamp((t - T_INTRO + 0.35) / 0.3)
        e = ease(t / 0.6)
        pegar(img, ICONO, (-130 + e * 150, 19), a_out)
        a1 = ease((t - 0.25) / 0.5) * a_out
        texto(img, (160 + (1 - a1) * 30, 22), '¿TE GUSTA ESTA TRANSMISIÓN?', F('Bold', 19), ROSA, a1, tracking=2)
        a2 = ease((t - 0.5) / 0.5) * a_out
        texto(img, (158 + (1 - a2) * 40, 46), 'Ahora tú eres el productor', F('Black', 48), BLANCO, a2)
        a3 = ease((t - 0.9) / 0.5) * a_out
        f = F('Medium', 21); x = 160 + (1 - a3) * 30
        texto(img, (x, 108), 'Juega ', f, GRIS, a3); x += ancho('Juega ', f)
        texto(img, (x, 108), 'EN VIVO Tycoon', F('ExtraBold', 21), BLANCO, a3); x += ancho('EN VIVO Tycoon ', F('ExtraBold', 21))
        texto(img, (x, 108), 'gratis en tu celular', f, GRIS, a3)
        pastilla_vivo(img, W - 128, 20, t, ease((t - 0.3) / 0.4) * a_out)
        # aviso: "mira cómo se juega"
        a4 = ease((t - 1.4) / 0.5) * a_out
        texto(img, (W - 250, 106), 'Mira cómo se juega  ►', F('SemiBold', 17), AMARILLO, a4)

    # GALERÍA
    tg = t - T_INTRO
    if 0 <= tg < T_GAL:
        k = int(max(0, min(N_SLIDES - 1, tg // T_SLIDE)))
        for j in (k - 1, k, k + 1):
            if j < 0 or j >= N_SLIDES: continue
            ts = tg - j * T_SLIDE
            if ts < 0 or ts > T_SLIDE: continue
            cap, tit, sub = SL[j]
            ein = ease(ts / 0.45); eout = ease((ts - T_SLIDE + 0.35) / 0.3)
            x = 16 + (1 - ein) * 500 - eout * 600
            al = ein * (1 - eout)
            pegar(img, cap, (x, (H - cap.height) // 2), al)
            tx = 16 + cap.width + 26
            at = ease((ts - 0.15) / 0.4) * (1 - eout)
            num = '%02d' % (j + 1)
            texto(img, (tx + (1 - at) * 40, 24), num + '  ·  EN VIVO TYCOON', F('Bold', 15), ROSA, at, tracking=2)
            ft = F('Black', 36 if ancho(tit, F('Black', 36)) < W - tx - 30 else 30)
            texto(img, (tx + (1 - at) * 60, 46), tit, ft, BLANCO, at)
            fs = F('Medium', 19)
            s = sub
            while ancho(s, fs) > W - tx - 24 and ' ' in s: s = s.rsplit(' ', 1)[0]
            texto(img, (tx + (1 - at) * 80, 98), s, fs, GRIS, ease((ts - 0.3) / 0.4) * (1 - eout))
        # barra de avance
        p = clamp(tg / T_GAL)
        ImageDraw.Draw(img).rectangle([0, H - 3, int(W * p), H - 1], fill=AMARILLO)

    # FINAL CON QR
    te = t - T_INTRO - T_GAL
    if te >= 0:
        a_out = 1 - clamp((te - T_END + 0.35) / 0.35)  # se apaga al final para empalmar el bucle
        e = ease(te / 0.5)
        pegar(img, ICONO, (-130 + e * 150, 19), a_out)
        a1 = ease((te - 0.15) / 0.4) * a_out
        texto(img, (158, 16), '¡DESCÁRGALO GRATIS!', F('Black', 42), BLANCO, a1)
        a2 = ease((te - 0.35) / 0.4) * a_out
        texto(img, (160, 68), 'EN VIVO Tycoon · el juego de la productora', F('SemiBold', 20), ROSA, a2)
        a3 = ease((te - 0.6) / 0.4) * a_out
        f = F('Medium', 19)
        texto(img, (160, 102), 'Apunta la cámara de tu celular al código', f, GRIS, a3)
        # flecha que late
        fl = 6 * math.sin(te * 2 * math.pi * 1.5)
        texto(img, (160 + ancho('Apunta la cámara de tu celular al código', f) + 12 + fl, 98), '►►', F('Black', 22), AMARILLO, a3)
        # tarjetas QR
        bx = W - 10 - QR_AND.width
        ax = bx - 12 - QR_IOS.width
        ea = ease((te - 0.4) / 0.45); eb = ease((te - 0.55) / 0.45)
        pegar(img, QR_IOS, (ax, 3 + (1 - ea) * 150), a_out)
        pegar(img, QR_AND, (bx, 3 + (1 - eb) * 150), a_out)
        # marco que pulsa alrededor de las tarjetas
        if te > 1.0:
            pu = (math.sin(te * 2 * math.pi * 0.8) + 1) / 2
            ov = Image.new('RGBA', (W, H), (0, 0, 0, 0))
            ImageDraw.Draw(ov).rounded_rectangle([ax - 5, 0, W - 5, H - 1], 14, outline=AMARILLO + (int((80 + 150 * pu) * a_out),), width=3)
            img.alpha_composite(ov)
    return img.convert('RGB')

def main():
    # cuadros de muestra
    for s in (1.8, T_INTRO + 1.2, T_INTRO + T_SLIDE * 2 + 1.2, T_INTRO + T_SLIDE * 3 + 1.2, T_INTRO + T_GAL + 3.0):
        cuadro(int(s * FPS)).save(os.path.join(OUT, 'muestra_%04.1fs.png' % s))
    if '--solo-muestras' in sys.argv: return
    mp4 = os.path.join(OUT, 'banner_envivo_1080x150.mp4')
    p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', '%dx%d' % (W, H), '-r', str(FPS), '-i', '-',
                          '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4], stdin=subprocess.PIPE)
    for i in range(NF): p.stdin.write(cuadro(i).tobytes())
    p.stdin.close(); p.wait()
    gif = os.path.join(OUT, 'banner_envivo_1080x150.gif')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', mp4, '-vf', 'fps=15,split[a][b];[a]palettegen=max_colors=200[p];[b][p]paletteuse=dither=sierra2_4a', '-loop', '0', gif], check=True)
    cuadro(int((T_INTRO + T_GAL + 3.0) * FPS)).save(os.path.join(OUT, 'banner_envivo_final_qr_1080x150.png'))
    print('listo', NF, 'cuadros,', TOTAL, 's')

main()
