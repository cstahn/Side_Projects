"""Ground, wall and metal layers: tileable masks made from CC0 photo grain plus drawn structure."""
from wltex import *

def rrect(u, v, x0, y0, x1, y1, rad):
    """signed distance to a rounded box, inside negative"""
    cx, cy, hx, hy = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2 - rad, (y1 - y0) / 2 - rad
    qx, qy = np.abs(u - cx) - hx, np.abs(v - cy) - hy
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - rad

def bond(cols, rows, shift, jx, jy, rad, seed, h=N, w=None, wob=0.6, jitter=0.0):
    """Running bond. Returns d (signed px distance to brick edge, inside > 0), per-brick random (3 values), local (lx, ly) 0..1"""
    w = w or h; u, y = grid(h, w); x, yy = u * w, y * h
    x = x + fbm(seed + 50, 4, 60, .8, h, w) * wob; yy = yy + fbm(seed + 51, 4, 60, .8, h, w) * wob
    ch, cw = h / rows, w / cols; r = np.floor(yy / ch).astype(int) % rows; xs = x + (r % 2) * shift * cw
    c = np.floor(xs / cw).astype(int) % cols; lx, ly = (xs / cw) % 1, (yy / ch) % 1
    R = np.random.default_rng(seed).random((rows, cols, 5)); q = R[r, c]
    inx = jx + jitter * cw * q[..., 3]; iny = jy + jitter * ch * q[..., 4]
    d = -rrect(lx * cw, ly * ch, inx, iny, cw - inx, ch - iny, rad); return d, q, (lx, ly)

