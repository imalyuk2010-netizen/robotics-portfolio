"""Builds every 3D model in the portfolio and exports them as .glb files.

Run headless from the repo root:
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
      --python blender/build_models.py -- public/models
then compress each file in place (meshopt, keeps the named nodes the site animates):
  for f in public/models/*.glb; do npx -y gltfpack@0.22.0 -i "$f" -o "$f" -cc -kn -km -noq; done

Everything is modelled in three.js coordinates (Y up, metres) so positions match the React
components one to one; the converter at export time turns it into Blender's Z-up space.
Animated parts are separate empties (named nodes) that the site moves at runtime.
"""
import bpy, bmesh, math, os, sys
from mathutils import Matrix, Vector

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'public/models'
os.makedirs(OUT, exist_ok=True)
PI = math.pi
SAVE_BLEND = os.path.join(os.path.dirname(os.path.abspath(OUT)), '..', 'blender', 'portfolio_models.blend')

# ── materials ────────────────────────────────────────────────────────────────
def lin(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c) + (1.0,)

MATS = {}
def M(name, hx, metal=0.0, rough=0.5, emit=None, es=1.0, alpha=1.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    b = [n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'][0]
    b.inputs['Base Color'].default_value = lin(hx)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if emit:
        b.inputs['Emission Color'].default_value = lin(emit)
        b.inputs['Emission Strength'].default_value = es
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        for attr, val in (('blend_method', 'BLEND'), ('surface_render_method', 'BLENDED')):
            try:
                setattr(m, attr, val)
            except Exception:
                pass
    MATS[name] = m
    return m

STEEL = M('steel', '#c9ccc8', 0.92, 0.26)
ALU = M('aluminum', '#aeb4b8', 0.85, 0.34)
CREAM = M('cream_metal', '#e9e2cf', 0.7, 0.3)
GREEN = M('racing_green', '#0f6b46', 0.35, 0.36)
DARK = M('graphite', '#15191b', 0.55, 0.42)
RUBBER = M('rubber', '#0d0d0d', 0.0, 0.88)
BRASS = M('brass', '#d4ad55', 0.95, 0.24)
WOOD = M('butcher_block', '#b08a5c', 0.0, 0.55)
PEG = M('pegboard', '#d9d2bd', 0.0, 0.85)
NEON = M('accent_green', '#2a9a62', 0.25, 0.42)          # painted trim (was glowing neon)
GOLD = M('warm_lamp', '#ffe2a8', 0.0, 0.4, '#ffd08a', 1.5)
LASER = M('laser_red', '#ff2a2a', 0.0, 0.4, '#ff2a2a', 4.0)
PLA = M('green_pla', '#1fb06a', 0.0, 0.45)
LED = M('status_led', '#7dffb6', 0.0, 0.4, '#3dff9a', 2.5)
PLY = M('plywood', '#c9a77c', 0.0, 0.7)
PCB_GREEN = M('green_panel', '#1f5a3a', 0.1, 0.55)
ACRYLIC = M('white_acrylic', '#eeeeea', 0.0, 0.25)
BLUE = M('rev_blue', '#2c4fb0', 0.6, 0.35)
ORANGE = M('lever_orange', '#ff8a1e', 0.0, 0.45)
OMNI_GRAY = M('roller_gray', '#6f7275', 0.0, 0.8)
WHITE = M('sparkmax_white', '#e6e6e3', 0.0, 0.5)
RED_PCB = M('redboard', '#d42a2a', 0.1, 0.5)
BLUE_LED = M('display_blue', '#4aa8ff', 0.0, 0.4, '#3a8cff', 3.0)
WIRE_RED = M('wire_red', '#c41e1e', 0.0, 0.5)
GLASS = M('smoked_glass', '#d4ad55', 0.1, 0.05, None, 1.0, 0.32)
LENS = M('lens', '#9fe3c0', 0.0, 0.05, None, 1.0, 0.4)
SCREEN = M('screen', '#06120d', 0.0, 0.3)
HOLO = M('hologram', '#3dff9a', 0.0, 0.5, '#3dff9a', 3.0)

# ── geometry helpers (three.js frame: Y up) ─────────────────────────────────
C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # three → blender
YUP = Matrix.Rotation(-PI / 2, 4, 'X')  # bmesh cone/cylinder axis Z → three Y

def RT(pos=(0, 0, 0), rot=(0, 0, 0)):
    # three.js Euler order XYZ: R = Rx · Ry · Rz
    return (Matrix.Translation(pos) @ Matrix.Rotation(rot[0], 4, 'X')
            @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[2], 4, 'Z'))

def box(b, w, h, d, pos=(0, 0, 0), rot=(0, 0, 0)):
    bmesh.ops.create_cube(b, size=1, matrix=RT(pos, rot) @ Matrix.Diagonal((w, h, d, 1)))

def cyl(b, rt, rb, h, pos=(0, 0, 0), rot=(0, 0, 0), n=32):
    bmesh.ops.create_cone(b, cap_ends=True, cap_tris=False, segments=n, radius1=rb, radius2=rt,
                          depth=h, matrix=RT(pos, rot) @ YUP)

def sph(b, r, pos=(0, 0, 0), u=28, v=18):
    bmesh.ops.create_uvsphere(b, u_segments=u, v_segments=v, radius=r, matrix=RT(pos))

def torus(b, R, r, pos=(0, 0, 0), rot=(0, 0, 0), rs=10, ts=40, arc=2 * PI):
    """Torus in the XY plane (like three's TorusGeometry)."""
    m = RT(pos, rot)
    closed = arc >= 2 * PI - 1e-6
    steps = ts if closed else ts + 1
    rings = []
    for i in range(steps):
        u = i / ts * arc
        ring = []
        for j in range(rs):
            v = j / rs * 2 * PI
            p = Vector(((R + r * math.cos(v)) * math.cos(u), (R + r * math.cos(v)) * math.sin(u), r * math.sin(v)))
            ring.append(b.verts.new(m @ p))
        rings.append(ring)
    for i in range(steps if closed else steps - 1):
        a, c = rings[i], rings[(i + 1) % steps]
        for j in range(rs):
            b.faces.new((a[j], c[j], c[(j + 1) % rs], a[(j + 1) % rs]))

def gear(b, r, h, teeth, depth, pos=(0, 0, 0), rot=(0, 0, 0), hub=None):
    """Spur gear lying in the XZ plane (axis Y) before rotation."""
    m = RT(pos, rot)
    bmesh.ops.create_cone(b, cap_ends=True, cap_tris=False, segments=max(32, teeth * 2), radius1=r, radius2=r,
                          depth=h, matrix=m @ YUP)
    tw = 2 * PI * r / teeth * 0.5
    for k in range(teeth):
        a = 2 * PI * k / teeth
        tm = m @ RT((math.cos(a) * (r + depth / 2 - 0.001), 0, math.sin(a) * (r + depth / 2 - 0.001)), (0, -a, 0))
        bmesh.ops.create_cube(b, size=1, matrix=tm @ Matrix.Diagonal((depth + 0.002, h * 0.98, tw, 1)))

def ring_of(fn, count, radius, y=0.0, start=0.0):
    for k in range(count):
        a = start + 2 * PI * k / count
        fn(math.cos(a) * radius, y, math.sin(a) * radius, a)

# ── asset builder ────────────────────────────────────────────────────────────
class Asset:
    def __init__(self, name):
        self.name = name
        self.col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(self.col)
        self.nodes, self.parts = {}, {}
        self.node(name, None)

    def node(self, name, parent, pos=(0, 0, 0)):
        e = bpy.data.objects.new(name, None)
        self.col.objects.link(e)
        if parent:
            e.parent = self.nodes[parent]
        e.location = (C @ Vector((*pos, 1))).xyz
        self.nodes[name] = e
        return name

    def add(self, node, mat, build, bevel=0.0, segs=3):
        tmp = bmesh.new()
        build(tmp)
        bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        if bevel:
            edges = [e for e in tmp.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 0.7]
            if edges:
                bmesh.ops.bevel(tmp, geom=edges, offset=bevel, offset_type='OFFSET', segments=segs,
                                profile=0.5, affect='EDGES', clamp_overlap=True)
        me = bpy.data.meshes.new('tmp')
        tmp.to_mesh(me)
        tmp.free()
        key = (node, mat.name)
        if key not in self.parts:
            self.parts[key] = (bmesh.new(), mat)
        self.parts[key][0].from_mesh(me)
        bpy.data.meshes.remove(me)

    def finish(self):
        for (node, mname), (b, mat) in self.parts.items():
            bmesh.ops.transform(b, matrix=C, verts=b.verts)
            for f in b.faces:
                f.smooth = True
            for e in b.edges:
                if len(e.link_faces) != 2 or e.calc_face_angle(0) > 0.6:
                    e.smooth = False
            me = bpy.data.meshes.new(f'{node}_{mname}')
            b.to_mesh(me)
            b.free()
            me.materials.append(mat)
            o = bpy.data.objects.new(f'{node}_{mname}', me)
            self.col.objects.link(o)
            o.parent = self.nodes[node]

    def export(self):
        self.finish()
        bpy.ops.object.select_all(action='DESELECT')
        for o in self.col.objects:
            o.select_set(True)
        path = os.path.join(OUT, f'{self.name}.glb')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True,
                                  export_yup=True, export_animations=False, export_cameras=False,
                                  export_lights=False)
        tris = sum(len(o.data.polygons) for o in self.col.objects if o.type == 'MESH')
        print(f'EXPORTED {self.name}: {os.path.getsize(path) // 1024} KB, {tris} faces')

