"""Runs inside Blender. Builds and renders every shot of an "In this town" story.

    blender -b --factory-startup -P blender_scene.py -- plan.json out_dir

plan.json holds the story's shots (from stories/town.json) with a "duration" in seconds
added to each. Every shot is built from scratch and rendered to out_dir/shot_XX.mp4.

Action and camera times are fractions of the shot: 0 is the start, 1 is the end.
"""
import json
import math
import random
import sys

import bmesh
import bpy
from mathutils import Vector

FPS = 30
RES = (1080, 1920)

# ---------------------------------------------------------------- palette

COLORS = {
    "red": (0.85, 0.18, 0.16), "blue": (0.16, 0.42, 0.86), "green": (0.22, 0.68, 0.3),
    "yellow": (0.98, 0.82, 0.18), "orange": (0.97, 0.52, 0.14), "purple": (0.55, 0.3, 0.8),
    "pink": (0.95, 0.5, 0.7), "white": (0.95, 0.95, 0.95), "black": (0.06, 0.06, 0.07),
    "gray": (0.5, 0.5, 0.52), "brown": (0.45, 0.28, 0.16), "teal": (0.1, 0.65, 0.65),
    "navy": (0.1, 0.15, 0.35), "skin": (0.98, 0.8, 0.62), "skin2": (0.82, 0.6, 0.42),
    "skin3": (0.55, 0.36, 0.22), "pale": (0.85, 0.88, 0.9), "darkgray": (0.2, 0.2, 0.22),
}
SHIRTS = ["red", "blue", "green", "orange", "purple", "pink", "teal", "yellow", "white"]
PANTS = ["navy", "darkgray", "brown", "black", "blue", "gray"]
SKINS = ["skin", "skin2", "skin3"]

_night = False


def rgb(name_or_rgb):
    c = COLORS[name_or_rgb] if isinstance(name_or_rgb, str) else tuple(name_or_rgb)
    if _night:
        # Moonlit look: darker, shifted blue. Anything marked "glow" skips this.
        c = (c[0] * 0.5, c[1] * 0.55, c[2] * 0.68 + 0.05)
    return c


_mats = {}


def mat(color, glow=False):
    key = (color if isinstance(color, str) else tuple(color), glow, _night)
    if key not in _mats:
        m = bpy.data.materials.new(f"m{len(_mats)}")
        c = (COLORS[color] if isinstance(color, str) else color) if glow else rgb(color)
        m.diffuse_color = (*c, 1.0)
        m.roughness = 0.6
        _mats[key] = m
    return _mats[key]


# ---------------------------------------------------------------- geometry helpers

_meshes = {}


def _box_mesh(size, bevel, pivot):
    key = (tuple(round(s, 3) for s in size), round(bevel, 3), pivot)
    if key in _meshes:
        return _meshes[key]
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if pivot == "top":  # origin at the top face, so limbs swing from the shoulder or hip
        bmesh.ops.translate(bm, vec=Vector((0, 0, -size[2] / 2)), verts=bm.verts)
    elif pivot == "bottom":
        bmesh.ops.translate(bm, vec=Vector((0, 0, size[2] / 2)), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect="EDGES", profile=0.5)
    me = bpy.data.meshes.new("box")
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = False
    _meshes[key] = me
    return me


def link(obj, parent=None):
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def box(size, loc=(0, 0, 0), color="white", bevel=0.0, pivot="center", parent=None, rot=(0, 0, 0), glow=False):
    obj = bpy.data.objects.new("box", _box_mesh(size, bevel, pivot))
    obj.data = obj.data  # shared mesh; material goes on the object slot
    obj.location = loc
    obj.rotation_euler = rot
    link(obj, parent)
    obj.material_slots  # ensure slots exist
    if not obj.data.materials:
        obj.data.materials.append(None)
    obj.material_slots[0].link = "OBJECT"
    obj.material_slots[0].material = mat(color, glow)
    return obj


def cylinder(radius, depth, loc, color, verts=8, parent=None, glow=False):
    key = ("cyl", round(radius, 3), round(depth, 3), verts)
    if key not in _meshes:
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=radius, radius2=radius, depth=depth)
        me = bpy.data.meshes.new("cyl")
        bm.to_mesh(me)
        bm.free()
        _meshes[key] = me
    obj = bpy.data.objects.new("cyl", _meshes[key])
    obj.location = loc
    link(obj, parent)
    obj.data.materials.append(None) if not obj.data.materials else None
    obj.material_slots[0].link = "OBJECT"
    obj.material_slots[0].material = mat(color, glow)
    return obj


def ico(radius, loc, color, subdiv=1, parent=None, glow=False):
    key = ("ico", round(radius, 3), subdiv)
    if key not in _meshes:
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=radius)
        me = bpy.data.meshes.new("ico")
        bm.to_mesh(me)
        bm.free()
        _meshes[key] = me
    obj = bpy.data.objects.new("ico", _meshes[key])
    obj.location = loc
    link(obj, parent)
    obj.data.materials.append(None) if not obj.data.materials else None
    obj.material_slots[0].link = "OBJECT"
    obj.material_slots[0].material = mat(color, glow)
    return obj


def roof(w, d, h, loc, color):
    key = ("roof", round(w, 2), round(d, 2), round(h, 2))
    if key not in _meshes:
        bm = bmesh.new()
        hw, hd = w / 2, d / 2
        v = [bm.verts.new(p) for p in [(-hw, -hd, 0), (hw, -hd, 0), (hw, hd, 0), (-hw, hd, 0), (-hw, 0, h), (hw, 0, h)]]
        for f in [(0, 1, 5, 4), (2, 3, 4, 5), (0, 4, 3), (1, 2, 5), (0, 3, 2, 1)]:
            bm.faces.new([v[i] for i in f])
        me = bpy.data.meshes.new("roof")
        bm.to_mesh(me)
        bm.free()
        _meshes[key] = me
    obj = bpy.data.objects.new("roof", _meshes[key])
    obj.location = loc
    link(obj)
    obj.data.materials.append(None) if not obj.data.materials else None
    obj.material_slots[0].link = "OBJECT"
    obj.material_slots[0].material = mat(color)
    return obj


