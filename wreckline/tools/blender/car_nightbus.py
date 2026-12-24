"""NIGHT SERVICE: an eleven-metre city bus, tuned by people who should not have been given the keys. Built with car_bus_common.py (on kit_b.py).
  /opt/bvenv/bin/python tools/blender/car_nightbus.py out.bin [--ao0: no baked shade, faster] [--count: triangles per function] [--nolo] [--facing]
Signature at night: a bracket of light in every corner, white in front, red behind: up beside the glass and in along the waist, and an engine that glows behind its slats. Destination: TOTAL LOSS.
Two-tone: skirts, tail bumper and one band that climbs from the skirt to the roof wear the second colour. A lifted third axle fills the tail: seen from behind the bus stands on tyres."""
from car_bus_common import *
import time

zF, zR, TR, RW = -3.55, 2.80, 2.02, .48; zT, yT, RT = 4.18, .530, .530; ARCH = .560; YS = .80; FLOOR = .37
AMB = lamp('#ffae35')

def shape():
    zf = cf([(.05, -4.99), (.22, -5.075), (.40, -5.135), (.60, -5.163), (.80, -5.170), (.98, -5.160), (1.12, -5.130), (1.6, -5.055), (2.1, -4.975), (2.6, -4.885), (3.1, -4.78)])
    zr = cf([(.05, 4.96), (.25, 5.05), (.45, 5.125), (.70, 5.158), (1.0, 5.165), (1.45, 5.150), (2.0, 5.105), (2.6, 5.025), (3.1, 4.94)])
    w = cf([(.05, 1.185), (.25, 1.215), (.5, 1.238), (.8, 1.250), (1.0, 1.252), (1.3, 1.244), (1.8, 1.224), (2.3, 1.196), (2.7, 1.166), (3.1, 1.13)])
    def pts(y):
        f, r, b = float(zf(y)), float(zr(y)), float(w(y))
        return [(0, f), (.34, f+.006), (.66, f+.034), (.93, f+.086), (b-.070, f+.170), (b-.001, f+.340), (b, f+.56)]+[(b, z) for z in (-3.95, -3.3, -2.4, -1.2, 0, 1.2, 2.4, 3.3, 3.95)]+[(b, r-.55), (b-.001, r-.33), (b-.060, r-.150), (.93, r-.060), (.66, r-.022), (.34, r-.004), (0, r)]
    top = crown([(-5.2, 2.765), (-4.8, 2.815), (-4.2, 2.850), (-3, 2.862), (3, 2.862), (4.3, 2.855), (5.2, 2.835)], .045, 1.10, 2.6)
    s = dict(top=top); pre = Hull(pts, top, .27, 2.8, .15, .15); Z, X = pre.Z, pre.X; L = pre.L; s['L'] = L
    # the waist: under the windscreen, down at the driver's window, then up over the front wheel and level to the tail
    belt = cf([(0, .958), (X(.5), .960), (X(1.0), .985), (Z(-4.8), 1.015), (Z(-4.45), 1.03), (Z(-4.1), 1.10), (Z(-3.7), 1.165), (Z(-3.2), 1.175), (Z(-2), 1.175), (Z(3), 1.175), (Z(4.6), 1.175), (L, 1.175)], (0, L))
    cap = cf([(0, 2.735), (X(.7), 2.735), (X(1.0), 2.73), (Z(-4.85), 2.69), (Z(-4.55), 2.60), (Z(-4.2), 2.535), (Z(-3.8), 2.52), (Z(-3), 2.52), (Z(3), 2.52), (Z(4.6), 2.52), (L, 2.52)], (0, L))
    cr = cf([(0, .80), (Z(-4.8), .86), (Z(-4.2), .92), (Z(-3), .985), (Z(3), .985), (Z(4.4), .985), (L, .985)], (0, L))
    c1 = crease(cr, [(Z(-3.05), 0), (Z(-2.85), 0), (Z(-2.3), .42), (Z(1.6), .42), (Z(2.05), 0), (Z(2.15), 0)], .20, .012)
    A = [(zF, RW, ARCH), (zR, RW, ARCH), (zT, yT, RT)]
    ra = cf([(0, .10), (X(.8), .10), (Z(-4.6), .14), (Z(-4), .16), (Z(4), .16), (X(.9, tail=True), .13), (L, .12)], (0, L)); rb = cf([(0, .12), (X(.8), .12), (Z(-4.6), .15), (Z(-4), .19), (Z(4), .19), (X(.9, tail=True), .14), (L, .14)], (0, L))
    sk = Hull(pts, top, [(0, .29), (X(.9), .29), (Z(-4.7), .285), (Z(-3), .27), (Z(3), .27), (Z(4.0), .27), (Z(4.30), .30), (Z(4.52), .59), (Z(4.70), .60), (X(1.0, tail=True), .60), (X(.72, tail=True), .60), (X(.58, tail=True), .44), (X(.42, tail=True), .37), (L, .35)], 2.8, ra, rb, [c1]); s.update(sk=sk, Z=Z, X=X, belt=belt, cap=cap, crease=c1, A=A, uF=Z(-4.80), uB=Z(-4.195)); return s

def lines(s):
    sk, Z, X, L, belt, cap = (s[k] for k in ('sk', 'Z', 'X', 'L', 'belt', 'cap')); us = np.linspace(-.02, L+.02, 900); XT = lambda x, y=None: X(x, y, True); on = lambda f: np.stack([us, F(f(sk.fold(us)))], -1); v = lambda z, a=.1, b=2.9: seg((Z(z), a), (Z(z), b), 40)
    ln = dict(sill=np.stack([us, sk.yb(sk.fold(us))], -1), belt=on(belt), cap=on(cap), ys=seg((-.02, YS), (L+.02, YS), 300), c0=seg((0, 0), (0, 3.2), 60), cL=seg((L, 0), (L, 3.2), 60), v=v, us=us, XT=XT)
    for n, a in zip(('aF', 'aR', 'aT'), s['A']): ln[n+'f'] = side_circle(sk, *a, 88, 222); ln[n+'r'] = side_circle(sk, *a, -42, 92)
    q = sk.qb(us); ln['edge'] = np.stack([us, q+.004], -1)
    ln['sweep'] = bend([(Z(4.62), .95), (Z(4.52), 1.175), (Z(4.24), 1.75), (Z(3.98), 2.30), (Z(3.86), 2.62)])
    return ln

