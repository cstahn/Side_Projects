"""BALLAST, the armoured bank van: folded and bolted steel plate, slabs of glass, a ram for a bumper, a vault door at the back.
  /opt/bvenv/bin/python tools/blender/car_ballast.py out.bin [--ao0] [--nolo] [--facing] [--count]
Two surfaces: `sk`, a kit_b Skin, is the nose (wings, front, bonnet) up to the door; `hu`, a Hull, is the cab and the strong room from sill to roof in one folded sheet."""
from car_vans_common import *
import dummy
STEELD = Style('#5d6166', METAL, .46); STEELL = Style('#a5a9ae', METAL, .66); STEELB = Style('#2a2c30', METAL, .42); TREADP = Style('#85898d', METAL, .50); GOLD = Style('#d9a63a', METAL, .82); BRASS = Style('#b48a45', METAL, .72)
ARMG = Style('#161d1a', GLASS, 1.0); FLARE = Style('#18191b', MATTE, .28); LINING = Style('#6b6f74', MATTE, .35); WELD = Style('#ffffff', PAINT, .55); FRAME = Style('#202226', MATTE, .42)
YC = .695; ZD, ZB, J1, J2 = -1.125, -.055, .845, 1.70      # joints of the plates: door front, behind the door, two in the strong room

def shape():
    # the nose: a flat face, two facets, flat wings
    plan = Plan([(0, -2.665), (.30, -2.665), (.52, -2.655), (.66, -2.600), (.80, -2.505), (.925, -2.405), (.985, -2.29), (1.0, -2.05), (1.0, -1.70), (1.0, -1.2), (1.0, -.7), (1.0, -.2), (1.0, .3), (1.0, .8), (1.0, 1.3), (1.0, 1.8), (1.0, 2.25), (1.0, 2.50), (.992, 2.60), (.955, 2.645), (.86, 2.655), (.55, 2.657), (.25, 2.657), (0, 2.657)])
    z = lambda v: float(plan.at_z(v)); X = lambda x: plan.at_x(x); L = plan.L; bulge = ridge([(-2.7, .40), (-1.6, .47)], [(-2.8, 0), (-2.60, 0), (-2.48, .32), (-1.9, .26), (-1.72, .14), (-1.6, 0), (-1.5, 0)], .16, .010)
    top = crown([(-2.7, 1.250), (-2.45, 1.292), (-2.0, 1.372), (-1.65, 1.418), (-1.2, 1.408), (0, 1.408), (2.7, 1.408)], [(-2.7, .035), (-1.7, .050), (0, .050), (2.7, .050)], [(-2.7, .86), (-2.0, .95), (2.7, .985)], 5, [bulge])
    st = [0, X(.5), X(.9), z(-2.1), z(-1.5), z(0), L]; row = lambda *v: list(zip(st, [a/100 for a in v]))
    rows = [(0, row(9, 9, 8, 6, 5, 5, 5)), (.10, row(4, 4, 3.5, 2, 1.4, 1.4, 1.4)), (.22, row(.5, .5, .3, 0, 0, 0, 0)), (.50, row(0, 0, 0, 0, 0, 0, 0)), (.74, row(.6, .6, .3, 0, 0, 0, 0)), (.90, row(2.6, 2.6, 1.6, .5, 0, 0, 0)), (1, row(7, 7, 5, 1.6, .2, 0, 0))]
    fold = cf([(0, 1.085), (z(-2.2), 1.10), (z(-1.6), 1.12), (L, 1.12)], (0, L)); c1 = crease(fold, [(0, .34), (X(.8), .32), (z(-2.2), .12), (z(-1.9), 0), (z(-1.7), 0)], .14, .008)
    sk = Skin(plan, .49, rows, top, ra=.030, rb=.026, feats=[c1])
    # the box: levels of one folded sheet; the fold at 1.36 is tight, the roof edge too
    def lev(h, W, zf, zc, r=.05):      # zf: windscreen plane, zc: where the pillar facet reaches the side
        return (h, [(0, zf), (.32, zf), (.58, zf+.008), (.69, zf+.030), (lerp(.69, W, .55), lerp(zf+.03, zc, .50)), (W-.035, zc-.05), (W, zc+.06), (W, lerp(zc, 0, .40)), (W, lerp(zc, 0, .72)), (W, .05), (W, .55), (W, 1.05), (W, 1.55), (W, 2.0), (W, 2.35), (W, 2.655-r*2.2), (W-r*.12, 2.655-r*.5), (W-r*.5, 2.655-r*.12), (W-r*2.2, 2.655), (.55, 2.656), (.25, 2.656), (0, 2.656)])
    lv = [(.47, .955, -1.72, -1.44), (.55, .985, -1.72, -1.44), (.66, 1.0, -1.72, -1.44), (.95, 1.0, -1.72, -1.44), (1.20, 1.0, -1.72, -1.44), (1.325, 1.0, -1.72, -1.44), (1.365, .999, -1.705, -1.43), (1.405, .995, -1.690, -1.415), (1.60, .977, -1.605, -1.335), (1.90, .949, -1.475, -1.205), (2.15, .926, -1.365, -1.10), (2.30, .912, -1.300, -1.035), (2.385, .904, -1.262, -1.0)]
    roof = crown([(-1.4, 2.375), (-1.0, 2.392), (-.4, 2.400), (2.0, 2.400), (2.7, 2.395)], .022, .84, 4); hu = Hull([lev(*l) for l in lv], roof, ra=.030, rb=.034, ref=3, bottom=.49); return dict(plan=plan, sk=sk, hu=hu, top=top, roof=roof, z=z, X=X, L=L, fold=fold, c1=c1, bulge=bulge)

def trap(z0, y0, a=.545, t=.33, h=.535, r=.13, low=-.10):
    """The angular wheel arch, from its rear foot over the top to its front foot (side view)."""
    return rounded([(z0+a+.02, y0+low), (z0+a, y0+.13), (z0+t, y0+h), (z0-t, y0+h), (z0-a, y0+.13), (z0-a-.02, y0+low)], [0, r, r, r, r, 0], 5, closed=False)
