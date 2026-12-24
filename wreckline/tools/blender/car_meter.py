"""FARE ENOUGH: a taxi that has had enough. A modern four-door saloon turned street racer, built with kit_b and car_saloon_common.
THE IDEA: the checker belt of a cab runs round the whole car as thin vinyl in the second colour, and where it reaches the lamps its squares light up: a checker of light, white in front, red behind.
The grille is a checker too, dark on dark. A slim lit sign on the roof says what it thinks. A low hoop in front has moved a few queues along.
  /opt/bvenv/bin/python tools/blender/car_meter.py out.bin [--ao0] [--nolo] [--count] [--facing]"""
from car_saloon_common import *

SQ = .036      # one square of the checker belt

def shape():
    plan = Plan([(0, -2.315), (.30, -2.31), (.58, -2.265), (.80, -2.125), (.895, -1.80), (.940, -1.40), (.915, -1.02), (.893, -.62), (.888, 0), (.896, .50), (.932, .95), (.972, 1.32), (.960, 1.66), (.905, 1.99), (.79, 2.205), (.55, 2.305), (.28, 2.325), (0, 2.325)])
    z = lambda v: float(plan.at_z(v)); X = lambda x: plan.at_x(x); XT = lambda x: plan.at_x(x, True); L = plan.L
    hood = ridge([(-2.3, .34), (-1.9, .40), (-1.4, .47), (-1.0, .53), (-.8, .56)], [(-2.5, 0), (-2.30, 0), (-2.12, .10), (-1.9, .24), (-1.35, .24), (-1.05, .10), (-.90, 0), (-.8, 0)], .20, .02)
    top = crown(centre=[(-2.42, .795), (-2.25, .820), (-2.0, .872), (-1.6, .925), (-1.2, .965), (-.9, .985), (-.5, .997), (0, 1.005), (.6, 1.018), (1.1, 1.035), (1.5, 1.045), (1.9, 1.035), (2.15, 1.025), (2.36, 1.03)],
                drop=[(-2.4, .045), (-2.0, .040), (-1.6, .024), (-1.2, .022), (-.8, .04), (-.3, .05), (.4, .055), (1.0, .050), (1.5, .045), (2.0, .045), (2.35, .05)], X=[(-2.4, .80), (-1.9, .84), (-1.4, .88), (-.5, .875), (.4, .88), (1.2, .91), (1.8, .89), (2.3, .80)], p=[(-2.4, 2.4), (-1.4, 3.0), (-.7, 5), (0, 6.5), (.6, 5.5), (1.3, 3.6), (2.3, 2.6)], feats=[hood])
    st = [0, X(.62), z(-1.75), z(-1.36), z(-.75), z(0), z(.55), z(1.0), z(1.36), z(1.85), XT(.62), L]; row = lambda *v: list(zip(st, [a/100 for a in v]))
    #            nose .62  -1.75 -1.36 -.75  0    .55   1.0  1.36  1.85  .62   tail
    rows = [(0,   row(7.0, 7.0, 6.0, 5.0, 6.0, 7.0, 7.0, 6.5, 5.0, 8.0, 15., 17.)),
            (.12, row(2.5, 2.5, 2.0, 2.0, 2.6, 3.2, 3.2, 3.0, 2.0, 4.0, 8.0, 9.0)),
            (.30, row(0.0, 0.0, 0.5, 0.5, 2.8, 3.6, 3.4, 2.2, 0.5, 1.0, 1.5, 1.5)),
            (.52, row(0.6, 0.6, 0.0, 0.0, 1.0, 1.4, 1.2, 0.4, 0.0, 0.0, 0.0, 0.0)),
            (.74, row(2.0, 1.8, 1.0, 0.4, 0.0, 0.0, 0.0, 0.0, 0.0, 0.8, 2.5, 3.0)),
            (.90, row(3.2, 3.0, 2.6, 2.2, 1.3, 1.3, 1.4, 1.7, 2.2, 3.5, 5.0, 5.5)),
            (1,   row(4.0, 4.0, 5.0, 5.0, 3.2, 3.1, 3.2, 4.0, 5.4, 6.0, 4.5, 4.0))]
    # shoulder line: starts at the upper edge of the head lamp, ends at the upper edge of the tail lamp; the checkers hang below it
    hi = cf([(0, .742), (X(.45), .742), (z(-1.95), .748), (z(-1.4), .765), (z(-.9), .778), (z(-.3), .792), (z(.4), .812), (z(1.0), .832), (z(1.5), .850), (z(1.95), .866), (XT(.5), .874), (L, .874)], (0, L))
    lo = cf([(0, .31), (z(-1.8), .30), (z(-.9), .305), (z(-.3), .325), (z(.3), .365), (z(.9), .43), (z(1.4), .46), (z(1.9), .43), (XT(.6), .43), (L, .44)], (0, L))
    c1 = crease(hi, [(z(-1.12), 0), (z(-.98), .12), (z(-.80), .30), (z(-.3), .40), (z(.3), .42), (z(.8), .38), (z(1.05), .20), (z(1.22), 0)], .15, .006)
    c2 = crease(lo, [(z(-1.0), 0), (z(-.86), .22), (z(-.4), .46), (z(.4), .46), (z(.86), .26), (z(1.0), 0)], .15, .009)
    A = [(-1.36, .378, .400), (1.36, .378, .403)]
    sk = Skin(plan, bottom=[(0, .165), (z(-1.8), .165), (z(-.8), .175), (z(.6), .18), (z(1.8), .20), (XT(.62), .215), (XT(.50), .24), (XT(.40), .32), (XT(.30), .335), (L, .335)], rows=rows, top=top,
              ra=[(0, .03), (X(.62), .035), (z(-1.75), .036), (z(-1.36), .034), (z(-.7), .03), (z(.4), .03), (z(1.3), .045), (z(1.9), .036), (L, .022)], rb=[(0, .05), (X(.62), .06), (z(-1.36), .07), (z(-.7), .035), (z(.4), .035), (z(1.3), .075), (z(1.9), .06), (L, .035)],
              feats=[c1, c2]+[f for a in A for f in (arch_swell(*a, .006, .22), arch_lip(*a, .005))])
    roof = crown(centre=[(-.25, 1.375), (-.08, 1.416), (.15, 1.442), (.45, 1.446), (.80, 1.422), (1.20, 1.345)], drop=.040, X=.6, p=2.5)
    cab = Cab(base=[(0, -.960), (.32, -.940), (.60, -.850), (.745, -.640), (.792, -.34), (.805, .06), (.800, .46), (.782, .88), (.738, 1.26), (.60, 1.56), (.31, 1.695), (0, 1.715)],
              top=[(0, -.15), (.25, -.14), (.46, -.095), (.555, .0), (.592, .15), (.602, .34), (.598, .54), (.582, .75), (.545, .94), (.425, 1.065), (.215, 1.10), (0, 1.105)], body=top, roof=roof, S=.46, bulge=.016)
    t = cab.ctl; e = (0, cab.L); cab.fo = cf([(0, .012), (t(7.2), .012), (t(7.9), .022), (t(8.55), .09), (t(9.2), .05), (t(10), .014), (cab.L, .012)], e); cab.fa = cf([(0, .02), (t(7.2), .02), (t(7.9), .04), (t(8.55), .22), (t(9.2), .12), (t(10), .03), (cab.L, .02)], e)
    mid = lambda u, a, b: seg((u, a), (u, b), 9)
    cut = dict(doorF=(((-.815, .19), (-.83, .35), (-.855, .55), (-.858, .74), (-.850, .84)), -.585, -.81), doorR=(((.105, .19), (.12, .45), (.13, .72), (.13, .86)), .125, .13), doorQ=(((.868, .19), (.868, .38), (.895, .55), (.975, .72), (1.02, .86)), 1.085, 1.065),
               hood=[(.58, -.66), (.715, -.87), (.750, -1.2), (.762, -1.5), (.735, -1.80), (.695, -2.00)], hoodEnd=(.675, .70), boot=[(.48, 1.56), (.65, 1.70), (.710, 1.86), (.718, 2.03), (.695, 2.11)], bootEnd=(.675, .80), hoodR=[(-.02, -1.030), (.20, -1.027), (.45, -.985), (.66, -.885), (.80, -.76)], bootF=[(-.02, 1.785), (.26, 1.770), (.52, 1.695), (.68, 1.59), (.80, 1.45)],
               bcutF=((-1.65, .52), (-1.73, .56), (-1.79, .61), (-1.845, .69)), bcutR=((1.68, .50), (1.77, .56), (1.86, .67), (1.925, .86)), handF=(-.115, .848), handR=(.735, .866), rise=.008, flap=(1.60, .872, .13, .078), hoodEdge='slotU', bootEdge='tailU', ridge=(-2.12, -1.0), front=front_lines, rear=rear_lines, glass=glass,
               wingF=[('slotD', 'hole'), ('slotE', 'hole'), ('slotU', 'hole')], wingR=[('tailU', 'hole'), ('tailE', 'hole'), ('tailD', 'hole')], noseF=[('slotD', 'hole'), (mid(0, .74, .50), 'mid'), ('mouth', 'hole'), (mid(0, .30, .10), 'mid')], tailR=[(mid(L, .3, .52), 'mid'), ('plate', 'hole'), (mid(L, .55, 1.0), 'mid'), ('tailD', 'hole')])
    return dict(plan=plan, sk=sk, cab=cab, top=top, hood=hood, z=z, X=X, XT=XT, creases=[c1, c2], guides=[lo, hi], A=A, L=L, cut=cut, hi=hi)

