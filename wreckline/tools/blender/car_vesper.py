"""VESPER: long low grand tourer, built with kit C.   /opt/bvenv/bin/python tools/blender/car_vesper.py <out.bin> [--preview] [--fast] [--noao]"""
import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit_c import *
from kit_c import _d

ZF, ZR, RF, RR, TR = -1.42, 1.40, .36, .375, 1.64
LINE = [(-2.44, .475), (-2.1, .585), (-1.8, .672), (-1.42, .738), (-.9, .728), (-.3, .700), (.2, .695), (.6, .722), (1.0, .776), (1.4, .815), (1.9, .795), (2.4, .765)]
def shape():
    return form(
        side=dict(wide=[(-2.44, .80), (-2.1, .895), (-1.8, .950), (-1.42, .977), (-1.0, .945), (-.4, .893), (.1, .884), (.6, .920), (1.0, .978), (1.4, 1.008), (1.8, .985), (2.1, .925), (2.4, .845)],
                  line=LINE, crisp=[(-2.3, .008), (-1.42, .008), (-.8, .02), (-.3, .07), (.3, .08), (.8, .03), (1.3, .010), (2.2, .006)], up=[(-2.2, 1.6), (-1.42, 1.3), (-.4, .55), (.4, .55), (1.0, 1.0), (1.4, 1.2), (2.2, 1.1)],
                  dn=[(-2.2, .10), (-1.42, .05), (-.9, .12), (-.3, .21), (.4, .21), (1.0, .12), (1.4, .045), (2.2, .20)],
                  rock=([(-1.0, .945), (-.4, .905), (.3, .915), (.95, .985), (1.6, .93), (1.9, .80), (2.2, .60)], [(-1.0, .80), (0, .72), (.9, .55)], [(-1.0, .02), (0, .035), (.9, .02)])),
        top=dict(mid=[(-2.46, .482), (-2.3, .528), (-2.0, .598), (-1.42, .69), (-.9, .755), (-.45, .800), (0, .82), (1.0, .87), (1.5, .878), (2.0, .855), (2.25, .840), (2.40, .848)],
                 edge=[(-2.4, .49), (-2.0, .62), (-1.42, .72), (-.9, .755), (-.4, .78), (.3, .785), (.8, .81), (1.4, .850), (1.9, .845), (2.25, .828), (2.40, .828)], pw=2.4,
                 wing=dict(x=[(-2.4, .66), (-1.42, .755), (-.6, .77), (0, .77), (.7, .80), (1.1, .825), (1.4, .835), (1.8, .815), (2.1, .77), (2.4, .70)], y=[(-2.44, .46), (-2.1, .592), (-1.8, .714), (-1.42, .802), (-.9, .802), (-.4, .785), (.1, .72), (.45, .735), (.8, .815), (1.1, .878), (1.35, .903), (1.6, .897), (1.85, .870), (2.1, .840), (2.4, .81)], r=[(-2.4, .5), (-1.42, .26), (-.6, .30), (.6, .30), (1.35, .19), (1.8, .22), (2.2, .5)], k=[(-2.4, .045), (.3, .045), (1.0, .03), (1.6, .03), (2.1, .045)]),
                 dome=dict(h=[(-2.3, .000), (-1.8, .010), (-1.0, .020), (-.6, .012)], x=[(-2.2, .16), (-.6, .34)], slope=.22, k=.006)),
        nose=dict(prof=[(.10, -2.30), (.18, -2.335), (.30, -2.37), (.42, -2.425), (.475, -2.455, 's'), (.52, -2.43), (.58, -2.38)], bow=.44, pw=2.3, k=.05, ktop=.03, soft=.02),
        floor=.04, tail=dict(prof=[(.10, 2.02), (.18, 2.13), (.28, 2.215), (.42, 2.296), (.53, 2.342), (.605, 2.378, 's'), (.70, 2.352), (.82, 2.382), (.90, 2.405)], bow=.26, pw=2.6, k=.04, soft=.025),
        house=dict(base=[(-.6, .765), (-.2, .76), (.3, .75), (.8, .705), (1.2, .62), (1.6, .50), (2.0, .36)], yb=.80, lean=[(0, .62), (.8, .66), (1.4, .85)], barrel=.14,
                   roof=[(-.1, 1.10), (.2, 1.130), (.45, 1.135), (.8, 1.105), (1.2, 1.035), (1.6, .945), (2.0, .85), (2.3, .78)], crown=.10, front=dict(z=-.50, y=.800, deg=24.5, bow=.36, arc=.10, len=.85),
                   rail=[(0, .04), (.8, .05), (1.4, .07)], head=.05, k=[(-.6, .025), (.5, .03), (.95, .05), (1.4, .10), (1.8, .08), (2.1, .01)], end=2.2),
        arches=[dict(z=ZF, y=RF, r=.395, a=.011, w=.065), dict(z=ZR, y=RR, r=.412, a=.011, w=.065)], blend=dict(shoulder=[(-2.2, .03), (-1.42, .035), (-.3, .045), (.5, .05), (1.3, .05), (2.2, .02)]))


