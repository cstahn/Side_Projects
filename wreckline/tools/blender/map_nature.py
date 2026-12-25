"""Plants and rocks of the whole island, from photographed leaves (layers foliage and leafAtlas) and bark. No Blender needed, only numpy.
Usage: /opt/bvenv/bin/python tools/blender/map_nature.py public/assets/map_nature.bin
Names: 'na_pine_a..c', 'na_palm', 'na_tree', 'na_bush' stand in for the props pine_*, palm, tree, bush (src/world/propdefs-nature.ts), '<name>_lo' = far version, '<name>_k*' = pieces,
'na_rock_a..c' rocks. Trunks are as thick as before, so the colliders stay as they are.

How a leafy crown is made (pines: see there): cards with a picture of one real branch each, stem at the middle of the crown, leaves outside, and behind them two or three dark cards with a whole crown on them, so that one never sees through.
 - Kind CUTOUT, aMat.z (glow byte) = how much it sways; above 5 (at every corner of a card, also at its foot: SW) the shader treats it as a leaf: light shines through, no hard shadow side (midnight.ts).
 - Normals are bent: they point away from the middle of the crown, not away from the card. So a crown is lit like one round thing. Both sides of a card share their corners and normals.
 - Shade is baked into aCol.a: dark inside and below."""
import json, math, os, random, struct, sys
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'textures'))
from pinespec import boughs
LAY = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'textures', 'layers.json')))
PI = math.pi; TAU = 2*PI; cos = math.cos; sin = math.sin
MATTE, METAL, GLOW, CUTOUT = 0, 4, 7, 11
V = lambda *a: np.array(a, float)
def unit(v): return v/(np.linalg.norm(v) or 1)
def lerp(a, b, t): return a+(b-a)*t
def ss(a, b, x): t = min(1, max(0, (x-a)/(b-a))); return t*t*(3-2*t)
def srgb(*c): return tuple(int(round(255*min(1, max(0, 12.92*x if x < .0031308 else 1.055*x**(1/2.4)-.055)))) for x in c)
def rc(layer, name): r = LAY[layer]['rects'][name]; r = r if isinstance(r, dict) else dict(zip(('u0', 'v0', 'u1', 'v1'), r)); return (r['u0'], r['v0'], r['u1'], r['v1'])
def part(r, x0, y0, x1, y1): return (lerp(r[0], r[2], x0), lerp(r[1], r[3], y0), lerp(r[0], r[2], x1), lerp(r[1], r[3], y1))
FO, LA, BARK, ROCK = (LAY[n]['index'] for n in ('foliage', 'leafAtlas', 'bark', 'rock'))
CONCRETE, SOIL = LAY['concrete']['index'], LAY['gravel']['index']
# pictures: (layer, u0, v0, u1, v1). Sprays hang from their stem, everything else stands on it
BOUGH = [(LA, *rc('leafAtlas', n)) for n in ('pine_bough', 'pine_bough_b', 'pine_bough_c')]
BROAD = (LA, *part(rc('leafAtlas', 'branch_broad'), 0, .06, 1, 1)); OAK = (LA, *part(rc('leafAtlas', 'branch_oak'), 0, .06, 1, 1)); # fans, point down (tools/textures/sprays.py): one triangle holds one
FLOWER = (LA, *part(rc('leafAtlas', 'branch_flower'), .13, 0, .80, .77))
CROWN = (FO, *rc('foliage', 'tree')); SHRUB = (FO, *rc('foliage', 'bush')); PINE = (FO, *rc('foliage', 'pine')); FROND = [(FO, *rc('foliage', n)) for n in ('palm_frond_a', 'palm_frond_b')]; TUFT = (FO, *rc('foliage', 'grass_tuft')); SCRUB = (FO, *rc('foliage', 'scrub'))

