# Kerf · tool models: the saws and the drills.
# Saws: origin at the middle of the cutting edge, the edge along Z at y = 0 with the teeth pointing down, blade in the YZ plane, handle at +Z.
# Drills: origin at the tip of the bit, the bit pointing down; the bit itself (and nothing else) inside `with t.bit():`, centred on the Y axis.
from math import radians, pi, tau, sin, cos, exp, atan2, asin, hypot, sqrt
import lib
from lib import tool, arc, spline, fillet, teeth

lib.MATS['bamboo_node'] = dict(c=0xa3855a, m=0, r=1, col='bamboo_c', orm='wood_r', tile=(16, 6))     # the darker ring of a bamboo node


# ---------------------------------------------------------------------------------------------- helpers of this family
def _pl(pts, x):
    """Piecewise linear through (x, y) points, held flat beyond the ends."""
    if x <= pts[0][0]: return pts[0][1]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if x <= x1: return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return pts[-1][1]


def _ss(a, b, x):
    k = min(1.0, max(0.0, (x - a) / (b - a)))
    return k * k * (3 - 2 * k)


def _ring_seg(t, sec, a0, a1, mat, n=8, sharp=38):
    """Part of a turned ring about Y with both ends closed: sec is a closed (r, y) section, swept from angle a0 to a1 (degrees, +X toward +Z)."""
    rings = [[(r * cos(radians(a0 + (a1 - a0) * i / n)), y, r * sin(radians(a0 + (a1 - a0) * i / n))) for (r, y) in sec] for i in range(n + 1)]
    return t.loft(rings, mat, grain='y', sharp=sharp)


def _dist_poly(P, u, v):
    """Distance from (u, v) to a closed polyline."""
    best = 1e9
    for (ax, ay), (bx, by) in zip(P, P[1:] + P[:1]):
        dx, dy = bx - ax, by - ay
        k = max(0.0, min(1.0, ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy or 1e-12)))
        best = min(best, hypot(u - ax - k * dx, v - ay - k * dy))
    return best


def _inside(P, u, v):
    """Is (u, v) inside the closed polyline P?"""
    c = False
    for (ax, ay), (bx, by) in zip(P, P[1:] + P[:1]):
        if (ay > v) != (by > v) and u < ax + (v - ay) * (bx - ax) / (by - ay): c = not c
    return c


def _offset(P, d):
    """Move each point of an open polyline d to its left (outward for a clockwise outline), along the averaged normal."""
    out = []
    for i, (x, y) in enumerate(P):
        (ax, ay), (bx, by) = P[max(0, i - 1)], P[min(len(P) - 1, i + 1)]
        tx, ty = bx - ax, by - ay; l = hypot(tx, ty) or 1
        out.append((x - ty / l * d, y + tx / l * d))
    return out


def _resample(P, step):
    """An open polyline with its points no more than `step` apart."""
    out = [P[0]]
    for (ax, ay), (bx, by) in zip(P, P[1:]):
        n = max(1, int(hypot(bx - ax, by - ay) / step + 0.999))
        out += [(ax + (bx - ax) * i / n, ay + (by - ay) * i / n) for i in range(1, n + 1)]
    return out


def _skin(t, region, outline, th, rd, mat, off=0.08, grid=0.4):
    """A layer moulded onto part of a body made with carve(outline, th, plane='xy', round=rd): the overmould of a grip. region is the part
    it covers; its surface stands `off` proud of the body's, and along its edge it steps straight down into the body, as a moulded edge does."""
    import bmesh
    ob = t.carve(region, 1.0, mat, plane='xy', round=rd, rim=0.3, grid=grid)
    def hb(u, v, extra=0.0):                                        # the body's surface there (extra: more where it turns steeply at the edge)
        if not _inside(outline, u, v): return 0.0
        k = min(_dist_poly(outline, u, v) / rd(u, v), 1.0)
        return th(u, v) / 2 * sqrt(max(0.0, 1 - (1 - k) ** 2)) + extra * (1 - k) ** 2
    bm = bmesh.new(); bm.from_mesh(ob.data)
    for vt in bm.verts:
        u, v, z = vt.co
        edge = abs(abs(z) - 0.15) < 1e-5
        h = max(0.0, hb(u, v) - 0.2) if edge else hb(u, v, 0.14) + off
        vt.co.z = h if z > 0 else -h
    bm.verts.ensure_lookup_table()
    bad = []
    for f in bm.faces:                                              # carve's rim walls also span chords between outline points: keep only the real edge
        if len(f.verts) == 4 and abs(f.normal.z) < 0.6:
            c = f.calc_center_median()
            if _dist_poly(region, c.x, c.y) > 1e-3: bad.append(f)
    bmesh.ops.delete(bm, geom=bad, context='FACES')
    bm.to_mesh(ob.data); bm.free()
    ob.data.update(); ob.data.set_sharp_from_angle(angle=radians(55))
    return ob


def _uv(ob, f, tile):
    """Lay a piece's UVs by hand: f(co) gives (u, v) in cm, u along the grain."""
    me = ob.data; uvl = me.uv_layers.active.data
    for poly in me.polygons:
        for li in poly.loop_indices:
            u, v = f(me.vertices[me.loops[li].vertex_index].co)
            uvl[li].uv = (u / tile[0], v / tile[1])


_CHARS = [[(0, .4, .8, .12), (0, 0, .62, .12), (0, -.4, .9, .12), (0, 0, .12, .9)],
          [(-.3, 0, .12, .92), (.3, 0, .12, .92), (0, .4, .66, .12), (0, 0, .6, .12), (0, -.4, .66, .12)],
          [(0, .42, .9, .12), (-.08, .02, .12, .84), (.24, .1, .44, .12), (-.32, -.22, .12, .44), (.22, -.4, .5, .12)]]


def _stamp(t, z, y, s=0.6, th=0.072, row=False):
    """A smith's mark struck into a Japanese blade: a ringed seal and a column of characters (row=True: a row running toward the toe)."""
    t.plate(arc(z, y, 0.52 * s, 0, 360, 18)[:-1], th, 'steel_dark', plane='yz', holes=[arc(z, y, 0.38 * s, 0, 360, 18)[:-1]])
    t.plate(arc(z, y, 0.15 * s, 0, 360, 8)[:-1], th, 'steel_dark', plane='yz')
    for i, ch in enumerate(_CHARS):
        cz, cy = (z - (i + 1.25) * s * 1.05, y) if row else (z, y - (i + 1.25) * s * 1.05)
        for (dz, dy, w, h) in ch:
            zz, yy, hw, hh = cz + dz * s * 0.85, cy + dy * s * 0.85, w * s * 0.42, h * s * 0.42
            t.plate([(zz - hw, yy - hh), (zz + hw, yy - hh), (zz + hw, yy + hh), (zz - hw, yy + hh)], th, 'steel_dark', plane='yz')


