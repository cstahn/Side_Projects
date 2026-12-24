"""TOTAL LOSS CLUB, car kit B: bodies from feature lines.

THE IDEA
  A car designer draws a handful of lines: the widest line seen from above, the sill, the shoulder, the belt, the roof. This kit takes exactly those lines
  as fair B-spline curves, spans smooth surfaces between them, joins neighbours with G2 fillets (same direction AND same curvature on both sides) and only then
  cuts: doors, arches, lamps, windows are outlines on a flat CHART of the surface. Every corner of the mesh takes its place and its normal from the exact surface,
  so reflections run straight across shut lines, however coarse the triangles are.
  Space: x right, y up, front = -z, metres, ground at y 0. You draw the RIGHT half (x >= 0); tri/panel/grid/... mirror it. mirror=False: right side only, mirror='L': left side only (still drawn on the right).

THE THREE SURFACES                                                                         chart
  Skin   lower body in one piece: nose, sides, tail as a ring, rolling over the edge line    (u, q)  u = metres round the car from the middle of the nose (0) to the middle
         E into the top (bonnet, wings, deck)                                                       of the tail (L); q = height in metres on the ring, going on over the fillet
  Cab    greenhouse: a ring of glass and pillars between a base line and a roof line,        (u, q)  u = metres round it; q = 0 at the base .. S at the roof line; q < fa*S sweeps
         sweeping out into the body below and rolling into the roof above                           out onto the body (C-pillar into the hips), q > S rolls into the roof
  Field  a height field y = f(x, z) made with crown(): bonnet, deck, roof                    (x, z)
  All have P(a, b) -> points, N(a, b) -> normals. Off(surface, d) is the same surface d metres further out.

HOW TO DEFINE A NEW BODY (car_rivet.py is the worked example, car_saloon_common.py + car_meter.py / car_sedan.py the same with four doors; keep the order)
  1 shape()  plan = Plan(points)          widest line from above, control polygon from (0, zFront) to (0, zRear). First two and last two z nearly equal = flat nose and tail.
             top  = crown(centre, drop, X, p, feats=[ridge(...)])    centre(z) = height in the middle, drop(z) = how much lower it is at half width X(z), p = how late it falls
                                           (2.5 = one soft arc like a bonnet, 6 = flat with a round edge like a shelf beside the cabin)
             sk   = Skin(plan, bottom, rows, top, ra, rb, feats)     rows = [(share of the height, offset inside the plan line over u), ...], the last row is the edge line E.
                                           8 cm more at the bottom row = tuck-under, 4 cm at share .3 = hollow door, 6 cm at share 1 = shoulder that leans in.
                                           ra / rb = size of the edge fillet downwards / inwards: .02 = crisp lip, .05 = modern shoulder, .12 = soft hips.
                                           feats: crease(y, turn, width, r) character line, `turn` in radians, runs to 0 = the line fades out; arch_lip, arch_swell.
             roof = crown(...); cab = Cab(base, top, body=sk.H, roof=roof, S, bulge, fa, fo, ta, tb)   base and top are plan polygons with the SAME number of points,
                                           point i belongs to point i; cab.ctl(i) = u near control point i, so pillars are placed as cab.ctl(2.7), cab.ctl(6.0) ...
                                           fo(u) = how far the lower fillet reaches out on the body: .012 at doors, .10 to .15 at a C-pillar that flows into the hips.
             guides  two curves y(u) all round the car (low and high feature line). Creases should use the same curves: the mesh rows follow them.
  2 lines()  every cut as a polyline on the chart: seg, bend (fair curve), rounded (polygon with round corners), arc, side_circle (wheel arch), sk.at_side(z, y), sk.at_end(x, y),
             sk.at_top(x, z), seek(surface, points, 'zy') for lines drawn in a view. Let lines run PAST each other: between([...]) cuts them where they meet.
  3 panels   c.panel(surface, [Loop(between([(line, kind), ...])), hole loops], style, part, *flow(...))     kinds: gap = shut line (4 mm, turned in), hole = edge of a recess,
             arch = rolled wheel arch, sill = lower edge, mid = middle of the car (never offset), seam = invisible joint, flat = nothing, 'seam*' = keep these very points.
  4 assemblies  lid (bonnet, boot), greenhouse (frame, roof, glass, borders, posts, tailgate), window, flush (handle, flap), housing (wheel house), c.recess + c.bead + c.projector
             (lamps, grilles), blade (splitter, skirt), ducktail, scoop, pipes, plate, patch (reflector), wheel, mirror, seat, cabin, steering, tub, engine, beam.
             More: jamb (painted frame of a door opening), ends (radiator frame, back panel, silencer behind torn off bumpers), stud (round lamps, bolts), letters (printed text, cut from Inter),
             kit_b_rear.py: diffuser, exhaust tips, underside, door panels, points of the light for the game (tailLine, lampLine): what the chase camera and roll-overs show.
             stripe=((x0, x1), ..., style, side) for lid, greenhouse and ducktail (a vinyl stripe over the car, also on one side only), inlay=[(outline, style)] in panel (any coloured area).
  5 finish   Car(name, lo, r, r2, track, zF, zR); c.piv, c.meta; run(build) for the command line, or bake(c) (shade in the corners, light passes through glass) and write_pack.
             Car(..., fine=.08): panels get more corners where the blended normal would be wrong by more than .08 rad (.03 = very smooth, about 15 % more triangles). settle() turns the
             diagonals of every near panel so that reflections run straight. Car(..., mid=True): traffic, 8,000 to 14,000 triangles, with wheel_mid() and simpler small parts.
  The far version (_lo) comes from the SAME code: Car(name, lo=True) switches the mesh density (Q) and leaves out edges, inner skins and small parts. Wrap extra detail in `if c.hi:`.
  In _lo recesses are dark patches 11 mm ABOVE the skin (recess far=...) and lamps lie above those: look at the _lo mesh once, else lamps vanish at a distance.

CHECKS   facing(c) = rays from 48 directions: says which function draws faces that look the wrong way. c.who / c.stat = triangles per function / part (--count).
         KB_FINE=0.3 = very dense mesh: shows in --zebra whether a kink is in the surface or only in the mesh.
BUDGET   panels at 5.5 cm: about 12,000 for skin and edges, 3,000 greenhouse, 4 x 2,300 wheels, 2,600 lamps, 3,500 cabin and engine = 38,000. Coarser: h in flow() and even().

TRAPS
  - Offsets d and fillets rb go along the plan normal: they must stay smaller than the radius of the nose and tail corners in plan (about .25 m), or the surface folds over.
    So a van is not one tall Skin: use Skin up to the belt and Cab above it, windows as greenhouse(holes=...).
  - B-spline curves run NEAR their control points, not through them (cf(exact=True) goes through, but then every point can be seen in the reflections). Few points, evenly spread.
  - The edge line must stay clear of the wheel arch: at least 7 cm between arch top and top surface, or the arch eats into the fillet. Look at sk.qa(u) against y0 + R.
  - `turn` of a crease must reach 0 well before an arch, else the arch shows a notch. Give TWO control points with 0 at each end.
  - `outline: line 3 ... does not cross the next one` = a cut line ends too early. Start door lines below the sill and end them beyond the belt.
  - If two lines cross twice, between() walks on to the next crossing AHEAD. Give such lines in walking direction (anticlockwise on the chart: rearwards along the bottom, forwards along the top).
  - Windscreen, rear window and side outlines on the Cab run down to q = -.2: the kit cuts them at the base line itself.
  - A panel that slides under the flowing foot of a C-pillar should end a few millimetres further in than cab.fo (line 'sail' in rivet), then no crack can open.
  - Paint in shut lines darkens by corner colour (aCol), so the gap is dark without a second material. Do not add a black strip there.
  - A raised arch lip needs mesh lines exactly on its little step (arch_rows), else no light catches it. Same for every other feature narrower than two rows.
  - A crash beam or radiator that stands closer than the depth of a recess shines through its grille: beam 21 cm behind the nose, ends 27 cm.
  - c.turn: a profile that runs towards minus along its axis shows its outside; one that runs towards plus needs flip=True. facing() tells you.
"""
import sys, os, math, copy
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wl import *
from scipy.interpolate import BSpline, CubicSpline
from mathutils.geometry import delaunay_2d_cdt
V = Vector; F = lambda x: np.asarray(x, float)

PARTS = ['shell','bumperF','bumperR','hood','trunk','doorL','doorR','mirrorL','mirrorR','spoiler','wheelFL','wheelFR','wheelRL','wheelRR','glassF','glassR','glassL','glassRt','lights','extra']
PI = {n: i for i, n in enumerate(PARTS)}
LEFT = {PI['doorR']: PI['doorL'], PI['mirrorR']: PI['mirrorL'], PI['glassRt']: PI['glassL'], PI['wheelFR']: PI['wheelFL'], PI['wheelRR']: PI['wheelRL']}

# ====================================================================== 0. mesh density: one switch for the near car, the far car (_lo) and a very fine one for checks
Q = dict(h=float(os.environ.get('KB_FINE', 1)), ang=1.0, lo=False)
def quality(lo, mid=False):
    """mid: traffic (8,000 to 14,000 triangles): wider mesh, fewer corners in curves, simpler small parts; Car(..., mid=True)."""
    Q.update(h=(7.5 if mid else 3.6) if lo else 1.68 if mid else float(os.environ.get('KB_FINE', 1)), ang=(4.2 if mid else 2.3) if lo else 1.6 if mid else 1.0, lo=lo)

# ====================================================================== 1. small maths
def unit(v): v = F(v); return v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def dot(a, b): return (a*b).sum(-1)
def lerp(a, b, t): return a+(b-a)*t
def step(t): t = np.clip(t, 0, 1); return t*t*t*(t*(t*6-15)+10)                 # C2 step 0..1
def ramp(x, a, b): return step((F(x)-a)/(b-a))                                    # C2 step between a and b (b < a turns it round)
def bell(t): t = np.clip(np.abs(t), 0, 1); return (1-t*t)**3                      # C2 bump, 1 in the middle, 0 from |t| = 1 on
def soft(x, w):                                                                    # |x| whose tip is rounded within +-w and exactly straight outside
    t = np.clip((x+w)/(2*w), 0, 1); return np.where(np.abs(x) < w, 2*w*(2*t**3-t**4-t)+.625*w, np.abs(x)-.375*w)

class Fast:
    """A CubicSpline without scipy's overhead per call (this kit asks for a few points hundreds of thousands of times). nu: 0, 1 or 2 times the slope."""
    def __init__(s, cs): s.x = cs.x[1:-1]; s.x0 = cs.x; a, b, c, d = cs.c; s.C = [(a, b, c, d), (0*a, 3*a, 2*b, c), (0*a, 0*a, 6*a, 2*b)]
    def __call__(s, x, nu=0):
        x = np.asarray(x, float); i = s.x.searchsorted(x, 'right'); t = x-s.x0[i]; a, b, c, d = s.C[nu]; t = t if a.ndim == 1 else t[..., None]; return ((a[i]*t+b[i])*t+c[i])*t+d[i] if nu == 0 else (b[i]*t+c[i])*t+d[i] if nu == 1 else c[i]*t+d[i]
def cf(pts, even=None, k=3, exact=False):
    """Fair curve y(x) from a control polygon [(x, y), ...]: a B-spline that runs NEAR the points and never overshoots (exact=True: through them).
    even=(x0, x1): the curve arrives level at both ends, as if the car went on mirrored there. A number gives a constant."""
    if callable(pts): return pts
    if isinstance(pts, (int, float)): return lambda x, v=float(pts): np.full(np.shape(x), v)
    p = sorted((float(a), float(b)) for a, b in pts)
    if len(p) == 1: return cf(p[0][1])
    if even:
        a, b = even; p = sorted(set([(2*a-x, y) for x, y in p if a < x][:4]+p+[(2*b-x, y) for x, y in p if x < b][-4:]))
    p = F(p)
    if exact: cs = CubicSpline(p[:, 0], p[:, 1], bc_type='natural')
    else:
        n = len(p); k = min(k, n-1); kn = np.r_[[0.]*k, np.linspace(0, 1, n-k+1), [1.]*k]; C = BSpline(kn, p, k)(np.linspace(0, 1, 40*n)); cs = CubicSpline(C[:, 0], C[:, 1])
    a, b = p[0, 0], p[-1, 0]; ya, yb, da, db = (float(v) for v in (cs(a), cs(b), cs(a, 1), cs(b, 1))); g = Fast(cs)
    def f(x):
        x = np.asarray(x, float); y = np.minimum(np.maximum(x, a), b); r = g(y); d = x-y; return r+d*np.where(d < 0, da, db) if d.any() else r
    return f

def _ring(P, k=3):
    """Closed B-spline through a mirrored control polygon: P runs from the middle of the nose (x = 0) to the middle of the tail (x = 0)."""
    P = F(P); Q = np.concatenate([P, P[-2:0:-1]*np.r_[-1., np.ones(P.shape[1]-1)]]); n = len(Q); idx = np.arange(-k, n+k) % n
    return BSpline(np.arange(len(idx)+k+1)-k-(k+1)/2, Q[idx], k), n      # parameter i = closest to control point i

class Plan:
    """The car seen from above: a closed fair curve. u = metres along it from the middle of the nose (0) over the right side to the middle of the tail (L)."""
    def __init__(s, pts, k=3):
        s.pts = F(pts); B, n = _ring(pts, k); t = np.linspace(-n/2, n/2, 6001); C = B(np.mod(t, n)); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; i0 = 3000; d -= d[i0]
        s.L = d[-1]; s.t = CubicSpline(d, t); s.c = Fast(CubicSpline(d, C)); s.B, s.n, s.k = B, n, k; s._u = np.linspace(0, s.L, 3000); s._p = s.c(s._u)
    def wrap(s, u): return np.mod(F(u)+s.L, 2*s.L)-s.L
    def p(s, u): return s.c(s.wrap(u))
    def n_(s, u): d = s.c(s.wrap(u), 1); return unit(np.stack([d[..., 1], -d[..., 0]], -1))
    def curv(s, u): d = s.c(s.wrap(u), 1); e = s.c(s.wrap(u), 2); return (d[..., 0]*e[..., 1]-d[..., 1]*e[..., 0])/np.maximum((d**2).sum(-1), 1e-9)**1.5
    def at_z(s, z):
        """u of the point on the right side at this z."""
        i = np.argmax(s._p[:, 0]); lo = np.argmin(s._p[:, 1]); hi = np.argmax(s._p[:, 1]); return np.interp(z, s._p[lo:hi+1, 1], s._u[lo:hi+1])
    def at_x(s, x, tail=False):
        i = np.argmax(s._p[:, 0]); return float(np.interp(-x, -s._p[i:, 0], s._u[i:])) if tail else float(np.interp(x, s._p[:i+1, 0], s._u[:i+1]))

# ====================================================================== 2. surfaces. Every one has P(a, b) -> points and N(a, b) -> exact normals
class Surf:
    h = 2e-4
    def N(s, a, b):
        a, b = F(a), F(b); h = s.h; da = s.P(a+h, b)-s.P(a-h, b); db = s.P(a, b+h)-s.P(a, b-h); return unit(np.cross(db, da))
    def jac(s, a, b): h = s.h; return (s.P(a+h, b)-s.P(a-h, b))/(2*h), (s.P(a, b+h)-s.P(a, b-h))/(2*h)
class Field(Surf):
    """A height field y = f(x, z): bonnet, roof, deck. Chart = (x, z)."""
    def __init__(s, f): s.f = f
    def P(s, x, z): x, z = F(x), F(z); return np.stack([x, s.f(x, z), z], -1)
    def N(s, x, z): h = s.h; x, z = F(x), F(z); return unit(np.stack([-(s.f(x+h, z)-s.f(x-h, z))/(2*h), np.ones_like(x), -(s.f(x, z+h)-s.f(x, z-h))/(2*h)], -1))
class Off(Surf):
    """The same surface, moved along its normal by d (negative = inwards)."""
    def __init__(s, base, d): s.b = base; s.d = d
    def P(s, a, b): return s.b.P(a, b)+s.b.N(a, b)*s.d
    def N(s, a, b): return s.b.N(a, b)
def crown(centre, drop, X=.9, p=2.5, feats=()):
    """Height field for a top: middle line centre(z), falling by drop(z) at half width X(z) like |x/X|^p(z). feats: extra functions (x, z) -> height."""
    c, d, X, p = cf(centre), cf(drop), cf(X), cf(p)
    def f(x, z):
        x, z = F(x), F(z); y = c(z)-d(z)*np.power(np.abs(x/X(z))+1e-9, p(z))
        for g in feats: y = y+g(x, z)
        return y
    return f

def _ends(f, a, h=.002):
    """Point, unit tangent and curvature vector of the curve f(a) (arrays)."""
    p0, pm, pp = f(a), f(a-h), f(a+h); d = (pp-pm)/(2*h); e = (pp-2*p0+pm)/(h*h); l = np.linalg.norm(d, axis=-1, keepdims=True); t = d/l; return p0, t, (e-t*dot(e, t)[..., None])/(l*l)
def _bridge(A, B, s, tight=1.0):
    """Fillet: quintic that leaves A and arrives at B with the same direction AND the same curvature (G2). A, B from _ends; s 0..1."""
    (p0, t0, k0), (p1, t1, k1), L = A, B, _blen(A, B)[..., None]*tight; s = s[..., None]; s2, s3, s4, s5 = s*s, s**3, s**4, s**5
    return p0*(1-10*s3+15*s4-6*s5)+t0*L*(s-6*s3+8*s4-3*s5)+k0*L*L*.5*(s2-3*s3+3*s4-s5)+k1*L*L*.5*(s3-2*s4+s5)+t1*L*(-4*s3+7*s4-3*s5)+p1*(10*s3-15*s4+6*s5)
def _blen(A, B):
    c = np.linalg.norm(B[0]-A[0], axis=-1); th = np.arccos(np.clip(dot(A[1], B[1]), -.5, 1))/2; return c*np.where(th > 1e-3, th/np.maximum(np.sin(th), 1e-6), 1)

