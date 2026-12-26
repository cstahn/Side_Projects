"""The driver of every player's vehicle: a crash-test dummy in a dark race suit, full-face helmet, neck brace, six-point belts, gloves on the wheel.
  import dummy
  for P, N, I, st in dummy.parts(seat, wheel, lean=22): ...         P, N: corners (n x 3), I: triangles (m x 3), st: wl.Style. About 1,950 triangles (legs=False: 1,550; lo=True: 255).
  dummy.put(c, 'shell', seat, wheel, lean=22)                       the same straight into a kit_a / kit_b / kit_c Car (anything with .tri(P, N, style, part, mirror=False)), or into a wl.Mesh
  seat   (x, y, z) middle of the cushion's TOP. The hips sit 10 cm above and 8 cm behind it, the helmet's crown ends up .88 m above it (at s = 1, lean = 22).
  wheel  (x, y, z) middle of the steering wheel. The hands hold its rim at a quarter past nine; grip = radius of the rim, tilt = how far the wheel's top leans away from the driver, degrees.
  lean   how far the back leans, degrees: 22 car, 10 truck, 30 low sports car.
  floor  y of the floor under the feet (default: 12 cm under the cushion). In a truck give the real floor: the shins then hang down.
  reach  how far the ankles are in front of the seat (default .70); legs=False leaves the legs out (nobody sees them under a high dashboard), boots=False only the feet.
  cabin  True (default): the suit is of the CABIN kind, for behind glass. False: MATTE, for open cars in full light.
Space: x right, y up, forward -z, metres."""
import os, sys, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wl import Style, MATTE, METAL, CARBON_K, CABIN_K
F = lambda x: np.asarray(x, float)
def unit(v): v = F(v); return v/np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)

def net(G, close=True, ang=180, look=None):
    """Grid of points (m rows, k points) -> P, N, I with smooth normals, welded at poles and at the seam. Faces look away from the middle of their row, or along look."""
    G = F(G); m, k = G.shape[:2]; P = G.reshape(-1, 3); J = np.arange(k if close else k-1); i, j = np.meshgrid(np.arange(m-1), J, indexing='ij'); i, j = i.ravel(), j.ravel(); j2 = (j+1) % k
    a, b, c, d = i*k+j, (i+1)*k+j, (i+1)*k+j2, i*k+j2; I = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)]); n = np.cross(P[I[:, 1]]-P[I[:, 0]], P[I[:, 2]]-P[I[:, 0]]); ok = np.linalg.norm(n, axis=1) > 1e-10; I, n = I[ok], n[ok]
    mid = P[I].mean(1); cen = G.mean(1); r = np.repeat(np.arange(m), k); o = mid-cen[r[I]].mean(1) if look is None else np.broadcast_to(F(look), mid.shape)
    if (n*o).sum() < 0: I = I[:, [0, 2, 1]]; n = -n
    key = np.round(P*2e4).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1); A = np.zeros((inv.max()+1, 3))
    for t in range(3): np.add.at(A, inv[I[:, t]], n)
    return P, unit(A[inv]), I

def limb(path, r, seg, flat=1.0, up=(0, 1, 0), dome=(1, 1)):
    """Round limb through points with a radius at each; dome: rounded ends (0 = open)."""
    P, r = F(path), F(r); t = unit(np.gradient(P, axis=0)); s = np.cross(t, F(up)); bad = np.linalg.norm(s, axis=1) < .1; s[bad] = np.cross(t[bad], F((1, 0, 0))); s = unit(s); u = np.cross(s, t); a = np.linspace(0, 2*math.pi, seg, endpoint=False); rows = []
    e = lambda i, k, q: P[i]+t[i]*k+(s[i][None]*np.cos(a)[:, None]+u[i][None]*np.sin(a)[:, None]*flat)*r[i]*q
    if dome[0]: rows += [e(0, -r[0]*.80*dome[0], .02), e(0, -r[0]*.55*dome[0], .72)]
    rows += [e(i, 0, 1) for i in range(len(P))]
    if dome[1]: rows += [e(-1, r[-1]*.55*dome[1], .72), e(-1, r[-1]*.80*dome[1], .02)]
    return np.stack(rows)

