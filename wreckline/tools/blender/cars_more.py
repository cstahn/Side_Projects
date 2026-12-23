"""The six player vehicles added for docs/VEHICLES-v0.1.md: oldflame, meter, towtruck, highchair, nightbus, premium.
Same kit and same contract as cars.py, which builds them together with everything else. Sizes match the tables in that document."""
from carkit import *

CREAM = Style('#fff0dc', MATTE, .6); AMBERG = Style('#ffab2a', GLOW, .5, .6); REDP = Style('#e02a1e', MATTE, .8); TYRE2 = Style('#241f2c', RUBBER, .2)
def is_paint(b): return lambda f: b.styles[f[b.Ls]] is PAINTS
def zc_(f): return f.calc_center_median().z
def yc_(f): return f.calc_center_median().y

def flame_sign(c, p, r, face, slash=True):
    """Warning diamond: white edge, red field, a flame. p = centre, r = half diagonal, face = direction it looks at."""
    f = V(face).normalized(); u = V((0, 1, 0)); u = (u-f*u.dot(f)).normalized(); s = u.cross(f).normalized(); P = V(p); at = lambda a, b, k: P+s*a*r+u*b*r+f*k
    c.quad([at(0, -1, 0), at(1, 0, 0), at(0, 1, 0), at(-1, 0, 0)], CREAM, f); c.quad([at(0, -.86, .006), at(.86, 0, .006), at(0, .86, .006), at(-.86, 0, .006)], Style('#ff3a1e', MATTE, .75), f)
    if c.hi:
        c.quad([at(a, b, .012) for a, b in ((-.16, -.46), (.18, -.46), (.32, -.18), (.20, .10), (.12, -.02), (.02, .46), (-.16, .12), (-.22, .20), (-.32, -.14))], CREAM, f)
        c.quad([at(a, b, .018) for a, b in ((-.08, -.40), (.10, -.40), (.15, -.22), (.0, .06), (-.14, -.20))], Style('#ffc22e', MATTE, .7), f)

# ================================================================== OLD FLAME
def oldflame(lo=False):
    """Open hot rod: beetle-backed roadster tub, eight stacks in the air, skinny whitewalls in front, steamrollers behind, flames down the sides."""
    c = Car('oldflame', lo, r=.36, r2=.44, ww=.17, ww2=.42, track=1.44, zF=-1.35, zR=1.30, seg=20, segLo=14); m = c.m; hi = c.hi; tx = c.tx
    R = [(0, .0, .86), (0, .5, .96), (0, 1.0, 1.0), (1, .34, 1.0), (1, .66, .985), (1, .88, .94), (1, 1.0, .87)]
    b = Body(c, side=(-.46, 1.22), door=(.10, .62), cowl=.04, back=.82, spacing=.21, arch=[], hub=.52, rows=R, bumperRow=0, bumperRowR=0, cowlStrip=0, roundF=7, roundR=2.3, bowF=.02, cowlBow=.10, backBow=-.02, shut=.93, crownP=2.4, smooth=50, trunkTo=1,
             nose=[(-.52, .36), (-.53, .44), (-.53, .52), (-.53, .64), (-.53, .78), (-.52, .87), (-.50, .92)], tail=[(1.50, .42), (1.60, .45), (1.66, .50), (1.67, .57), (1.64, .64), (1.57, .70), (1.45, .75)],
             W=[(-.46, .40), (.05, .50), (.55, .535), (.88, .49), (1.22, .42)], bot=[(-.5, .34), (.8, .34), (1.3, .38)], belt=[(-.46, .905), (.05, .965), (.55, .95), (.90, .92), (1.22, .82)], deck=[(-.5, .935), (.04, 1.03), (.82, 1.01), (1.22, .90), (1.45, .75)])
    W2 = is_paint(b)
    # flames: three licks from the firewall, hot edge inside
    if hi:
        for y, L, w in ((.50, .62, .13), (.66, 1.20, .17), (.82, .78, .12)): b.swoosh('side', [(-.53, y, w), (-.53+L*.45, y+.02, w*.75), (-.53+L, y+.05, .012)], PAINT2S, W2)
        b.cut('top', [(.02, -.6), (.15, -.6), (.15, -.40), (.085, -.12)], PAINT2S, where=W2); b.cut('top', [(.20, -.6), (.36, -.6), (.36, -.44), (.29, -.20)], PAINT2S, where=W2)
        for i in range(3): b.cut('top', [(.05, .98+i*.12), (.24, .98+i*.12), (.24, 1.03+i*.12), (.05, 1.03+i*.12)], INK, off=-.02, wall=INK, where=lambda f: f[b.Lp] == b.pT)
        # cockpit: red tuck-and-roll all round
        RED = Style('#b8242c', MATTE, .35); yf = .40; w = lambda z: b.W(z)*.90
        c.quad([(-.44, yf, -.44), (.44, yf, -.44), (.44, yf, .84), (-.44, yf, .84)], INSIDE, (0, 1, 0))
        for s in c.both():
            for z0, z1 in ((-.44, .10), (.62, .84)): c.quad([(w(z0), yf, z0), (w(z1), yf, z1), (w(z1), b.belt(z1)-.03, z1), (w(z0), b.belt(z0)-.03, z0)], RED, (-1, 0, 0))
            m.box(.40, .13, .46, RED, x=.215, y=yf+.02, z=.34, taper=(.96, .92), skip=('-y',))
            for k in range(3): m.box(.125, .50, .10, RED, x=.08+k*.135, y=yf+.14, z=.63, rx=.16, taper=(.9, .7), skip=('-y', '+z'))
        c.quad([(-.44, yf, .80), (.44, yf, .80), (.42, .96, .84), (-.42, .96, .84)], INSIDE, (0, 0, -1)); c.quad([(-.40, yf, -.44), (.40, yf, -.44), (.40, .88, -.44), (-.40, .88, -.44)], INSIDE, (0, 0, 1)); c.quad([(-.38, .36, -.50), (.38, .36, -.50), (.38, .86, -.50), (-.38, .86, -.50)], INK, (0, 0, -1))
        m.box(.84, .10, .10, CHROME, y=.84, z=-.02, taper=(.96, .6)); [c.lens((x, .905, .04), (0, .2, 1), .042, Style('#ffd9a0', GLOW, .5, .30), 7, ring=None) for x in (-.33, -.20, -.07)]
        wheel_ring(c, -.215, .86, .10, r=.15, rx=.5, hub='#ffc22e'); driver(c, -.215, yf+.12, .36, s=.90, suit='#fff0dc', helmet='#e02a1e', stripe='#ffc22e', wheel=(0, .36, -.30), fine=True)
        c.rod([(.0, yf, .10), (.0, .74, .02)], .014, CHROME, 5); m.ball(.045, INK, y=.77, z=.015, seg=7, rings=5); m.ball(.024, CREAM, y=.785, z=.045, ico=1)
        # under the turtle deck: chrome tank and battery
        c.quad([(-.38, .44, .86), (.38, .44, .86), (.34, .44, 1.50), (-.34, .44, 1.50)], DARK, (0, 1, 0)); m.cyl(.15, .56, CHROME, y=.62, z=1.12, axis='x', seg=10); m.box(.20, .15, .15, Style('#2f6bff', MATTE, .5), y=.45, z=1.36)
        for s in c.both(): c.quad([(.40, .44, .86), (.36, .44, 1.45), (.36, .74, 1.45), (.40, .88, .86)], DARK, (-1, 0, 0))
    else: c.quad([(-.42, .93, .02), (.42, .93, .02), (.42, .93, .82), (-.42, .93, .82)], INK, (0, 1, 0)); m.ball(.15, REDP, x=-.2, y=1.22, z=.36, seg=6, rings=4)
    b.finish(); m.part = 0
    c.piv.update(hood=[0, 1.03, .04], trunk=[0, 1.01, .82], lights=[0, .8, -1.5])
    # flat black belly pan, so a glow under the car has a clean ceiling
    for z0, z1, w0, w1 in ((-1.46, -.50, .26, .34), (-.50, .60, .36, .46), (.60, 1.50, .46, .34)): c.quad([(-w0, .335, z0), (w0, .335, z0), (w1, .335, z1), (-w1, .335, z1)], BLACK, (0, -1, 0))
    # frame rails, axles, springs
    FR = tint(PAINT2S) if hi else PAINT2S
    for s in c.both():
        m.box(.065, .11, 2.05, FR, x=.31, y=.34, z=-.62); c.rod([(.30, .39, .40), (.33, .52, 1.06), (.30, .52, 1.58)], .04, FR, 4)
        c.rod([(0, .30, -1.35), (.46, .30, -1.35), (.58, .36, -1.35), (.64, .36, -1.35)], .034, CHROME, 6)      # dropped front axle
        c.rod([(.52, .335, -1.34), (.32, .44, -.42)], .020, CHROME, 4); c.rod([(0, .44, 1.30), (.58, .44, 1.30)], .055, IRON, 6); c.rod([(.44, .40, 1.28), (.34, .40, .30)], .022, CHROME, 4)
        if hi: c.rod([(.52, .30, -1.36), (.32, .40, -.42)], .016, CHROME, 4); c.rod([(0, .47, -1.35), (.28, .44, -1.35), (.50, .36, -1.35)], .026, INK, 4); coil(c, (.43, .46, 1.40), (.32, .84, 1.36), .055, REDP, n=3)
    if hi: m.ball(.15, CHROME, y=.44, z=1.30, seg=8, rings=5, sx=.9); c.rod([(0, .42, -.40), (0, .42, 1.2)], .035, IRON, 5); c.rod([(-.60, .33, -1.24), (.60, .33, -1.24)], .013, CHROME, 4)
    # grille shell: a tall painted tombstone with chrome teeth, radiator behind
    zg = -1.47; sh = [(-.20, .36), (.20, .36), (.255, .50), (.265, .80), (.20, .97), (.09, 1.03), (-.09, 1.03), (-.20, .97), (-.265, .80), (-.255, .50)]
    m.extrude(sh, .16, PAINTS, 'z', z=zg, bevel=.018 if hi else 0)
    c.quad([(x*.84, .69+(y-.69)*.86, zg-.0805) for x, y in sh], INK, (0, 0, -1))
    if hi:
        for i in range(-3, 4): x = i*.052; c.block(x, .69, zg-.080, .022, (.54 if abs(i) < 3 else .42), .022, CHROME, (0, 0, -1), .9)
        c.block(0, 1.0, zg-.08, .11, .05, .02, GOLD, (0, 0, -1)); m.box(.40, .44, .05, IRON, y=.46, z=zg+.12); m.cyl(.03, .05, CHROME, y=1.03, z=zg, seg=6)
    # engine: open to the sky
    ez = -.92
    m.box(.30, .30, .62, IRON, y=.40, z=ez, taper=(.8, 1), skip=('-y',))
    for s in c.both():
        m.box(.15, .15, .60, PAINT2S, x=.155, y=.62, z=ez, rz=-.72); m.box(.125, .055, .56, CHROME, x=.232, y=.735, z=ez, rz=-.72, taper=(.7, .94)) if hi else None
        for i in range(4 if hi else 2):      # zoomie headers, swept up and back
            z = ez-.22+i*(.147 if hi else .40); c.rod([(.23, .60, z), (.34, .57, z+.02), (.43, .62, z+.10), (.52, .80, z+.24)], .027 if hi else .04, CHROME, 6)
            if hi: c.m.push(Matrix.Translation((.5215, .803, z+.2425)) @ V((1, 0, 0)).rotation_difference(V((.09, .18, .14)).normalized()).to_matrix().to_4x4()); c.disc(.004, .021, 6, BLACK); c.m.pop()
    c.meta['exhaust'] = [[x, .82, round(ez+.1+d, 2)] for d in (0, .29) for x in (-.54, .54)]
    if hi:
        for x, y, r in ((0, .52, .085), (.11, .70, .05), (-.11, .68, .06)): m.cyl(r, .035, CHROME, x=x, y=y, z=ez-.34, axis='z', seg=9)
        c.rod([(.08, .50, ez-.35), (.155, .71, ez-.35), (-.02, .74, ez-.35), (-.165, .70, ez-.35), (-.085, .50, ez-.35)], .011, INK, 3)
        for a in range(4): m.push(Matrix.Translation((0, .62, ez-.40)) @ Matrix.Rotation(a*math.pi/2+.3, 4, 'Z')); c.quad([(-.03, .02, .012), (.03, .02, -.012), (.045, .17, -.02), (-.035, .17, .02)], GOLD, (0, 0, -1)); m.pop()
        m.cyl(.045, .15, REDP, y=.72, z=ez+.29, seg=7); m.cyl(.06, .05, INK, y=.86, z=ez+.29, seg=7); c.rod([(.14, .94, -1.42), (.18, .80, -1.10), (.10, .74, ez-.18)], .028, INK, 5)
        for s in c.both(): c.rod([(.24, .93, -1.40), (.36, .90, -.46)], .014, CHROME, 4)
    # extra = intake with eight stacks
    m = c.part('extra', (0, .74, ez)); m.box(.20, .10, .56, CHROME, y=.70, z=ez, taper=(.72, .96))
    for s in c.both():
        for i in range(4 if hi else 2):
            z = ez-.205+i*(.137 if hi else .41); k = 8 if hi else 5; m.push(Matrix.Translation((.052, .79, z)) @ Matrix.Rotation(-.16, 4, 'Z'))
            turned(c, 0, 0, 0, [(0, .034), (.20, .036), (.27, .062), (.262, .052), (.18, .030)] if hi else [(0, .045), (.27, .07)], k, [CHROME, CHROME, CHROME, INK] if hi else CHROME)
            m.push(Matrix.Rotation(math.pi/2, 4, 'Z')); c.disc(.18 if hi else .27, .030 if hi else .07, k, BLACK if hi else INK); m.pop(); m.pop()
    # lamps on a bar, chrome buckets
    c.part('lights')
    for s in c.both():
        c.rod([(.24, .74, zg+.02), (.44, .74, zg-.01)], .016, CHROME, 4); c.lens((.46, .80, zg-.10), (.05, 0, -1), .105, HEADL, 11, depth=.16, free=True)
        c.rod([(.30, .56, 1.60), (.36, .64, 1.74)], .012, CHROME, 4); c.lens((.36, .66, 1.80), (.05, .05, 1), .058, TAILL, 9, depth=.07, free=True)
    c.meta.update(lamps=[[-.46, .80, zg-.15], [.46, .80, zg-.15]], tails=[[-.36, .66, 1.83], [.36, .66, 1.83]])
    # bumpers: nerf bar with a spun tank in front, chrome hoop behind
    c.part('bumperF', (-.40, .50, -1.60))
    for s in c.both(): c.rod([(0, .60, -1.98), (.30, .60, -1.96), (.40, .52, -1.88), (.34, .44, -1.72), (.30, .42, -1.44)], .024, CHROME, 6); c.rod([(0, .44, -1.98), (.30, .44, -1.96), (.40, .52, -1.88)], .020, CHROME, 5) if hi else None
    m.cyl(.10, .46, PAINT2S, y=.52, z=-1.74, axis='x', seg=11 if hi else 7, bevel=.03 if hi else 0)
    c.part('bumperR', (-.42, .50, 1.62))
    for s in c.both(): c.rod([(0, .66, 1.96), (.30, .66, 1.93), (.40, .56, 1.84), (.30, .50, 1.56)], .024, CHROME, 6); c.rod([(0, .48, 1.94), (.30, .48, 1.91), (.40, .56, 1.84)], .020, CHROME, 5) if hi else None
    if hi: plate(c, 1.965, .50, 1, w=.30, h=.09)
    # parachute pack (spoiler) and the push bar it sits on
    m = c.part('spoiler', (0, .72, 1.56)); c.rod([(-.17, .72, 1.52), (-.17, .98, 1.66), (.17, .98, 1.66), (.17, .72, 1.52)], .02, CHROME, 5); m.box(.30, .20, .17, PAINT2S, y=.80, z=1.74, bevel=.03 if hi else 0)
    if hi:
        for s in c.both(): m.box(.03, .205, .176, INK, x=.085, y=.7975, z=1.741)
        c.rod([(0, .90, 1.82), (.0, .80, 1.90), (.05, .74, 1.88)], .012, REDP, 4)
    # split windscreen, wind wings and a little deflector behind the heads
    fr = CHROME; bx = [(0, 1.035, -.07), (.40, .985, .055)]; tp = [(0, 1.29, .05), (.37, 1.25, .165)]
    m.part = 0
    for s in c.both(): c.rod([bx[0], tp[0], tp[1], bx[1]], .013, fr, 4)
    c.part('glassF')
    for s in c.both(): q = [bx[0], bx[1], tp[1], tp[0]]; c.quad(q, GLASS_S, (0, .3, -1)); c.quad([(x, y, z+.006) for x, y, z in q], GLASS_S, (0, -.3, 1))
    for s in c.both('glass'): q = [(.415, .985, .07), (.455, .975, .30), (.42, 1.14, .30), (.385, 1.22, .165)]; c.quad(q, GLASS_S, (1, 0, 0)); c.quad([(x-.006, y, z) for x, y, z in q], GLASS_S, (-1, 0, 0))
    m.part = 0; c.rod([(-.36, .92, .86), (-.33, 1.22, .84), (-.22, 1.35, .84), (.22, 1.35, .84), (.33, 1.22, .84), (.36, .92, .86)], .024, fr, 6)
    c.part('glassR'); q = [(-.31, 1.05, .84), (.31, 1.05, .84), (.21, 1.31, .84), (-.21, 1.31, .84)]; c.quad(q, GLASS_S, (0, 0, 1)); c.quad([(x, y, z-.006) for x, y, z in q], GLASS_S, (0, 0, -1))
    for s in c.both('mirror', (.44, .98, .05)): c.rod([(.44, .97, .06), (.60, 1.10, .05)], .010, CHROME, 4); c.m.push(Matrix.Translation((.62, 1.12, .06)) @ Matrix.Rotation(-math.pi/2, 4, 'Y')); c.lathe([(-.05, .02), (0, .062)], 9 if hi else 6, CHROME); c.disc(.002, .058, 9 if hi else 6, Style('#9fd8ff', METAL, 1)); c.m.pop()
    if hi:
        for s in c.both('door'): p, n = b0_side(b, .52, .80); c.block(p.x-.004, p.y, .52, .10, .025, .024, CHROME, (1, 0, 0))
    wheels(c, 'eight', rim='#e9e6f2', deep=.12, caliper='#e02a1e', size=.68, wall='#fff0dc', nut='#e02a1e', styleR='five')
    return c.done()
