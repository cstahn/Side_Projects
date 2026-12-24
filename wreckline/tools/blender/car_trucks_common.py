"""Shared pieces of the three trucks (car_tusk.py, car_highchair.py, car_towtruck.py) on top of kit_b:
flat and dished surfaces, shaped wheel arches and flares, knobbly tyres with real blocks, truck wheels, dampers with springs, frame rails, steel bumpers, LED bars, letters, the driver.
Space as in kit_b: x right, y up, front -z, metres; the right half is drawn, tri() mirrors it."""
from kit_b import *
import time
KINDS.update(win=dict(off=0, r=.006, steps=1, deep=.030, st=None), lip=dict(off=0, r=.004, steps=0, deep=.022, st=None), plate=dict(off=.0015, r=.004, steps=0, deep=.010, st='dark'))
GLYPH.update({'B': '00-04-14-23-12-02 12-21-10-00', 'D': '00-04-14-23-21-10-00', 'G': '24-04-00-20-22-12', 'J': '24-20-00-01', 'Q': '00-04-24-20-00 11-20'})      # letters kit_b has no need of
TREAD = Style('#262627', RUBBER, .2, 1.0); WALL = Style('#2a2a2c', RUBBER, .34, 1.0); STEELB = Style('#141517', METAL, .42); FRAME = Style('#1b1c1f', MATTE, .42); ZINC = Style('#a4a7ab', METAL, .55); RED = Style('#b3130f', MATTE, .7); YEL = Style('#d9a514', MATTE, .72)

class Truck(Car):
    """Car whose boxes belong to the shell unless told otherwise; its far version is a little coarser than the kit's."""
    def __init__(c, name, lo=False, **k):
        Car.__init__(c, name, lo, **k)
        if lo: Q.update(h=5.0, ang=2.6)
    def box(c, lo, hi, st, part='shell', r=.0, mirror=True, **k): Car.box(c, lo, hi, st, part, r if c.hi else 0, mirror, **k)

# ------------------------------------------------------------------ surfaces
class Plane(Surf):
    """Flat surface through o; chart axes U and W (vectors). Its normal is W x U (so U = rearwards (0,0,1), W = up looks to the right side)."""
    def __init__(s, o, U, W): s.o, s.U, s.W = F(o), unit(U), unit(W); s.n = unit(np.cross(s.W, s.U))
    def P(s, a, b): a, b = np.broadcast_arrays(F(a), F(b)); return s.o+a[..., None]*s.U+b[..., None]*s.W
    def N(s, a, b): return np.broadcast_to(s.n, (*np.broadcast(F(a), F(b)).shape, 3)).copy()
class Dish(Surf):
    """Round face of a wheel, looking to +x: height x = prof(radius) over the chart (z, y) round O."""
    def __init__(s, O, prof): s.O = F(O); s.f = cf(prof)
    def P(s, a, b): a, b = np.broadcast_arrays(F(a), F(b)); return s.O+np.stack([s.f(np.hypot(a, b)), b, a], -1)
def flat_panel(c, pl, outline, st, part, kind='gap', holes=(), h=.075, mirror=True, back=None, thick=.02, lines=()):
    """Panel on a Plane (or any Surf) with an even mesh, so that dents fold it. outline, holes: closed polygons in chart metres."""
    q = F(outline); a, b = q.min(0), q.max(0); return c.panel(pl, [closed(q, kind, False)]+list(holes), st, part, even(a[0], b[0], h), list(even(a[1], b[1], h)), lines=lines, mirror=mirror, back=back, thick=thick)
def rect(a0, b0, a1, b1, r=0.0, n=4): q = [(a0, b0), (a1, b0), (a1, b1), (a0, b1)]; return rounded(q, r, n) if r else F(q)
def circle(r, n, a0=0.0, at=(0, 0)): t = np.linspace(0, 2*math.pi, n, endpoint=False)+a0; return np.stack([at[0]+r*np.cos(t), at[1]+r*np.sin(t)], -1)
def bx(c, at, size, st, part='shell', r=.0, mirror=True, **k):
    """Box by its middle and size."""
    at, s = F(at), F(size)/2; c.box(at-s, at+s, st, part, r, mirror, **k)
def trim(P, x0, y0, x1, y1):
    """A convex polygon cut to a rectangle (empty list if nothing is left)."""
    for ax, v, s in ((0, x0, 1), (0, x1, -1), (1, y0, 1), (1, y1, -1)):
        o = []
        for i in range(len(P)):
            a, b = P[i], P[(i+1) % len(P)]; ha, hb = (a[ax]-v)*s, (b[ax]-v)*s
            if ha >= 0: o.append(a)
            if ha*hb < 0: o.append([lerp(p, q, ha/(ha-hb)) for p, q in zip(a, b)])
        P = o
    return P
def slab(c, pts, dirv, st, part='shell', mirror=True, ang=20, both=True):
    """Plate: a flat outline (k, 3) pushed along dirv."""
    P = F(pts); D = F(dirv); G = np.stack([P, P+D]); c.grid(G, st, part, ang, wv=True, mirror=mirror); n = np.zeros(3)
    for i in range(1, len(P)-1): n += np.cross(P[i]-P[0], P[i+1]-P[0])
    n = unit(n); s = np.sign(n@D) or 1; c.cap(P+D, n*s, st, part, mirror); both and c.cap(P, -n*s, st, part, mirror)
def rod(c, a, b, r, st, part='shell', seg=8, mirror=True, r2=None, caps=False): c.tube([a, b], [r, r if r2 is None else r2], st, part, seg, mirror, caps=caps)
def bolt(c, p, n, r, st=ZINC, part='shell', h=.006, seg=5, mirror=True):
    """Hexagon head: a little ring and a lid."""
    if c.lo: return
    p, n = F(p), unit(n); s = unit(np.cross(n, (0, 1, 0) if abs(n[1]) < .9 else (1, 0, 0))); u = np.cross(n, s); t = np.linspace(0, 2*math.pi, seg, endpoint=False); a = p+(s[None]*np.cos(t)[:, None]+u[None]*np.sin(t)[:, None])*r; o = unit(a-p); c.strip(a, a*1+n*h, o, o, st, part, mirror, True); c.cap(a+n*h, n, st, part, mirror)
def pipe(c, pts, r, st, part, seg=8, n=None, mirror=True, bendr=.09, caps=False):
    """Tube through points with rounded bends."""
    P = F(pts)
    if c.lo: c.tube(P, r, st, part, 3, mirror); return
    o = [P[0]]
    for i in range(1, len(P)-1):
        a, b = P[i-1]-P[i], P[i+1]-P[i]; la, lb = np.linalg.norm(a), np.linalg.norm(b); d = min(bendr, la*.45, lb*.45); A, B = P[i]+a/la*d, P[i]+b/lb*d; k = n or (3 if (a/la)@(b/lb) > -.92 else 2)
        for t in np.linspace(0, 1, k+1): o.append((1-t)**2*A+2*t*(1-t)*P[i]+t*t*B)
    o.append(P[-1]); c.tube(o, r, st, part, seg, mirror, caps=caps)

