"""Shared by the three vans (ballast, lastsupper, van), on top of kit_b.
  Hull      one surface from the sill to the roof edge for one-box bodies: a ring of control points per height, so nose, bonnet and windscreen are one sheet (kit_b's Skin has one plan line only)
  VCar      kit_b's Car that can also draw on the LEFT side only (mirror='L'): serving hatch right, lettering left
  panelz    a panel with crisp areas in other colours cut into the same metal (two-tone, stripes, lettering): vinyl that follows every dent
  letters   outlines of real letters (Inter, OFL) as closed polylines; small(): cheap stroke letters for small print
  raised    a thin plate with bevelled edges on any surface; studs: bolts and rivets; truckwheel: commercial wheel with hand holes; and the small things a working vehicle has."""
from kit_b import *
import copy
import car_tall_common as TC
from car_tall_common import pans, silencer, spine, exhaust, tip, card, sillplate, DRUM, PAN1, PAN2, PAN3, PIPE, CASE, BRIGHT, SILL, BAY
write_pack = TC.writer(write_pack)      # tail and lamp lines, no black undersides
KINDS['cut'] = dict(off=.0020, r=0, steps=0, deep=0)      # the far side of a joint between two plates that never move: a gap, but the neighbour draws its wall
from functools import lru_cache

BOLT = Style('#7d8085', METAL, .55); RAWST = Style('#74777b', METAL, .50); GREYM = Style('#4c4f54', METAL, .5); INOX = Style('#c3c6ca', METAL, .78); RUBB = Style('#121213', MATTE, .12); WHITEV = Style('#eceef0', MATTE, .7); INKV = Style('#14161a', MATTE, .6)
AMBERR = Style('#e07b10', MATTE, .92); REDR = Style('#9c1210', MATTE, .92); WHITER = Style('#dfe3e6', MATTE, .9); GREYV = Style('#6f7378', MATTE, .5)

# ====================================================================== surfaces
class Hull(Skin):
    """levels: [(h, points)]: h = height on the sides (the chart's second axis), points = control points [(x, z) or (x, z, y)] from the middle of the nose to the middle of the tail,
    the same number in every level; y only where the metal is not at height h (nose, windscreen). The last level is the edge line and lies on the roof field `top`.
    Chart (u, q): u = metres along level `ref`, q = height on the sides; beyond q = S - ra it rolls over into the roof. Everything of kit_b that takes a Skin takes a Hull."""
    def __init__(s, levels, top, ra, rb, ref=2, feats=(), bottom=None, k=3):
        s.hs = F([l[0] for l in levels]); K = len(levels); n = len(levels[0][1]); P = np.zeros((n, K, 3)); s.S = float(s.hs[-1])
        for j, (h, pts) in enumerate(levels):
            for i, p in enumerate(pts): P[i, j] = (p[0], p[2] if len(p) > 2 else h, p[1])
        P[:, -1, 1] = top(P[:, -1, 0], P[:, -1, 2]); s.M = Plan(P[:, ref][:, [0, 2]]); s.L = s.M.L; e = (0, s.L); Q_ = np.concatenate([P, P[-2:0:-1]*F([-1, 1, 1])]); m = len(Q_); idx = np.arange(-k, m+k) % m
        s.B = BSpline(np.arange(len(idx)+k+1)-k-(k+1)/2, Q_[idx], k); s.dB = s.B.derivative(); s.m = m; s.K = K
        kn = np.r_[[0.]*3, np.linspace(0, 1, K-2), [1.]*3]; t = np.linspace(0, 1, 1600); s._bas = BSpline(kn, np.eye(K), 3); s._v = CubicSpline(BSpline(kn, s.hs, 3)(t), t)
        s.yb = cf(bottom if bottom is not None else float(s.hs[0])+.02, e); s.H = top; s.top = Field(top); s.ra, s.rb = cf(ra, e), cf(rb, e); s.feats = list(feats); s._tu = np.linspace(-.2, s.L+.2, 2600); s._tE = s.E(s._tu)[0][:, [0, 2]]
    def _t(s, u): return np.mod(s.M.t(s.M.wrap(u)), s.m)
    def _w(s, q): h = s.hs; c = np.clip(q, h[0], h[-1]); w = s._bas(np.clip(s._v(c), 0, 1)); d = 1e-3; lo = np.clip(q-h[0], None, 0); hi = np.clip(q-h[-1], 0, None); return w+(s._bas(np.clip(s._v(h[0]+d), 0, 1))-s._bas(0.))*(lo/d)[..., None]+(s._bas(1.)-s._bas(np.clip(s._v(h[-1]-d), 0, 1)))*(hi/d)[..., None]
    def E(s, u): t = s._t(F(u)); c = s.B(t)[..., -1, :]; d = s.dB(t)[..., -1, :]; e = np.stack([c[..., 0], s.H(c[..., 0], c[..., 2]), c[..., 2]], -1); return e, unit(np.stack([d[..., 2], -d[..., 0]], -1))
    def ring(s, u, q):
        u, q = np.broadcast_arrays(F(u), F(q)); t = s._t(u); w = s._w(q)[..., None]; p = (s.B(t)*w).sum(-2)
        if s.feats:
            d = (s.dB(t)*w).sum(-2); n = unit(np.stack([d[..., 2], 0*q, -d[..., 0]], -1)); f = s.fold(u); p = p+n*sum(g(f, q, p[..., 0], p[..., 2]) for g in s.feats)[..., None]
        return p
    def _fil(s, u): w = s.fold(u); qa = s.S-s.ra(w); A = _ends_(lambda q: s.ring(u, q), qa); B = _ends_(lambda b: s.over(u, b), s.rb(w)); return qa, A, B, _blen_(A, B)
    def qa(s, u): return s.S-s.ra(s.fold(u))
    def at_end(s, x, y, tail=False):
        x, y = np.broadcast_arrays(np.atleast_1d(F(x)), np.atleast_1d(F(y))); a = s.M.at_x(.96*s.M._p[:, 0].max(), tail); return seek(s, np.stack([x, y], -1), 'xy', box=(s.L+.05, a, s.hs[0], s.S-.02) if tail else (-.05, a, s.hs[0], s.S-.02), n=(70, 90))
import kit_b as _kb
_ends_, _blen_ = _kb._ends, _kb._blen

def side(S, *p, n=60, fair=False):
    """Polyline drawn in the side view, points (z, y), on the chart of a Hull or Skin. fair: a soft curve near the points instead of straight pieces."""
    q = bend(p, n) if fair else dense(p, .02); return S.at_side(q[:, 0], q[:, 1])
def end(S, *p, tail=False, fair=False, n=60):
    """The same in the front (tail=True: rear) view, points (x, y) with x >= 0."""
    q = bend(p, n) if fair else dense(p, .02); return S.at_end(q[:, 0], q[:, 1], tail)
