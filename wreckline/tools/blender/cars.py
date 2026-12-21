"""Builds every vehicle in the game. Usage: python cars.py out.bin [names...]   (add --check to prove no panel faces inward)
Shapes come from the kit in carkit.py; physical sizes match src/vehicle/defs.ts."""
from carkit import *

# ================================================================== heroes
def rivet(lo=False):
    """Honest wide muscle coupe: long hood, kicked-up hips, fastback, quad lamps, ducktail."""
    c = Car('rivet', lo, r=.385, r2=.405, ww=.27, ww2=.33, track=1.60, zF=-1.40, zR=1.38); m = c.m
    b = Body(c, side=(-1.95, 1.97), door=(-.78, .62), cowl=-.56, back=1.42,
             nose=[(-2.22, .215), (-2.30, .29), (-2.33, .40), (-2.315, .50), (-2.27, .56), (-2.30, .70), (-2.27, .765)],
             tail=[(2.14, .30), (2.24, .35), (2.30, .43), (2.31, .56), (2.27, .66), (2.30, .82), (2.26, .90)],
             W=[(-1.95, .855), (-1.4, .875), (-.5, .865), (.3, .87), (1.4, .89), (1.97, .855)], bot=[(-2, .215), (0, .20), (1.4, .215), (2, .26)],
             belt=[(-1.95, .795), (-1.4, .85), (-.5, .865), (.3, .86), (1.2, .945), (1.8, .94), (1.97, .925)],
             deck=[(-2.3, .765), (-1.9, .845), (-1.4, .90), (-.56, .955), (1.42, 1.02), (2.0, .985), (2.26, .93)],
             roof=[(0, 1.325), (.35, 1.345), (.75, 1.325)], roofW=[(0, .60), (.75, .585)], roofZ=(.03, .74), flareF=(.085, .25), flareR=(.105, .30),
             bulges=[lambda x, z: .045*sm(1-abs(x)/.36)*sm((z+2.15)/.35)*sm((-.62-z)/.2)], roundF=3.6, roundR=4.2, bowF=.06, xcols={1: .08, 2: .27}, stripe=(1, 2), archSeg=8)
    # glass
    b.window('front', [(0, .985), (.60, .925), (.485, 1.275), (0, 1.30)], 'glassF', where=lambda f: f.calc_center_median().z < .2, face=.2)
    b.window('rear', [(0, 1.055), (.56, 1.0), (.45, 1.255), (0, 1.285)], 'glassR', where=lambda f: f.calc_center_median().z > .6, face=.1)
    b.window('side', [(-.40, .925), (.60, .925), (.62, 1.262), (.06, 1.262)], 'glassRt'); b.window('side', [(.72, .945), (1.12, .985), (.80, 1.22), (.72, 1.235)], 'glassRt')
    if c.hi:
        # nose: full-width black mouth with quad lamps, bumper intake with the intercooler behind it
        b.cut('front', [(0, .535), (.775, .535), (.80, .715), (0, .725)], INK, part='lights', off=-.045, wall=PAINT_D, under=.05, face=.1)
        b.cut('front', [(0, .275), (.50, .275), (.56, .415), (0, .43)], part='bumperF', hole=True, depth=.07, wall=BLACK)
        b.cut('front', [(.62, .30), (.80, .30), (.80, .42), (.66, .42)], INK, part='bumperF', off=-.05, wall=BLACK, face=.05)
        # tail: dark panel for the light blocks, diffuser mouth
        b.cut('rear', [(0, .60), (.79, .60), (.80, .83), (0, .845)], INK, part='lights', off=-.03, wall=PAINT_D, under=.05, face=.1)
        b.cut('rear', [(0, .27), (.62, .27), (.55, .40), (0, .40)], INK, part='bumperR', off=-.06, wall=BLACK, face=.05)
        # stripes: twin over the top, hockey stick along the side
        b.swoosh('side', [(-.90, .60, .055), (.2, .635, .075), (.95, .78, .12)], PAINT2S); b.cut('side', [(1.02, .73), (1.12, .70), (1.62, .935), (1.60, .955), (.98, .90)], PAINT2S, where=lambda f: f[b.Lp] == 0)
        for i in range(3): b.cut('side', [(1.16+i*.085, .985-i*.004), (1.215+i*.085, .985-i*.004), (1.13+i*.085, 1.07-i*.02), (1.075+i*.085, 1.07-i*.0)], INK, off=-.02, wall=INK, where=lambda f: b.styles[f[b.Ls]] is PAINTS) if False else None
        b.cut('side', [(-.93, .50), (-.80, .50), (-.80, .74), (-.90, .74)], INK, off=-.03, wall=INK, where=lambda f: f[b.Lp] == 0) if False else None
    else: b.cut('front', [(0, .535), (.775, .535), (.80, .715), (0, .725)], INK, lo=True, face=.1); b.cut('rear', [(0, .60), (.79, .60), (.80, .83), (0, .845)], INK, lo=True, face=.1)
    guts(c, b); crash_frame(c, b); bay_kit(c, b); cabin(c, b); headliner(c, b)
    c.piv.update(bumperF=[-.92, .36, -1.95], bumperR=[-.92, .42, 1.95], hood=[0, .95, b.cowl-.07], trunk=[0, 1.02, 1.42], lights=[0, .62, -2.25])
    # lamps
    c.part('lights')
    for s in c.both():
        for x in (.655, .475): p, n = b.at_front(x, .625); c.lens((x, .625, p.z+.018), (.10, 0, -1), .078, HEADL)
        for i in range(3): x = .27+i*.175; p, n = b.at_rear(x, .72); c.block(x, .72, p.z-.03, .15, .155, .045, TAILL, (.05+i*.05, 0, 1))
        if c.hi: p, n = b.at_front(.71, .36); c.block(.72, .36, p.z+.045, .13, .07, .03, AMBER, (.35, 0, -1))
    if c.hi:
        for i in range(2): c.sweep([(-.36, .59+i*.06, -2.262), (0, .59+i*.06, -2.275), (.36, .59+i*.06, -2.262)], [(0, 0, -1)]*3, [(0, 0), (.012, 0), (.012, .014), (0, .014)], STEEL)
    c.meta.update(lamps=[[-.565, .625, -2.30], [.565, .625, -2.30]], tails=[[-.45, .72, 2.33], [.45, .72, 2.33]])
    # kit
    splitter(c, b, out=.06); skirt(c, b); wing_piv = (0, .95, 2.05); m = c.part('spoiler', wing_piv)
    pr = [(0, -.01), (.10, .022), (.26, .115), (.30, .118), (.31, .10), (.27, .0), (.20, -.03)]
    P = [(x, b.at_top(min(x, .80), 2.0)[0].y, 1.985-.05*(x/.8)**2) for x in ((0, .28, .55, .80) if c.hi else (0, .80))]
    for s in c.both(): c.sweep(P, [(.0, 0, 1)]*len(P), pr, PAINTS)
    m = c.part('extra', (0, .97, -1.05)); y = b.deck(-1.1)+.02     # the shaker scoop sticks out through the hood
    m.box(.40, .115, .56, PAINT2S, y=y, z=-1.12, bevel=.035 if c.hi else 0, taper=(.84, .74)); m.box(.31, .062, .03, BLACK, y=y+.025, z=-1.385, rx=.2, skip=('+z',)); m.cyl(.11, .16, CHROME, y=y-.155, z=-1.18, seg=9, caps=False) if c.hi else None
    mirrors(c, b, -.42); exhaust(c, .50, .285, 2.30, .058)
    if c.hi:
        m = c.part('bumperR')
        for x in (-.24, 0, .24): c.slab([(x-.006, .255, 2.06), (x-.006, .245, 2.28), (x-.006, .38, 2.27), (x-.006, .36, 2.10)], (.012, 0, 0), CARBON)
        plate(c, 2.318, .455, 1); c.part('shell')
        for s in c.both('door'): p, n = b.at_side(.42, .78); c.block(p.x-.004, .78, .42, .17, .032, .024, CHROME, (1, 0, 0))
        c.part('shell'); p, n = b.at_side(1.70, .86); m.cyl(.058, .016, CHROME, x=p.x-.002, y=.845, z=1.72, axis='x', seg=12, bevel=.005)
    b.finish(); wheels(c, 'five', deep=.34, caliper='#ffc22e')
    return c.done()

