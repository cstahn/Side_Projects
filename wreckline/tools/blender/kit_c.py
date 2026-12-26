"""KIT C: car bodies laid panel by panel on one smooth master shape.

THE IDEA
  1. form(...) makes the MASTER SHAPE: one closed smooth body from design curves (silhouette, plan, section, character line, arches, glasshouse). It is a function
     f(x, y, z) = about the distance to the surface, so a point and a normal can be asked anywhere. No mesh yet.
  2. Pen draws LINES on it, in the view a designer would use: side (z, y), plan (x, z), front / rear (x, y), or 3D points that are snapped to the skin.
  3. Loop trims lines where they cross into a closed outline. Car.panel fills an outline with an even grid of quads that follows the character lines (rails), takes every
     corner AND ITS NORMAL from the master, pulls the rim back by half a shut line and bends it in. So reflections run across all gaps by themselves.
  4. Recesses are holes in a panel (rim style with a deep roll) with a floor (Car.bed) behind. Lamp covers and glass are panels on the same outline: always flush.
  5. Everything is built ONCE for x >= 0 and mirrored by Car.done(). What stands across the middle is built with mid=True.
Coordinates: x right, y up, -z forward, metres. Paint is white (PAINTS, PAINT2S); the game colours it.

A NEW BODY, STEP BY STEP  (kit_c_rivet.py is the worked example, EXAMPLES at the bottom has master shapes of a hatchback, a van and a wedge to start from)
  a. S = form(...) and c = preview(S): a dense plain mesh. Photograph it with studio.py (--clay, --zebra) with two plain wheels. Get the stance right here; it takes seconds.
  b. c = Car(name, S, lo, r=, r2=, zF=, zR=, track=); p = c.pen. Draw the lines: sill, door front and rear, belt, arches, bonnet edge, screens, lamps, bumper joints.
     Let lines run 3 to 10 cm PAST the lines they meet; Loop cuts them.
  c. For each part: c.part('doorR', pivot) then c.panel(Loop(VIEW, [line, line, ...]), PAINTS, rails=[(ridge, .016)], holes=[...]). Neighbours use the same Line object.
  d. Details: bed, guide, projector, frame, slab, mirror, wheel, liner, cabin, bay, beam, under, exhaust, plate, badge, scoop, wiper.
  e. m = c.done(); check(m); pack(m, name) -> write_pack(path, [full, lo]). lo=True builds the far version from the same lines: about 3 x coarser, no rims, recesses become dark
     patches. Leave out small things with `if c.hi`.

MASTER SHAPE  form(side, top, nose, tail, house, arches, floor, blend): every number may be a number, [(z, value), ...] or a Curve. See its docstring. Useful to know:
  - The character line is where two leaning planes meet: `up` leans the upper one in, `dn` the lower one; `crisp` is the radius: .006 is a knife edge, .07 has faded away.
  - rock is a third plane, the sill, that comes out again below; where it meets the door is a crisp valley. Give it a k of .012 to .02.
  - blends are hyperbolas: k is about .7 x the radius, and the shape loses k/2 at a square corner, so make widths a little larger than you want to measure.
  - house.k is the fillet where the glasshouse stands on the body: .03 beside doors, .12 where a rear pillar melts into the hip, .01 near house.end.
  - Bus and van: house base wide, lean .05 to .1, front=dict(deg=50..85), back=dict(deg=80..88). Pickup: end the house behind the cab (back=dict(deg=80)) and cut the bed as an outline.
  - extra(F, x, y, z) lets you add or cut any other volume (smin adds, smax(F, -G, k) cuts).

LINES   Pen.side/plan/front/rear(points, edge), Pen.snap(3D points), Pen.arch(z, y, r), Pen.mid(z0, z1), Pen.midfront/midrear(y0, y1), Pen.midto(view, (y, z), (y, z)).
  A point (a, b, 's') is a sharp corner. Line.rev(), .part(a, b), .edge(style). Edge styles are names in EDGES or dicts: gap = half the shut line, roll = depth of the bent rim,
  lip = radius (over .0015 costs twice the triangles), st = its Style. 'sym' = on the middle plane, 'none' = just ends.
LOOP    Loop(view, lines) in walking order, either way round. Each line is walked from its start to its end; use .rev() where you walk it backwards ("runs the wrong way round" tells you).
VIEWS   The view must see the whole panel (no spot steeper than about 75 degrees). FLANK sees from the sill to the middle of the roof, HOODV bonnet and windscreen, DECK the tail deck,
  CREST tail edges that run across, NOSE and TAILV wrap round the corners, PLAN SIDE FRONT REAR are flat on.
PANEL   rails must run left to right in the view (across the view's u axis): z in FLANK, HOODV, DECK; x in CREST; round the corner in NOSE and TAILV. (line, .016) = a close pair of
  rows for a crease. bands=[(0, 1, STYLE)] colours the strip between rail 0 and rail 1. off = lay it above (+) or below (-) the skin; flip=True looks from inside (door cards, lids).
SOLIDS  grid (any sheet of corners, smooths itself), lathe, loft, rbox, tube, bead (outline carried along a surface line), slab (blade along a line in plan), sheet(fn(u, v)), ribbon, fan.
  lathe profiles: walk towards +axis over the outside; a face that looks along +axis is walked from large to small radius. Wrong way = invisible in the game.

TWO MORE EXAMPLES   car_vesper.py (long GT: front wing crests, black windscreen mask in one panel, a tail flap that stands up) and car_switchblade.py (folded wedge).
  - top.wing with inn / out slopes = folded front wings. Their inner face is not seen from the side: give it a panel and a view of its own (INV there), sharing the crest line (edge gap 0).
  - Car.round = .7 puts more corners round the wheel arches. wheel(sweep=17) = turbine spokes. frame(back=True) = black print also seen from inside. preview(arches=[(z, y, r)]) = holes for wheels.

THE BACK AND WHAT BREAKS OPEN (v0.2.1)   The player looks at the back nearly all the time, from 1.75 to 1.95 m up and 5.7 to 6.2 m behind.
  - The lower edge of the rear bumper is ONE line: about y .43 in the middle, .45 at the corners, up to the wheel arch. Below it nothing but the diffuser stands between the tyres (|x| < .65).
    A thin sheet from that line inwards closes the bumper from below; liner(a0=12) ends the wheel tub there.
  - diffuser: its blades may not hang lower in the picture than the tyres stand, or the car seems to float on them: rise = .36 to .40.
  - belly (underside in three greys), doorcard, aperture (posts and sill of an open door), bay: their colours are in LIFT, so that pack() leaves light in them.
  - spots(line, n) -> meta tailLine / lampLine, where the game puts its small glows. Letters and plates are cut from Inter (OFL).

TRAPS
  - A wheel tub (liner) is higher than the bonnet beside it on a low car: x0 must stay outside the crest of the wing, or it comes out through the bonnet. The same goes for the dashboard.
  - An outline must keep about 3 cm away from a sharp crease of the master shape, or run exactly along it with a gap: normals flip there and the edge looks ragged.
  - Two outlines that run nearly parallel have no clear crossing: use ONE line for both neighbours.
  - The game draws front faces only, studio.py draws both. Look at a panel from outside AND inside; check() counts corners whose normal fights the winding.
  - c.part(...) stays in force until the next one. liner, cabin, bay, beam, under switch to 'shell' themselves; wheel leaves 'shell' behind.
  - Wheel parts spin: caliper and shield therefore go to 'shell'. Doors swing without their glass: window frames belong to 'shell'.
  - GRILLE is drawn by position. Keep it flat and upright (z = whole number / 55 suits studio.py), not bent along the body.
  - A line drawn in a view that sees the surface edge-on jumps. Use Pen.snap with 3D points there.
  - A panel's outline must not touch its own hole. A hole on the middle line is not a hole: walk round it with the outline (see the front bumper).
  - Triangles go fast into rims (4 per 7 cm), guides and wheels. Budget: about 13,000 paint, 9,500 wheels, 3,000 lamps, 2,500 cabin.
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from wl import *
from mathutils.geometry import delaunay_2d_cdt

PARTS = ['shell','bumperF','bumperR','hood','trunk','doorL','doorR','mirrorL','mirrorR','spoiler','wheelFL','wheelFR','wheelRL','wheelRR',
         'glassF','glassR','glassL','glassRt','lights','extra']
PI = {n: i for i, n in enumerate(PARTS)}
TO_LEFT = {PI['doorR']: PI['doorL'], PI['mirrorR']: PI['mirrorL'], PI['glassRt']: PI['glassL'], PI['wheelFR']: PI['wheelFL'], PI['wheelRR']: PI['wheelRL']}
A3 = lambda p: np.asarray(p, float).reshape(-1, 3)
def unit(v): v = np.asarray(v, float); return v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)

# =================================================================== 1. curves and smooth blends
class Curve:
    """A number that changes along the car: Curve([(z, value), ...], soft). Never overshoots, and its curvature is smooth, so reflections are too.
    soft = metres over which corners are rounded. A third entry 's' in a point keeps a sharp corner there. Beyond the ends it goes on straight for 0.6 m."""
    def __init__(s, pts, soft=.08, pad=.6):
        pts = sorted(((float(p[0]), float(p[1]), len(p) > 2) for p in pts)); x = np.array([p[0] for p in pts]); y = np.array([p[1] for p in pts]); s.x0 = x[0]-pad; s.x1 = x[-1]+pad
        s.h = max(.0008, min(.004, soft/6)); n = int(math.ceil((s.x1-s.x0)/s.h))+1; X = s.x0+np.arange(n)*s.h; out = np.empty(n); cut = [0]+[i for i in range(1, len(pts)-1) if pts[i][2]]+[len(pts)-1]
        for a, b in zip(cut[:-1], cut[1:]) if len(pts) > 1 else []:
            lo = X >= (x[a] if a else -1e9); hi = X <= (x[b] if b < len(pts)-1 else 1e9); m = lo & hi; k = 5*soft; XX = np.arange(x[a]-k-pad, x[b]+k+pad, s.h); Y = s._pchip(x[a:b+1], y[a:b+1], XX)
            g = np.exp(-.5*(np.arange(-3.5*soft, 3.5*soft+s.h, s.h)/soft)**2); g /= g.sum(); w = len(g)//2; Y = np.convolve(np.pad(Y, w, mode='reflect', reflect_type='odd'), g, 'valid')[:len(XX)]; out[m] = np.interp(X[m], XX, Y)
        if len(pts) == 1: out[:] = y[0]
        s.t = out
    @staticmethod
    def _pchip(x, y, q):
        n = len(x)
        if n == 1: return np.full(len(q), y[0])
        d = np.diff(y)/np.diff(x); h = np.diff(x); m = np.empty(n); m[0], m[-1] = d[0], d[-1]
        for i in range(1, n-1): w1 = 2*h[i]+h[i-1]; w2 = h[i]+2*h[i-1]; m[i] = 0 if d[i-1]*d[i] <= 0 else (w1+w2)/(w1/d[i-1]+w2/d[i])
        i = np.clip(np.searchsorted(x, q)-1, 0, n-2); t = (q-x[i])/h[i]; r = (2*t**3-3*t**2+1)*y[i]+(t**3-2*t**2+t)*h[i]*m[i]+(-2*t**3+3*t**2)*y[i+1]+(t**3-t**2)*h[i]*m[i+1]
        return np.where(q < x[0], y[0]+(q-x[0])*m[0], np.where(q > x[-1], y[-1]+(q-x[-1])*m[-1], r))
    def __call__(s, x):
        u = np.clip((np.asarray(x, float)-s.x0)/s.h, 1, len(s.t)-3.001); i = u.astype(int); f = u-i; t = s.t; a, b, c, d = t[i-1], t[i], t[i+1], t[i+2]
        return b+.5*f*(c-a+f*(2*a-5*b+4*c-d+f*(3*(b-c)+d-a)))
def C(v, soft=.08):
    """A Curve from a number, a list of points or a Curve."""
    if isinstance(v, Curve) or callable(v): return v
    if isinstance(v, (int, float)): return lambda x, v=float(v): v
    return Curve(v, soft)
def smax(a, b, k):
    """The larger of two, with a rounded meeting line. k is about the radius of the rounding in metres; k may differ from point to point (small = sharp crease)."""
    return .5*(a+b+np.sqrt((a-b)**2+k*k))
def smin(a, b, k): return .5*(a+b-np.sqrt((a-b)**2+k*k))
def pos(t, e=.05):
    """max(t, 0) with a smooth foot e wide."""
    return .5*(t+np.sqrt(t*t+e*e))
def bell(t): return np.exp(-t*t)
def ramp(t):
    """0..1 with smooth ends, very smooth (three derivatives)."""
    t = np.clip(t, 0, 1); return t*t*t*t*(35-84*t+70*t*t-20*t*t*t)

# =================================================================== 2. the master shape
class View:
    """A direction to look from. Panels are laid out in the flat picture seen from there; rays go back along it to find the surface."""
    def __init__(s, d, u):
        s.d = unit(np.array(d, float)); u = np.array(u, float); s.u = unit(u-s.d*np.dot(u, s.d)); s.v = np.cross(s.d, s.u)
        s.v = s.v if s.v[1] > 0 or (abs(s.v[1]) < 1e-9 and s.v[0] > 0) else -s.v
    def uv(s, P): P = np.asarray(P, float); return np.stack([P@s.u, P@s.v], -1)
def _d(az, el): a, e = math.radians(az), math.radians(el); return (math.cos(e)*math.sin(a), math.sin(e), -math.cos(e)*math.cos(a))
SIDE = View((1, 0, 0), (0, 0, 1)); PLAN = View((0, 1, 0), (0, 0, 1)); FRONT = View((0, 0, -1), (1, 0, 0)); REAR = View((0, 0, 1), (1, 0, 0))
FLANK = View(_d(90, 36), (0, 0, 1))                    # side, seen from above: everything from the sill to the middle of the roof
DECK = View(_d(180, 70), (0, 0, 1)); HOODV = View((0, math.cos(.3), -math.sin(.3)), (0, 0, 1))
CREST = View(_d(180, 42), (1, 0, 0))                   # tail from behind and above, for lines that run across the car
NOSE = View(_d(42, 14), (1, 0, 1)); TAILV = View(_d(138, 14), (1, 0, -1))           # round the corners

class Shape:
    """A closed smooth body: f(x, y, z) is about the distance in metres to its surface, negative inside; only x >= 0 is ever asked."""
    def __init__(s, f, reach=3.2): s.f0 = f; s.reach = reach
    def f(s, P): P = np.asarray(P, float); return s.f0(np.abs(P[..., 0]), P[..., 1], P[..., 2])
    def grad(s, P, e=.0012):
        P = A3(P); g = np.zeros_like(P)
        for i in range(3): d = np.zeros(3); d[i] = e; g[:, i] = (s.f(P+d)-s.f(P-d))/(2*e)
        return g
    def normal(s, P): return unit(s.grad(P))
    def snap(s, P, off=0.0, it=6, keep=None):
        """Nearest point on the surface (or on the skin `off` metres outside it). keep = axis that must not change (0 x, 1 y, 2 z)."""
        P = A3(P).copy()
        for _ in range(it):
            g = s.grad(P)
            if keep is not None: g[:, keep] = 0
            step = ((s.f(P)-off)/np.maximum((g*g).sum(1), .05))[:, None]*g; l = np.linalg.norm(step, axis=1, keepdims=True); P -= step*np.minimum(1, .08/np.maximum(l, 1e-9))
        return P
    def ray(s, O, d, far=None, n=60):
        """Where rays that come in from outside (origin O + t*d, t falling) first touch the surface. Rays that miss give the nearest approach; s.miss tells which."""
        O = A3(O); d = np.broadcast_to(np.asarray(d, float), O.shape); far = far or s.reach; m = len(O); t = np.full(m, far); lo = -far*.6; a = t.copy(); fa = s.f(O+d*far); b = np.full(m, np.nan); fb = np.zeros(m); best = t.copy(); fbest = fa.copy(); live = np.arange(m)
        for _ in range(n):      # walk in by a little less than the distance to the surface
            t[live] -= .8*np.maximum(fa[live], 0)+.004; f = s.f(O[live]+d[live]*t[live, None]); hit = f <= 0; b[live[hit]] = t[live[hit]]; fb[live[hit]] = f[hit]; q = live[~hit]; a[q] = t[q]; fa[q] = f[~hit]; c = fa[q] < fbest[q]; best[q[c]] = t[q[c]]; fbest[q[c]] = fa[q[c]]; live = q[t[q] > lo]
            if not len(live): break
        ok = ~np.isnan(b); i = np.nonzero(ok)[0]; A, B, FA, FB, OO, DD = a[i], b[i], fa[i], fb[i], O[i], d[i]
        for k in range(11):     # close in: Illinois steps
            x = np.where(k % 3 == 2, .5*(A+B), B-FB*(B-A)/np.where(np.abs(FB-FA) < 1e-15, -1e-15, FB-FA)); f = s.f(OO+DD*x[:, None]); up = f > 0; FB = np.where(up, FB*.5, FB); FA = np.where(up, FA, FA*.5); A = np.where(up, x, A); FA = np.where(up, f, FA); B = np.where(up, B, x); FB = np.where(up, FB, f)
        P = O+d*best[:, None]; P[i] = OO+DD*B[:, None]; s.miss = ~ok
        if (~ok).any(): P[~ok] = s.snap(P[~ok])
        return P
    def at(s, view, U, V): U = np.asarray(U, float).ravel(); V = np.asarray(V, float).ravel(); return s.ray(U[:, None]*view.u+V[:, None]*view.v, view.d)

# =================================================================== 3. lines on the surface
class Line:
    """A curve lying on the master shape: 3D points close together. e = what the edge of a panel along it looks like (see EDGES)."""
    def __init__(s, P, e='shut'): s.P = A3(P); s.e = e
    def len(s): return np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(s.P, axis=0), axis=1))])
    def rev(s): return Line(s.P[::-1], s.e)
    def edge(s, e): return Line(s.P, e)
    def at(s, t): L = s.len(); q = np.atleast_1d(t)*L[-1]; return np.stack([np.interp(q, L, s.P[:, i]) for i in range(3)], 1)
    def part(s, a, b, n=160): return Line(s.at(np.linspace(a, b, n)), s.e)
    def z(s, z):
        """Point where the line passes this z."""
        i = np.argsort(s.P[:, 2]); return np.array([np.interp(z, s.P[i, 2], s.P[i, k]) for k in range(3)])
def spline(pts, n=240, soft=.0):
    """Smooth curve through 2D or 3D points (centripetal Catmull-Rom). A point given as (.., .., 's') is a sharp corner."""
    k = 2 if len(pts[0]) == 2 or isinstance(pts[0][-1], str) and len(pts[0]) == 3 else 3; sharp = [i for i, p in enumerate(pts) if len(p) > k]; Q = np.array([p[:k] for p in pts], float); segs = [0]+[i for i in sharp if 0 < i < len(pts)-1]+[len(pts)-1]; out = []
    for a, b in zip(segs[:-1], segs[1:]):
        q = Q[a:b+1]
        if len(q) == 2: r = q[0]+(q[1]-q[0])*np.linspace(0, 1, 40)[:, None]
        else:
            w = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1)**.5)]); m = np.empty_like(q); h = np.diff(w)[:, None]; d = np.diff(q, axis=0)/h; m[1:-1] = (d[:-1]*h[1:]+d[1:]*h[:-1])/(h[1:]+h[:-1]); m[0] = 1.5*d[0]-.5*m[1]; m[-1] = 1.5*d[-1]-.5*m[-2]; r = []
            for i in range(len(q)-1): t = np.linspace(0, 1, 40, endpoint=i == len(q)-2)[:, None]; r.append((2*t**3-3*t**2+1)*q[i]+(t**3-2*t**2+t)*h[i]*m[i]+(-2*t**3+3*t**2)*q[i+1]+(t**3-t**2)*h[i]*m[i+1])
            r = np.concatenate(r)
        out.append(r if not out else r[1:])
    r = np.concatenate(out); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(r, axis=0), axis=1))]); keep = np.concatenate([[True], np.diff(L) > 1e-7]); r, L = r[keep], L[keep]
    if sharp: return r
    q = np.linspace(0, L[-1], n); return np.stack([np.interp(q, L, r[:, i]) for i in range(r.shape[1])], 1)
class Pen:
    """Draws lines on a shape, each in the view a designer would draw it in."""
    def __init__(s, shape): s.s = shape
    def _go(s, Q, o, d, e): P = np.zeros((len(Q), 3)); P[:, o[0]] = Q[:, 0]; P[:, o[1]] = Q[:, 1]; P = s.s.ray(P, d); ok = ~s.s.miss; return Line(P[ok] if ok.sum() > 1 else P, e)      # points beside the body are dropped
    def side(s, pts, e='shut', straight=False): return s._go(spline(pts), (2, 1), (1, 0, 0), e)       # (z, y)
    def plan(s, pts, e='shut'): return s._go(spline(pts), (0, 2), (0, 1, 0), e)                         # (x, z)
    def front(s, pts, e='shut'): return s._go(spline(pts), (0, 1), (0, 0, -1), e)                       # (x, y)
    def rear(s, pts, e='shut'): return s._go(spline(pts), (0, 1), (0, 0, 1), e)
    def view(s, v, pts, e='shut'): Q = spline(pts); return Line(s.s.at(v, Q[:, 0], Q[:, 1]), e)
    def snap(s, pts, e='shut'): return Line(s.s.snap(spline(pts)), e)                                       # 3D points near the surface
    def arch(s, z, y, r, a0=-33, a1=213, e='arch', sq=1.0, n=240):
        """Wheel arch in the side view, from its rear foot over the top to its front foot. sq < 1 flattens the top."""
        a = np.radians(np.linspace(a0, a1, n)); return s._go(np.stack([z+r*np.cos(a), y+r*sq*np.sin(a)], 1), (2, 1), (1, 0, 0), e)
    def mid(s, z0, z1, top=True, e='sym', n=200): z = np.linspace(z0, z1, n); return s._go(np.stack([z*0, z], 1), (0, 2), (0, 1 if top else -1, 0), e)
    def midto(s, view, a, b, e='sym', n=160):
        """The middle line of the car between two (y, z) points, round any corner that `view` can see."""
        qa, qb = view.uv((0, *a)), view.uv((0, *b)); q = qa+(qb-qa)*np.linspace(0, 1, n)[:, None]; return Line(s.s.at(view, q[:, 0], q[:, 1])*(0, 1, 1), e)
    def midfront(s, y0, y1, e='sym', n=80): y = np.linspace(y0, y1, n); return s._go(np.stack([y*0, y], 1), (0, 1), (0, 0, -1), e)
    def midrear(s, y0, y1, e='sym', n=80): y = np.linspace(y0, y1, n); return s._go(np.stack([y*0, y], 1), (0, 1), (0, 0, 1), e)

def _cross(A, B):
    """All crossings of two 2D polylines: [(i + fraction on A, j + fraction on B)]."""
    a0, a1 = A[:-1, None], A[1:, None]; b0, b1 = B[None, :-1], B[None, 1:]; r = a1-a0; q = b1-b0; den = r[..., 0]*q[..., 1]-r[..., 1]*q[..., 0]; den = np.where(np.abs(den) < 1e-15, 1e-15, den); w = b0-a0
    t = (w[..., 0]*q[..., 1]-w[..., 1]*q[..., 0])/den; u = (w[..., 0]*r[..., 1]-w[..., 1]*r[..., 0])/den; I, J = np.nonzero((t >= -1e-6) & (t <= 1+1e-6) & (u >= -1e-6) & (u <= 1+1e-6)); return [(i+t[i, j], j+u[i, j]) for i, j in zip(I, J)]
def _at(P, f): i = min(int(f), len(P)-2); return P[i]+(P[i+1]-P[i])*(f-i)
class Loop:
    """A closed outline made of lines that cross each other: Loop(view, [line, line, ...]) in walking order. Each line is trimmed where it crosses the one before and the
    one after (entering at its first crossing, leaving at its last). Lines that do not reach each other are joined by a straight step."""
    def __init__(s, view, lines):
        s.view = view; n = len(lines); s.legs = []
        if n == 1: s.legs = [lines[0]]; s.closed1 = True; return
        uv = [view.uv(l.P) for l in lines]; ent = [0.0]*n; lea = [len(l.P)-1.0 for l in lines]
        for i in range(n):
            j = (i+1) % n; X = _cross(uv[i], uv[j])
            if X:
                # leave i late, enter j early
                a, b = max(X, key=lambda q: q[0]/len(uv[i])-q[1]/len(uv[j])); lea[i] = a; ent[j] = b
        for i, l in enumerate(lines):
            a, b = ent[i], lea[i]
            if b < a: raise ValueError(f'Loop: line {i} runs the wrong way round (enters at {a:.0f}, leaves at {b:.0f} of {len(l.P)}); use .rev()')
            P = np.concatenate([[_at(l.P, a)], l.P[int(math.floor(a+1e-6))+1:int(math.ceil(b-1e-6))], [_at(l.P, b)]]); s.legs.append(Line(P, l.e))
        for i in range(n):      # meet exactly
            p, q = s.legs[i].P, s.legs[(i+1) % n].P; d = np.linalg.norm(p[-1]-q[0]); m = .5*(p[-1]+q[0])
            if d < .012: p[-1] = q[0] = m
            else: s.legs[i].P = np.concatenate([p, [q[0]]])

# how the rim of a panel is made: gap (m, half of the shut line), roll = bent-in rim (m), lip = radius of the bend, col = darker rim
EDGES = dict(shut=dict(gap=.002, roll=.016, lip=.0014), jamb=dict(gap=.002, roll=.075, lip=.0014), sym=None, none=None, flush=dict(gap=0, roll=0), arch=dict(gap=0, roll=.045, lip=.006), seal=dict(gap=.001, roll=.010, lip=.001), deep=dict(gap=0, roll=.05, lip=.003), fold=dict(gap=0, roll=.03, lip=.003), thin=dict(gap=.0015, roll=.006, lip=.001))

# =================================================================== 4. collecting triangles
class Car:
    """Everything is built once for the right side (x >= 0) and mirrored at the end; what stands across the middle goes into c.one."""
    round = 1.0          # share of the usual step along wheel arches: .7 = rounder
    def __init__(c, name, shape, lo=False, **k):
        c.name = name; c.s = shape; c.lo = lo; c.hi = not lo; c.pen = Pen(shape); c.two = Mesh(name); c.one = Mesh(name); c.piv = {}; c.meta = {}; c.p = 0; c.count = {}
        for a, b in k.items(): setattr(c, a, b)
    def part(c, name, piv=None):
        c.p = PI[name]; c.two.part = c.one.part = c.p
        if piv is not None: c.piv[name] = list(piv)
        return c
    def soup(c, P, N, I, st, mid=False, flip=False):
        """Triangles I over points P with normals N."""
        m = c.one if mid else c.two; I = np.asarray(I).reshape(-1, 3)
        if flip: I = I[:, ::-1]
        a, b, d = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]; ok = np.linalg.norm(np.cross(b-a, d-a), axis=1) > 1e-9; I = I[ok]; f = I.ravel(); n = len(f)
        m.P.extend(map(tuple, P[f].tolist())); m.N.extend(map(tuple, N[f].tolist())); m.C.extend([st.col]*n); m.M.extend([(st.kind, int(st.gloss*255), int(st.glow*255), c.p)]*n); m.C2.extend([(*st.col2, st.layer)]*n); m.UV.extend([(0, 0)]*n)
    # ------------------------------------------------ the panel
    def panel(c, loop, st, holes=(), rails=(), h=.07, hv=None, turn=10, off=0.0, flip=False, rim=None, view=None, dens=None, bands=(), mid=False):
        """Lay a panel on the master shape inside `loop`, leaving out `holes`.
        rails: Lines the grid must follow, roughly horizontal in the view (character lines, stripe edges); (Line, width) adds a close pair of rows, width apart, for a sharp crease.
        h, hv: largest quad along and across; turn: largest change of the normal between rows in degrees. bands: [(rail i, rail j, Style)] another colour between two rails.
        rim: Style of the bent-in edges; off: metres outside (+) or inside (-) the master; flip: look at it from inside."""
        v = view or loop.view; hv = hv or h; loops = [loop]+list(holes); S = c.s
        if c.lo: h, hv, turn = max(h, .07)*4.2, max(hv, .07)*4.2, turn*3.9
        B = np.concatenate([l.P for l in loop.legs]); q = v.uv(B); u0, v0 = q.min(0)-.02; u1, v1 = q.max(0)+.02; us = np.linspace(u0, u1, 41)
        # rows: bottom, rails, top
        R = [(np.full(41, v0), 0, False)]
        for r in rails:
            w = 0
            if isinstance(r, tuple): r, w = r
            p = v.uv(r.P); i = np.argsort(p[:, 0]); R.append((np.interp(us, p[i, 0], p[i, 1]), w, True))
        R.append((np.full(41, v1), 0, False)); base = [R[0][0]]; kn = [0]; crease = []; railrow = []
        gu = np.linspace(u0, u1, 25)
        def bend(a, b, n=48):       # how the surface turns between two rows, worst along the panel
            f = np.linspace(0, 1, n); ga, gb = np.interp(gu, us, a), np.interp(gu, us, b); UU = np.repeat(gu, n); VV = (ga[:, None]+(gb-ga)[:, None]*f).ravel(); P = S.at(v, UU, VV); inside = c._in(np.stack([UU, VV], 1), loops, v).reshape(-1, n); N = S.normal(P).reshape(-1, n, 3); P = P.reshape(-1, n, 3)
            an = np.degrees(np.arccos(np.clip((N[:, 1:]*N[:, :-1]).sum(-1), -1, 1))); di = np.linalg.norm(np.diff(P, axis=1), axis=-1); ok = inside[:, 1:] | inside[:, :-1]; an = np.where(ok, an, 0); di = np.where(ok, di, 0)
            cost = np.maximum(np.percentile(an, 92, axis=0)/turn, di.max(0)/hv); return f, np.concatenate([[0], np.cumsum(np.maximum(cost, 1e-4))])
        rows = [R[0][0]]
        for i in range(len(R)-1):
            a, b = R[i][0]+R[i][1]*.5, R[i+1][0]-R[i+1][1]*.5; f, cu = bend(a, b); n = max(1, int(math.ceil(cu[-1]-.15))); ff = np.interp(np.arange(1, n+1)/n*cu[-1], cu, f)
            for t in ff: rows.append(a+(b-a)*t)
            if i+1 < len(R)-1:
                if R[i+1][1]: crease.append(len(rows)-1); rows.append(R[i+1][0]); rows.append(R[i+1][0]+R[i+1][1]*.5); railrow.append(len(rows)-2)
                else: railrow.append(len(rows)-1)
        RW = np.stack(rows); nr = len(rows)
        # columns
        n = 64; gv = np.linspace(v0, v1, 21); UU = np.tile(np.linspace(u0, u1, n), 21); VV = np.repeat(gv, n); P = S.at(v, UU, VV).reshape(21, n, 3); inside = c._in(np.stack([UU, VV], 1), loops, v).reshape(21, n); N = S.normal(P.reshape(-1, 3)).reshape(21, n, 3)
        an = np.degrees(np.arccos(np.clip((N[:, 1:]*N[:, :-1]).sum(-1), -1, 1))); di = np.linalg.norm(np.diff(P, axis=1), axis=-1); ok = inside[:, 1:] | inside[:, :-1]; an = np.where(ok, an, 0); di = np.where(ok, di, 0)
        cost = np.maximum(np.percentile(an, 90, axis=0)/(turn*1.15), di.max(0)/h); cu = np.concatenate([[0], np.cumsum(np.maximum(cost, 1e-4))]); nc = max(1, int(math.ceil(cu[-1]))); cols = np.interp(np.arange(nc+1)/nc*cu[-1], cu, np.linspace(u0, u1, n))
        def to(q):      # view -> grid numbers
            x = np.interp(q[:, 0], cols, np.arange(nc+1.0)); Y = np.stack([np.interp(q[:, 0], us, r) for r in rows]); y = np.empty(len(q)); m = np.arange(nr)
            for i in range(len(q)): y[i] = np.interp(q[i, 1], Y[:, i]+m*1e-9, m)
            return np.stack([x, y], 1)
        def back(g):
            u = np.interp(g[:, 0], np.arange(nc+1.0), cols); Y = np.stack([np.interp(u, us, r) for r in rows]); j = np.clip(g[:, 1].astype(int), 0, nr-2); f = g[:, 1]-j; i = np.arange(len(g)); return np.stack([u, Y[j, i]*(1-f)+Y[j+1, i]*f], 1)
        # border corners
        pts, P3, edges, ring, kind, corner = [], [], [], [], [], []
        want = [r for r in range(nr) if r in railrow or r-1 in railrow or r+1 in railrow and r in crease] if rails else []
        for l in loops:
            first = len(pts); leg_of = []
            for a, leg in enumerate(l.legs):
                Q = c._walk(leg, h, turn, v, to, want, S); m = len(Q) if len(l.legs) == 1 else len(Q)-1
                if len(l.legs) == 1: Q = Q[:-1] if np.linalg.norm(Q[0]-Q[-1]) < 1e-4 else Q; m = len(Q)
                for i in range(m): P3.append(Q[i]); leg_of.append(a)
            g = to(v.uv(np.array(P3[first:]))); pts += g.tolist(); nb = len(pts)-first; edges += [(first+i, first+(i+1) % nb) for i in range(nb)]; ring.append((first, nb, leg_of, l))
        nb = len(pts); bp = np.array(pts); be = np.array(edges)
        # lattice corners well inside
        gx, gy = np.meshgrid(np.arange(nc+1.0), np.arange(nr*1.0), indexing='ij'); G = np.stack([gx.ravel(), gy.ravel()], 1); ok = c._inside(G, bp, be) & (c._near(G, bp, be) > .40); lat = -np.ones((nc+1, nr), int); kk = np.nonzero(ok)[0]; lat.reshape(-1)[kk] = np.arange(len(kk))+nb; pts += G[kk].tolist()
        for r in want:          # keep the grid on the creases
            for i in range(nc):
                if lat[i, r] >= 0 and lat[i+1, r] >= 0: edges.append((lat[i, r], lat[i+1, r]))
        vv, _, ff, ov, _, _ = delaunay_2d_cdt([Vector(p) for p in pts], edges, [], 0, 1e-6, True); g = np.array([tuple(p) for p in vv]); T = np.array([f for f in ff if len(f) == 3], int)
        cen = g[T].mean(1); T = T[c._inside(cen, bp, be)]; a, b, d = g[T[:, 0]], g[T[:, 1]], g[T[:, 2]]; ar = (b[:, 0]-a[:, 0])*(d[:, 1]-a[:, 1])-(b[:, 1]-a[:, 1])*(d[:, 0]-a[:, 0]); T = T[np.abs(ar) > 1e-7]
        src = np.array([min(o) if o else -1 for o in ov]); P = np.empty((len(g), 3)); onb = (src >= 0) & (src < nb); P[onb] = np.array(P3)[src[onb]]; inn = ~onb
        if inn.any(): q = back(g[inn]); P[inn] = S.at(v, q[:, 0], q[:, 1])
        # pull the rim back by half a gap, then bend it in
        where = -np.ones(nb, int)
        for i, o in enumerate(ov):
            for x in o:
                if x < nb: where[x] = i
        N = S.normal(P); P0 = P.copy(); rims = []
        for first, cnt, leg_of, l in ring:
            idx = where[first:first+cnt]; Q = P0[idx]; NN = N[idx]; e = [EDGES[l.legs[a].e] if isinstance(l.legs[a].e, str) else l.legs[a].e for a in leg_of]      # style of the stretch i -> i+1
            nx = np.roll(Q, -1, 0); t = unit(nx-Q); q2 = v.uv(Q); area = np.sum(q2[:, 0]*np.roll(q2[:, 1], -1)-np.roll(q2[:, 0], -1)*q2[:, 1]); sg = 1 if area > 0 else -1
            hand = np.sign(np.dot(np.cross(v.u, v.v), v.d)); w = np.cross(t, unit(NN+np.roll(NN, -1, 0)))*sg*hand       # outward, in the surface
            if l is not loop: w = -w
            gp = np.array([x['gap'] if x else 0. for x in e]); wp = np.roll(w, 1, 0); gq = np.roll(gp, 1); mv = np.zeros_like(Q)
            for i in range(cnt):
                a, b, ga, gb = wp[i], w[i], gq[i], gp[i]; co = np.dot(a, b)
                if co > .97: mv[i] = -(a*ga+b*gb)*.5 if ga and gb else -(a*ga+b*gb)
                elif co < -.6: mv[i] = -(a*ga+b*gb)
                else: k1 = (ga-gb*co)/(1-co*co); k2 = (gb-ga*co)/(1-co*co); mv[i] = -(a*k1+b*k2)
            P[idx] += mv; sym = np.array([x is None for x in e]); rims.append((idx, w, e, sym, l))
            for i in range(cnt):
                if l.legs[leg_of[i]].e == 'sym': P[idx[i], 0] = 0; P[idx[(i+1) % cnt], 0] = 0
        mvd = np.linalg.norm(P-P0, axis=1) > 1e-7
        if mvd.any(): P[mvd] = S.snap(P[mvd], it=3)
        N = S.normal(P); mid0 = np.abs(P[:, 0]) < 1e-6; P[mid0, 0] = 0; N[mid0, 0] = 0; N = unit(N); Pn = P+N*off if off else P
        fn = np.cross(Pn[T[:, 1]]-Pn[T[:, 0]], Pn[T[:, 2]]-Pn[T[:, 0]]); bad = (fn*N[T].sum(1)).sum(1) < 0; T[bad] = T[bad][:, ::-1]
        T = c._flip_edges(Pn, N, T, g, be=set())
        if flip: N2 = -N
        else: N2 = N
        if bands:
            r = g[T].mean(1)[:, 1]; left = np.ones(len(T), bool)
            for a, b, s2 in bands: ya = -1 if a is None else railrow[a]; yb = 1e9 if b is None else railrow[b]; sel = (r > ya) & (r < yb) & left; c.soup(Pn, N2, T[sel], s2, mid, flip); left &= ~sel
            c.soup(Pn, N2, T[left], st, mid, flip)
        else: c.soup(Pn, N2, T, st, mid, flip)
        if (c.hi and not flip) or rim == 'always':
            for idx, w, e, sym, l in rims: c._rim(Pn, N, idx, w, e, rim if isinstance(rim, Style) else st, flip, mid)
        return dict(P=Pn, N=N, T=T, rims=rims)
    def _rim(c, P, N, idx, w, e, st, flip, mid):
        n = len(idx); wv = np.zeros((n, 3)); cnt = np.zeros(n)      # outward at each corner, mean of the stretches that have a rim
        for i in range(n):
            if e[i] and e[i]['roll']: wv[i] += w[i]; wv[(i+1) % n] += w[i]
        for i in range(n):
            x = e[i]
            if not x or not x['roll']: continue
            j = (i+1) % n; Q, M = [], []
            for a in (i, j):
                hard = abs(np.dot(unit(wv[a]), w[i])) < .82; o = w[i] if hard else unit(wv[a]); nn = N[idx[a]]; o = unit(o-nn*np.dot(o, nn)); L = x['lip']; p = P[idx[a]]; back = -nn
                Q += [p, p+o*L*.55+back*L*.75, p+o*L*.6+back*x['roll']]; M += [unit(nn+o*.9), unit(o+nn*.25), o]
            Q, M = np.array(Q), np.array(M); I = np.array([(0, 3, 4), (0, 4, 1), (1, 4, 5), (1, 5, 2)] if L > .0015 else [(0, 3, 5), (0, 5, 2)]); s = st if x.get('st') is None else x['st']
            fn = np.cross(Q[I[:, 1]]-Q[I[:, 0]], Q[I[:, 2]]-Q[I[:, 0]]); bad = (fn*M[I].sum(1)).sum(1) < 0; I[bad] = I[bad][:, ::-1]
            c.soup(Q, -M if flip else M, I, s, mid, flip)
    # ------------------------------------------------ helpers of the panel
    @staticmethod
    def _inside(G, P, E):
        a, b = P[E[:, 0]], P[E[:, 1]]; x, y = G[:, 0][:, None], G[:, 1][:, None]; c1 = (a[:, 1] > y) != (b[:, 1] > y); d = b[:, 1]-a[:, 1]; d = np.where(np.abs(d) < 1e-14, 1e-14, d); xi = a[:, 0]+(y-a[:, 1])*(b[:, 0]-a[:, 0])/d; return ((c1 & (x < xi)).sum(1) % 2) == 1
    @staticmethod
    def _near(G, P, E):
        a, b = P[E[:, 0]], P[E[:, 1]]; d = b-a; l2 = np.maximum((d*d).sum(1), 1e-14); w = G[:, None]-a[None]; t = np.clip((w*d).sum(-1)/l2, 0, 1); return np.linalg.norm(w-t[..., None]*d, axis=-1).min(1)
    def _in(c, q, loops, v):
        P, E = [], []; n = 0
        for l in loops:
            p = np.concatenate([v.uv(x.P)[:-1][::3] for x in l.legs]); m = len(p); P.append(p); E += [(n+i, n+(i+1) % m) for i in range(m)]; n += m
        return c._inside(q, np.concatenate(P), np.array(E))
    def _walk(c, leg, h, turn, v, to, want, S):
        """Points along a leg: closer together where it bends, and one wherever a crease row meets it."""
        if leg.e == 'arch' and c.hi: turn = turn*c.round; h = h*c.round      # a wheel arch is round at two metres
        P = leg.P; d = np.linalg.norm(np.diff(P, axis=0), axis=1); L = np.concatenate([[0], np.cumsum(d)]); n = max(12, int(L[-1]/.008)); q = np.linspace(0, L[-1], n); X = np.stack([np.interp(q, L, P[:, i]) for i in range(3)], 1); s = np.diff(q)
        w = max(1, int(.02/max(q[1], 1e-6))); t = unit(X[np.minimum(np.arange(n)+w, n-1)]-X[np.maximum(np.arange(n)-w, 0)]); an = np.degrees(np.arccos(np.clip((t[1:]*t[:-1]).sum(1), -1, 1))); N = S.normal(X); an2 = np.degrees(np.arccos(np.clip((N[1:]*N[:-1]).sum(1), -1, 1)))
        cu = np.concatenate([[0], np.cumsum(np.maximum(s/h, np.maximum(an/(turn*.9), an2/(turn*1.2))))]); m = max(1, int(round(cu[-1]+.2))); a = np.interp(np.arange(m+1)/m*cu[-1], cu, q)
        if want:
            g = to(v.uv(X))
            for r in want:
                y = g[:, 1]-r
                for i in np.nonzero(y[1:]*y[:-1] < 0)[0]:
                    x = q[i]+(q[i+1]-q[i])*y[i]/(y[i]-y[i+1]); gap = np.abs(a-x); k = gap.argmin()
                    if gap[k] < .010 and 0 < k < len(a)-1: a[k] = x
                    elif gap[k] > .004: a = np.sort(np.append(a, x))
        Q = np.stack([np.interp(a, L, P[:, i]) for i in range(3)], 1); Q[0], Q[-1] = P[0], P[-1]; return Q
    @staticmethod
    def _flip_edges(P, N, T, g, be):
        """Turn the diagonal of a quad where the surface would run smoother."""
        T = T.copy(); em = {}
        for i, t in enumerate(T.tolist()):
            for k in range(3): a, b = t[k], t[(k+1) % 3]; em.setdefault((min(a, b), max(a, b)), []).append(i)
        for (a, b), fs in em.items():
            if len(fs) != 2: continue
            f0, f1 = fs; t0, t1 = T[f0].tolist(), T[f1].tolist()
            if not (a in t0 and b in t0 and a in t1 and b in t1): continue
            c0 = [x for x in t0 if x not in (a, b)]; c1 = [x for x in t1 if x not in (a, b)]
            if len(c0) != 1 or len(c1) != 1: continue
            c0, c1 = c0[0], c1[0]; ga, gb, gc, gd = g[a], g[b], g[c0], g[c1]; r = np.abs(ga-gb); s = np.abs(gc-gd)
            if not (.7 < r[0] < 1.3 and .7 < r[1] < 1.3 and .7 < s[0] < 1.3 and .7 < s[1] < 1.3): continue      # only true quads of the grid
            if np.dot(N[c0], N[c1]) > np.dot(N[a], N[b])+1e-6:
                k = t0.index(a); o = (t0[(k+1) % 3] == b)
                T[f0] = (a, c1, c0) if o else (a, c0, c1); T[f1] = (b, c0, c1) if o else (b, c1, c0)
        return T
    # ------------------------------------------------ solids (all right side unless mid=True)
    def grid(c, G, st, wu=False, wv=False, smooth=40, mid=False, out=None, caps=(None, None), stv=None):
        """A sheet of corners G[i][j] with normals smoothed up to `smooth` degrees. wu / wv: closed round in i / j. out: a direction the front faces, or None for a closed volume.
        caps: Styles for flat lids on the first and last i. stv: one Style per strip j, instead of st."""
        G = np.asarray(G, float); nu, nv = G.shape[:2]; I, J = np.meshgrid(np.arange(nu if wu else nu-1), np.arange(nv if wv else nv-1), indexing='ij'); I1, J1 = (I+1) % nu, (J+1) % nv; Q = np.stack([G[I, J], G[I1, J], G[I1, J1], G[I, J1]], 2)      # (a, b, 4, 3)
        fn = np.cross(Q[:, :, 2]-Q[:, :, 0], Q[:, :, 3]-Q[:, :, 1]); a, b = fn.shape[:2]
        if out is None: ce = G.reshape(-1, 3).mean(0); s = ((Q.mean(2)-ce)*fn).sum()
        else: s = (fn*np.asarray(out(Q.mean(2)) if callable(out) else out, float)).sum()
        if s < 0: fn = -fn; Q = Q[:, :, ::-1]
        fu = unit(fn); co = math.cos(math.radians(smooth)); NN = np.zeros((a, b, 4, 3)); order = [(0, 0), (1, 0), (1, 1), (0, 1)]; order = order if s >= 0 else order[::-1]
        for k, (di, dj) in enumerate(order):
            for ai in ((-1, 0) if di == 0 else (0, 1)):
                for aj in ((-1, 0) if dj == 0 else (0, 1)):
                    ii, jj = np.arange(a)+ai, np.arange(b)+aj; oi = np.ones(a, bool) if wu else (ii >= 0) & (ii < a); oj = np.ones(b, bool) if wv else (jj >= 0) & (jj < b); g = fn[ii % a][:, jj % b]; gu = fu[ii % a][:, jj % b]; w = ((gu*fu).sum(-1) >= co) & oi[:, None] & oj[None]; NN[:, :, k] += g*w[..., None]
        NN = unit(np.where(np.linalg.norm(NN, axis=-1, keepdims=True) < 1e-12, fn[:, :, None], NN)); base = np.arange(a*b)[:, None]*4; T = np.concatenate([base+(0, 1, 2), base+(0, 2, 3)], 1).reshape(-1, 3); P, N = Q.reshape(-1, 3), NN.reshape(-1, 3)
        if stv is None: c.soup(P, N, T, st, mid)
        else:
            j = (T[:, 0]//4) % b
            for sty in {id(x): x for x in stv}.values(): c.soup(P, N, T[np.isin(j, [i for i, x in enumerate(stv) if x is sty])], sty, mid)
        for e, cp in ((0, caps[0]), (-1, caps[1])):
            if cp is not None: c.fan(G[e], cp, mid, away=G[1 if e == 0 else -2].mean(0))
        return c
    def fan(c, ring, st, mid=False, away=None, out=None, bulge=0.0):
        """A flat (or slightly domed) lid over a ring of points, facing away from `away` or towards `out`."""
        R = A3(ring); ce = R.mean(0); n = len(R); nx = np.roll(R, -1, 0); nn = unit(np.cross(R-ce, nx-ce).sum(0)); d = np.asarray(out, float) if out is not None else ce-np.asarray(away); s = 1 if np.dot(nn, d) >= 0 else -1; nn = nn*s; P = np.concatenate([R, [ce+nn*bulge]]); N = np.repeat(nn[None], n+1, 0)
        if bulge: N[:n] = unit(nn+unit(R-ce)*.5)
        i = np.arange(n); T = np.stack([i, (i+1) % n, np.full(n, n)], 1); T = T if s > 0 else T[:, ::-1]; c.soup(P, N, T, st, mid); return c
    def lathe(c, prof, seg, st, at=(0, 0, 0), axis=(1, 0, 0), smooth=40, mid=False, phase=0.0, a0=0.0, a1=360.0, stv=None):
        """Turned shape: prof = [(along axis, radius)], outside first when walked towards +axis. at = its origin."""
        ax = unit(np.array(axis, float)); t = np.cross((0, 1, 0), ax) if abs(ax[1]) < .9 else np.array((1., 0, 0)); t = unit(t-ax*np.dot(t, ax)); b = np.cross(ax, t); full = a1-a0 >= 359.9; an = np.radians(np.linspace(a0, a1, seg, endpoint=not full))+phase; pr = np.array(prof, float)
        G = np.array(at, float)+pr[None, :, 0, None]*ax+pr[None, :, 1, None]*(np.cos(an)[:, None, None]*t+np.sin(an)[:, None, None]*b)
        d = np.diff(pr, axis=0); mids = .5*(pr[1:]+pr[:-1]); o2 = np.stack([-d[:, 1], d[:, 0]], 1)      # left of the walk is outside
        A, B = np.meshgrid(an+.5*(an[1]-an[0]), np.arange(len(d)), indexing='ij'); A, B = A[:seg if full else seg-1], B[:seg if full else seg-1]; want = o2[B][..., 0, None]*ax+o2[B][..., 1, None]*(np.cos(A)[..., None]*t+np.sin(A)[..., None]*b)
        return c.grid(G, st, wu=full, smooth=smooth, mid=mid, out=lambda q: want, stv=stv)
    def loft(c, rings, st, mid=False, smooth=40, caps=(True, True), out=None):
        """A closed volume through rings of points (all with the same number)."""
        return c.grid(np.asarray(rings, float), st, wv=True, smooth=smooth, mid=mid, out=out, caps=tuple((st if x is True else x or None) for x in caps))
    def rbox(c, at, size, st, r=.01, k=1, rot=(0, 0, 0), taper=None, mid=False, smooth=45):
        """Box with rounded edges, centred on `at`. k = facets per rounded edge. taper = (x, z) scale of the top."""
        h = np.array(size, float)/2; r = min(r, h.min()*.98); a = np.array([q*90+f for q in range(4) for f in (np.linspace(0, 90, k+1) if k else [45])]); la = np.concatenate([np.linspace(-90, 0, k+1), np.linspace(0, 90, k+1)]); rows = []
        for i, l in enumerate(la):
            sy = -1 if i <= k else 1; ce = np.cos(np.radians(l)); q = (a//90+(a % 90 == 0)*0); sx = np.where((np.arange(len(a))//(k+1) % 4 == 0) | (np.arange(len(a))//(k+1) % 4 == 3), 1, -1); sz = np.where(np.arange(len(a))//(k+1) % 4 < 2, 1, -1)
            rows.append(np.stack([sx*(h[0]-r)+r*ce*np.cos(np.radians(a)), np.full(len(a), sy*(h[1]-r)+r*np.sin(np.radians(l))), sz*(h[2]-r)+r*ce*np.sin(np.radians(a))], 1))
        G = np.array(rows)
        if taper: f = (G[..., 1]/size[1]+.5)[..., None]; G = G*(1+(np.array([taper[0], 1, taper[1]])-1)*f)
        M = Matrix.Rotation(rot[1], 3, 'Y') @ Matrix.Rotation(rot[0], 3, 'X') @ Matrix.Rotation(rot[2], 3, 'Z'); G = G@np.array(M).T+np.array(at, float); return c.grid(G, st, wv=True, smooth=smooth, mid=mid, caps=(st, st))
    def tube(c, path, r, st, seg=8, mid=False, caps=True, smooth=60, flat=1.0):
        """Round bar along 3D points; r a number or one per point; flat < 1 squashes it."""
        P = A3(path); n = len(P); T = unit(np.gradient(P, axis=0)); up = np.array((0, 1., 0)); r = np.broadcast_to(r, n); R = []
        for i in range(n): a = np.cross(T[i], up); a = unit(a) if np.linalg.norm(a) > .08 else np.array((1., 0, 0)); b = np.cross(a, T[i]); an = np.arange(seg)*2*np.pi/seg; R.append(P[i]+r[i]*(np.cos(an)[:, None]*a+np.sin(an)[:, None]*b*flat))
        return c.loft(R, st, mid, smooth, (caps, caps))
    def pts(c, line, step=.05, turn=10):
        """A line thinned out to as few points as its bends need."""
        P = line.P if isinstance(line, Line) else A3(line); d = np.linalg.norm(np.diff(P, axis=0), axis=1); L = np.concatenate([[0], np.cumsum(d)]); n = max(8, int(L[-1]/.006)); q = np.linspace(0, L[-1], n); X = np.stack([np.interp(q, L, P[:, i]) for i in range(3)], 1); t = unit(np.gradient(X, axis=0)); an = np.degrees(np.arccos(np.clip((t[1:]*t[:-1]).sum(1), -1, 1)))
        if c.lo: step, turn = step*4, turn*3
        cu = np.concatenate([[0], np.cumsum(np.maximum(np.diff(q)/step, an/turn))]); m = max(1, int(math.ceil(cu[-1]))); a = np.interp(np.arange(m+1)/m*cu[-1], cu, q); return np.stack([np.interp(a, L, P[:, i]) for i in range(3)], 1)
    def bead(c, line, prof, st, off=0.0, step=.05, turn=10, caps=True, smooth=35, taper=None, mid=False, up=None, normal=None, closed=False, stv=None):
        """Carry a closed outline prof = [(across, out), ...] along a line on the shape. out = away from the body, across = to its upper (or outer) side.
        taper(t) scales the outline from 0 to 1 along the line; normal = a fixed 'out' direction instead of the surface's."""
        P = c.pts(line, step, turn) if not isinstance(line, np.ndarray) else line; N = c.s.normal(P) if normal is None else np.broadcast_to(unit(np.array(normal, float)), P.shape); T = unit(np.gradient(P, axis=0)) if not closed else unit(np.roll(P, -1, 0)-np.roll(P, 1, 0)); B = unit(np.cross(N, T)); N = np.cross(T, B); u = np.asarray(up if up is not None else (0.25, 1, 0), float)
        B = np.where(((B@u) < 0)[:, None], -B, B); t = np.linspace(0, 1, len(P)); k = np.array([taper(x) for x in t]) if taper else np.ones(len(P)); pr = np.array(prof, float)
        G = P[:, None]+N[:, None]*off+(B[:, None]*pr[None, :, 0, None]+N[:, None]*pr[None, :, 1, None])*k[:, None, None]; cp = caps if isinstance(caps, tuple) else (caps, caps)
        return c.grid(G, st, wv=True, wu=closed, smooth=smooth, mid=mid, caps=(None, None) if closed else tuple(st if x else None for x in cp), stv=stv, out=(lambda q: q-P[np.minimum(np.arange(q.shape[0]), len(P)-1)][:, None]-(N*(off+pr[:, 1].mean()))[np.minimum(np.arange(q.shape[0]), len(P)-1)][:, None]-(B*pr[:, 0].mean())[np.minimum(np.arange(q.shape[0]), len(P)-1)][:, None]))
    def sheet(c, fn, nu, nv, st, out, mid=False, smooth=40):
        """Open patch fn(u, v) -> point, u and v from 0 to 1. out = direction its front faces."""
        if c.lo: nu, nv = max(1, nu//4), max(1, nv//4)
        return c.grid([[fn(i/nu, j/nv) for j in range(nv+1)] for i in range(nu+1)], st, out=out, mid=mid, smooth=smooth)
    def bed(c, loop, st, depth, rim=None, h=.09, **k):
        """The floor of a recess: the same outline, `depth` below the surface (below 0: a patch laid on it)."""
        if c.lo: loop = c.inset(loop, -.012) if depth > 0 and len(loop.legs) > 2 else loop; depth = min(depth, .006)      # far version: a dark patch just under the skin (or on it, if depth < 0)
        L = Loop.__new__(Loop); L.view = loop.view; L.legs = [Line(l.P, 'sym' if l.e == 'sym' else 'none') for l in loop.legs]; return c.panel(L, st, off=-depth, h=h, turn=22, **k)

    def ribbon(c, A, B, st, off=0.0, nv=1, step=.08, turn=11, snap=True, flip=False, mid=False, off2=None):
        """A band between two lines, laid on the shape `off` metres above it (off2 = another height along B)."""
        a = c.pts(A, step, turn); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(a, axis=0), axis=1))]); t = L/L[-1]; b = (B if isinstance(B, Line) else Line(B)).at(t)
        if c.lo: nv = 1
        R = []; NN = []
        for j in range(nv+1):
            f = j/nv; q = a*(1-f)+b*f; q = c.s.snap(q, it=4) if snap and 0 < j < nv else q; n = c.s.normal(q); R.append(q+n*(off+(0 if off2 is None else (off2-off)*f))); NN.append(n)
        G, N = np.array(R), np.array(NN); m = len(a); i, j = np.meshgrid(np.arange(nv), np.arange(m-1), indexing='ij'); q = np.stack([i*m+j, (i+1)*m+j, (i+1)*m+j+1, i*m+j+1], -1).reshape(-1, 4); T = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); P, N = G.reshape(-1, 3), N.reshape(-1, 3); fn = np.cross(P[T[:, 1]]-P[T[:, 0]], P[T[:, 2]]-P[T[:, 0]])
        if (fn*N[T].sum(1)).sum() < 0: T = T[:, ::-1]
        c.soup(P, -N if flip else N, T, st, mid, flip); return c
    def on(c, view, a, b, off=0.0):
        """Point and normal where the ray through (a, b) of a designer's view meets the shape: SIDE (z, y), PLAN (x, z), FRONT and REAR (x, y)."""
        o = {id(SIDE): (0, b, a), id(PLAN): (a, 0, b), id(FRONT): (a, b, 0), id(REAR): (a, b, 0)}[id(view)]; P = c.s.ray([o], view.d); N = c.s.normal(P); return P[0]+N[0]*off, N[0]
    def inset(c, loop, w):
        """The same outline, w metres further in (sym legs stay). Give sharp-cornered outlines as several lines, not as one closed line."""
        v = loop.view; B = np.concatenate([v.uv(l.P) for l in loop.legs]); ar = np.sum(B[:, 0]*np.roll(B[:, 1], -1)-np.roll(B[:, 0], -1)*B[:, 1]); sg = (1 if ar > 0 else -1)*np.sign(np.dot(np.cross(v.u, v.v), v.d)); out = []
        for l in loop.legs:
            if l.e == 'sym': e = 3*abs(w); out.append(Line(np.concatenate([[l.P[0]+unit(l.P[0]-l.P[1])*e], l.P, [l.P[-1]+unit(l.P[-1]-l.P[-2])*e]]), 'sym')); continue
            P = Line(l.P).at(np.linspace(0, 1, 140)); T = unit(np.gradient(P, axis=0)) if len(loop.legs) > 1 else unit(np.roll(P, -1, 0)-np.roll(P, 1, 0)); N = c.s.normal(P); Q = P-np.cross(T, N)*sg*w
            if len(loop.legs) == 1: Q[-1] = Q[0]
            else: Q = np.concatenate([[Q[0]-T[0]*abs(w)*4], Q, [Q[-1]+T[-1]*abs(w)*4]])
            out.append(Line(c.s.snap(Q, it=3), l.e))
        return Loop(v, out)
    def frame(c, loop, w, st, off=0.0, back=False, **k):
        """A border w wide just inside an outline (the black print round a pane, a trim ring). Returns the outline that is left inside.
        back=True draws it from inside too: the game shows front faces only, and one looks through the car."""
        if c.lo: return c.inset(loop, -.03)
        I = c.inset(loop, w)
        for a, b in zip(loop.legs, I.legs):
            if a.e != 'sym':
                c.ribbon(a, b, st, off, **k)
                if back: c.ribbon(a, b, st, off-.002, flip=True, step=.14, turn=16)
        return I

    # ------------------------------------------------ closing
    def done(c):
        """Mirror, join, meta. Returns a wl.Mesh ready for finish()."""
        m = Mesh(c.name); a, b = c.two, c.one
        for k in 'P N C M C2 UV'.split(): setattr(m, k, list(getattr(a, k)))
        n = len(a.P); P = np.array(a.P).reshape(-1, 3, 3)[:, ::-1]*(-1, 1, 1); N = np.array(a.N).reshape(-1, 3, 3)[:, ::-1]*(-1, 1, 1); m.P += list(map(tuple, P.reshape(-1, 3).tolist())); m.N += list(map(tuple, N.reshape(-1, 3).tolist()))
        for i in range(0, n, 3):
            for j in (2, 1, 0): m.C.append(a.C[i+j]); q = a.M[i+j]; m.M.append((*q[:3], TO_LEFT.get(q[3], q[3]))); m.C2.append(a.C2[i+j]); m.UV.append(a.UV[i+j])
        for k in 'P N C M C2 UV'.split(): getattr(m, k).extend(getattr(b, k))
        for k in list(c.piv):
            if PI[k] in TO_LEFT: p = c.piv[k]; c.piv[PARTS[TO_LEFT[PI[k]]]] = [-p[0], p[1], p[2]]
        Q = np.array(m.P); r = lambda v: [round(float(x), 3) for x in v]
        m.meta = dict(piv={k: r(v) for k, v in c.piv.items()}, wheelR=[c.r, c.r2], zF=c.zF, zR=c.zR, track=c.track, lo=r(Q.min(0)), hi=r(Q.max(0)), has=sorted({q[3] for q in m.M}), **c.meta); return m

