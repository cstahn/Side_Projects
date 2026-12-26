"""Sedan pod: an everyday electric saloon of the 2020s that drives itself. Built with kit_b and car_saloon_common; car_taxi.py makes the cab out of the same body.
Its own face: one line of light that steps down towards the middle, on both sides in front, right across the car behind. Closed nose, slim low intake, open wheels, a flat sensor on the roof.
The law wants somebody at the wheel all the same: a crash-test dummy in a yellow helmet. Wheels, cabin, underside and plates come from kit_traffic.py.
  /opt/bvenv/bin/python tools/blender/car_sedan.py out.bin [--ao0] [--nolo] [--count] [--facing]"""
from car_saloon_common import *
import kit_traffic as T

def shape():
    plan = Plan([(0, -2.195), (.28, -2.19), (.55, -2.145), (.76, -2.01), (.848, -1.72), (.886, -1.32), (.876, -.95), (.868, -.55), (.868, 0), (.872, .50), (.886, .95), (.922, 1.26), (.922, 1.60), (.886, 1.88), (.810, 2.095), (.57, 2.185), (.28, 2.200), (0, 2.200)])
    z = lambda v: float(plan.at_z(v)); X = lambda x: plan.at_x(x); XT = lambda x: plan.at_x(x, True); L = plan.L
    hood = ridge([(-2.2, .34), (-1.8, .40), (-1.4, .46), (-1.1, .50)], [(-2.5, 0), (-2.16, 0), (-2.0, .08), (-1.8, .18), (-1.45, .16), (-1.25, .05), (-1.1, 0), (-1.0, 0)], .20, .03)
    top = crown(centre=[(-2.3, .785), (-2.1, .840), (-1.8, .905), (-1.45, .955), (-1.15, .985), (-.8, 1.000), (-.3, 1.008), (.3, 1.018), (.9, 1.036), (1.4, 1.056), (1.8, 1.058), (2.05, 1.062), (2.3, 1.082)],
                drop=[(-2.3, .045), (-1.9, .042), (-1.5, .030), (-1.1, .032), (-.7, .045), (0, .05), (.8, .050), (1.4, .045), (2.0, .038), (2.3, .034)], X=[(-2.3, .76), (-1.8, .80), (-1.3, .83), (-.5, .85), (.4, .855), (1.2, .85), (1.8, .84), (2.2, .78)], p=[(-2.3, 2.4), (-1.4, 3.0), (-.8, 5), (0, 6.5), (.6, 5.5), (1.3, 3.6), (2.2, 2.6)], feats=[hood])
    st = [0, X(.60), z(-1.70), z(-1.32), z(-.72), z(0), z(.55), z(.95), z(1.32), z(1.78), XT(.60), L]; row = lambda *v: list(zip(st, [a/100 for a in v]))
    #            nose .60  -1.70 -1.32 -.72  0    .55   .95  1.32  1.78  .60   tail
    rows = [(0,   row(8.0, 8.0, 6.0, 5.0, 5.5, 6.5, 6.5, 6.0, 4.0, 6.5, 6.5, 6.5)),
            (.12, row(3.0, 3.0, 2.0, 1.6, 2.2, 2.8, 2.8, 2.4, 1.4, 2.4, 2.4, 2.4)),
            (.30, row(0.5, 0.5, 0.5, 0.3, 2.0, 2.6, 2.4, 1.6, 0.3, 0.6, 0.6, 0.6)),
            (.52, row(0.0, 0.0, 0.0, 0.0, 0.6, 0.9, 0.8, 0.3, 0.0, 0.0, 0.0, 0.0)),
            (.74, row(2.2, 2.0, 1.0, 0.5, 0.0, 0.0, 0.0, 0.0, 0.2, 0.9, 1.6, 1.8)),
            (.90, row(4.4, 4.2, 2.8, 2.2, 1.4, 1.4, 1.5, 1.8, 2.2, 3.0, 3.0, 3.0)),
            (1,   row(6.0, 6.0, 5.0, 4.6, 3.4, 3.4, 3.5, 4.0, 4.8, 3.8, 1.8, 1.4))]
    hi = cf([(0, .705), (X(.45), .708), (z(-1.80), .728), (z(-1.3), .750), (z(-.6), .776), (z(0), .796), (z(.6), .818), (z(1.1), .838), (z(1.6), .858), (z(1.9), .872), (XT(.5), .880), (L, .880)], (0, L))
    lo = cf([(0, .30), (z(-1.6), .30), (z(-.8), .31), (z(-.2), .325), (z(.4), .36), (z(.9), .41), (z(1.4), .47), (z(1.9), .50), (L, .50)], (0, L))
    c1 = crease(hi, [(z(-1.10), 0), (z(-.95), .08), (z(-.75), .28), (z(-.2), .42), (z(.4), .44), (z(.85), .34), (z(1.05), .14), (z(1.18), 0)], .15, .006); c2 = crease(lo, [(z(-.98), 0), (z(-.84), .22), (z(-.4), .54), (z(.4), .54), (z(.84), .24), (z(.98), 0)], .14, .007)
    c3 = crease([(0, .798), (L, .798)], [(z(1.66), 0), (z(1.78), 0), (z(1.88), .40), (XT(.72), .66), (L, .70)], .14, .008)      # sharp shelf under the lamps
    A = [(-1.32, .352, .370), (1.32, .352, .370)]
    sk = Skin(plan, bottom=[(0, .185), (z(-1.7), .185), (z(-.8), .185), (z(.6), .19), (z(.98), .192), (z(1.18), .21), (z(1.42), .325), (z(1.64), .430), (z(1.84), .448), (XT(.76), .448), (XT(.66), .430), (XT(.57), .385), (L, .372)], rows=rows, top=top, ra=[(0, .045), (X(.60), .045), (z(-1.32), .036), (z(-.7), .03), (z(.4), .03), (z(1.3), .038), (z(1.8), .020), (L, .013)], rb=[(0, .07), (X(.60), .07), (z(-1.32), .07), (z(-.7), .035), (z(.4), .035), (z(1.3), .062), (z(1.8), .034), (L, .017)],
              feats=[c1, c2, c3]+[f for a in A for f in (arch_swell(*a, .004, .20), arch_lip(*a, .0035))])
    roof = crown(centre=[(-.32, 1.328), (-.10, 1.384), (.15, 1.412), (.45, 1.417), (.85, 1.394), (1.38, 1.312)], drop=.040, X=.57, p=2.5)
    cab = Cab(base=[(0, -1.130), (.30, -1.110), (.57, -1.015), (.705, -.79), (.758, -.45), (.778, -.01), (.780, .43), (.764, .87), (.732, 1.27), (.645, 1.575), (.36, 1.715), (0, 1.735)],
              top=[(0, -.17), (.23, -.16), (.43, -.115), (.525, -.01), (.565, .15), (.578, .34), (.576, .55), (.563, .79), (.540, 1.03), (.462, 1.205), (.235, 1.262), (0, 1.268)], body=top, roof=roof, S=.46, bulge=.016)
    t = cab.ctl; e = (0, cab.L); cab.fo = cf([(0, .012), (t(7.2), .012), (t(7.9), .020), (t(8.4), .055), (t(8.9), .030), (t(9.5), .014), (cab.L, .012)], e); cab.fa = cf([(0, .02), (t(7.2), .02), (t(7.9), .035), (t(8.4), .15), (t(8.9), .07), (t(9.5), .03), (cab.L, .02)], e); mid = lambda u, a, b: seg((u, a), (u, b), 9)
    cut = dict(doorF=(((-.810, .17), (-.825, .35), (-.850, .55), (-.858, .74), (-.850, .84)), -.63, -.82), doorR=(((.055, .17), (.07, .45), (.08, .72), (.08, .86)), .075, .08), doorQ=(((.868, .17), (.868, .38), (.892, .55), (.955, .72), (1.00, .87)), 1.075, 1.05),
               hood=[(.52, -.82), (.665, -1.03), (.700, -1.25), (.705, -1.5), (.670, -1.76), (.620, -1.92)], hoodEnd=(.600, .66), boot=[(.52, 1.60), (.645, 1.70), (.690, 1.83), (.696, 1.95), (.690, 2.04)], bootEnd=(.680, .80), hoodR=[(-.02, -1.195), (.20, -1.190), (.43, -1.145), (.62, -1.045), (.76, -.90)], bootF=[(-.02, 1.795), (.28, 1.780), (.53, 1.708), (.68, 1.60), (.78, 1.46)],
               bcutF=((-1.60, .50), (-1.67, .54), (-1.72, .585), (-1.755, .66)), bcutR=((1.58, .45), (1.67, .55), (1.75, .67), (1.795, .87)), handF=(-.155, .840), handR=(.700, .862), rise=.009, skirt=.215, flap=(1.47, .872, .115, .072), hoodEdge='slotU', bootEdge='tailU', ridge=(-2.02, -1.15), front=front_lines, rear=rear_lines, glass=glass,
               wingF=[('slotD', 'hole'), ('slotE', 'hole'), ('slotU', 'hole')], wingR=[('tailU', 'hole'), ('tailE', 'hole'), ('tailD', 'hole')], noseF=[('slotD', 'hole'), ('slotI', 'hole'), ('slotU', 'gap'), (mid(0, .76, .34), 'mid'), ('mouth', 'hole'), (mid(0, .27, .10), 'mid')], tailR=[(mid(L, .4, .58), 'mid'), ('plate', 'hole'), (mid(L, .61, 1.0), 'mid'), ('tailD', 'hole')])
    return dict(plan=plan, sk=sk, cab=cab, top=top, hood=hood, z=z, X=X, XT=XT, creases=[c1, c2, c3], guides=[lo, hi], A=A, L=L, cut=cut, hi=hi)

