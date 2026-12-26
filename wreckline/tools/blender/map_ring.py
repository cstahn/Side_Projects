"""Models for the Wreckline, Reservoir Hill and the horizon: pines, rocks, observatory, ships, buoy, dam gate house.
Usage: tools/lock.sh /opt/bvenv/bin/python tools/blender/map_ring.py public/assets/map_ring.bin [names...]      (names: only these, to look at or for packs.py)
Names start with 'ri_'. Front faces -z, foot at y = 0 (ships: water line at y = 0)."""
import sys, os, math, random; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wl import *
LAY = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'textures', 'layers.json')))
LI = lambda n: LAY[n]['index']
ONLY = set(sys.argv[2:])
PI = math.pi; cos = math.cos; sin = math.sin; S = Style; out = []
def glow(c, k=.7): return S(c, GLOW, .5, k)
CONC = S('#9a978e', MATTE, .12); DARK = S('#2e3133', MATTE, .35); STEEL = S('#83878a', METAL, .5); WHITE = S('#cfccc4', MATTE, .35); BARK = S('#5c4b3c', MATTE, .04, smooth=60)
RED = glow('#ff3b30', .95); WARM = glow('#ffcf8a', .6); COOL = glow('#cfe4ff', .7); CYAN = glow('#ffe2bd', .45); SOD = glow('#ffd9a8', .6)
def done(m, **k):
    if ONLY and m.name not in ONLY: return
    r = m.finish(**{**dict(rays=20, dist=1.6), **k}); out.append(r); print(f'{m.name:16s} {m.tris():4d} tris')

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
for k, (sx, sy, sz, asset) in ({} if ONLY else dict(a=(3.4, 2.1, 2.6, 'namaqualand_boulder_04'), b=(2.3, 2.9, 2.4, 'namaqualand_boulder_06'))).items():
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
    """Cruise ship, 126 m: a hull with flare and sheer, six decks of cabins with balconies (their windows light up like those of a house), bridge, lifeboats, sun deck, funnel. Bow = -z."""
    m = RR.PM('ri_liner'); m.kept = []; PS, W2 = RR.K.S, '#e2e0d9'; WHT = S(W2, MATTE, .4, smooth=50); BLUE = S('#22405c', MATTE, .45, smooth=50); BOOT = S('#7c3328', MATTE, .35, smooth=50); GLS = S('#1b252c', GLASS, 1); ORNG = S('#c4602a', PAINT, .4); TEAK = S('#9a7b5a', MATTE, .1)
    def half(u, y): k = max(0, min(1, (y+1)/13)); a = min(1, (max(u, 0)/lerp(.36, .25, k))**lerp(.95, .62, k)); return 10*a*(1-.22*max(0, (u-.86)/.14)**2)*lerp(.93, 1, k)
    def deck(u): return 11.4+3.0*max(0, 1-u/.34)**2
    rows = [0, .5, 1, 3, 4, 5]                                              # water line, boot top, white, blue band, rail
    lerp = RR.K.lerp; NU = 18
    def P(u, v, s):
        y = [-1, 1.0, 5.5, 8.2, 9.3, deck(u)][int(round(v*5))]; y = min(y, deck(u)); k = (y+1)/13; z = lerp(-55-11*max(0, k)**1.25, 57+3*k, u); return (s*max(.05, half(u, y)), y, z)
    for s in (-1, 1): m.grid(lambda u, v: P(u**1.25, v, s), NU, 5, WHT, colfn=lambda f: BOOT if f.calc_center_median().y < 1 else BLUE if 8.2 < f.calc_center_median().y < 9.3 else WHT, flip=s > 0)
    top = [P((i/NU)**1.25, 1, 1) for i in range(NU+1)]; m.poly([(-x, y-.02, z) for x, y, z in top]+[(x, y-.02, z) for x, y, z in top[::-1]], TEAK); st = [P(1, v/5, 1) for v in range(6)]; m.poly([(x, y, z) for x, y, z in st]+[(-x, y, z) for x, y, z in st[::-1]], WHT)
    def plan(b, z0, z1, r): return [(b, z1), (b, z0+r), (b*.86, z0+r*.42), (b*.5, z0+r*.1), (0, z0), (-b*.5, z0+r*.1), (-b*.86, z0+r*.42), (-b, z0+r), (-b, z1)]
    def cab(seed): return PS('#d9d6cd', WINDOW, .15, .55, col2='#4a5257', layer=LI('apartment'), uv=lambda p, n, lo, hi, r: ((p[2] if abs(n[0]) > abs(n[2]) else p[0])/14+seed*.25, (p[1]-lo[1])/12+(seed % 4)*.25))
    y = 11.4
    for k, (b, z0, z1) in enumerate([(9.6, -37, 52), (9.6, -35.4, 52), (9.6, -33.8, 50.5), (9.6, -32.2, 50.5), (9.6, -30.6, 49), (9.2, -23, 41)]):
        m.extrude(plan(b-.55, z0+.7, z1-.7, 9), 3, cab(k), axis='y', y=y+1.5, caps=False); m.extrude(plan(b, z0, z1, 9), .34, WHT, axis='y', y=y+3.0); y += 3
    m.extrude(plan(9.0, -29.5, -21, 8), 2.6, GLS, axis='y', y=y-1.7, caps=False)                             # glass front under the sun deck
    m.box(21.5, 2.0, 3.0, WHT, y=23.6, z=-31.2, bevel=.3); m.box(21.7, .95, 3.1, GLS, y=24.3, z=-31.3)            # bridge, its wings reach past both sides
    for s in (-1, 1):
        for i in range(7): z = -20+i*8.6; m.at(s*10.1, 15.0, z); m.extrude([(-3.1, .5), (-2.3, -.6), (2.3, -.6), (3.1, .5), (2.4, 1.1), (-2.4, 1.1)], 1.9, ORNG, axis='x', bevel=.25); m.box(2.1, .2, 6.3, WHT, y=.3); [m.box(.5, 2.6, .25, WHT, x=-s*.5, y=.9, z=q) for q in (-2.6, 2.6)]; m.pop()
    m.box(5.5, .25, 13, S('#3f8a98', MATTE, .7), y=y+.1, z=2); m.box(7, .2, 15, TEAK, y=y+.02, z=2); m.extrude(plan(6, 11, 21, 4), 2.6, WHT, axis='y', y=y+1.3)
    m.extrude([(12.5, y+2.6), (20.5, y+2.6), (22.8, y+10.2), (16.2, y+10.8)], 4.6, BLUE, axis='x', bevel=.7); m.extrude([(14.6, y+6.2), (21.7, y+6.2), (22.1, y+7.6), (15.1, y+7.6)], 4.7, WHT, axis='x', bevel=.6); m.box(3.6, .9, 5, S('#24282b', MATTE, .3), y=y+10.0, z=19.4, bevel=.3)
    m.tube([(0, y, -9), (0, y+9, -7.5)], .45, WHT, seg=6, r2=.2); m.box(5.5, .3, .3, WHT, y=y+6, z=-8); m.cyl(1.1, .5, WHT, y=y+3.4, z=-10.4, seg=10); m.box(.8, .8, .8, RED, y=y+9, z=-7.5); m.ball(1.5, WHT, x=3.6, y=y+3.8, z=15, seg=8, rings=5); m.ball(1.5, WHT, x=-3.6, y=y+3.8, z=15, seg=8, rings=5)
    done(m, rays=14, dist=8)
