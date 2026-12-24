"""The heavy vehicles of TOTAL LOSS CLUB: one modern cab-over family (four faces), wheels, frame, tank and all the iron that hangs on a real lorry.
Used by car_premium.py, car_tanker.py, car_mixer.py, car_boxtruck.py. Built on the surfaces and trimmed panels of kit_b (Skin, Loop, panel, recess, bead ...).
  s = cab_shape(...)    the surface of the cab and every cut line, as a dict          cab_body(c, s, ...)  painted panels, black window band, glass, doors, flare
  lamp, grille, visor, wipers, truck_mirror, steps, handle, cab_inside, engine_bay    what sits on it and in it
  steer(c), duals(c)    front wheels, twin rear wheels (parts 10..13)                 tag(c, z)            a lifted third axle (it does not turn, so it hangs clear of the road)
  Tank, rails, guard, airtank, fender, mudflap, rearlamp ... each draws one thing.    lathe(c, ...)        turned parts along any axis
Space: x right, y up, front -z, metres, ground at y 0."""
import sys, os, math, time, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit_b import *
import kit_b as KB

INOX = Style('#d9dce0', METAL, .93); BRUSH = Style('#b4b8bd', METAL, .60); GALV = Style('#8f9498', METAL, .42); FRAME = Style('#1b1c1f', MATTE, .42); HOSE = Style('#121214', MATTE, .30); BRASS = Style('#b08a48', METAL, .62)
AMB = Style('#ff8a12', TAIL, .7, .35); WHT = Style('#e8eef6', HEAD, .8, .35); REDR = Style('#9a0f0c', MATTE, .92); AMBR = Style('#d9780f', MATTE, .92); WHITER = Style('#dfe3e6', MATTE, .8); ORANGE = Style('#e8740c', MATTE, .6)
UND = Style('#151518', MATTE, .30)
# inside a lorry: light trim, because the baked shade and the shader's little light in a cabin take most of it away again
CLOTH = Style('#8f8c85', CABIN_K, .15); TRIM = Style('#4c4d50', CABIN_K, .35); LEATHER = Style('#55565b', CABIN_K, .42); FLOORC = Style('#5a5b5e', CABIN_K, .2)
S4 = lambda a, b, n=9: seg(a, b, n)
TR = lambda c: getattr(c, 'traffic', False)      # the driverless ones: half as many triangles for the same shapes

HL = [.065, 14]
def traffic(c): c.traffic = True; HL[:] = [.17, 24]
def closed(pts, kind='hole', hole=True, **k): k.setdefault('h', HL[0]); k.setdefault('ang', HL[1]); return KB.closed(pts, kind, hole, **k)
def box(c, x0, x1, y0, y1, z0, z1, st, part='shell', r=.0, mirror=True, **k):
    """Box by its limits. Mirrored to the left unless mirror=False; a mirrored box that touches the middle has no wall there."""
    c.box((x0, y0, z0), (x1, y1, z1), st, part, r if c.hi else 0, mirror=mirror, **k)
def quad(c, pts, n, st, part='shell', mirror=True): c.cap(pts, n, st, part, mirror)

# ====================================================================== the cab
def cab_shape(W=1.145, zn=-4.49, zb=-2.33, yb=.40, yr=2.64, za=-3.30, ya=.54, R=.60, flare=.07, sill=1.42, head=2.34, door=(-4.13, -2.86), bump=.64, lean=1.0, bow=1.0, belt=.07, rr=1.0, doorlow=.34):
    """Surface and lines. W half width, zn nose, zb back wall, yb lower edge, yr roof, za ya R wheel arch, sill/head lower and upper edge of the black window band, door front and rear cut, bump top of the bumper."""
    k = bow; plan = Plan([(0, zn), (.40, zn+.008*k), (W-.36, zn+.050*k), (W-.115, zn+.175*k), (W-.018, zn+.46), (W, zn+.90), (W, lerp(zn, zb, .60)), (W, zb-.42), (W, zb-.15), (W-.06, zb), (W*.55, zb), (0, zb)])
    X = plan.at_x; Z = lambda v: float(plan.at_z(v)); XT = lambda x: plan.at_x(x, True); L = plan.L; st = [0, X(W*.55), X(W-.14), Z(zn+.55), Z((zn+zb)/2), Z(zb-.35), XT(W*.6), L]; row = lambda *v: list(zip(st, v)); a = lean
    H = yr-yb; e = lambda y: (y-yb)/H
    rows = [(0, row(.055, .055, .040, .025, .02, .02, .0, .0)), (e(bump), row(.006, .006, .004, 0, 0, 0, 0, 0)), (e(sill-.12), row(0, 0, 0, 0, 0, 0, 0, 0)), (e(lerp(sill, head, .55)), row(.080*a, .080*a, .062*a, .016, .012, .010, 0, 0)), (e(head+.06), row(.165*a, .165*a, .125*a, .040, .032, .030, .008, .008)), (1, row(.215*a, .215*a, .165*a, .066, .055, .05, .018, .018))]
    top = crown([(zn-.1, yr-.150*rr), (zn+.35, yr-.045*rr), (zn+.80, yr-.008), (zn+1.4, yr), (zb, yr)], [(zn, .05), (zb, .045)], W*.93, [(zn, 3.2), (zb, 4)])
    # belt line: level at the nose, dropping a little to the mirrors, then rising along the doors
    band = cf([(0, sill), (X(W-.12), sill), (Z(zn+.45), sill+.005), (Z(door[1]), sill+belt), (Z(zb-.2), sill+belt+.02), (L, sill+belt+.02)], (0, L)); hd = cf([(0, head), (X(W-.12), head), (Z(zn+.6), head+.012), (Z(zb-.3), head+.02), (L, head+.02)], (0, L))
    cr = crease(cf([(0, sill-.20), (Z(zn+.45), sill-.185), (Z(door[1]), sill+belt-.155), (L, sill+belt-.13)], (0, L)), [(Z(zn+.34), 0), (Z(zn+.52), .0), (Z(zn+.95), .15), (Z(lerp(zn, zb, .7)), .20), (Z(zb-.55), .12), (Z(zb-.30), 0), (Z(zb-.2), 0)], .34, .012)
    sk = Skin(plan, yb, rows, top, cf([(0, .09), (X(W-.14), .085), (Z(zn+.9), .085), (Z(zb-.3), .085), (XT(W*.6), .05), (L, .05)], (0, L)), cf([(0, .13), (X(W-.14), .12), (Z(zn+.9), .10), (Z(zb-.3), .09), (XT(W*.6), .05), (L, .05)], (0, L)), [cr])
    sd = lambda z, y: sk.at_side(F(z), F(y)); fr = lambda x, y: sk.at_end(F(x), F(y)); zs = lambda pts, n=60: (lambda p: sd(p[:, 0], p[:, 1]))(bend(pts, n)); us = np.linspace(-.03, L+.03, 500)
    ln = dict(sill=np.stack([us, sk.yb(sk.fold(us))], -1), band=np.stack([us, band(sk.fold(us))], -1), head=np.stack([us, hd(sk.fold(us))], -1), m0=S4((0, 0), (0, 3.4), 80), mL=S4((L, 0), (L, 3.4), 80), top=np.stack([us, sk.qb(us)+.010], -1))
    for n, r in (('a', R), ('f', R+flare)): ln[n+'F'] = side_circle(sk, za, ya, r, 88, 200); ln[n+'R'] = side_circle(sk, za, ya, r, -20, 92)
    zf, zr = door; ln['dF'] = zs([(zf+.05, yb-.1), (zf+.05, .8), (zf+.02, 1.1), (zf, sill), (zf+.02, 1.9), (zf+.055, head+.10)]); ln['dR'] = zs([(zr, yb-.1), (zr, 1.0), (zr, sill), (zr+.0, 2.0), (zr-.01, head+.10)])
    ln['dB'] = sd(np.linspace(zf-.3, zr+.3, 40), 0*np.linspace(0, 1, 40)+bump+doorlow)
    return dict(sk=sk, plan=plan, X=X, Z=Z, XT=XT, L=L, W=W, zn=zn, zb=zb, yb=yb, yr=yr, za=za, ya=ya, R=R, flare=flare, sill=sill, headY=head, door=door, bump=bump, ln=ln, band=band, hd=hd, cr=cr, top=top, sd=sd, fr=fr, zs=zs)

def wheelhouse(c, s, inner, st=BLACK):
    """Dark housing behind the front arch, open below the sill."""
    sk, z0, y0, R = s['sk'], s['za'], s['ya'], s['R']+.014; a0 = math.asin((s['yb']+.01-y0)/R); a = np.linspace(a0, math.pi-a0, 15 if not TR(c) else 9); ca, sa = np.cos(a), np.sin(a); q = s['sd'](z0+R*ca, y0+R*sa); xo = sk.P(*q.T)[:, 0]-.030; g = np.stack([np.stack([lerp(xo, inner, t), y0+R*sa, z0+R*ca], -1) for t in (0, 1)]); c.grid(g, st, 'shell', look=lambda p: F((0, y0, z0))-p*[0, 1, 1]); c.cap(g[-1], (1, 0, 0), st, 'shell')

def lining(c, s):
    """Cloth inside the cab: roof, header, pillars and the walls behind the doors, as one coarse sheet a little inside the skin."""
    sk, X, Z, XT, L, W, ln = (s[k] for k in ('sk', 'X', 'Z', 'XT', 'L', 'W', 'ln')); zf, zr = s['door']; O = Off(sk, -.045); u = np.unique(np.r_[0, X(W*.5), X(W-.16), X(W-.06), Z(zf-.02), Z(zf+.5), Z(zr), Z(s['zb']-.12)]); b, h = s['band'], s['hd']
    def sheet(us, a, e): A, B = O.P(us, a), O.P(us, e); c.strip(A, B, -O.N(us, a), -O.N(us, e), CLOTH, 'shell')
    sheet(u, h(u)-.035, sk.qa(u)); q = sk.qb(u); sheet(u, sk.qa(u), q); E = O.P(u, q); M = E*F((0, 1, 1)); M[:, 1] = s['top'](0*M[:, 0], M[:, 2])-.045; c.strip(E, M, F((0, -1, 0))+0*E, F((0, -1, 0))+0*E, CLOTH, 'shell'); w = F([Z(zr-.03), Z(s['zb']-.12)]); sheet(w, 0*w+1.02, h(w)); p = F([X(W-.155), Z(zf)]); sheet(p, b(p), h(p))
    e = Z(s['zb']-.12); y = F([1.02, h(e), sk.qa(e), lerp(sk.qa(e), sk.qb(e), .33), lerp(sk.qa(e), sk.qb(e), .66), sk.qb(e)]); R_ = O.P(0*y+e, y); z = float(R_[0, 2]); R_ = R_*F((1.012, 1, 1))-F((0, 0, .012)); c.cap(np.concatenate([[[0, .92, z], [R_[0, 0], .92, z]], R_, [[0, float(s['top'](0, z))-.045, z]]]), (0, 0, -1), CLOTH, 'shell')      # back wall: closes the lining

def lines_to(s, sharp=()):
    """Mesh flow of the cab: rows that follow bumper, crease, belt and head line."""
    sk, L, X, Z, XT, W, zn, zb = (s[k] for k in ('sk', 'L', 'X', 'Z', 'XT', 'W', 'zn', 'zb')); h = s.get('h', .085)
    us = np.unique(np.r_[even(0, X(W-.36), h), even(X(W-.36), Z(zn+.50), h*.62), even(Z(zn+.50), Z(zb-.16), h), even(Z(zb-.16), XT(W-.12), h*.6), even(XT(W-.12), L, h*1.7)])
    return flow(sk, us, [lambda u: 0*u+s['bump'], s['cr'].y, s['band'], s['hd']] if h < .13 else [lambda u: 0*u+s['bump'], s['band'], s['hd']], [s['cr']] if h < .13 else [], h=h, nf=4 if h < .13 else 3, over=(.06,))

