"""ROCK CARVED INTO TWO BANKS where the plain land looked like a smeared picture: the cutting north of the Skyline Viaduct (red) and the wall between the two roads at the hairpin of Reservoir Hill (grey-brown).
  tools/lock.sh node tools/land-heights.mjs /tmp/land.bin
  tools/lock.sh /opt/bvenv/bin/python tools/blender/map_carved.py /tmp/land.bin public/assets/map_carved.bin src/world/districts/carved.ts
Same tools as the canyon walls (map_canyon.py: net, carve, thin, dress), but the big shape is taken from the finished land: cliffs with ledges between them, never more than 5 m from the bank they stand for.
What a car can touch (the lowest 3 m) lies on the land. The land under the carved rock is not drawn (terrain.ts, veiled), it stays solid. carved.ts says where the pieces stand and which ground they cover."""
import sys, os, json, math, tempfile; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np; from scipy.ndimage import gaussian_filter1d, median_filter, minimum_filter1d, map_coordinates
LAND, PACK, TS = sys.argv[1:4]; n = 561; H = np.frombuffer(open(LAND, 'rb').read(), '<f4', n*n).reshape(n, n).astype(float)
def Y(x, z): return map_coordinates(H, [(np.asarray(z)+1120)/4, (np.asarray(x)+1120)/4], order=1, mode='nearest')
# strata: thickness, rock, pale veins. The red ones as in the canyon. The hill is of an older, greyer stone
RED = [[4.4, 0xa0613f, 0xc99a70], [2.2, 0x87513a, 0xb07c58], [5.2, 0xb57f55, 0xd6b083], [1.5, 0xcfb488, 0xe2cda6], [5.8, 0xa86a45, 0xcf9f74], [2.4, 0x8f5a40, 0xb88660], [4.6, 0xbd9062, 0xdcbd92], [1.4, 0x93604a, 0xb98a68]]
GREY = [[4.4, 0x867a68, 0xa99c84], [2.2, 0x6e6457, 0x8f8472], [5.2, 0x968871, 0xb8aa8e], [1.5, 0xaa9d84, 0xc6baa0], [5.8, 0x8a7c66, 0xaa9c82], [2.4, 0x73695b, 0x948876], [4.6, 0x9c8e76, 0xbaac90], [1.4, 0x7a6f60, 0x9a8e7a]]
SITES = {
    # foot line, running left to right for somebody in front of it; the foot itself is looked for from `out` metres before it, but between the two x of `hold` it is the line
    'skyline': dict(line=[(50, -500), (52, -476), (60, -462), (80, -458), (120, -458), (170, -458), (215, -458), (236, -457.5), (246, -455.5), (252, -452.7), (257, -450.9), (266, -450.6), (275, -450.6), (284, -451.5), (293, -454.5)], strata=RED, soil=None, seed=911, pieces=2, out=-.5, hold=(247, 290)),
    'hairpin': dict(line=[(672, -120), (663, -108), (652, -94), (642, -78), (633, -62), (626, -46), (621, -28), (619, -8), (616, 12), (611, 30), (601, 48), (590, 66)], strata=GREY, soil=('#87775f', '#6a5c48', '#86765c', '#686a44', '#84745c'), seed=1303, pieces=2, out=-5, hold=(0, 0)),
}
def noise(x, seed):
    i = np.floor(x); u = x-i; a = u*u*(3-2*u); h = lambda k: np.modf(np.abs(np.sin(k*127.1+seed*311.7)*43758.5453))[0]; return (h(i)*(1-a)+h(i+1)*a)*2-1
ss = lambda a, b, x: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a), 0, 1))
def curve(line, step):
    p = np.array(line, float); t = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); s = np.arange(0, t[-1], .5); q = np.stack([gaussian_filter1d(np.interp(s, t, p[:, k]), 9, mode='nearest') for k in (0, 1)], 1); l = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]); m = int(l[-1]/step); u = np.linspace(0, l[-1], m+1); return np.stack([np.interp(u, l, q[:, k]) for k in (0, 1)], 1), u
