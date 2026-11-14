# Kerf · tool models: measuring and marking. Rules and squares lie flat with their graduated face up; that face is a piece of its
# own with a 'decal_*' material, which carries the engraved or printed scale.
import lib
from math import radians, pi, sin, cos, tau, copysign, sqrt, hypot
from lib import tool, arc, spline, fillet, teeth

lib.MATS['burn'] = dict(c=0x2a1b12, m=0, r=0.85)                                                  # a maker's mark burned into the wood
lib.MATS['wood_lacq'] = dict(c=0xf2a684, m=0, r=0.28, col='rose_c', tile=(20, 10))          # rosewood under a clear red-brown lacquer


def rrect(x0, y0, x1, y1, r, n=3):
    """A rectangle with rounded corners, going round anticlockwise."""
    return arc(x1 - r, y1 - r, r, 0, 90, n) + arc(x0 + r, y1 - r, r, 90, 180, n) + arc(x0 + r, y0 + r, r, 180, 270, n) + arc(x1 - r, y0 + r, r, 270, 360, n)


def ring(cx, cy, r, n=12, r2=None):
    """A circle of n points; with r2, every other point sits at that radius (knurling, a star)."""
    return [(cx + (r2 if r2 and i % 2 else r) * cos(tau * i / n), cy + (r2 if r2 and i % 2 else r) * sin(tau * i / n)) for i in range(n)]


def dense(pts, step):
    """A closed outline with points added along its long straight runs, so that carve() rounds them evenly."""
    out = []
    m = len(pts)
    for i in range(m):
        a, b = pts[i], pts[(i + 1) % m]
        L = hypot(b[0] - a[0], b[1] - a[1])
        if L < 1e-6: continue
        k = max(1, int(L / step + 0.999))
        out += [(a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k) for j in range(k)]
    return out


lib.MATS['brass_tarnished'] = dict(lib.MATS['brass'], c=0xd6ccb2)                                    # brass gone brown with years of hands


def nz2(u, v, s=0.0):
    """Smooth noise in about -0.7…0.7 over a plane, in waves about 3 cm long: the unevenness of a thing worn by hand."""
    from mathutils import noise, Vector
    return noise.noise(Vector((u / 3.0, v / 3.0, s)))


def phillips(t, r, mat, at, out):
    """A cross-head screw facing ±Z."""
    h = r * 0.42
    head = t.screw(r, mat, at=at, axis='z', out=out, slot=0, h=h)
    t.cut(head, t.box((r * 0.2, r * 2.4, h * 0.9), mat, at=(at[0], at[1], at[2] + out * h * 0.8), bevel=0))
    return head