def asphalt():
    r = np.random.default_rng(11); u, y = grid()
    g = grain('ac_Asphalt031', hp=10) * .55 + grain('ph_asphalt_02', hp=14, scale=2) * .45
    R = .5 + g * .086 + fbm(1, 1, 7, .8) * .024
    stones = ss(1.55, 2.6, norm(white(3) - blur(white(3), 1.2))); R += stones * .15
    # a utility-cut patch with its own tone and a sealed seam
    G = np.zeros((N, N)); seam = np.zeros((N, N)); A0 = np.zeros((N, N))
    for x0, y0, x1, y1, t in ((292, 338, 470, 440, -.035),):
        xx, yy = u * N + fbm(5, 3, 40, 1) * .8, y * N + fbm(6, 3, 40, 1) * .8
        d = rrect(xx, yy, x0, y0, x1, y1, 3); ins = ss(.7, -.7, d)
        R = mix(R, .5 + t + g * .05, ins); G = np.maximum(G, ins * .22); seam = np.maximum(seam, ss(2.0, .7, np.abs(d)) * ss(-.6, .3, fbm(7, 2, 20, 1)))
    # tar snakes, glossy, following old cracks
    L = []
    for s, a, n, w in (((84, 16), 1.52, 62, 3.6), ((210, 226), .10, 40, 3.2), ((402, 180), 1.7, 24, 2.8)):     # one long, one across, one short branch
        p = wander(r, s, a, n, 7, .05); L.append((p, w, 1.0)); k = p[n * 2 // 3]; L.append((wander(r, k, a + r.choice((-1, 1)) * .8, n // 5, 6, .12), w * .8, 1.0))
    _, tar = strokes(N, N, L); tar = sat(np.maximum(warp(tar, fbm(8, 6, 60, 1) * .8, fbm(9, 6, 60, 1) * .8), seam * .38))
    ck = cracks(21, 11, 2.0, wob=9) * ss(-.4, .5, fbm(22, 1, 6, 1)); ck2 = cracks(24, 90, 1.7, wob=4) * ss(.7, 1.4, fbm(25, 1, 5, 1))
    ck = np.maximum(ck, ck2 * .8)
    R = R * (1 - .42 * ck); R = mix(R, .30 + g * .012, tar); G = np.maximum(G, tar)
    # wetness: broad puddles with edges broken up by the stones
    low = equalise(fbm(31, 1, 5, 1.1) + .25 * fbm(32, 4, 16, 1)); A = .06 + .80 * low ** 1.35
    A += -.05 * g * ss(.1, .5, low) + .28 * tar + .16 * ck - .10 * stones
    return pack(tone(sharpen(R, .5)), G, 0, tone(A, .02, .95))

def pavement():
    d, q, (lx, ly) = bond(4, 4, .5, 1.7, 1.7, 2.5, 41, wob=.4); ins = ss(-.6, .8, d); u, y = grid()
    g = grain('ph_brushed_concrete', hp=20) * .5 + grain('ac_Asphalt031', hp=5) * .5
    R = .52 + (q[..., 0] - .5) * .12 + g * .046 + fbm(42, 1, 8, 1) * .02
    bev = ss(5, 1.2, d); side = np.where(np.minimum(ly, 1 - lx) < np.minimum(1 - ly, lx), 1, -1); R += bev * side * .055
    odd = (q[..., 1] > .86).astype(float); R += odd * .07 * ins
    ck = cracks(44, 9, 1.5, wob=5) * (q[..., 2] > .62); r = np.random.default_rng(45)
    _, gum = strokes(N, N, [([p, p + (1.5, .4)], w, 1) for p, w in zip(r.random((46, 2)) * N, r.uniform(2.5, 5.5, 46))])
    chip = ss(.9, 1.5, fbm(46, 20, 90, .5)) * ss(9, 0, d)
    R = R - gum * .10 - ck * .16 - chip * .10; R = mix(.27 + g * .03, R, ins)
    G = sat(mix(.75, .16 * (q[..., 1] < .3) + .35 * ss(.6, 2, fbm(47, 2, 14, 1) + g * .45), ins))
    A = .10 + .42 * equalise(fbm(48, 1, 5, 1.1)) ** 2 - g * .02 + (q[..., 2] - .5) * .08; A = mix(.52, A, ins) + gum * .05
    return pack(tone(sharpen(R, .5)), G, 0, tone(A, 0, .7))

def concrete():
    u, y = grid(); x, yy = u * N, y * N
    g = norm(photo('ac_Concrete034') - blur(photo('ac_Concrete034'), 40)); f = grain('ph_brushed_concrete', hp=6)
    lx, ly = x % 256, yy % 256; d = np.minimum.reduce([lx, 256 - lx, ly, 256 - ly]); pid = (x // 256 + 2 * (yy // 256)).astype(int) % 4
    R = .53 + np.array([.0, .035, -.03, .015])[pid] + g * .038 + f * .016 + np.sin(yy / 256 * 2 * np.pi * 6) * .006
    lift = ss(1.6, .4, np.abs((yy + fbm(61, 2, 20, 1) * .7) % 85.33 - 42)) * .05; R -= lift      # pour lines of the boards
    # streaks run down from joints and tie holes
    st = equalise(fbm(62, 3, 70, .6, stretch=(1, .035))); fall = 1 - ly / 256
    streak = ss(.62, .95, st) * fall ** 1.6 * .9
    holes = np.zeros((N, N)); hl = np.zeros((N, N)); run = np.zeros((N, N))
    for hx in (52, 204):
        for hy in (48, 208):
            dd = np.hypot(lx - hx, ly - hy); holes = np.maximum(holes, ss(6.2, 5.0, dd)); hl = np.maximum(hl, ss(1.6, .2, np.abs(dd - 7)) * np.where(ly > hy, 1, -.6))
            run = np.maximum(run, ss(4.5, .5, np.abs(lx - hx + fbm(63, 2, 12, 1) * 1.2)) * ss(0, 8, ly - hy) * np.exp(-np.maximum(ly - hy, 0) / 34))
    joint = ss(3.0, 1.6, d); R += ss(6, 3.4, d) * np.where(np.minimum(ly, lx) < np.minimum(256 - ly, 256 - lx), .06, -.05)
    ck = cracks(65, 7, 1.3, wob=8) * ss(.3, .8, fbm(66, 1, 5, 1))
    R = R - .10 * streak - .09 * run - .14 * ck + hl * .06; R = mix(R, .20, holes); R = mix(R, .19 + f * .01, joint)
    G = sat(streak * .55 + run * .7 + .22 * ss(.5, 2, fbm(67, 1, 6, 1)) + joint * .5)
    return pack(tone(sharpen(R, .4)), G, 0, tone(.13 + g * .025 + streak * .16 - holes * .1, 0, .5))

def brick():
    d, q, (lx, ly) = bond(8, 24, .5, 1.25, 1.25, 2.2, 71, wob=.55); ins = ss(-.5, .7, d)
    g = grain('ph_brick_wall_10', hp=3) * .5 + grain('ph_rusty_metal_02', hp=5) * .5; f = grain('ac_Asphalt031', hp=3)
    t = (q[..., 0] - .5) * .20; burnt = q[..., 1] > .90; pale = q[..., 2] > .93
    R = .50 + t - burnt * .17 + pale * .12 + g * .040 + fbm(72, 2, 9, 1) * .025
    R += ss(3.2, 1.0, d) * np.where(ly < .5, .085, -.10)                      # lit top edge, shaded foot
    R -= ss(1.2, 2.0, fbm(73, 24, 100, .4)) * .13                            # chips
    mortar = .50 + f * .045 - ss(.0, .5, 1 - np.abs(ly - .0)) * .10; R = mix(mortar, R, ins)
    soot = equalise(fbm(74, 1, 8, 1.2, stretch=(1, .4))); R *= 1 - .16 * ss(.6, 1, soot)
    G = mix(.95, .10 * (q[..., 3] > .8) + .16 * ss(1.0, 2.2, fbm(75, 5, 40, .8)), ins)
    return pack(tone(sharpen(R, .5)), G, 0, tone(.10 + .10 * q[..., 4] * ins + .1 * ss(.7, 1, soot), 0, .4))

def _rust(seed, amount, s=1):
    p = photo('ph_rusty_metal_02', rgb=True); m = norm(p[..., 0] - p[..., 2]); m = np.roll(m, seed * 37 % N, (0, 1))
    return ss(1.35 - amount, 2.0 - amount, m * .8 + fbm(seed, 2, 20, 1) * .8)

def corrugated():
    u, y = grid(); ribs = 24; ph = u * ribs % 1; yy = y * N; sheet = np.floor(u * 3).astype(int) % 3; lx = (u * 3) % 1
    prof = np.cos(2 * np.pi * ph); R = .47 + .15 * np.sin(2 * np.pi * ph + .5) + .055 * prof
    R += ss(.10, .0, np.abs(ph - .22)) * .17 - ss(.16, .0, np.abs(ph - .70)) * .10
    R += np.array([.03, -.035, .01])[sheet] + fbm(81, 2, 50, .8, stretch=(1, .1)) * .018 + grain('ph_rusty_metal_02', hp=4) * .012
    lap = np.maximum(ss(7, 0, yy) * 1.0, 0); edge = ss(3.2, 0, yy); R -= lap * .16; R += ss(1.6, .2, np.abs(yy - (N - 3))) * .12
    seam = ss(.012, .003, lx); R -= seam * .2; R += ss(.010, .0, np.abs(lx - .022)) * .10
    near = np.exp(-yy / 40) + .8 * np.exp(-(N - yy) / 20) + .35 * np.exp(-np.minimum(np.abs(yy - 256), 400) / 18)
    st = equalise(fbm(83, 4, 90, .5, stretch=(1, .04))); rust = np.maximum(_rust(84, .15 + .55 * near), ss(.72, 1, st) * ss(.25, .9, near + .25 * np.exp(-((yy - 256) % N) / 60)))
    rust = sat(rust * (.75 + .25 * prof)); screws = np.zeros((N, N)); hi = np.zeros((N, N))
    for sy in (16, 256, 500):
        for k in range(0, ribs, 3):
            cx = (k + .22) / ribs * N; dd = np.hypot(u * N - cx, yy - sy); screws = np.maximum(screws, ss(3.3, 2.3, dd)); hi = np.maximum(hi, ss(1.5, .3, np.hypot(u * N - cx + .8, yy - sy + .8)))
    R = R * (1 - .12 * rust) + grain('ph_rusty_metal_02', hp=3) * .03 * rust; R = mix(R, .34, screws) + hi * .35
    A = .55 - .42 * rust + .06 * prof - edge * .2
    return pack(tone(sharpen(R, .35)), sat(rust * .95), 0, tone(A, .04, .75))

def rock():
    dp, ao, df = photo('ph_cliff_side', 'disp'), photo('ph_cliff_side', 'ao'), photo('ph_cliff_side')
    c = photo('ph_cliff_side', rgb=True); med = ndi.median_filter(df, 5, mode='wrap')
    h = equalise(blur(dp, 1.0)); lit = norm(ndi.sobel(blur(dp, 1.1), 0, mode='wrap')) * -1
    R = .50 + norm(med - blur(med, 60)) * .075 + lit * .045 + norm(blur(dp, 3) - blur(dp, 40)) * .05
    R *= .55 + .45 * ss(.25, .85, ao / ao.max()); R = R / R.mean() * .5
    step = 9; Rq = np.round(R * step + (norm(df) * .12)) / step; R = mix(R, blur(Rq, .6), .45)           # chunky, painted planes
    u, y = grid(); wv = y * 7 + .10 * fbm(91, 1, 6, 1) + .05 * norm(blur(dp, 1.5) - blur(dp, 24)) + .03 * fbm(92, 8, 60, .7); band = np.random.default_rng(93).random(7)[np.floor(wv).astype(int) % 7]
    warm = norm(blur(c[..., 0] - c[..., 2], 2)); G = sat(.62 * blur((band > .52) * 1.0, .7) * ss(.25, .75, h * .8 + .16 * fbm(94, 2, 30, .8)) + .30 * ss(.3, 1.4, -warm))
    R += (band - .5) * .05; low = 1 - h
    return pack(tone(sharpen(R, .55)), G, 0, tone(.03 + .20 * low ** 3, 0, .3))

def sand():
    u, y = grid(); g = grain('ph_dry_ground_rocks', hp=8); f = grain('ac_Ground080', hp=12)
    wv = (y * 26 + .55 * fbm(101, 1, 7, 1) + .10 * fbm(102, 6, 24, 1)); rip = wv % 1; m = ss(-.3, .9, fbm(103, 1, 5, 1))
    R = .52 + g * .032 + f * .03 + (ss(0, .75, rip) * ss(1, .86, rip) - .55) * .13 * m + fbm(104, 1, 6, 1) * .02
    r = np.random.default_rng(105); peb = np.zeros((N, N)); hi = np.zeros((N, N)); sh = np.zeros((N, N)); X, Y = u * N, y * N
    for px, py, s in zip(r.random(230) * N, r.random(230) * N, r.uniform(1.3, 4.2, 230)):
        dx, dy = (X - px + 256) % N - 256, ((Y - py + 256) % N - 256) * 1.35; dd = np.hypot(dx, dy)
        peb = np.maximum(peb, ss(s + .5, s - .5, dd)); hi = np.maximum(hi, ss(s, 0, np.hypot(dx + s * .4, dy + s * .5))); sh = np.maximum(sh, ss(s * 1.6, s * .6, np.hypot(dx - s * .6, dy - s * .8)))
    R = R * (1 - .28 * sh * (1 - peb)); R = mix(R, .52 + .28 * hi, peb)
    damp = ss(.35, 1.5, fbm(106, 1, 9, .9) + .34 * g + .5 * (rip - .5) * m); ck = cracks(107, 90, 1.6, wob=2.5) * ss(.5, 1.0, -fbm(103, 1, 5, 1)); R -= ck * .15
    return pack(tone(sharpen(R, .45)), sat(damp * .42 * (1 - peb) + peb * .12 + ck * .4), 0, tone(.03 + damp * .22, 0, .3))

def grass():
    r = np.random.default_rng(111); clump = fbm(112, 2, 14, .9); base = sand()
    R0 = .44 + grain('ac_Ground037', hp=8) * .05 + grain('ph_dry_ground_rocks', hp=5) * .03; L = []
    n = 10500; P = r.random((n, 2)) * N; keep = clump[(P[:, 1]).astype(int), P[:, 0].astype(int)] > r.normal(-.45, .45, n); P = P[keep]; P = P[np.argsort(P[:, 1])]
    for px, py in P:
        dens = clump[int(py), int(px)]; ln = r.uniform(5, 11) * (1 + .25 * dens); a = -np.pi / 2 + r.normal(0, .55); bend = r.normal(0, .5); q = [(px, py)]
        for k in range(3): q.append((q[-1][0] + np.cos(a) * ln / 3, q[-1][1] + np.sin(a) * ln / 3)); a += bend * .5
        v = r.uniform(.34, .60) + .05 * dens + (.14 if r.random() < .10 else 0); L.append((q, r.uniform(1.1, 1.9), v))
    # each blade: darker foot, lighter tip
    L2 = []
    for q, w, v in L: L2.append((q[:3], w + .4, v * .62)); L2.append((q[1:], w, v))
    val, m = strokes(N, N, L2, 3); shade = blur(m, 5); R = mix(R0 * (1 - .28 * shade), val, sat(m * 1.15))
    G = sat(m * .95); return pack(tone(sharpen(R, .4)), G, 0, tone(.03 + .05 * (1 - m), 0, .2))

def planks_f(h, w, rows, seed, along=(2, 1), nails=True, gap=1.4, wob=.5, name='ph_dark_wooden_planks'):
    """Horizontal boards. Returns R, paint mask, joint depth, per-board random"""
    r = np.random.default_rng(seed); u, y = grid(h, w); ch = h / rows; yy = y * h + fbm(seed, 2, 12, 1, h, w) * wob; row = np.floor(yy / ch).astype(int) % rows; ly = (yy / ch) % 1 * ch
    off = r.random(rows)[row]; cnt = r.integers(along[0], along[1] + 2, rows)[row]; xx = (u + off) * cnt; col = np.floor(xx).astype(int) % cnt; lx = (xx % 1) * w / cnt
    Q = r.random((rows, 8, 4)); q = Q[row, col]; d = np.minimum.reduce([ly, ch - ly, lx, w / cnt - lx])
    gx = fbm(seed + 1, 2, 200, .35, h, w, stretch=(.045, 1)); roll = (q[..., 0] * w).astype(int); Y, X = np.mgrid[0:h, 0:w]; gr = gx[(Y + (q[..., 1] * 97).astype(int)) % h, (X + roll) % w]
    rings = np.sin((ly / ch * 5 + gr * .8 + 2.2 * fbm(seed + 2, 1, 5, 1, h, w) + q[..., 2] * 9) * 2.4)
    R = .50 + (q[..., 0] - .5) * .17 + norm(gr) * .042 + rings * .020
    knot = np.zeros((h, w))
    for kx, ky in r.random((rows, 2)):
        cy = (np.floor(ky * rows) + .5) * ch; dx, dy = (X - kx * w + w / 2) % w - w / 2, (Y - cy + h / 2) % h - h / 2; e = np.hypot(dx / 1.7, dy); knot = np.maximum(knot, ss(ch * .16, ch * .06, e)); R += .035 * np.sin(e * 1.6) * ss(ch * .42, ch * .1, e)
    R -= knot * .14; R += ss(3.4, 1.5, ly) * .09 - ss(3.4, 1.0, ch - ly) * .09
    if nails:
        e = np.hypot(np.minimum(np.abs(lx - 6), np.abs(w / cnt - lx - 6)), np.minimum(np.abs(ly - ch * .24), np.abs(ly - ch * .76))); R -= ss(2.6, 1.5, e) * .24
    ins = ss(gap - .7, gap + .7, d); return R, ins, q, d, gr

def planks():
    R, ins, q, d, gr = planks_f(N, N, 10, 121); g = grain('ph_dark_wooden_planks', hp=6)
    flake = fbm(122, 4, 60, .7, stretch=(.35, 1)) * .8 + .55 * norm(gr) * .6; paint = (q[..., 3] > .42) * ss(-.25, .10, flake + (q[..., 1] - .15) * 1.4) * ss(1.5, 4, d)
    R = R + g * .018; edge = sat(blur(paint, .8) - paint) * 2; R = R + paint * .03 - edge * .05; R = mix(.13, R, ins)
    return pack(tone(sharpen(R, .45)), sat(paint * .92), 0, tone(.09 + paint * .16 + g * .01, 0, .35))

def roof():
    u, y = grid(); yy, x = y * N, u * N; gv = grain('ac_Gravel022', hp=8); f = grain('ph_tarred_gravel', hp=4)
    n = 5; ch = N / n; wy = yy + fbm(131, 1, 8, 1) * 1.6; ly = wy % ch; row = np.floor(wy / ch).astype(int) % n; t = np.random.default_rng(132).random(n)[row]
    R = .47 + (t - .5) * .08 + f * .035 + white(133) * .05 - .025; grav = ss(-.1, .5, fbm(134, 1, 9, .9) + .25 * gv); R = mix(R, .52 + gv * .115, grav)
    lap = ss(9, 7.4, ly); seam = ss(2.0, .6, np.abs(ly - 8.2)); bead = ss(1.3, .2, np.abs(ly - 6.0)); R = mix(R, .40 + f * .015, lap); R -= seam * .16; R += bead * .06; tar = lap.copy()
    r = np.random.default_rng(135); d = rrect(x + fbm(136, 3, 30, 1), yy + fbm(137, 3, 30, 1), 300, 318, 408, 392, 6); patch = ss(.8, -.8, d); R = mix(R, .36 + f * .02, patch); R += ss(2, .6, np.abs(d)) * .07; grav *= 1 - patch; tar = np.maximum(tar, patch)
    _, sn = strokes(N, N, [(wander(r, (90, 60), 1.2, 26, 6, .2), 5, 1), (wander(r, (420, 130), 2.4, 20, 6, .2), 4.4, 1)]); R = mix(R, .33, sn); grav *= 1 - sn; tar = np.maximum(tar, sn)
    pud = ss(.58, .76, equalise(fbm(138, 1, 6, 1) + .16 * f) + .07 * gv * grav); A = .05 + .12 * tar + .62 * pud; R -= pud * .07
    return pack(tone(sharpen(R, .4)), sat(grav * .85 * (1 - lap)), 0, tone(A, 0, .85))

def tunnel():
    """glazed tiles, 4 m: two stripe bands in G, a chevron reflector strip in B, soot and drips"""
    cols, rows = 16, 32; d, q, (lx, ly) = bond(cols, rows, 0, .85, .85, 1.2, 141, wob=.12); ins = ss(-.35, .5, d); u, y = grid(); row = np.floor(y * rows).astype(int); v = 1 - y
    R = .55 + (q[..., 0] - .5) * .10 + grain('ac_Concrete034', hp=30) * .012; R += ss(2.4, .8, d) * np.where(ly < .5, .09, -.07)
    R += .05 * ss(.75, 0, np.hypot(lx - .3, (ly - .3) * .5))                      # glaze highlight per tile
    band = ((row >= 9) & (row <= 11)) | ((row >= 16) & (row <= 16)); G = np.where(ins > .5, band * 1.0, .0)
    refl = (row >= 13) & (row <= 14); cy = np.abs((y * rows - 14)) ; chev = ((u * 8 - cy * .33) % 1 < .5) & refl; B = chev * ins * .85; R = np.where(refl, np.where(chev, .62, .14), R)
    miss = (q[..., 1] > .986) & ~refl; R = np.where(miss, .30 + grain('ph_brushed_concrete', hp=5) * .05 - ss(3, 0, d) * .1, R); G = np.where(miss, 0, G)
    crz = cracks(143, 40, 1.1, wob=3) * (q[..., 2] > .86); R -= crz * .18
    st = equalise(fbm(144, 3, 90, .55, stretch=(1, .03))); drip = ss(.70, 1, st) * ss(-.8, .8, fbm(145, 1, 4, 1)); soot = ss(.2, 1, equalise(fbm(146, 1, 6, 1.2, stretch=(1, .5))))
    grime = sat(drip * .7 + soot * .35); R = mix(.22 + .03 * soot, R, ins) * (1 - .34 * grime); B = B * (1 - .4 * grime)
    A = mix(.12, .88, ins) * (1 - .5 * grime) * np.where(miss, .15, 1)
    return pack(tone(sharpen(R, .35)), sat(G + .12 * grime * (1 - G)), sat(B), tone(A, .02, .92))

def banded(top, bottom, pad=4):
    """Two 512x256 strips in one layer. Each strip's content is 512 x (256-2*pad) and tiles both ways; the pad is wrapped content so mipmaps do not bleed."""
    out = [np.take(s, np.arange(-pad, s.shape[0] + pad), axis=0, mode='wrap') for s in (top, bottom)]; o = np.concatenate(out, 0); assert o.shape == (N, N, 4), o.shape; return o

def hazard_tread():
    H = 248; u, y = grid(H, N); X, Y = u * N, y * H
    # hazard: 45 degree stripes, 8 per tile so it wraps; painted steel with chips, scrapes and rivets
    st = ((X + Y * (N / 8) * 4 / H) / (N / 8)) % 1; d = np.minimum(np.abs(st - .5), np.minimum(st, 1 - st)); stripe = np.where(st < .5, 1.0, 0.0)
    g = fbm(151, 4, 120, .5, H, N); f = fbm(152, 20, 200, .2, H, N); chip = ss(1.45, 1.75, fbm(153, 6, 80, .6, H, N) + .35 * g)
    R = np.where(stripe > .5, .60, .17) + g * .012; stripe_aa = ss(-.012, .012, np.where(st < .5, d, -d)); R = mix(.17, .60, stripe_aa) + g * .014
    scr = ss(2.1, 2.7, fbm(154, 3, 200, .15, H, N, stretch=(.05, 1))) * .8; wear = np.maximum(chip, scr); R = mix(R, .40 + f * .04, wear); R *= 1 - .22 * ss(.2, 2, fbm(155, 1, 8, 1, H, N))
    e = np.minimum(Y, H - Y); R += ss(4, 2, e) * .08 - ss(1.6, .4, e) * .2; G = (1 - stripe_aa) * (1 - wear) ; A = .42 - .25 * wear + stripe_aa * .05
    hz = pack(tone(sharpen(R, .3)), G, 0, tone(A, .05, .6), (H, N))
    # tread plate: alternating raised lozenges
    cx, cy = N / 16, H / 8; ix, iy = np.floor(X / cx).astype(int), np.floor(Y / cy).astype(int); s = np.where((ix + iy) % 2 == 0, 1, -1); lx, ly = X - (ix + .5) * cx, Y - (iy + .5) * cy
    a, b = (lx + s * ly) * .7071, (lx - s * ly) * .7071; dd = np.hypot(np.maximum(np.abs(a) - 10.5, 0), b * 1.0); hgt = ss(4.6, 1.4, dd); lit = -(np.roll(hgt, -1, 0) - np.roll(hgt, 1, 0)) * .5 - (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)) * .25
    R = .40 + fbm(156, 3, 160, .4, H, N) * .022 + lit * -.85 + hgt * .16; worn = ss(-.4, 1.4, fbm(157, 1, 8, 1, H, N)); R += hgt * worn * .14; rs = ss(1.0, 2.0, fbm(158, 4, 60, .7, H, N)) * (1 - hgt); R -= rs * .05
    tr = pack(tone(sharpen(R, .3)), sat(rs * .8), 0, tone(.38 + .34 * hgt * worn - rs * .3 + .08 * fbm(159, 1, 6, 1, H, N), .05, .85), (H, N))
    return banded(hz, tr)

def boardwalk_cobbles():
    H = 248; X, Y = [a * k for a, k in zip(grid(H, N), (N, H))]
    R, ins, q, d, gr = planks_f(N, H, 16, 161, along=(1, 1), gap=1.5, wob=.3)     # boards run across the walk: draw horizontal, then turn
    R, ins, q3 = R.T, ins.T, q[..., 3].T; f = fbm(162, 8, 160, .3, H, N); salt = ss(.3, 1.6, fbm(163, 1, 10, .8, H, N)); R = R + f * .015 + salt * .05; R = mix(.08, R, ins); sandy = ss(1.0, 1.9, fbm(164, 3, 40, .7, H, N))
    R = mix(R, .60 + f * .03, sandy * .7); wet = equalise(fbm(165, 1, 4, 1.1, H, N))
    bw = pack(tone(sharpen(R, .4)), sat(sandy * .85 + (q3 > .85) * .25 * ins), 0, tone(.12 + .40 * wet ** 2 * (1 - sandy) * ins, 0, .6), (H, N))
    d, q, (lx, ly) = bond(14, 7, .5, 1.5, 1.4, 8.5, 171, H, N, wob=.9, jitter=.05); ins = ss(-.6, 1.2, d); dome = ss(0, 11, d)
    g = fbm(172, 6, 200, .4, H, N); lit = -(ly - .5) * .20 + -(lx - .5) * .07
    R = .44 + (q[..., 0] - .5) * .17 + dome * .10 + lit * ss(12, 2, d) * 1.5 + g * .024; R += ss(.42, 0, np.hypot(lx - .42, (ly - .34) * .8)) * .08; R = mix(.16 + g * .02, R, ins)
    moss = ss(.2, 1.4, fbm(173, 2, 12, 1, H, N)) * (1 - ins); wet = equalise(fbm(174, 1, 4, 1.1, H, N))
    cb = pack(tone(sharpen(R, .4)), sat(moss * .9 + (q[..., 1] > .8) * .4 * ins), 0, tone(mix(.60, .18 + .42 * wet ** 1.5 + dome * .08, ins), 0, .8), (H, N))
    return banded(bw, cb)

LAYERS = dict(asphalt=asphalt, pavement=pavement, concrete=concrete, brick=brick, corrugated=corrugated, rock=rock, sand=sand, grass=grass, planks=planks, roof=roof, tunnel=tunnel, hazard=hazard_tread, boardwalk=boardwalk_cobbles)