def front_lines(s, ln):
    X, z, cu = s['X'], s['z'], s['cu']; ln['slotU'] = bend([(-.02, .690), (X(.30), .690), (X(.50), .696), (X(.70), .714), (z(-1.75), .726), (z(-1.66), .728)], 90); ln['slotD'] = bend([(-.02, .612), (X(.30), .612), (X(.50), .618), (X(.70), .640), (z(-1.75), .660), (z(-1.66), .664)], 90)
    ln['slotE'] = cu((-1.800, .63), (-1.755, .75)); ln['slotI'] = seg((X(.315), .56), (X(.345), .74), 9); ln['mouth'] = rounded([(-.05, .395), (X(.42), .395), (X(.60), .345), (X(.56), .258), (-.05, .258)], [0, .05, .03, .04, 0], closed=False)
def rear_lines(s, ln):
    XT, z, cu, L = s['XT'], s['z'], s['cu'], s['L']; ln['tailU'] = bend([(z(1.68), .896), (z(1.80), .900), (XT(.70), .905), (XT(.40), .907), (L, .907)], 90); ln['tailD'] = bend([(z(1.68), .826), (z(1.80), .820), (XT(.70), .813), (XT(.40), .811), (L, .811)], 90); ln['tailE'] = cu((1.765, .74), (1.805, .95))
    ln['val'] = rounded([(XT(.665), .28), (XT(.585), .492), (L+.02, .498)], [0, .045, 0], closed=False); ln['plate'] = rounded([(L+.05, .551), (XT(.262), .551), (XT(.282), .679), (L+.05, .679)], [0, .02, .02, 0], closed=False)