def posts_(S, nx=(.93, .36), rear=True):
    """Upright mesh lines where the body turns its rear corner: the far version needs them, or one triangle spans side and tail."""
    u = np.linspace(S.L*.55, S.L, 800); n = S.M.n_(u)[:, 0]; return [np.array([(float(np.interp(-k, -n, u)), q) for q in np.linspace(S.hs[0]+.03, S.S-(.02 if Q['lo'] else float(S.ra(S.L*.8))+.03), 4 if Q['lo'] else 13)]) for k in nx]
def dense(p, h=.02, close=False):
    p = F(p); p = np.concatenate([p, p[:1]]) if close else p; o = []
    for a, b in zip(p, p[1:]): k = max(1, int(np.ceil(np.linalg.norm(b-a)/h))); o.append(a+(b-a)*(np.arange(k)/k)[:, None])
    return np.concatenate(o+([] if close else [p[-1:]]))
def rside(S, pts, r, n=7): return S.at_side(*dense(rounded(pts, r, n), .03, True).T)      # closed outline with round corners, side view
def rend(S, pts, r, tail=False, n=7): return S.at_end(*dense(rounded(pts, r, n), .03, True).T, tail)

class Loop(_kb.Loop):
    """kit_b's outline, plus kinds with a star: 'gap*' = a gap sampled finely, where a shut line runs over a tight fold (the chart is straight there, the metal is not)."""
    def __init__(s, pieces, hole=False, h=.065, ang=14, lo=False):
        q = []; star = []
        for p, k in pieces:
            f = k.endswith('*') and k != 'seam*'; k = k.rstrip('*') if f else k; p = F(p); q.append((p if k == 'seam*' else thin(p, min(h, .050) if f or k == 'arch' else h, 12 if f else ang), 'seam*')); star += ['seam' if k == 'seam*' else k]*(len(q[-1][0])-1)
        super().__init__(q, hole, h, ang, lo); lo = lo or Q['lo']; P = np.concatenate([a[:-1] for a, _ in q]); keep = np.linalg.norm(np.roll(P, -1, 0)-P, axis=1) > 1e-6; P = P[keep]; K = [k for k, a in zip(star, keep) if a]
        if (area(P) > 0) == hole: P = P[::-1]; K = K[::-1][1:]+K[::-1][:1]
        s.nom = P; s.kind = K; off = F([0 if lo else KINDS[k]['off'] for k in K]); r = F([0 if lo else KINDS[k]['r'] for k in K]); s.out = grow(P, -off); s.p = grow(P, -off-r)
def closed(pts, kind='hole', hole=True, **k): p = F(pts); return Loop([(np.concatenate([p, p[:1]]), kind)], hole=hole, **k)
def behind(c, S, path, part='shell', w=.034, d=.017, st=BLACK, mirror=True, h=.12):
    """A dark strip under a shut line, so that nobody looks through the gap into the street."""
    if c.lo: return
    p = thin(path, h, 16); t = unit(np.gradient(p, axis=0)); n = np.stack([-t[:, 1], t[:, 0]], -1)*w/2; S = Off(S, -d); a, b = p-n, p+n; c.strip(S.P(*a.T), S.P(*b.T), S.N(*a.T), S.N(*b.T), st, part, mirror)

# ====================================================================== the car
class VCar(Car):
    def done(c):
        """As in kit_b, plus mirror='L': given on the right, drawn on the left only."""
        m = c.m
        for P, N, st, part, mir, col in c.bag:
            for s in ((-1,) if isinstance(mir, str) and mir == 'L' else (1, -1) if mir else (1,)):
                k = np.array([s, 1, 1.]); p = (P*k).reshape(-1, 3); n = unit((N*k).reshape(-1, 3)); i = np.arange(len(p)).reshape(-1, 3)[:, [0, 2, 1]].ravel()
                if s < 0: p, n = p[i], n[i]
                l = len(p); m.P += p.tolist(); m.N += n.tolist(); cc = None if col is None else np.clip(col, 0, 255).astype(int).reshape(-1, 3); cc = cc[i] if cc is not None and s < 0 else cc; m.C += [st.col]*l if cc is None else [tuple(x) for x in cc.tolist()]; m.M += [(st.kind, int(st.gloss*255), int(round(st.glow*255)), part if s > 0 else LEFT.get(part, part))]*l; m.C2 += [(*st.col2, st.layer)]*l; m.UV += [(0, 0)]*l
        P = F(m.P); r = lambda v: [round(float(x), 3) for x in v]; m.meta = dict(piv={k: r(v) for k, v in c.piv.items()}, wheelR=[c.r, c.r2], zF=c.zF, zR=c.zR, track=c.track, lo=r(P.min(0)), hi=r(P.max(0)), has=sorted({a[3] for a in m.M}), **c.meta); return m
    def tube(c, path, r, st, part, seg=8, mirror=True, up=(0, 1, 0), caps=False, sq=1.0):
        """As in kit_b, but round however few sides it has: they share their corners."""
        P = F(path); t, s, u = frames(P, up); a = np.linspace(0, 2*math.pi, seg, endpoint=False); r = np.broadcast_to(F(r), (len(P),)); G = P[:, None]+(s[:, None]*np.cos(a)[None, :, None]+u[:, None]*(np.sin(a)*sq)[None, :, None])*r[:, None, None]; c.grid(G, st, part, 95, wv=True, mirror=mirror)
        if caps: c.cap(G[0], -t[0], st, part, mirror); c.cap(G[-1], t[-1], st, part, mirror)
    def box(c, lo, hi, st, part, r=.0, mirror=True, taper=(1, 1), rx=0.0, seg=1): _kb._box(c, lo, hi, st, part, 0.0 if c.lo else r, mirror, taper, rx, seg)
    def cut(c, names):
        """Parts that fell out by mistake: which of the 20 are still missing."""
        h = {b[3] for b in c.bag}; h |= {LEFT[i] for i in h if i in LEFT}; return [n for i, n in enumerate(PARTS) if i not in h and n not in names]

def catch(ln, loops):
    """A colour line that crosses a strip narrower than its own steps would have no corner inside it and get lost: give it one there."""
    A = np.concatenate([l.p for l in loops]); B = np.concatenate([np.roll(l.p, -1, 0) for l in loops]); o = [ln[:1]]; P = [l.p for l in loops]
    for a, b in zip(ln, ln[1:]):
        d, e = b-a, B-A; de = d[0]*e[:, 1]-d[1]*e[:, 0]; r = A-a
        with np.errstate(all='ignore'): t = (r[:, 0]*e[:, 1]-r[:, 1]*e[:, 0])/de; s = (r[:, 0]*d[1]-r[:, 1]*d[0])/de
        t = np.sort(t[(t > 0) & (t < 1) & (s >= 0) & (s <= 1)]); m = (t[1:]+t[:-1])/2; m = m[(t[1:]-t[:-1])*np.linalg.norm(d) > .006]; q = a+d*m[:, None]; o += [q[inside(q, P)] if len(q) else q, b[None]]
    return np.concatenate(o)
