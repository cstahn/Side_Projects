"""RIVET, the poster car: a wide muscle coupe that looks as if two plates had been joined by a row of rivets. Built with kit_b.
THE IDEA: a slim dark seam runs across nose and tail, held by a row of round metal heads. In front the outer four are projectors, deep in the seam over a thin line of light; the tail has one
deep dark housing from corner to corner with a thin bar of light in it, doubled at the corners, under clear glass.
Below the seam the nose is closed in the middle, an anvil standing between two big ducts. One thin stripe in the second colour runs over the driver's side only.
  /opt/bvenv/bin/python tools/blender/car_rivet.py out.bin [--ao0: no baked shade, faster] [--facing: check for inside-out faces] [--count: triangles per function] [--nolo: only the near car]
Order of the file: shape (surfaces) -> lines (every cut) -> body, front, rear, under, fittings (what is made of them)."""
from kit_b_rear import *
import time

def shape():
    """The feature lines. Plan points (x, z) seen from above, heights y over z, offsets d in centimetres inside the widest line."""
    plan = Plan([(0, -2.335), (.30, -2.33), (.60, -2.285), (.83, -2.14), (.93, -1.80), (.966, -1.42), (.935, -1.02), (.900, -.60), (.893, -.10), (.912, .40), (.975, .88), (1.022, 1.24), (1.024, 1.62), (.985, 1.97), (.900, 2.225), (.62, 2.325), (.30, 2.345), (0, 2.345)])
    z = lambda v: float(plan.at_z(v)); X = lambda x: plan.at_x(x); XT = lambda x: plan.at_x(x, True); L = plan.L
    # top: bonnet, wings, deck; the hips swell over the rear wheels and leave a valley beside the boot lid
    def haunch(x, zz): return .036*bell((F(zz)-1.42)/.98)*bell((np.abs(x)-.815)/.215)
    hood = ridge([(-2.3, .30), (-1.9, .36), (-1.3, .44), (-.8, .52), (-.6, .55)], [(-2.5, 0), (-2.30, 0), (-2.15, .10), (-1.9, .30), (-1.2, .26), (-.85, .10), (-.70, 0), (-.6, 0)], .22, .02)
    top = crown(centre=[(-2.42, .772), (-2.25, .794), (-2.0, .842), (-1.6, .890), (-1.2, .920), (-.8, .942), (-.4, .958), (0, .97), (.6, .985), (1.1, 1.01), (1.5, 1.025), (1.9, 1.020), (2.15, 1.034), (2.38, 1.076)],
                drop=[(-2.4, .045), (-2.0, .040), (-1.6, .020), (-1.2, .016), (-.8, .05), (-.3, .07), (.4, .075), (1.0, .070), (1.5, .055), (2.0, .05), (2.35, .05)], X=[(-2.4, .80), (-1.9, .85), (-1.4, .89), (-.5, .885), (.4, .895), (1.2, .94), (1.8, .91), (2.3, .82)], p=[(-2.4, 2.4), (-1.4, 3.0), (-.7, 5), (0, 6.5), (.6, 5.5), (1.3, 3.4), (2.3, 2.6)], feats=[hood, haunch])
    # side, nose and tail: how far the skin lies inside the plan line, row by row
    st = [0, X(.62), z(-1.75), z(-1.4), z(-.75), z(0), z(.55), z(1.0), z(1.38), z(1.85), XT(.62), L]
    row = lambda *v: list(zip(st, [a/100 for a in v]))
    #            nose .62  -1.75 -1.4  -.75  0    .55   1.0  1.38  1.85  .62   tail
    rows = [(0,   row(6.0, 6.0, 6.0, 5.0, 6.5, 7.5, 7.5, 7.0, 4.0, 9.0, 9.0, 9.0)),
            (.12, row(2.0, 2.0, 2.0, 2.0, 2.8, 3.6, 3.6, 3.2, 1.6, 3.6, 3.6, 3.6)),
            (.30, row(0.0, 0.0, 0.5, 0.5, 3.4, 4.6, 4.3, 2.6, 0.4, 0.8, 0.8, 0.8)),
            (.52, row(0.5, 0.5, 0.0, 0.0, 1.2, 1.7, 1.4, 0.5, 0.0, 0.0, 0.0, 0.0)),
            (.74, row(3.0, 2.5, 1.0, 0.4, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 3.0, 3.2)),
            (.90, row(4.0, 3.5, 2.6, 2.4, 1.3, 1.4, 1.5, 1.8, 2.6, 4.0, 5.0, 5.2)),
            (1,   row(4.0, 4.0, 5.0, 5.5, 3.0, 3.0, 3.2, 4.2, 6.0, 5.5, 3.0, 2.4))]
    # two feature lines run round the whole car; the metal bends at them where `turn` is not 0
    hi = cf([(0, .562), (X(.45), .562), (X(.75), .570), (z(-1.85), .60), (z(-1.4), .635), (z(-1.0), .660), (z(-.6), .685), (z(0), .72), (z(.6), .765), (z(1.0), .805), (z(1.4), .812), (z(1.8), .797), (z(2.05), .784), (XT(.5), .780), (L, .780)], (0, L))
    lo = cf([(0, .30), (z(-1.8), .29), (z(-1.0), .285), (z(-.4), .300), (z(.3), .345), (z(.9), .43), (z(1.4), .52), (z(1.9), .575), (XT(.6), .575), (L, .575)], (0, L))
    c1 = crease(hi, [(0, .60), (X(.4), .60), (X(.8), .50), (z(-1.95), .30), (z(-1.80), 0), (z(-1.25), 0), (z(-.95), .20), (z(-.55), .54), (z(.2), .58), (z(.7), .52), (z(.98), .24), (z(1.14), 0), (z(1.4), 0), (z(1.78), 0), (z(1.86), 0), (z(1.98), .55), (XT(.80), .90), (XT(.4), .95), (L, .95)], .15, .006)
    c2 = crease(lo, [(z(-1.2), 0), (z(-.95), .3), (z(-.4), .55), (z(.5), .55), (z(.95), .36), (z(1.2), 0)], .15, .009)
    c3 = crease(lo, [(z(1.70), 0), (z(1.84), 0), (z(1.99), .30), (XT(.82), .48), (XT(.4), .50), (L, .50)], .12, .007)      # the bumper breaks inwards towards the diffuser
    A = [(-1.40, .392, .410), (1.38, .412, .430)]
    sk = Skin(plan, bottom=[(0, .165), (z(-1.8), .165), (z(-.8), .175), (z(.6), .18), (z(1.0), .182), (z(1.25), .20), (z(1.50), .34), (z(1.74), .452), (z(1.95), .468), (XT(.82), .468), (XT(.70), .448), (XT(.60), .400), (XT(.40), .390), (L, .390)], rows=rows, top=top,
              ra=[(0, .03), (X(.62), .04), (z(-1.75), .034), (z(-1.4), .026), (z(-1.05), .030), (z(-.7), .03), (z(.4), .03), (z(1.3), .050), (z(1.9), .026), (L, .016)], rb=[(0, .05), (X(.62), .06), (z(-1.4), .08), (z(-.7), .035), (z(.4), .035), (z(1.3), .085), (z(1.9), .045), (L, .022)],
              feats=[c1, c2, c3]+[f for a in A for f in (arch_swell(*a, .006, .24), arch_lip(*a))])
    # greenhouse
    roof = crown(centre=[(-.10, 1.268), (.03, 1.312), (.20, 1.340), (.42, 1.340), (.74, 1.310), (1.10, 1.222)], drop=.042, X=.6, p=2.3)
    cab = Cab(base=[(0, -.700), (.32, -.680), (.60, -.585), (.755, -.38), (.800, -.08), (.810, .25), (.802, .58), (.780, .93), (.742, 1.27), (.655, 1.575), (.35, 1.705), (0, 1.73)],
              top=[(0, -.02), (.25, -.01), (.46, .035), (.555, .13), (.592, .28), (.600, .43), (.594, .59), (.578, .77), (.545, .92), (.455, 1.005), (.23, 1.035), (0, 1.04)], body=top, roof=roof, S=.42, bulge=.018)
    t = cab.ctl; e = (0, cab.L); cab.fo = cf([(0, .012), (t(6), .012), (t(6)+.36, .02), (t(7.9), .085), (t(8.5), .05), (t(9.1), .014), (cab.L, .012)], e); cab.fa = cf([(0, .02), (t(6), .02), (t(6)+.36, .05), (t(7.9), .24), (t(8.5), .12), (t(9.1), .03), (cab.L, .02)], e)
    return dict(plan=plan, sk=sk, cab=cab, top=top, hood=hood, z=z, X=X, XT=XT, creases=[c1, c2, c3], guides=[lo, hi], A=A, L=L)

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
    t = lift(bend([(.52, 1.60), (.655, 1.71), (.700, 1.86), (.706, 2.03), (.698, 2.16)])); ln['bootS'] = np.concatenate([t[:-1], bend([t[-1], t[-1]*2-t[-4], (XT(.69), .97), (XT(.69), .80)], 40)])
    ln['tailU'] = bend([(z(1.80), .884), (z(1.92), .892), (XT(.76), .906), (XT(.45), .910), (L, .910)], 90); ln['tailD'] = bend([(z(1.80), .820), (z(1.92), .812), (XT(.76), .800), (XT(.45), .797), (L, .797)], 90); ln['tailE'] = cu((1.875, .75), (1.925, .95)); ln['bcutR'] = cu((1.70, .50), (1.79, .58), (1.865, .68), (1.905, .85))
    ln['val'] = rounded([(XT(.705), .30), (XT(.625), .505), (L+.02, .513)], [0, .045, 0], closed=False); ln['plate'] = rounded([(L+.05, .556), (XT(.262), .556), (XT(.282), .690), (L+.05, .690)], [0, .02, .02, 0], closed=False)
    ln['outlet'] = rounded([(z(1.985), .560), (z(2.025), .553), (z(2.088), .716), (z(1.985), .716)], [.012, .010, .012, .016])      # air leaves the wheel house here
    # small openings in the side
    sd = lambda *p: [(z(a), b) for a, b in p]; ln['handle'] = rounded(sd((.325, .797), (.505, .817), (.505, .846), (.325, .826)), .012, 5); ln['flap'] = rounded(sd((.735, .765), (.845, .790), (.870, .885), (.745, .872)), .022, 5); ln['gill'] = rounded(sd((-.905, .385), (-.880, .390), (-.838, .628), (-.905, .610)), [.010, .010, .012, .012], 5)
    # bonnet and boot hinge lines and the opening for the scoop, from above (x, z)
    ln['hoodR'] = bend([(-.02, -.770), (.20, -.768), (.45, -.725), (.66, -.625), (.80, -.50)]); ln['bootF'] = bend([(-.02, 1.778), (.30, 1.758), (.56, 1.675), (.72, 1.53), (.80, 1.36)]); ln['hole'] = rounded([(-.02, -1.40), (.165, -1.385), (.150, -.99), (-.02, -.975)], [0, .03, .03, 0], closed=False)
    s['ln'] = ln; return ln

