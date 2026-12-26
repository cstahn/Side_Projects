"""HIGH CHAIR, the monster truck, built with kit_b and car_trucks_common.
  /opt/bvenv/bin/python tools/blender/car_highchair.py out.bin [--ao0] [--facing] [--count] [--nolo]
Its own signs: lamps like the rungs of a ladder (three short bars, one above the other, each longer than the one below), a show-truck body cut open round 1.7 m tyres,
a tubular frame in the second paint, four-link axles, two dampers at every wheel, a loudspeaker box and two flags in the bed."""
from car_trucks_common import *
RW = .055; ARCH = (-1.55, .985, .985)

def shape():
    plan = Plan([(0, -2.305), (.30, -2.300), (.55, -2.262), (.725, -2.15), (.805, -1.92), (.838, -1.60), (.835, -1.25), (.812, -.92), (.798, -.55), (.795, -.05), (.802, .45), (.822, .90), (.842, 1.25), (.845, 1.60), (.828, 1.92), (.795, 2.12), (.69, 2.225), (.40, 2.240), (0, 2.242)])
    z = lambda v: float(plan.at_z(v)); X = lambda x: plan.at_x(x); XT = lambda x: plan.at_x(x, True); L = plan.L; e = (0, L)
    dome = ridge([(-2.3, .20), (-1.8, .27), (-1.2, .35), (-.8, .38), (-.5, .40)], [(-2.5, 0), (-2.28, 0), (-2.10, .22), (-1.7, .42), (-1.1, .36), (-.75, .12), (-.64, 0), (-.5, 0)], .20, .014)
    top = crown(centre=[(-2.45, 2.062), (-2.28, 2.092), (-2.05, 2.140), (-1.7, 2.190), (-1.3, 2.222), (-.8, 2.240), (-.3, 2.228), (.1, 2.205), (.5, 2.186), (1.0, 2.184), (1.6, 2.196), (2.4, 2.214)], drop=[(-2.45, .040), (-2.0, .036), (-1.5, .040), (-.9, .052), (-.4, .052), (.1, .034), (.6, .012), (2.4, .010)],
                X=[(-2.4, .68), (-1.9, .76), (-1.4, .78), (-.5, .76), (.5, .76), (1.5, .79), (2.3, .77)], p=[(-2.4, 2.8), (-1.9, 3.6), (-1.1, 4.6), (0, 6.0), (2.4, 6.0)], feats=[dome])
    st = [0, X(.55), z(-1.95), z(-1.55), z(-.85), z(-.30), z(.35), z(.90), z(1.55), z(1.95), XT(.60), L]; row = lambda *v: list(zip(st, [a/100 for a in v]))
    #            nose .55  -1.95 -1.55 -.85 -.3   .35  .9   1.55 1.95 .6   tail
    rows = [(0,   row(7.0, 6.0, 3.0, 2.0, 7.0, 8.0, 8.0, 7.0, 2.0, 3.0, 5.0, 5.0)),
            (.14, row(3.0, 2.5, 1.0, 0.8, 3.6, 4.2, 4.2, 3.6, 0.8, 1.0, 2.0, 2.0)),
            (.36, row(0.4, 0.3, 0.0, 0.0, 2.6, 3.6, 3.4, 2.4, 0.0, 0.0, 0.2, 0.2)),
            (.60, row(0.0, 0.0, 0.0, 0.0, 0.8, 1.2, 1.1, 0.7, 0.0, 0.0, 0.0, 0.0)),
            (.80, row(0.8, 0.6, 0.3, 0.2, 0.0, 0.0, 0.0, 0.0, 0.2, 0.3, 0.6, 0.6)),
            (.92, row(2.0, 1.9, 1.7, 1.7, 1.1, 1.1, 1.1, 1.3, 1.8, 1.7, 1.3, 1.3)),
            (1,   row(3.6, 3.6, 4.0, 4.4, 2.6, 2.4, 2.4, 2.8, 4.4, 4.0, 2.4, 2.4))]
    hi = cf([(0, 1.955), (X(.5), 1.955), (z(-1.9), 1.985), (z(-1.4), 2.010), (z(-.8), 2.022), (z(0), 2.040), (z(.8), 2.062), (z(1.5), 2.085), (z(2.0), 2.095), (L, 2.095)], e); lo = cf([(0, 1.80), (z(-1.6), 1.72), (z(-.85), 1.665), (z(0), 1.705), (z(.8), 1.790), (z(1.6), 1.82), (L, 1.84)], e)
    c1 = crease(hi, [(0, 0), (X(.7), 0), (z(-2.05), .10), (z(-1.85), .36), (z(-1.3), .44), (z(-.6), .50), (z(.4), .50), (z(1.4), .44), (z(1.9), .34), (z(2.05), .10), (z(2.15), 0), (L, 0)], .12, .006); c2 = crease(lo, [(z(-1.0), 0), (z(-.72), .30), (z(-.40), .55), (z(.30), .55), (z(.68), .32), (z(.95), 0)], .12, .008)
    bottom = [(0, 1.755), (X(.5), 1.750), (z(-2.10), 1.735), (z(-1.9), 1.70), (z(-1.5), 1.58), (z(-1.0), 1.475), (z(-.6), 1.460), (z(.6), 1.470), (z(1.0), 1.49), (z(1.5), 1.60), (z(1.9), 1.72), (z(2.08), 1.755), (XT(.6), 1.765), (L, 1.765)]
    sk = Skin(plan, bottom=bottom, rows=rows, top=top, ra=[(0, .035), (z(-1.6), .042), (z(-.7), .030), (z(.4), .026), (L, .026)], rb=[(0, .045), (z(-1.6), .055), (z(-.7), .030), (z(.4), .026), (L, .026)], feats=[c1, c2])
    roof = crown(centre=[(-.55, 2.650), (-.33, 2.716), (-.08, 2.756), (.15, 2.762), (.34, 2.750), (.52, 2.712)], drop=.038, X=.56, p=2.6)
    cab = Cab(base=[(0, -.790), (.30, -.772), (.55, -.700), (.692, -.530), (.728, -.28), (.738, .02), (.735, .24), (.712, .400), (.56, .448), (.28, .452), (0, .452)], top=[(0, -.255), (.26, -.243), (.47, -.190), (.580, -.075), (.608, .06), (.616, .17), (.613, .25), (.592, .345), (.45, .382), (.23, .385), (0, .385)], body=top, roof=roof, S=.545, bulge=.013, ta=.09, tb=.055)
    return dict(plan=plan, sk=sk, cab=cab, top=top, dome=dome, z=z, X=X, XT=XT, L=L, creases=[c1, c2], guides=[lo, hi])

