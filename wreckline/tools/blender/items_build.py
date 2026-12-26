"""The things of the ten power-ups (src/powerups/shape.ts takes them by name): real objects in real sizes, one unit = one metre.
Usage: /opt/bvenv/bin/python tools/blender/items_build.py public/assets/map_items.bin [names...]
('map_' in the file name: game.ts and vite.config.ts load every pack of that name by themselves.)

  it_magnet  workshop horseshoe magnet on a bolted plate, stands on its bend, front and back alike      it_ball   wrecking ball, radius 1 (scaled by the game)
  it_link    one link of its chain, along y, 0.31 from middle to middle                                 it_plow   V-plow, blade half width 2.0, tip at z = -1, foot at y = 0, back at z = 0
  it_beacon  amber rotating beacon with a magnet foot                                                    it_parcel cardboard parcel with string, an alarm clock and bad news
  it_late    lit roof sign LATE!, read from the front and from behind                                    it_shirt it_jeans it_towel it_sock   washing in the wind: a real cloth simulation
  it_duck    rubber duck, 34 cm
Cloth is Kind PAINT without gloss: matt, and the game gives every piece its own colour (instanceColor). Letters are made of bars: no font is used."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import props as PR
from props import *
from mathutils import noise
from mathutils.geometry import delaunay_2d_cdt

RED = worn('#561310', .40, PAINT); BARE = S('#a5a29c', METAL, .55); SCUFF = S('#8b8883', MATTE, .5); RUST = S('#6b3a22', MATTE, .12); DARK = S('#1e1f21', MATTE, .4); RUB = S('#17181a', MATTE, .25)
STEEL = tiled('#6c6e70', 'metalPanel', 3.0, g=.42); ZINC = S('#9a9da0', MATTE, .5); CREAM = S('#d9cfb8', MATTE, .3)
def nz(p, f, s=0): return noise.noise(Vector((p[0]*f+s, p[1]*f-s*.7, p[2]*f+s*1.9)))       # about -1..1
def tint(m, a, fn):
    """New colours for all corners from number a on: fn(place, colour) -> colour. Soft, because corners at one place get one colour."""
    for i in range(a, len(m.P)): m.C[i] = tuple(int(max(0, min(255, c))) for c in fn(Vector(m.P[i]), m.C[i])); m.C2[i] = (*(int(max(0, min(255, c))) for c in fn(Vector(m.P[i]), m.C2[i][:3])), m.C2[i][3])

BARS = {'L': [(0,1,0,0),(0,0,1,0)], 'A': [(0,0,.5,1),(.5,1,1,0),(.2,.34,.8,.34)], 'T': [(0,1,1,1),(.5,0,.5,1)], 'E': [(0,0,0,1),(0,1,1,1),(0,.5,.8,.5),(0,0,1,0)], '5': [(1,1,0,1),(0,1,0,.56),(0,.56,1,.56),(1,.56,1,0),(1,0,0,0)],
        '0': [(0,0,0,1),(0,1,1,1),(1,1,1,0),(1,0,0,0)], 'K': [(0,0,0,1),(0,.45,1,1),(.32,.62,1,0)], 'G': [(1,1,0,1),(0,1,0,0),(0,0,1,0),(1,0,1,.5),(1,.5,.55,.5)], 'U': [(0,1,0,0),(0,0,1,0),(1,0,1,1)], 'R': [(0,0,0,1),(0,1,1,1),(1,1,1,.5),(1,.5,0,.5),(.45,.5,1,0)],
        'N': [(0,0,0,1),(0,1,1,0),(1,0,1,1)], '!': [(.5,.38,.5,1),(.5,0,.5,.1)], ' ': []}
def text(m, s, x, y, z, h, st, face=1, t=.2, wide=.56, deep=0.0):
    """Capitals from bars, centred on x. face 1: read from +z, -1: read from -z. deep: solid letters."""
    w = h*wide; th = h*t/2; gap = w+h*(t+.2); n = len(s)
    for i, ch in enumerate(s):
        x0 = ((i-(n-1)/2)*gap-w/2)
        for a, b, c, d in BARS[ch]:
            A = Vector((x0+a*w, b*h, 0)); B = Vector((x0+c*w, d*h, 0)); D = (B-A).normalized(); N = Vector((-D.y, D.x, 0))*th; A = A-D*th; B = B+D*th; q = [A-N, B-N, B+N, A+N]
            q = [Vector((x+p.x*face, y+p.y, z)) for p in q]; nn = (q[1]-q[0]).cross(q[2]-q[0]); q = q if nn.z*face > 0 else q[::-1]
            if not deep: m.raw(q, None, st)
            else:
                f = [p+Vector((0, 0, deep*face)) for p in q]; m.raw(f, None, st)
                for k in range(4): e = (k+1) % 4; m.raw([q[k], q[e], f[e], f[k]], None, st)
def chip(m, x, y, z, r, face, seed):
    """Paint gone: an uneven patch of bare metal with a rusty rim."""
    R = random.Random(seed); n = 7; k = [R.uniform(.55, 1.1) for _ in range(n)]
    for q, st, d in ((1.35, RUST, .0012), (1, SCUFF, .002)):
        P = [(x+r*q*k[i]*cos(2*PI*i/n)*face, y+r*q*k[i]*.75*sin(2*PI*i/n), z+d*face) for i in range(n)]; m.raw(P, None, st)

def magnet():
    m = PM('it_magnet'); R = .26; L = .33; a = .098; b = .088; c = .02; sec = [(a, -b+c), (a, b-c), (a-c, b), (-a+c, b), (-a, b-c), (-a, -b+c), (-a+c, -b), (a-c, -b)]; Y0 = R+a+.045
    path = [((-R, Y0+L*(1-k/5)), (-1, 0)) for k in range(5)] + [((-R*cos(PI*k/14), Y0-R*sin(PI*k/14)), (-cos(PI*k/14), -sin(PI*k/14))) for k in range(15)] + [((R, Y0+L*(k+1)/5), (1, 0)) for k in range(5)]; n = len(path); top = Y0+L
    bm = bmesh.new(); V = [[bm.verts.new((p[0]+d[0]*u, p[1]+d[1]*u, w)) for u, w in sec] for p, d in path]
    for i in range(n-1):
        for k in range(8): q = (k+1) % 8; bm.faces.new((V[i][k], V[i][q], V[i+1][q], V[i+1][k]))
    bm.faces.new(V[0][::-1]); bm.faces.new(V[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    def look(f):
        p = f.calc_center_median(); nn = f.normal; edge = f.calc_area() < .0022 and max(abs(nn.x), abs(nn.y), abs(nn.z)) < .97
        if p.y > top-.14: return BARE
        if edge and nz(p, 9, 3) > -.12: return SCUFF
        return None
    m.add(bm, RED, look); st = len(m.P)
    for x in (-R, R):                                                       # a dark seam where paint meets steel, and the ground poles
        m.box(2*a+.006, .012, 2*b+.006, RUST, x, top-.144, 0); m.box(2*a-.05, .003, 2*b-.05, S('#c4c2bd', METAL, .8), x, top, 0)
    for i, (x, y, r) in enumerate([(-.30, Y0+.10, .022), (.21, Y0+.14, .018), (.30, Y0-.02, .028), (-.20, Y0-.17, .024), (.05, Y0-.24, .03), (-.04, Y0-.31, .014), (.24, Y0-.13, .013), (-.27, Y0-.06, .012), (-.31, Y0+.16, .015)]):
        for f in (-1, 1): chip(m, x*f, y, b*f, r, f, i*7+f)
    for f in (-1, 1):                                                       # what it can lift, in worn stencil paint, on both legs
        for s, x in (('500', -R), ('KG', R)): text(m, s, x*f, Y0+.045, (b+.0016)*f, .05, CREAM, f, .24)
    # foot: plate, two cheeks with a bolt, rubber pads
    PLT = worn('#2c2e31', .4); m.box(.50, .014, .34, PLT, 0, .03, 0, .004)
    for z in (-1, 1):
        m.extrude([(-.17, .04), (.17, .04), (.10, .20), (-.10, .20)], .014, PLT, 'z', .003, z=z*(b+.012)); m.cyl(.021, .02, ZINC, x=0, y=.115, z=z*(b+.03), seg=6, axis='z'); m.cyl(.011, .034, ZINC, x=0, y=.115, z=z*(b+.034), seg=6, axis='z')
    for x in (-.21, .21):
        for z in (-.13, .13): m.cyl(.015, .012, ZINC, x, .044, z, seg=6); m.cyl(.035, .03, RUB, x, 0, z, seg=10)
    return m, 1.0

def ball():
    m = PM('it_ball'); rnd = random.Random(4); D = []
    for _ in range(26): v = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized(); D.append((v, rnd.uniform(.965, .988), rnd.uniform(.012, .03)))
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=30, v_segments=19, radius=1); bm.transform(Matrix.Rotation(-PI/2, 4, 'X'))
    for v in bm.verts:
        d = v.co.normalized(); r = 1+.010*nz(d, 2.6)
        for c, k, h in D:
            t = d.dot(c)
            if t > k: r -= h*(t-k)/(1-k)
        v.co = d*r
    m.add(bm, S('#ffffff', MATTE, .34, smooth=80, layer=LI('asphaltNew'), uv=uv_tile(1.7)))
    A, B, C, K = (rgb(c) for c in ('#3d2c25', '#5f3f2d', '#262220', '#7e7b76'))
    def col(p, _):
        d = p.normalized(); a = nz(d, 2.2, 5)*.6+nz(d, 5.5, 9)*.4; b = nz(d, 9, 2); q = mixc(A, B, max(0, min(1, .5+a*1.3))); q = mixc(q, C, max(0, min(1, -a*1.6+.1)))
        worn_ = max(0, min(1, (.50-abs(d.y+.12))*2.2+b*1.1+a*.4-.35)); return mixc(q, K, worn_*.85)                                    # its belly has been against a lot of walls
    tint(m, 0, col); ST = tiled('#4c4340', 'asphaltNew', 1.0, g=.4); m.lathe([(1.004, -.022), (1.018, -.012), (1.018, .012), (1.004, .022)], 30, ST)       # the seam of the casting
    m.lathe([(.34, .925), (.33, .985), (.25, 1.02), (.12, 1.035), (0, 1.035)], 14, ST); P = [(.17*cos(t), 1.13+.17*sin(t), 0) for t in [PI*2*k/14 for k in range(16)]]; m.tube(P, .05, S('#6a625c', MATTE, .5), 8, caps=False)
    return m, 1.6

def link():
    m = PM('it_link'); r = .028; hw = .062; hl = .155-.005; P = []                      # wire 56 mm: this one pulls houses down
    for k in range(7): a = PI*k/6; P.append((hw*cos(a), hl-hw+.03+hw*sin(a), 0))
    for k in range(7): a = PI+PI*k/6; P.append((hw*cos(a), -(hl-hw+.03)+hw*sin(a), 0))
    P.append(P[0]); P.append(P[1]); m.tube(P, r, S('#5d5651', MATTE, .52, smooth=70), 6, caps=False)
    tint(m, 0, lambda p, c: mixc('#6a4630', '#77736d', max(0, min(1, .55+nz(p, 14)*1.3)))); return m, .3

def plow():
    m = PM('it_plow'); W = 2.0; ORG = worn('#ac620c', .42, PAINT); HAZ = S('#d9a21e', MATTE, .5, col2='#1c1c1e', layer=LI('hazard'), uv=uv_band(.515, .985, 1.6)); CUT = tread_ = S('#8a8783', MATTE, .5, col2='#6b4630', layer=LI('hazard'), uv=uv_band(.02, .48))
    prof = [(0, -.02), (.13, .035), (.30, .078), (.50, .090), (.70, .066), (.88, .005), (1.0, -.075)]; H = lambda u: .78+.26*u
    def line(u): return W*u, -1.0+.86*u**1.12
    def pt(u, v, d=0.0):
        x, z = line(u); k = v*6; i = min(5, int(k)); f = k-i; y = prof[i][0]+(prof[i+1][0]-prof[i][0])*f; o = prof[i][1]+(prof[i+1][1]-prof[i][1])*f; return (x-.38*(o+d), y*H(u), z+.92*(o+d))
    for side in (1, -1):
        m.at(s=(side, 1, 1)); N = 12
        m.grid(lambda a, b: pt(a, b), N, 6, ORG, lambda f: HAZ if f.calc_center_median().x > W*.84 else None, flip=False); m.grid(lambda a, b: pt(a, b, .016), N, 6, worn('#8d560f', .35, PAINT), lambda f: HAZ if f.calc_center_median().x > W*.84 else None, flip=True)
        m.grid(lambda a, b: pt(a, 1, .016*b), N, 1, SCUFF); m.grid(lambda a, b: pt(1, a, .016*b), 6, 1, SCUFF)                                                                # bare edges
        m.grid(lambda a, b: (pt(a, .16*b, -.014)[0], .17*b*H(a)-.012, pt(a, .16*b, -.014)[2]), 8, 1, CUT); m.grid(lambda a, b: (pt(a, .16, -.014*(1-b))[0], pt(a, .16)[1], pt(a, .16, -.014*(1-b))[2]), 8, 1, CUT)      # the steel that meets the road
        for k in range(8): p = pt((k+.5)/8, .10, -.014); m.ball(.018, SCUFF, p[0], p[1], p[2], seg=6, rings=4)
        for k in range(1, 7):                                                # ribs behind
            u = k/6.4; P = [pt(u, i/6, .016) for i in range(7)]; Q = [pt(u, i/6, .10+.03*sin(PI*i/6)) for i in range(7)]
            for i in range(6): m.raw([P[i], P[i+1], Q[i+1], Q[i]], None, ORG); m.raw([P[i], Q[i], Q[i+1], P[i+1]], None, ORG)
            for i in range(6): q = [Vector(Q[i]), Vector(Q[i+1])]; o = Vector((.02, 0, .008)); m.raw([q[0]-o, q[1]-o, q[1]+o, q[0]+o][::-1], None, ORG)
        for v, r in ((.30, .035), (.80, .03)): m.tube([pt(k/8*.97, v, .085) for k in range(9)], r, worn('#8d560f', .35, PAINT), 4)
        for k in range(7):                                                  # rubber lip that catches the spray, in lengths
            a, b = k/7+.004, (k+1)/7-.004; A, B = Vector(pt(a, 1, .006)), Vector(pt(b, 1, .006)); u = Vector((-.02, .13, -.05)); m.raw([A, B, B+u, A+u], None, RUB); m.raw([A+u, B+u, B, A], None, RUB)
        x, z = line(1); T = pt(1, 1); m.tube([(T[0]-.03, T[1]-.12, T[2]+.03), (T[0]-.02, T[1]+.42, T[2]+.05)], .009, S('#d8d5cd', MATTE, .4), 5); m.cyl(.022, .10, S('#e0561a', PAINT, .5), T[0]-.02, T[1]+.40, T[2]+.05, seg=8, bevel=.006)
        # arm to the car and the ram that lifts it
        m.tube([(.16, .30, -.70), (.46, .30, .20)], .05, worn('#2c2e31', .4), 4); m.tube([(.62, .42, -.42), (.40, .40, -.02)], .038, worn('#2c2e31', .4), 10); m.tube([(.74, .43, -.62), (.62, .42, -.42)], .022, S('#c9cbcc', METAL, .88), 8)
        m.tube([(.40, .47, -.02), (.34, .60, -.12), (.18, .52, -.30), (.10, .34, -.50)], .011, RUB, 5); m.pop()
    m.box(.98, .10, .09, worn('#2c2e31', .4), 0, .25, .16, .01); m.tube([(0, .02, -1.03), (0, .80, -1.09)], .035, S('#5f5a54', MATTE, .5), 6)
    tint(m, 0, lambda p, c: mixc(c, '#4a4137', max(0, min(.62, .62*(1-p.y/.62)+.30*nz(p, 2.3, 4)))) if max(c) > 60 else c)              # a winter's worth of road
    return m, .8

def beacon():
    m = PM('it_beacon'); m.lathe([(.098, 0), (.104, .012), (.100, .030), (.088, .040), (.084, .060)], 18, DARK); m.lathe([(.086, .058), (.090, .064), (.086, .072)], 18, S('#b9bbbd', METAL, .7))
    AMB = S('#ff8a14', GLOW, .7, .30, smooth=80); a = len(m.P); m.lathe([(.080, .070), (.081, .120), (.078, .165), (.066, .192), (.040, .207), (0, .212)], 20, AMB)
    for i in range(a, len(m.P)):                                             # the mirror inside throws its light to two sides: the game turns the whole thing
        p = m.P[i]; k = abs(p[0])/max(1e-6, math.hypot(p[0], p[2])) if math.hypot(p[0], p[2]) > .01 else .3; g = .10+.80*k**5*(1 if p[1] < .17 else .35); q = m.M[i]; m.M[i] = (q[0], q[1], int(g*255), q[3]); m.C[i] = tuple(int(c) for c in mixc('#e26a08', '#ffc061', k**5))
    m.tube([(.09, .02, .03), (.16, .004, .07), (.22, .004, .02), (.30, .004, .10), (.40, .004, .06)], .006, RUB, 4); return m, .3

def parcel():
    m = PM('it_parcel'); CARD = tiled('#a47a4c', 'plaster', 2.0, '#8a6238', .08); TAPE = S('#b08a55', MATTE, .62); w, h, d = .90, .56, .70; bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=5, use_grid_fill=True)
    for v in bm.verts:
        p = v.co; e = sum(abs(abs(c)-.5) < .01 for c in p); s = 1-.055*(e == 3)-.012*(e == 2); q = Vector((p.x*w*s, (p.y*s+.5)*h, p.z*d*s)); k = nz(q, 3.1, 2)*.012; v.co = q+Vector((p.x*k*2, -abs(k)*(p.y > .3)*1.4, p.z*k*2))      # it has been travelling
    m.add(bm, S(CARD.col, MATTE, .08, col2=CARD.col2, layer=CARD.layer, uv=CARD.uv, smooth=30)); tint(m, 0, lambda p, c: mixc(c, '#5e4226', max(0, .35*nz(p, 4, 7)+.10)))
    for z in (-1, 1): m.box(.078, .60*h, .004, TAPE, 0, .40*h, z*(d/2+.003))
    m.box(.078, .004, d+.012, TAPE, 0, h-.002, 0)
    STR = S('#c9b48a', MATTE, .1); r = .0085                                # string, twice round, and a bow
    for x in (-.24, .26): m.tube([(x, 0, -d/2-.008), (x+.01, h*.5, -d/2-.01), (x, h+.004, -d/2-.004), (x-.01, h+.006, 0), (x, h+.004, d/2+.004), (x+.01, h*.5, d/2+.01), (x, 0, d/2+.008)], r, STR, 5)
    m.tube([(-w/2-.008, 0, .02), (-w/2-.01, h*.5, .03), (-w/2-.004, h+.004, .02), (0, h+.012, .01), (w/2+.004, h+.004, .02), (w/2+.01, h*.5, .03), (w/2+.008, 0, .02)], r, STR, 5)
    for s in (-1, 1): m.tube([(.26, h+.012, .01), (.26+s*.05, h+.05, .05), (.26+s*.11, h+.045, .07), (.26+s*.12, h+.02, .05), (.26+s*.05, h+.016, .02), (.26, h+.012, .01)], .007, STR, 4)
    for f in (-1, 1):                                                       # label and stamp, front and back
        z = f*(d/2+.0085); LB = S('#dcd6c8', MATTE, .15); INK = S('#2e3138', MATTE, .1); STP = S('#a3241c', MATTE, .15); cx = -.225*f
        def card(x, y, a, b, st, o): m.raw([(cx+(x-a)*f, y-b, z+o*f), (cx+(x+a)*f, y-b, z+o*f), (cx+(x+a)*f, y+b, z+o*f), (cx+(x-a)*f, y+b, z+o*f)], None, st)
        card(0, .235, .125, .085, LB, 0); [card(-.03, .285-.03*k, .07-.012*(k % 2), .005, INK, .0015) for k in range(4)]; card(.085, .285, .02, .022, STP, .0015); text(m, 'URGENT', .215*f, .20, z+.001*f, .062, STP, f, .22)
    # an old alarm clock, taped on, and three sticks in red paper
    CLK = S('#8f1d16', PAINT, .75); BR = S('#c0a062', METAL, .75); m.at(0, h, .05, rx=-.10); R = .118
    m.lathe([(R*.9, -.05), (R, -.04), (R, .04), (R*.94, .052), (R*.86, .054)], 20, CLK, y=R+.028, axis='z'); m.disc(R*.9, S('#ece5d2', GLOW, .5, .13), 0, R+.028, .0525, 20, 1); m.disc(R*.95, CLK, 0, R+.028, -.0505, 20, -1)
    for k in range(12): a = PI*k/6; b, t = (.085, .010) if k % 3 == 0 else (.092, .006); A = Vector((sin(a)*b, cos(a)*b+R+.028, .0535)); o = Vector((cos(a), -sin(a), 0))*.0035; u = Vector((sin(a), cos(a), 0))*t; q = [A-o-u, A+o-u, A+o+u, A-o+u]; q = q if (q[1]-q[0]).cross(q[2]-q[0]).z > 0 else q[::-1]; m.raw(q, None, INK)
    for a, L_, o_, st in ((-.42, .058, .006, INK), (.9, .078, .0045, INK), (0, .05, .003, S('#c22a1c', MATTE, .4))): u = Vector((sin(a), cos(a), 0)); s_ = Vector((u.y, -u.x, 0))*o_; c_ = Vector((0, R+.028, .055)); q = [c_-s_, c_+s_, c_+s_*.4+u*L_, c_-s_*.4+u*L_]; q = q if (q[1]-q[0]).cross(q[2]-q[0]).z > 0 else q[::-1]; m.raw(q, None, st)
    for s in (-1, 1): m.at(s*.062, 2*R+.022, 0, rz=-s*.55); m.ball(.046, BR, 0, .012, 0, seg=12, rings=8, cut=.012); m.cyl(.005, .03, ZINC, 0, -.012, 0, seg=5); m.pop(); m.tube([(s*.05, .05, 0), (s*.085, 0, .01)], .008, BR, 5)
    m.tube([(-.04, 2*R+.06, 0), (-.03, 2*R+.105, 0), (.03, 2*R+.105, 0), (.04, 2*R+.06, 0)], .005, BR, 4); m.cyl(.012, .03, BR, 0, 2*R+.055, 0, seg=6); m.pop()
    PAP = S('#9c2a20', MATTE, .25, smooth=50); BLK = S('#1b1b1d', MATTE, .45)
    for k, (x, y) in enumerate([(.0, .032), (.066, .032), (.033, .089)]): m.cyl(.032, .36, PAP, .24+x, h+y, .14, seg=10, axis='z', bevel=.004)
    m.box(.142, .125, .032, BLK, .273, h-.001, .20, .02); m.box(.142, .125, .032, BLK, .273, h-.001, .06, .02)
    m.tube([(.06, h+.12, -.02), (.12, h+.22, -.04), (.22, h+.16, -.08), (.273, h+.06, -.045)], .006, S('#b3261c', MATTE, .4), 5); m.tube([(.05, h+.08, -.02), (.10, h+.03, -.10), (.20, h+.10, -.12), (.25, h+.05, -.045)], .006, S('#23262b', MATTE, .4), 5); m.ball(.011, S('#ff2a18', GLOW, .5, .9), .273, h+.128, .20, seg=6, rings=4)
    return m, .6

def late():
    m = PM('it_late'); w, h, d = .80, .25, .15; LIT = S('#ffe3b8', GLOW, .5, .15); INK = S('#b01208', GLOW, .5, .30); y = .045
    m.box(w+.05, .035, d+.05, DARK, 0, .012, 0, .008); m.at(0, y, 0); q = [(-w/2, 0), (w/2, 0), (w/2-.015, h-.03), (w/2-.05, h), (-w/2+.05, h), (-w/2+.015, h-.03)]; m.extrude(q, d, LIT, 'z', .012)
    for f in (-1, 1): text(m, 'LATE!', .02*f, .050, (d/2+.001)*f, .135, INK, f, .26, .62)
    m.pop()
    for x in (-.30, .30): m.cyl(.045, .014, RUB, x, 0, 0, seg=10)
    m.tube([(.30, .02, .08), (.36, .004, .16), (.30, .004, .24)], .006, RUB, 4); return m, .4

# ------------------------------------------------------------------------------------------------ washing
def simulate(name, outline, open_edges, step, frames, wind, pins, seed, target, thick=.03, two=True, puff=0.0, turn=(0, 0, 0)):
    """Two pieces of cloth, sewn together along the outline but not at open_edges (pairs of outline corners), thrown into a gust."""
    sc = bpy.context.scene; bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; n = len(outline); P = []; seam = []
    for i in range(n):
        a, b = Vector(outline[i]), Vector(outline[(i+1) % n]); k = max(1, round((b-a).length/step)); op = i in open_edges
        for j in range(k): P.append(a+(b-a)*(j/k)); seam.append(not (op and j > 0))
    N = len(P); lo = [min(p[i] for p in P) for i in (0, 1)]; hi = [max(p[i] for p in P) for i in (0, 1)]; R = random.Random(seed); IN = []
    def inside(q):
        c = False
        for i in range(N):
            a, b = P[i], P[(i+1) % N]
            if (a.y > q.y) != (b.y > q.y) and q.x < (b.x-a.x)*(q.y-a.y)/(b.y-a.y)+a.x: c = not c
        return c
    y = lo[1]+step*.5; row = 0
    while y < hi[1]:
        x = lo[0]+step*(.5 if row % 2 else .0)
        while x < hi[0]:
            q = Vector((x+R.uniform(-.1, .1)*step, y+R.uniform(-.1, .1)*step))
            if inside(q) and min((q-p).length for p in P) > step*.55: IN.append(q)
            x += step
        y += step*.87; row += 1
    V, _, F, *_ = delaunay_2d_cdt(P+IN, [], [list(range(N))], 1, 1e-5); bm = bmesh.new(); L = []
    for s in ((1, -1) if two else (1,)):
        vs = []
        for i, v in enumerate(V):
            z = 0 if not two or (i < N and seam[i]) else s*thick*(.5 if i < N else 1); vs.append(L[0][i] if s < 0 and i < N and seam[i] else bm.verts.new((v.x, z, v.y)))
        L.append(vs)
        for f in F:
            c = sum((V[i] for i in f), Vector((0, 0)))/len(f)
            if not inside(c): continue
            q = [vs[i] for i in f]; q = q if s > 0 else q[::-1]
            try: bm.faces.new(q)
            except ValueError: pass
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob); g = ob.vertex_groups.new(name='pin')
    for i, v in enumerate(me.vertices):
        for p in pins:
            if (Vector((v.co.x, v.co.z))-Vector(p)).length < step*.8: g.add([i], 1, 'REPLACE')
    def field(t, loc, rot, **k):
        e = bpy.data.objects.new(t, None); e.location = loc; e.rotation_euler = rot; sc.collection.objects.link(e); bpy.context.view_layer.objects.active = e; e.select_set(True)
        with bpy.context.temp_override(object=e, active_object=e): bpy.ops.object.forcefield_toggle()
        e.field.type = t
        for a, b in k.items(): setattr(e.field, a, b)
        e.select_set(False)
    field('WIND', (0, -2, 0), (-PI/2+wind[1], wind[2], 0), strength=wind[0], noise=3, seed=seed); field('TURBULENCE', (.3, .4, .2), (0, 0, 0), strength=wind[0]*1.5, size=.30, seed=seed+1)
    c = ob.modifiers.new('c', 'CLOTH'); s = c.settings; s.quality = 7; s.mass = .12; s.tension_stiffness = s.compression_stiffness = 9; s.shear_stiffness = 3; s.bending_stiffness = .12; s.air_damping = 1.2; s.vertex_group_mass = 'pin'
    if puff: s.use_pressure = True; s.uniform_pressure_force = puff
    c.collision_settings.use_self_collision = two; c.collision_settings.self_distance_min = .006; c.point_cache.frame_end = frames+2; sc.frame_end = frames+2
    for f in range(1, frames+1): sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get(); m2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); o2 = bpy.data.objects.new('r', m2); sc.collection.objects.link(o2); sm = o2.modifiers.new('s', 'SMOOTH'); sm.factor = .5; sm.iterations = 1; tr = sum(len(p.vertices)-2 for p in m2.polygons)
    if tr > target: d = o2.modifiers.new('d', 'DECIMATE'); d.ratio = target/tr
    m3 = bpy.data.meshes.new_from_object(o2.evaluated_get(bpy.context.evaluated_depsgraph_get())); bm = bmesh.new(); bm.from_mesh(m3); bm.transform(Matrix.Rotation(-PI/2, 4, 'X')); c0 = sum((v.co for v in bm.verts), Vector())/len(bm.verts); bm.transform(Matrix.Rotation(turn[1], 4, 'Y') @ Matrix.Rotation(turn[0], 4, 'X') @ Matrix.Translation(-c0))
    m = PM(name); m.add(bm, S('#ffffff', PAINT, .04, smooth=75)); return m, .5
def shirt(): return simulate('it_shirt', [(-.27, -.36), (.27, -.36), (.265, .12), (.44, -.02), (.53, .11), (.29, .335), (.10, .37), (.045, .325), (-.045, .325), (-.10, .37), (-.29, .335), (-.53, .11), (-.44, -.02), (-.265, .12)], (0, 3, 6, 7, 8, 11), .036, 22, (330, .5, .3), [(-.24, .33)], 5, 620, puff=.35)
def jeans(): return simulate('it_jeans', [(-.21, .50), (-.225, .30), (-.24, 0), (-.225, -.52), (-.075, -.52), (-.02, .16), (.02, .16), (.075, -.52), (.225, -.52), (.24, 0), (.225, .30), (.21, .50)], (3, 7, 11), .040, 30, (620, .9, -.5), [(.19, .48), (-.05, .5)], 11, 560, puff=.6)
def towel(): return simulate('it_towel', [(-.34, -.55), (.34, -.55), (.34, .55), (-.34, .55)], (), .036, 40, (520, .9, .5), [(-.33, .54)], 5, 560, two=False)
def sock(): return simulate('it_sock', [(-.052, .20), (-.052, -.08), (-.03, -.145), (.03, -.165), (.15, -.165), (.185, -.13), (.17, -.085), (.09, -.065), (.052, -.03), (.052, .20)], (9,), .022, 14, (240, .3, .5), [(-.04, .19)], 6, 220, thick=.022, puff=1.2)

def duck():
    bpy.ops.wm.read_factory_settings(use_empty=True); bm = bmesh.new()
    def egg(r, at, s, rot=(0, 0, 0)): b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=28, v_segments=18, radius=r); M = Matrix.Translation(at) @ Matrix.Rotation(rot[0], 4, 'X') @ Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Diagonal((*s, 1)); b.transform(M); t = bpy.data.meshes.new('t'); b.to_mesh(t); bm.from_mesh(t); b.free()
    egg(.115, (0, .095, .02), (.92, .82, 1.22)); egg(.078, (0, .245, -.075), (1, .98, 1.02)); egg(.06, (0, .175, -.055), (.9, .9, .9)); egg(.045, (0, .15, .155), (.75, .7, 1.25), (-.75, 0, 0))
    for s in (-1, 1): egg(.062, (s*.088, .115, .045), (.42, .78, 1.25), (-.2, 0, s*.15))
    me = bpy.data.meshes.new('duck'); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new('duck', me); bpy.context.scene.collection.objects.link(ob); r = ob.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = .007; s = ob.modifiers.new('s', 'SMOOTH'); s.iterations = 7; s.factor = .6; d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = .06
    m3 = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); bm = bmesh.new(); bm.from_mesh(m3); m = PM('it_duck'); m.add(bm, S('#e8b00c', PAINT, .82, smooth=180)); O = S('#d9560c', PAINT, .8, smooth=180); E = S('#101010', PAINT, .95, smooth=180)
    bk = bmesh.new(); bmesh.ops.create_uvsphere(bk, u_segments=12, v_segments=8, radius=1)
    for v in bk.verts: v.co = Vector((v.co.x*.040, v.co.y*.016+.003*(v.co.z < -.5), v.co.z*.045))
    m.at(0, .232, -.155, rx=.05); m.add(bk, O); m.pop()
    for s_ in (-1, 1): m.ball(.0125, E, s_*.052, .268, -.128, seg=8, rings=6)
    return m, .3

ITEMS = dict(magnet=magnet, ball=ball, link=link, plow=plow, beacon=beacon, parcel=parcel, late=late, shirt=shirt, jeans=jeans, towel=towel, sock=sock, duck=duck)
FREE = ('ball', 'link', 'shirt', 'jeans', 'towel', 'sock', 'duck')          # these have no floor under them
if __name__ == '__main__':
    out = sys.argv[1]; names = sys.argv[2:]; items = []
    for n, f in ITEMS.items():
        if names and n not in names: continue
        m, dist = f(); it = m.finish(rays=40, dist=dist, ground=n not in FREE, strength=1.1 if n in ('shirt', 'jeans', 'towel', 'sock') else 1); lo, hi = it['P'].min(0), it['P'].max(0); items.append(it); print(f'{n:8s} {m.tris():5d} tris  {hi[0]-lo[0]:.2f} x {hi[1]-lo[1]:.2f} x {hi[2]-lo[2]:.2f}  y0 {lo[1]:.2f}')
    if names and os.path.exists(out): import packs; tmp = out+'.part'; write_pack(tmp, items); (h, a), (_, b) = packs.read(out), packs.read(tmp); a.update(b); packs.write(out, h, a); os.remove(tmp)
    else: write_pack(out, items)
