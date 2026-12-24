"""REDROCK models: rocks, railway, water tower, chimney, roadside giants, quarry plant, cactus.
Usage: tools/lock.sh /opt/bvenv/bin/python tools/blender/map_redrock.py public/assets/map_redrock.bin [names...]
Writes two packs, each under 900 KB: map_redrock.bin (everything built by people) and map_rocks.bin beside it (rock, cactus, and the digger, for which the first had no room).
Names: rr_*  scenery and set-piece parts (with rr_*_lo above 300 triangles), p_cactus*  the one new prop type.
Origins are at ground centre unless noted. Front = -z.
Boulders are photo-scanned rocks from Poly Haven (CC0): fetched once into $WL_SCANS (default: a folder in the temp directory), thinned out here, dressed in the game's own sandstone.
Towers, buttes and the arch are carved here from a fine mesh (beds, joints, weathering) and thinned out afterwards; their corners keep the normals of the fine mesh."""
import sys, os, tempfile, urllib.request; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import props as K
from props import *
from mathutils import noise
TILES = {LI('concrete'): 3.0, LI('planks'): 4.0, LI('brick'): 2.0, LI('corrugated'): 3.0, LI('plaster'): 3.0, LI('sand'): 5.0, LI('gravel'): 3.0, LI('metalPanel'): 4.0}; getattr(K, 'TILED', {}).clear()
# the beds of the canyon, as in src/world/districts/redrock-land.ts (STRATA): thickness, colour, pale veins
STRATA = [(4.4, '#a0613f', '#c99a70'), (2.2, '#87513a', '#b07c58'), (5.2, '#b57f55', '#d6b083'), (1.5, '#cfb488', '#e2cda6'), (5.8, '#a86a45', '#cf9f74'), (2.4, '#8f5a40', '#b88660'), (4.6, '#bd9062', '#dcbd92'), (1.4, '#93604a', '#b98a68')]
ROUND = sum(l[0] for l in STRATA)
def bed(y, scale=1.0):
    q = (y/scale+3.1) % ROUND
    for i, l in enumerate(STRATA):
        if q < l[0]: return i, q/l[0]
        q -= l[0]
    return 0, 0.0
W_ = lambda c, c2=None, k=1.0: S(tuple(min(255, x*k) for x in rgb(c)), MATTE, .08, col2=c2 or c, layer=LI('planks'))
TIMBER, TIMBER2, WOODY = '#8a7763', '#6f5f50', S('#7a6856', MATTE, .1, col2='#6a5a4a', layer=LI('planks'))
RUST = S('#80523a', MATTE, .3, col2='#5a3726', layer=LI('plaster')); STEEL_ = S('#85898b', METAL, .5); DARK = S('#2a2c2e', MATTE, .3); CONCR = S('#9b978d', MATTE, .1, col2='#6c675f', layer=LI('concrete')); PLATE = S('#5f564e', METAL, .38)
AMBER, RED_, WARMW, CYANG = glow('#ffb52e', .62), glow('#ff4438', .7), glow('#ffe0b0', .6), glow('#29e0ff', .6)
out = []
def D(name, fn, lo=False, rays=30, dist=2.5, strength=.85, ground=True):
    for low in ((False, True) if lo else (False,)):
        K.LOW = low; m = PM('rr_'+name+('_lo' if low else '')); m.kept = []; fn(m); have = set(); [have.update(range(a, b)) for a, b in m.kept]
        for i, c in enumerate(m.C2):
            t = TILES.get(c[3])
            if t and i not in have: p, n = m.P[i], m.N[i]; a = max(range(3), key=lambda k: abs(n[k])); m.UV[i] = ((p[0] if a != 0 else p[2])/t, (p[1] if a != 1 else p[2])/t)
        out.append((m.finish(rays=16 if low else rays, dist=dist, ground=ground, strength=strength), m.tris()))
    K.LOW = False

# ------------------------------------------------------------------ rock
def fbm(x, y, z, s): return noise.noise(Vector((x*s, y*s, z*s))) + .5*noise.noise(Vector((x*s*2.1, y*s*2.1, z*s*2.1)))
def thin(bm, tris):
    """Fine mesh -> about `tris` triangles, with the normals of the fine one. Returns corners, triangles, normals."""
    bmesh.ops.triangulate(bm, faces=bm.faces[:]); bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=.15, use_axis_x=True, use_axis_y=True, use_axis_z=True); bm.normal_update(); tree = BVHTree.FromBMesh(bm); N = [f.normal.copy() for f in bm.faces]; Nv = [v.normal.copy() for v in bm.verts]; T = [[v.index for v in f.verts] for f in bm.faces]
    me = bpy.data.meshes.new('r'); bm.to_mesh(me); n = len(bm.faces); bm.free(); ob = bpy.data.objects.new('r', me); bpy.context.collection.objects.link(ob); d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, tris/n); dg = bpy.context.evaluated_depsgraph_get(); dg.update(); ev = ob.evaluated_get(dg); q = ev.to_mesh()
    P = [v.co.copy() for v in q.vertices]; F = [tuple(p.vertices) for p in q.polygons]; ev.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); out_ = []
    for p in P:
        h = tree.find_nearest(p); f = h[2]; nn = sum((Nv[i] for i in T[f]), Vector((0, 0, 0))).normalized() if f is not None else Vector((0, 1, 0)); out_.append(nn)
    return P, F, out_
def dress(m, P, F, N, scale=1.0, tile=8.0, dust=.5, crisp=0.0, seed=0, yo=0.0):
    """Sandstone on a thinned mesh: colours by height, dust on top, texture laid on from the side a triangle looks at. crisp = how much of the triangle's own direction stays in the light."""
    a0 = len(m.P); L = LI('rock')
    for f in F:
        p = [m.mat @ P[i] for i in f]; fn = (p[1]-p[0]).cross(p[2]-p[0])
        if fn.length < 1e-9: continue
        fn.normalize(); ax = 1 if abs(fn.y) > .72 else 0 if abs(fn.x) > abs(fn.z) else 2
        for i, q in zip(f, p):
            n = (N[i]*(1-crisp)+fn*crisp).normalized(); k, t = bed(q.y+yo+seed*7.3+1.2*noise.noise(Vector((q.x*.11, seed, q.z*.11))), scale); up = max(0, n.y-.55)/.45*dust; vein = 1-.16*max(0, noise.noise(Vector((q.x*.35+seed, q.y*.06, q.z*.35))))
            c = [x*vein for x in mixc(STRATA[k][1], '#b48a62', up)]; m.P.append(tuple(q)); m.N.append(tuple(n)); m.C.append(tuple(int(x) for x in c)); m.M.append((MATTE, 10, 0, m.part)); m.C2.append((*[int(x) for x in mixc(STRATA[k][2], '#b48a62', up*.6)], L))
            m.UV.append(((q.z if ax == 0 else q.x)/tile+seed*.37, (q.z if ax == 1 else q.y)/tile+seed*.21))
    m.kept.append((a0, len(m.P)))
