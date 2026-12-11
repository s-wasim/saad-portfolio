"""Builds the Retr0Bit arcade (storefront, room, three cabinets) from the approved mockup
(docs/retr0bit-mockup/index.html), bakes its lighting, and exports the two GLBs the page loads.

    blender -b --factory-startup --python tools/retr0bit/blender/build_arcade.py -- \
        --tex retr0bit/assets/tex --out retr0bit/assets [--samples 256]

Writes arcade-street.glb, arcade-interior.glb and lm/*.webp under --out, and saves the
scene to tools/retr0bit/build/arcade.blend. Everything is placed in three.js coordinates
(see geo.py); the numbers are the mockup's.

The GLB contract (what retr0bit/js/scene.js binds to):
  street:   Storefront (baked), StreetGlow, Door_L, Door_R (origin at the hinge; open = turn
            +1.45 / -1.45 rad about Y, inward), Logo_Front (empty, scale = logo height in m),
            Cam_street(_look), Cam_inside(_look)
  interior: Room (baked), RoomGlow, Machine_1..3 (each: Cabinet_n baked, Glow_n, Screen_n),
            Logo_Back, Cam_m1..m3(_look), Cam_mid(_look)
  materials: px_<texture> (assets/tex/<texture>.png), col_<name> (plain colour),
            glow_<name> (unlit; extras: color, boost <= 1.35, tex for textured ones), glass_door
  baked objects carry extras.lightmap = "lm/<atlas>.webp", extras.lightmap_scale and TEXCOORD_1.
"""
import argparse
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bake  # noqa: E402
import geo  # noqa: E402
from geo import T, box, cylinder, plane, prism, sphere, quad, Part, MeshBuilder  # noqa: E402

W, D, H, DW, DH = 9.0, 13.0, 3.4, 2.0, 2.4
FW, FH = 16.0, 6.0
PI = math.pi

MACHINES = [  # (n, position, three ry, colours)
    (1, (0, 0, -D + 0.55), 0.0, dict(side='px_side-1', marquee='marquee-1', marquee_boost=1.0, glow='#ff3d8b', edge=0.7,
                                    pool=0.7, trim='#120a1c', body='#513e89', panel='#1d1228', a='#ff3d8b', b='#ffb347')),
    (2, (W / 2 - 0.55, 0, -7.5), -PI / 2, dict(side='px_side-2', marquee='marquee-2', marquee_boost=1.0, glow='#e05a7a',
                                              edge=0.6, pool=0.6, trim='#141032', body='#24164a', panel='#141032',
                                              a='#e05a7a', b='#ffa840')),
    (3, (-W / 2 + 0.55, 0, -7.5), PI / 2, dict(side='px_side-3', marquee='marquee-3', marquee_boost=0.55, glow='#f2c230',
                                              edge=0.15, pool=0.25, trim='#2a2a2e', body='#2e2e33', panel='#3a3a40',
                                              a='#55555c', b='#55555c')),
]
COLOURS = {'ceiling': '#140f1c', 'paint': '#3a1d4f', 'paint_side': '#1d3a4a', 'front': '#2a1838', 'frame': '#111111',
           'shade': '#2a2a2a', 'cord': '#111111', 'awning': '#c8306a', 'lamp': '#1a1a22', 'doorframe': '#e9dcc0',
           'coin': '#4a4a52', 'bezel': '#060606', 'stick': '#bbbbbb'}
GLOWS = {'strip': ('#2fe6d0', 0.8, 3.0), 'streetlamp': ('#ffe2b0', 1.2, 12.0),
         'lamp_warm': ('#ffb36b', 1.1, 8.0), 'lamp_pink': ('#ffc2e0', 1.1, 8.0), 'lamp_blue': ('#bfe8ff', 1.1, 8.0)}
BULBS = ['#ff4f8b', '#ffd23f', '#33d1e6', '#8a6bff', '#4fe08a']


