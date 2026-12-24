"""Makes the flip-books of the effects (public/assets/fx/books.bin): real gas, solved in 3D by gas.py, looked at sixteen times and lit from three sides.

   python tools/fx/books.py sim <name> [--n 176] [--out DIR]     one simulation -> DIR/<name>.npz and a preview (minutes; through tools/lock.sh)
   python tools/fx/books.py pack [--out DIR]                     all of them -> public/assets/fx/books.bin and src/fx/books.ts (a table: which cell is what)

   Every page is 1024 x 1024. A cell of a page:
     smoke   R lit from the right, G lit from above, B lit from the left, A how much it covers
     fire    R leans to the right (.5 = neither), G lit from above, B heat (square root), A how much it covers
   Beside each page lies a small one with the way the gas moves until the next cell, so that the game can slide from one to the next instead of cross-fading."""
import sys, os, json, struct, io, numpy as np
from scipy import ndimage as nd
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
A = sys.argv; opt = lambda k, d: A[A.index('--' + k) + 1] if '--' + k in A else d
OUT = opt('out', os.path.join(os.environ.get('TMPDIR', '/tmp'), 'wl_books')); N = int(opt('n', 176)); ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')); MV = .25
glow = lambda T: np.clip(T - .10, 0, 2) ** 2.1 * 1.7

def times(n, last, p): return [round(last * (i / (n - 1)) ** p) for i in range(n)]
def radial(g, x, y, z, r, blob, v, seed, rough=.9, up=0.):
    from gas import noise
    S = g.n[0] / 160; q = v * S * blob * (1 + rough * noise(g.shape, 5, seed, 3)); j = lambda k: .9 * S * blob * noise(g.shape, 9, seed + k, 2); g.U[:] = q * x / r + j(7); g.V[:] = q * y / r + j(8); g.W[:] = q * z / r + up * S * blob + j(9)