class M:
    def __init__(s, name): s.name = name; s.P = []; s.N = []; s.C = []; s.A = []; s.K = []; s.D = []; s.U = []; s.I = []; s.meta = {}
    def v(s, p, n, col, a, kind, gloss, sway, col2, layer, uv):
        s.P.append(p); s.N.append(unit(np.array(n, float))); s.C.append(col); s.A.append(int(255*min(1, max(.1, a)))); s.K.append((kind, int(gloss*255), int(sway*255), 0)); s.D.append((*col2, layer)); s.U.append(uv); return len(s.P)-1
    def tri(s, *i): s.I += i
    def add(s, o): b = len(s.P); s.P += o.P; s.N += o.N; s.C += o.C; s.A += o.A; s.K += o.K; s.D += o.D; s.U += o.U; s.I += [i+b for i in o.I]; return s
    def tris(s): return len(s.I)//3
    def card(s, base, up, side, pic, tint, nrm, shade, sway=(.1, .3), gloss=.42, both=True, taper=1.0):
        """Picture standing on `base` (middle of its lower edge): `up` = its height, `side` = its whole width. nrm(p), shade(p). taper = width of the lower edge."""
        l, u0, v0, u1, v1 = pic; q = [base-side*.5*taper, base+side*.5*taper, base+up+side*.5, base+up-side*.5]; uv = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
        i = [s.v(p, nrm(p), tint, shade(p), CUTOUT, gloss, sway[k > 1], (255, 255, 255), l, uv[k]) for k, p in enumerate(q)]; s.tri(i[0], i[1], i[2], i[0], i[2], i[3])
        if both: s.tri(i[2], i[1], i[0], i[3], i[2], i[0])
        return s
    def fan(s, base, up, side, pic, tint, nrm, shade, sway=(.05, .26), gloss=.42):
        """A spray of leaves on ONE triangle, seen from both sides: its stem at `base`, its tips along the far edge, `side` wide. Half the price of a card."""
        l, u0, v0, u1, v1 = pic; q = [base, base+up+side*.5, base+up-side*.5]; i = [s.v(p, nrm(p), tint, shade(p), CUTOUT, gloss, sway[k > 0], (255, 255, 255), l, uv) for k, (p, uv) in enumerate(zip(q, (((u0+u1)/2, v0), (u1, v1), (u0, v1))))]; s.tri(i[0], i[1], i[2], i[2], i[1], i[0]); return s
    def limb(s, pts, r, seg, col=(118, 100, 84), col2=(92, 88, 70), layer=BARK, a0=.55, a1=1., tile=1.5, turn=0., gloss=.05, kind=MATTE):
        """Round tapering thing along points: trunks and branches. r = radius at every point."""
        L = 0; rings = []; reps = max(1, round(TAU*max(r)/tile*1.4))
        for k, p in enumerate(pts):
            p = V(*p); d = unit(V(*pts[min(k+1, len(pts)-1)])-V(*pts[max(k-1, 0)])); L += np.linalg.norm(p-V(*pts[k-1])) if k else 0; x = unit(np.cross(d, V(0, 0, 1) if abs(d[2]) < .9 else V(1, 0, 0))); y = np.cross(d, x)
            rings.append([s.v(p+(x*cos(a)+y*sin(a))*r[k], x*cos(a)+y*sin(a), col, lerp(a0, a1, k/(len(pts)-1)), kind, gloss, 0, col2, layer, (reps*q/seg, L/tile)) for q in range(seg+1) for a in [turn+TAU*q/seg]])
        for a, b in zip(rings, rings[1:]):
            for q in range(seg): s.tri(a[q], a[q+1], b[q+1], a[q], b[q+1], b[q])
        return s
    def out(s, off=None):
        P = np.array(s.P, np.float32); meta = dict(s.meta)
        if off: c = (P.min(0)+P.max(0))/2; P = P-c; meta['off'] = [round(float(x), 3) for x in c]
        I = np.array(s.I, np.int64).reshape(-1, 3); return dict(name=s.name, P=P, N=np.array(s.N, np.float32), C=np.array(s.C, np.uint8), A=np.array(s.A, np.uint8), M=np.array(s.K, np.uint8), C2=np.array(s.D, np.uint8), UV=np.array(s.U, np.float32), I=I.reshape(-1), meta=meta)