def b0_side(b, z, y):
    """at_side once the skin is finished: the tree is still there."""
    return b.at_side(z, y)

# ================================================================== FARE ENOUGH
def meter(lo=False):
    """A taxi that has had enough: push bar, one door from a scrapyard, chequers, a sign with attitude and somebody's suitcase."""
    c = Car('meter', lo, r=.37, ww=.26, ww2=.29, track=1.58, zF=-1.36, zR=1.36); m = c.m; hi = c.hi
    b = Body(c, side=(-1.90, 1.93), door=(-.85, .12), cowl=-.78, back=1.30, spacing=.30, archSeg=8, roundF=4.4, roundR=5.0, bowF=.05, bowR=.02, oddDoor=('doorL', Style('#8a4a38', MATTE, .45)),
             nose=[(-2.20, .23), (-2.27, .30), (-2.31, .40), (-2.31, .505), (-2.28, .57), (-2.30, .72), (-2.24, .805)], tail=[(2.16, .29), (2.26, .35), (2.31, .43), (2.32, .555), (2.30, .64), (2.31, .82), (2.27, .915)],
             W=[(-1.90, .825), (-1.36, .855), (0, .86), (1.36, .86), (1.93, .83)], bot=[(-1.9, .23), (0, .215), (1.4, .225), (2, .27)], belt=[(-1.90, .84), (-1.36, .875), (0, .91), (1.36, .93), (1.93, .92)],
             deck=[(-2.24, .805), (-1.7, .90), (-.78, .975), (1.30, 1.005), (2.27, .93)], roof=[(-.1, 1.42), (.3, 1.445), (.85, 1.42)], roofW=[(-.1, .625), (.85, .605)], roofZ=(-.10, .84), roofDrop=.06, headerBow=.06, flareF=(.045, .22), flareR=(.055, .24))
    W2 = is_paint(b)
    b.window('front', [(0, 1.005), (.645, .965), (.535, 1.355), (0, 1.385)], 'glassF', where=lambda f: zc_(f) < .2, face=.2); b.window('rear', [(0, 1.04), (.625, 1.0), (.515, 1.345), (0, 1.375)], 'glassR', where=lambda f: zc_(f) > .5, face=.1)
    b.window('side', [(-.58, .97), (.06, .975), (.06, 1.345), (-.13, 1.345)], 'glassRt'); b.window('side', [(.19, .98), (.98, 1.0), (.77, 1.33), (.19, 1.345)], 'glassRt')
    b.cut('front', [(0, .575), (.785, .575), (.80, .735), (0, .745)], INK, part='lights', off=-.04, wall=PAINT_D, under=.05, face=.1, lo=True); b.cut('rear', [(0, .61), (.79, .61), (.80, .815), (0, .825)], INK, part='lights', off=-.03, wall=PAINT_D, under=.05, face=.1, lo=True)
    if hi:
        b.cut('front', [(0, .29), (.50, .29), (.55, .43), (0, .44)], part='bumperF', hole=True, depth=.06, wall=BLACK); b.cut('rear', [(0, .28), (.55, .28), (.50, .40), (0, .40)], INK, part='bumperR', off=-.05, wall=BLACK, face=.05)
        b.cut('side', [(.86, .30), (.875, .30), (.875, .90), (.86, .90)], INK, where=lambda f: f[b.Lp] == 0); b.cut('side', [(-2.4, .515), (2.4, .515), (2.4, .545), (-2.4, .545)], INK)
    guts(c, b); crash_frame(c, b); bay_kit(c, b, col='#ffc22e', bar='#e9e6f2'); cabin(c, b, col='#4a5a8a', col2='#e02a1e', cage='#ffc22e', helmet='#15111f', stripe='#ffc22e', suit='#e9e6f2', back=1.05, seatz=-.18); headliner(c, b)
    c.piv.update(bumperF=[-.86, .38, -1.90], bumperR=[-.86, .42, 1.93], hood=[0, .97, b.cowl-.07], trunk=[0, 1.0, 1.30], lights=[0, .66, -2.27])
    m.part = 0
    if hi:      # rear bench and the machine that counts
        m.box(1.30, .16, .44, Style('#4a5a8a', MATTE, .25), y=.33, z=.78, skip=('-y',)); m.box(1.30, .46, .12, Style('#4a5a8a', MATTE, .25), y=.48, z=1.02, rx=.16, skip=('-y', '+z')); m.box(.16, .10, .08, INK, x=.02, y=.97, z=-.56); c.block(.02, 1.03, -.52, .13, .05, .01, Style('#ff3a1e', GLOW, .4, .5), (0, 0, 1))
        # chequers in the second paint. The scrapyard door never had any.
        for r_ in range(2):
            for i in range(11):
                z = -.835+(i*2+r_)*.0855; y = .625+r_*.0855
                if z > .86: continue
                door = z < .10; q = [b.at_side(a, d)[0]+V((.007, 0, 0)) for a, d in ((z, y), (z+.0855, y), (z+.0855, y+.0855), (z, y+.0855))]
                for s in c.both('door' if door else None):
                    if door and s < 0: continue
                    m.part = m.part if door else 0; c.quad(q, PAINT2S, (1, 0, 0))
        for i in range(9): x = -.40+i*.0995-.02; y = .845+(i % 2)*.035; p, n = b.at_rear(x, y+.015); c.m.part = 0; c.quad([(x-.05, y-.002, p.z+.004), (x+.05, y-.002, p.z+.004), (x+.05, y+.033, p.z-.0), (x-.05, y+.033, p.z-.0)], PAINT2S, (0, .1, 1))
    c.part('lights')
    for s in c.both():
        for y in ((.705, .612) if hi else (.66,)): p, n = b.at_front(.63, y); c.block(.635, y, p.z+.012, .205, .078 if hi else .13, .04, HEADL, (.10, 0, -1), .9)
        if hi: p, n = b.at_front(.47, .66); c.block(.475, .66, p.z+.012, .07, .15, .03, AMBER, (.04, 0, -1))
        for x, st in ((.66, TAILL), (.50, TAILL), (.34, AMBER)): p, n = b.at_rear(x, .715); c.block(x, .715, p.z-.026, .14, .13, .04, st, (.08, 0, 1)) if hi or st is TAILL else None
    c.meta.update(lamps=[[-.63, .66, -2.32], [.63, .66, -2.32]], tails=[[-.58, .715, 2.34], [.58, .715, 2.34]])
    m.part = 0
    if hi:
        for i in range(7): x = -.33+i*.11; p, n = b.at_front(x, .66); c.block(x, .66, p.z+.03, .018, .125, .02, CHROME, (0, 0, -1), .9)
        p, n = b.at_front(0, .66); c.block(0, .66, p.z+.026, .78, .018, .03, CHROME, (0, 0, -1), .9)
    # push bar: this cab does not queue
    m = c.part('bumperF'); B = Style('#2a2633', MATTE, .7); r = .036
    for s in c.both():
        c.rod([(0, .90, -2.44), (.36, .90, -2.43), (.50, .80, -2.42), (.52, .40, -2.42), (.44, .30, -2.36), (.40, .30, -2.22)], r, B, 6); c.rod([(.51, .62, -2.42), (.74, .60, -2.36), (.86, .56, -2.18)], r*.85, B, 6)
        m.box(.085, .52, .07, INK, x=.24, y=.34, z=-2.45, taper=(.9, .8)); c.lens((.36, .985, -2.45), (0, 0, -1), .075, XENON, 9, ring=INK, depth=.07, free=True) if hi else None
    c.rod([(-.51, .62, -2.42), (.51, .62, -2.42)], r, B, 6); hazard(c, -.44, .44, .34, .44, -2.405, 7 if hi else 3, -1, st=(PAINT2S, PAINTS))
    if hi: c.part('bumperR'); m.box(1.36, .07, .06, Style('#2a2633', MATTE, .6), y=.44, z=2.325); plate(c, 2.366, .46, 1); c.part('shell')
    if hi: splitter(c, b, out=.05)
    skirt(c, b, st=PLASTIC, out=.04, fin=False); mirrors(c, b, -.52, w=.16, h=.11, arm=.08); exhaust(c, .50, .30, 2.30, .05); wing(c, 2.02, 1.10, 1.44, chord=.24, st=PAINTS, plate=PAINT2S, stay=.17, foot=(2.10, .925), plates=(.22, .12), seg=2)
    if hi:
        c.part('shell')
        for s in c.both(): p, n = b.at_side(.76, .82); c.block(p.x-.004, .845, .74, .15, .03, .022, CHROME, (1, 0, 0))
        for s in c.both('door'): p, n = b.at_side(-.02, .82); c.block(p.x-.004, .845, -.04, .15, .03, .022, CHROME, (1, 0, 0))
        m.part = PI['doorL']; q = b.at_side(-.36, .46)[0]; [c.quad([(-q.x-.008, .42+a, -.60+d), (-q.x-.008, .42+a, -.60+d+.24), (-q.x-.008, .46+a, -.60+d+.24), (-q.x-.008, .46+a, -.60+d)], CREAM, (-1, 0, 0)) for a, d in ((0, 0), (.07, .05))]      # tape
    # the sign, knocked sideways, and the last passenger's luggage
    m = c.part('extra', (0, 1.44, .22)); SG = Style('#ffd23a', GLOW, .3, .34); m.box(.96, .035, .30, INK, y=1.455, z=.10); m.at(0, 1.49, .04, rz=.055)
    m.box(.86, .20, .20, SG, taper=(.90, .62)); m.box(.88, .03, .22, INK, y=-.005)
    if hi:
        for f, z0, z1 in ((-1, -.108, -.066), (1, .108, .066)):
            zz = lambda y: lerp(z0, z1, y/.2); [c.quad([(x-.055+k*.036, y0, zz(y0)), (x-.013+k*.036, y0, zz(y0)), (x+.029-k*.036, y1, zz(y1)), (x-.013-k*.036, y1, zz(y1))], INK, (0, 0, f)) for x in (-.30, .30) for k, y0, y1 in ((0, .035, .10), (1, .10, .165))]
            c.quad([(.085*math.cos(a*math.pi/5), .10+.072*math.sin(a*math.pi/5), zz(.10+.072*math.sin(a*math.pi/5))*1.02) for a in range(10)], CREAM, (0, 0, f)); c.quad([(-.012, .09, zz(.09)*1.06), (.012, .09, zz(.09)*1.06), (.050, .145, zz(.145)*1.07)], REDP, (0, 0, f))      # a needle deep in the red
    m.pop()
    for s in c.both(): c.rod([(.44, 1.47, .20), (.44, 1.58, .22), (.44, 1.58, .66), (.44, 1.46, .68)], .014, CHROME, 4)
    m.at(.02, 1.49, .46, ry=.12); m.box(.60, .19, .36, Style('#6a4a8a', MATTE, .4), bevel=.02 if hi else 0)
    if hi: [m.box(.045, .20, .37, Style('#e8c890', MATTE, .3), x=x, y=-.004) for x in (-.18, .18)]; m.box(.16, .03, .03, INK, y=.07, z=-.19)
    m.pop(); b.finish(); wheels(c, 'steel', rim='#a29fb0', lip='#e9e6f2', deep=.16, caliper='#e02a1e', size=.70, nut='#ffc22e')
    return c.done()

