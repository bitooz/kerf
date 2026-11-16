# Kerf · the hands that hold the tools, and the sleeve of the arm behind them. Built like a tool (build.py --files hands), one model for each way
# a hand closes, in the game's coordinates: the middle of the wrist at the origin, the fingers out along +Z, the back of the hand up (+Y),
# the thumb toward +X. That is a right hand; the game mirrors it for the left.
#
# Each hand is put together from rounded bones (a palm, the pads under the thumb and the little finger, three bones to a finger, three to the
# thumb), then melted into one skin by a voxel remesh, smoothed, and thinned to a few thousand triangles: the webbing between the fingers, the
# creases at the knuckles and the soft pads come from the melting, not from modelling. The nails are laid on after.
#
# How a hand closes is worked out, not drawn: a finger round a handle bends each joint only until it meets the handle (wrap), and the thumb is
# turned until its tip reaches where a thumb goes (reach). What the game needs to fit each hand to a tool (where the handle lies in the fist,
# where a pencil is held, how low the flat hand reaches) is printed as HANDMETA and copied into public/js/08g-hands.js.
import bpy, bmesh, json
from math import sin, cos, radians, pi, copysign
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import lib
from lib import tool, MATS

MATS['skin'] = dict(c=0xc8906f, m=0, r=0.55)
MATS['nail'] = dict(c=0xd49e8c, m=0, r=0.42)                  # the pink of the nail bed through the nail; it reads white if it is any paler
MATS['sleeve'] = dict(c=0x4b5562, m=0, r=0.95)               # a blue-grey work shirt, the cuff buttoned at the wrist

# a finger: its knuckle (x, y, z), the lengths of its three bones, its radius at the knuckle, how far it fans out (degrees, toward the thumb)
FINGERS = [('index', (2.6, 0.0, 9.45), (4.1, 2.4, 1.95), 0.85, 4),
           ('middle', (0.82, 0.12, 9.85), (4.5, 2.8, 2.05), 0.87, 0),
           ('ring', (-0.95, 0.04, 9.45), (4.2, 2.65, 2.0), 0.81, -4),
           ('pinky', (-2.6, -0.16, 8.55), (3.4, 1.95, 1.8), 0.71, -10)]
TAPER = (1.0, 0.92, 0.84, 0.76)                                  # a finger's radius at the knuckle, the two joints and the tip
THUMB_BASE, THUMB_LENS, THUMB_R = Vector((2.9, -0.95, 2.1)), (4.7, 3.25, 2.7), (1.25, 1.08, 0.98, 0.88)
FLAT = 0.86                                                    # fingers are a little flatter than round
HANDLE = dict(r=1.45, at=Vector((0.0, -2.95, 7.55)), ang=24)  # the fist closes on a handle this thick, lying here, the index end this many degrees toward the fingers


def chain(base, R0, lens, flex):
    """The joints of a finger: from its base, each bone turned by its flex (degrees) about the bone's own X, which bends it toward the palm."""
    pts, frames, R = [Vector(base)], [], R0.copy()
    for L, f in zip(lens, flex):
        R = R @ Matrix.Rotation(radians(f), 3, 'X'); frames.append(R.copy())
        pts.append(pts[-1] + R @ Vector((0, 0, L)))
    return pts, frames


def dist_line(p, a, d):
    v = p - a
    return (v - d * v.dot(d)).length


def wrap(base, R0, lens, rads, axis_at, axis_d, rc, most=(92, 105, 75)):
    """Bend each joint of a finger in turn until that bone meets a handle of radius rc lying along axis_d through axis_at."""
    flex, R, p = [], R0.copy(), Vector(base)
    for i, (L, mx) in enumerate(zip(lens, most)):
        got, best = None, (1e9, 0)
        for f in range(0, mx + 1):
            Rt = R @ Matrix.Rotation(radians(f), 3, 'X')
            q = p + Rt @ Vector((0, 0, L)); m = p + Rt @ Vector((0, 0, L * 0.6))
            gap = min(dist_line(q, axis_at, axis_d) - rads[i + 1] * FLAT, dist_line(m, axis_at, axis_d) - (rads[i] + rads[i + 1]) / 2 * FLAT) - rc
            if gap < best[0]: best = (gap, f)
            if gap <= 0.04: got = f; break
        f = got if got is not None else best[1]
        flex.append(f); R = R @ Matrix.Rotation(radians(f), 3, 'X'); p = p + R @ Vector((0, 0, L))
    return flex