def vent(s): X, z = s['X'], s['z']; return rounded([(X(.775), .530), (X(.830), .535), (z(-2.00), .290), (X(.790), .268)], .02)
def front_lines(s, ln):
    X, z, cu = s['X'], s['z'], s['cu']; ln['slotU'] = bend([(0, .752), (X(.45), .752), (X(.75), .752), (z(-1.84), .756), (z(-1.76), .757)], 90)
    ln['slotD'] = rounded([(-.02, .720), (X(.375), .720), (X(.425), .652), (z(-1.76), .666)], [0, .03, .03, 0], closed=False); ln['slotE'] = cu((-1.905, .63), (-1.865, .78))
    ln['mouth'] = rounded([(-.05, .580), (X(.50), .580), (X(.665), .500), (X(.690), .300), (X(.610), .246), (-.05, .246)], [0, .06, .05, .05, .05, 0], closed=False); ln['vent'] = vent(s)
def rear_lines(s, ln):
    XT, z, cu, L = s['XT'], s['z'], s['cu'], s['L']; ln['tailU'] = bend([(z(1.80), .874), (z(1.90), .878), (XT(.72), .884), (XT(.45), .885), (L, .885)], 90); ln['tailD'] = bend([(z(1.80), .782), (z(1.90), .784), (XT(.72), .787), (XT(.45), .787), (L, .787)], 90); ln['tailE'] = cu((1.885, .74), (1.925, .92))
    ln['val'] = rounded([(z(1.68), .285), (XT(.86), .30), (XT(.70), .385), (L+.02, .395)], [0, .10, .08, 0], closed=False); ln['plate'] = rounded([(L+.05, .490), (XT(.262), .490), (XT(.282), .618), (L+.05, .618)], [0, .02, .02, 0], closed=False)
