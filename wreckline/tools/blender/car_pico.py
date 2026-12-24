"""PICO, small and furious hot hatch, built with kit_a. Usage: python car_pico.py out.bin [--raw | --form]"""
import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from car_small_common import *

ZF, ZR, RF, RR, TX = -1.10, 1.12, .340, .345, .73          # axles, tyre radii, half track
OPF, OPR = .386, .392                                       # wheel openings

def cage():
    s = BoxCage(6, 17, 5)
    mid = R((0,.792,-1.700),(0,.845,-1.575),(0,.888,-1.38),(0,.920,-1.16),(0,.947,-.95),(0,.970,-.765),(0,1.090,-.575),(0,1.225,-.355),(0,1.342,-.135),(0,1.400,.11),(0,1.422,.44),(0,1.418,.80),(0,1.396,1.10),(0,1.363,1.35),(0,1.215,1.465),(0,1.045,1.585),(0,.925,1.662),(0,.80,1.700))
    rail = R((.53,.786,-1.640),(.555,.828,-1.505),(.57,.870,-1.31),(.58,.900,-1.09),(.59,.926,-.87),(.603,.948,-.645),(.600,1.055,-.465),(.588,1.180,-.25),(.572,1.284,-.045),(.558,1.342,.17),(.552,1.364,.45),(.548,1.361,.80),(.543,1.342,1.08),(.536,1.312,1.295),(.552,1.180,1.405),(.572,1.030,1.52),(.585,.915,1.598),(.592,.79,1.638))
    s.top(0, mid).top(1, crown(mid, rail, .38)).top(2, crown(mid, rail, .72)).top(3, rail)
    s.top(4, R((.635,.782,-1.585),(.665,.812,-1.445),(.685,.850,-1.25),(.695,.878,-1.04),(.700,.905,-.84),(.695,.958,-.63),(.688,1.012,-.45),(.672,1.085,-.24),(.660,1.137,-.04),(.653,1.162,.17),(.650,1.172,.45),(.648,1.171,.80),(.645,1.158,1.07),(.643,1.133,1.26),(.656,1.07,1.355),(.674,.98,1.455),(.684,.88,1.525),(.686,.775,1.565)))
    s.top(5, R((.705,.779,-1.525),(.738,.808,-1.375),(.757,.834,-1.18),(.760,.852,-.98),(.757,.878,-.80),(.750,.908,-.62),(.744,.925,-.44),(.740,.936,-.23),(.737,.945,-.03),(.736,.953,.18),(.737,.963,.46),(.740,.975,.80),(.742,.983,1.05),(.740,.985,1.215),(.741,.965,1.312),(.743,.915,1.40),(.744,.84,1.468),(.744,.755,1.505)))
    s.top(6, R((.752,.774,-1.445),(.790,.794,-1.295),(.806,.812,-1.10),(.804,.827,-.92),(.795,.838,-.77),(.787,.850,-.61),(.782,.858,-.44),(.779,.866,-.23),(.778,.873,-.03),(.779,.880,.18),(.784,.888,.46),(.799,.898,.78),(.814,.902,1.02),(.816,.900,1.19),(.810,.885,1.285),(.800,.84,1.37),(.794,.785,1.425),(.790,.73,1.455)))
    s.ring(4, {0:(0,.70,-1.728),1:(.20,.70,-1.724),2:(.38,.698,-1.709),3:(.54,.695,-1.677),4:(.665,.69,-1.615),5:(.745,.685,-1.525),6:(.782,.69,-1.42),7:(.799,.715,-1.28),8:(.809,.735,-1.10),9:(.806,.745,-.92),10:(.798,.75,-.77),11:(.791,.755,-.61),13:(.784,.765,-.23),15:(.784,.775,.18),16:(.791,.78,.46),17:(.806,.785,.78),18:(.819,.79,1.02),19:(.822,.785,1.19),20:(.818,.765,1.295),21:(.810,.735,1.395),22:(.802,.705,1.46),23:(.793,.675,1.505),24:(.747,.67,1.58),25:(.675,.67,1.635),26:(.575,.67,1.675),27:(.41,.67,1.707),28:(.21,.67,1.725),29:(0,.67,1.73)})
    side = {6:(.797,-1.43),7:(.809,-1.28),8:(.815,-1.10),9:(.811,-.92),10:(.803,-.77),11:(.797,-.61),13:(.791,-.23),15:(.791,.18),16:(.798,.46),17:(.812,.78),18:(.824,1.02),19:(.832,1.19),20:(.834,1.29),21:(.833,1.40),22:(.826,1.488),23:(.804,1.56)}
    fr = [(0,-1.765),(.21,-1.761),(.41,-1.745),(.57,-1.710),(.692,-1.645),(.767,-1.545)]; re = [(.747,1.632),(.672,1.70),(.57,1.742),(.41,1.768),(.21,1.777),(0,1.78)]
    pl = plan(fr, side, re, s.C)
    def ring(r, yf, yr, dx, df, dr): s.ring(r, {c: (x, lerp(yf, yr, sm((z+1.2)/2.2)) if 6 <= c < 24 else (yf if c < 6 else yr), z) for c, (x, z) in pl(df, dx, dr).items()})
    ring(3, .55, .56, 0, 0, 0); ring(2, .39, .42, .002, .004, 0); ring(1, .265, .31, .018, .016, .03); ring(0, .185, .235, .07, .08, .11)
    s.weave()
    s.crease(s.col(5, 0, 3), [3, 3, 2.2]); s.crease(s.col(13, 0, 4), [2.8, 2.8, 2.6, 1.5]); s.crease(s.row(5, 5, 14), [1.4, 2.6, 3, 3, 3, 3, 3, 2.4, 1.2]); s.crease(s.row(6, 0, 17), [1.6, 1.8, 2, 2.2, 2.4, 2.4, 2.4, 2.4, 2.4, 2.4, 2.4, 2.4, 2.2, 2, 1.6, 1.2, 1])
    s.crease(s.col(0, 0, 6), [2.8]*4+[2.2,1.8]); s.crease(s.col(16, 0, 5), [1.8]*5)
    return s

LOWB = Style('#0a0a0b', MATTE, .45)
HEM = [(-.08, .446, 0), (.36, .446, .05), (.50, .438, .05), (.63, .424, .05), (.78, .438, .05), (.92, .456, .05), (1.35, .470, 0), (1.35, .02, 0), (-.08, .02, 0)]      # all metal below this line is gone at the back: diffuser in the middle, tyres at the sides
BLADE = path2([(-.52, .345), (-.1, .375), (.30, .43), (.60, .50)], .03)
BF = rounded([(-1.78, .10, 0), (-1.78, .66, .05), (-1.47, .775, .22), (-.79, .800, .11), (-.60, .47, .22), (-.565, .10, 0)]); BR = rounded([(.565, .10, 0), (.615, .47, .22), (.80, .826, .11), (1.45, .836, 0), (1.70, .800, .05), (1.72, .10, 0)])
def features(S):
    dome = S.line(S.cage.row(2, 0, 5))[::-1][:, [0, 2]]
    ff = lambda X: .044*nsm5((X[:, 0]+1.62)/.22); fr = lambda X: .048*nsm5((1.505-X[:, 0])/.36)          # the front flare melts into the bumper, the rear one into the lamp
    return [blister(BF, ff, .030), blister(BR, fr, .032), arch_flare(ZF, RF, OPF, h=.008, low=.2, lip=.014, soft=.010, w=.07), arch_flare(ZR, RR, OPR, h=.008, low=.22, lip=.014, soft=.010, w=.07),
            press(dome, TOP, h=.012, w=.13, r=.024, side=1, fade=(.20, .45)), press(BLADE, SIDE, h=.012, w=.14, r=.02, fade=(.35, .12))]


