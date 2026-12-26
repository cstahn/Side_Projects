"""Toolbox for real materials: reads scans at their true size, spreads them over a tile without visible repeats, combines them with drawn structure,
and writes the twelve channels of a layer.

A material is a Mat: square float arrays, rows top to bottom, edges wrap round.
  col [.,.,3] linear reflectance     sl [.,.,2] slope of the surface (rise per metre along u to the right and v up)     h height in metres, about 0 in the middle
  ro roughness 0..1     ao shade in cracks, 1 = open     g amount of the second colour     b glow     a gloss 0..1 (uTex)
"""
import numpy as np
from scipy.special import ndtr, ndtri
from wltex import *
import scans

WORK = 1024                                            # drawn at twice the final size
def lin(s): s = np.asarray(s, float); return np.where(s <= .04045, s / 12.92, ((s + .055) / 1.055) ** 2.4)
def srgb(l): l = np.clip(l, 0, None); return np.where(l < .0031308, l * 12.92, 1.055 * np.maximum(l, 1e-9) ** (1 / 2.4) - .055)
def lum(c): return c @ (.2126, .7152, .0722)
def resample(a, w, h):
    """to w x h pixels; when it gets smaller the edges stay seamless because the picture is continued on all sides first"""
    if a.shape[1] == w and a.shape[0] == h: return a
    if a.ndim == 3: return np.stack([resample(a[..., i], w, h) for i in range(a.shape[2])], -1)
    H, W = a.shape; p = 16; py = max(4, round(H * p / h)); px = max(4, round(W * p / w)); q = np.pad(a, ((py, py), (px, px)), 'wrap').astype(np.float32)
    im = Image.fromarray(q, 'F').resize((round(w * q.shape[1] / W), round(h * q.shape[0] / H)), Image.LANCZOS if w >= W * .5 else Image.BOX); b = np.asarray(im, float); oy, ox = round((b.shape[0] - h) / 2), round((b.shape[1] - w) / 2)
    return b[oy:oy + h, ox:ox + w]

class Mat:
    """S = pixels, or (rows, columns); m = metres across. Pixels are always square in the world; finish() squeezes the picture into its layer"""
    def __init__(s, S=WORK, m=1.0, col=.5, ro=.7):
        q = s.shape = (S, S) if np.isscalar(S) else tuple(S); s.S, s.m = q[1], m; s.col = np.ones((*q, 3)) * np.asarray(col, float); s.sl = np.zeros((*q, 2)); s.h = np.zeros(q); s.ro = np.full(q, float(ro)); s.ao = np.ones(q); s.g = np.zeros(q); s.b = np.zeros(q); s.a = np.full(q, .1)
    @property
    def ppm(s): return s.S / s.m
    def xy(s):
        """metres from the left edge and from the foot"""
        u, y = grid(*s.shape); return u * s.m, (1 - y) * s.m * s.shape[0] / s.shape[1]
    def relief(s, h, k=1.0, ao=0.0):
        """add drawn height (metres); its slope follows exactly"""
        h = np.asarray(h, float); s.h = s.h + h * k; s.sl = s.sl + slope(h * k, s.ppm)
        if ao: s.ao = s.ao * cavity(h * k, s.ppm, ao)
        return s
    def fold(s, o, w):
        """lay o over this one where w = 1"""
        w = np.asarray(w, float); v = w[..., None]
        for k in ('col', 'sl'): setattr(s, k, mix(getattr(s, k), getattr(o, k), v))
        for k in ('h', 'ro', 'ao', 'g', 'b', 'a'): setattr(s, k, mix(getattr(s, k), getattr(o, k), w))
        return s
