"""What houses, quays and cliffs are made of: concrete, brick, plaster, stone, metal, wood, rock, bark."""
from synth import *

def clad(S, m, R, K, off=0.0, my=None):
    """panels in R courses of K: number of the panel, metres to its nearest edge, place in it (0..1)"""
    S = (S, S) if np.isscalar(S) else S; u, y = grid(*S); my = my or m * S[0] / S[1]; v = (1 - y) * R; i = np.floor(v).astype(int) % R; q = u * K - (i % 2) * off; k = np.floor(q).astype(int) % K; fu, fv = q % 1, v % 1
    return i * K + k, np.minimum(np.minimum(fu, 1 - fu) * m / K, np.minimum(fv, 1 - fv) * my / R), fu, fv
def streaks(seed, S, fine=140, long=.035): return equalise(fbm(seed, 6, fine, .45, *((S, S) if np.isscalar(S) else S), stretch=(1, long)))

def concrete():
    """4 m. Fair-faced concrete as good architects like it: 2 x 1 m shuttering panels, 4 tie holes each, small blow holes. g: rain stains"""
    S, m = 1024, 4.0; P = S / m; M = mat(spread('ph_concrete_wall_008', S, m, 5, K=4), S, m, depth=.002); B = mat(spread('ph_concrete_floor_worn_001', S, m, 6, K=4), S, m, depth=.001); B.col = lum(B.col)[..., None] / lum(B.col).mean() * M.col.mean((0, 1)); M.fold(B, ss(-.8, .8, fbm(3, 2, 16, .9, S)) * .6); even(M, .10, .8); calm(M, 1.5)
    idn, e, fu, fv = clad(S, m, 4, 2, .5); r = np.random.default_rng(7); M.col *= np.exp(r.normal(0, .055, 8))[idn][..., None]; j = ss(.007, .003, e); M.relief(-.004 * j + .0006 * r.normal(0, 1, 8)[idn], ao=1.0); M.col *= (1 - .42 * j)[..., None]
    edge = ss(.10, .0, e) * ss(-.6, 1.4, fbm(8, 3, 40, .8, S)); M.col *= (1 - .10 * edge)[..., None]; hx = np.minimum(fu, 1 - fu) * 2.0 - .40; hy = np.minimum(fv, 1 - fv) * 1.0 - .22; d = np.hypot(hx, hy); hole = ss(.017, .012, d); M.relief(-.010 * hole, ao=1.5); M.col *= (1 - .55 * hole - .10 * ss(.035, .02, d))[..., None]
    pore = ss(2.3, 3.0, fbm(9, 60, 420, .0, S)) * ss(-.3, 1, fbm(10, 2, 12, .7, S)); M.relief(-.0025 * pore, ao=.8); M.col *= (1 - .35 * pore)[..., None]; st = streaks(11, S); below = np.clip(1 - fv, 0, 1); M.g = sat(.34 * ss(.72, .98, st) * (.35 + .65 * below) * ss(-.6, 1.3, fbm(12, 1, 8, .9, S)) + .20 * j)
    drip = ss(.02, .006, np.abs(hx)) * ss(-.02, .02, -hy) * ss(.5, .0, -hy) * ss(-.2, .8, fbm(13, 1, 5, .5, S)); M.g = sat(M.g + .18 * drip); M.ro = sat(.78 + .08 * fbm(14, 4, 60, .7, S) * .6 - .08 * edge); M.a[:] = .10; return finish(M)
def brick():
    """2 m. Hard-burnt clay brick, 28 courses of 10: every brick is a photographed one. g: mortar"""
    S, m = 1024, 2.0; o, idn, e, t = cells('ph_red_brick_03', S, m, (14, 5), (28, 10), 4, src0=(.1395, .43), tone=.10); M = mat(o, S, m, depth=.009); L = lum(M.col); q = blur(M.h, .8); sat_ = 1 - M.col.min(-1) / M.col.max(-1); mo = ss(.018, .006, e + .0015 * fbm(3, 40, 300, .3, S)) * ss(.62, .38, sat_); M.g = mo
    b = (1 - mo)[..., None]; mu = (M.col * b).sum((0, 1)) / b.sum(); mm = (M.col * mo[..., None]).sum((0, 1)) / mo.sum(); M.col = mix(M.col / mu, M.col / mm, mo[..., None]) * .3; even(M, .12, .6); calm(M, .92); M.col *= np.exp(.04 * fbm(5, 2, 10, .8, S))[..., None]; M.ao = M.ao * cavity(M.h, M.ppm, .8, (.004, .010)); M.a = .10 + .05 * t * (1 - mo); return finish(M)
