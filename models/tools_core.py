# Kerf · tool models: the three that set the standard for the rest (hand saw, bench chisel, No. 4 plane).
from math import radians, pi, sin, cos
from math import tan
import lib
from lib import tool, arc, spline, fillet, teeth

lib.MATS['mark_bright'] = dict(c=0x8f9296, m=0, r=0.5, col='marks', alpha=True)       # a mark chiselled into black forged steel: the cuts show grey


@tool('saw')
def saw(t):
    """Western hand saw, 20 in, in the Disston pattern, long in use. Origin at the middle of the toothed edge, blade in the YZ plane, toe at -Z, handle at +Z."""
    t.wear = dict(rust=0.75, grime=0.7)
    edge = teeth(-24, 24.6, 0.36, 0.24, lean=-0.3)                                  # 7 points to the inch, leaning toward the toe: it cuts on the push
    back = [(26.5, 0.5), (27.4, 3), (27.4, 11.4), (24.5, 12.5), (-21.8, 6.1), (-22.6, 5.9), (-23.0, 5.2), (-23.6, 5.1), (-24, 4.2)]   # skewed back, with the nib near the toe
    t.plate(edge + back, 0.09, 'steel_old', plane='yz', grain='z', grid=1.5)       # grey with patina, freckled with rust: the wear lives in its points
    t.mark('saw_etch', 8.6, 'mark_etch', at=(0.047, 7.4, 12.5), rot=(-pi / 2, 0, 0), plane='yz')        # the maker's etch, below the back, as on every such saw
    # the handle: sawn from 22 mm apple wood, the grip and the rails rasped round, the cheeks left flat with eased edges
    out = spline([(21.0, 12.8), (23.0, 13.9), (25.8, 13.6), (28.0, 12.9), (30.5, 13.4), (33.0, 14.9), (35.2, 16.2), (34.9, 14.4), (33.6, 12.4), (33.4, 9.5),
                  (34.0, 6.5), (35.0, 4.0), (36.6, 2.2), (35.6, 0.5), (33.0, -0.4), (30.0, 0.0), (27.0, 1.1), (24.5, 0.6), (22.2, 1.0), (21.2, 2.6),
                  (22.2, 4.6), (22.9, 7.0), (22.0, 9.6), (20.8, 11.2)], 4, closed=True)
    hole = spline([(27.0, 9.6), (27.8, 11.2), (29.4, 11.9), (30.8, 11.2), (31.0, 9.0), (31.4, 6.4), (32.2, 4.2), (31.6, 2.9), (29.8, 2.6), (28.0, 3.4),
                   (27.1, 5.2), (26.8, 7.4)], 4, closed=True)
    ease = lambda u, v: 0.28 if u < 26.0 else 1.1 if u > 31.0 else 0.28 + 0.82 * ((u - 26.0) / 5.0) ** 1.5
    h = t.carve(out, 2.2, 'wood_fruit', plane='yz', holes=[hole], round=ease, grid=0.42, grain='y')
    t.dent(h, 7, 0.45, 0.03, seed=4); t.rough(h, 0.012, 1.4)                       # knocked about in a tool chest
    for (z, y, turn) in ((23.5, 11.3, 20), (25.2, 5.2, 75), (23.6, 2.6, -30)):      # brass saw screws, a slotted head on each cheek
        for s in (-1, 1):
            t.screw(0.62, 'brass', at=(s * 1.09, y, z), axis='x', out=s, slot=turn * s)
    for s in (-1, 1):                                                               # the medallion on the left cheek, a plain washer-head on the right
        f = (lambda p: p) if s > 0 else (lambda p: p[::-1])
        t.lathe(f([(1.12, 0), (1.12, s * 0.07), (1.0, s * 0.13), (0.9, s * 0.08), (0.3, s * 0.08), (0.2, s * 0.13), (0, s * 0.13)]), 'brass', at=(s * 1.09, 8.4, 24.9), axis='x', n=24, sharp=30)


