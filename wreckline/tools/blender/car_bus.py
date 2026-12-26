"""BUS, the plain city bus of the traffic: a crash-test dummy at the wheel, nobody on board, NOT IN SERVICE. Driver, underside and plates: kit_traffic.py. Built with car_bus_common.py (on kit_b.py).
  /opt/bvenv/bin/python tools/blender/car_bus.py out.bin [--ao0: no baked shade] [--nolo] [--count] [--facing]
Signature at night: dot, dot, dash. Lying in front, standing in red behind. Doors in the second paint; they are part of the shell."""
from car_bus_common import *
import time, kit_traffic as T

zF, zR, TR, RW = -3.60, 2.90, 2.02, .48; ARCH = .555; FLOOR = .37; YS = .74; YB = .62
AMB = lamp('#ffae35'); GREY = Style('#2b2d30', MATTE, .42); GAP = 'gap'

def shape():
    zf = cf([(.05, -5.06), (.25, -5.115), (.5, -5.150), (.9, -5.160), (1.3, -5.140), (2.0, -5.075), (2.6, -5.000), (3.1, -4.92)]); zr = cf([(.05, 5.02), (.25, 5.09), (.5, 5.145), (.9, 5.160), (1.4, 5.155), (2.0, 5.125), (2.6, 5.065), (3.1, 4.99)])
    w = cf([(.05, 1.20), (.25, 1.228), (.5, 1.246), (.8, 1.255), (1.2, 1.252), (1.8, 1.238), (2.3, 1.216), (2.7, 1.190), (3.1, 1.16)])
    def pts(y):
        f, r, b = float(zf(y)), float(zr(y)), float(w(y))
        return [(0, f), (.34, f+.008), (.66, f+.040), (.92, f+.105), (b-.060, f+.215), (b-.001, f+.40), (b, f+.62)]+[(b, z) for z in (-3.9, -3.2, -2.2, -1.0, .2, 1.4, 2.5, 3.3, 3.95)]+[(b, r-.55), (b-.001, r-.34), (b-.060, r-.165), (.92, r-.065), (.66, r-.022), (.34, r-.004), (0, r)]
    top = crown([(-5.2, 2.70), (-4.8, 2.745), (-4.2, 2.780), (-3, 2.790), (3, 2.790), (4.3, 2.785), (5.2, 2.765)], .045, 1.12, 2.6); pre = Hull(pts, top, .27, 2.73, .12, .12); Z, X, L = pre.Z, pre.X, pre.L; e = (0, L)
    belt = cf([(0, 1.03), (X(.9), 1.03), (Z(-4.7), 1.035), (Z(-4.3), 1.06), (Z(-4.0), 1.19), (Z(-3.6), 1.235), (Z(-3.0), 1.24), (Z(3), 1.24), (L, 1.24)], e); cap = cf([(0, 2.655), (X(.75), 2.655), (X(1.05), 2.62), (Z(-4.5), 2.53), (Z(-4.1), 2.47), (Z(-3.5), 2.46), (Z(3), 2.46), (L, 2.46)], e)
    ra = cf([(0, .08), (X(.8), .08), (Z(-4.5), .13), (Z(4.4), .13), (X(.9, tail=True), .11), (L, .10)], e); rb = cf([(0, .10), (X(.8), .10), (Z(-4.5), .16), (Z(4.4), .16), (X(.9, tail=True), .12), (L, .12)], e)
    sk = Hull(pts, top, [(0, .285), (Z(-4.6), .28), (Z(-3), .275), (Z(3), .275), (Z(3.45), .28), (Z(3.80), .47), (Z(4.3), .49), (X(.95, tail=True), .49), (X(.66, tail=True), .48), (X(.50, tail=True), .35), (L, .31)], 2.73, ra, rb); XT = lambda x, y=None: X(x, y, True)
    s = dict(sk=sk, top=top, Z=Z, X=X, XT=XT, L=L, belt=belt, cap=cap, A=[(zF, RW, ARCH), (zR, RW, ARCH)], uF=Z(-4.80), uB=Z(-4.215), floor=FLOOR); us = np.linspace(-.02, L+.02, 900); on = lambda f: np.stack([us, F(f(sk.fold(us)))], -1)
    ln = s['ln'] = dict(us=us, sill=np.stack([us, sk.yb(sk.fold(us))], -1), belt=on(belt), cap=on(cap), h=lambda q: seg((-.02, q), (L+.02, q), 300), v=lambda z: seg((Z(z), .1), (Z(z), 2.9), 40), u=lambda u: seg((u, .1), (u, 2.9), 40), m0=seg((0, 0), (0, 3.2), 50), mL=seg((L, 0), (L, 3.2), 50))
    for n, a in zip(('aF', 'aR'), s['A']): ln[n+'f'] = side_circle(sk, *a, 88, 222); ln[n+'r'] = side_circle(sk, *a, -42, 92)
    q = sk.qb(us); ed = np.stack([us, q+.004], -1); ln['edge'] = np.concatenate([ed[::3], ed[-1:]]); return s

