"""DUNE RAT, a roll cage with opinions: a modern desert buggy. Bent-tube frame, long-travel suspension, engine out in the open, two bright incisors in its nose.
  /opt/bvenv/bin/python tools/blender/car_dunerat.py out.bin [--nolo --ao0 --count --facing]
Parts: 0 frame, floor, seats, driver, engine, suspension, mudguards, engine-side cowls  1/2 tube bumpers  3 nose cone  4 rear deck (radiator and fans under it)  5/6 side panels  7/8 mirrors  9 tail blade on the cage
10-13 wheels  14 front screen  15 screen behind the seats  16/17 side wind deflectors  18 lamps  19 roof panel with LED bar and whip aerial."""
from car_open_common import *
T0, T1 = .0245, .0190                                  # frame tubes: main and second size
FR = Style('#ffffff', PAINT2, .75); FAB = Style('#1b1c20', MATTE, .14); FABA = Style('#2b2d33', MATTE, .20); TYW = Style('#2e2e30', RUBBER, .3, 1.0); TYT = Style('#363638', RUBBER, .2, 1.0); RIMF = Style('#a07f50', METAL, .74); RIML = Style('#b7babe', METAL, .78); GRAPH = Style('#2a2c31', METAL, .55); TITAN = Style('#a39a8f', METAL, .60)
c4 = lambda *p: F(p)

# ------------------------------------------------------------------ frame lines (right half)
SPINE = c4((.205, .735, -1.66), (.445, 1.000, -.86), (.445, 1.500, -.30), (.485, 1.585, .30), (.415, 1.235, 1.02), (.360, 1.010, 1.50), (.335, .640, 1.735))
LOWER = c4((.200, .470, -1.64), (.440, .412, -.95), (.500, .412, .60), (.345, .520, 1.05), (.335, .570, 1.735))
BELT = c4((.215, .600, -1.655), (.540, .800, -.930), (.625, .905, -.45), (.625, .945, .36), (.420, 1.000, 1.12), (.366, 1.030, 1.47))
HOOP = c4((.500, .412, .42), (.625, .935, .355), (.485, 1.585, .30))
def on(L, z): return F([np.interp(z, L[:, 2], L[:, i]) for i in (0, 1)]+[z])

def frame(c):
    r = lambda p, R=T0, bend=.09, **k: c.rod(p, R, FR, 'shell', bend, 8 if R > .02 else 6, da=20 if R > .02 else 30, **k)
    r(SPINE, bend=[0, .16, .15, .13, .10, .09, 0]); r(LOWER, bend=[0, .14, .12, .14, 0]); r(BELT, bend=[0, .16, .16, .14, .10, 0])
    h = HOOP; r(np.concatenate([h, (h*F([-1, 1, 1]))[::-1]]), bend=[0, .22, .11, .11, .22, 0], mirror=False)
    X = lambda p, R=T1, b=0: r([F(p)*[-1, 1, 1], p], R, b, mirror=False)
    X((.445, 1.497, -.297)); X((.440, 1.000, -.865))
    if c.hi: X((.205, .735, -1.655)); X((.200, .470, -1.635)); X((.440, .412, -.93)); X((.500, .412, .10)); X((.500, .412, .60)); X((.336, .650, 1.728)); X((.335, .570, 1.70))
    X(on(SPINE, .86)); X((.362, 1.018, 1.482))
    for a, b in (((.530, .795, -.925), (.440, .412, -.95)), ((.205, .735, -1.65), (.202, .475, -1.63)), ((.545, .803, -.90), (.445, .990, -.868)), ((.448, 1.000, -.85), (.610, .905, -.46)), ((.470, .412, -.10), (.596, .905, -.43)), ((.470, .412, .05), (.598, .925, .34)), ((.620, .945, .37), (.435, 1.325, .84)), ((.500, .412, .60), (.420, .998, 1.10)), ((.345, .520, 1.05), (.418, 1.0, 1.13)), ((.345, .520, 1.06), (.360, 1.02, 1.46)), ((.420, 1.000, 1.13), (.336, .575, 1.70)), ((.415, 1.24, 1.01), (.430, 1.000, 1.09)))[:None if c.hi else 8]:
        r([a, b], T1, 0)
    if c.hi:      # cross in the main hoop, braces in the roof
        r([(-.475, 1.560, .305), (.600, .950, .362)], T1, 0, mirror=False); r([(.475, 1.560, .305), (.02, 1.262, .334)], T1, 0, mirror=False); r([(-.02, 1.238, .336), (-.600, .950, .362)], T1, 0, mirror=False); r([(.0, 1.500, -.285), (.462, 1.578, .285)], T1, 0)
        r([(.460, 1.440, -.33), (.460, 1.500, -.05)], .012, 0)
        # node plates with a hole, where three tubes meet
        for p, u, v, s in (((.625, .930, .36), (0, -.1, -1), (0, 1, 0), 1), ((.448, .985, -.86), (0, .75, .66), (.3, -.5, .8), 1), ((.500, .412, .42), (.24, .97, 0), (0, 0, -1), 1)):
            u, v = unit(u), unit(v); n = unit(np.cross(u, v)); v = np.cross(n, u); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = u, v, n, F(p); k = 6; a = np.linspace(0, 2*math.pi, k, endpoint=False)
            c.slab([(0, 0), (.15, 0), (.13, .020), (.045, .045), (.020, .13), (0, .15)], .005, FR, 'shell', [F([.036+.013*np.cos(a), .036+.013*np.sin(a)]).T], M)
    # jacking loops and seams where the big tubes meet

def belly(c):
    """Floor, skid plate, foot box, wall behind the seats."""
    c.grid(F([[(0, .392, z), (.47, .392, z), (.505, .400, z)] for z in (-.95, -.4, .1, .60)]), CARB, look=(0, -1, 0)); c.grid(F([[(0, .404, z), (.495, .404, z)] for z in (-.95, -.4, .1, .42)]), BLK, look=(0, 1, 0))
    c.grid(F([[(0, .392, -.95), (.44, .392, -.95)], [(0, .420, -1.30), (.31, .420, -1.30)], [(0, .455, -1.64), (.20, .455, -1.64)]]), SAT, look=(0, -1, 0)); c.grid(F([[(0, .398, -.95), (.44, .398, -.95)], [(0, .426, -1.30), (.31, .426, -1.30)], [(0, .461, -1.64), (.20, .461, -1.64)]]), BLK, look=(0, 1, 0))
    c.grid(F([[(0, .400, -.945), (.44, .400, -.945)], [(0, .70, -.93), (.51, .70, -.93)], [(0, .985, -.87), (.43, .985, -.87)]]), BLK, look=(0, 0, 1)); c.grid(F([[(0, .400, -.955), (.44, .400, -.955)], [(0, .70, -.94), (.51, .70, -.94)], [(0, .985, -.88), (.43, .985, -.88)]]), GRAPH, look=(0, 0, -1))
    c.grid(F([[(0, .40, .435), (.50, .40, .435)], [(0, .93, .385), (.605, .93, .385)]]), CARB, look=(0, 0, -1)); c.grid(F([[(0, .40, .445), (.50, .40, .445)], [(0, .93, .395), (.605, .93, .395)]]), SAT, look=(0, 0, 1))
    c.grid(F([[(0, .392, .60), (.345, .392+.09, .60)], [(0, .47, 1.05), (.33, .50, 1.05)], [(0, .52, 1.70), (.32, .545, 1.70)]]), GRAPH, look=(0, -1, 0)); c.grid(F([[(0, .402, .60), (.345, .49, .60)], [(0, .48, 1.05), (.33, .51, 1.05)], [(0, .53, 1.70), (.32, .555, 1.70)]]), BLK, look=(0, 1, 0))