def curve_line(points, thickness, color, parent=None):
    cu = bpy.data.curves.new("line", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = thickness
    cu.bevel_resolution = 2
    sp = cu.splines.new("POLY")
    sp.points.add(len(points) - 1)
    for p, co in zip(sp.points, points):
        p.co = (*co, 1)
    cu.materials.append(mat(color, glow=True))
    obj = bpy.data.objects.new("line", cu)
    return link(obj, parent)


def text_obj(body, loc, size, color, rot=(math.pi / 2, 0, 0), parent=None, glow=True):
    cu = bpy.data.curves.new("txt", "FONT")
    cu.body = body
    cu.size = size
    cu.extrude = 0.02
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    cu.materials.append(mat(color, glow))
    obj = bpy.data.objects.new("txt", cu)
    obj.location = loc
    obj.rotation_euler = rot
    return link(obj, parent)


def empty(name, loc=(0, 0, 0), parent=None):
    obj = bpy.data.objects.new(name, None)
    obj.location = loc
    return link(obj, parent)


# ---------------------------------------------------------------- keyframes

def frame(t, dur):
    """Fraction of the shot -> frame number."""
    return 1 + round(max(0.0, min(1.0, t)) * dur * FPS)


def key(obj, path, f, value=None, index=-1, interp="BEZIER"):
    if value is not None:
        if index >= 0:
            getattr(obj, path)[index] = value
        else:
            setattr(obj, path, value)
    obj.keyframe_insert(path, frame=f, index=index)
    ad = obj.animation_data
    if ad and ad.action:
        for fc in _fcurves(ad.action):
            if fc.data_path == path and (index < 0 or fc.array_index == index):
                for kp in fc.keyframe_points:
                    if abs(kp.co[0] - f) < 0.5:
                        kp.interpolation = interp


def _fcurves(action):
    # Blender 4.4+ layered actions keep fcurves in channelbags; older ones on the action.
    if hasattr(action, "fcurves") and action.fcurves is not None and len(action.fcurves):
        return list(action.fcurves)
    out = []
    for layer in getattr(action, "layers", []):
        for strip in layer.strips:
            for bag in getattr(strip, "channelbags", []):
                out.extend(bag.fcurves)
    return out


# ---------------------------------------------------------------- characters

EXPRESSIONS = ["neutral", "happy", "scared", "shocked", "angry", "creepy", "sad"]


class Character:
    def __init__(self, cid, spec, pos, facing, dur, rng):
        self.id = cid
        self.dur = dur
        self.spec = spec
        shirt = spec.get("shirt") or rng.choice(SHIRTS)
        pants = spec.get("pants") or rng.choice(PANTS)
        skin = spec.get("skin") or rng.choice(SKINS)
        scale = spec.get("scale", 1.0)
        self.root = empty(f"char_{cid}", (pos[0], pos[1], 0))
        self.root.scale = (scale, scale, scale)
        self.root.rotation_euler.z = facing
        self.bob = empty("bob", parent=self.root)
        b = self.bob
        # Our own chunky proportions: big head, short legs.
        self.leg_l = box((0.46, 0.5, 0.85), (-0.25, 0, 0.85), pants, 0.04, "top", b)
        self.leg_r = box((0.46, 0.5, 0.85), (0.25, 0, 0.85), pants, 0.04, "top", b)
        self.torso = box((1.0, 0.55, 0.95), (0, 0, 1.3), shirt, 0.06, "center", b)
        self.arm_l = box((0.36, 0.42, 0.9), (-0.7, 0, 1.75), skin if spec.get("short_sleeves") else shirt, 0.05, "top", b)
        self.arm_r = box((0.36, 0.42, 0.9), (0.7, 0, 1.75), skin if spec.get("short_sleeves") else shirt, 0.05, "top", b)
        for arm in (self.arm_l, self.arm_r):
            box((0.34, 0.4, 0.22), (0, 0, -0.8), skin, 0.05, "center", arm)  # hand
        self.head_pivot = empty("neck", (0, 0, 1.78), b)
        self.head = box((1.0, 0.9, 0.95), (0, 0, 0.5), skin, 0.12, "center", self.head_pivot)
        hair = spec.get("hair", rng.choice(["black", "brown", "yellow", "orange", "black"]))
        if hair != "none":
            box((1.04, 0.94, 0.25), (0, 0.02, 0.95), hair, 0.08, "center", self.head_pivot)
        if spec.get("hat"):
            box((1.1, 1.0, 0.12), (0, 0, 1.08), spec["hat"], 0.03, "center", self.head_pivot)
            box((0.8, 0.8, 0.45), (0, 0.04, 1.32), spec["hat"], 0.05, "center", self.head_pivot)
        if spec.get("glow_eyes"):
            spec.setdefault("eyes_color", "red")
        self.faces = {}
        for e in EXPRESSIONS:
            self.faces[e] = self._build_face(e, spec.get("eyes_color"))
        self.expression = spec.get("face", "neutral")
        for e, obj in self.faces.items():
            obj.scale = (1, 1, 1) if e == self.expression else (0, 0, 0)
        self.pos = Vector((pos[0], pos[1]))
        self.rz = facing
        # Gentle idle bob so nobody is ever frozen.
        key(self.bob, "location", 1, index=2)
        fc = [f for f in _fcurves(self.bob.animation_data.action) if f.data_path == "location" and f.array_index == 2][0]
        mod = fc.modifiers.new("FNGENERATOR")
        mod.function_type = "SIN"
        mod.amplitude = 0.035
        mod.phase_multiplier = 0.25 + rng.random() * 0.08
        mod.phase_offset = rng.random() * 6
        mod.use_additive = True
        self.hidden = bool(spec.get("hidden"))
        if self.hidden:
            self.root.scale = (0, 0, 0)

    def _build_face(self, expr, eyes_color):
        f = empty(f"face_{expr}", (0, -0.46, 0.5), self.head_pivot)
        ec = eyes_color or "black"
        glow = eyes_color is not None
        big = expr in ("scared", "shocked")
        ew, eh = (0.17, 0.24) if big else (0.12, 0.18)
        if expr == "creepy":
            ew, eh = 0.16, 0.07
        for sx in (-1, 1):
            box((ew, 0.03, eh), (sx * 0.22, 0, 0.08), ec, 0.0, "center", f, glow=glow)
            if big:
                box((0.06, 0.035, 0.07), (sx * 0.22 + 0.03, -0.005, 0.12), "white", 0, "center", f, glow=True)
        if expr == "angry":
            for sx in (-1, 1):
                box((0.22, 0.03, 0.05), (sx * 0.22, 0, 0.27), "black", 0, "center", f, rot=(0, -sx * 0.45, 0), glow=True)
        if expr in ("sad", "scared"):
            for sx in (-1, 1):
                box((0.2, 0.03, 0.04), (sx * 0.22, 0, 0.27 if expr == "sad" else 0.3), "black", 0, "center", f, rot=(0, sx * 0.4, 0), glow=True)
        # Mouth
        def arc(width, depth, y0, n=7):
            return [((i / (n - 1) - 0.5) * width, -0.02, y0 + depth * (1 - (2 * i / (n - 1) - 1) ** 2)) for i in range(n)]
        if expr == "neutral":
            curve_line([(-0.13, -0.02, -0.2), (0.13, -0.02, -0.2)], 0.025, "black", f)
        elif expr == "happy":
            curve_line(arc(0.36, -0.1, -0.14), 0.028, "black", f)
        elif expr == "sad":
            curve_line(arc(0.3, 0.07, -0.25), 0.028, "black", f)
        elif expr == "angry":
            curve_line(arc(0.3, 0.05, -0.24), 0.03, "black", f)
        elif expr in ("scared", "shocked"):
            r = 0.07 if expr == "scared" else 0.11
            pts = [(math.cos(a) * r, -0.02, -0.21 + math.sin(a) * r * 1.2) for a in [i * math.pi / 6 for i in range(13)]]
            curve_line(pts, 0.025, "black", f)
        elif expr == "creepy":
            curve_line(arc(0.62, -0.16, -0.1, 11), 0.03, "black", f)
            for i in range(5):
                x = -0.2 + i * 0.1
                box((0.025, 0.03, 0.08), (x, -0.02, -0.18 - 0.1 * (1 - (x / 0.31) ** 2)), "black", 0, "center", f, glow=True)
        return f

    # --- state helpers
    def hold(self, f):
        key(self.root, "location", f)
        key(self.root, "rotation_euler", f, index=2)

    def face_dir_angle(self, target):
        d = Vector(target) - self.pos
        if d.length < 1e-4:
            return self.rz
        return math.atan2(d.x, -d.y)

    def set_rz(self, f0, f1, angle):
        # take the short way round
        while angle - self.rz > math.pi:
            angle -= 2 * math.pi
        while angle - self.rz < -math.pi:
            angle += 2 * math.pi
        key(self.root, "rotation_euler", f0, self.rz, index=2)
        key(self.root, "rotation_euler", f1, angle, index=2)
        self.rz = angle

    # --- actions
    def walk(self, f0, f1, to, run=False, face=None):
        to = Vector(to)
        if face is not None:
            self.set_rz(f0, min(f1, f0 + 6), face)
        elif (to - self.pos).length > 0.05:
            self.set_rz(f0, min(f1, f0 + 6), self.face_dir_angle(to))
        key(self.root, "location", f0, (self.pos.x, self.pos.y, self.root.location.z), interp="LINEAR")
        key(self.root, "location", f1, (to.x, to.y, self.root.location.z), interp="LINEAR")
        self.pos = to
        step = 6 if run else 8
        amp = 0.85 if run else 0.55
        sign = 1
        for f in range(f0, f1 + 1, step):
            a = amp * sign if f < f1 else 0
            key(self.leg_l, "rotation_euler", f, a, 0)
            key(self.leg_r, "rotation_euler", f, -a, 0)
            key(self.arm_l, "rotation_euler", f, -a, 0)
            key(self.arm_r, "rotation_euler", f, a, 0)
            sign = -sign
        for part in (self.leg_l, self.leg_r, self.arm_l, self.arm_r):
            key(part, "rotation_euler", f1, 0.0, 0)

    def turn(self, f0, f1, target=None, angle=None):
        if angle is None:
            angle = self.face_dir_angle(target)
        self.set_rz(f0, max(f1, f0 + 4), angle)

    def jump(self, f0, f1, height=1.2):
        mid = (f0 + f1) // 2
        z = self.root.location.z
        key(self.root, "location", f0, (self.pos.x, self.pos.y, z))
        key(self.root, "location", mid, (self.pos.x, self.pos.y, z + height))
        key(self.root, "location", f1, (self.pos.x, self.pos.y, z))
        for arm, s in ((self.arm_l, 1), (self.arm_r, 1)):
            key(arm, "rotation_euler", f0, 0.0, 0)
            key(arm, "rotation_euler", mid, -2.6, 0)
            key(arm, "rotation_euler", f1, 0.0, 0)

    def wave(self, f0, f1):
        arm = self.arm_r
        key(arm, "rotation_euler", f0, 0.0, 0)
        key(arm, "rotation_euler", f0, 0.0, 1)
        key(arm, "rotation_euler", min(f1, f0 + 5), -2.8, 0)
        sign = 1
        for f in range(f0 + 5, f1 - 4, 6):
            key(arm, "rotation_euler", f, 0.35 * sign, 1)
            sign = -sign
        key(arm, "rotation_euler", max(f0 + 6, f1 - 4), -2.8, 0)
        key(arm, "rotation_euler", f1, 0.0, 0)
        key(arm, "rotation_euler", f1, 0.0, 1)

    def point(self, f0, f1):
        arm = self.arm_r
        key(arm, "rotation_euler", f0, 0.0, 0)
        key(arm, "rotation_euler", min(f1, f0 + 5), -1.55, 0)
        key(arm, "rotation_euler", f1, -1.55, 0)

    def shake(self, f0, f1, amount=0.06):
        x0 = self.root.location.x
        key(self.torso, "location", f0, 0.0, 0)
        sign = 1
        for f in range(f0, f1, 2):
            key(self.torso, "location", f, amount * sign, 0, interp="LINEAR")
            key(self.head_pivot, "location", f, amount * sign * 1.4, 0, interp="LINEAR")
            sign = -sign
        key(self.torso, "location", f1, 0.0, 0)
        key(self.head_pivot, "location", f1, 0.0, 0)

    def nod(self, f0, f1, axis=0, amount=0.3):
        key(self.head_pivot, "rotation_euler", f0, 0.0, axis)
        sign = 1
        for f in range(f0 + 4, f1 - 2, 7):
            key(self.head_pivot, "rotation_euler", f, amount * sign, axis)
            sign = -sign
        key(self.head_pivot, "rotation_euler", f1, 0.0, axis)

    def fall(self, f0, f1):
        key(self.root, "rotation_euler", f0, 0.0, 0)
        key(self.root, "rotation_euler", f1, -math.pi / 2, 0)

    def disappear(self, f0, f1):
        s = self.root.scale.copy()
        key(self.root, "scale", f0)
        key(self.root, "scale", min(f1, f0 + 8), (0, 0, 0))

    def appear(self, f0, f1, scale=1.0):
        s = self.spec.get("scale", 1.0)
        key(self.root, "scale", f0, (0, 0, 0))
        key(self.root, "scale", min(f1, f0 + 8), (s, s, s))

    def rise(self, f0, f1, height=2.0):
        key(self.root, "location", f0, (self.pos.x, self.pos.y, self.root.location.z))
        key(self.root, "location", f1, (self.pos.x, self.pos.y, self.root.location.z + height))

    def look_up(self, f0, f1, amount=0.5):
        key(self.head_pivot, "rotation_euler", f0, 0.0, 0)
        key(self.head_pivot, "rotation_euler", min(f1, f0 + 6), -amount, 0)
        key(self.head_pivot, "rotation_euler", f1, -amount, 0)

    def look_down(self, f0, f1):
        self.look_up(f0, f1, -0.4)

    def set_face(self, f, expr):
        if expr not in self.faces or expr == self.expression:
            return
        old = self.faces[self.expression]
        new = self.faces[expr]
        key(old, "scale", f - 1, (1, 1, 1), interp="CONSTANT")
        key(old, "scale", f, (0, 0, 0), interp="CONSTANT")
        key(new, "scale", f - 1, (0, 0, 0), interp="CONSTANT")
        key(new, "scale", f, (1, 1, 1), interp="CONSTANT")
        self.expression = expr

    def head_point(self):
        return Vector((self.pos.x, self.pos.y, 2.6 * self.spec.get("scale", 1.0)))


# ---------------------------------------------------------------- sets

def ground(color, size=120):
    box((size, size, 0.2), (0, 0, -0.1), color)


def house(x, y, rng, facing=0, lit=False):
    w, d, h = rng.uniform(4, 6), rng.uniform(4, 5.5), rng.uniform(3.2, 4.5)
    wall = rng.choice(["white", "yellow", "pink", "teal", "orange", (0.95, 0.85, 0.7), (0.7, 0.85, 0.95)])
    root = empty("house", (x, y, 0))
    root.rotation_euler.z = facing
    b = box((w, d, h), (0, 0, h / 2), wall, 0.05, parent=root)
    r = roof(w + 0.6, d + 0.6, rng.uniform(1.6, 2.4), (0, 0, h), rng.choice(["red", "brown", "darkgray", "navy", "red"]))
    r.parent = root
    box((1.0, 0.2, 2.0), (rng.uniform(-w / 4, w / 4), -d / 2 - 0.05, 1.0), "brown", 0.03, parent=root)
    win = (1.0, 0.86, 0.4) if lit else (0.25, 0.4, 0.55)
    for sx in (-1, 1):
        box((0.9, 0.12, 0.9), (sx * w / 3.2, -d / 2 - 0.04, h * 0.62), win, 0.02, parent=root, glow=lit)
    return root


def tree(x, y, rng, scale=1.0):
    s = scale * rng.uniform(0.8, 1.2)
    cylinder(0.22 * s, 1.6 * s, (x, y, 0.8 * s), "brown", 6)
    ico(1.25 * s, (x, y, 2.3 * s), rng.choice(["green", (0.3, 0.6, 0.25), (0.18, 0.55, 0.28)]))


def lamp(x, y, lit):
    cylinder(0.08, 4.2, (x, y, 2.1), "darkgray", 6)
    box((0.5, 0.5, 0.35), (x, y, 4.3), (1.0, 0.92, 0.6) if lit else "white", 0.05, glow=lit)


def build_street(rng, night):
    ground((0.35, 0.65, 0.3))
    box((120, 7, 0.06), (0, 0, 0.03), (0.32, 0.32, 0.35))  # road along x
    for sy in (-1, 1):
        box((120, 2.2, 0.15), (0, sy * 4.6, 0.08), (0.75, 0.75, 0.72))
    for i in range(-20, 21):
        box((1.6, 0.25, 0.07), (i * 4, 0, 0.065), "white", glow=not night)
    for i, x in enumerate(range(-36, 37, 8)):
        house(x + rng.uniform(-0.6, 0.6), 10.5, rng, math.pi, lit=night and rng.random() < 0.7)
        house(x + 4 + rng.uniform(-0.6, 0.6), -26, rng, 0, lit=night and rng.random() < 0.7)
    for x in range(-34, 35, 8):
        tree(x + 2, 7.2, rng)
    for x in range(-32, 33, 16):
        lamp(x, 5.9, night)


def build_park(rng, night):
    ground((0.3, 0.68, 0.3))
    box((3, 60, 0.06), (0, 0, 0.03), (0.8, 0.72, 0.55))
    for _ in range(26):
        x, y = rng.uniform(-30, 30), rng.uniform(-10, 30)
        if abs(x) > 3:
            tree(x, y, rng, rng.uniform(0.9, 1.5))
    for y in (-2, 6):
        box((2.4, 0.7, 0.15), (3.2, y, 0.6), "brown", 0.03)
        box((2.4, 0.15, 0.6), (3.2, y + 0.3, 1.0), "brown", 0.03)
    cylinder(2.2, 0.8, (-6, 8, 0.4), "gray", 16)
    cylinder(1.9, 0.1, (-6, 8, 0.82), (0.3, 0.55, 0.9), 16)
    lamp(2, 2, night)


def build_room(rng, night, kind):
    floor = rng.choice([(0.62, 0.42, 0.26), (0.7, 0.55, 0.38)])
    wall = rng.choice([(0.92, 0.88, 0.78), (0.78, 0.86, 0.92), (0.95, 0.82, 0.78)])
    box((60, 60, 0.2), (0, 0, -0.1), floor)
    box((60, 0.3, 30), (0, 8, 15), wall)
    box((0.3, 30, 30), (-8, -7, 15), wall)
    box((0.3, 30, 30), (8, -7, 15), wall)
    win = (0.08, 0.1, 0.2) if night else (0.6, 0.82, 1.0)
    box((2.6, 0.2, 2.2), (-3, 7.8, 4.2), win, 0.03, glow=True)
    box((2.9, 0.25, 0.2), (-3, 7.75, 3.0), "white", 0.02)
    box((1.6, 0.2, 3.2), (4.5, 7.8, 1.6), "brown", 0.04)  # door
    if kind == "kitchen":
        box((4.5, 2.4, 0.2), (0, 2, 1.6), "brown", 0.05)
        for sx in (-1.8, 1.8):
            for sy in (1.2, 2.8):
                box((0.2, 0.2, 1.5), (sx, sy, 0.75), "brown")
        for sx in (-3.1, 3.1):
            box((1.0, 1.0, 0.15), (sx, 2, 1.0), "red", 0.03)
            box((1.0, 0.15, 1.2), (sx + (0.45 if sx > 0 else -0.45), 2, 1.6), "red", 0.03, rot=(0, 0, math.pi / 2))
        box((6, 1.2, 1.8), (-4.5, 7.2, 0.9), "white", 0.04)
        box((1.6, 1.0, 3.2), (6.6, 7.2, 1.6), "gray", 0.05)
    elif kind == "bedroom":
        box((3.2, 5, 0.8), (-4.8, 4.5, 0.4), "brown", 0.05)
        box((3.0, 4.8, 0.35), (-4.8, 4.4, 0.95), rng.choice(["blue", "red", "teal", "purple"]), 0.12)
        box((2.2, 0.9, 0.35), (-4.8, 6.4, 1.2), "white", 0.12)
        box((3.2, 0.3, 2.2), (-4.8, 7.0, 1.1), "brown", 0.04)
        box((1.2, 1.2, 1.0), (-2.3, 6.8, 0.5), "brown", 0.04)
        cylinder(0.25, 0.8, (-2.3, 6.8, 1.4), (1.0, 0.9, 0.5) if night else "white", 8, glow=night)
        box((2.4, 1.2, 3.4), (5.8, 6.9, 1.7), "brown", 0.05)  # wardrobe
    elif kind == "classroom":
        box((7, 0.2, 2.6), (0, 7.8, 3.4), (0.15, 0.3, 0.2), 0.03)
        for row in range(3):
            for col in range(3):
                x, y = (col - 1) * 3.5, 4 - row * 3.2
                box((2.0, 1.3, 0.12), (x, y, 1.3), (0.85, 0.7, 0.45), 0.02)
                for lx in (-0.8, 0.8):
                    box((0.12, 0.12, 1.3), (x + lx, y, 0.65), "gray")
    else:  # living room
        box((5, 1.8, 0.9), (0, 6.6, 0.45), rng.choice(["blue", "green", "red", "brown"]), 0.12)
        box((5, 0.5, 1.4), (0, 7.4, 1.2), rng.choice(["blue", "green", "red"]), 0.12)
        box((2.4, 1.4, 0.5), (0, 3.5, 0.25), "brown", 0.04)
        box((3.4, 0.3, 2.0), (-6.5, 2, 2.4), "black", 0.03, rot=(0, 0, math.pi / 2))


def build_store(rng, night):
    box((60, 60, 0.2), (0, 0, -0.1), (0.85, 0.85, 0.82))
    box((60, 0.3, 30), (0, 10, 15), (0.9, 0.9, 0.95))
    for x in (-6, 0, 6):
        box((3.5, 1.2, 4), (x, 6, 2), "gray", 0.04)
        for z in (0.9, 2.0, 3.1):
            for i in range(5):
                box((0.5, 0.5, 0.7), (x - 1.3 + i * 0.65, 5.5, z + 0.35), rng.choice(SHIRTS), 0.05)
    box((4, 1.5, 1.3), (5, -1, 0.65), "red", 0.05)


def build_void(rng, night):
    ground((0.15, 0.15, 0.18) if night else (0.85, 0.85, 0.88))


SETS = {
    "street": build_street, "park": build_park, "store": build_store, "void": build_void,
    "kitchen": lambda r, n: build_room(r, n, "kitchen"),
    "bedroom": lambda r, n: build_room(r, n, "bedroom"),
    "classroom": lambda r, n: build_room(r, n, "classroom"),
    "living_room": lambda r, n: build_room(r, n, "living"),
}


# ---------------------------------------------------------------- props

def build_prop(p):
    kind = p["type"]
    x, y = p.get("at", [0, 0])[:2]
    z = p.get("z", 0)
    color = p.get("color", "white")
    root = empty(f"prop_{p.get('id', kind)}", (x, y, z))
    root.rotation_euler.z = math.radians(p.get("rot", 0))
    s = p.get("scale", 1.0)
    root.scale = (s, s, s)
    if kind == "box":
        box(tuple(p.get("size", [1, 1, 1])), (0, 0, p.get("size", [1, 1, 1])[2] / 2), color, 0.04, parent=root, glow=p.get("glow", False))
    elif kind == "sign":
        cylinder(0.08, 2.4, (0, 0.05, 1.2), "darkgray", 6, parent=root)
        box((2.4, 0.12, 1.4), (0, 0, 2.6), color, 0.03, parent=root, glow=True)
        text_obj(p.get("text", ""), (0, -0.08, 2.6), p.get("text_size", 0.45), p.get("text_color", "black"), parent=root)
    elif kind == "poster":
        box((1.6, 0.06, 2.1), (0, 0, 2.2), "white", 0.01, parent=root, glow=True)
        text_obj(p.get("text", "MISSING"), (0, -0.05, 2.9), 0.32, "red", parent=root)
        box((0.9, 0.04, 0.9), (0, -0.04, 2.1), (0.6, 0.6, 0.6), 0, parent=root, glow=True)
    elif kind == "text":
        text_obj(p.get("text", ""), (0, 0, p.get("height", 3)), p.get("text_size", 0.8), color, parent=root)
    elif kind == "shadow":
        box((1.2, 3.0, 0.02), (0, 1.5, 0.02), (0.05, 0.05, 0.07), 0.0, parent=root, glow=True)
    elif kind == "jar":
        cylinder(0.35, 0.8, (0, 0, 0.4), (0.7, 0.85, 0.9), 10, parent=root, glow=True)
        cylinder(0.37, 0.12, (0, 0, 0.86), "gray", 10, parent=root)
        if p.get("contents"):
            ico(0.2, (0, 0, 0.4), p["contents"], parent=root, glow=True)
    elif kind == "clock":
        cylinder(0.8, 0.15, (0, 0, 0), "white", 16, parent=root, glow=True).rotation_euler.x = math.pi / 2
        box((0.06, 0.05, 0.55), (0, -0.1, 0.2), "black", parent=root, glow=True)
        box((0.4, 0.05, 0.06), (0.15, -0.1, 0), "black", parent=root, glow=True)
    elif kind == "car":
        box((4, 2, 1.0), (0, 0, 0.8), color, 0.1, parent=root)
        box((2.4, 1.8, 0.8), (-0.2, 0, 1.6), (0.6, 0.8, 0.95), 0.08, parent=root, glow=True)
        for sx in (-1.3, 1.3):
            for sy in (-1, 1):
                c = cylinder(0.4, 0.3, (sx, sy, 0.4), "black", 10, parent=root)
                c.rotation_euler.x = math.pi / 2
    elif kind == "door":
        box((1.6, 0.25, 3.2), (0, 0, 1.6), color if "color" in p else "brown", 0.04, parent=root)
        box((0.15, 0.1, 0.15), (0.55, -0.15, 1.6), "yellow", parent=root, glow=True)
    elif kind == "bed":
        box((2.6, 4, 0.7), (0, 0, 0.35), "brown", 0.05, parent=root)
        box((2.5, 3.8, 0.3), (0, 0, 0.8), color, 0.1, parent=root)
    elif kind == "table":
        box((3, 2, 0.2), (0, 0, 1.5), "brown", 0.04, parent=root)
        for sx in (-1.3, 1.3):
            for sy in (-0.8, 0.8):
                box((0.15, 0.15, 1.4), (sx, sy, 0.7), "brown", parent=root)
    elif kind == "cake":
        cylinder(0.7, 0.6, (0, 0, 0.3), "pink", 12, parent=root)
        for i in range(p.get("candles", 3)):
            a = i * 2 * math.pi / max(1, p.get("candles", 3))
            cylinder(0.04, 0.3, (0.35 * math.cos(a), 0.35 * math.sin(a), 0.75), "white", 6, parent=root)
            ico(0.06, (0.35 * math.cos(a), 0.35 * math.sin(a), 0.95), "orange", parent=root, glow=True)
    elif kind == "phone":
        box((0.35, 0.05, 0.65), (0, 0, 0), "black", 0.03, parent=root)
        box((0.3, 0.06, 0.55), (0, -0.01, 0), (0.5, 0.8, 1.0), 0, parent=root, glow=True)
    elif kind == "hat":
        box((1.1, 1.0, 0.12), (0, 0, 0.06), color, 0.03, parent=root)
        box((0.8, 0.8, 0.45), (0, 0.04, 0.34), color, 0.05, parent=root)
    elif kind == "ball":
        ico(0.4, (0, 0, 0.4), color, 2, parent=root)
    return root


def build_rain(r, dur, rng):
    """Objects falling from the sky on a loop: rain, snow, pancakes, anything."""
    area = r.get("area", [-8, -4, 8, 10])
    size = r.get("size", 0.3)
    fall = r.get("fall_time", 1.4)
    colors = r.get("colors") or [r.get("color", "white")]
    for i in range(r.get("count", 40)):
        x, y = rng.uniform(area[0], area[2]), rng.uniform(area[1], area[3])
        color = colors[i % len(colors)]
        if r.get("what", "box") == "ball":
            obj = ico(size, (x, y, 12), color)
        else:
            obj = box((size * 1.6, size * 1.6, size * 0.5), (x, y, 12), color, 0.03)
        obj.rotation_euler = (rng.random(), rng.random(), rng.random())
        f0 = 1 + rng.random() * fall * FPS
        key(obj, "location", round(f0), (x, y, 12), index=2, interp="LINEAR")
        key(obj, "location", round(f0 + fall * FPS), (x, y, 0.1), index=2, interp="LINEAR")
        for fc in _fcurves(obj.animation_data.action):
            fc.modifiers.new("CYCLES")


# ---------------------------------------------------------------- camera

def setup_camera(shot, chars, dur):
    cam_spec = shot.get("camera", {"type": "medium", "on": "me"})
    ctype = cam_spec.get("type", "medium")
    on = cam_spec.get("on", "me")
    angle = math.radians(cam_spec.get("angle", 0))
    rig = empty("cam_rig")
    target = empty("cam_target", parent=rig)
    if isinstance(on, str) and on in chars:
        c = chars[on]
        con = rig.constraints.new("COPY_LOCATION")
        con.target = c.root
        con.use_z = False
        sc = c.spec.get("scale", 1.0)
        base_z = getattr(c, "base_z", 0)
    else:
        base_z = 0
        xy = on if isinstance(on, (list, tuple)) else [0, 0]
        rig.location = (xy[0], xy[1], 0)
        sc = 1.0
    presets = {
        # (distance back, height, look-at height, lens)
        "wide": (17, 9, 1.5, 28),
        "medium": (8.5, 3.6, 2.0, 32),
        "close": (4.6, 2.9, 2.6, 35),
        "top": (0.01, 22, 0, 30),
        "low": (6, 0.6, 2.6, 24),
    }
    back, height, look, lens = presets.get(ctype, presets["medium"])
    if ctype in ("close", "medium", "low"):  # frame small or big characters the same way
        f = max(0.35, sc)
        back, height = back * f, height * f
    look = look * sc
    height += base_z
    target.location = (0, 0, look + base_z)
    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens = lens
    cam_data.clip_end = 400
    cam = bpy.data.objects.new("cam", cam_data)
    shaker = empty("cam_shake", parent=rig)
    link(cam, shaker)
    start = Vector((math.sin(angle) * back, -math.cos(angle) * back, height)) * 1.0
    push = cam_spec.get("push", 0.12)  # slow push-in by default
    end = Vector((start.x * (1 - push), start.y * (1 - push), height - (height - look) * push * 0.5))
    if ctype == "top":
        start = Vector((0, -0.01, height))
        end = Vector((0, -0.01, height * (1 - push)))
    key(cam, "location", 1, start, interp="LINEAR")
    key(cam, "location", 1 + round(dur * FPS), end, interp="LINEAR")
    track = cam.constraints.new("TRACK_TO")
    track.target = target
    track.track_axis = "TRACK_NEGATIVE_Z"
    track.up_axis = "UP_Y"
    bpy.context.scene.camera = cam
    # Punch-ins: a fast zoom at a key moment that holds. Reactions on the camera's subject
    # (shocked, scared, creepy) punch in automatically.
    punches = list(cam_spec.get("punch", []))
    if cam_spec.get("auto_punch", True):
        for a in shot.get("actions", []):
            if a["do"] == "face" and a.get("expr") in ("shocked", "scared", "creepy") and a.get("who") == on:
                punches.append({"at": a["at"], "zoom": 1.45})
    if punches:
        key(cam_data, "lens", 1, lens, interp="CONSTANT")
        z = lens
        for pch in sorted(punches, key=lambda p: p["at"]):
            f = frame(pch["at"], dur)
            key(cam_data, "lens", max(1, f - 1), z, interp="BEZIER")
            z = lens * pch.get("zoom", 1.45)
            key(cam_data, "lens", f + 3, z, interp="CONSTANT")
    shakes = list(cam_spec.get("shake", []))
    for a in shot.get("actions", []):
        if a["do"] == "shake" and cam_spec.get("auto_shake", True) and a.get("who") == on:
            shakes.append({"from": a.get("from", a.get("at", 0)), "until": a.get("until", 1), "amount": 0.05})
    srng = random.Random(len(shakes))
    for sk in shakes:
        f0, f1 = frame(sk.get("from", sk.get("at", 0)), dur), frame(sk.get("until", 1), dur)
        amt = sk.get("amount", 0.12)
        key(shaker, "location", f0, (0, 0, 0), interp="LINEAR")
        for f in range(f0 + 1, f1, 2):
            key(shaker, "location", f, (srng.uniform(-amt, amt), 0, srng.uniform(-amt, amt)), interp="LINEAR")
        key(shaker, "location", f1, (0, 0, 0), interp="LINEAR")
    return cam


# ---------------------------------------------------------------- shot

def clear_scene():
    global _mats, _meshes
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.cameras, bpy.data.actions):
        for item in list(coll):
            coll.remove(item)
    _mats, _meshes = {}, {}