def preview(shape, name='preview', h=.02, part=0, arches=()):
    """The bare master shape as one dense mesh, to judge form before any panel exists. arches = [(z, y, r)] holes for the wheels."""
    c = Car(name, shape); st = Style('#ffffff', PAINT, .9)
    for v, lim in ((FLANK, .30), (HOODV, .5), (NOSE, .35), (TAILV, .35), (View(_d(180, 40), (0, 0, 1)), .5)):
        cor = np.array([[x, y, z] for x in (0, 1.1) for y in (.1, 2.0) for z in (-2.5, 2.5)]); q = v.uv(cor); a, b = q.min(0), q.max(0); nu, nv = int((b[0]-a[0])/h), int((b[1]-a[1])/h); U, V = np.meshgrid(np.linspace(a[0], b[0], nu), np.linspace(a[1], b[1], nv), indexing='ij')
        P = shape.at(v, U, V); miss = shape.miss.copy(); N = shape.normal(P); ok = ~miss & (N@v.d > lim) & (P[:, 0] > -.03); i, j = np.meshgrid(np.arange(nu-1), np.arange(nv-1), indexing='ij'); q = np.stack([i*nv+j, (i+1)*nv+j, (i+1)*nv+j+1, i*nv+j+1], -1).reshape(-1, 4); q = q[ok[q].all(1)]
        d = np.linalg.norm(P[q[:, 0]]-P[q[:, 2]], axis=1); q = q[d < h*7]
        for z0, y0, r0 in arches: w = P[q].mean(1); q = q[~((np.hypot(w[:, 2]-z0, w[:, 1]-y0) < r0) & (w[:, 0] > .55))]
        T = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); fn = np.cross(P[T[:, 1]]-P[T[:, 0]], P[T[:, 2]]-P[T[:, 0]]); bad = (fn*N[T[:, 0]]).sum(1) < 0; T[bad] = T[bad][:, ::-1]; c.soup(P, N, T, st)
    return c