def bucket(c, x, tilt=16):
    """Fixed-back carbon seat with pads and belt slots. Its cushion top is at y .515."""
    if c.lo: c.grid(F([[(x+a, .47, -.29), (x+a, .47, .10), (x+a*.9, 1.24, .34)] for a in (-.23, .23)]), FAB, look=(0, 1, -1)); c.grid(F([[(x+a, .46, .12), (x+a*.9, 1.24, .36)] for a in (-.23, .23)]), CARB, look=(0, 0, 1)); return
    v = F([-1, -.86, -.60, 0, .60, .86, 1]) if c.hi else np.linspace(-1, 1, 5)
    prof = F([(-.300, .500), (-.255, .528), (-.10, .492), (.06, .478), (.130, .500), (.170, .580), (.225, .760), (.270, .930), (.305, 1.060), (.330, 1.150), (.352, 1.235), (.350, 1.262)])      # z, y along the middle of the shell
    half = F([.215, .245, .252, .255, .258, .258, .262, .268, .225, .150, .135, .115]); wing = F([.02, .055, .085, .115, .130, .125, .120, .125, .070, .030, .030, .015]); d = unit(np.gradient(prof, axis=0)); nr = np.stack([-d[:, 1], d[:, 0]], -1)
    def shell(o): return np.stack([np.stack([x+h*np.sign(v)*np.abs(v)**.85, p[1]+m[1]*(w*np.abs(v)**3.2+o), p[0]+m[0]*(w*np.abs(v)**3.2+o)], -1) for p, h, w, m in zip(prof, half, wing, nr)])
    G, H = shell(0), shell(-.014); c.grid(G, FAB, look=lambda p: F((0, 1, -1.2))); c.grid(H, CARB, look=lambda p: F((0, -1, 1.2)))
    if c.lo: return
    for A, B in ((G[:, 0], H[:, 0]), (G[:, -1], H[:, -1]), (G[0], H[0]), (G[-1], H[-1])): m = unit((A-B)); c.grid(np.stack([A+m*.004, B-m*.002]), CARB, look=lambda p, q=A.mean(0): p-F((x, .85, .05)))
    def pad(i0, i1, w, th, st):      # a cushion that lies in the shell, rounded all round
        k = 7; t = np.linspace(i0, i1, 7); P = np.stack([np.interp(t, np.arange(12), prof[:, j]) for j in (0, 1)], -1); m = unit(np.stack([np.interp(t, np.arange(12), nr[:, j]) for j in (0, 1)], -1)); e = np.linspace(-1, 1, k); s = F([-1, -.85, -.5, 0, .5, .85, 1]); hh = np.interp(t, np.arange(12), half); ww = np.interp(t, np.arange(12), wing)
        G = np.stack([np.stack([x+w*e*(1-.10*abs(si)**4), P[i, 1]+m[i, 1]*(th*(1-abs(si)**6)*(1-np.abs(e)**6)+ww[i]*np.abs(w*e/hh[i])**3.2-.004), P[i, 0]+m[i, 0]*(th*(1-abs(si)**6)*(1-np.abs(e)**6)+ww[i]*np.abs(w*e/hh[i])**3.2-.004)], -1) for i, si in enumerate(s)]); c.grid(G, st, look=F((0, 1, -1.2)), mirror=False)
    pad(.7, 3.6, .165, .034, FABA); pad(4.6, 6.0, .150, .030, FABA); pad(6.15, 7.8, .165, .030, FABA); pad(9.0, 10.6, .105, .030, FABA)
    for sx in (-1, 1): c.brick((x+sx*.075, 1.10, .3125), (.055, .020, .012), ORANGE, r=0, M=rot('x', -15), mirror=False)      # belt slots
    c.brick((x, .430, -.07), (.40, .018, .34), GRAPH, r=0)

def cabin(c):
    bucket(c, .25)
    if c.lo: c.driver((-.25, .515, -.02), (-.25, .905, -.375)); c.box((0, .84, -.72), (.52, .96, -.55), CARB, 'shell'); return
    # belts of the empty seat, crossed on the cushion
    for sx in (1, -1): c.sweep([(.25+sx*.075, 1.105, .285), (.25+sx*.082, 1.02, .240), (.25+sx*.080, .86, .205), (.25+sx*.070, .68, .160), (.25+sx*.045, .570, .090), (.25+sx*.012, .545, -.02), (.25-sx*.02, .548, -.10)], [(1, 0, 0)]*7, [(-.021, .002), (.021, .002), (.021, -.002), (-.021, -.002)], ORANGE, 'shell', ups=[(0, .5, -.9)]*4+[(0, .8, -.5)]+[(0, 1, 0)]*2, mirror=False)
    c.lathe([(0, .030), (.010, .030), (.014, .024), (.014, 0)], 12, SAT, mirror=False, M=look((.25, .548, -.05), (0, 1, 0)))
    c.driver((-.25, .515, -.02), (-.25, .905, -.375), lean=20, floor=.405, reach=.70, grip=.160, tilt=20, boots=False)
    # dash: a carbon shelf with a screen in front of the driver, one in the middle, switches with guards
    P = F([(-.86, .985), (-.76, .990), (-.62, .982), (-.545, .955), (-.538, .925), (-.560, .860), (-.640, .820), (-.74, .800)]); xs = F([0, .14, .30, .44, .56]); c.grid(np.stack([np.stack([np.full(8, x), P[:, 1]-.05*(x/.56)**3, P[:, 0]+.05*(x/.56)**2], -1) for x in xs]), CARB, look=(0, .8, 1), ang=50); c.cap(np.stack([0*P[:, 0]+.56, P[:, 1]-.05, P[:, 0]+.05], -1), (1, 0, 0), CARB)
    def screen(x, y, z, w, h, tilt): M = mov(x, y, z)@rot('x', tilt); c.brick((x, y, z), (w, h, .020), BLK, r=0, mirror=False, M=rot('x', tilt)); c.cap(app(M, [(a*w*.46, b*h*.43, .0105) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]), M[:3, 2], SCRN, 'shell', False)
    screen(-.25, .995, -.575, .175, .088, -18); screen(.0, .930, -.535, .150, .100, -14)
    for i in range(4): c.brick((.13+i*.045, .912, -.527+.004*i), (.022, .030, .010), BLK, r=0, mirror=False); c.rod([(.13+i*.045, .912, -.524+.004*i), (.13+i*.045, .922+.0*i, -.508+.004*i)], .003, SAT, mirror=False, seg=3, caps=True)
    # wheel
    M = mov(-.25, .905, -.375)@rot('x', -20); a = np.linspace(0, 2*math.pi, 23)[:-1]; R = np.stack([.160*np.sin(a), .160*np.maximum(np.cos(a), -.80), 0*a], -1); o = unit(R*[1, 1, 0]); q = np.linspace(0, 2*math.pi, 6, endpoint=False); G = app(M, R[:, None]+(o[:, None]*np.cos(q)[None, :, None]+F((0, 0, 1))*np.sin(q)[None, :, None])*.0150); c.grid(G, FAB, 'shell', 70, wu=True, wv=True, mirror=False)
    with c.at(M):
        for t in (0, 180): c.slab([(.02, -.022), (.158, -.012), (.158, .012), (.02, .022)], .006, SAT, M=rot('z', t), mirror=False)
        c.slab([(.02, -.020), (.128, -.028), (.128, .028), (.02, .020)], .006, SAT, M=rot('z', -90), mirror=False); c.lathe([(-.03, .036), (.016, .036), (.020, .030), (.020, 0)], 14, BLK, mirror=False, M=rot('y', -90)); c.lathe([(0, .012), (.004, .010), (.004, 0)], 10, ORANGE, mirror=False, M=mov(0, 0, .020)@rot('y', -90)); c.rod([(0, 0, -.02), (0, 0, -.22)], .018, GUN, mirror=False)
    # sequential lever, hand brake, extinguisher, pedals
    c.rod([(.0, .41, -.12), (.0, .62, -.16), (-.02, .74, -.18)], .009, SAT, bend=.05, mirror=False); c.lathe([(-.02, .010), (0, .017), (.030, .021), (.048, .015), (.052, 0)], 10, BLK, mirror=False, M=look((-.021, .745, -.181), (-.1, 1, -.1))); c.brick((0, .44, -.12), (.10, .07, .22), GRAPH, r=0, mirror=False)
    c.rod([(.055, .47, -.05), (.055, .60, -.17)], .008, GUN, mirror=False, caps=True); c.lathe([(0, 0), (0, .040), (.008, .046), (.25, .046), (.265, .030), (.275, .012), (.30, .012), (.30, 0)], 14, [Style('#b81712', MATTE, .8)]*4+[SAT]*3, mirror=False, M=look((-.02, .455, .30), (1, 0, 0))@mov(-.13))
    for x in (-.33, -.24, -.17): c.brick((x, .52, -.80), (.055, .09, .008), SAT, r=0, mirror=False, M=rot('x', -22)); c.rod([(x, .56, -.815), (x, .66, -.86)], .007, GUN, mirror=False)