def flowrows(s, lo, hi, h=.078): return list(even(lo, hi, h))
def body(c, s):
    sk, Z, X, L, belt, cap = (s[k] for k in ('sk', 'Z', 'X', 'L', 'belt', 'cap')); ln = s['ln'] = lines(s); XT, v = ln['XT'], ln['v']; uF, uB = s['uF'], s['uB']; hs = .23
    us = np.unique(np.r_[even(0, X(.9), .10), even(X(.9), Z(-4.6), .055), even(Z(-4.6), Z(4.55), hs), even(Z(4.55), XT(.9), .055), even(XT(.9), L, .10)]); cr = s['crease']; uc = us[(us > Z(-2.9)) & (us < Z(2.1))]
    crl = [np.stack([uc, cr.y(uc)+k*cr.r], -1) for k in (-1, 1)] if c.hi else []
    low = [lambda u, t=t: lerp(sk.yb(sk.fold(u)), 0*F(u)+YS, t) for t in np.linspace(0, 1, 5 if c.hi else 3)[:-1]]; up = [lambda u, t=t: lerp(0*F(u)+YS, belt(sk.fold(u)), t) for t in np.linspace(0, 1, 4 if c.hi else 3)[:-1]]
    pan = lambda names, st, part, holes=(), rows=None, lines=(), surf=sk, u=us, **k: c.panel(surf, [TrueLoop(surf, between([(ln[a] if isinstance(a, str) else a, b) for a, b in names]), h=.26 if c.hi else .15)]+list(holes), st, part, u, rows if rows is not None else low+up, lines, band=.05 if c.hi else 0, **k)
    dF, dB = seg((uF, .1), (uF, 2.9), 60), seg((uB, .1), (uB, 2.9), 60)
    # ---- the second colour: everything under the flap line, and a band that runs up behind the last window parallel to the sweep
    sw = ln['sweep'][::3]; sw = sw[sw[:, 1] > .955]; BW = s['band'] = (.150, .742); skirt = [(F([(uB, .02), (L+.1, .02), (L+.1, YS-.006), (uB, YS-.006)]), PAINT2S)]; bnd = np.concatenate([[[sw[0, 0]+.085+BW[0], YS-.03]], sw+[BW[0], 0], (sw+[BW[1], 0])[::-1], [[sw[0, 0]+.085+BW[1], YS-.03]]]); band_ = [(bnd, PAINT2S)]
    # ---- rear quarter with the sweep up to the roof: one panel from the mid door (right) or the seam (left) to the tail lamps
    uT = s['uT'] = XT(1.02); tb = s['tb'] = seg((uT, .1), (uT, 2.9), 60); yB = s['yB'] = .665; yb_ = seg((0, yB), (L+.02, yB), 200); cutR = v(3.44)
    rowsU = [lambda u, t=t: lerp(belt(sk.fold(u)), cap(sk.fold(u)), t) for t in np.linspace(0, 1, 9 if c.hi else 4)]
    ed = np.concatenate([ln['edge'][::3], ln['edge'][-1:]]); ln['edge3'] = ed; fil = [lambda u, t=t: lerp(sk.qa(u)-.12*(t < 0), sk.qb(u), max(t, 0)) for t in ((0, .34, .68) if c.hi else (0, .5))]; uf = np.unique(np.r_[-.02, even(0, X(.9), .13), even(X(.9), Z(-4.5), .06), even(Z(-4.5), Z(4.6), .30), even(Z(4.6), XT(.9), .06), even(XT(.9), L, .13), L+.02]); fl = [np.stack([uf, f(uf)], -1) for f in fil] if c.hi else []
    s['fil'], s['fl'] = fil, fl
    if c.lo:
        for side in ('R', 'L'):
            with c.on(side): pan([('aFr', 'arch'), ('sill', 'sill'), ('aRf', 'arch'), ('aRr', 'arch'), ('sill', 'sill'), (cutR, 'gap'), ('ys', 'gap'), ('aTf', 'arch'), ('aTr', 'arch'), ('ys', 'gap'), (tb, 'gap'), ('cap', 'seam'), ('sweep', 'gap'), ('belt', 'gap'), (dB, 'gap'), ('sill', 'sill'), ('aFf', 'arch')], PAINTS, 'shell', rows=low+up+rowsU, inlay=skirt+band_); pan([('aTr', 'arch'), ('sill', 'sill'), (tb, 'gap'), ('ys', 'gap')], PAINT2S, 'bumperR', rows=low); pan([(cutR, 'gap'), ('sill', 'sill'), ('aTf', 'arch'), ('ys', 'gap')], PAINT2S, 'shell', rows=low)
    else:
        # ---- flank: hinged skirt panels below the line YS, one long panel under the glass
        with c.on('R'):
            a, b = v(-1.475), v(-.175)
            pan([('aFr', 'arch'), ('sill', 'sill'), (a, 'gap'), ('ys', 'gap')], PAINT2S, 'shell', rows=low); pan([('aFr', 'arch'), ('ys', 'gap'), (a, 'gap'), ('belt', 'gap'), (dB, 'gap'), ('sill', 'sill'), ('aFf', 'arch')], PAINTS, 'shell', lines=crl, inlay=skirt)
            pan([(b, 'gap'), ('sill', 'sill'), (v(1.02), 'gap'), ('ys', 'gap')], PAINT2S, 'shell', rows=low); pan([(v(1.02), 'gap'), ('sill', 'sill'), ('aRf', 'arch'), ('ys', 'gap')], PAINT2S, 'shell', rows=low)
        with c.on('L'):
            a, b = v(-1.475), v(.60)
            pan([('aFr', 'arch'), ('sill', 'sill'), (a, 'gap'), ('ys', 'gap')], PAINT2S, 'shell', rows=low); pan([('aFr', 'arch'), ('ys', 'gap'), (b, 'gap'), ('belt', 'gap'), (dB, 'gap'), ('sill', 'sill'), ('aFf', 'arch')], PAINTS, 'shell', lines=crl, inlay=skirt)
            pan([(a, 'gap'), ('sill', 'sill'), (b, 'gap'), ('ys', 'gap')], PAINT2S, 'shell', rows=low); pan([(b, 'gap'), ('sill', 'sill'), ('aRf', 'arch'), ('ys', 'gap')], PAINT2S, 'shell', rows=low)
        for side, z0 in (('R', -.175), ('L', .60)):
            with c.on(side):
                g = quarter_holes(c, s) if side == 'L' else []
                pan([(v(z0), 'gap'), ('ys', 'gap'), ('aRf', 'arch'), ('aRr', 'arch'), ('sill', 'sill'), (cutR, 'gap'), (seg((Z(3.2), .80), (L, .80), 50), 'gap'), ('aTf', 'arch'), ('aTr', 'arch'), (seg((Z(3.2), .80), (L, .80), 50), 'gap'), (tb, 'gap'), ('cap', 'seam'), ('sweep', 'gap'), ('belt', 'gap')], PAINTS, 'shell', g, rows=low+up+rowsU, lines=crl, inlay=skirt+band_)
                pan([('aTr', 'arch'), ('sill', 'sill'), (tb, 'gap'), ('ys', 'gap')], PAINT2S, 'bumperR', rows=low); pan([(cutR, 'gap'), ('sill', 'sill'), ('aTf', 'arch'), ('ys', 'gap')], PAINT2S, 'shell', rows=low)
    # ---- roof edge: from above the display round the corner and over the windows
    m0, mL = seg((0, 2.0), (0, 3.2), 9), seg((L, 2.0), (L, 3.2), 9)
    ur = np.unique(np.r_[even(0, X(.9), .13), even(X(.9), Z(-4.5), .06), even(Z(-4.5), Z(4.6), .30), even(Z(4.6), XT(.9), .06), even(XT(.9), L, .13)])
    if c.lo: lo_top(c, sk, cap, F([0, X(.6), X(1.0), X(1.17), Z(-4.4), Z(-3.6), Z(-1.2), Z(1.2), Z(3.6), Z(4.4), XT(1.17), XT(1.0), XT(.6), L]))
    else: c.panel(sk, [TrueLoop(sk, between([(m0, 'mid'), (ln['cap'], 'gap'), (mL, 'mid'), (ed, 'seam')]), h=.30)], PAINTS, 'shell', ur, [lambda u: cap(sk.fold(u)), lambda u: lerp(cap(sk.fold(u)), sk.qa(u), .5)]+fil, fl)
    # ---- front: bumper to the doors, step panel, face between the lamps
    yl = s['yl'] = lambda u: np.interp(u, [0, X(.62), X(1.0), uF], [.640, .640, .655, .70]); u_ = np.linspace(-.02, uF+.1, 60); bl = np.stack([u_, yl(u_)], -1)
    mouth = s['mouth'] = rounded([(-.05, .525), (X(.70), .525), (X(.80), .365), (-.05, .365)], [0, .035, .035, 0], closed=False); slot = s['slot'] = rounded([(X(.955, .36), .375), (X(1.085, .36), .385), (X(1.120, .55), .575), (X(1.015, .55), .560)], .022)
    pan([(seg((0, .1), (0, .45), 9), 'mid'), ('sill', 'flat'), (dF, 'gap'), (bl, 'gap'), (seg((0, .8), (0, .45), 9), 'mid'), (mouth[::-1], 'hole')], PAINTS, 'bumperF', [closed(slot)] if c.hi else [], rows=low)
    # ---- roof skin
    p = sk.P(*thin(ed, .12, 12).T)[:, [0, 2]]; p[0, 0] = p[-1, 0] = 0
    if c.hi: c.panel(sk.top, [Loop([(p, 'seam*'), (seg(p[-1], (0, 3.6), 9), 'mid'), (F([(0, 3.6), (.80, 3.6)]), 'flat'), (F([(.80, 3.6), (.80, -3.4)]), 'flat'), (F([(.80, -3.4), (0, -3.4)]), 'flat'), (seg((0, -3.4), p[0], 9), 'mid')] if c.hi else [(p, 'seam*'), (seg(p[-1], p[0], 40), 'mid')], h=.20)], PAINTS, 'shell', even(0, 1.0, .25), list(even(-4.8, 4.9, .27)))
    return pan
def quarter_holes(c, s): return []