# ============================================================================================== tape measure
@tool('tape')
def tape(t):
    """Retractable tape measure, 5 m × 19 mm, in the Stanley pattern: a yellow case round over the spring drum with a black rubber
    overmould over its crown and chin. It stands on its flat base behind the origin, its mouth at x = 0; the blade is out 14 cm along +X."""
    cx, cy, R, yb, e = -3.9, 3.66, 3.58, 0.08, 0.08            # the drum the case is built round, the base, the rubber's skin
    xf = cx + R

    def side(o):                                                # the case's side outline, grown by o
        return arc(xf - 0.5, yb + 0.5, 0.5 + o, 270, 360, 4) + arc(cx, cy, R + o, 0, 180, 30) + arc(cx - R + 1.1, yb + 1.1, 1.1 + o, 180, 270, 5)
    core = t.carve(dense(side(0), 0.35), 3.6, 'plastic_yellow', plane='xy', round=0.6, rim=2.4, grid=0.55)
    # the rubber: over the crown from the back round to the chin, its inner edge a circle round the label on each side
    ri = 2.2
    rub = [(-2.6, yb - e)] + arc(xf - 0.5, yb + 0.5, 0.5 + e, 270, 360, 4) + arc(cx, cy, R + e, 0, 166, 28) + arc(cx, cy, ri, 166, -56, 26) + [(-2.62, 1.15)]
    shoe = t.carve(dense(rub, 0.35), 3.6 + 2 * e, 'rubber', plane='xy', round=0.6 + e, rim=2.4, grid=0.48)
    for ob in (core, shoe):                                     # the mouth the blade comes out of
        t.cut(ob, t.box((1.5, 0.4, 2.08), 'rubber', at=(-0.42, 0.33, 0), bevel=0))
    t.box((0.12, 0.42, 2.1), 'plastic_black', at=(-1.1, 0.33, 0), bevel=0)
    t.box((0.5, 0.06, 2.0), 'chrome', at=(-0.5, 0.15, 0), bevel=0.01)                              # the wear plate the blade slides over
    for s in (-1, 1):                                           # grip ribs moulded in the rubber chin
        for i in range(4):
            t.box((0.13, 1.05, 0.08), 'rubber', at=(-1.85 + i * 0.27, 1.45, s * (1.8 + e)), rot=(0, 0, 0.35), bevel=0.035, seg=2)
    # label on the near side: black disc, the maker's yellow plate, a red band
    t.plate(ring(cx, cy, 2.0, 40), 0.06, 'plastic_black', plane='xy', at=(0, 0, 1.81), bevel=0.02, seg=1)
    t.plate(rrect(cx - 1.25, cy + 0.72, cx + 1.25, cy + 1.32, 0.08), 0.03, 'paint_yellow', plane='xy', at=(0, 0, 1.85))
    t.plate(rrect(cx - 0.2, cy + 0.12, cx + 1.6, cy + 0.52, 0.03), 0.03, 'paint_red', plane='xy', at=(0, 0, 1.85))
    t.plate(rrect(cx - 0.05, cy + 0.25, cx + 1.45, cy + 0.39, 0.02), 0.02, 'plastic_white', plane='xy', at=(0, 0, 1.87))
    t.plate(ring(cx, cy, 1.82, 40), 0.02, 'paint_yellow', plane='xy', at=(0, 0, 1.845), holes=[ring(cx, cy, 1.74, 40)])  # a fine ring round the label
    t.plate(rrect(cx - 1.0, cy - 1.3, cx + 0.6, cy - 1.15, 0.02), 0.02, 'plastic_white', plane='xy', at=(0, 0, 1.85))
    # the lock: a yellow housing let into the crown, a black ribbed slide on it
    a = radians(50)
    with t.at((cx + (R + e) * cos(a), cy + (R + e) * sin(a), 0), (0, 0, a - pi / 2)):
        t.box((2.4, 0.5, 2.3), 'plastic_yellow', at=(0, 0.02, 0), bevel=0.16, seg=2)
        t.box((1.9, 0.12, 0.55), 'plastic_black', at=(0, 0.25, 0), bevel=0.03)
        t.box((1.05, 0.42, 1.55), 'plastic_black', at=(0.35, 0.42, 0), bevel=0.15, seg=3)
        for i in range(5):
            t.box((0.07, 0.1, 1.25), 'plastic_black', at=(0.0 + i * 0.17, 0.64, 0), bevel=0.03)
    # far side: the belt clip, sprung away from the case at its foot, a rivet, two case screws, moulded ribs
    t.bar([(5.75, 0.95, 0.08, 0, -1.845), (5.5, 1.48, 0.08, 0, -1.845), (4.0, 1.55, 0.08, 0, -1.86), (2.4, 1.5, 0.08, 0, -1.98), (1.4, 1.42, 0.08, 0, -2.09),
           (1.0, 1.36, 0.08, 0, -2.22), (0.82, 1.3, 0.08, 0, -2.37)], 'steel_dark', at=(cx, 0, 0), ch=0.4)
    t.bar([(5.1, 0.32, 0.06, 0, -1.9), (3.6, 0.36, 0.06, 0, -1.92), (1.6, 0.32, 0.06, 0, -2.13)], 'steel_dark', at=(cx, 0, 0), ch=0.6)    # its pressed rib
    t.screw(0.26, 'chrome', at=(cx, 4.95, -1.92), axis='z', out=-1, slot=None, h=0.1)
    phillips(t, 0.2, 'steel_dark', (-6.45, 1.05, -1.8), -1)
    phillips(t, 0.2, 'steel_dark', (-2.95, 0.8, -1.8), -1)
    for i in range(4):
        t.box((1.3, 0.14, 0.07), 'plastic_yellow', at=(-6.05, 2.5 + i * 0.4, -1.82), bevel=0.03, seg=2)
    # the blade: spring steel, cupped across its width, enamelled yellow, with the printed face on top
    cup, hw = 0.12, 0.95
    zs = [hw * (2 * i / 10 - 1) for i in range(11)]

    def sec(x, y, th, w=1.0):
        lo = [(x, y + cup * (z * w / hw) ** 2, z * w) for z in zs]
        return [(p[0], p[1] + th, p[2]) for p in lo] + lo[::-1]
    t.loft([sec(-1.05, 0.2, 0.018), sec(14.0, 0.2, 0.018)], 'paint_yellow', grain='x')
    face = t.loft([sec(0, 0.218, 0.006), sec(14.0, 0.218, 0.006)], 'decal_tape')
    t.decal(face, (0, 0.95), (14, -0.95))
    # the end hook: a tab riveted to the blade through slotted holes, turned down square at the end
    t.loft([sec(12.45, 0.224, 0.045, 0.5), sec(12.6, 0.224, 0.045, 0.86), sec(12.75, 0.224, 0.045, 0.95), sec(14.0, 0.224, 0.045, 0.97)], 'chrome', grain='x')
    for z in (-0.42, 0.42):
        t.screw(0.13, 'chrome', at=(13.3, 0.269 + cup * (z / hw) ** 2, z), axis='y', out=1, slot=None, h=0.06)
        t.screw(0.11, 'chrome', at=(13.3, 0.2 + cup * (z / hw) ** 2, z), axis='y', out=-1, slot=None, h=0.04)
    t.cyl(0.05, 1.96, 'chrome', at=(14.0, 0.33, 0), axis='z', n=8)
    t.plate(rrect(-1.15, -0.64, 1.15, 0.38, 0.2, 3), 0.065, 'chrome', plane='yz', at=(14.035, 0, 0), holes=[rrect(-0.1, -0.5, 0.1, -0.16, 0.09, 2)])
    t.plate([(-1.15, 0.38), (1.15, 0.38), (0.98, 0.05), (-0.98, 0.05)], 0.06, 'chrome', plane='yz', at=(14.1, 0, 0), bevel=0)     # the stiffening lip