def thumb_frame(yaw, pitch, roll):
    return Matrix.Rotation(radians(yaw), 3, 'Y') @ Matrix.Rotation(radians(pitch), 3, 'X') @ Matrix.Rotation(radians(roll), 3, 'Z')


def reach(target, keep_out=(), flex_lo=(0, 0, 0), flex_hi=(50, 60, 70), pad_dir=None):
    """Turn and bend the thumb until its tip is at target, its bones kept out of the capsules in keep_out (a, b, radius).
    pad_dir: which way the pad of the tip should face (the tip's own -Y), as nearly as can be."""
    best = None
    for yaw in range(-10, 75, 5):
        for pitch in range(0, 95, 5):
            for roll in range(-130, -19, 10):
                R0 = thumb_frame(yaw, pitch, roll)
                for f0 in range(flex_lo[0], flex_hi[0] + 1, 10):
                    for f1 in range(flex_lo[1], flex_hi[1] + 1, 10):
                        f2 = min(flex_hi[2], max(flex_lo[2], int(f1 * 1.1)))
                        pts, fr = chain(THUMB_BASE, R0, THUMB_LENS, (f0, f1, f2))
                        cost = (pts[-1] - target).length
                        if pad_dir is not None: cost += 0.6 * (1 - (fr[-1] @ Vector((0, -1, 0))).dot(pad_dir))
                        for a, b, r in keep_out:
                            for t in (0.5, 1.0):
                                for i in (1, 2):
                                    q = pts[i].lerp(pts[i + 1], t)
                                    d = seg_dist(q, a, b) - r - THUMB_R[i + 1]
                                    if d < 0: cost += -d * 3
                        if best is None or cost < best[0]: best = (cost, (yaw, pitch, roll), (f0, f1, f2))
    return best


def seg_dist(p, a, b):
    ab = b - a; t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
    return (p - (a + ab * t)).length


# ---------------------------------------------------------------------------------------------- the skin, as a distance field
# The hand is a field that says how far each point of space is outside the skin, built from rounded bones and pads, and turned into a mesh
# by surface nets. Where two pieces should flow into each other (a finger into the palm, the ball of the thumb into the heel of the hand)
# they are joined with a smooth minimum, which fills the corner the way flesh does; two fingers lying side by side are joined with a plain
# minimum, so they touch and stay two fingers.
import numpy as np


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def f_capsule(P, a, R, L, ra, rb, k=FLAT):
    """A rounded bone from a, along R's Z for L, radius ra at a and rb at the far end, flattened by k along R's Y."""
    M = np.array(R); l = (P - np.array(a)) @ M                                     # into the bone's own axes
    l[..., 1] /= k
    t = np.clip(l[..., 2] / L, 0, 1); r = ra + (rb - ra) * t
    return (np.sqrt(l[..., 0] ** 2 + l[..., 1] ** 2 + (l[..., 2] - t * L) ** 2) - r) * (0.5 + 0.5 * k)


def f_blob(P, c, rad, R=Matrix.Identity(3)):
    l = ((P - np.array(c)) @ np.array(R)) / np.array(rad)
    return (np.sqrt((l ** 2).sum(-1)) - 1) * min(rad)


