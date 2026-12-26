"""A small gas solver for the effect pictures: smoke that rolls, petrol that burns, expands, and turns into soot.
   Fields are float32 [z][y][x] (z up, the camera looks along +y). Transport and light run in gas.c (built on first use), the pressure is solved with FFTs.
   Used by books.py. Everything here is made from nothing: no outside material."""
import ctypes, os, subprocess, tempfile, numpy as np, scipy.fft as sf
from scipy import ndimage as nd
HERE = os.path.dirname(os.path.abspath(__file__)); WORK = int(os.environ.get('WL_THREADS', '3')); os.environ.setdefault('OMP_NUM_THREADS', str(WORK))
def lib():
    so = os.path.join(tempfile.gettempdir(), 'wl_gas_%d.so' % int(os.path.getmtime(HERE + '/gas.c')))
    if not os.path.exists(so): subprocess.check_call(['gcc', '-O3', '-march=native', '-fopenmp', '-shared', '-fPIC', HERE + '/gas.c', '-o', so, '-lm'])
    return ctypes.CDLL(so)
C = lib(); F = ctypes.c_float; P = lambda a: a.ctypes.data_as(ctypes.POINTER(F))

def noise(shape, cells, seed, octaves=3, gain=.5):
    """Smooth random field, -1..1, `cells` lumps along the longest side. Repeats at the borders."""
    r = np.random.default_rng(seed); n = max(shape); out = np.zeros(shape, np.float32); a = 1.
    for o in range(octaves):
        g = [max(2, round(s / n * cells * 2 ** o)) for s in shape]; q = r.standard_normal(g).astype(np.float32); q = np.pad(q, [(2, 3)] * 3, mode='wrap')
        idx = [np.linspace(0, g[i], shape[i], endpoint=False, dtype=np.float32) + 2 for i in range(3)]; G = np.meshgrid(*idx, indexing='ij', sparse=False)
        out += a * nd.map_coordinates(q, G, order=1 if o > 2 else 2, mode='nearest'); a *= gain
    return out / (out.std() * 2.2)

