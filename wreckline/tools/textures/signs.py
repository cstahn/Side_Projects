"""Full-colour atlases: billboards (with the product photographs of ads3d.py), lit signs, posters and road signs, road paint. All brands and jokes are ours.
The letter is Archivo, as in the rest of the game."""
from wltex import *
from scipy import ndimage as ndi
from neonfont import caps, script, smooth, arc

def rgb(h): return ((h >> 16) & 255, (h >> 8) & 255, h & 255)
class Art:
    """RGBA picture at K times final size; coordinates in final pixels, y DOWN"""
    K = 4
    def __init__(self, w, h, bg=None):
        self.w, self.h = w, h; self.im = Image.new('RGBA', (w * self.K, h * self.K), (*rgb(bg), 255) if bg is not None else (0, 0, 0, 0)); self.d = ImageDraw.Draw(self.im)
    def _c(self, c): return (*rgb(c), 255) if isinstance(c, int) else c
    def rect(self, x0, y0, x1, y1, c): K = self.K; self.d.rectangle((x0 * K, y0 * K, x1 * K - 1, y1 * K - 1), fill=self._c(c))
    def rrect(self, x0, y0, x1, y1, r, c, w=0, oc=None): K = self.K; self.d.rounded_rectangle((x0 * K, y0 * K, x1 * K - 1, y1 * K - 1), r * K, fill=self._c(c) if c is not None else None, outline=self._c(oc) if oc is not None else None, width=int(w * K))
    def poly(self, p, c): K = self.K; self.d.polygon([(x * K, y * K) for x, y in p], fill=self._c(c))
    def line(self, p, w, c):
        K = self.K; q = [(x * K, y * K) for x, y in p]; self.d.line(q, fill=self._c(c), width=max(1, int(w * K)), joint='curve'); r = w * K / 2
        for x, y in (q[0], q[-1]): self.d.ellipse((x - r, y - r, x + r, y + r), fill=self._c(c))
    def disc(self, x, y, r, c, ry=None): K = self.K; ry = ry or r; self.d.ellipse(((x - r) * K, (y - ry) * K, (x + r) * K, (y + ry) * K), fill=self._c(c))
    def ring(self, x, y, r, w, c): K = self.K; self.d.ellipse(((x - r) * K, (y - r) * K, (x + r) * K, (y + r) * K), outline=self._c(c), width=int(w * K))
    def field(self, f, c0, c1):
        """blend whole picture background between two colours by f(u, y) 0..1"""
        u, y = grid(self.h * self.K, self.w * self.K); t = sat(f(u, y))[..., None]; a = np.array(rgb(c0)) * (1 - t) + np.array(rgb(c1)) * t; self.im.paste(Image.fromarray(np.concatenate([a, np.full((*t.shape[:2], 1), 255)], -1).astype(np.uint8), 'RGBA')); self.d = ImageDraw.Draw(self.im)
    def over(self, m, c):
        """paint colour c through mask m (hi-res, 0..1)"""
        lay = Image.new('RGBA', self.im.size, (*rgb(c), 0)); lay.putalpha(Image.fromarray((sat(m) * 255).astype(np.uint8))); self.im.alpha_composite(lay); self.d = ImageDraw.Draw(self.im)
    def text(self, t, x, y, h, c, face='anton', slant=.0, w=None, track=0, align='l', out=0, oc=0x000000, sh=0, sc=0x000000, rot=0):
        """cap height h. w squeezes to a width. out = outline px, sh = drop shadow px"""
        K = self.K; m = text_mask(t, face, slant, track); hh = h * K; ww = w * K if w else m.shape[1] * hh / m.shape[0]; m = resize(m, ww, hh); pad = int((out + sh + 2) * K); m = np.pad(m, pad)
        if rot: m = np.asarray(Image.fromarray(m.astype(np.float32), 'F').rotate(rot, Image.BICUBIC, True), float)
        X = {'l': x * K, 'c': x * K - ww / 2, 'r': x * K - ww}[align] - (m.shape[1] - ww) / 2; Y = y * K - (m.shape[0] - hh) / 2; full = np.zeros((self.im.height, self.im.width)); X, Y = int(round(X)), int(round(Y))
        ys, xs = slice(max(0, Y), min(full.shape[0], Y + m.shape[0])), slice(max(0, X), min(full.shape[1], X + m.shape[1])); full[ys, xs] = m[ys.start - Y:ys.stop - Y, xs.start - X:xs.stop - X]
        fat = full
        if out: e = ndi.distance_transform_edt(full < .5); fat = np.maximum(full, sat(out * K - e + .5))
        if sh: s = np.maximum.reduce([np.roll(fat, (int(k), int(k)), (0, 1)) for k in np.linspace(0, sh * K, max(2, int(sh * K / 2)))]); self.over(s, sc)
        if out: self.over(fat, oc)
        self.over(full, c); return ww / K
    def arr(self, sharp=.35):
        a = np.asarray(self.im, float) / 255; al = a[..., 3:]; p = down(a[..., :3] * al, self.K); q = down(al, self.K); c = p / np.maximum(q, 1e-4); c = np.where(q > .02, c, 0)
        o = np.concatenate([c, q], -1); s = o[..., :3]; o[..., :3] = sat(s + (s - ndi.gaussian_filter(s, (.7, .7, 0))) * sharp) if q.min() > .98 else s; return o
def bleed(a, thr=.25):
    """fill the colour of transparent texels from the nearest solid one, so mipmaps and filtering never pull in black"""
    i = ndi.distance_transform_edt(a[..., 3] < thr, return_distances=False, return_indices=True); o = a.copy(); o[..., :3] = a[..., :3][i[0], i[1]]; return o
class Atlas:
    def __init__(self): self.a = np.zeros((N, N, 4)); self.rects = {}
    def put(self, name, art, x, y, inset=1.5, **meta):
        a = art if isinstance(art, np.ndarray) else art.arr(); h, w = a.shape[:2]; assert x + w <= N and y + h <= N, name; self.a[y:y + h, x:x + w] = a
        self.rects[name] = dict(x0=x + inset, y0=y + inset, x1=x + w - inset, y1=y + h - inset, **meta)
    def alias(self, name, x0, y0, x1, y1, **meta): self.rects[name] = dict(x0=x0, y0=y0, x1=x1, y1=y1, **meta)