def panelz(c, S, loops, st, part, us, rows, lines=(), zones=(), mirror=True, band=0.0, back=None, thick=.02, keep=.42, edge=True, h=.07, ang=16):
    """Car.panel with areas in other colours: zones = [([closed outlines], style), ...], even-odd inside one zone, later zones lie on top. A third entry = degrees per step along its outline (small = rounder)."""
    loops = loops if isinstance(loops, (list, tuple)) else [loops]; fine = [z[2] if len(z) > 2 and c.hi else ang for z in zones]; zones = [z[:2] for z in zones]; zl = [[np.concatenate([q, q[:1]]) for q in ps] for ps, _ in zones]; ln = list(lines)+[catch(thin(q, h, a), loops) for ps, a in zip(zl, fine) for q in ps]; L, sp = lattice(us, rows); U, T, ids = weave(loops, L, sp, ln, keep, band if c.hi else 0)
    P, N = S.P(U[:, 0], U[:, 1]), S.N(U[:, 0], U[:, 1]); mid = U[T].mean(1); z = np.zeros(len(T), int)
    for i, (ps, s) in enumerate(zones): z[inside(mid, [q[:-1] for q in zl[i]])] = i+1
    sty = [st]+[s for _, s in zones]
    for i in np.unique(z): t = T[z == i]; c.tri(P[t], N[t], sty[i], part, mirror)
    if edge and c.hi:
        for l in loops:
            m = (l.nom+np.roll(l.nom, -1, 0))/2; zz = np.zeros(len(m), int)
            for i, (ps, s) in enumerate(zones): zz[inside(m, [q[:-1] for q in zl[i]])] = i+1
            for i in np.unique(zz): k = copy.copy(l); k.kind = [a if b == i else 'mid' for a, b in zip(l.kind, zz)]; c.rim(S, k, sty[i], part, mirror)
    if back is not None and c.hi:
        B = [(lambda q: Loop([(np.concatenate([q, q[:1]]), 'flat')], l.hole, .16, 40))(l.p) for l in loops]; L, sp = lattice(us[::3], rows[::3]); U2, T2, _ = weave(B, L, sp); c.sheet(Off(S, -thick), U2, T2, back, part, mirror, True)
    return U, T

# ====================================================================== letters
FONTS = '/usr/share/fonts/opentype/inter/'
@lru_cache(None)
def _font(name):
    from fontTools.ttLib import TTFont
    f = TTFont(FONTS+name+'.otf'); return f, f.getGlyphSet(), f.getBestCmap(), f['head'].unitsPerEm
def letters(s, size, font='Inter-Black', track=0.0, at=(0, 0), align=.5, n=5, slant=0.0):
    """Outlines of a word as closed polylines (x to the right, y up). size = height of a capital; at = where its base line sits, align: 0 left, .5 middle, 1 right; track = extra space (share of size)."""
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    f, gs, cm, em = _font(font); k = size/(f['OS/2'].sCapHeight or em*.727); out = []; x = 0.0
    for ch in s:
        g = gs[cm[ord(ch)]]; pen = DecomposingRecordingPen(gs); g.draw(pen); cur = []
        for op, a in pen.value:
            if op == 'moveTo': cur = [F(a[0])]
            elif op == 'lineTo': cur.append(F(a[0]))
            elif op == 'curveTo': p0 = cur[-1]; p1, p2, p3 = map(F, a); cur += [(1-t)**3*p0+3*(1-t)**2*t*p1+3*(1-t)*t*t*p2+t**3*p3 for t in np.linspace(0, 1, n+1)[1:]]
            elif op == 'qCurveTo': p0 = cur[-1]; p1, p2 = F(a[0]), F(a[-1]); cur += [(1-t)**2*p0+2*(1-t)*t*p1+t*t*p2 for t in np.linspace(0, 1, n+1)[1:]]
            elif op in ('closePath', 'endPath') and len(cur) > 2:
                q = F(cur); q = q[np.linalg.norm(q-np.roll(q, 1, 0), axis=1) > 1e-6]; out.append(q*k+F((x, 0)))
        x += g.width*k+track*size
    w = x-track*size; return [np.stack([q[:, 0]-w*align+at[0]+q[:, 1]*slant, q[:, 1]+at[1]], -1) for q in out]
def onside(S, polys, z, y, left=False):
    """2-D outlines (x right, y up as the reader sees them) on the chart of a side. The reader's right is the nose on the right side of the car, the tail on the left."""
    s = 1 if left else -1; return [S.at_side(z+s*p[:, 0], y+p[:, 1]) for p in polys]
def onend(S, polys, x=0.0, y=0.0, tail=True):
    """The same on the tail (or nose) for whole words across the middle: returns chart points with u beyond the middle for the other half."""
    o = []
    for p in polys:
        X = p[:, 0]+x if tail else -(p[:, 0]+x); a = S.at_end(np.abs(X), p[:, 1]+y, tail); a[:, 0] = np.where(X < 0, 2*S.L-a[:, 0] if tail else -a[:, 0], a[:, 0]); o.append(a)
    return o
def fill(polys, h=.09):
    """Triangles for outlines (even-odd): points and triangles, for lettering that lies on a surface."""
    E, V_, b = [], [], 0
    for p in polys: k = len(p); V_.append(p); E += [(b+i, b+(i+1) % k) for i in range(k)]; b += k
    P = np.concatenate(V_); a, d = P.min(0), P.max(0); vo, _, fo, *_ = delaunay_2d_cdt([V(p) for p in P.tolist()], E, [], 0, 1e-7, True); U = np.array([tuple(v) for v in vo]); T = np.array([list(f) for f in fo]); return U, T[inside(U[T].mean(1), polys)]
def decal(c, S, polys, st, part, lift=.002, mirror=False):
    """Lettering or signs laid on a surface: polys in its chart."""
    U, T = fill(polys); S = Off(S, lift); P, N = S.P(U[:, 0], U[:, 1]), S.N(U[:, 0], U[:, 1]); c.tri(P[T], N[T], st, part, mirror)
class Flat(Surf):
    """A flat board: origin, right and up. Chart in metres."""
    def __init__(s, o, right, up, bow=0.0): s.o, s.r, s.u = F(o), unit(right), unit(up); s.n = unit(np.cross(s.r, s.u)); s.bow = bow
    def P(s, a, b): a, b = np.broadcast_arrays(F(a), F(b)); return s.o+a[..., None]*s.r+b[..., None]*s.u-s.n*(s.bow*a*a)[..., None]
    def N(s, a, b): return np.broadcast_to(s.n, np.broadcast(F(a), F(b)).shape+(3,)).copy()
