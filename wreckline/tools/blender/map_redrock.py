"""REDROCK models: rocks, railway, water tower, chimney, roadside giants, quarry plant, cactus.
Usage: tools/lock.sh /opt/bvenv/bin/python tools/blender/map_redrock.py public/assets/map_redrock.bin [names...]
Names: rr_*  scenery and set-piece parts (with rr_*_lo above 300 triangles), p_cactus*  the one new prop type.
Origins are at ground centre unless noted. Front = -z."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import props as K
from props import *
from mathutils import noise
K.TILED[LI('rock')] = 9.0; K.TILED[LI('corrugated')] = 3.0
ROCK = lambda c='#a4553c', c2='#d08a5c', g=.04, smooth=24: S(c, MATTE, g, col2=c2, layer=LI('rock'), smooth=smooth)
BANDS = [('#8f4634', '#b87450'), ('#a9583c', '#d69064'), ('#7c3c34', '#a4603f'), ('#b56a48', '#e0a878'), ('#96493a', '#c27c56'), ('#a85a44', '#cf8c66')]
BANDS_ = [ROCK(a, b) for a, b in BANDS]
WOODY = S('#6e5442', MATTE, .1, col2='#3c2c28', layer=LI('planks')); TIMBER = S('#7d5f48', MATTE, .12); TIMBER2 = S('#5e4638', MATTE, .1)
RUST = S('#8a4a30', MATTE, .25); STEEL_ = S('#8f95a8', METAL, .6); DARK = S('#26222e', MATTE, .3); CONCR = S('#a79c94', MATTE, .1, col2='#6c625e', layer=LI('concrete'))
AMBER, RED_, WARMW, CYANG = glow('#ffb52e', .8), glow('#ff4438', .9), glow('#ffe0b0', .75), glow('#29e0ff', .7)
out = []
def D(name, fn, lo=False, rays=30, dist=2.5, strength=.85, ground=True):
    K.LOW = False; m = PM('rr_'+name); fn(m); out.append((m.finish(rays=rays, dist=dist, ground=ground, strength=strength), m.tris()))
    if lo:
        K.LOW = True; m = PM('rr_'+name+'_lo'); fn(m); out.append((m.finish(rays=16, dist=dist, ground=ground, strength=strength), m.tris())); K.LOW = False

# ------------------------------------------------------------------ rock
def band(y, seed=0, h=3.4): return BANDS_[int((y+seed*7.3+2.2*noise.noise(Vector((y*.21, seed*3.1, 0))))/h) % len(BANDS_)]
def fbm(x, y, z, s): return noise.noise(Vector((x*s, y*s, z*s))) + .5*noise.noise(Vector((x*s*2.1, y*s*2.1, z*s*2.1)))
def pillar(m, prof, seg, seed, sx=1.0, sz=1.0, rough=.22, lean=0.0, facets=.35):
    """Rock tower from a (radius, height) profile. Radii wander, so it reads as weathered planes, not as a lathe."""
    if K.LOW: seg = max(6, seg*2//3); prof = [q for i, q in enumerate(prof) if i % 2 == 0 or i == len(prof)-1]
    bm = bmesh.new(); prev = None; rn = random.Random(seed); cut = [1+rn.uniform(-facets, facets)*.5 for _ in range(seg)]
    for i, (r, y) in enumerate(prof):
        if r <= .01: ring = [bm.verts.new((lean*y, y, 0))]
        else:
            ring = []
            for k in range(seg):
                a = 2*PI*k/seg; rr = r*cut[k]*(1+rough*fbm(math.cos(a)*2+seed, y*.12, math.sin(a)*2, 1.0)); ring.append(bm.verts.new((rr*sx*math.cos(a)+lean*y, y+(.12*r*fbm(math.cos(a)*3, seed, math.sin(a)*3, 1.0) if 0 < i < len(prof)-1 else 0), rr*sz*math.sin(a))))
        if prev:
            for k in range(seg):
                j = (k+1) % seg
                if len(ring) == 1: bm.faces.new((prev[j], prev[k], ring[0]))
                else: bm.faces.new((prev[j], prev[k], ring[k], ring[j]))
        prev = ring
    if len(prev) > 1: bm.faces.new(prev[::-1])
    m.add(bm, ROCK(), lambda f: band(f.calc_center_median().y, seed))
def spire_a(m): pillar(m, [(6.2, -1), (5.4, 1.5), (4.0, 3), (4.4, 6), (3.6, 7), (3.9, 10), (3.0, 11.2), (3.3, 14), (2.3, 15), (2.7, 18), (2.0, 19), (2.9, 21), (2.6, 23.4), (.0, 24.6)], 9, 3, rough=.26)
def spire_b(m): pillar(m, [(4.6, -1), (3.6, 1.5), (2.4, 3.2), (2.6, 6), (1.7, 7.4), (1.3, 9.0), (3.4, 9.8), (3.9, 11.6), (3.0, 13.6), (.0, 14.4)], 8, 11, rough=.24, lean=.02)
def spire_c(m): pillar(m, [(15, -2), (12.5, 3), (10.2, 6), (10.6, 13), (9.0, 15), (9.6, 23), (8.2, 25), (8.8, 33), (7.4, 35), (7.7, 41), (.0, 43)], 12, 21, sz=.72, rough=.2)
def butte(m): pillar(m, [(64, -4), (50, 10), (40, 18), (36, 20), (35, 40), (31, 43), (30, 60), (27, 62), (26, 72), (0, 74)], 16, 31, sz=.7, rough=.2, facets=.25)
def mesa(m): pillar(m, [(98, -4), (78, 12), (64, 20), (58, 23), (56, 44), (51, 47), (49, 58), (0, 61)], 18, 47, sz=.55, rough=.2, facets=.22)
def boulder(seed, sx, sy, sz):
    def f(m):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1 if K.LOW else 2, radius=1)
        for v in bm.verts:
            n = v.co.normalized(); k = 1+.34*fbm(n.x+seed, n.y, n.z, 1.3); v.co = Vector((n.x*k*sx, max(-.35, n.y*k)*sy, n.z*k*sz))
        bmesh.ops.dissolve_limit(bm, angle_limit=.22, verts=bm.verts[:], edges=bm.edges[:]); bm.transform(Matrix.Translation((0, sy*.28, 0))); m.add(bm, ROCK(smooth=16), lambda f: band(f.calc_center_median().y*2, seed))
    return f
def arch(m):
    """Natural arch over a road: free opening 34 m wide and 15 m high. Runs along x, road along z."""
    nu, nv = (14, 7) if K.LOW else (24, 10); path = []
    for i in range(nu+1):
        t = i/nu; a = PI*(1-t); x = 25.5*math.cos(a)*(1+.10*math.sin(2*a)); y = -2+24*max(0, math.sin(a))**.72; path.append(Vector((x, y, 3*math.sin(a*2+.6))))
    bm = bmesh.new(); rings = []
    for i, p in enumerate(path):
        t = (path[min(i+1, nu)]-path[max(i-1, 0)]).normalized(); side = Vector((0, 0, 1)); up = side.cross(t).normalized(); e = abs(i/nu-.5)*2; ru = 3.3+3.9*e**2.2; rs = 4.6+4.4*e**2.0
        ring = []
        for k in range(nv):
            b = 2*PI*k/nv; q = p+up*(ru*math.sin(b))+side*(rs*math.cos(b)); f = 1.5*fbm(q.x*.11, q.y*.11, q.z*.11, 1.0); q += (up*math.sin(b)+side*math.cos(b))*f; q.y = q.y if q.y < 2 else 2+round((q.y-2)/1.6)*1.6*.55+(q.y-2)*.45; ring.append(bm.verts.new(q))
        rings.append(ring)
    for i in range(nu):
        for k in range(nv): j = (k+1) % nv; bm.faces.new((rings[i][k], rings[i][j], rings[i+1][j], rings[i+1][k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); m.add(bm, ROCK(), lambda f: band(f.calc_center_median().y, 5))

# ------------------------------------------------------------------ railway
def beam(m, a, b, w, st, h=None):
    """Square timber between two points."""
    a, b = Vector(a), Vector(b); d = (b-a); l = d.length; d.normalize(); q = Vector((0, 1, 0)).rotation_difference(d).to_matrix().to_4x4(); m.push(Matrix.Translation(a) @ q); Mesh.box(m, w, l, h or w, st, skip=('-y', '+y')); m.pop()
BENT_H = 32.0
def bent(m):
    """Timber trestle bent, 32 m tall, legs spread along x. Top at y = 32, 4.6 m wide; foot 15 m wide."""
    W = lambda y: 2.3+(BENT_H-y)*.165; tiers = 4; h = BENT_H/tiers
    for k in (-1, -.34, .34, 1): beam(m, (W(0)*k, -1.5, 0), (W(BENT_H)*k, BENT_H, 0), .55, TIMBER)
    for i in range(tiers+1):
        y = min(BENT_H-.4, i*h+.2)
        if i or not K.LOW:
            Mesh.box(m, 2*W(y)+1.2, .5, .34, TIMBER2, y=y, z=.42)
            if not K.LOW: Mesh.box(m, 2*W(y)+1.2, .5, .34, TIMBER2, y=y, z=-.42)
        if i < tiers:
            y1 = (i+1)*h; beam(m, (-W(y), y+.3, .4), (W(y1), y1, .4), .34, TIMBER2)
            if not K.LOW: beam(m, (W(y), y+.3, -.4), (-W(y1), y1, -.4), .34, TIMBER2)
def deck(m):
    """12 m of bridge deck along z, rail top at y = 0."""
    for x in (-1.5, 1.5): Mesh.box(m, .5, 1.0, 12, TIMBER2, x=x, y=-1.55)
    n = 5 if K.LOW else 10
    for i in range(n): Mesh.box(m, 4.4, .26, 12/n*.55, TIMBER, y=-.52, z=-6+(i+.5)*12/n)
    for x in (-.75, .75): Mesh.box(m, .14, .24, 12, STEEL_, x=x, y=-.26)
    for x in (-2.1, 2.1):
        Mesh.box(m, .16, .3, 12, TIMBER2, x=x, y=-.26); Mesh.box(m, .1, .14, 12, TIMBER, x=x, y=.9)
        if not K.LOW: [Mesh.box(m, .12, 1.1, .12, TIMBER2, x=x, y=-.1, z=z) for z in (-4.5, 0, 4.5)]
def wagon(m):
    """Ore wagon, 8.4 m long along z, wheels on y = 0."""
    b = S('#b0452e', MATTE, .3, col2='#6a3426', layer=LI('corrugated')); fr = S('#2a2632', MATTE, .3)
    m.extrude([(-.8, 1.1), (.8, 1.1), (1.45, 3.0), (-1.45, 3.0)], 7.4, b, axis='z', bevel=.05)
    for z in (-3.72, 3.72): Mesh.box(m, 3.1, .3, .16, fr, y=2.85, z=z); Mesh.box(m, .3, 2.1, .16, fr, x=-.9, y=.95, z=z, rz=.22); Mesh.box(m, .3, 2.1, .16, fr, x=.9, y=.95, z=z, rz=-.22)
    for x in (-1.5, 1.5): Mesh.box(m, .14, .26, 7.6, fr, x=x, y=2.88)
    Mesh.box(m, 1.5, .4, 8.0, fr, y=.72)
    for z in (-2.7, 2.7):
        for x in (-.8, .8): m.cyl(.45, .16, STEEL_, x=x, y=.45, z=z, axis='x', seg=10)
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1 if K.LOW else 2, radius=1)
    for v in bm.verts: n = v.co.copy(); v.co = Vector((n.x*1.3, max(-.05, n.y)*(.75+.5*fbm(n.x*2, 0, n.z*3, 1.2)), n.z*3.5))
    bm.transform(Matrix.Translation((0, 2.85, 0))); m.add(bm, ROCK('#c98a4a', '#f0c070', .1, 10))
def loco(m):
    y_ = S('#e0a02c', MATTE, .5); k = S('#1c1a26', MATTE, .4); m.box(2.5, .5, 9.6, k, y=.75, bevel=.05); m.box(1.9, 1.7, 5.4, y_, y=1.25, z=-1.7, bevel=.14); m.box(2.5, 2.6, 2.5, y_, y=1.25, z=2.5, bevel=.12); m.box(2.8, .18, 2.9, k, y=3.85, z=2.5, bevel=.05)
    for x in (-1.26, 1.26): m.box(.04, .85, 1.5, glow('#ffd9a0', .35), x=x, y=2.7, z=2.5)
    m.box(1.7, .8, .04, glow('#ffd9a0', .3), y=2.75, z=1.24); m.box(1.92, .34, 5.42, k, y=1.7, z=-1.7); m.cyl(.32, .16, glow('#fff0d0', 1.0), y=2.4, z=-4.45, axis='z', seg=10); m.cyl(.2, .7, k, y=2.9, z=-2.6, seg=8)
    m.panel(2.2, .5, S('#f2b21c', MATTE, .3, col2='#15151c', layer=LI('hazard')), y=.75, z=-4.83, uv=(0, .52, 1, .98))
    for z in (-3.3, -1.6, 1.6, 3.3):
        for x in (-.85, .85): m.cyl(.5, .2, STEEL_, x=x, y=.5, z=z, axis='x', seg=10)

# ------------------------------------------------------------------ water tower. Tank origin = middle of its floor.
def tank(m):
    st = S('#d9d2c2', MATTE, .35, col2='#8a4a30', layer=LI('corrugated')); seg = 10 if K.LOW else 18; m.cyl(5.0, 6.6, st, y=0, seg=seg, caps=False); m.cyl(5.2, .5, RUST, y=-.2, seg=seg); m.cyl(5.35, 2.6, S('#a03a2c', MATTE, .4), y=6.6, r2=.5, seg=seg); m.cyl(.45, .9, RUST, y=9.1, seg=8)
    m.cyl(5.9, .16, DARK, y=-.35, seg=seg)
    if not K.LOW:
        for y in (1.6, 4.4): m.cyl(5.05, .16, RUST, y=y, seg=seg, caps=False)
        for i in range(12): a = 2*PI*i/12; Mesh.box(m, .1, 1.1, .1, RUST, x=5.8*math.cos(a), y=-.2, z=5.8*math.sin(a))
        m.neon([(5.82*math.cos(2*PI*i/12), .9, 5.82*math.sin(2*PI*i/12)) for i in range(12)], RUST, .06, close=True)
    m.neon([(5.42*math.cos(2*PI*i/seg), 6.62, 5.42*math.sin(2*PI*i/seg)) for i in range(seg)], RED_, .09, close=True)
LEG_H = 13.0
def leg(m):
    """One leg, foot at the origin, leaning in by 1.6 m over 13 m along -x."""
    beam(m, (0, 0, 0), (-1.6, LEG_H, 0), .55, RUST); m.box(1.5, .7, 1.5, CONCR, y=-.3, bevel=.08); m.box(.9, .25, .9, STEEL_, y=.35)
def brace(m):
    """Cross bracing of one side between two legs 9.6 m apart (x), foot at y 0."""
    A = lambda y, s: (s*(4.8-1.13*y/LEG_H), y, 0)
    for y0, y1 in ((.8, 6.4), (6.8, 12.4)): beam(m, A(y0, -1), A(y1, 1), .16, STEEL_); beam(m, A(y0, 1), A(y1, -1), .16, STEEL_); beam(m, A(y1+.2, -1), A(y1+.2, 1), .3, RUST)
def riser(m): m.cyl(.55, LEG_H, RUST, seg=8, caps=False); m.cyl(.9, .5, CONCR, seg=8)
def wave(m):
    """Front of a flood: a ring of radius 1, crest height 1. Stretched by the set piece."""
    prof = [(.90, 0), (.965, .62), (1.0, .98), (1.022, .5), (1.035, 0)]; n = 52; bm = bmesh.new(); R = []
    for i in range(n): a = 2*PI*i/n; k = 1+.03*math.sin(a*5)+.015*math.sin(a*13); R.append([bm.verts.new((r*k*math.cos(a), y*(1+.22*math.sin(a*7)+.1*math.sin(a*17)), r*k*math.sin(a))) for r, y in prof])
    foam = S('#cfe6f2', MATTE, .7, smooth=80); wat = S('#2f7f9c', WATER, 1, smooth=80)
    for i in range(n):
        for k in range(len(prof)-1): f = bm.faces.new((R[i][k], R[i][k+1], R[(i+1) % n][k+1], R[(i+1) % n][k])); f.material_index = 1 if k in (1, 2) else 0
    bm.normal_update()
    if sum(f.normal.y for f in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    m.add(bm, wat, lambda f: foam if f.material_index == 1 else None)
def pool(m):
    n = 28; pts = [((1+.12*math.sin(5*a)+.07*math.sin(11*a+1))*math.cos(a), 0, (1+.12*math.sin(5*a)+.07*math.sin(11*a+1))*math.sin(a)) for a in [2*PI*i/n for i in range(n)]]; w = S('#1d4a60', WATER, 1)
    for i in range(n): m.raw([(0, 0, 0), pts[(i+1) % n], pts[i]], [(0, 0)]*3, w, (0, 1, 0))

# ------------------------------------------------------------------ chimney: three pieces of 14 m, origins at their feet
def stack(i):
    R = [3.1, 2.65, 2.25, 1.9]
    def f(m):
        br = S('#8a4a3c', MATTE, .08, col2='#5a3a3a', layer=LI('brick')); wh = S('#d8d0cc', MATTE, .15); rd = S('#c23a2e', MATTE, .2); seg = 8 if K.LOW else 14; ink = S('#120c14', MATTE, 0); r0, r1 = R[i], R[i+1]
        L = lambda y: r0+(r1-r0)*y/14
        m.cyl(r0, 14, br, r2=r1, seg=seg, caps=False)
        for y in (0, 13.5): m.cyl(L(y)+.06, .5, ink if not (i == 2 and y > 1) else br, y=y, seg=seg, r2=L(y+.5)+.05)
        if i == 0: m.cyl(3.9, 2.2, CONCR, y=-.4, seg=seg); m.box(2.4, 3.4, 1.4, CONCR, y=0, z=-3.1, bevel=.1); m.box(1.7, 2.6, .1, glow('#ff7a30', .4), y=.2, z=-3.84)
        if i >= 1:
            for y, c in (((9.5, rd), (12, wh)) if i == 1 else ((1, rd), (3.6, wh), (6.2, rd), (8.8, wh))): m.cyl(L(y)+.05, min(2.4, 14-y), c, r2=L(min(14, y+2.4))+.05, y=y, seg=seg, caps=False)
        if i == 2: m.cyl(2.3, 1.1, br, y=12.9, seg=seg, r2=2.5); m.cyl(1.6, .06, ink, y=14.02, seg=seg); [Mesh.box(m, .5, .5, .5, RED_, x=2.35*math.cos(a), y=11.6, z=2.35*math.sin(a)) for a in (0, PI/2, PI, PI*1.5)]
        if not K.LOW:
            for k in range(6): m.box(.6, .08, .3, STEEL_, x=L(k*2.3+.8)+.2, y=k*2.3+.8)
    return f
def rubble(m):
    rn = random.Random(5); br = S('#8a4a3c', MATTE, .08, col2='#5a3a3a', layer=LI('brick'))
    for i in range(11): a = rn.uniform(0, 6.28); r = 3.4*math.sqrt(rn.random()); s = rn.uniform(.4, 1.1); m.at(r*math.cos(a), rn.uniform(-.1, .5)*(1-r/4), r*math.sin(a), rn.uniform(-.5, .5), a, rn.uniform(-.5, .5)); m.box(s*1.4, s*.7, s, br); m.pop()

# ------------------------------------------------------------------ roadside giants
def lizard(m):
    """Concrete horned lizard, 36 m nose to tail (nose at -z), belly 5 m up: you drive under it, side to side, between the legs."""
    sk = S('#5f8f6a', MATTE, .2, col2='#3c5a48', layer=LI('concrete'), smooth=50); be = S('#c9b98a', MATTE, .15, col2='#8a7a5c', layer=LI('concrete'), smooth=50); hn = S('#d8a45c', MATTE, .25); nu, nv = (12, 7) if K.LOW else (22, 10)
    ax = [(-18.4, 7.2, .5, .4), (-17.4, 7.2, 1.7, 1.0), (-15.0, 7.7, 2.7, 1.9), (-12.2, 8.0, 2.9, 2.3), (-10.0, 7.8, 2.2, 1.9), (-7.0, 7.9, 3.4, 2.4), (-2.0, 8.3, 4.6, 3.1), (3.0, 8.0, 4.3, 2.9), (7.0, 7.4, 2.9, 2.2), (10.5, 6.2, 1.8, 1.5), (14.0, 4.2, 1.2, 1.0), (17.0, 2.4, .8, .7), (19.5, 1.6, .15, .15)]
    def at(t):
        q = t*(len(ax)-1); i = min(len(ax)-2, int(q)); f = q-i; f = f*f*(3-2*f); return [ax[i][k]+(ax[i+1][k]-ax[i][k])*f for k in range(4)]
    def P(u, v): z, y, rx, ry = at(u); a = v*2*PI; return (rx*math.cos(a)+(1.6*math.sin((z-7)*.28) if z > 7 else 0), y+ry*math.sin(a)*(1 if math.sin(a) > 0 else .72), z)
    m.grid(P, nu, nv, sk, lambda f: be if f.normal.y < -.35 else sk)
    for s in (-1, 1):
        for z, k in ((-7.4, -1), (4.6, 1)):
            m.tube([(s*2.6, 8.0, z), (s*6.6, 8.6, z+k*1.2), (s*7.4, 4.2, z-k*.4), (s*7.6, .5, z)], 1.0, sk, seg=8, r2=.85); m.box(3.0, .8, 3.4, sk, x=s*7.9, y=0, z=z-.7, bevel=.2)
            for q in (-.9, 0, .9): m.cyl(.32, 1.6, hn, x=s*7.9+q, y=.4, z=z-2.4, r2=.02, axis='y', seg=5, rx=-1.35)
        m.ball(1.0, sk, s*2.3, 9.2, -14.6, seg=8, rings=5); m.ball(.72, AMBER, s*2.75, 9.35, -15.1, seg=8, rings=5); m.box(.14, 1.0, .16, S('#120c10', MATTE, .6), x=s*3.25, y=8.9, z=-15.55, ry=s*.75)
        for i in range(3): m.cyl(.42, 2.0, hn, x=s*(1.2+i*.75), y=9.3-i*.55, z=-11.0+i*.25, r2=.02, seg=6, rx=.9, rz=-s*.35)
        for i in range(5): m.cyl(.45, 1.5, hn, x=s*(3.3+.9*math.sin(i*.72)), y=8.9+.4*math.sin(i*.72), z=-6+i*2.5, r2=.02, seg=4, rz=-s*1.0, caps=False)
    for i in range(9): z, y, rx, ry = at((3.4+i)/12.5); m.cyl(.5, 1.6-.09*i, hn, y=y+ry-.25, z=z, r2=.02, seg=5)
    m.box(4.6, .16, .12, S('#3a1420', MATTE, .4), y=6.75, z=-17.6); m.tube([(0, 7.0, -18.2), (0, 6.7, -20.4), (.7, 6.9, -21.8)], .22, glow('#ff4a5a', .6), seg=5, r2=.08)
def spanner(m):
    """Giant spanner standing in the ground, 19 m."""
    c = S('#aab2c6', METAL, .7, smooth=30); pts = [(-1.25, 0), (1.25, 0), (1.05, 11.5), (2.7, 13.2), (3.4, 15.8), (2.6, 18.6), (1.3, 19.4), (1.15, 16.4), (0, 15.4), (-1.15, 16.4), (-1.3, 19.4), (-2.6, 18.6), (-3.4, 15.8), (-2.7, 13.2), (-1.05, 11.5)]
    m.extrude(pts, 1.1, c, axis='z', bevel=.16); m.extrude([(-.65, 2.2), (.65, 2.2), (.55, 11), (-.55, 11)], 1.26, S('#c23a2e', MATTE, .5), axis='z', bevel=.05); m.box(5.2, 1.0, 3.2, CONCR, y=-.2, bevel=.15)
    for s in (-1, 1):
        for q in (-1, 1): m.neon([(q*.95, 1.6, s*.68), (q*.8, 11.4, s*.68), (q*2.55, 13.4, s*.68), (q*3.15, 15.8, s*.68), (q*2.4, 18.3, s*.68), (q*1.45, 18.9, s*.68)], RED_, .07)
def motelsign(m):
    """Roadside sign of the motel, 17 m, readable from both sides (+z and -z). Letters are added by the map."""
    p = S('#c23a50', MATTE, .5); t = S('#1f8f92', MATTE, .5); cr = S('#f2e6cc', MATTE, .4)
    for x in (-3.2, 2.6): m.box(.5, 9 if x < 0 else 14.5, .5, STEEL_, x=x)
    m.box(12.4, 4.3, .8, t, y=5.4, bevel=.12); m.box(12.9, .3, 1.0, cr, y=5.2, bevel=.05); m.box(12.9, .3, 1.0, cr, y=9.6, bevel=.05)
    m.extrude([(-6.6, 10.4), (3.4, 10.4), (6.9, 13.4), (4.6, 13.9), (-5.2, 13.4)], .7, p, axis='z', bevel=.1); m.box(6.2, 1.5, .7, cr, x=1.2, y=3.4, bevel=.1)
    for s in (-1, 1):
        z = s*.52; m.neon([(-5.9, 5.75, z), (5.9, 5.75, z), (5.9, 9.35, z), (-5.9, 9.35, z)], AMBER, .06, close=True)
        for i in range(11): a = PI*2*i/11; r = 1.9 if i % 2 else 1.25; m.bar((2.6, 15.6, z*.3), (2.6+r*math.cos(a), 15.6+r*math.sin(a), z*.3), .07, AMBER if i % 2 else RED_)
        m.neon([(-7.0, 11.9, z), (-9.4, 9.0, z), (-9.4, 3.2, z), (-6.0, 1.9, z)], RED_, .11); m.neon([(-7.3, 3.1, z), (-6.0, 1.9, z), (-7.5, .9, z)], RED_, .11)
        for i in range(6): m.box(.26, .26, .2, WARMW, x=-9.75, y=8.8-i*1.0, z=z)
    m.ball(.5, RED_, 2.6, 15.6, 0, seg=8, rings=5)

# ------------------------------------------------------------------ industry
def lattice(m, w0, w1, y0, y1, n, st, t=.14):
    P = lambda k, y: ((w0+(w1-w0)*(y-y0)/(y1-y0))/2*(1 if k in (0, 1) else -1), y, (w0+(w1-w0)*(y-y0)/(y1-y0))/2*(1 if k in (0, 3) else -1))
    for k in range(4): beam(m, P(k, y0), P(k, y1), t*1.7, st)
    if K.LOW: n = max(2, n//2)
    for i in range(n):
        a, b = y0+(y1-y0)*i/n, y0+(y1-y0)*(i+1)/n
        for k in range(4): beam(m, P(k, a), P((k+1) % 4, b), t, st) if (i+k) % 2 else beam(m, P((k+1) % 4, a), P(k, b), t, st)
def mast(m):
    r = S('#c23a2e', MATTE, .3); w = S('#d9d4dc', MATTE, .3); lattice(m, 3.0, 2.4, 0, 14, 4, r); lattice(m, 2.4, 1.8, 14, 28, 4, w); lattice(m, 1.8, 1.2, 28, 42, 5, r); m.cyl(.12, 8, w, y=42, seg=5); m.box(4.4, .8, 4.4, CONCR, y=-.3)
    for s, y in ((-1, 22), (1, 25.5), (-1, 33)): m.cyl(1.1, .5, w, x=s*1.6, y=y, z=.6, axis='z', r2=.9, seg=7)
def headframe(m):
    """Winding tower of the mine, 17 m, stands astride the portal road (z)."""
    for s in (-1, 1):
        beam(m, (s*4.2, 0, 2.5), (s*1.5, 15, 0), .6, TIMBER); beam(m, (s*4.2, 0, -8), (s*1.5, 15, -.6), .6, TIMBER); beam(m, (s*3.3, 5, 1.7), (s*3.3, 5, -5.3), .36, TIMBER2); beam(m, (s*2.4, 10, .85), (s*2.4, 10, -2.95), .36, TIMBER2)
        m.neon([(s*.35, 15.9+1.7*math.cos(2*PI*i/10), 1.7*math.sin(2*PI*i/10)) for i in range(10)], STEEL_, .12, close=True)
    for y, w in ((6.6, 6.4), (11, 4.8), (15, 4.2)): Mesh.box(m, w, .45, .45, TIMBER2, y=y, z=.6)
    for i in range(6): a = 2*PI*i/6; m.bar((0, 15.9, 0), (0, 15.9+1.6*math.cos(a), 1.6*math.sin(a)), .06, STEEL_)
    m.box(5.0, .3, 4.0, RUST, y=17.9, rx=.1); beam(m, (-1.6, 15, 0), (-1.6, 18, 0), .25, TIMBER2); beam(m, (1.6, 15, 0), (1.6, 18, 0), .25, TIMBER2)
def crusher(m):
    """Gravel plant: hopper house on legs and a long conveyor (towards +x) that ends 11 m up over a heap."""
    y_ = S('#d9912c', MATTE, .35, col2='#7a4a2c', layer=LI('corrugated')); g = S('#4c4a5a', MATTE, .3)
    for x in (-2.6, 2.6):
        for z in (-2.4, 2.4): Mesh.box(m, .5, 6, .5, g, x=x, z=z)
    m.box(6.4, 5.2, 6, y_, y=6, bevel=.1); m.cyl(2.6, 2.6, g, y=3.4, r2=3.6, seg=4, phase=PI/4, caps=False); m.box(7.2, .3, 6.8, g, y=11.2, bevel=.04); m.box(3.6, 2.2, 3, y_, y=11.5, bevel=.08); m.box(2.2, 1.0, .06, glow('#ffc070', .5), y=8.3, z=-3.03); m.box(1.2, .9, .06, glow('#ffc070', .5), x=1.0, y=12.2, z=-1.53)
    beam(m, (2.5, 5.0, 0), (24, 11.4, 0), 1.6, g, .5); beam(m, (2.5, 6.2, .85), (24, 12.6, .85), .14, y_); beam(m, (2.5, 6.2, -.85), (24, 12.6, -.85), .14, y_)
    if not K.LOW:
        for i in range(8): x = 3.5+i*2.8; y = 5.3+(x-2.5)*.298; beam(m, (x, y, .85), (x, y+1.2, .85), .12, y_); beam(m, (x, y, -.85), (x, y+1.2, -.85), .12, y_)
    for x in (11, 19): y = 4.7+(x-2.5)*.298; beam(m, (x, 0, 1.8), (x, y, .5), .3, g); beam(m, (x, 0, -1.8), (x, y, -.5), .3, g)
    bm = bmesh.new(); bmesh.ops.create_cone(bm, segments=8 if K.LOW else 14, radius1=9, radius2=.4, depth=8.6, cap_ends=True); bm.transform(Matrix.Translation((25, 4.2, 0)) @ Matrix.Rotation(-PI/2, 4, 'X'))
    for v in bm.verts: v.co.x += .7*fbm(v.co.x, v.co.y, v.co.z, .3); v.co.z += .7*fbm(v.co.z, v.co.x, 1, .3)
    m.add(bm, S('#a88a78', MATTE, .05, col2='#6a5550', layer=LI('sand')))
def floodtower(m):
    g = S('#5a5a6c', MATTE, .4); lattice(m, 1.6, 1.0, 0, 17, 4, g, .1); m.box(6.4, 3.6, .3, g, y=16.6, bevel=.05)
    for i in range(4):
        for j in range(2): m.box(1.2, 1.2, .3, glow('#e6f0ff', .8), x=-2.3+i*1.53, y=17+j*1.6, z=-.24, rx=.25)
    m.box(2.4, .6, 2.4, CONCR, y=-.2)
def windpump(m):
    g = S('#8f95a8', MATTE, .5); lattice(m, 2.6, .5, 0, 10, 4, g, .09); n = 7 if K.LOW else 11
    for i in range(n):
        a = 2*PI*i/n; m.at(0, 10.4, -.6, rz=a); m.box(.5, 1.7, .04, S('#b8bccb' if i % 3 else '#c23a2e', MATTE, .5), y=.55, ry=.5); m.pop()
    m.cyl(.3, .4, g, y=10.4, z=-.6, axis='z', seg=8); m.box(.1, .12, 3, g, y=10.4, z=1); m.box(.05, 1.4, 1.6, S('#c23a2e', MATTE, .5), y=9.75, z=2.6)
def digger(m):
    """Quarry shovel, 13 m to the top of the boom. Faces -z."""
    y_ = S('#e8a020', MATTE, .45); k = S('#1f1d2a', MATTE, .35)
    for s in (-1, 1): m.extrude([(-4.2, .3), (4.2, .3), (4.9, 1.1), (4.2, 2.1), (-4.2, 2.1), (-4.9, 1.1)], 1.5, k, axis='x', bevel=.1, x=s*2.6)
    m.cyl(1.8, .7, k, y=1.9, seg=12); m.box(5.8, 3.4, 6.8, y_, y=2.6, z=1.6, bevel=.25); m.box(2.2, 2.6, 2.6, y_, x=-1.7, y=2.9, z=-2.6, bevel=.12); m.box(1.7, 1.5, .06, glow('#ffd9a0', .4), x=-1.7, y=3.7, z=-3.93); m.box(5.9, .6, 6.9, k, y=3.6, z=1.6)
    beam(m, (.9, 4.6, -1.8), (.9, 12.6, -8.6), 1.1, y_, 1.4); beam(m, (.9, 12.6, -8.6), (.9, 5.4, -12.8), .8, y_, 1.0); beam(m, (.9, 7.2, -1.2), (.9, 10.6, -7.6), .4, STEEL_)
    m.at(.9, 3.0, -13.0, rx=.5); m.box(2.6, 2.4, 2.4, k, bevel=.2)
    for x in (-1, -.35, .35, 1): m.cyl(.18, .9, STEEL_, x=x, y=-.2, z=-1.3, r2=.03, seg=4, rx=-1.4)
    m.pop(); m.cyl(.16, .1, glow('#ff8a20', 1), x=2.2, y=6.05, z=3, seg=8)
def portal(m):
    """Mine portal: heavy timber frame round a 13 m wide, 6.6 m high mouth. Front = -z."""
    for s in (-1, 1): Mesh.box(m, 1.0, 7.0, 1.0, TIMBER, x=s*7.1); beam(m, (s*7.1, 4.6, -.2), (s*4.2, 7.0, -.2), .7, TIMBER2); Mesh.box(m, .9, 6.6, .9, TIMBER2, x=s*7.0, z=2.4); m.cyl(.16, .4, AMBER, x=s*5.4, y=6.3, z=-.75, seg=6)
    Mesh.box(m, 17, 1.2, 1.2, TIMBER, y=7.0); Mesh.box(m, 16, .5, 1.6, TIMBER2, y=8.2, z=.3); Mesh.box(m, 15.4, 1.0, 1.0, TIMBER2, y=7.0, z=2.4); m.box(9.2, 2.1, .3, WOODY, y=8.9, z=-.3, bevel=.04)

# ------------------------------------------------------------------ cactus, the one prop that no other district has
def cactus():
    p = Prop('cactus', .03, seed=9); g = S('#4f8a5c', MATTE, .25, smooth=60); d = S('#3a6a4a', MATTE, .2); fl = glow('#ff6a8a', .35); inn = S('#a8d08a', MATTE, .3)
    def rib(m, path, r, seg=8):
        m.tube(path, r, g, seg=seg, r2=r*.86); m.ball(r*.86, g, *path[-1], seg=seg, rings=4)
        if not K.LOW:
            for k in range(0, seg, 2): a = 2*PI*k/seg; m.tube([(x+math.cos(a)*r*.97, y, z+math.sin(a)*r*.97) for x, y, z in path[-2:]], .035, d, seg=3)
    a = p.k(); rib(a, [(0, 0, 0), (0, 1.5, 0)], .40); b = p.k(); rib(b, [(0, 1.5, 0), (0, 3.7, 0)], .38); c = p.k(); rib(c, [(.3, 1.5, 0), (1.0, 1.6, 0), (1.15, 2.1, 0), (1.15, 3.0, 0)], .24, 7); e = p.k(); rib(e, [(-.3, 1.0, 0), (-.95, 1.05, .1), (-1.1, 1.5, .1), (-1.1, 2.2, .1)], .22, 7)
    b.ball(.13, fl, .1, 4.08, 0, seg=5, rings=3); c.ball(.10, fl, 1.15, 3.28, 0, seg=5, rings=3); a.torn.cyl(.36, .02, inn, y=1.48, seg=8); b.torn.cyl(.36, .02, inn, y=1.5, seg=8); return p

ALL = dict(spire_a=(spire_a, 1), spire_b=(spire_b, 0), spire_c=(spire_c, 1), butte=(butte, 0), mesa=(mesa, 0), boulder_a=(boulder(1, 2.6, 2.0, 2.2), 0), boulder_b=(boulder(5, 1.7, 1.5, 1.4), 0), boulder_c=(boulder(9, 4.6, 3.6, 3.8), 1), arch=(arch, 1),
    bent=(bent, 1), deck=(deck, 1), wagon=(wagon, 1), loco=(loco, 1), tank=(tank, 1), leg=(leg, 0), brace=(brace, 0), riser=(riser, 0), wave=(wave, 0), pool=(pool, 0), stack_a=(stack(0), 1), stack_b=(stack(1), 1), stack_c=(stack(2), 1), rubble=(rubble, 0),
    lizard=(lizard, 1), spanner=(spanner, 1), motelsign=(motelsign, 1), mast=(mast, 1), headframe=(headframe, 1), crusher=(crusher, 1), floodtower=(floodtower, 1), windpump=(windpump, 1), digger=(digger, 1), portal=(portal, 0))
NOGROUND = {'wave', 'pool', 'deck', 'tank', 'stack_b', 'stack_c'}
if __name__ == '__main__':
    path = sys.argv[1]; names = sys.argv[2:]
    for n, (f, lo) in ALL.items():
        if names and n not in names: continue
        big = n in ('spire_c', 'butte', 'mesa', 'arch'); D(n, f, bool(lo), dist=9 if big else 3 if n.startswith('spire') else 2.2, ground=n not in NOGROUND)
    items = [i for i, _ in out]
    if not names or 'cactus' in names: it, t = cactus().out(); K.LOW = True; q, l = cactus().low(); K.LOW = False; items += it+[q]; print('cactus', t, 'lo', l, 'pieces', len(it)-1)
    for it, t in out: lo, hi = it['P'].min(0), it['P'].max(0); print(f"{it['name']:20s} {t:5d} tris  {hi[0]-lo[0]:.1f} x {hi[1]-lo[1]:.1f} x {hi[2]-lo[2]:.1f}  y0 {lo[1]:.1f}")
    write_pack(path, items)