def body(c, s):
    sk, Z, X, XT, L, belt, cap, ln = (s[k] for k in ('sk', 'Z', 'X', 'XT', 'L', 'belt', 'cap', 'ln')); v, hh, uu_ = ln['v'], ln['h'], ln['u']; uF, uB = s['uF'], s['uB']; hs = .28; w = sk.fold; uT = s['uT'] = XT(1.00)
    us = np.unique(np.r_[even(0, X(.9), .20), even(X(.9), Z(-4.5), .10), even(Z(-4.5), Z(4.5), hs), even(Z(4.5), XT(.9), .10), even(XT(.9), L, .20)]); low = [lambda u, t=t: lerp(sk.yb(w(u)), 0*F(u)+YS, t) for t in ((0, .33, .66) if c.hi else (0, .5))]; up = [lambda u, t=t: lerp(0*F(u)+YS, belt(w(u)), t) for t in ((0, .33, .66) if c.hi else (0, .5))]; hi = [lambda u, t=t: lerp(belt(w(u)), cap(w(u)), t) for t in (np.linspace(0, 1, 6) if c.hi else (0, .5, 1))]
    pan = lambda names, st, part='shell', holes=(), rows=None, **k: c.panel(sk, [Loop(between([(ln[a] if isinstance(a, str) else a, b) for a, b in names]), h=.30 if c.hi else .16, ang=18 if c.hi else 16)]+list(holes), st, part, us, rows if rows is not None else low+up, **k); s['pan'] = pan
    ys, yb = hh(YS), hh(YB); dF, dB = uu_(uF), uu_(uB); P = PAINTS
    end = s['end'] = Z(4.64); eu = uu_(end)
    if c.lo:
        for sd, d in (('R', dB), ('L', dF)):
            with c.on(sd): pan([('aFr', 'arch'), ('sill', 'sill'), ('aRf', 'arch'), ('aRr', 'arch'), ('sill', 'sill'), (v(4.22), GAP), (ys, GAP), (uu_(uT), GAP), ('cap', GAP), (eu, GAP), ('belt', GAP), (d, GAP), ('sill', 'sill'), ('aFf', 'arch')], P, rows=[9.])
    else:
        # flanks: skirt flaps under the line YS, long panel above it, both cut by the middle door on the right
        with c.on('R'):
            pan([('aFr', 'arch'), ('sill', 'sill'), (v(-1.55), GAP), (ys, GAP)], P, rows=low); pan([('aFr', 'arch'), (ys, GAP), (v(-1.55), GAP), ('belt', GAP), (dB, GAP), ('sill', 'sill'), ('aFf', 'arch')], P)
            pan([(v(-.23), GAP), ('sill', 'sill'), (v(1.12), GAP), (ys, GAP)], P, rows=low); pan([(v(1.12), GAP), ('sill', 'sill'), ('aRf', 'arch'), (ys, GAP)], P, rows=low)
        with c.on('L'):
            pan([('aFr', 'arch'), ('sill', 'sill'), (v(-1.55), GAP), (ys, GAP)], P, rows=low); pan([('aFr', 'arch'), (ys, GAP), (v(.40), GAP), ('belt', GAP), (dF, GAP), ('sill', 'sill'), ('aFf', 'arch')], P); pan([(v(-1.55), GAP), ('sill', 'sill'), (v(.40), GAP), (ys, GAP)], P, rows=low); pan([(v(.40), GAP), ('sill', 'sill'), ('aRf', 'arch'), (ys, GAP)], P, rows=low)
        for sd, z0 in (('R', -.23), ('L', .40)):
            with c.on(sd): pan([(v(z0), GAP), (ys, GAP), ('aRf', 'arch'), ('aRr', 'arch'), (ys, GAP), (uu_(uT), GAP), ('cap', GAP), (eu, GAP), ('belt', GAP)], P, rows=up+hi)
    if c.hi: pan([('aRr', 'arch'), ('sill', 'sill'), (v(4.22), GAP), (ys, GAP)], P, rows=low)
    # grey corners that may be knocked about: the bumpers
    pan([('m0', 'mid'), ('sill', 'sill'), (dF, GAP), (yb, GAP)], GREY, 'bumperF', rows=low); pan([(v(4.22), GAP), ('sill', 'sill'), ('mL', 'mid'), (yb, GAP)], GREY, 'bumperR', rows=low); pan([(v(4.22), GAP), (yb, GAP), (uu_(uT), GAP), (ys, GAP)], P, rows=[.68])
    # face, tail, roof edge, roof
    ls = s['ls'] = [rounded([(X(.60), .745), (X(1.075), .755), (X(1.095), .895), (X(.60), .885)], .030, 3)]; ts = s['ts'] = [rounded([(uT+.018, .80), (XT(.865), .80), (XT(.865), 1.34), (uT+.018, 1.34)], .030, 3)]
    pan([('m0', 'mid'), (yb, GAP), (dF, GAP), ('belt', GAP)], P, holes=[closed(o, h=.12, ang=30) for o in ls] if c.hi else [], rows=[.62, .72, .83, .93])
    if c.lo: lo_top(c, sk, cap, F([0, X(.96), X(1.18), Z(-4.4), Z(4.4), XT(1.18), XT(.96), L]), mid=())
    ur = np.unique(np.r_[even(0, X(.9), .20), even(X(.9), Z(-4.4), .09), even(Z(-4.4), Z(4.5), .55), even(Z(4.5), XT(.9), .09), even(XT(.9), L, .20)]); uf = np.r_[-.02, ur, L+.02]; fil = [lambda u, t=t: lerp(sk.qa(u), sk.qb(u), t) for t in ((.08, .52) if c.hi else (.4,))]
    if c.hi: c.panel(sk, [Loop(between([(ln['m0'], 'mid'), (ln['cap'], GAP), (ln['mL'], 'mid'), (ln['edge'], 'seam')]), h=.30, ang=17)], P, 'shell', ur, [lambda u: cap(w(u))]+fil, [np.stack([uf, f(uf)], -1) for f in fil] if c.hi else ())
    p = sk.P(*thin(ln['edge'], .30, 17).T)[:, [0, 2]]; p[0, 0] = p[-1, 0] = 0; c.hi and c.panel(sk.top, [Loop([(p, 'seam*'), (seg(p[-1], p[0], 40), 'mid')], h=.4)], P, 'shell', even(0, 1.0, .36), list(even(-4.8, 4.9, .42)))
    # lamp corners at the back and the engine flap (part of the shell here)
    y1 = 1.375; pan([(uu_(uT), GAP), (yb, GAP), ('mL', 'mid'), (hh(y1), GAP)], P, holes=[closed(o, h=.12, ang=30) for o in ts] if c.hi else [], rows=[.62, .75, .88, 1.0, 1.12, 1.25]); s['y1'] = y1