def small(c, S, s, at, h, st, part, mirror=False, dirx=1, wide=None, bold=.17, lift=.002, align=.5, font='Inter-Bold', track=.05):
    """Small print: real letters with as few corners as possible (about 11 triangles each). at = middle (align .5), left (0) or right (1) of its base line on the chart; dirx = -1 where the reader's right runs towards smaller chart values."""
    if c.lo: return
    q = letters(s, h, font, track=track, align=align, n=2); decal(c, S, [p*[dirx, 1]+F(at) for p in q], st, part, lift, mirror)
def nplate(c, at, w=.46, h=.108, text='T1L 0SS', part='bumperR', face=1, col='#e4e7ea', ink='#15161a'):
    """Number plate with real letters. at: middle of its front; face: 1 looks back, -1 looks forward."""
    x, y, z = at; f = Flat((x, y, z), (face, 0, 0), (0, 1, 0)); o = rrect(w, h, .012, 2); c.floor(f, closed(o, 'flat', False), 0, Style(col, MATTE, .55), part, .3 if c.lo else getattr(c, 'platestep', .058), False)
    if c.hi: TC.sign(c, text, (x, y, z), h*.62, Style(ink, MATTE, .5), part, U=(face, 0, 0), font='Inter-Bold', track=.10, fit=w*.86, up=.0025); e = np.concatenate([o, o[:1]]); P = f.P(*e.T); c.grid(np.stack([P, P-f.n*.008], 1), Style(col, MATTE, .55), part, look=lambda m: (m-F(at))*[1, 1, 0], mirror=False)

# ====================================================================== things on a surface
def raised(c, S, outline, lift, st, part, bevel=.004, mirror=True, h=.09, foot=-.002, top=None):
    """A plate that stands `lift` proud of the surface, with bevelled edges. outline: closed chart points."""
    o = F(outline); o = o if area(o) > 0 else o[::-1]
    if c.lo: return c.floor(S, closed(o, 'flat', False), -lift*.6-.006, st, part, h, mirror)
    p = thin(np.concatenate([o, o[:1]]), h, 20)[:-1]; i = grow(p, -bevel); P0, N0 = S.P(*p.T), S.N(*p.T); P1, N1 = S.P(*i.T), S.N(*i.T); a, b = P0+N0*foot, P0+N0*(lift-bevel*.6); d = P1+N1*lift
    e = np.roll(P0, -1, 0)-P0; w = unit(np.cross(e, N0)); w = w*(1 if dot(w, P0+e/2-P0.mean(0)).sum() > 0 else -1); w1 = unit(w+np.roll(w, 1, 0)); same = dot(w, np.roll(w, 1, 0)) > .8; n0 = np.where(same[:, None], w1, w); n1 = np.where(np.roll(same, -1)[:, None], np.roll(w1, -1, 0), w); W = np.stack([n0, n1], 1); c.strip(a, b, W, W, st, part, mirror, True); NN = np.stack([N0, np.roll(N0, -1, 0)], 1); B = unit(W*.7+NN*.7); c.strip(b, d, B, np.stack([N1, np.roll(N1, -1, 0)], 1), top or st, part, mirror, True)
    l = Loop([(np.concatenate([i, i[:1]]), 'flat')], False, h, 25); q0, q1 = i.min(0), i.max(0); L, sp = lattice(even(q0[0], q1[0], h), even(q0[1], q1[1], h)); U, T, _ = weave([l], L, sp); P, N = S.P(*U.T), S.N(*U.T); c.tri((P+N*lift)[T], N[T], top or st, part, mirror)
def frame(c, S, outer, inner, lift, st, part='shell', bevel=.005, deep=.03, wall=None, h=.10, mirror=True):
    """A bolted frame round an opening: its face stands `lift` proud, its inner walls run `deep` metres in under the skin (thick armour, thick glass)."""
    ccw = lambda p: (lambda q: q if area(q) > 0 else q[::-1])(F(p)); o, i = ccw(outer), ccw(inner); wall = wall or st
    if c.lo: U, T, _ = weave([Loop([(np.concatenate([o, o[:1]]), 'flat')], False, h, 25), Loop([(np.concatenate([i, i[:1]]), 'flat')], True, h, 25)], [], [], keep=.4); S2 = Off(S, lift+.008); c.sheet(S2, U, T, st, part, mirror); return
    p = thin(np.concatenate([o, o[:1]]), h, 20)[:-1]; q = thin(np.concatenate([i, i[:1]]), h, 20)[:-1]; pi, qi = grow(p, -bevel), grow(q, bevel); P = lambda a, d: S.P(*a.T)+S.N(*a.T)*d
    def ring_(a, b, d0, d1, s_, out):
        A, B = P(a, d0), P(b, d1); e = np.roll(A, -1, 0)-A; w = np.cross(e, B-A); w = unit(w); m = S.N(*a.T); g = (B-A).mean(0); ref = np.cross(e, m); ref = ref*(out if dot(ref, A+e/2-A.mean(0)).sum() > 0 else -out); w = np.where(dot(w, ref+m*.3)[:, None] < 0, -w, w); av = unit(w+np.roll(w, 1, 0)); same = dot(w, np.roll(w, 1, 0)) > .8; n0 = np.where(same[:, None], av, w); n1 = np.where(np.roll(same, -1)[:, None], np.roll(av, -1, 0), w); W = np.stack([n0, n1], 1); c.strip(A, B, W, W, s_, part, mirror, True)
    ring_(p, p, -.002, lift-bevel*.6, st, 1); ring_(p, pi, lift-bevel*.6, lift, st, 1); ring_(q, qi, lift-bevel*.6, lift, st, -1); ring_(q, q, lift-bevel*.6, -deep, wall, -1)
    U, T, _ = weave([Loop([(np.concatenate([pi, pi[:1]]), 'seam*')], False), Loop([(np.concatenate([qi, qi[:1]]), 'seam*')], True)], [], []); c.sheet(Off(S, lift), U, T, st, part, mirror)
def slab(c, S, outline, depth, part, st, border=.03, black=GLOSSB, h=.14, mirror=True, rim=None):
    """A thick pane lying `depth` under the skin, with a painted black border."""
    S = Off(S, -depth); o = F(outline); o = o if area(o) > 0 else o[::-1]; P = thin(np.concatenate([o, o[:1]]), h, 20)[:-1]; a, b = P.min(0), P.max(0)
    if c.lo: c.panel(S, [Loop([(np.concatenate([P, P[:1]]), 'flat')])], st, part, even(a[0], b[0], h), list(even(a[1], b[1], h)), edge=False, mirror=mirror); return
    I = grow(P, -border); c.panel(S, [Loop([(np.concatenate([I, I[:1]]), 'flat')])], st, part, even(a[0], b[0], h), list(even(a[1], b[1], h)), edge=False, mirror=mirror); c.strip(S.P(*P.T), S.P(*I.T), S.N(*P.T), S.N(*I.T), black, rim or ('shell' if part.startswith('glass') else part), mirror, True)
