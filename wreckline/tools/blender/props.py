"""Builds every breakable prop, the loose debris and the tower crane.
Usage: /opt/bvenv/bin/python tools/blender/props.py public/assets/props.bin [names...]

Each prop is made of pieces. The whole mesh 'p_<type>' is all pieces together with its origin at ground centre.
Broken pieces 'p_<type>_k0..' are the same shapes, bent and with torn faces added, with their origin at the piece centre
and their rest offset in meta.off. The FRONT of a prop faces -z (that is where its heading points)."""
import sys, os, math, random; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wl import *
CUTOUT, WATER, FOLIAGE, FLAG = 11, 12, 13, 14
# texture layers come from the same table as src/render/layers.ts. Rebuild this pack when the atlases are rearranged.
LAY = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'textures', 'layers.json')))
def LI(layer): return LAY[layer]['index']
def RC(layer, rect): r = LAY[layer]['rects'][rect]; return (r['u0'], r['v0'], r['u1'], r['v1'])
TILED = {LI('concrete'): 3.0, LI('planks'): 2.4, LI('brick'): 1.6}   # metres per repeat, projected straight onto the faces
PI = math.pi
def lerp(a, b, t): return a + (b-a)*t
def sin(a): return math.sin(a)
def cos(a): return math.cos(a)

LOW = False   # building the cheap version (far view, shadows, reflections): fewer sides, no bevels, no tiny parts
class PM(Mesh):
    def box(m, w, h, d, st, x=0, y=0, z=0, bevel=0.0, **k):
        if LOW:
            bevel = 0; k.pop('cuts', None)
            if st.kind != GLOW and sorted((w, h, d))[1] < .055: return m
            if 'skip' not in k and not k.get('rx') and not k.get('rz'): k['skip'] = ('-y',)      # nobody sees the underside from afar
        return Mesh.box(m, w, h, d, st, x, y, z, bevel, **k)
    def cyl(m, r, h, st, x=0, y=0, z=0, r2=None, seg=12, bevel=0.0, **k):
        if LOW: seg = 4 if seg <= 6 else max(5, round(seg*.55)); bevel = 0; k.pop('rings', None)
        if LOW and st.kind != GLOW and max(r, r2 or 0, h) < .13: return m
        if LOW and k.get('axis', 'y') == 'y' and k.get('caps', True) and not k.get('rx') and not k.get('rz'):
            k['caps'] = False; R_ = r if r2 is None else r2; ph = k.get('phase', 0)
            if R_ > .06 and st.kind != GLOW: m.raw([(x+R_*cos(ph+2*PI*i/seg), y+h, z+R_*sin(ph+2*PI*i/seg)) for i in range(seg)][::-1], [(0, 0)]*seg, st)
        return Mesh.cyl(m, r, h, st, x, y, z, r2, seg, bevel, **k)
    def ball(m, r, st, x=0, y=0, z=0, seg=10, rings=7, ico=0, **k):
        if LOW: seg = max(4, round(seg*.55)); rings = max(2 if r < .13 else 3, round(rings*.55)); ico = max(1, ico-1) if ico else 0
        return Mesh.ball(m, r, st, x, y, z, seg, rings, ico=ico, **k)
    def tube(m, path, r, st, seg=6, caps=True, r2=None):
        if LOW:
            seg = 3; caps = False
            if r < .03 and st.kind != GLOW: return m
        return Mesh.tube(m, path, r, st, seg, caps, r2)
    def grid(m, fn, nu, nv, st, *a, **k):
        if LOW: nu = max(3, round(nu*.55)) if nu > 3 else nu
        return Mesh.grid(m, fn, nu, nv, st, *a, **k)
    def extrude(m, pts, depth, st, axis='x', bevel=0.0, **k): return Mesh.extrude(m, pts, depth, st, axis, 0 if LOW else bevel, **k)
    def raw(m, pts, uvs, st, nrm=None):
        """One flat convex polygon with texture coordinates. nrm overrides the lighting normal (leaf cards)."""
        P = [m.mat @ Vector(p) for p in pts]; n = Vector(nrm).normalized() if nrm else (P[1]-P[0]).cross(P[2]-P[0]).normalized()
        for i in range(1, len(P)-1):
            for k in (0, i, i+1):
                m.P.append(tuple(P[k])); m.N.append(tuple(n)); m.C.append(st.col); m.M.append((st.kind, int(st.gloss*255), int(st.glow*255), m.part))
                m.C2.append((*st.col2, st.layer)); m.UV.append(tuple(uvs[k]))
        return m
    def panel(m, w, h, st, x=0, y=0, z=0, rx=0, ry=0, rz=0, uv=(0, 0, 1, 1), two=False):
        """Flat card facing -z with its base at y. uv = left, bottom, right, top as seen from the front."""
        u0, v0, u1, v1 = uv; m.at(x, y, z, rx, ry, rz); a, b = w/2, h
        m.raw([(-a, 0, 0), (-a, b, 0), (a, b, 0), (a, 0, 0)], [(u1, v0), (u1, v1), (u0, v1), (u0, v0)], st)
        if two: m.raw([(a, 0, .004), (a, b, .004), (-a, b, .004), (-a, 0, .004)], [(u1, v0), (u1, v1), (u0, v1), (u0, v0)], st)
        m.pop(); return m
    def finish(m, ao=True, rays=40, dist=1.2, ground=True, strength=1.0, seed=1):
        """Like the kit, but occlusion is sampled a little way in from each corner, so big faces whose corners sit under trim stay lit."""
        for i, c in enumerate(m.C2):
            t = TILED.get(c[3])
            if t: p, n = m.P[i], m.N[i]; a = max(range(3), key=lambda k: abs(n[k])); m.UV[i] = ((p[0] if a != 0 else p[2])/t, (p[1] if a != 1 else p[2])/t)
        out = Mesh.finish(m, ao=False); P, N, I = out['P'], out['N'], out['I'].reshape(-1, 3); nv = len(P)
        cen = P[I].mean(1); acc = np.zeros((nv, 3)); cnt = np.zeros(nv)
        for k in range(3): np.add.at(acc, I[:, k], cen); np.add.at(cnt, I[:, k], 1)
        mid = acc/np.maximum(cnt, 1)[:, None]; d = mid-P; L = np.linalg.norm(d, axis=1, keepdims=True); S_ = P + d*np.minimum(.30, .16/np.maximum(L, 1e-6))
        verts = [Vector(p) for p in P.tolist()]; faces = I.tolist()
        if ground:
            y0 = float(P[:, 1].min())-.001; b = nv; Z = 60; verts += [Vector((-Z, y0, -Z)), Vector((Z, y0, -Z)), Vector((Z, y0, Z)), Vector((-Z, y0, Z))]; faces += [[b, b+2, b+1], [b, b+3, b+2]]
        tree = BVHTree.FromPolygons(verts, faces); dirs = []
        for k in range(rays): u = (k+.5)/rays; ph = k*2.399963; r = math.sqrt(u); dirs.append((r*math.cos(ph), r*math.sin(ph), math.sqrt(1-u)))
        A = np.full(nv, 255, np.uint8); cache = {}
        for i in range(nv):
            n = Vector(N[i].tolist()).normalized(); p = S_[i]; key = (*np.round(p, 2).tolist(), round(n.x, 1), round(n.y, 1), round(n.z, 1))
            if key in cache: A[i] = cache[key]; continue
            t = n.orthogonal().normalized(); q = n.cross(t); o = Vector(p.tolist())+n*.006; occ = 0.0
            for e in dirs:
                h = tree.ray_cast(o, t*e[0]+q*e[1]+n*e[2], dist)
                if h[0] is not None: occ += 1-(h[3]/dist)*.8
            A[i] = cache[key] = int(255*max(.26, min(1, 1-strength*occ/rays)))
        out['A'] = A; return out
    def card(m, w, h, st, x=0, y=0, z=0, ry=0, rx=0, uv=(0, 0, 1, 1), up=.96):
        """Leaf card seen from both sides, base at y, lit mostly from above."""
        u0, v0, u1, v1 = uv; m.at(x, y, z, rx, ry); a = w/2; R3 = m.mat.to_3x3(); P = [(-a, 0, 0), (-a, h, 0), (a, h, 0), (a, 0, 0)]; U = [(u1, v0), (u1, v1), (u0, v1), (u0, v0)]
        for s_, q, u in ((-1, P, U), (1, P[::-1], U[::-1])): n = R3 @ Vector((0, 0, s_)); m.raw(q, u, st, (n.x*(1-up), n.y*(1-up)+up, n.z*(1-up)))
        m.pop(); return m
    def bar(m, a, b, t, st, seg=4, r2=None): return m.tube([a, b], t, st, seg=seg, r2=r2)
    def neon(m, path, st, r=.028, close=False):
        if close: path = list(path) + [path[0]]
        return m.tube(path, r, st, seg=4, caps=False)
    def bulbs(m, pts, st, r=.05):
        for p in pts: m.ball(r, st, *p, seg=5, rings=3)
        return m

class Prop:
    def __init__(p, name, warp=.0, seed=1, **meta): p.name = name; p.w = PM('p_'+name); p.K = []; p.warp = warp; p.seed = seed; p.meta = meta
    def k(p, whole=True, warp=None):
        """New piece. whole=False: only exists once broken."""
        a = PM('k'); a.whole = whole; a.warp = p.warp if warp is None else warp; a.torn = PM('t'); p.K.append(a); return a
    def low(p):
        W = PM(f'p_{p.name}_lo')
        for a in p.K:
            if a.whole: W.merge(a)
        W.merge(p.w); return W.finish(rays=20, dist=1.0), W.tris()
    def out(p, rays=34):
        W = PM('p_'+p.name)
        for a in p.K:
            if a.whole: W.merge(a)
        W.merge(p.w); W.meta = dict(p.meta, k=len(p.K)); items = [W.finish(rays=rays, dist=1.0)]
        for i, a in enumerate(p.K):
            B = PM(f'p_{p.name}_k{i}'); B.merge(a); B.merge(a.torn); bend(B, a.warp, p.seed*7+i); items.append(recentre(B, rays))
        return items, W.tris()

def recentre(B, rays=24, **meta):
    lo = [min(v[i] for v in B.P) for i in range(3)]; hi = [max(v[i] for v in B.P) for i in range(3)]; c = [(a+b)/2 for a, b in zip(lo, hi)]
    B.P = [(v[0]-c[0], v[1]-c[1], v[2]-c[2]) for v in B.P]; B.meta = dict(off=[round(v, 3) for v in c], **meta)
    return B.finish(rays=max(12, rays//2), dist=.6, ground=False, strength=.8)

def bend(m, amp, seed):
    """Crumple: a smooth random warp so broken metal is visibly bent."""
    if amp <= 0: return
    r = random.Random(seed); W = [[r.uniform(1.2, 3.2) for _ in range(3)] + [r.uniform(0, 6.28)] for _ in range(3)]
    m.P = [tuple(v[i] + amp*(sin(W[i][0]*v[0]+W[i][1]*v[1]+W[i][2]*v[2]+W[i][3])) for i in range(3)) for v in m.P]

def shards(p, bmfn, st, cut, seeds, colfn=None, warp=0.0):
    """Solid that breaks into chunks: one Voronoi cell per seed point, with rough fill on the broken faces."""
    bm = bmfn(); p.w.add(bm, st, colfn); out = []
    for i, s in enumerate(seeds):
        bm = bmfn(); s = Vector(s)
        for j, t in enumerate(seeds):
            if i == j: continue
            t = Vector(t); n = (t-s).normalized()
            r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=(s+t)/2, plane_no=n, clear_outer=True)
            es = [e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
            if es:
                f = bmesh.ops.edgenet_fill(bm, edges=es, mat_nr=1, use_smooth=False)
                for g in f['faces']: g.material_index = 1
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        a = p.k(whole=False, warp=warp); a.add(bm, st, lambda f: cut if f.material_index == 1 else (colfn(f) if colfn else None)); out.append(a)
    return out

def bm_box(w, h, d, bevel=0.0, taper=None, prof=None, cuts=None):
    """Box with base at y=0 as a bmesh. prof: list of (half depth, y) extruded along x instead."""
    def f():
        bm = bmesh.new()
        if prof:
            pts = [(z, y) for z, y in prof] + [(-z, y) for z, y in reversed(prof)]
            A = [bm.verts.new((-w/2, y, z)) for z, y in pts]; B = [bm.verts.new((w/2, y, z)) for z, y in pts]; n = len(pts)
            for i in range(n): j = (i+1) % n; bm.faces.new((A[i], A[j], B[j], B[i]))
            bm.faces.new(A[::-1]); bm.faces.new(B)
        else:
            bmesh.ops.create_cube(bm, size=1)
            for v in bm.verts:
                v.co = Vector((v.co.x*w, (v.co.y+.5)*h, v.co.z*d))
                if taper and v.co.y > h*.5: v.co.x *= taper[0]; v.co.z *= taper[1]
        for axis, n in enumerate(cuts or ()):
            for i in range(1, n):
                q = [0, 0, 0]; q[axis] = (i/n - (0 if axis == 1 else .5))*(w, h, d)[axis]; no = [0, 0, 0]; no[axis] = 1
                bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=q, plane_no=no)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel and not LOW:
            bm.normal_update(); es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .4]
            bmesh.ops.bevel(bm, geom=es, offset=bevel, segments=1, affect='EDGES', clamp_overlap=True)
        return bm
    return f

# ------------------------------------------------------------------------------------------------ palette
S = Style
def paint(c, g=.45): return S(c, MATTE, g)
def glow(c, k=.7): return S(c, GLOW, .5, k)
TINT = S('#ffffff', PAINT, .75)                      # takes the colour given to props.add()
ORANGE = paint('#ff6414'); WHITE = paint('#f1efe6'); RED = paint('#e3202c', .6); YELLOW = paint('#ffc21a', .55); BLUE = paint('#1f63e0', .6)
TEAL = paint('#14a59b', .5); PINK = paint('#ff4f9a', .5); GREEN = paint('#23a552', .5); INK = paint('#1b1826', .35); GREY = paint('#6d6880', .3)
STRIP = glow('#fff6e0', .17); RSTRIP = glow('#ff4a34', .16); YSTRIP = glow('#ffc53a', .15)  # reflective tape: reads from far away, does not bloom
SODIUM = glow('#ffa24a', .95); WARM = glow('#ffd08a', .8); COOL = glow('#dcecff', .95); NCYAN = glow('#29e0ff', .75); NMAG = glow('#ff2e9a', .8)
NGREEN = glow('#5dff8c', .7); NAMBER = glow('#ffb52e', .75); NRED = glow('#ff3b36', .8)
AD = lambda g=.26: S('#ffffff', SCREEN, .3, g, layer=LI('billboards')); POST = lambda g=.15: S('#ffffff', SCREEN, .3, g, layer=LI('posters')); NEONT = lambda g=.42: S('#ffffff', SCREEN, .3, g, layer=LI('neon')); LEAVES = S('#ffffff', CUTOUT, .1, .10, layer=LI('foliage'))
STEEL = S('#9b99ab', METAL, .6); DSTEEL = S('#5c5a6c', METAL, .5); CHROME = S('#e2dfee', METAL, .9); GOLD = S('#ffc65a', METAL, .85); RUST = S('#8a4a2c', MATTE, .12)
IRON = paint('#2c2a3a', .45); TORN = S('#c3c0d2', METAL, .7, smooth=5)
CONC = S('#a59eac', MATTE, .1, col2='#6d6474', layer=LI('concrete')); CONCIN = S('#c4bab4', MATTE, 0, smooth=5); BRICK = S('#a4492f', MATTE, .08, col2='#6a6068', layer=LI('brick'))
WOOD = S('#c98744', MATTE, .18, col2='#b77539', layer=LI('planks')); WOOD2 = S('#a66531', MATTE, .16, col2='#935528', layer=LI('planks')); WOODIN = S('#f0c283', MATTE, .05, smooth=5); BARK = S('#5e4334', MATTE, .05, smooth=60)
TYRE = S('#24202c', RUBBER, .2, smooth=50); GLASS_ = S('#24405c', GLASS, 1.0); LITG = S('#6fc4e8', GLOW, .9, .075); PLASTIC = paint('#34303f', .35)
def leaf(c, sway=.3): return S(c, FOLIAGE, .12, sway, smooth=180)
def stripes(a, b, n, w=.5, axis=0, phase=0.0, slant=0.0):
    """Colour function: bands along an axis."""
    return lambda f: (a if (((f.calc_center_median()[axis]+slant*f.calc_center_median()[1]) / w + phase) % 1.0) < n else b)