# ------------------------------------------------------------------ billboards
def to_srgb(l): l = np.clip(l, 0, None); return np.where(l < .0031308, l * 12.92, 1.055 * np.maximum(l, 1e-9) ** (1 / 2.4) - .055)
def film(x): x = np.clip(x, 0, None) * .8; m = x.max(-1, keepdims=True); x = x + (m - x) * sat((m - .7) * .8); return to_srgb(sat(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14)))
def mixc(c0, c1, t): a, b = np.array(rgb(c0)), np.array(rgb(c1)); q = (a + (b - a) * t).astype(int); return int(q[0]) << 16 | int(q[1]) << 8 | int(q[2])
def shot(a, name, x, y, w, k=1.0, shadow=0, flip=False):
    """lays a studio photograph with see-through ground on the picture: left edge x, top y, width w in final pixels"""
    K = a.K; p = np.load(f'{CACHE}/plant_ad_{name}.npy').astype(float); al = sat(p[..., 3]); c = film(p[..., :3] / np.maximum(al, 1e-3)[..., None] * k); q = Image.fromarray((np.dstack([c, al]) * 255).astype(np.uint8), 'RGBA'); q = q.transpose(Image.FLIP_LEFT_RIGHT) if flip else q; W, H = int(w * K), int(w * K * p.shape[0] / p.shape[1]); q = q.resize((W, H), Image.LANCZOS); L = Image.new('RGBA', a.im.size, (0, 0, 0, 0)); L.paste(q, (int(x * K), int(y * K)))
    if shadow: m = np.asarray(L)[..., 3] / 255.; a.over(np.roll(ndi.gaussian_filter(m, 14 * K / 4), (int(5 * K), int(2 * K)), (0, 1)) * shadow, 0x000000)
    a.im.alpha_composite(L); a.d = ImageDraw.Draw(a.im)
def view(a, hdri, az, el, fov, k=1.0):
    """fills the picture with a piece of a panorama"""
    from rooms import panorama
    P = panorama(hdri, '2k'); H, W = P.shape[:2]; u, y = grid(a.h * a.K, a.w * a.K); f = np.tan(np.radians(fov / 2)); X, Y = (u - .5) * 2 * f, (.5 - y) * 2 * f * a.h / a.w; e = np.radians(el); d = np.stack([X, Y * np.cos(e) + np.sin(e), np.cos(e) - Y * np.sin(e)], -1); A = np.arctan2(d[..., 0], d[..., 2]) / (2 * np.pi) + az; E = np.arctan2(d[..., 1], np.hypot(d[..., 0], d[..., 2])) / np.pi
    c = np.stack([ndi.map_coordinates(P[..., i], [(.5 - E) * H - .5, (A % 1) * W - .5], order=1, mode='grid-wrap') for i in range(3)], -1); a.im.paste(Image.fromarray((film(c * k) * 255).astype(np.uint8))); a.d = ImageDraw.Draw(a.im)
def small(a, t, x, y, h, c, face='ar600', **k): a.text(t, x, y, h, c, face, **k)
def ad_overkill():
    a = Art(256, 128); a.field(lambda u, y: .75 * y + .25 * np.hypot(u - .75, y - .45), 0x8fa3b0, 0xc9a184); shot(a, 'ball', 118, -22, 168, 1.5); a.rect(0, 0, 4, 128, 0xe8562a); a.text('OVERKILL', 14, 34, 22, 0x15181b, 'ar900w', w=122); a.text('& SONS', 14, 61, 13, 0x15181b, 'ar500w'); small(a, 'We bring the house down.', 14, 100, 9.5, 0x15181b, 'ar600'); return a
def ad_show():
    a = Art(256, 128, 0x0b0c0e); K = a.K; r = np.random.default_rng(4); g = np.zeros((128 * K, 256 * K)); im = Image.new('F', (256 * K, 128 * K), 0.0); d = ImageDraw.Draw(im)
    for _ in range(230):                                                                                            # sparks from the lower right corner
        t = r.normal(3.75, .33); l0 = r.uniform(4, 60) ** 1.0; l = r.uniform(6, 46); p = [(246 + np.cos(t) * q, 118 + np.sin(t) * q * .8 + .0022 * q * q) for q in np.linspace(l0, l0 + l, 8)]; d.line([(x * K, y * K) for x, y in p], fill=float(r.uniform(.4, 1.3)), width=int(r.integers(1, 5)))
    g = np.asarray(im, float); glow = ndi.gaussian_filter(g, 10) * 1.6 + ndi.gaussian_filter(g, 40) * 3.2; b = np.asarray(a.im, float)[..., :3] / 255; b = b + glow[..., None] * np.array([1.0, .36, .08]) + g[..., None] * np.array([1.2, .85, .5]); a.im.paste(Image.fromarray((sat(b) * 255).astype(np.uint8))); a.d = ImageDraw.Draw(a.im)
    a.text('TOTAL LOSS', 14, 26, 24, 0xffffff, 'ar900w', w=170); a.text('CLUB', 14, 57, 24, 0xffffff, 'ar900w'); a.rect(14, 92, 40, 93.6, 0xffb02e); small(a, 'Live tonight. Bring a car.', 14, 101, 9.5, 0xd8dade); return a
def ad_grumbl():
    a = Art(256, 128); a.field(lambda u, y: np.hypot((u - .74) * 1.5, y - .62) * 1.0, 0xe3e8eb, 0x9aa7b0); shot(a, 'tyre', 114, -3, 268, 8); a.text('GRUMBL', 14, 34, 20, 0x14181c, 'ar900w', w=104); small(a, 'Hates corners.', 14, 65, 10, 0x14181c, 'ar700'); small(a, 'Grips them anyway.', 14, 81, 9.4, 0x2c353c, 'ar600'); return a
