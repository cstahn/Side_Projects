"""App icon maker v0.2. The game's own car (public/assets/cars.bin), path traced in Blender (Cycles) with the materials of tools/blender/studio.py, real light, real tyre smoke, then a camera's finish (bloom, tone curve).

  tools/lock.sh /opt/bvenv/bin/python tools/store/icon.py <concept> OUT.png [--px 1024] [--spp 192] [--smoke cloud.vdb from smoke.py] [--pack cars.bin]
  concepts are in icon_concepts.py: launch (the one in the app), slide, slide_sun, breach.
  The icon in the app was made like this (B = /opt/bvenv/bin/python, about 3 + 10 minutes with two threads):
    tools/lock.sh $B tools/store/smoke.py /tmp/smoke.vdb --slip -32 --turn 22 --secs 1.9 --speed 9 --fat 1.5 --cell .042
    tools/lock.sh $B tools/store/icon.py launch <appiconset>/icon.png --smoke /tmp/smoke.vdb --cache /tmp/launch.npz      then the same with --mode dark (icon-dark.png) and --mode tinted (icon-tinted.png), seconds each
  --mode any | dark | tinted     iOS wants three pictures: normal (opaque), dark (car and light on nothing, the phone puts its own dark plate behind) and tinted (grey on black, the phone adds the colour)
  --cache FILE.npz               keeps the raw render there; when it exists the slow part is skipped and only the finish is done again
  --clay                         no materials, fast: for finding the camera
Space: metres, z up. A car stands at the origin and its nose looks along +y; its right side is +x. Nothing here is loaded by the game."""
import sys, os, math, random, time, warnings
warnings.filterwarnings('ignore')
import numpy as np, bpy, bmesh
from mathutils import Vector, Matrix, Euler
from PIL import Image
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')); sys.path.insert(0, ROOT+'/tools/blender'); import studio
A = sys.argv[1:]; opt = lambda k, d: type(d)(A[A.index(k)+1]) if k in A else d
CONCEPT, OUT, PX, SPP, MODE, CACHE, SMOKE = A[0], os.path.abspath(A[1]), opt('--px', 1024), opt('--spp', 192), opt('--mode', 'any'), opt('--cache', ''), opt('--smoke', ''); PACK = opt('--pack', ROOT+'/public/assets/cars.bin')
rnd = random.Random(opt('--seed', 7)); K = studio.KIND.index; SHUTTER = 1/90      # seconds the shutter is open
S = lambda: bpy.context.scene
WARM, SUN, NEUTRAL, COOL = (1, .60, .30), (1, .43, .14), (1, .96, .90), (.46, .68, 1)

# ---------------------------------------------------------------- small helpers
def node(t, kind, inp=None, **k):
    n = t.nodes.new(kind)
    for a, b in k.items(): setattr(n, a, b)
    for i, v in (inp or {}).items(): n.inputs[i].default_value = v
    return n
def simple(name, base=(.5, .5, .5), rough=.5, metal=0., emit=None, power=0., coat=0., spec=.5):
    m = bpy.data.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF'].inputs; p['Base Color'].default_value = (*base, 1); p['Roughness'].default_value = rough; p['Metallic'].default_value = metal; p['Coat Weight'].default_value = coat; p['Specular IOR Level'].default_value = spec
    if emit: p['Emission Color'].default_value = (*emit, 1); p['Emission Strength'].default_value = power
    return m
def put(name, me, mat=None):
    if mat: me.materials.append(mat)
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o
def move(o, velocity=(0, 0, 0), spin=(0, 0, 0)):
    """Motion blur: where it is half a shutter before and after now. Metres and radians per second."""
    s = S(); l, r = o.location.copy(), o.rotation_euler.copy()
    for f, k in ((0, -1), (2, 1)):
        o.location = l+Vector(velocity)*k/s.render.fps; o.rotation_euler = Euler([a+b*k/s.render.fps for a, b in zip(r, spin)]); o.keyframe_insert('location', frame=f); o.keyframe_insert('rotation_euler', frame=f)
    act = o.animation_data.action
    for fc in (act.fcurves if hasattr(act, 'fcurves') else [c for l in act.layers for st in l.strips for b in st.channelbags for c in b.fcurves]):
        for q in fc.keyframe_points: q.interpolation = 'LINEAR'

