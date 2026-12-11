"""Draws the arcade's pixel-art textures into retr0bit/assets/tex/ (ported from the approved
mockup, docs/retr0bit-mockup/index.html). Run from the repo root:

    python3 tools/retr0bit/art.py --launcher-repo ../../retro-launcher

Needs Pillow and fontTools (+ brotli, to read the woff2 font). Every texture is drawn at
its true pixel size; the 3D page shows them with nearest-neighbour filtering.
"""
import argparse
import math
from pathlib import Path

from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'retr0bit' / 'assets' / 'tex'
BUILD = Path(__file__).resolve().parent / 'build'

LOGO = {'retr': '#ffb347', 'zero': '#ff3d8b', 'bit': '#9b7bff'}
SUNSET = ['#141032', '#24164a', '#3a1b5c', '#5a1e7a', '#7a2a8a', '#c8407a', '#e05a7a']
L = {'night': '#141032', 'deep': '#24164a', 'violet': '#4a1f6e', 'plum': '#7a2a8a', 'pink': '#e05a7a',
     'rose': '#c8407a', 'orange': '#ffa840', 'yellow': '#ffe070'}
FW, FH, PXM, DW, DH = 16, 6, 12, 2.0, 2.4     # storefront metres, texture pixels per metre, doorway


def font(weight, size):
    ttf = BUILD / ('silkscreen-%d.ttf' % weight)
    if not ttf.exists():
        BUILD.mkdir(parents=True, exist_ok=True)
        f = TTFont(ROOT / 'cv' / 'assets' / 'fonts' / ('silkscreen-%d-latin.woff2' % weight))
        f.flavor = None
        f.save(ttf)
    return ImageFont.truetype(str(ttf), size)


def canvas(w, h, bg=None):
    im = Image.new('RGBA', (w, h), bg or (0, 0, 0, 0))
    g = ImageDraw.Draw(im)
    g.fontmode = '1'                        # no anti-aliasing: whole pixels only
    return im, g


def rect(g, x, y, w, h, c):
    if w > 0 and h > 0:
        g.rectangle([x, y, x + w - 1, y + h - 1], fill=c)


def dither(g, x, y, w, h, c, step=2):
    for j in range(h):
        for i in range(j % 2, w, step):
            g.point((x + i, y + j), fill=c)


def text_size(g, s, f):
    b = g.textbbox((0, 0), s, font=f)
    return b[2] - b[0], b[3] - b[1]


MINI = {'S': ['111', '100', '111', '001', '111'], 'O': ['111', '101', '101', '101', '111'],
        'N': ['101', '111', '111', '101', '101']}


def mini_width(s):
    return 4 * len(s) - 1


def mini(g, s, x, y, c):
    """A 3x5 pixel font, for a word too wide for Silkscreen on a 24 px poster."""
    for k, ch in enumerate(s):
        for j, row in enumerate(MINI[ch]):
            for i, bit in enumerate(row):
                if bit == '1':
                    g.point((x + 4 * k + i, y + j), fill=c)


def text(g, s, x, y, f, c, shadow=None):
    """Top-left of the ink at (x, y)."""
    b = g.textbbox((0, 0), s, font=f)
    if shadow:
        g.text((x - b[0] + 1, y - b[1] + 1), s, font=f, fill=shadow)
    g.text((x - b[0], y - b[1]), s, font=f, fill=c)


# ---- room ----------------------------------------------------------------------------

def carpet():
    im, g = canvas(256, 256, '#1b1336')
    cols = ['#33d1e6', '#ff4f8b', '#ffd23f', '#8a6bff', '#4fe08a', '#ff8a3d']
    for i in range(140):
        x, y, a, c = (i * 97) % 256, (i * 61 + i * i) % 256, float(i), cols[i % 6]
        rot = lambda px, py: (x + px * math.cos(a) - py * math.sin(a), y + px * math.sin(a) + py * math.cos(a))
        if i % 3 == 0:
            g.polygon([rot(-7, -2), rot(7, -2), rot(7, 2), rot(-7, 2)], fill=c)
        elif i % 3 == 1:
            g.ellipse([x - 3.5, y - 3.5, x + 3.5, y + 3.5], fill=c)
        else:
            g.polygon([rot(0, -6), rot(5, 5), rot(-5, 5)], fill=c)
    return im


def wood():
    im, g = canvas(128, 128)
    for x in range(128):
        v = 60 + 18 * math.sin(x * 0.4) + 10 * math.sin(x * 1.7)
        rect(g, x, 0, 1, 128, (int(v + 46), int(v + 14), int(v - 16)))
    for x in range(0, 128, 32):
        rect(g, x, 0, 2, 128, (int(0.55 * 92), int(0.55 * 60), int(0.55 * 30)))
    return im


