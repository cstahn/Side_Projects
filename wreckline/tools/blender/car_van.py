"""The parcel van of the traffic: THUD, driverless, electric, always late. One-box body on a Hull (car_vans_common), black visor, an envelope flap of light on its nose, a giant shipping label on its side.
  /opt/bvenv/bin/python tools/blender/car_van.py out.bin [--ao0] [--nolo] [--facing] [--count]"""
from car_vans_common import *
CLAD = Style('#1b1c1f', MATTE, .30); CARD = Style('#a87a4c', MATTE, .12); CARD2 = Style('#94683f', MATTE, .12); TAPE = Style('#cdb48a', MATTE, .5); LINER = Style('#9da1a5', MATTE, .3)

def lev(h, yf, zf, W, r=.34, bow=.12, zr=2.43, rr=.11, Wr=None):
    """One ring of the body: chart height h, height yf and depth zf of the nose in the middle, half width W, corner radius r in front, rr at the back."""
    Wr = Wr or W-.012; zb = zf+bow; z0 = zb+r; y = lambda k: lerp(yf, h, k)
    return (h, [(0, zf, yf), (.36*W, zf+.10*bow, yf), (W-r, zb-.25*bow, y(.12)), (W-.28*r, zb+.30*r, y(.45)), (W, z0, y(.85)), (W, lerp(z0, .15, .33), y(1)), (W, lerp(z0, .15, .66)), (W, .15), (W, .70), (W, 1.25), (lerp(W, Wr, .5), 1.80), (Wr, zr-rr*1.4), (Wr-.02*rr, zr-.45*rr), (Wr-.45*rr, zr-.02*rr), (Wr-rr*1.4, zr), (.36, zr+.008), (0, zr+.012)])
def shape():
    roof = crown([(-1.6, 1.965), (-1.2, 2.040), (-.6, 2.078), (.6, 2.085), (1.6, 2.075), (2.5, 2.05)], .055, .80, 2.6)
    L = [lev(.27, .26, -2.37, .892, zr=2.40), lev(.42, .41, -2.445, .925, zr=2.43), lev(.66, .64, -2.470, .936, zr=2.44), lev(.90, .86, -2.440, .936, zr=2.44), lev(1.08, 1.02, -2.330, .933, zr=2.435), lev(1.24, 1.16, -2.130, .926, zr=2.43),
         lev(1.55, 1.50, -1.830, .902, zr=2.42), lev(1.85, 1.82, -1.580, .868, zr=2.405), lev(2.05, 2.02, -1.390, .842, zr=2.39)]
    A = [(-1.62, .365, .402), (1.55, .365, .402)]; sk = Hull(L, roof, ra=.10, rb=.12, ref=2, bottom=.29); X = lambda z: float(sk.at_side(z, .8)[0, 0])
    c1 = crease([(0, .985), (1.6, .985), (3.2, .985), (sk.L, .985)], [(X(-1.3), 0), (X(-1.0), 0), (X(-.4), .17), (X(.6), .20), (X(1.6), .17), (X(2.0), 0), (X(2.2), 0)], .20, .012)
    sk.feats += [c1]+[f for a in A for f in (arch_swell(*a, .006, .16),)]; return dict(sk=sk, roof=roof, A=A, L=sk.L, c1=c1)

