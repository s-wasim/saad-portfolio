"""Pixel art for machine 1's town: retr0bit/assets/rpg/tiles.png and hero.png.

    python3 tools/retr0bit/rpg_art.py

Drawn here, pixel by pixel, in the palette of mockup v3's little town (grass #3f8f4a, road #d8c58e,
walls #efe6d2, roofs red / blue / purple). The hero's skin tones come from Saad's own sprite
(../pixel_art/idle.png); his hair and shirt are the spec's #1a1a24 and #20304a.

tiles.png (256 x 64): row 0 holds 16 x 16 tiles, in the order rpg.js's TILE table expects:
  0 grass, 1 grass with tufts, 2 flowers, 3 road, 4 fence, 5 tree, 6 water, 7 water's edge, 8 bush.
Rows 1-3 hold the buildings, 3 tiles tall: house (x 0, 3 wide), workshop (x 48, 3 wide),
arcade hall (x 96, 4 wide), town gate (x 160, 3 wide). Each door is on the building's bottom row.
hero.png (48 x 96): 16 x 24 frames; columns = stand, step, step; rows = down, left, right, up.
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
from art import font  # noqa: E402  (Silkscreen, unhinted, whole pixels)

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'retr0bit' / 'assets' / 'rpg'

GRASS, GRASS_LT, GRASS_DK = '#3f8f4a', '#4aa456', '#367d40'
ROAD, ROAD_DK, ROAD_LT = '#d8c58e', '#c2ad74', '#e6d6a6'
WALL, WALL_DK, DOOR, DOOR_DK = '#efe6d2', '#cfc2a8', '#5a3b2a', '#3e281c'
BUSH, LEAF, LEAF_LT, TRUNK = '#2f6b37', '#25592d', '#4f9a52', '#6b4a2e'
WATER, WATER_LT, WATER_DK = '#3a7bc8', '#6fa8e0', '#2c5f9e'
FENCE, FENCE_DK = '#b08a5a', '#7a5a36'
INK = '#121018'
RETR, ZERO, BIT = '#ffb347', '#ff3d8b', '#9b7bff'


def px(g, x, y, c):
    g.point((x, y), fill=c)


def rect(g, x, y, w, h, c):
    g.rectangle((x, y, x + w - 1, y + h - 1), fill=c)


def speckle(g, x0, y0, w, h, colours, seed):
    """A fixed scatter of single pixels (a little LCG, so the art is the same every run)."""
    s = seed
    for _ in range(w * h // 9):
        s = (s * 1103515245 + 12345) & 0x7fffffff
        x, y = s % w, (s >> 8) % h
        px(g, x0 + x, y0 + y, colours[(s >> 16) % len(colours)])


def grass(g, x, y, seed=1, tufts=False):
    rect(g, x, y, 16, 16, GRASS)
    speckle(g, x, y, 16, 16, [GRASS_LT, GRASS_DK], seed)
    if tufts:
        for tx, ty in ((3, 4), (10, 9), (6, 12)):
            px(g, x + tx, y + ty, GRASS_LT)
            px(g, x + tx + 1, y + ty - 1, GRASS_LT)
            px(g, x + tx + 2, y + ty, GRASS_LT)


def tiles():
    im = Image.new('RGBA', (256, 64), (0, 0, 0, 0))
    g = ImageDraw.Draw(im)
    grass(g, 0, 0, 7)
    grass(g, 16, 0, 11, tufts=True)
    grass(g, 32, 0, 13)                                   # 2: flowers
    for fx, fy, c in ((3, 3, ZERO), (11, 5, RETR), (6, 10, '#ffffff'), (12, 12, BIT), (2, 13, RETR)):
        px(g, 32 + fx, fy, c); px(g, 32 + fx - 1, fy, c); px(g, 32 + fx + 1, fy, c)
        px(g, 32 + fx, fy - 1, c); px(g, 32 + fx, fy + 1, c); px(g, 32 + fx, fy, '#ffe070')
    rect(g, 48, 0, 16, 16, ROAD)                          # 3: road
    speckle(g, 48, 0, 16, 16, [ROAD_DK, ROAD_LT], 5)
    grass(g, 64, 0, 17)                                   # 4: fence
    for x in (65, 72, 78):
        rect(g, x, 4, 2, 10, FENCE); px(g, x, 3, FENCE_DK)
    rect(g, 64, 6, 16, 2, FENCE); rect(g, 64, 10, 16, 2, FENCE); rect(g, 64, 8, 16, 1, FENCE_DK)
    grass(g, 80, 0, 19)                                   # 5: tree
    g.ellipse((81, 0, 94, 11), fill=LEAF)
    g.ellipse((83, 1, 91, 8), fill=LEAF_LT)
    speckle(g, 82, 1, 12, 9, [LEAF, BUSH], 3)
    rect(g, 86, 11, 4, 5, TRUNK)
    rect(g, 96, 0, 16, 16, WATER)                         # 6: water
    for wx, wy in ((2, 4), (9, 9), (5, 13)):
        rect(g, 96 + wx, wy, 4, 1, WATER_LT)
    rect(g, 112, 0, 16, 16, WATER)                        # 7: water's edge (grass bank above)
    rect(g, 112, 0, 16, 5, GRASS)
    rect(g, 112, 5, 16, 1, WATER_DK)
    rect(g, 114, 10, 4, 1, WATER_LT); rect(g, 121, 13, 4, 1, WATER_LT)
    grass(g, 128, 0, 23)                                  # 8: bush
    g.ellipse((129, 4, 142, 15), fill=BUSH)
    g.ellipse((131, 5, 138, 11), fill=LEAF_LT)

    # buildings: 3 tiles tall, door in the bottom row
    def building(x0, w, roof, roof_dk):
        rect(g, x0, 16, w, 18, roof)
        for y in range(18, 34, 4):
            rect(g, x0, 16 + y - 16, w, 1, roof_dk)
        rect(g, x0 + 2, 34, w - 4, 30, WALL)
        rect(g, x0 + 2, 34, w - 4, 2, WALL_DK)
        rect(g, x0 + 1, 63, w - 2, 1, WALL_DK)

    def door(cx):
        rect(g, cx - 5, 48, 10, 16, DOOR)
        rect(g, cx - 5, 48, 10, 1, DOOR_DK)
        px(g, cx + 2, 56, RETR)

    def window(x, y, glow='#ffe9a8'):
        rect(g, x, y, 8, 7, INK); rect(g, x + 1, y + 1, 6, 5, glow); rect(g, x + 4, y + 1, 1, 5, INK)

    building(0, 48, '#c8413a', '#a33430')                 # house (red roof)
    door(24); window(6, 44); window(34, 44)
    building(48, 48, '#3a62c8', '#2e4fa3')                # workshop (blue roof) with a gear sign
    door(72); window(54, 44, '#cfe6ff'); window(82, 44, '#cfe6ff')
    gx, gy = 72, 25
    g.ellipse((gx - 6, gy - 6, gx + 6, gy + 6), fill='#d8d8e0')
    for dx, dy in ((0, -7), (0, 7), (-7, 0), (7, 0), (-5, -5), (5, 5), (-5, 5), (5, -5)):
        rect(g, gx + dx - 1, gy + dy - 1, 3, 3, '#d8d8e0')
    g.ellipse((gx - 2, gy - 2, gx + 2, gy + 2), fill='#3a62c8')
    building(96, 64, '#8a3ac8', '#6e2ea0')                # arcade hall (purple), Sunset marquee
    rect(g, 100, 36, 56, 11, INK)
    f = font(400, 8)
    for i, (ch, c) in enumerate(zip('ARCADE', (RETR, RETR, RETR, ZERO, BIT, BIT))):
        g.text((104 + i * 8, 37), ch, font=f, fill=c)
    for i in range(0, 56, 4):                             # chasing lights round the marquee
        px(g, 100 + i, 36, ZERO if i % 8 else RETR); px(g, 100 + i, 46, ZERO if i % 8 else RETR)
    door(136); window(102, 50); window(148, 50)
    # town gate: two stone posts and a wooden arch over the road
    rect(g, 160, 16, 48, 48, (0, 0, 0, 0))
    for x in (161, 197):
        rect(g, x, 24, 10, 40, '#8a8a96'); rect(g, x, 24, 10, 2, '#b0b0bc')
        for y in range(30, 64, 6):
            rect(g, x, y, 10, 1, '#6e6e7a')
    rect(g, 160, 18, 48, 8, FENCE); rect(g, 160, 18, 48, 2, '#c9a273'); rect(g, 160, 25, 48, 1, FENCE_DK)
    rect(g, 172, 26, 24, 1, FENCE_DK)
    for i, ch in enumerate('EXIT'):
        g.text((170 + i * 7, 18), ch, font=f, fill='#ffe070')
    return im


# ---- the hero: 16 x 24, one string per row ------------------------------------------------
HEAD_DOWN = ['................', '.....kkkkkk.....', '....khhhhhhk....', '...khhhhhhhhk...', '...khhhhhhhhk...',
             '...khhssssshk...', '...khsssssssk...', '...ksesssseSk...', '...kssssssssk...', '....kSssssSk....',
             '.....kkSSkk.....']
HEAD_UP = ['................', '.....kkkkkk.....', '....khhhhhhk....', '...khhhhhhhhk...', '...khhhhhhhhk...',
           '...khhhhhhhhk...', '...khhhhhhhhk...', '...khhhhhhhhk...', '...kShhhhhhSk...', '....kShhhhSk....',
           '.....kkSSkk.....']
HEAD_SIDE = ['................', '.....kkkkkk.....', '....khhhhhhk....', '...khhhhhhhhk...', '...khhhhhhhhk...',
             '...khhhhhssssk..', '...khhhhsssssk..', '...khhhsssseSk..', '...khhssssssk...', '....khSsssssk...',
             '.....kkSSkk.....']
BODY_FRONT = ['....kcccccck....', '...kccCccCcck...', '..kSccccccccSk..', '..kSccccccccSk..', '..kskccccccksk..',
              '...kkcccccckk...', '....kppppppk....']
BODY_SIDE = ['.....kcccck.....', '....kccccCck....', '....kccSSccck...', '....kccSSccck...', '....kccSscck....',
             '....kkcccckk....', '.....kppppk.....']
LEGS_FRONT = [['....kppkkppk....'] * 4 + ['....kbbkkbbk....', '....kkk..kkk....'],
              ['....kppkkppk....', '....kppkkppk....', '....kbbkkppk....', '....kkk.kppk....', '........kbbk....',
               '........kkk.....']]
LEGS_FRONT.append([r[::-1] for r in LEGS_FRONT[1]])
LEGS_SIDE = [['.....kppppk.....'] * 4 + ['.....kbbbbbk....', '.....kkkkkk.....'],
             ['....kppkkppk....', '...kppk..kppk...', '..kppk....kppk..', '..kbbk....kbbbk.', '..kkkk....kkkkk.',
              '................']]
LEGS_SIDE.append(LEGS_SIDE[0])

SKIN, SKIN_SH = (232, 203, 176), (197, 164, 139)            # sampled from ../pixel_art/idle.png
COLOURS = {'k': INK, 'h': '#1a1a24', 's': SKIN, 'S': SKIN_SH, 'e': '#1a1a24', 'c': '#20304a', 'C': '#2f4670',
           'p': (46, 53, 64), 'b': (126, 94, 66)}


def hero():
    im = Image.new('RGBA', (48, 96), (0, 0, 0, 0))
    g = ImageDraw.Draw(im)
    frames = {
        0: [HEAD_DOWN + BODY_FRONT + LEGS_FRONT[f] for f in range(3)],     # down
        2: [HEAD_SIDE + BODY_SIDE + LEGS_SIDE[f] for f in range(3)],       # right
        3: [HEAD_UP + BODY_FRONT + LEGS_FRONT[f] for f in range(3)],       # up
    }
    frames[1] = [[row[::-1] for row in fr] for fr in frames[2]]             # left = right, mirrored
    for d, fs in frames.items():
        for f, rows in enumerate(fs):
            assert len(rows) == 24 and all(len(r) == 16 for r in rows), (d, f)
            for y, row in enumerate(rows):
                for x, ch in enumerate(row):
                    if ch != '.':
                        px(g, f * 16 + x, d * 24 + y, COLOURS[ch])
    return im


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    tiles().save(OUT / 'tiles.png', optimize=True)
    hero().save(OUT / 'hero.png', optimize=True)
    print('wrote', OUT / 'tiles.png', OUT / 'hero.png')


if __name__ == '__main__':
    main()
