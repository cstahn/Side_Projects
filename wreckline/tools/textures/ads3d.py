#!/usr/bin/env python3
"""Product photographs for the billboards (Blender, Cycles): wrecking ball, tyre, noodles, drink can. Nothing here is a real product.
    tools/lock.sh /opt/bvenv/bin/python tools/textures/ads3d.py [ball tyre bowl can] [--spp 48]"""
import sys, time
from stage import *
from PIL import Image, ImageDraw, ImageFont
import bmesh
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); TMP = CACHE + '/stage/'; os.makedirs(TMP, exist_ok=True)
def archivo(s, w=800, d=122): f = ImageFont.truetype(ROOT + '/node_modules/@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2', s); f.set_variation_by_axes([w, d]); return f
def smooth(o): [setattr(p, 'use_smooth', True) for p in o.data.polygons]; return o
def ball_(p, r, m, sub=5): b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=sub, radius=r); q = bpy.data.meshes.new('b'); b.to_mesh(q); b.free(); q.materials.append(m); return smooth(put(q, p))
def ring(R, r, m, p=(0, 0, 0), tilt=0, ry=0, seg=96, sec=24, flat=1.0): V = [((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * flat * math.sin(b)) for a in np.linspace(0, 6.2832, seg, endpoint=False) for b in np.linspace(0, 6.2832, sec, endpoint=False)]; F = [(i * sec + j, ((i + 1) % seg) * sec + j, ((i + 1) % seg) * sec + (j + 1) % sec, i * sec + (j + 1) % sec) for i in range(seg) for j in range(sec)]; return smooth(put(mesh('ring', V, F, m), p, ry=ry, tilt=tilt))
def pipe(P, r, m, sec=10):
    """a soft tube through the points"""
    c = bpy.data.curves.new('p', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 4; s = c.splines.new('NURBS'); s.points.add(len(P) - 1); s.use_endpoint_u = True; s.order_u = 4
    for q, p in zip(s.points, P): q.co = (*B(*p), 1)
    o = bpy.data.objects.new('p', c); c.materials.append(m); bpy.context.scene.collection.objects.link(o); return o
def world(col, k): n = bpy.context.scene.world.node_tree.nodes['Background']; n.inputs[0].default_value = (*col, 1); n.inputs[1].default_value = k
def aim(p, to, lens, w, h, px): s = bpy.context.scene; c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o; o.location = B(*p); d = B(*to) - B(*p); o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); c.lens = lens; s.render.resolution_x = px; s.render.resolution_y = round(px * h / w); s.render.film_transparent = True
def ball():
    world((.35, .5, .8), .35); lamp(-4, 5, 5, 3, 3, 900, (1, .93, .82), rx=-40); lamp(5, 2, 2, 1, 4, 320, (.6, .75, 1)); L = bpy.context.scene.collection.objects; steel = mat('steel', (.09, .085, .08), .42, .85); ball_((0, 0, 0), 1.0, steel); cyl(0, .92, 0, 1.18, .24, steel, 40); ring(.17, .055, steel, (0, 1.30, 0))
    for i in range(9): ring(.15, .048, steel, (0, 1.56 + i * .235, 0), ry=90 * (i % 2), flat=1.0).scale = (.72, 1, 1.12)
    r = np.random.default_rng(2)
    for i in range(170): a, t = r.uniform(0, 6.28), r.uniform(.2, 1) ** .6; q = (1.05 + 1.6 * t) * np.array([math.cos(a), math.sin(a), r.uniform(-.3, .5)]) + [.5, -.2, 0]; s = .16 * (1 - t * .75) * r.uniform(.4, 1.3); o = box(-s, -s * .6, -s * .8, s, s * .6, s * .8, mat('brk%d' % (i % 3), [(.34, .12, .07), (.42, .38, .34), (.24, .09, .055)][i % 3], .9)); o.location = B(*q); o.rotation_euler = tuple(r.uniform(0, 6, 3))
    aim((-1.6, -1.0, 6.2), (.25, .35, 0), 40, 1, 1, 640)
def tyre():
    world((.5, .6, .8), .10); lamp(-1.6, 1.8, 1.6, 1.6, 1.2, 160, (1, .95, .88), rx=-45); lamp(1.2, .8, 1.4, .3, 1.6, 90, (.75, .85, 1), rx=-60); lamp(.9, .5, -.9, .4, 1.6, 120, (.6, .75, 1), rx=60); rub = mat('rub', (.035, .035, .038), .42); R, W = .34, .115
    prof = [(.235, W * .82), (.245, W * .95), (.285, W * 1.06), (.318, W * 1.0), (.334, W * .84), (.340, W * .60), (.342, 0), (.340, -W * .60), (.334, -W * .84), (.318, -W * 1.0), (.285, -W * 1.06), (.245, -W * .95), (.235, -W * .82)]; seg = 256; V, F = [], []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        for j, (q, z) in enumerate(prof):
            V.append((q * math.cos(a), q * math.sin(a), z))
    n = len(prof); F = [(i * n + j, i * n + j + 1, ((i + 1) % seg) * n + j + 1, ((i + 1) % seg) * n + j) for i in range(seg) for j in range(n - 1)]; o = smooth(put(mesh('ty', V, F, rub)))
    for i in range(72):                                                                                          # tread blocks: two shoulders, two inner rows that run in a V
        a = 2 * math.pi * i / 72
        for z0, z1, sk, l in ((.074, .108, .0, .021), (.030, .068, .055, .022), (.0065, .0245, .02, .024), (-.0245, -.0065, -.02, .024), (-.068, -.030, -.055, .022), (-.108, -.074, .0, .021)):
            v = [];
            for q in (.338, .3475):
                for z, s in ((z0, -sk / 2 * np.sign(z0 + z1)), (z1, sk / 2 * np.sign(z0 + z1))):
                    for e in (-1, 1): b = a + (e * l / 2 + s * .35) / .34 * 1.15; k = q - max(0, abs(z) - .085) * .22; v.append((k * math.cos(b), k * math.sin(b), z))
            put(mesh('tb', v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], rub))
    for q in (.262, .306): ring(q, .0016, mat('ln', (.05, .05, .052), .4), (0, 0, W * 1.045))
    for x in bpy.context.scene.collection.objects: pass
    aim((.62, .10, .78), (.06, .12, 0), 48, 2, 1, 960)
