"""Everything one drives or walks on: asphalt, paving, sand, grass, gravel, flat roofs, boardwalk."""
from synth import *

def asphalt():
    """8 m. Dense modern asphalt: fine aggregate, soft darker and lighter areas, one thin sealed joint (g), hollows where water stands (a)"""
    S, m = 1024, 8.0; P = S / m; M = mat(spread('ph_asphalt_pit_lane', S, m, 11, K=7), S, m, depth=.004); N_ = mat(spread('ph_clean_asphalt', S, m, 12, K=7), S, m, depth=.004); N_.col = lum(N_.col)[..., None] * M.col.mean((0, 1)) / lum(N_.col).mean() ; big = spread('ph_aerial_asphalt_01', S, 26.0, 5, K=2)
    M.fold(N_, ss(-.6, .9, fbm(2, 1.5, 9, 1.0, S)) * .7); even(M, .06, .95); calm(M, 1.2); grit = fbm(3, 60, 512, -.2, S); M.col *= np.exp(.17 * grit)[..., None]; M.sl = M.sl * 1.5 + slope(grit * .0012, P)               # stones lighter than the binder
    b = np.log(np.maximum(lum(big['col']), 1e-4)); b = b - blur(b, S * .12); M.col *= np.exp(np.clip(b, -.4, .4) * .35)[..., None]; M.col *= np.exp(.045 * fbm(8, 3, 14, .8, S))[..., None]
    g = np.array([.055, .056, .058]) / .057; M.col = lum(M.col)[..., None] * mix(M.col / lum(M.col)[..., None], g, .55)
    x, y = M.xy(); w = .035 * (1 + .35 * fbm(21, 8, 60, .6, S)); q = y - 3.1 - .09 * fbm(22, 1, 7, 1.2, S)[S // 2][None] - .02 * fbm(23, 6, 40, .8, S); seal = ss(w, w * .55, np.abs(q)) * ss(-.9, -.5, fbm(24, 1, 5, 1, S))
    M.g = seal * .55; M.ro = mix(M.ro, .5, seal * .8); M.relief(seal * .0015); M.sl = mix(M.sl, M.sl * .4, seal[..., None])
    level(M, .06); pool = fbm(41, 1.5, 7, 1.6, S); M.a = np.clip(sat(.30 + .20 * pool) * (1 - .5 * seal), .06, .85); M.ro = sat(M.ro * .97 - .05 * ss(.4, 1.6, pool)); M.h += -.006 * ss(.3, 1.8, pool); return finish(M)
def asphaltNew():
    """2 m, 4 mm per pixel. The same road seen from close by: single stones in black binder. Laid over 'asphalt' as fine detail, or alone as fresh road"""
    S, m = 1024, 2.0; M = mat(spread('ph_asphalt_pit_lane', S, m, 7, K=3, mode='cut', sharp=4), S, m, depth=.004); even(M, .05, .95); calm(M, 1.25); M.a[:] = .22; L = lum(M.col)[..., None]; M.col = L * (M.col / L) ** .6; M.ao = M.ao * cavity(M.h, M.ppm, .8, (.002, .005)); level(M, .03); return finish(M, crisp=.5, gain=1.3)
def pavement():
    """4 m. Ground concrete slabs with stone chippings, 80 x 40 cm in half bond (60 x 30 at the usual 3 m per repeat), 5 mm joints. g: joints and faint stains"""
    S, m = 1024, 4.0; o, idn, e, t = cells('ph_concrete_pavement', S, m, (6, 3), (10, 5), 3, src0=(0, .5), tone=.04, find=False); M = mat(o, S, m, depth=.002); calm(M, 1.3); j = ss(.007, .0035, e + .0008 * fbm(5, 60, 400, .2, S)); r = np.random.default_rng(6); tx, ty = r.normal(0, .010, 50)[idn], r.normal(0, .010, 50)[idn]
    M.relief(-j * .004 - .0012 * ss(.012, .004, e), ao=1.2); M.sl[..., 0] += tx * (1 - j); M.sl[..., 1] += ty * (1 - j); M.col *= (1 - .55 * j)[..., None]; dirt = ss(.04, .0, e) * ss(-.5, 1.5, fbm(7, 3, 30, .8, S)); M.col *= (1 - .16 * dirt)[..., None]
    stain = ss(1.0, 2.2, fbm(8, 2, 26, 1.0, S)); M.g = sat(j * .8 + .13 * stain); gum = np.zeros((S, S)); c = r.random((14, 2)) * S; yy, xx = np.mgrid[0:S, 0:S]
    for a in c: d = np.hypot((xx - a[0] + S / 2) % S - S / 2, ((yy - a[1] + S / 2) % S - S / 2) * r.uniform(.8, 1.2)); gum = np.maximum(gum, ss(5.5, 3.5, d))
    M.col *= (1 - .28 * gum)[..., None]; pool = fbm(9, 2, 8, 1.3, S); M.a = sat(.22 + .10 * pool + .1 * stain) * (1 - .6 * j); M.ro = sat(M.ro + .06 * (t - .5) - .05 * ss(.5, 2, pool)); return finish(M)
def sand():
    """6 m. Dry ground: packed sand with small stones, wind ripples here and there. g: damp and cracked patches, darker"""
    S, m = 1024, 6.0; P = S / m; A = mat(spread('ph_gravelly_sand', S, m, 5, K=5), S, m, depth=.02); B = mat(spread('ph_dry_ground_rocks', S, m, 6, K=3, mode='cut', sharp=8), S, m, depth=.05); C = mat(spread('ph_dense_sand', S, m, 7, K=6), S, m, depth=.01)
    for q, k in ((A, 1), (B, .8), (C, 1.2)): even(q, .06, .92); calm(q, k); q.col *= .3 * np.array([1.12, .97, .78]) / q.col.mean((0, 1))
    f = fbm(11, 3, 14, .8, S); M = A.fold(C, ss(-.2, .9, f)).fold(B, ss(.7, 1.5, fbm(12, 4, 30, .6, S) + .3 * (A.h / .02)) * .8); x, y = M.xy(); w = fbm(13, 1, 5, 1.2, S); rip = np.sin(2 * np.pi * (y * 7 + .35 * w + .10 * fbm(14, 4, 22, 1, S) * 1.0)) * ss(.1, 1.2, fbm(15, 1.5, 6, 1, S)); M.relief(rip * .0022); M.col *= np.exp(.05 * rip)[..., None]
    D = mat(spread('ph_mud_cracked_dry_03', S, m, 8, K=4, mode='cut', sharp=7), S, m, depth=.012); even(D, .08, .9); D.col *= .3 * np.array([1.12, .97, .78]) / D.col.mean((0, 1)); k = ss(1.0, 2.6, fbm(16, 5, 40, .5, S)) * .6; M.fold(D, k); M.g = sat(k * .35 + .30 * ss(.6, 2.6, fbm(17, 4, 60, .7, S))); M.a = .05 + .10 * k; M.ro = sat(.90 - .1 * k + .05 * fbm(18, 8, 100, .5, S) * .5); return finish(M, crisp=.5)
def grass():
    """6 m. Rough meadow: real short grass (g) with bare dry earth showing between the tufts"""
    S, m = 1024, 6.0; A = mat(spread('ac_Grass004', S, m, 5, K=6, mode='cut', sharp=3), S, m, depth=.05); W_ = mat(spread('ph_withered_grass', S, m, 6, K=5, mode='cut', sharp=4), S, m, depth=.03); L = mat(spread('ph_leafy_grass', S, m, 7, K=5, mode='cut', sharp=4), S, m, depth=.05)
    for q in (A, W_, L): even(q, .06, .9); tone_to(q, .25); mu = q.col.mean((0, 1)); q.col = q.col / mu * .25
    f = .75 * fbm(21, 7, 40, .5, S) + .6 * fbm(22, 30, 200, .2, S); bare = ss(1.05, 1.75, f); M = A.fold(L, ss(-.3, .8, fbm(23, 2, 18, .8, S)) * .8).fold(W_, bare); M.g = 1 - .92 * bare; M.g *= .9 + .1 * ss(-1, 1, fbm(24, 30, 300, .2, S)); M.a[:] = .05; M.ro = np.full((S, S), .92) - .06 * M.g; big = fbm(25, 3, 12, .8, S); M.col *= np.exp(.05 * big)[..., None]; M.ao = sat(M.ao * (1 - .35 * M.g * ss(.55, .2, blur(lum(M.col), 1.2) / .25 * .5))); return finish(M, crisp=.45)
def gravel():
    """3 m. Loose crushed stone, 2 to 5 cm, with grit between"""
    S, m = 1024, 3.0; M = mat(spread('ph_rocks_ground_01', S, m, 5, K=4, mode='cut', sharp=9), S, m, depth=.05); even(M, .08, .85); M.a[:] = .08; M.g = ss(.9, 2.2, fbm(6, 3, 60, .8, S)) * .4; return finish(M, crisp=.4)
def roof():
    """6 m. Flat roof: grey mineral felt in 1 m strips with welded seams, fields of loose pale gravel (g), hollows with standing water (a)"""
    S, m = 1024, 6.0; M = mat(spread('ph_clean_asphalt', S, m, 5, K=6), S, m, depth=.003); even(M, .08, .9); tone_to(M, .2); x, y = M.xy(); grit = fbm(3, 90, 512, .0, S); M.col *= np.exp(.12 * grit)[..., None]
    row = np.floor(y); e = np.abs((y + .008 * fbm(4, 2, 30, 1, S) + .5) % 1 - .5); r = np.random.default_rng(8); tone = np.exp(r.normal(0, .07, 6))[row.astype(int) % 6]; M.col *= tone[..., None]; lap = ((y + .008 * fbm(4, 2, 30, 1, S)) % 1); M.relief(.004 * ss(.10, .092, lap) + .0015 * ss(.012, .0, e), ao=.6); tar = ss(.022, .008, np.abs(lap - .1) + .004 * fbm(6, 10, 90, .6, S)); M.col *= (1 - .45 * tar)[..., None]
    ex = np.abs((x - (row * 2.3) % 6 + 3) % 6 - 3); M.relief(.003 * ss(.0, .05, ex) , ao=.4); M.col *= (1 - .35 * ss(.018, .006, ex))[..., None]; M.ro = np.full((S, S), .82) - .25 * tar
    G = mat(spread('ph_gravel_floor_02', S, m, 9, K=6, mode='cut', sharp=8), S, m, depth=.03); even(G, .08, .9); tone_to(G, .2); G.g[:] = 1; G.a[:] = .1; f = fbm(10, 2, 12, .9, S); k = ss(1.35, 1.75, .55 * f + .5 * (G.h / .03) + 1.0 * fbm(12, 50, 330, .1, S) + .5 * ss(.35, .0, e)) * .9; M.fold(G, k); pool = ss(.2, 1.4, -f) * ss(-.5, 1.2, fbm(11, 2, 8, 1.3, S)); M.a = sat(.14 + .62 * pool * (1 - k)); M.ro = sat(M.ro - .1 * pool); return finish(M, crisp=.4)