def wraps(S):
    r = S.cage.R[3]; return Wrap([(0, -1.765)]+[(r[i][0], r[i][2]) for i in range(1, 10)]), Wrap([(0, 1.78)]+[(r[i][0], r[i][2]) for i in (28, 27, 26, 25, 24, 23, 22, 21, 20, 19)])

MASK = (path2([(-.08, .688), (.12, .688), (.335, .690)], .02), path2([(.345, .692), (.55, .718), (.76, .746), (.945, .762)], .02), path2([(.955, .752), (.895, .690), (.78, .634), (.66, .606), (.42, .596)], .02), path2([(.352, .600), (.335, .640), (.12, .640), (-.08, .640)], .02))
def body(c, S, k):
    """All cuts, in drawing coordinates."""
    cg = S.cage; WF, WR = wraps(S); k.pans[0].style = PA; cut0 = k.cut; k.cut = lambda *a, **o: cut0(*a, **{'tol': .0016, **o}); L = k.lines = {}; up = lambda f: f.normal.y > .42 and f.calc_center_median().y > .74; down = lambda f: not up(f)
    wheel_arch(k, ZF, RF, OPF, lip=.014, soft=.010, top=.032, side=.10); wheel_arch(k, ZR, RR, OPR, lip=.014, soft=.010, top=.034, side=.10)
    for B, z0, z1 in ((BF, -1.55, -.60), (BR, .60, 1.50)):      # mesh rows along the step of the flares
        i = [q for q in dense(B, .02) if z0 < q[0] < z1 and q[1] > .30]; i = np.array(sorted(i, key=lambda q: q[0])); on = lambda f, a=z0, b=z1: a-.10 < f.calc_center_median().z < b+.10 and f.normal.x > .1
        for d in (0, .017, -.017): k.score(offs(i, d), SIDE, where=on, lock=2 if d == 0 else 1)
    for c0, c1 in ((6, 11), (17, 23)): k.score(S.line(cg.hoop(1, c0, c1))[:, [2, 1]], SIDE)
    k.beside(S.line(cg.hoop(5, 6, 23)), SIDE, [-.013, .010]); k.beside(S.line(cg.row(2, 0, 5))[1:-1], TOP, [.012, .024]); k.beside(np.array([(1, y, z) for z, y in BLADE]), SIDE, [.008, -.010, -.021])
    # -- nose: the scowl. Mask with two lamps and a slim slot, big mouth, air curtains
    L['mask'] = join(*MASK); k.pan('visor', 'bumperF', BLK, off=.003, gap=.003, r=.0015, deep=.014, wall=RUB); k.cut(L['mask'], WF, 'visor')
    k.pan('slot', kind='hole', gap=0, r=.002, deep=.040, wall=BLK); L['slot'] = rounded([(-.08, .681), (.322, .682), (.318, .647), (-.08, .647)], [0, .008, .008, 0]); k.cut(L['slot'], WF, 'slot', of=['visor'])
    k.pan('lamp', 'lights', LEN, kind='flush', gap=0, r=.0015, deep=.070, wall=BLK, off=.001); L['lamp'] = inset(clip(L['mask'], 0, .345), .007); k.cut(L['lamp'], WF, 'lamp', of=['visor'])
    k.pan('mouth', kind='hole', gap=0, r=.007, deep=.075, wall=BLK); L['mouth'] = rounded([(-.08, .520), (.47, .520), (.640, .400), (.585, .272), (-.08, .262)], [0, .05, .06, .05, 0]); k.cut(L['mouth'], WF, 'mouth', of=['body'])
    k.pan('gill', kind='hole', gap=0, r=.005, deep=.060, wall=BLK); L['gill'] = rounded([(.735, .520), (.795, .545), (.800, .285), (.705, .285)], [.015, .015, .02, .02]); k.cut(L['gill'], WF, 'gill', of=['body'])
    # -- bonnet, cowl, screens
    k.pan('hood', 'hood', PA, deep=.022); cowl = path2([(-.08, -.803), (.30, -.788), (.56, -.735), (.722, -.655)], .02)
    k.cut(join(cowl, rounded([(.722, -.655, 0), (.775, -.70, .04), (.784, -1.0, 0), (.779, -1.22, 0), (.757, -1.37, 0), (.745, -1.9, 0), (-.08, -1.9, 0)])[1:]), TOP, 'hood', of=['body'], where=up); u1 = WF.to2([(.748, .78, -1.45)])[0][0]
    k.cut([(-.08, .66), (.33, .66), (.6, .70), (u1, .735), (u1, .87), (-.08, .87)], WF, 'hood', of=['body'], where=down)
    k.pan('cowl', 'shell', TRIM, off=.0075, deep=.03); k.cut(join(cowl, [(.732, -.60), (.68, -.52), (-.08, -.66)]), TOP, 'cowl', of=['body'])
    ws = join(path2([(-.08, -.748), (.28, -.732), (.48, -.690), (.588, -.610)], .02), path2([(.590, -.585), (.575, -.42), (.560, -.24), (.545, -.085)], .03), path2([(.525, -.058), (.36, -.098), (.18, -.120), (-.08, -.128)], .03))
    k.pan('wsf', 'glassF', BLK, kind='glass', off=.004, gap=.004, r=.0034, deep=.0034, wall=RUB); k.pan('ws', 'glassF', GLS, kind='glass', off=.004); k.cut(ws, TOP, 'wsf', of=['body', 'cowl']); k.cut(inset(ws, .028), TOP, 'ws', of=['wsf'])
    k.pan('vent', kind='hole', gap=0, r=.004, deep=.026, wall=BLK); L['vent'] = rounded([(.200, -1.030), (.388, -.960), (.382, -1.140), (.212, -1.205)], .018); k.cut(L['vent'], TOP, 'vent', of=['hood'])
    # -- side glass
    dlo = rounded([(-.535, .951, .010), (-.10, .966, 0), (.50, .985, 0), (1.165, 1.012, .035), (1.095, 1.245, .07), (.99, 1.297, .06), (.80, 1.314, 0), (.45, 1.320, 0), (.17, 1.296, .3), (-.05, 1.237, .3), (-.27, 1.120, .3)])
    k.pan('sidef', 'glassRt', BLK, kind='glass', off=.004, gap=.004, r=.0034, deep=.0034, wall=RUB); k.pan('side', 'glassRt', GLS, kind='glass', off=.004); k.cut(dlo, SIDE, 'sidef', of=['body']); g = inset(dlo, .019); k.cut(clip(g, 0, .385, -1), SIDE, 'side', of=['sidef']); k.cut(clip(g, 0, .450, 1), SIDE, 'side', of=['sidef'])
    # -- door
    k.pan('door', 'doorR', PA, deep=.042); k.cut(rounded([(-.565, .962, 0), (-.592, .875, .02), (-.570, .62, .3), (-.528, .310, .055), (.415, .328, .09), (.468, .60, .3), (.452, .85, .2), (.440, .995, 0), (.0, .985, 0)]), SIDE, 'door', of=['body'])
    k.pan('handle', 'doorR', PA, deep=.009, gap=.003, r=.0015); k.cut(rounded([(.225, .836), (.400, .842), (.402, .818), (.227, .812)], .011), SIDE, 'handle', of=['door'])
    # -- roof in the second colour
    k.pan('roof', 'shell', PB, gap=.003, r=.0018, deep=.008); k.cut(join(path2([(-.08, -.095), (.18, -.086), (.36, -.064), (.522, -.022)], .03), path2([(.540, .02), (.527, .20), (.520, .46), (.516, .80), (.512, 1.08), (.508, 1.255)], .04), path2([(.500, 1.275), (.30, 1.312), (-.08, 1.332)], .04)), TOP, 'roof', of=['body'], where=lambda f: f.calc_center_median().y > 1.15)
    # -- tail: glass hatch above, metal gate below, lamps at the corners
    k.pan('hatchf', 'shell', PA, deep=.018); k.cut(rounded([(-.08, 1.350, 0), (.30, 1.338, 0), (.528, 1.300, .03), (.588, 1.030, .04), (.560, .946, .05), (-.08, .946, 0)]), REAR, 'hatchf', of=['body'], where=lambda f: f.calc_center_median().z > 1.15)
    rs = rounded([(-.08, 1.318, 0), (.28, 1.308, 0), (.488, 1.278, .035), (.546, 1.030, .045), (.500, .985, .04), (-.08, .978, 0)])
    k.pan('rsf', 'glassR', BLK, kind='glass', off=.004, gap=.004, r=.0034, deep=.0034, wall=RUB); k.pan('rs', 'glassR', GLS, kind='glass', off=.004); k.cut(rs, REAR, 'rsf', of=['hatchf']); k.cut(inset(rs, .030), REAR, 'rs', of=['rsf'])
    k.pan('tailf', 'lights', BLK, off=.003, gap=.003, r=.0015, deep=.014, wall=RUB); L['tailf'] = rounded([(.520, .900, .02), (.80, .902, .2), (.985, .866, .02), (.950, .770, .05), (.850, .690, .06), (.535, .690, .02)]); k.cut(L['tailf'], WR, 'tailf', of=['body', 'hatchf'])
    k.pan('tail', 'lights', LEN, kind='flush', gap=0, r=.0015, deep=.055, wall=BLK, off=.001); L['tail'] = inset(L['tailf'], .008); k.cut(L['tail'], WR, 'tail', of=['tailf'])
    k.pan('gate', 'trunk', PA, deep=.022); k.cut(rounded([(-.08, .946, 0), (.505, .946, .02), (.507, .640, .035), (-.08, .632, 0)]), WR, 'gate', of=['body'])
    k.pan('band', 'trunk', BLK, off=.003, gap=.003, r=.0015, deep=.012, wall=RUB); L['band'] = rounded([(-.08, .836), (.494, .836), (.494, .778), (-.08, .778)], [0, .006, .006, 0]); k.cut(L['band'], WR, 'band', of=['gate'])
    k.pan('plate', kind='hole', gap=0, r=.004, deep=.020, wall=PA); L['plate'] = rounded([(-.08, .598), (.262, .598), (.276, .474), (-.08, .474)], [0, .015, .015, 0]); k.cut(L['plate'], WR, 'plate', of=['body'])
    k.pan('diff', kind='hole', gap=0, r=.005, deep=.06, wall=BLK); L['diff'] = rounded(HEM); k.cut(L['diff'], WR, 'diff', of=['body'], where=lambda f: f.calc_center_median().z > 1.2)
    k.pan('reflex', 'bumperR', Style('#8c0f0c', MATTE, .9), kind='flush'); k.cut(rounded([(.640, .512), (.760, .524), (.763, .506), (.643, .494)], .006), WR, 'reflex', of=['body'])
    k.pan('outlet', kind='hole', gap=0, r=.004, deep=.035, wall=BLK); L['outlet'] = rounded([(.800, .632), (.850, .642), (.862, .500), (.806, .490)], .014); k.cut(L['outlet'], WR, 'outlet', of=['body'])
    # -- bumpers take what is left at both ends
    k.pan('bumperF', 'bumperF', PA, deep=.02); k.cut([(-.08, .05), (1.3, .05), (1.3, .52), (1.08, .555), (1.0, .62), (.945, .757), (.80, .74), (.40, .66), (-.08, .67)], WF, 'bumperF', of=['body'])
    k.pan('bumperR', 'bumperR', PA, deep=.02); k.cut([(-.08, .05), (1.3, .05), (1.3, .54), (1.07, .575), (1.0, .64), (.935, .775), (.85, .72), (.52, .70), (.507, .639), (-.08, .636)], WR, 'bumperR', of=['body'])
    k.assign(lambda f, p: p.z > 1.30 and p.y < .45, 'bumperR', ['body']); k.assign(lambda f, p: p.z < -1.30 and p.y < .45, 'bumperF', ['body'])          # what faces the ground at the corners
    low = lambda f, p: k.tag(f)[0] == 'R' and k.tag(f)[1] == 0
    for n, p, o in (('aeroF', 'bumperF', 'bumperF'), ('aeroR', 'bumperR', 'bumperR'), ('skirt', 'shell', 'body')): k.pan(n, p, LOWB, off=.004, deep=.012); k.assign(low, n, [o]); rule(k, n, o, .003, .003, .014, True)
    rule(k, 'wsf', 'ws', None); rule(k, 'rsf', 'rs', None); rule(k, 'sidef', 'side', None); rule(k, 'reflex', 'bumperR', None)
    return WF, WR, ws, rs, dlo