def lines(s):
    sk, hu, L, z, X = (s[k] for k in ('sk', 'hu', 'L', 'z', 'X')); LH = hu.L; us = np.linspace(-.02, L+.02, 500); uh = np.linspace(-.02, LH+.02, 500); XT = lambda x, y=1.0: float(hu.at_end(x, y, True)[0, 0]); s.update(LH=LH, XT=XT)
    ln = dict(sill=np.stack([us, 0*us+.49], -1), silH=np.stack([uh, np.interp(uh, [hu.M.at_z(2.17), hu.M.at_z(2.31), XT(.70, .8), XT(.62, .8)], [.49, YC, YC, .60])], -1), m0=seg((0, 3), (0, 0), 60), mL=seg((LH, 0), (LH, 3), 60), top=np.stack([uh, hu.qb(uh)+.012], -1)[::-1])
    ln['arF'] = sk.at_side(*dense(trap(-1.72, .46), .03).T); ln['arR'] = hu.at_side(*dense(trap(1.68, .46), .03).T)
    # where the cab stands on the nose
    a = np.linspace(-.02, 2.2, 160); p = hu.P(a, 0*a+1.40); q = s['top'](p[:, 0], p[:, 2]); 
    for _ in range(3): p = hu.P(a, q); q = s['top'](p[:, 0], p[:, 2])
    ln['foot'] = np.stack([a, q+.004], -1); n = hu.N(a, q); e = p-unit(n*[1, 0, 1])*.012; ln['belt'] = sk.at_top(e[:, 0], e[:, 2]); s['footz'] = p
    sd = lambda *p: side(hu, *p); ln['dF'] = np.concatenate([sd((ZD, .40), (ZD, 1.34)), hu.at_side(*bend([(ZD, 1.34), (ZD, 1.40), (ZD-.03, 1.43), (ZD-.055, 1.50)], 9).T)[1:], sd((ZD-.055, 1.50), (-.885, 2.24))[1:]]); ln['dT'] = sd((-1.3, 2.205), (.2, 2.205)); ln['dR'] = sd((-.135, 2.30), (-.135, .40)); ln['dB'] = sd((-1.4, .565), (.2, .565)); ln['jN'] = side(sk, (ZD, .40), (ZD, 1.352))
    ln['jN'] = np.concatenate([ln['jN'], ln['jN'][-1:]+[[0, .02], [0, .06], [0, .12]]])
    for n, zz in (('jB', ZB), ('j1', J1), ('j2', J2)): ln[n] = sd((zz, .40), (zz, 2.33)); ln[n] = np.concatenate([ln[n], ln[n][-1:]+[[0, .03], [0, .20]]])
    # bonnet, nose openings
    t = sk.at_top(*bend([(.86, -1.35), (.845, -1.75), (.80, -2.10), (.775, -2.40), (.770, -2.47)], 40).T); ln['hS'] = np.concatenate([t[:-1], bend([t[-1], t[-1]*2-t[-4], (X(.765), 1.19), (X(.765), 1.10)], 30)]); ln['hF'] = np.stack([us, 0*us+1.150], -1)
    ln['val'] = np.stack([us, 0*us+.735], -1); ln['grl'] = sk.at_end(*dense(rounded([(0, .835), (.475, .835), (.515, .875), (.515, 1.025), (.475, 1.065), (0, 1.065)], [0, .01, .01, .01, .01, 0], 3, closed=False), .03).T); ln['grl'][[0, -1], 0] = -.02
    ln['lam'] = sk.at_end(*dense(rounded([(.585, .850), (.900, .850), (.900, 1.050), (.585, 1.050)], .018, 4), .03, True).T)
    # panes, slits
    ln['ws'] = hu.at_end(*dense(rounded([(.075, 1.535), (.660, 1.535), (.610, 2.105), (.075, 2.115)], .030, 4), .04, True).T); ln['wsO'] = hu.at_end(*dense(rounded([(.022, 1.470), (.755, 1.470), (.690, 2.170), (.022, 2.180)], .045, 4), .04, True).T)
    ln['win'] = hu.at_side(*dense(rounded([(-1.020, 1.560), (-.300, 1.560), (-.300, 2.075), (-.815, 2.075)], .030, 4), .04, True).T); ln['winO'] = hu.at_side(*dense(rounded([(-1.115, 1.500), (-.240, 1.500), (-.240, 2.135), (-.845, 2.135)], .045, 4), .04, True).T)
    for i, zz in enumerate((.185, 1.085)): f = lambda e, r: hu.at_side(*dense(rounded([(zz-e, 1.700-e), (zz+.42+e, 1.700-e), (zz+.42+e, 1.850+e), (zz-e, 1.850+e)], r, 3), .05, True).T); ln['sl%d' % i], ln['slO%d' % i] = f(0, .014), f(.055, .030)
    # tail: opening, lamp housings
    ln['gate'] = hu.at_end(*dense(rounded([(-.0, .698), (.660, .698), (.660, 2.130), (-.0, 2.130)], [0, .03, .06, 0], 4, closed=False), .05).T.clip(0), True); ln['gate'][[0, -1], 0] = LH+.03
    ln['tl'] = hu.at_end(*dense(rounded([(.775, .860), (.925, .860), (.915, 1.800), (.775, 1.800)], .018, 4), .06, True).T, True); s['ln'] = ln; return ln

def body(c, s):
    sk, hu, L, LH, z, X, XT = (s[k] for k in ('sk', 'hu', 'L', 'LH', 'z', 'X', 'XT')); ln = s['ln']; H = .115
    fn = flow(sk, np.unique(np.r_[even(0, X(.62), .075), even(X(.62), X(.96), .075), even(X(.96), z(-1.0), .100)]), [s['fold']], [s['c1']], h=.100, nf=2, tight=(-1, 1)); y = [.49, .585, .70, .82, .94, 1.06, 1.185, 1.275, 1.365]+list(even(1.45, 2.355, H)); fu = np.r_[-.03, np.unique(np.r_[even(.10, 1.15, .10), even(1.15, XT(.97), .13), even(XT(.97), XT(.80), .045), even(XT(.80), LH-.1, .13)]), LH+.03]
    fz = [np.stack([fu, 0*fu+q], -1) for q in (1.345, 1.388)]+[np.stack([fu, lerp(hu.qa(fu), hu.qb(fu), k)], -1) for k in (0, .5, 1)]; fz = fz+posts_(hu, (.985, .70, .10)) if c.hi else fz[2::2]+posts_(hu, (.9, .2)); uu = np.unique(np.r_[even(0, .62, .08), even(.62, 1.15, .07), even(1.15, XT(.995), H), even(XT(.88), LH, .10)]); Y = y if c.hi else [.49, .9, 1.34, 1.40, 1.9, 2.36]
    P = lambda S, names, st, part, holes=(), zones=(), **k: panelz(c, S, [Loop(between([(ln[a] if isinstance(a, str) else a, b) for a, b in names]), h=.125, ang=24)]+list(holes), st, part, *(fn if S is sk else (uu, Y, fz)), zones=zones, h=.125, ang=24, **k)
    ho = lambda n: closed(ln[n], 'hole', h=.15, ang=26); r = lambda n: ln[n][::-1]
    # paint: a crisp stripe under the fold, a thin one below it
    st = lambda S, z0, z1, y0, y1, k=0.0: S.at_side(*dense([(z0+k, y0), (z1, y0), (z1, y1), (z0, y1)], .06, True).T)[:-1]
    ns = [([st(sk, -2.02, -.9, 1.185, 1.275, .06)], PAINT2S)]; hs = [([st(hu, -1.4, 2.30, 1.185, 1.275)], PAINT2S)]
    # nose
    mu = seg((0, .40), (0, 1.4), 40); vF = ln['val'][ln['val'][:, 0] < 1.6][::-1]; P(sk, [('belt', 'gap'), (r('jN'), 'gap'), (r('sill'), 'sill'), ('arF', 'arch'), (vF, 'gap'), (mu, 'mid'), ('grl', 'hole'), (mu, 'mid'), ('hF', 'gap'), (r('hS'), 'gap*')], PAINTS, 'shell', [ho('lam')], ns)
    P(sk, [('sill', 'sill'), (r('arF'), 'arch'), (vF, 'gap'), (seg((0, 1.4), (0, .2), 40), 'mid')], FLARE, 'bumperF')
    xz = lambda q: sk.P(*q.T)[:, [0, 2]]; hr = xz(ln['belt']); hr = hr[np.argsort(hr[:, 0])]; hr = hr[hr[:, 0] < .93]+[0, -.052]; hr[0, 0] = -.02; lid(c, sk, fn, ln['hF'], ln['hS'], hr, np.linspace(-.02, X(.90), 60), ln['m0'][::-1], 'hood', h=.10, lines=lines_of(s['bulge'], -2.52, -1.80), back=STEELB)
    c.panel(Off(Field(s['top']), -.006), [Loop(between([(seg((0, -3), (0, 3), 60), 'mid'), (hr+[0, -.02], 'flat'), (seg((.86, -3), (.86, 0), 60), 'flat'), (xz(ln['belt'])[::-1]+[0, .03], 'flat')]))], FLARE, 'shell', even(0, .9, .15), [-1.75, -1.70], edge=False)
    for S, l in ((sk, ln['hS']), (sk, ln['hF'][ln['hF'][:, 0] < X(.78)]), (hu, ln['dF'][ln['dF'][:, 1] > .55]), (hu, ln['dR'][(ln['dR'][:, 1] > .55) & (ln['dR'][:, 1] < 2.22)]), (hu, side(hu, (-.92, 2.205), (-.13, 2.205))), (hu, ln['jB'][ln['jB'][:, 1] < 2.3]), (hu, ln['j1'][ln['j1'][:, 1] < 2.3]), (hu, ln['foot'][(ln['foot'][:, 0] > .75) & (ln['foot'][:, 0] < 1.45)]-[0, .008])): behind(c, S, l, w=.045 if l[0, 0] < 1 else .034)
    # cab and strong room
    P(hu, [('foot', 'gap'), ('dF', 'gap'), ('dT', 'gap'), ('dR', 'gap'), ('silH', 'sill'), ('jB', 'gap'), ('top', 'mid'), ('m0', 'mid')], PAINTS, 'shell', [ho('ws')], [])
    P(hu, [('dB', 'gap'), (r('dR'), 'gap'), (r('dT'), 'gap'), (r('dF'), 'gap')], PAINTS, 'doorR', [ho('win')], hs, back=LINING, thick=.09)
    P(hu, [('silH', 'sill'), (r('dR'), 'gap'), (r('dB'), 'gap'), (r('dF'), 'gap')], FLARE, 'shell')
    name = letters('HEAVY & SONS', .150, 'InterDisplay-Black', track=.06, n=2); zc = .93
    for left in (False, True):
        m = 'L' if left else False; Z = hs+([(onside(hu, name, zc, 2.035, left), PAINT2S)] if c.hi else [])
        P(hu, [('silH', 'sill'), ('j1', 'gap'), ('top', 'mid'), (r('jB'), 'cut')], PAINTS, 'shell', [ho('sl0')], Z, mirror=m)
        P(hu, [('silH', 'sill'), (r('arR'), 'arch'), ('j2', 'gap'), ('top', 'mid'), (r('j1'), 'cut')], PAINTS, 'shell', [ho('sl1')], Z, mirror=m)
        P(hu, [('silH', 'sill'), ('mL', 'mid'), ('gate', 'hole'), ('mL', 'mid'), ('top', 'mid'), (r('j2'), 'cut'), (r('arR'), 'arch')], PAINTS, 'shell', [ho('tl')], Z, mirror=m)
        small(c, hu, 'CASH IN TRANSIT. EVENTUALLY.', hu.at_side(zc, 1.505)[0], .070, PAINT2S, 'shell', m, 1 if left else -1, wide=.52, bold=.18)
    q = thin(ln['top'], .085, 16); p = hu.P(*q.T)[:, [0, 2]]; p = p[(q[:, 0] > 0) & (q[:, 0] < LH)][::-1]; p = np.concatenate([[[0, p[0, 1]]], p, [[0, p[-1, 1]]]])
    c.panel(Field(s['roof']), [Loop([(p, 'seam*'), (seg(p[-1], p[0], 9), 'mid')])], PAINTS, 'shell', even(0, .8, .16), list(even(-1.2, 2.5, .16))); return P

