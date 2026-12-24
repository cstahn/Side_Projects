"""LAST SUPPER, the ice-cream truck: a soft-cornered step van with sauce running down from its roof, a serving hatch, and two metres of fibreglass cone on top.
  /opt/bvenv/bin/python tools/blender/car_lastsupper.py out.bin [--ao0] [--nolo] [--facing] [--count]"""
from car_vans_common import *
import dummy

def lev(h, yf, zf, W, r=.44, bow=.10, zr=2.565, rr=.20):
    """One ring of the body: chart height h, height yf and depth zf of the front in the middle, half width W, corner radius r in front and rr at the back."""
    zb = zf+bow; z0 = zb+r; y = lambda k: lerp(yf, h, k)
    return (h, [(0, zf, yf), (.36*W, zf+.12*bow, yf), (W-r, zb-.20*bow, y(.12)), (W-.30*r, zb+.28*r, y(.45)), (W, z0, y(.85)), (W, lerp(z0, .10, .33), y(1)), (W, lerp(z0, .10, .66)), (W, .10), (W, .60), (W, 1.10), (W, 1.60), (W-.004, zr-rr*1.5), (W-.03*rr, zr-.50*rr), (W-.28*rr, zr-.10*rr), (W-rr*1.0, zr), (.36, zr+.012), (0, zr+.016)])
def shape():
    roof = crown([(-2.0, 2.26), (-1.7, 2.375), (-1.3, 2.455), (-.5, 2.500), (1.3, 2.500), (2.1, 2.470), (2.6, 2.40)], .075, .82, 2.5)
    L = [lev(.29, .29, -2.400, .925, zr=2.500), lev(.44, .44, -2.475, .965, zr=2.545), lev(.66, .66, -2.510, .982, zr=2.560), lev(.86, .85, -2.500, .985, zr=2.565), lev(1.00, .98, -2.440, .985, zr=2.565), lev(1.09, 1.075, -2.310, .985, zr=2.565), lev(1.17, 1.150, -2.080, .985, zr=2.564),
         lev(1.29, 1.255, -1.985, .982, r=.38, zr=2.560), lev(1.48, 1.45, -1.935, .974, r=.36, zr=2.552), lev(1.78, 1.76, -1.875, .957, r=.35, zr=2.535), lev(2.06, 2.04, -1.810, .935, r=.35, zr=2.508), lev(2.24, 2.23, -1.735, .914, r=.36, zr=2.480), lev(2.36, 2.35, -1.610, .888, r=.38, zr=2.440), lev(2.42, 2.40, -1.480, .868, r=.40, zr=2.405)]
    A = [(-1.55, .40, .440), (1.50, .40, .440)]; sk = Hull(L, roof, ra=.15, rb=.17, ref=2, bottom=.31); X = lambda z, y=.8: float(sk.at_side(z, y)[0, 0])
    y1 = cf([(0, 1.115), (1.2, 1.12), (3, 1.12), (sk.L, 1.12)], (0, sk.L)); c1 = crease(y1, [(X(-1.35), 0), (X(-1.1), 0), (X(-.5), .16), (X(.6), .20), (X(1.8), .20), (X(2.25), .12), (sk.L-.75, 0), (sk.L-.5, 0)], .20, .012)
    sk.feats += [c1]+[f for a in A for f in (arch_swell(*a, .026, .24), arch_lip(*a, .006))]; return dict(sk=sk, roof=roof, A=A, L=sk.L, c1=c1, X=X)

TILE = Style('#b5aa98', MATTE, .5); BLADE = Style('#d9dcdf', METAL, .62); CREAM = Style('#efe6d4', MATTE, .92); WAFER = Style('#c47f3c', MATTE, .62); WAFER2 = Style('#a8662b', MATTE, .55); CLAD = Style('#17181a', MATTE, .34); WALLW = Style('#d9dad8', MATTE, .45); BOARD = Style('#1a2321', MATTE, .35); CANVAS = Style('#e9e4da', MATTE, .12)
CANVAS2 = Style('#ffffff', PAINT2, .10); WARM = Style('#ffe2b8', GLOW, .3, .22); FRIDGE = Style('#dfe3e4', MATTE, .7); CUP = Style('#f2efe8', MATTE, .4); SPR = [Style(h, MATTE, .85) for h in ('#d8342c', '#e9b21f', '#2f8f9c', '#6a3f8f', '#f4f2ee', '#3f9c4a')]

def drips(us, base, seed, short=()):
    """Edge of the sauce on the chart: half ellipses that hang down (drips) and arch up (between them), so the edge never has a corner. us: from u0 to u1; short: [(a, b, longest)] where something is in the way."""
    r = random.Random(seed); u0, u1 = us; u = u0; o = []; t = np.linspace(-1, 1, 9); down = True
    while u < u1:
        w = r.choice([.045, .055, .06, .075]) if down else r.choice([.035, .05, .08, .12]); m = u+w; d = r.choice([.05, .09, .14, .19, .27, .33]) if down else r.uniform(.018, .034)
        if down:
            for a, b, l in short:
                if a < m < b: d = min(d, l*r.uniform(.6, 1))
        y = base(m)+(-d if down else d)*np.sqrt(np.maximum(0, 1-t*t)); s = np.stack([m+w*np.sin(t*math.pi/2), base(m)+(-d if down else d)*np.cos(t*math.pi/2)**(.9 if down else 1)], -1); o.append(s[:-1]); u += 2*w; down = not down
    return np.concatenate(o+[[[u, base(u)]]])