def studs(c, S, pts, r, high, st, part, mirror=True, seg=5, base=0.0, cone=.70):
    """Bolt heads: small domed prisms standing on the surface at the chart points (13 triangles, 10 corners each)."""
    if c.lo or not len(pts): return
    pts = np.atleast_2d(F(pts)); P, N = S.P(*pts.T), S.N(*pts.T); t = unit(np.cross(N, np.broadcast_to(F((.13, .99, .05)), N.shape))); b = np.cross(N, t); a = np.arange(seg)*2*math.pi/seg+.3; R = t[:, None]*np.cos(a)[None, :, None]+b[:, None]*np.sin(a)[None, :, None]; P = P+N*base; A = P[:, None]+R*r; B = P[:, None]+R*r*cone+N[:, None]*high; j = (np.arange(seg)+1) % seg; na = unit(R*.9+N[:, None]*.35); nb = unit(R*.45+N[:, None]*.9)
    f = lambda x, y, z: np.stack([x, y, z], 2).reshape(-1, 3, 3); k = np.arange(1, seg-1); z = np.zeros(seg-2, int); c.tri(np.concatenate([f(A, A[:, j], B[:, j]), f(A, B[:, j], B), f(B[:, z], B[:, k], B[:, k+1])]), np.concatenate([f(na, na[:, j], nb[:, j]), f(na, nb[:, j], nb), f(nb[:, z], nb[:, k], nb[:, k+1])]), st, part, mirror)
def along(p, step, ends=.0):
    """Points every `step` metres on a polyline (for bolts)."""
    p = F(p); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; n = max(1, round((d[-1]-2*ends)/step)); t = np.linspace(ends, d[-1]-ends, n+1); return np.stack([np.interp(t, d, p[:, i]) for i in range(p.shape[1])], -1)
def grab(c, a, b, out, r=.012, st=SATIN, part='shell', off=.055, mirror=True, foot=.022, seg=7):
    """Bar handle between two points on the body, standing `off` away along `out`."""
    a, b, o = F(a), F(b), unit(out); d = unit(b-a); P = [a-o*.01, a+o*off*.7, a+o*off+d*off*.4, b+o*off-d*off*.4, b+o*off*.7, b-o*.01]
    if c.lo: return c.tube([a+o*off*.5, b+o*off*.5], r*1.4, st, part, 4, mirror=mirror)
    c.tube(P, r, st, part, seg, mirror=mirror)
    if foot:
        for q in (a, b): c.tube([q-o*.004, q+o*.006], foot, st, part, 8, mirror=mirror, caps=True)
def marker(c, S, at, w, h, st, part='shell', mirror=True, lift=.010, housing=SATIN):
    """Small marker lamp or reflector in a black foot, flat on the surface: 28 triangles."""
    a, b = at; f = lambda w, h: F([(a-w/2, b-h/2), (a+w/2, b-h/2), (a+w/2, b+h/2), (a-w/2, b+h/2)])
    if c.lo: return
    o, i, k = f(w+.016, h+.016), f(w+.008, h+.008), f(w, h); P = lambda q, d: S.P(*q.T)+S.N(*q.T)*d; N = S.N(*o.T); e = np.roll(P(o, 0), -1, 0)-P(o, 0); m = P(o, 0)+e/2-P(o, 0).mean(0); m = unit(m-N*dot(m, N)[:, None]); W = np.stack([m, m], 1)
    c.strip(P(o, -.002), P(i, lift*.7), W, W, housing, part, mirror, True); c.strip(P(k, lift*.6), P(k*.9+F((a, b))*.1, lift), W, np.stack([N, N], 1), st, part, mirror, True); c.cap(P(i, lift*.7), N[0], housing, part, mirror); c.cap(P(k*.9+F((a, b))*.1, lift), N[0], st, part, mirror)
def wipers(c, S, spec, part='shell', arm=PLASTIC, mirror=False):
    """spec: [(pivot, elbow, tip0, tip1)] on the chart: an arm from the pivot to the elbow in the middle of a blade tip0..tip1."""
    if c.lo: return
    for p, m, a, b in spec:
        t = np.linspace(0, 1, 6); c.bead(S, lerp(F(p)[None], F(m)[None], t[:, None]), -.012, .014, .010, arm, part, mirror=mirror); q = lerp(F(a)[None], F(b)[None], np.linspace(0, 1, 9)[:, None]); c.bead(S, q, -.001, .008, .016, RUBB, part, mirror=mirror, flat=True); studs(c, S, [p], .018, .022, arm, part, mirror, 8)
def flap(c, x0, x1, y0, y1, z, st=RUBB, part='shell', lip=None):
    """Mud flap."""
    c.box((x0, y0, z), (x1, y1, z+.012), st, part)
    if lip: c.box((x0+.01, y0+.02, z+.011), (x1-.01, y0+.045, z+.015), lip, part)

# ====================================================================== wheels
class Rev(Surf):
    """Surface of revolution about the axle: chart (s, r), s = metres round at radius r0."""
    def __init__(s, O, prof, r0): s.O, s.r0 = F(O), r0; s.x = cf(prof, exact=True)
    def P(s, a, r): a, r = np.broadcast_arrays(F(a), F(r)); t = a/s.r0; return s.O+np.stack([s.x(r), r*np.cos(t), r*np.sin(t)], -1)
def around(c, i0, n, O):
    """Repeat everything drawn since bag entry i0 n times round the axle through O."""
    B, T = c.bag[i0:], c.tags[i0:]; O = F(O)
    for k in range(1, n):
        t = 2*math.pi*k/n; ca, sa = math.cos(t), math.sin(t); M = F([[1, 0, 0], [0, ca, sa], [0, -sa, ca]]); r = lambda v: v@M.T
        for (P, N, st, part, mir, col), w in zip(B, T): c.bag.append((r(P-O)+O, r(N), st, part, mir, col)); c.tags.append(w); q = len(P)*(2 if mir else 1); c.stat[PARTS[part]] += q; c.who[w] += q
