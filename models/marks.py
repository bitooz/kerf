# Kerf · tool models: the makers' marks. One small picture (tex/marks.png, white with the ink in its alpha) holds them all; this table says where each sits.
# Read by textures.py, which draws them, and by lib.py, which lays one on a tool with t.mark(). Pure Python, so both can import it.
SIZE = 512
MARKS = {                       # name: (x, y, w, h) in pixels, from the top left
    'saw_etch':   (0, 0, 320, 190),      # the etch on a hand saw's blade: KERF & SONS · WARRANTED · CAST STEEL in an oval, with a keystone
    'stamp_kerf': (0, 200, 200, 84),     # struck into steel: KERF over CAST STEEL (chisel blades, plane irons, square blades)
    'stamp_oz':   (210, 200, 150, 84),   # struck into a hammer's cheek: 16 oz over DROP FORGED
    'brand_kerf': (0, 296, 200, 90),     # burned into wood: KERF in a rounded frame (mallet heads, stocks, saw handles)
    'kanji':      (330, 0, 70, 190),     # chiselled into a Japanese blade: 手打 本鋼 in a column
    'letter':     (410, 0, 96, 96),      # the letter on the side of a letter punch
    'letter_rev': (410, 104, 96, 96),    # and the same letter reversed, as it stands on the punch's face
    'warranted':  (210, 296, 190, 60),   # WARRANTED, for the blade of a square
    'no4':        (0, 396, 150, 70),     # No 4, for a plane's iron
}
