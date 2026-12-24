"""Reference photographs of a packed model: a path tracer (Cycles), measured light (HDRI) and physically correct materials.
This is what a car SHOULD look like. The game's own shader is compared with these pictures, and every new body is judged in them.

  /opt/bvenv/bin/python tools/blender/studio.py <pack.bin> <mesh[,mesh]> <out.png> [options]
    --light studio|day|night|street   (HDRIs in $WL_HDRI, default the scratch folder)     --hdri file.hdr --rot 120 --ev 0
    --view 34f|34r|side|front|rear|top|low|wheel|lamp|tail|cabin   or  --cam x,y,z --to x,y,z --lens 50     --views 34f,34r,side   one sheet, 2 columns
    --paint b3122a --paint2 101014 --flake .35      --size 800x450 --spp 32     --zebra  stripes that show every bump     --clay  grey, form only     --wire
    --lights 1 lamps on     --floor wet|dry|studio
Coordinates are the game's: x right, y up, -z forward, metres."""
import sys, os, json, struct, math, time, warnings
warnings.filterwarnings('ignore')
import numpy as np, bpy
from mathutils import Vector, Matrix

KIND = ['MATTE','PAINT','PAINT2','GLASS','METAL','HEAD','TAIL','GLOW','RUBBER','WINDOW','SCREEN','CUTOUT','WATER','FOLIAGE','FLAG','CARBON','GRILLE','LENS','DISC','CABIN']
HD = os.environ.get('WL_HDRI', '/tmp/claude-0/s/826104784036/scratchpad/hdri')
LIGHT = dict(studio=('studio_small_08.hdr', 100, 0.2, 'studio'), day=('kloofendal_48d_partly_cloudy_puresky.hdr', 200, -.4, 'dry'), night=('shanghai_bund.hdr', 30, 2.2, 'wet'), street=('potsdamer_platz.hdr', 90, .3, 'wet'))
VIEW = {'34f': ((4.5, 1.35, -5.7), (0, .55, .05), 50), '34r': ((-4.5, 1.55, 5.7), (0, .55, 0), 50), 'side': ((8.2, 1.0, 0), (0, .60, 0), 58), 'front': ((0, 1.0, -7.5), (0, .60, 0), 62), 'rear': ((0, 1.0, 7.5), (0, .62, 0), 62),
        'top': ((0, 9.5, .01), (0, 0, 0), 50), 'low': ((2.6, .35, -4.6), (0, .55, -.3), 35), 'wheel': ((2.9, .75, -2.6), (.75, .40, -1.35), 60), 'lamp': ((1.9, .95, -4.1), (.45, .62, -2.0), 65), 'tail': ((-1.7, 1.05, 4.2), (-.35, .68, 2.0), 65),
        'cabin': ((2.5, 1.55, -1.4), (0, .85, .15), 45), 'chase': ((0, 2.15, 6.6), (0, .9, -2), 30)}

def arg(k, d=None):
    return sys.argv[sys.argv.index('--'+k)+1] if '--'+k in sys.argv else d
def flag(k): return '--'+k in sys.argv
def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16)/255 for i in (0, 2, 4)]; return tuple(((x+.055)/1.055)**2.4 if x > .04045 else x/12.92 for x in c)

def load(path, name):
    d = open(path, 'rb').read(); n = struct.unpack('<I', d[4:8])[0]; e = json.loads(d[8:8+n])['meshes'][name]; b = 8+n; v = e['vc']
    P = np.frombuffer(d, '<u2', v*4, b+e['pos']).reshape(-1, 4)[:, :3]/65535*np.array(e['ext'])+np.array(e['lo'])
    if e.get('n16'): N = np.frombuffer(d, '<i2', v*4, b+e['nrm']).reshape(-1, 4)[:, :3]/32767
    else: N = np.frombuffer(d, 'i1', v*4, b+e['nrm']).reshape(-1, 4)[:, :3]/127
    C = np.frombuffer(d, 'u1', v*4, b+e['col']).reshape(-1, 4)/255; M = np.frombuffer(d, 'u1', v*4, b+e['mat']).reshape(-1, 4)
    I = np.frombuffer(d, '<u4' if e['i32'] else '<u2', e['ic'], b+e['idx']).astype(np.int64)
    return P, N, C, M, I.reshape(-1, 3), e.get('meta', {})