def lamps(c, S, WF, WR):
    c.part('lights', (0, .68, -1.72), both=True); st = Style('#eef5ff', HEAD, .9, .9)
    P, W = lamp_line(S, WF, [(.372, .679), (.55, .7025), (.74, .7275), (.915, .7465)], .009, .03); strip(c, P, W, .0070, .008, st)          # the eyelid
    for q in ([(.392, .676), (.392, .636), (.399, .619), (.416, .612), (.500, .614), (.518, .621), (.525, .638), (.525, .692)], [(.566, .698), (.566, .642), (.573, .625), (.590, .619), (.672, .632), (.690, .641), (.697, .658), (.697, .714)]):      # two half closed eyes
        L = rounded([(a, b, .0 if i in (0, len(q)-1) else .008) for i, (a, b) in enumerate(q)], step=.02)[:-1]; P, W = lamp_line(S, WF, q, .013, .03); strip(c, P, W, .0065, .008, st)
    for u, y in ((.4585, .652), (.6315, .668)): p, n = WF.hit(S, u, y); w = WF.dir(p); projector(c, frame_at(p-w*.018, w), .092, .060, .050)
    P, W = lamp_line(S, WF, [(.735, .660), (.80, .682), (.865, .706)], .020, .05); ribbon(c, P, W, .012, .008, MAT('#a85a10', .85))
    for q in ([(.950, .850), (.80, .884), (.62, .8845), (.566, .884), (.552, .870), (.552, .824), (.566, .810), (.62, .8095), (.80, .807), (.925, .792)], [(.920, .772), (.80, .7865), (.62, .7895), (.566, .789), (.552, .775), (.552, .722), (.566, .708), (.62, .7075), (.76, .707), (.835, .711)]):      # two hooks, open to the outside
        P, W = lamp_line(S, WR, q, .013, .035); strip(c, P, W, .0090, .009, TLED)
    P, W = lamp_line(S, WR, [(.60, .748), (.70, .748), (.80, .746)], .022, .05); ribbon(c, P, W, .020, .008, MAT('#c9ccd2', .9)); P, W = lamp_line(S, WR, [(.60, .847), (.72, .847), (.84, .843)], .022, .05); ribbon(c, P, W, .020, .008, MAT('#7c0d0a', .9))
    for v, q in ((WF, [(.76, .625), (.90, .685), (.972, .752), (.972, .775), (.76, .765)]), (WR, [(.84, .680), (.96, .760), (1.005, .870), (.90, .905), (.84, .905)])):          # the sharp ends of both housings, closed from behind
        P, W = on_skin(S, v, q, .040); c.mesh(P, [tuple(range(5))], BLK, 20, out=(0, .75, 0))
    p, n = REAR.hit(S, 0, .807); label(c.part('trunk', both=False), frame_at(p-n*.001, n), 'PICO', .046, MET('#d9dce1', .9), 0, spacing=2.4, res=2)

