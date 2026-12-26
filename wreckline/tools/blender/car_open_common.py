"""Shared workshop of the two open vehicles (dunerat, oldflame): tubes with real bends, welds, springs, dampers, turned parts on any axis, plates with holes, tyres with real blocks.
Built on the Car of kit_b.py (panels, grids, finishing). Everything is drawn in metres, right half first (x >= 0), mirror=False for things in the middle or on one side.
  c = Open(name, lo, r=, r2=, track=, zF=, zR=)
  with c.at(M): ...            draw in a frame of its own          with c.rep([M1, M2, ...]): ...   draw once, get copies
  rot('x', degrees), mov(x, y, z), look(o, d, up)  = 4 x 4 matrices (numpy);   look: local +x runs along d, local +y towards up
  c.lathe(prof, seg, st, part)  turned part on the local x axis. prof = (x, radius) points. RULE: walk with the axis at your right hand: towards +x along the outside, over the edge, back inside a bowl.
  c.rod(points, r, st, part, bend=.06)   round tube, corners bent with that radius;  c.coil spring;  c.shock whole damper;  c.slab plate with holes;  c.brick rounded box"""
import os, sys, math, contextlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit_b import *
from kit_b import _grid, _cap
import car_tall_common as TC
from car_tall_common import pans, silencer, spine, exhaust, tip, card, sillplate, plate, DRUM, PAN1, PAN2, PAN3, PIPE, CASE, BRIGHT, SILL, BAY
write_pack = TC.writer(write_pack)      # tail and lamp lines, no black undersides
import dummy
from mathutils.geometry import tessellate_polygon

PWD = Style('#ffffff', PAINT2, .75)                      # powder coated frame: the player's second colour
LIPS = Style('#a3a6aa', METAL, .56); BRUSHED = Style('#85888c', METAL, .50); POL = Style('#c6c9ce', METAL, 1.0); SAT = Style('#a9acb1', METAL, .66); CAST = Style('#85888c', METAL, .38); GUN = Style('#4a4c51', METAL, .60); BLK = Style('#121315', MATTE, .50); RUB = Style('#0d0d0e', MATTE, .22); INKK = Style('#060607', MATTE, .15)
ORANGE = Style('#e8620f', MATTE, .72); BRASS = Style('#c79a4b', METAL, .75); HOSE = Style('#1a1b1e', MATTE, .30); BRAID = Style('#9a9da1', METAL, .45); SCRN = Style('#1d2f3c', GLOW, .8, .16)
CLEAR = Style('#ffffff', LENS_K, 1.0)

# ------------------------------------------------------------------ frames
def mov(x=0, y=0, z=0): M = np.eye(4); M[:3, 3] = (x, y, z); return M
def rot(ax, deg):
    a = math.radians(deg); c, s = math.cos(a), math.sin(a); M = np.eye(4); i, j = {'x': (1, 2), 'y': (2, 0), 'z': (0, 1)}[ax]; M[i, i] = M[j, j] = c; M[i, j] = -s; M[j, i] = s; return M
def scl(x, y, z): return np.diag([x, y, z, 1.])
def look(o, d, up=(0, 1, 0)):
    """Frame at o whose x axis runs along d; y as close to `up` as possible."""
    x = unit(d); u = F(up); y = u-x*(u@x)
    if np.linalg.norm(y) < .05: y = F((0, 0, 1))-x*x[2] if abs(x[2]) < .9 else F((1, 0, 0))-x*x[0]
    y = unit(y); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = x, y, np.cross(x, y), F(o); return M
def app(M, p): return F(p)@M[:3, :3].T+M[:3, 3]