def glass(s):
    cab = s['cab']; t, q = cab.ctl, cab.S*.838; w0, w1, uB, uC, uD = t(2.72), t(3.10), t(5.18), t(7.05), t(8.02)
    return dict(ws=rounded([(0, -.2), (w0+.022, -.2), (w0-.012, q+.012), (0, q+.022)], [0, 0, .05, 0], closed=False), bl=rounded([(cab.L, -.2), (t(8.72), -.2), (t(8.88), q-.004), (cab.L, q+.012)], [0, 0, .045, 0], closed=False),
                sides=[rounded([(uD-.01, -.2), (uD-.004, .012), (uD+.004, .046), (uD-.22, q-.022), (w1+.42, q+.002), (w1+.045, q-.005), (w1-.006, -.2)], [0, .006, .016, .05, .9, .05, 0], closed=False)], posts=[(uB, uB+.010, .058), (uC, uC-.055, .024)], smooth=(t(8.0), t(9.2)))

def step_line(u0, u1, u2, u3, yo, yi, n=9):
    """A line that runs at height yo from u0 to u1, steps down (or up) to yi and goes on to u3. yo, yi: functions of u."""
    a, b = np.linspace(u0, u1, n), np.linspace(u2, u3, n); return rounded(np.concatenate([np.stack([a, yo(a)], -1), np.stack([b, yi(b)], -1)]), [0]*(n-1)+[.02, .02]+[0]*(n-1), 4, closed=False)