def lines(s):
    sk, A, L = s['sk'], s['A'], s['L']; us = np.linspace(-.03, L+.03, 400); XT = lambda x, y=.8: float(sk.at_end(x, y, True)[0, 0]); XF = lambda x, y=.7: float(sk.at_end(x, y)[0, 0]); s.update(XT=XT, XF=XF)
    ln = dict(sill=np.stack([us, 0*us+.29], -1), top=np.stack([us, sk.qb(us)+.015], -1), m0=seg((0, 0), (0, 3), 60), mL=seg((L, 0), (L, 3), 60))
    for n, a in zip(('aF', 'aR'), A): ln[n+'f'], ln[n+'r'] = side_circle(sk, *a, 88, 220), side_circle(sk, *a, -40, 92)
    ln['door'] = sk.at_side(*dense(rounded([(-1.150, .335), (-.10, .335), (-.10, 1.905), (-1.005, 1.905), (-1.575, 1.175), (-1.50, 1.00), (-1.235, .90)], [.05, .05, .04, .06, .07, .10, .16], 6), .05, True).T)
    # nose: bumper, visor for lamps and sensors, bonnet flap
    ln['bmpT'] = np.stack([us, 0*us+.675], -1); ue = s['ue'] = XF(.90, .75)
    ln['vis'] = rounded([(-.03, .600), (ue-.12, .615), (ue+.02, .745), (ue-.03, .915), (-.03, .930)], [0, .10, .07, .05, 0], closed=False)
    ln['hoodU'] = np.stack([us, 0*us+1.180], -1); ln['hoodS'] = bend([(.80, .85), (.80, .95), (.80, 1.08), (.83, 1.25)]); ln['m0d'] = ln['m0'][::-1]
    ln['ws'] = rounded([(-.03, 1.215), (1.075, 1.255), (.985, 1.60), (.835, 1.885), (-.03, 1.918)], [0, .06, .5, .05, 0], closed=False)
    # tail
    ln['gateS'] = np.concatenate([end(sk, (.800, .40), (.800, 1.1), (.765, 2.02), tail=True)]); ln['gateB'] = np.stack([us, 0*us+.505], -1); ln['gateT'] = np.stack([us, 0*us+1.955], -1)
    zl = XT(.835); zs = float(sk.at_side(2.335, .9)[0, 0]); ln['lamp'] = rounded([(zs, .80), (zl, .80), (zl+.006, 1.40), (zs+.01, 1.40)], .022, 4)
    ln['slide'] = sk.at_side(*dense(rounded([(-.045, .345), (1.085, .345), (1.085, 1.915), (-.045, 1.915)], [.03, .10, .05, .03], 5), .06, True).T)
    s['ln'] = ln; return ln

