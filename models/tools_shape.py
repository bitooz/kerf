# Kerf · tool models: the tools that shape and hold: sanding block, kanna, Chinese plane, spokeshaves, mallets, hammers, drawknife, F-clamp.
# Planes and the block: origin under the middle of the sole, length along X. Hammers and mallets: head and handle where the old models had them,
# the handle running toward +Z.
from math import radians, pi, sin, cos, tan, tau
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
    """Cork sanding block, 110 × 66 × 34 mm, its edges rubbed round, a sheet of garnet paper wrapped under it and up both long sides,
    the ends folded over onto the top and lifting. Origin under the middle of the sole, length along X."""
    y0, y1, hz, R = 0.06, 3.46, 3.3, 0.45
    H = y1 - y0
    st = [(x, 6.6 - 2 * i, H - 2 * i, R - i * 0.6, 0, y0 + H / 2) for (x, i) in
          ((-5.5, 0.34), (-5.46, 0.15), (-5.36, 0.04), (-5.12, 0), (-3.6, 0), (-1.8, 0), (0, 0), (1.8, 0), (3.6, 0), (5.12, 0), (5.36, 0.04), (5.46, 0.15), (5.5, 0.34))]
    wobble(sloft(t, st, 'cork_fine', axis='x', k=4, grain='x'), 0.03, 0.55, 2.0)
    # the paper: a thin U round the block, offset 0.03 off the cork, its lips on the top curling up, more so toward the ends
    th, d, lip = 0.045, 0.04, 1.05

    def path(cl, cr):
        P = [(-(hz - R) + lip * s, y1 + d + cl * s * s) for s in (1.0, 0.6, 0.25)]
        for (cz, cy, a0) in ((-(hz - R), y1 - R, 90), (-(hz - R), y0 + R, 180), (hz - R, y0 + R, 270), (hz - R, y1 - R, 0)):
            P += arc(cz, cy, R + d, a0, a0 + 90, 4)
        P += [((hz - R) - lip * s, y1 + d + cr * s * s) for s in (0.25, 0.6, 1.0)]
        return P

    xs = [-4.95 + 10.4 * i / 13 for i in range(14)]
    rings = []
    for j, x in enumerate(xs):
        f = j / 13
        P = path(0.04 + 0.30 * f ** 3, 0.03 + 0.22 * (1 - f) ** 2.5)
        N = []
        for i in range(len(P)):
            a, b = Vector(P[max(i - 1, 0)]), Vector(P[min(i + 1, len(P) - 1)])
            tg = (b - a).normalized(); N.append(Vector((tg.y, -tg.x)))
        side = [(Vector(p) + n * th / 2) for p, n in zip(P, N)] + [(Vector(p) - n * th / 2) for p, n in reversed(list(zip(P, N)))]
        ragged = j in (0, 13)
        rings.append([(x + (0.07 * noise.noise(Vector((q.x * 3.1, q.y * 2.3, j))) if ragged else 0.0), q.y, q.x) for q in side])
    t.loft(rings, 'sandpaper', grain='z', sharp=50)


