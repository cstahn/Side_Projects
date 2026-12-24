"""The cover of the covered car (map_more.py, tarpcar): a real sheet of cloth, 6.4 x 4.5 m, dropped over the hatchback of the traffic by Blender's cloth simulation. It lies on roof and bonnet,
hangs down the sides in folds, breaks into cones at the four corners and ends a hand's breadth above the ground, drawn in by the rubber in its hem.
Gives three meshes in game coordinates (x right, y up, -z forward): near (about 1700 triangles), far (about 300) and the normals of the fine cloth on both, so that folds stay soft.
  /opt/bvenv/bin/python tools/blender/cloth_cover.py out.npz        about a minute; map_more.py calls it when tools/blender/__pycache__/cover.npz is missing or older than this file"""
import bpy, bmesh, json, math, os, struct, sys, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))

def body():
    """The hatchback without mirrors and underbody, as the thing under the cloth: x right, y back, z up (Blender), 4.05 m long."""
    d = open(ROOT+'/public/assets/map_street.bin', 'rb').read(); n = struct.unpack('<I', d[4:8])[0]; e = json.loads(d[8:8+n])['meshes']['p_parked_sedan']; b = 8+n; v = e['vc']
    P = np.frombuffer(d, '<u2', v*4, b+e['pos']).reshape(-1, 4)[:, :3]/65535*np.array(e['ext'])+np.array(e['lo']); I = np.frombuffer(d, '<u4' if e['i32'] else '<u2', e['ic'], b+e['idx']).reshape(-1, 3).astype(int)
    P = P*np.array([.98, .97, .93]); return [(float(x), float(z), float(y)) for x, y, z in P], I.tolist()
def cloth():
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; P, F = body(); H = max(p[2] for p in P)
    # collide with a closed, simple hull of the car: the body as a height field, a little inflated. The mirrors poke out as they do under a real cover
    T = BVHTree.FromPolygons([Vector(p) for p in P], F); nx, ny = 56, 118; X = np.linspace(-1.02, 1.02, nx); Y = np.linspace(-2.2, 2.2, ny); Z = np.zeros((ny, nx))
    for j, y in enumerate(Y):
        for i, x in enumerate(X): h = T.ray_cast(Vector((x, y, 4)), Vector((0, 0, -1))); Z[j, i] = h[0][2] if h[0] is not None else -.02
    me = bpy.data.meshes.new('car'); V = [(float(X[i]), float(Y[j]), float(Z[j, i])) for j in range(ny) for i in range(nx)]; me.from_pydata(V, [], [(j*nx+i, j*nx+i+1, (j+1)*nx+i+1, (j+1)*nx+i) for j in range(ny-1) for i in range(nx-1)]); car = bpy.data.objects.new('car', me); sc.collection.objects.link(car)
    c = car.modifiers.new('c', 'COLLISION'); car.collision.thickness_outer = .012; car.collision.cloth_friction = 12
    L, W, s = 6.35, 4.55, .05; nu, nv = int(W/s), int(L/s); r = np.random.default_rng(5); V = [((i/nu-.5)*W, (j/nv-.5)*L, H+.05+.012*float(r.random())) for j in range(nv+1) for i in range(nu+1)]
    me = bpy.data.meshes.new('cloth'); me.from_pydata(V, [], [(j*(nu+1)+i, j*(nu+1)+i+1, (j+1)*(nu+1)+i+1, (j+1)*(nu+1)+i) for j in range(nv) for i in range(nu)]); o = bpy.data.objects.new('cloth', me); sc.collection.objects.link(o)
    m = o.modifiers.new('cloth', 'CLOTH'); q = m.settings; q.quality = 9; q.mass = .35; q.air_damping = 2.0; q.tension_stiffness = q.compression_stiffness = 22; q.shear_stiffness = 6; q.bending_stiffness = 1.1; q.tension_damping = q.compression_damping = 12; q.bending_damping = 1
    k = m.collision_settings; k.collision_quality = 4; k.distance_min = .012; k.use_self_collision = True; k.self_distance_min = .012; m.point_cache.frame_start = 1; m.point_cache.frame_end = 130; sc.frame_start, sc.frame_end = 1, 130
    for f in range(1, 131): sc.frame_set(f)
    g = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); A = np.array([v.co[:] for v in g.vertices]); Q = np.array([p.vertices[:] for p in g.polygons]); return A, Q, nu, nv, T