def ad_noodles():
    a = Art(256, 128); a.field(lambda u, y: np.hypot(u - .3, y - .4), 0xd9512c, 0xb93a1e); shot(a, 'bowl', -6, 0, 262, 1.25, .5); a.text('UNCLE', 146, 12, 13, 0xfff2df, 'ar600w'); a.text('WOBBLE', 146, 30, 18, 0xfff2df, 'ar900w', w=98); small(a, 'Now 40% longer.', 147, 55, 9.5, 0xfff2df, 'ar600'); return a
def ad_goat():
    a = Art(256, 128); a.field(lambda u, y: np.hypot((u - .73) * 1.4, y - .5), 0xd6f04a, 0x9fc81a); shot(a, 'can', 122, -8, 152, 1.5, .35); a.text('TASTES', 14, 30, 22, 0x14170c, 'ar900w', w=112); a.text('LOUD.', 14, 58, 22, 0x14170c, 'ar900w'); small(a, 'Voltgoat fizzy pop. Shake well.', 14, 101, 8, 0x14170c, 'ar600', w=118); return a
def ad_nope():
    a = Art(256, 128, 0xeceae4); a.text('NOPE.', 13, 26, 46, 0x17335c, 'ar900w', w=176); small(a, 'Nope Mutual', 14, 96, 11, 0x17335c, 'ar700'); small(a, 'Car insurance', 242, 96, 11, 0x6d7683, 'ar500', align='r'); a.rect(14, 86, 242, 86.8, 0xc3c6c6); return a
def ad_static():
    a = Art(256, 128, 0x101318); r = np.random.default_rng(12)
    for i in range(64): h = 5 + 46 * abs(np.sin(i * .31) * np.cos(i * .11 + 1)) * r.uniform(.55, 1); a.rect(2 + i * 4, 128 - h, 4.2 + i * 4, 128, mixc(0x2a6f8a, 0x8fd6e0, i / 64))
    a.text('103.7', 14, 20, 38, 0xffffff, 'ar800w', w=150); small(a, 'Static FM', 15, 66, 12, 0x8fd6e0, 'ar700'); small(a, 'All night.', 242, 21, 9, 0x9aa3ad, 'ar500', align='r'); small(a, 'Mostly noise.', 242, 35, 9, 0x9aa3ad, 'ar500', align='r'); return a
def ad_visit():
    a = Art(256, 128); view(a, 'umhlanga_sunrise', *SEA, 58, .27); a.over(np.repeat(ss(.62, .0, grid(512, 1024)[1])[..., None], 1, -1)[..., 0] * .42, 0x16233c); a.over(np.repeat(ss(.62, 1.05, grid(512, 1024)[1])[..., None], 1, -1)[..., 0] * .45, 0x101820); a.text('SPLINTER BAY', 14, 18, 17, 0xffffff, 'ar800w', w=150); small(a, 'Visit while it lasts.', 14, 104, 10.5, 0xffffff, 'ar600'); return a