@tool('chisel')
def chisel(t):
    """Western bevel-edge bench chisel, 19 mm, hornbeam handle with a brass ferrule and a steel hoop, well used. Edge at the origin."""
    t.wear = dict(rust=0.45, grime=0.75)
    with t.tilt(-0.55):
        t.dense(t.blade(9.4, 1.9, 0.42, 'steel', edge=0.85, side=0.5, land=0.09, th2=0.55), 0.5)                                    # bevel-edged blade
        t.mark('stamp_kerf', 1.15, 'mark_etch', at=(0, 7.6, 0.34), rot=(0, 0, 0), plane='xy', lift=0.012)                            # the maker's stamp below the shoulders
        t.loft([[(x, 9.4, z) for (x, z) in ((-0.95, -0.21), (0.95, -0.21), (0.95, 0.0), (0.45, 0.34), (-0.45, 0.34), (-0.95, 0.0))],
                [(0.42 * cos(a), 10.9, 0.42 * sin(a) + 0.05) for a in (radians(k) for k in (210, 330, 0, 60, 120, 180))]], 'steel', sharp=30)   # the shoulders drawing in to the neck
        t.lathe([(0.42, 10.85), (0.45, 11.5), (0.62, 11.75), (1.0, 11.95), (1.0, 11.95), (1.03, 12.15)], 'steel', at=(0, 0, 0.05), n=20, smooth=2)   # neck and bolster
        t.lathe([(1.04, 12.15), (1.07, 12.3), (1.07, 13.35), (1.1, 13.4), (1.1, 13.5)], 'brass', at=(0, 0, 0.05), n=24)              # ferrule, with its turned bead
        h = t.lathe([(1.1, 13.5), (1.16, 13.6), (1.3, 14.6), (1.5, 16.6), (1.56, 18.4), (1.46, 20.4), (1.3, 21.6), (1.3, 21.6), (1.32, 21.7)], 'wood_beech', at=(0, 0, 0.05), n=24, smooth=3)
        t.dent(h, 9, 0.35, 0.035, seed=2)                                                                                            # dings from the mallet and the bench
        t.lathe([(1.34, 21.65), (1.36, 21.75), (1.36, 22.4), (1.3, 22.5)], 'steel_dark', at=(0, 0, 0.05), n=24)                      # hoop
        e = t.lathe([(1.26, 22.4), (1.24, 22.6), (1.12, 22.82), (0.8, 22.98), (0.4, 23.06), (0, 23.08)], 'wood_beech', at=(0, 0, 0.05), n=24, smooth=2, sharp=70)   # the struck end, mushroomed over
        t.dent(e, 10, 0.3, 0.05, seed=5)