def lines(s):
    sk, cab, z, X, XT, L = (s[k] for k in ('sk', 'cab', 'z', 'X', 'XT', 'L')); us = np.linspace(-.02, L+.02, 700); cu = lambda *p, n=60: bend([(z(a), b) for a, b in p], n); lift = lambda p: sk.at_top(*F(p).T); ln = s['ln'] = {}
    ln['sill'] = np.stack([us, sk.yb(sk.fold(us))], -1); ln['c0'] = seg((0, 1.4), (0, 3), 80); ln['cL'] = seg((L, 1.4), (L, 3), 80); s['arch'] = []; R = ARCH[2]
    for n, k in (('aF', -1), ('aR', 1)): a = np.radians(np.linspace(24, 135, 60)); ln[n+'r'], ln[n+'f'], p = arch_line(sk, k*1.55, ARCH[1], np.stack([R*np.cos(a), R*np.sin(a)], -1)*[1, 1] if k < 0 else np.stack([-R*np.cos(a), R*np.sin(a)], -1)[::-1], 0); s['arch'].append(p)
    uc = np.linspace(0, cab.L, 400); b = cab.base(uc, cab.fo(uc)); bb = b[:, [0, 2]]; bb = np.concatenate([[[-.03, bb[0, 1]]], bb, [[-.03, bb[-1, 1]]]]); belt = ln['belt'] = lift(bb); on = lambda zz: belt[81+np.argmin(np.abs(b[80:300, 2]-zz))]; s['foot'] = bb
    up = lambda zz, x0=-.04: np.concatenate([cu((zz, 1.35), (zz, 1.85)), sk.at_top(*seg((.765, zz), (x0, zz), 50).T)])
    ln['doorF'] = np.concatenate([cu((-.660, 1.35), (-.680, 1.70), (-.690, 1.95), (-.685, 2.05)), bend([(z(-.685), 2.05), (z(-.68), 2.10), (z(-.655), 2.14), (z(-.60), 2.165), on(-.52), on(-.52)+[.03, .04]])[1:]])
    ln['doorR'] = np.concatenate([cu((.145, 1.35), (.150, 1.50), (.235, 1.62), (.235, 1.85), (.235, 2.05)), bend([(z(.235), 2.05), (z(.235), 2.13), on(.235), on(.235)+[0, .03]])[1:]])
    ln['gapA'], ln['gapB'] = up(.476), up(.496); ln['rail'] = np.stack([us, sk.qb(us)+RW], -1); ln['x0'] = sk.at_top(np.zeros(20), np.linspace(.36, .66, 20)); ln['tgS'] = np.concatenate([seg((XT(.600), 1.4), (XT(.600), 2.05), 20), seg((XT(.600), 2.05), (XT(.600), 2.45), 20)[1:]]); ln['tgB'] = seg((z(1.5), 1.795), (L+.02, 1.795), 100)
    ln['faceU'] = bend([(-.02, 2.050), (X(.42), 2.050), (X(.62), 2.046), (z(-2.02), 2.040), (z(-1.88), 2.040)], 90); ln['faceD'] = bend([(-.02, 1.918), (X(.30), 1.918), (X(.44), 1.868), (z(-2.08), 1.882), (z(-1.88), 1.930)], 90); ln['faceE'] = cu((-2.055, 1.86), (-1.990, 2.07))
    t = lift(bend([(.58, -.38), (.655, -.56), (.685, -.9), (.692, -1.3), (.670, -1.7), (.620, -2.0)])); ln['hoodS'] = np.concatenate([t[:-1], bend([t[-1], t[-1]*2-t[-4], (X(.60), 2.09), (X(.60), 2.00)], 40)]); ln['bcutF'] = seg((X(.655), 1.6), (X(.655), 1.95), 20); ln['hoodR'] = bend([(-.02, -.838), (.22, -.832), (.44, -.788), (.62, -.690), (.72, -.58)])
    ln['mouth'] = rounded([(-.05, 1.880), (X(.27), 1.880), (X(.37), 1.795), (-.05, 1.795)], [0, .018, .018, 0], closed=False)
    ln['tail'] = rounded([(XT(.640), 1.842), (z(2.04), 1.842), (z(2.06), 2.115), (XT(.640), 2.115)], [.014, .025, .025, .014], 5); sd = lambda *p: [(z(a), b) for a, b in p]; ln['handle'] = rounded(sd((.030, 1.962), (.190, 1.970), (.190, 1.998), (.030, 1.990)), .012, 5); ln['flap'] = rounded(sd((.62, 1.900), (.74, 1.915), (.74, 2.020), (.62, 2.010)), .020, 5); return ln

