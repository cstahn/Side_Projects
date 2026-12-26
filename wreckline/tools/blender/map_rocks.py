"""THE BIG ROCKS that stand in front of the red range: buttes and mesas on their cones of rubble, and what lies round their feet.
  tools/lock.sh /opt/bvenv/bin/python tools/blender/map_rocks.py public/assets/map_rocks.bin
Run it after map_redrock.py: that one writes the whole pack (spires, boulders, arch, cactus, digger), this one puts the carved rr_butte and rr_mesa in the place of the plain ones and adds rr_butte_b (a slim one) and
rr_fins (what is left of a wall), each with a _lo. Where they stand: giants() in redrock-build.ts and COMPANY in redrock-land.ts. Carved with the tools of the canyon walls (map_canyon.py): the wall simply runs in a circle. They are carved at SMALL times their
size (the second number in SET) and then blown up, so that blocks and beds are as coarse as rock that is seen from 200 m and more."""
import sys, os, json, math, struct, tempfile; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
PACK = sys.argv[1]
# the beds of the canyon without the two palest ones: on a coarse mesh a single pale corner became a square white patch
STRATA = [[4.4, 0x96603f, 0xbb8c64], [2.2, 0x7d5039, 0xa27352], [5.2, 0xa6774f, 0xc7a077], [1.5, 0xac8458, 0xccab7e], [5.8, 0x9a6442, 0xbf9068], [2.4, 0x82543c, 0xa67b58], [4.6, 0xab8055, 0xcaa67a], [1.4, 0x885a44, 0xa97c5e]]
def ss(a, b, x): t = np.clip((x-a)/(b-a), 0, 1); return t*t*(3-2*t)
def wave(a, seed, n=4):
    """Noise round a circle, about -1..1, without a seam."""
    r = np.random.RandomState(seed); return sum((r.rand()*2-1)*np.sin((k+1)*a+r.rand()*6.28)/(1+.45*k) for k in range(n+2))/1.25
def rock(name, SMALL, seed, rx, rz, foot, cone, high, steps, top, wild=.16, lean=0.0):
    """A rock as a wall in a circle. rx, rz = half axes of the cliff's foot, cone = (how far the rubble reaches out, how high it lies against the rock), high = height, steps = [(share of the height, how far the ledge goes back)...], top = share of the radius that is left up there."""
    n = 96; a = -np.linspace(0, 2*math.pi*1.03, n); c, s = np.cos(a), np.sin(a); R = 1+wild*wave(a, seed)+wild*.45*wave(a*3, seed+1)
    rows = []; got = 0; hc = cone[1]*(1+.35*wave(a, seed+2)); ex = cone[0]*(1+.25*wave(a, seed+3)); rows.append((R+ex, 0*a+foot)); rows.append((R+ex*.52, foot+(hc-foot)*(.40+.05*wave(a, seed+4)))); rows.append((R+ex*.10, hc*.88)); r, h = R*1.0, hc; rows.append((r, h)); H = high*(1+.05*wave(a, seed+5))
    for k, (share, back) in enumerate(steps):
        got += share; h2 = hc+(H-hc)*got*(1+.05*wave(a, seed+10+k)*(k < len(steps)-1)); b = back*(1+.7*wave(a, seed+20+k)); r2 = r-.035*(1+.6*wave(a, seed+30+k)); rows.append((r2, h+(h2-h)*.5)); rows.append((r2-.02, h2)); r = np.maximum(top*.5, r2-.02-np.maximum(.01, b)); h = h2+.02*high*(1+wave(a, seed+40+k)); rows.append((r, h))
    rows += [(r*.55, h+.012*high), (r*.05, h+.018*high)]
    P = np.stack([np.stack([c*q*rx+lean*y, 0*a+y, s*q*rz], 1) for q, y in rows], 1)*SMALL; mid = P[:, 3]; seg = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(mid, axis=0), axis=1))]); t = np.gradient(mid[:, [0, 2]], axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; N = np.stack([t[:, 1], -t[:, 0]], 1); r3 = lambda x: np.round(x, 3).tolist()
    return dict(id=name, cut=False, cols=[dict(s=round(float(q), 3), n=r3(N[i]), calm=round(float(ss(0, .035, min(q, seg[-1]-q)/seg[-1])), 3), g=round(foot*SMALL-4, 3)) for i, q in enumerate(seg)] , rows=r3(P), ss=r3(seg), solid=r3(P)), seed, SMALL
SET = [
    (rock('rr_butte', 1/1.75, 31, 38, 27, -5, (.72, 19), 73, [(.40, .10), (.42, .06), (.18, .10)], .5), 1500, 520),
    (rock('rr_mesa', 1/1.75, 47, 62, 33, -5, (.55, 21), 61, [(.52, .08), (.34, .08), (.14, .05)], .6), 1700, 600),
    (rock('rr_butte_b', 1/1.2, 63, 19, 15, -4, (.95, 15), 62, [(.40, .05), (.36, .08), (.24, .12)], .4, .12, .02), 800, 300),
    (rock('rr_fins', 1/1.2, 77, 34, 11, -4, (.60, 10), 38, [(.45, .05), (.30, .14), (.25, .08)], .4, .20), 800, 300),
]
tmp = os.path.join(tempfile.gettempdir(), f'wl-rocks{os.getpid()}.json'); json.dump({'strata': STRATA, 'walls': []}, open(tmp, 'w')); keep = sys.argv; sys.argv = ['map_canyon.py', tmp, PACK, os.devnull]
import map_canyon as K; from map_canyon import *; os.unlink(tmp); K.SLOPE, K.SLOPE2 = [np.array(rgb(c), float) for c in ('#a07452', '#7d563f')]
items = []
def add(name, P, F, o, seed, SMALL, sizes):
    tree = BVHTree.FromPolygons(P.tolist(), F.tolist()); fine = (cKDTree(P), None)
    for low, tris in zip(('', '_lo'), sizes):
        p, f = K.thin(P, F, tris); used, inv = np.unique(f, return_inverse=True); it, n = K.dress(name+low, p[used], inv.reshape(-1, 3), o, fine, tree, np.zeros(3), seed, 12 if low else 26); it['P'] = (it["P"]/SMALL).astype(np.float32); items.append(it); lo, hi = it['P'].min(0), it['P'].max(0); print(f'{name+low:16s} {n:5d} triangles  {hi[0]-lo[0]:.0f} x {hi[1]-lo[1]:.0f} x {hi[2]-lo[2]:.0f}  y0 {lo[1]:.1f}')
for (w, seed, SMALL), hi, lo in SET:
    o = K.carve(K.net(w, seed), seed); a, b = o.h.shape; P = o.P.reshape(-1, 3); I = np.arange(a*b).reshape(a, b); q = [I[:-1, :-1].ravel(), I[1:, :-1].ravel(), I[1:, 1:].ravel(), I[:-1, 1:].ravel()]; F = np.concatenate([np.stack([q[0], q[1], q[2]], 1), np.stack([q[0], q[2], q[3]], 1)]); add(w['id'], P, F, o, seed, SMALL, (hi, lo))
def merge(path, new):
    """The new meshes into the pack, in the place of any with the same name; everything else keeps its bytes."""
    d = open(path, 'rb').read(); n = struct.unpack('<I', d[4:8])[0]; head = json.loads(d[8:8+n]); base = 8+n; names = {i['name'] for i in new}; t2 = os.path.join(tempfile.gettempdir(), f'wl-rocks{os.getpid()}.bin'); write_pack(t2, new); e2 = open(t2, 'rb').read(); os.unlink(t2); n2 = struct.unpack('<I', e2[4:8])[0]; h2 = json.loads(e2[8:8+n2]); out, blob, off = {}, [], 0
    for src, b, meshes in ((d, base, {k: e for k, e in head['meshes'].items() if k not in names}), (e2, 8+n2, h2['meshes'])):
        for k, e in meshes.items():
            e = dict(e); size = dict(pos=8, nrm=8 if e.get('n16') else 4, col=4, mat=4, uv=8, col2=4)
            for f in ('pos', 'nrm', 'col', 'mat', 'idx', 'uv', 'col2'):
                if f in e: l = e['ic']*(4 if e['i32'] else 2) if f == 'idx' else e['vc']*size[f]; x = src[b+e[f]:b+e[f]+l]; x += b'\0'*(-len(x) % 4); e[f] = off; blob.append(x); off += len(x)
            out[k] = e
    js = json.dumps({**head, 'meshes': out}, separators=(',', ':')).encode(); js += b' '*(-len(js) % 4); open(path, 'wb').write(b'WLP1'+struct.pack('<I', len(js))+js+b''.join(blob)); print(path, len(out), 'meshes', (off+len(js))//1024, 'KB')
merge(PACK, items)
