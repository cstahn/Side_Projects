"""Rustwater's own models: cranes, wagons, boats, light masts, tanks, the big propeller, a roller door and a forklift to break.
Usage: /opt/bvenv/bin/python tools/blender/map_rustwater.py public/assets/map_rustwater.bin [names...]

`--glyphs` writes src/world/districts/rustwater-glyphs.ts, the letters of all signs here.
Names start with rw_ (static models for WorldBuilder.model and set pieces) or p_ (breakable props, see src/world/propdefs-rustwater.ts).
Origin on the ground in the middle. `_lo` = far version. The ship-to-shore crane (rw_sts) carries a part index, so the set piece can take it apart."""
import sys, os, re, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import props as P
from props import *

# Steel as it looks after twenty years by the sea: faded paint on welded plates (photographed panels, seams hardly darker than the paint), rust in the ribs.
METRES = {LI('metalPanel'): 12.0, LI('corrugated'): 4.0, LI('gravel'): 3.0, LI('planks'): 4.0}
def real(c, g, c2, layer, **k): return S(c, MATTE, g, col2=c2, layer=LI(layer), uv=uv_tile(METRES[LI(layer)]), **k)
def plate(c, g=.34, k=.9): r = rgb(c); return real(c, g, '#%02x%02x%02x' % tuple(int(v*k) for v in r), 'metalPanel')
OR = plate('#96543a'); ORD = plate('#5d4438'); STEELB = paint('#6f787c', .42); CREAM = plate('#b6b7b0'); TEALP = plate('#5f7173'); GREYP = plate('#7c8386'); OCHRE = plate('#ad862f')
IRON = paint('#2e3133', .4); INK = paint('#1d1f21', .3); BLACK = paint('#1b1c1e', .3); STEEL = S('#8d9295', METAL, .5); DSTEEL = S('#565b5f', METAL, .45); RAILY = paint('#a98431', .35)
FLOOD = glow('#eef3ff', .72); GREENL = glow('#5dff9c', .55); REDL = glow('#ff3b36', .85); WIN = glow('#4a3826', 1.0); LAMPW = glow('#ffc891', .7); PANE = S('#1c2225', GLASS, .9)
def cont(c, c2): return S(c, MATTE, .3, col2=c2, layer=LI('container'))
RUSTY = real('#744a35', .12, '#4c2f22', 'corrugated'); TANKW = plate('#b7b9b4', .35, .8); SHEET = real('#aeb0aa', .3, '#7b5a42', 'corrugated'); HAZ = S('#d29a24', MATTE, .3, col2='#1b1b1c', layer=LI('hazard'))

