"""RIVET, modern muscle coupe, built with kit_a. Usage: python kit_a_rivet.py out.bin [--raw]"""
import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit_a import *

RAW = '--raw' in sys.argv; REF = [2.5, 500]

def crown(a, b, t, p=2.2, q=2.0):
    """A row between the middle row a and the rail row b, at share t of the way out."""
    return {i: (b[i][0]*t, a[i][1]+(b[i][1]-a[i][1])*t**p, a[i][2]+(b[i][2]-a[i][2])*t**q) for i in a}

def cage():
    s = BoxCage(6, 19, 5); R = lambda *p: dict(enumerate(p))
    mid = R((0,.808,-2.25),(0,.844,-2.11),(0,.877,-1.89),(0,.905,-1.63),(0,.927,-1.35),(0,.948,-1.08),(0,.966,-.83),(0,.982,-.62),(0,1.103,-.38),(0,1.212,-.13),(0,1.292,.10),(0,1.340,.38),(0,1.330,.69),(0,1.270,1.02),(0,1.202,1.30),(0,1.130,1.58),(0,1.062,1.86),(0,1.048,2.0),(0,1.054,2.14),(0,1.076,2.275))
    rail = R((.63,.803,-2.165),(.645,.835,-2.02),(.66,.864,-1.81),(.67,.888,-1.56),(.68,.907,-1.30),(.69,.926,-1.03),(.70,.942,-.78),(.715,.962,-.50),(.695,1.055,-.25),(.66,1.150,-.02),(.628,1.224,.20),(.605,1.266,.44),(.585,1.260,.69),(.560,1.215,.94),(.535,1.150,1.20),(.515,1.085,1.46),(.505,1.030,1.72),(.51,1.022,1.90),(.51,1.032,2.06),(.505,1.057,2.23))
    s.top(0, mid).top(1, crown(mid, rail, .38)).top(2, crown(mid, rail, .72)).top(3, rail)
    s.top(4, R((.76,.801,-2.10),(.785,.830,-1.95),(.795,.856,-1.755),(.80,.873,-1.52),(.80,.893,-1.26),(.795,.910,-1.0),(.793,.924,-.765),(.80,.94,-.51),(.795,.987,-.26),(.775,1.045,-.02),(.755,1.09,.21),(.742,1.115,.45),(.732,1.116,.69),(.722,1.092,.94),(.708,1.058,1.19),(.695,1.022,1.44),(.680,1.000,1.69),(.665,1.000,1.87),(.65,1.012,2.03),(.63,1.037,2.205)))
    s.top(5, R((.85,.799,-2.03),(.875,.824,-1.88),(.888,.846,-1.69),(.892,.863,-1.47),(.885,.873,-1.22),(.873,.886,-.98),(.862,.898,-.75),(.853,.910,-.52),(.847,.920,-.27),(.843,.928,-.02),(.842,.935,.22),(.845,.942,.46),(.852,.950,.70),(.864,.959,.95),(.872,.967,1.19),(.870,.972,1.42),(.855,.975,1.65),(.828,.980,1.84),(.795,.988,2.01),(.755,1.004,2.175)))
    s.top(6, R((.908,.792,-1.945),(.937,.807,-1.78),(.955,.825,-1.60),(.960,.839,-1.40),(.952,.848,-1.17),(.936,.853,-.95),(.921,.856,-.73),(.911,.860,-.50),(.905,.864,-.26),(.902,.868,-.01),(.905,.874,.23),(.916,.884,.47),(.940,.898,.72),(.972,.915,.97),(.997,.928,1.20),(1.001,.932,1.42),(.986,.933,1.63),(.95,.934,1.83),(.905,.938,2.0),(.852,.948,2.12)))
    s.ring(4, {0:(0,.715,-2.29),1:(.25,.714,-2.282),2:(.47,.711,-2.255),3:(.635,.707,-2.21),4:(.775,.702,-2.14),5:(.872,.697,-2.055),6:(.928,.692,-1.955),7:(.952,.70,-1.79),8:(.963,.712,-1.60),9:(.965,.722,-1.40),10:(.955,.725,-1.17),11:(.938,.727,-.95),12:(.918,.729,-.73),14:(.897,.733,-.26),16:(.898,.742,.23),17:(.909,.750,.47),18:(.940,.760,.72),19:(.974,.770,.97),20:(.999,.778,1.2),21:(1.003,.783,1.42),22:(.990,.788,1.63),23:(.955,.79,1.83),24:(.910,.795,2.0),25:(.852,.80,2.12),26:(.76,.80,2.170),27:(.635,.80,2.198),28:(.50,.80,2.213),29:(.36,.80,2.221),30:(.19,.80,2.226),31:(0,.80,2.228)})
    s.ring(3, {0:(0,.56,-2.325),1:(.25,.56,-2.317),2:(.47,.558,-2.294),3:(.64,.555,-2.252),4:(.785,.55,-2.185),5:(.885,.545,-2.09),6:(.940,.54,-1.965),7:(.960,.54,-1.79),8:(.970,.54,-1.60),9:(.971,.54,-1.40),10:(.962,.54,-1.17),11:(.946,.54,-.95),12:(.932,.54,-.73),14:(.915,.56,-.26),16:(.915,.592,.23),17:(.927,.612,.47),18:(.950,.635,.72),19:(.980,.655,.97),20:(1.003,.668,1.2),21:(1.007,.670,1.42),22:(.994,.662,1.63),23:(.960,.645,1.83),24:(.917,.665,2.0),25:(.860,.680,2.14),26:(.768,.690,2.225),27:(.64,.695,2.270),28:(.50,.698,2.293),29:(.36,.70,2.304),30:(.19,.70,2.310),31:(0,.70,2.312)})
    s.ring(2, {0:(0,.40,-2.332),1:(.25,.40,-2.324),2:(.47,.398,-2.301),3:(.64,.395,-2.258),4:(.785,.39,-2.19),5:(.887,.385,-2.09),6:(.942,.38,-1.965),7:(.960,.375,-1.79),9:(.970,.355,-1.40),10:(.960,.352,-1.17),11:(.946,.355,-.95),12:(.933,.365,-.73),13:(.925,.379,-.50),14:(.920,.397,-.26),15:(.919,.420,-.01),16:(.922,.448,.23),17:(.932,.482,.47),18:(.952,.518,.72),19:(.978,.545,.97),20:(.997,.560,1.2),21:(.999,.552,1.42),22:(.987,.528,1.63),23:(.958,.505,1.83),24:(.920,.50,2.0),25:(.86,.515,2.15),26:(.765,.525,2.240),27:(.64,.528,2.288),28:(.50,.53,2.311),29:(.36,.53,2.322),30:(.19,.53,2.328),31:(0,.53,2.331)})
    s.ring(1, {0:(0,.255,-2.31),1:(.25,.255,-2.302),2:(.47,.255,-2.279),3:(.64,.255,-2.236),4:(.78,.255,-2.167),5:(.875,.255,-2.07),6:(.927,.255,-1.95),7:(.945,.252,-1.79),9:(.955,.25,-1.40),11:(.930,.25,-.95),12:(.918,.25,-.73),14:(.906,.25,-.26),16:(.908,.252,.23),18:(.932,.262,.72),20:(.975,.28,1.2),21:(.980,.295,1.42),23:(.943,.335,1.83),24:(.900,.355,2.0),25:(.838,.372,2.128),26:(.748,.382,2.205),27:(.625,.387,2.252),28:(.487,.39,2.276),29:(.353,.39,2.288),30:(.19,.39,2.293),31:(0,.39,2.295)})
    s.ring(0, {0:(0,.185,-2.245),1:(.25,.185,-2.238),2:(.465,.185,-2.215),3:(.625,.185,-2.17),4:(.75,.185,-2.105),5:(.835,.185,-2.01),6:(.88,.185,-1.90),7:(.895,.183,-1.76),9:(.905,.18,-1.40),12:(.868,.18,-.73),14:(.855,.18,-.26),16:(.857,.18,.23),18:(.880,.19,.72),20:(.920,.205,1.2),21:(.925,.215,1.42),23:(.885,.25,1.83),24:(.838,.265,1.95),25:(.77,.28,2.04),26:(.69,.288,2.09),27:(.59,.29,2.12),28:(.465,.29,2.138),29:(.338,.29,2.147),30:(.18,.29,2.151),31:(0,.29,2.152)})
    s.weave()
    s.crease(s.col(7, 0, 3), [3, 3, 2.4]); s.crease(s.col(16, 0, 3), [2.5, 2.5, 2])          # foot of the windscreen and of the rear screen
    s.crease(s.row(5, 7, 16), [1, 2.6, 3, 3, 3, 3, 3, 2.4, 1.2])                                # belt line under the side glass, fades into the hip
    s.crease(s.row(6, 0, 19), [1.6, 1.8, 2, 2.2, 2.5, 2.8, 2.8, 2.8, 2.8, 2.8, 2.8, 2.7, 2.4, 2.0, 1.6, 1.4, 1.5, 1.8, 2.2])      # the shoulder: one sharp line from lamp to lamp
    s.crease(s.col(0, 0, 6), 2.2); s.crease(s.col(19, 0, 6), 3)                                 # brow over the lamps, trailing edge of the ducktail
    s.crease([s.key(3, c) for c in range(22, 32)], [.6, 1.2, 1.8, 2.2, 2.4, 2.4, 2.4, 2.4, 2.4])        # shelf over the rear bumper
    return s