DOOR = Style('#494c52', CABIN_K, .3); DOOR2 = Style('#5f3c25', CABIN_K, .42)      # inner door panel: grey above, the brown of the seats below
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
    jamb(c, sk, pan([('doorF', 'gap'), ('belt', 'gap'), ('doorR', 'gap'), ('skirt', 'gap')], PAINTS, 'doorR', ha, back=DOOR, thick=.055, lap=.008, card=[(np.stack([[z(-.95), z(.80), z(.80), z(-.95)], [.10, .10, .665, .625]], -1), DOOR2)]))
    pan([('aFr', 'arch'), ('skirt', 'gap'), ('aRf', 'arch'), ('sill', 'sill')], GLOSSB, 'shell')
    for mir, h in ((False, ff), ('L', [])) if c.hi else ((True, []),): pan([('doorR', 'gap'), ('sail', 'flat'), ('bootS', 'gap'), ('tailU', 'hole'), ('tailE', 'hole'), ('tailD', 'hole'), ('bcutR', 'gap'), ('aRr', 'arch'), ('aRf', 'arch'), ('skirt', 'gap')], PAINTS, 'shell', h, mirror=mir)
    pan([('lipF', 'flat'), ('aFf', 'arch'), ('bcutF', 'gap'), ('slotD', 'hole'), (mid(0, .74, .10), 'mid')], PAINTS, 'bumperF', [closed(ln['duct'])] if c.hi else [])
    pan([('sill', 'sill'), ('aFf', 'arch'), ('lipF', 'flat'), ('c0', 'mid')], GLOSSB, 'bumperF')
    pan([('aRr', 'arch'), ('sill', 'sill'), ('val', 'gap'), (mid(L, .4, .60), 'mid'), ('plate', 'hole'), (mid(L, .63, 1.0), 'mid'), ('tailD', 'hole'), ('bcutR', 'gap')], PAINTS, 'bumperR', [closed(ln['outlet'])] if c.hi else [])
    pan([('val', 'gap'), ('sill', 'sill'), ('cL', 'mid')], DIFF, 'bumperR')
    # bonnet, boot lid and the strips between them and the glass
    fw2 = flow(sk, np.unique(np.r_[even(0, .85, .07), even(z(1.95), L, .07)]), s['guides'], [], over=(.05,)); lid(c, sk, fw2, ln['slotU'], ln['hoodS'], ln['hoodR'], np.linspace(-.02, .95, 80), ln['c0'], 'hood', hole=ln['hole'], lines=lines_of(s['hood'], -2.15, -.80), stripe=STRIPE); lid(c, sk, (*fw2[:2], list(fw2[2])+[np.stack([np.linspace(L-.62, L+.03, 9), np.full(9, y)], -1) for y in ((.940, .990) if c.hi else ())]), ln['tailU'], ln['bootS'], ln['bootF'], np.linspace(L+.02, L-.95, 80), ln['cL'], 'trunk', stripe=STRIPE)
    f = Field(s['top']); xz = lambda q: sk.P(*q.T)[:, [0, 2]]; X0 = seg((0, -3), (0, 3), 60); uc = np.linspace(-.02, cab.L+.02, 500); b = cab.base(uc, cab.fo(cab.fold(uc)))[:, [0, 2]]
    c.panel(Off(f, -.004), [Loop(between([(X0, 'mid'), (ln['hoodR'], 'gap'), (xz(ln['hoodS']), 'gap'), (b[:200], 'flat')]))], SATIN, 'shell', even(0, .8, .08), [-.72, -.66])
    for mir, on in sides_of(STRIPE if c.hi else None): c.panel(f, [Loop(between([(X0, 'mid'), (ln['bootF'], 'gap'), (xz(ln['bootS']), 'gap'), (b[300:][::-1], 'flat')]))], PAINTS, 'shell', even(0, .7, .08), [1.56], mirror=mir, inlay=bands(STRIPE) if on else ())
    # greenhouse
    t, q = cab.ctl, .352; w0, w1, uB, uC = t(2.72), t(3.10), t(6.02), t(7.42)
    greenhouse(c, cab, ws=rounded([(0, -.2), (w0+.022, -.2), (w0-.012, q+.012), (0, q+.020)], [0, 0, .05, 0], closed=False), bl=rounded([(cab.L, -.2), (t(8.60), -.2), (t(8.80), q-.004), (cab.L, q+.012)], [0, 0, .045, 0], closed=False),
               sides=[rounded([(uB+.030, -.2), (uB+.036, .010), (uC+.040, .052), (uC-.115, q-.028), (w1+.36, q), (w1+.045, q-.005), (w1-.006, -.2)], [0, .008, .014, .03, .9, .05, 0], closed=False)], posts=[(uB, uB-.01, .04)], smooth=(uC-.05, t(9.0)), stripe=STRIPE)

