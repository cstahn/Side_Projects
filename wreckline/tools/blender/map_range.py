"""THE RED RANGE behind the map.
  tools/lock.sh node tools/land-heights.mjs /tmp/land.bin                                (the finished land, 4 m grid)
  tools/lock.sh /opt/bvenv/bin/python tools/blender/map_range.py /tmp/land.bin public/assets/map_range.bin      (a name that ends in .png gives a quick picture of the shape instead)
Writes rg_range_0..2: the mountains north and east of the end of the map, one piece each for north-west, north-east and east. src/world/range.ts draws them; the land of the game (terrain.ts) stops being drawn where they begin.

How: an 8 m grid over everything outside the end of the map (LINE in src/world/districts/edge.ts). The ground rises along two chains with gaps in them, water cuts valleys into it, soft beds slip and hard beds stand
as cliffs (range.c). Whatever nobody can see from the map is thrown away, the rest is thinned out to a few thousand triangles, which keeps edges where the rock has edges.
Corners carry: normal and shade of the fine grid (aCol.a), colour of the ground (aCol) and of the rock (aCol2), aMat = how high the land stands before the morning, noon and evening sun, how red; uv = height in the pile of beds, metres outside the map."""
import sys, os, re, json, math, ctypes, subprocess, tempfile; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy.ndimage import gaussian_filter, binary_closing, binary_dilation, map_coordinates
HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(HERE, '..', '..', 'src', 'world', 'districts')
SO = os.path.join(tempfile.gettempdir(), f'wl-range{int(os.path.getmtime(HERE+"/range.c"))}.so')
if not os.path.exists(SO): subprocess.check_call(['gcc', '-O3', '-march=native', '-ffast-math', '-shared', '-fPIC', '-o', SO, HERE+'/range.c', '-lm'])
C = ctypes.CDLL(SO); F = ctypes.c_float; fp = lambda a: a.ctypes.data_as(ctypes.c_void_p)
ss = lambda a, b, x: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a), 0, 1))
LINE = np.array([[float(a), float(b)] for a, b in re.findall(r'\[(-?\d+), (-?\d+)\]', open(SRC+'/edge.ts').read().split('const LINE')[1].split('.map(')[0])])
DX, X0, Z0 = 8.0, -1904.0, -2264.0; NX, NZ = 477, 408; X, Z = np.meshgrid(X0+DX*np.arange(NX), Z0+DX*np.arange(NZ))

def outside(X, Z):
    """Metres outside the end of the map and metres along it."""
    d = np.full(X.shape, 1e9); side = np.zeros(X.shape); s = np.zeros(X.shape); L = 0
    for a, b in zip(LINE, LINE[1:]):
        e = b-a; l = np.hypot(*e); t = np.clip(((X-a[0])*e[0]+(Z-a[1])*e[1])/l**2, 0, 1); q = np.hypot(X-a[0]-e[0]*t, Z-a[1]-e[1]*t); m = q < d; d = np.where(m, q, d); side = np.where(m, np.where(e[0]*(Z-a[1])-e[1]*(X-a[0]) < 0, 1, -1), side); s = np.where(m, L+l*t, s); L += l
    return d*side, s
def vnoise(x, y, seed):
    i, j = np.floor(x).astype(int), np.floor(y).astype(int); u, v = x-i, y-j; u, v = u*u*u*(u*(u*6-15)+10), v*v*v*(v*(v*6-15)+10)
    def h(a, b): q = (a*374761393+b*668265263+seed*1274126177) & 0xffffffff; q = ((q ^ (q >> 13))*1103515245) & 0xffffffff; return ((q ^ (q >> 16)) & 0xffff)/65535.
    return ((h(i, j)*(1-u)+h(i+1, j)*u)*(1-v)+(h(i, j+1)*(1-u)+h(i+1, j+1)*u)*v)*2-1
def fbm(x, y, seed, n=4): return sum(vnoise(x*2**k+k*17.3, y*2**k-k*9.1, seed+k)*.5**k for k in range(n))/1.6

def land(path):
    n = 561; raw = open(path, 'rb').read(); return np.frombuffer(raw, '<f4', n*n).reshape(n, n).astype(float)
def at_land(H, x, z): return map_coordinates(H, [np.clip((z+1120)/4, 0, 560), np.clip((x+1120)/4, 0, 560)], order=1, mode='nearest')