def body(c, s):
    sk, cab, z, X, XT, L = (s[k] for k in ('sk', 'cab', 'z', 'X', 'XT', 'L')); ln = lines(s); us = np.unique(np.r_[even(0, z(-2.0), .062), even(z(-2.0), z(-.72), .078), even(z(-.72), z(.49), .088), even(z(.49), z(2.0), .082), even(z(2.0), L, .068)]); fw = flow(sk, us, s['guides']+[lambda u: lerp(s['guides'][1](u), sk.qa(u), .5)], s['creases'], h=.058, over=(.035,), nf=3, tight=(-.7, .7))
    pan = lambda names, st, part, holes=(), **k: c.panel(sk, [Loop(between([(ln[a] if isinstance(a, str) else a, b) for a, b in names]), h=.058)]+list(holes), st, part, *fw, band=.050, **k); tl = [closed(ln['tail'])] if c.hi else []; ha, ff = flush(c, sk, ln['handle'], 'doorR', GLOSSB), flush(c, sk, ln['flap'], 'shell')
    pan([('aFr', 'arch'), ('aFf', 'arch'), ('sill', 'sill'), ('bcutF', 'gap'), ('faceD', 'hole'), ('faceE', 'hole'), ('faceU', 'hole'), ('hoodS', 'gap'), ('belt', 'flat'), ('doorF', 'gap'), ('sill', 'sill')], PAINTS, 'shell')
    pan([('sill', 'sill'), ('bcutF', 'gap'), ('faceD', 'hole'), (seg((0, 1.95), (0, 1.84), 5), 'mid'), ('mouth', 'hole'), (seg((0, 1.83), (0, 1.6), 5), 'mid')], PAINTS, 'shell')
    pan([('doorF', 'gap'), ('belt', 'gap'), ('doorR', 'gap'), ('sill', 'gap')], PAINTS, 'doorR', ha, back=CLOTH, thick=.050); pan([('doorR', 'gap'), ('belt', 'flat'), ('x0', 'mid'), ('gapA', 'gap'), ('sill', 'sill')], PAINTS, 'shell')
    pan([('gapB', 'gap'), ('rail', 'hole'), ('tgS', 'gap'), ('sill', 'sill'), ('aRr', 'arch'), ('aRf', 'arch'), ('sill', 'sill')], PAINTS, 'shell', tl+ff); pan([('tgS', 'gap'), ('rail', 'hole'), ('cL', 'mid'), ('tgB', 'gap')], PAINTS, 'trunk'); pan([('tgS', 'flat'), ('tgB', 'flat'), ('cL', 'mid'), ('sill', 'sill')], SATIN, 'shell')
    if c.hi: g = Off(sk, -.032); u = [z(.465), z(.507)]; y = np.linspace(1.49, 2.16, 5); c.grid(np.stack([g.P(F(u), 0*F(u)+q) for q in y]), BLACK, 'shell', look=(1, 0, 0)); c.grid(F([[(a, float(s['top'](a, q))-.028, q) for q in (.464, .508)] for a in np.linspace(0, .775, 5)]), BLACK, 'shell', look=(0, 1, 0)); [jamb(c, sk, ln[k], 2.14) for k in ('doorF', 'doorR')]
    fw2 = flow(sk, even(0, .85, .060), [s['guides'][1]], [], over=(.05,), nf=2); lid(c, sk, fw2, ln['faceU'], ln['hoodS'], ln['hoodR'], np.linspace(-.02, .85, 80), ln['c0'], 'hood', lines=lines_of(s['dome'], -2.15, -.72, .09), h=.082)
    f = Field(s['top']); X0 = seg((0, -3), (0, 3), 60); xz = lambda q: sk.P(*q.T)[:, [0, 2]]; c.panel(Off(f, -.004), [Loop(between([(X0, 'mid'), (ln['hoodR'], 'gap'), (xz(ln['hoodS']), 'gap'), (s['foot'][:200], 'flat')]))], SATIN, 'shell', even(0, .7, .08), [-.80])
    t = cab.ctl; q = .478; w0, w1 = t(2.70), t(3.02); uB, uE = t(5.62), t(6.70); cabhouse(c, cab, ws=rounded([(0, -.2), (w0+.012, -.2), (w0-.020, q-.006), (0, q+.004)], [0, 0, .045, 0], closed=False), bl=rounded([(cab.L+.02, .070), (t(7.75), .070), (t(7.80), q-.012), (cab.L+.02, q-.008)], [0, .030, .040, 0], closed=False),
        sides=[rounded([(uE, -.2), (uE-.008, q-.030), (w1+.205, q-.012), (w1+.028, q-.045), (w1-.004, -.2)], [0, .045, .26, .045, 0], closed=False)], posts=[(uB, uB-.004, .050)], h=.092, nq=5)