def glass(c, s):
    sk, Z, X, XT, L, belt, cap, ln = (s[k] for k in ('sk', 'Z', 'X', 'XT', 'L', 'belt', 'cap', 'ln')); S = Off(sk, -.002); uF, uB = s['uF'], s['uB']; lo, hi = lambda u: belt(sk.fold(u)), lambda u: cap(sk.fold(u)); hg = .34; yv = 2.10; B = (.045, .045, .05, .08); bk = GLOSSB; pn = lambda S_, A, E, b, r, l=lo, h=hi, part='glassRt', hg_=hg, **k: pane(c, S_, lambda ins, r_: quad(l, h, A, E, ins, r_, n=2, h=hg_), part, b, r, h=hg, gap=k.pop('gap', None), **k); v = lambda z: (Z(z),)*2
    def row(cuts, vents=()):
        for i, (a, b) in enumerate(zip(cuts, cuts[1:])):
            A, E = (uB, uB) if a is None else v(a), v(b)
            if i in vents and c.hi: pn(S, A, E, (.045, .045, .05, .025), .035, h=yv); pn(S, A, E, (.045, .045, .025, .08), .03, l=yv)
            else: pn(S, A, E, B, .045)
    q_ = lambda n, a, b: ln[n][(ln[n][:, 0] > a) & (ln[n][:, 0] < b)]; backing(c, sk, [q_('belt', -.03, Z(4.6)), seg((0, YB), (uF, YB), 30), seg((Z(4.24), YB), (L, YB), 30), q_('cap', X(.8), Z(4.6)), seg((0, 2.34), (uF-.2, 2.34), 9), seg((uF-.2, 1.04), (uF-.2, 2.34), 9), seg((XT(1.0), s['y1']), (L, s['y1']), 9)], h=1.2)
    ys = lambda a, b: seg((Z(a), YS), (b, YS), 9); vs = lambda z, a, b: seg((Z(z), a), (Z(z), b), 9); backing(c, sk, [ys(3.43, s['uT']), vs(4.22, .32, YS)], h=1.2)      # behind the seams of the flaps, but not across a wheel or a door
    with c.on('R'): backing(c, sk, [ys(-3.07, Z(-1.57)), ys(-.21, Z(2.37)), vs(1.12, .30, YS)], h=1.2)
    with c.on('L'): backing(c, sk, [ys(-3.07, Z(2.37)), vs(-1.55, .30, YS), vs(.40, .30, 1.22)], h=1.2)
    if c.lo:
        with c.on('R'): pn(S, (uB, uB), v(4.64), B, .045); [decal(c, sk, quad(.345, 2.46, (a, a), (b, b), h=.15, n=2), PAINT2S, lift=.006, h=.3) for a, b in ((uF, uB), (Z(-1.55), Z(-.23)))]; [pn(Off(sk, .012), (a+.06,)*2, (b-.06,)*2, B, .02, l=.47, h=2.35, hg_=.15) for a, b in ((uF, uB), (Z(-1.55), Z(-.89)), (Z(-.89), Z(-.23)))]
        with c.on('L'): pn(S, (uF, uF), v(4.64), B, .045)
    if c.hi:
     with c.on('R'):
        row((None, -3.0, -1.55), (1,)); row((-.23, 1.35, 2.95, 4.64), (1,)); D = Off(sk, -.006); db = (.060, .060, .13, .11); dk = dict(black=PAINT2S, gap=GAP)
        y0 = .345; pn(D, (uF, uF), (uB, uB), db, .05, l=y0, seal=.012, **dk); [pn(D, v(a), v(b), db, .05, l=y0, seal=.012, **dk) for a, b in ((-1.55, -.89), (-.89, -.23))]
        for a, b in ((uF, uB), (Z(-1.55), Z(-.23))): c.panel(sk, [Loop(between([(ln['sill'], 'sill'), (ln['u'](b), GAP), (seg((a-.2, y0), (b+.2, y0), 9), GAP), (ln['u'](a), GAP)]))], GREY, 'shell', even(a, b, .4), [.31])
        if c.hi: P, N = sk.P(Z(-1.66), 1.04), sk.N(Z(-1.66), 1.04); c.turn([(0, .034), (.007, .032), (.007, .021)], 10, SATIN, 'shell', P, flip=True); c.turn([(.007, .021), (.0065, 0)], 10, lamp('#49e07a'), 'shell', P, flip=True)
     with c.on('L'): pn(S, (uF, uF), (uB, uB), B, .045); row((None, -3.0, -1.55, 0, 1.55, 3.10, 4.64), (1, 3))
    uA = s['uA'] = uF-.20; yD = 2.34; o = c.tri; c.tri = lambda P, N, st, part, mirror=True, col=None: o(P, N, st, part, False, col)
    pane(c, S, lambda ins, r: quad(lo, yD, (-uA, -uA), (uA, uA), ins, r, n=2, h=.22), 'glassF', (.05, .05, .06, .05), .09, h=.22)
    uR = s['uR'] = XT(1.0); pane(c, S, lambda ins, r: quad(s['y1'], hi, (uR, uR), (2*L-uR, 2*L-uR), ins, r, n=2, h=.30), 'glassR', (.085, .085, .07, .20), .09, h=.30)
    if c.hi: led(c, Off(sk, .0008), 'SORRY', L+.225, 2.418, .0190, AMB, run=True)
    del c.tri
    # black pillars and the display over the windscreen
    e1 = ln['u'](uA); yl = seg((uA+.2, yD), (-.1, yD), 60); c.panel(sk, [Loop(between([(ln['belt'], GAP), (ln['u'](uF), GAP), (ln['cap'], GAP), (ln['m0'][::-1], 'mid'), (yl[::-1], GAP), (e1, GAP)]), h=.2 if c.hi else .055, ang=17)], GLOSSB, 'shell', np.r_[even(0, X(.9), .3), even(X(.9), uF, .10)[1:]], list(even(1.0, 2.7, .3)))
    if c.hi: T = Off(sk, .0008); led(c, T, 'NOT IN SERVICE', X(.700), 2.585, .0190, AMB, run=True)
    elif c.lo: led(c, Off(sk, .010), 'NOT IN SERVICE', X(.700), 2.585, .0190, AMB)