def glazing(c, s):
    """Slabs of glass 4 cm down in bolted frames."""
    hu, ln = s['hu'], s['ln']
    frame(c, hu, ln['wsO'], ln['ws'], .014, FRAME, 'shell', deep=.040, wall=GLOSSB, h=.18); slab(c, hu, ln['ws'], .034, 'glassF', ARMG, .034)
    frame(c, hu, ln['winO'], ln['win'], .014, FRAME, 'doorR', deep=.040, wall=GLOSSB, h=.18); slab(c, hu, ln['win'], .034, 'glassRt', ARMG, .034, rim='doorR')
    for i, p in ((0, 'glassRt'), (1, 'glassR')): frame(c, hu, ln['slO%d' % i], ln['sl%d' % i], .014, FRAME, 'shell', deep=.040, wall=GLOSSB, h=.24); slab(c, hu, ln['sl%d' % i], .034, p, ARMG, .016)
    if c.lo: return
    mid = lambda o, i_, step: along(np.concatenate([(lambda q: (q+grow(q, 0))/2)(F(o)), F(o)[:1]]), step)
    for o, pt, k in ((ln['wsO'], 'shell', .30), (ln['winO'], 'doorR', .30), (ln['slO0'], 'shell', .26), (ln['slO1'], 'shell', .26)):
        q = F(o); q = q if area(q) > 0 else q[::-1]; e = .017 if o is not ln['wsO'] and o is not ln['winO'] else .020; g = grow(q, -e-.004); studs(c, hu, along(np.concatenate([g, g[:1]]), k)[:-1], .0095, .008, BOLT, pt, base=.014)

def seams(c, s):
    """Bolts along the plate joints, welded corners, drip rail."""
    hu, sk, LH = s['hu'], s['sk'], s['LH']
    if c.lo: return
    v = lambda z, y0, y1, k=.165: hu.at_side(*along([(z, y0), (z, y1)], k).T); R = dict(r=.0125, high=.009, st=BOLT, part='shell')
    for z, y0 in ((ZB+.045, .60), (J1-.045, .60), (J1+.045, .60), (J2-.045, 1.12), (J2+.045, 1.12)): studs(c, hu, v(z, y0, 1.30, .34), **R); studs(c, hu, v(z, 1.46, 2.31, .34), **R)
    for y in (2.315,): studs(c, hu, hu.at_side(*along([(ZB+.13, y), (2.50, y)], .50).T), **R)
    studs(c, hu, v(2.56, 1.46, 2.31, .34), **R); studs(c, hu, v(2.56, .76, 1.30, .27), **R); studs(c, sk, sk.at_side(*along([(-1.17, .80), (-1.17, 1.30)], .17).T), **R)
    u = np.linspace(1.12, LH, 60); q = np.stack([u, hu.qa(u)-.012], -1); c.bead(hu, np.concatenate([q[:1], q[4:44:8], q[44:50:1], q[50::3], q[-1:]]), .002, .020, .014, FLARE, 'shell', caps=False, flat=True)
    # a drawer for the night takings, and the company that built the thing
    o = hu.at_side(*dense(rounded([(2.02, 1.60), (2.42, 1.60), (2.42, 1.90), (2.02, 1.90)], .03, 3), .1, True).T); raised(c, hu, o, .022, STEELD, 'shell', .005, h=.2); o = hu.at_side(*dense(rounded([(2.06, 1.735), (2.38, 1.735), (2.38, 1.865), (2.06, 1.865)], .012, 3), .1, True).T); S2 = Off(hu, .022); raised(c, S2, o, .010, STEELL, 'shell', .004, h=.2)
    a = hu.at_side([2.12, 2.32], [1.80, 1.80]); P = S2.P(*a.T)+S2.N(*a.T)*.012; grab(c, P[0], P[1], (1, 0, 0), .008, SATIN, off=.030, foot=0, seg=5); studs(c, S2, hu.at_side([2.04, 2.40, 2.04, 2.40], [1.62, 1.62, 1.88, 1.88]), .010, .008, BOLT, 'shell')
    small(c, S2, 'NIGHT DROP', hu.at_side(2.22, 1.665)[0], .034, INKV, 'shell', False, -1, bold=.19); small(c, S2, 'NIGHT DROP', hu.at_side(2.22, 1.665)[0], .034, INKV, 'shell', 'L', 1, bold=.19)

