"""Puts the meshes of one pack into another, replacing those of the same name: for a change to one model without building all of them again.
  python3 tools/blender/packs.py into.bin from.bin"""
import sys, json, struct
KEYS = {'pos': 8, 'nrm': 4, 'col': 4, 'mat': 4, 'uv': 8, 'col2': 4}
def read(path):
    d = open(path, 'rb').read(); n = struct.unpack('<I', d[4:8])[0]; h = json.loads(d[8:8+n]); b = 8+n; o = {}
    for name, e in h['meshes'].items(): o[name] = (e, {k: d[b+e[k]:b+e[k]+(e['ic']*(4 if e['i32'] else 2) if k == 'idx' else e['vc']*(8 if k == 'nrm' and e.get('n16') else KEYS[k]))] for k in (*KEYS, 'idx') if k in e})
    return h, o
def write(path, h, o):
    blobs, off, m = [], 0, {}
    for name, (e, parts) in o.items():
        e = dict(e)
        for k in ('pos', 'nrm', 'col', 'mat', 'idx', 'uv', 'col2'):
            if k in parts: p = parts[k]+b'\0'*(-len(parts[k]) % 4); e[k] = off; off += len(p); blobs.append(p)
        m[name] = e
    js = json.dumps({**h, 'meshes': m}, separators=(',', ':')).encode(); js += b' '*(-len(js) % 4)
    with open(path, 'wb') as f: f.write(b'WLP1'+struct.pack('<I', len(js))+js); [f.write(p) for p in blobs]
if __name__ == '__main__':
    (h, a), (_, b) = read(sys.argv[1]), read(sys.argv[2]); a.update(b); write(sys.argv[1], h, a); print(f'{sys.argv[1]}: {", ".join(b)} put in, {len(a)} meshes')