# ---- the simulations. Each yields (gas, how to look at it) at the moments it wants to be photographed
def ball(seed, first=8, last=84):
    """Petrol in the air: a ball that blows up, rolls and goes black."""
    from gas import Gas, noise
    g = Gas(N, N, N + N // 4); S = N / 160; x, y, z = g.pos(N / 2, N / 2, N * .52); r = np.sqrt(x * x + y * y + z * z) + 1e-3; r0 = 16.5 * S; blob = np.clip((r0 * (1 + .26 * noise(g.shape, 8, seed, 4)) - r) / (3 * S) + .5, 0, 1).astype(np.float32)
    g.F[:] = blob * (1 + .35 * noise(g.shape, 9, seed + 1, 3)); g.T[:] = blob * .9; g.D[:] = blob * .3; radial(g, x, y, z, r / r0, blob, 1.0, seed + 2, rough=.55, up=.35)
    want = [first + t for t in times(16, last - first, 1.45)]
    for i in range(last + 1):
        while want and want[0] == i: want.pop(0); yield g, dict(thick=.17 / S, fire=.045 / S, glow=glow), i
        g.step(1, lift=.04 * S, curl=.32 - .26 * i / last, rate=.12, heat=1., soot=2.6, grow=.50, cool=.016, black=.06, fade=.010)
        if i % 3 == 0: g.T = nd.gaussian_filter(g.T, .35); g.D = nd.gaussian_filter(g.D, .35)
def mushroom(seed, first=8, last=104):
    """The same on the road: it runs out over the ground, then climbs and turns itself inside out."""
    from gas import Gas, noise
    g = Gas(N, N, N + N // 4, ground=5); S = N / 160; x, y, z = g.pos(N / 2, N / 2, 5 + 13 * S); r = np.sqrt(x * x + y * y + z * z * 1.7) + 1e-3; r0 = 14.5 * S; blob = np.clip((r0 * (1 + .5 * noise(g.shape, 6, seed, 4)) - r) / (3 * S) + .5, 0, 1).astype(np.float32); blob[:5] = 0
    g.F[:] = blob * 1.15 * (1 + .35 * noise(g.shape, 9, seed + 1, 3)); g.T[:] = blob * .9; g.D[:] = blob * .3; radial(g, x, y, z, r / r0, blob, 1.7, seed + 2, up=2.3)
    want = [first + t for t in times(16, last - first, 1.45)]
    for i in range(last + 1):
        while want and want[0] == i: want.pop(0); yield g, dict(thick=.17 / S, fire=.045 / S, glow=glow), i
        g.step(1, lift=.15 * S, curl=.32 - .26 * i / last, rate=.11, heat=1., soot=2.6, grow=.55, cool=.014, black=.055, fade=.008)
        if i % 3 == 0: g.T = nd.gaussian_filter(g.T, .35); g.D = nd.gaussian_filter(g.D, .35)
def puff(seed, first=6, last=96):
    """Tyre smoke, steam, dust: thrown out in a lump, it rolls up, frays and thins out."""
    from gas import Gas, noise
    g = Gas(N, N, N); S = N / 160; x, y, z = g.pos(N / 2, N / 2, N / 2); r = np.sqrt(x * x + y * y + z * z) + 1e-3; r0 = 19 * S; blob = np.clip((r0 * (1 + .5 * noise(g.shape, 7, seed, 3)) - r) / (6 * S) + .5, 0, 1).astype(np.float32)
    g.D[:] = blob * (1 + .4 * noise(g.shape, 8, seed + 1, 3)); g.T[:] = blob * .35; radial(g, x, y, z, r / r0, blob, .5, seed + 2, rough=1.0)
    for k, f in zip((21, 22, 23), (g.U, g.V, g.W)): f += .36 * S * np.clip(1.6 - r / r0 * .8, 0, 1) * noise(g.shape, 6, seed + k, 3)
    want = [first + t for t in times(16, last - first, 1.3)]
    for i in range(last + 1):
        while want and want[0] == i: want.pop(0); yield g, dict(thick=.13 / S, fire=0., glow=lambda T: T * 0), i
        g.step(1, lift=.008 * S, curl=.2, rate=0, cool=.03, black=0, fade=.017, still=.018)
        if i % 2 == 0: g.D = nd.gaussian_filter(g.D, .42) # hot rubber smoke is soft: it has no crisp rim
def flames(seed, warm=70, frames=22, gap=2):
    """A fire that keeps burning on a patch of wreck. The last six pictures melt into the first six, so it goes round."""
    from gas import Gas, noise
    g = Gas(N, N, 2 * N, ground=4); S = N / 160; x, y, z = g.pos(N / 2, N / 2, 4); n3 = [noise((8, N, N), 6, seed + k, 3)[3] for k in range(12)]; foot = np.clip((27 * S - np.sqrt(x[0] ** 2 + y[0] ** 2)) / (10 * S), 0, 1); d = int(5 * S) + 2
    for i in range(warm + frames * gap):
        a = i * .22; k = int(a) % 12; u = a % 1; q = foot * np.clip(.35 + 1.5 * (n3[k] * (1 - u) + n3[(k + 1) % 12] * u), 0, 1.6); g.F[4:4 + d] = np.maximum(g.F[4:4 + d], q); g.T[4:4 + d] = np.maximum(g.T[4:4 + d], q * .75); g.W[4:4 + d] = np.maximum(g.W[4:4 + d], q * 1.3 * S)
        if i >= warm and (i - warm) % gap == 0: yield g, dict(thick=0., fire=.075 / S, glow=glow, thin=True), i
        g.step(1, lift=.20 * S, curl=.24, rate=.12, heat=1., soot=0., grow=.25, cool=.022, black=.05)
SIMS = dict(ballA=lambda: ball(int(opt('seed', 13))), ballB=lambda: mushroom(31), puffA=lambda: puff(int(opt('seed', 23))), flame=lambda: flames(7))

# ---- cutting out and laying side by side
def fill(img, a, s=6):
    """Colours outside of the cloud go on in the colour of its rim: no dark seams when the picture is filtered."""
    w = a + 1e-6; out = img * w; o2 = nd.gaussian_filter(out, s); w2 = nd.gaussian_filter(w, s); k = np.clip(a * 12, 0, 1); far = nd.gaussian_filter(out, s * 5) / (nd.gaussian_filter(w, s * 5) + 1e-9); near = o2 / (w2 + 1e-9); m = np.clip(w2 * 200, 0, 1); return img * k + (near * m + far * (1 - m)) * (1 - k)
def cut(f, cx, cz, hx, hz, w, h):
    Z, X = np.meshgrid(cz + hz * (1 - (np.arange(h) + .5) / h * 2), cx + hx * ((np.arange(w) + .5) / w * 2 - 1), indexing='ij'); return nd.map_coordinates(f, [Z, X], order=3, prefilter=False, mode='constant', cval=0.)
def sim(name):
    import time; t0 = time.time(); raw = []; tall = name == 'flame'
    for g, how, i in SIMS[name]():
        L = g.look(**how); L['i'] = i; raw.append(L); a = L['a']; print(name, i, '%.0fs' % (time.time() - t0), 'T %.2f' % g.T.max(), 'cover %.2f' % a.max(), flush=True)
    H, W = raw[0]['a'].shape
    if tall: tot = np.mean([r['a'] * np.clip(r['heat'], 0, 1) for r in raw], 0); zs = np.flatnonzero((tot > .035).any(1)); top = zs[-1] * 1.12 + 4; h = (top - 4) / 1.94; boxes = [(W / 2, 4 + h * .94, max(h / 2, W * .24), h)] * len(raw)
    else:
        b = []
        for L in raw: m = L['a'] > .02; xs = np.flatnonzero(m.any(0)); zs = np.flatnonzero(m.any(1)); b.append((xs[0], xs[-1] + 1, zs[0], zs[-1] + 1))
        b = np.array(b, float); cx = (b[:, 0] + b[:, 1]) / 2; cz = (b[:, 2] + b[:, 3]) / 2; h = np.maximum(b[:, 1] - b[:, 0], b[:, 3] - b[:, 2]) / 2 * 1.05; sm = lambda v: nd.gaussian_filter1d(v, 1.1, mode='nearest'); h2 = sm(h); h2 *= max(1., (h / h2).max()); h2 = np.maximum(h2, sm((b[:, 3] - 5) / 1.88)) if name == 'ballB' else h2; cz = sm(cz); cz = 5 + h2 * .94 if name == 'ballB' else cz; boxes = list(zip(sm(cx), cz, h2, h2)) # what stands on the road keeps its foot in the same place
    cw, ch = (128, 256) if tall else (256, 256); cells, moves = [], []
    for k, L in enumerate(raw):
        cx, cz, hx, hz = boxes[k]; a = np.clip(cut(L['a'], cx, cz, hx, hz, cw, ch), 0, 1); q = {c: np.clip(cut(fill(L[c], L['a']), cx, cz, hx, hz, cw, ch), 0, None) for c in ('r', 'l', 't', 'd', 'f', 'b', 'heat')}
        yy, xx = np.mgrid[0:ch, 0:cw]; round_ = 1 - np.clip((np.hypot(xx / cw * 2 - 1, yy / ch * 2 - 1) - .74) / .28, 0, 1) if name == 'puffA' else 1; e = np.minimum(np.minimum(xx, cw - 1 - xx), np.minimum(yy, ch - 1 - yy)) if not tall else np.minimum(np.minimum(xx, cw - 1 - xx) * .5, yy * .22); a = a * np.clip(e / 6, 0, 1) * round_; cells.append(dict(a=a, **q))
        n = min(k + 1, len(raw) - 1); dt = raw[n]['i'] - L['i']; X = np.arange(W)[None]; Z = np.arange(H)[:, None]; bx = boxes[n]; u = (X + L['u'] * dt - bx[0]) / (2 * bx[2]) - (X - cx) / (2 * hx); w = -((Z + L['w'] * dt - bx[1]) / (2 * bx[3]) - (Z - cz) / (2 * hz)); w_ = L['a'] + 1e-5
        u, w = [nd.gaussian_filter(m * w_, 2.5) / nd.gaussian_filter(w_, 2.5) for m in (u, w)]; moves.append(np.stack([cut(fill(m, L['a'], 5) + 1, cx, cz, hx, hz, cw // 4, ch // 4) - 1 for m in (u, w)], -1).clip(-MV, MV))
    if tall: # close the ring
        n = 16; over = len(cells) - n; new = []
        for k in range(n):
            if k < over: f = (k + .5) / over; new.append({c: cells[k][c] * f + cells[n + k][c] * (1 - f) for c in cells[k]}); moves[k] = moves[k] * f + moves[n + k] * (1 - f)
            else: new.append(cells[k])
        cells, moves = new, moves[:n]
    size = [round(2 * b[2] / N, 4) for b in boxes][:16]; rise = [round((b[1] - boxes[0][1]) / N, 4) for b in boxes][:16]; os.makedirs(OUT, exist_ok=True)
    np.savez_compressed(f'{OUT}/{name}.npz', size=size, rise=rise, mv=np.stack(moves).astype(np.float32), **{c: np.stack([q[c] for q in cells]).astype(np.float32) for c in cells[0]}); print('size', size, '\nrise', rise); preview(name)

# ---- water: tens of thousands of drops, thrown in strings, each with its own air drag
def water(name, seed=4):
    from gas import C, P
    r = np.random.default_rng(seed); m = 900; per = 110; phi = r.uniform(0, 2 * np.pi, m); lump = 1 + .28 * np.sin(phi * 3 + 1) + .22 * np.sin(phi * 7 + 2) + .15 * np.sin(phi * 13); th = np.radians(r.triangular(28, 66, 88, m)); v = r.gamma(6, .82, m).clip(1.5, 9.5) * lump
    s = np.sort(r.random((m, per)), 1); vv = v[:, None] * (.35 + .65 * s) * (1 + .035 * r.standard_normal((m, per))); ph = phi[:, None] + .035 * r.standard_normal((m, per)) + .10 * np.sin(s * 9 + phi[:, None] * 5); el = th[:, None] + .03 * r.standard_normal((m, per)); D = np.zeros((m * per, 7), np.float32)
    D[:, 0] = (np.cos(ph) * .35).ravel() * r.random(m * per) ** .5; D[:, 3] = (np.cos(ph) * np.cos(el) * vv).ravel(); D[:, 4] = (np.sin(ph) * np.cos(el) * vv).ravel(); D[:, 5] = (np.sin(el) * vv).ravel(); D[:, 6] = (.0042 * (1 - r.random(m * per)) ** -.42).clip(.004, .030)
    k = 60000; M = np.zeros((k, 7), np.float32); a = r.uniform(0, 2 * np.pi, k); q = r.gamma(3, .9, k); M[:, 0] = np.cos(a) * r.random(k) * .5; M[:, 3] = np.cos(a) * q * .8; M[:, 5] = q * r.random(k) * 1.6; M[:, 6] = .0028; D = np.ascontiguousarray(np.concatenate([D, M])); F = __import__('ctypes').c_float
    want = [.06, .12, .20, .30, .42, .56, .72, .92]; t = 0.; cells = []; half = 2.7; w = 256; ss = 2; W = w * ss
    for x in want:
        while t < x - 1e-6: C.drops(P(D), len(D), F(.005), F(1.1), F(9.8), F(0), 0); t += .005
        im = np.zeros((W, W), np.float32); L = D[D[:, 2] > -.02]; C.splat(P(np.ascontiguousarray(L)), len(L), P(im), W, W, F(W / 2), F(W * .97), F(W / 2 / half), F(.012)); soft = nd.gaussian_filter(im, 5); a = 1 - np.exp(-im * .75 - soft * .35 - nd.gaussian_filter(im, 14) * .30)
        cum = lambda f, ax: np.cumsum(f, ax); right = np.exp(-.010 * cum(soft[:, ::-1], 1)[:, ::-1]); left = np.exp(-.010 * cum(soft, 1)); top = np.exp(-.008 * cum(soft, 0)); grain = np.clip(.72 + .5 * (im - soft) / (soft + .3), .35, 1.25)
        down = lambda f: f.reshape(w, ss, w, ss).mean((1, 3)); yy, xx = np.mgrid[0:w, 0:w]; e = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, w - 1 - yy)); cells.append(dict(a=down(a) * np.clip(e / 5, 0, 1), r=down((.3 + .7 * right) * grain).clip(0, 1), l=down((.3 + .7 * left) * grain).clip(0, 1), t=down((.35 + .65 * top) * grain).clip(0, 1), heat=np.zeros((w, w)), f=np.ones((w, w)) * .8, d=np.ones((w, w)) * .4, b=np.ones((w, w)) * .6))
    os.makedirs(OUT, exist_ok=True); np.savez_compressed(f'{OUT}/{name}.npz', size=[1] * 8, rise=[0] * 8, mv=np.zeros((8, 64, 64, 2), np.float32), **{c: np.stack([q[c] for q in cells]).astype(np.float32) for c in cells[0]}); preview(name)

# ---- how the shapes move from one picture to the next (the gas itself is faster than what one sees of it)
def flow(A, B, u0):
    """Pictures A and B, [channel, y, x], and a first guess. Returns the way (x, y in dots) that carries A into B: small windows, from coarse to fine."""
    H, W = A.shape[1:]; Y, X = np.mgrid[0:H, 0:W].astype(np.float32); u = u0.copy()
    for s in (14, 9, 6, 4):
        a = np.stack([nd.gaussian_filter(c, s * .30) for c in A]); b = np.stack([nd.gaussian_filter(c, s * .30) for c in B]); gx = np.gradient(b, axis=2); gy = np.gradient(b, axis=1)
        for _ in range(5): # b(x + u) = a(x)
            P = [Y + u[1], X + u[0]]; w = lambda f: nd.map_coordinates(f, P, order=1, mode='nearest'); bx, by, d = [np.stack([w(c) for c in f]) for f in (gx, gy, b)]; d = a - d; win = lambda f: nd.gaussian_filter(f.sum(0), s)
            xx, yy, xy, dx, dy = win(bx * bx), win(by * by), win(bx * by), win(bx * d), win(by * d); lam = 2e-5 + .02 * (xx + yy); xx += lam; yy += lam; q = 1 / (xx * yy - xy * xy); du = np.stack([(yy * dx - xy * dy) * q, (xx * dy - xy * dx) * q]); u += np.clip(du, -s, s)
        u = np.stack([nd.gaussian_filter(c, s * .5) for c in u])
    return u
def moves(d, ring=False):
    """All ways of a book, in cells. The gas gives the first guess, the pictures the last word; whatever does not help is left out."""
    A = np.stack([d['a'], d['a'] * np.sqrt(np.clip(d['heat'], 0, 2)), d['a'] * d['t'] * .8, d['a'] * d['r'] * .5], 1).astype(np.float32); n, _, H, W = A.shape; out = np.zeros((n, H // 4, W // 4, 2), np.float32); Y, X = np.mgrid[0:H, 0:W].astype(np.float32); e0 = e1 = 0
    for i in range(n if ring else n - 1):
        B = A[(i + 1) % n]; g = nd.zoom(d['mv'][i], (4, 4, 1), order=1); guess = np.stack([g[..., 0] * W, g[..., 1] * H]).astype(np.float32) * .5; err = lambda u: np.mean([np.abs(nd.map_coordinates(B[c], [Y + u[1], X + u[0]], order=1, mode='nearest') - A[i][c]).mean() for c in range(4)])
        u = min([flow(A[i], B, guess), flow(A[i], B, guess * 0), guess, guess * 0], key=err); e0 += err(guess * 0); e1 += err(u); m = nd.uniform_filter(u, (1, 4, 4))[:, 2::4, 2::4]; out[i] = np.stack([m[0] / W, m[1] / H], -1)
    print('ways: a plain cross-fade is off by %.4f, sliding by %.4f, longest way %.3f' % (e0 / n, e1 / n, np.abs(out).max())); return out.clip(-MV, MV)

# ---- everything into one file
def pack():
    """Pages: 0 puffA, 1 ballA, 2 ballB, 3 flame (top half, 8 x 2 cells of 128 x 256) and splash (bottom half, 4 x 2 cells of 256)."""
    page = np.zeros((4, 1024, 1024, 4), np.float32); mv = np.zeros((4, 256, 256, 2), np.float32); g = lambda n: np.load(f'{OUT}/{n}.npz'); smoke = lambda d: np.stack([d['r'], d['t'], d['l'], d['a']], -1); burn = lambda d: np.stack([.5 + (d['r'] - d['l']) * .5, d['t'], np.sqrt(np.clip(d['heat'], 0, 1.6) / 1.6), d['a']], -1)
    for p, (n, f) in enumerate((('puffA', smoke), ('ballA', burn), ('ballB', burn))):
        d = g(n); q = f(d); m = moves(d)
        for i in range(16): y, x = divmod(i, 4); page[p, y * 256:y * 256 + 256, x * 256:x * 256 + 256] = q[i]; mv[p, y * 64:y * 64 + 64, x * 64:x * 64 + 64] = m[i]
    d = g('flame'); q = burn(d); fm = moves(d)
    for i in range(16): y, x = divmod(i, 8); page[3, y * 256:y * 256 + 256, x * 128:x * 128 + 128] = q[i]; mv[3, y * 64:y * 64 + 64, x * 32:x * 32 + 32] = fm[i]
    d = g('splash'); q = smoke(d); wm = moves(dict(d))
    for i in range(8): y, x = divmod(i, 4); page[3, 512 + y * 256:768 + y * 256, x * 256:x * 256 + 256] = q[i]; mv[3, 128 + y * 64:192 + y * 64, x * 64:x * 64 + 64] = wm[i]
    body = b''; planes = []
    def put(im, quality):
        nonlocal body; b = io.BytesIO(); Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype(np.uint8)).save(b, 'WEBP', quality=quality, method=6); at = len(body); body += b.getvalue() + b'\0' * (-b.tell() % 4); return [at, b.tell()]
    for p in range(4): planes.append([put(page[p, ..., c], (82, 82, 86, 90)[c]) for c in range(4)] + [put(mv[p, ..., c] / MV * .5 + .5, 92) for c in range(2)])
    head = json.dumps(dict(size=1024, move=256, reach=MV, pages=planes)).encode(); head += b' ' * (-len(head) % 4); os.makedirs(ROOT + '/public/assets/fx', exist_ok=True); open(ROOT + '/public/assets/fx/books.bin', 'wb').write(b'WLFX' + struct.pack('<I', len(head)) + head + body); print('books.bin', round((8 + len(head) + len(body)) / 1024), 'KB')
    os.makedirs(OUT, exist_ok=True); Image.fromarray((np.clip(np.hstack(list(page[..., :3] * page[..., 3:])), 0, 1) * 255).astype(np.uint8)).resize((2048, 512)).save(OUT + '/pages.png')

# ---- a quick look, with the colours of the game's shader
def fire(h): h = np.maximum(h, 0)[..., None]; return np.concatenate([5.2 * h ** 1.15, 1.75 * h ** 1.95, .55 * h ** 3.1], -1)
def tone(c): c = c / (1 + c * .55) * 1.5; return (np.clip(c, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)
def preview(name):
    d = np.load(f'{OUT}/{name}.npz'); rows = []
    for sun, amb, bg in ((np.array([1.9, 1.8, 1.6]), .5, (.30, .33, .36)), (np.array([.10, .07, .05]), .02, (.02, .02, .025))):
        im = []
        for i in range(len(d['a'])):
            a = d['a'][i][..., None]; L = (d['r'][i] * .45 + d['t'][i] * .5 + d['f'][i] * .1)[..., None] * sun + (d['t'][i] * .6 + d['f'][i] * .4)[..., None] * amb; alb = .75 if name[0] in 'ps' else .07; im.append(tone((alb * L + fire(d['heat'][i])) * a + np.array(bg) * (1 - a)))
        rows.append(np.vstack([np.hstack(im[:8]), np.hstack(im[8:])]) if len(im) > 8 else np.hstack(im))
    Image.fromarray(np.vstack(rows)).save(f'{OUT}/{name}.png')
if __name__ == '__main__' and A[1] == 'sim': water(A[2]) if A[2] == 'splash' else sim(A[2])
if __name__ == '__main__' and A[1] == 'pack': pack()
if __name__ == '__main__' and A[1] == 'preview': preview(A[2])