def face_(c, S, WF):
    """The mouth: mesh above, the intercooler behind the lower half, one blade, a tow strap."""
    c.part('bumperF', both=True); al = MET('#c2c6cb', .55)
    for y in (.292, .306, .320, .334, .348, .362): P, W = lamp_line(S, WF, [(0, y), (.22, y), (.42, y), (.535, y)], .062, .2); ribbon(c, P, W, .0095, .010, al)
    P, W = lamp_line(S, WF, [(0, .388), (.30, .388), (.50, .392), (.625, .400)], .036, .13); strip(c, P, W, .020, .030, BLK, lip=.8)
    P, W = lamp_line(S, WF, [(0, .456), (.30, .456), (.50, .456), (.565, .456)], .052, .16); strip(c, P, W, .010, .022, BLK, lip=.8)
    for u0, u1 in ((.735, .752), (.772, .782)): P, W = lamp_line(S, WF, [(u0+.0, .295), (u1, .530)], .050, .2); strip(c, P, W, .007, .044, BLK, lip=.8)
    # tow strap, left side only
    c.sides = (-1,); red = MAT('#a3150f', .25); p, n = WF.hit(S, .37, .262); q = p+V((0, .0, .02)); c.grid([[q+V((x, y, z)) for x in (-.017, .017)] for y, z in ((.030, .03), (.012, -.012), (-.012, -.030), (-.050, -.034), (-.066, -.030), (-.050, -.027), (-.012, -.022), (.012, -.004))], red, smooth=50, flip=True); c.grid([[q+V((x, y, z+.002)) for x in (-.017, .017)] for y, z in ((.030, .03), (.012, -.012), (-.012, -.030), (-.050, -.034), (-.066, -.030), (-.050, -.027), (-.012, -.022), (.012, -.004))], red, smooth=50, flip=False); c.sides = (1, -1)

def aero(c, S, WF, WR):
    c.part('bumperF', (-.78, .34, -1.53), both=True); P = []; O = []
    for u in (0, .15, .30, .45, .58, .69, .78, .86, .915): p, n = WF.hit(S, u, .215); P.append(V((p.x, .166, p.z))); O.append(WF.dir(p))
    sweep(c, P, (0, 1, 0), O, [(-.10, .0), (.026, .0), (.032, .005), (.026, .011), (-.10, .022)], CARB, caps=True)
    p, n = WF.hit(S, .885, .23); rbox(c, frame_at(V((p.x-.004, .218, p.z)), n), .075, .080, .006, CARB, .002)
    c.part('shell', both=True); P = []
    for z in (-.725, -.64, -.565, -.50, -.2, .1, .40, .50, .565, .64, .735): p, n = SIDE.hit(S, z, .255); P.append(V((p.x, lerp(.185, .235, sm((z+1.2)/2.2))-.003, z)))
    sweep(c, P, (0, 1, 0), (1, 0, 0), [(-.09, .0), (.016, .0), (.022, .005), (.016, .011), (-.09, .020)], CARB)
    c.part('bumperR', (-.78, .40, 1.55), both=True)
    blades(c, (.478, 1.742), (.232, 1.40), (.560, .50), (.165, .335, .552), bow=.045, drop=.022)
    P = [WR.hit(S, u, .452)[0] for u in (.60, .72, .84, .95)]; [quad(c, [(a.x, a.y, a.z), (b.x, b.y, b.z), (b.x-.05, b.y, min(b.z, 1.50)), (a.x-.03, a.y, min(a.z, 1.50))], BAY0, (0, -1, 0)) for a, b in zip(P[:-1], P[1:])]      # closes the bumper from below
    tip = MET('#85888c', .50); lip_ = MET('#a3a6aa', .56); soot = Style('#0a0908', MATTE, .08); x = .072; r = .060
    c.frame(Matrix.Translation((x, .335, 1.790)) @ Matrix.Rotation(-math.pi/2, 4, 'Y')); lathe(c, [(-.24, r-.004), (-.012, r), (-.003, r+.001)], 22, tip, smooth=50); lathe(c, [(-.003, r+.001), (.001, r-.001), (.001, r-.0095), (-.006, r-.0105)], 22, lip_, smooth=30); lathe(c, [(-.006, r-.0105), (-.15, r-.014), (-.15, 0)], 22, soot, smooth=50); c.frame()
    p, n = REAR.hit(S, 0, .536); M = frame_at(p+V((0, 0, -.017)), (0, 0, 1)); c.part('bumperR', both=False); rbox(c, M, .47, .108, .006, MAT('#e9ebee', .5), .003); label(c, M @ Matrix.Translation((0, 0, .0066)), 'TLC 047', .092, MAT('#15171c', .4), res=2)
    # short flaps behind the wheels: this one lives on gravel
    c.part('shell', both=True); fl = MAT('#141416', .2)
    for z, x0, x1, dz in ((-.700, .645, .862, .012), (1.500, .690, .850, .012)): h = .305 if z < 0 else .440; q = [(x0, h, z), (x1, h, z), (x1+.004, h-(.15 if z < 0 else .085), z+dz), (x0, h-(.15 if z < 0 else .085), z+dz)]; c.face([V(a)+V((0, 0, .003)) for a in q], None, fl) if False else c.mesh(q+[(a, b, e+.005) for a, b, e in q], [(0, 1, 2, 3), (4, 5, 6, 7), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], fl, 20, out=((x0+x1)/2, .2, z+dz/2+.0025))

def spoiler(c, S):
    """Roof wing in one piece with two cheeks that stand on the rear pillars."""
    c.part('spoiler', (0, 1.36, 1.30), both=True); X = [0, .14, .28, .42, .52, .556]; W = []
    prof = [(1.245, .040), (1.262, .052), (1.33, .066), (1.45, .086), (1.560, .114), (1.572, .112), (1.556, .098), (1.45, .066), (1.33, .042), (1.262, .034)]
    y0 = TOP.hit(S, 0, 1.25)[0].y
    c.grid([[(x, y0+h-.030*(x/.556)**2.2, z-.055*(x/.556)**2) for z, h in prof] for x in X], PB, close=True, smooth=40, flip=True)
    strip(c, [(x, y0+.112-.030*(x/.556)**2.2, 1.562-.055*(x/.556)**2) for x in X], V((0, 1, .25)), .010, .018, CARB)
    # cheeks
    C = [(1.130, 1.338), (1.195, 1.404), (1.30, 1.430), (1.42, 1.462), (1.508, 1.500), (1.524, 1.496), (1.506, 1.395), (1.470, 1.300), (1.425, 1.222), (1.388, 1.208), (1.330, 1.256), (1.245, 1.304)]
    tw = lambda y, o: .560+.030*sm((1.36-y)/.2)+o; A = [V((tw(y, .008), y, z)) for z, y in C]; B = [V((tw(y, -.008), y, z)) for z, y in C]; D = [V((tw(y, .001), y, z)) for z, y in inset(np.array(C), -.006)]
    c.face(A, None, PB); c.face(B[::-1], None, PB); n = len(C)
    for i in range(n): j = (i+1) % n; c.mesh([A[i], A[j], D[j], D[i], B[j], B[i]], [(0, 3, 2, 1), (3, 5, 4, 2)], PB, 80, out=(0, 1.29, 1.36))
    for x in (.20,): W = [[V((x+a, y0+h, z)) for a, z in ((0, z0), (.007, z0+.02), (.005, z1-.02), (0, z1), (-.005, z1-.02), (-.007, z0+.02))] for h, z0, z1 in ((-.02, 1.20, 1.33), (.062, 1.27, 1.42))]; c.grid(W, PB, close=True, smooth=50, flip=False)

