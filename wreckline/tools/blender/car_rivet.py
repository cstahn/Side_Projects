"""RIVET, the poster car: a wide muscle coupe that looks as if two plates had been joined by a row of rivets. Built with kit_b.
THE IDEA: a slim dark seam runs across nose and tail, held by a row of round metal heads. The outer ones are the lamps: seven points of light on each side, front white, rear red.
Below the seam the nose is closed in the middle, an anvil standing between two big ducts. One thin stripe in the second colour runs over the driver's side only.
  /opt/bvenv/bin/python tools/blender/car_rivet.py out.bin [--ao0: no baked shade, faster] [--facing: check for inside-out faces] [--count: triangles per function] [--nolo: only the near car]
Order of the file: shape (surfaces) -> lines (every cut) -> body, front, rear, under, fittings (what is made of them)."""
from kit_b import *
import time

def shape():
    """The feature lines. Plan points (x, z) seen from above, heights y over z, offsets d in centimetres inside the widest line."""
    plan = Plan([(0, -2.335), (.30, -2.33), (.60, -2.285), (.83, -2.14), (.93, -1.80), (.966, -1.42), (.935, -1.02), (.900, -.60), (.893, -.10), (.912, .40), (.975, .88), (1.012, 1.28), (.995, 1.68), (.935, 2.00), (.80, 2.22), (.55, 2.315), (.28, 2.335), (0, 2.335)])
    z = lambda v: float(plan.at_z(v)); X = lambda x: plan.at_x(x); XT = lambda x: plan.at_x(x, True); L = plan.L
    # top: bonnet, wings, deck
    hood = ridge([(-2.3, .30), (-1.9, .36), (-1.3, .44), (-.8, .52), (-.6, .55)], [(-2.5, 0), (-2.30, 0), (-2.15, .10), (-1.9, .30), (-1.2, .26), (-.85, .10), (-.70, 0), (-.6, 0)], .22, .02)
    top = crown(centre=[(-2.42, .772), (-2.25, .794), (-2.0, .842), (-1.6, .890), (-1.2, .920), (-.8, .942), (-.4, .958), (0, .97), (.6, .985), (1.1, 1.01), (1.5, 1.03), (1.9, 1.02), (2.15, 1.022), (2.36, 1.05)],
                drop=[(-2.4, .045), (-2.0, .040), (-1.6, .020), (-1.2, .016), (-.8, .05), (-.3, .07), (.4, .075), (1.0, .070), (1.5, .055), (2.0, .05), (2.35, .05)], X=[(-2.4, .80), (-1.9, .85), (-1.4, .89), (-.5, .885), (.4, .895), (1.2, .94), (1.8, .91), (2.3, .82)], p=[(-2.4, 2.4), (-1.4, 3.0), (-.7, 5), (0, 6.5), (.6, 5.5), (1.3, 3.4), (2.3, 2.6)], feats=[hood])
    # side, nose and tail: how far the skin lies inside the plan line, row by row
    st = [0, X(.62), z(-1.75), z(-1.4), z(-.75), z(0), z(.55), z(1.0), z(1.38), z(1.85), XT(.62), L]
    row = lambda *v: list(zip(st, [a/100 for a in v]))
    #            nose .62  -1.75 -1.4  -.75  0    .55   1.0  1.38  1.85  .62   tail
    rows = [(0,   row(6.0, 6.0, 6.0, 5.0, 6.5, 7.5, 7.5, 7.0, 5.0, 8.0, 17., 19.)),
            (.12, row(2.0, 2.0, 2.0, 2.0, 2.8, 3.6, 3.6, 3.2, 2.0, 4.0, 9.0, 10.)),
            (.30, row(0.0, 0.0, 0.5, 0.5, 3.4, 4.6, 4.3, 2.6, 0.5, 1.0, 1.5, 1.5)),
            (.52, row(0.5, 0.5, 0.0, 0.0, 1.2, 1.7, 1.4, 0.5, 0.0, 0.0, 0.0, 0.0)),
            (.74, row(3.0, 2.5, 1.0, 0.4, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 4.0, 4.5)),
            (.90, row(4.0, 3.5, 2.6, 2.4, 1.3, 1.4, 1.5, 1.8, 2.4, 4.0, 7.0, 7.5)),
            (1,   row(4.0, 4.0, 5.0, 5.5, 3.0, 3.0, 3.2, 4.2, 6.0, 7.0, 5.0, 4.0))]
    # two feature lines run round the whole car; the metal bends at them where `turn` is not 0
    hi = cf([(0, .562), (X(.45), .562), (X(.75), .570), (z(-1.85), .60), (z(-1.4), .635), (z(-1.0), .660), (z(-.6), .685), (z(0), .72), (z(.6), .765), (z(1.0), .805), (z(1.4), .80), (z(1.8), .73), (z(2.05), .705), (XT(.5), .705), (L, .705)], (0, L))
    lo = cf([(0, .30), (z(-1.8), .29), (z(-1.0), .285), (z(-.4), .300), (z(.3), .345), (z(.9), .43), (z(1.4), .46), (z(1.9), .42), (XT(.6), .42), (L, .43)], (0, L))
    c1 = crease(hi, [(0, .60), (X(.4), .60), (X(.8), .50), (z(-1.95), .30), (z(-1.80), 0), (z(-1.25), 0), (z(-.95), .20), (z(-.55), .54), (z(.2), .58), (z(.7), .52), (z(.98), .24), (z(1.14), 0), (z(1.4), 0), (z(1.80), 0), (z(1.88), 0), (z(2.02), .3), (XT(.7), .5), (XT(.4), .55), (L, .55)], .16, .007)
    c2 = crease(lo, [(z(-1.2), 0), (z(-.95), .3), (z(-.4), .55), (z(.5), .55), (z(.95), .36), (z(1.2), 0)], .15, .009)
    A = [(-1.40, .392, .410), (1.38, .412, .430)]
    sk = Skin(plan, bottom=[(0, .165), (z(-1.8), .165), (z(-.8), .175), (z(.6), .18), (z(1.8), .20), (XT(.62), .215), (XT(.50), .24), (XT(.40), .33), (XT(.30), .345), (L, .345)], rows=rows, top=top,
              ra=[(0, .03), (X(.62), .04), (z(-1.75), .034), (z(-1.4), .026), (z(-1.05), .030), (z(-.7), .03), (z(.4), .03), (z(1.3), .055), (z(1.9), .04), (L, .02)], rb=[(0, .05), (X(.62), .06), (z(-1.4), .08), (z(-.7), .035), (z(.4), .035), (z(1.3), .09), (z(1.9), .06), (L, .03)],
              feats=[c1, c2]+[f for a in A for f in (arch_swell(*a, .006, .24), arch_lip(*a))])
    # greenhouse
    roof = crown(centre=[(-.10, 1.268), (.03, 1.312), (.20, 1.340), (.42, 1.338), (.72, 1.298), (1.05, 1.205)], drop=.042, X=.6, p=2.3)
    cab = Cab(base=[(0, -.700), (.32, -.680), (.60, -.585), (.755, -.38), (.800, -.08), (.810, .25), (.800, .58), (.765, .92), (.700, 1.22), (.52, 1.45), (.26, 1.525), (0, 1.54)],
              top=[(0, -.02), (.25, -.01), (.46, .035), (.555, .13), (.592, .28), (.600, .43), (.590, .58), (.562, .74), (.50, .87), (.36, .945), (.18, .965), (0, .97)], body=top, roof=roof, S=.42, bulge=.018)
    t = cab.ctl; e = (0, cab.L); cab.fo = cf([(0, .012), (t(6), .012), (t(6)+.30, .02), (t(8), .13), (t(9), .06), (t(10), .014), (cab.L, .012)], e); cab.fa = cf([(0, .02), (t(6), .02), (t(6)+.30, .05), (t(8), .30), (t(9), .14), (t(10), .03), (cab.L, .02)], e)
    return dict(plan=plan, sk=sk, cab=cab, top=top, hood=hood, z=z, X=X, XT=XT, creases=[c1, c2], guides=[lo, hi], A=A, L=L)

