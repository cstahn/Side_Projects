"""Shared by all tall vehicles (vans, buses, trucks, open cars), whichever kit they are built with: what a chase camera and a roll-over see.
  under-body   pans, spine, silencer, tip, gearbox: floor in two or three greys, exhaust line, driven axle; card, sillplate: the inside of a door and its opening
  plate, sign  number plates and block letters cut from Inter (OFL), instead of the kits' stroke letters
  writer(f)    wraps wl.write_pack: keeps the baked shade of tyres, undersides, inner door skins and bays above a floor (they are baked shut and standing on the ground, but seen open and in the air), and
               writes meta tailLine and lampLine: 5 to 7 points [x, y, z] spread evenly along the lit graphics from left to right, measured on the finished mesh.
Everything takes a Car of kit_b (tri, cap, grid, tube, turn, box). Space: x right, y up, front -z, metres."""
import math
from functools import lru_cache
from itertools import permutations
import numpy as np
from wl import Style, MATTE, METAL, RUBBER, HEAD, TAIL, CARBON_K, GRILLE_K, CABIN_K, PAINT, PAINT2, GLASS
F = lambda x: np.asarray(x, float)
PAN1, PAN2, PAN3 = Style('#62666c', MATTE, .30), Style('#7f848b', MATTE, .34), Style('#999ea5', MATTE, .36); PIPE = Style('#aca79d', MATTE, .62); CASE = Style('#92979d', MATTE, .5)      # pale on purpose: below a car there is only the light the road gives back
DRUM = Style('#75797f', MATTE, .35); HANGER = Style('#26282b', MATTE, .3)
BRIGHT = Style('#8a8d91', METAL, .52); RIMB = Style('#a3a6aa', METAL, .56); SOOT = Style('#0a0908', MATTE, .08); SILL = Style('#a3a7ac', METAL, .6); CARD = Style('#6d7178', CABIN_K, .3); CARD2 = Style('#3f4248', CABIN_K, .35); GRIPM = Style('#b9bcc0', METAL, .7); SPK = Style('#17181a', MATTE, .4); BAY = Style('#565b62', MATTE, .3)

# ------------------------------------------------------------------ under the floor
def pans(c, y, segs, ribs=(.30, .74), part='shell', dy=.0):
    """Floor panels [(z0, z1, half width[, style])], front to rear, in two greys, each with swages pressed into it. y: their height (the lowest thing at that height is seen from below)."""
    for i, s in enumerate(segs):
        z0, z1, x = s[:3]; st = s[3] if len(s) > 3 else (PAN1, PAN2)[i % 2]; q = y+dy*(i % 2); c.cap([(0, q, z0), (x, q, z0), (x, q, z1), (0, q, z1)], (0, -1, 0), st, part)
        if c.hi and z1-z0 > .3:
            for k in ribs: a, b = z0+.07, z1-.07; w = .030; c.grid(F([[(x*k-w, q-.001, z), (x*k-w*.5, q-.016, z), (x*k+w*.5, q-.016, z), (x*k+w, q-.001, z)] for z in (a, b)]), PAN2 if st is not PAN2 else PAN3, part, 25, look=(0, -1, 0))
def silencer(c, x, y, z0, z1, r=.10, st=PIPE, part='shell', flat=.72, mirror=False, seg=12):
    """Oval silencer lying along z."""
    a = np.linspace(0, 2*math.pi, seg if c.hi else 6, endpoint=False); ring = lambda z, k: np.stack([x+np.cos(a)*r*k, y+np.sin(a)*r*k*flat, 0*a+z], -1); c.grid(np.stack([ring(z0, .55), ring(z0+.03, 1), ring(z1-.03, 1), ring(z1, .55)]), st, part, 40, wv=True, mirror=mirror); c.cap(ring(z0, .55), (0, 0, -1), st, part, mirror); c.cap(ring(z1, .55), (0, 0, 1), st, part, mirror)