def shape():
    A, Q, nu, nv, T = cloth(); low = A[:, 2] < .16   # the hem is drawn in under the sills, and nothing lies on the ground
    A = A.copy(); h = A[:, 2]; t = np.clip((.42-h)/.42, 0, 1); A[:, 0] *= 1-.10*t; A[:, 1] *= 1-.045*t; A[:, 2] = np.maximum(h, .10+.05*np.sin(A[:, 0]*5+A[:, 1]*3.1)*.5)
    me = bpy.data.meshes.new('fine'); me.from_pydata(A.tolist(), [], Q.tolist()); bm = bmesh.new(); bm.from_mesh(me)
    # what lies flat under the hem goes
    for f in [f for f in bm.faces if max(v.co.z for v in f.verts) < .165 and abs(f.normal.z) > .5]: bm.faces.remove(f)
    [bm.verts.remove(v) for v in [v for v in bm.verts if not v.link_faces]]; bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=.35, use_axis_x=True, use_axis_y=True, use_axis_z=True); bmesh.ops.triangulate(bm, faces=bm.faces); bm.normal_update()
    if sum(f.normal.z*f.calc_area() for f in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.normal_update()
    bm.to_mesh(me); fine = BVHTree.FromBMesh(bm); FN = [f.normal.copy() for f in bm.faces]; VN = {f.index: [(v.co.copy(), v.normal.copy()) for v in f.verts] for f in bm.faces}; o = bpy.data.objects.new('fine', me); bpy.context.scene.collection.objects.link(o); out = {}
    for name, want in (('near', 1700), ('far', 300)):
        for q in list(o.modifiers): o.modifiers.remove(q)
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = want/len(bm.faces); d.use_collapse_triangulate = True; g = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); g.calc_loop_triangles(); P = np.array([v.co[:] for v in g.vertices]); I = np.array([t.vertices[:] for t in g.loop_triangles]); N = []
        for p in P.tolist():
            c, _, i, _ = fine.find_nearest(Vector(p)); n = Vector((0, 0, 0))
            for co, vn in VN[i]: n += vn/(1e-3+(co-Vector(p)).length)
            N.append(n.normalized()[:])
        N = np.array(N); out['P_'+name] = np.stack([P[:, 0], P[:, 2], P[:, 1]], 1).astype(np.float32); out['N_'+name] = np.stack([N[:, 0], N[:, 2], N[:, 1]], 1).astype(np.float32); out['I_'+name] = I[:, ::-1].astype(np.uint32); print(name, len(I), 'triangles', len(P), 'corners', out['P_'+name].min(0).round(2), out['P_'+name].max(0).round(2))
    return out
def hem(P, N, I, y=.175):
    """Cuts the sheet off straight all round: that is where the rubber is sewn in."""
    V = [tuple(p)+tuple(n) for p, n in zip(P.tolist(), N.tolist())]; at = {}; T = []
    def cut(a, b):
        k = (min(a, b), max(a, b))
        if k not in at: A, B = V[k[0]], V[k[1]]; t = (y-A[1])/(B[1]-A[1]); q = [u+(v-u)*t for u, v in zip(A, B)]; l = math.sqrt(sum(c*c for c in q[3:])) or 1; at[k] = len(V); V.append((*q[:3], *(c/l for c in q[3:])))
        return at[k]
    for t in I.tolist():
        out = []
        for a, b in zip(t, t[1:]+t[:1]):
            if V[a][1] >= y: out.append(a)
            if (V[a][1] >= y) != (V[b][1] >= y): out.append(cut(a, b))
        T += [(out[0], out[i], out[i+1]) for i in range(1, len(out)-1)]
    A = np.array(V, np.float32); u, inv = np.unique(np.array(T), return_inverse=True); return A[u, :3], A[u, 3:], inv.reshape(-1, 3).astype(np.uint32)
def cover():
    f = os.path.join(os.path.dirname(os.path.abspath(__file__)), '__pycache__', 'cover.npz')
    if not os.path.exists(f) or os.path.getmtime(f) < os.path.getmtime(__file__): os.makedirs(os.path.dirname(f), exist_ok=True); np.savez(f, **shape())
    q = dict(np.load(f)); o = {}
    for k in ('near', 'far'): o['P_'+k], o['N_'+k], o['I_'+k] = hem(q['P_'+k], q['N_'+k], q['I_'+k])
    return o
if __name__ == '__main__': np.savez(sys.argv[1], **shape())