def canopy(m, w, h, x, y, z, seed, rect='tree', n=4):
    """Leaf cards crossing each other, plus tilted ones on top so it is full from every side and from above."""
    r = random.Random(seed); a0 = r.uniform(0, PI); uv = RC('foliage', rect); k = 2 if LOW else n
    for i in range(k): u = uv if i % 2 else (uv[2], uv[1], uv[0], uv[3]); m.card(w*r.uniform(.9, 1.06), h*r.uniform(.9, 1.06), LEAVES, x+r.uniform(-.06, .06)*w, y-h*.5, z+r.uniform(-.06, .06)*w, ry=a0+i*PI/k, rx=r.uniform(-.10, .10), uv=u)
    for s_ in (-1, 1): m.at(x, y+h*.04, z, ry=a0+.4); m.card(w*.66, h*.52, LEAVES, 0, -h*.02, s_*h*.05, rx=s_*.85, uv=uv, up=1); m.pop()

# ------------------------------------------------------------------------------------------------ small street furniture
def cone():
    p = Prop('cone', .02); a = p.k(); s = 10
    a.box(.56, .06, .56, INK, bevel=.02)
    def fr(m, y0, y1, st, caps=False): r = lambda y: lerp(.215, .045, y/.88); m.cyl(r(y0), y1-y0, st, y=y0+.05, r2=r(y1), seg=s, caps=caps)
    fr(a, 0, .22, ORANGE); fr(a, .22, .40, STRIP); b = p.k(); fr(b, .40, .52, ORANGE); fr(b, .52, .66, STRIP); fr(b, .66, .88, ORANGE); b.cyl(.045, .02, ORANGE, y=.92, r2=.03, seg=s)
    a.torn.cyl(.135, .005, S('#8d2c05'), y=.45, seg=s); b.torn.cyl(.135, .005, S('#8d2c05'), y=.44, seg=s)
    return p

def barrier():
    p = Prop('barrier'); w = 2.1; prof = [(.36, 0), (.36, .20), (.17, .50), (.13, .98)]
    oran = S('#ff5a10', MATTE, .5, smooth=20); wht = S('#f6f3ea', MATTE, .5, smooth=20)
    col = lambda f: oran if (int((f.calc_center_median().x+w/2)/(w/4)) % 2 == 0) else wht
    bm = bm_box(w, 0, 0, prof=prof, cuts=(4, 1, 1), bevel=0)
    shards(p, bm, oran, S('#ffb27a', MATTE, .2, smooth=5), [(-.8, .3, .05), (-.35, .75, -.05), (.1, .25, .08), (.45, .8, 0), (.85, .3, -.06)], col, warp=.02)
    for sx in (-1, 1):
        for i in range(2): p.w.panel(.34, .11, STRIP, x=sx*(.27+.52*i), y=.62, z=-.182, rx=.083)
    a = p.k(); a.box(.17, .1, .13, INK, y=.98, bevel=.02); a.cyl(.10, .055, NAMBER, y=1.18, z=-.0, axis='z', seg=10, bevel=.01); LOW or a.cyl(.12, .03, INK, y=1.18, axis='z', z=.01, seg=10)
    return p

def barrel():
    p = Prop('barrel', .035); r, h, s = .37, 1.08, 12; red = S('#e62a1e', MATTE, .6, smooth=50); yel = S('#ffc21a', MATTE, .6, smooth=50)
    a = p.k(); b = p.k(); c = p.k()
    a.cyl(r, .30, red, seg=s, caps=False); a.cyl(r+.025, .05, red, y=.30, seg=s); a.cyl(r, .19, yel, y=.35, seg=s, caps=False)
    b.cyl(r, .19, yel, y=.54, seg=s, caps=False); b.cyl(r+.025, .05, red, y=.73, seg=s); b.cyl(r, .24, red, y=.78, seg=s, caps=False)
    c.cyl(r+.02, .05, red, y=1.02, seg=s); c.cyl(.06, .04, STEEL, x=.18, y=1.07, seg=6); c.cyl(.045, .04, STEEL, x=-.2, y=1.07, z=.05, seg=6)
    for m, sg in ((a, 1), (b, -1)):   # hazard diamond split across the tear, both sides
        for q in (1, -1):
            z = -q*(r+.012); t = [(-.2, .54, z), (0, .54+sg*-.2, z), (.2, .54, z)]
            m.raw(t if (sg*q < 0) else t[::-1], [(0, 0)]*3, glow('#fff0d0', .20)); t = [(-.115, .54, z*1.01), (0, .54+sg*-.115, z*1.01), (.115, .54, z*1.01)]
            m.raw(t if (sg*q < 0) else t[::-1], [(0, 0)]*3, glow('#ff3a1e', .24))
    blk = S('#2a1512', MATTE, .1); a.torn.cyl(r*.98, .01, blk, y=.44, seg=s); b.torn.cyl(r*.98, .01, blk, y=.62, seg=s)
    return p

def bin_():
    p = Prop('bin', .03); r = .34; a = p.k(); b = p.k(); c = p.k(); s = 12; g = S('#1f8f6a', MATTE, .5, smooth=50); g2 = S('#157052', MATTE, .5, smooth=50)
    a.cyl(r+.02, .07, INK, seg=s); a.cyl(r*.94, .42, g, y=.07, r2=r, seg=s, caps=False); b.cyl(r, .10, STRIP, y=.49, seg=s, caps=False); b.cyl(r, .24, g, y=.59, r2=r*1.03, seg=s, caps=False)
    for i in range(6): t = 2*PI*i/6+.26; a.box(.04, .40, .03, g2, x=cos(t)*r*.98, y=.08, z=sin(t)*r*.98, ry=-t+PI/2)
    c.cyl(r*1.09, .06, INK, y=.83, seg=s); c.cyl(r*1.06, .20, g, y=.89, r2=.16, seg=s, caps=True); c.box(.34, .13, .1, INK, y=.90, z=-.28, rx=-.5); c.cyl(.05, .05, YELLOW, y=1.08, seg=6)
    a.torn.cyl(r*.95, .02, INK, y=.45, seg=s); b.torn.cyl(r*.95, .02, INK, y=.52, seg=s); b.torn.ball(.26, S('#d9d4e6', MATTE, .3), y=.62, seg=6, rings=4, jitter=.25, seed=3)
    return p

def dumpster():
    p = Prop('dumpster', .05); w, d = 2.3, 1.35; dark = S('#c4c4c4', PAINT, .7)
    f = p.k(); bk = p.k(); l1 = p.k(); l2 = p.k(); u = p.k()
    f.box(w, .92, .10, TINT, y=.22, z=-d/2+.05, bevel=.02); f.box(w+.06, .10, .16, dark, y=1.06, z=-d/2+.03, bevel=.02); f.box(.09, .92, d/2, TINT, x=-w/2+.045, y=.22, z=-d/4+.05); f.box(.09, .92, d/2, TINT, x=w/2-.045, y=.22, z=-d/4+.05)
    for x in (-.84, -.42, 0, .42, .84): f.box(.09, .78, .06, dark, x=x, y=.26, z=-d/2-.02)
    for sx in (-1, 1): f.box(.5, .1, .015, STRIP, x=sx*.63, y=.92, z=-d/2-.056); f.box(.2, .16, .34, INK, x=sx*(w/2+.07), y=.60, z=-.1, bevel=.03)
    bk.box(w, 1.28, .10, TINT, y=.22, z=d/2-.05, bevel=.02); bk.box(.09, 1.1, d/2, TINT, x=-w/2+.045, y=.22, z=d/4); bk.box(.09, 1.1, d/2, TINT, x=w/2-.045, y=.22, z=d/4); bk.box(w+.06, .08, .12, dark, y=1.48, z=d/2-.03)
    for m, x, op in ((l1, -.57, .0), (l2, .57, .22)): m.at(x, 1.50, d/2-.02, rx=.262-op); m.box(1.12, .07, d+.12, INK, z=-d/2-.03, bevel=.03); m.box(.8, .05, .9, PLASTIC, y=.06, z=-d/2); m.pop()
    u.box(w-.1, .08, d-.1, dark, y=.18); u.ball(.42, S('#2a2538', MATTE, .6), x=.45, y=1.12, seg=7, rings=5, sy=.7, jitter=.14, seed=4); u.ball(.36, S('#d8d4e2', MATTE, .5), x=.0, y=1.02, z=-.1, seg=7, rings=5, sy=.7, jitter=.14, seed=5)
    for sx in (-1, 1):
        for sz in (-1, 1): u.cyl(.11, .08, TYRE, x=sx*.95, y=.11, z=sz*.48, axis='x', seg=8)
    return p

def hydrant():
    p = Prop('hydrant', .02); y = S('#ff2d22', MATTE, .7, smooth=50); w = S('#ffd23a', MATTE, .7, smooth=50); s = 10
    a = p.k(); b = p.k(); a.cyl(.25, .08, IRON, seg=s); a.cyl(.17, .34, y, y=.08, seg=s, caps=False); a.cyl(.21, .07, y, y=.36, seg=s, bevel=.015); a.cyl(.172, .07, STRIP, y=.2, seg=s, caps=False)
    b.cyl(.175, .30, y, y=.43, seg=s, caps=False); b.cyl(.22, .07, w, y=.72, seg=s, bevel=.015); b.ball(.19, w, y=.79, seg=s, rings=5, sy=.85); b.cyl(.05, .09, w, y=.93, seg=5)
    b.cyl(.09, .54, w, y=.58, axis='x', seg=8, bevel=.015); b.cyl(.11, .16, w, y=.55, z=-.21, axis='z', seg=8, bevel=.015); b.cyl(.05, .05, IRON, y=.55, z=-.3, axis='z', seg=5)
    a.torn.cyl(.15, .01, INK, y=.425, seg=s); b.torn.cyl(.15, .01, INK, y=.425, seg=s)
    return p

def bench():
    p = Prop('bench', .01); w = 2.0; a = p.k(); b = p.k(); c = p.k(); d = p.k()
    for m, sx in ((c, -1), (d, 1)):
        x = sx*.8; m.box(.07, .46, .07, IRON, x=x, z=-.24, bevel=.0); m.box(.07, .46, .07, IRON, x=x, z=.22); m.box(.08, .06, .62, IRON, x=x, y=.42, z=0); m.bar((x, .44, .24), (x, .98, .38), .04, IRON); m.bar((x, .66, .27), (x, .66, -.26), .035, IRON); m.bar((x, .66, -.26), (x, .44, -.26), .035, IRON)
    for i in range(4): (a if i < 2 else b).box(w, .055, .125, WOOD if i % 2 else WOOD2, y=.485, z=-.24+i*.145, bevel=0)
    for i in range(3): b.box(w, .115, .05, WOOD if i % 2 == 0 else WOOD2, y=.60+i*.145, z=.275+i*.036, rx=.25)
    b.box(.42, .06, .012, YSTRIP, y=.925, z=.322, rx=.25)
    return p

def bollard():
    p = Prop('bollard', .015); a = p.k(); b = p.k(); s = 9; y = S('#ffb81c', MATTE, .6, smooth=50); k = S('#1d1a28', MATTE, .5, smooth=50)
    a.cyl(.19, .05, IRON, seg=s); a.cyl(.125, .25, y, y=.05, seg=s, caps=False); a.cyl(.125, .18, k, y=.30, seg=s, caps=False); b.cyl(.125, .18, y, y=.48, seg=s, caps=False); b.cyl(.127, .13, STRIP, y=.66, seg=s, caps=False)
    if LOW: b.cyl(.13, .34, y, y=.70, seg=s, caps=False); b.cyl(.14, .08, NAMBER, y=.92, seg=s, caps=False); b.ball(.14, y, y=1.0, seg=8, rings=5, sy=.4); return p
    b.cyl(.125, .13, k, y=.79, seg=s, caps=False); b.cyl(.14, .05, NAMBER, y=.92, seg=s, caps=False); b.ball(.14, y, y=.97, seg=s, rings=4, sy=.5)
    a.torn.cyl(.11, .01, TORN, y=.475, seg=s); b.torn.cyl(.11, .01, TORN, y=.475, seg=s)
    return p

def planter():
    p = Prop('planter'); w, h, d = 1.9, .62, .85; st = S('#b9a99c', MATTE, .15)
    ch = shards(p, bm_box(w, h, d, bevel=.05, taper=(1.06, 1.12)), st, CONCIN, [(-.65, .3, .1), (.0, .25, -.25), (.1, .35, .3), (.7, .3, 0)])
    p.w.box(w*.94, .03, d*.92, S('#3a2820'), y=h-.01); p.w.box(w*1.075, .07, d*1.15, TEAL, y=.40, bevel=0)
    a = p.k(); b = p.k()
    canopy(a, 1.15, .95, -.44, h+.36, 0, 3, 'bush'); canopy(b, 1.2, 1.05, .44, h+.40, .02, 5, 'bush')
    return p

def bush():
    p = Prop('bush'); a = p.k(); b = p.k(); c = p.k()
    canopy(a, 1.9, 1.2, -.42, .56, .05, 3, 'bush', 4); canopy(b, 1.8, 1.35, .40, .62, -.05, 6, 'bush', 4); c.card(.9, .7, LEAVES, -.6, -.02, -.45, ry=-.6, uv=RC('foliage', 'grass_tuft')); c.card(1.2, .9, LEAVES, 0, -.02, -.62, uv=RC('foliage', 'grass_tuft')); c.card(1.0, .8, LEAVES, .5, -.02, -.55, ry=1.0, uv=RC('foliage', 'agave'))
    return p

def crate():
    p = Prop('crate', .01); h = 1.12; t = .055
    if LOW:
        a = p.k(); a.box(h, h, h, WOOD); q0 = [(0, 0)]*4
        for i in range(4):
            a.at(0, 0, 0, ry=i*PI/2); a.panel(h-.3, h-.3, S('#5e3818', MATTE, .1), y=.15, z=-h/2-.006); a.at(0, h/2, 0, rz=.785).panel(1.0, .13, WOOD2, y=-.065, z=-h/2-.012).pop()
            if i % 2 == 0: a.panel(.40, .24, glow('#ff7a28', .16), y=h/2-.12, z=-h/2-.018)
            a.pop()
        return p
    t = .055; ins = S('#8a5629', MATTE, .1); r = random.Random(2)
    def side(m, ry, st):
        m.at(0, h/2, 0, ry=ry); m.box(h-.06, h-.06, .035, ins, y=-(h-.06)/2, z=-h/2+.05)
        for x in (-1, 1): m.box(.15, h, t, st, x=x*(h/2-.075), y=-h/2, z=-h/2+t/2-.005)
        for y in (-h/2, h/2-.15): m.box(h-.3, .15, t, st, y=y, z=-h/2+t/2)
        m.box(.13, 1.02, t*.8, WOOD2, y=-.51, z=-h/2+t/2+.002, rz=0) if False else m.at(0, 0, -h/2+t/2, rz=.785).box(1.05, .13, t*.8, WOOD2, y=-.065).pop()
        m.pop()
    for i in range(4): side(p.k(), i*PI/2, WOOD)
    a = p.k()
    for i in range(5): a.box(h, .05, .205, WOOD if i % 2 else WOOD2, y=h-.03, z=-h/2+.115+i*.222)
    a.box(.12, .03, h*.9, WOOD, x=-.38, y=h+.02); a.box(.12, .03, h*.9, WOOD, x=.38, y=h+.02)
    for q in range(2): m = p.K[q*2]; m.at(0, h/2, 0, ry=q*PI).box(.40, .24, .01, glow('#ff7a28', .16), y=-.12+.0, z=-h/2-.014).pop()
    return p