def write_pack(path, items):
    head = {'meshes': {}}; blobs = []; off = 0; tot = 0
    def put(a):
        nonlocal off; b = a.tobytes(); b += b'\0'*((-len(b)) % 4); o = off; blobs.append(b); off += len(b); return o
    for it in items:
        P = it['P'].astype('<f4'); vc = len(P); lo = P.min(0); ext = np.maximum(P.max(0)-lo, 1e-6); q = np.concatenate([np.round((P-lo)/ext*65535).astype('<u2'), np.zeros((vc, 1), '<u2')], 1); n = np.concatenate([np.round(np.clip(it['N'], -1, 1)*127).astype(np.int8), np.zeros((vc, 1), np.int8)], 1)
        head['meshes'][it['name']] = dict(vc=vc, ic=len(it['I']), i32=False, lo=[round(float(v), 5) for v in lo], ext=[round(float(v), 5) for v in ext], pos=put(q), nrm=put(n), col=put(np.concatenate([it['C'], it['A'][:, None]], 1)), mat=put(it['M']), idx=put(it['I'].astype('<u2')), **({'meta': it['meta']} if it['meta'] else {}), uv=put(it['UV'].astype('<f4')), col2=put(it['C2'])); tot += len(it['I'])//3
    js = json.dumps(head, separators=(',', ':')).encode(); js += b' '*((-len(js)) % 4)
    with open(path, 'wb') as f: f.write(b'WLP1'); f.write(struct.pack('<I', len(js))); f.write(js); [f.write(b) for b in blobs]
    print(f'{path}: {len(items)} meshes, {tot} tris, {(off+len(js))/1024:.0f} KB')

# ------------------------------------------------------------------ light of a crown
def round_(c, r, lift=.35, flat=1.):
    """Normals away from the middle c, a little up; shade: dark inside, darker below. r = radius."""
    c = V(*c); return (lambda p: unit((p-c)*V(1, flat, 1)/r+V(0, lift, 0)), lambda p: lerp(.34, 1, ss(.15, 1.05, np.linalg.norm(p-c)/r))*lerp(.62, 1, ss(-1, .6, (p[1]-c[1])/r)))
def sphere(n, rr, low=-.55):
    """n directions, evenly spread, none straight down."""
    out = []; a = rr.uniform(0, 6)
    for k in range(n): y = lerp(1, low, (k+.5)/n); q = math.sqrt(1-y*y); out.append(V(cos(a+k*2.39996)*q, y, sin(a+k*2.39996)*q))
    return out
def side_of(d, rr, w):
    """A random direction across d, w long."""
    x = unit(np.cross(d, V(0, 1, 0) if abs(d[1]) < .95 else V(1, 0, 0))); y = np.cross(d, x); a = rr.uniform(0, PI); return (x*cos(a)+y*sin(a))*w

items = []
def done(m, off=False): items.append(m.out(off)); P = items[-1]['P']; e = P.max(0)-P.min(0); print(f'{m.name:16s} {m.tris():4d} tris  {e[0]:.2f} x {e[1]:.2f} x {e[2]:.2f}  y0 {P[:, 1].min():.2f}')

