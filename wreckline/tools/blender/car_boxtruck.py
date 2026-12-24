"""The box lorry: aluminium box with riveted seams, rounded corner profiles, roller door, folded tail lift, two axles. Nobody at the wheel.
  /opt/bvenv/bin/python tools/blender/car_boxtruck.py out.bin [--nolo] [--ao0] [--count]"""
from car_heavy_common import *

def boxtruck(lo=False):
    c = Car('boxtruck_lo' if lo else 'boxtruck', lo, r=.46, r2=.46, track=1.90, zF=-2.35, zR=2.0); traffic(c); s = cab_shape(W=1.085, zn=-3.40, zb=-1.66, yb=.38, yr=2.44, za=-2.35, ya=.46, R=.52, flare=.06, sill=1.32, head=2.16, door=(-3.06, -1.90), bump=.62, doorlow=.26, bow=1.15, lean=1.15); s['h'] = .18
    sk, X, Z, fr, sd, zn, L, W = (s[k] for k in ('sk', 'X', 'Z', 'fr', 'sd', 'zn', 'L', 'W')); q = lambda a, b, y0, y1: rounded(np.concatenate([fr([0, a], [y1, y1]), fr([b, 0], [y0, y0])]), [0, .025, .025, 0], closed=False)
    # face: one line of light from corner to corner, hooked down at its ends, with the lamps hidden in the bumper
    if lo: cab_lo(c, s, False, (.52, .56, .70, .92), (.70, .98, 1.08, 1.17), PAINTS, PLASTIC, led=[(0, .60, 1.12, 1.16), (.60, .90, 1.12, 1.16), (.90, 1.0, 1.12, 1.16)])
    else:
        s['grille'] = q(.60, .56, .70, .90); y0, y1 = 1.085, 1.165; x1 = X(1.00); out = rounded([(-.02, y1), (x1, y1), (x1, .93), (x1-.075, .93), (x1-.085, y0), (-.02, y0)], [0, .02, .015, .015, .02, 0], 4, closed=False); slot = Loop(between([(out, 'hole'), (S4((0, 0), (0, 3)), 'mid')]), h=.17, ang=24); spot = [rounded([(X(a), .48), (X(b), .48), (X(b)+.004, .555), (X(a), .555)], .02, 4) for a, b in ((.66, .90),)]
        hd = handle(c, s, s['door'][1]-.15, 1.28)
        s['mouth'] = q(.44, .42, .45, .53); cab_boxface(c, s, slot, out, hd, spot)
        c.recess(sk, slot, .008, .04, GLOSSB, GLOSSB, 'lights'); a = np.linspace(-.01, x1-.045, 9); c.bead(sk, thin(rounded(np.concatenate([np.stack([a, 0*a+1.138], -1), [[x1-.022, 1.138], [x1-.026, .955]]]), [0]*9+[.03, 0], closed=False), .16, 20), .024, .018, .012, LED, 'lights', caps=False)
        for o in spot: c.recess(sk, closed(o, hole=False), .008, .04, GLOSSB, BLACK, 'lights'); m = o.mean(0); w = np.ptp(o[:, 0]); c.bead(sk, [(m[0]-w*.38, m[1]), (m[0]+w*.10, m[1])], .024, .040, .012, LED, 'lights'); c.bead(sk, [(m[0]+w*.18, m[1]), (m[0]+w*.40, m[1])], .024, .040, .010, AMB, 'lights')
        grille(c, s, s['grille'], [(y, .57, .018, .012) for y in (.845, .80, .755)], 'shell'); grille(c, s, s['mouth'], [], 'bumperF', .05); wipers(c, s); cab_inside(c, s, driver=False, floor=.92, seats=(1,), rack=True, bunk=False, seat_z=-2.52, low=.10); engine_bay(c, s); T.number(c, 'BOX 44', (0, .575, float(sk.P(0, .57)[2])-.012), .50, .110, -1, 'bumperF')
    truck_mirror(c, s, 1.24, 1.84, zn+.24, w=.14, h=.34, low=.14, back=PLASTIC)
    # sensor pod on the brow (part 'extra')
    f = s['top']; y = float(f(0, -2.75)); c.piv['extra'] = [0, 2.47, -2.75]
    if lo: box(c, 0, .26, y-.01, y+.09, -2.92, -2.60, GLOSSB, 'extra')
    else: G = np.stack([np.stack([x*k, 0*x+y-.012+h, -2.74+zz*k], -1) for k, h in ((1, 0), (1.0, .035), (.90, .07), (.62, .086)) for x, zz in (rrect(.62, .34, .10, 3).T,)]); c.grid(G, GLOSSB, 'extra', 60, wv=True, mirror=False); c.cap(G[-1], (0, 1, 0), GLOSSB, 'extra', False); lathe(c, [(y+.07, .062), (y+.115, .062), (y+.122, .068), (y+.145, .060), (y+.148, 0)], [Style('#1b2a33', MATTE, 1), GLOSSB, GLOSSB, GLOSSB], 'extra', (0, 0, -2.74), 11, 'y', True, 40, False); c.cap([(-.20, y+.030, -2.914), (.20, y+.030, -2.914), (.20, y+.042, -2.912), (-.20, y+.042, -2.912)], (0, 0, -1), AMB, 'extra', False)
    deflector(c, s, -2.42, -1.72, 3.04, .72, .98, part='shell', rc=.12, lamps=(), bow=.10, lip=.03); c.piv.pop('shell', None)
    # ---- wheels, frame
    wk = dict(rim=STEELW, dish=STEELW, cap=STEELD, n=8, R=.258); steer(c, w=.255, seg=26, **wk); duals(c, w=.225, gap=.05, seg=26, xo=1.16, **wk)
    rails(c, -1.9, 3.20, .62, .84, .40, (-1.0, .4, 2.9)); running_gear(c, 2.0, .46, False, -1.0); fender(c, 2.0, .46, .53, .62, 1.165, a0=14, a1=174, st=PLASTIC, flap=False); airtank(c, .78, .66, -1.30, -.62); fueltank(c, .58, 1.06, .42, .82, -1.30, -.55, st=ALU, r=.07); guard(c, 1.14, (.50, .74), -.45, 1.30, h=.09)
    # ---- the box
    x, y0, y1, z0, z1 = 1.18, .94, 3.12, -1.52, 3.33; AL = Style('#c3c8cc', MATTE, .62); PF = Style('#d3d6da', METAL, .60); r = .055; n = 8; zz = np.linspace(z0+r, z1-r, n+1); e = .012
    plane(c, (x-e, y0+.10, z0+r), (0, 0, z1-z0-2*r), (0, y1-y0-.20, 0), 2*n, 8, (1, 0, 0), AL); plane(c, (0, y0+.10, z0+e), (x-r, 0, 0), (0, y1-y0-.20, 0), 4, 5, (0, 0, -1), AL); plane(c, (0, y1-.008, z0+.05), (x-.05, 0, 0), (0, 0, z1-z0-.1), 5, 14, (0, 1, 0), Style('#d9dcde', MATTE, .5)); c.cap([(0, y0, z0+.02), (x-.02, y0, z0+.02), (x-.02, y0, z1), (0, y0, z1)], (0, -1, 0), UND, 'shell')
    a = np.linspace(0, math.pi/2, 4 if c.hi else 2); pr = [(x, y0+.02), (x, y0+.115), (x-e, y0+.120)] if c.hi else [(x, y0+.02), (x, y0+.12)]
    c.grid(F([[(a_, b_, z) for a_, b_ in [(x-.02, y0)]+pr] for z in (z0+.03, z1-.055)]), PF, 'shell', 35, look=(1, 0, 0)); tp = [(x-e, y1-.115), (x, y1-.11), *[(x-.05+.05*math.cos(t), y1-.05+.05*math.sin(t)) for t in a], (x-.12, y1), (x-.125, y1-.01)]; c.grid(F([[(a_, b_, z) for a_, b_ in tp] for z in (z0+.03, z1-.055)]), PF, 'shell', 50, look=(1, 1, 0)); c.cap([(x-.12, y1, z0+.03), (x, y1-.05, z0+.03), (x, y1-.11, z0+.03), (x-.12, y1-.11, z0+.03)], (0, 0, -1), PF, 'shell')
    pc = [(x-.001, z0+r+.05), *[(x-r+r*math.cos(t), z0+r-r*math.sin(t)) for t in a], (x-r-.05, z0+.001)]; c.grid(F([[(a_, y, b_) for a_, b_ in pc] for y in (y0+.02, y1-.02)]), PF, 'shell', 50, look=(1, 0, -1)); c.grid(F([[(b_, yy, z0+.004) for yy in (ya, yb_)] for b_ in (0, x-.03) for ya, yb_ in ((y1-.11, y1),)]), PF, 'shell', look=(0, 0, -1)); c.grid(F([[(b_, y0, z0+.004), (b_, y0+.11, z0+.004)] for b_ in (0, x-.03)]), PF, 'shell', look=(0, 0, -1))
    if not lo:
        for z in zz[1:-1]: c.grid(F([[(x-e+d, y0+.12, z+k), (x-e+d, y1-.115, z+k)] for k, d in ((-.026, 0), (-.022, .004), (.022, .004), (.026, 0))]), PF, 'shell', 20, look=(1, 0, 0))
        yy = np.linspace(y0+.17, y1-.16, 13); rivets(c, [(x-e+.004, b_, z+k) for z in zz[1:-1] for b_ in yy for k in (0,)], (1, 0, 0), Style('#e6e8ea', METAL, .8), .010); rivets(c, [(x, b_, z) for z in np.linspace(z0+.15, z1-.13, 20) for b_ in (y0+.067, y1-.082)], (1, 0, 0), Style('#e6e8ea', METAL, .8), .010)
        for z in (-1.30, .10, 1.55, 3.02): marker(c, (x, y1-.082, z+.12), (1, 0, 0), AMB, .10, .026)
        for x_ in (.95,): marker(c, (x_, y1-.06, z0+.004), (0, 0, -1), WHT, .10, .026)
    # vinyl on the flanks: a broad rising band in the cab's colour, a thin one beside it, a promise
    X_ = x-e+.0052
    if lo: c.cap([(X_, 1.10, 2.95), (X_, 2.95, 2.10), (X_, 2.95, 1.30), (X_, 1.10, 2.15)], (1, 0, 0), PAINTS, 'shell')
    else:
        for k0, k1, st in ((2.10, 2.92, PAINTS), (1.90, 1.99, PAINTS)):
            t = np.linspace(0, 1, 7); lean_ = -.75; c.strip(np.stack([0*t+X_, lerp(y0+.12, y1-.115, t), k0+lean_*t], -1), np.stack([0*t+X_, lerp(y0+.12, y1-.115, t), k1+lean_*t], -1), np.tile(F((1, 0, 0)), (7, 1)), np.tile(F((1, 0, 0)), (7, 1)), st, 'shell')
        for sg in (1, -1): wall_text(c, 'MOSTLY\nON TIME', .36, (sg*(X_+.0005), 2.16, .02), (0, 0, -sg), (0, 1, 0), PAINTS, face='BoldItalic', res=3)
        c.cap([(X_, y0+.20, -1.40), (X_, y0+.20, 1.10), (X_, y0+.245, 1.08), (X_, y0+.245, -1.40)], (1, 0, 0), PAINTS, 'shell')
    # ---- back: frame, roller door (part 'trunk'), load, tail lift
    zt = z1; w = x-.075; box(c, w, x+.004, y0-.02, y1+.002, zt-.06, zt+.022, PF, r=.014); c.box((-w, y1-.17, zt-.05), (w, y1, zt+.018), PF, 'shell', 0, mirror=False); c.box((-w, y0-.02, zt-.05), (w, y0+.075, zt+.018), PF, 'shell', 0, mirror=False)
    ya, yb_ = y0+.075, y1-.17; m = 11; DS = Style('#b9bec2', MATTE, .55); prf = []
    if lo: c.cap([(0, ya, zt+.004), (w, ya, zt+.004), (w, yb_, zt+.004), (0, yb_, zt+.004)], (0, 0, 1), DS, 'trunk')
    else:
        h = (yb_-ya)/m
        for i in range(m): prf += [(ya+i*h, -.012), (ya+(i+.12)*h, .003), (ya+(i+.88)*h, .003)]
        prf += [(yb_, -.012)]; c.grid(F([[(a_, b_, zt+d) for b_, d in prf] for a_ in np.linspace(0, w, 4)]), DS, 'trunk', 25, look=(0, 0, 1)); c.grid(F([[(a_, b_, zt-.03) for b_ in (ya, yb_)] for a_ in (0, w)]), SATIN, 'trunk', look=(0, 0, -1)); c.box((-.11, ya+.10, zt+.003), (.11, ya+.155, zt+.03), GALV, 'trunk', 0, mirror=False); c.box((-w, ya-.004, zt-.012), (w, ya+.035, zt+.012), SATIN, 'trunk', 0, mirror=False)
        # inside: plywood floor and walls, parcels
        WD = Style('#8d744f', CABIN_K, .3); CB = Style('#a67c4e', CABIN_K, .1); IN = Style('#9fa3a6', CABIN_K, .3); c.cap([(0, ya+.0, zt-.04), (w, ya+.0, zt-.04), (w, ya+.0, 1.0), (0, ya+.0, 1.0)], (0, 1, 0), WD, 'shell'); c.cap([(w+.02, ya, zt-.04), (w+.02, yb_+.1, zt-.04), (w+.02, yb_+.1, 1.0), (w+.02, ya, 1.0)], (-1, 0, 0), IN, 'shell'); c.cap([(0, yb_+.1, zt-.04), (w+.02, yb_+.1, zt-.04), (w+.02, yb_+.1, 1.0), (0, yb_+.1, 1.0)], (0, -1, 0), IN, 'shell'); c.cap([(0, ya, 1.0), (w+.02, ya, 1.0), (w+.02, yb_+.1, 1.0), (0, yb_+.1, 1.0)], (0, 0, 1), IN, 'shell')
        for bx, by, bz, bw, bh, bd in ((-.62, 0, 2.62, .72, .62, .60), (.10, 0, 2.70, .60, .48, .50), (.70, 0, 2.66, .52, .80, .55), (-.55, .62, 2.58, .56, .46, .50), (.12, .48, 2.70, .46, .38, .42)): c.box((bx-bw/2, ya+by, bz-bd/2), (bx+bw/2, ya+by+bh, bz+bd/2), CB, 'shell', 0, mirror=False); c.cap([(bx-.03, ya+by, bz+bd/2+.002), (bx+.03, ya+by, bz+bd/2+.002), (bx+.03, ya+by+bh, bz+bd/2+.002), (bx-.03, ya+by+bh, bz+bd/2+.002)], (0, 0, 1), Style('#cdbb8e', CABIN_K, .5), 'shell', False)
        for x_ in (.10, 1.0): marker(c, (x_, y1-.075, zt+.018), (0, 0, 1), Style('#ff1a16', TAIL, .7, .4), .12, .026)
        # tail lift folded under the floor: platform pack, two arms, rams
        PL = Style('#a9adb1', METAL, .50); c.box((-.98, .70, 2.66), (.98, .745, 3.26), PL, 'shell', 0, mirror=False); c.box((-.98, .645, 2.66), (.98, .69, 3.26), PL, 'shell', 0, mirror=False); [box(c, k-.02, k+.02, .640, .75, 2.70, 3.262, FRAME) for k in (.30, .72)]
        c.sweep([(.60, .66, 2.42), (.60, .60, 3.02)], (1, 0, 0), [(-.045, -.05), (.045, -.05), (.045, .05), (-.045, .05)], FRAME, 'shell'); c.tube([(.48, .74, 2.30), (.48, .64, 2.86)], .034, CHROME, 'shell', 7)
    c.even = [(AL.col, 226), (DS.col, 200), (PF.col, 165)]
    # ---- stern: lamps like two short dashes and a corner, under-run bar
    c.box((-1.12, .80, 3.27), (1.12, .925, 3.335), FRAME, 'shell', 0, mirror=False); el = [(REDL, .06, .94, .70, .90), (REDL, .80, .94, .10, .90), (REDL, .06, .40, .14, .50), (AMB, .44, .74, .14, .50)]; rearlamp(c, .93, .862, 3.365, .40, .12, el); underrun(c, 3.405, .50, .66, h=.10, d=.07, tape=not lo, arms=.50, up=.32)
    if not lo: T.number(c, 'BOX 44', (0, .862, 3.350), .52, .125, 1, 'shell'); [marker(c, (1.141, .62, z), (1, 0, 0), AMB) for z in (-.20, 1.05)]
    c.piv.update(doorR=[1.07, 1.1, -3.06], doorL=[-1.07, 1.1, -3.06], lights=[0, .9, -3.36], bumperF=[-1.1, .55, -3.36], trunk=[0, 3.02, 3.34], bumperR=[-1.12, .5, 3.28]); c.meta['tailbox'] = (.7, 1.0); c.meta['lampbox'] = (.4, 1.6); c.meta.update(lamps=[[-.86, 1.10, -3.40], [.86, 1.10, -3.40]], tails=[[-.93, .86, 3.38], [.93, .86, 3.38]]); return c

def cab_boxface(c, s, slot, out, hd, spot):
    """This face has its lamp line across the corner panel; the panel opens to the middle there."""
    ln = s['ln']; keep = KB.Loop; cab_body(c, s, dict(door=hd, bumper=[closed(o) for o in spot]), dict(xt=.70, xb=.66, yt=1.00, yb=.62, part=False), PAINTS, PLASTIC, top_slot=out)
if __name__ == '__main__': run(boxtruck)