# =================================================================== 5. a car's master shape out of design curves
def form(side, top, nose, tail, house=None, arches=(), floor=.08, blend=None, extra=None):
    """Master shape from the numbers a designer thinks in. Every value may be a number, a list of (z, value) or a Curve.
    side   wide = half width at the character line; line = its height; crisp = its sharpness (.006 knife .. .15 gone); up/upB = lean (tan) and bow above it;
           dn/dnB = lean and bow below it; rock = [half width at y .20, lean (tan), k] a sill plane that comes out again below a crisp valley; it wins where it is wider
    top    mid = height in the middle; edge = height at x = xe; pw = shape of the crown between them; dome = dict(h, x, slope, k) raised middle; wing = dict(x, y, r, k) ridge over the wheels; with inn and out (slopes) it is a folded crest and r how round its edge is
    nose   prof = [(y, z)] seen from the side in the middle; bow = how far the corners stand back; pw; w = half width bow refers to; k = corner radius (y -> m); ktop
    tail   the same
    house  base = half width of the glass at its foot; yb = height of the foot; lean (tan), barrel; roof = [(z, y)] top line; crown; front = dict(z, y, deg, bow, arc, len); back = the same or None; end = z where the house stops, inside the body (let k fade to .01 before it);
           rail, head = roundings at roof rail and header; k = fillet where it stands on the body
    arches [dict(z, y, r, a, w)] flares: a = how far out, w = how soon it fades (they also end below the character line)
    blend  shoulder (z -> k)."""
    d = dict(crisp=.03, up=.4, upB=0., dn=.1, dnB=0.); d.update({k: v for k, v in side.items() if k != 'rock'}); s = {k: C(v) for k, v in d.items()}; rock = side.get('rock'); rk = [C(v) for v in rock] if rock else None
    t = {k: C(top[k]) for k in ('mid', 'edge')}; xe = top.get('xe', .8); tp = C(top.get('pw', 2.2)); dome = {k: C(v) for k, v in top['dome'].items()} if top.get('dome') else None; wing = {k: C(v) for k, v in top['wing'].items()} if top.get('wing') else None
    def face(q): return dict(p=Curve(q['prof'], q.get('soft', .035)), bow=C(q['bow']), pw=q.get('pw', 2.4), w=q.get('w', .95), k=C(q.get('k', .12)), kt=q.get('ktop', .05))
    nf, tf = face(nose), face(tail); bl = blend or {}; ks = C(bl.get('shoulder', .07)); fl = C(floor); kf = bl.get('floor', .05); h = None
    if house: h = {k: C(v) for k, v in dict(yb=.93, lean=.45, barrel=.1, crown=.1, rail=.07, k=.04).items() if k not in house}; h.update({k: C(house[k]) for k in ('base', 'yb', 'lean', 'barrel', 'roof', 'crown', 'rail', 'k') if k in house}); hd = house.get('head', .06); hf, hb = house.get('front'), house.get('back'); end = house.get('end', 9.)
    def width(z, y):
        xc, yc = s['wide'](z), s['line'](z); u = pos(y-yc, .07); l = pos(yc-y, .07); W = smin(xc-s['up'](z)*(y-yc)-s['upB'](z)*u*u, xc-s['dn'](z)*(yc-y)-s['dnB'](z)*l*l, s['crisp'](z))
        if rk: rx, st, k = (c(z) for c in rk); W = smax(W, rx-st*(y-.20), k)
        for a in arches: r = np.hypot(z-a['z'], y-a['y']); e = pos(r-a['r'], .02); W = W+a['a']*bell(e/a['w'])*(1-ramp((y-yc+.075)/.075))      # gone before it reaches the character line
        return W
    def height(x, z):
        m, e = t['mid'](z), t['edge'](z); H = m+(e-m)*np.power(x/xe+1e-9, tp(z))
        if dome: H = smax(H, m+dome['h'](z)-dome['slope'](z)*pos(x-dome['x'](z), .012)-dome['fall'](z)*x*x, dome['k'](z)) if 'fall' in dome else smax(H, m+dome['h'](z)-dome['slope'](z)*pos(x-dome['x'](z), .012), dome['k'](z))
        if wing and 'inn' in wing: u = x-wing['x'](z); a, b = wing['inn'](z), wing['out'](z); H = smax(H, wing['y'](z)-.5*((a+b)*(np.sqrt(u*u+wing['r'](z)**2)-wing['r'](z))+(b-a)*u), wing['k'](z))      # folded crest
        elif wing: H = smax(H, wing['y'](z)-(x-wing['x'](z))**2/(2*wing['r'](z)), wing['k'](z))
        return H
    def low(x, y, z):
        k = ks(z); F = smax(x-width(z, y), y-height(x, z), k); b = np.power(x/nf['w']+1e-9, nf['pw']); zn = nf['p'](y)+nf['bow'](y)*b; F = smax(F, (zn-z)/np.sqrt(1+(nf['bow'](y)*nf['pw']*b/(x+.05))**2), nf['k'](y))
        b = np.power(x/tf['w']+1e-9, tf['pw']); zt = tf['p'](y)-tf['bow'](y)*b; F = smax(F, (z-zt)/np.sqrt(1+(tf['bow'](y)*tf['pw']*b/(x+.05))**2), tf['k'](y)); return smax(F, fl(z)-y, kf)
    def pane(q, sg, x, y, z):
        a = math.radians(q['deg']); L = q.get('len', .8); dz = (z-q['z'])*sg-q.get('bow', .25)*x*x; dy = y-q['y']; along = dz*math.cos(a)+dy*math.sin(a); c = q.get('arc', .1); return dy*math.cos(a)-dz*math.sin(a)+c*((along-L/2)**2-(L/2)**2)
    def f(x, y, z):
        F = low(x, y, z)
        if h:
            u = pos(y-h['yb'](z)+.01, .04); ln = h['lean'](z); G = (x-(h['base'](z)-ln*u-h['barrel'](z)*u*u))/np.sqrt(1+ln*ln); G = np.maximum(np.maximum(G, .45-y), z-end); R = y-(h['roof'](z)-h['crown'](z)*x*x)
            if hf: R = smax(R, pane(hf, 1, x, y, z), hd)
            if hb: R = smax(R, pane(hb, -1, x, y, z), hb.get('k', hd))
            G = smax(G, R, h['rail'](z)); F = smin(F, G, h['k'](z))
        if extra: F = extra(F, x, y, z)
        return F
    S = Shape(f); S.width = width; S.height = height; S.low = Shape(lambda x, y, z: low(x, y, z)); return S