# ══════════════════════════════════════════════════════════════════════════════
# ROBOT ARM — nodes: base (yaw), shoulder/elbow/wrist (pitch about Z), claw (slides on X)
# ══════════════════════════════════════════════════════════════════════════════
def build_arm():
    A = Asset('robot_arm')
    r = 'robot_arm'
    A.add(r, DARK, lambda b: cyl(b, 0.17, 0.19, 0.05, (0, 0.025, 0), n=56), bevel=0.006)
    A.add(r, STEEL, lambda b: ring_of(lambda x, y, z, a: cyl(b, 0.012, 0.012, 0.012, (x, 0.055, z), n=6), 10, 0.158))
    A.add(r, NEON, lambda b: torus(b, 0.135, 0.005, (0, 0.051, 0), (PI / 2, 0, 0), ts=64))

    A.node('base', r, (0, 0.06, 0))
    A.add('base', GREEN, lambda b: cyl(b, 0.1, 0.12, 0.12, (0, 0.06, 0), n=48), bevel=0.008)
    A.add('base', BRASS, lambda b: cyl(b, 0.106, 0.106, 0.016, (0, 0.118, 0), n=48), bevel=0.003)
    A.add('base', DARK, lambda b: ring_of(lambda x, y, z, a: box(b, 0.012, 0.055, 0.03, (x, y, z), (0, -a, 0)), 8, 0.112, 0.05))
    A.add('base', CREAM, lambda b: [box(b, 0.026, 0.13, 0.11, (s * 0.083, 0.16, 0)) for s in (-1, 1)], bevel=0.006)

    A.node('shoulder', 'base', (0, 0.14, 0))
    A.add('shoulder', DARK, lambda b: cyl(b, 0.06, 0.06, 0.13, rot=(PI / 2, 0, 0), n=40), bevel=0.005)
    A.add('shoulder', BRASS, lambda b: [cyl(b, 0.046, 0.046, 0.022, (0, 0, s * 0.074), (PI / 2, 0, 0), n=40) for s in (-1, 1)], bevel=0.003)
    A.add('shoulder', NEON, lambda b: [torus(b, 0.062, 0.004, (0, 0, s * 0.06), ts=48) for s in (-1, 1)])
    A.add('shoulder', CREAM, lambda b: [box(b, 0.062, 0.4, 0.018, (0, 0.2, s * 0.042)) for s in (-1, 1)], bevel=0.006)
    A.add('shoulder', GREEN, lambda b: box(b, 0.042, 0.34, 0.066, (0, 0.2, 0)), bevel=0.005)
    A.add('shoulder', STEEL, lambda b: (cyl(b, 0.011, 0.011, 0.24, (-0.056, 0.2, 0), n=16), cyl(b, 0.013, 0.013, 0.02, (-0.056, 0.33, 0), n=16)))
    A.add('shoulder', DARK, lambda b: cyl(b, 0.019, 0.019, 0.13, (-0.056, 0.1, 0), n=20), bevel=0.003)
    A.add('shoulder', NEON, lambda b: box(b, 0.005, 0.28, 0.012, (0.034, 0.2, 0)))

    A.node('elbow', 'shoulder', (0, 0.4, 0))
    A.add('elbow', DARK, lambda b: cyl(b, 0.05, 0.05, 0.12, rot=(PI / 2, 0, 0), n=36), bevel=0.005)
    A.add('elbow', BRASS, lambda b: [cyl(b, 0.038, 0.038, 0.02, (0, 0, s * 0.066), (PI / 2, 0, 0), n=36) for s in (-1, 1)], bevel=0.003)
    A.add('elbow', NEON, lambda b: [torus(b, 0.052, 0.0035, (0, 0, s * 0.055), ts=48) for s in (-1, 1)])
    A.add('elbow', CREAM, lambda b: box(b, 0.056, 0.34, 0.07, (0, 0.17, 0)), bevel=0.01)
    A.add('elbow', BRASS, lambda b: [box(b, 0.062, 0.012, 0.076, (0, y, 0)) for y in (0.08, 0.26)], bevel=0.002)
    A.add('elbow', RUBBER, lambda b: cyl(b, 0.006, 0.006, 0.3, (-0.036, 0.17, 0.02), n=10))
    A.add('elbow', GOLD, lambda b: box(b, 0.004, 0.12, 0.03, (0.03, 0.17, 0)))

    A.node('wrist', 'elbow', (0, 0.34, 0))
    A.add('wrist', DARK, lambda b: sph(b, 0.045))
    A.add('wrist', NEON, lambda b: torus(b, 0.047, 0.0035, rot=(PI / 2, 0, 0), ts=48))
    A.add('wrist', STEEL, lambda b: box(b, 0.11, 0.03, 0.066, (0, 0.06, 0)), bevel=0.006)
    A.add('wrist', CREAM, lambda b: box(b, 0.016, 0.085, 0.042, (-0.045, 0.11, 0)), bevel=0.004)
    A.add('wrist', NEON, lambda b: box(b, 0.018, 0.014, 0.044, (-0.045, 0.158, 0)))
    A.add('wrist', LASER, lambda b: cyl(b, 0.006, 0.006, 0.01, (0, 0.078, 0), n=12))

    A.node('claw', 'wrist', (0.03, 0.11, 0))
    A.add('claw', CREAM, lambda b: box(b, 0.016, 0.085, 0.042), bevel=0.004)
    A.add('claw', NEON, lambda b: box(b, 0.018, 0.014, 0.044, (0, 0.048, 0)))
    A.export()

# ══════════════════════════════════════════════════════════════════════════════
# MINI BOT — the Robotics 1 team robot. Forward is +X, origin on the floor at the centre.
# Laser-cut box frame (plywood walls, green left wall, white acrylic back), two NEO gearboxes at the
# back driving traction wheels, chain runs on the outside to the front omni wheels, REV power
# distribution hub on its orange printed mount over the gearboxes, 120A breaker, SparkMaxes and the
# RedBoard Arduino up front. Nodes: wheel_0 back-left, wheel_1 front-left, wheel_2 back-right,
# wheel_3 front-right (each spins about Z; its sprocket and hex shaft spin with it).
# ══════════════════════════════════════════════════════════════════════════════
YELLOW = M('fuse_yellow', '#f2b51d', 0.0, 0.4)

