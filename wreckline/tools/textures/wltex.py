"""Shared toolbox for the WRECKLINE texture layers.

Every layer is a float array [512, 512, 4] in 0..1, image rows top to bottom (the game loader flips it so v goes up).
Mask layers: R tone (0.5 neutral), G mix to second colour, B glow, A gloss or wetness. Picture layers: sRGB colour + coverage.
Everything that says "tile" is drawn with wrap-around, so left/right and top/bottom edges always meet.
"""
import os, tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi
from scipy.spatial import cKDTree

N = 512
SS = 4                       # supersampling of drawn layers
CACHE = os.environ.get('WLTEX_CACHE') or os.path.join(tempfile.gettempdir(), 'wreckline-textures')     # photos, drawn layers, contact sheets
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
FONTS = ROOT + '/node_modules/@fontsource/'

# ------------------------------------------------------------------ numbers
def sat(x): return np.clip(x, 0.0, 1.0)
def ss(a, b, x):
    t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * t
def norm(x):
    """zero mean, unit deviation, clipped to +-3"""
    return np.clip((x - x.mean()) / (x.std() + 1e-9), -3, 3)
def equalise(x):
    """rank transform to a flat 0..1 histogram"""
    r = np.empty(x.size); r[np.argsort(x, axis=None)] = np.linspace(0, 1, x.size); return r.reshape(x.shape)
def blur(x, s): return ndi.gaussian_filter(x, s, mode='wrap')
def sharpen(x, amount=0.5, s=0.8): return x + (x - blur(x, s)) * amount
def dilate(x, r): return ndi.grey_dilation(x, footprint=disk(r), mode='wrap')
def erode(x, r): return ndi.grey_erosion(x, footprint=disk(r), mode='wrap')
def disk(r):
    k = int(np.ceil(r)); y, x = np.mgrid[-k:k + 1, -k:k + 1]; return x * x + y * y <= r * r + 0.5
def down(x, f=SS):
    h, w = x.shape[0] // f, x.shape[1] // f
    return x.reshape(h, f, w, f, *x.shape[2:]).mean((1, 3))
def grid(h=N, w=None):
    """pixel-centre coordinates 0..1: u to the right, y DOWN"""
    w = w or h; y, x = np.mgrid[0:h, 0:w]; return (x + 0.5) / w, (y + 0.5) / h
def warp(img, dx, dy):
    """sample img at pixel + (dx, dy), wrapping"""
    y, x = np.mgrid[0:img.shape[0], 0:img.shape[1]].astype(float)
    return ndi.map_coordinates(img, [y + dy, x + dx], order=1, mode='grid-wrap')

# ------------------------------------------------------------------ noise, all periodic
def fbm(seed, lo=2, hi=64, beta=1.0, h=N, w=None, stretch=(1, 1)):
    """spectral noise with frequencies lo..hi cycles per tile, power 1/f^beta, unit deviation. stretch>1 squeezes that axis' detail."""
    w = w or h; r = np.random.default_rng(seed)
    fy = np.fft.fftfreq(h, 1 / h)[:, None] / stretch[1]; fx = np.fft.rfftfreq(w, 1 / w)[None] / stretch[0]
    f = np.hypot(fx, fy); f[0, 0] = 1
    a = f ** (-beta - 0.5) * (f >= lo) * (f <= hi) * np.exp(-(f / hi) ** 2); a[0, 0] = 0
    return norm(np.fft.irfft2(a * np.exp(2j * np.pi * r.random(a.shape)) * r.rayleigh(size=a.shape), s=(h, w)))
def white(seed, h=N, w=None): return np.random.default_rng(seed).random((h, w or h))
def voronoi(pts, h=N, w=None, k=2, metric=(1, 1)):
    """periodic Voronoi. pts in 0..1 (u, y). Returns distances [k] in tile units (scaled by metric) and the nearest id"""
    w = w or h; m = np.array(metric, float); P = np.concatenate([pts + (i, j) for i in (-1, 0, 1) for j in (-1, 0, 1)]) * m
    u, y = grid(h, w); d, i = cKDTree(P).query(np.stack([u, y], -1).reshape(-1, 2) * m, k=k)
    return d.reshape(h, w, k), (i % len(pts)).reshape(h, w, k)
def cracks(seed, n, width, h=N, wob=6):
    """thin broken crack lines 0..1 along warped Voronoi edges"""
    r = np.random.default_rng(seed); d, _ = voronoi(r.random((n, 2)), h)
    e = d[..., 1] - d[..., 0]; e = warp(e, fbm(seed + 1, 3, 60, 1, h) * wob, fbm(seed + 2, 3, 60, 1, h) * wob)
    return ss(width / h, 0, e) * ss(-0.1, 0.5, fbm(seed + 3, 1, 8, 1, h))

