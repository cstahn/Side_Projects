"""Full-colour cutouts: fences and leaves. A is coverage; colours bleed into the empty texels so edges stay clean when far away."""
from signs import *

def wires():
    """four bands that repeat along u. Wires are drawn fat (3 to 4 cm) so a fence reads at 200 km/h"""
    K = 4; A = Atlas(); H = {}
    def band(h): return np.mgrid[0:h * K, 0:N * K][::-1].astype(float) / K + .5 / K
    def shadewire(dist, r, lit=0.0):
        """round wire: brightness from the cross-section"""
        t = sat(1 - np.abs(dist) / r); return .34 + .52 * np.sqrt(t) + lit, sat((r - np.abs(dist)) * K + .5)
    def fin(h, layers, tint=(1, 1.02, 1.08)):
        c, a = np.zeros((h * K, N * K)), np.zeros((h * K, N * K))
        for v, m in layers: c = c * (1 - m) + v * m; a = np.maximum(a, m)
        al = down(a, K); col = down(c * a, K) / np.maximum(al, 1e-4); return np.concatenate([sat(col[..., None] * np.array(tint)), al[..., None]], -1)
    # chain link: 16 diamonds per 5 m, two woven sets
    h = 256; X, Y = band(h); p = 32.0; r = 1.75; wob = np.sin(Y / p * 2 * np.pi) * 0
    s1 = (X + Y) % p; s2 = (X - Y) % p; d1, d2 = np.where(s1 > p / 2, s1 - p, s1) / 1.414, np.where(s2 > p / 2, s2 - p, s2) / 1.414
    v1, m1 = shadewire(d1, r); v2, m2 = shadewire(d2, r); over = (np.floor((X + Y) / p + .5) + np.floor((X - Y) / p + .5)) % 2 < 1; L = [(np.where(over, v1 * .8, v2 * .8), np.where(over, m1, m2)), (np.where(over, v2, v1), np.where(over, m2, m1))]
    rust = ss(.6, 2.2, fbm(901, 2, 30, .8, h, N)); rail = lambda y, rr: shadewire(Y - y, rr, .05); v, m = rail(6, 5.2); L.append((v, m)); v, m = rail(250, 3.0); L.append((v, m)); v, m = rail(128, 1.3); L.append((v * .9, m))
    for x in np.arange(8, 512, 32.0):                                                                    # ties round the top rail
        v, m = shadewire(X - x - (Y - 8) * .25, 1.3); L.append((v, m * (Y < 13)))
    b = fin(h, L); b[..., :3] = mix(b[..., :3], b[..., :3] * np.array([1.05, .62, .38]), rust[..., None] * .75); A.a[0:h] = b; A.alias('chainlink', 0, 0, N, h - 1, tileU=True, metres=[5, 2.5])
    # welded steel mesh with flat bars
    h = 128; X, Y = band(h); L = []
    for pitch, r in ((8, 1.15),): d = (X % pitch) - pitch / 2; v, m = shadewire(d, r); L.append((v * .9, m))
    for y in (22, 42, 64, 86, 106): v, m = shadewire(Y - y, 1.5); L.append((v, m))
    for y in (4, 124): v, m = shadewire(Y - y, 3.6, .05); L.append((v, m))
    for x in (0, 128, 256, 384, 512): v, m = shadewire(X - x, 4.2, .05); L.append((v, m))
    A.a[256:384] = fin(h, L); A.alias('mesh', 0, 257, N, 383, tileU=True, metres=[8, 2])
    # razor coil
    h = 64; X, Y = band(h); L = []; t = np.linspace(0, 1, 160)
    im0 = [Image.new('L', (N * K, h * K), 0) for _ in range(2)]; dr = [ImageDraw.Draw(i) for i in im0]
    for i in range(-2, 18):
        cx = i * 32; q = [(cx + 27 * np.cos(a) + 5 * a / 6.283, 32 + 27 * np.sin(a)) for a in t * 2 * np.pi]
        for ox in (0,):
            for (x0, y0), (x1, y1), a in zip(q[:-1], q[1:], t): dr[int(np.sin(a * 2 * np.pi) > 0)].line((x0 * K, y0 * K, x1 * K, y1 * K), fill=255, width=int(2.4 * K))
            for a in np.arange(0, 6.28, .52): x, y = cx + 27 * np.cos(a) + 5 * a / 6.283, 32 + 27 * np.sin(a); e = a + .7; dr[int(np.sin(a) > 0)].polygon([((x + np.cos(e) * 4.6) * K, (y + np.sin(e) * 4.6) * K), ((x + np.cos(e + 1.57) * 1.6) * K, (y + np.sin(e + 1.57) * 1.6) * K), ((x - np.cos(e) * 4.6) * K, (y - np.sin(e) * 4.6) * K), ((x - np.cos(e + 1.57) * 1.6) * K, (y - np.sin(e + 1.57) * 1.6) * K)], fill=255)
    L = [(.44 + .1 * (Y < 20), np.asarray(im0[0], float) / 255), (.80 - .25 * Y / h, np.asarray(im0[1], float) / 255)]; v, m = shadewire(Y - 33, 1.3); L.insert(1, (v * .8, m)); A.a[384:448] = fin(h, L); A.alias('razorwire', 0, 385, N, 447, tileU=True, metres=[5, .65])
    # railing
    h = 64; X, Y = band(h); L = []
    d = (X % 16) - 8; v, m = shadewire(d, 1.9); L.append((v, m)); [L.append(shadewire(np.where(np.abs(X - x) < 9, X - x, 99), 4.0, .06)) for x in (0, 128, 256, 384, 512)]; v, m = shadewire(Y - 5, 4.4, .08); L.append((v, m)); v, m = shadewire(Y - 57, 2.6); L.append((v, m)); A.a[448:512] = fin(h, L); A.alias('railing', 0, 449, N, 511, tileU=True, metres=[8, 1])
    return bleed(A.a, .1), A.rects