def van(lo=False):
    s = shape(); sk, A, L = s['sk'], s['A'], s['L']; c = VCar('van_lo' if lo else 'van', lo, r=.365, r2=.365, track=1.63, zF=-1.62, zR=1.55); c.platestep = .12; c.room = (.83, .47, 1.96, -1.95, 2.33); Q.update(h=5, ang=3.3) if lo else None; ln = lines(s); ue, XT, XF = s['ue'], s['XT'], s['XF']
    H = .20; uu = np.unique(np.r_[even(0, XF(.62), .14), even(XF(.62), XF(.92, .8), .10), even(XF(.92, .8), XT(.925), H), even(XT(.78), L, .14)]); fw = flow(sk, uu, [s['c1'].y], [s['c1']] if c.hi else [], h=.18, nf=2, tight=(-1, 1))
    fw[2].extend(posts_(sk) if c.lo else posts_(sk, (.985, .62, .10)))
    pan = lambda names, st, part, holes=(), zones=(), **k: panelz(c, sk, [Loop(between([(ln[a] if isinstance(a, str) else a, b) for a, b in names]), h=.22, ang=24)]+list(holes), st, part, *fw, zones=zones, h=.22, ang=24, **k); hl = lambda p: closed(p, 'hole', h=.22, ang=26); mid = lambda u, a, b: seg((u, a), (u, b), 9)
    # black visor: windscreen, pillars and door glass read as one band
    band = np.concatenate([[(-.05, 1.175)], [(u, 1.175+.055*step(u/1.5)) for u in np.linspace(0, 1.3, 12)], sk.at_side(*dense([(-1.45, 1.225), (.03, 1.195), (.19, 1.84)], .1).T), sk.at_side(*dense([(.10, 1.865), (-.9, 1.875)], .12).T), [(u, q) for u, q in zip(np.linspace(1.12, 0, 9), np.linspace(1.89, 1.945, 9))], [(-.05, 1.945)]]); vz = [([band], GLOSSB)]
    clad = np.concatenate([[(XF(.86, .5), .0), (XF(.86, .5), .455)], sk.at_side(*arc(A[0][:2], .447, 168, 12, 40).T), sk.at_side(*arc(A[1][:2], .447, 168, 12, 40).T), [(XT(.86, .5), .455), (XT(.86, .5), .0)]]); cz = ([clad], CLAD, 11)
    win = sk.at_side(*dense(rounded([(-1.475, 1.250), (-.155, 1.235), (-.150, 1.830), (-1.045, 1.830)], [.05, .035, .045, .06], 5), .05, True).T)
    # shell: one outline, the doors are holes in it; right side with the sliding door, left side plain
    walk = [('bmpT', 'gap'), ('aFf', 'arch'), ('aFr', 'arch'), ('sill', 'sill'), ('aRf', 'arch'), ('aRr', 'arch'), ('gateB', 'gap'), ('gateS', 'gap'), ('gateT', 'gap'), ('mL', 'mid'), (ln['top'][::-1], 'mid'), ('m0d', 'mid'), (ln['ws'][::-1], 'hole'), ('m0d', 'mid'), ('hoodU', 'gap'), (ln['hoodS'][::-1], 'gap'), (ln['vis'][::-1], 'hole')]
    lampH = hl(ln['lamp']); doorH = closed(ln['door'], 'gap', h=.22, ang=26); slideH = closed(ln['slide'], 'gap', h=.22, ang=26)
    # the livery: a shipping label over the whole load space
    def label(left):
        z0, z1, y0, y1 = .215, 2.02, 1.115, 1.835; zc = (z0+z1)/2; R = lambda x0, x1, a, b, r=.03: rounded([(x0, a), (x1, a), (x1, b), (x0, b)], r, 4); w = (z1-z0)/2; on = lambda q: onside(sk, [dense(p, .10, True)[:-1] for p in q], zc, 0, left); f = lambda q: onside(sk, q, zc, 0, left)
        word = letters('THUD', .300, 'InterDisplay-Black', track=.01, at=(-w+.07, 1.400), align=0, n=3); bars = []; x = w-.52; rnd = random.Random(5)
        for k in range(6): b = rnd.choice([.014, .022, .036]); bars.append(R(x, x+b, 1.40, 1.70, 0)); x += b+rnd.choice([.018, .030])
        o = [F([(-w, y0), (w, y0), (w, y1), (-w, y1)])]
        if c.lo: return [(on(o), PAINT2S), (on([F([(-w+.1, 1.40), (w-.75, 1.40), (w-.75, 1.70), (-w+.1, 1.70)])]), INKV)]
        return [(on([R(-w-.016, w+.016, y0-.016, y1+.016, .045)]), INKV), (on([R(-w, w, y0, y1, .032)]), PAINT2S), (f(word), INKV), (f(bars), INKV), (on([R(-w, w, 1.312, 1.322, 0)]), INKV)]
    fz = vz+[cz]
    for left in (False, True):
        m = 'L' if left else False; Z = fz+label(left); pan(walk, PAINTS, 'shell', [closed(ln['door'], 'gap', h=.22, ang=26), hl(ln['lamp'])]+([] if left or c.lo else [closed(ln['slide'], 'gap', h=.22, ang=26)]), Z, mirror=m)
        if not left and c.hi: panelz(c, sk, [closed(ln['slide'], 'cut', False, h=.22, ang=26)], PAINTS, 'shell', *fw, zones=Z, h=.22, ang=24, mirror=False)
        zc = 1.1175; at = lambda x, y: sk.at_side(zc+(x if left else -x), y)[0]; d = 1 if left else -1
        small(c, sk, 'PARCELS. THEY LAND.', at(-.835, 1.180), .078, INKV, 'shell', m, d, align=0)
    p = thin(ln['top'], .11, 12); p = sk.P(*p.T)[:, [0, 2]]; p[0, 0] = p[-1, 0] = 0; tq = thin(ln['top'], .11, 12)
    c.panel(Field(s['roof']), [Loop([(p, 'seam*'), (seg(p[-1], p[0], 9), 'mid')])], PAINTS, 'shell', even(0, .8, .28), list(even(-1.4, 2.35, .28)))
    behind(c, sk, np.concatenate([ln['door'], ln['door'][:1]]), h=.30); g0 = ln['gateS']; behind(c, sk, g0[g0[:, 1] < 1.86], h=.4); behind(c, sk, seg((L-.02, .52), (L-.02, 1.94), 9), w=.05, h=.5)
    # doors with glass
    panelz(c, sk, [closed(ln['door'], 'gap', False, h=.22, ang=26), hl(win)], PAINTS, 'doorR', *fw, zones=fz, h=.22, ang=24, back=LINER, thick=.05); g = Off(sk, -.004); slab(c, sk, win, .004, 'glassRt', GLASSS, .022, h=.3, rim='doorR')
    w0 = Loop(between([(ln['ws'], 'flat'), (ln['m0d'], 'mid')])); wo = w0.p; wi = grow(wo, np.where(np.abs(wo[:, 0])+np.abs(np.roll(wo[:, 0], -1)) < 1e-6, 0, -.03)); c.panel(g, [Loop([(np.concatenate([wi, wi[:1]]), 'flat')], h=.12)], GLASSS, 'glassF', *fw[:2], edge=False)
    if c.hi: c.strip(g.P(*wo.T), g.P(*wi.T), g.N(*wo.T), g.N(*wi.T), GLOSSB, 'shell', close=True, mask=np.abs(wo[:, 0])+np.abs(np.roll(wo[:, 0], -1)) > 1e-6)
    # bonnet flap, bumpers
    pan([(ln['vis'], 'hole'), ('hoodS', 'gap'), ('hoodU', 'gap'), ('m0d', 'mid')], PAINTS, 'hood', back=SATIN, thick=.02)
    ln['slotB'] = rounded([(-.03, .375), (.62, .375), (.68, .47), (-.03, .47)], [0, .02, .03, 0], closed=False)
    pan([('sill', 'sill'), ('aFf', 'arch'), ('bmpT', 'gap'), (ln['vis'][::-1], 'hole'), ('m0d', 'mid'), (ln['slotB'][::-1], 'hole'), ('m0d', 'mid')], PAINTS, 'bumperF', zones=[([F([(-.1, .1), (XF(.86, .5), .1), (XF(.86, .5), .455), (XF(.80, .5), .340), (-.1, .340)])], CLAD), cz])
    pan([('sill', 'sill'), ('mL', 'mid'), (ln['gateB'][::-1], 'gap'), ('aRr', 'arch')], CLAD, 'bumperR')
    # rear doors: one part, a shut line down the middle, glass in both
    pane = sk.at_end(*dense(rounded([(.095, 1.30), (.665, 1.30), (.645, 1.83), (.095, 1.83)], .045, 5), .05, True).T, True); go = [(ln['gateB'], 'gap'), ('mL', 'gap'), (ln['gateT'][::-1], 'gap'), (ln['gateS'][::-1], 'gap')]
    words = letters('NOBODY DRIVES LIKE US.', .078, 'InterDisplay-Bold', track=.05, n=2) if c.hi else []; bz = sk.at_end(*dense(rounded([(-.01, 1.035), (.765, 1.035), (.735, 1.905), (-.01, 1.905)], [0, .05, .05, 0], 4), .10, True).T.clip(0), True); bz[:, 0] = np.where(bz[:, 0] > L-.004, L+.03, bz[:, 0])
    for left in (False, True): pan(go, PAINTS, 'trunk', [closed(pane, 'hole', h=.22, ang=26)], [([bz], GLOSSB)]+([(onend(sk, [q*[-1 if left else 1, 1] for q in words], 0, 1.120), WHITEV)] if words else []), mirror='L' if left else False, back=LINER, thick=.035)
    window(c, g, pane, 'trunk', 0 if c.lo else .022, GLOSSB, h=.2)
    ur = float(sk.at_side(-.06, 1.5)[0, 0]); fl = lambda q: np.stack([np.linspace(-.05, 3.2, 12), np.full(12, q)], -1); lining(c, sk, [Loop(between([(fl(1.17), 'mid'), (seg((ur, 1.0), (ur, 2.2)), 'mid'), (fl(1.985)[::-1], 'mid'), (ln['m0d'], 'mid'), (ln['ws'][::-1], 'mid'), (ln['m0d'], 'mid')]), h=.4, ang=40), closed(win, 'mid', h=.4, ang=40)], .035, LINER) if c.hi else None
    if c.hi: c.cap([(0, 1.945, -1.30), (.52, 1.945, -1.24), (.74, 1.945, -.95), (.79, 1.945, -.10), (0, 1.945, -.10)], (0, -1, 0), LINER, 'shell')
    c.i0 = len(c.bag); lamps(c, s); inside_(c, s); outside(c, s); return s, c, pan, walk

