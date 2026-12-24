"""Builds every breakable prop, the loose debris and the tower crane.
Usage: /opt/bvenv/bin/python tools/blender/props.py public/assets/props.bin [names...]      (names: some props only, for looking at them; with --keep everything else in the file stays as it is, byte for byte)

Each prop is made of pieces. The whole mesh 'p_<type>' is all pieces together with its origin at ground centre.
Broken pieces 'p_<type>_k0..' are the same shapes, bent and with torn faces added, with their origin at the piece centre
and their rest offset in meta.off. 'p_<type>_lo' is the far view, shadow and mirror. The FRONT of a prop faces -z (that is where its heading points).

v0.2, "photographed": real sizes, real colours, bevels with soft normals (a style with smooth 60 rounds a one-step bevel), and the photo surfaces of src/render/layers.ts:
wood(), worn() (scratched paint), plate() (sheet steel in any colour), cast() (concrete, stone), tiled(). Texture places are made in the space of each part, so boards run along boards.
Loud plastic and enamel is Kind PAINT: the game shader calms every MATTE colour down (believable() in midnight.ts). Galvanised steel is MATTE: Kind METAL has no light of its own and goes black on a dark street, so it is for polished things."""
import sys, os, math, random; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wl import *
CUTOUT, WATER, FOLIAGE, FLAG = 11, 12, 13, 14
# texture layers come from the same table as src/render/layers.ts. Rebuild this pack when the atlases are rearranged.
LAY = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'textures', 'layers.json')))
def LI(layer): return LAY[layer]['index']
def RC(layer, rect): r = LAY[layer]['rects'][rect]; return (r['u0'], r['v0'], r['u1'], r['v1'])
PI = math.pi
def lerp(a, b, t): return a + (b-a)*t
def sin(a): return math.sin(a)
def cos(a): return math.cos(a)

# ------------------------------------------------------------------------------------------------ surfaces
class S(Style):
    """uv(p, n, lo, hi, r) -> texture place of a corner: p and n in the space of the part, lo and hi its box, r two random numbers of the part."""
    def __init__(s, col='#ffffff', kind=MATTE, gloss=0.0, glow=0.0, smooth=60, col2=None, layer=0, uv=None, edge=None):
        super().__init__(col, kind, gloss, glow, smooth, col2, layer); s.uv = uv; s.edge = edge
def flat_(p, n):
    """The two directions of a face: along the ground first, then up."""
    a = max(range(3), key=lambda k: abs(n[k])); return (2, 1) if a == 0 else (0, 2) if a == 1 else (0, 1)
def uv_tile(m):
    def f(p, n, lo, hi, r): i, j = flat_(p, n); return (p[i]/m+r[0], p[j]/m+r[1])
    return f
def uv_band(v0, v1, m=4.0):
    """Stays inside one strip of a layer (4 m long, 2 m high): only things that repeat along u."""
    def f(p, n, lo, hi, r):
        i, j = flat_(p, n); h = max(hi[j]-lo[j], 1e-6); k = min(1/m, (v1-v0)/h); return (p[i]/m+r[0], v0 + (v1-v0-k*h)*r[1] + (p[j]-lo[j])*k)
    return f
def uv_plate(p, n, lo, hi, r):
    """Inside one aluminium sheet of 'metalPanel' (2 x 1 m, away from its gaps): for steel in any colour, tinted ones too."""
    i, j = flat_(p, n); w, h = max(hi[i]-lo[i], 1e-6), max(hi[j]-lo[j], 1e-6); k = min(.25, .46/w, .22/h); return (.02+(.46-k*w)*r[0]+(p[i]-lo[i])*k, .015+(.22-k*h)*r[1]+(p[j]-lo[j])*k)
def uv_wood(p, n, lo, hi, r):
    """One photographed board (14 cm wide, 28 in a tile of 4 m) per board, or as many as are wide enough."""
    d = [hi[k]-lo[k] for k in range(3)]; L = max(range(3), key=lambda k: d[k]); a = max(range(3), key=lambda k: abs(n[k])); c = [k for k in range(3) if k not in (L, a)]; c = c[0] if c else (L+1) % 3
    w = max(d[c], 1e-6); q = max(1, round(w/.15)); row = int(r[1]*28); return (p[L]/4+r[0]+(.31 if a == L else 0), (row+.06+(p[c]-lo[c])/w*(q-.12))/28)
def paint(c, g=.5, **k): return S(c, MATTE, g, **k)
def coat(c, g=.5, **k): return S(c, PAINT, g, **k)                                              # loud colours: plastic, enamel
def glow(c, k=.7): return S(c, GLOW, .5, k)
def wood(c, c2=None): return S(c, MATTE, .12, col2=c2 or c, layer=LI('planks'), uv=uv_wood)
def worn(c, g=.45, kind=MATTE, **k): return S(c, kind, g, col2=c, layer=LI('hazard'), uv=uv_band(.515, .985), **k)       # paint on steel, scratched and handled
def plate(c, g=.45, kind=PAINT, **k): return S(c, kind, g, col2=c, layer=LI('metalPanel'), uv=uv_plate, **k)                   # smooth sheet steel, a little streaky
def cast(c, layer='plaster', m=3.0, c2=None, g=.1): return S(c, MATTE, g, col2=c2 or mixc(c, '#5a554c', .5), layer=LI(layer), uv=uv_tile(m))
def tiled(c, layer, m, c2=None, g=.2, kind=MATTE): return S(c, kind, g, col2=c2 or c, layer=LI(layer), uv=uv_tile(m))

LOW = False   # building the cheap version (far view, shadows, reflections): fewer sides, no bevels, no tiny parts
class PM(Mesh):
    def __init__(m, name): super().__init__(name); m.rnd = random.Random(name)
    def add(m, bm, st, colfn=None, uvfn=None):
        """Like the kit, but every face finds its own surface: texture places in the space of the part, a lighter (worn) edge on bevels."""
        bm.normal_update(); lc = {v: v.co.copy() for v in bm.verts}; ln = {f: f.normal.copy() for f in bm.faces}; P = list(lc.values()); 
        if not P: bm.free(); return m
        lo = [min(p[k] for p in P) for k in range(3)]; hi = [max(p[k] for p in P) for k in range(3)]; r = (m.rnd.random(), m.rnd.random()); bm.transform(m.mat)
        flip = m.mat.determinant() < 0; bm.normal_update(); sg = -1 if flip else 1; fn = {f: f.normal*sg for f in bm.faces}; fa = {f: max(f.calc_area(), 1e-9) for f in bm.faces}
        for f in bm.faces:
            if fa[f] < 1e-8: continue
            s = (colfn(f) if colfn else None) or st; cosl = math.cos(math.radians(s.smooth)); vs = []; n0 = ln[f]
            if getattr(s, 'edge', None) and max(abs(c) for c in n0) < .93: e = s.edge; s_ = S(e, s.kind, s.gloss, s.glow, s.smooth, e, s.layer, s.uv); s = s_
            uv = getattr(s, 'uv', None)
            for v in (list(f.verts)[::-1] if flip else f.verts):
                n = Vector((0, 0, 0))
                for g in v.link_faces:
                    if fn[g].dot(fn[f]) >= cosl: n += fn[g]*fa[g]
                n = n.normalized() if n.length > 1e-9 else fn[f]; vs.append((v.co.copy(), n, uv(lc[v], n0, lo, hi, r) if uv else (0, 0)))
            if len(vs) == 4: tris = ((0, 1, 2), (0, 2, 3)) if (vs[0][0]-vs[2][0]).length <= (vs[1][0]-vs[3][0]).length else ((0, 1, 3), (1, 2, 3))
            elif len(vs) == 3: tris = ((0, 1, 2),)
            else:
                from mathutils.geometry import tessellate_polygon
                tris = [t if (vs[t[1]][0]-vs[t[0]][0]).cross(vs[t[2]][0]-vs[t[0]][0]).dot(fn[f]) >= 0 else (t[0], t[2], t[1]) for t in tessellate_polygon([[v[0] for v in vs]])]
            for t in tris:
                for i in t: co, n, u = vs[i]; m.P.append(tuple(co)); m.N.append(tuple(n)); m.C.append(s.col); m.M.append((s.kind, int(s.gloss*255), int(s.glow*255), m.part)); m.C2.append((*s.col2, s.layer)); m.UV.append(tuple(u))
        bm.free(); return m
    def box(m, w, h, d, st, x=0, y=0, z=0, bevel=0.0, **k):
        if LOW:
            bevel = 0; k.pop('cuts', None)
            if st.kind != GLOW and sorted((w, h, d))[1] < .055: return m
            if 'skip' not in k and not k.get('rx') and not k.get('rz'): k['skip'] = ('-y',)      # nobody sees the underside from afar
        return Mesh.box(m, w, h, d, st, x, y, z, bevel, **k)
    def cyl(m, r, h, st, x=0, y=0, z=0, r2=None, seg=12, bevel=0.0, **k):
        if LOW: seg = 4 if seg <= 6 else max(5, round(seg*.5)); bevel = 0; k.pop('rings', None)
        if LOW and st.kind != GLOW and max(r, r2 or 0, h) < .13: return m
        if LOW and k.get('axis', 'y') == 'y' and k.get('caps', True) and not k.get('rx') and not k.get('rz'):
            k['caps'] = False; R_ = r if r2 is None else r2; ph = k.get('phase', 0)
            if R_ > .06 and st.kind != GLOW: m.raw([(x+R_*cos(ph+2*PI*i/seg), y+h, z+R_*sin(ph+2*PI*i/seg)) for i in range(seg)][::-1], None, st)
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
        if LOW: nu = max(3, round(nu*.5)) if nu > 3 else nu
        return Mesh.grid(m, fn, nu, nv, st, *a, **k)
    def extrude(m, pts, depth, st, axis='x', bevel=0.0, **k): return Mesh.extrude(m, pts, depth, st, axis, 0 if LOW else bevel, **k)
    def disc(m, r, st, x, y, z, seg=12, face=-1, hole=0.0, phase=0.0):
        """Flat round thing facing -z (or +z): lenses, bulbs, placards."""
        n = max(5, seg//2) if LOW else seg; P = [(x+cos(phase+2*PI*k/n)*r, y+sin(phase+2*PI*k/n)*r, z) for k in range(n)]; return m.raw(P[::-1] if face < 0 else P, None, st)
    def sign(m, pts, z, st):
        """Flat shape [(x, y)..] painted on something that faces -z."""
        a = sum(p[0]*q[1]-q[0]*p[1] for p, q in zip(pts, pts[1:]+pts[:1])); return m.raw([(x, y, z) for x, y in (pts if a < 0 else pts[::-1])], None, st)
    def raw(m, pts, uvs, st, nrm=None):
        """One flat convex polygon. uvs: texture coordinates, or None = from its style. nrm overrides the lighting normal (leaf cards)."""
        P = [m.mat @ Vector(p) for p in pts]; many = nrm and not isinstance(nrm[0], (int, float)); n = None if many else Vector(nrm).normalized() if nrm else (P[1]-P[0]).cross(P[2]-P[0]).normalized()
        if uvs is None:
            uvs = [(0, 0)]*len(pts)
            if getattr(st, 'uv', None): a, b, c = (Vector(p) for p in pts[:3]); n0 = (b-a).cross(c-a).normalized(); lo = [min(p[k] for p in pts) for k in range(3)]; hi = [max(p[k] for p in pts) for k in range(3)]; r = (m.rnd.random(), m.rnd.random()); uvs = [st.uv(p, n0, lo, hi, r) for p in pts]
        for i in range(1, len(P)-1):
            for k in (0, i, i+1):
                m.P.append(tuple(P[k])); m.N.append(tuple(nrm[k] if many else n)); m.C.append(st.col); m.M.append((st.kind, int(st.gloss*255), int(st.glow*255), m.part))
                m.C2.append((*st.col2, st.layer)); m.UV.append(tuple(uvs[k]))
        return m
    def panel(m, w, h, st, x=0, y=0, z=0, rx=0, ry=0, rz=0, uv=None, two=False):
        """Flat card facing -z with its base at y. uv = left, bottom, right, top as seen from the front."""
        m.at(x, y, z, rx, ry, rz); a, b = w/2, h; P = [(-a, 0, 0), (-a, b, 0), (a, b, 0), (a, 0, 0)]; Q = [(a, 0, .004), (a, b, .004), (-a, b, .004), (-a, 0, .004)]
        U = None if uv is None else [(uv[2], uv[1]), (uv[2], uv[3]), (uv[0], uv[3]), (uv[0], uv[1])]; m.raw(P, U, st)
        if two: m.raw(Q, U, st)
        m.pop(); return m
    def finish(m, ao=True, rays=40, dist=1.2, ground=True, strength=1.0, seed=1):
        """Like the kit, but occlusion is sampled a little way in from each corner, so big faces whose corners sit under trim stay lit."""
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
            A[i] = cache[key] = int(255*max(.20, min(1, 1-strength*occ/rays)))
        out['A'] = A; return out
    def card(m, w, h, st, x=0, y=0, z=0, ry=0, rx=0, rz=0, uv=(0, 0, 1, 1), up=.92, heart=None):
        """Leaf card seen from both sides, base at y. Lit mostly from above, or, with the heart of a crown, like the round thing it is a part of."""
        u0, v0, u1, v1 = uv; m.at(x, y, z, rx, ry, rz); a = w/2; R3 = m.mat.to_3x3(); P = [(-a, 0, 0), (-a, h, 0), (a, h, 0), (a, 0, 0)]; U = [(u1, v0), (u1, v1), (u0, v1), (u0, v0)]; H_ = heart and Vector(heart)
        for s_, q, u in ((-1, P, U), (1, P[::-1], U[::-1])):
            n = R3 @ Vector((0, 0, s_)); m.raw(q, u, st, [tuple(((m.mat @ Vector(p)-H_).normalized()+Vector((0, .55, 0))).normalized()) for p in q] if heart else (n.x*(1-up), n.y*(1-up)+up, n.z*(1-up)))
        m.pop(); return m
    def bar(m, a, b, t, st, seg=4, r2=None): return m.tube([a, b], t, st, seg=seg, r2=r2)
    def neon(m, path, st, r=.012, close=False, seg=4):
        if close: path = list(path) + [path[0]]
        return m.tube(path, r, st, seg=seg, caps=False)
    def bulbs(m, pts, st, r=.04):
        """Little lamps: four sides are round enough at 8 cm."""
        for p in pts: m.ball(r, st, *p, seg=4, rings=2)
        return m
    def lathe(m, prof, seg, st, x=0, y=0, z=0, axis='y', colfn=None, close=False, phase=0.0):
        """Ring profile [(r, h)..] from bottom to top spun round an axis. Outside faces out."""
        if LOW: seg = max(6, round(seg*.5)); prof = thin_line(prof, .024) if not close else prof
        n = len(prof); bm = bmesh.new(); R = []
        def co(r, h, a): return (r*cos(a), h, r*sin(a)) if axis == 'y' else (h, r*sin(a), r*cos(a)) if axis == 'x' else (r*sin(a), r*cos(a), h)
        for r, h in prof: R.append([bm.verts.new(co(0, h, 0))] if r < 1e-5 else [bm.verts.new(co(r, h, phase+2*PI*k/seg)) for k in range(seg)])
        for i in range(n if close else n-1):
            a, b = R[i], R[(i+1) % n]
            for k in range(seg):
                q = (k+1) % seg
                f = (a[0], b[k], b[q]) if len(a) == 1 else (a[q], a[k], b[0]) if len(b) == 1 else (a[q], a[k], b[k], b[q])
                if len(a) == len(b) == 1: continue
                bm.faces.new(f)
        m.at(x, y, z); m.add(bm, st, colfn); m.pop(); return m

def thin_line(P, eps):
    """Leaves out the points of a profile that change it by less than eps (Douglas and Peucker)."""
    if len(P) < 3: return P
    (x0, y0), (x1, y1) = P[0], P[-1]; L = math.hypot(x1-x0, y1-y0) or 1e-9; d = [abs((x1-x0)*(y0-y)-(x0-x)*(y1-y0))/L for x, y in P]; i = max(range(len(P)), key=lambda k: d[k])
    return thin_line(P[:i+1], eps)[:-1] + thin_line(P[i:], eps) if d[i] > eps else [P[0], P[-1]]

def grime(m, y1=.32, k=.34, c='#4b453c'):
    """Road dirt at the foot of everything that stands on the ground."""
    c = rgb(c)
    for i, p in enumerate(m.P):
        if p[1] < y1 and m.M[i][0] in (MATTE, PAINT, METAL): t = k*(1-max(p[1], 0)/y1)**1.4; d = c if m.M[i][0] != PAINT else tuple(q*.45 for q in m.C[i]); m.C[i] = tuple(int(lerp(a, b, t)) for a, b in zip(m.C[i], d)); m.C2[i] = (*(int(lerp(a, b, t)) for a, b in zip(m.C2[i][:3], d)), m.C2[i][3])

class Prop:
    def __init__(p, name, warp=.0, seed=1, dirt=True, **meta): p.name = name; p.w = PM('p_'+name); p.K = []; p.warp = warp; p.seed = seed; p.meta = meta; p.dirt = dirt
    def k(p, whole=True, warp=None):
        """New piece. whole=False: only exists once broken."""
        a = PM(f'{p.name}{len(p.K)}'); a.whole = whole; a.warp = p.warp if warp is None else warp; a.torn = PM('t'); p.K.append(a); return a
    def soil(p):
        if p.dirt:
            for a in (*p.K, p.w): grime(a)
    def low(p):
        p.soil(); W = PM(f'p_{p.name}_lo')
        for a in p.K:
            if a.whole: W.merge(a)
        W.merge(p.w); return W.finish(rays=20, dist=1.0), W.tris()
    def out(p, rays=34):
        p.soil(); W = PM('p_'+p.name)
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

def bm_box(w, h, d, bevel=0.0, taper=None):
    """Box with base at y=0 as a bmesh."""
    def f():
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co = Vector((v.co.x*w, (v.co.y+.5)*h, v.co.z*d))
            if taper and v.co.y > h*.5: v.co.x *= taper[0]; v.co.z *= taper[1]
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel and not LOW:
            bm.normal_update(); es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .4]
            bmesh.ops.bevel(bm, geom=es, offset=bevel, segments=1, affect='EDGES', clamp_overlap=True)
        return bm
    return f
