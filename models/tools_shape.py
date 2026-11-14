# Kerf · tool models: the tools that shape and hold: sanding block, kanna, Chinese plane, spokeshaves, mallets, hammers, drawknife, F-clamp.
# Planes and the block: origin under the middle of the sole, length along X. Hammers and mallets: head and handle where the old models had them,
# the handle running toward +Z.
from math import radians, pi, sin, cos, tan, tau, hypot
from mathutils import Vector, noise
from lib import tool, arc, spline, fillet, teeth
import lib

lib.MATS['bamboo_skin'] = dict(c=0xc8ad6a, m=0, r=0.38, col='bamboo_c', tile=(16, 6))                       # the glossy outer skin of the culm
lib.MATS.setdefault('burn', dict(c=0x2a1c12, m=0, r=0.8))                                                      # a maker's mark burned into wood
lib.MATS['cork_fine'] = dict(lib.MATS['cork'], tile=(3.6, 3.6), ns=1.2)                                       # cork granules at their true size


# ---------------------------------------------------------------------------------------------- helpers of this file
def warp(t, ob, fn, sharp=38):
    """Move every point of a piece through fn(x, y, z) -> (x, y, z), measured in the frame you are in (a blade that tapers in thickness)."""
    M = t._stack[-1]; inv = M.inverted(); me = ob.data
    for v in me.vertices:
        v.co = M @ Vector(fn(*(inv @ v.co)))
    me.update(); me.set_sharp_from_angle(angle=radians(sharp))
    return ob


def wobble(ob, amp, scale=0.6, seed=0.0):
    """Push a piece's points about a little with smooth noise: worn, hand-made, not machined."""
    me = ob.data; off = Vector((seed * 13.1, seed * 7.7, seed * 3.3))
    for v in me.vertices:
        v.co += noise.noise_vector(v.co * scale + off) * amp
    me.update()
    return ob


def rrect(w, h, r, k=3):
    """A rounded rectangle w × h with corner radius r, 4·(k+1) points round, centred on 0. Small r reads as a chamfer, r = h/2 as a stadium."""
    r = max(1e-3, min(r, w / 2 - 2e-4, h / 2 - 2e-4))
    out = []
    for q, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for i in range(k + 1):
            a = radians(90 * q + 90 * i / k)
            out.append((sx * (w / 2 - r) + r * cos(a), sy * (h / 2 - r) + r * sin(a)))
    return out


def sloft(t, st, mat, axis='z', k=3, **kw):
    """Loft rounded-rectangle sections along an axis. st: (pos, w, h, r[, cu, cv]) — for axis 'z' w runs along X and h along Y,
    for 'x' w along Z and h along Y, for 'y' w along X and h along Z; cu, cv shift the section the same two ways."""
    rings = []
    for s in st:
        pos, w, h, r = s[:4]; cu = s[4] if len(s) > 4 else 0.0; cv = s[5] if len(s) > 5 else 0.0
        ring = []
        for (u, v) in rrect(w, h, r, k):
            if axis == 'z': ring.append((cu + u, cv + v, pos))
            elif axis == 'x': ring.append((pos, cv + v, cu + u))
            else: ring.append((cu + u, pos, cv + v))
        rings.append(ring)
    return t.loft(rings, mat, **kw)


def sweep_s(t, ctrl, mat, k=5, n=12, up=(0, 1, 0), **kw):
    """A smooth sweep through control points (x, y, z, r, squash): the path, the radius and the squash all flow through them."""
    path = spline([c[:3] for c in ctrl], k)
    rs = spline([(i, c[3], c[4]) for i, c in enumerate(ctrl)], k)
    return t.sweep(path, [q[1] for q in rs], mat, n=n, squash=[q[2] for q in rs], up=up, **kw)


def bedframe(mx, rz):
    """(lx, ly) in the frame of an iron bedded with its edge at (mx, 0) and turned rz about Z → (x, y) of the tool."""
    return lambda lx, ly: (mx + lx * cos(rz) - ly * sin(rz), lx * sin(rz) + ly * cos(rz))


def throat_cut(t, body, mx, rz, top, hw, gap=0.25, esc=72.0):
    """Cut the throat out of a wooden plane: from the mouth (gap in front of the edge) up the escapement at esc degrees to the top,
    and back along the face of the iron. hw: half its width across the body."""
    fr = bedframe(mx, rz); top += 1.0
    pts = [(mx + gap, -0.6), (mx + gap, 0.0), (mx + gap + top / tan(radians(esc)), top), fr(0, top / cos(rz)), (mx, 0.0), (mx, -0.6)]
    t.cut(body, t.plate(pts, 2 * hw, 'wood_oak', plane='xy'))


def bed_cut(t, body, mx, rz, lo, hw, y0=-1.5, y1=13.0, up=0.03):
    """Cut the bed and the side grooves an iron sits in: a slab from the iron's face down to lo(ly) below it, hw(ly) to each side."""
    with t.at((mx, 0, 0), (0, 0, rz)):
        c = t.hexa([(-lo(y0), y0, -hw(y0)), (up, y0, -hw(y0)), (up, y0, hw(y0)), (-lo(y0), y0, hw(y0)),
                    (-lo(y1), y1, -hw(y1)), (up, y1, -hw(y1)), (up, y1, hw(y1)), (-lo(y1), y1, hw(y1))], 'wood_oak')
    t.cut(body, c)


def iron(t, outline, T, bev, y1, hw, dark='steel_dark', bright='steel', holes=(), bevel=0.02):
    """A plane iron in its bed frame (+Y up the iron, Z across): the face the chip runs up lies on x = 0 and the iron's thickness T(ly)
    below it, the cutting bevel ground on the lower face at bev degrees. outline: (z, y) of the forged part from ly = y1 up; below y1 the
    honed part is bright."""
    ob = t.plate(outline, 1.0, dark, plane='yz', holes=holes, bevel=bevel, grain='y')
    warp(t, ob, lambda x, y, z: ((x - 0.5) * T(y), y, z))
    k = tan(radians(bev)); bv = 0.0
    for _ in range(20): bv = (T(bv) - 0.02) / k
    lo = lambda y: min(T(y), 0.02 + y * k)
    ys = [0.0, bv, y1] if bv < y1 - 0.02 else [0.0, y1]
    t.loft([[(-lo(y), y, -hw(y)), (0, y, -hw(y)), (0, y, hw(y)), (-lo(y), y, hw(y))] for y in ys], bright, grain='y', sharp=30)
    return ob


