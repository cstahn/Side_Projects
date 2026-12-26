"""SWITCHBLADE: flat mid-engined wedge, built with kit C.   /opt/bvenv/bin/python tools/blender/car_switchblade.py <out.bin> [--preview] [--fast] [--noao] [--lo]"""
import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit_c import *
from kit_c import _d

ZF, ZR, RF, RR, TR = -1.36, 1.40, .345, .375, 1.66
LINE = [(-2.46, .150), (-2.2, .315), (-1.95, .505), (-1.7, .660), (-1.36, .748), (-.9, .730), (-.3, .680), (.3, .690), (.9, .765), (1.4, .825), (2.0, .850), (2.36, .850)]
WXP = [(-2.45, .70), (-1.8, .650), (-1.36, .640), (-.9, .665), (-.3, .72), (.2, .74), (.7, .775), (1.1, .805), (1.4, .815), (2.0, .805), (2.38, .790)]
def shape():
    return form(
        side=dict(wide=[(-2.46, .930), (-2.1, .965), (-1.36, .990), (-.9, .950), (-.2, .905), (.3, .925), (.9, .995), (1.4, 1.022), (1.9, 1.0), (2.36, .955)],
                  line=LINE, crisp=[(-2.4, .008), (-1.36, .006), (-.3, .008), (.3, .008), (1.3, .006), (2.3, .006)], up=[(-2.2, .5), (-1.36, .55), (-.4, .60), (.4, .65), (1.0, .85), (1.4, .95), (2.2, .85)],
                  dn=[(-2.2, .05), (-1.36, .05), (-.9, .13), (-.3, .30), (.4, .30), (1.0, .14), (1.4, .05), (2.2, .10)],
                  rock=([(-2.0, .50), (-1.55, .76), (-1.0, .945), (-.3, .915), (.3, .965), (.9, 1.012), (1.6, .97), (2.2, .80)], [(-1.0, .85), (-.3, .55), (.3, .42), (.9, .20), (1.3, .40), (2.2, .60)], .008)),
        top=dict(mid=[(-2.48, .125), (-2.2, .200), (-1.8, .315), (-1.36, .450), (-1.0, .560), (-.7, .650), (-.3, .72), (.4, .78), (1.0, .82), (1.5, .845), (2.0, .855), (2.2, .862), (2.38, .885)],
                 edge=[(-2.48, .125), (-2.2, .205), (-1.8, .325), (-1.36, .465), (-1.0, .575), (-.7, .660), (-.3, .71), (.4, .755), (1.0, .845), (1.5, .880), (2.0, .875), (2.2, .878), (2.38, .895)], pw=3.0,
                 wing=dict(x=WXP, y=[(-2.46, .125), (-2.25, .290), (-2.05, .455), (-1.8, .650), (-1.55, .768), (-1.30, .806), (-.9, .790), (-.4, .730), (.1, .64), (.45, .66), (.75, .775), (1.05, .872), (1.35, .928), (1.7, .932), (2.1, .918), (2.38, .912)], r=[(-2.3, .02), (-1.36, .012), (-1.0, .016), (-.6, .07), (-.3, .08), (.8, .08), (1.3, .045), (2.3, .035)], inn=[(-2.4, .5), (-1.9, 1.15), (-1.36, 1.35), (-.8, 1.0), (-.3, .5), (.8, .35), (1.3, .42), (2.3, .30)], out=[(-2.4, .05), (-1.8, .20), (-1.36, .20), (-.4, .25), (.2, .3), (1.3, .30), (2.3, .22)], k=[(-1.2, .012), (-.9, .018), (-.6, .035), (-.2, .04), (.2, .012), (.6, .006), (1.0, .02), (2.3, .02)])),
        nose=dict(prof=[(.02, -2.38), (.08, -2.44), (.125, -2.458, 's'), (.16, -2.44), (.22, -2.38)], bow=.17, pw=3.6, k=.010, soft=.010),
        floor=.0, tail=dict(prof=[(.10, 2.03), (.18, 2.14), (.30, 2.235), (.44, 2.295), (.62, 2.325, 's'), (.76, 2.325), (.86, 2.350), (.93, 2.372)], bow=.10, pw=4.0, k=.03, soft=.02),
        house=dict(base=[(-.9, .735), (-.4, .735), (.1, .725), (.6, .665), (1.0, .580), (1.5, .46), (2.0, .34)], yb=.725, lean=[(-.4, .72), (.3, .74), (.9, .85), (1.5, 1.0)], barrel=.06,
                   roof=[(-.3, 1.0), (.0, 1.020), (.22, 1.024), (.5, 1.008), (.9, .966), (1.3, .920), (1.7, .880), (2.1, .845), (2.4, .82)], crown=.06, front=dict(z=-1.02, y=.590, deg=24.5, bow=.34, arc=.05, len=1.1),
                   rail=[(0, .018), (.8, .02), (1.5, .03)], head=.035, k=[(-.95, .014), (-.7, .028), (-.4, .035), (-.1, .02), (.5, .02), (.95, .03), (1.4, .05), (1.9, .01)], end=2.1),
        blend=dict(shoulder=[(-2.2, .02), (-1.36, .022), (-.3, .03), (.5, .03), (1.3, .03), (2.2, .018)]))


