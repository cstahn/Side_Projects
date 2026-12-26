"""The far shore as two strips seen from the middle of the map (used by src/world/horizon.ts, packed into sky.bin by build.py). Everything is made here, no outside picture.

  land   mountains 2.4 to 16 km away, worn by water, 240 degrees round the north       r distance  g slope left/right  b slope up  a cover
  city   the towns across the bay with hills behind, 160 degrees round the south-west   r distance  g slope left/right  b windows and lamps  a cover

Each strip: 4096 dots round, 256 dots high = -12 .. 300 m on a wall 2300 m away. Distance is stored as km / 16, square root."""
import numpy as np
W, H, Y0, Y1, R = 4096, 256, -12., 300., 2300.
LAND = (-70., 240.); CITY = (110., 160.)     # middle and width in degrees, angle = atan2(z, x): 0 = east, 90 = south
SS = 2; EYE = 8.


def _hash(i, j, s): n = (i.astype(np.int64) * 374761393 + j.astype(np.int64) * 668265263 + s * 2147483647) & 0xffffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff; return ((n ^ (n >> 16)) & 0xffffff) / 0xffffff


def noised(x, y, s=0):
    """Smooth noise -1..1 with its slopes."""
    i, j = np.floor(x), np.floor(y); u, v = x - i, y - j; du, dv = 30 * u * u * (u * (u - 2) + 1), 30 * v * v * (v * (v - 2) + 1); u, v = u ** 3 * (u * (u * 6 - 15) + 10), v ** 3 * (v * (v * 6 - 15) + 10); a, b, c, d = _hash(i, j, s), _hash(i + 1, j, s), _hash(i, j + 1, s), _hash(i + 1, j + 1, s)
    k1, k2, k4 = b - a, c - a, a - b - c + d; return 2 * (a + k1 * u + k2 * v + k4 * u * v) - 1, 2 * du * (k1 + k4 * v), 2 * dv * (k2 + k4 * u)


def worn(x, y, octaves=11, s=0, sharp=.9):
    """Hills with valleys: fine detail only where it is not steep yet (the slopes smooth themselves), so ridges stay clean and gullies run down."""
    f = np.zeros_like(x); dx = np.zeros_like(x); dy = np.zeros_like(x); a = 1.; c, q = .8, .6
    for o in range(octaves): n, nx, ny = noised(x, y, s + o); dx += nx * sharp; dy += ny * sharp; f += a * n / (1 + dx * dx + dy * dy); a *= .5; x, y = 2 * (c * x - q * y), 2 * (q * x + c * y); dx, dy = c * dx - q * dy, q * dx + c * dy
    return f


def strip(mid, width, height, rmax=16000., steps=420):
    """Looks round from the middle: for every dot the first piece of land that is high enough."""
    w, h = W * SS, H * SS; ang = np.radians(mid + ((np.arange(w) + .5) / w - .5) * width); r = 2350 * (rmax / 2350) ** ((np.arange(steps) / (steps - 1)) ** 1.0); ca, sa = np.cos(ang), np.sin(ang)
    Z = np.empty((steps, w), np.float32)
    for i in range(steps): Z[i] = height(r[i] * ca, r[i] * sa, ang, r[i])
    dr = np.gradient(Z, axis=0) / np.gradient(r)[:, None]; da = np.gradient(Z, axis=1) / (r[:, None] * np.radians(width) / w); n = 1 / np.sqrt(1 + dr * dr + da * da); nx = -da * n; ny = n
    Y = EYE + (Z - EYE - (r[:, None] ** 2) / (2 * 7.4e6)) * R / r[:, None]; top = np.maximum.accumulate(Y, 0); ys = Y0 + (np.arange(h) + .5) / h * (Y1 - Y0); D = np.zeros((h, w), np.float32); X = np.full((h, w), .5, np.float32); U = np.full((h, w), .5, np.float32); A = np.zeros((h, w), np.float32); col = np.arange(w)
    for k, y in enumerate(ys): i = (top < y).sum(0); ok = i < steps; j = np.minimum(i, steps - 1); D[k] = np.where(ok, r[j], rmax); X[k] = np.where(ok, nx[j, col], 0); U[k] = np.where(ok, ny[j, col], 1); A[k] = ok
    return D, X, U, A


