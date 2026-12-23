"""WRECKLINE car kit: turns a short list of curves into a whole car body.

How a body is made
  1. A right-hand half body is woven as ONE smooth skin: `ring` columns run from the middle of the nose, round the corner, along the
     side and round to the middle of the tail; a `top` grid closes hood and trunk; a `greenhouse` stands on it. Wheel arches are true
     circles in the grid, so no triangle ever has to be cut for them.
  2. Shading normals are taken from that whole skin, so reflections run across panel gaps the way they do on a real car.
  3. `cut` slices shapes (windows, lamps, vents, vinyls) straight into the skin. Nothing floats, so dents carry the artwork along.
  4. `finish` splits the skin into panels with real gaps, turned-in edges and back faces, and writes both sides of the car.

Everything faces outward by construction. `check` proves it (see tools at the bottom)."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wl import *
from mathutils.interpolate import poly_3d_calc

V = Vector
PARTS = ['shell','bumperF','bumperR','hood','trunk','doorL','doorR','mirrorL','mirrorR','spoiler','wheelFL','wheelFR','wheelRL','wheelRR',
         'glassF','glassR','glassL','glassRt','lights','extra']
PI = {n: i for i, n in enumerate(PARTS)}
LEFT = {PI['doorR']: PI['doorL'], PI['mirrorR']: PI['mirrorL'], PI['glassRt']: PI['glassL'], PI['wheelFR']: PI['wheelFL'], PI['wheelRR']: PI['wheelRL']}

# ------------------------------------------------------------------ surfaces
PAINTS = Style('#ffffff', PAINT, .9); PAINT2S = Style('#ffffff', PAINT2, .9); PAINT_D = Style('#8f8f98', PAINT, .9)
DARK = Style('#1b1826', MATTE, .12); BLACK = Style('#100e18', MATTE, .2); PLASTIC = Style('#262331', MATTE, .42); CARBON = Style('#1a1822', MATTE, .72)
CHROME = Style('#efeaf6', METAL, .95); STEEL = Style('#9a97a8', METAL, .7); ALLOY = Style('#d3d0de', MATTE, .7); IRON = Style('#5a5766', MATTE, .5)
TYRE = Style('#1b1822', RUBBER, .22, smooth=45); GLASS_S = Style('#1a2438', GLASS, 1.0); INSIDE = Style('#2c2536', MATTE, .12)
HEADL = Style('#fff2cf', HEAD, .8, .8); XENON = Style('#cfe6ff', HEAD, .8, .8); TAILL = Style('#ff1f38', TAIL, .7, .5); AMBER = Style('#ffab2a', TAIL, .5, .25)
GOLD = Style('#ffc22e', MATTE, .6); INK = Style('#15111f', MATTE, .45)

def lerp(a, b, t): return a + (b-a)*t
def sm(t): t = max(0.0, min(1.0, t)); return t*t*(3-2*t)
def tint(st, col=None, **k):
    s = Style(col or '#%02x%02x%02x' % tuple(int(c) for c in st.col), st.kind, st.gloss, st.glow, st.smooth)
    for a, b in k.items(): setattr(s, a, b)
    return s
def curve(pts):
    """Smooth monotone curve through (z, value) points."""
    pts = sorted(pts); xs = [p[0] for p in pts]; ys = [p[1] for p in pts]; n = len(xs)
    if n == 1: return lambda x: ys[0]
    d = [(ys[i+1]-ys[i])/(xs[i+1]-xs[i]) for i in range(n-1)]; m = [d[0]] + [0]*(n-2) + [d[-1]]
    for i in range(1, n-1): m[i] = 0 if d[i-1]*d[i] <= 0 else 2*d[i-1]*d[i]/(d[i-1]+d[i])
    def f(x):
        if x <= xs[0]: return ys[0]
        if x >= xs[-1]: return ys[-1]
        i = max(k for k in range(n-1) if xs[k] <= x); h = xs[i+1]-xs[i]; t = (x-xs[i])/h; t2 = t*t; t3 = t2*t
        return (2*t3-3*t2+1)*ys[i] + (t3-2*t2+t)*h*m[i] + (-2*t3+3*t2)*ys[i+1] + (t3-t2)*h*m[i+1]
    return f
def fn1(v): return curve(v) if isinstance(v, (list, tuple)) else (lambda z, v=v: v)

# ------------------------------------------------------------------ the car: a mesh plus pivots, and helpers every model uses
class Car:
    def __init__(c, name, lo=False, **k):
        c.name = name; c.m = Mesh(name); c.lo = lo; c.hi = not lo; c.piv = {}; c.meta = {}; c.k = k
        for a, b in k.items(): setattr(c, a, b)
        c.tx = c.track/2; c.r2 = k.get('r2', c.r); c.ww2 = k.get('ww2', c.ww)
    def part(c, name, piv=None):
        c.m.part = PI[name]
        if piv is not None: c.piv[name] = list(piv)
        return c.m
    def both(c, pr=None, piv=None):
        """for sx in c.both('door', piv=(x,y,z)): draw the RIGHT one. The left one is mirrored for you, part and pivot included."""
        names = {'door': ('doorR', 'doorL'), 'mirror': ('mirrorR', 'mirrorL'), 'glass': ('glassRt', 'glassL'), 'wheelF': ('wheelFR', 'wheelFL'), 'wheelR': ('wheelRR', 'wheelRL')}.get(pr)
        for s in (1, -1):
            if names: c.m.part = PI[names[0 if s > 0 else 1]]
            if names and piv is not None: c.piv[PARTS[c.m.part]] = [piv[0]*s, piv[1], piv[2]]
            c.m.push(Matrix.Diagonal((s, 1, 1, 1))); yield s; c.m.pop()
    # -- generic shapes
    def lathe(c, prof, seg, sts, phase=0.0, x0=0.0):
        """Turned shape around the x axis. prof: (x, r) points running +x over the outside; sts: one style or one per band."""
        m = c.m
        def band(i, st):
            (xa, ra), (xb, rb) = prof[i], prof[i+1]; return st
        groups = []
        for i in range(len(prof)-1):
            st = sts if isinstance(sts, Style) else sts[i]
            if groups and groups[-1][0] is st: groups[-1][2] = i+1
            else: groups.append([st, i, i+1])
        for st, a, b in groups:
            bm = bmesh.new(); rows = []
            for i in range(a, b+1):
                x, r = prof[i]
                rows.append([bm.verts.new((x0+x, 0, 0))]*seg if r < 1e-5 else [bm.verts.new((x0+x, r*math.sin(phase+2*math.pi*j/seg), r*math.cos(phase+2*math.pi*j/seg))) for j in range(seg)])
            for i in range(b-a):
                for j in range(seg):
                    q = [rows[i][j], rows[i+1][j], rows[i+1][(j+1) % seg], rows[i][(j+1) % seg]]; u = []
                    for v in q:
                        if v not in u: u.append(v)
                    if len(u) > 2: bm.faces.new(u)
            m.add(bm, st)
    def disc(c, x, r, seg, st, phase=0.0, y=0, z=0):
        """Flat disc facing +x."""
        bm = bmesh.new(); bm.faces.new([bm.verts.new((x, y+r*math.sin(phase+2*math.pi*j/seg), z+r*math.cos(phase+2*math.pi*j/seg))) for j in range(seg)][::-1])
        bm.normal_update()
        if next(iter(bm.faces)).normal.x < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        c.m.add(bm, st)
    def quad(c, pts, st, out=None):
        """One flat face. out = direction it must face."""
        bm = bmesh.new(); f = bm.faces.new([bm.verts.new(p) for p in pts]); bm.normal_update()
        if out is not None and f.normal.dot(V(out)) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        c.m.add(bm, st)
    def skin(c, fn, nu, nv, st, out, colfn=None):
        """Open surface patch fn(u,v). out = a direction or function(point) the front must face."""
        bm = bmesh.new(); W = [[bm.verts.new(fn(i/nu, j/nv)) for j in range(nv+1)] for i in range(nu+1)]
        for i in range(nu):
            for j in range(nv):
                u = []
                for v in (W[i][j], W[i+1][j], W[i+1][j+1], W[i][j+1]):
                    if not any((v.co-w.co).length < 1e-5 for w in u): u.append(v)
                if len(u) > 2: bm.faces.new(u)
        bm.normal_update(); s = 0
        for f in bm.faces: s += f.normal.dot(V(out(f.calc_center_median()) if callable(out) else out))*f.calc_area()
        if s < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        c.m.add(bm, st, colfn)
    def block(c, x, y, z, w, h, d, st, face=(0, 0, -1), taper=.82, rz=0.0):
        """Lamp block: a flat-topped wedge standing on the skin at (x,y,z) and facing `face`."""
        f = V(face).normalized(); r = V((0, 1, 0)).cross(f).normalized(); u = f.cross(r); r, u = r*math.cos(rz)+u*math.sin(rz), u*math.cos(rz)-r*math.sin(rz); bm = bmesh.new(); o = V((x, y, z)); q = ((-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)); tw = 1-(1-taper)*min(1, h/w)
        A = [bm.verts.new(o+r*w*a+u*h*b) for a, b in q]; B = [bm.verts.new(o+r*w*a*tw+u*h*b*taper+f*d) for a, b in q]; bm.faces.new(B)
        for i in range(4): bm.faces.new((A[i], A[(i+1) % 4], B[(i+1) % 4], B[i]))
        bm.normal_update()
        if bm.faces[:][0].normal.dot(f) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        c.m.add(bm, tint(st, smooth=20))
    def solid(c, bm, st, colfn=None):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces); c.m.add(bm, st, colfn)
    def sweep(c, path, outs, prof, st, caps=True, closed=True, ups=None):
        """Carry a closed profile [(out, up), ...] along a path. outs = outward direction per point, ups default +y."""
        bm = bmesh.new(); rings = []
        for i, p in enumerate(path):
            o = V(outs[i]).normalized(); u = V(ups[i]).normalized() if ups else V((0, 1, 0)); rings.append([bm.verts.new(V(p)+o*a+u*b) for a, b in prof])
        n = len(prof)
        for i in range(len(rings)-1):
            for k in range(n if closed else n-1):
                q = (rings[i][k], rings[i][(k+1) % n], rings[i+1][(k+1) % n], rings[i+1][k])
                if len(set(q)) == 4: bm.faces.new(q)
        if closed:
            if caps: bm.faces.new(rings[0]); bm.faces.new(rings[-1])
            c.solid(bm, st); return
        bm.normal_update(); cen = sum((a+b*0 for a, b in prof))/n; q = 0      # open: the front is the side away from the path
        for f in bm.faces:
            ce = f.calc_center_median(); i = min(range(len(path)), key=lambda i: (V(path[i])-ce).length); u = V(ups[i]) if ups else V((0, 1, 0)); q += f.normal.dot(V(outs[i])+u*.6)*f.calc_area()
        if q < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
        c.m.add(bm, st)
    def slab(c, pts, dirv, st, bevel=0.0):
        """A plate: a flat outline pushed along dirv."""
        bm = bmesh.new(); A = [bm.verts.new(p) for p in pts]; B = [bm.verts.new(V(p)+V(dirv)) for p in pts]; n = len(pts)
        bm.faces.new(A); bm.faces.new(B)
        for i in range(n): bm.faces.new((A[i], A[(i+1) % n], B[(i+1) % n], B[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        if bevel and c.hi:
            bm.normal_update(); bmesh.ops.bevel(bm, geom=[e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .5], offset=bevel, segments=1, affect='EDGES', clamp_overlap=True)
        c.solid(bm, st)
    def rod(c, path, r, st, seg=4, caps=False): c.m.tube(path, r, st, seg=seg if c.hi else 3, caps=caps)
    def lens(c, p, n, r, st, seg=9, ring=CHROME, depth=.05, bulge=.35, free=False):
        """Round lamp: chrome bezel with a domed lens, facing n."""
        n = V(n).normalized(); q = V((1, 0, 0)).rotation_difference(n).to_matrix().to_4x4(); c.m.push(Matrix.Translation(p) @ q)
        s = seg if c.hi else 8
        if free: c.m.push(Matrix.Diagonal((-1, 1, 1, 1))); c.disc(depth, r*1.08, s, ring or INK); c.m.pop()      # stands on its own, so it needs a back
        if c.hi and ring: c.lathe([(-depth, r*1.10), (.014, r*1.12), (.004, r*.94)], s, ring); c.lathe([(.004, r*.94), (.004+r*bulge*.8, r*.45)], s, st); c.disc(.004+r*bulge*.8, r*.45, s, st)
        else: e = .006 if c.hi else .035; c.lathe([(-depth, r*1.05), (e, r)], s, ring or st); c.disc(e, r, s, st)      # far version: lamps are not sunk, so stand proud
        c.m.pop()
    # -- closing
    def done(c):
        m = c.m; P = m.P; lo = [min(p[i] for p in P) for i in range(3)]; hi = [max(p[i] for p in P) for i in range(3)]; r = lambda v: [round(float(x), 3) for x in v]
        have = sorted({a[3] for a in m.M}); m.meta = dict(piv={k: r(v) for k, v in c.piv.items()}, wheelR=[c.r, c.r2], zF=c.zF, zR=c.zR, track=c.track, lo=r(lo), hi=r(hi), has=have, **c.meta)
        return m

# ------------------------------------------------------------------ body skin
class Body:
    """See the module header. Coordinates are the car's; build only x >= 0."""
    ROWS = [(0, .0, .93), (0, .45, .985), (0, 1.0, .99), (1, .30, .982), (1, .58, 1.0), (1, .86, .985), (1, 1.0, .935)]
    HS = [0, .40, .74, 1.0]; HR = [0, .42, .80, 1.0]
    def __init__(b, c, **k):
        b.c = c; b.k = k; lo = c.lo; b.rows = k.get('rows', Body.ROWS)
        b.use = k.get('rowsLo', [0, 2, 3, 6]) if lo else k.get('use', list(range(7))); b.nk = len(b.use)
        b.W, b.bot, b.belt, b.deck = (fn1(k[n]) for n in ('W', 'bot', 'belt', 'deck'))
        b.pz = k.get('dx'); up = k.get('archUp', .012); gap = k.get('archGap', .042)
        b.arch = [(c.zF, c.r+up, c.r+gap, *k.get('flareF', (.07, .24))), (c.zR, c.r2+up, c.r2+gap, *k.get('flareR', (.08, .26)))]
        if 'arch' in k: b.arch = k['arch']      # own wheel cut-outs [(z, y, radius, flare, flare width)...]: none for open wheelers, one for a cab, or not where the wheels are
        b.zfs, b.zrs = k['side']; b.nose, b.tail = k['nose'], k['tail']; b.dF, b.dB = k['door']; b.cowl = k['cowl']; b.back = k['back']
        b.shr = k.get('shut', .84); b.fw = min(b.cowl, b.dF)-.03; b.gn, b.gt = k.get('roundF', 3.2), k.get('roundR', 4.0); b.kb = k.get('bumperRow', 3); b.kbR = k.get('bumperRowR', b.kb)
        b.hs = k.get('hsLo', [0, .5, 1.0]) if lo else k.get('hs', Body.HS); b.hr = k.get('hsLo', [0, .55, 1.0]) if lo else k.get('hr', Body.HR); b.sJ = k.get('apex', .93)
        b.xc = k.get('xcolsLo' if lo else 'xcols', {}); b.sf = [h*b.shr*b.sJ for h in b.hs] + [b.sJ] + ([1.0] if lo else [.985, 1.0]); b.Jh = len(b.hs)-1; b.J = b.Jh+1
        for j, x in b.xc.items(): b.sf[j] = x/(b.W(k['side'][0])*b.rows[6][2])      # columns that hold a constant x, so stripes need no cutting
        b.bm = bmesh.new(); f = b.bm.faces.layers.int; b.Lp = f.new('pan'); b.Ls = f.new('sty'); b.Lo = f.new('src'); b.Lr = f.new('reg')
        b.styles = [PAINTS]; b.pan = {}; b.newpan('shell'); b.build()
    # -- panels and styles
    def sty(b, st):
        for i, s in enumerate(b.styles):
            if s is st: return i
        b.styles.append(st); return len(b.styles)-1
    def newpan(b, part, **k):
        d = dict(part=PI[part], gap=.009, rim=.035, rimst=DARK, off=0.0, back=None, hole=False, wall=DARK, under=0.0); d.update(k); i = len(b.pan); b.pan[i] = d; d['id'] = i; return i
    # -- side surface
    def arc(b, z, r):
        for a in b.arch:
            if abs(z-a[0]) < a[2]-1e-4: return a[1]+math.sqrt(a[2]**2-(z-a[0])**2)
        return None
    def under(b, z, d=.06):
        """Highest y at z that is safely below both the fender and the hood."""
        return min(b.belt(z), b.deck(z))-d
    def hw(b, z):
        """Half width of the skin at z, round the corners too."""
        zc, ze, n = (b.zfs, max(p[0] for p in b.nose[2:6]), b.gn) if z < b.zfs else (b.zrs, min(p[0] for p in b.tail[2:6]), b.gt)
        if b.zfs <= z <= b.zrs: return b.W(z)
        t = min(1, abs(z-zc)/max(1e-3, abs(ze-zc))); return b.W(zc)*max(.05, (1-t**n)**(1/n))
    def hub(b, z):
        if 'hub' in b.k: return b.k['hub']
        t = sm((z-b.c.zF)/(b.c.zR-b.c.zF)); return lerp(b.arch[0][1], b.arch[1][1], t)
    def flare(b, z, y):
        s = 0
        for z0, yc, ra, F, wf in b.arch:
            d = math.hypot(z-z0, max(0, y-yc)) if y > yc else math.hypot(z-z0, (y-yc)*.4); s = max(s, F*sm(1-(d-ra)/wf))
        return s
    def sidept(b, z, k):
        """Row k (0..6) of the side at z, or None inside an arch."""
        g, t, xm = b.rows[k]; H = b.arc(z, 0); inside = H is not None
        if g == 0 and t < 1:
            if inside: return None
            y = lerp(b.bot(z), b.hub(z), t); zz = z
            for z0, yc, ra, F, wf in b.arch:
                e = z-z0
                if abs(abs(e)-ra) < 1e-3: zz = z0+math.copysign(math.sqrt(max(0, ra*ra-(y-yc)**2)), e)
        else: h = H if inside else b.hub(z); y = lerp(h, b.belt(z), t if g else 0); zz = z
        x = b.W(z)*xm+b.flare(z, y)*(1 if k < 6 else .55)*(.8 if k == 0 else 1)+(b.pz(z, y, k) if b.pz else 0)
        return V((x, y, zz))
    def stations(b):
        c = b.c; fix = [b.zfs, b.zrs, b.dF, b.dB, b.cowl, b.back] + ([b.cowl-b.k.get('cowlStrip', .07)] if c.hi and b.k.get('cowlStrip', .07) else []) + (b.k.get('stations', []) if c.hi else [])
        for z0, yc, ra, *_ in b.arch: fix += [z0-ra, z0+ra]
        fix = sorted(set(round(z, 4) for z in fix)); out = []
        for z in fix:
            if out and z-out[-1] < .012: raise ValueError(f'{c.name}: stations {out[-1]} and {z} collide')
            out.append(z)
        na = b.k.get('archSeg', 10) if c.hi else b.k.get('archSegLo', 4)
        for z0, yc, ra, *_ in b.arch:
            for i in range(1, na):
                z = z0-ra*math.cos(math.pi*i/na)
                if all(abs(z-f) > ra*(.11 if c.hi else .2) for f in fix): out.append(z)
        out.sort(); mg = b.k.get('spacing', .29) if c.hi else 9; res = []
        for a, d in zip(out, out[1:]):
            n = max(1, math.ceil((d-a)/mg-.15)); res += [lerp(a, d, i/n) for i in range(n)]
        return res+[out[-1]]
    def endpt(b, s, k, d):
        """Row k of the nose (d=-1) or tail (d=1) at plan fraction s (0 middle, 1 side)."""
        zc = b.zfs if d < 0 else b.zrs; e = b.sidept(zc, k); zn, yn = (b.nose if d < 0 else b.tail)[k]; n = b.gn if d < 0 else b.gt; g = 1-(1-s**n)**(1/n) if s < 1 else 1
        bow = b.k.get('bowF' if d < 0 else 'bowR', 0.0); zb = zn-d*bow*min(1, s/.9)**2*(1 if s < 1 else 0)
        return V((s*e.x, lerp(yn, e.y, s**b.k.get('smile', 2.0)), lerp(zb, zc, g)))
    def build(b):
        c = b.c; bm = b.bm; nk = b.nk; S = b.S = b.stations(); T = 6
        cols = [[b.endpt(s, k, -1) for k in b.use] for s in b.sf[:-1]] + [[b.sidept(z, k) for k in b.use] for z in S] + [[b.endpt(s, k, 1) for k in b.use] for s in b.sf[:-1][::-1]]
        b.zc = [None]*(len(b.sf)-1) + S + [None]*(len(b.sf)-1); nf = len(b.sf)-1; ns = len(S); b.nf = nf
        R = b.R = [[bm.verts.new(p) if p is not None else None for p in col] for col in cols]; nc = len(R)
        idx = lambda z: nf+min(range(ns), key=lambda i: abs(S[i]-z))
        b.iF, b.iB, b.iC, b.iK = idx(b.dF), idx(b.dB), idx(b.cowl), idx(b.back); b.iS = idx(b.cowl-b.k.get('cowlStrip', .07)) if c.hi else b.iC
        aF = idx(b.arch[0][0]-b.arch[0][2]) if b.arch else nf; aR = idx(b.arch[-1][0]+b.arch[-1][2]) if b.arch else nf+ns-1; b.aF, b.aR = aF, aR
        rowi = lambda k: max(i for i, u in enumerate(b.use) if u <= k)
        kb, kbR, k1 = rowi(b.kb), rowi(b.kbR), rowi(b.k.get('doorRow', 1)); shell = 0
        rb = 0 if c.k.get('pod') else .03; b.pBF = b.newpan('bumperF', rim=rb, edge=rb); b.pBR = b.newpan('bumperR', rim=rb, edge=rb); b.pH = b.newpan('hood', back=INSIDE); b.pT = b.newpan('trunk', back=INSIDE); b.pD = b.newpan('doorR', back=INSIDE, rim=.045)
        def face(q, p, st=0):
            u = []
            for v in q:
                if v is None: return
                if not any((v.co-w.co).length < 1e-5 for w in u): u.append(v)
            if len(u) < 3: return
            try: f = bm.faces.new(u)
            except ValueError: return
            f[b.Lp] = p; f[b.Ls] = st; return f
        two = b.k.get('lower2'); s2 = b.sty(b.k.get('lowerStyle', PAINT2S))
        for i in range(nc-1):
            for k in range(nk-1):
                p = shell
                if i < aF and k < kb: p = b.pBF
                elif i >= aR and k < kbR: p = b.pBR
                elif b.iF <= i < b.iB and k >= k1: p = b.pD
                face((R[i][k], R[i][k+1], R[i+1][k+1], R[i+1][k]), p, s2 if two is not None and b.use[k] < two else 0)
        hx = max(q.x for q in (b.sidept(b.dF, k) for k in b.use) if q); hy = (b.hub(b.dF)+b.belt(b.dF))/2      # door hinges: front edge, at the skin
        c.piv['doorR'] = [hx, hy, b.dF]; c.piv['doorL'] = [-hx, hy, b.dF]
        # top grids
        J, Jh, rat = b.J, b.Jh, [b.sf[j]/b.sJ for j in range(b.J+1)]; top = nk-1; crown = b.k.get('crownP', 2.4); cb = b.k.get('cowlBow', .10); bb = b.k.get('backBow', .06); zJ = R[J][top].co.z
        def topv(side, off0, off1, w, j):
            x = b.xc.get(j, side.x*rat[j]); r = x/side.x; z = side.z+lerp(off0[j], off1[j], w); d = b.deck(z); y = side.y+(d-side.y)*(1-r**crown)
            for h in b.k.get('bulges', []): y += h(x, z)
            return bm.verts.new((x, y, z))
        c1 = [-cb*(1-min(1, rat[j]/rat[Jh])**2) for j in range(J+1)]; c2 = [bb*(1-min(1, rat[j]/rat[Jh])**2) for j in range(J+1)]
        Tf = [[R[j][top] for j in range(J+1)]]; o0 = [R[j][top].co.z-zJ for j in range(J+1)]
        for i in range(J+1, b.iC+1): s = R[i][top].co; w = sm((s.z-zJ)/(b.cowl-zJ))**.8; Tf.append([topv(s, o0, c1, w, j) for j in range(J)]+[R[i][top]])
        cB = nc-1-J; zB = R[cB][top].co.z; o1 = [R[nc-1-j][top].co.z-zB for j in range(J+1)]; Tr = []
        for i in range(b.iK, cB): s = R[i][top].co; w = sm((s.z-b.back)/max(1e-3, zB-b.back)); Tr.append([topv(s, c2, o1, w, j) for j in range(J)]+[R[i][top]])
        Tr.append([R[nc-1-j][top] for j in range(J+1)]); b.Tf, b.Tr = Tf, Tr
        cow = b.sty(PLASTIC); sc = b.k.get('stripe' if c.hi else 'stripeLo', (9, 9)); s2s = b.sty(b.k.get('stripeStyle', PAINT2S)); str_ = lambda j, d=0: s2s if sc[0] <= j < sc[1] else d; hood0 = b.k.get('hoodFrom', 0) if c.hi else 0
        for i in range(len(Tf)-1):
            for j in range(J): inner = j < Jh; strip = inner and J+i >= b.iS; face((Tf[i][j], Tf[i+1][j], Tf[i+1][j+1], Tf[i][j+1]), b.pH if inner and not strip and i >= hood0 else shell, cow if strip else str_(j))
        t1 = len(Tr)-1-(b.k.get('trunkTo', 0) if c.hi else 0)
        for i in range(len(Tr)-1):
            for j in range(J): None if b.k.get('bed') and j < Jh else face((Tr[i][j], Tr[i+1][j], Tr[i+1][j+1], Tr[i][j+1]), b.pT if j < Jh and i < t1 and b.k.get('trunk', True) else shell, str_(j))
        # window sill strip along the cabin
        base = [Tf[-1][Jh]]
        for i in range(b.iC+1, b.iK): s = R[i][top].co; r = rat[Jh]; base.append(bm.verts.new((s.x*r, s.y+(b.deck(s.z)-s.y)*(1-r**crown), s.z)))
        base.append(Tr[0][Jh]); b.base = base
        for n, i in enumerate(range(b.iC, b.iK)): face((base[n], base[n+1], R[i+1][top], R[i][top]), b.pD if b.iF <= i < b.iB else shell)
        # greenhouse
        if b.k.get('roof'):
            ry, rw = fn1(b.k['roof']), fn1(b.k['roofW']); z0, z1 = b.k['roofZ']; nv = 1 if c.lo else b.k.get('gv', 2); bul = b.k.get('bulge', .02); drop = b.k.get('roofDrop', .055); rc = b.k.get('roofCrown', .03); hb = b.k.get('headerBow', .05); hbr = b.k.get('headerBowR', .03)
            zmap = lambda z: lerp(z0, z1, (z-b.cowl)/(b.back-b.cowl)); gst = b.sty(b.k['cabStyle']) if 'cabStyle' in b.k else 0; rst = b.sty(b.k['roofStyle']) if 'roofStyle' in b.k else gst
            def roofp(zt, j): h = b.hr[j]; bw = lerp(-hb, hbr, (zt-z0)/(z1-z0))*(1-h*h); return V((b.xc.get(j, rw(zt)*h), ry(zt)+rc*(1-h*h)-drop*(max(0, h-.62)/.38)**2, zt+bw))
            zs = [zmap(b.R[i][top].co.z) for i in range(b.iC, b.iK+1)]; n = len(zs)
            RF = [[bm.verts.new(roofp(z, j)) for j in range(Jh+1)] for z in zs]; b.RF = RF
            gb = [Tf[-1][j] for j in range(Jh)] + base + [Tr[0][j] for j in range(Jh-1, -1, -1)]; gt = [RF[0][j] for j in range(Jh)] + [RF[i][Jh] for i in range(n)] + [RF[-1][j] for j in range(Jh-1, -1, -1)]
            cen = V((0, 0, (z0+z1)/2)); G = []
            for p, q in zip(gb, gt):
                col = [p]
                for r in range(1, nv):
                    t = r/nv; a = p.co.lerp(q.co, t); o = V((a.x*1.3, 0, (a.z-cen.z)*.5)); o = o.normalized() if o.length > 1e-6 else V((0, 0, 1)); col.append(bm.verts.new(a+(o*.8+V((0, .6, 0)))*bul*4*t*(1-t)))
                G.append(col+[q])
            b.G = G
            for i in range(len(G)-1):
                for r in range(nv): face((G[i][r], G[i][r+1], G[i+1][r+1], G[i+1][r]), shell, gst)
            for i in range(n-1):
                for j in range(Jh): face((RF[i][j], RF[i+1][j], RF[i+1][j+1], RF[i][j+1]), shell, str_(j, rst))
        b.freeze()
    def freeze(b):
        """Remember the smooth skin: corner normals, and trees for finding points on it."""
        bm = b.bm; bm.faces.index_update(); bm.verts.index_update(); bm.normal_update(); cosl = math.cos(math.radians(b.k.get('smooth', 42))); b.src = []
        N = {f: f.normal.copy() for f in bm.faces}; A = {f: f.calc_area() for f in bm.faces}
        for f in bm.faces:
            f[b.Lo] = f.index; P = []; Q = []
            for v in f.verts:
                n = V((0, 0, 0))
                for g in v.link_faces:
                    if N[g].dot(N[f]) >= cosl: n += N[g]*A[g]
                if v.co.x < 1e-5: n.x = 0
                P.append(v.co.copy()); Q.append(n.normalized() if n.length > 1e-9 else N[f])
            b.src.append((P, Q, N[f]))
        b.keep = set(bm.verts); b.tree = BVHTree.FromBMesh(bm); b.edges0 = sum(1 for f in bm.faces)
    # -- probes: where is the skin?
    def hit(b, o, d):
        r = b.tree.ray_cast(V(o), V(d).normalized()); return (r[0], r[1]) if r[0] is not None else (None, None)
    def at_side(b, z, y):
        p, n = b.hit((3, y, z), (-1, 0, 0)); return (p, n) if p is not None else (V((b.W(z), y, z)), V((1, 0, 0)))
    def at_front(b, x, y): p, n = b.hit((abs(x), y, -9), (0, 0, 1)); return (p, n) if p is not None else (V((x, y, b.nose[3][0])), V((0, 0, -1)))
    def at_rear(b, x, y): p, n = b.hit((abs(x), y, 9), (0, 0, -1)); return (p, n) if p is not None else (V((x, y, b.tail[3][0])), V((0, 0, 1)))
    def at_top(b, x, z): p, n = b.hit((abs(x), 5, z), (0, -1, 0)); return (p, n) if p is not None else (V((x, b.deck(z), z)), V((0, 1, 0)))
    # -- cutting shapes into the skin
    AX = {'side': (V((1, 0, 0)), lambda p: V((0, p[1], p[0])), .30), 'front': (V((0, 0, -1)), lambda p: V((p[0], p[1], 0)), .22), 'rear': (V((0, 0, 1)), lambda p: V((p[0], p[1], 0)), .22), 'top': (V((0, 1, 0)), lambda p: V((p[0], 0, p[1])), .30)}
    def cut(b, view, pts, st=None, where=None, face=None, **pan):
        """Slice a convex outline into the skin. view side: (z,y) points, front/rear: (x,y), top: (x,z).
        st only: recolour. part=...: becomes its own panel; off<0 sinks it, hole=True opens it. Returns the panel id."""
        if b.c.lo and not pan.pop('lo', False): return None
        pan.pop('lo', None); ax, up, lim = b.AX[view]; lim = lim if face is None else face; bm = b.bm; P = [up(p) for p in pts]; cen = sum(P, V((0, 0, 0)))/len(P); L = b.Lr
        bm.normal_update(); F = [f for f in bm.faces if b.src[f[b.Lo]][2].dot(ax) > lim and (where is None or where(f))]
        lo = [min(p[i] for p in P) for i in range(3)]; hi = [max(p[i] for p in P) for i in range(3)]; act = [i for i in range(3) if abs(ax[i]) < .5]
        F = [f for f in F if all(max(v.co[i] for v in f.verts) > lo[i]+1e-4 and min(v.co[i] for v in f.verts) < hi[i]-1e-4 for i in act)]
        if not F: return None
        for f in bm.faces: f[L] = 0
        for f in F: f[L] = 1
        for i in range(len(P)):
            a, d = P[i], P[(i+1) % len(P)]; no = (d-a).cross(ax)
            if no.length < 1e-7: continue
            no.normalize()
            if (cen-a).dot(no) > 0: no = -no     # points out of the shape
            G = [f for f in bm.faces if f[L] == 1]
            if not G: return None
            es = {e for f in G for e in f.edges}; vs = {v for f in G for v in f.verts}
            bmesh.ops.bisect_plane(bm, geom=list(vs)+list(es)+G, dist=.0025, plane_co=a, plane_no=no)
            for f in bm.faces:
                if f[L] == 1 and (f.calc_center_median()-a).dot(no) > 0: f[L] = 0
        G = [f for f in bm.faces if f[L] == 1]
        if not G: return None
        if pan:
            part = pan.pop('part', 'shell'); into = pan.pop('into', None); pan.setdefault('gap', 0.0); pan.setdefault('rim', 0.0); p = b.newpan(part, **pan) if into is None else into
            for f in G: f[b.Lp] = p
        else: p = None
        if st is not None:
            s = b.sty(st)
            for f in G: f[b.Ls] = s
        b.heal(); return p
    def heal(b):
        """Undo splits that turned out not to matter: pieces of one original face with the same panel and colour grow together again."""
        bm = b.bm; key = lambda f: (f[b.Lo], f[b.Lp], f[b.Ls]); go = True
        while go:
            go = False
            for e in list(bm.edges):
                if not e.is_valid or len(e.link_faces) != 2: continue
                f, g = e.link_faces
                if key(f) != key(g): continue
                sh = [x for x in f.edges if x in set(g.edges)]; n = len(f.verts)
                if len(sh) > 1:      # must be one unbroken run, or the join would leave a hole
                    vs = [v for x in sh for v in x.verts]
                    if sum(1 for v in set(vs) if vs.count(v) == 1) != 2: continue
                try: r = bmesh.utils.face_join((f, g), False)
                except ValueError: r = None
                if r: go = True
        for v in list(bm.verts):
            if not v.is_valid: continue
            if not v.link_edges: bm.verts.remove(v); continue
            if len(v.link_edges) == 2 and not (v in b.keep):
                a, d = (x.other_vert(v) for x in v.link_edges)
                if (a.co-v.co).normalized().dot((d.co-v.co).normalized()) < -.99999 and all(len(f.verts) > 3 for f in v.link_faces):
                    try: bmesh.utils.vert_collapse_edge(v, v.link_edges[0])
                    except ValueError: pass
    def tailgate(b, f):
        """where= for a door that covers the whole tail: everything facing back, plus the little ledge at the waist."""
        n = b.src[f[b.Lo]][2]; return f[b.Lp] == 0 and (n.z > .1 or (f.calc_center_median().z > b.back-.03 and n.y > .3))
    def swoosh(b, view, pts, st, where=None):
        """Vinyl ribbon. pts: (a, b, width) along its middle."""
        if b.c.lo: return
        L = []
        for i, (x, y, w) in enumerate(pts):
            p0 = pts[max(0, i-1)]; p1 = pts[min(len(pts)-1, i+1)]; dx, dy = p1[0]-p0[0], p1[1]-p0[1]; l = math.hypot(dx, dy) or 1; L.append(((x-dy/l*w/2, y+dx/l*w/2), (x+dy/l*w/2, y-dx/l*w/2)))
        for (a, d), (e, f) in zip(L, L[1:]):
            q = [p for i, p in enumerate((a, e, f, d)) if i == 0 or p != (a, e, f, d)[i-1]]; b.cut(view, q, st, where=where)
    def window(b, view, pts, part, seal=.018, st=GLASS_S, off=0.0, **k):
        """Glass with a black seal round it."""
        if b.c.lo: return b.cut(view, pts, st, lo=True, part=part, **k)
        cx = sum(p[0] for p in pts)/len(pts); cy = sum(p[1] for p in pts)/len(pts)
        if seal:
            out = []; n = len(pts)
            for i in range(n):   # grow the outline evenly
                a, p, d = V((*pts[i-1], 0)), V((*pts[i], 0)), V((*pts[(i+1) % n], 0)); e1 = (p-a).normalized(); e2 = (d-p).normalized(); n1 = V((e1.y, -e1.x, 0)); n2 = V((e2.y, -e2.x, 0))
                if n1.dot(p-V((cx, cy, 0))) < 0: n1 = -n1
                if n2.dot(p-V((cx, cy, 0))) < 0: n2 = -n2
                q = p+(n1+n2)*seal/(1+max(-.3, n1.dot(n2))); out.append((max(0, q.x) if view != 'side' else q.x, q.y))
            b.cut(view, out, INK, **k)
        return b.cut(view, pts, st, part=part, off=off, wall=INK, **k)
    def rebate(b, F, pid, out, wid=.045, dep=.020):
        """Ledge under the tailgate of cars whose cabin is open behind it, so nobody looks in through the shut line."""
        for f in F:
            for l in f.loops:
                o = [g for g in l.edge.link_faces if g is not f]
                if not o or b.pan[o[0][b.Lp]]['part'] != PI['trunk'] or b.pan[o[0][b.Lp]]['off'] < 0: continue
                a, d = l.vert, l.link_loop_next.vert; t = (d.co-a.co).normalized(); w = f.normal.cross(t).normalized(); n = f.normal
                if a.co.x < 1e-5 and d.co.x < 1e-5: continue
                q = [a.co-n*dep+w*.012, d.co-n*dep+w*.012, d.co-n*dep-w*wid, a.co-n*dep-w*wid]
                for v in q: v.x = max(0, v.x)
                out([q[1], q[0], q[3], q[2]], [n]*4, DARK, 0, n)
    # -- output
    def finish(b, sides=(1, -1)):
        c = b.c; bm = b.bm; m = c.m; lo = c.lo; bm.normal_update(); L = b.Lp
        b.stat = []; P, N, C, M = [], [], [], []      # right side only; mirrored below
        def corner(f, v):
            S = b.src[f[b.Lo]]; w = poly_3d_calc(S[0], v.co); n = V((0, 0, 0))
            for a, q in zip(w, S[1]): n += q*a
            return n.normalized() if n.length > 1e-6 else S[2]
        cn = {f: [corner(f, v) for v in f.verts] for f in bm.faces}; vn = {}
        for f in bm.faces:
            for v, n in zip(f.verts, cn[f]): vn[v] = vn.get(v, V((0, 0, 0)))+n
        for v in vn: vn[v] = vn[v].normalized() if vn[v].length > 1e-6 else V((0, 1, 0))
        def tri(ps, ns, st, part):
            if (ps[1]-ps[0]).cross(ps[2]-ps[0]).length < 1e-8: return
            for p, n in zip(ps, ns): P.append(p); N.append(n); C.append(st.col); M.append((st.kind, int(st.gloss*255), int(st.glow*255), part))
        def poly(ps, ns, st, part, fn=None):
            k = len(ps)
            if k == 3: T = ((0, 1, 2),)
            elif k == 4: T = ((0, 1, 2), (0, 2, 3)) if (ps[0]-ps[2]).length <= (ps[1]-ps[3]).length else ((0, 1, 3), (1, 2, 3))
            else:
                from mathutils.geometry import tessellate_polygon
                T = []; fn = fn or (ps[1]-ps[0]).cross(ps[2]-ps[0])
                for t in tessellate_polygon([ps]): a, d, e = (ps[i] for i in t); T.append(t if (d-a).cross(e-a).dot(fn) >= 0 else (t[0], t[2], t[1]))
            for t in T: tri([ps[i] for i in t], [ns[i] for i in t], st, part)
        by = {}
        for f in bm.faces: by.setdefault(f[L], []).append(f)
        for pid, F in by.items():
            p = b.pan[pid]; S = set(F); mv = {}; seams = []
            if p['hole'] and not lo: continue
            for f in F:
                nv = len(f.verts)
                for l in f.loops:
                    e = l.edge; a, d = l.vert, l.link_loop_next.vert
                    if a.co.x < 1e-5 and d.co.x < 1e-5: continue
                    o = [g for g in e.link_faces if g is not f]
                    if o and o[0] in S: continue
                    q = b.pan[o[0][L]] if o else None
                    if q is None:
                        g, r, st = 0.0, p.get('edge', .03), b.styles[f[b.Ls]]
                        if pid == 0 and (abs(a.co.y-b.bot(a.co.z))+abs(d.co.y-b.bot(d.co.z)) < .03 or b.k.get('noLip')): continue     # underside and bolted arches: nobody sees that edge
                    elif q['hole']: g, r, st = 0.0, q.get('depth', .06), q['wall']
                    elif q['off'] < p['off']: g, r, st = 0.0, p['off']-q['off']+.002, q['wall']
                    elif p['off'] < q['off'] or p['off'] < 0: continue
                    else: g = min(p['gap'], q['gap']); r, st = (((.10 if q['part'] == PI['doorR'] else 0) if pid == 0 else p['rim']) if g else 0), p['rimst']
                    if q is not None and q['part'] == p['part'] and q['off'] == p['off'] and not q['hole']: continue
                    if lo: g = r = 0
                    if g:
                        t = (d.co-a.co).normalized(); inn = N3(f).cross(t).normalized()
                        ge = min(g, .32*f.calc_area()/max(1e-4, e.calc_length()))
                        for v in (a, d): mv.setdefault(v, []).append((inn, ge))
                    if r > 0: seams.append((a, d, r, st, f, g))
            pos = {}
            for f in F:
                for v in f.verts:
                    if v in pos: continue
                    q = v.co.copy()
                    if p['off'] and not lo: q = q+vn[v]*p['off']
                    if v in mv:
                        ds = mv[v]; s = V((0, 0, 0)); u = []
                        gm = min(x[1] for x in ds)
                        for d, _ in ds:
                            if not any(d.dot(e) > .98 for e in u): u.append(d)
                        for d in u: s += d
                        if len(u) > 1: s = s/(1+max(-.2, u[0].dot(u[1])))
                        if s.length > 2.2: s = s.normalized()*2.2
                        if v.co.x < 1e-5: s.x = 0
                        q = q+s*gm
                    pos[v] = q
            part = p['part']; t0 = len(P)
            for f in F: poly([pos[v] for v in f.verts], cn[f], b.styles[f[b.Ls]], part, f.normal)
            if pid == 0 and not lo and getattr(b, 'open', False): b.rebate(F, pid, poly)
            t1 = len(P); b.stat.append([PARTS[part], pid, len(F), (t1-t0)//3, len(seams)*2, 0, 0])
            if lo: continue
            for a, d, r, st, f, g in seams:
                qa, qd = pos[a]-vn[a]*r, pos[d]-vn[d]*r; n = (pos[a]-pos[d]).cross(qd-pos[d])
                n = n.normalized() if n.length > 1e-9 else V((0, 0, 1)); poly([pos[d], pos[a], qa, qd], [n]*4, st, part)
            if p['back'] is not None:
                r = p['rim']
                grp = {}
                for f in F: grp.setdefault(f[b.Lo], []).append(f)
                for o, fs in grp.items():
                    S0, N0, fn = b.src[o]; whole = sum((S0[i]-S0[0]).cross(S0[i+1]-S0[0]).length/2 for i in range(1, len(S0)-1))
                    if len(fs) > 1 and abs(sum(f.calc_area() for f in fs)-whole) < whole*.02: poly([q-n*r for q, n in zip(S0, N0)][::-1], [-n for n in N0][::-1], p['back'], part, -fn)
                    else:
                        for f in fs: vs = list(f.verts)[::-1]; poly([pos[v]-vn[v]*r for v in vs], [-vn[v] for v in vs], p['back'], part, -f.normal)
            if p['under'] > 0:       # what is left when a lamp or lid is knocked out
                for f in F: poly([v.co-vn[v]*p['under'] for v in f.verts], cn[f], BLACK, 0, f.normal)
        odd = b.k.get('oddDoor')      # ('doorL', style): that door came from another car
        for s in sides:
            for i in range(0, len(P), 3):
                for j in ((0, 1, 2) if s > 0 else (0, 2, 1)):
                    p, n = P[i+j], N[i+j]; k, gl, gw, pt = M[i+j]; q = m.mat @ V((p.x*s, p.y, p.z)); r = m.mat.to_3x3() @ V((n.x*s, n.y, n.z))
                    m.P.append(tuple(q)); m.N.append(tuple(r)); col = C[i+j]; pt = pt if s > 0 else LEFT.get(pt, pt)
                    if odd and pt == PI[odd[0]] and k in (PAINT, PAINT2): k, gl, gw, col = odd[1].kind, int(odd[1].gloss*255), 0, odd[1].col
                    m.C.append(col); m.M.append((k, gl, gw, pt)); m.C2.append((*col, 0)); m.UV.append((0, 0))
        b.tris = len(P)//3*len(sides); bm.free()
    # -- paths that follow the body, for skirts, splitters and trim
    def outline(b, k=0, i0=0, i1=None, dy=0.0):
        """Points and outward directions along ring row k."""
        r = [i for i, u in enumerate(b.use) if u <= k][-1]; P = [b.R[i][r].co.copy() for i in range(i0, (i1 if i1 is not None else len(b.R)-1)+1) if b.R[i][r] is not None and b.R[i][r].is_valid]; O = []
        for i in range(len(P)):
            t = P[min(i+1, len(P)-1)]-P[max(i-1, 0)]; o = V((t.z, 0, -t.x))
            if P[i].x < 1e-5: o.x = 0
            O.append(o.normalized()); P[i].y += dy
        return P, O
def N3(f): return f.normal

# ------------------------------------------------------------------ things under and around the skin
def guts(c, b, eng=True, boot=True, col=DARK, bay=None):
    """Floor, wheel wells, and open tubs for engine, cabin and boot, so a lost panel shows something believable."""
    m = c.m; m.part = 0; hi = c.hi; zN = min(p[0] for p in b.nose)+.13; zT = max(p[0] for p in b.tail)-.10; xi = {}
    for z0, yc, ra, F, wf in b.arch: xi[z0] = b.k.get('wellIn') or min(c.tx-(c.ww2 if z0 == c.zR else c.ww)/2-.07, b.W(z0)*.72)
    xin = min(xi.values()) if xi else b.W(0)*.80; b.open = not boot
    for s in c.both():
        for z0, yc, ra, F, wf in b.arch:
            ang = lambda z: -math.asin(max(-1, min(1, (yc-b.bot(z)-.012)/ra))); a0, a1 = ang(z0+ra), math.pi-ang(z0-ra); k = 8 if hi else 2 if c.k.get('pod') else 4; xo = lambda z, y: b.W(z)*.985+b.flare(z, y)-.028
            A = [(yc+ra*math.sin(lerp(a0, a1, i/k)), z0+ra*math.cos(lerp(a0, a1, i/k))) for i in range(k+1)]
            c.skin(lambda u, v: V((lerp(xo(A[round(u*k)][1], A[round(u*k)][0]), xi[z0], v), *A[round(u*k)])), k, 1, BLACK, lambda p: V((0, yc-p.y, z0-p.z)))
            c.quad([(xi[z0], y, z) for y, z in A], BLACK, (1, 0, 0))
    # floor: full width between the wheels, narrow where the wheels are
    yf = lambda z: b.bot(z)+.012; E = [zN] + [e for z0, yc, ra, *_ in b.arch for e in (z0-ra, z0+ra)] + [zT]
    for i, (p, q) in enumerate(zip(E, E[1:])):
        wd = (lambda z: xin) if i % 2 else (lambda z: b.hw(z)*b.rows[0][2]-.004); k = 2 if hi and i in (0, len(E)-2) else 1; Z = [lerp(p, q, j/k) for j in range(k+1)]
        c.skin(lambda u, v: V((lerp(-1, 1, u)*wd(Z[round(v*k)]), yf(Z[round(v*k)]), Z[round(v*k)])), 1, k, BLACK, (0, -1, 0))
    if c.lo: return
    top = lambda z: b.under(z, .055); zN = max(zN, next((z/50 for z in range(-300, 0) if z/50 > zN and b.under(z/50, .07) > b.bot(c.zF)+.20), zN))
    def cap(x, z):      # never higher than the skin right above
        p, _ = b.hit((abs(x), 5, z), (0, -1, 0)); return min(top(z), p.y-.05 if p is not None else b.bot(z)+.2)
    def tub(z0, z1, yb, st, ledge=True):
        k = max(2, round((z1-z0)/.45)); zz = [lerp(z0, z1, i/k) for i in range(k+1)]
        xi_ = lambda z: min(xin, b.hw(z)*.80); c.skin(lambda u, v: V((lerp(-1, 1, u)*xi_(zz[round(v*k)]), yb, zz[round(v*k)])), 2, k, st, (0, 1, 0))
        for s in c.both():
            c.skin(lambda u, v: V((xi_(zz[round(u*k)]), lerp(yb, cap(xi_(zz[round(u*k)]), zz[round(u*k)]), v), zz[round(u*k)])), k, 1, st, (-1, 0, 0))
            if ledge: c.skin(lambda u, v: (lambda x, z: V((x, cap(x, z), z)))(lerp(xi_(zz[round(u*k)]), b.hw(zz[round(u*k)])*.90, v), zz[round(u*k)]), k, 1, st, (0, 1, 0))
    ze = b.fw; tub(zN+.08, ze, b.bot(c.zF)+.10, col)
    if boot: tub(b.back+.02, zT-.02, b.bot(c.zR)+.16, col)
    xn = min(xin, b.hw(zN+.08)*.80); c.quad([(-xn, b.bot(zN+.08)+.03, zN+.08), (xn, b.bot(zN+.08)+.03, zN+.08), (xn, cap(xn, zN+.08), zN+.08), (-xn, cap(xn, zN+.08), zN+.08)], col, (0, 0, 1))
    # firewall and the shelf under the windscreen, both kept below the skin
    xs = xin+.12; ys = lambda z, d: min([b.belt(ze)+d]+[p.y-.035 for p in (b.hit((xs, 5, z), (0, -1, 0))[0], b.hit((xs*.7, 5, z), (0, -1, 0))[0]) if p is not None])
    y0, y1 = ys(ze, .02), ys(b.cowl-.02, .05)
    c.quad([(-xs, b.bot(ze)+.03, ze), (xs, b.bot(ze)+.03, ze), (xs, y0, ze), (-xs, y0, ze)], col, (0, 0, -1))
    c.quad([(-xs, y0, ze), (xs, y0, ze), (xs, y1, b.cowl), (-xs, y1, b.cowl)], col, (0, 1, 0))
    if not boot: return xin      # one-box bodies: the cabin runs through to the tailgate
    c.quad([(-xin, b.bot(b.back+.02)+.03, b.back+.02), (xin, b.bot(b.back+.02)+.03, b.back+.02), (xin, top(b.back), b.back+.02), (-xin, top(b.back), b.back+.02)], col, (0, 0, 1))
    xt = min(xin, b.hw(zT-.02)*.80); c.quad([(-xt, b.bot(zT-.02)+.03, zT-.02), (xt, b.bot(zT-.02)+.03, zT-.02), (xt, cap(xt, zT-.02), zT-.02), (-xt, cap(xt, zT-.02), zT-.02)], col, (0, 0, -1))
    return xin

def crash_frame(c, b, core=True, front=True):
    """Beam, radiator and a big front intercooler behind the front bumper; beam and box section behind the rear one."""
    if c.lo: return
    m = c.m; m.part = 0; zN = b.nose[2][0]; zT = b.tail[2][0]; w = b.W(b.zfs); y = b.hub(c.zF); rf = min(.80, b.hw(zN+.22)/w-.10); rr = min(.80, b.hw(zT-.22)/w-.10)
    m.box(w*1.8*rf, .10, .07, IRON, y=y+.06, z=zN+.18) if front else None; m.box(w*1.8*rr, .11, .07, IRON, y=y+.04, z=zT-.18)
    # solid dark face so no daylight shows through the nose
    yr = y+.16 if getattr(b, 'open', False) else b.belt(b.zrs)-.07; yh = min([b.belt(b.zfs)-.05, b.deck(zN+.21)-.05]+[(p.y if p is not None else y)-.07 for p in (b.hit((w*rf*k, 5, zN+.22), (0, -1, 0))[0] for k in (0, .6, 1))]); yh = max(yh, b.bot(b.zfs)+.08); c.quad([(-w*rf, b.bot(b.zfs)+.02, zN+.22), (w*rf, b.bot(b.zfs)+.02, zN+.22), (w*rf, yh, zN+.22), (-w*rf, yh, zN+.22)], BLACK, (0, 0, -1))
    c.quad([(-w*rr, b.bot(b.zrs)+.02, zT-.22), (w*rr, b.bot(b.zrs)+.02, zT-.22), (w*rr, yr, zT-.22), (-w*rr, yr, zT-.22)], BLACK, (0, 0, 1))
    if core:
        m.box(w*1.02, .17, .05, Style('#b9b6c6', MATTE, .6), y=y-.15, z=zN+.13, skip=('+z',))
        for i in range(4): c.quad([(-w*.5, y-.13+i*.036, zN+.103), (w*.5, y-.13+i*.036, zN+.103), (w*.5, y-.115+i*.036, zN+.103), (-w*.5, y-.115+i*.036, zN+.103)], INK, (0, 0, -1))

def engine(c, y, z, w=.46, d=.58, h=.30, col='#ff3a2a', kind='v8'):
    m = c.m
    if c.lo: return
    m.box(w*.72, h*.72, d, IRON, y=y, z=z, taper=(.86, .96), skip=('-y',)); cs = Style(col, MATTE, .7)
    if kind == 'v8':
        for s in c.both(): m.box(.15, .085, d*.92, cs, x=w*.30, y=y+h*.62, z=z, taper=(.7, .94), rz=-.45); c.rod([(w*.30+.09, y+h*.55, z+d*(i-.5)*.7) for i in (0, 1)], .035, STEEL, 4)
        m.cyl(.15, .06, CHROME, y=y+h*.98, z=z-.02, seg=12, r2=.12); m.box(.12, h*.34, d*.62, ALLOY, y=y+h*.68, z=z, skip=('-y',))
    elif kind == 'i4':
        m.box(.17, .10, d*.98, cs, x=-.02, y=y+h*.72, z=z, bevel=.022)
        for i in range(4): c.rod([(.06, y+h*.66, z+d*(i-1.5)*.24), (.20, y+h*.72, z+d*(i-1.5)*.24), (.27, y+h*.42, z+d*(i-1.5)*.17)], .026, ALLOY, 5)
        m.cyl(.085, .10, ALLOY, x=.30, y=y+h*.18, z=z-d*.30, axis='z', seg=8, bevel=.015); m.cyl(.05, .13, INK, x=.30, y=y+h*.18, z=z-d*.34, axis='z', seg=8)
    elif kind == 'stacks':
        m.box(w*.5, .06, d, ALLOY, y=y+h*.72, z=z, bevel=.012)
        for s in c.both():
            m.box(.12, .07, d*.96, cs, x=w*.42, y=y+h*.55, z=z, bevel=.018, rz=-.55)
            for i in range(4): m.cyl(.034, .13, CHROME, x=w*.17, y=y+h*.80, z=z+d*(i-1.5)*.23, r2=.050, seg=8, caps=False); m.cyl(.030, .125, INK, x=w*.17, y=y+h*.80, z=z+d*(i-1.5)*.23, r2=.046, seg=8)

def bay_kit(c, b, col='#ff3a2a', kind='v8', bar='#ff3a2a', z=None, h=.30):
    """Engine bay dressing: engine, radiator, tanks, battery, strut brace."""
    if c.lo: return
    m = c.m; m.part = 0; z = c.zF+.18 if z is None else z; y = b.bot(c.zF)+.10; engine(c, b.deck(z)-.095-h*1.18, z, h=h, col=col, kind=kind); zr = b.nose[4][0]+.30; x = b.W(c.zF)*.60
    m.box(x*1.5, .30, .05, IRON, y=b.under(zr)-.33, z=zr); m.box(x*1.3, .22, .02, INK, y=b.under(zr)-.29, z=zr+.03, skip=('-z',))
    yt = b.under(c.zF, .06); up = min(.035, b.deck(c.zF)-.05-yt); c.rod([(-x-.06, yt, c.zF), (-x*.4, yt+up, c.zF), (x*.4, yt+up, c.zF), (x+.06, yt, c.zF)], .017, Style(bar, MATTE, .7), 5)
    for s in c.both(): m.cyl(.075, .045, STEEL, x=x+.05, y=yt-.03, z=c.zF, seg=8)
    m.box(.17, .15, .23, Style('#2f6bff', MATTE, .5), x=x-.02, y=y+.14, z=b.fw-.22, taper=(.9, .9)); m.cyl(.065, .16, Style('#fff3dc', MATTE, .6), x=-x+.02, y=y+.18, z=b.fw-.22, seg=8)

def seat(c, x, y, z, col, col2=None, s=1.0, rx=-.20):
    """Bucket seat: dark shell with bolsters, coloured pads, harness."""
    m = c.m; a = Style(col, MATTE, .25); k = INK; m.at(x, y, z, s=s)
    m.box(.46, .13, .46, k, y=0, z=-.02, taper=(1.06, 1.0), skip=('-y',)); m.box(.31, .05, .43, a, y=.125, z=-.03, taper=(.88, .94), skip=('-y',))
    m.at(0, .08, .20, rx=-rx)
    m.extrude([(-.22, 0), (.22, 0), (.235, .40), (.17, .60), (.12, .78), (-.12, .78), (-.17, .60), (-.235, .40)], .10, k, 'z', z=.03, bevel=0)
    m.box(.27, .50, .05, a, y=.07, z=-.035, taper=(.86, .6), skip=('+z',)); m.box(.15, .11, .03, a, y=.625, z=-.03, skip=('+z',))
    for sx in c.both(): m.box(.055, .40, .13, k, x=.20, y=.06, z=-.06, taper=(.7, .4), skip=('-y',)); m.box(.04, .42, .012, Style(col2 or '#ffc22e', MATTE, .3), x=.072, y=.12, z=-.066, skip=('+z', '-y'))
    m.pop(); m.pop()

def driver(c, x, y, z, suit='#ffc22e', helmet='#f4f7ff', stripe='#ff2e9a', wheel=(.0, .36, -.47), s=1.0, fine=False):
    """The crash-test dummy who drives everything. (x,y,z) = seat cushion."""
    if c.lo: return
    m = c.m; st = Style(suit, MATTE, .5); hel = Style(helmet, MATTE, .9); g = INK; m.at(x, y, z, s=s)
    m.box(.36, .44, .22, st, y=.10, z=.05, bevel=.06 if fine else 0, rx=.14, taper=(1.08, .85), skip=('-y',)); m.box(.10, .38, .02, g, y=.14, z=-.085, rx=.14, skip=('+z', '-y'))
    m.ball(.150, hel, y=.71, z=.03, seg=10 if fine else 8, rings=6, sy=1.06, sz=1.10); m.box(.235, .085, .10, Style('#0c0b14', GLASS, 1), y=.685, z=-.095, bevel=.028 if fine else 0); m.box(.05, .085, .28, Style(stripe, MATTE, .8), y=.80, z=.035, taper=(1, .6), skip=('-y',))
    # crash-test markers: quartered discs on helmet and shoulder
    for sx in c.both():
        for q in range(4):
            a = q*math.pi/2; col = INK if q % 2 else GOLD; m.poly([(.158, .72, .035)]+[(.156, .72+.05*math.sin(a+t*math.pi/4), .035+.05*math.cos(a+t*math.pi/4)) for t in range(3)][::-1], col)
        hx, hy, hz = wheel[0]+.125, wheel[1], wheel[2]+.03
        c.rod([(.20, .44, .06), (.25, .26, -.12), (hx, hy, hz)], .046, st, 5); m.box(.085, .085, .085, g, x=hx, y=hy-.04, z=hz)
        c.rod([(.10, .10, -.10), (.12, .22, -.46), (.12, -.02, -.72)], .065, st, 5)
    m.pop()

def wheel_ring(c, x, y, z, r=.155, rx=.42, col=INK, hub='#ff2e9a'):
    m = c.m; n = 10; m.at(x, y, z, rx=rx-math.pi/2)
    path = [(r*math.cos(2*math.pi*i/n), 0, r*math.sin(2*math.pi*i/n)) for i in range(n+1)]; m.tube(path, .017, col, seg=3, caps=False)
    for a in (math.pi*.5, math.pi*1.17, math.pi*1.83): c.rod([(0, 0, 0), (r*math.cos(a), 0, r*math.sin(a))], .012, STEEL, 3)
    m.cyl(.035, .03, Style(hub, MATTE, .6), y=-.01, seg=6); m.pop()

def cabin(c, b, seatz=None, col='#d8342c', col2='#ffc22e', cage='#cfccda', drive=True, helmet='#f4f7ff', stripe='#ff2e9a', suit='#ffc22e', dx=.37, yf=None, back=None, passenger=True):
    """Floor, dash, seats, roll cage and driver."""
    if c.lo: return
    m = c.m; m.part = 0; z0, z1 = b.fw, b.back+.02; w = b.W(0)*.90; yf = b.bot(0)+.07 if yf is None else yf; belt = b.belt(b.dF); mid = lerp(b.dF, b.dB, .62) if seatz is None else seatz
    c.quad([(-w, yf, z0), (w, yf, z0), (w, yf, z1), (-w, yf, z1)], INSIDE, (0, 1, 0)); m.box(.20, .17, z1-z0-.5, INSIDE, y=yf, z=(z0+z1)/2-.12, taper=(.8, 1), skip=('-y',))
    zb = mid+.42 if back is None else back      # parcel shelf and rear bulkhead
    c.skin(lambda u, v: V((lerp(-w, w, u), lerp(yf, b.belt(z1)-.03, v), lerp(zb, z1, v))), 2, 1, INSIDE, (0, .6, -1))
    for s in c.both():       # quarter trim behind the door and the footwell ahead of it
        c.quad([(w*.985, yf, b.dB+.02), (w*.985, yf, z1), (w*.985, b.belt(z1)-.02, z1), (w*.985, b.belt(b.dB)-.02, b.dB+.02)], INSIDE, (-1, 0, 0)); c.quad([(w*.985, yf, z0), (w*.985, yf, b.dF-.0), (w*.985, belt-.02, b.dF-.0), (w*.985, belt-.02, z0)], INSIDE, (-1, 0, 0))
    zd = b.cowl+.20; yd = b.belt(b.cowl)-.03
    m.box(w*1.86, .17, .34, PLASTIC, y=yd-.15, z=zd-.06, taper=(.96, .7)); m.box(.44, .10, .16, INK, x=-dx, y=yd, z=zd, taper=(.8, .7)); c.block(-dx, yd+.05, zd+.07, .30, .055, .02, Style('#29e0ff', GLOW, .5, .35), (0, 0, 1)); c.block(0, yd-.05, zd+.10, .20, .07, .02, Style('#ff2e9a', GLOW, .5, .25), (0, 0, 1)); c.rod([(.07, yf+.15, mid-.36), (.07, yf+.34, mid-.38)], .02, STEEL, 4, True)
    ys = yf+.07
    fit = min(1.0, (fn1(b.k['roof'])(mid)-.06-ys)/.99) if b.k.get('roof') else 1.0
    if fit < .97: ys -= .04; fit = min(1.0, fit+.045)
    for x in ((-dx, dx) if passenger else (-dx,)): seat(c, x, ys, mid, col, col2, s=fit)
    if not passenger:      # no co-driver: a nitrous bottle rides along
        for i in (0,): m.at(dx, ys+.10, mid+.05, rx=-.5); m.cyl(.10, .44, Style('#2f6bff', MATTE, .85), seg=7); m.cyl(.03, .09, CHROME, y=.42, seg=5, caps=False); m.pop()
    wheel_ring(c, -dx, ys+.44*fit, mid-.53*fit)
    if drive: driver(c, -dx, ys+.10*fit, mid-.02, s=fit, suit=suit, helmet=helmet, stripe=stripe, wheel=(0, .34, -.50))
    if cage and b.k.get('roof'):
        cg = Style(cage, MATTE, .6); ry, rw = fn1(b.k['roof']), fn1(b.k['roofW']); r0, r1 = b.k['roofZ']; h = mid+.33; zh = min(h, r1-.06); wt = lambda z: rw(z)-.11; yt = lambda z: ry(z)-.11; R = .023; w = min(w, b.W(0)*b.rows[6][2]*b.shr-.045)
        c.rod([(-w*.90, yf, h), (-w*.90, b.belt(h), h), (-wt(zh), yt(zh), zh), (wt(zh), yt(zh), zh), (w*.90, b.belt(h), h), (w*.90, yf, h)], R, cg, 3); c.rod([(-w*.88, yf+.1, h), (wt(zh)*.8, yt(zh)-.03, zh)], R*.9, cg, 3)
        for s in c.both():
            c.rod([(wt(zh), yt(zh), zh), (wt(r0+.05), yt(r0+.05), r0+.05), (w*.92, b.belt(b.cowl)-.02, b.cowl+.12), (w*.92, yf, b.cowl+.14)], R, cg, 3)
            c.rod([(w*.90, yf+.32, h), (w*.92, yf+.16, b.cowl+.2)], R*.9, cg, 3); c.rod([(wt(zh), yt(zh)-.03, zh), (w*.70, b.belt(z1)-.04, z1-.05)], R*.9, cg, 3)

def headliner(c, b):
    """Inside of the roof and pillars, so the cabin is not see-through when glass is gone."""
    if c.lo or not getattr(b, 'RF', None): return
    m = c.m; m.part = 0; RF = [[v.co.copy() for v in r] for r in b.RF]; n = len(RF); nj = len(RF[0]); st = INSIDE; k = [0, n//2, n-1]
    for s in c.both():
        for a, d in zip(k, k[1:]):
            for j, l in ((0, nj-2), (nj-2, nj-1)): q = [RF[a][j], RF[d][j], RF[d][l], RF[a][l]]; c.quad([(p.x*.985, p.y-.028, p.z) for p in q], st, (0, -1, 0))

# ------------------------------------------------------------------ box-built bodies (trucks, buses)
def flat(c, pts, st, out, dz=None):
    """Flat outline (may be hollow like an arch), sliced every dz metres along z so it can dent."""
    bm = bmesh.new(); bm.faces.new([bm.verts.new(p) for p in pts]); bm.normal_update()
    if bm.faces[:][0].normal.dot(V(out)) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    if dz and c.hi:
        z0, z1 = min(p[2] for p in pts), max(p[2] for p in pts); n = max(1, round((z1-z0)/dz))
        bmesh.ops.triangulate(bm, faces=bm.faces)
        for i in range(1, n): bmesh.ops.bisect_plane(bm, geom=bm.verts[:]+bm.edges[:]+bm.faces[:], dist=1e-4, plane_co=(0, 0, lerp(z0, z1, i/n)), plane_no=(0, 0, 1))
        bmesh.ops.dissolve_limit(bm, angle_limit=.01, verts=bm.verts, edges=[e for e in bm.edges if abs(e.verts[0].co.z-e.verts[1].co.z) > 1e-4])
    c.m.add(bm, st)
def well(c, z0, yc, ra, x0, x1, a0=.0):
    """Dark wheel housing for box-built bodies."""
    k = 7 if c.hi else 3; A = [(yc+ra*math.sin(lerp(a0, math.pi-a0, i/k)), z0+ra*math.cos(lerp(a0, math.pi-a0, i/k))) for i in range(k+1)]
    for s in c.both(): c.skin(lambda u, v: V((lerp(x0, x1, v), *A[round(u*k)])), k, 1, BLACK, lambda p: V((0, yc-p.y, z0-p.z))); c.quad([(x1, y, z) for y, z in A], BLACK, (1, 0, 0)) if c.hi else None
def hull(c, prof, st, ch=.06, nx=3, side=None, arch=(), dz=.8, inner=True):
    """Closed body from a side outline. prof: (z, y, half width) going round: front bottom first, then up, back, down. st: one style, or one per edge
    (edge i joins point i to i+1): style, (style, part) or None. ch = chamfer. arch: (z, y, r) wheel cut-outs in the bottom edge."""
    n = len(prof); m = c.m; p0 = m.part; cz = sum(p[0] for p in prof)/n; cy = sum(p[1] for p in prof)/n; mid = V((0, cy, cz)); ch = ch if c.hi else ch*.6
    def ins(i, q=1.0):      # outline pulled in by the chamfer
        z, y, w = prof[i]; a = V((0, prof[i-1][1]-y, prof[i-1][0]-z)); d = V((0, prof[(i+1) % n][1]-y, prof[(i+1) % n][0]-z)); a.normalize(); d.normalize(); v = a+d; k = abs(a.cross(d).x); v = v*(ch*q/max(.25, k)) if v.length > 1e-3 else V((0, 0, 0)); return V((w, y+v.y, z+v.z))
    S = [ins(i) for i in range(n)]; sd = side or (st if isinstance(st, Style) else PAINTS)
    for i in range(n):
        j = (i+1) % n; e = st[i] if isinstance(st, list) else st
        if e is None: continue
        e, part = e if isinstance(e, tuple) else (e, None); (z0, y0, w0), (z1, y1, w1) = prof[i], prof[j]; out = V((0, z1-z0, -(y1-y0))); ce = V((0, (y0+y1)/2, (z0+z1)/2)); out = out if out.dot(ce-mid) > 0 else -out; L = V((0, y1-y0, z1-z0)).length; nv = max(1, round(L/1.3)) if c.hi else 1
        m.part = PI[part] if part else p0; c.skin(lambda u, v: V((lerp(-1, 1, u)*(lerp(w0, w1, v)-ch), lerp(y0, y1, v), lerp(z0, z1, v))), nx if c.hi else 1, nv, e, out); m.part = p0
        if part is None:
            for s in c.both(): c.quad([(w0-ch, y0, z0), (w1-ch, y1, z1), S[j], S[i]], e, out*.5/out.length+V((.5, 0, 0)))
        else:
            for s in c.both(): c.quad([(w0-ch, y0, z0), (w1-ch, y1, z1), S[j], S[i]], sd, out*.5/out.length+V((.5, 0, 0)))
            if inner and c.hi: o = out.normalized()*-.05; c.quad([V((q*(w-ch), y, z))+o for q, w, y, z in ((-1, w0, y0, z0), (1, w0, y0, z0), (1, w1, y1, z1), (-1, w1, y1, z1))], BLACK, out)
    P = list(S); yb = S[-1].y
    for z, y, r in sorted(arch, reverse=True):
        a0 = math.asin(max(-1, min(1, (yb-y)/r))); k = 8 if c.hi else 4; P += [V((S[0].x, y+r*math.sin(lerp(a0, math.pi-a0, i/k)), z+r*math.cos(lerp(a0, math.pi-a0, i/k)))) for i in range(k+1)]
    for s in c.both(): flat(c, P, sd, (1, 0, 0), dz)
    for z, y, r in arch: well(c, z, y, r, S[0].x, S[0].x-.44)
def panel(c, pts, st, d=.014, rim=DARK, back=None):
    """Raised flat panel (door, hatch) from points on a plane, facing +x for the right side: outline -> face pushed out by d with a dark rim."""
    P = [V(p) for p in pts]; n = (P[1]-P[0]).cross(P[2]-P[0]).normalized(); n = n if n.dot(V((1, 0, 0))) > .05 or abs(n.x) < .05 and n.dot(sum(P, V((0, 0, 0)))/len(P)) > 0 else -n; Q = [p+n*d for p in P]; c.quad(Q, st, n)
    for i in range(len(P)): j = (i+1) % len(P); o = (P[i]+P[j])/2-sum(P, V((0, 0, 0)))/len(P); c.quad([P[i]-n*.03, P[j]-n*.03, Q[j], Q[i]], rim, o)
    if back and c.hi: c.quad([p-n*.03 for p in P], back, -n)
def markers(c, pts, st=AMBER, w=.10, h=.045, face=(0, 0, -1)):
    for p in pts: c.block(*p, w, h, .02, st, face)
def dome(c, x, y, z, s=1.0, col='#2fd4ff'):
    """Glowing sensor dome: nobody is driving this one."""
    m = c.part('extra', (x, y, z)); k = 10 if c.hi else 5; g = Style(col, GLOW, .6, .5)
    m.push(Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.pi/2, 4, 'Z'))
    if c.hi: c.lathe([(-.02, .17*s), (.05*s, .15*s)], k, PLASTIC); c.lathe([(.05*s, .125*s), (.13*s, .125*s)], k, g); c.lathe([(.13*s, .15*s), (.17*s, .13*s), (.20*s, .06*s)], k, PLASTIC); c.disc(.20*s, .06*s, k, g); c.disc(.05*s, .15*s, k, PLASTIC)
    else: c.lathe([(-.01, .15*s), (.15*s, .13*s)], k, g); c.disc(.15*s, .13*s, k, PLASTIC)
    m.pop()
def coil(c, a, d, r=.055, st=None, seg=6, n=4, core=STEEL):
    """Spring and damper from point a to d."""
    a, d = V(a), V(d); st = st or Style('#ff2e2e', MATTE, .7); c.rod([a, d], r*.42, core, 4)
    if c.lo: return
    ax = (d-a); L = ax.length; q = V((1, 0, 0)).rotation_difference(ax).to_matrix().to_4x4(); c.m.push(Matrix.Translation(a) @ q); pr = [(L*.12, r*.55)]
    for i in range(n): x = L*lerp(.14, .88, i/n); k = L*.74/n; pr += [(x+k*.25, r), (x+k*.55, r), (x+k*.98, r*.62)]
    c.lathe(pr, seg, st); c.m.pop()

# ------------------------------------------------------------------ wheels
def turned(c, x, y, z, prof, seg, sts, rx=0.0):
    """Turned shape standing up: prof is (height, radius)."""
    c.m.push(Matrix.Translation((x, y, z)) @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(math.pi/2, 4, 'Z')); c.lathe(prof, seg, sts); c.m.pop()
def wheels(c, style='five', rim='#e9e6f2', lip='#ffffff', deep=.36, disc='#a9a6b8', caliper='#ff2e2e', wall=None, nut='#ff2e9a', knob=0.0, rimk=MATTE, gl=.75, size=.735, bolts=False, styleR=None):
    """Four wheels at the right physics places. deep = how far the spokes sit inside the lip, as a share of the tyre width."""
    m = c.m
    for pn, z, r, w in (('wheelF', c.zF, c.r, c.ww), ('wheelR', c.zR, c.r2, c.ww2)):
        for s in c.both(pn, (c.tx, r, z)): m.at(c.tx, r, z); wheel(c, r, w, styleR if styleR and pn == 'wheelR' else style, rim, lip, deep, disc, wall, nut, knob, rimk, gl, size, bolts); m.pop()
        if c.k.get('bareHub'): continue
        if c.hi and c.k.get('pod'):
            m.part = 0
            for s in c.both(): m.cyl(.07, .16, IRON, x=c.tx-w*.42, y=r, z=z, axis='x', seg=5)
        elif c.hi:
            m.part = 0; cal = Style(caliper, MATTE, .75); R = r*size
            for s in c.both():
                m.at(c.tx, r, z); xb = -w*.12; c.lathe([(xb-.12, .06), (xb-.03, .06)], 6, IRON); c.lathe([(xb-.05, R*.60), (xb-.03, R*.58), (xb-.03, 0)], 9, IRON)
                a0 = math.radians(200 if pn == 'wheelF' else -20); bm = bmesh.new(); n = 2; rows = []
                for i in range(n+1):
                    a = a0+math.radians(-30+60*i/n); rows.append([bm.verts.new((x, q*math.sin(a), q*math.cos(a))) for x, q in ((xb-.045, R*.44), (xb+.045, R*.46), (xb+.052, R*.70), (xb+.035, R*.80), (xb-.045, R*.80))])
                for i in range(n):
                    for k in range(5): bm.faces.new((rows[i][k], rows[i][(k+1) % 5], rows[i+1][(k+1) % 5], rows[i+1][k]))
                bm.faces.new(rows[0]); bm.faces.new(rows[-1]); c.solid(bm, cal); m.pop()

def wheel(c, r, w, style, rim, lip, deep, disc, wall, nut, knob, rimk, gl, size, bolts):
    m = c.m; hi = c.hi; h = w/2; R = r*size; n = c.k.get('seg', 18) if hi else c.k.get('segLo', 12); pod = c.k.get('pod')
    if pod and hi: n = 16
    ph = -math.pi/2; RIM = Style(rim, rimk, gl); LIP = Style(lip, METAL if rimk == METAL else MATTE, min(1, gl+.12)); BAR = Style(tuple(int(q*.55) for q in rgb(rim)), rimk, gl*.8); W = Style(wall, MATTE, .3) if wall else TYRE
    if not hi:
        c.lathe([(-h*.9, R), (-h*.86, r), (h*.86, r), (h*.98, lerp(R, r, .4)), (h*.92, R*.96)] if not pod else [(-h*.9, r), (h*.9, r), (h*.98, R)], n, TYRE, ph)
        c.disc(h*.50 if style != 'steel' else h*.8, R*.98, n, Style(tuple(int(q*.42) for q in rgb(rim)), MATTE, .4), ph) if not pod else c.disc(h*.9, R*1.0, n, RIM, ph)
        if not pod: spokes(c, style, h, w, R, deep*.5, RIM)
        return
    if pod:
        n = c.k.get('seg', 12); c.lathe([(-h*.92, R*.9), (-h*.92, r), (h*.86, r), (h, lerp(R, r, .5)), (h*.94, R)], n, TYRE, ph); c.disc(-h*.5, R*.95, 8, BLACK, ph)
        if style == 'truck': c.lathe([(h*.94, R), (h*.45, R*.80), (h*.45, R*.45), (h*.95, R*.32), (h, 0)], n, [LIP, RIM, RIM, Style(nut, MATTE, .5)], ph)
        else: c.lathe([(h*.94, R), (h*.62, R*.84), (h*.80, R*.30), (h*.80, 0)], n, [LIP, RIM, RIM], ph)
        for i in range(c.k.get('holes', 5)): a = 2*math.pi*(i+.5)/c.k.get('holes', 5); x, q = (h*.46, .62) if style == 'truck' else (h*.735, .58); c.disc(x, R*.10, 5, INK, a, y=R*q*math.sin(a), z=R*q*math.cos(a))
        return
    # tyre and rim in one turned profile, from the inner bead over the tread to the bottom of the dish
    xs = h*.93-deep*w; T = [(-h*.97, R*1.0), (-h*.84, r), (h*.80, r), (h*.97, lerp(R, r, .80)), (h*1.0, lerp(R, r, .45)), (h*.93, R*1.015)]
    if pod: T = [T[0], T[1], T[2], T[4], T[5]]
    if knob and c.k.get('tread'):      # monster tyre: one solid carcass, two staggered rows of lugs, nothing floating
        N = c.k['tread']; q = r-knob; c.lathe([(-h*.90, R), (-h*1.0, lerp(R, q, .55)), (-h*.96, q)], n, TYRE, ph); c.lathe([(h*.96, q), (h*1.0, lerp(R, q, .55)), (h*.93, R*1.015)], n, TYRE, ph)
        at = lambda x, rr, a: V((x, rr*math.sin(a), rr*math.cos(a))); pit = 2*math.pi/N; lug = pit*.60; T2 = tint(TYRE, smooth=25)
        for sx in (1, -1):
            bm = bmesh.new(); fl = []; xo, xi = sx*h*.96, sx*h*.03; sk = .13
            for i in range(N):
                a = -math.pi/2+pit*(i+(0 if sx > 0 else .5))-lug/2; b, d = a+lug, a+pit; F = lambda *v: fl.append((bm.faces.new([bm.verts.new(p) for p in v[0]]), v[1]))
                mid = V((0, math.sin((a+b)/2), math.cos((a+b)/2))); tan = V((0, math.cos((a+b)/2), -math.sin((a+b)/2)))
                F([at(xo, r, a), at(xi, r, a+sk), at(xi, r, b+sk), at(xo, r, b)], mid); F([at(xo, q, b), at(xi, q, b+sk), at(xi, q, d+sk), at(xo, q, d)], V((0, math.sin((b+d)/2), math.cos((b+d)/2))))
                F([at(xo, q, a), at(xi, q, a+sk), at(xi, r, a+sk), at(xo, r, a)], -tan); F([at(xo, q, b), at(xi, q, b+sk), at(xi, r, b+sk), at(xo, r, b)], tan); F([at(xo, q, a), at(xo, r, a), at(xo, r, b), at(xo, q, b)], V((sx, 0, 0))); F([at(xi, q, a+sk), at(xi, r, a+sk), at(xi, r, b+sk), at(xi, q, b+sk)], V((-sx, 0, 0)))
            bm.normal_update(); [f.normal_flip() for f, o in fl if f.normal.dot(o) < 0]; m.add(bm, T2)
    elif knob:      # off-road blocks: every other segment stands proud
        c.lathe([(-h*.90, R), (-h*.98, lerp(R, r, .6)), (-h*.86, r-knob)], n, TYRE, ph); c.lathe([(-h*.86, r-knob), (h*.86, r-knob)], n, INK, ph); c.lathe([(h*.86, r-knob), (h*1.0, lerp(R, r, .55)), (h*.93, R*1.015)], n, TYRE, ph)
        N = c.k.get('blocks', 8)
        for i in range(N*2):
            a = 2*math.pi*i/(N*2)+(0 if i % 2 else 0); da = math.pi/N*.56; sx = 1 if i % 2 else -1; x0, x1 = (h*.02, h*1.0) if sx > 0 else (-h*1.0, -h*.02); q = []
            for x, t in ((x0, -da/2), (x1, -da/2), (x1, da/2), (x0, da/2)):
                q.append((x, a+t+(.10*sx if abs(x) < h*.5 else 0)))
            top = r if i else r; bm = bmesh.new(); A = [bm.verts.new((x, (top)*math.sin(t), (top)*math.cos(t))) for x, t in q]; B = [bm.verts.new((x*1.02, (r-knob*1.3)*math.sin(t), (r-knob*1.3)*math.cos(t))) for x, t in q]
            bm.faces.new(A)
            for k in (0, 1, 2): bm.faces.new((A[k], A[(k+1) % 4], B[(k+1) % 4], B[k]))
            bm.normal_update(); f0 = next(iter(bm.faces)); cx = f0.calc_center_median()
            if f0.normal.dot(V((0, cx.y, cx.z))) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
            bm.normal_update()
            for f in bm.faces:
                if f is f0: continue
                ce = f.calc_center_median()-V((cx.x, cx.y*.95, cx.z*.95))
                if f.normal.dot(ce) < 0: f.normal_flip()
            m.add(bm, TYRE)
    else: c.lathe(T, n, [TYRE]*(len(T)-2)+[W] if not wall else [TYRE]*(len(T)-3)+[W, W], ph)
    xb = -w*.12
    if pod: c.lathe([(h*.93, R*1.015), (h*.98, R*.97), (h*.62, R*.90), (h*.55, 0)], n, [LIP, BAR, INK], ph)
    else:
        c.lathe([(h*.93, R*1.015), (h*1.0, R*1.0), (h*.97, R*.935), (xb-.02, R*.875)], n, [LIP, LIP, BAR], ph)
        ds = Style(disc, METAL, .55); c.lathe([(xb+.012, R*.70), (xb+.012, R*.34), (xb+.03, 0)], 14, [ds, IRON], ph); c.disc(xb-.022, R*.87, 10, BLACK, ph)
    if bolts:
        for i in range(10): a = 2*math.pi*i/10; c.disc(h*1.012, .017, 4, IRON, a, y=R*.972*math.sin(a), z=R*.972*math.cos(a))
    spokes(c, style, h, w, R, deep, RIM); xh = h*.93-deep*w+.012
    if not pod: c.lathe([(xh-.03, R*.20), (xh+.016, R*.16), (xh+.02, R*.09)], 9, RIM); c.lathe([(xh+.02, R*.10), (xh+.05, R*.07), (xh+.05, 0)], 6, Style(nut, MATTE, .8))

def spokes(c, style, h, w, R, deep, RIM):
    """Spoke sets. Each spoke: (angle at hub, angle at rim, half width at hub, half width at rim)."""
    m = c.m; hi = c.hi; tau = 2*math.pi; L = []; th = .035; xh = h*.93-deep*w; xe = xh+w*.05; rb = R*.12; rt = R*.915
    if style == 'five': L = [(tau*i/5, tau*i/5, .30, .21) for i in range(5)]
    elif style == 'star': L = [(tau*i/5+.5, tau*i/5+.5, .42, .10) for i in range(5)]
    elif style == 'split': L = [(tau*i/5+s*.10, tau*i/5+s*.24, .10, .055) for i in range(5) for s in (1, -1)]
    elif style == 'mesh': L = [(tau*i/8+s*.16, tau*i/8-s*.20, .075, .040) for i in range(8) for s in (1, -1)] if hi else [(tau*i/8, tau*i/8, .1, .07) for i in range(8)]
    elif style == 'six': L = [(tau*i/6, tau*i/6, .20, .20) for i in range(6)]
    elif style == 'four': L = [(tau*i/4+.4, tau*i/4+.4, .52, .30) for i in range(4)]
    elif style == 'turbine': L = [(tau*i/9, tau*i/9+.36, .11, .10) for i in range(9)]
    elif style == 'eight': L = [(tau*i/8, tau*i/8, .16, .085) for i in range(8)]
    elif style == 'fan':
        n = 12 if hi else 8; c.lathe([(xe-.02, R*.93), (xe+.012, R*.88), (xh, R*.20), (xh, 0)] if hi else [(xe+.012, R*.93), (xh, 0)], 18 if hi else 10, RIM)
        if hi:
            for i in range(n): a = tau*i/n; q = [(xe+.016, R*.86, a-.09), (xe+.016, R*.86, a+.09), (xh+.018, R*.42, a+.16), (xh+.018, R*.42, a+.04)]; c.quad([(x, r*math.sin(t), r*math.cos(t)) for x, r, t in q], INK, (1, 0, 0))
        return
    elif style == 'steel':
        k = 14 if hi else 8; c.lathe([(h*.55, R*.93), (h*.72, R*.74), (h*.60, R*.52), (h*.80, R*.24), (h*.80, 0)], k, RIM)
        for i in range(6 if hi else 0): a = tau*i/6; c.disc(h*.735, R*.085, 6, INK, y=R*.66*math.sin(a), z=R*.66*math.cos(a))
        return
    elif style == 'truck':
        k = 14 if hi else 8; c.lathe([(h*.30, R*.93), (h*.42, R*.72), (h*.42, R*.46), (h*.98, R*.34), (h*1.02, 0)], k, [RIM, RIM, RIM, Style('#ffc22e', MATTE, .5)] if hi else RIM)
        for i in range(8 if hi else 0): a = tau*i/8; c.disc(h*.425, R*.07, 5, INK, y=R*.59*math.sin(a), z=R*.59*math.cos(a))
        return
    ns = 2 if hi and len(L) < 8 else 1
    for a0, a1, w0, w1 in L:
        rows = []; bm = bmesh.new()
        for i in range(ns+1):
            t = i/ns; a = lerp(a0, a1, t); r = lerp(rb, rt, t); x = lerp(xh, xe, t*t); hw = lerp(w0, w1, t)*R*.62; ca, sa = math.cos(a), math.sin(a)
            def P(x, e): return bm.verts.new((x, r*sa+e*ca, r*ca-e*sa))
            rows.append([P(x-th, -hw*1.05), P(x, -hw*.72), P(x, hw*.72), P(x-th, hw*1.05)])
        for i in range(ns):
            for k in range(3): bm.faces.new((rows[i][k], rows[i][k+1], rows[i+1][k+1], rows[i+1][k]))
        if not hi:      # far away: just the face of the spoke
            for f in [f for f in bm.faces if abs(f.calc_center_median().x-xh) > .01 and len({round(v.co.x, 4) for v in f.verts}) > 2]: bm.faces.remove(f)
        bm.normal_update()
        for f in bm.faces:
            t = V((0, 0, 0)); ce = f.calc_center_median(); a = math.atan2(ce.y, ce.z)
            if abs(f.normal.x) > .5: ok = f.normal.x > 0
            else: mid = sum((v.co for r in rows for v in r), V((0, 0, 0)))/((ns+1)*4); d = ce-mid; ax = V((0, math.sin(lerp(a0, a1, .5)), math.cos(lerp(a0, a1, .5)))); d -= ax*d.dot(ax); d.x = 0; ok = f.normal.dot(d) > 0
            if not ok: f.normal_flip()
        m.add(bm, RIM)

def dead_axle(c, z, r, w, rim='#b9b4c6'):
    """Extra rear axle of a heavy. It belongs to the body, so its wheels are plain discs that do not show they stand still."""
    c.m.part = 0; h = w/2; R = r*.62; RM = Style(rim, MATTE, .6)
    for s in c.both():
        c.m.at(c.tx, r, z)
        if c.hi: c.lathe([(-h*.92, r), (h*.86, r), (h, lerp(R, r, .5)), (h*.94, R), (h*.45, R*.80), (h*.62, 0)], 12, [TYRE, TYRE, TYRE, RM, RM], -math.pi/2)
        else: c.lathe([(-h, r), (h, r), (h*.9, 0)], 8, [TYRE, RM], -math.pi/2)
        c.m.pop()
def pod_guts(c, b, z=None, bay=True):
    """Inside a driverless pod: benches, a server rack with lights, a battery under the hood. No wheel, no people."""
    if c.lo: return
    m = c.m; m.part = 0; z0, z1 = b.fw, b.back+.02; w = b.W(0)*.80; yf = b.bot(0)+.08; mid = lerp(b.dF, b.dB, .6) if z is None else z; SEAT = Style('#4a5a8a', MATTE, .2)
    c.quad([(-w, yf, z0), (w, yf, z0), (w, yf, z1), (-w, yf, z1)], INSIDE, (0, 1, 0))
    for s in c.both(): c.quad([(w, yf, z0), (w, yf, z1), (w, b.belt(z1)-.03, z1), (w, b.belt(z0)-.03, z0)], INSIDE, (-1, 0, 0))
    m.box(w*1.7, .34, .46, SEAT, y=yf, z=mid, skip=('-y',)); m.box(w*1.7, .52, .13, SEAT, y=yf+.30, z=mid+.27, taper=(1, .6), skip=('-y',))
    m.box(w*1.3, .50, .26, PLASTIC, y=yf, z=b.cowl+.22, skip=('-y',)); c.block(0, yf+.40, b.cowl+.35, w*.9, .06, .02, Style('#29e0ff', GLOW, .3, .4), (0, 0, 1)); c.block(0, yf+.28, b.cowl+.35, w*.6, .05, .02, Style('#ff2e9a', GLOW, .3, .3), (0, 0, 1))
    if bay:
        zb = (b.zfs+b.fw)/2; y = b.bot(c.zF)+.10; h = b.under(zb, .10)-y; m.box(.86, h, .62, Style('#3a62c8', MATTE, .4), y=y, z=zb, taper=(.94, .94), skip=('-y',)); m.box(.70, .03, .10, GOLD, y=y+h, z=zb-.12, skip=('-y',))
# ------------------------------------------------------------------ warning paint and lamps
def hazard(c, x0, x1, y0, y1, z, n, f=1, axis='z', st=(GOLD, INK), x=None):
    """Slanted gold and black stripes on a flat strip. axis z: strip faces +-z; axis x: strip faces +x and runs along z."""
    d = (x1-x0)/n; sl = (y1-y0)*.55
    for i in range(n):
        a, b = x0+i*d, x0+(i+1)*d; q = [(max(x0, min(x1, a-sl/2)), y0), (max(x0, min(x1, b-sl/2)), y0), (max(x0, min(x1, b+sl/2)), y1), (max(x0, min(x1, a+sl/2)), y1)]; s = st[i % 2]
        c.quad([(p, y, z) if axis == 'z' else (x, y, p) for p, y in q], s, (0, 0, f) if axis == 'z' else (1, 0, 0))
def beacon(c, x, y, z, s=1.0, col='#ff8a1e'):
    c.m.push(Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.pi/2, 4, 'Z')); k = 8 if c.hi else 5; g = Style(col, GLOW, .5, .95); c.lathe([(-.02, .13*s), (.04*s, .13*s), (.05*s, .10*s), (.16*s, .10*s), (.21*s, .06*s)] if c.hi else [(0, .11*s), (.2*s, .08*s)], k, [INK, INK, g, g] if c.hi else g); c.disc(.21*s if c.hi else .2*s, .06*s if c.hi else .08*s, k, g); c.m.pop()

# ------------------------------------------------------------------ bolt-ons
def mirrors(c, b, z, y=None, st=PAINTS, w=.17, h=.105, arm=.10, glow=None):
    y = b.belt(z)+.06 if y is None else y; p, n = b.at_side(z, b.belt(z)-.03); x = p.x-.05
    if c.lo and c.k.get('pod'): return
    for s in c.both('mirror', (x, y-.03, z)):
        m = c.m
        if c.k.get('pod'): m.box(w+arm*.8, h, .10, st, x=x+arm*.6+w*.42, y=y-.02, z=z-.01, taper=(.9, .8), skip=('+z',)); m.box(w*.8, h*.8, .012, Style('#9fd8ff', METAL, 1), x=x+arm+w*.42, y=y-.01, z=z+.045, skip=('-z',)); continue
        if c.hi: c.rod([(x, y-.05, z+.02), (x+arm, y+.02, z)], .018, PLASTIC, 5)
        m.box(w, h, .10, st, x=x+arm+w*.42, y=y-.02, z=z-.01, bevel=.026 if c.hi else 0, taper=(.92, .8)); m.box(w*.78, h*.7, .012, Style('#9fd8ff', METAL, 1), x=x+arm+w*.42, y=y+.0, z=z+.045) if c.hi else None

def wing(c, z, y, w, chord=.26, st=PAINTS, plate=PAINT2S, stay=.17, foot=None, th=.028, rake=.16, stays=CARBON, plates=(.24, .13), sx=.52, seg=4):
    """Rear wing: curved blade, two stays, end plates. (z,y) = leading edge of the blade."""
    m = c.part('spoiler', (0, y-stay, z+chord*.5)); h = w/2; pr = [(0, 0), (chord*.30, .030), (chord*.72, .034+chord*rake*.5), (chord, chord*rake+.030), (chord, chord*rake+.018), (chord*.55, .004), (chord*.2, -.012)]
    n = seg if c.hi else 1; bm = bmesh.new(); rows = [[bm.verts.new((lerp(-h, h, i/(n*2)), y+q, z+p)) for p, q in pr] for i in range(n*2+1)]; k = len(pr)
    for a, d in zip(rows, rows[1:]):
        for i in range(k): bm.faces.new((a[i], a[(i+1) % k], d[(i+1) % k], d[i]))
    bm.faces.new(rows[0]); bm.faces.new(rows[-1]); c.solid(bm, st)
    for s in c.both():
        if plates: a, d = plates; c.slab([(h, y-d*.72, z-.03), (h, y+d*.30, z-.01), (h, y+chord*rake+d*.55, z+chord+.02), (h, y-d*.25, z+a+.04)], (.016, 0, 0), plate)
        f = foot or (z+chord*.55, y-stay); c.slab([(h*sx, f[1]-.01, f[0]-.09), (h*sx, y+.005, z+chord*.10), (h*sx, y+.03, z+chord*.66), (h*sx, f[1]-.01, f[0]+.10)], (.020, 0, 0), stays)

def skirt(c, b, st=CARBON, out=.055, th=.028, z0=None, z1=None, fin=True, y=None, neon=None):
    """Side skirt blade between the arches, with a kick-up fin at the rear wheel."""
    a, d = b.arch[0], b.arch[1]; z0 = a[0]+a[2]-.02 if z0 is None else z0; z1 = d[0]-d[2]+.02 if z1 is None else z1; n = 3 if c.hi else 1; c.m.part = 0
    for s in c.both():
        Z = [lerp(z0, z1, i/n) for i in range(n+1)]; P = [V((b.W(z)*b.rows[0][2]+b.flare(z, b.bot(z))*.8-.035, (b.bot(z) if y is None else y)+.0, z)) for z in Z]
        c.sweep(P, [(1, 0, 0)]*(n+1), [(0, -.012), (out+.035, -.012), (out+.03, th-.012), (.03, th+.012), (0, th+.012)], st)
        if fin and c.hi: q = P[-1]; c.slab([(q.x+.03+out, q.y, q.z-.03), (q.x+.03+out, q.y, q.z-.30), (q.x+.03+out, q.y+.12, q.z-.05)], (.014, 0, 0), st)

def splitter(c, b, st=CARBON, out=.075, th=.024, part='bumperF', d=-1, k=0, dy=0.0, i1=None, back=.10):
    """Flat lip that follows the nose (d=-1) or tail (d=1) in plan."""
    c.m.part = PI[part]; e = b.nf if i1 is None else i1
    for s in c.both():
        P, O = b.outline(k, 0, e) if d < 0 else b.outline(k, len(b.R)-1-e, len(b.R)-1)
        c.sweep([(p.x, p.y+dy, p.z) for p in P], O, [(-back, -.004), (out, -.004), (out-.006, th), (-back, th+.004)], st)

def exhaust(c, x, y, z, r=.055, L=.42, st=CHROME, seg=10, both=True, rx=0.0, part='shell'):
    m = c.part(part)
    def one():
        m.at(x, y, z, rx=rx, ry=-math.pi/2); s = seg if c.hi else 6; c.lathe([(-L, r*.9), (0, r), (-.02, r*.84)], s, [st, st]); c.disc(-.02, r*.84, s, BLACK); m.pop()
    if both:
        for s in c.both(): one()
    else: one()
    c.meta.setdefault('exhaust', []).extend([[round(x*s, 3), y, round(z+.05, 3)] for s in ((1, -1) if both else (1,))])

def overfender(c, b, i, st=PLASTIC, w=.055, h=.075, bolts=None, t0=-10, t1=190, n=7, lip=.012):
    """Bolt-on flare round arch i (0 front, 1 rear)."""
    z0, yc, ra, F, wf = b.arch[i]; c.m.part = 0; n = n if c.hi else 5
    for s in c.both():
        P, O, U = [], [], []
        for k in range(n+1):
            a = math.radians(lerp(t0, t1, k/n)); y, z = yc+ra*math.sin(a), z0+ra*math.cos(a); u = V((0, math.sin(a), math.cos(a))); q = V((0, y, z))+u*(h*.5); p, _ = b.at_side(q.z, max(q.y, b.bot(q.z)+.03)); x = max(p.x if p else 0, b.W(z)*.96+b.flare(z, y)); P.append((x-.03, y, z)); O.append((1, 0, 0)); U.append(u)
        c.sweep(P, O, [(0, -lip), (w+.03, -lip), (w+.03, h*.30), (w*.55+.03, h*.78), (0, h)] if c.hi else [(0, -lip), (w+.03, 0), (0, h)], st, ups=U, closed=False)
        if bolts and c.hi:
            for k in range(1, n, 2): p = V(P[k])+V((w*.36+.03, 0, 0))+U[k]*h*.86; c.block(p.x-.004, p.y, p.z, .030, .030, .014, bolts, (1, 0, 0), .6, .6)

def plate(c, z, y, d, text=True, part=None, w=.36, h=.10, st=None):
    """Blank show plate with a colour band. No lettering, no real format."""
    if c.lo: return
    m = c.m; m.part = PI[part] if part else m.part; m.box(w, h, .014, st or Style('#f4f7ff', MATTE, .4), y=y, z=z, skip=('-z',)); c.quad([(-w*.4, y+h*.33, z+.009), (w*.4, y+h*.33, z+.009), (w*.4, y+h*.67, z+.009), (-w*.4, y+h*.67, z+.009)], Style('#ff2e9a', MATTE, .4), (0, 0, 1))

def check(m):
    """Proof that nothing is inside out. Fires rays at the car from six sides. A ray that meets the back of a triangle goes on, exactly as on
    screen; it only counts as a hole when the next front it finds is more than 30 cm deeper, or there is none.
    Returns (triangles whose shading normal opposes their face, holes, rays that hit the car, where)."""
    P = np.array(m.P, np.float32).reshape(-1, 3, 3); fn = np.cross(P[:, 1]-P[:, 0], P[:, 2]-P[:, 0]); N = np.array(m.N, np.float32).reshape(-1, 3, 3).mean(1); bad = (np.einsum('ij,ij->i', fn, N) < 0) & (np.linalg.norm(fn, axis=1) > 2e-5)
    tree = BVHTree.FromPolygons([V(p) for p in P.reshape(-1, 3).tolist()], [(i*3, i*3+1, i*3+2) for i in range(len(P))]); lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0); holes = tot = 0; where = {}
    for ax in range(3):
        for sg in (1, -1):
            a, b = [i for i in range(3) if i != ax]; d = [0, 0, 0]; d[ax] = -sg; d = V(d)
            for i in range(40):
                for j in range(40):
                    o = [0, 0, 0]; o[ax] = float(hi[ax]+1 if sg > 0 else lo[ax]-1); o[a] = lerp(float(lo[a]), float(hi[a]), (i+.5)/40); o[b] = lerp(float(lo[b]), float(hi[b]), (j+.5)/40); o = V(o); first = None
                    for _ in range(30):
                        r = tree.ray_cast(o, d)
                        if r[0] is None: break
                        if first is None: first = r; tot += 1
                        if fn[r[2]][ax]*sg > 0: break
                        o = r[0]+d*.0005
                    if first is None: continue
                    if r[0] is None or abs(r[0][ax]-first[0][ax]) > .30: holes += 1; k = (PARTS[m.M[first[2]*3][3]], ('left', 'right') [sg > 0] if ax == 0 else ('below', 'above')[sg > 0] if ax == 1 else ('front', 'rear')[sg > 0]); where.setdefault(k, [0, [round(q, 2) for q in first[0]]])[0] += 1
    return int(bad.sum()), holes, tot, sorted(where.items(), key=lambda t: -t[1][0])[:4]