def surface_nets(D, lo, h):
    """The zero surface of a field sampled on a grid, as quads: a point in every cell the surface passes through, at the mean of where it
    crosses the cell's edges, and a quad round every grid edge it crosses."""
    nx, ny, nz = D.shape; ins = D < 0
    C = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    cell = lambda a: a[C[0][0]:nx - 1 + C[0][0], 0:ny - 1, 0:nz - 1]
    corner = lambda a, c: a[c[0]:nx - 1 + c[0], c[1]:ny - 1 + c[1], c[2]:nz - 1 + c[2]]
    cnt = sum(corner(ins, c).astype(np.int8) for c in C); act = (cnt > 0) & (cnt < 8)
    acc = np.zeros(act.shape + (3,)); n = np.zeros(act.shape)
    for c0 in C:
        for ax in range(3):
            if c0[ax]: continue
            c1 = list(c0); c1[ax] = 1
            da, db = corner(D, c0), corner(D, c1); x = (da < 0) != (db < 0)
            t = np.where(x, da / np.where(x, da - db, 1), 0)
            off = np.array(c0, float); acc += x[..., None] * (off + t[..., None] * np.eye(3)[ax]); n += x
    idx = np.argwhere(act); V = (idx + acc[act] / n[act][:, None]) * h + np.array(lo)
    vid = -np.ones(act.shape, np.int64); vid[act] = np.arange(len(idx))
    F = []
    for ax in range(3):
        o = [(ax + 1) % 3, (ax + 2) % 3]
        sl = [slice(0, s - 1) if d != ax else slice(0, s - 1) for d, s in enumerate(D.shape)]
        e = np.argwhere(ins[tuple(sl)] != ins[tuple(slice(1, s) if d == ax else slice(0, s - 1) for d, s in enumerate(D.shape))])
        e = e[(e[:, o[0]] > 0) & (e[:, o[1]] > 0)]
        flip = ins[tuple(e.T)]
        def at(du, dv):
            q = e.copy(); q[:, o[0]] -= du; q[:, o[1]] -= dv; return vid[tuple(q.T)]
        q = np.stack([at(1, 1), at(0, 1), at(0, 0), at(1, 0)], 1)
        q[flip] = q[flip][:, ::-1]; F.append(q)
    F = np.concatenate(F); F = F[(F >= 0).all(1)]
    return V, F


def hand_field(P, fingers, thumb):
    """How far each point is outside the hand in this pose; and the joints, for the nails and the metadata."""
    pm = f_capsule(P, (0, -0.2, -6.5), Matrix.Identity(3), 6.8, 2.75, 2.85, 0.66)                       # the wrist, into the cuff
    for c, rad in (((0, -0.25, 3.0), (3.0, 1.45, 3.2)), ((0, -0.15, 6.4), (3.65, 1.38, 3.0))):          # the palm
        pm = smin(pm, f_blob(P, c, rad), 1.2)
    pm = smin(pm, f_capsule(P, (-2.5, -0.1, 8.5), Matrix.Rotation(radians(78), 3, 'Y'), 5.3, 1.05, 1.12, 0.85), 0.9)   # the row of knuckles
    pm = smin(pm, f_blob(P, (2.35, -1.05, 3.4), (1.55, 1.3, 2.7), Matrix.Rotation(radians(30), 3, 'Y')), 0.9)        # the ball of the thumb
    pm = smin(pm, f_blob(P, (-2.55, -0.9, 4.4), (1.2, 1.0, 3.1)), 0.9)                                            # the pad under the little finger
    joints, parts = {}, []
    for fname, base, lens, r, spread in FINGERS:
        pts, fr = chain(base, Matrix.Rotation(radians(spread), 3, 'Y'), lens, fingers[fname])
        rads = [r * k for k in TAPER]; joints[fname] = (pts, fr, rads)
        f = f_capsule(P, pts[0] - fr[0] @ Vector((0, 0, 0.8)), fr[0], lens[0] + 0.8, rads[0] * 1.04, rads[1])
        f = smin(f, f_capsule(P, pts[1], fr[1], lens[1], rads[1], rads[2]), 0.18)
        f = smin(f, f_capsule(P, pts[2], fr[2], lens[2], rads[2], rads[3]), 0.15)
        parts.append(smin(pm, f, 0.55))
    (yaw, pitch, roll), fl = thumb
    pts, fr = chain(THUMB_BASE, thumb_frame(yaw, pitch, roll), THUMB_LENS, fl); joints['thumb'] = (pts, fr, THUMB_R)
    f = f_capsule(P, pts[0], fr[0], THUMB_LENS[0], THUMB_R[0], THUMB_R[1], 0.9)
    f = smin(f, f_capsule(P, pts[1], fr[1], THUMB_LENS[1], THUMB_R[1], THUMB_R[2], 0.88), 0.2)
    f = smin(f, f_capsule(P, pts[2], fr[2], THUMB_LENS[2], THUMB_R[2], THUMB_R[3], 0.84), 0.15)
    parts.append(smin(pm, f, 1.0))
    return np.minimum.reduce(parts), joints


