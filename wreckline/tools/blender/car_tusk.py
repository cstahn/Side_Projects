"""TUSK, the lifted pickup, built with kit_b and car_trucks_common.
  /opt/bvenv/bin/python tools/blender/car_tusk.py out.bin [--ao0] [--facing] [--count] [--nolo]
Its own signs: one long tusk of light in every corner (down the outside, then in along the bottom, thinner and thinner), a tall black face with three slats, square flares, a rack with a spare wheel in the bed.
Order: shape (surfaces) -> lines (cuts) -> body, front, rear, bed, running gear, wheels, fittings."""
from car_trucks_common import *

def shape():
    plan = Plan([(0, -2.475), (.34, -2.468), (.62, -2.435), (.825, -2.33), (.915, -2.10), (.950, -1.80), (.958, -1.50), (.938, -1.18), (.908, -.85), (.898, -.40), (.898, .10), (.905, .55), (.932, .95), (.956, 1.30), (.960, 1.65), (.948, 2.00), (.932, 2.24), (.905, 2.42), (.79, 2.505), (.45, 2.510), (0, 2.510)])
    z = lambda v: float(plan.at_z(v)); X = lambda x: plan.at_x(x); XT = lambda x: plan.at_x(x, True); L = plan.L; e = (0, L)
    dome = ridge([(-2.45, .30), (-2.0, .34), (-1.4, .40), (-.9, .44), (-.7, .45)], [(-2.6, 0), (-2.42, 0), (-2.25, .16), (-1.9, .34), (-1.3, .32), (-.95, .12), (-.82, 0), (-.7, 0)], .20, .016)
    top = crown(centre=[(-2.6, 1.250), (-2.45, 1.272), (-2.25, 1.300), (-1.9, 1.326), (-1.5, 1.345), (-1.0, 1.355), (-.5, 1.338), (0, 1.310), (.4, 1.292), (.8, 1.284), (1.5, 1.284), (2.6, 1.290)], drop=[(-2.6, .045), (-2.2, .040), (-1.6, .040), (-1.0, .055), (-.5, .055), (0, .035), (.5, .014), (1.0, .008), (2.6, .008)],
                X=[(-2.6, .78), (-2.1, .85), (-1.5, .88), (-.6, .86), (.6, .86), (1.5, .89), (2.5, .87)], p=[(-2.6, 3.0), (-2.0, 4.0), (-1.2, 5.0), (0, 6.0), (2.6, 6.0)], feats=[dome])
    st = [0, X(.62), z(-2.0), z(-1.55), z(-.90), z(-.30), z(.40), z(.95), z(1.55), z(2.1), XT(.72), L]; row = lambda *v: list(zip(st, [a/100 for a in v]))
    #            nose .62  -2.0 -1.55 -.9  -.3   .4   .95  1.55  2.1  .72  tail
    rows = [(0,   row(2.0, 2.0, 2.0, 2.0, 5.5, 6.0, 6.0, 5.0, 2.0, 2.0, 3.0, 3.0)),
            (.12, row(0.8, 0.8, 0.8, 0.8, 2.4, 2.8, 2.8, 2.2, 0.8, 0.8, 1.2, 1.2)),
            (.34, row(0.0, 0.0, 0.0, 0.0, 2.4, 3.2, 3.0, 1.6, 0.0, 0.0, 0.2, 0.2)),
            (.58, row(0.0, 0.0, 0.0, 0.0, 1.0, 1.3, 1.2, 0.6, 0.0, 0.0, 0.0, 0.0)),
            (.80, row(0.6, 0.5, 0.4, 0.3, 0.0, 0.0, 0.0, 0.0, 0.3, 0.4, 0.4, 0.4)),
            (.92, row(1.6, 1.6, 1.6, 1.6, 1.0, 1.0, 1.0, 1.1, 1.6, 1.6, 0.9, 0.9)),
            (1,   row(3.0, 3.0, 3.6, 3.8, 2.4, 2.2, 2.2, 2.4, 3.6, 3.4, 1.6, 1.6))]
    hi = cf([(0, 1.085), (X(.6), 1.085), (z(-2.1), 1.090), (z(-1.5), 1.110), (z(-.8), 1.125), (z(0), 1.140), (z(.8), 1.150), (z(1.6), 1.155), (z(2.3), 1.150), (L, 1.150)], e); lo = cf([(0, .84), (z(-1.6), .82), (z(-.9), .80), (z(0), .835), (z(.8), .89), (z(1.6), .90), (L, .92)], e)
    c1 = crease(hi, [(0, 0), (X(.8), 0), (z(-2.2), 0), (z(-2.05), .34), (z(-1.4), .40), (z(-.6), .46), (z(.4), .46), (z(1.4), .40), (z(2.1), .36), (z(2.3), .20), (z(2.4), 0), (L, 0)], .13, .006); c2 = crease(lo, [(z(-1.2), 0), (z(-.95), .2), (z(-.55), .52), (z(.35), .52), (z(.80), .30), (z(1.0), 0)], .13, .008)
    bottom = [(0, .815), (X(.6), .815), (z(-2.15), .80), (z(-1.95), .72), (z(-1.7), .60), (z(-1.0), .575), (z(.9), .585), (z(1.5), .62), (z(1.9), .72), (z(2.15), .79), (XT(.7), .80), (L, .80)]
    A = [(-1.55, .52), (1.55, .52)]
    sk = Skin(plan, bottom=bottom, rows=rows, top=top, ra=[(0, .035), (X(.6), .04), (z(-1.6), .045), (z(-.7), .032), (z(.4), .028), (L, .028)], rb=[(0, .05), (X(.6), .055), (z(-1.6), .06), (z(-.7), .032), (z(.4), .028), (L, .028)], feats=[c1, c2])
    roof = crown(centre=[(-.80, 1.825), (-.55, 1.895), (-.28, 1.934), (0, 1.943), (.22, 1.934), (.42, 1.900)], drop=.040, X=.62, p=2.6, feats=[ridge([(-.6, .22), (.4, .22)], [(-.6, 0), (-.30, 0), (-.15, .10), (.1, .10), (.22, 0), (.4, 0)], .12, .010)])
    cab = Cab(base=[(0, -.985), (.34, -.965), (.62, -.885), (.775, -.700), (.812, -.42), (.822, -.10), (.818, .15), (.795, .325), (.62, .378), (.30, .382), (0, .382)],
              top=[(0, -.475), (.30, -.462), (.54, -.405), (.660, -.270), (.692, -.09), (.700, .05), (.698, .15), (.676, .266), (.52, .306), (.26, .309), (0, .309)], body=top, roof=roof, S=.62, bulge=.014, ta=.09, tb=.06)
    return dict(plan=plan, sk=sk, cab=cab, top=top, dome=dome, z=z, X=X, XT=XT, L=L, creases=[c1, c2], guides=[lo, hi], A=A)