def land():
    turn = lambda a, b, d: np.clip((d - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((d - a) / (b - a), 0, 1))
    def height(x, z, ang, r):
        g = np.degrees(ang); shore = turn(-188, -150, g) * (1 - turn(8, 46, g)); t = np.clip((r - 2350) / 1500, 0, 1); far = np.clip((r - 2600) / 7000, 0, 1); big = worn(x / 3900 + 11.3, z / 3900 + 4.7, 12, 3, .78); mid = worn(x / 1500 + 3.1, z / 1500 + 9.2, 9, 40, .8)
        m = np.clip(.50 + .72 * big, 0, 1.6) ** 1.35; return shore * (4 + 26 * t + (70 * t + 830 * far ** 1.1) * m + (34 * t + 60 * far) * np.clip(.4 + mid, 0, 1.6)) - 14 * (1 - shore)
    return strip(*LAND, height)


def city(seed=7):
    G = np.random.default_rng(seed); g0 = CITY[0] - CITY[1] / 2
    def height(x, z, ang, r): g = np.degrees(ang); s = np.clip((g - 34) / 26, 0, 1); far = np.clip((r - 4200) / 5000, 0, 1); return np.where(r < 4300, 1.5, 0) + s * far * (70 + 210 * np.clip(.5 + .7 * worn(x / 3000 + 7.7, z / 3000 + 1.2, 9, 90), 0, 2)) - 10 * (1 - s) * (r > 4300)
    D, X, U, A = strip(*CITY, height, rmax=15000, steps=260); h, w = A.shape; L = np.zeros((h, w), np.float32); S = np.zeros((h, w), np.float32) + .5
    dens = lambda g: np.clip(.10 + 1.0 * np.exp(-((g - 96) / 13) ** 2) + .55 * np.exp(-((g - 131) / 9) ** 2) + .45 * np.exp(-((g - 66) / 7) ** 2) + .25 * np.exp(-((g - 160) / 12) ** 2), 0, 1); boxes = []
    for _ in range(2600):
        g = G.uniform(40, 186); p = dens(g); r = G.uniform(2420, 4100); tall = 8 + 14 * G.random()
        if G.random() < p * .55: tall = 24 + 60 * G.random() * p + 190 * p ** 1.6 * G.random() ** 3.2
        elif G.random() > .55 + p: continue
        boxes.append((r, g, tall, G.uniform(14, 26) if tall > 60 else G.uniform(10, 38)))
    boxes.sort(key=lambda b: -b[0]); px = lambda g: (g - g0) / CITY[1] * w; mpp = np.radians(CITY[1]) * R / w; vpp = (Y1 - Y0) / h
    def face(x0, x1, y0, y1, r, nx, alb, on, warm):
        a, b = int(round(x0)), int(round(x1)); c, d = int(max(0, (y0 - Y0) / vpp)), int(min(h, (y1 - Y0) / vpp)); a, b = max(a, 0), min(b, w)
        if b <= a or d <= c: return
        D[c:d, a:b] = r; X[c:d, a:b] = nx; U[c:d, a:b] = 0; A[c:d, a:b] = 1; S[c:d, a:b] = alb; L[c:d, a:b] = 0
        if on <= 0: return
        k = R / r; fl, cw = max(2., 3.9 * k / vpp), max(2., 3.6 * k / mpp); ny, nc = int((d - c) / fl), int((b - a) / cw)
        if ny < 1 or nc < 1: return
        rows = G.random(ny) ** .7 * 1.5; lit = (G.random((ny, nc)) < on * rows[:, None]) * (.25 + .75 * G.random((ny, nc)) ** 2); band = G.random(ny) < .05 * (y1 - y0 > 40); lit[band] = .8
        for i in range(ny):
            q = c + int((i + .35) * fl)
            for j in np.nonzero(lit[i])[0]: e = a + int((j + .3) * cw); L[q:q + 2, e:e + max(1, int(cw * .55))] = lit[i, j] * warm
    for r, g, tall, wide in boxes:
        k = R / r; base = EYE + (0 - EYE) * k; x0 = px(g); front = wide * k / mpp; side = front * G.uniform(.15, .55) * (1 if g < 110 else -1); alb = G.uniform(.25, .8); on = G.uniform(.10, .42) if tall > 24 else G.uniform(.05, .25); up = lambda y: EYE + (y - EYE) * k; parts = [(1., 1.)]
        if tall > 110 and G.random() < .7: parts = [(1., .62), (.78, .86), (.5, 1.)]
        elif tall > 70 and G.random() < .5: parts = [(1., .8), (.66, 1.)]
        last = 0.
        for ws, hs in parts:
            m = x0 + front * (1 - ws) / 2; y0, y1 = (base if last == 0 else up(tall * last)), up(tall * hs); f = front * ws; sd = side * ws; warm = G.uniform(.7, 1.)
            face(m, m + f, y0, y1, r, 0, alb, on, warm); (face(m + f, m + f + sd, y0, y1, r, .9, alb, on * .8, warm) if sd > 0 else face(m + sd, m, y0, y1, r, -.9, alb, on * .8, warm)); last = hs
        if tall > 130 and G.random() < .5: m = x0 + front / 2; face(m - .8, m + .9, up(tall), up(tall * 1.16), r, 0, .4, 0, 1)
    # lamps along the shore and the streets that climb behind it
    for _ in range(520): g = G.uniform(38, 188); q = int((G.uniform(1.5, 9) ** 1.0 - Y0) / vpp); e = int(px(g)); L[q:q + 2, e:e + 2] = G.uniform(.5, 1.)
    hill = (D > 4300) & (A > 0); dots = (G.random((h // 3 + 1, w // 3 + 1)) < .05).repeat(3, 0).repeat(3, 1)[:h, :w]; one = np.zeros_like(dots); one[::3, ::3] = dots[::3, ::3]; ys = Y0 + (np.arange(h) + .5) * vpp; near = np.clip(1 - (ys - 6) / 42, 0, 1)[:, None]; L = np.maximum(L, one * hill * near * .55 * dens(g0 + np.arange(w) / w * CITY[1])[None])
    return D, X, L, A, S


def down(a): h, w = a.shape; return a.reshape(h // SS, SS, w // SS, SS).mean((1, 3))


def planes():
    """name -> picture 0..1, first row = top, land above city."""
    D, X, U, A = land(); D2, X2, L, A2, S = city(); wa = lambda v, a: down(v * a) / np.maximum(down(a), 1e-3) ; km = lambda d: np.sqrt(np.clip(d / 16000, 0, 1)); out = []
    grow = lambda v, a: v * np.clip(a * 50, 0, 1) + (1 - np.clip(a * 50, 0, 1)) * v.mean()
    a1, a2 = down(A), down(A2); st = lambda t, c: np.concatenate([t[::-1], c[::-1]], 0)
    return dict(farD=st(np.where(a1 > .02, wa(km(D), A), .9), np.where(a2 > .02, wa(km(D2), A2), .9)), farX=st(np.where(a1 > .02, wa(X, A), 0) * .5 + .5, np.where(a2 > .02, wa(X2 * .8 + (S - .5) * .24, A2), 0) * .5 + .5), farB=st(np.where(a1 > .02, wa(U, A), 1), np.clip(down(L) * 1.6, 0, 1)), farA=st(a1, a2))


if __name__ == '__main__':
    import sys, time; from PIL import Image; t = time.time(); P = planes(); print(time.time() - t, 's'); o = np.concatenate([P[k] for k in ('farD', 'farX', 'farB', 'farA')], 0); Image.fromarray((np.clip(o, 0, 1) * 255).astype(np.uint8)).save(sys.argv[1])