def bowl():
    world((1, .85, .7), .30); lamp(-1.0, 2.2, .6, 1.2, 1.2, 55, (1, .93, .85)); r = np.random.default_rng(5); clay = mat('clay', (.02, .022, .028), .22); P = [(.05, .0), (.16, .005), (.30, .09), (.38, .20), (.395, .215), (.37, .205), (.28, .10), (.02, .035)]; seg = 96; V = [(q * math.cos(a), y, q * math.sin(a)) for a in np.linspace(0, 6.2832, seg, endpoint=False) for q, y in P]; n = len(P); smooth(put(mesh('bowl', V, [(i * n + j, i * n + j + 1, ((i + 1) % seg) * n + j + 1, ((i + 1) % seg) * n + j) for i in range(seg) for j in range(n - 1)], clay)))
    cyl(0, .10, 0, .155, .345, mat('soup', (.42, .17, .045), .06), 64); no = mat('noodle', (.86, .62, .28), .32)
    for k in range(64):
        a = r.uniform(0, 6.28); R = r.uniform(.05, .22); c = r.normal(0, .05, 2); T = np.linspace(0, r.uniform(3, 7.5), 16); w = r.uniform(-.03, .03); pipe([(c[0] + (R + w * math.sin(3 * t)) * math.cos(a + t), .165 + .035 * r.random() + .03 * math.sin(2 * t + a), c[1] + (R * .8 + w * math.cos(2 * t)) * math.sin(a + t)) for t in T], .0085, no)
    pipe([(.10, .20, .05), (.22, .24, .12), (.36, .24, .16), (.44, .16, .22), (.50, .02, .30), (.60, .009, .36), (.78, .009, .30), (.95, .009, .10), (1.10, .009, -.14), (1.35, .009, -.20), (1.7, .009, -.02), (2.2, .009, .10)], .0085, no)
    for (x, z, s) in ((-.12, .08, 0), (-.02, .17, 40)): cyl(x, .19, z, .215, .070, mat('egg', (.90, .86, .78), .4), 40); ball_((x, .208, z), .040, mat('yolk', (.90, .36, .03), .25), 3).scale = (1, 1, .55)
    for i in range(46): q = r.normal(0, .10, 2) + [.10, -.08]; o = ring(.014, .0042, mat('on%d' % (i % 2), [(.16, .42, .07), (.40, .55, .18)][i % 2], .5), (q[0], .215 + r.uniform(0, .02), q[1]), seg=18, sec=6); o.rotation_euler = tuple(r.normal(0, .6, 3))
    for e in (0, .035): o = cyl(0, 0, 0, .62, .0075, mat('chop', (.10, .02, .02), .3), 12); o.location = B(-.36 + e, .235, -.18 - e); o.rotation_euler = (math.radians(8), math.radians(82), math.radians(28))
    aim((.62, 1.30, 1.35), (.46, .06, .10), 47, 2, 1, 960)