def features(S):
    b = S.line(S.cage.hoop(2, 10, 20))[:, [2, 1]]; blade = b[(b[:, 0] > -.87) & (b[:, 0] < .84)]          # the rising line over the sill is a row of the cage
    dome = S.line(S.cage.row(2, 0, 7))[::-1][:, [0, 2]]
    return [arch_flare(-1.40, .385, .418, h=.013, low=.20, lip=.014, soft=.011), arch_flare(1.38, .405, .440, h=.016, w=.22, low=.22, lip=.018, soft=.013),
            press(blade, SIDE, h=.014, w=.13, r=.022, fade=(.45, .45)), press(dome, TOP, h=.010, w=.16, r=.026, side=1, fade=(.20, .45))]

PA = Style('#ffffff', PAINT, .9); PB = Style('#ffffff', PAINT2, .9); BLK = Style('#060607', MATTE, .86); TRIM = Style('#0b0b0c', MATTE, .35); RUB = Style('#0a0a0b', MATTE, .12); CARB = Style('#101012', CARBON_K, .85); GRL = Style('#101012', GRILLE_K, .4); GLS = Style('#1a2026', GLASS, 1.0); LEN = Style('#ffffff', LENS_K, 1.0)

def body(c, S, k):
    """All cuts, in drawing coordinates."""
    cg = S.cage; WF = Wrap([(0, -2.325)]+[(cg.R[3][i][0], cg.R[3][i][2]) for i in range(1, 10)]); WR = Wrap([(0, 2.30)]+[(cg.R[3][i][0], cg.R[3][i][2]) for i in (30, 29, 28, 27, 26, 25, 24, 23, 22, 21)]); k.pans[0].style = PA; k.lines = {}
    wheel_arch(k, -1.40, .385, .418, lip=.014, soft=.011, top=.033); wheel_arch(k, 1.38, .405, .440, lip=.018, soft=.013, top=.050, side=.12)
    for c0, c1 in ((6, 12), (18, 25)): k.score(S.line(cg.hoop(1, c0, c1))[:, [2, 1]], SIDE)          # the edge of the black sill runs on through the rings
    if '--count' in sys.argv:
        import collections; q = collections.Counter((t[0], t[1]) for t in (k.tag(f) for f in k.bm.faces)); print(sorted(q.items()))
    L = S.line(cg.hoop(2, 10, 20)); k.beside(L[(L[:, 2] > -.86) & (L[:, 2] < .84)], SIDE, [-.011, -.022, -.060]); L = S.line(cg.hoop(5, 6, 25)); k.beside(L, SIDE, [-.013, .010]); L = S.line(cg.row(2, 0, 7)); k.beside(L[1:-1], TOP, [.013, .026]); k.beside(S.line(cg.hoop(3, 23, 31)), WR, [-.012, .012])
    # -- nose
    top = path2([(-.08, .780), (.45, .777), (.85, .773), (1.02, .772), (1.19, .778)], .02); low = path2([(1.185, .758), (1.02, .724), (.80, .706), (.535, .700)], .02); band = join(top, low, rounded([(.535, .700, 0), (.478, .697, .02), (.418, .602, .03), (-.08, .597, 0), (-.08, .78, 0)])[1:-1])
    k.pan('visor', 'bumperF', BLK, off=.003, gap=.003, r=.0015, deep=.014, wall=RUB); k.cut(band, WF, 'visor')
    k.pan('grille', kind='hole', gap=0, r=.002, deep=.05, wall=BLK); k.lines['grille'] = rounded([(-.08, .767), (.420, .764), (.447, .706), (.402, .616), (-.08, .611)], [0, .012, .03, .025, 0]); k.cut(k.lines['grille'], WF, 'grille', of=['visor'])
    k.pan('lamp', 'lights', LEN, kind='flush', gap=0, r=.0015, deep=.075, wall=BLK, off=.001); lamp = inset(clip(clip(band, 0, .485), 1, .6975), .006); k.lines['lamp'] = lamp; k.cut(lamp, WF, 'lamp', of=['visor'])
    k.pan('intake', kind='hole', gap=0, r=.006, deep=.070, wall=BLK); k.lines['intake'] = rounded([(-.08, .466), (.500, .466), (.640, .500), (.900, .578), (.990, .505), (.958, .360), (.870, .290), (-.08, .276)], [0, .10, .10, .06, .08, .07, .07, 0]); k.cut(k.lines['intake'], WF, 'intake', of=['body'])
    # bonnet, cowl, screens
    k.pan('hood', 'hood', PA, deep=.022); cowl = path2([(-.08, -.655), (.30, -.640), (.56, -.590), (.735, -.515)], .02); up = lambda f: f.normal.y > .35 and f.verts[0].co.y > .74; down = lambda f: f.normal.y <= .35
    k.cut(join(cowl, rounded([(.735, -.515, 0), (.800, -.56, .05), (.812, -1.2, 0), (.806, -1.7, 0), (.790, -1.97, 0), (.772, -2.12, 0), (.772, -2.45, 0), (-.08, -2.45, 0)])[1:]), TOP, 'hood', of=['body'], where=up); u1 = WF.to2([(.772, .78, -2.098)])[0][0]; k.cut([(-.08, .72), (u1, .72), (u1, .87), (-.08, .87)], WF, 'hood', of=['body'], where=down)
    k.pan('cowl', 'shell', TRIM, off=.0075, deep=.03); k.cut(join(cowl, [(.745, -.47), (.70, -.40), (-.08, -.55)]), TOP, 'cowl', of=['body'])
    ws = join(path2([(-.08, -.602), (.30, -.585), (.55, -.535), (.690, -.465)], .02), path2([(.697, -.44), (.665, -.25), (.630, -.02), (.604, .125)], .03), path2([(.585, .152), (.40, .118), (.20, .092), (-.08, .085)], .03))
    k.pan('wsf', 'glassF', BLK, kind='glass', off=.004, gap=.004, r=.0034, deep=.0034, wall=RUB); k.pan('ws', 'glassF', GLS, kind='glass', off=.004); k.cut(ws, TOP, 'wsf', of=['body', 'cowl']); k.cut(inset(ws, .030), TOP, 'ws', of=['wsf'])
    rs = join(path2([(-.08, 1.005), (.25, .985), (.44, .945)], .03), path2([(.478, .955), (.468, 1.15), (.455, 1.40), (.448, 1.640)], .03), path2([(.430, 1.688), (.25, 1.765), (-.08, 1.795)], .03))
    k.pan('rsf', 'glassR', BLK, kind='glass', off=.004, gap=.004, r=.0034, deep=.0034, wall=RUB); k.pan('rs', 'glassR', GLS, kind='glass', off=.004); k.cut(rs, TOP, 'rsf', of=['body']); k.cut(inset(rs, .028), TOP, 'rs', of=['rsf'])
    k.pan('vent', kind='hole', gap=0, r=.004, deep=.026, wall=BLK); k.lines['vent'] = rounded([(-.08, -1.045), (.225, -1.005), (.290, -1.165), (-.08, -1.205)], [0, .02, .03, 0]); k.cut(k.lines['vent'], TOP, 'vent', of=['hood'])
    # side windows
    sill = path2([(-.395, .934), (-.02, .943), (.46, .957), (.95, .975), (1.150, .992)], .03); roof = path2([(1.150, 1.022), (1.04, 1.103), (.90, 1.165), (.69, 1.213), (.44, 1.226), (.20, 1.186), (-.02, 1.113), (-.25, 1.012), (-.40, .944)], .03); dlo = rounded([tuple(p)+(.012 if i in (0, len(sill)-1, len(sill), len(sill)+len(roof)-1) else 0,) for i, p in enumerate(join(sill, roof))])
    k.pan('sidef', 'glassRt', BLK, kind='glass', off=.004, gap=.004, r=.0034, deep=.0034, wall=RUB); k.pan('side', 'glassRt', GLS, kind='glass', off=.004); k.cut(dlo, SIDE, 'sidef', of=['body']); g = inset(dlo, .020); k.cut(clip(g, 0, .600, -1), SIDE, 'side', of=['sidef']); k.cut(clip(g, 0, .670, 1), SIDE, 'side', of=['sidef'])
    # door
    k.pan('door', 'doorR', PA, deep=.02); k.cut(rounded([(-.40, .955, 0), (-.645, .902, .01), (-.742, .64, .3), (-.735, .310, .055), (.60, .322, .11), (.700, .56, .3), (.742, .80, .2), (.735, .98, 0), (.3, .97, 0)]), SIDE, 'door', of=['body'])
    k.pan('handle', 'doorR', PA, deep=.009, gap=.003, r=.0015); k.cut(rounded([(.395, .806), (.590, .813), (.592, .788), (.397, .781)], .011), SIDE, 'handle', of=['door'])
    k.pan('flap', 'shell', PA, deep=.012, gap=.0035); k.cut(rounded([(1.640, .912), (1.768, .910), (1.758, .815), (1.652, .815)], .022), SIDE, 'flap', of=['body'])
    # tail
    top = path2([(-.08, .872), (.50, .872), (.95, .872), (1.17, .876)], .02); low = path2([(1.175, .850), (1.02, .815), (.80, .797), (.45, .792), (-.08, .792)], .02); tb = join(top, low)
    k.pan('tailf', 'lights', BLK, off=.003, gap=.003, r=.0015, deep=.014, wall=RUB); k.cut(tb, WR, 'tailf', of=['body']); k.pan('tail', 'lights', LEN, kind='flush', gap=0, r=.0015, deep=.055, wall=BLK, off=.001); k.lines['tail'] = inset(tb, .007); k.cut(k.lines['tail'], WR, 'tail', of=['tailf'])
    k.pan('boot', 'trunk', PA, deep=.022); k.cut(rounded([(-.08, 1.872, 0), (.25, 1.848, 0), (.455, 1.775, .02), (.565, 1.80, .05), (.60, 1.95, 0), (.612, 2.10, 0), (.614, 2.5, 0), (-.08, 2.5, 0)]), TOP, 'boot', of=['body'], where=lambda f: up(f) and min(v.co.y for v in f.verts) > .90); u2 = WR.to2([(.614, .95, 2.215)])[0][0]; k.cut([(-.08, .83), (u2, .83), (u2, 1.12), (-.08, 1.12)], WR, 'boot', of=['body'], where=down)
    k.pan('plate', kind='hole', gap=0, r=.004, deep=.022, wall=PA); k.lines['plate'] = rounded([(-.08, .655), (.270, .655), (.290, .520), (-.08, .520)], [0, .02, .02, 0]); k.cut(k.lines['plate'], WR, 'plate', of=['body'])
    k.pan('diff', kind='hole', gap=0, r=.005, deep=.10, wall=BLK); k.lines['diff'] = rounded([(-.08, .492), (.58, .492), (.70, .440), (.74, .10), (-.08, .10)], [0, .05, .06, 0, 0]); k.cut(k.lines['diff'], WR, 'diff', of=['body'])
    k.pan('reflex', 'bumperR', Style('#8c0f0c', MATTE, .9), kind='flush'); k.cut(rounded([(.800, .468), (.930, .474), (.934, .458), (.802, .452)], .006), WR, 'reflex', of=['body']); rule(k, 'reflex', 'bumperR', None)
    k.pan('outlet', kind='hole', gap=0, r=.004, deep=.035, wall=BLK); k.lines['outlet'] = rounded([(1.035, .615), (1.080, .625), (1.105, .425), (1.055, .415)], .014); k.cut(k.lines['outlet'], WR, 'outlet', of=['body'])
    # bumpers take what is left at both ends
    k.pan('bumperF', 'bumperF', PA, deep=.02); k.cut([(-.08, .05), (1.6, .05), (1.6, .56), (1.34, .590), (1.26, .650), (1.186, .766), (1.10, .750), (.8, .73), (-.08, .73)], WF, 'bumperF', of=['body'])
    k.pan('bumperR', 'bumperR', PA, deep=.02); k.cut([(-.08, .05), (1.6, .05), (1.6, .57), (1.37, .600), (1.27, .690), (1.172, .862), (1.0, .85), (.8, .84), (-.08, .83)], WR, 'bumperR', of=['body'])
    # black lower edge all round
    low = lambda f, p: k.tag(f)[0] == 'R' and k.tag(f)[1] == 0
    for n, p, o in (('aeroF', 'bumperF', 'bumperF'), ('aeroR', 'bumperR', 'bumperR'), ('skirt', 'shell', 'body')): k.pan(n, p, BLK, off=.004, deep=.012); k.assign(low, n, [o]); rule(k, n, o, .003, .003, .014, True)
    rule(k, 'wsf', 'ws', None); rule(k, 'rsf', 'rs', None); rule(k, 'sidef', 'side', None)
    return WF, WR, ws, rs, dlo