# ------------------------------------------------------------------ pines: every bough is a photograph of a whole bough at its true size, 1 to 3 m long, folded along its stem like a roof so that it
# has a face from every side. The far version is a photograph of a whole tree that was put together from the same list of boughs (tools/textures/pinespec.py), on three crossed cards, with a fifth of the boughs standing out of them
SW = .028 # the foot of a leafy card. Not nought: only what sways is a leaf for the shader (vSurf.y > .02), and a card that changes from leaf to cardboard on its way up has a line across it
FIR = [srgb(1, .96, .90), srgb(.86, .88, .86), srgb(.95, .88, .72)]
def pine(name, H, R, seed, low=False, step=.72, per=6, bare=.17, green=(1, 1, 1)):
    m = M(name); rr = random.Random(seed); r0 = .10*R+.01; lean = V(rr.uniform(-.25, .25), 0, rr.uniform(-.25, .25)); ax = lambda u: V(lean[0]*u*u, H*u, lean[2]*u*u); at = lambda u: R*max(0, 1-u)**.80+.16
    nr = lambda p: unit(V(p[0], .30*R*(.35+.65*p[1]/H), p[2])+V(0, .16*R, 0)); far = lambda p: lerp(.74, 1, ss(.1, .75, p[1]/H)); near = lambda p: lerp(.70, 1, ss(.10, .80, math.hypot(p[0], p[2])/(at(min(1, p[1]/H))+.1)))*lerp(.86, 1, ss(.05, .6, p[1]/H))
    m.limb([ax(u) for u in ((0, .24) if low else (0, .035, .15, .34))], (r0, r0*.40) if low else (r0*1.28, r0, r0*.72, r0*.30), 3 if low else 7, (112, 92, 76), (84, 78, 66), a0=.6, a1=.40)
    k_ = 1 if low else .84; W = R*2.17*k_; T = H*1.053*(1 if low else .97) # the photograph is 5.9 x 11.8 m, the tree in it 11.2 m high and 2.72 m to every side
    for k in range(3 if low else 2):
        a = seed+k*PI/(3 if low else 2); q = (V(0, 0, 0), V(lean[0], T, lean[2]), V(cos(a), 0, sin(a))*W, PINE)
        if low: m.card(*q, srgb(.88, .89, .82), nr, far, sway=(SW, .09))
        else: m.card(*q, srgb(.80, .82, .74), nr, lambda p: far(p)*.84, sway=(SW, .09)) # what one sees between the boughs: more boughs, in their shade. Never black
    for n, (y, a, l, e, roll) in enumerate(boughs(H, R, seed, step, per, bare)):
        if low and (n % 5 or y > H*.86): continue # from far away the same tree with a fifth of its boughs, wider ones: enough to break the outline and the flat sheets. Beyond 85 m props.ts leaves them out
        l_, u0, v0, u1, v1 = BOUGH[(n*7+seed) % 3]; vm = (v0+v1)/2; d = V(cos(a)*cos(e), sin(e), sin(a)*cos(e)); x = unit(np.cross(V(0, 1, 0), d)); z = np.cross(d, x); x, z = x*cos(roll)+z*sin(roll), z*cos(roll)-x*sin(roll); b = ax(y/H); tip = b+d*l*1.04-V(0, .05*l, 0); w = l*.27*rr.uniform(.92, 1.12); f = rr.uniform(.42, .72); tint = FIR[(n*5+seed) % 3]; flip = n % 2; young = lerp(.92, 1, y/H)
        tint = tuple(min(255, int(c*young*k)) for c, k in zip(tint, green)) # every size of fir has a green of its own
        if low: # one sheet, not folded
            w *= 1.35; q = ((b-x*w, u0, v0, .05), (tip-x*w, u1, v0, .24), (tip+x*w, u1, v1, .24), (b+x*w, u0, v1, .05)); i = [m.v(p, nr(p), tint, near(p), CUTOUT, .30, s_, (255, 255, 255), l_, (u, v)) for p, u, v, s_ in q]; m.tri(i[0], i[1], i[2], i[0], i[2], i[3], i[2], i[1], i[0], i[3], i[2], i[0]); continue
        for sg in (-1, 1): # one half of the roof, seen from both sides
            o = (x*sg*cos(f)-z*sin(f))*w; ve = v1 if (sg > 0) != flip else v0; q = ((b, u0, vm, .05), (tip, u1, vm, .24), (tip+o, u1, ve, .28), (b+o, u0, ve, .08)); i = [m.v(p, nr(p), tint, near(p), CUTOUT, .30, s_, (255, 255, 255), l_, (u, v)) for p, u, v, s_ in q]; m.tri(i[0], i[1], i[2], i[0], i[2], i[3], i[2], i[1], i[0], i[3], i[2], i[0])
    return m
for k, H, R, sd, gr in (('a', 11.2, 2.72, 3, (1, 1, 1)), ('b', 7.7, 2.3, 11, (1.16, 1.12, .92)), ('c', 14.9, 3.0, 21, (.84, .92, .98))): done(pine('na_pine_'+k, H, R, sd, green=gr)); done(pine(f'na_pine_{k}_lo', H, R, sd, True, green=gr))