def _wa_handle(t, L, r, k=0.74, ring='steel_dark', ring_len=1.1, end=2.2, wood='wood_pale', bind=None):
    """The handle of a Japanese saw, along +Z from the mouth at z = 0: an oval stick (r its half height, k its thickness / height) wound with
    rattan, a ring at the mouth where the tang goes in, a bare wooden end."""
    t.lathe([(r * 0.9, 0), (r * 1.02, 0.07), (r * 1.05, 0.2), (r * 1.05, ring_len - 0.12), (r * 1.0, ring_len)], ring, axis='z', oval=k, n=22, sharp=50)
    t.lathe([(r * 0.5, -0.02), (r * 0.9, -0.02)], ring, axis='z', oval=k, n=22)                                          # the ring's face
    a = ring_len
    if bind:                                                                                                               # lacquered thread lashed tight behind the ring
        t.lathe([(r * 0.98, a - 0.02), (r * 1.06, a + 0.08), (r * 1.06, a + 0.62), (r * 0.98, a + 0.72)], bind, axis='z', oval=k, n=22)
        a += 0.7
    b = L - end
    t.lathe([(r * 0.96, a), (r * 1.01, a + 0.12), (r * 1.02, a + 0.3), (r * 1.035, (a + b) * 0.55), (r * 1.03, b - 0.3), (r * 1.04, b - 0.12), (r * 0.96, b)],
            'rattan', axis='z', oval=k, n=22, smooth=2)
    t.lathe([(r * 0.95, b - 0.1), (r * 0.965, b + 0.6), (r * 0.975, L - 0.45), (r * 0.93, L - 0.12), (r * 0.84, L), (r * 0.84, L), (0, L + 0.03)],
            wood, axis='z', oval=k, n=22, smooth=2, sharp=55)


# ---------------------------------------------------------------------------------------------- Japanese saws
@tool('ryoba')
def ryoba(t):
    """Ryoba 両刃鋸, 300 mm: fine crosscut teeth on the lower edge (the one at the origin), graded rip teeth on the upper, the blade wider at
    the toe than at the heel. It cuts on the pull, so the teeth lean toward the handle. A forged neck runs into a rattan-wound handle."""
    Ht, Hh = 10.4, 8.2
    top = lambda z: Ht + (Hh - Ht) * (z + 15) / 30                                         # the upper edge falls toward the heel
    yc = Hh / 2
    a = atan2((Ht - Hh) / 2, 30)                                                            # the centre line, which the handle follows
    cross = teeth(-15, 15, 0.22, 0.24, lean=0.3)                                            # yokobiki: tall, narrow, raked toward the handle
    lower = spline([(15.0, 0.35), (15.25, 1.35), (15.8, 2.3), (16.6, 3.05), (17.6, yc - 0.7), (18.4, yc - 0.62)], 3)   # the shoulders sweep into the neck
    upper = [(z, 2 * yc - y) for (z, y) in reversed(lower)]
    rip, z = [], -15.0
    while z < 14.7:                                                                         # tatebiki: coarse at the toe, finer toward the heel
        p = 0.62 - 0.3 * (z + 15) / 30
        rip += [(z, top(z)), (z + 0.72 * p, top(z + 0.72 * p) + 0.62 * p)]
        z += p
    rip.append((15.0, top(15.0)))
    t.plate(cross + lower + upper + rip[::-1], 0.06, 'steel', plane='yz', grain='z')
    _stamp(t, 11.2, 5.7, s=0.62)
    with t.at((0, yc, 15), (a, 0, 0)):
        t.bar([(1.0, 0.065, 2.6), (2.4, 0.2, 1.45), (3.4, 0.27, 1.28), (6.6, 0.3, 1.18)], 'steel_dark', axis='z', ch=0.45)   # the neck, forged black
        t.box((0.34, 0.5, 0.26), 'steel_dark', at=(0, 0.2, 5.8), bevel=0.04)                                          # its shoulder, against the ring
        with t.at((0, 0, 6.0)):
            _wa_handle(t, 26, 1.55, k=0.72, bind='cord_black')


@tool('dozuki')
def dozuki(t):
    """Dōzuki 胴付鋸, 240 mm: a thin rectangular blade with very fine teeth, stiffened by a folded steel back; the handle runs on in line with the back."""
    edge = teeth(-12, 12, 0.13, 0.11, lean=0.3)
    heel = spline([(12.0, 0.3), (12.45, 1.45), (13.3, 2.7), (14.6, 3.5), (16.2, 3.8)], 3) + [(20.5, 3.85), (20.5, 5.0)]
    toe = spline([(-10.3, 5.0), (-11.35, 4.75), (-11.85, 3.95), (-12.0, 2.6)], 3)
    t.plate(edge + heel + toe, 0.045, 'steel', plane='yz', grain='z')
    _stamp(t, 7.4, 2.7, s=0.5, row=True)
    # the back: a strip folded over the blade and pinched on it, its toe end cut on the skew
    sec = [(0.03, 4.36), (0.15, 4.46), (0.205, 4.75), (0.21, 5.3), (0.16, 5.5), (0.0, 5.56), (-0.16, 5.5), (-0.21, 5.3), (-0.205, 4.75), (-0.15, 4.46), (-0.03, 4.36)]
    t.loft([[(x, y, -10.95 + (y - 4.36) * 0.75) for (x, y) in sec], [(x, y, -9.0) for (x, y) in sec], [(x, y, 19.5) for (x, y) in sec]], 'steel_dark', grain='z', sharp=40)
    with t.at((0, 4.75, 17.5), (-0.025, 0, 0)):
        _wa_handle(t, 21, 1.25, k=0.76, ring='horn', ring_len=1.3, end=2.0)


@tool('mawashi')
def mawashi(t):
    """Mawashibiki 廻し引き: a keyhole saw. A thick narrow blade running out to a point at the toe, a plain straight hō-wood handle with a steel ferrule."""
    edge = teeth(-11.6, 11.0, 0.27, 0.21, lean=0.3)
    heel = spline([(11.0, 0.3), (11.4, 0.7), (12.1, 0.98), (13.0, 1.12)], 3) + [(14.8, 1.16), (14.8, 2.14)] + spline([(13.0, 2.17), (12.1, 2.36), (11.4, 2.78), (11.0, 3.2)], 3)
    back = spline([(11.0, 3.2), (4.0, 2.42), (-4.0, 1.52), (-9.4, 0.8), (-11.5, 0.38), (-12.25, 0.1)], 3)[1:]
    t.plate(edge + heel + back, 0.12, 'steel', plane='yz', grain='z')
    _stamp(t, 8.6, 1.95, s=0.34, row=True)
    t.bar([(11.3, 0.12, 1.5), (12.0, 0.2, 1.06), (14.8, 0.22, 0.98)], 'steel', at=(0, 1.65, 0), axis='z', ch=0.4)        # the neck thickens toward the tang
    with t.at((0, 1.65, 13.4), (-0.03, 0, 0)):
        t.lathe([(0.98, 0), (1.07, 0.06), (1.1, 0.25), (1.1, 1.45), (1.06, 1.6)], 'steel', axis='z', oval=0.78, n=22, sharp=50)   # ferrule
        t.lathe([(0.5, -0.01), (0.98, -0.01)], 'steel', axis='z', oval=0.78, n=22)
        t.lathe([(1.0, 1.4), (1.03, 1.7), (1.06, 5.0), (1.12, 11.0), (1.18, 16.4), (1.17, 18.2), (1.08, 18.75), (0.96, 18.9), (0.96, 18.9), (0, 18.95)],
                'wood_pale', axis='z', oval=0.78, n=22, smooth=2, sharp=55)