def glass(c, s):
    """The black ribbon: bonded panes, doors, driver's window; windscreen and rear window."""
    sk, Z, X, L, belt, cap, ln = (s[k] for k in ('sk', 'Z', 'X', 'L', 'belt', 'cap', 'ln')); uF, uB = s['uF'], s['uB']; S = Off(sk, -.002); lo = lambda u: belt(u); hi = lambda u: cap(u); yv = 2.13
    sw = lambda q: float(np.interp(q, ln['sweep'][:, 1], ln['sweep'][:, 0])); vt = lambda z: (Z(z), Z(z)); B = (.052, .052, .055, .085)
    def side(cuts, vents=(), last=True):
        for i, (a, b) in enumerate(zip(cuts, cuts[1:])):
            A, E = (uB, uB) if i == 0 else vt(a), vt(b) if not (last and i == len(cuts)-2) else (sw(1.175), sw(2.52)); r = .05
            if i in vents: pane(c, S, lambda ins, r, A=A, E=E: quad(lo, yv, A, E, ins, r), 'glassRt', (.052, .052, .055, .030)); pane(c, S, lambda ins, r, A=A, E=E: quad(yv, hi, A, E, ins, r), 'glassRt', (.052, .052, .030, .085), r=.03)
            else: pane(c, S, lambda ins, r, A=A, E=E: quad(lo, hi, A, E, ins, r), 'glassRt', B)
    b_ = lambda f, a, z: (lambda q: q[(q[:, 0] > a-.01) & (q[:, 0] < z)])(ln[f]); vl = lambda z: seg((Z(z), 1.14), (Z(z), 2.54), 9); hx = lambda a, b: seg((Z(a), yv), (Z(b), yv), 9)
    backing(c, sk, [b_('belt', -.03, Z(4.55)), b_('cap', uF-.30, Z(3.95)), ln['sweep'][ln['sweep'][:, 1] > 1.15], seg((uF, .33), (uF, 2.68), 9), seg((uB, .33), (uB, 2.55), 9), vl(-2.96)])
    with c.on('R'): backing(c, sk, [seg((Z(z), .33), (Z(z), 2.54), 9) for z in (-1.475, -.825, -.175)]+[vl(1.28), vl(2.74), hx(-2.96, -1.475), hx(1.28, 2.74)])
    with c.on('L'): backing(c, sk, [vl(z) for z in (-1.475, 0, 1.475, 2.94)]+[hx(-2.96, -1.475), hx(0, 1.475)])
    ys = lambda a, b: seg((a if a > 9 else Z(a), YS), (b, YS), 9); vs = lambda z, a, b: seg((Z(z), a), (Z(z), b), 9); uT = s['uT']      # and behind the seams of the flaps, but not across a wheel or a door
    backing(c, sk, [ys(3.29, Z(3.70)), ys(4.66, uT), vs(3.44, .32, .80), ln['cap'][(ln['cap'][:, 0] > Z(3.84)) & (ln['cap'][:, 0] < L+.01)], seg((uT, .92), (uT, 2.50), 9)])
    with c.on('R'): backing(c, sk, [ys(-3.06, Z(-1.49)), ys(-.16, Z(2.31)), vs(1.02, .30, .80)])
    with c.on('L'): backing(c, sk, [ys(-3.06, Z(2.31)), vs(-1.475, .30, .80), vs(.60, .30, 1.16)])
    R, Lf = (0, -2.96, -1.475), (-.175, 1.28, 2.74, 4.2)
    with c.on('R'): side(R, (1,), False); side_r2(c, s, S, lo, hi, Lf, sw, B, yv)
    with c.on('L'): side((0, -2.96, -1.475, .0, 1.475, 2.94, 4.2), (1, 3))
    # ---- windscreen: one sheet round both corners; destination display above it
    uA = s['uA'] = uF-.255; yD = s['yD'] = 2.405; wb = lambda u: lo(np.abs(u))
    top = lambda u: np.full(np.shape(u), yD); W = lambda ins, r: quad(wb, top, (-uA, -uA+.02), (uA, uA-.02), ins, r, h=.13)
    fullpane(c, S, W, 'glassF', (.055, .055, .075, .040), .11)
    return S
def side_r2(c, s, S, lo, hi, cuts, sw, B, yv):
    Z = s['Z']; vt = lambda z: (Z(z), Z(z))
    for i, (a, b) in enumerate(zip(cuts, cuts[1:])):
        A, E = vt(a), vt(b) if i < len(cuts)-2 else (sw(1.175), sw(2.52))
        if i == 1: pane(c, S, lambda ins, r, A=A, E=E: quad(lo, yv, A, E, ins, r), 'glassRt', (.052, .052, .055, .030)); pane(c, S, lambda ins, r, A=A, E=E: quad(yv, hi, A, E, ins, r), 'glassRt', (.052, .052, .030, .085), r=.03)
        else: pane(c, S, lambda ins, r, A=A, E=E: quad(lo, hi, A, E, ins, r), 'glassRt', B)
class NoMirror:
    """Draw in the middle of the car, once."""
    def __init__(s, c): s.c = c
    def __enter__(s): s.o = s.c.tri; f = s.o; s.c.tri = lambda P, N, st, part, mirror=True, col=None: f(P, N, st, part, False, col); return s.c
    def __exit__(s, *a): del s.c.tri
def fullpane(c, S, mk, part, border, r, **k):
    with NoMirror(c): return pane(c, S, mk, part, border, r, **k)
def backside(c, S, lo_, I, part, d=.028, st=None):
    """What one sees of a door frame from inside."""
    if c.lo or I is None: return
    T = Off(S, -d); c.strip(T.P(*lo_.T), T.P(*I.T), -T.N(*lo_.T), -T.N(*I.T), st or PLASTIC, part, close=True)

def doors(c, s):
    sk, Z, X, belt, cap = (s[k] for k in ('sk', 'Z', 'X', 'belt', 'cap')); uF, uB = s['uF'], s['uB']; S = Off(sk, -.006); y0 = .345; hi = lambda u: cap(u)
    import copy; flat = copy.copy(sk); flat.feats = []; D = Off(flat, -.010)      # doors are flat glass: the line along the flank stops at them
    def leaf(a, b, part, frame, S=S):
        mk = lambda ins, r: quad(y0, hi, a, b, ins, r); I = pane(c, S, mk, part, (.060, .060, .135, .105), .05, .02, frame=frame, seal=.013); backside(c, S, mk((.0025,)*4, .02), I, frame)
    with c.on('R'):
        leaf((uF, uF), (uB, uB), 'doorR', 'doorR'); m = -.825
        for a, b in ((-1.475, m), (m, -.175)): leaf((Z(a), Z(a)), (Z(b), Z(b)), 'glassRt', 'shell', D)
        if c.hi:      # push button and its ring beside the middle door
            for z, y in ((-1.60, 1.02),): P, N = sk.P(Z(z), y), sk.N(Z(z), y); c.turn([(0, .036), (.007, .034), (.008, .026)], 16, SATIN, 'shell', P-N*.001, flip=True); c.turn([(.008, .026), (.0075, .020)], 16, lamp('#49e07a'), 'shell', P-N*.001, flip=True); c.turn([(.0075, .020), (.0075, 0)], 16, GLOSSB, 'shell', P-N*.001, flip=True)
    # the driver's own door: painted below, a window with a sliding part above
    ln = s['ln']; dF, dB = seg((uF, .1), (uF, 2.9), 60), seg((uB, .1), (uB, 2.9), 60); y0_ = seg((uF-.3, y0), (uB+.3, y0), 30)
    with c.on('L'):
        c.panel(sk, [Loop(between([(dF, 'gap'), (y0_, 'gap'), (dB, 'gap'), (ln['belt'], 'gap')]), h=.10)]+(flush(c, sk, rounded([(uB-.17, .90), (uB-.055, .905), (uB-.055, .938), (uB-.17, .933)], .010, 4), 'doorR') if c.hi else []), PAINTS, 'doorR', even(uF, uB, .08), list(even(y0, 1.1, .085)), back=PLASTIC, thick=.04)
        um = uF+.62*(uB-uF); T = Off(sk, -.003); lo = lambda u: belt(u)
        for a, b, bo in ((uF, um, (.045, .022, .055, .105)), (um, uB, (.022, .045, .055, .105))): mk = lambda ins, r, a=a, b=b: quad(lo, hi, (a, a), (b, b), ins, r); I = pane(c, T, mk, 'doorR', bo, .035, frame='doorR'); backside(c, T, mk((.0025,)*4, .006), I, 'doorR')
    c.panel(sk, [Loop(between([(ln['sill'], 'sill'), (dB, 'flat'), (y0_, 'gap'), (dF, 'gap')]))], GLOSSB, 'shell', even(uF, uB, .12), [.31])
    with c.on('R'): c.panel(sk, [Loop(between([(ln['sill'], 'sill'), (seg((Z(-.175), .1), (Z(-.175), 1), 9), 'gap'), (seg((Z(-2), y0), (Z(.5), y0), 30), 'gap'), (seg((Z(-1.475), .1), (Z(-1.475), 1), 9), 'gap')]))], GLOSSB, 'shell', even(Z(-1.475), Z(-.175), .2), [.31])
    c.piv.update(doorR=[1.215, .90, -4.76], doorL=[-1.215, .90, -4.76])