def plaster():
    """3 m. Fine painted render, trowelled by hand: nearly even, with soft clouds, hairlines and a few mended spots. For coloured houses"""
    S, m = 1024, 3.0; M = mat(spread('ph_white_stucco', S, m, 5, K=4), S, m, depth=.003); B = mat(spread('ph_painted_plaster_wall', S, m, 6, K=4), S, m, depth=.003); B.col *= lum(M.col).mean() / B.col.mean((0, 1)); M.fold(B, ss(-.9, 1.0, fbm(3, 2, 12, .9, S)) * .8); even(M, .10, .8); calm(M, 1.35)
    M.sl = M.sl * 1.3 + slope(.0016 * fbm(7, 4, 40, 1.0, S), M.ppm); hair = cracks(8, 9, 1.0, S, 16) * ss(.5, 1.6, fbm(9, 1, 6, .8, S)); M.col *= (1 - .22 * hair)[..., None]; M.relief(-.0012 * hair); st = streaks(10, S); M.g = sat(.22 * ss(.80, .99, st) * ss(-.3, 1.4, fbm(11, 1, 7, .8, S))); M.ro = sat(.82 + .05 * fbm(12, 3, 50, .6, S) * .6); M.a[:] = .08; return finish(M)
def stone():
    """4 m. Honed limestone cladding, slabs of 1.33 x 0.67 m with open 6 mm joints. g: joints and dark veins"""
    S, m = 1024, 4.0; base = spread('ph_sandstone_blocks_04', S, m, 5, K=5); M = mat(base, S, m, depth=.001); B = mat(spread('ph_white_stucco_02', S, m, 6, K=5), S, m, depth=.001); B.col = lum(B.col)[..., None] / lum(B.col).mean() * M.col.mean((0, 1)); M.fold(B, .55); even(M, .05, .9); calm(M, .8); M.sl *= .35
    idn, e, fu, fv = clad(S, m, 6, 3, .5); r = np.random.default_rng(9); x, y = M.xy(); ph = r.uniform(0, 9, 18)[idn]; band = np.sin(2 * np.pi * (fv * 2.6 + ph + .35 * fbm(3, 2, 14, 1.0, S) + .10 * fbm(4, 10, 90, .6, S, stretch=(.25, 1)))); vein = fbm(5, 8, 160, .5, S, stretch=(.18, 1.6)); M.col *= np.exp(.045 * band + .055 * vein + r.normal(0, .06, 18)[idn])[..., None]
    M.col *= np.array([[1.0, 1.0, 1.0], [1.03, 1, .95], [.98, 1, 1.03]])[r.integers(0, 3, 18)][idn]; pit = ss(2.0, 2.8, fbm(6, 40, 300, .0, S, stretch=(.5, 1))); M.relief(-.0015 * pit, ao=.6); M.col *= (1 - .25 * pit)[..., None]
    j = ss(.0065, .0025, e); M.relief(-.008 * j, ao=1.0); M.sl[..., 0] += r.normal(0, .006, 18)[idn] * (1 - j); M.sl[..., 1] += r.normal(0, .006, 18)[idn] * (1 - j); M.col *= (1 - .7 * j)[..., None]; M.g = sat(.75 * j + .10 * ss(1.2, 2.5, vein)); M.ro = sat(.46 + .10 * j + .05 * vein * .5 + r.normal(0, .02, 18)[idn]); M.a = .30 * (1 - j); return finish(M)
def metalPanel():
    """4 m. Aluminium cladding, cassettes of 2 x 1 m with 15 mm shadow gaps and folded edges, faint oil-canning. g: gaps"""
    S, m = 1024, 4.0; M = mat(spread('ph_metal_plate_02', S, m, 5, K=4), S, m, depth=.0005); M.col = np.ones_like(M.col) * .4 * np.exp(.35 * np.clip(np.log(np.maximum(lum(M.col), 1e-4) / lum(M.col).mean()), -.6, .6))[..., None]; even(M, .03, .95); calm(M, .28); M.sl *= .06; M.ao = 1 - (1 - M.ao) * .1
    idn, e, fu, fv = clad(S, m, 4, 2, 0); r = np.random.default_rng(9); M.relief(.0016 * fbm(3, 2, 7, 1.4, S) + .004 * ss(0, .5, np.minimum(np.minimum(fu, 1 - fu) * 2, np.minimum(fv, 1 - fv)))); j = ss(.0105, .006, e); M.relief(-.020 * ss(.016, .006, e), ao=1.0); M.col *= (np.exp(r.normal(0, .035, 8))[idn] * (1 - .88 * j))[..., None]
    M.sl[..., 0] += r.normal(0, .004, 8)[idn]; M.sl[..., 1] += r.normal(0, .004, 8)[idn]; st = streaks(4, S); dirt = ss(.6, .98, st) * ss(.05, 1, 1 - fv); M.col *= (1 - .10 * dirt)[..., None]; M.g = .9 * j; M.ro = sat(.34 + .09 * dirt + .04 * fbm(5, 4, 60, .5, S) * .6 + .4 * j); M.a = .55 * (1 - j); return finish(M)