def lines(s):
    """Every cut line, on the chart of the skin (u, q)."""
    sk, cab, z, X, XT, L, A = (s[k] for k in ('sk', 'cab', 'z', 'X', 'XT', 'L', 'A')); us = np.linspace(-.02, L+.02, 500); cu = lambda *p, n=60: bend([(z(a), b) for a, b in p], n); lift = lambda p: sk.at_top(*F(p).T)
    ln = dict(sill=np.stack([us, sk.yb(sk.fold(us))], -1), **{n+h: side_circle(sk, *a, *r) for n, a in zip(('aF', 'aR'), A) for h, r in (('f', (88, 220)), ('r', (-40, 92)))}, c0=seg((0, 0), (0, 1.6), 60), cL=seg((L, 0), (L, 1.6), 60), skirt=seg((0, .243), (L, .243), 200), lipF=seg((-.02, .215), (L, .215), 60))
    uc = np.linspace(0, cab.L, 400); b = cab.base(uc, cab.fo(uc)); belt = ln['belt'] = lift(b[:, [0, 2]]); ln['sail'] = lift(cab.base(uc, cab.fo(uc)-.35*np.clip(cab.fo(uc)-.012, 0, .025))[:, [0, 2]]); on = lambda zz: belt[100+np.argmin(np.abs(b[100:300, 2]-zz))]
    ln['doorF'] = np.concatenate([cu((-.70, .19), (-.715, .35), (-.745, .55), (-.745, .72), (-.74, .84)), bend([(z(-.74), .84), (z(-.735), .91), (z(-.71), .945), (z(-.62), .965), on(-.46), on(-.46)+[.03, .04]])[1:]])
    ln['doorR'] = bend([(z(.28), .243), (z(.45), .243), (z(.545), .32), (z(.585), .55), (z(.60), .75), on(.60), on(.60)+[0, .03]])
    # head lamps and bonnet
    ln['slotU'] = bend([(0, .716), (X(.45), .716), (X(.75), .720), (z(-1.80), .728), (z(-1.72), .730)], 90); ln['slotD'] = bend([(0, .657), (X(.45), .657), (X(.75), .661), (z(-1.80), .672), (z(-1.72), .675)], 90); ln['slotE'] = cu((-1.865, .64), (-1.815, .76))
    t = lift(bend([(.60, -.45), (.725, -.62), (.76, -1.0), (.77, -1.4), (.74, -1.80), (.70, -2.02)])); ln['hoodS'] = np.concatenate([t[:-1], bend([t[-1], t[-1]*2-t[-4], (X(.68), .81), (X(.68), .70)], 40)]); ln['bcutF'] = cu((-1.66, .53), (-1.74, .58), (-1.80, .63), (-1.850, .70))
    ln['duct'] = rounded([(X(.105), .455), (X(.50), .470), (X(.80), .505), (z(-1.965), .490), (z(-1.985), .260), (X(.80), .238), (X(.185), .240)], [.03, .6, .1, .035, .04, .2, .03])
    # boot, tail lamps, plate, valance
    t = lift(bend([(.42, 1.42), (.60, 1.55), (.69, 1.75), (.70, 2.00), (.68, 2.12)])); ln['bootS'] = np.concatenate([t[:-1], bend([t[-1], t[-1]*2-t[-4], (XT(.66), .95), (XT(.66), .80)], 40)])
    ln['tailU'] = bend([(z(1.84), .852), (z(1.92), .858), (XT(.72), .866), (XT(.45), .868), (L, .868)], 90); ln['tailD'] = bend([(z(1.84), .800), (z(1.92), .802), (XT(.72), .806), (XT(.45), .806), (L, .806)], 90); ln['tailE'] = cu((1.90, .75), (1.94, .90)); ln['bcutR'] = cu((1.70, .50), (1.79, .56), (1.88, .66), (1.935, .84))
    ln['val'] = rounded([(z(1.70), .285), (XT(.86), .30), (XT(.70), .395), (L+.02, .405)], [0, .10, .08, 0], closed=False); ln['plate'] = rounded([(L+.05, .470), (XT(.262), .470), (XT(.282), .600), (L+.05, .600)], [0, .02, .02, 0], closed=False)
    # small openings in the side
    sd = lambda *p: [(z(a), b) for a, b in p]; ln['handle'] = rounded(sd((.325, .797), (.505, .817), (.505, .846), (.325, .826)), .012, 5); ln['flap'] = rounded(sd((.735, .765), (.845, .790), (.870, .885), (.745, .872)), .022, 5); ln['gill'] = rounded(sd((-.905, .385), (-.880, .390), (-.838, .628), (-.905, .610)), [.010, .010, .012, .012], 5)
    # bonnet and boot hinge lines and the opening for the scoop, from above (x, z)
    ln['hoodR'] = bend([(-.02, -.770), (.20, -.768), (.45, -.725), (.66, -.625), (.80, -.50)]); ln['bootF'] = bend([(-.02, 1.588), (.25, 1.575), (.48, 1.515), (.62, 1.43), (.72, 1.32)]); ln['hole'] = rounded([(-.02, -1.40), (.165, -1.385), (.150, -.99), (-.02, -.975)], [0, .03, .03, 0], closed=False)
    s['ln'] = ln; return ln