class Gas:
    def __init__(s, nx, ny, nz, ground=0):
        s.n = (nx, ny, nz); s.shape = (nz, ny, nx); z = lambda: np.zeros(s.shape, np.float32); s.U, s.V, s.W, s.D, s.T, s.F, s.E = [z() for _ in range(7)]; s.t = [z() for _ in range(4)]; s.ground = ground; s.time = 0.
        k = [sf.fftfreq(m).astype(np.float32) * 2 * np.pi for m in (nz, ny)] + [sf.rfftfreq(nx).astype(np.float32) * 2 * np.pi]; s.kz, s.ky, s.kx = k[0][:, None, None], k[1][None, :, None], k[2][None, None, :]; q = s.kx ** 2 + s.ky ** 2 + s.kz ** 2; q[0, 0, 0] = 1; s.iq = 1 / q
        Z, Y, X = np.ogrid[:nz, :ny, :nx]; e = np.minimum(np.minimum(np.minimum(X, nx - 1 - X), np.minimum(Y, ny - 1 - Y)), nz - 1 - Z if ground else np.minimum(Z, nz - 1 - Z)); s.calm = np.clip(e / 8, 0, 1).astype(np.float32) # air at the borders comes to rest, or it would blow in again on the other side
    def pos(s, cx, cy, cz):
        nx, ny, nz = s.n; Z, Y, X = np.ogrid[:nz, :ny, :nx]; return (X - cx).astype(np.float32), (Y - cy).astype(np.float32), (Z - cz).astype(np.float32)
    def project(s, swell=None):
        """Takes out what would squeeze the gas; `swell` = how much each cell really grows (burning petrol)."""
        a = [sf.rfftn(f, workers=WORK, overwrite_x=False) for f in (s.U, s.V, s.W)]; d = 1j * (s.kx * a[0] + s.ky * a[1] + s.kz * a[2])
        if swell is not None: d -= sf.rfftn(swell, workers=WORK)
        d *= s.iq
        for f, k, name in zip(a, (s.kx, s.ky, s.kz), 'UVW'): f += 1j * k * d; setattr(s, name, sf.irfftn(f, s=s.shape, workers=WORK).astype(np.float32))
        for f in (s.U, s.V, s.W): f *= s.calm
        g = s.ground
        if g: s.W[:g] = np.maximum(s.W[:g], 0) * .2; s.U[:g - 1] *= .5; s.V[:g - 1] *= .5
    def step(s, dt=1., lift=.02, weight=0., curl=.3, rate=.1, heat=1., soot=1., grow=.6, cool=.02, black=.02, fade=0., ignite=.12, still=0., skin=0., thick=.05, stir=0.):
        """skin: how fast gas cools that sees the open air (six looks outwards through soot of `thick`): what bulges out goes dark, the folds stay hot, as on a real fireball. stir: small eddies the grid would not make by itself.
        lift: how hot gas rises. rate/heat/soot/grow: how fast petrol burns and what comes of it. cool: loss in general, black: loss by glowing (T^4). fade: smoke that thins out."""
        nx, ny, nz = s.n; s.W += dt * (lift * s.T - weight * s.D)
        if curl: C.swirl(P(s.U), P(s.V), P(s.W), *[P(t) for t in s.t], nx, ny, nz, F(dt), F(curl), None)
        if stir: s.stir(stir * dt)
        if skin: sig = np.ascontiguousarray(thick * (s.D + .4 * s.T)); o = sum(np.exp(-s.depth(sig, d)) for d in range(6)) / 6; s.T *= np.exp(-dt * skin * nd.uniform_filter(o, 3))
        swell = None
        if s.F.max() > 1e-4: b = s.F * (1 - np.exp(-rate * dt * np.clip((s.T - ignite) * 8, 0, 1))); s.F -= b; s.T += heat * b; s.D += soot * b; swell = grow * b / dt; s.E = b
        s.project(swell); old = [s.U, s.V, s.W, s.D, s.T, s.F]; some = (s.D > 1e-4) | (s.T > 1e-3) | (s.F > 1e-4); box = []
        for ax, m in ((2, nx), (1, ny), (0, nz)): q = np.flatnonzero(some.any(axis=tuple(a for a in (0, 1, 2) if a != ax))); reach = int(np.abs((s.U, s.V, s.W)[2 - ax]).max() * dt) + 3; box += [max(0, q[0] - reach), min(m, q[-1] + 1 + reach)] if len(q) else [0, 0]
        new = [np.empty_like(f) for f in old]; tmp = [np.empty_like(f) for f in old]; row = lambda l: (ctypes.POINTER(F) * 6)(*[P(f) for f in l]); C.advect(6, row(old), row(new), row(tmp), P(s.U), P(s.V), P(s.W), nx, ny, nz, F(dt), F(.5), 3, (ctypes.c_int * 6)(*box))
        s.U, s.V, s.W, s.D, s.T, s.F = new; s.T = np.maximum(s.T * float(np.exp(-cool * dt)), 0); s.T /= (1 + 3 * black * dt * s.T ** 3) ** (1 / 3)
        if fade: s.D *= float(np.exp(-fade * dt))
        if still: k = float(np.exp(-still * dt)); s.U *= k; s.V *= k; s.W *= k
        s.time += dt
    def stir(s, k):
        """Eddies of two sizes, strongest where it burns. Two sets of them that take turns, so nothing stands still."""
        if not hasattr(s, 'eddy'):
            s.eddy = []; dz, dy, dx = 0, 1, 2
            for q in range(2):
                f = [np.zeros(s.shape, np.float32) for _ in range(3)]
                for cells, a in ((14, 1.), (34, .8)):
                    A = [noise(s.shape, cells, 900 + 40 * q + cells + i, 1) for i in range(3)]; g = lambda i, ax: np.gradient(A[i], axis=ax); c = [g(2, dy) - g(1, dz), g(0, dz) - g(2, dx), g(1, dx) - g(0, dy)]; n = float(np.sqrt(sum((v * v).mean() for v in c))); f = [u + v * (a / n) for u, v in zip(f, c)]
                s.eddy.append([u.astype(np.float32) for u in f])
        m = np.clip(s.T * 1.6 + s.D * .5, 0, 1) * k; w = np.sin(s.time * .21) ** 2; e, h = s.eddy
        for name, a, b in zip('UVW', e, h): setattr(s, name, getattr(s, name) + m * (a * w + b * (1 - w)))
    def depth(s, sig, d): o = np.empty_like(sig); nx, ny, nz = s.n; C.depth(P(sig), P(o), nx, ny, nz, d); return o
    def look(s, thick=.12, fire=.10, glow=lambda T: np.clip(T, 0, 2) ** 2, thin=False, within=0.):
        """One picture through the gas. Returns alpha, light from the right / the left / above / below / the camera / behind (0..1 each, of what is seen), heat, and how it moves (cells per second)."""
        nx, ny, nz = s.n; Z, Y, X = np.ogrid[:nz, :ny, :nx]; f = lambda d, n: (lambda t: t * t * (3 - 2 * t))(np.clip((d - 3) / (.13 * n), 0, 1)).astype(np.float32); rim = f(np.minimum(X, nx - 1 - X), nx) * f(np.minimum(Y, ny - 1 - Y), ny) * f(nz - 1 - Z if s.ground else np.minimum(Z, nz - 1 - Z), nz) # what comes near the walls of the box thins out: no straight edge is ever seen
        hot = np.clip(glow(s.T) * rim, 0, 1.2) if thin else np.clip(s.T * rim, 0, 1.5); D = s.D * rim; sig = thick * D + fire * hot; seen = np.exp(-s.depth(sig, 3)); w = seen * (1 - np.exp(-sig)); a = w.sum(1); k = 1 / np.maximum(a, 1e-4); m = lambda q: (w * q).sum(1) * k; smoke = np.ascontiguousarray(nd.uniform_filter(thick * D + fire * .25 * hot, 3))
        def lit(d): t = s.depth(smoke, d); return .52 * np.exp(-t) + .30 * np.exp(-.30 * t) + .18 * np.exp(-.07 * t) # light that is thrown on inside the cloud reaches deeper than the first ray
        L = [m(lit(d)) for d in (0, 1, 4, 5, 3, 2)]; G = glow(s.T)
        if within: e = sig * G; S = nx / 160; G = G * (1 - .35 * within) + within * sum(c * nd.gaussian_filter(e, r * S, truncate=2.5) * r * S for r, c in ((2.2, .75), (6., .42))) # soot is lit up by the fire next to it: the glow of the folds runs out over their rims
        return dict(a=1 - np.exp(-sig.sum(1)), r=L[0], l=L[1], t=L[2], d=L[3], f=L[4], b=L[5], heat=m(G), u=m(s.U), w=m(s.W))