ship(); liner()
m = Mesh('ri_buoy'); m.cyl(1.5, 1.2, S('#a83a2c', MATTE, .4), y=-.4, seg=10); m.cyl(.9, 3.2, S('#a83a2c', MATTE, .4), y=.8, r2=.35, seg=6); m.box(.7, .8, .7, RED, y=4); done(m)
m = Mesh('ri_sail'); m.extrude([(-4.4, 1.5), (3.6, 1.2), (3.2, -.4), (-3, -.4)], 2.4, S('#dcdad2', MATTE, .4), axis='x', bevel=.2); m.tube([(0, 1, -.4), (0, 12, -.4)], .1, STEEL, seg=4); m.poly([(0, 1.8, -.6), (0, 11.6, -.5), (0, 1.8, -4)], S('#d8d5ca', MATTE, .1)); m.poly([(0, 1.8, -4), (0, 11.6, -.5), (0, 1.8, -.6)], S('#d8d5ca', MATTE, .1)); m.poly([(0, 1.8, 0), (0, 11.2, -.2), (0, 1.8, 3.6)], S('#b04a3c', MATTE, .1)); m.poly([(0, 1.8, 3.6), (0, 11.2, -.2), (0, 1.8, 0)], S('#b04a3c', MATTE, .1)); m.box(.4, .4, .4, WARM, y=12); done(m)

write_pack(sys.argv[1], out)