def pico(lo=False):
    """Angry tiny hot hatch: bolted box flares, mad roof wing, slanted eyes, giant mouth."""
    c = Car('pico', lo, r=.33, ww=.25, track=1.46, zF=-1.10, zR=1.12); m = c.m
    b = Body(c, side=(-1.53, 1.55), door=(-.66, .50), cowl=-.59, back=1.55, spacing=.26, archSeg=8, archGap=.045, bumperRow=3, trunk=False,
             nose=[(-1.70, .175), (-1.745, .26), (-1.765, .36), (-1.755, .475), (-1.72, .545), (-1.70, .665), (-1.635, .745)],
             tail=[(1.64, .27), (1.72, .33), (1.755, .42), (1.755, .55), (1.73, .66), (1.71, .80), (1.66, .905)],
             W=[(-1.53, .72), (-1.1, .755), (0, .765), (1.1, .765), (1.55, .735)], bot=[(-1.5, .19), (0, .185), (1.5, .25)],
             belt=[(-1.53, .785), (-1.1, .85), (-.4, .875), (.5, .895), (1.55, .925)], deck=[(-1.7, .745), (-1.4, .855), (-1.0, .915), (-.59, .955), (1.55, .97), (1.7, .92)],
             roof=[(-.1, 1.385), (.4, 1.405), (1.3, 1.36)], roofW=[(-.1, .575), (1.3, .55)], roofZ=(-.10, 1.33), roofDrop=.06, cowlBow=.13, backBow=.03, shut=.87,
             flareF=(.03, .2), flareR=(.03, .2), roundF=3.0, roundR=4.5, bowF=.05, xcols={1: .20}, stripe=(0, 1), headerBow=.06, headerBowR=.03)
    top = lambda f: f.calc_center_median().z
    b.cut('rear', [(0, .60), (.56, .60), (.60, .90), (.50, 1.335), (0, 1.345)], part='trunk', gap=.009, rim=.03, back=INSIDE, where=lambda f: f[b.Lp] == 0 and top(f) > 1.0, face=.12, lo=True)
    b.window('front', [(0, .985), (.60, .93), (.475, 1.32), (0, 1.35)], 'glassF', where=lambda f: top(f) < .1, face=.2)
    b.window('rear', [(0, .985), (.53, .975), (.455, 1.285), (0, 1.30)], 'glassR', where=lambda f: top(f) > 1.2, face=.1)
    b.window('side', [(-.44, .945), (.48, .955), (.49, 1.30), (-.10, 1.30)], 'glassRt'); b.window('side', [(.59, .955), (1.20, .98), (1.08, 1.285), (.59, 1.30)], 'glassRt')
    b.cut('front', [(.33, .565), (.70, .60), (.725, .735), (.33, .655)], INK, part='lights', off=-.035, wall=PAINT_D, under=.05, face=.1, lo=True)
    b.cut('rear', [(.585, .56), (.73, .56), (.73, .86), (.625, .86)], INK, part='lights', off=-.02, wall=PAINT_D, under=.05, face=.05, lo=True)
    if c.hi:
        b.cut('front', [(0, .565), (.28, .565), (.28, .635), (0, .64)], INK, off=-.03, wall=BLACK, face=.1)
        b.cut('front', [(0, .235), (.50, .235), (.60, .455), (0, .475)], part='bumperF', hole=True, depth=.06, wall=BLACK)
        b.cut('rear', [(0, .27), (.40, .27), (.34, .42), (0, .42)], INK, part='bumperR', off=-.06, wall=BLACK, face=.05)
        W2 = lambda f: b.styles[f[b.Ls]] is PAINTS
        b.swoosh('side', [(-.72, .52, .03), (-.10, .60, .17)], PAINT2S, W2); b.swoosh('side', [(-.22, .50, .15), (.50, .66, .07)], PAINT2S, W2); b.swoosh('side', [(.44, .60, .10), (.74, .80, .16), (1.50, .87, .02)], PAINT2S, W2)
        for x in (.36, .50): b.cut('top', [(x, -1.25), (x+.075, -1.20), (x+.075, -.90), (x, -.90)], INK, off=-.02, wall=INK, where=lambda f: f[b.Lp] == b.pH)
    guts(c, b); crash_frame(c, b); bay_kit(c, b, col='#ff2e9a', kind='i4', bar='#29e0ff', h=.27); cabin(c, b, col='#29b8ff', col2='#ff2e9a', cage='#ff2e9a', dx=.33, helmet='#ffc22e', stripe='#15111f', suit='#f4f7ff'); headliner(c, b)
    c.piv.update(bumperF=[-.78, .34, -1.53], bumperR=[-.78, .40, 1.55], hood=[0, .95, b.cowl-.07], trunk=[0, 1.34, 1.34], lights=[0, .62, -1.72])
    c.part('lights')
    for s in c.both():
        for x, r in ((.60, .062), (.445, .050)): y = .575+x*.115; p, n = b.at_front(x, y); c.lens((x, y, p.z+.012), (.18, .05, -1), r, HEADL, 9)
        for y in (.785, .665): p, n = b.at_rear(.655, y); c.lens((.660, y, p.z-.012), (.25, .05, 1), .048, TAILL, 9, bulge=.2) if c.hi else c.block(.66, y, p.z-.01, .10, .10, .02, TAILL, (.1, 0, 1))
        if c.hi: p, n = b.at_front(.69, .33); c.lens((.665, .335, p.z+.03), (.2, 0, -1), .036, AMBER, 8)
    c.meta.update(lamps=[[-.54, .64, -1.75], [.54, .64, -1.75]], tails=[[-.66, .72, 1.76], [.66, .72, 1.76]])
    for i in (0, 1): overfender(c, b, i, PAINT2S, w=.075, h=.10, bolts=CHROME)
    splitter(c, b, out=.07); skirt(c, b, out=.07); mirrors(c, b, -.40, w=.15, h=.10, arm=.08); exhaust(c, .085, .335, 1.78, .062)
    # mad wing: two decks on tall plates
    wing(c, 1.24, 1.50, 1.34, chord=.30, st=PAINTS, plate=PAINT2S, stay=.17, foot=(1.27, 1.375), plates=(.30, .17), sx=.62, rake=.14, seg=2)
    if c.hi: h = .66; c.sweep([(-h, 1.385, 1.44), (0, 1.40, 1.44), (h, 1.385, 1.44)], [(0, 0, 1)]*3, [(-.10, 0), (0, .02), (.14, .05), (.14, .035), (0, -.004)], CARBON)
    m = c.part('extra', (0, 1.43, .12)); m.box(.34, .085, .34, PAINT2S, y=1.405, z=.10, bevel=.025 if c.hi else 0, taper=(.82, .6)); m.box(.25, .045, .02, BLACK, y=1.42, z=-.055, rx=.4, skip=('+z',))
    if c.hi:
        m = c.part('bumperF')
        for s in c.both():
            for y in (.40, .30): p, n = b.at_front(.70, y); c.slab([(.66, y, p.z-.02), (.80, y+.035, p.z+.18), (.70, y+.02, p.z+.17)], (0, .012, 0), CARBON)
        plate(c, 1.765, .47, 1); c.part('shell')
        for s in c.both('door'): p, n = b.at_side(.34, .80); c.block(p.x-.004, .80, .36, .15, .03, .022, CHROME, (1, 0, 0))
    b.finish(); wheels(c, 'mesh', rim='#ffffff', deep=.26, caliper='#29e0ff', size=.76, nut='#ff2e9a')
    return c.done()

def vesper(lo=False):
    """Long low sleek GT: endless hood, teardrop cabin set back, boat tail, blade-thin lamps."""
    c = Car('vesper', lo, r=.36, r2=.375, ww=.27, ww2=.35, track=1.64, zF=-1.42, zR=1.40); m = c.m
    b = Body(c, side=(-1.97, 1.96), door=(-.37, .68), cowl=-.30, back=1.87, spacing=.30, archSeg=8, archGap=.036, roundF=2.5, roundR=2.9, bowF=.10, bowR=.03,
             nose=[(-2.30, .155), (-2.40, .20), (-2.455, .275), (-2.46, .365), (-2.42, .43), (-2.35, .505), (-2.25, .57)],
             tail=[(2.16, .28), (2.27, .33), (2.35, .42), (2.38, .55), (2.38, .66), (2.40, .755), (2.36, .815)],
             W=[(-1.97, .855), (-1.42, .90), (-.6, .855), (.1, .845), (1.4, .905), (1.96, .84)], bot=[(-2, .165), (0, .15), (1.4, .17), (2, .24)],
             belt=[(-1.97, .665), (-1.42, .825), (-.9, .80), (-.2, .755), (.5, .785), (1.3, .885), (1.96, .835)],
             deck=[(-2.3, .575), (-1.97, .66), (-1.42, .755), (-.30, .855), (1.87, .93), (2.36, .82)],
             roof=[(.2, 1.115), (.45, 1.13), (.8, 1.11)], roofW=[(.2, .515), (.8, .47)], roofZ=(.32, .74), roofDrop=.06, bulge=.03, headerBow=.07, cowlBow=.20, backBow=.10, shut=.80,
             flareF=(.055, .30), flareR=(.085, .36), xcols={}, smooth=48, crownP=2.0)
    t = lambda f: f.calc_center_median().z
    b.window('front', [(0, .875), (.57, .80), (.415, 1.075), (0, 1.105)], 'glassF', where=lambda f: t(f) < .4, face=.15)
    b.window('rear', [(0, .965), (.41, .955), (.37, 1.06), (0, 1.085)], 'glassR', where=lambda f: t(f) > .7, face=.02)
    b.window('side', [(-.10, .825), (.66, .845), (.68, 1.055), (.30, 1.055)], 'glassRt'); b.window('side', [(.75, .855), (1.28, .90), (.80, 1.045), (.75, 1.05)], 'glassRt')
    b.cut('front', [(.30, .42), (.80, .46), (.84, .52), (.30, .465)], INK, part='lights', off=-.02, wall=PAINT_D, under=.05, face=.02, lo=True)
    b.cut('rear', [(0, .655), (.80, .655), (.82, .755), (0, .755)], INK, part='lights', off=-.02, wall=PAINT_D, under=.05, face=.02, lo=True)
    if c.hi:
        b.cut('front', [(0, .195), (.44, .195), (.54, .335), (0, .355)], part='bumperF', hole=True, depth=.07, wall=BLACK)
        b.cut('front', [(.60, .20), (.80, .22), (.80, .32), (.66, .32)], INK, part='bumperF', off=-.04, wall=BLACK, face=.05)
        b.cut('rear', [(0, .28), (.68, .28), (.60, .43), (0, .43)], INK, part='bumperR', off=-.06, wall=BLACK, face=.05)
        b.cut('side', [(-.965, .36), (-.70, .40), (-.62, .66), (-.93, .62)], INK, off=-.045, wall=PAINT_D, where=lambda f: f[b.Lp] == 0)
        b.cut('top', [(.20, -1.22), (.44, -1.12), (.44, -.90), (.20, -.98)], INK, off=-.025, wall=INK, where=lambda f: f[b.Lp] == b.pH)
        W2 = lambda f: b.styles[f[b.Ls]] is PAINTS
        b.swoosh('side', [(-.60, .50, .012), (.10, .47, .07), (.96, .60, .11)], PAINT2S, W2); b.swoosh('side', [(-.50, .42, .008), (.30, .39, .03), (.94, .44, .03)], Style('#ff2e9a', MATTE, .9), W2)
        b.swoosh('side', [(.92, .78, .02), (1.40, .86, .035), (1.95, .72, .09)], PAINT2S, W2)
        b.cut('top', [(0, -2.4), (.10, -2.4), (.045, -.4), (0, -.4)], PAINT2S, where=lambda f: f[b.Lp] in (0, b.pH) and W2(f))
        b.cut('top', [(0, .35), (.05, .35), (.05, .80), (0, .80)], PAINT2S, where=lambda f: f[b.Lp] == 0 and W2(f))
    guts(c, b); crash_frame(c, b); bay_kit(c, b, col='#ffc22e', bar='#e9e6f2', h=.25, z=-1.1); cabin(c, b, col='#e9e6f2', col2='#ff2e9a', cage='#5a5766', helmet='#29e0ff', stripe='#f4f7ff', suit='#ff2e9a', dx=.33, seatz=.40); headliner(c, b)
    c.piv.update(bumperF=[-.88, .30, -1.97], bumperR=[-.88, .36, 1.96], hood=[0, .86, b.cowl-.07], trunk=[0, .93, 1.87], lights=[0, .47, -2.35])
    c.part('lights')
    for s in c.both():
        q = [b.at_front(x, y)[0]+V((0, 0, .005)) for x, y in ((.33, .440), (.56, .462), (.79, .485))]
        for p, d in zip(q, q[1:]): f = V((p.z-d.z, 0, d.x-p.x)); f = f if f.z < 0 else -f; e = (p+d)/2; c.block(e.x, e.y, e.z, (d-p).length*.97, .022, .02, XENON, f, .9)
        if c.hi:
            for x in (.45, .68): p, n = b.at_front(x, .475); c.lens((x, .478, p.z+.014), (.25, .1, -1), .026, XENON, 8)
        q = [b.at_rear(x, .705)[0]+V((0, 0, -.018)) for x in (0, .28, .56, .79)]
        for p, d in zip(q, q[1:]): f = V((d.z-p.z, 0, p.x-d.x)); f = f if f.z > 0 else -f; e = (p+d)/2; c.block(e.x, .705, e.z, (d-p).length*.98, .034, .022, TAILL, f, .9)
    c.meta.update(lamps=[[-.58, .47, -2.36], [.58, .47, -2.36]], tails=[[-.55, .705, 2.36], [.55, .705, 2.36]])
    splitter(c, b, out=.06); skirt(c, b, out=.05); mirrors(c, b, -.12, w=.17, h=.085, arm=.11, y=.86)
    exhaust(c, .30, .315, 2.33, .046); exhaust(c, .42, .315, 2.33, .046)
    # slim lip on two posts
    m = c.part('spoiler', (0, .86, 2.2)); P = [(x, .905-.015*(x/.7)**2, 2.17-.10*(x/.7)**2) for x in ((0, .35, .72) if c.hi else (0, .72))]
    for s in c.both():
        c.sweep(P, [(0, 0, 1)]*len(P), [(0, 0), (.05, .018), (.17, .034), (.17, .022), (.05, -.006)], PAINTS)
        if c.hi: c.slab([(.40, .82, 2.16), (.40, .90, 2.17), (.40, .905, 2.27), (.40, .82, 2.26)], (.016, 0, 0), CARBON)
    m = c.part('extra', (0, 1.13, .62)); c.slab([(-.012, 1.12, .52), (-.012, 1.20, .68), (-.012, 1.20, .74), (-.012, 1.10, .80)], (.024, 0, 0), PAINT2S)
    if c.hi:
        c.part('bumperR')
        for x in (-.14, 0, .14): c.slab([(x-.006, .22, 2.08), (x-.006, .20, 2.33), (x-.006, .42, 2.33), (x-.006, .40, 2.12)], (.012, 0, 0), CARBON)
        plate(c, 2.39, .50, 1); c.part('shell')
        for s in c.both():
            for i in range(2): y = .44+i*.09; p, n = b.at_side(-.80, y); c.slab([(p.x-.045, y, -.95), (p.x-.045, y+.05, -.68), (p.x+.004, y+.045, -.69), (p.x+.004, y-.005, -.93)], (0, .012, 0), PAINT2S)
        for s in c.both('door'): p, n = b.at_side(.54, .72); c.block(p.x-.004, .72, .54, .15, .022, .014, CHROME, (1, 0, 0))
    b.finish(); wheels(c, 'split', rim='#8d8a9c', deep=.32, caliper='#ff2e9a', size=.775, nut='#e9e6f2')
    return c.done()

