"""TOTAL LOSS CLUB: what the two buses share (car_nightbus.py, car_bus.py). Built on the tools of kit_b.py (panels cut on a chart), with a surface of its own:

  Hull      the whole body, sill to roof, as ONE smooth ring of B-splines whose control polygon changes with height; its upper edge rolls into the roof (a height field).
            Chart (u, q): u = metres round the bus from the middle of the nose over the RIGHT side to the middle of the tail (L); q = height in metres, going on over the roof edge.
            On the flat sides u = z + constant. Negative u is the left side. Seen from outside, u gets SMALLER to the right on every side: text runs towards smaller u.
  BusCar    kit_b's Car, plus: with c.on('R'/'L') -> what is drawn (as the right half) lands on that side only; lit surfaces: the inside is really lit by the ceiling lamps (sum of
            the lamps with shadows, worked out here and stored as corner colours of the kind GLOW), so it glows softly behind dark glass at night in one draw call and without a light.
  pane      a sheet of bonded glass with its black printed border and a 5 mm sealing gap round it      leaf   door leaf: rubber, black frame, glass
  led       dot matrix text        vinyl  stuck-on lettering        bus_wheel  22.5 inch truck wheel, front or twin tyres at the rear        ear  hanging bus mirror
"""
from kit_b import *
import kit_b as KB
import contextlib
import car_tall_common as TC
from car_tall_common import pans, silencer, spine, exhaust, tip, card, sillplate, plate, DRUM, PAN1, PAN2, PAN3, PIPE, CASE, BRIGHT, SILL, BAY
write_pack = TC.writer(write_pack)      # tail and lamp lines, no black undersides

class Hull(Skin):
    def __init__(s, pts, top, bottom, ye, ra, rb, feats=(), yref=1.0, y0=.05, y1=3.1):
        """pts(y) -> right half of the control polygon [(x, z), ...] from the middle of the nose to the middle of the tail; the same number of points at every height."""
        lev = np.linspace(y0, y1, 90); T = []
        for y in lev: P = F(pts(y)); T.append(np.concatenate([P, P[-2:0:-1]*[-1, 1]]))
        s.lev = lev; s.co = CubicSpline(lev, np.stack(T), axis=0).c; s.n = s.co.shape[2]; s.yref = yref; s.feats = []
        t = np.linspace(-s.n/2, s.n/2, 12001); p = s._ev(t, np.full(len(t), yref))[0]; d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; d -= d[6000]; s.L = float(d[-1]); s._ut = CubicSpline(d, t)
        s.feats = list(feats); s.H = top; s.top = Field(top); e = (0, s.L); s.yb, s.ye, s.ra, s.rb = cf(bottom, e), cf(ye, e), cf(ra, e), cf(rb, e); s.M = s
        s._mu = np.linspace(0, s.L, 4000); s._mp = s._ev(s._ut(s._mu), np.full(4000, yref))[0]; s._tu = np.linspace(-.2, s.L+.2, 2600); s._tE = s.E(s._tu)[0][:, [0, 2]]
    def _ev(s, t, y):
        h = s.lev[1]-s.lev[0]; i = np.clip(((y-s.lev[0])/h).astype(int), 0, len(s.lev)-2); d = (y-s.lev[i])[:, None, None]; j = np.floor(t).astype(int); f = t-j; ix = (j[:, None]+np.arange(-1, 3))%s.n; c = s.co[:, i[:, None], ix]
        C = ((c[0]*d+c[1])*d+c[2])*d+c[3]; g = 1-f; W = np.stack([g**3, 3*f**3-6*f**2+4, 3*g**3-6*g**2+4, f**3], -1)/6; D = np.stack([-g*g, 3*f*f-4*f, -3*g*g+4*g, f*f], -1)/2; return (C*W[..., None]).sum(1), (C*D[..., None]).sum(1)
    def wrap(s, u): return np.mod(F(u)+s.L, 2*s.L)-s.L
    def at(s, u, y):
        """Point (x, z) and outward normal in plan."""
        u, y = np.broadcast_arrays(np.atleast_1d(F(u)), np.atleast_1d(F(y))); p, d = s._ev(s._ut(s.wrap(u)), y.astype(float)); n = unit(np.stack([d[:, 1], -d[:, 0]], -1))
        if s.feats: w = s.fold(u); o = sum(f(w, y, np.abs(p[:, 0]), p[:, 1]) for f in s.feats); p = p+n*o[:, None]
        return p, n
    def p(s, u): r = s.at(np.ravel(u), s.yref)[0]; return r if np.ndim(u) else r[0]
    def n_(s, u): r = s.at(np.ravel(u), s.yref)[1]; return r if np.ndim(u) else r[0]
    def at_z(s, z): return np.interp(z, s._mp[:, 1], s._mu)
    def at_x(s, x, tail=False): i = int(np.argmax(s._mp[:, 0] > s._mp[:, 0].max()-1e-6)); return float(np.interp(-x, -s._mp[i:, 0], s._mu[i:])) if tail else float(np.interp(x, s._mp[:i+1, 0], s._mu[:i+1]))
    def ring(s, u, y): p, _ = s.at(u, y); return np.stack([p[:, 0], np.broadcast_to(np.atleast_1d(F(y)), (len(p),)), p[:, 1]], -1)
    def E(s, u):
        u = np.atleast_1d(F(u)); y = s.ye(s.fold(u))
        for _ in range(4): p, n = s.at(u, y); y = s.H(p[:, 0], p[:, 1])
        p, n = s.at(u, y); return np.stack([p[:, 0], y, p[:, 1]], -1), n
    def Z(s, z): return float(s.at_z(z))
    def X(s, x, y=None, tail=False): return s.at_x(x, tail) if y is None else float(s.at_end(x, y, tail)[0, 0])

def mark(st, **k):
    """A copy of a style with extra marks (lit=True: lit by the lamps inside)."""
    s = tint(st)
    for a, b in k.items(): setattr(s, a, b)
    return s
def lit(col, k=1.0): s = Style(col, GLOW, .3, 1.0); s.lit = k; return s
def lamp(col): return Style(col, GLOW, .5, 1.0)
RUBB = Style('#0c0c0d', MATTE, .22)
srgb = lambda v: np.where(v > .0031308, 1.055*np.power(np.maximum(v, 1e-9), 1/2.4)-.055, 12.92*v)*255
lin_ = lambda c: np.where(F(c)/255 > .04045, ((F(c)/255+.055)/1.055)**2.4, F(c)/255/12.92)

