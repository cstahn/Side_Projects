"""Models of Candy Coast: seaside props that break, fairground rides, the lighthouse, and the parts of the three set pieces.
Usage: /opt/bvenv/bin/python tools/blender/map_candy.py public/assets/map_candy.bin [names...]
Names: 'p_*' breakable props (src/world/propdefs-candy.ts), 'cc_*' scenery and set pieces ('<name>_lo' = far version).
The front of everything looks along -z. The wheel rolls along -z with its axle on x."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import props as PR
from props import *

# light ignores its normal, so lamps may share their corners: a third of the bytes
def glow(c, k=.7): return S(c, GLOW, .5, k, smooth=180)
POLE = paint('#8a6a50', .15)
BULB = glow('#ffd27a', .7); PINKN = glow('#ff5fa8', .72); MINTN = glow('#4de8c2', .55); CREAMN = glow('#ffe6c4', .5); SOFT = glow('#ffcf90', .16); SOFTP = glow('#ff8fc0', .2)
CPINK = paint('#e06a94', .4); CMINT = paint('#62b8a0', .4); CCREAM = paint('#eadccb', .35); CBLUE = paint('#5a86c0', .4); CGOLD = paint('#d8a040', .6); CSTONE = paint('#a8a2b4', .15); BOARD = paint('#7c6252', .28); BOARDD = paint('#564648', .2)
def low(): return PR.LOW
def circ(n, r, y=0, a0=0.0): return [(r*cos(a0+2*PI*i/n), y, r*sin(a0+2*PI*i/n)) for i in range(n)]

# ------------------------------------------------------------------------------------------------ breakable
def beach_hut():
    """Painted boards on short stilts, pitched roof, a door with a round window and a bulb over it."""
    p = Prop('beach_hut', .02); W, D, H = 2.3, 2.4, 2.25; TT = S('#ffffff', PAINT, .35); w1, w2, w3, w4, rf, rb = [p.k() for _ in range(6)]
    for sx in (-1, 1):
        for sz in (-1, 1): (w1 if sz < 0 else w3).box(.16, .36, .16, WOOD2, x=sx*(W/2-.12), z=sz*(D/2-.12))
    w3.box(W, .08, D, WOOD2, y=.34)
    def wall(m, w, ry, x, z, door=False):
        m.at(x, .42, z, ry=ry); n = 3 if low() else 6
        for i in range(n): m.box(w/n, H-.42, .07, TT if i % 2 == 0 else WHITE, x=-w/2+(i+.5)*w/n)
        if door: m.box(.86, 1.62, .05, WHITE, y=.02, z=-.05); m.box(.74, 1.5, .03, CBLUE, y=.06, z=-.08); m.cyl(.19, .03, SOFT, y=1.12, z=-.10, axis='z', seg=8); m.ball(.075, BULB, 0, 1.98, -.16, seg=5, rings=3)
        m.pop()
    wall(w1, W, 0, 0, -D/2+.04, True); wall(w2, D, PI/2, -W/2+.04, 0); wall(w3, W, PI, 0, D/2-.04); wall(w4, D, -PI/2, W/2-.04, 0)
    for m, z, s_ in ((w1, -D/2+.03, 1), (w3, D/2-.03, -1)): m.raw([(-W/2, H, z), (0, H+.95, z), (W/2, H, z)][::s_], [(0, 0)]*3, WHITE)
    for m, s_ in ((rf, -1), (rb, 1)):
        a = math.atan2(.95, W/2); L = math.hypot(.95, W/2)+.28; m.at(s_*(W/4+.06), H+.475-.04, 0, rz=-s_*a); m.box(L, .09, D+.5, TT, bevel=.015); m.pop()
        m.neon([(s_*(W/2+.2), H-.16, -D/2-.27), (0, H+1.02, -D/2-.27)], CREAMN, .022)
    return p

def guard_tower():
    p = Prop('guard_tower', .03); a, b, c, d = [p.k() for _ in range(4)]; red = paint('#d8344a', .4)
    for sx in (-1, 1):
        for sz in (-1, 1): (a if sx < 0 else b).bar((sx*1.05, 0, sz*1.0), (sx*.72, 3.0, sz*.7), .075, WHITE)
        (a if sx < 0 else b).bar((sx*.98, .7, -.95), (sx*.8, 2.4, .72), .04, WHITE); (a if sx < 0 else b).bar((sx*.98, .7, .95), (sx*.8, 2.4, -.72), .04, WHITE)
    c.box(1.9, .12, 1.8, WOOD, y=2.95); c.box(1.5, .5, .1, red, y=3.4, z=.7); c.box(.95, .1, .8, WHITE, y=3.45, z=.15); c.box(.95, .8, .1, WHITE, y=3.5, z=.52, rx=.12)
    for sx in (-1, 1): d.bar((sx*.85, 3.05, .8), (sx*.85, 4.75, .8), .035, WHITE); d.bar((sx*.85, 3.05, -.8), (sx*.85, 4.55, -.8), .035, WHITE); c.bar((sx*.9, 3.7, -.85), (sx*.9, 3.7, .85), .03, red)
    n = 6
    for i in range(n): x0 = -1.05+2.1*i/n; st = red if i % 2 else WHITE; q = [(0, 0)]*4; d.raw([(x0, 4.8, .95), (x0+2.1/n, 4.8, .95), (x0+2.1/n, 4.5, -1.0), (x0, 4.5, -1.0)], q, st); d.raw([(x0, 4.5, -1.0), (x0+2.1/n, 4.5, -1.0), (x0+2.1/n, 4.8, .95), (x0, 4.8, .95)], q, st)
    b.cyl(.36, .1, S('#ff7a3c', MATTE, .5), x=1.0, y=2.1, z=-.1, axis='x', seg=10); a.box(.9, .34, .04, STRIP, y=2.55, z=-.88)
    for i in range(4): a.box(.6, .05, .08, WOOD, y=.5+i*.6, z=-1.02+i*.07)
    return p

def dodgem():
    p = Prop('dodgem', .04); TT = S('#ffffff', PAINT, .9, smooth=50); a, b, c, d = [p.k() for _ in range(4)]
    a.ball(1.0, IRON, 0, .30, 0, seg=14, rings=5, sx=.88, sy=.20, sz=1.18); b.ball(1.0, TT, 0, .42, -.05, seg=12, rings=6, sx=.70, sy=.38, sz=1.0); b.box(.9, .3, .62, INK, y=.62, z=.28)
    a.box(1.1, .08, .1, STRIP, y=.32, z=-1.2); c.box(.86, .46, .14, S('#efe2d0', MATTE, .4), y=.6, z=.66, rx=.16, bevel=.04); c.cyl(.2, .05, CHROME, y=.86, z=-.12, seg=8, rx=.9)
    d.bar((0, .6, .86), (0, 2.5, .95), .022, CHROME); d.box(.18, .03, .3, STEEL, y=2.5, z=.95); d.ball(.05, BULB, 0, 2.36, .94, seg=4, rings=3)
    for sx in (-1, 1): b.ball(.12, CREAMN, sx*.34, .56, -.92, seg=6, rings=4); b.box(.05, .04, 1.3, CGOLD, x=sx*.62, y=.52)
    return p

def deck_chair():
    p = Prop('deck_chair', .02); a = p.k(); b = p.k(); TT = S('#ffffff', PAINT, .2)
    for sx in (-1, 1): a.bar((sx*.32, 0, -.42), (sx*.32, 1.0, .42), .025, WOOD); a.bar((sx*.36, 0, .42), (sx*.36, .56, -.36), .025, WOOD)
    n = 5
    for i in range(n):
        x0 = -.29+.58*i/n; x1 = x0+.58/n; st = TT if i % 2 == 0 else WHITE; q = [(0, 0)]*4; P = [(.52, -.34), (.30, -.02), (.52, .18), (.98, .41)]
        for j in range(3): (y0, z0), (y1, z1) = P[j], P[j+1]; b.raw([(x0, y0, z0), (x0, y1, z1), (x1, y1, z1), (x1, y0, z0)], q, st); b.raw([(x1, y0, z0), (x1, y1, z1), (x0, y1, z1), (x0, y0, z0)], q, st)
    return p

def bonfire():
    """Driftwood, lit by somebody who has left since."""
    p = Prop('bonfire', .04); K = [p.k() for _ in range(2)]; n = 5 if low() else 6
    for i in range(n): a = 2*PI*i/n; r = .72 if i % 2 else .6; K[i % 2].bar((r*cos(a), 0, r*sin(a)), (-.12*cos(a), 1.25+.12*(i % 3), -.12*sin(a)), .1, WOOD2 if i % 2 else WOOD)
    K[0].cyl(.46, 1.05, glow('#ff6a1c', .62), y=.12, r2=.05, seg=5); K[1].cyl(.26, 1.5, glow('#ffc04a', .75), y=.1, r2=.03, seg=4)
    for i in range(0 if low() else 3): a = 2*PI*(i+.4)/3; K[i % 2].box(.3, .2, .24, CSTONE, x=.92*cos(a), z=.92*sin(a), ry=a)
    return p

def sandcastle():
    p = Prop('sandcastle', .06); A = S('#b49878', MATTE, .05, col2='#8a6e58', layer=LI('sand')) if low() else paint('#b49878', .05); # far versions need a texture layer: without one the shared buffer draws them black
    a, b = [p.k() for _ in range(2)]; n = 5 if low() else 6
    a.cyl(.86, .36, A, r2=.72, seg=n)
    for m, x, z, r, h in ((a, -.38, -.3, .27, .62), (b, .3, .22, .36, 1.0), (b, .36, -.4, .22, .5), (a, -.34, .38, .24, .56)): m.cyl(r, h, A, x=x, y=.32, z=z, r2=r*.74, seg=n)
    b.bar((.3, 1.4, .22), (.3, 1.95, .22), .018, WHITE); q = [(0, 0)]*3; b.raw([(.3, 1.95, .22), (.3, 1.7, .22), (.68, 1.82, .22)], q, CPINK); b.raw([(.68, 1.82, .22), (.3, 1.7, .22), (.3, 1.95, .22)], q, CPINK)
    return p

def windbreak():
    p = Prop('windbreak', .02); a = b = p.k(); TT = S('#ffffff', PAINT, .2); n = 6; q = [(0, 0)]*4
    for i in range(4): (a if i < 2 else b).bar((-1.5+i, 0, .04*(-1)**i), (-1.5+i, 1.3, .04*(-1)**i), .025, WOOD)
    for i in range(n): m = a if i < 3 else b; x0 = -1.5+.5*i; x1 = x0+.5; st = TT if i % 2 == 0 else WHITE; m.raw([(x0, .12, 0), (x0, 1.16, 0), (x1, 1.16, 0), (x1, .12, 0)], q, st); m.raw([(x1, .12, 0), (x1, 1.16, 0), (x0, 1.16, 0), (x0, .12, 0)], q, st)
    return p

def swan():
    p = Prop('swan', .03); W_ = S('#f4f0fa', MATTE, .6, smooth=60); a, b, c = [p.k() for _ in range(3)]
    a.ball(1.0, W_, 0, .52, .1, seg=12, rings=7, sx=.92, sy=.52, sz=1.45); a.box(1.0, .1, 1.1, INK, y=.92, z=.1)
    for sx in (-1, 1): b.ball(.6, W_, sx*.78, .78, .35, seg=8, rings=5, sx=.28, sy=.62, sz=1.25); a.box(.5, .4, .12, CPINK, x=sx*.27, y=.9, z=.6)
    c.tube([(0, .7, -1.05), (0, 1.15, -1.42), (0, 1.62, -1.3), (0, 1.86, -1.05), (0, 1.9, -1.2)], .17, W_, seg=8, r2=.13); c.ball(.22, W_, 0, 1.9, -1.22, seg=8, rings=6, sz=1.25); c.cyl(.09, .3, S('#ff8a2a', MATTE, .5), y=1.86, z=-1.55, axis='z', r2=.03, seg=6); c.ball(.035, INK, .17, 1.98, -1.32, seg=4, rings=3); c.ball(.035, INK, -.17, 1.98, -1.32, seg=4, rings=3)
    return p

# ------------------------------------------------------------------------------------------------ set piece: the wheel
WR, WN = 19.0, 20
def wheel(m):
    """Origin at the hub, axle along x."""
    st = S('#c9c2d6', METAL, .55, smooth=180); P = lambda x, r, i, k=0.0: (x, r*cos(2*PI*(i+k)/WN), r*sin(2*PI*(i+k)/WN)); seg = 3
    for sx in (-1, 1):
        x = sx*1.75
        for i in range(WN):
            m.tube([P(x, WR, i), P(x, WR, i+1)], .20, st, seg=seg, caps=False); (None if low() else m.tube([P(x, WR*.70, i), P(x, WR*.70, i+1)], .11, st, seg=3, caps=False))
            m.tube([P(sx*2.4, 1.6, i), P(x, WR, i)], .10, st, seg=3, caps=False); col = (PINKN, MINTN, BULB, PINKN)[i % 4]
            m.neon([P(x+sx*.13, 3.4, i), P(x+sx*.13, WR*.68, i)], col, .055)
            if i % 2 == 0: m.neon([P(x+sx*.15, WR*.72, i), P(x+sx*.15, WR-.35, i+1)], CREAMN, .04); m.neon([P(x+sx*.15, WR*.72, i+2), P(x+sx*.15, WR-.35, i+1)], CREAMN, .04)
            for k in ((0,) if low() else (0, .33, .67)): q = P(x+sx*.24, WR, i, k); c = BULB if k else (PINKN if i % 2 else MINTN); m.at(*q); m.box(.24, .34, .34, c, y=-.17, skip=('-x' if sx > 0 else '+x', '-y')); m.pop()
        m.cyl(1.9, .5, S('#e05a8c', MATTE, .5), x=sx*2.2, axis='x', seg=14); m.cyl(.9, .3, CGOLD, x=sx*2.55, axis='x', seg=10); m.neon([(sx*2.5, 1.55*cos(k*2*PI/12), 1.55*sin(k*2*PI/12)) for k in range(12)], BULB, .06, close=True)
        m.neon([P(sx*1.95, WR*.70, i) for i in range(WN)], PINKN if sx < 0 else MINTN, .06, close=True)
    for i in range(WN): m.tube([P(-1.75, WR, i), P(1.75, WR, i)], .10, st, seg=3, caps=False)
    m.cyl(.55, 7.4, S('#6a6478', METAL, .6), axis='x', seg=8)
def gondola(m):
    """Hangs from its pin at the origin."""
    TT = S('#ffffff', PAINT, .55, smooth=60); n = 5 if low() else 8
    m.cyl(1.12, 1.05, TT, y=-2.75, r2=1.3, seg=n); m.cyl(1.36, .10, CCREAM, y=-1.72, seg=n, caps=False); m.cyl(1.2, .06, INK, y=-1.8, seg=n)
    for i in range(4): a = PI/4+i*PI/2; m.bar((1.15*cos(a), -1.75, 1.15*sin(a)), (.9*cos(a), -.55, .9*sin(a)), .045, WHITE)
    m.cyl(1.55, .7, TT, y=-.58, r2=.12, seg=n); m.cyl(1.56, .12, CCREAM, y=-.68, seg=n, caps=False); m.bar((0, .1, 0), (0, .02, 0), .1, STEEL); m.ball(.13, BULB, 0, -.72, 0, seg=5, rings=3)
    if not low(): m.neon(circ(8, 1.55, -.6), CREAMN, .03, close=True)
def legs(m):
    """Two A-frames, origin on the deck under the hub. Axle at y = 23.4 along x."""
    st = S('#8a84a0', METAL, .5, smooth=120); H = 23.4
    for sx in (-1, 1):
        x = sx*4.3
        for sz in (-1, 1):
            m.tube([(x+sx*1.1, 0, sz*9.5), (x-sx*.7, H, sz*.5)], .42, st, seg=6, caps=False); m.box(2.2, .7, 2.2, CSTONE, x=x+sx*1.1, z=sz*9.5, bevel=.1); m.neon([(x+sx*1.55, .8, sz*9.4), (x-sx*.25, H-.8, sz*.8)], PINKN if sz < 0 else MINTN, .07)
        for t in (.28, .55, .8): w = 9.5*(1-t)+.5*t; xx = x+sx*(1.1-1.8*t); m.tube([(xx, H*t, -w), (xx, H*t, w)], .2, st, seg=5, caps=False)
        for a, b_ in ((.02, .28), (.28, .55)):
            for s_ in (-1, 1): wa, wb = 9.5*(1-a)+.5*a, 9.5*(1-b_)+.5*b_; m.tube([(x+sx*(1.1-1.8*a), H*a, s_*wa), (x+sx*(1.1-1.8*b_), H*b_, -s_*wb)], .10, st, seg=3, caps=False)
        m.cyl(1.2, .9, CGOLD, x=x-sx*.7, y=H, axis='x', seg=10); m.cyl(.8, .2, BULB, x=x-sx*.1, y=H, axis='x', seg=10)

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
def scoop_a(m): blob(m, 2.75, '#f08ab4', 1)
def scoop_b(m): blob(m, 2.3, '#8fdcc0', 2)
def scoop_c(m): blob(m, 1.8, '#f6e6cc', 3)
def blob(m, r, c, seed):
    st = S(c, MATTE, .75, smooth=80); m.ball(r, st, 0, 0, 0, seg=10 if low() else 14, rings=6 if low() else 9, sy=.86, jitter=.05, seed=seed)
def cone(m, part='all'):
    """Tip at the origin, scoops on top. About 16 m."""
    wa = glow('#e0a050', .12); wd = glow('#a8622a', .07); n = 8 if low() else 12; k = 5 if low() else 8
    def f(u, v): a = u*2*PI; y = v*CL; r = CR*(y/CL)*.98+.05; return (r*cos(a), y, -r*sin(a))
    m.grid(f, n, k, wa, lambda f_: wd if (int(math.floor(math.atan2(f_.calc_center_median().z, f_.calc_center_median().x)/(2*PI)*n+1000)) + int(f_.calc_center_median().y/CL*k)) % 2 else wa)
    m.cyl(CR*1.06, .5, wd, y=CL-.35, r2=CR*1.12, seg=n)
    if part == 'waffle': m.cyl(CR*1.0, .1, S('#b07038', MATTE, .1), y=CL-.1, seg=n); return
    def scoop(r, y, c, seed):
        st = glow(c, .15); m.ball(r, st, 0, y, 0, seg=n, rings=6 if low() else 8, sy=.86, jitter=.02, seed=seed)
        for i in range(0 if low() or seed > 2 else n): a = 2*PI*i/n; rr = r*.98; m.ball(r*.24, st, rr*cos(a), y-r*.42-.12*(i % 3), rr*sin(a), seg=4, rings=3, sy=1.2)
    scoop(2.75, CL+1.25, '#f08ab4', 1); scoop(2.3, CL+3.9, '#8fdcc0', 2); scoop(1.8, CL+6.1, '#f6e6cc', 3)
    m.ball(.62, S('#d8203c', MATTE, .95, smooth=80), 0, CL+8.0, 0, seg=9, rings=6); m.tube([(0, CL+8.4, 0), (.2, CL+9.1, .1), (.7, CL+9.5, .1)], .06, paint('#3a6a3a'), seg=4)
    m.at(1.15, CL+5.6, .4, rz=-.42, ry=.3); m.cyl(.34, 4.2, S('#7a4a34', MATTE, .4), seg=6); m.pop(); m.at(-1.2, CL+5.9, -.2, rz=.5); m.box(1.7, 2.6, .22, wa, bevel=.05); m.pop()
    rn = random.Random(5)
    for i in range(6 if low() else 16): a = rn.uniform(0, 2*PI); e = rn.uniform(.1, 1.1); y = CL+1.25; m.at(2.8*cos(a)*cos(e), y+2.4*sin(e), 2.8*sin(a)*cos(e), rx=rn.uniform(0, 3), rz=rn.uniform(0, 3)); m.box(.14, .5, .14, glow(rn.choice(['#ffd27a', '#4de8c2', '#ff5fa8', '#ffffff']), .3)); m.pop()
    m.neon([(CR*1.2*cos(2*PI*i/n), CL-.1, CR*1.2*sin(2*PI*i/n)) for i in range(n)], PINKN, .07, close=True)
def splat(m):
    """Puddle of three flavours, radius about 1, thin."""
    rn = random.Random(8)
    for c, y, r0, off in (('#e07aa6', .0, 1.0, (0, 0)), ('#7accb0', .012, .62, (.32, -.2)), ('#f0dcc0', .02, .42, (-.34, .24))):
        st = S(c, MATTE, .95); n = 22; R = [r0*(1+.22*sin(3*2*PI*i/n+r0*5)+rn.uniform(-.14, .16)) for i in range(n)]; P = [(off[0]+R[i]*cos(2*PI*i/n), y+.02, off[1]+R[i]*sin(2*PI*i/n)) for i in range(n)]
        for i in range(n): m.raw([(off[0], y+.05, off[1]), P[(i+1) % n], P[i]], [(0, 0)]*3, st)
        for k in range(5): a = rn.uniform(0, 2*PI); d = r0*rn.uniform(1.25, 1.6); q = rn.uniform(.05, .13); m.raw([(off[0]+d*cos(a)+q*cos(2*PI*i/6), y+.015, off[1]+d*sin(a)+q*sin(2*PI*i/6)) for i in range(6)][::-1], [(0, 0)]*6, st)

# ------------------------------------------------------------------------------------------------ set piece: a piece of the wooden deck
DW, DL = 13.0, 8.0
def deck(m):
    """Top at y = 0, 13 m wide (x), 8 m long (z)."""
    n = 5 if low() else 10
    for i in range(n): z = -DL/2+(i+.5)*DL/n; m.box(DW, .16, DL/n-.05, BOARD if i % 3 else BOARDD, y=-.16, z=z)
    for x in (-5.2, 0, 5.2): m.box(.36, .5, DL, BOARDD, x=x, y=-.66)
    for z in (-3.2, 3.2): m.box(DW, .3, .3, BOARDD, y=-.9, z=z)
    for sx in (-1, 1):
        for z in (-2.7, 0, 2.7): m.box(.16, 1.15, .16, WHITE, x=sx*6.35, z=z)
        m.box(.1, .12, DL-.1, WHITE, x=sx*6.35, y=1.08); m.box(.07, .08, DL-.1, WHITE, x=sx*6.35, y=.55)
        if not low(): m.bulbs([(sx*6.35, 1.27, z) for z in (-3.4, -1.35, 1.35, 3.4)], BULB, .075)
        m.neon([(sx*6.52, -.1, -DL/2), (sx*6.52, -.1, DL/2)], PINKN if sx < 0 else MINTN, .035)

# ------------------------------------------------------------------------------------------------ fairground
def helter(m):
    """Striped tower with a slide round it, 19 m."""
    n = 10 if low() else 16; A = S('#e4dce8', MATTE, .4); B = S('#d85a84', MATTE, .4); H = 14.5
    def f(u, v): a = u*2*PI; r = lerp(3.0, 1.9, v); return (r*cos(a), v*H, -r*sin(a))
    m.grid(f, n, 7, A, lambda q: B if int(math.floor((math.atan2(q.calc_center_median().z, q.calc_center_median().x)/(2*PI)*n + q.calc_center_median().y*.55)/2+100)) % 2 else A)
    T = 2.5; N = 20 if low() else 34; I = lambda t: (4.3-.9*t, 12.2*(1-t)+.6, t*T*2*PI)
    pts = [(lambda r, y, a: (r*cos(a), y, r*sin(a)))(*I(1-i/N)) for i in range(N+1)]
    for i in range(N):
        (ax, ay, az), (bx, by, bz) = pts[i], pts[i+1]; la, lb = math.hypot(ax, az), math.hypot(bx, bz); W = 1.0; ia, ib = (ax/la, az/la), (bx/lb, bz/lb)
        p = [(ax-ia[0]*W, ay, az-ia[1]*W), (ax+ia[0]*.4, ay, az+ia[1]*.4), (bx+ib[0]*.4, by, bz+ib[1]*.4), (bx-ib[0]*W, by, bz-ib[1]*W)]; q = [(0, 0)]*4; st = CBLUE
        m.raw(p, q, st); m.raw(p[::-1], q, st); o = [p[1], (p[1][0], p[1][1]+.55, p[1][2]), (p[2][0], p[2][1]+.55, p[2][2]), p[2]]; m.raw(o, q, CCREAM); m.raw(o[::-1], q, CCREAM)
        m.neon([o[1], o[2]], (BULB, PINKN)[(i//4) % 2], .05)
    m.cyl(3.0, .4, A, y=H, seg=n); m.neon(circ(n, 3.0, H+.5), BULB, .07, close=True)
    for i in range(6): a = 2*PI*i/6; m.bar((2.2*cos(a), H+.4, 2.2*sin(a)), (2.2*cos(a), H+2.4, 2.2*sin(a)), .09, WHITE)
    m.cyl(3.0, 2.6, B, y=H+2.4, r2=.08, seg=n); m.neon(circ(n, 3.02, H+2.42), PINKN, .06, close=True); m.ball(.3, BULB, 0, H+5.2, 0, seg=6, rings=4); m.box(2.4, 2.6, .3, INK, z=-3.0, bevel=.1); m.neon([(-1.2, .1, -3.2), (-1.2, 2.7, -3.2), (1.2, 2.7, -3.2), (1.2, .1, -3.2)], BULB, .05)
def carousel(m):
    n = 10 if low() else 14; R = 6.2; m.cyl(R, .55, CPINK, seg=n); m.neon(circ(n, R+.03, .5), BULB, .06, close=True); m.cyl(1.3, 5.2, S('#e8d8c8', MATTE, .5), y=.5, seg=8)
    for i in range(8): a = 2*PI*i/8; m.at(1.33*cos(a), 1.4, 1.33*sin(a), ry=-a-PI/2).box(.9, 2.2, .04, glow('#ffd9a0', .18) if i % 2 else SOFTP, skip=('+z', '-y', '+y')).pop()
    def roof(u, v): a = u*2*PI; r = lerp(R+.5, .2, v); return (r*cos(a), 5.4+2.6*v**.8, -r*sin(a))
    m.grid(roof, n, 2, CCREAM, lambda q: CPINK if int((math.atan2(q.calc_center_median().z, q.calc_center_median().x)/(2*PI)+1)*n) % 2 else CCREAM)
    m.cyl(R+.5, .8, CCREAM, y=4.7, seg=n, caps=False); m.cyl(R+.5, .02, S('#6a4a58', MATTE, .2), y=4.68, seg=n); m.neon(circ(n, R+.56, 4.75), PINKN, .06, close=True); m.neon(circ(n, R+.56, 5.45), BULB, .06, close=True); [m.at(*q).box(.2, .2, .2, BULB, y=-.1, skip=('-y',)).pop() for q in ([] if low() else circ(n, R+.55, 5.1))]; m.ball(.35, CGOLD, 0, 8.3, 0, seg=6, rings=4)
    cs = [CMINT, CCREAM, CBLUE, CGOLD, CPINK, paint('#8a6ab8')]
    for i in range(0 if low() else 8):
        a = 2*PI*i/8; r = 4.6 if i % 2 else 3.2; y = 1.5+.45*sin(i*2.1); m.at(r*cos(a), y, r*sin(a), ry=-a); c = cs[i % 6]
        m.ball(.5, c, 0, 0, 0, seg=6, rings=4, sx=.55, sy=.62, sz=1.35); m.box(.26, .7, .3, c, y=.1, z=-.62, rx=-.5); m.box(.22, .28, .55, c, y=.68, z=-.95, rx=.4)
        if not low(): [m.bar((sx*.15, -.2, sz*.45), (sx*.17, -.75, sz*.75), .06, c) for sx, sz in ((-1, -1), (1, 1))]
        m.pop(); m.bar((r*cos(a), .5, r*sin(a)), (r*cos(a), 4.7, r*sin(a)), .05, GOLD)
def swing(m):
    """Chair-o-plane, 13 m tall, its chairs flung out as if somebody forgot to switch it off."""
    n = 12; m.cyl(2.2, .8, CMINT, seg=n); m.cyl(.8, 9.5, CCREAM, y=.8, r2=.6, seg=8); m.neon([(.85*cos(k*.7), 1+k*.4, .85*sin(k*.7)) for k in range(22)], PINKN, .05); m.cyl(1.0, 1.0, CPINK, y=9.6, r2=4.6, seg=n); m.cyl(4.6, .6, CCREAM, y=10.6, seg=n); m.neon(circ(n, 4.66, 10.65), BULB, .06, close=True); m.neon(circ(n, 4.66, 11.15), MINTN, .05, close=True); m.cyl(4.6, 1.9, CPINK, y=11.2, r2=.1, seg=n); m.ball(.3, BULB, 0, 13.2, 0, seg=6, rings=4)
    for i in range(0, n, 2 if low() else 1): a = 2*PI*i/n; x, z = cos(a), sin(a); m.bar((4.4*x, 10.6, 4.4*z), (7.4*x, 5.6, 7.4*z), .03, STEEL, seg=3); m.at(7.5*x, 5.0, 7.5*z, ry=-a); m.box(.5, .12, .6, [CPINK, CMINT, CBLUE][i % 3], rz=.5); m.box(.1, .7, .6, [CPINK, CMINT, CBLUE][i % 3], x=.3, y=.1, rz=.5); m.pop()
def lighthouse(m):
    n = 9 if low() else 14; A = S('#e8e0ea', MATTE, .35); B = S('#cc4a68', MATTE, .35); H = 26
    def f(u, v): a = u*2*PI; r = lerp(4.0, 2.4, v**.9); return (r*cos(a), v*H, -r*sin(a))
    m.grid(f, n, 10, A, lambda q: B if int(q.calc_center_median().y/(H/5)) % 2 else A); m.cyl(5.2, 1.4, CSTONE, y=-1.0, seg=n, bevel=.15)
    m.cyl(3.4, .5, CCREAM, y=H, seg=n); m.neon(circ(n, 3.42, H+.1), PINKN, .07, close=True)
    for i in range(0 if low() else n): a = 2*PI*i/n; m.bar((3.2*cos(a), H+.5, 3.2*sin(a)), (3.2*cos(a), H+1.5, 3.2*sin(a)), .04, WHITE, seg=3)
    m.tube(circ(n, 3.2, H+1.5)+[circ(n, 3.2, H+1.5)[0]], .05, WHITE, seg=3, caps=False); m.cyl(1.5, 2.9, glow('#ffe9b8', .55), y=H+.5, seg=10); [m.bar((1.62*cos(a), H+.5, 1.62*sin(a)), (1.62*cos(a), H+3.4, 1.62*sin(a)), .07, INK) for a in (2*PI*i/8 for i in range(8))]
    m.cyl(2.2, 1.8, B, y=H+3.4, r2=.2, seg=n); m.ball(.3, CGOLD, 0, H+5.3, 0, seg=6, rings=4)
    for i, (y, a) in enumerate(((5, .3), (10, 2.2), (15, 4.0), (20, 5.6), (7, 3.4), (17, 1.2))): r = lerp(4.0, 2.4, (y/H)**.9); m.at(r*cos(a), y, r*sin(a), ry=-a-PI/2); m.box(.9, 1.4, .3, INK, bevel=.1); m.box(.6, 1.0, .05, SOFT, y=.2, z=-.17); m.pop()
    m.box(6, 3.4, 5, A, x=6.6, z=1.5, y=-.6); m.at(6.6, 2.8, 1.5); m.extrude([(-3.4, 0), (3.4, 0), (0, 2.1)], 5.6, B, axis='z'); m.pop(); m.box(1.1, 2.1, .1, CBLUE, x=6.6, y=-.4, z=-1.05); m.box(.9, .9, .08, SOFT, x=8.4, y=1.0, z=-1.03); m.box(.9, .9, .08, SOFT, x=4.8, y=1.0, z=-1.03)
def windmill(m):
    """Minigolf hazard. Its sails block the way exactly when you do not want them to."""
    A = S('#e8dcd0', MATTE, .3); m.cyl(2.4, 6.2, A, r2=1.6, seg=8); m.cyl(1.9, 2.0, CPINK, y=6.2, r2=.1, seg=8); m.neon(circ(8, 1.75, 6.2), BULB, .05, close=True); m.box(1.5, 2.0, .3, INK, z=-2.2, rx=.12); m.neon([(-.8, .1, -2.45), (-.8, 2.1, -2.2), (.8, 2.1, -2.2), (.8, .1, -2.45)], MINTN, .05); m.cyl(.3, .9, STEEL, y=6.0, z=-2.0, axis='z', seg=6)
    for i in range(4): m.at(0, 6.0, -2.4, rz=.4+i*PI/2); m.box(.14, 4.4, .1, WHITE); m.box(.95, 3.3, .05, [CPINK, CCREAM][i % 2], x=.52, y=1.0); m.neon([(.02, .4, -.08), (.02, 4.4, -.08)], PINKN if i % 2 else BULB, .04); m.pop()
def flamingo(m):
    """Eight metres of concrete optimism."""
    P_ = S('#e88aa8', MATTE, .55, smooth=60); D = S('#c45a80', MATTE, .5, smooth=60); s = 6 if low() else 9
    m.cyl(1.6, .5, CSTONE, seg=10); m.tube([(.0, .4, 0), (0, 2.2, .1), (0, 3.9, 0)], .16, D, seg=5); m.tube([(.5, 3.9, .2), (.55, 2.7, -.5), (.5, 2.9, .7)], .13, D, seg=5)
    m.ball(1.5, P_, 0, 4.8, .3, seg=s+3, rings=7, sx=.8, sy=.75, sz=1.25); m.ball(1.1, D, 0, 5.0, 1.4, seg=s, rings=5, sx=.6, sy=.5, sz=1.0); m.tube([(0, 5.1, -1.2), (0, 6.0, -2.0), (0, 7.2, -1.9), (0, 7.9, -1.3), (0, 8.1, -1.7), (0, 7.7, -2.1)], .34, P_, seg=s, r2=.26); m.ball(.44, P_, 0, 7.8, -2.1, seg=s, rings=5, sz=1.2); m.tube([(0, 7.7, -2.5), (0, 7.4, -2.95), (0, 7.05, -2.95)], .2, INK, seg=5, r2=.05)
    for sx in (-1, 1): m.ball(.07, BULB, sx*.4, 7.95, -2.2, seg=4, rings=3); m.neon([(sx*1.22, 4.9, -.6), (sx*1.3, 5.2, .4), (sx*1.1, 5.0, 1.5)], PINKN, .045)
def golfball(m):
    W_ = S('#efeaf4', MATTE, .6, smooth=70); m.cyl(.5, .9, CPINK, r2=1.0, seg=10); m.ball(2.1, W_, 0, 2.7, 0, seg=8 if low() else 14, rings=6 if low() else 9); m.neon(circ(12, 1.05, .92), MINTN, .05, close=True)
def castle(m):
    """First prize in a sandcastle contest nobody judged."""
    A = paint('#a08a74', .05); n = 5 if low() else 8; m.cyl(5.4, 1.2, A, r2=4.6, seg=n)
    for x, z, r, h in ((0, 0, 1.7, 5.4), (-2.9, -2.4, 1.1, 3.2), (2.9, -2.4, 1.1, 3.4), (-2.7, 2.5, 1.1, 2.8), (2.8, 2.4, 1.1, 3.0)):
        m.cyl(r*1.12, h, A, x=x, y=1.0, z=z, r2=r*.9, seg=n); m.cyl(r*1.15, .35, A, x=x, y=1+h, z=z, seg=n)
        for i in range(0 if low() else 5): a = 2*PI*i/5; m.box(.34*r, .45, .34*r, A, x=x+r*.95*cos(a), y=1.3+h, z=z+r*.95*sin(a))
    m.bar((0, 6.6, 0), (0, 9.2, 0), .05, POLE); m.raw([(0, 9.1, 0), (0, 8.2, 0), (1.5, 8.65, 0)], [(0, 0)]*3, CPINK); m.raw([(1.5, 8.65, 0), (0, 8.2, 0), (0, 9.1, 0)], [(0, 0)]*3, CPINK)
    for sz in (-1, 1): m.box(4.6, 1.8, .7, A, y=1.0, z=sz*2.5)
def boat(m):
    """Upturned rowing boat."""
    TT = S('#ffffff', PAINT, .4, smooth=60); n = 5 if low() else 8
    def f(u, v): z = lerp(-2.3, 2.3, v); w = .95*math.sqrt(max(0, 1-((z+.3)/2.65)**2)) if z < 0 else .95*(1-.10*z/2.3); a = u*PI; return (w*cos(a), .75*sin(a)*(1-.35*(z/2.3)**2), z)
    m.grid(f, n, n, TT, flip=True); m.box(.12, .12, 4.3, WHITE, y=.70); m.box(1.7, .05, .05, WHITE, y=.05, z=2.3)
def trawler(m):
    """Small fishing boat afloat, waterline at y = 0."""
    H_ = S('#3f7a94', MATTE, .5, smooth=40); 
    def f(u, v): z = lerp(-5.2, 4.6, v); w = 1.8*(1-max(0, -z-1.0)/4.3)**.7; a = lerp(0, PI, u); return (w*cos(a)*(1.0 if sin(a) < .5 else 1), 1.1+.5*max(0, -z)/5-1.7*sin(a), z)
    m.grid(f, 8, 8, H_); m.box(3.3, .1, 9.2, paint('#6a5450', .2), y=1.0, z=-.1, taper=None); m.box(2.2, 2.3, 2.6, CCREAM, y=1.0, z=1.2, bevel=.08); m.box(2.5, .15, 3.0, CPINK, y=3.3, z=1.2); [m.box(.7, .7, .05, SOFT, x=x, y=2.2, z=-.13) for x in (-.6, .6)]; [m.box(.05, .7, .8, SOFT, x=sx*1.12, y=2.2, z=1.0) for sx in (-1, 1)]
    m.bar((0, 1, -1.8), (0, 7.4, -1.8), .1, POLE); m.bar((0, 7.0, -1.8), (0, 2.0, -5.0), .03, STEEL, seg=3); m.bar((0, 7.0, -1.8), (0, 3.4, 2.4), .03, STEEL, seg=3); m.ball(.16, BULB, 0, 7.5, -1.8, seg=5, rings=3); m.ball(.13, glow('#ff3b36', .7), -1.2, 3.6, 0, seg=5, rings=3); m.ball(.13, glow('#5dff8c', .6), 1.2, 3.6, 0, seg=5, rings=3); m.bulbs([(0, lerp(7, 2.2, t), lerp(-1.8, -4.8, t)) for t in (.15, .35, .55, .75)], CREAMN, .07)
def gate(m):
    """Entrance arch of the pier, 17 m clear. Origin in the middle of the road."""
    st = S('#e4dcea', MATTE, .4)
    for sx in (-1, 1):
        m.box(2.6, 11, 2.6, st, x=sx*10.2, bevel=.2); m.box(3.2, .5, 3.2, CPINK, x=sx*10.2, y=11); m.cyl(1.5, 3.4, CMINT, x=sx*10.2, y=11.5, r2=.1, seg=8); m.ball(.35, BULB, sx*10.2, 15.1, 0, seg=6, rings=4)
        for k, c in ((-1.34, PINKN), (1.34, MINTN)): m.neon([(sx*10.2-1.1, .6, k), (sx*10.2-1.1, 10.6, k), (sx*10.2+1.1, 10.6, k), (sx*10.2+1.1, .6, k)], c, .06)
    N = 14; A = [(lerp(-9, 9, i/N), 8.0+3.4*sin(PI*i/N), 0) for i in range(N+1)]
    for z in (-.8, .8): m.tube([(x, y, z) for x, y, _ in A], .16, st, seg=4); m.neon([(x, y+.3, z) for x, y, _ in A], BULB, .06)
    m.box(18, .3, 1.9, st, y=7.5); m.box(15.6, 2.2, .5, S('#2a1c3c', MATTE, .4), y=7.8, bevel=.1)
    if not low(): [m.box(.16, .16, .1, BULB, x=x, y=7.87+j*1.9, z=z, skip=('-z' if z > 0 else '+z',)) for z in (-.3, .3) for j in (0, 1) for x in [lerp(-7.6, 7.6, i/13) for i in range(14)]]

SCENE = dict(wheel=wheel, gondola=gondola, legs=legs, cone=cone, waffle=waffle, scoop_a=scoop_a, scoop_b=scoop_b, scoop_c=scoop_c, splat=splat, wheel_g=wheel_g, cone_g=cone_g, deck_g=deck_g, deck=deck, helter=helter, carousel=carousel, swing=swing, lighthouse=lighthouse, windmill=windmill, flamingo=flamingo, golfball=golfball, castle=castle, boat=boat, trawler=trawler, gate=gate)
CANDY = dict(beach_hut=beach_hut, guard_tower=guard_tower, dodgem=dodgem, deck_chair=deck_chair, swan=swan, bonfire=bonfire, sandcastle=sandcastle, windbreak=windbreak)
NOLOW = ('splat', 'waffle', 'scoop_a', 'scoop_b', 'scoop_c', 'wheel_g', 'cone_g', 'deck_g')
NOBAKE = ('wheel', 'splat', 'wheel_g', 'cone_g', 'deck_g', 'scoop_a', 'scoop_b', 'scoop_c')   # thin or floating things: baked shade would only cost time
if __name__ == '__main__':
    out = sys.argv[1]; names = sys.argv[2:]; items = []
    for n, f in CANDY.items():
        if names and n not in names: continue
        it, t = f().out(); PR.LOW = True; q, lo_ = f().low(); PR.LOW = False; items += it + [q]; lo, hi = it[0]['P'].min(0), it[0]['P'].max(0); print(f'p_{n:14s} {t:5d} tris  far {lo_:4d}  size {hi[0]-lo[0]:.2f} x {hi[1]-lo[1]:.2f} x {hi[2]-lo[2]:.2f}  y0 {lo[1]:.2f}')
    for n, f in SCENE.items():
        if names and n not in names: continue
        line = f'cc_{n:13s}'
        for L in ((False,) if n in NOLOW else (False, True)):
            PR.LOW = L; m = PM('cc_'+n+('_lo' if L else '')); f(m); items.append(Mesh.finish(m, ao=False) if n in NOBAKE else m.finish(rays=8 if L else 14, dist=1.6, ground=n not in ('wheel', 'gondola', 'deck', 'trawler', 'splat'))); line += f" {m.tris():5d}"; PR.LOW = False
        lo, hi = items[-1]['P'].min(0), items[-1]['P'].max(0); print(line, f' size {hi[0]-lo[0]:.1f} x {hi[1]-lo[1]:.1f} x {hi[2]-lo[2]:.1f}')
    write_pack(out, items)