class Skin(Surf):
    """The lower body in one piece: side, nose and tail as a ring round the car, rolling over an edge line E into the top (bonnet, wings, deck).
    Chart (u, q): u = metres round the car (see Plan), q = height in metres on the ring, then on over the fillet and in towards the middle of the car.
      plan   widest line, seen from above          bottom  lower edge, height over u
      rows   [(eta, d)]: how far the skin lies INSIDE the plan line, at height share eta (0 bottom .. 1 edge line); d is a curve over u.
             First eta must be 0, last 1; the last row is the edge line E. Between them a cubic B-spline runs near the rows.
      top    height field (x, z) -> y (see crown)
      ra, rb size of the fillet below and inside the edge line, over u
      feats  functions f(u, y, x, z) -> metres outwards: creases, arch lips, hollows (see crease, arch_lip)"""
    def __init__(s, plan, bottom, rows, top, ra, rb, feats=()):
        s.M = plan; e = (0, plan.L); s.L = plan.L; s.yb = cf(bottom, e); s.H = top; s.top = Field(top); s.eta = F([r[0] for r in rows]); s.d = [cf(r[1], e) for r in rows]; s.ra, s.rb = cf(ra, e), cf(rb, e); s.feats = list(feats)
        K = len(rows); kn = np.r_[[0.]*3, np.linspace(0, 1, K-2), [1.]*3]; t = np.linspace(0, 1, 800); s._bas = BSpline(kn, np.eye(K), 3); s._v = CubicSpline(BSpline(kn, s.eta, 3)(t), t)
        s._tu = np.linspace(-.2, s.L+.2, 2600); s._tE = s.E(s._tu)[0][:, [0, 2]]
    def fold(s, u): u = np.abs(F(u)); return s.L-np.abs(s.L-u)
    def E(s, u):
        """The edge line: points (x, y, z), and outward direction in plan."""
        p, n = s.M.p(u), s.M.n_(u); e = p-n*s.d[-1](s.fold(u))[..., None]; return np.stack([e[..., 0], s.H(e[..., 0], e[..., 1]), e[..., 1]], -1), n
    def ring(s, u, y):
        w = s.fold(u); p, n = s.M.p(u), s.M.n_(u); D = [d(w) for d in s.d]; e = p-n*D[-1][..., None]; ye = s.H(e[..., 0], e[..., 1]); yb = s.yb(w); eta = (y-yb)/(ye-yb)
        B = s._bas(np.clip(s._v(np.clip(eta, 0, 1)), 0, 1)); d = sum(B[..., k]*D[k] for k in range(len(D)))
        o = np.clip(eta, None, 0)*(D[1]-D[0])/(s.eta[1]*1.0)+np.clip(eta-1, 0, None)*(D[-1]-D[-2])/(1-s.eta[-2]); d = d+o; q = p-n*d[..., None]
        for f in s.feats: d = d-f(w, y, q[..., 0], q[..., 1])
        q = p-n*d[..., None]; return np.stack([q[..., 0], np.broadcast_to(y, q[..., 0].shape), q[..., 1]], -1)
    def over(s, u, b):
        """On the top, b metres inside the edge line."""
        e, n = s.E(u); x, z = e[..., 0]-n[..., 0]*b, e[..., 2]-n[..., 1]*b; return np.stack([x, s.H(x, z), z], -1)
    def _fil(s, u): w = s.fold(u); qa = s.E(u)[0][..., 1]-s.ra(w); A = _ends(lambda y: s.ring(u, y), qa); B = _ends(lambda b: s.over(u, b), s.rb(w)); return qa, A, B, _blen(A, B)
    def qa(s, u): return s.E(u)[0][..., 1]-s.ra(s.fold(u))
    def qb(s, u): u = F(u); qa, A, B, L = s._fil(np.atleast_1d(u)); r = qa+L; return r if u.ndim else float(r[0])
    def P(s, u, q):
        u, q = np.broadcast_arrays(F(u), F(q)); sh = u.shape; u, q = u.ravel(), q.ravel(); o = np.empty((len(u), 3)); qa = s.qa(u); m = q <= qa
        if m.any(): o[m] = s.ring(u[m], q[m])
        m = ~m
        if m.any():
            um, qm = u[m], q[m]; a, A, B, L = s._fil(um); t = (qm-a)/L; r = _bridge(A, B, np.clip(t, 0, 1)); k = t > 1
            if k.any(): r[k] = s.over(um[k], s.rb(s.fold(um[k]))+(t[k]-1)*L[k])
            o[m] = r
        return o.reshape(*sh, 3)
    def at_top(s, x, z):
        """Chart (u, q) of points on the top."""
        x, z = np.atleast_1d(F(x)), np.atleast_1d(F(z)); i = np.argmin((s._tE[None, :, 0]-x[:, None])**2+(s._tE[None, :, 1]-z[:, None])**2, 1); u = s._tu[i]
        for _ in range(8):
            f = lambda u: s.E(u); e, n = f(u); r = np.stack([x-e[:, 0], z-e[:, 2]], -1); g = r[:, 0]*n[:, 1]-r[:, 1]*n[:, 0]; e2, n2 = f(u+1e-4); r2 = np.stack([x-e2[:, 0], z-e2[:, 2]], -1); g2 = r2[:, 0]*n2[:, 1]-r2[:, 1]*n2[:, 0]; u = u-np.clip(g/((g2-g)/1e-4), -.05, .05)
        e, n = s.E(u); b = -((x-e[:, 0])*n[:, 0]+(z-e[:, 2])*n[:, 1]); return np.stack([u, s.qb(u)+b-s.rb(s.fold(u))], -1)
    def at_side(s, z, y):
        """Chart (u, q) of the ring point seen from the side at (z, y)."""
        z, y = np.broadcast_arrays(np.atleast_1d(F(z)), np.atleast_1d(F(y))); u = s.M.at_z(z)
        for _ in range(12): p = s.ring(u, y)[:, 2]; d = (s.ring(u+1e-3, y)[:, 2]-p)/1e-3; u = u-np.clip((p-z)/np.where(np.abs(d) < .15, .15, d), -.08, .08)
        return np.stack([u, y], -1)
    def at_end(s, x, y, tail=False):
        """Chart (u, q) of the ring point seen from the front (or rear) at (x, y)."""
        x, y = np.broadcast_arrays(np.atleast_1d(F(x)), np.atleast_1d(F(y))); u = F([s.M.at_x(a, tail) for a in x])
        for _ in range(12): p = s.ring(u, y)[:, 0]; d = (s.ring(u+1e-3, y)[:, 0]-p)/1e-3; sg = -1 if tail else 1; d = sg*np.maximum(np.abs(d), .15); u = u-np.clip((p-x)/d, -.08, .08)
        return np.stack([u, y], -1)

class Cab(Surf):
    """The greenhouse: a ring of glass and pillars between a base line and a roof line, both given from above as control polygons with the SAME number of points
    (point i of one belongs to point i of the other: that is how pillars get their lean). Chart (u, q): u = metres round it, q = 0 at the base .. S at the roof line,
    q > S rolls over into the roof, q < wa*S sweeps out into the body (the fillet that makes a C-pillar flow into the hips).
      crown  how far panes and pillars bulge, over u     fa  share of the height where the lower fillet starts     fo  how far out on the body it ends
      ta, tb size of the roof fillet: share of the height, and metres into the roof"""
    def __init__(s, base, top, body, roof, S=.42, bulge=.02, fa=.02, fo=.01, ta=.1, tb=.06, sink=0.0, k=3):
        B, n = _ring(base, k); T, _ = _ring(top, k); t = np.linspace(-n/2, n/2, 6001); b, c = B(np.mod(t, n)), T(np.mod(t, n)); m = (b+c)/2; d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(m, axis=0), axis=1))]; d -= d[3000]; s.L = d[-1]; s.S = S
        s.B, s.T, s.t = Fast(CubicSpline(d, b)), Fast(CubicSpline(d, c)), CubicSpline(d, t); s.H, s.R = body, roof; s.top = Field(roof); e = (0, s.L); s.bulge, s.fa, s.fo, s.ta, s.tb, s.sink = (cf(v, e) for v in (bulge, fa, fo, ta, tb, sink)); s.ctl = lambda i: float(np.interp(i, t[3000:], d[3000:]))
    def fold(s, u): u = np.abs(F(u)); return s.L-np.abs(s.L-u)
    def wrap(s, u): return np.mod(F(u)+s.L, 2*s.L)-s.L
    def _n(s, C, u): d = C(s.wrap(u), 1); return unit(np.stack([d[..., 1], -d[..., 0]], -1))
    def base(s, u, o=0.0): b = s.B(s.wrap(u))+s._n(s.B, u)*np.broadcast_to(F(o), np.shape(u))[..., None]; return np.stack([b[..., 0], s.H(b[..., 0], b[..., 1])-(s.sink(s.fold(u)) if np.ndim(o) == 0 and o == 0 else 0), b[..., 1]], -1)
    def rim(s, u, o=0.0): b = s.T(s.wrap(u))-s._n(s.T, u)*np.broadcast_to(F(o), np.shape(u))[..., None]; return np.stack([b[..., 0], s.R(b[..., 0], b[..., 1]), b[..., 1]], -1)
    def wall(s, u, w):
        b, t = s.base(u), s.rim(u); d = t-b; h = s.B(s.wrap(u), 1)*.5+s.T(s.wrap(u), 1)*.5; n = unit(np.cross(d, np.stack([h[..., 0], np.zeros_like(h[..., 0]), h[..., 1]], -1))); return b+d*w[..., None]+n*(s.bulge(s.fold(u))*4*w*(1-w))[..., None]
    def _lo(s, u): f = s.fold(u); wa = s.fa(f); A = _ends(lambda c: s.base(u, -c), -s.fo(f)); B = _ends(lambda w: s.wall(u, w), wa); return wa, A, B, _blen(A, B)
    def _hi(s, u): f = s.fold(u); wa = 1-s.ta(f); A = _ends(lambda w: s.wall(u, w), wa); B = _ends(lambda c: s.rim(u, c), s.tb(f)); return wa, A, B, _blen(A, B)
    def q_lo(s, u): u = F(u); wa, A, B, L = s._lo(np.atleast_1d(u)); r = wa*s.S-L; return r if u.ndim else float(r[0])       # where the lower fillet lands on the body
    def q_hi(s, u): u = F(u); wa, A, B, L = s._hi(np.atleast_1d(u)); r = wa*s.S+L; return r if u.ndim else float(r[0])       # where the roof fillet lands on the roof
    def P(s, u, q):
        u, q = np.broadcast_arrays(F(u), F(q)); sh = u.shape; u, q = u.ravel(), q.ravel(); o = np.empty((len(u), 3)); f = s.fold(u); q0, q1 = s.fa(f)*s.S, (1-s.ta(f))*s.S; m = (q >= q0) & (q <= q1)
        if m.any(): o[m] = s.wall(u[m], q[m]/s.S)
        m = q < q0
        if m.any():
            um = u[m]; wa, A, B, L = s._lo(um); t = 1+(q[m]-q0[m])/L; r = _bridge(A, B, np.clip(t, 0, 1)); k = t < 0
            if k.any(): r[k] = s.base(um[k], s.fo(f[m][k])-t[k]*L[k])
            o[m] = r
        m = q > q1
        if m.any():
            um = u[m]; wa, A, B, L = s._hi(um); t = (q[m]-q1[m])/L; r = _bridge(A, B, np.clip(t, 0, 1)); k = t > 1
            if k.any(): r[k] = s.rim(um[k], s.tb(f[m][k])+(t[k]-1)*L[k])
            o[m] = r
        return o.reshape(*sh, 3)
def seek(S, P, ax, guess=None, box=None, n=(160, 60)):
    """Chart point of S that lies at the given picture position. ax: which two coordinates are given: 'zy' side view, 'xy' front view, 'xz' from above.
    box = (a0, a1, b0, b1): where in the chart to look."""
    ix = ['xyz'.index(c) for c in ax]; P = np.atleast_2d(F(P))
    if guess is None: a, b = np.meshgrid(np.linspace(box[0], box[1], n[0]), np.linspace(box[2], box[3], n[1]), indexing='ij'); a, b = a.ravel(), b.ravel(); Q = S.P(a, b)[:, ix]; i = np.argmin(((Q[None]-P[:, None])**2).sum(-1), 1); g = np.stack([a[i], b[i]], -1)
    else: g = np.atleast_2d(F(guess)).copy()
    for _ in range(12):
        r = S.P(g[:, 0], g[:, 1])[:, ix]-P; ja, jb = S.jac(g[:, 0], g[:, 1]); ja, jb = ja[:, ix], jb[:, ix]; de = ja[:, 0]*jb[:, 1]-ja[:, 1]*jb[:, 0]; de = np.where(np.abs(de) < 1e-3, np.copysign(1e-3, de), de)
        g = g-np.clip(np.stack([(r[:, 0]*jb[:, 1]-r[:, 1]*jb[:, 0])/de, (ja[:, 0]*r[:, 1]-ja[:, 1]*r[:, 0])/de], -1), -.06, .06)
    return g

# ------------------------------------------------------------------ features for Skin(feats=...)
def crease(y, turn, width=.16, r=.004, low=1.0):
    """A character line: at height y(u) the skin bends by turn(u) radians over a radius of about r; the change dies out within width metres.
    Let turn run to 0 and the line fades into the panel. low < 1 makes the hollow under the line weaker than the one above it."""
    def f(u, yy, x, z): s = yy-f.y(u); g = np.where(s < 0, low, 1.0); return -f.turn(u)*.5*soft(s, r)*g*bell(s/width)
    t = cf(turn); a, b = (min(turn)[0], max(turn)[0]) if isinstance(turn, (list, tuple)) else (-9, 99); f.y, f.turn, f.r, f.width = cf(y), (lambda u: np.where((F(u) < a) | (F(u) > b), 0, t(u))), r, width; return f
def arch_swell(z0, y0, R, out=.02, width=.16):
    """Wing swelling round a wheel arch: the metal leans outwards towards the opening."""
    def f(u, y, x, z): return out*step(1-(np.hypot(z-z0, y-y0)-R)/width)
    return f
def arch_lip(z0, y0, R, out=.004, band=.024, soft_=.010, down=None):
    """The narrow raised band that runs round a wheel arch on modern cars."""
    def f(u, y, x, z): d = np.hypot(z-z0, y-y0)-R; return out*step((band+soft_-d)/soft_)
    return f

def ridge(x, turn, width=.16, r=.006):
    """The same on a top (bonnet, roof, deck): a line at x(z) on both sides of the middle where the metal bends by turn(z)."""
    X, t = cf(x), cf(turn); a, b = (min(turn)[0], max(turn)[0]) if isinstance(turn, (list, tuple)) else (-9, 9)
    def f(xx, z): s = np.abs(xx)-X(z); return -np.where((z < a) | (z > b), 0, t(z))*.5*soft(s, r)*bell(s/width)
    f.x, f.turn, f.r, f.span = X, t, r, (a, b); return f

# ====================================================================== 3. lines on a chart
def arc(c, r, a0, a1, n=48): a = np.radians(np.linspace(a0, a1, n)); return np.stack([c[0]+r*np.cos(a), c[1]+r*np.sin(a)], -1)
def seg(a, b, n=24): return lerp(F(a)[None], F(b)[None], np.linspace(0, 1, n)[:, None])
def bend(pts, n=60, k=3):
    """Fair curve near a control polygon in any chart; starts and ends exactly on the first and last point."""
    p = F(pts); m = len(p); k = min(k, m-1); return BSpline(np.r_[[0.]*k, np.linspace(0, 1, m-k+1), [1.]*k], p, k)(np.linspace(0, 1, n))
def rounded(pts, r, n=9, closed=True):
    """Polygon with rounded corners. r: one radius, or one per corner. pts may also hold whole polylines (arrays), which are kept as they are."""
    p = F(pts); m = len(p); r = [r]*m if np.isscalar(r) else r; o = []
    for i in range(m):
        if not closed and i in (0, m-1) or r[i] <= 0: o.append(p[i][None]); continue
        a, b = p[i-1]-p[i], p[(i+1) % m]-p[i]; la, lb = np.linalg.norm(a), np.linalg.norm(b); a, b = a/la, b/lb; th = np.arccos(np.clip(a@b, -1, 1)); d = min(r[i]/np.tan(th/2), .48*la, .48*lb); A, B = p[i]+a*d, p[i]+b*d; t = np.linspace(0, 1, n)[:, None]; w = np.sin(th/2)
        o.append(((1-t)**2*A+2*w*t*(1-t)*p[i]+t*t*B)/((1-t)**2+2*w*t*(1-t)+t*t))      # a true arc, as a rational quadratic
    return np.concatenate(o)
def cut_at(A, B):
    """Where two polylines cross: (point, position on A, position on B)."""
    a, d = A[:-1, None], (A[1:]-A[:-1])[:, None]; b, e = B[None, :-1], (B[1:]-B[:-1])[None]; de = d[..., 0]*e[..., 1]-d[..., 1]*e[..., 0]; r = b-a
    with np.errstate(all='ignore'): t = (r[..., 0]*e[..., 1]-r[..., 1]*e[..., 0])/de; s = (r[..., 0]*d[..., 1]-r[..., 1]*d[..., 0])/de
    ok = np.argwhere((t >= -1e-9) & (t <= 1+1e-9) & (s >= -1e-9) & (s <= 1+1e-9))
    if not len(ok): raise ValueError('lines do not cross: %s..%s and %s..%s' % (A[0].round(3), A[-1].round(3), B[0].round(3), B[-1].round(3)))
    i, j = ok[0]; return A[i]+(A[i+1]-A[i])*t[i, j], i+t[i, j], j+s[i, j]
def part_of(A, s0, s1):
    """Piece of a polyline between two positions (as given by cut_at); backwards if s0 > s1."""
    if s0 > s1: return part_of(A, s1, s0)[::-1]
    at = lambda s: lerp(A[min(int(s), len(A)-2)], A[min(int(s), len(A)-2)+1], s-min(int(s), len(A)-2)); k = [i for i in range(len(A)) if s0+1e-6 < i < s1-1e-6]; return np.concatenate([at(s0)[None], A[k], at(s1)[None]]) if k else np.stack([at(s0), at(s1)])
def crossings(A, B):
    """All places where two polylines cross: [(point, position on A, position on B)] in the order of A."""
    a, d = A[:-1, None], (A[1:]-A[:-1])[:, None]; b, e = B[None, :-1], (B[1:]-B[:-1])[None]; de = d[..., 0]*e[..., 1]-d[..., 1]*e[..., 0]; r = b-a
    with np.errstate(all='ignore'): t = (r[..., 0]*e[..., 1]-r[..., 1]*e[..., 0])/de; s = (r[..., 0]*d[..., 1]-r[..., 1]*d[..., 0])/de
    return sorted([(A[i]+(A[i+1]-A[i])*t[i, j], i+t[i, j], j+s[i, j]) for i, j in np.argwhere((t >= -1e-9) & (t <= 1+1e-9) & (s >= -1e-9) & (s <= 1+1e-9))], key=lambda x: x[1])
def between(lines):
    """Closed outline from lines that cross one another in turn: [(line, kind), ...]. Each is cut where it meets the one before and the one after.
    If two lines cross more than once, the walk goes on to the next crossing AHEAD on the line it is on (so give lines in the direction of the walk when that matters)."""
    n = len(lines); L = [F(l[0]) for l in lines]; X = []; e = None
    for i in range(n):
        c = crossings(L[i], L[(i+1) % n])
        if not c: raise ValueError('outline: line %d (%s..%s) does not cross the next one (%s..%s)' % (i, L[i][0].round(3), L[i][-1].round(3), L[(i+1) % n][0].round(3), L[(i+1) % n][-1].round(3)))
        if e is not None and len(c) > 1: f = [x for x in c if x[1] > e+1e-3] or [x for x in c if x[1] < e-1e-3][::-1] or c; c = f
        X.append(c[0]); e = c[0][2]
    return [(part_of(L[i], X[i-1][2], X[i][1]), lines[i][1]) for i in range(n)]