def ends(c, s):
    """Lamps, plates, louvres, wipers, sensors."""
    sk, Z, X, XT, L, ln = (s[k] for k in ('sk', 'Z', 'X', 'XT', 'L', 'ln')); uT = s['uT']; D3 = (0, 0, 1)
    if c.hi:
        o = s['ls'][0]; c.recess(sk, closed(o, hole=False, h=.12, ang=30), .004, .040, GLOSSB, Style('#0a0a0b', MATTE, .6), 'lights', h=.3); c.panel(Off(sk, -.001), [closed(o, 'flat', False, h=.14, ang=30)], LENSS, 'lights', even(X(.6), X(1.1), .2), [9.], edge=False)
        for x in (.680, .795): u = X(x); P, N = sk.P(u, .818), sk.N(u, .818); c.projector(P-N*.022, unit(N*.2+F((0, 0, -1))), .038, sq=True, seg=6)
        u = np.linspace(X(.872), X(1.055), 5); c.bead(sk, np.stack([u, 0*u+.822], -1), .022, .026, .014, LED, 'lights', flat=True); c.bead(sk, np.stack([u, 0*u+.782], -1), .022, .010, .012, AMBERL, 'lights', flat=True)
        o = s['ts'][0]; c.recess(sk, closed(o, hole=False, h=.12, ang=30), .004, .034, GLOSSB, Style('#0a0a0b', MATTE, .6), 'lights', h=.3); c.panel(Off(sk, -.001), [closed(o, 'flat', False, h=.14, ang=30)], tint(LENSS, '#ffb0a8'), 'lights', even(uT, XT(.8), .2), [9.], edge=False); um = (uT+.018+XT(.865))/2
        box = lambda y0, y1, st, w=.036: c.bead(sk, np.stack([np.full(3, um), np.linspace(y0, y1, 3)], -1), .028, w*2, .016, st, 'lights', flat=True)
        box(1.09, 1.30, REDL); box(.985, 1.057, REDL); box(.900, .952, AMBERL); box(.825, .870, Style('#f2f5ff', MATTE, .9))
        # louvres of the engine flap, seam and latches, plates, reflectors
        for q in np.arange(.80, 1.08, .055): u = np.linspace(XT(.56), L, 3); c.bead(sk, np.stack([u, 0*u+q], -1), -.001, .030, .010, SATIN, 'shell', prof=[(-.016, 0), (-.012, .012), (.006, .004), (.012, 0)], caps=False)
        for x in (.62,): tape(c, sk, np.stack([[XT(x)]*2, [.625, 1.37]], -1), .005, BLACK)
        T.number(c, 'BUS 40', (0, 1.20, float(sk.P(L, 1.20)[2])+.014), .50, .125, 1, 'shell'); T.number(c, 'BUS 40', (0, .70, float(sk.P(0., .70)[2])-.014), .50, .120, -1, 'shell')
        red, amb = Style('#a8100c', MATTE, .92), Style('#ff8a10', TAIL, .7, .3); patch(c, sk, rounded([(XT(.95), .535), (XT(.80), .535), (XT(.80), .570), (XT(.95), .570)], .006, 2), red, 'bumperR')
        for z in (-2.30, .10, 1.85, 4.05): tape(c, sk, F([[Z(z-.05), .665], [Z(z+.05), .665]]), .026, amb, lift=.003)
        g = Off(sk, .001)
        for u0, u1 in ((.90, .05), (-.05, -.90)): t = np.linspace(0, 1, 6); b = np.stack([lerp(X(abs(u0))*np.sign(u0), X(abs(u1))*np.sign(u1), t), 1.115+.012*np.sin(t*3)], -1); c.bead(g, b, 0, .010, .016, PLASTIC, 'shell', mirror=False, caps=False, flat=True); r = F([b[2, 0], 1.045]); c.tube(g.P(*np.stack([r, b[3]]).T)-F((0, 0, .02)), .009, PLASTIC, 'shell', 4, mirror=False)
        u = np.linspace(0, X(.72), 11); [tape(c, sk, np.stack([u, 0*u+q], -1), .026, BLACK, 'bumperF', lift=.004) for q in (.445, .505)]
    else:
        c.bead(Off(sk, .004), F([[X(.62), .82], [X(1.07), .82]]), 0, .10, 0, tint(LED, '#8f99a6'), 'lights'); c.bead(Off(sk, .004), F([[uT+.05, .84], [uT+.05, 1.30]]), 0, .09, 0, tint(REDL, '#b01510'), 'lights')
    c.meta['lamps'] = [[-.90, .82, -5.12], [.90, .82, -5.12]]; c.meta['tails'] = [[-.93, 1.12, 5.12], [.93, 1.12, 5.12]]
    # eyes instead of mirrors, and the turning one on the roof
    r = sk.P(np.array([s['uF']-.10]), np.array([2.44]))[0]; at = F((1.325, 2.36, -5.13))
    if c.hi: c.tube(bend([r-F((.03, 0, 0)), r+F((.06, .02, -.03)), at+F((-.03, .02, .02))], 5), [.030, .024, .024, .024, .022], GLOSSB, 'mirrorR', 6)
    else: c.tube([r-F((.03, 0, 0)), at], .026, GLOSSB, 'mirrorR', 4)
    c.box(at+F((-.055, -.075, -.115)), at+F((.095, .045, .055)), GLOSSB, 'mirrorR', .035 if c.hi else 0)
    if c.hi: c.turn([(-.118, .024), (-.121, .018), (-.117, 0)], 10, [CHROME, Style('#10141c', MATTE, .95)], 'mirrorR', at+F((.02, -.015, 0)), 'z'); c.cap([at+F((x, y, .0565)) for x, y in ((-.03, -.045), (.07, -.045), (.07, .02), (-.03, .02))], (0, 0, 1), Style('#10141c', MATTE, .95), 'mirrorR')
    y0_ = float(sk.H(np.array([0.]), np.array([-4.35]))[0]); y = y0_+.075; n = 18 if c.hi else 7; c.hi and c.turn([(y0_-.03, .215), (y+.020, .175), (y+.040, .13)], n, SATIN, 'extra', (0, 0, -4.35), 'y', flip=True, mirror=False); c.turn([(y+(.040 if c.hi else -.10), .115), (y+.150, .115)], n, GLOSSB, 'extra', (0, 0, -4.35), 'y', flip=True, mirror=False); c.turn([(y+.150, .125), (y+.172, .120), (y+.180, .09), (y+.180, 0)] if c.hi else [(y+.15, .13), (y+.18, 0)], n, SATIN, 'extra', (0, 0, -4.35), 'y', flip=True, mirror=False)
    if c.hi: c.turn([(y+.052, .1158), (y+.060, .1158)], n, lamp('#46c8ff'), 'extra', (0, 0, -4.35), 'y', flip=True, mirror=False)
    c.piv.update(mirrorR=[float(r[0]), 2.44, float(r[2])], mirrorL=[-float(r[0]), 2.44, float(r[2])], glassF=[0, 1.7, -5.08], glassR=[0, 1.85, 5.10], glassL=[-1.24, 1.85, 0], glassRt=[1.24, 1.85, 0], lights=[0, .82, -5.12], bumperF=[-1.2, .42, -5.0], bumperR=[-1.2, .42, 5.0], extra=[0, y, -4.35])