NV = View(_d(34, 30), (1, 0, 1)); WINGV = View(_d(90, 52), (0, 0, 1)); TV = View(_d(140, 22), (1, 0, -1))      # nose, front wings, tail
def nz(x): return -2.455+.44*(np.abs(x)/.95)**2.3          # leading edge in plan
GZ = 117/55
def drive(c, seat, wheel, s=1.0, helmet='#e9eaec', **k):
    import dummy; c.part('shell'); x, y, z = seat
    if c.lo:       # far away: a helmet over a dark coat
        c.rbox((x, y+.33*s, z+.22*s), (.44*s, .50*s, .24*s), CLOTH, .05, 0, rot=(.5, 0, 0), mid=True); c.lathe([(-.13*s, .09*s), (-.05*s, .15*s), (.05*s, .15*s), (.12*s, .09*s), (.14*s, 0)], 8, Style(helmet, CABIN_K, .6), (x, y+.69*s, z+.31*s), (0, 1, 0), mid=True, smooth=60); return
    for P, N, I, st in dummy.parts(seat, wheel, s=s, helmet=helmet, legs=False, **k): c.soup(P, N, I, st, mid=True)
def build(lo=False):
    S = shape(); c = Car('vesper', S, lo, r=RF, r2=RR, zF=ZF, zR=ZR, track=TR); c.round = 0.72; p = c.pen; hi = not lo; E = dict; cen = p.mid
    jamb = E(gap=.002, roll=.07, lip=.0014); rub = E(gap=0, roll=.014, lip=.0014, st=RUB); deep = E(gap=0, roll=.050, lip=.004, st=GLOSSB); ink = E(gap=0, roll=.11, lip=.006, st=GLOSSB); pit = E(gap=0, roll=.055, lip=.005, st=GLOSSB)
    # ================================================= lines
    zz = np.linspace(-2.40, 2.38, 260); LC = C(LINE); ridge = p.snap(np.stack([S.width(zz, LC(zz)), LC(zz), zz], 1)[::6])
    sill = p.side([(-1.2, .150), (0, .152), (1.2, .165)], 'fold'); aF = p.arch(ZF, RF, .393); aR = p.arch(ZR, RR, .410)
    dF = p.side([(-.375, .84), (-.40, .78), (-.475, .65), (-.52, .50), (-.505, .34), (-.46, .20), (-.445, .10)]); dR = p.side([(.735, .86), (.725, .78), (.69, .62), (.62, .45), (.53, .29), (.48, .10)])
    belt = p.plan([(.812, -.62), (.796, -.4), (.789, -.2), (.781, .2), (.768, .5), (.738, .78), (.70, .98)])
    bL = p.plan([(.42, -2.32), (.505, -2.1), (.555, -1.8), (.580, -1.42), (.615, -.9), (.645, -.58), (.655, -.42)]); bF = p.plan([(-.02, -2.235), (.25, -2.215), (.42, -2.16), (.56, -2.07), (.66, -1.96)]); bR = p.plan([(-.02, -.585), (.35, -.550), (.56, -.490), (.70, -.418), (.78, -.350), (.85, -.265)])
    wsE = p.plan([(-.02, -.500), (.30, -.468), (.50, -.405), (.600, -.330), (.628, -.250), (.620, -.170), (.585, -.05), (.515, .12), (.47, .24)], rub); wsT = p.plan([(-.02, .212), (.3, .198), (.47, .165), (.62, .115)], rub)
    rgT = p.plan([(-.02, .840), (.3, .852), (.43, .885), (.56, .95)], rub); rgS = p.plan([(.462, .76), (.458, 1.0), (.408, 1.25), (.335, 1.50), (.27, 1.70)], rub); rgB = p.plan([(-.02, 1.632), (.2, 1.624), (.34, 1.585), (.5, 1.52)], rub)
    dloB = p.side([(-.37, .826), (-.2, .824), (.1, .828), (.40, .840), (.75, .866), (1.0, .900), (1.16, .945), (1.24, .985)], rub); dloT = p.side([(1.25, .945), (1.12, .995), (.92, 1.040), (.68, 1.068), (.42, 1.072), (.20, 1.042), (.0, .970), (-.16, .895), (-.27, .842), (-.36, .79)], rub)
    cut = p.snap([(.42, 1.11, .11), (.50, 1.085, .155), (.57, 1.05, .165), (.64, 1.0, .15)], 'thin'); tong = bR; tip = p.side([(-.23, .842), (-.285, .826), (-.33, .806), (-.40, .765)], 'thin')
    # tail: crest, flap, lamp band
    TIP = (.905, .800, 2.00)
    tsp = p.snap([(-.02, .83, 2.150), (.35, .83, 2.140), (.62, .83, 2.105), (.80, .82, 2.05), TIP]); lsp = p.snap([(-.02, .800, 2.38), (.35, .800, 2.36), (.62, .800, 2.29), (.80, .800, 2.17), TIP], deep); crest = p.snap([(-.02, .846, 2.40), (.35, .842, 2.385), (.62, .832, 2.31), (.80, .82, 2.18), TIP])
    lmpO = p.snap([TIP, (.915, .75, 1.99), (.905, .69, 2.03), (.888, .638, 2.075)], deep); lmpB = p.snap([(-.02, .722, 2.35), (.35, .722, 2.33), (.62, .722, 2.26), (.765, .718, 2.17), (.830, .700, 2.12), (.858, .672, 2.10), (.888, .638, 2.075)], deep)
    tF = p.plan([(-.02, 1.700), (.25, 1.692), (.42, 1.655), (.62, 1.57)]); tS = p.snap([(.50, .90, 1.56), (.555, .88, 1.70), (.60, .86, 1.9), (.63, .84, 2.05), (.645, .83, 2.2)])
    rbL = p.snap([(1.0, .60, 1.70), (.985, .605, 1.86), (.93, .622, 2.0), (.888, .638, 2.075), (.84, .66, 2.12)]); hem = E(gap=0, roll=.060, lip=.005, st=GLOSSB)
    rbB = p.snap([(-.02, .432, 2.31), (.30, .432, 2.30), (.50, .428, 2.26), (.62, .420, 2.22), (.72, .432, 2.17), (.82, .446, 2.10), (.90, .450, 2.02), (.955, .448, 1.92), (.985, .440, 1.82), (1.0, .43, 1.70), (1.0, .42, 1.62)], hem); fold = p.snap([(-.02, .605, 2.39), (.35, .605, 2.375), (.62, .605, 2.30), (.78, .605, 2.20), (.87, .605, 2.11)])
    # nose
    xs = np.linspace(-.02, .93, 40); lead = p.snap(np.stack([xs, .478+xs*0+.02*(xs/.9)**3, nz(xs)], 1)[::3]); fbB = p.snap([(-.02, .165, -2.33), (.4, .165, -2.28), (.72, .165, -2.12), (.90, .165, -1.90), (.95, .165, -1.6)], 'fold')
    hoodL = Loop(HOODV, [cen(-2.4, -.4), bR, bL.rev(), bF.rev()]); K = hoodL.legs[2].P[-1]      # K: where bonnet, wing and nose meet
    wb = p.snap([(.985, .55, -1.72), (.965, .64, -1.765), (.93, .70, -1.80), (.84, .735, -1.84), (.72, .72, -1.895), (.62, .665, -1.955), tuple(K), tuple(K+(-.05, -.02, -.015))])
    L0, L1 = np.array([(.335, .515, -2.385), (.47, .52, -2.345), (.62, .528, -2.27), (.76, .545, -2.155), (.86, .58, -2.02), (.915, .632, -1.885)]), np.array([(.335, .515, -2.385), (.46, .535, -2.30), (.60, .560, -2.205), (.73, .592, -2.085), (.835, .635, -1.965), (.915, .632, -1.885)])
    lmB, lmT = p.snap(L0, deep), p.snap(L1, deep); lamp = Loop(NV, [lmB, lmT.rev()])
    inT = p.front([(-.02, .405), (.36, .402), (.56, .385), (.70, .335)], ink); inS = p.front([(.60, .42), (.665, .345), (.672, .285), (.62, .215), (.55, .17)], ink); inB = p.front([(-.02, .205), (.36, .207), (.58, .216), (.70, .235)], ink)
    duct = p.snap([(.765, .40, -2.14), (.815, .415, -2.07), (.845, .405, -2.0, 's'), (.845, .30, -1.98), (.815, .215, -1.99, 's'), (.765, .215, -2.06), (.752, .30, -2.10), (.765, .40, -2.14)], pit)
    # ================================================= bonnet with two slim outlets, wing, door
    c.part('hood', (0, .85, -.50)); dome = p.plan([(.14, -2.42), (.16, -2.2), (.34, -.6), (.355, -.4)]); hood = hoodL
    vt = p.plan([(.405, -1.28), (.440, -1.12), (.462, -.95), (.470, -.80, 's'), (.446, -.83), (.424, -1.00), (.405, -1.28)], pit); hv = Loop(HOODV, [vt])
    c.panel(hood, PAINTS, rails=[(dome, .018)], holes=[hv] if hi else (), h=.075)
    if hi: c.panel(hood, BLACK, off=-.03, flip=True, h=.3, turn=40); c.bed(hv, BLACK, .045)
    c.part('shell'); J = lambda l: l.edge(jamb); wing = Loop(WINGV, [bL, tong, J(belt.rev()), J(dF), sill.rev(), aF, wb])
    gill = p.side([(-.885, .300), (-.850, .345), (-.830, .44), (-.845, .56), (-.90, .650, 's'), (-.945, .640), (-.935, .54), (-.925, .42), (-.940, .315, 's'), (-.885, .300)], pit); gl = Loop(WINGV, [gill])
    c.panel(wing, PAINTS, rails=[(ridge, .016)], holes=[gl] if hi else (), h=.075); c.bed(gl, GLOSSB, .05 if hi else -.003)
    if hi: v = p.side([(-.908, .325), (-.888, .43), (-.893, .54), (-.918, .625)]); c.bead(v, [(-.0015, -.045), (.0015, -.045), (.003, -.004), (0, -.001), (-.003, -.004)], PAINT2S, smooth=30, up=(0, 0, 1))
    c.part('doorR', (.868, .568, -.42)); DE = E(gap=.002, roll=.054, lip=.0014); door = Loop(FLANK, [belt.rev().edge(DE), dF.edge(DE), sill.edge(DE), dR.rev().edge(DE)]); hdl = p.side([(.40, .735), (.60, .742), (.62, .756), (.60, .770), (.40, .762), (.385, .749), (.40, .735)], 'thin')
    c.panel(door, PAINTS, rails=[(ridge, .03)], holes=[Loop(FLANK, [hdl])] if hi else ())
    if hi: c.panel(Loop(FLANK, [hdl]), PAINTS, off=.0015, h=.1); doorcard(c, door, (-.36, .60), (.36, .66), arm=(-.12, .34, .50), spk=(-.30, .33), grip=(-.34, -.14, .62), soft=Style('#a86238', CABIN_K, .3))
    # ================================================= roof and side in one piece, black windscreen pillar, tail lid, flap
    aperture(c, dF, dR, .60, (.165, .72)); c.part('shell'); dlo = Loop(FLANK, [dloB, dloT])
    side = Loop(FLANK, [J(belt), J(dR), sill, aR.rev(), rbL, lmpO.rev().edge('shut'), tsp.rev(), tS.rev(), tF.rev(), cen(1.8, 1.55), rgB, rgS.rev(), rgT.rev(), cen(.95, .1), wsT, cut, dloT.rev(), dloB.rev(), tip, bR])
    c.panel(side, PAINTS, rails=[(ridge, .016)], h=.082, turn=11)
    c.panel(Loop(HOODV, [cen(-.7, -.4), wsE, cut, dloT, tip, bR.rev()]), GLOSSB, h=.10)
    c.part('trunk', (0, .90, 1.72)); lid = Loop(DECK, [cen(1.6, 2.3), tsp, tS.rev(), tF.rev()]); c.panel(lid, PAINTS)
    if hi: c.panel(lid, BLACK, off=-.03, flip=True, h=.3, turn=40)
    c.part('shell'); flapL = Loop(CREST, [p.midto(CREST, (.83, 2.08), (.78, 2.36)), lsp, tsp.rev()]); c.panel(Loop(CREST, [Line(l.P, 'sym' if l.e == 'sym' else 'none') for l in flapL.legs]), BLACK, off=-.022, h=.2, turn=25)
    c.part('spoiler', (0, .84, 2.10)); n2, n1 = len(c.two.P), len(c.one.P); c.panel(flapL, PAINTS, rails=[(crest, .012)], turn=12, h=.085, hv=.08)
    for m, n in ((c.two, n2), (c.one, n1)):       # the flap is on its way out: its trailing edge stands 3 cm up, fading to nothing at the tips
        if len(m.P) == n: continue
        A, B = np.array(m.P[n:]), np.array(m.N[n:]); g = lambda x, z: .030*ramp((z-2.11)/.30)*(1-ramp((np.abs(x)-.45)/.42)); e = 1e-3; x, z = A[:, 0], A[:, 2]; gx, gz = (g(x+e, z)-g(x-e, z))/(2*e), (g(x, z+e)-g(x, z-e))/(2*e); A[:, 1] += g(x, z); B[:, 0] -= B[:, 1]*gx; B[:, 2] -= B[:, 1]*gz; m.P[n:] = list(map(tuple, A.tolist())); m.N[n:] = list(map(tuple, unit(B).tolist()))
    # ================================================= bumpers
    c.part('bumperF', (-.88, .30, -1.90)); fr = Loop(NV, [p.midto(NV, (.545, -2.26), (.35, -2.38)), inT, inS, inB.rev(), p.midfront(.24, .12), fbB, aF.rev(), wb, bF.rev()]); chin = p.snap([(-.02, .43, -2.44), (.5, .43, -2.32), (.80, .44, -2.12), (.93, .45, -1.90)])
    c.panel(fr, PAINTS, holes=[lamp]+([Loop(NV, [duct])] if hi else []), rails=[(lead, .012)] if hi else (), h=.075); c.bed(Loop(NV, [duct]), GLOSSB if hi else BLACK, .053 if hi else -.004)
    if hi: c.part('shell'); c.panel(Loop(NV, [bF, wb.rev(), aF, chin.rev(), p.midto(NV, (.42, -2.44), (.56, -2.20))]), BLACK, off=-.062, h=.35, turn=30); c.part('bumperF')      # lamp carrier: what is left when the nose is gone
    badge(c, PLAN, 0, -2.345, r=.019); mouth = Loop(NV, [p.midfront(.44, .16), inB, inS.rev(), inT.rev()])
    if hi:
        c.sheet(lambda u, v: (.650*u, .185+.245*v, -GZ), 3, 1, GRILL, (0, 0, -1)); IT, IB = Line(inT.P).part(.03, .90), Line(inB.P).part(.03, .80)
        for l, dy, o in ((IT, .008, (0, -1, 0)), (IB, -.008, (0, 1, 0))): c.sheet(lambda u, v: (lambda a: (max(a[0], 0), a[1]+dy, a[2]*(1-v)-GZ*v+.03*(1-v)))(l.at(u)[0]), 5, 1, BLACK, o)
        for y in (.272, .338): c.bead(p.front([(0, y), (.40, y), (.655, y-.004)]), [(-.005, -.045), (-.004, .0), (.004, .0), (.005, -.045)], GLOSSB, off=-.022, smooth=30, caps=(False, True))
    else: c.bed(mouth, BLACK, .05)
    c.part('bumperR', (-.88, .36, 1.96)); rr = Loop(TV, [p.midrear(.78, .36), rbB, aR, rbL, lmpB.rev()]); c.panel(rr, PAINTS, h=.075, rails=[(fold, .012)] if hi else ())
    P = Line(rbB.P); c.sheet(lambda u, v: (lambda a: (a[0]*(1-.12*v), a[1]+.004, a[2]+(1.79-a[2])*v if a[2] > 1.79 else a[2]))(P.at(.30+.60*u)[0]), 8, 1, BLACK, (0, -1, 0))      # closes the bumper from below
    q, n = c.on(REAR, 0, .508, .004); plate(c, (0, .508, q[2]+.004), 'TLC 910', w=.48, h=.104, rx=-math.asin(n[1]))
    if hi:
        rf = p.snap([(.690, .492, 2.19), (.745, .490, 2.16), (.800, .486, 2.12)]); c.bead(rf, [(-.007, -.004), (-.005, .002), (.005, .002), (.007, -.004)], Style('#8a0d12', TAIL, .7, .05), step=.1)
        q, n = c.on(REAR, 0, .664, .0025); text(c, 'V   E   S   P   E   R', .046, (0, .647, q[2]+.017*n[1]), BRIGHT, res=2, rx=-math.asin(n[1]), font='InterDisplay-Medium.otf')
    # ================================================= lamps
    c.part('lights', (0, .50, -2.30)); c.bed(lamp, GLOSSB, .045); band = Loop(TV, [p.midrear(.83, .70), lmpB, lmpO.rev(), lsp.rev()]); c.bed(band, GLOSSB, .040)
    d1 = p.snap(L0*.72+L1*.28); guide(c, Line(d1.P).part(.04, .97), .010, .014, -.012, HEADS, step=.10)
    if hi:
        for t in (.40, .55, .70):
            a, b = lmB.at(t)[0], lmT.at(t)[0]; q = a*.42+b*.58; n = S.normal(q)[0]; projector(c, q-n*.030, .0165, unit(n*(.6, .55, 1)+(0, 0, -.75)), seg=12)
        c.panel(lamp, LENSS, off=-.001, h=.12)
    t1 = p.snap([(.0, .765, 2.36), (.35, .765, 2.345), (.62, .764, 2.27), (.78, .757, 2.165), (.850, .742, 2.10), (.878, .718, 2.075), (.889, .692, 2.06), (.890, .668, 2.066)]); guide(c, t1, .014, .014, -.012, TAILS, step=.12)
    if hi: c.panel(band, LENSS, off=-.001, h=.14)
    # ================================================= glass
    c.part('glassRt'); I = c.frame(dlo, .016, GLOSSB, -.004, back=hi); c.panel(I, PANE, off=-.005 if hi else -.014, h=.13, turn=9); pB = [p.side([(z, .80), (z+.03, 1.12)]) for z in (.655, .700)]
    if hi: c.panel(Loop(FLANK, [dloB, pB[1], dloT, pB[0].rev()]), GLOSSB, off=-.003, h=.12)
    c.part('glassF'); wl = Loop(HOODV, [cen(-.6, .3), wsT, wsE.rev()]); I = c.frame(wl, .026, GLOSSB, -.004, back=hi); c.panel(I, PANE, off=-.005 if hi else -.014, h=.13, turn=9)
    c.part('glassR'); rl = Loop(DECK, [cen(.7, 1.75), rgB, rgS.rev(), rgT.rev()]); I = c.frame(rl, .030, GLOSSB, -.004, back=hi); c.panel(I, PANE, off=-.005 if hi else -.014, h=.13, turn=9)
    c.part('shell')
    if hi:
        c.one.part = 0; wiper(c, (-.40, .82, -.47), (.12, .955, -.20)); wiper(c, (.13, .82, -.52), (.50, .94, -.13))
        low = p.snap([(.79, .80, -.35), (.785, .795, .1), (.755, .805, .6), (.70, .84, 1.05), (.50, .90, 1.45), (.36, .92, 1.60)]); c.panel(Loop(FLANK, [low, rgS.rev(), rgT.rev(), cen(.95, .1), wsT, Line(wsE.P[wsE.P[:, 2] > -.33]).rev()]), LINING, off=-.014, flip=True, h=.2, turn=40, holes=[dlo])
        c.sheet(lambda u, v: ((.66+.10*v)*u, .15+.655*v, 1.02), 2, 2, CARD, (0, 0, -1)); c.sheet(lambda u, v: (.66+.105*v-.03*u*v, .15+.610*v, .60+.42*u), 2, 2, CARD, (-1, 0, 0)); c.sheet(lambda u, v: (.52*u, .79+(.135-.05*u*u)*v, 1.605), 3, 1, TRIM, (0, 0, -1))
    # ================================================= aero: splitter, sill blade, diffuser
    c.part('bumperF'); slab(c, Line(fbB.P).part(0, .84), [(-.10, .004), (-.008, .006), (-.004, -.020), (.040, -.030), (.048, -.036), (.040, -.043), (-.10, -.046)], CARB, taper=lambda t: 1-.95*max(0, (t-.7)/.3)**2)
    c.part('shell'); sk = p.side([(-.99, .150), (0, .152), (.95, .162)]); slab(c, sk, [(-.08, .004), (-.006, .006), (-.004, -.016), (.030, -.024), (.038, -.032), (.030, -.040), (-.08, -.045)], CARB, step=.35, turn=20, stv=[CARB, CARB, PAINT2S, PAINT2S, CARB, CARB, CARB])
    c.part('bumperR'); diffuser(c, (.480, 2.282), (.130, 1.80), (.625, .60), fins=(.105, .27), bow=.10)
    for x in (.40, .515) if hi else (.455,): exhaust(c, (x, .370, 2.352-.28*(x-.36)), .054, wall=.0095)
    if hi: c.sheet(lambda u, v: (.34+.235*u, .300+.120*v, 2.235-.10*u), 1, 1, UND1, (0, 0, 1))
    # ---- antenna fin on the roof
    c.part('extra', (0, 1.13, .62)); y = lambda z: float(S.at(PLAN, [z], [0])[0, 1]); G = []
    for t in np.linspace(0, 1, 7 if hi else 3): z = .46+.36*t; h = .027*math.sin(math.pi*min(1, t*1.02)**2.3)**.9+.002; w = .008*math.sin(math.pi*(t*.9+.08))**.7; b = y(z)-.004; G.append([(-w, b, z), (-w*.75, b+h*.6, z+.02), (0, b+h, z+.03), (w*.75, b+h*.6, z+.02), (w, b, z)])
    c.loft(G, GLOSSB, mid=True, smooth=60)
    # ================================================= mirrors, wheels, inside
    c.part('mirrorR', (.785, .83, -.24)); mirror(c, (.925, .915, -.195), (.790, .835, -.235), w=.185, h=.095, d=.105)
    lip = lambda l: (lambda a: float(np.interp(a, np.linspace(-33, 213, len(l.P)), l.P[:, 0]))-.045)
    liner(c, ZF, RF, .400, .650, .9, lipx=lip(aF)); liner(c, ZR, RR, .418, .46, .92, a0=12, lipx=lip(aR))
    kw = dict(seg=50, rim=.80, spokes=11, twin=(0, 0), sweep=17, wide=(.040, .022, .030), n=5, face=Style('#b9bcc2', METAL, .85), side=Style('#1b1c20', METAL, .55), caliper=Style('#b9a06a', METAL, .7), curve=(.22, 2.6))
    wheel(c, 'wheelFR', TR/2, RF, ZF, .27, dish=.045, cal_at=0, **kw); wheel(c, 'wheelRR', TR/2, RR, ZR, .365, dish=.085, cal_at=180, **kw)
    beam(c, -2.10, .32, .55, .12); beam(c, 2.10, .46, .60, -.12); belly(c, (-2.0, 1.80), .80, .125, ZF, ZR, tuck=[(-1.85, -.97, .46), (.94, 1.80, .46)], box=(-.92, -.30), pipes=(.055,), ends=(-.35, 1.22))
    cabin(c, floor=.15, half=.66, dash=(-.40, -.02), top=.782, seat_z=.36, seat_x=.32, seat_y=.255, back=1.05, bench=False, shelf=(.98, 1.62, .80), lean=.50, tilt=24)
    drive(c, (-.32, .285, .36), (-.32, .747, .115), s=.95, lean=31, helmet='#e9eaec', accent='#c9a24a')
    edge = lambda l: (lambda z: float(l.z(z)[0])-.005)
    if hi: bay(c, -1.98, -.56, .22, .44, lambda z: float(np.interp(z, (-2.1, -1.8, -1.4, -.6), (.51, .57, .62, .72))), rim=edge(bL)); bay(c, 1.72, 2.12, .40, .50, lambda z: .79, rim=edge(tS), engine=False)
    c.meta.update(lamps=[[-.62, .53, -2.26], [.62, .53, -2.26]], tails=[[-.50, .76, 2.32], [.50, .76, 2.32]], exhaust=[[.457, .370, 2.33], [-.457, .370, 2.33]], tailLine=spots(t1, 7), lampLine=spots(Line(d1.P).part(.04, .97), 6))
    return c