def cab_body(c, s, holes=None, hood=None, paint=PAINTS, lower=PAINTS, quarter=PAINTS, back=SATIN, top_slot=None):
    """Painted panels, black window band, glass. hood: dict(xt, xb, yt, yb) half width at top and bottom, height of its edges. holes: {panel: [Loops]}."""
    sk, L, X, Z, XT, W, ln = (s[k] for k in ('sk', 'L', 'X', 'Z', 'XT', 'W', 'ln')); fw = lines_to(s); tr = TR(c); KB.KINDS['gap'].update(dict(off=.0024, r=0, deep=0) if tr else dict(off=.0020, r=.0030, deep=.012)); KB.KINDS['sill'].update(dict(r=0, deep=0) if tr else dict(r=.006, deep=.02)); KB.KINDS['arch'].update(steps=0 if tr else 1); LH, AN = (.19, 24) if tr else (.12, 17); holes = holes or {}; H = lambda k: list(holes.get(k, ())); fr, sd = s['fr'], s['sd']; zn, zb, bump, sill, head = s['zn'], s['zb'], s['bump'], s['sill'], s['headY']
    def pan(names, st, part, holes=(), **k): return c.panel(sk, [Loop(between([(ln[a] if isinstance(a, str) else a, b) for a, b in names]), h=LH, ang=AN)]+list(holes), st, part, *fw, band=0 if tr else k.pop('band', .055), **{a: b for a, b in k.items() if a != 'band'})
    us = np.linspace(-.03, L+.03, 400); ln['bump'] = np.stack([us, 0*us+bump], -1); ln['hoodT'] = np.stack([us, 0*us+hood['yt']], -1); ln['hoodS'] = np.concatenate([fr(np.linspace(hood['xb'], hood['xt'], 24), np.linspace(hood['yb']-.05, hood['yt']+.05, 24))])
    # nose: bumper, service flap (part 'hood' or fixed), corners
    pan([('sill', 'sill'), ('fF', 'gap'), ('bump', 'gap'), ('m0', 'mid')] if 'mouth' not in s else [('sill', 'sill'), ('fF', 'gap'), ('bump', 'gap'), ('m0', 'mid'), (s['mouth'], 'hole'), ('m0', 'mid')], lower, 'bumperF', H('bumper'))
    g = s['grille']; hp = 'hood' if hood.get('part', True) else 'shell'
    pan([('bump', 'gap'), ('hoodS', 'gap'), ('hoodT', 'gap'), ('m0', 'mid'), (g, 'hole'), ('m0', 'mid')], hood.get('st', paint), hp, H('hood'), back=SATIN if hp == 'hood' else None, thick=.03)
    pan([('bump', 'gap'), ('fF', 'gap'), ('dB', 'gap'), ('dF', 'gap'), ('band', 'flat'), ('m0', 'mid')]+([(top_slot, 'hole'), ('m0', 'mid')] if top_slot is not None else [])+[('hoodT', 'gap'), ('hoodS', 'gap')], paint, 'shell', H('corner'))
    # windscreen in its black band
    ws = s['ws'] = rounded(np.concatenate([fr([0, W*.4], [sill+.045]*2), fr([W-.150], [sill+.050]), fr([W-.150-.035], [head-.030]), fr([W*.4, 0], [head-.025]*2)]), [0, .01, .055, .055, .01, 0], closed=False)
    A = between([(ln['band'], 'flat'), (ln['dF'], 'gap'), (ln['head'], 'flat'), (ln['m0'], 'mid'), (ws[::-1], 'flat' if tr else 'hole'), (ln['m0'], 'mid')]); c.panel(sk, [Loop(A, h=LH, ang=AN)], GLOSSB, 'shell', *fw, band=.0)
    P = thin(np.concatenate([ws, ws[:1]]), LH, 20 if tr else 12)[:-1]; P = P if area(P) > 0 else P[::-1]; g_ = Off(sk, -.004); c.panel(g_, [Loop([(np.concatenate([P, P[:1]]), 'flat')])], GLASSS, 'glassF', fw[0], fw[1], edge=False)
    # doors: painted below the belt, black above it, with the side window
    zf, zr = s['door']; y0 = sill+.045; w = s['win'] = rounded(sd([zf+.075, zf+.30, zf+.42, zr-.065, zr-.065, zf+.115], [y0-.0, y0+.0, y0+.055, y0+.075, head-.030, head-.040]), [.035, .10, .10, .035, .035, .035])
    pan([('dF', 'gap'), ('dB', 'gap'), ('fF', 'gap'), ('fR', 'gap'), ('dR', 'gap'), ('band', 'flat')], paint, 'doorR', H('door'), back=CLOTH, thick=.05)
    pan([('dF', 'gap'), ('band', 'flat'), ('dR', 'gap'), ('head', 'gap')], GLOSSB, 'doorR', [closed(w, 'flat' if tr else 'hole')], back=CLOTH, thick=.04); window(c, g_, w, 'glassRt', .0, GLOSSB, fw[0], fw[1])
    # rear quarter, back wall, roof
    ln['cL'] = np.stack([0*np.linspace(0, 1, 40)+XT(W-.10), np.linspace(0, 3.2, 40)], -1)
    pan([('sill', 'sill'), ('cL', 'flat'), ('head', 'gap'), ('dR', 'gap'), ('fR', 'gap')], quarter, 'shell', H('quarter'))
    if s.get('rearwin') is not None: rw = s['rearwin']; pan([('sill', 'sill'), ('mL', 'mid'), ('head', 'gap'), ('cL', 'flat')], back, 'shell', [closed(rw, 'hole')], band=0); window(c, g_, rw, 'glassR', .02, GLOSSB, fw[0], fw[1])
    else: pan([('sill', 'sill'), ('mL', 'mid'), ('head', 'gap'), ('cL', 'flat')], back, 'shell', band=0)
    t = between([(ln['head'], 'gap'), (ln['mL'], 'mid'), (ln['top'], 'seam'), (ln['m0'], 'mid')]); q = thin(t[2][0], LH, 20 if tr else 14); t[2] = (q, 'seam*'); c.panel(sk, [Loop(t, h=LH, ang=AN)], paint, 'shell', *fw, band=.0)
    p = sk.P(*q.T)[:, [0, 2]]; p[0, 0] = p[-1, 0] = 0; h = s.get('h', .085)*1.25; c.panel(Field(s['top']), [Loop([(p, 'seam*'), (S4(p[-1], p[0]), 'mid')])], paint, 'shell', even(0, W, h), list(even(p[:, 1].min(), p[:, 1].max(), h)))
    lining(c, s)
    # black flare round the wheel, and the housing behind it
    fl = Off(sk, .010); loop = between([(ln['aR'], 'arch'), (ln['aF'], 'arch'), (ln['sill'], 'sill'), (ln['fF'], 'gap'), (ln['fR'], 'gap'), (ln['sill'], 'sill')]); c.panel(fl, [Loop(loop, h=.11 if tr else .07, ang=16 if tr else 14)], PLASTIC, 'shell', fw[0], fw[1])
    wheelhouse(c, s, .62)
    if tr: v = np.linspace(X(hood['xt']-.03), Z(zf+.12), 4); O = Off(sk, -.085); c.strip(O.P(v, 0*v+bump-.04), O.P(v, s['band'](v)), O.N(v, 0*v+bump), O.N(v, 0*v+sill), BLACK, 'shell')

# ---------------------------------------------------------------------- what sits on the cab
def lamp(c, s, out, led, spots=(), r=.030, deep=.055, amber=None, lens=True, w=.012, part='lights', floor=BLACK, sq=True):
    """Head lamp in the corner: black pocket with a clear cover. out: closed outline on the chart; led: light guides (chart paths); spots: projectors at chart points; amber: paths of the indicator."""
    sk = s['sk']; lp = closed(out, hole=False); c.recess(sk, lp, .008, deep, GLOSSB, floor, part)
    for p in led: c.bead(sk, thin(F(p), .09, 14), .024, w, .012, LED, part)
    for p in amber or (): c.bead(sk, thin(F(p), .12, 14), .030, w*.8, .010, AMB, part)
    if c.hi:
        for u, y in spots if TR(c) else (): P, N = sk.P(u, y), sk.N(u, y); d = unit(N*.6+F((0, 0, -1))); a = unit(np.cross((0, 1, 0), d)); O = P-N*.030; e = np.linspace(0, 2*math.pi, 8, endpoint=False)+math.pi/8; g = lambda k, h: O+d*h+(a[None]*np.cos(e)[:, None]+F((0, 1, 0))[None]*np.sin(e)[:, None])*r*k; c.strip(g(1.25, .0), g(.92, -.006), d+0*g(1, 0), d+0*g(1, 0), CHROME, part, True, True); c.cap(g(.92, -.006), d, LED, part)
        for u, y in spots if not TR(c) else (): P, N = sk.P(u, y), sk.N(u, y); d = unit(N*.5+F((0, 0, -1))); c.projector(P-N*.030, d, r, sq=sq, seg=10, part=part)
        a, b = F(out).min(0), F(out).max(0); c.panel(Off(sk, -.0015), [lp], LENSS, part, even(a[0], b[0], .07), list(even(a[1], b[1], .09))[1:-1], edge=False) if lens else None
def grille(c, s, loop, blades, part='hood', deep=.075, st=GLOSSB, edge=None, h=.17):
    """Mesh behind an opening on the middle of the nose. blades: [(y, half width, height, depth)] horizontal bars; edge: style of a thin bright line on each."""
    sk, X = s['sk'], s['X']; h = .4 if TR(c) else h; c.recess(sk, Loop(between([(S4((0, 0), (0, 3)), 'mid'), (loop, 'hole')]), h=HL[0], ang=HL[1]), .010, deep, SATIN, GRILL, part, dirv=(0, 0, 1), h=h)
    for y, x, hh, d in blades if c.hi else ():
        u = np.linspace(-.005, X(x), 5); p = np.stack([u, 0*u+y], -1)[::2 if TR(c) else 1]; c.bead(sk, p, deep, hh, deep-d, st, part, dirv=(0, 0, 1), caps=False, flat=True)
        if edge: c.bead(sk, np.stack([u, 0*u+y+hh*.34], -1), d+.0005, .007, .0035, edge, part, dirv=(0, 0, 1), caps=False, flat=True)
def visor(c, s, reach=.17, drop=.055, y=None, z1=None, st=GLOSSB, lamps=(.0, .34, .66), part='shell', n=14):
    """Sun visor all round the brow, with marker lamps in its lip."""
    if c.lo and c.name[0] != 'p': return
    sk = s['sk']; y = s['headY']+.035 if y is None else y; u = np.linspace(0, s['Z'](s['zn']+.46) if z1 is None else s['Z'](z1), (n if not TR(c) else 7) if c.hi else 4); p = sk.P(u, y+0*u); m = s['plan'].n_(u); o = np.stack([m[:, 0], 0*u, m[:, 1]], -1); o[0, 0] = 0; t = np.linspace(0, 1, len(u)); r = reach*(1-.75*step((t-.45)/.55)); G = []
    for a, b in ((0, .030), (.55, .012), (.97, -.020), (1, -.032), (.97, -.040), (.5, -.010), (0, .0)): G.append(p+o*(r*a-.012)[:, None]+F((0, 1, 0))*(b-drop*a)*np.maximum(r/reach, .35)[:, None])
    c.grid(np.stack(G if c.hi else G[::3], 1), st, part, 40, look=lambda q: F([[[0, 1, 0]]])*np.ones_like(q))
    if c.hi:
        c.cap(np.stack(G, 1)[-1], (0, 0, 1), st, part)
        for x in lamps:
            i = np.interp(s['X'](max(x-.055, 0)), u, np.arange(len(u))); j = np.interp(s['X'](x+.055), u, np.arange(len(u))); k = np.linspace(i, j, 3); q = np.stack([np.interp(k, np.arange(len(u)), (G[2])[:, d]) for d in range(3)], -1); O = F((0, .001, -.0035)); c.sweep(q+O, (0, 0, -1), [(-.02, -.018), (.002, -.018), (.004, -.002), (-.02, .004)], AMB, part, mirror=True)
def wipers(c, s, arms=((-.70, -.02), (.02, .74))):
    """Two long arms that rest on the lower edge of the screen."""
    if c.lo: return
    sk = s['sk']; y0 = s['sill']+.062
    for a, b in arms[:1] if TR(c) else arms:
        t = np.linspace(0, 1, 8); U = np.array([math.copysign(s['X'](abs(x)), x) for x in lerp(a, b, t)]); c.bead(sk, np.stack([U, y0+.030*np.sin(t*2.6)], -1), -.006, .011, .013, PLASTIC, 'shell', mirror=False); u = math.copysign(s['X'](abs(lerp(a, b, .1))), lerp(a, b, .1)); v = math.copysign(s['X'](abs(lerp(a, b, .55))), lerp(a, b, .55)); p = sk.P(F([u, (u+v)/2, v]), F([y0-.045, y0-.010, y0+.030])); c.tube([p[0]+F((0, 0, -.018)), p[1]+F((0, 0, -.026)), p[2]+F((0, 0, -.018))], .0075, PLASTIC, 'shell', 5, mirror=False); c.turn([(-.03, .022), (.02, .018), (.02, 0)], 8, PLASTIC, 'shell', p[0]-F((0, 0, 0)), 'z', mirror=False)