KINDS['gap'] = dict(KINDS['gap'], r=.0008)      # a bus is seen from ten metres away: a rounded edge that mirrors the sun is a third of a pixel there and sparkles
class BusCar(Car):
    side = None; lights = (); shade = True; ambient = .10
    def rim(c, S, loop, st, part, *a, **k): return Car.rim(c, S, loop, tint(st, [v*.22 for v in st.col]) if st.kind in (PAINT, PAINT2) else st, part, *a, **k)      # painted edges are dark from the start, for the same reason
    @contextlib.contextmanager
    def on(c, s): o = c.side; c.side = s; yield; c.side = o
    def tri(c, P, N, st, part, mirror=True, col=None):
        if c.side and mirror:
            mirror = False; part = PI[part] if isinstance(part, str) else part
            if c.side == 'L': k = F([-1, 1, 1]); P, N, part = F(P)*k, F(N)*k, LEFT.get(part, part)
        Car.tri(c, P, N, st, part, mirror, col)
    def bake(c):
        """Colours for everything marked lit: the lamps [(p0, p1, strength)] seen from every corner, with shadows, times its own colour."""
        ix = [i for i, b in enumerate(c.bag) if getattr(b[2], 'lit', 0)]
        if not ix: return
        S = []; I = []
        for a, b, k in c.lights: n = max(1, round(np.linalg.norm(F(b)-F(a))/.55)); t = (np.arange(n)+.5)/n; S.append(lerp(F(a), F(b), t[:, None])); I += [k*np.linalg.norm(F(b)-F(a))/n]*n
        S = np.concatenate(S); I = F(I); T = []
        for i in ix:
            P, N, st, part, mir, col = c.bag[i]; T.append(P)
            if mir: T.append(P*[-1, 1, 1])
        T = np.concatenate(T); tree = BVHTree.FromPolygons([V(p) for p in T.reshape(-1, 3).tolist()], [(i*3, i*3+1, i*3+2) for i in range(len(T))]); memo = {}
        for i in ix:
            P, N, st, part, mir, col = c.bag[i]; p = P.reshape(-1, 3); n = unit(N.reshape(-1, 3)); d = S[None]-p[:, None]; r2 = (d**2).sum(-1); w = d/np.sqrt(r2)[..., None]; e = I*np.maximum((w*n[:, None]).sum(-1), 0)*np.maximum(w[..., 1], .05)/np.maximum(r2, .03)
            for j in range(len(p)):
                k = (round(p[j, 0], 2), round(p[j, 1], 2), round(p[j, 2], 2), round(n[j, 0], 1), round(n[j, 1], 1), round(n[j, 2], 1))
                if k not in memo:
                    o = np.argsort(-e[j])[:9]; m = e[j].copy(); q = V(p[j]+n[j]*.012)
                    if c.shade:
                        for a in o:
                            if m[a] > 1e-4 and tree.ray_cast(q, V(w[j, a]), max(.02, math.sqrt(r2[j, a])-.09))[0] is not None: m[a] *= .12
                    memo[k] = m.sum()
                e[j, 0] = memo[k]
            E = e[:, 0]+c.ambient*(.75+.25*n[:, 1]); L = lin_(st.col)[None]*(E*st.lit)[:, None]; L = L/np.maximum(1, L.max(1, keepdims=True)/.9); s2 = Style('#ffffff', GLOW, st.gloss, 1.0, st.smooth); c.bag[i] = (P, N, s2, part, mir, srgb(L).reshape(P.shape))
    def done(c): c.bake(); return Car.done(c)

# ------------------------------------------------------------------ outlines
def quad(lo, hi, a, b, ins=(0, 0, 0, 0), r=.01, n=3, h=.17):
    """Closed outline (anticlockwise) between two curves lo(u), hi(u) and two slanted ends a = (u at the bottom, u at the top), b likewise.
    ins: how much smaller at a, b, bottom, top. r: corner radius, or four (bottom a, bottom b, top b, top a). The same call with other ins and r gives an outline with the same number of points."""
    f = lambda v: v if callable(v) else (lambda u: np.full(np.shape(u), float(v)))
    lo, hi = f(lo), f(hi); r = [r]*4 if np.isscalar(r) else r; la, lb = float(lo(a[0])), float(lo(b[0])); ta, tb = float(hi(a[1])), float(hi(b[1])); eu = lambda e, l, t, q: e[0]+(e[1]-e[0])*(q-l)/(t-l)
    def corner(e, l, t, d, g, dq):      # the end line moved by d meets the curve g moved by dq
        q = float(g(e[0]))+dq
        for _ in range(12): u = eu(e, l, t, q)+d; q = float(g(u))+dq
        return F((u, q))
    A = corner(a, la, ta, ins[0], lo, ins[2]); B = corner(b, lb, tb, -ins[1], lo, ins[2]); C = corner(b, lb, tb, -ins[1], hi, -ins[3]); D = corner(a, la, ta, ins[0], hi, -ins[3])
    nb = max(2, round(abs(b[0]-a[0])/(h*Q['h']))); ns = max(2, round(abs(ta-la)/(h*Q['h'])))
    def curve(P0, P1, g, dq): u = np.linspace(P0[0], P1[0], 60); return np.stack([u, F(g(u))+dq], -1)
    E = [curve(A, B, lo, ins[2]), lerp(B[None], C[None], np.linspace(0, 1, 60)[:, None]), curve(C, D, hi, -ins[3]), lerp(D[None], A[None], np.linspace(0, 1, 60)[:, None])]; o = []
    for i, e in enumerate(E):
        s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(e, axis=0), axis=1))]; r0, r1 = min(r[i], s[-1]*.45), min(r[(i+1) % 4], s[-1]*.45); at = lambda x: np.stack([np.interp(x, s, e[:, 0]), np.interp(x, s, e[:, 1])], -1); k = nb if i % 2 == 0 else ns; o.append(at(np.linspace(r0, s[-1]-r1, k+1)))
        nx = E[(i+1) % 4]; s2 = np.r_[0, np.cumsum(np.linalg.norm(np.diff(nx, axis=0), axis=1))]; p2 = np.stack([np.interp(min(r[(i+1) % 4], s2[-1]*.45), s2, nx[:, 0]), np.interp(min(r[(i+1) % 4], s2[-1]*.45), s2, nx[:, 1])], -1); p0 = o[-1][-1]; w = .7071; t = np.linspace(0, 1, n+1)[1:-1, None]
        if n > 1: o.append(((1-t)**2*p0+2*w*t*(1-t)*e[-1]+t*t*p2)/((1-t)**2+2*w*t*(1-t)+t*t))
    return np.concatenate(o)
ring_ = lambda p: np.concatenate([p, p[:1]])
def loop_of(p, kind='flat', hole=False):
    """A Loop that keeps exactly these points."""
    l = Loop([(ring_(p), 'seam*')], hole); l.kind = [kind]*len(l.kind); K = KINDS[kind]; o, r = (0, 0) if Q['lo'] else (K['off'], K['r']); l.out = grow(l.p, -o); l.p = grow(l.nom, -o-r); return l

