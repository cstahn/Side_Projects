"""CAR KIT A: a car body the way professional modellers make one.

  cage (150 to 350 points you place)  ->  Catmull-Clark surface  ->  crisp features pressed in  ->  even quads  ->  drawn cuts  ->  sheet metal

HOW A CAR IS BUILT (kit_a_rivet.py is the worked example, about 270 lines; the bare body of a hatchback took 45)
  1. cage()      Points ON the finished surface, along the feature lines of the body, for the right half only (x >= 0). The kit moves the control net until the
                 smooth surface runs through them (Surface.err tells by how much it misses, 1 to 2 mm is normal). See BoxCage for the layout that fits every car.
  2. features(S) Things too crisp for a cage: arch_flare, press (character line that fades out), bump (free formula). They are worked out exactly at every corner
                 of the final mesh, so they stay sharp at any resolution. S.line(keys) gives the curve of a cage row: press along it and the mesh follows the line.
  3. body(c,S,k) `Skin` lays even quads over the surface, `wheel_arch` rebuilds the skin round a wheel as true rings, `cut` cuts drawn outlines: lamps, windows,
                 doors, lids, bumpers. Every closed outline hands the faces inside it to a named piece (`pan`).
  4. k.tidy()    welds splinters. k.exact() puts every corner on the true surface with its true normal. k.refine(degrees, how many) spends extra triangles where
                 reflections would still be wrong and turns diagonals along the bends. ALWAYS in this order, once, after the last cut.
  5. build_skin  turns pieces into sheet metal: 4 mm gaps, rolled edges, walls, black gutter behind each gap. Normals come from the smooth surface, so reflections
                 run across the gaps.
  6. the rest    k.cover (backs of grilles and lamps), lamps (lamp_line + strip = LED light guide, projector), wheels (tyre, rim, spokes, hub, bolts, brake), liner,
                 sweep (splitters, lips), lathe (tips, studs), rbox, tube, subd + loft_cage (mirrors, scoops), label, cabin (seat, wheel_ring, patch, reveal, tub).
                 All drawn for the right side and mirrored: c.part(name, pivot, both=True).
  7. Car.done() + Mesh.finish(rays=24, dist=1.1, n16=True) + write_pack.
  The far version ('_lo') uses the same Surface with Skin(S, .42, lo=True), flat cuts, kind='flush' pieces and wheel_lo: about 1,900 triangles.
  Build time 15 to 30 s. Triangles: skin with gaps 21,000, four wheels 9,900, lamps 1,900, cabin 2,000. The knobs are the sizes given to Skin and the count for refine.

THE CAGE OF A CAR (BoxCage(K, I, N))
  TOP sheet T(i, k): i = stations from the front edge of the bonnet to the rear edge of the boot, k = 0 middle of the car .. K shoulder line. One sheet covers
  bonnet, windscreen, roof, rear screen, boot. Give each row k as {station: (x, y, z)}; missing stations are filled by a C2 spline.
  One row (k = 3 in RIVET) is A-pillar + roof rail + C-pillar, one is the belt line under the side glass, the last is the shoulder.
  RING sheet R(r, c): r = 0 bottom edge .. N-1 (row N is the rim of the top sheet), c runs round the car: 0 middle of the nose .. K front corner .. K+I rear corner
  .. 2K+I middle of the tail. Rows 0 and 1 = black lower edge, 2 = lower feature line, 3 = widest line, 4 = under the shoulder.
  * coupe, saloon, wedge: 18 to 20 stations.  * hatchback, van, bus: let the last stations run DOWN the tailgate (the last one is the top of the rear bumper) and put a crease
    of 2.5 across the roof's rear edge; tested, works at once.  * pickup: end the top sheet behind the cab with a crease; make the bed as a second BoxCage or with tub().
  * bus: 3 rows across the roof are enough, use long stations; put a crease of 1.5 on the roof rail.
  * put a cage row on every long line you want to see: the mesh then runs along it.
  crease(keys, sharpness): 1 = soft fold (5 cm), 2 = clear edge (2 cm), 3 = crisp (1 cm). Give a list to let it fade out.

DRAWING ON THE BODY
  Views: SIDE (u = z, v = y), TOP (u = x, v = z), FRONT, REAR (u = x, v = y), Wrap(plan points) = a sheet bent round the nose or the tail, u = metres round the outline
  from the middle of the car: use it for everything that runs round a corner. Outlines that cross the middle of the car simply go on to negative u (use -.08).
  rounded([(u, v, radius)...]) corner points -> outline; path2(points) smooth open curve; join(top, low) two curves -> outline; inset(line, d); clip(line, axis, value, side).
  k.pan(name, part, style, kind=...)   'panel' sheet metal, 'glass' set back sheet (off = depth), 'flush' colour only, 'hole' nothing: the neighbours get walls `deep` metres
                                       down; close it with k.cover(c, outline, view, depth, style, part).
  k.cut(line, view, 'name', of=['body'], where=test)      rule(k, 'a', 'b', gap, r, deep) changes the edge between two pieces, gap None = no edge.
  k.score(line, view) = only a mesh line. k.beside(S.line(cage row), view, [-.011, -.022]) = mesh rows next to a sharp feature: one in the MIDDLE of a step and one at its foot,
  or the light will not see the step.

TRAPS
  * TOP cuts also see everything that faces up further down (bumper shelf, splitter): limit them with `where`.
  * Order matters: arches, then feature rows, then holes and lamps, then lids and doors, bumpers last ("what is left").
  * Two drawn lines nearer than about 8 mm to each other make splinters. Let outlines overlap generously instead of ending exactly on another line.
  * Give wheel_arch and arch_flare the same lip and soft. wheel_arch(top=...) must be smaller than the metal between the opening and the shoulder crease, and larger than lip + soft.
  * The game draws front faces only. tri/face/grid need corners counter-clockwise seen from outside; anything the wrong way round is a hole in the game, though the path tracer
    (studio.py) shows it. Check inside too: take doors and lids off and look.
  * Never put two sheets in the same place (front and back of a blade): move one by a millimetre.
  * A crease with fine=True adds a mesh row round the whole car. Expensive; `beside` is cheaper.
  * The caliper belongs to 'shell' (it must not turn), the disc to the wheel.
  * Ring rows that go inwards at the bottom must be offset square to the outline of the car, or the skin folds over itself at the corners: `plan` in car_small_common.py does it.
  * Far versions of small budgets (traffic, under 900 triangles): `thin(k, n)` in car_small_common.py takes the least visible corners out after k.exact(). Worked examples: car_pico.py, car_hatch.py.
  * The back: cut everything below y = .43 to .46 away behind the wheels (a 'hole' pan, HEM in car_pico.py), or the tyres cannot be seen from the chase camera; end liner and floor there too.
    Diffuser blades, underside, door inside, lifted shade, lamp points for the meta block: blades, plank, doorcard, lift, spots in car_small_common.py.
  * Things on one side only (fuel flap): build_skin(sides=(1,)), hand the faces back with assign, build_skin(sides=(-1,)).
"""
import sys, os, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wl import *
from bmesh.utils import face_split, edge_split
from mathutils.geometry import tessellate_polygon, delaunay_2d_cdt
V = Vector

PARTS = ['shell','bumperF','bumperR','hood','trunk','doorL','doorR','mirrorL','mirrorR','spoiler','wheelFL','wheelFR','wheelRL','wheelRR',
         'glassF','glassR','glassL','glassRt','lights','extra']
PI = {n: i for i, n in enumerate(PARTS)}
LEFT = {PI['doorR']: PI['doorL'], PI['mirrorR']: PI['mirrorL'], PI['glassRt']: PI['glassL'], PI['wheelFR']: PI['wheelFL'], PI['wheelRR']: PI['wheelRL']}

def lerp(a, b, t): return a + (b-a)*t
def sm(t): t = max(0.0, min(1.0, t)); return t*t*(3-2*t)
def nsm(t): t = np.clip(t, 0, 1); return t*t*(3-2*t)
def nsm5(t): t = np.clip(t, 0, 1); return t*t*t*(t*(t*6-15)+10)

# ================================================================== curves
def spline(xs, ys, natural=True):
    """C2 cubic through (xs, ys). ys may have several columns. Returns f(x array)."""
    xs = np.asarray(xs, float); ys = np.asarray(ys, float); one = ys.ndim == 1
    if one: ys = ys[:, None]
    n = len(xs)
    if n == 1: return lambda x: np.repeat(ys, len(np.atleast_1d(x)), 0)[:, 0] if one else np.repeat(ys, len(np.atleast_1d(x)), 0)
    if n == 2: M = np.zeros_like(ys)
    else:
        h = np.diff(xs); A = np.zeros((n, n)); B = np.zeros_like(ys)
        for i in range(1, n-1):
            A[i, i-1] = h[i-1]; A[i, i] = 2*(h[i-1]+h[i]); A[i, i+1] = h[i]; B[i] = 6*((ys[i+1]-ys[i])/h[i]-(ys[i]-ys[i-1])/h[i-1])
        A[0, 0] = 1; A[-1, -1] = 1
        if not natural and n > 3: A[0, 0:3] = [h[1], -(h[0]+h[1]), h[0]]; A[-1, -3:] = [h[-1], -(h[-2]+h[-1]), h[-2]]
        M = np.linalg.solve(A, B)
    def f(x):
        x = np.atleast_1d(np.asarray(x, float)); i = np.clip(np.searchsorted(xs, x)-1, 0, n-2); h = xs[i+1]-xs[i]; a = ((xs[i+1]-x)/h)[:, None]; b = ((x-xs[i])/h)[:, None]; hh = (h*h/6)[:, None]
        r = a*ys[i]+b*ys[i+1]+((a**3-a)*M[i]+(b**3-b)*M[i+1])*hh
        return r[:, 0] if one else r
    return f

def path2(pts, step=.006, closed=False):
    """Smooth 2D or 3D curve through points (chord length spline), sampled every `step` metres."""
    P = np.asarray(pts, float)
    if closed: P = np.concatenate([P[-3:], P, P[:3]])
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1)**.5)]); f = spline(d, P)
    a, b = (d[3], d[-3]) if closed else (0, d[-1]); L = np.linalg.norm(np.diff(P, axis=0), axis=1).sum(); n = max(4, int(L/step)); t = np.linspace(a, b, n+1)
    return f(t[:-1] if closed else t)

def rounded(pts, r=.03, step=.012):
    """Closed outline from corner points; r = corner radius, one number or one per corner. A point may be (x, y, r)."""
    P = [np.array(p[:2], float) for p in pts]; n = len(P); R = [p[2] if len(p) > 2 else (r[i] if isinstance(r, (list, tuple)) else r) for i, p in enumerate(pts)]; out = []
    for i in range(n):
        a, b, c = P[i-1], P[i], P[(i+1) % n]; u = a-b; v = c-b; lu = np.linalg.norm(u); lv = np.linalg.norm(v); u = u/lu; v = v/lv; ang = math.acos(max(-1, min(1, float(u@v))))
        if R[i] <= 0 or ang > math.pi-.02: out.append(b); continue
        t = min(R[i]/math.tan(ang/2), .49*lu, .49*lv); rr = t*math.tan(ang/2); m = (u+v)/np.linalg.norm(u+v); c0 = b+m*(rr/math.sin(ang/2)); p0 = b+u*t; p1 = b+v*t
        a0 = math.atan2(*(p0-c0)[::-1]); a1 = math.atan2(*(p1-c0)[::-1]); da = (a1-a0+math.pi) % (2*math.pi)-math.pi; k = max(2, int(abs(da)*rr/step)+1, int(abs(da)/.35))
        out += [c0+rr*np.array([math.cos(a0+da*j/k), math.sin(a0+da*j/k)]) for j in range(k+1)]
    return np.array(out)

def dense(line, step=.01, closed=True):
    """Put points on the straight stretches so nothing is longer than step."""
    L = np.asarray(line, float); out = []; n = len(L)
    for i in range(n if closed else n-1):
        a, b = L[i], L[(i+1) % n]; k = max(1, int(np.linalg.norm(b-a)/step)); out += [a+(b-a)*j/k for j in range(k)]
    if not closed: out.append(L[-1])
    return np.array(out)

def inset(line, d):
    """Closed outline pulled inwards by d (negative = outwards). Edges that shrink to nothing disappear, sharp corners stay sharp."""
    L = np.asarray(line, float); L = L[np.linalg.norm(L-np.roll(L, 1, 0), axis=1) > 1e-6]; ar = (L[:, 0]*np.roll(L[:, 1], -1)-np.roll(L[:, 0], -1)*L[:, 1]).sum(); t = np.roll(L, -1, 0)-L; t /= np.linalg.norm(t, axis=1)[:, None]; n = np.stack([-t[:, 1], t[:, 0]], 1)*(1 if ar > 0 else -1); A = L+n*d; B = np.roll(L, -1, 0)+n*d
    while len(A) > 3:
        p, u, q, v = np.roll(A, 1, 0), np.roll(t, 1, 0), A, t; c = u[:, 0]*v[:, 1]-u[:, 1]*v[:, 0]; w = q-p; k = np.where(np.abs(c) > .02, (w[:, 0]*v[:, 1]-w[:, 1]*v[:, 0])/np.where(np.abs(c) > .02, c, 1), 0); X = np.where((np.abs(c) > .02)[:, None], p+u*k[:, None], (np.roll(B, 1, 0)+A)/2)
        l = ((np.roll(X, -1, 0)-X)*t).sum(1); bad = np.nonzero(l < -1e-6)[0]
        if not len(bad): return X
        i = bad[l[bad].argmin()]; A, B, t = np.delete(A, i, 0), np.delete(B, i, 0), np.delete(t, i, 0)
    return X

