"""City pod: a friendly electric city car that drives itself, built with kit_a. Usage: python car_hatch.py out.bin [--raw | --form]"""
import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from car_small_common import *

ZF, ZR, RW, TX, OP = -1.10, 1.12, .330, .725, .372

def cage():
    s = BoxCage(6, 15, 5)
    mid = R((0,.800,-1.668),(0,.876,-1.570),(0,.938,-1.415),(0,.982,-1.245),(0,1.012,-1.095),(0,1.165,-.86),(0,1.335,-.575),(0,1.465,-.28),(0,1.532,.01),(0,1.557,.37),(0,1.555,.76),(0,1.536,1.12),(0,1.500,1.42),(0,1.30,1.545),(0,1.07,1.640),(0,.86,1.690))
    rail = R((.46,.792,-1.618),(.50,.864,-1.505),(.545,.922,-1.355),(.585,.962,-1.18),(.615,.990,-1.02),(.628,1.128,-.775),(.622,1.280,-.495),(.608,1.402,-.215),(.597,1.466,.05),(.590,1.488,.38),(.588,1.486,.76),(.583,1.468,1.10),(.578,1.434,1.365),(.598,1.260,1.475),(.615,1.050,1.565),(.618,.855,1.618))
    s.top(0, mid).top(1, crown(mid, rail, .38)).top(2, crown(mid, rail, .72)).top(3, rail)
    s.top(4, R((.565,.782,-1.572),(.612,.843,-1.445),(.658,.893,-1.29),(.694,.928,-1.115),(.717,.976,-.965),(.718,1.058,-.745),(.705,1.144,-.48),(.693,1.210,-.215),(.686,1.248,.04),(.682,1.263,.38),(.681,1.263,.76),(.678,1.250,1.09),(.678,1.220,1.325),(.700,1.110,1.405),(.716,.970,1.480),(.716,.835,1.528)))
    s.top(5, R((.640,.771,-1.517),(.697,.822,-1.38),(.738,.860,-1.22),(.759,.890,-1.07),(.767,.916,-.93),(.766,.937,-.71),(.762,.949,-.46),(.760,.955,-.21),(.759,.958,.04),(.760,.963,.38),(.762,.974,.76),(.763,.989,1.07),(.763,.996,1.275),(.767,.962,1.350),(.769,.895,1.413),(.765,.815,1.455)))
    s.top(6, R((.700,.756,-1.45),(.753,.796,-1.305),(.786,.824,-1.15),(.799,.845,-1.01),(.801,.862,-.88),(.800,.875,-.69),(.797,.884,-.45),(.796,.888,-.21),(.796,.891,.04),(.797,.895,.38),(.802,.904,.76),(.806,.915,1.04),(.803,.918,1.225),(.800,.895,1.302),(.794,.850,1.370),(.786,.795,1.412)))
    fr = [(0,-1.772),(.20,-1.766),(.38,-1.742),(.52,-1.698),(.635,-1.625),(.72,-1.525)]; re = [(.745,1.565),(.670,1.640),(.560,1.695),(.40,1.735),(.205,1.755),(0,1.761)]
    side = {6:(.768,-1.41),7:(.800,-1.26),8:(.815,-1.12),9:(.817,-.99),10:(.814,-.87),11:(.809,-.69),13:(.803,-.21),15:(.803,.38),16:(.807,.76),17:(.815,1.04),18:(.815,1.22),19:(.808,1.32),20:(.800,1.41),21:(.785,1.485)}
    pl = plan(fr, side, re, s.C)
    def ring(r, yf, yr, dx, df, dr): s.ring(r, {c: (x, lerp(yf, yr, sm((z+1.2)/2.2)) if 6 <= c < 22 else (yf if c < 6 else yr), z) for c, (x, z) in pl(df, dx, dr).items()})
    ring(4, .690, .705, .006, .032, .022); ring(3, .545, .570, 0, 0, 0); ring(2, .395, .420, .004, .002, 0); ring(1, .275, .300, .022, .022, .025); ring(0, .205, .235, .075, .09, .10)
    s.weave()
    s.crease(s.col(4, 0, 4), [1.8, 1.8, 1.6, .8]); s.crease(s.col(12, 0, 4), [2.4, 2.4, 2.2, 1.2]); s.crease(s.row(5, 4, 13), [1.0, 2.2, 2.6, 2.6, 2.6, 2.6, 2.4, 1.6, .8]); s.crease(s.row(6, 0, 15), [.8]+[1.3]*13+[.8]); s.crease(s.col(0, 0, 6), 1.2); s.crease(s.col(15, 0, 6), 1.0)
    return s
def features(S):
    return [arch_flare(ZF, RW, OP, h=.022, low=.18, lip=.050, soft=.014, w=.10, step=.8), arch_flare(ZR, RW, OP, h=.022, low=.18, lip=.050, soft=.014, w=.10, step=.8), bump(lambda x, y, z, N: -.009*np.exp(-((y-.44)/.15)**2)*nsm((z+.75)/.65)*nsm((.80-z)/.65)*(x > .5), (1, 0, 0))]          # a soft hollow above the sill