def front(c, s):
    """Black mask with the bracket of light, lamps, service flap, display, bumper, wipers."""
    sk, Z, X, L, belt, cap, ln = (s[k] for k in ('sk', 'Z', 'X', 'L', 'belt', 'cap', 'ln')); uF, uA, yD, yl = s['uF'], s['uA'], s['yD'], s['yl']; dF = seg((uF, .1), (uF, 2.9), 60); D3 = (0, 0, 1); us = ln['us']; mid = lambda a, b: seg((0, a), (0, b), 9)
    edge = seg((uA, .80), (uA-.02, 2.6), 40); yD_ = seg((uA+.2, yD), (-.1, yD), 60); uc = s['uc'] = uA+.105
    backing(c, sk, [seg((-.01, yD), (uA, yD), 9), seg((uA, .97), (uA-.02, yD), 9)], h=.4)
    # display and pillars: one black panel; in it the window of the display and the channel of the light line
    disp = rounded([(-.05, 2.462), (X(.90), 2.462), (X(.885), 2.690), (-.05, 2.690)], [0, .018, .018, 0], closed=False); w = .0095; ch = rounded([(uc-w, 1.02), (uc+w, 1.02), (uc+w-.012, 2.45), (uc-w-.012, 2.45)], .009, 4)
    A = [(ln['belt'], 'gap'), (dF, 'gap'), (ln['cap'], 'gap')]+([(seg((0, 3), (0, 2.6), 9), 'mid'), (disp[::-1], 'hole'), (seg((0, 2.5), (0, 2.3), 9), 'mid')] if c.hi else [(seg((0, 3), (0, 2.3), 9), 'mid')])+[(yD_[::-1], 'gap'), (edge, 'gap')]
    c.panel(sk, [TrueLoop(sk, between(A), h=.20 if c.hi else .055)]+([closed(ch, h=.10)] if c.hi else []), GLOSSB, 'shell', np.r_[even(0, X(.9), .20 if c.hi else .08), even(X(.9), uF, .10)[1:]], list(even(1.0, 2.8, .20)))
    if c.hi:
        dl = Loop(between([(disp, 'hole'), (seg((0, 2.3), (0, 3), 9), 'mid')]), h=.2); c.recess(sk, dl, .010, .030, GLOSSB, BLACK, 'shell', dirv=D3, h=.25); c.panel(Off(sk, -.0015), [dl], LENSS, 'shell', even(0, X(.9), .22), [9.], edge=False)
        class Behind(Surf):
            P = lambda s_, a, b: sk.P(a, b)+F((0, 0, .029)); N = lambda s_, a, b: sk.N(a, b)
        B = Behind(); wn = led(c, B, 'N13', X(.845), 2.672, .0275, AMB); led(c, B, 'TOTAL LOSS', X(.845)-wn-.022, 2.672, .0185, AMB); led(c, B, 'VIA EVERYTHING', X(.845)-wn-.022, 2.522, .0068, AMB, run=True)
        c.recess(sk, closed(ch, hole=False), .008, .016, GLOSSB, BLACK, 'shell', h=.4)
    if c.lo: led(c, Off(sk, .008), 'N13 TOTAL LOSS', X(.845), 2.665, .0190, AMB)
    # lamp house
    xi = X(.625); ue = uF-.004; bl = np.stack([us[:400], yl(us[:400])], -1); bl = bl[bl[:, 0] < uF+.12]; div = seg((X(.622), .5), (X(.602), 1.2), 30); lam = lambda k: Loop(between([(bl, k), (dF, k), (ln['belt'], k), (div, k)]), h=.12)
    q1 = lambda u: belt(u)-.030; a = np.linspace(X(.640), uc-.045, 26); up = np.linspace(1.03, 2.435, 14); path = np.concatenate([np.stack([a, q1(a)], -1), rounded([(uc-.045, q1(uc-.045)), (uc, q1(uc)), (uc, 1.03)], [0, .04, 0], 6, closed=False)[1:], np.stack([uc-.012*(up-1.02)/1.43, up], -1)[1:]])
    if c.hi:
        l1 = lam('hole'); c.recess(sk, l1, 0, .055, GLOSSB, Style('#0a0a0b', MATTE, .6), 'lights', h=.14); c.panel(Off(sk, -.0012), [lam('hole')], LENSS, 'lights', even(xi, uF, .08), [.79], edge=False)
        c.bead(sk, thin(path, .17, 14), .0135, .0125, .0115, LED, 'lights', flat=True)
        g = lambda u, t: lerp(yl(u), q1(u)-.02, t)
        for x in (.735, .860, .975): u = X(x, .8); y = float(g(u, .47)); P, N = sk.P(u, y), sk.N(u, y); d = unit(N*.25+F((0, 0, -1))); c.projector(P-N*.030, d, .043, sq=True, seg=8)
        for t, st, u0, u1 in ((.10, AMBERL, X(.665), uF-.10),): u = np.linspace(u0, u1, 9); c.bead(sk, np.stack([u, g(u, t)], -1), .040, .010, .014, st, 'lights', flat=True)
        for t in (.88,): u = np.linspace(X(.665), uc-.03, 9); c.bead(sk, np.stack([u, g(u, t)], -1), .050, .006, .012, CHROME, 'lights', caps=False, flat=True)
    else:
        c.panel(sk, [lam('flat')], GLOSSB, 'lights', even(xi, uF, .3), [9.], edge=False); c.bead(Off(sk, .004), path, 0, .03, 0, LED, 'lights')
        u = X(.735), X(.98); c.cap(sk.P(F([u[0], u[1], u[1], u[0]]), F([.74, .75, .83, .82]))+F((0, 0, -.004)), sk.N(u[0], .78), LED, 'lights')
    # service flap: paint, with a crescent on it
    c.panel(sk, [Loop(between([(np.stack([us, yl(us)], -1)[:400], 'gap'), (div, 'gap'), (ln['belt'], 'gap'), (mid(1.2, .4), 'mid')]), h=.11)], PAINTS, 'hood', even(0, X(.62), .085), [.70, .76, .82, .88], band=.05 if c.hi else 0, back=SATIN, thick=.025)
    if c.hi:
        R = .058; t = np.linspace(0, 1, 15)[:, None]; A1 = np.radians(lerp(58.2, 301.8, t)); A2 = np.radians(lerp(276.1, 83.9, t)); m = np.concatenate([np.concatenate([np.cos(A1), np.sin(A1)], 1)*.055, (np.concatenate([np.cos(A2), np.sin(A2)], 1)*.047+[.024, 0])[1:-1]])*1.1+[.012, 0]
        with NoMirror(c): decal(c, sk, np.stack([m[:, 0], m[:, 1]+.80], -1), PAINT2S, 'hood', .002, mirror=False)
    # bumper
    if c.hi:
        ml = Loop(between([(s['mouth'], 'hole'), (mid(.3, .6), 'mid')]), h=.16); c.recess(sk, ml, .010, .070, SATIN, GRILL, 'bumperF', dirv=D3, tilt=.010, h=.25); dw = unit((-.35, 0, 1)); c.recess(sk, closed(s['slot'], hole=False), .010, .065, SATIN, GRILL, 'bumperF', dirv=dw, tilt=.006, h=.25)
        u = np.linspace(-.01, X(.75), 8); c.bead(sk, np.stack([u, 0*u+.445], -1), .070, .016, .045, GLOSSB, 'bumperF', dirv=D3, caps=False, flat=True)
        plate(c, (0, .5825, float(sk.P(0., .5825)[2])-.004), .42, .092, 'N13 TLC', 'bumperF', -1)
    if c.lo: tape(c, sk, np.stack([np.linspace(0, X(.76), 4), np.full(4, .445)], -1), .17, GRILL, 'bumperF', -.015)
    u = np.linspace(0, uF-.02, 13 if c.hi else 5); p = sk.P(u, sk.yb(u)); m = sk.at(u, .29)[1]; n = np.stack([m[:, 0], 0*u, m[:, 1]], -1); p[:, 1] = .262; blade(c, p, n, np.interp(u, [0, X(.8), X(1.1), uF], [.040, .045, .040, .012]), CARB, 'bumperF', thick=.017)
    if c.hi:
        c.grid(np.stack([p+F((0, .016, 0))-n*.012, p*F((1, 0, 1))+F((0, 1, 0))*(sk.yb(u)+.004)[:, None]-n*.012], 1), BLACK, 'bumperF', look=lambda p: p*[1, 0, 1])
        # wipers
        g = Off(sk, .001)
        for u0, u1, y1 in ((.95, .06, 1.115), (-.06, -.94, 1.075)):
            t = np.linspace(0, 1, 10); b0, b1 = X(abs(u0), 1.1)*np.sign(u0), X(abs(u1), 1.1)*np.sign(u1); b = np.stack([lerp(b0, b1, t), float(belt(0))+.085+.020*np.sin(t*2.9)+(y1-1.075)*t], -1); c.bead(g, b, 0, .010, .016, PLASTIC, 'shell', mirror=False); m_ = lerp(b[0], b[-1], .5); r = F([lerp(b[0], b[-1], .30)[0], .985]); p = g.P(*np.stack([r, lerp(r, m_, .5), m_+[0, .012]]).T)+F((0, .0, -.022)); c.tube(p, [.011, .009, .007], PLASTIC, 'shell', 6, mirror=False)
    c.piv.update(bumperF=[-1.16, .42, -4.84], hood=[0, .955, -5.13], lights=[0, .85, -5.1]); c.meta['lamps'] = [[-.90, .80, -5.12], [.90, .80, -5.12]]