def thin(p, h=.055, ang=14, lock=None):
    """Sample a dense polyline: at most h metres and ang degrees per step; corners are kept. Ends stay exactly where they are."""
    h, ang = h*Q['h'], ang*Q['ang']; p = F(p); k = np.r_[True, np.linalg.norm(np.diff(p, axis=0), axis=1) > 1e-7]; p = p[k]
    if len(p) < 3: 
        L = np.linalg.norm(p[-1]-p[0]); n = max(1, math.ceil(L/h-.05)); return seg(p[0], p[-1], n+1)
    d = np.diff(p, axis=0); l = np.linalg.norm(d, axis=1); a = np.unwrap(np.arctan2(d[:, 1], d[:, 0])); turn = np.abs(np.diff(a)); hard = [0]+[i+1 for i in range(len(turn)) if turn[i] > np.radians(24 if not Q['lo'] else 40)]+[len(p)-1]; out = [p[:1]]
    for i, j in zip(hard, hard[1:]):
        q = p[i:j+1]; li = l[i:j]; tu = np.r_[0, turn[i:j-1]] if j-i > 1 else np.zeros(1); cost = li/h+np.r_[tu]/np.radians(ang) if len(tu) == len(li) else li/h; cost = np.maximum(li/h, np.convolve(tu, [.25, .5, .25], 'same')[:len(li)]/np.radians(ang)); c = np.r_[0, np.cumsum(cost)]; n = max(1, math.ceil(c[-1]-.08)); t = np.linspace(0, c[-1], n+1)[1:]; out.append(np.stack([np.interp(t, c, q[:, 0]), np.interp(t, c, q[:, 1])], -1)); out[-1][-1] = q[-1]
    return np.concatenate(out)

# ====================================================================== 4. meshing a trimmed piece of a chart
def area(p): x, y = p[:, 0], p[:, 1]; return .5*float(np.sum(x*np.roll(y, -1)-np.roll(x, -1)*y))
def inside(P, loops):
    P = np.atleast_2d(P); c = np.zeros(len(P), bool)
    for L in loops:
        a, b = L, np.roll(L, -1, 0)
        for i in range(0, len(P), 4000):
            p = P[i:i+4000, None]; s = (a[None, :, 1] > p[..., 1]) != (b[None, :, 1] > p[..., 1])
            with np.errstate(all='ignore'): x = (b[:, 0]-a[:, 0])[None]*(p[..., 1]-a[None, :, 1])/(b[:, 1]-a[:, 1])[None]+a[None, :, 0]
            c[i:i+4000] ^= (np.sum(s & (p[..., 0] < x), 1) % 2).astype(bool)
    return c
def dist(P, segs):
    """Distance from points to a set of segments [(n,2),(n,2)]."""
    if not len(segs[0]) or not len(P): return np.full(len(P), 9.0)
    a, d = segs[0], segs[1]-segs[0]; l = np.maximum((d**2).sum(1), 1e-14); o = np.empty(len(P))
    for i in range(0, len(P), 2000): r = P[i:i+2000, None]-a[None]; t = np.clip((r*d[None]).sum(-1)/l, 0, 1); o[i:i+2000] = np.sqrt(((r-d[None]*t[..., None])**2).sum(-1)).min(1)
    return o
def grow(p, d):
    """Move every edge of a closed outline outwards (to the right of its direction for d > 0) by its own distance."""
    n = len(p); d = np.broadcast_to(F(d), (n,)); e = unit(np.roll(p, -1, 0)-p); nr = np.stack([e[:, 1], -e[:, 0]], -1); n0, n1 = np.roll(nr, 1, 0), nr; d0, d1 = np.roll(d, 1), d; c = n0[:, 0]*n1[:, 1]-n0[:, 1]*n1[:, 0]; o = np.empty_like(p); lim = np.abs(c) < .05
    m = unit(n0+n1); o[lim] = (p+m*((d0+d1)/2)[:, None])[lim]; k = ~lim; a = ((n1[:, 1]*d0-n0[:, 1]*d1)/np.where(k, c, 1)); b = ((n0[:, 0]*d1-n1[:, 0]*d0)/np.where(k, c, 1)); o[k] = (p+np.stack([a, b], -1))[k]; r = o-p; l = np.linalg.norm(r, axis=1); mx = 3*np.maximum(np.abs(d0), np.abs(d1))+1e-9; s = np.minimum(1, mx/np.maximum(l, 1e-12)); return p+r*s[:, None]

KINDS = dict(      # how a panel ends. off: half the gap, r: radius of the edge, steps: of the rounding, deep: how far it turns in, st: colour of the turned-in part (None = panel's own)
    gap=dict(off=.0020, r=.0030, steps=0, deep=.012, st='dark'), seam=dict(off=0, r=0, steps=0, deep=0), mid=dict(off=0, r=0, steps=0, deep=0), free=dict(off=0, r=.003, steps=0, deep=.012, st='dark'),
    arch=dict(off=0, r=.007, steps=1, deep=.026, st=None), hole=dict(off=0, r=.004, steps=0, deep=.014, st=None), flat=dict(off=0, r=0, steps=0, deep=0), sill=dict(off=0, r=.006, steps=0, deep=.02, st='dark'))

class Loop:
    """Closed outline of a panel: pieces [(polyline, kind), ...] in chart coordinates. hole=True for an opening."""
    def __init__(s, pieces, hole=False, h=.065, ang=14, lo=False):
        P, K = [], []; lo = lo or Q['lo']
        for p, k in pieces:
            p = F(p); q = p if k == 'seam*' else thin(p, min(h, .052) if k == 'arch' else h, ang*(.62 if k == 'arch' and Q['lo'] else 1)); k = 'seam' if k == 'seam*' else k; P.append(q[:-1]); K += [k]*(len(q)-1)
        p = np.concatenate(P); keep = np.linalg.norm(np.roll(p, -1, 0)-p, axis=1) > 1e-6; p = p[keep]; K = [k for k, a in zip(K, keep) if a]
        if (area(p) > 0) == hole: p = np.roll(p[::-1], 0, 0); K = (K[::-1][1:]+K[::-1][:1])
        s.nom = p; s.kind = K; off = F([0 if lo else KINDS[k]['off'] for k in K]); r = F([0 if lo else KINDS[k]['r'] for k in K]); s.out = grow(p, -off); s.p = grow(p, -off-r)      # out: where the gap begins, p: where the flat of the panel ends
        s.hole = hole
    def insert(s, items):
        """items [(edge, t, point)]: new corners where a feature line meets the outline."""
        for e, t, q in sorted(items, key=lambda i: (i[0], i[1]), reverse=True):
            j = (e+1) % len(s.p); a = lerp(s.out[e], s.out[j], t); b = lerp(s.nom[e], s.nom[j], t); s.p = np.insert(s.p, e+1, q, 0); s.out = np.insert(s.out, e+1, a, 0); s.nom = np.insert(s.nom, e+1, b, 0); s.kind.insert(e+1, s.kind[e])
def clip(P, line, side):
    """Half of a closed outline on one side of a straight cut (side 1: before it in the direction of the first axis, -1: after it)."""
    P = F(P); a, d = line[0], unit(line[-1]-line[0]); n = F([d[1], -d[0]])*side; h = (P-a)@n; o = []      # n points away from what stays
    for i in range(len(P)):
        j = (i+1) % len(P)
        if h[i] <= 0: o.append(P[i])
        if h[i]*h[j] < 0: o.append(P[i]+(P[j]-P[i])*h[i]/(h[i]-h[j]))
    return F(o)
def closed(pts, kind='hole', hole=True, **k): p = F(pts); return Loop([(np.concatenate([p, p[:1]]), kind)], hole=hole, **k)

def weave(loops, lattice, spacing, lines=(), keep=.42, band=0.0):
    """Triangles for the region inside loops. lattice: loose inner points (n,2) with their spacing; lines: feature lines, as ordered points that must be edges of the mesh.
    Returns chart points, triangles, and for every loop the numbers of its corners."""
    polys = [l.p for l in loops]; runs = []; ins = [[] for _ in loops]
    for ln in lines:
        ln = F(ln)
        if len(ln) < 2: continue
        ok = inside(ln, polys); lh = np.median(np.linalg.norm(np.diff(ln, axis=0), axis=1)); dd = dist(ln, (np.concatenate(polys), np.concatenate([np.roll(p, -1, 0) for p in polys]))); run = []; ok &= dd > .0025
        def cross(a, b):      # nearest crossing of a->b (a inside) with an outline
            best = None
            for li, p in enumerate(polys):
                q = np.roll(p, -1, 0); d, e = b-a, q-p; de = d[0]*e[:, 1]-d[1]*e[:, 0]; r = p-a
                with np.errstate(all='ignore'): t = (r[:, 0]*e[:, 1]-r[:, 1]*e[:, 0])/de; s = (r[:, 0]*d[1]-r[:, 1]*d[0])/de
                for i in np.where((t > 1e-9) & (t <= 1) & (s >= 0) & (s <= 1))[0]:
                    if best is None or t[i] < best[0]: best = (t[i], li, i, s[i])
            if best is None: return None
            t, li, i, s = best; pt = a+(b-a)*t; k = 'seam' == loops[li].kind[i]; j = (i+1) % len(polys[li]); q = polys[li]
            for v in (i, j):
                if np.linalg.norm(q[v]-pt) < .004: return ('v', li, v)
            return None if k else ('n', li, i, s, pt)
        for i in range(len(ln)):
            if ok[i]:
                if not run and i > 0 and not ok[i-1]: c = cross(ln[i], ln[i-1]); run = [c] if c else []
                if dd[i] > .3*lh or not (i == 0 or i == len(ln)-1 or not ok[i-1] or not ok[(i+1) % len(ln)]) or not run: run.append(ln[i])
                if i+1 < len(ln) and not ok[i+1]:
                    c = cross(ln[i], ln[i+1]); run += [c] if c else []; runs.append(run); run = []
            elif run: runs.append(run); run = []
        if run: runs.append(run)
    at = {}
    for li in range(len(loops)): new = [r for run in runs for r in run if isinstance(r, tuple) and r[0] == 'n' and r[1] == li]; loops[li].insert([(r[2], r[3], r[4]) for r in new])
    pts = [l.p for l in loops]; base = np.cumsum([0]+[len(p) for p in pts]); C = list(np.concatenate(pts)); allv = np.concatenate(pts); edges = [(base[i]+j, base[i]+(j+1) % len(p)) for i, p in enumerate(pts) for j in range(len(p))]
    for run in runs:
        ids = []
        for r in run:
            if isinstance(r, tuple): q = r[4] if r[0] == 'n' else polys[r[1]][r[2]]; ids.append(int(np.argmin(((allv-q)**2).sum(1))))
            else: C.append(r); ids.append(len(C)-1)
        edges += [(a, b) for a, b in zip(ids, ids[1:]) if a != b]
    now = np.array(C); segs = (now[[e[0] for e in edges]], now[[e[1] for e in edges]])
    rg = []
    if band:      # a first row of corners parallel to the outline: even triangles along every edge
        for l, p in zip(loops, pts):
            q = grow(p, -band); nx = np.roll(p, -1, 0)-p; ok = inside(q, pts) & (dist(q, segs) > band*.80); ok &= np.maximum(np.linalg.norm(nx, axis=1), np.linalg.norm(np.roll(nx, 1, 0), axis=1)) > band*.5
            for i in np.where(ok)[0]:
                if not rg or min(np.linalg.norm(q[i]-r) for r in rg[-60:]) > band*.62: rg.append(q[i])
        rg = np.array(rg)
    if len(lattice):
        lattice = F(lattice); sp = np.broadcast_to(F(spacing), (len(lattice),)); g = inside(lattice, pts); lat, sp = lattice[g], sp[g]; lat = lat[(dist(lat, segs) > keep*sp) & ((dist(lat, (rg, rg+1e-6)) > .70*sp) if len(rg) else True)]; now = np.concatenate([now]+([rg] if len(rg) else [])+[lat])
    vo, _, fo, ov, _, _ = delaunay_2d_cdt([V(p) for p in now.tolist()], edges, [], 0, 1e-7, True); U = np.array([tuple(v) for v in vo]); T = np.array([list(f) for f in fo]); new = np.full(len(now), -1)
    for i, o in enumerate(ov):
        for j in o:
            new[j] = i
        if o: U[i] = now[o[0]]
    T = T[inside(U[T].mean(1), pts)]; weave.held = np.array([(new[a], new[b]) for a, b in edges]).reshape(-1, 2); return U, T, [new[base[i]:base[i+1]] for i in range(len(pts))]

def settle(S, U, T, cls=None, passes=10, held=None):
    """Turns inner edges of a mesh so that the light runs true: of the two ways to split four corners, take the one whose blended normals lie closer to the exact normals of the surface.
    cls: a class per triangle; an edge between two classes stays (borders of an inlay), and so do the edges in held (feature lines)."""
    hold = np.unique(np.sort(held, 1)@[1 << 20, 1]) if held is not None and len(held) else np.zeros(0, int)
    P, N = S.P(U[:, 0], U[:, 1]), S.N(U[:, 0], U[:, 1]); T = T.copy(); cls = np.zeros(len(T), int) if cls is None else cls; a2 = lambda a, b, c: (U[b, 0]-U[a, 0])*(U[c, 1]-U[a, 1])-(U[b, 1]-U[a, 1])*(U[c, 0]-U[a, 0]); T[a2(*T.T) < 0] = T[a2(*T.T) < 0][:, [0, 2, 1]]
    def slim(a, b, c):      # smallest sine of a triangle in space
        x, y, z = P[b]-P[a], P[c]-P[b], P[a]-P[c]; l = np.stack([np.linalg.norm(v, axis=1) for v in (x, y, z)]); ar = np.linalg.norm(np.cross(x, z), axis=1); return ar*np.minimum(np.minimum(l[0], l[1]), l[2])/np.maximum(l[0]*l[1]*l[2], 1e-15)
    face = lambda a, b, c: dot(unit(np.cross(P[b]-P[a], P[c]-P[a])), unit(N[a]+N[b]+N[c])); sg = np.sign(np.median(face(*T.T))) if len(T) else 1; lie = lambda a, b, c: sg*face(a, b, c)      # how flat a triangle lies on the surface: thin ones along a crease round a corner would stand up or turn over
    def err(p, q, r, s_):      # diagonal p-q, the other corners r and s_
        o = 0
        for k in ((p, q), (p, q, r), (p, q, s_)): c = sum(U[i] for i in k)/len(k); n = unit(sum(N[i] for i in k)); o = o+((n-S.N(c[:, 0], c[:, 1]))**2).sum(1)*(1.5 if len(k) == 2 else 1)
        return o
    for _ in range(passes):
        m = len(T); e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); o = np.concatenate([T[:, 2], T[:, 0], T[:, 1]]); t = np.tile(np.arange(m), 3); k = np.sort(e, 1); i = np.lexsort((k[:, 1], k[:, 0])); same = np.where((k[i[:-1]] == k[i[1:]]).all(1))[0]; i0, i1 = i[same], i[same+1]
        a, b, c, d, t0, t1 = e[i0, 0], e[i0, 1], o[i0], o[i1], t[i0], t[i1]; ok = (cls[t0] == cls[t1]) & ~np.isin(k[i0]@[1 << 20, 1], hold) & (a2(c, a, d) > 1e-9) & (a2(d, b, c) > 1e-9); a, b, c, d, t0, t1 = (x[ok] for x in (a, b, c, d, t0, t1))
        if not len(a): break
        q0, q1 = np.minimum(slim(a, b, c), slim(a, b, d)), np.minimum(slim(c, a, d), slim(d, b, c)); e0 = err(a, b, c, d); g = e0-err(c, d, a, b); g = np.where(g > .35*e0, g, 0); g = np.where((q1 > .22) | (q1 > q0), g, -1)+np.where(q0 < .12, 1e-3*(q1-q0), 0); f0, f1 = np.minimum(lie(a, b, c), lie(b, a, d)), np.minimum(lie(c, a, d), lie(d, b, c)); g = np.where((f0 < .75) & (f1 > f0+.03), 1+f1-f0, np.where((f1 < .80) & (f1 < f0), -1, g)); w = np.where(g > 1e-6)[0]; w = w[np.argsort(-g[w])]; used = np.zeros(m, bool); n = 0
        for j in w:
            if used[t0[j]] or used[t1[j]]: continue
            used[t0[j]] = used[t1[j]] = True; T[t0[j]] = (c[j], a[j], d[j]); T[t1[j]] = (d[j], b[j], c[j]); n += 1
        if n < 2: break
    return T
def bent(S, U, T):
    """How wrong the blended normal is, per triangle (radians, worst of the middle and the three edge middles), and where on the chart a new corner helps: the middle of the worse of the two shorter sides, so that new corners line up with the rows."""
    N = S.N(U[:, 0], U[:, 1]); o = []; q = []
    for k in ((0, 1, 2), (0, 1), (1, 2), (2, 0)): c = sum(U[T[:, i]] for i in k)/len(k); o.append(np.linalg.norm(unit(sum(N[T[:, i]] for i in k))-S.N(c[:, 0], c[:, 1]), axis=1)); q.append(c)
    o, q = np.stack(o), np.stack(q); P = S.P(U[:, 0], U[:, 1]); l = np.stack([np.linalg.norm(P[T[:, i]]-P[T[:, j]], axis=1) for i, j in ((0, 1), (1, 2), (2, 0))]); e = np.where(l >= l.max(0)-1e-9, -1, o[1:]); return o.max(0), q[1+e.argmax(0), np.arange(len(T))]
def lattice(us, rows):
    """Loose inner points: us = values along, rows = functions of u (or numbers) across, in order. Returns points and the local spacing."""
    us = F(us); R = np.stack([np.broadcast_to(r(us) if callable(r) else F(r), us.shape) for r in rows]); P = np.stack([np.broadcast_to(us, R.shape)+np.arange(len(R))[:, None]*3e-5, R], -1).reshape(-1, 2); du = np.gradient(us) if len(us) > 1 else np.r_[.06]; dv = np.abs(np.gradient(R, axis=0)) if len(R) > 1 else np.full(R.shape, .06); return P, np.minimum(np.broadcast_to(du, R.shape), dv).ravel()
def even(a, b, h):
    """Mesh steps of about h metres (more for the far version) from a to b."""
    n = max(1, round(abs(b-a)/(h*Q['h']))); return np.linspace(a, b, n+1)

# ====================================================================== 5. the car: collects triangles, mirrors them, writes them
PAINTS = Style('#ffffff', PAINT, .9); PAINT2S = Style('#ffffff', PAINT2, .9); DARK = Style('#0b0b0d', MATTE, .25); BLACK = Style('#050506', MATTE, .1); GLOSSB = Style('#060607', MATTE, .88); SATIN = Style('#101113', MATTE, .55); PLASTIC = Style('#17181a', MATTE, .32)
CARB = Style('#15161a', CARBON_K, .9); GRILL = Style('#0c0c0e', GRILLE_K, .5, 12/255); LENSS = Style('#ffffff', LENS_K, 1.0); GLASSS = Style('#1a1f24', GLASS, 1.0); SEAL = Style('#0a0a0b', MATTE, .18)
CHROME = Style('#e9ebee', METAL, .95); STEEL = Style('#8d9094', METAL, .72); IRON = Style('#3a3b3e', METAL, .45); ALU = Style('#b9bcc0', METAL, .62)
LED = Style('#eef4ff', HEAD, .8, .8); REDL = Style('#ff1a16', TAIL, .7, .5); AMBERL = Style('#ff9a20', TAIL, .5, .25)
CLOTH = Style('#17181b', CABIN_K, .15); LEATHER = Style('#1d1e22', CABIN_K, .42); TAN = Style('#8c5230', CABIN_K, .42); TRIM = Style('#26272b', CABIN_K, .3)
def tint(st, col=None, **k):
    s = Style('#%02x%02x%02x' % tuple(int(c) for c in (st.col if col is None else rgb(col))), st.kind, st.gloss, st.glow, st.smooth)
    for a, b in k.items(): setattr(s, a, b)
    return s

