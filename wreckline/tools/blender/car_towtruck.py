"""FINAL NOTICE, the repossession wrecker, built with kit_b and car_trucks_common.
  /opt/bvenv/bin/python tools/blender/car_towtruck.py out.bin [--ao0] [--facing] [--count] [--nolo]
Its own signs: double chevrons of light front and rear, a tall grille with a push bumper, a steel body with lockers and dual rear wheels, a telescopic boom on hydraulic rams
with winch, cable and hook (part extra), a folded wheel lift (part bumperR), a tail board in red and yellow chevrons (part trunk), an amber LED bar on the roof (part spoiler)."""
from car_trucks_common import *
ARCH = [(.60, -.06), (.545, .27), (.36, .555), (-.36, .555), (-.540, .30), (-.590, .150)]; BX = 1.045; DECK = 1.165; Z0, Z1 = .315, 2.660

class Side:
    """Flat side of the steel body, with the two functions of a Skin that flare() and well() need."""
    def at_side(s, z, y): return np.stack(np.broadcast_arrays(np.atleast_1d(F(z)), np.atleast_1d(F(y))), -1)
    def ring(s, u, y): u, y = np.broadcast_arrays(F(u), F(y)); return np.stack([0*u+BX, y, u], -1)

def shape():
    plan = Plan([(0, -2.725), (.36, -2.718), (.66, -2.685), (.850, -2.580), (.930, -2.36), (.962, -2.08), (.968, -1.76), (.952, -1.42), (.932, -1.08), (.926, -.70), (.926, -.35), (.926, -.05), (.915, .12), (.80, .228), (.50, .240), (.25, .240), (0, .240)])
    z = lambda v: float(plan.at_z(v)); X = lambda x: plan.at_x(x); XT = lambda x: plan.at_x(x, True); L = plan.L; e = (0, L)
    dome = ridge([(-2.7, .33), (-2.2, .38), (-1.6, .43), (-1.1, .46), (-.8, .47)], [(-2.9, 0), (-2.68, 0), (-2.50, .22), (-2.1, .38), (-1.5, .34), (-1.15, .12), (-1.03, 0), (-.8, 0)], .20, .016)
    top = crown(centre=[(-2.86, 1.335), (-2.70, 1.362), (-2.50, 1.392), (-2.1, 1.425), (-1.7, 1.445), (-1.2, 1.455), (-.7, 1.442), (-.3, 1.425), (.1, 1.412), (.5, 1.41)], drop=[(-2.86, .045), (-2.4, .040), (-1.8, .042), (-1.2, .055), (-.7, .055), (-.2, .040), (.3, .03)], X=[(-2.86, .80), (-2.3, .87), (-1.7, .90), (-.8, .89), (.3, .88)], p=[(-2.86, 3.0), (-2.2, 4.0), (-1.4, 5.0), (-.2, 6.0), (.3, 6.0)], feats=[dome])
    st = [0, X(.64), z(-2.25), z(-1.80), z(-1.12), z(-.70), z(-.30), z(.08), XT(.70), L]; row = lambda *v: list(zip(st, [a/100 for a in v]))
    #            nose .64 -2.25 -1.8 -1.12 -.7  -.3  .08  .7  tail
    rows = [(0,   row(2.0, 2.0, 2.0, 2.0, 5.0, 5.5, 5.5, 5.0, 2.0, 2.0)), (.12, row(0.8, 0.8, 0.8, 0.8, 2.2, 2.6, 2.6, 2.2, 0.6, 0.6)), (.34, row(0.0, 0.0, 0.0, 0.0, 2.0, 2.6, 2.6, 2.0, 0.0, 0.0)), (.58, row(0.0, 0.0, 0.0, 0.0, 0.8, 1.1, 1.1, 0.8, 0.0, 0.0)),
            (.80, row(0.5, 0.5, 0.4, 0.3, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0)), (.92, row(1.4, 1.4, 1.6, 1.7, 1.0, 1.0, 1.0, 1.0, 0.7, 0.7)), (1,   row(2.8, 2.8, 3.6, 4.0, 2.4, 2.2, 2.2, 2.2, 1.6, 1.6))]
    hi = cf([(0, 1.18), (X(.6), 1.18), (z(-2.3), 1.185), (z(-1.7), 1.205), (z(-1.1), 1.215), (z(-.4), 1.225), (z(.1), 1.23), (L, 1.23)], e); lo = cf([(0, .86), (z(-1.9), .84), (z(-1.1), .76), (z(-.5), .78), (z(.1), .80), (L, .80)], e)
    c1 = crease(hi, [(0, 0), (X(.75), 0), (z(-2.50), 0), (z(-2.32), .30), (z(-1.7), .40), (z(-.9), .46), (z(-.1), .46), (z(.08), .30), (z(.17), 0), (L, 0)], .13, .006); c2 = crease(lo, [(z(-1.42), 0), (z(-1.18), .2), (z(-.85), .50), (z(-.10), .50), (z(.05), .30), (z(.16), 0)], .13, .008)
    bottom = [(0, .835), (X(.6), .835), (z(-2.42), .80), (z(-2.2), .70), (z(-1.95), .52), (z(-1.3), .475), (z(0), .475), (z(.15), .49), (XT(.7), .52), (L, .52)]
    sk = Skin(plan, bottom=bottom, rows=rows, top=top, ra=[(0, .035), (z(-1.8), .045), (z(-.9), .032), (L, .028)], rb=[(0, .05), (z(-1.8), .06), (z(-.9), .032), (L, .028)], feats=[c1, c2])
    roof = crown(centre=[(-1.0, 1.935), (-.76, 2.004), (-.48, 2.044), (-.20, 2.052), (.02, 2.042), (.20, 2.008)], drop=.040, X=.64, p=2.6, feats=[ridge([(-.9, .24), (.3, .24)], [(-1.0, 0), (-.52, 0), (-.36, .10), (-.12, .10), (.02, 0), (.3, 0)], .12, .010)])
    cab = Cab(base=[(0, -1.190), (.36, -1.170), (.65, -1.090), (.808, -.905), (.846, -.62), (.856, -.32), (.852, -.06), (.828, .112), (.65, .164), (.32, .168), (0, .168)], top=[(0, -.690), (.31, -.677), (.56, -.620), (.688, -.485), (.722, -.30), (.730, -.16), (.728, -.06), (.705, .054), (.54, .094), (.27, .097), (0, .097)], body=top, roof=roof, S=.63, bulge=.014, ta=.09, tb=.06)
    return dict(plan=plan, sk=sk, cab=cab, top=top, dome=dome, z=z, X=X, XT=XT, L=L, creases=[c1, c2], guides=[lo, hi])