def blob(bm, c, rad, R=Matrix.Identity(3), n=18):
    rings = []
    for i in range(9):
        t = radians(-90 + 22.5 * i); rr, z = cos(t), sin(t)
        if rr < 1e-4: rings.append([bm.verts.new(c + R @ Vector((0, 0, z * rad[2])))]); continue
        rings.append([bm.verts.new(c + R @ Vector((rr * rad[0] * cos(2 * pi * j / n), rr * rad[1] * sin(2 * pi * j / n), z * rad[2]))) for j in range(n)])
    for A, B in zip(rings, rings[1:]):
        m = max(len(A), len(B))
        for i in range(m):
            j = (i + 1) % m
            f = (A[0], B[j], B[i]) if len(A) == 1 else (A[i], A[j], B[0]) if len(B) == 1 else (A[i], A[j], B[j], B[i])
            try: bm.faces.new(f)
            except ValueError: pass


# ---------------------------------------------------------------------------------------------- a hand in a pose
GRID = 0.1


def make_hand(t, name, fingers, thumb):
    """fingers: {name: (flex0, flex1, flex2)} · thumb: ((yaw, pitch, roll), (flex0, flex1, flex2)). Returns the joints, for the metadata."""
    _, joints = hand_field(np.zeros((1, 3)), fingers, thumb)
    allp = [p for (pts, fr, rads) in joints.values() for p in pts]
    lo = [min(min(p[i] for p in allp), (-4.5, -3.0, -7.0)[i]) - 1.6 for i in range(3)]
    hi = [max(max(p[i] for p in allp), (4.5, 2.5, 10.5)[i]) + 1.6 for i in range(3)]
    ax = [np.arange(lo[i], hi[i] + GRID, GRID) for i in range(3)]
    P = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    D, joints = hand_field(P, fingers, thumb)
    D[:, :, :int(1.2 / GRID)] = np.maximum(D[:, :, :int(1.2 / GRID)], 0.01)              # open where the wrist goes into the cuff: nothing to see there
    V, F = surface_nets(D, lo, GRID)
    me = bpy.data.meshes.new(name + '_skin'); me.from_pydata(V.tolist(), [], F.tolist()); me.validate()
    ob = bpy.data.objects.new(name + '_skin', me); bpy.context.scene.collection.objects.link(ob)
    sm = ob.modifiers.new('sm', 'SMOOTH'); sm.factor = 0.5; sm.iterations = 3
    tr = ob.modifiers.new('tr', 'TRIANGULATE')
    dc = ob.modifiers.new('dc', 'DECIMATE'); dc.ratio = 9000 / max(1, 2 * len(F))
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    m2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg); ob.modifiers.clear(); old = ob.data; ob.data = m2; bpy.data.meshes.remove(old)
    m2.polygons.foreach_set('use_smooth', [True] * len(m2.polygons)); m2.materials.append(lib.material('skin'))
    ob['kerf'] = {'mat': 'skin'}; t.pieces.append((ob, False))
    nails = [(pts[2], fr[2], (FINGERS[i][2][2] if i < 4 else THUMB_LENS[2]), rads[3] * (1 if i < 4 else 1.05)) for i, (pts, fr, rads) in enumerate(joints.values())]
    nb = bmesh.new()
    for a, R, L, r in nails:                                                  # a nail: a thin curved shell on the back of the last bone, over its far half
        blob(nb, a + R @ Vector((0, r * FLAT * 0.9, L * 0.62)), (r * 0.64, 0.16, L * 0.36), R, n=14)
    nme = bpy.data.meshes.new(name + '_nails'); nb.to_mesh(nme); nb.free()
    nob = bpy.data.objects.new(name + '_nails', nme); bpy.context.scene.collection.objects.link(nob)
    nme.polygons.foreach_set('use_smooth', [True] * len(nme.polygons)); nme.materials.append(lib.material('nail')); nob['kerf'] = {'mat': 'nail'}; t.pieces.append((nob, False))
    shade([ob, nob], joints)
    return joints