def can():
    world((.7, .8, .6), .25); lamp(-2, 2.5, 2.5, .5, 3, 120, (1, 1, .95), rx=-40); lamp(2.4, 1, 1.2, .4, 3, 110, (.9, 1, .8)); im = Image.new('RGB', (2048, 1024), (16, 17, 18)); d = ImageDraw.Draw(im)
    for k in (0, 1024): d.polygon([(k + 560, 90), (k + 330, 560), (k + 500, 560), (k + 420, 940), (k + 730, 420), (k + 545, 420), (k + 680, 90)], fill=(170, 235, 40)); t = 'VOLTGOAT'; f = archivo(120, 900, 100); q = Image.new('RGBA', (760, 170), (0, 0, 0, 0)); ImageDraw.Draw(q).text((10, 10), t, font=f, fill=(255, 255, 255, 255)); q = q.rotate(90, expand=True); im.paste(q, (k + 150, 130), q)
    im.save(TMP + 'can.png'); m = mat('label', (.5, .5, .5), .22, .35, img=TMP + 'can.png', scale=0); seg = 96; V, F, uv = [], [], []; P = [(.295, 0), (.33, .04), (.33, 1.12), (.30, 1.20), (.268, 1.235)]
    for i in range(seg + 1): a = 2 * math.pi * i / seg; V += [(q * math.sin(a), y, q * math.cos(a)) for q, y in P]
    for i in range(seg):
        for j in range(4): F.append((i * 5 + j, (i + 1) * 5 + j, (i + 1) * 5 + j + 1, i * 5 + j + 1)); uv += [(i / seg, P[j][1] / 1.24), ((i + 1) / seg, P[j][1] / 1.24), ((i + 1) / seg, P[j + 1][1] / 1.24), (i / seg, P[j + 1][1] / 1.24)]
    al = mat('alu', (.75, .76, .78), .25, 1); r = np.random.default_rng(3); dr = mat('drop', (.8, .85, .9), .03, trans=.9)
    for x, z, ry, s in ((0, 0, -72, 1), (.92, -.75, -98, 1)):
        o = smooth(put(mesh('can', V, F, m, uv), (x, 0, z), ry=ry)); q = ring(.262, .014, al, (x, 1.235, z)); q.rotation_euler = (0, 0, 0); q.rotation_euler = (math.radians(0), 0, 0); q.data.transform(Matrix.Rotation(math.radians(90), 4, 'X')); cyl(x, 1.19, z, 1.205, .262, al, 48); cyl(x, 1.206, z + .06, 1.214, .07, al, 24)
        for i in range(150): a, y = r.uniform(-1.5, 1.5), r.uniform(.06, 1.1); w = r.uniform(.004, .013); g = ball_((x + .331 * math.sin(a), y, z + .331 * math.cos(a)), w, dr, 2); g.scale = (1, 1, r.uniform(1, 1.6))
    aim((-.35, 1.0, 4.4), (.36, .66, 0), 62, 1, 1, 640)
if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--') and not x.isdigit()] or ['ball', 'tyre', 'bowl', 'can']; spp = int(sys.argv[sys.argv.index('--spp') + 1]) if '--spp' in sys.argv else 48
    for n in a: t = time.time(); reset(spp); globals()[n](); p = shoot(); np.save(f'{CACHE}/plant_ad_{n}.npy', p); print(n, p.shape, f'{time.time() - t:.0f}s', flush=True)