# ------------------------------------------------------------------ suspension
def suspension(c):
    zf, zr = c.zF, c.zR; r = c.rod
    # front: two wishbones, upright, steering rod, damper with reservoir
    lo_, up_ = F((.700, .335, zf)), F((.672, .560, zf+.03)); LI = ((.262, .470, zf-.23), (.345, .445, zf+.26)); UI = ((.315, .640, zf-.18), (.395, .655, zf+.20))
    for tip, I_, th in ((lo_, LI, .017), (up_, UI, .0135)):
        for q in I_: r([q, tip], th, FR); c.lo or c.lathe([(-.028, 0), (-.028, .022), (.028, .022), (.028, 0)], 6, GUN, M=look(q, (.15, 0, 1)))
        if c.hi:
            a, b = F(I_[0]), F(I_[1]); u = (a+b)/2; e1 = unit(tip-u); n = unit(np.cross(e1, b-a)); e2 = np.cross(n, e1); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = e1, e2, n, u; L = np.linalg.norm(tip-u); w = abs((b-a)@e2)/2; k = np.linspace(0, 2*math.pi, 8, endpoint=False); f = lambda x, R: F([x+R*np.cos(k), R*np.sin(k)]).T
            c.slab([(L*.30, -w*.68), (L*.94, -w*.05), (L*.94, w*.05), (L*.30, w*.68), (L*.38, 0)], .006, FR, holes=[f(L*.56, w*.21), f(L*.75, w*.11)] if th > .015 else [], M=M, bev=0)
        if c.hi: c.lathe([(-.03, .018), (.0, .027), (.03, .014), (.03, 0)], 7, SAT, M=look(tip, (0, 1, 0)))
    def upright(x, y, z, h0, h1, w):
        if c.lo: return
        c.slab([(-w, 0), (-w*.5, h0), (w*.5, h0), (w, 0), (w*.55, h1), (-w*.55, h1)], .045, SAT, M=mov(x, y, z)@rot('y', 90), bev=0); c.lathe([(-.05, 0), (-.05, .050), (.05, .046)], 10, GUN, M=mov(x, y, z))
    upright(.700, c.r, zf, -.085, .135, .050); r([(.18, .560, zf+.12), (.690, .455, zf+.115)], .010, SAT); c.lo or c.lathe([(0, .010), (.02, .020), (.12, .018), (.14, .012)], 7, RUB, M=look((.19, .558, zf+.12), (1, -.2, 0)))
    c.shock((.555, .405, zf+.02), (.392, .985, zf+.10), body=.029, spring=.0475, wire=.0082, turns=7, res=(-.1, 0, 1)); c.brick((.392, .985, zf+.10), (.07, .05, .012), FR, r=0); r([(.375, .820, zf+.10), (.392, 1.010, zf+.10), (.430, 1.010, -.90)], T1, FR, bend=.05); r([(.300, .655, zf-.01), (.392, .955, zf+.09)], T1, FR)
    # rear: boxed trailing arm with holes, links, shaft with boots, spring damper and a bypass damper behind it
    k = np.linspace(0, 2*math.pi, 8, endpoint=False); f = lambda x, y, R: F([x+R*np.cos(k), y+R*np.sin(k)]).T; A = look((.485, .470, .47), (.150, -.01, .78))
    if c.hi:
        for s in (.032, -.032): c.slab([(-.03, -.03), (.02, -.045), (.40, -.085), (.80, -.075), (.86, -.03), (.86, .04), (.80, .080), (.52, .105), (.36, .100), (.02, .045), (-.03, .03)], .006, FR, holes=[f(.17, 0, .030), f(.30, .005, .042), f(.46, .008, .052), f(.625, .004, .046)] if s > 0 else [], M=A@mov(0, 0, s), bev=0)
        for y0, y1, x0, x1 in ((.045, .100, .02, .36), (.102, .102, .36, .52), (.102, .080, .52, .80), (-.045, -.085, .02, .40), (-.085, -.075, .40, .80)): c.slab([(x0, y0-.003), (x1, y1-.003), (x1, y1+.003), (x0, y0+.003)], .062, FR, M=A, bev=0)
        c.lathe([(-.055, 0), (-.055, .030), (.055, .030), (.055, 0)], 8, GUN, M=A@rot('y', 90)); c.bolt(app(A, (0, 0, .056)), A[:3, 2], .016)
        for a, b in (((.09, .520, 1.60), (.655, .555, 1.33)), ((.09, .450, 1.58), (.660, .400, 1.33))): r([a, b], .0145, SAT); d = unit(F(b)-a); [c.lathe([(-.01, .014), (.012, .020), (.055, .016)], 6, GUN, M=look(p, e)) for p, e in ((F(a), d), (F(b), -d))]
        r([(.14, .505, zr), (.665, c.r2, zr)], .017, SAT)
        for x, y, s in ((.155, .505, 1), (.640, .472, -1)): c.lathe([(0, .046), (.030, .031), (.042, .038), (.092, .018)], 8, RUB, ang=100, M=look((x, y, zr), (s, -.06*s, 0)))
    else: c.slab([(0, -.04), (.80, -.075), (.80, .08), (.4, .1), (0, .04)], .07, FR, M=A)
    upright(.670, c.r2, zr, -.10, .11, .055)
    c.shock((.600, .575, 1.015), (.462, 1.245, .800), body=.032, spring=.0535, wire=.0092, turns=8, res=(-.2, 0, -1)); c.shock((.622, .560, 1.170), (.452, 1.185, 1.085), body=.036, spring=0, tubes=2, tube=SAT)
    for p in ((.462, 1.245, .800), (.452, 1.185, 1.085)): c.brick(F(p)-F((.018, .004, 0)), (.075, .055, .010), FR, r=0)

# ------------------------------------------------------------------ engine
def fan(c, o, d, R, part, n=9):
    M = look(o, d)
    with c.at(M):
        c.lathe([(-.022, R*1.02), (.006, R*1.01), (.004, R*.96)], 18, BLK, part, mirror=False); c.lathe([(-.022, R*.30), (.010, R*.27), (.012, 0)], 10, BLK, part, mirror=False)
        t = np.radians(20); B = F([[(-.020+.010*k, u*math.cos(a), u*math.sin(a)) for a, k in ((0, 0), (.42, 1), (.70, 2.2))] for u in (R*.28, R*.94)])
        with c.rep(ring_of(n)): c.grid(B, BLK, part, look=(1, 0, 0), mirror=False)
        with c.rep(ring_of(3)): c.rod([(.010, R*.24, 0), (.010, R*.98, 0)], .004, BLK, part, seg=3, mirror=False)