def poster_launcher():
    im, g = canvas(24, 32)
    for i, c in enumerate(SUNSET):
        rect(g, 0, i * 3, 24, 3, c)
        if i:
            dither(g, 0, i * 3, 24, 1, SUNSET[i - 1])
    rect(g, 9, 9, 6, 2, L['yellow']); rect(g, 7, 11, 10, 2, L['yellow'])
    rect(g, 6, 13, 12, 2, L['orange']); rect(g, 5, 16, 14, 2, L['orange'])
    rect(g, 0, 21, 24, 11, '#100c24')
    rect(g, 7, 23, 10, 1, L['orange']); rect(g, 9, 25, 6, 1, L['orange']); rect(g, 10, 27, 4, 1, L['pink'])
    return im


def poster_soon():
    im, g = canvas(24, 32, '#16202a')
    dither(g, 0, 0, 24, 32, '#1d2b38', 3)
    rect(g, 6, 6, 12, 12, '#f2c230'); rect(g, 6, 17, 12, 1, '#b0861a'); rect(g, 17, 6, 1, 12, '#b0861a')
    f = font(700, 8)
    w, _ = text_size(g, '?', f)
    text(g, '?', 12 - w // 2, 9, f, '#1a1a1a')
    mini(g, 'SOON', 12 - mini_width('SOON') // 2, 23, '#9ad1ff')
    return im


def poster_rpg():
    im, g = canvas(24, 32, '#2a1636')
    dither(g, 0, 18, 24, 14, '#3f8f4a', 2); rect(g, 0, 22, 24, 10, '#3f8f4a')
    rect(g, 10, 22, 4, 10, '#d8c58e')
    rect(g, 3, 12, 8, 3, '#c8413a'); rect(g, 4, 15, 6, 5, '#efe6d2')
    rect(g, 14, 10, 8, 3, '#3a62c8'); rect(g, 15, 13, 6, 7, '#efe6d2')
    rect(g, 11, 24, 2, 2, '#e8d2b0'); rect(g, 10, 26, 4, 3, '#ff3d8b')
    f = font(700, 8)
    w, _ = text_size(g, 'RPG', f)
    text(g, 'RPG', 12 - w // 2, 2, f, L['yellow'])
    return im


def tape():
    im, g = canvas(32, 4, '#f2c230')
    for y in range(4):
        for x in range(-8, 40, 8):
            rect(g, x + 4 - y, y, 4, 1, '#1a1a1a')
    return im


# ---- cabinets -------------------------------------------------------------------------

def logo_word_widths(g, f):
    return [text_size(g, s, f)[0] for s in ('RETR', '0', 'BIT')]


def marquee_1():
    im, g = canvas(96, 24, '#120a1c')
    dither(g, 0, 0, 96, 2, '#2a1636'); dither(g, 0, 22, 96, 2, '#2a1636')
    f = font(400, 16)        # the 700 weight is 100 px wide at 16 px: too wide for the 96 px marquee
    a, z, b = logo_word_widths(g, f)
    gap = 2
    x0 = (96 - a - z - b - 2 * gap) // 2
    _, h = text_size(g, 'RETR0BIT', f)
    y = (24 - h) // 2
    text(g, 'RETR', x0, y, f, LOGO['retr'], '#000000')
    text(g, '0', x0 + a + gap, y, f, LOGO['zero'], '#000000')
    text(g, 'BIT', x0 + a + z + 2 * gap, y, f, LOGO['bit'], '#000000')
    return im


def marquee_2():
    im, g = canvas(96, 24)
    for i, c in enumerate([L['deep'], L['violet'], L['plum'], L['rose']]):
        rect(g, 0, i * 6, 96, 6, c)
    f = font(700, 8)
    for s, y in (('RETRO', 3), ('LAUNCHER', 13)):
        w, _ = text_size(g, s, f)
        text(g, s, (96 - w) // 2, y, f, L['yellow'], L['rose'])
    return im


def marquee_3():
    im, g = canvas(96, 24, '#f2c230')
    for y in range(24):
        for x in range(-24, 120, 10):
            rect(g, x + 5 - y, y, 5, 1, '#1a1a1a')
    rect(g, 4, 2, 88, 20, '#1a1a1a')
    f = font(400, 8)
    for s, y in (('UNDER', 4), ('CONSTRUCTION', 13)):
        w, _ = text_size(g, s, f)
        text(g, s, (96 - w) // 2, y, f, '#f2c230')
    return im


def side_1():
    im, g = canvas(20, 46, '#120a1c')
    for i in range(6):
        rect(g, 0, 40 - i * 7, 20, 2, LOGO['retr'])
    dither(g, 0, 0, 20, 14, LOGO['bit'], 3)
    z = LOGO['zero']
    rect(g, 5, 16, 10, 2, z); rect(g, 5, 30, 10, 2, z); rect(g, 3, 18, 2, 12, z); rect(g, 15, 18, 2, 12, z)
    rect(g, 7, 24, 2, 2, z); rect(g, 9, 22, 2, 2, z); rect(g, 11, 20, 2, 2, z)
    return im


def side_2(icon_path):
    im, g = canvas(20, 46)
    rect(g, 0, 0, 20, 4, '#141032')
    for i, c in enumerate(SUNSET):
        rect(g, 0, 4 + i * 4, 20, 4, c)
        if i:
            dither(g, 0, 4 + i * 4, 20, 1, SUNSET[i - 1])
    if icon_path and Path(icon_path).exists():
        icon = Image.open(icon_path).convert('RGBA').resize((16, 16), Image.Resampling.BOX)
        im.alpha_composite(icon, (2, 8))
    rect(g, 0, 32, 20, 14, '#100c24')
    rect(g, 4, 34, 12, 1, L['orange']); rect(g, 6, 37, 8, 1, L['orange']); rect(g, 8, 40, 4, 1, L['pink'])
    return im


def side_3():
    im, g = canvas(20, 46, '#4a4a50')
    dither(g, 0, 0, 20, 46, '#424248', 3)
    for i in range(0, 20, 4):
        rect(g, i, 22, 2, 3, '#f2c230'); rect(g, i + 2, 22, 2, 3, '#1a1a1a')
    return im


# ---- storefront -----------------------------------------------------------------------

def facade():
    w, h = FW * PXM, FH * PXM
    im, g = canvas(w, h, '#4a2560')
    for y in range(0, h, 4):
        rect(g, 0, y, w, 1, '#371a49')
        for x in range(0 if (y // 4) % 2 else 4, w, 8):
            rect(g, x, y, 1, 4, '#371a49')
    dither(g, 0, h - 14, w, 14, '#2e1640', 3)
    rect(g, 36, 6, w - 72, 22, '#1a0f24'); rect(g, 36, 6, w - 72, 1, '#2fe6d0'); rect(g, 36, 27, w - 72, 1, '#2fe6d0')
    rect(g, 0, 0, w, 3, '#6a3a86')
    for x in range(2, w, 6):
        rect(g, x, 3, 2, 1, '#ffb347')
    for x in (18, w - 22):
        rect(g, x, 30, 4, h - 30, '#5a2e72')

    def window(x, sunset):
        y, ww, wh = h - 40, 44, 26
        rect(g, x - 2, y - 2, ww + 4, wh + 4, '#e9dcc0')
        rect(g, x, y, ww, wh, '#141032' if sunset else '#0e1a26')
        if sunset:
            for i, c in enumerate(SUNSET[:6]):
                rect(g, x, y + i * 3, ww, 3, c)
            rect(g, x + 18, y + 9, 8, 2, L['yellow']); rect(g, x + 16, y + 11, 12, 2, L['orange'])
            rect(g, x + 14, y + 14, 16, 2, L['orange']); rect(g, x, y + 18, ww, 8, '#100c24')
            rect(g, x + 17, y + 20, 10, 1, L['orange']); rect(g, x + 20, y + 23, 4, 1, L['pink'])
        else:
            rect(g, x + 16, y + 4, 12, 12, '#f2c230')
            f = font(700, 8)
            tw, _ = text_size(g, '?', f)
            text(g, '?', x + 22 - tw // 2, y + 6, f, '#1a1a1a')
            tw, _ = text_size(g, 'SOON', f)
            text(g, 'SOON', x + 22 - tw // 2, y + 18, f, '#9ad1ff')
        rect(g, x + 3, y + 2, 1, wh - 6, (255, 255, 255, 60)); rect(g, x + 5, y + 2, 1, 8, (255, 255, 255, 60))

    window(w // 2 - 22 - 52, True)
    window(w // 2 + 30, False)
    dw, dh = round(DW * PXM), round(DH * PXM)
    dx, dy = w // 2 - dw // 2, h - dh
    rect(g, dx - 2, dy - 2, dw + 4, 2, '#e9dcc0'); rect(g, dx - 2, dy, 2, dh, '#e9dcc0'); rect(g, dx + dw, dy, 2, dh, '#e9dcc0')
    rect(g, dx, dy, dw, dh, (0, 0, 0, 0))        # the doorway is cut out
    im.putalpha(im.getchannel('A').point(lambda a: 0 if a == 0 else 255))
    return im


def facade_glow(fac):
    """What lights itself on the shopfront at night: the two windows, the sign board's edges
    and the cornice dots. Black elsewhere (an emissive map)."""
    w, h = fac.size
    im, g = canvas(w, h, '#000000')
    y = h - 40
    for x in (w // 2 - 22 - 52, w // 2 + 30):
        im.paste(fac.crop((x, y, x + 44, y + 26)), (x, y))
    rect(g, 36, 6, w - 72, 1, '#2fe6d0'); rect(g, 36, 27, w - 72, 1, '#2fe6d0')
    for x in range(2, w, 6):
        rect(g, x, 3, 2, 1, '#ffb347')
    return im


def paving():
    im, g = canvas(16, 16, '#34303f')
    rect(g, 0, 0, 16, 1, '#26232f'); rect(g, 0, 0, 1, 16, '#26232f')
    return im


def awning():
    im, g = canvas(32, 8)
    for x in range(0, 32, 4):
        rect(g, x, 0, 4, 8, '#e9dcc0' if (x // 4) % 2 else '#ff4f8b')
    for x in range(0, 32, 2):
        rect(g, x, 7, 1, 1, '#c8306a')
    return im


def logo_parts():
    f = font(700, 16)
    probe, g = canvas(1, 1)
    _, h = text_size(g, 'RETR0BIT', f)
    out = {}
    for name, s, c in (('logo-retr', 'RETR', LOGO['retr']), ('logo-0', '0', LOGO['zero']), ('logo-bit', 'BIT', LOGO['bit'])):
        w, _ = text_size(g, s, f)
        im, gi = canvas(w + 2, h + 2)
        text(gi, s, 1, 1, f, c)
        out[name] = im
    return out


def storefront_flat(fac, awn, logos):
    """The fallback page's header: the storefront as one flat picture, at 3x."""
    w, h = fac.size
    im = Image.new('RGBA', (w, h), '#0a0716')
    dw, dh = round(DW * PXM), round(DH * PXM)
    g = ImageDraw.Draw(im)
    rect(g, w // 2 - dw // 2, h - dh, dw, dh, '#1a0f24')                   # the closed doors behind the glass
    rect(g, w // 2 - 1, h - dh, 2, dh, '#3a1b5c')
    rect(g, w // 2 - dw // 2 + 2, h - dh + 3, dw // 2 - 4, 10, '#24164a')
    rect(g, w // 2 + 2, h - dh + 3, dw // 2 - 4, 10, '#24164a')
    im.alpha_composite(fac)
    band = awn.resize((42, 6), Image.Resampling.NEAREST)
    im.alpha_composite(band, (w // 2 - 21, h - dh - 8))
    parts = [logos['logo-retr'], logos['logo-0'], logos['logo-bit']]
    total = sum(p.width for p in parts)
    x, y = w // 2 - total // 2, 6 + (22 - parts[0].height) // 2
    for p in parts:
        im.alpha_composite(p, (x, y))
        x += p.width
    return im.resize((w * 3, h * 3), Image.Resampling.NEAREST)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--launcher-repo', default=str(ROOT.parent.parent / 'retro-launcher'),
                    help='the Minimal Retro Launcher repo (for its icon on machine 2)')
    args = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    fac, awn, logos = facade(), awning(), logo_parts()
    tex = {'facade': fac, 'facade-glow': facade_glow(fac), 'paving': paving(), 'awning': awn, 'carpet': carpet(), 'wood': wood(),
           'marquee-1': marquee_1(), 'marquee-2': marquee_2(), 'marquee-3': marquee_3(),
           'side-1': side_1(), 'side-2': side_2(Path(args.launcher_repo) / 'store' / 'icon-512.png'), 'side-3': side_3(),
           'poster-launcher': poster_launcher(), 'poster-soon': poster_soon(), 'poster-rpg': poster_rpg(),
           'tape': tape(), 'storefront-flat': storefront_flat(fac, awn, logos), **logos}
    for name, im in tex.items():
        im.save(OUT / (name + '.png'), optimize=True)
    print('wrote %d textures to %s' % (len(tex), OUT.relative_to(ROOT)))


if __name__ == '__main__':
    main()