def outside(c, S):
    # mirrors
    c.part('mirrorR', (.752, .930, -.425), both=True); Q = [[(x, y0, z0), (x, y0, z1), (x, y1, z1), (x, y1, z0)] for x, y0, y1, z0, z1 in ((.790, .968, 1.030, -.462, -.392), (.800, .957, 1.042, -.492, -.387), (.862, .950, 1.056, -.512, -.382), (.912, .958, 1.058, -.486, -.377), (.924, .976, 1.046, -.452, -.378))]
    P, F = loft_cage(Q); cr = {}
    for a in range(4):
        for b in (1, 2): cr[(a*4+b, a*4+4+b)] = 2.6
    cr[(1, 2)] = 2.6; cr[(17, 18)] = 2.6; subd(c, P, F, PA, 1, cr, colfn=lambda f: BLK if f < 16 and f % 4 in (0, 1) else PB)
    M = frame_at((.861, 1.003, -.3815), (0, 0, 1)); n = 14; c.face([M @ V((.050*math.copysign(abs(math.cos(t))**.5, math.cos(t)), .037*math.copysign(abs(math.sin(t))**.5, math.sin(t)), 0)) for t in [2*math.pi*i/n for i in range(n)]], None, MET('#c3ccd4', 1.0))
    p, q = SIDE.hit(S, -.425, .925); c.grid([[V((x, y+a, z+b)) for a, b in ((-.009, -.032), (-.009, .032), (.009, .026), (.009, -.026))] for x, y, z in ((p.x-.01, .930, -.425), (.795, .948, -.425), (.830, .968, -.428))], BLK, close=True, smooth=40, flip=False)
    # wipers, aerial
    c.part('shell', both=False)
    for x0, z0, x1, z1 in ((.03, -.772, .53, -.672), (-.50, -.720, -.02, -.768)):
        L = [(lerp(x0, x1, t), lerp(z0, z1, t)-.022*math.sin(math.pi*t)+.035*t) for t in (0, .25, .5, .75, 1)]; P = [TOP.hit(S, abs(x), z)[0]+V((0, .008, 0)) for x, z in L]; P = [V((math.copysign(p.x, x) if x else 0, p.y, p.z)) for p, (x, z) in zip(P, L)]; strip(c, P, (0, 1, -.3), .012, .013, MAT('#070707', .3))
    p, n = TOP.hit(S, 0, .98); lathe_y(c, p+V((0, -.002, 0)), [(.020, 0), (.017, .010), (.006, .016)], 10, MAT('#0b0b0c', .5)); tube(c, [p+V((0, .012, 0)), p+V((0, .185, .085))], .0035, MAT('#0b0b0c', .4), 5, r2=.0016)
    # roof scoop
    c.part('extra', (0, 1.42, .17), both=True); X = [0, .055, .105, .140, .158, .166]; H = [1, .985, .93, .76, .42, 0]; Z = [-.005, .01, .05, .13, .24, .36, .46]; K = [.90, 1.0, 1.03, .96, .70, .30, 0]; hh = .066; rows = []
    for z, kk in zip(Z, K): t = 1-.28*sm((z-.05)/.45); rows.append([V((x*t, TOP.hit(S, x*t, z+.055*(x/.166)**2)[0].y-.003+hh*kk*h, z+.055*(x/.166)**2)) for x, h in zip(X, H)])
    c.grid(rows, PB, smooth=70, flip=False); mouth = [[V((p.x*.93, p.y-(.006 if j < 5 else -.004), p.z+.004)) for j, p in enumerate(rows[0])], [V((p.x*.93, lerp(p.y, 1.40, .10), p.z+.055)) for p in rows[0]]]; c.grid([rows[0], mouth[0]], PB, smooth=30, flip=True); c.grid(mouth, BLK, smooth=60, flip=True)
    b = mouth[1]; f = [V((p.x, TOP.hit(S, p.x, p.z)[0].y-.002, p.z)) for p in b]; c.grid([b, f], GRL, smooth=60, flip=True)

def lathe_y(c, p, prof, seg, st):
    W = [[V((p.x+r*math.cos(2*math.pi*j/seg), p.y+h, p.z+r*math.sin(2*math.pi*j/seg))) for j in range(seg)] for r, h in prof]; c.grid(W, st, close=True, smooth=50, flip=True); c.face(W[-1][::-1], None, st)

def louvres(c, S):
    c.part('hood', both=True)
    for j in range(3):
        rows = []
        for a, d in ((0, .004), (.014, .002), (.052, .017)): rows.append([p-n*d for p, n in (TOP.hit(S, x, -1.190+.044*j+a+.375*(x-.212)) for x in (.222, .30, .374))])
        c.grid(rows, CARB, smooth=50, flip=False)
def wheels(c):
    face = Style('#dcdcd8', MATTE, .82); dark = MAT('#0b0b0d', .8); lip = Style('#dcdcd8', MATTE, .82); cal = MAT('#a8190f', .8); cap = MAT('#0b0b0d', .85)
    for part, z, r, w, RR_, dish, front in (('wheelFR', c.zF, c.r, .250, .262, .038, True), ('wheelRR', c.zR, c.r2, .290, .266, .056, False)):
        at = (TX, r, z); c.part(part, at, both=True); tyre(c, at, r, w, RR_, seg=38); rim(c, at, w, RR_, face, MAT('#2a2a2b', .6), seg=38, lip=lip); spokes(c, at, w, RR_, 8, (0, 0), (.036, .030), dish, (.042, .022), face, Style('#b9b9b4', MATTE, .6), r0=.052, bev=.005, steps=5, power=2.3); hub(c, at, w, dish, face, dark, cap, r=.066, nr=.047, seg=18)
        brake(c, at, w/2-.014-dish-.050, .185, cal, part, front, seg=26)