def switchblade(lo=False):
    """Flat wedge: the hood is a shovel between two fender pods, blade along the nose, wing like a table."""
    c = Car('switchblade', lo, r=.345, r2=.375, ww=.27, ww2=.37, track=1.66, zF=-1.36, zR=1.40); m = c.m
    R = [(0, .0, .95), (0, .5, 1.0), (0, 1.0, .995), (1, .34, 1.0), (1, .60, .985), (1, .86, .95), (1, 1.0, .90)]
    b = Body(c, side=(-1.90, 1.98), door=(-.69, .44), cowl=-.62, back=1.09, spacing=.31, archSeg=8, archGap=.032, roundF=9, roundR=9, bowF=.05, rows=R, smile=5, bumperRow=2, bumperRowR=3,
             nose=[(-2.40, .085), (-2.42, .10), (-2.43, .115), (-2.42, .13), (-2.40, .145), (-2.36, .165), (-2.30, .19)],
             tail=[(2.10, .24), (2.24, .28), (2.33, .36), (2.36, .48), (2.37, .60), (2.37, .72), (2.34, .82)],
             W=[(-1.90, .90), (-1.36, .925), (-.5, .90), (.4, .90), (1.4, .945), (1.98, .93)], bot=[(-1.9, .115), (0, .115), (1.4, .13), (2, .22)],
             belt=[(-1.90, .44), (-1.66, .67), (-1.36, .775), (-1.0, .745), (-.5, .715), (.4, .775), (1.3, .865), (1.98, .835)],
             deck=[(-2.3, .19), (-1.90, .285), (-1.36, .445), (-.62, .70), (1.09, .905), (2.34, .845)], crownP=7, shut=.70,
             roof=[(0, .985), (.5, .985)], roofW=[(0, .47), (.5, .45)], roofZ=(.06, .50), roofDrop=.05, roofCrown=.02, bulge=.0, headerBow=.03, headerBowR=.02, cowlBow=.10, backBow=.02,
             flareF=(.04, .20), flareR=(.055, .26), smooth=24, wellIn=.67, xcols={1: .10, 2: .30}, stripe=(0, 1))
    t = lambda f: f.calc_center_median().z; W2 = lambda f: b.styles[f[b.Ls]] is PAINTS
    b.window('front', [(0, .745), (.52, .745), (.385, .945), (0, .96)], 'glassF', where=lambda f: t(f) < .2, face=.05)
    b.window('rear', [(0, .90), (.42, .895), (.375, .955), (0, .965)], 'glassR', where=lambda f: t(f) > .48, face=.02)
    b.window('side', [(-.34, .775), (.43, .815), (.46, .945), (.08, .945)], 'glassRt')
    b.cut('front', [(.665, .50), (.89, .50), (.86, .60), (.665, .60)], INK, part='lights', off=-.03, wall=PAINT_D, under=.05, face=.02, lo=True)
    b.cut('rear', [(0, .60), (.88, .60), (.87, .755), (0, .755)], INK, part='lights', off=-.035, wall=PAINT_D, under=.05, face=.02, lo=True)
    if c.hi:
        b.cut('side', [(.52, .43), (.93, .40), (.93, .74), (.60, .70)], INK, part='shell', off=-.09, wall=PAINT_D, where=lambda f: f[b.Lp] == 0)
        b.cut('rear', [(0, .25), (.78, .25), (.72, .45), (0, .45)], INK, part='bumperR', off=-.07, wall=BLACK, face=.05)
        b.cut('side', [(-.67, .13), (.42, .13), (.42, .30), (-.67, .22)], PAINT2S); b.cut('side', [(-.60, .60), (.44, .50), (.44, .56), (-.60, .625)], PAINT2S, where=W2); b.cut('side', [(-.60, .55), (.44, .43), (.44, .46), (-.60, .565)], Style('#29e0ff', MATTE, .9), where=W2)
        for i in range(4): b.cut('top', [(.05, 1.26+i*.20), (.50, 1.22+i*.20), (.50, 1.32+i*.20), (.05, 1.36+i*.20)], INK, off=-.03, wall=INK, where=lambda f: f[b.Lp] == b.pT)
        b.cut('top', [(.69, -1.50), (.78, -1.50), (.78, -1.16), (.69, -1.16)], INK, off=-.02, wall=INK, where=lambda f: f[b.Lp] == 0)
    guts(c, b); crash_frame(c, b, core=False, front=False); cabin(c, b, col='#ff5a1e', col2='#f4f7ff', cage='#ff5a1e', helmet='#15111f', stripe='#ff5a1e', suit='#29e0ff', dx=.31, seatz=.13); headliner(c, b)
    if c.hi:
        m.part = 0; engine(c, .46, 1.52, w=.62, d=.72, h=.30, col='#ff5a1e', kind='stacks'); m.box(.9, .16, .5, STEEL, y=.24, z=-1.45, taper=(.8, .8)); m.cyl(.13, .5, Style('#ff5a1e', MATTE, .7), y=.30, z=-1.1, axis='x', seg=8)
    c.piv.update(bumperF=[-.92, .14, -1.90], bumperR=[-.92, .36, 1.98], hood=[0, .70, b.cowl-.07], trunk=[0, .90, 1.09], lights=[0, .53, -1.80])
    c.part('lights')
    for s in c.both():
        for i in range(2): x = .725+i*.095; p, n = b.at_front(x, .55); c.block(x, .55, p.z+.012, .082, .07, .02, XENON, (n.x*.5, .3, -1), .85)
        for i in range(3): x = .22+i*.26; p, n = b.at_rear(x, .677); c.block(x, .677, p.z-.034, .235, .095-.0*i, .035, TAILL, (0, 0, 1), .8)
    c.meta.update(lamps=[[-.77, .55, -1.84], [.77, .55, -1.84]], tails=[[-.5, .68, 2.38], [.5, .68, 2.38]])
    # the blade
    c.part('bumperF')
    for s in c.both():
        P, O = b.outline(2, 0, b.nf); n = len(P); hz = [INK, GOLD]
        c.sweep([(p.x, .075, p.z) for p in P], O, [(-.12, 0), (.10, 0), (.115, .008), (-.02, .062), (-.12, .062)], STEEL)
        if c.hi:
            for i in range(5): x = .08+i*.17; c.quad([(x, .080, -2.545+.02*(x/.9)**2), (x+.09, .080, -2.545+.02*(x/.9)**2), (x+.03, .132, -2.435+.02*(x/.9)**2), (x-.06, .132, -2.435+.02*(x/.9)**2)], GOLD, (0, 1, -1))
    skirt(c, b, out=.05, y=.10); mirrors(c, b, -.36, y=.80, w=.16, h=.07, arm=.12)
    wing(c, 1.98, 1.09, 1.84, chord=.36, st=PAINTS, plate=PAINT2S, stay=.24, foot=(2.10, .85), plates=(.36, .20), sx=.50, rake=.20, seg=2, th=.03)
    m = c.part('extra', (0, .98, .62)); m.box(.24, .13, .52, PAINT2S, y=.945, z=.66, taper=(.7, .55), bevel=.02 if c.hi else 0); m.box(.17, .07, .02, BLACK, y=.98, z=.435, rx=.5, skip=('+z',))
    for x in (0,): exhaust(c, 0, .50, 2.40, .05, both=False)
    exhaust(c, .135, .50, 2.40, .05)
    if c.hi:
        c.part('bumperR')
        for x in (-.45, -.15, .15, .45): c.slab([(x-.006, .17, 2.02), (x-.006, .15, 2.36), (x-.006, .43, 2.36), (x-.006, .40, 2.06)], (.012, 0, 0), CARBON)
        c.part('shell')
        for s in c.both(): p, n = b.at_side(.78, .56); c.slab([(p.x-.085, .555, .58), (p.x-.085, .575, .92), (p.x-.002, .575, .92), (p.x-.002, .555, .62)], (0, .014, 0), PAINT2S)
    b.finish(); wheels(c, 'fan', rim='#f4f7ff', deep=.14, caliper='#ff5a1e', size=.77)
    return c.done()