def build_minibot():
    A = Asset('minibot'); r = 'minibot'
    L, W, H, T, Y0 = 0.46, 0.32, 0.09, 0.006, 0.022
    yc = Y0 + H / 2
    BACK, FRONT, AXLE_Y, WR, WZ = -0.15, 0.16, 0.06, 0.06, 0.205
    # frame
    A.add(r, PLY, lambda b: (box(b, L, T, W, (0, Y0 + 0.003, 0)), box(b, L, H, T, (0, yc, W / 2 - T / 2)),
                             box(b, T, H, W - 2 * T, (L / 2 - T / 2, yc, 0))), bevel=0.0015, segs=1)
    A.add(r, PCB_GREEN, lambda b: box(b, L, H, T, (0, yc, -W / 2 + T / 2)), bevel=0.0015, segs=1)
    A.add(r, ACRYLIC, lambda b: box(b, T, H, W - 2 * T, (-L / 2 + T / 2, yc, 0)), bevel=0.0015, segs=1)
    A.add(r, BLUE, lambda b: ([box(b, 0.012, 0.08, 0.012, (sx * (L / 2 - 0.013), yc, sz * (W / 2 - 0.013))) for sx in (-1, 1) for sz in (-1, 1)]
                              + [box(b, 0.07, 0.012, 0.012, (0.04, Y0 + 0.012, sz * (W / 2 - 0.013))) for sz in (-1, 1)]), bevel=0.002, segs=1)
    A.add(r, STEEL, lambda b: [cyl(b, 0.016, 0.016, 0.01, (x, AXLE_Y, sz * (W / 2 + 0.003)), (PI / 2, 0, 0), n=24) for x in (BACK, FRONT) for sz in (-1, 1)])
    # gearboxes + NEO motors (back)
    def gearboxes(b):
        for sz in (-1, 1):
            for pz in (0.135, 0.095):
                box(b, 0.1, 0.085, 0.008, (BACK - 0.02, 0.07, sz * pz))
    A.add(r, DARK, gearboxes, bevel=0.003, segs=1)
    A.add(r, DARK, lambda b: [cyl(b, 0.006, 0.006, 0.04, (BACK - 0.02 + dx, 0.07 + dy, sz * 0.115), (PI / 2, 0, 0), n=10)
                              for sz in (-1, 1) for dx, dy in ((-0.04, 0.03), (0.04, 0.03), (-0.04, -0.03), (0.04, -0.03))])
    A.add(r, STEEL, lambda b: [gear(b, 0.032, 0.012, 40, 0.004, (BACK, AXLE_Y, sz * 0.115), (PI / 2, 0, 0)) for sz in (-1, 1)], bevel=0.0008, segs=1)
    A.add(r, M('neo_gray', '#2b2e30', 0.6, 0.4), lambda b: ([cyl(b, 0.03, 0.03, 0.085, (BACK - 0.035, 0.078, sz * 0.048), (PI / 2, 0, 0), n=32) for sz in (-1, 1)]
                                                         + [ring_of(lambda x, y, z, a, sz=sz: box(b, 0.004, 0.008, 0.06, (BACK - 0.035 + math.cos(a) * 0.03, 0.078 + math.sin(a) * 0.03, sz * 0.048), (0, 0, a)), 12, 1.0) for sz in (-1, 1)]),
          bevel=0.002)
    A.add(r, BLUE, lambda b: [cyl(b, 0.014, 0.014, 0.008, (BACK - 0.035, 0.078, sz * 0.003), (PI / 2, 0, 0), n=20) for sz in (-1, 1)])
    # REV power distribution hub on its orange printed mount
    A.add(r, ORANGE, lambda b: box(b, 0.21, 0.006, 0.12, (-0.1, 0.116, 0)), bevel=0.002, segs=1)
    A.add(r, DARK, lambda b: box(b, 0.2, 0.022, 0.11, (-0.1, 0.13, 0)), bevel=0.004)
    A.add(r, ORANGE, lambda b: [box(b, 0.0065, 0.009, 0.014, (-0.19 + i * 0.0085, 0.145, sz * 0.046)) for i in range(20) for sz in (-1, 1)])
    A.add(r, YELLOW, lambda b: [box(b, 0.012, 0.008, 0.009, (-0.05 + dx, 0.145, dz)) for dx in (0, 0.017) for dz in (-0.009, 0.009)])
    A.add(r, BLUE_LED, lambda b: box(b, 0.026, 0.002, 0.012, (-0.012, 0.1415, 0.0)))
    # 120A breaker (front right), SparkMaxes and the RedBoard
    A.add(r, DARK, lambda b: box(b, 0.06, 0.034, 0.046, (0.09, 0.042, 0.095)), bevel=0.004)
    A.add(r, WIRE_RED, lambda b: cyl(b, 0.007, 0.007, 0.008, (0.075, 0.063, 0.095), n=16))
    A.add(r, BRASS, lambda b: [cyl(b, 0.005, 0.005, 0.01, (0.105, 0.064, 0.095 + dz), n=8) for dz in (-0.013, 0.013)])
    A.add(r, WHITE, lambda b: [box(b, 0.07, 0.022, 0.035, (0.17, 0.037, dz)) for dz in (-0.07, -0.025)], bevel=0.003)
    A.add(r, LED, lambda b: [box(b, 0.004, 0.003, 0.004, (0.195, 0.049, dz)) for dz in (-0.07, -0.025)])
    A.add(r, STEEL, lambda b: [cyl(b, 0.003, 0.003, 0.03, (0.17 + dx, 0.04, 0.06 + dz), n=8) for dx in (-0.028, 0.028) for dz in (-0.02, 0.02)])
    A.add(r, RED_PCB, lambda b: box(b, 0.068, 0.004, 0.053, (0.17, 0.057, 0.06)), bevel=0.001, segs=1)
    A.add(r, DARK, lambda b: [box(b, 0.05, 0.007, 0.004, (0.17, 0.062, 0.06 + dz)) for dz in (-0.023, 0.023)])
    # wiring
    A.add(r, WIRE_RED, lambda b: (torus(b, 0.05, 0.0035, (0.0, 0.1, 0.07), (0, 0, 0), ts=20, rs=8, arc=PI * 0.8),
                                  torus(b, 0.07, 0.0035, (0.03, 0.08, -0.03), (0, 0.3, 0), ts=20, rs=8, arc=PI * 0.7)))
    A.add(r, RUBBER, lambda b: (torus(b, 0.055, 0.0035, (0.02, 0.095, 0.0), (0, -0.2, 0), ts=20, rs=8, arc=PI * 0.75),
                                torus(b, 0.04, 0.003, (0.12, 0.06, -0.05), (0, 0.6, 0), ts=16, rs=8, arc=PI * 0.8)))
    # #25 chain runs on the outside of both walls
    def chains(b):
        R = 0.024
        span = FRONT - BACK
        Ltot = 2 * span + 2 * PI * R
        n = int(Ltot / 0.0127)
        for sz in (-1, 1):
            z = sz * (W / 2 + 0.012)
            for k in range(n):
                s = k / n * Ltot
                if s < span:
                    x, y, a = BACK + s, AXLE_Y + R, 0.0
                elif s < span + PI * R:
                    t = (s - span) / R
                    x, y, a = FRONT + R * math.sin(t), AXLE_Y + R * math.cos(t), -t
                elif s < 2 * span + PI * R:
                    x, y, a = FRONT - (s - span - PI * R), AXLE_Y - R, PI
                else:
                    t = (s - 2 * span - PI * R) / R
                    x, y, a = BACK - R * math.sin(t), AXLE_Y - R * math.cos(t), PI - t
                box(b, 0.0105, 0.0045, 0.006, (x, y, z), (0, 0, a))
    A.add(r, DARK, chains)
    # wheels (traction at the back, omni at the front), each with its sprocket and hex shaft
    for i, (x, sz, kind) in enumerate([(BACK, -1, 'traction'), (FRONT, -1, 'omni'), (BACK, 1, 'traction'), (FRONT, 1, 'omni')]):
        n = A.node(f'wheel_{i}', r, (x, AXLE_Y, sz * WZ))
        inward = -sz
        A.add(n, STEEL, lambda b, inward=inward: (cyl(b, 0.007, 0.007, 0.08, (0, 0, inward * 0.03), (PI / 2, 0, 0), n=6),
                                                    gear(b, 0.021, 0.004, 15, 0.005, (0, 0, inward * 0.028), (PI / 2, 0, 0))))
        if kind == 'traction':
            A.add(n, RUBBER, lambda b: (cyl(b, WR, WR, 0.034, rot=(PI / 2, 0, 0), n=40),
                                        ring_of(lambda xx, yy, zz, a: box(b, 0.005, 0.009, 0.03, (math.cos(a) * (WR + 0.0015), math.sin(a) * (WR + 0.0015), 0), (0, 0, a)), 24, 1.0)),
                  bevel=0.004)
            A.add(n, DARK, lambda b: (cyl(b, 0.041, 0.041, 0.036, rot=(PI / 2, 0, 0), n=32),
                                      ring_of(lambda xx, yy, zz, a: box(b, 0.032, 0.006, 0.03, (math.cos(a) * 0.024, math.sin(a) * 0.024, 0), (0, 0, a)), 6, 1.0)))
        else:
            A.add(n, DARK, lambda b: ([cyl(b, 0.05, 0.05, 0.006, (0, 0, dz), (PI / 2, 0, 0), n=36) for dz in (-0.011, 0.011)]
                                      + [cyl(b, 0.014, 0.014, 0.034, rot=(PI / 2, 0, 0), n=20)]), bevel=0.0015, segs=1)
            A.add(n, OMNI_GRAY, lambda b: [cyl(b, 0.011, 0.011, 0.028, (math.cos(a) * 0.051, math.sin(a) * 0.051, dz), (0, 0, a), n=14)
                                           for row, dz in enumerate((-0.011, 0.011)) for a in [2 * PI * (k + row * 0.5) / 9 for k in range(9)]],
                  bevel=0.003)
    A.export()

