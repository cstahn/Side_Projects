"""Shared by PICO and the City pod (hatch): form preview, crisp blisters, bucket seat, small helpers on top of kit_a."""
import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit_a import *

PA = Style('#ffffff', PAINT, .9); PB = Style('#ffffff', PAINT2, .9); BLK = Style('#060607', MATTE, .86); TRIM = Style('#0b0b0c', MATTE, .35); RUB = Style('#0a0a0b', MATTE, .12); CARB = Style('#101012', CARBON_K, .85); GRL = Style('#101012', GRILLE_K, .4); GLS = Style('#1a2026', GLASS, 1.0); LEN = Style('#ffffff', LENS_K, 1.0)
MAT = lambda col, g=.3: Style(col, MATTE, g); MET = lambda col, g=.6: Style(col, METAL, g); CAB = lambda col, g=.2: Style(col, CABIN_K, g)
LED = Style('#eef5ff', HEAD, .9, .9); TLED = Style('#ff1d14', TAIL, .85, .6)
R = lambda *p: dict(enumerate(p))

def crown(a, b, t, p=2.2, q=2.0):
    """A row between the middle row a and the rail row b, at share t of the way out."""
    return {i: (b[i][0]*t, a[i][1]+(b[i][1]-a[i][1])*t**p, a[i][2]+(b[i][2]-a[i][2])*t**q) for i in a}

def blister(line, h=.04, r=.03, back=.6, low=None):
    """Box flare: inside the closed outline (side view) the metal stands h further out, with one even step of width r along the whole outline."""
    L = np.asarray(line, float)
    def f(P, N):
        X = SIDE.to2(P); D = np.zeros_like(P); ok = (X >= L.min(0)-r).all(1) & (X <= L.max(0)+r).all(1) & (N[:, 0] > .12) & (P[:, 0] > .3); i = np.nonzero(ok)[0]
        if not len(i): return D
        d = np.concatenate([seg_dist(X[i[a:a+20000]], L, True)[0] for a in range(0, len(i), 20000)]); s = np.where(inside(X[i], L), d, -d); D[i, 0] = (h(X[i]) if callable(h) else h)*nsm5(s/r+.5)*nsm((N[i, 0]-.12)/.35); return D
    return f

def offs(line, d):
    """Open line moved sideways by d."""
    t = np.gradient(line, axis=0); t /= np.maximum(np.linalg.norm(t, axis=1), 1e-9)[:, None]; return line+np.stack([-t[:, 1], t[:, 0]], 1)*d

def form(S, wheels, out, name):
    """The bare smooth surface as a pack, for judging form: python car_x.py out.bin --form"""
    c = Car(name, r=wheels[0][3], r2=wheels[1][3], zF=wheels[0][1], zR=wheels[1][1], track=2*wheels[0][0]); g = S.G; k = 2; n = S.n; F = np.stack([g[:, i:i+k+1:k, :][:, :, 0:n:k] for i in range(0, n, k)], 0) if False else None
    m = c.m; f, d = MET('#b4b7bd', .78), MAT('#0b0b0d', .8); cs = [(x, z, r) for x, z, w, r in wheels]
    for q in range(len(g)):
        for i in range(0, n, k):
            for j in range(0, n, k):
                a = [g[q, i, j], g[q, i+k, j], g[q, i+k, j+k], g[q, i, j+k]]; p = S.P[a]; mid = p.mean(0)
                if any(mid[0] > .45 and math.hypot(mid[2]-z, mid[1]-r) < r+.045 for x, z, r in cs): continue
                if np.cross(p[2]-p[0], p[3]-p[1])@S.N[a[0]] < 0: a = a[::-1]
                c.sides = (1, -1); c.p = 0; c.face(S.P[a].tolist(), S.N[a].tolist(), PA)
    for part, (x, z, w, r) in zip(('wheelFR', 'wheelRR'), wheels): c.part(part, (x, r, z), both=True); tyre(c, (x, r, z), r, w, r*.76); wheel_lo(c, (x, r, z), r-.004, w-.004, r*.76, f, d, seg=30)
    write_pack(out, [c.done().finish(ao=False, n16=True)])