def spine(c, y, z0, z1, axle=None, x=0.0, gear=.46, part='shell', r=.036, w=.74, housing=.135):
    """Gearbox behind the engine, propeller shaft, driven axle with its housing. z0: front of the gearbox, axle = (y, z) of the rear axle, or None. y: middle of the gearbox."""
    if c.lo: return
    c.box((x-.15, y-.10, z0), (x+.15, y+.11, z0+gear*.55), CASE, part, .02, mirror=False); c.box((x-.10, y-.085, z0+gear*.55), (x+.10, y+.075, z0+gear), CASE, part, .015, mirror=False)
    ya, za = axle or (y, z1); c.tube([(x, y, z0+gear-.02), (0, ya, za-.15)], r, PIPE, part, 8, mirror=False); [c.tube([(px, py, pz-.03), (px, py, pz+.03)], r*1.6, CASE, part, 8, mirror=False, caps=True) for px, py, pz in ((x, y, z0+gear+.03), (0, ya, za-.19))]
    if axle: c.tube([(0, ya, za), (w, ya, za)], .050, PAN3, part, 8); c.turn([(za-.17, 0), (za-.165, .05), (za-.09, .085), (za-.05, housing), (za+.05, housing), (za+.105, .09), (za+.115, 0)], 14, CASE, part, (0, ya, 0), 'z', mirror=False, ang=50, flip=True)
def exhaust(c, pts, r=.032, part='shell', mirror=False, st=PIPE, seg=8):
    """Pipe with soft bends through pts."""
    P = F(pts); o = [P[0]]
    for i in range(1, len(P)-1):
        a, b = P[i-1]-P[i], P[i+1]-P[i]; la, lb = np.linalg.norm(a), np.linalg.norm(b); d = min(.10, la*.45, lb*.45); A, B = P[i]+a/la*d, P[i]+b/lb*d; o += [A, (A+B)/4+P[i]/2, B] if c.hi else [P[i]]
    c.tube(o+[P[-1]], r, st, part, seg if c.hi else 4, mirror=mirror)
def tip(c, at, r=.045, L=.17, part='shell', mirror=True, seg=18, st=None, wide=1.0, lean=0.0):
    """Exhaust tip of brushed steel with a flat lip 9 mm wide, 13 cm of soot inside, looking back. at: middle of its mouth. wide: how much wider than high."""
    st = st or BRIGHT; x, y, z = at; a = np.linspace(0, 2*math.pi, seg if c.hi else 8, endpoint=False); ring = lambda q, dz: np.stack([x+np.cos(a)*(r*q+r*(wide-1)*np.sign(np.cos(a))*0)*wide, y+np.sin(a)*r*q, z+dz-lean*np.sin(a)*r*q], -1); f = lambda rows, s, ang, look=None: c.grid(np.stack(rows), s, part, ang, wv=True, mirror=mirror, look=look); m = F((x, y, 0))
    if c.lo: f([ring(.95, -L), ring(1, 0)], st, 60); c.cap(ring(.98, 0), (0, 0, 1), st, part, mirror); c.cap(ring(.70, .003), (0, 0, 1), SOOT, part, mirror); return
    f([ring(.93, -L), ring(1, -.012), ring(.985, -.002)], st, 60); k = 1-.0095/r; f([ring(.985, -.002), ring(.965, .002), ring(k, .002), ring(k-.02, -.005)], RIMB, 25, (0, 0, 1)); inn = lambda p: (m-p)*F((1, 1, 0)); f([ring(k-.02, -.005), ring(k-.06, -min(.13, L*.9))], SOOT, 60, inn); c.cap(ring(k-.06, -min(.13, L*.9)), (0, 0, 1), SOOT, part, mirror)