def rusty(S, m, seed, name='ph_rusty_metal_02'):
    M = mat(spread(name, S, m, seed, K=4, mode='cut', sharp=4), S, m, depth=.001); even(M, .08, .8); return M
def corrugated():
    """4 m. Trapezoid steel sheet, 200 mm ribs 35 mm deep, sheets of 1 m with a lap and screws. g: rust, mostly at the foot, laps and screws"""
    S, m = 1024, 4.0; P = S / m; M = mat(spread('ph_metal_plate_02', S, m, 5, K=4), S, m, depth=.0003); M.sl *= .25; M.col = np.ones_like(M.col) * .4 * np.exp(.5 * np.clip(np.log(np.maximum(lum(M.col), 1e-4) / lum(M.col).mean()), -.7, .7))[..., None]; even(M, .06, .9); calm(M, .6); M.ao = 1 - (1 - M.ao) * .25; x, y = M.xy()
    q = (x / .2) % 1; prof = ss(.10, .24, q) * ss(.90, .76, q); M.relief(.032 * prof, ao=0); M.ao *= .62 + .38 * ss(-.1, .7, prof); sheet = np.floor(x).astype(int) % 4; r = np.random.default_rng(6); M.col *= np.exp(r.normal(0, .05, 4))[sheet][..., None]; lx = (x + .5) % 1 - .5 + 0; lap = ss(.010, .004, np.abs(lx - .055)); M.relief(.0015 * ss(.05, .056, lx % 1), ao=.5); M.col *= (1 - .3 * lap)[..., None]
    lap2 = ss(.012, .004, np.abs(y - 2.02 - .002 * fbm(3, 4, 40, .6, S))); M.relief(.0015 * (y > 2.02), ao=.6); M.col *= (1 - .35 * lap2)[..., None]; sx = np.abs((x / .2) % 1 - .0); sx = np.minimum(sx, 1 - sx) * .2; sy = np.minimum(np.abs(y - 1.95), np.minimum(np.abs(y - .06), np.abs(y - 3.0))); d = np.hypot(sx, sy); M.relief(.005 * ss(.012, .007, d), ao=1.2); M.col *= (1 - .25 * ss(.016, .010, d) * ss(.004, .008, d))[..., None]
    st = streaks(8, S, 200, .02); foot = ss(.55, .0, y) + .8 * ss(.35, .0, (2.02 - y) % 4) + .5 * ss(.10, .0, np.abs(lx)); f = fbm(9, 3, 120, .7, S, stretch=(1, .30)) + .7 * foot + 1.3 * ss(.80, 1, st) * ss(.0, 1.2, fbm(10, 1, 7, .8, S)); k = ss(2.1, 3.0, f + .5 * fbm(11, 60, 400, .1, S)); R = rusty(S, m, 12); R.sl = R.sl * .5 + M.sl; R.ao = M.ao; R.col *= .4 / lum(R.col).mean(); R.g[:] = 1; R.h = M.h
    halo = ss(1.2, 2.4, f) * (1 - k); M.g = .35 * halo; M.ro = .42 + .15 * halo; M.a[:] = .42; R.a[:] = .06; R.ro[:] = .88; M.fold(R, k * .96); return finish(M)