def tusk(lo=False):
    """Lifted pickup: knobbly tyres, tube bull bar and winch, roof lamps, open bed with a spare and a roll bar."""
    c = Car('tusk', lo, r=.50, ww=.36, track=1.72, zF=-1.55, zR=1.55, segLo=12); m = c.m
    R = [(0, .0, .95), (0, .5, .985), (0, 1.0, .99), (1, .35, .975), (1, .60, 1.0), (1, .86, .99), (1, 1.0, .95)]
    b = Body(c, side=(-2.22, 2.24), door=(-.90, .13), cowl=-.83, back=.34, spacing=.31, archSeg=8, archGap=.075, archUp=.03, roundF=4.5, roundR=7, bowF=.05, rows=R, bumperRow=3, bumperRowR=2, bed=True, trunk=False,
             nose=[(-2.36, .56), (-2.42, .62), (-2.45, .74), (-2.43, .86), (-2.42, .93), (-2.44, 1.08), (-2.36, 1.19)],
             tail=[(2.44, .60), (2.47, .66), (2.49, .74), (2.49, .84), (2.48, .96), (2.48, 1.12), (2.46, 1.21)],
             W=[(-2.22, .885), (-1.5, .91), (0, .905), (2.24, .90)], bot=[(-2.2, .56), (0, .53), (2.2, .60)],
             belt=[(-2.22, 1.215), (-1.5, 1.245), (-.8, 1.235), (.3, 1.235), (2.24, 1.225)], deck=[(-2.36, 1.19), (-1.9, 1.29), (-.83, 1.34), (.34, 1.30), (2.4, 1.225)],
             roof=[(-.4, 1.885), (0, 1.905), (.3, 1.89)], roofW=[(-.4, .665), (.3, .655)], roofZ=(-.40, .22), roofDrop=.06, bulge=.015, cowlBow=.08, backBow=.01, shut=.85, headerBowR=.01,
             flareF=(.03, .16), flareR=(.03, .16), crownP=3.0, xcols={1: .20, 2: .30}, stripe=(1, 2), bulges=[lambda x, z: .055*sm(1.6-abs(x)/.26)*sm((z+2.2)/.3)*sm((-.86-z)/.2)], hs=[0, .26, .40, .72, 1.0])
    t = lambda f: f.calc_center_median().z; W2 = lambda f: b.styles[f[b.Ls]] is PAINTS
    b.window('front', [(0, 1.365), (.66, 1.30), (.575, 1.825), (0, 1.85)], 'glassF', where=lambda f: t(f) < -.2, face=.2)
    b.window('rear', [(0, 1.38), (.60, 1.36), (.54, 1.80), (0, 1.82)], 'glassR', where=lambda f: t(f) > .15 and f.calc_center_median().y > 1.26, face=.1)
    b.window('side', [(-.62, 1.315), (.08, 1.315), (.06, 1.815), (-.33, 1.815)], 'glassRt')
    b.cut('front', [(0, .885), (.80, .885), (.82, 1.10), (0, 1.12)], INK, part='lights', off=-.045, wall=PAINT_D, under=.05, face=.1, lo=True)
    b.cut('rear', [(0, .76), (.66, .76), (.66, 1.21), (0, 1.21)], part='trunk', gap=.010, rim=.04, back=INSIDE, face=.1)
    b.cut('rear', [(.735, .84), (.86, .84), (.86, 1.17), (.735, 1.17)], INK, part='lights', off=-.02, wall=PAINT_D, under=.04, face=.05, lo=True)
    if c.hi:
        b.cut('front', [(0, .62), (.52, .62), (.58, .80), (0, .80)], part='bumperF', hole=True, depth=.06, wall=BLACK)
        b.cut('side', [(.335, .60), (.365, .60), (.365, 1.30), (.335, 1.30)], INK, off=-.02, wall=INK)
        b.cut('side', [(-.93, .90), (.33, .90), (.33, 1.05), (-.93, .98)], PAINT2S, where=W2); b.cut('side', [(.37, .905), (.95, .92), (1.18, 1.16), (.37, 1.055)], PAINT2S, where=W2)
        b.cut('side', [(1.02, .95), (1.10, .97), (1.32, 1.18), (1.24, 1.17)], Style('#ff8a1e', MATTE, .9), where=W2); b.cut('side', [(1.16, 1.0), (1.21, 1.03), (1.44, 1.185), (1.38, 1.182)], Style('#ff2e9a', MATTE, .9), where=W2)
    guts(c, b); crash_frame(c, b, core=False); bay_kit(c, b, col='#ff8a1e', bar='#ff8a1e', h=.36); cabin(c, b, col='#4a4458', col2='#ff8a1e', cage='#e9e6f2', helmet='#ff8a1e', stripe='#f4f7ff', suit='#29b8ff', dx=.36, seatz=-.22, back=.22); headliner(c, b)
    c.piv.update(bumperF=[-.92, .72, -2.22], bumperR=[-.90, .66, 2.24], hood=[0, 1.35, b.cowl-.07], trunk=[0, 1.21, 2.46], lights=[0, 1.0, -2.42])
    # bed: ribbed floor and walls, spare wheel, tool box
    m.part = 0; w = .72; z0, z1 = .40, 2.44; y = .82
    if c.hi:
        c.skin(lambda u, v: V((lerp(-w, w, u), y, lerp(z0, z1, v))), 2, 5, PLASTIC, (0, 1, 0)); c.quad([(-w, y, z0), (w, y, z0), (w, 1.25, z0), (-w, 1.25, z0)], PLASTIC, (0, 0, 1))
        for s in c.both():
            c.skin(lambda u, v: V((lerp(w, .755, v), lerp(y, 1.24, v), lerp(z0, z1, u))), 5, 1, PLASTIC, (-1, 0, 0)); m.box(.05, .035, 1.9, CARBON, x=.79, y=1.232, z=1.40)
            for i in range(2): m.box(.05, .012, 1.9, IRON, x=.18+i*.30, y=y, z=1.42, skip=('-y',))
        m.at(-.22, y+.02, 1.72, rz=math.pi/2); c.lathe([(0, .30), (.04, .47), (.26, .47), (.30, .30), (.20, .27), (.20, .10), (.24, .0)], 14, [TYRE, TYRE, TYRE, INK, ALLOY, ALLOY]); m.pop()
        m.box(1.36, .30, .34, PAINT2S, y=y, z=.60, bevel=.03); m.box(.10, .06, .02, CHROME, y=y+.18, z=.78)
        m.box(.30, .38, .18, Style('#d8342c', MATTE, .5), x=.50, y=y, z=1.05, bevel=.03); m.box(.10, .05, .08, INK, x=.50, y=y+.38, z=1.05)
    else: c.quad([(-w, 1.16, z0), (w, 1.16, z0), (w, 1.16, z1), (-w, 1.16, z1)], INK, (0, 1, 0))
    # lamps
    c.part('lights')
    for s in c.both():
        p, n = b.at_front(.66, .99); c.lens((.665, .99, p.z+.022), (.05, 0, -1), .098, HEADL, 10)
        if c.hi: p, n = b.at_front(.49, .99); c.block(.49, .99, p.z+.02, .09, .15, .03, AMBER)
        p, n = b.at_rear(.795, 1.0)
        for y1, st in ((1.10, TAILL), (.995, TAILL), (.89, AMBER)): c.block(.797, y1, p.z-.02, .10, .085, .035, st, (.1, 0, 1)) if c.hi or st is TAILL else None
    if c.hi:
        for i in range(5): m.box(.045, .19, .03, CHROME, x=-.32+i*.16, y=.905, z=-2.395, taper=(.8, 1), skip=('+z',))
    c.meta.update(lamps=[[-.66, .99, -2.47], [.66, .99, -2.47]], tails=[[-.80, 1.05, 2.52], [.80, 1.05, 2.52]])
    for i in (0, 1): overfender(c, b, i, PLASTIC, w=.085, h=.115, bolts=CHROME, t0=-2, t1=182)
    # bull bar and winch
    c.part('bumperF'); B = CHROME; r = .038
    for s in c.both():
        c.rod([(0, 1.13, -2.66), (.30, 1.13, -2.65), (.42, 1.02, -2.62), (.46, .60, -2.56), (.42, .56, -2.40)], r, B, 6); c.rod([(.44, .98, -2.61), (.78, .98, -2.54), (.86, .90, -2.40), (.86, .74, -2.30)], r*.8, B, 6)
        if c.hi: c.rod([(.18, 1.13, -2.655), (.18, .60, -2.58)], r*.8, B, 5)
    c.rod([(-.46, .62, -2.57), (.46, .62, -2.57)], r, B, 6)
    if c.hi:
        m.box(.40, .13, .14, IRON, y=.655, z=-2.56, bevel=.02); m.cyl(.055, .24, GOLD, y=.72, z=-2.62, axis='x', seg=8); m.box(.06, .08, .06, Style('#ff2e2e', MATTE, .6), y=.60, z=-2.66)
        m.box(1.1, .02, .34, STEEL, y=.55, z=-2.42, rx=-.35)
        c.part('bumperR'); m.box(1.70, .12, .12, CHROME, y=.62, z=2.545, bevel=.03); m.box(.10, .10, .14, IRON, y=.56, z=2.62); plate(c, 2.612, .635, 1)
        c.part('shell')
        for s in c.both():
            p, n = b.at_side(.02, 1.12); c.part('doorR' if s > 0 else 'doorL'); c.block(p.x-.004, 1.12, 0, .17, .04, .03, CHROME, (1, 0, 0)); m.part = 0
            c.rod([(.80, .52, -.86), (1.0, .46, -.78), (1.0, .46, .80), (.80, .52, .88)], .036, CHROME, 6); m.box(.13, .02, .60, CARBON, x=.98, y=.485, z=-.30)
            m.box(.30, .40, .02, INK, x=.86, y=.30, z=2.16)      # mud flaps
        # snorkel
        c.rod([(.84, 1.16, -1.05), (.90, 1.32, -.86), (.80, 1.86, -.50)], .045, PLASTIC, 6); m.box(.12, .15, .13, PLASTIC, x=.80, y=1.84, z=-.51, bevel=.03)
    m.part = 0
    for s in c.both():
        for z in (c.zF, c.zR):
            coil(c, (.60, .52, z+.13), (.50, .98, z+.08), .075, Style('#ff8a1e', MATTE, .8)); c.rod([(.30, .55, z-.22), (.66, .47, z)], .03, IRON, 4) if c.hi else None
    if c.hi:
        for z in (c.zF, c.zR): m.cyl(.06, 1.3, IRON, y=.50, z=z, axis='x', seg=6); m.ball(.15, IRON, y=.50, z=z, seg=7, rings=5)
    m = c.part('spoiler', (0, 1.25, .52))      # sports bar in the bed
    for s in c.both(): c.rod([(0, 1.80, .50), (.54, 1.80, .50), (.66, 1.68, .50), (.72, 1.24, .48)], .034, B, 6); c.rod([(.62, 1.70, .50), (.72, 1.24, 1.24)], .030, B, 6)
    m = c.part('extra', (0, 1.90, -.28)); m.box(1.24, .045, .09, INK, y=1.925, z=-.30)
    for i in range(5 if c.hi else 3): x = (i-2)*.245 if c.hi else (i-1)*.40; c.lens((x, 2.02, -.365), (0, 0, -1), .088, XENON, 9, ring=INK, depth=.09)
    mirrors(c, b, -.60, w=.17, h=.20, arm=.12, y=1.34); exhaust(c, .70, .50, 2.30, .06)
    b.finish(); wheels(c, 'eight', rim='#5a5766', lip='#ffc22e', deep=.18, caliper='#ff8a1e', size=.60, knob=.035, bolts=True, nut='#ff8a1e')
    return c.done()