# ------------------------------------------------------------------ doors
def card(c, part, X, z0, z1, y0, y1, arm=.50, st=CARD, st2=CARD2, mirror=True, lift=.012):
    """Inner panel of a right-hand door, seen from the cabin: X(z, y) = x of the bare inner skin. Two-tone panel with a pocket, armrest, pull handle, speaker."""
    if c.lo: return
    X = X if callable(X) else (lambda z, y, x=X: 0*F(z)+x); H = y1-y0; P = lambda z, y, d=0.0: F((float(np.ravel(X(z, y))[0])-lift-d, y, z)); n = (-1, 0, 0)
    def plate_(a0, a1, b0, b1, s, d=0.0, e=.012, nz=2):      # a low board with sloping edges
        zz = np.linspace(a0, a1, nz+1); G = F([[P(z, b0+e*k, d-(0 if k else .012)) for z in zz] for k in (0, 1)]+[[P(z, b1-e*k, d-(0 if k else .012)) for z in zz] for k in (1, 0)]); c.grid(G, s, part, 25, look=n, mirror=mirror)
    ym = y0+H*arm; plate_(z0+.04, z1-.04, y0+.05, ym-.02, st2); plate_(z0+.03, z1-.03, ym+.02, y1-.02, st)
    a, b = z0+(z1-z0)*.30, z1-.07; q0, q1 = P(a, ym), P(b, ym); G = F([[q+F((dx, dy, 0)) for q in (q0, q1)] for dx, dy in ((.0, -.05), (-.055, -.012), (-.060, .012), (-.050, .024), (0, .026))]); c.grid(G, st, part, 30, look=lambda m: F((-1, .25, 0))+0*m, mirror=mirror); [c.cap(G[:, i], (0, 0, s), st, part, mirror) for i, s in ((0, -1), (1, 1))]
    h0, h1 = P(z0+(z1-z0)*.62, ym+H*.17), P(z0+(z1-z0)*.84, ym+H*.19); c.tube([h0+F((.01, 0, 0)), h0-F((.040, 0, 0)), h1-F((.040, 0, 0)), h1+F((.01, 0, 0))], .010, GRIPM, part, 5, mirror=mirror)
    ce = P(z0+(z1-z0)*.22, y0+H*.24, .004); r = min(.085, H*.15); a = np.linspace(0, 2*math.pi, 12, endpoint=False); R = lambda k, d: ce+np.stack([0*a-d, np.sin(a)*r*k, np.cos(a)*r*k], -1); c.grid(np.stack([R(1.12, -.010), R(1.10, .006), R(.94, .006), R(.90, .0)]), GRIPM, part, 30, wv=True, look=n, mirror=mirror); c.cap(R(.90, 0), n, SPK, part, mirror)
def sillplate(c, x0, x1, y, z0, z1, st=SILL, part='shell'):
    """Bright tread plate in the door opening."""
    c.cap([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], (0, 1, 0), st, part)
    if c.hi: c.cap([(x1, y, z0), (x1, y-.05, z0), (x1, y-.05, z1), (x1, y, z1)], (1, 0, 0), st, part)

# ------------------------------------------------------------------ letters
FONTS = '/usr/share/fonts/opentype/inter/'
@lru_cache(None)
def _font(name):
    from fontTools.ttLib import TTFont
    f = TTFont(FONTS+name+'.otf'); return f, f.getGlyphSet(), f.getBestCmap(), f['head'].unitsPerEm
