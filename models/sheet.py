# Kerf · tool models: one review strip per tool: the reference photo(s) on the left, four renders beside it.
# usage: python3 sheet.py <render dir> <refs dir> <out dir> id,id,…      (system Python with PIL)
import sys, os, json
from PIL import Image, ImageDraw

rd, refs, out, ids = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4].split(',')
os.makedirs(out, exist_ok=True)
info = json.load(open(os.path.join(rd, 'info.json')))
H = 540
for n in ids:
    tiles = []
    for suffix in ('', '_2'):
        p = os.path.join(refs, n + suffix + '.jpg')
        if os.path.exists(p):
            im = Image.open(p).convert('RGB'); im.thumbnail((720, H))
            bg = Image.new('RGB', (im.width, H), (24, 24, 24)); bg.paste(im, (0, (H - im.height) // 2)); tiles.append(bg)
    for i in range(4):
        p = os.path.join(rd, '%s_%d.jpg' % (n, i))
        if os.path.exists(p): tiles.append(Image.open(p).convert('RGB'))
    refs_ = [t for t in tiles if t.height == H and t.width != 600 or t.width < 600][:2]
    views = tiles[len(tiles) - 4:] if len(tiles) >= 4 else tiles
    refs_ = tiles[:len(tiles) - len(views)]
    top = refs_ + views[:max(1, 3 - len(refs_))]
    bottom = views[len(top) - len(refs_):]
    rows = [r for r in (top, bottom) if r]
    W = max(sum(t.width for t in r) + 4 * (len(r) - 1) for r in rows)
    sheet = Image.new('RGB', (W, 22 + (H + 4) * len(rows)), (24, 24, 24))
    for j, r in enumerate(rows):
        x = 0
        for t in r:
            sheet.paste(t, (x, 22 + j * (H + 4))); x += t.width + 4
    d = info.get(n, {})
    ImageDraw.Draw(sheet).text((6, 5), '%s · %s tris · size x %.1f  y %.1f  z %.1f cm · real photo(s) first when there is one, then: chest view, from behind, from above, close on the working end' % (
        n, d.get('tris'), d['hi'][0] - d['lo'][0], d['hi'][1] - d['lo'][1], d['hi'][2] - d['lo'][2]), fill=(230, 230, 230))
    sheet.save(os.path.join(out, n + '.jpg'), quality=84)
    print('sheet', n)
