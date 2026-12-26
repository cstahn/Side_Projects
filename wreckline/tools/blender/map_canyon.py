"""CANYON WALLS of Redrock: the rock you see in front of the big shape the game drives against.
  node tools/canyon-walls.mjs /tmp/walls.json      (the big shape: wallShape() in src/world/districts/redrock-land.ts, cut every 2 m)
  tools/lock.sh /opt/bvenv/bin/python tools/blender/map_canyon.py /tmp/walls.json public/assets/map_canyon.bin src/world/districts/redrock-walls.ts [wall ids...]
Writes rr_wall_<wall>_<n> and rr_wall_<wall>_<n>_lo (pieces about 230 m long, origin in their middle) and the list of where they stand.

How: every wall becomes a fine net (0.6 m). Beds break out and fall back by themselves, each with its own strength along the wall, so that none runs on for ever; every bed is split into
blocks of its own, some of them fallen out; joints cut down through several beds at uneven distances; now and then all beds step up or down (a fault). Then the net is thinned out to about 2 %
of its triangles, which keeps edges where the rock has edges. Light: normals of the fine net and shade traced against it, nothing painted.
The lowest 2.6 m above the ground stay within 15 cm of the collider (tests/canyon.test.ts)."""
import sys, os, json, math, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np; np.seterr(over="ignore")
from scipy.ndimage import gaussian_filter1d, gaussian_filter
from scipy.spatial import cKDTree
from props import *
from mathutils.bvhtree import BVHTree
T0 = time.time(); say = lambda *a: print(f'{time.time()-T0:6.1f}', *a, flush=True)
DATA = json.load(open(sys.argv[1])); STR = [(l[0], '#%06x' % l[1], '#%06x' % l[2]) for l in DATA['strata']]
ROCK, GRAVEL, SAND = LI('rock'), LI('gravel'), LI('sand')
PIECE, NET, HI, LO = 235.0, .42, 14.0, 3.5     # metres of a piece, width of the fine net, triangles per metre of wall near and far

# ------------------------------------------------------------------ noise
def h32(*k):
    h = np.zeros(np.broadcast(*k).shape, np.uint32)+np.uint32(374761393)
    for i, a in enumerate(k): h = (h ^ (np.asarray(a).astype(np.int64) & 0xffffffff).astype(np.uint32))*np.uint32(2654435761); h ^= h >> np.uint32(15); h *= np.uint32(2246822519); h ^= h >> np.uint32(13)
    return h
def rnd(*k): return h32(*k).astype(np.float64)/4294967296.0                                            # 0..1, always the same for the same numbers
def n1(x, seed):
    x = np.asarray(x, float); i = np.floor(x); u = x-i; a = u*u*(3-2*u); return (rnd(i, seed)*(1-a)+rnd(i+1, seed)*a)*2-1
def n3(p, size, seed, sy=1.0):
    q = p/size; q = np.stack([q[..., 0], q[..., 1]*sy, q[..., 2]], -1); i = np.floor(q); f = q-i; f = f*f*(3-2*f); o = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): w = (f[..., 0] if a else 1-f[..., 0])*(f[..., 1] if b else 1-f[..., 1])*(f[..., 2] if c else 1-f[..., 2]); o = o+w*rnd(i[..., 0]+a, i[..., 1]+b, i[..., 2]+c, seed)
    return o*2-1
def ss(a, b, x): t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)

# ------------------------------------------------------------------ beds
EDGE = np.cumsum([0]+[l[0] for l in STR]); ROUND = EDGE[-1]
def strata(y): q = np.mod(y+3.1, ROUND); k = np.clip(np.searchsorted(EDGE, q, 'right')-1, 0, len(STR)-1); return k, (q-EDGE[k])/(EDGE[k+1]-EDGE[k])
# for the shape the thick beds fall into two or three, never into equal parts
FINE = [0.0]; 
for i, l in enumerate(STR):
    cut = {4.4: (.38,), 5.2: (.55, .72), 5.8: (.3, .68), 4.6: (.62,)}.get(l[0], ()); FINE += [EDGE[i]+l[0]*c for c in cut]+[EDGE[i+1]]