def main():
    out = sys.argv[1]; t0 = time.time(); S = shape()
    if '--preview' in sys.argv:
        c = preview(S, arches=[(ZF, RF, .392), (ZR, RR, .410)]); c.r, c.r2, c.zF, c.zR, c.track = RF, RR, ZF, ZR, TR
        for z, r, w in ((ZF, RF, .27), (ZR, RR, .33)): c.part('wheelFR'); c.two.cyl(r, w, Style('#141414', RUBBER, .2), x=TR/2, y=r, z=z, axis='x', seg=48, bevel=.02); c.two.cyl(r*.77, .01, Style('#888888', METAL, .6), x=TR/2+w/2, y=r, z=z, axis='x', seg=48)
        m = c.done(); m.name = 'vesper'; it = m.finish(ao=False, n16=True); write_pack(out, [it]); print(m.meta['lo'], m.meta['hi'], f'{time.time()-t0:.1f} s'); return
    items = []
    for lo in ((False,) if '--fast' in sys.argv else (True,) if '--lo' in sys.argv else (False, True)):
        c = build(lo); m = c.done(); check(m, (1500, 2500) if lo else (25000, 40000)); m.name = 'vesper_lo' if lo else 'vesper'; items.append(m.finish(ao=False, n16=True) if '--noao' in sys.argv else pack(m, m.name)); print(f"  {m.name}: {len(items[-1]['P'])} corners, {m.meta['lo']} .. {m.meta['hi']}, {time.time()-t0:.1f} s")
    write_pack(out, items)
if __name__ == '__main__': main()