def glass(s):
    cab = s['cab']; t, q = cab.ctl, cab.S*.838; w0, w1, uB, uC, uD = t(2.72), t(3.10), t(5.17), t(6.95), t(7.98)
    return dict(ws=rounded([(0, -.2), (w0+.022, -.2), (w0-.012, q+.012), (0, q+.022)], [0, 0, .05, 0], closed=False), bl=rounded([(cab.L, -.2), (t(9.0), -.2), (t(9.12), q-.005), (cab.L, q+.008)], [0, 0, .06, 0], closed=False),
                sides=[rounded([(uD-.01, -.2), (uD-.004, .012), (uD+.008, .046), (uD-.205, q-.022), (w1+.40, q+.002), (w1+.045, q-.005), (w1-.006, -.2)], [0, .006, .016, .05, .9, .05, 0], closed=False)], posts=[(uB, uB+.012, .058), (uC, uC-.050, .026)], smooth=(t(8.0), t(9.4)))

@decal
def squares(c, sk, y, us, st, part, lift=.0018, size=SQ, first=0, look=None, depth=None):
    """Checker squares: two rows of quads. y(u): their upper edge, us: left edges along the car. depth: metres under the skin (in a lamp) instead of lift on it."""
    d = lift if depth is None else -depth; a = np.repeat(us, 1); i = np.arange(len(a)); P = []; N = []
    for r in (0, 1):
        k = (i+r+first) % 2 == 0; u0 = a[k]; u1 = u0+size*np.sign(a[-1]-a[0]); m = (u0+u1)/2; t = y(m)-size*r; q = [(u0, t-size), (u1, t-size), (u1, t), (u0, t)]; p = np.stack([sk.P(*e)+sk.N(*e)*d for e in q], 1); n = np.stack([sk.N(*e) for e in q], 1); P += [p[:, [0, 1, 2]], p[:, [0, 2, 3]]]; N += [n[:, [0, 1, 2]], n[:, [0, 2, 3]]]
    c.tri(np.concatenate(P), np.concatenate(N), st, part)

