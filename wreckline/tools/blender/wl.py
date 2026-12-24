"""WRECKLINE asset kit: builds bevelled low-poly meshes with baked occlusion and packs them for the game.
Game space is used directly: x right, y up, forward is -z. Run with the bpy virtual env."""
import bpy, bmesh, json, math, struct, random
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

# surface kinds, must match render/midnight.ts
MATTE, PAINT, PAINT2, GLASS, METAL, HEAD, TAIL, GLOW, RUBBER, WINDOW, SCREEN = range(11)
CARBON_K, GRILLE_K, LENS_K, DISC_K, CABIN_K = range(15, 20)      # cars only, see docs/GRAPHICS-PLAN-v0.2.md

def rgb(h):
    if isinstance(h, str):
        h = h.lstrip('#'); return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))
    return tuple(int(max(0, min(255, c))) for c in h)

def mixc(a, b, t):
    a, b = rgb(a), rgb(b); return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))

class Style:
    def __init__(s, col='#ffffff', kind=MATTE, gloss=0.0, glow=0.0, smooth=38, col2=None, layer=0):
        s.col = rgb(col); s.kind = kind; s.gloss = gloss; s.glow = glow; s.smooth = smooth
        s.col2 = rgb(col2) if col2 is not None else s.col; s.layer = layer