# =================================================================== 6. ready-made pieces
# Greys for what only shows when parts are gone or the car lies on its roof. pack() keeps light in them (LIFT), because the rays of the shade are cast on a whole car.
UND0 = Style('#26282c', MATTE, .22); UND1 = Style('#40434a', MATTE, .38); UND2 = Style('#5b5f67', MATTE, .42); SOOT = Style('#1c1917', MATTE, .1); GEAR = Style('#777a80', METAL, .5); PIPE = Style('#8f8880', METAL, .62)
BAY0 = Style('#3a3c42', MATTE, .2); BAY1 = Style('#4a4d54', MATTE, .4); CARD = Style('#696b72', CABIN_K, .25); CARD2 = Style('#8f887f', CABIN_K, .2); SILL = Style('#6f7278', METAL, .5); BRIGHT = Style('#c4c7cc', MATTE, .92); RIMS = Style('#92959b', MATTE, .94)      # letters, and the rims of tail pipes: enamel, not metal, so that they stay light when nothing bright is there to mirror
LIFT = {UND0.col: 105, UND1.col: 125, UND2.col: 130, GEAR.col: 120, PIPE.col: 120, BAY0.col: 95, BAY1.col: 110, CARD.col: 210, CARD2.col: 210, SILL.col: 110, (29, 30, 33): 60, (43, 45, 49): 90, (164, 168, 174): 130, (169, 174, 182): 130, (217, 218, 222): 130, (168, 98, 56): 210, (178, 58, 52): 210, (196, 199, 204): 160, (146, 149, 155): 160}      # the last ones: floor, blades and bright edges of diffusers, chrome, door cloth, letters
GLOSSB = Style('#0a0a0c', MATTE, .88); BLACK = Style('#121214', MATTE, .35); RUB = Style('#0c0c0d', MATTE, .22); DARK = Style('#08080a', MATTE, .08); LINER = Style('#0b0b0c', MATTE, .05)
PAINTS = Style('#ffffff', PAINT, .9); PAINT2S = Style('#ffffff', PAINT2, .9); PANE = Style('#1a2026', GLASS, 1.0); LENSS = Style('#ffffff', LENS_K, 1.0); GRILL = Style('#101012', GRILLE_K, .5, 14/255); CARB = Style('#1a1a1c', CARBON_K, .9)
CHROME = Style('#d9dade', METAL, .95); STEEL = Style('#8d9096', METAL, .6); IRON = Style('#3a3b3f', METAL, .4); TREAD = Style('#141415', RUBBER, .2, 0.); WALL = Style('#121213', RUBBER, .3, 1.); DISCS = Style('#a4a6aa', DISC_K, .75)
HEADS = Style('#f2f6ff', HEAD, .9, .8); TAILS = Style('#ff1420', TAIL, .8, .5); AMBERS = Style('#ff9a20', TAIL, .6, .25); MIRR = Style('#c9d2d8', METAL, 1.0); TRIM = Style('#29292d', CABIN_K, .25); LEATHER = Style('#7d4422', CABIN_K, .35); CLOTH = Style('#37383d', CABIN_K, .1); LINING = Style('#6a696b', CABIN_K, .05)

