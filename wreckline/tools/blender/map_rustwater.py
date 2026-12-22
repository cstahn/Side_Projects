"""Rustwater's own models: cranes, wagons, boats, light masts, tanks, the big propeller, a roller door and a forklift to break.
Usage: /opt/bvenv/bin/python tools/blender/map_rustwater.py public/assets/map_rustwater.bin [names...]

Names start with rw_ (static models for WorldBuilder.model and set pieces) or p_ (breakable props, see src/world/propdefs-rustwater.ts).
Origin on the ground in the middle. `_lo` = far version. The ship-to-shore crane (rw_sts) carries a part index, so the set piece can take it apart."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import props as P
from props import *

OR = paint('#d0702c', .4); ORD = paint('#8a4420', .35); STEELB = paint('#4a5c66', .4); CREAM = paint('#c8ccbc', .35); TEALP = paint('#2c6e6a', .4)
FLOOD = glow('#e4efff', .8); GREENL = glow('#5dff9c', .6); REDL = glow('#ff3b36', .95); WIN = glow('#ffd8a0', .22); BLACK = paint('#15161c', .3)
def cont(c, c2): return S(c, MATTE, .35, col2=c2, layer=LI('container'))
RUSTY = S('#8a4a2c', MATTE, .15, col2='#4a2a20', layer=LI('corrugated')); TANKW = S('#c2c6bc', MATTE, .4, col2='#7a5238', layer=LI('corrugated'))

def hilo(name, fn, rays=26, dist=2.0, ground=True, strength=.85, lo=True):
    """Full and far version of one drawing."""
    out = []; P.LOW = False; m = PM(name); fn(m); out.append((m.finish(rays=rays, dist=dist, ground=ground, strength=strength), m.tris()))
    if lo: P.LOW = True; q = PM(name+'_lo'); fn(q); out.append((q.finish(rays=12, dist=dist, ground=ground, strength=strength), q.tris())); P.LOW = False
    return out
def low(): return P.LOW

# ------------------------------------------------------------------ ship-to-shore crane. x along the boom (water = -x), legs at x +-20, z +-9
LEGX, LEGZ, GY = 20.0, 9.0, 30.0
def leg_frame(m, s, stub=False):
    x = s*LEGX
    for q in (-1, 1):
        m.box(1.5, GY-1.2, 1.3, OR, x=x, y=1.2, z=q*LEGZ, bevel=.10, skip=('-y', '+y')); m.box(2.2, 1.2, 4.6, BLACK, x=x, y=0, z=q*LEGZ, bevel=.12)
        if not low():
            for k in range(3): m.cyl(.46, .5, IRON, x=x, y=.46, z=q*LEGZ-1.4+k*1.4, axis='x', seg=8)
            for k in range(3): m.box(1.54, .55, 1.34, INK if k % 2 else YELLOW, x=x, y=1.4+k*.55, z=q*LEGZ, skip=('-y', '+y'))
    m.box(1.3, 1.5, LEGZ*2+1, ORD, x=x, y=1.1, bevel=.08); m.box(1.2, 1.4, LEGZ*2, OR, x=x, y=12.8, bevel=.06); m.box(1.2, 1.4, LEGZ*2, OR, x=x, y=GY-1.6, bevel=.06)
    m.bar((x, 14.2, -LEGZ), (x, GY-1.6, 0), .38, OR, seg=6); m.bar((x, 14.2, LEGZ), (x, GY-1.6, 0), .38, OR, seg=6)
    if s > 0 and not low():  # stairs up the land side leg
        for k in range(9): z0, z1 = (LEGZ+1.2, LEGZ+3.6) if k % 2 else (LEGZ+3.6, LEGZ+1.2); m.bar((x+1.2, 1.4+k*3, z0), (x+1.2, 4.4+k*3, z1), .10, STEEL, seg=4); m.box(1.0, .10, 3.2, IRON, x=x+1.2, y=4.3+k*3, z=LEGZ+2.4)
    m.box(.12, 1.7, 5.6, INK, x=x+s*.74, y=12.65, z=0); m.box(.05, .10, 5.4, SODIUM, x=x+s*.84, y=14.4, z=0)
def ties(m):
    for q in (-1, 1): m.box(LEGX*2, 1.3, 1.0, OR, y=13.2, z=q*LEGZ, bevel=.06); m.bar((-LEGX, 14.2, q*LEGZ), (0, GY-1, q*LEGZ), .32, ORD, seg=6); m.bar((LEGX, 14.2, q*LEGZ), (0, GY-1, q*LEGZ), .32, ORD, seg=6)
def top(m, hinge=(0, 0, 0)):
    ox, oy = hinge[0], hinge[1]; m.at(-ox, -oy, 0); X0, X1 = -78.0, 34.0
    for q in (-1, 1):
        m.box(X1-X0, 2.0, 1.1, OR, x=(X0+X1)/2, y=GY, z=q*3.1, bevel=.08); m.box(X1-X0-1, .10, .05, REDL if False else SODIUM, x=(X0+X1)/2, y=GY+.25, z=q*3.68)
        if not low():
            for k in range(12): m.box(.08, .9, .08, STEEL, x=X0+2+k*9.8, y=GY+2, z=q*4.2)
            m.box(X1-X0-2, .06, .06, STEEL, x=(X0+X1)/2, y=GY+2.85, z=q*4.2); m.box(X1-X0-2, .08, 1.0, IRON, x=(X0+X1)/2, y=GY+1.95, z=q*3.9)
    for k in range(10 if not low() else 4): m.box(.5, .6, 6.2, ORD, x=lerp(X0+1, X1-1, k/(9 if not low() else 3)), y=GY+.5)
    m.box(1.3, 1.5, 8.6, OR, x=-LEGX, y=GY-1.0); m.box(1.3, 1.5, 8.6, OR, x=LEGX, y=GY-1.0)
    A = (-16.0, 47.0, 0)       # tower head and stays
    for q in (-1, 1):
        m.bar((-LEGX, GY+1, q*3.4), (A[0], A[1], q*1.2), .50, OR, seg=6); m.bar((-6, GY+1, q*3.4), (A[0], A[1], q*1.2), .42, OR, seg=6)
        for x in (-48, -71): m.bar((A[0], A[1]-.4, q*1.2), (x, GY+2, q*3.1), .16, STEELB, seg=4)
        m.bar((A[0], A[1]-.4, q*1.2), (LEGX+4, GY+2, q*3.1), .18, STEELB, seg=4)
    m.box(1.4, 1.2, 3.6, OR, x=A[0], y=A[1]-.6, bevel=.08); m.bar((A[0], A[1]+.6, 0), (A[0], A[1]+1.6, 0), .10, IRON)
    for x, y in ((X0+.2, GY+2.6), (A[0], A[1]+1.7), (X1-.6, GY+2.6)): m.ball(.34, REDL, x=x, y=y, seg=8, rings=5)
    # machinery house with lit windows and the firm's name
    m.box(15, 5.4, 9.2, CREAM, x=20.5, y=GY+2.1, bevel=.16); m.box(15.4, .3, 9.6, ORD, x=20.5, y=GY+7.5)
    for q in (0, PI):
        m.at(20.5, 0, 0, ry=q); m.raw([(6.6, GY+3.0, -4.63), (-6.6, GY+3.0, -4.63), (-6.6, GY+4.0, -4.63), (6.6, GY+4.0, -4.63)][::-1], [(0, 0)]*4, WIN)
        if not low(): letters(m, 'OVERKILL', 0, GY+5.9, -4.64, 1.5, INK, .16)
        m.pop()
    # trolley, cab and the lights under it
    m.box(5.4, .9, 5.2, IRON, x=2, y=GY-1.0, bevel=.06); m.box(2.6, 2.5, 2.4, CREAM, x=6.2, y=GY-3.6, z=1.6, bevel=.12); m.box(2.64, 1.1, 2.44, GLASS_, x=6.2, y=GY-3.0, z=1.6)
    for x in (-60, -36, -9, 5, 28): m.box(1.6, .22, 1.2, FLOOD, x=x, y=GY-.24, z=3.1); m.box(1.6, .22, 1.2, FLOOD, x=x, y=GY-.24, z=-3.1)
    m.pop()
def sts(m):  # the part index in aMat.w tells the set piece what to tear apart: 1 water-side legs, 2 land-side legs, 3 ties, 4 everything above
    m.part = 1; leg_frame(m, -1); m.part = 2; leg_frame(m, 1); m.part = 3; ties(m); m.part = 4; top(m); m.part = 0

def rtg(m):  # yard gantry over one maze block: spans 29 m along x, legs z +-4
    W, H = 14.6, 22.0
    for s in (-1, 1):
        for q in (-1, 1):
            m.box(.9, H-1.5, .9, YELLOW, x=s*W, y=1.5, z=q*4, bevel=.06, skip=('-y', '+y'))
            for k in (-1, 1): m.cyl(.75, .7, TYRE, x=s*W, y=.75, z=q*4+k*.95, axis='x', seg=9)
        m.box(1.1, 1.0, 11, STEELB, x=s*W, y=1.3, bevel=.06); m.box(.7, .7, 8.6, YELLOW, x=s*W, y=12); m.bar((s*W, 12.5, -4), (s*W, H-1, 4), .22, YELLOW, seg=5); m.box(.8, .3, 9, YSTRIP, x=s*W, y=2.4)
    for q in (-1, 1): m.box(W*2+3, 1.7, .9, YELLOW, y=H-.6, z=q*2.2, bevel=.06); m.box(W*2, .10, .05, SODIUM, y=H-.3, z=q*2.68)
    m.box(4, 1.2, 5.4, IRON, x=3, y=H+1.0, bevel=.06); m.box(2.2, 2.2, 2.0, CREAM, x=6.4, y=H-3.0, z=1.2, bevel=.1); m.box(2.24, 1.0, 2.04, GLASS_, x=6.4, y=H-2.4, z=1.2)
    for x in (-9, 9): m.box(1.2, .2, .9, FLOOD, x=x, y=H-.85, z=2.2)
    for x in (.8, 5.2): m.bar((x, H, -.9), (x, 13.2, -.9), .06, IRON, seg=3); m.bar((x, H, .9), (x, 13.2, .9), .06, IRON, seg=3)
    m.box(6.2, .5, 2.4, YELLOW, x=3, y=12.7); m.ball(.28, REDL, x=-W, y=H+1.5, seg=8, rings=5); m.ball(.28, REDL, x=W, y=H+1.5, seg=8, rings=5)
    cw = cont('#b0521f', '#e8dcc0'); m.box(6.1, 2.55, 2.4, S('#b0521f', MATTE, .3), x=3, y=10.1)
    for q in (0, PI): m.at(3, 0, 0, ry=q); m.raw([(-3.05, 10.1, -1.22), (-3.05, 12.65, -1.22), (3.05, 12.65, -1.22), (3.05, 10.1, -1.22)], [(1, 0), (1, 1), (0, 1), (0, 0)], cw); m.pop()

def dockcrane(m):  # level-luffing jib crane, jib towards -z
    for s in (-1, 1):
        for q in (-1, 1): m.bar((s*2.6, 0, q*2.6), (s*1.3, 9.5, q*1.3), .28, TEALP, seg=6); m.box(1.0, .5, 1.0, CONC, x=s*2.6, z=q*2.6)
        m.box(.3, .3, 4.2, TEALP, x=s*2.1, y=3.6); m.box(4.2, .3, .3, TEALP, y=3.6, z=s*2.1)
    m.cyl(1.7, .7, IRON, y=9.4, seg=14); m.box(3.6, 3.4, 5.2, TEALP, y=10.1, z=1.2, bevel=.15); m.box(3.64, 1.1, 1.8, GLASS_, y=11.9, z=-.9); m.box(2.6, 1.6, 1.6, ORD, y=10.2, z=4.2, bevel=.1)
    tip = (0, 24, -17)
    for s in (-1, 1): m.bar((s*1.3, 11.4, -1.6), (s*.2, tip[1], tip[2]), .20, TEALP, seg=5); m.bar((s*1.0, 13.5, 1.6), (0, 20.5, .6), .18, TEALP, seg=5)
    for k in range(1, 7): t = k/7; w = lerp(1.3, .2, t); m.bar((-w, lerp(11.4, 24, t), lerp(-1.6, -17, t)), (w, lerp(11.4, 24, t), lerp(-1.6, -17, t)), .10, TEALP, seg=4)
    m.bar((0, 20.5, .6), tip, .10, IRON, seg=4); m.bar(tip, (0, 9.0, -17), .05, IRON, seg=3); m.box(.6, 1.0, .5, YELLOW, y=8.2, z=-17, bevel=.05); m.ball(.24, REDL, y=24.4, z=-17, seg=8, rings=5); m.box(1.6, .18, .6, FLOOD, y=11.6, z=-1.5)

def wagon(m, body):
    if low():  # 50 m and further away: a frame, two bogies, a load
        m.box(12.6, .5, 2.6, BLACK, y=.95, skip=('-y',))
        for x in (-4.4, 4.4): m.box(3.0, .9, 2.0, INK, x=x, y=.05, skip=('-y', '+y'))
        body(m); return
    m.box(12.6, .5, 2.6, BLACK, y=.95, bevel=.04)
    for s in (-1, 1):
        for k in (-1, 1):
            for q in (-1, 1): m.cyl(.46, .16, STEEL, x=s*4.4+k*.95, y=.48, z=q*.78, axis='z', seg=6)
        m.box(2.9, .4, .24, IRON, x=s*4.4, y=.42, z=1.0); m.box(2.9, .4, .24, IRON, x=s*4.4, y=.42, z=-1.0); m.cyl(.24, .5, STEEL, x=s*6.5, y=1.15, z=.8, axis='x', seg=6); m.cyl(.24, .5, STEEL, x=s*6.5, y=1.15, z=-.8, axis='x', seg=6); m.box(.06, .22, .22, RSTRIP, x=s*6.34, y=1.0, z=1.15)
    body(m)
def w_flat(m): wagon(m, lambda m: (m.box(12.9, .14, 2.7, WOOD, y=1.18), [m.box(.12, 1.0, .12, IRON, x=x, y=1.2, z=q*1.36) for x in (-6.2, 6.2) for q in (-1, 1)]))
def w_tank(m):
    def body(m):
        if low(): m.cyl(1.42, 12.0, TINT, y=2.75, axis='x', seg=8); m.cyl(1.46, 1.0, WHITE, y=2.75, axis='x', seg=8, caps=False); m.box(8.6, .3, .7, IRON, y=4.1, skip=('-y',)); return
        m.cyl(1.42, 11.0, TINT, y=2.75, axis='x', seg=14, caps=False); m.ball(1.42, TINT, x=5.5, y=2.75, sx=.35, seg=10, rings=6); m.ball(1.42, TINT, x=-5.5, y=2.75, sx=.35, seg=10, rings=6)
        m.cyl(.55, .5, IRON, y=4.1, seg=10); m.box(8.6, .08, .7, IRON, y=4.2); m.cyl(1.44, 1.0, WHITE, y=2.75, axis='x', seg=14, caps=False)
        for s in (-1, 1): m.box(.3, 1.2, 2.2, BLACK, x=s*3.6, y=1.3); m.bar((s*.6, 1.2, 1.45), (s*.6, 4.2, 1.2), .04, STEEL, seg=3); m.panel(.9, .9, S('#ffffff', SCREEN, .2, .12, layer=LI('posters')), x=2.2, y=2.3, z=s*1.46, ry=0 if s < 0 else PI, uv=RC('posters', 'sign_danger'))
    wagon(m, body)
def w_hopper(m):
    def body(m):
        prof = [(-1.4, 4.0), (-1.4, 2.4), (-.7, 1.25), (.7, 1.25), (1.4, 2.4), (1.4, 4.0)]; m.extrude(prof, 11.6, TINT, axis='x')
        if low(): m.box(11.6, .3, 2.6, S('#4a4038', MATTE, .1), y=3.9, skip=('-y',)); return
        for k in range(6): x = -5.2+k*2.08; m.box(.16, 1.6, .16, TINT, x=x, y=2.4, z=1.46, skip=('-y', '+y')); m.box(.16, 1.6, .16, TINT, x=x, y=2.4, z=-1.46, skip=('-y', '+y'))
        m.box(11.8, .16, 3.0, IRON, y=3.95); m.ball(1.2, S('#4a4038', MATTE, .1, layer=LI('sand'), col2='#2a241e'), x=-2.6, y=4.0, sx=2.0, sy=.55, sz=1.0, seg=9, rings=5); m.ball(1.2, S('#4a4038', MATTE, .1), x=2.8, y=4.0, sx=2.1, sy=.45, sz=1.0, seg=9, rings=5)
    wagon(m, body)

def hull(m, L, W, H, sheer, st, st2, y0=-.7, n=14):
    """Boat hull along z, bow at -z. Water line about y = 0."""
    def f(u, v):
        z = lerp(L/2, -L/2, u); t = max(0, (u-.5)/.5); w = W/2*(1-t**2.2)*(0.86+.14*min(1, u*6)); top_ = H+sheer*t*t; a = (v-.5)*2; k = abs(a)
        return (math.copysign(w*min(1, k**.55*1.06), a)*(1 if w > .02 else 0), lerp(y0*(1-t**3*.6), top_, k**1.7), z)
    m.grid(f, n, 10, st, colfn=lambda f_: st2 if f_.calc_center_median()[1] < .12 else None, flip=False)
    m.grid(lambda u, v: (f(u, 0)[0]*(1-2*v)*.98, f(u, 0)[1]-.18, f(u, 0)[2]), n, 1, WOOD2, flip=False); tr = [f(0, k/10) for k in range(11)]; m.poly(tr[::-1], st)
def boat(m):
    hull(m, 9.6, 3.1, 1.15, .9, TINT, paint('#7a2c20', .4)); m.box(1.9, 1.7, 2.6, WHITE, y=.8, z=.9, bevel=.08); m.box(2.2, .12, 3.0, TEAL, y=2.5, z=.9, bevel=.03); m.box(1.94, .6, 2.2, WIN, y=1.65, z=.75)
    m.bar((0, 2.5, 1.6), (0, 5.4, 1.6), .06, WOOD2); m.bar((0, 4.4, 1.6), (0, 2.6, 4.4), .05, WOOD2); m.ball(.13, WARM, y=5.45, z=1.6, seg=6, rings=4); m.box(.16, .16, .16, REDL, x=-1.0, y=2.62, z=-.3); m.box(.16, .16, .16, GREENL, x=1.0, y=2.62, z=-.3)
    for i in range(3): m.box(.8, .5, .7, [ORANGE, BLUE, YELLOW][i], x=-.7+i*.7, y=.75, z=3.1-(i % 2)*.4, bevel=.04)
    if not low():
        for s in (-1, 1):
            for z in (-1.5, .6, 2.6): m.cyl(.26, .2, TYRE, x=s*1.62, y=.6, z=z, axis='x', seg=8)
def tug(m):
    hull(m, 19, 6.8, 1.9, 1.7, TINT, paint('#241f22', .4), y0=-1.4, n=16); m.box(4.4, 2.4, 7.4, CREAM, y=1.7, z=.4, bevel=.14); m.box(3.4, 2.2, 3.4, CREAM, y=4.1, z=-1.0, bevel=.12); m.box(3.46, 1.0, 3.46, WIN, y=5.0, z=-1.0); m.box(4.0, .16, 4.2, ORD, y=6.3, z=-1.0)
    m.cyl(.8, 3.4, paint('#d0702c', .4), y=4.1, z=3.0, seg=12); m.cyl(.82, .5, INK, y=6.6, z=3.0, seg=12); m.bar((0, 6.4, -.4), (0, 10.4, -.4), .10, STEEL); m.ball(.16, WARM, y=10.5, z=-.4, seg=6, rings=4); m.box(1.2, .9, 1.0, IRON, y=1.6, z=6.6, bevel=.08)
    for s in (-1, 1):
        m.box(.24, .24, .24, GREENL if s > 0 else REDL, x=s*1.9, y=6.0, z=-2.2)
        for z in (-6, -2, 2, 6): m.cyl(.45, .3, TYRE, x=s*3.45*(1 if z > -4 else .84), y=1.4, z=z, axis='x', seg=8)

def prop_(m):  # propeller about z, rudder behind it
    BR = S('#c08a3a', METAL, .8, smooth=60); m.cyl(.9, 1.7, BR, axis='z', seg=14, bevel=.12); m.ball(.8, BR, z=.95, sz=.9, seg=12, rings=8)
    for i in range(5):
        a = i*2*PI/5; m.at(0, 0, 0, rz=a)
        def f(u, v): r = lerp(.7, 3.6, u); c = 1.35*sin(PI*min(1, .22+u*.80))**.8; tw = lerp(1.0, .35, u); k = (v-.5)*2*c; return (k*cos(tw)+u*u*.5, r, k*sin(tw))
        m.grid(f, 5, 3, BR, flip=False); m.grid(f, 5, 3, BR, flip=True); m.pop()
    m.box(.5, 6.2, 2.6, paint('#7a2c20', .35), y=-2.9, z=3.2, bevel=.12); m.cyl(.3, 2.4, STEEL, y=3.2, z=2.4, seg=8)

def mast(m):  # 23 m light mast
    m.box(1.6, .8, 1.6, CONC, bevel=.06); m.cyl(.34, 21.8, STEELB, y=.8, r2=.17, seg=8, caps=False); m.cyl(1.5, .16, IRON, y=22.5, seg=12); m.cyl(.5, .9, IRON, y=22.2, seg=8); m.box(.74, .5, .74, YSTRIP, y=1.5)
    for i in range(6): a = i*PI/3; m.at(0, 22.35, 0, ry=a); m.box(1.0, .72, .30, IRON, z=-1.75, y=-.36, rx=.55); m.box(.86, .58, .06, FLOOD, z=-1.92, y=-.34, rx=.55); m.pop()
def bollard_(m): m.cyl(.62, .16, CONC, seg=12); m.cyl(.36, .62, IRON, y=.12, seg=12, r2=.32); m.cyl(.32, .16, IRON, y=.7, r2=.54, seg=12); m.cyl(.54, .14, IRON, y=.86, r2=.38, seg=12); m.cyl(.40, .10, YSTRIP, y=.36, seg=12, caps=False)

# ------------------------------------------------------------------ the fuel depot
def tank(m):  # upright tank r 8.5, h 11, white with a red band
    seg = 26; m.cyl(8.5, 8.0, TANKW, seg=seg, caps=False); m.cyl(8.54, 1.3, RED, y=8.0, seg=seg, caps=False); m.cyl(8.5, 1.7, TANKW, y=9.3, seg=seg, caps=False)
    for y in (2.6, 5.3): m.cyl(8.62, .18, STEELB, y=y, seg=seg, caps=False)
    if not low():
        for k in range(16): a = .4+k*.105; m.box(1.0, .10, .8, IRON, x=8.95*cos(a), y=.5+k*.66, z=8.95*sin(a), ry=-a)
        m.tube([(9.4*cos(.4+k*.105), 1.5+k*.66, 9.4*sin(.4+k*.105)) for k in range(16)], .05, YELLOW, seg=4)
        for k in range(4): m.at(0, 0, 0, ry=k*PI/2+.5); m.panel(1.8, 1.8, S('#ffffff', SCREEN, .2, .16, layer=LI('posters')), y=3.1, z=-8.62, uv=RC('posters', 'sign_danger')); m.pop()
def lid(m):  # origin at its middle
    m.cyl(8.7, 1.5, TANKW, y=-.3, r2=1.2, seg=26); m.cyl(8.75, .3, RED, y=-.45, seg=26); m.cyl(.7, .8, IRON, y=1.1, seg=10); m.box(.3, .3, .3, REDL, x=.6, y=1.9); m.box(.1, 1.0, 5, YELLOW, x=1.2, y=.6)
def burst(m):  # what is left: a torn ring, black inside, glowing at the bottom
    blk = S('#1c1614', MATTE, .1, smooth=20); sc = S('#5a4438', MATTE, .15, col2='#2a1c16', layer=LI('corrugated')); r = random.Random(5); n = 26; hs = [r.uniform(2.2, 5.8) for _ in range(n)]
    for i in range(n):
        j = (i+1) % n; a, b = 2*PI*i/n, 2*PI*j/n; k0, k1 = 8.5+hs[i]*.10, 8.5+hs[j]*.10; A = (8.5*cos(a), 0, 8.5*sin(a)); B = (8.5*cos(b), 0, 8.5*sin(b)); C = (k1*cos(b), hs[j], k1*sin(b)); D = (k0*cos(a), hs[i], k0*sin(a)); m.poly([A, D, C, B], sc); m.poly([A, B, C, D], blk)
    m.cyl(8.2, .12, S('#3a1c10', MATTE, .1), y=.1, seg=20)
    for i in range(11): a, d = r.uniform(0, 6.28), r.uniform(1, 7.2); m.box(r.uniform(.6, 1.6), r.uniform(.1, .5), r.uniform(.4, 1.2), glow('#ff6a1e', .5) if i % 3 == 0 else blk, x=d*cos(a), y=.15, z=d*sin(a), ry=a)
def roller(m):  # horizontal tank, axle along z, origin at its middle: r 2.3, 9.6 long
    m.cyl(2.3, 7.6, WHITE, axis='z', seg=16, caps=False); m.cyl(2.33, 1.3, RED, axis='z', seg=16, caps=False)
    for s in (-1, 1): m.ball(2.3, WHITE, z=s*3.8, sz=.42, seg=14, rings=6); m.cyl(2.36, .22, STEELB, z=s*2.5, axis='z', seg=16, caps=False)
    m.cyl(.5, .7, IRON, y=2.2, seg=10)
    for q in range(3): m.at(0, 0, 0, rz=q*2*PI/3+.5); m.panel(1.7, 1.7, S('#ffffff', SCREEN, .2, .16, layer=LI('posters')), x=2.34, y=-.85, z=-2.0, ry=-PI/2, uv=RC('posters', 'sign_danger')); m.box(.05, .5, 5.8, INK, x=2.30, y=-.25, z=.6); m.pop()
def cradle(m):
    for z in (-2.5, 2.5): m.box(4.4, 1.5, .7, CONC, z=z, bevel=.08, taper=(.8, 1)); m.box(.5, 1.3, .5, CONC, x=-1.9, y=1.2, z=z); m.box(.5, 1.3, .5, CONC, x=1.9, y=1.2, z=z)
    m.box(3.6, .12, 6.6, IRON, y=.02)

# ------------------------------------------------------------------ magenta outlines, only drawn while the player can fire the piece
MAG = glow('#ff2e9a', .55)
def g_sts(m):
    for s in (-1, 1):
        for q in (-1, 1): m.box(.16, GY, .16, MAG, x=s*LEGX+s*.9, z=q*(LEGZ+.8))
        m.box(112, .16, .16, MAG, x=-22, y=GY+2.2, z=s*3.8)
def g_tank(m):
    for y in (.3, 10.9): m.tube([(8.7*cos(2*PI*k/24), y, 8.7*sin(2*PI*k/24)) for k in range(25)][::2]+[(8.7, y, 0)], .09, MAG, seg=3)

# ------------------------------------------------------------------ breakable props
def roller_door():
    p = Prop('roller_door', .10, seed=11); W, H = 4.1, 5.8; n = 4; ks = [p.k() for _ in range(n)]
    for i, a in enumerate(ks):
        y0, h = i*H/n, H/n; a.box(W, h-.03, .10, TINT, y=y0, bevel=.02)
        if not low():
            for k in range(4): a.box(W-.06, .05, .14, DSTEEL if k == 0 else TINT, y=y0+.12+k*h/4)
        if i == 0: a.box(W, .18, .16, YSTRIP, y=.02); [a.box(.34, .19, .165, INK, x=-1.8+j*.72, y=.015) for j in range(6)]
        if i == 1: a.box(1.6, .5, .13, WIN, y=y0+.5); a.box(1.8, .07, .16, INK, y=y0+.44)
    return p
def forklift():
    p = Prop('forklift', .08, seed=4); b, c, f, w = p.k(), p.k(), p.k(), p.k(whole=True)
    b.box(1.15, .75, 1.5, TINT, y=.32, z=.35, bevel=.09); b.box(1.2, .5, .5, IRON, y=.42, z=1.05, bevel=.08); b.box(.5, .12, .5, INK, y=1.07, z=.3, bevel=.03); b.box(.5, .55, .12, INK, y=1.07, z=.56, bevel=.03)
    for s in (-1, 1): c.bar((s*.5, 1.0, .85), (s*.46, 2.1, .6), .045, IRON); c.bar((s*.5, 1.0, -.35), (s*.46, 2.1, -.1), .045, IRON)
    c.box(1.1, .07, .95, IRON, y=2.08, z=.25); c.cyl(.09, .14, NAMBER, y=2.15, z=.45, seg=8)
    for s in (-1, 1): f.box(.12, 2.1, .14, DSTEEL, x=s*.36, y=.12, z=-.52); f.box(.14, .06, 1.0, STEEL, x=s*.28, y=.10, z=-1.05)
    f.box(.95, .5, .08, STEEL, y=.2, z=-.62); f.box(.2, .12, .06, WARM, x=.46, y=1.5, z=-.62)
    for s in (-1, 1): w.cyl(.30, .24, TYRE, x=s*.52, y=.30, z=-.2, axis='x', seg=10); w.cyl(.24, .22, TYRE, x=s*.5, y=.24, z=.95, axis='x', seg=10); w.cyl(.13, .26, YELLOW, x=s*.52, y=.30, z=-.2, axis='x', seg=8)
    return p

MODELS = dict(sts=sts, rtg=rtg, dockcrane=dockcrane, wagon_flat=w_flat, wagon_tank=w_tank, wagon_hopper=w_hopper, boat=boat, tug=tug, prop=prop_, tank=tank)
PIECES = dict(lid=lid, burst=burst, roller=roller, cradle=cradle, g_sts=g_sts, g_tank=g_tank)
if __name__ == '__main__':
    out = sys.argv[1]; names = sys.argv[2:]; items = []
    for n, f in MODELS.items():
        if names and n not in names: continue
        for it, t in hilo('rw_'+n, f, lo=n != 'prop'): items.append(it); print(f"{it['name']:22s} {t:5d} tris  {it['P'].min(0).round(1)} {it['P'].max(0).round(1)}")
    for n, f in PIECES.items():
        if names and n not in names: continue
        for it, t in hilo('rw_'+n, f, ground=n in ('burst', 'cradle'), lo=False): items.append(it); print(f"{it['name']:22s} {t:5d} tris")
    for n, f in (('roller_door', roller_door), ('forklift', forklift)):
        if names and n not in names: continue
        P.LOW = False; it, t = f().out(); P.LOW = True; q, l = f().low(); P.LOW = False; items += it+[q]; print(f"p_{n:20s} {t:5d} tris  far {l}  pieces {[len(i['I'])//3 for i in it[1:]]}")
    write_pack(out, items)