class Mesh:
    """Triangle soup collector."""
    def __init__(m, name):
        m.name = name; m.P = []; m.N = []; m.C = []; m.M = []; m.C2 = []; m.UV = []; m.part = 0; m.meta = {}
        m.mat = Matrix.Identity(4); m._stack = []; m.nobake = []

    # -- transforms
    def push(m, mat): m._stack.append(m.mat.copy()); m.mat = m.mat @ mat; return m
    def pop(m): m.mat = m._stack.pop(); return m
    def at(m, x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1):
        M = Matrix.Translation((x, y, z)) @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(rz, 4, 'Z')
        if isinstance(s, (tuple, list)): M = M @ Matrix.Diagonal((*s, 1))
        elif s != 1: M = M @ Matrix.Scale(s, 4)
        return m.push(M)

    # -- core: add a bmesh with a style
    def add(m, bm, st, colfn=None, uvfn=None):
        bm.transform(m.mat)
        if m.mat.determinant() < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.normal_update()
        cosl = math.cos(math.radians(st.smooth))
        fn = {f: f.normal.copy() for f in bm.faces}; fa = {f: max(f.calc_area(), 1e-9) for f in bm.faces}
        for f in bm.faces:
            if fa[f] < 1e-8: continue
            s2 = colfn(f) if colfn else None
            s = s2 or st
            loops = list(f.loops); vs = []
            for l in loops:
                n = Vector((0, 0, 0))
                for g in l.vert.link_faces:
                    if fn[g].dot(fn[f]) >= cosl: n += fn[g] * fa[g]
                n = n.normalized() if n.length > 1e-9 else fn[f]
                uv = uvfn(l.vert.co, fn[f]) if uvfn else (0, 0)
                vs.append((l.vert.co.copy(), n, uv))
            # triangulate as fan for convex polys, beauty for quads
            if len(vs) == 4:
                d02 = (vs[0][0]-vs[2][0]).length; d13 = (vs[1][0]-vs[3][0]).length
                tris = ((0,1,2),(0,2,3)) if d02 <= d13 else ((0,1,3),(1,2,3))
            elif len(vs) == 3: tris = ((0,1,2),)
            else:
                from mathutils.geometry import tessellate_polygon
                tris = tessellate_polygon([[v[0] for v in vs]])
                fixed = []
                for t in tris:
                    a, b, c = (vs[i][0] for i in t)
                    fixed.append(t if (b-a).cross(c-a).dot(fn[f]) >= 0 else (t[0], t[2], t[1]))
                tris = fixed
            for t in tris:
                for i in t:
                    co, n, uv = vs[i]
                    m.P.append(tuple(co)); m.N.append(tuple(n)); m.C.append(s.col)
                    m.M.append((s.kind, int(s.gloss*255), int(s.glow*255), m.part)); m.C2.append((*s.col2, s.layer)); m.UV.append(uv)
        bm.free(); return m

    # -- primitives
    def box(m, w, h, d, st, x=0, y=0, z=0, bevel=0.0, seg=1, cuts=None, taper=None, rx=0, ry=0, rz=0, skip=(), colfn=None):
        """Box centred on x,z with its BASE at y. taper=(sx,sz) scales the top."""
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co.x *= w; v.co.y = (v.co.y + .5) * h; v.co.z *= d
            if taper and v.co.y > h * .5: v.co.x *= taper[0]; v.co.z *= taper[1]
        if cuts:
            for axis, n in enumerate(cuts):
                size = (w, h, d)[axis]
                for i in range(1, n):
                    p = [0, 0, 0]; p[axis] = (i / n - (0 if axis == 1 else .5)) * size
                    no = [0, 0, 0]; no[axis] = 1
                    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=p, plane_no=no)
        if bevel > 0:
            bm.normal_update()
            es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .5]
            bmesh.ops.bevel(bm, geom=es, offset=min(bevel, .45*min(w, h, d)), segments=seg, affect='EDGES', profile=.6, clamp_overlap=True)
        if skip:
            bm.normal_update()
            ax = {'+x': (1,0,0), '-x': (-1,0,0), '+y': (0,1,0), '-y': (0,-1,0), '+z': (0,0,1), '-z': (0,0,-1)}
            kill = [f for f in bm.faces if any(f.normal.dot(Vector(ax[s])) > .99 for s in skip)]
            bmesh.ops.delete(bm, geom=kill, context='FACES')
        m.at(x, y, z, rx, ry, rz); m.add(bm, st, colfn); m.pop(); return m

    def cyl(m, r, h, st, x=0, y=0, z=0, r2=None, seg=12, bevel=0.0, axis='y', caps=True, rx=0, ry=0, rz=0, rings=1, phase=0.0, colfn=None):
        """Cylinder or cone. Base at y for axis 'y', centred for 'x' / 'z'."""
        r2 = r if r2 is None else r2
        bm = bmesh.new(); prev = None; first = None
        for k in range(rings + 1):
            t = k / rings; rr = r + (r2 - r) * t
            if rr < 1e-5:
                ring = [bm.verts.new((0, h * t, 0))]
            else:
                ring = [bm.verts.new((rr * math.cos(phase + 2*math.pi*i/seg), h * t, rr * math.sin(phase + 2*math.pi*i/seg))) for i in range(seg)]
            if prev is not None:
                for i in range(seg):
                    j = (i + 1) % seg
                    if len(ring) == 1: bm.faces.new((prev[j], prev[i], ring[0]))
                    elif len(prev) == 1: bm.faces.new((prev[0], ring[i], ring[j]))
                    else: bm.faces.new((prev[j], prev[i], ring[i], ring[j]))
            else: first = ring
            prev = ring
        if caps:
            if len(first) > 1: bm.faces.new(first)
            if len(prev) > 1: bm.faces.new(prev[::-1])
        bm.normal_update()
        if bevel > 0:
            es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > 1.0]
            bmesh.ops.bevel(bm, geom=es, offset=bevel, segments=1, affect='EDGES', clamp_overlap=True)
        R = Matrix.Identity(4)
        if axis == 'x': R = Matrix.Rotation(-math.pi/2, 4, 'Z') @ Matrix.Translation((0, -h/2, 0))
        if axis == 'z': R = Matrix.Rotation(math.pi/2, 4, 'X') @ Matrix.Translation((0, -h/2, 0))
        bm.transform(R)
        m.at(x, y, z, rx, ry, rz); m.add(bm, st, colfn); m.pop(); return m

    def ball(m, r, st, x=0, y=0, z=0, seg=10, rings=7, sx=1, sy=1, sz=1, jitter=0.0, seed=0, cut=None, ico=0, colfn=None):
        bm = bmesh.new()
        if ico: bmesh.ops.create_icosphere(bm, subdivisions=ico, radius=r)
        else:
            bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
            bm.transform(Matrix.Rotation(-math.pi/2, 4, 'X'))
        rnd = random.Random(seed)
        for v in bm.verts:
            k = 1 + rnd.uniform(-jitter, jitter)
            v.co = Vector((v.co.x*sx*k, v.co.y*sy*k, v.co.z*sz*k))
        if cut is not None:
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], plane_co=(0, cut, 0), plane_no=(0, -1, 0), clear_outer=True)
        m.at(x, y, z); m.add(bm, st, colfn); m.pop(); return m

    def grid(m, fn, nu, nv, st, colfn=None, flip=False, hole=None, close=False):
        """Surface patch. fn(i/nu, j/nv) -> (x,y,z). hole(co)->True removes faces."""
        bm = bmesh.new()
        V = [[bm.verts.new(fn(i/nu, j/nv)) for j in range(nv+1)] for i in range(nu+1)]
        for i in range(nu):
            for j in range(nv):
                q = [V[i][j], V[i+1][j], V[i+1][j+1], V[i][j+1]]
                if flip: q = q[::-1]
                pts = []
                for v in q:
                    if not any((v.co-w.co).length < 1e-6 for w in pts): pts.append(v)
                if len(pts) < 3: continue
                try: f = bm.faces.new(pts)
                except ValueError: continue
                f.tag = False
        if hole:
            kill = [f for f in bm.faces if hole(f.calc_center_median())]
            bmesh.ops.delete(bm, geom=kill, context='FACES')
        m.add(bm, st, colfn); return m

    def poly(m, pts, st, colfn=None):
        bm = bmesh.new(); bm.faces.new([bm.verts.new(p) for p in pts]); return m.add(bm, st, colfn)

    def extrude(m, pts, depth, st, axis='x', bevel=0.0, x=0, y=0, z=0, caps=True, colfn=None):
        """Extrude a 2D outline. axis 'x': pts are (z,y); axis 'z': (x,y); axis 'y': (x,z)."""
        bm = bmesh.new(); h = depth/2
        def co(p, s):
            if axis == 'x': return (s, p[1], p[0])
            if axis == 'z': return (p[0], p[1], s)
            return (p[0], s, p[1])
        A = [bm.verts.new(co(p, -h)) for p in pts]; B = [bm.verts.new(co(p, h)) for p in pts]
        n = len(pts)
        for i in range(n):
            j = (i+1) % n; bm.faces.new((A[i], A[j], B[j], B[i]))
        if caps: bm.faces.new(A[::-1]); bm.faces.new(B)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel > 0:
            bm.normal_update()
            es = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .4]
            bmesh.ops.bevel(bm, geom=es, offset=bevel, segments=1, affect='EDGES', clamp_overlap=True)
        m.at(x, y, z); m.add(bm, st, colfn); m.pop(); return m

    def tube(m, path, r, st, seg=6, caps=True, r2=None):
        """Round bar along a list of points."""
        P = [Vector(p) for p in path]; n = len(P); bm = bmesh.new(); rings = []
        up = Vector((0, 1, 0))
        for i, p in enumerate(P):
            t = (P[min(i+1, n-1)] - P[max(i-1, 0)]).normalized()
            a = t.cross(up); a = a.normalized() if a.length > .05 else t.cross(Vector((1, 0, 0))).normalized()
            b = t.cross(a).normalized(); rr = r if r2 is None else r + (r2 - r) * i / (n-1)
            rings.append([bm.verts.new(p + (a*math.cos(2*math.pi*k/seg) + b*math.sin(2*math.pi*k/seg))*rr) for k in range(seg)])
        for i in range(n-1):
            for k in range(seg):
                j = (k+1) % seg; bm.faces.new((rings[i][k], rings[i][j], rings[i+1][j], rings[i+1][k]))
        if caps: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return m.add(bm, st)

    def text(m, s, size, depth, st, x=0, y=0, z=0, ry=0, rx=0, font=None, bevel=0.0, align='CENTER', res=2):
        cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.size = size; cu.extrude = depth/2; cu.align_x = align
        cu.resolution_u = res; cu.bevel_depth = bevel
        if font: cu.font = bpy.data.fonts.load(font, check_existing=True)
        ob = bpy.data.objects.new('t', cu); me = ob.to_mesh(); bm = bmesh.new(); bm.from_mesh(me); ob.to_mesh_clear()
        bpy.data.objects.remove(ob); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        m.at(x, y, z, rx, ry); m.add(bm, st); m.pop(); return m

    def merge(m, other, mat=None):
        M = m.mat @ (mat or Matrix.Identity(4)); R = M.to_3x3().inverted().transposed()
        for i in range(len(other.P)):
            m.P.append(tuple(M @ Vector(other.P[i]))); m.N.append(tuple((R @ Vector(other.N[i])).normalized()))
        m.C += other.C; m.M += [(a, b, c, m.part) for a, b, c, _ in other.M]; m.C2 += other.C2; m.UV += other.UV
        return m

    # -- finishing
    def tris(m): return len(m.P)//3

    def finish(m, ao=True, rays=40, dist=1.2, ground=True, strength=1.0, seed=1, n16=False):
        """n16 = keep fine normals (16 bit): for cars, whose paint mirrors the street."""
        P = np.array(m.P, np.float32); N = np.array(m.N, np.float32)
        key = np.concatenate([np.round(P*(10000 if n16 else 2000)), np.round(N*(400 if n16 else 50)), np.array(m.C), np.array(m.M), np.array(m.C2), np.round(np.array(m.UV)*4096)], 1).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
        order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order))
        idx = rank[inv]; sel = first[order]
        out = dict(P=P[sel], N=N[sel], C=np.array(m.C, np.uint8)[sel], M=np.array(m.M, np.uint8)[sel], C2=np.array(m.C2, np.uint8)[sel],
                   UV=np.array(m.UV, np.float32)[sel], I=idx.astype(np.uint32), name=m.name, meta=m.meta, n16=n16)
        A = np.full(len(sel), 255, np.uint8)
        if ao:
            verts = [Vector(p) for p in out['P'].tolist()]; faces = out['I'].reshape(-1, 3).tolist()
            if ground:
                y0 = float(out['P'][:, 1].min()) - .001; b = len(verts); S = 60
                verts += [Vector((-S, y0, -S)), Vector((S, y0, -S)), Vector((S, y0, S)), Vector((-S, y0, S))]; faces += [[b, b+2, b+1], [b, b+3, b+2]]
            tree = BVHTree.FromPolygons(verts, faces)
            rnd = random.Random(seed); dirs = []
            for k in range(rays):
                u = (k + .5)/rays; ph = k*2.399963 + rnd.random()*.1; r = math.sqrt(u); dirs.append((r*math.cos(ph), r*math.sin(ph), math.sqrt(1-u)))
            cache = {}
            for i in range(len(sel)):
                p = out['P'][i]; n = Vector(out['N'][i].tolist())
                k = (round(float(p[0]), 3), round(float(p[1]), 3), round(float(p[2]), 3), round(n.x, 1), round(n.y, 1), round(n.z, 1))
                if k in cache: A[i] = cache[k]; continue
                t = n.orthogonal().normalized(); b = n.cross(t); o = Vector(p.tolist()) + n*.004; occ = 0.0
                for d in dirs:
                    w = t*d[0] + b*d[1] + n*d[2]; hit = tree.ray_cast(o, w, dist)
                    if hit[0] is not None: occ += 1 - (hit[3]/dist)**1.0*.8
                a = max(0.0, 1 - strength*occ/rays); A[i] = cache[k] = int(255*max(.12, min(1, a**1.1)))
        out['A'] = A; return out