def lines(s):
    sk, A, L, X = s['sk'], s['A'], s['L'], s['X']; us = np.linspace(-.03, L+.03, 400); XT = lambda x, y=.8: float(sk.at_end(x, y, True)[0, 0]); XF = lambda x, y=.7: float(sk.at_end(x, y)[0, 0]); s.update(XT=XT, XF=XF); fl = lambda q: np.stack([us, 0*us+q], -1)
    low = np.interp(us, [X(1.70), X(1.88), XT(.62), XT(.46)], [.31, .695, .695, .335]); ln = dict(sill=np.stack([us, low], -1), top=np.stack([us, sk.qb(us)+.015], -1), m0=seg((0, 0), (0, 3), 60), mL=seg((L, 0), (L, 3), 60), m0d=seg((0, 3), (0, 0), 60), bmpF=fl(.575), bmpR=np.stack([us, np.interp(us, [X(1.72), X(1.90), XT(.66), XT(.44)], [.750, .782, .782, .520])], -1), hF=fl(.905), hU=fl(1.215))
    for n, a in zip(('aF', 'aR'), A): ln[n+'f'], ln[n+'r'] = side_circle(sk, *a, 88, 220), side_circle(sk, *a, -40, 92)
    ln['hS'] = bend([(.80, .84), (.80, .94), (.82, 1.05), (.90, 1.16), (.93, 1.27)]); ln['ws'] = rounded([(-.03, 1.275), (1.015, 1.300), (.985, 1.70), (.950, 2.095), (-.03, 2.120)], [0, .10, .6, .11, 0], 7, closed=False)
    ln['door'] = rside(sk, [(-1.055, .345), (-.100, .345), (-.100, 2.060), (-1.300, 2.060), (-1.300, 1.10), (-1.055, .84)], [.05, .05, .09, .12, .18, .20]); ln['win'] = rside(sk, [(-1.225, 1.275), (-.180, 1.275), (-.180, 1.975), (-1.225, 1.975)], .085)
    ln['hatch'] = rside(sk, [(.200, 1.255), (1.600, 1.255), (1.600, 2.000), (.200, 2.000)], .035, 4); ln['lam'] = rend(sk, [(.465, .652), (.875, .652), (.875, .822), (.465, .822)], .080)
    ln['rw'] = np.concatenate([sk.at_end(*dense(rounded([(0, 1.375), (.565, 1.375), (.540, 1.955), (0, 1.955)], [0, .10, .10, 0], 6, closed=False), .04).T.clip(0), True)]); ln['rw'][[0, -1], 0] = L+.03
    ln['gate'] = sk.at_end(*dense(rounded([(0, .600), (.610, .600), (.610, 1.210), (0, 1.210)], [0, .06, .06, 0], 5, closed=False), .05).T.clip(0), True); ln['gate'][[0, -1], 0] = L+.03; ln['tl'] = rend(sk, [(.745, .860), (.905, .860), (.905, 1.320), (.745, 1.320)], .075, True)
    s['ln'] = ln; return ln

def body(c, s):
    sk, L, ln, XT, XF, X = (s[k] for k in ('sk', 'L', 'ln', 'XT', 'XF', 'X')); H = .105; uu = np.unique(np.r_[even(0, .60, .10), even(.60, 1.20, .085), even(1.20, XT(.965), H), even(XT(.74), L, .10)])
    fw = flow(sk, uu, [s['c1'].y], [s['c1']] if c.hi else [], h=.105, nf=3, tight=(-1, 1)); r = lambda n: ln[n][::-1]; md = seg((0, 0), (0, 3), 60)
    fw[2].extend(posts_(sk) if c.lo else posts_(sk, (.99, .90, .68, .36, .08)))
    if c.hi: fw[2].extend(q for a in s['A'] for q in arch_rows(sk, a, (.024, .034, .13)))
    P = lambda names, st, part, holes=(), zones=(), **k: panelz(c, sk, [Loop(between([(ln[a] if isinstance(a, str) else a, b) for a, b in names]), h=.115 if c.hi else .062, ang=20)]+list(holes), st, part, *fw, zones=zones, h=.10, ang=17, **k); ho = lambda n, k='hole': closed(ln[n], k, h=.115, ang=22)
    base = cf([(0, 2.215), (1.0, 2.205), (2.0, 2.185), (L-1, 2.185), (L, 2.185)], (0, L)); sill = [([F([(-.1, .1), (L+.1, .1), (L+.1, .415), (-.1, .415)])], CLAD)]
    # pinstripe that follows the crease
    a = np.linspace(X(-1.42), XT(.965, 1.0), 26); stripe = [([np.concatenate([np.stack([a, 0*a+1.205], -1), np.stack([a, 0*a+1.219], -1)[::-1]])], PAINT2S)] if c.hi else []
    walk = [('bmpF', 'gap'), ('aFf', 'arch'), ('aFr', 'arch'), ('sill', 'sill'), ('aRf', 'arch'), ('aRr', 'arch'), ('bmpR', 'gap'), ('mL', 'mid'), ('gate', 'gap'), ('mL', 'mid'), ('rw', 'hole'), ('mL', 'mid'), (r('top'), 'mid'), ('m0d', 'mid'), (r('ws'), 'hole'), ('m0d', 'mid'), ('hU', 'gap'), (r('hS'), 'gap'), (r('hF'), 'gap'), ('m0d', 'mid')]
    for left in (False, True):
        m = 'L' if left else False; sh = [(-1, 1.30, .05), (X(-1.45, 2), X(-.02, 2), .105), (L-.75, L+1, .16)]+([(X(.0, 2), X(1.75, 2), .055)] if not left else [(X(.1, 2), X(1.8, 2), .20)]); d = drips((-.10, L+.10), base, 11 if left else 4, sh); d = d if c.hi else np.stack([np.linspace(-.1, L+.1, 12), base(np.linspace(-.1, L+.1, 12))-.05], -1); sauce = [([np.concatenate([d, [(L+.3, 3.2), (-.3, 3.2)]])], PAINT2S)]; Z = sill+sauce+stripe
        if left and c.hi: Z = Z+[(onside(sk, letters('LAST', .245, 'InterDisplay-BlackItalic', track=.02, at=(-.09, 1.655), n=2)+letters('SUPPER', .245, 'InterDisplay-BlackItalic', track=.02, at=(.02, 1.355), n=2), .98, 0, True), PAINT2S)]
        P(walk, PAINTS, 'shell', [ho('door', 'gap'), ho('lam'), ho('tl')]+([] if left else [ho('hatch')]), Z, mirror=m); panelz(c, sk, [closed(ln['door'], 'gap', False, h=.115, ang=22), ho('win')], PAINTS, 'doorR', *fw, zones=Z[:2] if not left else Z[:2], h=.12, ang=24, mirror=True, back=WALLW, thick=.05) if not left else None
    for l in (ln['door'], ln['gate']): behind(c, sk, np.concatenate([l, l[:1]]) if l is ln['door'] else l[1:-1], h=.16)
    g = Off(sk, -.004); slab(c, sk, ln['win'], .004, 'glassRt', GLASSS, .026, h=.18, rim='doorR')
    for o, md_, part in ((ln['ws'], 0., 'glassF'), (ln['rw'], L, 'glassR')):      # panes across the middle
        w = Loop(between([(o, 'flat'), (ln['m0d'] if md_ == 0 else ln['mL'], 'mid')]), h=.115, ang=20).p; on = np.abs(w[:, 0]-md_)+np.abs(np.roll(w[:, 0], -1)-md_) < 1e-6; w = w.copy(); i_ = grow(w, np.where(on, 0, -.034)); c.panel(g, [Loop([(np.concatenate([i_, i_[:1]]), 'flat')], h=.14)], GLASSS, part, *fw[:2], edge=False)
        if c.hi: c.strip(g.P(*w.T), g.P(*i_.T), g.N(*w.T), g.N(*i_.T), GLOSSB, 'shell', close=True, mask=~on)
    q = thin(ln['top'], .115, 14); p = sk.P(*q.T)[:, [0, 2]]; p = p[(q[:, 0] > 0) & (q[:, 0] < L)]; p = np.concatenate([[[0, p[0, 1]]], p, [[0, p[-1, 1]]]]); t, wb = bed_line(26 if c.hi else 9); hole = np.concatenate([[[0, HZ+t[0]]], np.stack([wb, HZ+t], -1), [[0, HZ+t[-1]]]])[::-1]; c.panel(Field(s['roof']), [Loop([(p, 'seam*'), (seg(p[-1], hole[0], 3), 'mid'), (hole, 'seam*'), (seg(hole[-1], p[0], 7), 'mid')])], PAINT2S, 'shell', even(0, .8, .14), list(even(-1.5, 2.4, .14)))
    P([('hF', 'gap'), ('hS', 'gap'), (r('hU'), 'gap'), ('m0d', 'mid')], PAINTS, 'hood', back=SATIN, thick=.03)
    ln['slot'] = np.concatenate([[[-.03, .355]], sk.at_end(*dense(rounded([(0, .355), (.500, .355), (.540, .395), (.540, .440), (.500, .480), (0, .480)], [0, .02, .02, .02, .02, 0], 3, closed=False), .05).T)[1:-1], [[-.03, .480]]])
    P([('sill', 'sill'), ('aFf', 'arch'), (r('bmpF'), 'gap'), ('m0d', 'mid'), (r('slot'), 'hole'), ('m0d', 'mid')], CLAD, 'bumperF'); P([('sill', 'sill'), ('mL', 'mid'), (r('bmpR'), 'gap'), ('aRr', 'arch')], CLAD, 'bumperR')
    go = Loop(between([(r('gate'), 'gap'), (ln['mL'], 'mid')]), h=.12, ang=22); panelz(c, sk, [go], PAINTS, 'trunk', *fw, back=WALLW, thick=.03); return P