MAT = lambda col, g=.3: Style(col, MATTE, g); MET = lambda col, g=.6: Style(col, METAL, g); CAB = lambda col, g=.2: Style(col, CABIN_K, g)
LED = Style('#eef5ff', HEAD, .9, .9); TLED = Style('#ff1d14', TAIL, .85, .6)

def lamps(c, S, WF, WR):
    c.part('lights', (0, .62, -2.25), both=True)
    P, W = lamp_line(S, WF, [(.488, .765), (.70, .763), (.90, .761), (1.04, .762), (1.155, .769)], .012); strip(c, P, W, .0065, .008, LED); P, W = lamp_line(S, WF, [(1.158, .765), (1.08, .747), (.98, .731), (.90, .722)], .014); strip(c, P, W, .0055, .008, LED)
    for i, (u, y) in enumerate(((.535, .7285), (.605, .7290), (.675, .7295), (.745, .7305))): p, n = WF.hit(S, u, y); w = WF.dir(p); projector(c, frame_at(p-w*.022, w), .050, .032, .045)
    P, W = lamp_line(S, WF, [(.49, .706), (.70, .7075), (.86, .7135)], .030); strip(c, P, W, .004, .016, MAT('#1a1b1d', .7))
    P, W = lamp_line(S, WR, [(0, .852), (.40, .852), (.80, .852), (1.0, .853), (1.152, .863)], .014, .05); strip(c, P, W, .0085, .008, TLED); P, W = lamp_line(S, WR, [(1.156, .858), (1.05, .834), (.90, .819), (.62, .812)], .016, .05); strip(c, P, W, .0065, .008, TLED)
    p, n = REAR.hit(S, 0, .818); label(c.part('lights', both=False), frame_at(p+V((0, 0, -.018)), (0, 0, 1)), 'RIVET', .036, MET('#c9ccd1', .8), 0, spacing=2.0)