def lod_ratio(mesh, ratio): raise NotImplementedError

def write_pack(path, items, half_uv=False):
    head = {'meshes': {}}; blobs = []; off = 0
    def put(arr):
        nonlocal off
        b = arr.tobytes(); pad = (-len(b)) % 4; b += b'\0'*pad; o = off; blobs.append(b); off += len(b); return o
    tot = 0
    for it in items:
        P = it['P'].astype('<f4'); vc = len(P); lo = P.min(0); hi = P.max(0); ext = np.maximum(hi-lo, 1e-6)
        Pq = np.round((P-lo)/ext*65535).astype('<u2'); Pq = np.concatenate([Pq, np.zeros((vc, 1), '<u2')], 1)
        n16 = it.get('n16'); Nt = '<i2' if n16 else np.int8; Nq = np.concatenate([np.round(np.clip(it['N'], -1, 1)*(32767 if n16 else 127)).astype(Nt), np.zeros((vc, 1), Nt)], 1)
        C = np.concatenate([it['C'], it['A'][:, None]], 1).astype(np.uint8)
        I = it['I'].astype('<u2') if vc < 65536 else it['I'].astype('<u4')
        e = dict(vc=vc, ic=len(it['I']), i32=vc >= 65536, lo=[round(float(v), 5) for v in lo], ext=[round(float(v), 5) for v in ext],
                 pos=put(Pq), nrm=put(Nq), col=put(C), mat=put(it['M']), idx=put(I), **({'n16': True} if n16 else {}), **({'meta': it['meta']} if it['meta'] else {}))
        if np.any(it['UV']) or np.any(it['C2'][:, 3]):
            e['uv'] = put(it['UV'].astype('<f4')); e['col2'] = put(it['C2'])
        head['meshes'][it['name']] = e; tot += e['ic']//3
    js = json.dumps(head, separators=(',', ':')).encode(); js += b' '*((-len(js)) % 4)
    with open(path, 'wb') as f:
        f.write(b'WLP1'); f.write(struct.pack('<I', len(js))); f.write(js)
        for b in blobs: f.write(b)
    print(f'{path}: {len(items)} meshes, {tot} tris, {(off+len(js))/1024:.0f} KB')