def ladder(c, sk, x0, x1, y0, y1, st, ends, depth=.014, wide=.017):
    """Three rungs of light, the top one longest. x0(y), x1(y): inner and outer end on the chart; ends: how much shorter each rung is, from the top down."""
    for k, e in zip((0, 1, 2), ends): y = lerp(y1, y0, k/2); a, b = x0(y), x1(y); u = np.linspace(lerp(b, a, e), b, 7 if c.hi else 3); c.bead(sk, np.stack([u, 0*u+y], -1), depth, wide, .012, st, 'lights')
def front(c, s):
    sk, z, X, L, ln = s['sk'], s['z'], s['X'], s['L'], s['ln']; D3 = (0, 0, 1); div = seg((X(.375), 1.84), (X(.355), 2.12), 9); mid = seg((0, 1.7), (0, 2.3), 9); yU = lambda u: np.interp(u, *ln['faceU'].T); yD = lambda u: np.interp(u, *ln['faceD'].T); uE = lambda y: np.interp(y, ln['faceE'][:, 1], ln['faceE'][:, 0])
    c.recess(sk, Loop(between([(ln['faceD'], 'hole'), (div, 'hole'), (ln['faceU'], 'hole'), (mid, 'mid')])), .010, .060, GLOSSB, GRILL, 'lights', dirv=D3); lam = Loop(between([(ln['faceD'], 'hole'), (ln['faceE'], 'hole'), (ln['faceU'], 'hole'), (div, 'hole')])); c.recess(sk, lam, .010, .055, GLOSSB, BLACK, 'lights')
    u = np.linspace(-.01, X(.365), 7 if c.hi else 3); c.bead(sk, np.stack([u, 0*u+1.984], -1), .045, .030, .036, SATIN, 'lights', dirv=D3, caps=False)
    ladder(c, sk, lambda y: X(.405), lambda y: uE(y)-.022, 1.912, 2.020, LED, (1, .68, .36), .016, .0200)
    if c.hi:
        c.panel(Off(sk, -.0015), [lam], LENSS, 'lights', even(X(.36), z(-2.0), .07), [1.95, 2.0], edge=False)
        for x, y in ((.425, 1.968), (.425, 1.915)): P, N = sk.P(X(x), y), sk.N(X(x), y); d = unit(N*.3+F((0, 0, -1))); c.projector(P-N*.030, d, .0185, sq=True, seg=8)
        patch(c, sk, rounded([(z(-1.93), 1.985), (z(-1.85), 1.992), (z(-1.85), 2.007), (z(-1.93), 2.000)], .005, 3), Style('#d9780f', MATTE, .9), 'shell')
    c.recess(sk, Loop(between([(seg((0, 1.95), (0, 1.7), 9), 'mid'), (ln['mouth'], 'hole')])), .010, .060, SATIN, GRILL, 'shell', dirv=D3, tilt=.008)
    P = 'bumperF'; B = Style('#c3c6ca', METAL, .80); pipe(c, [(0, 1.690, -2.392), (.40, 1.690, -2.382), (.655, 1.735, -2.235), (.690, 1.80, -1.98)], .033, B, P, 9, bendr=.14); pipe(c, [(0, 1.600, -2.300), (.34, 1.600, -2.292), (.50, 1.665, -2.330), (.52, 1.690, -2.345)], .024, B, P, 7); [rod(c, (x, 1.690, -2.385), (x, 1.600, -2.297), .015, B, P, 6) for x in (.16,)]
    slab(c, [(0, 1.655, -2.372), (.30, 1.655, -2.366), (.27, 1.610, -2.318), (0, 1.610, -2.322)], (0, .004, .004), Style('#26282b', METAL, .5), P); [rod(c, (.30, 1.69, -2.36), (.30, 1.74, -1.95), .022, STEELB, P, 6)]
    for x, zz, d in ((.215, -2.335, (.0, 0, -1)), (.300, -2.330, (.08, 0, -1))): c.hi and cube(c, (x, 1.632, zz-.03), d, .028, P, two=False, deep=.04)