ARCH = [(.60, -.10), (.535, .28), (.35, .565), (-.35, .565), (-.530, .30), (-.575, .175)]      # square shoulders, seen from the side; the foot towards the bumper is short
RW = .062      # width of the bed rail

def lines(s):
    sk, cab, z, X, XT, L, A = (s[k] for k in ('sk', 'cab', 'z', 'X', 'XT', 'L', 'A')); us = np.linspace(-.02, L+.02, 700); cu = lambda *p, n=60: bend([(z(a), b) for a, b in p], n); lift = lambda p: sk.at_top(*F(p).T); ln = s['ln'] = {}
    ln['sill'] = np.stack([us, sk.yb(sk.fold(us))], -1); ln['c0'] = seg((0, 0), (0, 2.4), 80); ln['cL'] = seg((L, 0), (L, 2.4), 80); s['arch'] = []
    for n, a, pts in zip(('aF', 'aR'), A, (ARCH, [(-q, y) for q, y in ARCH[::-1]])): ln[n+'r'], ln[n+'f'], p = arch_line(sk, *a, pts, [0, .16, .20, .20, .16, 0]); s['arch'].append(p)
    uc = np.linspace(0, cab.L, 400); b = cab.base(uc, cab.fo(uc)); bb = b[:, [0, 2]]; bb = np.concatenate([[[-.03, bb[0, 1]]], bb, [[-.03, bb[-1, 1]]]]); belt = ln['belt'] = lift(bb); on = lambda zz: belt[81+np.argmin(np.abs(b[80:300, 2]-zz))]; s['foot'] = bb
    up = lambda zz, x0=-.04: np.concatenate([cu((zz, .45), (zz, 1.0)), sk.at_top(*seg((.86, zz), (x0, zz), 50).T)])
    ln['doorF'] = np.concatenate([cu((-.900, .45), (-.905, .80), (-.910, 1.05), (-.905, 1.16)), bend([(z(-.905), 1.16), (z(-.90), 1.215), (z(-.87), 1.25), (z(-.80), 1.275), on(-.69), on(-.69)+[.03, .04]])[1:]])
    ln['doorR'] = np.concatenate([cu((.055, .45), (.055, .56), (.150, .70), (.150, .95), (.150, 1.16)), bend([(z(.150), 1.16), (z(.150), 1.24), on(.150), on(.150)+[0, .03]])[1:]])
    ln['gapA'], ln['gapB'] = up(.408), up(.428); rq = lambda u: sk.qb(u)+RW; ln['rail'] = np.stack([us, rq(us)], -1); ln['x0'] = sk.at_top(np.zeros(20), np.linspace(.30, .60, 20)); ln['railIn'] = np.stack([us, sk.qa(us)+.012], -1)
    ln['tgS'] = np.concatenate([seg((XT(.700), .5), (XT(.700), 1.2), 20), seg((XT(.700), 1.2), (XT(.700), 1.55), 20)[1:]]); ln['tgB'] = seg((z(1.5), .835), (L+.02, .835), 100)
    # nose: hood lip, black face, shut lines
    ln['faceU'] = bend([(-.02, 1.208), (X(.45), 1.208), (X(.72), 1.200), (z(-2.26), 1.178), (z(-2.12), 1.162)], 90); ln['faceD'] = bend([(-.02, .872), (X(.45), .872), (X(.72), .880), (z(-2.26), .915), (z(-2.10), .950)], 90); ln['faceE'] = cu((-2.262, .85), (-2.195, 1.22))
    t = lift(bend([(.66, -.55), (.742, -.75), (.770, -1.1), (.785, -1.5), (.770, -1.9), (.730, -2.15)])); ln['hoodS'] = np.concatenate([t[:-1], bend([t[-1], t[-1]*2-t[-4], (X(.735), 1.255), (X(.735), 1.15)], 40)]); ln['bcutF'] = seg((X(.80), .70), (X(.80), 1.0), 20)
    ln['hoodR'] = bend([(-.02, -1.035), (.25, -1.028), (.50, -.980), (.70, -.880), (.82, -.75)])
    ln['tail'] = rounded([(XT(.742), .905), (z(2.33), .905), (z(2.36), 1.200), (XT(.742), 1.200)], [.014, .03, .03, .014], 5); sd = lambda *p: [(z(a), b) for a, b in p]
    ln['handle'] = rounded(sd((-.075, 1.052), (.105, 1.058), (.105, 1.090), (-.075, 1.084)), .013, 5); ln['flap'] = rounded(sd((.62, .985), (.76, .990), (.76, 1.105), (.62, 1.100)), .022, 5); return ln

