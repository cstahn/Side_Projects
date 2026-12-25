"""What a turning wheel looks like: one flat ring per wheel, just outside the spokes, 40 triangles each. The game folds it away into the hub while the wheel stands or turns slowly (vertex shader, midnight.ts: kind METAL with glow byte BLUR)
and shows it when spokes and gaps have melted into one shade. join_cars.py puts it into every body, so the car scripts know nothing about it; far versions (_lo) have none.
  python tools/blender/wheel_blur.py public/assets/cars.bin      puts the rings into a pack that has none yet"""
import json, math, struct, sys
import numpy as np
BLUR = 250; SEG = 20; SIZE = dict(pos=8, col=4, mat=4, uv=8, col2=4)

def ringed(e, get):
    """e = entry of the head, get(key, bytes) = its data. Returns (new entry without places, {key: bytes})."""
    v = e['vc']; big = e.get('n16'); lo, ext = np.array(e['lo']), np.array(e['ext']); q = np.frombuffer(get('pos', v*8), '<u2').reshape(-1, 4); P = q[:, :3]/65535*ext+lo; M = np.frombuffer(get('mat', v*4), 'u1').reshape(-1, 4); N = np.frombuffer(get('nrm', v*(8 if big else 4)), '<i2' if big else 'i1').reshape(-1, 4)
    C = np.frombuffer(get('col', v*4), 'u1').reshape(-1, 4); I = np.frombuffer(get('idx', e['ic']*(4 if e['i32'] else 2)), '<u4' if e['i32'] else '<u2').astype(np.int64); piv = e.get('meta', {}).get('piv', {}); one = 32767 if big else 127; nv = v; p_, n_, i_, m_ = [], [], [], []
    if ((M[:, 0] == 4) & (M[:, 2] == BLUR)).any(): return None
    for part, name in ((10, 'wheelFL'), (11, 'wheelFR'), (12, 'wheelRL'), (13, 'wheelRR')):
        s = (M[:, 3] == part) & (M[:, 0] != 8)
        if name not in piv or s.sum() < 12: continue
        o = np.array(piv[name], float); d = P[s]-o; sg = 1 if o[0] > 0 else -1; x = d[:, 0]*sg; r = np.hypot(d[:, 1], d[:, 2]); R = r.max(); r0, r1 = R*.26, R*.955
        out = lambda a, b: x[(r > R*a) & (r < R*b)].max(initial=-9)          # how far the spokes stand out, near the hub, half way and at the rim
        x0, xm, x1 = out(.22, .40), out(.45, .72), out(.80, .97); x0 = max(x0, -9); x1 = max(x1, 2*xm-x0) if xm > -9 else x1; x0, x1 = (min(v_, x.max())+.003 for v_ in (max(x0, x1-.08), x1)); face = np.array([(r1-r0), 0, 0]); lean = -(x1-x0)
        for k in range(SEG+1):
            a = 2*math.pi*k/SEG; ca, sa = math.cos(a), math.sin(a); n = np.array([(r1-r0)*sg, lean*sa, lean*ca]); n /= np.linalg.norm(n)
            for rr, xx in ((r0, x0), (r1, x1)): p_.append(o+[xx*sg, rr*sa, rr*ca]); n_.append(n); m_.append(part)
        for k in range(SEG): a, b, c, d_ = (nv+2*k, nv+2*k+1, nv+2*k+3, nv+2*k+2); i_ += [a, b, c, a, c, d_] if sg < 0 else [a, c, b, a, d_, c]
        nv += 2*(SEG+1)
    if not p_: return None
    p_ = np.array(p_); k = len(p_); q2 = np.concatenate([np.round(np.clip((p_-lo)/ext, 0, 1)*65535), np.zeros((k, 1))], 1).astype('<u2'); n2 = np.concatenate([np.round(np.array(n_)*one), np.zeros((k, 1))], 1).astype(N.dtype); c2 = np.tile(np.array([[92, 94, 98, 200]], 'u1'), (k, 1)); m2 = np.array([[4, 130, BLUR, m] for m in m_], 'u1')
    # the panes stay where they are in the list: only added at the end
    D = dict(pos=np.concatenate([q, q2]).tobytes(), nrm=np.concatenate([N, n2]).tobytes(), col=np.concatenate([C, c2]).tobytes(), mat=np.concatenate([M, m2]).tobytes(), idx=np.concatenate([I, np.array(i_)]).astype('<u4' if e['i32'] else '<u2').tobytes())
    for key in ('uv', 'col2'):
        if key in e: D[key] = get(key, v*SIZE[key])+b'\0'*(k*SIZE[key])
    return dict(e, vc=v+k, ic=e['ic']+len(i_)), D

def patch(path):
    d = open(path, 'rb').read(); assert d[:4] == b'WLP1', path; n = struct.unpack('<I', d[4:8])[0]; H = json.loads(d[8:8+n]); b = 8+n; blobs = []; off = 0; done = 0
    for name, e in H['meshes'].items():
        size = lambda k: e['ic']*(4 if e['i32'] else 2) if k == 'idx' else e['vc']*((8 if e.get('n16') else 4) if k == 'nrm' else SIZE[k]); r = None if name.endswith('_lo') else ringed(e, lambda k, s: d[b+e[k]:b+e[k]+s]); E, D = r or (dict(e), {k: d[b+e[k]:b+e[k]+size(k)] for k in ('pos', 'nrm', 'col', 'mat', 'idx', 'uv', 'col2') if k in e}); done += bool(r)
        for k in ('pos', 'nrm', 'col', 'mat', 'idx', 'uv', 'col2'):
            if k in D: q = D[k]+b'\0'*((-len(D[k])) % 4); blobs.append(q); E[k] = off; off += len(q)
        H['meshes'][name] = E
    js = json.dumps(H, separators=(',', ':')).encode(); js += b' '*((-len(js)) % 4)
    with open(path, 'wb') as f: f.write(b'WLP1'+struct.pack('<I', len(js))+js); [f.write(q) for q in blobs]
    print(f'{path}: wheel rings in {done} bodies, {(off+len(js))/1e6:.1f} MB')
if __name__ == '__main__': patch(sys.argv[1])