# ---------------------------------------------------------------------------------------------- the planes
@tool('kanna')
def kanna(t):
    """Japanese smoothing plane (hira-ganna, 70 mm): a low block of white oak, the thick wedge-shaped blade bedded at 38° and standing 5 cm proud of it,
    the chip breaker with its bent ears held down by a steel pin. Origin under the middle of the sole, length along X; it is pulled toward -X, and the
    blade leans back that way. The edge is at x = 4."""
    BED, FRONT, MX = radians(38), radians(72), 4.0
    dai = t.box((27.5, 3.6, 8.0), 'wood_oak', at=(0, 1.8, 0), bevel=0.14, seg=2, grain='x')
    bx_ = lambda y: MX - max(y, 0) / tan(BED)                 # where the bed is at height y, and the front wall of the escapement
    fx_ = lambda y: MX + 0.4 + max(y, 0) / tan(FRONT)
    t.cut(dai, t.hexa([(bx_(-0.3), -0.3, -3.55), (fx_(-0.3), -0.3, -3.55), (fx_(-0.3), -0.3, 3.55), (bx_(-0.3), -0.3, 3.55),
                       (bx_(4.0), 4.0, -3.55), (fx_(4.0), 4.0, -3.55), (fx_(4.0), 4.0, 3.55), (bx_(4.0), 4.0, 3.55)], 'wood_oak'))
    t.box((1.5, 0.012, 0.8), 'burn', at=(9.6, 3.606, 0), bevel=0)                               # the maker's brand, burned in
    t.box((0.5, 0.012, 0.5), 'burn', at=(11.2, 3.606, 0), bevel=0)
    with t.at((MX, 0, 0), (0, 0, pi / 2 - BED)):              # +Y runs up the bed, +X is the face that looks up and forward, Z is the width
        head = [(3.72, 9.2), (3.62, 10.0), (3.2, 10.62), (2.5, 10.9), (-2.5, 10.9), (-3.2, 10.62), (-3.62, 10.0), (-3.72, 9.2)]
        t.plate([(-3.5, 0.05), (3.5, 0.05)] + head, 0.72, 'steel_dark', plane='yz', at=(-0.18, 0, 0), bevel=0.1, seg=2, grain='y')    # the blade: forge-black, rounded at the head by the hammer
        t.plate([(-3.42, 0.4), (3.42, 0.4), (3.5, 8.3), (-3.5, 8.3)], 0.04, 'steel', plane='yz', at=(0.2, 0, 0), grain='y')           # its flat face, ground bright
        t.plate([(-2.2, 8.6), (2.2, 8.6), (2.0, 10.3), (-2.0, 10.3)], 0.03, 'iron', plane='yz', at=(0.2, 0, 0), grain='y')             # and the hollow worn by tapping it home
        t.plate([(-3.3, 0.7), (3.3, 0.7), (3.3, 7.0), (2.9, 7.5), (-2.9, 7.5), (-3.3, 7.0)], 0.3, 'steel_dark', plane='yz', at=(0.38, 0, 0), bevel=0.06, seg=1, grain='y')   # chip breaker
        t.bar([(0.7, 6.6, 0.02, 0, -0.14), (1.5, 6.6, 0.3)], 'steel', rot=(0, -pi / 2, 0), at=(0.38, 0, 0))                           # its ground bevel
        for s in (-1, 1):                                     # its two ears, bent over to bear on the blade
            t.box((0.5, 0.9, 0.9), 'steel_dark', at=(0.22, 7.0, s * 2.8), rot=(0, 0, 0.5), bevel=0.12)
        t.cyl(0.27, 7.5, 'steel', at=(0.84, 3.3, 0), axis='z', n=12)                                                                  # the pin that holds it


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


# ---------------------------------------------------------------------------------------------- mallets and hammers
@tool('mallet')
def mallet(t):
    """Joiner's mallet, beech: the head's faces angled toward the hand, chamfered all round; the handle tapers through the head and shows
    on the far side. Head across X centred at y = 6, handle toward +Z."""
    yc, a, b, hz = 6.0, 6.8, 5.4, 3.25

    def trap(y, d, c, m=4):                                     # the head's plan at height y: a trapezoid, its corners chamfered by c, set in by d
        P = [Vector((-(a - d), -(hz - d))), Vector((a - d, -(hz - d))), Vector((b - d, hz - d)), Vector((-(b - d), hz - d))]
        ins = [P[i] + (P[i - 1] - P[i]).normalized() * c for i in range(4)]
        out = [P[i] + (P[(i + 1) % 4] - P[i]).normalized() * c for i in range(4)]
        ring = []
        for i in range(4):
            ring += [ins[i], out[i]] + [out[i].lerp(ins[(i + 1) % 4], j / m) for j in range(1, m)]
        crown = 1 + 0.022 * (1 - ((y - yc) / 3.5) ** 2)         # the striking faces a little rounded by use
        return [(p.x * crown, y, p.y) for p in ring]
    head = t.loft([trap(y, d, c) for (y, d, c) in ((yc - 3.5, 0.42, 0.28), (yc - 3.08, 0, 0.5), (yc - 1.8, 0, 0.5), (yc, 0, 0.5), (yc + 1.8, 0, 0.5),
                                                    (yc + 3.08, 0, 0.5), (yc + 3.5, 0.42, 0.28))], 'wood_beech', grain='x', sharp=30)
    wobble(head, 0.035, 0.7, 1.0)
    st = [(-3.32, 3.5, 2.2, 0.2, 0, yc), (3.25, 3.0, 2.2, 0.2, 0, yc), (5.0, 2.82, 2.12, 0.24, 0, yc), (12.0, 2.62, 2.0, 0.3, 0, yc),
          (17.5, 2.8, 2.08, 0.55, 0, yc), (23.5, 3.25, 2.3, 0.85, 0, yc), (27.6, 3.4, 2.36, 0.95, 0, yc), (28.6, 3.1, 2.1, 0.9, 0, yc),
          (29.05, 2.4, 1.5, 0.66, 0, yc)]
    wobble(sloft(t, st, 'wood_beech', axis='z', k=3, grain='z'), 0.02, 0.8, 2.0)