# ------------------------------------------------------------------ wheel arches of any shape, and flares
def arch_line(sk, z0, y0, pts, r):
    """Arch outline drawn in the side view round (z0, y0), from its rear foot over the top to its front foot: pts (dz, dy), r: corner radii.
    Returns two halves on the chart that cross at the top (names r and f), and the whole line in (z, y)."""
    p = rounded([(z0+a, y0+b) for a, b in pts], r, 9, closed=False); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; t = np.linspace(0, d[-1], 90); p = np.stack([np.interp(t, d, p[:, 0]), np.interp(t, d, p[:, 1])], -1)
    k = int(np.argmin(np.abs(p[:, 0]-z0))); q = sk.at_side(p[:, 0], np.maximum(p[:, 1], .02)); a = np.concatenate([q[:k+1], [q[k]+[-.012, .006]]]); b = np.concatenate([[q[k]+[.012, .006]], q[k:]]); return a, b, p
def flare(c, sk, p, lip, w=.075, st=PLASTIC, part='shell', bolts=0, foot=.012, y1=None):
    """Bolt-on wheel arch: carries a profile along the arch line p (z, y). lip: x of its outer edge (number or function of the position 0..1), w: width of the band on the body."""
    n = 20 if c.hi else 6; d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; t = np.linspace(0, d[-1], 400); q = np.stack([np.interp(t, d, p[:, 0]), np.interp(t, d, p[:, 1])], -1); g = np.gradient(q, axis=0); a = np.unwrap(np.arctan2(g[:, 1], g[:, 0])); s = np.r_[0, np.cumsum(np.abs(np.diff(a))/.20+np.diff(t)/.085)]; k = np.interp(np.linspace(0, s[-1], n), s, np.arange(400)); q = np.stack([np.interp(k, np.arange(400), q[:, i]) for i in (0, 1)], -1)
    g = unit(np.gradient(q, axis=0)); o = np.stack([g[:, 1], -g[:, 0]], -1); o *= np.sign(((q-q.mean(0))*o).sum()); X = np.broadcast_to(lip(np.linspace(0, 1, n)) if callable(lip) else F(lip), (n,))
    def at(r): e = q+o*r; e[:, 1] = np.minimum(e[:, 1], 9 if y1 is None else y1); u = sk.at_side(e[:, 0], np.maximum(e[:, 1], .02)); return e, sk.ring(u[:, 0], e[:, 1])[:, 0]
    e0, x0 = at(w); ea, xa = at(w*.80); e1, x1 = at(w*.42); e2, x2 = at(.012); P = lambda e, x: np.stack([x, e[:, 1], e[:, 0]], -1); xm = lerp(xa, X, .70); xm = np.maximum(xm, xa+.010)
    rows = [P(e0, x0-.004), P(e0, x0+foot*.8), P(ea, xa+foot*1.25), P(e1, xm), P(e2, X-.003), P(q, X-.010), P(q-o*.002, X-.060)]; rows = rows if c.hi else [rows[0], rows[4], rows[6]]; G = np.stack(rows, 1); c.grid(G, st, part, 28, look=(1, 0, 0))
    for i in (0, -1): c.cap(G[i], -unit(np.r_[0, g[i][1], g[i][0]])*(1 if i == 0 else -1), st, part)
    if bolts and c.hi:
        for i in np.linspace(1, n-2, bolts): j = int(round(i)); m = lerp(G[j, 2], G[j, 3], .42); nn = np.cross(G[j, 3]-G[j, 2], G[min(j+1, n-1), 2]-G[j-1, 2]); nn = unit(nn)*np.sign(nn[0]); bolt(c, m-nn*.001, nn, .0085, SATIN, part, .005)
def jamb(c, sk, line, y1, w=.045, d=.030, part='shell'):
    """Dark strip behind a shut line of a door, so that nobody looks through the gap and out on the other side."""
    if c.lo: return
    q = F(line); q = q[(q[:, 1] < y1) & (q[:, 1] > sk.yb(sk.fold(q[:, 0]))+.012)]; q = thin(q, .11, 14); S = Off(sk, -d); c.grid(np.stack([S.P(q[:, 0]-w/2, q[:, 1]), S.P(q[:, 0]+w/2, q[:, 1])], 1), BLACK, part, look=(1, 0, 0))
def well(c, sk, p, inner, part='shell', st=BLACK, grow_=.02, y0=None):
    """Dark wheel house behind an arch line p (z, y). y0: how far down it reaches (the sill)."""
    if y0 is not None: p = p[p[:, 1] >= y0]
    n = 15 if c.hi else 6; d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; t = np.linspace(0, d[-1], n); q = np.stack([np.interp(t, d, p[:, 0]), np.interp(t, d, p[:, 1])], -1); g = unit(np.gradient(q, axis=0)); o = np.stack([g[:, 1], -g[:, 0]], -1); m = q.mean(0); o *= np.sign(((q-m)*o).sum()); u = sk.at_side(q[:, 0], np.maximum(q[:, 1], .02)); xo = sk.ring(u[:, 0], q[:, 1])[:, 0]-.028; e = q+o*grow_
    G = np.stack([np.stack([lerp(xo, inner, k), e[:, 1], e[:, 0]], -1) for k in ((0, .5, 1) if c.hi else (0, 1))]); c.grid(G, st, part, look=lambda v: F((0, m[1], m[0]))-v*[0, 1, 1]); c.cap(G[-1], (1, 0, 0), st, part)
    if c.hi: G = G[::2, ::2]; G = G+unit((G-F((0, m[1], m[0])))*[0, 1, 1])*.006; G[-1, :, 0] -= .006; c.grid(G, st, part, look=lambda v: v*[0, 1, 1]-F((0, m[1], m[0]))); c.cap(G[-1], (-1, 0, 0), st, part)      # and its outside, seen from under the bonnet or from behind