def lamps(c, s):
    """Two scoops of light in front on each side, a cone of three behind: arcs over arcs."""
    sk, ln, XT, XF, L = s['sk'], s['ln'], s['XT'], s['XF'], s['L']; lo = closed(ln['lam'], 'hole', False, h=.10, ang=22); c.recess(sk, lo, .008, .055, GLOSSB, GLOSSB, 'lights')
    arc_ = lambda x, y, r, n=11, tail=False, a=16: sk.at_end(x+r*np.cos(np.radians(np.linspace(-a, 180+a, n))), y+r*np.sin(np.radians(np.linspace(-a, 180+a, n))), tail)
    # a scalloped line of light: the edge of the awning. The working lamps sit in the bumper
    row = np.concatenate([np.stack([.4975+.0875*i+.04375-.04375*np.cos(np.linspace(0, math.pi, 7 if c.hi else 4)), .762-.050*np.sin(np.linspace(0, math.pi, 7 if c.hi else 4))], -1)[(1 if i else 0):] for i in range(4)]); row = sk.at_end(*row.T); c.bead(sk, row, .040, .0135, .020, LED, 'lights', flat=True, caps=False)
    if c.hi:
        for y in (.690, .784): c.bead(sk, sk.at_end(np.linspace(.495, .845, 6), np.full(6, y)), .046, .006, .010, SATIN, 'lights', flat=True, caps=False)
        o = rend(sk, [(.625, .388), (.785, .388), (.785, .452), (.625, .452)], .014, n=3); raised(c, sk, o, .008, GLOSSB, 'bumperF', .004, h=.2)
        for x in (.668, .742): q = sk.at_end(x, .420)[0]; P, N = sk.P(*q), sk.N(*q); c.projector(P+N*.012, unit(N*.35+F((0, 0, -1))), .019, 'bumperF', sq=True, seg=8)
        a, b = ln['lam'].min(0), ln['lam'].max(0); c.panel(Off(sk, -.002), [lo], LENSS, 'lights', even(a[0], b[0], .09), [.70, .77], edge=False)
        q = np.concatenate([ln['lam'], ln['lam'][:1]]); g = grow(ln['lam'] if area(ln['lam']) > 0 else ln['lam'][::-1], .006); c.bead(sk, thin(np.concatenate([g, g[:1]]), .10, 20), .001, .013, .009, CHROME, 'lights', caps=False)
    lo = closed(ln['tl'], 'hole', False, h=.10, ang=22); c.recess(sk, lo, .008, .045, GLOSSB, GLOSSB, 'lights')
    row = np.concatenate([np.stack([.806+.044*np.sin(np.linspace(0, math.pi, 7 if c.hi else 4)), 1.271-.0825*i-.04125+.04125*np.cos(np.linspace(0, math.pi, 7 if c.hi else 4))], -1)[(1 if i else 0):] for i in range(4)]); c.bead(sk, sk.at_end(*row.T, True), .036, .015, .020, REDL, 'lights', flat=True, caps=False)
    if c.hi:
        a, b = ln['tl'].min(0), ln['tl'].max(0); c.panel(Off(sk, -.002), [lo], tint(LENSS, '#ff6a5c'), 'lights', even(a[0], b[0], .09), list(even(a[1], b[1], .11))[1:-1], edge=False); g = grow(ln['tl'] if area(ln['tl']) > 0 else ln['tl'][::-1], .006); c.bead(sk, thin(np.concatenate([g, g[:1]]), .10, 20), .001, .013, .009, CHROME, 'lights', caps=False)
        q = sk.at_end(.825, .903, True)[0]; c.bead(sk, F([q-[.032, 0], q+[.032, 0]]), .034, .018, .014, AMBERL, 'lights', flat=True)
    c.piv['lights'] = [0, .78, -2.48]; c.meta.update(lamps=[[-.67, .74, -2.46], [.67, .74, -2.46]], tails=[[-.825, 1.09, 2.50], [.825, 1.09, 2.50]])

