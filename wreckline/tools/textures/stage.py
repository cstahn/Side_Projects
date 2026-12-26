"""A small photo stage in Blender (Cycles, CC0 models from Poly Haven) for shops and plants. Coordinates are the game's: x right, y up, z towards the viewer, metres."""
import json, math, os, sys, tempfile, warnings
warnings.filterwarnings('ignore')
import numpy as np, bpy
from mathutils import Matrix, Vector
CACHE = os.environ.get('WLTEX_CACHE') or os.path.join(tempfile.gettempdir(), 'wreckline-textures')
B = lambda x, y, z: Vector((x, -z, y))                 # game -> Blender

def reset(spp=48, threads=None):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = spp; s.cycles.use_denoising = True; s.cycles.denoiser = 'OPENIMAGEDENOISE'; s.cycles.max_bounces = 5; s.cycles.sample_clamp_indirect = 6; s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
    s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('WL_THREADS', threads or 3)); w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1); s.view_settings.view_transform = 'Raw' if 'Raw' in [v.name for v in type(s.view_settings).bl_rna.properties['view_transform'].enum_items] else 'Standard'; _m.clear(); _lib.clear(); return s
_m, _lib = {}, {}
def mat(name, col=(.5, .5, .5), ro=.6, metal=0, emit=0, img=None, scale=1.0, bump=None, trans=0, rot=0):
    """col linear; img = picture file laid on by position (scale = metres per repeat) or, with scale 0, by the object's own UV"""
    if name in _m: return _m[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; p = t.nodes['Principled BSDF']; L = t.links.new; p.inputs['Base Color'].default_value = (*col, 1); p.inputs['Roughness'].default_value = ro; p.inputs['Metallic'].default_value = metal
    if trans: p.inputs['Transmission Weight'].default_value = trans
    if emit: p.inputs['Emission Color'].default_value = (*col, 1); p.inputs['Emission Strength'].default_value = emit
    if img:
        i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(img, check_existing=True)
        if scale: c = t.nodes.new('ShaderNodeNewGeometry'); k = t.nodes.new('ShaderNodeMapping'); k.inputs['Scale'].default_value = (1 / scale,) * 3; k.inputs['Rotation'].default_value = (0, 0, 0) if not rot else (0, math.radians(rot), 0); L(c.outputs['Position'], k.inputs[0]); L(k.outputs[0], i.inputs[0]); i.projection = 'BOX'; i.projection_blend = .02
        g = t.nodes.new('ShaderNodeMix'); g.data_type = 'RGBA'; g.blend_type = 'MULTIPLY'; g.inputs[0].default_value = 1; L(i.outputs[0], g.inputs[6]); g.inputs[7].default_value = (*[min(1, c * 2) for c in col], 1) if not emit else (1, 1, 1, 1); L(g.outputs[2], p.inputs['Base Color'])
        if emit: L(i.outputs[0], p.inputs['Emission Color'])
    _m[name] = m; return m
def mesh(name, V, F, m, uv=None):
    q = bpy.data.meshes.new(name); q.from_pydata([B(*v) for v in V], [], F)
    if uv is not None:
        l = q.uv_layers.new(name='uv')
        for i, c in enumerate(uv): l.data[i].uv = c
    q.materials.append(m); q.update(); return q
def put(q, loc=(0, 0, 0), ry=0, scale=1, tilt=0):
    o = bpy.data.objects.new(q.name, q); o.location = B(*loc); o.rotation_euler = (math.radians(tilt), 0, math.radians(ry)); o.scale = (scale,) * 3 if np.isscalar(scale) else (scale[0], scale[2], scale[1]); bpy.context.scene.collection.objects.link(o); return o
def box(x0, y0, z0, x1, y1, z1, m, bev=0):
    V = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]; F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]; o = put(mesh('box', V, F, m)); o.data.validate()
    if bev: b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 2
    return o
def card(x0, y0, x1, y1, z, m): return put(mesh('card', [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)], m, [(0, 0), (1, 0), (1, 1), (0, 1)]))
def cyl(x, y0, z, y1, r, m, seg=20, r2=None, cell=None):
    """upright; cell = (column, row, n) of a label sheet wrapped round it"""
    r2 = r if r2 is None else r2; a = [2 * math.pi * i / seg for i in range(seg)]; V = [(x + r * math.sin(t), y0, z + r * math.cos(t)) for t in a] + [(x + r2 * math.sin(t), y1, z + r2 * math.cos(t)) for t in a]; F = [(i, (i + 1) % seg, seg + (i + 1) % seg, seg + i) for i in range(seg)] + [tuple(range(seg, 2 * seg)), tuple(reversed(range(seg)))]; uv = None
    if cell: c, w, n = cell; uv = []; [uv.extend([((c + (i / seg * 2) % 1.0001) / n, w / n), ((c + ((i + 1) / seg * 2 - 1e-4) % 1.0001) / n, w / n), ((c + ((i + 1) / seg * 2 - 1e-4) % 1.0001) / n, (w + 1) / n), ((c + (i / seg * 2) % 1.0001) / n, (w + 1) / n)]) for i in range(seg)]; uv += [((c + .5) / n, (w + .97) / n)] * (2 * seg)
    q = mesh('cyl', V, F, m, uv); [setattr(p, 'use_smooth', True) for p in q.polygons[:seg]]; return put(q)