def srgb(hexstr):
    c = [int(hexstr[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


class Materials:
    def __init__(self, tex_dir):
        self.tex_dir, self.cache = tex_dir, {}

    def __call__(self, name):
        if name not in self.cache:
            self.cache[name] = self.make(name)
        return self.cache[name]

    def make(self, name):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        bsdf = nt.nodes.get('Principled BSDF')
        out = nt.nodes.get('Material Output')
        if name.startswith('px_'):
            tex = nt.nodes.new('ShaderNodeTexImage')
            tex.image = bpy.data.images.load(os.path.join(self.tex_dir, name[3:] + '.png'), check_existing=True)
            tex.interpolation = 'Closest'
            nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
            bsdf.inputs['Roughness'].default_value = 0.85
        elif name.startswith('col_'):
            bsdf.inputs['Base Color'].default_value = (*srgb(COLOURS[name[4:]]), 1)
            bsdf.inputs['Roughness'].default_value = 0.8
        elif name.startswith('glass'):
            bsdf.inputs['Base Color'].default_value = (*srgb('#cfe6ff'), 1)
            bsdf.inputs['Alpha'].default_value = 0.14
        elif name.startswith('glow_'):
            colour, boost, strength, texname = self.glow_spec(name)
            nt.nodes.remove(bsdf)
            em = nt.nodes.new('ShaderNodeEmission')
            em.inputs['Color'].default_value = (*srgb(colour), 1)
            em.inputs['Strength'].default_value = strength
            nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
            m['color'], m['boost'] = colour, boost
            if texname:
                m['tex'] = texname
        return m

    @staticmethod
    def glow_spec(name):
        key = name[5:]
        if key in GLOWS:
            return (*GLOWS[key], None)
        if key.startswith('bulb_'):
            return BULBS[int(key[5:])], 1.15, 4.0, None
        kind, n = key.rsplit('_', 1)
        spec = MACHINES[int(n) - 1][3]
        if kind == 'marquee':
            return '#ffffff', spec['marquee_boost'], 1.5 * spec['marquee_boost'], spec['marquee']
        if kind == 'edge':
            return spec['glow'], spec['edge'], 2.0 * spec['edge'], None
        if kind == 'slot':
            return spec['glow'], 1.0, 1.0, None
        if kind == 'start':
            return spec['b'], 1.0, 0.5, None
        if kind == 'screen':
            return '#0b0820' if n != '3' else '#030303', 1.0, 0.0, None
        raise KeyError(name)


def col(name, hexstr):
    COLOURS[name] = hexstr
    return 'col_' + name


# ---- the cabinet (machine-local: front faces +Z, floor at y = 0) ---------------------------

def cabinet(n, spec):
    w, d = 0.78, 0.82
    body, trim, panel = col('body_%d' % n, spec['body']), col('trim_%d' % n, spec['trim']), col('panel_%d' % n, spec['panel'])
    btn_a, btn_b = col('btna_%d' % n, spec['a']), col('btnb_%d' % n, spec['b'])
    cab, glow, scr = MeshBuilder(), MeshBuilder(), MeshBuilder()
    profile = [(0, 0), (d, 0), (d, 0.95), (d - 0.28, 1.05), (d - 0.16, 1.62), (d - 0.08, 1.9), (0, 1.9)]
    side = prism(profile, 0.035, spec['side'], trim, (d, 1.9))
    for k in (-1, 1):
        cab.add(side, T(-w / 2 if k < 0 else w / 2 + 0.035, 0, -d / 2, ry=-PI / 2))
    cab.add(box(w, 1.9, 0.04, body), T(0, 0.95, -d / 2 + 0.02))
    cab.add(box(w, 0.03, d - 0.04, body), T(0, 1.885, 0))
    cab.add(box(w, 0.95, 0.04, body), T(0, 0.475, d / 2 - 0.02))
    cab.add(box(0.26, 0.2, 0.01, 'col_coin'), T(0, 0.62, d / 2 + 0.006))
    glow.add(box(0.03, 0.06, 0.012, 'glow_slot_%d' % n), T(0.07, 0.64, d / 2 + 0.01))
    pm = T(0, 1.0, d / 2 - 0.14, rx=0.32)
    cab.add(box(w, 0.05, 0.32, panel), pm)
    for x, mat in ((0.06, btn_a), (0.15, btn_b)):
        cab.add(cylinder(0.022, 0.022, 0.02, 12, mat), pm @ T(x, 0.035, 0.02))
    glow.add(cylinder(0.022, 0.022, 0.02, 12, 'glow_start_%d' % n), pm @ T(0.24, 0.035, 0.02))
    cab.add(cylinder(0.008, 0.008, 0.08, 8, 'col_stick'), pm @ T(-0.18, 0.05, 0.02))
    cab.add(sphere(0.026, 12, 8, btn_b), pm @ T(-0.18, 0.1, 0.02))
    cab.add(box(w, 0.6, 0.04, 'col_bezel'), T(0, 1.36, d / 2 - 0.24, rx=-0.2))
    scr.add(plane(0.6, 0.45, 'glow_screen_%d' % n), T(0, 1.365, d / 2 - 0.215 + 0.002, rx=-0.2))
    cab.add(box(w, 0.24, 0.08, body), T(0, 1.78, d / 2 - 0.15))
    glow.add(plane(w - 0.06, 0.2, 'glow_marquee_%d' % n), T(0, 1.78, d / 2 - 0.105 + 0.001))
    for k in (-1, 1):
        glow.add(box(0.012, 0.95, 0.012, 'glow_edge_%d' % n), T(k * (w / 2 + 0.024), 0.475, d / 2 + 0.002))
    if n == 3:  # caution tape across the dark screen
        for rz, dy in ((0.4, 0.3), (-0.35, -0.25)):
            cab.add(plane(0.95, 0.06, 'px_tape', (0, 0, 3, 1)), T(0, 1.38 + dy * 0.1, 0.41 - 0.19 + 0.012, rx=-0.2, rz=rz))
    return cab, glow, scr


# ---- the room ----------------------------------------------------------------------------

def room(rb, rg):
    rb.add(plane(W, D + 0.2, 'px_carpet', (0, 0, 6, 9)), T(0, 0, -D / 2, rx=-PI / 2))
    rb.add(plane(W, D, 'col_ceiling'), T(0, H, -D / 2, rx=PI / 2))
    rb.add(box(W, H, 0.1, 'col_paint'), T(0, H / 2, -D - 0.05))
    for k in (-1, 1):
        rb.add(box(0.1, H, D, 'col_paint_side'), T(k * (W / 2 + 0.05), H / 2, -D / 2))
        rb.add(box(0.04, 1.1, D, 'px_wood', [(0, 0, 9, 1)] * 6), T(k * (W / 2 - 0.02), 0.55, -D / 2))
        rg.add(box(0.03, 0.025, D - 0.1, 'glow_strip'), T(k * (W / 2 - 0.05), 1.115, -D / 2))
    rb.add(box(W, 1.1, 0.04, 'px_wood', [(0, 0, 6, 1)] * 6), T(0, 0.55, -D + 0.02))
    rg.add(box(W - 0.1, 0.025, 0.03, 'glow_strip'), T(0, 1.115, -D + 0.05))
    # the front wall inside, round the doorway
    for k in (-1, 1):
        rb.add(box((W - DW) / 2, H, 0.2, 'col_front'), T(k * (W + DW) / 4, H / 2, 0.1))
    rb.add(box(DW, H - DH, 0.2, 'col_front'), T(0, DH + (H - DH) / 2, 0.1))
    # posters beside their machines
    for tex, x, z, ry in (('launcher', W / 2 - 0.02, -9.2, -PI / 2), ('launcher', W / 2 - 0.02, -5.8, -PI / 2),
                          ('soon', -W / 2 + 0.02, -9.2, PI / 2), ('soon', -W / 2 + 0.02, -5.8, PI / 2),
                          ('rpg', -2.2, -D + 0.02, 0), ('rpg', 2.2, -D + 0.02, 0)):
        rb.add(box(0.66, 0.86, 0.03, 'col_frame'), T(x, 1.95, z, ry=ry))
        rb.add(plane(0.6, 0.8, 'px_poster-' + tex), T(x + math.sin(ry) * 0.02, 1.95, z + math.cos(ry) * 0.02, ry=ry))
    # hanging lamps (their light is in LIGHTS)
    for x, z, glowname in ((0, -D + 1.9, 'lamp_warm'), (W / 2 - 1.6, -7.5, 'lamp_pink'),
                           (-W / 2 + 1.6, -7.5, 'lamp_blue'), (0, -4, 'lamp_warm')):
        rb.add(cylinder(0, 0.22, 0.2, 20, 'col_shade', caps=False), T(x, H - 0.55, z))
        rb.add(cylinder(0.006, 0.006, 0.45, 6, 'col_cord'), T(x, H - 0.22, z))
        rg.add(sphere(0.05, 12, 8, 'glow_' + glowname), T(x, H - 0.64, z))
    # string lights along the top of the walls
    bulb, i = None, 0
    def row(ax, az, bx, bz, n):
        nonlocal i
        for j in range(n + 1):
            t = j / n
            y = H - 0.18 - abs(math.sin(t * PI * n / 3)) * 0.12
            rg.add(sphere(0.03, 8, 6, 'glow_bulb_%d' % (i % 5)), T(ax + (bx - ax) * t, y, az + (bz - az) * t))
            i += 1
    row(-W / 2 + 0.15, -0.3, -W / 2 + 0.15, -D + 0.15, 30)
    row(-W / 2 + 0.15, -D + 0.15, W / 2 - 0.15, -D + 0.15, 22)
    row(W / 2 - 0.15, -D + 0.15, W / 2 - 0.15, -0.3, 30)


# ---- the street ---------------------------------------------------------------------------

def street(sb, sg):
    # the shopfront: three pieces round the doorway, UVs cut from the one 16 x 6 m texture
    f = Part()
    z = 0.22
    for x0, x1, y0, y1 in ((-FW / 2, -DW / 2, 0, FH), (DW / 2, FW / 2, 0, FH), (-DW / 2, DW / 2, DH, FH)):
        f.face(*quad((x0, y0, z), (x1 - x0, 0, 0), (0, y1 - y0, 0), 'px_facade',
                     ((x0 + FW / 2) / FW, y0 / FH, (x1 + FW / 2) / FW, y1 / FH)))
    sb.add(f)
    sb.add(box(3.4, 0.05, 0.9, ['col_awning', 'col_awning', 'px_awning', 'col_awning', 'px_awning', 'col_awning']),
           T(0, DH + 0.35, 0.65, rx=0.35))
    sb.add(plane(3.4, 0.18, 'px_awning'), T(0, DH + 0.12, 1.08))
    sb.add(plane(30, 14, 'px_paving', (0, 0, 15, 7)), T(0, -0.01, 7, rx=-PI / 2))
    sb.add(cylinder(0.05, 0.07, 4.8, 10, 'col_lamp'), T(-4.5, 2.4, 4.4))
    sb.add(box(0.5, 0.12, 0.3, 'col_lamp'), T(-4.3, 4.75, 4.3))
    sg.add(plane(0.4, 0.2, 'glow_streetlamp'), T(-4.3, 4.68, 4.3, rx=PI / 2))


def door(s):
    """s = -1 left, +1 right. Built about its hinge, at the outer edge of the doorway."""
    hinge = T(s * DW / 2, DH / 2, 0.12)
    b = MeshBuilder(hinge)
    cx, pw = -s * DW / 4, DW / 2
    for w, h, x, y in ((pw, 0.12, cx, DH / 2 - 0.06), (pw, 0.36, cx, -DH / 2 + 0.18), (0.08, DH, cx - pw / 2 + 0.04, 0),
                       (0.08, DH, cx + pw / 2 - 0.04, 0), (0.04, 0.5, cx + s * (pw / 2 - 0.16), 0)):
        b.add(box(w, h, 0.06, 'col_doorframe'), hinge @ T(x, y, 0))
    b.add(plane(pw - 0.16, DH - 0.48, 'glass_door'), hinge @ T(cx, 0.12, 0.001))
    b.add(plane(pw - 0.16, DH - 0.48, 'glass_door'), hinge @ T(cx, 0.12, -0.001, ry=PI))
    return b, (s * DW / 2, DH / 2, 0.12)


# ---- lights (for the bake only; the page has none) ------------------------------------------

def light(kind, name, pos3, colour, watts, target3=None, half_angle=0.75, blend=0.6, radius=0.05):
    data = bpy.data.lights.new(name, kind)
    data.color = srgb(colour)
    data.energy = watts
    data.shadow_soft_size = radius
    if kind == 'SPOT':
        data.spot_size = 2 * half_angle
        data.spot_blend = blend
    ob = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = geo.TO_BLENDER @ Vector(pos3)
    if target3:
        d = geo.TO_BLENDER @ Vector(target3) - ob.location
        ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return ob


def watts(candela, decay, dist):
    """Blender watts matching a mockup three.js light of `candela` with falloff 1/d^decay, at `dist`
    (three lights a surface at I/(pi d^decay); Cycles at P/(4 pi^2 d^2))."""
    return 4 * PI * candela * dist ** (2 - decay)


def lights():
    # the mockup's lights (docs/retr0bit-mockup/index.html lines 225, 294, 353, 375-381), converted
    for name, x, z, tx, tz, cd, colour in (('Lamp_m1', 0, -D + 1.9, 0, -D + 0.8, 26, '#ffb36b'),
                                           ('Lamp_m2', W / 2 - 1.6, -7.5, W / 2 - 0.6, -7.5, 11, '#ffc2e0'),
                                           ('Lamp_m3', -W / 2 + 1.6, -7.5, -W / 2 + 0.6, -7.5, 12, '#bfe8ff'),
                                           ('Lamp_aisle', 0, -4, 0, -4.5, 10, '#ffb36b')):
        light('SPOT', name, (x, H - 0.62, z), colour, watts(cd, 1.4, 2.8), (tx, 0, tz))
    light('SPOT', 'Street_lamp', (-4.5, 4.6, 4.2), '#ffcf8a', watts(40, 1.3, 5.5), (-1, 0, 0.3), half_angle=0.7, radius=0.15)
    # the logo's light pulses at 0.8 on average
    light('POINT', 'Logo_front_light', (0.15, FH - 1.43, 0.9), '#ff3d8b', watts(6 * 0.8, 1.8, 1.5), radius=0.3)
    light('POINT', 'Logo_back_light', (0.1, 2.62, -D + 0.68), '#ff3d8b', watts(1.6 * 0.8, 1.8, 1.5), radius=0.2)
    for n, pos, ry, spec in MACHINES:
        m = T(*pos, ry=ry)
        light('POINT', 'Pool_%d' % n, tuple(m @ Vector((0, 0.06, 0.41 + 0.7))), spec['glow'], watts(spec['pool'], 2, 1), radius=0.2)
        light('POINT', 'Marquee_%d' % n, tuple(m @ Vector((0, 1.95, 0.41 + 0.4))), spec['glow'], watts(spec['pool'] * 0.6, 2, 1), radius=0.2)
    # the mockup's hemisphere fill is added at runtime (it reaches through walls, which a bake can't);
    # the world here is only a faint night sky for the street
    world = bpy.data.worlds.new('night')
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (*srgb('#4a3c70'), 1)
    bg.inputs['Strength'].default_value = 0.03
    bpy.context.scene.world = world


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('--tex', default='retr0bit/assets/tex')
    ap.add_argument('--out', default='retr0bit/assets')
    ap.add_argument('--samples', type=int, default=256)
    ap.add_argument('--no-bake', action='store_true', help='geometry and export only (lightmaps from the last bake)')
    args = ap.parse_args(argv)
    tex, out = os.path.abspath(args.tex), os.path.abspath(args.out)
    os.makedirs(os.path.join(out, 'lm'), exist_ok=True)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    mats = Materials(tex)
    cs, ci = bpy.data.collections.new('street'), bpy.data.collections.new('interior')
    sc.collection.children.link(cs)
    sc.collection.children.link(ci)

    sb, sg = MeshBuilder(), MeshBuilder()
    street(sb, sg)
    store = sb.build('Storefront', mats, cs)
    sg.build('StreetGlow', mats, cs)
    for s, name in ((-1, 'Door_L'), (1, 'Door_R')):
        b, hinge = door(s)
        geo.place(b.build(name, mats, cs), hinge)
    geo.empty('Logo_Front', cs, (0, FH - 1.43, 0.3), scale=1.15)
    for name, p in (('Cam_street', (0, 1.7, 7.2)), ('Cam_street_look', (0, 2.1, 0)),
                    ('Cam_inside', (0, 1.62, -0.8)), ('Cam_inside_look', (0, 1.25, -D))):
        geo.empty(name, cs, p)

    rb, rg = MeshBuilder(), MeshBuilder()
    room(rb, rg)
    room_ob = rb.build('Room', mats, ci)
    rg.build('RoomGlow', mats, ci)
    cabinets = []
    for n, pos, ry, spec in MACHINES:
        root = geo.empty('Machine_%d' % n, ci, pos, ry=ry)
        cab, glow, scr = cabinet(n, spec)
        cabinets.append(geo.place(cab.build('Cabinet_%d' % n, mats, ci), (0, 0, 0), parent=root))
        geo.place(glow.build('Glow_%d' % n, mats, ci), (0, 0, 0), parent=root)
        geo.place(scr.build('Screen_%d' % n, mats, ci), (0, 0, 0), parent=root)
        m = T(*pos, ry=ry)
        screen_c, normal = Vector((0, 1.365, 0.195)), Vector((0, math.sin(0.2), math.cos(0.2)))
        geo.empty('Cam_m%d' % n, ci, tuple(m @ (screen_c + normal * 0.85)))
        geo.empty('Cam_m%d_look' % n, ci, tuple(m @ screen_c))
    geo.empty('Logo_Back', ci, (0, 2.62, -D + 0.08), scale=0.62)
    geo.empty('Cam_mid', ci, (0, 1.6, -6.2))
    geo.empty('Cam_mid_look', ci, (0, 1.3, -D))
    lights()

    baked = [(store, 'street', 1024), (room_ob, 'room', 2048)] + [(c, 'cabinet-%d' % (i + 1), 1024) for i, c in enumerate(cabinets)]
    for ob, atlas, _ in baked:
        bake.lightmap_uvs(ob)
        ob['lightmap'] = 'lm/%s.webp' % atlas
    if not args.no_bake:
        sc.render.engine = 'CYCLES'
        sc.cycles.device = 'CPU'
        sc.cycles.samples = args.samples
        sc.render.bake.margin = 4
        for o in (bpy.data.objects['Door_L'], bpy.data.objects['Door_R']):
            o.hide_render = True                       # bake as if the doors were open
        for o in bpy.data.objects:                     # glows light the room but cast no shadow (as in
            if o.name.startswith(('Glow_', 'Screen_', 'RoomGlow', 'StreetGlow')):   # the mockup): a lamp's
                o.visible_shadow = False               # light sits inside its own bulb
        results = {}
        for ob, atlas, size in baked:
            print('baking', atlas, flush=True)
            results[atlas] = bake.soften(bake.bake(ob, size))
        covered = [a[a.sum(axis=2) > 0] for a in results.values()]
        import numpy as np
        scale = float(max(np.percentile(c, 99.5) for c in covered if len(c)))
        for ob, atlas, _ in baked:
            bake.save_webp(results[atlas], scale, os.path.join(out, 'lm', atlas + '.webp'))
        sc['lightmap_scale'] = scale
        print('lightmap scale', scale, flush=True)
    scale = float(sc.get('lightmap_scale', 1.0))
    for ob, _, _ in baked:
        ob['lightmap_scale'] = scale

    build = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'build')
    os.makedirs(build, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(os.path.join(build, 'arcade.blend')))
    for coll, fname in ((cs, 'arcade-street.glb'), (ci, 'arcade-interior.glb')):
        for o in bpy.context.view_layer.objects:
            o.select_set(o.name in coll.all_objects)
        bpy.ops.export_scene.gltf(filepath=os.path.join(out, fname), export_format='GLB', use_selection=True,
                                  export_image_format='NONE', export_extras=True, export_lights=False,
                                  export_cameras=False, export_apply=True, export_yup=True,
                                  export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6)
    print('done', flush=True)


if __name__ == '__main__':
    main()