def rock():
    """8 m. Red sandstone in level beds: hard ledges, crumbling soft bands, a few upright joints. g: pale beds"""
    S, m = 1024, 8.0; u, y = grid(S); P = S / m; v = 1 - y
    # two cliffs one above the other, each 4 m high and blown up to about twice its size; patches only slide along the beds, so ledges stay whole
    A = mat(spread('ph_cliff_side', S, 1.8 * 2, 5, K=5, mode='cut', sharp=5, along='u'), S, m, depth=.30); B = mat(spread('ph_dry_riverbed_rock', S, 2.0 * 2, 6, K=4, mode='cut', sharp=5, along='u'), S, m, depth=.22)
    for q in (A, B): even(q, .10, .8); q.col *= .3 * np.array([1.25, .95, .70]) / q.col.mean((0, 1))
    A.col = lum(A.col)[..., None] * mix(np.array([1.25, .95, .70]) / lum(np.array([1.25, .95, .70])), A.col / lum(A.col)[..., None], .55); w = .010 * fbm(4, 1, 6, 1.0, S); t = (v + w) % 1; e = np.minimum(np.abs(t - .5), np.minimum(t, 1 - t)) * np.where(t < .5, 1, -1)       # which cliff, and how far to the other
    k = ss(-.035, .035, e + .05 * (A.h / .30) - .05 * (B.h / .22)); M = A.fold(B, k); seam = 0.0
    R = mat(spread('ph_rock_face_03', S, m * .7, 8, K=5, mode='cut', sharp=6), S, m, depth=.08); L = lum(R.col); M.col *= np.exp(.35 * np.clip(np.log(np.maximum(L, 1e-4)) - blur(np.log(np.maximum(L, 1e-4)), 40), -.8, .8))[..., None]; M.sl = M.sl * 1.1 + R.sl * .35
    bed = np.interp(((v * m + .10 * fbm(5, 1, 7, 1.1, S)) % m), np.linspace(0, m, 33), np.append(z := np.random.default_rng(11).normal(0, 1, 32), z[0])); M.col *= np.exp(.06 * bed)[..., None]; M.g = sat(.55 * ss(1.0, 1.7, bed) * (.75 + .25 * fbm(6, 3, 40, .8, S, stretch=(.3, 1)))); M.relief(.03 * blur(bed, 3), ao=0)
    cr = cracks(9, 12, 1.4, S, 14) * ss(.4, 1.4, fbm(10, 1, 6, .8, S)); M.relief(-.03 * cr, ao=.5); M.col *= (1 - .35 * cr)[..., None]; varnish = ss(.8, 2.0, fbm(12, 2, 60, .8, S, stretch=(1, .12))); M.col *= (1 - .20 * varnish)[..., None]; M.sl = np.clip(M.sl, -1.6, 1.6); M.ao = sat(M.ao * cavity(M.h, P, .7, (.02, .06, .15))); M.ro = sat(.90 - .08 * varnish); M.a[:] = .05; return finish(M, crisp=.4)

def boards(name, rot=0, ppm=256):
    """a scan with its boards lying along u, and the rows where one board ends and the next begins"""
    o = scan(name, ppm, rot); p = blur1(o['h'].mean(1) - .5 * o['ao'].mean(1) * 0, 1); q = blur1(p, 1) - blur1(p, 25); L = lum(o['col']).mean(1); q = q / q.std() + (L - blur1(L, 25)) / L.std(); n = len(q); mins = [i for i in range(n) if q[i] == q[np.arange(i - 14, i + 15) % n].min() and q[i] < -.9]; return o, mins
def lay(S, m, R, src, seed, seam=(1.4, 2.8), gap=.004, tone=.12, along=1.0):
    """R boards of the scans in src lying along u, each cut from a real board, with butt joints. Returns Mat, board number, place across the board 0..1, metres to the nearest butt joint"""
    S = (S, S) if np.isscalar(S) else S; my = m * S[0] / S[1]; u, y = grid(*S); r = np.random.default_rng(seed); v = (1 - y) * R; i = np.floor(v).astype(int) % R; fv = v % 1; x = u * m; Z = None; P = S[1] / m; cut = np.full(S, 9.0); idn = np.zeros(S, int); num = 0
    out = None
    for b in range(R):
        rows = np.where(i[:, 0] == b)[0]; f = fv[rows, 0]; js = [r.uniform(0, m)];
        while True:
            z = js[-1] + r.uniform(*seam)
            if z > js[0] + m - seam[0] * .7: break
            js.append(z)
        js = np.array(js); q = (x[0] - js[0]) % m; seg = np.searchsorted(js - js[0], q, 'right') - 1; d = np.abs(q[:, None] - np.concatenate([js - js[0], [m]])[None]).min(1)
        for s in range(len(js)):
            o, mins = src[r.integers(0, len(src))]; a = stack(o); H, W, C = a.shape; k = r.integers(0, len(mins)); y0, y1 = mins[k], mins[(k + 1) % len(mins)]; y1 = y1 + (H if y1 <= y0 else 0); pad = 3; cs = np.where(seg == s)[0]; sy = y0 + pad + (1 - f) * (y1 - y0 - 2 * pad); sx = r.uniform(0, W) + q[cs] * (256) * along
            g = np.stack([ndi.map_coordinates(a[..., c], np.meshgrid(sy, sx, indexing='ij'), order=1, mode='grid-wrap') for c in range(C)], -1); g[..., :3] *= np.exp(r.normal(0, tone)); 
            if out is None: out = np.zeros((*S, C))
            out[np.ix_(rows, cs)] = g; idn[np.ix_(rows, cs)] = num; num += 1
        cut[rows] = d[None]
    M = mat(unstack(out), S, m, depth=.003); e = np.minimum(fv, 1 - fv) * my / R; j = np.maximum(ss(gap, gap * .4, e), ss(.003, .001, cut)); M.relief(-.012 * j - .0025 * ss(.012, .0, e), ao=1.0); M.sl[..., 1] += np.random.default_rng(seed + 1).normal(0, .02, num)[idn] * (1 - j); M.col *= (1 - .80 * j)[..., None]; M.joint = j; return M, idn, fv, cut