# ---------------------------------------------------------------------------------------------- frame, coping and wire saws
@tool('frame')
def frame(t):
    """Chinese frame saw 框锯: a narrow blade held at the bottom in two turned pegs that pass through the arms; a stretcher tenoned through the
    arms keeps them apart, and a hemp cord round their tops, twisted up by a toggle that rests against the stretcher, strains the blade."""
    W, yb = 'wood_rose', 1.3
    edge = teeth(-27.4, 27.4, 0.42, 0.28, lean=-0.25)
    t.plate(edge + [(27.9, 0.6), (29.1, 0.62), (29.1, 1.98), (27.9, 2.0), (27.4, 2.6), (-27.4, 2.6), (-27.9, 2.0), (-29.1, 1.98), (-29.1, 0.62), (-27.9, 0.6)],
            0.07, 'steel', plane='yz', grain='z')
    # the arms: thick at the foot where the peg goes through, tapering up to a waist that holds the cord; every long edge chamfered
    st = [(-3.3, 1.45, 2.3), (-2.9, 1.85, 2.95), (-2.2, 1.9, 3.0), (4.0, 1.9, 3.0), (10.0, 1.9, 2.85), (15.0, 1.9, 2.8), (21.0, 1.85, 2.55), (26.5, 1.8, 2.3),
          (26.85, 1.58, 1.9), (28.55, 1.58, 1.9), (28.9, 1.82, 2.35), (30.0, 1.8, 2.3), (30.45, 1.42, 1.85)]
    arm = t.bar([(y, w, d, 0, d / 2 - 1.5) for (y, w, d) in st], W, at=(0, 0, 31.0), ch=0.42, grain='y')
    t.mirror(arm, 'z')
    # the stretcher, its tenons through the arms and wedged on the outside
    t.bar([(-29.6, 1.5, 2.2), (-27.0, 1.62, 2.42), (0, 1.72, 2.6), (27.0, 1.62, 2.42), (29.6, 1.5, 2.2)], W, at=(0, 15.0, 0), axis='z', ch=0.35)
    for s in (-1, 1):
        t.box((0.78, 1.42, 4.0), W, at=(0, 15.0, s * 31.1), bevel=0.07, grain='z')
        t.box((0.1, 1.5, 0.9), 'wood_fruit', at=(0, 15.0, s * 32.7), bevel=0.02, grain='y')
    # the pegs: slotted for the blade inside, pinned through it, a turned knob outside
    peg = t.lathe([(0.6, 27.0), (0.72, 27.12), (0.74, 28.95), (0.98, 29.05), (1.0, 29.5), (0.7, 29.5), (0.7, 32.55), (1.02, 32.6), (1.06, 32.95), (0.68, 33.35),
                   (0.6, 33.7), (0.88, 34.1), (1.12, 34.7), (1.1, 35.3), (0.85, 35.75), (0.45, 36.0), (0, 36.06)], W, at=(0, yb, 0), axis='z', n=18, sharp=50)
    t.cut(peg, t.box((0.13, 2.2, 2.2), W, at=(0, yb, 28.1), bevel=0))
    pin = t.cyl(0.07, 1.62, 'steel_dark', at=(0, yb, 28.4), axis='x', n=8)
    heads = [t.screw(0.15, 'steel_dark', at=(s * 0.73, yb, 28.4), axis='x', out=s, slot=None, n=10) for s in (-1, 1)]
    for p in [peg, pin] + heads:
        t.mirror(p, 'z')
    # the cord: two turns round the waist of each arm, the four strands between them twisted up on either side of the toggle
    zt, yc = 5.5, 27.7
    for base in (-0.5, 0, 0.5, pi - 0.5, pi, pi + 0.5):
        path = []
        for i in range(81):
            z = -29.45 + 58.9 * i / 80
            rho = 0.24 + 0.33 * exp(-((z - zt) / 1.7) ** 2) + 0.1 * exp(-((abs(z) - 29.45) / 1.1) ** 2)
            ph = base - abs(z - zt) / 6.0 * tau
            path.append((rho * cos(ph), yc + rho * sin(ph), z))
        t.tube(path, 0.12, 'cord', n=6, sharp=100)
    for y in (27.3, 27.7, 28.1):
        loop = t.tube(fillet([(-0.92, y, 29.36), (0.92, y, 29.36), (0.92, y, 31.53), (-0.92, y, 31.53)], 0.36, 3, closed=True), 0.105, 'cord', n=6, closed=True, sharp=100)
        t.mirror(loop, 'z')
    # the toggle, a flat bamboo stick through the cord, its foot resting against the stretcher
    with t.at((0, yc, zt), (0, 0, 0.083)):
        t.bar([(-13.4, 0.36, 0.9), (-12.9, 0.46, 1.12), (0, 0.5, 1.25), (2.2, 0.44, 1.1), (2.8, 0.34, 0.8)], 'bamboo', ch=0.45, grain='y')


