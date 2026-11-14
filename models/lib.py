# Kerf · tool models: the helpers every tool is built from. Runs inside Blender (headless).
#
# Coordinates are the game's own, not Blender's: X to the right, Y UP, Z toward the viewer, in CENTIMETRES.
# A tool is written exactly where the game expects it (see the comment above the old models in public/js/03-shop-tools.js):
# saws with the origin on the cutting edge and the blade in the YZ plane, drills with the tip at the origin pointing down,
# planes with the origin under the sole and their length along X, everything else with its working point at the origin.
#
#   @tool('chisel')
#   def chisel(t):
#       with t.tilt(-0.55):                      # same lean as the game gives a tool held in the hand
#           t.bar([(0, 1.9, 0.05), (0.9, 1.9, 0.4), (7, 1.9, 0.45)], 'steel')          # blade, from the edge up
#           t.lathe([(0.45, 7), (0.7, 9), (0.95, 9.2)], 'steel', n=12)                  # bolster
#           t.lathe([(0.9, 9.2), (1.25, 13), (1.1, 18), (0.9, 18.6), (0, 18.7)], 'wood_beech')
#
# Every piece takes at=(x, y, z) and rot=(rx, ry, rz); rot means what THREE.Euler(rx, ry, rz) means in the game.
# Every piece returns its Blender object. Pieces are joined into one mesh per tool when the tool is finished.
import bpy, bmesh, math, os, zlib
from math import sin, cos, pi, radians, tau, atan2, sqrt, hypot
from mathutils import Vector, Matrix, Euler
from marks import MARKS, SIZE as MARK_SIZE

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = {}


def tool(name):
    def deco(f):
        TOOLS[name] = f
        return f
    return deco


# ---------------------------------------------------------------------------------------------- materials
# c: base colour (multiplies the colour map when there is one) · m: metallic · r: roughness (ignored when there is an ORM map)
# col / orm / nor: files in tex/ · tile: centimetres one repeat of the maps covers (along the grain, across it)
MATS = {
    # metals
    'steel':       dict(c=0xffffff, m=1, r=1, col='steel_c', orm='steel_r', tile=(12, 12)),          # bright tool steel, brushed along the grain: blades, bits, rules
    'steel_dark':  dict(c=0xffffff, m=1, r=1, col='dark_c', orm='dark_r', tile=(10, 10)),            # blued or forge-black steel: hammer heads, hoops, Japanese ironwork
    'iron':        dict(c=0xd6d8da, m=1, r=1, col='steel_c', orm='dark_r', tile=(10, 10)),           # dull grey cast or wrought iron, ground faces of a plane
    'chrome':      dict(c=0xd8dce0, m=1, r=0.16),                                                    # plated and polished: ferrules of brushes, coping saw frame, tape hook
    'brass':       dict(c=0xffffff, m=1, r=1, col='brass_c', orm='brass_r', tile=(8, 8)),
    'rasp':        dict(c=0xd8dadc, m=1, r=0.48, col='steel_c', nor='rasp_n', tile=(2.4, 2.4), ns=1.6),  # the toothed face of a rasp
    'file':        dict(c=0xd4d6d8, m=1, r=0.45, col='steel_c', nor='file_n', tile=(1.6, 1.6), ns=1.2), # the cut face of a file
    # woods (grain runs along the piece's longest side unless grain= says otherwise)
    # every wood takes its end grain by itself: the faces that look along the grain get the species' *_end material (see _finish)
    'wood_beech':  dict(c=0xffffff, m=0, r=1, col='beech_c', orm='wood_r', nor='wood_n', ns=0.5, tile=(20, 10), end=0xc9a57c),   # beech, oiled and handled: Western handles, mallets
    'wood_fruit':  dict(c=0xbca292, m=0, r=1, col='beech_c', orm='wood_r', nor='wood_n', ns=0.5, tile=(18, 9), end=0xa98464),    # apple or pear, brown: old saw handles
    'wood_ash':    dict(c=0xf2ecde, m=0, r=1, col='beech_c', orm='wood_r', nor='wood_n', ns=0.5, tile=(26, 10), end=0xcdb48c),   # ash or hickory: hammer handles
    'wood_oak':    dict(c=0xffffff, m=0, r=1, col='oak_c', orm='wood_r', nor='wood_n', ns=0.6, tile=(20, 10), end=0xb89462),     # Japanese white and red oak: nomi handles, gauges
    'wood_oak_old': dict(c=0x9ea3b6, m=0, r=1, col='oak_c', orm='wood_r', nor='wood_n', ns=0.8, tile=(20, 10), end=0x857460),    # oak gone grey-brown with years of hands and oil: the block of a kanna
    'wood_rose':   dict(c=0xffffff, m=0, r=1, col='rose_c', orm='wood_r', nor='wood_n', ns=0.4, tile=(20, 10), end=0x5e3a2c),    # rosewood, hongmu, old walnut: Chinese tools, bevel stocks, plane totes
    'wood_pale':   dict(c=0xfff6e6, m=0, r=1, col='beech_c', orm='wood_r', nor='wood_n', ns=0.4, tile=(14, 7), end=0xd9c6a0),    # bare sharpened wood, magnolia (hō) handles
    'bamboo':      dict(c=0xffffff, m=0, r=1, col='bamboo_c', orm='wood_r', tile=(16, 6)),
    'rattan':      dict(c=0xffffff, m=0, r=0.55, col='rattan_c', nor='rattan_n', tile=(4.2, 4.2), ns=1.3),   # cane wound round a Japanese saw handle; the windings cross the grain
    'cord':        dict(c=0xffffff, m=0, r=0.85, col='cord_c', nor='cord_n', tile=(1.6, 1.6), ns=1.2),      # twisted hemp cord
    'cord_red':    dict(c=0xb0392c, m=0, r=0.85, col='cord_c', nor='cord_n', tile=(1.6, 1.6), ns=1.2),
    'cord_black':  dict(c=0x3a3632, m=0, r=0.85, col='cord_c', nor='cord_n', tile=(1.6, 1.6), ns=1.2),
    # soft things
    'cork':        dict(c=0xffffff, m=0, r=0.95, col='cork_c', nor='cork_n', tile=(6, 6), ns=0.9),
    'sandpaper':   dict(c=0xffffff, m=0, r=1.0, col='sand_c', nor='cork_n', tile=(3, 3), ns=0.7),
    'bristle':     dict(c=0x3b2f27, m=0, r=0.7, col='bristle_c', nor='bristle_n', tile=(5, 2.5), ns=1.0),    # dark hog bristle
    'bristle_pale': dict(c=0xf3e9d6, m=0, r=0.75, col='bristle_c', nor='bristle_n', tile=(5, 2.5), ns=1.0),  # goat hair
    'bristle_ink': dict(c=0x2a2422, m=0, r=0.55, col='bristle_c', nor='bristle_n', tile=(5, 2.5), ns=0.8),   # wolf-hair brush tip
    'bristle_tan': dict(c=0xb98a56, m=0, r=0.65, col='bristle_c', nor='bristle_n', tile=(5, 2.5), ns=1.0),   # sable
    # paint, plastic, rubber: plain colours with a smudged gloss
    'paint_red':   dict(c=0xb23a2a, m=0, r=1, orm='gloss_r', tile=(9, 9)),
    'paint_blue':  dict(c=0x2c5d8a, m=0, r=1, orm='gloss_r', tile=(9, 9)),
    'paint_black': dict(c=0x1a1918, m=0, r=1, orm='gloss_r', tile=(9, 9)),                           # japanning, black lacquer
    'paint_yellow': dict(c=0xe2b21f, m=0, r=1, orm='gloss_r', tile=(9, 9)),
    'paint_green': dict(c=0x3f6d4e, m=0, r=1, orm='gloss_r', tile=(9, 9)),
    'plastic_red': dict(c=0xb8402c, m=0, r=0.45),
    'plastic_black': dict(c=0x1f1e1d, m=0, r=0.5),
    'plastic_yellow': dict(c=0xe0b223, m=0, r=0.42),
    'plastic_white': dict(c=0xe9e5db, m=0, r=0.4),
    'plastic_amber': dict(c=0xc8842a, m=0, r=0.25),                                                  # the clear yellow handle of a bench chisel
    'rubber':      dict(c=0x232221, m=0, r=0.85),
    'graphite':    dict(c=0x3a3a3c, m=0.3, r=0.45),
    'ink':         dict(c=0x0d0c0c, m=0, r=0.35),
    'horn':        dict(c=0x2a2320, m=0, r=0.3),
    'bone':        dict(c=0xe8dfc8, m=0, r=0.45),
    'steel_old':   dict(c=0xffffff, m=1, r=1, col='old_c', orm='old_r', tile=(24, 24)),                              # steel that has seen years: grey patina, rust freckles, scratches. Saw blades, square blades
    'iron_old':    dict(c=0xf0f0f0, m=1, r=1, col='old_c', orm='old_r', tile=(15, 15)),                              # the ground faces of an old casting: a plane's sides and sole
    'japan_worn':  dict(c=0xffffff, m=1, r=1, col='japan_c', orm='japan_r', nor='cork_n', tile=(9, 9), ns=0.25, mixed=True),   # black japanning chipped through to the iron here and there
    # makers' marks: t.mark() lays one on a face. The picture is only the shape of the ink; the colour is here
    'mark_etch':   dict(c=0x4a4a48, m=0, r=0.75, col='marks', alpha=True),                                           # etched or struck into steel
    'mark_burn':   dict(c=0x2a1a10, m=0, r=0.85, col='marks', alpha=True),                                           # burned into wood
    'mark_pale':   dict(c=0xe6e2d6, m=0, r=0.6, col='marks', alpha=True),                                            # printed or filled in white
    'cast':        dict(c=0x3c3e42, m=1, r=0.72, col='steel_c', nor='cork_n', tile=(2.2, 2.2), ns=0.6),          # rough cast iron as it left the sand, unpainted
    'japan':       dict(c=0x1d1b1a, m=0, r=1, orm='gloss_r', nor='cork_n', tile=(3, 3), ns=0.25),                # black japanning over a casting: glossy, slightly orange-peeled
    # engraved and printed faces: one picture laid over the face with t.decal(), u and v running 0–1 (v = 1 at the edge away from the reader)
    'decal_rule':  dict(c=0xffffff, m=1, r=0.36, col='d_rule'),          # 1000 mm of steel rule: u = 0 at zero, ticks hang from v = 1
    'decal_sashi': dict(c=0xffffff, m=1, r=0.36, col='d_sashi'),         # 500 mm from the corner of a sashigane: u = distance / 500 mm
    'decal_luban': dict(c=0xffffff, m=0, r=0.42, col='d_luban'),         # the Lu Ban ruler's 429 mm: eight named sections, red and black on yellow
    'decal_tape':  dict(c=0xffffff, m=0, r=0.4, col='d_tape'),           # 140 mm of yellow tape blade, zero at u = 1 (the hook)
    'decal_caliper': dict(c=0xffffff, m=1, r=0.36, col='d_caliper'),     # 240 mm of caliper beam: mm above, inches below, zero at u = 20/240
    'decal_vernier': dict(c=0xffffff, m=1, r=0.36, col='d_vernier'),     # the slider's vernier: ten divisions, 0 at the left
    'decal_glue':  dict(c=0xffffff, m=0, r=0.5, col='d_glue'),           # a paper label
}
_mat_cache = {}