# ============================================================================================== sashigane
@tool('sashigane')
def sashigane(t):
    """Japanese carpenter's square 指矩, 50 × 25 cm, stainless. Flat on the bench, outer corner at the origin, long arm along +X, short arm along +Z."""
    th, f = 0.115, 0.015
    out = [(0, 0), (50, 0), (50, 1.42), (49.92, 1.5), (1.5, 1.5), (1.5, 24.92), (1.42, 25), (0, 25)]
    t.plate(out, th, 'steel', plane='xz', at=(0, th / 2, 0), grain='x')
    long = t.box((50, f, 1.5), 'decal_sashi', at=(25, th + f / 2, 0.75), bevel=0)
    t.decal(long, (0, 1.5), (50, 0))
    short = t.box((1.5, f, 23.5), 'decal_sashi', at=(0.75, th + f / 2, 13.25), bevel=0)
    t.decal(short, (0, 0), (50, 1.5), axes=('z', 'x'))            # along the inner edge here, so that the figures read true and not as in a mirror
    # the back: plain ground steel with the maker's stamp at the heel
    t.box((0.9, 0.006, 0.5), 'steel_dark', at=(4.2, -0.002, 0.75), bevel=0)


# ============================================================================================== Lu Ban ruler
@tool('luban')
def luban(t):
    """Lu Ban ruler 鲁班尺, 42.9 × 5 cm: a slat of lacquered rosewood, its printed face up, brass caps on both ends, a hanging hole.
    Flat, from the origin along +X."""
    th, e = 0.48, 0.08
    out = rrect(0, -2.5, 42.9, 2.5, 0.12, 2)
    hole = ring(41.75, 0, 0.3, 16)
    t.plate(out, th, 'wood_lacq', plane='xz', at=(0, th / 2, 0), holes=[hole], bevel=e, seg=2, grain='x')
    face = t.plate(rrect(e * 0.6, -2.5 + e * 0.6, 42.9 - e * 0.6, 2.5 - e * 0.6, 0.08, 2), 0.012, 'decal_luban', plane='xz', at=(0, th + 0.004, 0), holes=[hole])
    t.decal(face, (0, 2.5), (42.9, -2.5))
    # brass caps folded over each end, pinned through
    for x0, s in ((0, 1), (42.9, -1)):
        u = [(0.62, -0.03), (0.62, 0.0), (0.0, 0.0), (0.0, th + 0.03), (0.62, th + 0.03), (0.62, th + 0.06), (-0.04, th + 0.06), (-0.04, -0.03)]
        t.plate([(x0 + s * x, y) for (x, y) in u], 5.06, 'brass', plane='xy', bevel=0.012, seg=1)
        for z in (-1.6, 1.6):
            t.screw(0.09, 'brass', at=(x0 + s * 0.32, th + 0.06, z), axis='y', out=1, slot=None, h=0.03)
    t.plate(ring(41.75, 0, 0.35, 16), th + 0.04, 'brass', plane='xz', at=(0, th / 2, 0), holes=[hole])           # the eyelet lining the hole,
    for y in (-0.005, th + 0.022):                                                                           # flanged on both faces
        t.plate(ring(41.75, 0, 0.45, 16), 0.03, 'brass', plane='xz', at=(0, y, 0), holes=[hole], bevel=0.01, seg=1)


# ============================================================================================== steel rule
@tool('rulet')
def rulet(t):
    """Steel rule, 1 m × 32 mm × 1 mm, flat and centred on the origin. The zero end is cut square (rounded only enough not to cut the
    hand), the far end rounded with a hanging hole."""
    out = arc(49.6, 1.2, 0.4, 0, 90, 4) + arc(-49.9, 1.5, 0.1, 90, 180, 2) + arc(-49.9, -1.5, 0.1, 180, 270, 2) + arc(49.6, -1.2, 0.4, 270, 360, 4)
    hole = ring(48.6, 0, 0.3, 16)
    t.plate(out, 0.085, 'steel', plane='xz', at=(0, 0.0425, 0), holes=[hole], grain='x')
    face = t.plate(out, 0.015, 'decal_rule', plane='xz', at=(0, 0.0925, 0), holes=[hole])
    t.decal(face, (-50, 1.6), (50, -1.6))


# ============================================================================================== vernier caliper
def _jaw(t, xf, s, st, y0, y1):
    """An outside jaw as a loft of sections along Z. xf: its measuring face; s: the side its body lies on (-1 or +1).
    st: (z, width from the face, size of the ground bevel at the face, how much thinner each side)."""
    rings = []
    for (z, w, cf, ins) in st:
        a, b = y0 + ins, y1 - ins
        cf = min(cf, w * 0.45, (b - a) * 0.45); cb = min(0.03, w * 0.3)
        o = [(0, a + cf), (0, b - cf), (cf, b), (w - cb, b), (w, b - cb), (w, a + cb), (w - cb, a), (cf, a)]
        rings.append([(xf + s * u, y, z) for (u, y) in o])
    return t.loft(rings, 'steel', grain='z', sharp=30)


def _knife(t, xf, s, st, y0, y1):
    """An inside jaw: knife-edged at its measuring face xf (the face looks away from the body, which lies toward s).
    st: (z, width from the face, extension the other way where it grows out of the head or the slider)."""
    rings = []
    for (z, w, ex) in st:
        k = 0.1 if ex < 0.02 else 0.03
        o = [(-ex, y0 + k * 0.4), (-ex + k, y0), (w, y0), (w, y1), (-ex + k, y1), (-ex, y1 - k * 0.4)]
        rings.append([(xf + s * u, y, z) for (u, y) in o])
    return t.loft(rings, 'steel', grain='z', sharp=30)