def wraps(S):
    r = S.cage.R[3]; return Wrap([(0, -1.772)]+[(r[i][0], r[i][2]) for i in range(1, 10)]), Wrap([(0, 1.761)]+[(r[i][0], r[i][2]) for i in (26, 25, 24, 23, 22, 21, 20, 19, 18, 17)])
HEM = [(.485, .02), (.515, .428), (.76, .430), (1.40, .440), (1.40, .02)]      # open below this line at the back: the tyres show
PLA = Style('#202124', MATTE, .30)      # the grey plastic of a car that parks by touch
BANDF = rounded([(-.08, .786, 0), (.42, .791, .3), (.76, .802, .06), (.895, .778, .035), (.885, .712, .035), (.76, .690, .06), (.42, .690, .3), (-.08, .692, 0)])
BANDR = rounded([(-.08, .862, 0), (.45, .864, .3), (.74, .870, .06), (.870, .846, .035), (.862, .772, .035), (.74, .753, .06), (.45, .752, .3), (-.08, .750, 0)])
def body(c, S, k):
    cg = S.cage; WF, WR = wraps(S); cut0 = k.cut; k.cut = lambda *a, **o: cut0(*a, **{'tol': .0028, **o}); k.pans[0].style = PA; L = k.lines = {}; up = lambda f: f.normal.y > .5; thin = dict(gap=.0055, r=.0024, deep=.0024)
    for q in k.pans: q.gap, q.r, q.deep = .0055, .0024, .0024
    for z in (ZF, ZR): wheel_arch(k, z, RW, OP, lip=.050, soft=.014, top=.085, side=.125, hem=(0, .0045, .028, False, PLA))
    k.beside(S.line(cg.hoop(5, 7, 20)), SIDE, [-.014])
    # nose: a dark band like a pair of spectacles; a small mouth is all an electric car needs
    k.pan('band', 'bumperF', BLK, off=.002, wall=RUB, **thin); k.cut(BANDF, WF, 'band'); k.pan('lamp', 'lights', LEN, kind='flush', gap=0, r=.0015, deep=.034, wall=BLK, off=.0005); L['lamp'] = rounded([(.455, .782), (.76, .791), (.880, .771), (.872, .718), (.76, .700), (.455, .700)], [.03, .06, .03, .03, .06, .03]); k.cut(L['lamp'], WF, 'lamp', of=['band'])
    k.pan('mouth', kind='hole', gap=0, r=.006, deep=.05, wall=PLA); L['mouth'] = rounded([(-.08, .440), (.40, .440), (.500, .385), (.460, .300), (-.08, .296)], [0, .05, .045, .03, 0]); k.cut(L['mouth'], WF, 'mouth', of=['body'])
    # bonnet, cowl, screens, black pillars, second colour on the roof
    k.pan('hood', 'hood', PA, **thin); cowl = path2([(-.08, -1.108), (.30, -1.092), (.52, -1.040), (.690, -.935)], .03)
    k.cut(join(cowl, rounded([(.690, -.935, 0), (.745, -.985, .04), (.758, -1.10, 0), (.735, -1.27, 0), (.690, -1.42, 0), (.63, -1.8, 0), (-.08, -1.8, 0)])[1:]), TOP, 'hood', of=['body'], where=lambda f: f.normal.y > .2 and f.calc_center_median().y > .775)
    k.pan('cowl', 'shell', TRIM, off=.004, **thin); k.cut(join(cowl, [(.700, -.86), (.60, -.80), (-.08, -.98)]), TOP, 'cowl', of=['body'])
    k.pan('apil', 'shell', BLK, off=.002, **thin); k.cut([(-.93, .950), (-.70, 1.060), (-.44, 1.212), (-.205, 1.330), (-.13, 1.365), (-.13, 1.50), (-.30, 1.50), (-.60, 1.37), (-.90, 1.16), (-1.10, 1.03), (-1.06, .955)], SIDE, 'apil', of=['body'], where=lambda f: f.calc_center_median().x > .40)
    ws = join(path2([(-.08, -1.065), (.28, -1.050), (.48, -1.005), (.595, -.925)], .03), path2([(.612, -.86), (.610, -.62), (.598, -.38), (.580, -.235)], .04), path2([(.555, -.208), (.30, -.262), (-.08, -.278)], .04))
    k.pan('wsf', 'glassF', BLK, kind='glass', off=.003, gap=.005, r=.003, deep=.003, wall=RUB); k.pan('ws', 'glassF', GLS, kind='glass', off=.003); k.cut(ws, TOP, 'wsf', of=['body', 'cowl', 'apil']); k.cut(inset(ws, .030), TOP, 'ws', of=['wsf'])
    k.pan('roof', 'shell', PB, **thin); k.cut(join(path2([(-.08, -.32), (.30, -.30), (.545, -.25)], .04), path2([(.576, -.13), (.566, .05), (.560, .38), (.558, .76), (.553, 1.10), (.548, 1.345)], .05), path2([(.515, 1.392), (.30, 1.432), (-.08, 1.458)], .05)), TOP, 'roof', of=['body', 'apil'], where=lambda f: f.calc_center_median().y > 1.2)
    dlo = rounded([(-.885, .985, .015), (-.25, .985, 0), (.55, .992, 0), (1.175, 1.022, .06), (1.205, 1.30, .09), (1.09, 1.420, .10), (.76, 1.452, 0), (.38, 1.455, 0), (.05, 1.430, .3), (-.21, 1.350, .3), (-.46, 1.225, 0), (-.72, 1.076, 0)])
    k.pan('sidef', 'glassRt', BLK, kind='glass', off=.003, gap=.005, r=.003, deep=.003, wall=RUB); k.pan('side', 'glassRt', GLS, kind='glass', off=.003); k.cut(dlo, SIDE, 'sidef', of=['body', 'apil']); g = inset(dlo, .020); k.cut(clip(clip(g, 0, -.590, 1), 0, .465, -1), SIDE, 'side', of=['sidef']); k.cut(clip(g, 0, .535, 1), SIDE, 'side', of=['sidef']); k.cut(clip(g, 0, -.640, -1), SIDE, 'side', of=['sidef'])
    # one wide sliding door, its rail behind it
    k.pan('door', 'doorR', PA, **thin); k.cut(rounded([(-.610, .990, 0), (-.622, .80, .2), (-.600, .335, .06), (.440, .345, .09), (.505, .62, .3), (.500, 1.00, 0), (.0, .99, 0)]), SIDE, 'door', of=['body'])
    k.pan('handle', 'doorR', BLK, off=.002, gap=.003, r=.0015, deep=.0015); k.cut(rounded([(-.545, .846), (-.390, .848), (-.390, .820), (-.545, .818)], .013), SIDE, 'handle', of=['door']); k.pan('rail', 'shell', BLK, kind='flush', off=.004); k.cut(rounded([(.560, .868), (1.215, .887), (1.215, .872), (.560, .853)], .005), SIDE, 'rail', of=['body']); rule(k, 'rail', 'body', None)
    # tail: glass hatch down to the light band
    rs = rounded([(-.08, 1.462, 0), (.28, 1.448, .3), (.492, 1.408, .05), (.572, 1.06, .06), (.540, .960, .06), (-.08, .945, 0)])
    k.pan('gate', 'shell', PA, **thin); k.cut(rounded([(-.08, 1.490, 0), (.30, 1.474, .3), (.530, 1.430, .05), (.632, 1.05, .1), (.625, .885, .05), (-.08, .882, 0)]), REAR, 'gate', of=['body', 'roof'], where=lambda f: f.calc_center_median().z > 1.2)
    k.pan('rsf', 'glassR', BLK, kind='glass', off=.003, gap=.005, r=.003, deep=.003, wall=RUB); k.pan('rs', 'glassR', GLS, kind='glass', off=.003); k.cut(rs, REAR, 'rsf', of=['gate'], where=lambda f: f.calc_center_median().z > 1.2); k.cut(inset(rs, .032), REAR, 'rs', of=['rsf'])
    k.pan('bandr', 'lights', BLK, off=.002, wall=RUB, **thin); k.cut(BANDR, WR, 'bandr', of=['body', 'gate']); k.pan('tail', 'lights', LEN, kind='flush', gap=0, r=.0015, deep=.034, wall=BLK, off=.0005); L['tail'] = rounded([(.430, .852), (.74, .859), (.855, .839), (.849, .778), (.74, .764), (.430, .763)], [.03, .06, .03, .03, .06, .03]); k.cut(L['tail'], WR, 'tail', of=['bandr'])
    # bumpers
    k.pan('bumperF', 'bumperF', PA, **thin); k.cut([(-.08, .05), (1.3, .05), (1.3, .50), (1.02, .53), (.94, .62), (.895, .745), (.80, .74), (-.08, .74)], WF, 'bumperF', of=['body'])
    k.pan('gone', kind='hole', gap=0, r=.004, deep=.05, wall=PLA); k.cut(rounded(HEM, [0, .015, .1, 0, 0]), WR, 'gone', of=['body'], where=lambda f: f.calc_center_median().z > 1.2)
    k.pan('bumperR', 'bumperR', PA, **thin); k.cut([(-.08, .05), (1.3, .05), (1.3, .50), (.99, .53), (.915, .63), (.865, .81), (.80, .80), (-.08, .80)], WR, 'bumperR', of=['body'])
    k.assign(lambda f, p: p.z > 1.30 and p.y < .45, 'bumperR', ['body']); k.assign(lambda f, p: p.z < -1.30 and p.y < .45, 'bumperF', ['body'])          # what faces the ground at the corners
    ring = lambda f, p: any(math.hypot(p.z-z, p.y-RW) < OP+.0505 for z in (ZF, ZR)) and p.x > .5; low = lambda f, p: k.tag(f)[0] == 'R' and k.tag(f)[1] == 0
    for n, p, o in (('trimF', 'bumperF', 'bumperF'), ('trimR', 'bumperR', 'bumperR'), ('trim', 'shell', 'body')): k.pan(n, p, PLA, kind='flush', gap=.0055, r=.0024, deep=.0024); k.assign(lambda f, p: ring(f, p) or low(f, p), n, [o]); rule(k, n, o, None)
    k.cut([(-.08, .424), (.60, .424), (.60, .02), (-.08, .02)], WR, 'trimR', of=['bumperR'], where=lambda f: f.calc_center_median().z > 1.2)
    for a, b in (('wsf', 'ws'), ('rsf', 'rs'), ('sidef', 'side'), ('trim', 'trimF'), ('trim', 'trimR')): rule(k, a, b, None)
    return WF, WR, ws, rs, dlo