# ══════════════════════════════════════════════════════════════════════════════
# WORKSHOP TOOLS (each sits on the bench at its own origin)
# ══════════════════════════════════════════════════════════════════════════════
def build_drill():
    A = Asset('drill_press'); r = 'drill_press'
    A.add(r, GREEN, lambda b: box(b, 0.3, 0.03, 0.22, (0, 0.015, 0)), bevel=0.006)
    A.add(r, STEEL, lambda b: (cyl(b, 0.025, 0.025, 0.55, (0, 0.29, -0.07), n=32),
                               cyl(b, 0.09, 0.09, 0.014, (0, 0.2, 0.01), n=48),
                               box(b, 0.05, 0.03, 0.09, (0, 0.2, -0.04)),
                               cyl(b, 0.017, 0.017, 0.08, (0, 0.41, 0.02), n=24),
                               cyl(b, 0.012, 0.022, 0.05, (0, 0.355, 0.02), n=24)), bevel=0.003)
    A.add(r, GREEN, lambda b: box(b, 0.15, 0.13, 0.22, (0, 0.5, -0.03)), bevel=0.016)
    A.add(r, CREAM, lambda b: box(b, 0.16, 0.045, 0.27, (0, 0.587, -0.045)), bevel=0.012)
    A.add(r, DARK, lambda b: (cyl(b, 0.05, 0.05, 0.12, (0, 0.5, -0.19), (PI / 2, 0, 0), n=36),
                              ring_of(lambda x, y, z, a: box(b, 0.006, 0.012, 0.1, (math.cos(a) * 0.052, 0.5 + math.sin(a) * 0.052, -0.19), (0, 0, a)), 12, 1.0),
                              cyl(b, 0.016, 0.016, 0.03, (0.085, 0.48, 0.02), (0, 0, PI / 2), n=20)), bevel=0.003)
    A.add(r, BRASS, lambda b: cyl(b, 0.004, 0.004, 0.07, (0, 0.3, 0.02), n=10))
    A.add(r, STEEL, lambda b: [cyl(b, 0.005, 0.005, 0.13, (0.1, 0.48 + math.cos(a) * 0.065, 0.02 + math.sin(a) * 0.065), (a, 0, 0), n=10) for a in (0, 2.1, 4.2)])
    A.add(r, RUBBER, lambda b: [sph(b, 0.012, (0.1, 0.48 + math.cos(a) * 0.13, 0.02 + math.sin(a) * 0.13), 14, 10) for a in (0, 2.1, 4.2)])
    A.add(r, GOLD, lambda b: cyl(b, 0.014, 0.014, 0.006, (0.05, 0.432, 0.07), n=20))
    A.add(r, NEON, lambda b: box(b, 0.1, 0.008, 0.004, (0, 0.53, 0.081)))
    A.export()

def build_laser():
    A = Asset('laser_cutter'); r = 'laser_cutter'
    A.add(r, DARK, lambda b: box(b, 0.55, 0.17, 0.36, (0, 0.085, 0)), bevel=0.012)
    A.add(r, GREEN, lambda b: box(b, 0.53, 0.025, 0.34, (0, 0.18, 0)), bevel=0.006)
    A.add(r, GLASS, lambda b: box(b, 0.44, 0.07, 0.26, (0, 0.215, 0)), bevel=0.01)
    A.add(r, STEEL, lambda b: (box(b, 0.46, 0.01, 0.012, (0, 0.188, 0.0)), box(b, 0.42, 0.004, 0.24, (0, 0.17, 0))))
    A.add(r, SCREEN, lambda b: box(b, 0.1, 0.055, 0.006, (0.19, 0.11, 0.181)), bevel=0.002)
    A.add(r, NEON, lambda b: (box(b, 0.08, 0.035, 0.002, (0.19, 0.112, 0.184)), box(b, 0.5, 0.004, 0.004, (0, 0.006, 0.18))))
    A.add(r, LASER, lambda b: cyl(b, 0.012, 0.012, 0.012, (-0.23, 0.2, 0.14), n=20))
    A.add(r, DARK, lambda b: [box(b, 0.004, 0.012, 0.22, (0.276, 0.04 + i * 0.022, 0)) for i in range(5)])
    A.node('laser_head', r, (0, 0.205, 0))
    A.add('laser_head', STEEL, lambda b: box(b, 0.04, 0.03, 0.04), bevel=0.004)
    A.add('laser_head', LASER, lambda b: (cyl(b, 0.0018, 0.0018, 0.035, (0, -0.03, 0), n=8), sph(b, 0.006, (0, -0.048, 0), 10, 8)))
    A.export()

def build_printer():
    A = Asset('printer'); r = 'printer'
    A.add(r, DARK, lambda b: (box(b, 0.4, 0.05, 0.36, (0, 0.025, 0)), box(b, 0.4, 0.03, 0.36, (0, 0.425, 0))), bevel=0.01)
    A.add(r, GREEN, lambda b: [box(b, 0.025, 0.36, 0.025, (x, 0.23, z)) for x in (-0.187, 0.187) for z in (-0.167, 0.167)], bevel=0.004)
    A.add(r, GLASS, lambda b: (box(b, 0.35, 0.34, 0.004, (0, 0.23, -0.172)), box(b, 0.004, 0.34, 0.31, (-0.192, 0.23, 0))))
    A.add(r, STEEL, lambda b: (box(b, 0.28, 0.012, 0.26, (0, 0.065, 0)), box(b, 0.36, 0.014, 0.014, (0, 0.22, -0.02)),
                               [cyl(b, 0.004, 0.004, 0.34, (x, 0.23, 0.15), n=8) for x in (-0.16, 0.16)]), bevel=0.003)
    A.add(r, BRASS, lambda b: box(b, 0.27, 0.003, 0.25, (0, 0.072, 0)))
    A.add(r, PLA, lambda b: (gear(b, 0.04, 0.03, 14, 0.01, (0, 0.089, 0)), cyl(b, 0.012, 0.012, 0.03, (0.08, 0.089, 0.06), n=6)))
    A.add(r, SCREEN, lambda b: box(b, 0.09, 0.04, 0.004, (0.12, 0.028, 0.181)))
    A.add(r, NEON, lambda b: (box(b, 0.07, 0.025, 0.002, (0.12, 0.028, 0.184)), box(b, 0.36, 0.004, 0.004, (0, 0.408, 0.17))))
    A.add(r, DARK, lambda b: (cyl(b, 0.085, 0.085, 0.008, (0.27, 0.16, 0), (0, 0, PI / 2), n=40), cyl(b, 0.085, 0.085, 0.008, (0.33, 0.16, 0), (0, 0, PI / 2), n=40),
                              box(b, 0.02, 0.12, 0.02, (0.3, 0.07, 0))), bevel=0.002)
    A.add(r, PLA, lambda b: cyl(b, 0.07, 0.07, 0.052, (0.3, 0.16, 0), (0, 0, PI / 2), n=40))
    A.node('head', r, (0, 0.2, 0))
    A.add('head', DARK, lambda b: box(b, 0.06, 0.06, 0.055), bevel=0.007)
    A.add('head', BRASS, lambda b: (cyl(b, 0.018, 0.018, 0.006, (0, 0, 0.03), (PI / 2, 0, 0), n=24), cyl(b, 0.003, 0.008, 0.02, (0, -0.04, 0), n=12)))
    A.add('head', NEON, lambda b: box(b, 0.04, 0.004, 0.003, (0, 0.02, 0.029)))
    A.export()