# ------------------------------------------------------------------ materials
def node(nt, t, **k):
    n = nt.nodes.new(t)
    for a, b in k.items():
        if a == 'inp':
            for i, x in b.items(): n.inputs[i].default_value = x
        else: setattr(n, a, b)
    return n
def material(kind, paint, paint2, flake, lamps):
    m = bpy.data.materials.new(kind); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); L = nt.links.new; out = node(nt, 'ShaderNodeOutputMaterial'); p = node(nt, 'ShaderNodeBsdfPrincipled'); L(p.outputs[0], out.inputs[0])
    col = node(nt, 'ShaderNodeVertexColor', layer_name='col'); glo = node(nt, 'ShaderNodeAttribute', attribute_name='gloss'); I = p.inputs
    if flag('zebra'):
        g = node(nt, 'ShaderNodeNewGeometry'); r = node(nt, 'ShaderNodeVectorMath', operation='REFLECT'); neg = node(nt, 'ShaderNodeVectorMath', operation='SCALE'); neg.inputs[3].default_value = -1; L(g.outputs['Incoming'], neg.inputs[0]); L(neg.outputs[0], r.inputs[0]); L(g.outputs['Normal'], r.inputs[1])
        s = node(nt, 'ShaderNodeSeparateXYZ'); L(r.outputs[0], s.inputs[0]); a = node(nt, 'ShaderNodeMath', operation='MULTIPLY', inp={1: 9.0}); L(s.outputs[2], a.inputs[0]); f = node(nt, 'ShaderNodeMath', operation='FRACT'); L(a.outputs[0], f.inputs[0]); t = node(nt, 'ShaderNodeMath', operation='GREATER_THAN', inp={1: .5}); L(f.outputs[0], t.inputs[0]); e = node(nt, 'ShaderNodeEmission'); L(t.outputs[0], e.inputs[0]); L(e.outputs[0], out.inputs[0]); return m
    if flag('clay'): I['Base Color'].default_value = (.32, .32, .32, 1) if kind != 'GLASS' else (.03, .03, .04, 1); I['Roughness'].default_value = .45; return m
    L(col.outputs[0], I['Base Color']); inv = node(nt, 'ShaderNodeMath', operation='SUBTRACT', inp={0: 1.0}); L(glo.outputs['Fac'], inv.inputs[1]); ro = node(nt, 'ShaderNodeMath', operation='MULTIPLY_ADD', inp={1: .85, 2: .06}); L(inv.outputs[0], ro.inputs[0]); L(ro.outputs[0], I['Roughness'])
    if kind in ('PAINT', 'PAINT2'):
        mx = node(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY', inp={0: 1.0}); L(col.outputs[0], mx.inputs[6]); mx.inputs[7].default_value = (*(paint if kind == 'PAINT' else paint2), 1); L(mx.outputs[2], I['Base Color'])
        nt.links.remove(I['Roughness'].links[0]); I['Metallic'].default_value = flake; I['Roughness'].default_value = .38; I['Coat Weight'].default_value = 1; I['Coat Roughness'].default_value = .02; I['Coat IOR'].default_value = 1.5
        if flake > 0:
            tc = node(nt, 'ShaderNodeTexCoord'); vo = node(nt, 'ShaderNodeTexVoronoi', inp={'Scale': 900.0}); L(tc.outputs['Object'], vo.inputs[0]); nm = node(nt, 'ShaderNodeBump', inp={0: .06*flake, 'Distance': .001}); L(vo.outputs['Color'], nm.inputs['Height']); L(nm.outputs[0], I['Normal']); I['Coat Normal'].default_value = (0, 0, 0)
    elif kind == 'GLASS':
        nt.nodes.remove(p); g = node(nt, 'ShaderNodeBsdfTransparent', inp={0: (.20, .23, .24, 1)}); s = node(nt, 'ShaderNodeBsdfGlossy', inp={'Roughness': .0}); fr = node(nt, 'ShaderNodeFresnel', inp={0: 1.55}); mi = node(nt, 'ShaderNodeMixShader'); L(fr.outputs[0], mi.inputs[0]); L(g.outputs[0], mi.inputs[1]); L(s.outputs[0], mi.inputs[2]); L(mi.outputs[0], out.inputs[0])
    elif kind == 'LENS':
        nt.nodes.remove(p); g = node(nt, 'ShaderNodeBsdfTransparent', inp={0: (.93, .94, .95, 1)}); s = node(nt, 'ShaderNodeBsdfGlossy', inp={'Roughness': .0}); fr = node(nt, 'ShaderNodeFresnel', inp={0: 1.5}); mi = node(nt, 'ShaderNodeMixShader'); L(fr.outputs[0], mi.inputs[0]); L(g.outputs[0], mi.inputs[1]); L(s.outputs[0], mi.inputs[2]); L(mi.outputs[0], out.inputs[0])
    elif kind in ('METAL', 'DISC'):
        I['Metallic'].default_value = 1
        if kind == 'DISC': I['Anisotropic'].default_value = .7
    elif kind in ('HEAD', 'TAIL', 'GLOW'):
        L(col.outputs[0], I['Emission Color']); I['Emission Strength'].default_value = (14 if kind == 'HEAD' else 5 if kind == 'TAIL' else 6)*lamps + (.0 if kind != 'TAIL' else .15)
    elif kind == 'RUBBER': nt.links.remove(I['Roughness'].links[0]); I['Roughness'].default_value = .72; I['Specular IOR Level'].default_value = .35
    elif kind == 'CARBON':
        I['Coat Weight'].default_value = 1; I['Coat Roughness'].default_value = .03; tc = node(nt, 'ShaderNodeTexCoord'); ck = node(nt, 'ShaderNodeTexChecker', inp={'Scale': 260.0, 'Color1': (.012, .012, .013, 1), 'Color2': (.045, .045, .05, 1)}); L(tc.outputs['Object'], ck.inputs[0]); L(ck.outputs[0], I['Base Color']); nt.links.remove(I['Roughness'].links[0]); I['Roughness'].default_value = .4
    elif kind == 'GRILLE':
        tc = node(nt, 'ShaderNodeTexCoord'); vo = node(nt, 'ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE', inp={'Scale': 55.0, 'Randomness': 0.0}); L(tc.outputs['Object'], vo.inputs[0]); lt = node(nt, 'ShaderNodeMath', operation='LESS_THAN', inp={1: .12}); L(vo.outputs[0], lt.inputs[0]); mx = node(nt, 'ShaderNodeMix', data_type='RGBA'); L(lt.outputs[0], mx.inputs[0]); mx.inputs[6].default_value = (.002, .002, .002, 1); mx.inputs[7].default_value = (.03, .03, .032, 1); L(mx.outputs[2], I['Base Color'])
    elif kind == 'CABIN': nt.links.remove(I['Roughness'].links[0]); I['Roughness'].default_value = .8
    return m

def build(pack, name, paint, paint2, flake, lamps, off=(0, 0, 0)):
    P, N, C, M, I, meta = load(pack, name); V = np.stack([P[:, 0]+off[0], -(P[:, 2]+off[2]), P[:, 1]+off[1]], 1); W = np.stack([N[:, 0], -N[:, 2], N[:, 1]], 1); W /= np.maximum(np.linalg.norm(W, axis=1, keepdims=True), 1e-6)
    a, b, c = V[I[:, 0]], V[I[:, 1]], V[I[:, 2]]; keep = np.linalg.norm(np.cross(b-a, c-a), axis=1) > 1e-10; I = I[keep]; me = bpy.data.meshes.new(name); me.from_pydata(V.tolist(), [], I.tolist())
    k = M[I[:, 0], 0]; used = sorted(set(k.tolist())); slot = {x: i for i, x in enumerate(used)}
    for x in used: me.materials.append(material(KIND[x], paint, paint2, flake, lamps))
    me.polygons.foreach_set('material_index', np.array([slot[x] for x in k.tolist()], np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(I), bool)); me.update()
    col = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); L = np.where(C[:, :3] > .04045, ((C[:, :3]+.055)/1.055)**2.4, C[:, :3]/12.92); col.data.foreach_set('color', np.concatenate([L, np.ones((len(L), 1))], 1).astype(np.float32).ravel())
    g = me.attributes.new('gloss', 'FLOAT', 'POINT'); g.data.foreach_set('value', (M[:, 1]/255).astype(np.float32)); me.normals_split_custom_set_from_vertices(W.tolist()); ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    print(f'{name}: {len(I)} triangles, {len(P)} corners, {P.min(0).round(3)} .. {P.max(0).round(3)}'); return ob