def route(pts, bend=.06, da=20, lo=False):
    """Straight pieces joined by round bends, as a tube bender makes them. bend: radius, one number or one per inner point."""
    P = F(pts); n = len(P); b = np.broadcast_to(F(bend), (n,)) if np.ndim(bend) == 0 or len(np.atleast_1d(bend)) == n else np.r_[0, bend, 0]; o = [P[0]]
    for i in range(1, n-1):
        u, v = unit(P[i-1]-P[i]), unit(P[i+1]-P[i]); c = float(np.clip(u@v, -1, 1)); th = math.pi-math.acos(c)
        if th < .03 or b[i] <= 0: o.append(P[i]); continue
        t = min(b[i]*math.tan(th/2), .46*np.linalg.norm(P[i-1]-P[i]), .46*np.linalg.norm(P[i+1]-P[i])); R = t/math.tan(th/2); k = max(1 if lo else 2, round(math.degrees(th)/(da*(2.6 if lo else 1)))); m = unit(u+v); cen = P[i]+m*(R/math.cos(th/2)); a0 = P[i]+u*t-cen; a1 = P[i]+v*t-cen
        for j in range(k+1): s = j/k; o.append(cen+(a0*math.sin((1-s)*th)+a1*math.sin(s*th))/max(math.sin(th), 1e-6))
    o.append(P[-1]); return F(o)

