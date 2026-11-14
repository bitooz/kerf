# Kerf · tool models: carving tools, rasp and files, and the two Eastern chisels. All are held leaning: built upright on the tip at the origin.
# In the upright frame the width of a blade runs along X, its thickness along Z, and the face you see from the chest is +Z.
from math import radians, pi, sin, cos, tan, atan2, hypot, sqrt
import bmesh
from mathutils import Vector
import lib
from lib import tool, arc, spline, fillet, teeth

lib.MATS['iron_pitted'] = dict(c=0xa9abae, m=1, r=1, col='steel_c', orm='dark_r', nor='cork_n', tile=(3.5, 3.5), ns=0.45)   # old forged steel, ground once, pitted
lib.MATS['cord_red_wrap'] = dict(lib.MATS['cord_red'], tile=(0.66, 0.66), ns=0.6)      # silk cord wound on a seal knife: the twist finer than the windings


# ---------------------------------------------------------------------------------------------- sections, as (x, z) lists, for loft()
def lift(pts, y, dz=0.0):
    """A 2D section (x, z) set at height y: a ring for loft()."""
    return [(p[0], y, p[1] + dz) for p in pts]


def blend(A, B, k):
    """Section A blended toward section B by k (0–1): for a section that changes shape along the tool."""
    return [tuple(a[i] + (b[i] - a[i]) * k for i in range(len(a))) for a, b in zip(A, B)]


def radial(pts, cx, cz, rx, rz=None):
    """Every point of a section pushed out (or in) along its direction from (cx, cz) onto an ellipse: the round a forged section is drawn into."""
    rz = rx if rz is None else rz
    return [(cx + rx * cos(a), cz + rz * sin(a)) for a in (atan2(p[1] - cz, p[0] - cx) for p in pts)]


def dense(corners, per):
    """A closed polygon with `per` points along each side, so that it can be blended into a round."""
    out = []
    for i, a in enumerate(corners):
        b = corners[(i + 1) % len(corners)]
        out += [(a[0] + (b[0] - a[0]) * k / per, a[1] + (b[1] - a[1]) * k / per) for k in range(per)]
    return out


def rrect2(ax, az, r, cx=0.0, cz=0.0, k=2):
    """A rounded rectangle 2ax by 2az, corners of radius r: (points, outward normals), starting at the middle of the +X side and going round toward +Z."""
    P, N = [], []
    for q, (sx, sz) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        mid = [(cx + ax, cz), (cx, cz + az), (cx - ax, cz), (cx, cz - az)][q]
        P.append(mid); N.append([(1, 0), (0, 1), (-1, 0), (0, -1)][q])
        for i in range(k + 1):
            a = radians(90 * q + 90 * i / k)
            P.append((cx + sx * (ax - r) + r * cos(a), cz + sz * (az - r) + r * sin(a))); N.append((cos(a), sin(a)))
    return P, N


def wob(x, y, z, s=0.0):
    """A smooth bumpy number about ±1 at the given place: hammer marks, battering, a forged edge that is not quite straight."""
    return (sin(1.7 * x + 2.9 * y + 0.3 + s) * cos(2.3 * z - 1.3 * y + 1.1 * s) + 0.6 * sin(4.1 * y + 3.3 * x - 2.0 * z + 2.7 * s) * sin(5.3 * y - s)) / 1.6


def jitter(t, ob, fn):
    """Move every point of a finished piece: fn(local point) -> new local point, in the frame we are in."""
    M = t._stack[-1]; Mi = M.inverted()
    for v in ob.data.vertices:
        v.co = M @ Vector(fn(Mi @ v.co))
    ob.data.update()
    return ob