def srgb(h):
    def lin(v):
        v /= 255
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return (lin(h >> 16 & 255), lin(h >> 8 & 255), lin(h & 255), 1)


def _image(name, colour):
    png = os.path.join(HERE, 'tex', name + '.png')
    path = png if os.path.exists(png) else os.path.join(HERE, 'tex', name + '.jpg')
    img = bpy.data.images.get(os.path.basename(path)) or bpy.data.images.load(path)
    img.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'
    return img


def material(name):
    if name in _mat_cache:
        return _mat_cache[name]
    d = MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = True
    m['metal'] = 2 if d.get('mixed') else 1 if d['m'] >= 0.5 else 0   # goes into the GLB as an extra: 0 not metal, 1 metal, 2 the map's blue channel says where (chipped paint)
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = srgb(d['c'])
    b.inputs['Metallic'].default_value = d['m']
    b.inputs['Roughness'].default_value = d['r']
    if d.get('col'):
        tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = _image(d['col'], True)
        if d.get('alpha'):                                      # the picture's alpha is the mark; everything round it is clear
            nt.links.new(tx.outputs['Alpha'], b.inputs['Alpha'])
            try: m.surface_render_method = 'BLENDED'
            except Exception: m.blend_method = 'BLEND'
        if d['c'] == 0xffffff:
            nt.links.new(tx.outputs['Color'], b.inputs['Base Color'])
        else:                                                   # the exporter writes this as texture × baseColorFactor
            mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'
            mix.inputs['Factor'].default_value = 1
            nt.links.new(tx.outputs['Color'], mix.inputs['A']); mix.inputs['B'].default_value = srgb(d['c'])
            nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
    if d.get('orm'):                                            # G is roughness, B is metallic, as glTF has it
        tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = _image(d['orm'], False)
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(tx.outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs['Green'], b.inputs['Roughness']); nt.links.new(sep.outputs['Blue'], b.inputs['Metallic'])
    if d.get('nor'):
        tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = _image(d['nor'], False)
        nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = d.get('ns', 1)
        nt.links.new(tx.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    _mat_cache[name] = m
    return m



for _n in [k for k, v in MATS.items() if v.get('end')]:        # the end-grain partner of each wood: the same rings for all, tinted to the species
    MATS[_n + '_end'] = dict(c=MATS[_n]['end'], m=0, r=0.85, col='end_c', nor='wood_n', ns=0.5, tile=(11, 11))

# ---------------------------------------------------------------------------------------------- small geometry helpers
AX = {'x': 0, 'y': 1, 'z': 2}


def euler_three(rot):
    """The matrix THREE.Euler(rx, ry, rz) (order XYZ) stands for."""
    return Matrix.Rotation(rot[0], 4, 'X') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[2], 4, 'Z')


def xform(at=(0, 0, 0), rot=(0, 0, 0)):
    return Matrix.Translation(Vector(at)) @ euler_three(rot)