def front(c, s):
    sk, z, X, L, ln = s['sk'], s['z'], s['X'], s['L'], s['ln']; lam = Loop(between([(ln['slotD'], 'hole'), (ln['slotE'], 'hole'), (ln['slotU'], 'hole'), (ln['slotI'], 'hole')])); c.recess(sk, lam, .010, .036, GLOSSB, GLOSSB, 'lights')
    ue = float(np.interp(.695, ln['slotE'][:, 1], ln['slotE'][:, 0])); yU = lambda u: np.interp(u, *ln['slotU'].T)-.0155; yD = lambda u: np.interp(u, *ln['slotD'].T)+.0165
    c.bead(sk, thin(step_line(ue-.022, X(.560), X(.520), X(.350), yU, yD), .10, 24), .024, .0125, .012, LED, 'lights'); g = step_line(ue-.022, X(.560), X(.520), X(.350), yU, yD)[::-1]; glow_line(c, 'lampLine', sk.P(*g.T), 6)
    if c.hi:
        for u in (X(.600), X(.665)): y = float(yD(u))+.006; P, N = sk.P(u, y), sk.N(u, y); d = unit(N*F((1, .4, 1))+F((0, 0, -.5))); stud(c, P-N*.032, d, .0135, Style('#dfe6ef', METAL, .95), CHROME, seg=8)
        c.panel(Off(sk, -.0015), [lam], LENSS, 'lights', even(X(.33), ue, .09), [.67], edge=False)
    c.recess(sk, Loop(between([(seg((0, .60), (0, .1), 9), 'mid'), (ln['mouth'], 'hole')])), .010, .060, BLACK, GRILL, 'bumperF', dirv=(0, 0, 1), tilt=.010)
    if c.hi:
        u = np.linspace(-.01, X(.555), 6); c.bead(sk, np.stack([u, 0*u+.327], -1), .058, .012, .034, GLOSSB, 'bumperF', dirv=(0, 0, 1), caps=False, flat=True)
        patch(c, sk, rounded([(z(-1.900), .545), (z(-1.800), .552), (z(-1.800), .568), (z(-1.900), .561)], .004, 2), Style('#d9780f', MATTE, .9), 'bumperF')
    T.number(c, c.text, (0, .485, float(sk.P(0, .485)[2])-(.012 if c.hi else .022)), face=-1, part='bumperF')
    # dark lower lip
    u = np.linspace(0, z(-1.68), 8 if c.hi else 4); p = sk.P(u, sk.yb(u)); m = sk.M.n_(u); n = np.stack([m[:, 0], 0*u, m[:, 1]], -1); c.grid(np.stack([p-n*.02+F((0, .02, 0)), p+n*.006+F((0, .004, 0)), p+n*.004-F((0, .022, 0)), p-n*.06-F((0, .026, 0))], 1), PLASTIC, 'bumperF', 40, look=(0, -.4, -1))