@tool('no4')
def no4(t):
    """Iron smoothing plane, Stanley No. 4 pattern, 245 mm, an old one. Origin under the sole, length along X, toe at +X.
    The body is one casting: a 4.5 mm sole with 4.5 mm cheeks standing straight up from it, ground bright outside and on the sole,
    japanned black inside; the frog bolted to its bed; iron, cap iron and lever cap lying on the frog one on the other, with no air between."""
    t.wear = dict(rust=0.7, grime=0.6)
    W, T, BED = 3.15, 0.45, 0.45                              # half width, thickness of a cheek, top of the bed
    top = spline([(12.3, 1.5), (11.5, 1.75), (9.6, 1.95), (8.0, 2.25), (6.2, 3.2), (4.4, 4.3), (2.6, 4.85), (0.8, 4.9), (-1.2, 4.45), (-3.2, 3.5), (-5.2, 2.6),
                  (-7.6, 2.05), (-10, 1.85), (-11.6, 1.8), (-12.3, 1.55)], 3)                  # the line of the cheeks' tops, toe to heel
    c, c0, f = 0.13, 0.06, 0.28
    outside = [[(x, y, z) for (z, y) in ((-W, h - c), (-W, c0), (-W + c0, 0), (W - c0, 0), (W, c0), (W, h - c))] for (x, h) in top]
    inside = [[(x, y, z) for (z, y) in ((W, h - c), (W - c, h), (W - T + c, h), (W - T, h - c), (W - T, BED + f), (W - T - f, BED), (-W + T + f, BED), (-W + T, BED + f),
                                        (-W + T, h - c), (-W + T - c, h), (-W + c, h), (-W, h - c))] for (x, h) in top]
    t.dense(t.loft(outside, 'iron_old', caps=False, closed=False, grain='x', sharp=50), 1.3)   # sides and sole, ground, now grey and spotted
    t.loft(inside, 'japan_worn', caps=False, closed=False, grain='x', sharp=50, flip=True)     # cheek tops, inner walls and bed, japanned and chipped
    t.box((0.47, 1.5, 6.26), 'japan_worn', at=(12.085, 0.75, 0), bevel=0.12, seg=2)            # the toe: the sole turned up into a low wall
    t.box((0.47, 1.55, 6.26), 'japan_worn', at=(-12.085, 0.775, 0), bevel=0.12, seg=2)         # and the heel
    t.box((0.42, 0.02, 5.2), 'ink', at=(2.05, -0.004, 0), bevel=0)                             # the mouth, seen from below
    t.lathe([(1.8, BED), (1.76, 0.72), (1.38, 1.02), (1.28, 1.2)], 'japan_worn', at=(8.5, 0, 0), n=24, smooth=2)     # knob boss
    t.box((5.7, 0.55, 2.7), 'japan_worn', at=(-8.35, BED + 0.26, 0), bevel=0.22, seg=2)        # tote boss
    t.text('No 4', 1.05, 0.07, 'japan_worn', at=(10.65, BED, 0), rot=(0, -pi / 2, 0), plane='xz')   # cast into the bed at the toe
    t.box((0.5, 0.5, 5.3), 'japan_worn', at=(4.3, BED + 0.2, 0), bevel=0.15)                    # the rib across the bed ahead of the mouth
    M, k = 1.98, 0.7071                                       # where the bed line meets the sole; everything on the frog lies at 45°
    face = lambda s, d=0.0: (M - s * k + d * k, s * k + d * k)                                 # a point s cm up the frog's face and d cm out from it, in X and Y
    frog = [face(0.95), face(9.2), (-5.15, 6.25), (-5.3, 5.3), (-4.55, 4.25), (-4.35, 3.0), (-4.95, 1.9), (-5.45, 1.0), (-5.45, BED), (face(0.95)[0] - 0.25, BED)]
    t.plate(frog, 4.7, 'japan_worn', plane='xy', bevel=0.12, seg=2)                            # the frog: a wedge of cast iron bolted to the bed
    for s in (-1, 1):
        t.screw(0.42, 'steel_dark', at=(-5.0, 1.0, s * 1.55), axis='y', out=1, slot=30 * s, h=0.26)     # its two heads, seen behind
    with t.at((M, 0.0, 0), (0, 0, radians(45))):              # +Y runs up the frog's face, +X stands out from it, Z is the width
        t.box((0.03, 8.1, 4.5), 'iron', at=(0, 5.1, 0), bevel=0)                                                             # the frog's face, machined
        iron = [(-2.54, -0.02), (2.54, -0.02), (2.54, 17.2), (2.1, 17.8), (-2.1, 17.8), (-2.54, 17.2)]
        slot = [(-0.45, 6.0), (0.45, 6.0), (0.45, 12.9), (0.3, 13.3)] + arc(0, 14.3, 1.05, -70, 250, 10) + [(-0.3, 13.3), (-0.45, 12.9)]
        t.plate(iron, 0.22, 'steel', plane='yz', at=(0.125, 0, 0), holes=[slot], grain='y')                                   # the iron, flat on the frog
        t.mark('stamp_kerf', 2.3, 'mark_etch', at=(0.236, 16.45, 0), rot=(-pi / 2, 0, 0), plane='yz', lift=0.004)             # its maker's stamp, above the cap iron
        cap = [(-2.5, 0.3), (2.5, 0.3), (2.5, 14.7), (2.2, 15.1), (-2.2, 15.1), (-2.5, 14.7)]
        t.plate(cap, 0.2, 'steel_dark', plane='yz', at=(0.335, 0, 0), grain='y')                                              # the cap iron, flat on the iron, blued
        t.bar([(0.3, 5.0, 0.03, 0, -0.1), (0.75, 5.0, 0.34, 0, 0.07), (1.7, 5.0, 0.2, 0, 0)], 'steel', rot=(0, pi / 2, 0), at=(0.335, 0, 0))   # its sprung nose, bright where it meets the edge
        # the lever cap lies on the cap iron: a polished casting, thin at its toe, with the keyhole for its screw and a painted panel bearing the maker's name
        lc = spline([(-2.45, 3.45), (-2.45, 3.45), (2.45, 3.45), (2.45, 3.45), (2.47, 6.5), (2.42, 9.4), (2.1, 11.2), (1.4, 12.6), (1.4, 12.6), (-1.4, 12.6), (-1.4, 12.6),
                     (-2.1, 11.2), (-2.42, 9.4), (-2.47, 6.5)], 3, closed=True)
        key = arc(0, 6.9, 0.6, 115, 425, 12) + [(0.28, 7.5), (0.28, 8.5)] + arc(0, 8.5, 0.28, 0, 180, 5)[1:-1] + [(-0.28, 8.5), (-0.28, 7.5)]
        t.plate(lc, 0.5, 'steel', plane='yz', at=(0.685, 0, 0), holes=[key], bevel=0.13, seg=2, grain='y')                     # flat and true, its edges eased
        t.bar([(2.55, 4.9, 0.03, 0, -0.235), (3.47, 4.9, 0.5, 0, 0)], 'steel', rot=(0, pi / 2, 0), at=(0.685, 0, 0))           # its toe, drawn out thin on to the cap iron
        t.box((0.03, 1.25, 3.5), 'paint_red', at=(0.945, 5.0, 0), bevel=0)                                                    # the sunk panel, painted
        t.text('KERF', 0.82, 0.05, 'steel', at=(0.955, 5.0, 0), rot=(-pi / 2, 0, 0), plane='yz')                               # and the name standing bright out of it
        t.screw(0.5, 'steel_dark', at=(0.5, 8.35, 0), axis='x', out=1, slot=90, h=0.52)                                       # the lever cap screw, down through the keyhole into the frog
        cam = spline([(-0.8, 11.3), (-0.8, 11.3), (0.8, 11.3), (0.8, 11.3), (0.95, 12.6), (0.75, 14.0), (0, 14.4), (-0.75, 14.0), (-0.95, 12.6)], 3, closed=True)
        t.plate(cam, 0.3, 'steel', plane='yz', at=(1.09, 0, 0), bevel=0.11, seg=2, grain='y')                                  # the cam lever, lying shut on the cap
        t.cyl(0.16, 2.3, 'steel_dark', at=(0.98, 11.75, 0), axis='z', n=8)                                                    # on its pin
        t.box((0.12, 9.6, 0.9), 'steel', at=(-0.075, 15.4, 0), bevel=0.03)                                                    # the lateral lever, behind the iron
        t.cyl(0.64, 0.14, 'steel', at=(-0.075, 20.5, 0), axis='x', n=16, bevel=0.04)                                          # its thumb piece
    t.cyl(1.55, 0.75, 'brass', at=(-5.72, 3.55, 0), axis='x', n=20, bevel=0.1, flute=(26, 0.07))                              # the depth wheel, knurled brass
    t.cyl(0.28, 2.3, 'steel_dark', at=(-5.3, 3.55, 0), axis='x', n=10)                                                        # on its threaded stud
    t.box((0.22, 2.9, 1.0), 'steel_dark', at=(-4.92, 5.15, 0), rot=(0, 0, 0.42), bevel=0.05)                                  # the forked lever it works, up to the cap iron
    # tote and knob: rosewood, carved round, each held down by a rod with a brass nut
    tote = spline([(-5.5, 0.98), (-8.2, 0.98), (-10.7, 0.98), (-11.1, 2.1), (-10.6, 3.7), (-9.6, 5.7), (-8.9, 7.7), (-9.2, 9.5), (-10.4, 10.9), (-11.1, 11.8),
                   (-9.4, 12.1), (-7.6, 11.4), (-6.6, 10.1), (-6.3, 8.1), (-6.6, 6.1), (-7.2, 4.3), (-7.2, 2.9), (-6.2, 2.1), (-5.3, 1.7)], 4, closed=True)
    h = t.carve(tote, 2.5, 'wood_rose', plane='xy', round=1.2, grid=0.4, grain='y')
    t.dent(h, 8, 0.4, 0.04, seed=7)
    t.screw(0.4, 'brass', at=(-8.75, 11.72, 0), axis='y', out=1, slot=0, h=0.2)
    t.screw(0.36, 'brass', at=(-5.9, 1.72, 0), axis='y', out=1, slot=90, h=0.16)
    t.lathe([(1.28, 1.2), (1.33, 1.35), (1.14, 1.95), (0.98, 2.75), (1.08, 3.75), (1.5, 4.85), (1.9, 5.65), (2.0, 6.35), (1.8, 6.95), (1.2, 7.35), (0.5, 7.5), (0, 7.52)],
            'wood_rose', at=(8.5, 0, 0), n=28, smooth=3, sharp=60)
    t.screw(0.42, 'brass', at=(8.5, 7.47, 0), axis='y', out=1, slot=40, h=0.14)