def ik(a, b, l1, l2, hint):
    """Elbow or knee between a and b; hint: direction it points to. Pulls b closer when it is out of reach."""
    a, b = F(a), F(b); d = b-a; L = np.linalg.norm(d); m = (l1+l2)*.985
    if L > m: b = a+d*(m/L); d = b-a; L = m
    x = (l1*l1-l2*l2+L*L)/(2*L); h = math.sqrt(max(l1*l1-x*x, 1e-6)); d = d/L; k = F(hint)-d*np.dot(hint, d); return a+d*x+unit(k)*h, b

def bent(a, k, b, r0, rk, r1, n=2):
    """Points and radii of a limb that bends softly at k."""
    a, k, b = F(a), F(k), F(b)
    A, B = a+(k-a)*.80, k+(b-k)*.20; P = [a, a+(k-a)*.42, A]; R = [r0, r0+(rk-r0)*.35, rk*1.02]
    for i in range(1, n+1): t = i/(n+1); P.append(A*(1-t)**2+k*2*t*(1-t)+B*t*t); R.append(rk*1.06)
    return P+[B, k+(b-k)*.62, b], R+[rk*1.02, r1+(rk-r1)*.45, r1]

# ------------------------------------------------------------------ helmet: rows from the crown to the neck: (y, half width, front, back)
HEL = F([(.147, .000, -.008, -.008), (.140, .044, .047, .055), (.120, .081, .088, .098), (.085, .108, .118, .130), (.048, .1225, .1345, .148), (.008, .1285, .1435, .1555), (-.034, .1285, .1530, .153), (-.066, .1255, .1610, .144), (-.096, .1200, .1625, .131), (-.120, .1110, .1540, .115), (-.132, .0980, .1350, .098)])
def _hel(y, a, d=0.0):
    """Point of the helmet at height y, a = angle from straight ahead (x right), d = metres outwards."""
    q = [np.interp(-F(y), -HEL[:, 0], HEL[:, i]) for i in (1, 2, 3)]; ca, sa = np.cos(a), np.sin(a); e = .90; X = np.sign(sa)*np.abs(sa)**e; Z = np.sign(ca)*np.abs(ca)**e; L = np.where(ca > 0, q[1], q[2])
    y = np.broadcast_to(F(y), np.shape(a)); o = unit(np.stack([X, np.clip(y*5, -.3, 1.2), -Z], -1)); return np.stack([X*q[0], y, -Z*L], -1)+o*np.broadcast_to(F(d), np.shape(a))[..., None]