def build_gearbox():
    A = Asset('gearbox'); r = 'gearbox'
    A.add(r, ALU, lambda b: [box(b, 0.24, 0.18, 0.012, (0, 0.11, s * 0.04)) for s in (-1, 1)], bevel=0.005)
    A.add(r, STEEL, lambda b: [cyl(b, 0.006, 0.006, 0.08, (x, y, 0), (PI / 2, 0, 0), n=10) for x in (-0.105, 0.105) for y in (0.035, 0.185)])
    A.add(r, DARK, lambda b: (cyl(b, 0.03, 0.03, 0.1, (0.07, 0.13, -0.1), (PI / 2, 0, 0), n=32),
                              ring_of(lambda x, y, z, a: box(b, 0.005, 0.01, 0.07, (0.07 + math.cos(a) * 0.031, 0.13 + math.sin(a) * 0.031, -0.1), (0, 0, a)), 10, 1.0)), bevel=0.003)
    A.add(r, BRASS, lambda b: cyl(b, 0.022, 0.022, 0.008, (0.07, 0.13, -0.153), (PI / 2, 0, 0), n=32))
    A.add(r, RUBBER, lambda b: torus(b, 0.05, 0.004, (0.07, 0.1, -0.15), (0, PI / 2, 0), ts=24, arc=PI))
    A.add(r, STEEL, lambda b: cyl(b, 0.009, 0.009, 0.15, (-0.035, 0.13, 0.04), (PI / 2, 0, 0), n=6))
    A.node('gear_a', r, (0.07, 0.13, 0))
    A.add('gear_a', BRASS, lambda b: gear(b, 0.026, 0.014, 12, 0.009, rot=(PI / 2, 0, 0)), bevel=0.001, segs=1)
    A.node('gear_b', r, (-0.035, 0.13, 0))
    A.add('gear_b', GREEN, lambda b: gear(b, 0.068, 0.014, 30, 0.009, rot=(PI / 2, 0, 0)), bevel=0.001, segs=1)
    A.add('gear_b', NEON, lambda b: torus(b, 0.05, 0.0025, (0, 0, 0.008), ts=48))
    A.export()

def build_tap():
    A = Asset('tap'); r = 'tap'
    A.add(r, DARK, lambda b: cyl(b, 0.007, 0.007, 0.22, (0, 0.012, 0), (0, 0, PI / 2), n=14))
    A.add(r, GREEN, lambda b: [cyl(b, 0.011, 0.011, 0.05, (s * 0.085, 0.012, 0), (0, 0, PI / 2), n=18) for s in (-1, 1)], bevel=0.003)
    A.add(r, STEEL, lambda b: (box(b, 0.03, 0.024, 0.03, (0, 0.014, 0)), cyl(b, 0.006, 0.006, 0.09, (0, 0.012, 0.06), (PI / 2, 0, 0), n=12),
                               [torus(b, 0.0062, 0.0012, (0, 0.012, 0.075 + i * 0.006), ts=12, rs=6) for i in range(6)]), bevel=0.002)
    A.add(r, STEEL, lambda b: cyl(b, 0.012, 0.012, 0.17, (0.03, 0.012, -0.08), (0, 0, PI / 2), n=6))
    A.add(r, PLA, lambda b: [cyl(b, 0.018 * s, 0.018 * s, 0.03, (0.17, 0.015, -0.02 + i * 0.05), n=6) for i, s in enumerate((1.001, 1.005, 1.01))])
    A.export()

def build_chain():
    A = Asset('chain'); r = 'chain'
    A.add(r, WOOD, lambda b: box(b, 0.42, 0.012, 0.17, (0, 0.006, 0)), bevel=0.002)
    for name, x in (('sprocket_a', -0.12), ('sprocket_b', 0.12)):
        A.node(name, r, (x, 0.035, 0))
        A.add(name, BRASS, lambda b: gear(b, 0.05, 0.008, 16, 0.009), bevel=0.001, segs=1)
        A.add(name, STEEL, lambda b: (cyl(b, 0.016, 0.016, 0.022, n=24), cyl(b, 0.008, 0.008, 0.06, (0, -0.012, 0), n=6)))
    A.add(r, DARK, lambda b: [box(b, 0.03, 0.035, 0.035, (x, 0.018, 0)) for x in (-0.12, 0.12)], bevel=0.003)

    def chain_links(b):
        R, half, pitch = 0.06, 0.12, 0.0127
        L = 2 * PI * R + 4 * half
        n = int(L / pitch)
        for k in range(n):
            s = k / n * L
            if s < 2 * half:                       # top straight, left → right
                x, z, a = -half + s, -R, 0.0
            elif s < 2 * half + PI * R:           # right curve
                t = (s - 2 * half) / R
                x, z, a = half + R * math.sin(t), -R * math.cos(t), -t
            elif s < 4 * half + PI * R:           # bottom straight, right → left
                x, z, a = half - (s - 2 * half - PI * R), R, PI
            else:                                  # left curve
                t = (s - 4 * half - PI * R) / R
                x, z, a = -half - R * math.sin(t), R * math.cos(t), PI - t
            box(b, 0.012, 0.007, 0.004, (x, 0.035, z), (0, a, 0))
            cyl(b, 0.003, 0.003, 0.01, (x, 0.035, z), n=8)
    A.add(r, DARK, chain_links)
    A.export()

def build_safety():
    A = Asset('safety_glasses'); r = 'safety_glasses'
    A.add(r, DARK, lambda b: ([torus(b, 0.06, 0.007, (x, 0.012, 0), (PI / 2, 0, 0), ts=40) for x in (-0.075, 0.075)]
                              + [cyl(b, 0.006, 0.006, 0.05, (0, 0.012, 0), (0, 0, PI / 2), n=10)]
                              + [box(b, 0.012, 0.01, 0.2, (s * 0.142, 0.012, -0.1), (0, s * 0.12, 0)) for s in (-1, 1)]))
    A.add(r, LENS, lambda b: [cyl(b, 0.058, 0.058, 0.004, (x, 0.012, 0), n=40) for x in (-0.075, 0.075)])
    A.add(r, NEON, lambda b: [box(b, 0.004, 0.012, 0.06, (s * 0.136, 0.014, -0.02)) for s in (-1, 1)])
    A.export()

def build_cad():
    A = Asset('cad_station'); r = 'cad_station'
    A.add(r, DARK, lambda b: (box(b, 0.26, 0.016, 0.18, (0, 0.008, -0.02)), box(b, 0.8, 0.46, 0.03, (0, 0.5, 0)),
                              box(b, 0.12, 0.12, 0.04, (0, 0.5, -0.035))), bevel=0.008)
    A.add(r, STEEL, lambda b: (cyl(b, 0.016, 0.016, 0.42, (0, 0.24, -0.05), n=24),))
    A.add(r, SCREEN, lambda b: box(b, 0.77, 0.43, 0.002, (0, 0.5, 0.0155)))
    A.add(r, NEON, lambda b: (box(b, 0.7, 0.006, 0.02, (0, 0.268, 0.0)), box(b, 0.04, 0.004, 0.002, (0.34, 0.288, 0.016))))
    A.add(r, GREEN, lambda b: box(b, 0.36, 0.014, 0.11, (0, 0.007, 0.2)), bevel=0.004)
    A.add(r, CREAM, lambda b: [box(b, 0.022, 0.006, 0.022, (-0.16 + i * 0.027, 0.016, 0.17 + j * 0.027)) for i in range(13) for j in range(3)])
    A.add(r, DARK, lambda b: sph(b, 0.022, (0.26, 0.012, 0.2), 18, 10))
    A.export()