def words(s, size, font='Inter-Bold', track=0.0, n=2, align=.5, wide=1.0):
    """Outlines of a word as closed polylines (x right, y up from the base line). size: height of a capital; track: extra space, share of size."""
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    f, gs, cm, em = _font(font); k = size/(f['OS/2'].sCapHeight or em*.727); out = []; x = 0.0
    for ch in s:
        g = gs[cm[ord(ch)]]; pen = DecomposingRecordingPen(gs); g.draw(pen); cur = []
        for op, a in pen.value:
            if op == 'moveTo': cur = [F(a[0])]
            elif op == 'lineTo': cur.append(F(a[0]))
            elif op == 'curveTo': p0 = cur[-1]; p1, p2, p3 = map(F, a); cur += [(1-t)**3*p0+3*(1-t)**2*t*p1+3*(1-t)*t*t*p2+t**3*p3 for t in np.linspace(0, 1, n+1)[1:]]
            elif op == 'qCurveTo': p0 = cur[-1]; p1, p2 = F(a[0]), F(a[-1]); cur += [(1-t)**2*p0+2*(1-t)*t*p1+t*t*p2 for t in np.linspace(0, 1, n+1)[1:]]
            elif op in ('closePath', 'endPath') and len(cur) > 2: q = F(cur); q = q[np.linalg.norm(q-np.roll(q, 1, 0), axis=1) > 1e-6]; out.append((q*k+F((x, 0)))*F((wide, 1)))
        x += g.width*k+track*size
    w = (x-track*size)*wide; return [q-F((w*align, 0)) for q in out]
def _tri(polys):
    from mathutils import Vector as V
    from mathutils.geometry import delaunay_2d_cdt
    E, P, b = [], [], 0
    for p in polys: k = len(p); P.append(p); E += [(b+i, b+(i+1) % k) for i in range(k)]; b += k
    vo, _, fo, *_ = delaunay_2d_cdt([V(p) for p in np.concatenate(P).tolist()], E, [], 0, 1e-7, True); U = F([tuple(v) for v in vo]); T = np.array([list(f) for f in fo]); m = U[T].mean(1); odd = np.zeros(len(m), int)
    for p in polys: a, b_ = p, np.roll(p, -1, 0); y = m[:, 1][:, None]; h = (a[:, 1] > y) != (b_[:, 1] > y); xc = a[:, 0]+(y-a[:, 1])/np.where(b_[:, 1] == a[:, 1], 1e-12, b_[:, 1]-a[:, 1])*(b_[:, 0]-a[:, 0]); odd += (h & (m[:, 0][:, None] < xc)).sum(1)
    return U, T[odd % 2 == 1]
def sign(c, text, at, h, st, part, U=(1, 0, 0), W=(0, 1, 0), font='Inter-Bold', track=.05, fit=None, up=.003, thick=0.0, n=2, look=None, wide=1.0, side=None):
    """Letters cut from Inter on a plane: at = middle, U = reading direction, W = up; fit: greatest width; thick: they stand that far proud, with walls (style side). look: points -> points, to lay them on a curved face."""
    if c.lo: return
    un = lambda v: F(v)/np.linalg.norm(F(v)); U, W = un(U), un(W); N = np.cross(U, W); q = words(text, h, font, track, n, wide=wide); a = np.concatenate(q); w = np.ptp(a[:, 0]); mid = (a[:, 0].min()+a[:, 0].max())/2; k = min(1, fit/w) if fit else 1; q = [(p-F((mid, h/2)))*F((k, 1)) for p in q]; to = lambda p, d: (lambda X: X if look is None else look(X))(F(at)+p[:, :1]*U+p[:, 1:]*W+N*d); P, T = _tri(q); X = to(P, up+thick); c.tri(X[T], np.broadcast_to(N, (len(T), 3, 3)), st, part, False)
    if thick:
        for p in q:
            A, B = to(p, up+thick), to(p, up-.001); e = np.roll(p, -1, 0)-p; o = np.stack([e[:, 1], -e[:, 0]], -1); o = o/np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-9); o = o[:, :1]*U+o[:, 1:]*W; c.strip(A, B, np.stack([o, o], 1), np.stack([o, o], 1), side or st, part, False, True)
