"""Lightmaps: a second UV map per baked object, a Cycles bake of the light reaching each surface
(direct + bounced, without the surface's own colour), and WebP files the 3D page multiplies in.

All atlases share one scale (stored on each object as `lightmap_scale`), so their brightness
stays comparable: the page sets lightMapIntensity from it.
"""
import math

import bpy
import numpy as np


def select_only(ob):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def lightmap_uvs(ob, margin=0.006):
    me = ob.data
    lm = me.uv_layers.get('Lightmap') or me.uv_layers.new(name='Lightmap')
    me.uv_layers.active = lm
    select_only(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=margin, area_weight=0.0,
                             correct_aspect=False, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    me.uv_layers.active = me.uv_layers['UVMap']


def bake(ob, size):
    """Bakes ob's light into a float image; returns it as an (h, w, 3) linear array, bottom row first."""
    img = bpy.data.images.new('LM_' + ob.name, size, size, alpha=False, float_buffer=True)
    for slot in ob.material_slots:
        nodes = slot.material.node_tree.nodes
        node = nodes.get('LM') or nodes.new('ShaderNodeTexImage')
        node.name = 'LM'
        node.image = img
        for n in nodes:
            n.select = False
        node.select = True
        nodes.active = node
    select_only(ob)
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=4, margin_type='EXTEND',
                        use_clear=True, target='IMAGE_TEXTURES', uv_layer='Lightmap')
    buf = np.empty(size * size * 4, dtype=np.float32)
    img.pixels.foreach_get(buf)
    return buf.reshape(size, size, 4)[..., :3].copy()


def soften(arr):
    """A 3x3 blur that only mixes covered pixels, to quiet the bake's sampling noise
    without darkening island edges."""
    mask = (arr.sum(axis=2) > 0).astype(np.float32)[..., None]
    k = np.array([1, 2, 1], dtype=np.float32)
    def conv(a):
        p = np.pad(a, ((1, 1), (1, 1), (0, 0)), mode='edge')
        a = p[:-2] * k[0] + p[1:-1] * k[1] + p[2:] * k[2]
        return a[:, :-2] * k[0] + a[:, 1:-1] * k[1] + a[:, 2:] * k[2]
    num, den = conv(arr * mask), conv(mask)
    return np.where(den > 0, num / np.maximum(den, 1e-6), arr)


def save_webp(arr, scale, path, quality=85):
    """Linear light / scale, sRGB-encoded (dark tones keep their precision), as an 8-bit WebP.
    The page loads it as an sRGB texture and sets lightMapIntensity = scale."""
    v = np.clip(arr / scale, 0.0, 1.0)
    s = np.where(v <= 0.0031308, 12.92 * v, 1.055 * np.power(v, 1 / 2.4) - 0.055)
    h, w, _ = s.shape
    img = bpy.data.images.new('OUT_' + path.rsplit('/', 1)[-1], w, h, alpha=False)
    img.colorspace_settings.name = 'Non-Color'
    rgba = np.concatenate([s, np.ones((h, w, 1), dtype=np.float32)], axis=2).astype(np.float32)
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = path
    img.file_format = 'WEBP'
    img.save(quality=quality)
    bpy.data.images.remove(img)