def planks():
    """4 m. Weathered softwood boards along u, 28 of 14 cm, butt joints and nails. g: old paint that peels, on every third board"""
    S, m = 1024, 4.0; M, idn, fv, cut = lay(S, m, 28, [boards('ph_wood_planks_grey', 1), boards('ph_brown_planks_03', 1)], 5, tone=.10); L = lum(M.col)[..., None]; M.col = M.col / L * (L / blur(L[..., 0], 90)[..., None]) * .3; r = np.random.default_rng(6); n = idn.max() + 1; M.col *= np.exp(r.normal(0, .10, n))[idn][..., None]; calm(M, 1.05)
    nail = ss(.006, .003, np.hypot(np.minimum(np.abs(cut - .03), 9), np.minimum(np.abs(fv - .25), np.abs(fv - .75)) * m / 28)); M.relief(-.0015 * nail, ao=.6); M.col *= (1 - .6 * nail)[..., None]; has = (r.random(n) < .36)[idn]; pt = scan('ph_green_rough_planks', S / m); q = lum(pt['col']); T = lum(spread('ph_green_rough_planks', S, m, 9, K=3, mode='cut', sharp=2)['col']); chip = ss(.10, .19, T); wear = ss(.3, 1.3, fbm(7, 4, 90, .7, S, stretch=(.25, 1.4)) + .5 * ss(.2, .0, np.minimum(fv, 1 - fv)) * 2); k = has * (1 - np.maximum(chip, wear)); k = sat(k * (1 - M.joint)); M.g = .92 * k
    M.col = mix(M.col, lum(M.col).mean() * (lum(M.col) / lum(M.col).mean())[..., None] ** .35 * np.ones(3), (k * .85)[..., None]); M.relief(.0009 * k, ao=.4); M.ro = mix(sat(M.ro * .35 + .55), .55, k); M.a = .06 + .10 * k; return finish(M, crisp=.4)
def bark():
    """1.5 m round and up. Rough bark for street trees"""
    S, m = 1024, 1.5; M = mat(spread('ac_Bark004', S, m, 5, K=6, mode='cut', sharp=2.5), S, m, depth=.03); even(M, .05, .95); level(M, .05); h = M.h; M.h = h - blur(h, .06 * M.ppm); M.a[:] = .05; return finish(M)