def slope(h, ppm): return np.stack([(np.roll(h, -1, 1) - np.roll(h, 1, 1)) * ppm / 2, (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * ppm / 2], -1)
def cavity(h, ppm, k=1.0, r=(.004, .012, .04)):
    """1 on open ground, darker the deeper a place lies below what is round it; r in metres"""
    o = 1.0
    for q in r:
        s = q * ppm
        if s > .3: o = o * (1 - .33 * k * sat((blur(h, s) - h) / (q * .5)))
    return o

# ------------------------------------------------------------------ scans
_c = {}
def scan(name, ppm, rot=0):
    """a scan at ppm pixels per metre: dict of col (linear), sl, h (0..1), ro, ao"""
    k = (name, round(ppm, 2), rot)
    if k in _c: return _c[k]
    scans.need([name]); m = scans.SCANS[name][0]; c = scans.raw(name, 'col'); H, W = c.shape[:2]; w, h = max(8, round(m * ppm)), max(8, round(m * ppm * H / W)); get = lambda q, d: d if (z := scans.raw(name, q)) is None else z
    gray = lambda z: z if z.ndim == 2 else z[..., 0]
    n = get('nrm', np.dstack([np.full((H, W), .5), np.full((H, W), .5), np.ones((H, W))])) * 2 - 1; sl = np.clip(-n[..., :2] / np.maximum(n[..., 2:], .25), -2, 2)
    o = dict(col=resample(lin(c), w, h), sl=resample(sl, w, h), h=resample(gray(get('hgt', np.full((H, W), .5))), w, h), ro=resample(gray(get('rgh', np.full((H, W), .8))), w, h), ao=resample(gray(get('ao', np.ones((H, W)))), w, h))
    if rot:
        for q in o: o[q] = np.rot90(o[q], rot).copy()
        s = o['sl']
        for _ in range(rot % 4): s = np.stack([-s[..., 1], s[..., 0]], -1)
        o['sl'] = s
    _c[k] = o; return o
KEYS = (('col', 3), ('sl', 2), ('h', 1), ('ro', 1), ('ao', 1))
def stack(o): return np.dstack([o[k] if n > 1 else o[k][..., None] for k, n in KEYS])
def unstack(a):
    o, i = {}, 0
    for k, n in KEYS: o[k] = a[..., i:i + n] if n > 1 else a[..., i]; i += n
    return o
def _lattice(S, K, Ky):
    """triangles over the tile: three corner numbers and weights per pixel, wrapping round"""
    u, y = grid(*S); u, y = u * K, y * Ky; i, j = np.floor(u).astype(int), np.floor(y).astype(int); fu, fy = u - i, y - j; up = fu + fy < 1; w0 = np.where(up, 1 - fu - fy, fu + fy - 1); w1 = np.where(up, fu, 1 - fu); w2 = np.where(up, fy, 1 - fy)
    ids = lambda a, b: (a % K) + (b % Ky) * K; return (np.where(up, ids(i, j), ids(i + 1, j + 1)), np.where(up, ids(i + 1, j), ids(i, j + 1)), np.where(up, ids(i, j + 1), ids(i + 1, j))), (w0, w1, w2)
def spread(name, S, m, seed, K=None, mode='gauss', sharp=6, along=None, rot=0, ppm=None, turn=False):
    """fills a tile of m metres (S pixels) with a scan at its true size, no repeats: overlapping patches from random places.
    mode gauss: for even materials (asphalt, sand, plaster); keeps contrast exactly. mode cut: patches meet along narrow edges led by height, for stones and grass.
    along='u': patches may only slide along u by any amount and along v by a little (rock beds, boards)."""
    S = (S, S) if np.isscalar(S) else tuple(S); P = ppm or S[1] / m; o = scan(name, P, rot) if isinstance(name, str) else name; a = stack(o); H, W, C = a.shape; K = K or max(2, round(m / min(H, W) * P * 1.6)); r = np.random.default_rng(seed); Ky = max(2, round(K * S[0] / S[1]))
    ids, ws = _lattice(S, K, Ky); ox = r.integers(0, W, K * Ky); oy = r.integers(0, H, K * Ky); yy, xx = np.mgrid[0:S[0], 0:S[1]]
    if along == 'u': oy = (oy * .0).astype(int)
    if mode == 'gauss':
        L = np.log(np.maximum(a[..., :3], 1e-4)); mu = L.reshape(-1, 3).mean(0); _, V = np.linalg.eigh(np.cov((L - mu).reshape(-1, 3).T)); b = a.copy(); b[..., :3] = (L - mu) @ V; G = np.empty_like(b); lut = []
        q = (np.arange(H * W) + .5) / (H * W); nq = ndtri(q)
        for c in range(C): f = b[..., c].ravel(); od = np.argsort(f, kind='stable'); g = np.empty(H * W); g[od] = nq; G[..., c] = g.reshape(H, W); lut.append(f[od])
        n = np.sqrt(sum(w * w for w in ws)); out = np.zeros((*S, C))
        for i, w in zip(ids, ws): out += G[(yy + oy[i]) % H, (xx + ox[i]) % W] * (w / n)[..., None]
        for c in range(C): out[..., c] = np.interp(ndtr(out[..., c]), q, lut[c])
        out[..., :3] = np.exp(out[..., :3] @ V.T + mu)
    else:
        sm = [a[(yy + oy[i]) % H, (xx + ox[i]) % W] for i in ids]; hh = [x[..., 5] for x in sm]; w = [(t ** 1.2) * np.exp(sharp * (x + 1.6 * t)) for t, x in zip(ws, hh)]; n = sum(w); out = sum(x * (q / n)[..., None] for x, q in zip(sm, w))
    return unstack(out)
def mat(o, S, m, g=0.0, a=.1, depth=.01):
    """a Mat from spread() or scan() pictures; depth = metres between the lowest and highest point of the scan"""
    M = Mat(S, m); M.col, M.sl, M.h, M.ro, M.ao = o['col'].copy(), o['sl'].copy(), (o['h'] - o['h'].mean()) * depth, o['ro'].copy(), o['ao'].copy(); M.g[:] = g; M.a[:] = a; return M

def joints(name, src, src0, off=.5):
    """where the upright joints of each course of a scan really are (bricks are never quite the same length): [course, brick + 1] in shares of the picture"""
    h = scans.raw(name, 'hgt'); h = h if h.ndim == 2 else h[..., 0]; H, W = h.shape; J = np.zeros((src[0], src[1] + 1))
    for i in range(src[0]):
        y0, y1 = (src0[0] + i + .25) / src[0] * H, (src0[0] + i + .75) / src[0] * H; p = blur1(h[np.arange(int(y0), int(y1)) % H].mean(0), 3); p = p - blur1(p, 40)
        for k in range(src[1] + 1): x = (src0[1] + (i % 2) * off + k) / src[1] * W; q = np.arange(int(x - .16 * W / src[1]), int(x + .16 * W / src[1])); J[i, k] = q[(p[q % W] + ((q - x) / W * src[1]) ** 2 * .3 * p.std()).argmin()] / W
    return J
def blur1(p, s): return ndi.gaussian_filter1d(p, s, mode='wrap')
def cells(name, S, m, src, out, seed, off=.5, src0=(0, 0), tone=.0, find=True):
    """walls and paving in a regular bond: every brick of the new tile is a random real brick of the scan, joints included, so nothing repeats.
    src, out = (courses, bricks per course) of the scan and of the tile; off = shift of every other course; src0 = where in the scan (in bricks) a course and a brick begin.
    Returns the pictures, a number per brick, metres to the nearest joint, and a random number per brick"""
    S = (S, S) if np.isscalar(S) else tuple(S); o = scan(name, S[1] / m * (m / out[1]) / (scans.SCANS[name][0] / src[1])); a = stack(o); H, W, C = a.shape; r = np.random.default_rng(seed); u, y = grid(*S); R, K = out; v = y * R; i = np.floor(v).astype(int); fv = v - i; q = u * K - (i % 2) * off; k = np.floor(q).astype(int); fu = q - k; k = k % K
    par = r.integers(0, max(1, src[0] // 2), (R, K)) * 2 + np.arange(R)[:, None] % 2; bx = r.integers(0, src[1], (R, K)); t = np.exp(r.normal(0, tone, (R, K)))
    J = joints(name, src, src0, off) if find else (src0[1] + np.arange(src[0])[:, None] % 2 * off + np.arange(src[1] + 1)[None]) / src[1]; p, c = par[i, k], bx[i, k]
    sy = (src0[0] + p + fv) / src[0] * H - .5; sx = mix(J[p, c], J[p, c + 1], fu) * W - .5; z = np.stack([ndi.map_coordinates(a[..., q], [sy, sx], order=1, mode='grid-wrap') for q in range(C)], -1); z[..., :3] *= t[i, k][..., None]
    e = np.minimum(np.minimum(fu, 1 - fu) * m / K, np.minimum(fv, 1 - fv) * m * S[0] / S[1] / R); return unstack(z), i * K + k, e, r.random(R * K)[i * K + k]
def even(M, s=.12, k=.75, ref=None):
    """takes out slow changes of brightness, wider than s of the tile, so that the eye finds no repeat"""
    L = np.log(np.maximum(lum(M.col), 1e-4)); big = blur(L, s * M.S); M.col = M.col * np.exp(-(big - big.mean()) * k)[..., None]; return M
def level(M, r=.10):
    """takes the slow waves out of a surface: only bumps smaller than r metres stay. A road must not mirror the sky like water"""
    for i in (0, 1): M.sl[..., i] -= blur(M.sl[..., i], r * M.ppm)
    return M
def calm(M, k):
    """contrast of the colour: 0 none, 1 as it is"""
    mu = np.exp(np.log(np.maximum(M.col, 1e-4)).mean((0, 1))); M.col = mu * (np.maximum(M.col, 1e-4) / mu) ** k; return M
def tone_to(M, v):
    """moves the mean reflectance"""
    M.col = M.col * (v / lum(M.col).mean()); return M

# ------------------------------------------------------------------ out
def half(a, S=N): return down(a, a.shape[0] // S) if a.shape[0] == a.shape[1] and a.shape[0] % S == 0 else resample(a, S, S)
def finish(M, S=N, tone=None, crisp=.35, gain=1.0, level=True):
    """dict tex, alb, nrm [S, S, 4]. The photo's light and dark is shared evenly between the tone in tex.r and alb, so either alone still looks right and both multiplied give the photo.
    tone: extra drawn tone, .5 = neutral, goes to tex.r only. level=False: col is already relative to its mean"""
    c = M.col / np.maximum(M.col.mean((0, 1)), 1e-5) if level else M.col; c = half(c, S); L = np.maximum(lum(c), 1e-4)
    if crisp: L2 = np.maximum(L + (L - blur(L, .8)) * crisp, .02); c = c * (L2 / L)[..., None]; L = L2
    c = c / c.mean((0, 1)) if level else c; L = np.maximum(lum(c), .02); r = .5 * np.sqrt(L); alb = .5 * c / np.sqrt(L)[..., None]
    if tone is not None: r = r * half(np.broadcast_to(np.asarray(tone, float), M.shape), S) * 2
    sl = half(M.sl, S) * gain; sq = half(M.sl[..., 0] ** 2 + M.sl[..., 1] ** 2, S) * gain ** 2; var = np.maximum(0, sq - (sl ** 2).sum(-1)); ro = half(M.ro, S); ro = np.sqrt(sat(ro ** 2 + np.minimum(.18, var * .30)))      # bumps too small for the picture still scatter light
    nz = 1 / np.sqrt(1 + (sl ** 2).sum(-1)); n = -sl * nz[..., None]; h = half(M.h, S); lo, hi = np.percentile(h, .2), np.percentile(h, 99.8); hh = sat((h - lo) / (hi - lo)) if hi - lo > 1e-6 else np.full((S, S), .5)
    tex = np.stack([np.clip(r, .02, 1), half(M.g, S), half(M.b, S), half(M.a, S)], -1); return dict(tex=sat(tex), alb=sat(np.dstack([alb, hh])), nrm=sat(np.dstack([n * .5 + .5, ro, half(M.ao, S)])), relief=float(hi - lo))

# ------------------------------------------------------------------ looking at it
def view(L, col, col2, tiles=2, sun=(.55, .45, .62), size=None, wet=0):
    """flat, lit picture of a layer (numpy, for judging while drawing): one hard sun from the upper left, blue sky"""
    t, a, n = (np.tile(L[k], (tiles, tiles, 1)) for k in ('tex', 'alb', 'nrm')); hx = lambda h: lin([(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255]); r = t[..., :1]; g = t[..., 1:2]
    al = mix(hx(col) * r * 2, hx(col2) * (r * 1.4 + .3), g) * a[..., :3] * 2; N = np.dstack([n[..., :2] * 2 - 1, np.zeros(n.shape[:2])]); N[..., 2] = np.sqrt(sat(1 - N[..., 0] ** 2 - N[..., 1] ** 2)); l = np.array([-sun[0], sun[1], sun[2]]); l = l / np.linalg.norm(l); V = np.array([0, -.35, .937])
    H = (l + V) / np.linalg.norm(l + V); nl = sat(N @ l); nh = sat(N @ H); ro = np.minimum(n[..., 2], 1 - .92 * t[..., 3] * 0); al2 = np.maximum(ro, .06) ** 4; D = al2 / (np.pi * (nh ** 2 * (al2 - 1) + 1) ** 2); sp = D * .04 / (4 * .8)
    out = al * (3.0 * nl[..., None] * np.array([1, .95, .88]) + .55 * np.array([.75, .88, 1.1]) * n[..., 3:]) + (sp * nl * 3)[..., None] + t[..., 2:3] * np.array([1, .85, .6]) * .8
    x = out * .8; x = srgb(sat(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14))); return resize(x, size, size, Image.BOX) if size else x