# ------------------------------------------------------------------ photos
_ph = {}
def photo(name, kind='diff', size=N, rgb=False):
    """a CC0 source photo as float 0..1, luminance unless rgb. Sources tile already."""
    key = (name, kind, size, rgb)
    if key not in _ph:
        im = Image.open(f'{CACHE}/dl/{name}_{kind}.jpg').convert('RGB')
        if size != im.width: im = im.resize((size, size), Image.BOX if im.width % size == 0 else Image.LANCZOS)
        a = np.asarray(im, float) / 255; _ph[key] = a if rgb else a @ (0.3, 0.59, 0.11)
    return _ph[key]
def grain(name, kind='diff', hp=12, size=N, scale=1):
    """high-passed photo detail with unit deviation. scale=2 repeats it twice per tile"""
    p = photo(name, kind, size // scale); p = np.tile(p, (scale, scale)); return norm(p - blur(p, hp))

# ------------------------------------------------------------------ fonts
def font(size, face='anton'):
    p = {'anton': 'anton/files/anton-latin-400-normal.woff', 'bc': 'barlow-condensed/files/barlow-condensed-latin-700-normal.woff', 'bci': 'barlow-condensed/files/barlow-condensed-latin-700-italic.woff',
         'bc9': 'barlow-condensed/files/barlow-condensed-latin-900-normal.woff', 'bc9i': 'barlow-condensed/files/barlow-condensed-latin-900-italic.woff', 'bc6': 'barlow-condensed/files/barlow-condensed-latin-600-normal.woff'}[face]
    return ImageFont.truetype(FONTS + p, int(size))
def text_mask(txt, face='anton', slant=0.0, track=0, size=400):
    """tight antialiased mask (float 0..1) of a line of text, optional slant and tracking (in 1/1000 em)"""
    f = font(size, face); tr = track * size / 1000; xs = []; x = 0
    for i, c in enumerate(txt): xs.append(x); x = (f.getlength(txt[:i + 1]) if not track else x + f.getlength(c) + tr)
    W = int(x + size); im = Image.new('L', (W, int(size * 1.8)), 0); d = ImageDraw.Draw(im)
    if track:
        for c, cx in zip(txt, xs): d.text((size * .3 + cx, size * .2), c, fill=255, font=f)
    else: d.text((size * .3, size * .2), txt, fill=255, font=f)
    if slant: im = im.transform((im.width + int(slant * im.height), im.height), Image.AFFINE, (1, slant, -slant * im.height, 0, 1, 0), Image.BICUBIC)
    return np.asarray(im.crop(im.getbbox()), float) / 255
def resize(a, w, h, how=Image.LANCZOS):
    w, h = max(1, int(round(w))), max(1, int(round(h)))
    if a.ndim == 3: return np.stack([resize(a[..., i], w, h, how) for i in range(a.shape[2])], -1)
    f = max(a.shape[1] / w, a.shape[0] / h)
    return sat(np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((w, h), Image.BOX if f > 2 else how), float))