def rear(c, s):
    """Light bracket, screen with display, engine flap, lamp band, plate, diffuser, four pipes, roof lip."""
    sk, Z, X, L, belt, cap, ln = (s[k] for k in ('sk', 'Z', 'X', 'L', 'belt', 'cap', 'ln')); XT = ln['XT']; uT, tb, yB = s['uT'], s['tb'], s['yB']; us = ln['us']; D = (0, 0, -1); mid = lambda a, b: seg((L, a), (L, b), 9); hl = lambda q: seg((Z(3), q), (L+.02, q), 80)
    uR = XT(.905); rb_ = seg((uR, .1), (uR, 2.9), 60); y1, y2 = .885, 1.475; w = .0095; uc = (uT+uR)/2-.012
    low = [.36, .44, .52, .60]; HOT = Style('#9c2c0a', GLOW, .3, .26); BLACKF = '/usr/share/fonts/opentype/inter/InterDisplay-Black.otf'; u4 = np.unique(np.r_[even(Z(3.44), Z(4.5), .15), even(Z(4.5), XT(.9), .06), even(XT(.9), L, .12)])
    # blade in the corner
    ch = rounded([(uc-w, .86), (uc+w, .86), (uc+w, 2.44), (uc-w, 2.44)], .009, 4)
    c.panel(sk, [TrueLoop(sk, between([(tb, 'gap'), (hl(y1), 'gap'), (rb_, 'gap'), (ln['cap'], 'gap')]), h=.24)]+([closed(ch, h=.20)] if c.hi else []), GLOSSB, 'shell', even(uT, uR, .06), list(even(.6, 2.5, .22)))
    # lamp band under the flap
    band = lambda k: Loop(between([(tb, k), (hl(yB), k), (mid(.1, 2), 'mid' if k == 'hole' else k), (hl(y1), k)]), h=.20, ang=24); yh = .842; path = np.concatenate([np.stack([np.linspace(XT(.36), uc+.045, 16), np.full(16, yh)], -1), rounded([(uc+.045, yh), (uc, yh), (uc, .90)], [0, .035, 0], 6, closed=False)[1:], np.stack([np.full(12, uc), np.linspace(.90, 2.425, 12)], -1)[1:]])
    if c.hi:
        c.recess(sk, closed(ch, hole=False), .008, .016, GLOSSB, BLACK, 'shell', h=.4); c.recess(sk, band('hole'), 0, .045, GLOSSB, Style('#0a0a0b', MATTE, .6), 'lights', h=.34); c.bead(sk, thin(path, .17, 14), .0135, .0125, .0115, REDL, 'lights', flat=True)
        clear = rounded([(uT, yB), (XT(.30), yB), (XT(.30), y1), (uT, y1)], .004, 2); c.panel(Off(sk, -.0012), [Loop(between([(tb, 'flat'), (hl(yB), 'flat'), (seg((XT(.31), .1), (XT(.31), 2), 9), 'flat'), (hl(y1), 'flat')]))], tint(LENSS, '#ffb0a8'), 'lights', even(uT, XT(.3), .09), [.75], edge=False)
        for x0, x1, st in ((.40, .56, Style('#f2f5ff', MATTE, .9)), (.585, .745, AMBERL), (.77, .93, REDL)):
            for q in ((.706, .752, .798) if st is REDL else (.728, .776)): u = np.linspace(XT(x0), XT(x1), 3); c.bead(sk, np.stack([u, 0*u+q], -1), .036, .019, .016, st, 'lights', flat=True)
        zz = float(sk.P(L, .75)[2]); plate(c, (0, .775, zz-.006), .52, .135, 'N13 TLC', 'lights'); c.box((-.28, .70, zz-.05), (.28, .850, zz-.013), SATIN, 'lights', .006, mirror=False)
    else: c.panel(sk, [band('flat')], GLOSSB, 'lights', even(uT, L, .3), [9.], edge=False); c.bead(Off(sk, .004), path, 0, .03, 0, REDL, 'lights'); u = XT(.93), XT(.45); c.cap(sk.P(F([*u, *u[::-1]]), F([.69, .69, .78, .78]))+F((0, 0, .004)), (0, 0, 1), tint(REDL, '#8a1410'), 'lights')
    # engine flap with louvres
    g0, g1 = .925, 1.235; GR = rounded([(L+.05, g0), (XT(.775), g0), (XT(.735), g1), (L+.05, g1)], [0, .02, .02, 0], closed=False)
    pc = [(rb_, 'gap'), (hl(y1), 'gap')]+([(mid(.5, 1.1), 'mid'), (GR, 'hole'), (mid(1.1, 2), 'mid')] if c.hi else [(mid(.5, 2), 'mid')])+[(hl(y2), 'gap')]
    c.panel(sk, [Loop(between(pc), h=.13)], PAINTS, 'trunk', even(uR, L, .12), list(even(y1, y2, .10)), band=.05 if c.hi else 0, back=SATIN, thick=.03)
    if c.hi:
        lo_ = Loop(between([(GR[::-1], 'hole'), (mid(1.4, .8), 'mid')]), h=.2); c.recess(sk, lo_, .010, .052, SATIN, HOT, 'trunk', dirv=D, h=.3)
        for q in (.962, 1.012, 1.062, 1.112, 1.162, 1.212): u = np.linspace(XT(.765)+.002, L+.005, 4); c.bead(sk, np.stack([u, 0*u+q], -1), .046, .012, .036, GLOSSB, 'trunk', dirv=D, caps=False, prof=[(-.011, 0), (-.011, .018), (.017, .018), (.017, 0)])
        c.bead(sk, np.stack([thin(GR, .3, 20)[1:-1, 0], thin(GR, .3, 20)[1:-1, 1]], -1), -.001, .012, .008, CHROME, 'trunk', caps=False, flat=True)
        with NoMirror(c): vinyl(c, sk, 'NIGHT SERVICE', .150, L, 1.292, PAINT2S, 'trunk', align=.5, track=1.06, lift=.003, font=BLACKF)
    # a shelf under the window: one hard edge across the tail
    uS = np.r_[np.linspace(XT(.90), XT(.80), 3), np.linspace(XT(.66), L, 5 if c.hi else 2)] if c.hi else np.linspace(XT(.88), L, 3); kS = np.interp(np.arange(len(uS)), [0, 2], [.25, 1.0]) if c.hi else np.ones(3); pS, nS = sk.P(uS, 0*uS+1.462), sk.N(uS, 0*uS+1.462)*F((1, 0, 1)); UP = F((0, 1, 0)); c.grid(np.stack([pS+UP*.022, pS+UP*.020+nS*(.040*kS)[:, None], pS+UP*.008+nS*(.046*kS)[:, None], pS-UP*.022+nS*.001], 1), PAINTS, 'trunk', 25, look=(0, .2, 1))
    # rear screen: glass, black border, the route in lights
    fullpane(c, Off(sk, -.002), lambda ins, r: quad(y2, lambda u: cap(np.minimum(u, 2*L-u)), (uR, uR), (2*L-uR, 2*L-uR), ins, r, h=.13), 'glassR', (.060, .060, .070, .225), .09)
    if c.hi: led(c, Off(sk, .0008), 'N13', L+.150, 2.475, .0215, AMB)
    backing(c, sk, [seg((uR, y2), (L+.01, y2), 9), seg((uR, .9), (uR, 2.5), 9), seg((uT, .69), (uT, 2.5), 9), seg((uT, y1), (L+.01, y1), 9)])
    # bumper with a dark valance
    val = rounded([(XT(.66), .2), (XT(.50), .505), (L+.1, .515)], [0, .05, 0], closed=False); sill = ln['sill']
    c.panel(sk, [Loop(between([(sill, 'sill'), (val, 'gap'), (mid(.4, .7), 'mid'), (hl(yB), 'gap'), (tb, 'flat')]), h=.12)], PAINT2S, 'bumperR', u4, low+[.70], band=.05 if c.hi else 0); c.panel(Off(sk, -.012), [Loop(between([(sill, 'sill'), (mid(.1, .7), 'mid'), (val[::-1], 'flat')]), h=.14)], SATIN, 'bumperR', u4, low)
    if c.hi:
        zt = lambda x: float(sk.P(XT(max(x, .01)), .36)[2]); x = np.linspace(0, .50, 4); c.grid(F([[(a, .245, 4.62), (a, .250, 4.86), (a, .362, zt(a)-.018)] for a in x]), SATIN, 'bumperR', look=(0, -1, .3))
        for x in (.08, .22): G = F([[(x+e, .205, 4.66), (x+e, .195, 4.92), (x+e, .225, zt(x)-.005), (x+e, .37, zt(x)+.012)] for e in (-.004, .004)]); T = F([[(x+e, .26, 4.66), (x+e, .28, 4.92), (x+e, .36, zt(x)-.03), (x+e, .40, zt(x)-.01)] for e in (-.004, .004)]); c.grid(np.stack([T[0], G[0], G[1], T[1]], 1), CARB, 'bumperR', 30)
        patch(c, sk, rounded([(Z(4.80), .690), (Z(4.93), .690), (Z(4.93), .735), (Z(4.80), .735)], .006, 3), Style('#a8100c', MATTE, .92), 'bumperR', .005)
    for x in (.32, .45): zz = float(sk.P(XT(x), .44)[2]); tip(c, (x, .430, zz+.030), .054, .20, 'bumperR', seg=11) if c.hi or x > .4 else None
    c.meta['exhaust'] = [[sx*x, .43, 5.18] for x in (.45, .32) for sx in (1, -1)]
    # lip that grows out of the roof edge, with the high brake light in its black back
    u = np.linspace(L, XT(1.04), 13 if c.hi else 4); a, b = sk.qa(u), sk.qb(u); k = (1-step((np.linspace(0, 1, len(u))-.42)/.58)*.96)[:, None]; Y = F((0, 1, 0)); e, m = sk.E(u); o = np.stack([m[:, 0], 0*u, m[:, 1]], -1); pt = lambda q, d: sk.P(u, q)+sk.N(u, q)*d
    G = [pt(b+.42, -.004), pt(b+.20, .002)+Y*.020*k, pt(b+.02, .002)+Y*.050*k, lerp(pt(b, .002), e+Y*.076+o*.030, k), lerp(pt(b-.03, .002), e+Y*.064+o*.038, k), lerp(pt(lerp(a, b, .45), .002), e+Y*.028+o*.004, k), pt(lerp(a, b, .16), .001)]
    if c.hi: c.grid(np.stack(G[:5], 1), PAINTS, 'spoiler', 50, look=(0, 1, .4)); c.grid(np.stack(G[4:], 1), GLOSSB, 'spoiler', 40, look=(0, -.2, 1))
    else: c.grid(np.stack([G[0], G[3], G[6]], 1), PAINTS, 'spoiler', 30, look=(0, 1, .4))
    if c.hi: x = np.arange(4); A, B = lerp(G[4], G[5], .22)[x], lerp(G[4], G[5], .50)[x]; n = unit(np.cross(B-A, F((1, 0, 0)))); n = n*np.sign(n[:, 2:]); c.grid(np.stack([A+n*.002, B+n*.002], 1), REDL, 'spoiler', look=(0, 0, 1))
    c.piv.update(bumperR=[-1.16, .44, 4.86], trunk=[0, 1.47, 5.14], spoiler=[0, 2.86, 4.66], glassR=[0, 1.95, 5.08]); c.meta['tails'] = [[-.96, .84, 5.10], [.96, .84, 5.10]]; c.meta['tailbox'] = (.8, 2.46)