class Car:
    """Collects the RIGHT half (x >= 0) with tri/panel/..., both halves through .m (a wl.Mesh; use `for s in c.both(...)` to mirror)."""
    def __init__(c, name, lo=False, **k):
        mid = k.pop('mid', False); quality(lo, mid); c.name = name; c.lo = lo; c.hi = not lo; c.mid = mid and not lo; c.small = mid; c.fine = k.pop("fine", 0); c.m = Mesh(name); c.piv = {}; c.meta = {}; c.k = k; c.bag = []; c.stat = {}
        for a, b in k.items(): setattr(c, a, b)
        c.tx = c.track/2
    # -- triangles as arrays
    def tri(c, P, N, st, part, mirror=True, col=None):
        """P, N: (n, 3, 3). The winding follows the normals. col: (n, 3, 3) own colour per corner, 0..255 (paint is multiplied by it)."""
        P, N = F(P), F(N); col = None if col is None else F(col).copy()
        if not len(P): return
        g = np.cross(P[:, 1]-P[:, 0], P[:, 2]-P[:, 0]); ok = np.linalg.norm(g, axis=1) > 2e-9; P, N, g = P[ok], N[ok], g[ok]; f = dot(g, N.sum(1)) < 0; P, N = P.copy(), N.copy(); P[f] = P[f][:, [0, 2, 1]]; N[f] = N[f][:, [0, 2, 1]]
        if col is not None: col = col[ok]; col[f] = col[f][:, [0, 2, 1]]
        part = PI[part] if isinstance(part, str) else part; c.bag.append((P, N, st, part, mirror, col)); c.inn = getattr(c, 'inn', [])+[getattr(c, 'hidden', False)]; c.stat[PARTS[part]] = c.stat.get(PARTS[part], 0)+len(P)*(2 if mirror is True else 1); f = sys._getframe(1); w = []
        while f and len(w) < 3:
            if f.f_code.co_name not in ('strip', 'tri', '<listcomp>', '<genexpr>', '_grid', '_cap', '_turn', 'sheet', 'band', '<lambda>'): w.append(f.f_code.co_name)
            f = f.f_back
        c.who = getattr(c, 'who', {}); w = ' < '.join(w); c.tags = getattr(c, 'tags', [])+[w]; c.who[w] = c.who.get(w, 0)+len(P)*(2 if mirror is True else 1)
    def strip(c, A, B, NA, NB, st, part, mirror=True, close=False, mask=None, ca=None, cb=None):
        """Band of quads between two rows of points (n, 3) with their normals. NA may also be (n, 2, 3): own normals for the left and right end of every quad."""
        A, B, NA, NB = F(A), F(B), F(NA), F(NB); n = len(A); i = np.arange(n if close else n-1)
        if mask is not None: i = i[F(mask)[:len(i)].astype(bool)]
        j = (i+1) % n; na, nb = (NA[i], NA[j]) if NA.ndim == 2 else (NA[i, 0], NA[i, 1]); ma, mb = (NB[i], NB[j]) if NB.ndim == 2 else (NB[i, 0], NB[i, 1])
        P = np.concatenate([np.stack([A[i], A[j], B[j]], 1), np.stack([A[i], B[j], B[i]], 1)]); N = np.concatenate([np.stack([na, nb, mb], 1), np.stack([na, mb, ma], 1)]); C = None if ca is None else np.concatenate([np.broadcast_to(F([ca, ca, cb]), (len(i), 3, 3)), np.broadcast_to(F([ca, cb, cb]), (len(i), 3, 3))]); c.tri(P, N, st, part, mirror, C)
    def sheet(c, S, U, T, st, part, mirror=True, flip=False, shift=None):
        P, N = S.P(U[:, 0], U[:, 1]), S.N(U[:, 0], U[:, 1]); P = P if shift is None else P+shift; c.tri(P[T], (-N if flip else N)[T], st, part, mirror)
    def rim(c, S, loop, st, part, mirror=True, deep=None, dirv=None):
        """Rounded edge and turned-in flange along an outline. The paint darkens on its way into the gap."""
        p = loop.p; n = len(p); P0, N0 = S.P(p[:, 0], p[:, 1]), S.N(p[:, 0], p[:, 1]); o = grow(p, .002); Oq = S.P(o[:, 0], o[:, 1])-P0; Oq = unit(Oq-N0*dot(Oq, N0)[:, None]); PE = S.P(loop.out[:, 0], loop.out[:, 1])
        j = (np.arange(n)+1) % n; e = unit(P0[j]-P0); Oe = np.cross(e, unit(N0+N0[j])); Oe *= np.sign(dot(Oe, Oq+Oq[j]))[:, None]; Oe = unit(Oe); pr = np.roll(Oe, 1, 0); same = dot(pr, Oe) > math.cos(math.radians(38)); O0 = np.where(same[:, None], Oq, Oe); O1 = np.where(same[j][:, None], Oq[j], Oe); OO = np.stack([O0, O1], 1)
        for k in sorted(set(loop.kind)):
            K = KINDS[k]; mask = np.array([a == k for a in loop.kind]); d = K['deep'] if deep is None else deep
            if K['deep'] == 0 and K['r'] == 0: continue
            pa = P0; r = K['r']; NN = np.stack([N0, N0[j]], 1); na = NN
            for s in range(1, K['steps']+1):
                th = math.pi/2*s/K['steps']; pb = P0+(PE-P0)*math.sin(th)-N0*r*(1-math.cos(th)); nb = NN*math.cos(th)+OO*math.sin(th); c.strip(pa, pb, na, nb, st, part, mirror, True, mask); pa, na = pb, nb
            back = -N0 if dirv is None else np.broadcast_to(F(dirv), N0.shape); end = PE if K['steps'] == 0 else pa; top = np.array(st.col); c.strip(pa, end+back*d, na if K['steps'] == 0 else OO, OO, st, part, mirror, True, mask, top, top*(.30 if d > .04 else .05 if K['st'] == 'dark' else .35))
        return P0, PE, N0, OO
    def panel(c, S, loops, st, part, us, rows, lines=(), keep=.42, mirror=True, back=None, thick=.02, edge=True, band=0.0, inlay=(), fine=None, lap=0.0, card=()):
        """A trimmed piece of surface S with turned-in edges. loops: Loop objects, the outside first. us, rows: see lattice. back: style of an inner skin `thick` metres inside.
        lap: how far the inner skin reaches past the edge (doors: .008, so that no light comes through the shut line). inlay: [(closed chart outline, style), ...]: areas in another colour (vinyl, black panels) cut into the same mesh, so nothing is stacked and damage moves all of it.
        card: the same for the inner skin (door panels in two colours)."""
        loops = loops if isinstance(loops, (list, tuple)) else [loops]; L, sp = lattice(us, rows); lines = list(lines)
        for o, _ in inlay: o = F(o); lines += [thin(np.concatenate([o, o[:1]]), .09, 14)]
        def go(L, sp): q = [copy.deepcopy(l) for l in loops]; return (*weave(q, L, sp, lines, keep, band if c.hi else 0)[:2], q)      # weave.held: the edges that must stay
        fine = getattr(c, 'fine', 0) if fine is None else fine
        if c.hi and fine:      # the outline first: a corner more where the light turns quickly along it
            loops = [copy.deepcopy(l) for l in loops]
            for l in loops:
                for _ in range(2):
                    p = l.p; j = np.roll(np.arange(len(p)), -1); m = (p+p[j])/2; N = S.N(*p.T); P = S.P(*p.T); e = np.linalg.norm(unit(N+N[j])-S.N(*m.T), axis=1); d = np.linalg.norm(P-P[j], axis=1)
                    l.insert([(i, .5, m[i]) for i in np.where((e > fine*.8) & (d > .030))[0] if l.kind[i] != 'seam'])
        U, T, q = go(L, sp)
        if c.hi and fine:      # more corners where the light would break, and only there
            L, sp = F(L), np.array(np.broadcast_to(F(sp), (len(L),)), float)
            for _ in range(3):
                e, mid = bent(S, U, T); P = S.P(*U.T); l = np.max([np.linalg.norm(P[T[:, i]]-P[T[:, (i+1) % 3]], axis=1) for i in range(3)], 0); k = np.where((e > fine) & (l > .034))[0]; k = k[np.argsort(-e[k])]; new = []
                for i in k:
                    if all(np.hypot(*(mid[i]-r)) > max(.016, .30*l[i]) for r in new): new.append(mid[i])
                if not new: break
                L = np.concatenate([L, F(new)]); sp = np.r_[sp, np.full(len(new), .042)]; U, T, q = go(L, sp)
        loops = q; cl = np.zeros(len(T), int)
        for i, (o, _) in enumerate(inlay): cl[inside(U[T].mean(1), [F(o)])] = i+1
        T = settle(S, U, T, cl, held=weave.held) if c.hi else T; c.log = getattr(c, 'log', [])+[(c.name, part, len(T), *np.round(1e3*np.percentile(bent(S, U, T)[0], [50, 90, 99]), 1))]
        for i in range(len(inlay)+1): c.sheet(S, U, T[cl == i], inlay[i-1][1] if i else st, part, mirror)
        if edge and c.hi:
            for l in loops: c.rim(S, l, st, part, mirror, deep=thick-.002 if lap and not l.hole else None)      # a door is closed all round between its two skins
        if back is not None and c.hi:
            B = [(lambda q: Loop([(np.concatenate([q, q[:1]]), 'flat')], l.hole, *((.09/Q['h'], 14/Q['ang']) if lap else (.16, 40))))(grow(l.p, np.array([.025 if a == 'seam' else 0 if l.hole else lap for a in l.kind]))) for l in (loops[:1] if lap else loops)]; L, sp = lattice(us[::3], rows[::3]); U2, T2, _ = weave(B, L, sp, [thin(np.concatenate([F(o), F(o)[:1]]), .12, 24) for o, _ in card]); k2 = np.zeros(len(T2), int); was = getattr(c, 'hidden', False); c.hidden = True if lap else was      # a door is seen from inside when it hangs open: shaded without the car behind it
            for i, (o, _) in enumerate(card): k2[inside(U2[T2].mean(1), [F(o)])] = i+1
            for i in range(len(card)+1): c.sheet(Off(S, -thick), U2, T2[k2 == i], card[i-1][1] if i else back, part, mirror, True)
            c.hidden = was
        return U, T
    def floor(c, S, loop, d, st, part, h=.05, mirror=True, dirv=None, glow=None):
        """Bottom of a recess: the shape of the outline again, d metres in."""
        p = loop.out if loop.hole else loop.p; l = Loop([(np.concatenate([p, p[:1]]), 'flat')], False, h, 25); a, b = l.p.min(0), l.p.max(0); L, sp = lattice(even(a[0], b[0], h), even(a[1], b[1], h)); U, T, _ = weave([l], L, sp); P, N = S.P(U[:, 0], U[:, 1]), S.N(U[:, 0], U[:, 1]); P = P+(-N if dirv is None else F(dirv))*d; c.tri(P[T], N[T], st, part, mirror)
    def recess(c, S, loop, d0, d1, wall, floor, part, dirv=None, h=.09, mirror=True, tilt=0.0, far=.011):
        """Walls and floor behind an opening. loop: the opening as a filled outline (kind 'seam' = no wall there, e.g. on the middle line). d0..d1: depth of the walls.
        dirv: fixed direction inwards (default: against the normal). tilt: the floor outline shrinks by this much."""
        if c.lo: return c.floor(S, loop, -far, floor or wall, part, .06, mirror)      # far away the coarse skin cuts corners: the dark patch stands clear of it, lamps stand clear of the patch
        p = loop.p; n = len(p); P, N = S.P(*p.T), S.N(*p.T); D = -N if dirv is None else np.broadcast_to(F(dirv), N.shape); o = grow(p, .002); O = S.P(*o.T)-P; O = unit(O-D*dot(O, D)[:, None]); mask = np.array([k not in ('seam', 'mid') for k in loop.kind]); j = (np.arange(n)+1) % n
        A, B = P+D*(d0 if dirv is None else min(d0, .002)), P+D*d1-O*tilt; e = np.cross(B[j]-A, B-A[j]); e = unit(e*np.sign(dot(e, -(O+O[j])))[:, None]); pr = np.roll(e, 1, 0); same = dot(pr, e) > .8; av = unit(pr+e); n0 = np.where(same[:, None], av, e); n1 = np.where(same[j][:, None], av[j], e); c.strip(A, B, np.stack([n0, n1], 1), np.stack([n0, n1], 1), wall, part, mirror, True, mask)
        if floor is not None: a, b = p.min(0), p.max(0); L, sp = lattice(even(a[0], b[0], h), even(a[1], b[1], h)); U, T, _ = weave([loop], L, sp); Q, M = S.P(*U.T), S.N(*U.T); Q = Q+(-M if dirv is None else F(dirv))*d1; M = M if dirv is None else np.broadcast_to(-unit(dirv), M.shape); c.tri(Q[T], M[T], floor, part, mirror)
    def bead(c, S, path, depth, wide, high, st, part, prof=None, mirror=True, caps=True, dirv=None, flat=False, far=.018):
        """A bar that follows a line on the chart: light guides, seals, trim. depth: metres under the skin (its base), wide: across, high: how far it stands up from there. far: height over the coarse skin of the far version."""
        if c.lo: path = thin(path, .05, 10); depth, prof, caps = -far, [(-wide*.7, 0), (wide*.7, 0)], False
        p = F(path); P, N = S.P(*p.T), S.N(*p.T); N = N if dirv is None else np.broadcast_to(-F(dirv), N.shape); t = unit(np.gradient(P, axis=0)); s = unit(np.cross(N, t)); w, e = wide/2, min(wide, high)*.28; prof = prof or ([(-w, 0), (-w, high), (w, high), (w, 0)] if flat else [(-w, 0), (-w, high-e), (-w+e, high), (w-e, high), (w, high-e), (w, 0)])
        G = P[:, None]-N[:, None]*depth+s[:, None]*F(prof)[None, :, :1]+N[:, None]*F(prof)[None, :, 1:]; c.grid(G, st, part, 40, mirror=mirror, look=None if not c.lo else N.mean(0))
        if caps: c.cap(G[0], -t[0], st, part, mirror); c.cap(G[-1], t[-1], st, part, mirror)
    def projector(c, P, d, r, part='lights', body=None, sq=False, seg=14):
        """Lamp module: dark barrel, bright ring, shining lens. P: middle of its front, d: direction it looks."""
        if c.lo: return
        P, d = F(P), unit(d); s = unit(np.cross((0, 1, 0), d)); u = np.cross(d, s); a = np.linspace(0, 2*math.pi, seg, endpoint=False)+(math.pi/seg if not sq else 0); k = (np.abs(np.cos(a))**5+np.abs(np.sin(a))**5)**(-1/5) if sq else np.ones(seg); R = (s[None]*np.cos(a)[:, None]+u[None]*np.sin(a)[:, None])*k[:, None]
        ring = lambda q, x: P+R*r*q+d*x; body = body or Style('#1c1d20', METAL, .7)
        def band(a_, b_, st, inw=False): g = np.stack([a_, b_]); m = np.cross(np.roll(a_, -1, 0)-a_, b_-a_); m = unit(m); m = m*np.sign(dot(m, R if not inw else -R).sum()); nv = unit(m+np.roll(m, 1, 0)); c.strip(a_, b_, nv, nv, st, part, close=True)
        band(ring(1.22, -.05), ring(1.22, .0), body); band(ring(1.22, 0), ring(1.08, .003), CHROME); band(ring(1.08, .003), ring(.88, -.012), CHROME, True)
        q0, q1 = ring(.88, -.012), ring(.50, -.002); n0, n1 = unit(R*.7+d), unit(R*.25+d); c.strip(q0, q1, n0, n1, LED, part, close=True); c.cap(q1, d, LED, part)
    # -- parts drawn with wl.Mesh
    def part(c, name, piv=None):
        c.m.part = PI[name]
        if piv is not None: c.piv[name] = list(piv)
        return c.m
    def both(c, pr=None, piv=None):
        """for s in c.both('mirror', piv=(x, y, z)): draw the RIGHT one with c.m; the left one is mirrored for you, part and pivot included."""
        names = {'door': ('doorR', 'doorL'), 'mirror': ('mirrorR', 'mirrorL'), 'glass': ('glassRt', 'glassL'), 'wheelF': ('wheelFR', 'wheelFL'), 'wheelR': ('wheelRR', 'wheelRL')}.get(pr)
        for s in (1, -1):
            if names: c.m.part = PI[names[0 if s > 0 else 1]]
            if names and piv is not None: c.piv[PARTS[c.m.part]] = [piv[0]*s, piv[1], piv[2]]
            c.m.push(Matrix.Diagonal((s, 1, 1, 1))); yield s; c.m.pop()
    def done(c):
        m = c.m; m.inner = [False]*len(m.P)
        for (P, N, st, part, mir, col), inn in zip(c.bag, c.inn):
            for s in ((1, -1) if mir is True else (-1,) if mir == 'L' else (1,)):
                k = np.array([s, 1, 1.]); p = (P*k).reshape(-1, 3); n = unit((N*k).reshape(-1, 3)); 
                if s < 0: i = np.arange(len(p)).reshape(-1, 3)[:, [0, 2, 1]].ravel(); p, n = p[i], n[i]
                l = len(p); m.inner += [inn]*l; m.P += p.tolist(); m.N += n.tolist(); cc = None if col is None else np.clip(col, 0, 255).astype(int).reshape(-1, 3); cc = cc[i] if cc is not None and s < 0 else cc; m.C += [st.col]*l if cc is None else [tuple(x) for x in cc.tolist()]; m.M += [(st.kind, int(st.gloss*255), int(round(st.glow*255)), part if s > 0 else LEFT.get(part, part))]*l; m.C2 += [(*st.col2, st.layer)]*l; m.UV += [(0, 0)]*l
        P = F(m.P); r = lambda v: [round(float(x), 3) for x in v]
        m.meta = dict(piv={k: r(v) for k, v in c.piv.items()}, wheelR=[c.r, c.r2], zF=c.zF, zR=c.zR, track=c.track, lo=r(P.min(0)), hi=r(P.max(0)), has=sorted({a[3] for a in m.M}), **c.meta); return m