def face_(c, S, WF):
    # grille: two slats and the stud; mouth: a blade and slanted posts
    c.part('bumperF', both=True)
    for y, u1 in ((.716, .428), (.666, .418)): P, W = lamp_line(S, WF, [(0, y), (u1*.5, y), (u1, y)], .030, .14); strip(c, P, W, .009, .020, BLK)
    p, n = FRONT.hit(S, 0, .690); c.part('bumperF', both=False); c.frame(Matrix.Translation((0, .690, p.z+.012)) @ Matrix.Rotation(math.pi/2, 4, 'Y')); lathe(c, [(-.02, .037), (.0, .037), (.004, .034), (.003, .030)], 24, MET('#a9adb3', .85), smooth=40); lathe(c, [(.0025, .030), (.0055, .020), (.0075, .009), (.008, 0)], 24, MET('#8d9198', .7), smooth=80); c.frame(); c.part('bumperF', both=True)
    P, W = lamp_line(S, WF, [(0, .372), (.30, .373), (.60, .385), (.80, .415), (.945, .452)], .052, .13); strip(c, P, W, .020, .022, TRIM, lip=.8)
    for u0, u1, y0, y1 in ((.545, .600, .284, .486), (.735, .785, .286, .532)): P, W = lamp_line(S, WF, [(u0, y0), (u1, y1)], .060, .2); strip(c, P, W, .010, .045, BLK, lip=.8)