def engine(c):
    """Turbo V6 lying in the open, gearbox behind it, one fat silencer."""
    if c.lo: c.box((0, .46, .62), (.26, .86, 1.14), GUN, 'shell'); c.box((0, .43, 1.14), (.13, .62, 1.62), SAT, 'shell'); c.rod([(-.26, .795, 1.60), (.26, .795, 1.60)], .095, TITAN, seg=10, mirror=False); return
    b = c.brick; b((0, .455, .86), (.30, .10, .50), GUN, r=.015, mirror=False); b((0, .575, .86), (.27, .19, .52), CAST, r=.02, mirror=False)
    H = mov(.150, .735, .865)@rot('z', -38)
    with c.at(H):      # one bank: head, cover with ribs, coil packs, rail
        b((0, -.030, 0), (.150, .120, .50), CAST, r=0); b((0, .052, 0), (.135, .050, .49), BLK, r=.014, seg=1, taper=(.80, .97))
        for i in range(3): z = (i-1)*.150; b((0, .083, z), (.040, .022, .058), GUN, r=0); c.rod([(0, .095, z), (-.035, .110, z+.03), (-.080, .080, z+.05)], .0055, HOSE, bend=0, seg=4)
        for i in range(4): c.bolt((.052, .074, -.20+i*.133), (0, 1, 0), .0065, seg=5)
        for x in (.030, -.030): c.rod([(x, .080, -.21), (x, .080, .21)], .004, SAT, seg=4)
        for i in range(3):      # exhaust stubs, blue from the heat
            z = (i-1)*.150; heat = lambda s: tuple(F((168, 158, 146))*(1-s*.5)*np.interp(s, [0, .3, .6, 1], [.75, .95, 1, 1])+F((60, 42, 96))*max(0, .55-abs(s-.35)*1.8))
            c.rod([(.070, -.040, z), (.135, -.055, z), (.165, -.120, z+.05)], .0205, TITAN, bend=.05, seg=7, col=heat, da=40); b((.079, -.040, z), (.010, .056, .062), GUN, r=0)
    # collector under the heads, back and up to the turbo on the right, silencer across the gearbox
    r = c.rod; r([(.300, .560, .72), (.322, .545, .90), (.312, .545, 1.10), (.245, .640, 1.25), (.205, .690, 1.30)], .029, TITAN, bend=.10, seg=8, da=36)
    c.lathe([(-.05, 0), (-.05, .030), (-.03, .060), (.0, .078), (.028, .076), (.044, .040), (.070, .038), (.060, .032), (.03, 0)], 14, [CAST]*7+[INKK], M=look((.205, .770, 1.265), (0, .2, -1))); c.lathe([(0, .055), (.05, .062), (.075, .050), (.075, 0)], 14, Style('#6b5d50', METAL, .4), M=look((.205, .762, 1.300), (0, -.1, 1))); r([(.205, .770, 1.265), (.255, .80, 1.25), (.258, .860, 1.17), (.235, .905, 1.02)], .024, SAT, bend=.06, seg=8, da=36)
    c.lathe([(-.285, 0), (-.285, .070), (-.268, .090), (-.245, .094), (.245, .094), (.268, .090), (.285, .070), (.285, 0)], 18, [CAST, TITAN, TITAN, TITAN, TITAN, TITAN, CAST], mirror=False, M=mov(0, .800, 1.600), ang=50)
    for x in (.17, .235): c.lathe([(-.010, .0965), (.010, .0965)], 20, GUN, M=mov(x, .800, 1.600)); r([(x, .705, 1.60), (x, .60, 1.62)], .008, GUN, seg=6)
    r([(.205, .765, 1.37), (.200, .790, 1.44), (.180, .800, 1.53)], .034, TITAN, seg=9, da=40)
    for s in (1,): r([(.105, .865, 1.640), (.105, .905, 1.700), (.105, .912, 1.770)], .040, TITAN, bend=.05, seg=12, da=36); c.pipe_end((.105, .915, 1.838), (0, .05, 1), .0445, BRUSHED, seg=16, deep=.115, back=.070, lip=.009)
    c.meta['exhaust'] = [[-.105, .915, 1.85], [.105, .915, 1.85]]
    # plenum of carbon between the heads, throttle body, pipe from the cooler, filter box
    c.lathe([(-.23, 0), (-.23, .044), (-.20, .069), (.20, .069), (.23, .044), (.23, 0)], 14, CARB, mirror=False, M=mov(0, .905, .865)@rot('y', 90)@scl(1, .78, 1.05), ang=60)
    for i in range(3): z = .865+(i-1)*.150; r([(.055, .885, z), (.110, .855, z), (.105, .800, z)], .023, SAT, bend=.04, seg=6, da=40)
    c.lathe([(0, .046), (.03, .046), (.032, .040), (.05, .040)], 12, SAT, mirror=False, M=look((0, .905, 1.095), (0, 0, 1))); r([(0, .905, 1.14), (0, .905, 1.21), (.15, .925, 1.23), (.235, .905, 1.10), (.24, .90, 1.02)], .038, SAT, bend=.07, seg=9, mirror=False, da=36); [c.lathe([(-.008, .0405), (.008, .0405)], 10, BLK, mirror=False, M=look(p, d)) for p, d in (((0, .905, 1.165), (0, 0, 1)), ((.085, .915, 1.222), (1, .13, .1)))]
    # front of the engine: belt drive towards the seats; plugs, oil filter, hoses
    for x, y, R in ((0, .50, .070), (.105, .66, .040), (-.105, .66, .046), (0, .75, .034)): c.lathe([(-.012, R), (.012, R), (.006, R*.72), (.012, 0)], 10, [BLK, SAT, GUN], mirror=False, M=look((x, y, .585), (0, 0, -1)))
    c.lathe([(0, .036), (.085, .036), (.095, .028), (.095, 0)], 10, ORANGE, M=look((.165, .520, .70), (1, -.15, 0)))
    pass
    # gearbox
    c.lathe([(0, 0), (0, .154), (.05, .158), (.09, .130), (.17, .112), (.32, .112), (.46, .076), (.46, 0)], 10, CAST, mirror=False, M=look((0, .530, 1.125), (0, -.02, 1)), ang=50); c.lathe([(-.17, 0), (-.17, .056), (-.10, .090), (.10, .090), (.17, .056), (.17, 0)], 12, CAST, mirror=False, M=mov(0, .505, 1.25))

def cooler(c):
    """What the rear deck covers: radiator lying under the slope of the cage, with two fans. Belongs to the shell."""
    if c.lo: c.box((0, 1.06, .56), (.30, 1.12, .95), BLK, 'shell'); return
    S = mov(0, 1.185, .800)@rot('x', 26)      # z along the slope, y up
    with c.at(S):
        c.brick((0, 0, 0), (.62, .045, .46), GUN, r=0, mirror=False); c.cap([(-.285, .0235, .21), (.285, .0235, .21), (.285, .0235, -.21), (-.285, .0235, -.21)], (0, 1, 0), GRILL, 'shell', False); c.cap([(-.285, -.0235, .21), (.285, -.0235, .21), (.285, -.0235, -.21), (-.285, -.0235, -.21)], (0, -1, 0), GRILL, 'shell', False)
        c.brick((.325, 0, 0), (.045, .065, .46), SAT, r=.018); fan(c, (.150, .036, 0), (0, 1, 0), .135, 'shell'); fan(c, (-.150, .036, 0), (0, 1, 0), .135, 'shell')
    for z in (.62, .98): p = app(S, (.35, -.01, (z-.80)/math.cos(math.radians(26)))); q = on(SPINE, z); c.brick((p+F((q[0], q[1], z)))/2, (abs(q[0]-p[0])+.03, .008, .035), GUN, r=0)