# ------------------------------------------------------------------ helpers that belong to a Skin
def flow(sk, us, guides=(), creases=(), h=.068, nf=3, over=(.05, .10, .15), tight=(-1, -.36, .36, 1), gather=.55):
    """Mesh flow of a Skin: rows of loose points that follow the guides (feature lines y(u), from the lowest up), and the lines that must be mesh edges.
    creases: crease() features, h: height of a row, nf: steps over the edge fillet, over: rows beyond it. gather 0..1: how much the rows draw together at the guides, where the metal turns fastest."""
    h = h*Q['h']; us = F(us); ul = us.copy(); ul[0] -= .03; ul[-1] += .03; w = sk.fold; G = [lambda u: sk.yb(w(u))]      # lines run past the middle of the car, so that they meet its middle line
    G += [(lambda u, g=g: g(w(u))) for g in guides]+[sk.qa]; rows = []; f = lambda k: (lambda u: lerp(sk.qa(u), sk.qb(u), k)); L = [np.stack([ul, f(k)(ul)], -1) for k in np.linspace(0, 1, nf+1)]; ov = [(lambda u, d=d: sk.qb(u)+d) for d in over]
    last = len(G)-2; ga = 0 if Q['lo'] or not last else gather; pull = lambda j, t: np.sin(t*math.pi/2) if j == 0 else 1-np.cos(t*math.pi/2) if j == last else (1-np.cos(t*math.pi))/2; draw = lambda j: (lambda t: lerp(t, pull(j, t), ga))
    for j, (a, b) in enumerate(zip(G, G[1:])): n = max(1, round(float(np.median(b(us)-a(us)))/h)); rows += [(lambda u, a=a, b=b, t=t: lerp(a(u), b(u), t)) for t in draw(j)(np.linspace(0, 1, n+1)[:-1])]
    for cr in creases:
        for t in tight:
            on = np.abs(cr.turn(w(ul))) > .02; y = cr.y(w(ul))+t*cr.r
            for i, j in runs(on): L.append(np.stack([ul, y], -1)[i:j])
    return (us, rows+ov, L) if not Q['lo'] else (us, rows+ov[-1:], [np.stack([ul, f(ul)], -1) for f in (sk.qa, sk.qb)])
def runs(on):
    r = []; i = 0; on = list(map(bool, on))
    while i < len(on):
        if on[i]:
            j = i
            while j < len(on) and on[j]: j += 1
            r.append((i, j)); i = j
        else: i += 1
    return r
def arch_rows(sk, arch, d=(.024, .029, .034, .078)):
    """Mesh lines round a wheel arch (z, y, radius): the first three carry the step of arch_lip(), the last one keeps the triangles even. Add them to the lines of flow()."""
    o = []
    for x in d: p = sk.at_side(*arc(arch[:2], arch[2]+x, -30, 210, 41).T); o += [p[i:j] for i, j in runs((p[:, 1] < sk.qa(p[:, 0])-.012) & (p[:, 1] > sk.yb(sk.fold(p[:, 0]))+.02))]
    return o
def side_circle(sk, z0, y0, R, a0=-35, a1=215, n=90):
    """A circle drawn in the side view, on the chart of a Skin (from the rear end over the top to the front end)."""
    p = arc((z0, y0), R, a0, a1, n); return sk.at_side(p[:, 0], np.maximum(p[:, 1], .02))

# ====================================================================== 6. free shapes: lofts, tubes, turned parts, sweeps
def _grid(c, G, st, part, ang=40, wu=False, wv=False, mirror=True, flip=False, look=None, mask=None):
    """Mesh over a net of points G (m, k, 3): m sections of k points. Edges sharper than ang stay sharp. wu / wv: the net closes along m / k.
    Faces look away from the middle of their section, or along `look` (a direction, or a function points -> directions); flip turns that round. mask (m', k'): which quads to draw."""
    G = F(G); m, k = G.shape[:2]; I = np.arange(m if wu else m-1); J = np.arange(k if wv else k-1); a = G[np.ix_(I, J)]; b = G[np.ix_((I+1) % m, J)]; e = G[np.ix_((I+1) % m, (J+1) % k)]; d = G[np.ix_(I, (J+1) % k)]
    n = np.cross(e-a, d-b); ar = np.linalg.norm(n, axis=-1); n = unit(n)
    mid = (a+b+e+d)/4
    if look is None: cen = G.mean(1); ce = mid-((cen[I]+cen[(I+1) % m])/2)[:, None]
    else: ce = look(mid) if callable(look) else np.broadcast_to(F(look), mid.shape)
    if (dot(n, ce)*ar).sum() < 0: n = -n
    if flip: n = -n
    M, K = n.shape[:2]; cs = math.cos(math.radians(ang)); W = np.minimum(ar, np.median(ar)*4)+1e-9
    def corner(du, dv):
        o = n*W[..., None]
        for x, y in ((du, 0), (0, dv), (du, dv)):
            i, j = np.arange(M)+x, np.arange(K)+y; oi = np.ones(M, bool) if wu else (i >= 0) & (i < M); oj = np.ones(K, bool) if wv else (j >= 0) & (j < K); q = n[np.ix_(i % M, j % K)]; w = W[np.ix_(i % M, j % K)]*(oi[:, None] & oj[None]); o = o+q*(w*(dot(q, n) > cs))[..., None]
        return unit(o)
    na, nb, ne, nd = corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1); s = np.ones((M, K), bool) if mask is None else F(mask).astype(bool); sh = np.linalg.norm(a-e, axis=-1) <= np.linalg.norm(b-d, axis=-1); T = []
    for t, (p, q) in ((sh & s, (((a, b, e), (na, nb, ne)), ((a, e, d), (na, ne, nd)))), (~sh & s, (((a, b, d), (na, nb, nd)), ((b, e, d), (nb, ne, nd))))):
        for P, N in (p, q): c.tri(np.stack([x[t] for x in P], 1), np.stack([x[t] for x in N], 1), st, part, mirror)
Car.grid = _grid
def _cap(c, P, nrm, st, part, mirror=True):
    """Flat lid over a convex ring of points."""
    P = F(P); n = np.broadcast_to(unit(nrm), (len(P)-2, 3, 3)); c.tri(np.stack([np.broadcast_to(P[0], (len(P)-2, 3)), P[1:-1], P[2:]], 1), n, st, part, mirror)
Car.cap = _cap
def _turn(c, prof, seg, st, part, at=(0, 0, 0), axis='x', ang=40, mirror=True, flip=False, a0=0.0):
    """Turned part. prof: (position along the axis, radius) points; st: one style, or one per piece of the profile."""
    p = F(prof); t = np.linspace(0, 2*math.pi, seg, endpoint=False)+a0; ct, si = np.cos(t), np.sin(t); G = np.stack([np.stack([np.full(seg, x), r*si, r*ct], -1) for x, r in p]); G = G if axis == 'x' else G[..., [1, 0, 2]] if axis == 'y' else G[..., [2, 1, 0]]; G = G+F(at)
    e = np.diff(p, axis=0); nm = unit(np.stack([e[:, 1], -e[:, 0]], -1)); nm = -nm if flip else nm; sts = st if isinstance(st, list) else [st]*len(e); cs = math.cos(math.radians(ang)); ax = 'xyz'.index(axis)
    def vec(n): v = np.zeros((seg, 3)); q = np.stack([np.full(seg, n[0]), n[1]*si, n[1]*ct], -1); return q if axis == 'x' else q[..., [1, 0, 2]] if axis == 'y' else q[..., [2, 1, 0]]
    for i in range(len(e)):
        n0 = unit(nm[i]+nm[i-1]) if i and nm[i]@nm[i-1] > cs else nm[i]; n1 = unit(nm[i]+nm[i+1]) if i+1 < len(e) and nm[i]@nm[i+1] > cs else nm[i]; c.strip(G[i], G[i+1], vec(n0), vec(n1), sts[i], part, mirror, True)
Car.turn = _turn      # a profile that runs towards MINUS along the axis shows its outside (r, axis -); one that runs towards PLUS needs flip=True. Car.facing proves it
def frames(P, up=(0, 1, 0)):
    """Tangent, side and up vectors along a path."""
    P = F(P); t = unit(np.gradient(P, axis=0)); s = np.cross(t, F(up)); l = np.linalg.norm(s, axis=1)
    if l.min() < .30 < l.max():      # the path turns into the up direction: carry the first frame along instead, so that the tube does not twist
        i0 = int(np.argmax(l)); s = unit(s)
        for rng, back in ((range(i0+1, len(P)), -1), (range(i0-1, -1, -1), 1)):
            for i in rng: v = s[i+back]-t[i]*(s[i+back]@t[i]); s[i] = v/max(np.linalg.norm(v), 1e-9)
        return t, s, np.cross(s, t)
    bad = l < .05; s[bad] = np.cross(t[bad], F((1, 0, 0))); s = unit(s); return t, s, np.cross(s, t)
def _tube(c, path, r, st, part, seg=8, mirror=True, up=(0, 1, 0), caps=False, sq=1.0):
    P = F(path); t, s, u = frames(P, up); a = np.linspace(0, 2*math.pi, seg, endpoint=False); r = np.broadcast_to(F(r), (len(P),)); G = P[:, None]+(s[:, None]*np.cos(a)[None, :, None]+u[:, None]*(np.sin(a)*sq)[None, :, None])*r[:, None, None]; c.grid(G, st, part, 50, wv=True, mirror=mirror)
    if caps: c.cap(G[0], -t[0], st, part, mirror); c.cap(G[-1], t[-1], st, part, mirror)
Car.tube = _tube
def _sweep(c, path, out, prof, st, part, ups=None, ang=35, mirror=True, caps=True, wv=True, flip=False):
    """Carry a closed profile [(outwards, up), ...] along a path. out: outward direction per point; ups: up direction (default +y)."""
    P, O = F(path), unit(np.broadcast_to(F(out), np.shape(path))); Up = np.broadcast_to(F((0, 1, 0)) if ups is None else F(ups), P.shape); pr = np.array([[p for p in prof]]*len(P), float) if np.ndim(prof) == 2 else F(prof); G = P[:, None]+O[:, None]*pr[..., :1]+Up[:, None]*pr[..., 1:]; c.grid(G, st, part, ang, wv=wv, mirror=mirror, flip=flip)
    if caps and wv: t = unit(np.gradient(P, axis=0)); c.cap(G[0], -t[0], st, part, mirror); c.cap(G[-1], t[-1], st, part, mirror)
Car.sweep = _sweep
def _box(c, lo, hi, st, part, r=.0, mirror=True, taper=(1, 1), rx=0.0, seg=1):
    """Box with rounded edges between two corners. taper: size of the top (x, z); rx: leaning about x, round the middle of its floor."""
    if c.mid: r = 0
    lo, hi = F(lo), F(hi); s = hi-lo; m = (lo+hi)/2; r = min(r, .45*s.min()); n = 4*(seg+1) if r else 4; hx, hz = s[0]/2, s[2]/2
    def ring(ex, ez, rr):
        if not r: return F([(-ex, -ez), (ex, -ez), (ex, ez), (-ex, ez)])
        o = []
        for sx, sz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
            for i in range(seg+1): a = math.radians(a0+90*i/seg); o.append((sx*(ex-rr)+rr*math.cos(a), sz*(ez-rr)+rr*math.sin(a)))
        return F(o)
    L = [(0, 0)] if not r else [(r*(1-math.cos(math.pi/2*i/seg)), r*(1-math.sin(math.pi/2*i/seg))) for i in range(seg+1)][::-1]
    lev = ([(0, 0), (s[1], 0)] if not r else [(r*(1-math.sin(math.pi/2*i/seg)), r*(1-math.cos(math.pi/2*i/seg))) for i in range(seg+1)][::-1]+[(s[1]-r*(1-math.sin(math.pi/2*i/seg)), r*(1-math.cos(math.pi/2*i/seg))) for i in range(seg+1)]) if r else [(0, 0), (s[1], 0)]
    G = []
    for y, ins in lev: k = y/s[1]; q = ring((hx-ins)*lerp(1, taper[0], k), (hz-ins)*lerp(1, taper[1], k), max(r-ins, 1e-4)); G.append(np.stack([q[:, 0], np.full(len(q), y), q[:, 1]], -1))
    G = np.stack(G); cr, sr = math.cos(rx), math.sin(rx); y, zz = G[..., 1].copy(), G[..., 2].copy(); G[..., 1], G[..., 2] = y*cr-zz*sr, y*sr+zz*cr; G = G+F([m[0], lo[1], m[2]]); up = F((0, cr, sr)); c.grid(G, st, part, 50 if r else 20, wv=True, mirror=mirror); c.cap(G[0], -up, st, part, mirror); c.cap(G[-1], up, st, part, mirror)
Car.box = _box