# ------------------------------------------------------------------ leaves
class Leaves(Art):
    K = 4
    def blade(self, p, w, c0, c1, rib=None, tip=.0):
        """tapered leaf along a polyline, shaded base to tip"""
        p = np.asarray(p, float); n = len(p); t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1)[:, None] + 1e-6; nr = np.stack([-t[:, 1], t[:, 0]], 1); u = np.linspace(0, 1, n); ww = w * np.sin(np.pi * np.clip(u * .92 + .08, 0, 1)) ** .7 * (1 - u * .15)
        for i in range(n - 1):
            k = u[i]; self.poly([tuple(p[i] + nr[i] * ww[i]), tuple(p[i + 1] + nr[i + 1] * ww[i + 1]), tuple(p[i + 1]), tuple(p[i])], mixc(c0, c1, k)); self.poly([tuple(p[i] - nr[i] * ww[i]), tuple(p[i + 1] - nr[i + 1] * ww[i + 1]), tuple(p[i + 1]), tuple(p[i])], mixc(mixc(c0, 0x061008, .30), mixc(c1, 0x061008, .22), k))
        if rib is not None: self.line([tuple(q) for q in p], max(.35, w * .12), rib)
def frond(seed, droop=.55):
    """palm frond, stem at the left edge"""
    a = Leaves(256, 128); r = np.random.default_rng(seed); st = np.array(smooth([(2, 66), (56, 30), (122, 20), (190, 38), (240, 80)], 24)); n = len(st)
    for side in (1, -1):
        for i in list(range(7, n - 1, 3)):
            k = i / n; t = st[min(i + 1, n - 1)] - st[i - 1]; t /= np.linalg.norm(t); nr = np.array([-t[1], t[0]]) * side; L = (16 + 36 * np.sin(np.pi * min(1, k * .85 + .12)) ** .8) * r.uniform(.86, 1.1) * (1 if side > 0 else .74); d = nr * .78 + t * .62; d /= np.linalg.norm(d); g = np.array([0, droop * (.4 + k)])
            p = [st[i] + d * L * s + g * L * s * s for s in np.linspace(0, 1, 6)]; c = mixc(0x1f5a34, 0x5fae4a, r.uniform(0, .8) * (1 if side < 0 else .7)); a.blade(p, r.uniform(2.5, 3.3), mixc(c, 0x0c2a1c, .35), mixc(c, 0xd8e87a, .28))
    a.line([tuple(q) for q in st], 2.4, 0x3a6a30); a.line([tuple(q - (0, .8)) for q in st], .9, 0xa8c86a); return a