def body(c, s):
    sk, cab, z, X, XT, L = (s[k] for k in ('sk', 'cab', 'z', 'X', 'XT', 'L')); ln = lines(s)
    us = np.unique(np.r_[even(0, z(-2.15), .072), even(z(-2.15), z(-.95), .092), even(z(-.95), z(.42), .108), even(z(.42), z(2.2), .106), even(z(2.2), L, .076)]); fw = flow(sk, us, s['guides']+[lambda u: lerp(s['guides'][1](u), sk.qa(u), .5)], s['creases'], h=.064, over=(.035,), nf=3, tight=(-.7, .7)); 
    pan = lambda names, st, part, holes=(), **k: c.panel(sk, [Loop(between([(ln[a] if isinstance(a, str) else a, b) for a, b in names]), h=.062)]+list(holes), st, part, *fw, band=.055, **k); tl = [closed(ln['tail'])] if c.hi else []
    ha, ff = flush(c, sk, ln['handle'], 'doorR', GLOSSB), flush(c, sk, ln['flap'], 'shell')
    pan([('aFr', 'arch'), ('aFf', 'arch'), ('sill', 'sill'), ('bcutF', 'gap'), ('faceD', 'hole'), ('faceE', 'hole'), ('faceU', 'hole'), ('hoodS', 'gap'), ('belt', 'flat'), ('doorF', 'gap'), ('sill', 'sill')], PAINTS, 'shell')
    pan([('sill', 'sill'), ('bcutF', 'gap'), ('faceD', 'hole'), ('c0', 'mid')], PAINTS, 'shell')
    pan([('doorF', 'gap'), ('belt', 'gap'), ('doorR', 'gap'), ('sill', 'gap')], PAINTS, 'doorR', ha, back=CLOTH, thick=.055)
    pan([('doorR', 'gap'), ('belt', 'flat'), ('x0', 'mid'), ('gapA', 'gap'), ('sill', 'sill')], PAINTS, 'shell')
    pan([('gapB', 'gap'), ('rail', 'hole'), ('tgS', 'gap'), ('sill', 'sill'), ('aRr', 'arch'), ('aRf', 'arch'), ('sill', 'sill')], PAINTS, 'shell', tl+ff)
    pan([('tgS', 'gap'), ('rail', 'hole'), ('cL', 'mid'), ('tgB', 'gap')], PAINTS, 'trunk'); pan([('tgS', 'flat'), ('tgB', 'flat'), ('cL', 'mid'), ('sill', 'sill')], SATIN, 'shell')
    if c.hi: g = Off(sk, -.035); u = [z(.395), z(.44)]; y = np.linspace(.60, 1.26, 5); c.grid(np.stack([g.P(F(u), 0*F(u)+q) for q in y]), BLACK, 'shell', look=(1, 0, 0)); c.grid(F([[(a, float(s['top'](a, q))-.030, q) for q in (.395, .44)] for a in np.linspace(0, .875, 5)]), BLACK, 'shell', look=(0, 1, 0)); [jamb(c, sk, ln[k], 1.25) for k in ('doorF', 'doorR')]
    fw2 = flow(sk, even(0, .95, .062), [s['guides'][1]], [], over=(.05,), nf=2); lid(c, sk, fw2, ln['faceU'], ln['hoodS'], ln['hoodR'], np.linspace(-.02, .95, 80), ln['c0'], 'hood', lines=lines_of(s['dome'], -2.30, -.90, .09), h=.085)
    f = Field(s['top']); X0 = seg((0, -3), (0, 3), 60); xz = lambda q: sk.P(*q.T)[:, [0, 2]]; c.panel(Off(f, -.004), [Loop(between([(X0, 'mid'), (ln['hoodR'], 'gap'), (xz(ln['hoodS']), 'gap'), (s['foot'][:200], 'flat')]))], SATIN, 'shell', even(0, .8, .08), [-1.0])
    t = cab.ctl; q = .548; w0, w1 = t(2.70), t(3.02); uB, uE = t(5.70), t(6.72)
    side = rounded([(uE, -.2), (uE-.008, q-.030), (w1+.235, q-.012), (w1+.030, q-.050), (w1-.004, -.2)], [0, .05, .30, .05, 0], closed=False)
    cabhouse(c, cab, ws=rounded([(0, -.2), (w0+.012, -.2), (w0-.022, q-.006), (0, q+.004)], [0, 0, .05, 0], closed=False), bl=rounded([(cab.L+.02, .075), (t(7.75), .075), (t(7.80), q-.012), (cab.L+.02, q-.008)], [0, .035, .045, 0], closed=False), sides=[side], posts=[(uB, uB-.004, .055)], h=.108, nq=5)