class Open(Car):
    part = 'shell'
    def grid(c, G, st, part=None, ang=40, **k): _grid(c, G, st, part or c.part, ang, **k)
    def cap(c, P, nrm, st, part=None, mirror=True): _cap(c, P, nrm, st, part or c.part, mirror)
    # -- the bag of triangles is this class's own business: rep() below rewrites it, so nothing here may depend on lists the kit keeps beside it
    def tri(c, P, N, st, part, mirror=True, col=None):
        """P, N: (n, 3, 3). The winding follows the normals. col: own colour per corner, 0..255."""
        P, N = F(P), F(N)
        if not len(P): return
        g = np.cross(P[:, 1]-P[:, 0], P[:, 2]-P[:, 0]); ok = np.linalg.norm(g, axis=1) > 2e-9; P, N, g = P[ok].copy(), N[ok].copy(), g[ok]; f = dot(g, N.sum(1)) < 0; P[f] = P[f][:, [0, 2, 1]]; N[f] = N[f][:, [0, 2, 1]]
        if col is not None: col = F(col)[ok].copy(); col[f] = col[f][:, [0, 2, 1]]
        part = PI[part] if isinstance(part, str) else part; fr = sys._getframe(1); w = []
        while fr and len(w) < 3:
            if fr.f_code.co_name not in ('strip', 'tri', '<listcomp>', '<genexpr>', '_grid', '_cap', '_turn', 'sheet', 'band', '<lambda>'): w.append(fr.f_code.co_name)
            fr = fr.f_back
        w = ' < '.join(w); n = len(P)*(2 if mirror else 1); c.bag.append((P, N, st, part, mirror, col)); c.tags = getattr(c, 'tags', []); c.tags.append(w); c.who = getattr(c, 'who', {}); c.who[w] = c.who.get(w, 0)+n; c.stat[PARTS[part]] = c.stat.get(PARTS[part], 0)+n
    def done(c):
        m = c.m
        for P, N, st, part, mir, col in c.bag:
            for s in (1, -1) if mir else (1,):
                p, n = (P*[s, 1, 1]).reshape(-1, 3), unit((N*[s, 1, 1]).reshape(-1, 3)); cc = None if col is None else np.clip(col, 0, 255).astype(int).reshape(-1, 3); l = len(p)
                if s < 0: i = np.arange(l).reshape(-1, 3)[:, [0, 2, 1]].ravel(); p, n = p[i], n[i]; cc = None if cc is None else cc[i]
                m.P += p.tolist(); m.N += n.tolist(); m.C += [st.col]*l if cc is None else [tuple(x) for x in cc.tolist()]; m.M += [(st.kind, int(st.gloss*255), int(round(st.glow*255)), part if s > 0 else LEFT.get(part, part))]*l; m.C2 += [(*st.col2, st.layer)]*l; m.UV += [(0, 0)]*l
        P = F(m.P); r = lambda v: [round(float(x), 3) for x in v]
        m.meta = dict(piv={k: r(v) for k, v in c.piv.items()}, wheelR=[c.r, c.r2], zF=c.zF, zR=c.zR, track=c.track, lo=r(P.min(0)), hi=r(P.max(0)), has=sorted({a[3] for a in m.M}), **c.meta); return m
    @contextlib.contextmanager
    def rep(c, mats):
        i = len(c.bag); yield; new, tags = c.bag[i:], c.tags[i:]; del c.bag[i:]; del c.tags[i:]
        for k, M in enumerate(mats):
            A = M[:3, :3]; Ni = np.linalg.inv(A).T; f = np.linalg.det(A) < 0
            for (P, N, st, part, mir, col), t in zip(new, tags):
                p, n = P@A.T+M[:3, 3], unit(N@Ni.T)
                if f: p, n = p[:, [0, 2, 1]], n[:, [0, 2, 1]]; col = None if col is None else col[:, [0, 2, 1]]
                c.bag.append((p, n, st, part, mir, col)); c.tags.append(t)
                if k: c.stat[PARTS[part]] += len(P)*(2 if mir else 1); c.who[t] += len(P)*(2 if mir else 1)
    def at(c, *M):
        m = np.eye(4)
        for q in M: m = m@q
        return c.rep([m])
    # -- turned parts
    def lathe(c, prof, seg, st, part=None, ang=35, mirror=True, a0=0.0, arc=None, M=None):
        """See the head of the file. st: one style, or one per piece of the profile. arc=(from, to) degrees: only a part of the turn."""
        if c.lo: seg = max(5, round(seg*.5))
        p = F(prof); part = part or c.part; full = arc is None; t = np.linspace(0, 2*math.pi, seg, endpoint=False)+a0 if full else np.radians(np.linspace(arc[0], arc[1], seg+1)); ct, si = np.cos(t), np.sin(t); G = np.stack([np.stack([np.full(len(t), x), r*ct, r*si], -1) for x, r in p]); e = np.diff(p, axis=0); nm = unit(np.stack([-e[:, 1], e[:, 0]], -1)); sts = st if isinstance(st, list) else [st]*len(e); cs = math.cos(math.radians(ang))
        vec = lambda n: np.stack([np.full(len(t), n[0]), n[1]*ct, n[1]*si], -1); R = (lambda q: q) if M is None else (lambda q: app(M, q)); RN = (lambda q: q) if M is None else (lambda q: q@M[:3, :3].T)
        for i in range(len(e)):
            if sts[i] is None: continue
            n0 = unit(nm[i]+nm[i-1]) if i and nm[i]@nm[i-1] > cs else nm[i]; n1 = unit(nm[i]+nm[i+1]) if i+1 < len(e) and nm[i]@nm[i+1] > cs else nm[i]; c.strip(R(G[i]), R(G[i+1]), RN(vec(n0)), RN(vec(n1)), sts[i], part, mirror, full)
    def bolt(c, p, d, r=.008, st=SAT, part=None, h=None, mirror=True, seg=5):
        if c.lo: return
        h = h or r*.9; M = look(p, d); a = 2*math.pi*np.arange(seg)/seg; G = [app(M, np.stack([0*a+x, q*np.cos(a), q*np.sin(a)], -1)) for x, q in ((0, r), (h, r*.86))]; o = np.stack([0*a, np.cos(a), np.sin(a)], -1)@M[:3, :3].T; c.strip(G[0], G[1], o, unit(o+M[:3, 0]), st, part or c.part, mirror, True); c.cap(G[1], M[:3, 0], st, part or c.part, mirror)      # few corners: there are hundreds of them
    # -- tubes
    def rod(c, pts, r, st, part=None, bend=.06, seg=8, mirror=True, caps=False, da=24, r1=None, sq=1.0, up=(0, 1, 0), ang=60, col=None):
        """Round tube. r1: radius at the far end. col: function(share of the length) -> colour (r, g, b 0..255) for heat tints."""
        part = part or c.part; P = route(pts, bend, da, c.lo); seg = (4 if seg > 7 else 3) if c.lo else seg; n = len(P); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; s /= s[-1]
        t = np.zeros_like(P); d = unit(np.diff(P, axis=0)); t[0], t[-1] = d[0], d[-1]; t[1:-1] = unit(d[1:]+d[:-1]); w = 1/np.maximum(np.r_[1, dot(t[1:-1], d[1:]), 1] if n > 2 else np.ones(n), .5)
        u = F(up)-t[0]*(F(up)@t[0]); u = unit(u) if np.linalg.norm(u) > .1 else unit(np.cross(t[0], (1, .2, .1))); U = [u]
        for i in range(1, n): u = U[-1]-t[i]*(U[-1]@t[i]); U.append(unit(u))
        U = F(U); S = np.cross(t, U); a = np.linspace(0, 2*math.pi, seg, endpoint=False)+math.pi/seg; rr = np.full(n, r) if r1 is None else r+(r1-r)*s; V_ = S[:, None]*np.cos(a)[None, :, None]+U[:, None]*(np.sin(a)*sq)[None, :, None]; G = P[:, None]+V_*rr[:, None, None]; N = unit(S[:, None]*np.cos(a)[None, :, None]+U[:, None]*(np.sin(a)/sq)[None, :, None])
        for i in range(n-1): c.strip(G[i], G[i+1], N[i], N[i+1], st, part, mirror, True, None, None if col is None else col(s[i]), None if col is None else col(s[i+1]))
        if caps: c.cap(G[0], -t[0], st, part, mirror); c.cap(G[-1], t[-1], st, part, mirror)
        return P, t
    def weld(c, p, d, r, st=None, part=None, mirror=True, seg=8):
        """The raised seam where a tube is joined to another one: p = where, d = direction of the ending tube away from the joint."""
        if c.lo: return
        c.lathe([(-.008, r*1.02), (.002, r*1.26), (.013, r*1.0)], seg, st or PWD, part, 100, mirror, M=look(p, d))
    def pipe_end(c, p, d, r, st, part=None, deep=.05, mirror=True, seg=12, inner=INKK, lip=.004, back=.010):
        """Open end of a pipe: flat brushed lip, dark bore."""
        c.lathe([(-back, r), (-.004, r+.0015), (0, r-.001), (0, r-lip), (-deep, r-lip-.002), (-deep, 0)], seg, [st, st, LIPS, inner, inner], part, 40, mirror, M=look(p, d))
    # -- boxes and plates
    def brick(c, cen, size, st, part=None, r=.01, seg=1, mirror=True, M=None, taper=(1, 1), top=None):
        """Rounded box round `cen`, optionally turned by M (about its own middle). top: other style for the upper face."""
        part = part or c.part; s = F(size)/2; r = min(r, .8*s.min()); q = np.radians(np.linspace(0, 90, seg+1)) if r > 0 and not c.lo else None
        def ring(e, g):
            if q is None: return F([(e, g), (-e, g), (-e, -g), (e, -g)])
            o = []
            for x0, z0, a0 in ((e-r, g-r, 0), (r-e, g-r, 90), (r-e, r-g, 180), (e-r, r-g, 270)): o += [(x0+r*math.cos(a+math.radians(a0)), z0+r*math.sin(a+math.radians(a0))) for a in q]
            return F(o)
        lev = [(-s[1], 0.), (s[1], 0.)] if q is None else [(-s[1]+r*(1-math.cos(b)), r*(1-math.sin(b))) for b in q]+[(s[1]-r*(1-math.cos(b)), r*(1-math.sin(b))) for b in q[::-1]]; G = []
        for y, ins in lev:
            kx, kz = lerp(1, taper[0], (y+s[1])/(2*s[1])), lerp(1, taper[1], (y+s[1])/(2*s[1])); f = ring(s[0], s[2]); f = f*np.array([(s[0]-ins)/s[0]*kx, (s[2]-ins)/s[2]*kz]); G.append(np.stack([f[:, 0], np.full(len(f), y), f[:, 1]], -1))
        G = F(G); T = (lambda p: p) if M is None else (lambda p: p@M[:3, :3].T); G = T(G)+F(cen); up = T(F((0, 1., 0))); c.grid(G, st, part, 50 if q is not None else 20, wv=True, mirror=mirror); c.cap(G[0], -up, st, part, mirror); c.cap(G[-1], up, top or st, part, mirror)
    def slab(c, outline, th, st, part=None, holes=(), M=None, bev=.002, mirror=True, edge=None):
        """Flat plate. outline and holes: points in the local x-y plane, the plate is th thick along z (centred). Bevelled rims catch the light."""
        part = part or c.part; T = (lambda p: p) if M is None else (lambda p: app(M, p)); TN = (lambda n: n) if M is None else (lambda n: n@M[:3, :3].T)
        if c.lo: holes, bev = (), 0
        L = [F(outline)]+[F(h) for h in holes]; L = [q if (area(q) > 0) == (i == 0) else q[::-1] for i, q in enumerate(L)]; I_ = [grow(q, -bev) if bev and i == 0 else q for i, q in enumerate(L)]; C = np.concatenate(I_); tr = np.array(tessellate_polygon([[V((*p, 0)) for p in q] for q in I_]))
        for z, s in ((th/2, 1), (-th/2, -1)): P = np.concatenate([C, np.full((len(C), 1), z)], 1); c.tri(T(P)[tr], np.broadcast_to(TN(F((0, 0, s))), (len(tr), 3, 3)), st, part, mirror)
        if c.lo and th < .02: return
        for n_, (q, qi) in enumerate(zip(L, I_)):
            bv = 0 if n_ else bev; j = np.roll(np.arange(len(q)), -1); e = unit(q[j]-q); nr = np.stack([e[:, 1], -e[:, 0], 0*e[:, 0]], -1); prv = np.roll(nr, 1, 0); sm = dot(prv, nr) > .75; av = unit(prv+nr); n0 = np.where(sm[:, None], av, nr); n1 = np.where(sm[j][:, None], av[j], nr); NN = np.stack([TN(n0), TN(n1)], 1); f = lambda a, z: T(np.concatenate([a, np.full((len(a), 1), z)], 1)); es = edge or st
            c.strip(f(q, -th/2+bv), f(q, th/2-bv), NN, NN, es, part, mirror, True)
            if bv:
                for s in (1, -1): N2 = np.stack([TN(unit(n0+F((0, 0, s)))), TN(unit(n1+F((0, 0, s))))], 1); c.strip(f(q, s*(th/2-bev)), f(qi, s*th/2), N2, N2, es, part, mirror, True)
    # -- springs and dampers
    def coil(c, a, b, R, w, turns, st, part=None, seg=12, k=3, mirror=True):
        """Coil spring from a to b, R = middle radius, w = wire radius. The end turns lie close together, like real ones."""
        a, b = F(a), F(b); L = np.linalg.norm(b-a); part = part or c.part
        if c.lo: return c.rod([a, b], R*.9, st, part, seg=10, mirror=mirror)
        n = int(turns*seg)+1; t = np.linspace(0, turns, n); s = t+.38*(1-np.clip(t, 0, 1))**2-.38*np.clip(t-turns+1, 0, 1)**2; s = (s-s[0])/(s[-1]-s[0])*(L-2*w)+w      # dead turns at both ends
        M = look(a, b-a); th = 2*math.pi*t; P = np.stack([s, R*np.cos(th), R*np.sin(th)], -1); T_ = unit(np.gradient(P, axis=0)); o = np.stack([0*th, np.cos(th), np.sin(th)], -1); q = np.cross(T_, o); an = np.linspace(0, 2*math.pi, k, endpoint=False); V_ = o[:, None]*np.cos(an)[None, :, None]+q[:, None]*np.sin(an)[None, :, None]; G = app(M, P[:, None]+V_*w); N = V_@M[:3, :3].T
        A = np.stack([G[:-1], G[1:]], 0); i, j = np.meshgrid(np.arange(n-1), np.arange(k), indexing='ij'); i, j = i.ravel(), j.ravel(); j2 = (j+1) % k; Q = lambda X: np.concatenate([np.stack([X[i, j], X[i+1, j], X[i+1, j2]], 1), np.stack([X[i, j], X[i+1, j2], X[i, j2]], 1)]); c.tri(Q(G), Q(N), st, part, mirror)
    def shock(c, a, b, part=None, body=.030, spring=.048, wire=.0065, turns=8, st=ORANGE, res=None, tubes=0, share=(.10, .88), tube=SAT, mirror=True, seg=8):
        """Damper from its lower eye a to its upper eye b. spring=0: none. res: direction in which a reservoir sits beside the body. tubes: bypass tubes along the body."""
        a, b = F(a), F(b); L = np.linalg.norm(b-a); M = look(a, b-a, (1, 0, .3)); part = part or c.part; B = body
        if c.lo: c.rod([a, b], spring or B, st if spring else tube, part, seg=10, mirror=mirror); return
        h0 = L*.40      # where the shaft disappears in the body
        for x in (0, L): c.lathe([(-.018, 0), (-.018, .017), (.018, .017), (.018, 0)], 8, GUN, part, mirror=mirror, M=M@mov(x)@rot('y', 90))
        c.lathe([(.012, .013), (L*.09, .013), (L*.09, spring+wire), (L*.115, spring+wire), (L*.12, B*.55), (h0-.02, B*.55)] if spring else [(.012, .016), (L*.10, .016), (L*.10, B*.42), (h0-.02, B*.42)], seg, [GUN, GUN, GUN, GUN, POL] if spring else [GUN, GUN, POL], part, mirror=mirror, M=M)
        c.lathe([(h0-.022, B*.5), (h0-.016, B*1.08), (h0+.020, B*1.08), (h0+.022, B), (L-.072, B), (L-.070, B*1.10), (L-.016, .015)], seg, [GUN, GUN, GUN, tube, GUN, GUN], part, mirror=mirror, M=M)
        if spring:
            x1 = L*.90; c.coil(app(M, (L*.115, 0, 0)), app(M, (x1, 0, 0)), spring, wire, turns, st, part, mirror=mirror); c.lathe([(x1, B), (x1, spring+wire), (x1+.012, spring+wire), (x1+.012, B)], seg, GUN, part, mirror=mirror, M=M)
        for i in range(tubes): an = math.radians(-70+i*62); o = lambda x, k: app(M, (x, k*math.cos(an), k*math.sin(an))); l = (.16, .24, .10)[i % 3]; c.rod([o(h0+.05+.02*i, B*.7), o(h0+.05+.02*i, B*1.45), o(h0+.05+l, B*1.45), o(h0+.05+l, B*.7)], .0085, SAT, part, .012, 5, mirror, da=95); c.bolt(o(h0+.05+l, B*1.62), unit(o(0, 1)-o(0, 0)), .009, POL, part, .014, mirror, 5)
        if res is not None:
            o = unit(F(res)); q = M[:3, 0]; o = unit(o-q*(o@q)); p0, p1 = app(M, (L-.30, 0, 0))+o*B*2.25, app(M, (L-.075, 0, 0))+o*B*2.25; l = np.linalg.norm(p1-p0); m2 = look(p0, p1-p0); c.lathe([(0, 0), (.004, B*.70), (.018, B*.80), (l-.03, B*.80), (l-.028, B*.88), (l-.004, B*.86), (l, 0)], max(8, seg-2), [GUN, GUN, tube, GUN, GUN, GUN], part, mirror=mirror, M=m2)
            for x in (L-.12, L-.24): z0 = app(M, (x, 0, 0)); c.brick(z0+o*B*1.15, (.020, .012, B*2.0), GUN, part, 0, 1, mirror, M=np.block([[np.stack([q, np.cross(o, q), o], 1), np.zeros((3, 1))], [np.zeros((1, 3)), 1]]))
    # -- people
    def driver(c, seat_, wheel_, **k): dummy.put(c, 'shell', seat_, wheel_, cabin=False, **k)