def cluster(w, h, seed, n, size, pal, shape=1.0, foot=None, flowers=None):
    """leafy mass: back leaves dark, front leaves bright, lit from upper left"""
    a = Leaves(w, h); r = np.random.default_rng(seed); cx, cy = w / 2, h * (.5 if foot is None else .56); L = []
    if foot is not None: [a.line(smooth([(cx + r.normal(0, 4), h), (cx + q * .4, h * .8), (cx + q, h * .5)], 8), 2.2, 0x3a2a24) for q in np.linspace(-w * .28, w * .28, 6)]
    for _ in range(n):
        t, q = r.uniform(0, 2 * np.pi), r.random() ** .62; lob = .90 + .06 * np.sin(t * 5 + seed) + .05 * np.sin(t * 9); x, y = np.cos(t) * q * lob * w * .44, np.sin(t) * q * lob * h * .44 * shape; L.append((r.random() + .6 * (1 - q), x, y, t, q))
    for z, x, y, t, q in sorted(L):
        k = sat(z / 1.5 * .75 + .25 * ((-x / w - y / h) + .5)); c = mixc(pal[0], pal[1], float(k)); s = size * r.uniform(.75, 1.2); e = t + r.normal(0, .7); d = np.array([np.cos(e), np.sin(e) + .22]); p = np.array([cx + x, cy + y]) - d * s * .55; m = [p + d * s * u + np.array([0, .25]) * s * u * u for u in np.linspace(0, 1, 5)]; a.blade(m, s * .30, mixc(c, pal[0], .4), c)
    if flowers: [(a.disc(cx + x, cy + y, size * .22, flowers), a.disc(cx + x, cy + y, size * .08, 0xffe28a)) for z, x, y, t, q in L if z > .95 and (int(z * 1e4) % 5 == 0)]
    return a