def front(c, s):
    """Black face: slats before a honeycomb, tusk lamps, winch bumper."""
    sk, z, X, L, ln = s['sk'], s['z'], s['X'], s['L'], s['ln']; D3 = (0, 0, 1); div = seg((X(.545), .80), (X(.515), 1.30), 9); mid = seg((0, .6), (0, 1.5), 9)
    c.recess(sk, Loop(between([(ln['faceD'], 'hole'), (div, 'hole'), (ln['faceU'], 'hole'), (mid, 'mid')])), .010, .085, GLOSSB, GRILL, 'lights', dirv=D3); lam = Loop(between([(ln['faceD'], 'hole'), (ln['faceE'], 'hole'), (ln['faceU'], 'hole'), (div, 'hole')])); c.recess(sk, lam, .010, .060, GLOSSB, BLACK, 'lights')
    yU = lambda u: np.interp(u, *ln['faceU'].T); yD = lambda u: np.interp(u, *ln['faceD'].T); uE = lambda y: np.interp(y, ln['faceE'][:, 1], ln['faceE'][:, 0])
    # slats: thick blades with a lip, a dark gap between them
    for k in (.26, .52, .78): u = np.linspace(-.01, np.interp(k, [0, 1], [X(.545), X(.515)])-.008, 7 if c.hi else 3); c.bead(sk, np.stack([u, lerp(yD(u), yU(u), k)], -1), .075, .040, .068, SATIN if k != .52 else GLOSSB, 'lights', dirv=D3, caps=False, prof=[(-.020, 0), (-.020, .050), (-.012, .066), (.012, .070), (.020, .058), (.020, 0)] if c.hi else None)
    if c.hi: v = np.linspace(.03, .97, 5); c.bead(sk, np.stack([lerp(X(.545), X(.515), v)-.004, lerp(yD(X(.53)), yU(X(.53)), v)], -1), .055, .020, .052, GLOSSB, 'lights', dirv=D3, caps=False, flat=True)
    # the tusk: down the outside, round the corner, in along the bottom to a point under the grille
    a = [(uE(1.185)-.022, yU(uE(1.17))-.016), (uE(1.06)-.020, 1.06), (uE(.98)-.030, .975), (X(.80), yD(X(.80))+.030), (X(.62), yD(X(.62))+.022), (X(.40), yD(X(.40))+.020), (X(.235), yD(X(.235))+.020)]; p = bend(a, 120); q = thin(p, .075, 10); beads(c, sk, q, .012, [.030, .030, .027, .022, .015, .006], .012, LED, 'lights')
    if c.hi:
        w = np.interp(np.linspace(0, 1, 120), np.linspace(0, 1, 6), [.030, .030, .027, .022, .015, .006]); g = unit(np.gradient(p, axis=0)); o = p+np.stack([g[:, 1], -g[:, 0]], -1)*(-1)*(w/2+.007)[:, None]; beads(c, sk, thin(o[6:112], .13, 18), .020, [.005, .005], .014, CHROME, 'lights')
        for u, y in ((X(.605), 1.075), (X(.735), 1.070)): P, N = sk.P(u, y), sk.N(u, y); d = unit(N*.25+F((0, 0, -1))); x = unit(np.cross((0, 1, 0), d)); q = rrect(.112, .150, .018, 3); R = lambda k, e: P-N*.030+(x[None]*q[:, :1]+F((0, 1, 0))*q[:, 1:])*k+d*e; c.grid(np.stack([R(1, -.03), R(1, 0), R(.90, .003), R(.84, -.012)]), SATIN, 'lights', 30, wv=True); c.cap(R(.84, -.012), d, BLACK, 'lights'); [c.projector(P-N*.030+F((0, k*.035, 0))-d*.004, d, .0235, sq=True, seg=8) for k in (-1, 1)]
        c.panel(Off(sk, -.0015), [lam], LENSS, 'lights', even(X(.53), z(-2.2), .07), [.95, 1.02, 1.09, 1.15], edge=False)
        patch(c, sk, rounded([(z(-2.165), 1.055), (z(-2.085), 1.055), (z(-2.085), 1.073), (z(-2.165), 1.073)], .005, 3), Style('#d9780f', MATTE, .9), 'shell')
    winch_bumper(c)

