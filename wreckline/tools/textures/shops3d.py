#!/usr/bin/env python3
"""Photographs the insides of the four shops (Blender, Cycles) into the cache. rooms.py puts the fronts before them.
    tools/lock.sh /opt/bvenv/bin/python tools/textures/shops3d.py [noodle arcade garage store] [--px 1024 --spp 48]"""
import sys, time
from stage import *
from PIL import Image, ImageDraw, ImageFont
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); FONT = ROOT + '/node_modules/@fontsource/'
FACE = dict(a='anton/files/anton-latin-400-normal.woff', b='barlow-condensed/files/barlow-condensed-latin-700-normal.woff', c='barlow-condensed/files/barlow-condensed-latin-900-italic.woff')
def font(k, s): return ImageFont.truetype(FONT + FACE[k], s)
TMP = CACHE + '/stage/'; os.makedirs(TMP, exist_ok=True)
SCAN = lambda n: next(f'{CACHE}/scans/{n}_col.{e}' for e in ('jpg', 'png') if os.path.exists(f'{CACHE}/scans/{n}_col.{e}'))
W, D, H = 6.0, 5.0, 3.0

def labels():
    """64 made-up packages: calm modern design, a few loud ones"""
    r = np.random.default_rng(8); im = Image.new('RGB', (2048, 2048)); d = ImageDraw.Draw(im); words = 'CRUNCH FIZZ OOPS MOSTLY SALT NOODL HMM OATS BRRR PLUM KIPP MOO TANG BEANZ RISE GLOOP YOLKO PUFF SNAX NIBL ZEST DUNK MELLO FROTH KELP CHONK BLIP WOBBL MINT YUZU PEP LUMP'.split()
    pal = [(236, 232, 222), (214, 64, 44), (28, 74, 110), (240, 176, 44), (46, 112, 82), (30, 32, 36), (228, 120, 60), (120, 170, 190), (190, 60, 92), (244, 244, 240), (90, 66, 48), (170, 196, 90)]
    for i in range(64):
        x, y = (i % 8) * 256, (i // 8) * 256; a, b = r.permutation(len(pal))[:2]; a, b = pal[a], pal[b]; d.rectangle((x, y, x + 255, y + 255), fill=a); k = r.integers(0, 4); t = words[i % len(words)]
        if k == 0: d.rectangle((x, y + 150, x + 255, y + 255), fill=b)
        elif k == 1: d.ellipse((x + 40, y + 96, x + 216, y + 272), fill=b)
        elif k == 2: d.rectangle((x, y + 30, x + 255, y + 118), fill=b)
        else: d.polygon([(x, y + 255), (x + 255, y + 90), (x + 255, y + 255)], fill=b)
        L = sum(a) / 3; c = (250, 250, 246) if L < 140 else (24, 26, 30); f = font('ab'[i % 2], 74 if len(t) < 5 else 60); w = d.textlength(t, font=f); d.text((x + 128 - w / 2, y + 34), t, font=f, fill=c if k != 2 else ((250, 250, 246) if sum(b) / 3 < 140 else (24, 26, 30))); d.rectangle((x + 30, y + 226, x + 120, y + 232), fill=c)
    im.save(TMP + 'labels.png'); return TMP + 'labels.png'
def goods(m, x0, x1, y, z, r, tall=.24, rows=2, kind=None):
    """one shelf full: groups of the same thing side by side, a few gaps"""
    x = x0 + .02
    while x < x1 - .06:
        k = kind or r.choice(['box', 'box', 'can', 'bottle', 'bag']); c, q = r.integers(0, 8, 2); n = int(r.integers(2, 6))
        if k in ('box', 'bag'): w, h, d = r.uniform(.07, .17), r.uniform(.6, 1) * tall, r.uniform(.05, .10); g = pack(w, h, d, m, c, q, 8)
        else: w = r.uniform(.06, .085); h = min(tall, r.uniform(.11, .17) if k == 'can' else r.uniform(.22, .30)); d = w
        for i in range(n):
            if x + w > x1: break
            if r.random() > .07:
                for j in range(rows):
                    if k in ('box', 'bag'): put(g, (x + w / 2, y, z - j * (d + .01) - d / 2), ry=r.normal(0, 2 if k == 'box' else 7))
                    elif k == 'can': cyl(x + w / 2, y, z - j * (w + .005) - w / 2, y + h, w * .47, m, 14, cell=(c, q, 8))
                    else: cyl(x + w / 2, y, z - j * (w + .005) - w / 2, y + h * .68, w * .46, m, 14, cell=(c, q, 8)); cyl(x + w / 2, y + h * .68, z - j * (w + .005) - w / 2, y + h * .86, w * .46, m, 14, r2=w * .16, cell=(c, q, 8)); cyl(x + w / 2, y + h * .86, z - j * (w + .005) - w / 2, y + h, w * .17, mat('cap', (.8, .8, .78), .4), 10)
            x += w + .006
        x += r.uniform(.005, .03)
def room(floor, wall, ceil, back=None, h=H, d=D):
    box(-.4, -.1, -d, W + .4, 0, .2, floor); box(-.4, h, -d, W + .4, h + .1, 0, ceil); box(-.5, 0, -d, -.0, h, 0, wall); box(W, 0, -d, W + .5, h, 0, wall); box(-.4, 0, -d - .1, W + .4, h, -d, back or wall)
def tube(x0, x1, y, z, k=14, col=(1, .96, .9)): box(x0, y, z - .035, x1, y + .03, z + .035, mat('tube%.1f%.2f' % (k, col[2]), col, 1, emit=k))

def store():
    r = np.random.default_rng(4); L = mat('labels', (.5, .5, .5), .35, img=labels(), scale=0); room(mat('fl', (.62, .62, .60), .18), mat('wl', (.78, .78, .76), .7), mat('cl', (.82, .82, .80), .8)); st = mat('steel', (.72, .73, .74), .35, .1); dk = mat('dk', (.03, .03, .035), .4)
    for i in range(3):
        for z in (-1.0, -3.0): x = 1.0 + i * 2.0; box(x - .62, 2.96, z - .16, x + .62, 3.0, z + .16, mat('pan', (1, .97, .93), 1, emit=16))
    # coolers along the back: lit cabinets behind glass
    for i in range(6):
        x0 = .05 + i * .985; x1 = x0 + .985; box(x0, 0, -5.0, x1, .22, -4.35, dk); box(x0, 2.35, -5.0, x1, 2.75, -4.33, mat('hd', (.03, .15, .18), .4, emit=.30)); box(x0 - .015, .2, -5, x0 + .015, 2.4, -4.35, dk); box(x0 + .02, .22, -4.96, x1 - .02, 2.35, -4.94, mat('cb', (.85, .88, .9), .6)); box(x0 + .04, .3, -4.42, x0 + .06, 2.3, -4.40, mat('ledv', (.9, .96, 1), 1, emit=22))
        for k in range(5): y = .26 + k * .41; box(x0 + .02, y - .015, -4.92, x1 - .02, y, -4.45, st); goods(L, x0 + .05, x1 - .03, y, -4.47, r, .34, 2, 'bottle' if k < 3 else 'can')
        box(x0 + .90, .9, -4.34, x0 + .92, 1.7, -4.31, st)
    # two aisles of shelving seen from the end and from the side, one long wall shelf
    for (gx, z0, z1) in ((1.35, -3.7, -1.2), (4.35, -3.7, -1.2)):
        box(gx - .02, 0, z0, gx + .02, 1.55, z1, st); box(gx - .45, 0, z1 - .02, gx + .45, 1.55, z1, st)
        for k in range(4):
            y = .12 + k * .36; box(gx - .44, y - .02, z1, gx + .44, y, z1 + .32, st); goods(L, gx - .42, gx + .42, y, z1 + .30, r, .30, 2); box(gx - .44, y - .045, z1 + .32, gx + .44, y - .005, z1 + .325, mat('rail', (.85, .16, .10) if k % 2 else (.9, .9, .88), .5))
            for s in (-1, 1):
                box(min(gx, gx + s * .42), y - .02, z0, max(gx, gx + s * .42), y, z1 - .02, st)
                for j in range(11): c, q = r.integers(0, 8, 2); g = pack(.14, r.uniform(.16, .29), .19, L, c, q, 8); put(g, (gx + s * .32, y, z0 + .12 + j * .215), ry=90)
    # till on the right with a small display, posters, a plant
    box(5.15, 0, -2.4, 5.9, .95, -.7, mat('till', (.30, .24, .18), .5, img=SCAN('ph_wooden_planks'), scale=1.6)); box(5.1, .95, -2.45, 5.95, 1.0, -.65, dk); model('CashRegister_01', (5.5, 1.0, -1.4), ry=-25, scale=.7); goods(L, 5.2, 5.85, 1.0, -.72, r, .16, 1, 'can'); box(5.96, 1.5, -2.6, 5.99, 2.4, -.8, mat('scr', (.45, .70, .75), 1, emit=1.0)); model('potted_plant_04', (.45, 0, -.55), scale=3.4)
    for x in (.35, 5.6): pass
    return (3.0, 1.55, 7.5)
def noodle():
    r = np.random.default_rng(5); wood = mat('wood', (.42, .30, .19), .45, img=SCAN('ph_wooden_planks'), scale=2.0); room(mat('fl', (.10, .10, .10), .25), mat('wl', (.16, .15, .14), .7), mat('cl', (.05, .05, .05), .8), mat('bk', (.5, .47, .42), .35, img=SCAN('ph_red_brick_03'), scale=1.4)); dk = mat('dk', (.025, .025, .03), .35); st = mat('steel', (.62, .63, .64), .28, .9)
    # slat ceiling, warm strips
    for i in range(16): box(.1 + i * .375, 2.80, -4.8, .1 + i * .375 + .06, 2.92, -.1, wood)
    # bar with stools
    box(.35, 0, -1.55, 5.65, 1.02, -1.15, wood); box(.25, 1.02, -1.70, 5.75, 1.08, -.95, mat('top', (.05, .05, .055), .15)); box(.35, .10, -1.13, 5.65, .13, -1.11, mat('ledw', (1, .62, .28), 1, emit=7))
    for i, x in enumerate((.95, 1.95, 2.95, 3.95, 4.95)): model('bar_chair_round_01', (x, 0, -.62), ry=r.uniform(-40, 40), scale=1.0)
    for i, x in enumerate((1.05, 2.35, 3.65, 4.9)): model('wooden_bowl_01', (x, 1.08, -1.22), scale=.75); box(x + .20, 1.08, -1.25, x + .23, 1.30, -1.22, mat('sauce%d' % i, [(.35, .03, .02), (.02, .02, .02), (.45, .22, .03), (.35, .03, .02)][i], .2))
    # kitchen at the back: steel bench, hood, pots, shelves of bowls, menu
    box(.4, 0, -4.9, 5.6, .92, -4.2, st); box(1.0, 1.95, -4.95, 3.6, 2.55, -4.15, mat('hood', (.035, .035, .04), .5, .2)); tube(1.2, 3.4, 1.93, -4.4, 4, (1, .85, .62)); lamp(2.3, 1.9, -4.4, 2.0, .3, 9, (1, .82, .6))
    for x, n, k in ((1.35, 'brass_pot_01', 1.2), (2.05, 'pot_enamel_01', 1.7), (2.75, 'brass_pot_01', 1.0), (3.35, 'pot_enamel_01', 1.5)): model(n, (x, .92, -4.45), scale=k, ry=r.uniform(0, 360))
    for y in (1.45, 1.85, 2.25):
        box(3.9, y - .03, -4.98, 5.6, y, -4.72, wood)
        for q in np.arange(4.05, 5.5, .27): model('wooden_bowl_01', (q, y, -4.85), scale=.72) if r.random() < .8 else cyl(q, y, -4.85, y + .2, .05, dk)
    M = Image.new('RGB', (1024, 256), (18, 16, 14)); d = ImageDraw.Draw(M)
    for i in range(4):
        x = i * 256 + 16; d.rectangle((x, 14, x + 224, 128), fill=[(176, 84, 40), (150, 110, 50), (120, 60, 40), (90, 110, 60)][i]); d.ellipse((x + 52, 30, x + 172, 150), fill=(238, 226, 200)); d.ellipse((x + 64, 42, x + 160, 138), fill=[(196, 120, 50), (214, 160, 80), (180, 70, 40), (150, 150, 70)][i]); d.text((x + 6, 150), ['LONG', 'LONGER', 'SPICY', 'REGRET'][i], font=font('b', 52), fill=(255, 240, 214)); d.text((x + 150, 206), f'{6 + i}.90', font=font('b', 38), fill=(255, 190, 90))
    M.save(TMP + 'menu.png'); card(1.0, 2.60, 3.6, 2.60 + .32 * 1.0, -4.1, mat('menu', (1, 1, 1), 1, emit=.9, img=TMP + 'menu.png', scale=0))
    for i, x in enumerate((.95, 2.0, 3.05, 4.1, 5.15)): model('hanging_industrial_lamp', (x, 1.98, -1.30), scale=.62); spot(x, 2.02, -1.30, 13, (1, .72, .42), .05)
    lamp(3, 2.7, -3.2, 4, 1.2, 34, (1, .80, .58)); model('potted_plant_04', (5.55, 1.08, -1.35), scale=1.7); return (3.0, 1.5, 7.5)
def screens():
    """sixteen invented games"""
    r = np.random.default_rng(3); S = Image.new('RGB', (1024, 1024)); 
    for i in range(16):
        im = Image.new('RGB', (64, 64), [(6, 8, 30), (10, 40, 60), (40, 10, 50), (4, 30, 20)][i % 4]); d = ImageDraw.Draw(im); k = i % 8; C = [tuple(int(v) for v in c) for c in r.integers(90, 255, (6, 3))]
        if k == 0: [d.line((32, 26, x, 64), fill=C[0]) for x in range(-40, 110, 14)]; [d.line((0, 26 + q * q, 64, 26 + q * q), fill=C[0]) for q in range(7)]; d.ellipse((18, 6, 46, 34), fill=(255, 150, 60)); d.rectangle((0, 27, 64, 28), fill=C[1])
        elif k == 1: [d.rectangle((x * 8, y * 6 + 6, x * 8 + 6, y * 6 + 10), fill=C[(x + y) % 6]) for x in range(8) for y in range(5)]; d.rectangle((24, 58, 40, 60), fill=(255, 255, 255)); d.point((33, 48), fill=(255, 255, 255))
        elif k == 2: [d.rectangle((a, b, a + 6, b + 6), fill=C[int(c)]) for a, b, c in zip(r.integers(0, 58, 14), r.integers(0, 50, 14), r.integers(0, 6, 14))]; d.polygon([(32, 50), (26, 62), (38, 62)], fill=(255, 255, 255))
        elif k == 3: d.polygon([(22, 0), (42, 0), (64, 64), (0, 64)], fill=(60, 62, 70)); [d.rectangle((31, y, 33, y + 5), fill=(255, 255, 255)) for y in range(0, 64, 12)]; d.rectangle((26, 46, 38, 60), fill=(230, 60, 50)); d.rectangle((24, 14, 30, 20), fill=(70, 160, 255))
        elif k == 4: [d.rectangle((q * 8, 64 - h, q * 8 + 6, 64), fill=C[q % 6]) for q, h in enumerate(r.integers(8, 48, 8))]; d.ellipse((40, 6, 54, 20), fill=(255, 240, 190))
        elif k == 5: [d.ellipse((a - 5, b - 5, a + 5, b + 5), fill=C[int(c)]) for a, b, c in zip(r.integers(4, 60, 16), r.integers(4, 60, 16), r.integers(0, 6, 16))]
        elif k == 6: d.rectangle((6, 12, 28, 52), fill=C[2]); d.rectangle((36, 12, 58, 52), fill=C[3]); d.rectangle((4, 4, 30, 8), fill=(60, 230, 90)); d.rectangle((34, 4, 50, 8), fill=(230, 60, 60))
        else: [d.line((32, 32, 32 + 60 * math.cos(a), 32 + 60 * math.sin(a)), fill=C[int(a * 3) % 6]) for a in np.arange(0, 6.28, .2)]; d.ellipse((22, 22, 42, 42), fill=(255, 255, 255))
        S.paste(im.resize((256, 256), Image.NEAREST), ((i % 4) * 256, (i // 4) * 256))
    S.save(TMP + 'screens.png'); return TMP + 'screens.png'
def arcade():
    r = np.random.default_rng(6); room(mat('fl', (.03, .03, .045), .12), mat('wl', (.05, .045, .07), .6), mat('cl', (.02, .02, .025), .7)); sc = mat('screens', (1, 1, 1), 1, emit=3.4, img=screens(), scale=0); dk = mat('dk', (.018, .018, .022), .28)
    neon = lambda n, c, e=9: mat(n, c, 1, emit=e)
    # light lines along the ceiling and walls
    for i, x in enumerate((.6, 2.2, 3.8, 5.4)): box(x - .015, 2.93, -4.9, x + .015, 2.96, -.1, neon('l%d' % (i % 2), (.30, .45, 1.0) if i % 2 else (1.0, .22, .62), 10))
    box(.02, 2.1, -4.95, .05, 2.13, -.1, neon('l0', (1, .22, .62))); box(5.95, 2.1, -4.95, 5.98, 2.13, -.1, neon('l1', (.3, .45, 1))); box(.1, 2.42, -4.97, 5.9, 2.46, -4.94, neon('l2', (.25, .9, .95), 7)); body = [(.05, .05, .07), (.12, .03, .10), (.03, .06, .14), (.10, .10, .11), (.14, .05, .03)]
    def cab(x, z, ry, i):
        w, d = .68, .82; m = mat('body%d' % (i % 5), body[i % 5], .25); P = [(0, 0), (.80, 0), (.80, .12), (.74, .85), (.80, .95), (.42, 1.10), (.30, 1.62), (.44, 1.80), (.44, 1.98), (0, 1.98)]; a = math.radians(ry); T = lambda u, y, v: (x + u * math.cos(a) + (v - .4) * math.sin(a), y, z - u * math.sin(a) + (v - .4) * math.cos(a)); n = len(P)
        V = [T(s * w / 2, y, q) for s in (-1, 1) for q, y in P]; F = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(k, k + n, (k + 1) % n + n, (k + 1) % n) for k in range(n)]; put(mesh('cab', V, F, m))
        c, q = i % 4, 3 - (i // 4) % 4; uv = [((c + u) / 4, (q + v) / 4) for u, v in ((.02, .02), (.98, .02), (.98, .98), (.02, .98))]; k = .29; put(mesh('scr', [T(-k, 1.14, .425), T(k, 1.14, .425), T(k, 1.58, .325), T(-k, 1.58, .325)], [(0, 1, 2, 3)], sc, uv)); mc = [(1, .35, .20), (.2, .8, 1), (1, .8, .25), (.8, .3, 1), (.35, 1, .5)][i % 5]; put(mesh('mar', [T(-.31, 1.82, .445), T(.31, 1.82, .445), T(.31, 1.96, .445), T(-.31, 1.96, .445)], [(0, 1, 2, 3)], neon('mar%d' % (i % 5), mc, 2.6)))
        for e in (-1, 1): put(mesh('ed', [T(e * .342, .1, .80), T(e * .342, .82, .745), T(e * .342, .82, .72), T(e * .342, .1, .775)], [(0, 1, 2, 3), (3, 2, 1, 0)], neon('mar%d' % (i % 5), mc, 2.6)))
        for u in (-.18, -.06, .06, .18): p = T(u, 1.03, .62); cyl(p[0], p[1], p[2], p[1] + .02, .018, neon('bt%d' % (int(u * 100) % 3), [(1, .3, .2), (.3, 1, .4), (1, .9, .3)][int(u * 100) % 3], 3), 10)
        p = T(-.10, 0, 1.15)
        if r.random() < .5: model('metal_stool_02', (p[0], 0, p[2]), ry=r.uniform(0, 90), scale=1.1)
    for i in range(6): cab(.72 + i * .92, -4.35, 0, i)
    for i in range(4): cab(.52, -3.35 + i * .84, 78, 6 + i); cab(5.48, -3.35 + i * .84, -78, 10 + i)
    # claw machine in the middle
    x, z = 3.0, -2.3; box(x - .5, 0, z - .5, x + .5, .85, z + .5, mat('claw', (.55, .05, .22), .25)); box(x - .5, 2.0, z - .5, x + .5, 2.25, z + .5, mat('claw', (.55, .05, .22), .25)); box(x - .47, 1.97, z - .47, x + .47, 1.99, z + .47, neon('wh', (1, .95, .9), 14))
    for a in (-.48, .48): [box(x + a - .02, .85, z + b - .02, x + a + .02, 2.0, z + b + .02, mat('chr', (.7, .7, .72), .2, 1)) for b in (-.48, .48)]
    for i in range(60): q = r.uniform(-.38, .38, 2); y = .88 + r.uniform(0, .28); c = [(.9, .5, .1), (.2, .6, .9), (.9, .25, .45), (.95, .85, .3), (.4, .8, .4)][i % 5]; s = bpy.data.meshes.new('s'); import bmesh; b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=2, radius=.075); b.to_mesh(s); b.free(); s.materials.append(mat('toy%d' % (i % 5), c, .8)); put(s, (x + q[0], y, z + q[1]))
    lamp(3, 2.9, -1.2, 5, .5, 16, (.75, .7, 1)); return (3.0, 1.55, 7.5)
def garage():
    r = np.random.default_rng(7); room(mat('fl', (.22, .22, .21), .30, img=SCAN('ph_concrete_floor_worn_001'), scale=3), mat('wl', (.60, .60, .57), .6, img=SCAN('ph_painted_plaster_wall'), scale=2.5), mat('cl', (.30, .30, .30), .7)); st = mat('steel', (.45, .46, .47), .35, .8); red = mat('red', (.42, .035, .02), .35); dk = mat('dk', (.03, .03, .032), .4)
    box(.0, 0, -4.98, 6, 1.1, -4.96, mat('band', (.55, .33, .05), .5)); [tube(.8 + i * 2.3, 2.3 + i * 2.3, 2.85, z, 15) for i in range(2) for z in (-1.2, -3.1)]; lamp(3, 2.8, -2.2, 5, 3, 70, (1, .97, .92))
    # a car under its cover, on a two-post lift
    model('covered_car', (2.35, .72, -2.75), ry=62, scale=.92)
    for x, z in ((1.05, -1.75), (3.55, -3.9)): box(x - .14, 0, z - .14, x + .14, 2.75, z + .14, red); box(x - .16, .60, z - .20, x + .16, .85, z + .20, dk)
    for (a, b) in (((1.05, -1.75), (1.9, -2.2)), ((3.55, -3.9), (2.8, -3.3))): box(min(a[0], b[0]), .62, min(a[1], b[1]), max(a[0], b[0]), .70, max(a[1], b[1]), red)
    # racks of tyres
    for k in range(3):
        y = .35 + k * .78; box(3.7, y - .05, -4.9, 5.9, y - .02, -4.86, st); box(3.7, y - .05, -4.55, 5.9, y - .02, -4.51, st)
        for i in range(10): model('old_tyre', (3.82 + i * .215, y - .02, -4.70), ry=90, scale=1.06)
    for q in range(3):
        for i in range(4 - q): model('old_tyre', (0, 0, 0), scale=0.0001) if False else None
    model('metal_tool_chest', (.42, 0, -1.0), ry=70, scale=1.25); model('worn_metal_rack', (.42, 0, -2.6), ry=90, scale=1.05); model('tool_cart', (4.75, 0, -1.55), ry=-30, scale=.95); model('metal_toolbox', (.42, .82, -1.0), ry=60); model('propane_tank', (5.55, 0, -.9), scale=1.1); model('cardboard_box_01', (.42, 1.02, -2.4), ry=20, scale=.9); model('plastic_crate_01', (.42, .55, -2.8), ry=88)
    B_ = mat('board', (.10, .13, .15), .6); box(1.4, 1.35, -4.97, 3.4, 2.45, -4.93, B_)
    for i in range(12): x = 1.55 + i * .15; h = [.25, .32, .22, .38, .28, .18][i % 6]; box(x - .012, 2.3 - h, -4.92, x + .012, 2.3, -4.90, st); box(x - .025, 2.3 - h - .05, -4.92, x + .025, 2.3 - h, -4.90, [red, dk, st][i % 3])
    for i in range(3): cyl(4.35, i * .20, -.85, i * .20 + .19, .32, mat('rub', (.02, .02, .02), .7), 32); cyl(4.35, i * .20 + .191, -.85, i * .20 + .192, .20, mat('hole', (.004, .004, .004), 1), 32)
    return (3.0, 1.55, 7.5)
if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--') and not x.isdigit()] or ['noodle', 'arcade', 'garage', 'store']; opt = lambda k, d: int(sys.argv[sys.argv.index('--' + k) + 1]) if '--' + k in sys.argv else d
    for n in a: t = time.time(); reset(opt('spp', 48)); eye = globals()[n](); shift(6, 4, eye, opt('px', 1024)); p = shoot(); np.save(f'{CACHE}/shop_{n}.npy', p[..., :3]); print(n, p.shape, f'{time.time() - t:.0f}s', flush=True)