def doors(c, s):
    """Heavy hinges, recessed handle, keypad, steps, grab rails."""
    hu = s['hu']; at = lambda z, y: hu.at_side(z, y)[0]; pos = lambda z, y, d=0.0: (lambda q: hu.P(*q)+hu.N(*q)*d)(at(z, y))
    for y in (.74, 1.20): c.tube([pos(ZD+.012, y-.055, .022), pos(ZD+.012, y+.055, .022)], .021, STEELB, 'doorR', 8 if c.hi else 4, caps=True)
    c.piv['doorR'] = [1.0, .93, ZD+.01]; c.piv['doorL'] = [-1.0, .93, ZD+.01]
    if c.hi:
        for y in (.74, 1.20): raised(c, hu, hu.at_side(*dense(rounded([(ZD+.015, y-.045), (ZD+.20, y-.030), (ZD+.20, y+.030), (ZD+.015, y+.045)], .012, 3), .1, True).T), .014, STEELB, 'doorR', .004, h=.2); studs(c, hu, hu.at_side([ZD+.09, ZD+.165], [y, y]), .012, .009, BOLT, 'doorR', base=.013)
        o = hu.at_side(*dense(rounded([(-.375, .985), (-.195, .985), (-.195, 1.115), (-.375, 1.115)], .025, 4), .1, True).T); raised(c, hu, o, .008, FLARE, 'doorR', .004, h=.2); a, b = pos(-.350, 1.045, .008), pos(-.230, 1.045, .008); grab(c, a, b, (1, 0, 0), .010, STEELL, 'doorR', .034, foot=0, seg=5)
        o = hu.at_side(*dense(rounded([(-.275, 1.325-.02), (-.205, 1.305), (-.205, 1.42), (-.275, 1.42)], .010, 3), .1, True).T); raised(c, hu, o, .016, SATIN, 'doorR', .004, h=.2); studs(c, hu, hu.at_side([-.258, -.240, -.222]*3, [1.335]*3+[1.360]*3+[1.385]*3), .0055, .003, STEELL, 'doorR', base=.016, seg=3)
        c.box((.985, .505, ZD+.03), (1.018, .560, -.15), FLARE, 'shell')
    grab(c, pos(-.085, 1.47), pos(-.085, 1.98), (1, 0, 0), .014, SATIN, off=.058)
    # side step with a chequered tread
    c.box((.80, .345, ZD+.05), (1.085, .385, -.10), FLARE, 'shell', .006 if c.hi else 0); c.cap([(.86, .3865, ZD+.07), (1.075, .3865, ZD+.07), (1.075, .3865, -.12), (.86, .3865, -.12)], (0, 1, 0), TREADP, 'shell')
    if c.hi:
        for i in range(12):
            for j in range(3): z = ZD+.115+i*.066; x = .895+j*.066; d = .016 if (i+j) % 2 else -.016; c.cap([(x-.016, .3885, z-d-.005), (x+.016, .3885, z+d-.005), (x+.016, .3885, z+d+.005), (x-.016, .3885, z-d+.005)], (0, 1, 0), STEELL, 'shell')
        c.box((.70, .36, ZD+.09), (.82, .50, -.15), FLARE, 'shell')

def arches(c, s):
    """Steel flares, bolted on; wheel houses."""
    for S, key, z0 in ((s['sk'], 'arF', -1.72), (s['hu'], 'arR', 1.68)):
        p = thin(s['ln'][key], .13, 26); zp = S.P(*p.T)[:, 2]; p = p[p[:, 1] > np.where(zp > 1.9, .60, .43)]; P = S.P(*p.T); P[:, 0] = np.maximum(P[:, 0], .992); y0 = .46; t = unit(np.gradient(P*[0, 1, 1], axis=0)); up = np.stack([0*t[:, 0], t[:, 2], -t[:, 1]], -1); up = up*np.sign(dot(up, P-F((0, .55, z0))))[:, None]
        prof = [(-.03, -.012), (.092, -.012), (.100, -.002), (.100, .032), (.045, .058), (-.03, .062)]; c.sweep(P*[0, 1, 1]+F((1.0, 0, 0))*0+F((.997, 0, 0)), np.tile(F((1, 0, 0)), (len(P), 1)), prof if c.hi else [prof[1], prof[3], prof[5]], FLARE, 'shell', ups=up, ang=30, wv=False)
        if c.hi: q = along(P, .34, .06); n = np.stack([np.interp(np.linspace(0, 1, len(q)), np.linspace(0, 1, len(up)), up[:, i]) for i in range(3)], -1); S1 = Flat((1.0455, 0, 0), (0, 0, -1), (0, 1, 0)); studs(c, S1, [(-(a[2]+m[2]*.052), a[1]+m[1]*.052) for a, m in zip(q, unit(n))], .012, .010, BOLT, 'shell')
        a = S.P(*p.T); g = np.stack([np.stack([np.full(len(p), x), a[:, 1]+up[:, 1]*.012, a[:, 2]+up[:, 2]*.012], -1) for x in (1.0, .54)]); c.grid(g, BLACK, 'shell', look=lambda q, z0=z0: F((0, .45, z0))-q*[0, 1, 1]); c.cap(g[-1], (1, 0, 0), BLACK, 'shell')