@tool('caliper')
def caliper(t):
    """Vernier caliper, 200 mm, satin stainless, open at 30 mm. Flat, beam along +X from the origin, the fixed jaw's measuring face at
    x = 2 (the scale's zero), outside jaws toward +Z, inside jaws toward -Z, the depth rod out of the far end."""
    y0, y1 = 0.1, 0.42                                          # the beam and the jaws
    xs = 5.0                                                    # the sliding jaw's measuring face: 30.0 mm
    beam = [(0, -0.8), (23.8, -0.8)] + arc(23.8, -0.6, 0.2, 270, 360, 3)[1:] + arc(23.8, 0.6, 0.2, 0, 90, 3) + [(0, 0.8)]
    t.plate(beam, y1 - y0, 'steel', plane='xz', at=(0, (y0 + y1) / 2, 0), bevel=0.015, seg=1, grain='x')
    face = t.box((24, 0.012, 1.6), 'decal_caliper', at=(12, y1 + 0.006, 0), bevel=0)
    t.decal(face, (0, 0.8), (24, -0.8))
    t.screw(0.13, 'steel', at=(23.35, y1 + 0.012, 0.1), axis='y', out=1, slot=70, h=0.05)          # the stop screw at the end of the beam
    # outside jaws: the fixed one out of the head, the sliding one out of the slider; each tapers to a knife-thin nib, its faces ground
    out = [(0.75, 2.0, 0.03, 0), (1.25, 2.0, 0.03, 0), (1.55, 1.82, 0.035, 0), (3.3, 1.02, 0.04, 0), (3.42, 0.94, 0.045, 0), (3.72, 0.46, 0.05, 0.0),
           (3.8, 0.42, 0.08, 0.03), (4.6, 0.36, 0.11, 0.06), (4.98, 0.3, 0.12, 0.08), (5.12, 0.14, 0.1, 0.09), (5.18, 0.03, 0.05, 0.1)]
    _jaw(t, 2.0, -1, out, y0, y1)
    _jaw(t, xs, 1, out, y0, y1)
    # inside jaws, crossed: the fixed one in the lower half of the thickness, the sliding one in the upper
    ins = [(-0.75, 0.95, 0.75), (-0.95, 0.93, 0.42), (-1.1, 0.9, 0.18), (-1.25, 0.86, 0.04), (-1.35, 0.84, 0.0), (-1.9, 0.68, 0), (-2.4, 0.46, 0),
           (-2.72, 0.22, 0), (-2.9, 0.03, 0)]
    _knife(t, 2.0, 1, ins, y0, 0.27)
    sl = [(-1.3, 0.95, 0.6), (-1.45, 0.92, 0.3), (-1.6, 0.88, 0.08), (-1.7, 0.86, 0.0)] + [(z, w, ex) for (z, w, ex) in ins if z < -1.75]
    _knife(t, xs, -1, sl, 0.27, 0.44)
    # the slider: a frame round the beam, open over the scale; the near body carries the jaw and the thumb rest, the far rail the vernier
    yt = 0.62
    near = [(xs, 0.42), (xs + 6.0, 0.42), (xs + 6.0, 1.0)] + spline([(xs + 5.95, 1.3), (xs + 5.65, 1.72), (xs + 5.1, 1.86), (xs + 4.55, 1.68), (xs + 4.2, 1.3)], 3) \
        + [(xs + 3.9, 1.16), (xs + 2.15, 1.16), (xs + 1.95, 1.3), (xs, 1.3)]
    t.plate(near, yt, 'steel', plane='xz', at=(0, yt / 2, 0), bevel=0.035, seg=2, grain='x')
    vb, vt = (-0.62, 0.46), (-1.18, yt)                         # the vernier's bevel, (z, y) at its two edges
    rail = lambda x: [(x, 0, -0.62), (x, vb[1], vb[0]), (x, vt[1], vt[0]), (x, yt, -1.4), (x, 0, -1.4)]
    t.loft([rail(xs - 0.5), rail(xs + 6.0)], 'steel', grain='x', sharp=30)
    t.box((6.0, 0.1, 2.7), 'steel', at=(xs + 3.0, 0.05, -0.1), bevel=0.02)                         # under the beam, closing the frame
    t.box((0.4, 0.2, 1.1), 'steel', at=(xs + 5.8, 0.5, -0.1), bevel=0.04)                           # the bridge at its right end
    nz, ny = 0.16 / 0.582, 0.56 / 0.582                         # the bevel's normal

    def onb(x, u, h):                                           # a point on the bevel, u = 0 at its lower edge, h above it
        return (x, vb[1] + (vt[1] - vb[1]) * u + ny * h, vb[0] + (vt[0] - vb[0]) * u + nz * h)
    xa, xb = xs - 0.32, xs + 5.25
    vern = t.hexa([onb(xa, 0, 0.002), onb(xa, 1, 0.002), onb(xa, 1, 0.01), onb(xa, 0, 0.01), onb(xb, 0, 0.002), onb(xb, 1, 0.002), onb(xb, 1, 0.01), onb(xb, 0, 0.01)], 'decal_vernier')
    t.decal(vern, (xs - 4.9 / 0.88 * 0.06, vb[0]), (xs + 4.9 / 0.88 * 0.94, vt[0]))
    for (x, z) in ((xs - 0.2, -1.29), (xs + 5.62, -1.29), (xs + 1.0, 0.8), (xs + 3.3, 0.8)):          # the screws that hold the gib and the plate
        t.screw(0.1, 'steel', at=(x, yt, z), axis='y', out=1, slot=(x * 47) % 180, h=0.04)
    for i in range(7):                                          # the thumb rest's serrations
        x = xs + 4.62 + i * 0.19
        t.box((0.08, 0.09, 0.52 - abs(i - 3) * 0.04), 'steel', at=(x, yt + 0.035, 1.42 + 0.06 * (1 - abs(i - 3) / 3)), bevel=0.025)
    # the lock screw on the far edge, knurled
    xl = xs + 4.75
    t.cyl(0.11, 0.2, 'steel', at=(xl, 0.34, -1.5), axis='z', n=10)
    t.cyl(0.32, 0.28, 'steel', at=(xl, 0.34, -1.74), axis='z', flute=(18, 0.1), bevel=0.04)
    t.lathe([(0.28, 0), (0.22, 0.06), (0, 0.08)], 'steel', at=(xl, 0.34, -1.88), axis='z', rot=(pi, 0, 0), n=16)
    # the depth rod, out of the end of the beam as far as the jaws are open
    t.box((3.4, 0.12, 0.36), 'steel', at=(23.6 + 1.5, 0.18, 0), bevel=0.012)
    t.box((0.6, 0.12, 0.2), 'steel', at=(26.7, 0.18, 0.08), bevel=0.012)


