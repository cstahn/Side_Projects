"""Full-colour atlases: billboards, neon signs, posters and road signs, road paint. All brands and jokes are ours."""
from wltex import *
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
def rays(cx, cy, n, ph=0.0): return lambda u, y: (((np.arctan2((y - cy) * .5, u - cx) / (2 * np.pi) + ph) * n) % 1 < .5) * 1.0
def dots(a, m, c, p=5):
    """halftone: dot size follows m(u, y)"""
    K = a.K; u, y = grid(a.h * K, a.w * K); X, Y = u * a.w * K / (p * K), y * a.h * K / (p * K); X = X + (np.floor(Y) % 2) * .5; d = np.hypot(X % 1 - .5, Y % 1 - .5); a.over(ss(.06, -.06, d - sat(m(u, y)) * .72), c)
def skyline(a, base, c, seed, lo=14, hi=46, windows=None, lean=True):
    r = np.random.default_rng(seed); x = -4
    while x < a.w:
        w, h = r.uniform(12, 24), r.uniform(lo, hi); k = r.normal(0, 3) if lean and r.random() < .5 else 0; a.poly([(x, base), (x + k, base - h), (x + w + k, base - h + abs(k) * .6), (x + w, base)], c)
        if windows:
            for wx in np.arange(x + 3, x + w - 3, 4):
                for wy in np.arange(base - h + 4, base - 3, 5):
                    if r.random() < .45: a.rect(wx + k * .5, wy, wx + 2 + k * .5, wy + 2.4, windows)
        x += w + r.uniform(-1, 3)
def ad_overkill():
    a = Art(256, 128); a.field(lambda u, y: y * 1.1 - .05, 0xff3a1c, 0xffb01e); a.over(rays(.80, .30, 26)(*grid(512, 1024)) * .16, 0xfff0a0); skyline(a, 128, 0x2a0a24, 5, 26, 62, 0xffb01e)
    a.line([(256, 2), (214, 4)], 3, 0x17081a); a.line([(214, 4), (204, 40)], 2.2, 0x17081a); a.disc(202, 58, 21, 0x17081a); a.disc(195, 50, 7, 0x6a3c50); a.disc(193, 48, 3, 0xffd8a0)
    for t in np.linspace(.3, 5.2, 9): a.poly([(178 + np.cos(t) * 8, 74 + np.sin(t) * 8), (178 + np.cos(t + .12) * 24, 76 + np.sin(t + .12) * 20), (178 + np.cos(t + .35) * 8, 74 + np.sin(t + .35) * 8)], 0xfff4c8)
    a.text('OVERKILL', 8, 9, 43, 0xffffff, slant=.14, w=152, out=2.2, oc=0x17081a, sh=3, sc=0x17081a); a.text('& SONS', 12, 58, 25, 0xffe24a, slant=.14, w=84, out=2, oc=0x17081a, sh=2, sc=0x17081a)
    a.rect(0, 101, 256, 128, 0x17081a); [a.poly([(x, 101), (x + 9, 101), (x + 5, 105), (x - 4, 105)], 0xffc81e) for x in range(-4, 260, 18)]; a.text('WE BRING THE HOUSE DOWN.', 10, 109, 13, 0xffffff, 'bc9i', w=172); a.text('DEMOLITION', 246, 109.5, 12, 0xffc81e, 'bc9', align='r', w=58); return a
def ad_grumbl():
    a = Art(256, 128); a.field(lambda u, y: np.hypot((u - .76) * 2, y - .5) * 1.0, 0x2c5cff, 0x0b1040); a.over(rays(.76, .5, 30)(*grid(512, 1024)) * .13, 0x9ad0ff); x, y = 194, 64
    a.disc(x, y, 57, 0x0a0a14); [a.poly([(x + np.cos(t) * 50, y + np.sin(t) * 50), (x + np.cos(t + .05) * 60, y + np.sin(t + .05) * 60), (x + np.cos(t + .13) * 60, y + np.sin(t + .13) * 60), (x + np.cos(t + .16) * 50, y + np.sin(t + .16) * 50)], 0x0a0a14) for t in np.linspace(0, 2 * np.pi, 29)[:-1]]
    a.ring(x, y, 49, 1.6, 0x3a3f5c); a.ring(x, y, 45, 1.2, 0x2a2e48); a.disc(x, y, 34, 0xf0f2ff); a.disc(x, y, 30, 0xffc81e)
    for f in (-1, 1): a.disc(x + 11 * f, y - 3, 7.5, 0xffffff); a.disc(x + 9 * f, y - 1, 3.2, 0x0a0a14); a.line([(x + 20 * f, y - 15), (x + 4 * f, y - 8)], 4.4, 0x0a0a14)
    a.line(arc(x, y + 21, 12, 7, 200, 340), 3.6, 0x0a0a14); a.text('GRUMBL', 9, 14, 45, 0xffc81e, slant=.12, w=126, out=2, oc=0x070a24, sh=3, sc=0x070a24); a.text('TYRES', 11, 66, 22, 0xffffff, slant=.12, w=62, out=1.5, oc=0x070a24)
    a.rrect(8, 97, 136, 118, 4, 0xff2e5a); a.text('HATES CORNERS. GRIPS THEM.', 13, 102.5, 10, 0xffffff, 'bc9i', w=117); return a