def lines(s):
    sk, cab, z, X, XT, L = (s[k] for k in ('sk', 'cab', 'z', 'X', 'XT', 'L')); us = np.linspace(-.02, L+.02, 600); cu = lambda *p, n=60: bend([(z(a), b) for a, b in p], n); lift = lambda p: sk.at_top(*F(p).T); ln = s['ln'] = {}
    ln['sill'] = np.stack([us, sk.yb(sk.fold(us))], -1); ln['c0'] = seg((0, 0), (0, 2.6), 80); ln['cL'] = seg((L, 0), (L, 2.6), 80); ln['aFr'], ln['aFf'], p = arch_line(sk, -1.80, .475, ARCH, [0, .16, .20, .20, .16, 0]); s['arch'] = [p]
    uc = np.linspace(0, cab.L, 400); b = cab.base(uc, cab.fo(uc)); bb = b[:, [0, 2]]; bb = np.concatenate([[[-.03, bb[0, 1]]], bb, [[-.03, bb[-1, 1]]]]); belt = ln['belt'] = lift(bb); on = lambda zz: belt[81+np.argmin(np.abs(b[80:300, 2]-zz))]; s['foot'] = bb
    ln['doorF'] = np.concatenate([cu((-1.165, .35), (-1.170, .75), (-1.175, 1.05), (-1.170, 1.24)), bend([(z(-1.170), 1.24), (z(-1.165), 1.31), (z(-1.13), 1.355), (z(-1.05), 1.38), on(-.92), on(-.92)+[.03, .04]])[1:]])
    ln['doorR'] = np.concatenate([cu((-.150, .35), (-.150, .48), (-.062, .62), (-.062, .95), (-.062, 1.24)), bend([(z(-.062), 1.24), (z(-.062), 1.33), on(-.062), on(-.062)+[0, .03]])[1:]])
    ln['faceU'] = bend([(-.02, 1.298), (X(.47), 1.298), (X(.74), 1.290), (z(-2.50), 1.268), (z(-2.36), 1.252)], 90); ln['faceD'] = bend([(-.02, .892), (X(.47), .892), (X(.74), .898), (z(-2.50), .930), (z(-2.36), .960)], 90); ln['faceE'] = cu((-2.515, .86), (-2.445, 1.31)); ln['bcutF'] = seg((X(.84), .70), (X(.84), 1.0), 20)
    t = lift(bend([(.70, -.75), (.782, -.95), (.810, -1.3), (.822, -1.75), (.800, -2.15), (.755, -2.41)])); ln['hoodS'] = np.concatenate([t[:-1], bend([t[-1], t[-1]*2-t[-4], (X(.76), 1.345), (X(.76), 1.24)], 40)]); ln['hoodR'] = bend([(-.02, -1.240), (.27, -1.232), (.53, -1.180), (.73, -1.075), (.86, -.94)])
    sd = lambda *p: [(z(a), b) for a, b in p]; ln['handle'] = rounded(sd((-.300, 1.135), (-.120, 1.140), (-.120, 1.172), (-.300, 1.167)), .013, 5); return ln

def body(c, s):
    sk, cab, z, X, XT, L = (s[k] for k in ('sk', 'cab', 'z', 'X', 'XT', 'L')); ln = lines(s); us = np.unique(np.r_[even(0, z(-2.4), .068), even(z(-2.4), z(-1.2), .086), even(z(-1.2), z(.08), .096), even(z(.08), L, .080)]); fw = flow(sk, us, s['guides']+[lambda u: lerp(s['guides'][1](u), sk.qa(u), .5)], s['creases'], h=.066, over=(.035,), nf=3, tight=(-.7, .7))
    pan = lambda names, st, part, holes=(), **k: c.panel(sk, [Loop(between([(ln[a] if isinstance(a, str) else a, b) for a, b in names]), h=.062)]+list(holes), st, part, *fw, band=.055, **k); ha = flush(c, sk, ln['handle'], 'doorR', GLOSSB)
    pan([('aFr', 'arch'), ('aFf', 'arch'), ('sill', 'sill'), ('bcutF', 'gap'), ('faceD', 'hole'), ('faceE', 'hole'), ('faceU', 'hole'), ('hoodS', 'gap'), ('belt', 'flat'), ('doorF', 'gap'), ('sill', 'sill')], PAINTS, 'shell'); pan([('sill', 'sill'), ('bcutF', 'gap'), ('faceD', 'hole'), ('c0', 'mid')], PAINTS, 'shell')
    pan([('doorF', 'gap'), ('belt', 'gap'), ('doorR', 'gap'), ('sill', 'gap')], PAINTS, 'doorR', ha, back=CLOTH, thick=.055); pan([('doorR', 'gap'), ('belt', 'flat'), ('cL', 'mid'), ('sill', 'sill')], PAINTS, 'shell')
    fw2 = flow(sk, even(0, .98, .064), [s['guides'][1]], [], over=(.05,), nf=2); lid(c, sk, fw2, ln['faceU'], ln['hoodS'], ln['hoodR'], np.linspace(-.02, .98, 80), ln['c0'], 'hood', lines=lines_of(s['dome'], -2.55, -1.10, .10), h=.090)
    f = Field(s['top']); X0 = seg((0, -3), (0, 3), 60); xz = lambda q: sk.P(*q.T)[:, [0, 2]]; c.panel(Off(f, -.004), [Loop(between([(X0, 'mid'), (ln['hoodR'], 'gap'), (xz(ln['hoodS']), 'gap'), (s['foot'][:200], 'flat')]))], SATIN, 'shell', even(0, .8, .08), [-1.21])
    [jamb(c, sk, ln[k], 1.36) for k in ('doorF', 'doorR')]
    t = cab.ctl; q = .556; w0, w1 = t(2.70), t(3.02); uE = t(6.72); cabhouse(c, cab, ws=rounded([(0, -.2), (w0+.012, -.2), (w0-.022, q-.006), (0, q+.004)], [0, 0, .05, 0], closed=False), bl=rounded([(cab.L+.02, .080), (t(7.75), .080), (t(7.80), q-.012), (cab.L+.02, q-.008)], [0, .035, .045, 0], closed=False),
        sides=[rounded([(uE, -.2), (uE-.008, q-.030), (w1+.235, q-.012), (w1+.030, q-.050), (w1-.004, -.2)], [0, .05, .30, .05, 0], closed=False)], h=.104, nq=5)

