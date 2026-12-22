"""App icon maker. Uses the game's own car model, path traced in Blender (Cycles), finished with bloom and sparks.

  tools/lock.sh /opt/bvenv/bin/python tools/store/icon.py drift OUT.png [--px 1024] [--spp 160] [--pack public/assets/cars.bin]
  concepts: face, smash, line, drift.   --mode dark|tinted makes the iOS dark and tinted variants.
  --cache FILE.npz keeps the raw render there; when the file exists the slow render is skipped and only the finishing is redone.
Nothing here is loaded by the game."""
import sys, json, struct, math, random, os
import numpy as np, bpy
from mathutils import Vector, Matrix
from PIL import Image

MATTE, PAINT, PAINT2, GLASS, METAL, HEAD, TAIL, GLOW, RUBBER = range(9)
SODIUM, CYAN, MAGENTA = (1, .32, .045), (.022, .74, 1), (1, .027, .32)      # linear versions of #ff9a3c #29e0ff #ff2e9a
A = sys.argv[1:]
def opt(k, d): return type(d)(A[A.index(k)+1]) if k in A else d
CONCEPT, OUT, PX, SPP, MODE, CACHE = A[0], A[1], opt('--px', 1024), opt('--spp', 160), opt('--mode', 'any'), opt('--cache', '')
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); PACK = opt('--pack', ROOT+'/public/assets/cars.bin')
rnd = random.Random(7)

# ---------------------------------------------------------------- the car
def load(name):
    b = open(PACK, 'rb').read(); n = struct.unpack('<I', b[4:8])[0]; e = json.loads(b[8:8+n])['meshes'][name]; o = 8+n; vc = e['vc']
    g = lambda k, t, w: np.frombuffer(b, t, vc*w, o+e[k]).reshape(vc, w)
    P = g('pos', '<u2', 4)[:, :3]/65535*np.array(e['ext'])+np.array(e['lo']); N = g('nrm', np.int8, 4)[:, :3]/127.
    return dict(P=P, N=N, C=g('col', np.uint8, 4), M=g('mat', np.uint8, 4), I=np.frombuffer(b, '<u4' if e['i32'] else '<u2', e['ic'], o+e['idx']).reshape(-1, 3), meta=e['meta'])

def lin(c): c = np.asarray(c, float); return np.where(c <= .04045, c/12.92, ((c+.055)/1.055)**2.4)
def material(name, base=None, vcol=None, metal=0., rough=.5, coat=0., emit=None, power=0., spec=.5):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; p = t.nodes['Principled BSDF']
    p.inputs['Metallic'].default_value = metal; p.inputs['Roughness'].default_value = rough; p.inputs['Coat Weight'].default_value = coat; p.inputs['Coat Roughness'].default_value = .03; p.inputs['Specular IOR Level'].default_value = spec
    if vcol is not None:
        a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'col'; mx = t.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1
        mx.inputs[7].default_value = (*vcol, 1); t.links.new(a.outputs['Color'], mx.inputs[6]); t.links.new(mx.outputs[2], p.inputs['Base Color'])
    if base: p.inputs['Base Color'].default_value = (*base, 1)
    if emit: p.inputs['Emission Color'].default_value = (*emit, 1); p.inputs['Emission Strength'].default_value = power
    return m