def ad_noodles():
    a = Art(256, 128); a.field(lambda u, y: y, 0xf7bf5a, 0xf0702c); a.over(rays(.25, .62, 24)(*grid(512, 1024)) * .28, 0xffe09a); r = np.random.default_rng(3)
    # one absurdly long noodle that loops round the words
    p = smooth([(48, 72), (40, 44), (58, 22), (84, 18), (92, 4), (150, 7), (200, 4), (244, 10), (250, 40), (244, 78), (252, 104), (226, 120), (170, 119), (120, 121), (104, 104), (92, 84)], 16)
    for w, c in ((11, 0x8a2a10), (7.6, 0xffe9a8), (2.2, 0xffffff)): a.line([(x - (.8 if w < 3 else 0), y - (.8 if w < 3 else 0)) for x, y in p], w, c)
    a.disc(64, 74, 47, 0x8a2a10, 12); a.poly([(17, 74), (111, 74), (90, 118), (38, 118)], 0x8a2a10); a.poly([(21, 77), (107, 77), (87, 114), (41, 114)], 0xe8261e); a.disc(64, 74, 43, 0xfff0c0, 9)
    for k in range(9): x = 30 + k * 8.5; a.line(smooth([(x, 78), (x + r.uniform(-4, 4), 72), (x + 6, 67 + r.uniform(-2, 2)), (x + 10, 75)], 8), 3.4, 0x8a2a10); a.line(smooth([(x, 78), (x + r.uniform(-4, 4), 72), (x + 6, 67), (x + 10, 75)], 8), 2.2, 0xffe9a8)
    for f in (-1, 1): a.disc(64 + 12 * f, 92, 6, 0xffffff); a.disc(64 + 12 * f + 1.5, 93, 3, 0x2a0a10)
    a.line(arc(64, 98, 8, 6, 20, 160), 2.6, 0x2a0a10); a.line([(100, 66), (72, 28)], 3, 0x5a2a1a); a.line([(106, 66), (82, 26)], 3, 0x5a2a1a)
    a.text('UNCLE WOBBLE', 116, 18, 28, 0xe8261e, slant=.10, w=122, out=2, oc=0xffffff, sh=2, sc=0x8a2a10); a.text('NOODLES', 120, 52, 25, 0x8a2a10, slant=.10, w=88); a.text('NOW 40% LONGER.', 121, 86, 14, 0x8a2a10, 'bc9i', w=100); return a
def ad_show():
    a = Art(256, 128); a.field(lambda u, y: np.hypot((u - .5) * 1.5, y - .52), 0x6a1ad0, 0x10062e); a.over(rays(.5, .52, 32)(*grid(512, 1024)) * .22, 0xff2e9a); dots(a, lambda u, y: ss(.55, 1.05, y), 0x29e0ff, 5)
    skyline(a, 128, 0x0a0420, 8, 12, 34, 0xff9a3c); a.text('TONIGHT AT MIDNIGHT', 128, 10, 13, 0xffe24a, 'bc9i', w=132, align='c')
    a.text('TOTAL LOSS', 128, 32, 50, 0xffffff, slant=.16, w=222, align='c', out=2.6, oc=0xff2e9a, sh=3.4, sc=0x0a0420); a.rrect(38, 95, 218, 116, 3, 0x29e0ff); a.text('CLUB. BRING A CAR, LEAVE ON FOOT.', 128, 100.5, 10.5, 0x10062e, 'bc9i', w=168, align='c')
    a.disc(16, 17, 4.5, 0xff2020); a.text('LIVE', 24, 12, 10, 0xffffff, 'bc9'); a.text('CH 03', 246, 12, 10, 0xffffff, 'bc9', align='r'); return a