def chevron(c, S, u, y, w, h, st, part, wide=.016, depth=.014, n=5):
    """One arrow of light: from the upper inner end out to the point and back. u: chart position of the inner ends, w: how far the point stands out, y: middle, h: height."""
    p = rounded([(u, y+h/2), (u+w, y), (u, y-h/2)], [0, .014, 0], n, closed=False); c.bead(S, thin(p, .06, 14), depth, wide, .012, st, part)
def front(c, s):
    sk, z, X, L, ln = s['sk'], s['z'], s['X'], s['L'], s['ln']; D3 = (0, 0, 1); div = seg((X(.575), .86), (X(.575), 1.36), 9); mid = seg((0, .6), (0, 1.6), 9); yU = lambda u: np.interp(u, *ln['faceU'].T); yD = lambda u: np.interp(u, *ln['faceD'].T)
    c.recess(sk, Loop(between([(ln['faceD'], 'hole'), (div, 'hole'), (ln['faceU'], 'hole'), (mid, 'mid')])), .010, .080, GLOSSB, GRILL, 'lights', dirv=D3); lam = Loop(between([(ln['faceD'], 'hole'), (ln['faceE'], 'hole'), (ln['faceU'], 'hole'), (div, 'hole')])); c.recess(sk, lam, .010, .055, GLOSSB, BLACK, 'lights')
    # grille: upright blades behind one thick bar
    xs = np.linspace(.035, .535, 8) if c.hi else (.18, .40)
    for x in xs: v = np.linspace(.02, .98, 3); u = X(x); c.bead(sk, np.stack([0*v+u, lerp(yD(u), yU(u), v)], -1), .070, .020, .055, SATIN, 'lights', dirv=D3, caps=False, flat=True)
    u = np.linspace(-.01, X(.570), 8 if c.hi else 3); c.bead(sk, np.stack([u, 0*u+1.105], -1), .060, .062, .068, Style('#b9bcc0', METAL, .78), 'lights', dirv=D3, caps=False, prof=[(-.031, 0), (-.031, .050), (-.024, .064), (.024, .068), (.031, .056), (.031, 0)] if c.hi else None)
    for k in (0, 1): chevron(c, sk, X(.655)+k*.068, 1.095, .115, .285, LED, 'lights', .017-.003*k)
    if c.hi:
        for x, y in ((.625, 1.095),): P, N = sk.P(X(x)+.026, y), sk.N(X(x)+.026, y); [c.projector(P-F((0, 0, -1))*.036+F((0, k*.040, 0)), F((0, 0, -1)), .024, sq=True, seg=8) for k in (-1, 1)]
        c.panel(Off(sk, -.0015), [lam], LENSS, 'lights', even(X(.55), z(-2.45), .07), [.98, 1.05, 1.12, 1.19], edge=False)
        patch(c, sk, rounded([(z(-2.42), 1.10), (z(-2.33), 1.10), (z(-2.33), 1.120), (z(-2.42), 1.120)], .005, 3), Style('#d9780f', MATTE, .9), 'shell')
    push_bumper(c)
def push_bumper(c):
    """Heavy folded bumper with rubber push pads, tow eyes, work lamps, plate."""
    P = 'bumperF'; B = Style('#1a1b1e', METAL, .50); xs = F([0, .34, .62, .84, .945, .975]); zf = F([-2.900, -2.900, -2.880, -2.790, -2.640, -2.500]); yt = F([.815, .815, .815, .812, .806, .800]); yb = F([.440, .440, .450, .490, .550, .590]); th = F([.17, .17, .17, .15, .11, .08]); xs, zf, yt, yb, th = few(c, xs, zf, yt, yb, th)
    G = np.stack([np.stack([xs, y, zz], -1) for y, zz in ((yb, zf+th), (yb+.006, zf+.070), (lerp(yb, yt, .22), zf+.014), (lerp(yb, yt, .86), zf), (yt, zf+.030), (yt, zf+th))], 1); c.grid(G, B, P, 18, look=lambda p: p*[0, 1, 1]-F((0, .62, -2.6))); c.cap(G[-1], (1, 0, .3), B, P)
    for x in ((.285, .455) if c.hi else (.37,)): c.box((x-.058, .400, -2.955), (x+.058, .900, -2.895), Style('#121213', MATTE, .22), P, .016 if c.hi else 0); c.hi and [c.box((x-.050, y-.012, -2.963), (x+.050, y+.012, -2.952), Style('#0a0a0b', MATTE, .15), P) for y in (.48, .56, .64, .72, .80)]
    c.hi and c.box((.215, .420, -2.905), (.525, .870, -2.885), B, P)
    if c.lo: cube(c, (.70, .66, -2.865), (.25, 0, -1), .05, P); return
    for x, zz in ((.690, -2.862), (.800, -2.812)): cube(c, (x, .660, zz), (.38, 0, -1), .044, P)
    c.box((0, .600, -2.912), (.150, .720, -2.898), BLACK, P); plate(c, (0, .660, -2.913), .30, .085, 'REPO 1', P, -1); shackle(c, (.585, .505, -2.885), P, s=1.0); [bolt(c, (x, y, zz), n, .012, ZINC, P, .007) for x, y, zz, n in ((.17, .78, -2.899, (0, 0, -1)), (.17, .50, -2.892, (0, 0, -1)), (.60, .77, -2.882, (.1, 0, -1)), (.90, .74, -2.715, (.85, 0, -.5)))]