# ------------------------------------------------------------------ panels
def nose(c):
    """Nose cone: one sharp spine on each side, a hollow flank, two slots for the teeth."""
    c.piv['hood'] = [0, 1.02, -.86]; zt = cf([(-1.86, .700), (-1.76, .800), (-1.55, .895), (-1.30, .965), (-1.05, 1.015), (-.80, 1.050)]); hw = cf([(-1.86, .180), (-1.70, .225), (-1.40, .305), (-1.10, .380), (-.80, .455)])
    def f(x, z):
        w = hw(z); a = np.abs(x)/w; k = np.clip((a-.60)/.44, 0, 1.6); return zt(z)-.018*a**2-.150*k**1.7+.012*bell((a-.60)/.20)-.010*bell(a/.30)
    S = Field(f); zs = lambda z: np.stack([hw(z)*1.02, z], -1); z = np.linspace(-1.80, -.850, 14); side = zs(z); front = F([(0, -1.812), (.09, -1.810), (.150, -1.800)]); o = np.concatenate([front, side[1:], [(.445, -.832), (0, -.832)]]); tooth = [(.018, -1.790), (.050, -1.790), (.050, -1.690), (.018, -1.690)]
    lines = [np.stack([hw(z)*q, z], -1) for q in (.52, .60, .68)] if c.hi else (); L = Loop([(np.concatenate([front, side[1:], [(.440, -.832)]]), 'arch'), (F([(.440, -.832), (0, -.832)]), 'gap'), (F([(0, -.832), (0, -1.812)]), 'mid')], h=.06, ang=14); vent = rounded([(.120, -1.10), (.235, -1.10), (.255, -.96), (.140, -.96)], .014, 3)
    c.panel(S, [L]+([closed(vent, 'hole', True, h=.05, ang=24)] if c.hi else []), PAINTS, 'hood', even(0, .46, .055), list(even(-1.82, -.82, .060)), lines); lining(c, S, [np.concatenate([front, side[1:], [(.440, -.832), (0, -.832)]])]+([vent] if c.hi else []), BLK, 'hood', .075, .016)
    if c.hi:
        for i in range(4): z0 = -1.088+i*.035; q = F([(.118+.005*i, z0), (.238+.005*i, z0)]); P = S.P(q[:, 0], q[:, 1]); c.slab([(0, -.012), (np.linalg.norm(P[1]-P[0]), -.012), (np.linalg.norm(P[1]-P[0]), .012), (0, .012)], .003, BLK, 'hood', bev=0, M=look(P[0]-F((0, .010, -.012)), P[1]-P[0], (0, .5, -1)))
        c.cap(S.P(*F(closed(vent).p).T)-F((0, .022, 0)), (0, 1, 0), INKK, 'hood')
    # the face under the tip: black insert that carries the lamps
    fz = lambda x, y: -1.800+.16*(np.abs(x)/.24)**2.4*.35+.10*np.clip((.72-y)/.2, 0, 1)**2; P = lambda x, y: np.stack([x, y, fz(x, y)], -1); xs = np.linspace(0, .185, 5); ys = [f(xs, 0*xs-1.805)-.012, 0*xs+.700, 0*xs+.640, 0*xs+.575]; c.grid(np.stack([P(xs*s, y) for y, s in zip(ys, (1, 1.0, .94, .84))]), GLOSSB, 'shell', 50, look=(0, 0, -1))
    if c.hi:      # what stands under it: battery with its strap, steering rack, two brake cylinders with their pots
        c.brick((0, .545, -1.44), (.26, .17, .17), BLK, 'shell', r=0, mirror=False); c.brick((0, .634, -1.44), (.030, .006, .176), ORANGE, 'shell', r=0, mirror=False); c.rod([(-.19, .560, -1.13), (.19, .560, -1.13)], .024, CAST, 'shell', mirror=False); c.lathe([(0, .026), (.055, .026), (.060, .020), (.060, 0)], 6, [Style('#c9ccc6', MATTE, .4), BLK, BLK], 'shell', M=look((.075, .820, -.985), (0, 1, 0))); c.rod([(.075, .800, -.94), (.075, .800, -1.06)], .016, SAT, 'shell', caps=True)
    return S

def lamps(c, S):
    """Its own signature: two upright incisors in the middle of the nose, a slim pod on either side. Behind: two standing blades on the frame."""
    c.piv['lights'] = [0, .74, -1.80]; x0, x1 = .014, .052
    if c.lo: c.cap([(x0, .60, -1.815), (x1, .60, -1.815), (x1, .72, -1.815), (x0, .72, -1.815)], (0, 0, -1), LED, 'lights'); c.box((.28, .775, -1.74), (.44, .83, -1.66), BLK, 'lights'); c.cap([(.285, .785, -1.745), (.435, .785, -1.745), (.435, .822, -1.745), (.285, .822, -1.745)], (0, 0, -1), LED, 'lights')
    else:
        c.slab(rounded([(-.019, -.066), (.019, -.066), (.019, .060), (-.019, .060)], .010, 2), .014, BLK, 'lights', M=mov(.034, .655, -1.795)@rot('y', 180)@rot('x', 9)); c.slab(rounded([(-.0125, -.058), (.0125, -.058), (.0125, .052), (-.0125, .052)], .006, 2), .010, LED, 'lights', M=mov(.034, .655, -1.8035)@rot('y', 180)@rot('x', 9), bev=.003)
        M = mov(.345, .800, -1.700)@rot('y', -14)      # pod: machined housing with cooling ribs, black glass, light bar and two projectors
        with c.at(M):
            c.brick((0, 0, .0), (.180, .062, .062), BLK, 'lights', r=.014, seg=1); [c.brick((0, 0, .032+.013*i), (.150-.012*i, .050, .005), GUN, 'lights', r=0) for i in range(2)]
            c.slab(rounded([(-.080, -.023), (.080, -.023), (.086, .023), (-.086, .023)], .009, 2), .004, GLOSSB, 'lights', M=mov(0, 0, -.0325), bev=0); c.slab([(-.076, .0085), (.078, .0085), (.081, .0165), (-.079, .0165)], .004, LED, 'lights', M=mov(0, 0, -.0355), bev=.001)
            for x in (-.034, .034): c.projector((x, -.008, -.036), (0, 0, -1), .0115, seg=9)
            c.slab(rounded([(-.082, -.025), (.082, -.025), (.088, .025), (-.088, .025)], .010, 2), .002, CLEAR, 'lights', M=mov(0, 0, -.0400), bev=0)
        c.rod([(.345, .765, -1.665), (.310, .735, -1.62), (.245, .655, -1.58)], .010, FR, 'lights', bend=.04, caps=True); c.bolt((.345, .764, -1.690), (0, -1, 0), .010, SAT, 'lights')
    # rear blades, one each side, leaning with the frame
    B = mov(.388, .820, 1.700)@rot('x', 28)@rot('y', 8)
    if c.lo: c.cap(app(B, [(-.014, -.13, .02), (.014, -.13, .02), (.014, .13, .02), (-.014, .13, .02)]), (0, .3, 1), REDL, 'lights')
    else:
        with c.at(B): c.slab(rounded([(-.026, -.150), (.026, -.150), (.026, .150), (-.026, .150)], .014, 2), .034, BLK, 'lights', bev=.005); c.slab(rounded([(-.0085, -.132), (.0085, -.132), (.0085, .132), (-.0085, .132)], .004, 2), .010, REDL, 'lights', M=mov(.002, 0, .0175), bev=0); c.slab(rounded([(-.021, -.144), (.021, -.144), (.021, .144), (-.021, .144)], .010, 2), .002, tint(CLEAR, '#ffb0a8'), 'lights', M=mov(0, 0, .0245), bev=0); [c.brick((-.006, y, -.022), (.05, .018, .02), GUN, 'lights', r=0) for y in (-.10, .10)]
    c.meta.update(lamps=[[-.345, .80, -1.76], [.345, .80, -1.76]], tails=[[-.39, .82, 1.75], [.39, .82, 1.75]])