STRIPE = ((.215, .305), (.319, .331), PAINT2S, 'L')      # over the driver's side only: 9 cm and a fine line beside it
LIT, DARK_HEADS = 7, 3

def body(c, s):
    sk, cab, z, X, XT, L, A = (s[k] for k in ('sk', 'cab', 'z', 'X', 'XT', 'L', 'A')); ln = lines(s); mid = lambda u, a, b: seg((u, a), (u, b), 9)
    us, rows, fl = fw = flow(sk, np.unique(np.r_[even(0, z(-1.9), .066), even(z(-1.9), z(-1.02), .062), even(z(-1.02), z(-.74), .046), even(z(-.74), z(.58), .072), even(z(.58), z(.98), .046), even(z(.98), z(1.9), .063), even(z(1.9), L, .068)]), s['guides'], s['creases'], h=.058)
    if c.hi: fl += [q for a in A for q in arch_rows(sk, a)]
    def pan(names, st, part, holes=(), **k):
        o = between([(ln[a] if isinstance(a, str) else a, b) for a, b in names]); c.panel(sk, [Loop(o)]+list(holes), st, part, *fw, band=.046, **k); return o
    gill = [closed(ln['gill'])] if c.hi else []; ha, ff = flush(c, sk, ln['handle'], 'doorR'), flush(c, sk, ln['flap'], 'shell', mirror=False)
    pan([('aFr', 'arch'), ('aFf', 'arch'), ('bcutF', 'gap'), ('slotD', 'hole'), ('slotE', 'hole'), ('slotU', 'hole'), ('hoodS', 'gap'), ('belt', 'gap'), ('doorF', 'gap'), ('skirt', 'gap')], PAINTS, 'shell', gill)
    jamb(c, sk, pan([('doorF', 'gap'), ('belt', 'gap'), ('doorR', 'gap'), ('skirt', 'gap')], PAINTS, 'doorR', ha, back=CLOTH, thick=.055, lap=.008))
    pan([('aFr', 'arch'), ('skirt', 'gap'), ('aRf', 'arch'), ('sill', 'sill')], GLOSSB, 'shell')
    for mir, h in ((False, ff), ('L', [])) if c.hi else ((True, []),): pan([('doorR', 'gap'), ('sail', 'flat'), ('bootS', 'gap'), ('tailU', 'hole'), ('tailE', 'hole'), ('tailD', 'hole'), ('bcutR', 'gap'), ('aRr', 'arch'), ('aRf', 'arch'), ('skirt', 'gap')], PAINTS, 'shell', h, mirror=mir)
    pan([('lipF', 'flat'), ('aFf', 'arch'), ('bcutF', 'gap'), ('slotD', 'hole'), (mid(0, .74, .10), 'mid')], PAINTS, 'bumperF', [closed(ln['duct'])] if c.hi else [])
    pan([('sill', 'sill'), ('aFf', 'arch'), ('lipF', 'flat'), ('c0', 'mid')], GLOSSB, 'bumperF')
    pan([('aRr', 'arch'), ('val', 'gap'), (mid(L, .3, .52), 'mid'), ('plate', 'hole'), (mid(L, .55, 1.0), 'mid'), ('tailD', 'hole'), ('bcutR', 'gap')], PAINTS, 'bumperR')
    pan([('aRr', 'arch'), ('sill', 'sill'), ('cL', 'mid'), ('val', 'gap')], SATIN, 'bumperR')
    # bonnet, boot lid and the strips between them and the glass
    fw2 = flow(sk, np.unique(np.r_[even(0, .85, .07), even(z(1.95), L, .07)]), s['guides'], [], over=(.05,)); lid(c, sk, fw2, ln['slotU'], ln['hoodS'], ln['hoodR'], np.linspace(-.02, .95, 80), ln['c0'], 'hood', hole=ln['hole'], lines=lines_of(s['hood'], -2.15, -.80), stripe=STRIPE); lid(c, sk, fw2, ln['tailU'], ln['bootS'], ln['bootF'], np.linspace(L+.02, L-.95, 80), ln['cL'], 'trunk', stripe=STRIPE)
    f = Field(s['top']); xz = lambda q: sk.P(*q.T)[:, [0, 2]]; X0 = seg((0, -3), (0, 3), 60); uc = np.linspace(-.02, cab.L+.02, 500); b = cab.base(uc, cab.fo(cab.fold(uc)))[:, [0, 2]]
    c.panel(Off(f, -.004), [Loop(between([(X0, 'mid'), (ln['hoodR'], 'gap'), (xz(ln['hoodS']), 'gap'), (b[:200], 'flat')]))], SATIN, 'shell', even(0, .8, .08), [-.72, -.66])
    for mir, on in sides_of(STRIPE if c.hi else None): c.panel(f, [Loop(between([(X0, 'mid'), (ln['bootF'], 'gap'), (xz(ln['bootS']), 'gap'), (b[300:][::-1], 'flat')]))], PAINTS, 'shell', even(0, .7, .08), [1.56], mirror=mir, inlay=bands(STRIPE) if on else ())
    # greenhouse
    t, q = cab.ctl, .352; w0, w1, uB, uC = t(2.72), t(3.10), t(6.02), t(7.35)
    greenhouse(c, cab, ws=rounded([(0, -.2), (w0+.022, -.2), (w0-.012, q+.012), (0, q+.020)], [0, 0, .05, 0], closed=False), bl=rounded([(cab.L, -.2), (t(9.05), -.2), (t(9.2), q-.01), (cab.L, q+.005)], [0, 0, .06, 0], closed=False),
               sides=[rounded([(uB+.030, -.2), (uB+.036, .010), (uC+.040, .052), (uC-.115, q-.028), (w1+.36, q), (w1+.045, q-.005), (w1-.006, -.2)], [0, .008, .014, .03, .9, .05, 0], closed=False)], posts=[(uB, uB-.01, .04)], smooth=(uC-.05, t(9.3)), stripe=STRIPE)