def steelbody(c, s):
    """Deck body with lockers, dual-wheel wings, deck, rub rails, marker lamps, tail board."""
    pl = Plane((BX, 0, 0), (0, 0, 1), (0, 1, 0)); P = PAINTS; H = c.hi; pr = rounded([(1.55+a, .455+b) for a, b in [(-.60, -.10), (-.60, .22), (-.42, .53), (.42, .53), (.60, .22), (.60, -.10)]], [0, .16, .22, .22, .16, 0], 7, closed=False); s['arch'].append(pr)
    y0 = .545; low = pr[pr[:, 1] > y0]; out = np.concatenate([[(Z0, y0)], [(low[0, 0], y0)], low, [(low[-1, 0], y0)], [(2.30, y0), (Z1, .640), (Z1, DECK), (Z0, DECK)]]); doors = [rounded([(Z0+.055, .605), (.900, .605), (.900, 1.105), (Z0+.055, 1.105)], .028, 4), rounded([(2.215, .640), (2.480, .660), (2.480, 1.105), (2.215, 1.105)], .028, 4)]
    flat_panel(c, pl, out, P, 'shell', 'plate', [closed(d, 'gap', h=.08, ang=24) for d in doors] if H else [], h=.082)
    if H:
        for i, d in enumerate(doors):
            a, b = d.min(0), d.max(0); flat_panel(c, pl, d, P, 'shell', 'gap', h=.082); x = BX+.001; zm = b[0]-.075 if i == 0 else a[0]+.075; c.box((x-.004, .84, zm-.032), (x+.006, .92, zm+.032), GLOSSB, 'shell'); c.box((x+.004, .862, zm-.020), (x+.012, .888, zm+.020), CHROME, 'shell')
            for y in (.68, 1.03): zz = a[0] if i == 0 else b[0]; c.box((x-.004, y-.035, zz-.012), (x+.007, y+.035, zz+.012), STEEL, 'shell')
    # reflective tape low on the side, rub rail at deck height, marker lamps
    if H:
        for a, b in ((Z0+.03, .92), (2.20, 2.62)):
            n = max(2, round((b-a)/.15)); e = np.linspace(a, b, n+1)
            for i in range(n): y = .570 if a < 1 else .588; c.cap([(BX+.0012, y-.0+(.0 if a < 1 else max(0, (q-2.30))*.26), q) for q in (e[i], e[i+1])]+[(BX+.0012, y+.030+(.0 if a < 1 else max(0, (q-2.30))*.26), q) for q in (e[i+1], e[i])], (1, 0, 0), Style('#b5120e' if i % 2 == 0 else '#e9ebee', MATTE, .85), 'shell')
    c.sweep([(BX, DECK-.004, zz) for zz in ((Z0, 1.2, 1.9, Z1) if H else (Z0, Z1))], (1, 0, 0), [(-.010, -.018), (.012, -.018), (.018, -.010), (.018, .010), (.010, .018), (-.030, .018)] if H else [(-.01, -.018), (.016, -.018), (.016, .018), (-.03, .018)], ALU, 'shell', ang=50)
    if H: [c.box((BX+.012, DECK-.014, zz-.045), (BX+.026, DECK+.010, zz+.045), Style('#d9780f', MATTE, .9) if zz < 2 else Style('#a5120f', MATTE, .9), 'shell') for zz in (.40, 1.55, 2.52)]
    # decks: side boxes, sunken middle
    PLT = Style('#8b8e93', METAL, .42); xi, ym = .64, 1.020; zz = np.linspace(Z0, Z1, 8 if H else 3); c.grid(np.stack([np.stack([0*zz+a, 0*zz+y, zz], -1) for a, y in ((0, ym), (.32, ym), (xi, ym), (xi, DECK+.012), (.86, DECK+.012), (BX-.012, DECK+.012))], 1), PLT, 'shell', 25, look=(-.2, 1, 0))
    if H:      # tread plate: small raised lozenges
        a = [(x, y, zz + (.05 if (i+j) % 2 else 0), (i+j) % 2) for i, x in enumerate((.692, .752, .812, .872, .932, .992)) for j, zz in enumerate(np.arange(.36, 2.62, .085)) for y in (DECK+.0135,)] ; Q = []
        for x, y, zz_, k in a: d = F((.020, 0, .020 if k else -.020)); e = F((.006, 0, -.006 if k else .006)); p = F((x, y, zz_)); Q.append([p-d, p+e, p+d, p-e])
        Q = F(Q); N = np.broadcast_to(F((0, 1, 0)), (len(Q), 3, 3)); c.tri(np.concatenate([Q[:, :3], Q[:, [0, 2, 3]]]), np.concatenate([N, N]), Style('#c4c7cb', METAL, .62), 'shell')
    c.grid(F([[(a, b, Z0) for b in (y0, .8, DECK)] for a in (0, .5, BX)]), P, 'shell', look=(0, 0, -1)); c.grid(F([[(a, .545, zz_) for zz_ in (Z0, 1.0)] for a in (0, BX-.01)]), BLACK, 'shell', look=(0, -1, 0)); c.grid(F([[(a, .640, zz_) for zz_ in (2.12, Z1)] for a in (0, BX-.01)]), BLACK, 'shell', look=(0, -1, 0))
    well(c, Side(), pr, .575, y0=.545); flare(c, Side(), pr, lambda t: 1.128-.022*np.abs(2*t-1)**3, w=.070, bolts=5, foot=.010)
    # tail: lamps in the corners, board between them
    tp = Plane((0, 0, Z1), (-1, 0, 0), (0, 1, 0)); tl = [(-BX+.004, .640), (-.735, .640), (-.735, DECK), (-BX+.004, DECK)]; lamp = rounded([(-1.012, .700), (-.770, .700), (-.770, 1.120), (-1.012, 1.120)], .020, 4); flat_panel(c, tp, tl, P, 'shell', 'plate', [closed(lamp, 'hole', h=.08, ang=24)] if H else [], h=.09); c.recess(tp, closed(lamp, hole=False), .010, .034, GLOSSB, GLOSSB, 'lights', dirv=(0, 0, -1))

    for k in (0, 1): p = rounded([(.785+k*.075, 1.085), (.870+k*.075, .985), (.785+k*.075, .885)], [0, .012, 0], 5, closed=False); q = np.stack([-p[:, 0], p[:, 1]], -1); c.bead(tp, thin(q, .06, 14), .016, .020-.003*k, .012, REDL, 'lights')
    if H: c.floor(tp, closed(rounded([(-.995, .735), (-.900, .735), (-.900, .815), (-.995, .815)], .008, 3), 'flat', False), .022, Style('#d5d8dc', METAL, .9), 'lights', .1); c.floor(tp, closed(rounded([(-.885, .735), (-.787, .735), (-.787, .815), (-.885, .815)], .008, 3), 'flat', False), .022, AMBERL, 'lights', .1); c.panel(Off(tp, -.0015), [closed(lamp, 'flat', False)], tint(LENSS, '#ff6a60'), 'lights', [-.9], [.9], edge=False)
    # tail board (part trunk): sheet with chevrons in reflecting red and yellow
    T = 'trunk'; w, yb, yt = .728, .650, DECK-.008; tb = Plane((0, 0, Z1+.004), (-1, 0, 0), (0, 1, 0)); L = Loop(between([(seg((.02, yb), (-1, yb), 9), 'plate'), (seg((-w, 0), (-w, 2), 9), 'plate'), (seg((-1, yt), (.02, yt), 9), 'plate'), (seg((0, 2), (0, 0), 9), 'mid')]), h=.10); c.panel(tb, [L], Style('#c9a20e', MATTE, .8), T, even(-w, 0, .09), list(even(yb, yt, .10)), back=STEELB, thick=.016)
    a = lambda x, y: (x, y, Z1+.0052)      # stripes lean outwards and down on both sides
    for i in range(-1, 5):
        x0 = i*.210; q = trim([(x0, yt), (x0+.105, yt), (x0+.105+(yt-yb), yb), (x0+(yt-yb), yb)], 0, yb+.006, w-.006, yt-.006)
        if len(q) > 2: c.cap([a(*v) for v in q], (0, 0, 1), Style('#ab120e', MATTE, .85), T)
    if H: c.box((0, .812, Z1), (.545, .992, Z1+.012), Style('#e6e8ea', MATTE, .75), T); c.bead(Plane((0, 0, Z1+.012), (-1, 0, 0), (0, 1, 0)), rounded([(.0, .824), (-.530, .824), (-.530, .980), (.0, .980)], [0, .012, .012, 0], 3, closed=False), 0, .008, .0012, Style('#ab120e', MATTE, .8), T, flat=True, caps=False); letters(c, 'FINAL NOTICE', (0, .902, Z1+.0135), .092, Style('#101012', MATTE, .5), T, w=.058, gap=.44, t=.26, up=.0); c.box((-.09, 1.112, Z1+.004), (.09, 1.140, Z1+.020), GLOSSB, T, .005, mirror=False)
    c.grid(F([[(a_, b, Z1-.03) for b in (.55, .80, 1.05)] for a_ in (0, .74)]), DARK, 'shell', look=(0, 0, 1))