def lamp_checker(c, sk, uu, y0, st, off, depth, part='lights', size=.037, gap=.004, high=.010, inward=None):
    """The same checker as light: rounded blocks, every other one shining. uu: middles along the car, y0: middle of the pair of rows."""
    depth = -.010 if c.lo else depth
    for i, u in enumerate(uu):
        for r in (0, 1):
            y = y0(u)+(size/2 if r == 0 else -size/2); on = (i+r) % 2 == 0; s = size-gap; P, N = sk.P(u, y), sk.N(u, y); d = unit(N*F((1, .5, 1))+F((0, 0, inward))*.35); t = unit(np.cross((0, 1, 0), d)); v = np.cross(d, t)
            if not on: continue
            if c.lo:
                if on: c.cap([P-N*depth+d*high+t*a*s*.52+v*b*s*.52 for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], d, st, part)
                continue
            b = rrect(s, s, .006, 2); e = lambda k, x: P-N*depth+t*b[:, :1]*k+v*b[:, 1:]*k+d*x; c.grid(np.stack([e(1, 0), e(1, high*.75), e(.88, high)]), st if on else off, part, 40, wv=True); c.cap(e(.88, high), d, st if on else off, part)

def front(c, s):
    sk, z, X, L, ln = s['sk'], s['z'], s['X'], s['L'], s['ln']; D3 = (0, 0, 1); sl = Loop(between([(ln['slotD'], 'hole'), (ln['slotE'], 'hole'), (ln['slotU'], 'hole'), (ln['c0'], 'mid')])); c.recess(sk, sl, .010, .040, GLOSSB, GLOSSB, 'lights')
    ue = float(np.interp(.70, ln['slotE'][:, 1], ln['slotE'][:, 0])); xi = X(.445); n = round((ue-.034-xi)/.039); uu = xi+.039*np.arange(n); ym = lambda u: np.interp(u, *ln['slotU'].T)-.0465; lamp_checker(c, sk, uu, ym, LED, Style('#17181b', METAL, .75), .036, inward=-1.0, size=.039)
    if c.hi:
        div = seg((X(.415), .5), (X(.415), .85), 9); c.panel(Off(sk, -.0015), [Loop(between([(ln['slotD'], 'hole'), (ln['slotE'], 'hole'), (ln['slotU'], 'hole'), (div, 'hole')]))], LENSS, 'lights', even(xi, ue, .06), [.70], edge=False)
    # mouth: a checker of dark tiles in front of the honeycomb
    c.recess(sk, Loop(between([(seg((0, .70), (0, .1), 9), 'mid'), (ln['mouth'], 'hole')])), .010, .070, BLACK, GRILL, 'bumperF', dirv=D3, tilt=.012); c.recess(sk, closed(ln['vent'], hole=False), .010, .060, SATIN, BLACK, 'bumperF', dirv=unit((-.25, 0, 1)), tilt=.006)
    if c.hi:
        g = .056; poly = [np.concatenate([ln['mouth'], [[-.05, .246], [-.05, .58]]])]
        for r in range(6):
            y = .560-g*r
            for k in range(14):
                x = g*k
                if (r+k) % 2 or not inside([(X(x+dx*g*.5)+(0 if x+dx*g*.5 > 0 else x+dx*g*.5), y+dy*g*.5) for dx in (-1.15, 1.15) for dy in (-1.1, 1.1)], poly).all(): continue
                p = sk.P(X(x), y); zz = p[2]+.030; e = g*.47; c.box((max(0, x-e), y-e, zz), (x+e, y+e, zz+.03), Style('#1b1c1f', MATTE, .78), 'bumperF')
        letters(c, 'FARE ENOUGH', .017, (0, .650, 0), CHROME, 'bumperF', right=(-1, 0, 0), space=1.5, look=on_skin(sk))
        patch(c, sk, rounded([(z(-1.950), .600), (z(-1.875), .606), (z(-1.875), .621), (z(-1.950), .615)], .005, 3), Style('#d9780f', MATTE, .9), 'bumperF')
    # hoop: low, slim, black
    B = Style('#141518', METAL, .62); r = .024; zf = -2.42
    if c.hi:
        c.tube(bend([(.30, .245, -2.24), (.315, .245, -2.37), (.335, .30, zf), (.352, .42, zf), (.362, .545, zf), (.350, .600, zf), (.27, .608, zf), (.15, .608, zf), (0, .608, zf)], 22), r, B, 'bumperF', 9); c.tube([(0, .315, zf+.012), (.20, .315, zf+.012), (.338, .315, zf+.006)], r*.72, B, 'bumperF', 7)
        c.tube([(0, .47, zf+.004), (.20, .47, zf+.004), (.350, .47, zf+.002)], r*.72, B, 'bumperF', 7); c.tube([(.352, .52, zf), (.352, .52, -2.24)], .016, B, 'bumperF', 6)
        zp = zf-.026; board(c, 'TLC 112', (0, .312, zp), .38, .088, -1, 'bumperF')      # its plate hangs on the lower tube
    else: c.tube([(.33, .27, -2.30), (.335, .30, zf), (.362, .62, zf), (0, .64, zf)], r, B, 'bumperF', 4)
    # splitter
    u = np.linspace(0, z(-1.76), 15 if c.hi else 5); p = sk.P(u, sk.yb(u)); m = sk.M.n_(u); n = np.stack([m[:, 0], 0*u, m[:, 1]], -1); p[:, 1] = .150; blade(c, p, n, np.interp(u, [0, X(.55), X(.8), u[-1]], [.040, .045, .050, .026]), CARB, 'bumperF')
    c.grid(np.stack([p+F((0, .015, 0))-n*.012, p*F((1, 0, 1))+F((0, 1, 0))*(sk.yb(u)+.004)[:, None]-n*.012], 1), BLACK, 'bumperF', look=lambda p: p*[1, 0, 1])