def winch_bumper(c):
    B = STEELB; P = 'bumperF'; xs = F([.285, .46, .64, .80, .93, .995]); zf = F([-2.675, -2.668, -2.620, -2.535, -2.400, -2.270]); yt = F([.800, .800, .812, .832, .856, .864]); yb = F([.560, .575, .605, .655, .715, .745]); th = F([.17, .17, .17, .16, .13, .10]); xs, zf, yt, yb, th = few(c, xs, zf, yt, yb, th)
    G = np.stack([np.stack([xs, y, zz], -1) for y, zz in ((yb, zf+th), (yb, zf+.055), (lerp(yb, yt, .22), zf+.012), (lerp(yb, yt, .84), zf), (yt, zf+.026), (yt, zf+th))], 1); c.grid(G, B, P, 18, look=lambda p: p*[0, 1, 1]-F((0, .70, -2.40))); c.cap(G[0], (-1, 0, 0), B, P); c.cap(G[-1], (1, 0, .3), B, P)
    c.box((0, .775, -2.665), (.30, .800, -2.46), B, P); c.box((0, .560, -2.655), (.30, .585, -2.46), B, P); c.grid(F([[(a, .585, -2.47), (a, .775, -2.47)] for a in (0, .285)]), BLACK, P, look=(0, 0, -1))
    hoop = [(0, .905, -2.655), (.235, .905, -2.655), (.340, .800, -2.600), (.340, .77, -2.59)]; pipe(c, hoop, .024, B, P, 8)
    slab(c, F([(0, .560, -2.645), (.44, .570, -2.640), (.47, .49, -2.26), (0, .480, -2.26)]), (0, -.010, -.002), IRON, P)
    if c.lo: cube(c, (.70, .725, -2.60), (.35, 0, -1), .045, P); return
    # winch: drum full of rope, end plates, motor, hawse, hook
    c.turn([(-.0, .052), (.125, .052)], 14, Style('#5d6166', MATTE, .25), P, (0, .682, -2.555), flip=True); c.turn([(.125, .078), (.150, .078), (.150, .055), (.262, .055), (.268, .040), (.268, 0)], 14, [IRON, IRON, IRON, SATIN, SATIN], P, (0, .682, -2.555), flip=True)
    c.turn([(.121, 0), (.121, .078), (.125, .078)], 14, IRON, P, (0, .682, -2.555), flip=True)
    for i in range(5): c.tube([(-.10+i*.05, .682+.053*math.sin(a), -2.555+.053*math.cos(a)) for a in np.linspace(math.pi*.5, math.pi*1.5, 5)], .008, Style('#777b80', MATTE, .3), P, 3, mirror=False)
    c.box((0, .632, -2.690), (.130, .712, -2.664), ALU, P, .010); c.box((0, .660, -2.6915), (.085, .684, -2.688), BLACK, P); pipe(c, [(0, .672, -2.66), (0, .672, -2.705), (.0, .640, -2.712)], .006, Style('#777b80', MATTE, .3), P, 5, mirror=False); a = np.linspace(-.4, 3.9, 9); c.tube([(.024*math.cos(t)*.9, .612+.026*math.sin(-t)+.0, -2.712) for t in a], .0075, RED, P, 6, mirror=False)
    for x, zz, d in ((.655, -2.628, (.30, 0, -1)), (.775, -2.572, (.50, 0, -1))): cube(c, (x, .728, zz), d, .042, P, two=True)
    shackle(c, (.395, .640, -2.668), P, s=.95); [bolt(c, (x, y, zz), n, .010, ZINC, P, .007) for x, y, zz, n in ((.335, .765, -2.677, (0, 0, -1)), (.52, .765, -2.655, (.2, 0, -1)), (.885, .800, -2.445, (.7, 0, -.7)))]
    [c.cap([(x-.012, .528-.0135, -2.54), (x+.012, .528-.0135, -2.54), (x+.012, .4705-.0135, -2.36), (x-.012, .4705-.0135, -2.36)], (0, -1, -.3), BLACK, P) for x in (.06, .24, .40)]

