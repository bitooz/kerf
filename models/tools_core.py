# Kerf · tool models: the three that set the standard for the rest (hand saw, bench chisel, No. 4 plane).
from math import radians, pi, sin, cos
from lib import tool, arc, spline, fillet, teeth


@tool('saw')
def saw(t):
    """Western hand saw, 20 in, in the Disston pattern. Origin at the middle of the toothed edge, blade in the YZ plane, toe at -Z, handle at +Z."""
    edge = teeth(-24, 24.6, 0.36, 0.24, lean=-0.3)                                  # 7 points to the inch, leaning toward the toe: it cuts on the push
    back = [(26.5, 0.5), (27.4, 3), (27.4, 11.4), (24.5, 12.5), (-21.8, 6.1), (-22.6, 5.9), (-23.0, 5.2), (-23.6, 5.1), (-24, 4.2)]   # skewed back, with the nib near the toe
    t.plate(edge + back, 0.09, 'steel', plane='yz', grain='z')
    # the handle: sawn from 22 mm apple wood, the grip and the rails rasped round, the cheeks left flat with eased edges
    out = spline([(21.0, 12.8), (23.0, 13.9), (25.8, 13.6), (28.0, 12.9), (30.5, 13.4), (33.0, 14.9), (35.2, 16.2), (34.9, 14.4), (33.6, 12.4), (33.4, 9.5),
                  (34.0, 6.5), (35.0, 4.0), (36.6, 2.2), (35.6, 0.5), (33.0, -0.4), (30.0, 0.0), (27.0, 1.1), (24.5, 0.6), (22.2, 1.0), (21.2, 2.6),
                  (22.2, 4.6), (22.9, 7.0), (22.0, 9.6), (20.8, 11.2)], 4, closed=True)
    hole = spline([(27.0, 9.6), (27.8, 11.2), (29.4, 11.9), (30.8, 11.2), (31.0, 9.0), (31.4, 6.4), (32.2, 4.2), (31.6, 2.9), (29.8, 2.6), (28.0, 3.4),
                   (27.1, 5.2), (26.8, 7.4)], 4, closed=True)
    ease = lambda u, v: 0.28 if u < 26.0 else 1.1 if u > 31.0 else 0.28 + 0.82 * ((u - 26.0) / 5.0) ** 1.5
    t.carve(out, 2.2, 'wood_fruit', plane='yz', holes=[hole], round=ease, grid=0.42, grain='y')
    for (z, y, turn) in ((23.5, 11.3, 20), (25.2, 5.2, 75), (23.6, 2.6, -30)):      # brass saw screws, a slotted head on each cheek
        for s in (-1, 1):
            t.screw(0.62, 'brass', at=(s * 1.09, y, z), axis='x', out=s, slot=turn * s)
    for s in (-1, 1):                                                               # the medallion on the left cheek, a plain washer-head on the right
        f = (lambda p: p) if s > 0 else (lambda p: p[::-1])
        t.lathe(f([(1.12, 0), (1.12, s * 0.07), (1.0, s * 0.13), (0.9, s * 0.08), (0.3, s * 0.08), (0.2, s * 0.13), (0, s * 0.13)]), 'brass', at=(s * 1.09, 8.4, 24.9), axis='x', n=24, sharp=30)


@tool('chisel')
def chisel(t):
    """Western bevel-edge bench chisel, 19 mm, hornbeam handle with a brass ferrule and a steel hoop. Edge at the origin."""
    with t.tilt(-0.55):
        t.blade(9.4, 1.9, 0.42, 'steel', edge=0.85, side=0.5, land=0.09, th2=0.55)                                                  # bevel-edged blade
        t.loft([[(x, 9.4, z) for (x, z) in ((-0.95, -0.21), (0.95, -0.21), (0.95, 0.0), (0.45, 0.34), (-0.45, 0.34), (-0.95, 0.0))],
                [(0.42 * cos(a), 10.9, 0.42 * sin(a) + 0.05) for a in (radians(k) for k in (210, 330, 0, 60, 120, 180))]], 'steel', sharp=30)   # the shoulders drawing in to the neck
        t.lathe([(0.42, 10.85), (0.45, 11.5), (0.62, 11.75), (1.0, 11.95), (1.0, 11.95), (1.03, 12.15)], 'steel', at=(0, 0, 0.05), n=20, smooth=2)   # neck and bolster
        t.lathe([(1.04, 12.15), (1.07, 12.3), (1.07, 13.35), (1.1, 13.4), (1.1, 13.5)], 'brass', at=(0, 0, 0.05), n=24)              # ferrule, with its turned bead
        t.lathe([(1.1, 13.5), (1.16, 13.6), (1.3, 14.6), (1.5, 16.6), (1.56, 18.4), (1.46, 20.4), (1.3, 21.6), (1.3, 21.6), (1.32, 21.7)], 'wood_beech', at=(0, 0, 0.05), n=24, smooth=3)
        t.lathe([(1.34, 21.65), (1.36, 21.75), (1.36, 22.4), (1.3, 22.5)], 'steel_dark', at=(0, 0, 0.05), n=24)                      # hoop
        t.lathe([(1.26, 22.4), (1.22, 22.7), (1.0, 22.95), (0.55, 23.1), (0, 23.14)], 'wood_beech', at=(0, 0, 0.05), n=24, smooth=2, sharp=70)   # the struck end, mushroomed over


