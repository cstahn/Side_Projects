"""FARE ENOUGH: a taxi that has had enough. A modern four-door saloon turned street racer, built with kit_b and car_saloon_common.
THE IDEA: the checker belt of a cab runs round the whole car as thin vinyl in the second colour, and where it reaches the lamps its squares light up: a checker of light, white in front, red from corner to corner behind.
Yellow below, black above: roof, pillars and boot lid in the second colour. The body ends high behind the rear wheels, so the tyres stand free.
Behind it is a proper saloon: upright rear window, long flat boot with a sharp edge, square corners; the dark tiles of the grille come back beside the number plate, two flat pipes below.
The grille is a checker too, dark on dark. A slim lit sign on the roof says what it thinks. A low hoop in front has moved a few queues along.
  /opt/bvenv/bin/python tools/blender/car_meter.py out.bin [--ao0] [--nolo] [--count] [--facing]"""
from car_saloon_common import *

SQ = .036      # one square of the checker belt
EDGE = Style('#8b8f95', METAL, .62)      # the two hard edges round the tail lamp

def shape():
    plan = Plan([(0, -2.315), (.30, -2.31), (.58, -2.265), (.80, -2.125), (.895, -1.80), (.940, -1.40), (.915, -1.02), (.893, -.62), (.888, 0), (.896, .50), (.934, .95), (.988, 1.28), (.994, 1.64), (.962, 1.98), (.885, 2.215), (.62, 2.315), (.30, 2.332), (0, 2.332)])
    z = lambda v: float(plan.at_z(v)); X = lambda x: plan.at_x(x); XT = lambda x: plan.at_x(x, True); L = plan.L
    hood = ridge([(-2.3, .34), (-1.9, .40), (-1.4, .47), (-1.0, .53), (-.8, .56)], [(-2.5, 0), (-2.30, 0), (-2.12, .10), (-1.9, .24), (-1.35, .24), (-1.05, .10), (-.90, 0), (-.8, 0)], .20, .02)
    top = crown(centre=[(-2.42, .795), (-2.25, .820), (-2.0, .872), (-1.6, .925), (-1.2, .965), (-.9, .985), (-.5, .997), (0, 1.005), (.6, 1.018), (1.1, 1.035), (1.5, 1.045), (1.9, 1.045), (2.15, 1.050), (2.38, 1.066)],
                drop=[(-2.4, .045), (-2.0, .040), (-1.6, .024), (-1.2, .022), (-.8, .04), (-.3, .05), (.4, .055), (1.0, .050), (1.5, .045), (2.0, .036), (2.35, .030)], X=[(-2.4, .80), (-1.9, .84), (-1.4, .88), (-.5, .875), (.4, .88), (1.2, .91), (1.8, .90), (2.3, .84)], p=[(-2.4, 2.4), (-1.4, 3.0), (-.7, 5), (0, 6.5), (.6, 5.5), (1.3, 3.8), (2.3, 3.4)], feats=[hood, lambda x, zz: .014*bell((F(zz)-1.45)/.95)*bell((np.abs(x)-.815)/.20)])
    st = [0, X(.62), z(-1.75), z(-1.36), z(-.75), z(0), z(.55), z(1.0), z(1.36), z(1.85), XT(.62), L]; row = lambda *v: list(zip(st, [a/100 for a in v]))
    #            nose .62  -1.75 -1.36 -.75  0    .55   1.0  1.36  1.85  .62   tail
    rows = [(0,   row(7.0, 7.0, 6.0, 5.0, 6.0, 7.0, 7.0, 6.5, 4.0, 7.0, 7.0, 7.0)),
            (.12, row(2.5, 2.5, 2.0, 2.0, 2.6, 3.2, 3.2, 3.0, 1.6, 2.6, 2.6, 2.6)),
            (.30, row(0.0, 0.0, 0.5, 0.5, 2.8, 3.6, 3.4, 2.2, 0.4, 0.4, 0.4, 0.4)),
            (.52, row(0.6, 0.6, 0.0, 0.0, 1.0, 1.4, 1.2, 0.4, 0.0, 0.0, 0.0, 0.0)),
            (.74, row(2.0, 1.8, 1.0, 0.4, 0.0, 0.0, 0.0, 0.0, 0.0, 0.8, 1.6, 1.6)),
            (.90, row(3.2, 3.0, 2.6, 2.2, 1.3, 1.3, 1.4, 1.7, 2.2, 2.8, 2.4, 2.2)),
            (1,   row(4.0, 4.0, 5.0, 5.0, 3.2, 3.1, 3.2, 4.0, 5.2, 4.0, 1.8, 1.4))]
    # shoulder line: starts at the upper edge of the head lamp, ends at the upper edge of the tail lamp; the checkers hang below it
    hi = cf([(0, .742), (X(.45), .742), (z(-1.95), .748), (z(-1.4), .765), (z(-.9), .778), (z(-.3), .792), (z(.4), .812), (z(1.0), .832), (z(1.5), .856), (z(1.95), .888), (XT(.5), .898), (L, .898)], (0, L))
    lo = cf([(0, .31), (z(-1.8), .30), (z(-.9), .305), (z(-.3), .325), (z(.3), .365), (z(.9), .43), (z(1.4), .50), (z(1.9), .52), (XT(.6), .52), (L, .52)], (0, L))
    c1 = crease(hi, [(z(-1.12), 0), (z(-.98), .12), (z(-.80), .30), (z(-.3), .40), (z(.3), .42), (z(.8), .38), (z(1.05), .20), (z(1.22), 0)], .15, .006)
    c2 = crease(lo, [(z(-1.0), 0), (z(-.86), .22), (z(-.4), .46), (z(.4), .46), (z(.86), .26), (z(1.0), 0)], .15, .009)
    c3 = crease([(0, .776), (L, .776)], [(z(1.72), 0), (z(1.84), 0), (z(1.97), .52), (XT(.80), .86), (XT(.4), .92), (L, .92)], .13, .0045); c4 = crease(lo, [(z(1.70), 0), (z(1.84), 0), (z(1.98), .30), (XT(.8), .45), (L, .45)], .11, .007)      # sharp shelf under the lamps, a second fold above the diffuser
    A = [(-1.36, .378, .400), (1.36, .378, .403)]
    sk = Skin(plan, bottom=[(0, .165), (z(-1.8), .165), (z(-.8), .175), (z(.6), .18), (z(1.0), .182), (z(1.22), .20), (z(1.46), .325), (z(1.66), .450), (z(1.80), .545), (z(1.95), .580), (XT(.82), .580), (XT(.735), .570), (XT(.665), .520), (XT(.600), .400), (XT(.40), .380), (L, .380)], rows=rows, top=top,
              ra=[(0, .03), (X(.62), .035), (z(-1.75), .036), (z(-1.36), .034), (z(-.7), .03), (z(.4), .03), (z(1.3), .042), (z(1.9), .022), (L, .013)], rb=[(0, .05), (X(.62), .06), (z(-1.36), .07), (z(-.7), .035), (z(.4), .035), (z(1.3), .070), (z(1.9), .036), (L, .018)],
              feats=[c1, c2, c3, c4]+[f for a in A for f in (arch_swell(*a, .006, .22), arch_lip(*a, .005))])
    roof = crown(centre=[(-.25, 1.375), (-.08, 1.416), (.15, 1.442), (.45, 1.446), (.85, 1.426), (1.36, 1.352)], drop=.040, X=.6, p=2.5)
    cab = Cab(base=[(0, -.960), (.32, -.940), (.60, -.850), (.745, -.640), (.792, -.34), (.805, .06), (.800, .46), (.782, .88), (.750, 1.25), (.672, 1.51), (.37, 1.635), (0, 1.655)],
              top=[(0, -.15), (.25, -.14), (.46, -.095), (.555, .0), (.592, .15), (.602, .34), (.598, .54), (.588, .77), (.566, .99), (.490, 1.155), (.25, 1.215), (0, 1.222)], body=top, roof=roof, S=.46, bulge=.016)
    t = cab.ctl; e = (0, cab.L); cab.fo = cf([(0, .012), (t(7.2), .012), (t(7.8), .022), (t(8.35), .060), (t(8.75), .035), (t(9.3), .014), (cab.L, .012)], e); cab.fa = cf([(0, .02), (t(7.2), .02), (t(7.8), .04), (t(8.35), .16), (t(8.75), .08), (t(9.3), .03), (cab.L, .02)], e)
    mid = lambda u, a, b: seg((u, a), (u, b), 9)
    cut = dict(doorF=(((-.815, .19), (-.83, .35), (-.855, .55), (-.858, .74), (-.850, .84)), -.585, -.81), doorR=(((.105, .19), (.12, .45), (.13, .72), (.13, .86)), .125, .13), doorQ=(((.868, .19), (.868, .38), (.895, .55), (.975, .72), (1.02, .86)), 1.085, 1.065),
               hood=[(.58, -.66), (.715, -.87), (.750, -1.2), (.762, -1.5), (.735, -1.80), (.695, -2.00)], hoodEnd=(.675, .70), boot=[(.56, 1.545), (.695, 1.65), (.752, 1.82), (.760, 2.02), (.752, 2.15)], bootEnd=(.745, .80), hoodR=[(-.02, -1.030), (.20, -1.027), (.45, -.985), (.66, -.885), (.80, -.76)], bootF=[(-.02, 1.712), (.30, 1.696), (.56, 1.632), (.73, 1.52), (.82, 1.38)],
               bcutF=((-1.65, .52), (-1.73, .56), (-1.79, .61), (-1.845, .69)), bcutR=((1.64, .52), (1.74, .605), (1.835, .69), (1.880, .87)), handF=(-.115, .848), handR=(.735, .866), rise=.008, flap=(1.56, .905, .13, .070), hoodEdge='slotU', bootEdge='tailU', ridge=(-2.12, -1.0), front=front_lines, rear=rear_lines, glass=glass,
               wingF=[('slotD', 'hole'), ('slotE', 'hole'), ('slotU', 'hole')], wingR=[('tailU', 'hole'), ('tailE', 'hole'), ('tailD', 'hole')], noseF=[('slotD', 'hole'), (mid(0, .74, .50), 'mid'), ('mouth', 'hole'), (mid(0, .30, .10), 'mid')], tailR=[(mid(L, .4, .56), 'mid'), ('plate', 'hole'), (mid(L, .60, 1.0), 'mid'), ('tailD', 'hole')])
    return dict(plan=plan, sk=sk, cab=cab, top=top, hood=hood, z=z, X=X, XT=XT, creases=[c1, c2, c3, c4], guides=[lo, hi], A=A, L=L, cut=cut, hi=hi)