def rear(c, s):
    sk, z, X, XT, L, ln = (s[k] for k in ('sk', 'z', 'X', 'XT', 'L', 'ln')); c.recess(sk, closed(ln['tail'], hole=False), .010, .038, GLOSSB, GLOSSB, 'lights')
    ladder(c, sk, lambda y: XT(.656), lambda y: z(2.072), 1.882, 2.076, REDL, (1, .70, .40), .016, .030)
    if c.hi: c.panel(Off(sk, -.0015), [closed(ln['tail'], 'flat', False)], tint(LENSS, '#ff6a60'), 'lights', even(XT(.70), z(2.08), .06), [1.88, 1.95, 2.02], edge=False); zt = lambda x, y: float(sk.P(XT(x), y)[2]); letters(c, 'HIGH CHAIR', (0, 1.965, zt(.2, 1.965)), .092, Style('#ffffff', PAINT2, .9), 'trunk', w=.074, gap=.42, t=.22, up=.004, thick=.004)
    if c.hi: fld = rounded([(L+.02, 1.865), (XT(.545), 1.865), (XT(.525), 2.065), (L+.02, 2.065)], [0, .025, .025, 0], closed=False); c.bead(sk, thin(fld, .07, 14), .0025, .014, .0045, PAINTS, 'trunk', prof=[(-.007, 0), (0, .0045), (.007, 0)], caps=False)
    P = 'bumperR'; B = Style('#c3c6ca', METAL, .80); pipe(c, [(0, 1.700, 2.362), (.40, 1.700, 2.352), (.650, 1.745, 2.20), (.690, 1.80, 1.96)], .033, B, P, 9, bendr=.14); [rod(c, (.30, 1.70, 2.34), (.30, 1.75, 1.95), .022, STEELB, P, 6)]
    if c.hi: plate(c, (0, 1.700, 2.402), .34, .088, 'UP 2 U'); c.box((0, 1.665, 2.360), (.12, 1.735, 2.396), STEELB, P)
    pts = [(.555, 2.02, .575), (.600, 2.20, .565), (.690, 2.64, .600), (.712, 2.735, .650)]; pipe(c, pts, .040, STEEL, 'shell', 11); p, d = F(pts[-1]), unit(F(pts[-1])-F(pts[-2]))
    if c.hi: c.tube([p-d*.10, p+d*.006], .0475, Style('#8d7fa0', METAL, .8), 'shell', 12); x = unit(np.cross(d, (0, 0, 1))); y = np.cross(d, x); c.cap([p+d*.002+(x*math.cos(a)+y*math.sin(a))*.046 for a in np.linspace(0, 2*math.pi, 12, endpoint=False)], d, BLACK, 'shell')