# ============================================================================================== sliding bevel
@tool('bevel')
def bevel(t):
    """Sliding T-bevel: rosewood stock with a brass nose and end cap and brass wear strips along the slot, lying on its side from the
    origin along +X; the slotted blade, blued, swung out toward -Z and locked by a brass wing nut on the pivot."""
    lo, hi = (0.0, 0.62), (0.78, 1.4)                           # the two cheeks, the blade's slot between them
    for (a, b) in (lo, hi):
        t.plate(rrect(2.3, -1.2, 13.7, 1.2, 0.05, 1), b - a, 'wood_rose', plane='xz', at=(0, (a + b) / 2, 0), bevel=0.07, seg=2, grain='x')
        nose = arc(1.2, 0, 1.2, 90, 270, 12) + [(2.36, -1.2), (2.36, 1.2)]
        t.plate(nose, b - a, 'brass', plane='xz', at=(0, (a + b) / 2, 0), bevel=0.05, seg=2)
        for s in (-1, 1):                                       # wear strips lining the mouth of the slot
            y = b - 0.07 if a == 0 else a + 0.07
            t.box((11.3, 0.12, 0.05), 'brass', at=(8.0, y, s * 1.19), bevel=0.012)
    end = spline([(13.65, -1.2), (14.6, -1.2), (14.95, -0.7), (15.05, 0), (14.95, 0.7), (14.6, 1.2), (13.65, 1.2)], 3)
    t.plate(end, 1.4, 'brass', plane='xz', at=(0, 0.7, 0), bevel=0.08, seg=2)                       # end cap
    t.box((1.6, 0.16, 2.3), 'brass', at=(13.2, 0.7, 0), bevel=0)                                    # the spacer closing the slot
    for x in (6.2, 10.8):                                       # rivets through both cheeks, with diamond escutcheons
        for y, s in ((1.4, 1), (0.0, -1)):
            t.plate([(x - 0.42, 0), (x, 0.26), (x + 0.42, 0), (x, -0.26)], 0.03, 'brass', plane='xz', at=(0, y + s * 0.012, 0), bevel=0)
            t.screw(0.14, 'brass', at=(x, y + s * 0.025, 0), axis='y', out=s, slot=None, h=0.05)
    for z in (-0.7, 0.7):
        t.screw(0.1, 'brass', at=(1.95, 1.4, z), axis='y', out=1, slot=None, h=0.035)
        t.screw(0.1, 'brass', at=(1.95, 0.0, z), axis='y', out=-1, slot=None, h=0.035)
    # the blade, turning on the pivot bolt in its slot; 45° at its far end
    with t.at((1.2, 0.7, 0), (0, 0.55, 0)):
        out = arc(-2.3, 0, 1.0, 90, 270, 10) + [(20.8, -1.0), (18.8, 1.0)]
        slot = arc(9.0, 0, 0.27, -90, 90, 5) + arc(-1.7, 0, 0.27, 90, 270, 5)
        t.plate(out, 0.13, 'steel_dark', plane='xz', holes=[slot], grain='x')
    # pivot: a slotted brass head under, a washer and a wing nut on top
    t.screw(0.42, 'brass', at=(1.2, 0.0, 0), axis='y', out=-1, slot=30, h=0.12)
    t.cyl(0.55, 0.06, 'brass', at=(1.2, 1.43, 0), n=20, bevel=0.015)
    t.cyl(0.16, 0.7, 'brass', at=(1.2, 1.8, 0), n=10)
    with t.at((1.2, 0, 0), (0, 0.35, 0)):
        t.lathe([(0.44, 1.46), (0.44, 1.52), (0.38, 1.58), (0.33, 1.95), (0.3, 2.04), (0.2, 2.08)], 'brass', n=18)
        wing = spline([(0.25, 1.5), (0.6, 1.62), (0.9, 1.9), (1.02, 2.22), (0.92, 2.42), (0.7, 2.38), (0.45, 2.12), (0.24, 2.0),
                       (-0.24, 2.0), (-0.45, 2.12), (-0.7, 2.38), (-0.92, 2.42), (-1.02, 2.22), (-0.9, 1.9), (-0.6, 1.62), (-0.25, 1.5)], 3, closed=True)
        t.plate(wing, 0.16, 'brass', plane='xy', bevel=0.06, seg=2)