def vent(s): X, z = s['X'], s['z']; return rounded([(X(.775), .530), (X(.830), .535), (z(-2.00), .290), (X(.790), .268)], .02)
def front_lines(s, ln):
    X, z, cu = s['X'], s['z'], s['cu']; ln['slotU'] = bend([(0, .752), (X(.45), .752), (X(.75), .752), (z(-1.84), .756), (z(-1.76), .757)], 90)
    ln['slotD'] = rounded([(-.02, .720), (X(.375), .720), (X(.425), .652), (z(-1.76), .666)], [0, .03, .03, 0], closed=False); ln['slotE'] = cu((-1.905, .63), (-1.865, .78))
    ln['mouth'] = rounded([(-.05, .580), (X(.50), .580), (X(.665), .500), (X(.690), .300), (X(.610), .246), (-.05, .246)], [0, .06, .05, .05, .05, 0], closed=False); ln['vent'] = vent(s)
def rear_lines(s, ln):
    XT, z, cu, L = s['XT'], s['z'], s['cu'], s['L']; ln['tailU'] = bend([(z(1.76), .896), (z(1.90), .900), (XT(.78), .904), (XT(.45), .905), (L, .905)], 90); ln['tailD'] = bend([(z(1.76), .794), (z(1.90), .792), (XT(.78), .790), (XT(.45), .790), (L, .790)], 90); ln['tailE'] = cu((1.850, .74), (1.890, .95))
    ln['val'] = rounded([(XT(.690), .28), (XT(.605), .488), (L+.02, .496)], [0, .045, 0], closed=False); ln['plate'] = rounded([(L+.05, .540), (XT(.560), .540), (XT(.605), .702), (L+.05, .702)], [0, .03, .03, 0], closed=False)      # a dark field with the plate in its middle