def shutter():
    """3 m. Roller door: 75 mm slats between guide rails, bottom bar with rubber lip. g: a sprayed tag"""
    S, m = 1024, 3.0; M = mat(spread('ph_blue_metal_plate', S, m, 5, K=3), S, m, depth=.0002); L = lum(M.col); L = np.exp(.45 * np.clip(np.log(np.maximum(L, 1e-4) / np.exp(np.log(np.maximum(L, 1e-4)).mean())), -1, 1)); M.col = np.ones_like(M.col) * .4 * L[..., None]; M.sl *= .12; even(M, .08, .9); x, y = M.xy(); q = (y / .075) % 1; ins = ss(.105, .115, x) * ss(.105, .115, m - x); foot = y < .12
    prof = np.sqrt(sat(1 - ((q - .52) / .50) ** 2)); M.relief(.011 * prof * ins * ~foot, ao=0); M.ao *= mix(1, .45 + .55 * ss(.0, .55, prof), ins * ~foot); M.col *= mix(1, .62 + .38 * ss(.02, .10, q) * ss(1.0, .96, q), ins * ~foot)[..., None]; M.relief(.028 * (1 - ins) + .012 * foot * ins * ss(0, .01, .12 - y), ao=0); M.ao *= 1 - .5 * ins * ss(.05, .0, np.minimum(x - .11, m - .11 - x)); M.ao *= 1 - .35 * ins * ss(.10, .0, m - y); M.col *= (1 - .6 * ss(.02, .01, y))[..., None]
    lock = ss(.045, .04, np.hypot(x - 1.5, y - .42)); M.relief(.004 * lock * ss(.01, .02, np.abs(np.hypot(x - 1.5, y - .42) - .02)), ao=.8); M.col *= (1 - .35 * lock)[..., None]; st = streaks(4, S, 160, .03); dirt = sat(ss(.55, .98, st) * ss(2.6, .4, y) * .5 + .6 * ss(.35, .0, y) * ss(-1, 1, fbm(6, 3, 60, .7, S))); M.col *= (1 - .28 * dirt * ins)[..., None]
    G = Image.open(scans.path('ac_GraffitiSet001', 'opa')).convert('L'); C = G.size[0] // 4; w = lambda a, b, W_, H_: np.asarray(G.crop((a * C + 6, b * C + 6, a * C + C - 6, b * C + C - 6)).resize((W_, H_), Image.LANCZOS), float) / 255; g = np.zeros((S, S)); z = w(2, 2, 720, 640); g[230:870, 150:870] = z; z = w(1, 0, 190, 170); g[700:870, 780 - 20:950 - 0] = np.maximum(g[700:870, 760:950], z); g = blur(g, .8); g = g * ins * (1 - .55 * ss(.1, .0, prof) * ~foot) * (1 - .25 * ss(.8, 1.6, fbm(8, 20, 200, .3, S))); M.g = sat(g) * .95
    M.ro = sat(.42 + .30 * dirt + .1 * M.g); M.a = sat(.38 - .2 * dirt) * (1 - .5 * M.g); return finish(M)
def tunnel():
    """4 m. Glazed tile, 200 x 100 mm in straight courses, every tile a little out of true. g: two bands. b: glowing chevrons 2.2 m up, pointing to -u"""
    S, m = 1024, 4.0; idn, e, fu, fv = clad(S, m, 40, 20, .5); r = np.random.default_rng(5); n = 800; M = Mat(S, m, .5, .16); x, y = M.xy(); g_ = spread('ph_white_stucco', S, m, 4, K=4); L = lum(g_['col']); M.col *= (np.exp(r.normal(0, .045, n))[idn] * (L / blur(L, 40)) ** .8)[..., None]; M.sl[..., 0] += r.normal(0, .020, n)[idn]; M.sl[..., 1] += r.normal(0, .020, n)[idn]; M.sl += .4 * slope(.0004 * fbm(6, 10, 90, 1, S), M.ppm)
    j = ss(.0040, .0018, e); M.relief(-.0018 * ss(.007, .001, e), ao=.7); M.ro = mix(.15 + .05 * r.random(n)[idn], .85, j); worn = ss(.8, 2.0, fbm(7, 2, 40, .8, S)); band = ((y > 1.70) & (y < 2.0)) | ((y > 2.5) & (y < 2.8)); M.g = band * .95 * (1 - j); M.col *= (1 - .32 * j)[..., None]; st = streaks(8, S, 150, .03); dirt = sat(.8 * ss(.7, .99, st) + .5 * ss(.45, .0, y)) * ss(-1, 1.2, fbm(9, 1, 9, .8, S)); M.col *= (1 - .22 * dirt)[..., None]; M.ro = sat(M.ro + .25 * dirt); M.a = sat(.75 - .4 * dirt) * (1 - .8 * j)
    s = (y > 2.10) & (y < 2.40); M.fold(plate(S, m, .10), s.astype(float)); t = (y - 2.25) / .13; c = ((x - np.abs(t) * .13) / .5) % 1; ch = ss(.02, .05, c) * ss(.46, .43, c) * ss(1.0, .94, np.abs(t)); M.b = np.where(s, ch, M.b); M.relief(.012 * s, ao=.8); return finish(M)