# ============================================================================================== ink line
def _hull_st():
    """The hull of the 墨斗 as stations (z, half width, bottom, top) from the nose to the tail."""
    return spline([(5.0, 0.55, 2.4, 3.45), (5.45, 1.25, 1.45, 3.95), (6.2, 2.15, 0.65, 4.3), (7.4, 2.8, 0.25, 4.5), (8.8, 3.0, 0.15, 4.55), (10.2, 2.85, 0.15, 4.5),
                   (11.4, 2.3, 0.25, 4.2), (12.4, 1.72, 0.35, 3.85), (13.4, 1.75, 0.3, 4.15), (14.6, 1.85, 0.2, 4.5), (15.8, 1.88, 0.2, 4.6), (17.0, 1.82, 0.3, 4.45),
                   (18.0, 1.62, 0.55, 4.05), (18.8, 1.2, 1.1, 3.6), (19.25, 0.55, 1.8, 3.2)], 2)


def _hull_at(z):
    st = _hull_st()
    for a, b in zip(st, st[1:]):
        if a[0] <= z <= b[0]:
            k = (z - a[0]) / (b[0] - a[0])
            return [a[i] + (b[i] - a[i]) * k for i in range(4)]
    return list(st[0] if z < st[0][0] else st[-1])


@tool('modou')
def modou(t):
    """Chinese ink line 墨斗: a hardwood boat carved with an ink well in front and the reel behind, its tail curled up in a scroll.
    The line runs from the reel through the inked silk in the well, out of an eyelet in the nose to a pin at the origin."""
    P, Q = 4.0, 2.3                                             # the section: a flat-ish deck, a round bilge

    def sec(z, w, lo, hi, n=18):
        out = []
        for i in range(n):
            a = tau * i / n
            p = P if sin(a) > 0 else Q
            out.append((w * copysign(abs(cos(a)) ** (2 / p), cos(a)), (lo + hi) / 2 + (hi - lo) / 2 * copysign(abs(sin(a)) ** (2 / p), sin(a)), z))
        return out

    def top(x, z, below=0.0):                                   # the hull's upper surface at (x, z)
        w, lo, hi = _hull_at(z)[1:]
        k = min(1.0, abs(x) / w)
        return (lo + hi) / 2 + (hi - lo) / 2 * (1 - k ** P) ** (1 / P) - below

    def side_x(y, z):                                           # where the hull's side is at height y
        w, lo, hi = _hull_at(z)[1:]
        k = (y - (lo + hi) / 2) / ((hi - lo) / 2); p = P if k > 0 else Q
        k = min(1.0, abs(k))
        return w * (1 - k ** p) ** (1 / p)
    hull = t.loft([sec(*s) for s in _hull_st()], 'wood_rose', grain='z')
    t.cut(hull, t.ball(1, 'wood_rose', at=(0, 4.55, 8.8), scale=(2.2, 3.0, 2.4), n=16))             # the ink well
    rz, ry = 15.3, 3.6                                          # the reel's axle
    t.cut(hull, t.box((1.44, 6, 4.9), 'wood_rose', at=(0, 4.0, rz), bevel=0))                       # the slot the reel turns in
    # a rolled lip round the well, and a carved bead along each side under the deck
    lip = [(2.32 * cos(a), 0, 8.8 + 2.52 * sin(a)) for a in (tau * i / 40 for i in range(40))]
    t.tube([(x, top(x, z) - 0.04, z) for (x, _, z) in lip], 0.15, 'wood_rose', closed=True, n=8)
    for s in (-1, 1):
        path = [(s * (side_x(top(0, z) - 0.55, z) + 0.01), top(0, z) - 0.55, z) for z in [6.3 + 0.4 * i for i in range(30)]]
        t.tube(path, 0.08, 'wood_rose', n=6)
        # waves carved in low relief along the bowl: a running crest with two curls breaking off it
        on = lambda z, y: (s * (side_x(y, z) + 0.035), y, z)
        crest = [(6.4 + 0.25 * i, 1.75 + 0.32 * sin(0.25 * i * 1.25 + 0.6) + 0.04 * i) for i in range(22)]
        t.tube([on(z, y) for (z, y) in crest], 0.065, 'wood_rose', n=6)
        for (zc, yc, r0) in ((7.7, 2.75, 0.55), (10.0, 2.8, 0.5)):
            curl = [(zc + r0 * (1 - k / 30) * cos(pi * 1.1 - tau * 1.3 * k / 30), yc + r0 * (1 - k / 30) * sin(pi * 1.1 - tau * 1.3 * k / 30)) for k in range(25)]
            t.tube([on(z, y) for (z, y) in [(zc - r0 * 1.6, yc - 0.75)] + curl], [0.04] + [0.07 - 0.03 * k / 24 for k in range(25)], 'wood_rose', n=6)
        low = [(6.6 + 0.3 * i, 1.05 + 0.18 * sin(0.3 * i * 1.6)) for i in range(17)]
        t.tube([on(z, y) for (z, y) in low], 0.05, 'wood_rose', n=6)
    # the tail rises and curls forward in a scroll
    scroll = spline([(0, 2.6, 18.4), (0, 3.4, 19.1), (0, 4.25, 19.35), (0, 4.95, 19.1), (0, 5.2, 18.6), (0, 4.95, 18.15), (0, 4.5, 18.15), (0, 4.32, 18.5),
                     (0, 4.5, 18.75)], 3)
    m = len(scroll)
    t.sweep(scroll, [0.42 - 0.24 * i / (m - 1) for i in range(m)], 'wood_rose', squash=[2.2 - 0.5 * i / (m - 1) for i in range(m)], up=(1, 0, 0), n=12)
    # the inked silk wad in the well, and the eyelet in the nose
    t.ball(1, 'ink', at=(0, 2.1, 8.8), scale=(2.2, 0.36, 2.4), n=16)
    for (x, z, a, b) in ((0.6, 9.6, 0.9, 0.8), (-0.65, 8.0, 0.8, 0.95), (0.5, 7.9, 0.6, 0.55), (-0.5, 9.9, 0.55, 0.6)):
        t.ball(1, 'ink', at=(x, 2.38, z), scale=(a, 0.08, b), n=10)
    t.tube([(0.2 * cos(a), 3.05 + 0.2 * sin(a), 5.05) for a in (tau * i / 12 for i in range(12))], 0.055, 'brass', closed=True, n=6)
    # the reel: two spoked flanges on a hub, the line wound between them
    win = [arc(rz, ry, 1.9, a + 10, a + 50, 4) + arc(rz, ry, 0.85, a + 50, a + 10, 2) for a in range(0, 360, 60)]
    for s in (-1, 1):
        t.plate(ring(rz, ry, 2.3, 28), 0.18, 'wood_rose', plane='yz', at=(s * 0.55, 0, 0), holes=win, bevel=0.04, seg=1, grain='y')
    t.cyl(1.28, 0.92, 'cord_black', at=(0, ry, rz), axis='x', n=20)
    t.cyl(0.38, 1.36, 'wood_rose', at=(0, ry, rz), axis='x', n=12, bevel=0.05)
    t.cyl(0.13, 4.3, 'steel_dark', at=(0.15, ry, rz), axis='x', n=8)
    for s in (-1, 1):
        t.cyl(0.32, 0.08, 'brass', at=(s * (side_x(ry, rz) + 0.02), ry, rz), axis='x', n=14, bevel=0.02)   # washers where the axle comes through
    # the crank: an iron arm on the axle, a turned knob
    xc = side_x(ry, rz) + 0.18
    cr = [(rz - 0.3, ry + 0.25), (rz + 0.35, ry + 0.25), (rz + 1.75, ry - 1.05), (rz + 1.75, ry - 1.55), (rz + 1.25, ry - 1.55), (rz - 0.3, ry - 0.22)]
    t.plate(fillet(cr, 0.22, 3, closed=True), 0.14, 'steel_dark', plane='yz', at=(xc, 0, 0), bevel=0.03, seg=1)
    t.screw(0.2, 'steel_dark', at=(xc + 0.07, ry, rz), axis='x', out=1, slot=None, h=0.09)
    t.lathe([(0.1, 0), (0.22, 0.12), (0.26, 0.5), (0.3, 0.95), (0.26, 1.25), (0.14, 1.36), (0, 1.38)], 'wood_rose', at=(xc + 0.07, ry - 1.3, rz + 1.5), axis='x', n=14, smooth=2)
    # the line: off the reel, under the bulkhead, through the silk and out of the nose to the pin
    line = spline([(0, ry + 1.28, rz - 0.15), (0, 4.4, 13.4), (0, 3.6, 12.3), (0, 2.95, 11.0), (0, 2.62, 9.9), (0, 2.6, 8.2), (0, 2.85, 6.6), (0, 3.05, 5.3),
                   (0, 3.0, 4.6)], 3)
    t.tube(line, 0.045, 'cord_black', n=6)
    t.tube([(0, 3.0, 4.6), (0, 2.25, 0.18)], 0.045, 'cord_black', n=6)
    # the pin the line ends in: a steel point in a turned peg
    t.lathe([(0, 0), (0.05, 0.3), (0.07, 0.9), (0.07, 1.1)], 'steel', n=8)
    t.lathe([(0.1, 1.05), (0.2, 1.15), (0.19, 1.45), (0.29, 1.8), (0.31, 2.1), (0.25, 2.35), (0.12, 2.47), (0, 2.49)], 'wood_rose', n=12, smooth=2)


