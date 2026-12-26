"""RIVET: modern muscle coupe, built with kit C.   /opt/bvenv/bin/python tools/blender/kit_c_rivet.py <out.bin> [--preview]"""
import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit_c import *

ZF, ZR, RF, RR = -1.40, 1.38, .385, .405
def shape():
    return form(
        side=dict(wide=[(-2.3, .915), (-1.95, .935), (-1.4, .955), (-.9, .925), (-.3, .893), (.2, .895), (.8, .950), (1.38, .995), (1.85, .980), (2.3, .945)],
                  line=LINE, crisp=[(-2.2, .008), (-1.4, .006), (-.6, .012), (-.15, .06), (.25, .07), (.7, .015), (1.2, .006), (2.2, .008)], up=[(-2, 1.0), (-1.4, 1.2), (-.4, .55), (.4, .55), (1.0, 1.1), (1.38, 1.4), (2.2, 1.0)], upB=0.,
                  dn=[(-2.2, .08), (-1.4, .10), (-.3, .19), (.4, .19), (1.38, .12), (2.2, .10)], dnB=0.,
                  rock=([(-1.0, .915), (-.4, .905), (.3, .925), (.95, .975), (1.6, .97), (2.2, .80)], [(-1.0, .42), (.9, .30)], .014)),
        top=dict(mid=[(-2.33, .755), (-2.1, .805), (-1.8, .85), (-1.4, .892), (-.9, .932), (-.55, .955), (0, .96), (1.0, .985), (1.5, 1.015), (1.9, 1.0), (2.08, .998), (2.20, 1.022), (2.32, 1.055)],
                 edge=[(-2.3, .75), (-1.9, .835), (-1.4, .893), (-.9, .905), (-.4, .915), (.3, .925), (.8, .95), (1.3, .985), (1.8, .985), (2.08, .980), (2.20, 1.0), (2.32, 1.03)], pw=2.4,
                 dome=dict(h=[(-2.2, .004), (-1.8, .016), (-1.0, .026), (-.6, .016)], x=[(-2.2, .24), (-.6, .38)], slope=.35, k=.008)),
        nose=dict(prof=[(.10, -2.19), (.20, -2.28), (.32, -2.315), (.50, -2.322), (.66, -2.334), (.75, -2.342), (.84, -2.335)], bow=.19, pw=3.1, k=.07, ktop=.03, soft=.03),
        tail=dict(prof=[(.15, 2.04), (.30, 2.19), (.45, 2.265), (.64, 2.300, 's'), (.80, 2.300), (.95, 2.315), (1.06, 2.330)], bow=.13, pw=3.2, k=.05, soft=.03),
        house=dict(base=[(-.6, .80), (-.3, .775), (.3, .77), (.8, .745), (1.2, .69), (1.6, .60), (2.0, .48)], yb=.93, lean=[(0, .50), (.8, .54), (1.4, .75)], barrel=.12,
                   roof=[(-.1, 1.335), (.3, 1.362), (.55, 1.355), (.85, 1.312), (1.15, 1.225), (1.45, 1.105), (1.7, 1.01), (2.0, .92)], crown=.09, front=dict(z=-.54, y=.945, deg=27.5, bow=.28, arc=.12, len=.8),
                   rail=[(0, .04), (.8, .045), (1.4, .07)], head=.045, k=[(-.6, .03), (.6, .03), (.95, .06), (1.3, .12), (1.6, .10), (1.85, .01)], end=1.95),
        arches=[dict(z=ZF, y=RF, r=.42, a=.012, w=.035), dict(z=ZR, y=RR, r=.44, a=.012, w=.035)], blend=dict(shoulder=[(-2.2, .025), (-1.4, .032), (-.3, .04), (.5, .045), (1.3, .05), (2.2, .025)]))