SEA = (.60, 5)
def billboards():
    A = Atlas(); L = (('overkill', ad_overkill), ('wreckline', ad_show), ('grumbl', ad_grumbl), ('noodles', ad_noodles), ('voltgoat', ad_goat), ('nope', ad_nope), ('static', ad_static), ('visit', ad_visit))
    for i, (n, f) in enumerate(L): A.put(n, f(), i % 2 * 256, i // 2 * 128)
    A.a[..., 3] = 1; return A.a, A.rects

# ------------------------------------------------------------------ neon
CY, MG, OR, RD, GN, YE, WH, PK, BL, MI = 0x6fd6f5, 0xff5c98, 0xff9a4a, 0xff4a38, 0x6fe8ae, 0xffcf70, 0xfff3e2, 0xff96bf, 0x6f98ff, 0x7fe6cf
def tubes(w, h, parts, tube=1.35, K=6):
    """parts: [(strokes in final pixels y down, colour, width factor)]. RGB = white-hot core in a coloured tube, A = tube body plus a halo that stays below the cutout threshold."""
    C, T, glow = np.zeros((h * K, w * K, 3)), np.zeros((h * K, w * K)), np.zeros((h * K, w * K))
    for st, col, f in parts:
        im = Image.new('L', (w * K, h * K), 0); d = ImageDraw.Draw(im)
        for s in st: d.line([(x * K, y * K) for x, y in s], fill=255, width=2, joint='curve')
        e = ndi.distance_transform_edt(np.asarray(im) < 128) / K; R = tube * f; body = sat((R - e) * K / 1.5 + .5); c = np.array(rgb(col)) / 255; white = np.exp(-(e / (R * .52)) ** 2)[..., None]
        rim = (.80 + .20 * ss(R, R * .5, e))[..., None]; px = mix(c * rim, np.array([1., 1, 1]) * .35 + (c * .30 + .70) * .65, white * .88); g = np.exp(-e / (3.2 * f)); k = np.maximum(body, 0)[..., None]
        C = np.where((g > glow)[..., None] & (T[..., None] < .02), c, C); C = C * (1 - k) + px * k; T = np.maximum(T, body); glow = np.maximum(glow, g)
    a = np.maximum(T, glow * .34 * ss(0, .1, glow)); return np.concatenate([down(C, K), down(a, K)[..., None]], -1)
def fit(st, x0, y0, x1, y1, keep=True, slant=0.0):
    """scale strokes (y up) into a pixel box (y down)"""
    p = np.array([q for s in st for q in s], float); p[:, 0] += p[:, 1] * slant; lo, hi = p.min(0), p.max(0); k = np.array([(x1 - x0) / (hi[0] - lo[0] + 1e-6), (y1 - y0) / (hi[1] - lo[1] + 1e-6)]); k = np.full(2, k.min()) if keep else k; off = (np.array([x1 - x0, y1 - y0]) - (hi - lo) * k) / 2
    return [[(x0 + off[0] + (x + y * slant - lo[0]) * k[0], y1 - off[1] - (y - lo[1]) * k[1]) for x, y in s] for s in st]
def box(x0, y0, x1, y1, r):
    p = arc(x1 - r, y1 - r, r, r, 0, 90, 8) + arc(x0 + r, y1 - r, r, r, 90, 180, 8) + arc(x0 + r, y0 + r, r, r, 180, 270, 8) + arc(x1 - r, y0 + r, r, r, 270, 360, 8); return [p + [p[0]]]
def stack(txt, x0, y0, x1, y1):
    """letters stacked for blade signs"""
    n = len(txt); h = (y1 - y0) / n; o = []
    for i, c in enumerate(txt): o += fit(caps(c)[0], x0, y0 + i * h + h * .11, x1, y0 + (i + 1) * h - h * .11, keep=False) if c != 'I' else [[((x0 + x1) / 2, y0 + i * h + h * .11), ((x0 + x1) / 2, y0 + (i + 1) * h - h * .11)]]
    return o
def led(w, h, items, K=6):
    """raised letters with an acrylic face lit from inside. items: (text, x0, y0, x1, y1, colour of the light, letter, slant). Bright even face, coloured rim, soft halo below the cutout threshold"""
    C, A, G = np.zeros((h * K, w * K, 3)), np.zeros((h * K, w * K)), np.zeros((h * K, w * K))
    for t, x0, y0, x1, y1, col, face, slant in items:
        if t[0] == '#': X0, Y0, X1, Y1 = [int(v * K) for v in (x0, y0, x1, y1)]; full = np.zeros((h * K, w * K)); full[Y0:Y1, X0:X1] = 1                    # a plain bar of light
        else:
            m = text_mask(t, face, slant, 20); asp = m.shape[1] / m.shape[0]; W, H = x1 - x0, y1 - y0; W2, H2 = (H * asp, H) if W / H > asp else (W, W / asp); m = resize(m, W2 * K, H2 * K); full = np.zeros((h * K, w * K)); ox, oy = int((x0 + (W - W2) / 2) * K), int((y0 + (H - H2) / 2) * K); full[oy:oy + m.shape[0], ox:ox + m.shape[1]] = m
        c = np.array(rgb(col)) / 255; d = ndi.distance_transform_edt(full > .5) / K; f = ss(.0, 1.3, d)[..., None]; face_ = mix(c * .92, mix(c, np.ones(3), .72), f); g = ndi.gaussian_filter(full, 3.2 * K) + .7 * ndi.gaussian_filter(full, 1.2 * K); k = full[..., None]; C = np.where((g > G)[..., None] & (A[..., None] < .02), c, C); C = C * (1 - k) + face_ * k; A = np.maximum(A, full); G = np.maximum(G, g)
    a = np.maximum(A, np.minimum(G * .55, .36) * ss(.01, .12, G)); return np.concatenate([down(C, K), down(a, K)[..., None]], -1)
def blade(txt, bg, fg, line):
    """upright light box, 64 x 128"""
    a = Art(64, 128); a.rrect(6, 3, 58, 125, 4, bg); n = len(txt); h = 108 / n
    for i, c in enumerate(txt): a.text(c, 32, 10 + i * h + h * .13, h * .74, fg, 'ar800', align='c')
    a.rrect(6, 3, 58, 125, 4, None, 1.2, line); q = a.arr(); u, y = grid(128, 64); q[..., :3] *= (.86 + .14 * np.exp(-((u - .5) / .33) ** 2))[..., None]; return q
def neon():
    A = Atlas(); W = lambda t: caps(t)[0]
    def put(name, x, y, w, h, parts, tube=1.55, **m): A.put(name, tubes(w, h, parts, tube), x, y, inset=1, **m)
    put('noodles', 0, 0, 256, 64, [(fit(script('Noodles')[0], 14, 5, 186, 53), OR, 1.15), ([[(20, 58), (178, 58)]], WH, .8), ([[(200, 32), (248, 32), (240, 50), (232, 56), (216, 56), (208, 50), (200, 32)]], OR, 1.0), ([smooth([(212, 27), (209, 20), (214, 14), (211, 7)]), smooth([(224, 27), (221, 20), (226, 14), (223, 7)]), smooth([(236, 27), (233, 20), (238, 14), (235, 7)])], WH, .8)])
    A.put('arcade', led(256, 64, [('ARCADE', 14, 14, 242, 50, 0x8fa6ff, 'ar900w', .12)]), 256, 0, inset=1)
    put('midnight', 0, 64, 256, 64, [(fit(script('Midnight')[0], 8, 6, 198, 58), CY, 1.1), ([arc(226, 32, 20, 22, 62, 298) + arc(236, 32, 17, 20, 262, 98) + [arc(226, 32, 20, 22, 62, 298)[0]]], YE, 1.0), ([[(238, 26), (238, 38)], [(232, 32), (244, 32)]], WH, .7)])
    put('motel', 256, 64, 128, 64, [(fit(script('Motel')[0], 8, 6, 108, 52), RD, 1.1), ([[(10, 58), (100, 58), (118, 44), (108, 44)], [(118, 44), (117, 54)]], YE, .85)])
    A.put('open', led(128, 64, [('OPEN', 18, 20, 110, 44, 0xffe2b8, 'ar700w', 0), ('#', 8, 9, 120, 10.6, 0xffe2b8, '', 0), ('#', 8, 53.4, 120, 55, 0xffe2b8, '', 0)]), 384, 64, inset=1)
    A.put('allnight', led(256, 64, [('ALL NIGHT', 12, 15, 244, 49, 0xfff0d8, 'ar800w', 0)]), 0, 128, inset=1)
    A.put('tyres', led(128, 64, [('TYRES', 8, 17, 120, 42, 0xffb547, 'ar900w', .10), ('#', 10, 50, 118, 52, 0xffb547, '', 0)]), 256, 128, inset=1)
    A.put('diner', led(128, 64, [('DINER', 8, 19, 120, 45, 0xff5a48, 'ar800w', 0), ('#', 10, 9, 118, 10.6, 0xfff0d8, '', 0), ('#', 10, 53, 118, 54.6, 0xfff0d8, '', 0)]), 384, 128, inset=1)
    A.put('wreckline', led(256, 64, [('TOTAL LOSS', 10, 15, 246, 49, 0xffffff, 'ar900w', .12)]), 0, 192, inset=1)
    A.put('garage', led(128, 64, [('GARAGE', 8, 19, 120, 45, 0xdfeaff, 'ar800w', 0)]), 256, 192, inset=1)
    A.put('nitro', led(128, 64, [('NITRO', 8, 18, 120, 46, 0x7fdcff, 'ar900w', .16)]), 384, 192, inset=1)
    # 128 x 128 icons
    pal = [smooth([(60, 122), (64, 96), (72, 70), (74, 52)])]; fr = [smooth([(74, 52), (74 + np.cos(t) * 20, 50 - np.sin(t) * 20), (74 + np.cos(t) * 40, 56 - np.sin(t) * 26)]) for t in (.15, .75, 1.55, 2.3, 2.95)]
    put('palm', 0, 256, 128, 128, [(pal + [[(44, 122), (104, 122)]], OR, 1.2), (fr, GN, 1.2), ([arc(34, 40, 16, 16, 0, 360, 28)], PK, 1.0)], 1.7)
    c = (64, 64); wh = [arc(*c, 54, 54, 0, 360, 48), arc(*c, 36, 36, 0, 360, 40)]; sp = [[(64 + np.cos(t) * 9, 64 + np.sin(t) * 9), (64 + np.cos(t + .16) * 35, 64 + np.sin(t + .16) * 35)] for t in np.linspace(-1.57, 4.71, 6)[:-1]] + [arc(*c, 9, 9, 0, 360, 18)]
    put('wheel', 128, 256, 128, 128, [(wh[:1], WH, 1.25), (wh[1:], WH, .9), (sp, RD, 1.1)], 1.7)
    put('bowl', 256, 256, 128, 128, [([[(14, 66), (114, 66), (104, 92), (86, 110), (42, 110), (24, 92), (14, 66)], [(44, 118), (84, 118)]], RD, 1.25), ([[(66, 60), (108, 14)], [(78, 60), (118, 24)]], WH, 1.1), ([smooth([(28, 58), (22, 46), (32, 36), (25, 22)]), smooth([(46, 58), (40, 46), (50, 36), (43, 22)])], WH, .95)], 1.7)
    ct = smooth([(38, 112), (32, 88), (40, 66), (36, 52), (34, 28), (48, 40), (64, 38), (76, 26), (78, 50), (72, 66), (86, 88), (84, 112)], 8); put('cat', 384, 256, 128, 128, [([ct + [ct[0]]], WH, 1.2), ([smooth([(86, 106), (106, 104), (112, 84), (102, 70), (108, 58)])], WH, 1.2), ([arc(47, 51, 3, 4, 0, 360, 10), arc(65, 50, 3, 4, 0, 360, 10)], GN, 1.0), ([[(56, 58), (56, 62)], [(34, 60), (18, 57)], [(34, 64), (20, 68)], [(78, 58), (94, 53)], [(78, 63), (94, 65)]], WH, .7)], 1.7)
    # 64 x 128 blades
    for i, (n, t, bg, fg, li) in enumerate((('hotel', 'HOTEL', 0xa8231c, 0xfff4e6, 0xffd9c8), ('slurp', 'SLURP', 0xf2ede2, 0xb8391f, 0xffffff), ('drift', 'DRIFT', 0x16324f, 0xf2f6fa, 0x9fc4e6))): A.put(n, blade(t, bg, fg, li), i * 64, 384, inset=1)
    put('arrow', 192, 384, 64, 128, [([[(32, 8), (32, 86)]], WH, 1.6), ([[(10, 84), (32, 116), (54, 84)], [(10, 66), (32, 98), (54, 66)]], WH, 1.35)], 1.6, tint=True)
    put('bolt', 256, 384, 64, 128, [([[(40, 8), (12, 70), (32, 66), (22, 120), (54, 50), (34, 54), (40, 8)]], WH, 1.35)], 1.7, tint=True)
    st = [(32 + np.cos(t) * r, 40 + np.sin(t) * r) for t, r in zip(np.linspace(-np.pi / 2, 1.5 * np.pi, 11), [27, 11.5] * 5 + [27])]; put('star', 320, 384, 64, 128, [([st], WH, 1.3), ([[(32 - k, 84 + i * 14), (32 + k, 84 + i * 14)] for i, k in enumerate((22, 14, 7))], WH, 1.1)], 1.6, tint=True)
    put('flamingo', 384, 384, 64, 128, [([smooth([(24, 26), (34, 14), (44, 24), (36, 40), (26, 52), (30, 66), (46, 70), (56, 60), (50, 50), (34, 54)])], PK, 1.25), ([[(24, 26), (16, 34), (19, 28)]], YE, 1.1), ([[(38, 70), (38, 118), (28, 118)], [(46, 70), (46, 92), (38, 98)]], OR, 1.0)], 1.6)
    put('cone', 448, 384, 64, 128, [([[(14, 58), (32, 118), (50, 58)], [(20, 76), (40, 58)], [(26, 94), (47, 68)]], OR, 1.1), ([arc(32, 44, 20, 20, 160, 380, 24) + [(50, 56), (14, 56), (13, 50)]], PK, 1.25), ([arc(32, 16, 5, 5, 0, 360, 14)], RD, 1.2)], 1.6)
    a = A.a; a[..., :3] = np.where(a[..., 3:] > .02, a[..., :3], 0); return bleed(a, .05), A.rects

# ------------------------------------------------------------------ posters, road signs, plates
def grime(a, seed, k=.10):
    h, w = a.shape[:2]; n = resize(sat(.5 + .22 * fbm(seed, 2, 40, .8)), w, h, Image.BILINEAR)[..., None]; a[..., :3] = sat(a[..., :3] * (1 - k + (n - .5) * k * 2.4)); return a
def sign_plate(shape, bg, rim, w=128):
    a = Art(w, w); c = w / 2
    if shape == 'diamond': P = lambda r, q: [(c, c - r), (c + r, c), (c, c + r), (c - r, c)]; a.poly(P(62, 0), rim); a.poly(P(58, 0), bg); a.poly(P(54, 0), rim); a.poly(P(51, 0), bg)
    if shape == 'round': a.disc(c, c, 61, 0xf4f7ff); a.disc(c, c, 58, rim); a.disc(c, c, 45, bg)
    if shape == 'oct': P = lambda r: [(c + np.cos(t) * r, c + np.sin(t) * r) for t in np.radians(np.arange(8) * 45 + 22.5)]; a.poly(P(64), 0xf4f7ff); a.poly(P(60), bg)
    if shape == 'tri': a.poly([(c, 6), (124, 118), (4, 118)], rim); a.poly([(c, 28), (106, 108), (22, 108)], bg)
    return a
def coupe(a, x, y, k, c, glass, f=1): Q = lambda p: [(x + f * q * k, y + z * k) for q, z in p]; a.poly(Q([(-22, 8), (-23, 0), (-17, -4), (-8, -5), (-1, -13), (11, -13), (17, -5), (23, -3), (23, 8)]), c); a.poly(Q([(-5, -5), (0, -10.5), (4, -10.5), (4, -5)]), glass); a.poly(Q([(6, -5), (6, -10.5), (10, -10.5), (13.5, -5)]), glass); [(a.disc(x + f * q * k, y + 8 * k, 5.4 * k, c), a.disc(x + f * q * k, y + 8 * k, 2.4 * k, glass)) for q in (-13, 14)]; a.poly(Q([(17, -9), (25, -11), (25, -8), (19, -6)]), c)
def poster(bg): return Art(100, 128, bg)
def posters():
    """real road signs: reflective sheet in the usual traffic colours, plain letters"""
    A = Atlas(); D, W_, RED, BLU, YEL = 0x17191c, 0xf1f2f0, 0xb3202a, 0x0f4f94, 0xf2b01e; put = lambda n, art, x, y, s, **m: A.put(n, grime(art.arr(), s, .022), x, y, **m)
    s = sign_plate('diamond', YEL, D); coupe(s, 44, 62, .80, D, YEL); coupe(s, 84, 62, .80, D, YEL, -1); s.poly([(64, 34), (67, 44), (75, 40), (70, 48), (64, 52), (58, 48), (53, 40), (61, 44)], D); s.text('YES', 64, 84, 13, D, 'ar800', align='c'); put('sign_crash', s, 0, 0, 1)
    s = sign_plate('round', W_, RED); s.text('999', 64, 46, 36, D, 'ar800', align='c', w=68); put('sign_speed', s, 128, 0, 2)
    s = sign_plate('oct', RED, 0); s.text("DON'T", 64, 36, 17, W_, 'ar700', align='c', w=60); s.text('STOP', 64, 61, 30, W_, 'ar800', align='c', w=88); put('sign_dontstop', s, 256, 0, 3)
    s = sign_plate('round', BLU, BLU); s.line([(46, 92), (46, 64), (51, 53), (62, 49), (76, 49)], 11, W_); s.poly([(75, 30), (100, 49), (75, 68)], W_); put('sign_turn', s, 384, 0, 4)
    c = Art(256, 64, YEL); [c.poly([(x + 6, 0), (x + 34, 0), (x + 62, 32), (x + 34, 64), (x + 6, 64), (x + 34, 32)], D) for x in range(-64, 257, 64)]; A.put('chevrons', grime(c.arr(), 5, .022), 0, 128, inset=0, strip=True)
    c = Art(256, 64, 0xe8741e); c.rrect(3, 3, 253, 61, 5, None, 2, D); c.text('Detour-ish', 14, 19, 26, D, 'ar700', w=146); c.poly([(176, 27), (208, 27), (208, 16), (240, 32), (208, 48), (208, 37), (176, 37)], D); put('detour', c, 0, 192, 6)
    for i, (t, bg, fg) in enumerate((('WR3CKD', W_, 0x1d2b52), ('OOPS 1', 0xf0c22e, D), ('2FAST4U', 0x14181d, 0xe9eef2), ('NO BRKS', W_, 0x8f1f26))): p = Art(128, 32, bg); p.rrect(1.5, 1.5, 126.5, 30.5, 4, None, 1.1, fg); p.text(t, 64, 9.5, 17, fg, 'ar800n', align='c', w=88, track=30); p.text('SPLINTER BAY', 64, 3.6, 3.6, fg, 'ar600', align='c'); [p.disc(x, 16, 1.8, 0x7a7f86) for x in (8, 120)]; put(('plate_wrecked', 'plate_oops', 'plate_fast', 'plate_brakes')[i], p, 256, 128 + i * 32, 10 + i)
    s = sign_plate('tri', W_, RED); s.poly([(67, 46), (52, 76), (62, 76), (57, 100), (77, 68), (67, 68), (73, 46)], D); put('sign_danger', s, 384, 128, 7)
    G = (('Glasshouse', 'Towers, trouble', 0x0f4f94, 0), ('Rustwater', 'Docks, leaks', 0x0f4f94, 1), ('Redrock', 'Canyon, no signal', 0x5e4128, 2), ('Candy Coast', 'Pier, sugar', 0x0e5f49, 3))
    for i, (t, sub, bg, k) in enumerate(G):                                                              # guide.ts cuts the arrow off (u 205 to 249), and samples the frame at u 2.5 and the plain ground at u 199
        g = Art(256, 64, bg); g.rrect(2.5, 2.5, 253.5, 61.5, 5, None, 2.4, W_); g.text(t, 14, 13, 22 if 'y' not in t else 26, W_, 'ar700'); g.text(sub, 15, 44, 9.5, 0xdfe3e2, 'ar500'); c = np.array([226, 32.]); pts = [(0, -19), (14, -4), (5, -4), (5, 19), (-5, 19), (-5, -4), (-14, -4)]; an = np.radians((0, -90, 45, 90)[k]); g.poly([(c[0] + x * np.cos(an) - y * np.sin(an), c[1] + x * np.sin(an) + y * np.cos(an)) for x, y in pts], W_); put(('guide_glasshouse', 'guide_rustwater', 'guide_redrock', 'guide_candy')[i], g, (i % 2) * 256, 256 + i // 2 * 64, 20 + i)
    # fly posters
    p = poster(0x101114); shot(p, 'ball', 20, 26, 96, 1.4); p.text('TOTAL', 7, 9, 15, 0xffffff, 'ar900w', w=62); p.text('LOSS CLUB', 7, 27, 9, 0xffffff, 'ar900w', w=66); p.rect(7, 104, 24, 105, 0xffb02e); p.text('Tonight. Bring a car.', 7, 111, 7, 0xffffff, 'ar600', w=74); put('poster_show', p, 0, 384, 30)
    p = poster(0xeeeae0); p.text('Lost', 8, 10, 22, D, 'ar800'); p.rect(8, 40, 92, 92, 0xb9c0c4); p.poly([(20, 78), (22, 64), (76, 60), (82, 72), (76, 84), (24, 88)], 0x5c646c); p.poly([(24, 75), (79, 70), (79, 73), (24, 79)], D); p.text('One bumper. Sentimental.', 8, 99, 6.6, D, 'ar600', w=84); p.text('Answers to "crunch".', 8, 111, 6.6, 0x555a60, 'ar500'); put('poster_bumper', p, 100, 384, 31)
    p = poster(YEL); p.rect(0, 0, 100, 16, D); p.rect(0, 112, 100, 128, D); p.text('NOTICE', 8, 24, 13, D, 'ar900', w=70); p.text('This city is', 8, 48, 10.5, D, 'ar600'); p.text('closed for', 8, 63, 10.5, D, 'ar600'); p.text('smashing.', 8, 78, 10.5, D, 'ar800'); p.text('Overkill & Sons', 8, 98, 6.4, D, 'ar600'); put('poster_notice', p, 200, 384, 32)
    p = poster(0x0d1b33); p.field(lambda u, y: y ** 1.4, 0x0b1428, 0x2f5a86); [p.poly([(50 - w0, 128), (50 + w0, 128), (50 + w0 * .05, 62), (50 - w0 * .05, 62)], c) for w0, c in ((56, 0x14171b), (2.4, 0xe9eef2))]; p.disc(76, 24, 8, 0xf1ead6); p.text('Moonlight', 8, 34, 12, 0xffffff, 'ar700', w=70); p.text('run crew', 8, 49, 12, 0xffffff, 'ar700', w=60); put('poster_crew', p, 300, 384, 33)
    p = poster(0xf3d9d2); p.poly([(36, 74), (64, 74), (50, 116)], 0xc58a4e); [p.line([(38 + k * 7, 76), (47 + k * 2.6, 108)], .8, 0xa56f38) for k in range(4)]; [p.disc(x, y, r, c) for x, y, r, c in ((50, 62, 18.5, 0xd96f7e), (44, 56, 5, 0xea95a0), (50, 46, 14, 0xf6efe4), (46, 41, 4, 0xffffff))]; p.text('Big Lick', 8, 10, 14, 0x6b2430, 'ar800', w=70); p.text('Ices', 8, 113, 9, 0x6b2430, 'ar700'); p.text('Yes!', 92, 113, 9, 0x6b2430, 'ar700', align='r'); put('poster_ices', p, 400, 384, 34)
    return bleed(A.a), A.rects

# ------------------------------------------------------------------ road paint, 64 px per metre
def iron(h, dark, seed):
    """cast iron from its height (metres, 336 px for 1.05 m): worn bright on top, black with grease below"""
    k = 336 / 1.05; t = sat((h - h.min()) / (h.max() - h.min() + 1e-9)); n = fbm(seed, 6, 120, .6, 336); c = mix(.13, .40, t ** 1.4) * (1 + .10 * n) * (1 - .8 * dark); rgb_ = np.sqrt(sat(c * .62))[..., None] * np.array([1.0, .985, .96]); return rgb_
def _manhole():
    u, y = grid(336); u, y = (u - .5) * 1.05, (.5 - y) * 1.05; r = np.hypot(u, y); an = np.arctan2(y, u); disc = ss(.512, .508, r); gap = ss(.006, .003, np.abs(r - .470)); h = .004 * ss(.505, .50, r) * ss(.476, .480, r) + .004 * ss(.464, .458, r) * ss(.425, .430, r); q = np.zeros_like(r); p = .062; a, b = u / p, y / p; o = (np.floor(a) + np.floor(b)) % 2 < 1; fa, fb = a % 1 - .5, b % 1 - .5; bar = np.where(o, ss(.17, .12, np.abs(fb)) * ss(.42, .36, np.abs(fa)), ss(.17, .12, np.abs(fa)) * ss(.42, .36, np.abs(fb))); h += .005 * bar * ss(.415, .410, r) * (1 - ss(.075, .070, np.abs(y)) * ss(.36, .35, np.abs(u)))
    m = resize(text_mask('SPLINTER BAY', 'ar800', track=30), 210, 22); T = np.zeros((336, 336)); T[157:157 + m.shape[0], 63:63 + m.shape[1]] = m; h += .004 * T; hole = np.maximum.reduce([ss(.017, .013, np.hypot(u - x, y - z)) for x, z in ((-.33, 0.0), (.33, 0.0))]) * 0 + ss(.016, .012, np.minimum(np.hypot(u - .39, y), np.hypot(u + .39, y))); h -= .02 * np.maximum(gap, hole); return np.dstack([down(iron(np.maximum(h, -.002), np.maximum(gap, hole), 3), 4), down(disc, 4)]), down(h * disc, 4)
def _drain():
    u, y = grid(336); u, y = (u - .5) * 1.05, (.5 - y) * 1.05; e = np.maximum(np.abs(u), np.abs(y)); box_ = ss(.505, .500, e); fr = ss(.445, .450, e); f = (y / .105) % 1; bars = ss(.0, .10, f) * ss(.62, .52, f); rib = ss(.035, .030, np.abs(u)); s = np.maximum(np.maximum(bars, rib), fr); h = .006 * s; dark = 1 - s; return np.dstack([down(iron(h, dark, 4), 4), down(box_, 4)]), down((h - .04 * dark) * box_, 4)
def markings():
    K, A = 4, Atlas(); im = Image.new('L', (N * K, N * K), 0); d = ImageDraw.Draw(im); yel = np.zeros((N, N), bool); P = lambda p: d.polygon([(x * K, y * K) for x, y in p], fill=255); B = lambda x0, y0, x1, y1: d.rectangle((x0 * K, y0 * K, x1 * K - 1, y1 * K - 1), fill=255)
    B(8, 0, 24, 512); B(40, 0, 56, 256); B(72, 0, 84, 512); B(92, 0, 104, 512); B(120, 0, 136, 512); B(152, 0, 168, 64); B(152, 128, 168, 192); B(152, 256, 168, 320); B(152, 384, 168, 448); yel[:, 64:144] = True
    for n, x0, x1, w in (('solid', 4, 28, .375), ('dash', 36, 60, .375), ('double_yellow', 68, 108, .625), ('solid_yellow', 116, 140, .375), ('dots', 148, 172, .375)): A.alias(n, x0, 0, x1, N, tileV=True, metres=[w, 8])
    X = 178
    def shaft(cx, y0, y1): P([(cx - 7, y1), (cx - 4.5, y0), (cx + 4.5, y0), (cx + 7, y1)])
    cx = X + 40; shaft(cx, 50, 160); P([(cx, 4), (cx + 19, 58), (cx - 19, 58)]); A.alias('arrow_ahead', X, 0, X + 80, 164, metres=[1.6, 4.2])
    for f, n, x in ((-1, 'arrow_left', X + 82), (1, 'arrow_right', X + 164)): cx = x + 40 - 12 * f; shaft(cx, 76, 160); P([(cx - 5 * f, 80), (cx - 4 * f, 58), (cx + 16 * f, 40), (cx + 16 * f, 60), (cx + 5 * f, 72)]); P([(cx + 14 * f, 18), (cx + 46 * f, 48), (cx + 14 * f, 82)]); A.alias(n, x, 0, x + 80, 164, metres=[1.6, 4.2])
    cx = X + 288; shaft(cx, 50, 160); P([(cx, 4), (cx + 17, 54), (cx - 17, 54)]); P([(cx, 124), (cx, 106), (cx + 20, 92), (cx + 20, 108)]); P([(cx + 18, 78), (cx + 42, 98), (cx + 18, 122)]); A.alias('arrow_ahead_right', X + 246, 0, X + 332, 164, metres=[1.6, 4.2])
    m = resize(text_mask('SLOW', 'bc9', track=50), 234 * K, 100 * K); im.paste(Image.fromarray((m * 255).astype(np.uint8)), ((X + 4) * K, 172 * K)); A.alias('slow', X, 168, X + 242, 276, metres=[3.2, 2.6])
    for i in range(5): B(X + 1 + i * 48 + 11, 281, X + 1 + i * 48 + 37, 367)
    A.alias('zebra', X + 1, 280, X + 241, 368, metres=[5, 3], strip=True); B(X, 376, 512, 392); A.alias('stop', X + 2, 372, 510, 396, metres=[3.4, .5], strip=True)
    q = 332 / 16
    for j in range(3):
        for i in range(16):
            if (i + j) % 2 == 0: B(X + 2 + i * q, 401 + j * 20, X + 2 + (i + 1) * q, 401 + (j + 1) * 20)
    A.alias('checker', X + 2, 400.5, X + 334, 461.5, metres=[6, 1.1], strip=True)
    hs = Image.new('L', (334 * K, 45 * K), 0); hd = ImageDraw.Draw(hs)
    for i in range(-2, 10): x = i * 41.5; hd.polygon([(x * K, 45 * K), ((x + 18) * K, 45 * K), ((x + 63) * K, 0), ((x + 45) * K, 0)], fill=255)
    im.paste(hs, ((X + 1) * K, 466 * K))
    A.alias('hatch', X + 2, 467, X + 334, 510, metres=[6, .8], strip=True)
    # thermoplastic paint, 3 mm thick, full of glass beads: worn through only on the tops of the stones, a few hairline cracks, grey where wheels cross it
    from synth import spread, lum, cavity, slope
    m = down(np.asarray(im, float) / 255, K); st = spread('ph_asphalt_pit_lane', N, 8.0, 11, K=6); g = norm(lum(st['col']) - blur(lum(st['col']), 5)); traffic = fbm(801, 2, 14, .9); fine = fbm(802, 40, 250, .0); hole = ss(2.2, 3.0, .75 * traffic + .55 * g + .75 * fine); ck = cracks(803, 30, 1.0, wob=7) * ss(.3, 1.2, fbm(804, 1, 7, 1)); cov = m * (1 - .85 * hole) * (1 - .55 * ck)
    tone_ = .90 + .012 * g - .10 * ss(-.4, 2.0, traffic) - .012 * fine; c = np.where(yel[..., None], np.array([.93, .66, .14]), np.array([.93, .93, .90])); a = np.concatenate([sat(c * tone_[..., None]), sat(cov)[..., None]], -1); h = .003 * m * (1 - hole) + .0004 * fine; ro = .55 + .10 * ss(-1, 2, traffic)
    # iron in the road: a manhole cover and a gully grate, 84 px each
    for n, y0, f in (('manhole', 170, _manhole), ('drain', 260, _drain)): q, z = f(); q[..., :3] = sat(q[..., :3] + g[:84, :84, None] * .012); a[y0 - 2:y0 + 86, X + 246:X + 334] = 0; a[y0:y0 + 84, X + 248:X + 332] = q; h[y0 - 2:y0 + 86, X + 246:X + 334] = 0; h[y0:y0 + 84, X + 248:X + 332] = z; ro[y0:y0 + 84, X + 248:X + 332] = .42; A.alias(n, X + 248, y0, X + 332, y0 + 84, metres=[1, 1])
    lay = bleed(a, .1); lay[..., :3] = np.where(a[..., 3:] > .1, a[..., :3], lay[..., :3]); sl = np.clip(slope(h, 84.0), -.9, .9); nz = 1 / np.sqrt(1 + (sl ** 2).sum(-1)); al = np.full((N, N, 4), .5); return dict(tex=lay, alb=al, nrm=np.dstack([-sl * nz[..., None] * .5 + .5, ro, cavity(h, 84.0, .8)]), relief=.003), A.rects