# ------------------------------------------------------------------ tyres with blocks, truck wheels, brakes
def lugs(c, O, rows, th, part, st=TREAD, sides=(1,)):
    """Many equal tread blocks at once. rows: [(x, r top, r foot, angle offset, half width in radians, x foot (default x))] along one block, th: angles of the blocks, sides: 1 outer half, -1 inner half of the tyre."""
    R = F([q if len(q) == 6 else (*q, q[0]) for q in rows]); m = len(R); th = F(th)
    for s in sides:
        t = th+(0 if s > 0 else (th[1]-th[0])/2); pt = lambda r, a, k=0: np.stack([np.broadcast_to(O[0]+s*R[:, k], a.shape), O[1]+r*np.sin(a), O[2]+r*np.cos(a)], -1); a0, a1 = t[:, None]+R[:, 3]-R[:, 4], t[:, None]+R[:, 3]+R[:, 4]; T0, T1, B0, B1 = pt(R[:, 1], a0), pt(R[:, 1], a1), pt(R[:, 2], a0, 5), pt(R[:, 2], a1, 5)
        am = t[:, None]+R[:, 3]; e = np.gradient(R[:, 1])/np.where(np.abs(np.gradient(R[:, 0])) < 1e-6, 1e-6, np.gradient(R[:, 0])); dx, dr = np.gradient(R[:, 0]), np.gradient(R[:, 1]); nx, nr = unit(np.stack([-dr, dx], -1)).T; nr, nx = nr*np.sign(nr[0]), nx*np.sign(nr[0]); nx = nx.copy(); nx[0] -= .45; nx[-1] += .45; nt = np.stack([np.broadcast_to(s*nx, am.shape), nr*np.sin(am), nr*np.cos(am)], -1); tg = np.stack([0*am, np.cos(am), -np.sin(am)], -1)
        def quads(A, B, C_, D, na, nb, nc, nd): f = lambda *q: np.stack([x.reshape(-1, 3) for x in q], 1); c.tri(np.concatenate([f(A, B, C_), f(A, C_, D)]), np.concatenate([f(na, nb, nc), f(na, nc, nd)]), st, part)
        i, j = slice(0, m-1), slice(1, m); n0, n1 = unit(nt-tg*.38), unit(nt+tg*.38); quads(T0[:, i], T0[:, j], T1[:, j], T1[:, i], n0[:, i], n0[:, j], n1[:, j], n1[:, i])      # every corner has one normal: soft rubber edges, few corners
        for Q, W, nn in ((T0, B0, n0), (T1, B1, n1)): quads(Q[:, i], Q[:, j], W[:, j], W[:, i], nn[:, i], nn[:, j], nn[:, j], nn[:, i])
        for k in (0, m-1):
            if abs(R[k, 1]-R[k, 2])+abs(R[k, 0]-R[k, 5]) > .004: quads(T0[:, k], T1[:, k], B1[:, k], B0[:, k], n0[:, k], n1[:, k], n1[:, k], n0[:, k])