def truckwheel(c, front, R, w, face, prof, holes=8, hole=None, lip=None, barrel=None, hub=(.085, .05), nuts=10, nutR=None, lugs=0, square=.9, seg=48, disc=.17, cover=None, cal=None, hubst=None, capst=None, rib=True, nutst=None, h=.05, simple=False, loseg=14, rings=(), hseg=None, brake=True):
    """Commercial wheel. R rim radius, w tyre width; prof [(r, x)] = section of the face, x from the wheel's middle plane; hole: outline [(share of the sector -.5...5, r)] of one opening;
    hub (radius, how far it stands out), nuts on radius nutR, lugs = blocks on the tyre's shoulder, square = how square the tyre is."""
    r = c.r if front else c.r2; z = c.zF if front else c.zR; part = 'wheelFR' if front else 'wheelRR'; O = F((c.tx, r, z)); c.piv[part] = [c.tx, r, z]; c.piv[part[:-1]+'L'] = [-c.tx, r, z]
    lip = lip or Style('#b4b7bb', METAL, .80); barrel = barrel or Style('#1a1b1d', METAL, .4); hh = w/2; tr = Style('#464648', RUBBER, .2, 0); tw = Style('#323234', RUBBER, .32, 1.0); g = lambda k: lerp(R, r, k); xo = lambda q: float(np.interp(q, [p[0] for p in prof], [p[1] for p in prof])); sq = square
    if c.lo:
        n = loseg; fl = tint(face, kind=MATTE) if face.kind == METAL else face; c.turn([(hh*.92, R), (hh*.97, r), (-hh*.92, r)] if n < 12 else [(hh*.92, R), (hh, g(.5)), (hh*.86, r), (-hh*.92, r)], n, [tw, tr] if n < 12 else [tw, tw, tr], part, O, a0=math.pi/2)
        if n < 12: a = np.arange(n)*2*math.pi/n+math.pi/2; c.cap(O+np.stack([0*a+hh*.86, R*np.sin(a), R*np.cos(a)], -1), (1, 0, 0), fl, part); return
        c.turn([(xo(R*.5)*.9, 0), (xo(R*.95), R*.96), (hh*.92, R)], n, [fl, lip], part, O, a0=math.pi/2)
        if hub: c.turn([(xo(.08), hub[0]), (xo(.08)+hub[1], hub[0]*.8), (xo(.08)+hub[1], 0)], 6, tint(hubst or face, kind=MATTE), part, O, flip=True)
        return
    pr = [(hh*.90, R-.002), (hh*.99, R+.010), (hh*1.02, g(.30)), (hh*1.02, g(.60)), (hh*lerp(.97, 1.0, sq), g(.84)), (hh*lerp(.88, .965, sq), g(.955)), (hh*lerp(.76, .90, sq), g(.992)), (hh*.62, r)]
    if lugs: pr = [(hh*.90, R-.002), (hh*1.0, g(.10)), (hh*1.02, g(.45)), (hh*.99, g(.86)), (hh*.90, g(.965)), (hh*.62, r-.009)]
    if rib: pr[3:4] = [(hh*1.02, g(.50)), (hh*1.045, g(.515)), (hh*1.045, g(.60)), (hh*1.02, g(.615))]
    pr = [(hh*.90, R-.002), (hh*1.01, g(.18)), (hh*1.02, g(.62)), (hh*.94, g(.92)), (hh*.62, r)] if simple else pr; n_ = len(pr)-1; c.turn(pr, seg, [tw]*(n_-2)+[tr]*2, part, O, ang=38 if rib else 60); rb = r-(.009 if lugs else 0); c.turn([(hh*.62, rb), (-hh*.78, rb)], seg, tr, part, O, ang=60); c.turn([(-hh*.78, rb), (-hh*.96, g(.78)), (-hh*.95, R)] if not simple else [(-hh*.78, rb), (-hh*.95, R)], seg//2, tw, part, O, ang=60)
    if lugs:      # blocks that run over the shoulder
        i0 = len(c.bag); d = math.pi/lugs*.52
        t = F([-d, d]); G = np.stack([O+np.stack([np.full(2, x), q*np.cos(t+e), -q*np.sin(t+e)], -1) for x, q, e in ((hh*1.012, g(.68), .02), (hh*1.045, g(.76), .02), (hh*1.01, r-.012, .02), (hh*.62, r-.0005, -.03))]); c.grid(G, tr, part, 30, look=(1, .8, 0))
        for e, l in ((0, 1), (1, -1)): c.grid(np.stack([np.stack([G[i, e], O+(G[i, e]-O)*[.955, .975, .975]], 0) for i in range(4)]), tr, part, 95, look=(0, 0, l))
        around(c, i0, lugs, O)
    xr = hh*.92; xf = xo(R*.93); c.turn([(xr+.002, R-.001), (xr+.005, R-.013), (xr-.022, R-.024)] if not simple else [(xr+.002, R-.001), (xr+.004, R-.014), (xr-.022, R-.024)], seg, lip, part, O, flip=True, ang=40); c.turn([(xr-.022, R-.024), (xf, R-.030)], seg, lip if xr-xf < .06 else barrel, part, O, flip=True); c.turn([(xf, R-.030), (-hh*.85, R-.030)], seg//2, barrel, part, O, flip=True)
    S = Rev(O, sorted(prof), R*.72); i0 = len(c.bag); a = math.pi/holes*S.r0; r0, r1 = min(p[0] for p in prof), R-.029; ho = [closed(F([(p*2*a, q) for p, q in hole]), 'flat' if simple else 'hole', h=.05, ang=24)] if hole is not None else []
    c.panel(S, [Loop([(seg_((-a, r0), (a, r0)), 'mid'), (seg_((a, r0), (a, r1)), 'mid'), (seg_((a, r1), (-a, r1)), 'mid'), (seg_((-a, r1), (-a, r0)), 'mid')], h=h, ang=20)]+ho, face, part, even(-a, a, h), list(even(r0, r1, h)), [np.stack([np.linspace(-a*1.05, a*1.05, 5), np.full(5, q)], -1) for q in rings]); around(c, i0, holes, O)
    if nuts:
        nr = nutR or R*.40; i0 = len(c.bag); studs(c, S, [(0, nr)], .0165, .030, nutst or lip, part, seg=6, cone=.66); around(c, i0, nuts, O)
    x0 = xo(r0); hr, hx = hub; hs = hubst or face; c.turn([(x0-.004, max(r0, hr)), (x0+.004, hr), (x0+hx*.82, hr*.94), (x0+hx, hr*.80), (x0+hx, hr*.50), (x0+hx-.006, 0)], hseg or (12 if simple else 14), [hs, hs, hs, hs, capst or SATIN], part, O, flip=True, ang=35)
    if not simple: c.turn([(-hh*.52, R-.03), (-hh*.52, .06), (-hh*.70, .05), (-hh*.70, 0)], 12, DRUM, part, O)      # its inner side, seen when the car is on its back
    if simple or not brake: c.turn([(-hh*.30, R-.03), (-hh*.30, 0)], 12, BLACK, part, O, flip=True); return
    xd = -hh*.05; ds = Style('#7c7e81', DISC_K, .6); c.turn([(xd-.02, disc), (xd+.016, disc), (xd+.016, disc*.62), (xd+.05, disc*.5), (xd+.05, 0)], 16, [IRON, ds, IRON, IRON], part, O, flip=True, ang=30); c.turn([(xd-.05, disc*1.05), (xd-.05, 0)], 10, BLACK, part, O, flip=True); c.tube([O+F((x, 0, 0)) for x in (-.40, xd-.02)], .04, IRON, 'shell', 8)
    if cal: t0 = math.radians(20 if front else 160); th = np.linspace(-.42, .42, 7)+t0; cs = Style(cal, MATTE, .7); G = F([[O+F((xd+p, q*math.sin(t), q*math.cos(t))) for p, q in ((-.03, disc*.66), (.045, disc*.66), (.058, disc*.78), (.058, disc*1.0), (.030, disc*1.12), (-.03, disc*1.12))] for t in th]); c.grid(G, cs, 'shell', 40, wv=True); ta = lambda t, s: F((0, math.cos(t), -math.sin(t)))*s; c.cap(G[0], ta(th[0], -1), cs, 'shell'); c.cap(G[-1], ta(th[-1], 1), cs, 'shell')
def seg_(a, b): return seg(a, b, 9)

# ====================================================================== under and inside
def lining(c, S, loops, d=.03, st=CLOTH, part='shell', h=.30, mirror=True):
    """The inner skin of a cab: pillars and header seen through the glass. loops as for a panel, coarse."""
    if c.lo: return
    a, b = loops[0].nom.min(0), loops[0].nom.max(0); L, sp = lattice(even(a[0], b[0], h), list(even(a[1], b[1], h))); U, T, _ = weave(loops, L, sp); c.sheet(Off(S, -d), U, T, st, part, mirror, True)
def chassis(c, y, z0, z1, x=.40, rail=.13, axles=(), tank=None, st=None, w=.60):
    """Two frame rails with cross members, axles with leaf springs, seen from low cameras and through torn-off parts."""
    st = st or Style('#1b1c1e', MATTE, .3)
    if c.lo: return c.box((x-.04, y, z0+.35), (x+.04, y+rail, z1-.2), st, 'shell')
    c.box((x-.035, y, z0), (x+.035, y+rail, z1), st, 'shell')
    for z in np.linspace(z0+.05, z1-.05, 4): c.box((0, y+.03, z-.03), (x, y+rail-.02, z+.03), st, 'shell')
    for z, r in axles: c.tube([(0, r, z), (w, r, z)], .05, IRON, 'shell', 8); c.turn([(-.13, .06), (-.09, .13), (.07, .13), (.11, .05), (.11, 0)], 10, IRON, 'shell', (0, r, z), 'z', flip=True, mirror=False) if z > 0 else None; c.box((x+.04, r-.085, z-.42), (x+.10, r-.05, z+.42), IRON, 'shell'); c.tube([(x+.07, r-.02, z+.10), (x+.02, y+rail+.12, z+.18)], .022, st, 'shell', 6)
def shellroom(c, x, y0, y1, z0, z1, wall, floor, part='shell', h=.45, front=True, rib=None):
    """The inside of a load space: floor, side walls, ceiling, bulkhead at z0; open at the rear."""
    n = max(1, round((z1-z0)/h)) if c.hi else 1; z = np.linspace(z0, z1, n+1); g = lambda *p: np.stack([np.stack([np.full(n+1, a), np.full(n+1, b), z], -1) for a, b in p])
    c.grid(g((0, y0), (x, y0)), floor, part, look=(0, 1, 0)); c.grid(g((x, y0), (x, y1-.08)), wall, part, look=(-1, 0, 0)); c.grid(g((x, y1-.08), (x-.10, y1), (0, y1)), wall, part, look=(-.3, -1, 0))
    if front: c.cap([(0, y0, z0), (x, y0, z0), (x, y1-.08, z0), (x-.1, y1, z0), (0, y1, z0)], (0, 0, 1), wall, part)
    if rib and c.hi:
        for q in np.arange(z0+.25, z1-.1, h): c.box((x-.03, y0, q-.02), (x-.001, y1-.09, q+.02), rib, part)
def truckcab(c, wheel, dash, w, floor, seats=(), glass=None, col=TRIM, seatcol=LEATHER, part='shell', screen=True):
    """Upright cab: dashboard that reaches the windscreen, wheel, seats. wheel (x, y, z), dash (z of its rear face, y of its top), glass: lower edge of the windscreen [(x, y, z)] from the middle outwards."""
    zd, yd = dash; xs = np.linspace(0, w, 7 if c.hi else 3); G = F(glass); e = np.stack([xs, np.interp(xs, G[:, 0], G[:, 1])-.02, np.interp(xs, G[:, 0], G[:, 2])+.008], -1); P = [(zd-.16, yd), (zd-.03, yd-.004), (zd, yd-.03), (zd-.01, yd-.12), (zd-.06, yd-.17), (zd-.05, yd-.34), (zd-.18, yd-.46), (zd-.30, floor)]; P = P if c.hi else [P[0], P[2], P[-1]]
    c.grid(np.concatenate([e[:, None], np.stack([np.stack([np.full(len(P), a), F(P)[:, 1], F(P)[:, 0]], -1) for a in xs])], 1), col, part, 40, look=(0, 1, 1))
    if c.lo: return
    x, y, z = wheel; scr = Style('#16222b', GLOW, .8, .10); c.box((x-.19, yd-.035, zd-.16), (x+.19, yd+.055, zd-.01), col, part, .02, mirror=False, taper=(.92, .8)); c.cap([(x+a*.15, yd-.055+b*.040, zd+.004) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], (0, .1, 1), scr, part, False)
    if screen: c.box((-.16, yd-.10, zd-.02), (.16, yd+.075, zd+.004), PLASTIC, part, .008, mirror=False); c.cap([(a*.15, yd-.012+b*.075, zd+.0045) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], (0, 0, 1), scr, part, False)
    c.box((x-.045, yd-.13, zd-.03), (x-.0451+.09, yd-.08, zd+.002), PLASTIC, part, mirror=False); steering(c, x, y, z, r=.19, lean=.62, part=part); c.tube([(x, y-.03, z-.02), (x, y-.26, z-.20)], .045, PLASTIC, part, 8, mirror=False)
    for i, (sx, sy, sz, h) in enumerate(seats):
        if i == 0: seat(c, sx, sy, sz, col=seatcol, h=h, lean=.18, part=part, mirror=False, seg=10)
        else: c.box((sx-.22, sy, sz), (sx+.22, sy+.14, sz+.46), seatcol, part, .04, mirror=False); c.box((sx-.21, sy+.10, sz+.42), (sx+.21, sy+.12+h, sz+.54), seatcol, part, .045, mirror=False, rx=.16, taper=(.8, .8))
        c.box((sx-.20, floor, sz+.06), (sx+.20, sy+.05, sz+.44), PLASTIC, part, .02, mirror=False)
def house(c, sk, arch, inner, n=13, part='shell', st=BLACK, low=.31):
    """Wheel housing with as few triangles as you like (kit_b's has 76 a wheel)."""
    z0, y0, R = arch; e = math.degrees(math.asin((low-y0)/R)); a = np.radians(np.linspace(e, 180-e, n if c.hi else 6)); ca, sa = np.cos(a), np.sin(a); q = sk.at_side(z0+R*ca, np.maximum(y0+R*sa, .17)); xo = sk.P(*q.T)[:, 0]-(.028 if c.hi else .012); g = np.stack([np.stack([k, y0+(R+.012)*sa, z0+(R+.012)*ca], -1) for k in (xo, 0*xo+inner)]); c.grid(g, st, part, look=lambda p: F((0, y0, z0))-p*[0, 1, 1]); c.cap(g[-1], (1, 0, 0), st, part)
def far_driver(c, seat):
    """The driver in the far version: a dark body and a white helmet, 24 triangles."""
    s = F(seat); c.box(s+F((-.20, 0, .0)), s+F((.20, .56, .26)), CLOTH, 'shell', mirror=False); c.box(s+F((-.12, .60, .0)), s+F((.12, .86, .26)), Style('#e9eaec', MATTE, .7), 'shell', mirror=False)
def crash(c, y, z, w, part='shell', h=.055):
    """Crash beam behind a bumper, plain."""
    if c.lo: return
    c.box((-w, y-h, z-.03), (w, y+h, z+.03), ALU, part, mirror=False); s = .16 if z < 0 else -.16; c.box((w*.62, y-.045, min(z, z+s)), (w*.76, y+.045, max(z, z+s)), IRON, part)
def nosebay(c, z, w, y0, y1, zb, part='shell', col=GREYM, electric=False, plain=False):
    q = 0 if plain else 1
    """What stands behind the grille and under the bonnet: radiator pack, inner wings, engine or drive unit, tanks."""
    if c.lo: return c.box((0, y0, z+.12), (w*.85, y1-.20, zb), BLACK, part)
    c.box((0, y0, z), (w*.80, y1-.06, z+.05), IRON, part, .008*q); c.cap([(-w*.76, y0+.03, z-.001), (w*.76, y0+.03, z-.001), (w*.76, y1-.09, z-.001), (-w*.76, y1-.09, z-.001)], (0, 0, -1), GRILL, part, False); d = zb-z
    c.cap([(0, y0-.1, zb), (w, y0-.1, zb), (w, y1, zb), (0, y1, zb)], (0, 0, -1), BAY, part); c.cap([(0, y0-.02, z), (w, y0-.02, z), (w, y0-.02, zb), (0, y0-.02, zb)], (0, 1, 0), BAY, part); c.cap([(w, y0-.02, z), (w, y0-.02, zb), (w, y1-.02, zb), (w, y1-.1, z)], (-1, 0, 0), BAY, part)
    if electric: c.box((0, y0+.05, z+d*.30), (w*.45, y1-.14, zb-d*.12), ALU, part, .03*q, taper=(.9, .9)); c.box((0, y1-.15, z+d*.36), (w*.32, y1-.06, zb-d*.2), SATIN, part, .02); c.tube([(.10, y1-.08, z+d*.45), (.30, y1-.05, z+d*.35), (.42, y1-.16, z+d*.3)], .014, Style('#e06a10', MATTE, .5), part, 6)
    else: c.box((0, y0, z+d*.28), (w*.34, y1-.18, zb-.04), IRON, part, .02*q); c.box((.04, y1-.20, z+d*.30), (w*.36, y1-.10, zb-.06), col, part, .025*q, taper=(.85, .96)); c.tube([(w*.15, y1-.10, z+d*.4), (w*.45, y1-.10, z+d*.2), (w*.62, y1-.2, z+.03)], .035, ALU, part, 8)
    if electric: return
    c.box((w*.60, y0+.10, zb-.26), (w*.88, y1-.12, zb-.06), PLASTIC, part, .02*q); c.turn([(y1-.20, .05), (y1-.12, .05), (y1-.115, .03), (y1-.09, .03), (y1-.09, 0)], 8, [Style('#c9ccc8', MATTE, .4), IRON, SATIN, SATIN], part, (w*.62, 0, z+.16), 'y')

def uncover(o, off=.038, rays=24, dist=1.3):
    """Shade of painted metal under or beside a bolt, a frame or a plate is measured again from 4 cm above it: a 1 cm thing must not throw a 10 cm smear over a wide triangle. Real shade (arches, bumpers) stays."""
    P, N, I, M, A = o['P'], o['N'], o['I'].reshape(-1, 3), o['M'], o['A']; y0 = float(P[:, 1].min())-.001; b = len(P); S = 60; t = BVHTree.FromPolygons([V(p) for p in P.tolist()]+[V(p) for p in ((-S, y0, -S), (S, y0, -S), (S, y0, S), (-S, y0, S))], I.tolist()+[[b, b+2, b+1], [b, b+3, b+2]])
    D = [(math.sqrt((k+.5)/rays)*math.cos(k*2.399963), math.sqrt((k+.5)/rays)*math.sin(k*2.399963), math.sqrt(1-(k+.5)/rays)) for k in range(rays)]
    pale = (M[:, 0] == MATTE) & (o['C'].min(1) > 190)      # white ice under sprinkles
    face = (M[:, 3] >= 10) & (M[:, 3] <= 13) & (np.abs(N[:, 0]) > .5) & (M[:, 0] == METAL)      # the face of a wheel between its holes
    for i in np.where((np.isin(M[:, 0], (PAINT, PAINT2)) | pale | face) & (A < 235))[0]:
        n = V(N[i].tolist()); u = n.orthogonal().normalized(); w = n.cross(u); p = V(P[i].tolist())+n*off; h = [t.ray_cast(p, u*d[0]+w*d[1]+n*d[2], dist) for d in D]; a = max(0., 1-sum(1-x[3]/dist*.8 for x in h if x[0] is not None)/rays); A[i] = max(int(A[i]), int(255*max(.12, min(1, a**1.1))))
    return o
def room(o, box, least=112):
    """Baked with every door shut, a load space and a cab are pitch black. When a door is gone somebody looks in: never darker than `least` inside box = (half width, y0, y1, z0, z1)."""
    P, M, A = o['P'], o['M'], o['A']; w, y0, y1, z0, z1 = box; k = (np.abs(P[:, 0]) < w) & (P[:, 1] > y0) & (P[:, 1] < y1) & (P[:, 2] > z0) & (P[:, 2] < z1) & (M[:, 3] == 0) & ~np.isin(M[:, 0], (PAINT, PAINT2, GLASS)); A[k] = np.maximum(A[k], least); return o
def build(fn, name, argv, rays=24, dist=1.3):
    """Command line of every van: car_<id>.py out.bin [--ao0] [--nolo] [--facing] [--count]"""
    import time; t0 = time.time(); ao = '--ao0' not in argv; out = []
    for lo in (False, True)[:1 if '--nolo' in argv else 2]:
        c = fn(lo)
        if '--facing' in argv: facing(c)
        if '--count' in argv: [print(v, k) for k, v in sorted(c.who.items(), key=lambda x: -x[1])[:46]]
        print(c.name, sum(c.stat.values()), c.stat); o = c.done().finish(ao=ao, rays=rays, dist=dist, n16=True); out.append(room(uncover(o), c.room) if ao else o); print('corners', len(out[-1]['P']), 'box', np.round(out[-1]['P'].min(0), 3), np.round(out[-1]['P'].max(0), 3))
    write_pack(argv[1], out); print(f'{time.time()-t0:.1f} s')