def bed(c, s):
    sk, z, XT, L, ln = (s[k] for k in ('sk', 'z', 'XT', 'L', 'ln')); y = 1.88; bedbox(c, sk, z(.513), XT(.600), RW, y, z0=.50, z1=2.16, x=.58, head=.520, tail=(XT(.595), L), n=7)
    # loudspeaker box
    c.box((0, y+.012, .60), (.46, 2.300, .92), CLOTH, 'shell', .02)
    if c.hi:
        c.turn([(.921, .165), (.934, .160), (.934, .136), (.920, .128), (.905, .060), (.916, .050), (.922, .0)], 20, [SATIN, STEEL, BLACK, Style('#1c1d20', MATTE, .35), SATIN, Style('#1c1d20', MATTE, .6)], 'shell', (.225, 2.085, 0), 'z', flip=True)
    P = 'spoiler'; B = Style('#ffffff', PAINT2, .9); c.piv[P] = [0, 2.19, .60]; hoop = [(.720, 2.195, .560), (.690, 2.35, .555), (.590, 2.800, .535), (0, 2.800, .535)]; pipe(c, hoop, .028, B, P, 8, bendr=.11); pipe(c, [(.600, 2.745, .54), (.715, 2.21, 1.28)], .024, B, P, 7); pipe(c, [(0, 2.47, .55), (.655, 2.47, .55)], .020, B, P, 7)
    for zz in (.560, 1.285): c.hi and c.box((.665, 2.198, zz-.045), (.765, 2.207, zz+.045), SATIN, P)
    # two whips with cloth flags
    v = np.linspace(0, 1, 7); w = np.stack([.700+.012*v, 2.20+.86*v, 2.02+.10*v**2], -1); c.tube(w, .0055, SATIN, P, 4)
    q = np.linspace(0, 1, 8 if c.hi else 3); G = np.stack([np.stack([.712+.022*np.sin(q*7+k*.6)*q, lerp(2.795, 3.045, k)-.05*q**1.5-(.5-k)*0.02*q, 2.10+.02*k+q*.265], -1) for k in (0, .5, 1)], 1); [c.grid(G+F((sg*.001, 0, 0)), B, P, 80, look=(sg, 0, 0)) for sg in (1, -1)]
    P = 'extra'; ledbar(c, 2.806, -.150, .470, P, h=.040, d=.050, curve=.030, n=8); c.piv[P] = [0, 2.79, -.12]; [c.box((x-.012, 2.745, -.13), (x+.012, 2.792, -.10), SATIN, P) for x in ((.30,) if c.hi else ())]

ALUW = Style('#b4b7bb', METAL, .74)
def wheels(c):
    fp = [(0, .20), (.10, .198), (.17, .185), (.235, .135), (.285, .055), (.318, .012), (.35, .010)]
    for f in (True, False):
        O, pn = set_piv(c, f); R = .345; tyre(c, O, R, c.r, .600, pn, 38, 'bar', 15, .060); rim(c, O, pn, R, .30, windows(8, .150, .272, .23, .84, .016, off=.2), fp, ALUW, ringst=Style('#1d1e21', METAL, .55), lock=18, seg=38, hub=.088, hubst=IRON, out=.016, lugn=10, xr=.262, capst=STEEL, shield=-.115, rings=(.135, .300))