def rear(c, s):
    sk, z, XT, L, ln = s['sk'], s['z'], s['XT'], s['L'], s['ln']; ue = float(np.interp(.855, ln['tailE'][:, 1], ln['tailE'][:, 0])); sl = Loop(between([(ln['tailD'], 'hole'), (ln['cL'], 'mid'), (ln['tailU'], 'hole'), (ln['tailE'], 'hole')])); c.recess(sk, sl, .010, .046, GLOSSB, GLOSSB, 'lights')
    q0, q1 = (ln[k][np.argsort(ln[k][:, 0])] for k in ('tailU', 'tailD')); yU = lambda u: np.interp(u, *q0.T)-.0185; yD = lambda u: np.interp(u, *q1.T)+.0185; g = step_line(ue+.024, XT(.42), XT(.37), L+.005, yU, yD)[::-1]; glow_line(c, 'tailLine', sk.P(*g.T)); c.bead(sk, thin(step_line(ue+.024, XT(.42), XT(.37), L+.005, yU, yD), .10, 24), .020, .0125, .012, REDL, 'lights', caps=False)
    if c.hi:      # five glowing blocks deep in the housing, under the line
        for k in range(5): u = ue+.050+.052*k; v = F([u, u+.041]); c.bead(sk, np.stack([v, yD(v)+.001*k], -1), .044, .030, .012, T.REDC, 'lights', flat=True)
    if c.hi: c.panel(Off(sk, -.0015), [sl], tint(LENSS, '#ff8a80'), 'lights', even(ue, L, .10), [.855], edge=False); patch(c, sk, rounded([(XT(.55), .446), (XT(.36), .451), (XT(.36), .470), (XT(.55), .466)], .004, 2), Style('#d01a12', MATTE, .92), 'bumperR')
    c.recess(sk, Loop(between([(ln['plate'], 'hole'), (seg((L, .3), (L, .9), 9), 'mid')])), .010, .026, PLASTIC, PLASTIC, 'bumperR', dirv=(0, 0, -1)); T.number(c, c.text, (0, .615, float(sk.P(L, .615)[2])-.014 if c.hi else float(sk.P(L, .615)[2])+.019), w=.48, h=.112)
    zt = float(sk.P(L, .355)[2]); diffuser(c, .57, 1.72, zt-.045, .185, .372, fins=(.20,), lip=.290, high=.43)

def interior(c, s):
    """A low dashboard with one wide screen, two dark seats, a bench; the dummy sits on the left."""
    cab, top = s['cab'], s['top']; w = .71; fl = .245; z0, yc = -.86, .945
    if c.lo: return c.grid(F([[(a, .93, -1.02), (a, .62, -.5), (a, .62, 1.1), (a, 1.0, 1.70)] for a in (0, .73)]), CLOTH, 'shell', look=(0, 1, 0))
    g = cab.base(np.linspace(0, cab.ctl(2.75), 8)); xs = np.linspace(0, w, 4); P = [(z0+.02, yc-.01), (z0+.22, yc+.004), (z0+.36, yc-.02), (z0+.35, yc-.10), (z0+.22, yc-.30)]; e = np.stack([xs, np.interp(xs, g[:, 0], g[:, 1])-.016, np.interp(xs, g[:, 0], g[:, 2])+.006], -1); G = np.stack([np.stack([np.full(len(P), a), F(P)[:, 1], F(P)[:, 0]+.05*(a/w)**2], -1) for a in xs]); c.grid(np.concatenate([e[:, None], G], 1), TRIM, 'shell', 45, look=(0, 1, 1))
    c.cap([(a*.26, yc-.055+b*.045, z0+.368) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], (0, .1, 1), Style('#1d3442', GLOW, .8, .12), 'shell', False)
    c.grid(F([[(a, yc-.25, z0+.10), (a, fl, z0+.12), (a, fl, .55), (a, fl, 1.02)] for a in (0, w+.08)]), CLOTH, 'shell', 30, look=(0, 1, .4))
    T.chair(c, .36, fl+.02, -.40); T.bench(c, fl, .62); T.helm(c, -.36, .865, -.37); T.driver(c, (-.36, .425, -.09), (-.36, .865, -.37))
    c.grid(F([[(a, fl, 1.10), (a, fl+.60, 1.22), (a, 1.02, 1.36), (a, 1.022, 1.72)] for a in (0, w)]), CLOTH, 'shell', look=(0, 1, -1))