@tool('coping')
def coping(t):
    """Coping saw: a hair-thin blade, pinned at each end, strained in a sprung frame of chrome-plated rod; turning the handle draws the
    blade holder through the frame and tensions it. The levers at each end keep the two holders turned the same way."""
    yb = 0.15
    t.plate(teeth(-8.05, 8.05, 0.16, 0.09, lean=0.35) + [(8.35, 0.03), (8.35, 0.3), (-8.35, 0.3), (-8.35, 0.03)], 0.05, 'steel_dark', plane='yz', grain='z')
    for s in (-1, 1):
        t.cyl(0.055, 0.4, 'steel', at=(0, yb, s * 8.13), axis='x', n=8)                                            # the blade's pins
        sp = t.cyl(0.19, 1.9, 'steel', at=(0, yb, s * 8.9), axis='z', n=14, bevel=0.04)                          # the blade holders, slotted
        t.cut(sp, t.box((0.08, 0.6, 1.1), 'steel', at=(0, yb, s * 8.25), bevel=0))
        t.cyl(0.4, 0.72, 'chrome', at=(0, yb, s * 9.25), axis='z', n=16, bevel=0.08)                             # the eye at the end of the rod
        t.bar([(yb + 0.2, 0.42, 0.62), (yb + 0.75, 0.46, 0.56), (yb + 1.25, 0.56, 0.56)], 'chrome', at=(0, 0, s * 9.25), ch=0.6)
        t.cyl(0.33, 0.3, 'chrome', at=(0, yb, s * 8.5), axis='z', n=14, bevel=0.05)                               # the lever's hub
        with t.at((0, yb, s * 8.5), (s * 0.32, 0, 0)):
            t.bar([(0.15, 0.5, 0.12), (1.0, 0.56, 0.12), (1.7, 0.46, 0.12), (1.85, 0.26, 0.1)], 'chrome', ch=0.3)
    t.cyl(0.3, 0.3, 'chrome', at=(0, yb, -9.78), axis='z', n=16, flute=(10, 0.1))                                  # the nut at the toe
    t.tube(fillet([(0, yb + 1.2, -9.25), (0, 12.8, -9.25), (0, 12.8, 9.25), (0, yb + 1.2, 9.25)], 2.4, 6), 0.28, 'chrome', n=12, sharp=80)
    # the handle end: washer, ferrule, turned beech handle with three scored rings
    t.cyl(0.46, 0.14, 'chrome', at=(0, yb, 9.7), axis='z', n=16)
    t.lathe([(0.42, 9.75), (0.5, 9.8), (0.55, 10.4), (0.72, 10.9), (0.8, 11.0), (0.8, 11.45), (0.76, 11.5)], 'chrome', at=(0, yb, 0), axis='z', n=18, sharp=50)
    prof = [(0.74, 11.4), (0.84, 11.7), (0.93, 12.8), (1.04, 14.4), (1.15, 16.4), (1.2, 18.0), (1.21, 18.45)]
    for zc in (18.75, 19.3, 19.85):
        prof += [(1.21, zc - 0.12), (1.13, zc - 0.05), (1.13, zc + 0.05), (1.21, zc + 0.12)]
    prof += [(1.2, 20.4), (1.12, 20.85), (0.88, 21.15), (0.45, 21.3), (0, 21.33)]
    t.lathe(prof, 'wood_beech', at=(0, yb, 0), axis='z', n=20, sharp=50)


@tool('gangsi')
def gangsi(t):
    """Chinese wire saw 钢丝锯: a split strip of bamboo sprung into a bow, its nodes standing on the skin; a twisted, toothed steel wire is
    strung between its ends round two nails, and the ends are bound with hemp cord so they do not split."""
    Rz, Ry, y0 = 13.6, 11.0, -1.25
    P = lambda f: (Rz * cos(f), y0 + Ry * sin(f))
    fe = asin((0.05 - y0) / Ry)                                                         # where the inner face meets the wire
    dense = [P(-0.035 + (pi + 0.07) * i / 400) for i in range(401)]
    S = [0.0]
    for p, q in zip(dense, dense[1:]): S.append(S[-1] + hypot(q[0] - p[0], q[1] - p[1]))
    Ltot = S[-1]

    def at_s(s):
        i = min(399, max(0, int(s / Ltot * 400)))
        while i < 399 and S[i + 1] < s: i += 1
        while i > 0 and S[i] > s: i -= 1
        k = (s - S[i]) / max(1e-9, S[i + 1] - S[i])
        (z0, ya), (z1, yb_) = dense[i], dense[i + 1]
        d = hypot(z1 - z0, yb_ - ya)
        return (z0 + (z1 - z0) * k, ya + (yb_ - ya) * k), ((z1 - z0) / d, (yb_ - ya) / d)
    nodes = [Ltot * f for f in (0.19, 0.5, 0.79)]
    st = sorted(set([Ltot * i / 60 for i in range(61)] + [n + d for n in nodes for d in (-0.6, -0.22, -0.06, 0.0, 0.06, 0.22, 0.6)]))
    st = [s for s in st if 0 <= s <= Ltot]
    def ring(s, k=1.0):
        (z, y), (tz, ty) = at_s(s)
        nz, ny = -ty, tz                                                                # outward, away from the wire
        bump = sum(exp(-((s - n) / 0.1) ** 2) * 0.16 + exp(-((s - n) / 0.45) ** 2) * 0.07 for n in nodes)
        w, h = 0.86 * (1 + bump * 0.4) * k, 0.42 * (1 + bump) * k
        sec = [(-w, -0.01), (w, -0.01), (w, 0.18), (w * 0.72, h * 0.86), (w * 0.3, h), (-w * 0.3, h), (-w * 0.72, h * 0.86), (-w, 0.18)]
        return [(x, y + v * ny, z + v * nz) for (x, v) in sec]
    bow = t.loft([ring(s) for s in st], 'bamboo', sharp=50)
    for nd in nodes:                                                                    # the ring of each node, darker where the sheath fell
        band = t.loft([ring(nd + d, k) for (d, k) in ((-0.1, 1.0), (-0.04, 1.03), (0.04, 1.03), (0.1, 1.0))], 'bamboo_node', sharp=50)
        _uv(band, lambda c: (atan2(c.y - y0, c.z) * 12.3, c.x), (16, 6))
    _uv(bow, lambda c: (atan2(c.y - y0, c.z) * 12.3, c.x), (16, 6))
    # the wire: twisted and raised into teeth; round a nail at each end
    ze = Rz * cos(fe) - 0.1
    n = 220
    t.tube([(0.012 * cos(i * 2.1), 0.05 + 0.012 * sin(i * 2.1), -ze + 2 * ze * i / n) for i in range(n + 1)], [0.042 if i % 2 else 0.026 for i in range(n + 1)],
           'steel_dark', n=4, sharp=100)
    d_att = 0.05 - (y0 + Ry * sin(-0.035))                                              # from the end of the strip up to the wire
    for s in (-1, 1):
        zn = s * (Rz * cos(fe) + 0.18)
        t.cyl(0.07, 2.1, 'steel_dark', at=(0, 0.05, zn), axis='x', n=8)                                           # the nail
        t.screw(0.13, 'steel_dark', at=(1.05, 0.05, zn), axis='x', out=1, slot=None, n=8)
        t.tube([(0.0, 0.05, s * ze), (0.06, 0.13, zn - s * 0.05), (0.09, 0.02, zn + s * 0.06), (0.03, -0.06, zn - s * 0.08), (-0.06, 0.05, s * ze + s * 0.1)], 0.03, 'steel_dark', n=4, sharp=100)
        # the binding: hemp wound tight round the strip above the nail
        s0 = d_att + 0.4 if s > 0 else Ltot - d_att - 0.4
        path = []
        for i in range(9 * 14 + 1):
            ss = s0 + (1 if s > 0 else -1) * 0.165 * i / 14
            (z, y), (tz, ty) = at_s(ss)
            nz, ny = -ty, tz
            a = tau * i / 14
            ca, sa = cos(a), sin(a)
            x = 0.98 * (abs(ca) ** 0.4) * (1 if ca >= 0 else -1)
            v = 0.21 + 0.33 * (abs(sa) ** 0.4) * (1 if sa >= 0 else -1)
            path.append((x, y + v * ny, z + v * nz))
        t.tube(path, 0.085, 'cord', n=4, sharp=100)