def ad_goat():
    a = Art(256, 128); a.field(lambda u, y: (u * .7 + y * .5), 0xb4e81e, 0x14a866); a.over(rays(.24, .5, 22)(*grid(512, 1024)) * .28, 0xe6ff70); dots(a, lambda u, y: ss(.5, 1.3, u * .8 + y * .5), 0x0a8a6a, 6); D = 0x0c2030; x = 62
    for f in (-1, 1):
        a.poly([(x + 10 * f, 44), (x + 28 * f, 24), (x + 21 * f, 24), (x + 40 * f, 3), (x + 31 * f, 20), (x + 38 * f, 20), (x + 20 * f, 50)], D); a.poly([(x + 13 * f, 43), (x + 31 * f, 22.4), (x + 25 * f, 22.4), (x + 34 * f, 11), (x + 28 * f, 22), (x + 34 * f, 22), (x + 19 * f, 44)], 0xffe21e)
        a.poly([(x + 19 * f, 52), (x + 43 * f, 50), (x + 40 * f, 62), (x + 20 * f, 64)], D); a.poly([(x + 22 * f, 55), (x + 37 * f, 53.5), (x + 35 * f, 59), (x + 22 * f, 60)], 0xff9ab0)
    a.poly([(x - 23, 40), (x + 23, 40), (x + 25, 66), (x + 14, 98), (x - 14, 98), (x - 25, 66)], D); a.poly([(x - 19, 44), (x + 19, 44), (x + 21, 66), (x + 11, 94), (x - 11, 94), (x - 21, 66)], 0xffffff); a.poly([(x - 9, 96), (x + 9, 96), (x + 3, 120), (x - 2, 114)], D); a.poly([(x - 5, 96), (x + 5, 96), (x + 1.5, 112)], 0xffffff)
    for f in (-1, 1): a.rrect(x + 11 * f - 8, 55, x + 11 * f + 8, 67, 5, D); a.rect(x + 11 * f - 5, 60, x + 11 * f + 5, 62.4, 0xd8ff2e)
    a.line([(x - 5, 80), (x, 84), (x + 5, 80)], 2.2, D); a.line(arc(x, 84, 7, 5, 20, 160), 2.2, D)
    a.text('VOLT', 118, 14, 34, D, slant=.14, w=66); a.text('GOAT', 186, 14, 34, 0xffffff, slant=.14, w=62, out=2, oc=D); a.text('FIZZY POP', 120, 57, 17, D, 'bc9i', w=76); a.poly([(116, 84), (250, 84), (244, 112), (110, 112)], D); a.text('TASTES LOUD.', 122, 90, 16, 0xd8ff2e, slant=.12, w=112); return a
def ad_nope():
    a = Art(256, 128); a.field(lambda u, y: y * .9, 0xc6d2ea, 0x7fa0d0); a.rect(0, 96, 256, 128, 0x123a7a); a.text('NOPE', 12, 12, 62, 0x123a7a, slant=0, w=130); a.text('MUTUAL', 13, 80, 11, 0xff4a3a, 'bc9', track=260, w=128)
    a.text('CAR INSURANCE? NO.', 12, 105, 14, 0xffffff, 'bc9i', w=130); a.text('CALL 555-0000', 244, 107, 10, 0x9ac4ff, 'bc', align='r', w=66); D = 0x123a7a       # umbrella with a hole, over a flat car
    x = 200; a.poly([(x - 42, 48)] + arc(x, 48, 42, -36, 180, 0, 24) + [(x + 42, 48)], 0xff4a3a); [a.disc(x - 28 + 28 * k, 49, 14, 0xa6bcdf, 6) for k in range(3)]; a.line([(x, 8), (x, 74)], 2.6, D); a.line(arc(x + 5, 74, 5, 6, 180, 0)[::-1], 2.6, D); a.poly([(x + 14, 19), (x + 30, 24), (x + 26, 38), (x + 15, 33)], 0xbccbe6)
    a.line([(x + 22, 40), (x + 22, 52)], 1.6, 0x4a90e0); a.line([(x + 28, 36), (x + 28, 47)], 1.6, 0x4a90e0); a.poly([(x + 4, 90), (x + 6, 82), (x + 14, 80), (x + 19, 75), (x + 32, 75), (x + 38, 81), (x + 46, 83), (x + 47, 90)], D); a.disc(x + 14, 91, 5, D); a.disc(x + 38, 91, 5, D); a.disc(x + 14, 91, 2, 0xe2ecfa); a.disc(x + 38, 91, 2, 0xe2ecfa); a.poly([(x + 17, 80), (x + 21, 77), (x + 25, 77), (x + 25, 80)], 0xe2ecfa); return a
def ad_static():
    a = Art(256, 128); a.field(lambda u, y: u * .6 + y * .5, 0x12083a, 0x46107a); r = np.random.default_rng(12); x = 6; K = a.K
    for i in range(41): h = 8 + 44 * abs(np.sin(i * .37) * np.cos(i * .13 + 1)) + r.uniform(0, 14); a.rect(x, 128 - h, x + 4, 128, mixc(0x29e0ff, 0xff2e9a, i / 40)); x += 6
    for q, w in ((24, 3), (36, 3), (48, 3)): a.line(arc(214, 46, q, q, -42, 42), w, 0x29e0ff); a.line(arc(214, 46, q, q, 138, 222), w, 0x29e0ff)
    a.poly([(214, 44), (226, 96), (218, 96), (214, 60), (210, 96), (202, 96)], 0xffffff); a.disc(214, 46, 7.5, 0xff2e9a); a.disc(212, 44, 2.6, 0xffffff)
    a.text('103.7', 10, 12, 48, 0xffffff, slant=.14, w=122, out=2.4, oc=0x12083a, sh=3, sc=0xff2e9a); a.text('STATIC FM', 12, 67, 19, 0xffe24a, slant=.14, w=94, out=2, oc=0x12083a); a.rrect(8, 95, 150, 115, 3, 0x12083a); a.text('ALL NIGHT. MOSTLY NOISE.', 13, 100, 10.5, 0x29e0ff, 'bc9i', w=130); return a