def aero(c, S, WF, WR):
    c.part('bumperF', (-.92, .36, -1.95), both=True); us = [0, .15, .30, .45, .60, .75, .88, 1.0, 1.1, 1.2, 1.29]; P = []; O = []
    for u in us: p, n = WF.hit(S, u, .215); P.append(V((p.x, .172, p.z))); O.append(WF.dir(p))
    sweep(c, P, (0, 1, 0), O, [(-.10, .0), (.030, .0), (.036, .005), (.030, .011), (-.10, .022)], CARB, caps=True)
    p, n = WF.hit(S, 1.235, .23); rbox(c, frame_at(V((p.x-.004, .222, p.z)), n), .10, .085, .006, CARB, .002)
    c.part('shell', both=True); P = []; zs = [-.955, -.80, -.5, -.1, .3, .6, .80, .915]
    for z in zs: p, n = SIDE.hit(S, z, .215); P.append(V((p.x, .172, z)))
    sweep(c, P, (0, 1, 0), (1, 0, 0), [(-.09, .0), (.022, .0), (.028, .005), (.022, .011), (-.09, .020)], PB)
    c.part('bumperR', (-.92, .42, 1.95), both=True)
    for x in (.115, .345): c.face([(x+.004, .215, 2.04), (x+.004, .300, 2.275), (x+.004, .470, 2.285), (x+.004, .44, 2.10)][::-1], None, CARB); c.face([(x-.004, .215, 2.04), (x-.004, .300, 2.275), (x-.004, .470, 2.285), (x-.004, .44, 2.10)], None, CARB); c.face([(x-.004, .300, 2.275), (x+.004, .300, 2.275), (x+.004, .470, 2.285), (x-.004, .470, 2.285)], None, CARB); c.face([(x-.004, .215, 2.04), (x+.004, .215, 2.04), (x+.004, .300, 2.275), (x-.004, .300, 2.275)], None, CARB)
    tip = MET('#b9bcc2', .9); ins = MAT('#050505', .1)
    for x in (.475, .590):
        c.frame(Matrix.Translation((x, .372, 2.300-.35*(x-.45))) @ Matrix.Rotation(-math.pi/2, 4, 'Y')); r = .046; lathe(c, [(-.16, r), (-.006, r), (0, r-.003), (-.002, r-.007), (-.012, r-.008)], 20, tip, smooth=50); lathe(c, [(-.012, r-.008), (-.13, r-.010), (-.13, 0)], 20, ins, smooth=50); c.frame()
    p, n = REAR.hit(S, 0, .588); M = frame_at(p+V((0, 0, -.019)), (0, 0, 1)); c.part('bumperR', both=False); rbox(c, M, .46, .108, .006, MAT('#e9ebee', .5), .003); label(c, M @ Matrix.Translation((0, 0, .0066)), 'TLC 022', .082, MAT('#15171c', .4), res=2)
    # ducktail lip
    c.part('spoiler', (0, 1.04, 2.20), both=True); P = []; N = []
    for x in (0, .15, .30, .42, .52, .585, .603): p, n = TOP.hit(S, x, 2.262-.115*(x/.82)**2.4); P.append(p); N.append(n)
    sweep(c, P, N, [V((.0, 0, 1))]*len(P), [(-.075, .0005), (-.02, .010), (.018, .021), (.022, .019), (.010, .004), (.004, -.012)], PB, scale=[1, 1, 1, 1, .95, .75, .35])

def ramp(c): c.part('bumperR', both=True); c.face([(0, .19, 1.86), (.50, .19, 1.86), (.62, .315, 2.17), (0, .315, 2.17)], None, CARB); c.face([(0, .315, 2.17), (.62, .315, 2.17), (.62, .47, 2.19), (0, .47, 2.19)], None, BLK)
def outside(c, S):
    # mirrors
    c.part('mirrorR', (.860, .925, -.43), both=True); Q = [[(x, y0, z0), (x, y0, z1), (x, y1, z1), (x, y1, z0)] for x, y0, y1, z0, z1 in ((.874, .966, 1.028, -.462, -.392), (.885, .956, 1.040, -.492, -.387), (.960, .948, 1.054, -.514, -.382), (1.022, .956, 1.057, -.488, -.377), (1.034, .974, 1.046, -.452, -.378))]
    P, F = loft_cage(Q); cr = {}
    for a in range(5): 
        for b in (1, 2):
            if a < 4: cr[(a*4+b, a*4+4+b)] = 2.6
    cr[(1, 2)] = 2.6; cr[(17, 18)] = 2.6; subd(c, P, F, PA, 1, cr, colfn=lambda f: BLK if f < 16 and f % 4 in (0, 1) else PB)
    M = frame_at((.957, 1.002, -.3815), (0, 0, 1)); n = 16; c.face([M @ V((.060*math.copysign(abs(math.cos(t))**.5, math.cos(t)), .037*math.copysign(abs(math.sin(t))**.5, math.sin(t)), 0)) for t in [2*math.pi*i/n for i in range(n)]], None, MET('#c3ccd4', 1.0))
    p, q = SIDE.hit(S, -.43, .912); c.grid([[V((x, y+a, z+b)) for a, b in ((-.009, -.035), (-.009, .035), (.009, .028), (.009, -.028))] for x, y, z in ((p.x-.01, .918, -.43), (.885, .940, -.43), (.925, .966, -.432))], BLK, close=True, smooth=40, flip=False)
    # wipers and roof fin
    c.part('shell', both=False)
    for x0, z0, x1, z1 in ((.02, -.628, .62, -.512), (-.60, -.575, -.02, -.622)):
        L = [(lerp(x0, x1, t), lerp(z0, z1, t)+.028*math.sin(math.pi*t)*(-1)+.04*t*(1 if x0 >= 0 else 1)) for t in (0, .25, .5, .75, 1)]; P = [TOP.hit(S, abs(x), z)[0]+V((0, .008, 0)) for x, z in L]; P = [V((math.copysign(p.x, x) if x else 0, p.y, p.z)) for p, (x, z) in zip(P, L)]; strip(c, P, (0, 1, -.3), .013, .014, MAT('#070707', .3))
    Q = []
    for z, w, h in ((.86, .004, .0), (.90, .016, .012), (.96, .019, .030), (1.005, .010, .040), (1.02, .004, .036)): p, n = TOP.hit(S, 0, z); y = p.y-.004; Q.append([(-w, y, z), (w, y, z), (w*.35, y+h+.003, z), (-w*.35, y+h+.003, z)])
    c.part('extra', (0, 1.27, .96), both=False); c.grid([[V(p) for p in q] for q in Q], PA, close=True, smooth=50, flip=True, caps=True)