def plate(c, at, w=.47, h=.115, text='T1L 0SS', part='bumperR', face=1, lean=0.0, col='#e8eaec', ink='#101114', nx=4):
    """Number plate: pressed sheet with a dark rim line and letters from Inter that are big enough for a phone. at: middle of its front; face: 1 looks back, -1 looks forward."""
    x, y, z = at; st = Style(col, MATTE, .55); ik = Style(ink, MATTE, .45)
    if c.lo: c.cap([(x+a*w/2, y+b*h/2, z) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], (0, 0, face), st, part, False); return
    e = .007; xs = np.linspace(-w/2, w/2, nx+1); G = F([[(x+a, y-h/2, z-face*e), (x+a, y-h/2, z), (x+a, y+h/2, z), (x+a, y+h/2, z-face*e)] for a in xs]); c.grid(G, st, part, 40, look=lambda m: (m-F((x, y, z-face*.05)))*F((0, 1, 1)), mirror=False); [c.cap(G[i], (s, 0, 0), st, part, False) for i, s in ((0, -1), (-1, 1))]
    r, t = .009, .0045; o = lambda d: F([(-w/2+d, -h/2+d), (w/2-d, -h/2+d), (w/2-d, h/2-d), (-w/2+d, h/2-d)]); A, B = [np.column_stack([x+p[:, 0], y+p[:, 1], np.full(4, z+face*.0014)]) for p in (o(r), o(r+t))]; c.strip(A, B, np.full((4, 3), F((0, 0, face))), np.full((4, 3), F((0, 0, face))), ik, part, False, True)
    sign(c, text, (x, y, z), h*.60, ik, part, U=(face, 0, 0), font='Inter-Bold', track=.10, fit=w*.86, up=.0018)

# ------------------------------------------------------------------ the last pass
def _spots(o, kind, back, part=18):
    """5 to 7 points along the lit graphics, left to right, on the mesh itself."""
    P, C, M, I = o['P'], o['C'], o['M'], o['I'].reshape(-1, 3); a = I[:, 0]; ok = (M[a, 0] == kind) & (P[I].mean(1)[:, 2]*(1 if back else -1) > 0); amber = (C[a, 1] > 90) if kind == TAIL else 0*a > 0; ok &= ~amber; yb = o['meta'].get('tailbox' if back else 'lampbox'); ok &= (P[I].mean(1)[:, 1] > yb[0]) & (P[I].mean(1)[:, 1] < yb[1]) if yb else ok; q = ok & (M[a, 3] == part); ok = q if q.any() else ok
    if not ok.any(): return None
    T = P[I[ok]].astype(float); T = np.concatenate([T, T*F((-1, 1, 1))]); T = T[np.lexsort((T.mean(1)[:, 1], T.mean(1)[:, 0]))]; ar = np.linalg.norm(np.cross(T[:, 1]-T[:, 0], T[:, 2]-T[:, 0]), axis=1); r = np.random.default_rng(5); t = T[r.choice(len(T), 6000, p=ar/ar.sum())]; u, v = r.random((2, 6000)); f = u+v > 1; u, v = np.where(f, 1-u, u), np.where(f, 1-v, v); X = t[:, 0]+(t[:, 1]-t[:, 0])*u[:, None]+(t[:, 2]-t[:, 0])*v[:, None]
    R = X[X[:, 0] > 0]; whole = R[:, 0].min() < .10 and np.histogram(R[:, 0], np.linspace(0, R[:, 0].max(), 9))[0].min() > 20
    def km(X, k):      # even spread along any shape: a few steps of k-means from the ends of its long axis, then back onto the lamp
        d = X-X.mean(0); ax = np.linalg.svd(d[::7], full_matrices=False)[2][0]; s = d@ax; e = np.linspace(s.min(), s.max(), k*2+1)[1::2]; c = X[[np.argmin(np.abs(s-q)) for q in e]]
        for _ in range(30): g = np.argmin(((X[:, None]-c[None])**2).sum(-1), 1); c = F([X[g == i].mean(0) if (g == i).any() else c[i] for i in range(k)])
        return F([X[np.argmin(((X-p)**2).sum(1))] for p in c])
    if whole: c = km(R, 3); c = c[np.argsort(c[:, 0])]; m = X[np.argmin(np.abs(X[:, 0])+.05*np.abs(X[:, 1]-np.median(X[np.abs(X[:, 0]) < .2][:, 1])))]*F((0, 1, 1)); c = np.concatenate([c[::-1]*F((-1, 1, 1)), m[None], c])
    else: c = km(R, 3); c = F(min(permutations(c), key=lambda q: np.linalg.norm(q[0]-q[1])+np.linalg.norm(q[1]-q[2]))); d = c[2]-c[0]; c = c if (d[0] if abs(d[0]) > .06 else d[1]) > 0 else c[::-1]; c = np.concatenate([c[::-1]*F((-1, 1, 1)), c])
    return [[round(float(v), 3) for v in p] for p in c]