def trim(c, s):
    """Bright strips, bumpers, letters on the nose, handles, small print."""
    sk, ln, XT, XF, L, X, A = (s[k] for k in ('sk', 'ln', 'XT', 'XF', 'L', 'X', 'A'))
    # blades in front of the bumpers
    for part, u0, u1, q0 in (('bumperF', 0, X(-2.02), .548), ('bumperR', X(1.985), L, None)):
        u = np.linspace(u0, u1, 15 if c.hi else 5); u[0] = max(u[0], 0)
        if q0 is None: u = np.unique(np.r_[np.linspace(u0, XT(.72), 7 if c.hi else 3), XT(.66), XT(.55), XT(.44), np.linspace(XT(.36), L, 3 if c.hi else 2)])
        pth = np.stack([u, 0*u+q0 if q0 is not None else np.interp(u, *ln['bmpR'].T)-.022], -1); pr = [(-.044, 0), (-.050, .024), (-.040, .040), (-.012, .047), (.012, .047), (.040, .040), (.050, .024), (.044, 0)]
        if c.hi: c.bead(sk, pth, .002, .1, .04, BLADE, part, prof=pr, caps=False)
        else: P, N = sk.P(*pth.T), sk.N(*pth.T); c.grid(np.stack([P+N*.01-F((0, .05, 0)), P+N*.045, P+N*.01+F((0, .05, 0))], 1), CHROME, part, look=lambda p: p*[1, 0, 1])
    c.piv['bumperF'] = [-.96, .42, -2.10]; c.piv['bumperR'] = [-.94, .42, 2.20]
    if c.hi:
        so = Loop(between([(ln['slot'], 'hole'), (ln['m0d'], 'mid')]), h=.12, ang=22); c.recess(sk, so, .008, .06, SATIN, GRILL, 'bumperF', dirv=(0, 0, 1), h=.14)
        for y in (.398, .438): u = np.linspace(0, .50, 6); c.bead(sk, np.stack([u, 0*u+y], -1), .030, .012, .020, CHROME, 'bumperF', dirv=(0, 0, 1), caps=False, flat=True)
        nm = letters('LAST SUPPER', .062, 'InterDisplay-Bold', track=.36, n=2); q = [sk.at_end(np.abs(p[:, 0]), p[:, 1]+.706) for p in nm]; [q_.__setitem__((slice(None), 0), np.where(p[:, 0] > 0, -q_[:, 0], q_[:, 0])) for p, q_ in zip(nm, q)]; decal(c, sk, q, INOX, 'shell', .006)
        # ribbed rails along the flank
        for z0, z1, p in ((-1.02, -.135, 'doorR'), (-.065, 1.020, 'shell')):
            for y in (.462, .496, .530): c.bead(sk, sk.at_side(np.linspace(z0, z1, 7), np.full(7, y)), .001, .019, .008, ALU, p, flat=True)
        # handles, hinges, catches
        o = rside(sk, [(-.335, 1.070), (-.165, 1.070), (-.165, 1.130), (-.335, 1.130)], .020, 3); raised(c, sk, o, .003, SATIN, 'doorR', .002, h=.2); a, b = (sk.P(*sk.at_side(z, 1.100)[0]) for z in (-.315, -.185)); grab(c, a, b, (1, 0, 0), .011, CHROME, 'doorR', .034, foot=0, seg=6)
        q = sk.at_end(.0, 1.12, True)[0]; a, b = (sk.P(L-u, .675) for u in (.09, -.09)); grab(c, a, b, (0, 0, 1), .011, CHROME, 'trunk', .036, mirror=False, foot=.016, seg=6)
        for x in (.42,): p = sk.P(XT(x, 1.21), 1.215); c.box((x-.05, 1.195, float(p[2])-.012), (x+.05, 1.232, float(p[2])+.016), CHROME, 'trunk', .008)
        zz = float(sk.P(L, .85)[2]); nplate(c, (0, .905, zz+.012), .46, .108, 'SCO 0P5', 'trunk'); c.box((-.24, .965, zz-.01), (.24, .985, zz+.030), CHROME, 'trunk', .006, mirror=False)
        for z, y, p in ((-.30, .60, 'doorR'), (.60, .60, 'shell'), (2.20, .60, 'shell')): marker(c, sk, tuple(sk.at_side(z, y)[0]), .075, .026, AMBERR, p)
        marker(c, sk, (XT(.30, .56), .562), .080, .026, REDR, 'shell')
        for x in (.34, .68): marker(c, sk, tuple(sk.at_end(x, 2.235)[0]), .070, .022, AMBERR, 'shell') if x < .5 else None
        e = lambda x, y: tuple(sk.at_end(x, y)[0]); wipers(c, Off(sk, -.004), [(e(.12, 1.262), e(.42, 1.325), e(.14, 1.318), e(.72, 1.335))], mirror=True)
    mirror(c, (1.078, 1.560, -1.405), (.962, 1.455, -1.330), w=.142, h=.235, deep=.085, yaw=.12, top=CHROME, low=GLOSSB, piv=(.965, 1.46, -1.34))
    tip(c, (.475, .395, 2.655), .050, .20, 'bumperR', seg=18); exhaust(c, [(.30, .36, 1.30), (.42, .34, 1.95), (.47, .37, 2.30), (.475, .395, 2.46)], .034, mirror=True) if c.hi else None
    c.box((-.385, .372, 2.52), (.385, .398, 2.735), CLAD, 'bumperR', .008, mirror=False); c.cap([(-.37, .3990, 2.62), (.37, .3990, 2.62), (.37, .3990, 2.725), (-.37, .3990, 2.725)], (0, 1, 0), ALU, 'bumperR', False)
    if c.hi: [c.cap([(x-.018, .4000, 2.645+j*.05), (x+.018, .4000, 2.645+j*.05), (x+.018, .4000, 2.655+j*.05), (x-.018, .4000, 2.655+j*.05)], (0, 1, 0), CHROME, 'bumperR') for x in np.arange(.05, .36, .09) for j in range(2)]; c.box((.30, .32, 2.36), (.36, .375, 2.66), STEEL, 'bumperR')
    c.meta['exhaust'] = [[-.475, .395, 2.66], [.475, .395, 2.66]]