FINE = np.array(FINE)
def beds(y): q = y+3.1; r = np.floor(q/ROUND); q = q-r*ROUND; k = np.clip(np.searchsorted(FINE, q, 'right')-1, 0, len(FINE)-2); return (r*40+k).astype(int), (q-FINE[k])/(FINE[k+1]-FINE[k]), FINE[k+1]-FINE[k]

class Wall: pass
def net(w, seed):
    """Fine net of a wall: places, height above the ground, metres along it, depth into it."""
    o = Wall(); C = w['cols']; s0 = np.array([c['s'] for c in C]); R = np.array(w['rows'], float); g = np.array([c['g'] for c in C]); n = np.array([c['n'] for c in C]); calm = np.array([c['calm'] for c in C]); d = NET*(.75 if w['cut'] else 1); S = np.linspace(0, s0[-1], int(s0[-1]/d)+1)
    at = lambda a: np.stack([np.interp(S, s0, a[:, k]) for k in range(a.shape[1])], 1) if a.ndim == 2 else np.interp(S, s0, a)
    rows = np.stack([at(R[:, k]) for k in range(R.shape[1])], 1); sd = np.array(w['solid'], float); sr = np.array(w['ss'])      # [columns, rows, 3]
    if not w['cut']: rows = np.concatenate([rows[:, :2], gaussian_filter1d(rows[:, 2:], 1.2, axis=0, mode='nearest')], 1)
    solid = np.stack([np.stack([np.interp(S, sr, sd[:, k, a]) for a in range(3)], 1) for k in range(R.shape[1])], 1); rows[:, :2] = solid[:, :2]; ground = np.interp(S, s0, g)
    if w['cut']: rows = solid
    else: b = ss(3.2, 6.5, solid[..., 1]-ground[:, None])[..., None]; rows = solid*(1-b)+rows*b                                  # what a car can touch is exactly the collider
    P, seg = [rows[:, 0]], [0.0]
    for k in range(rows.shape[1]-1): L = np.linalg.norm(rows[:, k+1]-rows[:, k], axis=1).mean(); m = max(2, int(round(L/d))); P += [rows[:, k]+(rows[:, k+1]-rows[:, k])*(j/m) for j in range(1, m+1)]; seg += [k+j/m for j in range(1, m+1)]
    o.P = np.stack(P, 1); o.seg = np.array(seg); o.S = S; o.n = at(n); o.n /= np.linalg.norm(o.n, axis=1)[:, None]; o.g = np.interp(S, s0, g); o.calm = np.interp(S, s0, calm); o.cut = w['cut']; o.nr = rows.shape[1]; o.id = w['id']; o.foot = rows[:, 0]
    Q = o.P.copy(); f = gaussian_filter1d(Q, 1.1, axis=1, mode='nearest'); k = ss(3.2, 5.2, Q[..., 1]-o.g[:, None])[..., None]*ss(.02, .3, (o.nr-1-o.seg))[None, :, None]; o.P = Q*(1-k)+f*k      # no knife edges to begin with
    return o
def normals(P):
    a = np.gradient(P, axis=0); b = np.gradient(P, axis=1); n = np.cross(a, b); return n/np.maximum(np.linalg.norm(n, axis=-1), 1e-9)[..., None]