NV = View(_d(28, 40), (1, 0, 1)); WINGV = View(_d(90, 52), (0, 0, 1)); INV = View((-.55, .835, 0), (0, 0, 1)); TV = View(_d(140, 18), (1, 0, -1))      # nose, wings outside and inside, tail
WX = C(WXP); LIGHTE = Style('#a9aeb6', METAL, .72)      # thin edges that catch the lamps of the street
CARB = Style('#6c737e', MATTE, .70)      # satin graphite, one step lighter than the steel blue paint: wing, roof, blades and floor stand out from the body (the CARBON kind is always near black)
VANE = Style('#565c66', MATTE, .62)
EDGEP = [(-.0048, -.004), (-.0032, .0040), (.0032, .0040), (.0048, -.004)]      # section of an edge: 9 mm wide, shaded as if it had a radius of 4 mm
def drive(c, seat, wheel, s=1.0, helmet='#e9eaec', **k):
    import dummy; c.part('shell'); x, y, z = seat
    if c.lo:       # far away: a helmet over a dark coat
        c.rbox((x, y+.33*s, z+.22*s), (.44*s, .50*s, .24*s), CLOTH, .05, 0, rot=(.5, 0, 0), mid=True); c.lathe([(-.13*s, .09*s), (-.05*s, .15*s), (.05*s, .15*s), (.12*s, .09*s), (.14*s, 0)], 8, Style(helmet, CABIN_K, .6), (x, y+.69*s, z+.31*s), (0, 1, 0), mid=True, smooth=60); return
    for P, N, I, st in dummy.parts(seat, wheel, s=s, helmet=helmet, legs=False, **k): c.soup(P, N, I, st, mid=True)