def glass(s):
    cab = s['cab']; t, q = cab.ctl, cab.S*.838; w0, w1, uB, uC, uD = t(2.72), t(3.10), t(5.17), t(6.95), t(7.86)
    return dict(ws=rounded([(0, -.2), (w0+.022, -.2), (w0-.012, q+.012), (0, q+.022)], [0, 0, .05, 0], closed=False), bl=rounded([(cab.L, -.2), (t(8.70), -.2), (t(8.84), q-.002), (cab.L, q+.012)], [0, 0, .045, 0], closed=False),
                sides=[rounded([(uD-.01, -.2), (uD-.004, .012), (uD+.008, .046), (uD-.205, q-.022), (w1+.40, q+.002), (w1+.045, q-.005), (w1-.006, -.2)], [0, .006, .016, .05, .9, .05, 0], closed=False)], posts=[(uB, uB+.012, .058), (uC, uC-.050, .026)], smooth=(t(7.9), t(9.1)), paint=PAINT2S)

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
    ue = float(np.interp(.70, ln['slotE'][:, 1], ln['slotE'][:, 0])); xi = X(.445); n = round((ue-.034-xi)/.039); uu = xi+.039*np.arange(n); ym = lambda u: np.interp(u, *ln['slotU'].T)-.0465; lamp_checker(c, sk, uu, ym, LED, Style('#17181b', METAL, .75), .036, inward=-1.0, size=.039); glow_line(c, 'lampLine', sk.P(uu, ym(uu)), 6)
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
    """The checker of light from corner to corner, under it a shelf, a dark field with tiles and the plate, a diffuser and two flat pipes."""
    sk, z, XT, L, ln = s['sk'], s['z'], s['XT'], s['L'], s['ln']; ue = float(np.interp(.845, ln['tailE'][:, 1], ln['tailE'][:, 0])); sl = Loop(between([(ln['tailD'], 'hole'), (ln['cL'], 'mid'), (ln['tailU'], 'hole'), (ln['tailE'], 'hole')])); c.recess(sk, sl, .010, .034, GLOSSB, GLOSSB, 'lights')
    q0, q1 = (ln[k][np.argsort(ln[k][:, 0])] for k in ('tailU', 'tailD')); ym = lambda u: (np.interp(u, *q0.T)+np.interp(u, *q1.T))/2; n = 25 if c.hi else 13; e = (L-ue-.018)/(n+.5); sz = .0475; g = np.linspace(L, ue+.03, 20); glow_line(c, 'tailLine', sk.P(g, ym(g))+F((0, 0, .004)))
    for i in range(n+1):      # every other square shines; the first one stands on the middle of the car, one half on each side
        u = L-e*i-(e/4 if i == 0 else 0); r = -1 if i % 2 else 1; y = float(ym(u))+r*sz/2; h, w = sz/2-.002, e/2-.002; N = sk.N(u, y); D = N*(.018 if c.hi else -.022)
        def f(k, d): x0, x1 = (L, L-w*k) if i == 0 else (u+w*k, u-w*k); return np.stack([sk.P(a, y+b*h*k)-D+N*d for a, b in ((x0, -1), (x1, -1), (x1, 1), (x0, 1))])
        c.cap(f(.86, 0), N, REDL, 'lights')
        if c.hi: c.grid(np.stack([f(1, -.012), f(.86, 0)]), tint(REDL, '#c01410'), 'lights', 20, wv=True, mask=None if i else [[1, 1, 1, 0]])
    if c.hi:
        c.panel(Off(sk, -.0015), [Loop(between([(ln['tailD'], 'hole'), (ln['cL'], 'mid'), (ln['tailU'], 'hole'), (ln['tailE'], 'hole')]))], tint(LENSS, '#ff8a80'), 'lights', even(ue, L, .08), [.85], edge=False); v = np.linspace(L+.004, ue+.075, 16); vb = lambda q, d, st: c.bead(sk, np.stack([v, np.interp(v, *q.T)+d], -1), .004, .009, .018, st, 'bumperR', prof=[(-.0045, 0), (-.0045, .008), (-.002, .012), (.002, .012), (.0045, .008), (.0045, 0)]); vb(q1, -.0075, EDGE)      # a blade along the lower edge of the lamp: light on top, shadow below
        letters(c, 'FARE ENOUGH', .040, (0, .980, 0), Style('#d9a916', MATTE, .7), 'trunk', space=1.42, face='InterDisplay-ExtraBold', look=lambda p: sk.P(L-p[:, 0], p[:, 1])+sk.N(L-p[:, 0], p[:, 1])*.006); patch(c, sk, rounded([(XT(.585), .442), (XT(.40), .446), (XT(.40), .464), (XT(.585), .461)], .005, 2), Style('#d01a12', MATTE, .92), 'bumperR')
    c.recess(sk, Loop(between([(ln['plate'], 'hole'), (seg((L, .4), (L, .9), 9), 'mid')])), .010, .032, SATIN, BLACK, 'bumperR', dirv=(0, 0, -1), tilt=.006); number(c, sk, .621, 'TLC 112', L)
    if c.hi:      # the tiles of the grille again
        g = .046
        for r in range(3):
            for k in range(6, 13):
                x = g*k; y = .621+g*(1-r); 
                if (r+k) % 2 or x+g*.5 > .562+.045*(y-g*.5-.540)/.162: continue
                p = sk.P(XT(x), y); zz = p[2]-.030; a = g*.46; c.grid(F([[(x+i*a, y+j*a, zz) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(x+i*a*.84, y+j*a*.84, zz+.010) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]]), Style('#26272b', MATTE, .7), 'bumperR', 20, wv=True); c.cap([(x+i*a*.84, y+j*a*.84, zz+.010) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], (0, 0, 1), Style('#26272b', MATTE, .7), 'bumperR')
    zt = float(sk.P(L, .382)[2]); diffuser(c, .605, 1.78, zt-.055, .165, .375, fins=(.11, .225), lip=.280, high=.545); tips(c, (.445,), .354, zt+.062, seg=16, sq=(.105, .054))