def parts(seat, wheel, lean=22, s=1.0, suit='#1d2127', helmet='#e9eaec', accent='#ff7a1a', lo=False, floor=None, grip=.178, tilt=22, reach=.70, legs=True, cabin=True, look=0.0, boots=True):
    """See the head of this file. look: head turned, degrees (positive = to the right)."""
    out = []; x, y, z = map(float, seat); W = F(wheel); K = CABIN_K if cabin else MATTE; dk = tuple(max(0, c*.55) for c in Style(suit).col)
    SU = Style(suit, K, .16); GL = Style(dk, K, .30); BOOT = Style('#0f1012', K, .35); HE = Style(helmet, MATTE, .92); VI = Style('#07080a', MATTE, .97); AC = Style(accent, MATTE, .45); BELT = Style(accent, K, .22); BR = Style('#15161a', CARBON_K, .85); INK = Style('#0c0c0e', MATTE, .4); BU = Style('#b9bcc0', METAL, .75)
    add = lambda t, st: out.append((t[0], t[1], t[2], st)) if len(t[2]) else None
    # out of reach of the wheel: he sits up a little, then the arms grow by up to a tenth
    tl, al = math.radians(tilt), 1.0; up = F((0, math.cos(tl), -math.sin(tl))); axis = F((0, math.sin(tl), math.cos(tl)))      # up: along the wheel's face, axis: towards the driver
    def far(ln): q = F((x+.178*s, y+(.095+.428*math.cos(ln))*s, z+(.08+.428*math.sin(ln))*s)); return np.linalg.norm(q-(W+F((grip, 0, 0))+up*.02+axis*.050*s))/s
    L = math.radians(lean)
    while far(L) > .535 and L > math.radians(lean-9): L -= .01
    al = min(1.12, max(1.0, far(L)/.535)); U = F((0, math.cos(L), math.sin(L))); B = F((0, -math.sin(L), math.cos(L))); X = F((1, 0, 0)); H = F((x, y+.095*s, z+.08*s)); sg = 7 if lo else 12
    # torso: sections across the spine (height, half width, front, back)
    TO = F([(-.095, .135, .085, .085), (-.05, .176, .120, .105), (.06, .172, .126, .108), (.18, .158, .116, .100), (.30, .170, .122, .108), (.395, .180, .124, .114), (.455, .172, .106, .108), (.500, .128, .080, .092), (.530, .074, .064, .072), (.60, .060, .058, .060)])
    if lo: TO = TO[[0, 2, 5, 7]]
    a = np.linspace(0, 2*math.pi, sg, endpoint=False); ex = lambda v, p: np.sign(v)*np.abs(v)**p
    def body(t, ang, d=0.0):
        w, f, b = [np.interp(t, TO[:, 0], TO[:, i]) for i in (1, 2, 3)]; X_, Z_ = ex(np.sin(ang), .82), ex(np.cos(ang), .82); return H+(U[None]*np.broadcast_to(F(t), np.shape(ang))[..., None]+X[None]*(X_*(w+d))[..., None]-B[None]*(Z_*(np.where(np.cos(ang) > 0, f, b)+d))[..., None])*s
    G = np.stack([body(np.full(sg, t), a) for t in TO[:, 0]]); add(net(np.concatenate([np.broadcast_to(G[0].mean(0), (1, sg, 3)), G])), SU)
    # legs and boots
    fl = y-.12*s if floor is None else floor
    for sd in (1, -1) if legs else ():
        h = H+F((sd*.092, -.012, -.02))*s; ank = F((x+sd*.125*s, fl+.105*s, z-reach*s)); kn, ank = ik(h, ank, .43*s, .42*s, (sd*.22, 1, -.15)); P, R = bent(h, kn, ank, .092*s, .064*s, .050*s, 1 if lo else 2)
        if lo: P, R = [P[0], P[3], P[-1]], [R[0], R[3], R[-1]]
        add(net(limb(P, R, 5 if lo else 8, dome=(0, 0))), SU)
        d = unit(F((sd*.06, .34, -1))); q = [ank+F((0, .030*s, .012*s)), ank+F((0, -.03*s, .010*s)), ank+F((0, -.055*s, 0))+d*.05*s, ank+F((0, -.060*s, 0))+d*.12*s, ank+F((0, -.058*s, 0))+d*.185*s]
        if not lo and boots: add(net(limb(q, F([.050, .052, .050, .044, .033])*s, 6, up=(1, 0, 0), dome=(0, 1))), BOOT)
    # arms: shoulder, elbow, a fist round the rim
    for sd in (1, -1):
        sh = H+(U*.428+X*sd*.178-B*(.004+.25*(al-1)))*s; gr = W+X*sd*grip+up*.02; wr = gr+axis*.050*s+X*sd*.012*s-up*.006; el, wr2 = ik(sh, wr, .285*s*al, .262*s*al, (sd*.75, -.9, .15)); P, R = bent(sh, el, wr2, .066*s, .049*s, .036*s, 1 if lo else 2)
        if lo: P, R = [P[0], P[3], P[-1]], [R[0], R[3], R[-1]]
        add(net(limb(P, R, 5 if lo else 8, dome=(1, 0))), SU)
        if lo: continue
        v = unit(gr-wr2); add(net(limb([wr2-v*.052*s, wr2-v*.014*s, wr2+v*.018*s], F([.045, .041, .033])*s, 8, dome=(0, 0))), GL)
        f0 = gr+axis*.006*s; add(net(limb([f0-up*.035*s, f0-up*.010*s, f0+up*.016*s, f0+up*.040*s], F([.031, .036, .0355, .029])*s, 7, up=axis, dome=(.8, .8))), GL); add(net(limb([gr+axis*.034*s-X*sd*.012*s, gr+axis*.030*s-X*sd*.022*s+up*.022*s, gr+axis*.022*s-X*sd*.026*s+up*.046*s], F([.017, .015, .012])*s, 5, dome=(0, 1))), GL)
        # quartered mark on the shoulder, bent over it
        o = unit(X*sd-B*.10+U*.10); e1 = unit(np.cross(U, o)); e2 = np.cross(o, e1); _mark(add, lambda p, q: sh+(o*math.sqrt(max(.0735**2-p*p-q*q, 0))+e1*p+e2*q)*s, .032, AC, INK, o)
    # belts: over the shoulders to a round buckle, and across the hips
    if not lo:
        for sd in (1, -1):
            t = F([.515, .47, .40, .30, .19, .085]); xx = F([.080, .100, .098, .078, .050, .022]); w = np.interp(t, TO[:, 0], TO[:, 1]); q = lambda dx: body(t, np.arcsin(np.clip((xx+dx)/w, 0, 1)**(1/.82))*sd, .009); add(net(np.stack([q(-.021), q(.021)], 1), False, look=-B), BELT)
            t = F([.045, .035, .015, -.01]); an = F([.12, .55, 1.05, 1.5])*sd; add(net(np.stack([body(t-.020, an, .010), body(t+.020, an, .010)], 1), False, look=-B+X*sd*.6), BELT)
        k = np.linspace(0, 2*math.pi, 10, endpoint=False); ctr = body(F([.060]), F([0.]), .004)[0]; ring = lambda r, d: ctr+(X[None]*np.cos(k)[:, None]+U[None]*np.sin(k)[:, None])*r*s-B*d*s; add(net(np.stack([ring(.034, 0), ring(.034, .014), ring(.028, .018), ring(.001, .018)])), BU)
        # neck brace: a carbon yoke that rises behind the helmet
        an = np.linspace(-2.25, 2.25, 11); hi_ = .040+.050*np.cos(an/2.25*math.pi/2)**2; r0, r1 = .098, .112; c0 = H+(U*.495+B*.012)*s; f = lambda r, h: c0+(X[None]*(np.sin(an)*r*1.05)[:, None]+B[None]*(np.cos(an)*r)[:, None]+U[None]*np.broadcast_to(h, an.shape)[:, None])*s
        add(net(np.stack([f(r1+.012, 0*an-.02), f(r1, hi_), f(r0, hi_), f(r0, 0*an-.02)], 1)), BR)
    # helmet, visor, marks
    hc = H+(U*.520+F((0, .163, -.012)))*s; yw = math.radians(look); cy, sy = math.cos(yw), math.sin(yw); T = lambda p: hc+np.stack([p[..., 0]*cy-p[..., 2]*sy, p[..., 1], p[..., 0]*sy+p[..., 2]*cy], -1)*s
    n = 8 if lo else 20; a = 2*math.pi*np.arange(n)/n; ys = HEL[:, 0] if not lo else HEL[[0, 2, 4, 6, 8, 10], 0]
    add(net(T(np.stack([_hel(np.full(n, yy), a) for yy in ys]))), HE)
    if lo:
        v = np.linspace(-1.2, 1.2, 4); add(net(T(np.stack([_hel(np.full(4, yy), v, .006) for yy in (.045, -.034)])), False, look=(0, 0, -1)), VI); return out
    v = np.linspace(-1.32, 1.32, 11); k = np.abs(v/1.32)**3; yt, yb = .058-.026*k, -.036+.020*k; rows = [(1, -.004), (1, .0045), (.80, .0055), (.38, .006), (0, .0045), (0, -.004)]; V = T(np.stack([_hel(yb+(yt-yb)*q, v, d) for q, d in rows]))
    V = np.concatenate([T(np.stack([_hel(yb[:1]+(yt-yb)[:1]*q, v[:1]*1.004, -.004) for q, d in rows])), V, T(np.stack([_hel(yb[-1:]+(yt-yb)[-1:]*q, v[-1:]*1.004, -.004) for q, d in rows]))], 1)
    add(net(V[:3], False, look=(0, .4, -1)), AC); add(net(V[2:], False, look=(0, 0, -1)), VI)
    # chin vent and a small lip at the back, as on a real circuit helmet
    for sd in (1, -1): v = np.linspace(.10, .50, 4)*sd; add(net(T(np.stack([_hel(-.090+.010*np.abs(v), v, .0015), _hel(-.104+.004*np.abs(v), v, .0015)])), False, look=(0, 0, -1)), INK)
    v = math.pi+np.linspace(-.75, .75, 7); e = np.cos((v-math.pi)/.75*math.pi/2)**.6; add(net(T(np.stack([_hel(np.full(7, .100), v, .000), _hel(.094-0*v, v, .004+.014*e), _hel(.086-0*v, v, .004+.014*e), _hel(np.full(7, .070), v, .0)])), False, look=(0, 0, 1)), HE)
    for sd in (1, -1): _mark(add, lambda p, q, sd=sd: T(_hel(-.030+q+.045, sd*(math.pi/2+.30+p/.135), .0040)), .030, AC, INK, (sd*cy, 0, sd*sy))
    return out

