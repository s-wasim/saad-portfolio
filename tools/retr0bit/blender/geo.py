"""Geometry kit for the arcade, in three.js coordinates (metres, Y up, the camera looks down -Z).

Parts are built in three.js space with three.js conventions (a plane faces +Z, a cylinder
stands on Y, BoxGeometry face order), so the numbers match the approved mockup. MeshBuilder
turns them into one Blender object, converting to Blender's Z-up space at the very end:
three (x, y, z) -> Blender (x, -z, y), a +90 degree turn about X.
"""
import math

import bpy
from mathutils import Matrix, Vector

TO_BLENDER = Matrix.Rotation(math.pi / 2, 4, 'X')


def T(x=0.0, y=0.0, z=0.0, rx=0.0, ry=0.0, rz=0.0, s=1.0):
    """A three.js transform: translate, then Euler XYZ (three's default order), then scale."""
    m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rz, 4, 'Z')
    if s != 1.0:
        sc = (s, s, s) if isinstance(s, (int, float)) else s
        m = m @ Matrix.Diagonal((*sc, 1.0))
    return m


class Part:
    """Faces with per-corner UVs and one material each. verts are Vectors in the part's own space."""

    def __init__(self):
        self.verts, self.faces = [], []      # faces: (vertex indices, uvs, material, smooth)

    def face(self, pts, uvs, mat, smooth=False):
        base = len(self.verts)
        self.verts.extend(Vector(p) for p in pts)
        self.faces.append((tuple(range(base, base + len(pts))), [tuple(u) for u in uvs], mat, smooth))
        return self


def quad(p, a, b, mat, uv=(0, 0, 1, 1)):
    """A rectangle from corner p along edges a and b (counter-clockwise seen from the front)."""
    p, a, b = Vector(p), Vector(a), Vector(b)
    u0, v0, u1, v1 = uv
    return [p, p + a, p + a + b, p + b], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], mat


def plane(w, h, mat, uv=(0, 0, 1, 1)):
    """three's PlaneGeometry: w x h in XY, centred, facing +Z."""
    pt = Part()
    pt.face(*quad((-w / 2, -h / 2, 0), (w, 0, 0), (0, h, 0), mat, uv))
    return pt


def box(w, h, d, mats, uvs=None):
    """three's BoxGeometry. mats: one name, or six in three's order (+x, -x, +y, -y, +z, -z).
    uvs: optional six (u0, v0, u1, v1) rectangles, for repeating textures."""
    mats = [mats] * 6 if isinstance(mats, str) else mats
    uvs = uvs or [(0, 0, 1, 1)] * 6
    x, y, z = w / 2, h / 2, d / 2
    pt = Part()
    pt.face(*quad((x, -y, z), (0, 0, -d), (0, h, 0), mats[0], uvs[0]))
    pt.face(*quad((-x, -y, -z), (0, 0, d), (0, h, 0), mats[1], uvs[1]))
    pt.face(*quad((-x, y, z), (w, 0, 0), (0, 0, -d), mats[2], uvs[2]))
    pt.face(*quad((-x, -y, -z), (w, 0, 0), (0, 0, d), mats[3], uvs[3]))
    pt.face(*quad((-x, -y, z), (w, 0, 0), (0, h, 0), mats[4], uvs[4]))
    pt.face(*quad((x, -y, -z), (-w, 0, 0), (0, h, 0), mats[5], uvs[5]))
    return pt


def prism(profile, depth, side_mat, edge_mat, uv_size):
    """A flat profile (x, y) extruded along +Z by depth (three's ExtrudeGeometry, no bevel).
    The two big faces get UVs = profile / uv_size; the thin edges use edge_mat."""
    pt = Part()
    sx, sy = uv_size
    front = [(x, y, depth) for x, y in profile]
    back = [(x, y, 0.0) for x, y in reversed(profile)]
    pt.face(front, [(x / sx, y / sy) for x, y in profile], side_mat)
    pt.face(back, [(x / sx, y / sy) for x, y in reversed(profile)], side_mat)
    n = len(profile)
    for i in range(n):
        (ax, ay), (bx, by) = profile[i], profile[(i + 1) % n]
        pt.face([(ax, ay, 0), (bx, by, 0), (bx, by, depth), (ax, ay, depth)], [(0, 0), (1, 0), (1, 1), (0, 1)], edge_mat)
    return pt