SPECS = rounded([(.492, .770), (.772, .775), (.776, .711), (.492, .711)], .0312, step=.03); SPECR = rounded([(.476, .840), (.742, .843), (.746, .779), (.476, .778)], .0312, step=.03)
def lamps(c, S, WF, WR):
    c.part('lights', (0, .74, -1.74), both=True)
    P, W = on_skin(S, WF, SPECS, .010); ribbon(c, P, W, .0115, .007, LED, True); P, W = lamp_line(S, WF, [(.780, .743), (.830, .744), (.872, .744)], .008, .06); ribbon(c, P, W, .008, .006, LED)          # glasses: a ring for each eye, the arm round the corner, the bridge
    for u in (.575, .690): p, n = WF.hit(S, u, .7415); w = WF.dir(p); M = frame_at(p-w*.026, w); lathe_z(c, M, [(.024, 0), (.021, .010), (.012, .013), (0, .015)], 10, [MET('#8d9197', .85), MAT('#141a22', 1.0), Style('#dfe9f5', HEAD, .9, .8)])
    P, W = on_skin(S, WR, SPECR, .010); ribbon(c, P, W, .0125, .007, TLED, True); P, W = lamp_line(S, WR, [(.750, .811), (.800, .811), (.846, .809)], .008, .06); ribbon(c, P, W, .009, .006, TLED); P, W = lamp_line(S, WR, [(.525, .8095), (.62, .8095), (.700, .8095)], .020, .1); ribbon(c, P, W, .026, .006, MAT('#b9bcc2', .9))
    P, W = lamp_line(S, WF, [(0, .741), (.25, .741), (.49, .741)], -.0005, .13); ribbon(c, P, W, .0055, .003, LED); P, W = lamp_line(S, WR, [(0, .809), (.25, .809), (.474, .809)], -.0005, .13); ribbon(c, P, W, .0065, .003, TLED)