def front(c, s):
    sk, z, X, ln = s['sk'], s['z'], s['X'], s['ln']; D = (0, 0, 1)
    # louvres: thick slats that lean, behind them the mesh
    go = Loop(between([(ln['grl'], 'hole'), (seg((0, 1.4), (0, .4), 40), 'mid')])); c.recess(sk, go, .008, .115, FLARE, GRILL, 'shell', dirv=D)
    if c.hi:
        for i in range(4): yy = .868+i*.055; x = np.linspace(0, .505, 5); zf = sk.P(x, 0*x+yy)[:, 2]; c.sweep(np.stack([x, 0*x+yy, zf+.055], -1), np.tile(F((0, 0, -1)), (5, 1)), [(-.035, .034), (.046, -.018), (.050, -.008), (-.028, .044)], STEELB, 'shell', caps=False)
    # lamps: two square projectors held by a bracket of light
    lo = closed(ln['lam'], 'hole', False); c.recess(sk, lo, .006, .060, GLOSSB, GLOSSB, 'lights'); q = ln['lam']; a, b = q.min(0), q.max(0)
    y0, y1 = .872, 1.028; w = np.concatenate([[(a[0]+.105, y1)], bend([(a[0]+.13, y1), (b[0]-.05, y1), (b[0]-.028, y1)], 6), [(b[0]-.028, y1-.02)], [(b[0]-.028, y0+.02)], bend([(b[0]-.028, y0), (b[0]-.05, y0), (a[0]+.13, y0)], 6), [(a[0]+.105, y0)]]); c.bead(sk, rounded([(a[0]+.105, y1), (b[0]-.028, y1), (b[0]-.028, y0), (a[0]+.105, y0)], [0, .016, .016, 0], 3, closed=False), .046, .020, .022, LED, 'lights', flat=True)
    if c.hi:
        for u in (lerp(a[0], b[0], .25), lerp(a[0], b[0], .60)): P, N = sk.P(u, .950), sk.N(u, .950); c.projector(P-N*.030, unit(N*.45+F((0, 0, -1))), .040, sq=True, seg=8)
        c.panel(Off(sk, -.003), [lo], LENSS, 'lights', even(a[0], b[0], .09), [.95], edge=False); o = grow(q if area(q) > 0 else q[::-1], .020)
        for yy in (.905, .995): c.bead(sk, np.stack([np.linspace(a[0]-.01, b[0]+.01, 6), np.full(6, yy)], -1), -.010, .012, .014, FLARE, 'shell', flat=True)
        for e in (a[0]-.018, b[0]+.018): c.bead(sk, F([(e, .862), (e, .95), (e, 1.038)]), .002, .030, .030, FLARE, 'shell')
        u = X(.90); marker(c, sk, (z(-2.345), 1.115), .085, .026, AMBERR, 'shell')
    # bonnet: catches and vents
    top = Field(s['top'])
    if c.hi:
        S = Off(top, .002); o = rounded([(.52, -2.25), (.70, -2.22), (.70, -1.88), (.54, -1.86)], .02, 3); c.floor(top, closed(o, 'flat', False), -.002, GRILL, 'hood')
        for i in range(5): zz = -2.205+i*.074; c.box((.525, float(s['top'](.6, zz))-.004, zz-.013), (.698, float(s['top'](.6, zz))+.016, zz+.013), FLARE, 'hood', rx=-.35)
        for x in (.30,): P = F((x, 1.19, float(sk.P(X(x), 1.19)[2]))); raised(c, sk, rounded([(X(x)-.035, 1.095), (X(x)+.035, 1.095), (X(x)+.035, 1.205), (X(x)-.035, 1.205)], .012, 3), .020, SATIN, 'hood', .005)
    # the ram: a folded steel channel with gussets, eyes and a rubber face
    x = F([0, .30, .60, .72, 1.00, 1.095, 1.11]); zz = F([-2.800, -2.800, -2.795, -2.765, -2.565, -2.44, -2.30]); P = np.stack([x, 0*x+.455, zz], -1); o = unit(F([(0, 0, -1), (0, 0, -1), (.12, 0, -1), (.40, 0, -1), (.62, 0, -.8), (1, 0, -.35), (1, 0, 0)])); k = F([1, 1, 1, 1.05, 1.0, .75, .6])[:, None]
    pr = F([(-.12, 0), (.045, 0), (.095, .055), (.105, .075), (.105, .225), (.095, .245), (.045, .300), (-.12, .300)]) if c.hi else F([(-.12, 0), (.09, .04), (.09, .25), (-.12, .30)]); c.sweep(P, o, np.stack([pr*[float(q), 1] for q in k.ravel()]), STEELD, 'bumperF', ang=20)
    c.piv['bumperF'] = [-1.0, .60, -2.42]
    if c.hi:
        P2 = P[:5]; c.sweep(P2+F((0, .110, 0)), o[:5], [(.098, 0), (.118, .006), (.120, .020), (.120, .062), (.118, .076), (.098, .082)], RUBB, 'bumperF', ang=30)
        for xx in (.47,):
            for e in (-.030, .030): c.box((xx+e-.009, .500, -2.955), (xx+e+.009, .610, -2.80), STEELD, 'bumperF')
            c.turn([(-.045, .020), (.045, .020), (.045, 0)], 10, STEELL, 'bumperF', (xx, .555, -2.930), 'x', flip=True); c.tube([(xx-.045, .555, -2.930), (xx-.045, .515, -2.945), (xx-.02, .475, -2.950), (xx+.02, .475, -2.950), (xx+.045, .515, -2.945), (xx+.045, .555, -2.930)], .013, STEELL, 'bumperF', 7)
        for xx, zq in ((.20, -2.90), (.78, -2.81)): c.cap([(xx-.012, .757, zq+.02), (xx+.012, .757, zq+.02), (xx+.012, .757, -2.62), (xx-.012, .757, -2.62)], (0, 1, 0), STEELB, 'bumperF')
        studs(c, Flat((0, 0, -2.905), (-1, 0, 0), (0, 1, 0)), [(-.10, .655), (-.10, .505), (-.30, .655), (-.30, .505)], .013, .010, BOLT, 'bumperF'); nplate(c, (0, .590, -2.922), .46, .108, 'BLT 001', 'bumperF', -1)
    crash(c, .60, -2.54, .58, h=.08); c.cap([(.52, 1.03, -2.44), (.84, 1.03, -2.30), (.84, 1.03, -1.72), (.52, 1.03, -1.72)], (0, 1, 0), BLACK, 'shell'); nosebay(c, -2.44, .53, .62, 1.20, -1.74, col=Style('#8d2f1c', MATTE, .5), plain=True)

