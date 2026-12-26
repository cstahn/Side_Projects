"""Joins the packs of the single vehicles (tools/blender/car_<id>.py) into public/assets/cars.bin, in the order the game lists them. Then run: node tools/car-mids.mjs
  python tools/blender/join_cars.py <folder with <id>.bin> [out.bin] [--old cars_v0.1.bin  take vehicles that are not there yet from this pack]
  python tools/blender/join_cars.py --build <folder>   first runs every car_<id>.py (about 20 s each, three at a time)"""
import sys, os, json, struct, subprocess, concurrent.futures as cf
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../public/assets/cars.bin')
ORDER = 'rivet pico tusk vesper dunerat ballast switchblade lastsupper sedan hatch taxi van boxtruck bus mixer tanker oldflame meter towtruck highchair nightbus premium'.split()
SIZE = dict(pos=8, col=4, mat=4, uv=8, col2=4)
def load(p):
    d = open(p, 'rb').read(); assert d[:4] == b'WLP1', p; n = struct.unpack('<I', d[4:8])[0]; return json.loads(d[8:8+n])['meshes'], d, 8+n
def main():
    a = [x for x in sys.argv[1:] if not x.startswith('--')]; old = sys.argv[sys.argv.index('--old')+1] if '--old' in sys.argv else None
    if old: a.remove(old)
    src, out = a[0], a[1] if len(a) > 1 else OUT
    if '--build' in sys.argv:
        os.makedirs(src, exist_ok=True)
        with cf.ThreadPoolExecutor(3) as ex: list(ex.map(lambda i: subprocess.run([sys.executable, f'{HERE}/car_{i}.py', f'{src}/{i}.bin'], check=True, stdout=subprocess.DEVNULL), ORDER))
    O = load(old) if old else None; head = {}; blobs = []; off = 0; miss = []
    for i in ORDER:
        p = f'{src}/{i}.bin'; M = load(p) if os.path.exists(p) else O
        if M is O: miss.append(i)
        assert M, f'{i}: no pack'
        for n in (i, i+'_lo'):
            e = dict(M[0][n]); d, b = M[1], M[2]; v = e['vc']
            for k in ('pos', 'nrm', 'col', 'mat', 'idx', 'uv', 'col2'):
                if k not in e: continue
                size = e['ic']*(4 if e['i32'] else 2) if k == 'idx' else v*((8 if e.get('n16') else 4) if k == 'nrm' else SIZE[k]); q = d[b+e[k]:b+e[k]+size]; assert len(q) == size, (n, k); q += b'\0'*((-len(q)) % 4); blobs.append(q); e[k] = off; off += len(q)
            head[n] = e
    js = json.dumps({'meshes': head}, separators=(',', ':')).encode(); js += b' '*((-len(js)) % 4)
    with open(out, 'wb') as f: f.write(b'WLP1'+struct.pack('<I', len(js))+js); [f.write(q) for q in blobs]
    import wheel_blur; wheel_blur.patch(out) # the rings that show while a wheel turns fast
    print(f'{out}: {len(head)} meshes, {sum(e["ic"] for e in head.values())//3} triangles, {(off+len(js))/1e6:.1f} MB', ('still from the old pack: '+' '.join(miss)) if miss else '')
if __name__ == '__main__': main()