def roof(c, s):
    sk, Z = s['sk'], s['Z']; H = lambda x, z: float(sk.H(np.array([x]), np.array([z]))[0]); dark = Style('#1b1d20', MATTE, .62)
    # deflector over the display: carbon, three marker lamps
    x = np.linspace(0, .93, 9 if c.hi else 3); G = []
    for a in x: k = 1-step((a-.62)/.31)*.90; z0 = -4.90+.20*(a/.93)**2.4; h = H(a, -4.4); G.append([(a, H(a, z0)-.02, z0), (a, H(a, z0)+.030*k, z0+.03), (a, h+.130*k, z0+.42), (a, h+.225*k, -4.02), (a, h+.215*k, -3.96), (a, h-.02, -3.95)])
    c.grid(F(G), CARB, 'extra', 75, look=lambda p: p-F((0, 2.8, -4.3))*F((0, 1, 1))-p*F((1, 0, 0)))
    if c.hi:
        for a in (0, .16, .32):
            z = -4.90+.20*(a/.93)**2.4+.17; y = H(a, -4.4)+.065
            for sx in ((1, -1) if a else (1,)): c.box((sx*a-.045, y-.012, z-.03), (sx*a+.045, y+.012, z+.03), lamp('#ffb43c'), 'extra', 0, mirror=False, rx=.30, taper=(.92, .7))
    c.piv['extra'] = [0, 2.86, -4.40]
    if c.hi: xx = np.linspace(0, .82, 3); c.grid(F([[(a, H(a, z), z) for a in xx] for z in (-1.95, -1.2, -.42)]), PAINTS, 'shell', 60, look=(0, 1, 0)); c.grid(F([[(a, H(a, z), z) for a in xx] for z in (1.15, 1.50)]), PAINTS, 'shell', 60, look=(0, 1, 0))      # the roof has no skin under the covers, only between them
    # climate unit with two fans, two covers over the batteries, a hatch, aerials
    pod_box(c, sk, -3.78, -1.62, .88, .255, dark, nx=2, r=.045, h_=.55); pod_box(c, sk, -.72, 1.30, .90, .205, PAINT2S, nx=2, r=.045, h_=.45); pod_box(c, sk, 1.36, 3.92, .90, .205, PAINT2S, nx=2, r=.045, h_=.45)
    if c.hi:
        for z in (-3.18, -2.22): fan(c, 0, z, H(0, z)+.255, .36)
        up = lambda x0, x1, z0, z1, h, st: c.cap([(x0, H(0, (z0+z1)/2)+h, z0), (x1, H(0, (z0+z1)/2)+h, z0), (x1, H(0, (z0+z1)/2)+h, z1), (x0, H(0, (z0+z1)/2)+h, z1)], (0, 1, 0), st, 'shell', False)
        for z in (-.05, .62, 2.05, 3.42): up(-.80, .80, z-.004, z+.004, .2063, BLACK)
        for z0, z1 in ((-.50, 1.10), (1.58, 3.70)): pod_side(c, sk, .90, .205, z0, z1, .045, .130)
        for z0, z1 in ((-3.50, -2.74), (-2.66, -1.90)): pod_side(c, sk, .88, .255, z0, z1, .045, .180)
        zz = -1.17; c.box((-.42, H(0, zz)-.01, zz-.34), (.42, H(0, zz)+.045, zz+.34), dark, 'shell', .02, mirror=False); c.box((-.34, H(0, zz)+.040, zz-.27), (.34, H(0, zz)+.052, zz+.27), GLOSSB, 'shell', 0, mirror=False)
        for x_, z in ((-.55, 4.18), (.55, 4.18)): c.box((x_-.02, H(x_, z)-.01, z-.10), (x_+.02, H(x_, z)+.10, z+.10), GLOSSB, 'shell', .015, mirror=False, taper=(.5, .35))
        class Top(Surf):
            P = lambda s_, a, b: np.stack([F(a), np.full(np.shape(a), H(0, 2.6)+.2065), F(b)], -1); N = lambda s_, a, b: np.broadcast_to(F((0, 1, 0)), (*np.shape(a), 3))
        T, I, w = text2d('N13', 1.05, TC.FONTS+'InterDisplay-Black.otf', 1, track=1.02); U = np.stack([T[:, 0]-w/2, 3.02-T[:, 1]], -1); P = Top().P(*U.T); c.tri(P[I], np.broadcast_to(F((0, 1, 0)), (len(I), 3, 3)), Style('#121316', MATTE, .7), 'shell', False)