# ------------------------------------------------------------------ surfaces of their own
class SideField(Surf):
    """A side panel: x = f(z, y). Chart = (z, y), as the panel looks from the right."""
    def __init__(s, f): s.f = f
    def P(s, z, y): z, y = F(z), F(y); return np.stack([s.f(z, y), y, z], -1)
    def N(s, z, y): n = Surf.N(s, z, y); return n*np.sign(n[..., :1]+1e-9)
class Around(Surf):
    """A mudguard: turned about the wheel axis. Chart = (metres along the arc, x across). R(a, x) = radius; angle 0 = straight up, positive = towards the front."""
    def __init__(s, y0, z0, R0, R, sgn=1): s.y0, s.z0, s.R0, s.R = y0, z0, R0, R
    def P(s, a, x): a, x = F(a), F(x); t = a/s.R0; r = s.R(a, x); return np.stack([x, s.y0+r*np.cos(t), s.z0-r*np.sin(t)], -1)
    def N(s, a, x): n = Surf.N(s, a, x); t = F(a)/s.R0; o = np.stack([0*t, np.cos(t), -np.sin(t)], -1); return n*np.sign(dot(n, o))[..., None]

def mesh_flow(sk, us, guides, creases, h=.06, nf=2, over=(.05, .10, .15)):
    """Loose rows and edge lines for the panels of a Skin, evenly spaced between the feature lines (like flow() of the kit, but it stays as it is while the kit moves on)."""
    h = h*Q['h']; us = F(us); ul = us.copy(); ul[0] -= .03; ul[-1] += .03; w = sk.fold; G = [lambda u: sk.yb(w(u))]+[(lambda u, g=g: g(w(u))) for g in guides]+[sk.qa]; f = lambda k: (lambda u: lerp(sk.qa(u), sk.qb(u), k)); rows = []; ov = [(lambda u, d=d: sk.qb(u)+d) for d in over]
    for a, b in zip(G, G[1:]): n = max(1, round(float(np.median(b(us)-a(us)))/h)); rows += [(lambda u, a=a, b=b, t=t: lerp(a(u), b(u), t)) for t in np.linspace(0, 1, n+1)[:-1]]
    if Q['lo']: return us, rows+ov[-1:], [np.stack([ul, g(ul)], -1) for g in (sk.qa, sk.qb)]
    L = [np.stack([ul, f(k)(ul)], -1) for k in np.linspace(0, 1, nf+1)]
    for cr in creases:
        for t in (-1, 0, 1):
            on = np.abs(cr.turn(w(ul))) > .02; y = cr.y(w(ul))+t*cr.r; L += [np.stack([ul, y], -1)[i:j] for i, j in runs(on)]
    return us, rows+ov, L