def details(c, S, WF, WR):
    c.part('bumperF', (-.78, .40, -1.52), both=True)
    P, W = lamp_line(S, WF, [(0, .368), (.22, .368), (.445, .368)], .026, .24); ribbon(c, P, W, .016, .020, PLA)
    p, n = REAR.hit(S, 0, .560); M = frame_at(p+V((0, 0, .001)), (0, 0, 1)); c.part('bumperR', both=False); rbox(c, M, .48, .122, .004, PLA, 0, skip=('-z',)); rbox(c, M @ Matrix.Translation((0, 0, .003)), .46, .104, .004, MAT('#e9ebee', .5), 0, skip=('-z',)); label(c, M @ Matrix.Translation((0, 0, .0076)), 'KEV 417', .088, MAT('#15171c', .4), res=1)
    c.part('bumperR', (-.78, .44, 1.56), both=True); P, W = lamp_line(S, WR, [(.585, .530), (.690, .533)], -.004, .2); ribbon(c, P, W, .020, .003, Style('#8c0f0c', MATTE, .9))
    # cameras instead of mirrors
    c.part('mirrorR', (.765, .985, -.70), both=True); rbox(c, Matrix.Translation((.822, .982, -.690)) @ Matrix.Rotation(-.10, 4, 'Y'), .118, .034, .100, PB, .012); rbox(c, Matrix.Translation((.856, .982, -.5915)), .034, .024, .003, Style('#0a0d12', MATTE, .97), 0, skip=('-z',))
    c.part('shell', both=False); L = [(-.42, -1.062), (-.12, -1.055), (.20, -1.030), (.44, -.985)]; ribbon(c, [V((math.copysign(q.x, x), q.y+.008, q.z)) for q, (x, z) in ((TOP.hit(S, abs(x), z)[0], (x, z)) for x, z in L)], V((0, 1, -.3)), .020, .012, MAT('#070707', .3))

