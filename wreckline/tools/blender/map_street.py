"""What stands along the streets of the city (v0.2.1): bicycle stands, parked cars, and the bend sign whose arrows are part of the board.
Usage: tools/lock.sh /opt/bvenv/bin/python tools/blender/map_street.py public/assets/map_street.bin
Run it again when sedan, hatch, van or taxi change: parked cars are cut out of public/assets/cars.bin and cars_mid.bin (no artwork of their own).
Names: 'p_*' breakable (src/world/propdefs-street.ts), '<name>_k*' the pieces, '<name>_lo' = far version. Front faces -z, foot at y = 0."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import json, struct
import props as PR
from props import *
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
def low(): return PR.LOW

def sign_arrow_flat():
    """Bend marker as in props.py (sign_arrow), but the four chevrons and the black between them are one flat face. Arrows that lie 6 mm in front of a board
    break to pieces from 60 m on: the depth picture is not that fine. The black counts as a lamp that is off, so that it stays as long as the arrows do."""
    p = Prop('sign_arrow_flat', .04); a = p.k(warp=.05); c = p.k(warp=.02); d = p.k(warp=.02); w, h, y = 2.3, .95, .95; bk = S('#17181a', MATTE, .5, smooth=5); off = S('#17181a', GLOW, .5, 0); on = S('#ffb21f', GLOW, .5, .27); rim = paint('#9a9ea0', .5); z = -.0175
    a.box(w, h, .035, bk, y=y, skip=('-z',)); a.box(w, .035, .06, rim, y=y+h-.01); a.box(w, .035, .06, rim, y=y-.025)
    for sx in (-1, 1): a.box(.03, h, .06, rim, x=sx*w/2, y=y)
    for q in (.17, .72): low() or a.box(w-.02, .05, .04, GALV, y=y+q, z=.036)
    X = [w/2]; [X.extend((.87-.55*i+.27, .87-.55*i)) for i in range(4)]; X.append(None); m = y+h/2; H = .40; s = .36                         # edges along the top of the arrows, from the driver's left
    for k in (1, -1):
        def face(pts, st): a.raw([(x, m+k*v, z) for x, v in (pts if k > 0 else pts[::-1])], None, st)
        face([(-w/2, H), (-w/2, h/2), (w/2, h/2), (w/2, H)], off)
        for i in range(9):
            x0, x1 = X[i], X[i+1]; t0 = (x0, H); m0 = (w/2 if i == 0 else x0-s, 0); t1 = (-w/2 if x1 is None else x1, H); m1 = (-w/2 if x1 is None else x1-s, 0); face([m1, t1, t0, m0], on if i % 2 else off)
    for q, sx in ((c, -1), (d, 1)): q.box(.075, 1.95, .06, GALV, x=sx*.8, z=.085); q.bar((sx*.8, 1.1, .1), (sx*.8, 0, .55), .026, GALV)
    return p

TYRE_ = S('#1b1b1c', MATTE, .1)
def cycle(m, x, col, lean, turn):
    """A town bicycle beside its hoop, front wheel to the road (-z). About 300 triangles near, 60 far."""
    fr = coat(col, .7); st = S('#8e9296', MATTE, .6); bl = S('#1a1b1c', MATTE, .4); R = .335; F, B = (0, R, -.53), (0, R, .53); m.at(x, 0, .1, rz=lean)
    for (cx, cy, cz), a in ((F, turn), (B, 0)):
        m.at(cx, cy, cz, ry=a)
        if low():
            n = 8
            for q in range(n):
                P = [(0, r*math.sin(t), r*math.cos(t)) for t in (2*PI*q/n, 2*PI*(q+1)/n) for r in (R, R-.055)]; m.raw([P[0], P[1], P[3], P[2]], None, TYRE_); m.raw([P[2], P[3], P[1], P[0]], None, TYRE_)
        else:
            n = 12; m.tube([(0, (R-.018)*math.sin(2*PI*q/n), (R-.018)*math.cos(2*PI*q/n)) for q in range(n+1)], .02, TYRE_, seg=3, caps=False)
            for q in range(3): t = PI*q/3; m.bar((0, -(R-.03)*math.sin(t), -(R-.03)*math.cos(t)), (0, (R-.03)*math.sin(t), (R-.03)*math.cos(t)), .004, st, seg=3)
            m.cyl(.03, .09, st, x=-.045, axis='x', seg=6)
        m.pop()
    bb, seat, head, hb = (0, .29, .10), (0, .80, .22), (0, .84, -.34), (0, .60, -.41); T = .019 if not low() else .032
    def rod(a, b, r=T, s=fr): m.tube([a, b], r, s, seg=4 if not low() else 3, caps=False)
    rod(bb, seat); rod(bb, hb, T*1.1); rod(seat, (0, .82, -.35)); rod(head, hb, T*1.05); rod(hb, F, T*.8); rod(bb, B, T*.75); rod(seat, B, T*.65)
    rod(seat, (0, .93, .25), T*.8, st); m.box(.13, .05, .26, bl, y=.92, z=.25, bevel=.015); rod(head, (0, 1.0, -.38), T*.8, st); m.tube([(-.29, 1.02, -.27), (-.2, 1.03, -.38), (.2, 1.03, -.38), (.29, 1.02, -.27)], .016 if not low() else .032, bl, seg=4)
    if not low():
        m.cyl(.085, .012, st, x=.02, y=.29, z=.10, axis="x", seg=7); m.bar((.05, .29, .10), (.05, .16, .02), .009, st, seg=3); m.bar((-.05, .29, .10), (-.05, .42, .18), .009, st, seg=3); m.box(.08, .02, .10, bl, x=.09, y=.15, z=.02); m.box(.08, .02, .10, bl, x=-.09, y=.42, z=.18)
        if col != '#b8bcbf': m.box(.30, .19, .24, S('#7a5a3a', MATTE, .1), y=.86, z=-.60, taper=(1.12, 1.12))              # a basket
    m.pop()
def bikes():
    """Three hoops of steel tube, three bicycles (somebody took the fourth)."""
    p = Prop('bikes', .05); r = p.k(); st = S('#9a9ea1', MATTE, .6)
    for i in range(4):
        x = -1.05+.7*i; r.tube([(x, 0, -.32), (x, .62, -.32), (x, .74, -.22), (x, .74, .22), (x, .62, .32), (x, 0, .32)] if not low() else [(x, 0, -.32), (x, .74, -.28), (x, .74, .28), (x, 0, .32)], .024 if not low() else .034, st, seg=5, caps=False)
    for i, (x, c, l, t) in enumerate(((-.93, '#2f5f7c', .06, .18), (-.23, '#8c2f26', -.05, -.3), (1.17, '#b8bcbf', .05, .1))): cycle(p.k(), x, c, l, t)
    return p

def scaffold_open():
    """The scaffold of props.py without its adverts: 3 m of tube and boards with rails, and along the first deck a strip of debris netting that takes the tint."""
    p = Prop('scaffold_open', .05); W, H, D = 3.0, 4.6, 1.2; tb = paint('#8f9395', .5, smooth=50); l = p.k(); r = p.k(); d1 = p.k(warp=.02); d2 = p.k(warp=.02); n = p.k(warp=.10); bd = [wood('#a88a60'), wood('#957a56'), wood('#8b806c')]; net = S('#ffffff', PAINT, .05, smooth=70)
    for m, sx in ((l, -1), (r, 1)):
        for sz in (-1, 1): m.bar((sx*W/2, .02, sz*D/2), (sx*W/2, H, sz*D/2), .030, tb, seg=6); m.box(.17, .012, .17, GALV, x=sx*W/2, z=sz*D/2); low() or [m.box(.085, .07, .085, S('#6f6a60', METAL, .4), x=sx*W/2, y=y, z=sz*D/2) for y in (1.96, 3.96)]
        for y in ((2.0, 4.0) if low() else (.5, 2.0, 2.95, 4.0, 4.45)): m.bar((sx*W/2, y, -D/2), (sx*W/2, y, D/2), .026, tb, seg=4)
    r.bar((-W/2, .15, D/2), (W/2, 1.95, D/2), .024, tb, seg=4); r.bar((W/2, 2.2, D/2), (-W/2, 3.95, D/2), .024, tb, seg=4)
    for m, y in ((d1, 2.05), (d2, 4.05)):
        if low(): m.box(W, .06, D, bd[0], y=y); continue
        for i in range(5): m.box(W+.15+(.06 if i % 2 else 0), .038, .215, bd[i % 3], y=y, z=-D/2+.13+i*.225)
        for z in (-1, 1): m.box(W+.1, .15, .025, bd[1], y=y+.04, z=z*(D/2+.01))
    for z in (-D/2, D/2):
        for y in ((H-.1,) if low() else (3.05, H-.1)): n.bar((-W/2-.08, y, z), (W/2+.08, y, z), .024, tb, seg=4)
    k = 3 if low() else 12; X = [W/2+.04-(W+.08)*i/k for i in range(k+1)]; Z = lambda i, a: -D/2-.045-a*(.5+.5*sin(i*2.4)); top = lambda i: 3.10-(.035 if i % 3 == 1 else 0)
    for i in range(k): a = [(X[i], 2.08, Z(i, .05)), (X[i], top(i), Z(i, .015)), (X[i+1], top(i+1), Z(i+1, .015)), (X[i+1], 2.08, Z(i+1, .05))]; n.raw(a[::-1], None, net); n.raw([(x, y, z+.012) for x, y, z in a], None, net)
    if not low():
        for x in (-.28, .28): l.bar((x-.6, .05, .42), (x-.6, 2.5, .12), .02, S('#b9bdbf', METAL, .5), seg=4)                    # a ladder up to the first deck
        for q in range(8): l.bar((-.88, .3+q*.28, .39-q*.034), (-.32, .3+q*.28, .39-q*.034), .013, S('#b9bdbf', METAL, .5), seg=3, )
    return p

# ------------------------------------------------------------------ parked cars
MAPK = {4: 4, 18: 4}
def pack(path): d = open(path, 'rb').read(); n = struct.unpack('<I', d[4:8])[0]; return d, json.loads(d[8:8+n]), 8+n
def parked(name, near, wheels=True):
    """The coarse body the game already has, in the format of a prop: lamps off, no cabin, dark panes, paint takes the tint."""
    d, h, base = pack(ROOT+'/public/assets/cars.bin'); e = h['meshes'][name]; vc = e['vc']; A = lambda k, t, w: np.frombuffer(d, t, vc*w, base+e[k]).reshape(vc, w)
    P = A('pos', '<u2', 4)[:, :3]/65535*np.array(e['ext'])+np.array(e['lo']); N = A('nrm', '<i2' if e.get('n16') else 'i1', 4)[:, :3]/(32767 if e.get('n16') else 127); C = A('col', 'u1', 4); M = A('mat', 'u1', 4).copy(); I = np.frombuffer(d, '<u4' if e['i32'] else '<u2', e['ic'], base+e['idx']).astype(int)
    if near:   # round tyres from the full body, rims from the middle list, everything else from the far one (the boot of the taxi has a notch there): that is what one sees of a parked car while driving past
        md, mh, mb = pack(ROOT+'/public/assets/cars_mid.bin'); q = mh[name]; assert q['vc'] == vc; W = lambda T: np.isin(M[T[:, 0], 3], (10, 11, 12, 13)); L = lambda a, n: np.frombuffer(md, '<u2', q[n], mb+q[a]).astype(int).reshape(-1, 3)
        F, G_, H = I.reshape(-1, 3), L('at', 'n'), L('at', 'n') if name == 'taxi' else L('at2', 'n2'); I = np.concatenate([F[W(F) & (M[F[:, 0], 0] == 8)], G_[W(G_) & (M[G_[:, 0], 0] != 8)], H[~W(H)]]).reshape(-1)
    K = M[:, 0]; T = I.reshape(-1, 3); T = T[~np.isin(K[T[:, 0]], (17, 19))]; T = T[~((K[T[:, 0]] == 4) & (M[T[:, 0], 2] == 250))]; # no ring of a turning wheel (wheel_blur.py) on a parked car
    T = T if wheels else T[~np.isin(M[T[:, 0], 3], (10, 11, 12, 13))]; use, inv = np.unique(T, return_inverse=True); P, N, K, M = P[use], N[use], K[use], M[use]; rgb_, ao = C[use, :3].copy(), C[use, 3].copy(); G = M[:, 1].copy(); out = np.zeros((len(use), 4), np.uint8); out[:, 0] = np.where(np.isin(K, (1, 3)), K, np.where(np.isin(K, (4, 18)), 4, 0)); out[:, 1] = G
    def turn(k, c, g): s = K == k; rgb_[s] = rgb(c) if c else rgb_[s]; out[s, 1] = int(g*255)
    turn(2, '#26282b', .6); turn(5, '#c3c9cc', .85); turn(6, '#5c1013', .8); turn(8, '#1d1d1d', .1); turn(15, '#1a1b1d', .7); turn(16, '#0c0d0e', .3); s = K == 7; out[s, 0] = 0; s &= rgb_.max(1) > 60; rgb_[s] = rgb('#d8d2c4'); s = K == 3; rgb_[s] = np.maximum(rgb_[s], 40); out[s, 1] = 250; s = K == 1; out[s, 1] = 235
    return dict(P=P.astype(np.float32), N=N.astype(np.float32), C=rgb_.astype(np.uint8), A=ao, M=out, C2=np.zeros((len(use), 4), np.uint8), UV=np.zeros((len(use), 2), np.float32), I=inv.reshape(-1).astype(np.uint32), meta={}, n16=False, car=e['meta'])

def thinner(q, ratio):
    """Half the triangles for parked cars that stand further away than 33 m: there are many more of them in a picture than cars that drive."""
    from mathutils.kdtree import KDTree
    I = q['I'].reshape(-1, 3); key = [tuple(q['C'][i])+tuple(q['M'][i]) for i in range(len(q['P']))]; mats = {}; me = bpy.data.meshes.new('t'); bm = bmesh.new(); at = {}
    for t in I:
        vs = []
        for i in t:
            k = tuple(np.round(q['P'][i], 3).tolist()); vs.append(at.setdefault(k, None) or at.__setitem__(k, bm.verts.new(q['P'][i].tolist())) or at[k])
        if len(set(vs)) < 3: continue
        try: f = bm.faces.new(vs)
        except ValueError: continue
        f.material_index = mats.setdefault(key[t[0]], len(mats))
    bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(o)
    for _ in mats: me.materials.append(None)
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True; g = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); d = g.to_mesh(); bm = bmesh.new(); bm.from_mesh(d); bm.normal_update(); look = {v: k for k, v in mats.items()}
    kd = KDTree(len(q['P'])); [kd.insert(p.tolist(), i) for i, p in enumerate(q['P'])]; kd.balance(); V = {}; P, N, C, M, A, J = [], [], [], [], [], []
    for f in bm.faces:
        for v in f.verts:
            n = Vector((0, 0, 0)); [n.__iadd__(h.normal*h.calc_area()) for h in v.link_faces if h.normal.dot(f.normal) > .72]; n = n.normalized() if n.length > 1e-9 else f.normal; k = (v.index, f.material_index, round(n.x, 1), round(n.y, 1), round(n.z, 1))
            if k not in V: V[k] = len(P); l = look[f.material_index]; P.append(tuple(v.co)); N.append(tuple(n)); C.append(l[:3]); M.append(l[3:]); A.append(int(q['A'][kd.find(v.co)[1]]))
            J.append(V[k])
    # four round wheels of their own: thinned out ones have corners
    def put(p, n, c, g, a): P.append(p); N.append(n); C.append(rgb(c)); M.append((0, int(g*255), 0, 0)); A.append(a); return len(P)-1
    w = q['car']; k = 11
    for i, name in enumerate(('wheelFR', 'wheelFL', 'wheelRR', 'wheelRL')):
        x, y, z = w['piv'][name]; R = w['wheelR'][i//2]; s = 1 if x > 0 else -1; x0, x1 = x-s*.06, x+s*.105; T_ = [2*PI*j/k for j in range(k)]; ring = lambda X, r, n, c, g, a: [put((X, y+r*sin(t), z+r*cos(t)), n or (0, sin(t), cos(t)), c, g, a) for t in T_]
        a, b, c, d = ring(x0, R, None, '#1d1d1d', .1, 150), ring(x1, R, None, '#1d1d1d', .1, 210), ring(x1, R, (s, 0, 0), '#1d1d1d', .1, 200), ring(x1+s*.004, R*.70, (s, 0, 0), '#74787b', .6, 190); m = put((x1-s*.03, y, z), (s, 0, 0), '#5a5e61', .6, 150); m2 = put((x1, y, z), (s, 0, 0), '#1d1d1d', .1, 200)
        for j in range(k):
            h = (j+1) % k; F = [(a[j], b[j], b[h]), (a[j], b[h], a[h]), (m2, c[h], c[j]), (m, d[h], d[j])]; J.extend(v for f in F for v in (f if s > 0 else f[::-1]))
    bm.free(); g.to_mesh_clear(); bpy.data.objects.remove(o); return dict(q, P=np.array(P, np.float32), N=np.array(N, np.float32), C=np.array(C, np.uint8), M=np.array(M, np.uint8), A=np.array(A, np.uint8), C2=np.zeros((len(P), 4), np.uint8), UV=np.zeros((len(P), 2), np.float32), I=np.array(J, np.uint32))

if __name__ == '__main__':
    items = []
    for n, f in dict(sign_arrow_flat=sign_arrow_flat, bikes=bikes, scaffold_open=scaffold_open).items():
        PR.LOW = False; it, t = f().out(); PR.LOW = True; q, lo_ = f().low(); PR.LOW = False; items += it + [q]; lo, hi = it[0]['P'].min(0), it[0]['P'].max(0); print(f'p_{n:16s} {t:5d} tris  far {lo_:4d}  size {hi[0]-lo[0]:.2f} x {hi[1]-lo[1]:.2f} x {hi[2]-lo[2]:.2f}  y0 {lo[1]:.2f}')
    for n in ('sedan', 'hatch', 'van', 'taxi'):
        a = parked(n, True); a['name'] = 'p_parked_'+n; b = thinner(parked(n+'_lo', False, False), .5); b['name'] = a['name']+'_lo'; items += [a, b]; print(a['name'], len(a['I'])//3, 'tris, far', len(b['I'])//3, 'size', (a['P'].max(0)-a['P'].min(0)).round(2))
    write_pack(sys.argv[1], items)