def lift(o, bays=()):
    """Shade is baked with every door shut and the wheels on the road. Nothing that can be seen open, off or upside down may stay black: a floor for the shade, and near-black undersides, door skins and bays
    get a grey of their own (corner by corner, no triangle changes). bays: [(half width, y0, y1, z0, z1, least)]. Wheel arches stay dark."""
    P, N, M, A, C = o['P'], o['N'], o['M'], o['A'], o['C']; A = A.astype(int); m = o['meta']; part, kind = M[:, 3], M[:, 0]; soft = np.isin(kind, (MATTE, METAL, CARBON_K, CABIN_K, GRILLE_K)); wheel = (part >= 10) & (part <= 13); r = o['meta'].get('wheelR', [.45]); r = max(r) if not isinstance(r[0], (list, tuple)) else .45; up = lambda k, v: A.__setitem__(k, np.maximum(A[k], v)); fl = m.pop('under', r*1.7+.05)
    arch = (np.abs(P[:, 0]) > .42) & (P[:, 1] > r*.75) & ((np.abs(P[:, 2]-m.get('zF', -9)) < r*1.4) | (np.abs(P[:, 2]-m.get('zR', 9)) < r*1.4)); black = (C.max(1) < 34) & np.isin(kind, (MATTE, CABIN_K)); paint = lambda k, col: C.__setitem__(k & black, col)
    up(wheel & (kind == RUBBER), 215); body = ~wheel & soft; low = body & (P[:, 1] < fl) & ~arch; paint(low & (N[:, 1] < -.7), PAN1.col); paint(np.isin(part, (5, 6)) & (N[:, 0]*np.sign(P[:, 0]) < -.6), CARD.col); C[low & (kind == METAL) & (C.max(1) < 78) & (N[:, 1] < -.35)] = CASE.col; up(low & (N[:, 1] < -.35), 205); up(low & (N[:, 1] >= -.35) & (np.abs(P[:, 0]) < .80), 125)
    s = np.sign(P[:, 0]); up(body & np.isin(part, (5, 6)) & (N[:, 0]*s < -.3), 170); up(body & (part == 4) & (N[:, 2] < -.3), 165); up(body & (part == 3) & (N[:, 1] < -.3), 165)
    for w, y0, y1, z0, z1, least in bays: k = body & (np.abs(P[:, 0]) < w) & (P[:, 1] > y0) & (P[:, 1] < y1) & (P[:, 2] > z0) & (P[:, 2] < z1) & (part == 0) & ~np.isin(kind, (GRILLE_K,)); up(k, least); paint(k, BAY.col)
    o['A'] = np.clip(A, 0, 255).astype(np.uint8); return o
def writer(write):
    def f(path, items, **k):
        for o in items:
            m = o['meta'] = dict(o['meta']); lift(o, m.pop('bays', ()))
            for name, kind, back in (('tailLine', TAIL, True), ('lampLine', HEAD, False)):
                q = _spots(o, kind, back) if name not in m else m[name]
                if q: m[name] = q
            [m.pop(k, None) for k in ('tailbox', 'lampbox')]
            print(o['name'], len(o['I'])//3, 'triangles', len(o['P']), 'corners', 'tailLine', m.get('tailLine'), 'lampLine', m.get('lampLine'))
        return write(path, items, **k)
    return f