def plate(S, m, col): M = Mat(S, m, col, .35); M.a[:] = .5; return M
def shape(M): return M.shape
def hazard():
    """two strips of 4 x 2 m. Top: painted steel with warning stripes (g = dark ones), scratched. Bottom: chequer plate (g = rust)"""
    S, m = (512, 1024), 4.0; P = 256.0; M = mat(spread('ph_blue_metal_plate', S, m, 5, K=4), S, m, depth=.0002); L = lum(M.col); L = L / blur(L, 60); M.col = np.ones_like(M.col) * .4 * np.clip(L, .6, 1.5)[..., None] ** .6; M.sl *= .3; x, y = M.xy(); q = ((x + y) / 1.0) % 1; M.g = ss(.0, .006, np.minimum(q, 1) - .0) * ss(.5, .494, q)
    sc = ss(2.4, 3.0, fbm(6, 12, 330, .15, *S, stretch=(.35, 1))) + ss(2.1, 2.7, fbm(7, 3, 200, .7, *S)); sc = sat(sc); M.col = mix(M.col, .22 * np.ones(3), (sc * .8)[..., None]); M.g *= 1 - .7 * sc; M.relief(-.0006 * sc, ao=.4); dirt = ss(.3, 1.8, fbm(8, 2, 60, .8, *S)); M.col *= (1 - .22 * dirt)[..., None]; M.ro = sat(.40 + .35 * sc + .18 * dirt); M.a = sat(.35 - .2 * dirt); top = finish_(M)
    T = mat(spread('ph_metal_plate_02', S, m, 9, K=4), S, m, depth=.0002); L = lum(T.col); L = L / blur(L, 50); T.col = np.ones_like(T.col) * .4 * np.clip(L, .6, 1.5)[..., None] ** .7; T.sl *= .2; T.ao = 1 - (1 - T.ao) * .2; a, b = x / .05, y / .05; i, k = np.floor(a), np.floor(b); fa, fb = a % 1 - .5, b % 1 - .5; o = (i + k) % 2 == 0; s, t = np.where(o, fa + fb, fa - fb) * .7071, np.where(o, fa - fb, fa + fb) * .7071; bar = ss(1.0, .55, np.sqrt((s / .50) ** 2 + (t / .15) ** 2)); T.relief(.0022 * bar, ao=.8); T.col *= (1 + .22 * bar)[..., None]
    rf = fbm(10, 3, 200, .7, *S); k = ss(1.4, 2.1, rf - .6 * bar); R = rusty(S, m, 12); R.sl = R.sl * .4 + T.sl; R.col *= .4 / lum(R.col).mean(); R.g[:] = 1; R.a[:] = .05; T.ro = np.full(S, .42) - .12 * bar; T.a = .35 + .2 * bar; T.fold(R, k * .9); T.g = sat(T.g + .22 * ss(.6, 1.4, rf) * (1 - k)); bot = finish_(T); return bands(top, bot)
def boardwalk():
    """two strips of 4 x 2 m. Top: new hardwood decking across u, 14 cm boards, grooves worn smooth, blown sand (g). Bottom: old granite setts, 17 cm, sand and moss in the joints (g)"""
    S, m = (1024, 512), 2.0; M, idn, fv, cut = lay(S, m, 28, [boards('ph_wooden_planks', 0)], 5, seam=(1.0, 1.9), gap=.0035, tone=.10); even(M, .10, .6); calm(M, 1.15); scr = ss(.005, .003, np.hypot(np.minimum(np.abs((grid(*S)[0] * m) % .5 - .25), 9), np.minimum(np.abs(fv - .22), np.abs(fv - .78)) * 4 / 28)); M.relief(-.001 * scr, ao=.8); M.col *= (1 - .5 * scr)[..., None]; M.sl *= 1.0
    sd = ss(1.1, 3.0, .8 * fbm(6, 4, 70, .7, *S) + 1.5 * M.joint + .35 * fbm(7, 60, 250, .2, *S)); M.g = sat(.55 * sd); M.col = mix(M.col, .3 * np.exp(.12 * fbm(9, 60, 250, .0, *S))[..., None] * np.ones(3), (sd * .5)[..., None]); M.ro = sat(M.ro * .5 + .35 + .25 * sd); M.a = .12 * (1 - sd)
    top = finish_(turn(M)); S2 = (512, 1024); o = scan('ph_cobblestone_floor_08', 256); C = mat({k: np.concatenate([v, v], 1) for k, v in o.items()}, S2, 4.0, depth=.03); f = fbm(11, 1, 9, .9, *S2); C.col *= np.exp(.07 * f)[..., None]; L = lum(C.col); even(C, .10, .5); low = ss(.45, .30, resample(C.h, 1024, 512) / .03 + .5); sat_ = 1 - C.col.min(-1) / C.col.max(-1); C.g = sat(low * (.35 + .35 * ss(-.5, 1.5, fbm(12, 3, 50, .7, *S2)))); C.ro = sat(C.ro * .8 + .1); C.a = .14 * (1 - low); bot = finish_(C); return bands(top, bot)
def turn(M):
    """a quarter turn: what ran along u now runs along v"""
    T = Mat(M.shape[::-1], M.m * M.shape[0] / M.shape[1])
    for k in ('col', 'h', 'ro', 'ao', 'g', 'b', 'a'): setattr(T, k, np.rot90(getattr(M, k)).copy())
    s = np.rot90(M.sl); T.sl = np.stack([-s[..., 1], s[..., 0]], -1); return T