def wall(name, o):
    P, S = curve(o['line'], 2.0); T = np.gradient(P, axis=0); T = np.stack([gaussian_filter1d(T[:, k], 5, mode='nearest') for k in (0, 1)], 1); T /= np.linalg.norm(T, axis=1)[:, None]; N = np.stack([T[:, 1], -T[:, 0]], 1); d = np.arange(-9, 46, .5) # N = into the rock
    if (Y(*(P+N*12).T)-Y(*(P-N*4).T)).mean() < 0: raise SystemExit(name+': line runs the wrong way')
    y = Y(P[:, None, 0]+N[:, None, 0]*d, P[:, None, 1]+N[:, None, 1]*d); sl = np.gradient(y, .5, axis=1); f, t = np.zeros(len(P)), np.zeros(len(P))
    for i in range(len(P)):
        k = np.where((sl[i] > .55) & (d >= o['out']))[0]; a = k[0] if len(k) else 18; b = a
        while b+1 < len(d) and (sl[i, b+1] > .5 or (sl[i, b+1:b+9] > .5).any()): b += 1
        f[i] = np.clip(d[a], o['out'], 8); t[i] = np.clip(d[b], f[i]+4, f[i]+29)
    f = gaussian_filter1d(minimum_filter1d(median_filter(f, 7, mode='nearest'), 5, mode='nearest'), 1.5, mode='nearest')-.8; f = np.where((P[:, 0] > o['hold'][0]) & (P[:, 0] < o['hold'][1]), np.minimum(f, -1.3), f); f = gaussian_filter1d(f, 1.0, mode='nearest'); t = gaussian_filter1d(median_filter(t, 7, mode='nearest'), 2.5, mode='nearest')+.6; Q = P+N*f[:, None]; D = t-f; at = lambda e: Y(Q[:, 0]+N[:, 0]*e, Q[:, 1]+N[:, 1]*e); g = at(-1.0); rim = at(D); R = np.maximum(1.5, rim-g)
    e = np.minimum(np.arange(len(P)), np.arange(len(P))[::-1]); calm = ss(1, 9, e)*ss(5, 11, R); print(name, 'deep', D[::12].round().astype(int), 'high', R[::12].round().astype(int), 'foot', f[::12].round(1)); print(name, f'{S[-1]:.0f} m, up to {R.max():.0f} m high, {D.max():.0f} m deep')
    # three cliffs with ledges between them. No two places alike: each has a noise of its own
    q = np.stack([np.maximum(.06, b+a1*noise(S/w1, k)+.35*noise(S/14, k+9)) for k, (b, a1, w1) in enumerate(((.7, .9, 41), (.8, .9, 53), (.6, .7, 47)))]); q /= q.sum(0); c = np.stack([np.maximum(.10, b+.32*noise(S/w1, k+20)) for k, (b, w1) in enumerate(((.42, 37), (.38, 33), (.34, 45)))]); up = .13; c = c/c.sum(0)*(1-.09-3*up*.33); lean = .17; led = (1-.04-lean)*q; rows = [(-.02*np.ones_like(S)*0-1.2/np.maximum(D, 4), np.zeros_like(S)-1.2/R), (np.full_like(S, .04), np.full_like(S, .09))]; x, h = np.full_like(S, .04), np.full_like(S, .09)
    for k in range(3): h = h+c[k]*.5; x = x+lean/6; rows.append((x, h)); h = h+c[k]*.5; x = x+lean/6; rows.append((x, h)); x = x+led[k]; h = h+up*.33; rows.append((np.minimum(x, 1), np.minimum(h, 1)))
    hid = np.concatenate([(Q+N*.6)[3:-3], (Q+N*(D+1.0)[:, None])[3:-3][::-1]]); c0 = -1120+4*np.arange(561); X, Z = np.meshgrid(c0, c0); ins = np.zeros(X.shape, bool); a, b = hid, np.roll(hid, 1, 0) # ground that need not be drawn: whole cells inside this outline
    for (x1, z1), (x2, z2) in zip(a, b): ins ^= ((z1 > Z) != (z2 > Z)) & (X < (x2-x1)*(Z-z1)/((z2-z1) or 1e-9)+x1)
    gone = ins[:-1, :-1] & ins[1:, :-1] & ins[:-1, 1:] & ins[1:, 1:]; drawn = lambda x, z: ~gone[((z+1120)/4).astype(int), ((x+1120)/4).astype(int)]
    out, solid = [], []; bump = 1.0*noise(S/19, 77)+.5*noise(S/8, 78)
    for k, (x, h) in enumerate(rows):
        land = at(x*D); hy = g+h*R; hy = land+np.clip(hy-land, -3.6, 4.6); w = calm*(k > 1); off = -bump*w*(k < len(rows)-1); yy = np.where(k < 1, land-1.2, land*(1-w)+hy*w)+(.12 if 0 < k else 0); a = np.stack([Q[:, 0]+N[:, 0]*(x*D+off), yy, Q[:, 1]+N[:, 1]*(x*D+off)], 1); out.append(a); a[:, 1] = np.where(drawn(a[:, 0], a[:, 2]) & (k > 0) & (k < len(rows)-1), np.maximum(a[:, 1], Y(a[:, 0], a[:, 2])+.7*w+.1), a[:, 1]); b = a.copy(); b[:, 1] = land+(-1.2 if k < 1 else .06); b[:, [0, 2]] = Q+N*(x*D)[:, None]; solid.append(b)
    back = D+5.5; b = np.stack([Q[:, 0]+N[:, 0]*back, at(back)-.5, Q[:, 1]+N[:, 1]*back], 1); top = np.stack([Q[:, 0]+N[:, 0]*(D+1.6), at(D+1.6)+.10, Q[:, 1]+N[:, 1]*(D+1.6)], 1); out += [top, b]; solid += [top, b]
    r = lambda a: np.round(a, 3).tolist(); return dict(id=name, cut=False, cols=[dict(s=round(float(s), 3), n=r(N[i]), calm=float(calm[i]), g=round(float(g[i]), 3)) for i, s in enumerate(S)], rows=r(np.stack(out, 1)), ss=r(S), solid=r(np.stack(solid, 1))), hid