def running(c, s):
    """Tubular frame, axles with trusses, four links and two dampers at every wheel, shafts, gearbox."""
    sk, z = s['sk'], s['z']; T = Style('#ffffff', PAINT2, .85); H = c.hi; sg = 8 if H else 3; r = .034
    for p in s['arch']: well(c, sk, p, .575, y0=1.495)
    c.grid(F([[(a, yy, zz) for yy, zz in ((1.735, -2.18), (1.70, -1.9), (1.70, -1.05), (1.505, -.80), (1.500, 0), (1.505, .80), (1.72, 1.05), (1.74, 2.15))] for a in (0, .60)]), BLACK, 'shell', look=(0, -1, 0)); c.grid(F([[(a, 1.500, zz) for zz in (-.655, 0, .655)] for a in (.58, .748)]), BLACK, 'shell', look=(0, -1, 0))
    top_ = [(.44, 1.630, -1.98), (.44, 1.480, -1.10), (.44, 1.440, 0), (.44, 1.480, 1.10), (.44, 1.630, 1.98)]; low = [(.44, 1.475, -1.14), (.35, 1.02, -.62), (.35, 1.00, 0), (.35, 1.02, .62), (.44, 1.475, 1.14)]; pipe(c, top_, r, T, 'shell', sg, bendr=.12); pipe(c, low, r, T, 'shell', sg, bendr=.12)
    for zz in ((-1.98, -1.10, 0, 1.10, 1.98) if H else (-1.98, 1.98)): yy = np.interp(zz, [-1.98, -1.10, 0, 1.10, 1.98], [1.630, 1.480, 1.440, 1.480, 1.630]); rod(c, (0, yy, zz), (.44, yy, zz), r*.85, T, seg=sg)
    for zz in ((-.62, 0, .62) if H else ()): rod(c, (0, 1.02, zz), (.35, 1.02, zz), r*.85, T, seg=sg)
    if H:
        [rod(c, a, b, r*.72, T, seg=7) for a, b in (((.35, 1.02, -.62), (.44, 1.44, -.02)), ((.35, 1.02, .62), (.44, 1.44, .02)), ((.35, 1.00, 0), (.44, 1.44, 0)), ((.44, 1.48, -1.10), (0, 1.63, -1.98)), ((.44, 1.48, 1.10), (0, 1.63, 1.98)))]; c.box((0, .955, -.60), (.33, .972, .60), Style('#9b9ea2', METAL, .6), 'shell', .004); [bolt(c, (.27, .955, zz), (0, -1, 0), .013, SATIN) for zz in (-.5, -.17, .17, .5)]
    c.box((0, 1.02, -.30), (.17, 1.33, .34), IRON, 'shell', .04 if H else 0); H and c.box((.10, 1.08, .30), (.24, 1.24, .62), ALU, 'shell', .03)
    for a in (c.zF, c.zR):
        k = 1 if a > 0 else -1; y = c.r; ax = Style('#26272a', METAL, .5)
        if c.lo: rod(c, (0, y, a), (.62, y, a), .10, ax, seg=5); c.box((0, y-.17, a-.18), (.17, y+.18, a+.18), ax); rod(c, (.50, y, a), (.45, 1.6, a), .06, RED, seg=4); rod(c, (.455, y-.10, a-k*.07), (.365, 1.045, k*.50), .030, ALU, seg=3); continue
        c.tube([(0, y, a), (.60, y, a)], .080 if H else .10, ax, 'shell', 12 if H else 5); c.turn([(.585, .0), (.585, .185), (.675, .185), (.690, .150), (.690, 0)], 18 if H else 6, [ax, ax, IRON, IRON], 'shell', (0, y, a), flip=True)
        c.turn([(a-k*.30, 0), (a-k*.29, .075), (a-k*.17, .105), (a-k*.10, .205), (a+k*.09, .215), (a+k*.165, .150), (a+k*.175, 0)][::k], 16 if H else 6, ax, 'shell', (0, y, 0), 'z', mirror=False, ang=50, flip=True)
        shock = lambda x0, z0, x1, z1, **q: damper(c, (x0, y+.07, a+z0), (x1, 1.590, a+z1), .052, **q)
        shock(.500, -k*.16, .455, -k*.40, body=Style('#c62a1c', MATTE, .85), spr=Style('#c62a1c', MATTE, .85), turns=5, share=.50, wire=.013) if H else None; shock(.500, k*.13, .455, k*.05, body=ALU, share=.52, res=(-.13, 0, 0)) if H else rod(c, (.50, y, a), (.45, 1.6, a), .06, RED, seg=4)
        rod(c, (.455, y-.10, a-k*.07), (.365, 1.045, k*.50), .030, ALU, seg=8 if H else 3)
        if not H: continue
        rod(c, (.250, y+.215, a-k*.02), (.375, 1.330, k*.62), .026, ALU, seg=7); [c.tube([p-F((.035, 0, 0)), p+F((.035, 0, 0))], .042, SATIN, 'shell', 8, caps=True) for p in (F((.455, y-.10, a-k*.07)), F((.365, 1.045, k*.50)), F((.25, y+.215, a-k*.02)))]
        rod(c, (.13, y+.19, a), (.52, y+.075, a), .026, T, seg=7); rod(c, (0, y+.205, a), (.14, y+.200, a), .026, T, seg=7); slab(c, [(.42, y-.06, a-.09), (.54, y-.06, a-.09), (.54, y+.09, a-.09), (.42, y+.12, a-.09)], (0, 0, .18), ax); [bolt(c, (.18*math.cos(q), y+.18*math.sin(q), a+k*.105), (0, 0, k), .011, ZINC, mirror=False) for q in np.linspace(0, 2*math.pi, 8, endpoint=False)]
        # hydraulic steering across the axle, shaft to the gearbox with its loop
        rod(c, (0, y-.03, a+k*.235), (.24, y-.03, a+k*.235), .036, ALU, seg=9); rod(c, (.24, y-.03, a+k*.235), (.56, y-.03, a+k*.225), .017, CHROME, seg=7); c.box((.555, y-.06, a+k*.10-.02), (.60, y, a+k*.23+.02), ax)
        c.tube([(0, y+.02, a-k*.34), (0, 1.14, k*.38)], .046, STEEL, 'shell', 10, mirror=False); [c.tube([(0, yy, zz-.035), (0, yy, zz+.035)], .066, IRON, 'shell', 9, mirror=False, caps=True) for yy, zz in ((y+.015, a-k*.325), (1.145, k*.36))]; t = np.linspace(0, 2*math.pi, 12, endpoint=False); q = np.stack([.10*np.cos(t), 1.075+.10*np.sin(t), 0*t+k*.72], -1); c.grid(np.stack([q-F((0, 0, .03)), q+F((0, 0, .03))]), YEL, 'shell', wv=True, mirror=False); c.grid(np.stack([q-F((0, 0, .03)), q+F((0, 0, .03))]), YEL, 'shell', wv=True, mirror=False, flip=True); rod(c, (.09, 1.05, k*.72), (.35, 1.02, k*.62), .012, T, seg=5)