def shop(c, s):
    """Right side: the hatch with its counter and awning, light and machines inside. Left side: nothing but the name. Menu board behind the hatch."""
    sk, ln = s['sk'], s['ln']; h = closed(ln['hatch'], 'hole', False, h=.16, ang=30); z0, z1 = .165, 1.635; n = 11 if c.hi else 4; W = lambda y, z=.9: float(sk.P(*sk.at_side(z, y)[0])[0])
    if c.hi:
        f = lambda e: rside(sk, [(.200-e, 1.255-e), (1.600+e, 1.255-e), (1.600+e, 2.000+e), (.200-e, 2.000+e)], .035+e*.5, 3); frame(c, sk, f(.045), f(-.004), .010, INOX, 'shell', .004, .05, h=.22, mirror=False)
        # track lights under the lintel
        c.box((.80, 1.965, .24), (.90, 1.985, 1.56), WARM, 'shell', mirror=False)
    # counter
    x0, x1 = W(1.24)-.06, 1.150; c.box((x0, 1.212, z0+.02), (x1, 1.240, z1-.02), INOX, 'shell', .010 if c.hi else 0, mirror=False)
    if c.hi:
        for z in (.36, .90, 1.44): c.grid(F([[(W(1.21), 1.212, z+e), (x1-.03, 1.212, z+e), (W(1.08), 1.07, z+e)] for e in (-.008, .008)]), INOX, 'shell', look=(0, 0, 1), mirror=False); c.cap([(W(1.21), 1.212, z-.008), (x1-.03, 1.212, z-.008), (W(1.08), 1.07, z-.008)], (0, 0, -1), INOX, 'shell', False); c.cap([(W(1.21), 1.212, z+.008), (x1-.03, 1.212, z+.008), (W(1.08), 1.07, z+.008)], (0, 0, 1), INOX, 'shell', False)
        for z, col in ((1.30, '#a8201a'), (1.38, '#4a2a18'), (1.46, '#d9a320')): c.turn([(1.240, .024), (1.340, .024), (1.362, .012), (1.395, .004), (1.395, 0)], 8, Style(col, MATTE, .7), 'shell', (1.06, 0, z), 'y', flip=True, mirror=False, ang=60)
        c.box((1.01, 1.240, .34), (1.10, 1.335, .46), INOX, 'shell', .008, mirror=False); c.box((1.025, 1.335, .37), (1.085, 1.350, .43), CUP, 'shell', mirror=False)
        for k in range(3): c.turn([(1.240+k*.030, .030), (1.330+k*.030, .040), (1.330+k*.030, .034)], 8, CUP, 'shell', (1.06, 0, .60), 'y', flip=True, mirror=False, ang=60)
    # awning: canvas on a bent frame, scalloped edge
    zs = np.linspace(z0, z1, n+1); X0 = W(2.075)-.006; pr = F([(X0, 2.090), (X0+.075, 2.075), (X0+.150, 2.030), (X0+.196, 1.955)]) if c.hi else F([(X0, 2.09), (X0+.196, 1.955)])
    for i in range(n):
        a, b = zs[i], zs[i+1]; st = CANVAS2 if i % 2 == 0 else CANVAS; G = np.stack([np.stack([pr[:, 0], pr[:, 1], 0*pr[:, 0]+z], -1) for z in (a, b)]); c.grid(G, st, 'shell', 60, look=(1, 1, 0), mirror=False); c.grid(G-F((.004, .008, 0)), st, 'shell', 60, look=(-1, -1, 0), mirror=False)
        t = np.linspace(0, math.pi, 7 if c.hi else 3); m = (a+b)/2; w = (b-a)/2; e = [(pr[-1, 0]+.002, pr[-1, 1], a), (pr[-1, 0]+.002, pr[-1, 1], b)]+[(pr[-1, 0]+.005, pr[-1, 1]-.030-.034*math.sin(q), m+w*math.cos(q)) for q in t]; c.cap(e, (1, 0, 0), st, 'shell', False); c.cap([(x-.004, y, z) for x, y, z in e], (-1, 0, 0), st, 'shell', False)
    if c.hi:
        for z in (z0, z1): c.tube([(X0-.01, 2.080, z), *[(x-.004, y-.012, z) for x, y in pr[1:]]], .008, ALU, 'shell', 6, mirror=False); c.tube([(X0, 1.90, z), (pr[-1, 0]-.01, 1.945, z)], .007, ALU, 'shell', 5, mirror=False)
        c.cap([(x, y-.002, z0) for x, y in pr]+[(X0, 1.985, z0)], (0, 0, -1), CANVAS2, 'shell', False); c.cap([(x, y-.002, z1) for x, y in pr]+[(X0, 1.985, z1)], (0, 0, 1), CANVAS2, 'shell', False)
        # the menu
        f = lambda e, r: rside(sk, [(1.715-e, 1.275-e), (2.265+e, 1.275-e), (2.265+e, 1.985+e), (1.715-e, 1.985+e)], r, 3); raised(c, sk, f(.028, .03), .010, INOX, 'shell', .004, h=.25, mirror=False); raised(c, sk, f(0, .012), .013, BOARD, 'shell', .002, h=.2, mirror=False); S = Off(sk, .013); at = lambda k, y: sk.at_side(k, y)[0]
        small(c, S, 'MENU', at(1.99, 1.895), .060, SPR[1], 'shell', False, -1, bold=.20)
        for i, (t, p) in enumerate((('CRUMPLE CONE', '3'), ('MINT CONDITION', '4'), ('ROCKY ROAD RASH', '5'), ('SKID VANILLA', '3'), ('WRECKED BERRY', '4'), ('HAIL DAMAGE', '2'), ('THE LAST SCOOP', '9'))): y = 1.805-i*.073; small(c, S, t, at(2.245, y), .032, WHITEV, 'shell', False, -1, align=0, track=.01); small(c, S, p, at(1.735, y), .032, SPR[1], 'shell', False, -1, bold=.18, align=1)
        zc = .98; small(c, sk, 'ICES AND APOLOGIES', sk.at_side(zc, 1.255)[0], .056, INKV, 'shell', 'L', 1, bold=.18); small(c, sk, 'FORM A QUEUE OR A WALL', sk.at_side(.62, 1.000)[0], .050, PAINT2S, 'shell', False, -1, lift=.004)