def carve(o, seed):
    P, S = o.P, o.S[:, None]; N = normals(P); out = np.stack([-o.n[:, 0], np.zeros(len(o.S)), -o.n[:, 1]], 1)[:, None]; 
    if (N*out).sum(-1).mean() < 0: raise SystemExit('net is inside out')
    big = np.stack([gaussian_filter(N[..., k], (4, 2)) for k in range(3)], -1); big /= np.linalg.norm(big, axis=-1)[..., None]; h = P[..., 1]-o.g[:, None]; steep = 1-ss(.5, .8, big[..., 1]); low = ss(3.1, 5.6, h) if not o.cut else ss(2.7, 4.2, h); depth = ((P-o.foot[:, None])*-out).sum(-1)
    # where the beds lie: they rise and sink gently, and now and then the whole pile is broken and stands higher on one side
    s = o.S; jump = np.zeros_like(s); x = 40.0; k = 0
    while x < s[-1]-20: jump += (rnd(k, seed+3)*2-1)*1.5*ss(-1.2, 1.2, s-x); x += 45+75*rnd(k, seed+4); k += 1
    yb = P[..., 1]+1.5*n1(S/83, seed+1)+.55*n1(S/24, seed+2)+.16*n1(S/7, seed+5)+jump[:, None]+.10*depth*n1(S/140, seed+6); B, t, thick = beds(yb); Sb = np.broadcast_to(S, B.shape); D = np.zeros_like(yb); fresh = np.zeros_like(yb); crack = np.zeros_like(yb); amp = .5 if o.cut else 1.0
    for b in np.unique(B):
        q = B == b; sq, tq, th = Sb[q], t[q], thick[q][0]; r = lambda i: float(rnd(int(b), seed+i)); live = ss(-.45, .35, n1(sq/(34+40*r(11)), seed+int(b)*3+12)); slab = min(1, th/2.7); d = math.copysign(.35+1.0*abs(r(13)*2-1), r(13)-.5)*live*slab      # thin beds stay near the others, or they turn into blades
        w = (3.2+2.2*th)*np.exp(.75*(rnd(np.arange(900), int(b), seed+14)*2-1)); e = np.cumsum(w)-r(15)*8; i = np.searchsorted(e, sq); lo = np.where(i > 0, e[np.maximum(i-1, 0)], -99); u = (sq-lo)/w[i]; near = np.minimum(sq-lo, e[i]-sq); side = np.where(sq-lo < e[i]-sq, i, i+1)
        v = rnd(i, int(b), seed+16); d += (v*2-1)*.75*(.45+.55*slab)+(rnd(i, int(b), seed+17)*2-1)*.9*(u-.5)                                   # every block a little out or back, and turned
        gone = v < .13; d -= gone*(1.1+.8*rnd(i, int(b), seed+18))*ss(0, .25, tq+.25); fresh[q] += gone*.6                        # some have come down
        j = (.25+1.1*rnd(side, int(b), seed+19)**2)*np.exp(-(near/(.25+.3*rnd(side, seed+20)))**2)*(rnd(side, int(b), seed+21) > .3); d -= j; crack[q] = j   # joints
        e2 = min(.7, .7/th); lip = np.maximum(0, np.abs(tq*2-1)-(1-e2))/e2; d -= .42*lip**2*(.4+.6*live)+.3*(tq*th < .28); D[q] = d
    x = 9.0; k = 0                                                                                                              # long joints through many beds, 7 to 45 m apart
    while x < s[-1]: a = x+1.6*n1(P[..., 1]/6, seed+30+k); y0 = 40*rnd(k, seed+31)-6+o.g.min(); D -= (.6+1.5*rnd(k, seed+32))*np.exp(-(np.abs(Sb-a)/(.35+.6*rnd(k, seed+33)))**1.5)*ss(0, 3, P[..., 1]-y0)*ss(0, 5, y0+9+22*rnd(k, seed+34)-P[..., 1]); x += 7+38*rnd(k, seed+35)**2; k += 1
    D += .8*n3(P, 13, seed+40)+.26*n3(P, 4.3, seed+41, 1.5)+.12*n3(P, 1.7, seed+42, 1.6)
    # slopes: gravel in runnels, stones that came to rest
    lie = .4*n3(P, 6, seed+50)+.16*n3(P, 1.8, seed+51); r2 = seed+60; cell = 3.4; along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2).mean(0))])[None, :]
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1): a = np.floor(S/cell)+dx; c = np.floor(along/cell)+dy; R = .5+1.1*rnd(a, c, r2)**3; q = np.sqrt((S-(a+rnd(a, c, r2+1))*cell)**2+(along-(c+rnd(a, c, r2+2))*cell)**2)/R; lie = np.maximum(lie, (rnd(a, c, r2+3) > .7)*.8*R*np.sqrt(np.maximum(0, 1-q**2.6))*1.0)
    end = ss(0, .8, o.nr-1-o.seg)[None, :]; rim = np.where(o.seg > o.nr-2, .4, 1.0)[None, :]*(np.where(o.seg > o.nr-3.2, .55, 1.0)[None, :] if o.cut else 1)
    k = o.calm[:, None]*end; move = steep*D*amp*rim+(1-steep)*lie*(.18 if o.cut else 1); foot = np.clip(.075*np.clip(D+.4, -1, 1)+.03*n3(P, 1.3, seed+43), -.07, .075)*ss(-.6, .5, h)-.22*np.minimum(1, crack)*ss(0, 1, h)-(0 if o.cut else .04); dirn = big*steep[..., None]+np.array([0, 1.0, 0])*(1-steep[..., None]); dirn[..., 1] *= .55*steep+(1-steep); m = k*(low*move+(1-low)*foot)
    o.P = P+dirn*m[..., None]; f = np.stack([gaussian_filter(o.P[..., k], .62) for k in range(3)], -1); w = (low*np.minimum(1, end*1.0))[..., None]; o.P = o.P*(1-w)+f*w; o.N = normals(np.stack([gaussian_filter(o.P[..., k], .9) for k in range(3)], -1)); o.yb = yb; o.h = h; o.fresh = fresh*steep*low; o.steep = steep; o.depth = ((o.P-o.foot[:, None])*-out).sum(-1); return o