def ballast(lo=False):
    """Armoured bank van: slab plates and rivets, slit windows, ram bumper, a real vault door at the back."""
    c = Car('ballast', lo, r=.46, ww=.38, track=1.84, zF=-1.72, zR=1.68, segLo=12); m = c.m
    R = [(0, .0, .97), (0, .5, 1.0), (0, 1.0, 1.0), (1, .33, 1.0), (1, .66, 1.0), (1, .90, 1.0), (1, 1.0, .975)]
    b = Body(c, side=(-2.42, 2.60), door=(-1.16, -.14), cowl=-1.62, back=2.60, spacing=.46, archSeg=7, archGap=.06, archUp=.03, roundF=8, roundR=14, bowF=.02, rows=R, bumperRow=3, bumperRowR=2, trunk=False, cowlStrip=.06,
             nose=[(-2.62, .42), (-2.68, .50), (-2.71, .62), (-2.70, .80), (-2.68, .98), (-2.60, 1.16), (-2.50, 1.26)],
             tail=[(2.66, .46), (2.68, .52), (2.69, .60), (2.69, .74), (2.69, .92), (2.69, 1.08), (2.68, 1.20)],
             W=[(-2.42, .94), (-1.7, 1.0), (2.60, 1.0)], bot=[(-2.4, .40), (0, .40), (2.6, .46)], belt=[(-2.42, 1.27), (-1.6, 1.36), (-1.1, 1.36), (2.6, 1.36)],
             deck=[(-2.5, 1.26), (-1.62, 1.44), (2.6, 1.40)], roof=[(-1.2, 2.30), (-.6, 2.38), (2.6, 2.38)], roofW=[(-1.2, .82), (-.4, .90), (2.6, .90)], roofZ=(-1.24, 2.62), roofDrop=.10, roofCrown=.02, bulge=0, cowlBow=.06, backBow=.0, headerBow=.04, headerBowR=0, shut=.98,
             flareF=(.03, .14), flareR=(.03, .14), smooth=22, crownP=4, hs=[0, .34, .62, .86, 1.0], gv=2)
    t = lambda f: f.calc_center_median().z; W2 = lambda f: b.styles[f[b.Ls]] is PAINTS; RIV = Style('#c9c5d6', METAL, .7)
    b.window('front', [(.05, 1.60), (.80, 1.58), (.74, 2.08), (.05, 2.12)], 'glassF', where=lambda f: t(f) < -1.0, face=.2, seal=.03)
    b.window('side', [(-1.05, 1.52), (-.24, 1.52), (-.24, 2.02), (-.86, 2.02)], 'glassRt', seal=.03)
    b.cut('front', [(.58, .84), (.90, .84), (.90, 1.10), (.58, 1.10)], INK, part='lights', off=-.05, wall=PAINT_D, under=.05, face=.1, lo=True)
    b.cut('rear', [(0, .62), (.72, .62), (.72, 2.12), (0, 2.12)], part='trunk', gap=.012, rim=.06, back=STEEL, face=.1)
    b.cut('rear', [(.80, .66), (.93, .66), (.93, 1.12), (.80, 1.12)], INK, part='lights', off=-.02, wall=PAINT_D, under=.04, face=.05, lo=True)
    if c.hi:
        b.cut('front', [(0, .84), (.50, .84), (.50, 1.12), (0, 1.12)], INK, off=-.05, wall=BLACK, face=.1)
        b.cut('side', [(-1.13, 1.12), (2.7, 1.12), (2.7, 1.27), (-1.0, 1.27)], PAINT2S, where=W2); b.cut('side', [(-2.5, 1.12), (-1.19, 1.12), (-1.19, 1.27), (-2.5, 1.20)], PAINT2S, where=W2)
        for z in (.30, 1.25): b.window('side', [(z, 1.72), (z+.52, 1.72), (z+.52, 1.86), (z, 1.86)], 'glassRt' if z < 1 else 'glassR', seal=.045)
    guts(c, b, col=IRON); crash_frame(c, b, core=False); bay_kit(c, b, col='#7dff6a', bar='#c9c5d6', h=.36, z=-2.02)
    cabin(c, b, col='#3a3550', col2='#7dff6a', cage=None, helmet='#7dff6a', stripe='#15111f', suit='#5a5766', dx=.46, seatz=-.52, back=-.10, yf=.62); headliner(c, b)
    c.piv.update(bumperF=[-1.0, .62, -2.42], bumperR=[-1.0, .56, 2.60], hood=[0, 1.44, b.cowl-.06], trunk=[0, 2.12, 2.66], lights=[0, .97, -2.68], glassR=[0, 1.8, 1.5])
    m.part = 0
    if c.hi:     # strong room: steel walls, shelves of gold, cash crates
        for s in c.both(): c.skin(lambda u, v: V((.86, lerp(.60, 2.26, v), lerp(-.06, 2.60, u))), 3, 1, IRON, (-1, 0, 0))
        c.quad([(-.86, .60, -.06), (.86, .60, -.06), (.86, 2.26, -.06), (-.86, 2.26, -.06)], IRON, (0, 0, 1)); c.quad([(-.86, .605, -.06), (.86, .605, -.06), (.86, .605, 2.62), (-.86, .605, 2.62)], STEEL, (0, 1, 0)); BAR = Style('#ffc22e', METAL, .9)
        for s in c.both():
            m.box(.42, .04, 1.3, STEEL, x=.62, y=1.22, z=1.70); m.box(.42, .40, .46, Style('#3f7a44', MATTE, .3), x=.60, y=.61, z=1.95, bevel=.02)
            for k in range(3): m.box(.11, .075, .26, BAR, x=.50+k*.14, y=1.26, z=2.20, taper=(.7, .9), skip=('-y',))
            for k in range(2): m.box(.11, .075, .26, BAR, x=.57+k*.14, y=1.335, z=2.20, taper=(.7, .9), skip=('-y',))
        for k in range(4): m.box(.15, .10, .36, BAR, x=-.27+k*.18, y=.61, z=2.18, taper=(.7, .9), skip=('-y',))
        for k in range(3): m.box(.15, .10, .36, BAR, x=-.18+k*.18, y=.71, z=2.18, taper=(.7, .9), skip=('-y',))
    # vault door
    m = c.part('trunk'); m.push(Matrix.Translation((0, 1.36, 2.655)) @ Matrix.Rotation(-math.pi/2, 4, 'Y')); k = 20 if c.hi else 10; V1 = Style('#b7b3c6', METAL, .85); V2 = Style('#ffc22e', METAL, .85)
    c.lathe([(0, .60), (.055, .60), (.075, .56), (.075, .50), (.045, .48), (.045, .30), (.10, .24), (.12, .10), (.12, 0)] if c.hi else [(0, .60), (.075, .56), (.05, .30), (.10, 0)], k, [IRON, V1, V1, INK, V1, V2, V1, V1] if c.hi else V1)
    if c.hi:
        for i in range(10): a = 2*math.pi*(i+.5)/10; m.cyl(.026, .035, V2, x=.085, y=.53*math.sin(a), z=.53*math.cos(a), axis='x', seg=6)
        c.lathe([(.17, .275), (.20, .30), (.23, .275), (.20, .25), (.17, .275)], 14, CHROME); m.cyl(.05, .14, CHROME, x=.17, axis='x', seg=8)
        for i in range(4): a = math.pi*i/4+.3; c.rod([(.20, .37*math.sin(a), .37*math.cos(a)), (.20, -.37*math.sin(a), -.37*math.cos(a))], .017, CHROME, 5, True)
    m.pop()
    if c.hi:
        for s in c.both():
            for y in (.80, 1.90): m.box(.16, .12, .05, IRON, x=.64, y=y, z=2.685, bevel=.012)
    # riveted armour belts
    m.part = 0
    if c.hi:
        for s in c.both():
            for y, zz in ((2.20, [-.6+i*.40 for i in range(9)]), (1.315, [.1+i*.42 for i in range(6)])):
                for z in zz: p, n = b.at_side(z, y); c.block(p.x-.003, y, z, .045, .045, .018, RIV, n, .6)
            for z in (-.10, 1.0, 2.10): p0, p1 = b.at_side(z, 1.42)[0], b.at_side(z, 2.24)[0]; c.sweep([p0, p1], [(1, 0, 0)]*2, [(-.01, -.045), (.022, -.035), (.022, .035), (-.01, .045)], PAINTS, ups=[(0, 0, 1)]*2)
            p, n = b.at_side(-.24, 1.30); c.part('doorR' if s > 0 else 'doorL'); c.block(p.x-.004, 1.42, -.24, .13, .05, .04, CHROME, (1, 0, 0)); m.part = 0
            m.box(.26, .05, .86, CARBON, x=1.0, y=.40, z=-.66, bevel=.012)
        for i in range(6): m.box(.05, .27, .04, STEEL, x=-.40+i*.16, y=.845, z=-2.645, skip=('+z',))
    for i in (0, 1): overfender(c, b, i, PLASTIC, w=.08, h=.10, bolts=RIV, t0=-4, t1=184)
    # ram bumper
    m = c.part('bumperF'); w = 1.02; c.sweep([(-w, .44, -2.60), (-w*.80, .44, -2.76), (0, .44, -2.82), (w*.80, .44, -2.76), (w, .44, -2.60)], [(-.7, 0, -.7), (-.2, 0, -1), (0, 0, -1), (.2, 0, -1), (.7, 0, -.7)], [(-.10, 0), (.06, 0), (.10, .10), (.10, .22), (.04, .32), (-.10, .32)], STEEL)
    if c.hi:
        for i in range(6): x = -.75+i*.30; c.quad([(x-.05, .53, -2.925+.045*abs(x)), (x+.05, .53, -2.925+.045*abs(x)), (x+.12, .67, -2.925+.045*abs(x)), (x+.02, .67, -2.925+.045*abs(x))], INK, (0, 0, -1))
        for s in c.both(): m.box(.10, .50, .10, IRON, x=.46, y=.52, z=-2.78, bevel=.02)
        m.cyl(.035, .92, IRON, y=1.0, z=-2.80, axis='x', seg=6); m = c.part('bumperR'); m.box(1.9, .16, .14, STEEL, y=.44, z=2.76, bevel=.03)
        for i in range(6): m.box(.13, .165, .02, INK, x=-.80+i*.32, y=.438, z=2.832)
        plate(c, 2.70, .47, 1) if False else None
    c.part('lights')
    for s in c.both():
        p, n = b.at_front(.74, .97); c.lens((.74, .97, p.z+.02), (0, 0, -1), .105, HEADL, 10)
        p, n = b.at_rear(.865, .9)
        for y, st in ((1.03, TAILL), (.89, TAILL), (.75, AMBER)): c.block(.865, y, p.z-.02, .10, .11, .035, st, (0, 0, 1)) if c.hi or st is TAILL else None
        if c.hi: markers(c, [(.72, 2.30, -1.20)], face=(0, .2, -1)); markers(c, [(.80, 2.30, 2.635)], TAILL, face=(0, .2, 1))
    c.meta.update(lamps=[[-.74, .97, -2.74], [.74, .97, -2.74]], tails=[[-.87, .96, 2.72], [.87, .96, 2.72]])
    m = c.part('extra', (0, 2.40, -.7)); m.box(1.10, .06, .22, INK, y=2.385, z=-.72, bevel=.015 if c.hi else 0)
    for s in c.both(): c.m.push(Matrix.Translation((.40, 2.44, -.72)) @ Matrix.Rotation(math.pi/2, 4, 'Z')); c.lathe([(0, .10), (.10, .10), (.15, .06)], 9 if c.hi else 6, Style('#ffab2a', GLOW, .5, .7)); c.disc(.15, .06, 9 if c.hi else 6, Style('#ffab2a', GLOW, .5, .7)); m.pop()
    m = c.part('spoiler', (0, 2.38, 1.2)); m.box(.80, .10, .70, PAINT2S, y=2.385, z=1.10, bevel=.03 if c.hi else 0, taper=(.9, .9))    # roof hatch
    if c.hi: c.rod([(-.2, 2.48, 1.32), (-.2, 2.54, 1.30), (.2, 2.54, 1.30), (.2, 2.48, 1.32)], .018, CHROME, 5)
    mirrors(c, b, -1.05, w=.13, h=.30, arm=.12, y=1.62, st=PLASTIC); exhaust(c, .94, .40, 1.05, .05, L=.5)
    b.finish(); wheels(c, 'truck', rim='#8d8a9c', lip='#c9c5d6', deep=.15, caliper='#7dff6a', size=.66, bolts=True)
    return c.done()

