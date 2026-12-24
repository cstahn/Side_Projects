#!/usr/bin/env python3
"""Grows the plants of the cutout atlases in Blender from real leaves (ambientCG leaf scans) and photographs them without perspective in soft even light:
what comes out is the colour of the plant with a little natural depth, no direction of light in it.
    tools/lock.sh /opt/bvenv/bin/python tools/textures/plants3d.py [name ...] [--spp 32]"""
import sys, time
from stage import *; from stage import _m
from PIL import Image
from scipy import ndimage as ndi
TMP = CACHE + '/stage/'; os.makedirs(TMP, exist_ok=True)
SETS = {'broad': 'LeafSet024', 'oval': 'LeafSet022', 'ivy': 'LeafSet017', 'oak': 'LeafSet016', 'dark': 'LeafSet004', 'small': 'LeafSet005', 'blade': 'Foliage001'}
def leaves(k):
    """single leaves cut out of a scan: list of (picture file, width / height), stalk down"""
    import scans
    n = 'ac_' + SETS[k]; scans.SCANS.setdefault(n, (1.0, 'plants')); scans.need([n]); c = np.asarray(Image.open(scans.path(n, 'col')).convert('RGB')); a = np.asarray(Image.open(scans.path(n, 'opa')).convert('L')); L, m = ndi.label(ndi.binary_closing(a > 60, iterations=2)); out = []
    for i, s in enumerate(ndi.find_objects(L)):
        h, w = s[0].stop - s[0].start, s[1].stop - s[1].start
        if h * w < 2500 or (L[s] == i + 1).sum() < 900: continue
        f = f'{TMP}{k}_{len(out)}.png'; al = a[s] * (L[s] == i + 1); idx = ndi.distance_transform_edt(al < 128, return_distances=False, return_indices=True); rgb = c[s][idx[0], idx[1]]; im = Image.fromarray(np.dstack([rgb, al]).astype(np.uint8), 'RGBA')
        if w > h * 1.3: im = im.rotate(90, expand=True); w, h = h, w
        im.thumbnail((256, 256)); im.save(f); out.append((f, w / h))
    return out
def leafmat(f, tint=(1, 1, 1), thru=.35):
    k = 'lf' + os.path.basename(f) + '%.2f%.2f%.2f' % tuple(tint)
    if k in _m: return _m[k]
    m = bpy.data.materials.new(k); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); N, L = t.nodes.new, t.links.new; i = N('ShaderNodeTexImage'); i.image = bpy.data.images.load(f, check_existing=True); g = N('ShaderNodeMix'); g.data_type = 'RGBA'; g.blend_type = 'MULTIPLY'; g.inputs[0].default_value = 1; g.inputs[7].default_value = (*tint, 1); L(i.outputs[0], g.inputs[6]); d = N('ShaderNodeBsdfDiffuse'); tr = N('ShaderNodeBsdfTranslucent'); L(g.outputs[2], d.inputs[0]); L(g.outputs[2], tr.inputs[0]); a = N('ShaderNodeMixShader'); a.inputs[0].default_value = thru; L(d.outputs[0], a.inputs[1]); L(tr.outputs[0], a.inputs[2])
    e = N('ShaderNodeBsdfTransparent'); b = N('ShaderNodeMixShader'); L(i.outputs[1], b.inputs[0]); L(e.outputs[0], b.inputs[1]); L(a.outputs[0], b.inputs[2]); o = N('ShaderNodeOutputMaterial'); L(b.outputs[0], o.inputs[0]); _m[k] = m; return m
def plain(name, col, ro=.8): return mat(name, col, ro)
def quad(p, d, n, w, l, bend=.25):
    """a leaf from p along d (unit), face normal n; folded a little along its middle and hanging at the tip"""
    s = np.cross(d, n); s /= np.linalg.norm(s) + 1e-9; n = np.cross(s, d); V = []; 
    for t in (0, .5, 1): c = p + d * l * t - np.array([0, 1, 0]) * bend * l * t * t; V += [c - s * w / 2 + n * w * .18, c, c + s * w / 2 + n * w * .18]
    return V