def finish_(M):
    """half a layer: 512 x 256"""
    F = Mat(max(M.shape), M.m); r = M.shape[0] / M.shape[1]
    q = finish(M, S=512); return dict(tex=resample(q['tex'], 512, 256), alb=resample(q['alb'], 512, 256), nrm=resample(q['nrm'], 512, 256), relief=q['relief'])
def bands(a, b): return {k: np.concatenate([a[k], b[k]], 0) if k != 'relief' else max(a[k], b[k]) for k in a}
def container():
    """6.1 x 2.6 m, one side of a steel box: trapezoid ribs 36 mm deep, rails, corner castings. g: lettering"""
    S, m = (1024 * 26 // 61, 1024), 6.1; S = (436, 1024); M = mat(spread('ph_blue_metal_plate', S, m, 5, K=4), S, m, depth=.0002); L = lum(M.col); L = L / blur(L, 60); M.col = np.ones_like(M.col) * .4 * np.clip(L, .55, 1.6)[..., None] ** .75; M.sl *= .25; x, y = M.xy(); H = m * S[0] / S[1]; ins = ss(.13, .15, x) * ss(.13, .15, m - x) * ss(.16, .175, y) * ss(.09, .10, H - y); q = ((x - .15) / .2636) % 1; prof = ss(.0, .20, q) * ss(.62, .42, q); prof = ss(.02, .20, q) * ss(.66, .48, q)
    M.relief(-.036 * (1 - prof) * ins, ao=0); M.ao *= mix(1, .60 + .40 * ss(-.2, .8, prof), ins); M.ao *= 1 - .45 * ins * ss(.10, .0, H - .1 - y); M.col *= mix(1, .82 + .18 * prof, ins)[..., None]
    for cx in (.09, m - .09):
        for cy in (.06, H - .06): b = (np.abs(x - cx) < .088) & (np.abs(y - cy) < .058); M.relief(.012 * b, ao=.8); h = ss(.034, .028, np.hypot((x - cx) * .62, y - cy)); M.relief(-.03 * h * b, ao=1.0); M.col *= (1 - .75 * h * b)[..., None]
    for cx in (m / 2 - 1.05, m / 2 + 1.05): b = ss(.185, .175, np.abs(x - cx)) * ss(.10, .09, np.abs(y - .045)) * (y < .13); M.relief(-.05 * b, ao=.6); M.col *= (1 - .85 * b)[..., None]
    G = Sheet(6.1, H, 2048, 872, base=(0, 0, 0, 0)); G.text('SLOWBOAT', .75, 1.05, 4.75, 1.78, 'bc9i', 0, 0, 'box', r=1); G.rect(.75, .86, 4.75, .915, r=1); G.text("IT'LL GET THERE", .77, .58, 2.55, .76, 'bc6', 0, 60, 'box', r=1); G.text('SLBU 264913 7', 4.35, 2.18, 5.72, 2.34, 'bc', 0, 30, 'box', r=1); G.text('22G1', 5.30, 1.96, 5.72, 2.11, 'bc', 0, 30, 'box', r=1)
    for i in range(5): G.rect(5.02, .70 + i * .052, 5.02 + (.62, .55, .60, .42, .50)[i], .722 + i * .052, r=1)
    g = resize(np.asarray(G.im[0], float), 1024, 436, Image.BOX); wear = ss(1.4, 2.2, fbm(7, 6, 260, .35, *S)) + ss(1.8, 2.6, fbm(8, 2, 120, .8, *S)); g = g * (1 - .8 * sat(wear)); M.g = g * .95
    st = np.asarray(equalise(fbm(9, 6, 190, .45, *S, stretch=(1, .04)))); dirt = sat(ss(.62, .99, st) * .8 * ss(-.8, 1, fbm(10, 1, 9, .8, *S)) + .5 * ss(.5, .0, y)); M.col *= (1 - .24 * dirt)[..., None]; rk = ss(2.35, 2.9, fbm(11, 3, 230, .5, *S) + .8 * ss(.20, .0, y) + .5 * ss(.12, .0, np.minimum(x, m - x)) + .5 * ss(.1, .0, H - y)); R = rusty(S, m, 12); k = rk[..., None]; rc = R.col / lum(R.col).mean() * .16; M.col = mix(M.col, rc, k * .9); M.g *= 1 - rk; M.ro = sat(mix(.40 + .28 * dirt, .88, rk)); M.a = sat(.42 - .25 * dirt) * (1 - rk); return finish(M)