def row(sk, ln, up, dn, u0, u1):
    """Places of the heads along the middle of the seam: one even pitch from the middle of the car to the corner. The outer LIT ones shine."""
    at = lambda p: (lambda u, p=p[np.argsort(p[:, 0])]: np.interp(u, *p.T)); n = LIT+DARK_HEADS; k = (np.arange(n)+.5)/(n-.5); u = lerp(u0, u1, k); return u, (at(ln[up])(u)+at(ln[dn])(u))/2
def heads(c, sk, u, y, st, r, depth, fwd, ring=CHROME, part='lights', far=.012):
    P, N = sk.P(u, y), sk.N(u, y); depth = -far if c.lo else depth
    for p, n in zip(P, N): d = unit(n*F((1, .6, 1))+F((0, 0, fwd))); stud(c, p-n*depth, d, r, st, ring, part, seg=10 if ring else 6)

def front(c, s):
    """The seam with its lamps, the two ducts, the splitter."""
    sk, z, X, L, ln = s['sk'], s['z'], s['X'], s['L'], s['ln']; xd = X(.30); div = seg((xd, .5), (xd, .85), 9); slot = lambda *n: Loop(between([(ln[a], 'mid' if a == 'c0' else 'hole') if isinstance(a, str) else (a, 'hole') for a in n])); D3 = (0, 0, 1)
    ue = float(np.interp(.70, ln['slotE'][:, 1], ln['slotE'][:, 0])); lam = slot('slotD', 'slotE', 'slotU', 'c0'); c.recess(sk, lam, .010, .066, GLOSSB, BLACK, 'lights', far=.011)
    u, y = row(sk, ln, 'slotU', 'slotD', 0, ue-.050); 
    if c.lo: heads(c, sk, u[-LIT:], y[-LIT:], LED, .0175, .036, -.7)
    else: # four lenses in chrome rings, the outer ones further round the corner, and the light line that runs under them
        for i in range(-LIT, 0, 2): P, N = sk.P(u[i], y[i]+.007), sk.N(u[i], y[i]); c.projector(P-N*.030, unit(N*F((.7, .3, 1))+F((0, 0, -.9))), .0185, seg=12)
        q = np.linspace(u[-LIT]-.035, ue-.022, 14); c.bead(sk, np.stack([q, np.interp(q, *ln['slotD'].T)+.013], -1), .040, .0065, .016, LED, 'lights', caps=False, flat=True)
    glow_line(c, 'lampLine', sk.P(u[-LIT:], y[-LIT:])+sk.N(u[-LIT:], y[-LIT:])*.01, 6)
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
    u = np.linspace(0, z(-1.80), 12 if c.hi else 6); p = sk.P(u, sk.yb(u)); m = sk.M.n_(u); n = np.stack([m[:, 0], 0*u, m[:, 1]], -1); p[:, 1] = .150; blade(c, p, n, np.interp(u, [0, X(.55), X(.8), u[-1]], [.050, .055, .060, .030]), CARB, 'bumperF')
    c.grid(np.stack([p+F((0, .015, 0))-n*.012, p*F((1, 0, 1))+F((0, 1, 0))*(sk.yb(u)+.004)[:, None]-n*.012], 1), BLACK, 'bumperF', look=lambda p: p*[1, 0, 1])