def lastsupper(lo=False):
    """Ice-cream truck gone wrong: slammed, whitewalls, striped awnings, and a giant glowing cone on the roof."""
    c = Car('lastsupper', lo, r=.40, ww=.32, track=1.74, zF=-1.55, zR=1.50); m = c.m
    R = [(0, .0, .95), (0, .5, 1.0), (0, 1.0, 1.0), (1, .30, .995), (1, .62, 1.0), (1, .88, .99), (1, 1.0, .965)]
    b = Body(c, side=(-2.10, 2.30), door=(-1.02, -.10), cowl=-1.50, back=2.30, spacing=.46, archSeg=7, archGap=.045, roundF=2.8, roundR=3.6, bowF=.05, rows=R, bumperRow=2, trunk=False, cowlStrip=.06,
             nose=[(-2.40, .24), (-2.47, .32), (-2.51, .43), (-2.52, .58), (-2.50, .76), (-2.42, .96), (-2.28, 1.09)],
             tail=[(2.46, .30), (2.53, .36), (2.56, .44), (2.57, .62), (2.57, .82), (2.56, 1.02), (2.53, 1.14)],
             W=[(-2.10, .90), (-1.5, .97), (0, .98), (2.30, .96)], bot=[(-2.1, .24), (0, .22), (2.3, .28)], belt=[(-2.10, 1.12), (-1.5, 1.20), (-1.0, 1.20), (2.3, 1.20)],
             deck=[(-2.3, 1.09), (-1.50, 1.30), (2.3, 1.24)], roof=[(-1.2, 2.36), (-.4, 2.50), (1.6, 2.50), (2.5, 2.40)], roofW=[(-1.2, .78), (-.3, .86), (2.5, .84)], roofZ=(-1.12, 2.40), roofDrop=.17, roofCrown=.05, bulge=.05, cowlBow=.18, backBow=.10, headerBow=.12, headerBowR=.06, shut=.97,
             flareF=(.03, .18), flareR=(.03, .18), smooth=50, crownP=2.6, gv=3, hr=[0, .40, .72, .90, 1.0], lower2=3)
    t = lambda f: f.calc_center_median().z; y_ = lambda f: f.calc_center_median().y; W2 = lambda f: b.styles[f[b.Ls]] is PAINTS; CREAM = Style('#fff3dc', MATTE, .8); PINK = Style('#ff5fa8', MATTE, .8)
    b.window('front', [(0, 1.40), (.80, 1.34), (.70, 2.12), (0, 2.18)], 'glassF', where=lambda f: t(f) < -.9, face=.2, seal=.03)
    b.window('side', [(-.93, 1.34), (-.18, 1.34), (-.18, 2.10), (-.76, 2.10)], 'glassRt', seal=.03)
    b.cut('rear', [(0, .62), (.64, .62), (.64, 2.08), (0, 2.12)], part='trunk', gap=.010, rim=.05, back=INSIDE, face=.1); b.window('rear', [(0, 1.44), (.50, 1.44), (.50, 1.96), (0, 1.99)], 'glassR', face=.1, seal=.03)
    if c.hi:
        # serving hatch: warm light inside, counter, awning
        b.cut('side', [(.22, 1.26), (1.62, 1.26), (1.62, 2.02), (.22, 2.02)], Style('#ffd9a0', GLOW, .3, .10), off=-.10, wall=CREAM, face=.2)
        b.cut('front', [(0, .60), (.40, .60), (.46, .90), (0, .96)], INK, off=-.03, wall=CHROME, face=.1)
        b.cut('front', [(0, .29), (.52, .29), (.60, .41), (0, .42)], part='bumperF', hole=True, depth=.05, wall=BLACK)
        # scalloped two-tone and sprinkles
        for i in range(11): z = -2.0+i*.40; b.cut('side', [(z-.19, .72), (z+.19, .72), (z+.15, .64), (z+.07, .585), (z-.07, .585), (z-.15, .64)], PAINTS, where=lambda f: b.styles[f[b.Ls]] is PAINT2S)
        rnd = random.Random(7); cols = [Style(h, MATTE, .8) for h in ('#ff2e9a', '#29e0ff', '#ffc22e', '#7dff6a')]
        for i, (z, y) in enumerate([(.36, 1.02), (.62, .92), (.86, 1.08), (1.12, .95), (1.98, 1.66), (2.10, 1.40), (1.86, 1.98), (2.02, 1.06), (.05, 1.62), (.06, 1.98), (1.42, 1.07)]): a = rnd.uniform(0, 3); dx, dy = .055*math.cos(a), .055*math.sin(a); ex, ey = -.016*math.sin(a), .016*math.cos(a); b.cut('side', [(z-dx-ex, y-dy-ey), (z+dx-ex, y+dy-ey), (z+dx+ex, y+dy+ey), (z-dx+ex, y-dy+ey)], cols[i % 4], where=W2)
    guts(c, b); crash_frame(c, b, core=False); bay_kit(c, b, col='#ff5fa8', bar='#4de8c2', h=.30, z=-1.80); cabin(c, b, col='#ff5fa8', col2='#4de8c2', cage=None, helmet='#ff5fa8', stripe='#fff3dc', suit='#fff3dc', dx=.44, seatz=-.42, back=-.04, yf=.40, passenger=False); headliner(c, b)
    c.piv.update(bumperF=[-.96, .36, -2.10], bumperR=[-.94, .38, 2.30], hood=[0, 1.30, b.cowl-.06], trunk=[0, 2.10, 2.50], lights=[0, .78, -2.48])
    m.part = 0
    if c.hi:      # the shop: freezers, tubs of ice cream
        c.quad([(-.88, .40, -.02), (.88, .40, -.02), (.88, 2.3, -.02), (-.88, 2.3, -.02)], CREAM, (0, 0, 1)); c.quad([(-.88, .40, -.02), (.88, .40, -.02), (.88, .40, 2.5), (-.88, .40, 2.5)], PLASTIC, (0, 1, 0))
        for s in c.both():
            c.quad([(.86, .40, -.02), (.86, .40, 2.44), (.86, 1.22, 2.44), (.86, 1.22, -.02)], CREAM, (-1, 0, 0)); m.box(.46, .62, 1.5, Style('#4de8c2', MATTE, .6), x=.60, y=.41, z=1.55, bevel=.03)
            for i, h in enumerate(('#ff5fa8', '#fff3dc', '#7a4a32')): m.cyl(.13, .08, Style(h, MATTE, .5), x=.58, y=1.03, z=1.12+i*.40, seg=8)
    # chrome grin, lamps
    c.part('lights')
    for s in c.both():
        p, n = b.at_front(.66, .80); c.lens((.665, .80, p.z+.0), (.32, .05, -1), .118, HEADL, 12, depth=.12)
        if c.hi: p, n = b.at_front(.67, .575); c.lens((.68, .575, p.z+.0), (.32, 0, -1), .052, AMBER, 8)
        for y, r in (((1.00, .062), (.82, .075), (.65, .05)) if c.hi else ((.85, .09),)): p, n = b.at_rear(.76, y); c.lens((.77, y, p.z-.0), (.25, 0, 1), r, TAILL if y > .7 else AMBER, 9, bulge=.3)
    c.meta.update(lamps=[[-.67, .80, -2.44], [.67, .80, -2.44]], tails=[[-.77, .86, 2.56], [.77, .86, 2.56]])
    m.part = 0
    if c.hi:
        for i in range(3): y = .67+i*.09; P = [(x, y, b.at_front(x, y)[0].z+.02) for x in (0, .22, .40)]; c.sweep([(-x, a, d) for x, a, d in P[:0:-1]]+P, [(0, 0, -1)]*5, [(-.02, 0), (.02, .004), (.02, .024), (-.02, .028)], CHROME)
        c.part('hood'); m.ball(.05, CHROME, y=1.20, z=-2.16, seg=7, rings=5, sy=.8, sz=1.8)
        m.part = 0
        for s in c.both():
            z0, z1 = .16, 1.68; n = 8; p, q = b.at_side(.9, 2.06)
            for i in range(n):       # awning
                a, d = lerp(z0, z1, i/n), lerp(z0, z1, (i+1)/n); st = PAINT2S if i % 2 else CREAM; c.quad([(p.x-.02, 2.07, a), (p.x-.02, 2.07, d), (p.x+.30, 1.90, d), (p.x+.30, 1.90, a)], st, (.4, 1, 0)); c.quad([(p.x-.02, 2.055, a), (p.x-.02, 2.055, d), (p.x+.30, 1.885, d), (p.x+.30, 1.885, a)], st, (-.4, -1, 0)); c.quad([(p.x+.30, 1.90, a), (p.x+.30, 1.90, d), (p.x+.31, 1.84, (a+d)/2+(d-a)*.3), (p.x+.31, 1.84, (a+d)/2-(d-a)*.3)], st, (1, 0, 0)); c.quad([(p.x+.30, 1.90, a), (p.x+.30, 1.90, d), (p.x+.305, 1.84, (a+d)/2+(d-a)*.3), (p.x+.305, 1.84, (a+d)/2-(d-a)*.3)], st, (-1, 0, 0))
            q = b.at_side(.9, 1.24)[0]; m.box(.22, .035, 1.46, CHROME, x=q.x+.07, y=1.225, z=.92, bevel=.01); c.block(q.x-.075, 1.94, .92, 1.30, .05, .02, Style('#ffd27a', GLOW, .3, .55), (1, 0, 0), .9)
            for i, h in enumerate(('#ff5fa8', '#ffc22e', '#4de8c2')):       # ice lollies on the menu
                z = .50+i*.26; X = q.x-.08; c.block(X, 1.60, z, .13, .24, .02, Style(h, GLOW, .5, .22), (1, 0, 0), .8); c.block(X, 1.43, z, .03, .10, .012, Style('#e8c890', MATTE, .2), (1, 0, 0), .9)
            c.part('doorR' if s > 0 else 'doorL'); p, n = b.at_side(-.22, 1.10); c.block(p.x-.004, 1.10, -.24, .15, .035, .03, CHROME, (1, 0, 0)); m.part = 0
    for part, d in (('bumperF', -1), ('bumperR', 1)): splitter(c, b, st=CHROME, out=.05, th=.10, part=part, d=d, k=2, dy=-.05, back=.04)
    if c.hi: c.part('bumperR'); plate(c, 2.60, .50, 1)
    skirt(c, b, st=PAINT2S, out=.045, th=.05); mirrors(c, b, -1.0, w=.13, h=.20, arm=.12, y=1.44, st=CHROME)
    if c.hi:
        for s in c.both(): c.rod([(.88, .30, 1.95), (1.02, .34, 2.10), (1.02, .50, 2.62), (1.02, .62, 2.74)], .05, CHROME, 8)
    c.meta['exhaust'] = [[-1.02, .62, 2.78], [1.02, .62, 2.78]]
    # the cone, leaning back into the wind
    m = c.part('extra', (0, 2.52, .55)); m.at(0, 2.50, .55, rx=.16); k = 14 if c.hi else 8; WAF = Style('#ffa348', GLOW, .3, .26); WAF2 = Style('#e8742a', GLOW, .3, .20); IC = Style('#ff5fa8', GLOW, .5, .30); IC2 = Style('#fff0e0', GLOW, .5, .30); up = lambda prof, sg, st, ph=0: (m.push(Matrix.Rotation(math.pi/2, 4, 'Z')), c.lathe(prof, sg, st, ph), m.pop())
    m.box(.70, .08, .70, CHROME, y=-.03, z=0, bevel=.03 if c.hi else 0)
    n = 5 if c.hi else 1; up([(lerp(.0, .86, i/n), lerp(.12, .43, i/n)) for i in range(n+1)], k, [WAF if i % 2 == 0 else WAF2 for i in range(n)] if c.hi else WAF)
    if c.hi:
        for i in range(7): a = 2*math.pi*i/7; c.rod([(.125*math.cos(a), .02, .125*math.sin(a)), (.28*math.cos(a+.45), .42, .28*math.sin(a+.45)), (.44*math.cos(a+.9), .85, .44*math.sin(a+.9))], .014, WAF2, 3)
    up([(.84, .46), (.90, .50), (.97, .48)], k, WAF2); up([(.94, .46), (1.06, .52), (1.24, .47), (1.34, .36)], k, IC); up([(1.32, .38), (1.42, .42), (1.56, .36), (1.66, .24)], k, IC2, .2); up([(1.64, .25), (1.72, .27), (1.84, .20), (2.0, .06), (2.06, 0)] if c.hi else [(1.64, .25), (2.0, 0)], k, IC, .1)
    if c.hi:
        for i in range(12):
            a = i*2.4; y, r = ((1.14, .505), (1.47, .405), (1.24, .475))[i % 3]; c.block(r*math.cos(a), y, r*math.sin(a), .10, .032, .03, Style(('#29e0ff', '#ffc22e', '#7dff6a', '#f4f7ff')[i % 4], GLOW, .5, .5), (math.cos(a), .2, math.sin(a)), .8, rz=a*3)
        c.rod([(.10, 1.78, -.05), (.34, 2.16, -.20)], .045, Style('#c8783a', GLOW, .3, .2), 6, True)
    m.pop()
    m = c.part('spoiler', (0, 2.45, 2.2)); wing(c, 2.18, 2.62, 1.50, chord=.30, st=PAINT2S, plate=PINK, stay=.16, foot=(2.25, 2.42), plates=(.28, .14), seg=2)
    if c.hi:      # jingle horns
        m.part = 0
        for s in c.both(): m.push(Matrix.Translation((.42, 2.60, -.62)) @ Matrix.Rotation(math.pi/2, 4, 'Y')); c.lathe([(-.20, .045), (0, .05), (.16, .14)], 9, CREAM); c.disc(.10, .11, 9, INK); m.pop(); m.box(.05, .12, .08, INK, x=.42, y=2.46, z=-.58)
    b.finish(); wheels(c, 'star', rim='#fff3dc', lip='#ffffff', deep=.26, caliper='#4de8c2', size=.66, wall='#fff3dc', nut='#ff5fa8')
    return c.done()