# ---------------------------------------------------------------------------------------------- drills
@tool('drill')
def drill(t):
    """Cordless drill-driver with a 38 mm Forstner bit. Tip of the bit at the origin, pointing down; the motor housing above it, the pistol grip
    toward +X with the trigger on its chuck side, the slide-on battery at its foot."""
    with t.bit():
        R = 1.9
        t.lathe([(0, 0), (0.08, 0.12), (0.16, 0.3), (0.2, 0.42), (0.2, 0.6)], 'steel', n=12)                     # the centre point
        sec = [(1.76, 1.08), (1.76, 0.44), (1.83, 0.3), (R, 0.33), (R, 1.08)]
        for k in (0, 1):
            _ring_seg(t, sec, 52 + 180 * k, 180 + 180 * k, 'steel', n=12)                                          # the rim, open in front of each cutter
            with t.at((0, 0, 0), (0, pi * k, 0)):
                t.hexa([(0.16, 0.34, 0), (0.16, 1.05, 0.06), (0.16, 1.05, -0.78), (0.16, 0.62, -0.78),
                        (1.76, 0.34, 0), (1.75, 1.05, 0.06), (1.56, 1.05, -0.78), (1.56, 0.62, -0.78)], 'steel', grain='x', sharp=30)   # a cutter
        out = []
        for k in (0, 1):
            b = 180 * k
            out += [(1.86 * cos(radians(b + a)), 1.86 * sin(radians(b + a))) for a in range(52, 181, 8)] + [(1.86 * cos(radians(b + 180)), 1.86 * sin(radians(b + 180)))]
            out += [(r * cos(radians(b + a)), r * sin(radians(b + a))) for (r, a) in ((0.62, 182), (0.66, 205), (0.9, 226))]
        t.plate(out, 0.3, 'steel', at=(0, 1.2, 0), plane='xz', grain='x')                                          # the body, with the two throats
        t.lathe([(0.8, 1.32), (0.7, 1.6), (0.52, 1.95), (0.5, 2.3), (0.5, 9.4), (0.42, 9.5)], 'steel', n=16)      # the stem and the shank
    # the keyless chuck: steel nose with the three jaws showing, the ribbed sleeve, the rear collar
    t.lathe([(0.8, 8.6), (0.8, 7.62), (0.98, 7.5), (1.32, 7.56), (1.6, 7.95), (1.72, 8.5), (1.72, 8.6)], 'steel', n=28, sharp=40)
    for k in range(3):
        a = radians(90 + 120 * k); e = (cos(a), sin(a)); q = (-sin(a), cos(a))
        P = lambda r, y, w: (e[0] * r + q[0] * w, y, e[1] * r + q[1] * w)
        t.hexa([P(0.5, 7.66, -0.16), P(0.8, 7.66, -0.16), P(0.8, 7.66, 0.16), P(0.5, 7.66, 0.16),
                P(0.66, 8.9, -0.16), P(0.95, 8.9, -0.16), P(0.95, 8.9, 0.16), P(0.66, 8.9, 0.16)], 'steel_dark', bevel=0.03)
    t.lathe([(1.7, 8.55), (1.9, 8.75), (2.02, 9.3), (2.06, 10.6), (2.04, 11.6), (1.96, 12.05), (1.9, 12.15)], 'plastic_black', n=0, smooth=2, flute=(22, 0.055))
    t.lathe([(1.6, 12.1), (1.7, 12.2), (1.7, 12.35), (1.6, 12.4)], 'steel', n=28)
    t.lathe([(1.88, 12.35), (1.98, 12.5), (1.98, 13.0), (1.9, 13.15)], 'plastic_black', n=0, flute=(30, 0.04))
    # the clutch collar: ribbed for the fingers, a smooth band behind with its scale, the arrow on the housing
    t.lathe([(2.3, 13.15), (2.62, 13.3), (2.8, 13.55), (2.82, 14.25), (2.76, 14.35)], 'plastic_black', n=0, flute=(18, 0.07))
    t.lathe([(2.72, 14.3), (2.78, 14.38), (2.78, 14.85), (2.7, 14.95)], 'plastic_black', n=30)
    for i in range(18):
        a = radians(i * 20)
        t.box((0.05, 0.36 if i % 3 == 0 else 0.2, 0.09), 'plastic_white', at=(2.785 * cos(a), 14.6 + (0 if i % 3 == 0 else 0.08), 2.785 * sin(a)), rot=(0, -a, 0), bevel=0)
    t.plate([(-0.25, 0), (0.25, 0), (0, 0.4)], 0.04, 'plastic_white', at=(-2.79, 15.12, 0), rot=(0, pi / 2, 0), plane='xy')
    # the shell: two moulded halves, housing and grip in one sweep, the parting line round the edge
    hw = lambda v: _pl([(13.8, 2.55), (15.0, 2.75), (16.5, 2.9), (18.0, 3.05), (21.0, 3.15), (24.5, 3.12), (25.6, 3.0), (26.3, 2.6)], v)

    def blend(u, a, b, c):
        k1 = _ss(2.3, 4.8, u); k2 = _ss(11.9, 12.7, u)
        return (a * (1 - k1) + b * k1) * (1 - k2) + c * k2
    shell = spline([(-2.55, 13.8), (2.55, 13.8), (2.55, 13.8), (2.75, 15.0), (2.9, 16.5), (3.0, 17.3), (3.4, 17.85), (4.0, 18.2), (5.0, 18.4), (6.6, 18.75), (8.5, 19.3),
                    (10.5, 19.85), (11.8, 20.1), (12.5, 19.95), (13.0, 19.5), (13.2, 19.2), (13.2, 19.2), (13.2, 26.2), (13.2, 26.2), (12.4, 26.0), (11.0, 25.1),
                    (9.0, 24.3), (7.0, 23.75), (5.4, 23.8), (4.2, 24.4), (3.4, 25.1), (3.05, 25.6), (2.7, 26.2), (1.8, 26.6), (0, 26.75), (-1.8, 26.6), (-2.7, 26.2),
                    (-3.0, 25.6), (-3.12, 24.5), (-3.15, 21.0), (-3.05, 18.0), (-2.9, 16.5), (-2.75, 15.0), (-2.55, 13.8)], 3, closed=True)
    TH = lambda u, v: blend(u, 2 * hw(v), 3.9, 5.6)
    RD = lambda u, v: blend(u, hw(v), 1.95, 0.35)
    body = t.carve(shell, TH, 'plastic_red', plane='xy', grid=0.53, grain='y', round=RD)
    t.lathe([(2.6, 13.9), (2.82, 14.0), (2.9, 14.3), (2.92, 15.75), (2.86, 16.0)], 'plastic_red', n=30, sharp=50)  # the nose of the gear case
    for i in range(5):                                                                                              # the vents, through both halves
        y = 22.7 + i * 0.56
        t.cut(body, t.plate([(-2.1, y), (0.9, y), (0.9, y + 0.26), (-2.1, y + 0.26)], 8, 'plastic_red', plane='xy', bevel=0))
    t.lathe([(2.55, 21.9), (2.6, 22.2), (2.6, 25.9), (2.5, 26.2)], 'plastic_black', n=20)                         # the motor behind them
    t.lathe([(2.1, 25.9), (2.3, 26.2), (2.3, 26.6), (2.05, 26.98), (1.2, 27.18), (0, 27.22)], 'plastic_black', n=28, smooth=2)   # rear cap
    for i in range(4):
        t.box((2.2 - abs(i - 1.5) * 0.7, 0.1, 0.16), 'rubber', at=(0, 27.12, -0.55 + i * 0.37), bevel=0.03)         # its vents
    # the rubber overmould over the back and sides of the grip
    back = [p for p in shell if 4.35 < p[0] < 12.95 and p[1] > 21.0 + 0.3 * (p[0] - 4)]
    back = _resample(back, 0.25)
    back = _offset(back, 0.12) if _inside(shell, *_offset(back, 0.12)[len(back) // 2]) is False else _offset(back, -0.12)
    _skin(t, back + spline([(4.35, 22.7), (5.3, 21.6), (7.0, 21.35), (9.0, 21.7), (11.0, 22.4), (12.95, 23.4)], 2), shell, TH, RD, 'rubber', off=0.1, grid=0.5)
    # trigger, forward/reverse button, the gear selector on top
    t.carve(spline([(3.9, 18.9), (3.7, 17.6), (3.8, 16.8), (4.5, 16.85), (5.3, 16.98), (6.0, 16.78), (6.45, 17.3), (6.55, 18.9)], 3, closed=True), 1.5,
            'plastic_black', plane='xy', round=0.55, grid=0.25)
    t.lathe([(0.34, 0), (0.4, 0.1), (0.4, 5.4), (0.34, 5.5)], 'plastic_black', at=(3.3, 19.55, -2.75), axis='z', oval=1.3, n=14)
    t.box((0.4, 2.3, 1.7), 'plastic_black', at=(-3.0, 18.3, 0), bevel=0.14, seg=2)
    t.box((0.4, 0.7, 1.15), 'plastic_black', at=(-3.25, 17.75, 0), bevel=0.12, seg=2)
    for (x, y) in ((-1.6, 16.6), (-1.7, 24.6), (1.6, 23.7), (6.3, 20.2), (10.2, 21.3), (2.0, 16.4)):               # the screws that hold the halves
        z = blend(x, sqrt(max(0.1, hw(y) ** 2 - x * x)), 1.95, 2.8)
        t.screw(0.2, 'steel_dark', at=(x, y, -z + 0.05), axis='z', out=-1, slot=None, n=10)
        t.lathe([(0.32, 0.05), (0.32, -0.02), (0.22, -0.02)], 'plastic_black', at=(x, y, -z), axis='z', n=12)
    # the foot, and the slide-on battery with its catches
    t.box((2.4, 10.0, 7.4), 'plastic_red', at=(13.6, 22.0, 0), bevel=0.7, seg=3)
    t.box((4.8, 9.6, 7.2), 'plastic_black', at=(17.15, 22.0, 0), bevel=0.75, seg=3)
    t.box((0.3, 9.7, 7.3), 'plastic_black', at=(14.95, 22.0, 0), bevel=0.12, seg=1)
    for s in (-1, 1):
        t.box((1.2, 1.8, 0.3), 'plastic_black', at=(15.7, 18.4, s * 3.62), bevel=0.1, seg=2)                         # release catches
        for i in range(3):
            t.box((0.9, 0.08, 0.1), 'plastic_black', at=(15.7, 17.85 + i * 0.5, s * 3.79), bevel=0.02)
        for i in range(7):
            t.box((2.8, 0.22, 0.12), 'plastic_black', at=(17.6, 22.8 + i * 0.5, s * 3.6), rot=(0, 0, -0.5), bevel=0.04)   # grip ribs on the pack
    t.box((0.12, 1.4, 0.5), 'plastic_white', at=(16.0, 26.82, 0), bevel=0.04)                                         # charge gauge
    for i in range(3):
        t.box((0.1, 0.2, 0.2), 'paint_green', at=(17.0 + i * 0.45, 26.81, 0), bevel=0.03)


@tool('brace')
def brace(t):
    """Brace and bit: a ratchet brace with an alligator-jaw chuck and a 10 mm auger bit. Tip at the origin, pointing down; the sweep toward +X."""
    with t.bit():
        prof = [(0, 0)]
        for i in range(6):                                                                                           # the lead screw
            y = 0.06 + i * 0.1; r = min(0.17, 0.035 + y * 0.26)
            prof += [(r, y), (r * 0.55, y + 0.05)]
        t.lathe(prof + [(0.15, 0.72)], 'steel', n=10, sharp=60)
        for k in (0, 1):
            with t.at((0, 0, 0), (0, pi * k, 0)):
                t.hexa([(0.43, 0.52, -0.012), (0.485, 0.52, -0.012), (0.485, 0.52, 0.012), (0.43, 0.52, 0.012),
                        (0.4, 0.98, -0.12), (0.485, 0.98, -0.12), (0.485, 0.98, 0.12), (0.4, 0.98, 0.12)], 'steel', sharp=30)   # spur
                t.hexa([(0.12, 0.74, 0), (0.12, 1.05, 0.05), (0.12, 1.05, -0.22), (0.12, 0.86, -0.22),
                        (0.44, 0.74, 0), (0.44, 1.05, 0.05), (0.41, 1.05, -0.22), (0.41, 0.86, -0.22)], 'steel', sharp=30)    # cutting lip
        n = 36
        t.bar([(0.95 + 6.0 * i / n, 1.0, 0.24, 0, 0) for i in range(n + 1)], 'steel', twist=2.2, ch=1.0)            # the twist
        t.lathe([(0.12, 0.95), (0.13, 6.95)], 'steel', n=8)
        t.lathe([(0.2, 6.85), (0.3, 7.25), (0.3, 9.7)], 'steel', n=14)                                               # the shank
        t.bar([(9.6, 0.42, 0.42), (11.4, 0.26, 0.26)], 'steel')                                                      # its tapered square tang
    # the chuck: nickel-plated shell, knurled, with the jaws in its mouth
    t.lathe([(0.5, 9.4), (0.5, 8.55), (0.62, 8.45), (0.84, 8.6), (1.12, 9.2), (1.28, 10.0), (1.3, 10.1)], 'chrome', n=24, sharp=40)
    for k in (0, 1):
        a = radians(90 + 180 * k); e = (cos(a), sin(a)); q = (-sin(a), cos(a))
        P = lambda r, y, w: (e[0] * r + q[0] * w, y, e[1] * r + q[1] * w)
        t.hexa([P(0.3, 8.62, -0.18), P(0.48, 8.62, -0.18), P(0.48, 8.62, 0.18), P(0.3, 8.62, 0.18),
                P(0.3, 9.9, -0.18), P(0.6, 9.9, -0.18), P(0.6, 9.9, 0.18), P(0.3, 9.9, 0.18)], 'steel_dark', bevel=0.03)
    t.lathe([(1.3, 10.05), (1.34, 10.2), (1.34, 12.0), (1.3, 12.15)], 'chrome', n=0, flute=(30, 0.045))
    t.lathe([(1.3, 12.1), (1.2, 12.35), (0.95, 12.55), (0.92, 12.9)], 'chrome', n=24)
    # the ratchet: toothed wheel, the box that holds the pawls, the cam ring that sets the direction
    t.lathe([(1.02, 12.9), (1.02, 13.35)], 'steel', n=0, flute=(12, 0.22))
    t.box((2.2, 1.7, 1.8), 'chrome', at=(0, 14.2, 0), bevel=0.35, seg=2)
    for s in (-1, 1):
        t.box((0.26, 1.1, 0.7), 'steel_dark', at=(s * 1.13, 14.05, 0), bevel=0.08)
        t.screw(0.17, 'steel_dark', at=(0, 14.5, s * 0.9), axis='z', out=s, slot=30)
    t.lathe([(1.04, 15.05), (1.08, 15.15), (1.08, 15.6), (1.04, 15.7)], 'chrome', n=0, flute=(24, 0.05))
    # the crank: round steel rod, and the sweep handle that turns on it
    X = 7.8
    t.tube(fillet([(0, 14.8, 0), (0, 16.6, 0), (X, 16.6, 0), (X, 29.0, 0), (0, 29.0, 0), (0, 30.8, 0)], 1.7, 6), 0.46, 'chrome', n=12, sharp=80)
    for y in (18.55, 27.05):
        t.cyl(0.66, 0.4, 'chrome', at=(X, y, 0), n=16, bevel=0.08)
    t.lathe([(0.62, 18.72), (0.95, 18.87), (1.28, 19.7), (1.46, 21.2), (1.5, 22.8), (1.44, 24.4), (1.24, 25.8), (0.92, 26.7), (0.62, 26.88)], 'wood_rose', at=(X, 0, 0), n=22, smooth=2)
    # the head on its quill
    t.lathe([(0.5, 29.9), (0.66, 30.0), (0.72, 30.6), (0.98, 30.85), (1.46, 31.02), (1.5, 31.3)], 'chrome', n=22, sharp=45)
    t.lathe([(1.4, 31.26), (1.5, 31.26), (1.5, 31.38), (1.4, 31.38)], 'steel_dark', n=22)
    t.lathe([(1.42, 31.35), (2.2, 31.43), (2.65, 31.68), (2.8, 32.1), (2.76, 32.55), (2.5, 33.05), (1.8, 33.5), (0.85, 33.72), (0, 33.77)], 'wood_rose', n=30, smooth=2)


# hō wood where the palms have spun it for years: darker, closer, a little glossy (the light shade is the edge of that)
lib.MATS['wood_palm'] = dict(c=0x9c8670, m=0, r=0.4, col='beech_c', nor='wood_n', ns=0.3, tile=(14, 7), end=0x8e7458)
lib.MATS['wood_palm_md'] = dict(c=0xbea88e, m=0, r=0.5, col='beech_c', nor='wood_n', ns=0.35, tile=(14, 7), end=0xa88c6c)
lib.MATS['wood_palm_lt'] = dict(c=0xe4d4bc, m=0, r=0.6, col='beech_c', nor='wood_n', ns=0.4, tile=(14, 7), end=0xc0a582)
for _n in ('wood_palm', 'wood_palm_md', 'wood_palm_lt'):
    lib.MATS[_n + '_end'] = dict(c=lib.MATS[_n]['end'], m=0, r=0.6, col='end_c', nor='wood_n', ns=0.4, tile=(11, 11))


def _turn(t, rings, mats, pick, caps=(None, None), sharp=38):
    """Skin rings about Y (all the same count, going round the same way) with each face's material chosen by pick(band, i), an index into mats.
    caps: the material index for a cap on the first and last ring, or None to leave it open. UVs wrap round Y as lathe()'s do."""
    import bmesh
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
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return t._finish(bm, mats[0], (0, 0, 0), (0, 0, 0), 'y', 'cyl', sharp, 'y', more=tuple(mats[1:]))


@tool('kiri')
def kiri(t):
    """Kiri 錐 (yotsume-giri), long in use: a four-sided bit forged square and tapering to a point, its last few centimetres ground bright, the rest
    still in its black scale; a neat iron ferrule; a long handle of hō (magnolia) shaped by hand, a slight swell low down, faintly faceted from the plane,
    the upper third darkened and polished by the palms that spin it, the top domed and worn smooth."""
    from mathutils import noise
    t.wear = dict(rust=0.45, grime=0.6)
    nz = lambda a, b, c: noise.noise(lib.Vector((a, b, c)))
    W = 0.15 * 2 ** 0.5                                                                # the square whose corners turn at radius 0.15
    wf = lambda y: 0.012 + (0.075 - 0.012) * y / 0.35 if y < 0.35 else min(W, 0.075 + (W - 0.075) * ((y - 0.35) / 4.3) ** 0.8)   # the point, then the long taper
    GB = (2.25, 2.55, 2.35, 2.7)                                                       # where the grinding stops on each of the four corners, unevenly

    def sq(ys):                                                                        # a square ring, each corner at its own height
        return [(sx * wf(y) / 2, y, sz * wf(y) / 2) for y, (sx, sz) in zip(ys, ((1, 1), (-1, 1), (-1, -1), (1, -1)))]
    with t.bit():
        ground = [sq((y, y, y, y)) for y in (0.0, 0.12, 0.35, 0.9, 1.6)] + [sq(tuple(g * f + 1.6 * (1 - f) for g in GB)) for f in (0.5, 1.0)]
        t.loft(ground, 'steel', grain='y', sharp=30)                                                                    # ground bright to the point
        dark = [sq(GB)] + [sq((y, y, y, y)) for y in (3.2, 4.0, 4.65, 5.4, 6.0)]
        t.loft(dark, 'steel_dark', grain='y', sharp=30)                                                                 # still in its black scale above
    # the ferrule: a short iron ring, its rim rubbed bright where it meets the work
    fr = [(0.33, 5.05), (0.43, 5.07), (0.485, 5.13), (0.5, 5.22), (0.5, 5.8), (0.49, 5.86), (0.46, 5.9)]
    t.lathe([(0.12, 5.05), (0.33, 5.05)], 'steel_dark', n=20)
    t.lathe(fr, 'steel_dark', n=20, sharp=50)
    t.lathe([(0.335, 5.045), (0.435, 5.065), (0.488, 5.128), (0.503, 5.2)], 'steel', n=20, sharp=50)
    # the handle: rings of 24 points, every other one a little in, so that it shows the faint flats of the plane that rounded it
    N = 24
    prof = [(0.47, 5.85), (0.5, 6.4), (0.545, 7.6), (0.585, 9.4), (0.6, 11.0), (0.595, 12.8), (0.575, 15.0), (0.555, 18.0), (0.548, 21.0), (0.552, 24.0),
            (0.56, 27.0), (0.565, 30.0), (0.565, 33.0), (0.56, 34.6), (0.545, 35.1)]
    pp = spline(prof, 8)

    def rad(y):                                                                        # the profile's radius at height y
        for (r0, y0), (r1, y1) in zip(pp, pp[1:]):
            if y <= y1: return r0 + (r1 - r0) * (y - y0) / ((y1 - y0) or 1)
        return pp[-1][0]
    Y0, Y1 = pp[0][1], pp[-1][1]
    # the palms' wear comes down the handle in three shades, each edge a wavy line round it, not a ruled one
    bnd = [lambda a, c=c, s_=s_: c + 1.1 * nz(cos(a) * 1.4, sin(a) * 1.4, s_) + 0.45 * nz(cos(a) * 3.1, sin(a) * 3.1, s_ + 5.0)
           for (c, s_) in ((21.0, 1.0), (24.0, 2.5), (26.8, 4.0))]
    lines = [lambda a: Y0] + bnd + [lambda a: Y1]

    def ring(f):                                                                       # f: which zone, and how far through it
        z = min(int(f), 3); k = f - z
        out = []
        for i in range(N):
            a = tau * i / N
            y = lines[z](a) + (lines[z + 1](a) - lines[z](a)) * k
            kk = 1 - (0.004 + 0.005 * (0.5 + 0.5 * sin(i * 2.3 + 0.4))) * (i % 2)       # every other point a little in: the faint flats of the plane
            r = rad(y) * kk * (1 + 0.012 * nz(cos(a) * 1.3, y * 0.35, sin(a) * 1.3))     # shaped by hand, so not truly round
            out.append((r * cos(a), y, r * sin(a)))
        return out
    steps = (34, 7, 7, 19)
    fs, zone = [], []
    for z, n_ in enumerate(steps):
        for j in range(n_):
            fs.append(z + j / n_); zone.append(z)
    fs.append(4.0)
    rings = [ring(f) for f in fs]
    h = _turn(t, rings, ('wood_pale', 'wood_palm_lt', 'wood_palm_md', 'wood_palm'), lambda b, i: zone[b], caps=(0, None), sharp=38)
    t.dent(h, 6, 0.3, 0.02, seed=5, where=lambda x, y, z: 7 < y < 30)
    # the top: domed, worn smooth by the palms; the end grain shows in the middle
    r0 = pp[-1][0]
    top = [(r0, Y1), (r0 * 0.985, 35.25), (r0 * 0.93, 35.42), (r0 * 0.78, 35.56), (r0 * 0.5, 35.64), (0, 35.67)]
    t.lathe([(r0 * 0.99, Y1 - 0.02)] + top[1:], 'wood_palm', n=N, smooth=2, sharp=70)


@tool('wuzuan')
def wuzuan(t):
    """Chinese pump drill 舞钻: pressing the crossbar down unwinds the cord from the top of the shaft and spins it; the heavy flywheel carries
    it on and winds the cord up again. A spear-pointed bit in an iron ferrule at the foot of the shaft."""
    with t.bit():
        t.bar([(0, 0.02, 0.02), (0.14, 0.12, 0.05), (0.9, 0.6, 0.1), (1.12, 0.52, 0.11), (1.5, 0.24, 0.16), (1.7, 0.26, 0.26)], 'steel', ch=1.0, sharp=30)
        t.lathe([(0.13, 1.6), (0.15, 1.75), (0.17, 4.6)], 'steel_dark', n=10)
    t.lathe([(0.3, 3.4), (0.4, 3.45), (0.52, 3.8), (0.6, 4.9), (0.62, 5.3)], 'steel_dark', n=18, sharp=50)            # ferrule
    t.lathe([(0.6, 5.2), (0.62, 6.0), (0.6, 14.0), (0.55, 26.0), (0.53, 33.6), (0.6, 34.2), (0.6, 34.9), (0.42, 35.45), (0, 35.55)], 'wood_rose', n=16, smooth=2)
    t.lathe([(0.6, 5.9), (1.1, 5.95), (1.25, 6.4), (3.8, 6.55), (4.4, 6.75), (4.55, 7.4), (4.4, 8.1), (3.8, 8.35), (1.3, 8.5), (1.05, 9.2), (0.6, 9.3)],
            'wood_fruit', n=36, smooth=2, sharp=60)                                                                      # the flywheel
    t.lathe([(0.62, 34.1), (0.7, 34.15), (0.7, 34.35), (0.62, 34.4)], 'cord', n=14)
    xs = [-11, -10, -8, -5, -2, 0, 2, 5, 8, 10, 11]
    rs = [0.55, 0.6, 0.72, 0.92, 1.12, 1.18, 1.12, 0.92, 0.72, 0.6, 0.55]
    bar = t.sweep([(x, 20.0, 0) for x in xs], rs, 'wood_rose', squash=0.74, n=16)
    t.cut(bar, t.cyl(0.8, 3, 'wood_rose', at=(0, 20.0, 0), n=16))
    for s in (-1, 1):
        t.cut(bar, t.cyl(0.15, 3, 'wood_rose', at=(s * 10.2, 20.0, 0), n=8))
        t.ball(0.24, 'cord', at=(s * 10.2, 19.35, 0), n=8)
        t.tube([(s * 10.2, 19.45, 0), (s * 10.2, 20.85, 0), (s * 0.6, 34.6, 0)], 0.1, 'cord', n=6, sharp=100)
    t.tube([(-0.6, 34.6, 0), (0.6, 34.6, 0)], 0.1, 'cord', n=6)