# ------------------------------------------------------------------ palm: a date palm, trunk of old leaf bases, thirty arching fronds
def palm(low):
    H = 7.75; P = lambda y: V(.75*(y/H)**2, y, .12*sin(y*.5)); rr = random.Random(5); top = P(H); K = [M(f'na_palm_k{k}') for k in range(4)]; whole = M('na_palm_lo'); g = lambda k: whole if low else K[k]
    TC, TC2 = (116, 103, 88), (84, 74, 60); n = 3 if low else 9; ys = [H*i/n for i in range(n+1)]
    if low: whole.limb([P(y) for y in ys], [.29, .235, .215, .24], 5, TC, TC2, a0=.7)
    else:
        rad = lambda y: lerp(.30, .20, ss(0, 4, y))+.05*ss(1, 0, y)+(.10*ss(6.6, 7.5, y)); K[0].limb([(0, -.05, 0), (0, .10, 0), (0, .10, 0), (0, .13, 0)], [.56, .56, .54, .3], 10, (168, 163, 152), (120, 116, 108), CONCRETE, .8, .9, 2.); K[0].limb([P(0), P(.45), P(1.1)], [rad(0), rad(.45), rad(1.1)], 8, TC, TC2, a0=.5, a1=.95, tile=1.1)
        K[1].limb([P(y) for y in (1.1, 2.4, 3.8, 5.0)], [rad(y) for y in (1.1, 2.4, 3.8, 5.0)], 8, TC, TC2, a0=.95, a1=.95, tile=1.1); K[2].limb([P(y) for y in (5.0, 6.2, 6.9, 7.4, H+.05)], [rad(5), rad(6.2), rad(6.9), .33, .10], 8, TC, TC2, a0=.95, a1=.6, tile=.8)
    c = top+V(0, -.35, 0); nr, sh0 = round_(c, 3.6, .75); N = 20 if low else 42
    for k in range(N):
        u = (k+.5)/N; a = k*2.39996; e = lerp(1.18, -.78, u**.86)+rr.uniform(-.08, .08); L = lerp(2.9, 3.9, ss(0, .5, u))*rr.uniform(.92, 1.06)*(1.06 if low else 1); d = V(cos(a)*cos(e), sin(e), sin(a)*cos(e)); x = unit(np.cross(V(0, 1, 0), d)); z = np.cross(d, x); q = rr.choice((-1, 1))*rr.uniform(.12, .95); upv = z*cos(q)+x*sin(q); h = L*.5
        dead = u > .90 and not low; tint = srgb(1.0, .62, .55) if dead else [srgb(.82, .86, .72), srgb(.68, .74, .62), srgb(1, .92, .70)][k % 3]; l, u0, v0, u1, v1 = FROND[k % 2]; w = .46 # the stem sits at .54 of the height of the picture
        base = top+V(0, -.12, 0)+d*(L*.5+.05)-upv*h*.54; m = g(2+k % 2); sh = lambda p: (lerp(.42, 1, ss(.3, 2.2, np.linalg.norm(p-top)))*lerp(.62, 1, ss(-2.5, .6, p[1]-top[1])))
        # corners: stem side sways little, tip side much. Written out because card() sways by height
        i = [m.v(p, nr(p), tint, sh(p), CUTOUT, .5, s_, (255, 255, 255), l, uv) for p, s_, uv in ((base-d*L*.5, .04, (u0, v0)), (base+d*L*.5, .42, (u1, v0)), (base+d*L*.5+upv*h, .42, (u1, v1)), (base-d*L*.5+upv*h, .04, (u0, v1)))]; m.tri(i[0], i[1], i[2], i[0], i[2], i[3], i[2], i[1], i[0], i[3], i[2], i[0]); void = w
    if low: done(whole); return
    m = M('na_palm'); m.meta = {'k': 4}; [m.add(k) for k in K]; done(m); [done(k, True) for k in K]
palm(False); palm(True)