def mixc(c0, c1, t): a, b = np.array(rgb(c0)), np.array(rgb(c1)); q = (a + (b - a) * t).astype(int); return int(q[0]) << 16 | int(q[1]) << 8 | int(q[2])
def ad_visit():
    a = Art(256, 128); a.field(lambda u, y: ss(0, .66, y), 0x3a1a9a, 0xff6a4a); x, y = 132, 82; D = 0x1a0a40; a.disc(x, y, 39, 0xffd84a); [a.rect(90, q, 176, q + 1 + k * .8, mixc(0xc8508a, 0xff6a4a, k / 5)) for k, q in enumerate(range(58, 84, 6))]; a.rect(0, 88, 256, 128, 0x2a1060)
    [a.rect(x - w, q, x + w, q + 1.5, 0xff9a5a) for q, w in ((90, 36), (94, 27), (98, 31))]; skyline(a, 89, D, 15, 6, 20, 0xffd84a, lean=False); [a.poly([(q, 89), (q + k, 89 - h), (q + 13 + k, 89 - h + abs(k) * .5), (q + 13, 89)], D) for q, h, k in ((22, 34, 5), (60, 27, -4), (190, 30, -6))]
    a.poly([(171, 89), (173, 44), (177, 44), (179, 89)], D); a.line([(150, 47), (208, 43)], 2.4, D); a.line([(175, 34), (155, 46)], 1.1, D); a.line([(175, 34), (203, 43)], 1.1, D); a.line([(158, 47), (158, 60)], 1.1, D); a.disc(158, 63, 4.4, D)                                    # crane and ball
    a.line(smooth([(240, 128), (236, 96), (226, 64)], 12), 4.4, 0x0c0424)
    for t in (-2.9, -2.35, -1.75, -1.1, -.5, .1, .6): p = smooth([(226, 64), (226 + np.cos(t) * 15, 64 + np.sin(t) * 15 - 2), (226 + np.cos(t) * 29, 64 + np.sin(t) * 22 + 6)], 8); a.line(p, 3.2, 0x0c0424); [a.line([q, (q[0] + 1.5 * np.sign(np.cos(t)), q[1] + 6)], 1.6, 0x0c0424) for q in p[4::3]]
    a.text('VISIT', 12, 8, 13, 0xffe08a, 'bc9i', w=34); a.text('SPLINTER BAY', 54, 7, 34, 0xffffff, slant=.12, w=154, out=2.2, oc=0x2a1060, sh=2.6, sc=0xff2e7a); a.text('WHILE IT LASTS.', 12, 104, 16, 0xffe24a, slant=.12, w=112); return a