# ---------------------------------------------------------------------------------------------- the sanding block
@tool('block')
def block(t):
    """Cork sanding block, 110 × 66 × 34 mm, old: agglomerated cork, its corners chipped, its top worn hollow by the thumb; a used sheet of
    garnet paper wrapped under it and up both long sides, folded over on to the top and lifting there, torn ragged at one end, creased, and
    rubbed pale and dusty along the edges that do the work. Origin under the middle of the sole, length along X."""
    t.wear = dict(rust=0.0, grime=0.55)
    y0, y1, hz, R = 0.06, 3.46, 3.3, 0.45
    H = y1 - y0
    # the cork: a rounded block, its points close where it is seen (the top, the ends, the sides above the paper) and sparse under the paper
    def section(w, h, r, k=4):
        pts = []
        for q, (sz, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
            pts += [(sz * (w / 2 - r) + r * cos(radians(90 * q + 90 * i / k)), sy * (h / 2 - r) + r * sin(radians(90 * q + 90 * i / k))) for i in range(k + 1)]
            nxt = [(-(w / 2 - r), h / 2), (-w / 2, -(h / 2 - r)), (w / 2 - r, -h / 2), (w / 2, h / 2 - r)][q]
            n_ = (11, 4, 2, 4)[q]                               # top, left side, bottom, right side
            pts += [(pts[-1][0] + (nxt[0] - pts[-1][0]) * j / (n_ + 1), pts[-1][1] + (nxt[1] - pts[-1][1]) * j / (n_ + 1)) for j in range(1, n_ + 1)]
        return pts
    xs = [(-5.5, 0.34), (-5.47, 0.2), (-5.4, 0.1), (-5.28, 0.03), (-5.12, 0)] + [(-5.12 + 10.24 * i / 21, 0) for i in range(1, 21)] + [(5.12, 0), (5.28, 0.03), (5.4, 0.1), (5.47, 0.2), (5.5, 0.34)]
    rings = []
    for x, i in xs:
        rings.append([(x, y0 + H / 2 + v, u) for (u, v) in section(6.6 - 2 * i, H - 2 * i, max(0.08, R - i))])
    cork = t.loft(rings, 'cork_fine', grain='x', sharp=50)
    chips = (((5.7, 3.62, 3.45), (1.7, 1.2, 1.4), (0.5, 0.7, 0.3)), ((-5.65, 3.6, -3.1), (1.3, 1.0, 1.5), (0.3, -0.5, 0.8)),
             ((1.9, 3.62, -3.45), (1.5, 0.7, 0.8), (0.2, 0.15, 0.9)), ((-5.62, 0.0, 3.4), (0.9, 0.9, 0.9), (0.8, 0.3, 0.4)),
             ((5.66, 1.6, -3.4), (0.7, 1.1, 0.6), (0.4, 0.9, 0.2)))
    for (c, sz, rot) in chips:
        t.cut(cork, t.box(sz, 'cork_fine', at=c, rot=rot, bevel=0))          # chips knocked out of its corners and edges
    cork.data.materials[0] = lib.material('cork_old')                        # the outside darkened by years of hands and dust ...
    refine(cork, 0.5, lambda x, y, z: abs(x) > 5.0 or (abs(x - 1.9) < 1.0 and z < -2.6))   # the ends and the chips' faces were single big faces
    press(cork, (0.9, y1 + 0.02, 0.9), 2.6, 0.11, n=(0, 1, 0))            # the top worn into a shallow hollow where the thumb and fingers bear
    press(cork, (-2.4, y1 + 0.02, -1.0), 1.8, 0.05, n=(0, 1, 0))
    t.dent(cork, 26, 0.22, 0.05, seed=21, where=lambda x, y, z: y > 1.5 or abs(x) > 5.0)             # granules plucked out
    t.rough(cork, 0.03, 0.32, seed=5.0)
    wobble(cork, 0.02, 0.9, 2.0)
    def broken(c):                                              # ... the chips' faces fresh and pale
        for (cc, sz, rot) in chips:
            q = lib.xform(cc, rot).inverted() @ c
            if all(abs(q[i]) < sz[i] / 2 + 0.08 for i in range(3)): return True
        return False
    paint(cork, 'cork_fine', lambda c, n, m: broken(c))
    # the granules: flecks of dark bark and of pale cork scattered over every face that is seen
    seen = lambda c, n: c.y > 1.3 or abs(c.x) > 4.9
    flecks(t, cork, 'cork_speck', 560, 0.05, seen, 31)
    flecks(t, cork, 'cork_pale', 260, 0.055, seen, 32)
    # the paper: one closed thin shell lofted along X. Each section is its middle line round the block, offset to both faces
    th, d = 0.04, 0.045
    xa, xb = -4.45, 5.28
    xr = [xa + (xb - xa) * i / 18 for i in range(19)]

    def mid(x):                                                 # the middle line at x: points (z, y) and what each is: lip, fold, side, bottom
        lipL = 1.0 + 0.35 * nz((x, 0.3, 0), 2.5) + 0.06 * nz((x, 7.0, 0), 0.35)
        lipR = 1.05 + 0.3 * nz((x, 1.3, 0), 2.5) + 0.06 * nz((x, 9.0, 0), 0.35)
        upL = 0.05 + 0.4 * max(0.0, (x - 2.0) / 3.3) ** 1.5 + 0.08 * max(0.0, nz((x, 4.0, 0), 1.5))
        upR = 0.04 + 0.32 * max(0.0, (-1.5 - x) / 2.95) ** 1.5 + 0.06 * max(0.0, nz((x, 5.0, 0), 1.5))
        wb = lambda x, s: 1.0 + 0.32 * nz((x, s, 0.0), 1.3) + 0.06 * nz((x, s, 4.0), 0.3)     # where the rubbed band along the bottom ends
        bulge = lambda y, s: 0.03 * max(0.0, nz((x, y, s), 1.6)) * sin(pi * min(1.0, max(0.0, (y - y0 - R) / (H - 2 * R))))
        P = [((-(hz - R) + lipL * f, y1 + d + upL * f * f), 'lip') for f in (1.0, 0.72, 0.45, 0.2)]
        P += [((-(hz - R) + (R + d) * cos(radians(a)), y1 - R + (R + d) * sin(radians(a))), 'fold') for a in (90, 120, 150)]
        P += [((-(hz + d) - bulge(y, 1.0), y), k) for y, k in ((y1 - R, 'side'), (2.25, 'side'), (1.6, 'side'), (wb(x, 1.0), 'low'), (0.68, 'low'), (y0 + R, 'low'))]
        P += [((-(hz - R) + (R + d) * cos(radians(a)), y0 + R + (R + d) * sin(radians(a))), 'edge') for a in (210, 240)]
        P += [((-(hz - R) + 2 * (hz - R) * j / 2, y0 - d), 'bottom') for j in range(3)]
        P += [(((hz - R) + (R + d) * cos(radians(a)), y0 + R + (R + d) * sin(radians(a))), 'edge') for a in (300, 330)]
        P += [(((hz + d) + bulge(y, 2.0), y), k) for y, k in ((y0 + R, 'low'), (0.68, 'low'), (wb(x, 2.0), 'side'), (1.6, 'side'), (2.25, 'side'), (y1 - R, 'side'))]
        P += [(((hz - R) + (R + d) * cos(radians(a)), y1 - R + (R + d) * sin(radians(a))), 'fold') for a in (30, 60, 90)]
        P += [((hz - R - lipR * f, y1 + d + upR * f * f), 'lip') for f in (0.2, 0.45, 0.72, 1.0)]
        return P
    creases = [((-4.45, 0.9), (-3.5, 3.3), 0.06), ((4.6, 13.6), (5.28, 12.2), 0.05), ((-1.0, 0.4), (0.4, 1.9), 0.035), ((3.0, 12.5), (4.4, 14.0), 0.04)]   # (x, s) to (x, s), height

    def crease(x, s_):
        h = 0.0
        for (a, b, hh) in creases:
            A, B, Q = Vector(a), Vector(b), Vector((x, s_)); AB = B - A
            f = max(0.0, min(1.0, (Q - A).dot(AB) / AB.length_squared)); dd = (Q - A - AB * f).length
            h += hh * max(0.0, 1 - dd / 0.3)
        return h
    rings = []
    for j, x in enumerate(xr):
        P = mid(x); pts = [Vector(p) for p, _ in P]; m = len(pts)
        sl = [0.0]
        for i in range(1, m): sl.append(sl[-1] + (pts[i] - pts[i - 1]).length)
        N = []
        for i in range(m):
            tg = (pts[min(i + 1, m - 1)] - pts[max(i - 1, 0)]).normalized(); N.append(Vector((tg.y, -tg.x)))
        pts = [p + n * crease(x, s_) for p, n, s_ in zip(pts, N, sl)]
        tear = (lambda i: 0.16 * nz((i * 0.9, 3.0, j), 1.0) + 0.06 * nz((i * 3.1, 5.0, j), 1.0) - 0.08) if j == 0 else \
               (lambda i: 0.03 * nz((i * 1.7, 8.0, j), 1.0)) if j == len(xr) - 1 else (lambda i: 0.0)
        side = [(x + tear(i), p.y + n.y * th / 2, p.x + n.x * th / 2) for i, (p, n) in enumerate(zip(pts, N))]
        side += [(x + tear(i), p.y - n.y * th / 2, p.x - n.x * th / 2) for i, (p, n) in reversed(list(enumerate(zip(pts, N))))]
        rings.append(side)
    kinds = [k for _, k in mid(0.0)]
    paper = t.loft(rings, 'sandpaper_garnet', grain='z', sharp=50)
    me = paper.data; m = len(kinds)
    for nm in ('sandpaper_worn', 'sandpaper_back'): me.materials.append(lib.material(nm))
    for p in me.polygons:                                       # which face is the grit, which the paper's back, which a torn edge
        i = p.index % (2 * m) if p.index < (len(xr) - 1) * 2 * m else -1
        if i < 0 or i in (m - 1, 2 * m - 1): p.material_index = 2
        elif i >= m: p.material_index = 2
        elif kinds[i] in ('edge', 'bottom', 'low'):
            p.material_index = 1                                # rubbed pale on the sole and the arrises that do the work


# ---------------------------------------------------------------------------------------------- the planes
# the kanna is in tools_core.py


@tool('baozi')
def baozi(t):
    """Chinese plane (刨子), hongmu body 300 × 64 × 46 mm, a flat iron at 45° held by a wooden wedge, a cross handle through the body
    behind it. Origin under the middle of the sole, length along X."""
    W, H = 6.4, 4.6
    mx, rz = 3.0, radians(45)
    side = spline([(-15, 0), (-15, 0), (15, 0), (15, 0), (15.0, 2.9), (14.3, 3.5), (11.5, 4.3), (9, 4.6), (-8.5, 4.6), (-11.5, 4.35), (-14.4, 3.7), (-15, 3.1)], 3, closed=True)
    body = t.plate(side, W, 'wood_rose', plane='xy', bevel=0.32, seg=2, grain='x')
    T = lambda y: 0.36 - 0.08 * y / 12.5
    hw = lambda y: 2.1 - 0.15 * y / 12.5
    throat_cut(t, body, mx, rz, H, 2.15, gap=0.22, esc=80)
    bed_cut(t, body, mx, rz, lambda y: T(y) + 0.01, lambda y: hw(y) + 0.03)
    with t.at((mx, 0, 0), (0, 0, rz)):
        y1 = 1.1
        out = spline([(-hw(y1), y1), (-hw(y1), y1), (hw(y1), y1), (hw(y1), y1), (hw(11.6), 11.6), (1.6, 12.4), (0.9, 12.55), (-0.9, 12.55), (-1.6, 12.4), (-hw(11.6), 11.6)], 3, closed=True)
        iron(t, out, T, 25, y1, hw, holes=[arc(0, 10.7, 0.42, 0, 360, 12)[:-1]], bevel=0.02)
        tw = lambda y: 0.14 + (y - 1.6) * 0.085                                                              # the wedge, thin at the mouth
        wedge = t.plate(spline([(-2.05, 1.6), (-2.05, 1.6), (2.05, 1.6), (2.05, 1.6), (2.05, 6.9), (1.3, 7.6), (1.0, 8.2), (1.0, 9.2), (0.6, 9.75), (-0.6, 9.75), (-1.0, 9.2),
                                (-1.0, 8.2), (-1.3, 7.6), (-2.05, 6.9)], 3, closed=True), 1.0, 'wood_rose', plane='yz', bevel=0.06, grain='y')
        warp(t, wedge, lambda x, y, z: ((x + 0.5) * tw(y), y, z))
        wobble(wedge, 0.02, 1.0, 4.0)
    # the cross handle: a flattened oval, standing taller than wide, worn thinner where the hands go, rounded at the ends
    zs = [-11.2, -10.5, -9.0, -6.5, -4.0, -3.2, 0, 3.2, 4.0, 6.5, 9.0, 10.5, 11.2]
    rr_ = [0.5, 0.82, 0.9, 0.86, 0.98, 1.0, 1.0, 1.0, 0.98, 0.86, 0.9, 0.82, 0.5]
    wobble(t.sweep([(-3.6, 3.0 + 0.004 * z * z, z) for z in zs], rr_, 'wood_rose', n=14, squash=0.62, up=(1, 0, 0), grain='z'), 0.02, 0.8, 6.0)


# ---------------------------------------------------------------------------------------------- spokeshaves
@tool('shave')
def shave(t):
    """Metal spokeshave, Stanley 151 pattern, 260 mm: a japanned casting with gull-wing handles, ground sole, iron under a cap held by a
    thumbscrew, two knurled brass nuts to set it. Sole on y = 0, handles along Z."""
    rz = radians(45); fr = bedframe(0.0, rz); T = 0.16
    rear = spline([(-1.9, 0.05), (-1.9, 0.05), (-0.276, 0.05), (-0.276, 0.05), fr(-T, 3.6), fr(-T, 3.6), fr(-0.8, 3.65), (-2.95, 1.6), (-2.55, 0.65)], 3, closed=True)
    t.plate(rear, 7.4, 'japan', plane='xy', bevel=0.12, seg=2)                                              # the bed casting
    t.plate([(0.22, 0.05), (1.3, 0.05), (1.38, 0.35), (1.1, 0.66), (0.5, 0.66), (0.26, 0.4)], 7.4, 'japan', plane='xy', bevel=0.1, seg=2)   # the front of the mouth
    cheek = spline([(-2.5, 0.05), (-2.5, 0.05), (1.3, 0.05), (1.3, 0.05), (1.36, 0.5), (0.7, 0.92), (-1.2, 2.3), (-2.1, 2.45), (-2.95, 1.75), (-2.8, 0.7)], 3, closed=True)
    for s in (-1, 1):                                                                                        # the cheeks: the casting rises at each end of the iron
        t.carve(cheek, 0.8, 'japan', at=(0, 0, s * 3.32), plane='xy', round=0.32, grid=0.3)
    t.box((1.55, 0.08, 7.2), 'iron', at=(-1.1, 0.04, 0), bevel=0.02)                                         # the ground sole, bare iron
    t.box((1.04, 0.08, 7.2), 'iron', at=(0.76, 0.04, 0), bevel=0.02)
    with t.at((0, 0, 0), (0, 0, rz)):
        hw = lambda y: 2.7
        notch = lambda zc: [(zc + 0.24, 4.0), (zc + 0.24, 3.45), (zc - 0.24, 3.45), (zc - 0.24, 4.0)]
        out = [(-2.7, 0.3), (2.7, 0.3), (2.7, 4.0)] + notch(1.9) + notch(-1.9) + [(-2.7, 4.0)]
        slot = arc(0, 1.45, 0.2, 180, 360, 4) + arc(0, 2.45, 0.2, 0, 180, 4)
        iron(t, out, lambda y: T, 30, 0.3, hw, dark='steel', holes=[slot], bevel=0.0)
        cap = spline([(-2.95, 0.45), (-2.95, 0.45), (2.95, 0.45), (2.95, 0.45), (2.85, 1.6), (2.4, 3.0), (1.6, 3.45), (-1.6, 3.45), (-2.4, 3.0), (-2.85, 1.6)], 3, closed=True)
        t.plate(cap, 0.32, 'japan', plane='yz', at=(0.16, 0, 0), bevel=0.11, seg=2)                         # the cap
        t.box((0.16, 0.3, 5.7), 'japan', at=(0.36, 0.62, 0), bevel=0.06)                                    # its lip pressing the iron near the edge
        t.lathe([(0.78, 0.3), (0.74, 0.42), (0.5, 0.5)], 'japan', at=(0, 2.0, 0), axis='x', n=20)          # the boss for the screw
        t.lathe([(0.3, 0.48), (0.3, 0.62), (0.66, 0.64), (0.7, 0.72), (0.7, 1.0), (0.62, 1.08), (0, 1.1)], 'steel', at=(0, 2.0, 0), axis='x', n=24, sharp=50)   # thumbscrew
        t.cyl(0.7, 0.26, 'steel', at=(0.86, 2.0, 0), axis='x', flute=(18, 0.07))                            # its knurled rim
        for s in (-1, 1):                                                                                    # the adjusting nuts on their studs
            t.cyl(0.15, 1.9, 'steel', at=(-0.42, 4.0, s * 1.9), axis='y', n=8)
            t.cyl(0.5, 0.4, 'brass', at=(-0.42, 4.3, s * 1.9), axis='y', flute=(14, 0.09))
            t.cyl(0.36, 0.12, 'brass', at=(-0.42, 4.05, s * 1.9), axis='y', n=16)
    # the gull wings: rising from the ends of the body, flattened oval, a hang hole in each tip
    ctrl = [(-1.25, 0.62, 2.5, 1.55, 0.42), (-1.25, 0.8, 3.7, 1.42, 0.46), (-1.22, 1.25, 5.3, 1.12, 0.52), (-1.15, 1.75, 7.1, 0.98, 0.54),
            (-1.1, 2.0, 9.1, 0.98, 0.5), (-1.12, 1.98, 11.0, 1.12, 0.4), (-1.18, 1.86, 12.4, 1.06, 0.38)]
    wing = sweep_s(t, ctrl, 'japan', k=5, n=16, grain='z')
    t.cut(wing, t.cyl(0.26, 3, 'japan', at=(-1.15, 1.95, 11.55), axis='y', n=12))
    t.mirror(wing, 'z')


@tool('nankin')
def nankin(t):
    """Japanese wooden spokeshave (nankin-kanna), oak, 290 mm: one piece with its two tapering handles, the iron lying on its bed with the
    edge at the mouth, held by two tangs driven down through the stock. Sole on y = 0, handles along Z."""
    half = [(0, 2.8, 1.7, 0.4, 0, 0.85), (4.2, 2.8, 1.7, 0.4, 0, 0.85), (5.3, 2.46, 1.62, 0.48, -0.06, 0.9), (6.6, 2.04, 1.46, 0.52, -0.16, 0.98),
            (8.8, 1.76, 1.32, 0.56, -0.28, 1.06), (11.4, 1.58, 1.2, 0.55, -0.38, 1.06), (13.4, 1.44, 1.08, 0.52, -0.42, 0.98),
            (14.3, 1.2, 0.88, 0.42, -0.43, 0.94), (14.75, 0.72, 0.5, 0.24, -0.43, 0.92)]
    st = [(-s[0],) + s[1:] for s in reversed(half[1:])] + half
    body = sloft(t, st, 'wood_oak', axis='z', k=3, grain='z')
    mx, rz, T = 0.3, radians(60), 0.25
    fr = bedframe(mx, rz)
    throat = [(fr(-T, 0.433)[0], -0.5), (0.55, -0.5), (0.55, 0.0), (0.72, 0.36), (1.05, 0.9), (2.5, 0.9), (2.5, 3.0), (-4.2, 3.0), fr(-T, 5.0), fr(-T, 0.433)]
    cutter = t.plate(throat, 4.8, 'wood_oak', plane='xy')
    warp(t, cutter, lambda x, y, z: (x, y, z * (1 + 0.3 * max(0.0, y - 0.55))))                             # the shoulders slope up to the handles
    t.cut(body, cutter)
    with t.at((mx, 0, 0), (0, 0, rz)):
        c = t.hexa([(-T - 0.01, -0.5, -2.78), (0.02, -0.5, -2.78), (0.02, -0.5, 2.78), (-T - 0.01, -0.5, 2.78),
                    (-T - 0.01, 2.05, -2.78), (0.02, 2.05, -2.78), (0.02, 2.05, 2.78), (-T - 0.01, 2.05, 2.78)], 'wood_oak')
    t.cut(body, c)
    wobble(body, 0.025, 0.5, 5.0)
    with t.at((mx, 0, 0), (0, 0, rz)):
        hw = lambda y: 2.75
        iron(t, spline([(-2.75, 0.62), (-2.75, 0.62), (2.75, 0.62), (2.75, 0.62), (2.75, 1.75), (2.55, 2.0), (-2.55, 2.0), (-2.75, 1.75)], 2, closed=True),
             lambda y: T, 25, 0.62, hw, bevel=0.02)
        for s in (-1, 1):                                                                                    # the tangs, driven down through the stock to the sole
            t.bar([(-T + 0.02, 0.34, 0.24), (-0.66, 0.3, 0.2)], 'steel_dark', axis='x', at=(0, 1.1, s * 2.5))


# ---------------------------------------------------------------------------------------------- years of use: helpers for the mallet, the hammer and the block
def _wood(name, base, c, end, **kw):
    """A wood of my own, tinted from one of lib's, with its end-grain partner (lib makes those only for its own woods)."""
    lib.MATS[name] = dict(lib.MATS[base], c=c, end=end, **kw)
    lib.MATS[name + '_end'] = dict(lib.MATS[base + '_end'], c=end)


_wood('wood_beech_old', 'wood_beech', 0xdcbca8, 0xb08a6c)                          # beech gone pinkish brown with age and oil: an old mallet
_wood('wood_beech_hand', 'wood_beech', 0xccac94, 0xa0806a)                         # the handle, darker with years of hands
lib.MATS['wood_beech_bruise'] = dict(lib.MATS['wood_beech_old'], c=0xd0aa8c)       # crushed fibres, darker, where it has been knocked
lib.MATS['wood_beech_bruise_end'] = dict(lib.MATS['wood_beech_old_end'], c=0x9c7858)
_wood('wood_hickory', 'wood_ash', 0x70462e, 0x64442e, tile=(22, 4.5), ns=0.8)                       # hickory, linseed-oiled to a red brown
_wood('wood_hickory_grey', 'wood_ash', 0x8c7464, 0x7a6658, tile=(22, 4.5), ns=0.8)                 # the same rubbed grey and dry by the hand near the head
lib.MATS['cork_old'] = dict(lib.MATS['cork_fine'], c=0xe0d0bc)                     # cork darkened by handling
lib.MATS['cork_speck'] = dict(c=0x3a2618, m=0, r=0.95)                                                          # the dark granules in agglomerated cork
lib.MATS['cork_pale'] = dict(c=0xd8bc94, m=0, r=0.95)
lib.MATS['sandpaper_garnet'] = dict(lib.MATS['sandpaper'], c=0xb48478)             # garnet paper, darker and browner than the stock sheet
lib.MATS['sandpaper_worn'] = dict(lib.MATS['sandpaper'], c=0xe2cac2, ns=0.25)        # rubbed smooth, the grit gone dusty pale
lib.MATS['sandpaper_back'] = dict(c=0xd8c6a2, m=0, r=0.9, col='cork_c', tile=(14, 14))                         # the paper's printed back, and its torn edge


def flecks(t, ob, mat, count, size, test, seed):
    """Tiny loose polygons laid just over a piece's surface, scattered by area over the faces that pass test(centre, normal): the granules of
    cork, grit, sawdust. Each is a few points round, about `size` cm across."""
    import random, bmesh
    from bisect import bisect
    from itertools import accumulate
    rnd = random.Random(seed); me = ob.data
    polys = [p for p in me.polygons if test(p.center, p.normal)]
    cum = list(accumulate(p.area for p in polys))
    bm = bmesh.new()
    for _ in range(count):
        p = polys[min(len(polys) - 1, bisect(cum, rnd.random() * cum[-1]))]
        vs = [me.vertices[i].co for i in p.vertices]
        a, b = rnd.random(), rnd.random()
        if a + b > 1: a, b = 1 - a, 1 - b
        P = vs[0] + (vs[1] - vs[0]) * a + (vs[2] - vs[0]) * b
        n = p.normal; u = n.orthogonal().normalized(); v = n.cross(u)
        k = rnd.choice((3, 3, 4)); ang = rnd.random() * tau; sz = size * rnd.uniform(0.5, 1.5)
        pts = [P + n * 0.006 + (u * cos(ang + tau * i / k) + v * sin(ang + tau * i / k)) * sz * rnd.uniform(0.45, 1.0) for i in range(k)]
        bm.faces.new([bm.verts.new(q) for q in pts])
    return t._finish(bm, mat, (0, 0, 0), (0, 0, 0), None, 'box', 80, end=False)


def seg_dist(p, a, b):
    """Distance from 2D point p to the segment a–b."""
    ax, ay = b[0] - a[0], b[1] - a[1]; L = ax * ax + ay * ay or 1e-12
    f = max(0.0, min(1.0, ((p[0] - a[0]) * ax + (p[1] - a[1]) * ay) / L))
    return hypot(p[0] - a[0] - ax * f, p[1] - a[1] - ay * f)


def nz(p, f, s=0.0):
    """Smooth noise in about -0.7…0.7 at point p, in waves about f cm long."""
    return noise.noise(Vector(p) / f + Vector((s, s * 1.37, -s * 0.71)))


def refine(ob, size, test=None):
    """Like t.dense(), but only on the edges whose middle passes test(x, y, z): fine points where they will be looked at, coarse elsewhere."""
    import bmesh
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    for _ in range(10):
        long = [e for e in bm.edges if e.calc_length() > size * 1.45 and (test is None or any(test(*p) for p in (e.verts[0].co, e.verts[1].co, (e.verts[0].co + e.verts[1].co) / 2)))]
        if not long or len(bm.faces) > 30000: break
        bmesh.ops.bisect_edges(bm, edges=long, cuts=1)
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    bm.to_mesh(ob.data); bm.free()
    return ob


def paint(ob, mat, test):
    """Give the faces for which test(centre, normal, material name) is true another material: worn-through edges, stains, specks."""
    me = ob.data
    names = [m.name for m in me.materials]
    if mat not in names:
        me.materials.append(lib.material(mat)); names.append(mat)
    k = names.index(mat)
    for p in me.polygons:
        if test(p.center, p.normal, names[p.material_index]): p.material_index = k
    return ob


def press(ob, at, r, depth, n=None):
    """One broad hollow, placed by hand: pressed `depth` deep at `at` along -n (or each point's own normal), fading out over r cm."""
    at = Vector(at)
    for v in ob.data.vertices:
        d = (v.co - at).length
        if d < r and (n is None or v.normal.dot(Vector(n)) > 0.3):
            v.co -= (Vector(n) if n else v.normal) * depth * (1 - (d / r) ** 2) ** 2
    return ob


def resample(P, step, closed=False):
    """Points added along a polyline wherever two are further apart than step(middle) cm."""
    out = []; m = len(P)
    for i in range(m if closed else m - 1):
        a, b = Vector(P[i]), Vector(P[(i + 1) % m]); k = max(1, int((b - a).length / step((a + b) / 2) + 0.5))
        out += [a.lerp(b, j / k) for j in range(k)]
    return out if closed else out + [Vector(P[-1])]


def bar_ring(w, h, r, k, nx, ny):
    """A rounded rectangle w (along the first axis) by h, corner radius r with k steps, and nx, ny points more along each straight side:
    the same count of points whatever its size, so that a row of them can be lofted into an evenly divided bar."""
    r = max(1e-3, min(r, w / 2 - 2e-3, h / 2 - 2e-3)); out = []
    for q, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        out += [(sx * (w / 2 - r) + r * cos(radians(90 * q + 90 * i / k)), sy * (h / 2 - r) + r * sin(radians(90 * q + 90 * i / k))) for i in range(k + 1)]
        a, b = out[-1], ((-sx if q % 2 == 0 else sx) * (w / 2 - r) + r * cos(radians(90 * q + 90)), (sy if q % 2 == 0 else -sy) * (h / 2 - r) + r * sin(radians(90 * q + 90)))
        n_ = nx if q % 2 == 0 else ny
        out += [(a[0] + (b[0] - a[0]) * j / (n_ + 1), a[1] + (b[1] - a[1]) * j / (n_ + 1)) for j in range(1, n_ + 1)]
    return out


def lerp_st(st, z, j):
    """Column j of a table of stations (pos, …) read at pos z, in a straight line between the two stations either side."""
    for a, b in zip(st, st[1:]):
        if a[0] <= z <= b[0]:
            f = (z - a[0]) / (b[0] - a[0]) if b[0] > a[0] else 0; return a[j] + (b[j] - a[j]) * f
    return st[0][j] if z < st[0][0] else st[-1][j]


def drape(ob, onto, up=(0, 1, 0), lift=0.012, cuts=6):
    """Lay a mark (or any thin piece) onto a curved, dented surface: cut it finer, then drop each of its points along -up onto `onto`."""
    import bmesh
    from mathutils.bvhtree import BVHTree
    bm = bmesh.new(); bm.from_mesh(ob.data)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
    up = Vector(up).normalized()
    tree = BVHTree.FromPolygons([v.co for v in onto.data.vertices], [p.vertices[:] for p in onto.data.polygons])
    for v in bm.verts:
        hit = tree.ray_cast(v.co + up * 2.0, -up, 4.0)
        if hit[0] is not None: v.co = hit[0] + up * lift
    bm.to_mesh(ob.data); bm.free()
    return ob


def bruise(t, ob, dents, mats, cut=0.03):
    """Press dents (a list of (count, r, depth, seed, where) for t.dent) and darken the faces they crushed: mats maps a material to its bruised one."""
    before = [v.co.copy() for v in ob.data.vertices]
    for (count, r, depth, seed, where) in dents:
        t.dent(ob, count, r, depth, seed=seed, where=where)
    moved = [(v.co - b).length for v, b in zip(ob.data.vertices, before)]
    me = ob.data
    for p in me.polygons:
        name = me.materials[p.material_index].name
        if name in mats and sum(moved[i] for i in p.vertices) / len(p.vertices) > cut:
            paint_one = mats[name]
            if paint_one not in [m.name for m in me.materials]: me.materials.append(lib.material(paint_one))
            p.material_index = [m.name for m in me.materials].index(paint_one)
    return ob


def rounded(P, radii, n):
    """A closed 2D polygon (Vectors) with each corner i rounded by radii[i], n segments a corner."""
    out = []; m = len(P)
    for i in range(m):
        a, b, c = P[i - 1], P[i], P[(i + 1) % m]
        u, v = a - b, c - b; lu, lv = u.length, v.length; u /= lu; v /= lv
        d = min(radii[i] / tan(u.angle(v) / 2), lu * 0.45, lv * 0.45)
        p0, p1 = b + u * d, b + v * d
        out += [p0 * (1 - s) ** 2 + b * (2 * s * (1 - s)) + p1 * s * s for s in (k / n for k in range(n + 1))]
    return out


# ---------------------------------------------------------------------------------------------- mallets and hammers
@tool('mallet')
def mallet(t):
    """Joiner's mallet, beech, old: the head's striking faces are end grain, angled toward the hand and bruised by years of chisel handles;
    its arrises worn round, a maker's brand on the cheek. The handle is a tapered bar wedged through a tapered mortise, its end standing a
    little proud of the far side. Head across X centred at y = 6, handle toward +Z."""
    t.wear = dict(rust=0.0, grime=0.85)
    yc, T = 6.0, 3.5                                           # the head's middle and half its thickness, cheek to cheek
    zt, zb = -2.98, 3.25                                       # its far face (where the handle's end shows) and its near face
    fx = lambda z: 6.1 - 0.2154 * z                            # the striking faces: |x| = fx(z), leaning in toward the hand
    P = [Vector((-fx(zt), zt)), Vector((fx(zt), zt)), Vector((fx(zb), zb)), Vector((-fx(zb), zb))]
    base = rounded(P, [1.25, 1.0, 0.96, 1.15], 4)              # the plan, the arrises along Y worn round, each its own amount
    base = resample(base, lambda p: 0.34 if abs(p.x) > fx(p.y) - 0.3 else 0.8, closed=True)    # points close on the striking faces, sparse elsewhere
    m = len(base)
    nrm = [(lambda tg: Vector((-tg.y, tg.x)))((base[(i + 1) % m] - base[i - 1]).normalized()) for i in range(m)]
    R = lambda p, s: 0.42 + 0.5 * (0.5 + 0.75 * nz((p.x, p.y, s), 2.4))     # the arrises round the cheeks: worn more here, less there

    def ring(side, th=0.0, f=None):
        out = []
        for p, n in zip(base, nrm):
            r = R(p, side * 3.1); q = p + n * r * (1 - cos(radians(th)))
            yy = yc + side * (T - r + r * sin(radians(th))) if f is None else yc + f * (T - (R(p, 3.1) if f > 0 else R(p, -3.1)))
            k = 1 - ((yy - yc) / T) ** 2                       # no face is flat any more: each swells a little toward its middle
            out.append((q.x * (1 + 0.012 * k), yc + (yy - yc) * (1 + 0.018 * (1 - (q.x / 6.8) ** 2)), q.y - 0.05 * k * (1 - (q.x / 6.8) ** 2) * min(1.0, max(0.0, -q.y / 1.5))))
        return out
    head = t.loft([ring(-1, a) for a in (90, 62, 34, 0)] + [ring(1, f=-1 + 2 * i / 16) for i in range(1, 16)] + [ring(1, a) for a in (0, 34, 62, 90)],
                  'wood_beech_old', grain='x', sharp=40)
    # the mortise, tapered: wide at the far face, where the handle's flare wedges it, a hair loose at the near face
    hw = lambda z: 1.78 - 0.28 * (z + 3.32) / 6.57
    gap = lambda z: 0.01 + 0.045 * (z - zt) / (zb - zt)
    ends = [zt - 0.8, zb + 0.8]
    t.cut(head, t.hexa([(sx * (hw(z) + gap(z)), yc + sy * (1.1 + gap(z)), z) for z in ends for (sx, sy) in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 'wood_beech_old'))
    paint(head, 'wood_beech_old_end', lambda c, n, mt: abs(n.x) > 0.8)                  # the cut lost the end grain: give it back
    face = lambda x, y, z, d: abs(x) > fx(z) - d
    refine(head, 1.0, lambda x, y, z: abs(y - yc) > T - 0.03)                            # the cheeks, which were one face each
    # the striking faces: bruised all over by chisel handles, big soft hollows and small sharp ones, worst toward the middle;
    # the arrises round them knocked and crushed; the cheeks and the top marked by the bench
    dents = []
    for sg, sd in ((1, 3), (-1, 4)):
        on = lambda x, y, z, sg=sg: x * sg > 0 and face(x, y, z, 0.12)
        mid = lambda x, y, z, sg=sg: on(x, y, z) and abs(y - yc) < 2.4 and abs(z - 0.1) < 2.2
        dents += [(12, 1.0, 0.09, sd, mid), (50, 0.4, 0.075, sd + 10, on), (20, 0.3, 0.06, sd + 20, on)]
    dents += [(18, 0.6, 0.1, 7, lambda x, y, z: face(x, y, z, 0.9) and (abs(y - yc) > T - 0.9 or z < zt + 0.8 or z > zb - 0.8)),
              (10, 0.45, 0.06, 8, lambda x, y, z: not face(x, y, z, 1.2) and not (y > yc + 2 and -5.6 < x < -1.8))]
    bruise(t, head, dents, {'wood_beech_old_end': 'wood_beech_bruise_end', 'wood_beech_old': 'wood_beech_bruise'}, cut=0.055)
    t.rough(head, 0.022, 0.8, seed=1.0)
    wobble(head, 0.03, 0.35, 2.0)
    drape(t.mark('brand_kerf', 2.7, 'mark_burn', at=(-3.75, yc + T + 0.1, 0.25), plane='xz'), head)    # the maker's brand, burned into the cheek
    # the handle: one tapered bar, through the head and a little proud of its far face, then easing out to a rounded grip
    st = [(-3.32, 3.5, 2.12, 0.3), (-3.24, 3.6, 2.22, 0.22), (-3.1, 3.58, 2.21, 0.14), (-2.9, 3.53, 2.2, 0.1), (3.25, 3.0, 2.2, 0.12), (3.55, 2.98, 2.19, 0.2), (6.5, 2.9, 2.14, 0.28),
          (11.0, 2.78, 2.07, 0.36), (15.5, 2.78, 2.07, 0.48), (19.5, 2.92, 2.14, 0.66), (23.5, 3.16, 2.26, 0.84), (26.5, 3.3, 2.32, 0.94),
          (28.2, 3.28, 2.3, 0.96), (28.8, 3.06, 2.12, 0.92), (29.08, 2.5, 1.62, 0.7)]
    zs = [-3.32, -3.24, -3.1, -2.9, 3.25, 3.55] + [3.55 + (28.2 - 3.55) * i / 30 for i in range(1, 31)] + [28.6, 28.85, 29.0, 29.08]
    h = t.loft([[(u, yc + v, z) for (u, v) in bar_ring(*[lerp_st(st, z, j) for j in (1, 2, 3)], 4, 3, 2)] for z in zs], 'wood_beech_old', grain='z', sharp=40)
    wobble(h, 0.012, 1.1, 2.0)
    t.dent(h, 14, 0.45, 0.05, seed=9, where=lambda x, y, z: z > 4)
    paint(h, 'wood_beech_hand', lambda c, n, m: m == 'wood_beech_old' and c.z > 3.3)
    paint(h, 'wood_beech_hand_end', lambda c, n, m: m == 'wood_beech_old_end' and c.z > 3.3)
    t.rough(h, 0.015, 0.7, seed=3.0)


@tool('hammer')
def hammer(t):
    """Claw hammer, 16 oz, an old one: drop-forged head with a bell face, neck, cheeks round the eye and a curved split claw, forge-black
    worn to bright steel on its edges, the face ringed with dings, the weight stamped on the cheek; hickory handle, oiled, rubbed grey near
    the head, wedged in the eye with wood and steel. Head along X (face at +X) centred at y = 2.6, handle toward +Z."""
    t.wear = dict(rust=0.4, grime=0.65)
    yc = 2.6
    side = spline([(2.0, -1.05), (1.45, -1.3), (1.45, -1.3), (-1.3, -1.3), (-2.6, -1.2), (-4.0, -0.85), (-5.4, -0.15), (-6.6, 0.85), (-7.5, 2.0), (-7.9, 2.75),
                   (-7.6, 2.95), (-6.6, 2.1), (-5.4, 1.45), (-4.2, 1.15), (-3.1, 1.2), (-2.2, 1.6), (-1.6, 2.2), (-1.35, 2.9), (-1.15, 3.1), (-1.15, 3.1),
                   (1.15, 3.1), (1.15, 3.1), (1.35, 2.9), (1.55, 2.0), (2.0, 1.05)], 3, closed=True)
    thk = lambda u, v: 2.5 if u > -1.8 else max(1.4, 2.5 - (-1.8 - u) * 0.18)
    head = t.carve(side, thk, 'steel_dark', at=(0, yc, 0), plane='xz', round=lambda u, v: 0.32 + 0.14 * min(1.0, max(0.0, (-1.8 - u) / 3.0)), grid=0.3)
    t.cut(head, t.hexa([(-2.7, yc - 0.04, -2.5), (-2.7, yc + 0.04, -2.5), (-2.7, yc + 0.04, 4.0), (-2.7, yc - 0.04, 4.0),
                        (-8.6, yc - 0.42, -2.5), (-8.6, yc + 0.42, -2.5), (-8.6, yc + 0.42, 4.0), (-8.6, yc - 0.42, 4.0)], 'steel_dark'))   # the claw split
    eye = lambda z: (1.06 + 0.16 * max(0.0, (0.2 - z) / 1.5), 0.5 + 0.06 * max(0.0, (0.2 - z) / 1.5))       # the eye, flared toward the top for the wedges
    ering = lambda z, k=0.0: [((eye(z)[0] - k) * cos(a), yc + (eye(z)[1] - k) * sin(a), z) for a in (tau * i / 20 for i in range(20))]
    t.cut(head, t.loft([ering(z) for z in (-1.8, -1.3, 0.2, 3.6)], 'steel_dark'))
    t.dent(head, 14, 0.32, 0.05, seed=11, where=lambda x, y, z: not (-1.0 < x < 0.9 and 0.0 < z < 1.6 and y > yc))   # knocks from years in a tool bag
    # worn through the black: every edge and the claw's tips rubbed to bright steel, the black holding on in the flats and the hollows
    # worn through the black along every edge, where the two rounded faces meet, and all over the claw's tips: the faces whose every
    # corner lies within the outermost rows of the carving's points, so that the wear follows the edge in a clean, broken line
    vd = [min(seg_dist((v.co.x, v.co.z), p, q) for p, q in zip(side, side[1:] + side[:1])) for v in head.data.vertices]
    edge = lambda p: p.area < 0.035 and all(vd[i] < 0.15 for i in p.vertices) and nz(p.center, 0.8, 5.0) > -0.3 and not (abs(p.center.x) < 1.6 and p.center.z > 2.4)
    paint(head, 'steel', lambda c, n, m: c.x < -7.05 and abs(n.y) < 0.95)
    k = [m.name for m in head.data.materials].index('steel')
    for p in head.data.polygons:
        if edge(p): p.material_index = k
    drape(t.mark('stamp_oz', 1.55, 'mark_etch', at=(-0.05, yc + 1.4, 0.75), plane='xz'), head, lift=0.008)     # struck into the cheek
    neck = t.lathe([(1.2, 1.4), (1.05, 2.2), (0.98, 3.0), (1.1, 3.7), (1.38, 4.3), (1.47, 4.7), (1.47, 4.95), (0, 4.95)], 'steel_dark', at=(0, yc, 0), axis='x', n=28, smooth=3)
    paint(neck, 'steel', lambda c, n, m: c.x + 0.08 * nz(c, 0.35, 4.0) > 4.8)                                   # the bell's rim, bright from glancing blows
    t.dent(neck, 5, 0.22, 0.035, seed=12)
    face = t.lathe([(1.47, 4.93), (1.47, 4.98), (1.44, 5.08), (1.36, 5.18), (1.22, 5.26), (1.0, 5.31), (0.7, 5.35), (0.35, 5.375), (0, 5.38)], 'steel', at=(0, yc, 0), axis='x', n=40, sharp=50)
    refine(face, 0.2)
    rr = lambda y, z: hypot(y - yc, z)
    t.dent(face, 34, 0.17, 0.045, seed=13, where=lambda x, y, z: 0.75 < rr(y, z) < 1.4)            # a ring of dings, where the face has met nails and steel
    t.dent(face, 10, 0.16, 0.022, seed=14, where=lambda x, y, z: rr(y, z) < 0.75)
    t.dent(face, 9, 0.13, 0.05, seed=15, where=lambda x, y, z: rr(y, z) > 1.3)                     # and chips out of its edge
    # the handle: its end in the eye, with a hardwood wedge along it and a steel wedge across, then the oval hickory shank
    plug = t.loft([ering(z, 0.004) for z in (-1.36, 0.2, 3.3)], 'wood_hickory', grain='z')
    t.box((2.28, 0.075, 0.05), 'wood_beech_old', at=(0, yc, -1.37), bevel=0.01)                               # the wooden wedge, driven in along the eye
    t.box((0.14, 0.95, 0.09), 'steel', at=(0.42, yc, -1.38), rot=(0, 0, 0.0), bevel=0.025)                     # the steel wedge across it
    ctrl = [(0, yc, 2.6, 1.05, 0.52), (0.05, yc, 7, 0.9, 0.56), (0.15, yc, 13, 0.86, 0.62), (0.15, yc, 19, 0.98, 0.68),
            (0.05, yc, 24.5, 1.2, 0.72), (-0.1, yc, 27.2, 1.28, 0.7), (-0.15, yc, 28.0, 1.18, 0.68)]
    h = sweep_s(t, ctrl, 'wood_hickory', k=6, n=20, grain='z')
    t.dent(h, 6, 0.3, 0.07, seed=16, where=lambda x, y, z: 3.0 < z < 5.5 and x > 0.3)                     # overstrikes just under the head
    t.dent(h, 8, 0.4, 0.04, seed=17, where=lambda x, y, z: z > 6)
    t.rough(h, 0.012, 0.6, seed=4.0)
    # the oil rubbed away and the wood gone grey just under the head, where the claw's work and the overstrikes wear it
    paint(h, 'wood_hickory_grey', lambda c, n, m: m == 'wood_hickory' and c.z < 5.2 + 1.4 * nz((c.x / 0.3, c.y / 0.3, c.z / 1.2), 1.0, 9.0))
    paint(plug, 'wood_hickory_grey_end', lambda c, n, m: m == 'wood_hickory_end')


@tool('genno')
def genno(t):
    """Japanese hammer (genno): a barrel head, one face flat for chisels, one a little domed for setting joints, forge-black with bright
    faces and a cut ring near each end; a slim white-oak handle, oval, slightly bowed, swelling at the grip. Head along X at y = 2.2, handle toward +Z."""
    yc, E = 2.2, 3.75
    prof = [(1.36, -E), (1.42, -E + 0.16), (1.46, -E + 0.62), (1.4, -E + 0.7), (1.4, -E + 0.8), (1.5, -E + 0.86), (1.6, -1.5), (1.63, 0), (1.6, 1.5),
            (1.5, E - 0.86), (1.4, E - 0.8), (1.4, E - 0.7), (1.46, E - 0.62), (1.42, E - 0.16), (1.36, E)]
    head = t.lathe(prof, 'steel_dark', at=(0, yc, 0), axis='x', n=8, sharp=20)                             # eight flats, as it left the anvil
    t.cut(head, t.cyl(0.46, 4.0, 'steel_dark', at=(0, yc, 0), axis='z', oval=1.65, n=16))                   # the eye
    t.lathe([(1.37, E - 0.04), (1.37, E + 0.02), (1.25, E + 0.15), (0, E + 0.15)], 'steel', at=(0, yc, 0), axis='x', n=8, sharp=20)           # flat face
    t.lathe([(0, -E - 0.34), (0.7, -E - 0.28), (1.15, -E - 0.14), (1.37, -E + 0.02), (1.37, -E + 0.04)], 'steel', at=(0, yc, 0), axis='x', n=8, sharp=20)    # domed face
    t.cyl(0.45, 3.3, 'wood_oak', at=(0, yc, 0.1), axis='z', oval=1.66, n=16)                                # the handle's end in the eye
    ctrl = [(0, yc, 1.3, 0.76, 0.6), (0.05, yc, 6, 0.7, 0.66), (0.16, yc, 14, 0.64, 0.7), (0.16, yc, 21, 0.72, 0.72),
            (0.05, yc, 26.5, 0.86, 0.74), (-0.1, yc, 30.0, 0.84, 0.74)]
    sweep_s(t, ctrl, 'wood_oak', k=5, n=16, grain='z')


@tool('zhuding')
def zhuding(t):
    """The bamboo-nail set (竹钉): a small hongmu mallet and a few split-bamboo pegs, squarish and whittled to a point, lying beside it."""
    st = [(-4.5, 4.3, 4.3, 0.6, 0, 4.0), (-4.3, 4.85, 4.85, 0.75, 0, 4.0), (-3.9, 5.0, 5.0, 0.8, 0, 4.0), (0, 5.15, 5.15, 0.85, 0, 4.0),
          (3.9, 5.0, 5.0, 0.8, 0, 4.0), (4.3, 4.85, 4.85, 0.75, 0, 4.0), (4.5, 4.3, 4.3, 0.6, 0, 4.0)]
    wobble(sloft(t, st, 'wood_rose', axis='x', k=3, grain='x'), 0.03, 0.8, 3.0)
    t.lathe([(0.62, -2.6), (0.62, 2.5), (0.66, 3.5), (0.72, 8), (0.8, 14), (0.92, 19), (0.98, 22.4), (0.9, 23.5), (0.55, 24.1), (0, 24.2)], 'wood_rose', at=(0, 4.0, 0), axis='z', n=16, smooth=2)
    t.box((0.07, 1.1, 0.04), 'wood_beech', at=(0, 4.0, -2.61), bevel=0)                                      # the wedge in the handle's end
    for i, (L, w, s) in enumerate(((4.5, 0.46, 0.0), (4.2, 0.42, 1.0), (4.7, 0.48, 2.0), (3.9, 0.4, 3.0))):
        x, z, rz = 6 + 1.3 * i, -1 + 1.5 * i, 0.5 + 0.3 * i
        with t.at((x, w * 0.45, z), (pi / 2, 0, rz)):
            peg = t.bar([(-L / 2, 0.04, 0.04), (-L / 2 + 0.3, 0.14, 0.12), (-L / 2 + 1.9, w * 0.92, w * 0.82), (L / 2 - 0.15, w, w * 0.9), (L / 2, w * 0.96, w * 0.86)],
                        'bamboo', axis='y', ch=0.3, grain='y')
            skin = t.bar([(-L / 2 + 2.1, w * 0.82, 0.03, 0, -w * 0.41 - 0.005), (L / 2 - 0.02, w * 0.9, 0.03, 0, -w * 0.45 - 0.005)], 'bamboo_skin', axis='y', grain='y')
            for ob in (peg, skin):
                warp(t, ob, lambda x_, y_, z_, s=s: (x_ + 0.04 * sin(y_ * 1.3 + s), y_, z_ + 0.03 * sin(y_ * 2.1 + s)))


# ---------------------------------------------------------------------------------------------- the drawknife
@tool('drawknife')
def drawknife(t):
    """Drawknife, 260 mm blade: forged, the bevel ground on the top, slightly bowed, its tangs bent round into turned handles with brass
    ferrules that point toward +X, the way the edge faces. Blade along Z at y = 0.6."""
    yc = lambda z: 0.6 + 0.3 * (z / 13.3) ** 2
    xc = lambda z: -0.3 * (1 - (z / 13.3) ** 2)                                    # bowed a little in its own plane too
    f = lambda z: 1.0 if abs(z) < 11.6 else 1 - 0.62 * ((abs(z) - 11.6) / 1.7) ** 1.5
    zs = [-13.3, -13.0, -12.6, -12.1, -11.6, -9, -6, -3, 0, 3, 6, 9, 11.6, 12.1, 12.6, 13.0, 13.3]
    dark, bright = [], []
    for z in zs:
        xe, xb, y, dx = -1.5 + 2.4 * f(z), -1.5 + 1.75 * f(z), yc(z), xc(z)
        dark.append([(x + dx, y + v, z) for (x, v) in ((-1.5, -0.22), (xb, -0.22), (xb, 0.17), (-1.35, 0.26), (-1.5, 0.17))])
        bright.append([(x + dx, y + v, z) for (x, v) in ((xb, -0.22), (xe, -0.22), (xe, -0.2), (xb, 0.17))])
    wobble(t.loft(dark, 'steel_dark', grain='z'), 0.02, 1.2, 3.0)
    t.loft(bright, 'steel', grain='z', sharp=30)
    for s in (-1, 1):
        ye = yc(13.3)
        path = fillet([(-1.0, ye, s * 12.8), (-1.0, ye + 0.15, s * 14.7), (0.0, ye + 0.3, s * 15.9), (1.6, ye + 0.3, s * 15.9)], 0.8, 4)
        m = len(path) - 1
        t.sweep(path, [0.46 - 0.16 * i / m for i in range(m + 1)], 'steel_dark', n=10, squash=[0.62 + 0.3 * i / m for i in range(m + 1)])
        with t.at((0, ye + 0.3, s * 15.9)):
            t.lathe([(0.5, 1.3), (0.6, 1.36), (0.62, 1.45), (0.62, 2.25), (0.6, 2.34), (0.56, 2.4)], 'brass', axis='x', n=20)
            t.lathe([(0.57, 2.38), (0.7, 2.5), (0.76, 2.7), (0.68, 2.9), (0.68, 2.9), (0.8, 3.6), (0.98, 5.4), (1.06, 7.2), (1.0, 8.8), (0.86, 9.6), (0.55, 10.05), (0.24, 10.2)],
                    'wood_fruit', axis='x', n=20, smooth=3, grain='x')
            t.lathe([(0.24, 10.18), (0.22, 10.26), (0.12, 10.31), (0, 10.32)], 'steel', axis='x', n=12)   # the tang's end peened over


# ---------------------------------------------------------------------------------------------- the F-clamp
@tool('clamp')
def clamp(t):
    """F-clamp, 300 mm: a serrated steel bar, a fixed cast jaw at the top and a sliding one below, both red-painted castings with a rim
    round a sunk web; the screw with its swivel pad and turned beech handle. Bar along Y from 0 to 34, jaws reaching toward +X."""
    notch = []
    y = 30.0
    while y > 3.0:
        notch += [(-1.25, y), (-1.16, y - 0.2)]
        y -= 0.3
    t.plate([(-1.25, 0.0), (1.25, 0.0), (1.25, 34.0), (-1.25, 34.0)] + notch + [(-1.25, 3.0)], 0.6, 'steel_dark', plane='xy', bevel=0.04, seg=1, grain='y')

    def casting(out, rec):
        t.plate(out, 1.7, 'paint_red', plane='xy', holes=[rec], bevel=0.14, seg=2)
        t.plate(rec, 0.6, 'paint_red', plane='xy', bevel=0.0)

    fixed = spline([(-1.9, 30.2), (-1.9, 30.2), (-1.9, 34.4), (-1.5, 34.8), (-1.5, 34.8), (8.6, 34.8), (8.6, 34.8), (9.1, 34.3), (9.1, 34.3), (9.1, 31.6), (8.85, 31.3), (8.85, 31.3),
                    (5.9, 31.3), (5.9, 31.3), (5.55, 31.7), (5.2, 32.45), (3.6, 32.65), (2.3, 31.9), (1.8, 30.6), (1.6, 30.2), (1.6, 30.2)], 3, closed=True)
    frec = spline([(2.3, 33.25), (3.6, 33.1), (5.3, 33.0), (5.9, 32.4), (6.3, 31.75), (6.3, 31.75), (8.65, 31.75), (8.65, 31.75), (8.65, 34.38), (8.65, 34.38),
                   (2.2, 34.38), (2.2, 34.38)], 3, closed=True)
    casting(fixed, frec)
    for s in (-1, 1):
        t.screw(0.3, 'steel', at=(0, 33.0, s * 0.85), axis='z', out=s, slot=None)                             # rivets through the bar
        t.screw(0.3, 'steel', at=(0, 31.3, s * 0.85), axis='z', out=s, slot=None)
    dy = -3.0                                                                                                 # the sliding jaw, run part way up
    slide = spline([(x, y + dy) for (x, y) in ((-1.9, 14.6), (-1.9, 14.6), (1.9, 14.6), (1.9, 14.6), (2.6, 16.2), (6.4, 16.8), (8.3, 16.8), (8.3, 16.8), (8.6, 17.1), (8.6, 17.1),
                    (8.6, 18.9), (8.6, 18.9), (8.3, 19.2), (8.3, 19.2), (-1.6, 19.2), (-1.6, 19.2), (-1.9, 18.9), (-1.9, 18.9))], 3, closed=True)
    casting(slide, [(x, y + dy) for (x, y) in ((2.6, 17.15), (6.2, 17.2), (6.2, 18.82), (2.4, 18.82))])
    sx = 7.4
    t.cyl(0.95, 2.9, 'paint_red', at=(sx, 17.95 + dy, 0), axis='y', n=20, bevel=0.15)                       # the threaded boss
    # the screw, the swivel pad on top and the handle below
    p, y0, y1 = 0.3, 9.6, 24.6
    t.lathe([(0.45 if i % 2 == 0 else 0.37, y0 + i * p / 2) for i in range(int((y1 - y0) / (p / 2)) + 1)], 'steel', at=(sx, 0, 0), axis='y', n=10, sharp=30)
    t.ball(0.4, 'steel', at=(sx, 24.75, 0), n=12)
    t.lathe([(0.5, 24.85), (1.25, 24.95), (1.32, 25.1), (1.32, 25.42), (1.15, 25.58), (0, 25.62)], 'steel', at=(sx, 0, 0), axis='y', n=24, sharp=40)   # the swivel pad
    t.lathe([(0.66, 8.9), (0.72, 8.98), (0.72, 9.6), (0.55, 9.7)], 'steel', at=(sx, 0, 0), axis='y', n=20)   # ferrule
    t.lathe([(0, 0.62), (0.8, 0.62), (0.8, 0.62), (1.12, 0.95), (1.24, 1.6), (1.24, 2.5), (1.15, 2.62), (1.15, 2.62), (1.24, 2.74), (1.22, 5.0), (1.16, 6.3), (1.16, 6.3),
             (1.07, 6.42), (1.07, 6.42), (1.13, 6.54), (1.0, 7.6), (0.84, 8.4), (0.68, 8.95)], 'wood_beech', at=(sx, 0, 0), axis='y', n=20, smooth=3, grain='y')