def lamps(c, s):
    sk, ln, L, ue = s['sk'], s['ln'], s['L'], s['ue']; vo = Loop(between([(ln['vis'], 'hole'), (ln['m0d'], 'mid')]), h=.10, ang=20); c.recess(sk, vo, .010, .030, GLOSSB, GLOSSB, 'lights', h=.16)
    # the flap of an envelope, drawn with one line of light
    v = F([(0, .688), (.18, .708), (ue-.13, .842), (ue-.065, .872)]); v = np.concatenate([[(-.0, .688)], bend(v, 24)[1:]]); c.bead(sk, thin(v, .12, 16), .028, .020, .014, LED, 'lights', flat=True, caps=False)
    if c.hi:
        c.panel(Off(sk, -.002), [vo], LENSS, 'lights', even(0, ue, .16), [.70, .82], edge=False)
        for u, q in ((.66, .690), (.78, .700)): P, N = sk.P(u, q), sk.N(u, q); raised(c, Off(sk, -.028), rrect(.046, .034, .008, 2)+[u, q], .010, LED, 'lights', .008, h=.3)
        P, N = sk.P(0., .845), sk.N(0., .845); c.turn([(float(P[2])+.030, .034), (float(P[2])+.012, .030), (float(P[2])+.016, .018), (float(P[2])+.016, 0)], 12, [SATIN, CHROME, Style('#0c1a24', MATTE, 1.0)], 'lights', (0, float(P[1]), 0), 'z')
        so = Loop(between([(ln['slotB'], 'hole'), (ln['m0d'], 'mid')]), h=.12, ang=20); c.recess(sk, so, .010, .05, SATIN, GRILL, 'bumperF', dirv=(0, 0, 1), h=.16)
    # tail: the same flap, lying on its side; both point at the middle
    q = ln['lamp']; a, b = q.min(0), q.max(0); c.recess(sk, closed(q, 'hole', False, h=.10), .008, .030, GLOSSB, GLOSSB, 'lights', h=.16); m = (a[1]+b[1])/2; v = F([(a[0]+.022, b[1]-.035), (b[0]-.022, m), (a[0]+.022, a[1]+.035)]); c.bead(sk, dense(v, .10), .028, .020, .016, REDL, 'lights', flat=True, caps=False)
    if c.hi: c.panel(Off(sk, -.002), [closed(q, 'hole', False, h=.10)], tint(LENSS, '#ff6a5c'), 'lights', even(a[0], b[0], .16), [m], edge=False); t = np.linspace(L-.26, L, 5); c.bead(sk, np.stack([t, 0*t+2.0], -1), .002, .022, .010, REDL, 'lights')
    c.piv['lights'] = [0, .78, -2.44]; c.meta['tailbox'] = (.5, 1.6); c.meta.update(lamps=[[-.66, .74, -2.42], [.66, .74, -2.42]], tails=[[-.88, 1.10, 2.42], [.88, 1.10, 2.42]])