def setup_render(night):
    s = bpy.context.scene
    s.render.engine = "BLENDER_WORKBENCH"
    s.render.resolution_x, s.render.resolution_y = RES
    s.render.resolution_percentage = 100
    s.render.fps = FPS
    sh = s.display.shading
    sh.light = "STUDIO"
    sh.color_type = "MATERIAL"
    sh.show_shadows = True
    sh.shadow_intensity = 0.35 if night else 0.45
    sh.show_cavity = True
    sh.cavity_type = "WORLD"
    sh.cavity_ridge_factor = 0.6
    sh.cavity_valley_factor = 1.0
    sh.show_specular_highlight = True
    sh.show_object_outline = True
    sh.object_outline_color = (0.03, 0.03, 0.04)
    s.display.light_direction = (0.45, -0.35, 0.82)
    s.display.render_aa = "5"
    s.display_settings.display_device = "sRGB"
    s.view_settings.view_transform = "Standard"
    if s.world is None:
        s.world = bpy.data.worlds.new("w")
    s.world.color = (0.03, 0.04, 0.1) if night else (0.45, 0.72, 0.98)
    s.render.image_settings.file_format = "FFMPEG"
    s.render.ffmpeg.format = "MPEG4"
    s.render.ffmpeg.codec = "H264"
    s.render.ffmpeg.constant_rate_factor = "HIGH"
    s.render.ffmpeg.ffmpeg_preset = "GOOD"
    s.render.ffmpeg.audio_codec = "NONE"