def arc(cx, cy, r, a0, a1, n=8, ry=None):
    """Points on an arc from angle a0 to a1 (degrees, anticlockwise from +first axis), n segments. ry: other radius for an ellipse."""
    ry = r if ry is None else ry
    return [(cx + r * cos(radians(a0 + (a1 - a0) * i / n)), cy + ry * sin(radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def spline(pts, n=6, closed=False):
    """A smooth curve through the given 2D or 3D points, n pieces between each pair. Write a point twice to break the curve there in a
    crisp corner: the curve runs straight into it and straight out again."""
    P = []; corner = []
    for p in pts:
        v = Vector(p)
        if P and (v - P[-1]).length < 1e-9: corner[-1] = True
        else: P.append(v); corner.append(False)
    if closed and len(P) > 1 and (P[0] - P[-1]).length < 1e-9: P.pop(); corner[0] = corner[0] or corner.pop() or True
    m = len(P)
    out = []
    for i in range(m if closed else m - 1):
        j = (i + 1) % m
        p1, p2 = P[i], P[j]
        if closed or i > 0: m1 = (p2 - p1) if corner[i] else (p2 - P[(i - 1) % m]) * 0.5
        else: m1 = p2 - p1
        if closed or i + 2 < m: m2 = (p2 - p1) if corner[j] else (P[(i + 2) % m] - p1) * 0.5
        else: m2 = p2 - p1
        for k in range(n):
            s = k / n; s2 = s * s; s3 = s2 * s
            out.append(tuple(p1 * (2 * s3 - 3 * s2 + 1) + m1 * (s3 - 2 * s2 + s) + p2 * (-2 * s3 + 3 * s2) + m2 * (s3 - s2)))
    if not closed:
        out.append(tuple(P[-1]))
    return out


def fillet(pts, r, n=4, closed=False):
    """Round the corners of a 2D or 3D polyline with radius r (n segments a corner). For bent rod and rounded outlines."""
    P = [Vector(p) for p in pts]
    m = len(P)
    out = []
    for i in range(m):
        if not closed and (i == 0 or i == m - 1):
            out.append(tuple(P[i])); continue
        a, b, c = P[(i - 1) % m], P[i], P[(i + 1) % m]
        u, v = (a - b), (c - b)
        lu, lv = u.length, v.length
        if lu < 1e-9 or lv < 1e-9:
            out.append(tuple(b)); continue
        u /= lu; v /= lv
        ang = u.angle(v)
        if ang > pi - 1e-3:
            out.append(tuple(b)); continue
        d = min(r / math.tan(ang / 2), lu * 0.49, lv * 0.49)
        p0, p1 = b + u * d, b + v * d
        for k in range(n + 1):                                  # a quadratic Bézier through the corner is close enough to an arc
            s = k / n
            out.append(tuple(p0 * (1 - s) ** 2 + b * (2 * s * (1 - s)) + p1 * s * s))
    return out


def teeth(a, b, pitch, depth, lean=0.0, base=0.0):
    """Saw teeth along one axis from a to b: a list of (pos, height) with the gullets at `base` and the points at base - depth.
    lean moves each point toward b (+) or a (-) by that share of the pitch: Western teeth lean away from the handle, Japanese toward it."""
    n = max(1, round(abs(b - a) / pitch))
    step = (b - a) / n
    out = []
    for i in range(n):
        out.append((a + step * i, base))
        out.append((a + step * (i + 0.5 + lean * 0.5), base - depth))
    out.append((b, base))
    return out


def _hash(s):
    return (zlib.crc32(s.encode()) & 0xffff) / 0xffff


# ---------------------------------------------------------------------------------------------- the tool being built
class Tool:
    def __init__(self, name):
        self.name = name
        self.pieces = []            # (object, in_bit)
        self._stack = [Matrix.Identity(4)]
        self._bit = False
        self._n = 0
        self.wear = {}              # how used the tool is: rust, grime 0–1 (build.py turns these into colour in the points); the default is a little of each

    # ---- grouping
    class _Ctx:
        def __init__(self, t, m=None, bit=False): self.t, self.m, self.bit = t, m, bit
        def __enter__(self):
            if self.m is not None: self.t._stack.append(self.t._stack[-1] @ self.m)
            if self.bit: self.t._bit = True
            return self.t
        def __exit__(self, *a):
            if self.m is not None: self.t._stack.pop()
            if self.bit: self.t._bit = False

    def at(self, at=(0, 0, 0), rot=(0, 0, 0)):
        """with t.at((x, y, z), (rx, ry, rz)): everything inside is placed in that frame (like a THREE.Group)."""
        return Tool._Ctx(self, xform(at, rot))

    def tilt(self, rz=-0.55):
        """The lean the game gives a hand-held tool: build it standing upright on its tip at the origin, inside this."""
        return Tool._Ctx(self, xform((0, 0, 0), (0, 0, rz)))

    def bit(self):
        """with t.bit(): the pieces inside form the drill's bit, which the game spins about Y and scales in X and Z to the chosen size."""
        return Tool._Ctx(self, None, True)

    # ---- every piece ends here
    def _finish(self, bm, mat, at, rot, grain=None, uv='box', sharp=38, axis='y', flip=False, more=(), end=True):
        me = bpy.data.meshes.new(self.name + '_p%d' % self._n)
        bm.normal_update()
        if bm.faces:                                            # a piece left open (a tube without ends, part of a turn) can come out inside out: its faces must look away from its middle
            c = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
            vol = sum((f.calc_center_median() - c).dot(f.normal) * f.calc_area() for f in bm.faces)
            if vol < 0:
                if os.environ.get('KERF_NOFLIP'): print('INSIDE-OUT', me.name, mat, round(vol, 2))
                else: bmesh.ops.reverse_faces(bm, faces=bm.faces[:]); bm.normal_update()
        if flip:
            bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        bm.to_mesh(me); bm.free()
        self._n += 1
        d = MATS[mat]
        if mat.startswith('decal_') and uv not in ('keep',):
            uv = 'fit'
        if uv != 'keep':
            _uv(me, uv, d.get('tile', (10, 10)), grain, axis, _hash(me.name))
        slots = [mat] + list(more)                              # more: materials for the faces a helper has numbered 1, 2 … (a worn edge)
        if end and d.get('end') and me.polygons:                # wood: the faces that look along the grain are end grain
            g = AX[grain] if grain else AX[axis] if uv == 'cyl' else max(range(3), key=lambda i: max(v.co[i] for v in me.vertices) - min(v.co[i] for v in me.vertices))
            k = len(slots); hit = False
            for p in me.polygons:
                if abs(p.normal[g]) > 0.8 and p.material_index == 0: p.material_index = k; hit = True
            if hit: slots.append(mat + '_end')
        me.transform(self._stack[-1] @ xform(at, rot))
        if (self._stack[-1] @ xform(at, rot)).determinant() < 0:
            me.flip_normals()
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.set_sharp_from_angle(angle=radians(sharp))
        for name in slots: me.materials.append(material(name))
        ob = bpy.data.objects.new(me.name, me)
        bpy.context.scene.collection.objects.link(ob)
        ob['kerf'] = {'mat': mat}
        self.pieces.append((ob, self._bit))
        return ob

    # ---- primitives
    def box(self, size, mat, at=(0, 0, 0), rot=(0, 0, 0), bevel=0.04, seg=1, grain=None, taper=None, sharp=38, edge=None):
        """A box size=(sx, sy, sz) centred on `at`, its edges bevelled by `bevel` cm (0 for none).
        taper=(axis, kx, kz): the far end along that axis ('+y', '-x' …) is scaled by kx and kz in the other two directions (a wedge, a tapered head).
        edge: a second material for the bevelled edges themselves: paint or forge-black worn through to bright metal where hands and benches rub ('steel')."""
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
        if taper:
            ax = AX[taper[0][1]]; sgn = 1 if taper[0][0] == '+' else -1
            o = [i for i in range(3) if i != ax]
            for v in bm.verts:
                if v.co[ax] * sgn > 0:
                    v.co[o[0]] *= taper[1]; v.co[o[1]] *= taper[2]
        if bevel > 0:
            r = bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size) * 0.45), segments=seg, affect='EDGES', profile=0.5, clamp_overlap=True)
            if edge:
                for f in r['faces']: f.material_index = 1
        return self._finish(bm, mat, at, rot, grain, 'box', sharp, more=(edge,) if edge and bevel > 0 else ())

    def lathe(self, prof, mat, at=(0, 0, 0), rot=(0, 0, 0), n=20, axis='y', oval=1.0, grain=None, sharp=38, arc=360, smooth=0, flute=None):
        """A turned shape. prof: (radius, height) points from one end to the other along `axis` (heights measured from `at`).
        A radius of 0 at an end closes it to a point; otherwise the end is capped flat. A third value in a point squashes that ring in the
        squashed direction (0.7 = an oval 70% as thick as wide); oval= does it for the whole piece. The squashed direction is Z for axis 'y',
        Y for axis 'x' and X for axis 'z'. Corners sharper than `sharp` degrees stay crisp. arc: degrees swept, for part of a turn (left open).
        smooth=3: the profile is a flowing curve through your points, 3 steps between each pair (a turned handle, a knob, a bottle); write a
        point twice where the curve should break in a crisp corner. flute=(count, depth): that many grooves down the side, depth as a share
        of the radius: a knurled nut (flute=(28, 0.06)), the ribbed sleeve of a chuck (flute=(12, 0.08)); it sets n itself."""
        if smooth:
            sq = [(p[2] if len(p) > 2 else 1.0) for p in prof]
            pp = spline([(p[0], p[1], q) for p, q in zip(prof, sq)], smooth)
            prof = [(max(0.0, p[0]), p[1], p[2]) for p in pp]
            if prof[0][0] < 1e-4: prof[0] = (0, prof[0][1], 1)
            if prof[-1][0] < 1e-4: prof[-1] = (0, prof[-1][1], 1)
        if flute:
            n = flute[0] * 2
        bm = bmesh.new()
        a = AX[axis]
        o = [(a + 1) % 3, (a + 2) % 3]                          # y: (z, x) · x: (y, z) · z: (x, y)
        rings = []
        full = arc >= 360
        cnt = n if full else n + 1
        for p in prof:
            r, h = p[0], p[1]
            k = (p[2] if len(p) > 2 else 1.0) * oval
            if r <= 1e-6:
                c = [0, 0, 0]; c[a] = h
                rings.append([bm.verts.new(c)])
            else:
                ring = []
                for i in range(cnt):
                    ang = radians(arc) * i / n
                    rr = r * (1 - flute[1]) if flute and i % 2 else r
                    c = [0, 0, 0]; c[a] = h; c[o[1]] = rr * cos(ang); c[o[0]] = rr * sin(ang) * k
                    ring.append(bm.verts.new(c))
                rings.append(ring)
        for A, B in zip(rings, rings[1:]):
            if len(A) == 1 and len(B) == 1:
                continue
            m = max(len(A), len(B))
            for i in range(m if full else m - 1):
                j = (i + 1) % m
                if len(A) == 1: f = (A[0], B[j], B[i])
                elif len(B) == 1: f = (A[i], A[j], B[0])
                else: f = (A[i], A[j], B[j], B[i])
                try: bm.faces.new(f)
                except ValueError: pass
        if full:
            if len(rings[0]) > 1: bm.faces.new(rings[0])
            if len(rings[-1]) > 1: bm.faces.new(list(reversed(rings[-1])))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        return self._finish(bm, mat, at, rot, grain or axis, 'cyl', 80 if flute and sharp == 38 else sharp, axis)

    def cyl(self, r, h, mat, at=(0, 0, 0), rot=(0, 0, 0), n=20, axis='y', r2=None, bevel=0.0, oval=1.0, sharp=38, flute=None):
        """A cylinder (or a cone frustum: r at the low end, r2 at the high end) of height h centred on `at`, along `axis`. bevel rounds its two rims."""
        r2 = r if r2 is None else r2
        b = min(bevel, h * 0.4, r * 0.6, r2 * 0.6) if bevel else 0
        prof = [(r, -h / 2), (r2, h / 2)] if not b else [(r - b, -h / 2), (r, -h / 2 + b), (r2, h / 2 - b), (r2 - b, h / 2)]
        return self.lathe(prof, mat, at, rot, n, axis, oval, sharp=sharp, flute=flute)

    def ball(self, r, mat, at=(0, 0, 0), rot=(0, 0, 0), n=12, scale=(1, 1, 1)):
        """A ball of radius r centred on `at`, stretched by scale=(sx, sy, sz)."""
        k = max(2, n // 2)
        prof = [(r * scale[0] * sin(pi * i / k), -r * scale[1] * cos(pi * i / k)) for i in range(k + 1)]
        prof[0] = (0, -r * scale[1]); prof[-1] = (0, r * scale[1])
        return self.lathe(prof, mat, at, rot, n, 'y', scale[2] / scale[0], sharp=80)

    def loft(self, rings, mat, at=(0, 0, 0), rot=(0, 0, 0), caps=True, closed=True, grain=None, sharp=38, uv='box', flip=False):
        """Skin a row of cross-sections. rings: each a list of (x, y, z) points, all the same count and the same way round.
        closed: each ring is a closed loop. caps: close the first and last ring. flip: an open strip that is the INSIDE of something (the bed and inner
        walls of a casting) has to face its own middle: say flip=True, since an open piece is otherwise turned to face away from it."""
        bm = bmesh.new()
        R = [[bm.verts.new(p) for p in ring] for ring in rings]
        m = len(R[0])
        for A, B in zip(R, R[1:]):
            for i in range(m if closed else m - 1):
                j = (i + 1) % m
                try: bm.faces.new((A[i], A[j], B[j], B[i]))
                except ValueError: pass
        if caps and closed:
            try: bm.faces.new(R[0])
            except ValueError: pass
            try: bm.faces.new(list(reversed(R[-1])))
            except ValueError: pass
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        return self._finish(bm, mat, at, rot, grain, uv, sharp, flip=flip)

    def bar(self, stations, mat, at=(0, 0, 0), rot=(0, 0, 0), axis='y', ch=0.0, twist=0.0, grain=None, sharp=38):
        """A bar of rectangular section that changes along its length: blades, tangs, irons, tapered handles.
        stations: (pos, width, thickness[, shift_w, shift_t]) along `axis`. For axis 'y' the width is along X and the thickness along Z;
        for 'x' the width is along Z and the thickness along Y; for 'z' the width is along X and the thickness along Y.
        A thickness of 0.02 or so makes a cutting edge; shift_t moves that section sideways, so a bevel can sit on one face.
        ch: chamfer of the four long corners, as a share of the half-thickness (0–1) — 1 gives a lens-like, 0.4 a softened section.
        twist: turns of twist over the whole length (an auger, a twist bit)."""
        a = AX[axis]
        wi, ti = {'y': (0, 2), 'x': (2, 1), 'z': (0, 1)}[axis]
        p0, p1 = stations[0][0], stations[-1][0]
        rings = []
        for s in stations:
            pos, w, th = s[0], s[1] / 2, s[2] / 2
            dw = s[3] if len(s) > 3 else 0
            dt = s[4] if len(s) > 4 else 0
            c = min(w, th) * ch
            sec = [(-w + c, -th), (w - c, -th), (w, -th + c), (w, th - c), (w - c, th), (-w + c, th), (-w, th - c), (-w, -th + c)] if c > 1e-6 else [(-w, -th), (w, -th), (w, th), (-w, th)]
            ang = tau * twist * ((pos - p0) / (p1 - p0) if p1 != p0 else 0)
            ring = []
            for (u, v) in sec:
                u, v = u * cos(ang) - v * sin(ang), u * sin(ang) + v * cos(ang)
                q = [0, 0, 0]; q[a] = pos; q[wi] = u + dw; q[ti] = v + dt
                ring.append(q)
            rings.append(ring)
        return self.loft(rings, mat, at, rot, True, True, grain or axis, sharp)

    def plate(self, outline, th, mat, at=(0, 0, 0), rot=(0, 0, 0), plane='yz', holes=(), bevel=0.0, seg=2, grain=None, sharp=38, grid=0):
        """A flat shape cut from sheet or board: a saw blade, a saw handle with its hand hole, a plane's tote, a fence.
        outline: 2D points going round once (either way). plane 'yz': points are (z, y) and the thickness th runs along X, centred;
        'xy': points are (x, y), thickness along Z; 'xz': points are (x, z), thickness along Y. holes: more outlines to cut through.
        bevel rounds every edge (also round the holes) by that many cm, with `seg` steps. Leave it 0 for thin steel.
        grid: give the two faces points every `grid` cm (a saw blade that is to carry patina and rust: see dense()); no bevel then."""
        if grid:
            return self.carve(outline, th, mat, at, rot, plane, holes, round=1e-3, grid=grid, rim=th, grain=grain, sharp=sharp)
        cu = bpy.data.curves.new('pl', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
        bv = min(bevel, th * 0.49)
        cu.extrude = th / 2 - bv; cu.bevel_depth = bv; cu.bevel_resolution = max(0, seg - 1) if bv else 0
        for loop in [outline] + list(holes):
            sp = cu.splines.new('POLY'); sp.points.add(len(loop) - 1); sp.use_cyclic_u = True
            for p, q in zip(sp.points, loop):
                p.co = (q[0], q[1], 0, 1)
        ob = bpy.data.objects.new('pl', cu); bpy.context.scene.collection.objects.link(ob)
        dg = bpy.context.evaluated_depsgraph_get(); dg.update()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        bpy.data.objects.remove(ob); bpy.data.curves.remove(cu)
        bm = bmesh.new(); bm.from_mesh(me); bpy.data.meshes.remove(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
        # the curve lies in its own XY with the thickness along Z: turn it into the plane asked for
        M = {'xy': Matrix.Identity(4),
             'yz': Matrix(((0, 0, 1, 0), (0, 1, 0, 0), (1, 0, 0, 0), (0, 0, 0, 1))),       # (u, v, w) → (w, v, u): u is Z, v is Y, thickness X
             'xz': Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))}[plane]  # (u, v, w) → (u, w, v): u is X, v is Z, thickness Y
        bmesh.ops.transform(bm, matrix=M, verts=bm.verts[:])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        return self._finish(bm, mat, at, rot, grain, 'box', sharp)

    def carve(self, outline, th, mat, at=(0, 0, 0), rot=(0, 0, 0), plane='yz', holes=(), round=0.5, grid=0.4, rim=0.0, grain=None, sharp=62):
        """A shape sawn from a board and then carved and rounded by hand: a saw handle, a plane's tote, a brush handle, the body of a drill,
        the case of a tape. Outline, plane and holes as in plate(), but the faces are not flat: from every edge the thickness swells inward
        over `round` cm in a quarter circle, up to the full thickness th. So round = th / 2 gives a fully rounded edge, a part narrower than
        2 × round comes out oval in section (a grip), and wide parts stay flat in the middle (a saw's cheeks).
        round and th may be functions of (u, v) — the outline's own two coordinates — for a shape that changes from place to place,
        e.g. round=lambda u, v: 1.1 if u > 30 else 0.3 for a saw handle whose grip is round and whose cheeks are only eased.
        rim: thickness left standing at the very edge (0: the two faces meet in a line). grid: spacing of the surface's points, cm."""
        import numpy as np
        from mathutils.geometry import delaunay_2d_cdt
        loops = [[(float(p[0]), float(p[1])) for p in L] for L in [outline] + list(holes)]
        A = np.array([p for L in loops for p in L]); B = np.array([L[(i + 1) % len(L)] for L in loops for i in range(len(L))])
        AB = B - A; L2 = np.maximum((AB * AB).sum(-1), 1e-12)

        def dist(P):
            P = np.asarray(P, float).reshape(-1, 2); out = np.empty(len(P))
            for i0 in range(0, len(P), 512):
                AP = P[i0:i0 + 512, None, :] - A[None]
                tt = np.clip((AP * AB[None]).sum(-1) / L2[None], 0, 1)
                out[i0:i0 + 512] = np.sqrt(((AP - AB[None] * tt[..., None]) ** 2).sum(-1).min(1))
            return out

        def inside(P):
            P = np.asarray(P, float).reshape(-1, 2); x = P[:, 0][:, None]; y = P[:, 1][:, None]
            ay, by, ax = A[:, 1][None], B[:, 1][None], A[:, 0][None]
            cross = (ay > y) != (by > y)
            xi = ax + (y - ay) * AB[:, 0][None] / np.where(np.abs(AB[:, 1]) < 1e-12, 1e-12, AB[:, 1])[None]
            return (np.sum(cross & (x < xi), axis=1) % 2) == 1
        R = round if callable(round) else (lambda u, v: round)
        T = th if callable(th) else (lambda u, v: th)
        pts = []; edges = []
        for Lp in loops:
            b0 = len(pts); pts += Lp; edges += [(b0 + i, b0 + (i + 1) % len(Lp)) for i in range(len(Lp))]
        nb = len(pts)
        cell = {}

        def keep(p, sep):
            k = (int(p[0] // sep), int(p[1] // sep))
            for i in (-1, 0, 1):
                for j in (-1, 0, 1):
                    for q in cell.get((k[0] + i, k[1] + j, sep), ()):
                        if (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 < sep * sep: return False
            return True

        def note(p, seps):
            for sep in seps: cell.setdefault((int(p[0] // sep), int(p[1] // sep), sep), []).append(p)
        s_ring, s_grid = grid * 0.32, grid * 0.6
        for p in pts: note(p, (s_ring, s_grid))
        cand = []                                               # rings set in from the edge, where the surface turns fastest
        for Lp in loops:
            m = len(Lp)
            for i in range(m):
                p0, p1, p2 = Lp[i - 1], Lp[i], Lp[(i + 1) % m]
                tx, ty = p2[0] - p0[0], p2[1] - p0[1]; l = hypot(tx, ty) or 1
                r = R(p1[0], p1[1])
                for sg in (1, -1):
                    for f in (0.06, 0.2, 0.45, 0.8):
                        cand.append((p1[0] - ty / l * r * f * sg, p1[1] + tx / l * r * f * sg, r * f))
        if cand:
            C = np.array(cand); ok = inside(C[:, :2]) & (dist(C[:, :2]) > C[:, 2] * 0.8)
            for c, o in sorted(zip(cand, ok), key=lambda e: e[0][2]):
                p = (c[0], c[1])
                if o and keep(p, s_ring): pts.append(p); note(p, (s_ring, s_grid))
        lo = A.min(0); hi = A.max(0)
        G = [(lo[0] + (i + 0.5 * (j % 2)) * grid, lo[1] + j * grid * 0.866) for j in range(int((hi[1] - lo[1]) / (grid * 0.866)) + 2) for i in range(int((hi[0] - lo[0]) / grid) + 2)]
        if G:
            ok = inside(G) & (dist(G) > grid * 0.45)
            for p, o in zip(G, ok):
                if o and keep(p, s_grid): pts.append(p); note(p, (s_ring, s_grid))
        res = delaunay_2d_cdt([Vector(p) for p in pts], edges, [], 0, 1e-7)
        V = np.array([tuple(v) for v in res[0]]); F = [f for f in res[2] if len(f) == 3]
        cen = np.array([(V[f[0]] + V[f[1]] + V[f[2]]) / 3 for f in F]); F = [f for f, o in zip(F, inside(cen)) if o]
        d = dist(V)
        hgt = []
        for (u, v), dd in zip(V, d):
            r = max(R(u, v), 1e-4); k = min(dd / r, 1.0); prof = sqrt(max(0.0, 1 - (1 - k) ** 2))
            hgt.append(rim / 2 + (T(u, v) / 2 - rim / 2) * prof)
        edge = d < 1e-5
        bm = bmesh.new()
        top = [bm.verts.new((u, v, h)) for (u, v), h in zip(V, hgt)]
        bot = [top[i] if (edge[i] and rim <= 0) else bm.verts.new((V[i][0], V[i][1], -hgt[i])) for i in range(len(V))]
        for f in F:
            try: bm.faces.new((top[f[0]], top[f[1]], top[f[2]]))
            except ValueError: pass
            try: bm.faces.new((bot[f[2]], bot[f[1]], bot[f[0]]))
            except ValueError: pass
        if rim > 0:
            for (i, j), was in zip(res[1], res[4]):            # only along the outline itself, not along a chord that happens to join two of its points
                if was and edge[i] and edge[j]:
                    try: bm.faces.new((top[i], top[j], bot[j], bot[i]))
                    except ValueError: pass
        M = {'xy': Matrix.Identity(4),
             'yz': Matrix(((0, 0, 1, 0), (0, 1, 0, 0), (1, 0, 0, 0), (0, 0, 0, 1))),
             'xz': Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))}[plane]
        bmesh.ops.transform(bm, matrix=M, verts=bm.verts[:])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        return self._finish(bm, mat, at, rot, grain, 'box', sharp)

    def sweep(self, path, r, mat, at=(0, 0, 0), rot=(0, 0, 0), n=12, squash=1.0, up=(0, 1, 0), caps=True, grain=None, sharp=50):
        """An oval or round section carried along a 3D path, changing as it goes: the handle of a hammer or an axe, the wings of a
        spokeshave, a curved tang, a horn. r: one radius or one per path point. squash: the section's second radius as a share of the
        first (0.7 = oval), one number or one per point; the narrow way of the oval lies along `up` (as nearly as the path allows).
        Use spline(path, k) first for a flowing path. The ends are closed with a small dome."""
        P = [Vector(p) for p in path]; m = len(P)
        rr = list(r) if isinstance(r, (list, tuple)) else [r] * m
        sq = list(squash) if isinstance(squash, (list, tuple)) else [squash] * m
        upv = Vector(up).normalized()
        rings = []
        for i in range(m):
            tan = (P[min(i + 1, m - 1)] - P[max(i - 1, 0)]).normalized()
            side = tan.cross(upv)
            if side.length < 1e-4: side = tan.cross(Vector((1, 0, 0)))
            side.normalize(); u2 = side.cross(tan).normalized()
            rings.append([tuple(P[i] + side * (rr[i] * cos(tau * k / n)) + u2 * (rr[i] * sq[i] * sin(tau * k / n))) for k in range(n)])
        if caps:                                                # a shallow dome at each end
            for end, sgn in ((0, -1), (m - 1, 1)):
                tan = (P[min(end + 1, m - 1)] - P[max(end - 1, 0)]).normalized() * sgn
                c = P[end]; base = rings[0 if end == 0 else -1]
                dome = [[tuple(c + (Vector(q) - c) * f + tan * (rr[end] * g)) for q in base] for f, g in ((0.8, 0.22), (0.45, 0.36))]
                if end == 0: rings = [dome[1], dome[0]] + rings
                else: rings = rings + dome
        return self.loft(rings, mat, at, rot, True, True, grain, sharp)

    def screw(self, r, mat='brass', at=(0, 0, 0), axis='x', out=1, h=None, slot=0.0, n=14):
        """The head of a slotted screw (or with slot=None a rivet or a nail head), lying on a surface at `at` and facing along +axis
        (out=1) or -axis (out=-1). r: radius of the head. slot: the angle the slot is turned to, degrees."""
        h = r * 0.42 if h is None else h
        prof = [(r, 0), (r, h * 0.35 * out), (r * 0.86, h * 0.8 * out), (r * 0.5, h * out), (0, h * 1.04 * out)]
        if out < 0: prof = prof[::-1]
        head = self.lathe(prof, mat, at=at, axis=axis, n=n, sharp=50)
        if slot is not None:
            a = AX[axis]; sz = [0, 0, 0]; o = [(a + 1) % 3, (a + 2) % 3]
            sz[a] = h * 0.9; sz[o[0]] = r * 2.4; sz[o[1]] = r * 0.2
            c = list(at); c[a] += out * h * 0.8
            rr = [0, 0, 0]; rr[a] = radians(slot)
            self.cut(head, self.box(sz, mat, at=tuple(c), rot=tuple(rr), bevel=0))
        return head

    def blade(self, L, w, th, mat='steel', edge=0.9, side=0.0, land=0.1, w2=None, th2=None, at=(0, 0, 0), rot=(0, 0, 0), sharp=30):
        """The blade of a chisel or the iron of a plane, standing on its cutting edge and running up +Y for L cm: w wide (X), th thick (Z),
        with its flat back on the -Z face and the cutting bevel ground on the +Z face over the first `edge` cm. side: how far in the two long
        upper corners are bevelled away (a bevel-edge chisel: about 0.3 × w), leaving a `land` of that height standing at each side.
        w2, th2: width and thickness at the top end, if it tapers."""
        w2 = w if w2 is None else w2; th2 = th if th2 is None else th2

        def ring(y, ww, tt, full):
            b = -th / 2; s_ = min(side, ww * 0.45); ld = min(land, tt) if side else tt
            top = b + (tt if full else 0.02); lz = b + (min(ld, tt) if full else 0.012)
            return [(-ww / 2, y, b), (ww / 2, y, b), (ww / 2, y, lz), (ww / 2 - s_, y, top), (-ww / 2 + s_, y, top), (-ww / 2, y, lz)]
        k = edge / L
        return self.loft([ring(0, w, th, False), ring(edge, w + (w2 - w) * k, th + (th2 - th) * k, True), ring(L, w2, th2, True)], mat, at, rot, True, True, 'y', sharp)

    def mark(self, name, w, mat='mark_etch', at=(0, 0, 0), rot=(0, 0, 0), plane='xy', lift=0.006):
        """A maker's mark from marks.py laid on a face: w cm wide (its height follows), centred on `at`, lying in `plane` and facing along the
        third axis ('xy' faces +Z, 'yz' faces +X, 'xz' faces +Y; turn it with rot to face the other way), raised `lift` off the surface.
        mat: 'mark_etch' on steel, 'mark_burn' on wood, 'mark_pale' for white filling."""
        x, y, mw, mh = MARKS[name]; h = w * mh / mw; S = MARK_SIZE
        bm = bmesh.new(); uvl = bm.loops.layers.uv.new('UVMap')
        vs = [bm.verts.new(p) for p in ((-w / 2, -h / 2, lift), (w / 2, -h / 2, lift), (w / 2, h / 2, lift), (-w / 2, h / 2, lift))]
        f = bm.faces.new(vs)
        for lp, (u, v) in zip(f.loops, ((x / S, 1 - (y + mh) / S), ((x + mw) / S, 1 - (y + mh) / S), ((x + mw) / S, 1 - y / S), (x / S, 1 - y / S))): lp[uvl].uv = (u, v)
        M = {'xy': Matrix.Identity(4),
             'yz': Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))),       # (u, v, n) → x = n, y = u, z = v
             'xz': Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))}[plane]  # (u, v, n) → x = u, y = n, z = -v
        bmesh.ops.transform(bm, matrix=M, verts=bm.verts[:])
        return self._finish(bm, mat, at, rot, None, 'keep', 38, end=False)

    def text(self, words, size, depth, mat, at=(0, 0, 0), rot=(0, 0, 0), plane='xz', grain=None):
        """Raised lettering, as cast into iron or cut in relief: `words` in letters `size` cm tall standing `depth` cm proud, centred on `at`, lying in
        `plane` ('xz': read from above with +X to the right; 'xy': read from the front; 'yz': read from +X). Keep it short: letters cost triangles."""
        cu = bpy.data.curves.new('tx', 'FONT'); cu.body = words; cu.size = size; cu.extrude = depth / 2; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
        cu.resolution_u = 2
        ob = bpy.data.objects.new('tx', cu); bpy.context.scene.collection.objects.link(ob)
        dg = bpy.context.evaluated_depsgraph_get(); dg.update()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        bpy.data.objects.remove(ob); bpy.data.curves.remove(cu)
        bm = bmesh.new(); bm.from_mesh(me); bpy.data.meshes.remove(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
        bmesh.ops.translate(bm, vec=(0, 0, depth / 2), verts=bm.verts[:])
        M = {'xy': Matrix.Identity(4),
             'yz': Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))),
             'xz': Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))}[plane]
        bmesh.ops.transform(bm, matrix=M, verts=bm.verts[:])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        return self._finish(bm, mat, at, rot, grain, 'box', 38, end=False)

    # ---- wear: what years of use do to a piece. Call these on the piece a helper returned
    def dense(self, ob, size=0.7):
        """Give a piece's big flat faces more points (no edge longer than about `size` cm), so that its wear, which is kept in the points (patina, rust,
        grime: see build.py) and its dents have somewhere to live. Costs triangles: use it on the faces that are looked at."""
        bm = bmesh.new(); bm.from_mesh(ob.data)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        for _ in range(9):
            long = [e for e in bm.edges if e.calc_length() > size * 1.45]
            if not long: break
            if len(bm.faces) > 24000: break
            bmesh.ops.bisect_edges(bm, edges=long, cuts=1)      # only the long edges are halved; the faces beside them are then cut to triangles again
            bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
        bm.to_mesh(ob.data); bm.free()
        return ob

    def dent(self, ob, count=6, r=0.5, depth=0.06, seed=1, where=None):
        """Knocks and bruises: `count` hollows about r cm across and depth deep, pressed into the piece at points chosen by chance (the same every
        time for the same seed). where: a test of a point (x, y, z in the tool's coordinates) for where they may fall. The piece wants to be dense()."""
        import random
        from mathutils import kdtree
        rnd = random.Random(seed); me = ob.data
        vs = [v for v in me.vertices if where is None or where(*v.co)]
        if not vs: return ob
        kd = kdtree.KDTree(len(me.vertices))
        for i, v in enumerate(me.vertices): kd.insert(v.co, i)
        kd.balance()
        nor = [v.normal.copy() for v in me.vertices]
        for _ in range(count):
            c = rnd.choice(vs); rr = r * rnd.uniform(0.6, 1.3); dd = depth * rnd.uniform(0.5, 1.2); n0 = nor[c.index]; c0 = c.co.copy()
            for (co, i, d) in kd.find_range(c0, rr):
                if nor[i].dot(n0) > 0.3: me.vertices[i].co -= n0 * dd * (1 - (d / rr) ** 2) ** 2
        return ob

    def rough(self, ob, amp=0.03, scale=0.5, seed=0.0):
        """The slight unevenness of a thing shaped and worn by hand: every point moved in or out by up to amp cm, in waves about `scale` cm long.
        Edges stop being ruler-straight. The piece wants to be dense() first."""
        from mathutils import noise
        for v in ob.data.vertices:
            v.co += v.normal * amp * noise.noise(v.co / scale + Vector((seed, seed * 1.7, -seed)))
        return ob

    def tube(self, path, r, mat, at=(0, 0, 0), rot=(0, 0, 0), n=8, closed=False, grain=None, sharp=50):
        """A round rod or cord along a 3D path of points: a bent steel frame, a crank, a bow, a string. r: one radius, or one for each point.
        Use fillet(path, radius) first to round the bends, or spline(path) for a flowing curve."""
        cu = bpy.data.curves.new('tb', 'CURVE'); cu.dimensions = '3D'; cu.fill_mode = 'FULL'
        cu.bevel_depth = 1.0; cu.bevel_resolution = max(0, (n - 4) // 2); cu.use_fill_caps = True
        sp = cu.splines.new('POLY'); sp.points.add(len(path) - 1); sp.use_cyclic_u = closed
        for i, (p, q) in enumerate(zip(sp.points, path)):
            p.co = (q[0], q[1], q[2], 1); p.radius = r[i] if isinstance(r, (list, tuple)) else r
        ob = bpy.data.objects.new('tb', cu); bpy.context.scene.collection.objects.link(ob)
        dg = bpy.context.evaluated_depsgraph_get(); dg.update()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        bpy.data.objects.remove(ob); bpy.data.curves.remove(cu)
        bm = bmesh.new(); bm.from_mesh(me); bpy.data.meshes.remove(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        return self._finish(bm, mat, at, rot, grain, 'path', sharp)

    def hexa(self, pts8, mat, at=(0, 0, 0), rot=(0, 0, 0), bevel=0.0, grain=None, sharp=38):
        """A six-sided block from its 8 corners: first the 4 of one end going round, then the 4 of the other end in the same order."""
        bm = bmesh.new()
        v = [bm.verts.new(p) for p in pts8]
        for f in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
            bm.faces.new([v[i] for i in f])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        if bevel > 0:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=1, affect='EDGES', profile=0.5, clamp_overlap=True)
        return self._finish(bm, mat, at, rot, grain, 'box', sharp)

    # ---- changing a piece that exists
    def cut(self, ob, cutter):
        """Cut the piece `cutter` out of the piece `ob` (a mouth through a plane's sole, a slot, a hole). The cutter is used up."""
        mod = ob.modifiers.new('cut', 'BOOLEAN'); mod.operation = 'DIFFERENCE'; mod.solver = 'EXACT'; mod.object = cutter
        dg = bpy.context.evaluated_depsgraph_get(); dg.update()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        old = ob.data; n0 = len(old.materials); ob.modifiers.clear(); ob.data = me; bpy.data.meshes.remove(old)
        names = [m.name if m else '' for m in me.materials]         # the piece keeps its own materials (its end grain, its worn edges);
        for p in me.polygons:                                                                # what the cutter brought is given to the nearest of them
            if p.material_index >= n0: p.material_index = names.index(names[p.material_index]) if names.index(names[p.material_index]) < n0 else 0
        while len(me.materials) > n0: me.materials.pop(index=len(me.materials) - 1)
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=radians(38))
        self.drop(cutter)
        return ob

    def drop(self, ob):
        self.pieces = [(o, b) for (o, b) in self.pieces if o != ob]
        me = ob.data; bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)

    def mirror(self, ob, axis='z', about=0.0):
        """A mirrored copy of a piece, across the plane axis = about (in the tool's own coordinates)."""
        me = ob.data.copy()
        S = Matrix.Identity(4); S[AX[axis]][AX[axis]] = -1; S[AX[axis]][3] = 2 * about
        me.transform(S); me.flip_normals()
        o2 = bpy.data.objects.new(me.name, me); bpy.context.scene.collection.objects.link(o2)
        inbit = [b for (o, b) in self.pieces if o == ob][0]
        self.pieces.append((o2, inbit))
        return o2

    def decal(self, ob, lo, hi, axes=('x', 'z'), flip=(False, False)):
        """Lay a decal material's 0–1 UVs over a piece: u runs from lo[0] to hi[0] along axes[0], v from lo[1] to hi[1] along axes[1],
        measured in the frame you are in when you call it (inside `with t.tilt():` that is the upright tool). For the faces the game
        draws itself (the rule's graduations, the Lu Ban ruler's characters). To run a direction backwards, swap lo and hi for it."""
        me = ob.data
        uvl = me.uv_layers.active.data
        a, b = AX[axes[0]], AX[axes[1]]
        inv = self._stack[-1].inverted()
        for poly in me.polygons:
            for li in poly.loop_indices:
                co = inv @ me.vertices[me.loops[li].vertex_index].co
                u = (co[a] - lo[0]) / (hi[0] - lo[0]); v = (co[b] - lo[1]) / (hi[1] - lo[1])
                uvl[li].uv = (1 - u if flip[0] else u, 1 - v if flip[1] else v)
        return ob


