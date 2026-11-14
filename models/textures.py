# Kerf · tool models: the shared maps, drawn with numpy. Every one repeats in both directions, so a tool needs no unwrapping:
# its UVs are just centimetres. The grain, the brushing and the bristles run along u (left to right in the picture).
# usage: python3 textures.py <out dir>      (system Python with numpy and PIL)
import sys, os
import numpy as np
from PIL import Image

OUT = sys.argv[1] if len(sys.argv) > 1 else 'tex'
os.makedirs(OUT, exist_ok=True)
N = 512


def fnoise(n, beta, seed, ax=1.0, ay=1.0, lo=0.0):
    """Periodic 1/f^beta noise in 0–1. ax, ay > 1 smooth it along x or y (ax=30 gives streaks that run along x)."""
    rng = np.random.default_rng(seed)
    f = np.fft.fftfreq(n) * n
    fx, fy = np.meshgrid(f, f)
    k = np.sqrt((fx * ax) ** 2 + (fy * ay) ** 2)
    k[0, 0] = 1
    amp = 1 / k ** beta
    amp[k < lo] = 0
    spec = (rng.normal(size=(n, n)) + 1j * rng.normal(size=(n, n))) * amp
    spec[0, 0] = 0
    x = np.fft.ifft2(spec).real
    return (x - x.min()) / (x.max() - x.min())


def norm(x):
    return (x - x.min()) / (x.max() - x.min() + 1e-9)


def contrast(x, k, mid=0.5):
    return np.clip((x - mid) * k + mid, 0, 1)


def blur(x, r):
    """Periodic gaussian blur."""
    n = x.shape[0]
    f = np.fft.fftfreq(n)
    fx, fy = np.meshgrid(f, f)
    g = np.exp(-2 * (np.pi * r) ** 2 * (fx ** 2 + fy ** 2))
    return np.fft.ifft2(np.fft.fft2(x) * g).real


def scratches(n, count, seed, length=(40, 300), angle=0.12, width=1):
    """Thin scratches, mostly along x, wrapping round the edges. Returns 0–1 strength."""
    rng = np.random.default_rng(seed)
    out = np.zeros((n, n))
    for _ in range(count):
        x0, y0 = rng.uniform(0, n, 2)
        L = rng.uniform(*length)
        a = rng.normal(0, angle)
        s = rng.uniform(0.3, 1)
        m = int(L)
        t = np.arange(m)
        xs = (x0 + t * np.cos(a)).astype(int) % n
        ys = (y0 + t * np.sin(a)).astype(int) % n
        fade = np.sin(np.pi * t / m) ** 0.5
        for w in range(width):
            np.maximum.at(out, ((ys + w) % n, xs), s * fade)
    return out