def bm_loft(rows):
    """Closed body from cross-sections with the same number of corners."""
    bm = bmesh.new(); V = [[bm.verts.new(q) for q in r] for r in rows]; n = len(rows[0])
    for a, b in zip(V, V[1:]):
        for i in range(n): j = (i+1) % n; bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(V[0][::-1]); bm.faces.new(V[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return bm

# ------------------------------------------------------------------------------------------------ the paint shop. Real things have these colours: nothing here is louder than its original
TINT = S('#ffffff', PAINT, .5)                       # takes the colour given to props.add()
STRIP = glow('#fff6e6', .15); RSTRIP = glow('#e8301c', .16); YSTRIP = glow('#ffc53a', .15)  # reflective tape: reads from far away, does not bloom
WARM = glow('#ffd9a8', .8); COOL = glow('#f1f4ff', .95); LED = glow('#fff0dc', .95); GREENLED = glow('#5dff8c', .6); REDLED = glow('#ff3b30', .7); AMBER = glow('#ffa92e', .7)
PIC = lambda layer: S('#ffffff', CUTOUT, .25, 0, layer=LI(layer)); LIT = lambda layer, g=.26: S('#ffffff', SCREEN, .5, g, layer=LI(layer)); LEAVES = S('#d3d8c6', CUTOUT, .1, .06, layer=LI('foliage')); TWIGS = S('#c9d0ba', CUTOUT, .1, .08, layer=LI('leafAtlas'))
GRAPH = paint('#3d4143', .52); GRAPH2 = paint('#2a2d2f', .5); BLACK = paint('#1a1b1c', .4); DARK = paint('#0e0f10', .1); INK = BLACK; WHITE = paint('#dddbd4', .5)
GALV = paint('#8d9193', .48); STEEL = S('#a9adb0', METAL, .62); INOX = S('#c9cccd', METAL, .74); BRASS = S('#b99a58', METAL, .62); TORN = S('#b4b6b8', METAL, .55, smooth=5); RUST = S('#6b4630', MATTE, .1)
CONC = cast('#a29e96'); CONCIN = S('#b3ada3', MATTE, 0, smooth=5); BRICK = tiled('#8a4a37', 'brick', 2.0, '#8a847b', .08)
PINE = wood('#b89468'); PINE2 = wood('#a5835b'); OAK = wood('#8d6844'); OAK2 = wood('#7d5b3b'); WOODIN = S('#d8b98a', MATTE, .05, smooth=5); BARK = S('#6a5f54', MATTE, .05, smooth=80, col2='#565b42', layer=LI('bark'), uv=uv_tile(1.5))
TYRE = paint('#1b1b1c', .22); GLASS_ = S('#3c4a50', GLASS, 1.0); PLASTIC = paint('#26282a', .42)
FROST = S('#93a5a8', GLOW, .6, .055)
def pane_glass(m, *a, **k):
    """A sheet that is in its frame until the prop bursts (part 1: props.ts leaves it out of the pieces)."""
    m.part = 1; m.box(*a, **k); m.part = 0; return m

def canopy(m, w, h, x, y, z, seed, rect='tree', n=4, atlas='foliage'):
    """Leaf cards crossing each other, plus tilted ones on top so it is full from every side and from above."""
    r = random.Random(seed); a0 = r.uniform(0, PI); uv = RC(atlas, rect); k = 2 if LOW else n; st = LEAVES if atlas == 'foliage' else TWIGS; c = (x, y-h*.35, z)
    for i in range(k): u = uv if i % 2 else (uv[2], uv[1], uv[0], uv[3]); m.card(w*r.uniform(.9, 1.06), h*r.uniform(.9, 1.06), st, x+r.uniform(-.06, .06)*w, y-h*.5, z+r.uniform(-.06, .06)*w, ry=a0+i*PI/k, rx=r.uniform(-.10, .10), uv=u, heart=c)
    for s_ in (-1, 1): m.at(x, y+h*.04, z, ry=a0+.4); m.card(w*.66, h*.52, st, 0, -h*.02, s_*h*.05, rx=s_*.85, uv=uv, heart=c); m.pop()

def flame(m, x, y, z, h, st):
    """The 'burns easily' flame, flat, facing -z."""
    for P in ([(-.24, .0), (-.37, .28), (-.25, .66), (-.10, .34), (-.02, .0)], [(-.12, .0), (-.13, .42), (.04, 1.0), (.17, .50), (.14, .0)], [(.06, .0), (.13, .36), (.29, .64), (.36, .28), (.24, .0)]): m.sign([(x+a*h, y+b*h) for a, b in P], z, st)
def diamond(m, x, y, z, r, inner, edge):
    """Danger placard on its corner, facing -z: white edge, coloured field, flame."""
    f = lambda k: [(x+k, y), (x, y-k), (x-k, y), (x, y+k)]
    m.sign(f(r), z, edge); m.sign(f(r*.86), z-.002, inner); LOW or flame(m, x, y-r*.36, z-.004, r*.9, WHITE)

# ------------------------------------------------------------------------------------------------ small street furniture
CONE = coat('#e2480c', .45); CONE2 = coat('#c43c0a', .4)
def cone():
    """Road cone, 94 cm: heavy black foot, two reflecting sleeves."""
    p = Prop('cone', .02); a = p.k(); b = p.k(); s = 12; r = lambda y: lerp(.182, .034, (y-.05)/.88)
    if LOW: a.box(.54, .05, .54, PLASTIC)
    else:
        O = lambda q, c, y: [(-q+c, y, -q), (q-c, y, -q), (q, y, -q+c), (q, y, q-c), (q-c, y, q), (-q+c, y, q), (-q, y, q-c), (-q, y, -q+c)]; A, B, C = O(.28, .07, 0), O(.28, .07, .032), O(.265, .065, .046)
        for P, Q in ((A, B), (B, C)): [a.raw([P[(i+1) % 8], P[i], Q[i], Q[(i+1) % 8]], None, PLASTIC) for i in range(8)]
        a.raw(C[::-1], None, PLASTIC); a.cyl(.215, .022, PLASTIC, y=.045, r2=.188, seg=s, caps=False)
    def fr(m, y0, y1, st, o=0.0): m.cyl(r(y0)+o, y1-y0, st, y=y0, r2=r(y1)+o, seg=s, caps=False)
    fr(a, .05, .27, CONE); fr(a, .27, .47, STRIP, .003); fr(b, .47, .60, CONE); fr(b, .60, .73, STRIP, .003); fr(b, .73, .935, CONE); LOW or b.raw([(cos(2*PI*i/s)*.033, .934, sin(2*PI*i/s)*.033) for i in range(s)][::-1], None, DARK)
    a.torn.cyl(.12, .005, CONE2, y=.465, seg=s); b.torn.cyl(.12, .005, CONE2, y=.475, seg=s)
    return p

def barrier():
    """Water-filled plastic wall, 2.1 m: moulded ribs, slots for the forks, a red and white band."""
    p = Prop('barrier'); w = 1.05; o_ = .036 if LOW else 0; pr = [(.36, 0), (.36, .10), (.335, .16), (.225, .40), (.165, .60), (.150, .88), (.120, .97), (0, .98)]; rec = [0, 0, .0, .030, .036, .036, .0, 0]
    X = [-w, w] if LOW else [-w, -w+.03, -.91, -.87, -.11, -.07, .07, .11, .87, .91, w-.03, w]; D = [0, 0] if LOW else [-.03, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, -.03]
    def sec(x, d): z = [q-(rec[i] if d == 1 else .025 if d < 0 else 0) for i, (q, _) in enumerate(pr)]; y = [v-(.015 if d < 0 and i > 5 else 0) for i, (_, v) in enumerate(pr)]; return [(x, y[i], -z[i]) for i in range(8)] + [(x, y[i], z[i]) for i in range(6, -1, -1)]
    body = coat('#ffffff', .4, smooth=50); shards(p, lambda: bm_loft([sec(x, d) for x, d in zip(X, D)]), body, coat('#b9aea2', .1, smooth=5), [(-.8, .3, .05), (-.35, .75, -.05), (.1, .25, .08), (.45, .8, 0), (.85, .3, -.06)], None, warp=.02)
    for q in (0, PI):
        p.w.at(0, 0, 0, ry=q)
        for sx in (-1, 1):
            for i, st in enumerate((RSTRIP, STRIP, RSTRIP, STRIP)): x0 = sx*.49+.32-i*.16; p.w.raw([(x0-.16, .655, -.138-o_), (x0-.16-.03, .79, -.129-o_), (x0-.03, .79, -.129-o_), (x0, .655, -.138-o_)], None, st)
            LOW or p.w.raw([(sx*.45-.13, .0, -.362), (sx*.45-.13, .085, -.362), (sx*.45+.13, .085, -.362), (sx*.45+.13, .0, -.362)], None, DARK)
        p.w.pop()
    a = p.k(); a.box(.15, .09, .12, BLACK, y=.975); a.box(.19, .19, .07, AMBER, y=1.075) if LOW else a.lathe([(0, -.04), (.085, -.030), (.10, 0), (.085, .030), (0, .04)], 10, AMBER, y=1.17, axis='z'); LOW or a.lathe([(.104, -.016), (.112, -.014), (.112, .014), (.104, .016)], 10, BLACK, y=1.17, axis='z')
    return p

def barrel():
    """200 litre steel drum, sealed, with the placard for things that burn."""
    p = Prop('barrel', .035); s = 14; red = worn('#b3231a', .5, kind=PAINT, smooth=55); lidc = worn('#8f1d16', .5, kind=PAINT, smooth=55); band = worn('#d9d6cc', .45, smooth=55); a = p.k(); b = p.k(); c = p.k()
    a.lathe([(.355, 0), (.372, .018), (.355, .045), (.355, .325), (.374, .355), (.355, .385), (.355, .54)], s, red)
    b.lathe([(.355, .54), (.355, .69), (.374, .72), (.355, .75), (.355, 1.02)], s, red); b.lathe([(.3575 if not LOW else .363, .80), (.3575 if not LOW else .363, .98)], s, band)
    c.lathe([(.355, 1.02), (.372, 1.045), (.366, 1.08), (.342, 1.05), (0, 1.048)], s, lidc); LOW or c.cyl(.045, .03, STEEL, x=.2, y=1.045, seg=7)
    for q in (0, PI): b.at(0, 0, 0, ry=q); diamond(b, 0, .575, -.378, .165, glow('#c22a1a', .15), STRIP); b.pop()
    blk = S('#1d1210', MATTE, .1); a.torn.cyl(.35, .01, blk, y=.535, seg=s); b.torn.cyl(.35, .01, blk, y=.545, seg=s)
    return p

def bin_():
    """Litter bin: slatted graphite steel, inner bucket, a rain hood on three posts."""
    p = Prop('bin', .03); a = p.k(); b = p.k(); c = p.k(); s = 16; slat = lambda f: GRAPH if int((math.atan2(f.calc_center_median().z, f.calc_center_median().x)+PI)/(2*PI)*22) % 2 else GRAPH2
    if LOW: a.cyl(.31, .75, GRAPH, seg=14, caps=False); b.cyl(.325, .05, STRIP, y=.745, seg=14, caps=False); b.box(.36, .2, .36, DARK, y=.77, skip=('+y', '-y')); c.cyl(.36, .16, GRAPH, y=.96, r2=.05, seg=14); return p
    a.cyl(.27, .05, GRAPH2, seg=s, caps=False); a.lathe([(.31, .05), (.31, .40)], 22, GRAPH, colfn=None if LOW else slat); b.lathe([(.31, .40), (.31, .75)], 22, GRAPH, colfn=None if LOW else slat); b.lathe([(.325, .74), (.325, .79), (.295, .79), (.285, .68)], s, GRAPH2)
    b.lathe([(.29, .76), (.16, .70), (.0, .69)], 10, S('#17181a', MATTE, .55, smooth=50))
    b.lathe([(.327, .752), (.327, .785)], s, STRIP); c.lathe([(0, .97), (.362, .96), (.362, .985), (.22, 1.09), (.0, 1.125)], s, GRAPH)
    for i in range(3): t = 2*PI*i/3+PI/2; c.bar((cos(t)*.31, .77, sin(t)*.31), (cos(t)*.31, .97, sin(t)*.31), .016, INOX, seg=5) if not LOW else c.box(.06, .2, .06, GRAPH2, x=cos(t)*.29, y=.77, z=sin(t)*.29)
    c.box(.18, .012, .05, INOX, y=1.0, z=-.345, rx=-.5); a.torn.cyl(.29, .01, BLACK, y=.395, seg=s); b.torn.cyl(.29, .01, BLACK, y=.41, seg=s); b.torn.ball(.22, S('#1c1d1f', MATTE, .7), y=.60, seg=7, rings=5, jitter=.2, seed=3)
    return p

def dumpster():
    """1.1 cubic metre rubbish container on castors: ribbed steel, two black lids, one not quite shut."""
    p = Prop('dumpster', .05); w, d = 2.3, 1.3; st = plate('#ffffff'); rb = plate('#cfcfcf'); f = p.k(); bk = p.k(); l1 = p.k(); l2 = p.k(); u = p.k(); y0 = .20
    # walls lean out a little, like the real thing
    f.box(w, .94, .05, st, y=y0, z=-d/2+.05, rx=-.05, bevel=.012); f.box(w+.05, .07, .09, rb, y=1.12, z=-d/2-.025, bevel=.012, skip=('+z',))
    for x in (-.92, -.46, 0, .46, .92): f.box(.11, .84, .045, rb, x=x, y=y0+.05, z=-d/2+.012, rx=-.05, skip=('+z', '+y', '-y'))
    for sx in (-1, 1):
        f.raw([(sx*w/2, y0, 0), (sx*w/2, y0, -d/2+.05), (sx*w/2, 1.19, -d/2), (sx*w/2, 1.32, 0)][::-sx], None, st); bk.raw([(sx*w/2, y0, d/2), (sx*w/2, y0, 0), (sx*w/2, 1.32, 0), (sx*w/2, 1.46, d/2)][::-sx], None, st)
        f.box(.10, .07, .56, rb, x=sx*(w/2+.02), y=.70, z=-.27); bk.box(.10, .07, .56, rb, x=sx*(w/2+.02), y=.70, z=.27); f.box(.16, .16, .40, GRAPH2, x=sx*(w/2+.09), y=.93, z=-.20); f.box(.36, .09, .006, STRIP, x=sx*.69, y=.99, z=-d/2-.030)
        for sz in (-1, 1): u.cyl(.10, .07, TYRE, x=sx*.92, y=.10, z=sz*.46, axis='x', seg=10); u.box(.10, .06, .12, GALV, x=sx*.92, y=.14, z=sz*.46, skip=('+y', '-y'))
    bk.box(w, 1.27, .05, st, y=y0, z=d/2, bevel=.012); bk.box(w+.05, .06, .08, rb, y=1.45, z=d/2)
    for m, x, op in ((l1, -.575, .0), (l2, .575, .24)):
        m.at(x, 1.50, d/2+.02, rx=.215-op); m.box(1.13, .035, d+.13, PLASTIC, z=-d/2-.05, bevel=.012)
        for i in range(0 if LOW else 3): m.box(.22, .03, d-.12, PLASTIC, x=(i-1)*.35, y=.03, z=-d/2-.04, skip=('-y',), taper=(.82, .97))
        m.box(.5, .03, .05, PLASTIC, y=.01, z=-d-.13); m.pop()
    u.box(w-.06, .06, d-.06, rb, y=.17); u.ball(.40, S('#1a1b1d', MATTE, .72), x=.52, y=1.14, z=-.1, seg=7, rings=5, sy=.75, jitter=.13, seed=4); u.ball(.30, S('#a8a49b', MATTE, .3), x=.05, y=1.06, z=-.2, seg=6, rings=4, sy=.8, jitter=.16, seed=5); LOW or u.box(.5, .4, .35, S('#9a7a52', MATTE, .1), x=.95, y=.92, z=-.1, ry=.4, rz=.25)
    return p

def hydrant():
    p = Prop('hydrant', .02); r_ = worn('#a81e16', .5, kind=PAINT, smooth=50); cap = worn('#c8c4b8', .5, smooth=50); s = 12; a = p.k(); b = p.k()
    if LOW: a.cyl(.235, .05, r_, seg=12); a.cyl(.15, .66, r_, y=.05, seg=12, caps=False); a.cyl(.195, .08, r_, y=.36, seg=12); a.cyl(.153, .07, STRIP, y=.21, seg=12, caps=False); b.cyl(.20, .24, cap, y=.70, r2=.05, seg=12); b.box(.53, .18, .18, cap, y=.49); b.box(.2, .2, .22, cap, y=.47, z=-.21); return p
    a.lathe([(.235, 0), (.235, .045), (.155, .07), (.142, .34), (.195, .36), (.195, .40)], s, r_); a.lathe([(.1465, .21), (.145, .28)], s, STRIP)
    b.lathe([(.195, .40), (.195, .435), (.150, .45), (.148, .70), (.20, .72)], s, r_); b.lathe([(.20, .72), (.195, .76), (.165, .84), (.105, .91), (0, .95)], s, cap); b.cyl(.042, .065, cap, y=.95, seg=5)
    for sx in (-1, 1): b.lathe([(.085, sx*.10), (.085, sx*.20), (.105, sx*.205), (.10, sx*.25), (0, sx*.268)][::sx], 9, cap, y=.585, axis='x')
    b.lathe([(0, -.325), (.125, -.295), (.13, -.235), (.10, -.23), (.10, -.10)], 10, cap, y=.575, axis='z')
    if not LOW:
        for i in range(6): t = 2*PI*i/6; a.box(.03, .055, .03, STEEL, x=cos(t)*.175, y=.375, z=sin(t)*.175, ry=-t, skip=('-y',))
        b.bar((.27, .585, 0), (.12, .42, -.2), .007, BLACK, seg=3)
    a.torn.cyl(.14, .01, RUST, y=.39, seg=s); b.torn.cyl(.14, .01, RUST, y=.41, seg=s)
    return p

def bench():
    """Park bench: hardwood slats on two steel frames."""
    p = Prop('bench', .01); w = 2.0; a = p.k(); b = p.k(); c = p.k(); d = p.k(); fr = GRAPH2
    for m, sx in ((c, -1), (d, 1)):
        x = sx*.80; m.box(.06, .02, .56, fr, x=x, z=0); m.box(.055, .46, .055, fr, x=x, z=-.22); m.box(.055, .46, .055, fr, x=x, z=.20); m.box(.055, .05, .56, fr, x=x, y=.43, z=-.02); m.box(.055, .60, .05, fr, x=x, y=.42, z=.255, rx=.245)
        m.box(.05, .035, .50, fr, x=x, y=.655, z=-.03); m.box(.05, .23, .045, fr, x=x, y=.43, z=-.255); m.box(.075, .02, .44, OAK2, x=x, y=.69, z=-.04)
    if LOW: a.box(w, .05, .52, tiled('#8d6844', 'planks', 3.4), y=.475, z=-.03); b.box(w, .40, .045, tiled('#8d6844', 'planks', 3.4), y=.60, z=.30, rx=.245); return p
    for i in range(4): (a if i < 2 else b).box(w, .04, .105, OAK if i % 2 else OAK2, y=.48, z=-.235+i*.135, bevel=0)
    for i in range(3): b.box(w, .105, .032, OAK if i % 2 == 0 else OAK2, y=.605+i*.135, z=.265+i*.033, rx=.245)
    b.box(.22, .035, .004, BRASS, y=.905, z=.310, rx=.245)
    return p

def bollard():
    """Stainless post with a dome and two reflecting rings."""
    p = Prop('bollard', .015); a = p.k(); b = p.k(); s = 14; st = paint('#868a8c', .62, smooth=50)
    if LOW: a.cyl(.105, .66, st, seg=12, caps=False); b.cyl(.108, .10, STRIP, y=.66, seg=12, caps=False); b.cyl(.105, .28, st, y=.76, r2=.075, seg=12); a.box(.3, .02, .3, GALV); return p
    a.cyl(.165, .02, GALV, seg=s); a.lathe([(.105, .02), (.105, .48)], s, st); b.lathe([(.105, .48), (.105, .97), (.098, 1.005), (.07, 1.032), (0, 1.045)], s, st); b.lathe([(.1065, .66), (.1065, .76)], s, STRIP); b.lathe([(.1065, .86), (.1065, .91)], s, YSTRIP)
    a.torn.cyl(.095, .01, TORN, y=.475, seg=s); b.torn.cyl(.095, .01, TORN, y=.475, seg=s)
    return p

def planter():
    """Concrete trough with a real bed in it: a flowering bush, fern, grasses."""
    p = Prop('planter'); w, h, d = 1.86, .60, .86; st = cast('#aaa59b'); shards(p, bm_box(w, h, d, bevel=.035, taper=(1.05, 1.10)), st, CONCIN, [(-.65, .3, .1), (.0, .25, -.25), (.1, .35, .3), (.7, .3, 0)])
    p.w.box(w*.95, .02, d*.96, tiled('#3b2c20', 'gravel', 1.2, '#2a2018'), y=h-.012)
    a = p.k(); b = p.k(); F = 'foliage'; T = 'leafAtlas'
    canopy(a, 1.12, .92, -.48, h+.38, .02, 3, 'bush', 3); canopy(b, 1.0, 1.0, .50, h+.44, .02, 5, 'branch_broad', 3, T)
    for m, x, z, ry, r_, at_, W_, H_ in ((a, -.12, -.20, .5, 'fern', T, .72, .62), (a, -.80, -.22, -.4, 'grass_tuft', F, .52, .60), (b, .14, .20, 2.4, 'fern', T, .74, .62), (b, .82, .10, 1.2, 'grass_tuft', F, .50, .62), (b, .34, -.27, .1, 'leaf_ivy', T, .32, .30)):
        if LOW and r_ in ('leaf_ivy', 'grass_tuft'): continue
        m.card(W_, H_, LEAVES if at_ == F else TWIGS, x, h-.05, z, ry=ry, uv=RC(at_, r_))
    return p

def bush():
    """A rough hedge plant: two photographed shrubs, twigs standing out of them, grass at the foot."""
    p = Prop('bush', dirt=False); a = p.k(); b = p.k(); c = p.k(); F = LEAVES; g = lambda n: RC('foliage', n); t = lambda n: RC('leafAtlas', n)
    canopy(a, 1.70, 1.24, -.42, .54, .05, 3, 'tree', 3); canopy(b, 1.75, 1.22, .40, .58, -.05, 6, 'bush', 3)
    c.card(.95, .72, F, -.62, -.04, -.44, ry=-.6, uv=g('grass_tuft')); c.card(1.1, .80, F, .05, -.04, -.60, uv=g('grass_tuft')); c.card(1.0, .74, F, .62, -.04, -.50, ry=.9, uv=g('scrub'))
    if not LOW:
        for i, (x, z, ry, rz) in enumerate(((-.55, .1, .4, .35), (.05, -.05, 1.9, -.1), (.58, .05, 2.9, -.4))): c.card(.95, .95, TWIGS, x, .32, z, ry=ry, rz=rz, uv=t(('branch_oak', 'branch_broad', 'branch_oak')[i]))
    return p

def crate():
    """Shipping crate: rough pine boards in a frame, two black arrows for 'this side up'."""
    p = Prop('crate', .01); h = 1.12; t = .045; in_ = wood('#8a6a47')
    if LOW:
        a = p.k(); a.box(h-.03, h-.02, h-.03, in_, y=.01)
        for i in range(4):
            a.at(0, 0, 0, ry=i*PI/2); z = -h/2-.008
            for y in (0, h-.14): a.raw([(-h/2, y, z), (-h/2, y+.14, z), (h/2, y+.14, z), (h/2, y, z)], None, PINE2)
            a.pop()
        return p
    for i in range(4):
        m = p.k(); m.at(0, 0, 0, ry=i*PI/2); m.raw([(-h/2+.03, .02, -h/2+.045), (-h/2+.03, h-.02, -h/2+.045), (h/2-.03, h-.02, -h/2+.045), (h/2-.03, .02, -h/2+.045)], None, in_)
        for x in (-1, 1): m.box(.14, h, t, PINE, x=x*(h/2-.07), z=-h/2+t/2)
        for y in (0, h-.14, h/2-.07): m.box(h-.28, .14, t, PINE2, y=y, z=-h/2+t/2)
        if i % 2 == 0:
            for x in (-.27, .27): m.raw([(x-.022, .74, -h/2+.040), (x-.022, .88, -h/2+.040), (x+.022, .88, -h/2+.040), (x+.022, .74, -h/2+.040)], None, DARK); m.raw([(x-.055, .875, -h/2+.040), (x, .955, -h/2+.040), (x+.055, .875, -h/2+.040)], None, DARK)
        m.pop()
    a = p.k()
    for i in range(6): a.box(h, .025, .178, PINE if i % 2 else PINE2, y=h-.012, z=-h/2+.095+i*.186)
    a.box(.12, .028, h*.94, PINE, x=-.36, y=h+.013); a.box(.12, .028, h*.94, PINE2, x=.36, y=h+.013)
    return p

def pallet():
    """Four pallets, carelessly stacked."""
    p = Prop('pallet', .01); r = random.Random(3); blk = wood('#8f7250')
    if LOW:
        a = p.k()
        for j in range(4): a.at(0, j*.17, 0, ry=r.uniform(-.12, .12)); a.box(1.35, .034, 1.17, (PINE, PINE2)[j % 2], y=.134); a.box(1.2, .11, 1.1, S('#33271b', MATTE), y=.02, skip=('+y', '-y')); a.pop()
        return p
    for j in range(4):
        m = p.k(); m.at(r.uniform(-.05, .05), j*.17, r.uniform(-.05, .05), ry=r.uniform(-.12, .12)); st = (PINE, PINE2, wood('#9d8f7c'), PINE)[j]
        for i in range(6): m.box(1.35, .022, .145, st, y=.146, z=-.51+i*.204)
        for i in range(3): m.box(.10, .10, 1.16, blk, x=-.60+i*.60, y=.026, skip=('+y', '-y'))
        for i in (0, 1, 2): m.box(1.35, .022, .12, st, y=.002, z=-.52+i*.52, skip=('-y',))
        m.pop()
    return p

def pipe_stack():
    """Six plastic sewer pipes with sockets, between wedges, tied with steel band."""
    p = Prop('pipe_stack', 0); r, L, s = .27, 3.1, 12; cols = ['#a8512a', '#a8512a', '#9c4a26', '#a8512a', '#9c4a26', '#b05a30']; n = 0; inn = S('#1c1310', MATTE, .1, smooth=50)
    for row, cnt in enumerate((3, 2, 1)):
        for i in range(cnt):
            m = p.k(); x = (i-(cnt-1)/2)*r*2.04; y = r+row*r*1.76; st = paint(cols[n], .55, smooth=50); n += 1
            if LOW:
                m.cyl(r*1.05, L, st, x=x, y=y, axis='z', seg=13, caps=False)
                for sg in (-1, 1): c_ = [(x+cos(k*PI/3)*r, y+sin(k*PI/3)*r, sg*L/2) for k in range(6)]; m.raw(c_ if sg > 0 else c_[::-1], None, inn)
                continue
            m.lathe([(r*.92, -L/2+.03), (r*1.11, -L/2), (r*1.12, -L/2+.20), (r, -L/2+.25), (r, L/2), (r*.92, L/2-.03)], s, st, x=x, y=y, axis='z')
            m.lathe([(r*.92, L/2-.03), (r*.92, -L/2+.03)], s, paint('#7a3d24', .3, smooth=50), x=x, y=y, axis='z')        # hollow: you see the light at the other end
    for z in (-.9, .9):
        for sx in (-1, 1): p.w.extrude([(sx*.80, 0), (sx*.985, 0), (sx*.985, .10), (sx*.92, .20)][::sx], .12, PINE2, axis='z', z=z) if not LOW else p.w.box(.12, .16, .12, PINE2, x=sx*.92, z=z)
    return p

def tyre_stack():
    """Five old tyres, every other one with a painted tread, as along a race track."""
    p = Prop('tyre_stack', dirt=False); r, w = .43, .25; rn = random.Random(5); red = cast('#9c2a20', m=3, c2='#5a2a22'); wh = cast('#c4c1b8', m=3, c2='#6b675f'); red.smooth = wh.smooth = 35; ty = S('#1b1b1c', MATTE, .22, smooth=35)
    for i in range(5):
        m = p.k(); st = red if i % 2 == 0 else wh; y = i*w; x, z = rn.uniform(-.03, .03), rn.uniform(-.03, .03)
        if LOW: m.cyl(r, w-.05, st, x=x, y=y+.025, z=z, seg=12, caps=False); m.cyl(r*.93, w, TYRE, x=x, y=y, z=z, seg=9, caps=(i == 4)) if i == 4 else None; continue
        n = 13; m.lathe([(r*.62, y+.03), (r*.88, y), (r, y+.055), (r, y+w-.055), (r*.88, y+w), (r*.62, y+w-.03)], n, ty, x=x, z=z, close=False, colfn=lambda f, st=st, x=x, z=z, y=y: st if y+.06 < f.calc_center_median().y < y+w-.06 and math.hypot(f.calc_center_median().x-x, f.calc_center_median().z-z) > r*.9 else None)
        if i == 4: m.cyl(r*.63, .01, DARK, x=x, y=y+.04, z=z, seg=n)
    return p

def cafe_chair():
    """Bistro chair: black tube frame, woven seat and back in cream and dark green."""
    p = Prop('cafe_chair', .02); a = p.k(); b = p.k(); fr = S('#232526', MATTE, .6); wv = S('#c9bda2', MATTE, .25); wv2 = S('#43564a', MATTE, .25)
    LOW or a.box(.46, .04, .44, wv, y=.46, bevel=.012)
    for x in (-1, 1): a.tube([(x*.20, .46, -.18), (x*.235, .0, -.255)], .016, fr, seg=4); a.tube([(x*.20, .46, .18), (x*.255, 0, .27)], .016, fr, seg=4); b.tube([(x*.20, .46, .20), (x*.21, .80, .26), (x*.19, 1.03, .33)], .016, fr, seg=4)
    a.bar((-.21, .22, -.215), (.21, .22, -.215), .010, fr, seg=3); b.box(.40, .25, .022, wv, y=.70, z=.262, rx=.24); b.box(.42, .05, .026, wv2, y=.95, z=.325, rx=.24); b.tube([(-.19, 1.03, .33), (0, 1.05, .34), (.19, 1.03, .33)], .016, fr, seg=4)
    if LOW: a.box(.44, .06, .42, wv, y=.45); b.box(.42, .30, .06, wv, y=.72, z=.28, rx=.2); a.box(.42, .44, .06, fr, z=.22, skip=('+y', '-y', '+x', '-x'))
    return p

def table_umbrella():
    """Café table under a market parasol in washed canvas."""
    p = Prop('table_umbrella', .02); a = p.k(); b = p.k(); c = p.k(); d = p.k(); n = 8; cA = cast('#d8cdb6', m=3.4, c2='#c4b89e', g=.02); cB = cast('#cfc3aa', m=3.4, c2='#bbae93', g=.02); wd = S('#7d5f40', MATTE, .3, smooth=50)
    for s_ in (cA, cB): s_.smooth = 5
    d.box(.62, .06, .62, CONC, bevel=.015); d.cyl(.055, .55, GALV, y=.06, seg=8); d.cyl(.04, .20, GRAPH2, y=.55, seg=8)
    a.cyl(.55, .028, S('#c4beb0', MATTE, .55, smooth=50), y=.735, seg=16, bevel=.008); a.cyl(.045, .10, S('#e8e4da', MATTE, .6, smooth=50), x=.22, y=.763, z=-.12, r2=.05, seg=8); a.cyl(.10, .02, WHITE, x=-.20, y=.763, z=.12, seg=8); a.cyl(.04, .07, S('#f3f0ea', MATTE, .6, smooth=50), x=-.20, y=.78, z=.12, seg=8)
    b.cyl(.024, 2.05, wd, y=.76, seg=7)
    for i in range(n):
        t0, t1 = 2*PI*i/n+PI/8, 2*PI*(i+1)/n+PI/8; R, y0, y1, yv = 1.50, 2.22, 2.80, 2.06; st = cA if i % 2 == 0 else cB; m = c if i < n//2 else b; P = lambda t, r_, y: (cos(t)*r_, y, sin(t)*r_); tm = (t0+t1)/2; Rm = R*cos(PI/n)
        A, B, T = P(t0, R, y0), P(t1, R, y0), (0, y1, 0); MA, MB = P(t0, R*.52, lerp(y1, y0, .52)-.02), P(t1, R*.52, lerp(y1, y0, .52)-.02); m.raw([A, MA, MB, B], None, st); m.raw([MA, T, MB], None, st)          # the cloth sags between hub and rib end
        E = P(tm, Rm*1.005, yv+.03); m.raw([P(t0, R*1.004, yv), A, B, E], None, st) if LOW else (m.raw([P(t0, R*1.004, yv), A, E], None, st), m.raw([A, B, E], None, st), m.raw([E, B, P(t1, R*1.004, yv)], None, st)); inn = cast('#a89c84', m=3.4, g=0); inn.smooth = 5
        m.raw([B, MB, MA, A], None, inn); m.raw([MB, T, MA], None, inn); m.raw([P(t1, R, yv), B, A, P(t0, R, yv)], None, inn); LOW or m.bar(P(t0, .04, y1-.06), P(t0, R*.97, y0-.01), .009, wd, seg=3)
    b.ball(.045, wd, y=2.845, seg=8, rings=5); LOW or b.cyl(.05, .07, wd, y=2.18, seg=8)
    return p

# ------------------------------------------------------------------------------------------------ poles and signs
def pole(m, r0, r1, y0, y1, st, seg=10, x=0, z=0): m.cyl(r0, y1-y0, st, x=x, y=y0, z=z, r2=r1, seg=seg, caps=False)
POLE = S('#4a4e50', MATTE, .52, smooth=50); HEADCOL = S('#33373a', MATTE, .55)

def led_head(m, s, H):
    """Flat street lamp, 90 cm: cast body, thin edge, eight LED modules under glass. The light itself hangs at z = +-2.5 (propdefs.ts)."""
    m.at(0, H+.42, s*2.62, rx=s*.03); L = .96
    m.box(.30, .055, L, HEADCOL, y=-.01, bevel=.016, taper=(.86, .97)); m.box(.13, .05, .34, HEADCOL, y=.04, z=-s*.24, bevel=.014, taper=(.8, .9), skip=('-y',)); m.cyl(.028, .05, DARK, y=.045, z=s*.16, seg=6)
    m.raw([(-.125, -.013, -L*.42), (.125, -.013, -L*.42), (.125, -.013, L*.42), (-.125, -.013, L*.42)], None, S('#1a1c1e', MATTE, .8))
    for i in range(4):
        for x in (-.058, .058): z = (i-1.5)*.185; m.raw([(x-.046, -.017, z-.072), (x+.046, -.017, z-.072), (x+.046, -.017, z+.072), (x-.046, -.017, z+.072)], None, LED)
    m.pop()
def lamp_(name, arms):
    """Slim LED street lamp, 8.5 m: tapered steel pole, one swept arm for each side."""
    p = Prop(name, .06); base = p.k(warp=.02); lo = p.k(); up = p.k(); H = 8.0
    base.box(.56, .05, .56, CONC, bevel=.015); base.cyl(.20, .022, GALV, y=.05, seg=12); base.lathe([(.135, .07), (.135, .80), (.112, .86)], 12, POLE); base.box(.10, .34, .02, HEADCOL, y=.30, z=-.130, bevel=.006)
    for i in range(4): t = PI/4+i*PI/2; base.box(.035, .05, .035, GALV, x=cos(t)*.168, y=.07, z=sin(t)*.168, skip=('-y',))
    pole(lo, .108, .088, .86, 4.2, POLE); lo.cyl(.1085, .10, STRIP, y=1.40, r2=.108, seg=10, caps=False); pole(up, .088, .062, 4.2, H, POLE); up.ball(.065, POLE, y=H, seg=8, rings=4)
    for m, y in ((lo, 4.19), (up, 4.21)): m.torn.cyl(.085, .01, TORN, y=y, seg=8)
    for s in arms: a = p.k(); a.tube([(0, H-.55, 0), (0, H-.05, s*.10), (0, H+.24, s*.42), (0, H+.38, s*1.05), (0, H+.42, s*2.20)], .046, POLE, seg=7, r2=.034); a.cyl(.10, .14, POLE, y=H-.62, seg=8); led_head(a, s, H)
    return p
def lamp(): return lamp_('lamp', (-1,))
def lamp_double(): return lamp_('lamp_double', (-1, 1))

LENS = {'r': '#ff2d20', 'a': '#ffae1c', 'g': '#2cf0a0'}
def signal(m, x, y, z, s=1.0, back=True):
    """Three-lamp LED signal head facing -z: black housing, three hoods, a dark board with a pale reflecting rim. The lamps themselves are d_lens_* (props.ts puts them there)."""
    hs = S('#1b1c1e', MATTE, .5); m.at(x, y, z, s=s)
    if LOW: m.box(.42, 1.28, .24, hs)
    for i, k in enumerate('gar'):
        cy = .23+i*.41
        if not LOW: m.box(.40, .395, .22, hs, y=cy-.1975, z=.01, bevel=.03)
        m.disc(.148, S(mixc(LENS[k], '#050506', .80), MATTE, .75, smooth=50), 0, cy, -.126, 14)
        if LOW: continue
        g = lambda r, sg: (lambda u, v: (r*cos(lerp(-.25, PI+.25, u)), cy+r*sin(lerp(-.25, PI+.25, u)), lerp(-.10, -.335+.09*(1-sin(max(0, min(PI, lerp(-.25, PI+.25, u))))), v)))
        m.grid(g(.168, 1), 7, 1, hs, flip=True); m.grid(g(.164, -1), 7, 1, DARK)
    if back: m.box(.62, 1.50, .012, S('#131415', MATTE, .45), y=-.11, z=.06); m.panel(.70, 1.58, YSTRIP, y=-.15, z=.070); m.panel(.70, 1.58, S('#1f2123', MATTE, .4), y=-.15, z=.072, ry=PI)
    m.pop()

def trafficlight():
    """Pole on the kerb, mast arm toward +x (over the road for drivers coming from the front, driving on the right)."""
    p = Prop('trafficlight', .06, heads=[[5.1, 5.617, -.05, 1.12], [0, 2.939, -.30, .92]]); b = p.k(warp=.02); lo = p.k(); up = p.k(); h1 = p.k(warp=.03); h2 = p.k(warp=.03); P_ = S('#54585a', MATTE, .52, smooth=50)
    b.box(.60, .05, .60, CONC, bevel=.015); LOW or b.cyl(.21, .025, GALV, y=.05, seg=12, caps=False); b.lathe([(.145, .075), (.145, .42), (.122, .48)], 12, P_); b.box(.40, .95, .28, S('#8b9092', MATTE, .45), x=-.33, y=.09, bevel=.018); b.box(.36, .03, .24, GRAPH2, x=-.33, y=.055); LOW or b.box(.33, .80, .008, S('#7d8284', MATTE, .45), x=-.33, y=.16, z=-.143); b.box(.02, .10, .02, BLACK, x=-.20, y=.52, z=-.15)
    pole(lo, .118, .105, .48, 3.3, P_, 12); lo.cyl(.119, .10, STRIP, y=1.40, r2=.1185, seg=12, caps=False); pole(up, .105, .080, 3.3, 6.35, P_, 12); up.ball(.082, P_, y=6.35, seg=8, rings=4)
    up.tube([(0, 5.90, 0), (.5, 6.03, 0), (2.6, 6.27, 0), (5.7, 6.36, 0)], .082, P_, seg=8, r2=.045); up.cyl(.13, .26, P_, y=5.78, seg=10); LOW or lo.box(.09, .20, .08, S('#c79a1e', MATTE, .5), x=0, y=1.05, z=-.135, bevel=.012); LOW or lo.cyl(.022, .02, INOX, y=1.15, z=-.18, axis='z', seg=8)
    for m in (lo, up): m.torn.cyl(.10, .01, TORN, y=3.3, seg=10)
    signal(h1, 5.1, 4.9, -.05, 1.12); h1.box(.06, .34, .06, P_, x=5.1, y=6.0, z=.03); signal(h2, 0, 2.35, -.30, .92, back=False); h2.box(.06, .05, .22, P_, y=2.52, z=-.14); h2.box(.06, .05, .22, P_, y=3.36, z=-.14)
    return p

def octagon(m, r, z, st, y, face=-1, phase=PI/8):
    pts = [(r*cos(phase+k*PI/4), y+r*sin(phase+k*PI/4), z) for k in range(8)]; m.raw(pts[::-1] if face < 0 else pts, None, st)

def letters(m, s, x, y, z, h, st, t=.2):
    """Stencil capitals from bars, facing -z, centred on x."""
    F = {'T': [(0,1,1,1),(.5,0,.5,1)], '9': [(0,.5,0,1),(0,1,1,1),(1,0,1,1),(0,.5,1,.5),(0,0,1,0)], '0': [(0,0,0,1),(1,0,1,1),(0,1,1,1),(0,0,1,0)], '1': [(.5,0,.5,1),(.2,.8,.5,1)]}
    w = h*.55; gap = w*1.4; n = len(s); th = h*t/2
    for i, ch in enumerate(s):
        x0 = x + (n-1)/2*gap - i*gap + w/2     # the viewer's left is +x
        for a, b, c, d in F.get(ch, []):
            A = Vector((x0-a*w, y+b*h, z)); B = Vector((x0-c*w, y+d*h, z)); D = (B-A).normalized(); N = Vector((-D.y, D.x, 0))*th; A = A-D*th; B = B+D*th
            q = [A-N, B-N, B+N, A+N]; nn = (q[1]-q[0]).cross(q[2]-q[0]); m.raw(q if nn.z < 0 else q[::-1], None, st)

def sign_stop():
    p = Prop('sign_stop', .05); a = p.k(warp=.09); b = p.k(); c = p.k(warp=.0); y = 2.55; g = paint('#8d9193', .5, smooth=50)
    c.cyl(.14, .05, CONC, seg=10); pole(b, .038, .038, .04, 1.5, g, 8); b.cyl(.040, .22, STRIP, y=1.05, seg=8, caps=False); pole(a, .038, .038, 1.5, 3.15, g, 8); LOW or a.cyl(.040, .012, BLACK, y=3.148, seg=8); a.box(.10, .04, .05, g, y=2.86, z=-.035); a.box(.10, .04, .05, g, y=2.20, z=-.035)
    a.panel(1.22, 1.22, LIT('posters', .20), y=y-.61, z=-.075, uv=RC('posters', 'sign_dontstop')); octagon(a, .60, -.062, S('#8d9193', MATTE, .5), y, 1); a.panel(.86, .2, LIT('posters', .16), y=y-.86, z=-.07, uv=RC('posters', 'plate_wrecked')); a.panel(.84, .18, S('#8d9193', MATTE, .5), y=y-.85, z=-.062, ry=PI); a.torn.box(.06, .01, .06, TORN, y=1.5); b.torn.box(.06, .01, .06, TORN, y=1.495)
    return p

def sign_arrow():
    """Bend marker: four reflecting chevrons on a black board, grey metal behind, on two galvanised posts."""
    p = Prop('sign_arrow', .04); a = p.k(); b = p.k(); c = p.k(warp=.02); d = p.k(warp=.02); w, h, y = 2.3, .95, .95; bk = S('#17181a', MATTE, .5, smooth=5); rim = paint('#9a9ea0', .5)
    for m, sx in ((a, -1), (b, 1)):
        m.box(w/2, h, .035, bk, x=sx*w/4, y=y, z=.0); m.box(w/2, .035, .06, rim, x=sx*w/4, y=y+h-.01); m.box(w/2, .035, .06, rim, x=sx*w/4, y=y-.025); m.box(.03, h, .06, rim, x=sx*(w/2-.0), y=y)
        for q in (.17, .72): LOW or m.box(w/2-.02, .05, .04, GALV, x=sx*w/4, y=y+q, z=.036)
    for i in range(4):   # chevrons pointing to the driver's right (-x)
        x0 = .86-i*.56; m = b if x0 > .1 else a; t = .27
        for s in (1, -1): q = [(x0+t, y+h/2+s*.40, -.024), (x0, y+h/2+s*.40, -.024), (x0-.36, y+h/2, -.024), (x0-.36+t, y+h/2, -.024)]; m.raw(q[::-1] if s > 0 else q, None, glow('#ffb21f', .27))
    for m, sx in ((c, -1), (d, 1)): m.box(.075, 1.95, .06, GALV, x=sx*.8, z=.085); m.bar((sx*.8, 1.1, .1), (sx*.8, 0, .55), .026, GALV)
    return p

def parking_meter():
    """Pay post: slim graphite body, a screen under a hood, a little sun panel."""
    p = Prop('parking_meter', .02); a = p.k(); b = p.k(); st = S('#41474a', MATTE, .55, smooth=50); blue = coat('#1c5aa0', .5)
    b.cyl(.13, .02, GALV, seg=12); b.lathe([(.05, .02), (.045, .10), (.045, 1.08)], 10, st); b.cyl(.0465, .08, STRIP, y=.80, seg=10, caps=False)
    a.box(.21, .37, .15, st, y=1.06, bevel=.028); a.box(.17, .20, .13, st, y=1.40, bevel=.03, taper=(.9, .7)); a.box(.155, .10, .012, S('#0c1113', MATTE, .9), y=1.29, z=-.074, rx=-.12); a.panel(.115, .055, glow('#cfe6d8', .34), y=1.315, z=-.083, rx=-.12)
    a.box(.10, .035, .014, BLACK, y=1.225, z=-.078); a.box(.06, .05, .014, INOX, x=.05, y=1.15, z=-.076); a.box(.05, .012, .016, GREENLED, x=-.045, y=1.175, z=-.076); a.box(.13, .008, .10, S('#10151c', MATTE, .95), y=1.598, z=.0, rx=-.15); a.cyl(.072, .012, blue, y=1.50, z=-.066, axis='z', seg=12); a.box(.012, .06, .004, WHITE, x=.012, y=1.47, z=-.074); a.cyl(.02, .004, WHITE, x=-.004, y=1.515, z=-.074, axis='z', seg=8)
    return p

def mailbox():
    """Pillar box with a rounded top: enamelled steel, a chrome lip, a little envelope."""
    p = Prop('mailbox', .035); a = p.k(); b = p.k(); c = p.k(warp=.01); st = worn('#24476e', .55, kind=PAINT, smooth=50); w = .66
    for sx in (-1, 1):
        for sz in (-1, 1): c.box(.06, .20, .06, GRAPH2, x=sx*.26, z=sz*.22)
    b.box(w, .58, .60, st, y=.18, bevel=.012); LOW or b.box(w+.012, .02, .612, GRAPH2, y=.735)
    n = 4 if LOW else 8; pts = [(-.30, 0), (-.30, .37)] + [(-.30*cos(t), .37+.30*sin(t)) for t in [PI*i/n for i in range(1, n)]] + [(.30, .37), (.30, 0)]
    a.extrude(pts, w, st, axis='x', bevel=.012, y=.755); a.box(.46, .035, .03, DARK, y=1.155, z=-.302); a.box(.50, .10, .02, INOX, y=1.17, z=-.325, rx=-.45); a.box(.12, .02, .035, INOX, y=1.20, z=-.35) if not LOW else None
    a.box(w+.02, .035, .02, STRIP, y=.80, z=-.305); a.box(w+.02, .035, .02, STRIP, y=.80, z=.305)
    for q in (0, PI):
        a.at(0, .885, 0, ry=q); a.raw([(-.15, 0, -.3045), (-.15, .19, -.3045), (.15, .19, -.3045), (.15, 0, -.3045)], None, glow('#f4efe2', .16)); LOW or a.raw([(-.15, .19, -.307), (.15, .19, -.307), (0, .075, -.307)], None, S('#c9c4b6', MATTE, .4)); a.pop()
    if not LOW: b.box(.26, .20, .006, WHITE, x=.0, y=.42, z=-.302); b.panel(.22, .06, PIC('posters'), y=.52, z=-.3065, uv=RC('posters', 'plate_oops')); b.box(.03, .05, .02, INOX, x=.24, y=.40, z=-.30)
    return p

def newsbox():
    """Newspaper box: steel hood with a window for the front page, coin slot, two legs."""
    p = Prop('newsbox', .03); a = p.k(); b = p.k(); st = plate('#ffffff'); dk = plate('#c4c4c4')
    for x in (-.22, .22): b.box(.05, .33, .40, GRAPH2, x=x, y=.02, skip=('+y', '-y')); b.box(.09, .02, .50, GRAPH2, x=x, skip=('-y',))
    b.box(.62, .32, .54, st, y=.34, bevel=.015); LOW or b.box(.50, .20, .012, dk, y=.40, z=-.27); a.box(.62, .56, .54, st, y=.665, bevel=.018, taper=(1, .80)); a.box(.62, .05, .34, dk, y=1.21, z=.03)
    LOW or a.box(.46, .47, .012, BLACK, y=.70, z=-.262, rx=.095); a.panel(.36, .42, LIT('posters', .20), y=.725, z=-.268, rx=.095, uv=RC('posters', 'poster_notice')); a.box(.20, .022, .035, INOX, y=.685, z=-.285); a.box(.10, .13, .10, dk, x=.20, y=1.13, z=-.10, bevel=.012) if not LOW else None; b.box(.625, .035, .545, STRIP, y=.60)
    return p

# ------------------------------------------------------------------------------------------------ booths, stalls, machines
def phonebox():
    """Phone kiosk: graphite frame, frosted glass below, clear above (so nothing to see), a lit header with a receiver on it."""
    p = Prop('phonebox', .04); W, H = 1.15, 2.72; fr = S('#2c3033', MATTE, .55); a = p.k(); l = p.k(); r = p.k(); b = p.k(); d = p.k(); hd = coat('#1f5f8c', .5)
    a.box(W+.12, .30, W+.12, fr, y=H-.30, bevel=.02); a.box(W-.05, .06, W-.05, S('#3a3f42', MATTE, .4), y=H, bevel=.015); a.box(.30, .05, .22, S('#10151c', MATTE, .95), x=.1, y=H+.06, z=.1, rx=-.12)
    for q in (0, PI): a.at(0, 0, 0, ry=q); a.panel(W-.02, .20, glow('#4fa8d8', .22), y=H-.25, z=-W/2-.064); a.pop()
    if not LOW:       # the receiver
        z = -W/2-.069; a.sign([(-.12, H-.165), (-.12, H-.130), (.12, H-.130), (.12, H-.165)], z, WHITE); [a.sign([(sx*.125-.038, H-.215), (sx*.125-.038, H-.145), (sx*.125+.038, H-.145), (sx*.125+.038, H-.215)], z, WHITE) for sx in (-1, 1)]
    a.raw([(-.42, H-.335, -.42), (.42, H-.335, -.42), (.42, H-.335, .42), (-.42, H-.335, .42)], None, COOL)
    for m, sx in ((l, -1), (r, 1)):
        for sz in (-1, 1): m.box(.07, H-.3, .07, fr, x=sx*(W/2-.0), z=sz*(W/2-.0), bevel=.012)
        for y, h in ((.06, .10), (.92, .05), (2.34, .06)): m.box(.05, h, W-.07, fr, x=sx*W/2, y=y)
        pane_glass(m, .012, .76, W-.07, FROST, x=sx*W/2, y=.16)
        m.box(.018, .07, W-.08, S('#d5dadb', MATTE, .3), x=sx*W/2, y=1.36)
    b.box(W, H-.35, .05, S('#3a3f42', MATTE, .5), y=.04, z=W/2, bevel=.01); b.box(.50, .92, .13, paint('#7f8486', .6), y=.98, z=W/2-.09, bevel=.018); b.box(.22, .10, .012, S('#0c1113', MATTE, .9), x=.06, y=1.70, z=W/2-.16); b.panel(.18, .06, glow('#bfe0ff', .4), x=.06, y=1.72, z=W/2-.168)
    for i in range(12 if not LOW else 0): b.sign([(.02+(i % 3)*.045+u*.015, 1.42+(i//3)*.045+v*.013) for u, v in ((-1, -1), (-1, 1), (1, 1), (1, -1))], W/2-.158, S('#d8dadb', MATTE, .4))
    b.box(.07, .30, .06, BLACK, x=-.16, y=1.36, z=W/2-.18, bevel=.014); LOW or b.tube([(-.16, 1.36, W/2-.19), (-.13, 1.08, W/2-.26), (.02, 1.02, W/2-.24), (.08, 1.22, W/2-.17)], .010, STEEL, seg=4, caps=False); b.box(.62, .03, .26, fr, y=.90, z=W/2-.15); b.panel(.30, .38, PIC('posters'), x=.40, y=1.55, z=W/2-.03, uv=RC('posters', 'poster_notice'))
    d.box(.045, H-.45, .04, fr, x=-W/2+.065, y=.05, z=-W/2-.01); d.box(.045, H-.45, .04, fr, x=W/2-.065, y=.05, z=-W/2-.01); d.box(W-.17, .16, .035, fr, y=.05, z=-W/2-.01); d.box(W-.17, .045, .035, fr, y=1.0, z=-W/2-.01); d.box(W-.17, .045, .035, fr, y=H-.44, z=-W/2-.01); pane_glass(d, W-.17, .79, .012, FROST, y=.21, z=-W/2-.01); d.box(.026, .5, .026, INOX, x=.42, y=.82, z=-W/2-.065)
    return p

def awning(w, d, y, z, n, c, trim, drop, val, parts, sway=.06):
    """Canvas roof on a frame, sagging between its ribs, sloping to the front (-z), with a hanging edge. Two sided."""
    st = cast(c, m=3.4, g=.02); st.kind = FLAG; st.glow = sway*.2; st.smooth = 80; vs = cast(trim, m=3.4, g=.02); vs.kind = FLAG; vs.glow = sway; un = cast(mixc(c, '#1c1a18', .35), m=3.4, g=0); un.kind = FLAG; un.glow = sway*.2
    if LOW: n = len(parts)
    for i in range(n):
        x0, x1 = -w/2+w*i/n, -w/2+w*(i+1)/n; xm = (x0+x1)/2; t = parts[min(len(parts)-1, i*len(parts)//n)]; A, B, C, D = (x0, y, z), (x1, y, z), (x1, y-drop, z-d), (x0, y-drop, z-d); M = (xm, y-drop*.5-.045, z-d*.5); E, F = (x1, y-drop-val, z-d-.02), (x0, y-drop-val, z-d-.02)
        if LOW: t.raw([A, B, C, D], None, st); t.raw([D, C, B, A], None, un); t.raw([D, C, E, F], None, vs); t.raw([F, E, C, D], None, vs); continue
        for q in ((A, B), (B, C), (C, D), (D, A)): t.raw([q[0], q[1], M], None, st)
        t.raw([D, C, B, A], None, un)
        t.raw([D, C, E, F], None, vs); t.raw([F, E, C, D], None, vs)

def lantern(m, x, y, z, c='#ff8a4a', r=.15):
    """Paper lantern with a dark ring above and below."""
    m.ball(r, glow(c, .40), x, y, z, seg=8, rings=4, sy=1.12); LOW or m.cyl(r*.45, .04, DARK, x=x, y=y+r*1.0, z=z, seg=6, caps=False)

def noodle_stall():
    p = Prop('noodle_stall', .02); W = 2.8; a = p.k(); b = p.k(); c = p.k(); d = p.k(); e = p.k(); f = p.k(); bd = tiled('#6a4a34', 'planks', 3.2, '#6a4a34', .15); top = wood('#a5804f'); fr = GRAPH2
    for m, sx in ((a, -1), (b, 1)):
        m.box(W/2, .92, .10, bd, x=sx*W/4, y=.10, z=-.62, skip=('+y', '-y')); m.box(W/2, .05, .50, top, x=sx*W/4, y=1.02, z=-.72); m.box(W/2, .08, .06, fr, x=sx*W/4, y=.02, z=-.64, skip=('+y', '-y')); m.box(.06, .92, 1.1, bd, x=sx*(W/2-.04), y=.10, z=-.05, skip=('+y', '-y')); m.box(W/2-.1, .02, .02, WARM, x=sx*W/4, y=.985, z=-.90)
    b.panel(1.16, .573, PIC('billboards'), x=.62, y=.27, z=-.678, uv=RC('billboards', 'noodles')); a.box(.62, .44, .02, S('#1a1c1b', MATTE, .15), x=-.72, y=.36, z=-.68); a.panel(.36, .36, LIT('neon', .30), x=-.72, y=.40, z=-.694, uv=RC('neon', 'bowl'))
    for sx in (-1, 1): m = c if sx < 0 else d; m.box(.06, 2.70, .06, fr, x=sx*(W/2-.06), z=.55, skip=('+y', '-y')); m.box(.06, 2.30, .06, fr, x=sx*(W/2-.06), z=-.60, skip=('+y', '-y')); m.bar((sx*(W/2-.02), 2.64, .60), (sx*(W/2-.02), 2.31, -.96), .02, fr)
    awning(W+.3, 1.75, 2.72, .72, 6, '#7d231c', '#d6ccb6', .40, .20, [c, d]); c.box(W/2, .03, .05, WARM, x=-W/4, y=2.50, z=.1); d.box(W/2, .03, .05, WARM, x=W/4, y=2.50, z=.1)
    e.box(W-.3, .82, .55, INOX, y=.08, z=.35, skip=('-y',)); e.box(W-.26, .03, .60, INOX, y=.90, z=.35); e.cyl(.21, .32, STEEL, x=-.72, y=.93, z=.34, seg=14, caps=False); e.lathe([(.215, 1.25), (.10, 1.295), (0, 1.31)], 12, STEEL, x=-.72, z=.34); e.cyl(.17, .20, STEEL, x=-.18, y=.93, z=.36, seg=12, caps=False); LOW or e.raw([(-.18+cos(k*PI/6)*.165, 1.10, .36+sin(k*PI/6)*.165) for k in range(12)][::-1], None, S('#b8762c', MATTE, .8))
    for i, x in enumerate((.40, .74, 1.08)): LOW or e.lathe([(.05, .93), (.115, 1.03), (0, .985)], 8, S(('#e4e0d6', '#a63a2a', '#e4e0d6', '#33424a')[i], MATTE, .75, smooth=50), x=x, z=.28)
    e.box(1.5, .03, .22, top, x=.45, y=1.62, z=.52); LOW or [e.box(.12, .16+.04*(i % 3), .12, S(('#7c3b28', '#d2c6a8', '#46563c', '#8f7a4c')[i % 4], MATTE, .3), x=-.10+i*.20, y=1.65, z=.52, skip=('-y',)) for i in range(6)]
    f.box(2.70, .72, .09, S('#17191a', MATTE, .5), y=2.73, z=-.55); f.box(2.74, .03, .12, GRAPH, y=2.715, z=-.55); f.box(2.74, .03, .12, GRAPH, y=3.43, z=-.55); f.panel(2.55, .62, LIT('neon', .46), y=2.78, z=-.60, uv=RC('neon', 'noodles')); f.panel(2.55, .62, LIT('neon', .46), y=2.78, z=-.50, ry=PI, uv=RC('neon', 'noodles')); [f.box(.03, .5, .03, fr, x=x, y=2.3, z=-.55) for x in (-1.2, 1.2)]
    for i, x in enumerate((-1.18, -.59, 0, .59, 1.18)): lantern(c if x < 0 else d, x, 2.0, -1.02, '#ff7d3c' if i % 2 == 0 else '#ffc890', .125)
    for x in (-.85, 0, .85): g = (a if x < 0 else b); g.cyl(.165, .035, wood('#8a6844'), x=x, y=.665, z=-1.24, seg=10); g.cyl(.022, .64, STEEL, x=x, y=.025, z=-1.24, seg=5, caps=False); g.lathe([(.155, .008), (.02, .035)], 10, STEEL, x=x, z=-1.24)
    return p

def fruit_stall():
    """Market barrow: slatted boxes of fruit on a stepped stand under a green canvas."""
    p = Prop('fruit_stall', .02); W = 2.7; a = p.k(); b = p.k(); c = p.k(); d = p.k(); e = p.k(); r = random.Random(6); fr = [('#d9731a', .13), ('#a81f1c', .12), ('#7c9a2c', .125), ('#d8b41f', .13), ('#5a2340', .10), ('#c2502a', .125)]; st = GRAPH2; bx = wood('#b39265'); bx2 = wood('#9b7d56')
    for m, sx in ((a, -1), (b, 1)):
        m.box(.056, .72, .056, st, x=sx*(W/2-.1), z=-.55, skip=('+y', '-y')); m.box(.056, 1.1, .056, st, x=sx*(W/2-.1), z=.5, skip=('+y', '-y')); m.box(.05, .05, 1.1, st, x=sx*(W/2-.1), y=.36, z=-.02); m.box(W/2-.02, .30, .03, tiled('#3b5442', 'planks', 3.0, '#3b5442', .2), x=sx*W/4, y=.40, z=-.60); m.box(W/2-.1, .05, .05, st, x=sx*W/4, y=.66, z=-.52); m.box(W/2-.1, .05, .05, st, x=sx*W/4, y=1.02, z=.22)
    n = 0
    for row in range(2):
        for i in range(3):
            m = (a, e, b)[i]; x = (i-1)*.88; m.at(x, .74+row*.33, -.36+row*.56, rx=-.42); w, dd = .82, .56
            if LOW: m.box(w, .13, dd, bx, skip=('+y', '-y'))
            for sz in (() if LOW else (-1, 1)): m.box(w, .15, .02, bx, z=sz*dd/2, skip=('+x', '-x', '-y'))
            for sx in (() if LOW else (-1, 1)): m.box(.02, .15, dd, bx2, x=sx*w/2, skip=('-y', '+z', '-z'))
            m.raw([(-w/2, .035, dd/2), (w/2, .035, dd/2), (w/2, .035, -dd/2), (-w/2, .035, -dd/2)], None, S('#2c2119', MATTE)); col, R = fr[n % 6]; n += 1; fs = [coat(col, .55, smooth=100), coat(tuple(mixc(col, '#3a2410', .18)), .55, smooth=100), coat(tuple(mixc(col, '#e8c060', .16)), .55, smooth=100)]
            if LOW: m.ball(.36, S(col, MATTE, .5, smooth=100), 0, .09, 0, ico=1, sy=.36, sz=.68)
            else:
                for j in range(5): m.ball(R, fs[(j+n) % 3], -.26+(j % 3)*.26+r.uniform(-.02, .02), .10+r.uniform(0, .03)+.02*(j//3), -.13+(j//3)*.24+r.uniform(-.02, .02), ico=1)
                m.panel(.16, .10, S('#e9e4d6', MATTE, .3), x=.22, y=.10, z=-.296)
            m.pop()
    for sx in (-1, 1): m = c if sx < 0 else d; m.box(.056, 2.52, .056, st, x=sx*(W/2-.05), z=.66, skip=('+y', '-y')); m.bar((sx*(W/2-.05), 2.12, -.86), (sx*(W/2-.05), 2.50, .66), .018, st); m.bar((sx*(W/2-.05), 1.5, .66), (sx*(W/2-.05), 2.28, -.2), .016, st)
    awning(W+.25, 1.65, 2.55, .72, 4, '#2f4a3a', '#d2c9b4', .38, .18, [c, d]); c.bar((-1.25, 1.96, -.86), (0, 1.93, -.86), .008, BLACK, seg=3); d.bar((0, 1.93, -.86), (1.25, 1.96, -.86), .008, BLACK, seg=3)
    (c.bulbs([(-1.2+i*.48, 1.89, -.86) for i in range(3)], WARM, .045), d.bulbs([(.24+i*.48, 1.89, -.86) for i in range(3)], WARM, .045))
    return p

def kiosk():
    """Eight-sided newspaper kiosk: dark green painted steel, a zinc roof, posters in frames, a warm counter to the front."""
    p = Prop('kiosk', .03); R = 1.35; n = 8; gr = worn('#26382f', .5); gd = worn('#1d2b25', .5); zn = paint('#697072', .45, smooth=20); roof = p.k(); base = p.k(); Q = [p.k() for _ in range(4)]; ph = PI/8
    P = lambda k, r, y: (r*cos(ph+k*PI/4), y, r*sin(ph+k*PI/4)); mags = ['#c9b48a', '#8a3a2a', '#39607a', '#d9d4c6', '#5b6b3e', '#a8762c']; rr = random.Random(9)
    for k in range(n):
        m = Q[k//2]; mid = [(x+y)/2 for x, y in zip(P(k, R, 0), P(k+1, R, 0))]; an = math.atan2(-mid[0], -mid[2]); w = 2*R*sin(PI/8); front = abs(((an+PI) % (2*PI))-PI) < .3
        m.at(mid[0], 0, mid[2], ry=an); m.box(w, .86, .05, gr, y=.0, z=.02, skip=('+x', '-x', '+y', '-y')); LOW or m.box(w*.72, .56, .02, gd, y=.17, z=-.012, skip=('+z', '-y')); m.box(w, .26, .05, gd, y=2.34, z=.02, skip=('+x', '-x', '+y')); m.box(w*.98, .045, .10, gd, y=.86, z=-.02, skip=('+x', '-x', '+z'))
        if front:
            m.box(w, .05, .42, wood('#8d6844'), y=.90, z=-.14, bevel=.008); m.panel(w*.94, 1.40, glow('#ffcf94', .22), y=.95, z=.12); m.box(w*.9, .03, .16, gd, y=1.46, z=.06)
            for i in range(0 if LOW else 5): m.box(.10, .16, .02, S(mags[i], MATTE, .5), x=(i-2)*.145, y=1.49, z=.03, rx=-.1); m.box(.13, .012+.012*(i % 3), .18, S(mags[(i+2) % 6], MATTE, .5), x=(i-2)*.165, y=.95, z=-.20)
        else:
            m.panel(w*.96, 1.48, S('#15181a', MATTE, .75), y=.88, z=.0); m.panel(w*.96, 1.48, S('#8d8474', MATTE, .2), y=.88, z=.02, ry=PI); pn = ('poster_show', 'poster_crew', 'poster_ices', 'poster_bumper', 'poster_notice')[k % 5]; m.panel(w*.80, w*1.03, LIT('posters', .20), y=1.05, z=-.012, uv=RC('posters', pn))
            for x in (-1, 1): m.box(.03, 1.40, .03, INOX, x=x*w*.45, y=.92, z=-.01, skip=('+z', '+y', '-y'))
            m.box(w*.9, .03, .03, INOX, y=2.27, z=-.01, skip=('+z', '+x', '-x'))
        m.pop(); m.tube([P(k, R+.01, 0), P(k, R+.01, 2.6)], .042, gd, seg=6, caps=False)
        a, b = P(k, R+.45, 2.56), P(k+1, R+.45, 2.56); c, d = P(k, R*.72, 3.02), P(k+1, R*.72, 3.02); roof.raw([a, c, d, b], None, zn); roof.raw([c, P(k, .28, 3.46), P(k+1, .28, 3.46), d], None, zn); roof.raw([b, P(k+1, .1, 2.6), P(k, .1, 2.6), a], None, S('#cfc8b8', MATTE, .3)); roof.raw([P(k, R+.45, 2.50), a, b, P(k+1, R+.45, 2.50)], None, gd)
        LOW or roof.tube([a, c, P(k, .28, 3.46)], .014, zn, seg=3, caps=False)
        q = [(u+v)/2*.92 for u, v in zip(P(k, R+.30, 0), P(k+1, R+.30, 0))]; LOW or roof.box(.26, .02, .05, WARM, x=q[0], y=2.555, z=q[2], ry=an)
    roof.cyl(.28, .10, zn, y=3.45, seg=8, phase=ph); roof.lathe([(.16, 3.55), (.06, 3.62), (.05, 3.70), (.075, 3.76), (.0, 3.88)], 8, zn); base.cyl(R+.12, .05, CONC, seg=8, phase=ph)
    return p

def vending_machine():
    """Drinks machine: black steel, a lit window with rows of cans, a panel to pay with a card, printed sides."""
    p = Prop('vending_machine', .03); W, H, D = 1.12, 2.15, .86; st = S('#1d1f21', MATTE, .6); a = p.k(); b = p.k(); c = p.k(warp=.05); q = p.k(); f = -D/2+.02; V = RC('billboards', 'voltgoat'); art = (lerp(V[0], V[2], .52), V[1], lerp(V[0], V[2], .98), V[3])
    a.box(W, H/2, D*.86, st, y=H/2, z=D*.08, bevel=.018); b.box(W, H/2-.05, D*.86, st, y=.05, z=D*.08, bevel=.018); b.box(W-.1, .06, D*.7, DARK, z=D*.08)
    for sx in (-1, 1): a.panel(.66, .98, PIC('billboards'), x=sx*(W/2+.004), y=H/2+.03, z=.07, ry=sx*PI/2*-1, uv=(art[0], lerp(art[1], art[3], .5), art[2], art[3])); b.panel(.66, .98, PIC('billboards'), x=sx*(W/2+.004), y=.08, z=.07, ry=sx*PI/2*-1, uv=(art[0], art[1], art[2], lerp(art[1], art[3], .5)))
    c.box(W, H-.10, .09, S('#121314', MATTE, .7), y=.07, z=f+.10, bevel=.018); c.panel(.76, 1.34, glow('#8f9aa6', .10), x=.13, y=.70, z=f+.052); cc = ['#8fb60f', '#17181a', '#b8301c', '#d8d4ca', '#1f6a96', '#d98a14']
    for i in range(4):
        for j in range(6):
            x = .13-.315+j*.126; y = .745+i*.33; s_ = S(cc[(i*2+j//2) % 6], PAINT, .5, smooth=80)
            if LOW: c.panel(.09, .18, s_, x=x, y=y, z=f+.048)
            else: q_ = [(x-.044, f+.052), (x-.024, f+.026), (x+.024, f+.026), (x+.044, f+.052)]; [c.raw([(u[0], y, u[1]), (u[0], y+.17, u[1]), (v[0], y+.17, v[1]), (v[0], y, v[1])], None, s_) for u, v in zip(q_, q_[1:])]
        c.box(.76, .022, .05, S('#d4d8da', MATTE, .5), x=.13, y=.715+i*.33, z=f+.035); c.box(.76, .014, .012, glow('#eef4ff', .5), x=.13, y=.700+i*.33, z=f+.022) if not LOW else None
    for x in (.13-.395, .13+.395): c.box(.03, 1.40, .03, GRAPH2, x=x, y=.67, z=f+.03)
    c.box(.20, .95, .02, S('#26292b', MATTE, .6), x=-.40, y=.86, z=f+.045, bevel=.006); c.panel(.13, .085, glow('#cfe4ff', .45), x=-.40, y=1.62, z=f+.030); c.box(.12, .13, .03, BLACK, x=-.40, y=1.34, z=f+.03, bevel=.008); c.box(.05, .012, .034, GREENLED, x=-.40, y=1.44, z=f+.028); c.box(.10, .05, .02, INOX, x=-.40, y=1.18, z=f+.03)
    c.box(.70, .20, .02, DARK, x=.13, y=.36, z=f+.05); c.box(.74, .03, .03, INOX, x=.13, y=.56, z=f+.045); c.box(.86, .05, .012, glow('#a6d41e', .5), y=2.06, z=f+.05); q.box(.7, .3, .5, STEEL, y=.2, z=.1)
    return p

def bus_shelter():
    """Bus shelter: graphite aluminium, a thin roof with LED strips, clear glass you only see by its frosted band, a light box with posters at the end."""
    p = Prop('bus_shelter', .03); W, H, D = 3.9, 2.68, 1.45; fr = S('#3a3e41', MATTE, .6); a = p.k(); a2 = p.k(); b = p.k(warp=.01); c = p.k(warp=.01); d = p.k(); e = p.k(); fz = S('#c9d0d2', MATTE, .3)
    for m, sx in ((a, -1), (a2, 1)):
        m.box(W/2+.1, .09, D+.33, fr, x=sx*(W/4+.05), y=H, z=-.1, bevel=.015); m.box(W/2+.08, .03, D+.1, S('#8f9698', MATTE, .4), x=sx*(W/4+.04), y=H+.09, z=-.1, skip=('-y',)); m.raw([(sx*W/4-W/4+.1, H-.004, -.42), (sx*W/4+W/4-.1, H-.004, -.42), (sx*W/4+W/4-.1, H-.004, -.32), (sx*W/4-W/4+.1, H-.004, -.32)], None, COOL); m.raw([(sx*W/4-W/4+.1, H-.004, .22), (sx*W/4+W/4-.1, H-.004, .22), (sx*W/4+W/4-.1, H-.004, .32), (sx*W/4-W/4+.1, H-.004, .32)], None, COOL)
        m.box(.03, .12, .03, fr, x=sx*W/4, y=H-.1, z=D/2)
    a.panel(1.1, .068, glow('#ffd9a8', .45), x=-1.0, y=H+.012, z=-D/2-.268)
    for m, sx in ((b, -1), (c, 1)):
        m.box(.07, H, .07, fr, x=sx*W/2, z=D/2, bevel=.01); m.box(.07, H, .07, fr, x=sx*.036, z=D/2, bevel=.01); m.box(.16, .02, .16, GALV, x=sx*W/2, z=D/2); m.box(W/2-.06, .05, .05, fr, x=sx*W/4, y=.30, z=D/2); m.box(W/2-.06, .05, .05, fr, x=sx*W/4, y=2.42, z=D/2)
        m.box(W/2-.1, .16, .012, fz, x=sx*W/4, y=1.18, z=D/2); m.box(W/2-.1, .03, .012, fz, x=sx*W/4, y=1.40, z=D/2)
    c.panel(.62, .80, PIC('posters'), x=1.2, y=1.50, z=D/2-.02, uv=RC('posters', 'poster_notice')); c.panel(.62, .80, S('#a9adae', MATTE, .4), x=1.2, y=1.50, z=D/2+.02, ry=PI)
    d.box(.16, 2.05, 1.25, S('#24272a', MATTE, .6), x=-W/2, y=.36, z=-.05, bevel=.016); d.box(.09, .38, .9, fr, x=-W/2, z=-.05)
    d.panel(1.10, 1.42, LIT('posters', .34), x=-W/2+.084, y=.72, z=-.05, ry=-PI/2, uv=RC('posters', 'poster_show')); d.panel(1.10, 1.42, LIT('posters', .34), x=-W/2-.084, y=.72, z=-.05, ry=PI/2, uv=RC('posters', 'poster_ices'))
    e.box(2.1, .045, .16, OAK, x=.55, y=.48, z=.24, bevel=0); e.box(2.1, .045, .16, OAK2, x=.55, y=.48, z=.43); [e.box(.05, .48, .30, fr, x=x, z=.34) for x in (-.3, 1.4)]
    return p

def portable_toilet():
    p = Prop('portable_toilet', .03); W, H = 1.3, 2.42; r = p.k(); d = p.k(); l = p.k(); q = p.k(); b = p.k(); lt = S('#d0d0d0', PAINT, .4); wh = S('#b9bbb8', MATTE, .4)
    n = 4; roof = [(-W/2-.03, 0), (-W/2+.02, .10)] + [(-.60+1.2*i/n, .14+.15*sin(PI*i/n)) for i in range(n+1)] + [(W/2-.02, .10), (W/2+.03, 0)]; r.extrude(roof[::-1], W+.06, S('#d6d9d6', MATTE, .45, smooth=50), axis='x', y=H); r.cyl(.055, .40, GRAPH2, x=.45, y=H+.08, z=.48, seg=8)
    d.box(W-.18, H-.26, .05, wh, y=.18, z=-W/2-.01, bevel=.012); d.box(W-.46, .78, .03, TINT, y=.32, z=-W/2-.035, bevel=.012); d.box(W-.46, .62, .03, TINT, y=1.18, z=-W/2-.035, bevel=.012); d.box(.03, .16, .05, BLACK, x=-.44, y=1.12, z=-W/2-.06); d.box(.10, .035, .02, GREENLED, x=-.42, y=1.36, z=-W/2-.045)
    for i in range(2 if LOW else 5): d.panel(.62, .024, S('#4c5153', MATTE, .3), y=1.92+i*(.10 if LOW else .045), z=-W/2-.040)
    d.panel(.20, .20, coat('#1c5aa0', .5), y=1.42, z=-W/2-.068, uv=None); d.raw([(-.035, 1.45, -W/2-.071), (-.035, 1.545, -W/2-.071), (.035, 1.545, -W/2-.071), (.035, 1.45, -W/2-.071)], None, WHITE); d.raw([(-.025, 1.56, -W/2-.071), (-.025, 1.60, -W/2-.071), (.025, 1.60, -W/2-.071), (.025, 1.56, -W/2-.071)], None, WHITE)
    for m, sx in ((l, -1), (q, 1)):
        m.box(.05, H-.12, W-.02, TINT, x=sx*W/2, y=.12, bevel=.012); m.box(.09, H-.04, .09, wh, x=sx*W/2, y=.04, z=-W/2, skip=('+y', '-y'))
        for i in range(3): m.box(.035, H-.85, .22, lt, x=sx*(W/2+.03), y=.35, z=(i-1)*.38, skip=('-x' if sx > 0 else '+x',))
        for i in range(2 if LOW else 4): m.box(.012, .03, W*.7, S('#5f6466', MATTE, .3), x=sx*(W/2+.032), y=H-.33+i*(.12 if LOW else .055))
    b.box(W-.02, H-.12, .05, TINT, y=.12, z=W/2, bevel=.012); b.panel(.56, .72, PIC('posters'), y=1.15, z=W/2+.032, ry=PI, uv=RC('posters', 'poster_bumper')); b.box(W+.05, .12, W+.05, PLASTIC, bevel=.012); b.box(.6, .5, .5, wh, y=.12, z=.3)
    return p

def generator():
    """Site generator in a sound-proof case on a skid, with the triangle that says keep your hands off."""
    p = Prop('generator', .05); W, H, D = 2.1, 1.20, 1.05; y_ = worn('#c08a1c', .5, kind=PAINT, edge='#cc9a34'); a = p.k(); b = p.k(); c = p.k(); d = p.k(); e = p.k(); dk = S('#1f2123', MATTE, .4)
    a.box(W/2, .82, D, y_, x=-W/4, y=.22, bevel=.02); b.box(W/2, .82, D, y_, x=W/4, y=.22, bevel=.02); c.box(W+.03, .13, D+.03, worn('#33373a', .5), y=1.04, bevel=.03, taper=(.97, .93)); c.cyl(.05, .36, RUST, x=.75, y=1.15, z=.25, seg=10); c.box(.13, .012, .13, STEEL, x=.78, y=1.52, z=.25, rz=.5); c.tube([(-.35, 1.17, 0), (-.35, 1.27, 0), (.05, 1.27, 0), (.05, 1.17, 0)], .025, STEEL, seg=6)
    for sz in (-1, 1): d.box(W+.10, .14, .13, GRAPH2, y=.02, z=sz*(D/2-.08), bevel=.012); LOW or [d.box(.24, .08, .14, DARK, x=sx*.45, y=.05, z=sz*(D/2-.08)) for sx in (-1, 1)]
    d.box(W, .08, D-.1, dk, y=.14)
    for q in (0, PI):
        z = -D/2-.004
        for m, sx in ((a, -1), (b, 1)): sx *= -1 if q else 1; m.at(0, 0, 0, ry=q); m.box(W/2-.16, .66, .012, worn('#cb9526', .5, kind=PAINT), x=sx*W/4, y=.30, z=z, bevel=.005) if not LOW else None; m.pop()
        b.at(0, 0, 0, ry=q); sx = -1 if q else 1
        for i in range(3 if LOW else 6): b.box(.62, .05, .02, dk, x=sx*.52, y=.42+i*(.16 if LOW else .075), z=z-.012, rx=.35 if not LOW else 0)
        b.pop(); a.at(0, 0, 0, ry=q); sx = 1 if q else -1; a.box(.50, .34, .02, dk, x=sx*.58, y=.52, z=z-.006, bevel=.006); a.panel(.20, .11, glow('#bfe8c8', .4), x=sx*.68, y=.70, z=z-.018); a.box(.045, .045, .02, REDLED, x=sx*.46, y=.76, z=z-.012); a.box(.045, .045, .02, GREENLED, x=sx*.46, y=.66, z=z-.012); a.panel(.26, .26, PIC('posters'), x=sx*.20, y=.62, z=z-.016, uv=RC('posters', 'sign_danger')); a.pop()
        c.at(0, 0, 0, ry=q); LOW or c.box(W-.1, .035, .006, STRIP, y=1.07, z=-D/2-.014); c.pop()
    e.box(.9, .5, .5, S('#4c5052', METAL, .4), y=.4); e.box(.4, .3, .4, RUST, x=.5, y=.4) if not LOW else None
    return p

def gas_pump():
    """Fuel dispenser: white steel, black glass with the numbers, two hoses, a lit sign with a flame on top."""
    p = Prop('gas_pump', .04); W, D = .92, .60; a = p.k(); b = p.k(); c = p.k(); d = p.k(warp=.01); r = worn('#a32018', .55, kind=PAINT); w = worn('#d3d2cb', .55); bl = S('#0d0f11', MATTE, .92)
    d.box(1.5, .14, 1.0, CONC, bevel=.025); d.box(1.49, .02, .99, S('#c99a1f', MATTE, .4), y=.135); b.box(W, .92, D, w, y=.155, bevel=.025); b.box(W+.01, .16, D+.01, GRAPH2, y=.155); a.box(W, .92, D, w, y=1.075, bevel=.025); a.box(W+.02, .07, D+.02, r, y=1.075); a.box(W-.05, .05, D-.05, GRAPH2, y=1.995); a.box(.10, .14, .10, GRAPH2, y=2.04)
    for q in (0, PI):
        a.at(0, 0, 0, ry=q); z = -D/2-.006; a.box(W-.14, .50, .014, bl, y=1.38, z=z, bevel=.005); a.panel(.44, .09, glow('#f3f6ff', .42), x=.05, y=1.73, z=z-.012); LOW or a.panel(.44, .09, glow('#f3f6ff', .42), x=.05, y=1.60, z=z-.012); LOW or a.panel(.30, .06, glow('#ffb648', .42), x=.12, y=1.48, z=z-.012); LOW or a.box(.13, .16, .03, GRAPH2, x=-.26, y=1.44, z=z-.012, bevel=.006); LOW or a.box(.07, .012, .034, GREENLED, x=-.26, y=1.565, z=z-.014); a.pop()
        b.at(0, 0, 0, ry=q); LOW or b.box(W-.20, .42, .010, S('#c4c3bc', MATTE, .5), y=.40, z=z); b.panel(.22, .22, PIC('posters'), x=.22, y=.50, z=z-.012, uv=RC('posters', 'sign_danger')); b.box(W-.04, .05, .008, STRIP, y=.94, z=z); b.pop()
    c.box(.86, .56, .20, S('#23272a', MATTE, .6), y=2.29, bevel=.03)
    for q in (0, PI): c.at(0, 0, 0, ry=q); c.panel(.76, .46, glow('#ffefd8', .22), y=2.34, z=-.104); flame(c, 0, 2.37, -.110, .40, coat('#c3301a', .5)); c.raw([(-.055, 2.385, -.113), (-.05, 2.46, -.113), (.02, 2.54, -.113), (.06, 2.44, -.113), (.05, 2.385, -.113)], None, coat('#e8a01c', .5)); c.pop()
    b.tube([(W/2+.02, 1.62, 0), (W/2+.20, 1.45, 0), (W/2+.27, .95, 0), (W/2+.20, .50, 0), (W/2+.10, .52, 0), (W/2+.07, 1.0, 0)], .022, BLACK, seg=6); b.box(.07, .24, .10, BLACK, x=W/2+.05, y=.98, bevel=.015); b.box(.04, .06, .16, GRAPH, x=W/2+.05, y=1.18, z=-.05); a.box(.10, .10, .12, GRAPH2, x=W/2+.03, y=1.58)
    b.torn.box(W*.8, .02, D*.8, DARK, y=1.065); a.torn.box(W*.8, .02, D*.8, DARK, y=1.08)
    return p

def container_small():
    """Ten-foot sea container. Ribs, rust and lettering are the photo surface 'container'; the frame, corner castings and door bars are real."""
    p = Prop('container_small', .10, seed=3); L, H, D = 3.4, 2.5, 2.4; ed = plate('#d6d6d6'); parts = [p.k() for _ in range(6)]; cs = S('#ffffff', PAINT, .35, col2='#d9d5ca', layer=LI('container')); cg = S('#ffffff', PAINT, .35, col2='#8f7058', layer=LI('corrugated')); cw = S('#5a5a58', MATTE, .2, layer=LI('corrugated'), col2='#6e4a30')
    def wall(m, w, h, ry, x, y, z, st, uv):
        m.panel(w, h, st, x=x, y=y, z=z, ry=ry, uv=uv)
        if not LOW: m.at(x, y, z, ry=ry); m.raw([(w/2, 0, .03), (w/2, h, .03), (-w/2, h, .03), (-w/2, 0, .03)], [(0, 0), (0, h/4), (w/4, h/4), (w/4, 0)], cw); m.pop()
    wall(parts[0], L-.2, H-.26, 0, 0, .13, -D/2+.05, cs, (.095, .02, .835, .98)); wall(parts[1], L-.2, H-.26, PI, 0, .13, D/2-.05, cs, (.095, .02, .835, .98)); wall(parts[2], D-.2, H-.26, PI/2, -L/2+.05, .13, 0, cg, (0, 0, .55, .56))
    dr = parts[3]
    for s in (-1, 1):
        dr.box(.05, H-.30, D/2-.11, ed, x=L/2-.03, y=.15, z=s*(D/4-.04)); dr.box(.03, .05, D/2-.2, ed, x=L/2+.005, y=.86, z=s*(D/4-.04)); dr.box(.03, .05, D/2-.2, ed, x=L/2+.005, y=1.62, z=s*(D/4-.04))
        for q in (.26, .84): dr.tube([(L/2+.035, .16, s*q), (L/2+.035, H-.18, s*q)], .017, GALV, seg=5, caps=False); dr.box(.03, .035, .26, GALV, x=L/2+.05, y=1.02, z=s*(q-.10)); LOW or [dr.box(.05, .07, .09, GALV, x=L/2+.02, y=y, z=s*q) for y in (.30, 1.24, 2.16)]
        dr.box(.006, .06, .5, STRIP, x=L/2+.004, y=.22, z=s*.55)
    parts[4].box(L-.1, .05, D-.1, tiled('#e4e4e4', 'corrugated', 3.0, '#8f7058', .3, PAINT), y=H-.09); parts[5].box(L-.1, .10, D-.1, S('#3a2f26', MATTE, .1), y=.02)
    for sx in (-1, 1):
        for sz in (-1, 1):
            m = parts[4 if sz > 0 else 5]; m.box(.13, H-.2, .13, ed, x=sx*(L/2-.065), y=.1, z=sz*(D/2-.065), skip=('+y', '-y')); m.box(.18, .12, .16, ed, x=sx*(L/2-.08), y=.0, z=sz*(D/2-.07)); parts[4].box(.18, .12, .16, ed, x=sx*(L/2-.08), y=H-.10, z=sz*(D/2-.07))
            LOW or parts[4].box(.07, .04, .006, DARK, x=sx*(L/2-.08), y=H-.06, z=sz*(D/2+.012)); LOW or m.box(.07, .04, .006, DARK, x=sx*(L/2-.08), y=.04, z=sz*(D/2+.012))
    for sz in (-1, 1): parts[4].box(L-.3, .10, .08, ed, y=H-.14, z=sz*(D/2-.05)); parts[5].box(L-.3, .14, .08, ed, y=.0, z=sz*(D/2-.05))
    for sx in (-1, 1): parts[4].box(.08, .12, D-.3, ed, x=sx*(L/2-.05), y=H-.15); parts[5].box(.08, .14, D-.3, ed, x=sx*(L/2-.05))
    return p

def scaffold():
    """Two bays of galvanised tube with couplers, scaffold boards, a printed banner on either side."""
    p = Prop('scaffold', .05); W, H, D = 3.0, 4.6, 1.3; tb = paint('#8f9395', .5, smooth=50); l = p.k(); r = p.k(); d1 = p.k(warp=.02); d2 = p.k(warp=.02); n = p.k(); br = p.k(); bd = [wood('#a88a60'), wood('#957a56'), wood('#8b806c')]
    for m, sx in ((l, -1), (r, 1)):
        for sz in (-1, 1): m.bar((sx*W/2, .02, sz*D/2), (sx*W/2, H, sz*D/2), .030, tb, seg=7); m.box(.17, .012, .17, GALV, x=sx*W/2, z=sz*D/2); LOW or [m.box(.085, .07, .085, S('#6f6a60', METAL, .4), x=sx*W/2, y=y, z=sz*D/2) for y in (1.96, 3.96)]
        for y in ((.5, 2.0, 4.0) if LOW else (.5, 1.3, 2.0, 2.95, 4.0, 4.45)): m.bar((sx*W/2, y, -D/2), (sx*W/2, y, D/2), .026, tb, seg=5) if not LOW else m.box(.05, .05, D, tb, x=sx*W/2, y=y)
    for m, y in ((d1, 2.05), (d2, 4.05)):
        for i in range(5): m.box(W+.15+(.06 if i % 2 else 0), .038, .225, bd[i % 3], y=y, z=-D/2+.14+i*.238)
        m.box(W+.1, .15, .025, bd[1], y=y+.04, z=-D/2-.01)
    for z in (-D/2, D/2):
        br.bar((-W/2, .15, z), (W/2, 1.95, z), .024, tb, seg=5); br.bar((-W/2, 2.2, z), (W/2, 3.95, z), .024, tb, seg=5)
        for y in ((3.0, H-.12) if LOW else (2.55, 3.05, H-.12)): br.bar((-W/2-.08, y, z), (W/2+.08, y, z), .024, tb, seg=5) if not LOW else br.box(W, .05, .05, tb, y=y, z=z)
    B_ = RC('billboards', 'overkill'); N_ = RC('billboards', 'nope'); w = (W-.1)/3
    for i in range(3): x = (1-i)*w; n.panel(w, (W-.1)/2.02, PIC('billboards'), x=x, y=2.52, z=-D/2-.06, uv=(lerp(B_[0], B_[2], i/3), B_[1], lerp(B_[0], B_[2], (i+1)/3), B_[3]))
    n.panel(W-.1, (W-.1)/2.02, S('#b7b3a8', MATTE, .2), y=2.52, z=-D/2-.05, ry=PI); n.panel(W-.1, (W-.1)/2.02, PIC('billboards'), y=2.52, z=D/2+.05, ry=PI, uv=N_); n.panel(W-.1, (W-.1)/2.02, S('#b7b3a8', MATTE, .2), y=2.52, z=D/2+.04)
    for z in (-D/2-.055, D/2+.045): [n.box(.02, .02, .03, GALV, x=x, y=y, z=z) for x in (-W/2+.03, W/2-.03) for y in (2.54, 3.93)] if not LOW else None
    br.bulbs([(-W/2+.4+i*.74, 1.90, -D/2-.04) for i in range(4)], WARM, .05)
    d2.cyl(.14, .26, S('#7c7f80', MATTE, .4, smooth=50), x=.8, y=4.09, z=.1, seg=10); d2.box(.42, .14, .2, BRICK, x=-.7, y=4.09, z=.1); d2.box(.42, .14, .2, BRICK, x=-.66, y=4.23, z=.12) if not LOW else None
    return p

def board(name, pic):
    """Poster board on two steel posts, 4.6 x 2.3 m, lit by three LED arms. The frame lies ROUND the picture and nothing lies behind it: a picture 8 mm in front of a box turned black in pieces from 100 m on.
    The other side is what the other side of a board is: ribbed sheet on rails. Eight of them, one per photograph; which one stands where is decided in src/world/districts/adverts.ts."""
    p = Prop(name, .06); W, H, Y = 4.6, 2.3, 2.5; P3 = [p.k() for _ in range(3)]; a = p.k(warp=.03); b = p.k(warp=.03); fr = S('#2c3032', MATTE, .55); ad = LIT('billboards', .22); R_ = RC('billboards', pic); e = .085; sheet = tiled('#8f9598', 'corrugated', 2.0, '#6c6a66', .3); rail_ = paint('#7c8184', .5); w = (W-2*e)/3
    for i, m in enumerate(P3):
        x = w-i*w; m.panel(w, H-2*e, ad, x=x, y=Y+e, z=-.030, uv=(lerp(R_[0], R_[2], i/3), R_[1], lerp(R_[0], R_[2], (i+1)/3), R_[3])); m.raw([(x-w/2, Y+e, .10), (x+w/2, Y+e, .10), (x+w/2, Y+H-e, .10), (x-w/2, Y+H-e, .10)], [((x-w/2)/2, .1), ((x+w/2)/2, .1), ((x+w/2)/2, 1.17), ((x-w/2)/2, 1.17)], sheet)
        for y in (Y, Y+H-e): m.box(w+(.17 if i != 1 else 0), e, .17, fr, x=x+(.085 if i == 0 else -.085 if i == 2 else 0), y=y, z=.035)
        if i != 1: m.box(e, H-2*e, .17, fr, x=(1 if i == 0 else -1)*(W/2-e/2), y=Y+e, z=.035)
        for y in ((Y+1.1,) if LOW else (Y+.45, Y+1.75)): m.box(w, .09, .05, rail_, x=x, y=y, z=.125)
        m.bar((x, Y+H, .04), (x, Y+H+.24, -.50), .016, fr); m.box(.62, .035, .12, fr, x=x, y=Y+H+.25, z=-.55, rx=-.5); m.box(.56, .012, .09, LED, x=x, y=Y+H+.238, z=-.545, rx=-.5)
    for m, sx in ((a, -1), (b, 1)): m.box(.15, Y+H-.35, .15, GALV, x=sx*W*.32, z=.22, bevel=.012); m.box(.16, .10, .16, STRIP, x=sx*W*.32, y=1.05, z=.22); m.box(.46, .10, .46, CONC, x=sx*W*.32, z=.22, bevel=.02); m.bar((sx*W*.32, .05, .88), (sx*W*.32, 2.6, .30), .035, GALV); m.box(.30, .06, .16, CONC, x=sx*W*.32, z=.84)
    return p
BOARDS = dict(billboard_small='grumbl', billboard_b='voltgoat', billboard_c='noodles', billboard_d='visit', billboard_e='static', billboard_f='nope', billboard_g='overkill', billboard_h='wreckline')

GLYPH = None
def say(m, text, x, y, h, z, st, wide):
    """Painted capitals, h high, at most `wide` wide, middle at x, facing -z. The same outlines as the painted signs of the city (glasshouse-letters.ts)."""
    global GLYPH
    if GLYPH is None:
        import re; t = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/world/districts/glasshouse-letters.ts')).read(); t = t[t.index('const ROUGH'):]
        GLYPH = {g: (int(w)/100, [tuple(float(v)/100 for v in q) for q in zip(*[iter(P.split())]*2)], [tuple(int(v) for v in q) for q in zip(*[iter(T.split())]*3)]) for g, w, P, T in re.findall(r"'(.)': \[(\d+), '([-\d ]*)', '([\d ]*)'\]", t)}
    W = sum(GLYPH[c][0] if c in GLYPH else .30 for c in text); k = min(h, wide/W); at = x+W*k/2
    for c in text:
        g = GLYPH.get(c)
        if g:
            for t in g[2]:
                P = [(at-g[1][i][0]*k, y+g[1][i][1]*h, z) for i in t]; n = (P[1][0]-P[0][0])*(P[2][1]-P[0][1])-(P[1][1]-P[0][1])*(P[2][0]-P[0][0]); m.raw(P if n < 0 else P[::-1], None, st)
        at -= (g[0] if g else .30)*k
def trail_board(name, lines, base, ink, tint=None, draw=None):
    """What stands beside a dirt track instead of an advert: planks on two posts, painted by hand, letters sawn out of plywood and nailed on (25 mm proud, so they throw a shadow and never flicker). One barn lamp on top."""
    p = Prop(name, .05); W, H, Y = 4.4, 2.15, 2.3; up, dn, a, b = p.k(), p.k(), p.k(warp=.02), p.k(warp=.02); r = random.Random(name); n = 9; h = H/n; post = wood('#76644f'); INK = S(ink, MATTE, .06, layer=LI('planks'), col2=ink, uv=uv_tile(4))
    if LOW:
        for m, k0, k1 in ((dn, 0, 4), (up, 4, 9)): m.box(W, h*(k1-k0), .045, wood(base[0]), y=Y+k0*h, z=0)
    else:
        for i in range(n): L = W+r.uniform(-.16, .16); (dn if i < 4 else up).box(L, h-.012, .036+r.uniform(0, .008), wood(base[i % len(base)]), x=r.uniform(-.05, .05), y=Y+i*h, rz=r.uniform(-.005, .005))
    (t0, h0), (t1, h1) = lines; say(up, t0, 0 if draw is None else -.55, Y+H*.62-h0/2+.13, h0, -.050, INK, 3.9 if draw is None else 2.75); say(dn, t1, 0, Y+.36, h1, -.050, S(tint or ink, MATTE, .06, layer=LI('planks'), col2=tint or ink, uv=uv_tile(4)), 3.9)
    if draw: draw(up, Y, INK)
    for m, sx in ((a, -1), (b, 1)): m.box(.15, Y+H+.12, .15, post, x=sx*1.45, z=.10); m.bar((sx*1.45, .0, .95), (sx*1.45, 2.3, .16), .055, post, seg=4); LOW or m.box(.16, .10, .16, STRIP, x=sx*1.45, y=1.05, z=.10)
    LOW or [up.box(.10, H-.2, .06, post, x=x, y=Y+.1, z=.05) for x in (-.5, .5)]; iron = S('#2a2c2d', MATTE, .4, smooth=50)
    up.bar((0, Y+H-.1, .06), (0, Y+H+.42, .02), .022, iron, seg=5); up.bar((0, Y+H+.42, .02), (0, Y+H+.42, -.55), .022, iron, seg=5); up.lathe([(.20, 0), (.19, .02), (.06, .13), (.03, .19)], 12, iron, x=0, y=Y+H+.23, z=-.55); up.ball(.065, WARM, 0, Y+H+.25, -.55, seg=8, rings=5)
    return p
def front(m, P, st):
    """Flat outline [(x, y, z)..], whichever way round it was written, facing -z."""
    m.raw(P if sum(P[i-1][0]*P[i][1]-P[i][0]*P[i-1][1] for i in range(len(P))) < 0 else P[::-1], None, st)
def d_egg(m, Y, ink):
    P = [(1.55+.36*sin(t)*(1-.16*cos(t)), Y+1.36+.46*cos(t), -.050) for t in [2*PI*i/14 for i in range(14)]]; front(m, P, S('#f4efe4', MATTE, .1, layer=LI('planks'), col2='#f4efe4', uv=uv_tile(4))); P = [(1.55+.13*sin(t), Y+1.24+.13*cos(t), -.075) for t in [2*PI*i/10 for i in range(10)]]; front(m, P, S('#d59a22', MATTE, .1))
def d_arrow(m, Y, ink):
    front(m, [(1.05, Y+1.20, -.05), (1.05, Y+1.52, -.05), (1.62, Y+1.52, -.05), (1.62, Y+1.20, -.05)], ink); front(m, [(1.60, Y+.92, -.05), (1.60, Y+1.80, -.05), (2.05, Y+1.36, -.05)], ink)
def d_goat(m, Y, ink):
    """Two horns, a face, a beard: whoever finds him, keep him."""
    for q in ([(1.38, 1.02), (1.72, 1.02), (1.84, 1.52), (1.26, 1.52)], [(1.40, .74), (1.55, .62), (1.70, .74), (1.70, 1.04), (1.40, 1.04)], [(1.26, 1.50), (1.40, 1.50), (1.18, 1.92), (1.06, 1.86)], [(1.70, 1.50), (1.84, 1.50), (2.04, 1.86), (1.92, 1.92)], [(1.20, 1.34), (1.30, 1.52), (.98, 1.42)], [(1.90, 1.34), (2.12, 1.42), (1.80, 1.52)]):
        front(m, [(x, Y+y, -.05) for x, y in q], ink)
    for x in (1.44, 1.66): front(m, [(x-.035, Y+1.30, -.075), (x+.035, Y+1.30, -.075), (x+.035, Y+1.38, -.075), (x-.035, Y+1.38, -.075)], S('#e8dfc8', MATTE, .1))
TRAILS = dict(billboard_trail_a=(('FRESH EGGS', .42), ('MIND THE CHICKEN', .30), ), billboard_trail_b=(('SHORT CUT', .46), ('IT IS NOT', .34)), billboard_trail_c=(('LOST GOAT', .44), ('HE KNOWS WHERE HE IS', .27)), billboard_trail_d=(('NO ADVERTS', .50), ('BEYOND THIS SIGN', .33)))
TRAIL_LOOK = dict(billboard_trail_a=(('#b0a284', '#a29577', '#b7aa8e'), '#5a2a20', '#2f3a30', d_egg), billboard_trail_b=(('#5d7168', '#66796f', '#54675e'), '#e2dac6', '#d8b45a', d_arrow), billboard_trail_c=(('#a8896a', '#977a5d', '#b09374'), '#2a2622', '#6a241a', d_goat), billboard_trail_d=(('#7c3a2e', '#85453a', '#733226'), '#e6dfcd', '#e6dfcd', None))

def neon_sign_post():
    """Diner sign, six metres: two steel posts, enamel boxes with neon letters, a yellow arrow set with bulbs, a star."""
    p = Prop('neon_sign_post', .05); po = p.k(); b1 = p.k(); b2 = p.k(); st = p.k(); case = worn('#23383d', .55); case2 = worn('#4a1f22', .55); ed = S('#a5a9ab', METAL, .6)
    for x in (-.28, .28): po.box(.13, 5.6, .13, paint('#85898b', .5), x=x, bevel=.01)
    po.box(1.0, .16, .70, CONC, bevel=.03); po.box(.70, .06, .05, GALV, y=1.4); po.box(.70, .06, .05, GALV, y=2.1)
    b1.box(2.6, .76, .26, case, y=2.62, bevel=.015); b2.box(2.6, 1.32, .26, case2, x=.25, y=3.42, bevel=.015)
    def outline(m, w, h, x, y, c):
        for s in (() if LOW else (-1, 1)): z = s*.150; LOW or m.box(w+.04, .03, .02, ed, x=x, y=y-.03, z=s*.13); LOW or m.box(w+.04, .03, .02, ed, x=x, y=y+h, z=s*.13); m.neon([(x-w/2, y, z), (x-w/2, y+h, z), (x+w/2, y+h, z), (x+w/2, y, z)], c, .013, close=True)
    outline(b1, 2.46, .62, 0, 2.69, glow('#ffd9a8', .75)); outline(b2, 2.46, 1.18, .25, 3.49, glow('#ff5a4a', .75))
    for q in (0, PI): b1.at(0, 0, 0, ry=q); b1.panel(2.2, .537, LIT('neon', .50), y=2.73, z=-.142, uv=RC('neon', 'allnight')); b1.pop(); b2.at(.25, 0, 0, ry=q); b2.panel(2.1, 1.034, LIT('neon', .55), y=3.56, z=-.142, uv=RC('neon', 'diner')); b2.pop()
    ar = worn('#c8921f', .5); path = [(-1.55, 3.0), (-1.75, 4.2), (-1.35, 5.2), (-.35, 5.75), (.8, 5.7)]
    for (x0, y0), (x1, y1), i in zip(path, path[1:], range(4)):
        L = math.hypot(x1-x0, y1-y0); st.at((x0+x1)/2, (y0+y1)/2, 0, rz=math.atan2(y1-y0, x1-x0)); st.box(L+.10, .28, .22, ar, y=-.14); st.pop()
        for s in (-1, 1): [(st.panel(.11, .11, WARM, x=lerp(x0, x1, q), y=lerp(y0, y1, q)-.055, z=s*.125, ry=0 if s < 0 else PI) if LOW else st.disc(.042, WARM, lerp(x0, x1, q), lerp(y0, y1, q), s*.114, 6, face=s)) for q in ((0, .5) if LOW else (0, .33, .66))]
    st.extrude([(-1.55-.62, 3.05), (-1.55+.62, 3.05), (-1.50, 2.30)], .22, ar, axis='z', bevel=.012)
    for s in (-1, 1): st.neon([(-2.02, 2.99, s*.13), (-1.08, 2.99, s*.13), (-1.50, 2.44, s*.13)], glow('#ff4a38', .8), .014, close=True)
    pts = [((.62 if k % 2 == 0 else .27)*cos(PI/2+k*PI/5)+1.15, (.62 if k % 2 == 0 else .27)*sin(PI/2+k*PI/5)+5.62) for k in range(10)]; st.extrude(pts, .18, worn('#8c231d', .55), axis='z')
    for s in (() if LOW else (-1, 1)): st.neon([(lerp(1.15, x, .86), lerp(5.62, y, .86), s*.105) for x, y in pts], glow('#fff0d2', .8), .014, close=True)
    return p

def floodlight():
    """Mobile light tower: trailer with outriggers, telescopic mast, six LED heads."""
    p = Prop('floodlight', .05); H = 4.7; y_ = worn('#c08a1c', .5, kind=PAINT, edge='#cc9a34'); b = p.k(); m1 = p.k(); h = p.k(); l = p.k(); hd = S('#24272a', MATTE, .55)
    b.box(1.10, .52, .72, y_, y=.30, bevel=.02); b.box(1.12, .06, .74, hd, y=.80); b.box(1.0, .08, .10, GRAPH2, y=.22, z=-.25); b.box(1.0, .08, .10, GRAPH2, y=.22, z=.25)
    for sz in (-1, 1): LOW or [b.box(.40, .03, .012, hd, x=-.22, y=.46+i*.07, z=sz*.364, skip=('+x', '-x', '+z' if sz < 0 else '-z')) for i in range(3)]; b.panel(.20, .20, PIC('posters'), x=.30, y=.46, z=sz*.368, ry=0 if sz < 0 else PI, uv=RC('posters', 'sign_danger'))
    for sx in (-1, 1): b.lathe([(.13, sx*.60), (.232, sx*.61), (.24, sx*.67), (.232, sx*.73), (.13, sx*.74), (0, sx*.715)][::sx], 13, TYRE, y=.24, axis='x', colfn=lambda f: STEEL if math.hypot(f.calc_center_median().y-.24, f.calc_center_median().z) < .10 else None)
    for sx in (-1, 1):
        for sz in (-1, 1): l.bar((sx*.42, .36, sz*.28), (sx*.96, .10, sz*.80), .028, GALV); l.bar((sx*.96, .02, sz*.80), (sx*.96, .42, sz*.80), .020, GALV); l.cyl(.10, .02, GALV, x=sx*.96, z=sz*.80, seg=8)
    m1.box(.13, 2.0, .13, GALV, y=.86, skip=('-y',)); m1.box(.095, H-2.7, .095, GALV, y=2.8, skip=('-y',)); m1.box(.17, .07, .17, GRAPH2, y=2.80); LOW or m1.cyl(.05, .16, STEEL, x=.10, y=1.35, axis='x', seg=8); LOW or m1.tube([(.09, 1.0, .05), (.13, 1.9, .06), (.07, 2.8, .05), (.10, 3.6, .05), (.05, 4.4, .04)], .010, BLACK, seg=3)
    h.box(1.80, .06, .06, GALV, y=H-.06); h.box(1.30, .06, .06, GALV, y=H+.36); h.box(.07, .62, .07, GALV, y=H-.12)
    def head(x, y, rx, w, hh):
        h.at(x, y, -.06, rx=rx); h.box(w, hh, .07, hd); LOW or [h.box(w*.8, .018, .05, hd, y=.08+i*.12, z=.05, skip=('-z',)) for i in range(2)]
        if LOW: h.panel(w-.05, hh-.05, COOL, y=.025, z=-.038)
        else: [h.panel((w-.07)/3-.012, (hh-.07)/2-.012, COOL, x=(i-1)*(w-.07)/3, y=.035+j*(hh-.07)/2+.006, z=-.038) for i in range(3) for j in range(2)]
        h.pop()
    for i in range(4): head(-.67+i*.446, H-.04, .32, .41, .34)
    for i in range(2): head(-.33+i*.66, H+.40, .25, .41, .30)
    return p

# ------------------------------------------------------------------------------------------------ fences and glass
def fence_wood():
    """2.5 m of garden fence: ten rough pickets of different height on two rails."""
    p = Prop('fence_wood', .015); W = 2.5; K4 = [p.k() for _ in range(4)]; r = random.Random(8); n = 10; s = W/n; tones = [wood('#a3937c'), wood('#93816a'), wood('#b09f86'), wood('#877663')]
    if LOW:
        m = K4[0]; f = tiled('#9b8a73', 'planks', 2.5, '#9b8a73', .1)       # the boards of the photo, standing up
        for q in (0, PI): m.at(0, 0, 0, ry=q); m.raw([(-W/2, .06, -.02), (-W/2, 1.40, -.02), (W/2, 1.40, -.02), (W/2, .06, -.02)], [(0, 0), (.56, 0), (.56, 1), (0, 1)], f); m.pop()
        for x in (-W/2+.05, W/2-.05): m.box(.12, 1.52, .12, tones[1], x=x, z=.10)
        for y in (.32, 1.02): m.box(W, .09, .05, tones[3], y=y, z=.05, skip=('-z', '+x', '-x'))
        return p
    for i in range(n):
        m = K4[min(3, i*4//n)]; h = 1.42+r.uniform(-.06, .08); x = -W/2+(i+.5)*s; o = [(x-s*.45, .06), (x+s*.45, .06), (x+s*.45, h-.05), (x+s*.28, h), (x-s*.28, h), (x-s*.45, h-.05)]; m.extrude(o, .024, tones[r.randrange(4)], axis='z')
    for i, m in enumerate(K4):
        for y in (.32, 1.02): m.box(W/4, .09, .045, tones[3], x=-W/2+(i+.5)*W/4, y=y, z=.040, skip=('+x', '-x'))
        m.torn.bar((-W/2+i*W/4, .7, .05), (-W/2+(i+1)*W/4, .8, .05), .025, WOODIN)
    for m, x in ((K4[0], -W/2+.05), (K4[3], W/2-.05)): m.box(.11, 1.51, .11, tones[1], x=x, z=.11, bevel=.008); m.box(.145, .035, .145, tones[2], x=x, y=1.51, z=.11, bevel=.008); m.box(.07, .07, .004, STRIP, x=x, y=1.20, z=-.030)
    return p

def fence_chain():
    p = Prop('fence_chain', .10, seed=4); W, H = 3.0, 2.5; a = p.k(warp=.03); b = p.k(warp=.03); c = p.k(warp=.18); d = p.k(warp=.18); t = paint('#8a8e90', .5, smooth=50); st = S('#d4d7d8', CUTOUT, .3, 0, layer=LI('wires')); U = RC('wires', 'chainlink')
    for m, sx in ((a, -1), (b, 1)):
        m.bar((sx*W/2, 0, 0), (sx*W/2, H+.06, 0), .034, t, seg=8) if not LOW else m.box(.07, H+.06, .07, t, x=sx*W/2); LOW or m.ball(.038, t, sx*W/2, H+.07, 0, seg=6, rings=3); m.cyl(.09, .05, CONC, x=sx*W/2, seg=8); m.bar((0, H, 0), (sx*W/2, H, 0), .022, t, seg=6) if not LOW else m.box(W/2, .06, .03, t, x=sx*W/4, y=H-.03)
        for y in (.13, 1.30): m.bar((0, y, 0), (sx*W/2, y, 0), .006, t, seg=3)
    for m, sx in ((c, -1), (d, 1)):
        for i in range(2):
            for j in range(2): w, h = W/4, (H-.14)/2; m.panel(w, h, st, x=sx*W/4+(i-.5)*w, y=.13+j*h, z=0, uv=((i+1)*w/5+(sx > 0)*.3, lerp(U[1], U[3], j/2), i*w/5+(sx > 0)*.3, lerp(U[1], U[3], (j+1)/2)), two=True)
    d.panel(.62, .62, LIT('posters', .16), x=.7, y=1.15, z=-.035, uv=RC('posters', 'sign_danger')); c.panel(.60, .14, LIT('posters', .14), x=-.75, y=1.40, z=-.035, uv=RC('posters', 'plate_oops'))
    return p

def fence_metal():
    """Pedestrian barrier: galvanised frame with upright bars on two flat feet, a red and white reflector in the middle."""
    p = Prop('fence_metal', .07, seed=2); W, H = 2.5, 1.25; a = p.k(); b = p.k(); c = p.k(); st = paint('#8a8e90', .52, smooth=50)
    if LOW:
        a.box(W, .06, .05, st, y=H-.03); a.box(W, .06, .05, st, y=.17); U = RC('wires', 'railing'); b.panel(W, H-.22, S('#a8adaf', CUTOUT, .3, 0, layer=LI('wires')), y=.2, uv=(0, U[1], W/8, U[3]), two=True)
        for x in (-W/2, W/2): c.box(.06, H+.1, .06, st, x=x); c.box(.30, .03, .40, GRAPH2, x=x)
        b.box(.5, .16, .02, RSTRIP, y=.72, z=-.02); b.box(.16, .16, .022, STRIP, y=.72, z=-.022); return p
    for i, m in enumerate((a, b, c)):
        x0, x1 = -W/2+W*i/3, -W/2+W*(i+1)/3; m.bar((x0, H, 0), (x1, H, 0), .024, st, seg=8); m.bar((x0, .20, 0), (x1, .20, 0), .020, st, seg=6)
        for j in range(6): x = lerp(x0, x1, (j+.5)/6); m.tube([(x, .20, 0), (x, H, 0)], .009, st, seg=4, caps=False)
    for m, x in ((a, -W/2), (c, W/2)): m.bar((x, .02, 0), (x, H+.12, 0), .026, st, seg=8); m.ball(.032, st, x, H+.12, 0, seg=8, rings=4); m.cyl(.028, .06, STRIP, x=x, y=.90, seg=8, caps=False); m.box(.28, .012, .40, GRAPH2, x=x, bevel=.004); m.box(.012, .10, .30, GRAPH2, x=x, y=.012)
    b.box(.52, .15, .008, RSTRIP, y=.74, z=-.024); b.box(.17, .15, .009, STRIP, y=.74, z=-.0255); b.box(.52, .15, .006, GRAPH2, y=.74, z=-.016)
    return p

SH5 = [[(0, 0), (.45, 0), (.38, .42), (0, .55)], [(.45, 0), (1, 0), (1, .38), (.38, .42)], [(0, .55), (.38, .42), (.52, 1), (0, 1)], [(.38, .42), (1, .38), (1, .72), (.52, 1)]]
SHARD = S('#9db4b2', GLASS, 1.0); GEDGE = glow('#cfeee4', .16)
def shard_set(p, w, h, y, z, t=.02):
    """Pieces of the sheet, only there once it is broken: glass with a bright green edge."""
    for poly in SH5: m = p.k(whole=False); pts = [(-w/2+u*w, y+v*h) for u, v in poly]; m.extrude(pts, t, SHARD, axis='z', z=z); m.neon([(x, yy, z) for x, yy in pts], GEDGE, .010, close=True)
def glass_panel():
    """Sheet of safety glass in an aluminium frame. Clean glass is what you see through: the frosted dots, the edge and the shine give it away."""
    p = Prop('glass_panel', .0); W, H = 2.6, 2.7; f = paint('#9da1a3', .6); shard_set(p, W-.08, H-.2, .1, 0); a = p.k(); b = p.k(); fz = S('#cfd6d6', MATTE, .35)
    a.box(W, .11, .12, f, bevel=.012); a.box(W-.12, .012, .03, glow('#dfeaf2', .45), y=.112); b.box(W, .07, .07, f, y=H-.07, bevel=.01); b.box(.06, H-.1, .06, f, x=-W/2+.0, y=.1, bevel=.01); b.box(.06, H-.1, .06, f, x=W/2-.0, y=.1, bevel=.01)
    p.w.box(W-.06, .11, .010, fz, y=1.12); p.w.box(W-.06, .025, .010, fz, y=1.27); p.w.box(W-.06, .025, .010, fz, y=1.055)
    for sx in (-1, 1): p.w.box(.012, H-.2, .012, S('#9fd0bd', MATTE, .8), x=sx*(W/2-.036), y=.11)
    return p

def shop_window():
    """Display box in front of a shop: graphite frame, warm back wall, three trainers on white blocks."""
    p = Prop('shop_window', .02); W, H, D = 3.4, 2.9, .8; fr = S('#2a2e30', MATTE, .55); a = p.k(); b = p.k(); c = p.k(); d = p.k(); wh = cast('#8f8b83', m=3)
    a.box(W, .50, D, tiled('#54504a', 'stone', 3.0, '#2f2c28', .3)); a.box(W+.0, .05, D, fr, y=.50, bevel=.01); b.box(W, .22, D, fr, y=H-.22, bevel=.015); b.box(W-.4, .02, .12, COOL, y=H-.235, z=-.18); b.box(1.3, .11, .008, glow('#fff1dc', .5), y=H-.165, z=-D/2-.006)
    for m, sx in ((c, -1), (d, 1)): m.box(.08, H-.77, .08, fr, x=sx*(W/2-.04), y=.55, z=-D/2+.04, bevel=.01); m.box(.05, H-.77, D-.1, fr, x=sx*(W/2-.025), y=.55); m.panel(W/2-.05, H-.77, glow('#ffd9b0', .10), x=sx*W/4, y=.55, z=D/2-.03); m.box(W/2, H-.77, .03, fr, x=sx*W/4, y=.55, z=D/2)
    for i, x in enumerate((-1.05, 0, 1.05)):
        h = .32+.18*(i == 1); m = (c, a, d)[i]; m.box(.62, h, .42, wh, x=x, y=.55, z=.05, bevel=.008); y0 = .55+h; cc = coat(('#a32a20', '#e2e0d8', '#2c5f86')[i], .5, smooth=40)
        if LOW: m.box(.54, .14, .15, cc, x=x, y=y0+.03, z=.05); continue
        m.extrude([(x+.26, y0+.04), (x-.29, y0+.04), (x-.30, y0+.085), (x-.21, y0+.125), (x-.07, y0+.155), (x+.045, y0+.235), (x+.12, y0+.25), (x+.25, y0+.275), (x+.275, y0+.15)][::-1], .15, cc, axis='z', z=.05, bevel=.016); m.extrude([(x+.285, y0+.005), (x-.25, y0+.005), (x-.32, y0+.04), (x-.31, y0+.06), (x+.29, y0+.06)][::-1], .165, S('#e9e7df', MATTE, .4), axis='z', z=.05)
        LOW or [m.sign([(x+.02-k*.06, y0+.07), (x+.055-k*.06, y0+.07), (x+.105-k*.06, y0+.17), (x+.07-k*.06, y0+.17)], -.027, WHITE if i != 1 else S('#a32a20', MATTE, .4)) for k in range(2)]; m.box(.10, .06, .004, S('#22262a', MATTE, .4), x=x, y=.60, z=-.163)
    c.panel(.90, 1.16, LIT('posters', .24), x=-1.05, y=1.42, z=D/2-.05, uv=RC('posters', 'poster_crew')); d.panel(.90, 1.16, LIT('posters', .24), x=1.05, y=1.42, z=D/2-.05, uv=RC('posters', 'poster_show')); a.panel(.9, .9, LIT('neon', .5), y=1.62, z=D/2-.05, uv=RC('neon', 'wheel'))
    for poly in SH5: m = p.k(whole=False); pts = [(-W/2+.12+u*(W-.24), .55+v*(H-.77)) for u, v in poly]; m.extrude(pts, .02, SHARD, axis='z', z=-D/2+.03); m.neon([(x, yy, -D/2+.03) for x, yy in pts], GEDGE, .010, close=True)
    p.w.box(W-.2, .05, .008, S('#cfd6d6', MATTE, .35), y=1.18, z=-D/2+.03)
    return p

# ------------------------------------------------------------------------------------------------ plants and the statue
def bent_trunk(m, P, R, ys, st, seg, caps=()):
    """Tube through P(y) with radius R(y); its bark runs up, u round."""
    n = seg; ring = [[(P(y)[0]+cos(2*PI*k/n)*R(y), y, P(y)[2]+sin(2*PI*k/n)*R(y)) for k in range(n+1)] for y in ys]
    for i in range(len(ys)-1):
        for k in range(n):
            q = [ring[i][k+1], ring[i][k], ring[i+1][k], ring[i+1][k+1]]; uv = [((k+1)*2/n, ys[i]/1.5), (k*2/n, ys[i]/1.5), (k*2/n, ys[i+1]/1.5), ((k+1)*2/n, ys[i+1]/1.5)]
            for t in ((0, 1, 2), (0, 2, 3)):
                for j in t: v = q[j]; y = v[1]; c = P(y); nn = Vector((v[0]-c[0], .0, v[2]-c[2])).normalized(); m.P.append(v); m.N.append(tuple(nn)); m.C.append(st.col); m.M.append((st.kind, int(st.gloss*255), 0, 0)); m.C2.append((*st.col2, st.layer)); m.UV.append(uv[j])
def tree():
    """Street tree in a stone frame: grey bark, a crown of photographed twigs, a string of small lights round the trunk."""
    p = Prop('tree', .0); s = p.k(); t = p.k(); a = p.k(); b = p.k(); c = p.k(); P = lambda y: (.05*sin(y*1.1), y, .04*sin(y*.9+1)); R = lambda y: .125+.10*math.exp(-y*4)-.012*y
    for i in range(4): s.at(0, 0, 0, ry=i*PI/2).box(1.3, .12, .14, cast('#9a968e', 'plaster', 1.3), z=-.58, bevel=.012).pop()
    s.box(1.04, .02, 1.04, tiled('#43362a', 'gravel', 1.4, '#2c231b', .05), y=.08, skip=('-y',)); bent_trunk(s, P, R, [.08, .30, .8], BARK, 9); bent_trunk(t, P, R, [.8, 1.7, 2.75], BARK, 9)
    for (x, y, z), r_ in (((1.0, 4.3, .2), .06), ((-.95, 4.2, -.4), .06), ((.1, 4.9, .3), .07), ((.3, 4.1, -.9), .045)): t.tube([(.0, 2.6, .0), (x*.42, lerp(2.6, y, .55), z*.42), (x, y, z)], r_, BARK, seg=5, r2=r_*.35, caps=False)
    s.torn.cyl(.14, .01, WOODIN, y=.8, seg=7); t.torn.cyl(.14, .01, WOODIN, y=.8, seg=7); T = RC('leafAtlas', 'branch_maple'); O_ = RC('leafAtlas', 'branch_broad'); G = RC('foliage', 'tree'); rr = random.Random(2)
    heart = (0, 4.2, 0)
    for m, x, y, z, w, h, ry in ((a, .75, 4.3, .2, 3.0, 2.7, .3), (b, -.75, 4.35, -.25, 3.1, 2.8, 1.35), (c, .0, 5.2, .0, 3.2, 2.9, 2.4), (c, .05, 4.9, .05, 3.6, 3.4, .85)): m.card(w, h, LEAVES, x, y-h/2, z, ry=ry, uv=G, heart=heart)
    for i in range(27):        # twigs all over the outside, leaning out
        u = i*2.399963; v = 1-2*(i+.5)/27; v = max(v, -.62); q = math.sqrt(1-v*v); x, y, z = cos(u)*q*2.0, 4.85+v*1.85, sin(u)*q*1.85; m = c if v > .35 else (a if x > 0 else b); W_ = rr.uniform(1.85, 2.5); m.at(x, y, z, ry=PI/2-u+rr.uniform(-.5, .5), rx=-math.asin(v)*.75+rr.uniform(-.25, .25)); m.card(W_, W_, TWIGS, 0, -W_*.45, 0, uv=(T, O_, (T[2], T[1], T[0], T[3]))[i % 3], heart=heart); m.pop()
    t.bulbs([(P(.95+i*.13)[0]+cos(i*1.15)*(R(.95+i*.13)+.012), .95+i*.13, P(.95+i*.13)[2]+sin(i*1.15)*(R(.95+i*.13)+.012)) for i in range(13)], glow('#ffcf96', .75), .022)
    return p

def frond(m, W_, uv, st, rz, roll, sag):
    """One palm leaf along +x from the origin: two lengths, the outer one hanging lower."""
    h = W_*.5; u0, v0, u1, v1 = uv; um = (u0+u1)/2; m.at(0, 0, 0, rz=rz); m.at(0, 0, 0, rx=roll)
    A = [(0, -h*.30, 0), (0, h*.70, 0), (W_*.52, h*.70, 0), (W_*.52, -h*.30, 0)]; B = [(W_*.52, -h*.30, 0), (W_*.52, h*.70, 0), (W_*.98, h*.70-sag, 0), (W_*.94, -h*.30-sag, 0)]
    for q, (a, b) in ((A, (u0, um)), (B, (um, u1))):
        U = [(a, v0), (a, v1), (b, v1), (b, v0)]; m.raw(q, U, st, (0, 1, .0)); m.raw(q[::-1], U[::-1], st, (0, .9, 0))
    m.pop(); m.pop()
def palm():
    """Eight-metre fan of a palm: ringed trunk, sixteen photographed leaves, last year's leaves hanging below them."""
    p = Prop('palm', .0); s = p.k(); t = p.k(); u = p.k(); f = p.k(); H = 7.8; P = lambda y: (.75*(y/H)**2, y, .12*sin(y*.5)); R = lambda y: lerp(.20, .135, min(1, y/H))+.13*math.exp(-y*2.6); bk = S('#8a7a66', MATTE, .06, col2='#6d5f4e', layer=LI('bark')); Y1, Y2, Y3 = [0, .20, .55, 1.12], [1.12, 2.0, 3.2, 4.46], [4.46, 5.6, 6.7, H]
    s.cyl(.55, .08, CONC, seg=14, bevel=.015); bent_trunk(s, P, R, Y1, bk, 10); bent_trunk(t, P, R, Y2, bk, 10); bent_trunk(u, P, R, Y3, bk, 10)
    top = P(H); rr = random.Random(5); K = 16; ok = S('#ffffff', CUTOUT, .15, .05, layer=LI('foliage')); dead = S('#b39a6a', CUTOUT, .05, .03, layer=LI('foliage'))
    for k in range(K):
        an = 2*PI*k*.381966+rr.uniform(-.12, .12); e = k/(K-1); W_ = rr.uniform(3.2, 3.7)*(.84 if e > .75 else 1); uv = RC('foliage', 'palm_frond_a' if k % 2 else 'palm_frond_b'); m = f if k % 2 else u; m.at(top[0], top[1]+.02+.12*e, top[2], ry=an); frond(m, W_, uv, ok, lerp(-.18, .88, e), (.55, -.4, .15, -1.05, .95)[k % 5], W_*.17*(1-e)); m.pop()
    for k in range(6): m = u if k % 2 else f; m.at(top[0], top[1]-.10, top[2], ry=k*1.05+.3); frond(m, 2.1, RC('foliage', 'palm_frond_b'), dead, -1.22, (.5, -.6)[k % 2], .1); m.pop()
    u.ball(.24, bk, top[0], top[1]-.02, top[2], seg=8, rings=5, sy=1.5)
    for i in range(4): a = i*1.571; u.ball(.10, S('#6b4a2a', MATTE, .3, smooth=80), top[0]+cos(a)*.21, top[1]-.20, top[2]+sin(a)*.21, seg=6, rings=3)
    t.torn.cyl(.18, .01, WOODIN, y=1.12, seg=8)
    return p

def statue():
    """Civic pride: a very large bronze duck on a stone plinth."""
    p = Prop('statue', .0); g = coat('#6b5530', .6, smooth=80); g2 = coat('#594627', .6, smooth=80); st = tiled('#a9a294', 'stone', 3.2, '#6d665b', .3); s = 14
    shards(p, bm_box(1.9, 1.2, 1.9, bevel=.03, taper=(.86, .86)), st, CONCIN, [(-.5, .4, -.4), (.5, .6, -.5), (.1, .6, .55)])
    p.w.box(2.3, .16, 2.3, st, bevel=.03); LOW or p.w.box(2.05, .10, 2.05, st, y=.16, bevel=.02); p.w.box(1.74, .07, 1.74, st, y=1.17); p.w.panel(.80, .34, BRASS, y=.58, z=-.895, rx=.11); LOW or [p.w.panel(.50-.12*(i % 2), .03, S('#3a2c14', MATTE, .4), y=.80-i*.07, z=-.880+.0077*i-.004, rx=.11) for i in range(3)]
    b = p.k(); h = p.k(); w = p.k(); y = 1.21
    b.ball(1.0, g, 0, y+.78, .08, seg=s, rings=8, sx=.80, sy=.76, sz=1.12); b.ball(.42, g, 0, y+1.12, 1.02, seg=8, rings=6, sx=.7, sy=.7, sz=1.0)
    for sx in (-1, 1): w.ball(.62, g2, sx*.72, y+.88, .22, seg=8, rings=5, sx=.28, sy=.55, sz=1.05)
    h.cyl(.36, .55, g, y=y+1.20, z=-.60, r2=.32, seg=12, caps=False); h.ball(.56, g, 0, y+2.02, -.66, seg=12, rings=8, sx=.92, sy=.95); h.ball(.36, g2, 0, y+1.92, -1.18, seg=9, rings=5, sx=.95, sy=.34, sz=.95)
    for sx in (-1, 1): h.ball(.075, S('#241c10', MATTE, .8, smooth=80), sx*.38, y+2.18, -1.02, seg=8, rings=5)
    for a in range(4): p.w.at(0, 0, 0, ry=a*PI/2+PI/4); p.w.box(.16, .03, .10, glow('#ffe2ba', .5), y=.262, z=-1.28) if not LOW else None; p.w.pop()
    return p

# ------------------------------------------------------------------------------------------------ far versions made by hand, loose debris
def far_versions():
    """'p_<type>_lo': same silhouette and lights for a fraction of the triangles."""
    out = []
    def D(name, fn): m = PM(f'p_{name}_lo'); fn(m); out.append((m.finish(rays=16, dist=1.0), m.tris()))
    def lamp_lo(m, arms):
        m.cyl(.135, .8, POLE, y=.0, seg=6, caps=False); m.cyl(.108, 7.2, POLE, y=.8, r2=.062, seg=6, caps=False); m.cyl(.112, .10, STRIP, y=1.40, seg=6, caps=False)
        for s_ in arms: m.tube([(0, 7.6, 0), (0, 8.24, s_*.42), (0, 8.42, s_*2.2)], .045, POLE, seg=3, caps=False); m.box(.30, .06, .96, HEADCOL, y=8.41, z=s_*2.62); m.raw([(-.11, 8.40, s_*2.62-.40), (.11, 8.40, s_*2.62-.40), (.11, 8.40, s_*2.62+.40), (-.11, 8.40, s_*2.62+.40)], None, LED)
    D('lamp', lambda m: lamp_lo(m, (-1,))); D('lamp_double', lambda m: lamp_lo(m, (-1, 1)))
    def tree_lo(m):
        m.box(1.3, .12, 1.3, cast('#8a8478'), skip=('-y',)); m.cyl(.16, 3.1, BARK, y=.1, r2=.10, seg=5, caps=False); uv = RC('foliage', 'tree'); H = (0, 4.2, 0); T = RC('leafAtlas', 'branch_maple')
        for i in range(3): m.card(4.5, 4.3, LEAVES, 0, 2.75, 0, ry=i*PI/3+.3, uv=uv, heart=H)
        m.card(4.0, 3.4, LEAVES, 0, 4.9, -1.6, rx=1.45, uv=uv, up=1)
        for i in range(8): u = i*2.4; v = (.5, -.35, .1, -.5)[i % 4]; m.at(cos(u)*1.5, 4.75+v*1.7, sin(u)*1.5, ry=PI/2-u, rx=-math.asin(v)*.75); m.card(2.4, 2.4, TWIGS, 0, -1.1, 0, uv=T, heart=H); m.pop()
    D('tree', tree_lo)
    def palm_lo(m):
        H = 7.8; P = lambda y: (.75*(y/H)**2, y, .12*sin(y*.5)); R = lambda y: lerp(.21, .14, min(1, y/H))+.10*math.exp(-y*2.6); bent_trunk(m, P, R, [0, .5, 4.2, H], S('#8a7a66', MATTE, .06, col2='#6d5f4e', layer=LI('bark')), 5); top = P(H); ok = S('#ffffff', CUTOUT, .15, .05, layer=LI('foliage'))
        for k in range(8): e = k/7; uv = RC('foliage', 'palm_frond_a' if k % 2 else 'palm_frond_b'); m.at(top[0], top[1]+.05, top[2], ry=2*PI*k*.381966); frond(m, 3.5, uv, ok, lerp(-.2, .8, e), (.5, -.4, .9)[k % 3], .5*(1-e)); m.pop()
        for k in range(2): m.at(top[0], top[1]-.1, top[2], ry=k*3.1+.3); frond(m, 2.1, RC('foliage', 'palm_frond_b'), S('#b39a6a', CUTOUT, .05, .03, layer=LI('foliage')), -1.22, .5, .1); m.pop()
    D('palm', palm_lo)
    return out

def debris():
    out = []
    def D(name, fn, amp=0.0, **meta): m = PM('d_'+name); fn(m); bend(m, amp, 5); out.append((recentre(m, 24, **meta), m.tris()))
    D('plank', lambda m: (m.box(1.15, .045, .16, PINE), m.poly([(.575, 0, -.08), (.72, .02, -.02), (.575, .055, .08)], WOODIN), m.box(.02, .045, .15, WOODIN, x=-.58)))
    D('brick', lambda m: m.box(.24, .11, .115, S('#8a4a37', MATTE, .05), bevel=.008))
    D('metal', lambda m: (m.grid(lambda u, v: ((u-.5)*.75, .10*sin(u*5)+.05*cos(v*4), (v-.5)*.5), 4, 2, S('#8b8f91', METAL, .45, smooth=40)), m.grid(lambda u, v: ((u-.5)*.75, .10*sin(u*5)+.05*cos(v*4)-.010, (v-.5)*.5), 4, 2, RUST, flip=True)))
    D('panel', lambda m: (m.box(.9, .035, .62, TINT, bevel=.0, cuts=(3, 1, 2)), m.box(.7, .012, .05, STRIP, y=.035)), .05)
    D('glass', lambda m: (m.extrude([(-.22, -.16), (.2, -.2), (.06, .26)], .016, SHARD, axis='z'), m.neon([(-.22, -.16, 0), (.2, -.2, 0), (.06, .26, 0)], GEDGE, .009, close=True)))
    D('pipe', lambda m: (m.cyl(.045, 1.25, GALV, axis='x', seg=8), m.cyl(.062, .08, S('#6f6a60', METAL, .4), x=-.5, axis='x', seg=8)), .03, shape='cyl', axis='x')
    D('wheel', lambda m: (m.lathe([(.27, -.12), (.36, -.13), (.40, -.10), (.41, -.05), (.41, .05), (.40, .10), (.36, .13), (.27, .12)], 14, TYRE, axis='x'), m.cyl(.27, .15, STEEL, axis='x', seg=12), m.cyl(.07, .20, GRAPH2, axis='x', seg=8)), 0, shape='cyl', axis='x')
    D('fruit', lambda m: (m.ball(.125, S('#ffffff', PAINT, .5, smooth=80), seg=8, rings=5), m.cyl(.010, .05, S('#4a4a2a'), y=.115, seg=3)), 0, shape='ball')
    D('can', lambda m: (m.lathe([(0, -.12), (.07, -.12), (.085, -.10), (.085, .09), (.065, .115), (0, .115)], 9, S('#ffffff', PAINT, .6, smooth=50)), m.lathe([(.0855, -.03), (.0855, .03)], 9, WHITE)), 0, shape='cyl')
    D('paper', lambda m: (m.grid(lambda u, v: ((u-.5)*.34, .035*sin(u*6), (v-.5)*.46), 3, 1, S('#e4dfd2', MATTE, .1)), m.grid(lambda u, v: ((u-.5)*.34, .035*sin(u*6)-.004, (v-.5)*.46), 3, 1, S('#d2cbbb', MATTE, .1), flip=True)))
    for n, s, sd in (('a', .30, 1), ('b', .44, 2), ('c', .62, 3)): D('chunk_'+n, lambda m, s=s, sd=sd: m.ball(s*.62, CONCIN, sx=1.15, sy=.7, sz=.9, jitter=.24, seed=sd, ico=1, colfn=lambda f: CONCIN if (f.calc_center_median().x*7+f.calc_center_median().z*5) % 2 < .9 else S('#928d84', MATTE, .1, smooth=5)))
    # the LED field of a signal lamp, drawn over the dark lens of the head. props.ts writes the glow of all corners
    for k in 'rag':
        def lens(m, k=k):
            hot = tuple(mixc(LENS[k], '#ffffff', .45)); m.cyl(.146, .02, glow(LENS[k], .95), axis='z', seg=14)
            for i in range(9): t = i*2*PI/8; r = 0 if i == 8 else .088; m.box(.040, .040, .012, glow(hot, 1.0), x=cos(t)*r, y=sin(t)*r-.020, z=-.012, skip=('+z', '+x', '-x', '+y', '-y'))
        D('lens_'+k, lens)
    return out

# ------------------------------------------------------------------------------------------------ tower crane
LAYR = lambda n: RC('billboards', n)
CY = worn('#c08c1c', .45, kind=PAINT); CYL = glow('#c08c1c', .045); CYD = worn('#a67815', .45, kind=PAINT); CR = worn('#a3271c', .5, kind=PAINT)
def crane():
    """Pieces of the tower crane. Mast sections are 4 m tall and 2.0 m wide. Everything else sits on the mast top (its origin)."""
    out = []
    def D(name, fn): m = PM('sp_crane_'+name); fn(m); out.append((m.finish(rays=28, dist=1.2, ground=False, strength=.8), m.tris()))
    def base(m):
        m.box(5.0, 1.0, 5.0, cast('#a09c93', 'concrete', 4.0, '#6b655d'), bevel=.06); m.box(3.4, .5, 3.4, cast('#a8a49b', 'concrete', 4.0, '#6b655d'), y=1.0, bevel=.05); H = 3.2; hz = S('#c9971f', MATTE, .3, col2='#1c1c1e', layer=LI('hazard')); V = RC('hazard', 'hazard')
        for i in range(4):
            m.at(0, 0, 0, ry=i*PI/2); m.panel(4.86, .30, hz, y=.40, z=-2.512, uv=(0, V[1], 2.4, V[1]+(V[3]-V[1])*.32)); m.box(.24, H-1.4, .24, CY, x=1.0, y=1.5, z=1.0, bevel=.02); m.box(.62, .05, .62, GALV, x=1.0, y=1.5, z=1.0); m.bar((1.0, 1.7, 1.0), (-1.0, 3.0, 1.0), .055, CY, seg=6); m.bar((-1.0, 1.7, 1.0), (1.0, 3.0, 1.0), .055, CY, seg=6); m.box(2.24, .18, .18, CY, y=H-.18, z=1.0, bevel=.02)
            for sx in (-1, 1): m.cyl(.035, .10, STEEL, x=.84 if sx > 0 else 1.16, y=1.55, z=.80, seg=6)
            m.pop()
        for q in (0, PI): m.at(0, 0, 0, ry=q); m.box(3.5, 1.76, .06, GRAPH2, y=1.02, z=-2.42, bevel=.012); m.panel(3.40, 1.68, PIC('billboards'), y=1.06, z=-2.455, uv=LAYR('overkill')); m.box(.07, 1.1, .07, GALV, x=-1.5, y=.9, z=-2.36); m.box(.07, 1.1, .07, GALV, x=1.5, y=.9, z=-2.36); m.pop()
        m.box(1.0, 1.35, .7, S('#8b9092', MATTE, .45), x=1.75, y=1.0, z=-1.75, bevel=.02); m.panel(.34, .34, PIC('posters'), x=1.75, y=1.75, z=-2.106, uv=RC('posters', 'sign_danger')); m.box(.05, .05, .02, GREENLED, x=2.05, y=2.05, z=-2.106); m.box(.05, .05, .02, REDLED, x=1.95, y=2.05, z=-2.106)
    def mast(m):
        W, H = 2.0, 4.0; a = W/2; lamp_ = glow('#ffe6c4', .8)
        for sx in (-1, 1):
            for sz in (-1, 1): m.box(.17, H, .17, CYL, x=sx*a, z=sz*a, skip=('+y', '-y')); m.box(.24, .16, .24, CYD, x=sx*a, y=-.0, z=sz*a); m.box(.23, .10, .23, CYD, x=sx*a, y=H-.10, z=sz*a)
            m.box(.09, .16, .09, lamp_, x=sx*(a+.13), y=H*.5 if sx > 0 else .4, z=sx*(a+.13))
        for i in range(4):
            m.at(0, 0, 0, ry=i*PI/2); m.bar((-a, .1, -a), (a, H/2, -a), .042, CY); m.bar((a, H/2, -a), (-a, H-.1, -a), .042, CY); m.box(W, .09, .09, CY, y=.03, z=-a); m.box(W, .08, .08, CY, y=H/2-.04, z=-a)
            m.pop()
        for i in range(8): m.box(.46, .025, .025, GALV, x=.3, y=.25+i*.5, z=.75, skip=('+x', '-x'))
        m.bar((.07, 0, .75), (.07, H, .75), .018, GALV); m.bar((.53, 0, .75), (.53, H, .75), .018, GALV); m.box(.9, .03, .9, GALV, x=-.45, y=H-.2, z=.45)
    def top(m):
        m.cyl(1.40, .22, GRAPH2, seg=20, bevel=.03); m.cyl(1.30, .28, S('#7d8284', METAL, .5, smooth=50), y=.22, seg=20); m.box(2.3, .55, 2.6, CY, y=.5, bevel=.04); m.box(2.5, .05, 2.8, GALV, y=1.05); a = .85; T = 5.6
        for sx in (-1, 1):
            m.bar((sx*a, 1.05, -1.0), (sx*.16, T, 0), .085, CYL, seg=4); m.bar((sx*a, 1.05, 1.0), (sx*.16, T, 0), .085, CYL, seg=4); m.bar((sx*.62, 2.6, -.68), (sx*.62, 2.6, .68), .045, CY); m.bar((sx*.38, 4.2, -.32), (sx*.38, 4.2, .32), .045, CY); m.bar((sx*.84, 1.1, -.95), (sx*.62, 2.6, .68), .035, CY); m.bar((sx*.84, 1.1, .95), (sx*.62, 2.6, -.68), .035, CY)
            m.box(.03, .9, .03, GALV, x=sx*1.2, y=1.05, z=1.35); m.box(.03, .9, .03, GALV, x=sx*1.2, y=1.05, z=-1.35); m.box(.03, .03, 2.7, GALV, x=sx*1.2, y=1.92)
        for z in (-.75, .75): m.bar((-.62, 2.6, z*.9), (.62, 2.6, z*.9), .045, CY)
        for sx in (-1, 1): m.box(.40, .26, .10, GRAPH2, x=sx*.45, y=2.75, z=-.80, rx=.45); m.box(.34, .20, .02, COOL, x=sx*.45, y=2.77, z=-.86, rx=.45)
        m.box(.5, .26, .42, CYD, y=T-.1, bevel=.03); m.lathe([(.0, T+.66), (.09, T+.62), (.12, T+.52), (.12, T+.36)][::-1], 10, REDLED); m.cyl(.14, .06, GRAPH2, y=T+.30, seg=10); m.bar((0, T+.1, 0), (0, T+.32, 0), .04, GALV)
    def cab(m):   # origin at its mounting point beside the slewing deck, facing -z
        fr = worn('#c9c7be', .5); m.box(1.5, .62, 1.86, fr, y=.0, bevel=.05); m.box(1.46, 1.42, 1.72, GLASS_, y=.62, z=-.05, bevel=.05, taper=(.96, .92)); m.box(1.6, .12, 1.9, fr, y=2.04, bevel=.04); m.box(1.2, .05, .02, WARM, y=2.0, z=-.86); m.box(.7, .16, .5, GRAPH2, y=2.16, z=.35, bevel=.03)
        for sx in (-1, 1): m.box(.06, 1.44, .06, fr, x=sx*.71, y=.62, z=-.88); m.box(.06, 1.44, .06, fr, x=sx*.71, y=.62, z=.80); m.box(.06, 1.44, .05, fr, x=sx*.725, y=.62, z=.0)
        m.box(1.44, .05, .05, fr, y=1.15, z=-.905); m.box(1.2, .10, .012, STRIP, y=.30, z=-.935); m.box(1.6, .03, .12, GALV, y=.02, z=-.90)
    def truss(m, L, n, w, h, st, taper=.55, ch=None):
        """Triangular lattice arm along -z starting at z=0: two bottom chords, one top chord."""
        P = lambda i: -L*i/n
        for sx in (-1, 1): m.box(.13, .13, L, ch or st, x=sx*w/2, y=-.065, z=-L/2, skip=('+z', '-z'))
        m.tube([(0, h, 0), (0, h, -L*.8), (0, h*taper, -L)], .080, ch or st, seg=5)
        for i in range(n):
            z0, z1 = P(i), P(i+1); zm = (z0+z1)/2; ht = h if zm > -L*.8 else lerp(h, h*taper, (-zm/L-.8)/.2)
            for sx in (-1, 1): m.tube([(sx*w/2, 0, z0), (0, ht, zm), (sx*w/2, 0, z1)], .034, st, seg=3, caps=False)
            m.bar((-w/2, 0, z1), (w/2, 0, z1), .036, st, seg=3); m.bar((-w/2, 0, z0), (w/2, 0, z1), .024, st, seg=3)
    def jib(m):   # 42 m
        truss(m, 42, 18, 1.5, 1.7, CY, ch=CYL); lamp_ = glow('#ffe6c4', .8)
        for i in range(1, 8): z = -5.4*i; m.box(.10, .06, .34, lamp_, x=.80, y=-.15, z=z); m.box(.10, .06, .34, lamp_, x=-.80, y=-.15, z=z)
        m.lathe([(.12, 1.22), (.12, 1.40), (.08, 1.50), (0, 1.53)], 8, REDLED, z=-41.9); m.cyl(.14, .05, GRAPH2, y=1.18, z=-41.9, seg=8); m.box(1.7, .5, .08, CR, y=-.1, z=-42.0); m.box(.5, .02, 41, GALV, y=-.03, z=-20.6)
        for z in (-14.0, -30.0): m.box(.20, .24, .30, CYD, y=1.72, z=z)
    def counter(m):   # 14 m deck with rails along +z. Lands as a ramp, so nothing stands on it; the winch hangs below.
        L = 14.0; tr = LAY['hazard']['rects']['tread']; tread = S('#6f7375', MATTE, .35, col2='#6b4a35', layer=LI('hazard'))
        for sx in (-1, 1): m.box(.18, .34, L, CY, x=sx*1.6, y=.0, z=L/2)
        m.box(3.3, .07, L, S('#5d6163', MATTE, .35), y=.30, z=L/2); m.raw([(-1.6, .372, L), (1.6, .372, L), (1.6, .372, 0), (-1.6, .372, 0)], [(0, tr['v0']), (0, tr['v1']), (3.5, tr['v1']), (3.5, tr['v0'])], tread)
        for i in range(7): m.box(3.2, .14, .10, CYD, y=.06, z=1+i*2.0)
        for i in range(6): m.box(3.0, .012, .30, YSTRIP if i % 2 == 0 else BLACK, y=.375, z=1.3+i*2.3)      # painted bars: reads as a ramp
        for sx in (-1, 1):
            for i in range(6): m.box(.045, .55, .045, GALV, x=sx*1.66, y=.36, z=.5+i*2.5)
            m.box(.045, .045, 13.0, GALV, x=sx*1.66, y=.89, z=6.9); m.box(.03, .03, 13.0, GALV, x=sx*1.66, y=.62, z=6.9); m.box(.015, .10, 13.6, YSTRIP, x=sx*1.70, y=.14, z=7.0)
        m.box(1.6, .8, 2.0, S('#4f5557', MATTE, .5), y=-.8, z=5.2, bevel=.03); m.cyl(.38, 1.5, STEEL, y=-.42, z=3.4, axis='x', seg=12); m.cyl(.46, .05, GRAPH2, x=-.75, y=-.42, z=3.4, axis='x', seg=12); m.cyl(.46, .05, GRAPH2, x=.75, y=-.42, z=3.4, axis='x', seg=12)
    def ballast(m):
        m.box(3.0, 2.5, .80, cast('#9b978e', 'concrete', 4.0, '#6b655d'), y=-1.25, bevel=.05)
        for q in (0, PI):
            m.at(0, 0, 0, ry=q)
            for i in range(6): m.raw([(-1.4+i*.48, -1.0, -.405), (-1.2+i*.48, -.62, -.405), (-.96+i*.48, -.62, -.405), (-1.16+i*.48, -1.0, -.405)], None, YSTRIP if i % 2 == 0 else BLACK)
            letters(m, '9T', 0, -.05, -.405, .62, BLACK, .2); m.pop()
        for x in (-.9, .9): m.tube([(x-.14, 1.22, 0), (x-.12, 1.38, 0), (x+.12, 1.38, 0), (x+.14, 1.22, 0)], .03, STEEL, seg=5)
    def rope(m): m.cyl(.03, 1.0, BLACK, seg=4, caps=False)
    # magenta outline and landing marks: only drawn while the player can set the piece off
    MAG = glow('#ff2e9a', .55)
    def gmast(m):
        for sx in (-1, 1):
            for sz in (-1, 1): m.box(.12, 4.0, .12, MAG, x=sx*1.19, z=sz*1.19, skip=('+y', '-y'))
    def gjib(m):
        for sx in (-1, 1): m.box(.12, .12, 42, MAG, x=sx*.88, y=-.12, z=-21)
        m.box(.12, .12, 33, MAG, y=1.86, z=-16.8); m.box(1.8, .12, .12, MAG, y=-.12, z=-42)
    def gmark(m):   # flat chevron on the road pointing along -z, 6 m wide
        for s_ in (-1, 1): m.raw([(0, .05, -1.1), (0, .05, .3), (s_*3.0, .05, 1.5), (s_*3.0, .05, .1)][::s_], None, MAG)
    def trolley(m): m.box(1.9, .10, 1.4, GRAPH2, y=-.30, bevel=.02); m.box(1.7, .10, .12, CYD, y=-.20, z=.5); m.box(1.7, .10, .12, CYD, y=-.20, z=-.5); [m.cyl(.14, .07, STEEL, x=sx*.88, y=-.08, z=z, axis='x', seg=10) for sx in (-1, 1) for z in (-.45, .45)]
    def hook(m):
        for sx in (-1, 1): m.box(.05, .72, .42, CY, x=sx*.16, y=.44, bevel=.01)
        m.cyl(.24, .16, STEEL, y=.86, axis='x', seg=14); m.cyl(.05, .44, GRAPH2, y=.86, axis='x', seg=8); m.box(.44, .10, .30, S('#1d1f21', MATTE, .4), y=.44, bevel=.01); m.box(.40, .06, .43, BLACK, y=.56); m.tube([(0, .44, 0), (0, .18, 0), (.18, .04, 0), (.20, -.16, 0), (.06, -.33, 0), (-.12, -.28, 0), (-.20, -.12, 0)], .055, STEEL, seg=7, r2=.030); m.box(.62, .04, .30, BLACK, y=1.18)
    def donut(m):   # the load: a giant doughnut sign in fibreglass, axle along x so it can roll. Origin at its centre.
        R, r = 1.85, .92; nu = 34; dough = coat('#a9682e', .4, smooth=75); ice = coat('#cb6f8b', .6, smooth=75); rn = random.Random(4); cs = [coat(c, .5) for c in ('#e8e4d8', '#d9a01f', '#2f7f9a', '#6a3220', '#e8e4d8')]
        at = lambda a, b, o=0.0: ((r+o)*sin(b)*1.02, (R+(r+o)*cos(b))*cos(a), (R+(r+o)*cos(b))*sin(a)); wave = lambda a, k: .42+.13*sin(a*7+k)+.07*sin(a*11+1+k)
        m.grid(lambda u, v: at(u*2*PI, (v*2-1)*.64), nu, 3, dough, flip=False); m.grid(lambda u, v: at(u*2*PI, PI+(v*2-1)*.64), nu, 3, dough)
        for s in (-1, 1):       # icing: runs down in tongues, a finger thick at its edge
            f = lambda u, v, s=s: at(u*2*PI, s*lerp(wave(u*2*PI, s), PI-wave(u*2*PI+2, s), v), .0 if v in (0, 1) else .035); m.grid(f, nu, 6, ice, flip=(s < 0))
            for i in range(22):
                a, b = rn.uniform(0, 6.28), s*rn.uniform(.85, 2.2); n = Vector(at(a, b, 1.0))-Vector(at(a, b)); n.normalize(); t = n.orthogonal(); t.rotate(Matrix.Rotation(rn.uniform(0, 6.28), 3, n)); q = n.cross(t); M = Matrix((t, n, q)).transposed().to_4x4(); M.translation = Vector(at(a, b, .02)); m.push(M); m.box(.075, .055, .30, rn.choice(cs), skip=('-y',)); m.pop()
            m.neon([(s*(r+.06), R*cos(k*2*PI/24), R*sin(k*2*PI/24)) for k in range(24)], glow('#ffe0c0', .75), .024, close=True)
    for n, f in (('base', base), ('mast', mast), ('top', top), ('cab', cab), ('jib', jib), ('counter', counter), ('ballast', ballast), ('rope', rope), ('gmast', gmast), ('gjib', gjib), ('gmark', gmark), ('trolley', trolley), ('hook', hook), ('block', donut)): D(n, f)
    return out

PROPS = dict(cone=cone, barrier=barrier, barrel=barrel, bin=bin_, dumpster=dumpster, hydrant=hydrant, bench=bench, lamp=lamp, lamp_double=lamp_double, trafficlight=trafficlight, sign_stop=sign_stop, sign_arrow=sign_arrow,
    parking_meter=parking_meter, mailbox=mailbox, newsbox=newsbox, phonebox=phonebox, noodle_stall=noodle_stall, fruit_stall=fruit_stall, table_umbrella=table_umbrella, planter=planter, tree=tree, palm=palm, bush=bush,
    fence_wood=fence_wood, fence_chain=fence_chain, fence_metal=fence_metal, glass_panel=glass_panel, shop_window=shop_window, bollard=bollard, crate=crate, pallet=pallet, pipe_stack=pipe_stack, tyre_stack=tyre_stack,
    scaffold=scaffold, **{n: (lambda n=n, q=q: board(n, q)) for n, q in BOARDS.items()}, **{n: (lambda n=n, q=q: trail_board(n, q, *TRAIL_LOOK[n])) for n, q in TRAILS.items()}, vending_machine=vending_machine, cafe_chair=cafe_chair, bus_shelter=bus_shelter, portable_toilet=portable_toilet, generator=generator, floodlight=floodlight,
    neon_sign_post=neon_sign_post, kiosk=kiosk, statue=statue, container_small=container_small, gas_pump=gas_pump)

def share(path, old=None):
    """Blobs that are there twice are stored once: the eight boards differ in nothing but the place in the picture. old = a pack whose other meshes are taken over."""
    seen = {}; out_ = []; off = 0; was = 0; meshes = {}
    for d in ([old] if old else []) + [open(path, 'rb').read()]:
        n = struct.unpack('<I', d[4:8])[0]; base = 8+n; new = json.loads(d[8:8+n])['meshes']; drop = lambda k: d is old and any(k == 'p_'+q or k.startswith('p_'+q+'_') for q in names); meshes.update({k: (e, d, base) for k, e in new.items() if not drop(k)})
    for e, d, base in meshes.values():
        size = dict(pos=8*e['vc'], nrm=(8 if e.get('n16') else 4)*e['vc'], col=4*e['vc'], mat=4*e['vc'], idx=(4 if e['i32'] else 2)*e['ic'], uv=8*e['vc'], col2=4*e['vc'])
        for k, l in size.items():
            if k not in e: continue
            b = d[base+e[k]:base+e[k]+l]; b += bytes(-len(b) % 4); was += len(b)
            if b not in seen: seen[b] = off; out_.append(b); off += len(b)
            e[k] = seen[b]
    js = json.dumps(dict(meshes={k: e for k, (e, _, _) in meshes.items()}), separators=(',', ':')).encode(); js += b' '*(-len(js) % 4); open(path, 'wb').write(b'WLP1'+struct.pack('<I', len(js))+js+b''.join(out_)); print(f'{len(meshes)} meshes, shared: {(was-off)/1024:.0f} KB saved, {(off+len(js))/1024:.0f} KB')

FAR = ('lamp', 'lamp_double', 'tree', 'palm')   # these have a hand-made far version
if __name__ == '__main__':
    out = sys.argv[1]; names = [n for n in sys.argv[2:] if n != '--keep']; items = []; bad = []; old = open(out, 'rb').read() if '--keep' in sys.argv else None
    for n, f in PROPS.items():
        if names and n not in names: continue
        it, t = f().out(); lo_ = 0
        if n not in FAR: LOW = True; q, lo_ = f().low(); it.append(q); LOW = False
        ks = [len(i['I'])//3 for i in it[1:] if '_k' in i['name']]; lo, hi = it[0]['P'].min(0), it[0]['P'].max(0); items += it
        if not (60 <= t <= 1000) or not (2 <= len(ks) <= 9) or abs(lo[1]) > .02: bad.append(n)
        print(f'{n:16s} {t:4d} tris  far {lo_:3d}  size {hi[0]-lo[0]:.2f} x {hi[1]-lo[1]:.2f} x {hi[2]-lo[2]:.2f}  y0 {lo[1]:.2f}  pieces {ks}')
    if not names or 'debris' in names:
        for it, t in debris(): items.append(it); print(f"{it['name']:16s} {t:4d} tris")
    if not names or 'far' in names:
        for it, t in far_versions(): items.append(it); print(f"{it['name']:16s} {t:4d} tris")
    if not names or 'crane' in names:
        for it, t in crane(): items.append(it); print(f"{it['name']:16s} {t:4d} tris")
    if bad: print('CHECK:', bad)
    write_pack(out, items); share(out, old)