@tool('no4')
def no4(t):
    """Iron smoothing plane, Stanley No. 4 pattern, 245 mm. Origin under the sole, length along X, toe at +X."""
    # the casting: sole and cheeks ground bright, everything inside japanned black
    sole = t.box((24.6, 0.55, 5.56), 'iron', at=(0, 0.275, 0), bevel=0)
    t.cut(sole, t.box((0.45, 2, 5.2), 'iron', at=(2.0, 0.4, 0), bevel=0))                     # the mouth
    cheek = spline([(12.3, 0), (12.3, 0), (12.3, 1.45), (12.3, 1.45), (11.7, 1.95), (9.2, 2.1), (7.4, 2.5), (5.6, 3.5), (3.6, 4.5), (1.4, 4.85), (-0.8, 4.5),
                    (-2.8, 3.6), (-4.8, 2.6), (-7.4, 2.05), (-11.6, 1.85), (-12.3, 1.4), (-12.3, 1.4), (-12.3, 0), (-12.3, 0)], 3, closed=True)
    for s in (-1, 1):                                                                         # the cheeks come down to the sole in one face, as cast
        t.plate(cheek, 0.38, 'iron', plane='xy', at=(0, 0, s * 2.96), bevel=0.05, seg=1)
    t.box((23.9, 0.5, 5.56), 'japan', at=(0, 0.75, 0), bevel=0)                                # the bed between the cheeks
    t.box((0.5, 0.75, 5.56), 'japan', at=(11.85, 1.1, 0), bevel=0.1); t.box((0.5, 0.7, 5.56), 'japan', at=(-11.85, 1.05, 0), bevel=0.1)   # toe and heel walls
    t.lathe([(1.75, 0.95), (1.7, 1.2), (1.3, 1.55), (1.22, 1.75)], 'japan', at=(8.5, 0, 0), n=24, smooth=2)                               # knob boss
    t.box((5.4, 0.95, 2.6), 'japan', at=(-8.3, 1.4, 0), bevel=0.3, seg=2)                      # tote boss
    t.box((0.5, 0.9, 5.56), 'japan', at=(-3.2, 1.2, 0), bevel=0.15)                            # the rib the frog sits against
    t.box((1.6, 0.14, 0.5), 'japan', at=(10.2, 1.03, 0), bevel=0.04); t.box((0.5, 0.14, 1.6), 'japan', at=(10.2, 1.03, 0), bevel=0.04)    # a cast mark at the toe
    with t.at((1.98, 0.0, 0), (0, 0, radians(45))):                                            # everything bedded at 45°: +Y runs up the iron, +X is its upper face
        t.hexa([(-0.16, 1.2, -2.35), (-0.16, 1.2, 2.35), (-2.5, 1.2, 2.35), (-2.5, 1.2, -2.35),
                (-0.16, 8.3, -2.35), (-0.16, 8.3, 2.35), (-1.25, 8.3, 2.35), (-1.25, 8.3, -2.35)], 'japan', bevel=0.1)       # frog
        t.box((0.18, 7.0, 4.8), 'iron', at=(-0.09, 4.8, 0), bevel=0.02)                                                      # its ground face
        iron = [(-2.55, -0.3), (2.55, -0.3), (2.55, 17.6), (2.1, 18.3), (-2.1, 18.3), (-2.55, 17.6)]
        slot = [(-0.45, 6.0), (0.45, 6.0), (0.45, 13.5), (0.3, 13.9)] + arc(0, 14.9, 1.05, -70, 250, 10) + [(-0.3, 13.9), (-0.45, 13.5)]
        t.plate(iron, 0.28, 'steel', plane='yz', at=(0.16, 0, 0), holes=[slot], grain='y')                                    # the iron, with its slot
        t.bar([(0.9, 5.1, 0.05, 0, 0.03), (1.5, 5.1, 0.36, 0, 0.1), (2.7, 5.1, 0.2), (15.2, 5.1, 0.2), (15.6, 4.6, 0.2)], 'steel_dark', rot=(0, pi / 2, 0), at=(0.42, 0, 0))   # cap iron, with its sprung hump
        # lever cap: a nickel-plated casting, domed, with the keyhole for its screw and the cam lever at the top
        cap = spline([(-2.45, 3.1), (-2.45, 3.1), (2.45, 3.1), (2.45, 3.1), (2.5, 6.0), (2.45, 10.0), (2.2, 12.2), (1.5, 13.5), (1.5, 13.5), (-1.5, 13.5), (-1.5, 13.5),
                      (-2.2, 12.2), (-2.45, 10.0), (-2.5, 6.0)], 3, closed=True)
        key = arc(0, 7.4, 0.62, 200, 520, 12)[:-1] + [(0.3, 6.6), (0.3, 5.6)] + arc(0, 5.6, 0.3, 0, -180, 6)[1:-1] + [(-0.3, 5.6), (-0.3, 6.6)]
        t.plate(cap, 0.42, 'chrome', plane='yz', at=(0.76, 0, 0), holes=[key], bevel=0.16, seg=3)
        t.screw(0.52, 'steel', at=(0.66, 7.35, 0), axis='x', out=1, slot=90, h=0.42)                                            # lever cap screw
        t.carve(spline([(-1.1, 12.9), (1.1, 12.9), (1.25, 14.2), (0.9, 15.7), (0, 16.1), (-0.9, 15.7), (-1.25, 14.2)], 3, closed=True), 0.5, 'chrome', plane='yz', at=(1.2, 0, 0), rot=(0, 0, -0.14), round=0.4, grid=0.4)   # cam lever
        t.box((0.14, 6.4, 0.95), 'steel', at=(-0.05, 17.2, 0), bevel=0.03)                                                    # lateral adjusting lever
        t.cyl(0.66, 0.5, 'steel', at=(-0.2, 20.6, 0), axis='x', n=16, bevel=0.1)                                               # its thumb piece
    t.cyl(1.55, 0.72, 'brass', at=(-4.05, 3.6, 0), axis='x', n=20, bevel=0.1, flute=(26, 0.07))                                # depth-adjusting wheel, knurled
    t.cyl(0.3, 2.4, 'steel_dark', at=(-3.0, 3.6, 0), axis='x', n=10)                                                           # on its stud
    # tote and knob: rosewood, carved round, each held down by a rod with a brass nut
    tote = spline([(-5.5, 1.88), (-8.2, 1.88), (-10.7, 1.88), (-11.1, 3.0), (-10.6, 4.6), (-9.6, 6.6), (-8.9, 8.6), (-9.2, 10.4), (-10.4, 11.8), (-11.1, 12.7),
                   (-9.4, 13.0), (-7.6, 12.3), (-6.6, 11.0), (-6.3, 9.0), (-6.6, 7.0), (-7.2, 5.2), (-7.2, 3.8), (-6.2, 3.0), (-5.3, 2.6)], 4, closed=True)
    t.carve(tote, 2.5, 'wood_rose', plane='xy', round=1.2, grid=0.4, grain='y')
    t.screw(0.4, 'brass', at=(-8.75, 12.62, 0), axis='y', out=1, slot=0, h=0.2)
    t.screw(0.36, 'brass', at=(-5.9, 2.62, 0), axis='y', out=1, slot=90, h=0.16)
    t.lathe([(1.22, 1.75), (1.3, 1.9), (1.12, 2.5), (0.98, 3.3), (1.08, 4.3), (1.5, 5.4), (1.9, 6.2), (2.0, 6.9), (1.8, 7.5), (1.2, 7.9), (0.5, 8.05), (0, 8.07)], 'wood_rose', at=(8.5, 0, 0), n=28, smooth=3, sharp=60)
    t.screw(0.42, 'brass', at=(8.5, 8.02, 0), axis='y', out=1, slot=40, h=0.14)