# ------------------------------------------------------------------ thinning and dressing
def thin(P, F, tris):
    me = bpy.data.meshes.new('r'); me.from_pydata(P.tolist(), [], F.tolist()); ob = bpy.data.objects.new('r', me); bpy.context.collection.objects.link(ob); d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, tris/len(F)); d.use_collapse_triangulate = True; dg = bpy.context.evaluated_depsgraph_get(); dg.update(); ev = ob.evaluated_get(dg); q = ev.to_mesh(); q.calc_loop_triangles()
    p = np.array([v.co[:] for v in q.vertices]); f = np.array([t.vertices[:] for t in q.loop_triangles]); ev.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); return p, f
def hexrgb(a): return np.array([rgb(c) for c in a], float)
C1, C2 = hexrgb([l[1] for l in STR]), hexrgb([l[2] for l in STR]); DUST = np.array(rgb('#b48a62'), float)
SLOPE, SLOPE2, TOP, TOP2 = [np.array(rgb(c), float) for c in ('#ad7853', '#85593f', '#b37a54', '#8a5a3e')]
DIRS = None
def shade(tree, p, n, rays, dist, floor):
    """Share of the sky half above a corner that is free, 0..1."""
    k = np.arange(rays)+.5; u = k/rays; ph = k*2.399963; r = np.sqrt(u); L = np.stack([r*np.cos(ph), r*np.sin(ph), np.sqrt(1-u)], 1); out = np.empty(len(p))
    for i in range(len(p)):
        nn = n[i]; t = np.cross(nn, (0, 0, 1) if abs(nn[2]) < .9 else (1, 0, 0)); t /= np.linalg.norm(t); W = L@np.stack([t, np.cross(nn, t), nn]); o = Vector((p[i]+nn*.06).tolist()); occ = 0.0
        for w in W.tolist():
            hit = tree.ray_cast(o, w, dist)[3]
            if hit is None and w[1] < -.05: q = (floor[i]-o.y)/w[1]; hit = q if 0 < q < dist else None
            if hit is not None: occ += 1-.75*hit/dist
        out[i] = 1-occ/rays
    return out