def pallet():
    p = Prop('pallet', .01); r = random.Random(3)
    if LOW:
        a = p.k()
        for j in range(4): a.at(0, j*.17, 0, ry=r.uniform(-.12, .12)); a.box(1.35, .034, 1.17, (WOOD, WOOD2)[j % 2], y=.134); a.box(1.2, .11, 1.1, S('#4a2c18', MATTE), y=.02, skip=('+y', '-y')); a.pop()
        return p
    for j in range(4):
        m = p.k(); m.at(r.uniform(-.05, .05), j*.17, r.uniform(-.05, .05), ry=r.uniform(-.12, .12)); st = (WOOD, WOOD2)[j % 2]
        for i in range(5): m.box(1.35, .032, .17, st, y=.135, z=-.5+i*.25)
        for i in range(3): m.box(.11, .11, 1.18, WOOD2, x=-.6+i*.6, y=.026)
        for i in (0, 2): m.box(1.35, .026, .14, st, z=-.5+i*.5)
        m.pop()
    p.w.box(.5, .4, .012, YSTRIP, y=.13, z=-.62) if False else None
    return p

def pipe_stack():
    p = Prop('pipe_stack', 0); r, L, s = .27, 3.1, 10; cols = ['#ff7a1c', '#ff7a1c', '#14a59b', '#14a59b', '#ff7a1c', '#ffc21a']; n = 0
    for row, cnt in enumerate((3, 2, 1)):
        for i in range(cnt):
            m = p.k(); x = (i-(cnt-1)/2)*r*2.04; y = r+row*r*1.76; st = S(cols[n], MATTE, .55, smooth=50); inn = S('#33222a', MATTE, .1, smooth=50); n += 1
            if LOW:
                m.cyl(r*1.05, L, st, x=x, y=y, axis='z', seg=11, caps=False)
                for sg in (-1, 1): c_ = [(x+cos(k*PI/3)*r, y+sin(k*PI/3)*r, sg*L/2) for k in range(6)]; m.raw(c_ if sg > 0 else c_[::-1], [(0, 0)]*6, inn)
                continue
            m.cyl(r, L, st, x=x, y=y, axis='z', seg=s, caps=False)
            m.cyl(r*1.14, .22, S(mixc(cols[n-1], '#ffffff', .25), MATTE, .5, smooth=50), x=x, y=y, z=-L/2+.11, axis='z', seg=s, caps=False)
            for sg in (-1, 1):   # rim and dark inside
                z = sg*L/2; ro = r*1.14 if sg < 0 else r
                m.at(x, y, z)
                bm = bmesh.new(); A = [bm.verts.new((cos(2*PI*k/s)*ro, sin(2*PI*k/s)*ro, 0)) for k in range(s)]; B = [bm.verts.new((cos(2*PI*k/s)*r*.8, sin(2*PI*k/s)*r*.8, 0)) for k in range(s)]
                C = None
                for k in range(s):
                    q = (k+1) % s; f = [(A[k], B[k], B[q], A[q])]
                    for g in f: bm.faces.new(g if sg < 0 else g[::-1])
                bm.faces.new(B if sg > 0 else B[::-1]); m.add(bm, st, lambda f: inn if len(f.verts) > 4 else st); m.pop()
    for z in (-.9, .9):
        for sx in (-1, 1): p.w.box(.14, .2, .16, WOOD, x=sx*(.27*3.04+.1), z=z)
    p.w.box(1.7, .03, .06, YELLOW, y=.02, z=-.9); p.w.box(1.7, .03, .06, YELLOW, y=.02, z=.9)
    return p

def lathe(m, prof, seg, st, colfn=None, x=0, y=0, z=0, axis='y', close=True):
    """Ring profile [(r, h)..] spun round an axis."""
    n = len(prof); pr = prof + [prof[0]] if close else prof
    def f(u, v):
        i = min(int(v*(len(pr)-1)+1e-6), len(pr)-2); t = v*(len(pr)-1)-i; r = lerp(pr[i][0], pr[i+1][0], t); h = lerp(pr[i][1], pr[i+1][1], t); a = u*2*PI
        return (r*cos(a), h, -r*sin(a)) if axis == 'y' else ((h, r*cos(a), r*sin(a)) if axis == 'x' else (r*cos(a), r*sin(a), h))
    m.at(x, y, z).grid(f, seg, len(pr)-1, st, colfn, flip=(axis != 'y')).pop()

def tyre_stack():
    p = Prop('tyre_stack'); r, w = .43, .25; rd = S('#e3202c', RUBBER, .35, smooth=50); wh = S('#f3f0e8', RUBBER, .35, smooth=50); rn = random.Random(5)
    for i in range(5):
        m = p.k(); st = rd if i % 2 == 0 else wh; bl = TYRE
        if LOW: m.cyl(r, w-.03, st, y=i*w+.015, seg=11, caps=(i == 4)); continue
        lathe(m, [(r*.58, .02), (r*.9, 0), (r, w*.5), (r*.9, w), (r*.58, w-.02)], 12, bl, lambda f, st=st: st if (f.normal.x**2+f.normal.z**2) > .5 else None, x=rn.uniform(-.03, .03), y=i*w, z=rn.uniform(-.03, .03))
    return p

def cafe_chair():
    p = Prop('cafe_chair', .02); a = p.k(); b = p.k(); st = S('#ff3d7a', MATTE, .6)
    a.box(.52, .05, .50, st, y=.50, bevel=.015)
    for x in (-1, 1):
        for z in (-1, 1): a.bar((x*.21, .51, z*.2), (x*.27, 0, z*.26), .024, CHROME)
        b.bar((x*.22, .52, .22), (x*.235, 1.05, .32), .026, CHROME)
    b.box(.50, .30, .04, st, y=.76, z=.285, rx=.18, bevel=.012); b.box(.50, .05, .02, STRIP, y=.99, z=.29, rx=.18)
    return p

def table_umbrella():
    p = Prop('table_umbrella', .02); a = p.k(); b = p.k(); c = p.k(); d = p.k(); cA = S('#ff2f6d', MATTE, .3, smooth=10); cB = S('#fff1dc', MATTE, .3, smooth=10); n = 10
    d.cyl(.30, .07, IRON, seg=10, bevel=.02); d.cyl(.045, .70, STEEL, y=.07, seg=6); a.cyl(.56, .05, S('#f3efe6', MATTE, .6, smooth=30), y=.77, seg=14, bevel=.012); a.cyl(.09, .13, S('#ffd23a', GLOW, .5, .5), x=.2, y=.82, z=-.12, seg=6); a.cyl(.06, .15, TEAL, x=-.22, y=.82, z=.1, r2=.045, seg=6)
    b.cyl(.035, 1.9, WHITE, y=.82, seg=6)
    # canopy: cone with a hanging valance, inside faces too
    for i in range(n):
        t0, t1 = 2*PI*i/n, 2*PI*(i+1)/n; R, y0, y1, yv = 1.48, 2.18, 2.78, 2.0; st = cA if i % 2 == 0 else cB; m = c if i < n//2 else b
        A = (cos(t0)*R, y0, sin(t0)*R); B = (cos(t1)*R, y0, sin(t1)*R); T = (0, y1, 0); A2 = (A[0], yv, A[2]); B2 = (B[0], yv, B[2]); q = [(0, 0)]*4
        m.raw([A, T, B], q, st); m.raw([A2, A, B, B2], q, st); inn = S(mixc(st.col, '#3a2030', .35), MATTE, .1); m.raw([B, T, A], q, inn); m.raw([B2, B, A, A2], q, inn)
        m.ball(.05, WARM, cos(t0)*R, yv-.03, sin(t0)*R, seg=4, rings=2)
    b.ball(.07, cA, y=2.82, seg=6, rings=4)
    return p

# ------------------------------------------------------------------------------------------------ poles and signs
def pole(m, r0, r1, y0, y1, st, seg=8, x=0, z=0): m.cyl(r0, y1-y0, st, x=x, y=y0, z=z, r2=r1, seg=seg, caps=False)
POLE = S('#6a6a92', MATTE, .6, smooth=50)

def lamp_(name, arms):
    p = Prop(name, .06); base = p.k(warp=.02); lo = p.k(); up = p.k(); H = 8.0
    base.box(.56, .10, .56, CONC, bevel=.03); base.cyl(.24, .62, POLE, y=.10, r2=.19, seg=8, bevel=0); base.cyl(.21, .05, POLE, y=.72, seg=8); base.box(.16, .30, .03, IRON, y=.26, z=-.225)
    pole(lo, .16, .135, .77, 4.2, POLE); lo.cyl(.168, .16, STRIP, y=1.35, r2=.166, seg=8, caps=False); lo.cyl(.165, .10, RSTRIP, y=1.62, r2=.163, seg=8, caps=False)
    pole(up, .135, .095, 4.2, H, POLE); up.ball(.12, POLE, y=H, seg=8, rings=4)
    for m, y in ((lo, 4.19), (up, 4.21)): m.torn.cyl(.13, .01, TORN, y=y, seg=8)
    for i, s in enumerate(arms):
        a = p.k(); a.tube([(0, H-.35, 0), (0, H+.18, s*.42), (0, H+.42, s*1.15), (0, H+.46, s*1.95)], .062, POLE, seg=6); a.bar((0, H-.9, 0), (0, H+.3, s*.9), .03, POLE)
        a.at(0, H+.36, s*2.5, rx=s*-.05); a.box(.50, .17, 1.25, S('#3a3a52', MATTE, .6), bevel=.05, taper=(.72, .86)); a.box(.40, .05, 1.0, SODIUM, y=-.045, bevel=.02); a.ball(.17, SODIUM, y=-.02, z=s*.12, seg=8, rings=4, sy=.75); a.pop()
    return p
def lamp(): return lamp_('lamp', (-1,))
def lamp_double(): return lamp_('lamp_double', (-1, 1))

LENS = {'r': '#ff3428', 'a': '#ffb224', 'g': '#38ff9a'}
def signal(m, x, y, z, s=1.0, back=True):
    """Three-lamp signal head facing -z, top at y+1.25."""
    m.at(x, y, z, s=s); m.box(.44, 1.28, .26, S('#24222f', MATTE, .5), bevel=.04)
    if back: m.box(.64, 1.48, .03, S('#17151f', MATTE, .4), y=-.10, z=.05); m.box(.66, .05, .035, YSTRIP, y=1.38, z=.05); m.box(.66, .05, .035, YSTRIP, y=-.12, z=.05)
    for i, k in enumerate('gar'):
        cy = .23+i*.41; m.cyl(.145, .05, S(mixc(LENS[k], '#08060c', .62), MATTE, .9), y=cy, z=-.14, axis='z', seg=10)
        if LOW: continue
        m.grid(lambda u, v, cy=cy: (.175*cos(lerp(-.2, PI+.2, u)), cy+.175*sin(lerp(-.2, PI+.2, u)), lerp(-.13, -.34, v)), 6, 1, S('#24222f', MATTE, .4), flip=True)
        m.grid(lambda u, v, cy=cy: (.172*cos(lerp(-.2, PI+.2, u)), cy+.172*sin(lerp(-.2, PI+.2, u)), lerp(-.13, -.34, v)), 6, 1, INK)
    m.pop()

def trafficlight():
    """Pole on the kerb, mast arm toward +x (over the road for drivers coming from the front, driving on the right)."""
    p = Prop('trafficlight', .06, heads=[[5.1, 5.617, -.05, 1.12], [0, 2.939, -.30, .92]]); b = p.k(warp=.02); lo = p.k(); up = p.k(); h1 = p.k(warp=.03); h2 = p.k(warp=.03); YP = S('#ffb81c', MATTE, .55, smooth=50)
    b.box(.60, .10, .60, CONC, bevel=.03); b.cyl(.24, .5, YP, y=.10, r2=.18, seg=8); b.box(.42, .9, .30, S('#4f5570', MATTE, .5), x=-.33, y=.12, bevel=.03); b.box(.2, .1, .02, NGREEN, x=-.33, y=.78, z=-.16)
    pole(lo, .155, .14, .6, 3.3, YP); lo.cyl(.165, .16, STRIP, y=1.3, seg=8, caps=False); pole(up, .14, .11, 3.3, 6.35, YP); up.ball(.12, YP, y=6.35, seg=8, rings=4)
    up.tube([(0, 6.0, 0), (2.6, 6.28, 0), (5.7, 6.35, 0)], .095, YP, seg=6, r2=.06); up.bar((0, 5.2, 0), (1.6, 6.14, 0), .04, YP)
    for m in (lo, up): m.torn.cyl(.13, .01, TORN, y=3.3, seg=8)
    signal(h1, 5.1, 4.9, -.05, 1.12); h1.box(.08, .3, .08, YP, x=5.1, y=6.2); signal(h2, 0, 2.35, -.30, .92, back=False); h2.box(.1, .1, .25, YP, y=2.9, z=-.12)
    return p

def octagon(m, r, z, st, y, face=-1, phase=PI/8):
    pts = [(r*cos(phase+k*PI/4), y+r*sin(phase+k*PI/4), z) for k in range(8)]; m.raw(pts[::-1] if face < 0 else pts, [(0, 0)]*8, st)

def letters(m, s, x, y, z, h, st, t=.2):
    """Chunky block capitals from bars, facing -z, centred on x. Cheap and unmistakably ours."""
    F = {'S': [(0,1,1,1),(0,.5,0,1),(0,.5,1,.5),(1,0,1,.5),(0,0,1,0)], 'T': [(0,1,1,1),(.5,0,.5,1)], 'O': [(0,0,0,1),(1,0,1,1),(0,1,1,1),(0,0,1,0)], 'P': [(0,0,0,1),(0,1,1,1),(1,.5,1,1),(0,.5,1,.5)],
         'E': [(0,0,0,1),(0,1,1,1),(0,.5,.8,.5),(0,0,1,0)], 'N': [(0,0,0,1),(1,0,1,1),(0,1,1,0)], 'D': [(0,0,0,1),(0,1,.8,.9),(.8,.9,1,.5),(1,.5,.8,.1),(.8,.1,0,0)], 'U': [(0,0,0,1),(1,0,1,1),(0,0,1,0)],
         'L': [(0,0,0,1),(0,0,1,0)], 'I': [(.5,0,.5,1)], 'K': [(0,0,0,1),(0,.5,1,1),(0,.5,1,0)], 'R': [(0,0,0,1),(0,1,1,1),(1,.5,1,1),(0,.5,1,.5),(.4,.5,1,0)], 'A': [(0,0,.5,1),(.5,1,1,0),(.2,.4,.8,.4)],
         'M': [(0,0,0,1),(1,0,1,1),(0,1,.5,.4),(.5,.4,1,1)], 'H': [(0,0,0,1),(1,0,1,1),(0,.5,1,.5)], 'C': [(0,0,0,1),(0,1,1,1),(0,0,1,0)], 'F': [(0,0,0,1),(0,1,1,1),(0,.5,.8,.5)], 'G': [(0,0,0,1),(0,1,1,1),(0,0,1,0),(1,0,1,.45),(.5,.45,1,.45)], 'Z': [(0,1,1,1),(1,1,0,0),(0,0,1,0)], 'Y': [(0,1,.5,.5),(1,1,.5,.5),(.5,.5,.5,0)], 'V': [(0,1,.5,0),(1,1,.5,0)], '9': [(0,.5,0,1),(0,1,1,1),(1,0,1,1),(0,.5,1,.5),(0,0,1,0)], 'W': [(0,1,.2,0),(.2,0,.5,.6),(.5,.6,.8,0),(.8,0,1,1)]}
    w = h*.62; gap = w*1.42; n = len(s); th = h*t/2
    for i, ch in enumerate(s):
        x0 = x + (n-1)/2*gap - i*gap + w/2     # the viewer's left is +x
        for a, b, c, d in F.get(ch, []):
            A = Vector((x0-a*w, y+b*h, z)); B = Vector((x0-c*w, y+d*h, z)); D = (B-A).normalized(); N = Vector((-D.y, D.x, 0))*th; A = A-D*th; B = B+D*th
            q = [A-N, B-N, B+N, A+N]; nn = (q[1]-q[0]).cross(q[2]-q[0]); m.raw(q if nn.z < 0 else q[::-1], [(0, 0)]*4, st)