def rear(c, s):
    """The seam as one lamp: a dark housing six centimetres deep, in it a thin bar of light from corner to corner that is doubled in the outer third, clear glass over it. Below it a hard edge, then plate, diffuser, four pipes. The body ends high beside them: that is where the tyres are seen."""
    sk, z, XT, L, ln = s['sk'], s['z'], s['XT'], s['L'], s['ln']; ue = float(np.interp(.85, ln['tailE'][:, 1], ln['tailE'][:, 0])); sl = Loop(between([(ln['tailD'], 'hole'), (ln['cL'], 'mid'), (ln['tailU'], 'hole'), (ln['tailE'], 'hole')])); c.recess(sk, sl, .010, .062, GLOSSB, BLACK, 'lights')
    u, y = row(sk, ln, 'tailU', 'tailD', L, ue+.052); g = np.linspace(L+.004, ue+.026, 18); at = lambda k, v: np.interp(v, *ln[k][np.argsort(ln[k][:, 0])].T); ym = lambda v: (at('tailU', v)+at('tailD', v))/2
    c.bead(sk, np.stack([g, ym(g)+(0 if c.lo else .014)], -1), .052, .0135, .026, REDL, 'lights', caps=False, flat=True, far=.026); glow_line(c, 'tailLine', sk.P(g, ym(g))+sk.N(g, ym(g))*.012)
    if c.hi:
        q = np.linspace(lerp(L, ue, .60), ue+.030, 10); c.bead(sk, np.stack([q, ym(q)-.020], -1), .052, .0085, .022, REDL, 'lights', flat=True)      # the second line at the corners
        c.bead(sk, np.stack([g, ym(g)-.004], -1), .056, .0045, .034, Style('#26282c', METAL, .8), 'lights', caps=False, flat=True)      # a blade between them: one sees how deep it is
        c.panel(Off(sk, -.0015), [Loop(between([(ln['tailD'], 'hole'), (ln['cL'], 'mid'), (ln['tailU'], 'hole'), (ln['tailE'], 'hole')]))], tint(LENSS, '#e8ddda'), 'lights', even(ue, L, .08), [.855], edge=False)
        c.bead(sk, np.stack([g, at('tailD', g)+.006], -1), .036, .005, .012, ALU, 'lights', caps=False, flat=True)
        letters(c, 'RIVET', .046, (0, .966, 0), Style('#dfe2e5', MATTE, .75), 'trunk', space=1.55, face='InterDisplay-ExtraBold', look=lambda p: sk.P(L-p[:, 0], p[:, 1])+sk.N(L-p[:, 0], p[:, 1])*.004)
        c.recess(sk, closed(ln['outlet'], hole=False), .010, .045, SATIN, BLACK, 'bumperR', dirv=unit((-1, 0, -.35)), tilt=.004)
        patch(c, sk, rounded([(XT(.585), .457), (XT(.40), .463), (XT(.40), .481), (XT(.585), .476)], .005, 2), Style('#d01a12', MATTE, .92), 'bumperR')
    zz = float(sk.P(L, .623)[2])-.022; c.recess(sk, Loop(between([(ln['plate'], 'hole'), (seg((L, .4), (L, .9), 9), 'mid')])), .010, .030, SATIN, SATIN, 'bumperR', dirv=(0, 0, -1))
    board(c, 'TLC 037', (0, .623, zz+(.004 if c.hi else .042)))
    zt = float(sk.P(L, .392)[2]); diffuser(c, .615, 1.80, zt-.060, .165, .385, fins=(.10, .205, .31), lip=.285, high=.45); tips(c, (.528, .396), .366, zt+.068, .060, seg=14)