def car(paint, paint2=(.9, .92, 1), lamps=26., dead=(), crumple=None, parts=None, name='rivet'):
    """dead: lamps (x sign) that are out. crumple: function on the point array. parts: {part number: 4x4 matrix or None}"""
    d = load(name); P = d['P'].copy(); P = crumple(P, d) if crumple else P; root = bpy.data.objects.new('car', None); bpy.context.collection.objects.link(root)
    mats = [material('matte', vcol=(1, 1, 1), rough=.45), material('paint', vcol=paint, metal=.55, rough=.26, coat=1), material('paint2', vcol=paint2, metal=.1, rough=.25, coat=1), material('glass', base=(.004, .006, .015), rough=.03, coat=1, spec=1),
            material('metal', vcol=(1, 1, 1), metal=1, rough=.16), material('head', base=(1, 1, 1), emit=(1, .93, .78), power=lamps), material('tail', base=(.3, 0, 0), emit=(1, .02, .03), power=14), material('glow', vcol=(1, 1, 1), emit=(1, .5, .1), power=2), material('rubber', base=(.012, .012, .016), rough=.6), material('deadlamp', base=(.10, .11, .14), rough=.12, coat=1)]
    tp = d['M'][d['I'][:, 0], 3]
    for part in np.unique(tp):
        if parts and part in parts and parts[part] is None: continue
        T = d['I'][tp == part]; u, inv = np.unique(T, return_inverse=True); T = inv.reshape(-1, 3); X = P[u]
        me = bpy.data.meshes.new(f'p{part}'); me.from_pydata([(x, -z, y) for x, y, z in X], [], T.tolist()); k = d['M'][u, 0]
        for m in mats: me.materials.append(m)
        fk = np.minimum(k[T[:, 0]], 8).astype(int); cx = X[T].mean(1)[:, 0]
        for s in dead: fk[(fk == HEAD) & (np.sign(cx) == s)] = 9
        me.polygons.foreach_set('material_index', fk); me.polygons.foreach_set('use_smooth', [True]*len(T))
        cl = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); c = np.ones((len(u), 4)); c[:, :3] = lin(d['C'][u, :3]/255.); cl.data.foreach_set('color', c.ravel()); me.update()
        if not crumple or part >= 10 and part <= 13: me.normals_split_custom_set_from_vertices([(x, -z, y) for x, y, z in d['N'][u]])
        else:    # bent metal keeps crisp folds
            mv = np.linalg.norm(X-d['P'][u], axis=1); nn = [(0., 0., 0.) if q > .004 else (x, -z, y) for q, (x, y, z) in zip(mv, d['N'][u])]; me.normals_split_custom_set_from_vertices(nn)
        ob = bpy.data.objects.new(f'part{part}', me); bpy.context.collection.objects.link(ob); ob.parent = root
        if parts and part in parts: ob.matrix_local = parts[part]
    return root

def noise(p, s):
    q = np.asarray(p)*s; return np.sin(q[:, 0]*1.7+np.sin(q[:, 1]*2.3)*1.3)*np.cos(q[:, 2]*1.9+np.sin(q[:, 0]*1.1))
def punch(at, r, push, fold=.35):
    """A dent: everything near `at` is pushed along `push`, with creases."""
    def f(P, d):
        at_ = np.array(at); D = np.linalg.norm(P-at_, axis=1); w = np.clip(1-D/r, 0, 1)**1.35; wheel = (d['M'][:, 3] >= 10) & (d['M'][:, 3] <= 13); w = np.where(wheel, 0, w)
        crease = 1+fold*noise(P, 9)+fold*.7*noise(P, 21); return P+np.array(push)*(w*crease)[:, None]
    return f
def chain(*fs):
    def f(P, d):
        for g in fs: P = g(P, d)
        return P
    return f

# ---------------------------------------------------------------- the street
def road(wet=.5, dark=1., size=60, lo=.05):
    bpy.ops.mesh.primitive_plane_add(size=size); o = bpy.context.object; m = material('road', base=(.012*dark, .012*dark, .02*dark), rough=.3, spec=.9); o.data.materials.append(m); t = m.node_tree; p = t.nodes['Principled BSDF']
    co = t.nodes.new('ShaderNodeTexCoord'); n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1.1; n.inputs['Detail'].default_value = 5; r = t.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value = .42; r.inputs[2].default_value = .62; r.inputs[3].default_value = lo; r.inputs[4].default_value = lo+.42*(1-wet)
    t.links.new(co.outputs['Object'], n.inputs['Vector']); t.links.new(n.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], p.inputs['Roughness'])
    g = t.nodes.new('ShaderNodeTexNoise'); g.inputs['Scale'].default_value = 60; g.inputs['Detail'].default_value = 3; b = t.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = .10; b.inputs['Distance'].default_value = .02
    t.links.new(co.outputs['Object'], g.inputs['Vector']); t.links.new(g.outputs[0], b.inputs['Height']); t.links.new(b.outputs[0], p.inputs['Normal']); return o
