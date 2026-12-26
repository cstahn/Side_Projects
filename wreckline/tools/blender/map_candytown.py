"""Street life of Candy Coast's old town: things that stand in front of the cafes and shops, all of them breakable.
Usage: /opt/bvenv/bin/python tools/blender/map_candytown.py public/assets/map_candytown.bin [names...]
Names: 'p_*' (src/world/propdefs-candy.ts). Fronts look along -z. A pack of its own beside map_candy.bin; the game loads every map_*.bin.

  cafe_set     bistro table, three chairs and a big parasol in washed canvas: one prop, falls to bits that fly
  scooter      step-through city scooter, no make: painted steel, tan seat, on its stand
  parked_car   two-door town car of the smallest sort, painted roof and all, black glass
  palm_bed     round stone bed one can sit on, filled with agaves and grasses (a palm of its own may stand in the middle)
  flower_tub   terracotta pot with a flowering shrub
  gelato_cart  hand cart with six tubs under a striped roof
  surf_rack    four boards leaning in a wooden stand"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import props as PR
from props import *
def low(): return PR.LOW
F, T = 'foliage', 'leafAtlas'
TINT = S('#ffffff', PAINT, .06, smooth=5); TINTS = S('#ffffff', PAINT, .82, smooth=50); LACK = S('#ffffff', PAINT, .92, smooth=50)
BLACK = S('#191b1c', MATTE, .45, smooth=50); RUBB = S('#1b1c1d', MATTE, .25, smooth=75); CHR = S('#c6c9cb', METAL, .8, smooth=60); ALU = S('#9da1a3', METAL, .55, smooth=60); GLS = S('#20282c', GLASS, 1, smooth=50); TAN = S('#8a5a38', MATTE, .4, smooth=50); CREAMC = cast('#e2d9c4', m=3.4, c2='#cfc4aa', g=.03); CREAMC.smooth = 5

def chair(m, x, z, ry, seat):
    """Folding bistro chair: thin black iron, painted slats."""
    fr = S('#26292a', MATTE, .55); m.at(x, 0, z, ry=ry)
    if low(): m.box(.42, .05, .40, seat, y=.44); m.box(.42, .28, .04, seat, y=.62, z=.22, rx=.16); m.box(.40, .44, .03, fr, z=.02, skip=('+y', '-y', '+x', '-x')); m.pop(); return
    for i in range(4): m.box(.42, .018, .082, seat, y=.45, z=-.15+i*.1, skip=('-y',))
    for sx in (-1, 1): m.tube([(sx*.19, 0, -.22), (sx*.19, .45, .10), (sx*.18, .90, .30)], .013, fr, seg=3); m.tube([(sx*.20, 0, .24), (sx*.20, .45, -.17)], .013, fr, seg=3)
    for y, z in ((.66, .205), (.80, .262)): m.box(.40, .085, .018, seat, y=y, z=z, rx=.36)
    m.pop()

def cafe_set():
    p = Prop('cafe_set', .02); a, b, c, d, e = [p.k() for _ in range(5)]; n = 8; wd = S('#8b6a48', MATTE, .3, smooth=50); inn = cast('#9f957f', m=3.4, g=0); inn.smooth = 5; seat = S('#5b7680', MATTE, .4, smooth=30)
    a.cyl(.30, .07, S('#6f7274', METAL, .4, smooth=50), seg=12, bevel=.012); a.cyl(.40, .026, S('#d3cdbf', MATTE, .6, smooth=50), y=.725, seg=16, bevel=.008); a.cyl(.41, .03, S('#8f9496', METAL, .6, smooth=50), y=.70, seg=16, caps=False)
    if not low(): a.cyl(.042, .09, S('#ece7dc', MATTE, .6, smooth=50), x=.20, y=.751, z=-.10, r2=.05, seg=7); a.cyl(.085, .015, S('#ece7dc', MATTE, .6, smooth=50), x=-.18, y=.751, z=.12, seg=8); a.cyl(.03, .16, S('#7a3126', GLASS, .9, smooth=50), x=-.02, y=.751, z=.20, r2=.022, seg=6)
    b.cyl(.026, 2.52, wd, y=.05, seg=7); R, y0, y1, yv = 1.45, 2.20, 2.66, 2.02
    for i in range(n):
        t0, t1 = 2*PI*i/n+PI/8, 2*PI*(i+1)/n+PI/8; st = TINT if i % 2 == 0 else CREAMC; m = c if i < n//2 else b; P = lambda t, r_, y: (cos(t)*r_, y, sin(t)*r_)
        A, B, H = P(t0, R, y0), P(t1, R, y0), (0, y1, 0); MA, MB = P(t0, R*.5, lerp(y1, y0, .5)-.03), P(t1, R*.5, lerp(y1, y0, .5)-.03); m.raw([A, MA, MB, B], None, st); m.raw([MA, H, MB], None, st)
        tm = (t0+t1)/2; Rm = R*cos(PI/n); E = P(tm, Rm*1.01, yv-.02)          # the valance hangs in a shallow bow
        m.raw([P(t0, R*1.004, yv+.05), A, B, E], None, st); m.raw([E, B, P(t1, R*1.004, yv+.05)], None, st); m.raw([B, MB, MA, A], None, inn); m.raw([MB, H, MA], None, inn)
        if not low(): m.raw([P(t1, R, yv+.05), B, A, P(t0, R, yv+.05)], None, inn); m.bar(P(t0, .03, y1-.05), P(t0, R*.97, y0-.01), .009, wd, seg=3)
    b.ball(.04, wd, y=2.69, seg=7, rings=4)
    for i, (m, an) in enumerate(((c, .5), (d, 2.5), (e, 4.5))): chair(m, sin(an)*.72, cos(an)*.72, an+[.12, -.2, .3][i], seat)
    return p

def wheel(m, x, z, r, w, hub, seg=12, y=None, sides=(-1, 1)):
    """Tyre with rounded shoulders and a dished rim, axle along x."""
    y = r if y is None else y; q = max(8, seg//2) if low() else seg
    prof = [(r*.62, -w/2), (r, -w*.40), (r, w*.40), (r*.62, w/2)]; prof = prof if len(sides) > 1 else prof[1:] if sides[0] > 0 else prof[:3]        # nobody sees the inner side of a car's wheel
    m.lathe(prof, q, RUBB, x=x, y=y, z=z, axis='x') if not low() else m.cyl(r, w, RUBB, x=x, y=y, z=z, axis='x', seg=q*2)
    if low(): return
    for s_ in sides: m.lathe([(r*.66, s_*w*.5), (r*.58, s_*w*.40), (0, s_*w*.52)][::-1 if s_ < 0 else 1], q, hub, x=x, y=y, z=z, axis='x')

def scooter():
    """Step-through: a round rear body over the wheel, flat floor, a tall curved shield, lamp and mirrors on the bars."""
    p = Prop('scooter', .03); a, b, c = [p.k() for _ in range(3)]
    def rows(Z): # rear body: x half width, y foot, y top at z
        return [[(sx*w*q, lerp(y0, y1, t), z) for sx, q, t in ((1, .72, 0), (1, 1, .28), (1, .95, .68), (1, .55, .97), (-1, .55, .97), (-1, .95, .68), (-1, 1, .28), (-1, .72, 0))] for z, w, y0, y1 in Z]
    a.add(bm_loft(rows([(.02, .11, .36, .60), (.16, .175, .33, .70), (.42, .20, .34, .72), (.66, .17, .42, .70), (.84, .08, .52, .66)])), TINTS)
    a.box(.30, .07, .56, BLACK, y=.24, z=-.24, bevel=.02); a.box(.36, .09, .50, TINTS, y=.20, z=-.22, bevel=.03) if not low() else None
    # shield: a bent plate from the floor to the bars
    sh = [(.17, .27, -.47), (.21, .48, -.55), (.20, .74, -.60), (.13, .96, -.60)]
    for (w0, y0, z0), (w1, y1, z1) in zip(sh, sh[1:]):
        for sx in (-1, 1):
            q = [(sx*w0, y0, z0+.07), (sx*w1, y1, z1+.07), (0, y1, z1-.03), (0, y0, z0-.03)]; b.raw(q if sx > 0 else q[::-1], None, TINTS); b.raw(q[::-1] if sx > 0 else q, None, S('#d9d2c2', MATTE, .4, smooth=50))
    b.tube([(0, .32, -.62), (0, 1.02, -.52)], .035, BLACK, seg=6); b.box(.10, .13, .10, TINTS, y=.95, z=-.55, bevel=.02); b.cyl(.075, .07, CHR, y=1.0, z=-.63, axis='z', seg=12); b.disc(.062, S('#eef0ea', GLASS, 1), 0, 1.0, -.668, seg=12)
    b.tube([(-.32, 1.04, -.42), (-.16, 1.05, -.53), (.16, 1.05, -.53), (.32, 1.04, -.42)], .016, CHR, seg=5)
    for sx in (-1, 1):
        b.cyl(.021, .11, BLACK, x=sx*.30, y=1.04, z=-.435, axis='x', seg=6); low() or b.tube([(sx*.22, 1.05, -.50), (sx*.27, 1.24, -.46)], .007, CHR, seg=3, caps=False); b.cyl(.05, .015, CHR, x=sx*.27, y=1.27, z=-.45, axis='z', seg=8); b.disc(.028, S('#d9862a', GLASS, .8), sx*.165, .70, -.585, seg=6)
    b.tube([(.0, .60, -.66), (.055, .24, -.76)], .022, CHR, seg=5); b.add(bm_loft([[(sx*.055, y, z) for sx, y, z in ((1, y0, z0), (1, y0+.03, z0), (-1, y0+.03, z0), (-1, y0, z0))] for y0, z0 in ((.36, -1.0), (.47, -.88), (.49, -.72), (.40, -.54))]), TINTS)
    wheel(b, 0, -.76, .225, .10, ALU, 12); wheel(a, 0, .50, .225, .11, ALU, 12)
    c.add(bm_loft([[(sx*w, y+dy, z) for sx, dy in ((1, 0), (.9, .10), (-.9, .10), (-1, 0))] for z, w, y in ((.0, .11, .64), (.12, .15, .665), (.40, .155, .69), (.68, .12, .67))]), TAN); c.tube([(-.10, .68, .66), (-.11, .76, .90), (.11, .76, .90), (.10, .68, .66)], .011, CHR, seg=4)
    a.box(.12, .05, .02, S('#8e1a16', GLASS, .8), y=.60, z=.83, bevel=0); a.box(.15, .11, .012, S('#e4e0d2', MATTE, .4), y=.40, z=.80, rx=-.2); a.cyl(.036, .30, ALU, x=.13, y=.26, z=.52, axis='z', seg=8)
    for sx in (-1, 1): a.bar((sx*.06, .26, .12), (sx*.13, .0, .20), .012, ALU)
    return p

def parked_car():
    """Two doors, 3.3 m: soft square body, black glass, black sills, steel wheels with a painted middle."""
    p = Prop('parked_car', .05); body, roof, a, b, c = [p.k() for _ in range(5)]; W = .755; L = 1.62; LO = low(); clad = S('#26292a', MATTE, .3, smooth=50)
    # lower body: half outline from the sill to the middle of the bonnet, per station
    ST = [(-1.60, .56, .34, .56, .62), (-1.52, .67, .26, .72, .78), (-1.30, .735, .20, .84, .89), (-.86, .755, .20, .91, .955), (.0, .76, .20, .93, .94), (.80, .755, .20, .94, .95), (1.36, .74, .22, .94, .95), (1.54, .69, .28, .90, .92), (1.60, .62, .36, .78, .80)]
    def sec(z, w, y0, ys, yc): return [(q*w, y, z) for q, y in ((-.92, y0), (-1, y0+.10), (-1.0, lerp(y0, ys, .66)), (-.95, ys), (-.80, lerp(ys, yc, .75)), (0, yc), (.80, lerp(ys, yc, .75)), (.95, ys), (1.0, lerp(y0, ys, .66)), (1, y0+.10), (.92, y0))]
    body.add(bm_loft([sec(*s) for s in (ST if not LO else ST[::2])]), LACK, lambda f: clad if f.calc_center_median().y < .33 and abs(f.normal.y) < .8 else None)
    # cabin: glass with black pillars, the roof a shallow lid
    G0 = [(-.94, .655, .925), (.10, .70, .935), (1.44, .655, .94)]; G1 = [(-.36, .555, 1.47), (.10, .575, 1.50), (1.28, .545, 1.45)]
    lo_ = [(-q[1], q[2], q[0]) for q in G0]+[(q[1], q[2], q[0]) for q in reversed(G0)]; hi_ = [(-q[1], q[2], q[0]) for q in G1]+[(q[1], q[2], q[0]) for q in reversed(G1)]; n = 6
    for i in range(n):
        j = (i+1) % n; q = [lo_[i], lo_[j], hi_[j], hi_[i]]; roof.raw(q[::-1], None, GLS)
        if LO: continue
        d = [Vector(v) for v in q]; o = (d[1]-d[0]).cross(d[3]-d[0]).normalized()*-.008; w = .055 if i not in (2, 5) else .05
        def strip(A, B, C, D): roof.raw([tuple(v+o) for v in (D, C, B, A)], None, BLACK)
        e = lambda s0, s1: s0.lerp(s1, w/max((s1-s0).length, .1)); strip(d[0], e(d[0], d[1]), e(d[3], d[2]), d[3]); strip(e(d[1], d[0]), d[1], d[2], e(d[2], d[3]))
    lid = S('#ffffff', PAINT, .9, smooth=70) if not LO else S('#ffffff', PAINT, .9, smooth=20); rf = lambda dy, k: [(x*k, y+dy, lerp(.46, z, k)) for x, y, z in hi_]; r0, r1, r2 = rf(-.015, 1.02), rf(.03, 1.0), rf(.065, .80)
    for u, v in ((r0, r1), (r1, r2)):
        for i in range(n): j = (i+1) % n; roof.raw([u[i], u[j], v[j], v[i]][::-1], None, lid)
    roof.raw(r2[::-1], None, lid)
    # arches, wheels
    for sx in (-1, 1):
        for z, m in ((-1.04, a), (1.06, b)):
            LO or m.cyl(.36, .02, clad, x=sx*.754, y=.33, z=z, axis='x', seg=16); wheel(m, sx*.69, z, .30, .18, S('#c9cbca', MATTE, .6, smooth=50), 14, sides=(sx,))
        if LO: continue
        c.box(.02, .012, .13, BLACK, x=sx*.762, y=.78, z=.36); a.box(.11, .10, .13, BLACK, x=sx*.78, y=.97, z=-.62, bevel=.03)
        body.bar((sx*.764, .24, -.60), (sx*.745, .90, -.60), .006, BLACK, seg=3); body.bar((sx*.764, .24, .50), (sx*.745, .92, .50), .006, BLACK, seg=3)
    LENS = S('#e6e9e6', MATTE, .95, smooth=50)
    for sx in (-1, 1): a.box(.25, .085, .05, BLACK, x=sx*.44, y=.60, z=-1.595, bevel=.02); a.box(.19, .04, .02, LENS, x=sx*.44, y=.622, z=-1.622); b.box(.09, .24, .04, S('#8e1a16', MATTE, .9), x=sx*.53, y=.60, z=1.595, bevel=.0)
    a.box(1.14, .19, .10, clad, y=.27, z=-1.585, bevel=.03); b.box(1.14, .20, .10, clad, y=.29, z=1.585, bevel=.03); LO or a.box(.40, .09, .012, S('#e4e0d2', MATTE, .4), y=.33, z=-1.642); LO or b.box(.40, .09, .012, S('#e4e0d2', MATTE, .4), y=.36, z=1.642); LO or a.box(.60, .035, .02, BLACK, y=.625, z=-1.602)
    return p

def palm_bed():
    """Two courses of pale stone, worn round on top where people sit; agaves, grass, something in flower."""
    p = Prop('palm_bed', .0); n = 14; st = cast('#b9ae9b', m=2.2, c2='#7d7362', g=.12); cap = cast('#cbc1ae', m=2.2, c2='#8f8573', g=.18); K = [p.k() for _ in range(4)]; q = 8 if low() else n
    for i in range(q):
        m = K[i*4//q]; t0, t1 = 2*PI*i/q, 2*PI*(i+1)/q; P = lambda t, r, y: (cos(t)*r, y, sin(t)*r)
        for (r0, y0, r1, y1, s_) in ((1.26, 0, 1.24, .36, st), (1.24, .36, 1.34, .38, cap), (1.34, .38, 1.35, .46, cap), (1.35, .46, 1.31, .50, cap), (1.31, .50, .98, .50, cap), (.98, .50, .96, .40, cap)): m.raw([P(t0, r0, y0), P(t0, r1, y1), P(t1, r1, y1), P(t1, r0, y0)], None, s_)
    soil = tiled('#43332a', 'gravel', 1.2, '#2a2018'); p.w.raw([(cos(2*PI*i/q)*.97, .42, sin(2*PI*i/q)*.97) for i in range(q)][::-1], None, soil); g = lambda n_: RC(F, n_)
    for i, (r_, w, h, rad) in enumerate((('agave', .95, .85, .55), ('bush', 1.15, .66, .62), ('grass_tuft', .7, .72, .6), ('agave', .75, .7, .62), ('bush', 1.0, .6, .58), ('grass_tuft', .62, .66, .62))):
        t = i*PI/3+.3; m = K[i*4//6]
        for j in range(1 if low() else 2): m.card(w, h, LEAVES, cos(t)*rad, .40, sin(t)*rad, ry=t+j*1.45, uv=g(r_))
    return p

def flower_tub():
    p = Prop('flower_tub', .02); a = p.k(); b = p.k(); cl = cast('#a8623f', m=1.2, c2='#7a4630', g=.1); cl.smooth = 45; s_ = 8 if low() else 14
    a.lathe([(.20, 0), (.25, .10), (.315, .40), (.35, .42), (.35, .50), (.315, .51), (.30, .44)], s_, cl); a.cyl(.30, .02, tiled('#43332a', 'gravel', 1.2, '#2a2018'), y=.44, seg=s_)
    canopy(b, 1.0, .82, 0, .84, 0, 4, 'bush', 2 if low() else 3)
    if not low(): b.card(.6, .6, TWIGS, .05, .46, -.05, ry=.7, uv=RC(T, 'branch_flower')); b.card(.6, .6, TWIGS, -.05, .5, .05, ry=2.2, uv=RC(T, 'branch_flower'))
    return p

def gelato_cart():
    p = Prop('gelato_cart', .03); a, b, c = [p.k() for _ in range(3)]; wd = wood('#9a7650'); cr = S('#ddd5c2', MATTE, .45, smooth=40)
    a.box(1.5, .62, .78, TINTS, y=.34, bevel=.03); a.box(1.56, .05, .84, cr, y=.96, bevel=.012); a.box(1.2, .34, .02, cr, y=.48, z=-.40) if not low() else None
    for i in range(6): x = -.55+(i % 3)*.55; z = -.17+(i//3)*.36; low() or a.cyl(.15, .05, CHR, x=x, y=1.0, z=z, seg=12); a.ball(.14, S(['#e6d2b0', '#7d3f36', '#a7b48a', '#d9b15c', '#c98f86', '#5a4032'][i], MATTE, .3, smooth=70), x, 1.05, z, seg=9, rings=5, sy=.55)
    for sx in (-1, 1):
        for sz in (-1, 1): b.tube([(sx*.70, .98, sz*.36), (sx*.70, 1.94, sz*.36)], .018, CHR, seg=5)
    N = 6 if low() else 10
    for i in range(N):
        x0, x1 = -.92+1.84*i/N, -.92+1.84*(i+1)/N; st = TINT if i % 2 else CREAMC; inn = cast('#a89c84', m=3.4, g=0)
        for s_ in (-1, 1): z0 = s_*.62; q = [(x0, 1.92, z0), (x1, 1.92, z0), (x1, 2.16, 0), (x0, 2.16, 0)]; b.raw(q[::-1] if s_ < 0 else q, None, st); b.raw(q if s_ < 0 else q[::-1], None, inn); v = [(x0, 1.76, z0), (x1, 1.76, z0), (x1, 1.92, z0), (x0, 1.92, z0)]; b.raw(v[::-1] if s_ < 0 else v, None, st)
    for sx in (-1, 1): c.lathe([(.335, -.02), (.36, -.02), (.36, .02), (.335, .02)], 10 if low() else 18, BLACK, x=sx*.81, y=.36, z=.08, axis='x'); [low() or c.bar((sx*.81, .36+.34*sin(t), .08+.34*cos(t)), (sx*.81, .36-.34*sin(t), .08-.34*cos(t)), .009, CHR, seg=3) for t in (0, PI/4, PI/2, 3*PI/4)]; c.cyl(.05, .06, CHR, x=sx*.81, y=.36, z=.08, axis='x', seg=8)
    c.tube([(-.5, .8, .42), (-.5, .92, .72), (.5, .92, .72), (.5, .8, .42)], .02, wd, seg=5); c.box(.07, .34, .07, BLACK, y=0, z=-.3); return p

def surf_rack():
    p = Prop('surf_rack', .02); a = p.k(); K = [p.k() for _ in range(4)]; wd = wood('#8d6f4e'); a.box(2.2, .09, .10, wd, y=.02, z=-.22); a.box(2.2, .09, .10, wd, y=.02, z=.22); a.box(2.2, .09, .07, wd, y=1.12, z=.26)
    for sx in (-1, 1): a.box(.08, 1.2, .08, wd, x=sx*1.06, z=.24); a.box(.09, .08, .6, wd, x=sx*1.06, y=.0)
    cols = [('#ffffff', '#e4ddcb', PAINT), ('#e2dac6', '#b5533f', MATTE), ('#6f8f98', '#e4ddcb', MATTE), ('#d2a24a', '#33505c', MATTE)]
    for i, (m, (c1, c2, kd)) in enumerate(zip(K, cols)):
        H = [2.35, 2.05, 2.5, 1.95][i]; w = .27; n = 6 if low() else 12; q = [(0, 0), (.62, .05), (.93, .3), (1, .5), (.9, .72), (.55, .92), (0, 1)]; pts = [(x*w, y*H) for x, y in q]+[(-x*w, y*H) for x, y in q[-2:0:-1]]; m.at(-.78+i*.52, .06, -.06, rx=.12, ry=0)
        s1 = S(c1, kd, .8, smooth=50); s2 = S(c2, MATTE, .8, smooth=50); m.sign(pts, -.035, s1); m.raw([(x, y, .035) for x, y in pts][::1 if sum(a_[0]*b_[1]-b_[0]*a_[1] for a_, b_ in zip(pts, pts[1:]+pts[:1])) > 0 else -1], None, s1)
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]+pts[:1]): m.raw([(x0, y0, -.035), (x0, y0, .035), (x1, y1, .035), (x1, y1, -.035)], None, s1)
        m.sign([(-.05, H*.06), (.05, H*.06), (.05, H*.93), (-.05, H*.93)], -.037, s2); m.sign([(-w*.97, H*.40), (w*.97, H*.40), (w, H*.47), (-w, H*.47)], -.038, s2); m.pop()
    return p

ALL = dict(cafe_set=cafe_set, scooter=scooter, parked_car=parked_car, palm_bed=palm_bed, flower_tub=flower_tub, gelato_cart=gelato_cart, surf_rack=surf_rack)
if __name__ == '__main__':
    out = sys.argv[1]; names = sys.argv[2:]; items = []
    for n, f in ALL.items():
        if names and n not in names: continue
        it, t = f().out(); PR.LOW = True; q, lo_ = f().low(); PR.LOW = False; items += it+[q]; lo, hi = it[0]['P'].min(0), it[0]['P'].max(0); print(f'p_{n:14s} {t:5d} tris  far {lo_:4d}  pieces {len(it)-1}  size {hi[0]-lo[0]:.2f} x {hi[1]-lo[1]:.2f} x {hi[2]-lo[2]:.2f}  y0 {lo[1]:.2f}')
    write_pack(out, items)