def row(sk, ln, up, dn, u0, u1):
    """Places of the heads along the middle of the seam: one even pitch from the middle of the car to the corner. The outer LIT ones shine."""
    at = lambda p: (lambda u, p=p[np.argsort(p[:, 0])]: np.interp(u, *p.T)); n = LIT+DARK_HEADS; k = (np.arange(n)+.5)/(n-.5); u = lerp(u0, u1, k); return u, (at(ln[up])(u)+at(ln[dn])(u))/2
def heads(c, sk, u, y, st, r, depth, fwd, ring=CHROME, part='lights'):
    P, N = sk.P(u, y), sk.N(u, y); depth = -.012 if c.lo else depth
    for p, n in zip(P, N): d = unit(n*F((1, .6, 1))+F((0, 0, fwd))); stud(c, p-n*depth, d, r, st, ring, part, seg=12 if ring else 8)

def front(c, s):
    """The seam with its lamps, the two ducts, the splitter."""
    sk, z, X, L, ln = s['sk'], s['z'], s['X'], s['L'], s['ln']; xd = X(.30); div = seg((xd, .5), (xd, .85), 9); slot = lambda *n: Loop(between([(ln[a], 'mid' if a == 'c0' else 'hole') if isinstance(a, str) else (a, 'hole') for a in n])); D3 = (0, 0, 1)
    ue = float(np.interp(.70, ln['slotE'][:, 1], ln['slotE'][:, 0])); lam = slot('slotD', 'slotE', 'slotU', 'c0'); c.recess(sk, lam, .010, .040, GLOSSB, SATIN, 'lights')
    u, y = row(sk, ln, 'slotU', 'slotD', 0, ue-.050); heads(c, sk, u[-LIT:], y[-LIT:], LED, .0175, .036, -.7)
    if c.hi:
        heads(c, sk, u[:-LIT], y[:-LIT], STEEL, .0125, .038, -.7, None)
        c.panel(Off(sk, -.0015), [slot('slotD', 'slotE', 'slotU', div)], LENSS, 'lights', even(xd, ue, .06), [.69], edge=False)
        g = np.linspace(-.01, ue-.02, 20); c.bead(sk, np.stack([g, np.interp(g, *ln['slotD'].T)+.006], -1), .036, .005, .010, ALU, 'lights', caps=False, flat=True)      # the lower plate shows its bright edge
    # two ducts, each with two blades and a fin that parts the cooling air from the air curtain round the wheel
    dw = unit((-.14, 0, 1)); c.recess(sk, closed(ln['duct'], hole=False), .010, .085, SATIN, GRILL, 'bumperF', dirv=dw, tilt=.016, far=.026)
    if c.hi:
        for y, d in ((.315, .030), (.388, .038)): v = np.linspace(X(np.interp(y, [.24, .455], [.180, .110])), z(-1.99), 9); c.bead(sk, np.stack([v, y+.010*(v/v[-1])**2], -1), .083, .012, .083-d, GLOSSB, 'bumperF', dirv=dw, caps=False, flat=True)
        v = np.linspace(0, 1, 6); c.bead(sk, np.stack([lerp(X(.665), X(.690), v), lerp(.232, .500, v)], -1), .083, .016, .077, PAINTS, 'bumperF', dirv=dw, caps=False)
        patch(c, sk, rounded([(z(-1.955), .545), (z(-1.880), .551), (z(-1.880), .566), (z(-1.955), .560)], .005, 3), Style('#d9780f', MATTE, .9), 'bumperF'); c.recess(sk, closed(ln['gill'], hole=False), .010, .035, SATIN, BLACK, 'shell')

    # splitter under a black lip
    u = np.linspace(0, z(-1.80), 15 if c.hi else 6); p = sk.P(u, sk.yb(u)); m = sk.M.n_(u); n = np.stack([m[:, 0], 0*u, m[:, 1]], -1); p[:, 1] = .150; blade(c, p, n, np.interp(u, [0, X(.55), X(.8), u[-1]], [.050, .055, .060, .030]), CARB, 'bumperF')
    c.grid(np.stack([p+F((0, .015, 0))-n*.012, p*F((1, 0, 1))+F((0, 1, 0))*(sk.yb(u)+.004)[:, None]-n*.012], 1), BLACK, 'bumperF', look=lambda p: p*[1, 0, 1])