def billboards():
    A = Atlas(); L = (('overkill', ad_overkill), ('wreckline', ad_show), ('grumbl', ad_grumbl), ('noodles', ad_noodles), ('voltgoat', ad_goat), ('nope', ad_nope), ('static', ad_static), ('visit', ad_visit))
    for i, (n, f) in enumerate(L): A.put(n, f(), i % 2 * 256, i // 2 * 128)
    A.a[..., 3] = 1; return A.a, A.rects

# ------------------------------------------------------------------ neon
CY, MG, OR, RD, GN, YE, WH, PK, BL, MI = 0x29e0ff, 0xff2e9a, 0xff8a2a, 0xff3a2a, 0x4dffa6, 0xffd22e, 0xf4f7ff, 0xff7ac0, 0x4a7aff, 0x4de8c2
def tubes(w, h, parts, tube=1.55, K=6):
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
def neon():
    A = Atlas(); W = lambda t: caps(t)[0]
    def put(name, x, y, w, h, parts, tube=1.55, **m): A.put(name, tubes(w, h, parts, tube), x, y, inset=1, **m)
    put('noodles', 0, 0, 256, 64, [(fit(script('Noodles')[0], 14, 5, 186, 53), MG, 1.15), ([[(20, 58), (178, 58)]], CY, .8), ([[(200, 32), (248, 32), (240, 50), (232, 56), (216, 56), (208, 50), (200, 32)]], CY, 1.0), ([smooth([(212, 27), (209, 20), (214, 14), (211, 7)]), smooth([(224, 27), (221, 20), (226, 14), (223, 7)]), smooth([(236, 27), (233, 20), (238, 14), (235, 7)])], YE, .8)])
    put('arcade', 256, 0, 256, 64, [(fit(W('ARCADE'), 46, 13, 210, 51, False), CY, 1.2), (box(4, 4, 252, 60, 10), MG, .85), ([[(24, 48), (18, 48), (30, 48)], [(24, 48), (24, 26)], arc(24, 21, 5, 5, 0, 360)], YE, 1), ([[(232, 14), (222, 34), (232, 32), (226, 50), (240, 27), (230, 28), (232, 14)]], YE, .9)])
    put('midnight', 0, 64, 256, 64, [(fit(script('Midnight')[0], 8, 6, 198, 58), CY, 1.1), ([arc(226, 32, 20, 22, 62, 298) + arc(236, 32, 17, 20, 262, 98) + [arc(226, 32, 20, 22, 62, 298)[0]]], YE, 1.0), ([[(238, 26), (238, 38)], [(232, 32), (244, 32)]], WH, .7)])
    put('motel', 256, 64, 128, 64, [(fit(script('Motel')[0], 8, 6, 108, 52), RD, 1.1), ([[(10, 58), (100, 58), (118, 44), (108, 44)], [(118, 44), (117, 54)]], YE, .85)])
    put('open', 384, 64, 128, 64, [(fit(W('OPEN'), 20, 18, 108, 46, False), RD, 1.15), (box(4, 6, 124, 58, 14), BL, .95)])
    put('allnight', 0, 128, 256, 64, [(fit(W('ALL'), 14, 14, 76, 50, False), YE, 1.15), (fit(W('NIGHT'), 98, 14, 240, 50, False), MG, 1.15), ([[(12, 5), (244, 5)], [(12, 59), (244, 59)]], OR, .8)])
    put('tyres', 256, 128, 128, 64, [(fit(W('TYRES'), 12, 12, 116, 42, False, .12), YE, 1.1), ([[(8, 52), (104, 52), (120, 52)], [(22, 58), (90, 58)]], RD, .85)])
    put('diner', 384, 128, 128, 64, [(fit(W('DINER'), 14, 22, 114, 50, False), MI, 1.15), ([[(6, 57), (122, 57)], [(6, 14), (40, 14), (64, 5), (88, 14), (122, 14)]], PK, .9)])
    put('wreckline', 0, 192, 256, 64, [(fit(W('TOTAL LOSS'), 14, 12, 242, 44, False, .16), MG, 1.2), ([[(8, 55), (120, 55), (128, 49), (136, 61), (144, 55), (248, 55)]], CY, .95)])
    put('garage', 256, 192, 128, 64, [(fit(W('GARAGE'), 10, 26, 118, 52, False), OR, 1.0), ([[(8, 19), (64, 5), (120, 19)], [(8, 59), (120, 59)]], CY, .85)])
    put('nitro', 384, 192, 128, 64, [(fit(W('NITRO'), 10, 14, 112, 46, False, .22), CY, 1.15), ([[(4, 54), (92, 54)], [(16, 60), (72, 60)], [(24, 7), (124, 7)]], BL, .85)])
    # 128 x 128 icons
    pal = [smooth([(60, 122), (64, 96), (72, 70), (74, 52)])]; fr = [smooth([(74, 52), (74 + np.cos(t) * 20, 50 - np.sin(t) * 20), (74 + np.cos(t) * 40, 56 - np.sin(t) * 26)]) for t in (.15, .75, 1.55, 2.3, 2.95)]
    put('palm', 0, 256, 128, 128, [(pal + [[(44, 122), (104, 122)]], OR, 1.2), (fr, GN, 1.2), ([arc(34, 40, 16, 16, 0, 360, 28)], PK, 1.0)], 1.7)
    c = (64, 64); wh = [arc(*c, 54, 54, 0, 360, 48), arc(*c, 36, 36, 0, 360, 40)]; sp = [[(64 + np.cos(t) * 9, 64 + np.sin(t) * 9), (64 + np.cos(t + .16) * 35, 64 + np.sin(t + .16) * 35)] for t in np.linspace(-1.57, 4.71, 6)[:-1]] + [arc(*c, 9, 9, 0, 360, 18)]
    put('wheel', 128, 256, 128, 128, [(wh[:1], RD, 1.25), (wh[1:], YE, 1.0), (sp, CY, 1.1)], 1.7)
    put('bowl', 256, 256, 128, 128, [([[(14, 66), (114, 66), (104, 92), (86, 110), (42, 110), (24, 92), (14, 66)], [(44, 118), (84, 118)]], RD, 1.25), ([[(66, 60), (108, 14)], [(78, 60), (118, 24)]], YE, 1.1), ([smooth([(28, 58), (22, 46), (32, 36), (25, 22)]), smooth([(46, 58), (40, 46), (50, 36), (43, 22)])], CY, .95)], 1.7)
    ct = smooth([(38, 112), (32, 88), (40, 66), (36, 52), (34, 28), (48, 40), (64, 38), (76, 26), (78, 50), (72, 66), (86, 88), (84, 112)], 8); put('cat', 384, 256, 128, 128, [([ct + [ct[0]]], MG, 1.2), ([smooth([(86, 106), (106, 104), (112, 84), (102, 70), (108, 58)])], MG, 1.2), ([arc(47, 51, 3, 4, 0, 360, 10), arc(65, 50, 3, 4, 0, 360, 10)], GN, 1.0), ([[(56, 58), (56, 62)], [(34, 60), (18, 57)], [(34, 64), (20, 68)], [(78, 58), (94, 53)], [(78, 63), (94, 65)]], CY, .7)], 1.7)
    # 64 x 128 blades
    for i, (t, c0, c1) in enumerate((('HOTEL', RD, YE), ('SLURP', CY, MG), ('DRIFT', MG, CY))): put(('hotel', 'slurp', 'drift')[i], i * 64, 384, 64, 128, [(stack(t, 19, 9, 45, 119), c0, 1.05), (box(5, 4, 59, 124, 10), c1, .9)])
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
    A = Atlas(); D = 0x14121c; put = lambda n, art, x, y, s, **m: A.put(n, grime(art.arr(), s, .05), x, y, **m)
    s = sign_plate('diamond', 0xffc21e, D); s.d.line([(64 * 4, 92 * 4), (64 * 4, 74 * 4)], fill=(20, 18, 28, 255), width=40); coupe(s, 44, 66, .82, D, 0xffc21e); coupe(s, 84, 66, .82, D, 0xffc21e, -1); [s.poly([(64 + np.cos(t) * 5, 44 + np.sin(t) * 5), (64 + np.cos(t + .3) * 15, 44 + np.sin(t + .3) * 15), (64 + np.cos(t + .6) * 5, 44 + np.sin(t + .6) * 5)], 0xe8261e) for t in np.linspace(3.2, 5.6, 5)]; s.rect(56, 74, 72, 100, 0xffc21e); s.text('YES', 64, 84, 13, D, 'bc9', align='c'); put('sign_crash', s, 0, 0, 1)
    s = sign_plate('round', 0xf4f7ff, 0xe8261e); s.text('999', 64, 42, 44, D, align='c', w=70); put('sign_speed', s, 128, 0, 2)
    s = sign_plate('oct', 0xe0201c, 0); s.text("DON'T", 64, 30, 26, 0xf4f7ff, align='c', w=74); s.text('STOP', 64, 62, 36, 0xf4f7ff, align='c', w=84); put('sign_dontstop', s, 256, 0, 3)
    s = sign_plate('round', 0x1c5cff, 0x1c5cff); s.line([(44, 94), (44, 62), (50, 52), (62, 48), (78, 48)], 13, 0xf4f7ff); s.poly([(76, 26), (104, 48), (76, 70)], 0xf4f7ff); put('sign_turn', s, 384, 0, 4)
    c = Art(256, 64, 0xffc21e); [c.poly([(x + 6, 0), (x + 34, 0), (x + 62, 32), (x + 34, 64), (x + 6, 64), (x + 34, 32)], D) for x in range(-64, 257, 64)]; A.put('chevrons', grime(c.arr(), 5), 0, 128, inset=0, strip=True)
    c = Art(256, 64, 0xff7a1e); c.rrect(3, 3, 253, 61, 6, None, 3, D); c.text('DETOUR-ISH', 14, 15, 34, D, w=140); c.poly([(168, 25), (204, 25), (204, 11), (242, 32), (204, 53), (204, 39), (168, 39)], D); put('detour', c, 0, 192, 6)
    for i, (t, bg, fg) in enumerate((('WR3CKD', 0xf4f7ff, 0x1a2a6a), ('OOPS 1', 0xffd22e, D), ('2FAST4U', 0x12122a, 0x29e0ff), ('NO BRKS', 0xf4f7ff, 0xc01c2a))): p = Art(128, 32, bg); p.rrect(1.5, 1.5, 126.5, 30.5, 4, None, 1.6, fg); p.text(t, 64, 9, 18, fg, 'bc9', align='c', w=92, track=40); p.text('SPLINTER BAY', 64, 3.8, 3.6, fg, 'bc9', align='c'); [p.disc(q, 16, 2, 0x8a8a9a) for q in (8, 120)]; put(('plate_wrecked', 'plate_oops', 'plate_fast', 'plate_brakes')[i], p, 256, 128 + i * 32, 10 + i)
    s = sign_plate('tri', 0xf4f7ff, 0xe8261e); s.poly([(64, 46), (54, 74), (62, 74), (56, 96), (78, 66), (68, 66), (74, 46)], D); put('sign_danger', s, 384, 128, 7)
    G = (('GLASSHOUSE', 'TOWERS / TROUBLE', 0x0e4a8a, 0x29e0ff, 0), ('RUSTWATER', 'DOCKS / LEAKS', 0x0c5a4a, 0x4dffa6, 1), ('REDROCK', 'CANYON / NO SIGNAL', 0x7a2418, 0xffb52e, 2), ('CANDY COAST', 'PIER / SUGAR', 0x8a1c6a, 0xff9ad0, 3))
    for i, (t, sub, bg, ac, k) in enumerate(G):
        g = Art(256, 64, bg); g.rrect(2.5, 2.5, 253.5, 61.5, 7, None, 2.4, 0xf4f7ff); g.text(t, 14, 11, 27, 0xffffff, w=min(176, 17.2 * len(t))); g.text(sub, 15, 45, 9.5, ac, 'bc9', track=60); x = 226; pts = [(x, 12), (x + 15, 30), (x + 6, 30), (x + 6, 52), (x - 6, 52), (x - 6, 30), (x - 15, 30)]; t0 = (0, -np.pi / 2, np.pi / 4, np.pi / 2)[k]; R = lambda p: (x + (p[0] - x) * np.cos(t0) - (p[1] - 32) * np.sin(t0), 32 + (p[0] - x) * np.sin(t0) + (p[1] - 32) * np.cos(t0)); g.poly([R(p) for p in pts], ac); put('guide_' + ('glasshouse', 'rustwater', 'redrock', 'candy')[i], g, i % 2 * 256, 256 + i // 2 * 64, 20 + i)
    # fly posters
    p = poster(0x14062e); p.field(lambda u, y: np.hypot(u - .5, y - .45) * 1.3, 0xff2e9a, 0x14062e); p.over(rays(.5, .45, 22)(*grid(512, 400)) * .25, 0xffb0e0); coupe(p, 50, 66, 1.75, D, 0x29e0ff); p.text('TOTAL LOSS', 50, 10, 24, 0xffffff, slant=.14, w=86, align='c', out=1.4, oc=D); p.rect(0, 94, 100, 128, 0xffe24a); p.text('TONIGHT', 50, 98, 17, D, w=76, align='c'); p.text('MIDNIGHT TILL RUBBLE', 50, 118, 7, D, 'bc9', align='c', w=80); put('poster_show', p, 0, 384, 31)
    p = poster(0xf0ead8); p.text('LOST', 50, 7, 30, 0xc01c2a, align='c', w=74); p.rrect(16, 42, 84, 94, 2, 0xc8d4d8); p.poly([(24, 76), (26, 64), (76, 60), (80, 72), (74, 84), (28, 88)], 0x6a7480); p.poly([(28, 74), (76, 69), (76, 72), (28, 78)], D); p.text('WR3CKD', 52, 77, 6, 0xffffff, 'bc9', align='c'); p.text('ONE BUMPER', 50, 99, 12, D, 'bc9', align='c', w=74); p.text('ANSWERS TO "CRUNCH"', 50, 115, 7, D, 'bc6', align='c', w=78); put('poster_bumper', p, 100, 384, 32)
    p = poster(0xffc21e); [p.poly([(x, 0), (x + 10, 0), (x, 10), (x - 10, 10)], D) for x in range(0, 120, 20)]; [p.poly([(x, 118), (x + 10, 118), (x, 128), (x - 10, 128)], D) for x in range(0, 120, 20)]; p.text('NOTICE', 50, 17, 19, D, align='c', w=64); p.text('THIS CITY', 50, 43, 15, D, 'bc9', align='c', w=70); p.text('IS CLOSED', 50, 61, 15, D, 'bc9', align='c', w=70); p.text('FOR SMASHING', 50, 79, 15, 0xc01c2a, 'bc9', align='c', w=84); p.text('OVERKILL & SONS', 50, 103, 9, D, 'bc9i', align='c', w=72); put('poster_notice', p, 200, 384, 33)
    p = poster(0x0a1030); p.field(lambda u, y: y, 0x0a1030, 0x2a5aff); [p.poly([(50 - w0, 128), (50 + w0, 128), (50 + w0 * .06, 58), (50 - w0 * .06, 58)], c) for w0, c in ((54, D), (5, 0xffe24a))]; [p.disc(x, y, .8, 0xffffff) for x, y in np.random.default_rng(9).random((30, 2)) * (100, 54)]; p.disc(76, 26, 11, 0xffe9a8); p.disc(71, 23, 10, 0x0f1a48); p.text('MOONLIGHT', 50, 34 + 4, 14, 0xffffff, slant=.14, align='c', w=84, out=1.2, oc=0x0a1030); p.text('RUN CREW', 50, 58, 19, 0x29e0ff, slant=.14, align='c', w=78, out=1.4, oc=0x0a1030); p.text('NO MAPS. NO BRAKES.', 50, 113, 8, 0xffffff, 'bc9i', align='c', w=80, out=1, oc=0x0a1030); put('poster_crew', p, 300, 384, 34)
    p = poster(0x4de8c2); p.field(lambda u, y: np.hypot(u - .5, y - .5), 0xf6fff0, 0x4de8c2); p.over(rays(.5, .52, 18)(*grid(512, 400)) * .3, 0xff9ad0); p.poly([(34, 70), (66, 70), (50, 114)], 0xc87a3a); p.disc(50, 56, 21, 0xff5fa8); p.disc(43, 48, 5, 0xffb0d8); p.disc(50, 32, 5.5, 0xe8261e); [p.disc(50 + 8 * f, 57, 3.6, 0xffffff) for f in (-1, 1)]; [p.disc(50 + 8 * f, 58, 1.8, D) for f in (-1, 1)]; p.line(arc(50, 64, 5, 4, 20, 160), 1.6, D); p.text('BIG LICK', 50, 6, 18, 0xe0206a, slant=.1, align='c', w=72, out=1.4, oc=0xffffff); p.text('ICES', 24, 104, 16, 0xe0206a, align='c', w=30); p.text('YES!', 78, 104, 16, 0xe0206a, align='c', w=28); put('poster_ices', p, 400, 384, 35, )
    return bleed(A.a), A.rects

# ------------------------------------------------------------------ road paint, 64 px per metre
def _manhole():
    a = Art(84, 84); c = 42; a.disc(c, c, 41, 0x3c3f4c); a.disc(c, c, 38.5, 0x14151d); a.disc(c, c, 37, 0x666a7a); a.disc(c, c, 33, 0x444856)
    for i in range(-5, 6):
        for j in range(-5, 6):
            x, y = c + i * 6 + (j % 2) * 3, c + j * 5.4
            if np.hypot(x - c, y - c) < 29 and abs(y - c) > 7: a.rrect(x - 2, y - 1.5, x + 2, y + 1.5, .8, 0x787d90); a.rect(x - 1.6, y + .9, x + 1.8, y + 1.7, 0x272a36)
    a.rect(c - 29, c - 5.5, c + 29, c + 5.5, 0x343845); a.text('SPLINTER BAY', c, c - 3.2, 6.6, 0x8a90a6, 'bc9', align='c', w=52)
    for x in (c - 20, c + 20): a.rrect(x - 3, c + 23 - 1, x + 3, c + 25, 1, 0x101118)
    return a
def _drain():
    a = Art(84, 84); a.rrect(2, 2, 82, 82, 3, 0x3c3f4c); a.rrect(5, 5, 79, 79, 2, 0x0a0b12)
    for i in range(7): y = 9 + i * 10; a.rect(6, y, 78, y + 5.4, 0x5c6172); a.rect(6, y, 78, y + 1.3, 0x8a90a4); a.rect(6, y + 4.4, 78, y + 5.4, 0x2a2d3a)
    a.rect(39, 6, 45, 78, 0x565b6c); a.rect(39, 6, 40.4, 78, 0x858b9f); return a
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
    m = down(np.asarray(im, float) / 255, K); g = norm(photo('ac_Asphalt031') - blur(photo('ac_Asphalt031'), 5)); g = norm(blur(g, .9)); wear = fbm(801, 2, 26, .9); fine = fbm(802, 14, 90, .3); edge = blur(m, 2.2)
    hole = ss(1.05, 1.5, .62 * wear + .42 * g + .42 * fine + 1.5 * (1 - sat(edge * 1.25))); ck = cracks(803, 34, 1.7, wob=5) * ss(-.3, .6, fbm(804, 1, 6, 1)); cov = m * (1 - .97 * hole) * (1 - .9 * ck)
    tone_ = .90 + .025 * g - .09 * ss(-.2, 1.6, wear) - .03 * fine; c = np.where(yel[..., None], np.array([1.0, .72, .16]), np.array([.93, .95, 1.0])); a = np.concatenate([sat(c * tone_[..., None]), sat(cov)[..., None]], -1)
    # iron in the road: a manhole cover and a gully grate, 84 px each
    for n, y0, f in (('manhole', 170, _manhole), ('drain', 260, _drain)): q = f().arr(); q[..., :3] = sat(q[..., :3] + g[:84, :84, None] * .03); a[y0 - 2:y0 + 86, X + 246:X + 334] = 0; a[y0:y0 + 84, X + 248:X + 332] = q; A.alias(n, X + 248, y0, X + 332, y0 + 84, metres=[1, 1])
    lay = bleed(a, .1); lay[..., :3] = np.where(a[..., 3:] > .1, a[..., :3], lay[..., :3]); return lay, A.rects

LAYERS = dict(billboards=billboards, neon=neon, posters=posters, markings=markings)
