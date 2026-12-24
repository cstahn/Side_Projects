"""Models for the Wreckline, Reservoir Hill and the horizon: pines, rocks, observatory, ships, buoy, dam gate house.
Usage: tools/lock.sh /opt/bvenv/bin/python tools/blender/map_ring.py public/assets/map_ring.bin
Names start with 'ri_'. Front faces -z, foot at y = 0 (ships: water line at y = 0)."""
import sys, os, math, random; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wl import *
LAY = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'textures', 'layers.json')))
LI = lambda n: LAY[n]['index']
PI = math.pi; cos = math.cos; sin = math.sin; S = Style; out = []
def glow(c, k=.7): return S(c, GLOW, .5, k)
CONC = S('#9a978e', MATTE, .12); DARK = S('#2e3133', MATTE, .35); STEEL = S('#83878a', METAL, .5); WHITE = S('#cfccc4', MATTE, .35); BARK = S('#5c4b3c', MATTE, .04, smooth=60)
RED = glow('#ff3b30', .95); WARM = glow('#ffcf8a', .6); COOL = glow('#cfe4ff', .7); CYAN = glow('#ffe2bd', .45); SOD = glow('#ffd9a8', .6)
def done(m, **k): r = m.finish(**{**dict(rays=20, dist=1.6), **k}); out.append(r); print(f'{m.name:16s} {m.tris():4d} tris')

# ------------------------------------------------ pines: stacked ragged skirts, solid, so they cost no transparency
def skirt(m, r, h, y, seg, seed, col, tipcol, x=0, z=0):
    rn = random.Random(seed); a0 = rn.uniform(0, 1); top = Vector((x + rn.uniform(-.1, .1), y + h, z + rn.uniform(-.1, .1))); pts = []
    for i in range(seg * 2):
        a = a0 + PI * i / seg; k = (1 if i % 2 == 0 else .66) * rn.uniform(.88, 1.1); pts.append(Vector((x + cos(a) * r * k, y - (r * .16 if i % 2 == 0 else -r * .06) + rn.uniform(-.08, .08) * r, z + sin(a) * r * k)))
    n = len(pts); a, b = S(col, MATTE, .05, smooth=25), S(tipcol, MATTE, .05, smooth=25)
    for i in range(n): m.poly([pts[(i + 1) % n], pts[i], top], a if i % 4 < 2 else b)
    m.poly([Vector((p.x * .98, p.y + .02, p.z * .98)) for p in pts], S('#22504a', MATTE, 0)) # the underside: dark green, not black. You see it when the tree falls over your car
def pine(name, H, R, tiers, seg, seed, cols, low=False):
    m = Mesh(name); m.cyl(R * .13, H * .3, BARK, r2=R * .09, seg=4 if low else 6, caps=False)
    for t in range(tiers):
        u = t / tiers; r = R * (1 - u) ** .85 * (1 if t else .92); y = H * (.16 + .74 * u ** .92); h = H * (.42 if t < tiers - 1 else .3) * (1 - u * .35); skirt(m, r, min(h, H - y), y, seg, seed + t, cols[t % len(cols)], cols[(t + 1) % len(cols)])
    done(m, dist=1.2, strength=.8)
G1 = ['#2f6258', '#3a7568', '#2a564e']; G2 = ['#357064', '#437a62', '#2f5c52']
pine('ri_pine_a', 11.5, 2.7, 5, 6, 3, G1); pine('ri_pine_a_lo', 11.5, 2.7, 3, 3, 3, G1, True)
pine('ri_pine_b', 8.2, 2.5, 4, 6, 11, G2); pine('ri_pine_b_lo', 8.2, 2.5, 2, 3, 11, G2, True)
pine('ri_pine_c', 15, 3.0, 6, 6, 21, G1); pine('ri_pine_c_lo', 15, 3.0, 3, 3, 21, G1, True)

# ------------------------------------------------ rocks: scans from Poly Haven (CC0), see boulder() in map_redrock.py, in the grey brown of the coast
sys.argv, keep_ = [sys.argv[0]], sys.argv
import map_redrock as RR
sys.argv = keep_
RR.STRATA[:] = [(3.1, '#8c8171', '#aa9d87'), (2.2, '#7a6f60', '#9a8d78'), (3.6, '#968a78', '#b5a891')]; RR.ROUND = sum(l[0] for l in RR.STRATA)
for k, (sx, sy, sz, asset) in dict(a=(3.4, 2.1, 2.6, 'namaqualand_boulder_04'), b=(2.3, 2.9, 2.4, 'namaqualand_boulder_06')).items():
    for low in (False, True): RR.K.LOW = low; m = RR.PM(f'ri_rock_{k}' + ('_lo' if low else '')); m.kept = []; RR.boulder(asset, (sx, sy, sz), 120, 4)(m); done(m, dist=.8)