def cabin_(c, s):
    s['floor'] = FLOOR; s['posts'] = [-2.96, ('L', -1.475), ('L', 0.), ('L', 1.475), ('L', 2.94), ('R', 1.28), ('R', 2.74)]
    S = [(x, z, None) for z in (-1.02, -.24, .54, 1.32) for x in (-.46, -.90)]+[(x, z, None) for z in (.54, 1.32) for x in (.46, .90)]+[(x, 4.32, None) for x in (-.88, -.44, 0, .44, .88)]
    S += [(x, z, .645) for z in (2.42, 3.16) for x in (-.86, .86)]+[(x, -2.42, None) for x in (-.46, -.90, .90, .46)]+[(-.90, -3.30, .645), (.90, -3.30, .645)]
    inside(c, s, seat=lambda *a: pseat(*a, leg=abs(a[1]) < .7, cloth=lit('#6b2638')), seats=S, back=4.64, k=1.6, doors=[('R', -4.86, -4.16), ('R', -1.50, -.15)], poles=[(-.24, -2.15), (.24, -2.15), (.52, -1.55), (.52, -.10), (-.24, -.52), (-.24, 1.05), (.24, 1.05), (.24, 2.02), (-.24, 2.02), (.30, 3.50), (-.30, 3.50), (.30, -4.05)], guide=lamp('#ff9d2e'))
    straps(c, (-1.8, 1.0))
    # the skin from inside: corners, header over the windscreen, quarters at the back
    sk, ln, Z, L = s['sk'], s['ln'], s['Z'], s['L']; Lw = lit('#7d848b'); hl = lambda q: seg((Z(3), q), (L+.02, q), 80); rb_ = seg((ln['XT'](.905), .1), (ln['XT'](.905), 2.9), 60); mL = seg((L, 0), (L, 3.2), 9); dF = seg((s['uF'], .1), (s['uF'], 2.9), 60)
    lining(c, sk, [ln['belt'], s['tb'], ln['cap'], ln['sweep']-[.02, 0]], .035, Lw); lining(c, sk, [hl(1.44), rb_, ln['cap'], s['tb']], .035, Lw); lining(c, sk, [hl(2.31), mL, ln['cap'], rb_], .05, Lw)
    uA, yD = s['uA'], s['yD']; lining(c, sk, [ln['belt'], dF, ln['cap'], seg((0, 3), (0, 2.3), 9), seg((uA+.2, yD), (-.1, yD), 60)[::-1], seg((uA, .8), (uA-.02, 2.6), 40)], .055, lit('#2b2f35'))
    # driver's place: podium, dash, wheel, seat, partition, ticket machine
    W, D, K = lit('#3b424b'), lit('#24282e'), lit('#15171b'); bx = lambda a, b, st, r=.0, **k: c.box(a, b, st, 'shell', r, mirror=False, **k); dx = -.64
    bx((-1.14, FLOOR, -4.72), (-.20, .62, -3.86), W); bx((-1.14, FLOOR, -3.86), (-.20, 1.46, -3.82), W); bx((-1.14, 1.46, -3.855), (-.20, 1.50, -3.825), K); bx((-.22, FLOOR, -3.86), (-.185, 2.55, -3.82), K); bx((-.22, .62, -4.58), (-.19, 1.02, -3.86), W); bx((-.225, 1.02, -4.60), (-.185, 1.05, -3.84), K)
    xs = np.linspace(-1.12, 1.12, 9); y = lambda x: 1.005 if x < -.15 else .985; zb = lambda x: -5.13+.27*(abs(x)/1.12)**2.5; c.grid(F([[(x, .985, zb(x)), (x, y(x)+.02, -4.86), (x, y(x)+.01, -4.70), (x, y(x)-.05, -4.64), (x, .62, -4.62), (x, FLOOR, -4.62)] for x in xs]), D, 'shell', 30, look=(0, .6, 1), mirror=False)
    bx((dx-.30, .99, -4.80), (dx+.30, 1.13, -4.60), D, .03, taper=(.9, .7)); c.cap([(dx-.21, 1.035, -4.583), (dx+.21, 1.035, -4.583), (dx+.21, 1.115, -4.618), (dx-.21, 1.115, -4.618)], (0, .3, 1), lamp('#1c3a44'), 'shell', False); bx((-.26, 1.0, -4.72), (-.10, 1.22, -4.60), K, .02)
    wc = (dx, 1.250, -4.435); tl = math.radians(52); r = .222; T = lambda t, k=1: F(wc)+F((math.sin(t)*r*k, math.cos(t)*r*k*math.cos(tl), -math.cos(t)*r*k*math.sin(tl))); G = [T(t) for t in np.linspace(0, 2*math.pi, 17)]; c.tube(G, .015, K, 'shell', 5, mirror=False)
    for t in (1.75, -1.75, math.pi): c.tube([T(t, .12), T(t, .95)], .013, K, 'shell', 4, mirror=False)
    c.tube([wc, (dx, 1.05, -4.58)], .035, K, 'shell', 6, mirror=False); c.turn([(-.02, .06), (.02, .055), (.02, 0)], 10, K, 'shell', wc, 'y', mirror=False, flip=True)
    pseat(c, dx, -3.985, .655, w=.50, shell=K, cloth=lit('#2c313a'), leg=True, grip=False); bx((dx-.13, 1.69, -3.79), (dx+.13, 1.90, -3.73), K, .03)
    c.lights = list(c.lights)+[((dx, 2.45, -4.45), (dx, 2.45, -4.05), 1.3), ((.60, 2.45, -4.4), (.60, 2.45, -4.1), 1.1)]; c.ambient = .22
    import dummy
    for P, N, I, st in dummy.parts((dx, 1.10, -4.00), wc, lean=12, tilt=52, suit='#23282f', helmet='#e9eaec', accent='#ff7a1a', floor=.62, legs=False): c.tri(F(P)[I], F(N)[I], mark(lit('#%02x%02x%02x' % tuple(int(v) for v in st.col))), 'shell', False)

