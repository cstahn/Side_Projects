"""The cement mixer: a real drum with a spiral stripe, blades you can see in its mouth, hopper, swinging chute, water tank. Nobody at the wheel.
  /opt/bvenv/bin/python tools/blender/car_mixer.py out.bin [--nolo] [--ao0] [--count]"""
from car_heavy_common import *

class Drum(Surf):
    """Turned body round a tilted axis. Chart (a, l): a = angle, l = place along the axis; `twist` radians per metre make the lines of equal a run as a screw."""
    def __init__(s, C, tilt, prof, twist=0.0): s.C = F(C); s.ax = F((0, math.sin(tilt), math.cos(tilt))); s.up = F((0, math.cos(tilt), -math.sin(tilt))); s.r = cf(prof); s.k = twist
    def P(s, a, l): a, l = np.broadcast_arrays(F(a), F(l)); q = a+s.k*l; r = np.maximum(s.r(l), 1e-4); return s.C+s.ax*l[..., None]+F((1, 0, 0))*(r*np.cos(q))[..., None]+s.up*(r*np.sin(q))[..., None]
    def N(s, a, l): n = super().N(a, l); q = F(a)+s.k*F(l); o = F((1, 0, 0))*np.cos(q)[..., None]+s.up*np.sin(q)[..., None]; k = np.sign(dot(n, o)); return n*np.where(k == 0, 1, k)[..., None]