class Inside(Surf):
    """The inner side of a panel, d metres further in."""
    def __init__(s, base, d): s.b, s.d = base, d
    def P(s, a, b): return s.b.P(a, b)-s.b.N(a, b)*s.d
    def N(s, a, b): return -s.b.N(a, b)

def lining(c, S, pieces, st, part, h=.07, thick=.016, mirror=True):
    """The inner side of a panel: its own mesh, fine enough to stay behind the outer one. pieces: list of outlines, each [(polyline, kind), ...] or closed points; the first is the outside, the others are holes."""
    if c.lo or st is None: return
    L = []
    for i, p in enumerate(pieces): p = p if isinstance(p, list) and isinstance(p[0], tuple) and np.ndim(p[0][0]) == 2 else [(np.concatenate([F(p), F(p)[:1]]), 'flat')]; L.append(Loop([(q[0], 'flat') for q in p], i > 0, h=.08, ang=26))
    a, b = L[0].p.min(0), L[0].p.max(0); c.panel(Inside(S, thick), L, st, part, even(a[0], b[0], h), list(even(a[1], b[1], h)), edge=False, mirror=mirror)
def shape(c, S, outline, st, part, h=.06, back=None, thick=.016, kind='arch', holes=(), mirror=True, lines=()):
    """A cut-out piece of a surface with rolled edges, drawn as a closed outline on its chart. holes: closed outlines."""
    o = F(outline); a, b = o.min(0), o.max(0); L = [closed(o, kind if c.hi else 'flat', False, h=h, ang=16)]+[closed(q, 'hole', True, h=h, ang=20) for q in holes]; c.panel(S, L, st, part, even(a[0], b[0], h), list(even(a[1], b[1], h)), lines if c.hi else (), mirror=mirror); lining(c, S, [o]+list(holes), back, part, h*1.3, thick, mirror)