def pane(c, S, mk, part, border=(.05, .05, .05, .05), r=.045, r0=.006, glass=GLASSS, black=GLOSSB, frame='shell', gap='gap', h=.21, seal=0.0):
    """Bonded glass: black printed border with a sealing gap outside and the see-through sheet inside. mk(ins, r) -> outline (see quad). seal: width of a rubber lip round it."""
    if c.lo:
        p = mk((0, 0, 0, 0), .004); u = p.min(0), p.max(0); c.panel(S, [loop_of(p)], glass, part, even(u[0][0], u[1][0], h), list(even(u[0][1], u[1][1], h)), edge=False); return
    e = .0025 if gap else -.0005; o = mk((e,)*4, r0); lo = loop_of(o, gap or 'flat'); I = mk(border, r)
    if gap: c.rim(S, lo, black, frame, True, None)
    if seal: m = mk((seal,)*4, r0+.4*seal); s = lambda a, b, st: c.strip(S.P(*a.T), S.P(*b.T), S.N(*a.T), S.N(*b.T), st, frame, close=True); s(lo.p, m, RUBB); s(m, I, black)
    else: c.strip(S.P(*lo.p.T), S.P(*I.T), S.N(*lo.p.T), S.N(*I.T), black, frame, close=True)
    if glass is not None: a, b = I.min(0), I.max(0); c.panel(S, [loop_of(I)], glass, part, even(a[0], b[0], h), list(even(a[1], b[1], h)), edge=False)
    return I

# ------------------------------------------------------------------ writing
DOT = {'A': '0E11111F111111', 'B': '1E11111E11111E', 'C': '0E11101010110E', 'D': '1E11111111111E', 'E': '1F10101E10101F', 'F': '1F10101E101010', 'G': '0E11101711110F', 'H': '1111111F111111', 'I': '0E04040404040E', 'K': '11121418141211', 'L': '1010101010101F', 'M': '111B1515111111',
       'N': '11191915131311', 'O': '0E11111111110E', 'P': '1E11111E101010', 'R': '1E11111E141211', 'S': '0F10100E01011E', 'T': '1F040404040404', 'U': '1111111111110E', 'V': '11111111110A04', 'W': '11111115151B11', 'X': '11110A040A1111', 'Y': '11110A04040404', 'Z': '1F01020408101F', ' ': '00000000000000', '-': '0000001F000000', '.': '00000000000C0C',
       '0': '0E11131519110E', '1': '040C040404040E', '2': '0E11010204081F', '3': '1F02040201110E', '4': '02060A121F0202', '5': '1F101E0101110E', '6': '0608101E11110E', '7': '1F010204080808', '8': '0E11110E11110E', '9': '0E11110F01020C', '!': '04040404040004', '?': '0E110102040004'}
def led(c, S, text, u, q, pitch, st, part='shell', gap=1, dot=.80, run=False, mirror=False):
    """Dot matrix lettering. (u, q): upper left corner as one reads it; u gets smaller to the right. run: dots in a row become one bar (cheaper, for small or far text)."""
    A = []; x = 0
    for ch in text:
        rows = [int(DOT[ch][i*2:i*2+2], 16) for i in range(7)]; used = [b for b in range(5) if any(r & (16 >> b) for r in rows)]; a, b = (min(used), max(used)) if used else (0, 2)
        for j, r in enumerate(rows):
            on = [k for k in range(5) if r & (16 >> k)]
            while on:
                k = on.pop(0); e = k
                while run and on and on[0] == e+1: e = on.pop(0)
                A.append((x+k-a, x+e-a+1, j))
        x += b-a+1+gap
    if A and c.hi:
        A = F(A); d = (1-dot)/2; u0, u1, q1, q0 = u-(A[:, 0]+d)*pitch, u-(A[:, 1]-d)*pitch, q-(A[:, 2]+d)*pitch, q-(A[:, 2]+1-d)*pitch; K = [(u0, q0), (u1, q0), (u1, q1), (u0, q1)]; P = [S.P(a, b) for a, b in K]; N = S.N((u0+u1)/2, (q0+q1)/2); N3 = np.stack([N]*3, 1)
        c.tri(np.stack([P[0], P[1], P[2]], 1), N3, st, part, mirror); c.tri(np.stack([P[0], P[2], P[3]], 1), N3, st, part, mirror)
    elif A and c.lo: w = x*pitch; a = np.linspace(u-w, u, 5); b = [np.stack([a, 0*a+k], -1) for k in (q-pitch*6.3, q-pitch*.7)]; c.strip(S.P(*b[0].T), S.P(*b[1].T), S.N(*b[0].T), S.N(*b[1].T), tint(st, [v*.62 for v in st.col]), part, mirror)
    return x*pitch
FONT = '/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf'
def text2d(s, size, font=FONT, res=2, track=1.0):
    """Outline text as flat triangles: points (n, 2), triangles (m, 3), width."""
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.size = size; cu.resolution_u = res; cu.space_character = track; cu.font = bpy.data.fonts.load(font, check_existing=True); ob = bpy.data.objects.new('t', cu); me = ob.to_mesh(); bm = bmesh.new(); bm.from_mesh(me); ob.to_mesh_clear(); bpy.data.objects.remove(ob)
    bmesh.ops.triangulate(bm, faces=bm.faces); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.verts.index_update(); P = F([tuple(v.co)[:2] for v in bm.verts]); T = np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free(); return P, T, float(P[:, 0].max())
def vinyl(c, S, s, size, u, q, st, part='shell', lift=.0012, slant=0.0, align=0.0, res=2, track=1.0, mirror=False, font=FONT):
    """Stuck-on lettering, read from outside. (u, q): foot of its left end (align .5: middle, 1: right end)."""
    if c.lo: return
    P, T, w = text2d(s, size, font, res, track); U = np.stack([u-(P[:, 0]-w*align+P[:, 1]*slant), q+P[:, 1]], -1); X, N = S.P(*U.T), S.N(*U.T); X = X+N*lift; c.tri(X[T], N[T], st, part, mirror); return w
def decal(c, S, outline, st, part='shell', lift=.0012, h=.12, mirror=True):
    """A thin flat piece on a surface."""
    p = F(outline); p = p if area(p) > 0 else p[::-1]; a, b = p.min(0), p.max(0); c.panel(Off(S, lift), [loop_of(p)], st, part, even(a[0], b[0], h), list(even(a[1], b[1], h)), edge=False, mirror=mirror)

# ------------------------------------------------------------------ wheels
class Dish(Surf):
    """The face of a wheel: x = f(radius). Chart (a, b) = place across the wheel as seen from outside."""
    def __init__(s, O, prof, k=1): s.O = F(O); p = F(prof); s.f = CubicSpline(p[:, 0], p[:, 1])
    def P(s, a, b): a, b = F(a), F(b); return np.stack([s.O[0]+s.f(np.hypot(a, b)), s.O[1]+b, s.O[2]-a], -1)
    def N(s, a, b): return -Surf.N(s, a, b)