def crane(c, s):
    """The machine: tower and winch on the deck (shell), boom with rams, cable and hook (extra)."""
    H = c.hi; Y = Style('#ffffff', PAINT2, .88); DK = 1.020; piv = F((0, 1.545, .690)); D = unit(F((0, .845, 1.690))); U = F((0, D[2], -D[1])); at = lambda t, u=0.0, x=0.0: piv+D*t+U*u+F((x, 0, 0)); c.piv['extra'] = [0, 1.545, .690]
    # tower: two plates with a stiffened edge, base plate, pin
    for x in (.150,): slab(c, [(x, DK, .430), (x, DK, 1.120), (x, DK+.10, 1.120), (x, 1.560, .800), (x, 1.640, .720), (x, 1.640, .640), (x, 1.560, .590), (x, DK+.12, .430)], (.022, 0, 0), IRON)
    c.box((0, DK, .40), (.30, DK+.018, 1.16), IRON, 'shell', .004 if H else 0); H and [bolt(c, (x, DK+.018, zz), (0, 1, 0), .014) for x in (.26,) for zz in (.46, .70, .94, 1.10)]
    rod(c, (0, 1.545, .690), (.200, 1.545, .690), .042, STEEL, seg=12 if H else 3, caps=H)
    # winch between the plates: drum full of rope, flanges, gearbox, motor
    yw, zw = 1.235, .640; rope = Style('#6d7176', METAL, .45); c.turn([(.118, .088), (0, .088)], 14 if H else 6, rope, 'shell', (0, yw, zw)); 
    if H:
        c.turn([(.118, .088), (.118, .135), (.132, .135), (.132, 0)], 16, IRON, 'shell', (0, yw, zw), flip=True); c.turn([(.172, .0), (.172, .095), (.270, .095), (.278, .080), (.278, .055), (.360, .055), (.364, 0)], 14, [Style('#26282b', METAL, .5)]*6, 'shell', (0, yw, zw), flip=True)
        for i in range(6): a = np.linspace(0, 2*math.pi, 9); x = -.10+i*.036; c.tube([(x+.036*q/(2*math.pi), yw+.092*math.sin(q), zw+.092*math.cos(q)) for q in a], .013, rope, 'shell', 3, mirror=False)
    E = 'extra'; box = lambda t0, t1, w, h, st, u=0.0, r=.012: c.sweep([at(t0, u), at(lerp(t0, t1, .33), u), at(lerp(t0, t1, .66), u), at(t1, u)] if H else [at(t0, u), at(t1, u)], (1, 0, 0), [(-w/2+r, -h/2), (w/2-r, -h/2), (w/2, -h/2+r), (w/2, h/2-r), (w/2-r, h/2), (-w/2+r, h/2), (-w/2, h/2-r), (-w/2, -h/2+r)] if H else [(-w/2, -h/2), (w/2, -h/2), (w/2, h/2), (-w/2, h/2)], st, E, ups=[U]*4 if H else [U]*2, ang=30, mirror=False)
    box(-.11, 1.330, .180, .215, Y); box(1.315, 1.355, .200, .235, STEELB) if H else None; box(1.34, 1.830, .135, .165, Style('#a9acb0', METAL, .6))
    if H:      # wear pads, stiffener under the boom, lettering band, hoses
        for x in (.091,):
            for i in range(5): t = .30+i*.115; c.cap([at(t, -.080, x+.0006), at(t+.055, -.080, x+.0006), at(t+.055+.085, .080, x+.0006), at(t+.085, .080, x+.0006)], (1, 0, 0), Style('#101113', MATTE, .5), E)
            slab(c, [at(.62, -.1075, .05), at(.98, -.1075, .05), at(.90, -.185, .05), at(.74, -.185, .05)], (.022, 0, 0), IRON, E); pipe(c, [at(-.05, .02, .098), at(.55, .055, .102), at(1.20, .055, .102), at(1.30, .02, .098)], .010, BLACK, E, 5)
        c.tube([at(1.10, .085, -.094), at(1.10, .085, .094)], .012, ZINC, E, 6, mirror=False, caps=True)
    # head: cheeks, two sheaves
    hd = at(1.835, .010); slab(c, [at(1.70, -.085, .070), at(1.86, -.075, .070), at(1.93, .0, .070), at(1.92, .085, .070), at(1.84, .120, .070), at(1.70, .085, .070)], (.016, 0, 0), IRON, E); c.tube([hd-F((.10, 0, 0)), hd+F((.10, 0, 0))], .026, STEEL, E, 10 if H else 3, mirror=False, caps=True)
    for x in ((.034,) if H else (0,)): c.turn([(x-.022, .085), (x-.008, .068), (x+.008, .068), (x+.022, .085), (x+.022, 0)][::1], 18 if H else 6, STEEL, E, hd, flip=True, ang=20); c.turn([(x-.022, .085), (x-.022, 0)], 18 if H else 6, STEEL, E, hd)
    # rams: barrel, polished rod, eyes, on both sides
    for x in (.215,):
        a, b = F((x, DK+.10, 1.170)), at(.860, -.160, x); d = b-a; q = lambda t: a+d*t; rod(c, q(0), q(.58), .050, STEELB, E, 12 if H else 5, caps=True); rod(c, q(.55), q(1), .026, CHROME, E, 9 if H else 4)
        if H: c.tube([q(.545), q(.60)], .057, IRON, E, 12, caps=True); [c.tube([p-F((.04, 0, 0)), p+F((.04, 0, 0))], .042, IRON, E, 10, caps=True) for p in (q(0), q(1))]; pipe(c, [q(.06)+F((.05, 0, .02)), q(.3)+F((.062, .01, .03)), q(.52)+F((.05, 0, .02))], .009, BLACK, E, 5)
        H and c.box((x-.045, DK, 1.10), (x+.045, DK+.115, 1.125), IRON); H and c.box((x-.045, DK, 1.215), (x+.045, DK+.115, 1.240), IRON)
    H and c.tube([at(.860, -.160, 0), at(.860, -.160, .215)], .022, STEEL, E, 8)
    # cable: drum -> along the boom -> over the sheave -> hook block
    zh = float(hd[2])+.080; yh = 1.690; ca = Style('#8b8f94', METAL, .6); top_ = [at(.02, .150, .034), at(1.75, .118, .034)]; a = np.linspace(math.atan2(-D[1], D[2])*-1+math.pi/2, 0, 5 if H else 2); arc_ = [hd+F((.034, .080*math.sin(q), .080*math.cos(q))) for q in a]; c.tube([F((.034, yw+.09, zw+.02))]+top_+arc_+[F((.034, yh+.11, zh+.0))], .0085, ca, E, 5 if H else 3)
    c.box((-.055, yh+.02, zh-.050), (.055, yh+.150, zh+.050), Y, E, .018, mirror=False); H and c.turn([(.056, .036), (.064, .034), (.064, 0)], 12, STEEL, E, (0, yh+.085, zh), flip=True); H and c.tube([(0, yh+.03, zh), (0, yh-.035, zh)], .022, STEEL, E, 9, mirror=False)
    hk = [(0, yh-.03, 0), (0, yh-.085, .002), (0, yh-.125, .035), (0, yh-.175, .062), (0, yh-.235, .055), (0, yh-.275, .010), (0, yh-.270, -.045), (0, yh-.225, -.078), (0, yh-.175, -.075)]; r = [.018, .019, .023, .029, .033, .033, .027, .019, .008]; k = slice(None) if H else slice(0, None, 2); c.tube([F(p)+F((0, 0, zh)) for p in hk[k]], r[k], Style('#c08a12', MATTE, .75), E, 9 if H else 3, mirror=False)
    H and c.tube([(0, yh-.105, zh+.020), (0, yh-.160, zh-.062)], .006, ZINC, E, 5, mirror=False)
    # controls, chains, cones, lamps on the headache rack
    P2 = [(.74, DECK+.01, .345), (.74, 2.020, .345), (0, 2.020, .345)]; pipe(c, P2, .030, STEELB, 'shell', 9, bendr=.12)
    if H:
        rod(c, (0, 1.62, .345), (.74, 1.62, .345), .022, STEELB, seg=7); cube(c, (.54, 1.930, .385), (0, -.35, 1), .055, 'shell', Style('#f2f4f8', HEAD, .8, .35)); c.box((.53, 1.96, .345), (.55, 2.01, .385), STEELB)
        c.box((.665, DECK+.012, .420), (1.000, DECK+.215, .760), Style('#9a9da2', METAL, .55), 'shell', .012); c.box((.672, DECK+.165, .413), (.993, DECK+.171, .767), BLACK); c.box((.80, DECK+.135, .757), (.865, DECK+.190, .772), CHROME, 'shell', .003)
        for i in range(5): c.tube([(-.50+i*.030, DK+.155, 1.36), (-.50+i*.030, DK+.245, 1.375)], .010, BLACK, 'shell', 5, mirror=False); c.tube([(-.50+i*.030, DK+.240, 1.374), (-.50+i*.030, DK+.275, 1.379)], .014, RED if i % 2 else Style('#d9dbde', MATTE, .5), 'shell', 6, mirror=False, caps=True)
        c.box((-.53, DK, 1.30), (-.35, DK+.17, 1.42), STEELB, 'shell', mirror=False)
        for k in range(3): O = Style('#d8480f', MATTE, .4); y = DK+k*.055; c.turn([(y+.012, .128), (y+.03, .105), (y+.16, .070)] if k < 2 else [(y+.012, .128), (y+.03, .105), (y+.20, .066), (y+.30, .045), (y+.42, .022), (y+.42, 0)], 14, O if k < 2 else [O, O, Style('#eceef0', MATTE, .7), O, O], 'shell', (.46, 0, 2.20), 'y', mirror=False, ang=40, flip=True); c.box((.32, y, 2.06), (.60, y+.014, 2.34), O, 'shell', .0, mirror=False)