def shade(obs, joints):
    """Colour in the points: the hollows between the fingers and the creases darker (rays cast out from each point, as ambient occlusion),
    the knuckles and the finger ends a little redder, the back of the hand a shade darker than the palm."""
    import random
    rnd = random.Random(7)
    bms = []
    for o in obs:
        b = bmesh.new(); b.from_mesh(o.data); bms.append(b)
    allb = bmesh.new()
    for o in obs: allb.from_mesh(o.data)
    tree = BVHTree.FromBMesh(allb)
    dirs = []
    while len(dirs) < 24:
        v = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))
        if 0.05 < v.length <= 1: dirs.append(v.normalized())
    hot = [p for (pts, fr, rads) in joints.values() for p in pts[1:]]
    for o, b in zip(obs, bms):
        me = o.data
        ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = ca
        me.color_attributes.render_color_index = me.color_attributes.find('Col')
        nail = o.name.endswith('_nails')
        for v in b.verts:
            n = v.normal; hit = cnt = 0
            for d in dirs:
                if d.dot(n) <= 0: d = -d
                cnt += 1
                h = tree.ray_cast(v.co + n * 0.03, d, 1.6)
                if h[0] is not None: hit += 1 - h[3] / 1.6
            ao = 1 - 0.75 * hit / max(cnt, 1)
            r, g, bl = 1.0, 1.0, 1.0
            if not nail:
                near = min((v.co - p).length for p in hot)
                k = max(0.0, 1 - near / 1.1) * 0.5
                r, g, bl = 1.0, 1 - 0.1 * k, 1 - 0.12 * k
                if n.y > 0.3 and v.co.z < 10: g -= 0.04; bl -= 0.05; r -= 0.03          # the back of the hand: a shade deeper
            ca.data[v.index].color = (r * ao, g * ao, bl * ao, 1)
        b.free()
    allb.free()


# ---------------------------------------------------------------------------------------------- the poses
def fist_pose():
    rc, at, a = HANDLE['r'], HANDLE['at'], radians(HANDLE['ang'])
    d = Vector((cos(a), 0, sin(a)))
    fingers = {}
    for fname, base, lens, r, spread in FINGERS:
        fingers[fname] = wrap(base, Matrix.Rotation(radians(spread), 3, 'Y'), lens, [r * k for k in TAPER], at, d, rc)
    # the thumb comes round the other way and lies over the middle bones of the first two fingers
    pts_i, fr_i = chain(FINGERS[0][1], Matrix.Rotation(radians(FINGERS[0][4]), 3, 'Y'), FINGERS[0][2], fingers['index'])
    pts_m, fr_m = chain(FINGERS[1][1], Matrix.Rotation(radians(FINGERS[1][4]), 3, 'Y'), FINGERS[1][2], fingers['middle'])
    target = at + d * 1.0 + Vector((0, -1, 0)) * (rc + 0.95)                       # round the far side of the handle, over the ends of the first two fingers
    keep = [(at - d * 6, at + d * 6, rc), (pts_i[1], pts_i[2], 0.85), (pts_i[2], pts_i[3], 0.75), (pts_m[1], pts_m[2], 0.85), (pts_m[2], pts_m[3], 0.75)]
    best = reach(target, keep, (0, 0, 0), (60, 60, 60), pad_dir=Vector((0, 1, 0)))
    return fingers, (best[1], best[2]), dict(handle_at=list(at), handle_dir=list(d), handle_r=rc, thumb_err=round(best[0], 2))