def seg_dist(P, L, closed=True):
    """Distance of points P to polyline L. Returns distance, nearest point, position along the line (index + fraction)."""
    A = L if closed else L[:-1]; B = np.roll(L, -1, 0) if closed else L[1:]; d = B-A; q = np.maximum((d*d).sum(1), 1e-14)
    t = np.clip(((P[:, None]-A[None])*d[None]).sum(2)/q[None], 0, 1); C = A[None]+t[..., None]*d[None]; D = np.linalg.norm(P[:, None]-C, axis=2); k = D.argmin(1); r = np.arange(len(P)); return D[r, k], C[r, k], k+t[r, k]

def inside(P, L):
    """Which points lie inside the closed outline."""
    P = np.atleast_2d(P); A = L; B = np.roll(L, -1, 0); y = P[:, 1:2]; x = P[:, 0:1]; c = (A[:, 1] > y) != (B[:, 1] > y)
    with np.errstate(divide='ignore', invalid='ignore'): xi = A[:, 0]+(y-A[:, 1])*(B[:, 0]-A[:, 0])/(B[:, 1]-A[:, 1])
    return ((c & (x < xi)).sum(1) % 2) == 1

def simplify(P, tol):
    """Douglas-Peucker on an open line, returns kept indices."""
    keep = {0, len(P)-1}; st = [(0, len(P)-1)]
    while st:
        a, b = st.pop()
        if b-a < 2: continue
        d = P[b]-P[a]; l = max(np.linalg.norm(d), 1e-9); q = P[a+1:b]-P[a]; e = np.abs(q[:, 0]*d[1]-q[:, 1]*d[0])/l; k = int(e.argmax())
        if e[k] > tol: k += a+1; keep.add(k); st += [(a, k), (k, b)]
    return sorted(keep)

# ================================================================== 1. the cage
class Cage:
    """Named control points and quads of the RIGHT half (x >= 0). Points are places ON the finished surface: `solve` moves the control net so it passes through them."""
    def __init__(s): s.P = []; s.id = {}; s.Q = []; s.tag = []; s.cr = {}; s.fine = {}; s.loops = set()
    def pt(s, key, p=None):
        if key not in s.id: s.id[key] = len(s.P); s.P.append(tuple(p))
        elif p is not None: s.P[s.id[key]] = tuple(p)
        return s.id[key]
    def quad(s, a, b, c, d, tag=None): s.Q.append(tuple(s.id[k] for k in (a, b, c, d))); s.tag.append(tag)
    def crease(s, keys, w, fine=False):
        """Sharpness 0..5 along a chain of points; w = number or list (one per edge) so a line can fade out. fine = also add a mesh row beside it; that row runs on round the WHOLE car, `Skin.beside` is cheaper."""
        for i in range(len(keys)-1):
            x = w[min(i, len(w)-1)] if isinstance(w, (list, tuple)) else w; e = tuple(sorted((s.id[keys[i]], s.id[keys[i+1]]))); s.cr[e] = max(x, s.cr.get(e, 0))
            if fine: s.loops.add(e)

def _refine(s, keys, dists, test=lambda tag: True):
    """Extra mesh rows beside a chain of points, `dists` metres away, on the faces where test(tag) is true (tag = ('T', i, k) or ('R', r, c))."""
    for i in range(len(keys)-1): s.fine.setdefault(tuple(sorted((s.id[keys[i]], s.id[keys[i+1]]))), []).append((test, dists))
Cage.refine = _refine

def fill(row, n, sym=False):
    """{index: (x,y,z)} with gaps -> n points, gaps closed by a C2 spline over the index. sym = first point lies on the middle of the car and the row runs across it."""
    k = sorted(row); X = list(k); Y = [row[i] for i in k]
    if sym: m = [(-i, (-row[i][0], row[i][1], row[i][2])) for i in k if 0 < i <= 6][::-1]; X = [a for a, _ in m]+X; Y = [b for _, b in m]+Y
    f = spline(X, Y)(np.arange(n)); f[:, 0] = np.where(np.abs(f[:, 0]) < 1e-6, 0, f[:, 0])
    for i in k: f[i] = row[i]
    return f

class BoxCage(Cage):
    """The cage of a car body as two woven sheets.
      TOP  sheet T(i, k): i = station from the front edge of the bonnet (0) to the rear edge of the boot (I), k = 0 middle of the car .. K shoulder.
           One sheet runs over bonnet, windscreen, roof, rear screen and boot lid; row k = `rail` is A-pillar, roof rail and C-pillar in one line.
      RING sheet R(r, c): r = 0 bottom .. N (= rim of the top sheet), c runs from the middle of the nose (0) round the corner (K), along the side (K+i) and round to the middle of the tail (2K+I).
    Everything is a regular grid except the two upper corners per side (over the lamps), so the surface is curvature-continuous everywhere else."""
    def __init__(s, K, I, N): super().__init__(); s.K, s.I, s.N = K, I, N; s.C = 2*K+I; s.T = {}; s.R = {}
    def top(s, k, row): s.T[k] = row; return s
    def ring(s, r, row): s.R[r] = row; return s
    def key(s, r, c):
        if r < s.N: return ('R', r, c)
        if c <= s.K: return ('T', 0, c)
        if c <= s.K+s.I: return ('T', c-s.K, s.K)
        return ('T', s.I, s.C-c)
    def weave(s):
        K, I, N = s.K, s.I, s.N
        for k in range(K+1):
            f = fill(s.T[k], I+1)
            for i in range(I+1): s.pt(('T', i, k), (0.0 if k == 0 else f[i][0], f[i][1], f[i][2]))
        for r in range(N):
            f = fill(s.R[r], s.C+1, sym=True)
            for c in range(s.C+1): s.pt(('R', r, c), (0.0 if c in (0, s.C) else f[c][0], f[c][1], f[c][2]))
        for i in range(I):
            for k in range(K): s.quad(('T', i, k), ('T', i+1, k), ('T', i+1, k+1), ('T', i, k+1), ('T', i, k))
        for r in range(N):
            for c in range(s.C): s.quad(s.key(r, c), s.key(r+1, c), s.key(r+1, c+1), s.key(r, c+1), ('R', r, c))
        return s
    def row(s, k, i0=0, i1=None): return [('T', i, k) for i in range(i0, (s.I if i1 is None else i1)+1)]
    def col(s, i, k0=0, k1=None): return [('T', i, k) for k in range(k0, (s.K if k1 is None else k1)+1)]
    def hoop(s, r, c0=0, c1=None): return [s.key(r, c) for c in range(c0, (s.C if c1 is None else c1)+1)]

# ================================================================== 2. Catmull-Clark
def catmull(P, F, cr, levels):
    """Catmull-Clark with semi-sharp creases. Returns points and G[f, i, j] = point number inside face f (2^levels steps each way)."""
    P = np.asarray(P, float); F = np.asarray(F, np.int64); nf0 = len(F); base = np.arange(nf0); gi = np.zeros(nf0, np.int64); gj = np.zeros(nf0, np.int64)
    ek = np.array([k for k in cr], np.int64).reshape(-1, 2); ev = np.array([cr[k] for k in cr], float); crk = ek[:, 0]*(1 << 32)+ek[:, 1]; o = np.argsort(crk); crk = crk[o]; ev = ev[o]
    for lv in range(levels):
        nv, nf = len(P), len(F); a = F.ravel(); b = np.roll(F, -1, 1).ravel(); lo = np.minimum(a, b); hi = np.maximum(a, b); key = lo*(1 << 32)+hi; u, inv, cnt = np.unique(key, return_inverse=True, return_counts=True); inv = inv.reshape(-1); ne = len(u); E0 = u >> 32; E1 = u & 0xffffffff
        s = np.zeros(ne)
        if len(crk): p = np.searchsorted(crk, u); p = np.minimum(p, len(crk)-1); m = crk[p] == u; s[m] = ev[p[m]]
        s[cnt == 1] = 99
        fp = P[F].mean(1); fsum = np.stack([np.bincount(inv, np.repeat(fp[:, d], 4), ne) for d in range(3)], 1); mid = (P[E0]+P[E1])/2; smooth = (P[E0]+P[E1]+fsum)/np.where(cnt == 1, 3, 4)[:, None]; w = np.clip(s, 0, 1)[:, None]; ep = smooth*(1-w)+mid*w
        val = np.bincount(E0, minlength=nv)+np.bincount(E1, minlength=nv); nfv = np.maximum(np.bincount(F.ravel(), minlength=nv), 1)
        fa = np.stack([np.bincount(F.ravel(), np.repeat(fp[:, d], 4), nv) for d in range(3)], 1)/nfv[:, None]; ra = np.stack([np.bincount(E0, mid[:, d], nv)+np.bincount(E1, mid[:, d], nv) for d in range(3)], 1)/np.maximum(val, 1)[:, None]
        n = np.maximum(val, 3)[:, None]; vs = (fa+2*ra+(n-3)*P)/n; sh = s > 0; ns = np.bincount(E0[sh], minlength=nv)+np.bincount(E1[sh], minlength=nv); ss = np.bincount(E0, s, nv)+np.bincount(E1, s, nv)
        oth = np.stack([np.bincount(E0[sh], P[E1[sh], d], nv)+np.bincount(E1[sh], P[E0[sh], d], nv) for d in range(3)], 1); vc = np.where((ns == 2)[:, None], (oth+6*P)/8, P); vw = np.where(ns >= 2, np.clip(ss/np.maximum(ns, 1), 0, 1), 0)[:, None]; vp = vs*(1-vw)+vc*vw
        Pn = np.concatenate([vp, ep, fp]); ie = inv.reshape(nf, 4)+nv; ic = np.arange(nf)+nv+ne; v0, v1, v2, v3 = F.T; e0, e1, e2, e3 = ie.T
        F = np.concatenate([np.stack([v0, e0, ic, e3], 1), np.stack([e0, v1, e1, ic], 1), np.stack([ic, e1, v2, e2], 1), np.stack([e3, ic, e2, v3], 1)]); gi = np.concatenate([2*gi, 2*gi+1, 2*gi+1, 2*gi]); gj = np.concatenate([2*gj, 2*gj, 2*gj+1, 2*gj+1]); base = np.tile(base, 4)
        # creases: each child edge keeps a blend with its neighbour along the line (Chaikin), minus one
        k = np.nonzero(sh & (s < 90))[0]; crk = np.zeros(0, np.int64); ev = np.zeros(0)
        if len(k):
            def child(v): so = ss[v]-s[k]; two = (ns[v] == 2) & (so < 90); return np.where(two, (3*s[k]+so)/4, s[k])-1
            c0, c1 = child(E0[k]), child(E1[k]); m = k+nv; kk = np.concatenate([E0[k]*(1 << 32)+m, E1[k]*(1 << 32)+m]); vv = np.concatenate([c0, c1]); q = vv > 1e-6; kk = kk[q]; vv = vv[q]; o = np.argsort(kk); crk = kk[o]; ev = vv[o]
        P = Pn
    n = 1 << levels; G = np.zeros((nf0, n+1, n+1), np.int64); G[base, gi, gj] = F[:, 0]; G[base, gi+1, gj] = F[:, 1]; G[base, gi+1, gj+1] = F[:, 2]; G[base, gi, gj+1] = F[:, 3]
    return P, G

def mirrored(cage):
    P = np.array(cage.P, float); n = len(P); mid = np.abs(P[:, 0]) < 1e-9; mp = np.arange(n); k = np.nonzero(~mid)[0]; mp[k] = n+np.arange(len(k)); Q = np.array(cage.Q); F = np.concatenate([Q, mp[Q][:, ::-1]]); cr = dict(cage.cr)
    for (a, b), w in cage.cr.items(): cr[tuple(sorted((int(mp[a]), int(mp[b]))))] = w
    return P, k, F, cr