def top(c, s):
    sk = s['sk']; H = lambda z: float(sk.H(np.array([0.]), np.array([z]))[0]); dark = Style('#c9ccce', MATTE, .5)
    pod_box(c, sk, -3.55, -1.35, .86, .235, PAINTS, nx=2, r=.04, h_=1.2); pod_box(c, sk, -.55, 3.95, .84, .200, PAINTS, nx=2, r=.04, h_=1.0)
    if c.hi:
        for z in (-2.45,): fan(c, 0, z, H(z)+.235, .29)
        flat = lambda x0, x1, z0, z1, h, st: c.cap([(x0, H(0)+h, z0), (x1, H(0)+h, z0), (x1, H(0)+h, z1), (x0, H(0)+h, z1)], (0, 1, 0), st, 'shell', False)
        for z in (.35, 1.55, 2.75): flat(-.76, .76, z-.004, z+.004, .2013, BLACK)
        for z in (-.95, 4.35): c.box((-.38, H(z)-.01, z-.30), (.38, H(z)+.045, z+.30), SATIN, 'shell', 0, mirror=False, taper=(.95, .95))
        pod_side(c, sk, .84, .200, -.30, 3.70, .045, .125, r=.04); pod_side(c, sk, .86, .235, -3.25, -1.65, .045, .165, r=.04)