def vault(c, s):
    """The rear: a steel door in a steel frame, and on it a round vault door with its wheel, bolts and hinges."""
    hu, LH, ln, XT = s['hu'], s['LH'], s['ln'], s['XT']; F0 = Flat((0, 0, 2.640), (1, 0, 0), (0, 1, 0)); Z = 2.652
    r2 = lambda x0, x1, y0, y1, r: rounded([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], r, 4)
    # frame round the opening (drawn whole, not mirrored)
    frame(c, F0, r2(-.725, .725, .650, 2.200, .05), r2(-.655, .655, .705, 2.125, .035), .038, STEELB, 'shell', deep=.05, h=.16, mirror=False, wall=SILL)
    if c.hi:
        g = r2(-.690, .690, .678, 2.1625, .04); studs(c, F0, along(np.concatenate([g, g[:1]]), .27)[:-1], .013, .010, BOLT, 'shell', mirror=False, base=.038)
    # the door slab
    D = Flat((0, 0, Z), (1, 0, 0), (0, 1, 0)); o = r2(-.645, .645, .715, 2.115, .03); h = .10; pn = 'trunk'; k = 30 if c.hi else 12; cy = 1.40; R = .555; ring = np.stack([R*np.cos(np.linspace(0, 2*math.pi, k, endpoint=False)), cy+R*np.sin(np.linspace(0, 2*math.pi, k, endpoint=False))], -1)
    c.panel(D, [closed(o, 'gap', False, h=h)]+([closed(ring, 'mid')] if c.hi else []), PAINTS, pn, even(-.64, .64, h), list(even(.715, 2.11, h)), mirror=False)
    if c.hi: c.panel(Off(D, -.10), [closed(o, 'flat', False, h=.3)], LINING, pn, even(-.64, .64, .3), list(even(.715, 2.11, .3)), mirror=False, edge=False); q = c.bag[-1]; c.bag[-1] = (q[0][:, [0, 2, 1]], -q[1][:, [0, 2, 1]], *q[2:])
    c.piv['trunk'] = [0, 2.12, 2.655]; T = lambda prof, seg_, st, ang=30, at=(0, cy): c.turn([(Z+a, r) for a, r in prof], seg_, st, pn, (at[0], at[1], 0), 'z', flip=True, mirror=False, ang=ang)
    if c.lo: T([(0, .56), (.05, .55), (.055, .42), (.03, .38), (.06, .16), (.07, 0)], 11, [STEELB, STEELL, STEELB, STEELD, STEELB]); T([(.07, .27), (.10, .25), (.10, .20)], 8, STEELL); return
    B1, B2 = Style('#9a9ea3', METAL, .70), Style('#7b7f84', METAL, .60)
    T([(-.02, .556), (.030, .556), (.046, .542), (.046, .478), (.036, .470)], 32, [STEELB, STEELB, B2, B2])                     # jamb ring
    T([(.012, .470), (.012, .458), (.070, .452), (.084, .436), (.084, .345), (.074, .336)], 32, [BLACK, B1, B1, B1, B1])          # the door's rim
    T([(.074, .336), (.040, .322), (.040, .205), (.048, .196)], 32, [B2, STEELB, B2]); T([(.048, .196), (.092, .184), (.106, .168), (.106, .085), (.128, .078), (.128, 0)], 28, [B1, B1, B1, B2, B1])
    for i in range(12):      # locking bolts between rim and jamb
        a = 2*math.pi*(i+.5)/12; d = F((math.cos(a), math.sin(a), 0)); m = F((0, cy, Z+.060)); c.tube([m+d*.425, m+d*.545], .030, STEELL, pn, 7, mirror=False, up=(0, 0, 1), caps=True)
    studs(c, Off(D, .106), [(.128*math.cos(a), cy+.128*math.sin(a)) for a in np.arange(12)*math.pi/6], .0085, .007, BOLT, pn, False)
    for i in range(8): a = 2*math.pi*(i+.5)/8; d = F((math.cos(a), math.sin(a), 0)); m = F((0, cy, Z+.052)); c.tube([m+d*.200, m+d*.330], .017, B2, pn, 7, mirror=False, up=(0, 0, 1))
    zw = Z+.185; a = np.linspace(0, 2*math.pi, 26, endpoint=False); G = F([[(math.cos(t)*(.262+.0165*math.cos(b)), cy+math.sin(t)*(.262+.0165*math.cos(b)), zw+.0165*math.sin(b)) for b in np.linspace(0, 2*math.pi, 5, endpoint=False)] for t in a]); c.grid(G, STEELL, pn, 95, wu=True, wv=True, mirror=False)
    T([(.128, .040), (.165, .036), (.200, .052), (.212, .042), (.212, 0)], 18, [B1, B1, STEELL, STEELL])
    for i in range(5):
        a = 2*math.pi*i/5+.31; d = F((math.cos(a), math.sin(a), 0)); m = F((0, cy, zw)); c.tube([m+d*.035, m+d*.255], .0125, STEELL, pn, 7, mirror=False, up=(0, 0, 1)); c.tube([m+d*.262, m+d*.345], [.012, .017], STEELL, pn, 7, mirror=False, up=(0, 0, 1)); c.tube([m+d*.340, m+d*.356, m+d*.380], [.017, .024, .008], RUBB, pn, 7, mirror=False, up=(0, 0, 1), caps=True)
    # hinges on the right, combination dial and a polite notice on the left
    for y in (.93, 1.87):
        c.box((.40, y-.045, Z+.002), (.700, y+.045, Z+.046), B2, pn, .008, mirror=False); c.turn([(y-.085, 0), (y-.085, .036), (y+.085, .036), (y+.085, 0)], 12, STEELL, pn, (.668, 0, Z+.050), 'y', mirror=False, flip=True)
        for x in (.45, .53, .61): c.turn([(Z+.046, .014), (Z+.056, .012), (Z+.056, 0)], 6, BOLT, pn, (x, y, 0), 'z', flip=True, mirror=False)
    raised(c, D, r2(-.625, -.315, 1.925, 2.075, .012), .006, STEELL, pn, .003, mirror=False, h=.3); TC.sign(c, 'PLEASE', (-.470, 2.036, Z), .048, INKV, pn, up=.0085, font='Inter-Bold'); TC.sign(c, 'KNOCK', (-.470, 1.966, Z), .048, INKV, pn, up=.0085, font='Inter-Bold')
    T([(0, .058), (.020, .056), (.022, .044), (.052, .040), (.056, .034), (.056, 0)], 20, [STEELB, STEELB, GLOSSB, STEELL, STEELL], at=(-.545, 1.005)); studs(c, D, [(-.545+.050*math.cos(t), 1.005+.050*math.sin(t)) for t in np.linspace(0, 2*math.pi, 6, endpoint=False)], .0035, .002, WHITEV, pn, False, seg=4, base=.021)

def rear(c, s):
    hu, LH, ln, XT = s['hu'], s['LH'], s['ln'], s['XT']; q = ln['tl']; a, b = q.min(0), q.max(0)
    lo = closed(q, 'hole', False); c.recess(hu, lo, .006, .045, GLOSSB, GLOSSB, 'lights'); y0, y1 = a[1]+.045, b[1]-.045      # brackets round the vault: [ ]
    f = lambda k, y: float(np.interp(y, [.86, 1.36, 1.80], [XT(k, .90), XT(k, 1.30), XT(k, 1.78)])); xo, xi = .893, .800; w = np.concatenate([[(f(xi, y1), y1)], [(f(xo, y1), y1)], [(f(xo, y), y) for y in np.linspace(y1-.03, y0+.03, 9)], [(f(xo, y0), y0)], [(f(xi, y0), y0)]])
    c.bead(hu, w, .032, .026, .022, REDL, 'lights', flat=True)
    if c.hi:
        c.panel(Off(hu, -.003), [lo], tint(LENSS, '#ff6a5c'), 'lights', even(a[0], b[0], .16), list(even(a[1], b[1], .16)), edge=False)
        for y, st in ((1.22, AMBERL), (1.06, Style('#f4f7ff', HEAD, .5, .1))): u = f(.835, y); c.bead(hu, F([(f(.858, y), y), (f(.812, y), y)]), .034, .075, .014, st, 'lights', flat=True)
        for y in (.845, 1.815): c.bead(hu, F([(f(.760, y), y), (f(.94, y), y)]), .002, .024, .034, FLARE, 'shell')
        for y in (1.40,): c.bead(hu, F([(f(.770, y), y), (f(.932, y), y)]), -.012, .012, .012, FLARE, 'shell', flat=True)
    # bumper: a low step in the middle, wings that climb over the wheels. Under them both tyres stand free
    P = 'bumperR'; c.piv[P] = [-1.0, .60, 2.60]; xs = F([0, .490, .615, .985, 1.050]); yb = F([.385, .385, .700, .700, .718]); yt = F([.580, .580, .838, .838, .828]); zf = F([2.862, 2.862, 2.800, 2.775, 2.700]); bv = .014; R3 = lambda y, z: np.stack([xs, y, z], -1)
    c.grid(np.stack([R3(yb+.02, 0*xs+2.60), R3(yb, 0*xs+2.64), R3(yb, zf-bv), R3(yb+bv, zf), R3(yt-bv, zf), R3(yt, zf-bv), R3(yt, 0*xs+2.60)] if c.hi else [R3(yb, 0*xs+2.62), R3(yb, zf), R3(yt, zf), R3(yt, 0*xs+2.62)], 1), FLARE, P, 30, look=lambda m: (m-F((0, .60, 2.70)))*F((0, 1, 1)) if m.ndim == 1 else m); c.cap([(1.05, .718, 2.70), (1.05, .828, 2.70), (1.05, .828, 2.60), (1.05, .738, 2.60)], (1, 0, 0), FLARE, P)
    c.cap([(0, .5815, 2.675), (.480, .5815, 2.675), (.480, .5815, 2.845), (0, .5815, 2.845)], (0, 1, 0), TREADP, P); c.cap([(.625, .8395, 2.665), (1.03, .8395, 2.665), (.985, .8395, 2.758), (.625, .8395, 2.783)], (0, 1, 0), TREADP, P)
    ds = np.r_[0, np.cumsum(np.hypot(np.diff(xs), np.diff((yb+yt)/2)))]; D = ds[-1]-.045; y0, y1 = yb+.030, yt-.030; at = lambda d, t: np.stack([np.interp(d, ds, xs), lerp(np.interp(d, ds, y0), np.interp(d, ds, y1), t), np.interp(d, ds, zf)+.0022], -1); a0 = .455; n = 8 if c.hi else 3; w = (D-a0)/n      # chevrons, following the fold
    for i in range(n):
        for k, st in ((0, REDR), (.5, WHITER)): d0 = a0+(i+k)*w; d = F([d0, d0+w*.5]); sk_ = .055; c.grid(np.stack([np.minimum(at(d+sk_*t, t), F((9, 9, 9))) for t in ((0, .5, 1) if c.hi else (0, 1))]), st, P, look=(0, 0, 1))
    if c.hi:
        nplate(c, (0, .4825, 2.872), .50, .128, 'BLT 001'); [c.cap([(x-.02, .583, 2.69+j*.05), (x+.02, .583, 2.69+j*.05), (x+.02, .583, 2.70+j*.05), (x-.02, .583, 2.70+j*.05)], (0, 1, 0), STEELL, P) for x in np.arange(.08, .46, .12) for j in range(3)]
        c.box((-.045, .29, 2.70), (.045, .385, 2.80), STEELB, P, mirror=False); c.tube([(0, .31, 2.80), (0, .31, 2.85), (0, .35, 2.875)], .020, STEELB, P, 7, mirror=False); c.turn([(.340, .012), (.356, .026), (.374, .027), (.386, .016), (.390, 0)], 10, STEELL, P, (0, 0, 2.875), 'y', flip=True, mirror=False, ang=80)
        for y in (2.262,): u = np.linspace(XT(.30, 2.26), LH, 5); c.bead(hu, np.stack([u, 0*u+y], -1), .0, .024, .014, REDL, 'lights')
        marker(c, hu, (XT(.80, 2.26), 2.262), .075, .028, REDR); marker(c, hu, hu.at_side(2.50, .74)[0], .085, .032, REDR); [marker(c, hu, hu.at_side(z, y)[0], .085, .030, AMBERR, p) for z, y, p in ((.40, .575, 'shell'), (-.60, .625, 'doorR'))]
    tip(c, (.365, .4825, 2.884), .056, .10, P, seg=16); c.meta['exhaust'] = [[.365, .4825, 2.89], [-.365, .4825, 2.89]]
    c.box((0, .40, 2.45), (.47, .60, 2.62), STEELB, 'shell'); crash(c, .50, 2.52, .46)

