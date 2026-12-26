"""Models of Candy Coast: seaside props that break, fairground rides, the lighthouse, and the parts of the three set pieces.
Usage: /opt/bvenv/bin/python tools/blender/map_candy.py public/assets/map_candy.bin [names...]
       /opt/bvenv/bin/python tools/blender/map_candy.py --type src/world/districts/candy-type.ts    the letters of the signs (needs the Python package brotli)
Names: 'p_*' breakable props (src/world/propdefs-candy.ts), 'cc_*' scenery and set pieces ('<name>_lo' = far version).
The front of everything looks along -z. The wheel rolls along -z with its axle on x.

v0.2: real fairground machines. Painted steel, shiplap, plywood, canvas, fibreglass; bulbs are bulbs. Nothing shines that is not a lamp.
Wood, plaster and sheet steel carry the photographed surfaces of the world (TILE: metres per picture)."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import props as PR
from props import *
TILE = dict(plaster=3.0, stone=3.0, corrugated=4.0, sand=3.0, planks=4.0, shutter=4.6)

# light ignores its normal, so lamps may share their corners: a third of the bytes
def glow(c, k=.7): return S(c, GLOW, .5, k, smooth=180)
def tex(c, layer, k=.8, g=.12, sm=38): r = rgb(c); return S(c, MATTE, g, col2=tuple(v*k for v in r), layer=LI(layer), smooth=sm, uv=uv_tile(TILE[layer]))
def lap(c, k=1, g=.14): return tex(c, 'shutter', k, g)      # painted weatherboard, 12 cm
def wood(c, k=.85, g=.1): s = tex(c, 'planks', k, g); s.uv = uv_wood; return s      # every part gets its own board of the photograph
BULB = glow('#ffcf96', .72); LED = glow('#ffe4c2', .46); REDN = glow('#ff4a34', .7); SOFT = glow('#ffcf90', .15)
WHT = paint('#e6e2d8', .45); CREAM = paint('#e0d5be', .4); REDP = paint('#a5382c', .5); NAVY = paint('#2f4b63', .5); TEALP = paint('#4d7d7b', .45); OCHRE = paint('#c2913f', .45); DARK = paint('#2a2e30', .4); RUBB = paint('#1d1f20', .3)
CHROME = S('#c9cbcc', METAL, .85); STRIP = glow('#fff2dc', .17); STEEL = S('#8d9396', METAL, .5)
WHS = S('#e6e2d8', MATTE, .45, smooth=180); GVS = S('#8d9396', METAL, .45, smooth=180); DKS = S('#2a2e30', MATTE, .4, smooth=180)   # for thin things: corners shared, a third of the bytes
CONCR = paint('#a49c8e', .1); STL = S('#dcd9d0', MATTE, .5, smooth=180); BRASS = S('#b58d48', METAL, .62); GALV = S('#8d9396', METAL, .45); WOODN = wood('#a3896a'); WOODG = wood('#80715f'); CSTONE = tex('#b3aa99', 'stone', .6)
# the lowest two thirds of this layer carry somebody's spray can: huts and boats stay in the strip above it
TT0 = S('#ffffff', PAINT, .3); TTL = S('#ffffff', PAINT, .2, col2='#ffffff', layer=LI('shutter'), smooth=38, uv=uv_band(.69, .99, 4.6)); TTG = S('#ffffff', PAINT, .9, smooth=55)
def low(): return PR.LOW
def circ(n, r, y=0, a0=0.0): return [(r*cos(a0+2*PI*i/n), y, r*sin(a0+2*PI*i/n)) for i in range(n)]
def oct_(m, x, y, z, r, st):
    """A bulb: eight triangles."""
    P = [(x, y+r*1.15, z), (x, y-r*1.15, z)]; R = [(x+r, y, z), (x, y, z-r), (x-r, y, z), (x, y, z+r)]; q = [(0, 0)]*3
    for i in range(4): a, b = R[i], R[(i+1) % 4]; m.raw([P[0], a, b], q, st, (0, 1, 0)); m.raw([P[1], b, a], q, st, (0, 1, 0))
def ring(m, n, r, y, st, k=.09):
    """Bulbs round a circle."""
    for p in circ(n, r, y): oct_(m, *p, k, st)
def shell(m, prof, seg, st, colfn=None):
    """Turned shape: prof = [(radius, y)...] from the foot up."""
    N = len(prof)-1; m.grid(lambda u, v: (lambda r, y: (r*cos(u*2*PI), y, -r*sin(u*2*PI)))(*prof[int(round(v*N))]), seg, N, st, colfn)

# ------------------------------------------------------------------------------------------------ breakable
def beach_hut():
    """Shiplap painted by its owner and bleached since, on short stilts, felt roof, white boards at the corners, a door with a round window."""
    p = Prop('beach_hut', .02); W, D, H = 2.3, 2.4, 2.25; w1, w2, w3, w4, rf, rb = [p.k() for _ in range(6)]; roof = paint('#8b857a', .1)
    for sx in (-1, 1):
        for sz in (() if low() else (-1, 1)): (w1 if sz < 0 else w3).box(.14, .36, .14, S('#80715f', MATTE, .1, smooth=180), x=sx*(W/2-.12), z=sz*(D/2-.12)); (w1 if sz < 0 else w3).box(.11, H-.40, .11, WHS, x=sx*(W/2-.02), y=.41, z=sz*(D/2-.02))
    w3.box(W+.06, .08, D+.06, WOODG, y=.34) if not low() else w3.box(W-.2, .4, D-.2, paint('#3a332b', 0), y=.0, skip=('-y', '+y'))
    for m, w, ry, x, z in ((w1, W, 0, 0, -D/2+.04), (w2, D, PI/2, -W/2+.04, 0), (w3, W, PI, 0, D/2-.04), (w4, D, -PI/2, W/2-.04, 0)): m.at(x, .42, z, ry=ry); m.box(w-.06, H-.42, .06, TTL); m.pop()
    w1.box(1.0, 1.74, .05, WHS, y=.42, z=-D/2); w1.box(.8, 1.62, .04, lap('#6d8792'), y=.45, z=-D/2-.03); w1.cyl(.17, .03, S('#24303a', GLASS, 1), y=1.6, z=-D/2-.055, axis='z', seg=10); w1.box(.05, .16, .05, BRASS, x=.32, y=1.2, z=-D/2-.07); w1.box(1.3, .12, .34, S('#80715f', MATTE, .1, smooth=180), y=.18, z=-D/2-.2); w1.cyl(.05, .13, BULB, y=2.2, z=-D/2-.14, r2=.07, seg=6)
    for m, z, s_ in ((w1, -D/2+.03, 1), (w3, D/2-.03, -1)): m.raw([(-W/2, H, z), (0, H+.95, z), (W/2, H, z)][::s_], None, TTL)
    for m, s_ in ((rf, -1), (rb, 1)):
        a = math.atan2(.95, W/2); L = math.hypot(.95, W/2)+.28; m.at(s_*(W/4+.06), H+.475-.04, 0, rz=-s_*a); m.box(L, .07, D+.5, roof); [m.box(L, .15, .04, WHS, y=-.09, z=q*(D/2+.26)) for q in (() if low() else (-1, 1))]; m.pop()
    return p

def guard_tower():
    p = Prop('guard_tower', .03); a, b, c, d = [p.k() for _ in range(4)]; red = paint('#b23a2c', .35); W_ = paint('#dcd6c8', .3); WOODN = S('#a08a6c', MATTE, .1, smooth=60)
    for sx in (-1, 1):
        for sz in (-1, 1): (a if sx < 0 else b).bar((sx*1.05, 0, sz*1.0), (sx*.72, 3.0, sz*.7), .065, W_)
        (a if sx < 0 else b).bar((sx*.98, .7, -.95), (sx*.8, 2.4, .72), .035, W_); (a if sx < 0 else b).bar((sx*.98, .7, .95), (sx*.8, 2.4, -.72), .035, W_)
    c.box(1.9, .1, 1.8, WOODN, y=2.95); c.box(1.5, .5, .06, red, y=3.4, z=.7); c.box(.95, .06, .8, W_, y=3.45, z=.15); c.box(.95, .8, .06, W_, y=3.5, z=.52, rx=.12)
    for sx in (-1, 1): d.bar((sx*.85, 3.05, .8), (sx*.85, 4.75, .8), .03, WHT); d.bar((sx*.85, 3.05, -.8), (sx*.85, 4.55, -.8), .03, WHT); c.bar((sx*.9, 3.7, -.85), (sx*.9, 3.7, .85), .025, WHT)
    n = 6; q = [(0, 0)]*4
    for i in range(n): x0 = -1.05+2.1*i/n; st = red if i % 2 else CREAM; d.raw([(x0, 4.8, .95), (x0+2.1/n, 4.8, .95), (x0+2.1/n, 4.5, -1.0), (x0, 4.5, -1.0)], q, st); d.raw([(x0, 4.5, -1.0), (x0+2.1/n, 4.5, -1.0), (x0+2.1/n, 4.8, .95), (x0, 4.8, .95)], q, st); d.raw([(x0, 4.32, -1.0), (x0, 4.5, -1.0), (x0+2.1/n, 4.5, -1.0), (x0+2.1/n, 4.32, -1.0)], q, st)
    [b.tube([(1.0, 2.1+.28*cos(t), -.1+.28*sin(t)) for t in (PI/2*i+PI/4*k for k in range(-1, 2))], .085, S('#cf5a2a' if i % 2 else '#e6e2d8', MATTE, .45, smooth=180), seg=4, caps=False) for i in range(4)]; a.box(.9, .34, .04, STRIP, y=2.55, z=-.88)
    for i in range(4): a.box(.6, .05, .08, WOODN, y=.5+i*.6, z=-1.02+i*.07)
    return p

def dodgem():
    p = Prop('dodgem', .04); a, b, c, d = [p.k() for _ in range(4)]
    a.ball(1.0, RUBB, 0, .30, 0, seg=14, rings=5, sx=.88, sy=.17, sz=1.18); b.ball(1.0, TTG, 0, .42, -.05, seg=14, rings=6, sx=.70, sy=.38, sz=1.0); b.box(.9, .3, .62, DARK, y=.62, z=.28)
    a.box(1.1, .05, .08, STRIP, y=.34, z=-1.2); c.box(.86, .46, .14, S('#6f3228', MATTE, .5), y=.6, z=.66, rx=.16, bevel=.04); c.cyl(.18, .04, DARK, y=.86, z=-.12, seg=9, rx=.9); c.cyl(.05, .05, CHROME, y=.88, z=-.14, seg=6, rx=.9)
    d.bar((0, .6, .86), (0, 2.5, .95), .018, CHROME); d.box(.18, .03, .3, STEEL, y=2.5, z=.95)
    for sx in (-1, 1): b.ball(.11, LED, sx*.34, .56, -.92, seg=7, rings=4); b.box(.04, .03, 1.3, CHROME, x=sx*.63, y=.53)
    return p

def deck_chair():
    p = Prop('deck_chair', .02); a = p.k(); b = p.k()
    for sx in (-1, 1): a.bar((sx*.32, 0, -.42), (sx*.32, 1.0, .42), .022, WOODN); a.bar((sx*.36, 0, .42), (sx*.36, .56, -.36), .022, WOODN)
    n = 5; q = [(0, 0)]*4; P = [(.52, -.34), (.30, -.02), (.52, .18), (.98, .41)]
    for i in range(n):
        x0 = -.29+.58*i/n; x1 = x0+.58/n; st = TT0 if i % 2 == 0 else CREAM
        for j in range(3): (y0, z0), (y1, z1) = P[j], P[j+1]; b.raw([(x0, y0, z0), (x0, y1, z1), (x1, y1, z1), (x1, y0, z0)], q, st); b.raw([(x1, y0, z0), (x1, y1, z1), (x0, y1, z1), (x0, y0, z0)], q, st)
    return p

def bonfire():
    """Driftwood, lit by somebody who has left since."""
    p = Prop('bonfire', .04); K = [p.k() for _ in range(2)]; n = 5 if low() else 6; char = paint('#241d1a', .1); WOODG = paint('#80715f', .05)
    for i in range(n): a = 2*PI*i/n; r = .72 if i % 2 else .6; m = K[i % 2]; A = (r*cos(a), 0, r*sin(a)); B = (-.12*cos(a), 1.1+.12*(i % 3), -.12*sin(a)); M_ = tuple(A[k]*.5+B[k]*.5 for k in range(3)); m.bar(A, M_, .085, WOODG); m.bar(M_, B, .075, char, r2=.05)
    K[0].cyl(.5, .14, glow('#ff5a18', .5), r2=.38, seg=7)
    for i, (x, z, h, r, c, g) in enumerate(((.1, .05, 1.35, .15, '#ffa03a', .66), (-.16, .1, 1.0, .14, '#ff7a22', .58), (.05, -.2, .85, .13, '#ff8a2c', .6), (-.05, -.02, .8, .1, '#ffd07a', .74))): K[i % 2].tube([(x, .12, z), (x*1.3, .12+h*.45, z*1.2), (x*.7+.06*(-1)**i, .12+h, z*.6)], r, glow(c, g), seg=4, r2=.01)
    return p

def sandcastle():
    p = Prop('sandcastle', .06); A = tex('#bfa680', 'sand', .78, .02, 60); a, b = [p.k() for _ in range(2)]; n = 6 if low() else 8
    a.cyl(.86, .36, A, r2=.66, seg=n)
    for m, x, z, r, h in ((a, -.38, -.3, .27, .62), (b, .3, .22, .36, 1.0), (b, .36, -.4, .22, .5), (a, -.34, .38, .24, .56)): m.cyl(r, h, A, x=x, y=.30, z=z, r2=r*.72, seg=n)
    b.bar((.3, 1.4, .22), (.3, 1.95, .22), .012, WOODN); q = [(0, 0)]*3; b.raw([(.3, 1.95, .22), (.3, 1.7, .22), (.68, 1.82, .22)], q, REDP); b.raw([(.68, 1.82, .22), (.3, 1.7, .22), (.3, 1.95, .22)], q, REDP)
    return p

def windbreak():
    p = Prop('windbreak', .02); b = p.k(); n = 6; q = [(0, 0)]*4
    for i in range(4): b.bar((-1.5+i, 0, .04*(-1)**i), (-1.5+i, 1.3, .04*(-1)**i), .02, WOODN)
    for i in range(n): x0 = -1.5+.5*i; x1 = x0+.5; st = TT0 if i % 2 == 0 else CREAM; b.raw([(x0, .12, 0), (x0, 1.16, 0), (x1, 1.16, 0), (x1, .12, 0)], q, st); b.raw([(x1, .12, 0), (x1, 1.16, 0), (x0, 1.16, 0), (x0, .12, 0)], q, st)
    return p

def swan():
    """Pedal boat, fibreglass, one careful owner."""
    p = Prop('swan', .03); W_ = S('#e9e5db', MATTE, .62, smooth=70); a, b, c = [p.k() for _ in range(3)]
    a.ball(1.0, W_, 0, .52, .1, seg=14, rings=7, sx=.92, sy=.52, sz=1.45); a.box(1.0, .1, 1.1, DARK, y=.92, z=.1)
    for sx in (-1, 1): b.ball(.6, W_, sx*.78, .78, .35, seg=9, rings=5, sx=.28, sy=.62, sz=1.25); a.box(.5, .4, .12, NAVY, x=sx*.27, y=.9, z=.6)
    c.tube([(0, .7, -1.05), (0, 1.15, -1.42), (0, 1.62, -1.3), (0, 1.86, -1.05), (0, 1.9, -1.2)], .17, W_, seg=8, r2=.13); c.ball(.22, W_, 0, 1.9, -1.22, seg=9, rings=6, sz=1.25); c.cyl(.09, .3, S('#c9692a', MATTE, .5, smooth=60), y=1.86, z=-1.55, axis='z', r2=.03, seg=7); c.ball(.035, DARK, .17, 1.98, -1.32, seg=4, rings=3); c.ball(.035, DARK, -.17, 1.98, -1.32, seg=4, rings=3)
    return p

# ------------------------------------------------------------------------------------------------ set piece: the wheel
WR, WN = 19.0, 20
def wheel(m):
    """Origin at the hub, axle along x. Two rims of lattice, joined by struts; spokes are thin rods under tension; a line of LEDs on every other one."""
    P = lambda x, r, i, k=0.0: (x, r*cos(2*PI*(i+k)/WN), r*sin(2*PI*(i+k)/WN)); LO = low(); r1 = WR*.885
    T = lambda a, b, r, st, seg=3: Mesh.tube(m, [a, b], r, st, seg, False)
    for sx in (-1, 1):
        x = sx*1.75
        loop = lambda xx, r, k, st, seg=3: Mesh.tube(m, [P(xx, r, i) for i in range(WN+1)], k, st, seg, False)
        loop(x, WR, .15, STL, 3 if LO else 5); loop(sx*1.92, WR*.55, .035 if not LO else .06, REDN if sx < 0 else LED); (None if LO else (loop(x, r1, .09, STL), loop(x+sx*.17, WR, .028, LED)))
        for i in range(WN):
            T(P(sx*2.4, 1.5, i), P(x, r1 if not LO else WR, i), .055 if not LO else .075, STL)
            if not LO: T(P(x, r1, i), P(x, WR, i, .5), .05, STL); T(P(x, WR, i, .5), P(x, r1, i+1), .05, STL)
            if i % 2 == 0: T(P(x*1.06+sx*.02, 3.2, i), P(x+sx*.09, r1-.3, i), .035 if not LO else .055, LED)
            if not (LO and i % 2): oct_(m, *P(x+sx*.2, WR, i), .15 if not LO else .24, BULB)
        m.cyl(1.7, .34, NAVY, x=sx*2.2, axis='x', seg=8 if LO else 18); m.cyl(.8, .5, GALV, x=sx*2.5, axis='x', seg=10)
        if not LO: Mesh.tube(m, [(sx*2.4, 1.4*cos(k*2*PI/14), 1.4*sin(k*2*PI/14)) for k in range(15)], .035, LED, 3, False)
    for i in range(WN): T(P(-1.75, WR, i), P(1.75, WR, i), .08, STL)
    m.cyl(.5, 7.4, GALV, axis='x', seg=8)
def gondola(m):
    """Hangs from its pin at the origin: fibreglass tub, bench, four rods, a canopy."""
    n = 6 if low() else 11; shell(m, [(.55, -2.8), (1.05, -2.62), (1.28, -2.2), (1.32, -1.75), (1.2, -1.75), (.3, -2.0)] if not low() else [(.7, -2.8), (1.28, -2.2), (1.32, -1.72), (.2, -1.9)], n, TTG); m.cyl(1.34, .05, WHT, y=-1.76, seg=n, caps=False)
    for i in range(4): a = PI/4+i*PI/2; m.bar((1.2*cos(a), -1.75, 1.2*sin(a)), (.95*cos(a), -.62, .95*sin(a)), .03, STL)
    shell(m, [(1.5, -.78), (1.52, -.66), (1.1, -.34), (.5, -.12), (.06, .0)] if not low() else [(1.52, -.72), (1.0, -.28), (.06, .0)], n, TTG); m.cyl(1.46, .02, CREAM, y=-.78, seg=n); m.bar((0, .1, 0), (0, -.02, 0), .08, GALV); oct_(m, 0, -.9, 0, .1, BULB)
    if not low(): ring(m, 8, 1.52, -.80, LED, .045)
def legs(m):
    """Two A-frames of steel tube on concrete feet, origin on the deck under the hub. Axle at y = 23.4 along x."""
    H = 23.4; LO = low()
    for sx in (-1, 1):
        x = sx*4.3
        for sz in (-1, 1):
            m.tube([(x+sx*1.1, 0, sz*9.5), (x-sx*.7, H, sz*.5)], .36, STL, seg=8, caps=False); m.box(2.2, .7, 2.2, CONCR, x=x+sx*1.1, z=sz*9.5); m.cyl(.62, .1, GALV, x=x+sx*1.08, y=.7, z=sz*9.3, seg=9); m.neon([(x+sx*1.5, 1.2, sz*9.05), (x-sx*.28, H-1.2, sz*.95)], LED, .035)
        for t in (.28, .55, .8): w = 9.5*(1-t)+.5*t; xx = x+sx*(1.1-1.8*t); m.tube([(xx, H*t, -w), (xx, H*t, w)], .16, STL, seg=6, caps=False)
        for a, b_ in ((.02, .28), (.28, .55), (.55, .8)):
            for s_ in (-1, 1): wa, wb = 9.5*(1-a)+.5*a, 9.5*(1-b_)+.5*b_; m.tube([(x+sx*(1.1-1.8*a), H*a, s_*wa), (x+sx*(1.1-1.8*b_), H*b_, -s_*wb)], .06, STL, seg=3, caps=False)
        m.cyl(1.0, .9, NAVY, x=x-sx*.7, y=H, axis='x', seg=12); m.cyl(.5, .3, GALV, x=x-sx*.1, y=H, axis='x', seg=8)
    if not LO: # the platform where one gets in, and its ticket box
        for sz in (-1, 1): m.box(6.2, .5, 2.4, GALV, y=0, z=sz*3.2, skip=('-y',))

# ------------------------------------------------------------------------------------------------ set piece: the cone
CL, CR = 7.6, 2.5
GMAG = glow('#ff2e9a', .95)
def wheel_g(m):
    """The pink outline that says you can set it off."""
    for sx in (-1, 1): m.neon([(sx*2.1, (WR+.55)*cos(2*PI*i/WN), (WR+.55)*sin(2*PI*i/WN)) for i in range(WN)], GMAG, .16, close=True); m.neon([(sx*2.9, 2.6*cos(2*PI*i/10), 2.6*sin(2*PI*i/10)) for i in range(10)], GMAG, .14, close=True)
def cone_g(m):
    for i in range(6): a = 2*PI*i/6; m.neon([(.2*cos(a), .1, .2*sin(a)), (CR*1.25*cos(a), CL-.3, CR*1.25*sin(a))], GMAG, .09)
    for r, y in ((CR*1.35, CL-.3), (3.0, CL+1.3), (2.5, CL+4.0)): m.neon([(r*cos(2*PI*i/14), y, r*sin(2*PI*i/14)) for i in range(14)], GMAG, .09, close=True)
def deck_g(m):
    """Along the two edges only: nothing glowing may lie across the driving line."""
    for sx in (-1, 1): m.neon([(sx*(DW/2-.2), .14, -DL/2), (sx*(DW/2-.2), .14, DL/2)], GMAG, .10)
def waffle(m): cone(m, 'waffle')
VANILLA, STRAW, MINT_ = '#e6d9bd', '#d49a93', '#a9c2a6'
def scoop_a(m): blob(m, 2.75, STRAW, 1)
def scoop_b(m): blob(m, 2.3, MINT_, 2)
def scoop_c(m): blob(m, 1.8, VANILLA, 3)
def blob(m, r, c, seed): m.ball(r, S(c, MATTE, .72, smooth=80), 0, 0, 0, seg=12 if low() else 14, rings=7 if low() else 9, sy=.86, jitter=.03, seed=seed)
def cone(m, part='all'):
    """Fibreglass on a steel frame, tip at the origin, about 16 m. Floodlit from the roof: a trace of light of its own stands for that."""
    lit = part == 'all'; fib = lambda c, k: S(c, GLOW, .6, k, smooth=70) if lit else S(c, MATTE, .55, smooth=70); wa = fib('#c98f52', .055); wd = fib('#9a6432', .04); n = 8 if low() else 13; k = 5 if low() else 7
    # waffle: ribs that cross, pressed into the cone
    def f(u, v):
        a = u*2*PI; y = v*CL; r = CR*(y/CL)*.98+.05; return (r*cos(a), y, -r*sin(a))
    def lay(q): c = q.calc_center_median(); a = math.atan2(c.z, c.x)/(2*PI)*n+1000; b = c.y/CL*k; return wd if (int(math.floor(a))+int(b)) % 2 else wa
    m.grid(f, n, k, wa, lay if low() else None)
    if not low():
        for s_ in (-1, 1):
            for i in range(6): m.tube([(lambda a, y: ((CR*(y/CL)*.98+.09)*cos(a), y, (CR*(y/CL)*.98+.09)*sin(a)))(2*PI*i/6+s_*t*1.9, CL*(.12+.86*t)) for t in (0, .33, .66, 1)], .06, wd, seg=3, caps=False)
    m.cyl(CR*1.06, .5, wd, y=CL-.35, r2=CR*1.12, seg=n)
    if part == 'waffle': m.cyl(CR*1.0, .1, S('#9a6432', MATTE, .1), y=CL-.1, seg=n); return
    def scoop(r, y, c, seed):
        st = fib(c, .07); m.ball(r, st, 0, y, 0, seg=n+(0 if low() else 2), rings=6 if low() else 8, sy=.86, jitter=.012, seed=seed)
        for i in range(0 if low() or seed > 2 else 7): a = 2*PI*i/7+seed; rr = r*.86; h = .8+.5*((i*7) % 5)/4; m.ball(r*.17, st, rr*cos(a), y-r*.62-.16*(i % 3), rr*sin(a), seg=5, rings=4, sy=2.2*h)
    scoop(2.75, CL+1.25, STRAW, 1); scoop(2.3, CL+3.9, MINT_, 2); scoop(1.8, CL+6.1, VANILLA, 3)
    m.ball(.62, S('#8f1f26', MATTE, .95, smooth=80), 0, CL+8.0, 0, seg=12, rings=8); m.tube([(0, CL+8.4, 0), (.2, CL+9.1, .1), (.7, CL+9.5, .1)], .05, paint('#54663a'), seg=5)
    m.at(1.15, CL+5.6, .4, rz=-.42, ry=.3); m.cyl(.34, 4.2, S('#5d3b2a', MATTE, .4, smooth=60), seg=9); m.pop(); m.at(-1.2, CL+5.9, -.2, rz=.5); m.box(1.7, 2.6, .22, wa, bevel=.05); m.pop()
    rn = random.Random(5)
    for i in range(0 if low() else 14): a = rn.uniform(0, 2*PI); e = rn.uniform(.1, 1.1); y = CL+1.25; m.at(2.8*cos(a)*cos(e), y+2.4*sin(e), 2.8*sin(a)*cos(e), rx=rn.uniform(0, 3), rz=rn.uniform(0, 3)); m.box(.12, .5, .12, (lambda c_: S(c_, GLOW, .6, .05, smooth=180))(rn.choice(['#c9973a', '#8f3b30', '#46708a', '#e6e0d2']))); m.pop()
    if not low(): ring(m, 16, CR*1.2, CL-.14, BULB, .11)
def splat(m):
    """Puddle of three flavours, radius about 1, thin."""
    rn = random.Random(8)
    for c, y, r0, off in ((STRAW, .0, 1.0, (0, 0)), (MINT_, .012, .62, (.32, -.2)), (VANILLA, .02, .42, (-.34, .24))):
        st = S(c, MATTE, .95); n = 22; R = [r0*(1+.22*sin(3*2*PI*i/n+r0*5)+rn.uniform(-.14, .16)) for i in range(n)]; P = [(off[0]+R[i]*cos(2*PI*i/n), y+.02, off[1]+R[i]*sin(2*PI*i/n)) for i in range(n)]
        for i in range(n): m.raw([(off[0], y+.05, off[1]), P[(i+1) % n], P[i]], [(0, 0)]*3, st)
        for k in range(5): a = rn.uniform(0, 2*PI); d = r0*rn.uniform(1.25, 1.6); q = rn.uniform(.05, .13); m.raw([(off[0]+d*cos(a)+q*cos(2*PI*i/6), y+.015, off[1]+d*sin(a)+q*sin(2*PI*i/6)) for i in range(6)][::-1], [(0, 0)]*6, st)

# ------------------------------------------------------------------------------------------------ set piece: a piece of the wooden deck
DW, DL = 13.0, 8.0
def deck(m):
    """Top at y = 0, 13 m wide (x), 8 m long (z). The boards are the photograph; a few stand proud, as they do after forty winters."""
    A = S('#9a8b78', MATTE, .2, col2='#867a6b', layer=LI('planks'), smooth=38, uv=lambda p, n, lo, hi, r: (p[0]/4, (p[2] if abs(n[1]) > .5 else p[1])/4)); B = S('#6e6256', MATTE, .08, col2='#574e46', layer=LI('planks'), smooth=38, uv=uv_wood); m.box(DW, .16, DL, A, y=-.16)
    if not low(): [m.box(w, .025, .15, S(c, MATTE, .2, col2=c, layer=LI('planks'), smooth=38, uv=uv_wood), x=x, y=0, z=z, skip=('-y',)) for x, z, w, c in ((-2.6, -2.9, 5.1, '#a99a86'), (3.3, -.7, 4.4, '#85786a'), (-3.9, 1.7, 3.6, '#a08f79'), (1.4, 3.1, 5.6, '#8c7e6d'))]
    for x in (-5.2, 0, 5.2): m.box(.30, .5, DL, B, x=x, y=-.66)
    for z in (-3.2, 3.2): m.box(DW, .26, .24, B, y=-.9, z=z)
    for sx in (-1, 1):
        for z in (-2.7, 0, 2.7): m.box(.1, 1.1, .1, WHS, x=sx*6.35, z=z)
        m.box(.09, .06, DL-.02, WHS, x=sx*6.35, y=1.08); m.box(.04, .04, DL-.02, WHS, x=sx*6.35, y=.72); m.box(.04, .04, DL-.02, WHS, x=sx*6.35, y=.38)
        if not low(): [oct_(m, sx*6.35, 1.21, z, .06, BULB) for z in (-3.4, -1.35, 1.35, 3.4)]

# ------------------------------------------------------------------------------------------------ fairground
def helter(m):
    """Boarded tower with a slide round it, 19 m."""
    n = 10 if low() else 14; A = lap('#ddd3bd'); B = lap('#a5382c'); H = 14.5
    # broad painted bands that climb round the tower
    m.grid(lambda u, v: (lambda a, r: (r*cos(a), v*H, -r*sin(a)))(u*2*PI, lerp(3.0, 1.9, v)), n, 6, A, lambda q: B if int(math.floor((math.atan2(q.calc_center_median().z, q.calc_center_median().x)/(2*PI)*n + q.calc_center_median().y*.55)/2+100)) % 2 else A)
    T = 2.5; N = 14 if low() else 26; I = lambda t: (4.3-.9*t, 12.2*(1-t)+.6, t*T*2*PI); tub = S('#d2cdc0', MATTE, .7, smooth=60); rim = S('#3f6780', MATTE, .6, smooth=60)
    pts = [(lambda r, y, a: (r*cos(a), y, r*sin(a)))(*I(1-i/N)) for i in range(N+1)]; q = [(0, 0)]*4
    for i in range(N):
        (ax, ay, az), (bx, by, bz) = pts[i], pts[i+1]; la, lb = math.hypot(ax, az), math.hypot(bx, bz); ia, ib = (ax/la, az/la), (bx/lb, bz/lb); at = lambda o, a: (ax+ia[0]*o, ay+a, az+ia[1]*o); bt = lambda o, a: (bx+ib[0]*o, by+a, bz+ib[1]*o)
        for (o0, h0), (o1, h1), st in (((-1.0, .05), (.35, 0), tub), ((.35, 0), (.55, .5), rim)): p = [at(o0, h0), at(o1, h1), bt(o1, h1), bt(o0, h0)]; m.raw(p[::-1], q, st, (0, 1, 0) if st is tub else (-ia[0]*.8, .6, -ia[1]*.8)); m.raw(p, q, st, (0, -1, 0) if st is tub else (ia[0], .1, ia[1]))
        if i % 3 == 0 and not low(): oct_(m, *at(.55, .58), .08, BULB)
        if i % 5 == 2: x, y, z = at(.3, -.02); m.bar((x, 0, z), (x, y, z), .05, STL, seg=4)
    m.cyl(3.0, .35, WHT, y=H, seg=n); ring(m, n//(2 if low() else 1), 3.03, H+.18, BULB, .12 if low() else .08)
    for i in range(6): a = 2*PI*i/6; m.bar((2.2*cos(a), H+.35, 2.2*sin(a)), (2.2*cos(a), H+2.4, 2.2*sin(a)), .07, WHT)
    if not low(): m.tube(circ(n, 2.6, H+1.3)+[circ(n, 2.6, H+1.3)[0]], .035, WHT, seg=4, caps=False)
    shell(m, [(3.0, H+2.4), (2.5, H+3.1), (1.3, H+3.9), (.45, H+4.7), (.05, H+5.6)] if not low() else [(3.0, H+2.4), (1.3, H+3.9), (.05, H+5.6)], n, REDP); m.cyl(3.02, .16, WHT, y=H+2.28, seg=n); m.ball(.22, BRASS, 0, H+5.7, 0, seg=8, rings=5)
    m.box(2.4, 2.6, .3, WHT, z=-3.0, bevel=.05); m.box(1.7, 2.2, .1, DARK, z=-3.18); m.box(3.0, .7, .24, NAVY, y=2.6, z=-3.05); m.neon([(-1.35, 2.72, -3.2), (1.35, 2.72, -3.2)], LED, .03)
def horse(m, c, mane):
    """Carved and painted, on its brass pole. Looks along -z."""
    tb = lambda P, r, st, seg, r2: m.tube(P, r, st, seg=seg, caps=False, r2=r2)
    h = S(c, MATTE, .6, smooth=75); d = S(mane, MATTE, .4, smooth=60)
    m.ball(.34, h, 0, 0, .02, seg=6, rings=5, sx=.68, sy=.86, sz=1.9); m.ball(.3, h, 0, .06, .48, seg=5, rings=4, sx=.8, sy=.95, sz=.9)
    tb([(0, .08, -.42), (0, .42, -.68), (0, .72, -.82)], .2, h, seg=6, r2=.13); tb([(0, .74, -.76), (0, .66, -1.0), (0, .52, -1.2)], .13, h, seg=5, r2=.075); tb([(0, .22, -.36), (0, .56, -.58), (0, .86, -.74)], .07, d, seg=4, r2=.04)
    tb([(0, .12, .66), (0, -.02, .86), (0, -.4, .92)], .08, d, seg=4, r2=.03); m.box(.42, .08, .5, S('#8a2f28', MATTE, .5, smooth=180), y=.24, z=.02)
    for sx in (-1, 1): tb([(sx*.14, -.14, -.42), (sx*.15, -.4, -.72), (sx*.15, -.66, -.56)], .07, h, seg=4, r2=.04); tb([(sx*.14, -.12, .52), (sx*.15, -.42, .72), (sx*.15, -.72, .98)], .075, h, seg=4, r2=.04)
def carousel(m):
    n = 10 if low() else 14; R = 6.2; boards = paint('#85745f', .2); m.cyl(R, .5, boards, seg=n); m.cyl(R+.04, .3, REDP, y=.1, seg=n, caps=False); None
    m.cyl(1.35, 4.4, CREAM, y=.5, seg=8)
    for i in range(8): a = 2*PI*(i+.5)/8; m.at(1.27*cos(a), 1.1, 1.27*sin(a), ry=-a-PI/2).raw([(-.4, 0, 0), (-.4, 2.6, 0), (.4, 2.6, 0), (.4, 0, 0)], [(0, 0)]*4, S('#b9c4c4', METAL, .92) if i % 2 else paint('#6e4436', .3)).pop()
    # canvas top in cream and red, a rounding board with gilt and mirrors, real bulbs
    m.grid(lambda u, v: (lambda a, r: (r*cos(a), 5.5+2.7*v**.75, -r*sin(a)))(u*2*PI, lerp(R+.55, .25, v)), n, 1 if low() else 3, CREAM, lambda q: REDP if int((math.atan2(q.calc_center_median().z, q.calc_center_median().x)/(2*PI)+1)*n) % 2 else CREAM)
    m.cyl(R+.5, .95, CREAM, y=4.62, seg=n, caps=False); m.cyl(R+.56, .09, BRASS, y=4.58, seg=n, caps=False); m.cyl(R+.56, .09, BRASS, y=5.5, seg=n, caps=False); m.cyl(R+.5, .02, paint('#6b5a4a', .1), y=4.62, seg=n)
    if not low():
        for i in range(n): a = 2*PI*(i+.5)/n; r = (R+.5)*cos(PI/n)+.02; m.at(r*cos(a), 4.78, r*sin(a), ry=-a-PI/2).raw([(-.65, 0, -.03), (-.65, .6, -.03), (.65, .6, -.03), (.65, 0, -.03)], [(0, 0)]*4, S('#a9b6b8', METAL, .9) if i % 3 == 0 else (NAVY if i % 3 == 1 else REDP)).pop()
    ring(m, n, R+.62, 4.56, BULB, .11 if low() else .075); (None if low() else ring(m, n, R+.62, 5.62, BULB, .075)); m.ball(.3, BRASS, 0, 8.35, 0, seg=8, rings=6)
    C = [('#e2dccd', '#6a4a30'), ('#5d3a26', '#221a16'), ('#cfc6b4', '#8c8578'), ('#8a5a36', '#3a261a'), ('#2f2a28', '#151313')]
    for i in range(6):
        a = 2*PI*i/6; r = 4.9 if i % 2 else 3.4; y = 1.55+.4*sin(i*2.1); m.bar((r*cos(a), .5, r*sin(a)), (r*cos(a), 4.7, r*sin(a)), .035, BRASS)
        if not low(): m.at(r*cos(a), y, r*sin(a), ry=-a); horse(m, *C[i % 5]); m.pop()
        elif i % 2: m.at(r*cos(a), y, r*sin(a), ry=-a); m.box(.4, .5, 1.3, paint(C[i % 5][0]), y=-.2); m.box(.2, .8, .3, paint(C[i % 5][0]), y=.1, z=-.7); m.pop()
def swing(m):
    """Chair-o-plane, 13 m tall, its chairs flung out as if somebody forgot to switch it off."""
    n = 8 if low() else 13; m.cyl(2.2, .8, GALV, seg=n); m.cyl(2.26, .1, WHT, y=.74, seg=n); shell(m, [(.85, .8), (.72, 4.5), (.6, 9.6)], 10, CREAM); m.neon([(.85*cos(k), 1+k*.56, .85*sin(k)) for k in range(16)], LED, .025)
    shell(m, [(.9, 9.4), (2.4, 9.75), (4.6, 10.5)], n, NAVY); m.cyl(4.6, .75, CREAM, y=10.5, seg=n, caps=False); m.cyl(4.66, .08, BRASS, y=10.46, seg=n, caps=False); m.cyl(4.66, .08, BRASS, y=11.22, seg=n, caps=False); ring(m, n, 4.7, 10.44, BULB, .1); (None if low() else ring(m, n, 4.7, 11.34, BULB, .08)); shell(m, [(4.62, 11.25), (2.6, 12.0), (1.0, 12.7), (.06, 13.4)], n, REDP, lambda q: CREAM if int((math.atan2(q.calc_center_median().z, q.calc_center_median().x)/(2*PI)+1)*n) % 2 else REDP); m.ball(.22, BRASS, 0, 13.4, 0, seg=7, rings=5)
    if not low():
        for i in range(n): a = 2*PI*(i+.5)/n; r = 4.6*cos(PI/n)+.02; m.at(r*cos(a), 10.62, r*sin(a), ry=-a-PI/2).raw([(-.55, 0, -.03), (-.55, .5, -.03), (.55, .5, -.03), (.55, 0, -.03)], [(0, 0)]*4, S('#a9b6b8', METAL, .9) if i % 2 else REDP).pop()
    k = 12
    for i in range(0, k, 2 if low() else 1):
        a = 2*PI*i/k; x, z = cos(a), sin(a); [m.tube([(4.4*x-z*s_*.2, 10.5, 4.4*z+x*s_*.2), (7.4*x-z*s_*.2, 5.7, 7.4*z+x*s_*.2)], .015, GALV, seg=3, caps=False) for s_ in ((0,) if low() else (-1, 1))]
        m.at(7.5*x, 5.0, 7.5*z, ry=-a); st = [S(c_, MATTE, .5, smooth=180) for c_ in ('#2f4b63', '#a5382c', '#c2913f')][i % 3]; m.box(.46, .06, .5, st, rz=.5); m.box(.06, .6, .5, st, x=.24, y=.12, rz=.5); m.pop()
def lighthouse(m):
    n = 9 if low() else 16; A = S('#dcd6c8', MATTE, .2, smooth=70); B = S('#a23b2f', MATTE, .25, smooth=70); CSTONE = CONCR; H = 26
    prof = lambda v: lerp(4.0, 2.4, v**.9); m.grid(lambda u, v: (lambda a, r: (r*cos(a), v*H, -r*sin(a)))(u*2*PI, prof(v)), n, 5, A, lambda q: B if int(q.calc_center_median().y/(H/5)) % 2 else A); m.cyl(4.7, 1.8, CSTONE, y=-1.0, seg=n)
    shell(m, [(2.4, H-.6), (2.7, H-.2), (3.3, H)], n, A); m.cyl(3.4, .28, WHS, y=H, seg=n)
    for i in range(0 if low() else 10): a = 2*PI*i/10; m.tube([(3.2*cos(a), H+.28, 3.2*sin(a)), (3.2*cos(a), H+1.35, 3.2*sin(a))], .025, DARK, seg=3, caps=False)
    for y in (() if low() else (.8, 1.35)): m.tube(circ(n, 3.2, H+y)+[circ(n, 3.2, H+y)[0]], .03 if not low() else .05, DARK, seg=3, caps=False)
    m.cyl(1.7, .9, A, y=H+.28, seg=10); m.cyl(.75, 1.7, glow('#ffe9c0', .62), y=H+1.35, seg=8, r2=.75)
    for i in range(0 if low() else 8): a = 2*PI*i/8; m.tube([(1.62*cos(a), H+1.18, 1.62*sin(a)), (1.62*cos(a), H+3.4, 1.62*sin(a))], .045, DARK, seg=3, caps=False)
    m.cyl(1.72, .1, DARK, y=H+2.2, seg=10, caps=False); shell(m, [(1.95, H+3.3), (1.3, H+4.3), (.05, H+5.6)] if low() else [(1.95, H+3.3), (1.9, H+3.5), (1.3, H+4.3), (.35, H+4.85), (.05, H+5.6)], n, S('#5c7f74', METAL, .35, smooth=60)); m.ball(.2, BRASS, 0, H+5.6, 0, seg=7, rings=5)
    for y, a in ((5, .3), (10, 2.2), (15, 4.0), (20, 5.6), (7, 3.4), (17, 1.2)): r = prof(y/H); m.at(r*cos(a), y, r*sin(a), ry=-a-PI/2); (None if low() else m.box(1.05, 1.6, .22, CSTONE, y=-.1)); m.box(.7, 1.15, .05 if not low() else .4, SOFT if y in (5, 15) else S('#2a3a44', GLASS, 1), y=.1, z=-.13); m.pop()
    # the keeper's house
    tile = paint('#a35c3d', .1); m.box(6, 3.4, 5, A, x=6.6, z=1.5, y=-.6); m.box(6.2, .7, 5.2, CSTONE, x=6.6, z=1.5, y=-.6); W_ = 3.35; m.raw([(3.6, 2.8, -1.0), (6.6, 4.8, -1.0), (9.6, 2.8, -1.0)], None, A); m.raw([(9.6, 2.8, 4.0), (6.6, 4.8, 4.0), (3.6, 2.8, 4.0)], None, A)
    for s_ in (-1, 1): L = math.hypot(3.3, 2.2); m.at(6.6+s_*1.65, 3.78, 1.5, rz=-s_*math.atan2(2.2, 3.3), ry=0); m.box(L, .14, 5.7, tile, y=-.05); m.pop()
    m.box(.7, 1.9, .7, A, x=7.8, y=3.6, z=2.6); m.box(1.25, 2.25, .06, WHT, x=6.6, y=.0, z=-1.02); m.box(1.0, 2.1, .06, paint('#3f6678', .3), x=6.6, y=.0, z=-1.05)
    for x in (4.8, 8.4): (None if low() else m.box(1.05, 1.15, .06, WHT, x=x, y=1.05, z=-1.02)); m.box(.85, .95, .06, SOFT, x=x, y=1.15, z=-1.05); (None if low() else (m.box(.05, .95, .03, WHS, x=x, y=1.15, z=-1.09), m.box(.85, .05, .03, WHS, x=x, y=1.6, z=-1.09)))
def windmill(m):
    """Minigolf hazard. Its sails block the way exactly when you do not want them to."""
    A = paint('#d9d2c1', .2); CSTONE = CONCR; m.cyl(2.4, 6.2, A, r2=1.6, seg=8); m.cyl(2.5, .5, CSTONE, seg=8); shell(m, [(1.85, 6.15), (1.75, 6.5), (1.1, 7.5), (.1, 8.3)], 8, S('#9c4436', MATTE, .2, smooth=30)); m.cyl(1.9, .1, WHT, y=6.1, seg=8); ring(m, 8, 1.92, 6.05, BULB, .07); m.box(1.7, 2.15, .3, WHT, z=-2.14, rx=.12); m.box(1.3, 1.9, .3, DARK, z=-2.2, rx=.12); m.cyl(.16, .9, GALV, y=6.0, z=-2.0, axis='z', seg=8); m.box(.7, .9, .1, S('#2a3a44', GLASS, 1), y=3.6, z=-2.0, rx=.12)
    for i in range(4):
        m.at(0, 6.0, -2.4, rz=.4+i*PI/2); m.box(.12, 4.4, .1, WHS); m.box(.95, 3.3, .03, paint('#cfc6b2', .05), x=.55, y=1.0) if low() else [m.box(1.05, .06, .05, WHS, x=.52, y=1.0+k*1.1, z=-.02) for k in range(4)]+[m.box(.05, 3.4, .05, WHS, x=1.02, y=1.0), m.box(.95, 3.2, .015, S('#d8d0bd', MATTE, .05, smooth=180), x=.52, y=1.05, z=.02)]; m.pop()
def flamingo(m):
    """Eight metres of fibreglass optimism."""
    P_ = S('#dfa79b', MATTE, .6, smooth=70); D = S('#cc8479', MATTE, .5, smooth=70); L = S('#b98a78', MATTE, .3, smooth=70); s = 5 if low() else 8
    m.cyl(1.6, .5, CONCR, seg=12); m.tube([(.0, .4, 0), (0, 2.2, .1), (0, 3.9, 0)], .14, L, seg=6); m.tube([(.5, 3.9, .2), (.55, 2.7, -.5), (.5, 2.9, .7)], .12, L, seg=6); m.ball(.2, L, 0, 2.2, .1, seg=6, rings=4)
    m.ball(1.5, P_, 0, 4.8, .3, seg=s+2, rings=7, sx=.8, sy=.75, sz=1.25); m.ball(1.1, D, 0, 5.0, 1.4, seg=s, rings=6, sx=.6, sy=.5, sz=1.0); m.tube([(0, 4.75, -.9), (0, 5.05, -1.7), (0, 5.6, -2.1), (0, 6.3, -2.0), (0, 6.9, -1.55), (0, 7.45, -1.25), (0, 7.95, -1.4), (0, 8.12, -1.85), (0, 7.95, -2.15)], .34, P_, seg=s, r2=.22, caps=False); m.ball(.38, P_, 0, 7.9, -2.15, seg=s, rings=6, sz=1.25); m.tube([(0, 7.8, -2.45), (0, 7.55, -2.85), (0, 7.2, -2.98)], .18, P_, seg=6, r2=.13); m.tube([(0, 7.25, -2.98), (0, 6.98, -2.9)], .12, DARK, seg=6, r2=.04)
    for sx in (-1, 1): m.ball(.06, DARK, sx*.33, 8.0, -2.3, seg=5, rings=4); m.ball(1.0, D, sx*.95, 4.95, .7, seg=s, rings=5, sx=.3, sy=.6, sz=1.35)
def golfball(m):
    W_ = S('#e6e2d8', MATTE, .55, smooth=70); m.cyl(.5, .9, paint('#93795c', .1), r2=1.0, seg=10); m.ball(2.1, W_, 0, 2.7, 0, seg=9 if low() else 18, rings=6 if low() else 11); ring(m, 10, 1.05, .95, BULB, .06)
def castle(m):
    """First prize in a sandcastle contest nobody judged."""
    A = tex('#b89f78', 'sand', .78, .02, 50); A2 = tex('#b89f78', 'sand', .78, .02, 180); n = 5 if low() else 8; m.cyl(5.6, 1.3, A, r2=4.6, seg=n)
    for x, z, r, h in ((0, 0, 1.7, 5.4), (-2.9, -2.4, 1.1, 3.2), (2.9, -2.4, 1.1, 3.4), (-2.7, 2.5, 1.1, 2.8), (2.8, 2.4, 1.1, 3.0)):
        m.cyl(r*1.18, h, A, x=x, y=1.0, z=z, r2=r*.88, seg=n); m.cyl(r*1.0, .35, A, x=x, y=1+h, z=z, seg=n, r2=r*1.08)
        for i in range(0 if low() else 4): a = 2*PI*i/4+.4; m.box(.34*r, .42, .34*r, A2, x=x+r*.92*cos(a), y=1.3+h, z=z+r*.92*sin(a), ry=-a, taper=(.8, .8))
    m.bar((0, 6.6, 0), (0, 9.2, 0), .04, WOODN); q = [(0, 0)]*3; m.raw([(0, 9.1, 0), (0, 8.2, 0), (1.5, 8.65, 0)], q, REDP); m.raw([(1.5, 8.65, 0), (0, 8.2, 0), (0, 9.1, 0)], q, REDP)
    for sz in (-1, 1): m.box(4.6, 1.8, .7, A, y=1.0, z=sz*2.5, taper=(1, .7)); (None if low() else [m.box(.4, .35, .5, A2, x=x, y=2.8, z=sz*2.5, taper=(.8, .8)) for x in (-1.2, 0, 1.2)])
    for sx in (-1, 1): m.box(.7, 1.6, 4.4, A, x=sx*2.85, y=1.0, taper=(.7, 1))
def boat(m):
    """Upturned rowing boat, clinker built, painted every spring until about 1990."""
    n = 5 if low() else 10
    def f(u, v): z = lerp(-2.3, 2.3, v); w = .95*math.sqrt(max(0, 1-((z+.3)/2.65)**2)) if z < 0 else .95*(1-.10*z/2.3); a = u*PI; return (w*cos(a), .75*sin(a)*(1-.35*(z/2.3)**2), z)
    m.grid(f, n, n, S('#ffffff', PAINT, .3, col2='#ffffff', layer=LI('shutter'), smooth=60, uv=lambda p, n, lo, hi, r: (p[2]/4.6, .7+abs(p[0])/4.6))); m.tube([(0, .75*(1-.35*(z/2.3)**2)+.03, z) for z in (-2.2, -1.2, 0, 1.2, 2.3)], .06, S('#80715f', MATTE, .1, smooth=60), seg=4); [m.box(.05, .06, 4.0, WHS, x=sx*.93, y=.0) for sx in (-1, 1)]
def trawler(m):
    """Small fishing boat afloat, waterline at y = 0."""
    H_ = S('#35566a', MATTE, .4, smooth=40); R_ = S('#6e3328', MATTE, .2, smooth=40); W_ = paint('#dbd4c4', .3); WOODG = paint('#80715f', .1); WOODN = paint('#a08a6c', .1)
    def f(u, v): z = lerp(-5.2, 4.6, v); w = 1.8*(1-max(0, -z-1.0)/4.3)**.7; a = lerp(0, PI, u); return (w*cos(a)*(1.0 if sin(a) < .5 else 1), 1.1+.5*max(0, -z)/5-1.7*sin(a), z)
    m.grid(f, 8, 10, H_, lambda q: R_ if q.calc_center_median().y < .12 else H_, flip=True); m.box(3.3, .1, 9.2, WOODG, y=1.0, z=-.1); m.box(2.2, 2.2, 2.6, W_, y=1.0, z=1.2); m.box(2.5, .1, 3.0, WHT, y=3.2, z=1.2, bevel=.03); [m.box(.75, .75, .05, S('#2a3a44', GLASS, 1), x=x, y=2.2, z=-.13) for x in (-.55, .55)]; [m.box(.05, .7, .8, SOFT, x=sx*1.12, y=2.2, z=1.0) for sx in (-1, 1)]
    m.tube([(1.78, 1.12, 4.5), (1.8, 1.12, -.9), (1.2, 1.3, -3.4), (0, 1.62, -5.2), (-1.2, 1.3, -3.4), (-1.8, 1.12, -.9), (-1.78, 1.12, 4.5)], .07, WHT, seg=4, caps=False)
    m.bar((0, 1, -1.8), (0, 7.4, -1.8), .08, WOODN); m.bar((0, 7.0, -1.8), (0, 2.0, -5.0), .015, GALV, seg=3); m.bar((0, 7.0, -1.8), (0, 3.4, 2.4), .015, GALV, seg=3); m.bar((0, 2.4, -1.8), (0, 5.0, -4.4), .05, WOODN); oct_(m, 0, 7.5, -1.8, .14, BULB); oct_(m, -1.2, 3.5, 0, .1, glow('#ff3b36', .7)); oct_(m, 1.2, 3.5, 0, .1, glow('#5dff8c', .6))
    if not low(): [m.cyl(.32, .1, S('#c9682a', MATTE, .4), x=sx*1.18, y=1.9, z=2.0, axis='x', seg=9) for sx in (-1, 1)]; m.box(.9, .5, .7, paint('#7d8f95', .2), x=.7, y=1.05, z=-2.4); m.box(.7, .4, .6, paint('#a35a3a', .2), x=-.8, y=1.05, z=-2.8)
def gate(m):
    """Entrance of the pier, 17 m clear: two boarded pavilions with copper roofs and a lattice arch full of bulbs. Origin in the middle of the road."""
    W_ = lap('#e0d9c9'); cu = S('#6f9285', METAL, .3, smooth=60)
    for sx in (-1, 1):
        x = sx*10.2; m.box(2.6, 11, 2.6, W_, x=x); m.box(2.8, 1.1, 2.8, CSTONE, x=x)
        for y, w, h in (((10.75, 3.25, .3),) if low() else ((3.6, 2.85, .18), (7.2, 2.85, .18), (10.75, 3.25, .3))): m.box(w, h, w, WHT, x=x, y=y, skip=() if y > 10 else ('-y',))
        for a, b_ in (() if low() else ((1.1, 10.7),)):
            for cx in (-1, 1): [m.box(.16, b_-a, .16, WHS, x=x+cx*1.26, y=a, z=cz*1.26) for cz in (-1, 1)]
        for z, s_ in ((-1.32, 1), (1.32, -1)): k_ = ('+z' if s_ > 0 else '-z',); (None if low() else m.box(1.0, 2.2, .05, WHT, x=x, y=4.3, z=z, skip=k_)); m.box(.8, 2.0, .06, S('#2a3a44', GLASS, 1), x=x, y=4.4, z=z-s_*.01, skip=k_); (None if low() else m.box(1.2, 2.0, .06, NAVY, x=x, y=1.35, z=z, skip=k_))
        m.at(x, 0, 0); shell(m, [(1.75, 11.05), (1.35, 12.5), (.12, 14.2)] if low() else [(1.75, 11.05), (1.72, 11.5), (1.35, 12.5), (.6, 13.4), (.12, 14.2), (.05, 15.2)], 8, cu); m.ball(.16, BRASS, 0, 15.2, 0, seg=7, rings=5); m.pop()
    N = 8 if low() else 16; A = [(lerp(-9, 9, i/N), 8.0+3.4*sin(PI*i/N)) for i in range(N+1)]
    for z in (-.8, .8):
        m.tube([(x, y, z) for x, y in A], .11, STL, seg=5); m.box(18, .16, .16, WHS, y=7.62, z=z)
        for i in range(1, N): (None if low() else m.tube([(A[i][0], 7.7, z), (A[i][0], A[i][1], z)] if i % 2 else [(A[i-1][0], A[i-1][1], z), (A[i][0], 7.7, z), (A[i+1][0], A[i+1][1], z)], .04, STL, seg=3, caps=False))
        for i in range(N): [oct_(m, lerp(A[i][0], A[i+1][0], k), lerp(A[i][1], A[i+1][1], k)+.16, z*1.08, .11, BULB) for k in (0,)]
    m.box(15.6, 2.1, .5, NAVY, y=7.82); (None if low() else (m.box(15.9, .12, .62, WHS, y=7.72), m.box(15.9, .12, .62, WHS, y=9.88)))
    if not low(): [oct_(m, x, 7.95+j*1.84, z, .075, BULB) for z in (-.32, .32) for j in (0, 1) for x in [lerp(-7.6, 7.6, i/9) for i in range(10)]]

# ------------------------------------------------------------------------------------------------ letters for the signs
def plain(m):
    """Far version: colours only. Without places in the pictures it takes a third less room."""
    m.C2 = [(*c[:3], 0) if k[0] not in (SCREEN, CUTOUT) else c for c, k in zip(m.C2, m.M)]; m.UV = [u if k[0] in (SCREEN, CUTOUT) else (0, 0) for u, k in zip(m.UV, m.M)]; return m
def write_type(path):
    """Outlines of the two typefaces of the game as triangles, for say() in candy-build.ts."""
    from mathutils.geometry import tessellate_polygon
    from fontTools.ttLib import TTFont
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    from fontTools.varLib.instancer import instantiateVariableFont
    R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'node_modules')+'/'
    def simp(p,tol):
        # closed Douglas-Peucker
        if len(p)<5: return p
        k=max(range(len(p)),key=lambda i:(p[i][0]-p[0][0])**2+(p[i][1]-p[0][1])**2)
        def dp(a):
            if len(a)<3: return a
            (x0,y0),(x1,y1)=a[0],a[-1]; L=math.hypot(x1-x0,y1-y0) or 1e-9
            d=[abs((x1-x0)*(y0-y)-(x0-x)*(y1-y0))/L for x,y in a[1:-1]]; m=max(range(len(d)),key=d.__getitem__)
            if d[m]<=tol: return [a[0],a[-1]]
            return dp(a[:m+2])[:-1]+dp(a[m+1:])
        return dp(p[:k+1])[:-1]+dp(p[k:]+[p[0]])[:-1]
    def face(font,chars,tol,seg):
        gs=font.getGlyphSet(); cm=font.getBestCmap(); cap=font['OS/2'].sCapHeight or 700; out={}; tot=0
        for ch in chars:
            g=gs[cm[ord(ch)]]; pen=DecomposingRecordingPen(gs); g.draw(pen); C=[]; cur=None
            for op,a in pen.value:
                if op=='moveTo': cur=[a[0]]
                elif op=='lineTo': cur.append(a[0])
                elif op=='qCurveTo':
                    pts=list(a); p0=cur[-1]
                    for i in range(len(pts)-1):
                        c=pts[i]; e=pts[i+1] if i==len(pts)-2 else ((pts[i][0]+pts[i+1][0])/2,(pts[i][1]+pts[i+1][1])/2)
                        for k in range(1,seg+1): t=k/seg; cur.append(((1-t)**2*p0[0]+2*t*(1-t)*c[0]+t*t*e[0],(1-t)**2*p0[1]+2*t*(1-t)*c[1]+t*t*e[1]))
                        p0=e
                elif op=='curveTo':
                    p0=cur[-1]; b,c,e=a
                    for k in range(1,seg*2+1): t=k/(seg*2); u=1-t; cur.append(tuple(u**3*p0[i]+3*u*u*t*b[i]+3*u*t*t*c[i]+t**3*e[i] for i in (0,1)))
                elif op in('closePath','endPath'):
                    if cur[0]==cur[-1]: cur=cur[:-1]
                    C.append(simp([(x/cap,y/cap) for x,y in cur],tol)); cur=None
            # nested contours: outer ones with their holes
            def ar(p): return sum(p[i-1][0]*p[i][1]-p[i][0]*p[i-1][1] for i in range(len(p)))/2
            def inside(q,p):
                c=False; x,y=q
                for i in range(len(p)):
                    a,b=p[i-1],p[i]
                    if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]: c=not c
                return c
            out_=[p for p in C if not any(q is not p and inside(p[0],q) for q in C)]; V=[]; T=[]
            for o in out_:
                loops=[o]+[h for h in C if h is not o and inside(h[0],o)]; flat=[v for l in loops for v in l]; b=len(V); V+=flat
                for t in tessellate_polygon([[Vector((x,y,0)) for x,y in l] for l in loops]):
                    a0,a1,a2=(flat[i] for i in t); s=(a1[0]-a0[0])*(a2[1]-a0[1])-(a2[0]-a0[0])*(a1[1]-a0[1])
                    if abs(s)<1e-6: continue
                    t=t if s>0 else (t[0],t[2],t[1]); T+= [b+i for i in t]
            out[ch]=(g.width/cap,V,T); tot+=len(T)//3
        print('tris per letter',tot/len(chars),max((len(v[2])//3,k) for k,v in out.items()),file=sys.stderr)
        return out
    CH="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&-'.,!?+"
    def pack(d):
        # letter: width, corners as whole numbers of 1/200 of the letter height, triangles
        A='0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
        return '{ '+', '.join(f"{k!r}: [{w:.3f}, '{' '.join(f'{round(x*200)},{round(y*200)}' for x,y in V)}', '{''.join(A[i] for i in T)}']" for k,(w,V,T) in d.items())+' }'
    ar=TTFont(R+'@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2'); print(ar['fvar'].axes and [(a.axisTag,a.minValue,a.maxValue) for a in ar['fvar'].axes],file=sys.stderr)
    wide=instantiateVariableFont(ar,{'wght':700,'wdth':112})
    bc=TTFont(R+'@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff')
    a=face(wide,CH,.022,3); c=face(bc,CH,.022,3)
    src=f"""/**
 * LETTERS cut out of sheet metal, for the signs of Candy Coast. GENERATED by `tools/blender/map_candy.py --type`: do not edit by hand.
 * Outlines of two faces that the game uses already (docs/CREDITS, both SIL OFL 1.1): W = Archivo, wide and bold; C = Barlow Condensed, bold.
 * Per letter: width, corners (whole numbers, 200 = height of a capital), triangles (one sign per corner). Read by say() in candy-build.ts.
 */