# ------------------------------------------------------------------ street tree
LEAF = [srgb(.86, .86, .98), srgb(.75, .78, .94), srgb(.95, .87, .78), srgb(.67, .73, .88)]; OAKT = [srgb(1., .98, .95), srgb(.86, .92, .98), srgb(1., .92, .80)]
# seven heads of leaves of different size round three limbs: an uneven outline with sky between the lower ones, not a ball on a stick. (middle, radius, squashed)
LOBES = [((1.18, 3.95, .42), 1.12, .80), ((-1.12, 4.12, -.52), 1.18, .82), ((.20, 4.35, -1.18), 1.05, .82), ((-.42, 4.45, 1.08), 1.12, .85), ((.72, 5.35, -.18), 1.18, .88), ((-.52, 5.55, .10), 1.20, .88), ((.08, 6.28, .05), .98, .92)]
def tree(low, name='na_tree', seed=9, wild=False):
    """A lime tree. Its leaves are sprays with holes between them (sprays.py): many small fans that start inside a head and lean every way, so that one sees leaves, gaps and twigs from 5 m and a soft uneven crown from 60 m. No dark lump
    inside: the few pictures of a whole crown in the middle only stop the sky from showing through everywhere, and are nearly as light as the rest."""
    rr = random.Random(seed); K = [M(f'{name}_k{k}') for k in range(5)]; whole = M(name+'_lo'); g = lambda k: whole if low else K[k]; BC, BC2 = (112, 98, 84), (86, 84, 68)
    if low: whole.limb([(0, 0, 0), (0, 2.6, 0), (0, 4.4, 0)], [.21, .15, .06], 4, BC, BC2, a0=.6, a1=.5)
    else: # square of gravel in the pavement with a steel edge, trunk, three limbs
        for p, q, h, col, lay in () if wild else ((.66, .66, .10, (92, 92, 90), CONCRETE), (.58, .58, .115, (120, 108, 92), SOIL)):
            i = [K[0].v(V(x*p, h, z*q), (0, 1, 0), col, .8, MATTE, .2, 0, (70, 66, 60), lay, (x*p/2, z*q/2)) for x, z in ((-1, 1), (1, 1), (1, -1), (-1, -1))]; K[0].tri(i[0], i[1], i[2], i[0], i[2], i[3])
            if h < .11:
                for (x0, z0), (x1, z1) in zip(((-1, 1), (1, 1), (1, -1), (-1, -1)), ((1, 1), (1, -1), (-1, -1), (-1, 1))): n = ((x0+x1)/2, 0, (z0+z1)/2); i = [K[0].v(V(x*p, y, z*q), n, col, .7, MATTE, .2, 0, (70, 66, 60), CONCRETE, (t, y)) for x, y, z, t in ((x0, 0, z0, 0), (x1, 0, z1, .6), (x1, h, z1, .6), (x0, h, z0, 0))]; K[0].tri(i[0], i[1], i[2], i[0], i[2], i[3])
        K[0].limb([(0, .08, 0), (0, .3, 0), (0, .8, 0)], [.27, .22, .20], 6, BC, BC2, a0=.5, a1=.9, tile=1.); K[1].limb([(0, .8, 0), (.02, 1.8, 0), (0, 2.65, .02)], [.20, .175, .15], 6, BC, BC2, a0=.9, a1=.75, tile=1.)
        for e, r in (((1.05, 3.95, .36), .10), ((-1.0, 4.1, -.42), .10), ((.05, 5.6, .06), .11)): K[1].limb([(0, 2.55, 0), (e[0]*.42, lerp(2.55, e[1], .5), e[2]*.42), e], [r*1.1, r*.8, r*.4], 4, BC, BC2, a0=.7, a1=.5)
    mid = V(0, 4.85, 0); nw, s1 = round_(mid, 2.6, .25); tone = srgb(.50, .53, .66) if wild else srgb(.74, .72, .82)
    for j, (c, r, flat) in enumerate(LOBES):
        m = g(2+j % 3); C = V(*c)*(V(1.12, .93, 1.12) if wild else 1); r *= 1.12 if wild else 1; nr, s0 = round_(c, r, .30); nn = lambda p: unit(nr(p)*.5+nw(p)*.5); sh = lambda p: lerp(.70, 1, .4*s0(p)+.6*s1(p)); squash = V(1, flat, 1)
        a = j*1.7; w = r*(2.3 if low else 1.75); h = w*flat # beyond 85 m props.ts draws the largest shapes only: then these seven have to make one uneven crown by themselves, so in the far version they overlap. One picture of a whole crown makes a lollipop
        m.card(C-V(0, h*.5, 0), V(0, h, 0), V(cos(a), 0, sin(a))*w, CROWN, tone, nn, lambda p: sh(p)*.88, sway=(.05, .14))
        N = (5 if wild else 7) if low else 12 if wild else 14
        for k, d in enumerate(sphere(N, rr, -.75)):
            pic, t = (OAK, OAKT) if (k+j) % 4 == 3 or wild and k % 3 else (BROAD, LEAF); lean = unit(d+V(rr.uniform(-.55, .55), rr.uniform(-.15, .55), rr.uniform(-.55, .55)))
            L = r*(rr.uniform(1.05, 1.3) if low else rr.uniform(.82, 1.08)); start = r*(.05 if low else rr.uniform(.16, .42)); m.fan(C+d*squash*start, lean*L, side_of(lean, rr, L*rr.uniform(1.05, 1.3)), pic, t[(k*3+j) % len(t)], nn, sh, sway=(.05, .14) if low else (.05, .26))
    if low: done(whole); return
    m = M(name); m.meta = {'k': 5}; [m.add(k) for k in K]; done(m); [done(k, True) for k in K]