# ---------------------------------------------------------------- the car
PART = dict(shell=0, bumperF=1, bumperR=2, hood=3, trunk=4, doorL=5, doorR=6, mirrorL=7, mirrorR=8, spoiler=9, wheelFL=10, wheelFR=11, wheelRL=12, wheelRR=13, glassF=14, glassR=15, lights=18, extra=19)
def car(name='rivet', paint='a8200f', paint2='d9d5cb', flake=.35, lamps=1., steer=0., speed=0., bend=None, parts=None, off=(), droop=0.):
    """droop: metres the wheels hang down when nothing is under them. steer: degrees, + = to its left. speed: m/s, for the turning wheels. bend: function (points, kinds, parts) -> points, for dents. parts: {name: matrix}. off: names of parts that are gone."""
    P, N, C, M, I, meta = studio.load(PACK, name); P0 = P; P = P.copy() if bend is None else bend(P.copy(), M[:, 0], M[:, 3]); root = bpy.data.objects.new('car', None); bpy.context.collection.objects.link(root); root['zR'] = meta['zR']
    lin = np.where(C[:, :3] > .04045, ((C[:, :3]+.055)/1.055)**2.4, C[:, :3]/12.92); mats = {}; tp = M[I[:, 0], 3]; NAME = {v: k for k, v in PART.items()}
    q = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], 1)
    for part in np.unique(tp):
        nm = NAME.get(int(part), f'p{part}')
        if nm in off: continue
        T = I[tp == part]; u, inv = np.unique(T, return_inverse=True); T = inv.reshape(-1, 3); X = q(P[u]); W = q(N[u]); W /= np.maximum(np.linalg.norm(W, axis=1, keepdims=True), 1e-6); a, b, c = (X[T[:, i]] for i in range(3)); T = T[np.linalg.norm(np.cross(b-a, c-a), axis=1) > 1e-10]
        wheel = 10 <= part <= 13; pv = meta['piv'].get(nm) if wheel else None; origin = np.array([pv[0], -pv[2], pv[1]]) if wheel else np.zeros(3); me = bpy.data.meshes.new(nm); me.from_pydata((X-origin).tolist(), [], T.tolist()); k = M[u, 0][T[:, 0]]; used = sorted(set(k.tolist())); slot = {x: i for i, x in enumerate(used)}
        for x in used:
            if x not in mats: mats[x] = studio.material(studio.KIND[x], studio.lin(paint), studio.lin(paint2), flake, lamps)
            me.materials.append(mats[x])
        me.polygons.foreach_set('material_index', np.array([slot[x] for x in k.tolist()], np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(T), bool)); me.update()
        col = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); col.data.foreach_set('color', np.concatenate([lin[u], np.ones((len(u), 1))], 1).astype(np.float32).ravel()); g = me.attributes.new('gloss', 'FLOAT', 'POINT'); g.data.foreach_set('value', (M[u, 1]/255).astype(np.float32))
        moved = np.linalg.norm(P[u]-P0[u], axis=1) > .003; W[moved] = 0; me.normals_split_custom_set_from_vertices(W.tolist())       # bent metal gets its own, crisp shading
        o = put('car.'+nm, me); o.parent = root
        if wheel: o.location = origin-np.array([0, 0, droop]); o.rotation_mode = 'XYZ'; o.rotation_euler = (0, 0, math.radians(steer) if part < 12 else 0); r = meta['wheelR'][0 if part < 12 else 1]; speed and move(o, spin=(-speed/r, 0, 0))
        if parts and nm in parts: o.matrix_local = parts[nm]
    return root
def hinge(pivot, rx=0., ry=0., rz=0., shift=(0, 0, 0)):
    p = Vector(pivot); return Matrix.Translation(p+Vector(shift)) @ Euler([math.radians(a) for a in (rx, ry, rz)]).to_matrix().to_4x4() @ Matrix.Translation(-p)
def dent(at, r, push, fold=.35):
    """Bends everything near `at` (car space, metres) along `push`, with folds. Wheels, glass and lamps stay whole."""
    at, push = np.array([at[0], at[2], -at[1]]), np.array([push[0], push[2], -push[1]])
    def f(P, kind, part):
        w = np.clip(1-np.linalg.norm(P-at, axis=1)/r, 0, 1)**1.3; w[(part >= 10) & (part <= 13)] = 0; n = lambda s: np.sin(P[:, 0]*s+np.sin(P[:, 1]*s*1.3)*1.3)*np.cos(P[:, 2]*s*1.1+np.sin(P[:, 0]*s*.7)); return P+push*(w*(1+fold*n(9)+fold*.6*n(23)))[:, None]
    return f