def rear(c, s):
    sk, z, XT, L, ln = s['sk'], s['z'], s['XT'], s['L'], s['ln']; ue = float(np.interp(.83, ln['tailE'][:, 1], ln['tailE'][:, 0])); xi = XT(.40); sl = Loop(between([(ln['tailD'], 'hole'), (ln['cL'], 'mid'), (ln['tailU'], 'hole'), (ln['tailE'], 'hole')])); c.recess(sk, sl, .010, .038, GLOSSB, GLOSSB, 'lights')
    q = ln['tailU'][np.argsort(ln['tailU'][:, 0])]; ym = lambda u: np.interp(u, *q.T)-.0485; n = round((xi-ue-.034)/.0395); uu = xi-.0395*np.arange(n); lamp_checker(c, sk, uu, ym, REDL, Style('#2a0608', MATTE, .9), .034, inward=1.0, size=.0395)
    if c.hi:
        div = seg((XT(.375), .7), (XT(.375), .95), 9); c.panel(Off(sk, -.0015), [Loop(between([(ln['tailD'], 'hole'), (div, 'hole'), (ln['tailU'], 'hole'), (ln['tailE'], 'hole')]))], tint(LENSS, '#ff8a80'), 'lights', even(ue, xi, .06), [.835], edge=False)
        letters(c, 'FARE ENOUGH', .024, (0, .838, 0), CHROME, 'lights', space=1.35, fit=.60, look=lambda p: sk.P(L-p[:, 0], p[:, 1])-F((0, 0, .033))); patch(c, sk, rounded([(XT(.80), .425), (XT(.62), .432), (XT(.62), .448), (XT(.80), .441)], .005, 3), Style('#8a0d0b', MATTE, .92), 'bumperR')
    zz = float(sk.P(L, .554)[2]); c.recess(sk, Loop(between([(ln['plate'], 'hole'), (seg((L, .3), (L, .9), 9), 'mid')])), .010, .030, SATIN, SATIN, 'bumperR', dirv=(0, 0, -1)); number(c, sk, .554, 'TLC 112', L)
    x = np.linspace(0, .40, 5 if c.hi else 2); zt = float(sk.P(L, .335)[2]); c.grid(np.stack([np.stack([x, 0*x+.150, 0*x+1.62], -1), np.stack([x, 0*x+.20, 0*x+1.90], -1), np.stack([x, 0*x+.325, 0*x+zt-.02], -1)]), SATIN, 'bumperR', look=(0, -1, .3))
    for x in (.10, .28) if c.hi else ():
        G = F([[(x+e, .152, 1.72), (x+e, .158, 2.0), (x+e, .205, zt-.012), (x+e, .30, zt+.004)] for e in (-.0035, .0035)]); T = F([[(x+e, .20, 1.72), (x+e, .23, 2.0), (x+e, .30, zt-.03), (x+e, .32, zt-.01)] for e in (-.0035, .0035)]); c.grid(np.stack([T[0], G[0], G[1], T[1]], 1), GLOSSB, 'bumperR', 30)
    pipes(c, (.50,), .285, lambda x: sk.P(XT(x), .30)[2]+.02, r=.050)