# ══════════════════════════════════════════════════════════════════════════════
# ROOM PROPS
# ══════════════════════════════════════════════════════════════════════════════
def build_bench():
    A = Asset('bench'); r = 'bench'
    A.add(r, WOOD, lambda b: box(b, 4.8, 0.06, 0.95, (0, 0.905, 0)), bevel=0.012)
    A.add(r, BRASS, lambda b: box(b, 4.82, 0.018, 0.018, (0, 0.872, 0.48)), bevel=0.003)
    A.add(r, NEON, lambda b: box(b, 4.6, 0.006, 0.01, (0, 0.866, 0.455)))
    A.add(r, DARK, lambda b: ([box(b, 0.07, 0.87, 0.07, (x, 0.435, z)) for x in (-2.25, 2.25) for z in (-0.4, 0.4)]
                              + [box(b, 4.5, 0.05, 0.05, (0, 0.82, z)) for z in (-0.4, 0.4)]), bevel=0.006)
    A.add(r, GREEN, lambda b: (box(b, 4.5, 0.03, 0.8, (0, 0.3, 0)),
                               [box(b, 0.7, 0.5, 0.8, (x, 0.58, -0.02)) for x in (-1.75, 1.75)]), bevel=0.01)
    A.add(r, CREAM, lambda b: [box(b, 0.66, 0.145, 0.012, (x, 0.42 + j * 0.16, 0.385)) for x in (-1.75, 1.75) for j in range(3)], bevel=0.004)
    A.add(r, BRASS, lambda b: [box(b, 0.16, 0.014, 0.022, (x, 0.45 + j * 0.16, 0.4)) for x in (-1.75, 1.75) for j in range(3)], bevel=0.004)
    A.add(r, GOLD, lambda b: [sph(b, 0.012, (x + 0.27, 0.78, 0.394), 12, 8) for x in (-1.75, 1.75)])
    A.export()

def build_pegboard():
    A = Asset('pegboard'); r = 'pegboard'
    A.add(r, PEG, lambda b: box(b, 2.4, 1.3, 0.04), bevel=0.01)
    A.add(r, DARK, lambda b: [cyl(b, 0.008, 0.008, 0.002, (-1.12 + i * 0.08, -0.6 + j * 0.08, 0.021), (PI / 2, 0, 0), n=8)
                              for i in range(29) for j in range(16)])
    A.add(r, BRASS, lambda b: box(b, 2.44, 0.03, 0.05, (0, 0.665, 0.01)), bevel=0.004)
    # wrench
    A.add(r, STEEL, lambda b: (box(b, 0.04, 0.42, 0.012, (-0.85, 0.05, 0.05)), torus(b, 0.035, 0.012, (-0.85, 0.3, 0.05), ts=24),
                               torus(b, 0.03, 0.011, (-0.85, -0.2, 0.05), ts=24)), bevel=0.003)
    # screwdrivers
    A.add(r, GREEN, lambda b: [cyl(b, 0.022, 0.026, 0.14, (x, 0.2, 0.06), n=8) for x in (-0.5, -0.38)], bevel=0.004)
    A.add(r, STEEL, lambda b: [cyl(b, 0.006, 0.006, 0.24, (x, 0.01, 0.06), n=10) for x in (-0.5, -0.38)])
    # hammer
    A.add(r, WOOD, lambda b: cyl(b, 0.016, 0.02, 0.42, (0.05, 0.0, 0.06), n=14))
    A.add(r, DARK, lambda b: box(b, 0.2, 0.05, 0.05, (0.05, 0.24, 0.06)), bevel=0.008)
    # pliers
    A.add(r, GREEN, lambda b: [box(b, 0.025, 0.24, 0.012, (0.45 + s * 0.03, -0.05, 0.05), (0, 0, s * 0.18)) for s in (-1, 1)], bevel=0.004)
    A.add(r, STEEL, lambda b: box(b, 0.05, 0.1, 0.014, (0.45, 0.13, 0.05)), bevel=0.003)
    # tape measure + calipers
    A.add(r, BRASS, lambda b: cyl(b, 0.06, 0.06, 0.035, (0.85, 0.25, 0.05), (PI / 2, 0, 0), n=32), bevel=0.006)
    A.add(r, STEEL, lambda b: (box(b, 0.02, 0.4, 0.006, (0.85, -0.12, 0.05)), box(b, 0.08, 0.02, 0.008, (0.82, 0.07, 0.05))))
    A.add(r, NEON, lambda b: box(b, 2.3, 0.006, 0.006, (0, -0.64, 0.03)))
    A.export()

# ══════════════════════════════════════════════════════════════════════════════
# ENGINEERING 2 ROOM — light variant of the palette: cream, racing green, brass, brushed steel.
# The blueprint paper, laptop screen text and whiteboard text stay in the React code on top.
# ══════════════════════════════════════════════════════════════════════════════
CREAM_PAINT = M('cream_paint', '#efe8d6', 0.0, 0.55)
SATIN_STEEL = M('satin_steel', '#9aa39c', 0.75, 0.32)
LAPTOP = M('laptop_alu', '#2a2f2c', 0.65, 0.38)
CARDBOARD = M('cardboard', '#b8915f', 0.0, 0.85)
VEX_RED = M('vex_red', '#c62f2f', 0.1, 0.5)
BIN_BLUE = M('bin_blue', '#2f5fae', 0.0, 0.45)
PAPER = M('paper', '#f6f2e6', 0.0, 0.9)
MARKER_BLUE = M('marker_blue', '#2d5fbf', 0.0, 0.4)
LCD = M('lcd', '#a9c2a8', 0.0, 0.3)

def seg(b, p1, p2, r, n=12):
    """Cylinder from p1 to p2."""
    p1, p2 = Vector(p1), Vector(p2)
    d = p2 - p1
    q = Vector((0, 1, 0)).rotation_difference(d.normalized())
    m = Matrix.Translation((p1 + p2) / 2) @ q.to_matrix().to_4x4() @ YUP
    bmesh.ops.create_cone(b, cap_ends=True, cap_tris=False, segments=n, radius1=r, radius2=r, depth=d.length, matrix=m)

def prism(b, pts, h, pos=(0, 0, 0), rot=(0, 0, 0)):
    """Flat polygon (x, z points) extruded up by h."""
    m = RT(pos, rot)
    bot = [b.verts.new(m @ Vector((x, 0, z))) for x, z in pts]
    top = [b.verts.new(m @ Vector((x, h, z))) for x, z in pts]
    b.faces.new(bot); b.faces.new(list(reversed(top)))
    for i in range(len(pts)):
        j = (i + 1) % len(pts)
        b.faces.new((bot[i], bot[j], top[j], top[i]))

def open_bin(b, w, h, d, pos, t=0.006):
    x, y, z = pos
    box(b, w, t, d, (x, y + t / 2, z))
    box(b, w, h, t, (x, y + h / 2, z - d / 2 + t / 2)); box(b, w, h * 0.7, t, (x, y + h * 0.35, z + d / 2 - t / 2))
    box(b, t, h, d, (x - w / 2 + t / 2, y + h / 2, z)); box(b, t, h, d, (x + w / 2 - t / 2, y + h / 2, z))

def c_channel(b, length, pos, rot=(0, 0, 0)):
    """VEX 1x5x1 aluminium C-channel lying along local X."""
    m = RT(pos, rot)
    for p, s in (((0, 0, 0), (length, 0.003, 0.06)), ((0, 0.007, 0.0285), (length, 0.014, 0.003)), ((0, 0.007, -0.0285), (length, 0.014, 0.003))):
        bmesh.ops.create_cube(b, size=1, matrix=m @ RT(p) @ Matrix.Diagonal((*s, 1)))

def c_channel_holes(b, length, pos, rot=(0, 0, 0)):
    m = RT(pos, rot)
    k = int(length / 0.0127)
    for i in range(k):
        for j in range(-2, 3):
            bmesh.ops.create_cube(b, size=1, matrix=m @ RT((-length / 2 + 0.0064 + i * 0.0127, 0.0016, j * 0.0115)) @ Matrix.Diagonal((0.0045, 0.0005, 0.0045, 1)))

def vex_wheel(b, r, w, pos, rot=(0, 0, 0)):
    torus(b, r - 0.012, 0.012, pos, rot, ts=32, rs=10)