def pack(w, h, d, m, c, r, n):
    """a carton whose sides all show cell (c, r) of an n x n label sheet"""
    V = [(x, y, z) for x in (-w / 2, w / 2) for y in (0, h) for z in (-d / 2, d / 2)]; F = [(1, 5, 7, 3), (4, 0, 2, 6), (0, 1, 3, 2), (5, 4, 6, 7), (3, 7, 6, 2)]; q = [(0, 0), (1, 0), (1, 1), (0, 1)]; uv = [((c + .02 + .96 * a) / n, (r + .02 + .96 * b) / n) for _ in range(4) for a, b in q] + [((c + .5) / n, (r + .95) / n)] * 4; return mesh('pack', V, F, m, uv)
def lamp(x, y, z, w, d, power, col=(1, .95, .88), down=True, rx=None):
    l = bpy.data.lights.new('l', 'AREA'); l.shape = 'RECTANGLE'; l.size = w; l.size_y = d; l.energy = power; l.color = col; o = bpy.data.objects.new('l', l); o.location = B(x, y, z); o.rotation_euler = (0, 0, 0) if rx is None else (math.radians(rx), 0, 0); bpy.context.scene.collection.objects.link(o); return o
def spot(x, y, z, power, col=(1, .8, .55), size=.06): l = bpy.data.lights.new('p', 'POINT'); l.energy = power; l.color = col; l.shadow_soft_size = size; o = bpy.data.objects.new('p', l); o.location = B(x, y, z); bpy.context.scene.collection.objects.link(o); return o

# ------------------------------------------------------------------ models
def fetch(name, res='1k'):
    import requests
    d = f'{CACHE}/models/{name}'; f = f'{d}/{name}_{res}.gltf'
    if not os.path.exists(f + '.ok'):
        g = requests.get(f'https://api.polyhaven.com/files/{name}', timeout=60).json()['gltf'][res]['gltf']; os.makedirs(d, exist_ok=True); open(f, 'wb').write(requests.get(g['url'], timeout=90).content)
        for p, q in g['include'].items():
            t = os.path.normpath(os.path.join(d, p)); assert t.startswith(d); os.makedirs(os.path.dirname(t), exist_ok=True); r = requests.get(q['url'], timeout=180); r.raise_for_status(); open(t, 'wb').write(r.content)
        open(f + '.ok', 'w').write('1')
    return f
def model(name, loc=(0, 0, 0), ry=0, scale=1.0, res='1k', parts=None):
    """a Poly Haven model, its middle at loc and its foot on loc.y; copies share their mesh"""
    if name not in _lib:
        old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=fetch(name, res)); new = [o for o in bpy.data.objects if o not in old]; M = [o for o in new if o.type == 'MESH' and (parts is None or parts(o.name))]; bpy.context.view_layer.update(); c = [o.matrix_world @ Vector(v) for o in M for v in o.bound_box]; lo = Vector([min(v[i] for v in c) for i in range(3)]); hi = Vector([max(v[i] for v in c) for i in range(3)]); off = Matrix.Translation(-Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z)))
        _lib[name] = ([(o.data, off @ o.matrix_world) for o in M], hi - lo); [bpy.data.objects.remove(o) for o in new]
    out = []; W = Matrix.Translation(B(*loc)) @ Matrix.Rotation(math.radians(ry), 4, 'Z') @ Matrix.Diagonal((scale, scale, scale, 1))
    for d, w in _lib[name][0]: o = bpy.data.objects.new(name, d); o.matrix_world = W @ w; bpy.context.scene.collection.objects.link(o); out.append(o)
    return out
def size(name): b = _lib[name][1]; return b.x, b.z, b.y

# ------------------------------------------------------------------ the camera
def shift(w, h, eye, px, near=.1):
    """looks straight at the plane z = 0 and sees exactly w x h metres of it (0,0 = lower left corner), like a view camera: upright things stay upright. eye = where the viewer stands"""
    s = bpy.context.scene; c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o; o.location = B(*eye); o.rotation_euler = (math.pi / 2, 0, 0); s.render.resolution_x = px; s.render.resolution_y = round(px * h / w); c.sensor_fit = 'HORIZONTAL'; c.sensor_width = 36; c.lens = 36 * eye[2] / w; c.shift_x = (w / 2 - eye[0]) / w; c.shift_y = (h / 2 - eye[1]) / w; c.clip_start = near; return o
def flat(w, h, px, dist=20):
    """no perspective at all: w x h metres round the origin's x, from y = 0 up"""
    s = bpy.context.scene; c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o; c.type = 'ORTHO'; c.ortho_scale = max(w, h); o.location = B(0, h / 2, dist); o.rotation_euler = (math.pi / 2, 0, 0); s.render.resolution_x = px; s.render.resolution_y = round(px * h / w); s.render.film_transparent = True; c.clip_end = 100; return o
def shoot(passes=()):
    """[h, w, 4 + ...] linear, rows top to bottom. passes: names of extra pictures, e.g. 'Normal', 'DiffCol', 'Depth'"""
    s = bpy.context.scene; v = s.view_layers[0]; f = tempfile.mktemp(suffix='.exr', dir=CACHE); s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_mode = 'RGBA'; s.render.image_settings.color_depth = '32'; s.render.filepath = f; bpy.ops.render.render(write_still=True); i = bpy.data.images.load(f); i.colorspace_settings.name = 'Non-Color'; a = np.empty(i.size[0] * i.size[1] * 4, np.float32); i.pixels.foreach_get(a); a = a.reshape(i.size[1], i.size[0], 4)[::-1].copy(); bpy.data.images.remove(i); os.remove(f); return a