def tyre(c, O, R, r, w, part, seg=44, kind='at', n=16, hl=.020, x0=0.0):
    """Tyre with real blocks. R rim radius, r outside radius, w width, hl height of the blocks. kind: 'at' all-terrain, 'bar' tractor bars, 'road' truck tyre with grooves only."""
    h = w/2; O = F(O)+F((x0, 0, 0)); g = lambda a, b=0: lerp(R, r, a)+b; sg = seg if c.hi else 12
    if c.lo:
        k = .985 if kind == 'road' else .97; c.turn([(h*.86, R), (h*1.0, g(.5)), (h*.80, r), (-h*.80, r), (-h*.70, R*.6)], sg, [WALL, WALL, TREAD, WALL], part, O, a0=math.pi/2)
        if kind == 'bar': t = np.linspace(0, 2*math.pi, 8, endpoint=False); lugs(c, O, [(-h*.96, r-.01, r-.09, -.10, .09), (h*.98, r-.01, r-.09, .10, .09)], t, part)
        return
    b = r-hl
    if kind in ('road', 'inner'):      # truck tyre: two grooves here, the fine cuts come from the shader. 'inner' = the hidden one of a pair
        x = [.86]+[v for q in (.32, -.32) for v in (q+.045, q, q-.045)]+[-.86]; q = [r-.004, r, r-.010, r, r, r-.010, r, r-.004]
        if kind == 'road': c.turn([(h*.80, R), (h*.95, lerp(R, r, .14)), (h*1.0, g(.45)), (h*.965, g(.80)), (h*.86, r-.004)], sg, WALL, part, O, ang=60)
        else: c.turn([(h*.90, R), (h*.86, r-.004)], sg, WALL, part, O, ang=60)
        c.turn([(h*a, b_) for a, b_ in zip(x, q)], sg, Style('#262627', RUBBER, .2, 0), part, O, ang=12); c.turn([(-h*.86, r-.004), (-h*1.0, g(.50)), (-h*.84, R)], sg//2, WALL, part, O, ang=60); return
    wall = [(h*.80, R), (h*.95, lerp(R, r, .14)), (h*1.0, g(.45)), (h*.985, g(.70)), (h*.86, b-.004), (h*.45, b)]; c.turn(wall, sg, WALL, part, O, ang=75); c.turn([(h*.45, b), (-h*.45, b)], sg, TREAD, part, O, ang=75); c.turn([(-h*.45, b), (-h*.86, b-.004), (-h*.98, g(.55)), (-h*.80, R)], sg//2, WALL, part, O, ang=75)
    if not n: return
    t = np.linspace(0, 2*math.pi, n, endpoint=False); p = 2*math.pi/n
    if kind == 'at':
        lugs(c, O, [(h*.50, r, b-.004, -.02, p*.27), (h*.86, r-.003, b-.008, .00, p*.30), (h*1.02, g(.745), g(.73), .02, p*.26, h*.965), (h*1.01, g(.60), g(.60), .02, p*.17, h*.98)], t, part, sides=(1,)); lugs(c, O, [(h*.50, r, b-.004, -.02, p*.27), (h*.93, r-.010, g(.80), .02, p*.28)], t, part, sides=(-1,))
        lugs(c, O, [(h*.045, r+.001, b-.004, .16*p, p*.25), (h*.42, r, b-.004, .34*p, p*.22)], t, part, sides=(1, -1))
    if kind == 'bar':
        lugs(c, O, [(h*.02, r-.002, b-.006, -.30*p, .043), (h*.30, r+.0, b-.006, -.10*p, .044), (h*.62, r-.003, b-.008, .16*p, .046), (h*.90, r-.010, b-.016, .40*p, .050), (h*1.03, r-.065, g(.80), .48*p, .050, h*.97), (h*1.03, g(.72), g(.72), .50*p, .046, h*.96), (h*1.015, g(.56), g(.56), .50*p, .032, h*.98)], t, part, sides=(1,))
        lugs(c, O, [(h*.02, r-.002, b-.006, -.30*p, .043), (h*.45, r-.001, b-.006, .02*p, .045), (h*.90, r-.010, b-.016, .40*p, .046), (h*1.0, g(.78), g(.76), .50*p, .044)], t, part, sides=(-1,))
def face(c, O, prof, R, wins, st, part, seg=40, barrel=STEELB, h=.06, kind='win', rings=()):
    """Wheel face pressed or forged from one disc: prof x over the radius, wins: windows in the chart (z, y), rings: radii where the profile bends (the mesh follows them, so the light runs round clean)."""
    d = Dish(O, prof); o = circle(R, seg); L = [closed(o, 'flat', False, h=h, ang=11)]+([closed(w, kind, h=.07, ang=34) for w in wins] if c.hi else []); a = even(-R, R, h); c.panel(d, L, st, part, a, list(a), lines=[np.concatenate([q, q[:1]]) for q in (circle(r, 24, .05) for r in rings)] if c.hi else ()); return d
def windows(n, r0, r1, a, k=1.0, r=.012, off=0.0, skew=0.0):
    """n windows between radius r0 and r1; a: half angle at r1 in radians, k: how much narrower (in metres, not angle) they are at r0."""
    o = []
    for i in range(n):
        t = 2*math.pi*i/n+off; wi = r1*math.sin(a)*k; ex = np.linspace(-a, a, 3); q = [(r0*math.cos(math.asin(min(.9, abs(s)/r0))), s) for s in (-wi, wi)]; e = [(r1*math.cos(v), r1*math.sin(v)+skew) for v in ex[::-1]]; p = rounded(q+e, [r]*2+[r]+[0]+[r], 2); ca, sa = math.cos(t), math.sin(t); o.append(np.stack([p[:, 0]*ca-p[:, 1]*sa, p[:, 0]*sa+p[:, 1]*ca], -1))
    return o
def studs(c, O, x, r, n, rb, part, st=ZINC, h=.012, seg=6, a0=0.0, cone=.8):
    if c.lo: return
    for i in range(n): a = 2*math.pi*(i+.5)/n+a0; c.turn([(x, rb), (x+h, rb*cone), (x+h, 0)], seg, st, part, F(O)+F((0, r*math.sin(a), r*math.cos(a))), flip=True, ang=30)
def brake(c, O, xd, r, front, part, cal='#b3130f', shell=True):
    """Drilled disc and caliper behind the wheel face. The caliper belongs to the body."""
    if c.lo: return
    ds = Style('#8b8d90', DISC_K, .7); c.turn([(xd-.014, r*.98), (xd+.014, r), (xd+.014, r*.45), (xd+.03, 0)], 20, [IRON, ds, IRON], part, O, flip=True, ang=30)
    a0 = math.radians(20 if front else 160); th = np.linspace(-.42, .42, 4); G = []
    for t in th+a0:
        u = F((0, math.sin(t), math.cos(t))); k = (1-abs((t-a0)/.48)**6)**.5; G.append([F(O)+F((xd+(p-xd)*(.6+.4*k), 0, 0))+u*(r*.85+(q-r*.85)*k) for p, q in [(xd-.03, r*.62), (xd+.03, r*.62), (xd+.045, r*.74), (xd+.045, r*.98), (xd+.028, r*1.08), (xd-.03, r*1.08)]])
    G = F(G); c.grid(G, Style(cal, MATTE, .8), 'shell' if shell else part, 45, wv=True); ta = lambda t, s: F((0, math.cos(t), -math.sin(t)))*s; c.cap(G[0], ta(th[0]+a0, -1), Style(cal, MATTE, .8), 'shell'); c.cap(G[-1], ta(th[-1]+a0, 1), Style(cal, MATTE, .8), 'shell')
def rim(c, O, part, R, h, wins, prof, st, ringst=STEELB, barrel=STEELB, lock=16, seg=40, hub=.062, hubst=None, out=.012, lugn=6, xr=None, capst=SATIN, shield=-.078, rings=(), kind='win'):
    """Offroad rim: beadlock ring with its bolts, dished face with windows, barrel, hub. prof: [(radius, metres behind the ring)], wins: outlines from windows()."""
    xr = h*.80 if xr is None else xr; O = F(O); pf = [(a, xr-b) for a, b in prof]; f = cf(pf); r1 = R-.018
    if c.lo: c.turn([(xr, R+.004), (float(f(.12)), .13), (float(f(0))+.02, 0)], 12, [tint(st, tuple(v*.45 for v in st.col)), st], part, O, flip=True, a0=math.pi/2); return
    c.turn([(xr+.005, R+out), (xr+.004, r1), (xr-.028, r1-.002)], seg, ringst, part, O, flip=True, ang=30); c.turn([(xr-.028, R-.012), (-h*.86, R-.004)], seg//2, barrel, part, O, flip=True, ang=30)
    if shield is not None: q = seg//3; c.turn([(shield, R*.95), (shield, 0)], q, BLACK, part, O, flip=True); c.turn([(shield-.004, R*.97), (shield-.004, .05)], q, IRON, part, O)      # brake shield: closes the wheel from both sides
    if lock: [c.cap(F(O)+F([(xr+.0065, (R+out*.35)*math.sin(a)+.0078*math.sin(b), (R+out*.35)*math.cos(a)+.0078*math.cos(b)) for b in np.linspace(0, 2*math.pi, 6, endpoint=False)]), (1, 0, 0), ZINC, part) for a in 2*math.pi*(np.arange(lock)+.5)/lock]
    face(c, O, pf, r1-.001, wins, st, part, seg, rings=rings, kind=kind); x0 = float(f(0)); hs = hubst or st; c.turn([(x0-.004, hub), (x0+.030, hub*.94), (x0+.036, hub*.80), (x0+.036, 0)], 14, [hs, hs, capst], part, O, flip=True, ang=30); lugn and studs(c, O, float(f(hub*1.42))-.002, hub*1.42, lugn, .010, part, ZINC, .016, 5)
def transformed(c, fn, M, t, mirror=False):
    """Run fn() and move everything it drew: M 3x3, t offset."""
    k = len(c.bag); fn(); M, t = F(M), F(t)
    for i in range(k, len(c.bag)): P, N, st, part, mir, col = c.bag[i]; c.stat[PARTS[part]] -= len(P)*(1 if mir and not mirror else 0); c.bag[i] = (P@M.T+t, N@M.T, st, part, mirror, col)
def rotx(a): s, k = math.sin(a), math.cos(a); return F([[1, 0, 0], [0, k, -s], [0, s, k]])
def rotz(a): s, k = math.sin(a), math.cos(a); return F([[k, -s, 0], [s, k, 0], [0, 0, 1]])
def roty(a): s, k = math.sin(a), math.cos(a); return F([[k, 0, s], [0, 1, 0], [-s, 0, k]])
def set_piv(c, front):
    r = c.r if front else c.r2; z = c.zF if front else c.zR; pn = 'wheelFR' if front else 'wheelRR'; c.piv[pn] = [c.tx, r, z]; c.piv[pn[:-1]+'L'] = [-c.tx, r, z]; return F((c.tx, r, z)), pn

# ------------------------------------------------------------------ running gear
def spring(c, a, b, R, r, turns, st, part='shell', seg=4, per=7, mirror=True):
    """Coil spring between two points."""
    a, b = F(a), F(b); d = b-a; L = np.linalg.norm(d); d = d/L; s = unit(np.cross(d, (0, 0, 1) if abs(d[2]) < .8 else (1, 0, 0))); u = np.cross(d, s); n = int(turns*per)+1; t = np.linspace(0, 1, n); w = 2*math.pi*turns*t; c.tube(a+d*(L*t)[:, None]+(s[None]*np.cos(w)[:, None]+u[None]*np.sin(w)[:, None])*R, r, st, part, seg, mirror)
def damper(c, a, b, r, body=ALU, rodst=CHROME, spr=None, part='shell', share=.55, turns=6, res=None, seg=8, wire=None):
    """Damper from its lower eye a to its upper eye b: rod, body, spring over it, reservoir (res = offset) beside it."""
    a, b = F(a), F(b); d = b-a; L = np.linalg.norm(d); at = lambda t: a+d*t
    if c.lo: c.tube([a, b], r*1.25, body if spr is None else spr, part, 4); return
    rod(c, at(0), at(1-share+.02), r*.42, rodst, part, 6); c.tube([at(1-share), at(.96)], r, body, part, seg, caps=True); spr is None and c.tube([at(1-share-.004), at(1-share+.045)], r*1.12, SATIN, part, seg, caps=True)
    for q in (0, 1): p = at(q); c.tube([p-F((0, 0, r*.7)), p+F((0, 0, r*.7))], r*.62, STEELB, part, 6, caps=True)
    if spr is not None: spring(c, at(.10), at(.80), r*1.45, wire or r*.22, turns, spr, part); [c.tube([at(q), at(q+.022)], r*1.8, SATIN, part, 8, caps=True) for q in (.083, .80)]
    if res is not None: o = F(res); c.tube([at(.60)+o, at(.97)+o], r*.72, body, part, 8, caps=True); c.tube([at(.93), at(.97)+o*.5+d*.02, at(.93)+o], r*.18, SATIN, part, 4)
def rail(c, pts, w, h, st=FRAME, part='shell'):
    """Frame rail: a box carried along points (x, y, z)."""
    P = F(pts); P = P if c.hi else P[[0, len(P)//2, -1]]; c.sweep(P, (1, 0, 0), [(-w/2, -h/2), (w/2, -h/2), (w/2, h/2), (-w/2, h/2)], st, part, ang=30)
def ledbar(c, y, z, w, part='extra', h=.045, d=.060, face_=-1, n=10, curve=0.0, st=LED, split=.004):
    """Slim LED bar: finned housing, reflector cells behind a clear cover. w: half width."""
    x = np.linspace(0, w, 7 if c.hi else 2); zz = z-face_*curve*(x/w)**2; f = face_; prof = [(0, -h/2), (d*.2, -h/2-.002), (d*.85, -h*.38), (d, -h*.2), (d, h*.2), (d*.85, h*.38), (d*.2, h/2+.002), (0, h/2)]
    if c.lo: c.box((0, y-h/2, min(z, z-f*d)), (w, y+h/2, max(z, z-f*d)), SATIN, part); c.cap([(0, y-h*.3, z+f*.002), (w*.96, y-h*.3, z+f*.002), (w*.96, y+h*.3, z+f*.002), (0, y+h*.3, z+f*.002)], (0, 0, f), st, part); return
    G = np.stack([np.stack([x, 0*x+y+b, zz-f*a], -1) for a, b in prof], 1); c.grid(G, SATIN, part, 40, look=lambda p: p-F((0, y, z-f*d*.5)) if p.ndim == 1 else (p-F((0, y, z-f*d*.5)))*[0, 1, 1]); c.cap(G[-1], (1, 0, 0), SATIN, part)
    q = [(0, -h/2), (.004, -h/2+.005), (-.010, -h/2+.008), (-.010, h/2-.008), (.004, h/2-.005), (0, h/2)]; G = np.stack([np.stack([x, 0*x+y+b, zz+f*a], -1) for a, b in q], 1); c.grid(G, GLOSSB, part, 25, look=(0, 0, f))
    e = np.linspace(.012, w-.012, n+1)
    for a, b in zip(e, e[1:]): m = lambda t: z-f*curve*(t/w)**2-f*.006; c.cap([(a+split, y-h/2+.011, m(a)), (b-split, y-h/2+.011, m(b)), (b-split, y+h/2-.011, m(b)), (a+split, y+h/2-.011, m(a))], (0, 0, f), st, part)
    G = np.stack([np.stack([x, 0*x+y+b, zz+f*.003], -1) for b in (-h/2+.006, h/2-.006)], 1); c.grid(G, LENSS, part, look=(0, 0, f))
def cube(c, at, d, s=.045, part='bumperF', st=LED, deep=.05, two=True):
    """Small square work lamp looking along d."""
    p, d = F(at), unit(d); x = unit(np.cross((0, 1, 0), d)); u = np.cross(d, x); q = rrect(2*s, 2*s, s*.25, 2); R = lambda k, z: p+(x[None]*q[:, :1]+u[None]*q[:, 1:])*k+d*z
    if c.lo: G = np.stack([R(1, -deep), R(1, 0)]); c.grid(G, SATIN, part, wv=True); c.cap(R(.8, .001), d, st, part); return
    c.grid(np.stack([R(.72, -deep), R(1, -deep*.45), R(1, 0)]), SATIN, part, 30, wv=True); c.grid(np.stack([R(1, 0), R(.86, .002), R(.80, -.012)]), GLOSSB, part, 25, wv=True, look=d); c.cap(R(.80, -.012), d, SATIN, part)
    for k in ((-.38, .38) if two else (0,)):
        a = np.linspace(0, 2*math.pi, 10, endpoint=False); rr = s*(.30 if two else .55); g = p+u*k*s+(x[None]*np.cos(a)[:, None]*(1.9 if two else 1)+u[None]*np.sin(a)[:, None])*rr-d*.009; c.cap(g, d, st, part)
    c.cap(R(.84, .0), d, LENSS, part)
def beads(c, S, path, depth, wide, high, st, part, n=None):
    """bead() with a width that changes along the path (list or function of 0..1): tapering light guides."""
    p = F(path); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; t = d/d[-1]; w = (wide(t) if callable(wide) else np.interp(t, np.linspace(0, 1, len(wide)), wide))/2; P, N = S.P(*p.T), S.N(*p.T); g = unit(np.gradient(P, axis=0)); s = unit(np.cross(N, g)); e = np.minimum(high, w*1.4)*.3
    if c.lo: G = np.stack([P+N*.010-s*(w*1.3)[:, None], P+N*.010+s*(w*1.3)[:, None]], 1); c.grid(G, st, part, look=N.mean(0)); return
    q = [(-w, 0*w), (-w, high-e), (-w+e, high+0*w), (w-e, high+0*w), (w, high-e), (w, 0*w)]; G = np.stack([P-N*depth+s*a[:, None]+N*b[:, None] for a, b in q], 1); c.grid(G, st, part, 40); c.cap(G[0], -g[0], st, part); c.cap(G[-1], g[-1], st, part)
def letters(c, text, at, h, st, part, U=(1, 0, 0), W=(0, 1, 0), w=None, gap=.32, t=.20, up=.003, thick=0.0):
    """Block letters on a plane: at = middle, U = reading direction, W = up."""
    if c.lo: return
    U, W = unit(U), unit(W); N = np.cross(U, W); gw = h*.62 if w is None else w; pitch = gw*(1+gap); x0 = -(pitch*len(text)-gw*gap)/2; tt = gw*t; at = F(at)
    for i, ch in enumerate(text):
        f = lambda p: at+U*(x0+i*pitch+p[0])+W*(p[1]-h/2)+N*up
        for run in GLYPH.get(ch, '').split():      # every stroke is one ribbon with mitred corners
            q = F([(int(s[0])*(gw-tt)/2+tt/2, int(s[1])*(h-tt)/4+tt/2) for s in run.split('-')]); ring = len(q) > 2 and np.allclose(q[0], q[-1]); d = unit(np.diff(q, axis=0)); n = np.stack([-d[:, 1], d[:, 0]], -1)
            if not ring: q[0] -= d[0]*tt/2; q[-1] += d[-1]*tt/2
            a, b = (np.r_[n[-1:], n], np.r_[n, n[:1]]) if ring else (np.r_[n[:1], n], np.r_[n, n[-1:]]); m = a+b; m = m/np.maximum((m**2).sum(1, keepdims=True)/2, .45)*tt/2; A, B = F([f(v) for v in q+m]), F([f(v) for v in q-m]); c.strip(A, B, 0*A+N, 0*B+N, st, part, False)
            if thick:
                w = n[:, :1]*U+n[:, 1:]*W
                for k in range(len(n)):
                    for E, s in ((A, 1), (B, -1)): c.strip(E[k:k+2], E[k:k+2]-N*thick, F([w[k]*s]*2), F([w[k]*s]*2), st, part, False)
                if not ring: e = [(d[0][0]*U+d[0][1]*W)*-1, d[-1][0]*U+d[-1][1]*W]; [c.strip(F([A[k], B[k]]), F([A[k], B[k]])-N*thick, F([e[k]]*2), F([e[k]]*2), st, part, False) for k in (0, -1)]
def few(c, *A): return A if c.hi else [a[[0, len(a)//2, -1]] for a in A]      # fewer stations for the far version
def shackle(c, p, part, st=RED, s=1.0):
    """Recovery shackle hanging in an eye that stands out of a bumper at p."""
    if c.lo: return
    p = F(p); z = np.sign(p[2]) or -1; slab(c, [p+F((-.011, -.035*s, 0)), p+F((-.011, .035*s, 0)), p+F((-.011, .022*s, z*.055*s)), p+F((-.011, -.022*s, z*.055*s))], (.022, 0, 0), STEELB, part)
    a = np.linspace(-.5, math.pi+.5, 9); q = [p+F((.030*s*math.cos(t)*(1.0 if 0 < t < math.pi else .85), -.060*s*math.sin(t)-.012*s, z*.034*s+z*.012*s*math.sin(t))) for t in a]; c.tube(q, .009*s, st, part, 6); c.tube([p+F((-.045*s, .004, z*.034*s)), p+F((.045*s, .004, z*.034*s))], .009*s, ZINC, part, 6, caps=True)

# ------------------------------------------------------------------ mirrors, engine
def truck_mirror(c, at, base, w=.18, h=.17, deep=.10, yaw=.14, top=PAINTS, low=SATIN, piv=None, arms=1, led=True):
    """Door mirror with a flat glass: at = middle of the glass, base = foot on the door."""
    at, base = F(at), F(base); cy, sy = math.cos(yaw), math.sin(yaw); c.piv['mirrorR'] = list(piv if piv is not None else base); c.piv['mirrorL'] = [-c.piv['mirrorR'][0], *c.piv['mirrorR'][1:]]
    if c.lo: c.box(at-F((w*.5, h*.5, deep)), at+F((w*.5, h*.5, 0)), top, 'mirrorR'); return
    O = rrect(w, h, min(w, h)*.24, 3); ring = lambda s, z, dy=0.0: at+np.stack([O[:, 0]*s*cy+z*sy, O[:, 1]*s+dy, -O[:, 0]*s*sy+z*cy], -1); G = np.stack([ring(1, 0), ring(1.02, -deep*.30), ring(.93, -deep*.72), ring(.68, -deep*.97), ring(.10, -deep*1.03)]); up = (O[:, 1]+np.roll(O[:, 1], -1))/2 > -h*.20; M = np.tile(up, (4, 1)); c.grid(G, top, 'mirrorR', 60, wv=True, mask=M); c.grid(G, low, 'mirrorR', 60, wv=True, mask=~M)
    n = F((sy, 0, cy)); c.grid(np.stack([ring(1, 0), ring(.90, .002), ring(.88, -.006)]), low, 'mirrorR', 30, wv=True, look=n); c.cap(ring(.88, -.006), n, Style('#b9c6cc', METAL, 1.0), 'mirrorR')
    for k in ((0,) if arms == 1 else (-1, 1)): y = k*h*.30 if arms > 1 else -h*.22; a = base+F((-.01, y*(.6 if arms > 1 else 0), 0)); b = at+F((-w*.30, y, -deep*.45)); c.sweep(np.stack([a, lerp(a, b, .5)+F((0, .004, 0)), b]), (0, 0, 1), [(-.034, -.010), (.034, -.010), (.034, .010), (-.034, .010)] if arms == 1 else [(-.016, -.010), (.016, -.010), (.016, .010), (-.016, .010)], low, 'mirrorR', ang=40)
    if led: G = np.stack([ring(1.035, -deep*.36, h*.02)[[i for i in range(len(O)) if O[i, 0] > 0 and abs(O[i, 1]) < h*.42]]]); q = G[0]; q = q[np.argsort(q[:, 1])]; c.grid(np.stack([q+F((0, 0, -.004)), q+F((0, 0, .004))], 1), Style('#d9780f', MATTE, .9), 'mirrorR', look=(1, 0, 0))
def bay(c, top, z0, z1, x, y0, cover='#8d9196', part='shell', radx=.52):
    """Engine bay under the bonnet: tub, block, ribbed covers, intake, belts, radiator, battery, bottles."""
    if c.lo: return
    tub(c, top, z0, z1, x, x, y0, BLACK, part=part); zc = (z0+z1)/2+.04; l = (z1-z0)*.52; y = float(top(0, zc))-.075; cs = Style(cover, METAL, .5); c.box((0, y0, zc-l/2), (.24, y-.13, zc+l/2), IRON, part); c.box((.085, y-.16, zc-l*.46), (.30, y-.075, zc+l*.46), cs, part, .02, taper=(.72, .96)); c.box((0, y-.10, zc-l*.40), (.115, y-.03, zc+l*.36), SATIN, part, .015)
    for i in (-1.5, 0, 1.5): c.tube([(.05, y-.045, zc+l*i*.2), (.21, y-.10, zc+l*i*.2)], .018, SATIN, part, 5)
    c.turn([(zc-l/2-.03, .09), (zc-l/2-.05, .09), (zc-l/2-.05, 0)], 10, STEEL, part, (.0, y0+.14, 0), 'z', mirror=False); pipe(c, [(.12, y-.05, zc-l*.42), (.30, y-.06, zc-l*.62), (.44, y-.09, zc-l*.62)], .030, SATIN, part, 6)
    zr = z0+.06; c.box((0, y0-.02, zr-.05), (radx, float(top(.4, zr))-.10, zr), IRON, part); c.cap([(0, y0, zr-.051), (radx-.02, y0, zr-.051), (radx-.02, float(top(.4, zr))-.12, zr-.051), (0, float(top(.4, zr))-.12, zr-.051)], (0, 0, -1), GRILL, part)
    c.box((.40, y-.24, zc+l*.22), (.57, y-.09, zc+l*.62), PLASTIC, part, .012); c.turn([(y-.16, .055), (y-.075, .055), (y-.055, .034), (y-.055, 0)], 8, [Style('#c9ccc8', MATTE, .4), SATIN, SATIN], part, (.48, 0, zc-l*.18), 'y'); rod(c, (0, y-.01, zc+l*.1), (x-.02, float(top(x-.05, zc))-.10, zc+l*.1), .013, STEEL, part, 5)

# ------------------------------------------------------------------ pickup bed
def bedbox(c, sk, u0, u1, rw, y, part='shell', st=PLASTIC, x=.70, z0=.5, z1=2.4, tub_=None, ribs=5, head=None, tail=None, n=9, floor=True):
    """Liner of an open bed: walls that hang from the inner edge of the rail (chart line qb + rw) between u0 and u1, ribbed floor at height y, wheel boxes, front wall.
    tub_: (z0, z1, x, y) wheel box; head: z of the front wall; tail: chart line u where the tailgate begins (its inside is drawn as part trunk)."""
    def wall(a, b, k, pt):
        u = np.linspace(a, b, k); P = sk.P(u, sk.qb(u)+rw); m = -sk.E(u)[1]; I = np.stack([m[:, 0], 0*u, m[:, 1]], -1); hy = P[:, 1]; R = [(0, 0), (.004, -.014), (.004, -.09), (.014, -.10), (.014, -.16), (.004, -.17)]; G = np.stack([P+I*d+F((0, 1, 0))*h for d, h in R]+[np.stack([P[:, 0]+I[:, 0]*.012, 0*u+y, P[:, 2]+I[:, 2]*.012], -1)], 1) if c.hi else np.stack([P, np.stack([P[:, 0], 0*u+y, P[:, 2]], -1)], 1); c.grid(G, st, pt, 30, look=I.mean(0)); return G
    G = wall(u0, u1, n if c.hi else 3, part)
    if tail is not None: wall(tail[0], tail[1], 5 if c.hi else 2, 'trunk')
    if floor:
        zz = np.linspace(z0, z1, 6 if c.hi else 2)
        if c.hi: e = np.linspace(.03, x-.03, ribs*2); xs = [0]; ys = [0]; [(xs.extend([a-.006, a+.004, b-.004, b+.006]), ys.extend([0, .012, .012, 0])) for a, b in zip(e[::2], e[1::2])]; xs.append(x+.14); ys.append(0)
        else: xs, ys = [0, x+.14], [0, 0]
        c.grid(np.stack([np.stack([F(xs), F(ys)+y, 0*F(xs)+a], -1) for a in zz]), st, part, 30, look=(0, 1, 0))
    if tub_: a, b, tx, ty = tub_; c.box((tx, y, a), (x+.15, ty, b), st, part, .035 if c.hi else 0, taper=(1, .94))
    if head is not None: h = float(sk.H(.4, head))-.004; c.box((0, y-.02, head-.025), (x+.10, h, head+.012), PAINTS, part, .006); c.hi and c.grid(F([[(a, b, head+.0135) for b in np.linspace(y, h-.02, 3)] for a in np.linspace(0, x+.09, 5)]), st, part, look=(0, 0, 1))
    return G

# ------------------------------------------------------------------ cab
def cabhouse(c, cab, ws=None, bl=None, sides=(), posts=(), holes=(), gate=None, paint=PAINTS, border=.030, side_border=.020, inset=.004, h=.070, nq=5, inner=CLOTH, black=GLOSSB, thick=.028, smooth=None, frame=True, doors=()):
    """greenhouse() of kit_b for a pickup cab: bl is a window that stands free in the painted back wall, given from the middle at the bottom outwards and back to the middle at the top.
    doors: thin shut lines of the door frames, open lines on the chart of the Cab. The rest as in kit_b:
    Painted frame, roof, and panes with black borders. All outlines on the chart of the Cab, running past its base line at the lower end (q = -.2).
    ws, bl: windscreen and rear window as half outlines, from the middle of the car at the bottom, round, to the middle at the top (None: no such window).
    sides: side openings that stand on the belt line, each an open line from its rear lower end over the top to its front lower end; the first one is the rearmost.
    holes: windows that lie wholly inside the painted frame: [(closed outline, part), ...] (vans, buses, small quarter lights).
    gate: shut line of a tailgate that carries the rear window, from the middle of the car (between window and roof) outwards and down past the base line; the frame behind it becomes part 'trunk'.
    posts: black posts that divide a side opening: (u at the base, u at the top, width). smooth: u range (a, b) where the frame flows into the body and needs finer rows."""
    S = cab.S; L = cab.L; uu = even(0, L, h); ul = uu.copy(); ul[0] -= .03; ul[-1] += .03; top = lambda u: S*(1-cab.ta(cab.fold(u))); uc = np.linspace(-.03, L+.03, 500); lo = np.stack([uc, cab.q_lo(uc)], -1); hi = np.stack([uc, cab.q_hi(uc)+.008], -1)
    rw = [lambda u, k=k: lerp(cab.q_lo(u), top(u), k) for k in np.linspace(0, 1, (nq if c.hi else 2)+1)]; fz = [np.stack([ul, lerp(top(ul), cab.q_hi(ul), k)], -1) for k in (0, .33, .66, 1)]
    if smooth: fz += [np.stack([ul, lerp(cab.q_lo(ul), S*cab.fa(cab.fold(ul)), k)], -1)[(ul > smooth[0]) & (ul < smooth[1])] for k in (.25, .5, .75, 1)]
    m0, m1 = seg((0, -.6), (0, S+.6), 9), seg((L, -.6), (L, S+.6), 9); A = [(m0, 'mid'), (hi, 'seam'), (m1, 'mid')]
    if gate is not None: A += [(F(gate), 'gap')]
    elif bl is not None: A += [(F(bl)[::-1], 'hole'), (m1[::-1], 'mid')]
    for d in sides: A += [(lo, 'flat'), (F(d), 'hole')]
    A += [(lo, 'flat')]+([(F(ws), 'hole')] if ws is not None else []); A = between(A); q = thin(A[1][0], .055, 12); A[1] = (q, 'seam*'); H = [(closed(o, 'hole'), F(o), part) for o, part in holes]; c.panel(cab, [Loop(A)]+[h_[0] for h_ in H], paint, 'shell', uu, rw, fz if c.hi else (), back=inner, thick=thick)
    if gate is not None: c.panel(cab, [Loop(between([(F(gate), 'gap'), (lo, 'flat')]+([(F(bl), 'hole')] if bl is not None else [])+[(m1, 'mid')]))], paint, 'trunk', uu, rw, back=inner, thick=thick)
    p = cab.P(*q.T)[:, [0, 2]]; p[0, 0] = p[-1, 0] = 0; c.panel(Field(cab.R), [Loop([(p, 'seam*'), (seg(p[-1], p[0], 9), 'mid')])], paint, 'shell', even(0, .7, .06), list(even(p[:, 1].min(), p[:, 1].max(), .06)), back=inner, thick=thick)
    g = Off(cab, -inset); cl = lambda P: np.concatenate([P, P[:1]]); dense = lambda P: np.concatenate([seg(P[i], P[(i+1) % len(P)], 2 if np.linalg.norm(P[i]-P[(i+1) % len(P)]) < .06 else 40)[:-1] for i in range(len(P))])
    def ready(P): P = dense(F(P)); P[:, 1] = np.maximum(P[:, 1], cab.q_lo(P[:, 0])+.002); P = P[np.linalg.norm(P-np.roll(P, 1, 0), axis=1) > 1e-6]; P = thin(cl(P), .05, 12)[:-1]; return P if area(P) > 0 else P[::-1]
    pane = lambda P, part: c.panel(g, [Loop([(cl(P), 'flat')])], GLASSS, part, uu, rw, edge=False)
    for P, mid, part in ((ws, 0, 'glassF'), (bl, L, 'glassR')):
        if P is None: continue
        P = F(P).copy(); P[:, 0] = np.clip(P[:, 0], 0, L); P = ready(P); n = len(P); m = np.array([abs(P[i][0]-mid) < 1e-6 and abs(P[(i+1) % n][0]-mid) < 1e-6 for i in range(n)])
        if c.lo: pane(P, part); continue
        I = grow(P, np.where(m, 0, -border)); pane(I, part); c.strip(g.P(*P.T), g.P(*I.T), g.N(*P.T), g.N(*I.T), black, 'shell', close=True, mask=~m)
    for _, o, part in H: window(c, g, o, part, 0 if c.lo else side_border, black, uu, rw)
    for d in sides:
        P = ready(d)
        if c.lo: pane(P, 'glassRt'); continue
        I = [grow(P, -side_border)]
        for a, b, w in sorted(posts): last = I.pop(); I += [clip(last, seg((a-w/2, -.3), (b-w/2, S+.2), 9), 1), clip(last, seg((a+w/2, -.3), (b+w/2, S+.2), 9), -1)]
        c.panel(g, [Loop([(cl(P), 'flat')])]+[Loop([(cl(q), 'flat')], True) for q in I], black, 'shell', uu, rw, edge=False); [pane(q, 'glassRt') for q in I]
    if c.hi:
        for d in doors: d = thin(d, .06, 10); P, N = cab.P(*d.T), cab.N(*d.T); s = unit(np.cross(N, unit(np.gradient(P, axis=0)))); c.strip(P+N*.0007-s*.0022, P+N*.0007+s*.0022, N, N, BLACK, 'shell')

# ------------------------------------------------------------------ people and program
def driver(c, seat, wheel, **k):
    k.setdefault('legs', False)      # nobody sees them behind a truck's door
    if c.lo: s = F(seat); c.box(s+F((-.20, 0, .0)), s+F((.20, .56, .26)), CLOTH, 'shell', mirror=False); c.box(s+F((-.12, .60, .0)), s+F((.12, .86, .26)), Style(k.get('helmet', '#e9eaec'), MATTE, .7), 'shell', mirror=False); return
    import dummy; dummy.put(c, 'shell', seat, wheel, **k)
def even_shade(m, part, y0, y1):
    """Letters and signs shade the few mesh corners that lie right behind them, which smears dark clouds over the panel: give the back of a part between two heights one even shade."""
    k = (m['M'][:, 3] == PI[part]) & (m['P'][:, 1] > y0) & (m['P'][:, 1] < y1) & (m['N'][:, 2] > .8); m['A'][k] = np.maximum(m['A'][k], np.percentile(m['A'][k], 85)) if k.any() else 0
def run(build, name):
    """Command line of every truck: out.bin [--ao0] [--facing] [--count] [--nolo] [--lo]."""
    t0 = time.time(); a = sys.argv; ao = '--ao0' not in a; out = []
    for lo in ((False,) if '--nolo' in a else (False, True)):
        c = build(lo)
        if '--facing' in a: facing(c)
        if '--count' in a:
            q = {}
            for (P, N, st, part, mir, col), w in zip(c.bag, c.tags): k = np.unique(np.concatenate([np.round(P.reshape(-1, 3)*1e4), np.round(N.reshape(-1, 3)*400)], 1).astype(np.int64), axis=0); u = q.setdefault(w, [0, 0]); u[0] += len(P)*(1+mir); u[1] += len(k)*(1+mir)
            [print(v, k) for k, v in sorted(q.items(), key=lambda x: -x[1][0])[:75]]
        print(c.name, sum(c.stat.values()), c.stat); out.append(c.done().finish(ao=ao, rays=20, dist=1.1, n16=True)); m = out[-1]; [even_shade(m, *q) for q in getattr(c, 'even', ())]; print('corners', len(m['P']), 'box', m['P'].min(0).round(3), m['P'].max(0).round(3))
    write_pack(a[1], out); print(f'{time.time()-t0:.1f} s')