GZ = (125/55, 122/55)      # depth of the flat grilles (a whole number of mesh cells, so the mesh is cut evenly)
def build(lo=False):
    S = shape(); c = Car('rivet', S, lo, r=RF, r2=RR, zF=ZF, zR=ZR, track=1.6); p = c.pen; hi = not lo; E = dict; cen = p.mid
    # ================================================= lines, all on the master shape
    zz = np.linspace(-2.35, 2.34, 260); ridge = p.snap(np.stack([S.width(zz, C(LINE)(zz)), C(LINE)(zz), zz], 1)[::6])
    jamb = E(gap=.002, roll=.07, lip=.0014); rub = E(gap=0, roll=.014, lip=.0014, st=RUB); deep = E(gap=0, roll=.066, lip=.005, st=GLOSSB); ink = E(gap=0, roll=.115, lip=.006, st=GLOSSB); pit = E(gap=0, roll=.06, lip=.006, st=GLOSSB)
    sill = p.side([(-1.2, .200), (0, .205), (1.2, .225)], 'fold'); dF = p.side([(-.585, .99), (-.61, .92), (-.70, .78), (-.765, .60), (-.775, .42), (-.74, .27), (-.72, .16)]); dR = p.side([(.70, 1.0), (.685, .90), (.65, .72), (.57, .50), (.47, .32), (.42, .16)])
    belt = p.plan([(.825, -.75), (.803, -.5), (.793, -.2), (.789, .2), (.782, .5), (.768, .75), (.75, .95)]); aF = p.arch(ZF, RF, .418); aR = p.arch(ZR, RR, .438)
    bL = p.plan([(.835, -2.33), (.825, -2.2), (.815, -1.9), (.808, -1.4), (.79, -.9), (.762, -.6), (.735, -.44), (.72, -.36)]); bF = p.plan([(-.02, -2.285), (.4, -2.262), (.68, -2.205), (.82, -2.13), (.95, -2.0)]); bR = p.plan([(-.02, -.625), (.35, -.595), (.62, -.525), (.80, -.44)])
    tong = p.plan([(.68, -.49), (.74, -.455), (.79, -.405), (.86, -.33)])
    wsB = p.plan([(-.02, -.525), (.35, -.497), (.60, -.425), (.76, -.355)], rub); wsS = p.plan([(.76, -.55), (.70, -.40), (.60, -.10), (.535, .10), (.50, .22)], rub); wsT = p.plan([(-.02, .145), (.3, .135), (.50, .105), (.65, .06)], rub)
    rgT = p.plan([(-.02, .80), (.3, .815), (.46, .85), (.60, .92)], rub); rgS = p.plan([(.46, .70), (.50, .90), (.535, 1.2), (.52, 1.42), (.47, 1.60)], rub); rgB = p.plan([(-.02, 1.53), (.3, 1.522), (.48, 1.495), (.6, 1.46)], rub)
    tF = p.plan([(-.02, 1.555), (.3, 1.547), (.5, 1.52), (.70, 1.46)]); tS = p.snap([(.60, 1.02, 1.40), (.64, 1.0, 1.55), (.72, .99, 1.8), (.765, .98, 2.05), (.785, .98, 2.20), (.79, .96, 2.26), (.79, .88, 2.27), (.785, .74, 2.24)])
    roofE = p.snap([(.60, 1.25, -.05), (.555, 1.315, .15), (.54, 1.345, .4), (.52, 1.325, .7), (.50, 1.27, .95), (.47, 1.2, 1.1)])
    lampT = p.snap([(-.02, .80, 2.33), (.4, .80, 2.32), (.75, .80, 2.26), (.90, .80, 2.12), (.965, .79, 1.93)], deep); lampB = p.snap([(-.02, .70, 2.33), (.4, .70, 2.32), (.75, .70, 2.26), (.90, .715, 2.12), (.965, .79, 1.93)], deep)
    rbL = p.snap([(1.0, .58, 1.70), (.98, .60, 1.82), (.95, .64, 1.98), (.92, .70, 2.08), (.90, .74, 2.12)]); rbB = p.snap([(-.02, .405, 2.26), (.36, .402, 2.24), (.62, .385, 2.21), (.80, .355, 2.14), (.93, .325, 1.95), (.97, .305, 1.6)], 'fold')
    fbB = p.snap([(-.02, .20, -2.29), (.4, .20, -2.27), (.75, .20, -2.17), (.92, .20, -1.95), (.93, .20, -1.6)], 'fold')
    hoodL = Loop(HOODV, [cen(-2.4, -.4), bR, bL.rev(), bF.rev()]); K = hoodL.legs[2].P[-1]      # K: where bonnet, wing and bumper meet
    wb = p.snap([(1.0, .60, -1.66), (.95, .625, -1.85), (.93, .66, -2.0), (.89, .73, -2.09), tuple(K), tuple(K+(-.04, .02, -.02))])
    slT = p.snap([(-.02, .672, -2.36), (.4, .672, -2.33), (.72, .685, -2.25), (.88, .70, -2.10), (.925, .712, -1.97)], deep); slB = p.snap([(-.02, .585, -2.36), (.4, .59, -2.33), (.70, .61, -2.25), (.87, .655, -2.11), (.925, .712, -1.97)], deep)
    inT = p.front([(-.02, .487), (.38, .482), (.60, .470)], ink); inS = p.front([(.50, .52), (.545, .44), (.60, .24), (.605, .19)], ink); inB = p.front([(-.02, .235), (.4, .235), (.68, .238)], ink)
    duct = p.snap([(.715, .47, -2.22), (.80, .49, -2.15), (.845, .49, -2.08, 's'), (.835, .37, -2.09), (.80, .265, -2.12, 's'), (.70, .26, -2.20, 's'), (.70, .36, -2.21), (.715, .47, -2.22)], pit)
    dloB = p.side([(-.40, .955), (0, .955), (.35, .962), (.7, .98), (.95, 1.005), (1.10, 1.045), (1.20, 1.11)], rub); dloT = p.side([(1.20, 1.07), (1.08, 1.155), (.92, 1.215), (.72, 1.262), (.48, 1.285), (.28, 1.265), (.10, 1.20), (-.10, 1.10), (-.25, 1.012), (-.40, .92)], rub)
    # ================================================= bonnet with a hole for the scoop, wing, door
    c.part('hood', (0, .95, -.63)); badge(c, FRONT, 0, .748); dome = p.plan([(.22, -2.3), (.235, -2.1), (.36, -.6), (.375, -.5)]); scF = p.plan([(-.02, -1.480), (.10, -1.468), (.24, -1.415)], rub); scS = p.plan([(.203, -1.50), (.197, -1.30), (.158, -.90), (.150, -.80)], rub); scR = p.plan([(-.02, -.862), (.2, -.862)], rub)
    hood = Loop(HOODV, [cen(-2.4, -1.40), scF, scS, scR.rev(), cen(-.90, -.4), bR, bL.rev(), bF.rev()]) if hi else hoodL; st1, st2 = (p.plan([(x-w, z) for x, z in ((.22, -2.3), (.235, -2.1), (.36, -.6), (.375, -.5))]) for w in (.058, .040)); c.panel(hood, PAINTS, rails=[st1, st2, (dome, .02)] if hi else [(dome, .02)], bands=[(0, 1, PAINT2S)] if hi else ())
    if hi: c.panel(hood, BLACK, off=-.03, flip=True, h=.3, turn=40)
    c.part('shell'); J = lambda l: l.edge(jamb); c.panel(Loop(FLANK, [bL, tong, J(belt.rev()), J(dF), sill.rev(), aF, wb]), PAINTS, rails=[(ridge, .016)])
    c.part('doorR', (.87, .631, -.78)); door = Loop(FLANK, [belt.rev(), dF, sill, dR.rev()]); hdl = p.side([(.36, .815), (.545, .825), (.56, .84), (.545, .853), (.36, .843), (.347, .829), (.36, .815)], 'thin')
    c.panel(door, PAINTS, rails=[(ridge, .03)], holes=[Loop(FLANK, [hdl])] if hi else ())
    if hi: c.panel(Loop(FLANK, [hdl]), PAINTS, off=.0015, h=.1); c.panel(door, TRIM, off=-.055, flip=True, h=.2, turn=40)
    # ================================================= roof, side with windows, boot lid
    c.part('shell'); roof = Loop(PLAN, [cen(0, .95), rgT, roofE.rev(), wsT.rev()]); c.panel(roof, CARB); dlo = Loop(FLANK, [dloB, dloT])
    flap = Line(S.ray(np.stack([np.zeros(41), .815+.062*np.sin(np.linspace(0, 2*np.pi, 41)), 1.90+.062*np.cos(np.linspace(0, 2*np.pi, 41))], 1), (1, 0, 0)), 'thin')
    side = Loop(FLANK, [J(belt), J(dR), sill, aR.rev(), rbL, lampB, lampT.rev(), tS.rev(), tF.rev(), cen(1.7, 1.4), rgB, rgS.rev(), rgT, roofE.rev(), wsS.rev(), tong]); c.panel(side, PAINTS, holes=[dlo]+([Loop(FLANK, [flap])] if hi else []), rails=[(ridge, .016)], h=.082, turn=11)
    if hi: c.panel(Loop(FLANK, [flap]), PAINTS, h=.07)
    c.part('trunk', (0, 1.02, 1.42)); lid = Loop(DECK, [Line(np.concatenate([cen(1.4, 2.27).P, p.midrear(1.0, .72).P]), 'sym'), lampT, tS.rev(), tF.rev()]);
    tsp = p.plan([(-.02, 2.135), (.4, 2.125), (.70, 2.09), (.86, 2.06)]); lsp = p.snap([(-.02, .945, 2.33), (.4, .945, 2.32), (.75, .945, 2.27), (.90, .945, 2.2)]); crest = p.snap([(-.02, 1.045, 2.325), (.4, 1.04, 2.315), (.70, 1.02, 2.28), (.86, 1.0, 2.24)])
    c.panel(Loop(DECK, [cen(1.4, 2.25), tsp, tS.rev(), tF.rev()]), PAINTS); c.panel(Loop(CREST, [p.midrear(1.0, .72), lampT, tS.rev(), lsp.rev()]), PAINTS)
    if hi: c.panel(lid, BLACK, off=-.03, flip=True, h=.3, turn=40)
    duck = Loop(CREST, [p.midto(CREST, (1.0, 2.05), (.90, 2.32)), lsp, tS.rev(), tsp.rev()])
    if hi: c.panel(Loop(CREST, [Line(l.P, 'sym' if l.e == 'sym' else 'none') for l in duck.legs]), BLACK, off=-.02, h=.2, turn=25)
    c.part('spoiler', (0, .95, 2.05)); c.panel(duck, PAINTS, rails=[(crest, .014)], turn=10, h=.055, hv=.07)
    # ================================================= bumpers with their recesses
    c.part('bumperF', (-.92, .36, -1.95)); fr = Loop(NOSE, [p.midfront(.85, .62), slT, slB.rev(), p.midfront(.62, .40), inT, inS, inB.rev(), p.midfront(.26, .15), fbB, aF.rev(), wb, bF.rev()]); brow = p.snap([(-.02, .752, -2.345), (.4, .752, -2.335), (.72, .755, -2.26), (.87, .755, -2.13), (.90, .75, -2.05)]); chin = p.snap([(-.02, .525, -2.33), (.5, .525, -2.31), (.80, .56, -2.18), (.92, .60, -1.98)]); c.panel(fr, PAINTS, holes=[Loop(NOSE, [duct])] if hi else (), rails=[chin, brow] if hi else (), h=.08)
    mouth = Loop(NOSE, [p.midfront(.60, .15), inB, inS.rev(), inT.rev()]); c.bed(Loop(NOSE, [duct]), GLOSSB if hi else BLACK, .058 if hi else -.004)
    if hi:
        c.sheet(lambda u, v: (.64*u, .21+.30*v, -GZ[1]), 3, 1, GRILL, (0, 0, -1))
        for y, d in ((.315, .030), (.400, .030)): c.bead(p.front([(0, y), (.40, y), (.575-(y-.24)*.2, y-.002)]), [(-.007, -.030), (-.005, .0), (.005, .0), (.007, -.030)], GLOSSB, off=-d, smooth=30, caps=(False, True))
        for k in range(3): a, b = p.snap([(.715+k*.034, .285, -2.2+k*.03), (.735+k*.034, .465, -2.2+k*.03)]).P[[0, -1]]; n = S.normal(np.array([a, b])); c.grid([[a-n[0]*.012, b-n[1]*.012], [a-n[0]*.055, b-n[1]*.055]], GLOSSB, out=(-1, 0, -.3)); c.grid([[a-n[0]*.012+(.004, 0, 0), b-n[1]*.012+(.004, 0, 0)], [a-n[0]*.055+(.004, 0, 0), b-n[1]*.055+(.004, 0, 0)]], GLOSSB, out=(1, 0, .3))
    else: c.bed(mouth, BLACK, .05)
    c.part('bumperR', (-.92, .42, 1.95)); plT = p.rear([(-.02, .600), (.45, .600)], ink); plS = p.rear([(.300, .64), (.335, .55), (.405, .36)], ink); vent = p.snap([(.835, .56, 2.21), (.885, .575, 2.13), (.905, .565, 2.08, 's'), (.90, .45, 2.05), (.885, .37, 2.03, 's'), (.845, .385, 2.10), (.825, .47, 2.18), (.835, .56, 2.21)], pit)
    plT.e = plS.e = E(gap=0, roll=.026, lip=.004, st=PAINTS)
    edgeR = p.snap([(-.02, .64, 2.32), (.4, .64, 2.31), (.75, .645, 2.25), (.88, .655, 2.14), (.95, .665, 1.95)]); rr = Loop(TAILV, [p.midrear(.75, .57), plT, plS, rbB, aR, rbL, lampB.rev()]) if hi else Loop(TAILV, [p.midrear(.75, .30), rbB, aR, rbL, lampB.rev()]); c.panel(rr, PAINTS, rails=[(edgeR, .012)] if hi else (), holes=[Loop(TAILV, [vent])] if hi else ())
    if hi: c.bed(Loop(TAILV, [p.midrear(.70, .35), rbB, plS.rev(), plT.rev()]), GLOSSB, .026); c.bed(Loop(TAILV, [vent]), GLOSSB, .058); guide(c, p.snap([(.865, .45, 2.15), (.875, .53, 2.15)]), .022, .008, -.045, Style('#7a0f12', TAIL, .7, .05))
    q, n = c.on(REAR, 0, .515, -.016); plate(c, (0, .515, q[2]+(0 if hi else .024)), 'TLC 086', rx=-math.asin(n[1]))
    # ================================================= lamps
    c.part('lights', (0, .62, -2.25)); slot = Loop(NOSE, [p.midfront(.70, .55), slB, slT.rev()]); lx = p.front([(.445, .52), (.425, .76)], 'none'); c.bed(slot, GLOSSB, .053); tail = Loop(TAILV, [p.midrear(.85, .65), lampB, lampT.rev()]); c.bed(tail, GLOSSB, .045)
    d1 = p.snap([(.47, .612, -2.32), (.70, .632, -2.25), (.85, .672, -2.12), (.905, .705, -2.02)]); guide(c, d1, .010, .014, -.018, HEADS); d2 = p.snap([(.735, .672, -2.24), (.80, .681, -2.18), (.86, .694, -2.11), (.905, .708, -2.02)]); hi and guide(c, d2, .006, .010, -.016, HEADS)
    if hi:
        for x in (.545, .655): q, n = c.on(FRONT, x, .648+.02*(x-.5), -.036); projector(c, q, .021, n*(.5, .5, 1)+(0, 0, -.6))
        c.panel(Loop(NOSE, [lx, slT, slB.rev()]), LENSS, off=-.001, h=.12); c.sheet(lambda u, v: (.445*u, .575+.115*v, -GZ[0]), 2, 1, GRILL, (0, 0, -1))
    t1 = p.snap([(.13, .775, 2.33), (.4, .775, 2.32), (.75, .777, 2.26), (.90, .782, 2.12), (.945, .788, 2.0)]); t2 = p.snap([(.30, .727, 2.33), (.5, .727, 2.31), (.75, .73, 2.26), (.89, .747, 2.13), (.945, .786, 2.0)]); guide(c, t1, .012, .014, -.014, TAILS)
    if hi: guide(c, t2, .009, .012, -.016, TAILS); c.panel(tail, LENSS, off=-.001, h=.14); q, n = c.on(REAR, 0, .75, -.030); text(c, 'RIVET', .040, (0, .735, q[2]), CHROME)
    # ================================================= glass with its black print, wipers
    c.part('glassRt'); I = c.frame(dlo, .020, GLOSSB, -.004); c.panel(I, PANE, off=-.005 if hi else -.014, h=.13, turn=9); pB = [p.side([(z, .90), (z+.02, 1.32)]) for z in (.600, .655)]
    if hi: c.panel(Loop(FLANK, [dloB, pB[1], dloT, pB[0].rev()]), GLOSSB, off=-.003, h=.12)
    c.part('glassF'); wl = Loop(HOODV, [cen(-.6, .2), wsT, wsS.rev(), wsB.rev()]); I = c.frame(wl, .030, GLOSSB, -.004); c.panel(I, PANE, off=-.005 if hi else -.014, h=.13, turn=9)
    c.part('glassR'); rl = Loop(DECK, [cen(.7, 1.6), rgB, rgS.rev(), rgT.rev()]); I = c.frame(rl, .035, GLOSSB, -.004); c.panel(I, PANE, off=-.005 if hi else -.014, h=.13, turn=9)
    c.part('shell'); c.panel(Loop(HOODV, [cen(-.75, -.4), wsB, wsS.rev(), bR.rev()]), BLACK, off=-.008, h=.13)
    if hi:
        c.one.part = 0; wiper(c, (-.42, .94, -.50), (.10, 1.10, -.22)); wiper(c, (.12, .945, -.55), (.52, 1.08, -.16))
        low = p.snap([(.80, .945, -.50), (.78, .95, .2), (.74, .97, .8), (.66, 1.02, 1.2), (.50, 1.07, 1.46), (.42, 1.07, 1.52)]); c.panel(Loop(FLANK, [low, rgS.rev(), rgT, roofE.rev(), wsS.rev()]), TRIM, off=-.024, flip=True, h=.2, turn=40, holes=[dlo]); c.panel(roof, LINING, off=-.03, flip=True, h=.25, turn=40)
    # ================================================= black aero parts
    c.part('bumperF'); slab(c, Line(fbB.P).part(0, .86), [(-.10, .004), (-.008, .006), (-.004, -.024), (.040, -.034), (.048, -.040), (.040, -.047), (-.10, -.050)], CARB, taper=lambda t: 1-.95*max(0, (t-.7)/.3)**2)
    c.part('shell'); sk = p.side([(-.97, .20), (0, .205), (.90, .222)]); slab(c, sk, [(-.08, .004), (-.006, .006), (-.004, -.020), (.026, -.030), (.034, -.040), (.026, -.050), (-.08, -.055)], CARB)
    c.part('bumperR')
    if hi:
        g = Line(rbB.P).part(0, .70); c.sheet(lambda u, v: (lambda a: (max(0, a[0]*(1-.06*v)), a[1]+.012+(.153-a[1])*v, a[2]-.022-.50*v))(g.at(u)[0]), 8, 3, BLACK, (0, -.4, 1), smooth=60)
        for x in (.09, .24, .39): fin(c, x, [(1.80, .155), (1.97, .158), (2.045, .182), (2.200-.05*x, .362), (2.192-.05*x, .382), (2.10, .382)], .010)
    else: c.sheet(lambda u, v: (.78*u, .40-.10*u*u-.22*v, 2.20-.14*u*u-.2*v), 4, 1, BLACK, (0, -.2, 1))
    for x in (.505, .615) if hi else (.56,): exhaust(c, (x, .322, 2.205-.16*(x-.505)), .045)
    # ---- scoop on the engine, sticks out through the bonnet
    c.part('extra', (0, .97, -1.05)); scoop(c, PLAN, -1.43, -.865, .195, .150, .046)
    # ================================================= mirrors, wheels, liners, inside
    c.part('mirrorR', (.779, .895, -.42)); mirror(c, (.915, .995, -.36), (.795, .935, -.40), w=.21, h=.13)
    lip = lambda l: (lambda a: float(np.interp(a, np.linspace(-33, 213, len(l.P)), l.P[:, 0]))-.045)
    liner(c, ZF, RF, .425, .46, .9, lipx=lip(aF)); liner(c, ZR, RR, .445, .46, .92, lipx=lip(aR))
    wheel(c, 'wheelFR', .80, RF, ZF, .27, dish=.05, cal_at=0); wheel(c, 'wheelRR', .80, RR, ZR, .33, dish=.085, cal_at=180)
    beam(c, -2.16, .43, .60, .12); beam(c, 2.14, .50, .62, -.12); under(c, (-2.0, 1.84), .80, tuck=[(-1.85, -.95, .46), (.90, 1.85, .46)]); cabin(c)
    edge = lambda l: (lambda z: float(l.z(z)[0])-.005)
    if hi: bay(c, -2.12, -.60, .36, .56, lambda z: float(np.interp(z, (-2.1, -1.8, -1.4, -.6), (.74, .80, .825, .86))), rim=edge(bL)); bay(c, 1.50, 2.20, .48, .56, lambda z: .90, rim=edge(tS), engine=False)
    c.meta.update(lamps=[[-.62, .645, -2.30], [.62, .645, -2.30]], tails=[[-.50, .75, 2.32], [.50, .75, 2.32]], exhaust=[[.56, .322, 2.21], [-.56, .322, 2.21]])
    return c