START = 24.0 # the mountains take over from the land so many metres outside the line: on the shoulder of the cliff that ends the map, behind its edge as seen from below. In the east, where roads come near, only at the edge of the land's grid (x = 1120)
BEDS = np.array([24, .0, 19, 1., 27, .05, 8, .8, 25, .0, 26, 1., 16, .1], np.float32) # thickness and hardness from below
RISE = 2.7
def mountains(H):
    d, s = outside(X, Z); t = np.where(X > 0, ss(-640, -540, Z), 0); d = d*(1-t)+(START+X-1116)*t; base = at_land(H, X, Z); R = np.hypot(X, Z)
    side = ss(560, 300, Z)*np.where(X > 0, 1, ss(-470, -640, Z))*ss(2200, 1900, R)                             # where there are mountains at all, and where they have sunk to the plain
    wx, wz = X+70*fbm(X/310, Z/310, 5), Z+70*fbm(X/310+9, Z/310, 6)
    c1 = 205+75*fbm(s/430, s*0+.5, 11, 3); c2 = 600+130*fbm(s/700, s*0+.5, 21, 3)                               # two chains: how far out their crests run ...
    h1 = 40+190*ss(-.5, .7, fbm(s/290, s*0+3.5, 31, 3)*1.6); h2 = 150+190*ss(-.5, .7, fbm(s/420, s*0+7.5, 41, 3)*1.4) # ... and how high they rise. The first has gaps, through which one sees the second
    k1 = np.exp(-((d-c1)/np.where(d < c1, 105, 170))**2); k2 = np.exp(-((d-c2)/230)**2)
    top = np.maximum(h1*k1, h2*k2)*(1+.45*fbm(wx/200, wz/200, 51))+22*np.maximum(0, fbm(wx/110, wz/110, 61))
    low = 58+26*fbm(X/260, Z/260, 71); k = ss(START, 110, d); h = np.where(d < START, base, base*(1-k)+np.minimum(base, low)*k)
    fix = ((d < START) | (R > 2190) | (side < .02)).astype(np.uint8); h = np.where(side < .02, np.minimum(base, 8), h); rise = top*side*RISE*(fix == 0)
    h = (h+1.5*fbm(X/40, Z/40, 81)*(fix == 0)).astype(np.float32).copy(); soft = (np.exp(.55*fbm(X/210, Z/210, 91)+.35*fbm(X/60, Z/60, 92))).astype(np.float32); warp = (16*fbm(X/520, Z/520, 101, 2)+.035*X+.05*Z).astype(np.float32)
    C.erode(fp(h), fp(rise.astype(np.float32).copy()), fp(soft), fp(fix), fp(warp), NX, NZ, F(DX), 90, F(.85), F(.50), fp(BEDS), len(BEDS)//2, F(.70), F(3.2))
    h = np.where(fix > 0, h, np.minimum(h, gaussian_filter(h, 1.3)+13))                                            # no needles
    t, hd = BEDS[::2].astype(float), BEDS[1::2].astype(float); g = .42+hd*1.75; e = np.concatenate([[0], np.cumsum(t)]); Rn = e[-1]; g *= Rn/(g*t).sum(); f = np.concatenate([[0], np.cumsum(g*t)]); y = h+warp; q = np.floor(y/Rn); y2 = q*Rn+np.interp(y-q*Rn, e, f)-warp # hard beds stand up as cliffs, soft ones lie back
    k = np.where(fix > 0, 0, ss(START, 70, d)*(.45+.55*ss(-.5, .3, fbm(X/330, Z/330, 111, 2)))); h = (h+(y2-h)*k+fbm(X/34, Z/34, 121, 2)*2.2*k); h = np.where(fix > 0, h, np.minimum(h, gaussian_filter(h, 1.0)+8)).astype(np.float32)
    h = np.where((d > START) & (d < 80), np.maximum(h, base-.35*(d-START)-.028*(d-START)**2), h).astype(np.float32) # behind the edge of the cliff the ground falls away gently at first, whatever the water did
    # where the mountains end, in the south-east and in the west, the land of the map runs out by itself and sinks to the plain
    out = np.hypot(X-np.clip(X, -1120, 1120), Z-np.clip(Z, -1120, 1120)); t = ss(0, 480, out); sink = base*(1-t)-12*t; k = np.where(X > 0, ss(430, 520, Z), ss(-570, -490, Z)); h = (h*(1-k)+sink*k).astype(np.float32)
    return h, d, s, side, warp

def hill(h): gy, gx = np.gradient(h, DX); n = np.stack([-gx, np.ones_like(h), -gy], -1); return n/np.linalg.norm(n, axis=-1)[..., None]
EYES = [(-480, 40, 3), (-430, -320, 11), (0, -430, 19), (430, -370, 27), (560, 0, 21), (480, 350, 9), (60, 450, 5), (-370, 390, 4), (-700, -330, 9), (760, -420, 49), (800, 420, 11), (0, 60, 60), (-600, -480, 15), (-300, -580, 20), (100, -600, 25), (400, -600, 35), (-400, -760, 52), (-100, -740, 60), (200, -760, 70), (500, -740, 62), (700, -700, 50), (820, 0, 82), (900, -200, 60), (880, 200, 60), (-900, -500, 30), (-850, -700, 40), (940, 600, 12), (300, 900, 4), (-900, 500, 3), (225, -439, 24), (640, -30, 60), (500, 600, 20), (780, 640, 30), (-200, 600, 20), (-420, -560, 12), (620, -560, 45), (640, 420, 30), (90, 840, 7), (-69, 705, 5), (287, 699, 10), (600, 800, 8), (-200, 860, 6), (0, -300, 70), (300, -100, 70), (-560, -200, 40)]
def picture(h, warp, eye, yaw, fov=36, W=1100, Hh=420, sun=(.75, .62, .25)):
    """Quick look with simple light, for searching."""
    from PIL import Image
    px, pz, pd = (np.zeros((Hh, W), np.float32) for _ in range(3)); C.look(fp(h), NX, NZ, F(DX), F(X0), F(Z0), F(eye[0]), F(eye[2]), F(eye[1]), F(math.radians(yaw)), F(math.radians(fov)), W, Hh, fp(px), fp(pz), fp(pd), F(2600)); n = hill(h); q = [(pz-Z0)/DX, (px-X0)/DX]
    N = np.stack([map_coordinates(n[..., k], q, order=1, mode='nearest') for k in range(3)], -1); a = np.zeros_like(h); C.skyview(fp(h), NX, NZ, F(DX), 40, fp(a)); A = map_coordinates(a, q, order=1); s = np.array(sun)/np.linalg.norm(sun); l = np.maximum(0, N@s)[..., None]*np.array([1.5, 1.35, 1.1])+A[..., None]*np.array([.42, .5, .62]); c = np.array([.30, .20, .14])*l; f = (1-np.exp(-(pd/2400)**1.2))[..., None]; c = c*(1-f)+np.array([.55, .68, .85])*f; c = np.where(pd[..., None] > 0, c, np.array([.35, .5, .8])); return Image.fromarray((255*np.clip(c, 0, 1)**(1/2.2)).astype(np.uint8))
if __name__ == '__main__' and sys.argv[2].endswith('.png'):
    from PIL import Image
    H = land(sys.argv[1]); h, d, s, side, warp = mountains(H); print('heights', h.min(), h.max(), 'in band', np.percentile(h[(d>150)&(d<300)&(side>.9)],[5,50,95,99.5]).round()); I = [picture(h, warp, e, y, f) for e, y, f in (((-560, -230, 5), 0, 36), ((820, -120, 60), -25, 36), ((-300, -60, 5), 10, 36), ((0, 60, 60), 8, 50), ((-300, -760, 55), 20, 50), ((300, 100, 60), 60, 45))]; w, q = I[0].size; S = Image.new('RGB', (w*2, q*3)); [S.paste(im, ((i % 2)*w, (i//2)*q)) for i, im in enumerate(I)]; S.save(sys.argv[2]); sys.exit()

# ------------------------------------------------------------------ the mesh
TRIS = 9000
def horizon(h, az, far=70):
    """How high the land stands before the sun in one direction (0..1 = sine of the height), for shadows that move with the day."""
    sx, sz = math.sin(az), -math.cos(az); out = np.zeros_like(h); r = 1.0; J, I = np.mgrid[0:NZ, 0:NX].astype(float)
    while r < far: v = map_coordinates(h, [J+sz*r, I+sx*r], order=1, mode='nearest'); out = np.maximum(out, (v-h)/np.hypot(r*DX, np.maximum(0, v-h))); r *= 1.18; r += .3
    return np.clip(out, 0, 1)
def thin(P, F, tris, W=None):
    import bpy
    me = bpy.data.meshes.new('r'); me.from_pydata(P.tolist(), [], F.tolist()); ob = bpy.data.objects.new('r', me); bpy.context.collection.objects.link(ob); d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, tris/len(F)); d.use_collapse_triangulate = True
    if W is not None: g = ob.vertex_groups.new(name='w'); [g.add([i], float(w), 'REPLACE') for i, w in enumerate(W)]; d.vertex_group = 'w'; d.vertex_group_factor = 1.0 # weight 1 = may go first
    dg = bpy.context.evaluated_depsgraph_get(); dg.update(); q = ob.evaluated_get(dg).to_mesh(); q.calc_loop_triangles(); return np.array([v.co[:] for v in q.vertices]), np.array([t.vertices[:] for t in q.loop_triangles])
lin = lambda c: tuple(int(c[i:i+2], 16) for i in (1, 3, 5))
def pack_range(H):
    from map_nature import write_pack
    h, d, s, side, warp = mountains(H); n = hill(gaussian_filter(h, .5)); sky = np.zeros_like(h); C.skyview(fp(h), NX, NZ, F(DX), 45, fp(sky)); yb = h+warp
    seen = np.zeros(h.shape, np.uint8); full = np.maximum(h, 0).astype(np.float32); [C.seen_(fp(full), NX, NZ, F(DX), F(X0), F(Z0), F(x), F(y+k), F(z), fp(seen), F(4.)) for x, z, y in EYES for k in (2, 30)]
    use = binary_closing(binary_dilation(seen > 0, iterations=5), iterations=8) & (d > 8) & (h > -3) & np.where(X > 0, (Z < -540) | ((X > 1108) & (Z < 940)), (Z < -436) | ((X < -1112) & (Z < -424))); print('seen', use.mean().round(3))
    stands = ((Z < -800) | ((X > 930) & (Z < -560)) | ((X < -930) & (Z < -460))) & (outside(X, Z)[0] > 30) | (np.maximum(abs(X), abs(Z)) > 1121); g = h-1.6*(~stands) # as rangeStands() in src/world/range.ts: under the land where that is still drawn
    I = np.arange(NX*NZ).reshape(NZ, NX); q = use[:-1, :-1] & use[1:, :-1] & use[1:, 1:] & use[:-1, 1:]; a, b, c, e = (v[q] for v in (I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:])); flip = np.abs(g.ravel()[a]-g.ravel()[c]) > np.abs(g.ravel()[b]-g.ravel()[e]); T = np.concatenate([np.where(flip[:, None], np.stack([a, b, e], 1), np.stack([a, b, c], 1)), np.where(flip[:, None], np.stack([b, c, e], 1), np.stack([a, c, e], 1))])
    u, T = np.unique(T, return_inverse=True); T = T.reshape(-1, 3); P = np.stack([X.ravel()[u], g.ravel()[u], Z.ravel()[u]], 1); print(len(T), 'triangles in the fine one'); P, T = thin(P, T, TRIS)
    at = lambda f: map_coordinates(f, [(P[:, 2]-Z0)/DX, (P[:, 0]-X0)/DX], order=1, mode='nearest'); N = np.stack([at(n[..., k]) for k in range(3)], 1); N /= np.linalg.norm(N, axis=1)[:, None]
    red = np.clip(ss(-300, -640, at(Z)+.25*np.maximum(0, at(X)-500)), 0, 1); dist = at(d)
    mixc = lambda a, b: np.array(lin(a))*(1-red[:, None])+np.array(lin(b))*red[:, None]; ground, rock = mixc('#7c6c56', '#99745a'), mixc('#776a57', '#885f49')
    shade = np.stack([at(horizon(h, z)) for z in (1.95, 3.14, 4.35)], 1); ao = np.clip(at(sky), .12, 1)**1.35; items = []; mid = P[T].mean(1); part = np.where((mid[:, 0] > 760) & (mid[:, 2] > -900), 2, (mid[:, 0] > -120).astype(int)); peaks = []
    for x in range(-1500, 1700, 330): # red lamps for aircraft on the highest points
        m = (np.abs(P[:, 0]-x) < 165) & (P[:, 1] > 120); peaks += [[round(float(v), 1) for v in P[m][np.argmax(P[m][:, 1])]]] if m.any() else []
    for k in range(3):
        t = T[part == k]; v, t = np.unique(t, return_inverse=True); f = P[v][t.reshape(-1, 3)]; up = (np.cross(f[:, 1]-f[:, 0], f[:, 2]-f[:, 0])[:, 1] > 0).mean() > .5; t = t.reshape(-1, 3); t = t if up else t[:, ::-1]
        items.append(dict(name=f'rg_range_{k}', P=P[v], N=N[v], C=ground[v].astype(np.uint8), A=(ao[v]*255).astype(np.uint8), M=np.concatenate([(shade[v]*255).astype(np.uint8), (red[v, None]*255).astype(np.uint8)], 1), UV=np.stack([at(yb.astype(float))[v], dist[v]], 1).astype(np.float32), C2=np.concatenate([rock[v], np.zeros((len(v), 1))], 1).astype(np.uint8), I=t.reshape(-1), meta={'peaks': peaks} if not k else None)); print(items[-1]['name'], len(t), 'triangles', len(v), 'corners')
    write_pack(sys.argv[2], items)
if __name__ == '__main__': pack_range(land(sys.argv[1]))