def paint_line(C, R, a0, a1, w, col, dash=0, gap=0):
    """Road paint along a bend around C, degrees; dashed when dash > 0."""
    m = material('line', base=col, rough=.4); a = a0
    while a < a1:
        e = min(a1, a+dash) if dash else a1; n = max(2, int((e-a)/2)+1); T = [math.radians(a+(e-a)*i/(n-1)) for i in range(n)]; v = [(C[0]+q*math.cos(t), C[1]+q*math.sin(t), .004) for t in T for q in (R-w/2, R+w/2)]; me = bpy.data.meshes.new('l'); me.from_pydata(v, [], [(2*i, 2*i+1, 2*i+3, 2*i+2) for i in range(n-1)]); me.materials.append(m); bpy.context.collection.objects.link(bpy.data.objects.new('line', me)); a = e+gap if dash else a1
def tube(points, col, power, r=.05, cyclic=False, kinks=False):
    cu = bpy.data.curves.new('tube', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 6; cu.use_fill_caps = True; s = cu.splines.new('POLY'); s.points.add(len(points)-1)
    for q, v in zip(s.points, points): q.co = (*v, 1)
    s.use_cyclic_u = cyclic; o = bpy.data.objects.new('tube', cu); bpy.context.collection.objects.link(o); cu.materials.append(material('neon', base=(0, 0, 0), emit=col, power=power)); return o
def area(loc, to, col, power, sx, sy=None, spec=True):
    l = bpy.data.lights.new('a', 'AREA'); l.energy = power; l.color = col; l.shape = 'RECTANGLE'; l.size = sx; l.size_y = sy or sx; o = bpy.data.objects.new('a', l); bpy.context.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(to)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False; return o
def world(top, hor, strength=1.):
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; t = w.node_tree; bg = t.nodes['Background']; g = t.nodes.new('ShaderNodeTexGradient'); m = t.nodes.new('ShaderNodeMapping'); c = t.nodes.new('ShaderNodeTexCoord'); r = t.nodes.new('ShaderNodeValToRGB')
    m.inputs['Rotation'].default_value = (0, math.pi/2, 0); t.links.new(c.outputs['Generated'], m.inputs[0]); t.links.new(m.outputs[0], g.inputs[0]); t.links.new(g.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = strength
    e = r.color_ramp.elements; e[0].position = .0; e[0].color = (*hor, 1); e[1].position = .5; e[1].color = (*top, 1)
def camera(loc, to, lens, roll=0., dof=None):
    c = bpy.data.cameras.new('c'); c.lens = lens; o = bpy.data.objects.new('c', c); bpy.context.collection.objects.link(o); o.location = loc; o.rotation_euler = ((Vector(to)-Vector(loc)).to_track_quat('-Z', 'Y') @ Matrix.Rotation(roll, 4, 'Z').to_quaternion()).to_euler(); bpy.context.scene.camera = o
    if dof: c.dof.use_dof = True; c.dof.focus_distance = dof[0]; c.dof.aperture_fstop = dof[1]
    return o
def render():
    if CACHE and os.path.exists(CACHE): d = np.load(CACHE); return d['c'].astype(np.float32), d['a'].astype(np.float32)
    s = bpy.context.scene; s.cycles.use_adaptive_sampling = True; s.cycles.adaptive_threshold = .03; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = SPP; s.cycles.use_denoising = True; s.cycles.max_bounces = 4; s.cycles.caustics_reflective = False; s.cycles.sample_clamp_indirect = 6; s.render.resolution_x = s.render.resolution_y = PX; s.render.film_transparent = False
    s.view_settings.view_transform = 'Raw'; f = OUT+'.exr'; s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '32'; s.render.image_settings.color_mode = 'RGBA'; s.render.filepath = f; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(f); a = np.array(im.pixels[:], np.float32).reshape(PX, PX, 4)[::-1]; os.remove(f); c, al = a[..., :3].copy(), a[..., 3].copy()
    if CACHE: np.savez_compressed(CACHE, c=c.astype(np.float16), a=al.astype(np.float16))
    return c, al
def car_mask():
    """1 where the car is, 0 elsewhere: a quick second render of the car alone."""
    f = CACHE.replace('.npz', '_mask.png') if CACHE else OUT+'_mask.png'
    if not (CACHE and os.path.exists(f)):
        s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = 12; s.cycles.use_denoising = False; s.cycles.max_bounces = 0; s.render.film_transparent = True; s.render.resolution_x = s.render.resolution_y = PX; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.render.image_settings.color_depth = '8'; s.render.filepath = f
        for o in bpy.data.objects: o.hide_render = not o.name.startswith('part') and o.type == 'MESH'
        bpy.ops.render.render(write_still=True)
    m = np.asarray(Image.open(f).convert('RGBA').resize((PX, PX), Image.LANCZOS), np.float32)[..., 3]/255
    if not CACHE: os.remove(f)
    return m
def variant(img, glow):
    """any: as is. dark: the scene melts into transparency so iOS shows its own dark plate. tinted: grey on black, iOS adds the colour.
    glow = where light should survive outside the car (0..1)."""
    if MODE == 'any': return save(img)
    keep = np.clip(np.maximum(car_mask(), glow), 0, 1)
    if MODE == 'dark': return save(img, keep)
    l = (img@np.array([.30, .59, .11]))*keep; l = np.clip(l*1.25, 0, 1)**.85; save(np.repeat(l[..., None], 3, 2))
def project(p):
    from bpy_extras.object_utils import world_to_camera_view as w; e = bpy.context.scene.render; e.resolution_x = e.resolution_y = PX; bpy.context.view_layer.update(); v = w(bpy.context.scene, bpy.context.scene.camera, Vector(p)); return v.x*PX, (1-v.y)*PX

# ---------------------------------------------------------------- finishing, in linear light
def blur(a, s):
    k = max(1, int(s*3)); x = np.arange(-k, k+1); g = np.exp(-x*x/(2*s*s)); g /= g.sum(); n = a.shape[0]+2*k; F = np.fft.rfft(g, n)
    for ax in (0, 1): a = np.moveaxis(np.fft.irfft(np.fft.rfft(np.moveaxis(a, ax, 0), n, axis=0)*F.reshape(-1, *([1]*(a.ndim-1))), n, axis=0)[k:-k], 0, ax)
    return a
def bloom(a, thr=1., amt=(.5, .35, .25), knee=60.):
    hi = np.clip(a-thr, 0, knee); u = PX/1024; return a+blur(hi, 5*u)*amt[0]*.35+blur(hi, 18*u)*amt[1]*.35+blur(hi, 60*u)*amt[2]*.35
def about(part_pivot, rx=0., ry=0., rz=0., move=(0, 0, 0)):
    """Turn a loose part around its hinge. Pivot in game space, degrees."""
    p = Vector((part_pivot[0], -part_pivot[2], part_pivot[1])); R = Matrix.Rotation(math.radians(rz), 4, 'Z') @ Matrix.Rotation(math.radians(ry), 4, 'Y') @ Matrix.Rotation(math.radians(rx), 4, 'X'); return Matrix.Translation(p+Vector(move)) @ R @ Matrix.Translation(-p)
def backdrop(y, cz, r, inner, outer, power, sky=(.012, .010, .05)):
    """City glow: a big soft disc of light on a far wall."""
    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, y, 0), rotation=(math.pi/2, 0, 0)); o = bpy.context.object; m = bpy.data.materials.new('sky'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); out = t.nodes.new('ShaderNodeOutputMaterial'); e = t.nodes.new('ShaderNodeEmission'); c = t.nodes.new('ShaderNodeTexCoord'); v = t.nodes.new('ShaderNodeVectorMath'); v.operation = 'DISTANCE'; v.inputs[1].default_value = (0, cz, 0); k = t.nodes.new('ShaderNodeValToRGB'); d = t.nodes.new('ShaderNodeMath'); d.operation = 'DIVIDE'; d.inputs[1].default_value = r
    t.links.new(c.outputs['Object'], v.inputs[0]); t.links.new(v.outputs['Value'], d.inputs[0]); t.links.new(d.outputs[0], k.inputs[0]); t.links.new(k.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], out.inputs[0]); e.inputs[1].default_value = power
    q = k.color_ramp; q.interpolation = 'EASE'; q.elements[0].color = (*inner, 1); q.elements[1].position = 1; q.elements[1].color = (*[x/power for x in sky], 1); mid = q.elements.new(.45); mid.color = (*outer, 1); o.data.materials.append(m); return o