export type Face = Readonly<Record<string, readonly [number, string, string]>>;
export const W: Face = {pack(a)};
export const C: Face = {pack(c)};
"""
    open(path,'w').write(src); print(len(src),file=sys.stderr)

SCENE = dict(wheel=wheel, gondola=gondola, legs=legs, cone=cone, waffle=waffle, scoop_a=scoop_a, scoop_b=scoop_b, scoop_c=scoop_c, splat=splat, wheel_g=wheel_g, cone_g=cone_g, deck_g=deck_g, deck=deck, helter=helter, carousel=carousel, swing=swing, lighthouse=lighthouse, windmill=windmill, flamingo=flamingo, golfball=golfball, castle=castle, boat=boat, trawler=trawler, gate=gate)
CANDY = dict(beach_hut=beach_hut, guard_tower=guard_tower, dodgem=dodgem, deck_chair=deck_chair, swan=swan, bonfire=bonfire, sandcastle=sandcastle, windbreak=windbreak)
NOLOW = ('splat', 'waffle', 'scoop_a', 'scoop_b', 'scoop_c', 'wheel_g', 'cone_g', 'deck_g')
NOBAKE = ('wheel', 'splat', 'wheel_g', 'cone_g', 'deck_g', 'scoop_a', 'scoop_b', 'scoop_c')   # thin or floating things: baked shade would only cost time
if __name__ == '__main__':
    if sys.argv[1] == '--type': write_type(sys.argv[2]); sys.exit()
    out = sys.argv[1]; names = sys.argv[2:]; items = []
    for n, f in CANDY.items():
        if names and n not in names: continue
        it, t = f().out(); PR.LOW = True; pr = f(); [plain(k) for k in pr.K]; q, lo_ = pr.low(); PR.LOW = False; items += it + [q]; lo, hi = it[0]['P'].min(0), it[0]['P'].max(0); print(f'p_{n:14s} {t:5d} tris  far {lo_:4d}  pieces {len(it)-1}  size {hi[0]-lo[0]:.2f} x {hi[1]-lo[1]:.2f} x {hi[2]-lo[2]:.2f}  y0 {lo[1]:.2f}')
    for n, f in SCENE.items():
        if names and n not in names: continue
        line = f'cc_{n:13s}'
        for L in ((False,) if n in NOLOW else (False, True)):
            PR.LOW = L; m = PM('cc_'+n+('_lo' if L else '')); f(m); (plain(m) if L else None); items.append(Mesh.finish(m, ao=False) if n in NOBAKE else m.finish(rays=8 if L else 14, dist=1.6, ground=n not in ('wheel', 'gondola', 'deck', 'trawler', 'splat'))); line += f" {m.tris():5d}"; PR.LOW = False
        lo, hi = items[-1]['P'].min(0), items[-1]['P'].max(0); print(line, f' size {hi[0]-lo[0]:.1f} x {hi[1]-lo[1]:.1f} x {hi[2]-lo[2]:.1f}')
    write_pack(out, items)