def inside(c, s):
    sk, ln = s['sk'], s['ln']; u = np.linspace(0, 1.0, 6); e = sk.P(u, 0*u+1.262); e[0, 0] = 0; FL = .50; LIT = Style('#ffe7cb', GLOW, .2, .075)
    truckcab(c, (-.45, 1.170, -1.225), (-1.385, 1.235), .90, FL, () if c.lo else ((-.45, .70, -1.00, .80),), glass=e, seatcol=Style('#7d2f3a', CABIN_K, .4)); c.cap([(0, FL, -1.95), (.92, FL, -1.95), (.92, FL, -.05), (0, FL, -.05)], (0, 1, 0), CLOTH, 'shell'); far_driver(c, (-.45, .885, -.76)) if c.lo else dummy.put(c, 'shell', (-.45, .885, -.76), (-.45, 1.170, -1.225), lean=11, floor=FL, tilt=38, legs=False)
    if c.lo: shellroom(c, .855, .48, 2.31, -.05, 1.93, WALLW, CLAD, h=.8, front=False); shellroom(c, .855, .74, 2.31, 1.93, 2.355, WALLW, CLAD, h=.8, front=False)
    else:      # the right wall leaves the hatch open
        c.cap([(0, .48, -.05), (.855, .48, -.05), (.855, .48, 1.93), (0, .48, 1.93)], (0, 1, 0), TILE, 'shell'); c.cap([(0, .74, 1.93), (.855, .74, 1.93), (.855, .74, 2.355), (0, .74, 2.355)], (0, 1, 0), TILE, 'shell'); c.cap([(0, .48, 1.93), (.855, .48, 1.93), (.855, .74, 1.93), (0, .74, 1.93)], (0, 0, -1), WALLW, 'shell'); c.grid(F([[(.855, 2.22, z), (.765, 2.31, z), (0, 2.31, z)] for z in (-.05, 2.355)]), WALLW, 'shell', look=(-.3, -1, 0))
        q = lambda y0, y1, z0, z1, m: c.cap([(.855, y0, z0), (.855, y0, z1), (.855, y1, z1), (.855, y1, z0)], (-1, 0, 0), WALLW, 'shell', m); q(.48, 2.22, -.05, 1.93, 'L'); q(.74, 2.22, 1.93, 2.355, 'L'); q(.48, 1.235, -.05, 1.93, False); q(.74, 1.235, 1.93, 2.355, False); q(2.02, 2.22, -.05, 2.355, False); q(1.235, 2.02, -.05, .18, False); q(1.235, 2.02, 1.62, 2.355, False)
    c.cap([(0, .48, -.05), (.855, .48, -.05), (.855, 2.22, -.05), (.76, 2.31, -.05), (0, 2.31, -.05)], (0, 0, -1), WALLW, 'shell'); c.cap([(0, .48, -.045), (.855, .48, -.045), (.855, 2.22, -.045), (.76, 2.31, -.045), (0, 2.31, -.045)], (0, 0, 1), WALLW, 'shell'); 
    if c.lo: return
    c.cap([(0, 2.25, -1.52), (.50, 2.25, -1.46), (.76, 2.25, -1.10), (.80, 2.25, -.05), (0, 2.25, -.05)], (0, -1, 0), WALLW, 'shell'); ur = s['X'](-.055, 1.5); fl = lambda q: np.stack([np.linspace(-.05, 3.3, 12), np.full(12, q)], -1)
    lining(c, sk, [Loop(between([(fl(1.235), 'mid'), (seg((ur, 1.0), (ur, 2.5)), 'mid'), (fl(2.27)[::-1], 'mid'), (ln['m0d'], 'mid'), (ln['ws'][::-1], 'mid'), (ln['m0d'], 'mid')]), h=.4, ang=40), closed(ln['win'], 'mid', h=.4, ang=40)], .035, Style('#8d8f90', CABIN_K, .3))
    b = lambda x, y, z, w, h, d, st, r=0: c.box((x, y, z), (x+w, y+h, z+d), st, 'shell', r, mirror=False)
    # against the far wall: the soft-serve machine, shelves with cups and jars; under the hatch: the freezer with its tubs
    c.cap([(-.862, 1.13, -.043), (-.862, 1.13, 2.36), (-.862, 2.24, 2.36), (-.862, 2.24, -.043)], (1, 0, 0), LIT, 'shell', False); c.cap([(-.86, 1.13, -.042), (.86, 1.13, -.042), (.86, 2.24, -.042), (-.86, 2.24, -.042)], (0, 0, 1), LIT, 'shell', False)
    b(-.84, .48, .20, .52, .62, 1.70, FRIDGE); b(-.845, 1.10, .18, .56, .03, 2.04, INOX); b(-.80, 1.13, .34, .44, .72, .52, INOX, .02); b(-.352, 1.42, .38, .01, .34, .44, GLOSSB); b(-.40, 1.13, .36, .14, .03, .48, INOX)
    for z in (.46, .60, .74): c.turn([(1.40, 0), (1.40, .018), (1.46, .030), (1.52, .030)], 8, CHROME, 'shell', (-.31, 0, z), 'y', flip=True, mirror=False); c.tube([(-.35, 1.52, z), (-.27, 1.50, z)], .010, INKV, 'shell', 5, mirror=False)
    for y in (1.52, 1.84): b(-.86, y, 1.00, .22, .02, 1.20, INOX)
    r = random.Random(3)
    for y in (1.54, 1.86):
        for k in range(6): z = 1.08+k*.20; hh = r.choice([.12, .15, .19]); c.turn([(y, .044), (y+hh, .050), (y+hh, 0)], 8, r.choice([CUP, CUP, SPR[0], SPR[1], SPR[2], WAFER]), 'shell', (-.75, 0, z), 'y', flip=True, mirror=False)
    b(.36, .48, .20, .46, .68, 1.44, FRIDGE); 
    for k, h in enumerate(('#e8a6b8', '#f2e6cc', '#5a3426', '#a9cfae')): c.turn([(1.162, .125), (1.190, .125), (1.182, .105), (1.215, .02), (1.215, 0)], 10, [INOX, INOX, Style(h, MATTE, .35), Style(h, MATTE, .35)], 'shell', (.59, 0, .38+k*.34), 'y', flip=True, mirror=False)
    c.box((-.86, .55, 1.06), (-.50, .86, 1.94), WALLW, 'shell', mirror=False)