@tool('kanna')
def kanna(t):
    """Japanese smoothing plane (hira-ganna, 70 mm), an old one: a thick block of oak gone grey-brown, its arrises worn round, the wedge-shaped blade
    driven down into the grooves of its throat and standing proud, the chip breaker under its steel pin. Origin under the middle of the sole,
    length along X; it is pulled toward -X and the blade leans back that way. The edge is at x = 4."""
    t.wear = dict(rust=0.5, grime=0.9)
    H, BED, FRONT, MX = 4.0, radians(38), radians(78), 4.0
    dai = t.box((27.5, H, 8.4), 'wood_oak_old', at=(0, H / 2, 0), bevel=0.2, seg=2, grain='x')
    bx_ = lambda y: MX - max(y, 0) / tan(BED)                 # the bed at height y, and the front wall of the throat
    fx_ = lambda y: MX + 0.35 + max(y, 0) / tan(FRONT)
    t.cut(dai, t.hexa([(bx_(-0.3), -0.3, -3.5), (fx_(-0.3), -0.3, -3.5), (fx_(-0.3), -0.3, 3.5), (bx_(-0.3), -0.3, 3.5),
                       (bx_(H + 0.3), H + 0.3, -3.5), (fx_(H + 0.3), H + 0.3, -3.5), (fx_(H + 0.3), H + 0.3, 3.5), (bx_(H + 0.3), H + 0.3, 3.5)], 'wood_oak_old'))
    t.dense(dai, 1.6); t.rough(dai, 0.06, 2.6, seed=3)        # nothing on it is ruler-straight any more
    t.dent(dai, 16, 0.6, 0.05, seed=9, where=lambda x, y, z: y > 1.0)
    t.mark('kanji', 1.0, 'mark_burn', at=(10.2, H + 0.004, 0.2), rot=(0, pi / 2, 0), plane='xz')       # the maker's brand, burned into the top
    with t.at((MX, 0, 0), (0, 0, pi / 2 - BED)):              # +Y runs up the bed, +X is the face that looks up and forward, Z is the width
        top = H / sin(BED) + 4.4                              # the blade stands 44 mm out of the block
        head = [(3.86, top - 1.7), (3.78, top - 0.9), (3.35, top - 0.28), (2.6, top), (-2.6, top), (-3.35, top - 0.28), (-3.78, top - 0.9), (-3.86, top - 1.7)]
        t.dense(t.plate([(-3.6, 0.05), (3.6, 0.05)] + head, 0.75, 'steel_dark', plane='yz', at=(-0.2, 0, 0), bevel=0.11, seg=2, grain='y'), 1.0)   # the blade: wider than the throat, so that it sits in the grooves
        t.box((0.1, 0.5, 5.0), 'steel', at=(-0.2, top - 0.02, 0), bevel=0.04)                                              # its head, burred over and bright where the hammer lands
        t.mark('kanji', 1.25, 'mark_bright', at=(0.181, top - 2.3, 0), rot=(-pi / 2, 0, 0), plane='yz')                        # the smith's mark, chiselled in
        t.plate([(-3.3, 0.7), (3.3, 0.7), (3.3, 7.3), (2.9, 7.8), (-2.9, 7.8), (-3.3, 7.3)], 0.3, 'steel_dark', plane='yz', at=(0.33, 0, 0), bevel=0.06, seg=1, grain='y')   # chip breaker
        t.bar([(0.7, 6.6, 0.02, 0, -0.14), (1.5, 6.6, 0.3)], 'steel', rot=(0, -pi / 2, 0), at=(0.33, 0, 0))                 # its ground bevel
        for s in (-1, 1):                                     # its two ears, bent over to bear on the blade
            t.box((0.5, 0.9, 0.9), 'steel_dark', at=(0.2, 7.3, s * 2.8), rot=(0, 0, 0.5), bevel=0.12, edge='steel')
        t.cyl(0.27, 7.6, 'steel', at=(0.8, 3.9, 0), axis='z', n=12)                                                        # the pin that holds it, its ends in the walls