def sign_stop():
    p = Prop('sign_stop', .05); a = p.k(warp=.09); b = p.k(); c = p.k(warp=.0); y = 2.55
    c.cyl(.14, .08, CONC, seg=8); pole(b, .05, .05, .05, 1.5, STEEL, 6); b.cyl(.058, .30, STRIP, y=1.0, seg=6, caps=False); pole(a, .05, .05, 1.5, 2.95, STEEL, 6)
    a.panel(1.22, 1.22, POST(.22), y=y-.61, z=-.075, uv=RC('posters', 'sign_dontstop')); octagon(a, .60, -.055, STEEL, y, 1); a.panel(.86, .2, POST(.18), y=y-.86, z=-.07, uv=RC('posters', 'plate_wrecked'))
    return p

def sign_arrow():
    p = Prop('sign_arrow', .04); a = p.k(); b = p.k(); c = p.k(warp=.02); d = p.k(warp=.02); w, h, y = 2.3, .95, .95
    for m, sx in ((a, -1), (b, 1)):
        m.box(w/2, h, .07, S('#17141f', MATTE, .5), x=sx*w/4, y=y); m.panel(w/2, h, S('#8d93a8', MATTE, .35), x=sx*w/4, y=y, z=.037, ry=PI); [m.box(w/2, .09, .05, S('#666c82', MATTE, .35), x=sx*w/4, y=y+q, z=.06) for q in (.16, .70) if not LOW]; m.box(w/2, .05, .09, YELLOW, x=sx*w/4, y=y+h-.02); m.box(w/2, .05, .09, YELLOW, x=sx*w/4, y=y-.03)
    for i in range(4):   # chevrons pointing to the driver's right (-x)
        x0 = .86-i*.56; m = b if x0 > .1 else a; t = .27
        for s in (1, -1): q = [(x0+t, y+h/2+s*.40, -.04), (x0, y+h/2+s*.40, -.04), (x0-.36, y+h/2, -.04), (x0-.36+t, y+h/2, -.04)]; m.raw(q[::-1] if s > 0 else q, [(0, 0)]*4, glow('#ffb21f', .27))
    for m, sx in ((c, -1), (d, 1)): m.box(.10, 1.95, .10, STEEL, x=sx*.8, z=.06); m.bar((sx*.8, 1.1, .1), (sx*.8, 0, .55), .035, STEEL)
    return p

def parking_meter():
    p = Prop('parking_meter', .02); a = p.k(); b = p.k(); st = S('#37508f', MATTE, .6, smooth=50)
    b.cyl(.13, .05, IRON, seg=8); b.cyl(.045, 1.05, STEEL, y=.05, seg=6, caps=False); b.cyl(.054, .10, STRIP, y=.72, seg=6, caps=False); a.box(.30, .36, .22, st, y=1.10, bevel=.04); a.cyl(.15, .22, st, y=1.46, axis='z', seg=10, bevel=.02)
    a.cyl(.115, .02, glow('#8dfff0', .5), y=1.47, z=-.115, axis='z', seg=10); a.box(.03, .10, .02, INK, y=1.47, z=-.13, rz=.6); a.box(.16, .035, .02, INK, y=1.28, z=-.115); a.box(.16, .06, .02, NRED, y=1.17, z=-.115)
    return p

def mailbox():
    p = Prop('mailbox', .035); a = p.k(); b = p.k(); c = p.k(warp=.01); st = S('#ff7a18', MATTE, .6, smooth=40); w = .68
    for sx in (-1, 1):
        for sz in (-1, 1): c.box(.08, .22, .08, IRON, x=sx*.24, z=sz*.22)
    b.box(w, .55, .60, st, y=.20, bevel=.02); b.box(w+.015, .12, .615, STRIP, y=.42)
    pts = [(-.30, 0), (-.30, .38)] + [(-.30*cos(t), .38+.30*sin(t)) for t in [PI*i/6 for i in range(1, 6)]] + [(.30, .38), (.30, 0)]
    a.extrude(pts, w, st, axis='x', bevel=.0, y=.75); a.box(.50, .05, .05, INK, y=1.14, z=-.30); a.box(.54, .08, .07, st, y=1.18, z=-.30, rx=-.4)
    for q in (-1, 1): a.at(0, .98, 0, ry=0 if q < 0 else PI); a.raw([(-.17, -.1, -.304), (-.17, .1, -.304), (.17, .1, -.304), (.17, -.1, -.304)], [(0, 0)]*4, glow('#fff3da', .28)); a.raw([(-.17, .1, -.307), (0, .1, -.307), (.17, .1, -.307), (0, -.02, -.307)][::1], [(0, 0)]*4, glow('#ff5a1a', .2)); a.pop()
    return p

def newsbox():
    p = Prop('newsbox', .03); a = p.k(); b = p.k(); st = TINT
    b.box(.10, .36, .10, IRON, x=-.2); b.box(.10, .36, .10, IRON, x=.2); b.box(.62, .30, .54, st, y=.34, bevel=.02); a.box(.62, .52, .54, st, y=.64, bevel=.02, taper=(1, .82)); a.box(.62, .12, .08, st, y=1.14, z=.12)
    a.panel(.40, .50, POST(.24), y=.645, z=-.279, rx=.09, uv=RC('posters', 'poster_notice')); 
    a.box(.26, .04, .05, CHROME, y=.68, z=-.285); b.box(.63, .07, .55, STRIP, y=.40)
    return p