def sensors(c, S):
    """The brow over the windscreen: a flat pod with a dark visor, three cameras and the turning laser head."""
    c.part('extra', (0, 1.54, -.02), both=True); X = [0, .12, .22, .285, .312]; Z = [(-.255, .30, .0), (-.262, .80, .0), (-.205, 1.0, .0), (.02, .96, .0), (.26, .55, .02), (.40, .0, .05)]; rows = []
    y = lambda x, z: TOP.hit(S, x, z)[0].y
    for z, h, q in Z: rows.append([V((x*(1-q), y(x*(1-q), z+.10*(x/.312)**2)-.004+.082*h*(1 if j < 3 else (.93 if j == 3 else 0)), z+.10*(x/.312)**2)) for j, x in enumerate(X)])
    c.grid([[V((p.x, y(p.x, p.z)-.004, p.z+.004)) for p in rows[0]]]+rows, PB, smooth=45, flip=False, colfn=lambda i, j: Style('#07090c', MATTE, .97) if i in (0, 1) and j < 3 else PB)
    for x in (0, .170):
        c.sides = (1,) if x == 0 else (1, -1); q = V((x, 1.505, -.62)); p, n = V((x, rows[1][1].y-.022, rows[1][0].z+.10*(x/.312)**2-.002)), V((0, .10, -1)); lathe_z(c, frame_at(p, n), [(.0165, 0), (.0150, .006), (.0095, .003), (0, .005)], 10, [MET('#7f8389', .8), MAT('#050608', .9), MAT('#1b2a3a', 1.0)])
    c.sides = (1,); y1 = rows[3][0].y; at = Matrix.Translation((0, y1-.004, .045)) @ Matrix.Rotation(-math.pi/2, 4, 'X'); lathe_z(c, at, [(.074, 0), (.072, .018), (.064, .020), (.064, .064), (.070, .066), (.066, .082), (0, .085)], 16, [PB, PB, Style('#0a0d14', MATTE, .97), PB, PB, PB])
    c.sides = (1, -1); ribbon(c, [V((p.x, p.y+.008, p.z-.004)) for p in rows[0][:4]], V((0, .1, -1)), .006, .003, Style('#35d6c8', GLOW, .8, .55))

def wheels(c):
    blade = Style('#8d9297', MATTE, .74); face = Style('#c9ccd0', METAL, .62); dark = MAT('#101113', .7); Rr = .243
    for part, z, w in (('wheelFR', ZF, .210), ('wheelRR', ZR, .236)):
        h = w/2;         at = (TX, RW, z); X, Y, Q = at; c.part(part, at, both=True); lathe(c, [(-h+.01, Rr), (-h, RW-.030), (-h+.035, RW), (h-.035, RW), (h-.004, RW-.026), (h, RW-.055), (h-.012, Rr)], 24, [TYRE_S, TYRE_S, TYRE_T, TYRE_T, TYRE_S, TYRE_S], at, 50)
        lathe(c, [(h-.020, Rr+.008), (h-.014, Rr-.001), (h-.024, Rr-.014), (h-.050, .19), (h-.038, 0)], 24, [face, face, dark, dark], at, 40); lathe(c, [(-h+.02, Rr-.002), (-h+.10, .10), (-h+.10, 0)][::-1], 8, [RUB, RUB], at, 60)
        for i in range(5):      # five broad blades over the dark disc: an aero cover
            a0 = 2*math.pi*i/5+.3; pt = lambda r, a, x: V((X+x, Y+r*math.sin(a), Q+r*math.cos(a))); rows = [[pt(r, a0+s*u, x-(.010 if abs(u) == 1 else 0)) for u in (-1, -.88, 0, .88, 1)] for r, s, x in ((.040, .62, h-.030), (.120, .50, h-.032), (.226, .47, h-.018))]; c.grid(rows, blade, smooth=40, flip=True)

def inside_(c, S, ws, rs, dlo):
    DK = CAB('#1b1c1f'); LT = CAB('#a9a49b', .2); MID = CAB('#4a4b50', .3); SKY = CAB('#c3c0ba', .1); LIN = CAB('#8d8a84', .1); c.part('shell', both=True)
    [c.face([(0, .30, a), (0, .30, b), (x, .30, b), (x, .30, a)], None, DK) for x, a, b in ((.48, -.93, -.70), (.745, -.70, .72), (.48, .72, 1.45))]
    I = Matrix.Rotation(-math.pi/2, 4, 'X')
    # two benches that look at each other, a table between them, no driver's seat anywhere
    rbox(c, Matrix.Translation((.245, .30, 1.00)) @ I, .48, .52, .24, LT, .04, skip=('-z',)); rbox(c, Matrix.Translation((.245, .55, 1.27)) @ Matrix.Rotation(math.radians(-14), 4, 'X') @ I, .48, .13, .52, LT, .04, skip=('-z',)); rbox(c, Matrix.Translation((.245, 1.075, 1.40)) @ I, .26, .08, .15, MID, .03, skip=('-z',))
    rbox(c, Matrix.Translation((.32, .30, -.55)) @ I, .60, .46, .22, LT, .04, skip=('-z',)); rbox(c, Matrix.Translation((.32, .52, -.80)) @ Matrix.Rotation(math.radians(13), 4, 'X') @ I, .60, .12, .44, LT, .04, skip=('-z',)); rbox(c, Matrix.Translation((.32, .96, -.885)) @ I, .26, .08, .14, MID, .03, skip=('-z',))
    c.face([(0, .97, -1.07), (.70, .94, -.90), (.70, .90, -.86), (0, .90, -.92)], None, MID); c.face([(0, .90, -.92), (.70, .90, -.86), (.72, .30, -.90), (0, .30, -.92)][::-1], None, MID)
    patch(c, S, TOP, [0, .30, .55], [-.18, .20, .75, 1.36], .024, SKY, flip=True); reveal(c, S, SIDE, dlo, .05, .024, LIN, step=.20); reveal(c, S, TOP, ws, .045, .024, LIN, step=.24); reveal(c, S, REAR, rs, .045, .024, LIN, step=.24)
    c.part('doorR', (.805, .639, -.62), both=True); doorcard(c, S, [(.343, -.575, .40), (.42, -.604, .46), (.66, -.612, .502), (.975, -.610, .499)], 2, .016, (-.50, .38), (.55, .76), (-.20, .22, .62), (-.42, .45), (-.48, -.28, .82), soft=CAB('#a9a49b', .2), cheap=True)
    c.part('shell', both=True); c.grid([[(.740, .32, z), (.765, .70, z), (.735, .955, z)] for z in (.52, .70)], MID, smooth=50, flip=True); c.grid([[(.50, .30, z), (.50, .72, z), (.750, .74, z), (.735, .955, z)] for z in (.70, 1.38)], MID, smooth=30, flip=True); c.face([(.740, .30, -.62), (.740, .30, .52), (.776, .332, .52), (.776, .332, -.62)], None, SILL); c.face([(0, .30, 1.45), (.70, .30, 1.45), (.70, .96, 1.45), (0, .96, 1.50)][::-1], None, MID)
    c.part('shell', both=False); rbox(c, Matrix.Translation((0, .30, .22)) @ I, .10, .10, .36, MID, 0); rbox(c, Matrix.Translation((0, .655, .22)) @ I, .42, .34, .022, CAB('#26272b', .5), .008); rbox(c, Matrix.Translation((0, 1.02, -.955)) @ Matrix.Rotation(.2, 4, 'X'), .46, .20, .014, Style('#0a1420', MATTE, .95), .004)