def cam(pos, to, lens):
    q = lambda p: Vector((p[0], -p[2], p[1])); c = bpy.context.scene.camera or bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    if c.name not in bpy.context.scene.collection.objects: bpy.context.scene.collection.objects.link(c)
    bpy.context.scene.camera = c; c.location = q(pos); d = q(to)-q(pos); c.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); c.data.lens = lens; c.data.clip_end = 500

def main():
    pack, names, out = sys.argv[1:4]; t0 = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.preferences.addon_enable(module='cycles'); s = bpy.context.scene; s.render.engine = 'CYCLES'; cy = s.cycles; cy.device = 'CPU'; cy.samples = int(arg('spp', 32)); cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.max_bounces = 6; cy.glossy_bounces = 4; cy.transparent_max_bounces = 12; cy.sample_clamp_indirect = 6
    w, h = (int(x) for x in arg('size', '800x450').split('x')); s.render.resolution_x = w; s.render.resolution_y = h; s.render.resolution_percentage = 100; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('WL_THREADS', 2))
    li = arg('light', 'studio'); f, rot, ev, floor = LIGHT[li]; f = arg('hdri', os.path.join(HD, f)); rot = float(arg('rot', rot)); ev = float(arg('ev', ev)); floor = arg('floor', floor)
    wd = bpy.data.worlds.new('w'); s.world = wd; wd.use_nodes = True; nt = wd.node_tree; bg = nt.nodes.get('Background') or nt.nodes.new('ShaderNodeBackground'); o = nt.nodes.get('World Output') or nt.nodes.new('ShaderNodeOutputWorld'); nt.links.new(bg.outputs[0], o.inputs[0]); en = nt.nodes.new('ShaderNodeTexEnvironment'); en.image = bpy.data.images.load(f); mp = nt.nodes.new('ShaderNodeMapping'); tc = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Generated'], mp.inputs[0]); nt.links.new(mp.outputs[0], en.inputs[0]); mp.inputs['Rotation'].default_value = (0, 0, math.radians(rot)); nt.links.new(en.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = 2**ev
    L = names.split(','); gap = float(arg('gap', 2.6)); lamps = float(arg('lights', 0)); hexs = arg('paint', 'b3122a').split(',')
    for i, n in enumerate(L): build(pack, n, lin(hexs[i % len(hexs)]), lin(arg('paint2', '101014')), float(arg('flake', .35)), lamps, ((i-(len(L)-1)/2)*gap, 0, 0))
    if not flag('zebra'):
        me = bpy.data.meshes.new('floor'); S = 60; me.from_pydata([(-S, -S, 0), (S, -S, 0), (S, S, 0), (-S, S, 0)], [], [(0, 1, 2, 3)]); m = bpy.data.materials.new('floor'); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']; c, r = {'studio': (.16, .42), 'dry': (.10, .85), 'wet': (.022, .16)}[floor]; p.inputs['Base Color'].default_value = (c, c, c*1.03, 1); p.inputs['Roughness'].default_value = r
        if floor != 'studio': x = m.node_tree.nodes.new('ShaderNodeTexNoise'); x.inputs['Scale'].default_value = 240; tc = m.node_tree.nodes.new('ShaderNodeTexCoord'); m.node_tree.links.new(tc.outputs['Object'], x.inputs[0]); b = m.node_tree.nodes.new('ShaderNodeBump'); b.inputs[0].default_value = .25 if floor == 'dry' else .05; b.inputs['Distance'].default_value = .004; m.node_tree.links.new(x.outputs[0], b.inputs['Height']); m.node_tree.links.new(b.outputs[0], p.inputs['Normal'])
        me.materials.append(m); s.collection.objects.link(bpy.data.objects.new('floor', me))
    views = arg('views'); shots = []
    def shoot(path): s.render.image_settings.file_format = 'PNG'; s.render.filepath = os.path.abspath(path); bpy.ops.render.render(write_still=True); shots.append(path)
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    if views:
        for v in views.split(','): cam(*VIEW[v]); shoot(out[:-4]+f'_{v}.png')
        from PIL import Image
        I = [Image.open(p).convert('RGB') for p in shots]; c = 2 if len(I) > 1 else 1; sh = Image.new('RGB', (w*c, h*(-(-len(I)//c)))); [sh.paste(im, ((i % c)*w, (i//c)*h)) for i, im in enumerate(I)]; sh.save(out); [os.remove(p) for p in shots]
    else:
        if arg('cam'): cam([float(x) for x in arg('cam').split(',')], [float(x) for x in arg('to', '0,.6,0').split(',')], float(arg('lens', 50)))
        else: cam(*VIEW[arg('view', '34f')])
        shoot(out)
    print('saved', out, f'{time.time()-t0:.0f} s')
if __name__ == '__main__': main()