# ================================================================== FINAL NOTICE
def towtruck(lo=False):
    """Repo tow truck: long nose, short cab, a boom with hook and winch, wheel lift behind, light bar on top."""
    c = Car('towtruck', lo, r=.46, ww=.31, ww2=.38, track=1.76, zF=-1.80, zR=1.55, seg=18); m = c.m; hi = c.hi
    R = [(0, .0, .95), (0, .5, .985), (0, 1.0, .99), (1, .35, .98), (1, .62, 1.0), (1, .87, .99), (1, 1.0, .95)]
    b = Body(c, side=(-2.42, 2.52), door=(-1.19, -.10), cowl=-1.12, back=.16, spacing=.36, archSeg=6, noLip=True, archGap=.07, archUp=.03, roundF=4.0, roundR=9, bowF=.06, rows=R, bumperRow=3, bumperRowR=2, bed=True, trunk=False,
             nose=[(-2.62, .47), (-2.69, .55), (-2.73, .68), (-2.72, .84), (-2.70, .93), (-2.71, 1.10), (-2.61, 1.21)], tail=[(2.70, .52), (2.73, .58), (2.74, .68), (2.74, .82), (2.74, .96), (2.74, 1.12), (2.72, 1.20)],
             W=[(-2.42, .90), (-1.8, .935), (0, .935), (.3, .96), (2.52, .96)], bot=[(-2.4, .46), (0, .43), (2.5, .50)], belt=[(-2.42, 1.225), (-1.8, 1.27), (-1.1, 1.275), (.16, 1.275), (2.52, 1.22)], deck=[(-2.61, 1.21), (-2.2, 1.34), (-1.12, 1.41), (.16, 1.34), (2.7, 1.21)],
             roof=[(-.7, 1.99), (-.3, 2.02), (.1, 2.0)], roofW=[(-.7, .70), (.1, .69)], roofZ=(-.66, .02), roofDrop=.07, bulge=.015, cowlBow=.10, backBow=.01, headerBowR=.01, shut=.86, flareF=(.03, .16), flareR=(.03, .16), crownP=3.0, xcols={1: .26}, xcolsLo={1: .26}, stripe=(0, 1), stripeLo=(0, 1), hs=[0, .34, .72, 1.0])
    W2 = is_paint(b)
    b.window('front', [(0, 1.45), (.70, 1.385), (.61, 1.925), (0, 1.95)], 'glassF', where=lambda f: zc_(f) < -.45, face=.2); b.window('rear', [(0, 1.44), (.62, 1.42), (.56, 1.90), (0, 1.92)], 'glassR', where=lambda f: zc_(f) > -.05 and yc_(f) > 1.32, face=.1); b.window('side', [(-.90, 1.36), (-.15, 1.36), (-.15, 1.915), (-.58, 1.915)], 'glassRt')
    b.cut('front', [(0, .93), (.84, .93), (.86, 1.14), (0, 1.16)], INK, part='lights', off=-.05, wall=PAINT_D, under=.05, face=.1, lo=True); b.cut('rear', [(.70, .72), (.90, .72), (.90, 1.10), (.70, 1.10)], INK, part='lights', off=-.02, wall=PAINT_D, under=.04, face=.05, lo=True)
    b.cut('rear', [(0, .72), (.62, .72), (.62, 1.12), (0, 1.12)], part='trunk', gap=.010, rim=.04, back=INSIDE, face=.1)
    if hi:
        for z0, z1, z2 in ((.24, .92, .92), (2.14, 2.50, 2.50)): b.cut('side', [(z0, .60), (z1, .60), (z2, 1.12), (z0, 1.12)], off=-.014, wall=INK, where=lambda f: f[b.Lp] == 0)      # tool lockers
        for a in (-.10, .16, .42): b.cut('side', [(-1.02+a, .54), (-.90+a, .54), (-.58+a, 1.24), (-.70+a, 1.24)], PAINT2S, where=lambda f: W2(f) and f[b.Lp] == b.pD)
        b.cut('side', [(.98, 1.13), (2.4, 1.13), (2.4, 1.20), (.98, 1.20)], PAINT2S, where=W2)
    guts(c, b); crash_frame(c, b, core=False); bay_kit(c, b, col='#e02a1e', bar='#ffc22e', h=.38); cabin(c, b, col='#2c2838', col2='#ffc22e', cage=None, helmet='#e9e6f2', stripe='#e02a1e', suit='#ff8a1e', dx=.38, seatz=-.46, back=.02); headliner(c, b)
    c.piv.update(bumperF=[-.94, .66, -2.42], bumperR=[-.92, .56, 2.52], hood=[0, 1.42, b.cowl-.07], trunk=[0, 1.12, 2.73], lights=[0, 1.04, -2.70]); m.part = 0
    # deck
    w, y, z0, z1 = .80, 1.07, .22, 2.68; PL = Style('#7d7a8c', METAL, .55)
    if hi:
        c.skin(lambda u, v: V((lerp(-w, w, u), y, lerp(z0, z1, v))), 2, 5, PL, (0, 1, 0)); c.quad([(-w, y, z0), (w, y, z0), (w, 1.29, z0), (-w, 1.29, z0)], PLASTIC, (0, 0, 1))
        for s in c.both():
            c.skin(lambda u, v: V((lerp(w, .815, v), lerp(y, 1.225, v), lerp(z0, z1, u))), 4, 1, PLASTIC, (-1, 0, 0)); c.rod([(.86, 1.27, .26), (.86, 1.36, .30), (.86, 1.36, .98), (.86, 1.25, 1.02)], .018, CHROME, 4)
            for i in range(7): c.quad([(x_*.74, y+.006, .60+i*.28+d) for x_, d in ((.62, 0), (.95, .06), (.95, .10), (.62, .04))], IRON, (0, 1, 0))
        m.box(.42, .24, .30, PAINT2S, x=-.52, y=y, z=.46, taper=(.94, .9)); m.at(.56, y+.02, .44); turned(c, 0, 0, 0, [(0, .14), (.05, .24), (.13, .24), (.18, .14)], 9, TYRE2); m.pop(); c.rod([(.30, y+.03, 1.0), (.62, y+.03, 1.3), (.42, y+.03, 1.7), (.66, y+.03, 2.0), (.50, y+.03, 2.3)], .022, GOLD, 4)      # chain
    else: c.quad([(-w, 1.16, z0), (w, 1.16, z0), (w, 1.16, z1), (-w, 1.16, z1)], PL, (0, 1, 0))
    # mast, winch, hydraulic ram
    for s in c.both(): c.rod([(.34, y, .52), (.20, 1.52, .80)], .042, IRON, 5); c.rod([(.34, y, 1.30), (.20, 1.52, .80)], .036, IRON, 5) if hi else None
    m.cyl(.13, .40, STEEL, y=1.36, z=.62, axis='x', seg=9 if hi else 6)
    if hi: [m.cyl(.17, .03, PAINT2S, x=x, y=1.36, z=.62, axis='x', seg=9) for x in (-.21, .21)]; m.cyl(.09, .30, GOLD, y=1.36, z=.62, axis='x', seg=8, r2=.09); m.box(.16, .15, .22, REDP, x=.34, y=1.28, z=.62)
    # extra = the crane arm with cable and hook
    m = c.part('extra', (0, 1.50, .80)); A0 = V((.17, 1.54, .74)); A1 = V((.085, 2.40, 2.50)); at = lambda t, x=None, d=0: V((lerp(A0.x, A1.x, t) if x is None else x, lerp(A0.y, A1.y, t)+d, lerp(A0.z, A1.z, t)))
    dr = (A1-A0).normalized(); up = V((0, dr.z, -dr.y)).normalized()
    for s in c.both(): c.sweep([A0, at(.5), A1], [(1, 0, 0)]*3, [(-.028, -.055), (.028, -.055), (.028, .055), (-.028, .055)], PAINT2S, ups=[up]*3)
    if hi:
        for i in range(6): a, d = at(.06+i*.15), at(.06+(i+1)*.15); c.rod([(-a.x, a.y, a.z), (d.x, d.y, d.z)], .016, IRON, 4)
        for i in range(5):      # hazard blocks on the flanks
            for s in c.both(): a, d = at(.12+i*.16), at(.19+i*.16); e = V((.0285, 0, 0)); o = up*.05; c.quad([a+e-o, d+e-o, d+e*1.02+o+dr*.05, a+e*1.02+o+dr*.05], INK, (1, 0, 0))
        c.rod([(0, 1.40, 1.36), (0, 1.62, 1.44)], .055, INK, 6, True); c.rod([(0, 1.60, 1.43), (0, 1.90, 1.56)], .030, CHROME, 6)
    m.cyl(.115, .11, CHROME, y=A1.y+.02, z=A1.z+.03, axis='x', seg=10 if hi else 6); c.rod([(0, 1.52, .66), (0, A1.y+.13, A1.z), (0, A1.y+.06, A1.z+.13), (0, 1.86, A1.z+.145)], .012, INK, 3)
    hz = A1.z+.145; m.cyl(.052, .16, PAINT2S, y=1.70, z=hz, seg=8 if hi else 5); hk = [(0, 1.70, hz), (0, 1.60, hz), (.09, 1.51, hz), (.07, 1.39, hz), (-.03, 1.36, hz), (-.10, 1.43, hz), (-.095, 1.50, hz)]; c.rod(hk if hi else hk[:5], .028, GOLD, 6 if hi else 3, True)
    if hi: c.rod([(-.095, 1.50, hz), (-.05, 1.545, hz), (.04, 1.555, hz)], .010, REDP, 3)
    # spoiler = light bar
    m = c.part('spoiler', (0, 2.03, -.32)); m.box(1.30, .055, .26, INK, y=2.04, z=-.32)
    for s in c.both():
        for x, st in ((.52, AMBERG), (.30, Style('#ff3a1e', GLOW, .5, .5))): m.box(.20, .10, .20, st, x=x, y=2.095, z=-.32, taper=(.88, .7), skip=('-y',))
    m.box(.34, .085, .18, CHROME, y=2.095, z=-.32, taper=(.9, .8), skip=('-y',))
    if hi: [c.lens((x, 2.14, -.42), (0, 0, -1), .034, XENON, 7, ring=None) for x in (-.09, .09)]
    # nose: slats, lamps, a push bumper with rubber teeth
    c.part('lights')
    for s in c.both():
        p, n = b.at_front(.67, 1.04); c.block(.68, 1.04, p.z+.02, .26, .17, .03, CHROME, (.04, 0, -1)); c.lens((.68, 1.04, p.z+.0), (.04, 0, -1), .080, HEADL, 9, ring=INK, depth=.02)
        p, n = b.at_rear(.80, .92)
        for y1, st in ((1.03, TAILL), (.91, TAILL), (.79, AMBER)): c.block(.80, y1, p.z-.02, .15, .10, .035, st, (0, 0, 1)) if hi or st is TAILL else None
    c.meta.update(lamps=[[-.68, 1.04, -2.76], [.68, 1.04, -2.76]], tails=[[-.80, .97, 2.77], [.80, .97, 2.77]])
    if hi:
        m.part = 0
        for i in range(5): p, n = b.at_front(0, .955+i*.04); c.block(0, .965+i*.04, p.z+.03, .88, .018, .03, CHROME, (0, 0, -1), .9)
    m = c.part('bumperF'); hull(c, [(-2.66, .44, .90), (-2.84, .50, .92), (-2.87, .74, .92), (-2.80, .86, .92), (-2.66, .86, .92)], Style('#33303f', MATTE, .6), ch=.05, nx=4, dz=None, inner=False)
    for s in c.both():
        for x in ((.18, .54) if hi else (.36,)): m.box(.13, .34, .07, INK, x=x, y=.48, z=-2.885, taper=(.9, .8))
    if hi: m.cyl(.05, .30, GOLD, y=.90, z=-2.74, axis='x', seg=6)
    for i in (0, 1): overfender(c, b, i, PLASTIC, w=.07, h=.10, t0=-2, t1=182)
    # wheel lift (bumperR): a T bar with two cradles
    m = c.part('bumperR'); m.box(1.78, .13, .11, Style('#33303f', MATTE, .6), y=.54, z=2.77); m.box(.15, .11, .44, PAINT2S, y=.40, z=2.70); m.box(1.24, .09, .10, PAINT2S, y=.40, z=2.90)
    if hi:
        for s in c.both(): c.rod([(.60, .45, 2.92), (.60, .60, 2.95)], .03, IRON, 4, True)
        hazard(c, -.86, .86, .55, .66, 2.827, 8, 1); plate(c, 2.83, .555, 1, w=.30, h=.09)
        m.part = 0
        for s in c.both(): c.quad([(.70, .26, 2.12), (1.05, .26, 2.12), (1.05, .66, 2.12), (.70, .66, 2.12)], INK, (0, 0, 1)); m.box(.20, .05, .92, CARBON, x=.95, y=.43, z=-.66); c.lens((.55, 1.80, .20), (0, -.3, 1), .06, XENON, 7, ring=INK, depth=.06, free=True)
    m.part = 0
    for s in c.both():      # chimney stacks
        c.rod([(.82, .95, .24), (.82, 2.16, .24), (.84, 2.26, .32)], .055, CHROME, 7 if hi else 4); m.cyl(.075, .62, STEEL, x=.82, y=1.36, z=.24, seg=8) if hi else None
    c.meta['exhaust'] = [[-.85, 2.28, .36], [.85, 2.28, .36]]
    if hi:
        for s in c.both('door'): p, n = b.at_side(-.24, 1.14); c.block(p.x-.004, 1.14, -.26, .17, .04, .03, CHROME, (1, 0, 0))
    mirrors(c, b, -.94, w=.15, h=.26, arm=.13, y=1.42, st=PLASTIC); b.finish(); wheels(c, 'truck', rim='#c9c5d6', lip='#ffffff', deep=.14, caliper='#ffc22e', size=.66, nut='#e02a1e')
    return c.done()