def driver(c, seat, wheel, **o):
    """The dummy into this car; one side only."""
    import dummy
    old = c.sides, c.mat; c.sides = (1,); c.mat = None; n = c.m.tris(); c.part('shell', both=False)
    for P, N, I, st in dummy.parts(seat, wheel, **o):
        P = P.tolist(); N = N.tolist()
        for f in I.tolist(): c.tri([P[i] for i in f], [N[i] for i in f], st)
    c.sides, c.mat = old; return c.m.tris()-n

def bucket(c, x, z, y, st, shell, k=1.0, w=.235, lean=20, belts=None):
    """Racing seat: one deep shell from the thigh support to the head, cloth inside, hard gloss shell outside. (x, y, z) = middle of the cushion's top."""
    old = c.mat; c.mat = Matrix.Translation((x, y, z)) if old is None else old @ Matrix.Translation((x, y, z)); a = math.radians(lean); T = V((0, math.cos(a), math.sin(a))); B = V((0, 0, 1))
    # centre line: (height, depth) of the padding, half width, how far the wings come forward
    L = [((.030, -.265), w*.86, .030, V((0, 1, .15))), ((.012, -.12), w*.90, .075, V((0, 1, .0))), ((-.005, .06), w*.86, .105, V((0, .85, -.35))), ((.07, .175), w*.80, .120, V((0, .45, -.85)))]
    for h, ww, g in ((.20, .84, .120), (.36, .96, .120), (.50, 1.06, .110), (.62, .92, .085), (.70, .60, .070), (.80, .56, .085), (.87, .46, .060)): q = T*h*k; L.append(((q.y+.02, q.z+.115), w*ww, g, V((0, .30, -.95))))
    U = [(-1.0, 1.0), (-.93, .82), (-.72, .20), (-.36, .02), (0, 0), (.36, .02), (.72, .20), (.93, .82), (1.0, 1.0)]
    I = []; O = []
    for (yy, zz), ww, g, n in L:
        n = n.normalized(); I.append([V((u*ww, yy, zz))+n*(g*v) for u, v in U]); O.append([V((u*(ww+.022), yy, zz))+n*(g*v*1.02-.028) for u, v in U])
    c.grid(I, st, smooth=60, flip=False); c.grid(O, shell, smooth=60, flip=True); r = [[i[0], o[0]] for i, o in zip(I, O)]; c.grid(r, shell, flip=False, smooth=60); r = [[i[-1], o[-1]] for i, o in zip(I, O)]; c.grid(r, shell, flip=True, smooth=60); c.grid([I[-1], O[-1]], shell, flip=False, smooth=60); c.grid([I[0], O[0]], shell, flip=True, smooth=60)
    if belts:
        for s in (1, -1): strip(c, [T*h*k+V((s*xx, .02, .115-d)) for h, xx, d in ((.58, .075, .012), (.40, .080, .030), (.20, .060, .032), (.08, .03, .03))], V((0, .3, -1)), .045, .006, belts)
    c.mat = old

