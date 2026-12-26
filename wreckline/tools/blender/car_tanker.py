"""The traffic tanker: a crash-test dummy at the wheel. Brushed aluminium tank with a broad stripe, plain working cab, aluminium side guards, lifted third axle.
  /opt/bvenv/bin/python tools/blender/car_tanker.py out.bin [--nolo] [--ao0] [--count]"""
from car_heavy_common import *

def tanker(lo=False):
    c = Car('tanker_lo' if lo else 'tanker', lo, r=.54, r2=.54, track=2.02, zF=-3.60, zR=2.90); traffic(c); s = cab_shape(W=1.165, zn=-4.89, zb=-2.94, yb=.42, yr=2.76, za=-3.60, sill=1.47, head=2.45, door=(-4.52, -3.18), bump=.70, doorlow=.32); s['h'] = .22
    sk, X, Z, fr, sd, zn, L, W = (s[k] for k in ('sk', 'X', 'Z', 'fr', 'sd', 'zn', 'L', 'W')); q = lambda a, b, y0, y1, k=.0: rounded(np.concatenate([fr([0, a], [y1, y1]), fr([b, 0], [y0, y0])]), [0, .03, .03, 0], closed=False)
    lamps = dict(corner=(X(.74), X(1.055), .76, .94))
    if lo: cab_lo(c, s, False, (.66, .66, 1.02, 1.30), (.74, 1.05, .76, .94), PAINTS, PLASTIC, led=[(.74, 1.05, .87, .915), (.74, 1.05, .785, .83)])
    else:
        s['grille'] = q(.66, .66, 1.03, 1.30); s['mouth'] = q(.56, .54, .50, .62); u0, u1, y0, y1 = lamps['corner']; out = rounded([(u0, y0), (u1, y0), (u1+.02, y1), (u0, y1)], .025, 4); st = steps(c, s, [(.50, 'bumperF')], -4.58, -4.36, .14); hd = handle(c, s, s['door'][1]-.17, 1.42)
        cab_body(c, s, dict(corner=[closed(out)]+[a for p, a in st if p == 'shell'], bumper=[a for p, a in st if p == 'bumperF'], door=hd), dict(xt=.715, xb=.715, yt=1.38, yb=.70, part=False), PAINTS, PLASTIC); m = lambda a: lerp(u0, u1, a)
        lamp(c, s, out, [[(m(.06), y), (m(.96), y)] for y in (.898, .808)], [(m(.26), .853), (m(.62), .853)], .026, amber=None, w=.016)
        grille(c, s, s['grille'], [(y, .655, .022, .014) for y in (1.235, 1.165, 1.095)], 'shell'); grille(c, s, s['mouth'], [], 'bumperF', .05)
        wipers(c, s); cab_inside(c, s, driver=False, seats=(1,), rack=True, bunk=False, seat_z=-3.62); engine_bay(c, s); T.number(c, 'GAS 33', (0, .665, float(sk.P(0, .66)[2])-.012), .50, .115, -1, 'bumperF'); adr(c, 0, .86, float(sk.P(0, .86)[2])-.012, -1)
    visor(c, s, .13, .05, lamps=()); truck_mirror(c, s, 1.315, 2.06, zn+.24, back=PLASTIC); lightbar(c, 2.77, -4.10)
    if not lo: [marker(c, sk.P(X(x), 2.60), (0, 0, -1), AMB) for x in (.30, .86)]
    # ---- wheels and frame
    wk = dict(rim=STEELW, dish=STEELW, cap=STEELD); wk.update(n=8); steer(c, seg=20, **wk); duals(c, seg=18, **wk); tag(c, 4.05, seg=16, **wk)
    S = Tank(-2.72, 4.74, 2.05, 1.175, 1.03, 2.7, .20); T_ = Style('#c3c7cc', METAL, .66, smooth=60); tank(c, S, T_, 5 if lo else 13, 1.8 if lo else .56, () if lo else (-1.95, .55, 3.05), ALU, bw=.07, bh=.007)
    stripe(c, S, 1.96, 2.14, -2.42, 4.40, PAINT2S, n=12); stripe(c, S, 1.90, 1.925, -2.42, 4.40, PAINTS, n=12) if not lo else None
    rails(c, -3.0, 4.74, cross=(-1.6, .4, 1.7, 3.5)); running_gear(c, 2.90, prop=-1.6); y = S.cy+S.ry; coaming(c, S, .40, -2.20, 4.30, .12, st=ALU, n=6)
    if not lo: [manlid(c, y, z, .21, ALU, clamps=0, seg=8) for z in (-1.2, 3.2)]
    pipe(c, [(.40, y+.11, -2.1), (.40, y+.215, -2.0), (.40, y+.215, 4.05), (.40, y+.11, 4.15)], .014, GALV, seg=4, mirror=True)
    fender(c, 2.90, .54, .63, .60, 1.225, a0=14, a1=170, st=PLASTIC); fender(c, 4.05, .615, .59, .60, 1.225, a0=10, a1=150, st=PLASTIC, flap=False)
    fueltank(c, .62, 1.14, .44, .92, -2.72, -1.75, st=ALU); airtank(c, .84, .62, -1.60, -.85); guard(c, 1.165, (.52, .82), -1.62, .72); manifold(c, .94, 1.82, n=1, caps=('#a31712',))
    diamond(c, (1.182, 2.05, -.98), (0, 0, -1), (0, 1, 0), .46); diamond(c, (.50, 2.14, 4.755), (1, 0, 0), (0, 1, 0), .42, mirror=False); adr(c, .50, 1.58, 4.745, code=())
    if not lo: [marker(c, (1.166, .67, z), (1, 0, 0), AMB) for z in (-1.35, .45)]
    ladder(c, -.50, .36, .95, 2.60, 4.83, 7, GALV, top=((.42, -.24), (.42, -.58)), S=S)
    c.signs = [T_.col]
    # ---- stern: three square lights a side
    None if lo else c.box((-1.15, .70, 4.72), (1.15, .92, 4.78), FRAME, 'shell', 0, mirror=False); el = [(REDL, .06, .33, .16, .84), (REDL, .37, .64, .16, .84), (AMB, .68, .94, .16, .84)]
    rearlamp(c, .93, .81, 4.83, .42, .16, [(a, 1-e, 1-b, f, g) for a, b, e, f, g in el], lens=False); underrun(c, 4.905, .56, .62, tape=not lo, arms=.46)
    if not lo: T.number(c, 'GAS 33', (0, .81, 4.794), .52, .130, 1, 'shell')
    c.piv.update(doorR=[1.15, 1.24, -4.52], doorL=[-1.15, 1.24, -4.52], lights=[0, 1.04, -4.86], bumperF=[-1.18, .69, -4.86], bumperR=[-1.18, .56, 4.78]); c.meta.update(lamps=[[-.92, .85, -4.89], [.92, .85, -4.89]], tails=[[-.93, .81, 4.84], [.93, .81, 4.84]]); return c
if __name__ == '__main__': run(tanker)