def dress(name, P, F, o, fine, tree, origin, seed, rays):
    """Triangles of one piece -> pack mesh: rock on what is steep, rubble on slopes, sand on top."""
    kd, idx = fine; _, near = kd.query(P); i, j = np.unravel_index(near, o.h.shape); nv = o.N[i, j]; s = o.S[i]+((P-o.P[i, j])*np.stack([-o.n[i, 1], np.zeros(len(i)), o.n[i, 0]], 1)).sum(1); g = o.g[i]; h = P[:, 1]-g; yb = o.yb[i, j]+(P[:, 1]-o.P[i, j][:, 1]); dep = o.depth[i, j]
    tri = P[F]; fn = np.cross(tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0]); ar = np.linalg.norm(fn, axis=1); keep = ar > 1e-6; F, tri, fn = F[keep], tri[keep], fn[keep]/ar[keep][:, None]
    along = np.stack([-o.n[i, 1], o.n[i, 0]], 1); tn = along[F].mean(1); inn = o.n[i][F].mean(1); a_s = np.abs(fn[:, 0]*tn[:, 0]+fn[:, 2]*tn[:, 1]); a_n = np.abs(fn[:, 0]*inn[:, 0]+fn[:, 2]*inn[:, 1]); up = fn[:, 1]; back = o.seg[j][F].mean(1) > o.nr-2.35
    kind = np.where((up > .74) & (h[F].mean(1) > 1.5), np.where(back & (up > .8), 3, 2), np.where(a_s > a_n*1.6, 1, 0))                          # 0 face, 1 side of a block, 2 rubble, 3 top
    v = F.reshape(-1); kv = np.repeat(kind, 3); fv = np.repeat(fn, 3, 0); n = nv[v].copy(); bad = (n*fv).sum(1) < .66; n[bad] = fv[bad]; n /= np.linalg.norm(n, axis=1)[:, None]; p = P[v]
    ao = shade(tree, P, nv, rays, 9.0, g)[v]; ao = np.clip(ao, 0, 1)**1.15
    k, _t = strata(yb[v]); c1, c2 = C1[k], C2[k]; big = 1+.13*n3(p, 17, seed+70, 1.4)+.09*n3(p, 5, seed+71, .35); streak = 1-.20*np.maximum(0, n1(s[v]/2.3, seed+72))*ss(-.1, .5, n1(s[v]/31, seed+73)); fr = o.fresh[i, j][v][:, None]; c1 = c1*(big*streak)[:, None]; c1 = c1*(1-fr*.35)+np.array([205, 150, 105.])*fr*.35
    d = np.clip(np.maximum(.75*(1-ss(-.2, 1.8, h[v])), .75*ss(.45, .8, n[:, 1])), 0, 1)[:, None]; c1 = c1*(1-d)+DUST*d*big[:, None]; c2 = c2*(1-d*.6)+DUST*d*.6
    q2, q3 = kv == 2, kv == 3; c1[q2] = SLOPE*big[q2][:, None]; c2[q2] = SLOPE2; c1[q3] = TOP*big[q3][:, None]; c2[q3] = TOP2; lay = np.where(q2, GRAVEL, np.where(q3, SAND, ROCK))
    slip = rnd(seed, 80)*3; us, vs = (21.0, 17.0) if not o.cut else (17.0, 14.0); uv = np.where((kv == 0)[:, None], np.stack([s[v]/us+slip, yb[v]/vs+slip*.7], 1), np.where((kv == 1)[:, None], np.stack([dep[v]/us+slip+.37, yb[v]/vs+slip*.7], 1), np.stack([p[:, 0], p[:, 2]], 1)/np.where(q3, 7.0, 3.4)[:, None]))
    m = Mesh(name); m.P = (p-origin).tolist(); m.N = n.tolist(); m.C = [tuple(int(x) for x in c) for c in np.clip(c1, 0, 255)]; m.C2 = [(*[int(x) for x in c], int(l)) for c, l in zip(np.clip(c2, 0, 255), lay)]; m.M = [(MATTE, 10, 0, 0)]*len(p); m.UV = (uv-np.floor(uv.reshape(-1, 3, 2).min((0, 1)))).tolist(); m.A_ = ao
    it = m.finish(ao=False); key = {}      # finish() joins equal corners: bring the shade along
    for a, b in zip(it['I'].tolist(), ao.tolist()): key[a] = b
    it['A'] = np.array([int(255*max(.10, min(1, key[a]))) for a in range(len(it['P']))], np.uint8); return it, len(F)