def roof(c, s):
    top = s['roof']; Y = lambda x, z: float(top(x, z)); y = Y(0, -.7); c.piv['extra'] = [0, y, -.70]; c.piv['spoiler'] = [0, y, 1.2]
    # low warning bar: amber LED segments between black end caps; feet
    c.box((0, y+.030, -.795), (.60, y+.115, -.605), GLOSSB, 'extra', .018 if c.hi else 0, taper=(.985, .74)); 
    for i in range(5 if c.hi else 1):
        w = .095 if c.hi else .50; x = .045+i*.112 if c.hi else .05
        for zz, d in ((-.7985, -1), (-.6015, 1)): c.cap([(x, y+.046, zz), (x+w, y+.046, zz), (x+w, y+.092, zz-d*.012), (x, y+.092, zz-d*.012)], (0, .3, d), Style('#ff9d1c', GLOW, .7, .42), 'extra')
    if c.hi: c.box((.40, y-.02, -.76), (.46, y+.035, -.64), SATIN, 'extra')
    # hatch with hinges and a handle
    c.box((0, y-.01, .86), (.36, y+.058, 1.54), PAINTS, 'spoiler', .020 if c.hi else 0, taper=(.94, .96)); 
    if c.hi:
        c.box((0, y-.012, .83), (.39, y+.022, 1.57), FLARE, 'spoiler'); [c.box((x-.035, y+.03, 1.52), (x+.035, y+.075, 1.585), STEELB, 'spoiler') for x in (.22,)]; grab(c, (-.11, y+.056, .95), (.11, y+.056, .95), (0, 1, 0), .010, STEELL, 'spoiler', .042, mirror=False, seg=6); studs(c, Flat((0, y+.056, 1.2), (1, 0, 0), (0, 0, -1)), [(x, z) for x in (.28,) for z in (-.24, 0, .24)], .012, .008, BOLT, 'spoiler')
        # cooler for the men in the back, aerials, lifting eyes, drip rails
        c.box((0, y-.01, -.18), (.34, y+.105, .46), Style('#c9ccd0', MATTE, .45), 'shell', .03, taper=(.90, .92)); c.cap([(.03, y+.1065, -.10), (.27, y+.1065, -.10), (.27, y+.1065, .30), (.03, y+.1065, .30)], (0, 1, 0), GRILL, 'shell')
        [c.box((.71, Y(.74, z)-.01, z-.05), (.77, Y(.74, z)+.030, z+.05), STEELB, 'shell') for z in (2.30, -.35)]
        c.tube([(-.62, Y(.62, .2), .20), (-.62, Y(.62, .2)+.03, .20)], .022, PLASTIC, 'shell', 8, mirror=False); c.tube([(-.62, Y(.62, .2)+.03, .20), (-.62, 2.565, .29)], [.006, .0025], PLASTIC, 'shell', 5, mirror=False)

def mirrors(c, s):
    """Truck mirrors: a tall glass and a wide one below it, on two tubes."""
    b0, b1 = F((.955, 1.545, -1.170)), F((.905, 2.06, -.985)); c.piv['mirrorR'] = [.95, 1.62, -1.15]; c.piv['mirrorL'] = [-.95, 1.62, -1.15]; x0, x1, z = 1.005, 1.168, -1.235
    c.box((x0, 1.545, z-.055), (x1, 1.985, z+.030), FLARE, 'mirrorR', .024 if c.hi else 0, taper=(.96, .9))
    if c.lo: return
    c.tube([b0, (.99, 1.60, -1.22), (1.02, 1.62, z)], .015, SATIN, 'mirrorR', 7); c.tube([b1, (.985, 1.955, -1.17), (1.02, 1.94, z)], .015, SATIN, 'mirrorR', 7); G = Style('#b9c6cc', METAL, 1.0)
    c.cap([(x0+.018, 1.700, z+.0315), (x1-.018, 1.700, z+.0315), (x1-.022, 1.960, z+.0285), (x0+.022, 1.960, z+.0285)], (0, .02, 1), G, 'mirrorR'); c.cap([(x0+.018, 1.565, z+.0318), (x1-.018, 1.565, z+.0318), (x1-.018, 1.680, z+.0315), (x0+.018, 1.680, z+.0315)], (0, -.08, 1), G, 'mirrorR'); c.box((x1-.004, 1.72, z-.03), (x1+.0025, 1.90, z-.012), AMBERR, 'mirrorR')