def towers(y, seed=5, lit=((1, .62, .25), (.55, .85, 1))):
    """Dark blocks with a few lit windows in front of the glow."""
    r = random.Random(seed); dark = material('tower', base=(.004, .004, .012), rough=.5); win = [material('win', base=(0, 0, 0), emit=c, power=1.3) for c in lit]; x = -6.5
    while x < 6.5:
        w = r.uniform(.5, 1.0); h = r.uniform(1.5, 3.1)+.25*abs(x); bpy.ops.mesh.primitive_cube_add(size=1, location=(x+w/2, y, h/2)); o = bpy.context.object; o.scale = (w*.96, .4, h); o.data.materials.append(dark); vs, fs, mi = [], [], []
        for i in range(int(w/.085)):
            for j in range(int(h/.115)):
                if r.random() < .26: a, b = x+.04+i*.085, .1+j*.115; n = len(vs); vs += [(a, y+.21, b), (a+.036, y+.21, b), (a+.036, y+.21, b+.05), (a, y+.21, b+.05)]; fs.append((n, n+1, n+2, n+3)); mi.append(r.randrange(2))
        if vs: me = bpy.data.meshes.new('w'); me.from_pydata(vs, [], fs); [me.materials.append(q) for q in win]; me.polygons.foreach_set('material_index', mi); bpy.context.collection.objects.link(bpy.data.objects.new('w', me))
        x += w+r.uniform(0, .35)