LF = [(0, 1, 4, 3), (1, 2, 5, 4), (3, 4, 7, 6), (4, 5, 8, 7)]; LU = [(0, 0), (.5, 0), (.5, .5), (0, .5), (.5, 0), (1, 0), (1, .5), (.5, .5), (0, .5), (.5, .5), (.5, 1), (0, 1), (.5, .5), (1, .5), (1, 1), (.5, 1)]
class Foliage:
    """collects leaves by picture, then makes one mesh per picture"""
    def __init__(s): s.b = {}
    def add(s, key, V): s.b.setdefault(key, []).append(V)
    def build(s, mats):
        for k, L in s.b.items():
            V = [v for q in L for v in q]; F = [tuple(i + 9 * j for i in f) for j in range(len(L)) for f in LF]; put(mesh('lv', V, F, mats[k], LU * len(L)))
def stick(p, q, r0, r1, m, seg=6):
    p, q = np.array(p, float), np.array(q, float); d = q - p; L = np.linalg.norm(d); d /= L + 1e-9; u = np.cross(d, [0, .3, 1]); u /= np.linalg.norm(u) + 1e-9; v = np.cross(d, u); a = [2 * math.pi * i / seg for i in range(seg)]; V = [tuple(p + (u * math.cos(t) + v * math.sin(t)) * r0) for t in a] + [tuple(q + (u * math.cos(t) + v * math.sin(t)) * r1) for t in a]; put(mesh('st', V, [(i, (i + 1) % seg, seg + (i + 1) % seg, seg + i) for i in range(seg)], m))