def build_drafting_table():
    A = Asset('drafting_table'); r = 'drafting_table'
    for x in (-0.75, 0.75):
        A.add(r, SATIN_STEEL, lambda b, x=x: (seg(b, (x, 0.03, 0.3), (x, 0.95, 0.0), 0.018), seg(b, (x, 0.03, -0.3), (x, 0.95, 0.0), 0.018)))
        A.add(r, DARK, lambda b, x=x: (box(b, 0.06, 0.03, 0.74, (x, 0.015, 0)), cyl(b, 0.032, 0.032, 0.05, (x, 0.95, 0), (0, 0, PI / 2), n=24)), bevel=0.004)
        A.add(r, BRASS, lambda b, x=x: cyl(b, 0.022, 0.022, 0.03, (x + (0.04 if x > 0 else -0.04), 0.95, 0), (0, 0, PI / 2), n=6), bevel=0.002)
    A.add(r, SATIN_STEEL, lambda b: (seg(b, (-0.75, 0.25, 0.0), (0.75, 0.25, 0.0), 0.016), seg(b, (-0.75, 0.95, 0.0), (0.75, 0.95, 0.0), 0.012)))
    # tilting drawing board (tilt is applied by the site so the paper overlay lines up)
    A.node('board', r, (0, 1.0, 0))
    A.add('board', CREAM_PAINT, lambda b: box(b, 1.8, 0.04, 1.1), bevel=0.01)
    A.add('board', SATIN_STEEL, lambda b: (box(b, 1.72, 0.035, 0.025, (0, 0.03, 0.565)), [seg(b, (x, 0.03, -0.53), (x, 0.03, 0.53), 0.0015, 6) for x in (-0.87, 0.87)]), bevel=0.003)
    A.add('board', GREEN, lambda b: box(b, 1.7, 0.012, 0.05, (0, 0.035, 0.3)), bevel=0.003)
    A.add('board', BRASS, lambda b: [cyl(b, 0.014, 0.014, 0.02, (x, 0.04, 0.3), n=20) for x in (-0.86, 0.86)])
    A.add('board', LENS, lambda b: prism(b, [(0, 0), (0.26, 0), (0, 0.18)], 0.004, (-0.55, 0.022, -0.05)))
    A.add('board', YELLOW, lambda b: cyl(b, 0.006, 0.006, 0.17, (0.45, 0.045, 0.18), (0, 0.6, PI / 2), n=6))
    A.add('board', DARK, lambda b: cyl(b, 0.0025, 0.006, 0.02, (0.45 + math.cos(0.6) * 0.094, 0.045, 0.18 - math.sin(0.6) * 0.094), (0, 0.6, -PI / 2), n=6))
    A.add('board', PLY, lambda b: box(b, 0.05, 0.012, 0.02, (0.25, 0.028, 0.42), (0, 0.3, 0)), bevel=0.003)
    # architect's lamp clamped to the left leg
    A.add(r, DARK, lambda b: (box(b, 0.05, 0.06, 0.05, (-0.75, 0.98, -0.08)), sph(b, 0.018, (-0.7, 1.45, -0.02), 14, 10)), bevel=0.004)
    A.add(r, SATIN_STEEL, lambda b: (seg(b, (-0.75, 1.0, -0.08), (-0.7, 1.45, -0.02), 0.008), seg(b, (-0.7, 1.45, -0.02), (-0.42, 1.5, 0.12), 0.008),
                                     seg(b, (-0.76, 1.02, -0.06), (-0.71, 1.44, 0.0), 0.003, 6)))
    A.add(r, GREEN, lambda b: cyl(b, 0.032, 0.075, 0.09, (-0.4, 1.46, 0.13), (0.35, 0, 0.25), n=32), bevel=0.003)
    A.node('lamp_bulb', r, (-0.395, 1.415, 0.14))
    A.add('lamp_bulb', GOLD, lambda b: sph(b, 0.028, (0, 0, 0), 16, 10))
    # stool
    A.add(r, DARK, lambda b: ([box(b, 0.3, 0.03, 0.04, (0.2 + math.cos(a) * 0.14, 0.05, 0.95 - math.sin(a) * 0.14), (0, a, 0)) for a in [2 * PI * k / 5 for k in range(5)]]
                              + [sph(b, 0.022, (0.2 + math.cos(a) * 0.27, 0.022, 0.95 - math.sin(a) * 0.27), 12, 8) for a in [2 * PI * k / 5 for k in range(5)]]
                              + [cyl(b, 0.035, 0.035, 0.08, (0.2, 0.08, 0.95), n=24), cyl(b, 0.16, 0.18, 0.03, (0.2, 0.615, 0.95), n=32)]), bevel=0.004)
    A.add(r, SATIN_STEEL, lambda b: (cyl(b, 0.022, 0.022, 0.52, (0.2, 0.36, 0.95), n=24), torus(b, 0.2, 0.01, (0.2, 0.3, 0.95), (PI / 2, 0, 0), ts=40),
                                     [seg(b, (0.2, 0.3, 0.95), (0.2 + math.cos(a) * 0.2, 0.3, 0.95 - math.sin(a) * 0.2), 0.006, 8) for a in (0.3, 2.4, 4.5)]))
    A.add(r, GREEN, lambda b: cyl(b, 0.2, 0.2, 0.06, (0.2, 0.66, 0.95), n=40), bevel=0.022)
    A.export()

def build_side_desk():
    A = Asset('side_desk'); r = 'side_desk'
    A.add(r, CREAM_PAINT, lambda b: box(b, 1.5, 0.04, 0.75, (0, 0.76, 0)), bevel=0.006)
    A.add(r, GREEN, lambda b: ([box(b, 0.04, 0.74, 0.04, (x, 0.37, z)) for x in (-0.7, 0.7) for z in (-0.33, 0.33)]
                               + [box(b, 1.36, 0.04, 0.03, (0, 0.71, z)) for z in (-0.33, 0.33)]
                               + [box(b, 0.42, 0.46, 0.62, (0.47, 0.5, 0.0))]), bevel=0.004)
    A.add(r, CREAM_PAINT, lambda b: [box(b, 0.38, 0.13, 0.01, (0.47, 0.35 + j * 0.15, 0.315)) for j in range(3)], bevel=0.003)
    A.add(r, BRASS, lambda b: [box(b, 0.1, 0.012, 0.018, (0.47, 0.38 + j * 0.15, 0.325)) for j in range(3)], bevel=0.003)
    # laptop (base here, lid on its own node so the site can tilt it to match the screen overlay)
    A.add(r, LAPTOP, lambda b: box(b, 0.5, 0.02, 0.34, (-0.2, 0.79, 0.05)), bevel=0.005)
    A.add(r, DARK, lambda b: ([box(b, 0.026, 0.004, 0.022, (-0.4 + i * 0.031, 0.801, -0.06 + j * 0.03)) for i in range(14) for j in range(4)]
                              + [box(b, 0.16, 0.002, 0.08, (-0.2, 0.8, 0.14))]))
    A.node('lid', r, (-0.2, 0.8, -0.12))
    A.add('lid', LAPTOP, lambda b: box(b, 0.5, 0.34, 0.015, (0, 0.17, 0)), bevel=0.004)
    # sketchbook, calipers, a VEX gear pair and a mug
    A.add(r, GREEN, lambda b: box(b, 0.3, 0.012, 0.4, (0.4, 0.786, 0.05), (0, -0.2, 0)), bevel=0.002)
    A.add(r, PAPER, lambda b: box(b, 0.285, 0.012, 0.385, (0.402, 0.796, 0.052), (0, -0.2, 0)))
    A.add(r, SATIN_STEEL, lambda b: [torus(b, 0.008, 0.0015, (0.4 - 0.15 * math.cos(0.2) + 0.0, 0.795, 0.05 - 0.15 * math.sin(0.2) * -1 + (i - 7) * 0.025), (0, PI / 2 - 0.2, 0), ts=14, rs=6) for i in range(15)])
    A.add(r, STEEL, lambda b: (box(b, 0.03, 0.005, 0.22, (0.42, 0.806, 0.0), (0, 0.5, 0)),
                               box(b, 0.012, 0.005, 0.07, (0.42 - math.sin(0.5) * 0.1 + 0.03, 0.806, -math.cos(0.5) * 0.1), (0, 0.5 - PI / 2, 0))), bevel=0.001, segs=1)
    A.add(r, DARK, lambda b: box(b, 0.045, 0.012, 0.05, (0.42 + math.sin(0.5) * 0.02, 0.81, math.cos(0.5) * 0.02), (0, 0.5, 0)), bevel=0.003)
    A.add(r, LCD, lambda b: box(b, 0.03, 0.002, 0.018, (0.42 + math.sin(0.5) * 0.02, 0.817, math.cos(0.5) * 0.02), (0, 0.5, 0)))
    A.add(r, VEX_RED, lambda b: (gear(b, 0.03, 0.008, 36, 0.004, (0.13, 0.786, 0.26)), gear(b, 0.011, 0.008, 12, 0.004, (0.18, 0.786, 0.22))), bevel=0.0008, segs=1)
    A.add(r, GREEN, lambda b: (cyl(b, 0.04, 0.037, 0.1, (-0.62, 0.83, 0.22), n=32), torus(b, 0.028, 0.007, (-0.66, 0.83, 0.22), (0, 0, 0), ts=20, rs=8, arc=PI)), bevel=0.003)
    A.add(r, DARK, lambda b: cyl(b, 0.034, 0.034, 0.004, (-0.62, 0.877, 0.22), n=32))
    A.export()