def inside_(c, s):
    """No seat, no wheel: a shelf of electronics under the glass, a rack of parcels where the driver should be, the load behind a bulkhead."""
    sk = s['sk']; u = np.linspace(0, 1.05, 6 if c.hi else 3); e = sk.P(u, 0*u+1.20); e[0, 0] = 0
    if c.lo: c.grid(np.stack([e+F((0, 0, .02)), e*[1, 0, 0]+F((0, 1.06, -1.30))], 1), PLASTIC, 'shell', look=(0, 1, 1)); c.cap([(0, .5, -.6), (.86, .5, -.6), (.86, 1.9, -.6), (0, 1.9, -.6)], (0, 0, -1), CARD2, 'shell'); return
    c.grid(np.stack([e*[.985, 1, 1]+F((0, -.01, .008)), e*[.95, 0, 0]+F((0, 1.10, -1.42)), e*[.95, 0, 0]+F((0, 1.05, -1.36)), e*[.95, 0, 0]+F((0, .46, -1.34))], 1), PLASTIC, 'shell', 35, look=(0, 1, 1))
    c.box((-.26, 1.10, -1.60), (.26, 1.19, -1.40), SATIN, 'shell', .02, mirror=False); [c.box((x, 1.13, -1.405), (x+.06, 1.145, -1.396), Style(k, GLOW, .5, .25), 'shell', mirror=False) for x, k in ((-.2, '#63d8ff'), (-.1, '#63d8ff'), (0, '#ffb13c'))]
    c.cap([(0, .46, -1.95), (.84, .46, -1.95), (.84, .46, -.12), (0, .46, -.12)], (0, 1, 0), PLASTIC, 'shell'); shellroom(c, .80, .52, 1.93, -.12, 2.28, LINER, CLAD, h=1.2, rib=None); c.cap([(0, .46, -.121), (.84, .46, -.121), (.84, 1.92, -.121), (0, 1.92, -.121)], (0, 0, -1), LINER, 'shell')
    for y in (.80, 1.28): c.box((0, y, -.66), (.74, y+.025, -.14), ALU, 'shell')
    c.box((.70, .46, -.68), (.735, 1.72, -.64), ALU, 'shell')
    def box(x, y, z, w, h, d, st=CARD): c.box((x, y, z), (x+w, y+h, z+d), st, 'shell', mirror=False); m = x+w/2; c.cap([(m-.03, y+h+.001, z), (m+.03, y+h+.001, z), (m+.03, y+h+.001, z+d), (m-.03, y+h+.001, z+d)], (0, 1, 0), TAPE, 'shell', False); [c.cap([(m-.03, y+h*.55, zz), (m+.03, y+h*.55, zz), (m+.03, y+h, zz), (m-.03, y+h, zz)], (0, 0, sg), TAPE, 'shell', False) for zz, sg in ((z-.001, -1), (z+d+.001, 1))]
    for b in ((-.66, .825, -.62, .42, .30, .40), (-.18, .825, -.60, .30, .38, .36, CARD2), (.20, .825, -.64, .46, .24, .44), (-.20, 1.305, -.62, .50, .22, .42), (-.70, .53, 1.46, .72, .52, .60), (.12, .53, 1.58, .56, .62, .56, CARD2), (-.62, 1.05, 1.60, .46, .36, .44, CARD2)): box(*b)