OUT_ = dict(re.findall(r"^  (?:'(.)'|\"'\"): '([^']*)',$", open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src/world/districts/rustwater-glyphs.ts')).read(), re.M)) if not ('--glyphs' in sys.argv) else {}
def words(m, txt, x, y, z, h, st, ry=0, k=1.15):
    """Real letters, facing -z, middle at x, foot at y."""
    from mathutils.geometry import tessellate_polygon
    if low(): return
    W = sum(.3 if c == ' ' else int(OUT_[c].split('|')[0])/100 for c in txt)*h*k; m.at(x, y, z, ry=ry); px = W/2
    for c in txt:
        if c == ' ': px -= .3*h*k; continue
        w, lines = OUT_[c].split('|'); C = [[tuple(int(v)/100 for v in q.split(',')) for q in l.split(' ')] for l in lines.split(';')]; flat = [q for l in C for q in l]
        for t in tessellate_polygon([[Vector((q[0], q[1], 0)) for q in l] for l in C]):
            a, b, c_ = (flat[i] for i in t); A, B, D = [(px-q[0]*h*k, q[1]*h, 0) for q in (a, b, c_)]
            if (B[0]-A[0])*(D[1]-A[1])-(B[1]-A[1])*(D[0]-A[0]) > 0: B, D = D, B       # must look along -z
            m.raw([A, B, D], [(0, 0)]*3, st)
        px -= int(w)/100*h*k
    m.pop()
def hazard(m, w, h, x, y, z, ry):
    """Black and yellow stripes, one quad that looks along -z before turning."""
    r = RC('hazard', 'hazard'); n = max(1, round(w/1.2))*.25; m.at(x, y, z, ry=ry); m.raw([(-w/2, 0, 0), (-w/2, h, 0), (w/2, h, 0), (w/2, 0, 0)], [(n, r[1]), (n, r[1]+(r[3]-r[1])*min(1, h/1.2)), (0, r[1]+(r[3]-r[1])*min(1, h/1.2)), (0, r[1])], HAZ); m.pop()
def lamp_(m, x, y, z, w=.9, d=.5):
    """Flood light under a beam: a dark housing, only its underside shines."""
    if low(): m.raw([(x-w/2, y-.12, z-d/2), (x+w/2, y-.12, z-d/2), (x+w/2, y-.12, z+d/2), (x-w/2, y-.12, z+d/2)], [(0, 0)]*4, FLOOD); return
    m.box(w, .16, d, IRON, x=x, y=y-.16, z=z); m.raw([(x-w*.44, y-.165, z-d*.4), (x+w*.44, y-.165, z-d*.4), (x+w*.44, y-.165, z+d*.4), (x-w*.44, y-.165, z+d*.4)], [(0, 0)]*4, FLOOD)
def drum(m, r, h, st, x=0, y=0, z=0, seg=20, rows=1, axis='y', cap=None):
    """Upright or lying cylinder whose plates run round it: texture coordinates in metres."""
    if low(): seg = max(7, round(seg*.5))
    t = METRES.get(st.layer, 4.0); L, A, B = (1, 0, 2) if axis == 'y' else (0, 2, 1) if axis == 'x' else (2, 0, 1)
    def uv(p, n, lo, hi, q): a = math.atan2(p[B], p[A]); f = math.atan2(n[B], n[A]); a += 2*PI*round((f-a)/(2*PI)); return (a*r/t, p[L]/t)
    st2 = S('#%02x%02x%02x' % st.col, st.kind, st.gloss, st.glow, 60, '#%02x%02x%02x' % st.col2, st.layer, uv)
    bm = bmesh.new(); R = [[bm.verts.new((r*cos(2*PI*i/seg), h*k/rows, r*sin(2*PI*i/seg))) for i in range(seg)] for k in range(rows+1)]
    for k in range(rows):
        for i in range(seg): j = (i+1) % seg; bm.faces.new((R[k][j], R[k][i], R[k+1][i], R[k+1][j]))
    if axis != 'y': bm.transform((Matrix.Rotation(-PI/2, 4, 'Z') if axis == 'x' else Matrix.Rotation(PI/2, 4, 'X')) @ Matrix.Translation((0, -h/2, 0)))
    m.at(x, y, z); m.add(bm, st2); m.pop()
    if cap and axis == 'y': m.at(x, y, z); m.raw([(r*cos(2*PI*i/seg), h, r*sin(2*PI*i/seg)) for i in range(seg)][::-1], [(0, 0)]*seg, cap); m.pop()
HUB = paint('#5f5850', .35)
def disc_(m, r, x, y, z, q, st, n=9):
    """A wheel seen from outside: q = +1 looks along +z, -1 along -z."""
    m.raw([(x+r*cos(2*PI*i/n)*q, y+r*sin(2*PI*i/n), z) for i in range(n)], [(0, 0)]*n, st)
def rod(m, a, b, r, st): m.tube([a, b], r, st, seg=3, caps=False)
def low(): return P.LOW

def hilo(name, fn, rays=26, dist=2.0, ground=True, strength=.85, lo=True):
    """Full and far version of one drawing."""
    out = []; P.LOW = False; m = PM(name); fn(m); out.append((m.finish(rays=rays, dist=dist, ground=ground, strength=strength), m.tris()))
    if lo: P.LOW = True; q = PM(name+'_lo'); fn(q); out.append((q.finish(rays=12, dist=dist, ground=ground, strength=strength), q.tris())); P.LOW = False
    return out
# ------------------------------------------------------------------ ship-to-shore crane. x along the boom (water = -x), legs at x +-20, z +-9
LEGX, LEGZ, GY = 20.0, 9.0, 30.0
def leg_frame(m, s, stub=False):
    x = s*LEGX
    for q in (-1, 1):
        z = q*LEGZ; m.box(1.5, GY-1.2, 1.3, OR, x=x, y=1.2, z=z, bevel=.07, skip=('-y', '+y')); m.box(1.1, .8, 4.9, ORD, x=x, y=.55, z=z, taper=(1, .72))
        if not low():
            for k in range(3): m.cyl(.44, .34, IRON, x=x, y=.44, z=z-1.7+k*1.7, axis='x', seg=8)
            for k in (6.4, 20): m.box(1.6, .12, 1.4, OR, x=x, y=k, z=z)                       # stiffener rings where plates meet
            for w, dx, dz, r in ((1.5, 0, -.66, 0), (1.5, 0, .66, PI), (1.3, -.76, 0, PI/2), (1.3, .76, 0, -PI/2)): hazard(m, w, 1.2, x+dx, 2.0, z+dz, r)
        else: m.box(1.54, 1.2, 1.34, RAILY, x=x, y=2.0, z=z, skip=('-y', '+y'))
    m.box(1.3, 1.5, LEGZ*2+1, OR, x=x, y=1.1); m.box(1.2, 1.5, LEGZ*2, OR, x=x, y=12.7); m.box(1.2, 1.4, LEGZ*2, OR, x=x, y=GY-1.6)
    for q in (-1, 1): m.tube([(x, 14.2, q*LEGZ), (x, GY-1.6, 0)], .36, OR, seg=8, caps=False)
    if not low():
        for q in (-1, 1): lamp_(m, x-s*.2, 12.68, q*4.6, 1.1, .6)
        m.box(2.0, 1.7, 2.6, GREYP, x=x+s*1.5, y=2.7, z=-2.4); m.cyl(.8, .4, IRON, x=x+s*1.3, y=3.6, z=3.0, axis='x', seg=12); m.cyl(.3, .5, GREYP, x=x+s*1.3, y=3.6, z=3.0, axis='x', seg=8)            # switch box and cable drum
    if s > 0 and not low():  # stairs up the land side leg, with a landing on every floor
        for k in range(9):
            z0, z1 = (LEGZ+1.2, LEGZ+3.6) if k % 2 else (LEGZ+3.6, LEGZ+1.2); y = 1.4+k*3
            for d in (.8, 1.6): rod(m, (x+d, y, z0), (x+d, y+3, z1), .06, STEEL)
            m.box(1.1, .08, .95, IRON, x=x+1.2, y=y+2.96, z=z1); rod(m, (x+1.7, y+1, z0), (x+1.7, y+4, z1), .035, RAILY)
def ties(m):
    for q in (-1, 1): m.box(LEGX*2, 1.4, 1.0, OR, y=13.1, z=q*LEGZ); m.tube([(-LEGX, 14.2, q*LEGZ), (0, GY-1, q*LEGZ)], .3, OR, seg=8, caps=False); m.tube([(LEGX, 14.2, q*LEGZ), (0, GY-1, q*LEGZ)], .3, OR, seg=8, caps=False)
    if not low(): m.box(LEGX*2, .06, .7, IRON, y=14.5, z=LEGZ); m.box(LEGX*2, .05, .05, RAILY, y=15.5, z=LEGZ+.35)
def top(m, hinge=(0, 0, 0)):
    ox, oy = hinge[0], hinge[1]; m.at(-ox, -oy, 0); X0, X1 = -78.0, 34.0; L = X1-X0
    for q in (-1, 1):
        m.box(L, 2.0, 1.05, OR, x=(X0+X1)/2, y=GY, z=q*3.1)
        if not low():
            m.box(L, .08, 1.35, ORD, x=(X0+X1)/2, y=GY-.06, z=q*3.1); m.box(L-2, .07, .95, IRON, x=(X0+X1)/2, y=GY+1.95, z=q*4.1)           # lip the trolley runs on, walkway
            for k in range(15): rod(m, (X0+2+k*7.7, GY+2, q*4.55), (X0+2+k*7.7, GY+3, q*4.55), .035, RAILY)
            for h in (2.5, 3.0): rod(m, (X0+1, GY+h, q*4.55), (X1-1, GY+h, q*4.55), .03, RAILY)
            for k in range(5): m.box(.34, .12, .12, LAMPW, x=X0+10+k*23, y=GY+2.2, z=q*3.72)
            for k in range(5): m.box(.09, 1.86, .1, OR, x=X0+8+k*8 if k < 3 else X0+62+(k-3)*40, y=GY+.07, z=q*3.66, skip=('-y', '+y'))                               # web stiffeners
    for k in range(10 if not low() else 4): m.box(.5, .7, 6.2, OR, x=lerp(X0+1, X1-1, k/(9 if not low() else 3)), y=GY+.5)
    m.box(1.3, 1.5, 8.6, OR, x=-LEGX, y=GY-1.0); m.box(1.3, 1.5, 8.6, OR, x=LEGX, y=GY-1.0)
    A = (-16.0, 47.0, 0)       # tower head and stays
    for q in (-1, 1):
        m.tube([(-LEGX, GY+1, q*3.4), (A[0], A[1], q*1.2)], .46, OR, seg=8, caps=False); m.tube([(-6, GY+1, q*3.4), (A[0], A[1], q*1.2)], .36, OR, seg=8, caps=False)
        for x in (-48, -71): m.tube([(A[0], A[1]-.4, q*1.2), (x, GY+2, q*3.1)], .13, ORD, seg=4, caps=False)
        m.bar((A[0], A[1]-.4, q*1.2), (LEGX+4, GY+2, q*3.1), .15, ORD, seg=5)
    m.box(1.4, 1.2, 3.6, OR, x=A[0], y=A[1]-.6); m.bar((A[0], A[1]+.6, 0), (A[0], A[1]+1.6, 0), .08, IRON); m.box(1.1, .9, 2.9, ORD, x=-13, y=39.2)
    for x, y in ((X0+.2, GY+2.6), (A[0], A[1]+1.7), (X1-.6, GY+2.6)): m.ball(.2, REDL, x=x, y=y, seg=7, rings=4)
    # machinery house in ribbed sheets, louvres, a few windows, rails on the roof
    m.box(15, 5.0, 9.2, SHEET, x=20.5, y=GY+2.1); m.box(15.6, .22, 9.8, GREYP, x=20.5, y=GY+7.1); m.box(15.3, .35, 9.4, ORD, x=20.5, y=GY+1.9)
    if not low():
        for q in (0, PI):
            m.at(20.5, 0, 0, ry=q)
            for k in range(4): m.raw([(5.6-k*1.6, GY+4.6, -4.62), (4.6-k*1.6, GY+4.6, -4.62), (4.6-k*1.6, GY+5.7, -4.62), (5.6-k*1.6, GY+5.7, -4.62)][::-1], [(0, 0)]*4, WIN if k % 2 else PANE)
            for k in range(3): m.box(1.7, 1.3, .1, IRON, x=-2.2-k*2.1, y=GY+4.5, z=-4.62)
            m.pop()
        for q in (-1, 1): rod(m, (12.8, GY+8.35, q*4.8), (28.2, GY+8.35, q*4.8), .03, RAILY); [rod(m, (13.1+k*3.7, GY+7.3, q*4.8), (13.1+k*3.7, GY+8.35, q*4.8), .03, RAILY) for k in range(5)]
        m.box(2.4, 1.0, 1.8, GREYP, x=24, y=GY+7.3, z=1.5); m.cyl(.45, .7, IRON, x=17.5, y=GY+7.3, z=-1.6, seg=10)
        for q in (0, PI): words(m, 'RUSTWATER', -47 if not q else -47, GY+.4, -3.66 if not q else 3.66, 1.25, NAME, ry=q, k=1.6)
    # trolley, cab with glass on three sides, ropes, and the lamps under it all
    m.box(5.4, .9, 5.2, IRON, x=2, y=GY-1.0); m.box(2.6, 2.5, 2.4, CREAM, x=6.2, y=GY-3.6, z=1.6); m.box(2.64, 1.35, 2.44, PANE, x=6.2, y=GY-3.2, z=1.6)
    for x in (-60, -36, -9, 28): lamp_(m, x, GY-.06, 3.1, 1.3, .8); lamp_(m, x, GY-.06, -3.1, 1.3, .8)
    m.pop()
TINT = S('#ffffff', PAINT, .75); CONC = S('#8d8a82', MATTE, .1, col2='#5b574f', layer=LI('concrete'), uv=uv_tile(3.0)); TYRE = S('#1c1c1d', RUBBER, .2, smooth=50)
NAME = paint('#c9c7bd', .2)
def sts(m):  # the part index in aMat.w tells the set piece what to tear apart: 1 water-side legs, 2 land-side legs, 3 ties, 4 everything above
    m.part = 1; leg_frame(m, -1); m.part = 2; leg_frame(m, 1); m.part = 3; ties(m); m.part = 4; top(m); m.part = 0

def rtg(m):  # yard gantry on rubber tyres over one maze block: spans 29 m along x, legs z +-4
    W, H = 14.6, 22.0
    for s in (-1, 1):
        for q in (-1, 1):
            m.box(.85, H-1.5, .85, OCHRE, x=s*W, y=1.5, z=q*4, skip=('-y', '+y'))
            for k in (-1, 1): m.cyl(.75, .62, TYRE, x=s*W, y=.75, z=q*4+k*.95, axis='x', seg=9); (low() or [m.raw([(s*W+e*.33, .75+.36*cos(2*PI*i/7), q*4+k*.95+.36*sin(2*PI*i/7)*e) for i in range(7)][::1], [(0, 0)]*7, GREYP) for e in (-1, 1)])
            if not low(): m.box(1.0, .5, 2.7, IRON, x=s*W, y=1.0, z=q*4)
        m.box(1.0, .95, 11, OCHRE, x=s*W, y=1.45); m.box(.6, .7, 8.6, OCHRE, x=s*W, y=12); m.bar((s*W, 12.5, -4), (s*W, H-1, 4), .18, OCHRE, seg=7)
        if not low():
            for r in (PI/2, -PI/2): hazard(m, 8.4, .5, s*W+(-.51 if r > 0 else .51), 1.66, 0, r)
            m.box(1.5, 1.9, 3.0, GREYP, x=s*W+s*.6, y=2.4, z=0)
            if s > 0:
                for d in (-.22, .22): rod(m, (s*W-.5, 2.4, 4+d), (s*W-.5, H-.6, 4+d), .035, STEEL)
    for q in (-1, 1):
        m.box(W*2+3, 1.7, .85, OCHRE, y=H-.6, z=q*2.2)
        if not low(): m.box(W*2+3, .06, .7, IRON, y=H+1.1, z=q*2.9); rod(m, (-W-1.5, H+2.1, q*3.2), (W+1.5, H+2.1, q*3.2), .03, RAILY); [rod(m, (-W+k*7.3, H+1.1, q*3.2), (-W+k*7.3, H+2.1, q*3.2), .03, RAILY) for k in range(5)]
    m.box(4, 1.2, 5.4, IRON, x=3, y=H+1.0); m.box(2.2, 2.2, 2.0, CREAM, x=6.4, y=H-3.0, z=1.2); m.box(2.24, 1.2, 2.04, PANE, x=6.4, y=H-2.6, z=1.2)
    for x in (-9, 9): lamp_(m, x, H-.6, 2.2); lamp_(m, x, H-.6, -2.2)
    for x in (.8, 5.2): rod(m, (x, H, -.9), (x, 13.2, -.9), .04, IRON); rod(m, (x, H, .9), (x, 13.2, .9), .04, IRON)
    m.box(6.2, .35, .5, OCHRE, x=3, y=12.75, z=-.9); m.box(6.2, .35, .5, OCHRE, x=3, y=12.75, z=.9); m.box(1.6, .7, 1.6, GREYP, x=3, y=12.9)
    for s in (-1, 1): m.box(.4, .3, 2.44, OCHRE, x=3+s*2.9, y=12.7); m.ball(.17, REDL, x=s*W, y=H+1.4, seg=6, rings=4)
    c = '#5f6b72'; m.box(6.06, 2.55, 2.4, real(c, .28, '#6e4a30', 'corrugated'), x=3, y=10.1)
    for q in (0, PI): m.at(3, 0, 0, ry=q); m.raw([(-3.05, 10.1, -1.22), (-3.05, 12.65, -1.22), (3.05, 12.65, -1.22), (3.05, 10.1, -1.22)], [(1, 0), (1, 1), (0, 1), (0, 0)], cont(c, '#c9cbc7')); m.pop()

def dockcrane(m):  # level-luffing jib crane, jib towards -z
    for s in (-1, 1):
        for q in (-1, 1): m.bar((s*2.6, 0, q*2.6), (s*1.3, 9.5, q*1.3), .24, TEALP, seg=8); m.box(1.0, .5, 1.0, CONC, x=s*2.6, z=q*2.6, bevel=.06)
        m.box(.24, .3, 4.2, TEALP, x=s*2.1, y=3.6); m.box(4.2, .3, .24, TEALP, y=3.6, z=s*2.1)
        if not low(): m.bar((s*2.45, .8, -2.45), (s*1.75, 6.6, 1.75), .1, TEALP, seg=4); m.bar((s*2.45, .8, 2.45), (s*1.75, 6.6, -1.75), .1, TEALP, seg=4)
    m.cyl(1.7, .7, IRON, y=9.4, seg=18); m.box(3.6, 3.4, 5.2, TEALP, y=10.1, z=1.2, bevel=.1); m.box(3.64, 1.1, 1.8, PANE, y=11.9, z=-.9); m.box(2.6, 1.6, 1.6, CONC, y=10.2, z=4.2, bevel=.08); m.box(3.9, .12, 5.5, GREYP, y=13.5, z=1.2)
    tip = (0, 24, -17)
    for s in (-1, 1): m.bar((s*1.3, 11.4, -1.6), (s*.2, tip[1], tip[2]), .15, TEALP, seg=6); m.bar((s*1.0, 13.5, 1.6), (0, 20.5, .6), .15, TEALP, seg=6); m.bar((s*1.1, 12.6, -1.6), (s*.15, tip[1]+.1, tip[2]+.4), .08, TEALP, seg=4)
    for k in range(1, 9): t = k/9; w = lerp(1.3, .2, t); m.bar((-w, lerp(11.4, 24, t), lerp(-1.6, -17, t)), (w, lerp(11.4, 24, t+(.09 if k % 2 else -.09)), lerp(-1.6, -17, t+(.09 if k % 2 else -.09))), .06, TEALP, seg=3) if not low() else None
    m.bar((0, 20.5, .6), tip, .06, IRON, seg=4); m.bar(tip, (0, 9.0, -17), .035, IRON, seg=3); m.box(.45, .8, .4, RAILY, y=8.2, z=-17, bevel=.05); m.ball(.16, REDL, y=24.4, z=-17, seg=6, rings=4); lamp_(m, 0, 11.7, -1.6, 1.4, .5)

TEAK = real('#7b6650', .15, '#665442', 'planks'); FRAMEW = real('#4a4340', .15, '#5e4334', 'corrugated'); TANKG = plate('#8d8f8a', .3, .8); OXR = real('#6d4030', .16, '#4a2f24', 'corrugated'); COAL = real('#35312d', .1, '#26211d', 'gravel', smooth=80)
def wagon(m, body):
    if low():  # 50 m and further away: a frame, two bogies, a load
        m.box(12.6, .4, 2.6, FRAMEW, y=.98, skip=('-y',))
        for x in (-4.4, 4.4): m.box(2.7, .7, 2.0, IRON, x=x, y=.22, skip=('-y', '+y'))
        body(m); return
    m.box(12.6, .34, 2.5, FRAMEW, y=1.0); m.box(8.4, .3, .2, FRAMEW, y=.72, z=.95); m.box(8.4, .3, .2, FRAMEW, y=.72, z=-.95)
    for s in (-1, 1):
        for q in (-1, 1):
            for k in (-1, 1): disc_(m, .46, s*4.4+k*.92, .46, q*.86, q, IRON); disc_(m, .3, s*4.4+k*.92, .46, q*.875, q, HUB, 7)
            m.box(1.7, .34, .16, IRON, x=s*4.4, y=.5, z=q*1.0, taper=(1.25, 1)); m.cyl(.2, .5, IRON, x=s*6.5, y=1.12, z=q*.86, axis='x', seg=6)
        m.box(.3, .3, .3, IRON, x=s*6.4, y=.95); 
    body(m)
def w_flat(m): wagon(m, lambda m: (m.box(12.9, .14, 2.7, TEAK, y=1.18), [m.box(.12, 1.0, .12, IRON, x=x, y=1.2, z=q*1.36) for x in (-6.2, 6.2) for q in (-1, 1)]))
def w_tank(m):
    def body(m):
        if low(): drum(m, 1.42, 11.6, TANKG, y=2.75, seg=14, axis='x'); m.box(8.6, .2, .7, IRON, y=4.15, skip=('-y',)); [m.raw([(s*5.8, 2.75+1.42*cos(2*PI*k/7), 1.42*sin(2*PI*k/7)) for k in range(7)][::s], [(0, 0)]*7, TANKG) for s in (-1, 1)]; return
        drum(m, 1.42, 11.0, TANKG, y=2.75, seg=14, rows=1, axis='x')
        for s in (-1, 1): m.ball(1.42, TANKG, x=s*5.5, y=2.75, sx=.32, seg=12, rings=5); m.box(.34, 1.2, 2.1, FRAMEW, x=s*3.6, y=1.3); m.cyl(1.445, .16, DSTEEL, x=s*3.6, y=2.75, axis='x', seg=14, caps=False)
        m.cyl(.45, .42, IRON, y=4.05, seg=8); m.box(8.6, .05, .62, IRON, y=4.16, z=.7)
        rod(m, (-4.3, 4.95, .98), (4.3, 4.95, .98), .025, RAILY); [rod(m, (-4.3+k*2.15, 4.15, .98), (-4.3+k*2.15, 4.95, .98), .025, RAILY) for k in range(5)]
        for s in (-1, 1):
            for d in (-.2, .2): rod(m, (s*.75+d, 1.2, s*1.46), (s*.75+d, 4.2, s*1.02), .025, STEEL)
            for k in range(4): t = k/4; rod(m, (s*.75-.2, 1.4+t*2.8, s*lerp(1.46, 1.02, t)), (s*.75+.2, 1.4+t*2.8, s*lerp(1.46, 1.02, t)), .02, STEEL)
            m.panel(.62, .62, S('#ffffff', SCREEN, .2, .08, layer=LI('posters')), x=2.4, y=2.45, z=s*1.445, ry=0 if s < 0 else PI, uv=RC('posters', 'sign_danger'))
    wagon(m, body)
def w_hopper(m):
    def body(m):
        prof = [(-1.4, 4.0), (-1.4, 2.4), (-.7, 1.25), (.7, 1.25), (1.4, 2.4), (1.4, 4.0)]; m.extrude(prof, 11.6, OXR, axis='x')
        if low(): m.box(11.4, .22, 2.6, COAL, y=3.9, skip=('-y',)); return
        for q in (-1, 1):
            for k in range(5): m.box(.1, 1.62, .1, OXR, x=-5.2+k*2.6, y=2.4, z=q*1.45, skip=('-y', '+y'))
            m.box(11.8, .14, .16, OXR, y=3.95, z=q*1.42); m.box(.14, .14, 2.9, OXR, x=q*5.8, y=3.95)
        m.box(11.4, .1, 2.6, COAL, y=3.75); m.ball(1.2, COAL, x=-2.6, y=3.75, sx=2.2, sy=.55, sz=1.0, seg=10, rings=5, jitter=.06); m.ball(1.2, COAL, x=2.8, y=3.75, sx=2.2, sy=.45, sz=1.0, seg=10, rings=5, jitter=.06, seed=3)
    wagon(m, body)

def hull(m, L, W, H, sheer, st, st2, y0=-.7, n=14):
    """Boat hull along z, bow at -z. Water line about y = 0."""
    def f(u, v):
        z = lerp(L/2, -L/2, u); t = max(0, (u-.5)/.5); w = W/2*(1-t**2.2)*(0.86+.14*min(1, u*6)); top_ = H+sheer*t*t; a = (v-.5)*2; k = abs(a)
        return (math.copysign(w*min(1, k**.55*1.06), a)*(1 if w > .02 else 0), lerp(y0*(1-t**3*.6), top_, k**1.7), z)
    m.grid(f, n, 10, st, colfn=lambda f_: st2 if f_.calc_center_median()[1] < .12 else None, flip=True)
    m.grid(lambda u, v: (f(u, 0)[0]*(1-2*v)*.98, f(u, 0)[1]-.18, f(u, 0)[2]), n, 1, TEAK, flip=True); tr = [f(0, k/10) for k in range(11)]; m.poly(tr, st)
CABIN = plate('#b9b9b1', .35, .85); ANTI = paint('#5f2c25', .25); BUOYS = [paint('#a8532c', .35), paint('#3e5c74', .35), paint('#a98431', .35)]
def panes(m, w, h, x, y, z, ry, n, gap=.06):
    """n panes in a row, looking along -z before turning."""
    m.at(x, y, z, ry=ry); p = w/n
    for i in range(n): a = -w/2+i*p+gap; b = a+p-2*gap; m.raw([(a, 0, 0), (a, h, 0), (b, h, 0), (b, 0, 0)], [(0, 0)]*4, PANE)
    m.pop()
def boat(m):  # a small stern trawler
    hull(m, 9.6, 3.1, 1.15, .9, TINT, ANTI)
    m.box(1.9, 1.7, 2.6, CABIN, y=.8, z=.9, bevel=.05); m.box(2.2, .09, 3.0, CABIN, y=2.5, z=.9)
    for x, z, w, r, n in ((0, -.41, 1.6, 0, 3), (.96, .8, 1.9, -PI/2, 3), (-.96, .8, 1.9, PI/2, 3)): panes(m, w, .55, x, 1.7, z, r, n)
    m.bar((0, 2.5, 1.6), (0, 5.4, 1.6), .05, GREYP, seg=5); m.bar((0, 4.4, 1.6), (0, 2.6, 4.4), .035, GREYP, seg=4); m.ball(.09, LAMPW, y=5.45, z=1.6, seg=6, rings=4); m.box(.1, .12, .1, REDL, x=-1.0, y=2.6, z=-.3); m.box(.1, .12, .1, GREENL, x=1.0, y=2.6, z=-.3)
    if low(): return
    for i in range(3): m.box(.8, .42, .6, BUOYS[i], x=-.7+i*.7, y=.75, z=3.1-(i % 2)*.4)
    m.cyl(.42, 1.1, IRON, y=1.15, z=4.0, axis='x', seg=8)
    for s in (-1, 1):
        for z in (-1.5, .6, 2.6): m.cyl(.24, .16, TYRE, x=s*1.62, y=.6, z=z, axis='x', seg=7)
        rod(m, (s*1.0, 1.75, -3.0), (s*1.35, 1.6, -1.2), .02, STEEL); rod(m, (s*1.0, 1.2, -3.0), (s*1.0, 1.75, -3.0), .02, STEEL); rod(m, (s*.12, 2.0, -4.3), (s*1.0, 1.75, -3.0), .02, STEEL)
    m.ball(.2, BUOYS[0], x=1.0, y=2.75, z=1.9, seg=8, rings=5)
def tug(m):
    hull(m, 19, 6.8, 1.9, 1.7, TINT, paint('#1d1e20', .3), y0=-1.4, n=16); m.box(4.4, 2.4, 7.4, CABIN, y=1.7, z=.4, bevel=.08); m.box(3.4, 2.2, 3.4, CABIN, y=4.1, z=-1.0, bevel=.07); m.box(4.0, .12, 4.2, GREYP, y=6.3, z=-1.0)
    for x, z, w, r, n in ((0, -2.72, 3.0, 0, 4), (1.72, -1, 2.9, -PI/2, 4), (-1.72, -1, 2.9, PI/2, 4), (0, .72, 2.4, PI, 3)): panes(m, w, 1.0, x, 5.0, z, r, n)
    if not low():
        for s in (-1, 1):
            for k in range(4): m.cyl(.2, .05, PANE, x=s*2.21, y=2.9, z=-2+k*1.6, axis='x', seg=8)
            m.box(.06, .05, 7.4, RAILY, x=s*2.15, y=5.1, z=.4); [rod(m, (s*2.15, 4.1, -3.2+k*1.8), (s*2.15, 5.1, -3.2+k*1.8), .03, RAILY) for k in range(5)]
    m.cyl(.72, 3.2, paint('#2f3f4c', .35), y=4.1, z=3.0, seg=16, r2=.62); m.cyl(.70, .5, S('#b3aa98', MATTE, .3), y=6.2, z=3.0, seg=16, r2=.66); m.cyl(.66, .35, INK, y=7.2, z=3.0, seg=16)
    m.bar((0, 6.4, -.4), (0, 10.4, -.4), .08, GREYP, seg=6); m.ball(.1, LAMPW, y=10.5, z=-.4, seg=6, rings=4); m.cyl(.55, 1.6, IRON, y=2.1, z=6.6, axis='x', seg=12); m.box(2.0, .5, 1.3, GREYP, y=1.6, z=6.6, bevel=.05)
    for s in (-1, 1):
        m.box(.16, .18, .16, GREENL if s > 0 else REDL, x=s*1.9, y=6.0, z=-2.2)
        for z in (-6, -3, 0, 3, 6): m.cyl(.44, .28, TYRE, x=s*3.45*(1 if z > -4 else .82), y=1.4, z=z, axis='x', seg=8)

def prop_(m):  # propeller about z, rudder behind it
    BR = S('#8a6a3a', METAL, .55, smooth=60); m.cyl(.8, 1.7, BR, axis='z', seg=20, bevel=.12); m.ball(.72, BR, z=.95, sz=.9, seg=16, rings=8)
    for i in range(5):
        a = i*2*PI/5; m.at(0, 0, 0, rz=a)
        def f(u, v): r = lerp(.7, 3.6, u); c = 1.35*sin(PI*min(1, .22+u*.80))**.8; tw = lerp(1.0, .35, u); k = (v-.5)*2*c; return (k*cos(tw)+u*u*.5, r, k*sin(tw))
        m.grid(f, 7, 3, BR, flip=False); m.grid(f, 7, 3, BR, flip=True); m.pop()
    m.box(.5, 6.2, 2.6, plate('#7a3a2c', .2), y=-2.9, z=3.2, bevel=.12); m.cyl(.3, 2.4, STEEL, y=3.2, z=2.4, seg=10)

def mast(m):  # 23 m light mast
    m.box(1.6, .8, 1.6, CONC, bevel=.06); m.cyl(.34, 21.8, STEELB, y=.8, r2=.17, seg=8, caps=False); m.cyl(1.5, .16, IRON, y=22.5, seg=12); m.cyl(.5, .9, IRON, y=22.2, seg=8); m.box(.74, .5, .74, YSTRIP, y=1.5)
    for i in range(6): a = i*PI/3; m.at(0, 22.35, 0, ry=a); m.box(1.0, .72, .30, IRON, z=-1.75, y=-.36, rx=.55); m.box(.86, .58, .06, FLOOD, z=-1.92, y=-.34, rx=.55); m.pop()
def bollard_(m): m.cyl(.62, .16, CONC, seg=12); m.cyl(.36, .62, IRON, y=.12, seg=12, r2=.32); m.cyl(.32, .16, IRON, y=.7, r2=.54, seg=12); m.cyl(.54, .14, IRON, y=.86, r2=.38, seg=12); m.cyl(.40, .10, YSTRIP, y=.36, seg=12, caps=False)

# ------------------------------------------------------------------ the fuel depot
def tank(m):  # upright tank r 8.5, h 11: five courses of welded plates, stairs that climb round it
    seg = 30; dirt = [plate(c, .3, .8) for c in ('#938e83', '#a8a69e', '#b1b2ac', '#b7b9b4', '#b0b2ad')]
    n = 1 if low() else 5
    for k in range(n): drum(m, 8.5, 11/n, dirt[k if n > 1 else 2], y=k*2.2, seg=seg)
    m.cyl(8.62, .16, GREYP, y=8.2, seg=seg, caps=False)
    if low(): return
    n = 15; an = lambda k: .4+k*.11; yy = lambda k: .4+k*.72
    for k in range(n): m.box(.82, .06, .8, IRON, x=8.95*cos(an(k)), y=yy(k), z=8.95*sin(an(k)), ry=-an(k))
    m.tube([(9.36*cos(an(k)), yy(k)+1.05, 9.36*sin(an(k))) for k in range(0, n, 2)], .035, RAILY, seg=3, caps=False)
    for k in range(0, n, 3): rod(m, (9.36*cos(an(k)), yy(k), 9.36*sin(an(k))), (9.36*cos(an(k)), yy(k)+1.05, 9.36*sin(an(k))), .03, RAILY)
    m.tube([(8.45*cos(a_*PI/10), 11.85, 8.45*sin(a_*PI/10)) for a_ in range(21)], .035, RAILY, seg=3, caps=False)
    for k in range(0, 20, 2): rod(m, (8.45*cos(k*PI/10), 10.9, 8.45*sin(k*PI/10)), (8.45*cos(k*PI/10), 11.85, 8.45*sin(k*PI/10)), .03, RAILY)
    m.cyl(.45, .5, GREYP, x=0, y=.9, z=-8.7, axis='z', seg=12); m.cyl(.24, 1.0, GREYP, x=2.2, y=.7, z=-8.9, axis='z', seg=10); m.cyl(.36, .1, IRON, x=2.2, y=.7, z=-9.4, axis='z', seg=10)
    for k in range(4): m.at(0, 0, 0, ry=k*PI/2+.5); m.panel(1.1, 1.1, S('#ffffff', SCREEN, .2, .1, layer=LI('posters')), y=2.6, z=-8.56, uv=RC('posters', 'sign_danger')); m.pop()
def lid(m):  # origin at its middle
    m.cyl(8.7, 1.5, TANKW, y=-.3, r2=.62, seg=30, caps=False); m.cyl(8.75, .3, GREYP, y=-.45, seg=30, caps=False); m.cyl(.6, .7, GREYP, y=1.1, seg=12); m.box(.2, .22, .2, REDL, x=.6, y=1.8); m.box(.08, .9, 4, RAILY, x=1.2, y=.6)
def burst(m):  # what is left: a torn ring, black inside, glowing at the bottom
    blk = S('#1c1614', MATTE, .1, smooth=20); sc = real('#5a4438', .15, '#2a1c16', 'corrugated'); r = random.Random(5); n = 26; hs = [r.uniform(2.2, 5.8) for _ in range(n)]
    for i in range(n):
        j = (i+1) % n; a, b = 2*PI*i/n, 2*PI*j/n; k0, k1 = 8.5+hs[i]*.10, 8.5+hs[j]*.10; A = (8.5*cos(a), 0, 8.5*sin(a)); B = (8.5*cos(b), 0, 8.5*sin(b)); C = (k1*cos(b), hs[j], k1*sin(b)); D = (k0*cos(a), hs[i], k0*sin(a)); m.poly([A, D, C, B], sc); m.poly([A, B, C, D], blk)
    m.cyl(8.2, .12, S('#3a1c10', MATTE, .1), y=.1, seg=20)
    for i in range(11): a, d = r.uniform(0, 6.28), r.uniform(1, 7.2); m.box(r.uniform(.6, 1.6), r.uniform(.1, .5), r.uniform(.4, 1.2), glow('#ff6a1e', .5) if i % 3 == 0 else blk, x=d*cos(a), y=.15, z=d*sin(a), ry=a)
def roller(m):  # horizontal tank, axle along z, origin at its middle: r 2.3, 9.6 long
    drum(m, 2.3, 7.6, TANKW, seg=24, axis='z'); m.cyl(2.32, .9, paint('#8f3526', .35), axis='z', seg=24, caps=False)
    for s in (-1, 1): m.ball(2.3, TANKW, z=s*3.8, sz=.36, seg=20, rings=8); m.cyl(2.34, .16, GREYP, z=s*2.5, axis='z', seg=24, caps=False)
    m.cyl(.5, .7, IRON, y=2.2, seg=10)
    for q in range(3): m.at(0, 0, 0, rz=q*2*PI/3+.5); m.panel(1.7, 1.7, S('#ffffff', SCREEN, .2, .16, layer=LI('posters')), x=2.34, y=-.85, z=-2.0, ry=-PI/2, uv=RC('posters', 'sign_danger')); m.pop()
def cradle(m):
    for z in (-2.5, 2.5): m.box(4.4, 1.5, .7, CONC, z=z, bevel=.08, taper=(.8, 1)); m.box(.5, 1.3, .5, CONC, x=-1.9, y=1.2, z=z); m.box(.5, 1.3, .5, CONC, x=1.9, y=1.2, z=z)
    m.box(3.6, .12, 6.6, IRON, y=.02)

# ------------------------------------------------------------------ magenta outlines, only drawn while the player can fire the piece
# magenta = "this can come down". The game shows these while the player can set it off (setpieces/rustwater.ts, class Outline): a painted band and one lamp that blinks. The tubes are dark glass
# by day and only burn at night: a deep colour with full power instead of a bright one with half of it.
MAG = glow('#7d1348', 1.0); BAND = S('#c21f78', PAINT, .35, layer=LI('metalPanel'), uv=uv_plate); EDGE = S('#d8d6d0', PAINT, .3, layer=LI('metalPanel'), uv=uv_plate)
def g_sts(m):
    for s in (-1, 1):
        for q in (-1, 1):
            m.box(1.60, 1.5, 1.40, BAND, x=s*LEGX, y=4.0, z=q*LEGZ, skip=('-y', '+y')); [m.box(1.62, .14, 1.42, EDGE, x=s*LEGX, y=y, z=q*LEGZ, skip=('-y', '+y')) for y in (3.84, 5.52)]
            m.box(.09, GY-7, .09, MAG, x=s*LEGX+s*.8, y=6.2, z=q*(LEGZ+.72))
        m.box(112, .09, .09, MAG, x=-22, y=GY+2.2, z=s*3.8)
    m.box(.5, .12, .5, IRON, x=LEGX+.5, y=5.8, z=LEGZ+.95); m.cyl(.2, .42, glow('#ff2e9a', .95), x=LEGX+.5, y=5.92, z=LEGZ+.95, seg=10)
def g_tank(m):
    m.cyl(8.66, .9, BAND, y=7.4, seg=28, caps=False); m.cyl(8.68, .12, EDGE, y=7.3, seg=28, caps=False); m.cyl(8.68, .12, EDGE, y=8.28, seg=28, caps=False); m.cyl(.22, .45, glow('#ff2e9a', .95), y=11.0, z=-8.5, seg=10)
    for y in (.3, 10.9): m.tube([(8.7*cos(2*PI*k/24), y, 8.7*sin(2*PI*k/24)) for k in range(25)][::2]+[(8.7, y, 0)], .06, MAG, seg=3)

# ------------------------------------------------------------------ breakable props
SKIN = S('#ffffff', PAINT, .45, layer=LI('metalPanel'), uv=uv_plate); NAMBER = glow('#ffb52e', .7)
def roller_door():
    p = Prop('roller_door', .10, seed=11); W, H = 4.1, 5.8; n = 4; ks = [p.k() for _ in range(n)]
    for i, a in enumerate(ks):
        y0, h = i*H/n, H/n; a.box(W, h-.03, .10, SKIN, y=y0, bevel=.015)
        if not low():
            for k in range(4): a.box(W-.06, .05, .14, DSTEEL if k == 0 else SKIN, y=y0+.12+k*h/4)
        if i == 0: a.box(W, .1, .15, IRON, y=.0); [hazard(a, W, .42, 0, .14, -.076 if not q else .076, q) for q in (0, PI)]
        if i == 1: a.box(1.6, .42, .13, PANE, y=y0+.5); a.box(1.8, .06, .15, GREYP, y=y0+.44)
    return p
def forklift():
    p = Prop('forklift', .08, seed=4); b, c, f, w = p.k(), p.k(), p.k(), p.k(whole=True)
    b.box(1.12, .62, 1.35, SKIN, y=.34, z=.28, bevel=.06); b.box(1.16, .74, .46, INK, y=.36, z=1.06, bevel=.12); b.box(1.0, .16, .9, SKIN, y=.95, z=.45, bevel=.05)
    b.box(.5, .1, .5, INK, y=1.08, z=.32, bevel=.03); b.box(.48, .5, .1, INK, y=1.12, z=.58, rx=-.12, bevel=.03); b.bar((0, .95, -.28), (0, 1.3, -.1), .025, IRON); b.cyl(.17, .025, INK, y=1.3, z=-.1, rx=.45, seg=12)
    if not low(): b.raw([(-.4, .5, 1.295), (-.4, .72, 1.295), (.4, .72, 1.295), (.4, .5, 1.295)][::-1], [(0, 0)]*4, GREYP); [b.box(.09, .09, .03, REDL, x=q*.44, y=.86, z=1.27) for q in (-1, 1)]
    for s in (-1, 1): c.bar((s*.5, .98, .85), (s*.46, 2.1, .62), .035, IRON, seg=6); c.bar((s*.5, .98, -.35), (s*.46, 2.1, -.12), .035, IRON, seg=6)
    for k in range(5): c.box(1.0, .035, .05, IRON, y=2.09, z=-.1+k*.18)
    for s in (-1, 1): c.box(.05, .05, .82, IRON, x=s*.46, y=2.08, z=.25)
    c.cyl(.07, .12, NAMBER, y=2.13, z=.6, seg=8)
    for s in (-1, 1): f.box(.09, 2.15, .13, DSTEEL, x=s*.36, y=.1, z=-.52); f.box(.07, 2.05, .10, IRON, x=s*.26, y=.12, z=-.52); f.box(.12, .045, 1.05, IRON, x=s*.27, y=.08, z=-1.12, taper=(1, .98))
    f.box(.95, .08, .06, IRON, y=.24, z=-.62); f.box(.95, .08, .06, IRON, y=.58, z=-.62); f.cyl(.05, 1.9, STEEL, y=.2, z=-.46, seg=8); f.box(.7, .07, .08, DSTEEL, y=2.18, z=-.52)
    for q in (-1, 1): f.box(.12, .1, .06, LAMPW, x=q*.46, y=1.62, z=-.5)
    for s in (-1, 1): w.cyl(.31, .22, TYRE, x=s*.5, y=.31, z=-.22, axis='x', seg=14); w.cyl(.23, .19, TYRE, x=s*.48, y=.23, z=.95, axis='x', seg=12); w.cyl(.16, .235, GREYP, x=s*.5, y=.31, z=-.22, axis='x', seg=10)
    return p

# ------------------------------------------------------------------ `--glyphs`: the lettering of the port, from the typeface the interface uses (Barlow Condensed Bold, SIL OFL 1.1), thinned to a few points per letter
def glyphs():
    from fontTools.ttLib import TTFont
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    F = TTFont('node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff'); gs = F.getGlyphSet(); cm = F.getBestCmap(); cap = F['OS/2'].sCapHeight; adv = F['hmtx']
    def rdp(p, e):
        if len(p) < 3: return p
        a, b = p[0], p[-1]; L = math.hypot(b[0]-a[0], b[1]-a[1]) or 1; k, d = 0, 0
        for i in range(1, len(p)-1):
            q = abs((p[i][0]-a[0])*(b[1]-a[1])-(p[i][1]-a[1])*(b[0]-a[0]))/L if L > 1e-6 and a != b else math.hypot(p[i][0]-a[0], p[i][1]-a[1])
            if q > d: k, d = i, q
        return rdp(p[:k+1], e)[:-1]+rdp(p[k:], e) if d > e else [a, b]
    out = []; tris = 0; txt = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-/.!'&"
    for ch in txt:
        n = cm[ord(ch)]; pen = DecomposingRecordingPen(gs); gs[n].draw(pen); C = []; cur = []
        for op, a in pen.value:
            if op == 'moveTo': cur = [a[0]]
            elif op == 'lineTo': cur.append(a[0])
            elif op == 'curveTo':
                p0 = cur[-1]; p1, p2, p3 = a
                for i in range(1, 7): t = i/6; u = 1-t; cur.append(tuple(u**3*p0[k]+3*u*u*t*p1[k]+3*u*t*t*p2[k]+t**3*p3[k] for k in (0, 1)))
            elif op == 'qCurveTo':
                pts = list(a)
                while len(pts) > 1:
                    p0 = cur[-1]; c = pts.pop(0); e = pts[0] if len(pts) == 1 else ((c[0]+pts[0][0])/2, (c[1]+pts[0][1])/2)
                    if len(pts) == 1: pts = []
                    for i in range(1, 5): t = i/4; u = 1-t; cur.append(tuple(u*u*p0[k]+2*u*t*c[k]+t*t*e[k] for k in (0, 1)))
            elif op in ('closePath', 'endPath'):
                if len(cur) > 1 and cur[0] == cur[-1]: cur = cur[:-1]
                # start at a sharp corner, so that thinning keeps it
                m = len(cur); best = max(range(m), key=lambda i: abs((math.atan2(cur[(i+1) % m][1]-cur[i][1], cur[(i+1) % m][0]-cur[i][0])-math.atan2(cur[i][1]-cur[i-1][1], cur[i][0]-cur[i-1][0])+math.pi) % (2*math.pi)-math.pi)); cur = cur[best:]+cur[:best]
                far = max(range(m), key=lambda i: math.hypot(cur[i][0]-cur[0][0], cur[i][1]-cur[0][1])); E = 20.0
                q = rdp(cur[:far+1], E)[:-1]+rdp(cur[far:]+[cur[0]], E)[:-1]; C.append(q)
        r = lambda v: round(v/cap*100)
        def snap(ax):
            v = sorted({r(p[ax]) for c in C for p in c}); m = {}; g = []
            for a in v:
                if g and a-g[0] <= 2: g.append(a)
                else: g = [a]
                for b in g: m[b] = g[len(g)//2] if ax == 0 else (0 if min(g) <= 0 <= max(g)+1 else 100 if min(g)-1 <= 100 <= max(g) else g[len(g)//2])
            return m
        X, Y = snap(0), snap(1); C = [[(X[r(x)], Y[r(y)]) for x, y in c] for c in C]; C = [[p for i, p in enumerate(c) if p != c[i-1]] for c in C]
        def lean(c):
            k = [p for i, p in enumerate(c) if abs((p[0]-c[i-1][0])*(c[(i+1) % len(c)][1]-p[1])-(p[1]-c[i-1][1])*(c[(i+1) % len(c)][0]-p[0])) > 1.5]; return k
        C = [lean(c) for c in C]; s = ';'.join(' '.join(f'{x},{y}' for x, y in c) for c in C); npt = sum(len(c) for c in C); T = npt+2*(len(C)-1)-2; tris += T; out.append((ch, r(adv[n][0]), s, T))
    L = ["/** Outlines of the port's lettering, GENERATED by `tools/blender/map_rustwater.py --glyphs` from Barlow Condensed Bold (SIL OFL 1.1). Capital height 100, one string per letter: width, then closed lines `x,y x,y;...`, holes after the outside. */"]
    L.append('export const OUTLINES: Readonly<Record<string, string>> = {'); L.append('\n'.join(f'  {ch!r}: {str(w)+"|"+s!r},' if ch != "'" else f'  "\'": {str(w)+"|"+s!r},' for ch, w, s, _ in out)); L.append('};'); open('src/world/districts/rustwater-glyphs.ts', 'w').write('\n'.join(L)+'\n')

MODELS = dict(sts=sts, rtg=rtg, dockcrane=dockcrane, wagon_flat=w_flat, wagon_tank=w_tank, wagon_hopper=w_hopper, boat=boat, tug=tug, prop=prop_, tank=tank)
PIECES = dict(lid=lid, burst=burst, roller=roller, cradle=cradle, g_sts=g_sts, g_tank=g_tank)
if __name__ == '__main__':
    if '--glyphs' in sys.argv: glyphs(); sys.exit()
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