def rear(c, s):
    """The same seam in red, plate, diffuser, exhaust."""
    sk, z, XT, L, ln = s['sk'], s['z'], s['XT'], s['L'], s['ln']; ue = float(np.interp(.83, ln['tailE'][:, 1], ln['tailE'][:, 0])); xd = XT(.30); sl = Loop(between([(ln['tailD'], 'hole'), (ln['cL'], 'mid'), (ln['tailU'], 'hole'), (ln['tailE'], 'hole')])); c.recess(sk, sl, .010, .040, GLOSSB, SATIN, 'lights')
    u, y = row(sk, ln, 'tailU', 'tailD', L, ue+.050); heads(c, sk, u[-LIT:], y[-LIT:], REDL, .0185, .034, .7)
    if c.hi:
        heads(c, sk, u[:-LIT], y[:-LIT], STEEL, .0125, .036, .7, None); div = seg((xd, .7), (xd, .95), 9)
        c.panel(Off(sk, -.0015), [Loop(between([(ln['tailD'], 'hole'), (div, 'hole'), (ln['tailU'], 'hole'), (ln['tailE'], 'hole')]))], tint(LENSS, '#ff8a80'), 'lights', even(ue, xd, .06), [.835], edge=False); patch(c, sk, rounded([(XT(.80), .425), (XT(.62), .432), (XT(.62), .448), (XT(.80), .441)], .005, 3), Style('#8a0d0b', MATTE, .92), 'bumperR')
        g = np.linspace(L+.01, ue+.02, 20); q = ln['tailD'][np.argsort(ln['tailD'][:, 0])]; c.bead(sk, np.stack([g, np.interp(g, *q.T)+.006], -1), .036, .005, .010, ALU, 'lights', caps=False, flat=True)
        letters(c, 'RIVET', .022, (0, .765, 0), CHROME, 'bumperR', space=1.9, look=lambda p: sk.P(L-p[:, 0], p[:, 1])+F((0, 0, .0022)))
    zz = float(sk.P(L, .535)[2])-.022; c.recess(sk, Loop(between([(ln['plate'], 'hole'), (seg((L, .3), (L, .9), 9), 'mid')])), .010, .030, SATIN, SATIN, 'bumperR', dirv=(0, 0, -1))
    board(c, 'TLC 037', (0, .535, zz+(.004 if c.hi else .042)))
    x = np.linspace(0, .43, 5 if c.hi else 2); zt = float(sk.P(L, .345)[2]); c.grid(np.stack([np.stack([x, 0*x+.150, 0*x+1.62], -1), np.stack([x, 0*x+.20, 0*x+1.90], -1), np.stack([x, 0*x+.335, 0*x+zt-.02], -1)]), SATIN, 'bumperR', look=(0, -1, .3))
    for x in (.07, .20, .33) if c.hi else ():
        G = F([[(x+e, .152, 1.72), (x+e, .158, 2.0), (x+e, .205, zt-.012), (x+e, .30, zt+.004)] for e in (-.0035, .0035)]); T = F([[(x+e, .20, 1.72), (x+e, .23, 2.0), (x+e, .30, zt-.03), (x+e, .33, zt-.01)] for e in (-.0035, .0035)]); c.grid(np.stack([T[0], G[0], G[1], T[1]], 1), GLOSSB, 'bumperR', 30)
    pipes(c, (.585, .475), .283, lambda x: sk.P(XT(x), .30)[2])