# ------------------------------------------------------------------ a wheel is drawn at the origin, axle = x, outside = +x, and then put in its place (and mirrored)
def tyre_blocks(c, r, w, rows, part, h=.013, mirror=True, st=None):
    """Real tread blocks with soft edges (8 corners each). rows: (x0, x1, share of the pitch, lead (metres round the tyre the outer end runs ahead), number, phase, drop of the outer end, both sides?)."""
    st = st or Style('#343436', RUBBER, .25, 1.0); P0 = []; N0 = []
    for x0, x1, sh, lead, n, ph, dr, two in rows:
        d = math.pi*sh/n; a = 2*math.pi*(np.arange(n)+ph)/n; q = lead/r
        for sx in (1, -1) if two else (1,):
            c4 = lambda e: np.stack([np.stack([np.full(n, sx*x), (r-dd-e)*np.cos(a+t), (r-dd-e)*np.sin(a+t)], -1) for x, t, dd in ((x0, -d, 0 if two else dr), (x1, -d+q, dr), (x1, d+q, dr), (x0, d, 0 if two else dr))], 1)
            T = c4(0); B = c4(h); cen = T.mean(1, keepdims=True); T = cen+(T-cen)*F([.92, 1, 1]); B = cen+(B-cen)*F([1.05, 1.0, 1.0]); up = np.stack([0*a, np.cos(a), np.sin(a)], -1)[:, None]; o = T-cen; o = unit(o-up*(o*up).sum(-1, keepdims=True)); NT = unit(up+o*.32); NB = unit(up*.25+o)
            for I in ((0, 1, 2), (0, 2, 3)): P0.append(T[:, I]); N0.append(NT[:, I])
            for i in range(4):
                if i == 3 and x0 < .02 and two: continue
                j = (i+1) % 4
                for X, Y in (((T[:, i], T[:, j], B[:, j]), (NT[:, i], NT[:, j], NB[:, j])), ((T[:, i], B[:, j], B[:, i]), (NT[:, i], NB[:, j], NB[:, i]))): P0.append(np.stack(X, 1)); N0.append(np.stack(Y, 1))
    c.tri(np.concatenate(P0), np.concatenate(N0), st, part, mirror)