def unit(v): v = np.asarray(v, float); return v / (np.linalg.norm(v) + 1e-9)
TINT = [(.85, .95, .80), (1, 1, .9), (.75, .85, .70), (1.1, 1.08, .85)]
def crown(r, w, h, n, sorts, leaf=(.10, .07), clumps=60, y0=.0, up=.3, shape='ball', wood=(.10, .075, .055), tints=TINT, flowers=None):
    """a leafy head w x h metres standing on y0: twigs in clumps with leaves round them"""
    P = [f for k in sorts for f in leaves(k)]; F = Foliage(); mats = {(i, j): leafmat(P[i][0], tints[j]) for i in range(len(P)) for j in range(len(tints))}; wm = plain('wood', wood)
    for c in range(clumps):
        while True:
            q = r.uniform(-1, 1, 3)
            if np.linalg.norm(q) < 1 and np.linalg.norm(q) > .35: break
        q = q * np.linalg.norm(q) ** -.35
        if shape == 'cone': t = r.random() ** .8; a = r.uniform(0, 6.283); R = (1 - t) ** .85 * (.45 + .55 * min(1, t * 7)) * .90; c0 = np.array([math.cos(a) * R * w / 2, y0 + (.03 + .84 * t ** 1.05) * h, math.sin(a) * R * w / 2])
        else: c0 = np.array([q[0] * w * .46, y0 + h * (.5 + q[1] * .44), q[2] * w * .40])
        root = np.array([0, y0 + (h * .05 if shape != 'cone' else c0[1] * .9), 0]); ax = unit(unit(c0 - root) + np.array([0, up, 0])); L = r.uniform(.6, 1.2) * leaf[0] * (7 if shape != 'cone' else 2.2); stick(c0 - ax * L, c0 + ax * L * .4, .010, .003, wm) if shape != 'cone' else None
        for i in range(max(3, n // clumps)):
            t = r.uniform(-.8, .6); p = c0 + ax * L * t + r.normal(0, leaf[0] * 1.15, 3); d = unit(ax * .7 + r.normal(0, .75, 3)); nn = unit(np.array([0, .8, .55]) + r.normal(0, .55, 3)); k = r.integers(0, len(P)); l = leaf[0] * r.uniform(.7, 1.35); F.add((int(k), int(r.integers(0, len(tints)))), quad(p, d, nn, l * P[k][1] * 1.05, l, r.uniform(.05, .45)))
        if flowers and r.random() < .75: fm = mat('flower', flowers, .7); [put(ico(.022), tuple(c0 + ax * L * .5 + r.normal(0, leaf[0] * 1.4, 3)), scale=r.uniform(.7, 1.4)).data.materials.append(fm) if False else blob(c0 + ax * L * .45 + r.normal(0, leaf[0] * 1.3, 3), r.uniform(.018, .034), fm) for _ in range(5)]
    F.build(mats)
_ico = {}
def blob(p, s, m):
    if m.name not in _ico or _ico[m.name].name not in bpy.data.meshes: import bmesh; b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=1, radius=1); q = bpy.data.meshes.new('ico'); b.to_mesh(q); b.free(); q.materials.append(m); _ico[m.name] = q
    return put(_ico[m.name], tuple(p), scale=s)
def blade(p, d, l, w, m, droop=.5, seg=6, thick=0, side=None):
    """long leaf that bends over"""
    p, d = np.array(p, float), unit(d); s = unit(np.cross(d, [0, 0, 1]) if side is None else side) ; V, c = [], p.copy(); 
    for i in range(seg + 1): t = i / seg; k = (1 - t ** 2.2) * (.35 + .65 * min(1, t * 4 + .3)); V += [tuple(c - s * w / 2 * k), tuple(c + np.array([0, -thick, thick * .8]) * k), tuple(c + s * w / 2 * k)]; d = unit(d + np.array([0, -droop / seg * (.4 + t * 1.6), 0])); c = c + d * l / seg
    F = [q for i in range(seg) for q in ((3 * i, 3 * i + 1, 3 * i + 4, 3 * i + 3), (3 * i + 1, 3 * i + 2, 3 * i + 5, 3 * i + 4))]; put(mesh('bl', V, F, m))
def green(i, c): return mat('g%d_%.3f' % (i, c[1]), c, .55)

def palm(seed, w=4.0, h=2.0):
    """one frond, 4 m, its foot at the left"""
    r = np.random.default_rng(seed); G = [green(i, c) for i, c in enumerate(((.085, .150, .040), (.060, .115, .032), (.115, .175, .050), (.150, .165, .060)))]; rm = mat('rib', (.22, .22, .08), .6); a = [(-1.96, .95), (-1.0, 1.50), (.1, 1.60), (1.1, 1.22), (1.85, .55)] if seed == 1 else [(-1.96, .75), (-1.1, 1.45), (0, 1.72), (1.0, 1.50), (1.80, .95)]; t = np.linspace(0, 1, 80); q = np.array(a); i = t * 4; X = np.interp(i, range(5), q[:, 0]); Y = np.interp(i, range(5), q[:, 1]); X, Y = ndi.gaussian_filter1d(X, 9, mode='nearest'), ndi.gaussian_filter1d(Y, 9, mode='nearest')
    for k in range(79): stick((X[k], Y[k], 0), (X[k + 1], Y[k + 1], 0), .030 * (1 - k / 90), .030 * (1 - (k + 1) / 90), rm)
    for k in range(10, 80):
        T = unit([X[k] - X[k - 1], Y[k] - Y[k - 1], 0]); f = (k - 10) / 70; l = 1.0 * math.sin(math.pi * (f * .80 + .14)) ** .7 + .06
        for s in (-1, 1): d = T * (.55 + .5 * f) + np.array([0, -.30 if s < 0 else .85, .75 * s]) + r.normal(0, .06, 3); blade((X[k], Y[k], 0), d, l * r.uniform(.9, 1.06), .058, G[r.integers(0, 4)], droop=1.25 if s > 0 else .9, side=T)
def agave():
    r = np.random.default_rng(3); G = [green(10 + i, c) for i, c in enumerate(((.10, .165, .125), (.135, .20, .155), (.08, .14, .10)))]
    for k in range(58): t = k / 58; a = k * 2.39996; el = .45 + .98 * t ** 1.0; d = [math.cos(a) * math.cos(el), math.sin(el), math.sin(a) * math.cos(el)]; blade((d[0] * .05, .04 + .10 * t, d[2] * .05), d, 1.02 * (1 - .10 * t) * r.uniform(.93, 1.05), .150, G[k % 3], droop=-.25 + .5 * (1 - t), thick=.035, side=[-math.sin(a), 0, math.cos(a)])
def tuft(n=230, w=.42, l=.86, dry=.35, seed=4):
    r = np.random.default_rng(seed); G = [green(20 + i, c) for i, c in enumerate(((.12, .17, .045), (.16, .19, .060), (.09, .14, .035)))]; D = [mat('dry%d' % i, c, .8) for i, c in enumerate(((.40, .32, .16), (.32, .25, .12)))]
    for k in range(n): a = r.uniform(0, 6.283); q = r.random() ** .6; d = [math.cos(a) * .40 * q, 1, math.sin(a) * .40 * q]; blade((math.cos(a) * w * .35 * q, -.02, math.sin(a) * w * .35 * q), d, l * r.uniform(.5, 1.12), .012 + .006 * r.random(), D[k % 2] if r.random() < dry else G[k % 3], droop=r.uniform(.2, 1.5), seg=7)
def ivy():
    """hanging curtain, 2 x 2 m, grown from the top edge"""
    r = np.random.default_rng(5); P = leaves('ivy') + leaves('dark')[:2]; F = Foliage(); T = [(.8, .95, .75), (.62, .78, .58), (1, 1.05, .85)]; mats = {(i, j): leafmat(P[i][0], T[j]) for i in range(len(P)) for j in range(3)}; wm = plain('wood', (.09, .07, .05))
    for v in range(30):
        x = -.96 + v / 29 * 1.92 + r.normal(0, .02); y = 2.0; L = r.uniform(.6, 1.9) if r.random() < .8 else 1.95; p = np.array([x, y, r.uniform(-.05, .05)])
        while p[1] > 2.0 - L:
            q = p + np.array([r.normal(0, .018), -.055, r.normal(0, .012)]); stick(p, q, .004, .004, wm, 4); p = q
            for _ in range(3 if p[1] > 1.5 else 2): k = r.integers(0, len(P)); l = r.uniform(.07, .125) * (.75 + .25 * (p[1] / 2)); d = unit([r.normal(0, .8), -.8 + r.normal(0, .4), .35]); F.add((int(k), int(r.integers(0, 3))), quad(p + r.normal(0, .035, 3) + [0, 0, .03], d, unit([r.normal(0, .3), .45, 1]), l * P[k][1], l, .15))
    F.build(mats)
def scrub(seed=6, n=26):
    """dry desert bush: thin forking twigs, few small grey leaves"""
    r = np.random.default_rng(seed); W_ = [mat('sw%d' % i, c, .85) for i, c in enumerate(((.20, .15, .10), (.27, .21, .14), (.15, .11, .08)))]; G = [mat('sl%d' % i, c, .8) for i, c in enumerate(((.20, .22, .13), (.26, .26, .15), (.16, .19, .10)))]; F = [[] for _ in G]
    def grow(p, d, l, rad, k):
        q = p + d * l; stick(p, q, rad, rad * .72, W_[r.integers(0, 3)], 5)
        if k == 0:
            for _ in range(7): c = p + d * l * r.uniform(.1, 1.1) + r.normal(0, .015, 3); F[r.integers(0, 3)].append(quad(c, unit(d + r.normal(0, .8, 3)), unit(r.normal(0, 1, 3)), .013, .030, .1))
            return
        for _ in range(3 if r.random() < .55 else 2): grow(q, unit(d + r.normal(0, .42, 3) + [0, .10, 0]), l * r.uniform(.62, .88), rad * .68, k - 1)
    for i in range(n): a = r.uniform(0, 6.283); e = r.uniform(.45, 1.35); grow(np.array([math.cos(a) * .04, 0, math.sin(a) * .04]), unit([math.cos(a) * math.cos(e) * .8, math.sin(e) + .25, math.sin(a) * math.cos(e) * .8]), r.uniform(.24, .36), .011, 4)
    for L, m in zip(F, G): put(mesh('sl', [v for q in L for v in q], [tuple(i + 9 * j for i in f) for j in range(len(L)) for f in LF], m))
def branch(sorts, seed, w, h, leaf, n=9, tints=TINT, flowers=None, x=0):
    """a twig with real leaves, seen flat on: for trees made of cards. Grows from the lower edge, x metres from its middle"""
    r = np.random.default_rng(seed); P = [f for k in sorts for f in leaves(k)]; F = Foliage(); mats = {(i, j): leafmat(P[i][0], tints[j], .25) for i in range(len(P)) for j in range(len(tints))}; wm = plain('wood', (.10, .075, .055))
    def grow(p, a, l, rad, k):
        for s in range(6):
            q = p + np.array([math.sin(a), math.cos(a), r.normal(0, .12)]) * l / 6; stick(p, q, rad, rad * .9, wm, 5); a += r.normal(0, .10); p = q; rad *= .9
            if k < 2 or s > 3:
                for e in ((-1, 1) if r.random() < .6 else (int(r.choice([-1, 1])),)): i = r.integers(0, len(P)); L = leaf * r.uniform(.75, 1.2); b = a + e * r.uniform(.5, 1.2); F.add((int(i), int(r.integers(0, len(tints)))), quad(p, unit([math.sin(b), math.cos(b), r.uniform(-.1, .5)]), unit([r.normal(0, .35), r.normal(.2, .35), 1]), L * P[i][1], L, .06))
            if k > 0 and s in (1, 2, 3, 4): grow(p, a + (1 if s % 2 else -1) * r.uniform(.45, .85), l * r.uniform(.40, .56), rad * .6, k - 1)
        i = r.integers(0, len(P)); F.add((int(i), 0), quad(p, unit([math.sin(a), math.cos(a), .2]), np.array([0, .1, 1.]), leaf * P[i][1], leaf, 0))
        if flowers and k < 2: fm = mat('fl', flowers, .7); [blob(p + r.normal(0, leaf * .35, 3) + [0, 0, .05], leaf * r.uniform(.14, .24), fm) for _ in range(6)]
    grow(np.array([x, 0., 0]), 0, h * .60, .010 * h, 2); F.build(mats)
def flatlay(k, w, h, n, l, seed, gap=0):
    """single real things side by side, stalk down"""
    r = np.random.default_rng(seed); P = leaves(k); F = Foliage(); mats = {i: leafmat(P[i][0], (1, 1, 1), .0) for i in range(len(P))}
    for i in range(n): j = i % len(P); F.add(j, quad(np.array([-w / 2 + (i + .5) * w / n, .01 * h, 0]), np.array([0, 1., 0]), np.array([0, 0, 1.]), l * P[j][1], l, 0))
    F.build(mats)
# ------------------------------------------------------------------ pines: long needles in brushes at the ends of the twigs. One bough lying flat, and a whole tree built from the same boughs
PINE = [(.086, .128, .034), (.124, .174, .048), (.180, .228, .066), (.056, .084, .026)]
def bough_mesh(seed, L=2.3, W=1.12, fat=.010, many=1.0, puff=.14):
    """[needle mesh per green ..., wood mesh]: a bough from the origin along +x, flat in x and y, a hand's breadth of needles above and below. puff = how far the twigs leave the plane"""
    r = np.random.default_rng(seed); V, F, M = [], [], []; tw = []
    def twig(p, d, l, k):
        """a bent twig: its last part carries the brush, its first part more twigs"""
        n = max(3, int(l / .07)); P = [np.array(p, float)]; d = unit(d)
        for i in range(n): d = unit(d + r.normal(0, .055, 3) * [1, 1, .6] + np.array([.035, 0, .012])); P.append(P[-1] + d * l / n)
        tw.append((P, .004 + .009 * l)); start = 0 if k == 0 else max(.0, 1 - .42 / l) if l > .42 else 0
        for i in range(n):
            if (i + 1) / n < start: continue
            a, b = P[i], P[i + 1]; e = unit(b - a)
            for _ in range(max(2, int(l / n * 235 * many))):
                t = unit(np.cross(e, r.normal(0, 1, 3))); o = r.uniform(.38, .95); q = unit(e * math.cos(o) + t * math.sin(o) + [0, 0, .10]); c = a + (b - a) * r.random(); m = r.uniform(.085, .145); s = unit(np.cross(q, r.normal(0, 1, 3))) * fat * .5; h = c + q * m * .55 + [0, 0, .004]; z = c + q * m; j = len(V)
                V.extend([c - s, c + s, h + s * .9, z, h - s * .9]); F.append((j, j + 1, j + 2, j + 3, j + 4)); M.append(3 if r.random() < .22 else int(min(2, (i + 1) / n * 1.7 * r.uniform(.5, 1.5))))
        if k > 0:
            m = max(2, int(l / .16)); side = r.choice((-1, 1))
            for i in range(m): f = (i + .6) / m * .86 + .06; c = P[min(n, int(f * n))]; g = side * (1 if i % 2 else -1) * r.uniform(.55, .95); x = unit(P[min(n, int(f * n) + 1)] - P[max(0, int(f * n) - 1)]); twig(c, [x[0] * math.cos(g) - x[1] * math.sin(g), x[0] * math.sin(g) + x[1] * math.cos(g), x[2] + r.normal(0, .22)], l * r.uniform(.34, .52) * (1.05 - .4 * f), k - 1)
    n = 26; ax = [np.array([L * .93 * i / n, .05 * math.sin(i / n * 4 + seed), .02 * math.sin(i / n * 5)]) for i in range(n + 1)]; tw.append((ax, .019)); side = 1; s = .13
    while s < .96:
        w = W * .5 * min(1, .30 + 1.9 * s) * (1 - max(0, s - .38) / .62) ** .62 * r.uniform(.78, 1.12); g = side * lerp_(1.02, .52, s) * r.uniform(.86, 1.12); i = int(s * n); twig(ax[i], [math.cos(g), math.sin(g), r.normal(puff * .5, puff)], max(.18, w * 1.16), 1); side = -side; s += .041 * r.uniform(.8, 1.2)
    twig(ax[-1], [1, 0, 0], .17, 0); G = [green(40 + i, c) for i, c in enumerate(PINE)]; q = mesh('nd', V, F, G[0]); [q.materials.append(g) for g in G[1:]]; [setattr(p, 'material_index', m) for p, m in zip(q.polygons, M)]
    V, F = [], []
    for P, rad in tw:
        for i in range(len(P) - 1): a, b = P[i], P[i + 1]; e = unit(b - a); u = unit(np.cross(e, [.1, .2, 1])); v = np.cross(e, u); j = len(V); ra, rb = rad * (1 - .75 * i / len(P)), rad * (1 - .75 * (i + 1) / len(P)); V.extend([a + (u * math.cos(t) + v * math.sin(t)) * ra for t in (0, 1.57, 3.14, 4.71)] + [b + (u * math.cos(t) + v * math.sin(t)) * rb for t in (0, 1.57, 3.14, 4.71)]); F.extend([(j + k, j + (k + 1) % 4, j + 4 + (k + 1) % 4, j + 4 + k) for k in range(4)])
    return q, mesh('tw', V, F, mat('pinewood', (.115, .082, .058), .85))
def lerp_(a, b, t): return a + (b - a) * t
def frame(q, p, d, up, k):
    """an instance of a mesh with its x axis along d, its z axis towards up"""
    d = unit(d); y = unit(np.cross(up, d)); z = np.cross(d, y); o = bpy.data.objects.new(q.name, q); G2 = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0))); R = np.stack([d, y, z], 1) * k; o.matrix_world = (G2 @ Matrix(R.tolist()) @ G2.transposed()).to_4x4(); o.matrix_world.translation = B(*p); bpy.context.scene.collection.objects.link(o)