def well(c, S, z, y0, y1, seg=20, x0=.50):
    """Wheel house that starts right behind the edge of the opening, so the plastic trim needs no wall of its own."""
    c.part('shell', both=True); r = OP+.002; a0, a1 = (math.asin((q-RW)/r) for q in (y0, y1)); A = [a0+(math.pi-a1-a0)*i/seg for i in range(seg+1)]; W = []
    for a in A: p, n = SIDE.hit(S, z+r*math.cos(a), RW+r*math.sin(a)); x = p.x if p is not None else W[-1][0][0]; W.append([(x-.003, RW+r*math.sin(a), z+r*math.cos(a)), (x0, RW+(r+.004)*math.sin(a), z+(r+.004)*math.cos(a))])
    c.grid(W, RUB, flip=True, smooth=60); P = [W[i][1] for i in range(0, seg+1, 2)]; m = len(P)-1
    for i in range(m//2): c.face([P[i], P[m-i], P[m-i-1], P[i+1]] if m-i-1 != i+1 else [P[i], P[m-i], P[i+1]], V((1, 0, 0)), RUB)

def under(c, S, WR):
    BK = BAY0; GR = BAY1; c.part('shell', both=True)
    for x, z0, z1, y0, y1 in ((.48, -1.60, -.70, .21, .21), (.70, -.70, .72, .21, .235), (.48, .72, 1.60, .235, .25)): c.face([(0, y0, z0), (x, y0, z0), (x, y1, z1), (0, y1, z1)], None, UND0)
    plank(c, .0, .60, -.60, -.02, .213, UND2, .012, y1=.221); plank(c, .0, .60, .04, .62, .222, UND2, .012, y1=.232); plank(c, .05, .43, .80, 1.50, .236, UND1, y1=.247)
    tub(c, .46, -1.52, -1.09, .40, .80, BK); c.face([(.46, .80, -1.50), (.46, .80, -.98), (.735, .835, -.98), (.64, .765, -1.50)], None, BK); c.grid([[(x, .78, z), (x, TOP.hit(S, x, z)[0].y-.011, z)] for x, z in ((0, -1.097), (.30, -1.081), (.52, -1.029), (.685, -.942), (.745, -.955))], BK, smooth=50, flip=True); c.face([(0, .72, -1.70), (0, .80, -1.50), (.64, .765, -1.46), (.60, .72, -1.58)], None, BK)
    c.face([(.60, .28, -1.54), (0, .28, -1.56), (0, .74, -1.56), (.60, .74, -1.54)], None, BK); c.face([(0, .31, 1.58), (.47, .31, 1.54), (.50, .46, 1.53), (.68, .47, 1.50), (.68, .80, 1.47), (0, .80, 1.60)], None, BK); c.face([(.70, .26, -1.485), (.46, .26, -1.485), (.46, .72, -1.485), (.66, .72, -1.485)], None, BK); c.face([(.46, .47, 1.51), (.765, .47, 1.49), (.765, .72, 1.47), (.46, .76, 1.51)], None, BK); P = [WR.hit(S, u, .436)[0] for u in (.56, .74, .90)]; [quad(c, [a, b, (b.x-.04, b.y, min(b.z, 1.48)), (a.x-.02, a.y, min(a.z, 1.48))], BAY0, (0, -1, 0)) for a, b in zip(P[:-1], P[1:])]
    c.part('shell', both=False); rbox(c, frame_at((0, .52, -1.565), (0, 0, -1)), 1.08, .10, .05, MET('#6b6f75', .5), 0); rbox(c, frame_at((0, .52, 1.585), (0, 0, 1)), 1.08, .10, .05, MET('#6b6f75', .5), 0); rbox(c, frame_at((0, .42, -1.30), (0, 1, 0), (0, 0, -1)), .66, .30, .34, GR, .03); rbox(c, frame_at((.10, .76, -1.30), (0, 1, 0), (0, 0, -1)), .26, .18, .05, MET('#8b8f95', .5), 0)
    ribbon(c, [(-.26, .77, -1.42), (-.25, .795, -1.30), (-.20, .79, -1.17), (-.18, .70, -1.10)], V((0, 1, 0)), .03, .018, MAT('#d8641a', .5))
    c.part('hood', (0, 1.00, -1.08), both=True); patch(c, S, TOP, [0, .35, .62], [-1.56, -1.32, -1.10], .028, MAT('#101012', .2), flip=True)

def body_lo(c, S, k):
    WF, WR = wraps(S); k.pans[0].style = PA; T = dict(where=lambda f: f.calc_center_median().y > 1.15)
    for n, p, st in (('band', 'lights', BLK), ('mouth', 'bumperF', PLA), ('hood', 'hood', PA), ('ws', 'glassF', GLS), ('rs', 'glassR', GLS), ('side', 'glassRt', GLS), ('roof', 'shell', PB), ('door', 'doorR', PA), ('bf', 'bumperF', PA), ('br', 'bumperR', PA), ('low', 'shell', PLA)): k.pan(n, p, st, kind='flush')
    k.pan('gone', kind='hole', gap=0, r=.004, deep=.05, wall=PLA); k.pan('valance', 'bumperR', PLA, kind='flush')
    for z in (ZF, ZR): wheel_arch(k, z, RW, OP+.03, top=.05, side=.10)
    k.cut([(-.3, .786), (.76, .802), (.90, .77), (.88, .70), (.76, .690), (-.3, .692)], WF, 'band', of=['body']); k.cut([(-.3, .862), (.74, .870), (.875, .84), (.86, .77), (.74, .753), (-.3, .750)], WR, 'band', of=['body']); k.cut([(-.3, .430), (.46, .430), (.46, .30), (-.3, .30)], WF, 'mouth', of=['body']); k.cut([(.485, .02), (.515, .428), (1.40, .440), (1.40, .02)], WR, 'gone', of=['body'], where=lambda f: f.calc_center_median().z > 1.2); k.cut([(-.3, .426), (.60, .426), (.60, .02), (-.3, .02)], WR, 'valance', of=['body'], where=lambda f: f.calc_center_median().z > 1.2)
    k.cut([(-.3, -1.065), (.28, -1.05), (.60, -.925), (.61, -.62), (.578, -.225), (.30, -.262), (-.3, -.278)], TOP, 'ws', of=['body']); k.cut([(-.3, -.28), (.578, -.22), (.558, .5), (.548, 1.36), (-.3, 1.46)], TOP, 'roof', of=['body'], **T)
    k.cut([(-.885, .985), (.55, .992), (1.175, 1.022), (1.19, 1.36), (.76, 1.452), (.05, 1.43), (-.46, 1.225)], SIDE, 'side', of=['body']); k.cut([(-.3, 1.462), (.49, 1.41), (.56, .96), (-.3, .945)], REAR, 'rs', of=['body', 'roof'], where=lambda f: f.calc_center_median().z > 1.2)
    k.assign(lambda f, p: k.tag(f)[0] == 'R' and k.tag(f)[1] == 0, 'low', ['body']); k.assign(lambda f, p: p.z < -1.10 and p.y > .79, 'hood', ['body']); k.assign(lambda f, p: -.60 < p.z < .55 and .33 < p.y < .98 and p.x > .6, 'door', ['body']); k.assign(lambda f, p: p.z < -1.42 and p.y < .70, 'bf', ['body', 'low']); k.assign(lambda f, p: p.z > 1.42 and p.y < .76, 'br', ['body', 'low'])

def build_lo(S):
    c = Car('hatch_lo', True, r=RW, r2=RW, zF=ZF, zR=ZR, track=2*TX); k = Skin(S, .62, lo=True); body_lo(c, S, k); k.tidy(); k.exact(); thin(k, 222); fair(k); build_skin(k, c); WF, WR = wraps(S); f, d = MAT('#a9adb1', .6), MAT('#17181a', .5)
    c.part('shell', both=True)
    for z in (ZF, ZR): liner(c, z, RW, (OP+.03)*1.05, .50, .79, RUB, seg=5, y0=.23 if z < 0 else .44, y1=.23); c.face([(.505, .20, z-.47), (.505, .20, z+.47), (.505, .74, z+.47), (.505, .74, z-.47)][::-1], None, RUB)
    for part, z in (('wheelFR', ZF), ('wheelRR', ZR)):
        at = (TX, RW, z); c.part(part, at, both=True); q = 0 if z < 0 else .016; lathe(c, [(-.09-q, RW-.01), (.088+q, RW), (.10+q, .243)], 10, [TYRE_T, TYRE_S], at, 60); X = TX+.085; P = [V((X, RW+.243*math.sin(2*math.pi*i/10), z+.243*math.cos(2*math.pi*i/10))) for i in range(10)]
        for i in range(10): c.face([V((X-.02, RW, z)), P[i], P[(i+1) % 10]][::-1], None, f if i % 2 else d)
    c.part('lights', both=True)
    for v, u, y, st in ((WF, .634, .741, LED), (WR, .610, .809, TLED)): P, W = on_skin(S, v, [(0, y), (.480, y)], -.008); ribbon(c, P, W, .012, .003, st); P, W = on_skin(S, v, [(u-.13, y-.022), (u-.13, y+.022), (u+.13, y+.022), (u+.13, y-.022)], -.008); ribbon(c, P, W, .014, .003, st, True)
    c.part('extra', (0, 1.54, -.02), both=False); y = TOP.hit(S, 0, -.2)[0].y; rbox(c, Matrix.Translation((0, y-.005, .03)) @ Matrix.Rotation(-math.pi/2, 4, 'X'), .60, .52, .085, PB, 0, taper=.85, skip=('-z', '+y')); c.face([(x, h, -.236) for x, h in ((-.27, y+.005), (-.25, y+.070), (.25, y+.070), (.27, y+.005))], None, Style('#07090c', MATTE, .97)); tube(c, [(0, y+.07, .045), (0, 1.70, .045)], .066, PB, 6)
    c.part('mirrorR', (.765, .985, -.70), both=True); rbox(c, Matrix.Translation((.82, .982, -.69)), .118, .034, .09, PB, 0, skip=('-x',))
    c.part('shell', both=True); c.face([(0, .90, -.95), (0, .90, 1.42), (.72, .90, 1.32), (.74, .90, -.85)], None, CAB('#55524d')); c.face([(0, .21, -1.5), (.70, .21, -1.5), (.70, .22, 1.5), (0, .22, 1.5)], None, RUB); c.part('bumperR', both=False); c.face([(x, h, 1.768) for x, h in ((-.24, .51), (.24, .51), (.24, .61), (-.24, .61))], None, MAT('#e9ebee', .5)); return c

def main():
    t0 = time.time(); out = sys.argv[1]; T = lambda s: print(f'{time.time()-t0:5.1f}s {s}'); RAW = '--raw' in sys.argv
    if '--form' in sys.argv: S = Surface(cage(), level=5, features=features); T(f'miss {S.err*1000:.1f} mm {S.P.min(0).round(3)} {S.P.max(0).round(3)}'); form(S, [(TX, ZF, .205, RW), (TX, ZR, .205, RW)], out, 'hatch'); T('form'); return
    c = Car('hatch', r=RW, r2=RW, zF=ZF, zR=ZR, track=2*TX); c.shape_key = (ZF, ZR, RW, OP, BANDF.tolist(), BANDR.tolist(), HEM, 3)
    S, k, (WF, WR, ws, rs, dlo) = skin_of('hatch', cage, features, lambda S: Skin(S, .135, lambda tag, a, b: .115 if tag[0] == 'R' and 6 <= tag[2] < 21 else .14), body, c, T, 40, '--quick' in sys.argv)
    for n, v, d, st, p in (('mouth', WF, .046, GRL, 'bumperF'), ('lamp', WF, .032, BLK, 'lights'), ('tail', WR, .032, BLK, 'lights')): k.cover(c, k.lines[n], v, d, st, p, step=.14, grow=.010)
    well(c, S, ZF, .218, .222); well(c, S, ZR, .445, .230); T(f'{c.m.tris()} with floors')
    for f, a in ((lamps, (S, WF, WR)), (details, (S, WF, WR)), (sensors, (S,)), (wheels, ()), (inside_, (S, ws, rs, dlo)), (under, (S, WR))): n = c.m.tris(); c.frame(); f(c, *a); T(f'{f.__name__} {c.m.tris()-n}')
    c.meta.update(lamps=[[-.58, .74, -1.70], [.58, .74, -1.70]], tails=[[-.57, .81, 1.70], [.57, .81, 1.70]], tailLine=spots(lamp_line(S, WR, [(0, .809), (.25, .809), (.50, .809), (.846, .809)], -.002, .1)[0], 7), lampLine=spots(lamp_line(S, WF, [(0, .741), (.25, .741), (.50, .741), (.872, .744)], -.002, .1)[0], 7))
    m = c.done(); T(f'{m.tris()} triangles'); it = lift(m.finish(ao=not RAW, rays=24, dist=1.1, n16=True)); T(f"{len(it['P'])} corners"); items = [it]
    if not RAW or '--lo' in sys.argv: l = build_lo(S); meta = dict(m.meta); m2 = l.done(); meta.update({q: m2.meta[q] for q in ('lo', 'hi', 'has')}); m2.meta = meta; it = lift(m2.finish(ao=not RAW, rays=24, dist=1.1, n16=True)); T(f"far version {m2.tris()} triangles, {len(it['P'])} corners"); items.append(it)
    write_pack(out, items)
if __name__ == '__main__': main()