def doors(c):
    """Side panels under the belt tube: a wedge that rises to the rear, hollow below, carbon sill."""
    c.piv['doorR'] = [.60, .68, -.84]; c.piv['doorL'] = [-.60, .68, -.84]; yb = lambda z: np.interp(z, [-.95, -.45, .36, .5], [.795, .885, .922, .925])
    def f(z, y): t = (y-.42)/.50; cr = lerp(.60, .735, (z+.84)/1.25); return .520+.105*t+.030*np.sin(np.clip(t, 0, 1)*math.pi)+.020*bell((y-cr)/.10)*1.0-.030*np.clip((-.62-z)/.3, 0, 1)**2-.018*np.clip((cr-y)/.12, 0, 1)*np.clip((y-.42)/.10, 0, 1)
    S = SideField(f); o = rounded([(-.845, .560), (-.690, .490), (.385, .490), (.395, .880), (.300, .912), (-.40, .880), (-.835, .785)], [.04, .05, .03, .03, .08, .10, .03], 4); cr = lambda z: lerp(.60, .735, (z+.84)/1.25); z = np.linspace(-.80, .37, 18); L = [np.stack([z, cr(z)+d], -1) for d in (-.10, -.04, 0, .04, .10)]
    slot = rounded([(.02, .640), (.320, .695), (.320, .615), (.09, .575)], .014, 3); shape(c, S, o, PAINTS, 'doorR', .066, back=BLK, kind='free', holes=[slot] if c.hi else (), lines=L); s2 = rounded([(-.834, .555), (-.690, .425), (.385, .425), (.385, .4875), (-.690, .4875)], [0, .02, .01, .01, .02], 3); shape(c, S, s2, CARB, 'doorR', .08, back=None, kind='free')
    if c.hi: c.floor(S, closed(slot, 'hole', False), .020, GRILL, 'doorR'); q = S.P(F([-.18, -.02]), F([.845, .853])); c.rod([q[0], q[0]+F((.028, 0, .010)), q[1]+F((.028, 0, -.010)), q[1]], .0075, BLK, 'doorR', .018, 5, da=50)

def cowls(c):
    """Painted shoulders beside the engine, with an air intake that faces forward, and the deck over the radiator."""
    f = lambda z, y: .600-.42*np.clip(y-.96, 0, 1)-.20*np.clip(z-.42, 0, 2)**1.4+.030*bell((y-1.075)/.12)+.018*bell((z-.55)/.16); S = SideField(f); o = rounded([(.455, .985), (.98, 1.045), (1.13, 1.075), (.98, 1.175), (.67, 1.330), (.545, 1.305)], [.03, .1, .02, .10, .03, .05], 4); z = np.linspace(.50, 1.08, 8); hole = rounded([(.520, 1.045), (.700, 1.068), (.690, 1.205), (.575, 1.230)], .022, 3)
    shape(c, S, o, PAINTS, 'shell', .064, back=BLK, kind='free', holes=[hole] if c.hi else (), lines=[np.stack([z, 0*z+1.075+d], -1) for d in (-.04, 0, .04)])
    if c.hi: c.floor(S, closed(hole, 'hole', False), .030, GRILL, 'shell')
    # deck
    c.piv['trunk'] = [0, 1.40, .56]; slope = lambda z: np.interp(z, SPINE[3:, 2], SPINE[3:, 1]); g = lambda x, z: slope(z)+.052-.05*(np.abs(x)/.40)**3+.020*bell((np.abs(x)-.24)/.07); D = Field(g); hw = lambda z: np.interp(z, [.40, 1.15], [.415, .350]); z = np.linspace(.480, 1.130, 10); L = Loop([(np.concatenate([[(0, .468)], [(hw(.468), .468)], np.stack([hw(z), z], -1), [(0, 1.142)]]), 'arch'), (F([(0, 1.142), (0, .468)]), 'mid')], h=.06, ang=14)
    vents = [rounded([(.035, z0), (.200, z0), (.200, z0+.062), (.035, z0+.062)], .012, 2) for z0 in (.600, .700, .800, .900, 1.000)] if c.hi else []; c.panel(D, [L]+[closed(v, 'hole', True, h=.06, ang=24) for v in vents], PAINTS, 'trunk', even(0, .42, .058), list(even(.47, 1.14, .058)), [np.stack([0*z+q, z], -1) for q in (.21, .24, .27)] if c.hi else ()); lining(c, D, [np.concatenate([[(0, .468)], [(hw(.468), .468)], np.stack([hw(z), z], -1), [(0, 1.142)]])]+vents, BLK, 'trunk', .075, .014)
    for v in vents: m = F(v).mean(0); P = D.P(m[0], m[1]); c.grid(F([[(x, g(x, m[1]-.034)+.004, m[1]-.034), (x, g(x, m[1])+.010, m[1]), (x, g(x, m[1]+.020)+.002, m[1]+.020)] for x in (.036, .118, .199)]), BLK, 'trunk', look=(0, 1, 0)); c.grid(F([[(x, g(x, m[1]-.034)+.001, m[1]-.034), (x, g(x, m[1])+.007, m[1]), (x, g(x, m[1]+.020)-.001, m[1]+.020)] for x in (.036, .118, .199)]), INKK, 'trunk', look=(0, -1, 0))

def guards(c):
    """Blades over the wheels: short, high, painted, on tube stays."""
    for z0, y0, r, x0, x1, a0, a1, st in ((c.zF, c.r, .500, .690, .990, -.86, .62, PAINTS), (c.zR, c.r2, .565, .620, 1.055, -.62, .92, PAINTS)):
        xm, hw = (x0+x1)/2, (x1-x0)/2; R = lambda a, x, r=r, xm=xm, hw=hw: r-.040*np.clip((np.abs(x-xm)/hw), 0, 1.2)**4+.010*bell((np.abs(x-xm)-hw*.55)/.045); S = Around(y0, z0, r, R)
        o = rounded([(a0*r, x0+.015), (a1*r, x0+.04), ((a1+.10)*r, xm-.02), (a1*r, x1-.055), ((a0+a1)/2*r, x1), (a0*r, x1-.01)], [.03, .05, .06, .05, .3, .03], 4); shape(c, S, o, st, 'shell', .070, back=BLK, lines=[np.stack([np.linspace(a0*r, a1*r, 14), np.full(14, xm+s*hw*.55)], -1) for s in (-1, 1)])
        if c.hi:
            for a in (a0*.62, a1*.55): p = S.P(a*r, x0+.05); n = S.N(a*r, x0+.05); q = F((x0-(.20 if z0 < 0 else .16), y0+(.24 if z0 < 0 else .47), z0-.24*np.sign(a)*(1 if z0 < 0 else .9))); c.rod([q, p-n*.10, p-n*.012], .0095, FR, bend=.08, seg=5, da=50); c.bolt(p-n*.002, n, .010, SAT, seg=4)