HY, HZ = 2.500, .020      # the hinge of the cone
BED = [(-.105, .120), (-.02, .128), (.30, .205), (.95, .405), (1.12, .420), (1.35, .400), (1.75, .285), (2.05, .165), (2.235, .100)]      # its bed in the roof: (metres behind the hinge, half width)
def bed_line(n=26): t = np.linspace(BED[0][0], BED[-1][0], n); k = np.linspace(-.13, .13, 9); r = np.mean([np.interp(t+q, *F(BED).T) for q in k], 0)+.006; r[0], r[-1] = BED[0][1], BED[-1][1]; return t, r
def cone(c, s):
    """A shop sign of glass-fibre: waffle cone with raised ribs, soft ice piped in one long coil, sauce, sprinkles, a chocolate stick. It stands on a hinge: part 19 turns about x through (0, HY, HZ), +90 degrees lays it
    backwards into its bed in the roof, a hollow of its own shape, so that whoever drives behind it sees the road."""
    z0 = HZ; pn = 'extra'; c.piv['extra'] = [0, HY, z0]; c.meta['fold'] = dict(part=19, axis=[1, 0, 0], angle=1.5708); O = F((0, HY, z0)); T = lambda pr, n, st, ang=40: c.turn([(HY+y, r) for y, r in pr], n, st, pn, (0, 0, z0), 'y', flip=True, mirror=False, ang=ang)
    R = lambda y: np.interp(y, [.06, .92], [.062, .325]); k = 24 if c.hi else 8
    T([(.05, .05), (.06, .062), (.50, float(R(.50))), (.92, .325)] if c.hi else [(.05, .06), (.92, .325)], k, WAFER, 80)
    T([(.905, .324), (.910, .346), (1.025, .370), (1.048, .364), (1.050, .32)] if c.hi else [(.92, .345), (1.03, .37), (1.05, .25)], k, WAFER2, 50)
    # steel socket with its trunnion
    if c.hi: c.tube([(-.135, HY, z0), (.135, HY, z0)], .066, STEELS_, pn, 14, mirror=False, caps=True); T([(-.02, .070), (.10, .092), (.30, .150), (.315, .152), (.315, .138)], 24, [STEELS_, STEELS_, CHROME, CHROME], 30)
    else: T([(-.05, .07), (.30, .150)], 6, STEELS_)
    if c.hi:
        for sg in (1, -1):      # ribs of the waffle, both ways
            for i in range(9):
                t = np.linspace(0, 1, 6); y = lerp(.32, .905, t); a = 2*math.pi*i/9+sg*(t**.9)*1.7; r = R(y); e = np.stack([np.cos(a), 0*a, np.sin(a)], -1); p = O+e*(r+.0005)[:, None]+F((0, 1, 0))*y[:, None]; d = unit(np.gradient(p, axis=0)); n = unit(e*.95+F((0, -.29, 0))); q = unit(np.cross(d, n)); c.grid(np.stack([p-q*.013, p+n*.012, p+q*.013], 1), WAFER2, pn, 30, look=lambda m: m-F((0, 0, z0))-m*[0, 1, 0], mirror=False)
    # the coil: a lobed rope that climbs and closes to a tip
    m = 78 if c.hi else 17; t = np.linspace(0, 1, m); turns = 3.35; a = 2*math.pi*turns*t+.6; r = lerp(.232, .010, t**1.15); y = 1.050+.985*t**.93; w = lerp(.140, .028, t**1.05); C = O+np.stack([r*np.cos(a), y, r*np.sin(a)], -1); e = np.stack([np.cos(a), 0*a, np.sin(a)], -1); al = np.radians(np.linspace(-100, 118, 9 if c.hi else 4)); lob = 1+.075*np.cos(al*6.0) if c.hi else 1+0*al
    G = C[:, None]+(e[:, None]*np.cos(al)[None, :, None]+F((0, 1, 0))*np.sin(al)[None, :, None])*(w[:, None]*lob[None])[..., None]; look = lambda q: q-np.stack([0*q[..., 0], q[..., 1]*.86+.42, 0*q[..., 0]+z0], -1); c.grid(G, CREAM, pn, 80, look=look, mirror=False)
    i0 = int(m*.42); ti = np.arange(i0, m); th = np.radians(np.maximum(-100, 95-150*((ti-i0)/(m-i0)/.55)**.8+26*np.sin(ti*1.25)+14*np.sin(ti*2.6))); A2 = lerp(th[:, None], np.radians(118.), np.linspace(0, 1, 5 if c.hi else 3)[None]); G2 = C[ti][:, None]+(e[ti][:, None]*np.cos(A2)[..., None]+F((0, 1, 0))*np.sin(A2)[..., None])*((w[ti][:, None]*(1+.075*np.cos(A2*6))+.006))[..., None]; c.grid(G2, PAINT2S, pn, 80, look=look, mirror=False); c.cap(G[0][::-1], (e[0][2], 0, -e[0][0]), CREAM, pn, False)
    T([(1.03, .32), (1.20, .245), (1.45, .165), (1.75, .08), (1.90, .025)], 12 if c.hi else 6, CREAM, 80)
    tp = F([C[-1], C[-1]+F((.004, .055, .004)), C[-1]+F((.020, .100, .006)), C[-1]+F((.044, .120, .008))]); c.tube(tp, [.030, .023, .013, .003], PAINT2S, pn, 8 if c.hi else 4, mirror=False)
    if c.hi:
        r_ = random.Random(8)
        for i in range(40):
            j = r_.randrange(4, m-17); q = r_.randrange(3, 7); p = G[j, q]; n = unit(p-C[j]); u = unit(np.cross(n, F((r_.uniform(-1, 1), r_.uniform(-1, 1), r_.uniform(-1, 1))))); v = np.cross(n, u); l, b = .030, .0080; p = p+n*.004; b_ = [p-u*l-v*b, p-u*l+v*b, p+u*l+v*b, p+u*l-v*b]; t_ = [x+n*.011 for x in b_]; st = SPR[i % 6]; c.cap(t_, n, st, pn, False); [c.cap([b_[x], b_[(x+1) % 4], t_[(x+1) % 4], t_[x]], unit(np.cross(b_[(x+1) % 4]-b_[x], n)*np.sign(np.dot(np.cross(b_[(x+1) % 4]-b_[x], n), (b_[x]+b_[(x+1) % 4])/2-p))), st, pn, False) for x in (1, 3)]
        CH = Style('#5b3422', MATTE, .35); c.tube([O+F((.09, 1.45, -.05)), O+F((.22, 1.82, -.13)), O+F((.27, 1.95, -.16))], .040, CH, pn, 9, mirror=False, caps=True)
    # the fork it stands in, two spots, and the bed
    yb = lambda x, z: float(s['roof'](x, z))
    for x0 in (.150,): o = [(z0-.115, yb(.16, z0)-.02), (z0+.115, yb(.16, z0)-.02), (z0+.060, HY+.062), (z0-.060, HY+.062)]; [c.cap([(x, b, a) for a, b in o], (sx, 0, 0), STEELS_, 'shell') for x, sx in ((x0, -1), (x0+.026, 1))]; c.grid(F([[(x, b, a) for a, b in o] for x in (x0, x0+.026)]), STEELS_, 'shell', 30, wv=True); c.hi and c.tube([(x0+.02, HY, z0), (x0+.045, HY, z0)], .034, CHROME, 'shell', 10, caps=True)
    if c.hi:
        for x in (.54,): p = F((x, yb(x, z0+.10)-.005, z0+.10)); c.tube([p, p+F((-x*.12, .07, 0))], .030, SATIN, 'shell', 8, caps=True); c.cap([p+F((-x*.12, .0705, 0))+F((.022*math.cos(q), .0, .022*math.sin(q))) for q in np.linspace(0, 2*math.pi, 8, endpoint=False)], (0, 1, 0), Style('#fff1d6', GLOW, .5, .35), 'shell')
    t, r = bed_line(17 if c.hi else 7); al = np.radians(np.linspace(0, -90, 6 if c.hi else 3)); ax = F((0, HY-.02, 0)); G = F([[(q*math.cos(b), HY-.02+q*math.sin(b), z0+h) for b in al] for h, q in zip(t, r)]); G[:, 0, 1] = [yb(q, z0+h)-.002 for h, q in zip(t, r)]; look = lambda p: F((0, HY+.05, 0))-p*F((1, 1, 0)); BEDC = Style('#8f8b84', MATTE, .35); c.grid(G, BEDC, 'shell', 70, look=look); c.cap(np.concatenate([G[0], [[0, G[0, 0, 1], G[0, 0, 2]]]]), (0, 0, 1), BEDC, 'shell'); c.cap(np.concatenate([G[-1], [[0, G[-1, 0, 1], G[-1, 0, 2]]]]), (0, 0, -1), BEDC, 'shell')
    if c.hi: k = t > .25; g = (G*F((1.03, 1, 1))-F((0, .014, 0)))[k][::2, 1::2]; c.grid(g, WALLW, 'shell', 70, look=lambda p: p*F((1, 1, 0))-F((0, HY, 0))); c.sweep(np.stack([r+.006, [yb(q+.006, z0+h) for h, q in zip(t, r)], z0+t], -1), np.stack([0*r+1, 0*r, 0*r], -1), [(-.012, -.004), (-.010, .010), (.004, .013), (.016, .008), (.018, -.004)], CHROME, 'shell', ang=30)