# ------------------------------------------------------------------------------------------------ booths, stalls, machines
def phonebox():
    p = Prop('phonebox', .04); W, H = 1.15, 2.75; fr = S('#2c58f0', MATTE, .65); a = p.k(); l = p.k(); r = p.k(); b = p.k(); d = p.k()
    a.box(W+.1, .30, W+.1, fr, y=H-.30, bevel=.03); a.box(W-.1, .08, W-.1, fr, y=H, bevel=.02)
    for i in range(4): a.at(0, H-.24, 0, ry=i*PI/2).box(W*.9, .18, .02, NCYAN if i % 2 == 0 else NMAG, z=-W/2-.055).pop()
    letters(a, 'PHONE', 0, H-.205, -W/2-.07, .11, INK, .24); a.box(.8, .03, .8, COOL, y=H-.335)
    for m, sx in ((l, -1), (r, 1)):
        for sz in (-1, 1): m.box(.09, H-.3, .09, fr, x=sx*W/2, z=sz*W/2)
        m.box(.05, .10, W, fr, x=sx*W/2, y=.95); m.box(.05, .34, W, fr, x=sx*W/2, y=.02); m.box(.02, 1.34, W-.1, LITG, x=sx*W/2, y=1.06); m.box(.02, .56, W-.1, LITG, x=sx*W/2, y=.37)
    b.box(W, H-.35, .05, fr, y=.02, z=W/2); b.panel(W-.12, 1.9, S('#bfe6ff', GLOW, .4, .13), y=.42, z=W/2-.03); b.box(.46, .74, .20, S('#23202e', MATTE, .5), y=1.05, z=W/2-.12, bevel=.02); b.box(.26, .12, .02, glow('#9dff7a', .5), y=1.60, z=W/2-.23); b.box(.09, .34, .10, INK, x=.15, y=1.2, z=W/2-.26, bevel=.02)
    for i in range(6): b.box(.045, .045, .02, WHITE, x=-.02-(i % 3)*.07, y=1.32+(i//3)*.07, z=W/2-.23)
    d.box(.07, H-.45, .06, fr, x=-W/2+.12, y=.05, z=-W/2-.02); d.box(.07, H-.45, .06, fr, x=W/2-.12, y=.05, z=-W/2-.02); d.box(W-.24, .30, .05, fr, y=.05, z=-W/2-.02); d.box(W-.24, .07, .05, fr, y=1.0, z=-W/2-.02); d.box(W-.3, .62, .02, LITG, y=.36, z=-W/2-.02); d.box(.04, .4, .06, CHROME, x=.32, y=.9, z=-W/2-.07)
    return p

def awning(m, w, d, y, z, n, ca, cb, drop=.35, val=.20, x=0, sway=.10, parts=None):
    """Striped cloth roof sloping to the front (-z), two sided."""
    for i in range(n):
        x0, x1 = x-w/2+w*i/n, x-w/2+w*(i+1)/n; c = ca if i % 2 == 0 else cb; st = S(c, FLAG, .2, sway*.25); vs = S(c, FLAG, .2, sway); u = S(mixc(c, '#402040', .4), FLAG, .1, sway*.25); t = m if parts is None else parts[min(len(parts)-1, i*len(parts)//n)]
        A, B, C, D = (x0, y, z), (x1, y, z), (x1, y-drop, z-d), (x0, y-drop, z-d); E, F = (x1, y-drop-val, z-d-.02), (x0, y-drop-val, z-d-.02); q = [(0, 0)]*4
        t.raw([A, B, C, D], q, st); t.raw([D, C, E, F], q, vs); t.raw([D, C, B, A], q, u); t.raw([F, E, C, D], q, u)

def lantern(m, x, y, z, c='#ff3a2a', r=.17):
    m.ball(r, glow(c, .42), x, y, z, seg=6, rings=4, sy=1.1); m.cyl(r*.5, .05, INK, x=x, y=y+r*1.0, z=z, seg=5, caps=False)

def noodle_stall():
    p = Prop('noodle_stall', .02); W = 2.8; a = p.k(); b = p.k(); c = p.k(); d = p.k(); e = p.k(); f = p.k(); red = S('#c81f2c', MATTE, .45)
    a.box(W/2, .95, .16, red, x=-W/4, y=.10, z=-.62); b.box(W/2, .95, .16, red, x=W/4, y=.10, z=-.62)
    for m, sx in ((a, -1), (b, 1)): m.box(W/2, .08, .52, WOOD, x=sx*W/4, y=1.05, z=-.72, bevel=0); m.box(W/2-.15, .10, .02, NAMBER, x=sx*W/4, y=.90, z=-.71); m.box(.12, .95, 1.1, red, x=sx*(W/2-.06), y=.10, z=0)
    for sx in (-1, 1): (c if sx < 0 else d).bar((sx*(W/2-.08), 0, .55), (sx*(W/2-.08), 2.62, .55), .05, WOOD2); (c if sx < 0 else d).bar((sx*(W/2-.08), 1.0, -.62), (sx*(W/2-.08), 2.45, -.62), .045, WOOD2)
    awning(None, W+.3, 1.75, 2.72, .72, 8, '#ff2f3f', '#fff1dc', .40, .24, parts=[c, d])
    e.box(W-.3, .8, .55, S('#3b3448', MATTE, .4), y=.1, z=.35); e.cyl(.24, .34, CHROME, x=-.7, y=.90, z=.32, seg=8); e.cyl(.24, .04, S('#e2dfee', METAL, .8), x=-.7, y=1.24, z=.32, seg=8, r2=.05); e.cyl(.20, .26, CHROME, x=-.1, y=.90, z=.34, seg=8, caps=False); e.cyl(.20, .02, glow('#ff8a2a', .35), x=-.1, y=1.15, z=.34, seg=8)
    for x in (.45, .75, 1.02): e.cyl(.07, .11, WHITE, x=x, y=.90, z=.3, r2=.13, seg=6)
    f.box(2.7, .74, .08, S('#1b1430', MATTE, .5), y=2.72, z=-.55, bevel=.02); f.panel(2.6, .64, NEONT(.5), y=2.77, z=-.60, uv=RC('neon', 'noodles')); f.panel(2.6, .64, NEONT(.5), y=2.77, z=-.50, ry=PI, uv=RC('neon', 'noodles')); f.panel(.8, .8, NEONT(.5), y=.18, z=-.74, uv=RC('neon', 'bowl'))
    f.neon([(-1.33, 2.74, -.6), (-1.33, 3.44, -.6), (1.33, 3.44, -.6), (1.33, 2.74, -.6)], NCYAN, .02, close=True)
    for i, x in enumerate((-1.25, -.62, 0, .62, 1.25)): lantern(c if x < 0 else d, x, 1.98-abs(x)*.03, -1.02, '#ff4a2a' if i % 2 == 0 else '#ffb03a', .14)
    for x in (-.8, 0, .8): g = (a if x < 0 else b); g.cyl(.17, .06, S('#ffb81c', MATTE, .5), x=x, y=.62, z=-1.25, seg=7); g.cyl(.12, .62, STEEL, x=x, z=-1.25, seg=4, r2=.03, caps=False)
    return p

def fruit_stall():
    p = Prop('fruit_stall', .02); W = 2.7; a = p.k(); b = p.k(); c = p.k(); d = p.k(); e = p.k(); r = random.Random(6); fr = ['#ff7a12', '#ff2f3a', '#8fe03a', '#ffd21f', '#c23bff', '#ff5a8a']
    for m, sx in ((a, -1), (b, 1)):
        m.box(.09, .72, .09, WOOD2, x=sx*(W/2-.1), z=-.55); m.box(.09, 1.1, .09, WOOD2, x=sx*(W/2-.1), z=.5); m.box(W/2-.02, .32, .04, S('#1fa06a', MATTE, .4), x=sx*W/4, y=.38, z=-.60)
    n = 0
    for row in range(2):
        for i in range(3):
            m = (a, e, b)[i]; x = (i-1)*.88; m.at(x, .74+row*.33, -.36+row*.56, rx=-.42); m.box(.84, .16, .58, WOOD2, skip=('+y',)); m.panel(.80, .54, S('#4a2c18', MATTE), y=.05, z=-.27, rx=PI/2)
            c1 = fr[n % 6]; n += 1
            if LOW: m.ball(.36, S(c1, MATTE, .6, smooth=100), 0, .10, 0, ico=1, sy=.42, sz=.68); m.panel(.22, .14, glow('#fff3c4', .30), y=.10, z=-.315); m.pop(); continue
            for j in range(5): m.ball(.15, S(c1, MATTE, .6, smooth=100), -.26+(j % 3)*.26+(j//3)*.13, .13+r.uniform(0, .04), -.12+(j//3)*.24, ico=1)
            m.box(.22, .14, .015, glow('#fff3c4', .30), y=.10, z=-.315); m.pop()
    for sx in (-1, 1): (c if sx < 0 else d).bar((sx*(W/2-.05), 0, .66), (sx*(W/2-.05), 2.5, .66), .045, WOOD2); (c if sx < 0 else d).bar((sx*(W/2-.05), 2.15, -.85), (sx*(W/2-.05), 2.5, .66), .035, WOOD2)
    awning(None, W+.25, 1.65, 2.55, .72, 8, '#22b573', '#fff4dc', .38, .22, parts=[c, d])
    for i in range(6): (c if i < 3 else d).ball(.07, WARM, -1.2+i*.48, 1.93-.05*(i % 2), -.88, seg=5, rings=3)
    return p

def kiosk():
    p = Prop('kiosk', .03); R = 1.35; n = 8; gr = S('#1d6a5c', MATTE, .5); gd = S('#144a42', MATTE, .5); roof = p.k(); base = p.k(); Q = [p.k() for _ in range(4)]; ph = PI/8
    P = lambda k, r, y: (r*cos(ph+k*PI/4), y, r*sin(ph+k*PI/4)); q0 = [(0, 0)]*4
    cols = ['#ffe9b0', '#ff9a5a', '#7ad9ff', '#ff7ab0', '#b0ffc0', '#ffd25a']; rr = random.Random(9)
    for k in range(n):
        m = Q[k//2]; m.raw([P(k, R, 0), P(k, R, .85), P(k+1, R, .85), P(k+1, R, 0)], q0, gr); m.raw([P(k, R, 2.35), P(k, R, 2.6), P(k+1, R, 2.6), P(k+1, R, 2.35)], q0, gd); mid = [(x+y)/2 for x, y in zip(P(k, R, 0), P(k+1, R, 0))]; an = math.atan2(-mid[0], -mid[2])
        m.at(mid[0], 0, mid[2], ry=an); w = 2*R*sin(PI/8); front = abs(((an+PI) % (2*PI))-PI) < .3
        if front: m.box(w, .07, .40, WOOD, y=.88, z=-.14); m.panel(w*.94, 1.4, S('#ffcf86', GLOW, .3, .30), y=.95, z=.10); m.box(w*.5, .35, .04, S('#3a2a44'), y=.96, z=.05)
        else:
            m.panel(w*.96, 1.5, S('#2a2a40', MATTE, .5), y=.85, z=.0)
            pn = ('poster_show', 'poster_crew', 'poster_ices', 'poster_bumper', 'poster_notice')[k % 5]; m.panel(w*.80, w*1.03, POST(.24), y=1.0, z=-.03, uv=RC('posters', pn))
            m.box(w*.95, .04, .10, gd, y=.94, z=-.05); m.box(w*.95, .04, .10, gd, y=1.56, z=-.05)
        m.pop(); m.bar(P(k, R+.02, 0), P(k, R+.02, 2.6), .05, S('#d9b154', METAL, .7))
        a, b = P(k, R+.45, 2.55), P(k+1, R+.45, 2.55); roof.raw([a, P(k, R*.72, 3.05), P(k+1, R*.72, 3.05), b], q0, gr); roof.raw([P(k, R*.72, 3.05), P(k, .3, 3.5), P(k+1, .3, 3.5), P(k+1, R*.72, 3.05)], q0, S('#24806f', MATTE, .5)); roof.raw([b, P(k+1, .1, 2.6), P(k, .1, 2.6), a], q0, INK)
        roof.neon([P(k, R+.46, 2.56), P(k+1, R+.46, 2.56)], NAMBER, .03)
    roof.cyl(.3, .12, S('#d9b154', METAL, .7), y=3.48, seg=8); roof.ball(.17, NMAG, y=3.72, seg=8, rings=5); base.cyl(R+.12, .10, CONC, seg=8, phase=ph)
    return p

def vending_machine():
    p = Prop('vending_machine', .03); W, H, D = 1.12, 2.15, .90; st = S('#e0233f', MATTE, .65); a = p.k(); b = p.k(); c = p.k(warp=.05); q = p.k()
    a.box(W, H/2, D*.8, st, y=H/2, z=D*.1, bevel=.03); b.box(W, H/2, D*.8, st, z=D*.1, bevel=.03); f = -D/2
    c.box(W, H-.08, .10, S('#20162c', MATTE, .6), y=.05, z=f+.12, bevel=.03); c.panel(W*.70, 1.35, glow('#c8ecff', .15), x=.12, y=.68, z=f+.064); r = random.Random(3); cc = ['#ff3b30', '#ffb21f', '#29c0ff', '#46e06a', '#ff5fa8', '#f4f7ff']
    for i in range(4):
        for j in range(5): c.panel(.105, .22, glow(cc[(i*2+j) % 6], .26), x=.12-.30+j*.15, y=.73+i*.33, z=f+.058)
        c.box(W*.70, .03, .03, INK, x=.12, y=.70+i*.33, z=f+.055)
    c.box(.14, .34, .02, S('#20162c'), x=-.44, y=1.1, z=f+.06); c.box(.10, .06, .02, NGREEN, x=-.43, y=1.42, z=f+.055)
    for i in range(3): c.box(.09, .05, .02, NAMBER, x=-.43, y=1.30-i*.10, z=f+.055)
    c.box(W*.7, .24, .03, INK, x=.05, y=.24, z=f+.06); c.box(W*.92, .05, .03, NCYAN, y=2.06, z=f+.055); q.box(.7, .3, .5, S('#8fa0b8', METAL, .5), y=.2, z=.1); 
    return p

def bus_shelter():
    p = Prop('bus_shelter', .03); W, H, D = 3.9, 2.7, 1.45; fr = S('#3a3d5c', METAL, .55); a = p.k(); a2 = p.k(); b = p.k(warp=.01); c = p.k(warp=.01); d = p.k(); e = p.k()
    for m, sx in ((a, -1), (a2, 1)): m.box(W/2+.1, .10, D+.35, S('#2d3050', MATTE, .5), x=sx*(W/4+.05), y=H, z=-.1); m.box(W/2+.1, .12, .02, NCYAN, x=sx*(W/4+.05), y=H-.01, z=-D/2-.285); m.box(W/2-.3, .04, .16, COOL, x=sx*W/4, y=H-.04, z=0)
    for m, sx in ((b, -1), (c, 1)):
        m.box(.09, H, .09, fr, x=sx*W/2, z=D/2); m.box(.09, H, .09, fr, x=sx*.02, z=D/2); m.box(W/2-.1, 1.9, .03, S('#2a6a92', GLOW, .9, .05), x=sx*W/4, y=.45, z=D/2); m.box(W/2, .06, .07, fr, x=sx*W/4, y=.40, z=D/2); m.box(W/2, .06, .07, fr, x=sx*W/4, y=2.35, z=D/2); m.box(W/2-.1, .10, .035, STRIP, x=sx*W/4, y=1.25, z=D/2)
    d.box(.20, 2.15, 1.15, S('#1b1c2e', MATTE, .5), x=-W/2, y=.30, z=0, bevel=.03); d.box(.10, .3, .8, fr, x=-W/2)
    d.panel(1.02, 1.31, POST(.30), x=-W/2+.115, y=.85, z=0, ry=-PI/2, uv=RC('posters', 'poster_show')); d.panel(1.02, 1.31, POST(.30), x=-W/2-.115, y=.85, z=0, ry=PI/2, uv=RC('posters', 'poster_ices'))
    for q in (-1, 1): d.box(.02, .06, 1.02, WARM, x=-W/2+q*.115, y=2.22)
    e.box(2.1, .07, .42, WOOD, x=.55, y=.52, z=.35); e.box(.08, .52, .3, fr, x=-.3, z=.35); e.box(.08, .52, .3, fr, x=1.4, z=.35)
    return p

def portable_toilet():
    p = Prop('portable_toilet', .03); W, H = 1.3, 2.45; r = p.k(); d = p.k(); l = p.k(); q = p.k(); b = p.k(); lt = S('#c8c8c8', PAINT, .55)
    r.box(W+.08, .16, W+.08, WHITE, y=H, bevel=.02); r.box(W*.82, .14, W*.82, glow('#eaf6ff', .11), y=H+.16, bevel=.04, taper=(.8, .8)); r.cyl(.06, .35, INK, x=.45, y=H+.15, z=.45, seg=6)
    d.box(W-.16, H-.24, .06, WHITE, y=.17, z=-W/2-.01, bevel=.0); d.box(W-.42, .75, .03, TINT, y=.32, z=-W/2-.04); d.box(W-.42, .85, .03, TINT, y=1.22, z=-W/2-.04); d.box(.05, .16, .06, INK, x=-.45, y=1.12, z=-W/2-.06); d.box(.16, .07, .02, NGREEN, x=-.38, y=1.36, z=-W/2-.055)
    d.panel(.26, .26, glow('#ffffff', .22), y=1.55, z=-W/2-.062); d.raw([(-.07, 1.6, -W/2-.066), (0, 1.76, -W/2-.066), (.07, 1.6, -W/2-.066)], [(0, 0)]*3, S('#2a6aff'))
    for m, sx in ((l, -1), (q, 1)):
        m.box(.07, H-.1, W, TINT, x=sx*W/2, y=.10); m.box(.09, H, .09, WHITE, x=sx*W/2, z=-W/2)
        for i in range(3): m.box(.03, H-.7, .16, lt, x=sx*(W/2+.04), y=.35, z=(i-1)*.36)
        m.box(.02, .14, W*.9, INK, x=sx*(W/2+.04), y=H-.28)
    b.box(W, H-.1, .07, TINT, y=.10, z=W/2); b.panel(.8, 1.03, POST(.15), y=.95, z=W/2+.04, ry=PI, uv=RC('posters', 'poster_bumper')); l.panel(.62, .80, POST(.15), x=-W/2-.062, y=1.0, ry=PI/2, uv=RC('posters', 'poster_crew')); b.box(W+.05, .12, W+.05, INK); b.box(.6, .5, .5, S('#e8e6f0', MATTE, .5), y=.12, z=.3)
    return p

def generator():
    p = Prop('generator', .05); W, H, D = 2.1, 1.25, 1.05; y = S('#ffb015', MATTE, .6); a = p.k(); b = p.k(); c = p.k(); d = p.k(); e = p.k()
    a.box(W/2, .8, D, y, x=-W/4, y=.24, bevel=.04); b.box(W/2, .8, D, y, x=W/4, y=.24, bevel=.04); c.box(W+.06, .16, D+.06, INK, y=1.04, bevel=.03); c.cyl(.07, .38, STEEL, x=.7, y=1.18, z=.2, seg=8); c.box(.15, .05, .15, IRON, x=.7, y=1.55, z=.2, rz=.5)
    c.tube([(-.7, 1.2, 0), (-.7, 1.42, 0), (.3, 1.42, 0), (.3, 1.2, 0)], .035, CHROME, seg=5)
    d.box(W+.1, .10, D+.14, INK, y=.14, bevel=.02)
    for sx in (-1, 1): d.cyl(.17, .12, TYRE, x=sx*.62, y=.17, z=-.58, axis='z', seg=10); d.cyl(.17, .12, TYRE, x=sx*.62, y=.17, z=.58, axis='z', seg=10)
    for q in (-1, 1):
        z = q*(D/2+.01)
        for i in range(5): b.box(.62, .055, .04, INK, x=.52, y=.40+i*.11, z=z)
        a.box(.66, .44, .03, S('#23202e', MATTE, .5), x=-.55, y=.45, z=z); a.box(.22, .14, .03, glow('#8dff9a', .5), x=-.68, y=.69, z=z+q*.012); a.box(.10, .10, .03, NRED, x=-.38, y=.70, z=z+q*.012); a.box(.10, .10, .03, NAMBER, x=-.38, y=.54, z=z+q*.012)
    for i in range(7): (a if i < 4 else b).box(.15, .10, D+.02, INK if i % 2 else YSTRIP, x=-.90+i*.30, y=.27)
    e.box(.9, .5, .5, S('#4a4658', METAL, .4), y=.4)
    return p

def gas_pump():
    p = Prop('gas_pump', .04); W, D = .95, .66; a = p.k(); b = p.k(); c = p.k(); d = p.k(warp=.01); r = S('#ff2f3f', MATTE, .7); w = S('#fbf5e8', MATTE, .6)
    d.box(1.5, .16, 1.0, CONC, bevel=.03); d.box(1.5, .05, 1.02, YSTRIP, y=.05); b.box(W, .95, D, r, y=.16, bevel=.05); a.box(W, .85, D, w, y=1.11, bevel=.05); a.box(W*.9, .12, D*.9, r, y=1.96, bevel=.03); a.box(.16, .12, .16, CHROME, y=2.08)
    for q in (0, PI): a.at(0, 0, 0, ry=q); a.box(W*.74, .40, .02, S('#10131f', MATTE, .7), y=1.46, z=-D/2-.005); a.panel(.5, .11, glow('#ffb52e', .7), y=1.70, z=-D/2-.022); a.panel(.5, .11, glow('#29e0ff', .6), y=1.53, z=-D/2-.022); a.box(W*.74, .06, .02, NRED, y=1.33, z=-D/2-.005); b.at(0, 0, 0, ry=q).box(W*.7, .10, .02, STRIP, y=.85, z=-D/2-.005).box(W*.6, .4, .02, CHROME, y=.34, z=-D/2-.005).pop(); a.pop()
    c.cyl(.36, .22, glow('#fff0d8', .20), y=2.50, axis='z', seg=14, bevel=.04)
    for q in (0, PI):  # flame drop on the globe
        c.at(0, 2.5, 0, ry=q); z = -.118; c.raw([(0, .24, z), (.14, .0, z), (.08, -.17, z), (-.08, -.17, z), (-.14, .0, z)], [(0, 0)]*5, glow('#ff3a10', .40)); c.raw([(0, .06, z-.004), (.065, -.07, z-.004), (0, -.15, z-.004), (-.065, -.07, z-.004)], [(0, 0)]*4, glow('#ffd23a', .5)); c.pop()
    b.tube([(W/2, 1.0, 0), (W/2+.24, .75, 0), (W/2+.26, .38, 0), (W/2+.12, .28, 0), (W/2+.12, .8, 0)], .035, INK, seg=5); b.box(.10, .26, .12, INK, x=W/2+.09, y=1.0, bevel=.02)
    b.torn.box(W*.8, .02, D*.8, INK, y=1.11); a.torn.box(W*.8, .02, D*.8, INK, y=1.09)
    return p

def container_small():
    p = Prop('container_small', .10, seed=3); L, H, D = 3.4, 2.5, 2.4; dk = S('#bdbdbd', PAINT, .6); parts = [p.k() for _ in range(6)]
    def corr(m, w, h, n, ry, x, y, z):   # corrugated wall facing -z
        if LOW: m.panel(w, h, S('#e8e8e8', PAINT, .7, col2='#6a4a3c', layer=LI('corrugated')), x=x, y=y, z=z+(.04 if ry == 0 else -.04 if ry == PI else 0), ry=ry, uv=(0, 0, w/2.4, h/4)); return
        m.at(x, y, z, ry=ry); s = w/n; q = [(0, 0)]*4
        for i in range(n):
            a = -w/2+i*s; pr = [(a, 0), (a+s*.28, 0), (a+s*.42, .075), (a+s*.86, .075), (a+s, 0)]
            for (x0, z0), (x1, z1) in zip(pr, pr[1:]):
                if z0 == z1 == 0: st = TINT
                else: st = dk
                m.raw([(x0, 0, z0), (x0, h, z0), (x1, h, z1), (x1, 0, z1)], q, st)
        m.raw([(w/2, 0, .09), (w/2, h, .09), (-w/2, h, .09), (-w/2, 0, .09)], q, S('#4a3a3a', MATTE, .1)); m.pop()
    corr(parts[0], L-.2, H-.3, 7, 0, 0, .15, -D/2+.04); corr(parts[1], L-.2, H-.3, 7, PI, 0, .15, D/2-.04); corr(parts[2], D-.2, H-.3, 5, PI/2, -L/2+.04, .15, 0)
    dr = parts[3]
    for s in (-1, 1): dr.box(.07, H-.34, D/2-.13, TINT, x=L/2-.03, y=.17, z=s*(D/4-.04)); dr.bar((L/2+.04, .2, s*.28), (L/2+.04, H-.2, s*.28), .026, STEEL); dr.bar((L/2+.04, .2, s*.82), (L/2+.04, H-.2, s*.82), .026, STEEL); dr.box(.02, .16, .7, STRIP, x=L/2+.02, y=.45, z=s*.55); dr.box(.05, .06, .3, STEEL, x=L/2+.05, y=1.1, z=s*.4)
    for m, ry in ((parts[0], 0), (parts[1], PI)): m.at(0, 0, 0, ry=ry); letters(m, 'OVERKILL', 0, 1.35, -D/2+.02, .42, glow('#fff4e0', .09), .2); m.raw([(1.15, 1.02, -D/2+.02), (-1.15, 1.02, -D/2+.02), (-1.15, 1.14, -D/2+.02), (1.15, 1.14, -D/2+.02)], [(0, 0)]*4, glow('#ffb21f', .16)); m.pop()
    parts[4].box(L, .10, D, TINT, y=H-.13); parts[5].box(L, .13, D, dk)
    for sx in (-1, 1):
        for sz in (-1, 1): parts[4 if sz > 0 else 5].box(.17, H, .17, dk, x=sx*(L/2-.07), z=sz*(D/2-.07)); parts[4].box(.21, .16, .21, dk, x=sx*(L/2-.08), y=H-.14, z=sz*(D/2-.08))
    for sz in (-1, 1): parts[4].box(L-.2, .13, .12, dk, y=H-.16, z=sz*(D/2-.06)); parts[5].box(L-.2, .15, .12, dk, z=sz*(D/2-.06))
    return p

def scaffold():
    p = Prop('scaffold', .05); W, H, D = 3.0, 4.6, 1.3; tb = S('#8f94b8', METAL, .6); l = p.k(); r = p.k(); d1 = p.k(warp=.02); d2 = p.k(warp=.02); n = p.k(); br = p.k()
    for m, sx in ((l, -1), (r, 1)):
        for sz in (-1, 1): m.bar((sx*W/2, 0, sz*D/2), (sx*W/2, H, sz*D/2), .042, tb, seg=5); m.box(.2, .04, .2, IRON, x=sx*W/2, z=sz*D/2)
        for y in (.5, 1.3, 2.05, 2.9, 3.6, 4.35): m.bar((sx*W/2, y, -D/2), (sx*W/2, y, D/2), .03, tb)
    for m, y in ((d1, 2.05), (d2, 4.05)):
        for i in range(4): m.box(W+.15, .05, .29, WOOD if i % 2 else WOOD2, y=y, z=-D/2+.2+i*.30)
        m.box(W+.15, .16, .03, YELLOW, y=y+.05, z=-D/2)
        m.box(W*.5, .05, .012, STRIP, y=y+.11, z=-D/2-.02)
    for z in (-D/2, D/2): br.bar((-W/2, .15, z), (W/2, 1.95, z), .026, S('#ff8a1e', MATTE, .5)); br.bar((-W/2, 1.95, z), (W/2, .15, z), .026, S('#ff8a1e', MATTE, .5)); br.bar((-W/2, 2.2, z), (W/2, 3.95, z), .026, S('#ff8a1e', MATTE, .5)); br.bar((-W/2, 3.0, z), (W/2, 3.0, z), .026, tb); br.bar((-W/2, H-.04, z), (W/2, H-.04, z), .03, tb)
    net = S('#1fbf7a', FLAG, .1, .12); q = [(0, 0)]*4
    for i in range(3): x0, x1 = -W/2+W*i/3, -W/2+W*(i+1)/3; A = [(x0, 2.2, D/2+.05), (x0, 4.5, D/2+.05), (x1, 4.5, D/2+.05), (x1, 2.2, D/2+.05)]; n.raw(A, q, net); n.raw(A[::-1], q, net)
    n.panel(W-.1, (W-.1)/2.02, AD(.20), y=2.42, z=-D/2-.05, uv=RC('billboards', 'overkill'))
    for i in range(4): x = -W/2+.4+i*.74; br.ball(.085, WARM, x, 1.88, -D/2-.03, seg=6, rings=4)
    d2.cyl(.2, .3, S('#e3202c', MATTE, .5), x=.8, y=4.1, z=.1, seg=8); d2.box(.5, .25, .4, BRICK, x=-.7, y=4.1, z=.1)
    return p

def billboard_small():
    p = Prop('billboard_small', .06); W, H, Y = 4.6, 2.3, 2.5; P3 = [p.k() for _ in range(3)]; a = p.k(warp=.03); b = p.k(warp=.03); fr = S('#2a2840', MATTE, .5); ad = AD(.30); F_, B_ = RC('billboards', 'grumbl'), RC('billboards', 'voltgoat')
    for i, m in enumerate(P3):
        x = W/2-W/6-i*W/3; cu = lambda r: (lerp(r[0], r[2], i/3), r[1], lerp(r[0], r[2], (i+1)/3), r[3]); m.box(W/3, H, .14, fr, x=x, y=Y, z=.04); m.panel(W/3, H-.14, ad, x=x, y=Y+.07, z=-.04, uv=cu(F_)); m.panel(W/3, H-.14, ad, x=-x, y=Y+.07, z=.12, ry=PI, uv=cu(B_))
        m.box(W/3, .08, .22, YELLOW, x=x, y=Y+H, z=.04); m.box(W/3, .08, .22, YELLOW, x=x, y=Y-.08, z=.04)
        for z in (-1, 1): m.bar((x, Y+H, .04+z*.06), (x, Y+H+.28, .04+z*.62), .022, IRON); m.box(.34, .09, .16, WARM, x=x, y=Y+H+.22, z=.04+z*.66)
    for m, sx in ((a, -1), (b, 1)): m.box(.22, Y+.1, .22, IRON, x=sx*W*.32, z=.04); m.box(.24, .16, .24, STRIP, x=sx*W*.32, y=1.0, z=.04); m.box(.5, .14, .5, CONC, x=sx*W*.32, z=.04, bevel=.03); m.bar((sx*W*.32, .1, .8), (sx*W*.32, 2.3, .15), .05, IRON)
    return p

def neon_sign_post():
    p = Prop('neon_sign_post', .05); po = p.k(); b1 = p.k(); b2 = p.k(); st = p.k(); H = 6.4; pk = S('#5a1748', MATTE, .6); tq = S('#0f5a63', MATTE, .6)
    for x in (-.28, .28): po.box(.16, 4.0, .16, S('#c9c4da', MATTE, .5), x=x); 
    po.box(1.0, .22, .7, CONC, bevel=.04); po.box(.76, .10, .18, NCYAN, y=1.2); po.box(.76, .10, .18, NMAG, y=1.6); po.box(.76, .10, .18, NCYAN, y=2.0)
    b1.box(2.6, .76, .34, tq, y=2.62, bevel=.03); b2.box(2.6, 1.32, .34, pk, x=.25, y=3.42, bevel=.03)
    def outline(m, w, h, x, y, c):
        for s in (-1, 1): z = s*.19; m.neon([(x-w/2, y, z), (x-w/2, y+h, z), (x+w/2, y+h, z), (x+w/2, y, z)], c, .026, close=True)
    outline(b1, 2.5, .66, 0, 2.67, NMAG); outline(b2, 2.5, 1.22, .25, 3.47, NCYAN)
    for q in (0, PI): b1.at(0, 0, 0, ry=q); b1.panel(2.3, .56, NEONT(.5), y=2.72, z=-.185, uv=RC('neon', 'allnight')); b1.pop(); b2.at(.25, 0, 0, ry=q); b2.panel(2.2, 1.08, NEONT(.55), y=3.54, z=-.185, uv=RC('neon', 'diner')); b2.pop()
    # boomerang arrow with bulbs, swooping down toward the road
    ar = S('#ffc21a', MATTE, .6); path = [(-1.55, 3.0), (-1.75, 4.2), (-1.35, 5.2), (-.35, 5.75), (.8, 5.7)]
    for (x0, y0), (x1, y1), i in zip(path, path[1:], range(4)):
        L = math.hypot(x1-x0, y1-y0); st.at((x0+x1)/2, (y0+y1)/2, 0, rz=math.atan2(y1-y0, x1-x0)); st.box(L+.12, .30, .26, ar, y=-.15); st.pop()
        for s in (-1, 1): [(st.panel(.16, .16, WARM, x=lerp(x0, x1, q), y=lerp(y0, y1, q)-.08, z=s*.16, ry=0 if s < 0 else PI) if LOW else st.box(.13, .13, .05, WARM, x=lerp(x0, x1, q), y=lerp(y0, y1, q)-.065, z=s*.15)) for q in (0, .5)]
    st.extrude([(-1.55-.62, 3.05), (-1.55+.62, 3.05), (-1.50, 2.30)], .28, ar, axis='z'); 
    for s in (-1, 1): st.neon([(-2.08, 3.0, s*.16), (-1.02, 3.0, s*.16), (-1.50, 2.42, s*.16)], NRED, .03, close=True)
    # star
    pts = [((.62 if k % 2 == 0 else .27)*cos(PI/2+k*PI/5)+1.15, (.62 if k % 2 == 0 else .27)*sin(PI/2+k*PI/5)+5.62) for k in range(10)]
    st.extrude(pts, .22, S('#ff2e6a', MATTE, .6), axis='z')
    for s in (-1, 1): st.neon([(x, y, s*.13) for x, y in pts], glow('#fff2b8', .8), .03, close=True)
    return p

def floodlight():
    p = Prop('floodlight', .05); H = 4.7; y = S('#ffb015', MATTE, .6); b = p.k(); m1 = p.k(); h = p.k(); l = p.k()
    b.box(1.15, .62, .8, y, y=.24, bevel=.05); b.box(.9, .10, .82, INK, y=.50); 
    for sx in (-1, 1): b.cyl(.24, .14, TYRE, x=sx*.66, y=.24, z=0, axis='x', seg=10)
    for sx in (-1, 1):
        for sz in (-1, 1): l.bar((sx*.4, .35, sz*.3), (sx*.95, .03, sz*.8), .04, STEEL); l.cyl(.11, .04, IRON, x=sx*.95, z=sz*.8, seg=6)
    m1.box(.15, 2.0, .15, STEEL, y=.86); m1.box(.11, H-2.7, .11, STEEL, y=2.8); m1.box(.18, .1, .18, YELLOW, y=2.76)
    h.box(1.75, .10, .10, STEEL, y=H-.25); h.box(1.75, .10, .10, STEEL, y=H+.32); h.box(.09, .75, .09, STEEL, y=H-.28)
    for i in range(4): x = -.66+i*.44; h.at(x, H-.08+(0), -.08, rx=.32); h.box(.40, .36, .18, INK, y=0, bevel=.03); h.box(.33, .29, .03, COOL, y=.035, z=-.095); h.pop()
    for i in range(2): x = -.33+i*.66; h.at(x, H+.42, -.06, rx=.25); h.box(.40, .30, .18, INK, bevel=.03); h.box(.33, .23, .03, COOL, y=.035, z=-.095); h.pop()
    return p

# ------------------------------------------------------------------------------------------------ fences and glass
def fence_wood():
    p = Prop('fence_wood', .015); W = 2.5; K4 = [p.k() for _ in range(4)]; r = random.Random(8); n = 10; s = W/n
    for i in range(n):
        m = K4[min(3, i*4//n)]; h = 1.42+r.uniform(-.09, .10); x = -W/2+(i+.5)*s; st = (WOOD, WOOD2, S('#a8683a', MATTE, .16))[r.randrange(3)]
        o = [(x-s*.44, .06), (x+s*.44, .06), (x+s*.44, h-.1), (x, h), (x-s*.44, h-.1)]
        if LOW: m.raw([(a, b, -.025) for a, b in o[::-1]], [(0, 0)]*5, st); m.raw([(a, b, .025) for a, b in o], [(0, 0)]*5, st)
        else: m.extrude(o, .05, st, axis='z')
    for i, m in enumerate(K4):
        for y in (.32, 1.02): m.box(W/4, .10, .06, WOOD2, x=-W/2+(i+.5)*W/4, y=y, z=.055)
        m.torn.bar((-W/2+i*W/4, .7, .05), (-W/2+(i+1)*W/4, .8, .05), .03, WOODIN)
    for m, x in ((K4[0], -W/2+.05), (K4[3], W/2-.05)): m.box(.13, 1.50, .13, WOOD2, x=x, z=.10); m.box(.16, .05, .16, WHITE, x=x, y=1.50, z=.10); m.box(.14, .12, .02, STRIP, x=x, y=1.18, z=-.032)
    return p

def chain_uv(w, h): return (0, 0, w/CHAIN_M, h/CHAIN_M)
CHAIN_M = 1.0
def fence_chain():
    p = Prop('fence_chain', .10, seed=4); W, H = 3.0, 2.5; a = p.k(warp=.03); b = p.k(warp=.03); c = p.k(warp=.18); d = p.k(warp=.18); t = S('#9aa0c0', METAL, .55); st = S('#e6ecff', CUTOUT, .3, 0, layer=LI('wires')); U = RC('wires', 'chainlink')
    a.bar((-W/2, 0, 0), (-W/2, H+.1, 0), .05, t, seg=6); b.bar((W/2, 0, 0), (W/2, H+.1, 0), .05, t, seg=6); a.box(.16, .12, .16, CONC, x=-W/2); b.box(.16, .12, .16, CONC, x=W/2)
    a.bar((-W/2, H, 0), (0, H, 0), .035, t); b.bar((0, H, 0), (W/2, H, 0), .035, t); a.bar((-W/2, .12, 0), (0, .12, 0), .025, t); b.bar((0, .12, 0), (W/2, .12, 0), .025, t)
    for m, sx in ((c, -1), (d, 1)):
        for i in range(2):
            for j in range(2): w, h = W/4, (H-.14)/2; m.panel(w, h, st, x=sx*W/4+(i-.5)*w, y=.13+j*h, z=0, uv=((i+1)*w/5+(sx > 0)*.3, lerp(U[1], U[3], j/2), i*w/5+(sx > 0)*.3, lerp(U[1], U[3], (j+1)/2)), two=True)
    d.panel(.85, .85, POST(.20), x=.6, y=1.05, z=-.045, uv=RC('posters', 'sign_danger')); c.panel(.80, .19, POST(.18), x=-.75, y=1.35, z=-.045, uv=RC('posters', 'plate_oops'))
    return p

def fence_metal():
    p = Prop('fence_metal', .07, seed=2); W, H = 2.5, 1.25; a = p.k(); b = p.k(); c = p.k(); st = S('#4c5fae', METAL, .6)
    for i, m in enumerate((a, b, c)):
        x0, x1 = -W/2+W*i/3, -W/2+W*(i+1)/3; m.bar((x0, H, 0), (x1, H, 0), .042, st, seg=5); m.bar((x0, .18, 0), (x1, .18, 0), .035, st)
        for j in range(4): x = lerp(x0, x1, (j+.5)/4); m.box(.034, H-.18, .034, st, x=x, y=.18)
    for m, x in ((a, -W/2), (c, W/2)): m.box(.09, H+.14, .09, st, x=x); m.ball(.075, GOLD, x, H+.18, 0, seg=6, rings=4); m.box(.10, .12, .10, STRIP, x=x, y=.85); m.box(.3, .06, .4, IRON, x=x)
    b.box(.5, .20, .03, RSTRIP, y=.72, z=-.025); b.box(.16, .20, .032, STRIP, y=.72, z=-.026)
    return p

def pane(p, w, h, y, z, seeds, st, t=.03, whole=None):
    """Glass sheet plus triangular shards."""
    p.w.box(w, h, t, st, y=y, z=z)
    for poly in seeds:
        m = p.k(whole=False); pts = [(-w/2+u*w, y+v*h) for u, v in poly]; m.extrude(pts, t, st, axis='z', z=z); e = [(x, yy, z) for x, yy in pts]; m.neon(e, glow('#9fe8ff', .22), .012, close=True)
SH5 = [[(0, 0), (.45, 0), (.38, .42), (0, .55)], [(.45, 0), (1, 0), (1, .38), (.38, .42)], [(0, .55), (.38, .42), (.52, 1), (0, 1)], [(.38, .42), (1, .38), (1, .72), (.52, 1)]]
def glass_panel():
    p = Prop('glass_panel', .0); W, H = 2.6, 2.7; f = S('#8fb4d8', METAL, .8); pane(p, W-.08, H-.2, .1, 0, SH5, S('#2f6a8a', GLASS, 1.0)); a = p.k(); a.box(W, .12, .12, f, bevel=.0); a.box(W, .02, .05, glow('#4fe0ff', .45), y=.12); b = p.k(); b.box(W, .09, .09, f, y=H-.09); b.box(.07, H, .07, f, x=-W/2); b.box(.07, H, .07, f, x=W/2)
    p.w.box(W-.1, .12, .035, STRIP, y=1.25)
    for q in (0, PI):
        p.w.at(0, 0, 0, ry=q)
        for x0, w_ in ((.95, .30), (.52, .10), (-.35, .20)): p.w.raw([(x0, .14, -.02), (x0-.62, H-.1, -.02), (x0+w_-.62, H-.1, -.02), (x0+w_, .14, -.02)], [(0, 0)]*4, S('#7fd0f0', GLOW, 1.0, .045))
        p.w.pop()
    for m, x in ((b, -W/2), (b, W/2)): m.box(.03, H-.2, .085, glow('#4fe0ff', .30), x=x, y=.1)
    return p

def shop_window():
    p = Prop('shop_window', .02); W, H, D = 3.4, 2.9, .8; fr = S('#2c2350', MATTE, .6); pane(p, W-.24, H-.75, .55, -D/2+.05, SH5, S('#23405c', GLASS, 1.0), .03) if False else None
    # open front with a glass sheet only at the lower part would hide the display, so the glass is a thin frame of highlights
    a = p.k(); a.box(W, .55, D, fr, bevel=.03); a.box(W, .06, .02, NMAG, y=.44, z=-D/2-.012); b = p.k(); b.box(W, .22, D, fr, y=H-.22, bevel=.03); b.box(W-.2, .14, .02, NCYAN, y=H-.18, z=-D/2-.012); b.box(W-.4, .03, .2, COOL, y=H-.25, z=-.1)
    c = p.k(); c.box(.12, H-.77, .12, fr, x=-W/2+.06, y=.55, z=-D/2+.06); d = p.k(); d.box(.12, H-.77, .12, fr, x=W/2-.06, y=.55, z=-D/2+.06)
    for m, sx in ((c, -1), (d, 1)): m.box(.06, H-.77, D-.1, fr, x=sx*(W/2-.03), y=.55); m.panel(W/2-.05, H-.77, S('#ff9a58', GLOW, .3, .10), x=sx*W/4, y=.55, z=D/2-.03); m.box(W/2, H-.77, .03, fr, x=sx*W/4, y=.55, z=D/2)
    # display: three glossy trainers on lit plinths and a poster
    for i, x in enumerate((-1.05, 0, 1.05)):
        h = .35+.18*(i == 1); m = (c, a, d)[i]; m.box(.62, h, .42, S('#d8ccff', GLOW, .5, .07), x=x, y=.55, z=.05); m.box(.64, .03, .44, glow(('#29e0ff', '#ff2e9a', '#ffd23a')[i], .5), x=x, y=.55+h, z=.05)
        cc = ('#ff3a4a', '#f4f7ff', '#38c8ff')[i]; y0 = .58+h; m.extrude([(-.26, 0), (.26, 0), (.27, .24), (.10, .26), (-.05, .15), (-.25, .10)], .17, S(cc, MATTE, .6), axis='x', x=x, y=y0+.05, z=.05) if False else m.extrude([(x+.27, y0), (x-.27, y0), (x-.27, y0+.10), (x-.02, y0+.17), (x+.10, y0+.32), (x+.27, y0+.30)][::-1], .18, S(cc, GLOW, .6, .13), axis='z', z=.05); m.box(.56, .05, .20, glow('#ffffff', .22), x=x, y=y0-.005, z=.05)
    for m, x, pn in ((c, 1.05, 'poster_show'), (d, -1.05, 'poster_crew')): m = d if x > 0 else c; m.panel(.95, 1.22, POST(.26), x=x, y=1.38, z=D/2-.05, uv=RC('posters', pn))
    a.panel(1.0, 1.0, NEONT(.5), y=1.55, z=D/2-.05, uv=RC('neon', 'wheel'))
    g = S('#6fb8d8', GLASS, 1.0)
    for poly in SH5:
        m = p.k(whole=False); pts = [(-W/2+.12+u*(W-.24), .55+v*(H-.77)) for u, v in poly]; m.extrude(pts, .025, g, axis='z', z=-D/2+.03); m.neon([(x, yy, -D/2+.03) for x, yy in pts], glow('#9fe8ff', .22), .012, close=True)
    # reflections on the intact glass: two slanted glossy bars and edge lines, the display stays visible
    z = -D/2+.02; gl = S('#ffe0c8', GLOW, 1.0, .10)
    for x0, w in ((.98, .16), (.72, .06), (-.95, .12)): p.w.raw([(x0, .56, z), (x0+w, .56, z), (x0+w-.55, H-.24, z), (x0-.55, H-.24, z)][::-1], [(0, 0)]*4, gl)
    return p

# ------------------------------------------------------------------------------------------------ plants and the statue
def tree():
    p = Prop('tree', .0); s = p.k(); t = p.k(); a = p.k(); b = p.k(); c = p.k(); g = '#1e7a3c'
    s.box(1.3, .14, 1.3, CONC, bevel=.04); s.box(1.05, .03, 1.05, S('#3a2820'), y=.13); s.cyl(.23, .7, BARK, y=.1, r2=.19, seg=7); t.cyl(.19, 1.9, BARK, y=.8, r2=.14, seg=7, rings=2)
    t.tube([(0, 2.6, 0), (.35, 3.3, .1), (.8, 3.9, .15)], .10, BARK, seg=5, r2=.05); t.tube([(0, 2.6, 0), (-.3, 3.3, -.15), (-.75, 3.8, -.3)], .10, BARK, seg=5, r2=.05); t.tube([(0, 2.6, 0), (.05, 3.6, .1), (0, 4.4, .1)], .11, BARK, seg=5, r2=.05)
    s.torn.cyl(.17, .01, WOODIN, y=.8, seg=7); t.torn.cyl(.17, .01, WOODIN, y=.8, seg=7)
    canopy(a, 3.9, 3.5, 1.0, 4.2, .3, 3); canopy(b, 4.0, 3.6, -1.0, 4.3, -.3, 5); canopy(c, 4.2, 3.7, .05, 5.3, .05, 7)
    for i in range(12): q = i*1.15; r = .215-.006*i; t.ball(.052, WARM, cos(q)*r, .95+i*.145, sin(q)*r, seg=4, rings=2)
    rr = random.Random(2)
    for i in range(12):
        m, x, y, z, R_ = ((a, .95, 4.05, .2, 1.25), (b, -.9, 4.15, -.25, 1.35), (c, .05, 5.15, .05, 1.45))[i % 3]; u = rr.uniform(0, 6.28); v = rr.uniform(-.55, .25); m.box(.10, .10, .10, WARM, x+cos(u)*cos(v)*R_*1.02, y+sin(v)*R_*.8, z+sin(u)*cos(v)*R_*1.02)
    return p

def palm():
    p = Prop('palm', .0); s = p.k(); t = p.k(); u = p.k(); f = p.k(); tr = S('#8d6b4c', MATTE, .08, smooth=60); tr2 = S('#6d4f38', MATTE, .08, smooth=60); H = 7.8
    P = lambda y: (.75*(y/H)**2, y, .12*sin(y*.5)); n = 7
    s.cyl(.55, .12, CONC, seg=10)
    for i in range(n):
        y0, y1 = H*i/n, H*(i+1)/n; a, b = P(y0), P(y1); m = s if i < 1 else (t if i < 4 else u); r = lerp(.27, .15, i/n); m.tube([a, b], r*1.12, tr if i % 2 else tr2, seg=7, r2=r*.92, caps=(i in (0, 1, 3, 4)))
    for i in range(14): q = i*1.3; y = 1.2+i*.22; c = P(y); r = .30-.007*i; t.box(.09, .09, .09, NMAG if i % 2 else NCYAN, c[0]+cos(q)*r, y, c[2]+sin(q)*r)
    top = P(H); rr = random.Random(5); K = 13
    for k in range(K):
        an = 2*PI*k/K*2+rr.uniform(-.15, .15); up_ = k >= 8; W_ = rr.uniform(3.3, 3.8)*(.86 if up_ else 1); Hh = W_*.52; uv = RC('foliage', 'palm_frond_a' if k % 2 else 'palm_frond_b'); m = f if k % 2 else u
        m.at(top[0], top[1]+(.10 if up_ else -.02), top[2], ry=an, rz=(.42 if up_ else .02)+rr.uniform(-.08, .08)); m.card(W_, Hh, LEAVES, x=W_/2, y=-Hh*.47, uv=(uv[2], uv[1], uv[0], uv[3])); m.pop()
    for i in range(4): a = i*1.57; u.ball(.15, S('#8a5a2c', MATTE, .3, smooth=80), top[0]+cos(a)*.2, top[1]-.12, top[2]+sin(a)*.2, seg=6, rings=4)
    t.torn.cyl(.24, .01, WOODIN, y=H/n, seg=7)
    return p

def statue():
    """Civic pride: a very large golden duck on a plinth."""
    p = Prop('statue', .0); g = S('#ffbf47', METAL, .85, smooth=60); g2 = S('#e08a2a', METAL, .85, smooth=60); st = S('#8f8aa6', MATTE, .35)
    shards(p, bm_box(1.9, 1.2, 1.9, bevel=.06, taper=(.86, .86)), st, CONCIN, [(-.5, .4, -.4), (.5, .6, -.5), (.1, .6, .55)])
    p.w.box(2.3, .25, 2.3, CONC, bevel=.05); p.w.panel(.95, .42, GOLD, y=.55, z=-.905, rx=.11); p.w.box(1.72, .05, 1.72, glow('#ffd08a', .28), y=1.18)
    b = p.k(); h = p.k(); w = p.k(); y = 1.24
    b.ball(1.0, g, 0, y+.78, .08, seg=12, rings=8, sx=.80, sy=.76, sz=1.12, cut=None); b.ball(.42, g, 0, y+1.12, 1.02, seg=8, rings=6, sx=.7, sy=.7, sz=1.0); w.ball(.62, g2, .72, y+.88, .22, seg=7, rings=5, sx=.28, sy=.55, sz=1.05); w.ball(.62, g2, -.72, y+.88, .22, seg=7, rings=5, sx=.28, sy=.55, sz=1.05)
    h.cyl(.36, .55, g, y=y+1.20, z=-.60, r2=.32, seg=10, caps=False); h.ball(.56, g, 0, y+2.02, -.66, seg=10, rings=7, sx=.92, sy=.95); h.ball(.36, S('#ff7a1e', METAL, .85, smooth=60), 0, y+1.92, -1.18, seg=8, rings=5, sx=.95, sy=.34, sz=.95)
    for sx in (-1, 1): h.ball(.10, INK, sx*.36, y+2.18, -1.02, seg=6, rings=4)
    return p

# ------------------------------------------------------------------------------------------------ loose debris
def far_versions():
    """'p_<type>_lo': same silhouette and lights for a fraction of the triangles, used beyond 80 m."""
    out = []
    def D(name, fn): m = PM(f'p_{name}_lo'); fn(m); out.append((m.finish(rays=16, dist=1.0), m.tris()))
    def lamp_lo(m, arms):
        m.box(.42, .6, .42, POLE); m.cyl(.16, 7.4, POLE, y=.6, r2=.095, seg=5, caps=False); m.cyl(.17, .30, STRIP, y=1.35, seg=5, caps=False)
        for s_ in arms: m.tube([(0, 7.8, 0), (0, 8.4, s_*1.15), (0, 8.46, s_*1.95)], .062, POLE, seg=3, caps=False); m.box(.46, .17, 1.2, S('#3a3a52', MATTE, .6), y=8.36, z=s_*2.5); m.box(.40, .10, 1.0, SODIUM, y=8.27, z=s_*2.5)
    D('lamp', lambda m: lamp_lo(m, (-1,))); D('lamp_double', lambda m: lamp_lo(m, (-1, 1)))
    def tree_lo(m):
        m.box(1.3, .14, 1.3, CONC); m.cyl(.2, 2.9, BARK, y=.1, r2=.13, seg=4, caps=False); 
        uv = RC('foliage', 'tree'); [m.card(4.9, 4.2, LEAVES, 0, 2.7, 0, ry=i*PI/3+.3, uv=uv) for i in range(3)]; m.card(4.4, 3.6, LEAVES, 0, 4.7, -1.6, rx=1.45, uv=uv, up=1)
        for i in range(6): q = i*2.2; m.box(.12, .12, .12, WARM, x=cos(q)*1.5, y=3.7+(i % 3)*.6, z=sin(q)*1.4)
    D('tree', tree_lo)
    def palm_lo(m):
        H = 7.8; P = lambda y: (.75*(y/H)**2, y, .12*sin(y*.5)); tr = S('#7d5d42', MATTE, .08, smooth=60); m.tube([P(0), P(3), P(5.5), P(H)], .24, tr, seg=4, r2=.15, caps=False); top = P(H); rr = random.Random(5)
        for i in range(5): c = P(1.4+i*.62); m.box(.5, .08, .5, NMAG if i % 2 else NCYAN, x=c[0], y=c[1], z=c[2])
        for k in range(8): W_ = 3.6; uv = RC('foliage', 'palm_frond_a' if k % 2 else 'palm_frond_b'); m.at(top[0], top[1], top[2], ry=2*PI*k/8*3, rz=.15 if k % 3 else .4); m.card(W_, W_*.52, LEAVES, x=W_/2, y=-W_*.245, uv=(uv[2], uv[1], uv[0], uv[3])); m.pop()
    D('palm', palm_lo)
    return out

def debris():
    out = []; r = random.Random(11)
    def D(name, fn, amp=0.0, **meta): m = PM('d_'+name); fn(m); bend(m, amp, 5); out.append((recentre(m, 24, **meta), m.tris()))
    D('plank', lambda m: (m.box(1.15, .055, .16, WOOD), m.poly([(.575, 0, -.08), (.72, .02, -.02), (.575, .055, .08)], WOODIN), m.box(.02, .05, .15, WOODIN, x=-.58)))
    D('brick', lambda m: m.box(.30, .14, .16, BRICK, bevel=.02))
    D('metal', lambda m: (m.grid(lambda u, v: ((u-.5)*.75, .10*sin(u*5)+.05*cos(v*4), (v-.5)*.5), 3, 2, STEEL), m.grid(lambda u, v: ((u-.5)*.75, .10*sin(u*5)+.05*cos(v*4)-.012, (v-.5)*.5), 3, 2, RUST, flip=True)))
    D('panel', lambda m: (m.box(.9, .05, .62, TINT, bevel=.0, cuts=(3, 1, 2)), m.box(.7, .02, .07, STRIP, y=.05)), .05)
    D('glass', lambda m: (m.extrude([(-.22, -.16), (.2, -.2), (.06, .26)], .025, GLASS_, axis='z'), m.neon([(-.22, -.16, 0), (.2, -.2, 0), (.06, .26, 0)], glow('#9fe8ff', .25), .012, close=True)))
    D('pipe', lambda m: (m.cyl(.055, 1.25, STEEL, axis='x', seg=6), m.cyl(.075, .08, DSTEEL, x=-.5, axis='x', seg=6)), .03, shape='cyl', axis='x')
    D('wheel', lambda m: (lathe(m, [(.24, -.13), (.36, -.13), (.41, -.08), (.41, .08), (.36, .13), (.24, .13)], 12, TYRE, axis='x'), m.cyl(.245, .18, CHROME, axis='x', seg=10), m.cyl(.07, .22, INK, axis='x', seg=6)), 0, shape='cyl', axis='x')
    D('fruit', lambda m: (m.ball(.125, S('#ffffff', PAINT, .7, smooth=80), seg=7, rings=5), m.cyl(.012, .05, S('#3c6a24'), y=.115, seg=3)), 0, shape='ball')
    D('can', lambda m: (m.cyl(.085, .24, S('#ffffff', PAINT, .8), y=-.12, seg=7), m.cyl(.086, .05, S('#f4f7ff', GLOW, .5, .12), y=-.02, seg=7, caps=False)), 0, shape='cyl')
    D('paper', lambda m: (m.grid(lambda u, v: ((u-.5)*.34, .035*sin(u*6), (v-.5)*.46), 3, 1, S('#f7f1e2', MATTE, .1)), m.grid(lambda u, v: ((u-.5)*.34, .035*sin(u*6)-.004, (v-.5)*.46), 3, 1, S('#e6d9c0', MATTE, .1), flip=True), m.panel(.26, .07, INK, y=.05, z=0, rx=PI/2) if False else None))
    for n, s, sd in (('a', .30, 1), ('b', .44, 2), ('c', .62, 3)): D('chunk_'+n, lambda m, s=s, sd=sd: m.ball(s*.62, CONC, sx=1.15, sy=.7, sz=.9, jitter=.24, seed=sd, ico=1, colfn=lambda f: CONCIN if (f.calc_center_median().x*7+f.calc_center_median().z*5) % 2 < .9 else S('#9a93a0', MATTE, .1, smooth=5)))
    # lamp lenses for traffic lights, drawn over the signal heads
    for k in 'rag': D('lens_'+k, lambda m, k=k: (m.cyl(.15, .03, glow(LENS[k], .95), axis='z', seg=10), m.cyl(.08, .034, glow(tuple(mixc(LENS[k], '#ffffff', .6)), 1.0), axis='z', seg=8)))
    return out

# ------------------------------------------------------------------------------------------------ tower crane
LAYR = lambda n: RC('billboards', n)
CY = S('#ffb20f', MATTE, .6); CYL = glow('#ff9a14', .075); CYD = S('#d98a08', MATTE, .5); CR = S('#e3202c', MATTE, .6)
def crane():
    """Pieces of the tower crane. Mast sections are 4 m tall and 2.0 m wide. Everything else sits on the mast top (its origin)."""
    out = []
    def D(name, fn): m = PM('sp_crane_'+name); fn(m); out.append((m.finish(rays=28, dist=1.2, ground=False, strength=.8), m.tris()))
    def base(m):
        m.box(5.0, 1.0, 5.0, CONC, bevel=.12); m.box(3.4, .5, 3.4, CONC, y=1.0, bevel=.08); H = 3.2
        for i in range(4): m.at(0, 0, 0, ry=i*PI/2); m.box(4.6, .26, .03, YSTRIP, y=.42, z=-2.512); [m.box(.34, .26, .034, INK, x=-2.0+j*.8, y=.42, z=-2.513) for j in range(6)]; m.box(.34, H-1.4, .34, CY, x=1.0, y=1.5, z=1.0, bevel=.03); m.bar((1.0, 1.7, 1.0), (-1.0, 3.0, 1.0), .08, CY); m.bar((-1.0, 1.7, 1.0), (1.0, 3.0, 1.0), .08, CY); m.box(2.3, .22, .26, CY, y=H-.22, z=1.0); m.pop()
        for q in (0, PI): m.at(0, 0, 0, ry=q); m.box(3.5, 1.76, .10, INK, y=1.02, z=-2.42); m.panel(3.36, 1.66, AD(.26), y=1.07, z=-2.48, uv=LAYR('overkill')); m.box(.1, 1.1, .1, IRON, x=-1.5, y=.9, z=-2.36); m.box(.1, 1.1, .1, IRON, x=1.5, y=.9, z=-2.36); m.pop()
        m.box(1.1, 1.3, .9, S('#2447c9', MATTE, .6), x=1.7, y=1.0, z=-1.6, bevel=.05); m.box(.5, .3, .02, NGREEN, x=1.7, y=1.8, z=-2.06); m.box(.2, .2, .02, NRED, x=1.45, y=1.4, z=-2.06)
    def mast(m):
        W, H = 2.0, 4.0; a = W/2
        for sx in (-1, 1):
            for sz in (-1, 1): m.box(.24, H, .24, CYL, x=sx*a, z=sz*a, skip=('+y', '-y')); m.box(.20, .26, .20, WARM, x=sx*(a+.12), y=H*.5 if sx*sz > 0 else .1, z=sz*(a+.12))
        for i in range(4):
            m.at(0, 0, 0, ry=i*PI/2); m.bar((-a, .1, -a), (a, H/2, -a), .06, CY); m.bar((a, H/2, -a), (-a, H-.1, -a), .06, CY); m.box(W, .15, .13, CYD, y=0, z=-a); m.box(W, .11, .11, CYD, y=H/2-.05, z=-a)
            if i % 2 == 0: m.box(.10, .7, .02, STRIP, x=-a, y=H*.6, z=-a-.13); m.box(.10, .7, .02, STRIP, x=a, y=H*.6, z=-a-.13)
            m.pop()
        for y in (.5, 1.3, 2.1, 2.9, 3.7): m.box(.5, .04, .04, STEEL, x=.3, y=y, z=.75)
        m.bar((.05, 0, .75), (.05, H, .75), .025, STEEL); m.bar((.55, 0, .75), (.55, H, .75), .025, STEEL)
    def top(m):
        m.cyl(1.45, .5, IRON, seg=16, bevel=.05); m.box(2.3, .7, 2.6, CY, y=.5, bevel=.08); a = .85; T = 5.6     # slewing ring, deck, A-frame tower head
        for sx in (-1, 1): m.bar((sx*a, 1.2, -1.0), (sx*.18, T, 0), .11, CY); m.bar((sx*a, 1.2, 1.0), (sx*.18, T, 0), .11, CY); m.bar((sx*.62, 2.6, -.68), (sx*.62, 2.6, .68), .06, CY); m.bar((sx*.38, 4.2, -.32), (sx*.38, 4.2, .32), .06, CY)
        for z in (-.75, .75): m.bar((-.62, 2.6, z*.9), (.62, 2.6, z*.9), .06, CY)
        m.box(.6, .3, .5, CYD, y=T-.1, bevel=.04); m.ball(.24, NRED, y=T+.42, seg=10, rings=6); m.bar((0, T+.1, 0), (0, T+.3, 0), .06, IRON)
    def cab(m):   # origin at its mounting point beside the slewing deck, facing -z
        m.box(1.55, 1.2, 1.9, CY, y=0, bevel=.08); m.box(1.5, 1.0, 1.7, GLASS_, y=1.2, z=-.05, bevel=.06, taper=(.94, .9)); m.box(1.6, .14, 1.9, WHITE, y=2.2, bevel=.04); m.box(1.2, .10, .03, WARM, y=2.05, z=-.82); m.box(.5, .4, .4, INK, y=1.2, z=.2)
        for sx in (-1, 1): m.box(.07, 1.02, .07, CY, x=sx*.72, y=1.2, z=-.84)
        m.box(1.2, .16, .02, STRIP, y=.6, z=-.965)
    def truss(m, L, n, w, h, st, st2, taper=.55, ch=None):
        """Triangular lattice arm along -z starting at z=0: two bottom chords, one top chord."""
        P = lambda i: -L*i/n
        for sx in (-1, 1): m.bar((sx*w/2, 0, 0), (sx*w/2, 0, -L), .10, ch or st, seg=4)
        m.tube([(0, h, 0), (0, h, -L*.8), (0, h*taper, -L)], .12, ch or st, seg=4)
        for i in range(n):
            z0, z1 = P(i), P(i+1); zm = (z0+z1)/2; ht = h if zm > -L*.8 else lerp(h, h*taper, (-zm/L-.8)/.2); c = st if (i//2) % 2 == 0 else st2
            for sx in (-1, 1): m.tube([(sx*w/2, 0, z0), (0, ht, zm), (sx*w/2, 0, z1)], .045, c, seg=3, caps=False)
            m.bar((-w/2, 0, z1), (w/2, 0, z1), .05, st, seg=3); m.bar((-w/2, 0, z0), (w/2, 0, z1), .035, st, seg=3)
    def jib(m):   # 42 m
        truss(m, 42, 18, 1.5, 1.7, CY, CR, ch=CYL)
        for i in range(1, 8): z = -5.4*i; m.box(.24, .24, .24, WARM, x=.80, y=-.24, z=z); m.box(.24, .24, .24, WARM, x=-.80, y=-.24, z=z)
        m.ball(.22, NRED, y=1.4, z=-41.9, seg=8, rings=5); m.box(1.7, .5, .12, CR, y=-.1, z=-42.0)
        for z in (-14.0, -30.0): m.box(.3, .3, .3, CYD, y=1.75, z=z)
    def counter(m):   # 14 m deck with rails along +z. Lands as a ramp, so nothing stands on it; the winch hangs below.
        L = 14.0
        for sx in (-1, 1): m.box(.24, .36, L, CY, x=sx*1.6, z=L/2)
        m.box(3.3, .08, L, S('#6d6a86', MATTE, .35), y=.30, z=L/2)
        for i in range(7): m.box(3.2, .16, .12, CYD, y=.04, z=1+i*2.0)
        for i in range(6): m.box(3.0, .015, .30, YSTRIP if i % 2 == 0 else INK, y=.38, z=1.3+i*2.3)      # painted bars: reads as a ramp
        for sx in (-1, 1):
            for i in range(6): m.box(.06, .55, .06, YELLOW, x=sx*1.66, y=.36, z=.5+i*2.5)
            m.box(.07, .07, 13.0, CR, x=sx*1.66, y=.88, z=6.9); m.box(.02, .10, 13.6, YSTRIP, x=sx*1.73, y=.14, z=7.0)
        m.box(1.6, .8, 2.0, S('#4a8a5c', MATTE, .5), y=-.8, z=5.2, bevel=.06); m.cyl(.42, 1.7, IRON, y=-.42, z=3.4, axis='x', seg=10)
    def ballast(m):
        c_ = S('#8b8896', MATTE, .1); m.box(3.0, 2.5, .80, c_, y=-1.25, bevel=.10)
        for q in (0, PI):
            m.at(0, 0, 0, ry=q)
            for i in range(6): m.raw([(-1.4+i*.48, -1.0, -.405), (-1.2+i*.48, -.62, -.405), (-.96+i*.48, -.62, -.405), (-1.16+i*.48, -1.0, -.405)], [(0, 0)]*4, YSTRIP if i % 2 == 0 else INK)
            letters(m, '9T', 0, -.15, -.405, .8, INK, .2); m.pop()
        for x in (-.9, .9): m.box(.16, .16, .3, IRON, x=x, y=1.24)
    def rope(m): m.cyl(.05, 1.0, IRON, seg=4, caps=False)
    # magenta outline and landing marks: only drawn while the player can set the piece off
    MAG = glow('#ff2e9a', .55)
    def gmast(m):
        for sx in (-1, 1):
            for sz in (-1, 1): m.box(.12, 4.0, .12, MAG, x=sx*1.19, z=sz*1.19, skip=('+y', '-y'))
    def gjib(m):
        for sx in (-1, 1): m.box(.12, .12, 42, MAG, x=sx*.88, y=-.12, z=-21)
        m.box(.12, .12, 33, MAG, y=1.86, z=-16.8); m.box(1.8, .12, .12, MAG, y=-.12, z=-42)
    def gmark(m):   # flat chevron on the road pointing along -z, 6 m wide
        for s_ in (-1, 1): m.raw([(0, .05, -1.1), (0, .05, .3), (s_*3.0, .05, 1.5), (s_*3.0, .05, .1)][::s_], [(0, 0)]*4, MAG)
    def trolley(m): m.box(1.9, .22, 1.4, IRON, y=-.36, bevel=.03); [m.cyl(.16, .12, STEEL, x=sx*.86, y=-.1, z=z, axis='x', seg=8) for sx in (-1, 1) for z in (-.45, .45)]
    def hook(m): m.box(.62, .8, .42, YELLOW, y=.42, bevel=.06); m.box(.64, .16, .43, INK, y=.72); m.tube([(0, .42, 0), (0, .18, 0), (.22, -.02, 0), (.2, -.26, 0), (0, -.36, 0), (-.2, -.26, 0)], .07, STEEL, seg=6)
    def donut(m):   # the load: a giant doughnut sign, axle along x so it can roll. Origin at its centre.
        R, r = 1.85, .92; nu, nv = 28, 10; dough = S('#e0913f', MATTE, .35, smooth=70); ice = S('#ff4f9e', MATTE, .85, smooth=70); 
        def f(u, v): a, b = u*2*PI, v*2*PI; rr = R+r*cos(b); return (r*sin(b)*1.02, rr*cos(a), rr*sin(a))
        def col(f_):
            c = f_.calc_center_median(); a = math.atan2(c.z, c.y); edge = .42+.34*sin(a*7); return ice if abs(c.x) > edge else dough
        m.grid(f, nu, nv*1, dough, col); rn = random.Random(4); cs = ['#29e0ff', '#ffd23a', '#7dff6a', '#ffffff', '#ff8a2a']
        for s in (-1, 1):
            for i in range(22):
                a = rn.uniform(0, 6.28); b = rn.uniform(.75, 2.4); rr = R+r*cos(b); x = s*(r*1.02*sin(b)+.03); m.at(x, rr*cos(a), rr*sin(a), rx=rn.uniform(0, 3.1)); m.box(.09, .10, .36, glow(rn.choice(cs), .55)); m.pop()
        for s in (-1, 1): m.neon([(s*(r+.10), (R)*cos(k*2*PI/20), (R)*sin(k*2*PI/20)) for k in range(20)], NMAG, .05, close=True)
    for n, f in (('base', base), ('mast', mast), ('top', top), ('cab', cab), ('jib', jib), ('counter', counter), ('ballast', ballast), ('rope', rope), ('gmast', gmast), ('gjib', gjib), ('gmark', gmark), ('trolley', trolley), ('hook', hook), ('block', donut)): D(n, f)
    return out

PROPS = dict(cone=cone, barrier=barrier, barrel=barrel, bin=bin_, dumpster=dumpster, hydrant=hydrant, bench=bench, lamp=lamp, lamp_double=lamp_double, trafficlight=trafficlight, sign_stop=sign_stop, sign_arrow=sign_arrow,
    parking_meter=parking_meter, mailbox=mailbox, newsbox=newsbox, phonebox=phonebox, noodle_stall=noodle_stall, fruit_stall=fruit_stall, table_umbrella=table_umbrella, planter=planter, tree=tree, palm=palm, bush=bush,
    fence_wood=fence_wood, fence_chain=fence_chain, fence_metal=fence_metal, glass_panel=glass_panel, shop_window=shop_window, bollard=bollard, crate=crate, pallet=pallet, pipe_stack=pipe_stack, tyre_stack=tyre_stack,
    scaffold=scaffold, billboard_small=billboard_small, vending_machine=vending_machine, cafe_chair=cafe_chair, bus_shelter=bus_shelter, portable_toilet=portable_toilet, generator=generator, floodlight=floodlight,
    neon_sign_post=neon_sign_post, kiosk=kiosk, statue=statue, container_small=container_small, gas_pump=gas_pump)

FAR = ('lamp', 'lamp_double', 'tree', 'palm')   # these have a hand-made far version
if __name__ == '__main__':
    out = sys.argv[1]; names = sys.argv[2:]; items = []; bad = []
    for n, f in PROPS.items():
        if names and n not in names: continue
        it, t = f().out(); lo_ = 0
        if n not in FAR: LOW = True; q, lo_ = f().low(); it.append(q); LOW = False
        ks = [len(i['I'])//3 for i in it[1:] if '_k' in i['name']]; lo, hi = it[0]['P'].min(0), it[0]['P'].max(0); items += it
        if not (60 <= t <= 700) or not (2 <= len(ks) <= 9) or abs(lo[1]) > .02: bad.append(n)
        print(f'{n:16s} {t:4d} tris  far {lo_:3d}  size {hi[0]-lo[0]:.2f} x {hi[1]-lo[1]:.2f} x {hi[2]-lo[2]:.2f}  y0 {lo[1]:.2f}  pieces {ks}')
    if not names or 'debris' in names:
        for it, t in debris(): items.append(it); print(f"{it['name']:16s} {t:4d} tris")
    if not names or 'far' in names:
        for it, t in far_versions(): items.append(it); print(f"{it['name']:16s} {t:4d} tris")
    if not names or 'crane' in names:
        for it, t in crane(): items.append(it); print(f"{it['name']:16s} {t:4d} tris")
    if bad: print('CHECK:', bad)
    write_pack(out, items)