SEATX, SEATY, SEATZ, WHEEL = .335, .415, .235, (-.335, .865, -.185)
def inside_(c, S, ws, rs, dlo):
    DK = CAB('#161618'); MID = CAB('#232326', .3); CLO = CAB('#8f8c88', .15); SHELL = MAT('#0e0e10', .8); SKY = CAB('#77756f', .1); CAGE = PA; c.part('shell', both=True)
    c.face([(0, .245, -.66), (0, .245, .66), (.706, .245, .66), (.706, .245, -.66)], None, DK); c.face([(0, .245, .66), (0, .50, .72), (.60, .50, .72), (.60, .245, .66)], None, DK); c.face([(0, .50, .72), (0, .54, 1.58), (.62, .54, 1.52), (.62, .50, .72)], None, CAB('#2a2a2d', .2))
    D = [(-.60, .905), (-.47, .930), (-.365, .925), (-.318, .898), (-.316, .845), (-.355, .82), (-.365, .70), (-.41, .52), (-.45, .26)]; X = [0, .20, .42, .60, .725]
    c.grid([[(x, y-.016*(x/.72)**2, z-.05*(x/.72)**2) for z, y in D] for x in X], MID, smooth=50, flip=True); c.grid([[(x, .872, -.3135-.05*(x/.72)**2), (x, .862, -.3125-.05*(x/.72)**2)] for x in X], CAB('#a8190f', .4), smooth=50, flip=True); c.face([(.725, y-.016, z-.05) for z, y in D]+[(.725, .30, -.64), (.725, .87, -.64)], None, MID)
    bucket(c, SEATX, SEATZ, SEATY, CLO, SHELL, belts=CAB('#a8190f', .25)); rbox(c, Matrix.Translation((SEATX, .245, SEATZ)) @ Matrix.Rotation(-math.pi/2, 4, 'X'), .30, .34, .10, DK, 0)
    rbox(c, Matrix.Translation((0, .245, -.06)) @ Matrix.Rotation(-math.pi/2, 4, 'X'), .16, .80, .20, MID, .02)
    patch(c, S, TOP, [0, .20, .38, .53], [-.05, .15, .40, .70, 1.0, 1.24], .024, SKY, flip=True); LIN = CAB('#33322f', .1); reveal(c, S, SIDE, dlo, .050, .026, LIN, step=.16); reveal(c, S, TOP, ws, .05, .026, LIN, step=.17); reveal(c, S, REAR, rs, .045, .026, LIN, step=.17)
    # half cage in body colour: hoop, stays to the rear towers, cross and harness bar
    r = .0195; hoop = [(.605, .30, .56), (.612, .72, .56), (.600, .95, .56), (.560, 1.14, .555), (.520, 1.255, .55), (.455, 1.305, .55), (.36, 1.325, .55), (0, 1.335, .55)]; tube(c, hoop, r, CAGE, 7, caps=False); tube(c, [(.515, 1.262, .565), (.500, .56, 1.36)], r, CAGE, 7, caps=False); tube(c, [(0, .80, .56), (.608, .80, .56)], r*.9, CAGE, 7, caps=False)
    rbox(c, Matrix.Translation((.500, .53, 1.37)) @ Matrix.Rotation(-math.pi/2, 4, 'X'), .11, .11, .008, CAGE, 0)
    c.part('shell', both=False); tube(c, [(.500, 1.24, .590), (-.505, .60, 1.33)], r*.9, CAGE, 7, caps=False); tube(c, [(-.500, 1.24, .592), (0.0, .925, .950)], r*.9, CAGE, 7, caps=False); tube(c, [(0.0, .915, .960), (.505, .60, 1.33)], r*.9, CAGE, 7, caps=False); tube(c, [(-.52, 1.24, .552), (.60, .82, .558)], r*.9, CAGE, 7, caps=False)
    wheel_ring(c, WHEEL, .165, 22, tr=.017, hubst=CAB('#a8190f', .4)); tube(c, [(WHEEL[0], WHEEL[1], WHEEL[2]+.0), (WHEEL[0], .82, -.38)], .028, MID, 7, caps=False)
    scr = Style('#050608', MATTE, .9); rbox(c, Matrix.Translation((WHEEL[0], .925, -.385)) @ Matrix.Rotation(math.radians(-14), 4, 'X'), .24, .075, .012, scr, .004); rbox(c, Matrix.Translation((.05, .865, -.312)) @ Matrix.Rotation(math.radians(-10), 4, 'X'), .22, .10, .010, scr, .004)
    tube(c, [(-.02, .44, -.10), (-.03, .66, -.13)], .010, MET('#8e9298', .6), 6); rbox(c, Matrix.Translation((-.03, .66, -.13)) @ Matrix.Rotation(-math.pi/2, 4, 'X'), .04, .04, .05, MAT('#e4e4e0', .6), .015)
    rbox(c, Matrix.Translation((0, 1.225, -.02)) @ Matrix.Rotation(math.radians(8), 4, 'X'), .22, .05, .016, Style('#0a0a0b', MATTE, .5), .008); driver(c, (-SEATX, SEATY+.01, SEATZ), WHEEL, grip=.165, helmet='#e9eaec', accent='#d8451c')
    c.part('doorR', (.776, .605, -.60), both=True); doorcard(c, S, [(.325, -.505, .37), (.42, -.545, .437), (.62, -.572, .466), (.85, -.588, .452), (.955, -.567, .443)], 3, .040, (-.46, .37), (.52, .72), (-.18, .26, .60), (-.38, .43), (-.42, -.22, .775))
    c.part('shell', both=True); c.face([(0, .245, -.60), (.77, .245, -.60), (.77, .70, -.60), (.725, .90, -.585), (0, .90, -.55)], None, BAY0); c.face([(.705, .246, -.57), (.705, .246, .46), (.764, .307, .46), (.764, .307, -.57)], None, SILL); c.grid([[(.752, .31, z), (.770, .70, z), (.725, .895, z)] for z in (-.535, -.655)], PA, smooth=50, flip=True); c.grid([[(.742, .30, z), (.762, .70, z), (.722, .945, z)] for z in (.70, .43)], PA, smooth=50, flip=True)
    # rear quarters and wheel towers from inside, tailgate frame
    c.grid([[(.50, .745, z), (.668, .750, z), (.690, .955, z)] for z in (.66, .95, 1.25, 1.42)], CARD, smooth=30, flip=True)