# ============================================================================================== marking gauge
@tool('kebiki')
def kebiki(t):
    """Japanese marking gauge 罫引: a wide oak fence, the beam through its mortise along +Z, locked by a wedge driven in from behind;
    the knife let into the near end of the beam, its point at the origin."""
    # the beam, its long corners eased, its ends chamfered
    t.bar([(-0.62, 1.3, 1.6), (-0.45, 1.6, 1.9), (19.0, 1.6, 1.9), (19.4, 1.25, 1.55)], 'wood_oak', at=(0, 1.3, 0), axis='z', ch=0.22, grain='z')
    # the knife: a small spear-pointed blade, bevelled on the side away from the fence, through the beam and wedged
    t.bar([(0.0, 0.04, 0.02, 0, 0.035), (0.32, 0.56, 0.1, 0, 0.0), (2.7, 0.56, 0.1)], 'steel', grain='y')
    t.box((0.6, 0.06, 0.12), 'steel_dark', at=(0, 2.73, 0), bevel=0.02)
    t.box((0.5, 0.26, 0.42), 'wood_rose', at=(0, 2.35, 0.27), bevel=0.04, taper=('-z', 1.0, 0.4))   # the wedge that holds the knife
    # the fence, with coved shoulders, its edges eased; the mortise for the beam and the wedge
    cove = spline([(4.35, 1.25), (3.35, 1.45), (2.55, 2.1), (2.05, 3.1), (1.85, 4.0)], 3)
    half = [(4.6, 1.0)] + cove + [(1.5, 4.3)]
    body =arc(-4.35, -1.15, 0.25, 180, 270, 2) + arc(4.35, -1.15, 0.25, 270, 360, 2) + half + [(-x, y) for (x, y) in reversed(half)]
    mort = [(-0.82, 0.33), (0.82, 0.33), (0.82, 2.95), (-0.82, 2.95)]
    t.plate(body, 2.6, 'wood_oak', plane='xy', at=(0, 0, 7.0), holes=[mort], bevel=0.14, seg=2, grain='x')
    # the wedge: thin end just through the fence's face, the thick end standing out behind, its head chamfered from tapping
    t.bar([(5.4, 1.5, 0.2, 0, 0.1), (10.4, 1.5, 0.95, 0, 0.475), (10.75, 1.3, 0.8, 0, 0.45)], 'wood_rose', at=(0, 2.25, 0), axis='z', ch=0.25, grain='z')
    # the maker's brand, burned into the back of the fence and the top of the beam
    for (u, v, d, pl) in ((2.9, 0.2, 8.31, 'xy'), (0, 16.5, 2.26, 'xz')):                       # (u, v): its centre in the plate's plane, d: off it
        at = (0, d, 0) if pl == 'xz' else (0, 0, d)
        t.plate(rrect(u - 0.42, v - 0.6, u + 0.42, v + 0.6, 0.2, 2), 0.012, 'burn', plane=pl, at=at, holes=[rrect(u - 0.33, v - 0.51, u + 0.33, v + 0.51, 0.14, 2)])
        for (dx, dy, w, h) in ((0, 0.28, 0.44, 0.07), (0, 0.0, 0.07, 0.62), (0, -0.25, 0.4, 0.07), (-0.14, 0.05, 0.07, 0.3), (0.14, 0.05, 0.07, 0.3)):
            t.plate(rrect(u + dx - w / 2, v + dy - h / 2, u + dx + w / 2, v + dy + h / 2, 0.02, 1), 0.012, 'burn', plane=pl, at=at)