def cabin_(c, s):
    s['posts'] = [-3.0, ('L', -1.55), ('L', 0.), ('L', 1.55), ('L', 3.10), ('R', 1.35), ('R', 2.95)]; ln, L, XT, Z, sk = s['ln'], s['L'], s['XT'], s['Z'], s['sk']; Lw = lit('#7d848b')
    S = [(x, z, None) for z in (-1.05, -.20, .65, 1.50) for x in (-.46, -.90)]+[(x, z, None) for z in (.65, 1.50) for x in (.46, .90)]+[(x, 4.34, None) for x in (-.88, -.44, 0, .44, .88)]+[(x, z, .645) for z in (2.55, 3.30) for x in (-.86, .86)]+[(x, -3.45, .645) for x in (.86,)]
    inside(c, s, seat=lambda *a: pseat2(*a, cloth=lit('#1f5f66')), seats=S, back=4.66, plat=2.05, step=1.6, k=1.4, doors=[('R', -4.86, -4.18), ('R', -1.58, -.20)], poles=[(-.24, -2.2), (.24, -2.2), (.52, -1.62), (.52, -.16), (-.24, .22), (.24, 1.10), (-.24, 2.0), (.30, 3.7)], rails=False, line=(-4.2, 4.5))
    # the driver's place: a box, a seat, the wheel, a half wall behind him
    c.box((-.92, FLOOR, -4.26), (-.42, .80, -3.92), lit('#1d1f23'), 'shell', mirror=False); chair(c, -.66, .74, -4.33); T.helm(c, -.66, 1.26, -4.50, r=.22, tilt=52); c.tube([(-.66, 1.20, -4.56), (-.62, .80, -4.74)], .035, lit('#1d1f23'), 'shell', 5, mirror=False); T.driver(c, (-.66, .93, -4.12), (-.66, 1.26, -4.50), lean=10)
    c.box((-1.16, FLOOR, -3.72), (-.36, 1.55, -3.69), lit('#2b2f35'), 'shell', mirror=False)
    [rod(c, (sx*.40, 2.20, -3.0), (sx*.40, 2.20, 3.3), seg=4) for sx in (1, -1)]
    c.grid(F([[(x, y, z) for y, z in ((FLOOR, -4.74), (.99, -4.78), (1.0, -5.13+.27*(abs(x)/1.1)**2.2))] for x in np.linspace(-1.1, 1.1, 7)]), lit('#3b424b'), 'shell', look=(0, .5, 1), mirror=False)
    lining(c, sk, [ln['belt'], ln['u'](s['uT']), ln['cap'], ln['u'](s['end'])], .035, Lw, h=.6); lining(c, sk, [ln['belt'], ln['u'](s['uF']), ln['cap'], ln['m0'][::-1], seg((s['uA']+.2, 2.34), (-.1, 2.34), 60)[::-1], ln['u'](s['uA'])], .05, lit('#2b2f35'), h=.6)