def under(c, s):
    """Wheel housings, skirts, floor."""
    sk, z = s['sk'], s['z']
    for a, xi in zip(s['A'], (.56, .55)): housing(c, sk, a, xi)
    k = 11 if c.hi else 3; u = np.linspace(z(-1.0)+.02, z(.96)-.01, k); p = sk.P(u, sk.yb(u)+.03); p[:, 1] = np.linspace(.150, .158, k); m = sk.M.n_(u); t = np.linspace(0, 1, k); blade(c, p, np.stack([m[:, 0], 0*u, m[:, 1]], -1), .034+.012*t**3, CARB, 'shell', thick=.018, up=.014+.02*t**6)
    zz = F([-2.12, -1.86, -1.80, -1.0, -.98, .94, .96, 1.62]); w = F([.70, .78, .55, .55, .84, .84, .54, .54]); c.grid(np.stack([np.stack([0*w, 0*w+.152, zz], -1), np.stack([w, 0*w+.152, zz], -1)], 1), BLACK, 'shell', look=(0, -1, 0))
    if c.hi: c.grid(F([[(a, .152, 1.62), (a if a < .5 else .54, .165, 1.80), (a if a < .5 else .80, .215, 1.83), (a if a < .5 else .78, .24, 2.08), (a if a < .5 else .66, .27, 2.18)] for a in (.42, .54)]), BLACK, 'shell', look=(0, -1, 0))