def rear(c, s):
    """Tusk lamps, tailgate with its name, bumper with plate, hitch and steps."""
    sk, z, X, XT, L, ln = (s[k] for k in ('sk', 'z', 'X', 'XT', 'L', 'ln')); h = closed(ln['tail'], hole=False); c.recess(sk, h, .010, .040, GLOSSB, GLOSSB, 'lights')
    p = bend([(XT(.768), 1.172), (XT(.845), 1.160), (z(2.445), 1.10), (z(2.425), 1.02), (z(2.445), .955), (XT(.835), .932), (XT(.765), .926)], 80); q = thin(p, .035, 9); beads(c, sk, q, .012, [.008, .024, .032, .032, .026, .016, .006], .012, REDL, 'lights')
    if c.hi:
        c.bead(sk, thin(rounded([(XT(.775), 1.130), (XT(.838), 1.118), (XT(.842), 1.055)], [0, .02, 0], closed=False), .04, 12), .024, .012, .010, AMBERL, 'lights')
        a = closed(rounded([(XT(.772), .972), (XT(.836), .972), (XT(.836), 1.028), (XT(.772), 1.028)], .008, 3), 'flat', False); c.floor(sk, a, .026, Style('#d5d8dc', METAL, .9), 'lights', .1); c.panel(Off(sk, -.0015), [closed(ln['tail'], 'flat', False)], tint(LENSS, '#ff6a60'), 'lights', even(XT(.80), z(2.35), .06), [.95, 1.02, 1.09, 1.15], edge=False)
    # tailgate: pressed field, raised letters, handle
    yc = 1.045; zt = lambda x, y: float(sk.P(XT(x), y)[2]); fld = rounded([(L+.02, .905), (XT(.600), .905), (XT(.575), 1.175), (L+.02, 1.175)], [0, .03, .03, 0], closed=False)
    if c.hi:
        c.bead(sk, thin(fld, .07, 14), .0025, .016, .0045, PAINTS, 'trunk', prof=[(-.008, 0), (0, .0045), (.008, 0)], caps=False); letters(c, 'TUSK', (0, yc, zt(.2, yc)), .135, Style('#d3d6d9', MATTE, .72), 'trunk', side=SATIN, w=.150, gap=.42, t=.22, up=.007, thick=.008)
        c.box((-.075, .848, zt(0, .86)-.01), (.075, .880, zt(0, .86)+.012), GLOSSB, 'trunk', .006, mirror=False)
    # bumper: folded steel with step corners, plate and reversing lamps
    P = 'bumperR'; xs = F([0, .28, .52, .72, .86, .945]); zf = F([2.655, 2.655, 2.645, 2.610, 2.545, 2.440]); yt = F([.735, .735, .770, .800, .818, .826]); yb = F([.545, .545, .600, .665, .695, .720]); xs, zf, yt, yb = few(c, xs, zf, yt, yb); G = np.stack([np.stack([xs, y, zz], -1) for y, zz in ((yb, zf-.14), (yb, zf-.04), (lerp(yb, yt, .20), zf-.008), (lerp(yb, yt, .82), zf), (yt, zf-.022), (yt, zf-.16))], 1); GUN = Style('#54575c', METAL, .50); c.grid(G, GUN, P, 18, look=lambda p: p*[0, 1, 1]-F((0, .66, 2.4))); c.cap(G[-1], (1, 0, -.2), GUN, P); tip(c, (.335, .495, 2.684), .043, .20, P, seg=16)
    if c.lo: return
    plate(c, (0, .650, 2.6620), .42, .105, 'TSK 404'); c.box((0, .700, 2.654), (.05, .710, 2.672), SATIN, P)
    for x in (.40,): cube(c, (x, .650, 2.6535), (0, 0, 1), .036, P, Style('#f2f4f8', HEAD, .8, .35))
    shackle(c, (.525, .600, 2.630), P, s=.9); c.box((-.045, .470, 2.44), (.045, .555, 2.640), STEELB, P, mirror=False); c.cap([(-.030, .485, 2.6405), (.030, .485, 2.6405), (.030, .540, 2.6405), (-.030, .540, 2.6405)], (0, 0, 1), BLACK, P, False)
    c.cap([(0, .7365, 2.52), (.27, .7365, 2.52), (.27, .7365, 2.625), (0, .7365, 2.625)], (0, 1, 0), SILL, P); patch(c, sk, rounded([(z(2.18), .985), (z(2.26), .985), (z(2.26), 1.003), (z(2.18), 1.003)], .005, 3), Style('#8a0d0b', MATTE, .92), 'shell')

def bed(c, s):
    """Liner, tool chest, the rack with its LED bar and the spare wheel."""
    sk, z, XT, L, ln = (s[k] for k in ('sk', 'z', 'XT', 'L', 'ln')); y = .905; bedbox(c, sk, z(.445), XT(.700), RW, y, z0=.44, z1=2.43, x=.70, tub_=(1.02, 2.08, .60, 1.105), head=.455, tail=(XT(.695), L), ribs=4, n=7)
    P = 'spoiler'; B = SATIN; c.piv[P] = [0, 1.27, .52]; hoop = [(.830, 1.285, .560), (.790, 1.46, .550), (.690, 1.985, .515), (0, 1.985, .515)]; pipe(c, hoop, .031, B, P, 8, bendr=.12); pipe(c, [(.700, 1.925, .52), (.815, 1.30, 1.38)], .026, B, P, 7); pipe(c, [(0, 1.60, .54), (.755, 1.60, .541)], .022, B, P, 6)
    for zz in (.560, 1.385): c.box((.775, 1.284, zz-.055), (.880, 1.294, zz+.055), B, P, .003); [bolt(c, (.862, 1.294, zz+d), (0, 1, 0), .009, ZINC, P) for d in (-.035, .035)]
    if c.hi: slab(c, [(.735, 1.80, .535), (.700, 1.90, .535), (.712, 1.86, .60)], (.006, 0, 0), B, P); slab(c, [(.765, 1.54, .545), (.745, 1.66, .545), (.62, 1.60, .545)], (0, 0, .006), B, P)
    P = 'extra'; ledbar(c, 2.062, .462, .640, P, h=.048, d=.062, curve=.030, n=11); c.piv[P] = [0, 2.02, .50]; [c.box((x-.012, 1.99, .49), (x+.012, 2.052, .53), B, P) for x in ((.42,) if c.hi else ())]
    # tool chest across the front of the bed
    c.box((0, y+.012, .485), (.66, 1.225, .815), SATIN); c.hi and [c.box((a, 1.10, .815), (a+.09, 1.165, .826), ZINC, 'shell', .004) for a in (.30,)]; c.hi and c.box((0, 1.196, .478), (.668, 1.203, .823), BLACK, 'shell')
    # spare wheel, leaning on the rack so that its face looks back
    O = F((0, 0, 0)); R0 = .265
    def spare():
        tyre(c, O, R0, .495, .34, 'shell', 20 if c.hi else 12, 'at', 11 if c.hi else 0, .020); rim(c, O, 'shell', R0, .17, WINS(), FACE, WHEELC, seg=18, lock=0, lugn=0) if c.hi else c.turn([(.10, R0), (.05, 0)], 10, IRON, 'shell', O)
    transformed(c, spare, rotx(math.radians(26))@rotz(math.radians(90)), (0, 1.300, 1.360))