def roof(c):
    """Roof skin with three ribs, LED bar at its front edge, whip aerial with a small flag."""
    c.piv['extra'] = [0, 1.55, -.30]; top = lambda z: np.interp(z, [-.36, -.30, .30], [1.478, 1.500, 1.585]); g = lambda x, z: top(z)+.050-.060*(np.abs(x)/.47)**3.0+.010*np.cos(np.clip(np.abs(x)/.075, 0, 1)*math.pi/2)**2+.010*bell((np.abs(x)-.24)/.040); S = Field(g); L = Loop([(rounded([(0, -.350), (.400, -.345), (.468, -.250), (.505, .315), (0, .325)], [0, .05, .05, .04, 0], 4, closed=False), 'arch'), (F([(0, .325), (0, -.350)]), 'mid')], h=.065, ang=14); z = np.linspace(-.32, .30, 9)
    c.panel(S, [L], PAINTS, 'extra', even(0, .5, .062), list(even(-.35, .33, .062)), [np.stack([0*z+q, z], -1) for q in (.075, .20, .24, .28)] if c.hi else ()); lining(c, S, [rounded([(0, -.350), (.400, -.345), (.468, -.250), (.505, .315), (0, .325)], [0, .05, .05, .04, 0], 4)], BLK, 'extra', .085, .014)
    # LED bar: ribbed housing, twelve cells in two groups, bowed forward
    y0 = 1.575; bow = lambda x: -.405+.055*(x/.45)**2
    if c.lo: x = F([-.45, 0, .45]); c.grid(np.stack([np.stack([x, 0*x+y0-.025, bow(x)-.03], -1), np.stack([x, 0*x+y0+.03, bow(x)-.03], -1)]), LED, 'extra', look=(0, 0, -1), mirror=False); c.grid(np.stack([np.stack([x, 0*x+y0-.03, bow(x)+.03], -1), np.stack([x, 0*x+y0+.035, bow(x)+.03], -1)]), BLK, 'extra', look=(0, 0, 1), mirror=False)
    else:
        x = np.linspace(-.46, .46, 11); n = unit(np.stack([.11*x/.2025*-.0-2*.055*x/.45**2, 0*x, -1+0*x], -1)*F([-1, 1, 1])); P = np.stack([x, 0*x+y0, bow(x)], -1); c.sweep(P, n, [(-.030, -.024), (-.030, .024), (-.022, .032), (.014, .032), (.022, .027), (.022, -.027), (.014, -.032), (-.022, -.032)], BLK, 'extra', mirror=False)
        for i in range(-7, 8): xx = i*.060; c.cap([(xx, y0-.029, bow(xx)+.02), (xx, y0-.027, bow(xx)+.045), (xx, y0+.029, bow(xx)+.045), (xx, y0+.031, bow(xx)+.02)], (1, 0, 0), GUN, 'extra', False); c.cap([(xx-.003, y0-.029, bow(xx)+.02), (xx-.003, y0-.027, bow(xx)+.045), (xx-.003, y0+.029, bow(xx)+.045), (xx-.003, y0+.031, bow(xx)+.02)], (-1, 0, 0), GUN, 'extra', False)
        for i in range(-6, 6):
            xx = (i+.5)*.072; q = F((xx, y0, bow(xx)-.0235)); M = mov(*q)@rot('y', math.degrees(math.atan(2*.055*xx/.45**2))*-1); c.slab(rounded([(-.031, -.0205), (.031, -.0205), (.031, .0205), (-.031, .0205)], .005, 1), .004, LED if i not in (-6, 5) else AMBERL, 'extra', M=M, bev=0, mirror=False)
        c.sweep(P+F((0, 0, -.0275)), n, [(0, -.0255), (0, .0255)], CLEAR, 'extra', mirror=False, wv=False, caps=False)
        for s in (.30,): c.rod([(s, y0-.030, bow(s)+.005), (s, y0-.062, -.352), (s, 1.500, -.300)], .010, FR, 'extra', bend=.03)
    a = np.linspace(0, 1, 9 if c.hi else 4); p = np.stack([.478+.02*a**2, 1.600+.955*a-.0*a, .285+.24*a**2.2], -1); c.rod(p, .0065, INKK, 'extra', 0, 6, mirror=False, r1=.0026, caps=True); c.lathe([(0, .020), (.012, .020), (.020, .014), (.075, .011), (.080, 0)], 10, SAT, 'extra', mirror=False, M=look(p[0]-F((0, .012, 0)), (0, 1, .02)))
    if c.hi: c.lathe([(.075, .011), (.17, .010), (.178, .006)], 7, GUN, 'extra', mirror=False, M=look(p[0]-F((0, .012, 0)), (0, 1, .02)))
    q = lambda t: F([np.interp(t, a, p[:, i]) for i in range(3)]); u = np.linspace(0, 1, 6 if c.hi else 2); A = np.stack([q(.985)+F((.028*math.sin(k*5.2)*k, -.018*k-.010*k*k, .185*k)) for k in u]); B = np.stack([q(.865)+F((.030*math.sin(k*5.2+.5)*k, .040*k, .175*k)) for k in u]); fl = Style('#e8620f', MATTE, .25)
    for s in (1, -1): c.grid(np.stack([A, B])+F((.0012*s, 0, 0)), fl, 'extra', look=(s, 0, 0), mirror=False)

def tail(c):
    """A slim carbon blade across the end of the cage, with the third brake light in its edge."""
    c.piv['spoiler'] = [0, 1.05, 1.47]; x = np.linspace(0, .415, 5 if c.hi else 2); w = lambda k: .150-.035*k**3; G = []; t = (x/.415)
    for u, h in ((0, 0), (.06, .011), (.30, .022), (.70, .016), (1, .003), (.70, .004), (.30, .002), (.06, -.006)): G.append(np.stack([x, 1.128+.012*(1-t**2)+u*.055+h, 1.445+.035*t**2+w(t)*u], -1))
    c.grid(F(G), CARB, 'spoiler', 50, wu=True, look=lambda p: p-np.stack([p[..., 0], 0*p[..., 0]+1.165, 0*p[..., 0]+1.52], -1)); c.slab(rounded([(-.070, -.022), (.085, -.016), (.100, .046), (.030, .050), (-.068, .012)], .014, 2), .006, CARB, 'spoiler', M=mov(.417, 1.152, 1.530)@rot('y', -90))
    if c.hi: c.rod([(.355, 1.035, 1.440), (.330, 1.140, 1.505)], .012, FR, 'spoiler'); c.bolt((.422, 1.15, 1.52), (1, 0, 0), .009, SAT, 'spoiler')
    x = np.linspace(-.16, .16, 9); P = np.stack([x, 0*x+1.1905, 0*x+1.598], -1); c.grid(np.stack([P+F((0, .006, 0)), P-F((0, .005, 0))]), REDL, 'spoiler', look=(0, 0, 1), mirror=False)

def bumpers(c):
    c.piv['bumperF'] = [-.45, .60, -1.70]; c.piv['bumperR'] = [-.42, .60, 1.72]; r = lambda p, R=T0, b=.09, part='bumperF', **k: c.rod(p, R, FR, part, b, 8 if R > .02 else 6, da=36, **k); m = lambda p: np.concatenate([F(p), (F(p)*[-1, 1, 1])[::-1]])
    r(m([(.225, .585, -1.640), (.330, .590, -1.850), (.255, .565, -2.010)]), b=.10, mirror=False)
    if c.hi: r(m([(.205, .485, -1.620), (.250, .470, -1.850), (.180, .465, -1.965)]), b=.09, mirror=False)
    if c.hi:
        r([(.150, .470, -1.965), (.175, .562, -2.012)], T1, 0); k = np.linspace(0, 2*math.pi, 8, endpoint=False); f = lambda x, y, R: F([x+R*np.cos(k), y+R*np.sin(k)]).T; M = look((0, .4660, -1.800), (1, 0, 0), (0, .10, -1)); c.slab([(-.225, -.16), (.225, -.16), (.215, .06), (.150, .165), (-.150, .165), (-.215, .06)], .005, SAT, 'bumperF', holes=[f(x, y, .028) for y in (-.075, .035) for x in (-.12, .0, .12)], M=M@mov(0, 0, .024), mirror=False)
        c.rod([(.265, .565, -1.99), (.265, .565, -2.035), (.215, .565, -2.040), (.215, .565, -2.005)], .0095, ORANGE, 'bumperF', .022, 6)      # tow eyes
    r(m([(.340, .640, 1.720), (.400, .650, 1.870), (.330, .640, 1.985)]), part='bumperR', b=.09, mirror=False)
    if c.hi: r(m([(.335, .575, 1.700), (.350, .520, 1.820), (.290, .500, 1.935)]), part='bumperR', b=.09, mirror=False)
    if c.hi: r([(.250, .505, 1.935), (.250, .640, 1.985)], T1, 0, 'bumperR'); c.slab([(-.255, -.050), (.255, -.050), (.255, .062), (-.255, .062)], .005, CARB, 'bumperR', M=mov(0, .570, 1.968)@rot('x', -20), mirror=False); plate(c, (0, .572, 1.992), .30, .085, 'RAT 7'); c.rod([(.395, .652, 1.89), (.440, .652, 1.90), (.440, .652, 1.93), (.385, .652, 1.935)], .0095, ORANGE, 'bumperR', .018, 6)