def louvres(c, S):
    """The insert of the bonnet vent: belongs to the bonnet, because `extra` does not swing with it in the game."""
    c.part('hood', both=True); X = [0, .10, .20, .262]
    for j in range(4):
        zz = -1.180+j*.043; R = []
        for a, d in ((0, .004), (.012, .0025), (.044, .017)):
            row = []
            for x in X: xx = min(x, .213+(-(zz+a)-1.005)*.40); z = zz+a+.045*(xx/.25)**1.5*.8; p, n = TOP.hit(S, xx, z); row.append(p-n*d)
            R.append(row)
        c.grid(R, CARB, smooth=50, flip=False); c.grid([[p-V((0, .0015, 0)) for p in r] for r in R], TRIM, smooth=50, flip=True)
def wheels(c):
    face = MET('#b4b7bd', .78); dark = MAT('#0b0b0d', .8); cal = MAT('#c98f12', .8); cap = MAT('#0b0b0d', .85)
    for part, z, r, w, R, dish, front in (('wheelFR', c.zF, c.r, .285, .280, .070, True), ('wheelRR', c.zR, c.r2, .345, .296, .095, False)):
        at = (.8, r, z); c.part(part, at, both=True); tyre(c, at, r, w, R); rim(c, at, w, R, face, dark); spokes(c, at, w, R, 5, (.021, .062), (.027, .021), dish, (.042, .022), face, dark, r0=.060, bev=.005); hub(c, at, w, dish, face, dark, cap)
        bolts(c, at, w/2-.017, R-.025, 10, MET('#6d7076', .7), .0052, phase=math.pi/10); brake(c, at, w/2-.014-dish-.050, .200, cal, part, front)

def inside_(c, S, ws, rs, dlo):
    DK = CAB('#1a1a1c'); MID = CAB('#26262a', .3); SEAT = CAB('#a39b91', .3); BOL = CAB('#3a3838', .35); CARD = CAB('#6f6a64', .25); SKY = CAB('#a5a29d', .1); c.part('shell', both=True)
    c.face([(0, .26, -.72), (0, .26, 1.0), (.845, .26, 1.0), (.845, .26, -.72)], None, DK)
    # dashboard, door to door
    D = [(-.545, .900), (-.42, .925), (-.315, .922), (-.265, .895), (-.262, .845), (-.30, .82), (-.31, .70), (-.36, .52), (-.40, .27)]; X = [0, .20, .42, .62, .80]
    c.grid([[(x, y-.018*(x/.8)**2, z-.05*(x/.8)**2) for z, y in D] for x in X], MID, smooth=50, flip=True); c.grid([[(x, .868, -.2595-.05*(x/.8)**2), (x, .858, -.2585-.05*(x/.8)**2)] for x in X], MET('#8e9298', .6), smooth=50, flip=True); c.face([(.80, y-.018, z-.05) for z, y in D]+[(.80, .30, -.62), (.80, .86, -.62)], None, MID)
    seat(c, .375, .30, main=SEAT, side=BOL)
    rbox(c, Matrix.Translation((0, .26, 0)) @ Matrix.Rotation(-math.pi/2, 4, 'X') @ Matrix.Translation((0, -.24, 0)), .22, .90, .30, MID, .02)
    patch(c, S, TOP, [0, .20, .40, .58], [.10, .30, .50, .70, .90, 1.02], .028, SKY, flip=True)
    LIN = CAB('#55524e', .1); reveal(c, S, SIDE, dlo, .055, .028, LIN); reveal(c, S, TOP, ws, .05, .028, LIN); reveal(c, S, TOP, rs, .05, .028, LIN)
    # rear bench and shelf
    c.grid([[(x, .50, .86), (x, .56, .84), (x, .62, .93), (x, .90, 1.10), (x, .955, 1.13), (x, .965, 1.20), (x, .972, 1.62)] for x in (0, .05, .33, .60, .70)], CAB('#7d766e', .25), smooth=40, flip=True)
    c.part('shell', both=False); wheel_ring(c, (-.375, .885, -.165), .180, 22); tube(c, [(-.375, .885, -.175), (-.375, .83, -.32)], .03, MID, 8, caps=False)
    rbox(c, Matrix.Translation((-.375, .925, -.335)) @ Matrix.Rotation(math.radians(-14), 4, 'X'), .30, .075, .012, Style('#050608', MATTE, .9), .004); rbox(c, Matrix.Translation((.0, .925, -.300)) @ Matrix.Rotation(math.radians(-12), 4, 'X'), .27, .115, .012, Style('#050608', MATTE, .92), .004)
    rbox(c, Matrix.Translation((0, 1.232, .10)) @ Matrix.Rotation(math.radians(10), 4, 'X'), .21, .055, .018, Style('#0a0a0b', MATTE, .5), .008)
    # door cards belong to the doors
    c.part('doorR', (.87, .631, -.75), both=True); patch(c, S, SIDE, [-.70, -.40, 0, .35, .70], [.33, .55, .74, lambda z: .938+.03*(z+.4)/1.1 if z > -.45 else .895], .045, CARD, flip=True); c.part('shell', both=True); c.face([(0, .26, -.62), (.86, .26, -.62), (.86, .90, -.60), (0, .90, -.52)], None, DK); c.face([(.845, .295, -.80), (.845, .295, .98), (.900, .300, .98), (.900, .295, -.80)], None, DK); c.face([(.862, .28, -.60), (.862, .28, -.86), (.862, .885, -.86), (.862, .885, -.60)], None, DK); c.face([(.862, .28, .98), (.862, .28, .68), (.862, .925, .68), (.862, .925, .98)], None, CARD)