def sensor(c, s, z0=-.02, z1=.46, w=.24, top=1.560):
    """Flat sensor on the roof: a low plinth in the paint that grows out of it, a black glass band, a thin black lid."""
    R = s['cab'].R; y0 = float(R(0, .2)); c.piv['extra'] = [0, round(y0-.01, 3), .21]
    if c.lo: return c.box((0, y0-.03, z0+.05), (w*.8, top, z1-.12), GLOSSB, 'extra', taper=(.8, .7))
    zc = lerp(z0, z1, .46); O = lambda kx, kz: rrect(2*w*kx, (z1-z0)*kz, min(.11*kx, .10*kz+.02), 3)
    def lev(kx, kz, h, dz=0, on=False): q = O(kx, kz); z = zc+dz+q[:, 1]; return np.stack([q[:, 0], R(q[:, 0], z)+.002 if on else np.full(len(q), y0+h), z], -1)
    a = [lev(1.0, 1.0, 0, 0, True), lev(.86, .82, .014, -.012), lev(.78, .70, .040, -.02)]; H = top-y0; b = [a[-1]*[.97, 1, 1]+[0, 0, 0], lev(.72, .62, H*.80, -.022)]; d = [lev(.755, .655, H*.80, -.022), lev(.74, .64, H*.93, -.022), lev(.60, .50, H, -.022)]
    for g, st in ((a, PAINTS), (b, GLOSSB), (d, SATIN)): c.grid(np.stack(g), st, 'extra', 55, wv=True, mirror=False)
    c.cap(d[-1], (0, 1, 0), SATIN, 'extra', False)

def fittings(c, s):
    sk, cab, top = s['sk'], s['cab'], s['top']; mirror(c, (.880, 1.040, -.600), (.790, .985, -.655), w=.150, h=.095, deep=.095, piv=(.76, .95, -.655), top=PAINTS)
    c.piv.update(doorR=[.855, .62, -.85], doorL=[-.855, .62, -.85], bumperF=[-.82, .42, -1.84], bumperR=[-.82, .46, 1.86], hood=[0, .97, -1.16], trunk=[0, 1.05, 1.775], lights=[0, .67, -2.12]); c.meta.update(lamps=[[-.58, .68, -2.12], [.58, .68, -2.12]], tails=[[-.58, .87, 2.15], [.58, .87, 2.15]]); interior(c, s)
    if c.lo: return
    belt_seal(c, s, u1=7.9, st=T.CHROMED, high=.008); window_line(c, s, s['cut']['glass'](s)['sides'][0], T.CHROMED); wipers(c, s, ((-.55, .30),)); BAY = Style('#6f7379', MATTE, .45); tub(c, top, -1.90, -1.08, .50, .53, .26, BAY); tub(c, top, 1.82, 2.05, .58, .54, .46, CLOTH)
    c.box((0, .34, -1.72), (.44, .74, -1.22), PLASTIC, 'shell', taper=(.92, .94)); c.box((0, .70, -1.66), (.34, .775, -1.30), Style('#9aa0a6', METAL, .5), 'shell'); beam(c, .48, -2.02, w=.60); beam(c, .52, 2.02, w=.60); ends(c, (-1.93, .20, .62), (1.97, .40, .90), BAY, w=.62, muffler=False, wr=.76); door_panel(c, sk, -.70, -.02)      # under the short bonnet: a flat inverter on a dark box

def wheels(c):
    """Five twin blades, light in front, dark flanks."""
    k = dict(spokes=5, twin=(7, 13), sw=(.034, .024), dish=.036, edge=Style('#2a2c30', METAL, .4)); T.open_wheel(c, True, .250, .225, **k); c.tx = .775; T.open_wheel(c, False, .250, .255, **k); c.tx = .76
def sedan(lo=False, extra=sensor, name='sedan', top=None, more=None, rims=wheels, text='POD 7'):
    KINDS['gap'].update(T.GROOVE); s = shape(); c = Car(name+('_lo' if lo else ''), lo, mid=True, fine=0, r=.345, r2=.345, track=1.52, zF=-1.32, zR=1.32, text=text); Q.update(h=Q['h']*(1 if lo else 1.13)); body(c, s, top=top, sill=PLASTIC); front(c, s); rear(c, s)
    under(c, s, (.54, .52), ground=.175, tail=1.74, w=.76, below=lambda c: T.belly(c, .175, .76, -1.32, 1.32, .370, .370, -2.02, 1.76, tracks=.65, inner=.53)); rims(c)
    fittings(c, s); extra(c, s); more(c, s) if more else None; return c

if __name__ == '__main__': run(sedan)