class Surface:
    """The finished smooth skin of the right half: a very fine mesh with true normals, plus ray casting against it."""
    def __init__(s, cage, level=5, solve=6, features=()):
        s.cage = cage; s.L = level; s.n = 1 << level; P, k, F, cr = mirrored(cage); goal = P.copy(); nq = len(cage.Q); m = np.array([-1, 1, 1.0])
        for it in range(solve):
            X, G = catmull(np.concatenate([P, P[k]*m]), F, cr, 3); lim = np.zeros_like(P); q = np.array(cage.Q)
            for c, (i, j) in enumerate(((0, 0), (8, 0), (8, 8), (0, 8))): lim[q[:, c]] = X[G[:nq, i, j]]
            P += (goal-lim); P[np.abs(goal[:, 0]) < 1e-9, 0] = 0
        s.err = float(np.linalg.norm(goal-lim, axis=1).max()); s.net = P
        X, G = catmull(np.concatenate([P, P[k]*m]), F, cr, level); G = G[:nq]; used = np.unique(G); re = np.zeros(len(X), np.int64); re[used] = np.arange(len(used)); s.P = X[used]; s.G = re[G]; s.P[np.abs(s.P[:, 0]) < 1e-7, 0] = 0
        g = s.G; s.F = np.stack([g[:, :-1, :-1], g[:, 1:, :-1], g[:, 1:, 1:], g[:, :-1, 1:]], -1).reshape(-1, 4); s.normals()
        s.B, s.BN = s.P.copy(), s.N.copy(); s.features = [] if callable(features) else list(features)      # the bare fair surface stays known: features are worked out exactly at every corner of the final mesh
        if callable(features): features = features(s); s.features = list(features)
        if features: s.P = s.P+s.shape(s.B, s.BN); s.P[np.abs(s.P[:, 0]) < 1e-7, 0] = 0; s.normals()
        s.tree()
    def line(s, keys, step=2):
        """The curve in space that a chain of cage points makes on the bare surface."""
        out = []; n = s.n
        for a, b in zip(keys[:-1], keys[1:]):
            a, b = s.cage.id[a], s.cage.id[b]
            for f, q in enumerate(s.cage.Q):
                if a in q and b in q:
                    i, j = q.index(a), q.index(b); g = s.G[f]
                    if (i-j) % 4 in (1, 3): e = min((i, j), key=lambda x: 0 if (x+1) % 4 == (j if x == i else i) else 1); l = (g[:, 0], g[n, :], g[::-1, n], g[0, ::-1])[e]; l = l if q[e] == a else l[::-1]; out += [s.B[x] for x in l[:-1:step]]; last = l[-1]; break
        return np.array(out+[s.B[last]])
    def shape(s, P, N):
        D = np.zeros_like(P)
        for f in s.features: D = D+f(P, N)
        return D
    def exact(s, B, BN, h=.0012):
        """Finished points and normals over points B of the bare surface."""
        a = np.where(np.abs(BN[:, 1:2]) < .9, [[0, 1.0, 0]], [[0, 0, 1.0]]); t = np.cross(a, BN); t /= np.linalg.norm(t, axis=1)[:, None]; b = np.cross(BN, t); D = s.shape
        T = t+(D(B+t*h, BN)-D(B-t*h, BN))/(2*h); U = b+(D(B+b*h, BN)-D(B-b*h, BN))/(2*h); N = np.cross(T, U); N /= np.linalg.norm(N, axis=1)[:, None]; P = B+D(B, BN); m = np.abs(B[:, 0]) < 1e-7; P[m, 0] = 0; N[m, 0] = 0; N /= np.linalg.norm(N, axis=1)[:, None]; return P, N
    def normals(s):
        P, F = s.P, s.F; c = np.cross(P[F[:, 2]]-P[F[:, 0]], P[F[:, 3]]-P[F[:, 1]]); N = np.stack([np.bincount(F.ravel(), np.repeat(c[:, d], 4), len(P)) for d in range(3)], 1); N[P[:, 0] == 0, 0] = 0; s.N = N/np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]
    def tree(s): s.T = np.concatenate([s.F[:, [0, 1, 2]], s.F[:, [0, 2, 3]]]); s.bvh = BVHTree.FromPolygons(s.P.tolist(), s.T.tolist())
    def at(s, loc, idx):
        t = s.T[idx]; s.face = (idx % len(s.F))//(s.n*s.n); a, b, c = s.P[t]; p = np.array(loc); v0, v1, v2 = b-a, c-a, p-a; d00, d01, d11, d20, d21 = v0@v0, v0@v1, v1@v1, v2@v0, v2@v1; q = d00*d11-d01*d01
        if abs(q) < 1e-22: v = w = 0.0
        else: v = (d11*d20-d01*d21)/q; w = (d00*d21-d01*d20)/q
        s.last = (s.B[t[0]]*(1-v-w)+s.B[t[1]]*v+s.B[t[2]]*w, s.BN[t[0]]*(1-v-w)+s.BN[t[1]]*v+s.BN[t[2]]*w); n = s.N[t[0]]*(1-v-w)+s.N[t[1]]*v+s.N[t[2]]*w
        return V(p), V(n).normalized()
    def ray(s, o, d, dist=1e4):
        o = V(o)
        if abs(o.x) < 1e-5 and abs(d[0]) < 1e-3: o.x = 1e-5      # exactly on the seam a ray could slip through
        l, n, i, t = s.bvh.ray_cast(o, V(d), dist); return (None, None) if l is None else s.at(l, i)
    def near(s, p): l, n, i, t = s.bvh.find_nearest(V(p)); return s.at(l, i)

# ------------------------------------------------------------------ features: crisp shapes pressed into the fair surface (each returns a function(P, N) -> offsets)
def arch_flare(z0, y0, R, w=.20, h=.012, lip=.016, soft=.012, low=None, step=.68):
    """Raised band round a wheel opening: flat lip of width `lip`, a quick step down over `soft` (share `step` of the height h), then a slow fade over w. low = height where it dies out at the bottom.
    Give wheel_arch the same lip and soft, so that the mesh has rings exactly there."""
    def f(P, N):
        r = np.hypot(P[:, 2]-z0, P[:, 1]-y0); q = r-R; a = np.where(q < lip, 1.0, 1-step*nsm((q-lip)/soft)-(1-step)*nsm5((q-lip)/w)); m = nsm((N[:, 0]-.15)/.3)*(P[:, 0] > .3)
        if low is not None: m = m*nsm((P[:, 1]-low)/.10)
        D = np.zeros_like(P); D[:, 0] = h*a*m; return D
    return f
def press(line, view, h=.008, w=.12, r=.012, side=-1, fade=(.25, .25), other=0.0, where=None, along='n'):
    """Character line: on one side (side -1 = below / right of the drawing direction) the metal steps in by h within r metres and comes back over w. other = same on the far side (for a ridge).
    line = points in the view, drawn left to right. fade = share of the length over which it grows and dies."""
    L = np.asarray(line, float); cum = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))])
    def f(P, N):
        D = np.zeros_like(P); X = view.to2(P); lo = L.min(0)-w*4; hi = L.max(0)+w*4; ok = (X >= lo).all(1) & (X <= hi).all(1) & (N@view.wn > .05)
        if where is not None: ok &= where(P, N)
        i = np.nonzero(ok)[0]
        if not len(i): return D
        d, c, s = [], [], []
        for a in range(0, len(i), 20000): q = seg_dist(X[i[a:a+20000]], L, False); d.append(q[0]); c.append(q[1]); s.append(q[2])
        d = np.concatenate(d); c = np.concatenate(c); s = np.concatenate(s); j = np.minimum(s.astype(int), len(L)-2); t = L[j+1]-L[j]; e = X[i]-c; sg = np.sign(t[:, 0]*e[:, 1]-t[:, 1]*e[:, 0]); u = (cum[j]+(s-j)*(cum[j+1]-cum[j]))/cum[-1]
        am = nsm5(u/max(fade[0], 1e-6))*nsm5((1-u)/max(fade[1], 1e-6)); sd = d*sg*side; prof = np.where(sd > 0, nsm(sd/r)*np.exp(-np.maximum(sd-r, 0)/w), other/h*nsm(-sd/r)*np.exp(-np.maximum(-sd-r, 0)/w) if other else 0)
        # ends: the distance to an end point must not make a round blob
        am = am*np.where((s <= 1e-6) | (s >= len(L)-1-1e-6), 0, 1); q = (-h*prof*am)[:, None]; D[i] = q*(N[i] if along == 'n' else np.array(along)[None]); return D
    return f
def bump(fn, along=(0, 1, 0)):
    """Free shape: fn(x, y, z, N) -> height in metres along a direction ('n' = normal)."""
    def f(P, N): h = fn(P[:, 0], P[:, 1], P[:, 2], N)[:, None]; return h*(N if along == 'n' else np.array(along, float)[None])
    return f

# ================================================================== views (2D drawing planes laid against the body)
class View:
    """A drawing plane. u, v are the drawing's axes, w points from the car to the viewer."""
    def __init__(s, u, v, w, o=(0, 0, 0), name=''): s.u, s.v, s.w = (V(a).normalized() for a in (u, v, w)); s.o = V(o); s.name = name; s.M = np.array([s.u, s.v]); s.on = np.array(s.o); s.wn = np.array(s.w)
    def to2(s, P): return (np.asarray(P, float).reshape(-1, 3)-s.on)@s.M.T
    def dir(s, p): return s.w
    def depth(s, p): return (V(p)-s.o).dot(s.w)
    def at(s, S, a, b, d=0.0):
        """Point d metres below the surface under (a, b), and the outward direction there."""
        p, n = s.hit(S, a, b); return p-s.w*d, n
    def p3(s, a, b, w=0.0): return s.o+s.u*float(a)+s.v*float(b)+s.w*float(w)
    def hit(s, S, a, b, near=None, reach=.06):
        """Point and normal on the surface under drawing point (a, b). near = a 3D point close by: picks the right layer."""
        q = s.p3(a, b)
        if near is None: return S.ray(q+s.w*9, -s.w)
        d = (V(near)-q).dot(s.w); p, n = S.ray(q+s.w*(d+reach), -s.w, 2*reach)
        if p is None: p, n = S.near(q+s.w*d)
        return p, n
class Wrap(View):
    """A drawing sheet bent round the nose or the tail: u = metres along the outline of the car seen from above, measured from the middle of the car, v = height y.
    Lamps, bumper seams, grilles and splitters that run round the corner are drawn here without distortion."""
    def __init__(s, plan, inset_by=.07, name='wrap'):
        P = np.asarray(plan, float); P = path2(P, .012); t = np.gradient(P, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; n = np.stack([t[:, 1], -t[:, 0]], 1)
        if n[0]@np.array([0, np.sign(P[0, 1])]) < 0: n = -n
        P = P-n*inset_by; P[0, 0] = 0; s.cum = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); s.k = 1.0; s.G = P; s.Nn = n; s.name = name; s.inset = inset_by
        # u is measured on the outline itself, not on the inset guide
        O = P+n*inset_by; s.arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(O, axis=0), axis=1))])
    def _g(s, a): a = float(a); i = min(max(int(np.searchsorted(s.arc, abs(a)))-1, 0), len(s.arc)-2); t = (abs(a)-s.arc[i])/(s.arc[i+1]-s.arc[i]); g = s.G[i]+(s.G[i+1]-s.G[i])*t; n = s.Nn[i]+(s.Nn[i+1]-s.Nn[i])*min(1, max(0, t)); n = n/np.linalg.norm(n); q = -1 if a < 0 else 1; return V((g[0]*q, 0, g[1])), V((n[0]*q, 0, n[1]))
    def to2(s, P):
        P = np.asarray(P, float).reshape(-1, 3); X = P[:, [0, 2]]; q = np.where(X[:, 0] < -1e-9, -1, 1); X = np.stack([np.abs(X[:, 0]), X[:, 1]], 1); d, c, t = seg_dist(X, s.G, False); i = np.minimum(t.astype(int), len(s.arc)-2); u = s.arc[i]+(t-i)*(s.arc[i+1]-s.arc[i]); e = s.G[-1]-s.G[-2]; e = e/np.linalg.norm(e); u = np.where(t > len(s.G)-1-1e-6, s.arc[-1]+np.maximum((X-s.G[-1])@e, 0), u); return np.stack([u*q, P[:, 1]], 1)      # beyond its end the sheet runs on straight
    def dir(s, p): return s._g(s.to2([p])[0][0])[1]
    def depth(s, p): u = s.to2([p])[0][0]; g, n = s._g(u); return (V((p[0], 0, p[2]))-g).dot(n)
    def p3(s, a, b, w=0.0): g, n = s._g(a); return V((g.x+n.x*w, float(b), g.z+n.z*w))
    def hit(s, S, a, b, near=None, reach=.06):
        g, n = s._g(a); o = V((g.x, float(b), g.z))
        if near is None: return S.ray(o+n*2, -n, 2.8)
        d = (V(near)-o).dot(n); p, m = S.ray(o+n*(d+reach), -n, 2*reach)
        if p is None: p, m = S.near(o+n*d)
        return p, m
    def at(s, S, a, b, d=0.0): p, n = s.hit(S, a, b); return p-s._g(a)[1]*d, n
SIDE = View((0, 0, 1), (0, 1, 0), (1, 0, 0), name='side'); TOP = View((1, 0, 0), (0, 0, 1), (0, 1, 0), name='top'); FRONT = View((1, 0, 0), (0, 1, 0), (0, 0, -1), name='front'); REAR = View((1, 0, 0), (0, 1, 0), (0, 0, 1), name='rear')
def corner(yaw, x=0, z=0, y=0, pitch=0.0):
    """View that looks at the car from an angle: yaw 0 = from the front, 90 = from the right side, 180 = from behind (degrees). u runs to the viewer's left-to-right with +u toward +x/+z."""
    a = math.radians(yaw); w = V((math.sin(a), 0, -math.cos(a))); u = V((math.cos(a), 0, math.sin(a))); 
    if yaw > 90: u = -u if yaw >= 180 else u
    p = math.radians(pitch); w2 = w*math.cos(p)+V((0, math.sin(p), 0)); v2 = V((0, math.cos(p), 0))-w*math.sin(p); return View(u, v2, w2, (x, y, z), 'corner')

# ================================================================== 3. the working skin: even quads, then exact cuts
class Pan:
    """A piece of the skin after cutting. style = what it is made of, part = game part. kind: 'panel' metal with turned-in edges | 'flush' no edges | 'hole' nothing there | 'glass' set back sheet."""
    def __init__(s, name, part='shell', style=None, kind='panel', gap=.004, r=.0022, deep=.016, nb=None, wall=None, off=0.0, gutter=True, colfn=None, back=None):
        s.name = name; s.part = part; s.style = style; s.kind = kind; s.gap = gap; s.r = r; s.deep = deep; s.nb = nb or {}; s.wall = wall; s.off = off; s.gutter = gutter; s.colfn = colfn; s.back = back