def ledge(c, S, x0, y0, x1, zs, st):
    """Inner wing: from the side of the engine bay up to just under the edge of the opening."""
    for a, b in zip(zs[:-1], zs[1:]): pa, pb = TOP.hit(S, x1, a)[0], TOP.hit(S, x1, b)[0]; c.face([(x0, y0, a), (x0, y0, b), (pb.x, pb.y-.034, b), (pa.x, pa.y-.034, a)], None, st)
def under(c, S):
    BK = MAT('#08080a', .12); c.part('shell', both=True)
    for x, z0, z1 in ((.50, -2.03, -1.86), (.50, -1.86, -.94), (.84, -.94, .93), (.50, .93, 1.86)): c.face([(0, .19, z0), (x, .19, z0), (x, .19, z1), (0, .19, z1)], None, BK)
    # engine bay and boot, seen when a lid is up or gone
    tub(c, .49, -2.02, -.66, .42, .825, BK); ledge(c, S, .49, .825, .800, [-2.02, -1.55, -1.10, -.66], BK); tub(c, .49, 1.76, 2.05, .50, .86, BK); ledge(c, S, .49, .86, .605, [1.80, 1.95, 2.08], BK)
    c.face([(0, .825, -.66), (.49, .825, -.66), (.80, .84, -.60), (.72, .945, -.56), (0, .955, -.665)][::-1], None, BK); c.face([(0, .75, -2.17), (0, .75, -2.0), (.62, .75, -2.0), (.62, .75, -2.10)], None, BK); c.face([(0, .86, 1.79), (.49, .86, 1.79), (.57, .97, 1.80), (0, 1.02, 1.86)], None, BK); c.face([(.60, .74, -2.022), (0, .74, -2.022), (0, .825, -2.022), (.60, .825, -2.022)], None, BK)
    c.face([(.92, .20, -1.845), (.48, .20, -1.845), (.48, .76, -1.845), (.92, .76, -1.845)], None, BK); c.face([(.48, .26, 1.86), (.92, .26, 1.86), (.92, .86, 1.86), (.48, .86, 1.86)], None, BK)
    c.face([(.80, .26, -2.03), (0, .26, -2.03), (0, .77, -2.03), (.80, .77, -2.03)], None, BK); c.face([(0, .26, 2.06), (.80, .26, 2.06), (.80, .90, 2.06), (0, .90, 2.06)], None, BK)
    rbox(c, frame_at((0, .47, -2.10), (0, 0, -1)), 1.30, .10, .05, MET('#54575c', .5), .01) if c.sides else None
    c.part('shell', both=False); al = MET('#7d8085', .55); rbox(c, frame_at((0, .52, -1.22), (0, 1, 0), (0, 0, -1)), .52, .62, .22, MAT('#1a1b1d', .4), .02)
    for s in (1, -1): rbox(c, frame_at((s*.17, .74, -1.22), (0, 1, 0), (0, 0, -1)), .15, .58, .075, PA, .02)
    rbox(c, frame_at((0, .74, -1.20), (0, 1, 0), (0, 0, -1)), .15, .46, .10, al, .02); rbox(c, frame_at((0, .60, -1.90), (0, 1, 0), (0, 0, -1)), 1.10, .06, .19, MAT('#0c0c0d', .4), .01); tube(c, [(-.62, .80, -1.05), (0, .84, -.80), (.62, .80, -1.05)], .015, al, 6)
    c.part('hood', (0, .95, -.63), both=True); patch(c, S, TOP, [0, .25, .50, .74], [-2.10, -1.75, -1.35, -.95, -.66], .035, MAT('#101012', .2), flip=True)
    c.part('trunk', (0, 1.02, 1.85), both=True); patch(c, S, TOP, [0, .30, .56], [1.90, 2.05, 2.20], .035, MAT('#101012', .2), flip=True)

def body_lo(c, S, k):
    """The far version: same surface, few quads, flat colours instead of holes."""
    cg = S.cage; WF = Wrap([(0, -2.325)]+[(cg.R[3][i][0], cg.R[3][i][2]) for i in range(1, 10)]); WR = Wrap([(0, 2.30)]+[(cg.R[3][i][0], cg.R[3][i][2]) for i in (30, 29, 28, 27, 26, 25, 24, 23, 22, 21)]); k.pans[0].style = PA
    for n, p, st in (('visor', 'bumperF', BLK), ('lamp', 'lights', Style('#dfe8f5', HEAD, .9, .8)), ('intake', 'bumperF', GRL), ('ws', 'glassF', GLS), ('rs', 'glassR', GLS), ('side', 'glassRt', GLS), ('tail', 'lights', Style('#c8140e', TAIL, .85, .6)), ('diff', 'bumperR', BLK), ('low', 'shell', BLK)): k.pan(n, p, st, kind='flush')
    wheel_arch(k, -1.40, .385, .418, top=.031); wheel_arch(k, 1.38, .405, .440, top=.050, side=.12)
    k.cut([(-.3, .780), (.45, .777), (1.02, .772), (1.19, .770), (1.0, .720), (.48, .698), (.42, .60), (-.3, .597)], WF, 'visor', of=['body']); k.cut([(.48, .90), (1.3, .90), (1.3, .60), (.48, .60)], WF, 'lamp', of=['visor'])
    k.cut([(-.3, .466), (.52, .466), (.90, .575), (.985, .50), (.875, .285), (-.3, .276)], WF, 'intake', of=['body'])
    k.cut([(-.3, .872), (.50, .872), (1.17, .872), (1.02, .815), (.45, .792), (-.3, .792)], WR, 'tail', of=['body']); k.cut([(-.3, .49), (.60, .49), (.74, .10), (-.3, .10)], WR, 'diff', of=['body'])
    k.cut([(-.3, -.60), (.30, -.585), (.690, -.465), (.630, -.02), (.604, .14), (.30, .10), (-.3, .085)], TOP, 'ws', of=['body']); k.cut([(-.3, 1.005), (.25, .985), (.478, .945), (.448, 1.66), (.25, 1.765), (-.3, 1.795)], TOP, 'rs', of=['body'])
    k.cut([(-.395, .934), (.46, .957), (1.150, .99), (1.04, 1.103), (.69, 1.213), (.44, 1.226), (.20, 1.186), (-.02, 1.113)], SIDE, 'side', of=['body']); k.assign(lambda f, p: k.tag(f)[0] == 'R' and k.tag(f)[1] == 0, 'low', ['body', 'diff'])