# ---------------------------------------------------------------------------------------------- UVs at true scale
def _uv(me, mode, tile, grain, axis, seed):
    """u runs along the grain at 1 / tile[0] per cm, v across it at 1 / tile[1]. Maps repeat, so the scale is real and no seams have to be drawn."""
    while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])      # a piece made from a curve brings a layer of its own
    uvl = me.uv_layers.new(name='UVMap').data
    if not me.polygons:
        return
    if mode == 'fit':
        return
    co = [v.co for v in me.vertices]
    if grain is None:                                           # the longest side of the piece
        lo = [min(c[i] for c in co) for i in range(3)]; hi = [max(c[i] for c in co) for i in range(3)]
        g = max(range(3), key=lambda i: hi[i] - lo[i])
    else:
        g = AX[grain]
    o = [i for i in range(3) if i != g]
    su, sv = 1 / tile[0], 1 / tile[1]
    ou, ov = seed * 7.13, seed * 3.71
    if mode == 'cyl':
        a = AX[axis]
        oo = [(a + 1) % 3, (a + 2) % 3]
        rmax = max(hypot(c[oo[0]], c[oo[1]]) for c in co) or 1
        for poly in me.polygons:
            cen = poly.center
            end = abs(poly.normal[a]) > 0.92
            ac = atan2(cen[oo[0]], cen[oo[1]])
            for li in poly.loop_indices:
                c = co[me.loops[li].vertex_index]
                if end:
                    uvl[li].uv = (c[oo[0]] * su + ou, c[oo[1]] * sv + ov)
                else:
                    an = atan2(c[oo[0]], c[oo[1]])
                    if an - ac > pi: an -= tau
                    elif ac - an > pi: an += tau
                    uvl[li].uv = (c[a] * su + ou, an * rmax * sv + ov)
        return
    if mode == 'path':                                          # a tube: u along the path is not known here, so use the box mapping on the dominant direction of each face
        mode = 'box'
    for poly in me.polygons:
        n = poly.normal
        if abs(n[g]) > 0.75:                                    # an end: both cross directions
            ia, ib = o[0], o[1]
        else:
            ia, ib = g, (o[0] if abs(n[o[0]]) < abs(n[o[1]]) else o[1])
        for li in poly.loop_indices:
            c = co[me.loops[li].vertex_index]
            uvl[li].uv = (c[ia] * su + ou, c[ib] * sv + ov)