STEELS_ = Style('#9da1a6', METAL, .58)

def roofgear(c, s):
    top = s['roof']; Y = lambda x, z: float(top(x, z))
    # chime horns
    for x in (.40,):
        z, y = -1.02, Y(.40, -1.02)+.115; pr = [(z-.240, .116), (z-.215, .080), (z-.150, .048), (z-.05, .034), (z+.02, .030)]; c.turn(pr if c.hi else [pr[0], pr[2], pr[4]], 18 if c.hi else 7, FRIDGE, 'shell', (x, y, 0), 'z', flip=True, ang=60)
        if c.hi: c.turn([(z-.240, .116), (z-.212, .074), (z-.14, .036), (z-.14, 0)], 18, SATIN, 'shell', (x, y, 0), 'z', flip=False, ang=60); c.turn([(z+.0, .028), (z+.0, .052), (z+.10, .052), (z+.115, .035), (z+.115, 0)], 12, SATIN, 'shell', (x, y, 0), 'z', flip=True, ang=50); c.tube([(x, y-.03, z+.03), (x, Y(x, z)-.01, z+.03)], .014, ALU, 'shell', 6)
    # sign at the back
    y0, y1, z0, z1 = Y(0, 2.2)-.005, 2.660, 2.105, 2.300; c.piv['spoiler'] = [0, 2.46, 2.20]; c.box((-.60, y0, z0), (.60, y1, z1), PAINT2S, 'spoiler', .030 if c.hi else 0, mirror=False, seg=2)
    B = Flat((0, (y0+y1)/2+.004, z1+.001), (1, 0, 0), (0, 1, 0)); f = [rrect(1.12, .128, .025, 3)]; decal(c, B, f, Style('#fff3df', GLOW, .5, .12), 'spoiler', .001)
    if c.hi: decal(c, B, letters('MIND THE SPRINKLES', .058, 'InterDisplay-Black', track=.05, at=(0, -.029), n=2), INKV, 'spoiler', .003); [c.box((x-.03, y0-.02, z0+.04), (x+.03, y0+.02, z1-.04), SATIN, 'spoiler') for x in (.40,)]
    if c.hi:
        c.box((-.26, Y(0, -.5)-.01, -.72), (.26, Y(0, -.5)+.085, -.24), FRIDGE, 'shell', .03, mirror=False, taper=(.9, .9)); c.cap([(-.19, Y(0, -.5)+.0865, -.64), (.19, Y(0, -.5)+.0865, -.64), (.19, Y(0, -.5)+.0865, -.34), (-.19, Y(0, -.5)+.0865, -.34)], (0, 1, 0), GRILL, 'shell', False)

def running(c, s):
    sk, A = s['sk'], s['A']
    for a in A: house(c, sk, a, .58, 17, low=.31)
    prof = [(.070, .096), (.105, .102), (.140, .098), (.175, .082), (.212, .068)]
    for f in (True, False):
        truckwheel(c, f, .242, .262 if f else .290, PAINTS, prof, holes=10, hole=rounded([(-.19, .162), (.19, .162), (.22, .190), (-.22, .190)], .010, 2), lip=CHROME, barrel=PAINTS, hub=(.112, .040), nuts=0, hubst=CHROME, capst=SATIN, rib=False, seg=38, loseg=12, square=.55, brake=False, h=.06, rings=(.128, .152, .200), hseg=22)
        if c.hi: O = F((c.tx, .40, c.zF if f else c.zR)); c.turn([(.1305, .322), (.1355, .320), (.1355, .296), (.1305, .294)], 44, WHITEV, 'wheelFR' if f else 'wheelRR', O, flip=True, ang=20)
    chassis(c, .36, -2.25, 2.35, axles=((-1.55, .40), (1.50, .40))); pans(c, .335, [(-2.36, -1.98, .86), (-1.98, -1.10, .54, PAN2), (-1.10, -.02, .93), (-.02, 1.03, .93), (1.03, 1.96, .54), (1.96, 2.46, .47, PAN1)]); c.cap([(.47, .335, 1.96), (.47, .705, 1.96), (.47, .705, 2.52), (.47, .335, 2.46)], (1, 0, 0), PAN2, 'shell'); c.cap([(.47, .705, 1.93), (.95, .705, 1.93), (.93, .705, 2.36), (.72, .705, 2.53), (.47, .705, 2.53)], (0, -1, 0), PAN2, 'shell')
    crash(c, .50, -2.36, .46); crash(c, .47, 2.42, .44); nosebay(c, -2.26, .52, .42, 1.05, -1.98, col=Style('#8f8f94', METAL, .6), plain=True)
    if c.hi: spine(c, .30, -1.30, 1.4, r=.034); silencer(c, -.24, .29, .20, .86, .11); exhaust(c, [(-.24, .29, -1.05), (-.24, .29, .22)], .030); exhaust(c, [(-.24, .29, .84), (-.20, .29, 1.10), (.30, .30, 1.20), (.30, .33, 1.32)], .030); card(c, 'doorR', .925, -1.02, -.14, .42, 1.19); sillplate(c, .87, .972, .512, -1.02, -.12)

def lastsupper(lo=False):
    s = shape(); lines(s); c = VCar('lastsupper_lo' if lo else 'lastsupper', lo, r=.40, r2=.40, track=1.74, zF=-1.55, zR=1.50); c.s = s; c.room = (.87, .47, 2.32, -1.95, 2.37); Q.update(h=4.2, ang=3) if lo else None; body(c, s)
    for f in (lamps, trim, shop, inside, cone, roofgear, running): f(c, s)
    c.meta['bays'] = [(.87, .47, 2.32, -1.95, 2.37, 135), (.70, .35, 1.10, -2.40, -1.95, 120)]; c.piv.update(doorR=[.98, .80, -1.18], doorL=[-.98, .80, -1.18], hood=[0, 1.19, -2.03], trunk=[0, 1.205, 2.575]); return c
if __name__ == '__main__': build(lastsupper, 'lastsupper', sys.argv)