@tool('hammer')
def hammer(t):
    """Claw hammer, 16 oz: forged head with a bell face, neck, cheeks round the eye and a curved split claw; hickory handle, oval and
    swelling to the butt, wedged in the eye. Head along X (face at +X) centred at y = 2.6, handle toward +Z."""
    yc = 2.6
    side = spline([(2.0, -1.05), (1.45, -1.3), (1.45, -1.3), (-1.3, -1.3), (-2.6, -1.2), (-4.0, -0.85), (-5.4, -0.15), (-6.6, 0.85), (-7.5, 2.0), (-7.9, 2.75),
                   (-7.6, 2.95), (-6.6, 2.1), (-5.4, 1.45), (-4.2, 1.15), (-3.1, 1.2), (-2.2, 1.6), (-1.6, 2.2), (-1.35, 2.9), (-1.15, 3.1), (-1.15, 3.1),
                   (1.15, 3.1), (1.15, 3.1), (1.35, 2.9), (1.55, 2.0), (2.0, 1.05)], 3, closed=True)
    thk = lambda u, v: 2.5 if u > -1.8 else max(1.4, 2.5 - (-1.8 - u) * 0.18)
    head = t.carve(side, thk, 'steel_dark', at=(0, yc, 0), plane='xz', round=lambda u, v: 0.32 + 0.14 * min(1.0, max(0.0, (-1.8 - u) / 3.0)), grid=0.34)
    t.cut(head, t.hexa([(-2.7, yc - 0.04, -2.5), (-2.7, yc + 0.04, -2.5), (-2.7, yc + 0.04, 4.0), (-2.7, yc - 0.04, 4.0),
                        (-8.6, yc - 0.42, -2.5), (-8.6, yc + 0.42, -2.5), (-8.6, yc + 0.42, 4.0), (-8.6, yc - 0.42, 4.0)], 'steel_dark'))   # the claw split
    t.lathe([(1.2, 1.4), (1.05, 2.2), (0.98, 3.0), (1.1, 3.7), (1.38, 4.3), (1.47, 4.7), (1.47, 4.95), (0, 4.95)], 'steel_dark', at=(0, yc, 0), axis='x', n=24, smooth=2)   # neck and bell
    t.lathe([(1.47, 4.93), (1.47, 4.98), (1.36, 5.18), (1.1, 5.3), (0.6, 5.36), (0, 5.38)], 'steel', at=(0, yc, 0), axis='x', n=24, sharp=40)  # the face, polished
    t.cyl(0.52, 4.3, 'wood_ash', at=(0, yc, 0.83), axis='z', oval=2.15, n=16)                                # the handle in the eye
    t.box((1.9, 0.07, 0.04), 'wood_rose', at=(0, yc, -1.335), bevel=0)                                      # the wooden wedge's line
    t.box((0.15, 0.92, 0.07), 'steel', at=(0.3, yc, -1.33), rot=(0, 0, 0.12), bevel=0.02)                   # the steel cross wedge
    ctrl = [(0, yc, 2.6, 1.05, 0.52), (0.05, yc, 7, 0.9, 0.56), (0.15, yc, 13, 0.86, 0.62), (0.15, yc, 19, 0.98, 0.68),
            (0.05, yc, 24.5, 1.2, 0.72), (-0.1, yc, 27.2, 1.28, 0.7), (-0.15, yc, 28.0, 1.18, 0.68)]
    sweep_s(t, ctrl, 'wood_ash', k=5, n=16, grain='z')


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