def truck_mirror(c, s, x, y, z, w=.155, h=.40, low=.16, st=PLASTIC, back=PAINTS, deep=.115):
    """Tall main mirror over a small wide-angle one, on two arms from the door pillar."""
    b = s['sk'].P(s['Z'](z+.12), y+.10); b2 = s['sk'].P(s['Z'](z+.12), y-.26); c.piv['mirrorR'] = [float(b[0]), y, float(b[2])]; c.piv['mirrorL'] = [-float(b[0]), y, float(b[2])]; yaw = .10
    def head(cy, hh, dp):
        n = (2 if TR(c) else 3) if c.hi else 1; O = rrect(w, hh, min(.045, hh*.3), n); cs, sn = math.cos(yaw), math.sin(yaw); ring = lambda k, dz, r=0: F((x, cy, z))+np.stack([O[:, 0]*k*cs+dz*sn, O[:, 1]*k, -O[:, 0]*k*sn+dz*cs], -1)
        if c.lo: return c.box((x-w/2, cy-hh/2, z-dp), (x+w/2, cy+hh/2, z), st, 'mirrorR')
        G = np.stack([ring(1, 0), ring(1.02, -.03), ring(.97, -dp*.55), ring(.80, -dp*.86), ring(.45, -dp*.98), ring(.02, -dp)] if not TR(c) else [ring(1, 0), ring(1.0, -dp*.5), ring(.74, -dp*.92), ring(.02, -dp)]); up = np.zeros((3 if TR(c) else 5, len(O)), bool); up[1:] = True; c.grid(G, back, 'mirrorR', 60, wv=True, mask=up); c.grid(G, st, 'mirrorR', 60, wv=True, mask=~up)
        c.grid(np.stack([ring(1, 0), ring(.92, .003), ring(.89, -.008)]), st, 'mirrorR', 25, wv=True, look=(sn, 0, cs)); c.cap(ring(.89, -.008), (sn, 0, cs), Style('#b9c6cc', METAL, 1.0), 'mirrorR')
    head(y, h, deep)
    if low and c.hi: head(y-h/2-low/2-.018, low, deep*.8)
    if c.hi:
        for q, yy in ((b, y+h*.36), (b2, y-h/2-low-.012)): c.tube(bend([q-F((.02, 0, 0)), q+F((.05, .02, 0)), F((x-.01, yy+.02, z-.04)), F((x, yy, z-.045))], 4 if TR(c) else 6), .014, st, 'mirrorR', 4 if TR(c) else 6)
def steps(c, s, ys, z0, z1, h=.15, deep=.17, part='shell'):
    """Openings with aluminium treads in the corner below the door. Returns the holes for the panels."""
    if c.lo: return []
    sk = s['sk']; o = []
    for y, pt in ys:
        q = rounded(s['sd']([z0, z1, z1, z0+.015], [y, y, y+h, y+h]), .022, 4); c.recess(sk, closed(q, hole=False), .008, deep, SATIN, BLACK, pt, dirv=(-1, 0, 0), h=.4); x = float(sk.P(*q.mean(0))[0]); c.box((x-deep, y-.004, z0+.01), (x-.028, y+.016, z1-.008), ALU, pt, 0)
        for i in range(4) if not TR(c) else (): zz = lerp(z0+.03, z1-.03, i/3); c.box((x-deep*.9, y+.016, zz-.006), (x-.035, y+.021, zz+.006), GALV, pt, 0)
        o.append((pt, closed(q)))
    return o
def handle(c, s, z, y, w=.17, part='doorR'):
    """Flush door handle; returns the opening for the door panel."""
    return flush(c, s['sk'], rounded(s['sd']([z-w/2, z+w/2, z+w/2, z-w/2], [y-.018, y-.012, y+.022, y+.016]), .012, 4), part, GLOSSB, .02, .05)
def cab_inside(c, s, driver=True, floor=1.0, seats=(-1, 1), bunk=True, screens=True, col=LEATHER, mid=TRIM, rack=False, seat_z=-3.32):
    """Dash, wheel, seats, floor, back wall. rack: no driver's seat but a cabinet of computers (the driverless ones)."""
    zn, zb, W, sill = s['zn'], s['zb'], s['W'], s['sill']; w = W-.075; z0 = zn+.12
    if c.lo: return
    if TR(c):      # nobody drives: a shelf, a rack of computers, one empty seat
        y1 = sill+.03; e = s['plan'].p(np.linspace(0, s['L']*.4, 300)); xs = np.linspace(0, w, 4); b = np.array([float(np.interp(x, e[:, 0], e[:, 1])) for x in xs]); pr = [(.05, y1), (.50, y1+.03), (.56, y1-.03), (.50, y1-.14), (.32, floor)]; c.grid(np.stack([np.stack([0*F(pr)[:, 0]+x, F(pr)[:, 1], np.maximum(zn+F(pr)[:, 0], q+.04)], -1) for x, q in zip(xs, b)]), mid, 'shell', 45, look=(0, 1, 1)); c.cap([(a*.28, y1-.055+q*.045, zn+.57-.02*q) for a, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))], (0, .3, 1), Style('#1a2c36', GLOW, .8, .10), 'shell', False)
        c.cap([(0, floor, zn+.2), (w, floor, zn+.33), (w, floor, zb-.05), (0, floor, zb-.05)], (0, 1, 0), FLOORC, 'shell'); c.box((.60, floor, s['za']-s['R']-.02), (w, s['ya']+s['R']+.035, s['za']+s['R']+.02), FLOORC, 'shell', 0); c.cap([(0, floor, zn+.24), (w, floor, zn+.36), (w, y1-.03, zn+.36), (0, y1-.03, zn+.20)], (0, 0, 1), FLOORC, 'shell')
        for i in seats: c.box((i*.52-.17, floor, seat_z+.06), (i*.52+.17, floor+.235, seat_z+.44), PLASTIC, 'shell', 0, mirror=False); seat(c, i*.52, floor+.22, seat_z, col, mid, h=.86, w=.52, lean=.20, mirror=False, seg=6)
        x0, x1, z0 = -.76, -.30, zn+.98; c.box((x0, floor, z0), (x1, floor+.80, z0+.46), PLASTIC, 'shell', 0, mirror=False)
        for i in range(4): yy = floor+.10+i*.17; c.cap([(x0+.03, yy, z0-.004), (x1-.03, yy, z0-.004), (x1-.03, yy+.12, z0-.004), (x0+.03, yy+.12, z0-.004)], (0, 0, -1), GLOSSB, 'shell', False); c.cap([(x1-.12, yy+.045, z0-.007), (x1-.05, yy+.045, z0-.007), (x1-.05, yy+.065, z0-.007), (x1-.12, yy+.065, z0-.007)], (0, 0, -1), Style('#7fd6ff', GLOW, .5, .35), 'shell', False)
        c.cap([(x1+.002, floor+.1, z0+.05), (x1+.002, floor+.1, z0+.40), (x1+.002, floor+.7, z0+.40), (x1+.002, floor+.7, z0+.05)], (1, 0, 0), GLOSSB, 'shell', False); return
    xs = np.linspace(0, w, 7); bx = np.array([float(np.interp(x, s['plan'].p(np.linspace(0, s['L']*.4, 300))[:, 0], s['plan'].p(np.linspace(0, s['L']*.4, 300))[:, 1])) for x in xs])-zn; y1 = sill+.030
    P = [(.045, y1+.004), (.16, y1+.026), (.40, y1+.030), (.545, y1+.012), (.575, y1-.022), (.560, y1-.085), (.49, y1-.12), (.49, y1-.24), (.36, y1-.33), (.30, floor-.01)]
    c.grid(np.stack([np.stack([0*F(P)[:, 0]+min(x, w-.0), F(P)[:, 1], np.maximum(F(P)[:, 0]*(1 if x < .9 else .96)+zn, zn+b+.05)], -1) for x, b in zip(xs, bx)]), mid, 'shell', 45, look=(0, 1, 1))
    zd = zn+.575; scr = Style('#1a2c36', GLOW, .8, .10)
    if driver:
        x = -.52; c.box((x-.21, y1-.02, zd-.17), (x+.21, y1+.055, zd-.03), mid, 'shell', .02, mirror=False, taper=(.9, .8)); c.cap([(x+a*.17, y1-.060+b*.052, zd+.006-.010*b) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], (0, .2, 1), scr, 'shell', False); c.cap([(-.20+a*.12, y1-.050+b*.070, zd+.012) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], (0, .1, 1), scr, 'shell', False); steering(c, x, y1+.085, seat_z-.40, .215, .95)
        c.tube([(x, y1+.07, seat_z-.42), (x, y1-.20, seat_z-.56), (x, floor, seat_z-.62)], .035, PLASTIC, 'shell', 8, mirror=False)
    else: c.cap([(a*.30, y1-.050+b*.045, zd+.006) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], (0, .1, 1), scr, 'shell', False)
    c.cap([(0, floor, zn+.2), (w, floor, zn+.33), (w, floor, zb-.05), (0, floor, zb-.05)], (0, 1, 0), FLOORC, 'shell'); c.box((.60, floor, s['za']-s['R']-.02), (w, s['ya']+s['R']+.035, s['za']+s['R']+.02), FLOORC, 'shell', .02); c.box((0, floor, zn+.75), (.26, floor+.14, zb-.08), FLOORC, 'shell', .03)
    c.cap([(0, floor, zn+.24), (w, floor, zn+.36), (w, y1-.03, zn+.36), (0, y1-.03, zn+.20)], (0, 0, 1), FLOORC, 'shell')
    for i in seats: c.box((i*.52-.17, floor, seat_z+.06), (i*.52+.17, floor+.235, seat_z+.44), PLASTIC, 'shell', .02, mirror=False); seat(c, i*.52, floor+.22, seat_z, col, mid, h=.86, w=.52, lean=.20, mirror=False, seg=10)
    if bunk: c.box((0, floor+.30, zb-.30), (w-.02, floor+.42, zb-.045), CLOTH, 'shell', .03)
    if rack:
        c.box((-.72, floor, zn+.95), (-.30, floor+.56, zn+1.42), PLASTIC, 'shell', .02, mirror=False)
        for i in range(4): yy = floor+.08+i*.115; c.cap([(-.70, yy, zn+.945), (-.32, yy, zn+.945), (-.32, yy+.085, zn+.945), (-.70, yy+.085, zn+.945)], (0, 0, -1), SATIN, 'shell', False); c.cap([(-.42+k*.0, yy+.03, zn+.943) for k in (0,)]+[(-.36, yy+.03, zn+.943), (-.36, yy+.05, zn+.943), (-.42, yy+.05, zn+.943)], (0, 0, -1), Style('#7fd6ff', GLOW, .5, .35), 'shell', False)
CORE = Style('#6d7175', MATTE, .30)
def engine_bay(c, s, part='shell'):
    """What shows when the service flap or the bumper is gone, and from below: radiator, washer bottle, beam, engine."""
    if c.lo: return
    zn, zb = s['zn'], s['zb']; yt = s['sill']-.09
    if TR(c): box(c, 0, .60, .66, yt-.10, zn+.20, zn+.26, CORE, part); box(c, 0, .92, .46, .60, zn+.16, zn+.24, FRAME, part); box(c, 0, .40, .46, .96, zn+.42, zb+.35, IRON, part); c.cap([(0, yt-.02, zn+.10), (.95, yt-.02, zn+.24), (.95, yt-.02, zn+.42), (0, yt-.02, zn+.42)], (0, -1, 0), BLACK, part); return
    box(c, 0, .60, .66, yt-.10, zn+.20, zn+.26, IRON, part); c.cap([(0, .67, zn+.198), (.58, .67, zn+.198), (.58, yt-.11, zn+.198), (0, yt-.11, zn+.198)], (0, 0, -1), CORE, part); [box(c, 0, .575, y-.004, y+.004, zn+.190, zn+.198, ALU, part) for y in np.linspace(.72, yt-.17, 4)]
    box(c, 0, .62, yt-.10, yt-.07, zn+.17, zn+.28, ALU, part); box(c, .64, .80, .74, 1.12, zn+.17, zn+.30, Style('#c9ccc8', MATTE, .4), part); c.tube([(.05, yt-.05, zn+.24), (.30, yt-.04, zn+.24), (.52, yt-.10, zn+.30)], .03, HOSE, part, 7); box(c, 0, .92, .46, .60, zn+.16, zn+.24, FRAME, part)
    box(c, 0, .40, .46, .96, zn+.42, zb+.35, IRON, part); box(c, 0, .28, .40, .50, zn+.55, zn+1.3, IRON, part); c.cap([(0, yt-.02, zn+.10), (.95, yt-.02, zn+.24), (.95, yt-.02, zn+.42), (0, yt-.02, zn+.42)], (0, -1, 0), BLACK, part)