def fittings(c, s):
    sk, cab, z, top = s['sk'], s['cab'], s['z'], s['top']; truck_mirror(c, (.865, 2.335, -.420), (.688, 2.278, -.480), w=.150, h=.125, deep=.095, top=SATIN, piv=(.735, 2.24, -.48))
    c.piv.update(doorR=[.800, 1.80, -.68], doorL=[-.800, 1.80, -.68], bumperF=[-.68, 1.74, -1.96], bumperR=[-.68, 1.75, 1.94], hood=[0, 2.24, -.79], trunk=[0, 2.19, 2.20], lights=[0, 1.98, -2.25]); card(c, 'doorR', lambda z, y: np.interp(y, [1.50, 1.80, 2.0], [.672, .715, .735]), -.65, .20, 1.50, 2.06); c.meta['under'] = 1.80; c.meta['bays'] = [(.66, 1.45, 2.40, -2.35, -.85, 125)]; c.meta.update(lamps=[[-.55, 1.98, -2.24], [.55, 1.98, -2.24]], tails=[[-.71, 1.98, 2.20], [.71, 1.98, 2.20]], exhaust=[[.715, 2.75, .66], [-.715, 2.75, .66]])
    if c.lo: c.grid(F([[(a, 2.12, -.72), (a, 2.08, -.3), (a, 1.92, .2), (a, 2.12, .42)] for a in (0, .68)]), CLOTH, 'shell', look=(0, 1, 0)); driver(c, (-.33, 1.86, .03), (-.33, 2.10, -.30), lean=12); return
    u = np.linspace(cab.ctl(2.95), cab.ctl(6.8), 16); b = cab.base(u, cab.fo(u)-.003); c.bead(sk, sk.at_top(b[:, 0], b[:, 2]), .004, .012, .009, SEAL, 'shell', flat=True)
    for u0, u1 in ((-.10, .52), (-.62, -.06)): t = np.linspace(0, 1, 7); c.bead(cab, np.stack([lerp(u0, u1, t), .028+.022*t+.012*np.sin(t*3)], -1), 0, .009, .010, PLASTIC, 'shell', mirror=False)
    bay(c, top, -2.02, -.76, .52, 1.76, radx=.42); beam(c, 1.84, -2.17, .50)
    cabin(c, glass=cab.base(np.linspace(0, cab.ctl(2.72), 12)), x=.33, floor=1.565, cowl=(-.62, 2.160), w=.655, dash=.27, seat_z=-.24, rear=False, back=.40, shelf=(.442, 2.15), seat_h=.80); driver(c, (-.33, 1.850, .01), (-.33, 2.090, -.19), lean=12, floor=1.575, suit='#1d2127', helmet='#e9eaec', accent='#ff7a1a'); c.grid(F([[(a, 1.52, .442), (a, 2.16, .442)] for a in (0, .74)]), CLOTH, 'shell', look=(0, 0, -1))

def highchair(lo=False):
    s = shape(); c = Truck('highchair_lo' if lo else 'highchair', lo, r=.85, r2=.85, track=1.90, zF=-1.55, zR=1.55); body(c, s); front(c, s); rear(c, s); bed(c, s); running(c, s); wheels(c); fittings(c, s); c.even = [('trunk', 1.80, 2.15)]; return c
if __name__ == '__main__': run(highchair, 'highchair')