def sign(c, s, top=1.655, w=.34, z0=.10, z1=.255, words=('FARE ENOUGH', 'NO CHANGE')):
    """Slim lit box on two rails."""
    R = s['cab'].R; y0 = float(R(0, .18))+.030; H = top-y0; GL = Style('#ffdf9e', GLOW, .5, .42); c.piv['extra'] = [0, round(y0-.03, 3), (z0+z1)/2]
    if c.lo: return c.box((0, y0, z0), (w, top, z1), GL, 'extra', taper=(.93, .62))
    b = lambda k, ez, r=.030: rrect(2*w*k, (z1-z0)*ez, min(r, (z1-z0)*ez*.42), 4); zc = (z0+z1)/2; lev = [(0, 1.0, 1.0), (H*.10, 1.0, 1.0), (H*.90, .955, .66), (H*.975, .935, .56), (H, .90, .44)]
    G = np.stack([np.stack([q[:, 0], np.full(len(q), y0+h), zc+q[:, 1]], -1) for h, k, e in lev for q in [b(k, e)]]); c.grid(G[1:3], GL, 'extra', 60, wv=True, mirror=False); c.grid(G[:2], GLOSSB, 'extra', 60, wv=True, mirror=False); c.grid(G[2:], GLOSSB, 'extra', 60, wv=True, mirror=False); c.cap(G[-1], (0, 1, 0), GLOSSB, 'extra', False)
    for f, t in ((-1, words[0]), (1, words[1])): a, b_ = F((0, y0+H*.10, zc+f*(z1-z0)/2)), F((0, y0+H*.90, zc+f*(z1-z0)*.33)); up = unit(b_-a); n = F((0, 0, f)); letters(c, t, H*.40, (a+b_)/2+F((0, .0, f*.0016)), Style('#141416', MATTE, .4), 'extra', right=(f, 0, 0), up=up, fit=2*w*.84, space=1.10, bold=.028)
    c.box((w*.62, y0-.030, z0-.03), (w*.70, y0+.002, z1+.03), SATIN, 'extra')      # rails