# ================================================================== HIGH CHAIR
def highchair(lo=False):
    """Monster truck: a tiny pickup that still has its old wheel arches, sat on a tube frame over four enormous tyres."""
    c = Car('highchair', lo, r=.85, ww=.60, track=1.90, zF=-1.55, zR=1.55, seg=18, segLo=12, tread=9, bareHub=True); m = c.m; hi = c.hi; tx = c.tx
    R = [(0, .0, .95), (0, .5, .985), (0, 1.0, .99), (1, .35, .98), (1, .62, 1.0), (1, .87, .985), (1, 1.0, .94)]
    b = Body(c, side=(-1.50, 1.52), door=(-.62, .22), cowl=-.55, back=.42, spacing=.33, archSeg=6, arch=[(-1.10, 1.83, .32, .035, .14), (1.12, 1.83, .32, .035, .14)], hub=1.83, wellIn=.44, rows=R, roundF=4.2, roundR=7, bowF=.05, bumperRow=3, bumperRowR=2, bed=True, trunk=False,
             nose=[(-1.70, 1.71), (-1.76, 1.77), (-1.79, 1.86), (-1.775, 1.95), (-1.76, 2.00), (-1.775, 2.12), (-1.70, 2.21)], tail=[(1.72, 1.74), (1.75, 1.79), (1.77, 1.86), (1.77, 1.95), (1.77, 2.03), (1.77, 2.15), (1.75, 2.22)],
             W=[(-1.50, .70), (-1.1, .73), (0, .73), (1.52, .72)], bot=[(-1.5, 1.70), (0, 1.69), (1.5, 1.72)], belt=[(-1.50, 2.225), (-1.1, 2.255), (-.5, 2.25), (.4, 2.25), (1.52, 2.24)], deck=[(-1.70, 2.21), (-1.4, 2.30), (-.55, 2.345), (.42, 2.31), (1.7, 2.24)],
             roof=[(-.25, 2.785), (.1, 2.80), (.35, 2.785)], roofW=[(-.25, .525), (.35, .515)], roofZ=(-.20, .32), roofDrop=.05, bulge=.012, cowlBow=.08, backBow=.01, headerBowR=.01, shut=.85, crownP=3.0, xcols={1: .16}, xcolsLo={1: .16}, stripe=(0, 1), stripeLo=(0, 1), hs=[0, .3, 1.0], hr=[0, .3, 1.0])
    W2 = is_paint(b)
    b.window('front', [(0, 2.375), (.53, 2.32), (.455, 2.725), (0, 2.75)], 'glassF', where=lambda f: zc_(f) < 0, face=.2); b.window('rear', [(0, 2.38), (.47, 2.36), (.425, 2.71), (0, 2.73)], 'glassR', where=lambda f: zc_(f) > .28 and yc_(f) > 2.27, face=.1); b.window('side', [(-.36, 2.315), (.17, 2.315), (.16, 2.72), (-.13, 2.72)], 'glassRt')
    b.cut('front', [(0, 1.975), (.63, 1.975), (.65, 2.15), (0, 2.165)], INK, part='lights', off=-.035, wall=PAINT_D, under=.04, face=.1, lo=True); b.cut('rear', [(0, 1.88), (.50, 1.88), (.50, 2.22), (0, 2.22)], part='trunk', gap=.009, rim=.03, back=INSIDE, face=.1); b.cut('rear', [(.56, 1.92), (.68, 1.92), (.68, 2.19), (.56, 2.19)], INK, part='lights', off=-.015, wall=PAINT_D, under=.03, face=.05, lo=True)
    if hi:      # lightning teeth along the flanks
        for z0 in (-.60, -.18, .24): b.cut('side', [(z0, 1.88), (z0+.42, 2.10), (z0+.30, 1.90)], PAINT2S, where=W2)
        b.cut('side', [(1.46, 1.95), (1.75, 2.02), (1.75, 2.16), (1.40, 2.10)], PAINT2S, where=W2)
    guts(c, b); crash_frame(c, b, core=False); bay_kit(c, b, col='#7dff2a', bar='#ffc22e', h=.26, z=-1.12); cabin(c, b, col='#ff2e9a', col2='#7dff2a', cage=None, helmet='#7dff2a', stripe='#ff2e9a', suit='#15111f', dx=.29, seatz=.02, back=.36, passenger=False); headliner(c, b)
    c.piv.update(bumperF=[-.70, 1.84, -1.50], bumperR=[-.70, 1.80, 1.52], hood=[0, 2.35, b.cowl-.07], trunk=[0, 2.22, 1.76], lights=[0, 2.06, -1.76]); m.part = 0
    if hi:      # bed: ribbed tub, a speaker the size of a washing machine
        w, y, z0, z1 = .56, 2.0, .47, 1.72; c.skin(lambda u, v: V((lerp(-w, w, u), y, lerp(z0, z1, v))), 2, 2, PLASTIC, (0, 1, 0)); c.quad([(-w, y, z0), (w, y, z0), (w, 2.27, z0), (-w, 2.27, z0)], PLASTIC, (0, 0, 1))
        for s in c.both(): c.quad([(w, y, z0), (w, y, z1), (.60, 2.25, z1), (.60, 2.25, z0)], PLASTIC, (-1, 0, 0))
        m.box(.70, .42, .34, INK, y=y, z=.70); c.lens((0, 2.21, .875), (0, 0, 1), .16, Style('#4a4458', MATTE, .3), 9, ring=CHROME, depth=.01, bulge=-.2)
    else: c.quad([(-.58, 2.17, .47), (.58, 2.17, .47), (.58, 2.17, 1.72), (-.58, 2.17, 1.72)], INK, (0, 1, 0))
    # tube frame in the second paint
    m.part = 0; TB = PAINT2S; r = .042; sg = 5 if hi else 3
    for s in c.both():
        c.rod([(.44, 1.62, -1.70), (.44, 1.62, 1.70)], r, TB, sg); c.rod([(.34, 1.02, -.78), (.34, 1.02, .78)], r, TB, sg)
        c.rod([(.44, 1.62, -1.55), (.34, 1.02, -.78)], r, TB, sg); c.rod([(.44, 1.62, 1.55), (.34, 1.02, .78)], r, TB, sg)
        if hi:
            c.rod([(.34, 1.02, -.78), (.44, 1.62, 0), (.34, 1.02, .78)], r*.8, TB, 5); c.rod([(.34, 1.02, 0), (.44, 1.62, 0)], r*.8, TB, 5)
        for sz, z in ((-1, c.zF), (1, c.zR)):      # long springs and link bars
            coil(c, (.46, .95, z-sz*.10), (.42, 1.62, z-sz*.44), .085, REDP, seg=6, n=4); c.rod([(.42, .74, z), (.32, 1.0, sz*.30)], .032, CHROME, 5)
            if hi: coil(c, (.50, .95, z+sz*.12), (.40, 1.62, z+sz*.10), .070, GOLD, seg=5, n=3); c.rod([(.30, 1.10, z), (.32, 1.30, sz*.45)], .026, CHROME, 5)
    for z in ((-1.70, -.78, .78, 1.70) if hi else (-1.55, 1.55)): y, x = (1.62, .44) if abs(z) > 1 else (1.02, .34); c.rod([(-x, y, z), (x, y, z)], r, TB, sg)
    if hi: c.rod([(-.34, 1.02, -.78), (.34, 1.02, .78)], r*.7, TB, 4)
    c.quad([(-.34, .985, -.74), (.34, .985, -.74), (.34, .985, .74), (-.34, .985, .74)], BLACK, (0, -1, 0)); c.quad([(-.34, .995, -.74), (.34, .995, -.74), (.34, .995, .74), (-.34, .995, .74)], STEEL, (0, 1, 0))      # skid plate
    m.box(.34, .34, .56, IRON, y=1.03, z=0, taper=(.8, .8))
    for z in (c.zF, c.zR):
        m.cyl(.10, 1.36, IRON, y=.85, z=z, axis='x', seg=8 if hi else 5); m.ball(.25, PAINT2S if hi else IRON, y=.85, z=z, seg=8 if hi else 6, rings=5 if hi else 4, sx=.95); c.rod([(0, .90, z*.82), (0, 1.14, z*.16)], .045, STEEL, 6 if hi else 4)
        if hi: m.cyl(.15, .06, CHROME, y=.85, z=z+(-.23 if z < 0 else .23), axis='z', seg=9); c.rod([(-.62, .74, z-.24*(1 if z < 0 else -1)), (.62, .74, z-.24*(1 if z < 0 else -1))], .024, CHROME, 5)
    # nose and lamps
    c.part('lights')
    for s in c.both():
        p, n = b.at_front(.50, 2.065); c.lens((.505, 2.065, p.z+.02), (.06, 0, -1), .078, HEADL, 9)
        p, n = b.at_rear(.62, 2.05)
        for y, st in ((2.12, TAILL), (2.0, TAILL if lo else AMBER)): c.block(.62, y, p.z-.012, .09, .09, .03, st, (.1, 0, 1))
    c.meta.update(lamps=[[-.505, 2.065, -1.80], [.505, 2.065, -1.80]], tails=[[-.62, 2.07, 1.80], [.62, 2.07, 1.80]]); m.part = 0
    if hi: [c.block(x, 2.065, b.at_front(x, 2.065)[0].z+.03, .035, .13, .03, CHROME, (0, 0, -1), .85) for x in (0,)]
    c.part('bumperF')
    for s in c.both(): c.rod([(0, 1.76, -2.02), (.42, 1.76, -2.0), (.62, 1.80, -1.90), (.66, 1.88, -1.66)], .040, CHROME, sg); c.rod([(.26, 1.76, -2.01), (.26, 2.06, -1.98), (0, 2.06, -1.98)], .032, CHROME, 5) if hi else None
    c.part('bumperR')
    for s in c.both(): c.rod([(0, 1.78, 1.98), (.46, 1.78, 1.96), (.64, 1.82, 1.84), (.66, 1.88, 1.66)], .040, CHROME, sg)
    if hi: plate(c, 2.03, 1.735, 1, w=.30, h=.09)
    # spoiler = sports bar with two flags; extra = roof lamps
    c.part('spoiler', (0, 2.27, .60))
    for s in c.both():
        c.rod([(0, 2.70, .54), (.42, 2.70, .54), (.52, 2.60, .54), (.58, 2.26, .52)], .030, CHROME, 6 if hi else 3); c.rod([(.50, 2.62, .54), (.60, 2.26, 1.20)], .026, CHROME, 5 if hi else 3)
        if hi:
            c.rod([(.60, 2.24, 1.62), (.64, 2.80, 1.74), (.66, 3.06, 1.84)], .010, INK, 3); q = [(.648, 2.80, 1.755), (.66, 3.05, 1.84), (.66, 3.02, 2.22), (.648, 2.86, 2.16)]; [c.quad(q, PAINT2S, (k, 0, 0)) for k in (1, -1)]
    m = c.part('extra', (0, 2.82, -.10)); m.box(.98, .045, .08, INK, y=2.815, z=-.10)
    for i in range(5 if hi else 3): x = (i-2)*.195 if hi else (i-1)*.34; c.lens((x, 2.895, -.15), (0, 0, -1), .070, XENON, 7, ring=INK, depth=.07, free=True)
    if hi:
        for s in c.both('door'): p, n = b.at_side(.12, 2.14); c.block(p.x-.004, 2.14, .10, .13, .032, .026, CHROME, (1, 0, 0))
    mirrors(c, b, -.34, w=.13, h=.15, arm=.09, y=2.35); m.part = 0
    for s in c.both(): c.rod([(.56, 1.75, .36), (.66, 2.30, .40), (.66, 2.66, .44), (.70, 2.74, .54)], .045, CHROME, 5 if hi else 3)
    c.meta['exhaust'] = [[-.71, 2.76, .58], [.71, 2.76, .58]]
    b.finish(); wheels(c, 'truck', rim='#e9e6f2', lip='#ffffff', deep=.20, caliper='#ffc22e', size=.52, knob=.075, bolts=True, nut='#ffc22e')
    return c.done()