LINE = [(-2.3, .705), (-2.0, .768), (-1.4, .840), (-.9, .842), (-.3, .825), (.2, .825), (.6, .848), (1.0, .888), (1.4, .915), (1.9, .912), (2.3, .895)]
def main():
    out = sys.argv[1]; t0 = time.time(); S = shape()
    if '--lo' in sys.argv: c = build(True); m = c.done(); m.name = 'rivet'; print(m.tris(), 'tris'); write_pack(out, [m.finish(ao=False, n16=True)]); return
    if '--preview' in sys.argv:
        c = preview(S); c.r, c.r2, c.zF, c.zR, c.track = RF, RR, ZF, ZR, 1.6
        for z, r, w in ((ZF, RF, .27), (ZR, RR, .33)): c.part('wheelFR'); c.two.cyl(r, w, Style('#141414', RUBBER, .2), x=.80, y=r, z=z, axis='x', seg=48, bevel=.02); c.two.cyl(r*.77, .01, Style('#888888', METAL, .6), x=.80+w/2, y=r, z=z, axis='x', seg=48)
        m = c.done(); m.name = 'preview'; it = m.finish(ao=False, n16=True); write_pack(out, [it]); print(m.meta['lo'], m.meta['hi'], f'{time.time()-t0:.1f} s'); return
    items = []
    for lo in ((False,) if '--fast' in sys.argv else (False, True)):
        c = build(lo); m = c.done(); check(m, (1500, 2500) if lo else (25000, 40000)); m.name = 'rivet_lo' if lo else 'rivet'; items.append(m.finish(ao=False, n16=True) if '--noao' in sys.argv else pack(m, m.name)); print(f"  {m.name}: {len(items[-1]['P'])} corners, {m.meta['lo']} .. {m.meta['hi']}, {time.time()-t0:.1f} s")
    write_pack(out, items)
if __name__ == '__main__': main()