def sparks(a, x, y, n, ang, spread, length, col=(1, .42, .08), width=2.2, power=9., grav=.5, seed=3):
    """Curved streaks thrown from a point; ang in degrees, 0 = right, 90 = up."""
    r = random.Random(seed); S = 2; from PIL import ImageDraw; L = Image.new('F', (PX*S, PX*S), 0); d = ImageDraw.Draw(L); u = PX/1024*S
    for _ in range(n):
        t = math.radians(ang+r.gauss(0, spread)); v = length*u*(.25+r.random()**1.6*1.1); vx, vy = math.cos(t)*v, -math.sin(t)*v; b = .35+r.random()*.65; s0 = r.random()*.45; s1 = min(1, s0+.18+r.random()*.35); w = width*u*(.5+r.random())
        pt = lambda s: (x*S+vx*s, y*S+vy*s+grav*v*s*s)
        for i in range(10):
            s, e = s0+(s1-s0)*i/10, s0+(s1-s0)*(i+1)/10; d.line([pt(s), pt(e)], fill=float(b*((i+1)/10)**1.5), width=max(1, int(w*(.35+.65*(i+1)/10))))
        (hx, hy), q = pt(s1), w*.5; d.ellipse([hx-q, hy-q, hx+q, hy+q], fill=float(b))
    m = np.asarray(L.resize((PX, PX), Image.BOX)); return a+m[..., None]*np.array(col)*power+np.clip(m-.45, 0, 1)[..., None]*power
def film(a, exposure=1., sat=1.12, vig=.35):
    a = np.maximum(a*exposure, 0); y, x = np.mgrid[0:PX, 0:PX]/PX-.5; a = a*(1-vig*np.clip((x*x+y*y)*2, 0, 1))[..., None]
    a = (a*(2.51*a+.03))/(a*(2.43*a+.59)+.14); l = a@np.array([.2126, .7152, .0722]); a = np.clip(l[..., None]+(a-l[..., None])*sat, 0, 1); return np.where(a <= .0031308, a*12.92, 1.055*a**(1/2.4)-.055)
def save(a, alpha=None):
    im = Image.fromarray((np.clip(a, 0, 1)*255+.5).astype(np.uint8))
    if alpha is not None: im.putalpha(Image.fromarray((np.clip(alpha, 0, 1)*255+.5).astype(np.uint8)))
    im.save(OUT, optimize=True); print('saved', OUT, im.size, im.mode)
def screen_glow(cx, cy, rx, ry, col, p=2.): y, x = np.mgrid[0:PX, 0:PX]/PX; return np.exp(-(((x-cx)/rx)**2+((y-cy)/ry)**2)**(p/2))[..., None]*np.array(col)

RED = (.80, .012, .022)
bpy.ops.wm.read_factory_settings(use_empty=True)
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'icon_concepts.py')).read())
globals()[CONCEPT]()