def bay(c, S):
    """Everything that shows when a part is gone: floor, engine bay, beams, silencer, load floor, spare wheel."""
    BK = BAY0; GR = BAY1; al = MET('#7d8085', .55); c.part('shell', both=True)
    for x, z0, z1, y0, y1 in ((.46, -1.62, -.73, .19, .19), (.70, -.73, .745, .192, .226), (.46, .745, 1.42, .226, .235)): c.face([(0, y0, z0), (x, y0, z0), (x, y1, z1), (0, y1, z1)], None, UND0)
    yb = lambda z: .192+.034*(z+.73)/1.475
    for x0, x1, z0, z1, st, d in ((.12, .38, -.69, -.03, UND1, .010), (.40, .67, -.69, -.03, UND1, .010), (.12, .38, .05, .70, UND1, .010), (.40, .67, .05, .70, UND1, .010), (.10, .69, -.02, .04, UND2, .018), (.04, .43, .80, 1.12, UND1, .008)): plank(c, x0, x1, z0, z1, yb(z0) if z1 < .75 else .226, st, d, y1=yb(z1) if z1 < .75 else .230)
    plank(c, .05, .42, -1.54, -.92, .19, UND1, .008); [tube(c, [(.30, .235, z+d), (.60, .29, z+d*.2)], .018, UND2, 5, caps=False) for z in (ZF, ZR) for d in (-.13, .12)]
    tub(c, .45, -1.56, -.80, .38, .80, BK); Z = [-1.52, -1.30, -1.05, -.69]
    for a, b in zip(Z[:-1], Z[1:]): x1 = .745 if a > -1.4 else .72; pa, pb = TOP.hit(S, x1, a)[0], TOP.hit(S, x1, b)[0]; c.face([(.45, .80, a), (.45, .80, b), (pb.x, pb.y-.034, b), (pa.x, pa.y-.034, a)], None, BK)
    c.grid([[(x, .76, z), (x, TOP.hit(S, x, z)[0].y-.013, z)] for x, z in ((0, -.792), (.30, -.777), (.56, -.725), (.715, -.655), (.765, -.672))], BK, smooth=50, flip=True); c.face([(0, .735, -1.66), (0, .735, -1.54), (.62, .735, -1.54), (.62, .735, -1.60)], None, BK); c.face([(.58, .72, -1.562), (0, .72, -1.562), (0, .80, -1.562), (.45, .795, -1.562), (.58, .765, -1.562)], None, BK)
    c.face([(.70, .22, -1.502), (.44, .22, -1.502), (.44, .775, -1.502), (.735, .765, -1.502), (.765, .62, -1.502), (.765, .32, -1.502)], None, BK); c.face([(.44, .47, 1.545), (.755, .47, 1.545), (.755, .62, 1.545), (.70, .84, 1.50), (.44, .84, 1.545)], None, BK)
    c.face([(.70, .24, -1.565), (0, .24, -1.565), (0, .74, -1.565), (.70, .74, -1.565)], None, BK); c.face([(0, .45, 1.60), (.70, .46, 1.60), (.70, .62, 1.60), (0, .62, 1.60)], None, BK)
    c.part('shell', both=False); rbox(c, frame_at((0, .52, -1.565), (0, 0, -1)), 1.10, .085, .05, MET('#54575c', .5), .01); rbox(c, frame_at((0, .37, -1.566), (0, 0, -1)), .86, .19, .03, GRL, 0); rbox(c, frame_at((0, .56, 1.60), (0, 0, 1)), 1.10, .080, .05, MET('#54575c', .5), .01)
    rbox(c, frame_at((0, .214, 1.27), (0, 1, 0), (0, 0, -1)), .62, .22, .17, UND2, .03); tube(c, [(.055, .212, -.70), (.055, .205, -.45), (.055, .215, .95), (.03, .245, 1.28)], .027, PIPE, 7, caps=False); rbox(c, frame_at((0, .195, -.62), (0, -1, 0), (0, 0, -1)), .18, .30, .035, GEAR, .012)
    # four cylinders across, red cover, airbox, strut brace
    rbox(c, frame_at((-.04, .46, -1.18), (0, 1, 0), (0, 0, -1)), .60, .34, .24, GR, .02); rbox(c, frame_at((-.04, .70, -1.18), (0, 1, 0), (0, 0, -1)), .54, .20, .085, MAT('#a8190f', .55), .02); rbox(c, frame_at((-.04, .785, -1.18), (0, 1, 0), (0, 0, -1)), .40, .06, .012, al, .004); rbox(c, frame_at((.33, .55, -1.38), (0, 1, 0), (0, 0, -1)), .24, .22, .20, GR, .03); rbox(c, frame_at((-.33, .55, -1.40), (0, 1, 0), (0, 0, -1)), .18, .22, .19, MAT('#101113', .5), .01)
    for i in range(4): tube(c, [(-.24+i*.133, .70, -1.28), (-.24+i*.133, .69, -1.38), (-.24+i*.133, .56, -1.44)], .021, al, 7)
    tube(c, [(-.40, .60, -1.47), (.42, .60, -1.47)], .030, al, 8); tube(c, [(-.60, .815, -1.06), (0, .860, -.92), (.60, .815, -1.06)], .014, PA, 6)
    c.part('hood', (0, .955, -.745), both=True); patch(c, S, TOP, [0, .25, .50, .66], [-1.50, -1.32, -1.10, -.92, -.82], .034, MAT('#101012', .2), flip=True); c.part('trunk', (0, .955, 1.600), both=True); patch(c, S, REAR, [0, .25, .48], [.655, .78, .92], .030, MAT('#101012', .2), flip=True)
    # behind the tailgate: side walls, back sill, a spare strapped to the floor
    c.part('shell', both=True); c.face([(.50, .54, .72), (.50, .54, 1.60), (.50, .96, 1.56), (.50, .96, .72)], None, BK); c.face([(0, .54, 1.605), (.50, .54, 1.605), (.50, .63, 1.625), (0, .63, 1.625)], None, BK) ; c.face([(.50, .54, 1.60), (.74, .54, 1.48), (.70, .90, 1.40), (.54, .94, 1.52)][::-1], None, BK)
    c.part('shell', both=False); c.frame(Matrix.Translation((.16, .555, 1.13)) @ Matrix.Rotation(math.pi/2, 4, 'Z')); wheel_lo(c, (0, 0, 0), .30, .17, .20, MET('#b4b7bd', .6), MAT('#141416', .5), seg=18, n=14); c.frame(); strip(c, [(-.12, .645, .92), (.16, .655, 1.13), (.44, .645, 1.34)], (0, 1, 0), .045, .006, CAB('#a8190f', .3))

def body_lo(c, S, k):
    """The far version: same surface, few quads, flat colours instead of holes."""
    WF, WR = wraps(S); k.pans[0].style = PA
    for n, p, st in (('visor', 'bumperF', BLK), ('mouth', 'bumperF', GRL), ('hood', 'hood', PA), ('ws', 'glassF', GLS), ('rs', 'glassR', GLS), ('side', 'glassRt', GLS), ('roof', 'shell', PB), ('tail', 'lights', BLK), ('band', 'trunk', BLK), ('gate', 'trunk', PA), ('door', 'doorR', PA), ('bf', 'bumperF', PA), ('br', 'bumperR', PA), ('low', 'shell', BLK)): k.pan(n, p, st, kind='flush')
    k.pan('diff', kind='hole', gap=0, r=.004, deep=.05, wall=BLK)
    wheel_arch(k, ZF, RF, OPF, top=.032, side=.10); wheel_arch(k, ZR, RR, OPR, top=.034, side=.10); T = lambda y: dict(where=lambda f: f.calc_center_median().y > y)
    k.cut([(-.3, .688), (.335, .690), (.945, .762), (.895, .690), (.66, .606), (.352, .600), (.335, .640), (-.3, .640)], WF, 'visor', of=['body']); k.cut([(-.3, .520), (.47, .520), (.64, .40), (.585, .268), (-.3, .262)], WF, 'mouth', of=['body'])
    k.cut([(-.3, -.748), (.28, -.732), (.588, -.610), (.560, -.24), (.540, -.07), (.30, -.112), (-.3, -.128)], TOP, 'ws', of=['body']); k.cut([(-.3, -.11), (.36, -.064), (.535, 0), (.516, .60), (.508, 1.26), (.30, 1.312), (-.3, 1.332)], TOP, 'roof', of=['body'], **T(1.15))
    k.cut([(-.535, .951), (.50, .985), (1.165, 1.012), (1.05, 1.27), (.80, 1.314), (.45, 1.32), (.17, 1.296), (-.27, 1.12)], SIDE, 'side', of=['body']); k.cut([(-.3, 1.318), (.28, 1.308), (.488, 1.278), (.546, 1.03), (.50, .985), (-.3, .978)], REAR, 'rs', of=['body'], where=lambda f: f.calc_center_median().z > 1.15)
    k.cut([(.520, .900), (.80, .902), (.985, .866), (.850, .690), (.535, .690)], WR, 'tail', of=['body']); k.cut([(-.3, .446), (.50, .438), (.63, .424), (1.35, .470), (1.35, .02), (-.3, .02)], WR, 'diff', of=['body'], where=lambda f: f.calc_center_median().z > 1.2); k.assign(lambda f, p: k.tag(f)[0] == 'R' and k.tag(f)[1] == 0, 'low', ['body'])
    # whole faces to the parts that can go missing: no extra cuts, the far version only needs the right piece to disappear
    k.assign(lambda f, p: p.z < -.76 and p.y > .78 and p.x < .72, 'hood', ['body']); k.assign(lambda f, p: -.60 < p.z < .46 and .30 < p.y < .95 and p.x > .6, 'door', ['body']); k.assign(lambda f, p: p.z > 1.45 and .64 < p.y < .95 and p.x < .52, 'gate', ['body']); k.assign(lambda f, p: p.z < -1.42 and p.y < .68, 'bf', ['body', 'low']); k.assign(lambda f, p: p.z > 1.44 and p.y < .66, 'br', ['body', 'low'])