def skin_of(name, cage, features, skin, body, car, log, refine=260, quick=False):
    """Surface, cuts and sheet metal. In --quick mode the result is kept, so that work on lamps, wheels and cabin starts in a second (the key is the code of the shape itself)."""
    import inspect, hashlib, pickle, tempfile
    src = ''.join(inspect.getsource(f) for f in (cage, features, body))+repr(car.shape_key)+inspect.getsource(sys.modules['kit_a'])[:0]; f = os.path.join(tempfile.gettempdir(), f'wl-skin-{name}-{hashlib.md5(src.encode()).hexdigest()[:12]}.pkl')
    if quick and os.path.exists(f):
        d = pickle.load(open(f, 'rb')); S = Surface.__new__(Surface); S.__dict__.update(d['S']); S.features = []; S.tree(); k = Skin.__new__(Skin); k.S = S; k.lo = False; k.lines = d['lines']; m = car.m
        for q in ('P', 'N', 'C', 'M', 'C2', 'UV'): setattr(m, q, d['m'][q])
        log('skin from the store'); return S, k, d['ret']
    S = Surface(cage(), level=5, features=features); log(f'surface, misses its points by {S.err*1000:.1f} mm, {S.P.min(0).round(3)} {S.P.max(0).round(3)}')
    k = skin(S); log(f'{len(k.bm.faces)} faces'); ret = body(car, S, k); log(f'cut, {len(k.bm.faces)} faces'); q = k.tidy(); log(f'{q} splinters welded, {len(k.bm.faces)} faces'); k.exact(); q = k.refine(2.5, 0 if quick else refine); log(f'{q} edges refined, error before: '+' '.join(f'{k.worst[min(len(k.worst)-1, i)]:.1f}' for i in (0, 50, 100, 200, 400, 800, 1600)))
    build_skin(k, car); log(f'skin {car.m.tris()} triangles')
    if quick: g = {a: b for a, b in S.__dict__.items() if a not in ('bvh', 'features', 'last')}; pickle.dump(dict(S=g, lines=k.lines, ret=ret, m={q: getattr(car.m, q) for q in ('P', 'N', 'C', 'M', 'C2', 'UV')}), open(f, 'wb'))
    return S, k, ret

def ribbon(c, pts, outs, h, d, st, closed=False):
    """Cheapest light guide: a flat roof of two strips (4 triangles per step)."""
    n = len(pts); W = []; pts = [V(p) for p in pts]
    for i, p in enumerate(pts):
        a, b = (pts[(i-1) % n], pts[(i+1) % n]) if closed else (pts[max(i-1, 0)], pts[min(i+1, n-1)]); t = (b-a).normalized(); w = V(outs[i] if isinstance(outs, list) else outs); w = (w-t*w.dot(t)).normalized(); v = w.cross(t).normalized(); W.append([p+v*h/2, p+w*d, p-v*h/2])
    if closed: W.append(W[0])
    c.grid(W, st, smooth=80, flip=True)

def on_skin(S, view, line, depth):
    """Closed outline -> points under the skin and their outward directions (for rings of light)."""
    P = []; W = []
    for a, b in line: p, n = view.at(S, a, b, depth); P.append(p); W.append(view.dir(p))
    return P, W

def lathe_z(c, M, prof, seg, sts):
    """Turned shape on a frame: prof = [(r, height), ...]; sts = style per band."""
    R_ = [[M @ V((r*math.cos(2*math.pi*j/seg), r*math.sin(2*math.pi*j/seg), h)) for j in range(seg)] for r, h in prof]; c.grid(R_, sts[0], close=True, smooth=45, flip=True, colfn=lambda i, j: sts[min(i, len(sts)-1)])