def carve(co, axis, seed, amp, bedscale, joints):
    """How far a point of a fine rock mesh is moved along `axis` (sideways, away from the core): beds stand out by turns and are rounded, upright joints cut in, weather does the rest."""
    k, t = bed(co.y+1.0*noise.noise(Vector((co.x*.13, seed, co.z*.13))), bedscale); r = random.Random(k*7+int((co.y/bedscale+3.1)//ROUND)*31+seed*101); out_ = (r.random()-.5)*1.2; lip = -1.0*max(0, abs(t*2-1)-.62)/.38
    a = math.atan2(axis.z, axis.x)*joints/PI; w = a+.35*noise.noise(Vector((co.y*.09, seed, k*1.7))); j = abs(w-round(w)); crack = -1.6*max(0, 1-j/.10) if noise.noise(Vector((round(w)*3.1, seed+k*.4, 0))) > -.25 else 0
    return amp*(out_+lip+crack+1.1*fbm(co.x+seed*5, co.y*1.6, co.z, .16/amp**.3)+.35*fbm(co.x, co.y*2.2, co.z+seed, .55/amp**.3))
def tower(prof, seed, tris, sx=1.0, sz=1.0, amp=.35, scale=1.0, joints=4, lean=0.0, wild=.16):
    """Rock tower from a (radius, height) outline."""
    def f(m):
        rnd = random.Random(seed); H = prof[-1][1]-prof[0][1]; ny = max(24, int(H/(.34*scale*max(1, H/40)))); na = 72; bm = bmesh.new(); prev = None
        def R(y):
            for (r0, y0), (r1, y1) in zip(prof, prof[1:]):
                if y <= y1: return r0+(r1-r0)*(y-y0)/(y1-y0)
            return prof[-1][0]
        for i in range(ny+1):
            y = prof[0][1]+H*i/ny; r = R(y); ring = []
            for k in range(na):
                a = 2*PI*k/na; ax = Vector((math.cos(a), 0, math.sin(a))); rr = r*(1+wild*fbm(math.cos(a)*1.3+seed, y*.05/scale, math.sin(a)*1.3, 1.0)); p = Vector((ax.x*rr*sx+lean*y, y, ax.z*rr*sz)); p += ax*carve(p, ax, seed, amp, scale, joints)*min(1, r/(amp*4)); ring.append(bm.verts.new(p))
            if prev:
                for k in range(na): j = (k+1) % na; bm.faces.new((prev[j], prev[k], ring[k], ring[j]))
            prev = ring
        top = sum((v.co for v in prev), Vector((0, 0, 0)))/na; c = bm.verts.new(top+Vector((0, .25*scale, 0)))
        for k in range(na): bm.faces.new((prev[(k+1) % na], prev[k], c))
        dress(m, *thin(bm, tris//4 if K.LOW else tris), scale=scale, tile=8.0*min(3, max(1, scale)), seed=seed)
    return f
spire_a = tower([(6.4, -1.5), (5.0, 1.0), (3.9, 3), (3.9, 9), (3.2, 12), (2.7, 17), (2.2, 20), (2.9, 21.2), (2.6, 23.6), (1.1, 24.6)], 3, 480, amp=.42, scale=.62)
spire_b = tower([(4.6, -1.5), (3.3, 1.2), (2.4, 3.0), (2.2, 6.4), (1.5, 8.2), (1.5, 9.0), (3.3, 9.7), (3.9, 11.4), (3.3, 13.4), (1.2, 14.4)], 11, 400, amp=.34, scale=.5, lean=.02)
spire_c = tower([(16, -2), (12.5, 2.5), (10.4, 5), (10.2, 21), (9.2, 24), (8.8, 36), (7.6, 41), (4.2, 43)], 21, 700, sz=.72, amp=.95, scale=1.25, joints=5)
butte = tower([(66, -5), (52, 9), (41, 18), (36, 20), (34, 44), (31, 47), (29, 66), (25, 72), (14, 74)], 31, 380, sz=.7, amp=2.4, scale=2.3, joints=7, wild=.14)
mesa = tower([(100, -5), (79, 11), (63, 20), (58, 23), (56, 47), (51, 55), (47, 60), (25, 61.5)], 47, 380, sz=.55, amp=2.6, scale=2.1, joints=9, wild=.14)
SCANS = os.environ.get('WL_SCANS') or os.path.join(tempfile.gettempdir(), 'wl-scans')
def scan(asset):
    """Corners and triangles of a Poly Haven model (CC0), smallest file they offer."""
    d = os.path.join(SCANS, asset); get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'model-tool/1.0'}), timeout=120).read()
    if not os.path.exists(d+'/m.gltf'):
        f = json.loads(get('https://api.polyhaven.com/files/'+asset))['gltf']; g = f[min(f, key=lambda k: int(k[:-1]))]['gltf']; os.makedirs(d, exist_ok=True); open(d+'/m.gltf', 'wb').write(get(g['url'])); [open(d+'/'+os.path.basename(n), 'wb').write(get(i['url'])) for n, i in g['include'].items() if n.endswith('.bin')]
    g = json.load(open(d+'/m.gltf')); B = [open(d+'/'+os.path.basename(b['uri']), 'rb').read() for b in g['buffers']]; P, F, o = [], [], 0
    def acc(i, w): a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; return np.frombuffer(B[v['buffer']], {5126: '<f4', 5125: '<u4', 5123: '<u2'}[a['componentType']], a['count']*w, v.get('byteOffset', 0)+a.get('byteOffset', 0)).reshape(-1, w)
    for nd in g['nodes']:
        if 'mesh' not in nd: continue
        for pr in g['meshes'][nd['mesh']]['primitives']: p = acc(pr['attributes']['POSITION'], 3).astype(float)+np.array(nd.get('translation', (0, 0, 0))); P.append(p); F.append(acc(pr['indices'], 1).astype(int).reshape(-1, 3)+o); o += len(p)
    return np.concatenate(P), np.concatenate(F)
def boulder(asset, size, tris, seed, yaw=0.0, scale=.35, part=None):
    """Scanned rock brought to `size` (x, y, z in metres), a fifth of it in the ground."""
    def f(m):
        P, F = scan(asset); c, s_ = math.cos(yaw), math.sin(yaw); P = np.stack([P[:, 0]*c+P[:, 2]*s_, P[:, 1], -P[:, 0]*s_+P[:, 2]*c], 1); lo, hi = P.min(0), P.max(0); P = (P-(lo+hi)/2)/(hi-lo)*np.array(size); P[:, 1] += size[1]*.36
        bm = bmesh.new(); V = [bm.verts.new(p) for p in P.tolist()]
        for a in F.tolist():
            try: bm.faces.new([V[i] for i in a])
            except ValueError: pass
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=min(size)*.0012); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5); bm.verts.ensure_lookup_table(); bm.verts.index_update(); dress(m, *thin(bm, max(24, tris//5) if K.LOW else tris), scale=scale, tile=5.0, seed=seed, dust=.7)
    return f
def arch(m):
    """Natural arch over a road: free opening 34 m wide and 15 m high. Runs along x, road along z. Carved like the towers, round a bent axis."""
    nu, nv = 150, 64; path = []
    for i in range(nu+1):
        t = i/nu; a = PI*(1-t); x = 25.5*math.cos(a)*(1+.10*math.sin(2*a)); y = -2.5+24.5*max(0, math.sin(a))**.72; path.append(Vector((x, y, 3*math.sin(a*2+.6))))
    bm = bmesh.new(); rings = []
    for i, p in enumerate(path):
        t = (path[min(i+1, nu)]-path[max(i-1, 0)]).normalized(); side = Vector((0, 0, 1)); up = side.cross(t).normalized(); e = abs(i/nu-.5)*2; ru = 3.3+3.9*e**2.2; rs = 4.6+4.4*e**2.0; ring = []
        for k in range(nv):
            b = 2*PI*k/nv; ax = up*math.sin(b)+side*math.cos(b); q = p+up*(ru*math.sin(b))+side*(rs*math.cos(b)); flat = Vector((ax.x, ax.y*.25, ax.z)); d = carve(q, side*math.cos(b)+Vector((1, 0, 0))*(t.y*math.sin(b)+.3), 5, .55, .8, 4); inner = up.y*math.sin(b) < 0 or (e > .5 and (ax.x*q.x) < 0); q = q+flat.normalized()*(max(-1.1, min(.35, d)) if inner else d)*(.55 if q.y < 3 else 1); ring.append(bm.verts.new(q))
        rings.append(ring)
    for i in range(nu):
        for k in range(nv): j = (k+1) % nv; bm.faces.new((rings[i][k], rings[i][j], rings[i+1][j], rings[i+1][k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); dress(m, *thin(bm, 400 if K.LOW else 1400), scale=.8, seed=5, dust=.35)

# ------------------------------------------------------------------ railway
grain = random.Random(4)
def beam(m, a, b, w, st, h=None, caps=False):
    """Square timber (st = a colour) or steel (st = a Style) between two points. The grain runs along it, every one is weathered in its own way."""
    a, b = Vector(a), Vector(b); d = (b-a); l = d.length; d.normalize(); q = Vector((0, 1, 0)).rotation_difference(d).to_matrix().to_4x4(); k = grain.uniform(.84, 1.12); wood = not isinstance(st, Style); t = W_(st, k=k) if wood else st; a0 = len(m.P); m.push(Matrix.Translation(a) @ q)
    X, Z = w/2, (h or w)/2; o = grain.randint(0, 27)/28; c = [(-X, Z), (X, Z), (X, -Z), (-X, -Z)]
    for i in range(4): (x0, z0), (x1, z1) = c[i], c[(i+1) % 4]; e = math.hypot(x1-x0, z1-z0); m.raw([(x0, 0, z0), (x1, 0, z1), (x1, l, z1), (x0, l, z0)], [(o, o+i*.25), (o, o+i*.25+e/4), (o+l/4, o+i*.25+e/4), (o+l/4, o+i*.25)], t)
    if caps and not K.LOW: m.raw([c_ for c_ in [(-X, l, Z), (X, l, Z), (X, l, -Z), (-X, l, -Z)]], [(o, o), (o, o+.02), (o+.02, o+.02), (o+.02, o)], t); m.raw([(-X, 0, -Z), (X, 0, -Z), (X, 0, Z), (-X, 0, Z)], [(o, o), (o, o+.02), (o+.02, o+.02), (o+.02, o)], t)
    m.pop(); m.kept.append((a0, len(m.P)))
def lay(m, w, h, d, st, x=0, y=0, z=0):
    """Timber lying along its longest side, base at y."""
    s = max(w, h, d)
    if s == w: beam(m, (x-w/2, y+h/2, z), (x+w/2, y+h/2, z), h if False else d, st, h, True) if False else beam(m, (x-w/2, y+h/2, z), (x+w/2, y+h/2, z), h, st, d, True)
    elif s == d: beam(m, (x, y+h/2, z-d/2), (x, y+h/2, z+d/2), w, st, h, True)
    else: beam(m, (x, y, z), (x, y+h, z), w, st, d, True)
def pipe(m, r0, r1, y0, y1, st, seg=16, tile=3.0, x=0, z=0, cap=False):
    """Round wall with the picture wrapped round it in true size."""
    if K.LOW: seg = max(6, seg//2)
    a0 = len(m.P); per = max(1, round(2*PI*max(r0, r1)/tile))
    for i in range(seg):
        A, B = 2*PI*i/seg, 2*PI*(i+1)/seg; sl = (r0-r1)/max(.01, y1-y0); P = []
        for a, r, y in ((B, r0, y0), (A, r0, y0), (A, r1, y1), (B, r1, y1)): P.append(((x+r*math.cos(a), y, z+r*math.sin(a)), Vector((math.cos(a), sl, math.sin(a))).normalized(), (-a/(2*PI)*per, y/tile)))
        for t in ((0, 1, 2), (0, 2, 3)):
            for k in t: p, n, uv = P[k]; m.P.append(tuple(m.mat @ Vector(p))); m.N.append(tuple((m.mat.to_3x3() @ n).normalized())); m.C.append(st.col); m.M.append((st.kind, int(st.gloss*255), int(st.glow*255), m.part)); m.C2.append((*st.col2, st.layer)); m.UV.append(uv)
    m.kept.append((a0, len(m.P)))
    if cap: m.raw([(x+r1*math.cos(2*PI*i/seg), y1, z+r1*math.sin(2*PI*i/seg)) for i in range(seg)][::-1], [(0, 0)]*seg, S(st.col, st.kind, st.gloss))
BENT_H = 32.0
def bent(m):
    """Timber trestle bent, 32 m tall, legs spread along x. Top at y = 32, 4.6 m wide; foot 15 m wide."""
    W = lambda y: 2.3+(BENT_H-y)*.165; tiers = 4; h = BENT_H/tiers
    for k in (-1, -.34, .34, 1): beam(m, (W(0)*k, -1.5, 0), (W(BENT_H)*k, BENT_H, 0), .55, TIMBER)
    for i in range(tiers+1):
        y = min(BENT_H-.4, i*h+.2)
        if i or not K.LOW:
            lay(m, 2*W(y)+1.2, .5, .34, TIMBER2, y=y, z=.42)
            if not K.LOW: lay(m, 2*W(y)+1.2, .5, .34, TIMBER2, y=y, z=-.42); [Mesh.box(m, .7, .78, .06, PLATE, x=W(y)*k, y=y-.14, z=.62, skip=('-z', '-y', '+y')) for k in (-1, -.34, .34, 1)]
        if i < tiers:
            y1 = (i+1)*h; beam(m, (-W(y), y+.3, .4), (W(y1), y1, .4), .34, TIMBER2)
            if not K.LOW: beam(m, (W(y), y+.3, -.4), (-W(y1), y1, -.4), .34, TIMBER2)
def deck(m):
    """12 m of bridge deck along z, rail top at y = 0."""
    for x in (-1.5, 1.5): lay(m, .5, 1.0, 12, TIMBER2, x=x, y=-1.55)
    n = 5 if K.LOW else 10
    for i in range(n): lay(m, 4.4, .26, 12/n*.55, TIMBER, y=-.52, z=-6+(i+.5)*12/n)
    for x in (-.75, .75): Mesh.box(m, .14, .24, 12, STEEL_, x=x, y=-.26)
    for x in (-2.1, 2.1):
        lay(m, .16, .3, 12, TIMBER2, x=x, y=-.26); lay(m, .1, .14, 12, TIMBER, x=x, y=.9)
        if not K.LOW: [lay(m, .12, 1.1, .12, TIMBER2, x=x, y=-.1, z=z) for z in (-4.5, 0, 4.5)]
def wagon(m):
    """Ore wagon, 8.4 m long along z, wheels on y = 0."""
    b = S('#7c4634', MATTE, .3, col2='#5a3322', layer=LI('corrugated')); fr = S('#302e2c', MATTE, .3)
    m.extrude([(-.8, 1.1), (.8, 1.1), (1.45, 3.0), (-1.45, 3.0)], 7.4, b, axis='z', bevel=.05)
    for z in (-3.72, 3.72): Mesh.box(m, 3.1, .3, .16, fr, y=2.85, z=z); Mesh.box(m, .3, 2.1, .16, fr, x=-.9, y=.95, z=z, rz=.22); Mesh.box(m, .3, 2.1, .16, fr, x=.9, y=.95, z=z, rz=-.22)
    for x in (-1.5, 1.5): Mesh.box(m, .14, .26, 7.6, fr, x=x, y=2.88)
    Mesh.box(m, 1.5, .4, 8.0, fr, y=.72)
    for z in (-2.7, 2.7):
        for x in (-.8, .8): m.cyl(.45, .16, STEEL_, x=x, y=.45, z=z, axis='x', seg=10)
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1 if K.LOW else 2, radius=1)
    for v in bm.verts: n = v.co.copy(); v.co = Vector((n.x*1.3, max(-.05, n.y)*(.75+.5*fbm(n.x*2, 0, n.z*3, 1.2)), n.z*3.5))
    bm.transform(Matrix.Translation((0, 2.85, 0))); m.add(bm, S('#a98256', MATTE, .05, smooth=40, col2='#7a5c40', layer=LI('gravel')))
def loco(m):
    y_ = S('#c4912f', MATTE, .5, col2='#6e4c2a', layer=LI('plaster')); k = S('#232425', MATTE, .4); m.box(2.5, .5, 9.6, k, y=.75, bevel=.05); m.box(1.9, 1.7, 5.4, y_, y=1.25, z=-1.7, bevel=.14); m.box(2.5, 2.6, 2.5, y_, y=1.25, z=2.5, bevel=.12); m.box(2.8, .18, 2.9, k, y=3.85, z=2.5, bevel=.05)
    for x in (-1.26, 1.26): m.box(.04, .85, 1.5, glow('#ffd9a0', .35), x=x, y=2.7, z=2.5)
    m.box(1.7, .8, .04, glow('#ffd9a0', .3), y=2.75, z=1.24); m.box(1.92, .34, 5.42, k, y=1.7, z=-1.7); m.cyl(.32, .16, glow('#fff0d0', 1.0), y=2.4, z=-4.45, axis='z', seg=10); m.cyl(.2, .7, k, y=2.9, z=-2.6, seg=8)
    m.panel(2.2, .5, S('#f2b21c', MATTE, .3, col2='#15151c', layer=LI('hazard')), y=.75, z=-4.83, uv=(0, .52, 1, .98))
    for z in (-3.3, -1.6, 1.6, 3.3):
        for x in (-.85, .85): m.cyl(.5, .2, STEEL_, x=x, y=.5, z=z, axis='x', seg=10)

# ------------------------------------------------------------------ water tower. Tank origin = middle of its floor.
def tank(m):
    st = S('#c4beb0', MATTE, .35, col2='#7e5238', layer=LI('plaster')); seg = 10 if K.LOW else 24; pipe(m, 5.0, 5.0, 0, 6.6, st, 24, 3.0); m.cyl(5.2, .5, RUST, y=-.2, seg=seg); m.cyl(5.35, 2.6, S('#7d4a3a', MATTE, .4, col2='#5a3324', layer=LI('plaster')), y=6.6, r2=.5, seg=seg); m.cyl(.45, .9, RUST, y=9.1, seg=8)
    m.cyl(5.9, .16, DARK, y=-.35, seg=seg)
    if not K.LOW:
        for y in (1.2, 3.2, 5.2): m.cyl(5.04, .09, RUST, y=y, seg=seg, caps=False)
        for i in range(8): a = 2*PI*(i+.5)/8; Mesh.box(m, .06, 6.6, .22, RUST, x=5.02*math.cos(a), z=5.02*math.sin(a), ry=-a)
        for i in range(12): a = 2*PI*i/12; Mesh.box(m, .1, 1.1, .1, RUST, x=5.8*math.cos(a), y=-.2, z=5.8*math.sin(a))
        m.neon([(5.82*math.cos(2*PI*i/12), .9, 5.82*math.sin(2*PI*i/12)) for i in range(12)], RUST, .06, close=True)
    m.cyl(5.42, .12, RUST, y=6.52, seg=seg, caps=False)
LEG_H = 13.0
def leg(m):
    """One leg, foot at the origin, leaning in by 1.6 m over 13 m along -x."""
    beam(m, (0, 0, 0), (-1.6, LEG_H, 0), .5, RUST); m.box(1.5, .7, 1.5, CONCR, y=-.3, bevel=.08); m.box(.9, .25, .9, STEEL_, y=.35)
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
        br = S('#8a5241', MATTE, .08, col2='#6e6257', layer=LI('brick')); wh = S('#c3bdb1', MATTE, .15, col2='#857d70', layer=LI('brick')); rd = S('#9c4a3a', MATTE, .2, col2='#6e5247', layer=LI('brick')); seg = 8 if K.LOW else 20; ink = S('#1a1614', MATTE, 0); r0, r1 = R[i], R[i+1]
        L = lambda y: r0+(r1-r0)*y/14
        pipe(m, r0, r1, 0, 14, br, 20, 2.0)
        for y in (0, 13.5): m.cyl(L(y)+.06, .5, ink if not (i == 2 and y > 1) else br, y=y, seg=seg, r2=L(y+.5)+.05)
        if i == 0: m.cyl(3.9, 2.2, CONCR, y=-.4, seg=seg); m.box(2.4, 3.4, 1.4, CONCR, y=0, z=-3.1, bevel=.1); m.box(1.7, 2.6, .1, glow('#ff7a30', .4), y=.2, z=-3.84)
        if i >= 1:
            for y, c in (((9.5, rd), (12, wh)) if i == 1 else ((1, rd), (3.6, wh), (6.2, rd), (8.8, wh))): pipe(m, L(y)+.03, L(min(14, y+2.4))+.03, y, min(14, y+2.4), c, 20, 2.0)
        if i == 2: m.cyl(2.3, 1.1, br, y=12.9, seg=seg, r2=2.5); m.cyl(1.6, .06, ink, y=14.02, seg=seg); [Mesh.box(m, .5, .5, .5, RED_, x=2.35*math.cos(a), y=11.6, z=2.35*math.sin(a)) for a in (0, PI/2, PI, PI*1.5)]
        if not K.LOW:
            for k in range(6): m.box(.6, .08, .3, STEEL_, x=L(k*2.3+.8)+.2, y=k*2.3+.8)
    return f
def rubble(m):
    rn = random.Random(5); br = S('#8a5241', MATTE, .08, col2='#6e6257', layer=LI('brick'))
    for i in range(8): a = rn.uniform(0, 6.28); r = 3.4*math.sqrt(rn.random()); s = rn.uniform(.4, 1.1); m.at(r*math.cos(a), rn.uniform(-.1, .5)*(1-r/4), r*math.sin(a), rn.uniform(-.5, .5), a, rn.uniform(-.5, .5)); m.box(s*1.4, s*.7, s, br); m.pop()

# ------------------------------------------------------------------ roadside giants
def lizard(m):
    """Concrete horned lizard, 36 m nose to tail (nose at -z), belly 5 m up: you drive under it, side to side, between the legs."""
    sk = S('#66785a', MATTE, .2, col2='#46543f', layer=LI('plaster'), smooth=60); be = S('#b8ab88', MATTE, .15, col2='#857a5e', layer=LI('plaster'), smooth=60); hn = S('#a98c62', MATTE, .25, col2='#7a6446', layer=LI('plaster')); nu, nv = (10, 7) if K.LOW else (20, 10)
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
    m.box(4.6, .16, .12, S('#3a1420', MATTE, .4), y=6.75, z=-17.6); m.tube([(0, 7.0, -18.2), (0, 6.7, -20.4), (.7, 6.9, -21.8)], .22, S('#a8403c', MATTE, .4), seg=5, r2=.08)
def spanner(m):
    """Giant spanner standing in the ground, 19 m."""
    c = S('#9ea2a4', METAL, .6, smooth=30); pts = [(-1.25, 0), (1.25, 0), (1.05, 11.5), (2.7, 13.2), (3.4, 15.8), (2.6, 18.6), (1.3, 19.4), (1.15, 16.4), (0, 15.4), (-1.15, 16.4), (-1.3, 19.4), (-2.6, 18.6), (-3.4, 15.8), (-2.7, 13.2), (-1.05, 11.5)]
    m.extrude(pts, 1.1, c, axis='z', bevel=.16); m.extrude([(-.65, 2.2), (.65, 2.2), (.55, 11), (-.55, 11)], 1.26, S('#a03a2c', MATTE, .5, col2='#6e4a3a', layer=LI('plaster')), axis='z', bevel=.05); m.box(5.2, 1.0, 3.2, CONCR, y=-.2, bevel=.15)
def motelsign(m):
    """Roadside sign of the motel, 17 m, readable from both sides (+z and -z). Letters are added by the map."""
    p = S('#8c3a30', MATTE, .45, col2='#5e2a22', layer=LI('plaster')); t = S('#2d5254', MATTE, .5, col2='#1f393a', layer=LI('plaster')); cr = S('#d8cdb4', MATTE, .4, col2='#9a8f78', layer=LI('plaster'))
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
    r = S('#a8432f', MATTE, .3); w = S('#cfccc4', MATTE, .3); lattice(m, 3.0, 2.4, 0, 14, 4, r); lattice(m, 2.4, 1.8, 14, 28, 4, w); lattice(m, 1.8, 1.2, 28, 42, 5, r); m.cyl(.12, 8, w, y=42, seg=5); m.box(4.4, .8, 4.4, CONCR, y=-.3)
    for s, y in ((-1, 22), (1, 25.5), (-1, 33)): m.cyl(1.1, .5, w, x=s*1.6, y=y, z=.6, axis='z', r2=.9, seg=7)
def headframe(m):
    """Winding tower of the mine, 17 m, stands astride the portal road (z)."""
    for s in (-1, 1):
        beam(m, (s*4.2, 0, 2.5), (s*1.5, 15, 0), .6, TIMBER); beam(m, (s*4.2, 0, -8), (s*1.5, 15, -.6), .6, TIMBER); beam(m, (s*3.3, 5, 1.7), (s*3.3, 5, -5.3), .36, TIMBER2); beam(m, (s*2.4, 10, .85), (s*2.4, 10, -2.95), .36, TIMBER2)
        m.neon([(s*.35, 15.9+1.7*math.cos(2*PI*i/10), 1.7*math.sin(2*PI*i/10)) for i in range(10)], STEEL_, .12, close=True)
    for y, w in ((6.6, 6.4), (11, 4.8), (15, 4.2)): lay(m, w, .45, .45, TIMBER2, y=y, z=.6)
    for i in range(6): a = 2*PI*i/6; m.bar((0, 15.9, 0), (0, 15.9+1.6*math.cos(a), 1.6*math.sin(a)), .06, STEEL_)
    m.box(5.0, .3, 4.0, RUST, y=17.9, rx=.1); beam(m, (-1.6, 15, 0), (-1.6, 18, 0), .25, TIMBER2); beam(m, (1.6, 15, 0), (1.6, 18, 0), .25, TIMBER2)
def crusher(m):
    """Gravel plant: hopper house on legs and a long conveyor (towards +x) that ends 11 m up over a heap."""
    y_ = S('#b58a3e', MATTE, .35, col2='#70492e', layer=LI('corrugated')); g = S('#565654', MATTE, .3, col2='#6a4a36', layer=LI('plaster'))
    for x in (-2.6, 2.6):
        for z in (-2.4, 2.4): Mesh.box(m, .5, 6, .5, g, x=x, z=z)
    m.box(6.4, 5.2, 6, y_, y=6, bevel=.1); m.cyl(2.6, 2.6, g, y=3.4, r2=3.6, seg=4, phase=PI/4, caps=False); m.box(7.2, .3, 6.8, g, y=11.2, bevel=.04); m.box(3.6, 2.2, 3, y_, y=11.5, bevel=.08); m.box(2.2, 1.0, .06, glow('#ffc070', .5), y=8.3, z=-3.03); m.box(1.2, .9, .06, glow('#ffc070', .5), x=1.0, y=12.2, z=-1.53)
    beam(m, (2.5, 5.0, 0), (24, 11.4, 0), 1.6, g, .5); beam(m, (2.5, 6.2, .85), (24, 12.6, .85), .14, y_); beam(m, (2.5, 6.2, -.85), (24, 12.6, -.85), .14, y_)
    if not K.LOW:
        for i in range(8): x = 3.5+i*2.8; y = 5.3+(x-2.5)*.298; beam(m, (x, y, .85), (x, y+1.2, .85), .12, y_); beam(m, (x, y, -.85), (x, y+1.2, -.85), .12, y_)
    for x in (11, 19): y = 4.7+(x-2.5)*.298; beam(m, (x, 0, 1.8), (x, y, .5), .3, g); beam(m, (x, 0, -1.8), (x, y, -.5), .3, g)
    bm = bmesh.new(); bmesh.ops.create_cone(bm, segments=8 if K.LOW else 14, radius1=9, radius2=.4, depth=8.6, cap_ends=True); bm.transform(Matrix.Translation((25, 4.2, 0)) @ Matrix.Rotation(-PI/2, 4, 'X'))
    for v in bm.verts: v.co.x += .7*fbm(v.co.x, v.co.y, v.co.z, .3); v.co.z += .7*fbm(v.co.z, v.co.x, 1, .3)
    m.add(bm, S('#a98d6c', MATTE, .05, col2='#7a624a', layer=LI('gravel'), smooth=70))
def floodtower(m):
    g = S('#5f6365', MATTE, .4); lattice(m, 1.6, 1.0, 0, 17, 4, g, .1); m.box(6.4, 3.6, .3, g, y=16.6, bevel=.05)
    for i in range(4):
        for j in range(2): m.box(1.2, 1.2, .3, glow('#e6f0ff', .8), x=-2.3+i*1.53, y=17+j*1.6, z=-.24, rx=.25)
    m.box(2.4, .6, 2.4, CONCR, y=-.2)
def windpump(m):
    g = S('#8b8f90', MATTE, .5); lattice(m, 2.6, .5, 0, 10, 4, g, .09); n = 7 if K.LOW else 11
    for i in range(n):
        a = 2*PI*i/n; m.at(0, 10.4, -.6, rz=a); m.box(.5, 1.7, .04, S('#a9acac' if i % 4 else '#8a5a42', MATTE, .5), y=.55, ry=.5); m.pop()
    m.cyl(.3, .4, g, y=10.4, z=-.6, axis='z', seg=8); m.box(.1, .12, 3, g, y=10.4, z=1); m.box(.05, 1.4, 1.6, S('#94402f', MATTE, .5, col2='#6e4a3a', layer=LI('plaster')), y=9.75, z=2.6)
def digger(m):
    """Hydraulic quarry digger, 13 m to the top of the boom. Faces -z: tracks, turning deck, engine house with grilles, glazed cabin, bent boom, stick and an open bucket with teeth."""
    Y = K.worn('#c98d1e', .4, kind=PAINT); YD = K.worn('#a8761c', .35, kind=PAINT); k = S('#2c2d2e', MATTE, .3); mud = S('#5a4a3c', MATTE, .12, col2='#3a322a', layer=LI('plaster')); MUD2 = S('#4e4035', MATTE, .16, col2='#3a322a', layer=LI('plaster')); G = S('#1d262b', GLASS, 1.0); ROD = S('#c4c8ca', METAL, .8); PIN = S('#4a4b4c', METAL, .45); GR = S('#3b3d3e', MATTE, .3, col2='#1f2021', layer=LI('corrugated')); L = K.LOW
    # tracks: a chain of shoes round a frame, sprocket and idler at the ends, rollers below
    for s in (-1, 1):
        x = s*2.6; r, z1 = .92, 3.75
        if L: m.extrude([(-z1, .06), (z1, .06), (z1+.8, .5), (z1+.8, 1.4), (z1, 1.94), (-z1, 1.94), (-z1-.8, 1.4), (-z1-.8, .5)], 1.3, mud, axis='x', x=x)
        else:
            per = 4*z1+2*PI*r; n = 34
            for i in range(n):
                q = per*i/n
                if q < 2*z1: z, y, a = -z1+q, .08, 0
                elif q < 2*z1+PI*r: a = (q-2*z1)/r; z, y = z1+math.sin(a)*r, .08+r-math.cos(a)*r
                elif q < 4*z1+PI*r: z, y, a = z1-(q-2*z1-PI*r), .08+2*r, PI
                else: a = PI+(q-4*z1-PI*r)/r; z, y = -z1+math.sin(a)*r, .08+r-math.cos(a)*r
                m.at(x, y, z, rx=-a); m.box(1.3, .15, per/n*.84, mud if i % 2 else MUD2, y=-.08, skip=('+y',) if abs(a) < .01 else ()); m.pop()
            for z in (-z1, z1): m.cyl(.72, 1.0, PIN, x=x-.5, y=.08+r, z=z, axis='x', seg=12); m.cyl(.3, 1.24, k, x=x-.62, y=.08+r, z=z, axis='x', seg=6)
            for z in (-2.5, -1.25, 0, 1.25, 2.5): m.cyl(.3, .9, PIN, x=x-.45, y=.5, z=z, axis='x', seg=6)
        m.extrude([(-2.9, .75), (2.9, .75), (3.2, 1.15), (2.7, 1.55), (-2.7, 1.55), (-3.2, 1.15)], .8, YD, axis='x', x=x, bevel=0 if L else .05)
    m.box(4.4, .7, 2.4, k, y=1.0, bevel=0 if L else .1); m.cyl(1.7, .45, PIN, y=1.7, seg=8 if L else 20); m.box(5.5, .34, 7.6, k, y=2.15, z=1.5, bevel=0 if L else .06)
    # engine house, counterweight, tank and the walkway beside it
    m.extrude([(1.0, 2.5), (4.9, 2.5), (4.9, 5.0), (4.5, 5.35), (1.5, 5.35), (1.0, 4.9)], 5.3, Y, axis='x', bevel=0 if L else .09)
    m.extrude([(4.92, 2.2), (5.75, 2.5), (6.0, 3.1), (6.0, 4.4), (5.7, 4.95), (4.92, 5.0)], 5.5, YD, axis='x', bevel=0 if L else .14); m.box(4.2, .55, .06, k, y=3.4, z=6.02)
    m.box(1.75, 1.75, 2.5, Y, x=1.8, y=2.5, z=-.35, bevel=0 if L else .08)
    for s in (-1, 1): m.box(.05, 1.35, 2.1, GR, x=s*2.68, y=3.2, z=3.1); m.box(.05, 1.6, .9, k, x=s*2.67, y=3.05, z=1.6) if not L else None
    m.cyl(.13, 1.0, k, x=1.5, y=5.3, z=3.7, seg=8); m.box(1.6, .22, 1.3, k, x=-.9, y=5.33, z=3.1, bevel=0 if L else .05)
    if not L:
        m.tube([(1.5, 6.28, 3.7), (1.5, 6.5, 3.78), (1.5, 6.58, 4.0)], .13, k, seg=8, caps=False)
        for s in (-1, 1): m.tube([(s*2.5, 5.3, 1.5), (s*2.5, 6.1, 1.5), (s*2.5, 6.1, 4.6), (s*2.5, 5.3, 4.6)], .03, k, seg=4); m.tube([(s*2.5, 5.7, 1.5), (s*2.5, 5.7, 4.6)], .025, k, seg=4)
        m.tube([(-2.5, 6.1, 4.6), (2.5, 6.1, 4.6)], .03, k, seg=4); [m.box(.5, .05, .3, k, x=2.6, y=2.75+i*.45, z=-1.75+i*.1) for i in range(4)]; m.tube([(2.5, 2.6, -1.7), (2.5, 5.1, -1.5), (2.5, 5.1, .7), (2.5, 4.3, .8)], .03, k, seg=4)
    # cabin: glass with posts and a roof
    m.box(1.8, .95, 2.5, Y, x=-1.78, y=2.5, z=-1.05, bevel=0 if L else .07); m.extrude([(-2.2, 3.45), (.1, 3.45), (.1, 5.35), (-1.75, 5.35)], 1.66, G, axis='x', x=-1.78); m.extrude([(-1.95, 5.33), (.28, 5.33), (.22, 5.52), (-1.8, 5.52)], 1.86, Y, axis='x', x=-1.78, bevel=0 if L else .05)
    for s in (-1, 1):
        x = -1.78+s*.84; beam(m, (x, 3.42, -2.26), (x, 5.4, -1.8), .1, k); beam(m, (x, 3.42, .1), (x, 5.4, .1), .14, Y); beam(m, (x, 3.42, -.95), (x, 5.4, -.95), .08, k) if not L else None
    if not L: m.box(.7, .5, .8, k, x=-1.78, y=3.45, z=-.75); m.box(.6, .75, .14, k, x=-1.78, y=3.9, z=-.35); [m.box(.26, .16, .12, glow('#fff0d0', .5), x=-1.78+s*.6, y=5.55, z=-1.72) for s in (-1, 1)]; m.tube([(-2.72, 3.2, -2.3), (-3.05, 3.9, -2.4), (-3.05, 4.4, -2.4)], .03, k, seg=4); m.box(.05, .45, .3, k, x=-3.05, y=4.3, z=-2.4)
    m.cyl(.14, .26, glow('#ff9a28', .8), x=-1.78, y=5.52, z=-.1, seg=8)
    # boom, stick and their rams, all in the middle of the machine
    def arm(P, w, st, x=.25):
        """Welded box beam along (z, y, height) points."""
        up, dn = [], []
        for i, (z, y, h) in enumerate(P): a, b = P[max(0, i-1)], P[min(len(P)-1, i+1)]; d = Vector((b[0]-a[0], b[1]-a[1])).normalized(); q = Vector((-d.y, d.x))*h/2; up.append((z+q.x, y+q.y)); dn.append((z-q.x, y-q.y))
        m.extrude(up+dn[::-1], w, st, axis='x', x=x, bevel=0 if L else .05)
    def ram(a, b, x, r=.17, share=.58):
        a, b = Vector((x, a[1], a[0])), Vector((x, b[1], b[0])); c = a+(b-a)*share; m.tube([a, c], r, YD if L else Y, seg=5 if L else 8); m.tube([c, b], r*.55, ROD, seg=4 if L else 6)
        if not L: m.tube([c-(b-a).normalized()*.12, c+(b-a).normalized()*.05], r*1.2, k, seg=8)
    arm([(-.7, 3.5, .8), (-1.9, 6.0, 1.2), (-3.4, 9.2, 1.45), (-5.2, 11.4, 1.35), (-7.0, 12.3, 1.05), (-8.9, 12.7, .7)], .95, Y); arm([(-7.75, 13.75, .5), (-8.9, 12.55, 1.05), (-10.4, 9.4, .85), (-12.2, 5.5, .5)], .7, Y); pins = [(-.7, 3.5, 1.5), (-8.9, 12.65, 1.2), (-12.2, 5.5, 1.7), (-3.9, 9.5, 1.9)]
    for z, y, w in pins: m.cyl(.2, w, PIN, x=.25-w/2, y=y, z=z, axis='x', seg=6 if L else 10)
    for s in (-1, 1): ram((-2.2, 2.9), (-3.9, 9.5), .25+s*.72, .2)
    ram((-4.6, 12.2), (-7.75, 13.85), .25, .19); ram((-9.0, 13.3), (-12.35, 7.3), .25, .15); beam(m, (.25, 7.3, -12.35), (.25, 5.9, -13.0), .16, PIN)
    if not L:
        for s in (-1, 1): m.tube([(.25+s*.2, 4.6, -.6), (.25+s*.22, 6.4, -1.35), (.25+s*.22, 9.6, -2.75), (.25+s*.22, 12.0, -4.7), (.25+s*.22, 13.05, -6.8), (.25+s*.24, 13.6, -8.4), (.25+s*.2, 12.7, -9.6), (.25+s*.2, 9.6, -10.95)], .055, k, seg=4, caps=False); m.tube([(.25+s*.45, 3.3, .7), (.25+s*.45, 4.6, .5), (.25+s*.35, 5.0, -.4), (.25+s*.2, 4.6, -.75)], .06, k, seg=4, caps=False)
        for s in (-1, 1): m.box(.3, .24, .2, glow('#fff0d0', .5), x=.25+s*.62, y=9.9, z=-3.0)
    # bucket: a curved shell between two cheeks, open towards the machine, teeth along the lip
    out_ = [(-12.55, 6.05), (-13.3, 5.35), (-13.62, 4.4), (-13.45, 3.45), (-12.8, 2.75), (-11.9, 2.55), (-10.75, 2.95)]; inn = [(-10.8, 3.08), (-11.9, 2.72), (-12.7, 2.92), (-13.28, 3.54), (-13.44, 4.4), (-13.15, 5.25), (-12.5, 5.85)]; ST = S('#5b5853', MATTE, .35, col2='#80553a', layer=LI('plaster')); m.extrude(out_+inn, 2.3, ST, axis='x', x=.25)
    for s in (-1, 1): m.extrude([(-12.0, 6.0), (-12.55, 6.05), (-13.3, 5.35), (-13.62, 4.4), (-13.45, 3.45), (-12.8, 2.75), (-11.9, 2.55), (-10.75, 2.95), (-11.3, 4.6)], .1, ST, axis='x', x=.25+s*1.15); m.box(.14, 1.1, .8, Y if L else ST, x=.25+s*.42, y=5.1, z=-12.35)
    for x in (-1.0, -.5, 0, .5, 1.0): m.extrude([(-11.0, 2.78), (-10.85, 3.12), (-10.15, 3.34)], .2, PIN, axis='x', x=.25+x)
def portal(m):
    """Mine portal: heavy timber frame round a 13 m wide, 6.6 m high mouth. Front = -z."""
    for s in (-1, 1): lay(m, 1.0, 7.0, 1.0, TIMBER, x=s*7.1); beam(m, (s*7.1, 4.6, -.2), (s*4.2, 7.0, -.2), .7, TIMBER2); lay(m, .9, 6.6, .9, TIMBER2, x=s*7.0, z=2.4); m.cyl(.12, .3, AMBER, x=s*5.4, y=6.4, z=-.75, seg=8); Mesh.box(m, 1.1, .9, .06, PLATE, x=s*7.1, y=6.3, z=-.53); Mesh.box(m, 1.1, .5, .06, PLATE, x=s*7.1, y=.4, z=-.53)
    lay(m, 17, 1.2, 1.2, TIMBER, y=7.0); lay(m, 16, .5, 1.6, TIMBER2, y=8.2, z=.3); lay(m, 15.4, 1.0, 1.0, TIMBER2, y=7.0, z=2.4); m.box(9.2, 2.1, .3, WOODY, y=8.9, z=-.3, bevel=.04)

# ------------------------------------------------------------------ cactus, the one prop that no other district has
def cactus():
    """A tall ribbed cactus. Grey green, darker in the furrows, pale where the spines sit; the skin is the bark picture, furrows upright."""
    p = Prop('cactus', .03, seed=9); B = LI('bark'); g = S('#66704c', MATTE, .12, smooth=75, col2='#4c5a3a', layer=B); d = S('#4c5839', MATTE, .1, smooth=75, col2='#3c4a2e', layer=B); inn = S('#a9b088', MATTE, .2)
    def rib(m, path, r, ribs, cap=True):
        n = ribs if K.LOW else ribs*2; P = [Vector(q) for q in path]; rows = [(q, 1.0) for q in P]
        if cap: t = (P[-1]-P[-2]).normalized(); rows += [(P[-1]+t*r*.55, .78), (P[-1]+t*r*.9, .36)] if not K.LOW else [(P[-1]+t*r*.7, .5)]
        rings = []
        for i, (q, k) in enumerate(rows):
            t = (rows[min(i+1, len(rows)-1)][0]-rows[max(0, i-1)][0]).normalized(); a = t.orthogonal() if abs(t.y) < .9 else Vector((1, 0, 0)); a = (a-t*a.dot(t)).normalized(); b = t.cross(a); rings.append([q+(a*math.cos(2*PI*j/n)+b*math.sin(2*PI*j/n))*r*k*(1 if K.LOW or j % 2 == 0 else .80) for j in range(n)])
        L = 0
        for i in range(len(rings)-1):
            l = (rows[i+1][0]-rows[i][0]).length
            for j in range(n):
                q = [rings[i][j], rings[i][(j+1) % n], rings[i+1][(j+1) % n], rings[i+1][j]]; c = sum(q, Vector((0, 0, 0)))/4; nn = (q[1]-q[0]).cross(q[3]-q[0]); flip = nn.dot(c-(rows[i][0]+rows[i+1][0])/2) < 0; uv = [(j/n*2, L/1.5), ((j+1)/n*2, L/1.5), ((j+1)/n*2, (L+l)/1.5), (j/n*2, (L+l)/1.5)]; m.raw(q[::-1] if flip else q, uv[::-1] if flip else uv, g)
            L += l
        m.raw(rings[-1] if (rings[-1][1]-rings[-1][0]).cross(rings[-1][2]-rings[-1][0]).dot(rows[-1][0]-rows[-2][0]) > 0 else rings[-1][::-1], [(0, 0)]*n, g)
    a = p.k(); rib(a, [(0, -.05, 0), (0, .5, 0), (0, 1.5, 0)], .33, 8, False); b = p.k(); rib(b, [(0, 1.5, 0), (0, 2.6, 0), (0, 3.7, 0)], .32, 8); c = p.k(); rib(c, [(.2, 1.5, 0), (.75, 1.56, 0), (1.05, 1.85, 0), (1.12, 2.4, 0), (1.12, 3.0, 0)], .20, 6); e = p.k(); rib(e, [(-.2, 1.0, 0), (-.7, 1.06, .1), (-.98, 1.3, .1), (-1.04, 1.7, .1), (-1.04, 2.2, .1)], .185, 6)
    a.torn.cyl(.30, .02, inn, y=1.48, seg=8); b.torn.cyl(.30, .02, inn, y=1.5, seg=8); return p

ALL = dict(spire_a=(spire_a, 1), spire_b=(spire_b, 1), spire_c=(spire_c, 1), butte=(butte, 0), mesa=(mesa, 0), boulder_a=(boulder('namaqualand_boulder_04', (5.2, 3.1, 4.4), 340, 1), 1), boulder_b=(boulder('namaqualand_boulder_06', (3.4, 2.1, 2.8), 240, 5, 1.1), 1), boulder_c=(boulder('namaqualand_boulder_03', (9.2, 5.6, 7.6), 340, 9, .4), 1), arch=(arch, 1),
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
    stone = lambda it: it['name'].startswith(('rr_digger', 'rr_spire', 'rr_butte', 'rr_mesa', 'rr_boulder', 'rr_arch', 'p_cactus')); a, b = [i for i in items if not stone(i)], [i for i in items if stone(i)]
    if a: write_pack(path, a)
    if b: write_pack(path.replace('map_redrock', 'map_rocks'), b)