# ====================================================================== 7. wheels
def wheel(c, front=True, R=.272, w=.265, spokes=5, twin=(5.0, 12.0), sw=(.026, .017), dish=.055, face=None, rim=None, barrel=None, lip=None, cal='#d9a514', disc=.188, seg=46, bolts=8, part=None, blade=.034):
    """One pair of wheels (right one drawn, left one mirrored) with tyre, rim, twin spokes, hub, brake disc and caliper.
    R rim radius, w tyre width, spokes = number of spoke pairs, twin = half angle between the two spokes at hub and at rim (degrees; 0 for single spokes),
    sw = spoke width at hub and rim, dish = how much deeper the hub lies than the rim (concave), face/rim/barrel/lip = styles."""
    r = c.r if front else c.r2; z = c.zF if front else c.zR; pn = 'wheelFR' if front else 'wheelRR'; part = pn if part is None else part; O = F((c.tx, r, z)); c.piv[pn] = [c.tx, r, z]; c.piv[pn[:-1]+'L'] = [-c.tx, r, z]
    face = face or Style('#9a9da2', METAL, .70); rim = rim or face; barrel = barrel or Style('#131315', METAL, .42); lip = lip or Style('#b4b7bb', METAL, .82); h = w/2; tr = Style('#262627', RUBBER, .2, 0); tw = Style('#2a2a2c', RUBBER, .34, 1.0); sg = seg if c.hi else 14
    if c.lo:
        c.turn([(h*.90, R), (h, lerp(R, r, .5)), (h*.8, r), (-h*.9, r)], sg, [tw, tw, tr], part, O, a0=math.pi/2); c.turn([(h*.62, 0), (h*.62, R*.97), (h*.9, R)], sg, [Style('#17181a', MATTE, .4), lip], part, O, a0=math.pi/2)
        for i in range(spokes): a = 2*math.pi*i/spokes+math.pi/2; e = F((0, math.cos(a), -math.sin(a))); u = F((0, math.sin(a), math.cos(a))); P = O+np.stack([F((h*.64, 0, 0))+e*q*R*b+u*R*k for q, k, b in ((-1, .1, .10), (1, .1, .10), (1, .95, .20), (-1, .95, .20))]); c.cap(P, (1, 0, 0), tint(face, kind=MATTE), part)
        return
    g = lambda a, b: lerp(R, r, a)
    prof = [(h*.90, R-.002), (h*1.035, lerp(R, r, .42)), (h*.995, lerp(R, r, .74)), (h*.90, lerp(R, r, .925)), (h*.76, lerp(R, r, .99)), (h*.55, r)]; back = [(h*.55, r), (-h*.70, r), (-h*.94, lerp(R, r, .85)), (-h*.95, R)]
    c.turn(prof, sg, [tw]*3+[tr]*2, part, O, ang=60, a0=math.pi/2); c.turn(back, sg//2, [tr, tr, tw], part, O, ang=60)
    xr = h*.90
    c.turn([(xr+.002, R-.001), (xr+.005, R-.009), (xr-.006, R-.015), (xr-.045, R-.026)], sg, [lip, lip, rim], part, O, flip=True, ang=30); c.turn([(xr-.045, R-.026), (-h*.85, R-.026)], sg//2, barrel, part, O, flip=True, ang=30)
    xh = xr-.010-dish; rh = .070; n = 5
    for i in range(spokes):
        for sd in ((-1, 1) if twin[0] or twin[1] else (0,)):
            t = np.linspace(0, 1, n); a = 2*math.pi*i/spokes+math.pi/2+sd*np.radians(lerp(twin[0], twin[1], t**.8)); q = lerp(rh*.80, R-.012, t); x = xh+(xr-.012-xh)*t**1.9; wd = lerp(sw[0], sw[1], t)*.5; dp = lerp(blade, blade*.8, t); e = np.stack([0*a, np.cos(a), -np.sin(a)], -1); u = np.stack([0*a, np.sin(a), np.cos(a)], -1); C = O+u*q[:, None]+F((1, 0, 0))*x[:, None]; X = F((1, 0, 0)); G = []
            for off, dx in ((-1.12, -1.0), (-1.0, -.16), (-.62, 0), (.62, 0), (1.0, -.16), (1.12, -1.0)): G.append(C+e*(wd*off)[:, None]+X*(dp*dx)[:, None])
            G = np.stack(G, 1); c.grid(G[:, 1:5], face, part, 22); c.grid(G, barrel, part, 22, mask=np.tile(np.array([1, 0, 0, 0, 1]), (n-1, 1)))
    # hub: bowl, lugs, cap
    c.turn([(xh-.030, rh*1.02), (xh-.002, rh), (xh+.001, rh*.93), (xh+.001, rh*.56), (xh+.010, rh*.50), (xh+.014, rh*.38), (xh+.014, 0)], 20, [face, face, face, barrel, face, SATIN], part, O, flip=True, ang=30)
    for i in range(5): a = 2*math.pi*(i+.5)/5+math.pi/2; c.turn([(xh, .0105), (xh+.012, .0095), (xh+.012, 0)], 5, STEEL, part, O+F((0, rh*.77*math.sin(a), rh*.77*math.cos(a))), flip=True, ang=30)
    for i in range(bolts): a = 2*math.pi*(i+.5)/bolts; c.turn([(xr-.004, .0045), (xr+.004, .0035), (xr+.004, 0)], 4, STEEL, part, O+F((0, (R-.0145)*math.sin(a), (R-.0145)*math.cos(a))), flip=True, ang=30)
    xd = -h*.10; ds = Style('#8b8d90', DISC_K, .7)
    c.turn([(xd-.014, disc*.98), (xd+.014, disc), (xd+.014, disc*.60), (xd+.012, disc*.58), (xd+.035, disc*.46), (xd+.035, 0)], 24, [IRON, ds, IRON, IRON, IRON], part, O, flip=True, ang=30)
    c.turn([(xd-.05, disc*1.05), (xd-.05, 0)], 10, BLACK, part, O, flip=True)
    for i in range(12): t = 2*math.pi*i/12; e = F((0, math.cos(t), -math.sin(t))); u = F((0, math.sin(t), math.cos(t))); q = O+F((xd+.0148, 0, 0)); c.cap([q+u*disc*.68+e*.002, q+u*disc*.68-e*.002, q+u*disc*.93-e*.002+e*.016, q+u*disc*.93+e*.002+e*.016], (1, 0, 0), BLACK, part)      # slots
    # caliper: belongs to the body, it does not turn
    if cal:
        a0 = math.radians(18 if front else 162); cs = Style(cal, MATTE, .86); th = F([-.47, -.445, -.25, 0, .25, .445, .47]) if not c.mid else F([-.46, -.2, .2, .46]); G = []; sec = rounded([(xd-.035, disc*.60), (xd+.047, disc*.62), (xd+.050, disc*1.03), (xd+.022, disc*1.10), (xd-.03, disc*1.10)], [0, .020, .024, .02, 0], 2, closed=False)
        for t in th: q = .55 if abs(t) > .46 and not c.mid else 1; u = F((0, math.sin(t+a0), math.cos(t+a0))); G.append([O+F((xd-.01+(p-xd+.01)*(.45+.55*q), 0, 0))+u*(disc*.84+(r_-disc*.84)*(.30+.70*q)) for p, r_ in sec])
        c.grid(F(G), cs, 'shell', 42); [c.cap(G[a], F((0, math.cos(a0+th[a]), -math.sin(a0+th[a])))*sg_, cs, 'shell') for a, sg_ in ((0, -1), (-1, 1))]
        if not c.mid:      # a bridge bolt at each end and a dark window over the pads
            for i in (-.27, .27): t = a0+i; c.turn([(xd+.047, .010), (xd+.054, .009), (xd+.054, 0)], 6, STEEL, 'shell', O+F((0, disc*.83*math.sin(t), disc*.83*math.cos(t))), flip=True, ang=30)
    c.tube([O+F((x, 0, 0)) for x in (-.40, xd-.02)], .035, IRON, 'shell', 8)

def wheel_mid(c, front=True, R=.245, w=.225, cut=9, dish=.018, face=None, dark=None, seg=24, part=None):
    """One pair of wheels for traffic in about 450 triangles: tyre, bright rim, a nearly closed aero disc with `cut` slots (as on electric cars), hub cap. dish: how far the disc lies inside the rim."""
    r = c.r if front else c.r2; z = c.zF if front else c.zR; pn = 'wheelFR' if front else 'wheelRR'; part = pn if part is None else part; O = F((c.tx, r, z)); c.piv[pn] = [c.tx, r, z]; c.piv[pn[:-1]+'L'] = [-c.tx, r, z]; h = w/2; a0 = math.pi/2
    face = face or Style('#b4b8bd', METAL, .50); dark = dark or Style('#0d0d0f', MATTE, .8); tr = Style('#262627', RUBBER, .2, 0); tw = Style('#2a2a2c', RUBBER, .34, 1.0)
    if c.lo: return (c.turn([(h*.98, R), (h*.9, r), (-h*.9, r)], 10, [tw, tr], part, O, a0=a0), c.turn([(h*.90, 0), (h*.98, R)], 10, Style('#84888d', MATTE, .45), part, O, a0=a0))
    c.turn([(h*.90, R-.002), (h*1.03, lerp(R, r, .36)), (h*.98, lerp(R, r, .78)), (h*.80, lerp(R, r, .985)), (h*.55, r), (-h*.88, r*.985)], seg, [tw, tw, tw, tr, tr], part, O, ang=60, a0=a0); xr = h*.90
    c.turn([(xr+.002, R-.001), (xr+.004, R-.010), (xr-.022, R-.020)], seg, face, part, O, flip=True, ang=30, a0=a0); xd = xr-dish; rh = .062
    # the disc: rows of a slightly domed dish, thin slanted slots like a turbine; every slot shows a dark floor
    n = cut*4; t = a0+2*math.pi*np.arange(n+1)/n; rr = F([rh, lerp(rh, R, .34), lerp(rh, R, .70), R-.018]); xx = xd+F([.004, .011, .009, -.004]); G = np.stack([np.stack([np.full(n+1, x), q*np.sin(t+k), q*np.cos(t+k)], -1) for x, q, k in zip(xx, rr, F([0, .10, .30, .52]))], 1)+O
    M = np.ones((n, 3)); M[np.arange(n) % 4 == 3, 1:] = 0; c.grid(G, face, part, 40, look=(1, 0, 0), mask=M); c.turn([(xd-.030, R-.016), (xd-.034, 0)], seg//2, dark, part, O, flip=True, a0=a0)
    for i in range(3, n, 4): e = G[i, 1:]; c.grid(np.stack([e, e-F((.026, 0, 0))]), dark, part, look=unit(G[i+1, 1]-G[i, 1]))      # one wall of the slot, so that the disc has a thickness
    c.turn([(xd+.004, rh), (xd+.012, rh*.86), (xd+.014, 0)], 12, [face, dark], part, O, flip=True, ang=30); c.turn([(-h*.6, R-.03), (-h*.6, 0)], 10, BLACK, part, O)
    c.tube([O+F((x, 0, 0)) for x in (-.36, -h*.5)], .035, IRON, 'shell', 5)

# ====================================================================== 8. fittings
def decal(fn):
    """For thin things that lie on the skin (vinyl, flaps of traffic): they take no part in the baked shade, else they leave a dirty shadow on the metal below."""
    def f(c, *a, **k):
        was = getattr(c, 'hidden', False); c.hidden = 'decal'
        try: return fn(c, *a, **k)
        finally: c.hidden = was
    f.__doc__ = fn.__doc__; f.__name__ = fn.__name__; return f
def inner(fn):
    """For things that lie behind lids, doors and bumpers. bake() shades them as if those were gone, else they are pitch black at the moment they are first seen."""
    def f(c, *a, **k):
        was = getattr(c, 'hidden', False); c.hidden = True
        try: return fn(c, *a, **k)
        finally: c.hidden = was
    f.__doc__ = fn.__doc__; f.__name__ = fn.__name__; return f
def rrect(w, h, r, n=4):
    """Rounded rectangle, w by h, as (k, 2) points."""
    return rounded([(-w/2, -h/2), (w/2, -h/2), (w/2, h/2), (-w/2, h/2)], r, n)
def mirror(c, at, base, w=.175, h=.108, deep=.110, yaw=.16, top=PAINTS, low=GLOSSB, piv=None, split=-.016, lamp=True, m=None):
    """Door mirror (right one drawn): a smooth shell with a dark underside, real glass, a thin turn signal and a flat arm. m: corners per rounding (4; 3 saves a third). at: middle of the glass, base: where the arm stands on the door."""
    at, base = F(at), F(base); m = 3 if c.mid else m or 4; cy, sy = math.cos(yaw), math.sin(yaw); c.piv['mirrorR'] = list(piv if piv is not None else base); c.piv['mirrorL'] = [-c.piv['mirrorR'][0], *c.piv['mirrorR'][1:]]
    if c.lo:
        r = np.array([(-1, -1), (1, -.8), (1, .8), (-1, 1)])*[w/2, h/2]; f = [at+F((x*k, y*k, -d)) for k, d in ((1, 0), (.7, deep)) for x, y in r]; c.grid(F([f[:4], f[4:]]), top, 'mirrorR', 40, wv=True); c.cap(f[4:], (0, 0, -1), top, 'mirrorR'); return c.cap(f[:4], (0, 0, 1), low, 'mirrorR')
    O = rounded([(-w/2, -h*.40), (w/2, -h*.34), (w/2, h*.36), (-w/2, h/2)], [.030, .038, .044, .034], m); O = np.insert(O, [len(O)], (O[0]+O[-1])/2, 0); cen = F([-.012, .004])
    def ring(s, d): q = cen+(O-cen)*s; q = np.stack([q[:, 0]-(1-s)*.018, q[:, 1], np.full(len(O), -d*deep)], -1); return at+np.stack([q[:, 0]*cy+q[:, 2]*sy, q[:, 1], -q[:, 0]*sy+q[:, 2]*cy], -1)
    t = np.linspace(0, 1, 5 if c.mid else 7 if m > 3 else 6); L = [(max(.02, (1-(a**1.02)**2.6)**(1/2.3)), a) for a in np.sin(t*math.pi/2)]; G = np.stack([ring(s, d) for s, d in L]); up = (O[:, 1]+np.roll(O[:, 1], -1))/2 > split; M = np.tile(up, (len(G)-1, 1)); c.grid(G, top, 'mirrorR', 75, wv=True, mask=M); c.grid(G, low, 'mirrorR', 75, wv=True, mask=~M)
    n = F((sy, 0, cy)); c.grid(np.stack([ring(1, 0), ring(.93, -.02), ring(.90, .06)]), low, 'mirrorR', 25, wv=True, look=n); c.cap(ring(.90, .06), n, Style('#b9c6cc', METAL, 1.0), 'mirrorR')
    if lamp and not c.mid: q = np.linspace(-.10, .48, 6)*w; e = lambda x, y, d: at+F((x*cy-d*sy, y, -x*sy-d*cy)); f = lambda x: deep*(1-abs(x/(w*.56))**2.6)**.42*.97; c.grid(F([[e(x, split+.002, f(x)+.0025), e(x, split-.005, f(x)+.0025)] for x in q]), AMBERL, 'mirrorR', look=(.2, 0, -1))
    p = bend([base, base+F((.022, .010, 0)), at+F((-w*.40, -h*.34, -.050)), at+F((-w*.12, -h*.36, -.050))], 4 if c.mid else 7); b = rrect(1, 1, .3, 2 if c.mid else 3); G = p[:, None]+F((0, 0, 1))[None, None]*b[None, :, :1]*np.linspace(.080, .048, len(p))[:, None, None]+F((0, 1, 0))[None, None]*b[None, :, 1:]*.017; c.grid(G, low, 'mirrorR', 60, wv=True)
def seat(c, x, y, z, col=TAN, mid=LEATHER, h=.80, w=.50, lean=.36, part='shell', mirror=True, seg=14, turn=False):
    """Bucket seat with side bolsters and head rest. (x, y, z): front middle of the cushion's underside."""
    seg = 8 if c.mid else seg; sg = -1 if turn else 1; t = np.linspace(0, 2*math.pi, seg, endpoint=False)+math.pi/seg; ex = lambda v, p: np.sign(v)*np.abs(v)**p; sx, sy = ex(np.cos(t), .62)*.5, ex(np.sin(t), .66)*.5
    def body(pth, W, T, st, dish, ang=70):      # rounded sections along a path in the (z, y) plane; dish: how deep the middle lies between the bolsters
        P = F(pth); d = unit(np.gradient(P, axis=0)); n = np.stack([-d[:, 1], d[:, 0]], -1); G = []
        for p, q, a, b, k in zip(P, n, W, T, dish): v = sy*b-np.where(sy > 0, k*np.cos(np.clip(sx*2, -1, 1)*math.pi/2)**2, 0); G.append(np.stack([x+sx*a, y+p[1]+q[1]*v, z+(p[0]+q[0]*v)*sg], -1))
        c.grid(G, st, part, ang, wv=True, mirror=mirror); c.cap(G[0], (0, -d[0][1], -d[0][0]*sg), st, part, mirror); c.cap(G[-1], (0, d[-1][1], d[-1][0]*sg), st, part, mirror)
    s, k = math.sin(lean), math.cos(lean); r = lambda l, d=0: (.44+s*l+d*k, .13+k*l-d*s); H = h/.80
    body([(0, .05), (.03, .10), (.22, .115), (.42, .10), (.50, .10)], [w*.84, w*.98, w*1.02, w*.98, w*.9], [.05, .13, .16, .16, .10], col, [.0, .02, .04, .03, 0])
    body([r(-.02*H), r(.10*H), r(.28*H), r(.44*H), r(.53*H), r(.57*H)], [w*.84, w*.98, w*1.06, w*.92, w*.62, w*.44], [.10, .17, .18, .14, .10, .05], col, [0, .035, .05, .03, .01, 0])
    body([r(.535*H), r(.575*H), r(.65*H), r(.72*H), r(.755*H)], [w*.30, w*.50, w*.54, w*.47, w*.26], [.045, .088, .098, .078, .03], col, [0]*5) if not c.mid else body([r(.54*H), r(.60*H), r(.70*H), r(.745*H)], [w*.36, w*.52, w*.50, w*.34], [.05, .095, .09, .04], col, [0]*4)
def steering(c, x, y, z, r=.182, lean=.42, part='shell'):
    a = np.linspace(0, 2*math.pi, 20, endpoint=False); ca, sa = math.cos(lean), math.sin(lean); T = lambda u, v, w=0: F((x+u, y+v*ca+w*sa, z-v*sa+w*ca)); R = np.array([T(r*math.sin(t), r*math.cos(t)*(1 if math.cos(t) > -.7 else .86)) for t in a]); ax = F((0, sa, ca)); o = unit(R-F((x, y, z))); G = R[:, None]+(o[:, None]*np.cos(np.arange(6)*math.pi/3)[None, :, None]+ax[None, None]*np.sin(np.arange(6)*math.pi/3)[None, :, None])*.0155; c.grid(G, LEATHER, part, 70, wu=True, wv=True, mirror=False)
    for t in (math.pi/2, -math.pi/2, math.pi): e = F((math.sin(t), math.cos(t))); c.tube([T(*(e*.04)), T(*(e*r*.95*(1 if t < 3 else .88)))], .013, TRIM, part, 6, mirror=False)
    c.cap([T(.055*math.sin(t), .05*math.cos(t), .012) for t in a[::2]], ax, TRIM, part, False)
    c.tube([T(0, 0, 0), T(0, 0, -.16)], .03, PLASTIC, part, 8, mirror=False)
def cabin(c, glass=None, x=.37, seat_z=-.10, floor=.20, cowl=(-.52, .915), w=.72, dash=.40, y=None, rear=True, shelf=(1.42, .97), wheel_side=-1, back=.98, seat_h=.80, bench=.60):
    """Dashboard, wheel, console, seats, rear bench, floor. glass: points (x, y, z) along the lower edge of the windscreen from the middle outwards: the dashboard reaches up to it. cowl: (z, y) where the dashboard begins; w: half width inside at the belt; shelf: (z, y) where the rear shelf ends; bench: half width of the rear seat (less than the inner wall of the wheel housing)."""
    z0, yc = cowl; P = [(z0-.02, yc-.05), (z0+.04, yc+.0), (z0+.20, yc+.018), (z0+dash-.04, yc-.004), (z0+dash, yc-.030), (z0+dash-.01, yc-.09), (z0+dash-.05, yc-.13), (z0+dash-.03, yc-.21), (z0+dash-.12, yc-.30), (z0+.05, yc-.34)]
    xs = np.linspace(0, w, 6); G = np.stack([np.stack([np.full(len(P), a), F(P)[:, 1]-.012*(a/w)**4, F(P)[:, 0]+.05*(a/w)**2], -1) for a in xs])
    if glass is not None: g = F(glass); e = np.stack([xs, np.interp(xs, g[:, 0], g[:, 1])-.016, np.interp(xs, g[:, 0], g[:, 2])+.006], -1); G = np.concatenate([e[:, None], G], 1)
    c.grid(G, TRIM, 'shell', 45, look=(0, 1, 1))
    if not c.mid: q = G[-1][-10:]; q = q[[0, 2, 4, 8, 9]]; c.cap(q, (1, 0, 0), TRIM, 'shell')      # its end, seen when a door is gone
    # binnacle and screen
    bx, bz = wheel_side*x, z0+dash; scr = Style('#16222b', GLOW, .8, .10); c.box((bx-.17, yc-.03, bz-.14), (bx+.17, yc+.045, bz-.015), TRIM, 'shell', .02, mirror=False, taper=(.92, .8)); c.cap([(bx+a*.14, yc-.055+b*.045, bz+.004+(.0 if b < 0 else -.008)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], (0, .1, 1), scr, 'shell', False); c.cap([(a*.115, yc-.105+b*.062, bz+.006) for a, b in ((0, -1), (1, -1), (1, 1), (0, 1))], (0, .1, 1), scr, 'shell')
    for u in (.24, .60): c.box((u-.045, yc-.115, bz-.03), (u+.045, yc-.065, bz+.004), PLASTIC, 'shell')
    steering(c, bx, yc-.075, bz+.16)
    # floor, tunnel, console
    zb = shelf[0]; c.grid(F([[(a, floor, zz) for zz in (z0-.15, z0+.30, .55, .95)] for a in (0, w+.10)]), CLOTH, 'shell', look=(0, 1, 0)); c.box((0, floor, z0+.10), (.12, floor+.30, .70), TRIM, 'shell', .03); c.box((-.06, floor+.30, .02), (.06, floor+.325, .40), SATIN, 'shell', .01, mirror=False); c.box((-.022, floor+.32, .02), (.022, floor+.40, .075), LEATHER, 'shell', .012, mirror=False, rx=.15); c.box((-.085, floor+.30, .42), (.085, floor+.39, .72), LEATHER, 'shell', .025, mirror=False)
    c.cap([(0, floor, z0-.16), (w+.08, floor, z0-.16), (w+.08, yc-.02, z0-.12), (0, yc-.02, z0-.12)], (0, 0, 1), CLOTH, 'shell')
    seat(c, x, floor+.06, seat_z, h=seat_h)
    if rear: c.box((.10, floor+.16, back-.42), (bench, floor+.30, back), TAN, 'shell', .04); c.box((.10, floor+.28, back-.12), (bench, floor+.66, back+.02), TAN, 'shell', .04, rx=.38); c.grid(F([[(a, floor, back+.02), (a, floor+.62, back+.10), (a, shelf[1]-.015, back+.20), (a, shelf[1]-.02, zb)] for a in (0, w*.98)]), CLOTH, 'shell', look=(0, 1, -1))
    else: c.grid(F([[(a, floor, back-.10), (a, shelf[1]-.06, back+.12), (a, shelf[1]-.02, zb)] for a in (0, w*.98)]), CLOTH, 'shell', look=(0, 1, -1))
    c.box((0, yc+.245, z0+.43), (.10, yc+.292, z0+.445), PLASTIC, 'shell', .006)
# made-up block letters for number plates: strokes on a 2 x 4 grid
GLYPH = {'0': '00-04-24-20-00', '1': '04-14-10', '2': '04-24-22-02-00-20', '3': '04-24-20-00 02-22', '4': '04-02-22 24-20', '5': '24-04-02-22-20-00', '6': '24-04-00-20-22-02', '7': '04-24-10', '8': '00-04-24-20-00 02-22', '9': '22-02-04-24-20-00', 'A': '00-03-14-23-20 02-22',
         'C': '24-04-00-20', 'E': '24-04-00-20 02-22', 'F': '24-04-00 02-22', 'H': '00-04 20-24 02-22', 'I': '10-14', 'K': '00-04 24-02-20', 'L': '04-00-20', 'M': '00-04-12-24-20', 'N': '00-04-20-24', 'O': '00-04-24-20-00', 'P': '00-04-24-22-02', 'R': '00-04-24-22-02 12-20', 'S': '24-04-02-22-20-00',
         'T': '04-24 14-10', 'U': '04-00-20-24', 'V': '04-10-24', 'W': '04-00-12-20-24', 'X': '00-24 04-20', 'Y': '04-12-24 12-10', 'Z': '04-24-00-20', '-': '02-22', ' ': ''}
def plate(c, at, w=.47, h=.115, text='T1L 0SS', part='bumperR', face=1, lean=0.0, col='#e4e7ea', ink='#15161a'):
    """Number plate with raised made-up characters. at: middle of its front; face: 1 looks back, -1 looks forward."""
    x, y, z = at; e = .006; c.box((x-w/2, y-h/2, z-e if face > 0 else z), (x+w/2, y+h/2, z if face > 0 else z+e), Style(col, MATTE, .5), part, 0, False); n = len(text); cw = w*.86/n; gh = h*.56; gw = cw*.62; t = gw*.20; st = Style(ink, MATTE, .5); zz = z+face*.0012
    for i, ch in enumerate(text):
        x0 = -w*.43+cw*i+(cw-gw)/2; f = lambda p: (x+(x0+p[0])*face, y-gh/2+p[1], zz)
        for run in GLYPH.get(ch, '').split():
            q = [F((int(s[0])*(gw-t)/2+t/2, int(s[1])*(gh-t)/4+t/2)) for s in run.split('-')]
            for a, b in zip(q, q[1:]): d = unit(b-a)*t/2; n_ = F((-d[1], d[0])); c.cap([f(p) for p in (a-d-n_, b+d-n_, b+d+n_, a-d+n_)], (0, 0, face), st, part, False)
FONTS = '/usr/share/fonts/opentype/inter/'; _font = {}
def font(name):
    """Inter (OFL) as a Blender font and the height of its capitals at size 1; Blender's built-in letters if the file is not there."""
    if name not in _font:
        f = bpy.data.fonts.load(FONTS+name+'.otf') if os.path.exists(FONTS+name+'.otf') else None; cu = bpy.data.curves.new('h', 'FONT'); cu.body = 'H'; cu.size = 1
        if f: cu.font = f
        ob = bpy.data.objects.new('h', cu); me = ob.to_mesh(); _font[name] = (f, max(v.co[1] for v in me.vertices)); ob.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.curves.remove(cu)
    return _font[name]
def letters(c, text, h, at, st, part, right=(1, 0, 0), up=(0, 1, 0), wide=1.0, space=1.0, look=None, mirror=False, res=None, fit=None, bold=0.0, face='Inter-Bold'):
    """Flat printed letters (Inter, OFL), centred at `at`; h: height of a capital; look: optional function points -> points that lays them on a curved face. fit: greatest width; bold: strokes fatter by this share of the height (.03 on lit signs); face: file name of the cut."""
    if c.lo: return
    f, cap = font(face); cu = bpy.data.curves.new('t', 'FONT'); cu.body = text; cu.size = 1; cu.align_x = 'CENTER'; cu.resolution_u = res or 2; cu.space_character = space; cu.offset = bold*cap
    if f: cu.font = f
    ob = bpy.data.objects.new('t', cu); me = ob.to_mesh(); me.calc_loop_triangles(); P = F([v.co[:2] for v in me.vertices]); T = np.array([t.vertices[:] for t in me.loop_triangles]); ob.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.curves.remove(cu)
    P = P*(h/cap)*[wide, 1]; P[:, 1] -= h/2; P[:, 0] -= (P[:, 0].min()+P[:, 0].max())/2; w = np.ptp(P[:, 0]); P[:, 0] *= min(1, fit/w) if fit else 1; r, u = unit(right), unit(up); Q = F(at)+P[:, :1]*r+P[:, 1:]*u; n = np.cross(r, u); Q = Q if look is None else look(Q); c.tri(Q[T], np.broadcast_to(n, (len(T), 3, 3)), st, part, mirror)
def board(c, text, at, w=.46, h=.108, face=1, part='bumperR', high=.57, col='#e4e7ea', ink='#15161a', thick=.006, nx=6):
    """Number plate as one bent sheet with printed letters: enough corners to crumple together with the bumper behind it. at: middle of its front; face: 1 looks back, -1 looks forward."""
    x, y, z = at; st = Style(col, MATTE, .5)
    if c.lo: return c.cap([(x+a*w/2, y+b*h/2, z) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], (0, 0, face), st, part, False)
    xs, ys = np.r_[-w/2, np.linspace(-w/2, w/2, (nx if not c.mid else 6)+1), w/2], F([-h/2, -h/2, 0, h/2, h/2]); G = np.stack([np.stack([np.full(5, x+a), y+ys, np.where((np.arange(5) % 4 == 0) | (i in (0, len(xs)-1)), z-face*thick, z)], -1) for i, a in enumerate(xs)]); c.grid(G, st, part, 40, look=(0, 0, face), mirror=False)
    letters(c, text, h*high, (x, y, z+face*.0012), Style(ink, MATTE, .5), part, right=(face, 0, 0), space=1.06, fit=w*.86)
@inner
def tub(c, top, z0, z1, x0, x1, y0, st, drop=.045, part='shell'):
    """Open box under a lid (engine bay, boot). top: height field above it; x0, x1: half width at its front and rear end."""
    zz = np.linspace(z0, z1, 5); xx = np.linspace(x0, x1, 5); yy = lambda x, z: np.minimum(top(x, z), top(x*.6, z))-drop; W = np.stack([np.stack([xx, 0*xx+y0, zz], -1), np.stack([xx, yy(xx, zz), zz], -1), np.stack([xx+.10, yy(xx+.10, zz), zz], -1)], 1); c.grid(W, st, part, 30, look=(-1, .5, 0)); c.grid(np.stack([np.stack([0*xx, 0*xx+y0, zz], -1), np.stack([xx, 0*xx+y0, zz], -1)], 1), st, part, look=(0, 1, 0))
    for z, x, s in ((z0, x0, 1), (z1, x1, -1)): X = np.linspace(0, x, 4); Y = yy(X, 0*X+z); c.grid(np.stack([np.stack([X, 0*X+y0, 0*X+z], -1), np.stack([X, Y, 0*X+z], -1)], 1), st, part, look=(0, 0, s))
@inner
def engine(c, top, z=-1.15, y0=.34, w=.30, l=.62, col='#8f1d14', part='shell', gap=.07):
    """Dressed V8: block, two ribbed covers, plenum, belts, radiator, strut bar, battery and tanks."""
    y = float(top(0, z))-gap; cs = Style(col, MATTE, .7); c.box((0, y0, z-l/2), (w*.7, y-.10, z+l/2), IRON, part, .02); c.box((.08, y-.17, z-l*.46), (w, y-.075, z+l*.46), cs, part, .025, taper=(.75, .96)); c.box((0, y-.09, z-l*.38), (.13, y-.035, z+l*.36), SATIN, part, .02, taper=(.8, .92))
    for i in range(4): t = z+l*(i-1.5)*.2; c.tube([(.05, y-.045, t), (.14, y-.045, t), (.20, y-.10, t)], .020, ALU, part, 6)
    for x, yy, r in ((0, y0+.12, .085), (.13, y0+.26, .05)): c.turn([(z-l/2-.02, r), (z-l/2-.045, r), (z-l/2-.045, 0)], 12, STEEL, part, (x, yy, 0), 'z')
    zr = z-l/2-.16; c.box((0, y0-.06, zr-.05), (.46, float(top(.4, zr))-.09, zr), IRON, part, .008); c.tube([(0, y-.0, z+.05), (.35, y-.01, z+.05), (.60, float(top(.6, z+.05))-.075, z+.05)], .014, STEEL, part, 6)
    c.box((.40, y0+.12, z+l*.30), (.60, y-.09, z+l*.62), PLASTIC, part, .02); c.turn([(y-.15, .055), (y-.075, .055), (y-.07, .035), (y-.045, .035), (y-.045, 0)], 10, [Style('#c9ccc8', MATTE, .4), IRON, SATIN, SATIN], part, (.50, 0, z-.18), 'y')

def facing(c, n=36):
    """Finds parts that look the wrong way: rays from many directions; says which function drew triangles that are first met from behind. Needs c.done() not yet called."""
    P = []; W = []; N = []
    for (p, nn, st, part, mir, col), w in zip(c.bag, c.tags):
        if st.kind in (GLASS, LENS_K): continue
        P.append(p); W += [(w, PARTS[part])]*len(p); N.append(nn)
    P = np.concatenate(P); g = np.cross(P[:, 1]-P[:, 0], P[:, 2]-P[:, 0]); Q = P.copy(); Q[..., 0] *= -1; A = np.concatenate([P, Q]); tree = BVHTree.FromPolygons([V(p) for p in A.reshape(-1, 3).tolist()], [(i*3, i*3+1, i*3+2) for i in range(len(A))]); bad = {}; tot = 0; m = len(P)
    for az in range(0, 360, 30):
        for el in (-4, 8, 30, 70):
            a, e = math.radians(az), math.radians(el); d = F((math.sin(a)*math.cos(e), math.sin(e), math.cos(a)*math.cos(e))); s = unit(np.cross(d, (0, 1, 0))); u = np.cross(s, d)
            for i in np.linspace(-2.4, 2.4, n*2):
                for j in np.linspace(-1.2, 1.2, n):
                    o = F((0, .65, 0))+d*6+s*i+u*j; h = tree.ray_cast(V(o), V(-d))
                    if h[0] is None: continue
                    t = h[2]; q = g[t % m]*([1, 1, 1] if t < m else [-1, 1, 1]); tot += 1
                    if q@d < 0: k = W[t % m]; bad.setdefault(k, [0, h[0]])[0] += 1
    print(f'facing: {sum(b[0] for b in bad.values())} of {tot} rays meet a back side'); [print('  ', v[0], k, [round(x, 2) for x in v[1]]) for k, v in sorted(bad.items(), key=lambda x: -x[1][0])[:16]]

# ====================================================================== 9. whole assemblies
# A stripe over the top of the car: ((x0, x1), (x2, x3), ..., style, side), x in metres from the middle; side True: on both sides, 'R' or 'L': on one side only. lid(), greenhouse(), ducktail() take it as stripe=...
def sides_of(stripe): return ((True, False),) if stripe is None else ((True, True),) if stripe[-1] is True else ((False, stripe[-1] == 'R'), ('L', stripe[-1] == 'L'))
def bands(stripe, z0=-4, z1=4): return [([(a, z0), (b, z0), (b, z1), (a, z1)], stripe[-2]) for a, b in stripe[:-2]]
def bands_skin(sk, stripe, z, tail=False):
    """The bands of a stripe on the chart of a Skin, from depth z on the top forward over the nose (or back over the tail)."""
    def edge(x):
        ze = float(sk.E(sk.M.at_x(x, tail))[0][2]); t = sk.at_top(np.full(12, x), np.linspace(z, ze-math.copysign(.03, ze), 12)); u = t[-1, 0]; return np.concatenate([t, [[u, sk.qb(u)], [u, sk.qa(u)], [u, .3]]])
    return [(np.concatenate([edge(a), edge(b)[::-1]]), stripe[-2]) for a, b in stripe[:-2]]
def bands_cab(cab, stripe, rear=False):
    """The same on the chart of a Cab: over the frame above the windscreen, or above the rear window."""
    q = np.linspace(cab.S*.6, cab.S+.12, 14); uu = np.linspace(0, .75, 120); o = []
    for x in [v for r in stripe[:-2] for v in r]: o.append(np.stack([[float(np.interp(x, cab.P(cab.L-uu if rear else uu, 0*uu+k)[:, 0], uu)) for k in q], q], -1))
    if rear: o = [e*[-1, 1]+[cab.L, 0] for e in o]
    return [(np.concatenate([o[i], o[i+1][::-1]]), stripe[-2]) for i in range(0, len(o), 2)]
def patch(c, S, outline, st, part, lift=.0015, h=.09, mirror=True):
    """A thin flush piece on the skin: reflectors, badges, stripes. outline: closed chart points."""
    c.floor(S, closed(outline, 'flat', False), -lift, st, part, h, mirror)
@decal
def _flap(c, S, outline, part, st, mirror):
    """Traffic: no hole, which would bend the light in a wide mesh; a dark rim and the flap lie on the skin."""
    o = thin(np.concatenate([F(outline), F(outline)[:1]]), .09, 24)[:-1]; o = o if area(o) > 0 else o[::-1]; c.floor(S, closed(grow(o, .0045), 'flat', False), -.0040, DARK, part, .09, mirror); c.floor(S, closed(o, 'flat', False), -.0055, st, part, .09, mirror); return []
def flush(c, S, outline, part, st=PAINTS, deep=.018, h=.06, mirror=True):
    """A flap or handle that lies flush in its panel with a gap round it. Returns the opening to pass to the panel (holes=...)."""
    if c.mid: return _flap(c, S, outline, part, st, mirror)
    if c.hi: a, b = F(outline).min(0), F(outline).max(0); c.panel(S, [closed(outline, 'gap', False, h=h, ang=24)], st, part, even(a[0], b[0], .036), list(even(a[1], b[1], .036)), mirror=mirror); c.floor(S, closed(outline, 'gap', h=.08, ang=40), deep, DARK, part, mirror=mirror)
    return [closed(outline, 'gap', h=h, ang=24)] if c.hi else []
@inner
def jamb(c, S, outline, deep=.09, st=None, part='shell', skip=('belt',), belt=1):
    """The painted frame of a door opening: seen when the door hangs open or is gone. outline: the pieces of the door's own outline (what between() gave); belt: number of the piece under the window, which stays open."""
    if c.hi: c.recess(S, Loop([(p, 'mid' if i == belt else 'flat') for i, (p, _) in enumerate(outline)], h=.10, ang=26), .002, deep, st or tint(PAINTS, '#9a9a9a', gloss=.6), None, part, dirv=(-1, 0, 0))
def stud(c, P, d, r, st, ring=CHROME, part='lights', high=.55, seg=10):
    """A domed head in a metal ring: round lamps, big bolts. P: middle of its foot, d: direction it looks, high: height of the dome in radii."""
    P, d = F(P), unit(d); s = unit(np.cross((0, 1, 0), d)); u = np.cross(d, s)
    if c.lo: return c.cap([P+d*r*high+s*a*r+u*b*r for a, b in ((-1, -.9), (1, -.9), (1, .9), (-1, .9))], d, st, part)
    a = np.linspace(0, 2*math.pi, seg, endpoint=False); R = s[None]*np.cos(a)[:, None]+u[None]*np.sin(a)[:, None]; at = lambda q, x: P+R*r*q+d*r*x; nv = lambda q, x: unit(R*q+d*x)
    if ring is not None: c.strip(at(1.34, .0), at(1.04, .16), nv(1, .7), nv(-.25, 1), ring, part, close=True)
    c.strip(at(1, .10), at(.62, .10+high*.72), nv(1, .55), nv(.6, 1), st, part, close=True); top = P+d*r*(.10+high); q = at(.62, .10+high*.72); n0 = nv(.6, 1); j = (np.arange(seg)+1) % seg; c.tri(np.stack([q, q[j], np.broadcast_to(top, q.shape)], 1), np.stack([n0, n0[j], np.broadcast_to(d, q.shape)], 1), st, part)
def housing(c, sk, arch, inner, part='shell', st=BLACK, a0=-32):
    """Dark wheel housing behind an arch (z, y, radius). inner: x of its inner wall; a0: angle where it begins behind the wheel (more than 0: the body ends higher there, so that the tyre is seen from behind)."""
    z0, y0, R = arch; a = np.radians(np.linspace(a0, 212, (19 if not c.mid else 13) if c.hi else 5 if c.small else 7)); ca, sa = np.cos(a), np.sin(a); rq = R if c.hi else R+.03; q = sk.at_side(z0+rq*ca, np.maximum(y0+rq*sa, .17)); xo = sk.P(*q.T)[:, 0]-(.030 if c.hi else .012)
    rh = R+(.014 if c.hi else .060 if c.small else .032); g = np.stack([np.stack([lerp(xo, inner, t), y0+rh*sa, z0+rh*ca], -1) for t in ((0, .5, 1) if c.hi else (0, 1))]); c.grid(g, st, part, look=lambda p: F((0, y0, z0))-p*[0, 1, 1]); w = g[-1] if a0 < -20 else np.concatenate([[(inner, y0+rh*math.sin(t), z0+rh*math.cos(t)) for t in np.radians(np.linspace(-32, a0, 4)[:-1])], g[-1]]); c.cap(w, (1, 0, 0), st, part)
def lid(c, sk, flow_, edge, side, rear, seam, mid, part, st=PAINTS, hole=None, h=.078, lines=(), back=SATIN, inset=.012, stripe=None, thick=.03):
    """Bonnet or boot lid: its end rolls over the edge line E down to the line `edge` on the nose or tail, so it is made of a piece on the skin and a piece on the top.
    flow_: (us, rows, lines) of the skin; edge, side, mid: chart lines (lower end, side shut line running forward or back over E, middle of the car); rear: (x, z) line of the hinge side;
    seam: u values from the middle outwards; hole: (x, z) line of an opening across the middle (for a scoop); lines: (x, z) feature lines."""
    f = Field(sk.H); xz = lambda q: sk.P(*F(q).T)[:, [0, 2]]; X0 = seg((0, -4), (0, 4), 60); sm = np.stack([seam, sk.qb(seam)+inset], -1)
    pc = between([(mid, 'mid'), (sm, 'seam'), (side, 'gap'), (edge, 'hole')]); q = thin(pc[1][0], .055, 12); tail = F(mid)[0, 0] > 1
    if stripe and c.hi: q = np.concatenate([q, [sk.at_top(x, np.interp(x, np.sort(np.abs(xz(q)[:, 0])), xz(q)[np.argsort(np.abs(xz(q)[:, 0])), 1]))[0] for r in stripe[:-2] for x in r]]); q = q[np.argsort(-q[:, 0] if pc[1][0][0, 0] > pc[1][0][-1, 0] else q[:, 0])]
    pc[1] = (q, 'seam*')
    for mir, on in sides_of(stripe if c.hi else None): c.panel(sk, [Loop(pc)], st, part, *flow_, back=back, thick=thick, mirror=mir, inlay=bands_skin(sk, stripe, xz(q)[:, 1].mean()-(.2 if tail else -.2), tail) if on else ())
    t = xz(q); t = t if abs(t[0, 0]) < abs(t[-1, 0]) else t[::-1]; t[0, 0] = 0; T = np.concatenate([[[-.02, t[0, 1]]], t, t[-1:]+unit(t[-1]-t[-2])*.02]); pr = between([(X0, 'mid'), (rear, 'gap'), (xz(side), 'gap'), (T, 'seam')])
    pr[3] = (t[::-1], 'seam*'); pr[2][0][-1] = t[-1]; pr[0][0][0] = t[0]; zr = sorted((t[0, 1], rear[0, 1]))
    if hole is not None and c.hi: pp = pr[0][0]; a, b = crossings(pp, hole)[:2]; pr[0:1] = [(part_of(pp, 0, a[1]), 'mid'), (part_of(hole, a[2], b[2]), 'hole'), (part_of(pp, b[1], len(pp)-1), 'mid')]
    for mir, on in sides_of(stripe if c.hi else None): c.panel(f, [Loop(pr)], st, part, even(0, .84, h), list(even(zr[0]-.1, zr[1]+.2, h)), lines if c.hi else (), back=back, thick=thick, mirror=mir, inlay=bands(stripe) if on else ())
def lines_of(rdg, a, b, h=.08):
    """Mesh lines along a ridge() between z = a and b."""
    z = even(a, b, h); return [np.stack([rdg.x(z)+k*rdg.r, z], -1) for k in (-1, -.36, .36, 1)]
def greenhouse(c, cab, ws=None, bl=None, sides=(), posts=(), holes=(), gate=None, paint=PAINTS, border=.030, side_border=.020, inset=.004, h=.070, nq=5, inner=CLOTH, black=GLOSSB, thick=.028, smooth=None, stripe=None, top=None):
    """Painted frame, roof, and panes with black borders. All outlines on the chart of the Cab, running past its base line at the lower end (q = -.2).
    ws, bl: windscreen and rear window as half outlines, from the middle of the car at the bottom, round, to the middle at the top (None: no such window).
    sides: side openings that stand on the belt line, each an open line from its rear lower end over the top to its front lower end; the first one is the rearmost.
    holes: windows that lie wholly inside the painted frame: [(closed outline, part), ...] (vans, buses, small quarter lights).
    gate: shut line of a tailgate that carries the rear window, from the middle of the car (between window and roof) outwards and down past the base line; the frame behind it becomes part 'trunk'.
    posts: black posts that divide a side opening: (u at the base, u at the top, width). stripe: see sides_of; top: style of the roof panel if it differs from the frame. smooth: u range (a, b) where the frame flows into the body and needs finer rows."""
    S = cab.S; L = cab.L; uu = even(0, L, h); ul = uu.copy(); ul[0] -= .03; ul[-1] += .03; top_ = lambda u: S*(1-cab.ta(cab.fold(u))); uc = np.linspace(-.03, L+.03, 500); lo = np.stack([uc, cab.q_lo(uc)], -1); hi = np.stack([uc, cab.q_hi(uc)+.008], -1)
    rw = [lambda u, k=k: lerp(cab.q_lo(u), top_(u), k) for k in np.linspace(0, 1, (nq if c.hi else 2)+1)]; fz = [np.stack([ul, lerp(top_(ul), cab.q_hi(ul), k)], -1) for k in (0, .33, .66, 1)]
    if smooth: fz += [np.stack([ul, lerp(cab.q_lo(ul), S*cab.fa(cab.fold(ul)), k)], -1)[(ul > smooth[0]) & (ul < smooth[1])] for k in (.25, .5, .75, 1)]
    m0, m1 = seg((0, -.6), (0, S+.6), 9), seg((L, -.6), (L, S+.6), 9); A = [(m0, 'mid'), (hi, 'seam'), (m1, 'mid')]
    if gate is not None: A += [(F(gate), 'gap')]
    elif bl is not None: A += [(F(bl)[::-1], 'hole')]
    for d in sides: A += [(lo, 'flat'), (F(d), 'hole')]
    A += [(lo, 'flat')]+([(F(ws), 'hole')] if ws is not None else []); A = between(A); q = thin(A[1][0], .055, 12)
    if stripe and c.hi:
        uu_ = np.linspace(0, .75, 200)
        for x in [v for r in stripe[:-2] for v in r]:
            for u_ in (float(np.interp(x, cab.P(uu_, cab.q_hi(uu_)+.008)[:, 0], uu_)), L-float(np.interp(x, cab.P(L-uu_, cab.q_hi(L-uu_)+.008)[:, 0], uu_))): q = np.concatenate([q, [[u_, cab.q_hi(u_)+.008]]])
        q = q[np.argsort(q[:, 0])]; q = q[np.r_[True, np.diff(q[:, 0]) > 1e-5]]; q = q if A[1][0][0, 0] < A[1][0][-1, 0] else q[::-1]
    A[1] = (q, 'seam*'); H = [(closed(o, 'hole'), F(o), part) for o, part in holes]; 
    for mir, on in sides_of(stripe if c.hi else None): c.panel(cab, [Loop(A)]+[h_[0] for h_ in H], paint, 'shell', uu, rw, fz if c.hi else (), back=inner, thick=thick, mirror=mir, inlay=bands_cab(cab, stripe)+bands_cab(cab, stripe, True) if on else ())
    if gate is not None: c.panel(cab, [Loop(between([(F(gate), 'gap'), (lo, 'flat')]+([(F(bl), 'hole')] if bl is not None else [])+[(m1, 'mid')]))], paint, 'trunk', uu, rw, back=inner, thick=thick)
    p = cab.P(*q.T)[:, [0, 2]]; p[0, 0] = p[-1, 0] = 0
    for mir, on in sides_of(stripe if c.hi else None): c.panel(Field(cab.R), [Loop([(p, 'seam*'), (seg(p[-1], p[0], 9), 'mid')])], top or paint, 'shell', even(0, .7, .06), list(even(p[:, 1].min(), p[:, 1].max(), .06)), back=inner, thick=thick, mirror=mir, inlay=bands(stripe) if on else ())
    g = Off(cab, -inset); cl = lambda P: np.concatenate([P, P[:1]]); dense = lambda P: np.concatenate([seg(P[i], P[(i+1) % len(P)], 2 if np.linalg.norm(P[i]-P[(i+1) % len(P)]) < .06 else 40)[:-1] for i in range(len(P))])
    def ready(P): P = dense(F(P)); P[:, 1] = np.maximum(P[:, 1], cab.q_lo(P[:, 0])+.002); P = P[np.linalg.norm(P-np.roll(P, 1, 0), axis=1) > 1e-6]; P = thin(cl(P), .05, 12)[:-1]; return P if area(P) > 0 else P[::-1]
    pane = lambda P, part: c.panel(g, [Loop([(cl(P), 'flat')])], GLASSS, part, uu, rw, edge=False)
    for P, mid, part in ((ws, 0, 'glassF'), (bl, L, 'glassR')):
        if P is None: continue
        P = ready(P); n = len(P); m = np.array([abs(P[i][0]-mid) < 1e-6 and abs(P[(i+1) % n][0]-mid) < 1e-6 for i in range(n)])
        if c.lo: pane(P, part); continue
        I = grow(P, np.where(m, 0, -border)); pane(I, part); c.strip(g.P(*P.T), g.P(*I.T), g.N(*P.T), g.N(*I.T), black, 'shell', close=True, mask=~m)
    for _, o, part in H: window(c, g, o, part, 0 if c.lo else side_border, black, uu, rw)
    for d in sides:
        P = ready(d)
        if c.lo: pane(P, 'glassRt'); continue
        I = [grow(P, -side_border)]
        for a, b, w in sorted(posts): last = I.pop(); I += [clip(last, seg((a-w/2, -.3), (b-w/2, S+.2), 9), 1), clip(last, seg((a+w/2, -.3), (b+w/2, S+.2), 9), -1)]
        c.panel(g, [Loop([(cl(P), 'flat')])]+[Loop([(cl(q), 'flat')], True) for q in I], black, 'shell', uu, rw, edge=False); [pane(q, 'glassRt') for q in I]
def window(c, S, outline, part, border=.02, black=GLOSSB, us=None, rows=None, h=.08):
    """Pane with a black border in a closed outline on any surface (give Off(surface, -.004) to let it lie a little deeper). The opening itself goes to the panel: holes=[closed(outline)]."""
    P = thin(np.concatenate([F(outline), F(outline)[:1]]), .06, 14)[:-1]; P = P if area(P) > 0 else P[::-1]; I = grow(P, -border) if border else P; a, b = P.min(0), P.max(0); us = even(a[0], b[0], h) if us is None else us; rows = list(even(a[1], b[1], h)) if rows is None else rows
    c.panel(S, [Loop([(np.concatenate([I, I[:1]]), 'flat')])], GLASSS, part, us, rows, edge=False)
    if border: c.strip(S.P(*P.T), S.P(*I.T), S.N(*P.T), S.N(*I.T), black, 'shell', close=True)
def blade(c, path, out, reach, st, part, back=.10, thick=.015, up=0.0):
    """Splitter or skirt: a thin blade along a path. out: outward directions, reach: how far it stands out (number or one per point), up: how much its inner edge rises."""
    n = len(path); r = np.broadcast_to(F(reach), (n,)); u = np.broadcast_to(F(up), (n,)); th = thick
    c.sweep(path, out, np.array([[(-back, 0), (q-.004, 0), (q, .003), (q, th-.004), (q-.006, th), (-back*.3, th+.006+k), (-back, th+.006+k)] for q, k in zip(r, u)]) if c.hi else np.array([[(-back, 0), (q, 0), (q-.006, th), (-back, th+k)] for q, k in zip(r, u)]), st, part, ang=30)
def ducktail(c, sk, u0, u1, high=.028, chord=.115, fade=.55, n=14, part='spoiler', st=PAINTS, piv=None, stripe=None, edge=None):
    """Lip on the rear edge of the deck, from the middle (u0) outwards to u1. It grows out of the deck: height and overhang run to nothing at its end and the last section dips under the skin. edge: style of its trailing edge (gloss black: one crisp line right across the car)."""
    u = np.linspace(u0, u1, n if c.hi else 4); uu = np.linspace(u0, u1, 300); u = np.sort(np.r_[u, [np.interp(x, sk.E(uu)[0][:, 0], uu) for r in stripe[:-2] for x in r]])[::1 if u1 > u0 else -1] if stripe and c.hi else u; v = (u-u0)/(u1-u0); e, m = sk.E(u); o = np.stack([m[:, 0], 0*u, m[:, 1]], -1); k = (1-step((v-fade)/(1-fade)))[:, None]; Y = F((0, 1, 0)); w = np.clip(k[:, 0]*1.3, 0, 1)**.6
    qa, qb = sk.qa(u), sk.qb(u); qm = lerp(qa, qb, .5); f0 = sk.P(u, qm); rb = sk.rb(sk.fold(u)); a, b = (sk.P(u, lerp(qm, qb+chord*t-rb, lerp(.03, 1, w))) for t in (1, .48)); a, b = (lerp(q, np.stack([e[:, 0], sk.H(e[:, 0], q[:, 2]), q[:, 2]], -1), step(w)[:, None]) for q in (a, b))      # sections straight along the car, so that a stripe runs on
    g = np.clip(k*2.2, 0, 1); g = g*g*(3-2*g); e = lerp(f0, e, g); on = Y*(.0004+.0008*np.clip(k*30, 0, 1))      # towards its end everything runs together in one point of the rounded edge
    S = [a-Y*.003*w[:, None], a+on*.7, b+Y*high*.30*k+on, e+o*.004*k+Y*high*k+on, e+o*(.001+.011*k)+Y*(high*1.02*k)+on*.5, e+o*(.001+.013*k)+Y*(high*.80*k-.002*g)+on*.4, sk.P(u, lerp(lerp(qa, qb, .5), qa-.012, g[:, 0]))+o*(.0014*np.minimum(1, k*8)-.0010)]
    S = S if c.hi else [S[1], S[3], S[6]]; G = np.stack(S, 1); c.piv[part] = list(piv or (0, float(e[0, 1])-.05, float(e[0, 2])-.2)); x = np.abs(G[:, len(S)//2, 0]); xm = (x[1:]+x[:-1])/2
    if c.lo: return c.grid(G, st, part, 50, look=(0, 1, .3))
    cols = np.ones(len(S)-1)
    if edge: cols[3:5] = 0; c.grid(G, edge, part, 50, look=(0, 1, .3), mask=np.tile(1-cols, (len(G)-1, 1)))
    if stripe is None: return c.grid(G, st, part, 50, look=(0, 1, .3), mask=np.tile(cols, (len(G)-1, 1)))
    on = np.any([(xm > a_) & (xm < b_) for a_, b_ in stripe[:-2]], 0); K = len(S)-1; side = stripe[-1]
    for mir, act in ((True, True),) if side is True else ((False, side == 'R'), ('L', side == 'L')):
        M = np.tile((on & act)[:, None], (1, K)); q = np.tile(cols > 0, (len(G)-1, 1)); c.grid(G, st, part, 50, look=(0, 1, .3), mask=~M & q, mirror=mir)
        if act: c.grid(G, stripe[-2], part, 50, look=(0, 1, .3), mask=M & q, mirror=mir)
def scoop(c, top, z0, z1, w=.186, high=.040, st=GLOSSB, part='extra', piv=None, below=.20):
    """Low bonnet scoop with an open mouth at the front (z0); it stands on the engine, so the bonnet needs an opening (lid hole=...) a little smaller than it."""
    l = z1-z0; zz = z0+l*F([0, .02, .14, .36, .67, .92, 1]); hh = high*F([.65, .85, 1, .9, .55, .18, .05]); ww = w*F([.946, .968, 1, 1, .968, .914, .86]); xx = np.linspace(0, 1, 6 if c.hi else 3)
    if c.lo: zz, hh, ww = zz[[0, 2, 6]], hh[[0, 2, 6]], ww[[0, 2, 6]]
    G = np.stack([np.stack([np.r_[xx*(b-.018), b-.004, b, b-.002], np.r_[top(xx*(b-.018), z)+h*(1-.12*xx**2), top(b-.004, z)+h*.80, top(b, z)+h*.45, top(b, z)-.004], np.full(len(xx)+3, z)], -1) for z, h, b in zip(zz, hh, ww)]); c.grid(G, st, part, 40, look=(0, 1, 0)); f = G[0]; x = f[:, 0]*.93; c.piv[part] = list(piv or (0, float(top(0, z0)), (z0+z1)/2))
    c.grid(np.stack([np.stack([x, top(x, z0+.025)-.006, 0*x+z0+(.035 if c.hi else -.002)], -1), np.stack([x, f[:, 1]-.007, 0*x+z0+(.04 if c.hi else -.001)], -1)], 1), GRILL, part, look=(0, 0, -1))
    if c.hi: c.grid(np.stack([f, f*[.93, 1, 1]+[0, -.007, .004], f*[.93, 1, 1]+[0, -.007, .05]]), st, part, 30, look=(0, .3, -1)); c.box((0, float(top(0, z1))-below, z0+.05), (w*.7, float(top(0, (z0+z1)/2))-.004, z1-.08), SATIN, part, .01)
def pipes(c, spots, y, z, r=.0435, part='shell', deep=.30, seg=14, st=CHROME):
    """Exhaust tips: spots = x positions, z = function x -> z of the bodywork there."""
    for x in spots:
        zz = float(z(x)); P = [(zz-deep, r*.92), (zz+.032, r), (zz+.032, r*.885), (zz-.06, r*.85), (zz-.06, 0)] if c.hi else [(zz-.05, r), (zz+.03, r), (zz+.03, 0)]; c.turn(P, seg if c.hi else 6, [st, st, STEEL, BLACK] if c.hi else [st, BLACK], part, (x, y, 0), 'z', flip=True, ang=50)
        c.meta.setdefault('exhaust', []); c.meta['exhaust'] += [[round(x, 3), y, round(zz+.05, 3)], [round(-x, 3), y, round(zz+.05, 3)]]
@inner
def ends(c, front=(-2.05, .19, .70), rear=(2.10, .24, .86), st=DARK, w=.70, muffler=True, wr=None):
    """What stands behind torn off bumpers. front: (z, low, high) of the radiator in its frame; rear: the back panel (half width wr, else w), and the silencer under it."""
    z, a, b = front; m = w-.10; c.cap([(0, a+.05, z), (m, a+.05, z), (m, b-.04, z), (0, b-.03, z)], (0, 0, -1), GRILL, 'shell'); c.box((m, a, z-.035), (w, b, z+.05), st, 'shell', taper=(.8, .8)); c.box((0, a, z-.03), (m, a+.06, z+.04), IRON, 'shell'); c.box((0, b-.05, z-.04), (m, b, z+.05), st, 'shell')
    if not c.mid: c.tube([(0, a+.17, z-.02), (m*.8, a+.17, z-.02), (m*.97, a+.24, z-.02), (m*.97, b-.10, z-.02)], .017, SATIN, 'shell', 6)
    z, a, b = rear; e = wr or w; c.cap([(0, a+.10, z), (e-.06, a+.10, z), (e, a+.16 if wr else b-.03, z), (e, b-.03, z), (0, b, z)] if wr else [(0, a+.10, z), (e-.06, a+.10, z), (e, b-.03, z), (0, b, z)], (0, 0, 1), st, 'shell')
    if muffler: c.box((.0, a-.05, z-.30), (.64, a+.11, z-.02), STEEL, 'shell', .03 if not c.mid else 0)
@inner
def beam(c, y, z, w=.66, part='shell'):
    """Crash beam behind a bumper, with its two boxes; z < 0 is the front."""
    if c.lo: return
    c.box((0, y-.06, z-.03), (w, y+.06, z+.03), ALU, part, .012 if not c.mid else 0); s = .16 if z < 0 else -.16; c.box((w*.62, y-.05, min(z, z+s)), (w*.76, y+.05, max(z, z+s)), IRON, part)

def bake(c, ao=True, rays=24, dist=1.1):
    """c.done() and wl's finish, but light passes through glass and lamp covers: they are left out while the shade in the corners is baked, else lamps and cabin turn black."""
    m = c.done()
    if not ao: return m.finish(ao=False, n16=True)
    fl = m.inner+[False]*(len(m.M)-len(m.inner)); k = np.array([a[0] in (GLASS, LENS_K) or b == 'decal' for a, b in zip(m.M, fl)]); h = np.array([b is True for b in fl])&~k; out = []
    h_ = h
    for on, a in ((~k&~h, True), (h, True), (k, False)):
        i = np.where(on)[0]
        if not len(i): continue
        q = Mesh(m.name)
        for f in ('P', 'N', 'C', 'M', 'C2', 'UV'): L = getattr(m, f); setattr(q, f, [L[j] for j in i])
        q.meta = m.meta; out.append(dict(q.finish(ao=a, rays=rays, dist=dist, n16=True), inner=on is h_))
    for o in out:      # tyres stay dark grey behind the bumper, floors, door panels and engine bays keep their colours when a car turns over or loses a part
        M, N, P = o['M'], o['N'], o['P']; lo = np.where(M[:, 0] == RUBBER, 230, np.where((N[:, 1] < -.5) & (P[:, 1] < .36), 125, np.where(M[:, 0] == CABIN_K, 205 if o['inner'] else 80, 120 if o['inner'] else 0))); o['A'] = np.maximum(o['A'], lo).astype(np.uint8)
    n = np.cumsum([0]+[len(o['P']) for o in out]); return dict(out[0], **{f: np.concatenate([o[f] for o in out]) for f in ('P', 'N', 'C', 'M', 'C2', 'UV', 'A')}, I=np.concatenate([o['I']+b for o, b in zip(out, n)]))
def run(make, names=None):
    """Command line of a car file: <out.bin> [--ao0 no baked shade, fast] [--facing faces that look inwards] [--count triangles per function] [--nolo the near car only]."""
    import time; t0 = time.time(); a = sys.argv; out = []
    for mk in (make if isinstance(make, (list, tuple)) else [make]):
        for lo in (False, True)[:1 if '--nolo' in a else 2]:
            c = mk(lo)
            if '--facing' in a: facing(c)
            if '--count' in a: [print(v, k) for k, v in sorted(c.who.items(), key=lambda x: -x[1])[:46]]
            n = sum(c.stat.values()); o = bake(c, '--ao0' not in a); out.append(o); print(c.name, n, 'triangles', len(o['P']), 'corners, box', o['P'].min(0).round(3), o['P'].max(0).round(3), '' if '--count' not in a else c.stat)
    write_pack(a[1], out); print(f'{time.time()-t0:.1f} s')