def default_pos(i, n):
    # spread extras in a loose arc in front of the narrator
    return [(i - (n - 1) / 2) * 2.2, 3.5 + (i % 2) * 1.5]


def build_shot(shot, cast_specs, idx, seed):
    global _night
    clear_scene()
    dur = shot["duration"]
    night = shot.get("time", "day") == "night"
    _night = night
    setup_render(night)
    rng = random.Random(seed * 100 + idx)
    set_rng = random.Random(seed * 100 + hash(shot.get("set", "street")) % 1000)
    SETS.get(shot.get("set", "street"), build_street)(set_rng, night)

    chars = {}
    placed = shot.get("cast", {})
    for cid, place in placed.items():
        spec = dict(cast_specs.get(cid, {}))
        spec.update(place.get("look", {}))
        for k in ("face", "hidden", "scale"):
            if k in place:
                spec[k] = place[k]
        pos = place.get("at", [0, 0])
        facing = math.radians(place.get("facing", 0))
        chars[cid] = Character(cid, spec, pos, facing, dur, random.Random(f"{seed}-{cid}"))
        if place.get("z"):
            chars[cid].root.location.z = place["z"]
        chars[cid].base_z = place.get("z", 0)
    crowd = shot.get("crowd")
    if crowd:
        n = crowd.get("count", 6)
        area = crowd.get("area", [-6, 2, 6, 9])  # x0, y0, x1, y1
        crng = random.Random(seed * 7 + idx)
        for i in range(n):
            spec = dict(crowd.get("look", {}))
            if crowd.get("hats"):
                spec["hat"] = crowd["hats"][i % len(crowd["hats"])]
            if crowd.get("scales"):
                spec["scale"] = crowd["scales"][i % len(crowd["scales"])]
            if crowd.get("shirts"):
                spec["shirt"] = crowd["shirts"][i % len(crowd["shirts"])]
            x = area[0] + (area[2] - area[0]) * (i + crng.uniform(0.1, 0.9)) / n
            y = crng.uniform(area[1], area[3])
            facing = math.radians(crowd.get("facing", 0)) + crng.uniform(-0.3, 0.3)
            spec.setdefault("face", crowd.get("face", "neutral"))
            chars[f"crowd{i}"] = Character(f"crowd{i}", spec, [x, y], facing, dur, random.Random(f"{seed}-c{i}"))

    # Crowds can face a character or point instead of a fixed angle.
    if crowd and crowd.get("look_at") is not None:
        tgt = crowd["look_at"]
        for k, c in chars.items():
            if k.startswith("crowd"):
                pt = chars[tgt].pos if isinstance(tgt, str) and tgt in chars else Vector(tgt[:2])
                c.rz = c.face_dir_angle(pt)
                c.root.rotation_euler.z = c.rz

    rain = shot.get("rain")
    if rain:
        build_rain(rain, dur, random.Random(seed * 11 + idx))

    props = {}
    for p in shot.get("props", []):
        props[p.get("id", f"p{len(props)}")] = build_prop(p)

    for a in sorted(shot.get("actions", []), key=lambda a: a.get("at", a.get("from", 0))):
        run_action(a, chars, props, dur)

    setup_camera(shot, chars, dur)
    s = bpy.context.scene
    s.frame_start = 1
    s.frame_end = max(2, round(dur * FPS))