def outside(c, s):
    sk, A, L, XT = s['sk'], s['A'], s['L'], s['XT']; sd = lambda *p: sk.at_side(*F(p).T)
    for a in A: house(c, sk, a, .56, low=.29)
    # floor with the battery, beams
    c.box((0, .19, -1.12), (.74, .31, 1.06), CASE, 'shell')
    if c.hi: c.cap([(0, .27, -2.32), (.76, .27, -2.2), (.62, .27, -1.0), (0, .27, -1.0)], (0, -1, 0), BLACK, 'shell'); c.cap([(0, .28, 1.0), (.62, .28, 1.0), (.62, .28, 1.95), (.80, .28, 2.36), (0, .28, 2.40)], (0, -1, 0), BLACK, 'shell')
    nosebay(c, -2.22, .54, .34, 1.02, -2.03, electric=True, plain=True); crash(c, .52, -2.32, .44); crash(c, .42, 2.33, .70); c.grid(F([[(a, .30, 2.36), (a, .52, 2.36), (a, .52, 2.20)] for a in (0, .86)]), CLAD, 'shell', look=(0, .3, 1))
    # wheels with aero covers
    f = Style('#c4c7cb', METAL, .74); cov = Style('#1c1d20', MATTE, .5); prof = [(.050, .082), (.10, .088), (.16, .086), (.236, .072)]
    for front in (True, False): truckwheel(c, front, .247, .215, f, prof, holes=5, hole=rounded([(-.16, .115), (.16, .105), (.40, .196), (.28, .212), (-.05, .205)], .012, 2), hub=(.062, .012), nuts=0, hubst=cov, capst=GLOSSB, rib=False, simple=True, seg=32, loseg=8, hseg=14, h=.14, barrel=Style('#0d0d0e', METAL, .4))
    # sensor pods where the mirrors used to be, a drum and four eyes on the roof
    for pn in ('mirrorR',):
        P = sk.P(*sd((-1.52, 1.085))[0]); x = float(P[0]); c.piv['mirrorR'] = [x-.01, 1.085, -1.52]; c.piv['mirrorL'] = [-x+.01, 1.085, -1.52]; c.box((x-.04, 1.030, -1.61), (.992, 1.140, -1.43), GLOSSB, pn, .024, taper=(.9, .8), seg=1)
        if c.hi: c.turn([(-1.600, .036), (-1.622, .034), (-1.616, .020), (-1.616, 0)], 10, [SATIN, CHROME, Style('#0c1a24', MATTE, 1.0)], pn, (x+.028, 1.083, 0), 'z'); c.box((.989, 1.075, -1.56), (.9935, 1.087, -1.47), AMBERR, pn)
    y0 = float(s['roof'](0., -.7)); c.piv['extra'] = [0, y0, -.70]; c.box((0, y0-.04, -1.02), (.34, y0+.045, -.36), GLOSSB, 'extra', .03, taper=(.90, .84), seg=1)
    if c.lo: c.turn([(y0+.04, .09), (y0+.185, .085), (y0+.185, 0)], 5, GLOSSB, 'extra', (0, 0, -.70), 'y', flip=True)
    else:
        c.turn([(y0+.035, .105), (y0+.058, .100), (y0+.066, .088)], 12, SATIN, 'extra', (0, 0, -.70), 'y', flip=True); c.turn([(y0+.066, .086), (y0+.150, .086)], 12, Style('#0a1218', MATTE, 1.0), 'extra', (0, 0, -.70), 'y', flip=True); c.turn([(y0+.150, .092), (y0+.172, .092), (y0+.186, .078), (y0+.186, 0)], 12, GLOSSB, 'extra', (0, 0, -.70), 'y', flip=True, ang=50)
        for x, z, d in ((.26, -.98, (.35, .1, -1)),): p = F((x, y0+.012, z)); c.tube([p, p+unit(d)*.045], .024, GLOSSB, 'extra', 8, caps=True)
        c.box((-.02, y0+.045, -.52), (.02, y0+.050, -.40), Style('#ffb13c', GLOW, .6, .30), 'extra', mirror=False)
    c.piv.update(doorR=[.92, .80, -1.18], doorL=[-.92, .80, -1.18], bumperF=[-.88, .42, -2.12], bumperR=[-.88, .40, 2.36], hood=[0, 1.155, -2.12], trunk=[0, 1.95, 2.41])
    # step, plate, small working parts
    raised(c, sk, rounded([(XT(.86, .42), .335), (L, .335), (L, .490), (XT(.86, .42), .490)], [.03, 0, 0, .03], 4), .048, SATIN, 'bumperR', .012, h=.2)
    if c.lo: return
    P = sk.P(L, .41); nplate(c, (0, .412, float(P[2])+.056), .42, .098, 'THD 404')
    for z, y, w in ((-.24, 1.045, .15),): raised(c, sk, sk.at_side(*rounded([(z-w/2, y-.017), (z+w/2, y-.017), (z+w/2, y+.017), (z-w/2, y+.017)], 0).T), .010, GLOSSB, 'doorR', .004)
    raised(c, sk, sk.at_side(*rounded([(.02, 1.028), (.17, 1.028), (.17, 1.062), (.02, 1.062)], 0).T), .010, GLOSSB, 'shell', .004, mirror=False)
    c.floor(sk, closed(sk.at_side(*dense(rounded([(1.10, 1.030), (2.16, 1.030), (2.16, 1.060), (1.10, 1.060)], .010, 3), .2, True).T), 'flat', False), -.0025, INKV, 'shell', .2, False)
    q = side(sk, (1.10, 1.028), (2.16, 1.028)); c.bead(sk, thin(q, .2, 20), -.001, .008, .008, ALU, 'shell', mirror=False, flat=True, caps=False); q = side(sk, (1.10, 1.063), (2.16, 1.063)); c.bead(sk, thin(q, .2, 20), -.001, .008, .008, ALU, 'shell', mirror=False, flat=True, caps=False)
    R4 = lambda a, b, w, h: F([(a-w/2, b-h/2), (a+w/2, b-h/2), (a+w/2, b+h/2), (a-w/2, b+h/2)])
    for z in (-.62, .60): patch(c, sk, R4(*sd((z, .395))[0], .09, .026), AMBERR, 'doorR' if z < 0 else 'shell', h=.2)
    patch(c, sk, R4(XT(.70, .62), .575, .08, .030), REDR, 'trunk', h=.2)
    wipers(c, Off(sk, -.004), [((.10, 1.232), (.50, 1.262), (.08, 1.258), (.93, 1.290))]); raised(c, sk, rounded([(L-.060, .72), (L-.028, .72), (L-.028, .94), (L-.060, .94)], .010, 3), .022, SATIN, 'trunk', .006)
if __name__ == '__main__': build(lambda lo: van(lo)[1], 'van', sys.argv)
