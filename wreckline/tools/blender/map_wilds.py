"""Models for the land between the districts: hay bales and scarecrows that break, an abandoned caravan, a car that gave up, a tractor, a tent. All of it breaks.
Usage: tools/lock.sh /opt/bvenv/bin/python tools/blender/map_wilds.py public/assets/map_wilds.bin
Names: 'p_*' breakable (src/world/propdefs-wilds.ts), '<name>_k*' the pieces, '<name>_lo' = far version. Front faces -z, foot at y = 0."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import props as PR
from props import *
def low(): return PR.LOW
# real surfaces (props.py): straw is the bark scan in the colour of straw, old enamel the plaster scan with rust in its streaks, cloth the fine sand
def old(col, rust='#6b4a34', g=.28, **k): return tiled(col, 'plaster', 1.4, rust, g)
WOOD2 = wood('#8a7862', '#6d5c48'); WOOD = wood('#9a876e', '#7c6a54')
def leaf(c, k=.35): return S(c, FOLIAGE, .1, k)
def cloth(col, c2): return tiled(col, 'sand', 1.6, c2, .05)
HAY = tiled('#c4a565', 'bark', .8, '#a08548', .04); HAY2 = tiled('#a5884c', 'bark', .7, '#86703e', .04); HAYIN = tiled('#d6ba7c', 'bark', .6, '#a78c50', .04); HAYIN.smooth = 5; TWINE = S('#ddd3bd', MATTE, .2)
SACK = cloth('#a3875e', '#7c6444'); COAT = cloth('#46536a', '#343d4e'); COAT2 = cloth('#a5473c', '#7a342c'); PUMP = S('#c9702a', MATTE, .35, smooth=60); EYES = glow('#ffd24a', .8); HATC = cloth('#3a332c', '#26211c')
WARML = glow('#ffcf8a', .45); CREAMP = old('#d3ccbb', '#8a7a62'); MINTP = old('#7f9c91', '#6d6a5a'); ROST = tiled('#7c5442', 'sand', 1.2, '#5e3a28', .1); ROST2 = tiled('#5d4335', 'sand', 1.0, '#3f2e26', .08); DARKW = S('#1a1d20', GLASS, .9)
CANVAS = old('#b58a5c', '#8f6a45', .06); CANVAS2 = old('#c4a67a', '#9c8058', .06); GROUNDSHEET = S('#4b5358', MATTE, .1); LITTER = cloth('#5c5a3a', '#6f6242')
YELD = old('#a58836', '#6d5a34', .2); TUFTS = S('#b8bf9c', CUTOUT, .25, .08, layer=LI('foliage')); HOLE = S('#17130f', MATTE, .05); CHROME = old('#8f8a80', '#6b4a34', .4)
RED_ = old('#a1382e', '#6b4a34', .34); YELL = old('#c7a53e', '#7a6236', .3)

def haybale():
    """Round bale lying on its side, 1.5 m across."""
    p = Prop('haybale', .02); R, W = .75, 1.3
    if low():
        a = p.k(); a.cyl(R, W, HAY, y=R, axis='x', seg=20); a.cyl(R*.62, W+.03, HAY2, y=R, axis='x', seg=14); return p
    p.w.cyl(R, W, HAY, y=R, axis='x', seg=14)
    for s_ in (-1, 1):
        pts = [(s_*(W/2+.012), R+(.08+.055*k)*sin(k*.9), (.08+.055*k)*cos(k*.9)) for k in range(11)]; p.w.tube(pts, .018, HAY2, seg=3, caps=False)
    for x in (-.36, 0, .36): p.w.tube([(x, R+(R+.008)*cos(PI*2*i/14), (R+.008)*sin(PI*2*i/14)) for i in range(15)], .012, TWINE, seg=3, caps=False)
    for i in range(5):
        a0 = 2*PI*i/5; k = p.k(whole=False); n = 4; arc = [(sin(a0+2*PI/5*j/(n-1))*R, R+cos(a0+2*PI/5*j/(n-1))*R) for j in range(n)]; k.extrude([(0, R)]+[(z, y) for z, y in arc], W*(.98 if i % 2 else .7), HAYIN if i % 2 else HAY, axis='x')
    return p

def scarecrow():
    """An old coat on a cross, a pumpkin with a face, straw at every end. He was here before the road."""
    p = Prop('scarecrow', .02); post, arms, coat, head, hat = [p.k() for _ in range(5)]; L_ = low(); STRAW = S('#ffc684', CUTOUT, .2, .07, layer=LI('foliage')); tuft = lambda m, w, h, x, y, z, **k: m.card(w, h, STRAW, x, y, z, uv=RC('foliage', 'grass_tuft'), up=.9, **k)
    post.bar((0, 0, .05), (0, 2.1, .05), .05, WOOD2, seg=4 if L_ else 6); post.cyl(.26, .10, SACK, y=-.02, r2=.17, seg=9); tuft(post, .7, .42, 0, 0, .02, ry=.5); tuft(post, .7, .38, .02, 0, .06, ry=2.1) if not L_ else None
    arms.bar((-1.05, 1.56, .02), (1.05, 1.60, .02), .035, WOOD2, seg=4)
    for s_ in (-1, 1):
        arms.tube([(s_*.20, 1.50, 0), (s_*.52, 1.53, 0), (s_*.80, 1.46, -.01), (s_*.93, 1.42, -.01)] if not L_ else [(s_*.20, 1.50, 0), (s_*.93, 1.44, 0)], .145, COAT, seg=8, r2=.115); arms.bar((s_*.88, 1.435, -.01), (s_*.955, 1.415, -.01), .128, COAT2, seg=8) # sleeves hang a little, turned-up cuffs
        for k in range(1 if L_ else 3): arms.at(s_*.93, 1.41, -.01, rz=-s_*PI/2+s_*(.35 if L_ else (.1+.45*k)), ry=k*1.1); arms.card(.34, .42, STRAW, uv=RC('foliage', 'grass_tuft'), up=.5); arms.pop()
    def cloth_(u, v): # hem, waist, chest, shoulders, collar; folds run down it, the hem is torn
        a = 2*PI*u; r = lerp(.415, .335, min(1, v*2.2)) if v < .75 else lerp(.335, .13, ((v-.75)/.25)**1.5); f = 1+(.075*sin(5*a+1.3)+.035*sin(11*a+v*3))*(1-.7*v); return (cos(a)*r*f, .70+.98*v+(.055*sin(7*a)+.03*sin(13*a+.5))*(v < .01), sin(a)*r*f*.66)
    coat.grid(cloth_, 16, 5 if not L_ else 3, COAT, flip=True, close=True); coat.cyl(.33, .01, HOLE, y=.80, seg=10) if not L_ else None
    if not L_:
        coat.box(.05, .72, .02, COAT2, y=.80, z=-.262, rx=.05); [coat.cyl(.02, .012, WOOD, x=.045, y=.92+.17*k, z=-.268+.012*k, axis='z', seg=6) for k in range(4)]; coat.box(.19, .20, .015, COAT2, x=.20, y=.98, z=-.236, ry=-.38, rz=.12); coat.box(.15, .16, .015, SACK, x=-.21, y=1.24, z=-.205, ry=.42, rz=-.1)
        coat.tube([(cos(2*PI*k/10)*.17, 1.66, sin(2*PI*k/10)*.13) for k in range(11)], .045, COAT2, seg=6, caps=False)
    for k in range(2 if L_ else 5): tuft(coat, .42, .34, .16*cos(k*2.5), .44, .12*sin(k*2.5), ry=k*1.3) # straw comes out below
    def pumpkin(u, v): a = 2*PI*u; b = PI*v; r = .305*(1-.075*abs(sin(4*a))**.5*sin(b)); return (cos(a)*sin(b)*r, 1.98-cos(b)*.262+.03*(sin(b) < .05 and v > .5), sin(a)*sin(b)*r)
    head.grid(pumpkin, 24 if not L_ else 14, 7 if not L_ else 4, PUMP, flip=True, close=True)
    Zf = -.292
    for s_ in (-1, 1): head.sign([(s_*.045, 1.99), (s_*.155, 2.01), (s_*.095, 2.10)], Zf, EYES)
    head.sign([(-.03, 1.94), (.03, 1.94), (0, 1.985)], Zf-.012, EYES); head.sign([(-.16, 1.90), (.16, 1.90), (.08, 1.805), (-.08, 1.805)], Zf+.012, EYES); [head.box(.05, .035, .012, PUMP, x=x, y=y, z=Zf+.006) for x, y in ((-.07, 1.87), (.06, 1.872), (0, 1.80))] if not L_ else None
    def brim(u, v): a = 2*PI*u; r = lerp(.20, .47, v); return (cos(a)*r, 2.215-.05*v*v+.045*v*sin(2*a+.8)+.02*v*sin(5*a), sin(a)*r)
    hat.grid(brim, 16, 1 if L_ else 2, HATC, flip=False, close=True); hat.grid(lambda u, v: (lambda q: (q[0], q[1]-.012, q[2]))(brim(u, v)), 16, 1 if L_ else 2, HATC, flip=True, close=True)
    hat.cyl(.225, .30, HATC, y=2.20, r2=.155, seg=8 if L_ else 12, bevel=.03); hat.cyl(.232, .055, COAT2, y=2.225, r2=.222, seg=8 if L_ else 12, caps=False); tuft(hat, .30, .26, .17, 2.24, -.12, ry=.7, rz=-.4) if not L_ else None
    return p

def caravan(m):
    """Two berths, no wheels to speak of, one light still on."""
    L, W, H = 5.0, 2.1, 1.95; n = 5 if low() else 9; side = [(-L/2, .55), (L/2, .55), (L/2, 1.5), (L/2-.35, .55+H-.1), (L/2-.9, .55+H), (-L/2+.9, .55+H), (-L/2+.3, .55+H-.12), (-L/2, 1.5)]
    m.extrude(side, W, CREAMP, axis='x', bevel=0 if low() else .05)
    for s_ in (-1, 1):
        m.box(.02, .34, L-.3, MINTP, x=s_*(W/2+.012), y=.95); m.box(.03, .62, 1.0, WARML if s_ < 0 else DARKW, x=s_*(W/2+.012), y=1.5, z=-1.1); m.box(.03, .62, .8, DARKW, x=s_*(W/2+.012), y=1.5, z=1.35)
        m.cyl(.34, .24, TYRE, x=s_*(W/2-.1), y=.3 if s_ > 0 else .22, z=.1, axis='x', seg=8 if low() else 12)
    m.box(.04, 1.62, .66, MINTP, x=-W/2-.02, y=.62, z=.35); m.box(1.5, .7, .03, DARKW, y=1.45, z=-L/2-.01); m.box(1.5, .7, .03, DARKW, y=1.45, z=L/2+.01); m.box(.2, .12, .04, ROST, y=1.0, z=-L/2-.03)
    m.bar((-.5, .5, -L/2), (0, .4, -L/2-1.2), .05, ROST2); m.bar((.5, .5, -L/2), (0, .4, -L/2-1.2), .05, ROST2); m.box(.16, .5, .16, ROST2, y=0, z=-L/2-1.1); m.box(.6, .16, .6, CREAMP, y=.55+H, z=.6)
    if not low():
        for x, y, z in ((-1.066, .75, -2.0), (1.066, .7, 2.1), (1.066, 2.0, -.2)): m.box(.02, .34, .5, ROST, x=x, y=y, z=z)
        m.box(1.0, .3, .5, WOOD2, x=-1.6, z=.35); m.tube([(-W/2, 2.35, -1.7), (-2.7, 2.2, -1.7), (-2.75, 0, -1.7)], .03, STEEL, seg=4); m.tube([(-W/2, 2.35, 1.0), (-2.7, 2.15, 1.0), (-2.75, 0, 1.0)], .03, STEEL, seg=4)
    q = None; k = 3 if low() else 6
    for i in range(k):
        z0 = -1.7+2.7*i/k; z1 = z0+2.7/k; st = COAT2 if i % 2 else CREAMP; m.raw([(-W/2, 2.4, z0), (-W/2, 2.4, z1), (-2.75, 2.2, z1), (-2.75, 2.2, z0)], q, st); m.raw([(-2.75, 2.18, z0), (-2.75, 2.18, z1), (-W/2, 2.38, z1), (-W/2, 2.38, z0)], q, st)

def arch(z0, y0, r, n): return [(z0+r*cos(PI-PI*k/n), y0+r*sin(PI-PI*k/n)) for k in range(n+1)]
def wreck(m):
    """A saloon that stopped for a picnic in another decade: no glass left, bonnet up, one wheel on bricks, grass growing through it. Four pillars and a roof, so one looks right through."""
    L_ = low(); n = 3 if L_ else 6; W = 1.66
    side = [(-2.02, .30), *arch(-1.32, .27, .39, n), *arch(1.30, .27, .39, n), (2.04, .34), (2.13, .56), (2.10, .84), (1.16, .92), (-.74, .92), (-1.80, .82), (-2.06, .74), (-2.12, .52)]
    m.extrude(side, W, ROST, axis='x', bevel=.07); m.raw([(-.70, .925, 1.02), (.70, .925, 1.02), (.70, .925, -.70), (-.70, .925, -.70)], None, HOLE) # the cabin: dark down to the floor
    m.extrude([(-.30, 1.30), (-.05, 1.355), (.52, 1.365), (.80, 1.32), (.80, 1.29), (-.30, 1.27)], 1.24, ROST, axis='x', bevel=.025)
    for s_ in (-1, 1):
        for a, b, t in (((s_*.74, .90, -.76), (s_*.60, 1.30, -.27), .034), ((s_*.775, .90, .14), (s_*.61, 1.31, .16), .036), ((s_*.75, .90, 1.08), (s_*.60, 1.31, .74), .06)): m.bar(a, b, t, ROST, seg=3 if L_ else 5)
        if L_: continue
        for z, h in ((-.72, .58), (.15, .6), (.93, .58)): m.box(.012, h, .014, HOLE, x=s_*(W/2+.001), y=.30, z=z) # door gaps
        m.box(.03, .035, .13, CHROME, x=s_*(W/2+.012), y=.74, z=.03); m.box(.03, .035, .13, CHROME, x=s_*(W/2+.012), y=.74, z=.80); m.box(.014, .10, 3.0, ROST2, x=s_*(W/2+.004), y=.24, z=0)
        m.box(.50, .36, .13, SACK, x=s_*.34, y=.86, z=.24, rx=.18, bevel=.05)
    m.raw([(-.62, 1.30, .80), (.62, 1.30, .80), (.72, .93, 1.12), (-.72, .93, 1.12)][::-1], None, DARKW)
    m.raw([(-.68, .905, -.86), (.68, .905, -.86), (.62, .85, -1.86), (-.62, .85, -1.86)][::-1], None, HOLE); m.box(.44, .13, .52, ROST2, y=.84, z=-1.34, bevel=.03) # engine, or what they left of it
    m.box(1.46, .035, 1.06, ROST, y=1.27, z=-1.10, rx=.86, bevel=.012) # bonnet, propped open
    for s_ in (-1, 1): m.cyl(.12, .05, CHROME, x=s_*.60, y=.63, z=-2.09, axis='z', seg=12); m.cyl(.095, .06, HOLE if s_ > 0 else S('#c9c4b0', GLASS, .8), x=s_*.60, y=.63, z=-2.095, axis='z', seg=10); m.box(.22, .12, .04, S('#6e1f18', MATTE, .5), x=s_*.62, y=.66, z=2.10)
    m.box(.72, .15, .03, HOLE, y=.56, z=-2.10)
    if L_: m.box(1.62, .11, .08, CHROME, y=.40, z=-2.17); m.box(1.62, .11, .08, CHROME, y=.42, z=2.17)
    else:
        for i in range(4): m.box(.70, .012, .02, CHROME, y=.575+.034*i, z=-2.115)
        m.tube([(-.86, .44, -1.98), (-.81, .43, -2.15), (0, .39, -2.19), (.80, .33, -2.14), (.86, .32, -1.98)], .055, CHROME, seg=6); m.tube([(-.86, .46, 2.02), (-.80, .46, 2.17), (.80, .46, 2.17), (.86, .46, 2.02)], .055, CHROME, seg=6)
    for x, z in ((-.72, -1.32), (-.72, 1.30), (.72, 1.30)): m.cyl(.30, .19, TYRE, x=x, y=.25, z=z, axis='x', seg=14, bevel=.03); m.cyl(.17, .20, ROST2, x=x, y=.25, z=z, axis='x', seg=8)
    m.cyl(.15, .06, ROST2, x=.76, y=.27, z=-1.32, axis='x', seg=8); m.box(.24, .12, .30, tiled('#8a5a48', 'brick', .5, '#8a847b', .05), x=.62, y=0, z=-1.05)
    if not L_: m.cyl(.30, .18, TYRE, x=1.24, y=0, z=-1.0, seg=14, bevel=.03); m.cyl(.16, .02, HOLE, x=1.24, y=.175, z=-1.0, seg=10)
    for x, z, w, h, r in ((-.95, -.5, .9, .62, .2), (.9, .3, 1.0, .7, 1.9), (-.2, -2.2, .8, .5, .5), (.1, -1.25, .55, .5, 2.4), (-.8, 1.9, .9, .6, 2.9))[:2 if L_ else 5]: m.card(w, h, TUFTS, x, .72 if abs(x) < .15 else -.03, z, ry=r, uv=RC('foliage', 'grass_tuft'), up=.95)

def tractor(m):
    """The kind with two big wheels behind and a narrow nose: older than the farm."""
    L_ = low(); red = RED_; dark = old('#3c3d3c', '#5a4334', .25); nose = [(-.27, .86), (.27, .86), (.31, 1.20), (.27, 1.38), (.13, 1.47), (-.13, 1.47), (-.27, 1.38), (-.31, 1.20)]
    m.extrude(nose, 1.45, red, axis='z', bevel=.03, z=-.93); m.box(.30, .46, 1.75, dark, y=.52, z=-.62, bevel=.03); m.box(.46, .52, .74, dark, y=.58, z=.56, bevel=.05) # bonnet, engine and gearbox under it
    m.sign([(-.22, .92), (.22, .92), (.24, 1.20), (.20, 1.35), (-.20, 1.35), (-.24, 1.20)], -1.665, HOLE)
    if not L_:
        for i in range(5): m.box(.40, .014, .02, dark, y=.98+.07*i, z=-1.668)
        for s_ in (-1, 1): m.box(.012, .16, .62, HOLE, x=s_*.312, y=1.03, z=-.75); m.tube([(s_*.16, .78, -.95), (s_*.24, .74, -.95), (s_*.24, .70, -.3)], .03, ROST2, seg=5)
    for s_ in (-1, 1):
        m.cyl(.82, .40, TYRE, x=s_*.86, y=.82, z=.72, axis='x', seg=18, bevel=.07); m.cyl(.47, .41, YELL, x=s_*.86, y=.82, z=.72, axis='x', seg=14); m.cyl(.40, .418, YELD, x=s_*.86, y=.82, z=.72, axis='x', seg=12); m.cyl(.15, .50, dark, x=s_*.86, y=.82, z=.72, axis='x', seg=8)
        m.cyl(.40, .22, TYRE, x=s_*.60, y=.40, z=-1.30, axis='x', seg=14, bevel=.05); m.cyl(.22, .24, YELL, x=s_*.60, y=.40, z=-1.30, axis='x', seg=10)
        a = [(.72+.93*cos(q), .82+.93*sin(q)) for q in [PI*(.10+.68*k/(3 if L_ else 6)) for k in range((3 if L_ else 6)+1)]]; b = [(.72+.89*cos(q), .82+.89*sin(q)) for q in [PI*(.10+.68*k/(3 if L_ else 6)) for k in range((3 if L_ else 6)+1)]]; m.extrude(a+b[::-1], .36, red, axis='x', x=s_*.80) # mudguards
        m.cyl(.085, .10, red, x=s_*.36, y=1.22, z=-1.42, axis='z', seg=10); m.disc(.07, S('#d8d2bd', GLASS, .8), s_*.36, 1.22, -1.475, seg=10)
        if not L_:
            for k in range(10): q = 2*PI*k/10; m.at(s_*.86, .82, .72, rx=q); [m.box(.17, .035, .05, TYRE, x=o*.095, y=.80, z=o*.05, ry=o*.5) for o in (-1, 1)]; m.pop()
    m.bar((-.52, .42, -1.30), (.52, .42, -1.30), .045, dark, seg=5); m.bar((0, .42, -1.30), (0, .75, -1.25), .06, dark, seg=5); m.bar((-.7, .82, .72), (.7, .82, .72), .09, dark, seg=6)
    m.box(.46, .07, .40, HOLE, y=1.20, z=.78, bevel=.03); m.box(.44, .30, .06, HOLE, y=1.25, z=1.0, rx=-.14, bevel=.02); m.bar((0, 1.05, .85), (0, 1.2, .8), .04, dark, seg=4)
    m.bar((0, 1.35, -.15), (0, 1.60, .22), .022, dark, seg=5); R = [(cos(2*PI*k/12)*.20, 1.60+.09*sin(2*PI*k/12), .22+.17*sin(2*PI*k/12)*-1) for k in range(13)]; m.tube(R, .016, HOLE, seg=4, caps=False) if not L_ else None
    m.bar((.17, 1.40, -1.05), (.17, 2.12, -1.05), .035, ROST2, seg=7); m.bar((.17, 1.62, -1.05), (.17, 1.88, -1.05), .058, ROST, seg=7)
    if not L_: m.card(.9, .55, TUFTS, .5, -.03, -.4, ry=.4, uv=RC('foliage', 'grass_tuft'), up=.95); m.card(.9, .6, TUFTS, -.7, -.03, .1, ry=2.2, uv=RC('foliage', 'grass_tuft'), up=.95)

def tent(m):
    """A canvas ridge tent that has stood there for a week: the cloth hangs between the poles, the door is tied back, ropes to the pegs."""
    L_ = low(); a, b_ = CANVAS, CANVAS2; nz = 2 if L_ else 6; nx = 2 if L_ else 4; Z = 1.6
    for s_ in (-1, 1):
        def cloth_(u, v, k=0.0): z = -Z+2*Z*u; sag = sin(PI*u)*.10*(1-.4*v); y = 1.55*v-sag*v-.05*sin(PI*v)*(1+.5*cos(u*9)); return (s_*(1.34*(1-v)**1.06+.012-k), max(0, y)-k, z)
        m.grid(cloth_, nz, nx, a if s_ > 0 else b_, flip=s_ > 0); m.grid(lambda u, v: cloth_(u, v, .02), nz, nx, S('#7d6344', MATTE, .05), flip=s_ < 0)
        m.raw([(s_*.55, 0, -Z+.02), (s_*1.32, 0, -Z), (s_*.02, 1.53, -Z+.01)][::s_], None, b_); m.raw([(s_*.55, 0, -Z+.03), (s_*1.32, 0, -Z+.02), (s_*.02, 1.53, -Z+.02)][::-s_], None, b_) # door, open below
        m.raw([(0, 0, Z-.01), (s_*1.32, 0, Z), (0, 1.53, Z-.01)][::-s_], None, a); m.raw([(0, 0, Z-.02), (s_*1.32, 0, Z-.02), (0, 1.53, Z-.02)][::s_], None, a)
        if not L_:
            for z in (-Z, 0, Z): m.bar((s_*1.30, .06, z), (s_*1.72, .0, z*1.05), .009, TWINE, seg=3); m.bar((s_*1.72, .10, z*1.05), (s_*1.76, -.05, z*1.05), .018, WOOD2, seg=4)
    m.box(1.7, .16, 2.2, SACK, y=.03, z=.35, bevel=.05) if not L_ else None; m.box(.42, .12, .30, COAT2, y=.18, z=1.1, bevel=.04) if not L_ else None
    for z in (-Z, Z): m.bar((0, 0, z*1.01), (0, 1.68, z*1.01), .028, WOOD2, seg=6); m.bar((0, 1.56, z*1.01), (0, .0, z*1.62), .009, TWINE, seg=3)
    m.box(2.2, .03, 3.1, GROUNDSHEET, y=.0)

def panel(p, *boxes):
    k = p.k(whole=False)
    for (w, h, d, st, kw) in boxes: k.box(w, h, d, st, **kw)
    return k
def p_caravan():
    p = Prop('caravan', .06); caravan(p.w)
    if low(): return p
    for s_ in (-1, 1): panel(p, (.07, 1.5, 4.5, CREAMP, dict(x=s_*1.0, y=.75)), (.03, .34, 4.4, MINTP, dict(x=s_*1.05, y=.95)), (.04, .6, 1.0, WARML if s_ < 0 else DARKW, dict(x=s_*1.05, y=1.5, z=-1.1)))
    panel(p, (2.0, .08, 2.3, CREAMP, dict(y=2.45, z=-1.2)), (.6, .16, .6, CREAMP, dict(y=2.5, z=-.6))); panel(p, (2.0, .08, 2.2, CREAMP, dict(y=2.45, z=1.2)))
    f = panel(p, (1.9, .14, 4.4, ROST2, dict(y=.5)), (1.4, .4, .6, WOOD2, dict(y=.64, z=1.5))); [f.cyl(.34, .24, TYRE, x=s_*.95, y=.3, z=.1, axis='x', seg=8) for s_ in (-1, 1)]
    for s_ in (-1, 1): panel(p, (1.9, 1.5, .07, CREAMP, dict(y=.75, z=s_*2.4)), (1.4, .6, .09, DARKW, dict(y=1.5, z=s_*2.4)))
    panel(p, (1.1, .04, 1.3, COAT2, dict(x=-1.9, y=2.3, z=-1.0)), (1.1, .045, .44, CREAMP, dict(x=-1.9, y=2.3, z=-1.0))); panel(p, (.05, 1.6, .7, MINTP, dict(x=-1.1, y=.62, z=.35)), (.8, .5, .5, WOOD2, dict(x=-.4, y=.7, z=.4)))
    return p
def p_wreck():
    p = Prop('wreck', .07); wreck(p.w)
    if low(): return p
    panel(p, (1.6, .06, 1.1, ROST, dict(y=.84, z=-1.5))); panel(p, (1.5, .06, 1.5, ROST, dict(y=1.33, z=0)), (.7, .03, .9, LITTER, dict(y=1.37, x=.2)))
    for s_ in (-1, 1): panel(p, (.08, .6, 1.3, ROST, dict(x=s_*.84, y=.28, z=-.1)), (.04, .34, .8, DARKW, dict(x=s_*.85, y=.92, z=.2)))
    f = panel(p, (1.6, .3, 4.0, ROST2, dict(y=.25)), (1.5, .14, .12, STEEL, dict(y=.42, z=-2.1)), (1.2, .4, .8, INK, dict(y=.5, z=-1.3))); [f.cyl(.3, .22, TYRE, x=x, y=.24, z=z, axis='x', seg=8) for x, z in ((-.7, 1.3), (.7, 1.3))]
    return p
def p_tractor():
    p = Prop('tractor', .05); tractor(p.w)
    if low(): return p
    red = RED_; panel(p, (.7, .62, 1.7, red, dict(y=.85, z=-.75)), (.5, .5, .1, DARKW, dict(y=.88, z=-1.62))); panel(p, (1.1, .16, 1.2, red, dict(y=1.0, z=.7)), (.5, .12, .45, INK, dict(y=1.2, z=.75)))
    for s_ in (-1, 1): k = p.k(whole=False); k.cyl(.82, .42, TYRE, x=s_*.9, y=.82, z=.75, axis='x', seg=10); k.cyl(.42, .44, YELL, x=s_*.9, y=.82, z=.75, axis='x', seg=8)
    return p
def p_tent():
    p = Prop('tent', .03); tent(p.w)
    if low(): return p
    a, b_ = CANVAS, CANVAS2; panel(p, (1.6, .03, 1.7, a, dict(y=.6, z=-.8))); panel(p, (1.6, .03, 1.7, b_, dict(y=.7, z=.8))); panel(p, (1.9, .04, 2.9, GROUNDSHEET, dict(y=.05)))
    return p

def p_oldlamp():
    """Lantern on a crooked wooden post; the arm reaches forward (-z)."""
    p = Prop('oldlamp', .03); post, arm, lan = p.k(), p.k(), p.k(); n = 3 if low() else 5; WL = glow('#ffcf8a', 1.0)
    post.bar((0, -.4, .14), (0, 2.4, .05), .1, WOOD2, seg=n); post.bar((0, 2.4, .05), (0, 4.75, 0), .085, WOOD2, seg=n)
    arm.bar((0, 4.4, .1), (0, 4.78, -1.75), .06, WOOD2, seg=n); 
    if not low(): arm.bar((0, 3.55, 0), (0, 4.55, -.95), .045, WOOD2, seg=4); lan.bar((0, 4.75, -1.6), (0, 4.5, -1.6), .012, INK, seg=3)
    lan.cyl(.15, .4, WL, y=3.96, z=-1.6, seg=4 if low() else 6, r2=.21); lan.cyl(.33, .2, INK, y=4.36, z=-1.6, seg=4 if low() else 6, r2=.05); lan.cyl(.18, .06, INK, y=3.9, z=-1.6, seg=4 if low() else 6)
    return p

BARKC = tiled('#7a6a5a', 'bark', .8, '#5e5a48', .04); CUT = tiled('#c4a57c', 'sand', 1.2, '#9c7f5c', .08); BUSY = old('#b98f3c', '#7a5636'); BUST = old('#3f5f5e', '#4c4a40')
def p_logpile():
    """Six trunks, stacked crossways to the road: x is their length."""
    p = Prop('logpile', .0); L = 2.7; r = .27
    if low():
        a = p.k(); a.extrude([(-.78, 0), (.78, 0), (.5, .6), (.24, 1.24), (-.24, 1.24), (-.5, .6)], L, BARKC, axis='x'); return p
    for i, (z, y) in enumerate(((-.54, r), (0, r), (.54, r), (-.27, .74), (.27, .74), (0, 1.21))):
        k = p.k(); k.cyl(r, L*(.96 if i % 2 else 1.04), BARKC, y=y, z=z, axis='x', seg=7, caps=False)
        for s_ in (-1, 1): k.cyl(r*.99, .03, CUT, x=s_*L*(.48 if i % 2 else .52), y=y, z=z, axis='x', seg=7)
    return p
def oldbus(m):
    """Out of service since the last century. Somebody left the reading lights on. Round shoulders, a split windscreen, one tyre flat."""
    L_ = low(); L, W = 9.3, 2.36; h = W/2; q = [(h, .44), (h, 2.30), (h-.05, 2.52), (h-.20, 2.70), (h-.46, 2.81), (h-.80, 2.86)]; q = [q[k] for k in (0, 1, 3, 5)] if L_ else q
    m.extrude(q+[(-x, y) for x, y in q[::-1]], L, BUSY, axis='z', bevel=.12)
    for s_ in (-1, 1):
        x = s_*(h+.012); n = 3 if L_ else 6; w = (L-2.3)/n
        m.box(.02, .50, L-.36, BUST, x=x, y=.62, z=0); m.box(.03, .05, L-.30, CHROME, x=s_*(h+.018), y=1.14, z=0) if not L_ else None # the lower half in the second colour, a strip of trim above it
        for i in range(n): z = -L/2+1.5+(i+.5)*w; m.box(.03, .74, w-.16, WARML if (i*3+(s_ > 0)) % 4 == 0 else DARKW, x=x, y=1.44, z=z, bevel=.012)
        for z, dy in ((-2.95, 0), (2.65, -.05 if s_ > 0 else 0)):
            if not L_: m.extrude([(z+.58*cos(PI*k/8), .44+.52*sin(PI*k/8)) for k in range(9)], .02, HOLE, axis='x', x=s_*(h+.022)) # wheel arch
            m.cyl(.44, .24, TYRE, x=s_*(h-.07), y=.40+dy, z=z, axis='x', seg=14, bevel=.05); m.cyl(.23, .26, CHROME, x=s_*(h-.07), y=.40+dy, z=z, axis='x', seg=8)
        m.box(.80, .72, .05, DARKW, x=s_*.46, y=1.42, z=-L/2-.02, rx=-.03, bevel=.01); m.cyl(.13, .05, S('#d8d2bd', GLASS, .8) if s_ < 0 else HOLE, x=s_*.82, y=.92, z=-L/2-.02, axis='z', seg=10) # split windscreen, one lamp left
        if not L_: m.cyl(.16, .03, CHROME, x=s_*.82, y=.92, z=-L/2-.01, axis='z', seg=12); m.box(.14, .30, .03, S('#6e1f18', MATTE, .5), x=s_*.95, y=.80, z=L/2+.02); m.tube([(s_*1.02, 2.35, -L/2+.1), (s_*1.36, 2.32, -L/2-.12), (s_*1.36, 2.10, -L/2-.12)], .014, HOLE, seg=4); m.box(.05, .30, .16, HOLE, x=s_*1.36, y=1.86, z=-L/2-.12, bevel=.01)
    m.box(1.2, .26, .06, glow('#ffb52e', .5), y=2.32, z=-L/2-.01); m.box(1.5, .62, .04, DARKW, y=1.55, z=L/2+.02)
    m.box(.04, 1.86, .86, DARKW, x=h+.02, y=.50, z=-L/2+.72); m.box(2.30, .16, .14, CHROME, y=.42, z=-L/2-.06, bevel=.03); m.box(2.30, .16, .14, CHROME, y=.46, z=L/2+.06, bevel=.03)
    if L_: m.box(1.5, .12, 3.0, ROST2, y=2.86, z=1.2); return
    for i in range(6): m.box(.62, .02, .03, HOLE, y=.66+.06*i, z=-L/2-.012) # radiator
    for z in (-.3, 1.2, 2.7): m.bar((-.72, 2.98, z), (.72, 2.98, z), .018, ROST2, seg=4)
    for s_ in (-1, 1): m.bar((s_*.72, 2.98, -.4), (s_*.72, 2.98, 2.8), .018, ROST2, seg=4); [m.bar((s_*.72, 2.80, z), (s_*.72, 2.98, z), .018, ROST2, seg=4) for z in (-.3, 1.2, 2.7)] # roof rack
    m.box(.9, .30, .62, SACK, x=-.1, y=2.88, z=.4, bevel=.06); m.box(.5, .24, .7, COAT2, x=.25, y=2.88, z=1.7, bevel=.05); m.box(.6, .34, .42, WOOD2, x=-.35, y=2.88, z=2.2, bevel=.02)
    for s_, y, z in ((-1, .95, 1.4), (1, 1.0, -1.2), (1, .75, 3.4), (-1, 2.28, -2.2)): m.box(.03, .16, .9, ROST, x=s_*(h+.026), y=y, z=z)
    for x, z, r in ((-1.25, -1.0, .3), (1.3, 1.2, 2.0), (-1.2, 3.6, 1.2), (.4, 4.75, .1)): m.card(1.1, .75, TUFTS, x, -.04, z, ry=r, uv=RC('foliage', 'grass_tuft'), up=.95)
def p_oldbus():
    p = Prop('oldbus', .09); oldbus(p.w)
    if low(): return p
    for s_ in (-1, 1): panel(p, (.08, 1.0, 4.4, BUSY, dict(x=s_*1.18, y=.45, z=-2.3)), (.04, .7, 1.0, DARKW, dict(x=s_*1.2, y=1.5, z=-2.4))); panel(p, (.08, 1.0, 4.4, BUST, dict(x=s_*1.18, y=.45, z=2.3)), (.04, .7, 1.0, WARML, dict(x=s_*1.2, y=1.5, z=2.0)))
    panel(p, (2.3, .08, 4.4, BUSY, dict(y=2.8, z=-2.3))); panel(p, (2.3, .08, 4.4, ROST2, dict(y=2.8, z=2.3))); panel(p, (2.3, 2.0, .1, BUSY, dict(y=.6, z=-4.6)), (1.9, .9, .12, DARKW, dict(y=1.55, z=-4.62)))
    f = panel(p, (2.1, .2, 8.8, ROST2, dict(y=.4)), (.5, .9, .5, INK, dict(x=-.6, y=.6, z=-2)), (.5, .9, .5, INK, dict(x=.6, y=.6, z=1.4))); [f.cyl(.44, .26, TYRE, x=s_*1.1, y=.36, z=z, axis='x', seg=8) for s_ in (-1, 1) for z in (-2.9, 2.6)]
    return p

# ------------------------------------------------ under water: 'uw_*', see src/world/under.ts
def fish(m):
    """0.7 m, nose to -z. The body takes the tint."""
    q = None; T = TINT; B = S('#f2e6c8', MATTE, .4); ring = lambda z, w, h: [(0, h, z), (w, 0, z), (0, -h*.9, z), (-w, 0, z)]; R = [ring(-.34, .02, .03), ring(-.16, .1, .17), ring(.06, .1, .2), ring(.3, .025, .06)]
    for a, b in zip(R, R[1:]):
        for i in range(4): j = (i+1) % 4; m.raw([a[i], a[j], b[j], b[i]], q, T if i in (0, 3) else B)
    for s_ in (-1, 1): m.raw([(s_*.012, .02, .28), (s_*.012, .2, .52), (s_*.012, -.18, .52), (s_*.012, -.02, .28)][::s_], q, T); m.raw([(s_*.012, .17, -.08), (s_*.012, .32, .1), (s_*.012, .18, .16), (s_*.012, .18, .1)][::s_], q, T); m.box(.02, .05, .05, INK, x=s_*.085, y=.03, z=-.2)
def weed(m):
    """A clump of seven ribbons, up to 3 m, swaying."""
    q = None; r = random.Random(4)
    for i in range(7):
        a = i*2.4; x, z = cos(a)*(.15+.09*i), sin(a)*(.15+.09*i); h = r.uniform(1.4, 3.1); w = r.uniform(.12, .2); c = leaf(['#3f8a5a', '#5aa85e', '#2f7a6a'][i % 3], .5); lean = r.uniform(-.3, .3)
        for k in range(3):
            y0, y1 = h*k/3, h*(k+1)/3; w0, w1 = w*(1-k/3.4), w*(1-(k+1)/3.4); dx, dz = cos(a+1.3), sin(a+1.3); o0, o1 = lean*(k/3)**2, lean*((k+1)/3)**2
            P = [(x+o0-dx*w0, y0, z-dz*w0), (x+o0+dx*w0, y0, z+dz*w0), (x+o1+dx*w1, y1, z+dz*w1), (x+o1-dx*w1, y1, z-dz*w1)]; m.raw(P, q, c); m.raw(P[::-1], q, c)
def bubble(m): m.ball(.5, glow('#bff4ff', .3), 0, 0, 0, seg=6, rings=4)
def chest(m):
    m.box(1.3, .6, .8, WOOD2, y=0); m.box(1.36, .1, .86, S('#d8a83a', METAL, .6), y=.52); m.box(1.3, .3, .8, WOOD, y=.78, z=.34, rx=-.7); m.box(1.1, .16, .62, S('#ffd24a', GLOW, .6, .5), y=.5)
    for x in (-.5, .5): m.box(.12, .62, .84, S('#d8a83a', METAL, .6), x=x, y=0)

PROPS_ = dict(logpile=p_logpile, oldbus=p_oldbus, oldlamp=p_oldlamp, haybale=haybale, scarecrow=scarecrow, caravan=p_caravan, wreck=p_wreck, tractor=p_tractor, tent=p_tent)
if __name__ == '__main__':
    items = []
    for n, f in PROPS_.items():
        PR.LOW = False; it, t = f().out(); PR.LOW = True; q, lo_ = f().low(); PR.LOW = False; items += it + [q]; lo, hi = it[0]['P'].min(0), it[0]['P'].max(0); print(f'p_{n:12s} {t:5d} tris  far {lo_:4d}  size {hi[0]-lo[0]:.2f} x {hi[1]-lo[1]:.2f} x {hi[2]-lo[2]:.2f}  y0 {lo[1]:.2f}')
    for n, f in dict(fish=fish, weed=weed, bubble=bubble, chest=chest).items(): m = PM('uw_'+n); f(m); items.append(m.finish(rays=16, dist=1.0)); print(f'{m.name:16s} {m.tris():5d}')
    # the grey boulders other places ask for by their old names (ri_rock_*, first made in map_ring.py): this pack loads later, so these win
    import map_nature as NA; items += [{**r, 'name': r['name'].replace('na_rock', 'ri_rock')} for r in NA.items if r['name'].startswith('na_rock')]
    PR.LOW = False; write_pack(sys.argv[1], items)