def dunerat(lo=False):
    """Open tube-frame buggy: everything that is usually hidden is on show."""
    c = Car('dunerat', lo, r=.42, r2=.47, ww=.27, ww2=.40, track=1.68, zF=-1.25, zR=1.25, segLo=12); m = c.m; hi = c.hi; TB = PAINT2S; R = .030; tx = c.tx
    def tubes(L, r=R, st=TB, seg=6):
        for s in c.both():
            for p in L: c.rod(p, r, st, seg)
    m.part = 0; MH = (.50, 1.60, .30); FH = (.46, 1.53, -.36); FB = (.44, .86, -.92); NO = (.24, .62, -1.72); LO = (.50, .40, -.80); LR = (.50, .40, .62); RT = (.40, 1.02, 1.46); RB = (.36, .56, 1.60)
    tubes([[(.50, .42, .36), (.62, .95, .34), MH], [MH, FH, (.60, 1.00, -.72), FB, NO], [NO, LO, LR, RB], [MH, (.44, 1.28, .90), RT, RB], [(.62, .95, .34), (.60, .84, -.66), FB]])
    tubes([[(.62, .95, .34), RT], [LO, (.60, .84, -.66)], [(.61, .92, .30), LO], [LR, (.44, 1.28, .90)]] if hi else [], R*.8)
    for a in ([(.50, 1.60, .30), (.46, 1.53, -.36), (.40, 1.02, 1.46), (.24, .62, -1.72)] if hi else [(.50, 1.60, .30)]): c.rod([(-a[0], a[1], a[2]), a], R, TB, 6)
    if hi: c.rod([(-.50, 1.58, .30), (.50, 1.0, .33)], R*.8, TB, 5); c.rod([(-.46, 1.52, -.34), (.50, 1.59, .28)], R*.7, TB, 5)
    # floor pan and skid plate
    c.slab([(-.50, .36, -.95), (.50, .36, -.95), (.50, .36, .70), (-.50, .36, .70)], (0, .05, 0), CARBON); c.slab([(-.50, .37, -.95), (.50, .37, -.95), (.22, .56, -1.74), (-.22, .56, -1.74)], (0, .025, 0), STEEL)
    # suspension: arms, long red springs
    for s in c.both():
        for zc, r, w, inn, top in ((c.zF, c.r, c.ww, (.24, .50), (.36, .98, -1.10)), (c.zR, c.r2, c.ww2, (.34, .48), (.44, 1.22, 1.02))):
            hx = tx-w*.40; c.rod([(inn[0], inn[1], zc-.22), (hx, r-.05, zc)], .022, STEEL, 4); c.rod([(inn[0], inn[1], zc+.22), (hx, r-.05, zc)], .022, STEEL, 4); coil(c, (hx-.10, r+.0, zc), top, .075, Style('#ff2e2e', MATTE, .85), seg=8 if hi else 4, n=6)
            if hi: c.rod([(inn[0], inn[1]+.18, zc), (hx, r+.10, zc)], .018, STEEL, 4); c.rod([(.12, inn[1]+.02, zc), (hx, r, zc)], .028, IRON, 5)
    # engine: flat block, velocity stacks, twin megaphones
    if hi:
        m.box(.46, .30, .52, IRON, y=.50, z=1.06, bevel=.03); m.box(.30, .10, .44, ALLOY, y=.80, z=1.04, bevel=.02); FIN = Style('#c9c5d6', MATTE, .6)
        for s in c.both():
            for i in range(3): m.box(.16, .19, .030, FIN, x=.29, y=.56, z=.90+i*.14)
            m.cyl(.085, .36, Style('#ff2e9a', MATTE, .7), x=.30, y=.655, z=1.05, axis='z', seg=8)
            for z in (.92, 1.12): m.cyl(.035, .15, CHROME, x=.10, y=.90, z=z, r2=.066, seg=8, caps=False); m.cyl(.030, .13, INK, x=.10, y=.905, z=z, r2=.055, seg=8)
            c.rod([(.30, .56, .98), (.46, .48, 1.16), (.40, .58, 1.52), (.30, .80, 1.74)], .040, CHROME, 7); m.push(Matrix.Translation((.27, .875, 1.83)) @ Matrix.Rotation(-math.pi/2, 4, 'Y') @ Matrix.Rotation(.55, 4, 'Z')); c.lathe([(-.16, .045), (.10, .085), (.08, .066)], 9, CHROME); c.disc(.06, .068, 9, BLACK); m.pop()
        m.box(.70, .34, .06, IRON, y=.98, z=.52, rx=-.12); m.box(.62, .27, .02, INK, y=1.015, z=.565, rx=-.12); m.cyl(.13, .02, ALLOY, y=1.15, z=.585, axis='z', seg=9); m.box(.22, .20, .16, Style('#2f6bff', MATTE, .5), x=.0, y=.42, z=.60)
    else: m.box(.60, .52, .60, IRON, y=.46, z=1.06)
    c.meta['exhaust'] = [[-.27, .93, 1.92], [.27, .93, 1.92]]
    # seats, driver, dash
    if hi:
        zs = -.02; ys = .43
        for x in (-.25, .25): seat(c, x, ys, zs, '#15111f' if x > 0 else '#ff8a1e', '#29e0ff', s=.98)
        driver(c, -.25, ys+.09, zs-.02, suit='#29b8ff', helmet='#ff8a1e', stripe='#f4f7ff', s=.98, wheel=(0, .36, -.47)); wheel_ring(c, -.25, ys+.46, zs-.49)
        m.box(.98, .13, .16, CARBON, y=.88, z=-.66, taper=(.95, .6)); c.block(-.25, .965, -.585, .26, .07, .02, Style('#29e0ff', GLOW, .5, .4), (0, .3, 1)); c.rod([(.05, .42, -.30), (.05, .74, -.34)], .018, STEEL, 4, True); m.ball(.035, Style('#ff2e9a', MATTE, .9), x=.05, y=.75, z=-.34, seg=6, rings=4)
    else: m.box(.80, .55, .40, INK, y=.45, z=.02); m.ball(.16, Style('#ff8a1e', MATTE, .9), x=-.25, y=1.22, z=-.02, seg=6, rings=4)
    # fibreglass panels. hood = nose cone
    def nose_(u, v):
        z = lerp(-1.80, -.72, v); w = lerp(.25, .56, sm(v)); y0 = lerp(.60, .84, v); yt = lerp(.70, 1.07, v**.75); x = u*2-1; a = abs(x); q = min(1, a/.72); return V((math.copysign(w*(q if a <= .72 else 1), x) if x else 0, (yt+.05*(1-q*q)) if a <= .72 else lerp(yt, y0, (a-.72)/.28), z-.05*(1-q*q)*(1-v)))
    st_ = lambda f: PAINT2S if abs(f.calc_center_median().x) < .085 else None
    m = c.part('hood', (0, 1.08, -.72)); c.skin(nose_, 10 if hi else 4, 5 if hi else 1, PAINTS, (0, 1, 0), None)
    if hi:
        c.skin(lambda u, v: nose_(u, v)-V((0, .02, 0)), 6, 2, INSIDE, (0, -1, 0)); c.quad([tuple(nose_(u, 0)) for u in (0, .14, .3, .5, .7, .86, 1)], PAINT2S, (0, 0, -1)); m.box(.30, .06, .26, PAINT2S, y=1.055, z=-1.02, taper=(.8, .5), rx=.22); m.box(.22, .035, .02, BLACK, y=1.055, z=-1.155)
        for s in c.both(): c.sweep([tuple(nose_(.5+.5*.50, v)+V((0, .002, 0))) for v in (.05, .5, .97)], [(1, 0, 0)]*3, [(-.05, 0), (.05, 0), (.05, .008), (-.05, .008)], PAINT2S)
    # doors: vinyl side panels with a number board
    for s in c.both('door', (.62, .70, -.70)):
        z = [-.70, -.20, .32]; P = lambda u, v: V((lerp(.535, .655-.02*u, v), lerp(.44, lerp(.83, .925, u), v), lerp(-.74, .32, u))); c.skin(P, 4 if hi else 1, 3 if hi else 1, PAINTS, (1, 0, 0)); c.skin(lambda u, v: P(u, v)-V((.025, 0, 0)), 2, 1, INSIDE, (-1, 0, 0))
        if hi:
            e = V((.006, 0, 0)); c.quad([P(.42, .16)+e, P(.86, .14)+e, P(.86, .88)+e, P(.42, .86)+e], PAINT2S, (1, 0, 0)); e2 = e*1.8; c.quad([P(.50, .30)+e2, P(.58, .28)+e2, P(.80, .74)+e2, P(.72, .74)+e2], INK, (1, 0, 0)); c.quad([P(.50, .72)+e2, P(.50, .60)+e2, P(.79, .60)+e2, P(.79, .74)+e2], INK, (1, 0, 0))
            c.quad([P(.06, .30)+e, P(.36, .16)+e, P(.36, .34)+e, P(.10, .52)+e], Style('#ff2e9a', MATTE, .9), (1, 0, 0))
    # roof panel (extra) with lamp bar, rear deck (trunk) and wing (spoiler)
    m = c.part('extra', (0, 1.62, -.36)); c.skin(lambda u, v: V((lerp(-1, 1, u)*lerp(.50, .53, v), lerp(1.565, 1.635, v)+.03*(1-(2*u-1)**2), lerp(-.44, .34, v))), 4 if hi else 2, 2 if hi else 1, PAINTS, (0, 1, 0)); c.skin(lambda u, v: V((lerp(-1, 1, u)*lerp(.50, .53, v), lerp(1.545, 1.615, v)+.03*(1-(2*u-1)**2), lerp(-.44, .34, v))), 2, 1, INSIDE, (0, -1, 0))
    c.rod([(-.46, 1.66, -.42), (.46, 1.66, -.42)], .02, INK, 5)
    for i in range(4 if hi else 2): x = (i-1.5)*.27 if hi else (i-.5)*.5; c.lens((x, 1.71, -.47), (0, -.05, -1), .085, XENON, 9, ring=INK, depth=.09)
    if hi: c.rod([(.44, 1.60, .30), (.47, 2.10, .40), (.49, 2.56, .58)], .010, INK, 3); c.quad([(.485, 2.40, .52), (.49, 2.56, .58), (.49, 2.47, .92)], Style('#ff2e9a', GLOW, .3, .3), (1, 0, 0)); c.quad([(.485, 2.40, .52), (.49, 2.56, .58), (.49, 2.47, .92)], Style('#ff2e9a', GLOW, .3, .3), (-1, 0, 0))
    m = c.part('trunk', (0, 1.36, .74)); c.skin(lambda u, v: V((lerp(-1, 1, u)*lerp(.42, .38, v), lerp(1.36, 1.13, v)+.02*(1-(2*u-1)**2), lerp(.76, 1.36, v))), 4 if hi else 2, 3 if hi else 1, PAINTS, (0, 1, 0)); c.skin(lambda u, v: V((lerp(-1, 1, u)*lerp(.42, .38, v), lerp(1.335, 1.105, v), lerp(.76, 1.36, v))), 2, 1, INSIDE, (0, -1, 0))
    if hi:
        for i in range(3): z = .90+i*.15; c.slab([(-.28, 1.33-(z-.76)*.38, z), (.28, 1.33-(z-.76)*.38, z), (.28, 1.375-(z-.76)*.38, z+.09), (-.28, 1.375-(z-.76)*.38, z+.09)], (0, .008, 0), INK)
    wing(c, 1.42, 1.52, 1.30, chord=.34, st=PAINTS, plate=PAINT2S, stay=.42, foot=(1.46, 1.05), plates=(.34, .20), sx=.50, rake=.26, seg=2, stays=STEEL)
    # screens
    c.part('glassF'); c.skin(lambda u, v: V((lerp(-1, 1, u)*lerp(.50, .44, v), lerp(1.06, 1.24, v)-.02*(2*u-1)**2, lerp(-.78, -.66, v)+.05*(2*u-1)**2)), 4 if hi else 1, 1, GLASS_S, (0, .3, -1)); c.skin(lambda u, v: V((lerp(-1, 1, u)*lerp(.50, .44, v), lerp(1.06, 1.24, v)-.02*(2*u-1)**2, lerp(-.775, -.655, v)+.05*(2*u-1)**2)), 2, 1, GLASS_S, (0, -.3, 1))
    c.part('glassR'); q = [(-.44, 1.20, .42), (.44, 1.20, .42), (.44, 1.50, .37), (-.44, 1.50, .37)]; c.quad(q, GLASS_S, (0, 0, 1)); c.quad([(x, y, z-.01) for x, y, z in q], GLASS_S, (0, 0, -1))
    for s in c.both('glass'): q = [(.625, .95, .22), (.545, 1.40, .22), (.575, 1.14, -.02), (.63, .94, -.10)]; c.quad(q, GLASS_S, (1, 0, 0)); c.quad([(x-.008, y, z) for x, y, z in q], GLASS_S, (-1, 0, 0))
    # nerf bars
    c.part('bumperF', (-.55, .62, -1.80))
    for s in c.both(): c.rod([(0, .80, -2.02), (.30, .80, -1.99), (.46, .70, -1.88), (.42, .56, -1.74), (.20, .54, -1.70)], .032, CHROME, 6); c.rod([(0, .60, -1.98), (.34, .60, -1.94), (.45, .66, -1.88)], .026, CHROME, 5) if hi else None
    if hi: m.box(.50, .20, .02, PAINT2S, y=.60, z=-2.0); c.quad([(-.12, .63, -2.013), (.12, .63, -2.013), (.06, .77, -2.013), (-.18, .77, -2.013)], INK, (0, 0, -1))
    c.part('bumperR', (-.5, .60, 1.78))
    for s in c.both(): c.rod([(0, .62, 1.98), (.38, .62, 1.94), (.52, .72, 1.80), (.40, .98, 1.50)], .032, CHROME, 6); c.rod([(.36, .56, 1.60), (.38, .62, 1.94)], .026, CHROME, 5) if hi else None
    c.part('lights', (0, .8, -1.8))
    for s in c.both():
        c.rod([(.30, .74, -1.62), (.42, .88, -1.66)], .02, INK, 4); c.lens((.42, .91, -1.72), (.05, 0, -1), .10, HEADL, 10, depth=.10); c.lens((.40, 1.02, 1.55) if False else (.43, .80, 1.90), (.15, .1, 1), .055, TAILL, 8, ring=INK, depth=.07)
    c.meta.update(lamps=[[-.42, .91, -1.78], [.42, .91, -1.78]], tails=[[-.43, .80, 1.96], [.43, .80, 1.96]])
    for s in c.both('mirror', (.58, 1.06, -.62)): c.rod([(.58, 1.02, -.66), (.72, 1.14, -.64)], .012, INK, 4); m.box(.15, .10, .05, PAINTS, x=.77, y=1.10, z=-.64, bevel=.018 if hi else 0); m.box(.12, .075, .006, Style('#9fd8ff', METAL, 1), x=.77, y=1.112, z=-.612) if hi else None
    # mudguards, small, so the wheels still show
    m.part = 0
    for s in c.both():
        for zc, r, w, a0, a1 in ((c.zF, c.r+.055, .30, 62, 158), (c.zR, c.r2+.06, .42, 22, 128)):
            n = 5 if hi else 2; P = []
            for i in range(n+1): a = math.radians(lerp(a0, a1, i/n)); P.append((r*math.sin(a)+(c.r if zc < 0 else c.r2), zc-r*math.cos(a) if False else zc+r*math.cos(a)))
            c.skin(lambda u, v: V((lerp(tx-w/2, tx+w/2+.02, v), P[round(u*n)][0]-.03*(2*v-1)**2, P[round(u*n)][1])), n, 2 if hi else 1, PAINTS, lambda p: V((0, p.y-(c.r if zc < 0 else c.r2), p.z-zc)))
            if hi: c.skin(lambda u, v: V((lerp(tx-w/2, tx+w/2+.02, v), P[round(u*n)][0]-.018-.03*(2*v-1)**2, P[round(u*n)][1])), n, 1, INSIDE, lambda p: V((0, (c.r if zc < 0 else c.r2)-p.y, zc-p.z)))
            c.rod([(tx-w*.62, .52, zc), (tx-w*.45, P[n//2][0]-.02, P[n//2][1])], .016, STEEL, 4) if hi else None
    wheels(c, 'steel', rim='#ffc22e', lip='#ffc22e', deep=.12, caliper='#29e0ff', size=.60, knob=.035, bolts=True)
    return c.done()

BUILD = dict(rivet=rivet, pico=pico, tusk=tusk, vesper=vesper, dunerat=dunerat, ballast=ballast, switchblade=switchblade, lastsupper=lastsupper)

def main():
    a = [x for x in sys.argv[1:] if not x.startswith('--')]; out = a[0]; names = a[1:] or list(BUILD); items = []; hero = {'rivet', 'pico', 'tusk', 'vesper', 'dunerat', 'ballast', 'switchblade', 'lastsupper'}
    for n in names:
        for lo in (False, True):
            me = BUILD[n](lo); me.name = n+('_lo' if lo else ''); it = me.finish(rays=20 if lo else 36, dist=1.1); items.append(it); note = ''
            if '--check' in sys.argv: note = 'check bad=%d inward=%d/%d %s' % check(me)
            print(f"{me.name:16s} {me.tris():5d} tris {len(it['P']):5d} verts  x {me.meta['lo'][0]:.2f}..{me.meta['hi'][0]:.2f} y {me.meta['lo'][1]:.3f}..{me.meta['hi'][1]:.2f} z {me.meta['lo'][2]:.2f}..{me.meta['hi'][2]:.2f} {note}")
    write_pack(out, items)

if __name__ == '__main__': main()