def lift(c):
    """Wheel lift (part bumperR): tail beam with steps, stinger, cross bar with two folded claws."""
    P = 'bumperR'; H = c.hi; B = Style('#1a1b1e', METAL, .48); Y = Style('#ffffff', PAINT2, .88); xs = F([0, .50, .92, 1.03]); zf = F([2.775, 2.775, 2.765, 2.720]); xs, zf = few(c, xs, zf); G = np.stack([np.stack([xs, 0*xs+y, zf+d], -1) for y, d in ((.515, -.10), (.520, -.012), (.535, 0), (.612, 0), (.630, -.016), (.630, -.10))], 1); c.grid(G, B, P, 20, look=lambda p: p*[0, 1, 1]-F((0, .57, 2.70))); c.cap(G[-1], (1, 0, 0), B, P)
    c.box((-.075, .385, 2.20), (.075, .500, 2.830), Y, P, .012 if H else 0, mirror=False); c.box((0, .392, 2.815), (.760, .482, 2.905), Y, P, .012 if H else 0)
    if not H: c.box((.60, .48, 2.83), (.70, .60, 2.96), IRON, P); return
    c.box((-.105, .370, 2.780), (.105, .515, 2.930), IRON, P, mirror=False); [c.turn([(.515, .030), (.530, .030), (.530, 0)], 12, STEEL, P, (0, 0, 2.855), 'y', flip=True, mirror=False)]
    c.box((.560, .378, 2.800), (.660, .496, 2.920), IRON, P); c.box((.575, .490, 2.830), (.645, .860, 2.895), Y, P, .010); c.box((.545, .800, 2.835), (.675, .872, 2.975), IRON, P, .010); c.box((.575, .600, 2.890), (.645, .640, 2.965), IRON, P); c.tube([(.61, .52, 2.80), (.61, .52, 2.935)], .016, CHROME, P, 8, caps=True)
    plate(c, (-.80, .574, 2.7745), .30, .072, 'REPO 1', P); 
    for x in (.40, .33): c.cap([(x+.028*math.cos(a), .574+.018*math.sin(a), 2.7762) for a in np.linspace(0, 2*math.pi, 10, endpoint=False)], (0, 0, 1), Style('#a5120f', MATTE, .9), P)
    c.box((.86, .630, 2.68), (1.02, .637, 2.76), ZINC, P)
    rod(c, (.18, .575, 2.62), (.18, .455, 2.30), .030, STEELB, P, 9); rod(c, (.18, .50, 2.42), (.18, .425, 2.22), .018, CHROME, P, 7)