WHEELC = Style('#6c6f74', METAL, .70); FACE = [(0, .072), (.06, .070), (.105, .062), (.17, .040), (.225, .014), (.25, .008), (.30, .008)]
def WINS(): return windows(6, .112, .228, .36, .86, .016)
def wheels(c):
    for f in (True, False):
        O, pn = set_piv(c, f); r = c.r; R = .272; tyre(c, O, R, r, .365 if f else .390, pn, 30, 'at', 14, .021, inner=not f); rim(c, O, pn, R, .1825, WINS(), FACE, WHEELC, ringst=Style('#17181a', METAL, .5), lock=12, seg=32, lugn=6); brake(c, O, -.02, .205, f, pn, '#c8641a')

def running(c, s):
    """Frame, arms, dampers, axles, sliders, wheel houses, flares."""
    sk, z = s['sk'], s['z']; S = Style('#c8641a', MATTE, .75); H = c.hi
    for p, inn in zip(s['arch'], (.50, .52)):
        well(c, sk, p, inn, y0=.575); mid = p[:, 0].mean(); flare(c, sk, p, lambda t: 1.030-.030*np.abs(2*t-1)**3, w=.078, bolts=4, y1=1.19)
    rail(c, [(.40, .70, -2.38), (.40, .70, -1.95), (.43, .60, -1.1), (.43, .58, .9), (.43, .74, 1.35), (.43, .72, 1.9), (.43, .66, 2.45)], .065, .12)
    c.grid(F([[(a, .575, zz) for zz in (-1.02, -.3, .35)] for a in (0, .86)]), BLACK, 'shell', look=(0, -1, 0)); c.grid(F([[(a, .675, zz) for zz in (-2.42, -1.7, -.98)] for a in (0, .52)]), BLACK, 'shell', look=(0, -1, 0)); c.grid(F([[(a, y, -2.38) for y in (.68, .81)] for a in (0, .80)]), BLACK, 'shell', look=(0, 0, -1)); c.grid(F([[(a, y, 2.42) for y in (.66, .84)] for a in (0, .86)]), BLACK, 'shell', look=(0, 0, 1)); c.grid(F([[(a, .80, zz) for zz in (.90, 1.7, 2.45)] for a in (0, .60)]), BLACK, 'shell', look=(0, -1, 0))
    # sliders under the doors
    pipe(c, [(.80, .60, -.98), (.945, .515, -.88), (.945, .515, .86), (.80, .60, .96)], .032, SATIN, 'shell', 9); H and [rod(c, (.44, .56, a), (.94, .515, a), .022, SATIN, seg=6) for a in (-.62, 0, .62)]; H and c.box((.850, .520, -.60), (.985, .534, .60), IRON)
    if c.lo:
        for a in (c.zF, c.zR): rod(c, (0, .5, a), (.72, .5, a), .06, IRON, seg=4)
        return
    [c.box((0, .56, a-.03), (.40, .64, a+.03), FRAME) for a in (-.95, .95)]; c.box((0, .66, 2.20), (.43, .74, 2.26), FRAME); c.box((0, .66, -2.30), (.40, .74, -2.24), FRAME)
    a = c.zF      # front: two wishbones, coil-over with a bottle, steering
    for d in (-.24, .24): rod(c, (.30, .49, a+d), (.70, .375, a+d*.12), .024, STEELB, seg=7); rod(c, (.36, .77, a+d*.75), (.655, .70, a+d*.10), .018, STEELB, seg=6)
    c.box((.655, .345, a-.055), (.735, .745, a+.055), IRON, 'shell', .02); slab(c, [(.44, .432, a-.10), (.70, .368, a-.05), (.70, .368, a+.05), (.44, .432, a+.10)], (0, .010, 0), STEELB, 'shell'); damper(c, (.575, .430, a-.015), (.475, 1.075, a+.02), .036, ALU, spr=S, turns=4, res=(-.02, -.02, .105)); rod(c, (.24, .47, a+.27), (.70, .44, a+.16), .013, ZINC, seg=6); c.box((0, .43, a-.17), (.30, .60, a+.17), FRAME); rod(c, (.26, .50, a), (.70, .50, a), .022, IRON, seg=7)
    a = c.zR      # rear: solid axle, trailing arms, two dampers a side
    rod(c, (0, .50, a), (.76, .50, a), .046, IRON, seg=9); c.turn([(a-.175, .0), (a-.170, .055), (a-.10, .085), (a-.06, .150), (a+.06, .150), (a+.115, .085), (a+.12, 0)], 14, IRON, 'shell', (0, .50, 0), 'z', mirror=False, ang=50, flip=True); [bolt(c, (.128*math.cos(q), .50+.128*math.sin(q), a+.085), (0, 0, 1), .009, ZINC, 'shell', mirror=False) for q in np.linspace(0, 2*math.pi, 8, endpoint=False)]
    rail(c, [(.47, .515, .72), (.52, .43, 1.15), (.575, .445, 1.56)], .045, .070, STEELB); damper(c, (.590, .42, a+.09), (.500, .870, a-.20), .033, ALU, spr=S, turns=4.5); damper(c, (.610, .43, a+.16), (.505, .865, a+.42), .036, ALU, res=(-.10, 0, 0)); rod(c, (.20, .64, .85), (.10, .66, a-.02), .020, STEELB, seg=6)
    # transfer case, shafts, tank, silencer
    c.box((-.17, .42, -.62), (.20, .62, .02), IRON, mirror=False); c.tube([(-.05, .53, .0), (0, .505, a-.17)], .036, STEEL, 'shell', 9, mirror=False); c.tube([(-.10, .53, -.60), (-.10, .50, c.zF+.10)], .028, STEEL, 'shell', 8, mirror=False); [c.tube([(x, yy, zz-.03), (x, yy, zz+.03)], .052, IRON, 'shell', 8, mirror=False, caps=True) for x, yy, zz in ((-.05, .53, .02), (0, .505, a-.20), (-.10, .53, -.62))]
    c.box((.50, .44, -.40), (.80, .60, .62), PLASTIC); c.tube([(.28, .52, .30), (.28, .52, .34), (.28, .54, .88), (.28, .54, .92)], [.04, .085, .085, .04], STEEL, 'shell', 10); exhaust(c, [(.28, .54, .90), (.30, .66, 1.25), (.36, .66, 1.75), (.40, .60, 2.15), (.335, .495, 2.40), (.335, .495, 2.52)], .028, mirror=True); card(c, 'doorR', .845, -.86, .10, .62, 1.24); sillplate(c, .80, .892, .598, -.88, .04)

