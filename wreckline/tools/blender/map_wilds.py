"""Models for the land between the districts: hay bales and scarecrows that break, an abandoned caravan, a car that gave up, a tractor, a tent. All of it breaks.
Usage: tools/lock.sh /opt/bvenv/bin/python tools/blender/map_wilds.py public/assets/map_wilds.bin
Names: 'p_*' breakable (src/world/propdefs-wilds.ts), '<name>_k*' the pieces, '<name>_lo' = far version. Front faces -z, foot at y = 0."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import props as PR
from props import *
def glow(c, k=.7): return S(c, GLOW, .5, k, smooth=180)
def low(): return PR.LOW
HAY = S('#b98f45', MATTE, .06, smooth=40); HAY2 = S('#94702f', MATTE, .05); HAYIN = S('#e6bd62', MATTE, .04, smooth=5); TWINE = S('#e8dcc0', MATTE, .2)
SACK = S('#a07a4a', MATTE, .06); COAT = S('#3f5a86', MATTE, .1); COAT2 = S('#c23f3a', MATTE, .12); PUMP = S('#e0701e', MATTE, .35, smooth=60); EYES = glow('#ffd24a', .8); HATC = S('#2c2436', MATTE, .15)
WARML = glow('#ffcf8a', .55); CREAMP = S('#e6dcc6', MATTE, .35); MINTP = S('#6fb8a4', MATTE, .4); ROST = S('#8a4a2c', MATTE, .1); ROST2 = S('#5e3222', MATTE, .08); DARKW = S('#1c2030', GLASS, .9)

def haybale():
    """Round bale lying on its side, 1.5 m across."""
    p = Prop('haybale', .02); R, W = .75, 1.3
    if low():
        a = p.k(); a.cyl(R, W, HAY, y=R, axis='x', seg=11); a.cyl(R*.62, W+.03, HAY2, y=R, axis='x', seg=7); return p
    p.w.cyl(R, W, HAY, y=R, axis='x', seg=14)
    for s_ in (-1, 1):
        pts = [(s_*(W/2+.012), R+(.08+.055*k)*sin(k*.9), (.08+.055*k)*cos(k*.9)) for k in range(11)]; p.w.tube(pts, .018, HAY2, seg=3, caps=False)
    for x in (-.36, 0, .36): p.w.tube([(x, R+(R+.008)*cos(PI*2*i/14), (R+.008)*sin(PI*2*i/14)) for i in range(15)], .012, TWINE, seg=3, caps=False)
    for i in range(5):
        a0 = 2*PI*i/5; k = p.k(whole=False); n = 4; arc = [(sin(a0+2*PI/5*j/(n-1))*R, R+cos(a0+2*PI/5*j/(n-1))*R) for j in range(n)]; k.extrude([(0, R)]+[(z, y) for z, y in arc], W*(.98 if i % 2 else .7), HAYIN if i % 2 else HAY, axis='x')
    return p

def scarecrow():
    """Coat on a cross, pumpkin on top, lantern eyes. He was here before the road."""
    p = Prop('scarecrow', .02); post, arms, coat, head, hat = [p.k() for _ in range(5)]
    post.bar((0, 0, .05), (0, 2.1, .05), .055, WOOD2); post.box(.5, .1, .5, SACK, y=0)
    arms.bar((-1.0, 1.55, 0), (1.0, 1.62, 0), .045, WOOD2)
    for s_ in (-1, 1): arms.box(.62, .24, .26, COAT, x=s_*.52, y=1.46, taper=None); arms.box(.2, .2, .2, SACK, x=s_*.94, y=1.5); arms.bar((s_*1.0, 1.55, 0), (s_*1.18, 1.38, -.05), .02, HAY2, seg=3); arms.bar((s_*1.0, 1.55, 0), (s_*1.2, 1.6, .05), .02, HAY2, seg=3)
    coat.box(.66, .78, .36, COAT, y=.98); coat.box(.72, .3, .42, COAT, y=.74); coat.box(.68, .1, .38, COAT2, y=1.62); coat.box(.24, .26, .02, COAT2, x=.14, y=1.1, z=-.2)
    for x, h in ((-.24, .3), (-.08, .22), (.08, .32), (.24, .24)): coat.box(.09, h, .06, HAY2, x=x, y=.74-h, z=-.05)
    head.ball(.3, PUMP, 0, 1.98, 0, seg=7 if low() else 12, rings=5 if low() else 7, sy=.86); 
    for x in (-.11, .11): head.box(.1, .09, .03, EYES, x=x, y=1.99, z=-.285)
    head.box(.26, .05, .03, EYES, y=1.84, z=-.27)
    hat.cyl(.44, .04, HATC, y=2.2, seg=7 if low() else 12); hat.cyl(.24, .34, HATC, y=2.23, r2=.15, seg=7 if low() else 12); hat.cyl(.25, .06, COAT2, y=2.25, seg=7 if low() else 12, caps=False)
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
    q = [(0, 0)]*4; k = 3 if low() else 6
    for i in range(k):
        z0 = -1.7+2.7*i/k; z1 = z0+2.7/k; st = COAT2 if i % 2 else CREAMP; m.raw([(-W/2, 2.4, z0), (-W/2, 2.4, z1), (-2.75, 2.2, z1), (-2.75, 2.2, z0)], q, st); m.raw([(-2.75, 2.18, z0), (-2.75, 2.18, z1), (-W/2, 2.38, z1), (-W/2, 2.38, z0)], q, st)

def wreck(m):
    """A saloon that stopped for a picnic in another decade."""
    side = [(-2.1, .25), (2.1, .25), (2.15, .72), (1.2, .85), (.75, 1.32), (-.7, 1.34), (-1.25, .88), (-2.15, .78)]
    m.extrude(side, 1.7, ROST, axis='x', bevel=0 if low() else .06)
    for s_ in (-1, 1): m.box(.02, .34, .8, DARKW, x=s_*.862, y=.92, z=.32); m.box(.02, .34, .62, DARKW, x=s_*.862, y=.92, z=-.5); m.box(.03, .12, 3.6, ROST2, x=s_*.87, y=.42)
    m.box(1.4, .06, .9, ROST2, y=.86, z=-1.55, rx=-.5); m.box(1.5, .14, .12, STEEL, y=.42, z=-2.18); m.box(1.5, .14, .12, STEEL, y=.42, z=2.18)
    for x, z in ((-.7, -1.3), (.7, -1.3), (-.7, 1.3), (.7, 1.3)): m.cyl(.3, .22, ROST2, x=x, y=.24, z=z, axis='x', seg=8)
    if not low(): m.box(.7, .02, .9, leaf('#3a6a3a'), y=1.36, x=.2, z=.1); m.box(.3, .1, .3, HAY, y=1.36, x=-.4, z=.3); [m.box(.22, .16, .04, glow('#ffd08a', .25), x=x, y=.62, z=-2.17) for x in (-.6,)]

def tractor(m):
    red = S('#b8332c', MATTE, .4)
    m.box(.7, .62, 1.7, red, y=.85, z=-.75, bevel=0 if low() else .06); m.box(.5, .5, .1, DARKW, y=.88, z=-1.62); m.box(1.1, .16, 1.2, red, y=1.0, z=.7); m.box(.5, .12, .45, INK, y=1.2, z=.75); m.box(.5, .5, .1, INK, y=1.25, z=1.0)
    for s_ in (-1, 1): m.cyl(.82, .42, TYRE, x=s_*.9, y=.82, z=.75, axis='x', seg=8 if low() else 14); m.cyl(.42, .44, S('#d8b23a', MATTE, .4), x=s_*.9, y=.82, z=.75, axis='x', seg=6 if low() else 10); m.cyl(.42, .26, TYRE, x=s_*.62, y=.42, z=-1.25, axis='x', seg=8 if low() else 12); m.box(.36, .08, 1.0, red, x=s_*.9, y=1.68, z=.75)
    m.bar((.22, 1.45, -1.0), (.22, 2.3, -1.0), .05, INK); m.bar((0, 1.4, .1), (0, 1.75, .35), .03, INK); m.cyl(.2, .04, INK, y=1.72, z=.36, seg=8, rx=.5)
    for s_ in (-1, 1): m.box(.16, .16, .06, glow('#fff0c8', .3), x=s_*.26, y=1.3, z=-1.64)

def tent(m):
    a = S('#d86a2e', MATTE, .1); b_ = S('#e8a040', MATTE, .1); q = [(0, 0)]*4
    for s_ in (-1, 1): P = [(s_*1.3, 0, -1.6), (s_*1.3, 0, 1.6), (0, 1.55, 1.6), (0, 1.55, -1.6)]; m.raw(P[::-s_], q, a if s_ > 0 else b_); m.raw([(x*.98, y-.02, z) for x, y, z in P[::s_]], q, glow('#ff9a4a', .2))
    m.raw([(-1.28, 0, 1.58), (0, 1.53, 1.58), (1.28, 0, 1.58)], [(0, 0)]*3, a); m.raw([(1.28, 0, 1.58), (0, 1.53, 1.58), (-1.28, 0, 1.58)], [(0, 0)]*3, a)
    for z in (-1.6, 1.6): m.bar((0, 0, z), (0, 1.7, z), .03, WOOD2)
    m.box(1.9, .04, 2.9, S('#3a4a6a', MATTE, .1), y=.01)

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
    panel(p, (1.6, .06, 1.1, ROST, dict(y=.84, z=-1.5))); panel(p, (1.5, .06, 1.5, ROST, dict(y=1.33, z=0)), (.7, .03, .9, leaf('#3a6a3a'), dict(y=1.37, x=.2)))
    for s_ in (-1, 1): panel(p, (.08, .6, 1.3, ROST, dict(x=s_*.84, y=.28, z=-.1)), (.04, .34, .8, DARKW, dict(x=s_*.85, y=.92, z=.2)))
    f = panel(p, (1.6, .3, 4.0, ROST2, dict(y=.25)), (1.5, .14, .12, STEEL, dict(y=.42, z=-2.1)), (1.2, .4, .8, INK, dict(y=.5, z=-1.3))); [f.cyl(.3, .22, TYRE, x=x, y=.24, z=z, axis='x', seg=8) for x, z in ((-.7, 1.3), (.7, 1.3))]
    return p
def p_tractor():
    p = Prop('tractor', .05); tractor(p.w)
    if low(): return p
    red = S('#b8332c', MATTE, .4); panel(p, (.7, .62, 1.7, red, dict(y=.85, z=-.75)), (.5, .5, .1, DARKW, dict(y=.88, z=-1.62))); panel(p, (1.1, .16, 1.2, red, dict(y=1.0, z=.7)), (.5, .12, .45, INK, dict(y=1.2, z=.75)))
    for s_ in (-1, 1): k = p.k(whole=False); k.cyl(.82, .42, TYRE, x=s_*.9, y=.82, z=.75, axis='x', seg=10); k.cyl(.42, .44, S('#d8b23a', MATTE, .4), x=s_*.9, y=.82, z=.75, axis='x', seg=8)
    return p
def p_tent():
    p = Prop('tent', .03); tent(p.w)
    if low(): return p
    a = S('#d86a2e', MATTE, .1); b_ = S('#e8a040', MATTE, .1); panel(p, (1.6, .03, 1.7, a, dict(y=.6, z=-.8))); panel(p, (1.6, .03, 1.7, b_, dict(y=.7, z=.8))); panel(p, (1.9, .04, 2.9, S('#3a4a6a', MATTE, .1), dict(y=.05)))
    return p

def p_oldlamp():
    """Lantern on a crooked wooden post; the arm reaches forward (-z)."""
    p = Prop('oldlamp', .03); post, arm, lan = p.k(), p.k(), p.k(); n = 3 if low() else 5; WL = glow('#ffcf8a', 1.0)
    post.bar((0, -.4, .14), (0, 2.4, .05), .1, WOOD2, seg=n); post.bar((0, 2.4, .05), (0, 4.75, 0), .085, WOOD2, seg=n)
    arm.bar((0, 4.4, .1), (0, 4.78, -1.75), .06, WOOD2, seg=n); 
    if not low(): arm.bar((0, 3.55, 0), (0, 4.55, -.95), .045, WOOD2, seg=4); lan.bar((0, 4.75, -1.6), (0, 4.5, -1.6), .012, INK, seg=3)
    lan.cyl(.15, .4, WL, y=3.96, z=-1.6, seg=4 if low() else 6, r2=.21); lan.cyl(.33, .2, INK, y=4.36, z=-1.6, seg=4 if low() else 6, r2=.05); lan.cyl(.18, .06, INK, y=3.9, z=-1.6, seg=4 if low() else 6)
    return p

PROPS_ = dict(oldlamp=p_oldlamp, haybale=haybale, scarecrow=scarecrow, caravan=p_caravan, wreck=p_wreck, tractor=p_tractor, tent=p_tent)
if __name__ == '__main__':
    items = []
    for n, f in PROPS_.items():
        PR.LOW = False; it, t = f().out(); PR.LOW = True; q, lo_ = f().low(); PR.LOW = False; items += it + [q]; lo, hi = it[0]['P'].min(0), it[0]['P'].max(0); print(f'p_{n:12s} {t:5d} tris  far {lo_:4d}  size {hi[0]-lo[0]:.2f} x {hi[1]-lo[1]:.2f} x {hi[2]-lo[2]:.2f}  y0 {lo[1]:.2f}')
    PR.LOW = False; write_pack(sys.argv[1], items)