def cylinder(r_top, r_bottom, h, seg, mat, caps=True):
    """three's CylinderGeometry: axis Y, centred."""
    pt = Part()
    ring = lambda r, y: [(r * math.sin(2 * math.pi * i / seg), y, r * math.cos(2 * math.pi * i / seg)) for i in range(seg)]
    top, bot = ring(r_top, h / 2), ring(r_bottom, -h / 2)
    for i in range(seg):
        j = (i + 1) % seg
        pt.face([bot[i], bot[j], top[j], top[i]], [(i / seg, 0), ((i + 1) / seg, 0), ((i + 1) / seg, 1), (i / seg, 1)], mat, True)
    if caps:
        if r_top > 0:
            pt.face(top, [(0.5, 0.5)] * seg, mat)
        if r_bottom > 0:
            pt.face(bot[::-1], [(0.5, 0.5)] * seg, mat)
    return pt


def sphere(r, wseg, hseg, mat):
    pt = Part()
    def p(i, j):
        th, ph = 2 * math.pi * i / wseg, math.pi * j / hseg
        return (r * math.sin(ph) * math.sin(th), r * math.cos(ph), r * math.sin(ph) * math.cos(th))
    for j in range(hseg):
        for i in range(wseg):
            pts = [p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), p(i, j)]
            pt.face(pts, [(i / wseg, 1 - (j + 1) / hseg), ((i + 1) / wseg, 1 - (j + 1) / hseg),
                          ((i + 1) / wseg, 1 - j / hseg), (i / wseg, 1 - j / hseg)], mat, True)
    return pt


class MeshBuilder:
    """Collects parts placed with three.js transforms, relative to a pivot, into one mesh."""

    def __init__(self, pivot=Matrix.Identity(4)):
        self.inv = pivot.inverted()
        self.verts, self.faces, self.mats = [], [], []

    def add(self, part, m=Matrix.Identity(4)):
        m = self.inv @ m
        base = len(self.verts)
        self.verts.extend(TO_BLENDER @ (m @ v) for v in part.verts)
        for idx, uvs, mat, smooth in part.faces:
            if mat not in self.mats:
                self.mats.append(mat)
            self.faces.append((tuple(base + i for i in idx), uvs, self.mats.index(mat), smooth))
        return self

    def build(self, name, materials, collection):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(v) for v in self.verts], [], [f[0] for f in self.faces])
        uv = me.uv_layers.new(name='UVMap')
        loop = 0
        for poly, (idx, uvs, mi, smooth) in zip(me.polygons, self.faces):
            poly.material_index = mi
            poly.use_smooth = smooth
            for k in range(poly.loop_total):
                uv.data[poly.loop_start + k].uv = uvs[k]
        for m in self.mats:
            me.materials.append(materials(m))
        me.validate()
        ob = bpy.data.objects.new(name, me)
        collection.objects.link(ob)
        return ob


def empty(name, collection, pos3=(0, 0, 0), ry=0.0, scale=1.0, parent=None):
    """An empty at a three.js position, turned ry about three's Y (Blender's Z)."""
    ob = bpy.data.objects.new(name, None)
    ob.empty_display_size = 0.2
    collection.objects.link(ob)
    ob.location = TO_BLENDER @ Vector(pos3)
    ob.rotation_euler = (0, 0, ry)
    ob.scale = (scale, scale, scale)
    if parent:
        ob.parent = parent
        ob.matrix_parent_inverse = Matrix.Identity(4)
        ob.location = TO_BLENDER @ Vector(pos3)
    return ob


def place(ob, pos3, ry=0.0, parent=None):
    """Put a built object at a three.js position (its pivot), optionally under a parent (no inverse)."""
    ob.location = TO_BLENDER @ Vector(pos3)
    ob.rotation_euler = (0, 0, ry)
    if parent:
        ob.parent = parent
        ob.matrix_parent_inverse = Matrix.Identity(4)
    return ob
