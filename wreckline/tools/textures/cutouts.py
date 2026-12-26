"""Full-colour cutouts: fences, galvanised steel. A is coverage; colours bleed into the empty texels so edges stay clean when far away. Plants: plants.py"""
from signs import *
from plants import bulge

def wires():
    """four bands that repeat along u. Wires are drawn fat (3 to 4 cm) so a fence reads at 200 km/h"""
    K = 4; A = Atlas(); H = {}
    def band(h): return np.mgrid[0:h * K, 0:N * K][::-1].astype(float) / K + .5 / K
    def shadewire(dist, r, lit=0.0):
        """round wire: brightness from the cross-section"""
        t = sat(1 - np.abs(dist) / r); return .34 + .52 * np.sqrt(t) + lit, sat((r - np.abs(dist)) * K + .5)
    def fin(h, layers, tint=(.74, .755, .765)):
        c, a = np.zeros((h * K, N * K)), np.zeros((h * K, N * K))
        for v, m in layers: c = c * (1 - m) + v * m; a = np.maximum(a, m)
        al = down(a, K); col = down(c * a, K) / np.maximum(al, 1e-4); return np.concatenate([sat(col[..., None] * np.array(tint)), al[..., None]], -1)
    # chain link: 16 diamonds per 5 m, two woven sets
    h = 256; X, Y = band(h); p = 32.0; r = 1.45; wob = np.sin(Y / p * 2 * np.pi) * 0
    s1 = (X + Y) % p; s2 = (X - Y) % p; d1, d2 = np.where(s1 > p / 2, s1 - p, s1) / 1.414, np.where(s2 > p / 2, s2 - p, s2) / 1.414
    v1, m1 = shadewire(d1, r); v2, m2 = shadewire(d2, r); over = (np.floor((X + Y) / p + .5) + np.floor((X - Y) / p + .5)) % 2 < 1; L = [(np.where(over, v1 * .8, v2 * .8), np.where(over, m1, m2)), (np.where(over, v2, v1), np.where(over, m2, m1))]
    rust = ss(.6, 2.2, fbm(901, 2, 30, .8, h, N)); rail = lambda y, rr: shadewire(Y - y, rr, .05); v, m = rail(6, 5.2); L.append((v, m)); v, m = rail(250, 3.0); L.append((v, m)); v, m = rail(128, 1.3); L.append((v * .9, m))
    for x in np.arange(8, 512, 32.0):                                                                    # ties round the top rail
        v, m = shadewire(X - x - (Y - 8) * .25, 1.3); L.append((v, m * (Y < 13)))
    b = fin(h, L); b[..., :3] = mix(b[..., :3], b[..., :3] * np.array([1.05, .62, .38]), rust[..., None] * .30); A.a[0:h] = b; A.alias('chainlink', 0, 0, N, h - 1, tileU=True, metres=[5, 2.5])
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
    n = bulge(A.a, 0, 2.2); spangle = .06 * fbm(903, 20, 200, .2); return dict(tex=bleed(A.a, .1), alb=np.full((N, N, 4), .5), nrm=np.dstack([n * .5 + .5, sat(.42 + spangle), np.ones((N, N))]), relief=0.0), A.rects