def build_parts_shelf():
    A = Asset('parts_shelf'); r = 'parts_shelf'
    A.add(r, GREEN, lambda b: [box(b, 0.04, 2.0, 0.4, (x, 1.0, 0)) for x in (-0.42, 0.42)], bevel=0.004)
    A.add(r, CREAM_PAINT, lambda b: ([box(b, 0.8, 0.03, 0.4, (0, y, 0)) for y in (0.05, 0.5, 1.05, 1.6, 1.98)] + [box(b, 0.8, 1.95, 0.008, (0, 1.0, -0.196))]), bevel=0.003)
    # bottom shelf: parts bins
    A.add(r, BIN_BLUE, lambda b: [open_bin(b, 0.24, 0.13, 0.3, (x, 0.065, 0.02)) for x in (-0.24, 0.0, 0.24)])
    A.add(r, STEEL, lambda b: [cyl(b, 0.003, 0.003, 0.06, (x + dx, 0.17, 0.02 + dz), (0.3, 0, 0.4), n=6) for x in (-0.24, 0.24) for dx, dz in ((-0.05, -0.06), (0.03, 0.04), (0.06, -0.02), (-0.02, 0.07))])
    A.add(r, VEX_RED, lambda b: [gear(b, 0.03, 0.008, 36, 0.004, (0.0 + dx, 0.17 + i * 0.009, 0.02)) for i, dx in enumerate((0, 0.01, -0.008))], bevel=0.0008, segs=1)
    # second shelf: wheels and gears
    A.add(r, RUBBER, lambda b: [torus(b, 0.035, 0.016, (x, 0.567, 0.0), (0, 0, 0), ts=32, rs=10) for x in (-0.25, -0.1)])
    A.add(r, DARK, lambda b: [cyl(b, 0.036, 0.036, 0.02, (x, 0.567, 0.0), (PI / 2, 0, 0), n=24) for x in (-0.25, -0.1)])
    A.add(r, VEX_RED, lambda b: [gear(b, r_, 0.008, t, 0.005, (0.2 + dx, 0.519 + i * 0.009, 0.02)) for i, (r_, t, dx) in enumerate(((0.07, 84, 0), (0.03, 36, 0.02), (0.011, 12, 0.03)))], bevel=0.0008, segs=1)
    # third shelf: kit boxes and C-channels
    A.add(r, CARDBOARD, lambda b: (box(b, 0.3, 0.16, 0.3, (-0.2, 1.145, 0.0)), box(b, 0.2, 0.1, 0.25, (0.18, 1.115, -0.04), (0, 0.15, 0))), bevel=0.004)
    A.add(r, ALU, lambda b: [c_channel(b, 0.42, (0.16, 1.18 + i * 0.016, 0.07), (0, 0.05 * i, 0)) for i in range(3)])
    A.add(r, DARK, lambda b: [c_channel_holes(b, 0.42, (0.16, 1.18 + i * 0.016, 0.07), (0, 0.05 * i, 0)) for i in range(3)])
    # fourth shelf: hardware bins
    A.add(r, VEX_RED, lambda b: [open_bin(b, 0.17, 0.1, 0.24, (x, 1.615, 0.03)) for x in (-0.28, -0.09)])
    A.add(r, BIN_BLUE, lambda b: [open_bin(b, 0.17, 0.1, 0.24, (x, 1.615, 0.03)) for x in (0.1, 0.29)])
    A.add(r, STEEL, lambda b: [cyl(b, 0.006, 0.006, 0.006, (x + (k % 3) * 0.03 - 0.03, 1.63, 0.03 + (k // 3) * 0.04 - 0.04), n=6) for x in (-0.28, -0.09, 0.1, 0.29) for k in range(9)])
    # top: robot kit box
    A.add(r, CARDBOARD, lambda b: box(b, 0.6, 0.12, 0.34, (0, 2.055, 0)), bevel=0.004)
    A.add(r, VEX_RED, lambda b: box(b, 0.3, 0.002, 0.12, (0, 2.116, 0.04)))
    A.export()

def build_whiteboard():
    A = Asset('whiteboard'); r = 'whiteboard'
    A.add(r, SATIN_STEEL, lambda b: ([box(b, 3.2, 0.05, 0.035, (0, y, 0)) for y in (-0.825, 0.825)] + [box(b, 0.05, 1.7, 0.035, (x, 0, 0)) for x in (-1.575, 1.575)]), bevel=0.006)
    A.add(r, ACRYLIC, lambda b: box(b, 3.1, 1.6, 0.012, (0, 0, -0.004)))
    A.add(r, SATIN_STEEL, lambda b: (box(b, 1.4, 0.012, 0.08, (0, -0.86, 0.04)), box(b, 1.4, 0.03, 0.008, (0, -0.85, 0.078))), bevel=0.003)
    A.add(r, GREEN, lambda b: cyl(b, 0.011, 0.011, 0.12, (-0.3, -0.84, 0.05), (0, 0, PI / 2), n=12))
    A.add(r, BRASS, lambda b: cyl(b, 0.011, 0.011, 0.12, (-0.15, -0.84, 0.05), (0, 0, PI / 2), n=12))
    A.add(r, MARKER_BLUE, lambda b: cyl(b, 0.011, 0.011, 0.12, (0.0, -0.84, 0.05), (0, 0, PI / 2), n=12))
    A.add(r, DARK, lambda b: ([cyl(b, 0.012, 0.012, 0.03, (x + 0.07, -0.84, 0.05), (0, 0, PI / 2), n=12) for x in (-0.3, -0.15, 0.0)]
                              + [box(b, 0.14, 0.04, 0.05, (0.3, -0.83, 0.045))]), bevel=0.003)
    A.add(r, PAPER, lambda b: [box(b, 0.2, 0.26, 0.002, (1.25 - i * 0.24, 0.45, 0.004), (0, 0, (i - 1) * 0.04)) for i in range(3)])
    A.add(r, BRASS, lambda b: [cyl(b, 0.008, 0.008, 0.006, (1.25 - i * 0.24, 0.57, 0.008), (PI / 2, 0, 0), n=12) for i in range(3)])
    A.export()

def build_hologram():
    """Jet hologram floating over the room (the site renders it as glowing wireframe)."""
    A = Asset('hologram'); r = 'hologram'
    def jet(b):
        cyl(b, 0.07, 0.07, 0.9, rot=(0, 0, PI / 2), n=24)                      # fuselage along X
        cyl(b, 0.07, 0.012, 0.3, (0.6, 0, 0), (0, 0, -PI / 2), n=24)          # nose cone
        cyl(b, 0.07, 0.035, 0.25, (-0.57, 0.01, 0), (0, 0, PI / 2), n=24)     # tail cone
        for s in (-1, 1):
            box(b, 0.32, 0.018, 0.7, (0.02, -0.02, s * 0.38), (0, s * 0.42, 0))   # swept wings
            box(b, 0.15, 0.012, 0.26, (-0.58, 0.03, s * 0.15), (0, s * 0.5, 0))   # tailplanes
            cyl(b, 0.04, 0.04, 0.2, (0.08, -0.08, s * 0.32), (0, 0, PI / 2), n=18)  # engines
        box(b, 0.22, 0.26, 0.016, (-0.6, 0.16, 0), (0, 0, -0.5))              # fin
    A.add(r, HOLO, jet)
    A.export()

if __name__ == '__main__':
    for build in (build_arm, build_minibot, build_drill, build_laser, build_printer, build_gearbox, build_tap,
                  build_chain, build_safety, build_cad, build_bench, build_pegboard,
                  build_drafting_table, build_side_desk, build_parts_shelf, build_whiteboard):
        build()
    try:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(SAVE_BLEND))
        print('SAVED', os.path.abspath(SAVE_BLEND))
    except Exception as e:
        print('blend save skipped:', e)