def chair(c, x, y, z):
    T.loft(c, x, [(y+.07, z, .22, .055, math.pi/2), (y+.09, z+.42, .24, .075, math.pi/2)], T.SEAT, 'shell', False); T.loft(c, x, [(y+.12, z+.46, .24, .06, 1.40), (y+.74, z+.58, .19, .05, 1.40)], T.SEAT, 'shell', False)
def underfloor(c):
    """What a bus shows on its side: pressed floor sheets between dark beams, propeller shaft, both axles with their air bags, tanks, silencer."""
    A, B = T.FLOORA, T.FLOORB; y = .28; a, b = zF, zR; q = lambda x0, x1, z0, z1, h, st: T._q(c, x0, x1, z0, z1, h, h, st)
    q(0, 1.06, -4.75, a-.55, y, B); q(0, .56, a-.55, a+.55, y+.10, T.VOID); q(0, 1.19, a+.55, b-.55, y, A); q(0, .56, b-.55, b+.55, y+.10, T.VOID); q(0, .56, b+.55, 4.95, y, B)
    for z in (-2.35, -1.15, .05, 1.20): T.swage(c, .24, 1.17, z-.055, z+.055, y, B, .035, 'x')
    for z0, z1 in ((-2.95, -2.45), (-2.25, -1.25), (-1.05, -.05), (.15, 1.10), (1.30, 2.25)):
        for x in (.70,): T.swage(c, x-.17, x+.17, z0+.05, z1-.05, y)
    c.grid(F([[(0, y+.09, z), (.13, y+.085, z), (.22, y-.001, z)] for z in (a+.55, b-.55)]), T.SHIELD, 'shell', 60, look=(0, -1, 0)); c.tube([(0, y+.02, a+.60), (0, y+.02, b-.60), (0, .42, b-.16)], .045, T.PIPEG, 'shell', 6, mirror=False)
    c.box((.30, y-.075, -1.98), (.80, y+.01, -1.30), T.TANKP, 'shell', 0, taper=(1.06, 1.04)); [c.box((x-.015, y-.082, -2.0), (x+.015, y-.074, -1.28), T.STRAP, 'shell') for x in (.42, .68)]
    for z in (a, b):
        c.tube([(0, .42, z), (.80, .44, z)], .055, T.CASTG, 'shell', 6); c.tube([(.44, y+.06, z-.48), (.50, .40, z), (.44, y+.06, z+.48)], .034, T.ARM, 'shell', 4)
        for e in (-.27, .27): c.turn([(.40, .10), (.47, .13), (.54, .10)][::-1], 7, T.HUBC, 'shell', (.44, 0, z+e), 'y', ang=70)
    c.turn([(b-.20, .05), (b-.08, .17), (b+.10, .17), (b+.20, .05)][::-1], 8, T.CASTG, 'shell', (0, .42, 0), 'z', mirror=False, ang=50)
    c.box((-.30, .17, 3.62), (.24, .34, 4.40), T.CASTG, 'shell', 0, mirror=False, taper=(1.05, 1.05)); c.box((.34, .20, 3.75), (.54, .32, 4.55), T.PIPEG, 'shell', 0, mirror=False); c.tube([(.44, .26, 4.5), (.44, .30, 4.86), (.62, .32, 4.98)], .036, T.PIPEG, 'shell', 6, mirror=False)