def place_wheels(c, front):
    """Frame of a wheel pair and its part name; sets the pivots."""
    r = c.r if front else c.r2; z = c.zF if front else c.zR; pn = 'wheelFR' if front else 'wheelRR'; c.piv[pn] = [c.tx, r, z]; c.piv[pn[:-1]+'L'] = [-c.tx, r, z]; return mov(c.tx, r, z), pn, r
def ring_of(n, a0=0.0): return [rot('x', 360*i/n+a0) for i in range(n)]
def grid_pts(x0, x1, n): return np.linspace(x0, x1, n)
def build(fn, name, argv, rays=24):
    """Both versions of a vehicle into one pack. --nolo, --ao0, --count, --facing as in the kits."""
    import time; t0 = time.time(); ao = '--ao0' not in argv; out = []
    for lo in (False, True)[:1 if '--nolo' in argv else 2]:
        c = fn(lo)
        if '--facing' in argv: facing(c)
        if '--count' in argv: [print(v, k) for k, v in sorted(c.who.items(), key=lambda x: -x[1])[:45]]
        print(c.name, sum(c.stat.values()), c.stat); m = c.done(); assert len(m.P)//3 == sum(c.stat.values()) and m.meta['has'] == list(range(20)), 'triangles or parts were lost on the way into the mesh'; out.append(m.finish(ao=ao, rays=rays, dist=1.1, n16=True)); P = out[-1]['P']; print('corners', len(P), 'box', P.min(0).round(3), P.max(0).round(3))
    write_pack(argv[1], out); print(f'{time.time()-t0:.1f} s')