def normal_from(h, strength):
    """Height map → tangent-space normal map (glTF convention, +Y up in the picture), periodic."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * strength      # image rows run downward; v runs upward
    nz = np.ones_like(h)
    l = np.sqrt(dx * dx + dy * dy + nz * nz)
    return np.dstack([(-dx / l) * 0.5 + 0.5, (-dy / l) * 0.5 + 0.5, (nz / l) * 0.5 + 0.5])


def save(name, rgb, q=82, size=None):
    a = (np.clip(rgb, 0, 1) * 255 + 0.5).astype(np.uint8)
    im = Image.fromarray(a, 'RGB')
    if size:
        im = im.resize((size, size), Image.LANCZOS)
    im.save(os.path.join(OUT, name + '.jpg'), quality=q, optimize=True, subsampling=1)
    print(name, os.path.getsize(os.path.join(OUT, name + '.jpg')) // 1024, 'KB')


def orm(rough, metal):
    return np.dstack([np.ones_like(rough), rough, np.full_like(rough, metal)])


def tint(v, lo, hi):
    """Greyscale 0–1 → colour between two sRGB triples."""
    lo = np.array(lo) / 255; hi = np.array(hi) / 255
    return lo + (hi - lo) * v[..., None]


# ------------------------------------------------------------------ bright tool steel: brushed along u, a little patina, scratches
def steel():
    brush = fnoise(N, 0.6, 1, ax=60, ay=1.0)                    # fine streaks along x
    brush2 = fnoise(N, 1.0, 2, ax=12, ay=1.0)
    mott = contrast(fnoise(N, 2.2, 3), 2.2)                     # soft patches of patina
    spots = np.clip(contrast(fnoise(N, 1.4, 4, lo=6), 5, 0.72), 0, 1)      # small dark stains
    sc = scratches(N, 46, 5)
    sc2 = scratches(N, 14, 6, length=(60, 220), angle=0.9)
    v = 0.72 + (brush - 0.5) * 0.20 + (brush2 - 0.5) * 0.10 - mott * 0.035 - spots * 0.03 + sc * 0.10 + sc2 * 0.06
    col = np.dstack([v * 0.985, v * 0.995, v * 1.01])
    col -= (mott * 0.02)[..., None] * np.array([0.0, 0.35, 1.0])             # patina leans a touch brown
    save('steel_c', col, 84)
    r = 0.30 + (brush - 0.5) * 0.22 + mott * 0.08 + spots * 0.10 + sc * 0.18 + sc2 * 0.12
    save('steel_r', orm(np.clip(r, 0.12, 0.9), 1.0), 80, 256)


# ------------------------------------------------------------------ dark steel: blued, oil-black, with grey wear
def dark():
    brush = fnoise(N, 0.8, 11, ax=20, ay=1.0)
    mott = fnoise(N, 2.0, 12)
    wear = np.clip(contrast(fnoise(N, 1.6, 13, lo=2), 4, 0.66), 0, 1)       # rubbed-through grey patches
    pit = np.clip(contrast(fnoise(N, 0.6, 14, lo=20), 6, 0.80), 0, 1)
    sc = scratches(N, 30, 15, angle=0.5)
    v = 0.20 + (brush - 0.5) * 0.08 + (mott - 0.5) * 0.06 + wear * 0.05 + sc * 0.12 - pit * 0.05
    col = np.dstack([v * 0.97, v * 0.99, v * 1.06])
    col += (np.clip(mott - 0.6, 0, 1) * 0.05)[..., None] * np.array([1.0, 0.45, 0.1])   # a breath of rust in the hollows
    save('dark_c', col, 84)
    r = 0.50 + (mott - 0.5) * 0.16 - wear * 0.08 + pit * 0.15 - sc * 0.1 + (brush - 0.5) * 0.12
    save('dark_r', orm(np.clip(r, 0.2, 0.95), 1.0), 80, 256)


# ------------------------------------------------------------------ brass: brushed, tarnished brown in patches
def brass():
    brush = fnoise(N, 0.7, 21, ax=50, ay=1.0)
    tarn = contrast(fnoise(N, 2.0, 22), 2.4)
    spots = np.clip(contrast(fnoise(N, 1.2, 23, lo=8), 5, 0.75), 0, 1)
    sc = scratches(N, 34, 24, angle=0.4)
    v = 1.0 + (brush - 0.5) * 0.12 + sc * 0.10
    base = np.array([0.86, 0.66, 0.30]); dull = np.array([0.52, 0.36, 0.16])
    t = np.clip(tarn * 0.22 + spots * 0.14, 0, 1)[..., None]
    col = (base * (1 - t) + dull * t) * v[..., None]
    save('brass_c', col, 84)
    r = 0.28 + (brush - 0.5) * 0.18 + tarn * 0.12 + spots * 0.1 + sc * 0.12
    save('brass_r', orm(np.clip(r, 0.12, 0.9), 1.0), 80, 256)


# ------------------------------------------------------------------ wood
def wood(name, seed, base, late, rings, warp, pores, pore_len, fleck=0.0, streak=0.0, streak_col=(30, 18, 12), grime=0.12):
    """Growth lines along u. rings: how many across the tile · warp: how much they wander · pores: strength of the fine dashes."""
    y = (np.arange(N) / N)[:, None] * np.ones((1, N))
    w = (fnoise(N, 2.4, seed, ax=3.0, ay=1.0) - 0.5) * warp
    ph = y * rings + w * rings + 0.45 * np.sin(2 * np.pi * (y * 2 + seed * 0.37)) + 0.25 * np.sin(2 * np.pi * (y * 5 + seed * 0.11))
    saw = ph - np.floor(ph)                                    # ramps 0→1 across each ring: pale early wood, then a dark line of late wood
    line = np.clip((saw - 0.55) / 0.45, 0, 1) ** 3.0 * np.clip((1 - saw) / 0.06, 0, 1)
    # the ramp has to close on itself: an integer number of rings, and the warp is periodic already
    fine = fnoise(N, 0.9, seed + 1, ax=pore_len, ay=1.0)       # pores and fibres drawn out along the grain
    dash = np.clip(contrast(fnoise(N, 0.5, seed + 2, ax=pore_len * 0.6, ay=1.0, lo=10), 4.5, 0.72), 0, 1)
    tone = fnoise(N, 2.2, seed + 3, ax=2.0)                    # broad colour drift
    v = np.clip(0.16 + line * 0.55 + (fine - 0.5) * 0.4 * pores + dash * 0.5 * pores + (tone - 0.5) * 0.14, 0, 1)
    col = tint(1 - v, late, base)
    if fleck:                                                  # beech: short dark flecks of the rays
        fl = np.clip(contrast(fnoise(N, 0.3, seed + 4, ax=9, ay=1.6, lo=14), 7, 0.80), 0, 1)
        col -= (fl * fleck)[..., None] * np.array([0.25, 0.22, 0.16])
    if streak:                                                 # rosewood: near-black veins
        st = fnoise(N, 2.0, seed + 5, ax=9.0, ay=1.0)
        st = np.clip(contrast(np.abs(np.sin(st * 26)), 3.5, 0.82), 0, 1) * np.clip(contrast(fnoise(N, 2, seed + 6), 3), 0, 1)
        sc = np.array(streak_col) / 255
        col = col * (1 - st[..., None] * streak) + sc * (st[..., None] * streak)
    g = np.clip(contrast(fnoise(N, 2.2, seed + 7, ax=2.5), 1.6, 0.5), 0, 1)  # where hands and years have darkened it
    col *= (1 - g * grime)[..., None]
    save(name + '_c', col, 82)
    return line, fine, g


def woods():
    line, fine, g = wood('beech', 31, (214, 168, 110), (150, 100, 56), 9, 0.06, 0.55, 26, fleck=0.5, grime=0.08)
    wood('oak', 41, (196, 152, 92), (112, 76, 40), 12, 0.05, 1.0, 34, grime=0.08)
    wood('rose', 51, (94, 52, 36), (44, 24, 17), 14, 0.08, 0.5, 30, streak=0.45, grime=0.06)
    # one roughness map for all woods: handled smooth where it is darkest, open grain a little rougher
    r = 0.50 + (fine - 0.5) * 0.22 + line * 0.08 - g * 0.16
    save('wood_r', orm(np.clip(r, 0.25, 0.9), 0.0), 80, 256)


def bamboo():
    fine = fnoise(N, 0.8, 61, ax=70, ay=1.0)
    fib = np.clip(contrast(fnoise(N, 0.4, 62, ax=80, ay=1.0, lo=12), 4, 0.7), 0, 1)
    tone = fnoise(N, 2.2, 63, ax=3)
    blot = np.clip(contrast(fnoise(N, 1.8, 64), 4, 0.68), 0, 1)
    v = np.clip(0.25 + (fine - 0.5) * 0.45 + fib * 0.35 + (tone - 0.5) * 0.12, 0, 1)
    col = tint(1 - v, (176, 138, 72), (224, 200, 132))
    col -= (blot * 0.05)[..., None] * np.array([0.5, 0.6, 0.9])
    save('bamboo_c', col, 82)


# ------------------------------------------------------------------ rattan wound round a saw handle: bands across the grain
def rattan():
    n = 256
    bands = 14
    x = (np.arange(n) / n)[None, :] * np.ones((n, 1))
    ph = x * bands
    t = ph - np.floor(ph)
    h = np.sin(np.pi * t) ** 0.55                              # each winding is a flattened hump
    idx = np.floor(ph).astype(int)
    rng = np.random.default_rng(71)
    shade = rng.uniform(0.82, 1.0, bands)[idx]
    fib = fnoise(n, 0.8, 72, ax=1.0, ay=30)                    # fibres run round the handle, i.e. along v
    v = np.clip(shade * (0.55 + h * 0.45) + (fib - 0.5) * 0.18, 0, 1)
    col = tint(v, (150, 108, 58), (232, 198, 136))
    save('rattan_c', col, 84, None)
    save('rattan_n', normal_from(h + (fib - 0.5) * 0.08, 5.0), 86, None)


def cord():
    n = 128
    y, x = np.mgrid[0:n, 0:n] / n
    strands = 6
    ph = (x * strands + y * 2.0)                               # diagonal lay; 2 turns down the tile height so it wraps
    t = ph - np.floor(ph)
    h = np.sin(np.pi * t) ** 0.7
    fz = fnoise(n, 0.7, 81, ax=4, ay=1)
    v = np.clip(0.35 + h * 0.6 + (fz - 0.5) * 0.3, 0, 1)
    col = tint(v, (118, 96, 66), (222, 204, 168))
    save('cord_c', col, 84, None)
    save('cord_n', normal_from(h + (fz - 0.5) * 0.15, 3.0), 86, None)


def cork():
    a = fnoise(N, 1.2, 91, lo=3)
    holes = np.clip(contrast(fnoise(N, 0.7, 92, lo=10), 6, 0.78), 0, 1)
    gran = fnoise(N, 0.4, 93, lo=20)
    v = np.clip(0.62 + (a - 0.5) * 0.4 + (gran - 0.5) * 0.25 - holes * 0.5, 0, 1)
    col = tint(v, (104, 70, 40), (206, 164, 112))
    save('cork_c', col, 82, 256)
    save('cork_n', normal_from(blur(v, 0.8), 4.0), 84, 256)
    # garnet paper
    g1 = fnoise(N, 0.2, 94, lo=30)
    g2 = np.clip(contrast(fnoise(N, 0.3, 95, lo=40), 5, 0.8), 0, 1)
    wearp = fnoise(N, 2.0, 96)
    v = np.clip(0.45 + (g1 - 0.5) * 0.5 + (wearp - 0.5) * 0.25, 0, 1)
    col = tint(v, (104, 52, 30), (188, 112, 66)) + (g2 * 0.25)[..., None]
    save('sand_c', col, 82, 256)


def bristle():
    n = 256
    a = fnoise(n, 0.5, 101, ax=90, ay=1.0)
    b = fnoise(n, 1.0, 102, ax=40, ay=1.0)
    clump = fnoise(n, 1.8, 103, ax=6, ay=1.0)
    h = np.clip(0.5 + (a - 0.5) * 0.9 + (b - 0.5) * 0.5, 0, 1)
    v = np.clip(0.62 + (h - 0.5) * 0.7 + (clump - 0.5) * 0.3, 0, 1)
    save('bristle_c', np.dstack([v, v, v]), 84, None)
    save('bristle_n', normal_from(h, 3.0), 86, None)


def rasp_file():
    n = 256
    # rasp: staggered rows of raised triangular teeth, each with a steep face toward +u
    rows, cols = 8, 8
    y, x = np.mgrid[0:n, 0:n] / n
    h = np.zeros((n, n))
    for r in range(rows):
        off = 0.5 if r % 2 else 0.0
        for c in range(cols):
            cx = (c + off + 0.5) / cols; cy = (r + 0.5) / rows
            dx = ((x - cx + 0.5) % 1) - 0.5; dy = ((y - cy + 0.5) % 1) - 0.5
            u = dx * cols; v = dy * rows
            tooth = np.clip(1 - np.abs(v) * 2.4 - np.clip(-u, 0, 1) * 1.6 - np.clip(u, 0, 1) * 5.0, 0, 1)
            h = np.maximum(h, tooth)
    save('rasp_n', normal_from(blur(h, 0.7), 9.0), 88, None)
    # file: two sets of diagonal cuts
    a = (x * 16 + y * 16); b = (x * 12 - y * 12)
    h = np.minimum((a - np.floor(a)), (b - np.floor(b)) * 0.8 + 0.2)
    save('file_n', normal_from(blur(h, 0.6), 5.0), 88, None)


def gloss():
    a = fnoise(256, 2.0, 111)
    b = np.clip(contrast(fnoise(256, 1.2, 112, lo=4), 4, 0.7), 0, 1)
    sc = scratches(256, 22, 113, length=(20, 120), angle=1.2)
    r = 0.34 + (a - 0.5) * 0.22 + b * 0.16 + sc * 0.2
    save('gloss_r', orm(np.clip(r, 0.15, 0.9), 0.0), 80, None)



# ------------------------------------------------------------------ engraved and printed faces. Drawn at twice the size and reduced, so that the lines are clean;
# kept as PNGs of a few colours, which weigh little because a scale is the same few marks over and over.
from PIL import ImageDraw, ImageFont
MONO = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf'
CJK = '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc'
STEEL, INK = (203, 207, 212), (26, 27, 30)


def font(path, size, index=0):
    try: return ImageFont.truetype(path, size, index=index)
    except Exception: return ImageFont.load_default()


def decal(name, W, H, draw, ground, colours=24):
    im = Image.new('RGB', (W * 2, H * 2), ground); g = ImageDraw.Draw(im); draw(g, W * 2, H * 2)
    im = im.resize((W, H), Image.LANCZOS).quantize(colours, method=Image.MEDIANCUT, dither=Image.NONE)
    p = os.path.join(OUT, name + '.png'); im.save(p, optimize=True); print(name, os.path.getsize(p) // 1024, 'KB')


def ticks(g, W, n, y0, sizes, wide, down=True, x0=0.0, x1=1.0, fill=INK):
    """n divisions between x0 and x1 (shares of the width); every 10th, 5th and single one as tall as sizes say."""
    for i in range(n + 1):
        x = (x0 + (x1 - x0) * i / n) * W; k = sizes[0] if i % 10 == 0 else sizes[1] if i % 5 == 0 else sizes[2]; w = wide if i % 10 == 0 else wide * 0.6
        g.rectangle([x - w / 2, y0 if down else y0 - k, x + w / 2, y0 + k if down else y0], fill=fill)


def decals():
    def rule(g, W, H):
        ticks(g, W, 1000, 0, (H * 0.47, H * 0.33, H * 0.2), 4.4); f = font(MONO, 46)
        for i in range(20, 1000, 20): g.text((i * W / 1000 + 9, H * 0.52), str(i), font=f, fill=INK)
    decal('d_rule', 4096, 128, rule, STEEL, 8)

    def sashi(g, W, H):
        ticks(g, W, 500, 0, (H * 0.47, H * 0.34, H * 0.2), 4.0); f = font(MONO, 34)
        for i in range(10, 500, 10): g.text((i * W / 500 + 7, H * 0.52), str(i // 10), font=f, fill=INK)
    decal('d_sashi', 2048, 64, sashi, STEEL, 8)

    def caliper(g, W, H):
        ticks(g, W, 195, 0, (H * 0.34, H * 0.25, H * 0.16), 5.0, x0=20 / 240, x1=215 / 240); f = font(MONO, 50)
        for i in range(0, 196, 10): g.text(((20 + i) * W / 240 + 9, H * 0.3), str(i // 10), font=f, fill=INK)
        for i in range(0, 123):
            x = (20 + i * 25.4 / 16) * W / 240; k = H * (0.27 if i % 16 == 0 else 0.2 if i % 8 == 0 else 0.15 if i % 4 == 0 else 0.09)
            g.rectangle([x - 1.6, H - k, x + 1.6, H], fill=INK)
            if i % 16 == 0: g.text((x + 8, H * 0.6), str(i // 16), font=font(MONO, 40), fill=INK)
    decal('d_caliper', 2048, 128, caliper, STEEL, 8)

    def vernier(g, W, H):
        ticks(g, W, 50, H, (H * 0.5, H * 0.4, H * 0.28), 5.0, down=False, x0=0.06, x1=0.94); f = font(MONO, 40)
        for i in range(0, 11, 2): g.text(((0.06 + 0.88 * i / 10) * W - 12, H * 0.02), str(i), font=f, fill=INK)
    decal('d_vernier', 512, 64, vernier, STEEL, 8)

    def tape(g, W, H):
        for i in range(0, 141):
            x = W - i * W / 140; ten = i % 10 == 0; k = H * (0.34 if ten else 0.25 if i % 5 == 0 else 0.15); w = 5 if ten else 3.4
            g.rectangle([x - w / 2, 0, x + w / 2, k], fill=INK); g.rectangle([x - 1.7, H - k * 0.5, x + 1.7, H], fill=INK)
        for i in range(10, 140, 10):
            x = W - i * W / 140; f = font(MONO, 92 if i % 100 == 0 else 76); s_ = str(i // 10); w = g.textlength(s_, font=f)
            g.text((x - w / 2, H * 0.36), s_, font=f, fill=(170, 34, 26) if i % 100 == 0 else INK)
    decal('d_tape', 1024, 136, tape, (240, 208, 72), 16)

    def luban(g, W, H):
        words = ['财', '病', '离', '义', '官', '劫', '害', '本']; lucky = [1, 0, 0, 1, 1, 0, 0, 1]; red, blk = (176, 36, 26), (27, 25, 23)
        f = font(CJK, 190, 2); fs = font(MONO, 56)
        for i in range(8):
            x0 = i * W / 8; w = W / 8; ink = red if lucky[i] else blk
            g.rectangle([x0 + 6, 14, x0 + w - 6, 24], fill=ink); g.rectangle([x0 + 6, H * 0.57, x0 + w - 6, H * 0.57 + 6], fill=ink)
            tw = g.textlength(words[i], font=f); g.text((x0 + (w - tw) / 2, H * 0.07), words[i], font=f, fill=ink)
            g.rectangle([x0 - 4, 0, x0 + 4, H * 0.63], fill=blk)
            for k in range(1, 4): g.rectangle([x0 + k * w / 4 - 2, H * 0.52, x0 + k * w / 4 + 2, H * 0.63], fill=blk)
        g.rectangle([0, H * 0.63, W, H * 0.63 + 6], fill=blk)
        ticks(g, W, 429, H, (H * 0.19, H * 0.13, H * 0.08), 4.6, down=False, fill=blk)
        for i in range(20, 429, 20): g.text((i * W / 429 + 8, H * 0.66), str(i // 10), font=fs, fill=blk)
    decal('d_luban', 2048, 240, luban, (232, 196, 74), 16)

    def glue(g, W, H):
        g.rectangle([0, 0, W, H * 0.38], fill=(44, 93, 138)); g.rectangle([0, H * 0.38, W, H * 0.41], fill=(201, 160, 74)); f = font(MONO, 84); f2 = font(MONO, 40)
        for j, word in enumerate(('WOOD', 'GLUE')): w = g.textlength(word, font=f); g.text(((W - w) / 2, H * (0.03 + 0.17 * j)), word, font=f, fill=(244, 241, 232))
        for j, word in enumerate(('PVA  interior', 'sets in 30 min', '250 ml')): w = g.textlength(word, font=f2); g.text(((W - w) / 2, H * (0.5 + 0.14 * j)), word, font=f2, fill=(43, 38, 34))
    decal('d_glue', 256, 256, glue, (244, 241, 232), 16)


steel(); dark(); brass(); woods(); bamboo(); rattan(); cord(); cork(); bristle(); rasp_file(); gloss(); decals()
print('total', sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)) // 1024, 'KB')