# ------------------------------------------------------------------ drawing in metres
class Sheet:
    """Four channel drawing surface in metres, origin bottom left, y UP. Used by facades, shops, shutters.
    rect/poly/line/ellipse take r=, g=, b=, a= (None leaves that channel alone)."""
    def __init__(self, w, h, px=N * SS, py=None, base=(0.5, 0, 0, 0.1)):
        self.w, self.h, self.px, self.py = w, h, px, py or px
        self.im = [Image.new('F', (self.px, self.py), float(v)) for v in base]; self.kx, self.ky = self.px / w, self.py / h
        self.d = [ImageDraw.Draw(i) for i in self.im]
    def X(self, x): return x * self.kx
    def Y(self, y): return self.py - y * self.ky
    def _each(self, c):
        for i, k in enumerate('rgba'):
            v = c.get(k)
            if v is not None: yield self.d[i], float(v)
    def rect(self, x0, y0, x1, y1, **c):
        if x1 <= x0 or y1 <= y0: return
        q = (round(self.X(x0)), round(self.Y(y1)), round(self.X(x1)) - 1, round(self.Y(y0)) - 1)
        if q[2] < q[0] or q[3] < q[1]: return
        for d, v in self._each(c): d.rectangle(q, fill=v)
    def poly(self, pts, **c):
        q = [(self.X(x), self.Y(y)) for x, y in pts]
        for d, v in self._each(c): d.polygon(q, fill=v)
    def line(self, pts, width, **c):
        q = [(self.X(x), self.Y(y)) for x, y in pts]; w = max(1, round(width * (self.kx + self.ky) / 2))
        for d, v in self._each(c): d.line(q, fill=v, width=w, joint='curve')
    def ellipse(self, cx, cy, rx, ry=None, **c):
        ry = rx if ry is None else ry
        for d, v in self._each(c): d.ellipse((self.X(cx - rx), self.Y(cy + ry), self.X(cx + rx), self.Y(cy - ry)), fill=v)
    def round(self, x0, y0, x1, y1, rad, **c):
        rx, ry = rad * self.kx, rad * self.ky
        # PIL has one radius, so stretch by drawing pieces
        self.rect(x0 + rad, y0, x1 - rad, y1, **c); self.rect(x0, y0 + rad, x1, y1 - rad, **c)
        for cx in (x0 + rad, x1 - rad):
            for cy in (y0 + rad, y1 - rad): self.ellipse(cx, cy, rad, rad, **c)
    def sub(self, x0, y0, x1, y1):
        """slice of pixels for numpy work, use with arr()"""
        return slice(max(0, round(self.Y(y1))), max(0, round(self.Y(y0)))), slice(max(0, round(self.X(x0))), max(0, round(self.X(x1))))
    def blend(self, x0, y0, x1, y1, f, **c):
        """f(u, v) -> 0..1 coverage inside the box (u right, v up); channels move toward the given value by it"""
        s = self.sub(x0, y0, x1, y1); h, w = s[0].stop - s[0].start, s[1].stop - s[1].start
        if h <= 0 or w <= 0: return
        v, u = np.mgrid[0:h, 0:w]; m = f((u + .5) / w, 1 - (v + .5) / h) if callable(f) else f
        for i, k in enumerate('rgba'):
            if c.get(k) is not None:
                box = (s[1].start, s[0].start, s[1].stop, s[0].stop); a = np.asarray(self.im[i].crop(box), float); h2, w2 = a.shape
                self.im[i].paste(Image.fromarray((a + (c[k] - a) * np.broadcast_to(m, (h, w))[:h2, :w2]).astype(np.float32), 'F'), box[:2])
    def mul(self, x0, y0, x1, y1, f, ch='r'):
        s = self.sub(x0, y0, x1, y1); h, w = s[0].stop - s[0].start, s[1].stop - s[1].start
        if h <= 0 or w <= 0: return
        v, u = np.mgrid[0:h, 0:w]; m = np.broadcast_to(f((u + .5) / w, 1 - (v + .5) / h) if callable(f) else f, (h, w))
        for k in ch:
            i = 'rgba'.index(k); box = (s[1].start, s[0].start, s[1].stop, s[0].stop)
            self.im[i].paste(Image.fromarray((np.asarray(self.im[i].crop(box), float) * m).astype(np.float32), 'F'), box[:2])
    def text(self, txt, x0, y0, x1, y1, face='anton', slant=0.0, track=0, fit='box', grow=0, **c):
        """text stretched into the box (fit='box') or kept in proportion and centred (fit='keep')"""
        m = text_mask(txt, face, slant, track)
        if fit == 'keep':
            asp = m.shape[1] / m.shape[0]; w, h = x1 - x0, y1 - y0
            if w / h > asp: d = (w - h * asp) / 2; x0 += d; x1 -= d
            else: d = (h - w / asp) / 2; y0 += d; y1 -= d
        s = self.sub(x0, y0, x1, y1); m = resize(m, s[1].stop - s[1].start, s[0].stop - s[0].start)
        self.blend(x0, y0, x1, y1, m, **c); return x0, y0, x1, y1
    def stamp(self, mask, x0, y0, x1, y1, **c):
        s = self.sub(x0, y0, x1, y1); self.blend(x0, y0, x1, y1, resize(mask, s[1].stop - s[1].start, s[0].stop - s[0].start), **c)
    def arr(self): return np.stack([np.asarray(i, float) for i in self.im], -1)
    def out(self, size=N, sharp=0.45):
        a = down(self.arr(), self.px // size) if self.px == self.py else None
        return sat(np.stack([sharpen(a[..., i], sharp, .8) for i in range(4)], -1))

def pack(r, g=0.0, b=0.0, a=0.0, shape=(N, N)):
    return sat(np.stack([np.broadcast_to(np.asarray(x, float), shape) for x in (r, g, b, a)], -1))
def tone(x, lo=0.04, hi=0.96): return np.clip(x, lo, hi)

# ------------------------------------------------------------------ polylines with wrap (cracks, tar, blades)
def strokes(h, w, lines, ssaa=2):
    """lines: list of (points[(px, py)], width_px, value). Drawn with wrap-around, later lines on top. Returns value, mask"""
    H, W = h * ssaa, w * ssaa; im = Image.new('F', (W, H), -1.0); d = ImageDraw.Draw(im)
    for pts, wd, val in lines:
        p = np.asarray(pts, float) * ssaa; lo, hi = p.min(0) - wd * ssaa, p.max(0) + wd * ssaa
        for ox in range(-int(hi[0] // W), -int(lo[0] // W) + 1):
            for oy in range(-int(hi[1] // H), -int(lo[1] // H) + 1):
                q = [tuple(t) for t in p + (ox * W, oy * H)]; d.line(q, fill=float(val), width=max(1, int(round(wd * ssaa))), joint='curve')
    a = np.asarray(im, float); m = (a >= 0).astype(float); return down(np.where(a >= 0, a, 0), ssaa) / np.maximum(down(m, ssaa), 1e-6), down(m, ssaa)
def wander(r, start, ang, n, step, turn):
    p = [np.array(start, float)]; a = ang; w = 0
    for _ in range(n): w = w * .8 + r.normal(0, turn); a += w; p.append(p[-1] + step * np.array([np.cos(a), np.sin(a)]))
    return p