def _targets(who, chars):
    if who == "crowd":
        return [c for k, c in chars.items() if k.startswith("crowd")]
    if who == "all":
        return list(chars.values())
    if isinstance(who, list):
        return [chars[w] for w in who if w in chars]
    return [chars[who]] if who in chars else []


def _point(spec, chars, props):
    if isinstance(spec, str):
        if spec in chars:
            return chars[spec].pos.copy()
        if spec in props:
            return Vector(props[spec].location[:2])
        return Vector((0, 0))
    return Vector(spec[:2])


def run_action(a, chars, props, dur):
    do = a["do"]
    t0 = a.get("at", a.get("from", 0))
    t1 = a.get("until", min(1.0, t0 + 0.25))
    f0, f1 = frame(t0, dur), frame(t1, dur)
    if f1 <= f0:
        f1 = f0 + 4
    if do in ("move_prop", "spin_prop", "hide_prop", "show_prop"):
        p = props.get(a["what"])
        if p is None:
            return
        if do == "move_prop":
            key(p, "location", f0)
            to = a["to"]
            key(p, "location", f1, (to[0], to[1], to[2] if len(to) > 2 else p.location.z))
        elif do == "spin_prop":
            key(p, "rotation_euler", f0, index=2)
            key(p, "rotation_euler", f1, p.rotation_euler.z + math.radians(a.get("degrees", 360)), index=2)
        elif do == "hide_prop":
            s = p.scale.copy()
            key(p, "scale", f0)
            key(p, "scale", min(f1, f0 + 6), (0, 0, 0))
        elif do == "show_prop":
            s = p.scale.copy()
            key(p, "scale", f0, (0, 0, 0))
            key(p, "scale", min(f1, f0 + 6), s)
        return
    for c in _targets(a.get("who", "me"), chars):
        if do in ("walk", "run"):
            to = _point(a["to"], chars, props)
            if isinstance(a["to"], str):  # stop next to the target, not on it
                d = to - c.pos
                if d.length > 1.6:
                    to = c.pos + d * ((d.length - 1.6) / d.length)
            c.walk(f0, f1, to, run=(do == "run"))
        elif do == "turn":
            if "face" in a and isinstance(a["face"], (int, float)):
                c.turn(f0, f1, angle=math.radians(a["face"]))
            else:
                c.turn(f0, f1, target=_point(a.get("face", "camera"), chars, props) if a.get("face") != "camera" else None,
                       angle=0.0 if a.get("face", "camera") == "camera" else None)
        elif do == "jump":
            c.jump(f0, f1, a.get("height", 1.2))
        elif do == "wave":
            c.wave(f0, f1)
        elif do == "point":
            c.point(f0, f1)
        elif do == "shake":
            c.shake(f0, f1, a.get("amount", 0.06))
        elif do == "nod":
            c.nod(f0, f1, 0)
        elif do == "head_shake":
            c.nod(f0, f1, 2, 0.35)
        elif do == "fall":
            c.fall(f0, f1)
        elif do == "disappear":
            c.disappear(f0, f1)
        elif do == "appear":
            c.appear(f0, f1)
        elif do == "rise":
            c.rise(f0, f1, a.get("height", 2.0))
        elif do == "face":
            c.set_face(f0, a["expr"])
        elif do in ("back_away", "approach"):
            src = _point(a.get("from_who", "me"), chars, props)
            d = c.pos - src
            if d.length < 1e-3:
                d = Vector((0, 1))
            dist = a.get("distance", 2.5)
            step = d.normalized() * (dist if do == "back_away" else -min(dist, max(0.0, d.length - 1.6)))
            # Backing away keeps facing the thing you're backing away from.
            c.walk(f0, f1, c.pos + step, face=c.face_dir_angle(src) if do == "back_away" else None)
        elif do == "look_up":
            c.look_up(f0, f1)
        elif do == "look_down":
            c.look_down(f0, f1)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:]
    plan = json.load(open(argv[0]))
    out_dir = argv[1]
    only = int(argv[2]) if len(argv) > 2 else None
    seed = plan.get("seed", 1)
    for i, shot in enumerate(plan["shots"]):
        if only is not None and i != only:
            continue
        build_shot(shot, plan.get("cast", {}), i, seed)
        bpy.context.scene.render.filepath = f"{out_dir}/shot_{i:02d}.mp4"
        bpy.ops.render.render(animation=True)
        print(f"[blender] shot {i + 1}/{len(plan['shots'])} done", flush=True)


main()