def build_lo(S):
    c = Car('rivet_lo', True, r=.385, r2=.405, zF=-1.4, zR=1.38, track=1.6); k = Skin(S, .42, lo=True); body_lo(c, S, k); k.tidy(); k.exact(); build_skin(k, c); f, d = MET('#b4b7bd', .78), MAT('#0b0b0d', .8)
    c.part('shell', both=True); liner(c, -1.40, .385, .421, .50, .955, RUB, seg=10, y0=.205, S=S); liner(c, 1.38, .405, .443, .50, .995, RUB, seg=10, y0=.262, y1=.21, S=S); c.part('mirrorR', (.779, .895, -.42), both=True); rbox(c, frame_at((.957, 1.002, -.500), (0, 0, 1)), .150, .096, .118, PB, 0, skip=())
    for part, z, r, w, R in (('wheelFR', c.zF, c.r, .285, .280), ('wheelRR', c.zR, c.r2, .345, .296)): c.part(part, (.8, r, z), both=True); wheel_lo(c, (.8, r, z), r, w, R, f, d)
    c.part('shell', both=True); c.face([(0, .885, -.55), (0, .885, 1.6), (.70, .885, 1.4), (.78, .885, -.45)], None, CAB('#0c0c0e')); return c

def main():
    t0 = time.time(); out = sys.argv[1]; T = lambda s: print(f'{time.time()-t0:5.1f}s {s}')
    S = Surface(cage(), level=5, features=features); T(f'surface, misses its points by {S.err*1000:.1f} mm, {S.P.min(0).round(3)} {S.P.max(0).round(3)}')
    SZ = [float(x) for x in os.environ.get('SZ', '.088,.077,.096').split(',')]; REF[:] = [float(os.environ.get('RD', 2.5)), int(os.environ.get('RN', 280))]; k = Skin(S, SZ[0], lambda tag, a, b: SZ[1] if tag[0] == 'R' and 6 <= tag[2] < 25 else SZ[2]); T(f'{len(k.bm.faces)} faces'); c = Car('rivet', r=.385, r2=.405, zF=-1.4, zR=1.38, track=1.6); WF, WR, ws, rs, dlo = body(c, S, k); T(f'cut, {len(k.bm.faces)} faces'); q = k.tidy(); T(f'{q} splinters welded, {len(k.bm.faces)} faces'); k.exact(); q = k.refine(REF[0], REF[1]); T(f'{q} edges refined, error before: ' + ' '.join(f'{k.worst[min(len(k.worst)-1, i)]:.1f}' for i in (0, 50, 100, 200, 400, 800, 1600))); k.refine(0, 0, 1); T('after: ' + ' '.join(f'{k.worst[min(len(k.worst)-1, i)]:.1f}' for i in (0, 50, 100, 200, 400, 800, 1600))) if RAW else None; build_skin(k, c, sides=(1,)); k.assign(lambda f, p: True, 'body', ['flap']); build_skin(k, c, sides=(-1,)); T(f'skin {c.m.tris()} triangles')
    for n, v, d, st, p in (('grille', WF, .042, GRL, 'bumperF'), ('intake', WF, .064, GRL, 'bumperF'), ('lamp', WF, .070, BLK, 'lights'), ('tail', WR, .050, BLK, 'lights'), ('diff', WR, .092, TRIM, 'bumperR'), ('plate', WR, .020, PA, 'bumperR'), ('outlet', WR, .032, BLK, 'bumperR'), ('vent', TOP, .024, GRL, 'hood')): k.cover(c, k.lines[n], v, d, st, p)
    liner(c, -1.40, .385, .425, .50, .945, RUB, y0=.205, y1=.205, S=S); liner(c, 1.38, .405, .447, .50, .985, RUB, y0=.262, y1=.21, S=S); T(f'{c.m.tris()} with floors')
    for f, a in ((lamps, (S, WF, WR)), (face_, (S, WF)), (aero, (S, WF, WR)), (ramp, ()), (outside, (S,)), (louvres, (S,)), (wheels, ()), (inside_, (S, ws, rs, dlo)), (under, (S,))): n = c.m.tris(); c.frame(); f(c, *a); T(f'{f.__name__} {c.m.tris()-n}')
    c.meta.update(lamps=[[-.64, .73, -2.24], [.64, .73, -2.24]], tails=[[-.45, .84, 2.24], [.45, .84, 2.24]], exhaust=[[.53, .372, 2.33], [-.53, .372, 2.33]])
    items = []; m = c.done(); T(f'{m.tris()} triangles'); it = m.finish(ao=not RAW, rays=24, dist=1.1, n16=True); T(f"{len(it['P'])} corners"); items.append(it)
    if not RAW:
        l = build_lo(S); meta = dict(m.meta); m2 = l.done(); meta.update({q: m2.meta[q] for q in ('lo', 'hi', 'has')}); m2.meta = meta; it = m2.finish(rays=24, dist=1.1, n16=True); T(f"far version {m2.tris()} triangles, {len(it['P'])} corners"); items.append(it)
    write_pack(out, items)
if __name__ == '__main__': main()