class Skin:
    def __init__(k, surf, size=.055, sizes=None, lo=False):
        """size = wanted edge length in metres; sizes(tag, a, b) may return another one for a cage edge."""
        k.S = surf; k.lo = lo; k.bm = bm = bmesh.new(); k.nl = bm.verts.layers.float_vector.new('n'); k.bl = bm.verts.layers.float_vector.new('b'); k.ml = bm.verts.layers.float_vector.new('m'); k.lk = bm.verts.layers.int.new('lock'); k.pl = bm.faces.layers.int.new('pan'); k.tl = bm.faces.layers.int.new('tag'); k.hl = bm.edges.layers.int.new('hem'); k.hems = [None]; k.pans = []; k.byname = {}; k.edges = {}
        Q = surf.cage.Q; n = surf.n; G = surf.G; P = surf.P; P0 = np.array(surf.cage.P); eds = {}
        for f, q in enumerate(Q):
            for e in range(4): eds.setdefault(tuple(sorted((q[e], q[(e+1) % 4]))), []).append((f, e))
        # chords: all edges that face each other across quads are split at the same places. dirn[edge] = the end where the chord's scale starts
        chord = {}; dirn = {}; splits = []; cr = surf.cage.cr
        def elen(f, e):
            g = G[f]; line = (g[:, 0], g[n, :], g[:, n], g[0, :])[e]; N = surf.N[line]; bend = np.arccos(np.clip((N[1:]*N[:-1]).sum(1), -1, 1)).sum(); return float(np.linalg.norm(np.diff(P[line], axis=0), axis=1).sum()), float(bend)
        for e0 in eds:
            if e0 in chord: continue
            c = len(splits); st = [e0]; chord[e0] = c; dirn[e0] = e0[0]; ls = []; near = [0.0, 0.0]; rows = ({}, {})
            while st:
                e = st.pop()
                for f, i in eds[e]:
                    q = Q[f]; a, b = q[i], q[(i+1) % 4]; d, g = q[(i+3) % 4], q[(i+2) % 4]; l, bend = elen(f, i); want = size      # a-b faces d-g
                    if sizes: want = sizes(surf.cage.tag[f], P0[a], P0[b]) or size
                    ls.append(max(l/want, bend/(.36 if not lo else .8)*min(1, l/.06))); o = tuple(sorted((d, g))); start = a if dirn[e] == a else b; os = d if start == a else g
                    if o not in chord: chord[o] = c; dirn[o] = os; st.append(o)
                    # creased sides of this quad: the edge a-d stands at a, the edge b-g at b
                    for (u, w), at in (((a, d), a), ((b, g), b)):
                        x = cr.get(tuple(sorted((u, w))), 0) if tuple(sorted((u, w))) in surf.cage.loops else 0
                        j = 0 if at == start else 1
                        if x > 1.4: near[j] = max(near[j], x)
                        for test, ds in surf.cage.fine.get(tuple(sorted((u, w))), ()):
                            if test(surf.cage.tag[f]):
                                for h in ds: rows[j].setdefault(h, []).append(h/l)
            v = sorted(ls); m = v[int(len(v)*.75)]; cnt = max(1, min(n, int(m+.55))); X = {int(round(n*i/cnt)) for i in range(cnt+1)}
            if not lo:
                for j in (0, 1):
                    if near[j]: q = [n >> int(min(4, near[j]+.6))]; X |= {x if j == 0 else n-x for x in q if 0 < x < .8*n/cnt}
                for j in (0, 1):
                    for h, q in rows[j].items():
                        x = max(1, min(n-1, int(round(n*sum(q)/len(q))))); x = x if j == 0 else n-x; X = {y for y in X if y in (0, n) or abs(y-x) > .22*n/cnt}; X.add(x)
            splits.append(sorted(X))
        vs = {}; k.tags = surf.cage.tag
        def vert(i):
            if i not in vs: v = bm.verts.new(P[i]); v[k.nl] = V(surf.N[i]); v[k.bl] = V(surf.B[i]); v[k.ml] = V(surf.BN[i]); vs[i] = v
            return vs[i]
        for f, q in enumerate(Q):
            e0, e1 = tuple(sorted((q[0], q[1]))), tuple(sorted((q[1], q[2]))); A = splits[chord[e0]]; B = splits[chord[e1]]; g = G[f]
            if dirn[e0] != q[0]: A = [n-x for x in A][::-1]
            if dirn[e1] != q[1]: B = [n-x for x in B][::-1]
            for i in range(len(A)-1):
                for j in range(len(B)-1): h = bm.faces.new([vert(g[x, y]) for x, y in ((A[i], B[j]), (A[i+1], B[j]), (A[i+1], B[j+1]), (A[i], B[j+1]))]); h[k.tl] = f
        bm.normal_update()
        if sum((f.normal.dot(f.verts[0][k.nl]) for f in bm.faces)) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.normal_update()
        k.pan('body', 'shell')
    # -- pieces
    def pan(k, name, part='shell', style=None, **o):
        if name not in k.byname: k.byname[name] = len(k.pans); k.pans.append(Pan(name, part, style, **o))
        return k.byname[name]
    def facing(k, view, lim=.06): return (lambda f, w=view.w: f.normal.dot(w) > lim) if hasattr(view, 'w') else (lambda f: f.normal.dot(view.dir(f.calc_center_median())) > lim)
    def tag(k, f): return k.tags[f[k.tl]]
    def assign(k, test, into, of=None):
        """Give whole faces to another piece. test(face, centre)."""
        i = k.byname[into]; o = {k.byname[x] for x in of} if of else None
        for f in k.bm.faces:
            if (o is None or f[k.pl] in o) and test(f, f.calc_center_median()): f[k.pl] = i
    # -- the knife
    def score(k, line, view, closed=False, where=None, snap=None, tol=None, reach=.06, lock=1):
        """Cut a drawn line into the skin (view.u, view.v coordinates). Corners near it are moved onto it, so no splinters appear.
        where(face) limits the cut, e.g. to one piece. Nothing changes its look yet: `cut` does that."""
        snap = snap or (.46 if k.lo else .34); tol = tol or (.010 if k.lo else .0009); bm = k.bm; nl, lk = k.nl, k.lk; L = np.asarray(line, float); L = L[np.concatenate([[True], np.linalg.norm(np.diff(L, axis=0), axis=1) > 1e-6])]
        if closed and np.linalg.norm(L[0]-L[-1]) < 1e-6: L = L[:-1]
        nL = len(L); lo = L.min(0)-.12; hi = L.max(0)+.12; face_ok = k.facing(view); F = []
        for f in bm.faces:
            c = view.to2([v.co for v in f.verts])
            if (c.max(0) < lo).any() or (c.min(0) > hi).any() or (where and not where(f)) or not face_ok(f): continue
            F.append(f)
        Fs = set(F); VV = list({v for f in F for v in f.verts}); ix = {v: i for i, v in enumerate(VV)}; X = view.to2([v.co for v in VV]) if VV else np.zeros((0, 2))
        if not VV: return
        def put(v, q):
            p, n = view.hit(k.S, q[0], q[1], v.co, reach)
            b, m = V(k.S.last[0]), V(k.S.last[1])
            if abs(v.co.x) < 1e-6: p.x = b.x = 0; n.x = m.x = 0; n.normalize(); m.normalize()
            v.co = p; v[nl] = n; v[k.bl] = b; v[k.ml] = m; X[ix[v]] = q
        def shortest(v): return min((e.calc_length() for e in v.link_edges), default=0)
        def fine(v, q, old):      # would the faces round v keep their shape?
            i = ix[v]
            for f in v.link_faces:
                if f not in Fs: return False
                c = [ix[w] for w in f.verts]; A0 = X[c]; A1 = A0.copy(); A1[c.index(i)] = q; ar = lambda A: ((A[:, 0]*np.roll(A[:, 1], -1)-np.roll(A[:, 0], -1)*A[:, 1]).sum())/2
                a0, a1 = ar(A0), ar(A1)
                if a0*a1 <= 0 or abs(a1) < .22*abs(a0): return False
                m = len(c); s = np.sign(a1)
                for j in range(m):      # stays convex
                    u = A1[(j+1) % m]-A1[j]; w = A1[(j+2) % m]-A1[(j+1) % m]
                    if (u[0]*w[1]-u[1]*w[0])*s < -1e-7: return False
            return True
        on = {}; D, C, S0 = seg_dist(X, L, closed); lens = np.array([shortest(v) for v in VV])
        edge_v = [abs(v.co.x) < 1e-7 or any(len(e.link_faces) < 2 or (e.link_faces[0] in Fs) != (e.link_faces[1] in Fs) for e in v.link_edges) for v in VV]
        # corners of the line first
        t = np.diff(np.concatenate([L[-1:], L, L[:1]]) if closed else L, axis=0); ang = np.abs((np.arctan2(t[1:, 1], t[1:, 0])-np.arctan2(t[:-1, 1], t[:-1, 0])+np.pi) % (2*np.pi)-np.pi); cor = [i if closed else i+1 for i in np.nonzero(ang > .45)[0]]
        for c in cor:
            d = np.linalg.norm(X-L[c], axis=1)
            for i in np.argsort(d)[:4]:
                if d[i] < .5*lens[i] and not edge_v[i] and not VV[i][lk] and VV[i] not in on and fine(VV[i], L[c], None): put(VV[i], L[c]); on[VV[i]] = float(c); break
        for i in np.argsort(D):
            v = VV[i]
            if v in on: continue
            if D[i] < .0012: on[v] = float(S0[i]); continue
            if D[i] > snap*max(.012, lens[i]): continue
            if edge_v[i] or v[lk]: continue
            if any(w in on and np.linalg.norm(X[ix[w]]-C[i]) < .25*lens[i] for w in (e.other_vert(v) for e in v.link_edges)): continue
            if fine(v, C[i], None): put(v, C[i]); on[v] = float(S0[i])
        # crossings with mesh edges
        A = L if closed else L[:-1]; B = np.roll(L, -1, 0) if closed else L[1:]; dL = B-A
        Es = list({e for f in F for e in f.edges}); E = np.array([[ix[e.verts[0]], ix[e.verts[1]]] for e in Es]); p = X[E[:, 0]]; r = X[E[:, 1]]-p; den = r[:, None, 0]*dL[None, :, 1]-r[:, None, 1]*dL[None, :, 0]; qp = A[None]-p[:, None]
        with np.errstate(divide='ignore', invalid='ignore'): t = (qp[..., 0]*dL[None, :, 1]-qp[..., 1]*dL[None, :, 0])/den; u = (qp[..., 0]*r[:, None, 1]-qp[..., 1]*r[:, None, 0])/den
        hit = (np.abs(den) > 1e-14) & (t > 0) & (t < 1) & (u >= 0) & (u < 1); H = {}
        for a, b in zip(*np.nonzero(hit)): H.setdefault(int(a), []).append((float(t[a, b]), float(b+u[a, b])))
        for a, hs in H.items():
            e = Es[a]; v0, v1 = e.verts; fine2 = v0[lk] == 2 and v1[lk] == 2; el = float(np.linalg.norm(r[a])); hs.sort(); x0 = p[a]; w0 = v0; t0 = 0.0
            for th, s in hs:
                near = False
                for v, d in ((v0, th*el), (v1, (1-th)*el)):
                    if d < (.0015 if v not in on else .004):
                        near = True
                        if v not in on: on[v] = s
                if near: continue
                e2 = next((x for x in w0.link_edges if x.other_vert(w0) is v1), None)
                if e2 is None: break
                _, nv = edge_split(e2, w0, (th-t0)/(1-t0)); q = x0+r[a]*th; ix[nv] = len(X); X = np.concatenate([X, q[None]]); VV.append(nv); put(nv, q); nv[lk] = 2 if fine2 else 1; on[nv] = s; w0 = nv; t0 = th
        for v in on: v[lk] = max(v[lk], lock)
        # split the faces along the line
        total = float(nL if closed else nL-1)
        def P_at(s): i = int(s) % nL; return A[i]+(s-int(s))*dL[i] if i < len(A) else L[-1]
        todo = [f for f in F if f.is_valid]
        while todo:
            f = todo.pop(); vs = [v for v in f.verts if v in on]
            if len(vs) < 2: continue
            vs.sort(key=lambda v: on[v]); poly = X[[ix[v] for v in f.verts]]; m = len(vs)
            for j in range(m if closed else m-1):
                a, b = vs[j], vs[(j+1) % m]; s0, s1 = on[a], on[b]
                if j == m-1: s1 += total
                if s1-s0 < 1e-6 or (closed and s1-s0 > total*.8 and m > 1 and total > 12): continue
                adj = any(e.other_vert(a) is b for e in a.link_edges if e in f.edges); mids = [P_at(s) for s in np.arange(int(s0)+1, math.ceil(s1-1e-9))]; mids = [q for q in mids if np.linalg.norm(q-X[ix[a]]) > .001 and np.linalg.norm(q-X[ix[b]]) > .001]
                line2 = np.array([X[ix[a]]]+mids+[X[ix[b]]]); keep = simplify(line2, tol); half = P_at((s0+s1)/2)
                if adj:
                    d = X[ix[b]]-X[ix[a]]; e = half-X[ix[a]]
                    if abs(d[0]*e[1]-d[1]*e[0])/max(np.linalg.norm(d), 1e-9) < .004 or len(keep) <= 2: continue
                # is this stretch of the line really inside this face?
                if not inside(half, poly)[0]: continue
                if len(keep) <= 2 and not inside((X[ix[a]]+X[ix[b]])/2, poly)[0]: continue
                co = [view.p3(q[0], q[1], (view.depth(a.co)+view.depth(b.co))/2) for q in line2[keep[1:-1]]]; before = set(f.verts)
                try: g, _ = face_split(f, a, b, coords=co)
                except Exception: continue
                if g is None: continue
                g[k.pl] = f[k.pl]; g[k.tl] = f[k.tl]; g.normal_update(); f.normal_update()
                for v in g.verts:
                    if v not in before and v not in ix:
                        q = view.to2([v.co])[0]; ix[v] = len(X); X = np.concatenate([X, q[None]]); VV.append(v); put(v, q); v[lk] = 1; on[v] = float(seg_dist(q[None], L, closed)[2][0])
                Fs.add(g); todo += [f, g]; break
        k.last = Fs
        return {f for f in Fs if f.is_valid}
    def spot(k, f):
        """A point that is surely inside a face (also a hollow one)."""
        vs = [v.co for v in f.verts]
        if len(vs) <= 4: return f.calc_center_median()
        best = None
        for t in tessellate_polygon([vs]):
            a, b, c = (vs[i] for i in t); q = (b-a).cross(c-a).length
            if best is None or q > best[0]: best = (q, (a+b+c)/3)
        return best[1]
    def cut(k, line, view, into, of=None, where=None, **o):
        """Cut a closed outline and give everything inside to the piece `into`. of = names of the pieces it may be taken from."""
        ids = {k.byname[x] for x in of} if of else None; w = (lambda f: f[k.pl] in ids and (where is None or where(f))) if ids is not None else where
        Fs = k.score(line, view, True, w, **o)
        if not Fs: return 0
        L = list(Fs); m = inside(view.to2([k.spot(f) for f in L]), np.asarray(line, float)); i = k.byname[into]; n = 0
        for f, a in zip(L, m):
            if a: f[k.pl] = i; n += 1
        return n
    def tidy(k, small=None):
        """Weld splinters: short mesh edges left by the knife. Corners of drawn lines and crossings of two lines stay."""
        small = small or (.055 if k.lo else .016)
        bm = k.bm; pl = k.pl; lk = k.lk; done = 0
        for rnd in range(3):
            bm.normal_update(); bm.edges.ensure_lookup_table(); E = sorted((e for e in bm.edges if e.calc_length() < small), key=lambda e: e.calc_length()); used = set(); tm = {}
            def rim(v): return [e for e in v.link_edges if len(e.link_faces) != 2 or e.link_faces[0][pl] != e.link_faces[1][pl]]
            def rank(v):      # 3 = must stay, 2 = on a border, 1 = on a line, 0 = free
                r = rim(v)
                if abs(v.co.x) < 1e-7: return 3 if len([e for e in r if len(e.link_faces) == 2]) else 2
                if not r: return 1 if v[lk] else 0
                if len(r) != 2: return 3
                a, b = r[0].other_vert(v).co-v.co, r[1].other_vert(v).co-v.co
                return 2 if a.length > 0 and b.length > 0 and a.angle(b) > math.radians(135 if k.lo else 156) else 3
            for e in E:
                a, b = e.verts
                if a in used or b in used or a[lk] == 2 or b[lk] == 2: continue      # 2 = rings round a wheel opening
                if not (a[lk] and b[lk]) and (e.calc_length() > .45*small or not (a[lk] or b[lk])): continue      # the fine rows beside a crease are wanted
                ra, rb = rank(a), rank(b)
                if ra > rb: a, b, ra, rb = b, a, rb, ra      # a goes, b stays
                if ra == 3: continue
                if ra == 2 and not (e in rim(a)): continue
                if ra == 1 and rb == 0: continue
                if ra == 1 and rb == 1 and small < .01: continue
                ok = True
                for f in a.link_faces:
                    if b in f.verts:
                        if len(f.verts) == 3: continue
                    vs = [b.co if v is a else v.co for v in f.verts if not (v is a and b in f.verts)]
                    if len(vs) < 3: continue
                    n = V((0, 0, 0))
                    for i in range(len(vs)): n += (vs[i]-vs[0]).cross(vs[(i+1) % len(vs)]-vs[0])
                    if n.length < 1e-9 or n.normalized().dot(f.normal) < (.5 if k.lo else .80): ok = False; break
                if not ok: continue
                tm[a] = b
                for v in (a, b):
                    used.add(v)
                    for g in v.link_edges: used.add(g.other_vert(v))
            if not tm: break
            done += len(tm); bmesh.ops.weld_verts(bm, targetmap=tm)
        bm.normal_update(); return done
    def exact(k):
        """After all cuts: put every corner exactly on the shaped surface with its true normal."""
        vs = [v for v in k.bm.verts]; B = np.array([v[k.bl] for v in vs]); M = np.array([v[k.ml] for v in vs]); M /= np.linalg.norm(M, axis=1)[:, None]; P, N = k.S.exact(B, M)
        for v, p, n in zip(vs, P.tolist(), N.tolist()): v.co = p; v[k.nl] = n
        k.bm.normal_update(); bmesh.ops.triangulate(k.bm, faces=[f for f in k.bm.faces if len(f.verts) > 4], ngon_method='BEAUTY'); k.bm.normal_update()
    def error(k, pairs):
        """For pairs of corners: how many degrees the light is wrong half way between them, plus the true point and normal there."""
        S = k.S; B = []; M = []
        for a, b in pairs: S.near((a.co+b.co)/2); B.append(S.last[0]); M.append(S.last[1])
        B = np.array(B); M = np.array(M); mid = np.array([abs(a.co.x) < 1e-6 and abs(b.co.x) < 1e-6 for a, b in pairs]); B[mid, 0] = 0; M[mid, 0] = 0; M /= np.linalg.norm(M, axis=1)[:, None]; P, N = S.exact(B, M); A = np.array([a[k.nl]+b[k.nl] for a, b in pairs]); A /= np.maximum(np.linalg.norm(A, axis=1), 1e-9)[:, None]; return np.degrees(np.arccos(np.clip((A*N).sum(1), -1, 1))), B, M, P, N
    def flip(k, rounds=3):
        """Turn diagonals so that they run along the bends of the metal, not across them."""
        bm = k.bm; pl = k.pl; n = 0; bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3], quad_method='SHORT_EDGE', ngon_method='BEAUTY'); bm.normal_update()
        for _ in range(rounds):
            E = []; X = []
            for e in bm.edges:
                if len(e.link_faces) != 2: continue
                f, g = e.link_faces
                if f[pl] != g[pl] or k.pans[f[pl]].kind == 'hole': continue
                a, b = e.verts; c = next(v for v in f.verts if v is not a and v is not b); d = next(v for v in g.verts if v is not a and v is not b); nn = f.normal+g.normal
                n1 = (d.co-c.co).cross(a.co-c.co); n2 = (b.co-c.co).cross(d.co-c.co)      # the two faces after the turn
                if n1.dot(n2) <= 0 or min(n1.length, n2.length) < .12*max(n1.length, n2.length) or abs(n1.normalized().dot(nn.normalized())) < .7 or abs(n2.normalized().dot(nn.normalized())) < .7 or bm.edges.get((c, d)): continue
                E.append((e, a, b, c, d)); X.append((a.co-b.co).length/max((c.co-d.co).length, 1e-6))
            e0 = k.error([(a, b) for e, a, b, c, d in E])[0]; e1 = k.error([(c, d) for e, a, b, c, d in E])[0]; gain = e0-e1; X = np.array(X); used = set(); m = 0
            gain = np.where(np.abs(gain) < 1.0, (X-1.3)*.5, gain-.8*np.clip(1/X-1.3, 0, 9))      # equal light: the shorter diagonal
            for i in np.argsort(-gain):
                if gain[i] < .15: break
                e = E[i][0]
                if any(f in used for f in e.link_faces): continue
                pan, tag = e.link_faces[0][pl], e.link_faces[0][k.tl]; ne = bmesh.utils.edge_rotate(e, False)
                if ne is None: continue
                for f in ne.link_faces: f[pl] = pan; f[k.tl] = tag; used.add(f)
                m += 1
            bm.normal_update(); n += m
            if m < 10: break
        return n
    def refine(k, deg=2.0, most=600, rounds=3, rim=2.2, skip=()):
        """Spend triangles where reflections need them: splits mesh edges whose middle reflects more than `deg` degrees wrong, worst first, at most `most` splits (2 triangles each), then turns
        the diagonals. Call after `exact`. rim = how much more error an edge on a cut line may have (it costs more)."""
        bm = k.bm; pl = k.pl; no = {k.byname[x] for x in skip}; total = 0; k.flip()
        for r in range(rounds):
            E = [e for e in bm.edges if e.calc_length() > .032 and not (e.verts[0][k.lk] == 2 and e.verts[1][k.lk] == 2) and len(e.link_faces) and k.pans[e.link_faces[0][pl]].kind != 'hole' and e.link_faces[0][pl] not in no]
            err, B, M, P, N = k.error([e.verts[:] for e in E]); mid = np.array([(e.verts[0].co+e.verts[1].co)/2 for e in E]); off = P-mid; off -= N*(off*N).sum(1)[:, None]; err[np.linalg.norm(off, axis=1) > .10*np.array([e.calc_length() for e in E])] = 0      # the true point lies beside the edge: splitting would fold it
            w = np.array([err[i]/(rim if (len(e.link_faces) == 2 and e.link_faces[0][pl] != e.link_faces[1][pl]) or (len(e.link_faces) == 1 and abs(e.verts[0].co.x)+abs(e.verts[1].co.x) > 1e-6) else 1) for i, e in enumerate(E)]); order = [i for i in np.argsort(-w) if w[i] > deg][:max(0, most-total) if r == rounds-1 else max(0, (most-total)//2)]
            if r == 0: k.worst = np.sort(w)[::-1]
            for i in order:
                e = E[i]; hem = e[k.hl]; ne, v = edge_split(e, e.verts[0], .5); v[k.bl] = V(B[i]); v[k.ml] = V(M[i]); v.co = V(P[i]); v[k.nl] = V(N[i]); v[k.lk] = 1; ne[k.hl] = hem; e[k.hl] = hem
            total += len(order); bm.normal_update()
            if not order: break
            k.flip(2)
        return total
    def cover(k, c, line, view, depth, st, part='shell', step=.09, grow=.004, both=True):
        """Back wall of an opening: the drawn outline, few triangles, `depth` metres below the skin. Cheaper than `floor`."""
        L = np.asarray(line, float); L = clip(inset(L, -grow), 0, 0.0) if view is not SIDE else inset(L, -grow); h = len(L)//2; L = np.concatenate([L[:h+1][simplify(L[:h+1], .003)[:-1]], np.concatenate([L[h:], L[:1]])[simplify(np.concatenate([L[h:], L[:1]]), .003)[:-1]]]); L = dense(L, step); n = len(L); r = delaunay_2d_cdt([V(p) for p in L], [], [list(range(n))], 1, 1e-6); c.part(part, both=both); P = []
        for q in r[0]:
            p, no = view.hit(k.S, *q)
            if p is None: p, no = k.S.near(view.p3(q[0], q[1], .05))
            P.append((p-view.dir(p)*depth, view.dir(p)))
        for f in r[2]:
            q = [P[i][0] for i in f]; m = [P[i][1] for i in f]
            if (q[1]-q[0]).cross(q[2]-q[0]).dot(m[0]) < 0: q = q[::-1]; m = m[::-1]
            c.face(q, m, st)
    def beside(k, line, view, dists, **o):
        """Mesh rows beside a feature line (3D points, e.g. from Surface.line), dists metres away in the drawing (negative = below / other side). Needed wherever the metal bends fast."""
        L = view.to2(line)
        for e, q in ((0, 1), (-1, -2)):      # a line that ends in the middle of the car runs on to the other side
            if view is not SIDE and abs(L[e][0]) < 2e-3: x = np.array([[-max(.05, abs(L[q][0])), L[e][1]]]); L = np.concatenate([x, L] if e == 0 else [L, x])
        t = np.gradient(L, axis=0); t /= np.maximum(np.linalg.norm(t, axis=1), 1e-9)[:, None]; n = np.stack([-t[:, 1], t[:, 0]], 1); n *= np.sign(n[:, 1:2].sum()) if abs(n[:, 1].sum()) > abs(n[:, 0].sum()) else np.sign(n[:, 0].sum())
        o.setdefault('lock', 2); k.score(L, view, **o)      # pins the line itself, or the next cut would pull its corners over
        for d in dists: k.score(L+n*d, view, **o)
    def faces(k, *names): ids = {k.byname[n] for n in names}; return [f for f in k.bm.faces if f[k.pl] in ids]
    def floor(k, c, name, depth, st, part='shell', out=None, colfn=None, both=True, z=None):
        """A copy of the faces of a piece, `depth` metres below the skin: the back of a grille, a lamp, a plate recess. out = push along this fixed direction instead of the normal. z = flat back at this z instead."""
        c.part(part, both=both); nl = k.nl
        if z is not None:
            for f in k.faces(name): c.face([(v.co.x, v.co.y, z) for v in f.verts], None, st)
            return
        for f in k.faces(name): c.face([v.co-(V(out) if out else v[nl])*depth for v in f.verts], [v[nl] for v in f.verts], colfn(f) if colfn else st)

# ================================================================== 4. the car: collects triangles, both sides, pivots
class Car:
    """Collector for one car. Everything is drawn for the RIGHT side; `both` mirrors it (parts and pivots included)."""
    def __init__(c, name, lo=False, **o):
        c.name = name; c.m = Mesh(name); c.lo = lo; c.hi = not lo; c.piv = {}; c.meta = {}; c.p = 0; c.sides = (1,); c.mat = None
        for a, b in o.items(): setattr(c, a, b)
    def part(c, name, piv=None, both=None):
        """Following triangles belong to this part. piv = its hinge. both = also mirror to the left side."""
        c.p = PI[name]
        if piv is not None:
            c.piv[name] = list(piv)
            if c.p in LEFT: c.piv[PARTS[LEFT[c.p]]] = [-piv[0], piv[1], piv[2]]
        if both is not None: c.sides = (1, -1) if both else (1,)
        return c
    def frame(c, M=None): c.mat = M; return c
    def tri(c, ps, ns, st):
        """One triangle, corners counter-clockwise seen from outside, with its own normals."""
        m = c.m; M = c.mat
        if M is not None: R = M.to_3x3(); ps = [M @ V(p) for p in ps]; ns = [R @ V(n) for n in ns]; 
        a = (st.kind, int(st.gloss*255), int(st.glow*255))
        for s in c.sides:
            pt = LEFT.get(c.p, c.p) if s < 0 else c.p
            for i in ((0, 1, 2) if s > 0 else (0, 2, 1)):
                p, n = ps[i], ns[i]; m.P.append((p[0]*s, p[1], p[2])); m.N.append((n[0]*s, n[1], n[2])); m.C.append(st.col); m.M.append((*a, pt)); m.C2.append((*st.col2, st.layer)); m.UV.append((0, 0))
    def face(c, ps, ns, st, flat=False):
        """Any polygon. ns = one normal per corner, or one for all, or None (flat)."""
        ps = [V(p) for p in ps]
        if ns is None or flat:
            n = V((0, 0, 0))
            for i in range(len(ps)): n += ps[i].cross(ps[(i+1) % len(ps)])
            if n.length < 1e-12: return
            ns = [n.normalized()]*len(ps)
        elif not isinstance(ns, (list, tuple)): ns = [ns]*len(ps)
        k = len(ps)
        if k == 3: T = ((0, 1, 2),)
        elif k == 4:
            d0 = (ps[0]-ps[2]).length; d1 = (ps[1]-ps[3]).length; e0 = V(ns[0]).dot(V(ns[2])); e1 = V(ns[1]).dot(V(ns[3]))
            if abs(e0-e1) > .004: d0, d1 = -e0, -e1      # the fold runs along the metal's bend, not across it
            T = ((0, 1, 2), (0, 2, 3)) if d0 <= d1 else ((0, 1, 3), (1, 2, 3)); nn = (ps[2]-ps[0]).cross(ps[3]-ps[1])
            if any((ps[t[1]]-ps[t[0]]).cross(ps[t[2]]-ps[t[0]]).dot(nn) < 0 for t in T): T = ((0, 1, 3), (1, 2, 3)) if d0 <= d1 else ((0, 1, 2), (0, 2, 3))
        else:
            nn = V((0, 0, 0))
            for i in range(k): nn += ps[i].cross(ps[(i+1) % k])
            T = [t if (ps[t[1]]-ps[t[0]]).cross(ps[t[2]]-ps[t[0]]).dot(nn) >= 0 else (t[0], t[2], t[1]) for t in tessellate_polygon([ps])]
        for t in T:
            if (ps[t[1]]-ps[t[0]]).cross(ps[t[2]]-ps[t[0]]).length_squared > 1e-15: c.tri([ps[i] for i in t], [ns[i] for i in t], st)
    def mesh(c, P, F, st, smooth=40, out=None, colfn=None, N=None):
        """Points and faces with normals smoothed up to `smooth` degrees. out = a point inside (faces turn away from it) or None."""
        P = [V(p) for p in P]; fn = []
        F = [[i for n, i in enumerate(f) if i != f[n-1]] for f in F]; F = [f for f in F if len(f) > 2]
        for f in F:
            n = V((0, 0, 0))
            for i in range(len(f)): n += P[f[i]].cross(P[f[(i+1) % len(f)]])
            fn.append(n)
        if out is not None:
            o = V(out)
            for i, f in enumerate(F):
                if fn[i].dot(sum((P[j] for j in f), V())/len(f)-o) < 0: F[i] = f[::-1]; fn[i] = -fn[i]
        lk = {}
        for i, f in enumerate(F):
            for j in f: lk.setdefault(j, []).append(i)
        cs = math.cos(math.radians(smooth)); un = [n.normalized() if n.length > 0 else n for n in fn]
        for i, f in enumerate(F):
            ns = []
            for j in f: n = sum((fn[g] for g in lk[j] if un[g].dot(un[i]) >= cs), V()); ns.append(n.normalized() if n.length > 1e-12 else un[i])
            c.face([P[j] for j in f], ns, colfn(i) if colfn else st)
    def grid(c, W, st, close=False, flip=False, smooth=180, caps=False, colfn=None):
        """Rows of points W[i][j] as a smooth sheet. close = last column joins the first. caps = close both ends flat."""
        a, b = len(W), len(W[0]); P = [p for r in W for p in r]; F = []
        for i in range(a-1):
            for j in range(b if close else b-1): j1 = (j+1) % b; q = [i*b+j, (i+1)*b+j, (i+1)*b+j1, i*b+j1]; F.append(q[::-1] if flip else q)
        fc = (lambda i: colfn(i // (b if close else b-1), i % (b if close else b-1))) if colfn else None
        P2 = [tuple(p) for p in P]; u = {}; re = []      # weld corners that sit on each other, so poles are smooth
        for i, p in enumerate(P2): re.append(u.setdefault(tuple(round(x, 6) for x in p), i))
        c.mesh(P, [[re[i] for i in f] for f in F], st, smooth, colfn=fc)
        if caps:
            for r, fl in ((W[0], flip), (W[-1], not flip)): c.face(list(r)[::-1] if fl else list(r), None, st)
    def done(c):
        """Write the meta block the game reads."""
        P = np.array(c.m.P); r = lambda v: [round(float(x), 3) for x in v]; have = sorted({a[3] for a in c.m.M}); c.m.meta = dict(piv={k: r(v) for k, v in c.piv.items()}, wheelR=[c.r, c.r2], zF=c.zF, zR=c.zR, track=c.track, lo=r(P.min(0)), hi=r(P.max(0)), has=have, **c.meta); return c.m

def sweep(c, path, ups, outs, prof, st, close=True, caps=True, smooth=35, flip=None, scale=None):
    """Carry a cross-section along a path. prof = [(out, up), ...] counter-clockwise when you look along the path with `out` to the right. scale = f(share 0..1) -> size, or a list."""
    W = []; n = len(path)
    for i, p in enumerate(path):
        o = V(outs[i] if isinstance(outs, list) else outs); u = V(ups[i] if isinstance(ups, list) else ups); q = (scale[i] if isinstance(scale, list) else scale(i/(n-1))) if scale else 1
        qa, qb = q if isinstance(q, tuple) else (q, q); W.append([V(p)+o*(a*qa)+u*(b*qb) for a, b in prof])
    if flip is None:      # find out which way is outside
        k = n//2; k = min(k, n-2); cen = sum(W[k], V())/len(prof); s = 0
        for j in range(len(prof) if close else len(prof)-1): a, b, d = W[k][j], W[k][(j+1) % len(prof)], W[k+1][j]; s += (d-a).cross(b-a).dot((a+b)/2-cen)
        flip = s < 0
    c.grid(W, st, close=close, smooth=smooth, flip=flip, caps=caps and close)

def shade(st, k): return Style(tuple(x*k for x in st.col), st.kind, st.gloss, st.glow)

# ================================================================== 5. from cut skin to sheet metal
def rule(k, a, b, gap=.004, r=.0022, deep=.016, gutter=True, wall=None):
    """How the edge between pieces a and b is made. gap None = no edge at all (only the colour changes). deep = one number or (for a, for b)."""
    da, db = deep if isinstance(deep, (tuple, list)) else (deep, deep); wa, wb = wall if isinstance(wall, (tuple, list)) else (wall, wall); k.edges[(a, b)] = None if gap is None else (gap, r, da, gutter, wa); k.edges[(b, a)] = None if gap is None else (gap, r, db, gutter, wb)

def build_skin(k, c, seal=None, sides=(1, -1)):
    """Write all pieces: even quads outside, 4 mm shut lines with rolled edges between them, black gutter behind each gap.
    sides = (1,) or (-1,) writes one side only: for things only one side has (fuel flap): write the right side, hand its faces back with `assign`, write the left side."""
    bm = k.bm; nl = k.nl; pl = k.pl; bm.normal_update(); seal = seal or Style('#0a0a0b', MATTE, .15); fly = c.lo; N = k.pans
    def look(pa, other):
        """None = no border."""
        A = N[pa]
        if other is None: return (A.gap, A.r, A.deep, False, A.wall)
        B = N[other]; e = k.edges.get((A.name, B.name), 0)
        if e != 0: return e
        if B.kind == 'hole': return (B.gap, B.r, B.deep, False, B.wall)
        return (max(A.gap, B.gap), A.r, A.deep, A.gutter and B.gutter, A.wall)
    by = {}
    for f in bm.faces: by.setdefault(f[pl], []).append(f)
    for pa, F in by.items():
        A = N[pa]
        if A.kind == 'hole': continue
        Fs = set(F); inc = {}; border = []
        for f in F:
            for l in f.loops:
                e = l.edge; o = [g for g in e.link_faces if g is not f]; g = o[0] if o else None
                if g is not None and g[pl] == pa: continue
                a, b = l.vert, l.link_loop_next.vert
                if g is None and abs(a.co.x) < 1e-6 and abs(b.co.x) < 1e-6: continue
                rl = look(pa, g[pl]) if g is not None else k.hems[e[k.hl]] or look(pa, None)
                if rl is None: continue
                n = (a[nl]+b[nl]).normalized(); d = b.co-a.co
                if d.length < 1e-7: continue
                t = n.cross(d).normalized(); border.append((a, b, rl, g[pl] if g is not None else None))
                inc.setdefault(a, []).append((t, rl)); inc.setdefault(b, []).append((t, rl))
        c.p = PI[A.part]; c.sides = sides; off = A.off
        P0 = {}; T = {}; hasroll = A.kind == 'panel' and not fly
        for v, L in inc.items():
            n = v[nl]; w = [rl[0]/2+(rl[1] if hasroll else 0) if A.kind != 'glass' else -.0045 for t, rl in L]; ts = [(t-n*t.dot(n)).normalized() for t, rl in L]
            if fly: P0[v] = v.co.copy(); T[v] = (ts[0], L[0][1]); continue
            def mit(w):
                if max(w) < 1e-9 and min(w) > -1e-9: return V()
                if len(ts) == 1 or ts[0].dot(ts[-1]) > .9995: return ts[0]*max(w)
                t1, t2 = ts[0], ts[-1]; q = t1.dot(t2); q = max(q, -.55); det = 1-q*q; al = (w[0]-q*w[-1])/det; be = (w[-1]-q*w[0])/det; d = t1*al+t2*be; m = max(abs(x) for x in w)*2.2; return d if d.length < m else d*(m/d.length)
            d = mit(w)
            if abs(v.co.x) < 1e-6: d.x = 0
            tt = sum(ts, V()); tt = tt.normalized() if tt.length > 1e-6 else ts[0]; P0[v] = v.co+d; g2 = mit([rl[0]/2 for t, rl in L])
            if abs(v.co.x) < 1e-6: g2.x = 0; tt.x = 0; tt.normalize()
            T[v] = (tt, L[0][1], v.co+g2)
        for f in F:
            st = A.colfn(f, f.calc_center_median()) if A.colfn else A.style
            if st is None: continue
            vs = f.verts; c.face([P0.get(v, v.co)-v[nl]*off for v in vs], [v[nl] for v in vs], st)
        if A.kind != 'panel' or fly: continue
        st = A.style or seal
        for a, b, rl, o in border:
            gap, r, deep, gut, wall = rl; ws = wall or st; ta, _, ga = T[a]; tb, _, gb = T[b]; na, nb = a[nl], b[nl]; q0, q1 = P0[a]-na*off, P0[b]-nb*off
            s0, s1 = ga-na*(r+off), gb-nb*(r+off); d0, d1 = ga-na*(deep+off), gb-nb*(deep+off); m0, m1 = (na*.3-ta).normalized(), (nb*.3-tb).normalized()
            if r > .0035:      # big radius: one step more
                h0, h1 = ga+(P0[a]-ga)*.29-na*(r*.29+off), gb+(P0[b]-gb)*.29-nb*(r*.29+off); j0, j1 = (na-ta).normalized(), (nb-tb).normalized(); c.face([h0, h1, q1, q0], [j0, j1, nb, na], st); c.face([s0, s1, h1, h0], [m0, m1, j1, j0], st)
            else: c.face([s0, s1, q1, q0], [m0, m1, nb, na], st)
            if deep > r: c.face([d0, d1, s1, s0], [-ta, -tb, -tb, -ta], ws)
            if gut and o is not None and pa < o:
                w = gap/2+.007; p = c.p; c.p = p if N[o].part == A.part else 0; e = deep-.0015; c.face([a.co-ta*w-na*e, b.co-tb*w-nb*e, b.co+tb*w-nb*e, a.co+ta*w-na*e], [na, nb, nb, na], seal); c.p = p

def clip(line, axis, value, keep=1):
    """The part of a closed outline beyond a straight line: axis 0 = u, 1 = v; keep 1 = larger values."""
    L = np.asarray(line, float); out = []; n = len(L)
    for i in range(n):
        a, b = L[i], L[(i+1) % n]; da, db = (a[axis]-value)*keep, (b[axis]-value)*keep
        if da >= 0: out.append(a)
        if da*db < 0: out.append(a+(b-a)*da/(da-db))
    return np.array(out)
def circle(z, y, r, n=72, a0=0.0): return np.array([(z+r*math.cos(a0+2*math.pi*i/n), y+r*math.sin(a0+2*math.pi*i/n)) for i in range(n)])
def join(*lines): return np.concatenate([np.asarray(l, float) for l in lines])

# ================================================================== 6. ready-made parts of a car
def wheel_arch(k, z, y, R, lip=.016, soft=.012, side=.11, top=.032, step=.05, hem=(0, .0045, .030, False, None)):
    """Cut a round wheel opening and rebuild the skin round it as a clean ring of quads (like the edge loops of a hand-made model): the lip, its step and the run-out are true curves.
    side / top = width of the ring left and right / above the wheel (keep `top` smaller than the metal between wheel and shoulder line)."""
    bm = k.bm; nl, lk = k.nl, k.lk; wid = lambda a: top+(side-top)*math.cos(a)**2; ring = lambda f: np.array([(z+f(a)*math.cos(a), y+f(a)*math.sin(a)) for a in np.linspace(0, 2*math.pi, 97)[:-1]])
    out = ring(lambda a: R+wid(a)); Fs = list(k.score(out, SIDE, True, snap=.42)); m = inside(SIDE.to2([k.spot(f) for f in Fs]), out); dead = [f for f, q in zip(Fs, m) if q]; ds = set(dead)
    chain = {v for f in dead for e in f.edges if len(e.link_faces) == 2 and (e.link_faces[0] in ds) != (e.link_faces[1] in ds) for v in e.verts}; low = sorted({(v.co.z, v.co.y) for f in dead for e in f.edges if len(e.link_faces) == 1 for v in e.verts}); lz = [p[0] for p in low]; ly = [p[1] for p in low]
    ang = lambda v: (math.atan2(v.co.y-y, v.co.z-z)+math.pi/2) % (2*math.pi)-math.pi/2; bmesh.ops.delete(bm, geom=dead, context='FACES'); C = sorted((v for v in chain if v.is_valid), key=ang); a0, a1 = ang(C[0]), ang(C[-1])
    keep = [C[0]]      # neighbours that nearly touch would give splinters
    share = [(ang(v)-a0)/(a1-a0) for v in C]
    def ends(f):
        r = []
        for s0, d in ((a0, -1), (a1, 1)):
            a = s0-d*.12
            for _ in range(200):
                p = (z+f(a)*math.cos(a), y+f(a)*math.sin(a))
                if p[1] <= np.interp(p[0], lz, ly): break
                a += d*.004
            r.append(a)
        return r
    fs = [lambda a: R+lip+soft+(wid(a)-lip-soft)*.42, lambda a: R+lip+soft, lambda a: R+lip+soft*.5, lambda a: R+lip, lambda a: R] if not k.lo else [lambda a: R]; prev = C
    if side-lip-soft < .05: fs = fs[1:]
    k.hems.append(hem); hi = len(k.hems)-1
    for n, f in enumerate(fs):
        b0, b1 = ends(f); row = []
        for v, t in zip(prev, share):
            a = lerp(b0, b1, t); q = (z+f(a)*math.cos(a), y+f(a)*math.sin(a)); p, no = SIDE.hit(k.S, q[0], q[1], v.co, .05); w = bm.verts.new(p); w[nl] = no; w[k.bl] = V(k.S.last[0]); w[k.ml] = V(k.S.last[1]); w[lk] = 2; row.append(w)
        for i in range(len(row)-1):
            k.S.near((prev[i].co+row[i+1].co)/2); g = bm.faces.new((prev[i], prev[i+1], row[i+1], row[i])); g[k.pl] = 0; g[k.tl] = k.S.face; g.normal_update()
            if g.normal.dot(row[i][nl]) < 0: g.normal_flip()
        prev = row
    for a, b in zip(prev[:-1], prev[1:]): bm.edges.get((a, b))[k.hl] = hi
    for v in C: v[lk] = 1
    bm.normal_update()
def liner(c, z, y, R, x0, x1, st, seg=18, y0=.17, y1=None, S=None):
    """Dark inside of the wheel arch: a barrel from x0 (inner wall) to x1 (just behind the lip), open below y0 (rear end) and y1 (front end, default the same). S = the surface: the outer rim then follows the body where it narrows."""
    y1 = y0 if y1 is None else y1; c.part('shell', both=True); a0, a1 = (math.asin(max(-1, min(1, (q-y)/R))) for q in (y0, y1)); A = [a0+(math.pi-a1-a0)*i/seg for i in range(seg+1)]; 
    def edge(a):
        if S is None: return x1
        p, n = SIDE.hit(S, z+R*math.cos(a), max(y+R*math.sin(a), .22)); return min(x1, p.x-.014) if p is not None else x1
    W = [[(x, y+R*math.sin(a), z+R*math.cos(a)) for x in (e, lerp(x0, e, .5), x0)] for a, e in ((a, edge(a)) for a in A)]
    c.grid(W, st, flip=True); P = [W[i][2] for i in range(seg+1)]
    for i in range(seg//2): c.face([P[i], P[seg-i], P[seg-i-1], P[i+1]] if seg-i-1 != i+1 else [P[i], P[seg-i], P[i+1]], V((1, 0, 0)), st)
def lathe(c, prof, seg, st, at=(0, 0, 0), smooth=35, phase=0.0, turn=1.0, a0=0.0):
    """Turned shape round the x axis: prof = [(x, r), ...]. The outside is on the left when you walk along the profile towards +x with r up, i.e. write tyres from inside to outside. st = style or list per band."""
    X, Y, Z = at; full = turn >= 1; n = seg if full else seg+1; R = [[(X+x, Y+r*math.sin(phase+a0+2*math.pi*turn*j/seg), Z+r*math.cos(phase+a0+2*math.pi*turn*j/seg)) for j in range(n)] for x, r in prof]
    if isinstance(st, Style): c.grid(R, st, close=full, smooth=smooth, flip=False); return
    c.grid(R, st[0], close=full, smooth=smooth, flip=False, colfn=lambda i, j: st[i])

# ------------------------------------------------------------------ small solids
def frame_at(p, out, up=(0, 1, 0)):
    """Matrix with x = to the right (seen from outside), y = up, z = out of the surface."""
    w = V(out).normalized(); u = V(up)-w*V(up).dot(w); u = u.normalized() if u.length > 1e-5 else V((0, 0, 1)); r = u.cross(w); M = Matrix((r, u, w)).transposed().to_4x4(); M.translation = V(p); return M
def rbox(c, M, w, h, d, st, r=0.0, taper=1.0, skip=()):
    """Box centred on x and y of M, standing on z = 0 and rising to z = d. r = chamfered edges with soft normals. skip = '-z' etc. leaves sides away."""
    X, Y = w/2, h/2; ax = {'x': 0, 'y': 1, 'z': 2}; lo = (-X, -Y, 0.0); hi = (X, Y, d); r = min(r, .48*min(w, h, d))
    def pt(sx, sy, sz, a):
        s = (sx, sy, sz); p = [hi[i]-(0 if i == a else r) if s[i] > 0 else lo[i]+(0 if i == a else r) for i in range(3)]; t = lerp(1, taper, p[2]/d if d else 0); return M @ V((p[0]*t, p[1]*t, p[2]))
    R = M.to_3x3(); I = [R @ V(e) for e in ((1, 0, 0), (0, 1, 0), (0, 0, 1))]
    for a in range(3):
        b, e = (a+1) % 3, (a+2) % 3
        for s in (1, -1):
            if ('+' if s > 0 else '-')+'xyz'[a] in skip: continue
            q = []
            for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1)): t = [0, 0, 0]; t[a] = s; t[b] = u; t[e] = v; q.append(pt(*t, a))
            c.face(q if s > 0 else q[::-1], I[a]*s, st)
            if r and s > 0:
                for s2 in (1, -1):      # edges between the sides a and b
                    for s1 in (1, -1):
                        if ('+' if s1 > 0 else '-')+'xyz'[a] in skip or ('+' if s2 > 0 else '-')+'xyz'[b] in skip: continue
                        def T(ez, side): t = [0, 0, 0]; t[a] = s1; t[b] = s2; t[e] = ez; return pt(*t, side)
                        q = [T(-1, a), T(-1, b), T(1, b), T(1, a)]; n = [I[a]*s1, I[b]*s2, I[b]*s2, I[a]*s1]
                        if s1*s2 < 0: q = q[::-1]; n = n[::-1]
                        c.face(q, n, st)
    if r:
        for sx in (1, -1):
            for sy in (1, -1):
                for sz in (1, -1):
                    if any(('+' if s > 0 else '-')+x in skip for s, x in ((sx, 'x'), (sy, 'y'), (sz, 'z'))): continue
                    q = [pt(sx, sy, sz, a) for a in range(3)]; n = [I[0]*sx, I[1]*sy, I[2]*sz]
                    if sx*sy*sz < 0: q = q[::-1]; n = n[::-1]
                    c.face(q, n, st)
def tube(c, path, r, st, seg=8, caps=True, r2=None):
    """Round bar along points."""
    P = [V(p) for p in path]; n = len(P); W = []; a = None
    for i, p in enumerate(P):
        t = (P[min(i+1, n-1)]-P[max(i-1, 0)]).normalized(); a = (a-t*a.dot(t)).normalized() if a is not None else (t.cross(V((0, 1, 0))) if abs(t.y) < .95 else t.cross(V((1, 0, 0)))).normalized(); b = t.cross(a); q = r if r2 is None else lerp(r, r2, i/(n-1)); W.append([p+(a*math.cos(2*math.pi*k/seg)+b*math.sin(2*math.pi*k/seg))*q for k in range(seg)])
    c.grid(W, st, close=True, smooth=60, flip=True, caps=caps)
def strip(c, pts, outs, h, d, st, lip=.45, closed=False, taper=None, back=False):
    """Light guide or moulding: a soft half-round bar of height h that stands d above its base line. pts = 3D base line, outs = outward direction per point (or one)."""
    n = len(pts); W = []; pts = [V(p) for p in pts]
    for i, p in enumerate(pts):
        a, b = (pts[(i-1) % n], pts[(i+1) % n]) if closed else (pts[max(i-1, 0)], pts[min(i+1, n-1)]); t = (b-a).normalized(); w = V(outs[i] if isinstance(outs, list) else outs); w = (w-t*w.dot(t)).normalized(); v = w.cross(t).normalized(); q = taper(i/(n-1)) if taper else 1; H = h*q/2
        W.append([p+v*H, p+v*H+w*d*lip, p+v*H*.55+w*d, p-v*H*.55+w*d, p-v*H+w*d*lip, p-v*H])
    if closed: W.append(W[0])
    c.grid(W, st, smooth=80, flip=True)
    if not closed: c.face(W[0][::-1], None, st); c.face(W[-1], None, st)
def lamp_line(S, view, pts, depth, step=.055):
    """2D drawing line -> 3D points `depth` below the skin and their outward directions."""
    L = path2(pts, step) if len(pts) > 2 else dense(pts, step, False); P = []; W = []
    for a, b in L: p, n = view.at(S, a, b, depth); P.append(p); W.append(view.dir(p))
    return P, W
def projector(c, M, w=.030, h=.026, d=.05, bezel=None, lens=None, glassy=None, seg=10):
    """Small rectangular LED module: black tube with a bright chamfer and a domed lens deep inside. M: z out."""
    bezel = bezel or Style('#0c0c0d', MATTE, .8); lens = lens or Style('#dfe9f5', HEAD, .9, .8); ring = glassy or Style('#8d9197', METAL, .85); N = 8
    def rr(sx, sy, z, p=4.0): return [M @ V((sx/2*math.copysign(abs(math.cos(t))**(2/p), math.cos(t)), sy/2*math.copysign(abs(math.sin(t))**(2/p), math.sin(t)), z)) for t in [2*math.pi*(i+.5)/N for i in range(N)]]
    c.grid([rr(w, h, -d), rr(w, h, 0)], bezel, close=True, smooth=60, flip=True); c.grid([rr(w, h, 0), rr(w*.84, h*.82, -.002)], ring, close=True, smooth=60, flip=True); c.grid([rr(w*.84, h*.82, -.002), rr(w*.72, h*.70, -.014)], bezel, close=True, smooth=60, flip=True)
    glass = Style('#1c222a', MATTE, 1.0); c.grid([rr(w*.72, h*.70, -.014), rr(w*.60, h*.58, -.006, 2.8), rr(w*.34, h*.34, .0, 2.4)], glass, close=True, smooth=80, flip=True); c.grid([rr(w*.34, h*.34, .0, 2.4), [M @ V((0, 0, .001))]*N], lens, close=True, smooth=80, flip=True)

def subd(c, P, F, st, level=2, cr=None, colfn=None, solve=0):
    """Small smooth solid from its own cage (mirrors, seats, scoops): points, quads (counter-clockwise from outside), creases {(a, b): sharpness}."""
    X, G = catmull(P, F, {tuple(sorted(e)): w for e, w in (cr or {}).items()}, level+1); nf = len(F); n = 1 << (level+1); g = G; FF = np.stack([g[:, :-1, :-1], g[:, 1:, :-1], g[:, 1:, 1:], g[:, :-1, 1:]], -1).reshape(-1, 4); cc = np.cross(X[FF[:, 2]]-X[FF[:, 0]], X[FF[:, 3]]-X[FF[:, 1]]); inv = ((X[FF[:, 0]]-X.mean(0))*cc).sum() < 0; cc = -cc if inv else cc; N = np.stack([np.bincount(FF.ravel(), np.repeat(cc[:, d], 4), len(X)) for d in range(3)], 1); N /= np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]
    for f in range(nf):
        s = colfn(f) if colfn else st
        if s is None: continue
        for i in range(0, n, 2):
            for j in range(0, n, 2): q = [g[f, i, j], g[f, i+2, j], g[f, i+2, j+2], g[f, i, j+2]]; q = q[::-1] if inv else q; c.face([X[a] for a in q], [V(N[a]) for a in q], s)
def loft_cage(secs):
    """Cage from sections (each a ring of the same number of points, counter-clockwise seen from the FIRST section's outside), ends closed when they have 4 points."""
    n = len(secs[0]); P = [tuple(p) for s in secs for p in s]; F = []
    for a in range(len(secs)-1):
        for j in range(n): F.append((a*n+j, a*n+(j+1) % n, (a+1)*n+(j+1) % n, (a+1)*n+j)[::-1])
    def cap(o, rev):
        if n == 4: F.append(tuple(range(o, o+4))[::-1] if rev else tuple(range(o, o+4)))
        elif n == 6: q = [(o, o+1, o+2, o+3), (o, o+3, o+4, o+5)]; F.extend([x[::-1] if rev else x for x in q])
        elif n == 8: q = [(o, o+1, o+2, o+3), (o, o+3, o+4, o+7), (o+4, o+5, o+6, o+7)]; F.extend([x[::-1] if rev else x for x in q])
    cap(0, False); cap((len(secs)-1)*n, True); return P, F
INTER = '/usr/share/fonts/opentype/inter/'      # SIL Open Font License
def label(c, M, text, size, st, depth=0.0, font='InterDisplay-SemiBold.otf', res=2, spacing=1.0):
    """Flat letters cut from Inter (x right, y up, z out of M). depth > 0 = raised letters."""
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = text; q = INTER+font if font else ''
    if os.path.exists(q): cu.font = bpy.data.fonts.load(q, check_existing=True)
    cu.size = size; cu.extrude = depth/2; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.resolution_u = res; cu.space_character = spacing; cu.fill_mode = 'FRONT' if not depth else 'BOTH'
    ob = bpy.data.objects.new('t', cu); me = ob.to_mesh(); P = [M @ V((v.co.x, v.co.y, v.co.z+depth/2)) for v in me.vertices]; F = [list(p.vertices) for p in me.polygons]; w = M.to_3x3() @ V((0, 0, 1)); out = []
    for f in F:
        n = V((0, 0, 0))
        for i in range(len(f)): n += P[f[i]].cross(P[f[(i+1) % len(f)]])
        if n.length < 1e-12: continue
        d = n.normalized().dot(w)
        if d < -.5 and depth: continue
        out.append(f if depth or d > 0 else f[::-1])
    ob.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.curves.remove(cu); c.mesh(P, out, st, 30)

# ------------------------------------------------------------------ wheels
TYRE_T = Style('#141415', RUBBER, .25, 0.0); TYRE_S = Style('#151516', RUBBER, .3, 1.0)
def tyre(c, at, r, w, R, seg=46, lo=False):
    h = w/2
    if lo: lathe(c, [(-h, R), (-h*.92, r), (h*.86, r), (h, r-.04), (h*.95, R)], seg, [TYRE_S, TYRE_T, TYRE_S, TYRE_S], at, 40); return
    pr = [(-h+.012, R), (-h-.002, R+.035), (-h+.010, r-.018), (-h+.040, r), (h-.044, r), (h-.018, r-.008), (h-.003, r-.030), (h+.004, r-.058), (h+.001, R+.022), (h-.013, R-.002)]
    lathe(c, pr, seg, [TYRE_S]*2+[TYRE_T]*3+[TYRE_S]*4, at, 50)
def wheel_lo(c, at, r, w, R, face, dark, seg=18, n=20):
    """Far version of a wheel: tyre, and a disc whose light and dark wedges read as spokes."""
    h = w/2; lathe(c, [(-h, r-.02), (h*.86, r), (h, r-.05), (h*.92, R)], seg, [TYRE_T, TYRE_S, TYRE_S], at, 60); X, Y, Z = at; P = [V((X+h*.80, Y+R*math.sin(2*math.pi*i/n), Z+R*math.cos(2*math.pi*i/n))) for i in range(n)]; o = V((X+h*.55, Y, Z))
    for i in range(n): c.face([o, P[i], P[(i+1) % n]][::-1], None, face if i % 2 else dark)
def rim(c, at, w, R, face, dark, seg=46, lip=None, deep=.085):
    """Barrel and lip. Returns the x of the lip and the depth of the well."""
    h = w/2; lip = lip or face; lathe(c, [(h-.014, R), (h-.006, R-.004), (h-.012, R-.014)], seg, lip, at, 60); lathe(c, [(h-.012, R-.014), (h-.045, R-.024), (h-.10, R-.030)], seg, dark, at, 60); lathe(c, [(h-.092, R-.0265), (-h+.03, R-.026), (-h+.01, R-.004)], max(20, seg//2), dark, at, 60)
def spokes(c, at, w, R, n=10, pair=(.010, .030), width=(.017, .013), dish=.075, thick=(.040, .020), face=None, side=None, r0=.050, power=1.9, twist=0.0, steps=4, phase=0.0, bev=.004):
    """n twin spokes (pair = half distance between the two blades at hub and rim; pair (0, 0) = single spokes). The front face curves inwards (concave): dish = how deep the hub sits behind the lip."""
    X, Y, Z = at; h = w/2; r1 = R-.012; q = V((X, Y, Z))
    def fx(t): return h-.014-dish*(1-t**power)
    for i in range(n):
        a = 2*math.pi*i/n+phase
        for s in ((1, -1) if pair[1] > 0 else (1,)):
            W = []
            for j in range(steps+1):
                t = j/steps; r = lerp(r0, r1, t); aa = a+twist*t*t; d = V((0, math.sin(aa), math.cos(aa))); e = V((0, math.cos(aa), -math.sin(aa))); o = s*lerp(pair[0], pair[1], sm(t)) if pair[1] > 0 else 0; b = lerp(width[0], width[1], t)/2; x = fx(t); k = lerp(thick[0], thick[1], t); base = q+d*r+e*o
                W.append([base-e*b*1.15+V((x-k, 0, 0)), base-e*b*1.02+V((x-bev, 0, 0)), base-e*(b-bev*.6)+V((x, 0, 0)), base+e*(b-bev*.6)+V((x, 0, 0)), base+e*b*1.02+V((x-bev, 0, 0)), base+e*b*1.15+V((x-k, 0, 0))])
            c.grid(W, side, smooth=32, flip=True, colfn=lambda u, v: face if v in (1, 2, 3) else side)
def hub(c, at, w, dish, face, dark, cap, nuts=5, r=.078, nr=.056, seg=20, nut=None):
    X, Y, Z = at; x = w/2-.014-dish; lathe(c, [(x-.045, r+.004), (x-.004, r), (x+.001, r-.006), (x+.001, .036)], seg, [dark, face, face], at, 35); lathe(c, [(x+.001, .036), (x+.010, .034), (x+.012, .029), (x+.013, 0)], seg, cap, at, 35); nut = nut or Style('#55585d', METAL, .7)
    for i in range(nuts): a = 2*math.pi*(i+.5)/nuts; lathe(c, [(x-.002, .0105), (x+.012, .0095), (x+.015, .006), (x+.015, 0)], 6, nut, (X, Y+nr*math.sin(a), Z+nr*math.cos(a)), 25)
def bolts(c, at, x, r, n, st, size=.006, phase=0.0):
    for i in range(n): a = 2*math.pi*i/n+phase; lathe(c, [(x-.003, size), (x+.004, size*.86), (x+.004, 0)], 5, st, (at[0], at[1]+r*math.sin(a), at[2]+r*math.cos(a)), 25)
def brake(c, at, x, r, cal, part, front=True, seg=32, disc=None, hat=None):
    """Disc (turns with the wheel) and caliper (stays with the car). x = outer face of the disc relative to the wheel centre."""
    disc = disc or Style('#9a9da2', DISC_K, .75); hat = hat or Style('#2a2b2e', METAL, .55); lathe(c, [(x-.030, r), (x, r), (x, r*.60)], seg, [disc, disc], at, 30); lathe(c, [(x, r*.60), (x+.012, r*.56), (x+.014, r*.25)], seg//2, hat, at, 30)
    c.part('shell', both=True); a0 = math.radians(90 if front else 90); a0 = math.radians(-8 if front else 188); W = []; n = 6; X, Y, Z = at
    for i in range(n+1):
        a = a0+math.radians(-30+60*i/n); e = 1-.10*abs(2*i/n-1)**3; d = V((0, math.sin(a), math.cos(a))); W.append([V((X+q, Y, Z))+d*(rr*r) for q, rr in ((x-.055, .62), (x+.020, .62), (x+.036, .70), (x+.038, .93*e), (x+.026, 1.10*e), (x-.055, 1.10*e))])
    c.grid(W, cal, close=True, smooth=40, flip=False, caps=True)

# ------------------------------------------------------------------ cabin (everything CABIN kind unless told otherwise)
CLOTH = Style('#1b1b1e', CABIN_K, .15); LEATHER = Style('#232226', CABIN_K, .35); SOFT = Style('#141416', CABIN_K, .2)
def seat(c, x, z, y=.30, w=.50, k=.93, lean=21, main=None, side=None, rest=True):
    """Sports seat from soft blocks: cushion, back, bolsters, shoulders, head rest. (x, z) = hip point, y = floor side of the cushion, k = size of the back, lean in degrees."""
    main = main or Style('#2e2d31', CABIN_K, .15); side = side or Style('#151517', CABIN_K, .35); q = w/.50; old = c.mat; Y = Matrix.Rotation(math.pi, 4, 'Y'); U = Matrix.Rotation(-math.pi/2, 4, 'X')
    def put(M): c.mat = M if old is None else old @ M
    put(Matrix.Translation((x, y+.03, z-.12)) @ Matrix.Rotation(math.radians(5), 4, 'X') @ U); I = Matrix.Identity(4)
    rbox(c, I, .30*q, .50, .125, main, .035, skip=('-z',))
    for s in (1, -1): rbox(c, Matrix.Translation((s*.200*q, -.01, 0)) @ Matrix.Rotation(-s*.22, 4, 'Y'), .105*q, .49, .175, side, .036, skip=('-z',))
    put(Matrix.Translation((x, y+.13, z+.13)) @ Matrix.Rotation(math.radians(lean), 4, 'X') @ Matrix.Scale(k, 4)); rbox(c, Matrix.Translation((0, .27, .06)) @ Y, .29*q, .54, .115, main, .035); T = Matrix.Translation
    for s in (1, -1): rbox(c, T((s*.195*q, .25, .065)) @ Matrix.Rotation(-s*.34, 4, 'Y') @ Y, .115*q, .50, .185, side, .038)
    rbox(c, T((0, .585, .06)) @ Y, .43*q, .150, .105, side, .045); rbox(c, T((0, .30, .062)), .40*q, .62, .035, side, .02, skip=('-z',))
    if rest: rbox(c, T((0, .745, .065)) @ Matrix.Rotation(-.10, 4, 'X') @ Y, .245*q, .165, .105, side, .042)
    c.mat = old
def wheel_ring(c, p, r=.18, tilt=24, st=None, hubst=None, tr=.016, seg=22):
    """Steering wheel with three spokes. tilt in degrees from upright."""
    st = st or Style('#101011', CABIN_K, .45); hubst = hubst or Style('#17181a', CABIN_K, .4); M = Matrix.Translation(p) @ Matrix.Rotation(math.radians(-tilt), 4, 'X'); old = c.mat; c.mat = M if old is None else old @ M
    W = [[V(((r+tr*math.cos(b))*math.cos(a)*1.0, (r+tr*math.cos(b))*math.sin(a)*(.94 if math.sin(a) < 0 else 1), tr*math.sin(b))) for b in [2*math.pi*j/6 for j in range(6)]] for a in [2*math.pi*i/seg for i in range(seg+1)]]; c.grid(W, st, close=True, smooth=80, flip=False)
    rbox(c, Matrix.Translation((0, -.012, -.028)), .13, .10, .04, hubst, .012, taper=.85)
    for a in (0, 180, 270): A = math.radians(a); rbox(c, Matrix.Rotation(A, 4, 'Z') @ Matrix.Translation((.11, 0, -.012)), .13, .030 if a != 270 else .04, .012, hubst)
    c.mat = old
def patch(c, S, view, us, vs, depth, st, flip=False, keep=None, bend=None):
    """Coarse sheet that follows the body `depth` metres inside: door cards, head lining, inner side of a bonnet. us, vs = drawing coordinates; flip = visible from inside."""
    G = [[None]*len(vs) for _ in us]
    for i, a in enumerate(us):
        for j, b in enumerate(vs): v = b(a) if callable(b) else b; p, n = view.hit(S, a, v); G[i][j] = (p-n*depth, -n if flip else n)
    for i in range(len(us)-1):
        for j in range(len(vs)-1):
            q = [G[i][j], G[i+1][j], G[i+1][j+1], G[i][j+1]]; P = [a for a, _ in q]; N = [b for _, b in q]
            if (P[2]-P[0]).cross(P[3]-P[1]).dot(N[0]) < 0: P = P[::-1]; N = N[::-1]
            c.face(P, N, st)
def reveal(c, S, view, line, width, depth, st, step=.11):
    """Inner frame of a window: a band that follows its outline just inside the metal, seen from the cabin and through the opposite glass."""
    L = dense(line if view is SIDE else clip(line, 0, 0.0), step); keep = [0]
    for i in range(1, len(L)):
        if np.linalg.norm(L[i]-L[keep[-1]]) > step*.6: keep.append(i)
    L = L[keep]; O = []; n = len(L); ar = (L[:, 0]*np.roll(L[:, 1], -1)-np.roll(L[:, 0], -1)*L[:, 1]).sum(); t = np.roll(L, -1, 0)-np.roll(L, 1, 0); t /= np.linalg.norm(t, axis=1)[:, None]; nn = np.stack([t[:, 1], -t[:, 0]], 1)*(1 if ar > 0 else -1); A = []; B = []
    def at(q): p, a = view.hit(S, *q); return (p, a) if p is not None else S.near(view.p3(q[0], q[1], view.depth(A[-1][0]) if A else 1.2))
    for q, m in zip(L, nn): p, a = at(q); r, b = at(q+m*width); A.append((p-a*depth*.4, -a)); B.append((r-b*depth, -b))
    for i in range(n):
        j = (i+1) % n
        if abs(A[i][0].x) < .03 and abs(A[j][0].x) < .03 and view is not SIDE: continue
        P = [A[i][0], A[j][0], B[j][0], B[i][0]]; N = [A[i][1], A[j][1], B[j][1], B[i][1]]
        if (P[2]-P[0]).cross(P[3]-P[1]).dot(N[0]) < 0: P = P[::-1]; N = N[::-1]
        c.face(P, N, st)
def tub(c, x, z0, z1, y0, y1, st, front=True, back=True, step=0.0):
    """Open box (engine bay, boot): floor, two sides, ends, seen from inside. Right half only, mirrored by `sides`."""
    c.face([(0, y0, z0), (0, y0, z1), (x, y0, z1), (x, y0, z0)], None, st); c.face([(x, y0, z0), (x, y0, z1), (x, y1, z1), (x, y1, z0)], None, st)
    if front: c.face([(0, y0, z0), (x, y0, z0), (x, y1, z0), (0, y1, z0)], None, st)
    if back: c.face([(x, y0, z1), (0, y0, z1), (0, y1, z1), (x, y1, z1)], None, st)