# ---------------------------------------------------------------------------------------------- building
def build(names):
    """Build the named tools at the origin. Returns {name: (root object, triangles)}."""
    out = {}
    for name in names:
        t = Tool(name)
        TOOLS[name](t)
        out[name] = _join(t)
    return out


def _join_group(name, obs):
    if not obs:
        return None
    root = obs[0]
    if len(obs) > 1:
        with bpy.context.temp_override(active_object=root, selected_editable_objects=obs, selected_objects=obs, object=root):
            bpy.ops.object.join()
    root.name = name
    wn = root.modifiers.new('wn', 'WEIGHTED_NORMAL'); wn.keep_sharp = True; wn.weight = 60
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    m2 = bpy.data.meshes.new_from_object(root.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    root.modifiers.clear(); old = root.data; root.data = m2; m2.name = name; bpy.data.meshes.remove(old)
    return root


def _join(t):
    body = _join_group(t.name, [o for (o, b) in t.pieces if not b])
    body['wear'] = __import__('json').dumps(t.wear)
    bit = _join_group(t.name + '__bit', [o for (o, b) in t.pieces if b])
    if bit:
        bit.parent = body
    tris = sum(len(p.vertices) - 2 for o in (body, bit) if o for p in o.data.polygons)
    return body, tris


def bounds(ob):
    pts = [ob.matrix_world @ v.co for o in [ob] + list(ob.children) for v in o.data.vertices]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi
