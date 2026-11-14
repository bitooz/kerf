# Kerf · tool models: the brushes and the small things held like a pen: pencil, marking knife, glue bottle, letter punch.
# All of them are built standing upright on their tip at the origin, inside the lean the old model gives them.
import bmesh
from math import radians, pi, sin, cos, tau, atan2, hypot
from mathutils import Vector
from lib import tool, arc, spline, fillet, teeth


# ---------------------------------------------------------------------------------------------- helpers of this file
def rr(y, hx, hz, r, k=3, m=1, dx=0.0, dz=0.0):
    """A ring for loft(): a rounded rectangle in the XZ plane at height y, half-sizes hx and hz, corner radius r: 4·(k+1) + 2·(m-1) points.
    r = hz gives a flat oval (a brush's ferrule at the hair), r = hx = hz a circle. m: segments along each broad side (for a tuft's uneven tip)."""
    r = max(0.0, min(r, hx, hz))
    out = []
    for q, (sx, sz) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for i in range(k + 1):
            a = radians(90 * q + 90 * i / k)
            out.append((dx + sx * (hx - r) + r * cos(a), y, dz + sz * (hz - r) + r * sin(a)))
        if q in (0, 2):                                                             # along the broad side to the next corner
            out += [(dx + sx * (hx - r) * (1 - 2 * j / m), y, dz + sz * hz) for j in range(1, m)]
    return out


def _h(x):
    return (sin(x * 91.7 + 0.3) * 437.585) % 1.0


def dense(pts, step, closed=True):
    """Put extra points along an outline so that none of its sides is longer than `step`: carve() rounds an edge only as finely as its outline."""
    out = []
    m = len(pts)
    for i in range(m if closed else m - 1):
        a, b = pts[i], pts[(i + 1) % m]
        k = max(1, int(hypot(b[0] - a[0], b[1] - a[1]) / step + 0.999))
        out += [(a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k) for j in range(k)]
    if not closed: out.append(pts[-1])
    return out


def ragged(ring, depth, seed=0.0):
    """Lift the points of a tuft's tip ring unevenly, so that the hairs do not end on a ruled line."""
    return [(x, y + depth * _h(round(x, 3) + 0.37 * round(z, 3) + seed), z) for (x, y, z) in ring]


def clumps(ring, w, seed=0.0, bulge=0.0):
    """Hair gathers in locks: push the broad faces of a flat tuft in and out along its width. bulge: the tuft is fuller in the middle than at
    its two edges by that share (a lens-shaped section)."""
    n = lambda x: 0.5 * sin(x * 7.3 + seed) + 0.3 * sin(x * 13.1 + 2 * seed) + 0.2 * sin(x * 23.7 + 3 * seed)
    hx = max(abs(p[0]) for p in ring) or 1
    return [(x, y, z * (1 + w * n(x)) * (1 - bulge * (x / hx) ** 2)) for (x, y, z) in ring]


def tuft(t, prof, mat, n=16, wob=0.08, bend=(0.0, 0.0), seed=1.0, sharp=60, oval=1.0):
    """A round tuft of hair from its (radius, height) profile, tip first: each ring is lumpy where the hairs gather in locks (more so
    toward the tip), and the tuft bows a little (bend: the sideways drift at mid-length, x and z) while the tip stays where it is."""
    y0, y1 = prof[0][1], prof[-1][1]
    rings = []
    for (r, y) in prof:
        f = (y1 - y) / (y1 - y0)                                                    # 1 at the tip, 0 at the root
        w = wob * f ** 0.6
        cx, cz = bend[0] * 4 * f * (1 - f), bend[1] * 4 * f * (1 - f)
        r = max(r, 0.004)
        ring = []
        for i in range(n):
            a = tau * i / n
            k = 1 + w * (0.55 * sin(5 * a + seed + y * 0.9) + 0.45 * sin(9 * a + 2.3 * seed - y * 1.7))
            ring.append((cx + r * k * cos(a), y, cz + r * k * oval * sin(a)))
        rings.append(ring)
    return t.loft(rings, mat, grain='y', sharp=sharp)


# ---- solids cut by flat planes: a knife-whittled pencil, a ground bevel, the faces of a punch
def solid(rings, tags=(0, 0)):
    """A closed bmesh lofted through rings (all the same count and the same way round); its two end caps carry the given tags."""
    bm = bmesh.new()
    lay = bm.faces.layers.int.new('cut')
    R = [[bm.verts.new(p) for p in ring] for ring in rings]
    m = len(R[0])
    for A, B in zip(R, R[1:]):
        for i in range(m):
            j = (i + 1) % m
            bm.faces.new((A[i], A[j], B[j], B[i]))
    bm.faces.new(R[0])[lay] = tags[0]
    bm.faces.new(list(reversed(R[-1])))[lay] = tags[1]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return bm


def clip(bm, planes):
    """Cut a convex solid by planes (point, normal, tag): what lies in front of the normal goes, the cut is closed with a face that carries the tag."""
    lay = bm.faces.layers.int['cut']
    for co, no, tag in planes:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-6, plane_co=Vector(co), plane_no=Vector(no).normalized(),
                               clear_outer=True)
        edges = [e for e in bm.edges if e.is_boundary]
        if edges:
            for f in bmesh.ops.holes_fill(bm, edges=edges, sides=0)['faces']:
                f[lay] = tag
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return bm


def emit(t, bm, mats, grain='y', sharp=38):
    """Hand the faces of a cut solid to the tool, one piece per material: mats = {tag: material}; sharp: one angle or one per tag. Returns {tag: piece}."""
    obs = {}
    for tag, mat in mats.items():
        b = bm.copy(); lay = b.faces.layers.int['cut']
        bmesh.ops.delete(b, geom=[f for f in b.faces if f[lay] != tag], context='FACES')
        if b.faces:
            obs[tag] = t._finish(b, mat, (0, 0, 0), (0, 0, 0), grain, 'box', sharp[tag] if isinstance(sharp, dict) else sharp)
        else:
            b.free()
    bm.free()
    return obs


# ---------------------------------------------------------------------------------------------- house-painter's brush
@tool('brush')
def brush(t):
    """2-inch flat finishing brush: dark hog bristle, nickel-plated ferrule nailed on, beavertail beech handle. Middle of the chisel edge at the origin."""
    with t.tilt(-0.5):
        # the tuft: 6 cm of bristle out of the ferrule, bellied where it leaves the ferrule, drawn to a chisel edge, the corners splayed a little
        T = lambda y, hx, hz, r, w, s: clumps(rr(y, hx, hz, r, k=3, m=14), w, s)
        t.loft([ragged(T(0.0, 2.76, 0.05, 0.045, 0.7, 1.0), 0.36), ragged(T(0.35, 2.74, 0.19, 0.17, 0.55, 1.3), 0.12, 0.2), T(1.1, 2.7, 0.4, 0.3, 0.35, 1.7),
                T(2.4, 2.66, 0.59, 0.38, 0.18, 2.1), T(3.8, 2.62, 0.71, 0.4, 0.08, 2.4), T(5.1, 2.64, 0.76, 0.42, 0.03, 2.6), T(5.7, 2.65, 0.75, 0.42, 0, 0),
                T(6.6, 2.6, 0.66, 0.4, 0, 0)], 'bristle', grain='y')
        # ferrule: nickel-plated sheet with a rolled lip at the hair, one bead pressed by the hair, two by the handle, crimped onto the handle at the top
        F = [(5.95, -0.05), (6.0, -0.01), (6.06, 0), (6.32, 0), (6.38, -0.045), (6.44, 0), (8.05, 0), (8.11, -0.045), (8.17, 0), (8.32, 0), (8.38, -0.045), (8.44, 0),
             (9.02, 0), (9.16, -0.07), (9.26, -0.13), (9.3, -0.17)]
        t.loft([rr(y, 2.74 + d, 0.8 + d, 0.48 + d, k=5) for (y, d) in F], 'chrome', grain='x', sharp=50)
        for s in (-1, 1):                                                           # two nails each side, through the ferrule into the handle's plug
            for x in (-1.55, 1.55):
                t.screw(0.12, 'steel', at=(x, 8.72, s * 0.8), axis='z', out=s, slot=None, h=0.05, n=10)
        # the beavertail handle: sawn from beech and rounded all over, thickest where the fingers grip it, thin at the tail with its hang hole
        right = [(2.57, 8.3), (2.57, 9.2)] + spline([(2.45, 9.55), (2.05, 10.1), (1.55, 10.8), (1.22, 11.8), (1.1, 13.0), (1.13, 14.5), (1.28, 16.3), (1.45, 18.0),
                                                     (1.55, 19.6), (1.52, 20.8), (1.33, 21.7), (0.92, 22.3), (0.45, 22.56)], 3) + [(0, 22.62)]
        out = dense(right + [(-x, y) for (x, y) in reversed(right[:-1])], 0.26)
        hole = spline([(0, 19.9), (0.36, 20.25), (0.42, 20.75), (0.3, 21.25), (0, 21.42), (-0.3, 21.25), (-0.42, 20.75), (-0.36, 20.25)], 3, closed=True)
        th = lambda u, v: 1.28 + 0.2 * max(0.0, 1 - abs(v - 13.2) / 3.6) - 0.34 * min(1.0, max(0.0, (v - 16.0) / 5.0))
        rd = lambda u, v: 0.32 if v < 9.4 else min(0.62, 0.32 + (v - 9.4) * 0.3)
        t.carve(out, th, 'wood_beech', plane='xy', holes=[dense(hole, 0.15)], round=rd, grid=0.42, grain='y')


# ---------------------------------------------------------------------------------------------- artists' brushes
@tool('flat')
def flat(t):
    """Artist's flat brush, about size 12: a sable-coloured tuft, a ferrule round on the handle and squeezed flat at the hair, red lacquered handle with a bare tip."""
    with t.tilt(-0.55):
        # the tuft: 1.9 out of the ferrule, in three locks that have parted a little with use: the middle one longest, the outer ones splayed
        # out at the corners; each fuller in the middle than at its edges, the tip uneven
        for (xc, sp, dy, sd) in ((-0.37, -0.05, 0.05, 0.4), (0.0, 0.0, 0.0, 1.7), (0.37, 0.045, 0.035, 2.9)):
            T = lambda y, hx, hz, r, w, b, f: [(x + xc + sp * f, yy, z) for (x, yy, z) in clumps(rr(y, hx, hz, r, k=3, m=4), w, sd, b)]
            t.loft([ragged(T(dy, 0.31, 0.035, 0.03, 0.9, 0.2, 1), 0.1, sd), ragged(T(dy + 0.2, 0.31, 0.11, 0.09, 0.6, 0.3, 0.8), 0.04, sd + 0.4),
                    T(0.7, 0.31, 0.18 - abs(xc) * 0.08, 0.12, 0.3, 0.35, 0.4), T(1.35, 0.3, 0.21 - abs(xc) * 0.1, 0.12, 0.08, 0.3, 0.1),
                    T(1.9, 0.29, 0.19 - abs(xc) * 0.12, 0.13, 0, 0.2, 0), T(2.4, 0.27, 0.15 - abs(xc) * 0.12, 0.1, 0, 0.2, 0)], 'bristle_tan', grain='y')
        with t.at((0, 0.3, 0)):                                                     # everything above the hair
            # ferrule: seamless drawn tube, flattened at the hair, round where it grips the handle, two crimps there
            fer = [(1.62, 0.66, 0.2), (1.66, 0.69, 0.225), (1.75, 0.7, 0.23), (2.3, 0.68, 0.235), (2.8, 0.61, 0.26), (3.3, 0.5, 0.3), (3.75, 0.405, 0.35),
                   (4.05, 0.37, 0.37), (4.18, 0.37, 0.37), (4.23, 0.345, 0.345), (4.28, 0.37, 0.37), (4.4, 0.37, 0.37), (4.45, 0.345, 0.345), (4.5, 0.37, 0.37),
                   (4.72, 0.372, 0.372), (4.76, 0.355, 0.355)]
            t.loft([rr(y, hx, hz, min(hx, hz), k=5) for (y, hx, hz) in fer], 'chrome', grain='y', sharp=50)
            # handle: swells just above the ferrule, then a long slow taper; lacquered, the last centimetre left bare
            t.lathe([(0.355, 4.6), (0.36, 4.75), (0.385, 5.2), (0.43, 6.3), (0.445, 7.4), (0.43, 8.8), (0.38, 11.2), (0.315, 14.0), (0.255, 16.6), (0.232, 17.9),
                     (0.232, 17.9), (0.218, 17.92)], 'paint_red', n=20, smooth=3)
            t.lathe([(0.222, 17.86), (0.215, 18.3), (0.19, 18.9), (0.14, 19.35), (0.07, 19.58), (0, 19.62)], 'wood_pale', n=20, smooth=2, sharp=70)


@tool('roundb')
def roundb(t):
    """Artist's round brush, about size 10: a full belly coming to a fine point, seamless nickel ferrule with a double crimp, blue lacquered handle."""
    with t.tilt(-0.55):
        tuft(t, [(0, 0), (0.025, 0.08), (0.06, 0.25), (0.12, 0.55), (0.2, 0.9), (0.27, 1.25), (0.33, 1.6), (0.36, 1.95), (0.365, 2.2), (0.35, 2.45),
                 (0.32, 2.62), (0.3, 2.75), (0.29, 3.0)], 'bristle_tan', n=18, wob=0.09, bend=(0.03, 0.01), seed=0.7)
        t.lathe([(0.29, 2.62), (0.315, 2.6), (0.33, 2.66), (0.335, 2.75), (0.35, 3.6), (0.365, 4.3), (0.37, 4.52), (0.37, 4.52), (0.345, 4.58), (0.37, 4.64),
                 (0.37, 4.72), (0.345, 4.78), (0.37, 4.84), (0.372, 5.12), (0.36, 5.16)], 'chrome', n=24, sharp=40)
        t.lathe([(0.355, 5.05), (0.36, 5.2), (0.39, 5.6), (0.45, 6.7), (0.47, 7.8), (0.455, 9.2), (0.4, 11.6), (0.33, 14.4), (0.265, 17.0), (0.215, 18.7),
                 (0.17, 19.3), (0.1, 19.62), (0, 19.7)], 'paint_blue', n=20, smooth=3, sharp=70)


@tool('liner')
def liner(t):
    """Liner (rigger) brush: a very long, very thin tuft, slim gilt ferrule, slim black handle."""
    with t.tilt(-0.55):
        tuft(t, [(0, 0), (0.018, 0.12), (0.032, 0.45), (0.048, 1.0), (0.062, 1.7), (0.075, 2.4), (0.084, 3.0), (0.088, 3.4), (0.088, 3.75)], 'bristle_tan',
             n=10, wob=0.14, bend=(0.06, 0.02), seed=2.2)
        t.lathe([(0.088, 3.5), (0.1, 3.49), (0.108, 3.54), (0.112, 3.62), (0.13, 4.3), (0.16, 4.95), (0.168, 5.12), (0.168, 5.12), (0.15, 5.17), (0.168, 5.22),
                 (0.172, 5.48), (0.165, 5.52)], 'brass', n=16, sharp=40)
        t.lathe([(0.16, 5.4), (0.17, 5.6), (0.215, 6.4), (0.26, 7.7), (0.262, 8.8), (0.235, 11.0), (0.19, 14.0), (0.145, 16.6), (0.12, 18.3), (0.09, 18.95),
                 (0.05, 19.22), (0, 19.3)], 'paint_black', n=16, smooth=3, sharp=70)


@tool('maobi')
def maobi(t):
    """Chinese ink brush 毛笔: a plump tuft drawn to a needle point, black with ink at the tip and pale at the root; horn collar, bamboo handle with
    two nodes, horn end cap, a cord loop to hang it by."""
    with t.tilt(-0.55):
        prof = [(0, 0), (0.02, 0.12), (0.045, 0.35), (0.09, 0.7), (0.16, 1.1), (0.24, 1.55), (0.33, 2.05), (0.41, 2.55), (0.47, 3.0), (0.51, 3.45),
                (0.53, 3.85), (0.53, 4.2), (0.51, 4.5), (0.49, 4.8)]
        R = lambda y: next(r0 + (r1 - r0) * (y - y0) / (y1 - y0) for (r0, y0), (r1, y1) in zip(prof, prof[1:]) if y0 <= y <= y1)
        ink = [p for p in prof if p[1] < 2.9] + [(R(2.9), 2.9)]
        o = tuft(t, ink, 'bristle_ink', n=20, wob=0.07, bend=(0.04, 0.02), seed=1.1)
        # the ink has wicked up unevenly: lift the top ring of the dark part in tongues
        me = o.data
        inv = t._stack[-1].inverted(); M = t._stack[-1]
        for v in me.vertices:
            p = inv @ v.co
            if p.y > 2.89:
                a = atan2(p.z, p.x)
                p.y += 0.22 + 0.2 * sin(3 * a + 0.4) + 0.12 * sin(7 * a + 1.3); v.co = M @ p
        pale = [(R(y) * 0.985, y) for y in (2.75, 3.0, 3.25, 3.45)] + [p for p in prof if p[1] > 3.5]
        tuft(t, pale, 'bristle_pale', n=20, wob=0.0, seed=1.1)
        # horn collar where the tuft is set into the bamboo
        t.lathe([(0.47, 4.55), (0.53, 4.52), (0.585, 4.6), (0.6, 4.75), (0.6, 5.55), (0.6, 5.55), (0.585, 5.65), (0.55, 5.7)], 'horn', n=24, smooth=2)
        # bamboo: two nodes, each a ridge with the scar of the sheath just below it
        node = lambda y: [(0.505, y - 0.4), (0.49, y - 0.12), (0.49, y - 0.12), (0.508, y - 0.06), (0.552, y), (0.552, y), (0.53, y + 0.06), (0.512, y + 0.22)]
        t.lathe([(0.5, 5.6), (0.505, 7.0)] + node(10.6) + [(0.504, 12.8)] + node(16.6) + [(0.498, 19.6), (0.498, 20.45)], 'bamboo', n=22, smooth=2, sharp=40)
        # horn end cap, domed, drilled for the cord
        t.lathe([(0.5, 20.4), (0.535, 20.42), (0.55, 20.5), (0.55, 21.05), (0.5, 21.3), (0.36, 21.48), (0.16, 21.56), (0.07, 21.56), (0.07, 21.5), (0, 21.5)],
                'horn', n=24, smooth=2, sharp=50)
        loop = spline([(0.03, 21.45, 0), (0.06, 21.9, 0.0), (0.3, 22.7, 0.06), (0.42, 23.6, 0.1), (0.26, 24.3, 0.12), (0, 24.45, 0.12), (-0.26, 24.3, 0.12),
                       (-0.42, 23.6, 0.1), (-0.3, 22.7, 0.06), (-0.06, 21.9, 0.0), (-0.03, 21.45, 0)], 3)
        t.tube(loop, 0.042, 'cord_red', n=8)
        t.ball(0.11, 'cord_red', at=(0, 21.72, 0), n=10, scale=(1.0, 0.8, 0.9))   # the knot on top of the cap


@tool('hake')
def hake(t):
    """Japanese hake 刷毛: a wide thin row of goat hair sewn into the split end of a flat paddle of pale wood."""
    with t.tilt(-0.55):
        T = lambda y, hx, hz, r, w, s: clumps(rr(y, hx, hz, r, k=2, m=18), w, s)
        t.loft([ragged(T(0.0, 3.14, 0.03, 0.025, 0.9, 0.3), 0.3), ragged(T(0.3, 3.12, 0.09, 0.08, 0.6, 0.8), 0.1, 0.7), T(1.1, 3.08, 0.14, 0.12, 0.35, 1.2),
                T(2.2, 3.02, 0.16, 0.13, 0.1, 1.9), T(2.85, 3.0, 0.15, 0.12, 0, 0), T(3.2, 3.0, 0.105, 0.1, 0, 0), T(4.45, 3.0, 0.105, 0.1, 0, 0)],
               'bristle_pale', grain='y')
        # the paddle: one board, split at the bottom for the hair, its edges eased at the head and rounded along the handle
        right = [(3.12, 2.95), (3.12, 4.9)] + spline([(3.05, 5.25), (2.6, 5.75), (1.75, 6.35), (1.22, 7.2), (1.06, 8.6), (1.02, 11.0), (1.07, 13.4), (1.08, 14.4),
                                                     (0.92, 14.95), (0.55, 15.22)], 3) + [(0, 15.3)]
        out = dense(right + [(-x, y) for (x, y) in reversed(right[:-1])], 0.2)
        th = lambda u, v: 0.86 if v < 6.0 else 0.86 - 0.12 * min(1.0, (v - 6.0) / 3.0)
        rd = lambda u, v: 0.14 if v < 5.6 else min(0.34, 0.14 + (v - 5.6) * 0.16)
        pad = t.carve(out, th, 'wood_pale', plane='xy', round=rd, grid=0.34, grain='y')
        t.cut(pad, t.box((6.8, 1.8, 0.22), 'wood_pale', at=(0, 3.75, 0), bevel=0))       # the split the hair is sewn into
        # the running stitch through both halves and the hair: dashes on the front, the gaps filled by the dashes on the back
        for i in range(12):
            x = -2.75 + i * 0.5
            for s in (-1, 1):
                xc = x + (0.25 if s < 0 else 0)
                if abs(xc) > 2.9: continue
                z = s * 0.425
                t.tube(spline([(xc - 0.17, 4.02, z - s * 0.03), (xc, 4.02, z + s * 0.028), (xc + 0.17, 4.02, z - s * 0.03)], 3), 0.038, 'cord', n=6)


# ---------------------------------------------------------------------------------------------- carpenter's pencil
@tool('pencil')
def pencil(t):
    """Carpenter's pencil: flat, red, whittled with a knife to a wedge of bare wood showing a flat lead. Point (middle of the lead's chisel edge) at the origin."""
    with t.tilt(-0.6):
        L = 17.5
        # each knife cut is a plane, and no two are alike. Broad faces (±Z): seven cuts a side, rolled over more and more toward the corners as
        # the knife follows the hand, each running out into the paint at its own height; narrow sides (±X): three a side.
        # Keep s·z <= z0 + k·y + c·(x - xc) and s·x <= xa + k·(y - ya) + c·(z - zc)
        q = lambda i: _h(i * 1.618 + 0.41)
        P = []
        for s in (1, -1):
            for j, xc in enumerate((-0.63, -0.42, -0.21, 0.0, 0.21, 0.42, 0.63)):
                i = j + (0 if s > 0 else 11)
                xc += 0.05 * (q(i + 13) - 0.5)
                c = -xc * 0.7 + 0.12 * (q(i) - 0.5)
                z0 = 0.016 + 0.006 * q(i + 3)
                k = 0.1 + 0.05 * q(i + 7)
                P.append(((xc, 0, s * z0), (-c, -k, s)))
        nb = len(P)
        for s in (1, -1):
            for j, zc in enumerate((0.2, 0.0, -0.2)):
                i = j + (23 if s > 0 else 31)
                c = -zc * (1.3 + 0.8 * q(i))
                P.append(((s * 0.235, 0.52 + 0.14 * q(i + 2), zc), (s, -(0.22 + 0.06 * q(i + 5)), -c)))
        tip = ((0, 0.05, 0), (0, -1, 0))
        # the painted stick, cut by the knife: the cuts are bare wood, the sawn top end too
        body = solid([rr(-0.3, 0.75, 0.35, 0.11), rr(L, 0.75, 0.35, 0.11)], tags=(1, 1))
        clip(body, [(co, no, 1) for (co, no) in P] + [(tip[0], tip[1], 1)])
        emit(t, body, {0: 'paint_red', 1: 'wood_pale'}, grain='y', sharp={0: 38, 1: 6})
        # the lead: a flat strip through the middle; the same cuts run over it (a hair proud of the wood, where they cross it), the corners of its edge worn
        lead = solid([[(x, -0.3, z) for (x, z) in ((0.235, 0.09), (-0.235, 0.09), (-0.235, -0.09), (0.235, -0.09))],
                       [(x, 3.2, z) for (x, z) in ((0.235, 0.09), (-0.235, 0.09), (-0.235, -0.09), (0.235, -0.09))]])
        lp = [(tuple(Vector(co) + Vector(no).normalized() * 0.004), no, 0) for (co, no) in P[:nb]]
        lp += [((s * 0.2, 0, 0), (s, -0.55, 0), 0) for s in (-1, 1)] + [((0, 0, 0), (0, -1, 0), 0)]
        clip(lead, lp)
        emit(t, lead, {0: 'graphite'}, grain='y', sharp=20)
        # the sawn top: the lead and the glue line between the two halves of the stick
        t.box((0.47, 0.012, 0.18), 'graphite', at=(0, L + 0.002, 0), bevel=0)
        t.box((1.42, 0.008, 0.012), 'ink', at=(0, L + 0.001, 0.0), bevel=0)


# ---------------------------------------------------------------------------------------------- marking knife
@tool('shirabiki')
def shirabiki(t):
    """Japanese marking knife 白引: a flat forged bar, black from the fire, ground at one end to a spear point with one polished bevel. Point at the origin.
    The bar runs up Y, 1.7 broad along Z (centred), 0.3 thick along X: the flat back is the X = 0 face, the bevel is ground on the -X face."""
    with t.tilt(-0.6):
        th, hb, c, L, R = 0.3, 0.85, 0.035, 17.0, 0.5
        sec = lambda y, h, cc=c: [(0, y, h - cc), (-cc, y, h), (-th + cc, y, h), (-th, y, h - cc), (-th, y, -h + cc), (-th + cc, y, -h), (-cc, y, -h), (0, y, -h + cc)]
        rings = [sec(-0.2, hb), sec(L - R, hb)]
        for i in range(1, 7):                                   # the top end: both corners rounded, the end itself left square
            a = radians(90 * i / 6)
            rings.append(sec(L - R + R * sin(a), hb - R + R * cos(a), c * (1 + 0.6 * sin(a))))
        bar = solid(rings, tags=(0, 0))
        # two skew edges run along the flat back from the point up to the two sides; from each the bevel rises to the -X face, 0.62 wide,
        # the two bevels meeting in a ridge down the middle of the point
        P = []
        for zs in (1, -1):
            e0, e1 = Vector((0, 0, 0)), Vector((0, 1.3, zs * hb))
            d = (e1 - e0).normalized(); p = Vector((0, -d.z, d.y))
            if p.y < 0: p = -p
            n = d.cross(Vector((-th, 0, 0)) + p * 0.62).normalized()
            if n.dot(Vector((-0.15, 6, 0)) - e0) > 0: n = -n
            P.append((tuple(e0), tuple(n), 1))
        clip(bar, P)
        emit(t, bar, {0: 'iron', 1: 'chrome'}, grain='y', sharp={0: 38, 1: 30})                 # ground grey all over, as most are sold, with the bevel honed to a mirror


# ---------------------------------------------------------------------------------------------- glue bottle
@tool('glue')
def glue(t):
    """A squeeze bottle of white wood glue held upside down: tip of the nozzle at the origin, base up. The label is drawn by the game."""
    with t.tilt(-0.5):
        # the twist nozzle: a tapering spout with a pierced tip and a grip ring, on a cap with a ribbed skirt
        t.lathe([(0, 0.07), (0.045, 0.07), (0.045, 0.0), (0.045, 0.0), (0.11, 0.0), (0.15, 0.04), (0.17, 0.3), (0.215, 0.75), (0.29, 1.2), (0.38, 1.55),
                 (0.38, 1.55), (0.46, 1.58), (0.47, 1.68), (0.42, 1.74), (0.47, 1.85), (0.5, 2.0), (0.5, 2.0), (0.7, 2.04), (0.95, 2.1), (1.0, 2.2)],
                'plastic_red', n=24, smooth=2)
        t.cyl(1.04, 1.4, 'plastic_red', at=(0, 2.88, 0), n=24, bevel=0.06, flute=(30, 0.045))
        t.ball(0.075, 'plastic_white', at=(0.12, 0.42, 0.1), n=8, scale=(0.9, 2.2, 0.7))      # a bead of glue dried on the spout
        # the bottle: soft polythene, round at the neck, oval in the body, a flat base with a rounded heel
        k = 0.8
        t.lathe([(0.9, 3.4), (0.92, 3.62), (0.92, 3.62), (1.12, 3.65), (1.12, 3.78), (1.12, 3.78), (0.98, 3.84), (1.02, 3.95, 0.98), (1.45, 4.25, 0.92),
                 (1.95, 4.7, 0.86), (2.3, 5.25, k), (2.46, 5.9, k), (2.5, 6.5, k), (2.5, 12.6, k), (2.46, 13.05, k), (2.32, 13.35, k),
                 (2.05, 13.48, k), (2.05, 13.48, k), (1.2, 13.48, k), (1.2, 13.48, k), (1.12, 13.43, k), (0, 13.43, k)], 'plastic_white', n=32, smooth=2, sharp=50)
        # the paper label, wrapped round the front of the oval
        a0, a1, n, lo, hi = 32, 148, 14, 6.75, 12.35
        r = lambda y: 2.5
        ring = lambda a: [((r(lo) + 0.018) * cos(a), lo, (r(lo) + 0.018) * k * sin(a)), ((r(hi) + 0.018) * cos(a), hi, (r(hi) + 0.018) * k * sin(a)),
                          ((r(hi) - 0.01) * cos(a), hi, (r(hi) - 0.01) * k * sin(a)), ((r(lo) - 0.01) * cos(a), lo, (r(lo) - 0.01) * k * sin(a))]
        label = t.loft([ring(radians(a0 + (a1 - a0) * i / n)) for i in range(n + 1)], 'decal_glue')
        hw = (r(lo) + 0.018) * cos(radians(a0))
        t.decal(label, (hw, hi), (-hw, lo), axes=('x', 'y'))


# ---------------------------------------------------------------------------------------------- letter punch
def _skin(t, rings, mats, pick, caps=(None, None), grain='y', sharp=38, uv='box', axis='y'):
    """Skin closed rings as loft() does, but give each face its own material: pick(band, side) is an index into mats (mats[0] is the piece's own).
    caps: the material index of the first and the last ring's cap, or None to leave that end open."""
    bm = bmesh.new()
    R = [[bm.verts.new(p) for p in ring] for ring in rings]
    m = len(R[0])
    for b, (A, B) in enumerate(zip(R, R[1:])):
        for i in range(m):
            j = (i + 1) % m
            try: bm.faces.new((A[i], A[j], B[j], B[i])).material_index = pick(b, i)
            except ValueError: pass
    if caps[0] is not None: bm.faces.new(R[0]).material_index = caps[0]
    if caps[1] is not None: bm.faces.new(list(reversed(R[-1]))).material_index = caps[1]
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return t._finish(bm, mats[0], (0, 0, 0), (0, 0, 0), grain, uv, sharp, axis, more=tuple(mats[1:]))


def _repaint(t, ob, fn):
    """Choose each face's material again after dense(): fn(x, y, z, index) -> index, with (x, y, z) the face's middle in the frame we are in
    (the upright tool). For wear that follows the shape: oxide rubbed off along the arrises in a ragged band, not a ruled line."""
    Mi = t._stack[-1].inverted()
    for p in ob.data.polygons:
        c = Mi @ p.center
        p.material_index = fn(c.x, c.y, c.z, p.material_index)
    return ob


@tool('letters')
def letters(t):
    """Steel letter punch (a K), long in use: a 10 mm square shank 7.6 cm long, black oxide worn bright on every arris, a grooved grip band, the letter
    struck into its side, the four-sided taper ground down to the small face that carries the letter reversed, the struck end spread by years of hammering."""
    from mathutils import noise
    t.wear = dict(rust=0.55, grime=0.55)
    TZ = -0.55
    up = lambda x, y, z: x * sin(-TZ) + y * cos(-TZ)                                # how far up the punch a point of the tool lies
    nz = lambda x, y, z, f, s=0.0: noise.noise(Vector((x / f + s, y / f, z / f - s)))
    with t.tilt(TZ):
        H, C = 0.5, 0.06                                                             # half the shank, the arris
        SH, BAND0, BAND1, TOP = 1.35, 4.1, 5.9, 7.15                                 # where the taper meets the shank, the grip band, the start of the struck end
        wob = lambda y, s: 0.004 * sin(y * 2.3 + s) + 0.003 * sin(y * 6.1 + 2 * s)  # forged and ground by hand: no face is ruler-flat

        def band(y, q, e, grip):                                                     # how far in from arris e of side q the oxide is rubbed off
            n = 0.6 * nz(q * 2.7 + e * 1.3, y, 0.0, 0.45) + 0.4 * nz(q * 2.7 + e * 1.3, y, 5.0, 0.16)
            return max(0.004, 0.022 + 0.05 * n + 0.035 * grip)

        def sq(y, h, c, d=0.0, grip=0.0, worn=True):                                 # the square: each side its arris, a bright strip, the black face, a bright strip
            h1 = h - d; out = []
            for q in range(4):                                                       # the +Z side, then turned a quarter at a time: -X, -Z, +X
                wa = band(y, q, 0, grip) if worn else 0.004; wb = band(y, q, 1, grip) if worn else 0.004
                side = [(h1, h1 - c), (h1 - c, h1), (h1 - c - wa, h1), (0.0, h1), (-h1 + c + wb, h1)]
                ca, sa = cos(q * pi / 2), sin(q * pi / 2)
                out += [(x * ca - z * sa, x * sa + z * ca) for (x, z) in side]
            return [(x + wob(y, k), y, z + wob(y, k + 3)) for k, (x, z) in enumerate(out)]
        gr = lambda y: max(0.0, min(1.0, (y - BAND0 + 0.8) / 0.6, (BAND1 + 0.6 - y) / 0.6))   # the hand holds it here
        rings, kind = [], []                                                         # kind of the band below each ring: 0 shank, 1 taper, 2 groove
        for k in range(6):                                                           # the taper, from the face up: ground, a hair concave
            f = k / 5
            h = 0.26 + (H - 0.26) * (f + 0.12 * f * (1 - f))
            rings.append(sq(SH * f, h, 0.02 + (C - 0.02) * f, worn=False)); kind.append(1)
        for yy in [SH + (BAND0 - SH) * i / 14 for i in range(1, 15)]:
            rings.append(sq(yy, H, C, grip=gr(yy))); kind.append(0)
        P, n = 0.15, int((BAND1 - BAND0) / 0.15)                                     # the grip band: V grooves rolled across all four faces
        for i in range(n):
            y0 = BAND0 + i * P
            rings.append(sq(y0 + P * 0.5, H, C, 0.03, worn=False)); kind.append(2)
            rings.append(sq(y0 + P, H, C, worn=False)); kind.append(2)
        for yy in [BAND1 + (TOP - BAND1) * i / 6 for i in range(1, 7)]:
            rings.append(sq(yy, H, C, grip=gr(yy))); kind.append(0)
        mats = ('steel_dark', 'steel', 'steel_old')                                  # black oxide · bright steel · the ground taper, gone grey

        def pick(b, i):
            k = kind[b + 1]; s_ = i % 5
            if k == 1: return 1 if s_ == 0 else 2                                    # the taper: ground grey, its arrises bright
            if k == 2: return 1 if s_ in (0, 1, 4) else 0                            # the grooves: black in the bottoms, the crests' ends bright
            return 1 if s_ in (0, 1, 4) else 0
        body = _skin(t, rings, mats, pick, caps=(1, None), sharp=30)
        t.rough(body, 0.004, 0.6, seed=1.3)
        t.dent(body, 10, 0.14, 0.025, seed=3, where=lambda x, y, z: 1.6 < up(x, y, z) < 7.0)     # knocks from the other punches in the box
        t.mark('letter', 0.6, 'mark_etch', at=(0, 2.75, H + 0.008), plane='xy', lift=0.004)          # the letter struck into the side, upright
        t.mark('letter', 0.6, 'mark_etch', at=(H + 0.008, 2.75, 0), rot=(0, pi / 2, 0), plane='xy', lift=0.004)   # and on the next face
        # the face: the letter stands on it reversed, as it will read in the wood
        t.mark('letter_rev', 0.44, 'mark_etch', at=(0, 0, 0), rot=(pi / 2, 0, 0), plane='xy', lift=0.006)
        # the struck end: the steel spread by the hammer into a ragged lip that hangs over the shank; the face nearly flat, dinged and bright
        lob = lambda a: 0.06 * sin(2 * a + 0.4) + 0.05 * sin(5 * a + 2.1) + 0.035 * sin(9 * a + 1.0) + 0.02 * sin(14 * a + 3.0)
        M = [(TOP - 0.06, 0.5, 0.06, 0), (TOP + 0.02, 0.5, 0.06, 0.1), (TOP + 0.09, 0.515, 0.08, 0.5), (TOP + 0.13, 0.555, 0.1, 1.0), (TOP + 0.17, 0.575, 0.12, 1.0),
             (TOP + 0.21, 0.565, 0.13, 1.0), (TOP + 0.25, 0.52, 0.13, 0.9), (TOP + 0.27, 0.45, 0.12, 0.7), (TOP + 0.285, 0.3, 0.1, 0.4), (TOP + 0.29, 0.12, 0.05, 0.1)]

        def hring(y, h, r_, k):
            out = []
            for (x, _, z) in rr(y, h, h, r_, k=4):
                a = atan2(z, x); f = 1 + lob(a) * k
                out.append((x * f, y + 0.02 * x + 0.012 * k * sin(3 * a + 1.0), z * f))
            return out
        hm = ('steel', 'steel_old')
        head = _skin(t, [hring(*m) for m in M], hm, lambda b, i: 0 if b >= 5 else 1, caps=(None, 0), grain='x', sharp=60)
        t.dense(head, 0.08)
        t.dent(head, 14, 0.09, 0.03, seed=8, where=lambda x, y, z: up(x, y, z) > TOP + 0.24)       # dings in the face
        t.dent(head, 8, 0.07, 0.025, seed=9, where=lambda x, y, z: TOP + 0.08 < up(x, y, z) < TOP + 0.24)   # and round the lip
        t.rough(head, 0.01, 0.12, seed=2)