def inside(c, s):
    """Cab with the driver; behind the bulkhead shelves of gold and cash, because the vault door does come off."""
    hu = s['hu']; u = np.linspace(0, .95, 6); e = hu.P(u, 0*u+1.46); e[0, 0] = 0; FL = .62
    truckcab(c, (-.46, 1.300, -1.02), (-1.16, 1.415), .86, FL, () if c.lo else ((-.46, .86, -.80, .82), (.46, .86, -.80, .82)), glass=e); c.cap([(0, FL, -1.70), (.93, FL, -1.70), (.93, FL, -.10), (0, FL, -.10)], (0, 1, 0), CLOTH, 'shell'); far_driver(c, (-.46, 1.045, -.56)) if c.lo else dummy.put(c, 'shell', (-.46, 1.045, -.56), (-.46, 1.300, -1.02), lean=11, floor=FL, tilt=38, legs=False, lo=True)
    if c.hi:
        ln = s['ln']; ur = float(hu.at_side(ZB, 1.6)[0, 0]); fl = lambda q: np.stack([np.linspace(-.05, 3, 12), np.full(12, q)], -1)
        lining(c, hu, [Loop(between([(fl(1.44), 'mid'), (seg((ur, 1.2), (ur, 2.6)), 'mid'), (fl(2.31)[::-1], 'mid'), (ln['m0'], 'mid')]), h=.4, ang=40), closed(ln['wsO'], 'mid', h=.4, ang=40), closed(ln['winO'], 'mid', h=.4, ang=40)], .045, LINING)
    if c.hi: c.cap([(0, FL, -.095), (.93, FL, -.095), (.93, 2.30, -.095), (0, 2.30, -.095)], (0, 0, -1), LINING, 'shell'); c.cap([(0, 2.29, -1.18), (.56, 2.29, -1.15), (.82, 2.29, -.85), (.85, 2.29, -.10), (0, 2.29, -.10)], (0, -1, 0), LINING, 'shell')
    shellroom(c, .86, .605, 2.30, -.09, 2.20, LINING, STEELB, h=.6, rib=STEELB); shellroom(c, .86, .725, 2.30, 2.20, 2.60, LINING, STEELB, h=.6, front=False); c.cap([(0, .605, 2.20), (.86, .605, 2.20), (.86, .725, 2.20), (0, .725, 2.20)], (0, 0, -1), LINING, 'shell')
    c.box((.50, .60, 1.08), (.858, 1.02, 2.28), LINING, 'shell')
    if c.lo: return
    BAG = Style('#7b6a48', MATTE, .1); CASH = Style('#5f7d5c', MATTE, .2)
    for y in (1.10, 1.60): c.box((.42, y, .70), (.84, y+.03, 2.42), STEELD, 'shell')
    for z in (.72, 1.55, 2.38): c.box((.42, .605, z), (.455, 1.95, z+.035), STEELD, 'shell')
    for y, n in ((1.13, 3), (1.63, 1)):
        for j in range(n):
            for i in range(3-j): z = 1.72+i*.20+j*.10; c.box((.50, y+j*.062, z), (.76, y+j*.062+.056, z+.175), GOLD, 'shell', taper=(.86, .78))
    for i, z in enumerate((.80, 1.15)): c.box((.46, 1.13, z), (.80, 1.42, z+.28), CASH, 'shell'); c.box((.455, 1.13, z+.11), (.805, 1.424, z+.17), WHITEV, 'shell')
    for x, z, r in ((.26, 1.75, .19), (-.20, 1.62, .17), (.30, 2.02, .16)): c.turn([(.606, r*.85), (.70, r), (.86, r*.92), (.95, r*.45), (.98, r*.22), (1.03, r*.36), (1.03, 0)], 11, BAG, 'shell', (x, 0, z), 'y', flip=True, ang=60, mirror=False)
    for i in range(3): c.box((-.46+i*.155, .726, 2.22), (-.33+i*.155, .786, 2.56), GOLD, 'shell', taper=(.78, .88), mirror=False)
    for i in range(2): c.box((-.385+i*.155, .788, 2.22), (-.255+i*.155, .848, 2.56), GOLD, 'shell', taper=(.78, .88), mirror=False)

def running(c, s):
    """Wheels, frame, tanks, exhaust."""
    fc = Style('#54585d', METAL, .62); lipS = Style('#a3a7ac', METAL, .72); prof = [(.075, .098), (.115, .096), (.165, .082), (.215, .052), (.262, .050)]; hole = rounded([(-.24, .182), (.24, .182), (.30, .232), (-.30, .232)], .014, 2)
    for front_ in (True, False): i0 = len(c.bag); truckwheel(c, front_, .292, .350, fc, prof, holes=8, hole=hole, hub=(.082, .070), nuts=8, nutR=.140, lugs=17, lip=lipS, square=1.0, seg=34, loseg=13, disc=.20, rib=False, hubst=STEELB, nutst=STEELL)
    if c.hi:
        for f in (True, False):      # the ring that keeps a flat tyre on its rim
            O = F((c.tx, .46, c.zF if f else c.zR)); pn = 'wheelFR' if f else 'wheelRR'; i0 = len(c.bag); a = 2*math.pi/24; studs(c, Off(Flat(O+F((.172, 0, 0)), (0, 0, -1), (0, 1, 0)), 0), [(0, .279)], .0095, .009, STEELL, pn, seg=4); around(c, i0, 12, O); c.turn([(.160, .296), (.172, .288), (.172, .266)], 34, [lipS, STEELB], pn, O, flip=True)
    chassis(c, .42, -2.40, 2.50, axles=((-1.72, .46), (1.68, .46)))
    for z0, z1 in ((-.02, .92),): c.box((.56, .27, z0), (.94, .50, z1), FLARE, 'shell', .02 if c.hi else 0); [c.box((.925, .27, z-.02), (.946, .50, z+.02), STEELB, 'shell') for z in (z0+.15, z1-.15)] if c.hi else None
    pans(c, .50, [(-2.42, -1.98, .84), (-1.98, -1.30, .52, PAN2), (-1.30, -.10, .92), (-.10, 1.08, .92), (1.08, 2.22, .52)]); c.cap([(0, YC+.015, 2.17), (.98, YC+.015, 2.17), (.97, YC+.015, 2.62), (0, YC+.015, 2.62)], (0, -1, 0), PAN2, 'shell'); c.cap([(0, .50, 2.22), (.52, .50, 2.22), (.52, YC+.015, 2.22), (0, YC+.015, 2.22)], (0, 0, 1), PAN1, 'shell')
    if c.hi: spine(c, .44, -1.45, 1.5, r=.045); silencer(c, .24, .38, .42, 1.12, .125); exhaust(c, [(.24, .38, -1.2), (.24, .38, .44)], .038); exhaust(c, [(.24, .38, 1.10), (.27, .36, 1.45), (.30, .33, 1.95), (.365, .42, 2.45), (.365, .4825, 2.80)], .036, mirror=False); exhaust(c, [(.24, .38, 1.10), (-.20, .33, 1.30), (-.30, .33, 1.95), (-.365, .42, 2.45), (-.365, .4825, 2.80)], .036); card(c, 'doorR', .893, ZD+.05, -.17, .60, 1.40); sillplate(c, .90, .990, .612, ZD+.02, -.15)

def small_things(c, s):
    hu, sk = s['hu'], s['sk']
    if c.lo: return
    e = lambda x, y: tuple(hu.at_end(x, y)[0]); S = Off(hu, .014); wipers(c, S, [(e(.10, 1.455), e(.33, 1.545), e(.10, 1.530), e(.56, 1.570))], mirror=True)
    for x in (.50,): marker(c, hu, e(x, 2.262), .080, .028, AMBERR, 'shell')
    marker(c, hu, e(.0, 2.262), .080, .028, AMBERR, 'shell', mirror=False)

def ballast(lo=False):
    s = shape(); lines(s); c = VCar('ballast_lo' if lo else 'ballast', lo, r=.46, r2=.46, track=1.84, zF=-1.72, zR=1.68); c.s = s; c.room = (.875, .605, 2.31, -1.70, 2.61); Q.update(h=4.2, ang=3) if lo else None; body(c, s)
    for f in (glazing, seams, doors, arches, front, vault, rear, roof, mirrors, inside, running, small_things): f(c, s)
    c.piv.update(hood=[0, 1.42, -1.72], lights=[0, .95, -2.62], glassR=[0, 1.8, 1.5]); c.meta['tailbox'] = (.5, 2.1); c.meta['bays'] = [(.875, .60, 2.31, -1.70, 2.61, 125), (.80, .45, 1.32, -2.60, -1.72, 120)]; c.meta.update(lamps=[[-.74, .95, -2.62], [.74, .95, -2.62]], tails=[[-.86, 1.33, 2.66], [.86, 1.33, 2.66]]); return c
if __name__ == '__main__': build(ballast, 'ballast', sys.argv)
