"""Contact sheets. `lit` copies the maths of src/render/midnight.ts closely enough to judge a layer at night."""
from wltex import *

def lin(s): s = np.asarray(s, float); return s * (s * (s * .305306011 + .682171111) + .012522878)
def srgb(l): l = np.clip(l, 0, None); return np.where(l < .0031308, l * 12.92, 1.055 * np.maximum(l, 1e-9) ** (1 / 2.4) - .055)
def hexc(h): return lin([(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255])
def film(x): x = x * .9; return srgb(sat(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14)))
def hash2(x, y):
    q = np.stack([x, y, x]) * .1031 % 1; q = q + (q * (q[[1, 2, 0]] + 33.33)).sum(0); return ((q[0] + q[1]) * q[2]) % 1

def lit(t, col, col2, kind='wall', cells=None, glow=.5, tiles=1, day=False, seed=0):
    """t: layer, image rows down. kind: wall, window, ground, picture. Light: a warm lamp from the left, cool neon from the right."""
    t = np.tile(t, (tiles, tiles, 1)); h, w = t.shape[:2]; u, y = grid(h, w); r, g, b, a = [t[..., i][..., None] for i in range(4)]
    c1, c2 = hexc(col), hexc(col2); L = hexc(0x3a3f86) * .5 + hexc(0x7f93d8) * .18
    L = L + mix(hexc(0xff9a3c), 1, .25) * (1.25 * np.exp(-((u - .12) ** 2 + (y - .55) ** 2) * 3.2))[..., None] + hexc(0x29e0ff) * (.55 * np.exp(-((u - .95) ** 2 + (y - .3) ** 2) * 4))[..., None] + hexc(0xff2e9a) * (.35 * np.exp(-((u - .7) ** 2 + (y - 1.) ** 2) * 6))[..., None]
    if day: L = np.ones(3) * 1.15
    if kind == 'picture':
        pic = lin(t[..., :3]); out = pic * 2.4 * glow * 2; bg = np.array([.012, .014, .035]); return film(np.where(a > .42, out, bg))
    alb = c1 * r * 2; alb = mix(alb, c2 * (r * 1.4 + .3), g); emit = 0
    if kind == 'window':
        cx, cy = np.floor(u * tiles * cells[0]) + seed, np.floor((1 - y) * tiles * cells[1]); H, h2 = hash2(cx + 9.7, cy + 9.7), hash2(cy * 1.7 + 3.1, cx * 1.7 + 3.1)
        on = (H >= 1 - (.16 + .44 * glow)) * (0 if day else 1); ti = np.where((h2 < .62)[..., None], (1, .66, .34), np.where((h2 < .86)[..., None], (.62, .86, 1), np.where((h2 < .93)[..., None], (1, .36, .62), (.35, 1, .86))))
        emit = ti * b * on[..., None] * (.55 + 1.5 * h2 * h2)[..., None] * 1.5
    else: emit = mix(c2, np.array([1, .8, .5]), .35) * b * (glow * 3 + .6) * (.12 if day else 1)
    out = alb * L * (1 - a * .28 * (kind == 'window'))
    # reflections: vertical smears of three lamps, sharp where glossy
    ry = 1 - y; lam = sum(hexc(q) * (np.exp(-((u - x) / s) ** 2) * k * (.4 + .6 * np.abs(np.sin(y * 9 + x * 7))))[..., None] for q, x, s, k in ((0xff9a3c, .2, .05, 1.6), (0x29e0ff, .74, .035, 1.3), (0xff2e9a, .52, .025, 1.0)))
    env = hexc(0x3b2c5e) * .8 + lam
    if kind == 'ground': wm = ss(.45, .75, a + .02); f = .10 + .55 * wm; out = out * (1 - .4 * f) + env * f * .5
    else: out = out + env * a * a * .16
    return film(out + emit)

def label(im, txt):
    d = ImageDraw.Draw(im); d.rectangle((0, 0, 8 + 7 * len(txt), 13), fill=(0, 0, 0)); d.text((3, 1), txt, fill=(255, 230, 90)); return im
def img(a): return Image.fromarray((sat(a) * 255 + .5).astype(np.uint8))
def sheet(rows, path):
    """rows: list of lists of (array rgb or grey, label)"""
    ims = [[label(img(a if a.ndim == 3 else np.repeat(a[..., None], 3, 2)), l) for a, l in r] for r in rows]; W = max(sum(i.width for i in r) for r in ims); H = sum(max(i.height for i in r) for r in ims)
    o = Image.new('RGB', (W, H)); y = 0
    for r in ims:
        x = 0
        for i in r: o.paste(i, (x, y)); x += i.width
        y += max(i.height for i in r)
    o.save(path)
def channels(t, size=256):
    s = lambda c: resize(t[..., c], size, size, Image.BOX); return np.concatenate([np.concatenate([s(0), s(1)], 1), np.concatenate([s(2), s(3)], 1)], 0)