def thin(k, tris, border=2.5):
    """For far versions: take corners out of the finished skin, the least visible first, until the half body has `tris` triangles. Borders between pieces keep their shape, corners of drawn lines stay."""
    from mathutils.geometry import closest_point_on_tri
    bm = k.bm; pl = k.pl; bmesh.ops.triangulate(bm, faces=bm.faces[:], quad_method='SHORT_EDGE'); bm.normal_update()
    vis = lambda f: k.pans[f[pl]].kind != 'hole'
    for rnd in range(60):
        n = sum(1 for f in bm.faces if vis(f))
        if n <= tris: break
        C = []
        rim = {v: [e for e in v.link_edges if len(e.link_faces) != 2 or e.link_faces[0][pl] != e.link_faces[1][pl]] for v in bm.verts}
        for a in bm.verts:
            r = rim[a]; mid = abs(a.co.x) < 1e-6
            if r:
                if len(r) != 2: continue
                p, q = r[0].other_vert(a), r[1].other_vert(a); goals = [p, q]; off = ((p.co+q.co)/2-a.co); u = (q.co-p.co).normalized(); w = a.co-p.co; dev = (w-u*w.dot(u)).length*border
                if mid and len({e.link_faces[0][pl] for e in r}) > 0 and any(len(e.link_faces) == 2 for e in r): continue
            else: goals = [e.other_vert(a) for e in a.link_edges]; dev = 0
            best = None
            for b in goals:
                if mid and abs(b.co.x) > 1e-6: continue
                T = []; ok = True
                for f in a.link_faces:
                    if b in f.verts: continue
                    vs = [b if v is a else v for v in f.verts]; m = (vs[1].co-vs[0].co).cross(vs[2].co-vs[0].co); l = m.length; e_ = max((vs[i].co-vs[i-1].co).length for i in range(3)); nn = (vs[0][k.nl]+vs[1][k.nl]+vs[2][k.nl]).normalized()
                    if l < .04*e_*e_ or m.dot(nn) < .75*l: ok = False; break
                    T.append((vs, 1-m.dot(nn)/l))
                if not ok or not T: continue
                d = min((closest_point_on_tri(a.co, *(v.co for v in vs))-a.co).length for vs, _ in T); c = max(d, dev)+.03*max(x for _, x in T)+.012*(a.co-b.co).length
                if best is None or c < best[0]: best = (c, b)
            if best: C.append((best[0], a, best[1]))
        C.sort(key=lambda x: x[0]); used = set(); tm = {}
        for c, a, b in C[:max(4, min(len(C)//3, (n-tris)//2+1))]:
            if a in used or b in used: continue
            tm[a] = b; used.add(a); used.add(b)
            for v in (a, b):
                for e in v.link_edges: used.add(e.other_vert(v))
        if not tm: break
        bmesh.ops.weld_verts(bm, targetmap=tm); bm.normal_update()
    return sum(1 for f in bm.faces if vis(f))

def plan(front, side, rear, C):
    """The outline of the car from above for the ring rows: front = first points, side = {column: (x, z)}, rear = last points. Returns f(d front, d side, d rear) -> the outline pulled inwards square to itself (no folds at the corners)."""
    P = {c: q for c, q in enumerate(front)}; P.update(side); n = len(rear); P.update({C-n+1+j: q for j, q in enumerate(rear)}); K = sorted(P); A = np.array([P[c] for c in K], float); B = np.concatenate([A[1:2]*[-1, 1], A, A[-2:-1]*[-1, 1]]); t = B[2:]-B[:-2]; t /= np.linalg.norm(t, axis=1)[:, None]; N = np.stack([-t[:, 1], t[:, 0]], 1); N *= np.sign((N*A).sum(1))[:, None]
    def f(df, ds, dr):
        w = np.abs(N[:, 0])**1.5; d = w*ds+(1-w)*np.where(A[:, 1] < 0, df, dr); Q = A-N*d[:, None]; Q[0, 0] = Q[-1, 0] = 0; return {c: q for c, q in zip(K, Q.tolist())}
    return f

def fair(k):
    """Far versions: light from the fair surface, not from a crease that a lonely corner happens to sit on."""
    for v in k.bm.verts: v[k.nl] = v[k.ml].normalized()

# ------------------------------------------------------------------ v0.2.1: what shows from behind, from below and with a door open
UND0 = Style('#26282c', MATTE, .22); UND1 = Style('#40434a', MATTE, .38); UND2 = Style('#5b5f67', MATTE, .42); SOOT = Style('#1c1917', MATTE, .1); GEAR = Style('#777a80', METAL, .5); PIPE = Style('#8f8880', METAL, .62); EDGE = Style('#a4a8ae', METAL, .6)
BAY0 = Style('#3a3c42', MATTE, .2); BAY1 = Style('#4a4d54', MATTE, .4); CARD = Style('#696b72', CABIN_K, .25); CARD2 = Style('#8f887f', CABIN_K, .2); SILL = Style('#6f7278', METAL, .5); BRIGHT = Style('#92959b', MATTE, .94)
LIFT = {UND0.col: 105, UND1.col: 125, UND2.col: 130, GEAR.col: 120, PIPE.col: 120, BAY0.col: 95, BAY1.col: 110, CARD.col: 210, CARD2.col: 210, SILL.col: 110, (29, 30, 33): 60, (43, 45, 49): 90, (164, 168, 174): 130, BRIGHT.col: 160}
def lift(o, tyre=110):
    """The shade is baked on a whole car standing on the road. What only shows on an open or upturned car keeps some light, and the tread stays dark grey under the bumper."""
    A = o['A'].astype(float); B = A.copy(); k = o['M'][:, 0] == RUBBER; B = np.where(k, tyre+(255-tyre)/255*A, B)
    for col, f in LIFT.items(): k = (o['C'] == np.array(col)).all(1); B = np.where(k, f+(255-f)/255*A, B)
    o['A'] = B.astype(np.uint8); return o
def quad(c, q, st, out):
    """Flat piece that faces `out`."""
    q = [V(p) for p in q]; n = V((0, 0, 0))
    for i in range(len(q)): n += q[i].cross(q[(i+1) % len(q)])
    c.face(q if n.dot(V(out)) >= 0 else q[::-1], None, st)
def plank(c, x0, x1, z0, z1, y, st, d=.010, e=.014, y1=None):
    """Pressed panel under the floor: its face d below y, with a slanted rim e wide. y1 = height of the floor at z1."""
    y1 = y if y1 is None else y1; A = [V((x0, y, z0)), V((x1, y, z0)), V((x1, y1, z1)), V((x0, y1, z1))]; B = [V((x0+e, y-d, z0+e)), V((x1-e, y-d, z0+e)), V((x1-e, y1-d, z1-e)), V((x0+e, y1-d, z1-e))]; quad(c, B, st, (0, -1, 0)); m = sum(A, V((0, 0, 0)))/4
    for i in range(4): j = (i+1) % 4; quad(c, [A[i], A[j], B[j], B[i]], st, (A[i]+A[j])/2-m-V((0, .05, 0)))
def blades(c, top, low, half, fins, k=.75, bow=.05, t=.010, drop=.02, rows=4, floor=Style('#1d1e21', MATTE, .45), blade=Style('#2b2d31', MATTE, .88)):
    """Diffuser: a floor that rises to the bumper, upright blades with bright rear edges. top, low = (y, z) of its ends, half = (half width at the top, at the low end). Part and sides must be set."""
    (ya, za), (yb, zb) = top, low; L = za-zb; Y = lambda v: ya*(1-v)**k+yb*(1-(1-v)**k); X = lambda v: half[0]+(half[1]-half[0])*v; U = (0, .5, 1)
    c.grid([[(X(i/rows)*u, Y(i/rows), za-bow*u*u-L*i/rows) for u in U] for i in range(rows+1)], floor, smooth=60, flip=False)
    for x in fins:
        z1 = za-bow*(x/half[0])**2; y = lambda z: Y(min(1, max(0, (z1-z)/L))); P = [(zb, yb+.004), (zb+.04, yb-drop*.8), (z1-.13, yb-drop), (z1-.06, yb+.02-drop*.4), (z1-.010, y(z1-.010)-.045), (z1-.008, y(z1-.008)+.004), (zb+L*.6, y(zb+L*.6)+.004)]
        for s in (1, -1): quad(c, [(x+s*t/2, b, a) for a, b in P], blade, (s, 0, 0))
        for a, b in ((2, 3), (3, 4), (4, 5)): quad(c, [(x-t*.62, P[a][1], P[a][0]+.002), (x+t*.62, P[a][1], P[a][0]+.002), (x+t*.62, P[b][1], P[b][0]+.002), (x-t*.62, P[b][1], P[b][0]+.002)], EDGE, (0, 0, 1))
def spots(P, n):
    """n points spread evenly along a lamp graphic and its mirror picture, left to right (meta tailLine / lampLine). P = 3D points of the right half, from the middle outwards; with a gap in the middle n is even."""
    P = np.array([tuple(p) for p in P]); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); at = lambda t: np.array([np.interp(t*L[-1], L, P[:, i]) for i in range(3)]); m = np.array((-1, 1, 1))
    Q = [at(abs(t))*(m if t < 0 else 1) for t in np.linspace(-.97, .97, n)] if abs(P[0, 0]) < .03 else [at(t)*m for t in np.linspace(.94, .08, n//2)]+[at(t) for t in np.linspace(.08, .94, n//2)]
    return [[round(float(v), 3) for v in q] for q in Q]
def doorcard(c, S, rows, nu, depth, z, y, arm, spk, grip, hard=CARD, soft=CARD2, r=.075, cheap=False):
    """Inside of the right door: panel, rows = [(y, z front, z back), ...] from the sill to the belt, nu columns; insert (z, y = its range), arm rest arm = (z, z, y), speaker spk = (z, y), pull handle grip = (z, z, y). The part must be set."""
    G = [[SIDE.hit(S, a+(b-a)*i/nu, y_) for i in range(nu+1)] for y_, a, b in rows]
    for q, w in zip(G[:-1], G[1:]):
        for i in range(nu): f = [q[i], q[i+1], w[i+1], w[i]]; P = [p-n*depth for p, n in f]; N = [-n for p, n in f]; o = (P[2]-P[0]).cross(P[3]-P[1]).dot(N[0]) >= 0; c.face(P if o else P[::-1], N if o else N[::-1], hard)
    at = lambda a, b, d=0.0: SIDE.hit(S, a, b)[0]-V((depth+d, 0, 0)); patch(c, S, SIDE, [z[0], .5*(z[0]+z[1]), z[1]], list(y), depth+.008, soft, flip=True)
    a, b = at(arm[0], arm[2]), at(arm[1], arm[2]); w = .055; o = [(.012, .020), (-w, .018), (-w-.006, -.004), (-w*.6, -.032), (.012, -.045)]
    if cheap: o = [(.012, .015), (-w, .015), (.012, -.045)]
    A, B = [[p+V((i, j, 0)) for i, j in o] for p in (a, b)]; n = len(o)
    for i in range(n-1): quad(c, [A[i], A[i+1], B[i+1], B[i]], hard, V((0, 1, 0)) if i == 0 else V((-1, .2-i*.3, 0)))
    quad(c, A, hard, (0, 0, -1)); quad(c, B, hard, (0, 0, 1)); p = at(*spk); m = 6 if cheap else 14; R = lambda q, h: [p+V((-h, q*math.sin(2*math.pi*i/m), q*math.cos(2*math.pi*i/m))) for i in range(m)]
    a, b, e = R(r, .002), R(r*.92, .012), R(r*.84, .010); quad(c, e, UND0, (-1, 0, 0)); g = R(r*.45, .013); quad(c, g, UND2, (-1, 0, 0))
    for i in range(m): j = (i+1) % m; quad(c, [b[i], b[j], e[j], e[i]], SILL, (-1, 0, 0)); quad(c, [a[i], a[j], b[j], b[i]], SILL, (a[i]-p)+V((-.02, 0, 0)))
    a, b = at(grip[0], grip[2]), at(grip[1], grip[2]+.01); d = V((-.032, 0, 0)); tube(c, [a, a*.85+b*.15+d, a*.15+b*.85+d, b], .009, SILL, 5, caps=False)