def pine_bough(seed, many=1.0): [frame(q, (-1.18, .6, 0), (1, 0, 0), (0, 0, 1), 1.0) for q in bough_mesh(seed, many=many)]
def pine_tree(H=11.2, R=2.72, seed=3, y0=0.0):
    from pinespec import boughs
    r = np.random.default_rng(seed); K = [bough_mesh(s, fat=.020, many=.62, puff=.42) for s in (1, 2, 5)]; cyl(0, y0 - .1, 0, y0 + H * .98, .035 * R + .09, mat('pinebark', (.150, .108, .078), .9), 10, r2=.02)
    for y, a, l, e, roll in boughs(H, R, seed, .50, 7): d = np.array([math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)]); s = unit(np.cross([0, 1, 0], d)); up = np.cross(d, s); up = up * math.cos(roll) + s * math.sin(roll); [frame(q, (0, y0 + y, 0), d, up, l / 2.3) for q in K[r.integers(0, 3)]]
    [frame(q, (0, y0 + H * .90, 0), (.03, 1, 0), (0, 0, 1), H * .10 / 2.3) for q in K[0]]
FLOWER = (.62, .08, .22)
# name: (metres wide, metres high, pixels wide, how)
ART = {
 'palm_frond_a': (4, 2, 254, lambda: palm(1)), 'palm_frond_b': (4, 2, 254, lambda: palm(2)), 'tree': (5, 5, 254, lambda: crown(np.random.default_rng(1), 4.1, 4.1, 15000, ('broad', 'oval'), (.17, .10), 190, .42)), 'bush': (2.6, 1.3, 254, lambda: crown(np.random.default_rng(2), 2.1, .96, 9000, ('small', 'oval'), (.085, .06), 130, .02, flowers=FLOWER)),
 'agave': (1.6, 1.6, 126, agave), 'grass_tuft': (1, 1, 126, tuft), 'ivy': (2, 2, 126, ivy), 'scrub': (1.6, 1.6, 126, scrub),
 'branch_broad': (1.4, 1.4, 252, lambda: branch(('broad', 'oval'), 11, 1.4, 1.4, .20)), 'branch_flower': (1.0, 1.0, 124, lambda: branch(('small',), 13, .84, .84, .105, flowers=FLOWER, x=.10)), 'branch_oak': (1.0, 1.0, 124, lambda: branch(('oak',), 14, .84, .84, .14, x=.07)), 'pine_bough': (2.4, 1.2, 254, lambda: pine_bough(1)), 'pine_bough_b': (2.4, 1.2, 254, lambda: pine_bough(2)), 'pine_bough_c': (2.4, 1.2, 254, lambda: pine_bough(4, .72)), 'pine': (5.9, 11.8, 126, lambda: pine_tree()), 'fern': (1.0, 1.0, 124, None), 'blades': (1.0, 1.0, 252, lambda: flatlay('blade', 1.0, 1.0, 9, .98, 2)), 'leaf_ivy': (.25, .25, 124, lambda: flatlay('ivy', .25, .25, 1, .205, 1)), 'twig_dry': (1.25, 1.25, 124, lambda: scrub(16, 6)),
}
def fern():
    r = np.random.default_rng(7); G = [green(30 + i, c) for i, c in enumerate(((.10, .19, .045), (.075, .155, .035), (.13, .21, .06)))]; rm = mat('rib2', (.16, .15, .05), .7)
    for f in range(9):
        a = -.95 + f * .2375 + r.normal(0, .05); p = np.array([0., 0, 0]); d = unit([math.sin(a), math.cos(a) + .25, r.uniform(-.3, .5)]); L = r.uniform(.92, 1.0) * (.52 + .40 * math.cos(a) ** 3)
        for k in range(34): q = p + d * L / 34; stick(p, q, .005 * (1 - k / 40), .005 * (1 - k / 40), rm, 4); d = unit(d + [0, -.030, 0]); p = q; l = .19 * L * math.sin(math.pi * min(1, (k + 3) / 36)) + .006; s = unit(np.cross(d, [0, 0, 1])); [blade(p, unit(s * e + d * .45), l, .034 * L, G[r.integers(0, 3)], droop=.15, seg=3, side=d) for e in (-1, 1)]
if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--') and not x.isdigit()] or list(ART); spp = int(sys.argv[sys.argv.index('--spp') + 1]) if '--spp' in sys.argv else 40
    for n in a:
        t = time.time(); w, h, px, f = ART[n]; reset(spp); s = bpy.context.scene; s.cycles.transparent_max_bounces = 40; s.cycles.max_bounces = 6; s.world.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); s.world.node_tree.nodes['Background'].inputs[1].default_value = .8; l = bpy.data.lights.new('s', 'SUN'); l.energy = 1.0; l.angle = 1.6; o = bpy.data.objects.new('s', l); o.rotation_euler = (math.radians(38), math.radians(0), 0); s.collection.objects.link(o)
        (f or fern)(); flat(w, h, px * 2); p = shoot(); np.save(f'{CACHE}/plant_{n}.npy', p); print(n, p.shape, f'{time.time() - t:.0f}s', flush=True)