def sign(c, s, top=1.655, w=.34, z0=.10, z1=.255, words=('FARE ENOUGH', 'NO CHANGE')):
    """Slim lit box on two rails."""
    R = s['cab'].R; y0 = float(R(0, .18))+.030; H = top-y0; GL = Style('#ffdf9e', GLOW, .5, .42); c.piv['extra'] = [0, round(y0-.03, 3), (z0+z1)/2]
    if c.lo: return c.box((0, y0, z0), (w, top, z1), GL, 'extra', taper=(.93, .62))
    b = lambda k, ez, r=.030: rrect(2*w*k, (z1-z0)*ez, min(r, (z1-z0)*ez*.42), 4); zc = (z0+z1)/2; lev = [(0, 1.0, 1.0), (H*.10, 1.0, 1.0), (H*.90, .955, .66), (H*.975, .935, .56), (H, .90, .44)]
    G = np.stack([np.stack([q[:, 0], np.full(len(q), y0+h), zc+q[:, 1]], -1) for h, k, e in lev for q in [b(k, e)]]); c.grid(G[1:3], GL, 'extra', 60, wv=True, mirror=False); c.grid(G[:2], GLOSSB, 'extra', 60, wv=True, mirror=False); c.grid(G[2:], GLOSSB, 'extra', 60, wv=True, mirror=False); c.cap(G[-1], (0, 1, 0), GLOSSB, 'extra', False)
    for f, t in ((-1, words[0]), (1, words[1])): a, b_ = F((0, y0+H*.10, zc+f*(z1-z0)/2)), F((0, y0+H*.90, zc+f*(z1-z0)*.33)); up = unit(b_-a); n = F((0, 0, f)); letters(c, t, H*.40, (a+b_)/2+F((0, .0, f*.0016)), Style('#141416', MATTE, .4), 'extra', right=(f, 0, 0), up=up, fit=2*w*.84, space=1.10, bold=.028)
    c.box((w*.62, y0-.030, z0-.03), (w*.70, y0+.002, z1+.03), SATIN, 'extra')      # rails