# ============================================================================================== try square
@tool('trysquare')
def trysquare(t):
    """Try square, 300 mm, old: hangs on the wall in the XY plane, inside corner at the origin. The blade, old steel gone grey with a few
    rust freckles and the maker's stamp, runs along +X from a slot in the rosewood stock, which runs down along -Y with a brass face on its
    inner edge; three brass rivets through stock and blade. The stock knocked about, its arrises worn, its ends end grain."""
    t.wear = dict(rust=0.55, grime=0.6)
    bt = 0.15
    blade = [(-4.4, 0), (29.85, 0)] + arc(29.85, 0.15, 0.15, 270, 360, 2)[1:] + arc(29.85, 4.35, 0.15, 0, 90, 2) + [(-4.4, 4.5)]
    t.plate(blade, bt, 'steel_old', plane='xy', holes=[ring(28.4, 1.5, 0.32, 16)], grain='x', grid=0.85)    # its points carry the patina and rust
    face = t.box((30, 1.5625, 0.012), 'decal_sashi', at=(15, 4.5 - 1.5625 / 2, bt / 2 + 0.006), bevel=0)
    t.decal(face, (0, 4.5 - 1.5625), (50, 4.5), axes=('x', 'y'))
    t.mark('stamp_kerf', 2.4, 'mark_etch', at=(2.4, 1.55, bt / 2), plane='xy', lift=0.004)                       # the maker's stamp, struck by the stock
    t.mark('warranted', 2.6, 'mark_etch', at=(5.95, 1.4, bt / 2), plane='xy', lift=0.004)
    # the stock: rosewood, sawn square and its arrises rounded by years of hands, the foot's corner knocked off; it stops a hair below
    # the blade, so that the blade's edge shows in its slot across the top end
    out = fillet([(-5, -13.5 + 0.4), (-4.6, -13.5), (-0.15, -13.5), (-0.15, 4.48), (-5, 4.48)], 0.12, 2, closed=True)
    stock = t.carve(dense(out, 0.45), 1.8, 'wood_rose', plane='xy', round=lambda u, v: 0.2 + 0.1 * (0.5 + nz2(u, v)), rim=1.3, grid=0.42, grain='y')
    t.dense(stock, 0.5)
    t.dent(stock, 14, 0.42, 0.05, seed=3)                                                      # knocks from the bench and the tool chest
    t.dent(stock, 8, 0.3, 0.05, seed=4, where=lambda x, y, z: abs(z) > 0.6 or y > 4.2 or y < -13.2)   # and the arrises bruised
    t.rough(stock, 0.006, 1.6, seed=2.0)
    # the brass face, the side that rides the work: tarnished brown, rubbed bright along its arrises
    t.box((0.16, 13.5, 1.8), 'brass_tarnished', at=(-0.08, -6.75, 0), bevel=0.03, edge='brass')
    t.box((0.16, 4.48, 0.82), 'brass_tarnished', at=(-0.08, 2.24, 0.49), bevel=0.025, edge='brass')
    t.box((0.16, 4.48, 0.82), 'brass_tarnished', at=(-0.08, 2.24, -0.49), bevel=0.025, edge='brass')
    for y in (-2.2, -7.0, -11.8):                                # the face is screwed on
        t.screw(0.13, 'brass_tarnished', at=(0.0, y, 0), axis='x', out=1, slot=(y * 37) % 180, h=0.04)
    for (x, y) in ((-3.6, 3.45), (-1.35, 3.45), (-2.5, 1.15)):  # the rivets, through stock and blade, filed flush with the cheeks
        for s in (-1, 1):
            t.cyl(0.42, 0.035, 'brass', at=(x, y, s * 0.905), axis='z', n=20, bevel=0.012)