ALUW = Style('#c2c5c9', METAL, .80)
def wheels(c):
    """Forged truck wheels with eight round hand holes: bowl outwards in front, deep inwards at the back, twin tyres there."""
    holes = lambda r, d: [circle(d, 12, .1, (r*math.cos(a), r*math.sin(a))) for a in 2*math.pi*np.arange(8)/8]; R = .262; H = c.hi; w = .270
    O, pn = set_piv(c, True); h = w/2; tyre(c, O, R, c.r, w, pn, 34, 'road', 0, .0); fp = [(0, .010), (.055, .010), (.090, .018), (.110, .040), (.165, .046), (.205, .040), (.235, .024), (.262, .010)]; rim(c, O, pn, R, h, holes(.175, .025), fp, ALUW, ringst=ALUW, lock=0, seg=34, hub=.072, hubst=ALUW, out=.004, lugn=8, xr=h*.86, capst=CHROME, rings=(.088, .118, .142, .212), kind='lip'); brake(c, O, -.02, .205, True, pn, '#2a2c30')
    O, pn = set_piv(c, False); w2 = .235; o = .1275
    tyre(c, O, R, c.r2, w2, pn, 34 if H else 12, 'road', 0, .0, x0=o)
    if H: tyre(c, O, R, c.r2, w2, pn, 24, 'inner', 0, .0, x0=-o)
    else: c.turn([(-o+.10, c.r2), (-o-.10, c.r2), (-o-.10, .10)], 9, [TREAD, WALL], pn, O)
    O2 = O+F((o, 0, 0)); fp = [(0, .100), (.060, .100), (.100, .108), (.120, .118), (.170, .110), (.205, .080), (.232, .036), (.262, .010)]; rim(c, O2, pn, R, w2/2, holes(.164, .024), fp, ALUW, ringst=ALUW, lock=0, seg=34, hub=.066, hubst=ALUW, out=.004, lugn=8, xr=w2/2*.88, capst=CHROME, rings=(.086, .120, .205), kind='lip')

def running(c, s):
    """Wheel house and flare in front, frame, axles, leaf springs, shafts, tanks, steps, mud flaps."""
    sk, z = s['sk'], s['z']; H = c.hi; p = s['arch'][0]; well(c, sk, p, .52, y0=.48); flare(c, sk, p, lambda t: 1.022-.028*np.abs(2*t-1)**3, w=.075, bolts=5, y1=1.17)
    rail(c, [(.40, .66, -2.62), (.40, .66, -2.2), (.43, .58, -1.35), (.43, .58, .30), (.43, .66, 1.0), (.43, .66, 2.1), (.43, .60, 2.68)], .070, .15); c.grid(F([[(a, .49, zz) for zz in (-1.26, -.55, .20)] for a in (0, .87)]), BLACK, 'shell', look=(0, -1, 0)); c.grid(F([[(a, .655, zz) for zz in (-2.66, -1.95, -1.22)] for a in (0, .54)]), BLACK, 'shell', look=(0, -1, 0)); c.grid(F([[(a, y, -2.64) for y in (.66, .83)] for a in (0, .84)]), BLACK, 'shell', look=(0, 0, -1)); c.grid(F([[(a, .70, zz) for zz in (.95, 1.6, 2.2)] for a in (0, .60)]), BLACK, 'shell', look=(0, -1, 0))
    c.box((.80, .415, -1.14), (1.005, .445, .10), IRON, 'shell', .010 if H else 0)      # step board
    if H: c.box((.83, .445, -1.10), (.985, .449, .06), Style('#8b8e93', METAL, .42)); [slab(c, [(.60, .52, a), (.84, .43, a), (.84, .415, a), (.60, .49, a)], (0, 0, .03), STEELB) for a in (-.95, -.10)]
    slab(c, [(.655, .20, 2.130), (1.100, .20, 2.130), (1.100, .66, 2.130), (.655, .66, 2.130)], (0, 0, .010), Style('#121213', MATTE, .2)); H and c.box((.655, .205, 2.139), (1.100, .240, 2.143), STEEL)
    ps = [(.86, .62, .275), (.90, DECK+.02, .275), (.90, 2.190, .275), (.925, 2.285, .330)]; pipe(c, ps, .042, STEEL, 'shell', 11, bendr=.10)
    if H:
        c.turn([(1.36, .058), (1.98, .058)], 14, Style('#26282b', METAL, .5), 'shell', (.90, 0, .275), 'y', flip=True); 
        for i in range(7): y = 1.42+i*.085; c.tube([(.90+.0595*math.sin(a), y, .275+.0595*math.cos(a)) for a in np.linspace(-.6, 2.2, 7)], .0075, BLACK, 'shell', 4)
        q, d = F(ps[-1]), unit(F(ps[-1])-F(ps[-2])); x = F((1., 0, 0)); u = unit(np.cross(d, x)); x = np.cross(u, d); c.cap([q+(x*math.cos(a)+u*math.sin(a))*.038+d*.0015 for a in np.linspace(0, 2*math.pi, 11, endpoint=False)], d, BLACK, 'shell')
    for a in (c.zF, c.zR): rod(c, (0, .46, a), (.66, .46, a), .055, IRON, seg=9 if H else 4); H and c.turn([(a-.19, 0), (a-.18, .06), (a-.10, .10), (a-.05, .165), (a+.07, .165), (a+.13, .09), (a+.14, 0)], 14, IRON, 'shell', (0, .46, 0), 'z', mirror=False, ang=50, flip=True)
    if not H: return
    for a, l in ((c.zF, .50), (c.zR, .62)):
        t = np.linspace(-1, 1, 7)
        for i, k in enumerate((1, .74, .48)): q = np.stack([0*t+.52, .56-i*.016+.075*(t*k)**2, a+t*k*l], -1); c.sweep(q, (1, 0, 0), [(-.035, -.006), (.035, -.006), (.035, .006), (-.035, .006)], STEELB, 'shell')
        damper(c, (.50, .47, a+.12), (.45, .88, a+.30), .032, SATIN)
    c.tube([(0, .52, -.25), (0, .48, 1.36)], .042, STEEL, 'shell', 9, mirror=False); c.box((-.16, .42, -.75), (.16, .60, -.20), IRON, 'shell', .04, mirror=False)

