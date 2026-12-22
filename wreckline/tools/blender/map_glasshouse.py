"""Glasshouse's own models: the breakable gate, the letters of the OVERKILL & SONS sign, the atrium's hanging office supplies, a subway car.
Usage: /opt/bvenv/bin/python tools/blender/map_glasshouse.py public/assets/map_glasshouse.bin [names...]

gh_* are static models and set-piece parts, p_gate is a breakable prop (src/world/propdefs-glasshouse.ts). `_lo` = far version.
Letters stand on y = 0, centred on x and z, and read from -z. Hanging things have their origin in the middle."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import props as P
from props import *

def low(): return P.LOW
def hilo(name, fn, rays=24, dist=1.6, ground=True, strength=.85, lo=True):
    out = []; P.LOW = False; m = PM(name); fn(m); out.append((m.finish(rays=rays, dist=dist, ground=ground, strength=strength), m.tris()))
    if lo: P.LOW = True; q = PM(name+'_lo'); fn(q); out.append((q.finish(rays=10, dist=dist, ground=ground, strength=strength), q.tris())); P.LOW = False
    return out

# ------------------------------------------------------------------ the gate: two leaves between posts, hazard boards, a lit sign that lies
LIME = glow('#8dff4a', .62); BOARD = paint('#12261c', .3); LEAF = S('#7f8698', METAL, .55); HAZ = stripes(YELLOW, INK, .5, .42, slant=1.0)
def gate():
    p = Prop('gate', .09, seed=6); L, R, T, A, B = p.k(), p.k(), p.k(warp=.03), p.k(warp=.03), p.k(warp=.03); W, H = 4.4, 2.35
    for m, s in ((L, 1), (R, -1)):
        x0, x1 = s*.05, s*(W/2-.12); c = (x0+x1)/2; w = abs(x1-x0)
        for y in (.22, 1.18, H): m.box(w, .08, .08, LEAF, x=c, y=y)
        for x in (x0, x1): m.box(.08, H-.14, .08, LEAF, x=x, y=.22)
        for j in range(5): m.box(.035, H-.2, .035, LEAF, x=lerp(x0, x1, (j+1)/6), y=.24)
        m.box(w-.1, .46, .05, YELLOW, x=c, y=.62, z=-.05, cuts=(9, 1, 1), colfn=HAZ); m.box(w-.1, .46, .05, YELLOW, x=c, y=.62, z=.05, cuts=(9, 1, 1), colfn=HAZ)
        for z in (-.08, .08): m.box(w-.3, .06, .02, YSTRIP, x=c, y=1.12, z=z)
    for m, s in ((A, 1), (B, -1)):
        x = s*W/2; m.box(.22, 3.3, .22, YELLOW, x=x, cuts=(1, 8, 1), colfn=stripes(YELLOW, INK, .5, .82, axis=1)); m.box(.5, .12, .5, IRON, x=x); m.box(.16, .22, .16, NAMBER, x=x, y=3.3)
    T.box(W+.1, .16, .16, IRON, y=3.12); T.box(2.7, .92, .16, BOARD, y=2.42, bevel=.03)
    for ry in (0, PI):
        T.at(0, 0, 0, ry=ry); letters(T, 'PULL', 0, 2.58, -.10, .6, LIME, .2); T.pop()
        if not low(): T.neon([(-1.28, 2.48, -.1 if ry == 0 else .1), (1.28, 2.48, -.1 if ry == 0 else .1), (1.28, 3.28, -.1 if ry == 0 else .1), (-1.28, 3.28, -.1 if ry == 0 else .1)], LIME, close=True)
    return p

# ------------------------------------------------------------------ the sign: tin letters 7 m high with a row of bulbs in every stroke
H7, W7, TH, DP = 7.0, 4.5, 1.15, .95
STROKES = {
    'O': [(0,0,0,1), (1,0,1,1), (0,1,1,1), (0,0,1,0)], 'V': [(0,1,.5,0), (1,1,.5,0)], 'E': [(0,0,0,1), (0,1,1,1), (0,.5,.82,.5), (0,0,1,0)], 'R': [(0,0,0,1), (0,1,1,1), (1,.5,1,1), (0,.5,1,.5), (.35,.5,1,0)],
    'K': [(0,0,0,1), (.05,.42,1,1), (.32,.6,1,0)], 'I': [(.5,0,.5,1), (.15,0,.85,0), (.15,1,.85,1)], 'L': [(0,0,0,1), (0,0,1,0)], 'S': [(0,1,1,1), (0,.5,0,1), (0,.5,1,.5), (1,0,1,.5), (0,0,1,0)], 'N': [(0,0,0,1), (1,0,1,1), (0,1,1,0)],
    'AND': [(1,0,.18,.78), (.18,.78,.45,1), (.45,1,.72,.78), (.72,.78,0,.28), (0,.28,.35,0), (.35,0,.98,.45)]}
FACE = glow('#ff6a26', .34); SIDE = paint('#9c2a1c', .4); BULB = glow('#ffe0a0', 1.0)
def letter(ch, h=H7, w=W7):
    def f(m):
        a = w-TH; b = h-TH
        for i, (x0, y0, x1, y1) in enumerate(STROKES[ch]):
            p, q = (-(x0-.5)*a, TH/2+y0*b), (-(x1-.5)*a, TH/2+y1*b); L = math.hypot(q[0]-p[0], q[1]-p[1]); ang = math.atan2(q[1]-p[1], q[0]-p[0]); z = .004*i
            m.at((p[0]+q[0])/2, (p[1]+q[1])/2, 0, rz=ang); m.box(L+TH, TH, DP-z*2, SIDE, y=-TH/2, bevel=.05); m.box(L+TH-.24, TH-.24, .06, FACE, y=-TH/2+.12, z=-DP/2-z)
            n = max(2, round(L/.78)); m.box(L, .10, .03, glow('#ffc46a', .85), y=-.05, z=-DP/2-.045-z)
            if not low():
                for k in range(n+1): m.ball(.105, BULB, x=lerp(-L/2, L/2, k/n), y=0, z=-DP/2-.07-z, seg=6, rings=3)
                for s in (-1, 1): m.box(L*.9, .07, .07, IRON, y=s*.3, z=DP/2+.06)
            m.pop()
    return f

# ------------------------------------------------------------------ what hangs in the atrium
CHERRY = paint('#d8283a', .7); STEELG = S('#d5d9ea', METAL, .85)
def stapler(m):  # 7 m long, along z, mouth at -z
    m.box(1.5, .5, 7.0, INK, y=-1.35, bevel=.12); m.box(1.2, .24, 6.2, STEELG, y=-.7, z=-.2, rx=.05); m.extrude([(-3.3, .15), (-3.4, -.35), (3.0, -.75), (3.3, -.3), (3.0, .55), (.6, .85)], 1.6, CHERRY, axis='x', bevel=.14)
    m.cyl(.55, 1.8, STEELG, y=-.45, z=3.0, axis='x', seg=10); m.box(1.0, .10, 2.6, glow('#ffffff', .25), y=.52, z=.8, rx=-.05)
def clip(m):  # paper clip, 7 m tall
    r = 6 if not low() else 3; a = lambda cx, cy, R, t0, t1: [(cx+R*cos(lerp(t0, t1, i/r)), cy+R*sin(lerp(t0, t1, i/r)), 0) for i in range(r+1)]
    path = [(-.62, 1.6, 0)] + a(0, -1.9, .62, PI, 2*PI) + a(-.2, 2.2, .82, 0, PI) + a(.02, -2.5, 1.04, PI, 2*PI) + [(1.06, 2.4, 0)]; m.tube([(x, y, .12*math.sin(i)) for i, (x, y, z) in enumerate(path)], .17, S('#5fd4ff', METAL, .9), seg=6)
def mug(m):  # 4 m high, handle to the side
    m.cyl(1.75, 3.9, paint('#f3efe2', .75), y=-1.95, r2=1.95, seg=20, caps=False, bevel=0); m.cyl(1.6, .1, paint('#f3efe2', .6), y=-1.9, seg=20); m.cyl(1.72, .06, paint('#5a3018', .8), y=1.45, seg=20); m.cyl(1.99, .16, WHITE, y=1.86, seg=20, caps=False)
    m.tube([(1.8, 1.1, 0), (2.7, 1.0, 0), (3.05, .1, 0), (2.7, -.9, 0), (1.75, -1.1, 0)], .26, paint('#f3efe2', .7), seg=7)
    for ry in (0, PI): m.at(0, 0, 0, ry=ry); letters(m, 'MONDAY' if 0 else 'NO', 0, -.7, -1.95, 1.5, CHERRY, .22); m.pop()
def pencil(m):  # 9 m long along x, rolls
    m.cyl(.62, 6.8, YELLOW, axis='x', seg=6, caps=False); m.cyl(.62, 1.5, paint('#e8c48c', .2), x=-4.15, axis='x', r2=.08, seg=6); m.cyl(.16, .5, INK, x=-4.9, axis='x', r2=.02, seg=6); m.cyl(.66, .6, STEELG, x=3.7, axis='x', seg=10); m.cyl(.6, .8, PINK, x=4.35, axis='x', seg=10, bevel=.1)

# ------------------------------------------------------------------ subway car, 16 m along z, floor at y = 1
def subway(m):
    body = S('#b9bfd2', METAL, .7); m.box(2.9, 2.5, 16, body, y=.95, bevel=.22); m.box(2.96, .34, 15.6, paint('#c43a5c', .6), y=1.32); m.box(2.3, .3, 14.6, IRON, y=3.42)
    for s in (-1, 1):
        for k in range(5): m.box(.06, .86, 1.75, glow('#ffe2b0', .3), x=s*1.45, y=1.95, z=-6.2+k*3.1)
        for z in (-4.65, 1.55, 4.65): m.box(.08, 1.95, 1.1, DSTEEL, x=s*1.44, y=1.02, z=z); m.box(.09, .7, .7, glow('#ffe2b0', .26), x=s*1.45, y=2.0, z=z)
    for s in (-1, 1): m.box(2.0, .95, .08, GLASS_, y=1.95, z=s*7.98); m.box(1.5, .3, .1, NAMBER, y=3.0, z=s*7.99); [m.box(.3, .18, .1, WARM if s < 0 else NRED, x=x, y=1.3, z=s*8.0) for x in (-1, 1)]
    for z in (-5.4, 5.4):
        m.box(2.2, .5, 2.8, IRON, y=.35, z=z)
        if not low(): [m.cyl(.42, .16, DSTEEL, x=sx*.95, y=.42, z=z+dz, axis='x', seg=10) for sx in (-1, 1) for dz in (-.85, .85)]

MODELS = {**{'let_'+k.lower(): letter(k) for k in STROKES}, 'subway': subway}
HANG = dict(stapler=stapler, clip=clip, mug=mug, pencil=pencil)
if __name__ == '__main__':
    out = sys.argv[1]; names = sys.argv[2:]; items = []
    for group, ground in ((MODELS, True), (HANG, False)):
        for n, f in group.items():
            if names and n not in names: continue
            for it, t in hilo('gh_'+n, f, ground=ground): items.append(it); print(f"{it['name']:22s} {t:5d} tris  {it['P'].min(0).round(1)} {it['P'].max(0).round(1)}")
    if not names or 'gate' in names:
        P.LOW = False; it, t = gate().out(); P.LOW = True; q, l = gate().low(); P.LOW = False; items += it+[q]; print(f"p_gate {t:5d} tris  far {l}  pieces {[len(i['I'])//3 for i in it[1:]]}  {it[0]['P'].min(0).round(2)} {it[0]['P'].max(0).round(2)}")
    write_pack(out, items)
