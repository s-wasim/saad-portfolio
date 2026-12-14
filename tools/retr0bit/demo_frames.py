"""Frame work for machine 2's demo (called by record_demo.mjs and encode_media.sh).

    demo_frames.py loop <dir> <n> <fade>       dir/*.png (n + fade frames) -> dir/loop/000..n-1.png, seamless
    demo_frames.py strip <dir> <out.webp> <cols>   frames side by side, rows of <cols>, lossless WebP
    demo_frames.py still <in.png> <out.webp>   one frame, lossless WebP
    demo_frames.py limit <home.png> <out.webp> <limit minutes>
        24 frames, today's use from 50 % to 100 % of the limit, dimmed as the app (3.0.3) dims:
        six equal steps of grey and darkness, 15 minutes apart, the last exactly at the limit,
        ending fully grey and 70 % dark (core/.../LimitDim.java)
    demo_frames.py drawer <home.png> <drawer.png> <outdir>
        0.5 s home, 0.6 s the drawer sliding in from the right, 1.4 s while its list scrolls 6 %; 30 fps
"""
import sys
from pathlib import Path

from PIL import Image, ImageOps

W, H = 360, 780


def loop(d, n, fade):
    """The last `fade` frames are cross-faded into the first ones, so frame n-1 runs on into frame 0."""
    d, n, fade = Path(d), int(n), int(fade)
    frames = sorted(d.glob('*.png'))
    assert len(frames) == n + fade, (len(frames), n, fade)
    out = d / 'loop'
    out.mkdir(exist_ok=True)
    for j in range(n):
        im = Image.open(frames[j]).convert('RGB')
        if j < fade:
            tail = Image.open(frames[n + j]).convert('RGB')
            im = Image.blend(tail, im, (j + 1) / (fade + 1))
        im.save(out / ('%03d.png' % j))


def strip(d, out, cols):
    frames = [Image.open(p).convert('RGB') for p in sorted(Path(d).glob('*.png'))]
    cols = int(cols)
    rows = -(-len(frames) // cols)
    sheet = Image.new('RGB', (cols * W, rows * H))
    for i, f in enumerate(frames):
        sheet.paste(f, ((i % cols) * W, (i // cols) * H))
    save(sheet, out)


def save(im, out):
    """Lossless if it fits the page's budget (sharp pixels), else high-quality lossy."""
    im.save(out, 'WEBP', lossless=True, method=6)
    if Path(out).stat().st_size > 1_100_000:
        im.save(out, 'WEBP', quality=88, method=6)


def still(src, out):
    save(Image.open(src).convert('RGB'), out)


STEPS, STEP_MINUTES, MAX_DARK = 6, 15, 0.70     # LimitDim.java


def limit_level(used, limit):
    step_min = min(STEP_MINUTES, limit / STEPS)
    step = 0
    for k in range(1, STEPS + 1):
        if used >= limit - (STEPS - k) * step_min:
            step = k
        else:
            break
    f = step / STEPS
    return f, MAX_DARK * f


def dim(im, grey, dark):
    g = ImageOps.grayscale(im).convert('RGB')
    im = Image.blend(im, g, grey)
    return Image.blend(im, Image.new('RGB', im.size, 'black'), dark)


def limit(home, out, minutes):
    minutes = int(minutes)
    base = Image.open(home).convert('RGB')
    frames = []
    for i in range(24):
        used = minutes * (0.5 + 0.5 * i / 23)
        frames.append(dim(base, *limit_level(used, minutes)))
    sheet = Image.new('RGB', (6 * W, 4 * H))
    for i, f in enumerate(frames):
        sheet.paste(f, ((i % 6) * W, (i // 6) * H))
    save(sheet, out)


def drawer(home, shot, outdir):
    out = Path(outdir)
    out.mkdir(parents=True, exist_ok=True)
    base = Image.open(home).convert('RGB').resize((W, H))
    tall = Image.open(shot).convert('RGB').resize((W, H), Image.LANCZOS)
    top, bottom, right = 158, 766, 332
    bg = tall.getpixel((W // 2, 150))
    # the list runs to the screen's edge in V0.1.0's capture: blank the strip under the list's
    # window, so no frozen piece of a row sits below the list while it scrolls
    tall.paste(Image.new('RGB', (right, H - bottom), bg), (0, bottom))
    # the drawer is one screen: its 6 % scroll is shown by sliding the list part, with the top bar held
    fps, frames = 30, []
    frames += [base] * int(0.5 * fps)
    for i in range(int(0.6 * fps)):
        t = (i + 1) / (0.6 * fps)
        e = 1 - (1 - t) ** 3
        f = base.copy()
        f.paste(tall, (round(W * (1 - e)), 0))
        frames.append(f)
    # scroll the app list 6 % while the header, the A-Z index and the gesture bar stay put
    for i in range(int(1.4 * fps)):
        t = i / (1.4 * fps - 1)
        dy = round(H * 0.06 * t * t * (3 - 2 * t))
        f = tall.copy()
        f.paste(Image.new('RGB', (right, bottom - top), bg), (0, top))
        f.paste(tall.crop((0, top + dy, right, bottom)), (0, top))
        frames.append(f)
    for i, f in enumerate(frames):
        f.save(out / ('%03d.png' % i))


if __name__ == '__main__':
    cmd, *args = sys.argv[1:]
    {'loop': loop, 'strip': strip, 'still': still, 'limit': limit, 'drawer': drawer}[cmd](*args)