def build(lo=False):
    S = shape(); c = Car('switchblade', S, lo, r=RF, r2=RR, zF=ZF, zR=ZR, track=TR); c.round = 0.62; p = c.pen; hi = not lo; E = dict; cen = p.mid
    jamb = E(gap=.002, roll=.07, lip=.0014); rub = E(gap=0, roll=.014, lip=.0014, st=RUB); deep = E(gap=0, roll=.050, lip=.004, st=GLOSSB); pit = E(gap=0, roll=.055, lip=.005, st=GLOSSB); seam = E(gap=0, roll=.008, lip=.0006); wide = E(gap=0, roll=.09, lip=.005, st=GLOSSB)
    top = lambda x, z, dy=0.: (x, float(S.height(np.array(x), np.array(z)))+dy, z)
    # ================================================= lines
    zz = np.linspace(-2.42, 2.34, 280); LC = C(LINE); ridge = p.snap(np.stack([S.width(zz, LC(zz)), LC(zz), zz], 1)[::6]); zc = np.linspace(-2.40, -.44, 120); crest = Line(S.snap(np.array([top(float(WX(z))-.004, z) for z in zc])), seam); crO = Line(S.snap(np.array([top(float(WX(z))+.014, z) for z in zc]))); crI = Line(S.snap(np.array([top(float(WX(z))-.022, z) for z in zc])))
    sill = p.side([(-1.2, .135), (0, .135), (1.2, .150)], 'fold'); aF = p.arch(ZF, RF, .374, a0=-37, a1=226); aR = p.arch(ZR, RR, .410, a0=-37, a1=217)
    dF = p.side([(-.595, .83), (-.62, .76), (-.72, .60), (-.765, .47), (-.75, .32), (-.70, .18), (-.69, .08)]); dR = p.side([(.51, .84), (.495, .75), (.44, .61), (.37, .46), (.31, .30), (.285, .08)])
    belt = p.plan([(.825, -.95), (.800, -.72), (.780, -.50), (.764, -.2), (.752, .1), (.730, .35), (.695, .62)])
    # the valley between the shovel (then the windscreen) and the inner face of the wing: where the height bends most across, looked up on the shape itself
    vz = np.linspace(-2.10, -.56, 48); vx = np.linspace(.30, .74, 111); Y = S.at(PLAN, np.repeat(vz, 111), np.tile(vx, 48))[:, 1].reshape(48, 111); d2 = Y[:, 6:]-2*Y[:, 3:-3]+Y[:, :-6]; V = vx[3:-3][d2.argmax(1)]; g = np.exp(-.5*(np.arange(-6, 7)/2.2)**2); g /= g.sum(); V = np.convolve(np.pad(V, 6, mode='reflect', reflect_type='odd'), g, 'valid')
    if '-v' in sys.argv: print('valley', [(round(float(a), 2), round(float(b), 3)) for a, b in zip(vz[::4], V[::4])])
    bL = p.plan([(.52, -2.42), (.50, -2.25)]+[(float(a), float(b)) for a, b in zip(V[1:], vz[1:])]+[(.700, -.535), (.725, -.50)]); vE = lambda e: Line(bL.P[bL.P[:, 2] > -1.05], e); slim = E(gap=.004, roll=.012, lip=.001); bF = p.plan([(-.02, -2.075), (.25, -2.065), (.42, -2.035), (.60, -1.98)]); bR = p.plan([(-.02, -1.010), (.25, -.990), (.40, -.945), (.50, -.90), (.60, -.85)])
    wsE = p.plan([(-.02, -.950), (.25, -.926), (.39, -.862), (.480, -.775), (.535, -.68), (.560, -.58), (.558, -.46), (.542, -.32), (.498, -.10), (.458, .04), (.435, .12)], rub); wsT = p.plan([(-.02, .040), (.25, .030), (.42, .005), (.56, -.035)], rub)
    tong = p.snap([(.655, .755, -.590), (.695, .755, -.550), (.735, .75, -.515), (.785, .74, -.46), (.84, .72, -.39)])
    dloB = p.side([(-.52, .768), (-.4, .765), (-.2, .765), (.1, .773), (.35, .792), (.58, .82)], rub); dloR = p.side([(.555, .775), (.50, .835), (.41, .915), (.345, .985)], rub); dloT = p.side([(.42, .958), (.22, .962), (.02, .950), (-.15, .915), (-.31, .856), (-.42, .808), (-.52, .755)], rub)
    cut = p.snap([(.42, 1.0, .20), (.475, .985, .255), (.53, .965, .310), (.575, .94, .362), (.61, .91, .41)], 'thin')
    roofE = p.snap([(.44, 1.0, -.03), (.485, .985, .04), (.48, .985, .25), (.455, .97, .45), (.425, .94, .62), (.40, .92, .75)])
    rgT = p.plan([(-.02, .585), (.25, .592), (.38, .610), (.52, .65)], rub); rgS = p.plan([(.425, .50), (.405, .75), (.372, 1.0), (.35, 1.12)], rub); rgB = p.plan([(-.02, 1.035), (.25, 1.028), (.45, 1.00)], rub)
    tF = p.plan([(-.02, 1.085), (.25, 1.078), (.42, 1.05), (.62, .99)]); tS = p.plan([(.495, .96), (.515, 1.10), (.545, 1.5), (.575, 1.85), (.60, 2.20)]); tR = p.plan([(-.02, 2.120), (.4, 2.118), (.72, 2.11)])
    # tail: a dark mesh opening under a sharp edge
    rcT = p.snap([(-.02, .868, 2.36), (.4, .868, 2.36), (.7, .867, 2.34), (.86, .862, 2.31), (.945, .855, 2.24)], deep); rcS = p.snap([(.90, .90, 2.29), (.925, .85, 2.27), (.945, .74, 2.24), (.930, .61, 2.23), (.885, .532, 2.23), (.80, .490, 2.23), (.66, .464, 2.245), (.4, .456, 2.255), (-.02, .455, 2.26)], deep)
    rbL = p.snap([(1.02, .60, 1.74), (1.01, .60, 1.95), (.97, .605, 2.15), (.930, .610, 2.235), (.90, .615, 2.27)]); rbB = p.snap([(-.02, .376, 2.26), (.50, .376, 2.25), (.63, .382, 2.24), (.72, .412, 2.22), (.82, .444, 2.18), (.92, .456, 2.10), (.975, .455, 1.96), (.99, .448, 1.80), (1.0, .44, 1.70), (1.0, .43, 1.62)], E(gap=0, roll=.060, lip=.005, st=GLOSSB))
    # nose
    hoodL = Loop(HOODV, [cen(-2.45, -.8), bR, bL.rev(), bF.rev()]); K = hoodL.legs[2].P[-1]
    wb = p.snap([(1.0, .44, -1.68), (.985, .56, -1.725), (.960, .645, -1.755), (.80, .655, -1.80), (.650, .62, -1.85), (.55, .46, -1.94), tuple(K), tuple(K+(-.05, -.01, -.02))])
    fbB = p.snap([(-.02, .138, -2.43), (.4, .138, -2.42), (.70, .138, -2.37), (.85, .136, -2.30), (.930, .125, -2.19), (.965, .105, -2.05), (.97, .085, -1.85), (.97, .075, -1.6)], E(gap=0, roll=.03, lip=.005))
    L0 = np.array([top(x, z) for x, z in ((.705, -2.205), (.785, -2.130), (.865, -2.035), (.930, -1.915))]); L1 = np.array([top(x, z) for x, z in ((.705, -2.205), (.745, -2.095), (.820, -1.970), (.910, -1.835))])
    lmB, lmT = p.snap([tuple(q) for q in L0], deep), p.snap([tuple(q) for q in L1], deep); lmO = p.snap([(.940, .50, -1.955), tuple(L0[-1]), tuple(L1[-1]), (.903, .64, -1.795)], deep); lamp = Loop(NV, [lmB, lmO, lmT.rev()])
    yy = np.linspace(.20, .62, 85); zv = np.linspace(-1.12, .62, 40); XX = S.width(np.repeat(zv, 85), np.tile(yy, 40)).reshape(40, 85); val = p.side([(float(z), float(yy[x.argmin()])) for z, x in zip(zv, XX)][::3])      # the valley above the sill
    def edge_(l, st=LIGHTE, step=.12, off=.0022): c.bead(l, EDGEP, st, off=off, smooth=80, step=step, turn=9, caps=False) if hi else None      # a rolled edge in bright metal: a thin line of light in any weather
    # ================================================= the shovel: hood with two outlets, folded wings with an inner face in the second colour
    c.part('hood', (0, .59, -.98)); no = p.plan([(.040, -1.330), (.20, -1.325), (.335, -1.290, 's'), (.320, -1.215, 's'), (.19, -1.235), (.040, -1.240, 's'), (.040, -1.330)], pit); nz = Loop(HOODV, [no])
    c.panel(hoodL, PAINTS, holes=[nz] if hi else (), h=.08); c.bed(nz, BLACK, .055 if hi else -.003)
    if hi: c.panel(hoodL, BLACK, off=-.03, flip=True, h=.3, turn=40)
    if hi:
        for z in (-1.300, -1.270): c.bead(p.plan([(.045, z), (.32, z+.022)]), [(-.004, -.045), (.012, -.008), (.016, -.008), (.004, -.045)], GLOSSB, up=(0, 0, 1), smooth=20)
    c.part('shell'); J = lambda l: l.edge(jamb); wo = Loop(WINGV, [crest, tong, J(belt.rev()), J(dF), sill.rev(), aF, wb]); wi = Loop(INV, [bL, crest.rev(), wb])
    lv = []
    if hi:
        for i in range(3): z = -1.50+i*.115; lv.append(Loop(WINGV, [p.plan([(.735, z), (.865, z+.030), (.880, z+.045), (.865, z+.068), (.735, z+.040), (.725, z+.018), (.735, z)], pit)]))
    c.panel(wo, PAINTS, rails=[(val, .014), (ridge, .014), crO], holes=lv, h=.09, turn=14); c.panel(wi, PAINT2S, rails=[crI], h=.09, turn=14)
    for l in lv: c.bed(l, BLACK, .05)
    edge_(crest.part(.02, .985))
    c.part('doorR', (.905, .542, -.66)); DE = E(gap=.002, roll=.054, lip=.0014); door = Loop(FLANK, [belt.rev().edge(DE), dF.edge(DE), sill.edge(DE), dR.rev().edge(DE)]); 
    hdl = p.side([(.20, .655), (.37, .672), (.385, .684), (.37, .694), (.20, .678), (.187, .667), (.20, .655)], 'thin'); c.panel(door, PAINTS, rails=[(val, .014), (ridge, .014)], holes=[Loop(FLANK, [hdl])] if hi else (), h=.088, turn=14)
    if hi: c.panel(Loop(FLANK, [hdl]), PAINTS, off=.0015, h=.1); doorcard(c, door, (-.54, .33), (.36, .62), arm=(-.32, .10, .47), spk=(-.50, .30), grip=(-.52, -.34, .60), soft=Style('#b23a34', CABIN_K, .2), r=.065)
    # ================================================= side with intake, carbon roof, black pillar
    aperture(c, dF, dR, .56, (.150, .66)); c.part('shell'); dlo = Loop(FLANK, [dloB, dloR, dloT]); it = Loop(FLANK, [p.side([(.545, .535), (.68, .598), (.82, .642), (.965, .668)], wide), p.side([(.94, .70), (.968, .62), (.955, .50), (.905, .40)], wide), p.side([(.955, .452), (.82, .462), (.67, .498), (.545, .535)], wide)])
    side = Loop(FLANK, [J(belt), J(dR), sill, aR.rev(), rbL, rcS.rev().edge('shut') if False else p.snap([(.930, .610, 2.235), (.945, .74, 2.24), (.930, .84, 2.265), (.92, .88, 2.28)], deep), rcT.rev(), cen(2.37, 2.10), tR, tS.rev(), tF.rev(), cen(1.10, 1.02), rgB, rgS.rev(), rgT, roofE.rev(), cut, dloT.rev(), dloR.rev(), dloB.rev(), tong])
    c.panel(side, PAINTS, rails=[(ridge, .014)], holes=[it], h=.095, turn=14); c.bed(it, GRILL if hi else DARK, .085 if hi else .004)
    if hi:
        for l in it.legs: edge_(Line(l.P), step=.16)
        for t in (.25, .50, .75): a, b = np.array(it.legs[0].at(t)[0]), np.array(it.legs[2].at(1-t)[0]); m = .5*(a+b); n = S.normal(np.array([a, m, b])); q = np.array([a, m, b]); c.grid([q-n*.008, q-n*.085], VANE, out=(0, 0, -1)); c.grid([q-n*.008+(0, 0, .005), q-n*.085+(0, 0, .005)], VANE, out=(0, 0, 1)); c.grid([q-n*.008+(0, 0, -.002), q-n*.008+(0, 0, .007)], LIGHTE, out=(1, 0, 0))
    c.panel(Loop(HOODV, [cen(-1.05, -.85), wsE, roofE.edge('thin'), cut, dloT, tong.rev(), vE(slim).rev(), bR.rev()]), GLOSSB, h=.10); roof = Loop(PLAN, [cen(0, .7), rgT, roofE.rev(), wsT.rev()]); c.panel(roof, CARB, h=.11)
    # ================================================= engine lid with louvres
    c.part('trunk', (0, .92, 1.09)); lid = Loop(DECK, [cen(1.0, 2.2), tR, tS.rev(), tF.rev()]); hole = Loop(DECK, [p.plan([(.02, 1.155), (.40, 1.150)], pit), p.plan([(.395, 1.12), (.385, 1.5), (.33, 1.98)], pit), p.plan([(.40, 1.900), (.02, 1.905)], pit), p.plan([(.030, 2.0), (.030, 1.10)], pit)])
    c.panel(lid, PAINTS, holes=[hole] if hi else ()); c.bed(hole, DARK, .07 if hi else -.012)
    if hi:
        c.panel(lid, BLACK, off=-.075, flip=True, h=.3, turn=40)
        for i in range(6): z = 1.185+i*.118; x = float(np.interp(z, (1.15, 1.5, 1.9), (.392, .384, .345))); c.bead(p.plan([(.031, z+.012), (.2, z+.012), (x, z)]), [(-.040, -.044), (.047, .000), (.054, -.003), (-.036, -.050)], GLOSSB, up=(0, 0, 1), smooth=20, step=.3, stv=[GLOSSB, LIGHTE, GLOSSB, GLOSSB])
    c.part('shell'); edge_(p.snap([(-.02, .888, 2.352), (.4, .888, 2.350), (.7, .887, 2.330), (.86, .882, 2.300), (.930, .874, 2.245)]), step=.07, off=.0042); zr = np.linspace(.78, 2.22, 60); edge_(Line(S.snap(np.array([top(float(WX(z))-.006, z) for z in zr]))))      # rear deck and the crest of the hips
    # ================================================= bumpers
    c.part('bumperF', (-.92, .14, -1.90)); fr = Loop(NV, [p.midto(NV, (.24, -2.10), (.03, -2.42)), fbB, aF.rev(), wb, bF.rev()])
    c.panel(fr, PAINTS, holes=[lamp], rails=[Line(ridge.P[ridge.P[:, 2] < -1.5])] if hi else (), h=.085, turn=15)
    if hi: c.part('shell'); c.panel(Loop(NV, [fbB, aF.rev(), wb, crest.rev()]), BLACK, off=-.066, h=.35, turn=30); c.part('bumperF')      # lamp carrier: what is left when the nose is gone
    badge(c, PLAN, 0, -2.270, r=.018)
    # the blade: a steel edge in front of a row of slots
    ld = p.snap([(-.02, .085, -2.445), (.4, .085, -2.435), (.70, .085, -2.39), (.86, .085, -2.32), (.94, .085, -2.21), (.965, .085, -2.05), (.97, .085, -1.96)]); tp = lambda t: 1-.92*max(0, (t-.74)/.26)**1.6
    slab(c, ld, [(-.05, -.022), (.060, -.0265), (.076, -.0325), (.080, -.0345), (.076, -.037), (-.05, -.042)], CARB, taper=tp, step=.11, turn=10, stv=None if lo else [CARB, Style('#aeb3ba', METAL, .8), CHROME, CHROME, CARB, CARB])
    if hi:
        slab(c, ld, [(-.03, .012), (.006, .010), (.014, .004), (.006, -.002), (-.03, -.002)], CARB, taper=tp, step=.11, turn=10); P = Line(ld.P).at(np.linspace(.06, .80, 6)); N = S.normal(P); N[:, 1] = 0; N = unit(N)
        for q, n in zip(P, N): e = np.cross((0, 1., 0), n)*.004; c.loft([[q+n*o+(0, y, 0)+e*k for o, y in ((-.02, .002), (.012, .003), (.050, -.026), (-.02, -.026))] for k in (-1, 1)], CARB, smooth=15)
    c.part('bumperR', (-.92, .36, 1.98)); rl = Line(rcS.P[rcS.P[:, 1] < .64], rcS.e); rr = Loop(TV, [p.midrear(.50, .33), rbB, aR, rbL, rl]); c.panel(rr, PAINTS, h=.075)
    P = Line(rbB.P); c.sheet(lambda u, v: (lambda a: (a[0]*(1-.12*v), a[1]+.004, a[2]+(1.79-a[2])*v if a[2] > 1.79 else a[2]))(P.at(.33+.58*u)[0]), 8, 1, BLACK, (0, -1, 0))      # closes the bumper from below
    rec = Loop(TV, [rcT, rcS, p.midrear(.40, .90)])
    # ================================================= lamps: a half-opened blade, front and rear
    c.part('lights', (0, .53, -1.95)); c.bed(lamp, GLOSSB, .045); c.bed(rec, BLACK, .062 if hi else .02)
    f = lambda A, B, t: A*(1-t)+B*t; ga = p.snap([tuple(q) for q in f(L0, L1, .16)]); gb = p.snap([tuple(q) for q in f(L0, L1, .86)]); guide(c, Line(ga.P).part(.05, .96), .010, .014, -.012, HEADS, step=.10); guide(c, Line(gb.P).part(.05, .96), .010, .014, -.012, HEADS, step=.10)
    if hi:
        for t in (.58, .82): q = f(np.array(lmB.at(t)[0]), np.array(lmT.at(t)[0]), .52); n = S.normal(q)[0]; projector(c, q-n*.030, .019, seg=12, face= unit(n*(.5, .4, 1)+(0, 0, -.9)))
        c.panel(lamp, LENSS, off=-.001, h=.12)
    t1 = p.snap([(.250, .826, 2.34), (.55, .826, 2.335), (.76, .822, 2.31), (.905, .812, 2.27)]); t2 = p.snap([(.300, .648, 2.33), (.50, .694, 2.335), (.72, .750, 2.32), (.905, .800, 2.27)]); guide(c, t1, .010, .016, -.012, TAILS, step=.12); guide(c, t2, .010, .016, -.012, TAILS, step=.12)
    if hi:
        pb = p.snap([(-.02, .632, 2.33), (.26, .632, 2.33), (.32, .640, 2.33, 's'), (.50, .682, 2.335), (.72, .738, 2.32), (.96, .80, 2.25)], E(gap=0, roll=.03, lip=.003)); c.panel(Loop(TV, [rcT.edge('none'), Line(rcS.P, 'none'), pb.rev(), p.midrear(.60, .90)]), GLOSSB, off=-.028, h=.2, turn=20)
        c.part('bumperR'); c.sheet(lambda u, v: ((.80+.08*v)*u, .455+.31*v, 123/55), 2, 1, GRILL, (0, 0, 1))
        for y0, y1, x0 in ((.522, .548, .225), (.578, .618, .225)): bl = p.rear([(x0, y0), (.5, y0+.30*(y1-y0)), (.80, y1), (.93, y1+.012)]); c.bead(bl, [(-.013, -.080), (-.009, -.016), (.009, -.016), (.013, -.080)], PAINTS, smooth=20, caps=(True, False)); c.bead(bl, [(.0065, -.0155), (.0095, -.0155), (.0095, -.0135), (.0065, -.0135)], LIGHTE, smooth=20, step=.2, caps=False)      # two blades in body colour across the mesh
        c.bead(Line(rcS.P).part(.30, 1), [(-.0035, -.006), (-.0035, .0012), (.0035, .0012), (.0035, -.006)], LIGHTE, smooth=20, step=.14, caps=False, mid=False)      # a light edge round the opening
        q, n = c.on(REAR, 0, .415, .0015); text(c, 'S W I T C H B L A D E', .050, (0, .398, q[2]+.001), BRIGHT, res=2, font='InterDisplay-SemiBold.otf')
    q, n = c.on(REAR, 0, .73, -.020); c.part('bumperR'); plate(c, (0, .734, q[2]), 'TLC 030', w=.46, h=.100, rx=0)
    # ================================================= glass
    c.part('glassRt'); I = c.frame(dlo, .014, GLOSSB, -.004, back=hi); c.panel(I, PANE, off=-.005 if hi else -.014, h=.13, turn=9)
    c.part('glassF'); wl = Loop(HOODV, [cen(-1.1, .1), wsT, wsE.rev()]); I = c.frame(wl, .024, GLOSSB, -.004, back=hi); c.panel(I, PANE, off=-.005 if hi else -.014, h=.13, turn=9)
    c.part('glassR'); rgl = Loop(DECK, [cen(.5, 1.1), rgB, rgS.rev(), rgT.rev()]); I = c.frame(rgl, .024, GLOSSB, -.004, back=hi); c.panel(I, PANE, off=-.005 if hi else -.014, h=.13, turn=9)
    c.part('shell')
    if hi:
        c.one.part = 0; wiper(c, (-.05, .615, -.935), (.36, .80, -.48)); low = p.snap([(.755, .74, -.54), (.755, .735, -.2), (.74, .755, .25), (.68, .81, .55), (.50, .88, .80), (.36, .90, 1.03)]); c.panel(Loop(FLANK, [low, rgS.rev(), rgT.rev(), cen(.7, 0), wsT, Line(wsE.P[wsE.P[:, 2] > -.62]).rev()]), LINING, off=-.014, flip=True, h=.2, turn=40, holes=[dlo])
    # ================================================= aero
    c.part('shell'); sk = p.side([(-.95, .135), (0, .135), (.96, .148)]); slab(c, sk, [(-.08, .004), (-.006, .006), (-.004, -.014), (.045, -.020), (.055, -.026), (.045, -.033), (-.08, -.040)], CARB, step=.35, turn=20)
    c.part('bumperR'); diffuser(c, (.430, 2.228), (.115, 1.76), (.655, .61), fins=(.12, .30, .48), bow=.03, rise=.36)
    exhaust(c, (.108, .535, 2.330), .062, L=.20, wall=.0095); hi and c.lathe([(-.004, .088), (.010, .086), (.012, .076), (.002, .070), (-.03, .068)], 16, GLOSSB, (.108, .535, 2.268), (0, 0, 1), smooth=40)
    # ---- the rear blade on two swan necks
    c.part('spoiler', (0, .87, 2.10)); X = np.linspace(-.945, .945, 13 if hi else 4); foil = [(-.150, .000), (-.118, .013), (-.03, .023), (.07, .021), (.146, .008), (.150, .004), (.08, .003), (-.05, -.002), (-.12, -.006)] if hi else [(-.15, 0), (0, .022), (.15, .006), (0, -.002)]; W = []
    for x in X: a = -.13-.05*(abs(x)/.945)**2; W.append([(x, 1.165-.030*(abs(x)/.945)**3+y*math.cos(a)-z*math.sin(a), 2.225-.05*(abs(x)/.945)**2+z*math.cos(a)+y*math.sin(a)) for z, y in foil])
    c.loft(W, CARB, mid=True, smooth=30)
    if hi: c.grid([[w[5]+np.array((0, .0055, .0022)), w[5]+np.array((0, -.0045, .0022))] for w in np.array(W)], LIGHTE, out=(0, 0, 1), mid=True); c.grid([[w[0]+np.array((0, -.004, -.0015)), w[0]+np.array((0, .003, -.0030)), w[0]+np.array((0, .008, .010))] for w in np.array(W)], LIGHTE, out=(0, .4, -1), mid=True)
    ep = [(2.015, 1.118), (2.045, 1.150), (2.20, 1.172), (2.345, 1.206), (2.352, 1.196), (2.330, 1.118), (2.285, 1.098), (2.08, 1.100)][::1 if hi else 2]; c.loft([[(x, y, z) for z, y in ep] for x in (.942, .950)], PAINT2S, smooth=20)
    neck = [(1.985, .868), (2.012, .98), (2.045, 1.10), (2.088, 1.180), (2.15, 1.212), (2.232, 1.204), (2.234, 1.188), (2.16, 1.190), (2.118, 1.160), (2.088, 1.085), (2.070, .98), (2.075, .868)]
    if hi: c.grid([[(x, y, z) for z, y in neck] for x in (.387, .397)], CARB, wv=True, smooth=35); Q = np.array([(0, y, z) for z, y in neck]); [c.soup(Q+(x, 0, 0), np.repeat([[sg, 0., 0.]], len(Q), 0), np.array([(i, i+1, len(Q)-1-i-1) for i in range(5)]+[(i, len(Q)-1-i-1, len(Q)-1-i) for i in range(5)])[:, ::sg], CARB) for x, sg in ((.397, 1), (.387, -1))]; c.rbox((.392, .868, 2.035), (.034, .010, .15), GLOSSB, .004, 1)
    else: c.grid([[(.386, .87, 2.0), (.386, .87, 2.08)], [(.386, 1.19, 2.09), (.386, 1.19, 2.20)]], CARB, out=(1, 0, 0)); c.grid([[(.384, .87, 2.0), (.384, .87, 2.08)], [(.384, 1.19, 2.09), (.384, 1.19, 2.20)]], CARB, out=(-1, 0, 0))
    # ---- air scoop on the roof
    c.part('extra', (0, 1.02, .36)); scoop(c, PLAN, .16, .56, .135, .095, .058, st=CARB)
    # ================================================= mirrors, wheels, inside
    c.part('mirrorR', (.78, .75, -.50)); mirror(c, (.945, .838, -.49), (.735, .765, -.550), w=.18, h=.080, d=.10); c.part('shell'); q = S.snap([(.708, .757, -.565)])[0]; n = S.normal(q)[0]; hi and c.lathe([(-.006, .064), (.004, .060), (.011, .046), (.014, .024), (.0145, 0)], 12, GLOSSB, q, n, smooth=60)
    lip = lambda l, a0=-33, a1=213: (lambda a: float(np.interp(a, np.linspace(a0, a1, len(l.P)), l.P[:, 0]))-.045)
    liner(c, ZF, RF, .382, .672, .9, lipx=lip(aF, -37, 226)); liner(c, ZR, RR, .418, .46, .92, a0=12, lipx=lip(aR, -37, 217))
    kw = dict(seg=38, rim=.80, spokes=5, twin=(8, 8.5), sweep=-10, wide=(.030, .022, .050), n=4, face=Style('#7d8188', METAL, .82), side=Style('#131417', METAL, .5), lip=Style('#9a9ea5', METAL, .85), caliper=Style('#c8ccd2', METAL, .6), curve=(.35, 2.2))
    wheel(c, 'wheelFR', TR/2, RF, ZF, .27, dish=.040, cal_at=0, **kw); wheel(c, 'wheelRR', TR/2, RR, ZR, .36, dish=.080, cal_at=180, **kw)
    beam(c, -2.20, .135, .58, .16, h=.06); beam(c, 2.10, .44, .60, -.12); belly(c, (-2.30, 1.76), .82, .095, ZF, ZR, tuck=[(-1.80, -.92, .46), (.94, 1.76, .46)], box=(.62, 1.20), pipes=(.11,), ends=(1.15, 1.72), r=.034)
    cabin(c, floor=.115, half=.62, dash=(-.70, -.375), dash_w=.545, top=.695, seat_z=.03, seat_x=.31, seat_y=.185, back=.58, bench=False, shelf=(.55, 1.08, .80), lean=.66, tilt=26, screen=False, wheel_z=.10)
    c.part('shell'); c.sheet(lambda u, v: ((.64-.05*v)*u, .115+.70*v, .56), 2, 2, CARD, (0, 0, -1), mid=False)
    drive(c, (-.31, .215, .03), (-.31, .665, -.275), s=.88, lean=38, helmet='#1b1c20', accent='#d02020')
    edge = lambda l: (lambda z: float(l.z(z)[0])-.005)
    if hi:
        bay(c, -2.02, -1.03, .115, .34, lambda z: float(np.interp(z, (-2.05, -1.8, -1.4, -1.0), (.19, .27, .39, .50))), rim=edge(bL), engine=False); c.rbox((0, .24, -1.22), (.42, .18, .26), GEAR, .02, 1, mid=True); c.rbox((.17, .20, -1.60), (.18, .13, .22), CARD, .015, 1); c.rbox((0, .17, -1.92), (.60, .08, .05), STEEL, .008, 0, mid=True)
        bay(c, 1.10, 2.10, .41, .42, lambda z: .80, rim=edge(tS), col=Style('#6a6d73', METAL, .55))
    c.meta.update(lamps=[[-.83, .50, -1.99], [.83, .50, -1.99]], tails=[[-.58, .77, 2.34], [.58, .77, 2.34]], exhaust=[[-.108, .535, 2.34], [.108, .535, 2.34]], tailLine=[[-.895, .806, 2.262], [-.62, .776, 2.322], [-.32, .826, 2.328], [.32, .826, 2.328], [.62, .776, 2.322], [.895, .806, 2.262]], lampLine=spots(ga, 6))
    return c