def fittings(c, s):
    sk, cab, z, XT, L, top = s['sk'], s['cab'], s['z'], s['XT'], s['L'], s['top']; mirror(c, (.925, 1.045, -.545), (.820, .985, -.600), piv=(.79, .95, -.60), top=GLOSSB, m=3); ducktail(c, sk, L, XT(.745), piv=(0, .98, 2.05), high=.028, chord=.10, st=PAINT2S, fade=.80, edge=EDGE); sign(c, s)
    c.piv.update(doorR=[.885, .62, -.85], doorL=[-.885, .62, -.85], bumperF=[-.86, .38, -1.90], bumperR=[-.86, .42, 1.93], hood=[0, .985, -.99], trunk=[0, 1.035, 1.69], lights=[0, .70, -2.25]); c.meta.update(lamps=[[-.62, .70, -2.28], [.62, .70, -2.28]], tails=[[-.62, .848, 2.30], [.62, .848, 2.30]])
    if c.lo: c.grid(F([[(a, .93, -.86), (a, .60, -.4), (a, .60, 1.1), (a, 1.0, 1.55)] for a in (0, .75)]), CLOTH, 'shell', look=(0, 1, 0)); return
    belt_seal(c, s); wipers(c, s); BAY = Style('#6f7379', MATTE, .45); tub(c, top, -2.02, -.90, .52, .55, .22, BAY); engine(c, top, -1.42, col='#7a7d82'); tub(c, top, 1.76, 2.16, .60, .56, .44, CLOTH)
    cabin(c, glass=cab.base(np.linspace(0, cab.ctl(2.75), 12)), floor=.215, cowl=(-.76, .955), shelf=(1.60, 1.02), bench=.52, w=.74, seat_z=-.30, back=1.08, seat_h=.80); beam(c, .50, -2.12, w=.60); beam(c, .52, 2.17); ends(c, (-2.05, .19, .70), (2.08, .53, .90), BAY, muffler=False, wr=.84); door_panel(c, sk, -.68, .02)
    import dummy; dummy.put(c, 'shell', (-.37, .425, -.11), (-.37, .88, -.20), lean=24, s=.97, suit='#23262b', helmet='#15161a', accent='#d3a62c', floor=.225)