def under(c, s):
    """Wheel housings, skirts, floor."""
    sk, z, A = s['sk'], s['z'], s['A']; housing(c, sk, A[0], .56); housing(c, sk, A[1], .55, a0=4)
    k = 11 if c.hi else 3; u = np.linspace(z(-1.0)+.02, z(.96)-.01, k); p = sk.P(u, sk.yb(u)+.03); p[:, 1] = np.linspace(.150, .158, k); m = sk.M.n_(u); t = np.linspace(0, 1, k); blade(c, p, np.stack([m[:, 0], 0*u, m[:, 1]], -1), .034+.012*t**3, CARB, 'shell', thick=.018, up=.014+.02*t**6)
    underside(c, s, tail=1.82); v = np.linspace(z(1.80), s['XT'](.64), 7 if c.hi else 4); p = sk.P(v, sk.yb(v)); n = sk.M.n_(v); p = p-np.stack([n[:, 0], 0*v, n[:, 1]], -1)*.004+F((0, .012, 0)); q = p.copy(); q[:, 0] = .55; q[:, 1] = .46; c.grid(np.stack([p, q], 1), TRAY2, 'shell', look=(0, -1, 0))      # inside of the bumper, seen from below

def fittings(c, s):
    """What is bolted on and what is inside."""
    sk, cab, z, XT, L, top = s['sk'], s['cab'], s['z'], s['XT'], s['L'], s['top']; mirror(c, (.930, .985, -.325), (.835, .930, -.365), piv=(.80, .895, -.38), top=GLOSSB, m=3); ducktail(c, sk, L, XT(.69), piv=(0, .97, 2.05), stripe=STRIPE, high=.046, chord=.19, fade=.62, edge=GLOSSB); scoop(c, top, -1.425, -.94, piv=(0, .97, -1.05))
    c.piv.update(doorR=[.885, .62, -.745], doorL=[-.885, .62, -.745], bumperF=[-.92, .36, -1.95], bumperR=[-.92, .42, 1.95], hood=[0, .95, -.70], trunk=[0, 1.02, 1.76], lights=[0, .67, -2.25]); c.meta.update(lamps=[[-.60, .69, -2.27], [.60, .69, -2.27]], tails=[[-.62, .855, 2.30], [.62, .855, 2.30]])
    if c.lo: c.grid(F([[(a, .90, -.62), (a, .60, -.2), (a, .60, 1.1), (a, .98, 1.5)] for a in (0, .75)]), CLOTH, 'shell', look=(0, 1, 0)); return
    u = np.linspace(cab.ctl(3.05), cab.ctl(6.02)+.034, 14); b = cab.base(u, cab.fo(u)-.003); c.bead(sk, sk.at_top(b[:, 0], b[:, 2]), .004, .013, .009, SEAL, 'shell', flat=True)
    for u0, u1 in ((-.10, .52), (-.58, -.06)): t = np.linspace(0, 1, 6); c.bead(cab, np.stack([lerp(u0, u1, t), .030+.020*t+.012*np.sin(t*3)], -1), 0, .008, .009, PLASTIC, 'shell', mirror=False); p = cab.P(F([u0, u0+.22]), F([-.005, .045])); c.tube([p[0]+F((0, .012, -.03)), p[1]+F((0, .014, 0))], .005, PLASTIC, 'shell', 5, mirror=False)
    BAY = Style('#6f7379', MATTE, .45); tub(c, top, -2.02, -.62, .52, .55, .22, BAY); engine(c, top, -1.20, col='#7a7d82'); tub(c, top, 1.82, 2.16, .60, .56, .44, CLOTH); cabin(c, glass=cab.base(np.linspace(0, cab.ctl(2.75), 12)), floor=.215, cowl=(-.50, .925), shelf=(1.68, 1.0), bench=.53, w=.74, seat_z=-.14); beam(c, .50, -2.12, w=.60); beam(c, .52, 2.17)
    ends(c, (-2.05, .19, .70), (2.08, .40, .90), BAY, muffler=False, wr=.86); door_panel(c, sk, -.56, .30)
    import dummy; dummy.put(c, 'shell', (-.37, .425, .05), (-.37, .85, .06), lean=27, s=.93, suit='#20242b', helmet='#e9eaec', accent='#ff7a1a', floor=.225)

def rivet(lo=False):
    s = shape(); c = Car('rivet_lo' if lo else 'rivet', lo, fine=.12, r=.385, r2=.405, track=1.60, zF=-1.40, zR=1.38); body(c, s); front(c, s); rear(c, s); under(c, s); wheel(c, True, .288, .262, disc=.196, bolts=0, seg=40); c.tx = .815; wheel(c, False, .304, .335, dish=.082, disc=.188, bolts=0, seg=40); c.tx = .80; fittings(c, s); return c

if __name__ == '__main__': run(rivet)
