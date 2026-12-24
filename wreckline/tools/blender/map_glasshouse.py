"""Glasshouse's own models: the breakable gate, the lit letters of the OVERKILL & SONS sign, the atrium's hanging office supplies, a subway car.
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

# ------------------------------------------------------------------ letters
# outlines of Archivo (SIL OFL 1.1), stretched to 100 x 100: (1 = outline, 0 = hole, corners x y x y ...), counter-clockwise outlines
import bmesh as _bm
from mathutils import Vector as _V
from mathutils.geometry import tessellate_polygon as _tess
OUT = {'O': [(1, '50 0 65 1 77 5 87 12 94 22 99 34 100 50 99 66 94 78 87 88 77 95 65 99 50 100 35 99 23 95 13 88 6 78 1 66 0 50 1 34 6 22 13 12 23 5 35 1'), (0, '45 18 36 22 31 28 28 38 28 62 31 72 36 78 45 82 55 82 64 78 69 72 72 62 72 38 69 28 64 22 55 18')], 'V': [(1, '68 0 100 100 71 100 51 25 50 25 30 100 0 100 32 0')], 'E': [(1, '100 0 100 19 34 19 34 42 90 42 90 60 34 60 34 81 99 81 99 100 0 100 0 0')], 'R': [(1, '30 0 30 36 51 36 68 0 100 0 79 42 86 47 91 53 94 61 94 78 92 85 86 91 79 96 69 99 0 100 0 0'), (0, '30 82 55 82 59 80 64 76 66 68 62 58 58 55 30 54')], 'K': [(1, '29 0 29 27 44 40 67 0 100 0 63 58 99 100 67 100 29 55 29 100 0 100 0 0')], 'L': [(1, '100 0 100 19 37 19 37 100 0 100 0 0')], 'S': [(1, '51 0 65 1 77 3 87 7 94 13 99 21 100 37 95 46 85 52 41 66 35 71 37 79 42 82 51 83 60 81 67 75 67 70 98 70 97 80 90 90 77 97 60 100 41 100 24 97 11 90 3 79 3 66 8 56 17 50 62 36 67 31 67 24 65 21 56 18 44 18 36 20 31 26 31 33 0 33 1 22 4 16 15 6 31 1')], 'N': [(1, '29 0 29 57 71 0 100 0 100 100 71 100 71 44 29 100 0 100 0 0')], 'AND': [(1, '42 0 56 1 66 4 74 8 80 15 83 22 84 44 100 44 100 59 62 59 61 26 57 19 49 16 38 16 29 19 25 26 25 35 29 41 36 44 49 44 49 59 37 59 31 62 27 72 28 77 32 82 37 84 45 85 54 84 60 80 62 71 84 71 83 82 79 88 73 94 65 98 55 100 31 100 21 97 13 93 7 88 4 81 2 73 4 66 7 60 19 52 11 49 5 43 1 37 0 28 1 21 5 14 11 8 19 4 29 1')], 'P': [(1, '32 0 32 34 72 35 82 38 91 43 96 50 100 58 100 77 97 85 91 91 83 96 73 99 0 100 0 0'), (0, '32 82 58 81 62 80 67 75 69 67 65 56 60 53 32 52')], 'U': [(1, '64 0 77 3 87 7 94 14 98 23 100 35 100 100 69 100 68 27 64 22 58 18 50 17 41 18 36 22 32 27 31 100 0 100 0 35 2 23 6 14 13 7 23 3 36 0')]}
OUT['I'] = [(1, '0 0 100 0 100 14 70 14 70 86 100 86 100 100 0 100 0 86 30 86 30 14 0 14')]
ASPECT = {'V': .79, 'R': .75, 'K': .77, 'L': .59, 'S': .67, 'N': .71, 'O': .79, 'E': .65, 'P': .72, 'U': .72, 'I': .22}
def face(m, loops, z, st, back=False):
    """Flat shape with holes that faces -z. loops = [[(x, y) ..] ..] as the reader sees them, x to the right."""
    pts = [p for l in loops for p in l]; b = _bm.new(); v = [b.verts.new((-x, y, z)) for x, y in pts]
    for t in _tess([[_V((x, y, 0)) for x, y in l] for l in loops]):
        a, c, d = (pts[k] for k in t); ccw = (c[0]-a[0])*(d[1]-a[1])-(c[1]-a[1])*(d[0]-a[0]) > 0; q = t if ccw != back else (t[0], t[2], t[1])
        try: b.faces.new([v[k] for k in q])
        except ValueError: pass
    m.add(b, st)
def loops_of(ch, w, h, x=0, y=0): return [[(x+(float(a)/100-.5)*w, y+float(b)/100*h) for a, b in zip(q.split()[::2], q.split()[1::2])] for _, q in OUT[ch]]
def say(m, s, x, y, z, h, st):
    W = [ASPECT[c]*h for c in s]; X = -(sum(W)+.12*h*(len(s)-1))/2+x
    for c, w in zip(s, W): face(m, loops_of(c, w, h, X+w/2, y), z, st); X += w+.12*h
def stripes(a, b, n, w=.5, axis=0, phase=0.0, slant=0.0): return lambda f: (a if (((f.calc_center_median()[axis]+slant*f.calc_center_median()[1]) / w + phase) % 1.0) < n else b)
YELLOW = paint('#d79b22', .45); INK = paint('#1a1b1c', .45); IRON = paint('#2c2f31', .5); DSTEEL = S('#7e8386', METAL, .55); PINK = paint('#c08478', .4); NAMBER = glow('#ffb347', .8); NRED = glow('#ff3b30', .8); GLASSY = S('#39464c', GLASS, 1.0)

# ------------------------------------------------------------------ the gate: two leaves between posts, hazard boards, a lit sign that lies
LIME = glow('#8dff4a', .62); BOARD = paint('#12261c', .3); LEAF = S('#83888a', METAL, .55); HAZ = stripes(YELLOW, INK, .5, .42, slant=1.0)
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
        T.at(0, 0, 0, ry=ry); say(T, 'PULL', 0, 2.6, -.095, .56, LIME); T.pop()
    return p

# ------------------------------------------------------------------ the sign: channel letters 7 m high, lit acrylic in a dark metal case
H7, W7, DP = 7.0, 4.5, .92
WIDE = {'I': .62, 'V': 1.04, 'AND': 1.05, 'K': 1.02}
FACE = glow('#ffd29a', .40); CASE = paint('#25282a', .55); TRIM = S('#8f9496', METAL, .6); BACKP = paint('#4a4d4f', .3)
def letter(ch, h=H7, w=W7):
    def f(m):
        W = w*WIDE.get(ch, 1); loops = [(o, [((float(a)/100-.5)*W, float(b)/100*h) for a, b in zip(q.split()[::2], q.split()[1::2])]) for o, q in OUT[ch]]
        P = lambda p, z: _V((-p[0], p[1], z))     # read from -z: the reader's right is -x
        L_ = [l for _, l in loops]; face(m, L_, -DP/2+.05, FACE)
        if not low(): face(m, L_, DP/2, BACKP, True)
        b = _bm.new()                              # the case, a finger wider than the face
        for _, l in loops:
            for i in range(len(l)):
                p, q = l[i-1], l[i]; b.faces.new([b.verts.new(x) for x in (P(p, DP/2), P(q, DP/2), P(q, -DP/2), P(p, -DP/2))])
        m.add(b, CASE)
        if not low():
            b = _bm.new()                          # its rim, seen from the front
            for _, l in loops:
                n = len(l); off = []
                for i in range(n):
                    a, c, d = l[i-1], l[i], l[(i+1) % n]; u = _V((c[0]-a[0], c[1]-a[1])).normalized(); w2 = _V((d[0]-c[0], d[1]-c[1])).normalized(); nn = _V((-(u.y+w2.y), u.x+w2.x)); nn = nn.normalized() if nn.length > 1e-6 else _V((-u.y, u.x)); k = .07/max(.5, nn.dot(_V((-u.y, u.x)))); off.append((c[0]+nn.x*k, c[1]+nn.y*k))
                for i in range(n): b.faces.new([b.verts.new(P(x, -DP/2)) for x in (l[i-1], l[i], off[i], off[i-1])])
            m.add(b, TRIM)
            for y in (1.2, h-1.2): m.box(W*.8, .12, .12, IRON, y=y, z=DP/2+.08)
    return f

# ------------------------------------------------------------------ what hangs in the atrium
CHERRY = paint('#a3262c', .7); STEELG = S('#c9cccf', METAL, .85)
def stapler(m):  # 7 m long, along z, mouth at -z
    m.box(1.5, .5, 7.0, INK, y=-1.35, bevel=.12); m.box(1.2, .24, 6.2, STEELG, y=-.7, z=-.2, rx=.05); m.extrude([(-3.3, .15), (-3.4, -.35), (3.0, -.75), (3.3, -.3), (3.0, .55), (.6, .85)], 1.6, CHERRY, axis='x', bevel=.14)
    m.cyl(.55, 1.8, STEELG, y=-.45, z=3.0, axis='x', seg=10); m.box(1.0, .10, 2.6, glow('#ffffff', .25), y=.52, z=.8, rx=-.05)
def clip(m):  # paper clip, 7 m tall
    r = 6 if not low() else 3; a = lambda cx, cy, R, t0, t1: [(cx+R*cos(lerp(t0, t1, i/r)), cy+R*sin(lerp(t0, t1, i/r)), 0) for i in range(r+1)]
    path = [(-.62, 1.6, 0)] + a(0, -1.9, .62, PI, 2*PI) + a(-.2, 2.2, .82, 0, PI) + a(.02, -2.5, 1.04, PI, 2*PI) + [(1.06, 2.4, 0)]; m.tube([(x, y, .12*math.sin(i)) for i, (x, y, z) in enumerate(path)], .17, S('#c4c8cb', METAL, .9), seg=8)
def mug(m):  # 4 m high, handle to the side
    m.cyl(1.75, 3.9, paint('#f3efe2', .75), y=-1.95, r2=1.95, seg=20, caps=False, bevel=0); m.cyl(1.6, .1, paint('#f3efe2', .6), y=-1.9, seg=20); m.cyl(1.72, .06, paint('#5a3018', .8), y=1.45, seg=20); m.cyl(1.99, .16, WHITE, y=1.86, seg=20, caps=False)
    m.tube([(1.8, 1.1, 0), (2.7, 1.0, 0), (3.05, .1, 0), (2.7, -.9, 0), (1.75, -1.1, 0)], .26, paint('#f3efe2', .7), seg=7)
    for ry in (0, PI): m.at(0, 0, 0, ry=ry); say(m, 'NO', 0, -.7, -1.97, 1.4, CHERRY); m.pop()
def pencil(m):  # 9 m long along x, rolls
    m.cyl(.62, 6.8, YELLOW, axis='x', seg=6, caps=False); m.cyl(.62, 1.5, paint('#e8c48c', .2), x=-4.15, axis='x', r2=.08, seg=6); m.cyl(.16, .5, INK, x=-4.9, axis='x', r2=.02, seg=6); m.cyl(.66, .6, STEELG, x=3.7, axis='x', seg=10); m.cyl(.6, .8, PINK, x=4.35, axis='x', seg=10, bevel=.1)

# ------------------------------------------------------------------ subway car, 16 m along z, floor at y = 1
def subway(m):
    body = S('#a9adb0', METAL, .7); m.box(2.9, 2.5, 16, body, y=.95, bevel=.22); m.box(2.96, .34, 15.6, paint('#7d2a2c', .6), y=1.32); m.box(2.3, .3, 14.6, IRON, y=3.42)
    for s in (-1, 1):
        for k in range(5): m.box(.06, .86, 1.75, glow('#ffe2b0', .3), x=s*1.45, y=1.95, z=-6.2+k*3.1)
        for z in (-4.65, 1.55, 4.65): m.box(.08, 1.95, 1.1, DSTEEL, x=s*1.44, y=1.02, z=z); m.box(.09, .7, .7, glow('#ffe2b0', .26), x=s*1.45, y=2.0, z=z)
    for s in (-1, 1): m.box(2.0, .95, .08, GLASSY, y=1.95, z=s*7.98); m.box(1.5, .3, .1, NAMBER, y=3.0, z=s*7.99); [m.box(.3, .18, .1, WARM if s < 0 else NRED, x=x, y=1.3, z=s*8.0) for x in (-1, 1)]
    for z in (-5.4, 5.4):
        m.box(2.2, .5, 2.8, IRON, y=.35, z=z)
        if not low(): [m.cyl(.42, .16, DSTEEL, x=sx*.95, y=.42, z=z+dz, axis='x', seg=10) for sx in (-1, 1) for dz in (-.85, .85)]

MODELS = {**{'let_'+k.lower(): letter(k) for k in OUT if k not in 'PU'}, 'subway': subway}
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