walls = []; hidden = {}
for k, o in SITES.items(): w, hidden[k] = wall(k, o); walls.append(w)
tmp = os.path.join(tempfile.gettempdir(), f'wl-carved{os.getpid()}.json'); json.dump({'strata': RED, 'walls': walls}, open(tmp, 'w')); sys.argv = ['map_canyon.py', tmp, PACK, TS]
import map_canyon as K; from map_canyon import *; os.unlink(tmp); K.GRAVEL = K.SAND # gravel of 3 m a picture is a woven cloth on a ledge as big as a house
items, where = [], []
for w in walls:
    o = SITES[w['id']]; K.C1, K.C2 = hexrgb(['#%06x' % l[1] for l in o['strata']]), hexrgb(['#%06x' % l[2] for l in o['strata']])
    if o['soil']: K.SLOPE, K.SLOPE2, K.TOP, K.TOP2, K.DUST = [np.array(rgb(c), float) for c in o['soil']]
    c = K.carve(K.net(w, o['seed']), o['seed']); a, b = c.h.shape; L = c.S[-1]; P = c.P.reshape(-1, 3); I = np.arange(a*b).reshape(a, b); q = [I[:-1, :-1].ravel(), I[1:, :-1].ravel(), I[1:, 1:].ravel(), I[:-1, 1:].ravel()]; F = np.concatenate([np.stack([q[0], q[1], q[2]], 1), np.stack([q[0], q[2], q[3]], 1)])
    tree = BVHTree.FromPolygons(P.tolist(), F.tolist()); fine = (cKDTree(P), None); m = o['pieces']
    for low, per in (('', 18.0), ('_lo', 4.6)):
        p, f = K.thin(P, F, per*L); _, near = fine[0].query(p); st = c.S[near//b][f]
        for j in range(m):
            s0, s1 = L*j/m, L*(j+1)/m; mid = st.mean(1); t = f[(mid >= s0-(1.5 if j else 9)) & (mid < s1+(1.5 if j < m-1 else 9))]; used, inv = np.unique(t, return_inverse=True); pp = p[used]; name = f"rg_cut_{w['id']}_{j}"
            if not low: org = np.round((pp.min(0)+pp.max(0))/2); org[1] = np.floor(pp[:, 1].min()); where.append((name, *[int(x) for x in org]))
            else: org = np.array([x for x in where if x[0] == name][0][1:], float)
            it, tr = K.dress(name+low, pp, inv.reshape(-1, 3), c, fine, tree, org, o['seed'], 12 if low else 28); items.append(it); print(name+low, tr, 'triangles')
write_pack(PACK, items); poly = lambda a: ', '.join(f'[{x:.0f}, {z:.0f}]' for x, z in a[::3])
open(TS, 'w').write("/** GENERATED by tools/blender/map_carved.py: rock carved into two banks (public/assets/map_carved.bin), where it stands and the ground it covers, which is not drawn there (terrain.ts). */\nexport const CARVED: readonly (readonly [name: string, x: number, y: number, z: number])[] = [\n"+''.join(f"  ['{a}', {x}, {y}, {z}],\n" for a, x, y, z in where)+'];\nexport const COVERED: readonly (readonly (readonly [number, number])[])[] = [\n'+''.join(f'  [{poly(hidden[k])}],\n' for k in SITES)+'];\n')