# ================================================================== NIGHT SERVICE
def nightbus(lo=False):
    """Night bus: one deck, a windscreen like a shop front, folding doors, lit windows, a moon on its flank and, for some reason, a wing."""
    c = Car('nightbus', lo, r=.48, ww=.30, ww2=.36, track=2.02, zF=-3.55, zR=2.80, seg=18); m = c.m; hi = c.hi
    R = [(0, .0, .965), (0, .5, .99), (0, 1.0, 1.0), (1, .30, 1.0), (1, .62, 1.0), (1, .88, 1.0), (1, 1.0, .985)]; dF, dB = -4.72, -4.16
    b = Body(c, side=(-4.84, 4.86), door=(dF, dB), cowl=-4.84, back=4.86, spacing=.62, archSeg=7, archGap=.05, roundF=3.2, roundR=5.5, bowF=.05, rows=R, bumperRow=2, bumperRowR=2, trunk=False, hoodFrom=99, cowlStrip=0,
             nose=[(-5.06, .30), (-5.12, .37), (-5.155, .49), (-5.165, .72), (-5.16, .96), (-5.14, 1.17), (-5.08, 1.28)], tail=[(5.08, .34), (5.13, .40), (5.16, .50), (5.17, .74), (5.17, .98), (5.16, 1.18), (5.11, 1.29)],
             W=[(-4.84, 1.18), (-4.2, 1.205), (4.86, 1.205)], bot=[(-4.9, .30), (0, .28), (4.9, .33)], belt=[(-4.84, 1.30), (4.86, 1.31)], deck=[(-5.08, 1.30), (5.1, 1.33)],
             roof=[(-4.84, 2.80), (-4.0, 2.85), (4.2, 2.85), (4.86, 2.80)], roofW=[(-4.84, 1.02), (-4.0, 1.06), (4.86, 1.05)], roofZ=(-4.84, 4.86), roofDrop=.17, roofCrown=.05, bulge=.03, cowlBow=.22, backBow=.18, headerBow=.12, headerBowR=.10, shut=.985, crownP=4, smooth=46, gv=2, hr=[0, .46, .82, 1.0], roofStyle=PAINT2S, flareF=(.025, .2), flareR=(.025, .2))
    W2 = is_paint(b); up_ = lambda f: yc_(f) > 1.34; SEAL = INK
    b.window('front', [(0, 1.40), (1.10, 1.38), (1.03, 2.44), (0, 2.52)], 'glassF', where=lambda f: zc_(f) < -4.5 and up_(f), face=.2, seal=.03); b.window('rear', [(0, 1.56), (.94, 1.55), (.90, 2.30), (0, 2.34)], 'glassR', where=lambda f: zc_(f) > 4.5, face=.1, seal=.03)
    # folding doors: the panel runs from the step to the roof and takes its two tall panes along
    b.cut('side', [(dF, 1.0), (dB, 1.0), (dB, 2.42), (dF, 2.42)], part='doorR', into=b.pD, where=lambda f: f[b.Lp] in (0, b.pD), face=.2, lo=True); D = lambda f: f[b.Lp] == b.pD
    b.cut('side', [(dF+.03, .56), (dB-.03, .56), (dB-.03, 2.36), (dF+.03, 2.36)], SEAL, where=D, face=.05, lo=True); mid = (dF+dB)/2
    if hi:
        for a, d in ((dF+.06, mid-.02), (mid+.02, dB-.06)): b.cut('side', [(a, .62), (d, .62), (d, 2.31), (a, 2.31)], GLASS_S, where=D, face=.05)
    # window band and panes
    b.cut('side', [(-4.02, 1.42), (4.70, 1.42), (4.70, 2.34), (-4.02, 2.34)], SEAL, where=lambda f: f[b.Lp] == 0, lo=True); WARM = Style('#ffc27a', GLOW, .6, .075); n = 7 if hi else 3
    for i in range(n): a, d = lerp(-3.96, 4.64, i/n)+.03, lerp(-3.96, 4.64, (i+1)/n)-.03; b.cut('side', [(a, 1.47), (d, 1.47), (d, 2.29), (a, 2.29)], GLASS_S if i % 3 == 1 else WARM, part='glassRt', where=lambda f: f[b.Lp] == 0, lo=True)
    # service flap in the nose, engine door in the tail
    b.cut('front', [(0, .60), (.62, .60), (.62, 1.14), (0, 1.14)], part='hood', gap=.009, rim=.04, back=INSIDE, face=.1, lo=True); b.cut('rear', [(0, .58), (.80, .58), (.80, 1.20), (0, 1.20)], part='trunk', gap=.010, rim=.04, back=INSIDE, face=.1)
    if hi:
        b.cut('rear', [(0, .66), (.70, .66), (.70, .72), (0, .72)], INK, face=.1); [b.cut('rear', [(0, .80+k*.10), (.70, .80+k*.10), (.70, .85+k*.10), (0, .85+k*.10)], INK, face=.1) for k in range(3)]
        b.cut('side', [(3.62, 1.0), (4.1, .55), (5.2, .55), (5.2, 1.0)], PAINT2S, where=W2); b.cut('side', [(-4.05, 1.20), (3.62, 1.20), (3.62, 1.27), (-4.05, 1.27)], PAINT2S, where=lambda f: W2(f) and f[b.Lp] == 0)
    if hi: b.cut('front', [(0, 1.20), (1.3, 1.20), (1.3, 1.27), (0, 1.27)], PAINT2S, where=lambda f: f[b.Lp] == 0 and W2(f), face=.15); b.cut('side', [(-5.2, 1.20), (dF, 1.20), (dF, 1.27), (-5.2, 1.27)], PAINT2S, where=lambda f: f[b.Lp] == 0 and W2(f))
    b.cut('side', [(-5.2, 2.44), (5.2, 2.44), (5.2, 2.90), (-5.2, 2.90)], PAINT2S, where=lambda f: f[b.Lp] == 0 and W2(f), face=.05, lo=True)
    for v in ('front', 'rear'): b.cut(v, [(0, 2.44), (1.3, 2.44), (1.3, 2.95), (0, 2.95)], PAINT2S, where=lambda f: f[b.Lp] == 0 and W2(f), face=.02, lo=True)
    guts(c, b, boot=False); crash_frame(c, b, core=False); headliner(c, b)
    c.piv.update(bumperF=[-1.16, .42, -4.84], bumperR=[-1.16, .44, 4.86], hood=[0, 1.14, -5.13], trunk=[0, 1.20, 5.14], lights=[0, .9, -5.1])
    m.part = 0; FL = .52
    if hi:      # inside: floor, seats in pairs, yellow poles, the dummy at the wheel, an engine in the back
        c.skin(lambda u, v: V((lerp(-1.10, 1.10, u), FL, lerp(-4.88, 4.40, v))), 1, 5, INSIDE, (0, 1, 0)); c.quad([(-1.10, FL, 4.40), (1.10, FL, 4.40), (1.10, 1.36, 4.44), (-1.10, 1.36, 4.44)], INSIDE, (0, 0, -1)); c.quad([(-1.10, 1.36, 4.44), (1.10, 1.36, 4.44), (1.10, 1.36, 4.95), (-1.10, 1.36, 4.95)], INSIDE, (0, 1, 0))
        SE = Style('#3a5ac8', MATTE, .25); SE2 = Style('#ff2e9a', MATTE, .25)
        for s in c.both():
            c.quad([(1.12, FL, -4.10), (1.12, FL, 4.40), (1.12, 1.33, 4.40), (1.12, 1.33, -4.10)], INSIDE, (-1, 0, 0))
            for i in range(6): z = -2.55+i*1.18; m.box(.76, .13, .44, SE if i % 2 else SE2, x=.70, y=FL+.32, z=z, skip=('-y',)); m.box(.76, .62, .10, SE if i % 2 else SE2, x=.70, y=FL+.42, z=z+.26, rx=.12, skip=('-y',))
            for z in (-3.1, -.9, 1.6, 3.7): c.rod([(.30, FL, z), (.30, 2.72, z)], .018, GOLD, 4)
        c.quad([(-.10, 2.70, -4.2), (.10, 2.70, -4.2), (.10, 2.70, 4.2), (-.10, 2.70, 4.2)], Style('#ffe0b0', GLOW, .3, .30), (0, -1, 0))
        m.box(1.70, .33, .32, PLASTIC, y=.92, z=-4.76, taper=(.98, .7)); c.block(-.62, 1.27, -4.64, .34, .07, .02, Style('#29e0ff', GLOW, .5, .35), (0, .2, 1)); m.box(.24, .52, .24, GOLD, x=.42, y=FL, z=-4.0)
        m.box(.62, .34, .56, INK, x=-.62, y=FL, z=-4.02); seat(c, -.62, FL+.34, -4.02, '#3a5ac8', '#ffc22e'); driver(c, -.62, FL+.44, -4.04, suit='#3a5ac8', helmet='#ffc22e', stripe='#15111f', wheel=(0, .40, -.40)); wheel_ring(c, -.62, FL+.84, -4.46, r=.20, rx=.9)
        engine(c, .60, 4.80, w=.95, d=.46, h=.44, col='#ffc22e', kind='v8'); m.box(1.7, .04, .60, IRON, y=.56, z=4.80)
    # overlays on the flank: a moon and three stars
    X = max(b.sidept(-1.0, k).x for k in b.use if b.sidept(-1.0, k)); X += .0035 if hi else .02; m.part = 0      # so close that the baked shade does not see it
    if hi:
        for s in c.both():
            z0, y0, r = -1.75, .84, .27; k = 9; arc = [(z0+r*math.cos(t), y0+r*math.sin(t)) for t in [math.radians(lerp(60, 300, i/k)) for i in range(k+1)]]; inn = [(z0+.13+r*.80*math.cos(t), y0+r*.80*math.sin(t)) for t in [math.radians(lerp(285, 75, i/k)) for i in range(k+1)]]
            for i in range(k): c.quad([(X, arc[i][1], arc[i][0]), (X, arc[i+1][1], arc[i+1][0]), (X, inn[k-i-1][1], inn[k-i-1][0]), (X, inn[k-i][1], inn[k-i][0])], PAINT2S, (1, 0, 0))
            for z, y, r in ((-1.18, 1.0, .10), (-.72, .74, .075), (-.30, .98, .06)): c.quad([(X, y+(r if i % 2 == 0 else r*.42)*math.sin(i*math.pi/4), z+(r if i % 2 == 0 else r*.42)*math.cos(i*math.pi/4)) for i in range(8)], PAINT2S, (1, 0, 0))
            c.quad([(X, .52, -2.9), (X, .52, 2.18), (X, .56, 2.18), (X, .56, -2.9)], Style('#29e0ff', GLOW, .3, .28), (1, 0, 0)); markers(c, [(b.at_side(z, 2.62)[0].x-.004, 2.62, z) for z in (-3.4, .2, 3.8)], AMBER, .14, .05, (1, .3, 0))
    # lamps
    c.part('lights')
    for s in c.both():
        for x in ((1.0, .765) if hi else (.88,)): p, nn = b.at_front(x, .84); c.lens((x, .84, p.z+.012), (nn.x*.5, 0, -1), .105 if hi else .12, HEADL, 10)
        if hi: p, nn = b.at_front(.88, .66); c.block(.90, .665, p.z+.02, .30, .045, .03, AMBER, (.25, 0, -1))
        p, nn = b.at_rear(1.0, .9)
        for y, st in (((1.08, TAILL), (.92, TAILL), (.76, AMBER)) if hi else ((.95, TAILL),)): p, nn = b.at_rear(.98, y); c.lens((.98, y, p.z-.012), (.12, 0, 1), .068 if hi else .10, st, 9)
    c.meta.update(lamps=[[-.90, .84, -5.16], [.90, .84, -5.16]], tails=[[-.98, .98, 5.18], [.98, .98, 5.18]])
    # extra = route sign: a moon and running arrows, no words
    m = c.part('extra', (0, 2.74, -4.80)); m.box(1.76, .34, .30, INK, y=2.66, z=-4.92, bevel=.03 if hi else 0, taper=(.96, .8)); OR = Style('#ffa02e', GLOW, .3, .55); zf = -5.072; m.box(1.56, .22, .02, Style('#1c1626', MATTE, .5), y=2.70, z=-5.062)
    if hi:
        for x in (-.36, -.10, .16, .42, .68): c.quad([(x-.07, 2.74, zf-.004), (x+.01, 2.74, zf-.004), (x+.10, 2.81, zf-.004), (x+.01, 2.88, zf-.004), (x-.07, 2.88, zf-.004), (x+.02, 2.81, zf-.004)], OR, (0, 0, -1))
        k = 6; a = [(-.62+.085*math.cos(t), 2.81+.085*math.sin(t)) for t in [math.radians(lerp(60, 300, i/k)) for i in range(k+1)]]; d = [(-.58+.068*math.cos(t), 2.81+.068*math.sin(t)) for t in [math.radians(lerp(75, 285, i/k)) for i in range(k+1)]]
        for i in range(k): c.quad([(*a[i], zf-.004), (*a[i+1], zf-.004), (*d[i+1], zf-.004), (*d[i], zf-.004)], OR, (0, 0, -1))
    else: c.quad([(-.68, 2.76, zf-.004), (.68, 2.76, zf-.004), (.68, 2.86, zf-.004), (-.68, 2.86, zf-.004)], OR, (0, 0, -1))
    m.part = 0; AC = Style('#c9c5d6', MATTE, .5)
    for z, L in ((-1.9, 1.5), (1.3, 1.9)): m.box(1.36, .13, L, AC, y=2.865, z=z, taper=(.9, .94), skip=('-y',))
    if hi:
        for z in (.85, 1.75): turned(c, 0, 2.99, z, [(0, .26), (.02, .24)], 10, INK); m.push(Matrix.Translation((0, 3.012, z)) @ Matrix.Rotation(math.pi/2, 4, 'Z')); c.disc(0, .24, 10, IRON); m.pop()
    wing(c, 4.50, 3.02, 2.10, chord=.42, st=PAINTS, plate=PAINT2S, stay=.17, foot=(4.62, 2.85), plates=(.36, .20), sx=.46, rake=.18, seg=2); exhaust(c, .72, .36, 5.16, .065); exhaust(c, .54, .36, 5.16, .065) if hi else None
    # big ear mirrors
    for s in c.both('mirror', (1.02, 2.45, -4.86)):
        c.rod([(1.0, 2.52, -4.84), (1.24, 2.50, -5.06), (1.30, 2.34, -5.12)], .024, PLASTIC, 5); m.box(.17, .40, .11, PAINTS, x=1.30, y=1.94, z=-5.12, bevel=.03 if hi else 0); m.box(.13, .33, .01, Style('#9fd8ff', METAL, 1), x=1.30, y=1.975, z=-5.058) if hi else None
    splitter(c, b, out=.05, k=0); skirt(c, b, st=PLASTIC, out=.035, z0=-2.98, z1=2.24, fin=False)
    if hi: c.part('bumperR'); plate(c, 5.165, .40, 1)
    b.finish(); wheels(c, 'fan', rim='#e9e6f2', lip='#ffffff', deep=.10, caliper='#ff2e9a', size=.68, nut='#ffc22e')
    return c.done()