def fittings(c, s):
    sk, cab, z, XT, L, top = s['sk'], s['cab'], s['z'], s['XT'], s['L'], s['top']; mirror(c, (.925, 1.045, -.545), (.820, .985, -.600), piv=(.79, .95, -.60), top=GLOSSB); ducktail(c, sk, L, XT(.64), piv=(0, .98, 2.05), high=.026, chord=.10, st=PAINTS); sign(c, s)
    c.piv.update(doorR=[.885, .62, -.85], doorL=[-.885, .62, -.85], bumperF=[-.86, .38, -1.90], bumperR=[-.86, .42, 1.93], hood=[0, .985, -.99], trunk=[0, 1.035, 1.76], lights=[0, .70, -2.25]); c.meta.update(lamps=[[-.62, .70, -2.28], [.62, .70, -2.28]], tails=[[-.60, .835, 2.28], [.60, .835, 2.28]])
    if c.lo: c.grid(F([[(a, .93, -.86), (a, .60, -.4), (a, .60, 1.1), (a, 1.0, 1.55)] for a in (0, .75)]), CLOTH, 'shell', look=(0, 1, 0)); return
    belt_seal(c, s); wipers(c, s); BAY = tint(PAINTS, '#707070', gloss=.5); tub(c, top, -2.02, -.90, .52, .55, .22, BAY); engine(c, top, -1.42, col='#7a7d82'); tub(c, top, 1.80, 2.14, .56, .52, .42, CLOTH)
    cabin(c, glass=cab.base(np.linspace(0, cab.ctl(2.75), 12)), floor=.215, cowl=(-.76, .955), shelf=(1.66, 1.02), w=.74, seat_z=-.30, back=1.08, seat_h=.80); beam(c, .50, -2.12, w=.60); beam(c, .52, 2.17); ends(c, (-2.05, .19, .70), (2.10, .24, .88), BAY)
    import dummy; dummy.put(c, 'shell', (-.37, .425, -.11), (-.37, .88, -.20), lean=24, s=.97, suit='#23262b', helmet='#15161a', accent='#d3a62c', floor=.225)

def checkers(c, s):
    """The vinyl belt under the shoulder line, on wing, doors and quarter panel."""
    if c.lo: return
    sk, z, ln, hi = s['sk'], s['z'], s['ln'], s['hi']; y = lambda u: hi(u)-.012; g = .004
    for a, b in ((z(-1.862), z(-1.70)), (z(1.72), z(1.885))): k = int((b-a)//SQ); squares(c, sk, y, a+SQ*np.arange(k), PAINT2S, 'shell', first=1)
    at = lambda k, q: float(np.interp(q, *ln[k][np.argsort(ln[k][:, 1])][:, [1, 0]].T)); dF, dR, dQ = (at(k, .77) for k in ('doorF', 'doorR', 'doorQ')); (z1, y1, r1), (z2, y2, r2) = s['A']; n0 = 0
    for a, b, part in ((z(z1+r1*.86)+.02, dF, 'shell'), (dF, dR, 'doorR'), (dR, dQ, 'shell')):
        k = int((b-a-2*g)//SQ); o = (b-a-k*SQ)/2; us = a+o+SQ*np.arange(k); squares(c, sk, y, us, PAINT2S, part, first=n0); n0 += k

def meter(lo=False):
    s = shape(); c = Car('meter_lo' if lo else 'meter', lo, fine=.12, r=.37, r2=.37, track=1.58, zF=-1.36, zR=1.36); body(c, s, top=PAINT2S, extraF=[] if lo else [vent(s)]); front(c, s); rear(c, s); under(c, s, (.55, .54), skirt=CARB)
    br = Style('#6f5a3a', METAL, .62); wheel(c, True, .282, .262, spokes=7, twin=(0, 0), sw=(.050, .030), dish=.050, face=br, lip=Style('#8f7a55', METAL, .8), cal='#b3261a', disc=.186); wheel(c, False, .282, .285, spokes=7, twin=(0, 0), sw=(.050, .030), dish=.070, face=br, lip=Style('#8f7a55', METAL, .8), cal='#b3261a', disc=.180); fittings(c, s); checkers(c, s); return c
if __name__ == '__main__': run(meter)