def mixer(lo=False):
    c = Car('mixer_lo' if lo else 'mixer', lo, r=.54, r2=.54, track=2.02, zF=-2.90, zR=1.90); traffic(c); s = cab_shape(W=1.150, zn=-4.045, zb=-2.20, yb=.50, yr=2.72, za=-2.90, sill=1.46, head=2.42, door=(-3.69, -2.46), bump=.80, doorlow=.24, bow=.8, lean=.85); s['h'] = .19
    sk, X, Z, fr, sd, zn, L, W = (s[k] for k in ('sk', 'X', 'Z', 'fr', 'sd', 'zn', 'L', 'W')); q = lambda a, b, y0, y1: rounded(np.concatenate([fr([0, a], [y1, y1]), fr([b, 0], [y0, y0])]), [0, .03, .03, 0], closed=False)
    if lo: cab_lo(c, s, False, (.60, .64, .90, 1.30), (.78, 1.03, .90, 1.15), PAINTS, SATIN, led=[(.79, .89, .91, 1.01), (.92, 1.02, .91, 1.01), (.79, .89, 1.04, 1.14), (.92, 1.02, 1.04, 1.14)])
    else:
        s['grille'] = q(.66, .60, .895, 1.29); u0, u1, y0, y1 = X(.770), X(1.035), .895, 1.165; out = rounded([(u0, y0), (u1, y0), (u1, y1), (u0, y1)], .03, 4); st = steps(c, s, [(.60, 'bumperF')], -3.76, -3.55, .14); hd = handle(c, s, s['door'][1]-.17, 1.41)
        cab_body(c, s, dict(corner=[closed(out)], bumper=[a for p, a in st], door=hd), dict(xt=.715, xb=.715, yt=1.37, yb=.80, part=False), PAINTS, SATIN); m = lambda a, b: (lerp(u0, u1, a), lerp(y0, y1, b))
        lamp(c, s, out, [[m(a, b), m(a+.30, b)] for a in (.13, .57) for b in (.27, .74)], [], w=.072); grille(c, s, s['grille'], [(y, .62, .045, .008) for y in (1.215, 1.095, .975)], 'shell')
        wipers(c, s); cab_inside(c, s, driver=False, seats=(1,), rack=True, bunk=False, seat_z=-2.98); engine_bay(c, s); T.number(c, 'WET 88', (0, .665, float(sk.P(0, .66)[2])-.012), .50, .115, -1, 'bumperF')
        c.box((-.62, .56, zn-.035), (.62, .60, zn+.06), GALV, 'bumperF', 0, mirror=False)
    visor(c, s, .13, .05, lamps=()); truck_mirror(c, s, 1.30, 2.03, zn+.24, back=PLASTIC); lightbar(c, 2.735, -3.22)
    # ---- wheels, frame, mudguards
    wk = dict(rim=STEELW, dish=STEELW, cap=STEELD, n=8); steer(c, seg=22, **wk); duals(c, seg=20, **wk); tag(c, 3.04, seg=18, **wk); FR = tint(PAINTS, smooth=30)
    rails(c, -2.3, 3.98, cross=(-1.0, .6, 3.6)); running_gear(c, 1.90, prop=-1.4); fender(c, 1.90, .54, .62, .58, 1.225, a0=22, a1=170, st=PAINT2S, flap=False); fender(c, 3.04, .615, .56, .58, 1.225, a0=8, a1=158, st=PAINT2S, flap=False)
    # ---- the drum: front head, belly, long cone, mouth
    pr = [(-1.86, .0), (-1.86, .30), (-1.78, .62), (-1.52, .90), (-1.05, 1.09), (-.35, 1.175), (.25, 1.175), (.75, 1.09), (1.45, .84), (2.05, .625), (2.34, .565)]; D = Drum((0, 2.075, .44), .225, pr, .8 if lo else 1.15); ns = 8 if lo else 28; a = np.linspace(0, 2*math.pi, ns+1); ls = F([-1.86, -1.70, -1.15, .40, 1.10, 2.34]) if lo else F([-1.86, -1.80, -1.66, -1.45, -1.18, -.88, -.58, -.28, .02, .32, .62, .90, 1.18, 1.46, 1.75, 2.04, 2.34]); WHITE_ = tint(PAINTS, smooth=60); BAND = tint(PAINT2S, smooth=60)
    mesh(c, D, a, ls, [BAND if i % (4 if lo else 14) < (1 if lo else 3) else WHITE_ for i in range(ns)], mirror=False)
    if lo: pm = D.P(a[:-1], 0*a[:-1]+2.34); c.cap(pm, D.ax, BLACK, 'shell', False)
    else:
        e = lambda l, d, n=26: (lambda t: D.C+D.ax*l+(F((1, 0, 0))[None]*np.cos(t)[:, None]+D.up[None]*np.sin(t)[:, None])*d)(np.linspace(0, 2*math.pi, n, endpoint=False)); rad = lambda n=26: unit(e(0, 1, n)-D.C)
        for l0, l1, r, st_ in ((1.50, 1.63, float(D.r(1.5))+.045, STEELD), (2.30, 2.36, .60, GALV)): A, B, R_ = e(l0, r), e(l1, r), rad(); c.strip(A, B, R_, R_, st_, 'shell', False, True); c.strip(e(l0, r-.07), A, -D.ax+0*R_, -D.ax+0*R_, st_, 'shell', False, True); c.strip(B, e(l1, r-.07), D.ax+0*R_, D.ax+0*R_, st_, 'shell', False, True)
        # inside: a dark cone and two screw blades, worn bright at the edge
        IN = Style('#57534d', MATTE, .25); BL = Style('#a8a297', MATTE, .35); L_ = np.linspace(2.35, 1.15, 4); RR = [float(D.r(x))-.015 for x in L_]
        for x0, x1, r0, r1 in zip(L_, L_[1:], RR, RR[1:]): c.strip(e(x0, r0), e(x1, r1), -rad(), -rad(), IN, 'shell', False, True)
        c.cap(e(1.15, RR[-1]), D.ax, Style('#3b3834', MATTE, .1), 'shell', False); c.even = [(IN.col, 120), (BL.col, 170)]; k = np.linspace(0, 1, 19); l = 2.33-1.05*k
        for ph in (.4, .4+math.pi):
            w = ph-k*5.2; o = F((1, 0, 0))[None]*np.cos(w)[:, None]+D.up[None]*np.sin(w)[:, None]; ro = F([float(D.r(x))-.013 for x in l]); P0 = D.C+D.ax*l[:, None]+o*ro[:, None]; P1 = D.C+D.ax*(l+.05)[:, None]+o*(ro-.25)[:, None]
            for sg in (1, -1): c.strip(P0, P1, D.ax*sg+0*P0, D.ax*sg+0*P0, BL, 'shell', False)
        # manhole on the flank
        q_ = np.linspace(0, 2*math.pi, 10, endpoint=False); mh = lambda r, d: (lambda A, B: D.P(A, B)+D.N(A, B)*d)(1.0+.0+r*np.cos(q_)/1.15, .05+r*np.sin(q_)); c.cap(mh(.21, .014), D.N(1.0, .05), WHITE_, 'shell', False); c.strip(mh(.23, .0), mh(.21, .014), unit(mh(.23, .02)-mh(.23, 0)), unit(mh(.23, .02)-mh(.23, 0)), GALV, 'shell', False, True)
    # ---- what carries it: gearbox pedestal in front, rollers behind, hopper, chute, ladder, water
    zf = -1.42; SF = Style('#24262a', MATTE, .5)
    if lo: c.box((-.45, .88, zf-.32), (.45, 1.45, 1.90), SF, 'shell', 0, mirror=False)
    else:
        G = [[(.52, .86, zf-.42), (.52, .86, zf+.30), (.30, 1.95, zf+.02), (.30, 1.95, zf-.26)]]; c.grid(F([[(0, y, z) for x, y, z in G[0]], G[0]]), SF, 'shell', 20, wv=True); c.cap(G[0], (1, .2, 0), SF, 'shell')
        c.tube([D.C+D.ax*-2.10, D.C+D.ax*-1.84], .23, IRON, 'shell', 12, mirror=False, caps=True)
        r = float(D.r(1.56))+.045
        for w in (.62,): p = D.C+D.ax*1.565+(F((1, 0, 0))*math.sin(w)-D.up*math.cos(w))*(r+.085); c.tube([p-D.ax*.10, p+D.ax*.10], .085, STEEL, 'shell', 10, caps=True); c.sweep([(.46, .88, 1.60), (float(p[0])-.02, float(p[1])-.02, float(p[2])-.02)], (0, 0, 1), [(-.09, -.06), (.09, -.06), (.09, .06), (-.09, .06)], SF, 'shell', ups=(1, 0, 0))
    yh, zh = 3.06, 2.86; H_ = lambda k, y: [(-.30*k, y, zh-.24*k+.05), (.30*k, y, zh-.24*k+.05), (.30*k, y, zh+.26*k+.05), (-.30*k, y, zh+.26*k+.05)]; HP = tint(PAINT2S, smooth=25)
    A, B = F(H_(.62, yh-.06)), F(H_(1.55, yh+.36)); c.grid(np.stack([A, B]), HP, 'shell', 20, wv=True, mirror=False)
    if not lo: B2, A2 = B*F((.96, 1, 1))+F((0, 0, 0)), A*F((.94, 1, 1)); c.grid(np.stack([A2, B2]), IRON, 'shell', 20, wv=True, mirror=False, flip=True); C2 = F(H_(1.66, yh+.36)); c.grid(np.stack([B, C2, C2-F((0, .035, 0))]), HP, 'shell', 20, wv=True, mirror=False, look=lambda q: (q-F((0, yh+.33, zh+.06)))*F((1, 4, 1)))
    for x in (.50,): c.sweep([(x, .86, 3.30), (x-.12, 2.30, 3.12), (x-.16, 3.05, 2.98)], (1, 0, 0), [(-.035, -.05), (.035, -.05), (.035, .05), (-.035, .05)], SF, 'shell', ups=(0, 0, 1)) if c.hi else quad(c, [(x-.04, .86, 3.2), (x-.12, .86, 3.2), (x-.12, 3.0, 3.1), (x-.04, 3.0, 3.1)], (0, 0, 1), SF)
    # fixed funnel under the mouth and the swinging chute
    ch = lambda path, w, st_, hh=.14, part='shell': c.grid(np.stack([np.stack([F(p)+F((x, y, 0)) for x, y in ([(-w, hh), (-w*.86, .02), (-w*.45, -.055), (w*.45, -.055), (w*.86, .02), (w, hh)] if c.hi else [(-w, hh), (0, -.06), (w, hh)])]) for p in path]), st_, part, 50, mirror=False, look=None)
    CH = tint(PAINTS, smooth=50); pth = [(0, 2.14, 3.02), (0, 1.86, 3.26), (0, 1.46, 3.66), (0, 1.20, 3.96)]
    for f_ in ((0, 1) if c.hi else (0,)):
        G = np.stack([np.stack([F(p)+F((x, y+.004*f_, 0)) for x, y in ([(-.25, .15), (-.215, .02), (-.11, -.055), (.11, -.055), (.215, .02), (.25, .15)] if c.hi else [(-.25, .15), (0, -.06), (.25, .15)])]) for p in pth]); c.grid(G, IRON if f_ else CH, 'shell', 60, mirror=False, look=(0, .8, .7) if f_ else (0, -.8, -.7))
    if lo: c.grid(G+F((0, .004, 0)), IRON, 'shell', 60, mirror=False, look=(0, .8, .7))
    else:
        T0 = [(-.34, 2.62, 2.78), (.34, 2.62, 2.78), (.26, 2.20, 3.10), (-.26, 2.20, 3.10)]; c.cap(T0, (0, -.6, -.7), CH, 'shell', False); c.cap(T0, (0, .6, .7), IRON, 'shell', False); c.grid(F([[(.34, 2.62, 2.78), (.26, 2.20, 3.10)], [(.42, 2.72, 3.00), (.30, 2.24, 3.30)]]), CH, 'shell', look=(1, 0, 0)); c.grid(F([[(.34, 2.62, 2.78), (.26, 2.20, 3.10)], [(.42, 2.72, 3.00), (.30, 2.24, 3.30)]]), IRON, 'shell', look=(-1, 0, 0))
        c.tube([(0, .92, 3.52), (0, 1.44, 3.60)], .045, SF, 'shell', 7, mirror=False); c.tube([(.0, .98, 3.30), (.0, 1.55, 3.50)], .028, CHROME, 'shell', 6, mirror=False); box(c, 0, .46, .88, .93, 3.24, 3.98, SF)
        # two spare lengths of chute on the side, ladder and platform on the left
        o = [(1.06, .98), (1.12, .955), (1.19, 1.00), (1.205, 1.12), (1.19, 1.24), (1.12, 1.285), (1.06, 1.26)]; c.grid(F([[(x, y, z) for x, y in o] for z in (-.62, .98)]), CH, 'shell', 60, look=(1, 0, 0)); c.cap([(x, y, .98) for x, y in o], (0, 0, 1), IRON, 'shell'); c.cap([(x, y, -.62) for x, y in o], (0, 0, -1), IRON, 'shell'); [box(c, 1.04, 1.212, 1.10, 1.14, z-.02, z+.02, GALV) for z in (-.35, .70)]
        ladder(c, -.86, .30, 1.00, 2.72, 3.36, 6, GALV); c.box((-1.03, 2.02, 2.92), (-.60, 2.045, 3.34), GALV, 'shell', 0, mirror=False)
    lathe(c, [(-1.05, 0), (-1.03, .20), (-.95, .275), (.95, .275), (1.03, .20), (1.05, 0)] if c.hi else [(-1.02, 0), (-.98, .27), (.98, .27), (1.02, 0)], WHITE_, 'shell', (0, 1.34, -1.90), 14 if c.hi else 5, 'x', True, 60, False)
    if not lo: [lathe(c, [(x-.02, .276), (x-.02, .283), (x+.02, .283), (x+.02, .276)], GALV, 'shell', (0, 1.34, -1.90), 14, 'x', True, 30, True) for x in (.62,)]; box(c, .55, .69, .88, 1.10, -1.98, -1.82, SF); c.tube(bend([(.80, 1.20, -1.70), (.98, .98, -1.30), (.98, 1.30, .4), (.60, 1.9, 2.3), (.44, 2.7, 2.72)], 9), .018, HOSE, 'shell', 5, mirror=False)
    fueltank(c, .60, 1.12, .46, .90, -1.92, -1.12, st=ALU); airtank(c, .80, .64, -1.02, -.36); None if lo else guard(c, 1.165, (.54, .80) , -1.02, 1.18, h=.09)
    # ---- stern: bar of eight points a side
    None if lo else c.box((-1.13, .72, 3.92), (1.13, .92, 3.98), SF, 'shell', 0, mirror=False); el = [(REDL, a, a+.17, b, b+.30) for a in (.06, .29) for b in (.14, .56)]+[(AMB, .60, .94, .14, .44), (REDL, .60, .94, .56, .86)]
    rearlamp(c, .93, .82, 4.02, .36, .19, [(a, 1-e_, 1-b, f, g) for a, b, e_, f, g in el]); underrun(c, 4.06, .56, .62, tape=not lo, arms=.46)
    if not lo: [marker(c, (1.166, .67, z), (1, 0, 0), AMB) for z in (-.80, .95)]; T.number(c, 'WET 88', (0, .82, 3.994), .52, .130, 1, 'shell')
    c.piv.update(doorR=[1.13, 1.24, -3.69], doorL=[-1.13, 1.24, -3.69], lights=[0, 1.04, -4.02], bumperF=[-1.16, .69, -4.02], bumperR=[-1.16, .56, 3.96]); c.meta.update(lamps=[[-.90, 1.03, -4.06], [.90, 1.03, -4.06]], tails=[[-.93, .82, 4.03], [.93, .82, 4.03]]); return c
if __name__ == '__main__': run(mixer)