def _mark(add, at, r, light, dark, out=None):
    """The quartered roundel of a crash test, on any surface at(p, q)."""
    for i in range(4):
        t = np.linspace(i*math.pi/2, (i+1)*math.pi/2, 4); P = F([at(0, 0)]+[at(r*math.cos(b), r*math.sin(b)) for b in t]); I = [(0, 1+j, 2+j) for j in range(3)]; n = unit(np.cross(P[1]-P[0], P[4]-P[0])); n = -n if out is not None and n@F(out) < 0 else n; add((P, np.broadcast_to(n, P.shape).copy(), F(I).astype(int)), light if i % 2 else dark)

def put(c, part, seat, wheel, **k):
    """Draw the dummy into a Car of the kits (c.tri) or a wl.Mesh. In a kit c.lo decides which version."""
    k.setdefault('lo', bool(getattr(c, 'lo', False)))
    for P, N, I, st in parts(seat, wheel, **k):
        if hasattr(c, 'tri'):
            c.tri(P[I], N[I], st, part, mirror=False)
        else:
            i = I.ravel(); l = len(i); g = np.cross(P[I[:, 1]]-P[I[:, 0]], P[I[:, 2]]-P[I[:, 0]]); f = (g*N[I].sum(1)).sum(1) < 0; I = I.copy(); I[f] = I[f][:, [0, 2, 1]]; i = I.ravel(); c.P += [tuple(p) for p in P[i].tolist()]; c.N += [tuple(p) for p in N[i].tolist()]
            c.C += [st.col]*l; c.M += [(st.kind, int(st.gloss*255), int(st.glow*255), part if isinstance(part, int) else 0)]*l; c.C2 += [(*st.col2, 0)]*l; c.UV += [(0, 0)]*l

if __name__ == '__main__':      # a look at him on a plain seat: dummy.py out.bin
    from wl import Mesh, write_pack
    from kit_b import Car, seat, steering
    t = {}
    for lo in (False, True):
        c = Car('dummy_lo' if lo else 'dummy', lo, r=.3, r2=.3, track=1, zF=-1, zR=1); put(c, 'shell', (0, .40, 0), (0, .82, -.42), cabin=False); print(c.stat)
        if not lo: seat(c, 0, .22, -.30, mirror=False); steering(c, 0, .82, -.42, r=.178)
        t[lo] = c.done().finish(rays=24, dist=1.1, n16=True)
    write_pack(sys.argv[1], [t[False], t[True]])