def checkers(c, s):
    """The vinyl belt under the shoulder line, on wing, doors and quarter panel."""
    if c.lo: return
    sk, z, ln, hi = s['sk'], s['z'], s['ln'], s['hi']; y = lambda u: hi(u)-.012; g = .004
    for a, b in ((z(-1.862), z(-1.70)), (z(1.70), z(1.850))): k = int((b-a)//SQ); squares(c, sk, y, a+SQ*np.arange(k), PAINT2S, 'shell', first=1)
    at = lambda k, q: float(np.interp(q, *ln[k][np.argsort(ln[k][:, 1])][:, [1, 0]].T)); dF, dR, dQ = (at(k, .77) for k in ('doorF', 'doorR', 'doorQ')); (z1, y1, r1), (z2, y2, r2) = s['A']; n0 = 0
    for a, b, part in ((z(z1+r1*.86)+.02, dF, 'shell'), (dF, dR, 'doorR'), (dR, dQ, 'shell')):
        k = int((b-a-2*g)//SQ); o = (b-a-k*SQ)/2; us = a+o+SQ*np.arange(k); squares(c, sk, y, us, PAINT2S, part, first=n0); n0 += k

def meter(lo=False):
    s = shape(); c = Car('meter_lo' if lo else 'meter', lo, fine=.13, r=.37, r2=.37, track=1.58, zF=-1.36, zR=1.36); body(c, s, top=PAINT2S, boot=PAINT2S, extraF=[] if lo else [vent(s)]); front(c, s); rear(c, s); under(c, s, (.55, .54), skirt=CARB)
    br = Style('#6f5a3a', METAL, .62); wheel(c, True, .282, .262, spokes=7, twin=(0, 0), sw=(.050, .030), dish=.050, face=br, lip=Style('#a58c60', METAL, .8), cal='#b3261a', disc=.186, bolts=0, seg=40); c.tx = .805; wheel(c, False, .282, .312, spokes=7, twin=(0, 0), sw=(.050, .030), dish=.070, face=br, lip=Style('#8f7a55', METAL, .8), cal='#b3261a', disc=.180, bolts=0, seg=40); c.tx = .79; fittings(c, s); checkers(c, s); return c
if __name__ == '__main__': run(meter)