def fittings(c, s):
    sk, cab, z, top = s['sk'], s['cab'], s['z'], s['top']; truck_mirror(c, (1.000, 1.470, -.600), (.780, 1.385, -.660), w=.185, h=.180, deep=.115, top=SATIN, piv=(.82, 1.31, -.66))
    c.piv.update(doorR=[.905, .88, -.905], doorL=[-.905, .88, -.905], bumperF=[-.92, .72, -2.22], bumperR=[-.90, .66, 2.24], hood=[0, 1.35, -.97], trunk=[0, 1.26, 2.46], lights=[0, 1.04, -2.42]); c.meta['bays'] = [(.66, .55, 1.32, -2.36, -.90, 125)]; c.meta.update(lamps=[[-.70, 1.03, -2.42], [.70, 1.03, -2.42]], tails=[[-.83, 1.05, 2.50], [.83, 1.05, 2.50]], exhaust=[[.335, .495, 2.69], [-.335, .495, 2.69]])
    if c.lo: c.grid(F([[(a, 1.24, -.90), (a, 1.20, -.4), (a, 1.02, .1), (a, 1.24, .34)] for a in (0, .76)]), CLOTH, 'shell', look=(0, 1, 0)); driver(c, (-.38, 1.03, -.13), (-.38, 1.28, -.50), lean=12); return
    u = np.linspace(cab.ctl(2.95), cab.ctl(6.8), 18); b = cab.base(u, cab.fo(u)-.003); c.bead(sk, sk.at_top(b[:, 0], b[:, 2]), .004, .013, .009, SEAL, 'shell', flat=True)
    for u0, u1 in ((-.10, .60), (-.70, -.06)): t = np.linspace(0, 1, 6); c.bead(cab, np.stack([lerp(u0, u1, t), .030+.022*t+.012*np.sin(t*3)], -1), 0, .009, .010, PLASTIC, 'shell', mirror=False)
    bay(c, top, -2.24, -.94, .62, .68); beam(c, .72, -2.36, .62)
    cabin(c, glass=cab.base(np.linspace(0, cab.ctl(2.72), 12)), x=.38, floor=.70, cowl=(-.80, 1.285), w=.77, dash=.30, seat_z=-.42, rear=False, back=.33, shelf=(.372, 1.27), seat_h=.86); driver(c, (-.38, .985, -.17), (-.38, 1.21, -.34), lean=12, floor=.71, suit='#1d2127', helmet='#e9eaec', accent='#ff7a1a')
    c.grid(F([[(a, .62, .372), (a, 1.27, .372)] for a in (0, .84)]), CLOTH, 'shell', look=(0, 0, -1))

def tusk(lo=False):
    s = shape(); c = Truck('tusk_lo' if lo else 'tusk', lo, r=.50, r2=.50, track=1.72, zF=-1.55, zR=1.55); body(c, s); front(c, s); rear(c, s); bed(c, s); running(c, s); wheels(c); fittings(c, s); c.even = [('trunk', .86, 1.24)]; return c
if __name__ == '__main__': run(tusk, 'tusk')