def build_lo(S):
    c = Car('pico_lo', True, r=RF, r2=RR, zF=ZF, zR=ZR, track=2*TX); k = Skin(S, .42, lo=True); body_lo(c, S, k); k.tidy(); k.exact(); fair(k); build_skin(k, c); WF, WR = wraps(S); f, d = MAT('#dcdcd8', .8), MAT('#1c1c1e', .6)
    c.part('shell', both=True); liner(c, ZF, RF, OPF*1.032, .46, .83, RUB, seg=8, y0=.205, S=S); liner(c, ZR, RR, OPR*1.032, .46, .83, RUB, seg=8, y0=.45, y1=.21, S=S); [c.face([(.465, .19, z-.47), (.465, .19, z+.47), (.465, .74, z+.47), (.465, .74, z-.47)][::-1], None, RUB) for z in (ZF, ZR)]
    c.part('mirrorR', (.752, .930, -.425), both=True); rbox(c, frame_at((.862, 1.002, -.500), (0, 0, 1)), .122, .096, .118, PB, 0)
    for part, z, r, w, R_ in (('wheelFR', ZF, RF, .250, .262), ('wheelRR', ZR, RR, .290, .266)): c.part(part, (TX, r, z), both=True); wheel_lo(c, (TX, r, z), r, w, R_, f, d, seg=16, n=16)
    c.part('lights', both=True); P, W = lamp_line(S, WF, [(.372, .679), (.55, .7025), (.915, .7465)], -.006, .3); ribbon(c, P, W, .012, .004, LED)
    for q in ([(.392, .676), (.399, .618), (.518, .620), (.525, .692)], [(.566, .698), (.573, .624), (.690, .640), (.697, .714)]): P, W = on_skin(S, WF, q, -.003); ribbon(c, P, W, .010, .004, LED)
    for q in ([(.950, .850), (.80, .884), (.556, .882), (.556, .812), (.925, .794)], [(.920, .772), (.556, .787), (.556, .710), (.835, .711)]): P, W = on_skin(S, WR, q, -.014); ribbon(c, P, W, .014, .004, TLED)
    c.part('spoiler', (0, 1.36, 1.30), both=True); y0 = TOP.hit(S, 0, 1.25)[0].y; c.grid([[(x, y0+h-.030*q*q, z-.055*q*q) for z, h in ((1.245, .040), (1.33, .066), (1.45, .086), (1.572, .122), (1.45, .066), (1.33, .042))] for x, q in ((0, 0), (.33, .6), (.556, 1))], PB, close=True, smooth=40, flip=True)
    C = [(1.115, 1.332), (1.185, 1.402), (1.524, 1.496), (1.468, 1.262), (1.385, 1.165), (1.245, 1.300)]; q = [V((.560+.030*sm((1.36-y)/.2), y, z)) for z, y in C]; c.face([p+V((.007, 0, 0)) for p in q], None, PB); c.face([p-V((.007, 0, 0)) for p in q][::-1], None, PB)
    c.part('extra', (0, 1.42, .17), both=True); rows = [[V((x*t, TOP.hit(S, x*t, z)[0].y-.003+h*g, z)) for x, h in ((0, .064), (.12, .055), (.166, 0))] for z, t, g in ((0, 1, 1), (.13, 1, .96), (.44, .75, 0))]; c.grid(rows, PB, smooth=60, flip=False); c.face([rows[0][0], rows[0][1], rows[0][2], V((0, rows[0][2].y, 0))], None, BLK)
    c.part('shell', both=True); c.face([(0, .80, -.60), (0, .80, 1.45), (.68, .80, 1.35), (.74, .80, -.55)], None, CAB('#0c0c0e')); c.face([(0, .19, -1.5), (.70, .19, -1.5), (.70, .19, 1.5), (0, .19, 1.5)], None, RUB); hoop = [(.60, .80, .56), (.56, 1.15, .555), (.46, 1.31, .55), (0, 1.33, .55)]; ribbon(c, hoop, V((0, 0, 1)), .04, .004, PA)
    c.part('bumperR', both=False); c.face([(x, y, 1.782) for x, y in ((-.24, .485), (.24, .485), (.24, .588), (-.24, .588))], None, MAT('#e9ebee', .5)); c.part('bumperR', both=True); lathe_z(c, Matrix.Translation((.072, .335, 1.60)), [(.058, 0), (.060, .19), (.046, .19), (.0, .08)], 8, [MET('#85888c', .5), MET('#a3a6aa', .56), Style('#0a0908', MATTE, .08)]); blades(c, (.478, 1.742), (.232, 1.40), (.560, .50), (.335,), bow=.045, drop=.022, rows=2)
    c.sides = (1,); c.mat = None; c.part('shell', both=False); import dummy
    for P, N, I, st in dummy.parts((-SEATX, SEATY+.01, SEATZ), WHEEL, lo=True, legs=False):
        for q in I.tolist(): c.tri([P[i].tolist() for i in q], [N[i].tolist() for i in q], st)
    return c

def main():
    t0 = time.time(); out = sys.argv[1]; T = lambda s: print(f'{time.time()-t0:5.1f}s {s}'); RAW = '--raw' in sys.argv
    if '--form' in sys.argv: S = Surface(cage(), level=5, features=features); form(S, [(TX, ZF, .25, RF), (TX, ZR, .25, RR)], out, 'pico'); T('form'); return
    c = Car('pico', r=RF, r2=RR, zF=ZF, zR=ZR, track=2*TX); c.shape_key = ('t17', HEM, ZF, ZR, RF, RR, OPF, OPR, BLADE.tolist(), BF.tolist(), BR.tolist(), [m.tolist() for m in MASK])
    S, k, (WF, WR, ws, rs, dlo) = skin_of('pico', cage, features, lambda S: Skin(S, .092, lambda tag, a, b: .083 if tag[0] == 'R' and 6 <= tag[2] < 23 else .095), body, c, T, 165, '--quick' in sys.argv)
    for n, v, d, st, p in (('slot', WF, .036, GRL, 'bumperF'), ('mouth', WF, .070, GRL, 'bumperF'), ('gill', WF, .055, BLK, 'bumperF'), ('lamp', WF, .064, BLK, 'lights'), ('tail', WR, .050, BLK, 'lights'), ('plate', WR, .018, PA, 'bumperR'), ('outlet', WR, .032, BLK, 'bumperR'), ('vent', TOP, .024, GRL, 'hood')): k.cover(c, k.lines[n], v, d, st, p, grow=.016 if n in ('tail', 'lamp') else .004)
    liner(c, ZF, RF, OPF+.007, .46, .845, RUB, y0=.205, y1=.205, S=S); liner(c, ZR, RR, OPR+.007, .46, .850, RUB, y0=.45, y1=.21, S=S); T(f'{c.m.tris()} with floors')
    for f, a in ((lamps, (S, WF, WR)), (face_, (S, WF)), (aero, (S, WF, WR)), (spoiler, (S,)), (outside, (S,)), (louvres, (S,)), (wheels, ()), (inside_, (S, ws, rs, dlo)), (bay, (S,))): n = c.m.tris(); c.frame(); f(c, *a); T(f'{f.__name__} {c.m.tris()-n}')
    c.meta.update(lamps=[[-.53, .67, -1.72], [.53, .67, -1.72]], tails=[[-.66, .80, 1.66], [.66, .80, 1.66]], exhaust=[[.072, .335, 1.80], [-.072, .335, 1.80]], tailLine=spots(lamp_line(S, WR, [(.58, .797), (.75, .797), (.93, .800)], .004)[0], 6), lampLine=spots(lamp_line(S, WF, [(.38, .672), (.55, .69), (.74, .72), (.91, .742)], .004)[0], 6))
    m = c.done(); T(f'{m.tris()} triangles'); it = lift(m.finish(ao=not RAW, rays=24, dist=1.1, n16=True)); T(f"{len(it['P'])} corners"); items = [it]
    if not RAW or '--lo' in sys.argv: l = build_lo(S); meta = dict(m.meta); m2 = l.done(); meta.update({q: m2.meta[q] for q in ('lo', 'hi', 'has')}); m2.meta = meta; it = lift(m2.finish(ao=not RAW, rays=24, dist=1.1, n16=True)); T(f"far version {m2.tris()} triangles, {len(it['P'])} corners"); items.append(it)
    write_pack(out, items)
if __name__ == '__main__': main()