def fittings(c, s):
    """What is bolted on and what is inside."""
    sk, cab, z, XT, L, top = s['sk'], s['cab'], s['z'], s['XT'], s['L'], s['top']; mirror(c, (.930, .985, -.325), (.835, .930, -.365), piv=(.80, .895, -.38), top=GLOSSB); ducktail(c, sk, L, XT(.655), piv=(0, .97, 2.05), stripe=STRIPE); scoop(c, top, -1.425, -.94, piv=(0, .97, -1.05))
    c.piv.update(doorR=[.885, .62, -.745], doorL=[-.885, .62, -.745], bumperF=[-.92, .36, -1.95], bumperR=[-.92, .42, 1.95], hood=[0, .95, -.70], trunk=[0, 1.02, 1.56], lights=[0, .67, -2.25]); c.meta.update(lamps=[[-.60, .69, -2.27], [.60, .69, -2.27]], tails=[[-.60, .835, 2.28], [.60, .835, 2.28]])
    if c.lo: c.grid(F([[(a, .90, -.62), (a, .60, -.2), (a, .60, 1.1), (a, .98, 1.5)] for a in (0, .75)]), CLOTH, 'shell', look=(0, 1, 0)); return
    u = np.linspace(cab.ctl(3.05), cab.ctl(6.02)+.034, 20); b = cab.base(u, cab.fo(u)-.003); c.bead(sk, sk.at_top(b[:, 0], b[:, 2]), .004, .013, .009, SEAL, 'shell', flat=True)
    for u0, u1 in ((-.10, .52), (-.58, -.06)): t = np.linspace(0, 1, 9); c.bead(cab, np.stack([lerp(u0, u1, t), .030+.020*t+.012*np.sin(t*3)], -1), 0, .008, .009, PLASTIC, 'shell', mirror=False); p = cab.P(F([u0, u0+.22]), F([-.005, .045])); c.tube([p[0]+F((0, .012, -.03)), p[1]+F((0, .014, 0))], .005, PLASTIC, 'shell', 5, mirror=False)
    BAY = tint(PAINTS, '#707070', gloss=.5); tub(c, top, -2.02, -.62, .52, .55, .22, BAY); engine(c, top, -1.20, col='#7a7d82'); tub(c, top, 1.62, 2.14, .56, .52, .42, CLOTH); cabin(c, glass=cab.base(np.linspace(0, cab.ctl(2.75), 12)), floor=.215, cowl=(-.50, .925), shelf=(1.50, 1.0), w=.74, seat_z=-.14); beam(c, .50, -2.12, w=.60); beam(c, .52, 2.17)
    ends(c, (-2.05, .19, .70), (2.10, .24, .86), BAY)
    import dummy; dummy.put(c, 'shell', (-.37, .425, .05), (-.37, .85, .06), lean=27, s=.93, suit='#20242b', helmet='#e9eaec', accent='#ff7a1a', floor=.225)

def rivet(lo=False):
    s = shape(); c = Car('rivet_lo' if lo else 'rivet', lo, fine=.08, r=.385, r2=.405, track=1.60, zF=-1.40, zR=1.38); body(c, s); front(c, s); rear(c, s); under(c, s); wheel(c, True, .288, .262, disc=.196); wheel(c, False, .304, .305, dish=.075, disc=.188); fittings(c, s); return c

if __name__ == '__main__': run(rivet)