RR.K.LOW = False

# ------------------------------------------------ observatory: drum, dome with an open slit, telescope, ring of light
def observatory(name, low):
    m = Mesh(name); R = 9; seg = 12 if low else 24; H = 6.4
    m.cyl(R + 1.4, .8, CONC, seg=seg, caps=True); m.cyl(R, H, S('#b5afa2', MATTE, .15), y=.8, seg=seg, caps=False)
    for i in range(seg // 2 if low else 12):
        a = 2 * PI * i / (seg // 2 if low else 12); m.box(.9, H, .9, WHITE, x=cos(a) * R, z=sin(a) * R, y=.8, ry=-a)
        if not low or i % 2 == 0: m.box(.2, 2.6, 1.5, WARM, x=cos(a + PI / 12) * (R + .02), z=sin(a + PI / 12) * (R + .02), y=2.4, ry=-a - PI / 12)
    m.cyl(R + .7, .7, WHITE, y=H + .8, seg=seg); m.cyl(R + .76, .18, CYAN, y=H + .62, seg=seg, caps=False)
    y0 = H + 1.5; nu, nv = (12, 4) if low else (28, 9); half = .22   # dome with a slit that looks up over the city (-x)
    dome = S('#a4a8aa', METAL, .58, smooth=50)
    def fn(u, v): a = u * 2 * PI; e = v * PI / 2; return (cos(a) * cos(e) * (R - .3), y0 + sin(e) * (R - .3), sin(a) * cos(e) * (R - .3))
    m.grid(fn, nu, nv, dome, flip=False, hole=lambda c: c.x < 0 and abs(c.z) < 1.7 and c.y < y0 + R * .93)
    for s in (-1, 1): m.tube([(-cos(e) * (R - .1), y0 + sin(e) * (R - .1), s * 1.75) for e in [i * PI / 2 / (4 if low else 8) for i in range((4 if low else 8) + 1)]], .2, WHITE, seg=4)
    m.box(R * 1.1, .1, 5, DARK, y=y0 + .2, x=-R * .2)
    m.at(-2.6, y0 + 3.6, 0, rz=.62); m.cyl(1.15, 7.5, S('#c9ccce', METAL, .6), seg=8 if low else 14, axis='x', x=-2.5); m.cyl(1.3, .5, CYAN, seg=8 if low else 14, axis='x', x=-6.3, caps=False); m.cyl(1.0, .1, S('#223a5c', GLASS, 1), seg=8, axis='x', x=-6.4); m.pop()
    m.box(3.4, 3.4, 1.6, WHITE, z=-R - .4, y=.8); m.box(2.2, 2.5, .3, WARM, z=-R - 1.2, y=.8); m.box(.5, .5, .5, RED, y=y0 + R - .2)
    done(m, dist=2.2)
observatory('ri_dome', False); observatory('ri_dome_lo', True)

# ------------------------------------------------ dam gate house
m = Mesh('ri_gatehouse'); m.box(7, 5.2, 6, CONC, bevel=.25); m.box(7.8, .7, 6.8, DARK, y=5.2, bevel=.1)
for x in (-2.2, 0, 2.2): m.box(1.3, 1.5, .1, WARM, x=x, y=2.2, z=-3.02); m.box(1.3, 1.5, .1, WARM, x=x, y=2.2, z=3.02)
for x in (-2.6, 2.6): m.cyl(.7, 1.6, STEEL, x=x, y=5.9, z=0, seg=10, axis='y')
m.tube([(0, 5.9, 0), (0, 10.4, 0)], .12, STEEL); m.box(.4, .4, .4, RED, y=10.4); m.box(6.9, .16, .12, SOD, y=5.05, z=-3.45); m.box(6.9, .16, .12, SOD, y=5.05, z=3.45); done(m)

# ------------------------------------------------ ships and buoy, only ever seen across the water
def ship():
    m = Mesh('ri_ship'); rn = random.Random(7); L, B, H = 150, 22, 13
    hull = [(-L / 2, 0), (L / 2 - 14, 0), (L / 2, H + 3), (-L / 2 + 2, H)]
    m.extrude([(z, y) for z, y in [(-L / 2, H + 4), (-L / 2 + 14, H), (L / 2 - 4, H), (L / 2, H - 1), (L / 2 - 3, -1), (-L / 2 + 9, -1)]], B, S('#2f3a44', MATTE, .4), axis='x'); m.box(B + .2, 1.6, L - 16, S('#7c3a30', MATTE, .3), y=-1.1, z=-3)
    cs = ['#94442f', '#2f6272', '#a47a34', '#3f4f78', '#4a6e54', '#8a8c88', '#6a3328']
    for i in range(9):
        z = -L / 2 + 24 + i * 11.6
        for c in range(4):
            n = rn.randint(2, 5); k = max(1, n // 2)   # two blocks of colour per stack: more cannot be told apart across the water
            for h0, h1 in ((0, k), (k, n)): m.box(5, (h1 - h0) * 4.7 - .1, 10.8, S(rn.choice(cs), MATTE, .3), x=(c - 1.5) * 5.3, y=H + h0 * 4.7, z=z, skip=('-y',) if h1 == n else ('-y', '+y'))
    m.box(B - 2, 22, 10, S('#cdcac2', MATTE, .3), y=H, z=L / 2 - 18)
    for k in range(4):
        for s in (-1, 1): m.box(B - 5, 1.2, .2, WARM, y=H + 5 + k * 4, z=L / 2 - 18 + s * 5.1, skip=('-y', '+y', '-x', '+x'))
        for s in (-1, 1): m.box(.2, 1.2, 7, WARM, x=s * (B / 2 - .95), y=H + 5 + k * 4, z=L / 2 - 18, skip=('-y', '+y', '-z', '+z'))
    m.box(B + 4, 1.8, 5, COOL, y=H + 21, z=L / 2 - 20); m.cyl(1.8, 7, S('#94442f', MATTE, .3), y=H + 22, z=L / 2 - 14, seg=8)
    for z in (-L / 2 + 8, L / 2 - 20): m.tube([(0, H, z), (0, H + (24 if z < 0 else 34), z)], .4, STEEL, seg=4); m.box(1.6, 1.6, 1.6, COOL if z < 0 else RED, y=H + (24 if z < 0 else 34), z=z)
    done(m, rays=12, dist=8)
def liner():
    m = Mesh('ri_liner'); L, B = 120, 20; m.extrude([(z, y) for z, y in [(-L / 2 - 6, 12), (L / 2, 11), (L / 2 - 2, -1), (-L / 2 + 6, -1)]], B, S('#d6d4cd', MATTE, .4), axis='x')
    for k in range(5):
        l = 96 - k * 11; y = 11 + k * 4; m.box(B - 2 - k * 1.2, 4, l, S('#d2cfc7', MATTE, .3), y=y, z=k * 2, skip=('-y',))
        for s in (-1, 1): m.box(.2, 1.5, l - 4, WARM if k % 2 else glow('#ffe2b0', .5), x=s * (B / 2 - .95 - k * .6), y=y + 1.2, z=k * 2)
    for s in (-1, 1): m.box(.2, 1.1, L - 6, S('#2f4a63', MATTE, .4), x=s * (B / 2 + .02), y=8.6)
    m.cyl(3, 10, S('#2f4a63', MATTE, .4), y=31, z=14, seg=10, r2=2.4); m.box(1.5, 1.5, 1.5, RED, y=41, z=14); m.tube([(0, 11, -L / 2), (0, 36, -10), (0, 38, 30), (0, 13, L / 2 - 4)], .35, WARM, seg=3); done(m, rays=12, dist=8)
ship(); liner()
m = Mesh('ri_buoy'); m.cyl(1.5, 1.2, S('#a83a2c', MATTE, .4), y=-.4, seg=10); m.cyl(.9, 3.2, S('#a83a2c', MATTE, .4), y=.8, r2=.35, seg=6); m.box(.7, .8, .7, RED, y=4); done(m)
m = Mesh('ri_sail'); m.extrude([(-4.4, 1.5), (3.6, 1.2), (3.2, -.4), (-3, -.4)], 2.4, S('#dcdad2', MATTE, .4), axis='x', bevel=.2); m.tube([(0, 1, -.4), (0, 12, -.4)], .1, STEEL, seg=4); m.poly([(0, 1.8, -.6), (0, 11.6, -.5), (0, 1.8, -4)], S('#d8d5ca', MATTE, .1)); m.poly([(0, 1.8, -4), (0, 11.6, -.5), (0, 1.8, -.6)], S('#d8d5ca', MATTE, .1)); m.poly([(0, 1.8, 0), (0, 11.2, -.2), (0, 1.8, 3.6)], S('#b04a3c', MATTE, .1)); m.poly([(0, 1.8, 3.6), (0, 11.2, -.2), (0, 1.8, 0)], S('#b04a3c', MATTE, .1)); m.box(.4, .4, .4, WARM, y=12); done(m)

write_pack(sys.argv[1], out)