# ====================================================================== wheels: 22.5 inch rims, real lorry tyres
def lathe(c, prof, st, part, at, seg=32, axis='x', out=True, ang=40, mirror=True):
    """Turned part. prof runs from the INSIDE end to the OUTSIDE end along +axis (or any way with out=False); normals point away from the axis on rising profiles."""
    c.turn(prof, seg, st, part, at, axis, ang, mirror, flip=out)
def tyre(c, xc, y, z, r, w, R, part, seg=40, inner=True, grooves=0, outer=True):
    h = w/2; tr = Style('#222223', RUBBER, .2, 0); tw = Style('#28282a', RUBBER, .34, 1.0); O = (0, y, z); L = lambda k: lerp(R, r, k)
    if c.lo: return c.turn([(xc+h, R), (xc+h*.96, r), (xc-h*.96, r)]+([(xc-h, 0)] if inner else []), seg, [tw, tr]+([BLACK] if inner else []), part, O, a0=math.pi/2)
    if TR(c): c.turn([(xc+h*.90, R-.004), (xc+h*1.0, L(.40)), (xc+h*.95, L(.92)), (xc+h*.86, r)] if outer else [(xc+h, L(.6)), (xc+h*.86, r)], seg, tw, part, O, ang=60); c.turn([(xc+h*.86, r), (xc-h*.86, r)], seg, tr, part, O, ang=30); (c.turn([(xc-h*.86, r), (xc-h, R)], max(12, seg*2//3), tw, part, O, ang=60) if inner else None); return
    if outer: c.turn([(xc+h*.80, R-.004), (xc+h*.94, R+.018), (xc+h*1.0, L(.42)), (xc+h*.985, L(.78)), (xc+h*.94, L(.94)), (xc+h*.86, r)], seg, tw, part, O, ang=60)
    else: c.turn([(xc+h, L(.6)), (xc+h*.86, r)], seg, tw, part, O, ang=60)
    g = [(xc+h*.86, r)]
    for k in range(grooves): x = lerp(.62, -.62, k/(grooves-1) if grooves > 1 else .5); g += [(xc+h*(x+.05), r), (xc+h*(x+.03), r-.014), (xc+h*(x-.03), r-.014), (xc+h*(x-.05), r)]
    c.turn(g+[(xc-h*.86, r)], seg, tr, part, O, ang=30)
    if inner: c.turn([(xc-h*.86, r), (xc-h, L(.6)), (xc-h*.9, R)], max(16, seg*2//3), tw, part, O, ang=60)
def holes_disc(c, f, r0, r1, rh, hole, n, st, part, at, deep=.03, wall=None, k=12, slot=1.0):
    """Wheel disc between radius r0 and r1 on the profile x = f(r), with n round hand holes of radius `hole` on the circle rh."""
    k = 8 if TR(c) or part == 'shell' else k; O = F(at); a0 = math.pi/n
    m = k//4; t = np.linspace(-a0, a0, m+1); ring = [(r0, a) for a in t[:-1]]+[(lerp(r0, r1, i/m), a0) for i in range(m)]+[(r1, a) for a in t[::-1][:-1]]+[(lerp(r1, r0, i/m), -a0) for i in range(m)]; ra = F(ring); b = np.stack([ra[:, 0]*np.sin(ra[:, 1]), ra[:, 0]*np.cos(ra[:, 1])-rh], -1); an = np.arctan2(b[:, 0], b[:, 1]); an = an[0]+np.arange(k)*2*math.pi/k*np.sign(np.sin(an[1]-an[0])); hp = np.stack([rh+hole*np.cos(an), hole*slot*np.sin(an)], -1)      # hp: (radial, tangential) of the hole
    H = np.stack([np.hypot(hp[:, 0], hp[:, 1]), np.arctan2(hp[:, 1], hp[:, 0])], -1); d = lambda r: (f(r+1e-3)-f(r-1e-3))/2e-3
    for i in range(n):
        q = 2*a0*i+math.pi/2; pt = lambda p: np.stack([f(p[:, 0]), p[:, 0]*np.sin(p[:, 1]+q), p[:, 0]*np.cos(p[:, 1]+q)], -1)+O; nn = lambda p: unit(np.stack([np.ones(len(p)), -d(p[:, 0])*np.sin(p[:, 1]+q), -d(p[:, 0])*np.cos(p[:, 1]+q)], -1)); c.strip(pt(ra), pt(H), nn(ra), nn(H), st, part, close=True)
        if wall is not None: A = pt(H); cen = F([0, math.sin(q)*rh, math.cos(q)*rh])+O; e = unit((cen-A)*F((0, 1, 1))); c.strip(A, A-F((deep, 0, 0)), e, e, wall, part, close=True)
def nuts(c, n, rb, x, part, at, r=.014, h=.022, st=CHROME, seg=6, a0=.0):
    for i in range(8 if TR(c) else n): a = 2*math.pi*(i+a0)/(8 if TR(c) else n); c.turn([(x-.002, r), (x+h, r*.25)] if TR(c) else [(x-.002, r), (x+h*.85, r*.90), (x+h, 0)], 4 if TR(c) else seg, st, part, F(at)+F((0, rb*math.sin(a), rb*math.cos(a))), flip=True, ang=30)
def _front(c, part, xc, y, z, r, w, R, seg, n, rim, dish, cap, lug=10, wall=True):
    O = (0, y, z); h = w/2; k = R/.300; x0 = xc+h*.38; x1 = xc+h*.70
    if c.lo: c.turn([(xc+h, R), (xc+h*.45, R*.80), (xc+h*.95, 0)], seg, [rim, tint(dish, gloss=.5)], part, O, ang=30, a0=math.pi/2, flip=True); return
    c.turn([(xc+h*.80, R-.004), (xc+h*.875, R-.004), (xc+h*.87, R-.018*k), (xc+h*.62, R-.030*k), (x0-.01, R-.034*k), (x0-.012, .245*k)] if not TR(c) else [(xc+h*.90, R-.004), (xc+h*.86, R-.020*k), (x0-.01, R-.034*k), (x0-.012, .245*k)], seg, [rim, rim, rim, rim, dish] if not TR(c) else [rim, rim, dish], part, O, ang=32, flip=True)
    f = lambda q: np.interp(q, [.0, .165*k, .180*k, .225*k, .250*k, .30*k], [x1, x1, x1-.004, x0+.020, x0, x0-.004]); holes_disc(c, f, .168*k, .252*k, .211*k, .0285*k, n, dish, part, O, .045, BLACK if wall and not TR(c) else None, slot=1.0)
    c.turn([(x1, .172*k), (x1+.001, .110*k), (x1+.012, .105*k), (x1+.075*k, .088*k), (x1+.088*k, .078*k), (x1+.092*k, .040*k), (x1+.092*k, 0)] if not TR(c) else [(x1, .172*k), (x1+.001, .108*k), (x1+.075*k, .088*k), (x1+.092*k, 0)], 12 if TR(c) else max(20, seg//2), [dish, dish, cap, cap, cap, cap] if not TR(c) else [dish, cap, cap], part, O, ang=32, flip=True); nuts(c, lug, .1385*k, x1, part, O, .0145*k, .030*k)
    c.turn([(xc+h*.10, .262*k), (xc+h*.10, 0)], 10 if TR(c) else 20, BLACK, part, O, flip=True)
def _rear(c, part, xc, y, z, r, w, R, seg, n, rim, dish, cap, lug=10):
    O = (0, y, z); h = w/2; k = R/.300; x0 = xc-h*.30; x1 = xc-h*.62
    if c.lo: c.turn([(xc+h, R), (xc-h*.4, R*.72), (xc+h*.1, 0)], seg, [rim, tint(dish, gloss=.5)], part, O, ang=30, a0=math.pi/2, flip=True); return
    c.turn([(xc+h*.80, R-.004), (xc+h*.875, R-.004), (xc+h*.87, R-.018*k), (xc+h*.55, R-.032*k), (x0-.01, R-.040*k)] if not TR(c) else [(xc+h*.90, R-.004), (xc+h*.86, R-.020*k), (x0-.01, R-.040*k)], seg, rim, part, O, ang=32, flip=True)
    f = lambda q: np.interp(q, [.0, .165*k, .180*k, .225*k, .245*k, .30*k], [x1, x1, x1+.004, x0-.012, x0, x0+.002]); holes_disc(c, f, .168*k, .262*k, .211*k, .0285*k, n, dish, part, O, .03, None); c.turn([(x0-.05, .27*k), (x0-.05, .14*k)], 10 if TR(c) else 14, BLACK, part, O, flip=True)
    c.turn([(x1, .172*k), (x1+.001, .118*k), (x1+.055, .112*k), (xc+h*.10, .095*k), (xc+h*.18, .092*k), (xc+h*.18, .080*k), (xc+h*.34, .062*k), (xc+h*.38, .050*k), (xc+h*.38, 0)] if not TR(c) else [(x1, .172*k), (x1+.001, .118*k), (xc+h*.10, .092*k), (xc+h*.36, .058*k), (xc+h*.38, 0)], 12 if TR(c) else max(20, seg//2), [dish, dish, cap, cap, cap, cap, cap, cap] if not TR(c) else [dish, cap, cap, cap], part, O, ang=32, flip=True); nuts(c, lug, .1385*k, x1, part, O, .0145*k, .030*k)
    c.turn([(x1-.05, .27*k), (x1-.05, 0)], 10 if TR(c) else 20, BLACK, part, O, flip=True)
def _drum(c, x, y, z, w, R): c.turn([(x-w*.55, 0), (x-w*.55, .205), (x-w*.30, .215), (x-w*.30, R*.95)], 10 if TR(c) else 18, IRON, 'shell', (0, y, z), flip=True)      # brake drum and the dark back of the wheel
def steer(c, R=.300, w=.305, seg=44, n=10, rim=CHROME, dish=None, cap=CHROME, grooves=0):
    """Front pair: single tyres, disc bulging out, hub cap standing proud."""
    y, z, x = c.r, c.zF, c.tx; seg = seg if c.hi else c.k.get('ls', 8); tyre(c, x, y, z, c.r, w, R, 'wheelFR', seg, c.hi, grooves); _front(c, 'wheelFR', x, y, z, c.r, w, R, seg, n, rim, dish or rim, cap); c.piv['wheelFR'] = [x, y, z]; c.piv['wheelFL'] = [-x, y, z]
    if c.hi: c.tube([(0, y-.08, z), (.62, y-.08, z), (.80, y, z), (x-.05, y, z)], .055, FRAME, 'shell', 8); _drum(c, x, y, z, w, R)
def duals(c, R=.300, w=.262, gap=.060, seg=40, n=10, rim=CHROME, dish=None, cap=CHROME, grooves=0, xo=None, z=None, y=None, part='wheelRR', single=False):
    """Twin tyres; the outer face stays at half the track plus .21 as before, the inner tyre sits beside it."""
    y = c.r2 if y is None else y; z = c.zR if z is None else z; x = (c.tx+.212 if xo is None else xo)-w/2; seg = seg if c.hi else c.k.get('ls', 8)
    tyre(c, x, y, z, c.r2, w, R, part, seg, c.hi, grooves); _rear(c, part, x, y, z, c.r2, w, R, seg, n, rim, dish or rim, cap); xi = x-w-gap
    if c.hi: tyre(c, xi, y, z, c.r2, w, R, part, seg//2, True, outer=False); c.turn([(xi+w*.4, R), (xi-w*.3, R*.9)], 10 if TR(c) else 20, IRON, part, (0, y, z), flip=True); c.turn([(xi-w*.35, R*.86), (xi-w*.35, 0)], 8 if TR(c) else 16, BLACK, part, (0, y, z), flip=True)
    else: c.turn([(xi+w*.46, c.r2), (xi-w*.46, c.r2)], seg, Style('#222223', RUBBER, .2, 0), part, (0, y, z), a0=math.pi/2)
    if part == 'wheelRR': c.piv['wheelRR'] = [c.tx, y, z]; c.piv['wheelRL'] = [-c.tx, y, z]
    if c.hi: c.tube([(0, y, z), (x-w*.5, y, z)], .085, FRAME, 'shell', 10); c.turn([(-.19, .10), (-.13, .19), (.05, .20), (.12, .12), (.12, .0)], 8 if TR(c) else 14, IRON, 'shell', (0, y, z), flip=True, mirror=False)
def tag(c, z, y=None, R=.300, w=.305, seg=36, n=10, rim=CHROME, dish=None, cap=CHROME, lift=.075, xo=None):
    """Third axle with single tyres, lifted off the road: it belongs to the body and does not turn."""
    r = c.r2; y = r+lift if y is None else y; x = (c.tx+.212 if xo is None else xo)-w/2; seg = seg if c.hi else c.k.get('ls', 8); tyre(c, x, y, z, r, w, R, 'shell', seg, c.hi); _front(c, 'shell', x, y, z, r, w, R, seg, n, rim, dish or rim, cap, wall=False)
    if c.hi: c.tube([(0, y, z), (x-w*.4, y, z)], .070, FRAME, 'shell', 8); _drum(c, x, y, z, w, R)

# ====================================================================== the tank
class Tank(Surf):
    """Lying tank with a rounded (super-elliptic) cross-section and dished ends. Chart (u, v): u = metres round it, 0 on top, + over the right side to +-U underneath; v = metres along it from the front pole (0) to the rear pole (V)."""
    def __init__(s, z0, z1, cy, rx, ry, n=2.3, dish=.24, knuckle=.10, back=None):
        s.cy, s.rx, s.ry = cy, rx, ry; t = np.linspace(-math.pi, math.pi, 4001); ex = lambda v: np.sign(v)*np.abs(v)**(2/n); p = np.stack([ex(np.sin(t))*rx, ex(np.cos(t))*ry], -1); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; d -= d[2000]; s.U = d[-1]; s._c = CubicSpline(np.linspace(-s.U, s.U, 801), np.stack([np.interp(np.linspace(-s.U, s.U, 801), d, p[:, k]) for k in (0, 1)], -1))
        R = (rx+ry)/2; e = lambda g, z, q: [(z, 0), (z, .30*R), (z+g*q*.16, .62*R), (z+g*q*.42, .88*R), (z+g*(q*.62+knuckle*.3), R*.995), (z+g*(q+knuckle), R), (z+g*(q+knuckle*3), R)]; m = np.concatenate([bend(e(1, z0, dish), 300), bend(e(-1, z1, back or dish), 300)[::-1]]); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(m, axis=0), axis=1))]; k = np.r_[True, np.diff(l) > 1e-6]; l, m = l[k], m[k]; s.V = l[-1]; s.R = R; q = np.linspace(0, s.V, 1200); s._z = CubicSpline(q, np.interp(q, l, m[:, 0])); s._r = CubicSpline(q, np.interp(q, l, m[:, 1]/R)); s._l, s._m = l, m
    def P(s, u, v): u, v = np.broadcast_arrays(F(u), F(v)); q = s._c(np.clip(np.mod(u+s.U, 2*s.U)-s.U, -s.U, s.U)); r = np.clip(s._r(np.clip(v, 0, s.V)), 0, 1)[..., None]; return np.concatenate([q[..., :1]*r, s.cy+q[..., 1:]*r, s._z(np.clip(v, 0, s.V))[..., None]], -1)
    def N(s, u, v):
        n = super().N(u, np.clip(v, .012, s.V-.012)); u, v = np.broadcast_arrays(F(u), F(v)); n = np.where((v < .012)[..., None], F((0, 0, -1.)), n); return np.where((v > s.V-.012)[..., None], F((0, 0, 1.)), n)
    def vz(s, z, rear=True):
        """v of the cylinder at this z."""
        return float(np.interp(z, s._z(np.linspace(s.V*.05, s.V*.95, 800)), np.linspace(s.V*.05, s.V*.95, 800)))
    def uy(s, y): u = np.linspace(0, s.U, 800); return float(np.interp(-y, -(s.cy+s._c(u)[:, 1]), u))
    def ux(s, x): u = np.linspace(0, s.U*.5, 800); return float(np.interp(x, s._c(u)[:, 0], u))
    def rv(s, r):
        """v on the rear dish where the shape has shrunk to share r."""
        v = np.linspace(s.V*.6, s.V, 800); return float(np.interp(-r, -s._r(v), v))
def mesh(c, S, us, vs, st, part='shell', mirror=True, off=0.0):
    """Structured sheet over a chart, with the exact normals of the surface."""
    a, b = np.meshgrid(F(us), F(vs), indexing='ij'); P, N = S.P(a, b), S.N(a, b); P = P+N*off
    for i in range(len(a)-1):      # the shorter diagonal, or a twisted sheet gets a saw-tooth edge
        d = np.linalg.norm(P[i][:-1]-P[i+1][1:], axis=1).sum() <= np.linalg.norm(P[i][1:]-P[i+1][:-1], axis=1).sum(); j, k = (i, i+1) if d else (i+1, i); c.strip(P[j], P[k], N[j], N[k], st if not isinstance(st, list) else st[i], part, mirror)
def ring(c, S, v, w, st, part='shell', h=.008, n=24, u0=0.0, u1=None, mirror=True, lip=True):
    """Raised band round the tank at v."""
    us = np.linspace(u0, S.U if u1 is None else u1, n+1); P0, N = S.P(us, v-w/2), S.N(us, v); P1 = S.P(us, v+w/2); c.strip(P0+N*h, P1+N*h, N, N, st, part, mirror)
    if lip and c.hi and not TR(c): a = np.tile(F((0, 0, -1)), (n+1, 1)); c.strip(P0-N*.002, P0+N*h, a, a, st, part, mirror); c.strip(P1-N*.002, P1+N*h, -a, -a, st, part, mirror)
def tank(c, S, st, nu=24, hv=.16, bands=(), bandst=BRUSH, bw=.055, bh=.008, seams=(), part='shell'):
    """The whole tank: even mesh, bands at the given z, fine weld seams at `seams`."""
    e = min(.62, S.V*.2); body = np.linspace(e, S.V-e, max(3, round((S.V-2*e)/hv))+1); e = 1.18 if c.lo else e; body = body if c.hi else np.linspace(e, S.V-e, 2); end = np.r_[0, .20, .36, .46, .535]*(e/.62) if c.hi else np.r_[.35, .82]; vs = np.r_[end, body, (S.V-end)[::-1]]
    if c.lo: [c.cap(np.concatenate([S.P(np.linspace(0, S.U, nu+1), 0*np.linspace(0, 1, nu+1)+v), ]), (0, 0, d), st, part) for v, d in ((.35, -1), (S.V-.35, 1))]
    us = np.linspace(0, S.U, nu+1); mesh(c, S, us, vs, st, part)
    for z in bands: ring(c, S, S.vz(z), bw, bandst, part, bh if c.hi else .004, nu)
    if c.hi:
        for z in seams: ring(c, S, S.vz(z), .012, bandst, part, .0015, nu, lip=False)
def coaming(c, S, x, z0, z1, h, st=INOX, part='shell', walk=True, n=10, grate=GALV):
    """Upstands on both sides of the lids, with a grating between them to walk on."""
    top = lambda q: float(S.P(S.ux(q), S.vz(0))[1]); y0 = top(x)-.03; y1 = S.cy+S.ry+h
    if c.lo: c.cap([(x, y0, z0), (x, y0, z1), (x, y1, z1), (x, y1, z0)], (1, 0, 0), st, part); c.cap([(0, y1-.03, z0), (x, y1-.03, z0), (x, y1-.03, z1), (0, y1-.03, z1)], (0, 1, 0), SATIN, part); c.cap([(0, y0, z1), (x, y0, z1), (x, y1, z1), (0, y1, z1)], (0, 0, 1), st, part); return
    zz = np.linspace(z0, z1, n+1); pr = [(x+.035, y0), (x+.018, y0+.02), (x+.012, y1-.012), (x+.030, y1), (x-.012, y1), (x-.010, y0)]; c.grid(F([[(a, b, z) for a, b in pr] for z in zz]), st, part, 30); c.cap([(a, b, z0) for a, b in pr], (0, 0, -1), st, part); c.cap([(a, b, z1) for a, b in pr], (0, 0, 1), st, part)
    for z in (z0, z1): box(c, 0, x, S.cy+S.ry-.02, y1-.012, z-.008, z+.008, st, part)
    if walk and TR(c): yg = S.cy+S.ry+.03; c.cap([(0, yg, z0), (x, yg, z0), (x, yg, z1), (0, yg, z1)], (0, 1, 0), grate, part)
    elif walk:
        yg = S.cy+S.ry+.045; c.cap([(0, yg-.02, z0), (x, yg-.02, z0), (x, yg-.02, z1), (0, yg-.02, z1)], (0, 1, 0), BLACK, part)
        for a in np.linspace(.06, x-.03, 4): box(c, a-.006, a+.006, yg-.02, yg, z0+.02, z1-.02, grate, part)
        for z in np.arange(z0+.20, z1, .45): box(c, 0, x-.02, yg-.018, yg-.004, z-.005, z+.005, grate, part)
def manlid(c, y, z, r=.25, st=INOX, part='shell', clamps=6, neck=.10, x=0.0, cap=None, seg=24):
    """Round lid with its neck and clamps."""
    cap = cap or st
    if c.lo: c.turn([(y-.02, r), (y+neck+.04, r*.92), (y+neck+.05, 0)], 7, [st, cap], part, (x, 0, z), 'y', mirror=False, flip=True, ang=35); return
    if (TR(c) or not clamps) and c.hi: c.turn([(y-.02, r*.95), (y+neck, r), (y+neck+.03, r*.80), (y+neck+.05, 0)], seg, [st, cap, cap], part, (x, 0, z), 'y', mirror=False, flip=True, ang=35); return
    c.turn([(y-.02, r*.90), (y+neck, r*.90), (y+neck, r), (y+neck+.018, r), (y+neck+.040, r*.72), (y+neck+.055, r*.30), (y+neck+.055, 0)], seg if c.hi else 8, [GALV, st, st, cap, cap, cap], part, (x, 0, z), 'y', mirror=False, flip=True, ang=35)
    if c.hi:
        for i in range(clamps): a = 2*math.pi*(i+.5)/clamps; e = F((math.sin(a), 0, math.cos(a))); p = F((x, y+neck, z))+e*r; c.tube([p-e*.04+F((0, .045, 0)), p+e*.012+F((0, .030, 0)), p+e*.014-F((0, .02, 0))], .010, GALV, part, 4, mirror=False)
def pipe(c, pts, r, st, part='shell', seg=10, n=8, bendr=.09, mirror=False, flange=(), caps=False):
    """Steel pipe with smooth elbows; flange: positions (point, axis) of bolted flanges."""
    P = F(pts)
    if len(P) > 2 and bendr and c.hi:
        o = [P[:1]]
        for i in range(1, len(P)-1): a, b = P[i-1]-P[i], P[i+1]-P[i]; la, lb = np.linalg.norm(a), np.linalg.norm(b); d = min(bendr, .48*la, .48*lb); A, B = P[i]+a/la*d, P[i]+b/lb*d; t = np.linspace(0, 1, 3 if TR(c) else 5)[:, None]; w = .72; o.append(((1-t)**2*A+2*w*t*(1-t)*P[i]+t*t*B)/((1-t)**2+2*w*t*(1-t)+t*t))
        P = np.concatenate(o+[P[-1:]])
    if c.lo: return
    c.tube(P, r, st, part, seg, mirror=mirror, caps=caps)
    for p, ax in flange if c.hi else (): i = 'xyz'.index(ax); q = F(p); lathe(c, [(q[i]-.012, 0), (q[i]-.012, r*1.65), (q[i]+.012, r*1.65), (q[i]+.012, 0)], GALV, part, q*(np.arange(3) != i), 14, ax, True, 30, mirror)

# ====================================================================== frame and iron
def rails(c, z0, z1, y0=.62, y1=.88, x=.42, cross=(), st=FRAME, bolts=False):
    """Two C-section rails with cross members."""
    if c.lo: box(c, x-.04, x+.04, y0, y1, z0, z1, st); return
    pr = [(x+.045, y0), (x+.045, y1), (x-.035, y1), (x-.035, y1-.012), (x+.030, y1-.012), (x+.030, y0+.012), (x-.035, y0+.012), (x-.035, y0)]; c.grid(F([[(a, b, z) for a, b in pr] for z in (z0, z1)]), st, 'shell', 20, wv=True); c.cap([(x-.035, y0, z1), (x+.045, y0, z1), (x+.045, y1, z1), (x-.035, y1, z1)], (0, 0, 1), st, 'shell')
    for z in cross: box(c, 0, x-.02, y0+.04, y1-.03, z-.05, z+.05, st)
    for z in np.arange(z0+.25, z1-.1, 1.1) if bolts else (): c.turn([(x+.045, .012), (x+.058, .010), (x+.058, 0)], 5, GALV, 'shell', (0, y1-.05, z), flip=True); c.turn([(x+.045, .012), (x+.058, .010), (x+.058, 0)], 5, GALV, 'shell', (0, y0+.05, z), flip=True)
def running_gear(c, z, y=.54, bags=True, prop=None):
    """Springs and dampers at a rear axle; prop: z where the drive shaft comes from."""
    if c.lo: return
    c.sweep(bend([(.55, y+.02, z-.62), (.55, y+.10, z-.3), (.55, y+.10, z+.3), (.55, y+.04, z+.58)], 7), (1, 0, 0), [(-.045, 0), (.045, 0), (.045, .055), (-.045, .055)], FRAME, 'shell')
    if bags and not TR(c): lathe(c, [(y+.10, .10), (y+.14, .125), (y+.20, .115), (y+.24, .125), (y+.30, .10)], HOSE, 'shell', (.55, 0, z+.42), 14, 'y', True, 60)
    c.tube([(.50, y-.02, z+.18), (.46, y+.36, z+.34)], .032, FRAME, 'shell', 7)
    if prop is not None: c.tube([(0, y+.06, prop), (0, y+.02, z-.20)], .055, IRON, 'shell', 9, mirror=False)
def airtank(c, x, y, z0, z1, r=.115, st=SATIN, mirror=True, straps=True):
    """Air tank lying along the frame, with domed ends and two straps."""
    d = r*.42
    if c.lo: return
    if TR(c): lathe(c, [(z0, 0), (z0+d*.4, r*.75), (z0+d, r), (z1-d, r), (z1-d*.4, r*.75), (z1, 0)], st, 'shell', (x, y, 0), 9, 'z', True, 70, mirror); return
    p = [(z0, 0), (z0+d*.18, r*.55), (z0+d*.55, r*.88), (z0+d, r), (z1-d, r), (z1-d*.55, r*.88), (z1-d*.18, r*.55), (z1, 0)] if c.hi else [(z0, 0), (z0+d*.4, r), (z1-d*.4, r), (z1, 0)]; lathe(c, p, st, 'shell', (x, y, 0), 16 if c.hi else 6, 'z', True, 60, mirror)
    if straps and c.hi:
        for z in (lerp(z0, z1, .25), lerp(z0, z1, .75)): lathe(c, [(z-.018, r), (z-.018, r+.005), (z+.018, r+.005), (z+.018, r)], GALV, 'shell', (x, y, 0), 16, 'z', True, 30, mirror)
def fueltank(c, x0, x1, y0, y1, z0, z1, st=BRUSH, r=.09, mirror=True, cap=Style('#2b5fb8', MATTE, .5), steps_=True, side=1):
    """Big aluminium tank between the axles: rounded section, two straps, filler, steps."""
    n = (2 if TR(c) else 4) if c.hi else 1; O = rrect(x1-x0, y1-y0, r, n)+F([(x0+x1)/2, (y0+y1)/2]); zz = [z0, z0+.02, z1-.02, z1] if c.hi else [z0, z1]; k = [.94, 1, 1, .94] if c.hi else [1, 1]; m = O.mean(0); G = np.stack([np.stack([(m+(O-m)*b)[:, 0], (m+(O-m)*b)[:, 1], 0*O[:, 0]+z], -1) for z, b in zip(zz, k)]); G = G*F((side, 1, 1)); c.grid(G, st, 'shell', 50, wv=True, mirror=mirror); c.cap(G[0], (0, 0, -1), st, 'shell', mirror); c.cap(G[-1], (0, 0, 1), st, 'shell', mirror)
    if not c.hi: return
    for z in (lerp(z0, z1, .22), lerp(z0, z1, .78)) if not TR(c) else (): c.grid(np.stack([np.stack([(m+(O-m)*(1+.014))[:, 0]*side, (m+(O-m)*(1+.014))[:, 1], 0*O[:, 0]+z+e], -1) for e in (-.028, .028)]), GALV, 'shell', 50, wv=True, mirror=mirror)
    lathe(c, [(y1-.02, .05), (y1+.045, .05), (y1+.055, .04), (y1+.055, 0)], cap, 'shell', (lerp(x0, x1, .62)*side, 0, lerp(z0, z1, .12)), 7 if TR(c) else 12, 'y', True, 30, mirror)
def guard(c, x, ys, z0, z1, st=BRUSH, posts=3, h=.10, t=.030, r=.012, ends=True):
    """Side guard: aluminium rails on posts."""
    for y in ys if c.hi else ys[-1:]:
        if c.lo: quad(c, [(x, min(ys)-h/2, z0), (x, min(ys)-h/2, z1), (x, y+h/2, z1), (x, y+h/2, z0)], (1, 0, 0), st); continue
        pr = [(x-t, y-h/2), (x-r, y-h/2), (x, y-h/2+r), (x, y-h*.10), (x-.006, y-h*.05), (x-.006, y+h*.05), (x, y+h*.10), (x, y+h/2-r), (x-r, y+h/2), (x-t, y+h/2)]; pr = [pr[i] for i in (0, 2, 3, 4, 5, 6, 7, 9)] if TR(c) else pr; c.grid(F([[(a, b, z) for a, b in pr] for z in np.linspace(z0, z1, 3 if TR(c) else 5)]), st, 'shell', 50, wv=True); c.cap([(a, b, z0) for a, b in pr], (0, 0, -1), PLASTIC, 'shell'); c.cap([(a, b, z1) for a, b in pr], (0, 0, 1), PLASTIC, 'shell')
    if c.hi:
        for z in np.linspace(z0+.15, z1-.15, posts): box(c, x-t-.05, x-t, min(ys)-h*.4, .80, z-.025, z+.025, FRAME); box(c, .44, x-t, .74, .80, z-.025, z+.025, FRAME)
def fender(c, z, y, r, x0, x1, a0=12, a1=168, st=SATIN, t=.018, lip=.03, n=11, flap=True, part='shell', flat=0.0):
    """Mudguard over a wheel, open below, with a rolled edge and a rubber flap behind it."""
    a = np.radians(np.linspace(a0, a1, (9 if TR(c) else n) if c.hi else 4)); fk = 1 if c.hi else 1.07; p = lambda R, x: np.stack([0*a+x, y+R*fk*np.sin(a), z+R*fk*np.cos(a)], -1); G = np.stack([p(r-lip, x1), p(r-.004, x1), p(r, x1-.008), p(r, x0), p(r-t, x0)] if c.hi else [p(r, x1), p(r, x0)], 1); c.grid(G, st, part, 40, look=lambda q: q*[0, 1, 1]-F((-.6, y, z))*[1, 1, 1])
    if c.hi: c.grid(np.stack([p(r-t, x1-.01), p(r-t, x0)], 1), UND, part, look=lambda q: F((0, y, z))-q*[0, 1, 1])
    if flap: mudflap(c, x0, x1, .16, y+r*math.sin(math.radians(a0))+.02, z+r*math.cos(math.radians(a0))-.006)
def mudflap(c, x0, x1, y0, y1, z, st=None, stripe=None):
    if c.lo: return
    st = st or Style('#101012', MATTE, .22); box(c, x0+.01, x1-.01, y0, y1, z, z+.012, st)
    if c.hi: box(c, x0, x1, y1-.03, y1, z-.004, z+.018, GALV); quad(c, [(x0+.03, y0+.05, z+.0135), (x1-.03, y0+.05, z+.0135), (x1-.03, y0+.065, z+.0135), (x0+.03, y0+.065, z+.0135)], (0, 0, 1), stripe or WHITER)
def underrun(c, z, y, w, h=.12, d=.09, st=SATIN, part='bumperR', tape=True, arms=.48, up=.30):
    """Rear under-run bar: rounded beam on two brackets, with red and white reflecting tape."""
    if c.lo: c.box((-w, y-h/2, z-d), (w, y+h/2, z), st, part, 0, mirror=False); return
    c.box((-w, y-h/2, z-d), (w, y+h/2, z), st, part, .018, mirror=False)
    if tape:
        n = 7; e = (w-.03)/n
        for i in range(n): quad(c, [(.015+i*e, y-.026, z+.0012), (.015+(i+1)*e, y-.026, z+.0012), (.015+(i+1)*e, y+.026, z+.0012), (.015+i*e, y+.026, z+.0012)], (0, 0, 1), REDR if i % 2 else WHITER, part)
    c.box((arms-.035, y, z-d-.03), (arms+.035, y+up, z-d+.03), FRAME, part, 0)
def rearlamp(c, x, y, z, w, h, elems, part='lights', st=GLOSSB, r=.02, lens=True, deep=.05):
    """Rear lamp cluster: black housing with light elements. elems: (style, x0, x1, y0, y1) in shares of the housing; coordinates run outwards."""
    if c.lo: [quad(c, [(x+i*w/2*k, y+j*h/2*k, z+(1-k)*.05) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], (0, 0, 1), s, part) for s, k in ((st, 1), (REDL, .8))]; return
    O = rrect(w, h, r, 3)+F([x, y]); R_ = lambda k, zz: np.stack([x+(O[:, 0]-x)*k, y+(O[:, 1]-y)*(1-(1-k)*w/h), 0*O[:, 0]+zz], -1); c.grid(np.stack([R_(1, z-deep), R_(1, z-.006), R_(.985, z), R_(.955, z), R_(.95, z-.012)]), st, part, 30, wv=True); q = R_(.95, z-.012); c.cap(q, (0, 0, 1), BLACK, part)
    for s, a, b, e, f in elems: c.box((x-w/2+w*a, y-h/2+h*e, z-.013), (x-w/2+w*b, y-h/2+h*f, z-.004), s, part, 0)
    if lens: c.cap(R_(.95, z-.001), (0, 0, 1), LENSS, part)
def marker(c, p, n=(1, 0, 0), st=AMB, w=.085, h=.028, part='lights', body=True):
    """Small LED marker lamp in a black foot. p on the surface, n outwards (x or z axis)."""
    p, n = F(p), F(n); a = F((0, 0, 1)) if abs(n[0]) > .5 else F((1, 0, 0)); u = F((0, 1, 0)); q = lambda k, d: [p+a*w*.5*k*i+u*h*.5*k*j+n*d for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    if c.hi and body: A, B = F(q(1.35, -.004)), F(q(1.25, .008)); c.grid(np.stack([A, B]), PLASTIC, part, 20, wv=True); c.cap(B, n, PLASTIC, part)
    A, B = F(q(1, .006)), F(q(.86, .016)); (c.grid(np.stack([A, B]), st, part, 20, wv=True) if c.hi else None); c.cap(B, n, st, part)
def ladder(c, x, w, y0, y1, z, rungs=7, st=INOX, top=None, r=.016, part='shell', stand=.10, lean=0.0, S=None):
    """Ladder on a rear wall; top: extra points (dy, dz) by which the stiles run on over the top."""
    for e in (-1, 1): p = [(x+e*w/2, y0, z), (x+e*w/2, y1, z+lean)]+[(x+e*w/2, y1+a, z+lean+b) for a, b in top or ()]; p = p+([(x+e*w/2, float(S.P(S.ux(abs(x+e*w/2)), S.vz(1))[1])-.01, p[-1][2]-.03)] if S is not None else []); pipe(c, p, r, st, part, 4 if TR(c) else 6, bendr=.10)
    if c.hi:
        for i in range(rungs): y = lerp(y0+.08, y1-.05, i/(rungs-1)); zz = z+lean*(y-y0)/(y1-y0); c.box((x-w/2, y-.012, zz-.022), (x+w/2, y+.012, zz+.018), GALV, part, 0, mirror=False)
def diamond(c, P, X, U, size, st=Style('#c3170f', MATTE, .62), part='shell', mirror=True, sign='flame'):
    """Warning placard: a diamond plate with a white line and a flame. P middle, X right, U up on the plate."""
    P, X, U = F(P), unit(X), unit(U); n = unit(np.cross(X, U)); h = size/2; q = lambda k, d: [P+n*d+X*h*k, P+n*d+U*h*k, P+n*d-X*h*k, P+n*d-U*h*k]; W = Style('#e9e7e2', MATTE, .6)
    A = F(q(1, 0)); B = F(q(1, .006)); (c.grid(np.stack([A, B]), GALV, part, 20, wv=True, mirror=mirror) if c.hi else None); c.cap(B, n, W, part, mirror); c.cap(q(.93, .0068), n, st, part, mirror)
    if c.hi: ln = F(q(.86, .0075)); li = F(q(.83, .0075)); c.strip(ln, li, np.tile(n, (4, 1)), np.tile(n, (4, 1)), W, part, mirror, True)
    if sign == 'flame':
        f = lambda pts: [P+n*.0085+X*h*a+U*h*b for a, b in pts]; T = [[(-.20, -.02), (-.10, -.16), (.10, -.16), (.20, -.02), (.02, .10)], [(-.20, -.02), (.02, .10), (-.12, .30), (-.22, .12)], [(.20, -.02), (.24, .16), (.12, .22), (.02, .10)], [(.02, .10), (.12, .22), (.02, .50), (-.12, .30)], [(-.24, -.24), (.24, -.24), (.24, -.29), (-.24, -.29)]] if c.hi else [[(-.2, -.2), (.2, -.2), (.05, .45)]]
        for t in T: c.cap(f(t), n, W, part, mirror)
def adr(c, x, y, z, face=1, w=.36, h=.27, part='shell', code=('33', '1203')):
    """Orange plate with two rows of figures, as every tanker carries one in front and one behind."""
    if c.lo: quad(c, [(x-w/2, y-h/2, z), (x+w/2, y-h/2, z), (x+w/2, y+h/2, z), (x-w/2, y+h/2, z)], (0, 0, face), ORANGE, part, False); return
    K = Style('#15120e', MATTE, .5); e = .004*face; c.box((x-w/2, y-h/2, min(z, z-e*2)), (x+w/2, y+h/2, max(z, z-e*2)), K, part, 0, False); q = lambda a, b, d: [(x+i*a, y+j*b, z+e*d) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; c.cap(q(w/2-.010, h/2-.010, .3), (0, 0, face), ORANGE, part, False); c.cap([(x+i*(w/2-.010), y+j*.005, z+e*.5) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], (0, 0, face), K, part, False)
    for s, yy in zip(code, (y+h*.25, y-h*.25)): letters(c, s, x, yy, z+e*.6, w*.80*(len(s)/4 if len(s) < 4 else 1), h*.34, face, K, part)
def letters(c, text, x, y, z, w, h, face, st, part='shell', bold=.20):
    """Block letters on a wall that faces +z or -z (face), like those of plate()."""
    n = len(text); cw = w/n; gw = cw*.66; t = gw*bold
    for i, ch in enumerate(text):
        x0 = -w/2+cw*i+(cw-gw)/2; f = lambda p: (x+(x0+p[0])*face, y-h/2+p[1], z)
        for run in GLYPH.get(ch, '').split():
            q = [F((int(s[0])*(gw-t)/2+t/2, int(s[1])*(h-t)/4+t/2)) for s in run.split('-')]
            for a, b in zip(q, q[1:]): d = unit(b-a)*t/2; m = F((-d[1], d[0])); c.cap([f(p) for p in (a-d-m, b+d-m, b+d+m, a-d+m)], (0, 0, face), st, part, False)
def coupling(c, x, y, z, r=.055, st=INOX, part='shell', cap=Style('#a31712', MATTE, .5), axis='x', mirror=False, side=1):
    """Dry-break coupling of a fuel lorry: flange, body, coloured cap with a lever."""
    s = side; seg = (10 if TR(c) else 12) if c.hi else 6; O = (0, y, z) if axis == 'x' else (x, y, 0); a = x if axis == 'x' else z
    lathe(c, [(a-.07, r*1.5), (a-.045, r*1.5), (a-.045, r*1.15), (a, r*1.15), (a, r*1.28), (a+.028, r*1.28), (a+.034, 0)] if not TR(c) else [(a-.045, r*1.5), (a-.045, r*1.15), (a, r*1.2), (a+.028, r*1.25), (a+.034, 0)], [GALV, GALV, st, cap, cap, cap] if not TR(c) else [GALV, st, cap, cap], part, O, seg, axis, True, 30, mirror)

FONT = '/usr/share/fonts/opentype/inter/InterDisplay-%s.otf'
def glyphs(text, size, face='ExtraBold', res=2, shear=0.0, space=1.0, cuts=0):
    """Outline letters as flat triangles: points (n, 2) round their middle, triangles, width."""
    import bpy; cu = bpy.data.curves.new('t', 'FONT'); cu.body = text; cu.size = size; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.resolution_u = res; cu.shear = shear; cu.space_character = space; p = FONT % face
    if os.path.exists(p): cu.font = bpy.data.fonts.load(p, check_existing=True)
    ob = bpy.data.objects.new('t', cu); me = ob.to_mesh()
    if cuts:
        bm = bmesh.new(); bm.from_mesh(me); y = [v.co.y for v in bm.verts]
        for i in range(1, cuts+1): bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=(0, lerp(min(y), max(y), i/(cuts+1)), 0), plane_no=(0, 1, 0))
        ob.to_mesh_clear(); m2 = bpy.data.meshes.new('t2'); bm.to_mesh(m2); bm.free(); me = m2
    me.calc_loop_triangles(); P = F([v.co[:2] for v in me.vertices]); T = np.array([list(q.vertices) for q in me.loop_triangles]); (bpy.data.meshes.remove(me) if cuts else ob.to_mesh_clear()); bpy.data.objects.remove(ob); return P, T, np.ptp(P[:, 0])
def tank_text(c, S, text, size, y, z, st, part='shell', lift=.003, **k):
    """Lettering on both flanks of a tank, readable from both sides, bent with the metal."""
    if c.lo: return
    P, T, w = glyphs(text, size, **k); u0 = S.uy(y); v0 = S.vz(z)
    for s in (1, -1): u = s*(u0-P[:, 1]); v = v0-s*P[:, 0]; Q, N = S.P(u, v), S.N(u, v); c.tri((Q+N*lift)[T], N[T], st, part, False)
def wall_text(c, text, size, at, X, U, st, part='shell', mirror=False, **k):
    """Lettering on a flat wall: X reading direction, U up."""
    if c.lo: return
    P, T, w = glyphs(text, size, **k); X, U = unit(X), unit(U); n = unit(np.cross(X, U)); Q = F(at)+P[:, :1]*X+P[:, 1:]*U; c.tri(Q[T], np.broadcast_to(n, (len(T), 3, 3)), st, part, mirror)
def stripe(c, S, y0, y1, z0, z1, st, part='shell', n=16, lift=.002, tip=0.0):
    """Vinyl stripe along the flank of a tank between two heights; tip: how far its rear end leans."""
    a, b = S.uy(y1), S.uy(y0); v = np.linspace(S.vz(z0), S.vz(z1), n+1 if c.hi else 2); k = (v-v[0])/(v[-1]-v[0]); A, NA = S.P(0*v+a, v), S.N(0*v+a, v); w = v+0; w[-1] -= tip; B, NB = S.P(0*v+b, w), S.N(0*v+b, w); c.strip(A+NA*lift, B+NB*lift, NA, NB, st, part)
def no_smoking(c, P, X, U, r, part='shell', st=Style('#c3170f', MATTE, .62)):
    """Round sign: a cigarette behind a red ring and bar."""
    P, X, U = F(P), unit(X), unit(U); n = unit(np.cross(X, U)); W = Style('#e9e7e2', MATTE, .6); K = Style('#121214', MATTE, .5); m = 22; a = np.linspace(0, 2*math.pi, m, endpoint=False); C = lambda q, d: P+n*d+(X[None]*np.cos(a)[:, None]+U[None]*np.sin(a)[:, None])*q; NN = np.tile(n, (m, 1)); c.cap(C(r, .006), n, W, part, False)
    c.strip(C(r, -.004), C(r, .006), unit(C(1, 0)-P), unit(C(1, 0)-P), GALV, part, False, True); c.strip(C(r*.96, .0075), C(r*.80, .0075), NN, NN, st, part, False, True); q = lambda x0, x1, y0, y1, d: [P+n*d+X*x*r+U*y*r for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    c.cap(q(-.55, .28, -.10, .04, .0075), n, K, part, False); c.cap(q(.32, .52, -.10, .04, .0075), n, st, part, False); c.cap(q(.40, .45, .10, .34, .0075), n, K, part, False); e = unit(X-U); g = unit(X+U); c.cap([P+n*.009+e*i*r*.84+g*j*r*.075 for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], n, st, part, False)
def stack(c, x, z, y0, y1, r=.062, out=.05, part='shell', st=CHROME, shield=True):
    """Upright exhaust behind the cab: polished pipe, mitred end, perforated heat shield."""
    if c.lo: lathe(c, [(y0, r), (y1, r)], st, part, (x, 0, z), 5, 'y'); return
    p = bend([(x, y0, z), (x, y0+.3, z), (x, y1-.28, z), (x+.004, y1-.10, z+.02), (x+out, y1-.0, z+.10)], 8); c.tube(p, r, st, part, 12); t = unit(p[-1]-p[-2]); G = p[-1]; a = np.linspace(0, 2*math.pi, 12, endpoint=False); s_ = unit(np.cross(t, (0, 1, 0))); u_ = np.cross(s_, t); R_ = lambda k, d: G+t*d+(s_[None]*np.cos(a)[:, None]+u_[None]*np.sin(a)[:, None])*r*k; c.strip(R_(1, 0), R_(.88, 0), np.tile(t, (12, 1)), np.tile(t, (12, 1)), st, part, True, True); c.strip(R_(.88, 0), R_(.86, -.12), -unit(R_(1, 0)-G), -unit(R_(1, 0)-G), IRON, part, True, True); c.cap(R_(.86, -.12), t, BLACK, part)
    if shield: lathe(c, [(y0+.10, r+.001), (y0+.10, r+.028), (y0+.95, r+.028), (y0+.95, r+.001)], Style('#0c0c0e', GRILLE_K, .5, 9/255), part, (x, 0, z), 12, 'y', True, 30); [lathe(c, [(y, r+.029), (y, r+.036), (y+.03, r+.036), (y+.03, r+.029)], st, part, (x, 0, z), 12, 'y', True, 30) for y in (y0+.095, y0+.93)]
def deflector(c, s, z0, z1, y1, w0=.80, w1=1.02, part='spoiler', st=PAINTS, bow=.16, rc=.13, lamps=((.12, .34), (.46, .68)), lip=.055):
    """Aerodynamic fairing on the roof: a black lip with flat lamps at the brow, a fair rise to the height of the load, rounded shoulders, open at the back."""
    f = s['top']; t = np.r_[0, .06, .16, .30, .46, .62, .80, 1] if c.hi else F([0, .4, 1]); H = y1-float(f(0, z1)); xs = F([0, .28, .55, .8, 1]) if c.hi else F([0, 1]); an = np.radians([90, 67, 45, 22, 0]) if c.hi else np.radians([0]); G = []
    for k in t:
        h = lip+(H-lip)*(1-(1-k)**2.0); w = lerp(w0, w1, step(k*.8+.1)); r = min(rc, h*.85); x = np.r_[xs[:-1]*(w-r) if c.hi else xs[:-1], w-r+r*np.cos(an), w+.004]; y = np.r_[0*xs[:-1]-.022*(xs[:-1]*(w-r)/w)**2, -r*(1-np.sin(an))-.022, -h-.2]; z = lerp(z0+bow*(x/w0)**2, z1, k); yy = f(0*x, z)+h+y; yy[-1] = float(f(x[-1], z[-1]))-.02; yy = np.maximum(yy, f(x, z)-.02); G.append(np.stack([x, yy, z], -1))
    G = F(G); c.grid(G, st, part, 60, look=lambda q: F((0, .3, -.3))+q*F((.4, 0, 0))); a = G[0][:-1]; b = a.copy(); b[:, 1] = f(a[:, 0], a[:, 2])-.01; c.grid(np.stack([a, b]), GLOSSB, part, 60, look=(0, 0, -1))
    for x0, x1 in lamps:
        x = np.linspace(x0, x1, 3 if c.hi else 2); z = z0+bow*(x/w0)**2-.004; y = f(x, z)+lip*.5; h = lip*.20; c.grid(np.stack([np.stack([x, y-h, z], -1), np.stack([x, y+h, z], -1)]), LED, 'lights' if part == 'shell' else part, look=(0, 0, -1))
    E = G[-1]
    if c.hi: I = E*F((.965, 1, 1))-F((0, .022, 0)); c.grid(np.stack([E, I]), st, part, 30, look=(0, 0, 1)); J = G[3]*F((.965, 1, 1))-F((0, .022, 0)); c.grid(np.stack([I, J]), SATIN, part, 60, look=(0, -1, .3)); c.cap(np.concatenate([J, [[0, float(f(0, J[0, 2]))-.02, J[0, 2]]]]), (0, 0, 1), BLACK, part)
    else: c.cap(np.concatenate([E, [[0, float(f(0, z1)), z1]]]), (0, 0, 1), SATIN, part)
    c.piv[part] = [0, float(f(0, z0)), (z0+z1)/2]; return G
def skirt(c, x, y0, y1, z0, z1, st=PAINTS, line=None, r=.03, cuts=(), t=.05, stz=.09):
    """Aerodynamic side panel between the axles: gently crowned, rolled edges, posts behind it. line: (y, height, style) thin stripe."""
    y = [y0, y0+r*.35, y0+r, lerp(y0, y1, .5), y1-r, y1-r*.35, y1]; xx = [x-r, x-r*.35, x-.004, x, x-.004, x-r*.35, x-r]
    if c.lo: y, xx = [y0, y1], [x, x]
    zz = np.linspace(z0, z1, max(2, round((z1-z0)/(.22 if c.hi else 2))+1)); G = F([[(a, b, z) for a, b in zip(xx, y)] for z in zz]); c.grid(G, st, 'shell', 60, look=(1, 0, 0))
    for z, e in ((z0, -1), (z1, 1)): c.cap([(a, b, z) for a, b in zip(xx, y)]+[(x-t, y1, z), (x-t, y0, z)], (0, 0, e), st, 'shell')
    if c.hi:
        c.grid(F([[(x-t, y0, z), (x-t, y1, z)] for z in (z0, z1)]), UND, 'shell', look=(-1, 0, 0)); c.grid(F([[(x-r, y1, z), (x-t, y1, z)] for z in (z0, z1)]), st, 'shell', look=(0, 1, 0))
        for z in np.linspace(z0+.25, z1-.25, 2): box(c, .44, x-t, lerp(y0, y1, .5)-.03, lerp(y0, y1, .5)+.03, z-.03, z+.03, FRAME)
        if line: c.grid(F([[(x+.0015, line[0]-line[1]/2, z), (x+.0015, line[0]+line[1]/2, z)] for z in (z0+.03, z1-.03)]), line[2], 'shell', look=(1, 0, 0))
def manifold(c, z0, z1, x=1.13, y0=.50, y1=.90, n=3, caps=('#a31712', '#c9a014', '#1d5a34'), r=.055):
    """Open tray with the dry-break couplings, coloured caps and the pipes that come down from the tank."""
    if c.lo: quad(c, [(x-.02, y0, z0), (x-.02, y0, z1), (x-.02, y1, z1), (x-.02, y1, z0)], (1, 0, 0), SATIN); quad(c, [(.6, y1, z0), (x-.02, y1, z0), (x-.02, y1, z1), (.6, y1, z1)], (0, 1, 0), BRUSH); return
    c.cap([(.70, y0, z0), (.70, y0, z1), (.70, y1, z1), (.70, y1, z0)], (1, 0, 0), SATIN, 'shell'); box(c, .66, x, y0-.018, y0, z0, z1, BRUSH); box(c, .66, x, y1, y1+.018, z0, z1, BRUSH); box(c, .66, x, y0, y1, z0-.014, z0, BRUSH); box(c, .66, x, y0, y1, z1, z1+.014, BRUSH)
    for i in range(n):
        z = lerp(z0, z1, (i+.5)/n); coupling(c, x-.085, lerp(y0, y1, .42), z, r, cap=Style(caps[i % len(caps)], MATTE, .5), mirror=True); c.tube([(.71, y1-.05, z), (x-.17, y1-.05, z), (x-.17, y1-.20, z)], .012, GALV, 'shell', 5); box(c, x-.10, x-.085, y1-.10, y1-.02, z-.045, z+.045, Style(caps[i % len(caps)], MATTE, .5))

def cab_lo(c, s, hood=True, grille=None, lamp=(.80, 1.02, .72, 1.28), paint=PAINTS, lower=PAINTS, quarter=PAINTS, rearwin=False, front=PAINTS, led=None):
    """The far version of the cab: the same surface, a handful of cells."""
    sk, X, Z, L, W, zf, zr = s['sk'], s['X'], s['Z'], s['L'], s['W'], *s['door']; us = [0, X(.55), X(.86), X(W-.045), Z(zf+.01), Z(zr), Z(s['zb']-.08), s['XT'](W-.10), L]; yb, bp, b, h = lambda u: sk.yb(u), lambda u: 0*u+s['bump'], s['band'], s['hd']; ys = [yb, bp, b, h, lambda u: sk.qa(u), lambda u: sk.qb(u)]; In = Off(sk, -.06)
    for i in range(len(us)-1):
        u = F([us[i], us[i+1]])
        for j in range(len(ys)-1):
            st, p = paint, 'shell'; rear = i >= 6
            if j == 0: st, p = (lower, 'bumperF') if i < 4 else (quarter, 'shell')
            elif j == 1: st, p = (front, 'hood' if hood else 'shell') if i < 2 else (paint, 'doorR') if i == 4 else (quarter if i == 5 else paint, 'shell')
            elif j == 2: st, p = (GLASSS, 'glassF') if i < 3 else (GLOSSB, 'shell') if i == 3 else (GLASSS, 'glassRt') if i == 4 else (quarter, 'shell')
            if rear and j < 3: st, p = (GLASSS, 'glassR') if rearwin and i == 7 and j == 2 else (SATIN, 'shell')
            if rear and j == 1: continue
            a, b_ = ys[j](u), ys[j+(2 if rear and j == 0 else 1)](u); A, B, NA, NB = sk.P(u, a), sk.P(u, b_), sk.N(u, a), sk.N(u, b_); c.strip(A, B, NA, NB, st, p)
            if st is GLASSS: c.strip(In.P(u, a), In.P(u, b_), NA, NB, GLOSSB, 'shell')
    e = sk.P(F(us), ys[-1](F(us))); m = e*F((0, 1, 1)); m[:, 1] = s['top'](0*m[:, 0], m[:, 2]); c.grid(np.stack([e, m]), paint, 'shell', 60, look=(0, 1, 0)); O = Off(sk, .014); q = lambda pts, st, p: c.cap(O.P(*F(pts).T), O.N(*F(pts).mean(0)), st, p)
    if grille: x0, x1, y0, y1 = grille; q([(0, y0), (X(x0), y0), (X(x1), y1), (0, y1)], GRILL, 'hood' if hood else 'shell')
    x0, x1, y0, y1 = lamp; q([(X(x0), y0), (X(x1), y0), (X(x1), y1), (X(x0), y1)], GLOSSB, 'lights'); O = Off(sk, .020)
    for a, b_, y2, y3 in led or [(x1-.05, x1, y0, y1), (x0, x1, y1-.05, y1), (x0, x1, y0, y0+.05)]: q([(X(a), y2), (X(b_), y2), (X(b_), y3), (X(a), y3)], LED, 'lights')
    a = np.radians(np.linspace(8, 176, 7)); R = s['R']+s['flare']; p = s['sd'](s['za']+R*np.cos(a), s['ya']+R*np.sin(a)); O = Off(sk, .010); P = O.P(*p.T); c.cap(P, (1, 0, 0), BLACK, 'shell')

STEELW = Style('#a4a8ad', METAL, .52); STEELD = Style('#8b8f95', METAL, .45)
def lightbar(c, y, z, w=.62, part='extra', h=.075, d=.17, st=GLOSSB, lidar=True):
    """Low amber beacon bar with a sensor in the middle: the eyes of the lorries that drive themselves."""
    c.piv[part] = [0, y, z]; e = .10
    if c.lo: box(c, 0, w, y, y+h, z-d/2, z+d/2, st, part); quad(c, [(e, y+.02, z-d/2-.004), (w, y+.02, z-d/2-.004), (w, y+h-.01, z-d/2-.004), (e, y+h-.01, z-d/2-.004)], (0, 0, -1), AMB, part); return
    O = rrect(d, h, .030, 3); G = np.stack([np.stack([0*O[:, 0]+x, y+h/2+.018+O[:, 1]*k, z+O[:, 0]*k], -1) for x, k in ((.13, 1), (w-.03, 1), (w-.008, .86), (w, .60))]); A = Style('#ff8a12', TAIL, .85, .30)
    c.grid(np.stack([G[0]*F((0, 1, 1)), G[0]]), st, part, 50, wv=True); c.grid(G, A, part, 50, wv=True); c.cap(G[-1], (1, 0, 0), A, part); box(c, .30, .34, y, y+.02, z-.06, z+.06, FRAME, part); box(c, w-.14, w-.10, y, y+.02, z-.06, z+.06, FRAME, part)
    for x in (.38,): box(c, x-.006, x+.006, y+.016, y+h+.022, z-d/2-.002, z+d/2+.002, st, part)
    if lidar: lathe(c, [(y+h+.01, .075), (y+h+.03, .075), (y+h+.035, .068), (y+h+.085, .068), (y+h+.092, .074), (y+h+.115, .066), (y+h+.118, 0)], [st, st, Style('#1b2a33', MATTE, 1), st, st, st], part, (0, 0, z), 10, 'y', True, 40, False)
def rivets(c, P, n, st=GALV, r=.011, part='shell', mirror=True):
    """Rows of domed rivets: one small quad each with rounded normals."""
    if c.lo: return
    P, n = F(P), F(n); a = F((0, 1, 0)); b = unit(np.cross(a, n)); q = [(-1, 0), (0, -1), (1, 0), (0, 1)]; V_ = np.stack([P+n*.0012+(b*i+a*j)*r for i, j in q], 1); M = np.stack([np.broadcast_to(unit(n+(b*i+a*j)*.9), P.shape) for i, j in q], 1); c.tri(np.concatenate([V_[:, [0, 1, 2]], V_[:, [0, 2, 3]]]), np.concatenate([M[:, [0, 1, 2]], M[:, [0, 2, 3]]]), st, part, mirror)
def plane(c, o, a, b, na, nb, n, st, part='shell', mirror=True):
    """Flat sheet with an even mesh: corner o, edges a and b, na x nb cells."""
    if c.lo: na = nb = 1
    o, a, b = F(o), F(a), F(b); G = np.stack([np.stack([o+a*i/na+b*j/nb for j in range(nb+1)]) for i in range(na+1)]); c.grid(G, st, part, look=n, mirror=mirror)
def clean(m, signs, even=()):
    """A small sign on a big sheet would leave a dark smudge in the baked shade of the few corners behind it: give those the shade of their surroundings."""
    k = m['M'][:, 0] == CABIN_K; m['A'][k] = 105+m['A'][k]*.58
    for col in (CORE.col, ALU.col): k = np.abs(m['C'].astype(int)-F(col)).max(1) < 1; m['A'][k] = 90+m['A'][k]*.64
    for col, v in even: own = (np.abs(m['C'].astype(int)-F(col)).max(1) < 2) ; m['A'][own] = np.maximum(m['A'][own], v)
    for col in signs:      # a tank: every corner gets at least the usual shade of the corners that look the same way
        own = np.where((np.abs(m['C'].astype(int)-F(col)).max(1) < 1) & (m['M'][:, 0] == METAL))[0]; k = np.round(m['N'][own, 1]*5).astype(int)*10+np.round(np.abs(m['N'][own, 2])*2).astype(int); A = m['A'][own].astype(int)
        for b in np.unique(k): q = k == b; A[q] = np.maximum(A[q], int(np.percentile(A[q], 65)))
        m['A'][own] = A
def run(build):
    """Command line of every lorry: out.bin [--nolo] [--ao0] [--count] [--facing]."""
    t0 = time.time(); a = sys.argv; out = []
    for lo in ((False,) if '--nolo' in a else (False, True)):
        c = build(lo); print(c.name, sum(c.stat.values()), c.stat)
        if '--facing' in a: facing(c)
        if '--count' in a: [print('   ', v, k) for k, v in sorted(c.who.items(), key=lambda x: -x[1])[:36]]
        m = c.done().finish(ao='--ao0' not in a, rays=24, dist=1.1, n16=True); m['A'] = m['A'].astype(int); clean(m, getattr(c, 'signs', ()), getattr(c, 'even', ())); m['A'] = np.clip(m['A'], 0, 255).astype(np.uint8); out.append(m); print('  corners', len(m['P']), 'box', m['meta']['lo'], m['meta']['hi'], 'parts', m['meta']['has'])
    write_pack(a[1], out); print(f'{time.time()-t0:.1f} s')