def screens(c):
    """Clear polycarbonate with a black edge: nothing dark between the driver and the camera."""
    def pane(P, part, nu, nv, b=.035, look=(0, 0, -1)):
        u = np.linspace(0, 1, nu+1); v = np.linspace(0, 1, nv+1); G = np.stack([P(np.full(nv+1, a), v) for a in u]); c.grid(G, CLEAR, part, look=look, mirror=False)
        if c.lo: return
        e = [np.r_[0, b], np.r_[1-b, 1]]; bv = b*2.4
        for A in ([0, 1], [2, 3]):
            uu = [0, b, 1-b, 1]; vv = [0, bv, 1-bv, 1]; i, j = A; o = F(look)*.0012
            c.grid(np.stack([P(np.full(nv+1, uu[k]), v) for k in (i, j)])+o, GLOSSB, part, look=look, mirror=False); c.grid(np.stack([P(np.full(nv+1, uu[k]), v) for k in (i, j)])-o, INKK, part, look=-F(look), mirror=False); c.grid(np.stack([P(u, np.full(nu+1, vv[k])) for k in (i, j)])+o, GLOSSB, part, look=look, mirror=False); c.grid(np.stack([P(u, np.full(nu+1, vv[k])) for k in (i, j)])-o, INKK, part, look=-F(look), mirror=False)
    W = lambda u, v: np.stack([lerp(-1, 1, u)*lerp(.418, .405, v), lerp(1.045, 1.225, v)+.014*(1-(2*u-1)**2), lerp(-.800, -.640, v)-.060*(1-(2*u-1)**2)], -1); pane(W, 'glassF', 10 if c.hi else 2, 2 if c.hi else 1, .022)
    R = lambda u, v: np.stack([lerp(-1, 1, u)*lerp(.575, .500, v), lerp(.965, 1.505, v), lerp(.398, .345, v)], -1); pane(R, 'glassR', 6 if c.hi else 1, 3 if c.hi else 1, .022, (0, 0, 1))
    for s in (1, -1):
        D = lambda u, v, s=s: np.stack([s*(lerp(.632, .605, v)-.02*u*v), lerp(lerp(.905, .935, u), lerp(1.135, 1.02, u), v), lerp(-.46+.17*v, .06, u)], -1); pane(D, 'glassRt' if s > 0 else 'glassL', 3 if c.hi else 1, 2 if c.hi else 1, .05, (s, 0, 0))
    if c.hi: c.cap([(-.006, 1.018, -.556), (.006, 1.018, -.556), (.006, 1.026, -.558), (-.006, 1.026, -.558)], (0, .3, 1), GLASSS, 'glassF', False)      # the only pane of the GLASS kind, one centimetre: the game measures the dark cabin of a closed car by it, and this car has none

def mirrors(c):
    c.piv['mirrorR'] = [.47, 1.16, -.70]; c.piv['mirrorL'] = [-.47, 1.16, -.70]; c.hi and c.rod([(.455, 1.165, -.685), (.520, 1.225, -.675), (.600, 1.225, -.655)], .0085, BLK, 'mirrorR', .04, 7); M = mov(.655, 1.225, -.640)@rot('y', 12)
    if c.lo: c.brick((.655, 1.225, -.64), (.13, .075, .04), BLK, 'mirrorR'); return
    with c.at(M): c.brick((0, 0, -.008), (.150, .080, .046), CARB, 'mirrorR', r=.018); c.slab(rounded([(-.066, -.032), (.066, -.032), (.066, .032), (-.066, .032)], .016, 2), .003, Style('#b9c6cc', METAL, 1.0), 'mirrorR', M=mov(0, 0, .0162), bev=0)

# ------------------------------------------------------------------ wheels
def wheel_set(c, front):
    M0, pn, r = place_wheels(c, front); w = .270 if front else .400; h = w/2; R = .218; sg = 36 if c.hi else 14; rt = r-.013
    with c.at(M0):
        if c.lo: c.lathe([(-h*.9, R), (-h*.84, r), (h*.84, r), (h, lerp(R, r, .5)), (h*.85, R), (h*.45, 0)], 24, [TYW, TYT, TYT, TYW, RIMF], pn, a0=math.pi); return
        # carcass, then blocks: shoulder lugs that run down the side wall, two rows in the middle
        c.lathe([(-h*.92, lerp(R, r, .10)), (-h*.80, rt), (h*.76, rt), (h*.93, lerp(R, rt, .88)), (h*1.01, lerp(R, r, .50)), (h*.90, R+.004)], sg, [TYW, TYT, TYT, TYW, TYW], pn, 70)
        n = 18 if front else 20; rows = [(h*.52, h*.985, .58, .014, n, 0, .022, True), (.012, h*.46, .56, -.022, n, .5, 0, True)] if front else [(h*.62, h*.985, .58, .012, n, 0, .022, True), (h*.24, h*.56, .56, .024, n, .5, 0, True), (-h*.20, h*.20, .42, .030, n, 0, 0, False)]; tyre_blocks(c, r, w, rows, pn, .015); d = math.pi*.40/n*r      # and lugs on the side wall
        with c.rep(ring_of(n)): c.grid(F([[(h*.955, lerp(R, r, .90), s*d*.8), (h*1.040, lerp(R, r, .86), s*d*.62), (h*1.045, lerp(R, r, .64), s*d*.42), (h*.98, lerp(R, r, .60), s*d*.42)] for s in (-1, 1)]), TYT, pn, 70, look=(1, 0, 0))
        # rim: deep barrel, bead-lock ring with its bolts, eight forged spokes
        xo = h*.90; c.lathe([(xo+.004, R+.012), (xo+.010, R-.019), (xo+.002, R-.027)], sg, RIML, pn, 30); c.lathe([(xo+.002, R-.027), (-h*.84, R-.030), (-h*.94, R+.022)], sg//2, [Style('#1c1d20', METAL, .5), GRAPH], pn); q = 2*math.pi*np.arange(14)/14; c.cap(np.stack([0*q+xo-.092, (R-.04)*np.cos(q), (R-.04)*np.sin(q)], -1), (-1, 0, 0), GRAPH, pn)
        with c.rep(ring_of(10)): c.bolt((xo+.009, R-.007, 0), (1, 0, 0), .0078, SAT, pn, .007, seg=4)
        xh = xo-.060; rh = .070; N = 8
        prof = F([(rh*.88, .0), (.110, .004), (.150, .016), (R-.026, .038)])      # radius, x of the face
        with c.rep(ring_of(N, 11.25)):
            u = F([rh*.80, .10, .15, R-.027]); x = xh+np.interp(u, prof[:, 0], prof[:, 1]); wd = np.interp(u, [rh, .13, R], [.0165, .0125, .021]); G = np.stack([np.stack([x+dx, u, s*wd*k], -1) for s, k, dx in ((-1, 1.25, -.030), (-1, 1.0, -.003), (-1, .62, .0), (1, .62, .0), (1, 1.0, -.003), (1, 1.25, -.030))], 1); c.grid(G, RIMF, pn, 24, look=(1, 0, 0))
        c.lathe([(xh-.03, rh*1.05), (xh+.002, rh*.95), (xh+.002, .036), (xh+.022, .032), (xh+.024, 0)], 14, [RIMF, RIMF, RIML, RIML], pn, 30)
        with c.rep(ring_of(6, 30)): c.bolt((xh-.003, .048, 0), (1, 0, 0), .0085, SAT, pn, .016)
        xd = -h*.05 if front else h*.10; dr = .152; c.lathe([(xd-.012, dr), (xd+.012, dr), (xd+.012, dr*.60), (xd+.03, dr*.48)], 22, [IRON, Style('#8b8d90', DISC_K, .7), IRON], pn, 30)
        with c.rep(ring_of(10)): c.cap([(xd+.0124, dr*.70, -.0035), (xd+.0124, dr*.70, .0035), (xd+.0124, dr*.92, .0095), (xd+.0124, dr*.92, .0025)], (1, 0, 0), INKK, pn)
        with c.at(rot('x', 25 if front else 200)): c.brick((xd, 0, dr*.86), (.075, .115, .058), ORANGE, 'shell', r=.012); c.brick((xd, 0, dr*.86), (.020, .080, .066), GUN, 'shell', r=0)

def dunerat(lo=False):
    c = Open('dunerat_lo' if lo else 'dunerat', lo, r=.42, r2=.47, track=1.68, zF=-1.25, zR=1.25); frame(c); belly(c); cabin(c); suspension(c); engine(c); cooler(c); S = nose(c); lamps(c, S); doors(c); cowls(c); guards(c); roof(c); tail(c); bumpers(c); screens(c); mirrors(c); wheel_set(c, True); wheel_set(c, False); return c

if __name__ == '__main__': build(dunerat, 'dunerat', sys.argv)