def beacon(c):
    """Amber LED bar on the roof."""
    P = 'spoiler'; c.piv[P] = [0, 2.055, -.32]; y, zz = 2.128, -.32; w = .640; H = c.hi; A = Style('#ff8a12', GLOW, .75, .55); c.box((0, y-.050, zz-.045), (w-.03, y-.030, zz+.045), SATIN, P); [c.box((x-.03, 2.030, zz-.05), (x+.03, y-.045, zz+.05), SATIN, P) for x in (.46,)]
    q = rounded([(-.135, -.030), (.135, -.030), (.135, .012), (.100, .036), (-.100, .036), (-.135, .012)], [.010, .010, .02, .02, .02, .02], 2) if H else F([(-.135, -.030), (.135, -.030), (.10, .034), (-.10, .034)]); xs = F([0, .30, .52, w-.03, w]); dz = F([0, .0, .010, .030, .055]); xs, dz = (xs, dz) if H else (xs[[0, 4]], dz[[0, 4]])
    G = np.stack([np.stack([0*q[:, 0]+x, y+q[:, 1]*(1 if x < w else .72), zz+d+q[:, 0]*(1 if x < w else .62)], -1) for x, d in zip(xs, dz)]); c.grid(G, Style('#101114', MATTE, .9), P, 40, wv=True); c.cap(G[-1], (1, 0, 0), Style('#101114', MATTE, .9), P)
    for sg in (-1, 1):      # modules of LEDs along both long sides
        e = [(.020, .115), (.135, .230), (.250, .345), (.365, .460), (.480, .575)]
        for i, (a, b) in enumerate(e if H else [(.02, .575)]): st = A if i != 0 or not H else Style('#eef4ff', GLOW, .8, .35); m = lambda x: zz+np.interp(x, xs, dz)+sg*.1362; c.cap([(a, y-.020, m(a)), (b, y-.020, m(b)), (b, y+.008, m(b)), (a, y+.008, m(a))], (0, 0, sg), st, P)

def fittings(c, s):
    sk, cab, z, top = s['sk'], s['cab'], s['z'], s['top']; truck_mirror(c, (1.060, 1.590, -.870), (.795, 1.530, -.905), w=.165, h=.285, deep=.105, top=SATIN, piv=(.85, 1.40, -.94), arms=2)
    c.piv.update(doorR=[.935, .88, -1.17], doorL=[-.935, .88, -1.17], bumperF=[-.94, .66, -2.42], bumperR=[-.92, .56, 2.52], hood=[0, 1.45, -1.19], trunk=[0, 1.15, 2.665], lights=[0, 1.09, -2.70]); c.meta.update(lamps=[[-.72, 1.09, -2.70], [.72, 1.09, -2.70]], tails=[[-.89, .98, 2.69], [.89, .98, 2.69]], exhaust=[[-.925, 2.29, .34], [.925, 2.29, .34]])
    if c.lo: c.grid(F([[(a, 1.36, -1.10), (a, 1.30, -.6), (a, 1.12, -.1), (a, 1.34, .13)] for a in (0, .80)]), CLOTH, 'shell', look=(0, 1, 0)); driver(c, (-.40, 1.10, -.36), (-.40, 1.36, -.72), lean=12); return
    u = np.linspace(cab.ctl(2.95), cab.ctl(6.8), 18); b = cab.base(u, cab.fo(u)-.003); c.bead(sk, sk.at_top(b[:, 0], b[:, 2]), .004, .013, .009, SEAL, 'shell', flat=True)
    for u0, u1 in ((-.10, .62), (-.72, -.06)): t = np.linspace(0, 1, 7); c.bead(cab, np.stack([lerp(u0, u1, t), .030+.022*t+.012*np.sin(t*3)], -1), 0, .009, .010, PLASTIC, 'shell', mirror=False)
    bay(c, top, -2.50, -1.16, .64, .66); beam(c, .72, -2.60, .62)
    cabin(c, glass=cab.base(np.linspace(0, cab.ctl(2.72), 12)), x=.40, floor=.78, cowl=(-1.02, 1.385), w=.80, dash=.30, seat_z=-.64, rear=False, back=.115, shelf=(.158, 1.37), seat_h=.86); driver(c, (-.40, 1.065, -.39), (-.40, 1.310, -.56), lean=12, floor=.79, suit='#1d2127', helmet='#e9eaec', accent='#ff7a1a'); c.grid(F([[(a, .54, .158), (a, 1.37, .158)] for a in (0, .86)]), CLOTH, 'shell', look=(0, 0, -1))

def towtruck(lo=False):
    s = shape(); c = Truck('towtruck_lo' if lo else 'towtruck', lo, r=.46, r2=.46, track=1.76, zF=-1.80, zR=1.55); body(c, s); front(c, s); steelbody(c, s); crane(c, s); lift(c); running(c, s); wheels(c); beacon(c); fittings(c, s); c.even = [('trunk', .60, 1.20)]; return c
if __name__ == '__main__': run(towtruck, 'towtruck')