def fittings(c, s):
    sk = s['sk']; r_ = sk.P(np.array([s['uF']-.16]), np.array([2.60]))[0]; ear(c, (1.262, 2.03, -5.06), r_, w=.215, h=.47, d=.125, mids=[r_+F((.05, .055, -.10)), (1.235, 2.64, -5.17), (1.275, 2.50, -5.16)], st=GLOSSB, r=.022); c.piv.update(mirrorR=[1.05, 2.60, -4.86], mirrorL=[-1.05, 2.60, -4.86], glassF=[0, 1.7, -5.05], glassL=[-1.23, 1.85, .4], glassRt=[1.23, 1.85, .4])
    FZ = zF+.62; x3 = .60; pans(c, .28, [(-4.75, zF-.54, 1.06), (zF-.54, zF+.54, .56, PAN2), (zF+.54, -.90, 1.19), (-.90, .70, 1.19), (.70, zR-.54, 1.19), (zR-.54, zR+.54, .56, PAN2), (zR+.54, zT-RT+.02, 1.15, PAN1), (zT-RT+.02, 4.80, .61, PAN2)] if c.hi else [(-4.75, 4.70, .56, PAN1), (zF+.6, zR-.6, 1.19, PAN2)]); c.cap([(.56, .28, zT+RT), (.56, .615, zT+RT), (.56, .615, 5.05), (.56, .28, 4.80)], (1, 0, 0), PAN2, 'shell'); c.cap([(.56, .615, zT+RT-.03), (1.20, .615, zT+RT-.03), (1.15, .615, 5.0), (.56, .615, 5.08)], (0, -1, 0), PAN1, 'shell')
    if c.hi:
        with c.on('L'): card(c, 'doorR', 1.190, -4.77, -4.13, .37, 1.02)
        for x, z0, z1 in ((.62, -2.55, -1.35), (.62, -1.15, .05), (.62, .30, 1.50)): c.box((x-.36, .200, z0), (x+.36, .282, z1), CASE, 'shell', 0)      # battery trays
        spine(c, .33, 3.62, zR, r=.04) if 0 else None; c.box((-.30, .16, 3.55), (.30, .30, 4.45), CASE, 'shell', .03, mirror=False); c.tube([(0, .24, 3.56), (0, .40, zR+.18)], .045, PIPE, 'shell', 8, mirror=False); silencer(c, .36, .23, 3.66, 4.34, .10, mirror=True); exhaust(c, [(.36, .23, 4.32), (.36, .24, 4.50), (.385, .43, 4.80), (.385, .43, 4.97)], .040, mirror=True)
    # skirts: carbon blades between the wheels
    if c.hi:
        u = np.linspace(s['Z'](zF+ARCH+.070), s['Z'](zR-ARCH-.070), 9); k = np.array([0, .5, 1, 1, 1, 1, 1, 1, 1.0]); G = []
        for q, o in ((.375, .001), (.368, .012), (.300, .016), (.215, .040), (.198, .036), (.206, -.10)): x = sk.P(u, 0*u+max(q, .275)); n = sk.N(u, 0*u+.5)*[1, 0, 1]; x[:, 1] = q; G.append(x+n*o)
        c.grid(np.stack(G, 1), CARB, 'shell', 32, look=lambda p: F((1, -.35, 0))+0*p); G = np.stack(G, 1); c.cap(G[0], (0, 0, -1), CARB, 'shell'); c.cap(G[-1], (0, 0, 1), CARB, 'shell')
        tub_(c, .60, .66, .97, -5.03, -4.66, BAY, -1); c.box((-.42, .67, -4.96), (-.05, .86, -4.72), Style('#d8dcd8', MATTE, .5), 'shell', 0, mirror=False); c.box((.05, .67, -4.95), (.30, .80, -4.74), PLASTIC, 'shell', 0, mirror=False); c.tube([(.34, .72, -4.9), (.46, .86, -4.88), (.50, .92, -4.8)], .02, STEEL, 'shell', 6, mirror=False)
        tub_(c, .90, .645, 1.44, 4.74, 5.06, BAY, 1); powerpack(c, 5.05, .66); [(c.box((0, .40, z-.03), (w_, .52, z+.03), ALU, 'shell'), c.box((w_*.64, .41, min(z, z-s_*.2)), (w_*.79, .51, max(z, z-s_*.2)), IRON, 'shell')) for z, s_, w_ in ((-5.00, -1, .78), (5.01, 1, .50))]
        for x0, x1, y0, y1, z, n in ((0, 1.05, .31, .66, -4.95, -1), (0, .52, .37, .64, 4.98, 1)): c.cap([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], (0, 0, n), DARK, 'shell')
        plate_(c, .60, 1.13, .62, 1.0, -4.86, -1); plate_(c, .52, 1.06, .62, .90, 4.95, 1)
        # engine breathes through slats behind the back axle; marker lamps, latches of the flaps
        vt = lambda z: s['Z'](z); amb = Style('#ff8a10', TAIL, .7, .3)
        for z in (-2.42, 1.55, 3.55): patch(c, sk, rounded([(vt(z-.055), .708), (vt(z+.055), .708), (vt(z+.055), .734), (vt(z-.055), .734)], .008, 2), amb, 'shell', .0035)
        for z in (-2.80, -1.62, 1.16, 2.00): P, N = sk.P(vt(z), .745), sk.N(vt(z), .745); c.turn([(.0005, .015), (.0025, .013), (.0025, 0)], 8, SATIN, 'shell', P, flip=True, mirror=True)
        # vinyl: the route behind the back axle, three stripes along the sweep, the name over the windows
        Zs = lambda z: s['Z'](z); L = sk.L
        for sd in (1, -1):
            u0 = (Zs(4.755) if sd > 0 else -Zs(4.335)); vinyl(c, sk, 'N13', .25, u0, 1.90, PAINTS, lift=.003, font=TC.FONTS+'InterDisplay-Black.otf')
            vinyl(c, sk, 'NIGHT SERVICE', .140, (Zs(3.40) if sd > 0 else -Zs(1.75)), 2.560, PAINT2S, track=1.05, lift=.003, font=TC.FONTS+'InterDisplay-Black.otf')
        ln = s['ln']; sw = ln['sweep']; up = sw[(sw[:, 1] > 1.30) & (sw[:, 1] < 2.50)][::9]; line = lambda a, b: np.stack([np.linspace(Zs(a), Zs(b), round((b-a)/.24)), np.full(round((b-a)/.24), 1.108)], -1); path = np.concatenate([line(-.14, 4.50), rounded([(Zs(4.50), 1.108), (Zs(4.695), 1.108), up[0]+[.078, 0]], [0, .10, 0], 6, closed=False)[1:], up+[.078, 0]])
        path = path[:-len(up)-3]; tape(c, sk, path, .020, PAINT2S, lift=.004); tape(c, sk, line(-2.55, -1.50), .020, PAINT2S, lift=.004)
        with c.on('L'): tape(c, sk, line(-1.50, -.14), .020, PAINT2S, lift=.004)
        for z in (-2.30, .42, 1.90): tape(c, sk, np.stack([[Zs(z)]*4, np.linspace(.815, 1.165, 4)], -1), .006, BLACK, lift=.0012)      # joints of the side panels
    else: c.cap([(0, .5, -4.95), (1.1, .5, -4.95), (1.1, 2.6, -4.6), (0, 2.6, -4.6)], (0, 0, -1), BLACK, 'shell')

def tagwheel(c, x, y, z, r, w=.30, R=.302):
    """Plain wheel of the lifted axle, part of the body: fat single tyre, dished steel rim with eight hand holes."""
    O = F((x, y, z)); h = w/2; g = lambda t: lerp(R, r, t); tw, tr, W = Style('#323234', RUBBER, .34, 1.0), Style('#464648', RUBBER, .2, 0), Style('#b4b8bd', METAL, .74); H = c.hi; n = 25 if H else 8
    c.turn([(h*.90, R), (h*1.01, g(.28)), (h*1.0, g(.70)), (h*.88, r-.010), (h*.66, r), (-h*.80, r), (-h*.97, g(.75)), (-h*.95, R)] if H else [(h*.90, R), (h, g(.8)), (-h*.9, r)], n, [tw, tw, tw, tr, tr, tw, tw] if H else [tw, tr], 'shell', O, ang=60)
    c.turn([(h*.92, R+.002), (h*.93, R-.016), (h*.52, R-.032), (h*.42, .250), (h*.56, .165), (h*.56, .108), (h*.92, .100), (h*1.02, .078), (h*1.02, 0)] if H else [(h*.9, R), (h*.5, .12), (h*.9, 0)], n, W if H else tint(W, kind=MATTE), 'shell', O, flip=True, ang=35)
    if H:
        for i in range(8): a = 2*math.pi*(i+.5)/8; c.cap([O+F((h*.50+.004, (.208+.026*math.cos(b))*math.sin(a)+.030*math.sin(b)*math.cos(a), (.208+.026*math.cos(b))*math.cos(a)-.030*math.sin(b)*math.sin(a))) for b in np.linspace(0, 2*math.pi, 7, endpoint=False)], (1, 0, 0), BLACK, 'shell')
        c.tube([(0, y, z), (x-h, y, z)], .06, CASE, 'shell', 7); c.turn([(-h*.8, R), (-h*.8, 0)], 12, DRUM, 'shell', O)
def nightbus(lo=False):
    s = shape(); c = BusCar('nightbus_lo' if lo else 'nightbus', lo, r=RW, r2=RW, track=TR, zF=zF, zR=zR); body(c, s); glass(c, s)
    doors(c, s); front(c, s); rear(c, s); roof(c, s); fittings(c, s)
    if c.hi: cabin_(c, s)
    for a in s['A']: arch_trim(c, s['sk'], a, wide=.072, out=.026, n=14, **(dict(a0=9) if a[0] == zT else {})) if c.hi or a[0] != zT else None; wheelhouse(c, s['sk'], a, .55 if a[0] != zT else .60, k=13)
    dk = dict(face=Style('#b4b8bd', METAL, .80), lip=Style('#d2d5d9', METAL, .92), nut=CHROME, hub=Style('#c4c7cb', METAL, .86))
    bus_wheel(c, True, .30, seg=28, **dk); bus_wheel(c, False, .27, seg=26, tyre_x=.045, twin=-.275, **dk)
    # the third axle hangs 5 cm over the road and does not turn: it is part of the body
    tagwheel(c, c.tx+.030, yT, zT, RW)
    c.meta['bays'] = [(.92, .60, 1.46, 4.60, 5.10, 130)]; return c

if __name__ == '__main__':
    t0 = time.time(); a = sys.argv; ao = '--ao0' not in a; out = []
    for lo in ((False,) if "--nolo" in a else (True,) if "--lo" in a else (False, True)):
        c = nightbus(lo)
        if '--facing' in a: facing(c)
        if '--count' in a: [print(v, k) for k, v in sorted(c.who.items(), key=lambda x: -x[1])[:40]]
        print(c.name, sum(c.stat.values()), c.stat, f'{time.time()-t0:.1f}'); out.append(fresh(c.done().finish(ao=ao, rays=20, dist=1.4, n16=True))); print('corners', len(out[-1]['P']))
    write_pack(a[1], out); print(f'{time.time()-t0:.1f} s')