def main():
    out = sys.argv[1]; t0 = time.time(); S = shape()
    if '--preview' in sys.argv:
        c = preview(S, arches=[(ZF, RF, .378), (ZR, RR, .410)]); c.r, c.r2, c.zF, c.zR, c.track = RF, RR, ZF, ZR, TR
        for z, r, w in ((ZF, RF, .27), (ZR, RR, .34)): c.part('wheelFR'); c.two.cyl(r, w, Style('#141414', RUBBER, .2), x=TR/2, y=r, z=z, axis='x', seg=48, bevel=.02); c.two.cyl(r*.77, .01, Style('#888888', METAL, .6), x=TR/2+w/2, y=r, z=z, axis='x', seg=48)
        m = c.done(); m.name = 'switchblade'; it = m.finish(ao=False, n16=True); write_pack(out, [it]); print(m.meta['lo'], m.meta['hi'], f'{time.time()-t0:.1f} s'); return
    items = []
    for lo in ((False,) if '--fast' in sys.argv else (True,) if '--lo' in sys.argv else (False, True)):
        c = build(lo); m = c.done(); check(m, (1500, 2500) if lo else (25000, 40000)); m.name = 'switchblade_lo' if lo else 'switchblade'; items.append(m.finish(ao=False, n16=True) if '--noao' in sys.argv else pack(m, m.name)); print(f"  {m.name}: {len(items[-1]['P'])} corners, {m.meta['lo']} .. {m.meta['hi']}, {time.time()-t0:.1f} s")
    write_pack(out, items)
if __name__ == '__main__': main()