if __name__ == '__main__':
    pack, ts, only = sys.argv[2], sys.argv[3], sys.argv[4:]; items, where = [], []
    for wi, w in enumerate(DATA['walls']):
        if only and w['id'] not in only: continue
        seed = 100+wi*131; o = carve(net(w, seed), seed); a, b = o.h.shape; L = o.S[-1]; P = o.P.reshape(-1, 3); I = np.arange(a*b).reshape(a, b); q = [I[:-1, :-1].ravel(), I[1:, :-1].ravel(), I[1:, 1:].ravel(), I[:-1, 1:].ravel()]; F = np.concatenate([np.stack([q[0], q[1], q[2]], 1), np.stack([q[0], q[2], q[3]], 1)])
        say(w['id'], f'{L:.0f} m, net {a} x {b}'); tree = BVHTree.FromPolygons(P.tolist(), F.tolist()); fine = (cKDTree(P), None); n = max(1, round(L/PIECE)); k = .62 if o.cut else 1
        for low, per in (('', HI*k), ('_lo', LO*k)):
            p, f = thin(P, F, per*L); kd = fine[0]; _, near = kd.query(p); sv = o.S[near//b]; st = sv[f]
            for c in range(n):
                s0, s1 = L*c/n, L*(c+1)/n; mid = st.mean(1); t = f[(mid >= s0-(1.5 if c else 9)) & (mid < s1+(1.5 if c < n-1 else 9))]; used, inv = np.unique(t, return_inverse=True); pp = p[used]; ff = inv.reshape(-1, 3)
                name = f"rr_wall_{w['id']}_{c}"
                if not low: org = np.round((pp.min(0)+pp.max(0))/2); org[1] = np.floor(pp[:, 1].min()); where.append((name, *[int(x) for x in org]))
                else: org = np.array([x for x in where if x[0] == name][0][1:], float)
                it, tr = dress(name+low, pp, ff, o, fine, tree, org, seed, 12 if low else 28); items.append(it)
            say(w['id']+low, len(f), 'triangles in', n, 'pieces', sum(len(i['P']) for i in items[-n:]), 'corners')
    b = [i for i in items if '_bench' in i['name']]; items = [i for i in items if '_bench' not in i['name']]; at = {a: np.array(p, float) for a, *p in where}      # the three quarry faces are always seen together: one mesh
    if b:
        names = [a for a in at if '_bench' in a]; org = np.round(np.mean([at[a] for a in names], 0)); where = [w for w in where if w[0] not in names]+[('rr_wall_bench', *[int(x) for x in org])]
        for tail in ('', '_lo'):
            g = [i for i in b if i['name'].endswith('_lo') == bool(tail)]; n = np.cumsum([0]+[len(i['P']) for i in g]); one = {k: np.concatenate([i[k] for i in g]) for k in ('N', 'C', 'M', 'C2', 'UV', 'A')}; one['P'] = np.concatenate([i['P']+(at[i['name'].removesuffix('_lo')]-org) for i in g]).astype(np.float32); one['I'] = np.concatenate([i['I']+q for i, q in zip(g, n)]).astype(np.uint32); items.append(dict(one, name='rr_wall_bench'+tail, meta={}, n16=False))
    write_pack(pack, items); open(ts, 'w').write("/** GENERATED by tools/blender/map_canyon.py: the carved walls of public/assets/map_canyon.bin and where they stand. */\nexport const CANYON: readonly (readonly [name: string, x: number, y: number, z: number])[] = [\n"+''.join(f"  ['{a}', {x}, {y}, {z}],\n" for a, x, y, z in where)+'];\n')