def wheel(c, part, x, r, z, w, rim=.77, spokes=5, twin=(6.5, 14.5), dish=.07, face=Style('#a9adb3', METAL, .82), side=Style('#0d0d0f', MATTE, .8), lip=None, wide=(.030, .019, .026), seg=64, disc=.62, lugs=5, cap=GLOSSB, caliper=Style('#b01513', MATTE, .85), angle=0.0, cal_at=200, grooves=0, sweep=0.0, n=5, barrel=None, curve=(.30, 2.4)):
    """One wheel (the left one is mirrored). x, r, z = its centre, w = tyre width. rim = rim size as a share of the tyre. spokes pairs; twin = half angle between the two spokes of a pair
    at the hub and at the rim (0, 0 = single). sweep = degrees the spokes lean on their way out (turbine). dish = how deep the hub sits, curve = (share, power) of its bowl. wide = spoke width at hub, waist, rim. cal_at = angle of the caliper (0 back, 90 up, 180 front)."""
    c.part(part, (x, r, z)); at = (x, r, z); R = r*rim; h = w/2; lo = c.lo; seg = (14 if lo else seg); lip = lip or face
    # tyre: bead, wall with a bulge, rounded shoulder, tread (the game's shader draws the blocks; grooves=2 models rings)
    if lo:
        c.lathe([(h-.03, r), (h-.012, R)], seg, WALL, at, smooth=60); c.lathe([(h-.03, r), (-h+.03, r)], seg, TREAD, at); c.lathe([(-h+.02, R*.5), (-h+.03, r)], seg, WALL, at, smooth=60)
        n = spokes; c.lathe([(h-.02, R), (h-.05, R*.93)], seg, lip, at); c.fan([(x+h-.055-dish*.5, r+R*.97*math.sin(a), z+R*.97*math.cos(a)) for a in np.arange(10)*.62832], DARK, out=(1, 0, 0))
        for i in range(n):
            a = 2*math.pi*i/n+math.radians(angle+90); d = np.array((0, math.sin(a), math.cos(a))); e = np.array((0, math.cos(a), -math.sin(a))); o = np.array(at); f = 1.6 if twin[1] else 1.
            G = [[o+d*q+e*b*f+(xx, 0, 0) for b in (-.034, .034)] for q, xx in ((.01, h-dish-.02), (R*.96, h-.035))]; c.grid(G, face, out=(1, 0, 0))
        return
    s = r-R; c.lathe([(h-.030, r-.0030), (h-.012, R+s*.86), (h+.002, R+s*.62), (h+.003, R+s*.36), (h-.013, R+.004)], seg, WALL, at, smooth=70)
    p = [(h-.030, r-.0030)]; gw = .009; far = max(24, seg*5//8)
    for g in np.linspace(h-.045, -h+.045, grooves+2)[1:-1]: p += [(g+gw, r), (g, r-.009), (g-gw, r)]
    p += [(-h+.030, r-.0030)]; c.lathe(p[::-1], seg, TREAD, at, smooth=25); c.lathe([(-h+.004, R+s*.3), (-h+.030, r-.0030)], far, WALL, at, smooth=80)
    c.lathe([(-h+.045, 0), (-h+.016, R+s*.35)], 24, DARK, at)      # closed towards the car
    # rim: flange, step, barrel (seen from inside)
    c.lathe([(h-.016, R+.004), (h-.004, R+.003), (h-.004, R-.008), (h-.034, R-.016)], seg, lip, at, smooth=62)
    c.lathe([(h-.034, R-.016), (h-.07, R-.034), (-h+.03, R-.044)], far, barrel or side, at, smooth=50)
    # spokes: machined face, black flanks
    xr = h-.011; xh = h-.022-dish; ro = R-.0105; r0 = .040; T = np.linspace(0, 1, n+1); f = lambda t: xh+(xr-xh)*(curve[0]*t+(1-curve[0])*t**curve[1])
    for i in range(spokes):
        for sg in ((-1, 1) if twin[1] else (0,)):
            rows = []
            for t in T:
                q = r0+(ro-r0)*t; ang = math.radians(angle+90+360*i/spokes+sweep*t**1.25+sg*(twin[0]+(twin[1]-twin[0])*min(1, t*1.35)**1.2)); d = np.array((0, math.sin(ang), math.cos(ang))); e = np.array((0, math.cos(ang), -math.sin(ang))); b = np.interp(t, (0, .5, 1), wide)/2; xx = f(t); dep = .040-.012*t; o = np.array(at)+d*q
                rows.append([o+e*u+(v, 0, 0) for u, v in ((-b*1.12, xx-dep), (-b, xx-.005), (-b+.004, xx), (b-.004, xx), (b, xx-.005), (b*1.12, xx-dep))])
            m = np.array(at)+(xh-.03, 0, 0); c.grid(rows, side, smooth=28, stv=[side, face, face, face, side], out=lambda q, rows=np.array(rows): q-(.25*(rows[:-1, :1]+rows[1:, :1]+rows[:-1, -1:]+rows[1:, -1:])))
    # hub, cap, lugs
    c.lathe([(xh-.045, .082), (xh-.012, .080), (xh-.004, .074), (xh-.004, .036)], 20, side, at, smooth=30); c.lathe([(xh-.004, .036), (xh+.008, .034), (xh+.011, .030), (xh+.012, 0)], 14, cap, at, smooth=50)
    for i in range(lugs):
        a = 2*math.pi*(i+.5)/lugs+math.radians(angle+90); c.lathe([(-.004, .0105), (.011, .0095), (.013, 0)], 5, CHROME, (x+xh, r+.057*math.sin(a), z+.057*math.cos(a)), smooth=20)
    c.lathe([(h-.030, .0045), (h-.012, .0045), (h-.012, 0)], 5, RUB, (x, r+(R-.022)*math.sin(1.9), z+(R-.022)*math.cos(1.9)))
    # brake: disc turns with the wheel, caliper belongs to the body
    D = R*disc+.03; xb = h-dish-.075; c.lathe([(xb-.03, D), (xb-.002, D), (xb, D-.002), (xb, D*.56)], 32, DISCS, at, smooth=20); c.lathe([(xb, D*.56), (xb+.022, D*.50), (xb+.026, .06)], 16, IRON, at, smooth=30)
    c.part('shell'); a0 = cal_at; rows = []
    for a in np.linspace(a0-31, a0+31, 7):
        k = math.radians(a); d = np.array((0, math.sin(k), -math.cos(k)))*(1, 1, -1); e = abs(a-a0)/31; o = np.array(at); t1 = D+.024-.010*e**2; t0 = D*.60+.016*e**2; b = .030-.008*e**3; rows.append([o+d*q+(v, 0, 0) for q, v in ((t0, xb-.045), (t0, xb+b-.008), (t0+.010, xb+b), (t1-.022, xb+b+.004), (t1-.006, xb+b-.004), (t1, xb+b-.016), (t1, xb-.045))])
    c.loft(rows, caliper, smooth=32)
    c.lathe([(xb-.10, D*.95), (xb-.05, D*.95), (xb-.045, D*.90), (xb-.045, .05)], 20, DARK, at)      # shield behind the disc

def liner(c, z, y, r, x0, x1, a0=-25, a1=205, lipx=None, st=LINER, seg=22):
    """Dark tub over a wheel. lipx(angle in degrees) = where the arch edge is, else x1."""
    c.part('shell'); seg = 5 if c.lo else seg
    an = np.radians(np.linspace(a0, a1, seg+1)); X = [lipx(a) if lipx else x1 for a in np.degrees(an)]; f = lambda i, q: (z+r*math.cos(an[i])*q, y+r*math.sin(an[i])*q)
    c.grid([[(x, f(i, 1)[1], f(i, 1)[0]) for x in (X[i], .5*(X[i]+x0), x0)] for i in range(seg+1)], st, out=lambda q: (np.array((0, y, z))-q)*(0, 1, 1), smooth=60)
    c.grid([[(x0, f(i, q)[1], f(i, q)[0]) for q in (1, .45)] for i in range(seg+1)], st, out=(1, 0, 0)); c.fan([(x0, f(i, .45)[1], f(i, .45)[0]) for i in range(seg+1)], st, out=(1, 0, 0))

def ring(w, d, pts):
    """Closed section for lofts from a right-hand outline [(share of w, share of d)] running from the middle front round to the middle back."""
    a = [(x*w, y*d) for x, y in pts]; b = [(-x, y) for x, y in a[::-1] if abs(x) > 1e-6]; return a+b
def seat(c, x, z, y=.30, w=.27, main=CLOTH, wing=LEATHER, lean=.33):
    """Sports seat with head rest, facing -z. (x, y, z) = middle of the cushion."""
    S = [(0, .62), (.45, .66), (.74, 1.15), (.92, 1.1), (1, .55), (.94, -.5), (.6, -.95), (0, -1)]
    n = len(S)*2-2; sv = [main if k in (0, 1, n-1, n-2) else wing for k in range(n)]
    if c.lo: c.rbox((x, y+.02, z), (w*1.6, .16, .46), wing, .03, 0); c.rbox((x, y+.40, z+.30), (w*1.6, .66, .14), wing, .03, 0, rot=(lean, 0, 0)); return
    def sec(o, fw, up, ww, dd): f = np.array(fw); return [np.array(o)+np.array((a, 0, 0))+f*b for a, b in ring(ww, dd, S)]
    # cushion: rings run forward; 'front' of a section is up
    R = [sec((x, y+dy, z+dz), (0, 1, 0), 0, w*k, .075*q) for dz, dy, k, q in ((-.27, .035, .80, .55), (-.255, .055, .90, .9), (-.12, .045, .97, 1), (.06, .02, 1, 1), (.20, .02, .95, 1.05))]; c.grid(np.array(R), wing, wv=True, smooth=36, caps=(wing, wing), stv=sv)
    cs, sn = math.cos(lean), math.sin(lean); R = []
    for h, k, q, f in ((.0, .92, 1.0, 0), (.12, .99, 1.12, .01), (.28, 1.0, 1.1, .015), (.44, .98, .95, .0), (.56, .84, .8, -.01), (.62, .58, .72, -.012), (.67, .50, .75, -.02), (.75, .50, .78, -.03), (.81, .42, .6, -.03)): o = (x, y+.02+h*cs+f*sn, z+.20+h*sn-f*cs); R.append(sec(o, (0, sn, -cs), 0, w*k, .066*q))
    c.grid(np.array(R), wing, wv=True, smooth=36, caps=(wing, wing), stv=sv)
def steering(c, at, r=.185, tilt=22, st=Style('#141416', CABIN_K, .4), trim=Style('#6f7278', METAL, .6)):
    """Steering wheel, facing the driver (+z). Flat bottom, three spokes."""
    a = np.arange(26 if c.hi else 10)*2*np.pi/(26 if c.hi else 10); t = math.radians(tilt); U = np.array((1., 0, 0)); W = np.array((0, math.cos(t), -math.sin(t))); F = np.array((0, math.sin(t), math.cos(t))); o = np.array(at, float); y = np.maximum(np.sin(a), -.80); C0 = o+r*(np.cos(a)[:, None]*U+y[:, None]*W); n = 7 if c.hi else 4; b = np.arange(n)*2*np.pi/n
    rad = unit(C0-o); c.grid(C0[:, None]+.0155*(np.cos(b)[None, :, None]*rad[:, None]+np.sin(b)[None, :, None]*F*1.15), st, wu=True, wv=True, smooth=70, mid=True, out=lambda q: q-C0[:, None])
    if c.lo: return
    c.rbox(o-F*.012, (.11, .085, .05), st, .022, 2, rot=(-t, 0, 0), mid=True)
    for u, v in ((-1, .10), (1, .10), (0, -.8)): e = o+U*u*r*.97+W*v*r*.97; s = o+U*u*.045+W*v*.03-F*.01; c.tube([s, .5*(s+e)-F*.006, e], .013, trim, 6, mid=True, flat=.55)
    c.tube([o-F*.03, o-F*.26-W*.03], .03, st, 8, mid=True)

INTER = '/usr/share/fonts/opentype/inter/'      # SIL Open Font License
def text(c, s, size, at, st, ry=0.0, rx=0.0, res=2, font='InterDisplay-SemiBold.otf'):
    """Flat letters cut from Inter, centred on `at`, facing +z (ry = pi turns them to the front)."""
    m = c.one; m.part = c.p; m.text(s, size, 0.0, st, at[0], at[1], at[2], ry, rx, font=INTER+font if os.path.exists(INTER+font) else None, res=res)

# ------------------------------------------------ lamps
def projector(c, at, r=.026, face=(0, 0, -1), st=Style('#8e9cab', HEAD, .97, .8), bezel=CHROME, seg=16):
    """Projector lens: dark cup, bright ring, glass dome that shines."""
    if c.lo: return
    f = unit(np.array(face, float)); c.lathe([(-.03, r*1.28), (.0, r*1.30), (.006, r*1.22), (.002, r*1.04)], seg, bezel, at, f, smooth=30); c.lathe([(.001, r*1.05), (r*.28, r*.80), (r*.46, r*.42), (r*.52, 0)], seg, st, at, f, smooth=80)
def guide(c, line, w=.009, d=.012, off=-.02, st=HEADS, back=None, **k):
    """LED light guide: a slim bar with a rounded front that follows a line, `off` from the surface."""
    if c.lo: off = max(off, .003)       # far version: the skin is coarse, stay on top of it
    c.bead(line, [(-w/2, -d/2), (w/2, -d/2), (w/2, d*.35), (0, d/2), (-w/2, d*.35)] if c.hi else [(-w, 0), (w, 0), (0, d)], st, off=off, smooth=50, **k)
    if back is not None and c.hi: c.bead(line, [(-w, -d), (w, -d), (w*.9, -d*.2), (-w*.9, -d*.2)], back, off=off, smooth=20, **k)

# ------------------------------------------------ things outside
def mirror(c, at, foot, st=PAINT2S, st2=GLOSSB, w=.20, h=.125, d=.115):
    """Door mirror: at = middle of the housing, foot = where its arm meets the car. Glass looks back (+z)."""
    x, y, z = at; n = 14 if c.hi else 5; a = np.linspace(0, 2*np.pi, n, endpoint=False)+.12; R = []
    for u, k, sw in ((-.5, .55, .020), (-.44, .80, .010), (-.20, .97, .002), (.12, 1.0, .004), (.38, .88, .018), (.48, .68, .034), (.51, .42, .044)) if c.hi else ((-.5, .85, 0), (.5, .8, .02)):
        cz, cy = np.cos(a), np.sin(a); zz = np.where(cz > 0, np.minimum(cz*1.8, 1)*d*.30, -np.abs(cz)**.85*d*.70); R.append(np.stack([np.full(n, x+u*w), y+np.sign(cy)*np.abs(cy)**.62*h/2*k*np.where(cy > 0, 1, 1-.28*np.maximum(u, 0)*2)+.016*u, z+zz*k+sw], 1))
    low = [st2 if np.sin(a[i]+np.pi/n) < -.15 or abs(np.cos(a[i]+np.pi/n)*1.0-1) < .12 else st for i in range(n)]; c.grid(np.array(R), st, wv=True, smooth=55, caps=(st, st), stv=low if c.hi else None)
    if c.lo: return
    e = z+d*.30+.0015; q = [(x-w*.41, y-h*.33), (x-w*.43, y+h*.30), (x-w*.30, y+h*.40), (x+w*.30, y+h*.36), (x+w*.40, y+h*.20), (x+w*.36, y-h*.24), (x+w*.25, y-h*.35)]; c.fan([(a, b, e) for a, b in q], MIRR, out=(0, 0, 1)); o = np.array(q); c.rbox((x+w*.10, y-h*.02, z-d*.66), (w*.55, .007, .012), AMBERS, .002, 0)
    c.grid([[(*(p+(p-(x, y))*k), e+dz) for k, dz in ((0, .0), (.07, .003), (.12, -.012))] for p in o], st2, wu=True, out=(0, 0, 1), smooth=20)
    f = np.array(foot, float); m = np.array((x-w*.30, y-h*.40, z)); c.grid([[p+np.array((0, b*1, a*1)) for a, b in ((-.045*k, 0), (0, .012), (.03*k, 0), (0, -.010))] for p, k in ((f, 1.15), (.5*(f+m)+(0, .004, 0), .9), (m, .9))], st2, wv=True, smooth=50)
def wiper(c, a, b, up=.012, st=RUB):
    """Wiper on the glass from pivot a to tip b (points near the shape)."""
    if c.lo: return
    P = c.s.snap(np.linspace(a, b, 6)); N = c.s.normal(P); mid = abs(a[0]) < 9; c.tube(P+N*up*np.array([.6, 1.1, 1.2, 1.1, .9, .7])[:, None], np.array([.007, .006, .005, .004, .003, .002]), BLACK, 5, mid=mid, flat=.6); Q = c.s.snap(P[2]+np.linspace(-.35, 1.05, 6)[:, None]*(P[-1]-P[2])*1.0); c.tube(Q+c.s.normal(Q)*.005, .0035, st, 4, mid=mid)
def plate(c, at, s, w=.50, h=.108, facing=1, rx=0.0, col='#e9e9e4', ink='#121418', st2=GLOSSB):
    """Number plate in a slim holder. facing 1 = back, -1 = front."""
    if c.lo: c.rbox(at, (w, h, .012), Style(col, MATTE, .4), .001, 0, rot=(rx, 0, 0), mid=True); return
    x, y, z = at; ca, sa = math.cos(rx), math.sin(rx); o = np.array(at, float); F = np.array((0, -sa, ca))*facing; U = np.array((0, ca, sa)); X = np.array((1., 0, 0))
    def quad(w, h, d, st): c.grid([[o+X*a*w/2+U*b*h/2+F*d for b in (-1, 1)] for a in (-1, 1)], st, out=F, mid=True)
    c.rbox(at, (w+.018, h+.018, .012), st2, .004, 1, rot=(rx, 0, 0), mid=True); quad(w, h, .0068, Style(col, MATTE, .45))
    q = o+F*.0075-U*h*.30; text(c, s, h*.92, q, Style(ink, GLOW, .3, 0), ry=0 if facing > 0 else math.pi, rx=-math.asin(F[1]), res=2, font='InterDisplay-ExtraBold.otf')      # a lamp that is off: the coarser bodies keep it whole
BRUSHED = Style('#85888c', METAL, .50); LIPS = Style('#a3a6aa', METAL, .56); SOOTY = Style('#0a0908', MATTE, .08)
def exhaust(c, at, r=.045, L=.26, st=CHROME, wall=None):
    """Tail pipe of brushed steel: flat lip (wall = how wide it is, 9 mm), soot inside. at = middle of its mouth."""
    st = BRUSHED if st is CHROME else st
    x, y, z = at
    if c.lo: c.fan([(x+r*math.cos(a), y+r*math.sin(a), z) for a in np.arange(6)*1.0472], st, out=(0, 0, 1)); return
    w = wall or .0092; c.lathe([(-L, r*.92), (-.060, r*.97), (-.005, r), (.001, r-w*.2), (.001, r-w), (-.006, r-w*1.1), (-.135, r-w*1.5)], 24, st, at, (0, 0, 1), smooth=30, stv=[IRON, st, st, LIPS, LIPS, SOOTY]); c.lathe([(-.135, r-w*1.5), (-.135, 0)], 12, SOOTY, at, (0, 0, 1))
def beam(c, z, y, half, back=0.10, h=.11, d=.06, st=STEEL, arms=.34):
    """Crash beam behind a bumper: what is left when the skin is gone. back = length of the two arms (sign = where the car is)."""
    c.part('shell')
    if c.lo: return
    c.loft([[(x, y+b*h/2, z+a*d/2+abs(x/half)**2*back*.45) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for x in np.linspace(-half, half, 7)], st, mid=True, smooth=30); s = np.sign(back); c.rbox((arms, y, z+back*.6+s*d*.5), (.09, h*.8, abs(back)), IRON, .006, 0)
def scoop(c, view, z0, z1, w0, w1, h, st=PAINT2S, mouth=.10, nu=8, nv=7):
    """Low air scoop on the bonnet, mouth forward (z0), fading out at z1. w0, w1 = half widths, h = height of the lip above the bonnet."""
    L = z1-z0; S = c.s
    def top(x, z): return S.at(PLAN, [z], [x])[0]
    def f(u, v, dy=0.0): x = u*(w0+(w1-w0)*v); z = z0+L*v-.045*(1-u*u)*(1-v)**2; e = min(1, (1-u)/.20); return (x, top(x, z)[1]-.012+(.016+h*(1-v)**1.2)*(1-(1-e)**2.6)*(1-.07*u*u)+dy, z)
    if c.lo: c.sheet(f, 6, 6, st, (0, 1, 0)); c.sheet(lambda u, v: (u*w0*.9, top(0, z0)[1]-.02+(h+.018)*v, z0-.02), 1, 1, BLACK, (0, 0, -1)); return
    c.sheet(f, nu, nv, st, (0, 1, 0), smooth=60); k = mouth/L
    G = [[np.array(f(u, 0)), np.array(f(u*.985, 0))+(0, -.006, .001), np.array(f(u*.96, k*.5, -.009)), np.array(f(u*.95, k, -.012))] for u in np.linspace(0, 1, nu+1)]; c.grid(G, st, out=(0, -1, -.35), smooth=50, stv=[st, DARK, DARK])
    c.sheet(lambda u, v: (lambda a: (a[0], a[1]*v+(top(a[0], a[2])[1]-.02)*(1-v), a[2]))(f(u*.95, k, -.010)), 4, 1, GRILL, (0, 0, -1)); c.sheet(lambda u, v: (lambda x, z: (x, top(x, z)[1]+.001, z))(u*w0*.98, f(u, 0)[2]+.004+mouth*v), 5, 1, DARK, (0, 1, 0))
def fin(c, x, prof, t=.008, st=GLOSSB):
    """Upright blade at x: prof = [(z, y), ...]."""
    P = np.array(prof, float); a = [(x-t/2, y, z) for z, y in P]; b = [(x+t/2, y, z) for z, y in P]; c.loft([a, b], st, smooth=20)
def slab(c, line, prof, st, off=0.0, **k):
    """Aero blade along a line in plan: prof = [(out, up)] with 'out' level and away from the car."""
    P = c.pts(line, k.pop('step', .07), k.pop('turn', 9)); N = c.s.normal(P); N[:, 1] = 0; N = unit(N); tp = k.pop('taper', None); prof = prof[::2] if c.lo else prof; t = np.linspace(0, 1, len(P)); q = np.array([tp(x) for x in t]) if tp else np.ones(len(P)); pr = np.array(prof, float)
    G = P[:, None]+N[:, None]*(off+pr[None, :, 0, None]*q[:, None, None])+np.array((0, 1., 0))*pr[None, :, 1, None]; ce = G.mean(1); cp = k.pop('caps', (True, True)); return c.grid(G, st, wv=True, smooth=k.pop('smooth', 28), out=lambda z: z-.5*(ce[:-1]+ce[1:])[:, None], caps=tuple(st if x else None for x in cp), **k)

# ------------------------------------------------ inside
def cabin(c, floor=.23, half=.70, dash=(-.50, -.17), top=.905, seat_z=.24, seat_x=.36, seat_y=.40, back=1.18, bench=True, shelf=(1.12, 1.52, .955), driver=-1, main=CLOTH, wing=LEATHER, wall=TRIM, screen=True, roofy=None, lean=.33, tilt=22, wheel_y=-.035, wheel_z=.135, dash_w=None):
    """Everything seen through the glass: floor, dashboard, wheel, console, two seats, rear bench and shelf."""
    c.part('shell'); lo = c.lo; z0, z1 = dash; M = dict(mid=True); xs = lambda u: (u*2-1)*half
    c.sheet(lambda u, v: (u*half, floor, z0+(back-z0)*v), 1, 3, CLOTH, (0, 1, 0)); c.sheet(lambda u, v: (half, floor+(.42-floor)*v, z0+(back-z0)*u), 4, 1, wall, (-1, 0, 0))
    W = dash_w or half+.06; c.sheet(lambda u, v: (u*(W+.02), floor+(top-.03-floor)*v, z0), 2, 2, wall, (0, 0, 1))
    pr = [(z0, top-.02), (z0+.12, top+.002), (z1-.05, top+.004), (z1-.012, top-.006), (z1, top-.030), (z1-.03, top-.09), (z1-.035, top-.105), (z1-.055, top-.15), (z1-.06, top-.24), (z1-.14, top-.32)]; pr = pr if not lo else [pr[0], pr[3], pr[6], pr[9]]; X = np.linspace(-1, 1, 11 if not lo else 3)
    c.grid([[(x*W, y-.012*abs(x)**3, z-.05*abs(x)**2.4) for z, y in pr] for x in X], wall, out=lambda q: q-np.array((0, .72, -.40)), smooth=35, stv=None if lo else [TRIM, TRIM, TRIM, TRIM, TRIM, wing, TRIM, TRIM, TRIM], **M)
    dx = seat_x*driver
    if not lo:
        c.rbox((dx, top+.012, z1-.075), (.36, .055, .17), TRIM, .024, 2, rot=(-.10, 0, 0), **M); c.rbox((dx, top-.030, z1+.004), (.29, .085, .012), GLOSSB, .004, 1, rot=(-.2, 0, 0), **M)      # hood over the instruments
        c.grid([[(dx+a*.115, top-.030+b*.026+.002, z1+.0115+b*.005) for b in (-1, 1)] for a in (-1, 1)], Style('#7fb2ff', GLOW, .3, .05), out=(0, 0, 1), **M)
        if screen: c.rbox((0, top-.045, z1+.012), (.30, .150, .014), GLOSSB, .005, 1, rot=(-.16, 0, 0), **M); c.grid([[(a*.125, top-.045+b*.048, z1+.0205+b*.008) for b in (-1, 1)] for a in (-1, 1)], Style('#1b2b42', GLOW, .3, .03), out=(0, 0, 1), **M)
        for s in (-1, 1): c.rbox((s*(half-.10), top-.055, z1-.035), (.13, .045, .02), GLOSSB, .008, 1, **M)
    c.rbox((0, floor+.15, (z1+seat_z+.32)/2), (.21, .30, seat_z+.42-z1), TRIM, .03, 1 if not lo else 0, taper=(.86, 1), **M)
    if not lo: c.rbox((0, floor+.335, seat_z+.18), (.17, .075, .32), wing, .025, 2, **M); c.rbox((0, floor+.305, seat_z-.13), (.13, .012, .24), GLOSSB, .004, 1, **M); c.tube([(0, floor+.30, seat_z-.13), (0, floor+.375, seat_z-.12)], .010, STEEL, 6, **M); c.rbox((0, floor+.395, seat_z-.118), (.045, .05, .05), TRIM, .018, 2, **M)
    steering(c, (dx, top+wheel_y, z1+wheel_z), tilt=tilt); seat(c, seat_x, seat_z, seat_y, main=main, wing=wing, lean=lean)
    if bench:
        zb = back-.02; W = half-.06
        if lo: c.rbox((0, .55, zb-.1), (W*2, .55, .2), wing, .04, 0, **M)
        else:
            c.sheet(lambda u, v: (.03+(W-.05)*u, .47+.035*math.sin(math.pi*min(1, v*1.15))-.03*(2*u-1)**4, zb-.50+.42*v), 5, 4, main, (0, 1, 0)); c.sheet(lambda u, v: (.03+(W-.05)*u, .50+.43*v, zb-.10+.10*v-.045*math.sin(math.pi*v)*(1-.4*(2*u-1)**2)), 5, 4, main, (0, 0, -1)); c.sheet(lambda u, v: (u*W, floor+(.47-floor)*v, zb-.50), 2, 1, wing, (0, 0, -1))
    if shelf: a, b, y = shelf; c.sheet(lambda u, v: (u*half*(1-.12*v), y+.0*v, a+(b-a)*v), 3, 2, wall, (0, 1, 0))
def bay(c, z0, z1, y0, half, top, rim=None, col=Style('#8a1512', MATTE, .7), engine=True):
    """Engine bay under the bonnet: tub, block with a cover, tower brace. top(z) = height the walls may reach; rim(z) = x of the
    panel edge outside, a shelf closes the way to it. engine=False makes a boot tub."""
    c.part('shell'); n = 5; Z = lambda v: z0+(z1-z0)*v
    if rim: c.sheet(lambda u, v: (half+.06+(rim(Z(u))-half-.06)*v, top(Z(u)), Z(u)), n, 1, BAY1, (0, 1, 0))
    c.sheet(lambda u, v: (u*half, y0, Z(v)), 1, 2, BAY0, (0, 1, 0)); c.sheet(lambda u, v: (half+.06*v*v, y0+(top(Z(u))-y0)*v, Z(u)), n, 2, BAY1, (-1, 0, 0)); c.sheet(lambda u, v: (u*half, y0+(top(z1)-y0)*v, z1), 1, 1, BAY1, (0, 0, -1)); c.sheet(lambda u, v: (u*half, y0+(top(z0)-y0)*v, z0), 1, 1, BAY1, (0, 0, 1))
    if c.lo or not engine: return
    M = dict(mid=True); zc = (z0+z1)/2+.12; t = top(zc)
    c.rbox((0, t-.21, zc), (.52, .26, .66), GEAR, .04, 1, **M); c.rbox((0, t-.075, zc), (.30, .07, .60), col, .025, 2, taper=(.8, .94), **M)
    for s in (-1, 1): c.rbox((s*.245, t-.10, zc), (.13, .06, .56), BLACK, .02, 1, rot=(0, 0, -s*.35), **M); [c.tube([(s*.10, t-.075, zc+k*.14), (s*.19, t-.055, zc+k*.14), (s*.27, t-.10, zc+k*.14)], .012, STEEL, 5, **M) for k in (-1.5, -.5, .5, 1.5)]
    c.tube([(-half+.02, t-.05, zc+.32), (-half*.5, t-.02, zc+.36), (half*.5, t-.02, zc+.36), (half-.02, t-.05, zc+.32)], .016, STEEL, 6, **M); c.rbox((half-.14, t-.17, z0+.24), (.20, .19, .28), CARD, .02, 1); c.lathe([(-.06, .05), (0, .05), (.004, .044), (.004, 0)], 14, STEEL, (half-.10, t-.045, zc+.20), (0, 1, 0)); c.rbox((0, y0+.18, z0+.05), (half*1.5, .32, .05), GEAR, .01, 0, **M)
def under(c, z, half, y=.155, tuck=()):
    """Flat underbody from z[0] to z[1]; tuck = [(z from, z to, half width there)] beside the wheels."""
    Z = sorted({z[0], z[1], *[q for t in tuck for q in t[:2]]}); c.part('shell')
    for a, b in zip(Z[:-1], Z[1:]): h = next((t[2] for t in tuck if t[0] <= a and b <= t[1]), half); c.sheet(lambda u, v: (u*h, y, a+(b-a)*v), 1, 1, DARK, (0, -1, 0))

def plank(c, x0, x1, z0, z1, y, st, d=.010, e=.014, mid=False, taper=0.0):
    """A pressed panel under the floor: its face d below y, a slanted rim e wide. taper = how much narrower (outer edge) it gets towards z1."""
    r = lambda q, h: [(x0+q, h, z0+q), (x1-q, h, z0+q), (x1-taper-q, h, z1-q), (x0+q, h, z1-q)]; c.grid([r(0, y), r(e, y-d)], st, wv=True, out=(0, -1, 0), smooth=12, mid=mid, caps=(None, st))
def belly(c, z, half, y, zF, zR, tuck=(), box=(-.9, -.35), pipes=(.055,), ends=(-.4, 1.2), diff=True, r=.030):
    """Underside in three greys: floor, pressed panels, a cross member, gearbox, exhaust pipes, axle housing and wishbones. z = (front, back), tuck as in under(); box = gearbox from z to z, pipes = x of
    the pipes, ends = from where to where they run."""
    Z = sorted({z[0], z[1], *[q for t in tuck for q in t[:2]]}); c.part('shell'); M = dict(mid=True)
    for a, b in zip(Z[:-1], Z[1:]): h = next((t[2] for t in tuck if t[0] <= a and b <= t[1]), half); c.sheet(lambda u, v: (u*h, y, a+(b-a)*v), 1, 1, UND0, (0, -1, 0))
    if c.lo: return
    a, b = tuck[0][1]+.03, tuck[1][0]-.03; m = .5*(a+b); w = max([abs(p) for p in pipes]+[0])+r+.035
    plank(c, w, half-.05, a, m-.05, y, UND1); plank(c, w, half-.05, m+.05, b, y, UND1); plank(c, w, half-.02, m-.035, m+.035, y, UND2, .020, .008)
    for q in (.36, .68): x = w+(half-.05-w)*q; [plank(c, x-.012, x+.012, s+.08, t-.08, y-.010, UND2, .010, .004) for s, t in ((a, m-.05), (m+.05, b))]      # ribs
    for t in tuck: plank(c, .05, t[2]-.03, max(t[0], z[0])+.04, min(t[1], z[1])-.04, y, UND1)
    c.rbox((0, y-.012, .5*(box[0]+box[1])), (.24, .07, box[1]-box[0]), GEAR, .02, 1, taper=(1.15, 1), **M)
    for x in pipes: c.tube([(x, y-.004, ends[0]), (x, y-.012, ends[0]+.2), (x, y-.012, ends[1])], r, PIPE, 7, mid=x == 0, caps=False)
    if diff: c.rbox((0, y-.010, zR), (.30, .08, .26), GEAR, .03, 1, **M)
    for zz in (zF, zR):
        for d in (-.15, .13): c.tube([(.30, y+.012, zz+d), (.64, y+.055, zz+d*.15)], .019, UND2, 5, caps=False, flat=.7)
def diffuser(c, top, low, half, fins=(.12, .30), bow=.06, k=.72, t=.010, rise=.40, floor=Style('#1d1e21', MATTE, .45), blade=Style('#2b2d31', MATTE, .88), light=Style('#a4a8ae', METAL, .6), sides=True):
    """Rising floor behind the axle with upright blades. top, low = (y, z) of its two ends in the middle, half = (half width at the top, at the low end). The rear edges of the blades are bright and catch lamps.
    rise = slope of their lower edge: from the chase camera nothing may hang lower in the picture than the tyres stand (sight line over the tyre's foot: about .42)."""
    c.p = PI['bumperR']; c.two.part = c.one.part = c.p; (y1, z1), (y0, z0) = top, low; L = z1-z0; Y = lambda v: y1*(1-v)**k+y0*(1-(1-v)**k); W = lambda v: half[0]+(half[1]-half[0])*v
    c.sheet(lambda u, v: (W(v)*u, Y(v), z1-bow*u*u-L*v), 4 if c.hi else 3, 5, floor, (0, -.5, 1), smooth=60)
    if c.lo:
        for x in fins[-1:]: c.grid([[(x, y0, z0), (x, y0+rise*(L-.05), z1-.05)], [(x, y1-.02, z0), (x, y1-.02, z1-.02)]], blade, out=(1, 0, 0)); c.grid([[(x-.012, y0+rise*(L-.05), z1-.05), (x+.012, y0+rise*(L-.05), z1-.05)], [(x-.012, y1-.02, z1-.015), (x+.012, y1-.02, z1-.015)]], light, out=(0, 0, 1))
        return
    for x in (*fins, *([half[0]-t] if sides else [])):
        zb = z1-bow*(x/half[0])**2; yy = lambda z: Y(np.clip((zb-z)/L, 0, 1)); yl = lambda z: y0-.012+rise*(z-z0); P = [(z0, y0+.004), (z0+.05, yl(z0+.05)), (z0+.5*L, yl(z0+.5*L)), (zb-.055, yl(zb-.055)), (zb-.012, yl(zb-.012)+.03), (zb-.010, yy(zb-.010)+.004), (z0+L*.6, yy(z0+L*.6)+.004)]
        fin(c, x, P, t, blade); q = np.array([P[3], P[4], P[5]]); c.grid([[(x+s*t*.62, y, z+.0025) for z, y in q] for s in (-1, 1)], light, out=(0, 0, 1), smooth=80)
def doorcard(c, door, z, y, arm=(-.1, .3, .50), spk=(-.25, .33), grip=(-.32, -.12, .62), depth=.055, soft=CARD2, hard=CARD, r=.075):
    """The inside of a door: panel, padded insert between z[0]..z[1] and y[0]..y[1], arm rest (z from, z to, y), speaker, pull handle. Built on the right door; the part must be set."""
    c.panel(door, hard, off=-depth, flip=True, h=.2, turn=40)
    if c.lo: return
    p = c.pen; (z0, z1), (y0, y1) = z, y; I = Loop(FLANK, [p.side([(z0-.1, y0+.02), (z1+.1, y0)]), p.side([(z1+.03, y0-.1), (z1, y1+.1)]), p.side([(z1+.1, y1), (z0-.1, y1-.01)]), p.side([(z0-.05, y1+.1), (z0+.03, y0-.1)])]); c.panel(I, soft, off=-depth-.007, flip=True, h=.25, turn=40)
    at = lambda zz, yy, d=0.0: c.on(SIDE, zz, yy, -depth-d)[0]; R = []
    for t in (0, .12, .55, 1): zz = arm[0]+(arm[1]-arm[0])*t; q = at(zz, arm[2]); w = .060*(1 if .05 < t < .9 else .55); R.append([q+np.array(o) for o in ((.012, .022, 0), (-w, .020, 0), (-w-.008, .004, 0), (-w*.7, -.030, 0), (.012, -.048, 0))])
    c.loft(R, TRIM, smooth=45); a, b = at(grip[0], grip[2], .004), at(grip[1], grip[2]+.01, .004); m = .5*(a+b)+np.array((-.034, .004, 0)); c.tube([a, a+(-.022, 0, .02), m, b+(-.022, 0, -.02), b], .009, SILL, 6)
    q, n = c.on(SIDE, spk[0], spk[1], -depth); c.lathe([(-.006, r), (.010, r*.98), (.012, r*.90), (.005, r*.84)], 16, SILL, q, -n, smooth=30); c.lathe([(.005, r*.84), (.013, 0)], 16, UND0, q, -n, smooth=60)
def aperture(c, dF, dR, x0, y, st=PAINTS, jamb=.046):
    """What frames an open door: front and rear post in body colour, going on inwards where the bent-in edge (jamb deep) of wing and side ends, and a sill with a tread plate. dF, dR = the door's front and rear line; x0 = where the cabin wall stands; y = (sill, belt)."""
    c.part('shell')
    if c.lo: return
    S = c.s; Zl = lambda l, yy: float(np.interp(yy, l.P[np.argsort(l.P[:, 1]), 1], l.P[np.argsort(l.P[:, 1]), 2])); X = lambda yy, zz, e=.012: float(S.at(SIDE, [zz], [yy])[0, 0])-e
    for l, d in ((dF, 1), (dR, -1)): c.sheet(lambda u, v: (lambda yy, zz: (x0+(X(yy, zz, jamb)-x0)*u, yy, zz+d*.001))(y[0]+(y[1]-y[0])*v, Zl(l, y[0]+(y[1]-y[0])*v)), 1, 8, st, (0, 0, d), smooth=60)
    a, b = Zl(dF, y[0]), Zl(dR, y[0]); n = 4; c.sheet(lambda u, v: (lambda zz: (x0+(X(y[0]+.02, zz)-x0)*u, y[0]+.030-.012*u, zz))(a+(b-a)*v), 1, n, SILL, (0, 1, 0)); c.sheet(lambda u, v: (lambda zz: (X(y[0]+.02, zz), y[0]+.018-.06*u, zz))(a+(b-a)*v), 1, n, st, (1, 0, 0)); c.sheet(lambda u, v: (x0, y[0]+.030-.06*u, a+(b-a)*v), 1, 1, CARD, (-1, 0, 0))
def spots(line, n, inner=None):
    """n points spread evenly along a lamp graphic and its mirror picture, from left to right (meta tailLine / lampLine). line = the right half from the middle outwards; with a gap in the middle n is even."""
    P = line.P if isinstance(line, Line) else A3(line); l = Line(P if abs(P[0, 0]) <= abs(P[-1, 0]) else P[::-1]); Q = []
    if abs(l.P[0, 0]) < .03: Q = [l.at(abs(t))[0]*(np.sign(t) if t else 1, 1, 1) for t in np.linspace(-.97, .97, n)]
    else: h = n//2; T = np.linspace(.08, .94, h) if h > 1 else [.5]; Q = [l.at(t)[0]*(-1, 1, 1) for t in T[::-1]]+[l.at(t)[0] for t in T]
    return [[round(float(v), 3) for v in q] for q in Q]

def badge(c, view, a, b, r=.020, st=CHROME):
    """Round metal button on the skin (every car needs a nose emblem; ours is a rivet head)."""
    if c.lo: return
    P, N = c.on(view, a, b); c.lathe([(-.004, r), (.0015, r), (.0025, r*.86), (.0015, r*.80), (r*.22, r*.55), (r*.30, 0)], 18, st, P, N, mid=True, smooth=35)

def pack(m, name, rays=24, dist=1.1, cabin=(70, .72), tyre=110):
    """finish() with the shade lifted where a baked ray lies: the cabin (the rays count the glass as solid, light does not; cabin = (floor, share)), the greys of LIFT (only seen when the car is open or upside
    down) and the tread of the tyres (dark grey under the bumper, not a black hole)."""
    m.name = name; o = m.finish(rays=rays, dist=dist, n16=True); return lift(o, cabin, tyre)
def lift(o, cabin=(70, .72), tyre=110):
    k = o['M'][:, 0] == CABIN_K; A = np.where(k, np.clip(cabin[0]+cabin[1]*o['A'].astype(float), 0, 255), o['A']); k = o['M'][:, 0] == RUBBER; A = np.where(k, tyre+(255-tyre)/255*A, A)
    for col, f in LIFT.items(): k = (o['C'] == np.array(col)).all(1); A = np.where(k, np.maximum(A, f+(255-f)/255*o['A']), A)
    o['A'] = A.astype(np.uint8); return o
def check(m, tris=(25000, 40000), corners=40000):
    """Prints what usually goes wrong: normals against the winding, slivers, missing pivots, budget."""
    P = np.array(m.P).reshape(-1, 3, 3); N = np.array(m.N).reshape(-1, 3, 3); fn = np.cross(P[:, 1]-P[:, 0], P[:, 2]-P[:, 0]); ar = np.linalg.norm(fn, axis=1)/2; bad = ((fn*N.sum(1)).sum(1) < 0) & (ar > 1e-6); hinged = [p for p in m.meta['has'] if p not in (0, 14, 15, 16, 17)]
    print(f"  check: {len(P)} triangles{'' if tris[0] <= len(P) <= tris[1] else ' OUTSIDE THE BUDGET'}, {int(bad.sum())} against their normal, {int((ar < 1e-7).sum())} slivers, no pivot for {[PARTS[p] for p in hinged if PARTS[p] not in m.meta['piv']] or 'none'}, parts missing: {[PARTS[p] for p in range(20) if p not in m.meta['has']] or 'none'}")
    return bad

# =================================================================== 7. starting points for other bodies: form(**EXAMPLES['hatch'])
EXAMPLES = dict(
    hatch=dict(side=dict(wide=[(-1.75, .72), (-1.1, .80), (0, .775), (1.12, .825), (1.75, .76)], line=[(-1.75, .66), (-1.1, .78), (0, .80), (1.1, .87), (1.75, .88)], crisp=[(-1.7, .01), (-.4, .02), (.3, .05), (1.1, .01)], up=.8, dn=.16, rock=([(-.8, .80), (.8, .83)], .4, .014)),
        top=dict(mid=[(-1.75, .70), (-1.3, .86), (-.7, .95), (0, .96), (1.7, .96)], edge=[(-1.75, .69), (-1.2, .86), (-.6, .92), (1.7, .94)], xe=.68), nose=dict(prof=[(.12, -1.62), (.30, -1.74), (.55, -1.75), (.72, -1.72), (.80, -1.62)], bow=.22, pw=2.8, k=.08, ktop=.05, w=.78),
        tail=dict(prof=[(.15, 1.60), (.35, 1.73), (.6, 1.75), (.95, 1.72)], bow=.10, pw=3, k=.08, w=.78), house=dict(base=[(-.7, .70), (0, .69), (1.2, .68), (1.8, .62)], lean=.34, barrel=.10, roof=[(-.2, 1.40), (.4, 1.435), (1.1, 1.41), (1.7, 1.34)], crown=.07,
        front=dict(z=-.78, y=.93, deg=31, bow=.25, len=.9), back=dict(z=1.70, y=.93, deg=66, bow=.10, len=.5, arc=.10, k=.06), rail=.05, k=.03, end=1.74), arches=[dict(z=-1.10, y=.33, r=.36, a=.012, w=.035), dict(z=1.12, y=.33, r=.36, a=.012, w=.035)], blend=dict(shoulder=.035)),
    van=dict(side=dict(wide=[(-2.4, .86), (-1.5, .96), (2.4, .95)], line=1.05, crisp=.02, up=.10, dn=.03, rock=([(-2, .96), (2, .97)], .3, .02)), top=dict(mid=[(-2.5, 1.0), (-1.9, 1.18), (2.5, 1.2)], edge=[(-2.5, .98), (-1.9, 1.15), (2.5, 1.2)], xe=.85), nose=dict(prof=[(.2, -2.42), (.45, -2.52), (.9, -2.48), (1.1, -2.30)], bow=.22, k=.12, ktop=.10),
        tail=dict(prof=[(.25, 2.46), (.5, 2.52), (1.2, 2.50)], bow=.05, pw=4, k=.06), house=dict(base=.92, yb=1.12, lean=.10, barrel=.03, roof=[(-1.6, 2.20), (-.8, 2.36), (2.4, 2.34)], crown=.05, front=dict(z=-2.02, y=1.12, deg=52, bow=.22, len=1.4, arc=.08), back=dict(z=2.49, y=1.1, deg=86, bow=.03, len=1.2, arc=.02), rail=.10, head=.12, k=.02, end=2.5),
        arches=[dict(z=-1.6, y=.38, r=.42, a=.012, w=.05), dict(z=1.6, y=.38, r=.42, a=.012, w=.05)], blend=dict(shoulder=.05)),
    wedge=dict(side=dict(wide=[(-2.2, .80), (-1.4, .95), (0, .90), (1.35, 1.0), (2.2, .95)], line=[(-2.2, .50), (-1.4, .72), (0, .66), (.8, .74), (1.4, .84), (2.2, .86)], crisp=[(-2, .008), (0, .02), (1.4, .008)], up=[(-1.4, 1.3), (0, .7), (1.4, 1.3)], dn=[(-1.4, .1), (0, .32), (1.4, .12)], rock=([(-1, .95), (.9, 1.0)], .5, .012)),
        top=dict(mid=[(-2.3, .46), (-1.4, .66), (-.8, .78), (.6, .90), (2.2, .92)], edge=[(-2.3, .47), (-1.4, .80), (-.6, .80), (.8, .86), (1.4, .93), (2.2, .92)]), nose=dict(prof=[(.08, -2.2), (.18, -2.3), (.35, -2.33), (.5, -2.28)], bow=.45, pw=2.2, k=.10, ktop=.03), tail=dict(prof=[(.15, 1.95), (.45, 2.2), (.8, 2.26), (.95, 2.28)], bow=.12, pw=3, k=.05),
        house=dict(base=[(-1, .70), (0, .70), (.8, .62), (1.8, .42)], yb=.80, lean=.62, barrel=.15, roof=[(-.4, 1.10), (.1, 1.16), (.5, 1.14), (1.2, 1.02), (2.0, .86)], crown=.12, front=dict(z=-1.05, y=.74, deg=24, bow=.35, len=1.0, arc=.12), rail=.06, k=[(-1, .03), (.6, .03), (1.2, .10), (1.9, .01)], end=2.0),
        arches=[dict(z=-1.42, y=.36, r=.40, a=.012, w=.04), dict(z=1.40, y=.37, r=.42, a=.012, w=.04)], blend=dict(shoulder=.03)))