# ================================================================== PREMIUM
def premium(lo=False):
    """Fuel tanker on one frame: round-shouldered cab, mirror-polished tank, warning diamonds, ladder, hoses and a lid you do not want to lose."""
    c = Car('premium', lo, r=.54, ww=.34, ww2=.42, track=2.02, zF=-3.30, zR=2.60, seg=18); m = c.m; hi = c.hi
    R = [(0, .0, .965), (0, .5, .99), (0, 1.0, 1.0), (1, .32, 1.0), (1, .62, 1.0), (1, .88, .995), (1, 1.0, .97)]
    b = Body(c, side=(-4.06, -2.42), door=(-3.76, -2.80), cowl=-4.06, back=-2.42, spacing=.30, arch=[(-3.30, .58, .61, .035, .2)], hub=.58, archSeg=8, roundF=2.9, roundR=9, bowF=.05, rows=R, bumperRow=2, bumperRowR=0, trunk=False, hoodFrom=99, cowlStrip=0,
             nose=[(-4.40, .42), (-4.47, .50), (-4.51, .60), (-4.52, .84), (-4.505, 1.08), (-4.46, 1.33), (-4.36, 1.46)], tail=[(-2.32, .46), (-2.31, .52), (-2.31, .60), (-2.31, .86), (-2.31, 1.10), (-2.31, 1.36), (-2.32, 1.47)],
             W=[(-4.06, 1.10), (-3.6, 1.14), (-2.42, 1.14)], bot=[(-4.4, .42), (-2.4, .42)], belt=[(-4.06, 1.49), (-2.42, 1.50)], deck=[(-4.36, 1.47), (-2.3, 1.52)],
             roof=[(-3.9, 2.56), (-3.4, 2.64), (-2.4, 2.60)], roofW=[(-3.9, .90), (-3.3, .96), (-2.4, .95)], roofZ=(-3.86, -2.44), roofDrop=.15, roofCrown=.05, bulge=.03, cowlBow=.22, backBow=.05, headerBow=.16, headerBowR=.03, shut=.985, crownP=4, smooth=46, gv=2, hr=[0, .46, .82, 1.0])
    W2 = is_paint(b)
    b.window('front', [(0, 1.58), (1.0, 1.56), (.90, 2.36), (0, 2.43)], 'glassF', where=lambda f: zc_(f) < -3.6, face=.2, seal=.03); b.window('side', [(-3.70, 1.58), (-2.86, 1.58), (-2.86, 2.34), (-3.56, 2.34)], 'glassRt', seal=.03); b.window('rear', [(0, 1.72), (.56, 1.72), (.54, 2.26), (0, 2.28)], 'glassR', where=lambda f: zc_(f) > -2.7, face=.1, seal=.03)
    b.cut('front', [(0, .80), (.56, .80), (.60, 1.34), (0, 1.36)], part='hood', gap=.010, rim=.04, back=INSIDE, face=.1, lo=True)
    if hi:
        for k in range(4): b.cut('front', [(0, .87+k*.115), (.49, .87+k*.115), (.50, .925+k*.115), (0, .925+k*.115)], INK, face=.1, where=lambda f: f[b.Lp] not in (0,))
        b.cut('side', [(-4.6, 1.30), (-2.2, 1.30), (-2.2, 1.42), (-4.6, 1.42)], PAINT2S, where=W2); b.cut('front', [(.66, 1.30), (1.2, 1.30), (1.2, 1.42), (.66, 1.42)], PAINT2S, where=W2, face=.3)
    guts(c, b, boot=False); headliner(c, b); m.part = 0
    c.piv.update(bumperF=[-1.08, .52, -4.06], hood=[0, 1.35, -4.47], lights=[0, .96, -4.45])
    c.quad([(-.86, .46, -4.27), (.86, .46, -4.27), (.86, 1.30, -4.22), (-.86, 1.30, -4.22)], BLACK, (0, 0, -1)); c.quad([(-1.08, .5, -2.36), (1.08, .5, -2.36), (1.08, 1.46, -2.36), (-1.08, 1.46, -2.36)], DARK, (0, 0, 1)) if hi else None
    if hi:
        m.box(1.0, .40, .06, IRON, y=.84, z=-4.31); [c.rod([(x, .86, -4.345), (x, 1.22, -4.345)], .018, STEEL, 4) for x in (-.3, 0, .3)]
        FL = 1.0; c.quad([(-1.02, FL, -4.0), (1.02, FL, -4.0), (1.02, FL, -2.44), (-1.02, FL, -2.44)], INSIDE, (0, 1, 0)); c.quad([(-1.02, FL, -2.46), (1.02, FL, -2.46), (1.02, 2.4, -2.46), (-1.02, 2.4, -2.46)], INSIDE, (0, 0, -1)); m.box(1.9, .30, .30, PLASTIC, y=1.22, z=-4.0, taper=(.96, .6)); c.block(-.5, 1.53, -3.90, .34, .07, .02, Style('#29e0ff', GLOW, .5, .35), (0, .2, 1))
        for x in (-.50, .50): seat(c, x, FL+.05, -2.98, '#b8242c', '#ffc22e')
        driver(c, -.50, FL+.15, -3.0, suit='#ffc22e', helmet='#e02a1e', stripe='#f4f7ff', wheel=(0, .38, -.46)); wheel_ring(c, -.50, FL+.52, -3.50, r=.19, rx=.7)
    # frame, belly pan, side boxes
    for s in c.both(): m.box(.12, .22, 6.7, INK, x=.42, y=.66, z=1.04)
    c.quad([(-1.0, .50, -2.34), (1.0, .50, -2.34), (1.0, .50, 1.92), (-1.0, .50, 1.92)], BLACK, (0, -1, 0)); c.quad([(-.74, .56, 1.92), (.74, .56, 1.92), (.74, .56, 4.36), (-.74, .56, 4.36)], BLACK, (0, -1, 0))
    for s in c.both():
        m.box(.30, .42, 1.18, PAINTS, x=.98, y=.50, z=-1.62, bevel=.03 if hi else 0)
        if hi:
            m.box(.012, .30, .96, PAINT2S, x=1.133, y=.56, z=-1.62, skip=('-x',)); hazard(c, -.90, 1.86, .52, .62, 0, 12, axis='x', x=1.128, st=(PAINT2S, INK)); m.box(.26, .10, 2.78, INK, x=.99, y=.52, z=.48)
            # hoses: two loops in the tray, brass ends
            for y, st, z0, z1 in ((.70, Style('#ff8a1e', MATTE, .5), -.84, 1.70), (.82, Style('#33303f', MATTE, .6), -.70, 1.56)): c.rod([(.94, y, z0), (1.05, y+.01, z0+.10), (1.06, y, (z0+z1)/2), (1.05, y+.01, z1-.10), (.94, y, z1)], .052, st, 6)
            for z in (-.30, .50, 1.30): c.rod([(.92, .62, z), (1.13, .66, z), (1.13, .88, z), (.92, .92, z)], .016, CHROME, 4)
            m.cyl(.07, .10, GOLD, x=1.02, y=.70, z=1.78, axis='z', seg=7)
        else: m.box(.24, .34, 2.6, INK, x=.99, y=.54, z=.48)
    # the tank
    cy, rx, ry = 1.89, 1.17, .97; SH = Style('#dcd8e8', METAL, .95, smooth=60); G = Style('#ffc22e', METAL, .9, smooth=60); BELLY = tint(PAINTS, smooth=60); BAND = tint(PAINT2S, smooth=60); ns = 24 if hi else 10
    pr = [(-2.20, 0), (-2.17, .45), (-2.06, .80), (-1.88, .96), (-1.66, 1.0), (-.84, 1.0), (-.72, 1.0), (.10, 1.0), (.92, 1.0), (1.04, 1.0), (1.86, 1.0), (2.68, 1.0), (2.80, 1.0), (4.02, 1.0), (4.24, .96), (4.42, .80), (4.52, .45), (4.55, 0)] if hi else [(-2.18, 0), (-2.12, .62), (-1.84, 1.0), (4.10, 1.0), (4.44, .70), (4.52, 0)]
    gold = {5, 8, 11} if hi else set()
    def paint_(i):
        def fn(f):
            q = f.calc_center_median(); a = math.asin(max(-1, min(1, (q.y-cy)/ry)))
            if i in gold: return G
            if a < -.62 and -2.0 < q.z < 4.3: return BELLY
            if abs(a) < (.16 if hi else .3) and (not hi or 3 < i < 13): return BAND
        return fn
    for i in range(len(pr)-1):
        (za, ra), (zb, rb) = pr[i], pr[i+1]; k = 1.012 if i in gold else 1; c.skin(lambda u, v: V((rx*k*lerp(ra, rb, v)*math.cos((u+.5/ns)*2*math.pi), cy+ry*k*lerp(ra, rb, v)*math.sin((u+.5/ns)*2*math.pi), lerp(za, zb, v))), ns, 1, SH, lambda p: V((p.x, p.y-cy, 6*((p.z > 4.3)-(p.z < -2.0)))), paint_(i))
    for s in c.both(): flame_sign(c, (rx+.014, cy, 1.45), .40, (1, 0, 0)); flame_sign(c, (rx+.014, cy, -1.27), .30, (1, 0, 0)) if hi else None
    flame_sign(c, (0, cy+.10, 4.585), .36, (0, 0, 1))
    top = cy+ry
    if hi:
        m.box(.56, .035, 4.9, IRON, y=top-.005, z=1.15)
        for s in c.both(): c.rod([(.40, top-.06, -1.3), (.40, top+.24, -1.2), (.40, top+.24, 3.5), (.40, top-.06, 3.6)], .018, CHROME, 5); c.rod([(.40, top-.06, 1.2), (.40, top+.24, 1.2)], .016, CHROME, 4); c.rod([(.46, .74, 4.60), (.46, 2.55, 4.62), (.46, top+.20, 4.16), (.42, top+.24, 3.50)], .022, CHROME, 5) if s < 0 else None; c.rod([(.84, .74, 4.60), (.84, 2.50, 4.62), (.76, top-.02, 4.10)], .022, CHROME, 5) if s < 0 else None
        for i in range(7): m.box(.38, .025, .035, CHROME, x=-.65, y=.95+i*.24, z=4.61, skip=())
        for z in (-1.1, 2.9): turned(c, 0, top-.02, z, [(0, .24), (.09, .24), (.12, .18)], 9, STEEL); m.push(Matrix.Translation((0, top+.10, z)) @ Matrix.Rotation(math.pi/2, 4, 'Z')); c.disc(0, .18, 9, IRON); m.pop()
    # neck of the main hatch, with something golden sloshing in it; extra = the lid
    lz = .95; turned(c, 0, top-.05, lz, [(0, .46), (.13, .46), (.13, .37), (.02, .37)] if hi else [(0, .44), (.12, .44)], 14 if hi else 8, [STEEL, CHROME, INK] if hi else STEEL); m.push(Matrix.Translation((0, top-.02, lz)) @ Matrix.Rotation(math.pi/2, 4, 'Z')); c.disc(0, .375, 14 if hi else 8, Style('#ff9a1e', GLOW, .9, .20)); m.pop()
    m = c.part('extra', (-.46, top+.08, lz)); turned(c, 0, top+.085, lz, [(0, .48), (.05, .48), (.11, .36), (.15, .15)] if hi else [(0, .48), (.12, .30)], 14 if hi else 8, [PAINT2S, PAINT2S, CHROME] if hi else PAINT2S); m.push(Matrix.Translation((0, top+(.235 if hi else .205), lz)) @ Matrix.Rotation(math.pi/2, 4, 'Z')); c.disc(0, .15 if hi else .30, 14 if hi else 8, CHROME); m.pop()
    if hi:
        for i in range(8): a = 2*math.pi*(i+.5)/8; c.block(.42*math.cos(a), top+.13, .42*math.sin(a)+lz, .05, .05, .035, GOLD, (math.cos(a)*.3, 1, math.sin(a)*.3), .7)
        c.rod([(-.20, top+.20, lz), (-.16, top+.30, lz), (.16, top+.30, lz), (.20, top+.20, lz)], .020, CHROME, 5)
    # rear mudguards in body colour, mud flaps
    m.part = 0; z0, r0 = c.zR, .70
    for s in c.both():
        n = 7 if hi else 3; arc = lambda u, r: (.54+r*math.sin(lerp(.10, math.pi-.10, u)), z0+r*math.cos(lerp(.10, math.pi-.10, u)))
        c.skin(lambda u, v: V((lerp(.74, 1.235, v)-.02*(v > .99), *arc(u, r0-.02*(v > .99)))), n, 2 if hi else 1, PAINTS, lambda p: V((0, p.y-.54, p.z-z0))); c.skin(lambda u, v: V((1.215+.0*v, *arc(u, lerp(r0-.10, r0-.02, v)))), n, 1, PAINT2S, (1, 0, 0))
        if hi: c.skin(lambda u, v: V((lerp(.74, 1.21, v), *arc(u, r0-.03))), n, 1, BLACK, lambda p: V((0, .54-p.y, z0-p.z))); c.quad([(.80, .20, 3.31), (1.22, .20, 3.31), (1.22, .60, 3.31), (.80, .60, 3.31)], INK, (0, 0, 1))
        m.box(.40, .40, .98, PAINTS, x=.98, y=.62, z=3.90, bevel=.025 if hi else 0); m.box(.012, .26, .78, PAINT2S, x=1.183, y=.69, z=3.90, skip=('-x',)) if hi else None
    m.cyl(.09, 1.6, IRON, y=.54, z=z0, axis='x', seg=6); m.box(.34, .34, .34, IRON, y=.38, z=z0) if hi else None
    # valve cabinet: trunk = its door
    m.box(1.10, .56, .40, INK, y=.62, z=4.30); m = c.part('trunk', (0, 1.16, 4.52)); m.box(1.02, .46, .035, PAINTS, y=.67, z=4.525, bevel=.01 if hi else 0); m.box(1.02, .10, .008, PAINT2S, y=.85, z=4.546, skip=('-z',))
    if hi:
        c.block(0, .74, 4.543, .20, .04, .025, CHROME, (0, 0, 1)); m.part = 0
        for x in (-.34, -.10, .14, .38): m.cyl(.065, .06, (GOLD, REDP, STEEL, GOLD)[round((x+.34)/.24)], x=x, y=.86, z=4.505, axis='z', seg=7, r2=.05)
    # tail: under-run bar and lamps
    m = c.part('bumperR', (-1.14, .52, 4.50)); m.box(2.28, .15, .10, PLASTIC, y=.44, z=4.52); hazard(c, -1.12, 1.12, .455, .575, 4.573, 10 if hi else 4, 1)
    if hi: [m.box(.08, .16, .06, IRON, x=x, y=.56, z=4.46) for x in (-.62, .62)]; plate(c, 4.58, .465, 1, w=.30, h=.09)
    c.part('lights')
    for s in c.both():
        p, nn = b.at_front(.84, .98)
        if hi: c.block(.845, .98, p.z+.03, .30, .30, .035, CHROME, (nn.x*.6, 0, -1), .92); [c.lens((.845, y, p.z-.004), (nn.x*.6, 0, -1), .072, HEADL, 9, ring=INK, depth=.02) for y in (1.05, .90)]; c.block(.86, 1.19, p.z+.03, .26, .05, .03, AMBER, (nn.x*.6, 0, -1))
        else: c.block(.845, .98, p.z+.012, .24, .24, .04, HEADL, (nn.x*.6, 0, -1))
        for x, st in ((.98, TAILL), (.80, TAILL), (.65, AMBER)): c.block(x, .72, 4.44, .15, .15, .05, st, (0, 0, 1)) if hi or st is TAILL else None
        if hi: m.box(.52, .20, .05, INK, x=.82, y=.62, z=4.42)
    c.meta.update(lamps=[[-.85, .98, -4.52], [.85, .98, -4.52]], tails=[[-.89, .72, 4.52], [.89, .72, 4.52]])
    # cab roof: air deflector with lamps (spoiler), beacons, chimneys, horns
    m = c.part('spoiler', (0, 2.66, -2.9)); df = lambda u, v, d=0: V((lerp(-1, 1, u)*lerp(.80, .92, v), 2.66+.30*v**1.5-.05*(2*u-1)**2-d, lerp(-3.45, -2.62, v)))
    c.skin(df, 6 if hi else 2, 3 if hi else 1, PAINTS, (0, 1, -.3)); c.skin(lambda u, v: df(u, v, .02), 2, 1, INSIDE, (0, -1, .3)) if hi else None
    if hi:
        for s in c.both(): c.quad([df(1, 0), df(1, 1), (.92, 2.62, -2.62), (.80, 2.62, -3.45)], PAINT2S, (1, 0, 0))
        c.quad([df(0, 1), df(1, 1), (.92, 2.62, -2.62), (-.92, 2.62, -2.62)], INSIDE, (0, 0, 1))
        for x in (-.44, 0, .44): c.lens((x, 2.735, -3.50), (0, .05, -1), .075, XENON, 8, ring=INK, depth=.07, free=True)
    m.part = 0
    for s in c.both():
        beacon(c, .80, 2.60, -3.58, .9, '#ff8a1e') if hi else None; c.rod([(.92, .95, -2.20), (.92, 2.86, -2.20), (.95, 2.98, -2.10)], .070, CHROME, 8 if hi else 4); m.cyl(.095, .80, STEEL, x=.92, y=1.55, z=-2.20, seg=8) if hi else None
    c.meta['exhaust'] = [[-.96, 3.0, -2.06], [.96, 3.0, -2.06]]
    if hi:
        for s in c.both('door'): p, nn = b.at_side(-2.94, 1.22); c.block(p.x-.004, 1.20, -2.95, .18, .04, .03, CHROME, (1, 0, 0))
    for s in c.both('mirror', (1.06, 1.9, -3.86)): c.rod([(1.04, 2.20, -3.84), (1.24, 2.18, -3.98)], .02, CHROME, 5); m.box(.13, .44, .16, PAINTS, x=1.27, y=1.74, z=-4.0, bevel=.03 if hi else 0); m.box(.10, .36, .01, Style('#9fd8ff', METAL, 1), x=1.27, y=1.78, z=-3.914) if hi else None
    splitter(c, b, st=CHROME, out=.05, th=.09, k=1, dy=-.04, back=.04); b.finish(); wheels(c, 'truck', rim='#e9e6f2', lip='#ffffff', deep=.16, caliper='#ffc22e', size=.64, nut='#ffc22e')
    return c.done()

BUILD = dict(oldflame=oldflame, meter=meter, towtruck=towtruck, highchair=highchair, nightbus=nightbus, premium=premium)