def wrap(t, base, nrm, y0, y1, pitch, prof, mat, sharp=75):
    """Cord wound round a bar in a helix from y0 to y1: base/nrm the bar's section (from rrect2) and its normals, prof the cord's height off the
    bar at K steps over one pitch. The first and last turn run down into the bar, as a whipping's ends do."""
    N, K = len(base), len(prof)
    per = [hypot(base[(i + 1) % N][0] - base[i][0], base[(i + 1) % N][1] - base[i][1]) for i in range(N)]
    fr = [sum(per[:i]) / sum(per) for i in range(N)]                                 # the helix climbs evenly with the length round the bar
    turns = (y1 - y0) / pitch - 1
    J = int(round(turns * K)) + K
    bm = bmesh.new()
    V = []
    for j in range(J + 1):
        row = []
        for i in range(N):
            s = j / K + fr[i]                                                      # turns from the start
            w = max(0.0, min(1.0, min(s, turns + 1 - s) / 0.7))
            o = -0.012 + (prof[j % K] + 0.012) * w ** 0.6
            row.append(bm.verts.new((base[i][0] + nrm[i][0] * o, y0 + pitch * s, base[i][1] + nrm[i][1] * o)))
        V.append(row)
    for j in range(J):
        for i in range(N - 1):
            bm.faces.new((V[j][i], V[j][i + 1], V[j + 1][i + 1], V[j + 1][i]))
        if j + K + 1 <= J:
            bm.faces.new((V[j][N - 1], V[j + K][0], V[j + K + 1][0], V[j + 1][N - 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return t._finish(bm, mat, (0, 0, 0), (0, 0, 0), 'y', 'box', sharp)


# ---- the V of a parting tool
S30, C30 = sin(radians(30)), cos(radians(30))


def vee(Li, T, y, k, fill=0.0):
    """A 60° V-tool's section, open toward +Z with the inside corner at (0, 0): walls T thick, the inside of each wall Li long.
    The outside bevel is a plane k deep per cm of height, so at height y every point lies no deeper than y·k under the inside.
    fill (0–1) raises the floor of the channel where it runs out into the shank. 16 points: outside left to right, then inside back."""
    dL, dR, nL, nR = (-S30, C30), (S30, C30), (-C30, -S30), (C30, -S30)
    off = lambda m: min(T, max(0.006, y * k) / m)
    us = (1.0, 0.62, 0.28)
    out = [(dL[0] * Li * u + nL[0] * off(1), dL[1] * Li * u + nL[1] * off(1)) for u in us]
    for th in (240, 270, 300):                                                    # the keel: a sharp corner, a little rounded
        m = 0.35 + 0.65 / cos(radians(60 - abs(th - 270)))
        o = off(m) * m
        out.append((cos(radians(th)) * o, sin(radians(th)) * o))
    out += [(dR[0] * Li * u + nR[0] * off(1), dR[1] * Li * u + nR[1] * off(1)) for u in reversed(us)]
    zf = fill * Li * C30
    inner = [(dR[0] * Li * u, max(dR[1] * Li * u, zf)) for u in us] + [(0.0, zf)] + [(dL[0] * Li * u, max(dL[1] * Li * u, zf)) for u in reversed(us)]
    return out + inner


# ---- the U of a gouge
def useq(R, h, n=8):
    """The inside of a U-gouge, as (point, outward normal): down the left wall, round the bottom (at z = 0), up the right wall."""
    s = [((-R, R + h), (-1.0, 0.0))]
    for i in range(n + 1):
        a = radians(180 + 180 * i / n)
        s.append(((R * cos(a), R + R * sin(a)), (cos(a), sin(a))))
    return s + [((R, R + h), (1.0, 0.0))]


def ulayer(seq, d0, d1, fill=None):
    """The layer of the gouge's wall between d0 and d1 out from the inside. fill raises the inside floor to that height (the channel running out)."""
    outer = [(p[0] + n[0] * d1, p[1] + n[1] * d1) for p, n in seq]
    inner = [(p[0] + n[0] * d0, p[1] + n[1] * d0) for p, n in reversed(seq)]
    if fill is not None:
        inner = [(x, max(z, fill)) for x, z in inner]
    return outer + inner


def halfround(w, h, zf, land=0.06, n=12):
    """A half-round file's section: the flat face at z = zf, the rounded back h high toward +Z, a narrow land at each edge."""
    return [(w, zf)] + [(w * cos(pi * i / n), zf + land + (h - land) * sin(pi * i / n) ** 0.85) for i in range(n + 1)] + [(-w, zf)]


# ---------------------------------------------------------------------------------------------- carving tools
@tool('vtool')
def vtool(t):
    """V-parting tool, 60°, 10 mm, Swiss pattern, 24 cm. The inside corner of the cutting edge at the origin, the V open toward the viewer."""
    with t.tilt(-0.55):
        K = tan(radians(25))                                                         # the outside bevel
        Li = lambda y: 0.8 - 0.13 * min(y, 6.4) / 6.4                                # inside of each wall, the blade narrowing a little
        Tw = lambda y: 0.115 + 0.035 * min(y, 6.4) / 6.4
        ZC = 0.27                                                                    # the axis of shank and handle

        def st(y, fill=0.0, k=0.0, r=0.3):
            p = vee(Li(y), Tw(y), y, K, fill)
            if k: p = blend(p, radial(p, 0, ZC, r, r * 0.92), k)
            return lift(p, y)
        t.loft([st(0), st(0.12), st(0.25)], 'chrome', grain='y', sharp=20)                                   # the honed bevel
        t.loft([st(0.25), st(0.45), st(1.8), st(3.6), st(5.2), st(6.2), st(6.7, 0.35), st(7.15, 0.75), st(7.55, 1, 0.3, 0.33),
                st(7.95, 1, 0.75, 0.31), st(8.3, 1, 1, 0.295), st(9.0, 1, 1, 0.28)], 'steel', grain='y', sharp=26)  # the channel running out into the shank
        with t.at((0, 0, ZC)):
            t.lathe([(0.27, 8.8), (0.29, 9.15), (0.36, 9.45), (0.5, 9.66), (0.6, 9.78), (0.6, 9.78), (0.61, 9.98), (0.56, 10.04)], 'steel', n=24, smooth=3, sharp=50)   # bolster
            t.lathe([(0.64, 10.0), (0.7, 10.04), (0.72, 10.14), (0.72, 10.3), (0.79, 10.36), (0.8, 10.44), (0.8, 11.3), (0.82, 11.35), (0.82, 11.46), (0.78, 11.5)],
                    'brass', n=24, sharp=50)                                                                           # ferrule: a step, a rolled lip
            t.lathe([(0.76, 11.42), (0.86, 11.5), (0.94, 11.68), (0.97, 11.95), (1.06, 12.5), (1.15, 13.4), (1.2, 14.8), (1.22, 17.0), (1.23, 19.6), (1.22, 21.4),
                     (1.17, 22.5), (1.03, 23.2), (0.72, 23.7), (0.33, 23.9), (0, 23.94)], 'wood_beech', n=24, smooth=3, sharp=60)         # turned beech handle


@tool('maruto')
def maruto(t):
    """丸刀: Japanese round gouge of the chōkokutō kind, 7.5 mm, 19 cm. The bottom of the hollow at the origin, the hollow toward the viewer.
    Laminated: a skin of hard steel lines the hollow, soft iron outside, so the ground bevel shows a bright band at the edge and a cloudy one above."""
    with t.tilt(-0.55):
        R, H, T, TH = 0.27, 0.13, 0.13, 0.045                # radius inside, straight walls above the half circle, wall, hard steel layer
        K = tan(radians(18))
        q = useq(R, H)
        yh, yb = TH / K, T / K
        t.loft([lift(ulayer(q, 0, max(0.006, y * K)), y) for y in (0, yh)], 'chrome', grain='y', sharp=30)                    # hard steel at the edge
        t.loft([lift(ulayer(q, 0, TH), y) for y in (yh, 1.2, 2.3)], 'steel', grain='y', sharp=30)                             # polished inside
        t.loft([lift(ulayer(q, TH, TH + 0.004), yh), lift(ulayer(q, TH, T), yb)], 'iron', grain='y', sharp=30)                 # soft iron of the bevel
        t.loft([lift(ulayer(q, TH, T), y) for y in (yb, 1.2, 2.3)], 'steel_dark', grain='y', sharp=30)                         # black from the forge
        ZC = 0.15

        def run(y, f, k, rx=0.3, rz=0.22):
            p = ulayer(q, 0, T, f * (R + H))
            return lift(blend(p, radial(p, 0, ZC, rx, rz), k), y)
        t.loft([run(2.3, 0, 0), run(2.75, 0.45, 0), run(3.15, 0.85, 0.3), run(3.55, 1, 0.75), run(3.95, 1, 1), run(4.9, 1, 1, 0.33, 0.24)],
               'steel_dark', grain='y', sharp=40)                                                                              # the neck, into the handle
        with t.at((0, 0, ZC)):
            t.lathe([(0.3, 4.3), (0.36, 4.45), (0.47, 4.95), (0.58, 5.7), (0.645, 6.6), (0.665, 8.5), (0.665, 15.5), (0.65, 18.2), (0.6, 18.75),
                     (0.45, 19.05), (0, 19.14)], 'wood_pale', n=24, oval=0.8, smooth=3, sharp=60)                               # hō wood, a little flattened


@tool('kedao')
def kedao(t):
    """刻刀: Chinese seal-carving knife: an 8 mm square bar 15 cm long ground to a flat edge from both faces, its middle wound with red cord."""
    with t.tilt(-0.55):
        A, BEV, CH = 0.4, 1.5, 0.12
        body = [(0, 0.8, 0.03), (BEV, 0.8, 0.8)]
        for y in (3.0, 5.5, 8.0, 10.5, 12.8, 14.75):                                                    # forged, so not quite even
            body.append((y, 0.8 + 0.02 * wob(y, 1, 0), 0.8 + 0.02 * wob(0, y, 1), 0.008 * wob(y, 2, 2), 0.008 * wob(3, y, 0)))
        body.append((15.0, 0.6, 0.6))
        t.bar(body, 'steel_dark', ch=CH)
        for s in (-1, 1):                                                                                # the two ground faces, bright
            hw = lambda th: A - min(A, th / 2) * CH - 0.004
            ring = lambda y, th: [(-hw(th), y, s * (th / 2 - 0.003)), (hw(th), y, s * (th / 2 - 0.003)), (hw(th), y, s * (th / 2 + 0.004)), (-hw(th), y, s * (th / 2 + 0.004))]
            t.loft([ring(0, 0.03), ring(BEV, 0.8)], 'steel', grain='x', sharp=30)
        base, nrm = rrect2(A, A, 0.08)
        Y0, Y1, P = 4.1, 11.1, 0.22
        wrap(t, base, nrm, Y0, Y1, P, (0.025, 0.13, 0.2, 0.13), 'cord_red_wrap')
        # the two ends of the cord, tucked under the windings and cut short
        t.tube(spline([(0.2, Y0 + 0.5, A + 0.06), (0.12, Y0 + 0.08, A + 0.1), (0.06, Y0 - 0.35, A + 0.07), (0.0, Y0 - 0.6, A + 0.05)], 3), 0.09, 'cord_red_wrap', n=8)
        t.tube(spline([(-0.2, Y1 - 0.4, A + 0.06), (-0.12, Y1 + 0.02, A + 0.1), (-0.05, Y1 + 0.4, A + 0.07), (0.02, Y1 + 0.62, A + 0.05)], 3), 0.09, 'cord_red_wrap', n=8)


@tool('pyro')
def pyro(t):
    """Wood burner (pyrography pen of the solid-point kind). The brass point at the origin, the flex leaving the top."""
    with t.tilt(-0.55):
        t.lathe([(0, 0), (0.05, 0.06, 0.6), (0.13, 0.45, 0.55), (0.2, 1.0, 0.8), (0.24, 1.5), (0.25, 1.95)], 'brass', n=16, smooth=3, sharp=60)   # the point, a flattened cone
        t.cyl(0.34, 0.3, 'brass', at=(0, 2.1, 0), n=6, bevel=0.05)                                                     # its hexagon, for the spanner
        t.lathe([(0.27, 2.24), (0.4, 2.3), (0.46, 2.36), (0.46, 2.82), (0.4, 2.9), (0.37, 2.95)], 'steel', n=24)       # collar
        t.screw(0.14, 'steel', at=(0.46, 2.6, 0), axis='x', out=1, slot=90, h=0.07)                                   # its set screw
        barrel = t.lathe([(0.37, 2.9), (0.37, 7.3)], 'steel', n=24)
        t.cyl(0.31, 4.0, 'ink', at=(0, 5.0, 0), n=16)                                                                 # dark inside
        for row, y in enumerate((5.0, 5.55, 6.1)):                                                                     # vent holes
            for i in range(6):
                a = 2 * pi * (i + 0.5 * (row % 2)) / 6
                t.cut(barrel, t.cyl(0.085, 0.3, 'steel', at=(0.37 * sin(a), y, 0.37 * cos(a)), rot=(0, a, 0), axis='z', n=10))
        t.lathe([(0.38, 7.22), (0.46, 7.25), (0.98, 7.36), (1.06, 7.42), (1.05, 7.5), (0.96, 7.48), (0.48, 7.4), (0.4, 7.42)], 'steel', n=28, sharp=50)   # heat shield
        for i in range(3):
            a = 2 * pi * i / 3 + 0.4
            t.screw(0.07, 'steel', at=(0.72 * sin(a), 7.44, 0.72 * cos(a)), axis='y', out=1, slot=None, n=8)          # its rivets
        prof = [(0.55, 7.4), (0.68, 7.5), (0.72, 7.62)]
        for i in range(4):                                                                                             # cork rings, a groove between each
            y = 7.62 + i * 1.08
            prof += [(0.73 + 0.012 * i, y + 0.06), (0.74 + 0.012 * i, y + 0.98), (0.725 + 0.012 * i, y + 1.08)]
        t.lathe(prof + [(0.77, 12.0), (0.7, 12.06)], 'cork', n=24, sharp=50)
        t.lathe([(0.7, 11.95), (0.84, 12.02), (0.88, 12.12), (0.88, 12.42), (0.84, 12.5), (0.8, 12.56), (0.8, 13.4), (0.83, 15.2), (0.87, 16.6),
                 (0.86, 17.6), (0.86, 17.6), (0.82, 17.66), (0.82, 17.8), (0.86, 17.86), (0.86, 17.86), (0.82, 17.92), (0.82, 18.06), (0.84, 18.12),
                 (0.84, 18.12), (0.8, 18.6), (0.68, 19.3), (0.56, 19.7), (0.5, 19.75)], 'plastic_black', n=24, smooth=2, sharp=55)   # the handle
        prof = [(0.44, 19.6), (0.5, 19.75)]
        for i in range(6):                                                                                             # ribbed strain relief
            y = 19.8 + i * 0.44; r = 0.47 - i * 0.04
            prof += [(r, y), (r, y + 0.24), (r - 0.06, y + 0.3), (r - 0.06, y + 0.42)]
        t.lathe(prof + [(0.22, 22.5), (0.2, 22.6)], 'rubber', n=16, sharp=60)
        t.tube(spline([(0, 22.3, 0), (0, 23.4, 0), (0.15, 24.4, -0.35), (0.7, 25.15, -1.1), (1.7, 25.5, -2.1), (2.9, 25.35, -3.1), (4.1, 24.8, -3.9),
                       (5.3, 24.0, -4.5), (6.4, 23.0, -4.9)], 4), 0.19, 'rubber', n=8)                                 # the flex, falling away behind


@tool('rasp')
def rasp(t):
    """Cabinet rasp, half-round, 8 in of cut, 34 cm overall. The tip at the origin; the rounded back toward the viewer, the flat face behind.
    The teeth lean toward the tip: it cuts on the push."""
    with t.tilt(-0.55):
        ZF = -0.3
        body = [(0, 0.3, 0.2), (0.1, 0.44, 0.25), (0.35, 0.56, 0.3), (1.0, 0.66, 0.35), (3.0, 0.8, 0.43), (6.0, 0.94, 0.51), (10.0, 1.07, 0.59),
                (14.0, 1.17, 0.65), (18.0, 1.23, 0.69), (20.0, 1.25, 0.7)]
        # built standing on its head and turned over, so that the teeth of the map lean toward the tip
        t.loft([lift(halfround(w, h, ZF), -y) for (y, w, h) in body], 'rasp', rot=(0, 0, pi), grain='y', sharp=50)
        hr = lambda y, w, h: lift(halfround(w, h, ZF), y)
        tang = lambda y, w, h, k: lift(blend(halfround(1.25, 0.7, ZF), radial(halfround(1.25, 0.7, ZF), 0, 0.0, w, h), k), y)
        t.loft([hr(20.0, 1.25, 0.7), hr(20.9, 1.25, 0.7), hr(21.15, 1.17, 0.68), tang(21.4, 0.62, 0.36, 0.55), tang(21.65, 0.36, 0.26, 0.85),
                tang(21.95, 0.27, 0.21, 1), tang(23.4, 0.2, 0.16, 1)], 'steel_dark', grain='y', sharp=40)                      # the blank heel, the shoulders and the tang
        t.lathe([(0.7, 22.5), (0.76, 22.54), (0.79, 22.62), (0.79, 23.76), (0.81, 23.82), (0.81, 23.92), (0.76, 23.96)], 'steel', n=24, sharp=50)   # ferrule
        t.lathe([(0.75, 23.9), (0.84, 23.98), (0.9, 24.4), (0.97, 25.4), (1.1, 27.2), (1.22, 29.4), (1.27, 31.2), (1.2, 32.6), (0.92, 33.5),
                 (0.46, 33.9), (0, 34.0)], 'wood_beech', n=24, smooth=3, sharp=60)                                     # turned beech, pear-shaped


@tool('kiridashi')
def kiridashi(t):
    """切出し: a bar of laminated steel 19.5 cm long, skew-ground to a point. The point at the origin, the bar to its right, the bevel toward the viewer.
    Hard steel is forged onto the back, so the wide bevel shows it as a mirror band along the edge, the soft iron cloudier above."""
    with t.tilt(-0.55):
        WID, RISE, BEV = 2.1, 3.95, 1.9                         # width · how far the edge climbs across the width · the bevel, measured up the bar

        def ring(yl, yr, xl, xr, zb, zt, c, n=6, rough=0.0):
            c = min(c, (zt - zb) * 0.3)
            xs = [xl + c + (xr - xl - 2 * c) * i / n for i in range(n + 1)]
            yy = lambda x: yl + (yr - yl) * (x - xl) / (xr - xl)
            dz = lambda x, s: rough * (wob(x * 2.3, yy(x) * 1.3, s) + 0.5 * wob(x * 5.1, yy(x) * 3.7, 2 * s))   # hammer marks
            bot = [(x, yy(x), zb + dz(x, 1)) for x in xs]
            top = [(x, yy(x), zt + dz(x, 2)) for x in reversed(xs)]
            return bot + [(xr, yy(xr), zb + c), (xr, yy(xr), zt - c)] + top + [(xl, yl, zt - c), (xl, yl, zb + c)]
        H = 0.22
        bev = lambda s: ring(s * BEV, RISE + s * BEV, 0, WID, -H, -H + 0.012 + s * (2 * H - 0.012), 0.03)
        t.loft([bev(0), bev(0.3)], 'chrome', grain='x', sharp=30)                                                  # the hard steel, mirror bright along the edge
        t.loft([bev(0.3), bev(1)], 'steel', grain='x', sharp=30)                                                   # the soft iron of the bevel, polished
        rings = [ring(BEV, BEV + RISE, 0, WID, -H, H, 0.03)]
        TOPY, RC = 18.9, 0.55                                                     # where the end starts to round over, and how much
        for i in range(1, 19):                                                    # from the skewed bevel line to square across, a little uneven as forged
            f = i / 18
            yl = BEV + (TOPY - BEV) * f; yr = BEV + RISE + (TOPY - BEV - RISE) * f
            h = H - 0.035 * f
            rings.append(ring(yl, yr, 0.04 * wob(yl, 1, 0, 3), WID + 0.04 * wob(yr, 2, 1, 4) - 0.06 * f * f, -h, h, 0.045, rough=0.026))
        for a in (30, 55, 75, 90):                                                # the end, rounded on the anvil
            k = radians(a)
            yy = TOPY + RC * sin(k); dx = RC * (1 - cos(k)) * 1.25
            h = (H - 0.035) * (1 - 0.3 * (a / 90) ** 2)
            rings.append(ring(yy, yy + 1e-4, dx + 0.02, WID - 0.06 - dx, -h, h, 0.045 if a < 90 else 0.03, rough=0.01 if a < 90 else 0))
        body = t.loft(rings, 'steel_dark', grain='y', sharp=30)                                                    # black from the forge, hammered
        # the smith's stamp: 正, struck into the black above the bevel
        CX, CY, ZS, K = 1.04, 9.0, H - 0.05, 1.5
        for (x0, y0, x1, y1) in ((-0.22, 0.24, 0.22, 0.24), (0, -0.22, 0, 0.24), (0, 0.02, 0.18, 0.02), (-0.13, -0.22, -0.13, 0.0), (-0.27, -0.22, 0.27, -0.22)):
            L = hypot(x1 - x0, y1 - y0) * K
            sz = (L + 0.08, 0.08, 0.12) if abs(y1 - y0) < 1e-6 else (0.08, L + 0.08, 0.12)
            t.cut(body, t.box(sz, 'steel_dark', at=(CX + K * (x0 + x1) / 2, CY + K * (y0 + y1) / 2, ZS + 0.06), bevel=0))


@tool('mucuo')
def mucuo(t):
    """木锉: a large flat wood file, 24 cm of cut, rosewood handle, 39.5 cm overall. The tip at the origin."""
    with t.tilt(-0.55):
        core = [(0, 2.44, 0.44), (0.06, 2.5, 0.5), (4, 2.66, 0.56), (10, 2.86, 0.62), (16, 2.98, 0.65), (21, 3.0, 0.64), (25.0, 3.0, 0.62)]
        CH = 0.3
        neck = [(25.2, 2.97, 0.62)] + [(25.2 + 1.2 * k, 0.74 + 2.23 * (1 - k) ** 1.6 * (1 - 0.4 * k), 0.62 - 0.19 * k) for k in (0.15, 0.3, 0.45, 0.6, 0.78, 1.0)] + [(28.2, 0.52, 0.32)]
        body = t.bar(core + neck, 'steel', ch=CH)                                                          # the blank: safe edges, the uncut heel, the tang
        ring = t.cyl(0.36, 0.2, 'steel', at=(0, 24.5, 0.31), axis='z', n=20)                               # the maker's stamp on the heel: a ring and a mark
        t.cut(ring, t.cyl(0.29, 0.4, 'steel', at=(0, 24.5, 0.31), axis='z', n=20))
        t.cut(body, ring)
        t.cut(body, t.box((0.07, 0.36, 0.2), 'steel', at=(0, 24.5, 0.31), bevel=0))
        t.cut(body, t.box((0.3, 0.07, 0.2), 'steel', at=(0, 24.56, 0.31), bevel=0))
        for s in (-1, 1):                                                                                  # the cut faces
            skin = [(y + (0.08 if i == 0 else 0), w - 2 * min(w, th) / 2 * CH - 0.04, 0.012, 0, s * (th / 2 + 0.002)) for i, (y, w, th) in enumerate(core[1:-1])]
            skin.append((23.6, 2.95, 0.012, 0, s * 0.322))
            t.bar(skin, 'file', grain='y')
        t.lathe([(0.66, 26.75), (0.74, 26.8), (0.77, 26.9), (0.77, 28.48), (0.8, 28.54), (0.8, 28.64), (0.75, 28.7)], 'brass', n=24, sharp=50)   # ferrule
        t.lathe([(0.74, 28.62), (0.82, 28.72), (0.86, 29.0), (0.84, 29.3), (0.88, 29.55), (0.98, 30.6), (1.1, 33.0), (1.22, 36.0), (1.26, 37.8),
                 (1.16, 38.9), (0.86, 39.4), (0.42, 39.62), (0, 39.68)], 'wood_rose', n=24, smooth=3, sharp=60)          # turned rosewood, a bead by the ferrule


# ---------------------------------------------------------------------------------------------- the Eastern chisels
# red oak gone dark with years of oil and hands (a nomi's handle)
lib.MATS['wood_oak_oiled'] = dict(c=0x9c7866, m=0, r=1, col='oak_c', orm='wood_r', nor='wood_n', ns=1.0, tile=(20, 10), end=0x7a6250)
lib.MATS['wood_oak_oiled_end'] = dict(c=0x7a6250, m=0, r=0.85, col='end_c', nor='wood_n', ns=0.8, tile=(11, 11))
lib.MATS['steel_old_f'] = dict(lib.MATS['steel_old'], tile=(7, 7))                      # the same grey patina, at the scale of a chisel's face
lib.MATS['mark_cut'] = dict(c=0x100e0c, m=0, r=0.95, col='marks', alpha=True)            # a mark cut with a chisel: the strokes are grooves, dark with shadow and dirt


def skin(t, rings, mats, pick, caps=(None, None), grain='y', sharp=38, uv='box', axis='y'):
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


def nz(*p):
    from mathutils import noise
    return noise.noise(Vector(p))


@tool('nomi')
def nomi(t):
    """鑿: Japanese bench chisel (oire-nomi), 24 mm, 21.5 cm, years in use. The edge at the origin, the bevel and the bevelled top toward the viewer,
    the flat back behind. The blade is laminated: on the bevel the hard steel of the back shows as a mirror band, the soft iron cloudy above; the
    blade's faces have gone grey with handling and its arrises are rubbed bright; only the shoulders and the neck keep the black of the forge.
    The smith's mark is chiselled into the face. The red-oak handle is dark with oil, dented, its end grain mushroomed over the hoop."""
    t.wear = dict(rust=0.5, grime=0.7)
    with t.tilt(-0.55):
        BK, BEV, TOP = -0.28, 1.15, 4.2                    # the back · bevel length · where the shoulders begin
        LD, SB = 0.13, 0.42                                # height of the side lands · how far the side bevels come in
        hw = lambda y: 1.2 - 0.07 * y / TOP                # half the width: wider at the edge
        th = lambda y: 0.56 + 0.14 * max(0.0, y - BEV) / (TOP - BEV)

        def sec(y, w=None, h=None):
            w = hw(y) if w is None else w; h = th(max(y, BEV)) if h is None else h
            sb = SB * min(1.0, w / hw(TOP))
            zt = BK + 0.012 + (h - 0.012) * y / BEV if y < BEV else BK + h
            k = max(0.0, min(1.0, (zt - BK - LD) / (h - LD)))
            return [(-w, BK), (w, BK), (w, min(zt, BK + LD)), (w - sb * k - 0.003, zt), (-w + sb * k + 0.003, zt), (-w, min(zt, BK + LD))]
        yl, ys = BEV * (LD - 0.012) / (th(BEV) - 0.012), BEV * 0.3
        t.loft([lift(sec(y), y) for y in (0, yl, ys)], 'chrome', grain='x', sharp=30)                                 # hard steel at the edge
        t.loft([lift(sec(y), y) for y in (ys, BEV)], 'iron', grain='x', sharp=30)                                     # soft iron of the bevel, cloudy from the stones
        ZC = BK + 0.37

        # the blade's faces: grey, with the arrises between the side bevels and the lands and the top rubbed bright in ragged bands
        SEG = (1, 1, 1, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 1, 1)

        def sec2(y):
            A, B, C, D, E, F = sec(y)
            L = lambda p, q, f: (p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f)
            bw = lambda k: 0.035 + 0.06 * max(0.0, nz(k * 3.1, y * 1.3, 0.5)) + 0.02 * max(0.0, nz(k * 5.3, y * 4.1, 2.0))
            sl = hypot(D[0] - C[0], D[1] - C[1])
            pts = [A, B, C, L(C, D, min(0.4, bw(0) / sl)), L(C, D, 1 - min(0.4, bw(1) / sl)), D, (D[0] - bw(2), D[1]), (0.3, D[1]), (0.0, D[1]), (-0.3, D[1]),
                   (E[0] + bw(3), E[1]), E, L(E, F, min(0.4, bw(4) / sl)), L(E, F, 1 - min(0.4, bw(5) / sl)), F]
            return lift(pts, y)
        blade = skin(t, [sec2(y) for y in (BEV, 1.45, 1.75, 2.05, 2.35, 2.65, 2.95, 3.25, 3.55, 3.85, TOP)], ('steel_old_f', 'steel'), lambda b, i: SEG[i],
                     grain='y', sharp=30)

        def sh(y, w, h, k, r=0.37):
            p = dense(sec(TOP, w, h), 4)
            return lift(blend(p, radial(p, 0, ZC, r), k), y)
        t.loft([lift(dense(sec(TOP), 4), TOP), sh(4.5, 1.09, 0.71, 0.02), sh(4.85, 0.95, 0.72, 0.08), sh(5.2, 0.74, 0.72, 0.26),
                sh(5.55, 0.55, 0.73, 0.58), sh(5.9, 0.42, 0.74, 0.88), sh(6.25, 0.37, 0.74, 1)], 'steel_dark', grain='y', sharp=30)   # the shoulders, black from the forge
        # the smith's mark, chiselled into the face below the shoulders
        for (dx, dy) in ((0.0, 0.0), (0.006, 0.003), (-0.006, -0.003)):                 # cut with a chisel, so the strokes are broad: the mark laid a few times, a hair apart
            t.mark('kanji', 0.56, 'mark_cut', at=(dx, 2.75 + dy, BK + th(2.75) + 0.003), rot=(atan2(0.14, TOP - BEV), 0, 0), plane='xy', lift=0.004)
        # the back (ura): ground flat and polished round a shallow hollow, the urasuki
        w2 = hw(TOP) - 0.012
        t.plate([(-1.19, 0.0), (1.19, 0.0), (w2, TOP), (-w2, TOP)], 0.004, 'steel', plane='xy', at=(0, 0, BK - 0.003), grain='y')
        t.plate(spline([(0, 0.3), (0.72, 0.36), (0.9, 0.8), (0.88, 1.9), (0.74, 2.9), (0.46, 3.6), (0, 3.85), (-0.46, 3.6), (-0.74, 2.9), (-0.88, 1.9),
                        (-0.9, 0.8), (-0.72, 0.36)], 3, closed=True), 0.004, 'steel_dark', plane='xy', at=(0, 0, BK - 0.008), grain='y')
        with t.at((0, 0, ZC)):
            t.lathe([(0.37, 6.15), (0.35, 6.9), (0.36, 7.7), (0.41, 8.5), (0.5, 9.1), (0.58, 9.42)], 'steel_dark', n=20, smooth=3)        # the round neck
            # kuchigane: a cone of dull steel, its two rims rubbed bright
            t.lathe([(0.55, 9.32), (0.62, 9.36), (0.645, 9.46)], 'steel', n=24, sharp=40)
            t.lathe([(0.645, 9.46), (1.03, 11.86)], 'steel_old_f', n=24, sharp=40)
            t.lathe([(1.03, 11.86), (1.06, 11.95), (1.06, 12.02), (1.03, 12.06)], 'steel', n=24, sharp=40)
            h = t.lathe([(1.02, 11.98), (1.06, 12.15), (1.09, 13.5), (1.13, 16.0), (1.16, 18.6), (1.16, 19.7), (1.12, 19.85)], 'wood_oak_oiled', n=24, smooth=3)
            t.dense(h, 0.6)
            t.dent(h, 16, 0.4, 0.06, seed=4)                                                                                             # knocks in the bench drawer
            t.rough(h, 0.012, 0.9, seed=3.0)
            # katsura: the hoop, dull steel, its rims bright
            t.lathe([(1.12, 19.78), (1.22, 19.8), (1.28, 19.9), (1.3, 20.0)], 'steel', n=24, sharp=50)
            t.lathe([(1.3, 20.0), (1.3, 20.5)], 'steel_old_f', n=24, sharp=50)
            t.lathe([(1.3, 20.5), (1.28, 20.62), (1.22, 20.72), (1.14, 20.74)], 'steel', n=24, sharp=50)
            # the end grain, mushroomed over the hoop by the gennō and battered
            top = t.lathe([(1.1, 20.5), (1.18, 20.66), (1.27, 20.76), (1.34, 20.84), (1.36, 20.91), (1.29, 20.99), (1.05, 21.06), (0.7, 21.1), (0.35, 21.13), (0, 21.14)],
                          'wood_oak_oiled', n=32, smooth=3, sharp=80)
            t.dense(top, 0.2)
            bt = lambda p: (0.06 * wob(p.x * 6, p.z * 6, 0, 2) + 0.03 * wob(p.x * 13, p.z * 11, 1, 7)) * min(1.0, hypot(p.x, p.z) / 0.7)
            jitter(t, top, lambda p: (p.x * (1 + (0.04 * wob(p.x * 5, p.z * 5, 0, 1) if p.y > 20.7 else 0)), p.y + (bt(p) * min(1.0, (p.y - 20.8) / 0.15) if p.y > 20.8 else 0),
                                      p.z * (1 + (0.04 * wob(p.z * 5, p.x * 5, 0, 3) if p.y > 20.7 else 0))))
            t.dent(top, 14, 0.2, 0.05, seed=6)


lib.MATS['iron_forged'] = dict(c=0x989a9e, m=1, r=1, col='old_c', orm='old_r', nor='cork_n', tile=(6, 6), ns=0.7)   # forged iron, grey-black and pitted


@tool('zao')
def zao(t):
    """凿: Chinese mortise chisel, 12 mm, 26 cm, long in use: a blade nearly square in section with one bevel, ground bright, the rest dark from the
    forge with its arrises rubbed bright and the back flattened behind the edge; drawn down into a neck and out into a conical socket whose seam
    shows; the rosewood handle driven in, dented and grimy, its end grain battered over by the mallet. The edge at the origin, the bevel toward the viewer."""
    t.wear = dict(rust=0.6, grime=0.8)
    with t.tilt(-0.55):
        BK, BEV, C, L = -0.62, 2.2, 0.08, 10.8
        hw = lambda y: 0.6 - 0.025 * y / L
        th = lambda y: 1.2 + 0.14 * max(0.0, y - BEV) / (L - BEV)

        def sec(y, w=None, h=None):
            w = hw(y) if w is None else w
            h = th(max(y, BEV)) if h is None else h
            zt = BK + 0.012 + (h - 0.012) * y / BEV if y < BEV else BK + h
            c = min(C, (zt - BK) * 0.3)
            return [(-w + c, BK), (w - c, BK), (w, BK + c), (w, zt - c), (w - c, zt), (-w + c, zt), (-w, zt - c), (-w, BK + c)]
        t.loft([lift(sec(y), y) for y in (0, BEV)], 'steel', grain='x', sharp=30)                                         # the single ground bevel
        FLAT = lambda y: y < 3.6 + 0.5 * nz(y * 0.1, 7.0, 1.0)                                                              # the back, flattened on the stone behind the edge

        def sec2(y):                                                                       # the section with a ragged bright band along each arris
            w, zt, c = hw(y), BK + th(y), C
            b = [0.025 + 0.05 * max(0.0, nz(k * 2.9, y * 1.1, 3.0)) + 0.025 * max(0.0, nz(k * 4.7, y * 3.3, 6.0)) for k in range(8)]
            return lift([(-w + c, BK), (-w + c + b[0], BK), (w - c - b[1], BK), (w - c, BK), (w, BK + c), (w, BK + c + b[2]), (w, zt - c - b[3]), (w, zt - c),
                         (w - c, zt), (w - c - b[4], zt), (-w + c + b[5], zt), (-w + c, zt), (-w, zt - c), (-w, zt - c - b[6]), (-w, BK + c + b[7]), (-w, BK + c)], y)
        YS = [BEV + (L - BEV) * i / 24 for i in range(25)]
        DARK = (5, 9, 13)

        def pick(b, i):
            y = (YS[b] + YS[b + 1]) / 2
            if i == 1: return 1 if FLAT(y) else 0
            return 0 if i in DARK else 1
        body = skin(t, [sec2(y) for y in YS], ('iron_forged', 'steel'), pick, grain='y', sharp=30)                         # the blade, dark and pitted, its arrises bright
        hammered = lambda p: (p.x + 0.012 * wob(0, p.y * 2, p.z * 3, 1) * (p.y > 2.4), p.y, p.z + 0.012 * wob(p.x * 3, p.y * 2, 0, 2) * (p.y > 2.4))
        jitter(t, body, hammered)
        ZC = BK + 0.67

        def nk(y, k, r=0.6):
            p = dense(sec(L), 3)
            return lift(blend(p, radial(p, 0, ZC, r), k), y)
        neck = t.loft([nk(L, 0), nk(11.15, 0.2, 0.6), nk(11.5, 0.5, 0.58), nk(11.85, 0.8, 0.56), nk(12.2, 1, 0.55), nk(12.45, 1, 0.56)], 'steel_dark', grain='y', sharp=30)   # drawn down round, black from the fire
        jitter(t, neck, hammered)
        with t.at((0, 0, ZC)):
            t.lathe([(0.56, 12.4), (0.58, 12.55), (0.64, 12.75)], 'steel_dark', n=24)
            # the socket: a sheet forged round into a cone, its seam still showing as a narrow gap down the side toward the viewer, its lip rubbed bright
            seam = (0, -radians(64), 0)
            t.lathe([(0.64, 12.7), (0.82, 13.5), (1.16, 15.6), (1.28, 16.5), (1.32, 16.62), (1.26, 16.66), (1.2, 16.6), (1.08, 15.6), (0.74, 13.5), (0.58, 12.7), (0.64, 12.7)],
                    'steel_dark', n=28, arc=352, rot=seam, sharp=40)
            hd = t.lathe([(0.6, 12.8), (0.76, 13.6), (1.12, 15.7), (1.22, 16.6), (1.25, 16.9), (1.3, 17.8), (1.38, 19.6), (1.42, 21.2), (1.4, 22.8), (1.34, 24.6),
                          (1.33, 25.3), (1.38, 25.6), (1.45, 25.8), (1.47, 25.92), (1.41, 26.04), (1.2, 26.14), (0.8, 26.2), (0.4, 26.23), (0, 26.24)],
                          'wood_rose', n=24, smooth=2, sharp=80)                                                          # plain handle, driven in
            t.dense(hd, 0.45)
            bt = lambda p: (0.07 * wob(p.x * 6, p.z * 6, 0, 5) + 0.035 * wob(p.x * 13, p.z * 11, 1, 8)) * min(1.0, hypot(p.x, p.z) / 0.7)
            jitter(t, hd, lambda p: (p.x * (1 + (0.04 * wob(p.x * 5, p.z * 5, 0, 4) if p.y > 25.5 else 0)), p.y + (bt(p) * min(1.0, (p.y - 25.9) / 0.15) if p.y > 25.9 else 0),
                                     p.z * (1 + (0.04 * wob(p.z * 5, p.x * 5, 0, 6) if p.y > 25.5 else 0))))                    # its end mushroomed and battered
            t.dent(hd, 10, 0.35, 0.05, seed=3)
            t.dent(hd, 10, 0.2, 0.05, seed=11, where=lambda x, y, z: x * sin(0.55) + y * cos(0.55) > 25.5)                    # the mallet's blows round the top
            t.rough(hd, 0.012, 0.8, seed=2.0)