def bus(lo=False):
    KINDS['gap'].update(T.GROOVE)
    s = shape(); sk = s['sk']; c = BusCar('bus_lo' if lo else 'bus', lo, r=RW, r2=RW, track=TR, zF=zF, zR=zR); body(c, s); glass(c, s); ends(c, s); top(c, s)
    if c.hi: cabin_(c, s)
    else: c.cap([(0, .5, -4.95), (1.1, .5, -4.95), (1.1, 2.5, -4.7), (0, 2.5, -4.7)], (0, 0, -1), BLACK, 'shell')
    for a in s['A']: c.hi and arch_trim(c, sk, a, n=10, a0=-24 if a[0] < 0 else -9, wide=.040, out=.010, st=GREY, plain=True); wheelhouse(c, sk, a, .55, k=11)
    a, b = zF, zR; underfloor(c) if c.hi else (pans(c, .38, [(-4.75, 4.95, .56, T.FLOORB)], ribs=()), pans(c, .28, [(a+.55, b-.55, 1.19, T.FLOORA)], ribs=())); c.cap([(.56, .505, b+.62), (1.20, .505, b+.62), (1.14, .505, 5.0), (.56, .505, 5.05)], (0, -1, 0), T.FLOORB, 'shell'); c.hi and c.cap([(.56, .28, b+.55), (.56, .505, b+.55), (.56, .505, 5.05), (.56, .28, 4.95)], (1, 0, 0), PAN2, 'shell')
    if c.hi: [(c.box((0, .40, z-.03), (.76 if n < 0 else .48, .52, z+.03), ALU, 'shell'), c.cap([(0, .30 if n > 0 else .285, z-.05*n), (1.02 if n < 0 else .50, .30 if n > 0 else .285, z-.05*n), (1.02 if n < 0 else .50, .60, z-.05*n), (0, .60, z-.05*n)], (0, 0, n), DARK, 'shell')) for z, n in ((-4.98, -1), (5.00, 1))]
    if c.hi: plate_(c, 0, 1.12, .60, .99, -4.88, -1); plate_(c, 0, 1.06, .60, 1.36, 4.93, 1)
    cov = [(0, .060), (.07, .058), (.13, .040), (.18, .018), (.235, .006), (.32, .004)]; k = dict(w=.30, seg=17, prof=cov, holes=6, hole=(.205, .052, .030), cover=True, face=Style('#9da1a6', METAL, .55), hub=Style('#2a2c30', MATTE, .6), lip=Style('#b4b8bc', METAL, .78)); bus_wheel(c, True, **k); bus_wheel(c, False, tyre_x=.02, **k); return c

if __name__ == '__main__':
    t0 = time.time(); a = sys.argv; ao = '--ao0' not in a; out = []
    for lo in ((False,) if "--nolo" in a else (True,) if "--lo" in a else (False, True)):
        c = bus(lo)
        if '--facing' in a: facing(c)
        if '--count' in a: [print(v, k) for k, v in sorted(c.who.items(), key=lambda x: -x[1])[:40]]
        print(c.name, sum(c.stat.values()), c.stat, f'{time.time()-t0:.1f}'); out.append(fresh(c.done().finish(ao=ao, rays=20, dist=1.4, n16=True))); print('corners', len(out[-1]['P']))
    write_pack(a[1], out); print(f'{time.time()-t0:.1f} s')