tree(False); tree(True)

# ------------------------------------------------------------------ country trees of the coast: a holm oak (the street tree without its bed, broader, lower and darker) and a cypress
tree(False, 'na_oak', 23, True); tree(True, 'na_oak', 23, True)
def cypress(low):
    """A dark green flame 9 m high: sprays that stand up steeply round the stem, the longest in the lower third."""
    rr = random.Random(6); K = [M(f'na_cypress_k{k}') for k in range(3)]; whole = M('na_cypress_lo'); g = lambda k: whole if low else K[k]; H = 9.2; wide = lambda y: .98*min(1, .45+y/2.2)*(1-max(0, y-2.4)/(H-2.4))**.72+.06; T = [srgb(.50, .64, .66), srgb(.43, .58, .62), srgb(.60, .70, .62)]
    g(0).limb([(0, -.1, 0), (0, 1.1, 0), (0, H*.8, 0)] if not low else [(0, -.1, 0), (0, H*.7, 0)], [.19, .13, .03] if not low else [.17, .04], 3 if low else 6, (104, 92, 80), (80, 76, 64), a0=.5, a1=.5)
    if low: [whole.card(V(0, .1, 0), V(0, 8.9, 0), V(cos(a), 0, sin(a))*2.0, CROWN, srgb(.40, .48, .56), lambda p: unit(V(p[0], .22, p[2])), lambda p: lerp(.7, 1, ss(0, 3, p[1])), sway=(SW, .10)) for a in (.3, .3+PI/2)]
    n = 14 if low else 72; nr = lambda p: unit(V(p[0], .22, p[2])); sh = lambda p: lerp(.62, 1, ss(.1, .9, math.hypot(p[0], p[2])/wide(min(H-.2, max(0, p[1])))))*lerp(.72, 1, ss(0, 3, p[1]))
    for k in range(n):
        u = (k+.5)/n; y = lerp(.25, H-1.15, u**1.12); a = k*2.39996; w = wide(y); out = V(cos(a), 0, sin(a)); up = unit(V(0, 1, 0)+out*rr.uniform(.16, .34)); L = (1.7 if low else 1.02)*rr.uniform(.85, 1.15)*(.72+.4*w); x = unit(np.cross(up, out)); q = rr.uniform(-.5, .5)
        g(k*3//n).fan(out*w*rr.uniform(.30, .52)+V(0, y-.25, 0), up*L, unit(x*cos(q)+out*sin(q))*L*(1.05 if low else .78), OAK, T[k % 3], nr, sh, sway=(.02, .10))
    if low: done(whole); return
    m = M('na_cypress'); m.meta = {'k': 3}; [m.add(k) for k in K]; done(m); [done(k, True) for k in K]
cypress(False); cypress(True)

# ------------------------------------------------------------------ bush: an oleander, as along every road in the south
def bush(low):
    rr = random.Random(4); K = [M(f'na_bush_k{k}') for k in range(3)]; whole = M('na_bush_lo'); g = lambda k: whole if low else K[k]; c = V(0, .35, 0); nr, sh = round_(c, 1.25, .5, 1.2); tone = srgb(.66, .64, .74)
    for k in range(3 if low else 5):
        a = .3+k*PI/(3 if low else 5)*1.03; w = (2.5, 2.1, 2.25, 1.9, 2.3)[k]*(1.02 if low else .97); lx, lz = (0, 0) if low else (rr.uniform(-.25, .25), rr.uniform(-.25, .25)); g(k % 3).card(V((-.14, .18, 0, .1, -.2)[k], -.05, (0, 0, 0, .12, -.1)[k]), V(lx, 1.32*(1, .92, 1, .84, .9)[k], lz), V(cos(a), 0, sin(a)*.86)*w, SHRUB, tone, nr, sh, sway=(SW, .16))
    if low: done(whole); return
    for k, d in enumerate(sphere(7, rr, .25)):
        e = V(d[0]*.95, d[1]*.72+.10, d[2]*.72); L = np.linalg.norm(e)*.8; b = e*.36; b[1] = max(b[1], .12); K[k % 3].card(b, unit(e)*L, side_of(unit(e), rr, L*1.05), FLOWER if k % 3 else OAK, srgb(.7, .82, .8) if k % 3 else OAKT[k % 3], nr, sh, sway=(.03, .22))
    m = M('na_bush'); m.meta = {'k': 3}; [m.add(k) for k in K]; done(m); [done(k, True) for k in K]
bush(False); bush(True)

# ------------------------------------------------------------------ rocks: broken along their beds, textured from the side one looks at
def ico(n):
    t = (1+5**.5)/2; P = [unit(V(*p)) for p in ((-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1))]; F = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    for _ in range(n):
        mid = {}; G = []
        def h(a, b):
            k = (min(a, b), max(a, b))
            if k not in mid: P.append(unit(P[a]+P[b])); mid[k] = len(P)-1
            return mid[k]
        for a, b, c in F: x, y, z = h(a, b), h(b, c), h(c, a); G += [(a, x, z), (x, b, y), (z, y, c), (x, y, z)]
        F = G
    return P, F
def rock(name, S, seed, n, col=(134, 125, 112), col2=(166, 155, 137)):
    rr = random.Random(seed); m = M(name); P, F = ico(n); Q = []; cuts = [(unit(V(cos(a), rr.uniform(-.25, .55), sin(a))), rr.uniform(.66, .88)) for a in [k*2.39996+rr.uniform(-.5, .5) for k in range(9)]]+[(unit(V(rr.uniform(-.35, .35), 1, rr.uniform(-.35, .35))), .72), (unit(V(rr.uniform(-1, 1), .8, rr.uniform(-1, 1))), .8)]
    for p in P:
        r = 1.0
        for d, k in cuts: q = float(np.dot(p, d)); r = min(r, k/q) if q > .05 else r
        r *= 1+.07*sin(p[1]*7+seed)*cos(p[0]*4)+.06*sin(p[0]*6.3+p[2]*5.1+seed*2)+.03*sin(p[2]*13+p[1]*11); Q.append(p*r*V(*S))
    lo = -.42*S[1]; Q = [V(q[0], max(q[1], lo), q[2])+V(0, S[1]*.35, 0) for q in Q]
    for f in F:
        a, b, c = (Q[i] for i in f); nf = np.cross(b-a, c-a); 
        if np.linalg.norm(nf) < 1e-5: continue
        nf = unit(nf); ax = 0 if abs(nf[0]) > max(abs(nf[1])*.9, abs(nf[2])) else 1 if abs(nf[1]) > abs(nf[2]) else 2; i = []
        for k in f: p = Q[k]; uv = (p[2], p[1]) if ax == 0 else (p[0], p[2]) if ax == 1 else (p[0], p[1]); i.append(m.v(p, nf*.7+unit(p-V(0, S[1]*.2, 0))*.3, col, lerp(.42, 1, ss(-.1, .75, p[1]/S[1])), MATTE, .08, 0, col2, ROCK, (uv[0]/3.1+seed*.37, uv[1]/3.1)))
        m.tri(*i)
    return m
for k, S, sd in (('a', (1.62, 1.25, 1.30), 4), ('b', (1.42, 1.42, 1.18), 17)): done(rock('na_rock_'+k, S, sd, 2)); done(rock(f'na_rock_{k}_lo', S, sd, 1))

if __name__ == '__main__': write_pack(sys.argv[1], items)