def foliage():
    A = Atlas(); A.put('palm_frond_a', frond(911, .50), 0, 0, inset=1, metres=[4, 2], pivot='left'); A.put('palm_frond_b', frond(912, .85), 0, 128, inset=1, metres=[4, 2], pivot='left')
    A.put('tree', cluster(256, 256, 913, 900, 19, (0x0e281c, 0x9ad455), 1.0), 256, 0, inset=1, metres=[5, 5]); A.put('bush', cluster(256, 128, 914, 420, 15, (0x12301f, 0x7ab848), 1.0, flowers=0xff5fa8), 0, 256, inset=1, metres=[2.6, 1.3])
    r = np.random.default_rng(915); a = Leaves(128, 256); L = []                                                   # cypress: narrow flame of short sprays
    a.rect(60, 236, 68, 256, 0x3a2a24)
    for y in np.arange(244, 6, -3.0):
        half = 44 * np.sin(np.pi * min(1, (250 - y) / 250 * .86 + .10)) ** .85 * (1 if y > 40 else y / 40 * .9 + .1)
        for x in np.arange(-half, half + .1, 6.0): L.append((abs(x) / (half + 1) * .5 + r.random(), x + r.normal(0, 2), y + r.normal(0, 3)))
    for z, x, y in sorted(L, reverse=True):
        k = sat(1 - z * .55 - x / 160); c = mixc(0x0e2a22, 0x5a9a50, float(k)); L0 = r.uniform(12, 19); d = np.array([x / 90, -1.0]); a.blade([(64 + x + d[0] * L0 * u, y + d[1] * L0 * u) for u in np.linspace(0, 1, 4)], 2.8, mixc(c, 0x0a1e18, .5), c)
    A.put('cypress', a, 256, 256, inset=1, metres=[2.4, 4.8])
    a = Leaves(128, 128)                                                                                          # agave
    for t in sorted(np.linspace(-1.42, 1.42, 15), key=lambda q: -abs(q) + r.uniform(-.3, .3)): L0 = r.uniform(74, 104) * (1 - .22 * abs(t)); a.blade([(64 + np.sin(t) * L0 * u, 122 - np.cos(t) * L0 * u + 16 * abs(t) * u * u) for u in np.linspace(0, 1, 8)], 7.4, mixc(0x245a50, 0x4a9a80, r.random()), mixc(0x7ac8a0, 0xd8f0a8, r.random() * .6))
    A.put('agave', a, 384, 256, inset=1, metres=[1.6, 1.6])
    a = Leaves(128, 128)                                                                                          # dry grass tuft
    for i in range(130): t = r.normal(0, .42); L0 = r.uniform(46, 112); x = 64 + r.normal(0, 12); c = mixc(0x6a5a30, 0xe0c878, r.random()); a.blade([(x + np.sin(t) * L0 * u + 14 * t * u * u, 126 - np.cos(t) * L0 * u + 20 * abs(t) * u * u) for u in np.linspace(0, 1, 6)], 1.25, mixc(c, 0x3a3a20, .5), c)
    A.put('grass_tuft', a, 0, 384, inset=1, metres=[1, 1])
    a = Leaves(128, 128)                                                                                          # hanging ivy
    for i in range(11):
        x = 6 + i * 11.6; L0 = r.uniform(60, 122); p = smooth([(x, 0), (x + r.normal(0, 5), L0 * .5), (x + r.normal(0, 6), L0)], 10); a.line(p, 1.2, 0x2a3a20)
        for q in p[1::2]:
            for f in (-1, 1): c = mixc(0x1a4a2c, 0x7ab850, r.random()); s = r.uniform(5.5, 9); y0 = q[1]; a.poly([(q[0], y0), (q[0] + f * s * .55, y0 - s * .35), (q[0] + f * s, y0 + s * .25), (q[0] + f * s * .5, y0 + s * .75), (q[0] + f * s * .1, y0 + s * .5)], c); a.line([(q[0], y0), (q[0] + f * s * .7, y0 + s * .2)], .4, mixc(c, 0xffffff, .3))
    A.put('ivy', a, 128, 384, inset=1, metres=[2, 2])
    a = Leaves(128, 128); rr = np.random.default_rng(917)                                                         # dead branch / tumble scrub
    def br(x, y, t, L0, w, n):
        e = (x + np.cos(t) * L0, y + np.sin(t) * L0); a.line([(x, y), ((x + e[0]) / 2 + rr.normal(0, 1.5), (y + e[1]) / 2), e], w, mixc(0x4a382c, 0xb89a70, sat(1 - w / 4)))
        if n: [br(*e, t + rr.normal(0, .55) + f * .35, L0 * rr.uniform(.62, .84), max(.8, w * .68), n - 1) for f in (-1, 0, 1)[:3 if n > 2 else 2]]
    for t in (-2.5, -1.95, -1.5, -1.05, -.6): br(64, 126, t, 26, 3.2, 4)
    A.put('scrub', a, 384, 384, inset=1, metres=[1.6, 1.6]); return bleed(A.a, .3), A.rects

LAYERS = dict(wires=wires, foliage=foliage)