def chain(*fs):
    def f(P, k, p):
        for g in fs: P = g(P, k, p)
        return P
    return f

# ---------------------------------------------------------------- the world around it
def road(wet=.5, base=.030, speed=(0, 0), size=80, lines=(), rough=(.10, .36)):
    """Asphalt: stones the size of stones, a film of water in patches. lines: (x, width, dash, gap, turn in degrees) of worn white paint. speed: how the ground runs under the camera, m/s."""
    me = bpy.data.meshes.new('road'); h = size/2; me.from_pydata([(-h, -h, 0), (h, -h, 0), (h, h, 0), (-h, h, 0)], [], [(0, 1, 2, 3)]); m = simple('asphalt', (base, base, base*1.04), .8, spec=.5); o = put('road', me, m); t = m.node_tree; L = t.links.new; p = t.nodes['Principled BSDF']; co = node(t, 'ShaderNodeTexCoord').outputs['Object']
    big = node(t, 'ShaderNodeTexNoise', {'Scale': .8, 'Detail': 6., 'Roughness': .62}); L(co, big.inputs['Vector']); pud = node(t, 'ShaderNodeMapRange', {1: .62-.30*wet, 2: .86-.30*wet, 3: 0., 4: 1.}, interpolation_type='SMOOTHSTEP'); L(big.outputs[0], pud.inputs[0])
    st = node(t, 'ShaderNodeTexVoronoi', {'Scale': 95.}); L(co, st.inputs['Vector']); fine = node(t, 'ShaderNodeTexNoise', {'Scale': 320., 'Detail': 3.}); L(co, fine.inputs['Vector']); hgt = node(t, 'ShaderNodeMath', {1: .5}, operation='MULTIPLY_ADD'); L(fine.outputs[0], hgt.inputs[0]); L(st.outputs['Distance'], hgt.inputs[2])
    dry = node(t, 'ShaderNodeMath', {0: 1.}, operation='SUBTRACT'); L(pud.outputs[0], dry.inputs[1]); st2 = node(t, 'ShaderNodeMath', {1: .16, 2: .03}, operation='MULTIPLY_ADD'); L(dry.outputs[0], st2.inputs[0]); b = node(t, 'ShaderNodeBump', {'Distance': .006}); L(hgt.outputs[0], b.inputs['Height']); L(st2.outputs[0], b.inputs['Strength']); L(b.outputs[0], p.inputs['Normal'])
    ro = node(t, 'ShaderNodeMapRange', {1: 0., 2: 1., 3: rough[0], 4: rough[1]}); L(dry.outputs[0], ro.inputs[0]); L(ro.outputs[0], p.inputs['Roughness'])
    tone = node(t, 'ShaderNodeMapRange', {1: .2, 2: .8, 3: .65, 4: 1.35}); L(fine.outputs[0], tone.inputs[0]); mix = node(t, 'ShaderNodeMix', {0: 1.}, data_type='RGBA', blend_type='MULTIPLY'); L(tone.outputs[0], mix.inputs[7]); mix.inputs[6].default_value = (base, base, base*1.04, 1); last = mix.outputs[2]
    for x, w, dash, gap, turn in lines:
        mp = node(t, 'ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, 0, math.radians(turn)); mp.vector_type = 'POINT'; L(co, mp.inputs[0]); s = node(t, 'ShaderNodeSeparateXYZ'); L(mp.outputs[0], s.inputs[0])
        d = node(t, 'ShaderNodeMath', {1: x}, operation='SUBTRACT'); L(s.outputs[0], d.inputs[0]); ab = node(t, 'ShaderNodeMath', operation='ABSOLUTE'); L(d.outputs[0], ab.inputs[0]); on = node(t, 'ShaderNodeMath', {1: w/2}, operation='LESS_THAN'); L(ab.outputs[0], on.inputs[0]); mask = on.outputs[0]
        if dash: q = node(t, 'ShaderNodeMath', {1: dash+gap}, operation='FLOORED_MODULO'); L(s.outputs[1], q.inputs[0]); c = node(t, 'ShaderNodeMath', {1: dash}, operation='LESS_THAN'); L(q.outputs[0], c.inputs[0]); mu = node(t, 'ShaderNodeMath', operation='MULTIPLY'); L(mask, mu.inputs[0]); L(c.outputs[0], mu.inputs[1]); mask = mu.outputs[0]
        wear = node(t, 'ShaderNodeMapRange', {1: .30, 2: .46, 3: .25, 4: 1.}); L(fine.outputs[0], wear.inputs[0]); mu = node(t, 'ShaderNodeMath', operation='MULTIPLY'); L(mask, mu.inputs[0]); L(wear.outputs[0], mu.inputs[1]); mx = node(t, 'ShaderNodeMix', data_type='RGBA'); L(mu.outputs[0], mx.inputs[0]); L(last, mx.inputs[6]); mx.inputs[7].default_value = (.62, .62, .58, 1); last = mx.outputs[2]
    L(last, p.inputs['Base Color']); any(speed) and move(o, (*speed, 0)); return o
def cloud(root=None, col=(.86, .87, .90), density=9., ahead=.35, scale=1., mirror=False, at=(0, 0, 0), turn=0.):
    """The tyre smoke of smoke.py. It hangs on the car, because it was made in the car's space; without a car it stays on the road (at, turn in degrees)."""
    if not SMOKE: return None
    v = bpy.data.volumes.new('smoke'); v.filepath = os.path.abspath(SMOKE); o = bpy.data.objects.new('smoke', v); bpy.context.collection.objects.link(o); o.parent = root; o.location = at; o.rotation_euler = (0, 0, math.radians(turn)); o.scale = (-scale if mirror else scale, scale, scale); m = bpy.data.materials.new('smoke'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); out = node(t, 'ShaderNodeOutputMaterial'); p = node(t, 'ShaderNodeVolumePrincipled'); p.inputs['Color'].default_value = (*col, 1); p.inputs['Density'].default_value = density; p.inputs['Anisotropy'].default_value = ahead; t.links.new(p.outputs[0], out.inputs['Volume']); v.materials.append(m); return o
def soft(loc, to, col, power, sx, sy=None, seen=False, mirrored=True):
    """A soft box, as in a car photographer's studio. Its picture lies on the paint: long and narrow gives a crisp line along the body."""
    l = bpy.data.lights.new('soft', 'AREA'); l.energy = power; l.color = col; l.shape = 'RECTANGLE'; l.size = sx; l.size_y = sy or sx; o = bpy.data.objects.new('soft', l); bpy.context.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(to)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = seen; o.visible_glossy = mirrored; return o
def spot(loc, to, col, power, angle=50, blend=.6, r=.06):
    l = bpy.data.lights.new('spot', 'SPOT'); l.energy = power; l.color = col; l.spot_size = math.radians(angle); l.spot_blend = blend; l.shadow_soft_size = r; o = bpy.data.objects.new('spot', l); bpy.context.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(to)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
def sky(low, high, power=1., glow=None, at=(0, -1, .05), wide=.35, strength=4.):
    """The world: a sky from the horizon (low) to straight up (high), a dark ground, and one glow in it (a sun behind haze, a lit city)."""
    w = bpy.data.worlds.new('w'); S().world = w; w.use_nodes = True; t = w.node_tree; L = t.links.new; bg = t.nodes.get('Background') or node(t, 'ShaderNodeBackground'); out = t.nodes.get('World Output') or node(t, 'ShaderNodeOutputWorld'); L(bg.outputs[0], out.inputs[0]); bg.inputs[1].default_value = power
    c = node(t, 'ShaderNodeTexCoord').outputs['Generated']; s = node(t, 'ShaderNodeSeparateXYZ'); L(c, s.inputs[0]); r = node(t, 'ShaderNodeValToRGB'); L(s.outputs[2], r.inputs[0]); r.color_ramp.interpolation = 'EASE'; e = r.color_ramp.elements; e[0].position = 0; e[0].color = (*low, 1); e[1].position = .55; e[1].color = (*high, 1); last = r.outputs[0]
    if glow:
        d = node(t, 'ShaderNodeVectorMath', operation='DISTANCE'); L(c, d.inputs[0]); d.inputs[1].default_value = Vector(at).normalized(); f = node(t, 'ShaderNodeMath', {1: wide}, operation='DIVIDE'); L(d.outputs['Value'], f.inputs[0]); q = node(t, 'ShaderNodeMath', {1: 2.}, operation='POWER'); L(f.outputs[0], q.inputs[0]); n = node(t, 'ShaderNodeMath', {1: -1.}, operation='MULTIPLY'); L(q.outputs[0], n.inputs[0]); x = node(t, 'ShaderNodeMath', operation='EXPONENT'); L(n.outputs[0], x.inputs[0]); a = node(t, 'ShaderNodeMix', {0: 1.}, data_type='RGBA', blend_type='ADD'); a.inputs[6].default_value = (0, 0, 0, 1); k = node(t, 'ShaderNodeMix', data_type='RGBA'); L(x.outputs[0], k.inputs[0]); k.inputs[6].default_value = (0, 0, 0, 1); k.inputs[7].default_value = (*[v*strength for v in glow], 1); L(last, a.inputs[6]); L(k.outputs[2], a.inputs[7]); last = a.outputs[2]
    L(last, bg.inputs[0])
def camera(loc, to, lens, roll=0., focus=None, f=4.):
    c = bpy.data.cameras.new('cam'); c.lens = lens; o = bpy.data.objects.new('cam', c); bpy.context.collection.objects.link(o); o.location = loc; o.rotation_euler = ((Vector(to)-Vector(loc)).to_track_quat('-Z', 'Y') @ Matrix.Rotation(math.radians(roll), 4, 'Z').to_quaternion()).to_euler(); S().camera = o
    if focus: c.dof.use_dof = True; c.dof.focus_distance = (Vector(focus)-Vector(loc)).length; c.dof.aperture_fstop = f
    return o

# ---------------------------------------------------------------- what flies about
def chunk(size, mat, flat=.75):
    """A broken piece of concrete: the hull of a few random points, edges chipped."""
    b = bmesh.new(); [b.verts.new([rnd.gauss(0, 1)*size*k for k in (.5, .42, .5*flat)]) for _ in range(13)]; r = bmesh.ops.convex_hull(b, input=b.verts); bmesh.ops.delete(b, geom=[v for v in b.verts if not v.link_faces], context='VERTS'); bmesh.ops.bevel(b, geom=b.edges[:], offset=size*.035, segments=1, affect='EDGES'); me = bpy.data.meshes.new('chunk'); b.to_mesh(me); b.free(); return put('chunk', me, mat)
def shard(size, mat, thick=.005):
    """A piece of window glass: three to five corners, thin as glass is."""
    n = rnd.choice((3, 3, 4, 5)); a = sorted(rnd.uniform(0, 6.283) for _ in range(n)); pts = [(math.cos(t)*size*rnd.uniform(.35, 1), math.sin(t)*size*rnd.uniform(.35, 1)) for t in a]; me = bpy.data.meshes.new('shard'); me.from_pydata([(x, y, z) for z in (-thick/2, thick/2) for x, y in pts], [], [tuple(reversed(range(n))), tuple(range(n, 2*n))]+[(i, (i+1) % n, n+(i+1) % n, n+i) for i in range(n)]); return put('shard', me, mat)
def concrete():
    m = simple('concrete', (.40, .385, .36), .9); t = m.node_tree; n = node(t, 'ShaderNodeTexNoise', {'Scale': 9., 'Detail': 8.}); c = node(t, 'ShaderNodeTexCoord'); t.links.new(c.outputs['Object'], n.inputs['Vector']); r = node(t, 'ShaderNodeValToRGB'); r.color_ramp.elements[0].color = (.20, .19, .175, 1); r.color_ramp.elements[1].color = (.50, .48, .45, 1); r.color_ramp.elements[0].position = .3; r.color_ramp.elements[1].position = .7; t.links.new(n.outputs[0], r.inputs[0]); p = t.nodes['Principled BSDF']; t.links.new(r.outputs[0], p.inputs['Base Color']); b = node(t, 'ShaderNodeBump', {'Strength': .5, 'Distance': .02}); t.links.new(n.outputs[0], b.inputs['Height']); t.links.new(b.outputs[0], p.inputs['Normal']); return m
def glass():
    m = bpy.data.materials.new('glass'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); out = node(t, 'ShaderNodeOutputMaterial'); f = node(t, 'ShaderNodeFresnel', {0: 1.6}); a = node(t, 'ShaderNodeBsdfTransparent', {0: (.80, .93, .90, 1)}); g = node(t, 'ShaderNodeBsdfGlossy', {'Roughness': .02}); x = node(t, 'ShaderNodeMixShader'); t.links.new(f.outputs[0], x.inputs[0]); t.links.new(a.outputs[0], x.inputs[1]); t.links.new(g.outputs[0], x.inputs[2]); t.links.new(x.outputs[0], out.inputs[0]); return m
def burst(make, n, at, axis, spread, speed, size, near=.1, far=1.6, clear=None, keep=None):
    """n pieces thrown from `at`: position = path so far, blur = the speed they have. size = (small, big), most are small. keep(v): False = not there."""
    ax = Vector(axis).normalized(); done = 0; tries = 0; made = []
    while done < n and tries < n*30:
        tries += 1; d = (ax+Vector([rnd.gauss(0, spread) for _ in range(3)])).normalized(); t = near+(far-near)*rnd.random()**.8; s = size[0]+(size[1]-size[0])*rnd.random()**3; p = Vector(at)+d*t*(1.15-.4*s/size[1]); p.z = max(p.z-.12*t*t, s*.35)
        if keep and not keep(p, s): continue
        o = make(s); o.location = p; o.rotation_euler = [rnd.uniform(0, 6.28) for _ in range(3)]; move(o, d*speed*rnd.uniform(.4, 1.), [rnd.gauss(0, 7) for _ in range(3)]); made.append(o); done += 1
    return made
def sparks(at, axis, spread, n, speed=9., col=(1, .40, .09), power=60., r=.0028, life=(.02, .28), exposure=.030):
    """Glowing drops of steel: each is a short piece of its own falling path, so they shine on the paint and in the wet road too."""
    cu = bpy.data.curves.new('sparks', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 1; cu.use_fill_caps = True; ax = Vector(axis).normalized()
    for _ in range(n):
        v = (ax+Vector([rnd.gauss(0, spread) for _ in range(3)])).normalized()*speed*(.35+rnd.random()**1.5); t0 = rnd.uniform(*life); e = exposure*rnd.uniform(.4, 1.3); pts = []
        for i in range(7):
            t = t0+e*i/6; p = Vector(at)+v*t*(1-.8*t)+Vector((0, 0, -4.9*t*t))
            if p.z < .01: p.z = .01+(.01-p.z)*.45
            pts.append(p)
        s = cu.splines.new('POLY'); s.points.add(6)
        for i, (q, p) in enumerate(zip(s.points, pts)): q.co = (*p, 1); q.radius = (.25+.75*i/6)*rnd.uniform(.7, 1.5)
    o = bpy.data.objects.new('sparks', cu); bpy.context.collection.objects.link(o); cu.materials.append(simple('spark', (0, 0, 0), emit=col, power=power)); return o

# ---------------------------------------------------------------- taking the picture
def setup(volume=False):
    s = S(); s.render.engine = 'CYCLES'; c = s.cycles; c.device = 'CPU'; c.samples = SPP; c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 7; c.diffuse_bounces = 3; c.glossy_bounces = 4; c.transparent_max_bounces = 14; c.volume_bounces = 2; c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 6
    s.render.resolution_x = s.render.resolution_y = PX; s.render.resolution_percentage = 100; s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('WL_THREADS', 2)); s.view_settings.view_transform = 'Raw'; s.render.fps = 100; s.frame_set(1); s.render.use_motion_blur = True; s.render.motion_blur_shutter = SHUTTER*s.render.fps
def shoot(file, exr=True):
    s = S(); s.render.image_settings.file_format = 'OPEN_EXR' if exr else 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.render.image_settings.color_depth = '32' if exr else '8'; s.render.filepath = file; bpy.ops.render.render(write_still=True)
def render():
    """Linear light (h, w, 3) and how much of each point is car (h, w). The second comes from a quick render of the car alone."""
    if CACHE and os.path.exists(CACHE): d = np.load(CACHE); return d['c'].astype(np.float32), d['m'].astype(np.float32)
    setup(); f = OUT+'.exr'; t0 = time.time(); clay = '--clay' in A
    if clay: bpy.context.view_layer.material_override = simple('clay', (.4, .4, .4), .5)
    shoot(f); im = bpy.data.images.load(f); a = np.array(im.pixels[:], np.float32).reshape(PX, PX, 4)[::-1, :, :3].copy(); os.remove(f); print(f'picture {time.time()-t0:.0f} s', flush=True)
    s = S(); s.cycles.samples = 16; s.cycles.use_denoising = False; s.cycles.max_bounces = 0; s.render.film_transparent = True
    for o in bpy.data.objects: o.hide_render = not o.name.startswith('car')
    shoot(OUT+'_m.png', False); m = np.asarray(Image.open(OUT+'_m.png').convert('RGBA'), np.float32)[..., 3]/255; os.remove(OUT+'_m.png')
    if CACHE: np.savez_compressed(CACHE, c=a.astype(np.float16), m=m.astype(np.float16))
    return a, m

# ---------------------------------------------------------------- finish, in linear light
def blur(a, s):
    k = max(1, int(s*3)); x = np.arange(-k, k+1); g = np.exp(-x*x/(2*s*s)); g /= g.sum(); n = a.shape[0]+2*k; F = np.fft.rfft(g, n)
    for ax in (0, 1): a = np.moveaxis(np.fft.irfft(np.fft.rfft(np.moveaxis(a, ax, 0), n, axis=0)*F.reshape(-1, *([1]*(a.ndim-1))), n, axis=0)[k:-k], 0, ax)
    return a
def bloom(a, thr=1.6, amount=.22, knee=40.):
    """Light that spills in the lens, only from what is really bright."""
    l = a.max(2, keepdims=True); hi = a*np.clip((l-thr)/np.maximum(l, 1e-6), 0, 1); hi = hi*np.minimum(1, knee/np.maximum(l, 1e-6)); u = PX/1024; return a+amount*(blur(hi, 3*u)*.40+blur(hi, 13*u)*.36+blur(hi, 48*u)*.24)
def film(a, exposure=1., sat=1.06, vig=.30, toe=1.):
    """A camera's tone curve: soft shoulder, deep but not black shade, colours keep their colour when they get bright."""
    a = np.maximum(a*exposure, 0); y, x = np.mgrid[0:PX, 0:PX]/PX-.5; a = a*(1-vig*np.clip((x*x+y*y)*2, 0, 1)**1.2)[..., None]; f = lambda v: (v*(2.51*v+.03*toe))/(v*(2.43*v+.59)+.14); l = np.maximum(a.max(2, keepdims=True), 1e-6); keep = a/l*f(l); each = f(a); k = np.clip(l/6, 0, 1); a = each*(.55+.45*k)+keep*(.45-.45*k)
    g = a@np.array([.2126, .7152, .0722]); a = np.clip(g[..., None]+(a-g[..., None])*sat, 0, 1); return np.where(a <= .0031308, a*12.92, 1.055*np.maximum(a, 1e-9)**(1/2.4)-.055)
def save(a, alpha=None, file=None):
    im = Image.fromarray((np.clip(a, 0, 1)*255+.5).astype(np.uint8))
    if alpha is not None: im.putalpha(Image.fromarray((np.clip(alpha, 0, 1)*255+.5).astype(np.uint8)))
    im.save(file or OUT, optimize=True); print('saved', file or OUT, im.size, im.mode)
def finish(raw, mask, light=(.20, .62), **look):
    """The three pictures iOS asks for. light = brightness from which something that is not the car stays in the dark and tinted versions."""
    img = film(bloom(raw), **look)
    if MODE == 'any': return save(img)
    # light and debris stay only close to the car: a soft halo that follows its outline, no edge of the old picture anywhere
    l = img.max(2); u = PX/1024; near = np.clip(blur(mask[..., None], 84*u)[..., 0]*1.9, 0, 1)**1.5; k = np.clip((l-light[0])/(light[1]-light[0]), 0, 1); glow = k*k*(3-2*k)*l*near; y, x = np.mgrid[0:PX, 0:PX]/PX; edge = np.clip(np.minimum(np.minimum(x, 1-x), np.minimum(y, 1-y))/.06, 0, 1); glow = glow*edge*edge*(3-2*edge); m = mask[..., None]
    if MODE == 'dark': return save(img*m+np.clip(img/np.maximum(l, 1e-3)[..., None], 0, 1)*(1-m), np.clip(np.maximum(mask, glow), 0, 1))
    g = img@np.array([.42, .46, .12]); inside = np.clip((g*1.30)**.92, 0, 1); outside = np.clip(g*1.1, 0, 1)*glow*.62; save(np.repeat((inside*mask+outside*(1-mask))[..., None], 3, 2))

bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.preferences.addon_enable(module='cycles')
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'icon_concepts.py')).read())
globals()[CONCEPT]()