def bus_wheel(c, front, w=.285, R=.302, r=None, prof=None, holes=10, hole=(.205, .031, .030), face=None, lip=None, nut=None, hub=None, twin=None, seg=54, spin=0.0, cover=False, tyre_x=0.0, cap=None, lug=.1675):
    """22.5 inch truck wheel. front: the bolted plate bulges out; rear (twin = x of the inner tyre's middle): it lies deep inside and the hub of the axle stands in it.
    w: tyre width, R: outer radius of the rim, prof: plate [(radius, x), ...] from hub to rim, hole: (radius of the ring of hand holes, half size along, half size across), tyre_x: middle of the tyre from the pivot."""
    r = r or (c.r if front else c.r2); z = c.zF if front else c.zR; pn = 'wheelFR' if front else 'wheelRR'; O = F((c.tx, r, z)); T = O+F((tyre_x, 0, 0)); c.piv[pn] = [c.tx, r, z]; c.piv[pn[:-1]+'L'] = [-c.tx, r, z]; h = w/2; g = lambda t: lerp(R, r, t)
    face = face or Style('#a6a9ad', METAL, .74); lip = lip or Style('#c4c7ca', METAL, .86); nut = nut or CHROME; hub = hub or Style('#8d9094', METAL, .66); barrel = Style('#1a1b1d', METAL, .4); tr = Style('#464648', RUBBER, .2, 0); tw = Style('#323234', RUBBER, .34, 1.0); prof = prof or ([(0, .150), (.105, .150), (.165, .146), (.215, .126), (.262, .084), (.32, .03)] if front else [(0, -.052), (.105, -.050), (.17, -.050), (.21, -.040), (.262, -.004), (.32, .05)])
    if c.lo:
        if cover: x = float(Dish(O, prof).f(.1)); c.turn([(h*.80, R), (h*.95, lerp(R, r, .8)), (-h*.9, r)], 8, [tw, tr], pn, T, a0=.2); c.turn([(x, 0), (tyre_x+h*.80, R)], 8, tint(face, kind=MATTE), pn, O, a0=.2); return
        sg = 12; c.turn([(h*.90, R), (h*.94, g(.85)), (-h*.9, r)], sg, [tw, tr], pn, T, a0=.2); d = Dish(O, prof); c.turn([(float(d.f(.02)), 0), (tyre_x+h*.60, R*.86), (tyre_x+h*.90, R)], sg, [tint(face, kind=MATTE), lip], pn, O, a0=.2, ang=20)
        for i in range(holes if holes < 9 else 0): a = 2*math.pi*i/holes; e = F((0, math.sin(a), -math.cos(a))); v = F((0, math.cos(a), math.sin(a))); x = float(d.f(hole[0]))+.012; q = O+F((x, 0, 0)); c.cap([q+e*(hole[0]+b*hole[2])+v*(k*hole[1]) for k, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], (1, 0, 0), BLACK, pn)
        return
    side = [(h*.90, R-.003), (h*1.005, g(.24)), (h*1.0, g(.66)), (h*.90, g(.955)), (h*.68, r)]; back = [(h*.68, r), (-h*.84, r), (-h*.96, g(.80)), (-h*.96, R)]
    c.turn(side, seg, [tw]*3+[tr], pn, T, ang=60); c.turn(back, seg//2, [tr, tr, tw], pn, T, ang=60)
    xl = tyre_x+h*.90; c.turn([(xl-.002, R+.003), (xl+.002, R-.015), (xl-.050, R-.030)], seg, [lip, barrel], pn, O, flip=True, ang=50); xd = tyre_x-h*.75; c.turn([(xl-.050, R-.030), (xd, R-.030)], seg//2, barrel, pn, O, flip=True, ang=30)
    D = Dish(O, prof); Rd = R-.028; q = 2*math.pi/holes; circ = lambda R_, n: np.stack([R_*np.cos(np.linspace(0, 2*math.pi, n, endpoint=False)), R_*np.sin(np.linspace(0, 2*math.pi, n, endpoint=False))], -1); H = []; rh = .112
    for i in range(holes):
        a = q*i+spin; hr, hw, hh = hole[:3]; o = rounded([(hr-hh, -hw*.86), (hr+hh, -hw), (hr+hh, hw), (hr-hh, hw*.86)], min(hw, hh)*.9, 2); ca, sa = math.cos(a), math.sin(a); H.append(np.stack([o[:, 0]*ca-o[:, 1]*sa, o[:, 0]*sa+o[:, 1]*ca], -1))
    if cover: rh = .055
    ps = [loop_of(circ(Rd, seg)), loop_of(circ(rh, 20 if not cover else 12), hole=True)]+[loop_of(o[::-1], 'flat', True) for o in H]; k = np.linspace(-Rd, Rd, 2); lat = [circ(rr, n)*1.0 for rr, n in (((rh+hole[0]-hole[2])/2+.004, 24),)]; lat = np.concatenate(lat); U, Tq, _ = weave(ps, lat, .03, keep=.3); c.sheet(D, U, Tq, face, pn)
    x0 = D.P(np.array([Rd]), np.array([0.]))[0, 0]-O[0]; c.turn([(x0, Rd), (x0-.022, Rd-.001)], seg//2, barrel, pn, O)
    for o in () if cover else H: A = D.P(*o.T); c.strip(A, A-F((.016, 0, 0)), *([-unit(np.concatenate([np.zeros((len(o), 1)), (A-A.mean(0))[:, 1:]], 1))]*2), tint(face, [v*.55 for v in face.col]), pn, close=True)
    xb = min(float(D.f(hole[0])), float(D.f(R-.04)))-.050; c.turn([(xb, R-.030), (xb, 0)], 18, BLACK, pn, O, flip=True); None if cover else c.turn([(min(xd+.03, xb-.02), R-.03), (min(xd+.03, xb-.02), 0)], 12, DRUM, pn, O)
    x = float(D.f(rh)); cap = cap or hub
    if cover: c.turn([(x-.004, rh), (x+.004, rh-.006), (x+.004, 0)], 12, hub, pn, O, flip=True, ang=35)
    elif front: c.turn([(x, rh), (x+.010, rh-.004), (x+.014, rh-.016), (x+.034, rh-.028), (x+.044, rh-.056), (x+.044, 0)], 18, [hub, hub, hub, cap, cap], pn, O, flip=True, ang=35)
    else: c.turn([(x, rh), (x+.012, rh-.004), (x+.020, rh-.012), (x+.106, rh-.022), (x+.124, rh-.042), (x+.118, rh-.058), (x+.118, 0)], 18, [hub, hub, hub, hub, hub, IRON], pn, O, flip=True, ang=35)
    for i in range(0 if cover else 10): a = 2*math.pi*(i+.5)/10; y = float(D.f(lug)); c.turn([(y+.002, .0165), (y+.027, .0135), (y+.030, 0)], 6, nut, pn, O+F((0, lug*math.sin(a), lug*math.cos(a))), flip=True, ang=30)
    if not front and not cover:      # drive shaft bolts
        for i in range(8): a = 2*math.pi*i/8; c.turn([(x+.118, .008), (x+.126, 0)], 5, STEEL, pn, O+F((0, .036*math.sin(a), .036*math.cos(a))), flip=True, ang=30)
    if twin is not None:
        I = O+F((twin, 0, 0)); c.turn([(h*.95, R), (h*1.0, g(.6)), (h*.80, r), (-h*.84, r), (-h*.96, g(.8)), (-h*.96, R)], seg//2, [tw, tr, tr, tr, tw], pn, I, ang=60); c.turn([(twin+h*.95, R), (twin-h*.95, R-.02)], 18, barrel, pn, O, flip=True); c.turn([(twin-h*.7, R), (twin-h*.7, 0)], 14, BLACK, pn, O, flip=True)

# ------------------------------------------------------------------ parts of the body
def arch_trim(c, sk, a, wide=.058, out=.018, st=GLOSSB, part='shell', a0=-24, a1=204, n=25, lift=0.0, plain=False):
    """Raised trim round a wheel arch a = (z, y, radius)."""
    z0, y0, R = a; n = n if c.hi else 7 if plain else 13; t = np.linspace(a0, a1, n); pr = [(-.004, -.050), (-.003, out-.002), (wide*.55, out*.95), (wide-.003, out*.62), (wide, -.003)] if c.hi and not plain else [(-.004, -.045), (-.002, out), (wide-.003, out*.7), (wide, -.003)] if c.hi else [(-.004, 0), (wide, .004)]; G = []
    for d, o in pr: p = arc((z0, y0), R+d, a0, a1, n); q = sk.at_side(p[:, 0], np.maximum(p[:, 1], .02)); P, N = sk.P(*q.T), sk.N(*q.T); G.append(P+N*(o+lift))
    G = np.stack(G, 1); mid = F((float(G[..., 0].mean()), y0, z0)); c.grid(G, st, part, 38, look=lambda p: F((1.2, 0, 0))+unit(p-mid)*F((0, 1, 1))*.4 if c.hi else F((1, 0, 0)))
def wheelhouse(c, sk, a, inner, st=BLACK, k=17, part='shell'):
    """Dark box behind an arch; inner: x of its inner wall."""
    z0, y0, R = a; k = k if c.hi else 5; t = np.radians(np.linspace(-21, 201, k)); ca, sa = np.cos(t), np.sin(t); q = sk.at_side(z0+R*ca, np.maximum(y0+R*sa, .12)); xo = sk.P(*q.T)[:, 0]-(.012 if c.hi else .012); g = np.stack([np.stack([lerp(xo, inner, s), y0+(R+.012)*sa, z0+(R+.012)*ca], -1) for s in ((0, .5, 1) if c.hi and k > 12 else (0, 1))])
    c.grid(g, st, part, look=lambda p: F((0, y0, z0))-p*[0, 1, 1]); c.cap(g[-1], (1, 0, 0), st, part)
def ear(c, at, root, w=.19, h=.40, d=.115, yaw=.20, st=PAINTS, arm=GLOSSB, mids=(), part='mirrorR', seg=14, r=.020):
    """Bus mirror hanging from an arm. at: middle of the housing, root: where the arm stands on the body, mids: points in between."""
    at, root = F(at), F(root); a = np.linspace(0, 2*math.pi, seg if c.hi else 8, endpoint=False)+.2; ex = lambda v, p: np.sign(v)*np.abs(v)**p; O = np.stack([ex(np.cos(a), .60)*w/2, ex(np.sin(a), .55)*h/2], -1); cy, sy = math.cos(yaw), math.sin(yaw)
    def row(s, z): q = np.stack([O[:, 0]*s[0], O[:, 1]*s[1], np.full(len(O), z)], -1); return at+np.stack([q[:, 0]*cy+q[:, 2]*sy, q[:, 1], -q[:, 0]*sy+q[:, 2]*cy], -1)
    L = [((.97, .985), d*.50), ((1, 1), d*.40), ((.97, .985), -d*.05), ((.82, .91), -d*.33), ((.50, .70), -d*.48), ((.02, .02), -d*.52)] if c.hi else [((1, 1), d*.45), ((.98, .98), 0), ((.5, .7), -d*.5)]
    c.grid(np.stack([row(*l) for l in L]), st, part, 60, wv=True)
    n = F((sy, 0, cy))
    if c.hi: c.grid(np.stack([row((.97, .985), d*.50), row((.89, .945), d*.44)]), GLOSSB, part, 30, wv=True, look=n); g = row((.89, .945), d*.44); c.cap(g, n, Style('#b9c6cc', METAL, 1.0), part)
    else: c.cap(row((1, 1), d*.45), n, Style('#6f787c', METAL, .9), part); c.cap(row((.5, .7), -d*.5), -n, st, part)
    p = bend([root]+[F(m) for m in mids]+[at+F((0, h*.42, -d*.1))], 9 if c.hi else 4); c.tube(p, np.linspace(r*1.35, r, len(p)), arm, part, 8 if c.hi else 4)
    if c.hi: c.turn([(-.012, r*2.2), (.012, r*2.0), (.012, 0)], 12, arm, part, root, 'y', flip=True)
def loft(c, secs, st, part='shell', ang=35, ends=True, mirror=False, look=None):
    """Skin over closed sections (n, 3) with the same number of points, ends closed."""
    G = F(secs); c.grid(G, st, part, ang, wv=True, mirror=mirror, look=look)
    if ends: t0, t1 = unit(G[0].mean(0)-G[1].mean(0)), unit(G[-1].mean(0)-G[-2].mean(0)); c.cap(G[0], t0, st, part, mirror); c.cap(G[-1], t1, st, part, mirror)
def pod_box(c, sk, z0, z1, x, h, st, part='shell', r=.05, slope=(.16, .16), lean=.05, base=-.02, h_=.16, top_st=None, nx=8):
    """A low cover on the roof: rounded edges, sloping ends, its foot follows the roof. Even mesh on top."""
    if c.lo:
        f = sk.H; G = F([[(s*x_, float(f(np.array([0.]), np.array([z]))[0])+y, z) for s, x_, y in ((-1, x, 0), (-1, x-lean, h*k), (1, x-lean, h*k), (1, x, 0))] for z, k in ((z0, 0), (z0+slope[0], 1), (z1-slope[1], 1), (z1, 0))]); c.grid(G, st, part, 20, mirror=False, look=lambda p: (p-F((0, 2.4, (z0+z1)/2)))*F((1, 1, .12))); return
    f = sk.H; zz = np.r_[z0, z0+slope[0]*.55, z0+slope[0], even(z0+slope[0], z1-slope[1], h_ if c.hi else 9.0)[1:-1], z1-slope[1], z1-slope[1]*.55, z1]; hh = np.r_[0.02, .72, 1, np.ones(len(zz)-6), 1, .72, .02]; rows = []; xs = np.linspace(-1, 1, nx+1 if c.hi else 2)
    for z, k in zip(zz, hh):
        a = x-lean*k; q = [(-x, base)]+([(-a-.006, h*k-r*k), (-a+r*.35, h*k-r*.28*k)] if c.hi else [(-a, h*k-.01)])+[(v*(a-r), h*k) for v in xs]+([(a-r*.35, h*k-r*.28*k), (a+.006, h*k-r*k)] if c.hi else [(a, h*k-.01)])+[(x, base)]; q = F(q); y = f(q[:, 0]*0, 0*q[:, 0]+z); rows.append(np.stack([q[:, 0], y+q[:, 1], 0*q[:, 0]+z], -1))
    c.grid(np.stack(rows), st, part, 34, mirror=False, look=lambda p: (p-F((0, 2.4, (z0+z1)/2)))*F((1, 1, .12)))
def pod_side(c, sk, x, h, z0, z1, y0, y1, st=GRILL, r=.045, lean=.05):
    """A long grille in both flanks of a pod_box."""
    f = lambda y: x-(lean-.006)*(y+.02)/(h-r+.02)+.004; Y = lambda z: float(sk.H(np.array([0.]), np.array([z]))[0]); [c.cap([(s*f(y), Y(z)+y, z) for y, z in ((y0, z0), (y0, z1), (y1, z1), (y1, z0))], (s, .3, 0), st, 'shell', False) for s in (1, -1)]
def fan(c, x, z, y, r, st=None):
    """Roof fan: ring, dark hole with a grid over it, hub."""
    st = st or SATIN; c.turn([(y-.004, r*1.10), (y+.010, r*1.07), (y+.012, r*1.0), (y+.002, r*.97)], 16, st, 'shell', (x, 0, z), 'y', flip=True, mirror=False, ang=40); c.turn([(y+.003, r*.98), (y+.003, 0)], 16, Style('#0c0c0e', GRILLE_K, .5, 16/255), 'shell', (x, 0, z), 'y', flip=True, mirror=False); c.turn([(y+.004, r*.26), (y+.010, 0)], 10, st, 'shell', (x, 0, z), 'y', flip=True, mirror=False)

def plate_(c, x0, x1, y0, y1, z, n):
    """Dark bulkhead behind lamps and bumpers."""
    c.cap([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], (0, 0, n), DARK, 'shell')
def belly(c, s, y=.28):
    """Underside, cut out at the wheels."""
    for z0, z1, x in ((-4.75, s['A'][0][0]-.62, 1.06), (s['A'][0][0]-.62, s['A'][0][0]+.62, .54), (s['A'][0][0]+.62, s['A'][1][0]-.62, 1.19), (s['A'][1][0]-.62, s['A'][1][0]+.62, .54), (s['A'][1][0]+.62, 4.75, 1.06)): c.grid(F([[(a, y, z) for a in (0, x)] for z in (z0, z1)]), BLACK, 'shell', look=(0, -1, 0))
# ------------------------------------------------------------------ inside
SHELL_, CLOTH_, POLE = lit('#343a43'), lit('#2a3f7a'), lit('#d8a21a')
def pseat(c, x, z, y, face=-1, w=.44, shell=SHELL_, cloth=CLOTH_, pole=POLE, leg=True, grip=True, mirror=False):
    """Bus seat for one: (x, z) middle of the cushion, y floor. face -1 looks forward."""
    f = -face; h = .43; hw = w/2
    def slab(rows, st, t):      # cushion and back as rounded plates: rows (z, y, half width), t: thickness vector
        G = []
        for (zz, yy, b), (tz, ty) in zip(rows, t): p = F([(-b, 0, 0), (-b*.82, 1, 0), (b*.82, 1, 0), (b, 0, 0)]); G.append(np.stack([x+p[:, 0], y+yy+p[:, 1]*ty, z+f*(zz+p[:, 1]*tz)], -1))
        return np.stack(G)
    cu = [(-.22, h-.02, hw*.92), (-.19, h+.01, hw), (.12, h+.0, hw), (.19, h+.03, hw)]; ba = [(.16, h-.02, hw), (.205, h+.22, hw), (.255, h+.50, hw*.98), (.27, h+.60, hw*.72)]
    for rows, tk, look in ((cu, [(0, .028)]*4, (0, 1, 0)), (ba, [(-.03, .004)]*4, (0, .1, -f))): c.grid(slab(rows, None, tk), cloth, 'shell', 25, look=look, mirror=mirror)
    b = F([[(x-hw*k, y+yy, z+f*(zz+.045)), (x+hw*k, y+yy, z+f*(zz+.045))] for zz, yy, k in ((-.20, h-.07, .9), (.17, h-.05, 1), (.205, h+.22, 1), (.255, h+.50, .98), (.262, h+.60, .72))]); c.grid(b, shell, 'shell', 25, look=lambda p: F((0, -.5, f))+0*p, mirror=mirror)
    if grip: c.tube([(x-hw*.62, y+h+.58, z+f*.275), (x-hw*.58, y+h+.67, z+f*.285), (x+hw*.58, y+h+.67, z+f*.285), (x+hw*.62, y+h+.58, z+f*.275)], .014, pole, 'shell', 3, mirror=mirror)
    if leg: c.box((x-.03, y, z-.05), (x+.03, y+h-.03, z+.05), shell, 'shell', mirror=mirror)
def pseat2(c, x, z, y, face=-1, w=.43, shell=SHELL_, cloth=CLOTH_, pole=POLE):
    """The same seat for the far lanes of life: 22 triangles."""
    f = -face; h = .43; q = lambda R_, st, look: c.grid(F([[(x-w/2*k, y+yy, z+f*zz), (x+w/2*k, y+yy, z+f*zz)] for zz, yy, k in R_]), st, 'shell', 25, look=look, mirror=False)
    q([(-.22, h, .95), (.17, h+.01, 1), (.215, h+.22, 1), (.27, h+.60, .80)], cloth, lambda p: F((0, .6, -f))+0*p); q([(-.20, h-.06, .95), (.19, h-.06, 1), (.245, h+.22, 1), (.30, h+.60, .80)], shell, lambda p: F((0, -.4, f))+0*p); abs(x) < .7 and c.box((x-.03, y, z-.04), (x+.03, y+h-.04, z+.04), shell, 'shell', mirror=False)
    q([(.27, h+.60, .8), (.27, h+.64, .8)], pole, (0, 0, -f)); q([(.30, h+.60, .8), (.30, h+.64, .8)], pole, (0, 0, f))
def fresh(o, least=.66):
    """The faces of the wheels look out of a deep black arch: their baked shade alone would swallow them. Keeps it above `least` where they face outwards. Also evens out the shade on the flanks."""
    y, nx = o['P'][:, 1], np.abs(o['N'][:, 0]); f = (o['M'][:, 0] == PAINT) & (nx > .6) & (o['C'].min(1) > 200); o['A'][f] = (255*lerp(.70, 1.0, step((y[f]-.20)/.85))).astype(np.uint8)      # long flat flanks: an even fall of light instead of the spots that rays leave beside arches and seams
    m = (o['M'][:, 3] >= 10) & (o['M'][:, 3] <= 13) & (np.abs(o['N'][:, 0]) > .20) & (o['C'].max(1) > 60); o['A'][m] = np.maximum(o['A'][m], int(255*least)); return o
def rod(c, a, b, st=None, r=.017, seg=5): c.tube([a, b], r, st or POLE, 'shell', seg, mirror=False)

def inside(c, s, seat=None, wall='#9aa1a8', ceil='#e9e9e4', floor='#4d535b', seats=(), doors=(), poles=(), rails=True, step=.55, plat=1.98, back=4.62, deck=1.24, line=(-3.55, 4.55), lines_x=.64, guide=None, cab=True, k=.55, wall2=None, xw=1.15, wl=1.165, xs=5):
    """Everything between the panes, for the right half and the left: floor with its steps, wheel boxes, side walls, window posts, coved ceiling with light lines, seats, poles.
    seats: [(x, z, floor height or None)], doors: [(side, z0, z1)] where the wall is open to the floor, poles: [(x, z)], k: strength of the light lines per metre."""
    W, W2, Cg, Fl = lit(wall), lit(wall2 or '#5b636c'), lit(ceil), lit(floor); y0 = s['floor']; y1 = y0+.25; y2 = .95; zs = plat; z2 = 3.46; hc, hx = 2.60, 2.455; fz = -4.72
    ev = lambda a, b, h=step: np.linspace(a, b, max(1, round((b-a)/h))+1); flat = lambda x0, x1, z0, z1, y, st, up=1, nx=2: c.grid(F([[(x, y, z) for z in ev(z0, z1)] for x in np.linspace(x0, x1, nx+1)]), st, 'shell', 20, look=(0, up, 0))
    zf0, zf1, zr0, zr1 = s['A'][0][0]-.61, s['A'][0][0]+.61, s['A'][1][0]-.61, s['A'][1][0]+.61; xb = .54; tag = [(a[0]-.56, min(a[0]+.56, back-.01)) for a in s['A'][2:]]      # a third axle under the last bench
    flat(0, xb, fz, zs, y0, Fl); flat(xb, xw, zf1, zs, y0, Fl, nx=2); flat(xb, xw, fz, zf0, y0, Fl, nx=1); flat(0, xb, zs, z2, y1, Fl); flat(xb, xw, zs, zr0, y1, Fl, nx=1); flat(0, xw, zr1 if zr1 < z2 else z2, back, y2, Fl) if zr1 >= z2 else (flat(xb, xw, zr1, z2, y1, Fl, nx=1), flat(0, xw if not tag else xb, z2, back, y2, Fl)); tag and flat(xb, xw, z2, tag[0][0], y2, Fl, nx=1)
    for z, a, b in ((zs, y0, y1), (z2, y1, y2)): c.grid(F([[(x, a, z), (x, b, z)] for x in (0, .55, xw)]), W2, 'shell', look=(0, 0, -1))
    for z0, z1, y in [(zf0, zf1, y0), (zr0, zr1, y1)]+[(a, b, y2) for a, b in tag]:      # wheel boxes
        t = 1.075; c.grid(F([[(xb, y, z), (xb, t, z)] for z in ev(z0, z1)]), W2, 'shell', look=(-1, 0, 0)); c.grid(F([[(xb, t, z), (xw, t, z)] for z in ev(z0, z1)]), W2, 'shell', look=(0, 1, 0)); [c.cap([(xb, y, z), (xw, y, z), (xw, t, z), (xb, t, z)], (0, 0, n), W2, 'shell') for z, n in ((z0, -1), (z1, 1))]
    for sd in ('R', 'L'):
        with c.on(sd):
            a = fz; cuts = sorted([(d[1], d[2], 0) for d in doors if d[0] == sd]+[(zf0, zf1, 1), (zr0, zr1, 1)]+[(a, b, 1) for a, b in tag])+[(back, back, 0)]
            for d0, d1, box in cuts:
                if box: c.grid(F([[(xw, 1.07, z), (xw-.01, wl-.03, z), (xw+.045, wl, z)] for z in (d0, d1)]), W, 'shell', 30, look=(-1, .2, 0))
                if d0-a > .1: c.grid(F([[(xw, y0 if a < zr1-.01 else .79, z), (xw, .80, z), (xw-.01, wl-.03, z), (xw+.045, wl, z)] for z in ev(a, d0)]), W, 'shell', 30, look=(-1, .2, 0))
                a = d1
    c.grid(F([[(xw+.03, hx-.03, z), (xw-.02, hx-.02, z), (lines_x+.07, hc-.025, z), (lines_x+.05, hc, z), (lines_x-.05, hc, z), (lines_x-.07, hc-.012, z), (0, hc, z)] for z in ev(-4.50, back+.12, .8)]), Cg, 'shell', 28, look=(0, -1, 0)); c.grid(F([[(x, hc-.01, z) for z in (-4.88, -4.50)] for x in (0, .5, 1.0)]), Cg, 'shell', look=(0, -1, 0))
    for sx in ((1, -1)): z = ev(line[0], line[1], 1.3); c.grid(F([[(sx*(lines_x-.022), hc-.004, a), (sx*(lines_x+.022), hc-.004, a)] for a in z]), WHITE_L, 'shell', look=(0, -1, 0), mirror=False)
    c.lights = [((sx*lines_x, hc-.05, line[0]), (sx*lines_x, hc-.05, line[1]), k) for sx in (1, -1)]
    if guide: c.lights += [((sx*.27, y0+.10, -3.0), (sx*.27, y0+.10, zs), k*.05) for sx in (1, -1)]; [c.grid(F([[(sx*.262, y0+.004, a), (sx*.278, y0+.004, a)] for a in (-2.9, zs-.02)]), guide, 'shell', look=(0, 1, 0), mirror=False) for sx in (1, -1)]
    c.grid(F([[(x, y, back+.02) for y in (y2, 1.45)] for x in np.linspace(0, xw, 3)]), W2, 'shell', look=(0, 0, -1)); c.grid(F([[(x, 1.45, back), (x, 1.45, 5.13-.32*(x/xw)**4)] for x in np.linspace(0, xw, 6)]), W2, 'shell', look=(0, 1, 0))
    for z in s.get('posts', ()):      # posts between the panes
        sd, z = z if isinstance(z, tuple) else (None, z)
        with c.on(sd): c.grid(F([[(xw+.06, y, z-.045), (xw+.02, y, z-.035), (xw+.02, y, z+.035), (xw+.06, y, z+.045)] for y in (wl-.01, 1.8, hx-.02)]), W2, 'shell', 25, look=(-1, 0, 0))
    for x, z, y in seats: y = (y0 if z < zs else y1 if z < z2-.2 else y2) if y is None else y; pseat(c, x, z, y, leg=abs(x) < .7) if seat is None else seat(c, x, z, y)
    for x, z in poles: yb = y0 if z < zs else y1 if z < z2 else y2; rod(c, (x, yb, z), (x, hc, z))
    if rails:
        for sx in (1, -1): rod(c, (sx*.40, 2.23, -2.9), (sx*.40, 2.23, 3.2)); [rod(c, (sx*.40, 2.23, z), (sx*.40, hc, z), r=.012, seg=4) for z in (-2.9, -.9, 1.2, 3.2)]
WHITE_L = lamp('#fff4e4')
def straps(c, zs, x=.40, y=2.23, st=None):
    """Hanging straps along the rails."""
    st = st or lit('#2a2c30')
    for z in zs:
        for sx in (1, -1):
            c.cap([(sx*x, y, z-.014), (sx*x, y, z+.014), (sx*x, y-.17, z+.012), (sx*x, y-.17, z-.012)], (1, 0, 0), st, 'shell', False); c.cap([(sx*x, y, z-.014), (sx*x, y, z+.014), (sx*x, y-.17, z+.012), (sx*x, y-.17, z-.012)], (-1, 0, 0), st, 'shell', False)
            q = [(sx*x, y-.17-.045+.05*math.sin(a), z+.055*math.cos(a)) for a in np.linspace(0, 2*math.pi, 8)]; c.tube(q, .010, st, 'shell', 3, mirror=False)
def tub_(c, x, y0, y1, z0, z1, st, mouth):
    """Open box behind a flap. mouth: +1 opens to the back, -1 to the front."""
    zi = z0 if mouth > 0 else z1; ev = lambda a, b, h: np.linspace(a, b, max(1, round(abs(b-a)/h))+1)
    c.grid(F([[(a, y, zi) for y in (y0, y1)] for a in ev(0, x, .4)]), st, 'shell', look=(0, 0, mouth)); c.grid(F([[(x, y, z) for y in (y0, y1)] for z in (z0, z1)]), st, 'shell', look=(-1, 0, 0)); c.grid(F([[(a, y0, z) for a in (0, x)] for z in (z0, z1)]), st, 'shell', look=(0, 1, 0)); c.grid(F([[(a, y1, z) for a in (0, x)] for z in (z0, z1)]), st, 'shell', look=(0, -1, 0))
def powerpack(c, z, y, col='#8f1d14', w=.62):
    """The engine across the tail: block, ribbed cover, fan, pipes, tank."""
    c.box((-w, y, z-.34), (w*.55, y+.34, z-.12), IRON, 'shell', .03, mirror=False); c.box((-w*.95, y+.34, z-.33), (w*.5, y+.48, z-.18), Style(col, MATTE, .7), 'shell', .03, mirror=False, taper=(.95, .8))
    for i in range(6): x = -w*.8+i*w*.24; c.tube([(x, y+.36, z-.13), (x, y+.28, z-.05), (x+.05, y+.12, z-.05)], .032, ALU, 'shell', 6, mirror=False)
    c.tube([(-w*.85, y+.11, z-.05), (w*.75, y+.11, z-.05), (w*.98, y+.24, z-.10), (w*.98, y+.44, z-.22)], .055, STEEL, 'shell', 8, mirror=False); c.turn([(z-.02, .15), (z-.10, .16), (z-.10, 0)], 14, STEEL, 'shell', (w*.86, y+.30, 0), 'z', mirror=False, flip=False); c.turn([(-.16, .10), (.16, .10), (.16, 0)], 12, Style('#c9ccc8', MATTE, .5), 'shell', (-w*.45, y+.58, z-.30), 'x', mirror=False, flip=True)

def tape(c, S, path, w, st, part='shell', lift=.001, mirror=True):
    """A flat strip along a line on the chart: vinyl, or black behind a gap (lift < 0)."""
    p = F(path); P, N = S.P(*p.T), S.N(*p.T); s = unit(np.cross(N, unit(np.gradient(P, axis=0)))); P = P+N*lift; c.strip(P-s*w/2, P+s*w/2, N, N, st, part, mirror)
def lo_top(c, sk, cap, us, part='shell', mid=(.5,)):
    """Far version of the roof edge and the roof: even bands, no loose triangles."""
    w = sk.fold(us); rows = [cap(w), sk.qa(us)]+[lerp(sk.qa(us), sk.qb(us), m) for m in mid]+[sk.qb(us)]; P = [sk.P(us, q) for q in rows]; N = [sk.N(us, q) for q in rows]
    for i in range(len(rows)-1): c.strip(P[i], P[i+1], N[i], N[i+1], PAINTS, part)
    M = P[-1]*[0, 0, 1]; M[:, 1] = sk.H(M[:, 0], M[:, 2]); c.strip(P[-1], M, N[-1], np.broadcast_to(F((0, 1, 0)), M.shape), PAINTS, part)
def true(S, p, h, tol=.002):
    """Fewest points of a line on the chart that stay within tol of the real curve on the body. thin() only sees the chart, where a corner of the bus is straight: two panels then cut it differently and one looks in between them."""
    p = F(p); X = S.P(*p.T); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(X, axis=0), axis=1))]; o = [0]; i = 0; n = len(p)
    while i < n-1:
        j = i+1
        while j+1 < n and d[j+1]-d[i] <= h:
            a, b = X[i], X[j+1]; e = b-a; q = X[i+1:j+1]-a; t = np.clip(q@e/max(e@e, 1e-12), 0, 1)
            if np.linalg.norm(q-t[:, None]*e, axis=1).max() > tol: break
            j += 1
        o.append(j); i = j
    return p[o]
def TrueLoop(S, pieces, h, tol=.002, **k):
    """kit_b's Loop, its lines thinned by true()."""
    if Q['lo']: return Loop(pieces, h=h, **k)
    o = KB.thin; KB.thin = lambda p, h_, a: true(S, p, h, tol)
    try: return Loop(pieces, h=h, **k)
    finally: KB.thin = o
def backing(c, S, lines, st=None, d=.013, w=.034, h=.9):
    """Black behind the sealing gaps, so that no light from inside shines through them."""
    if c.hi: [tape(c, S, true(S, p, h, .004), w, st or BLACK, lift=-d) for p in lines]
def lining(c, S, pieces, d, st, part='shell', h=.30, mirror=True):
    """Inner side of a piece of the skin: the same outline, d metres in, seen from inside."""
    if c.lo: return
    l = pieces if isinstance(pieces, Loop) else Loop(between([(p, 'flat') for p in pieces]), h=h); a, b = l.p.min(0), l.p.max(0); L, sp = lattice(even(a[0], b[0], h), even(a[1], b[1], h)); U, T, _ = weave([l], L, sp); c.sheet(Off(S, -d), U, T, st, part, mirror, True)