def pen_pose():
    fingers = {'index': (42, 46, 10), 'middle': (46, 60, 30), 'ring': (58, 78, 44), 'pinky': (64, 84, 44)}
    pi_, fi_ = chain(FINGERS[0][1], Matrix.Rotation(radians(FINGERS[0][4]), 3, 'Y'), FINGERS[0][2], fingers['index'])
    pm_, fm_ = chain(FINGERS[1][1], Matrix.Rotation(radians(FINGERS[1][4]), 3, 'Y'), FINGERS[1][2], fingers['middle'])
    pad = pi_[3] - fi_[2] @ Vector((0, 0, 0.55)) + fi_[2] @ Vector((0, -0.62, 0))            # under the end of the index finger
    rest = pm_[3] - fm_[2] @ Vector((0, 0, 0.7)) + fm_[2] @ Vector((0.75, -0.2, 0))           # the side of the middle finger's end, toward the thumb
    pen_r = 0.45
    c = (pad + rest) / 2 + Vector((0, -pen_r, 0))
    web = Vector((FINGERS[0][1][0] + 1.0, 0.9, FINGERS[0][1][2] - 0.6))                        # where it lies back against the hand, over the root of the index finger
    d = (web - c).normalized()                                                                 # along the pencil, from its point back toward its end
    target = c + Vector((1.05, 0.15, -0.35))
    keep = [(c - d * 4, c + d * 12, pen_r), (pi_[2], pi_[3], 0.75)]
    best = reach(target, keep, (0, 0, 0), (50, 50, 50))
    return fingers, (best[1], best[2]), dict(pen_at=list(c), pen_dir=list(d), thumb_err=round(best[0], 2))


FLAT_POSE = ({'index': (6, 6, 3), 'middle': (5, 6, 3), 'ring': (6, 7, 4), 'pinky': (8, 8, 4)}, ((42, 6, -80), (6, 6, 4)))
OPEN_POSE = ({'index': (18, 26, 14), 'middle': (22, 32, 18), 'ring': (26, 38, 22), 'pinky': (30, 44, 26)}, ((28, 32, -80), (14, 18, 18)))
META = {}


@tool('hand_fist')
def hand_fist(t):
    f, th, m = fist_pose(); make_hand(t, 'hand_fist', f, th); META['fist'] = dict(m, fingers=f, thumb=th)


@tool('hand_pen')
def hand_pen(t):
    f, th, m = pen_pose(); make_hand(t, 'hand_pen', f, th); META['pen'] = dict(m, fingers=f, thumb=th)


@tool('hand_flat')
def hand_flat(t):
    make_hand(t, 'hand_flat', *FLAT_POSE); sk = t.pieces[-2][0]
    META['flat'] = dict(low=round(min(v.co.y for v in sk.data.vertices), 2))                   # how far below the wrist's middle the flat hand reaches: it is laid that high over the wood


@tool('hand_open')
def hand_open(t):
    make_hand(t, 'hand_open', *OPEN_POSE)


@tool('sleeve')
def sleeve(t):
    """The forearm in its sleeve, from the cuff at the wrist (the origin) back to the elbow along -Z: a little loose, creased, the cuff turned
    in so that it has a thickness, and the far end closed (the game fades it out before there)."""
    n, rings, L = 30, [], 27.0
    for i in range(40):
        z = 0.6 - (L + 0.6) * i / 39; s = -z / L
        rx, ry = 3.25 + 1.35 * s, 2.75 + 1.45 * s
        cuff = 0.2 if z > -2.6 else 0.0
        ring = []
        for j in range(n):
            ph = 2 * pi * j / n
            fold = (0.05 * sin(2 * ph + z * 0.31 + 0.7) + 0.035 * sin(3 * ph - z * 0.53) + 0.07 * max(0.0, sin(z * 0.9 + 0.6 * sin(ph))) ** 3 * s) * min(1, s * 4) * (cuff == 0)
            ring.append((cos(ph) * (rx + cuff + fold), sin(ph) * (ry + cuff + fold), z))
        rings.append(ring)
    lip = [[(x * 0.86, y * 0.86, 0.45) for x, y, z in rings[0]], [(x * 0.83, y * 0.83, -1.6) for x, y, z in rings[0]]]   # the inside of the cuff
    t.loft(lip[::-1] + rings, 'sleeve', caps=True, sharp=70)
    if META: print('HANDMETA', json.dumps(META))                  # built last: what the game needs (HMETA in public/js/08g-hands.js)
