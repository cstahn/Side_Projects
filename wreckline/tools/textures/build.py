#!/usr/bin/env python3
"""Builds the surfaces of TOTAL LOSS CLUB: three texture arrays with the same layer numbers.

    /opt/bvenv/bin/python -I tools/textures/scans.py                       once: CC0 scans into the cache
    tools/lock.sh /opt/bvenv/bin/python tools/textures/shops3d.py          once: the insides of the shops (Blender), also plants3d.py and ads3d.py: photographs into the cache
    tools/lock.sh /opt/bvenv/bin/python tools/textures/build.py            everything
    tools/lock.sh /opt/bvenv/bin/python tools/textures/build.py neon rock  only these layers, the rest from the cache
    ... --patch billboards                                                 redraws only these layers inside the existing files (no cache of the others needed; atlas places must not move)

Scans and half-finished layers live in $WLTEX_CACHE (default: the temp folder).

Writes public/assets/tex/layers.bin (masks: tex), public/assets/tex/surface.bin (alb, nrm), src/render/layers.ts (names, sizes, atlas rects) and
tools/textures/layers.json (the same table for Blender scripts). What the channels mean: src/render/layers.ts and src/render/textures.ts.

Both files: 'WLT2', uint32 header length, JSON header {size, names, sets}, then WebP pictures without alpha. A plane is a number (constant) or [offset, length].
Weave 'x' = four grey planes, 'c' = colour + grey, 'y' = brightness, blue and red difference, coverage. Rows run bottom to top, ready for v up.
"""
import hashlib, importlib, io, json, pickle, sys, time
from concurrent.futures import ProcessPoolExecutor
from wltex import *

G = 'ground'; W = 'wall'; WIN = 'window'; P = 'picture'
# index, name, source, use, metres per tile, cells, colour, colour 2, quality of the planes of tex [r, g, b, a], detail (layer, metres per repeat, strength), what the second colour (G), glow (B) and gloss (A) mean
T = [
 ('flat', None, W, (1, 1), None, 0x808080, 0x808080, 0, None, 'Nothing: tone 0.5, no second colour, no glow, no gloss.'),
 ('asphalt', 'ground.asphalt', G, (8, 8), None, 0x3b3c3e, 0x202122, (80, 70, 0, 60), ('asphaltNew', 2, 1), 'Dense modern asphalt. col2: one thin sealed joint, darker than col. A: puddles (above 0.45 starts to pool on the road variant).'),
 ('pavement', 'ground.pavement', G, (4, 4), None, 0x8d8a85, 0x55524e, (80, 60, 0, 50), ('plaster', 1, .5), 'col2: joints and stains, darker. Ground concrete slabs, 10 courses of 5 in half bond: 60 x 30 cm at 3 m per tile.'),
 ('concrete', 'walls.concrete', W, (4, 4), None, 0x96938d, 0x6b655d, (82, 60, 0, 40), ('plaster', 1.5, .6), 'col2: rain stains. Fair-faced concrete, 2 x 1 m panels with tie holes; v up is up.'),
 ('brick', 'walls.brick', W, (2, 2), None, 0x7d4a3a, 0x8a847b, (80, 70, 0, 40), None, 'col2: mortar. 28 courses of 10: true size (20 x 7 cm) at 2 m per tile.'),
 ('office', 'rooms:office', WIN, (12, 14), (4, 4), 0x9a958c, 0x2a2c30, (84, 78, 88, 66), ('plaster', 3, .6), 'col2: window frames. Pale stone and concrete frame, deep windows, 3 x 3.5 m each.'),
 ('ribbon', 'rooms:ribbon', WIN, (12, 14), (2, 4), 0x8e959c, 0x2a2d32, (84, 78, 88, 66), ('metalPanel', 4, .5), 'col2: frames and shadow gaps. Strip windows between metal spandrels, a whole 6 m bay lights at once.'),
 ('curtain', 'rooms:curtain', WIN, (12, 28), (8, 8), 0x55636c, 0x2a2e33, (84, 78, 88, 66), None, 'col: the glass itself. col2: mullions. One pane is 1.5 m x one 3.5 m storey.'),
 ('apartment', 'rooms:apartment', WIN, (14, 12), (4, 4), 0xb0a698, 0x3a3f42, (84, 80, 88, 66), ('plaster', 3, .8), 'col2: balcony rails and window frames. Render, 3.5 x 3 m per flat.'),
 ('deco', 'rooms:deco', WIN, (12, 14), (4, 4), 0xb5a78f, 0x8a6a3a, (84, 80, 88, 66), ('plaster', 3, .6), 'col2: bronze panels, fins and glazing bars. Limestone piers, 3 x 3.5 m per window.'),
 ('warehouse', 'rooms:warehouse', WIN, (12, 8), (4, 1), 0x7d4a3a, 0x33403c, (80, 70, 80, 56), None, 'col2: steel window frames, drainpipes, painted plinth. Brick; one tile is one 8 m wall; do not repeat upwards more than needed.'),
 ('corrugated', 'walls.corrugated', W, (4, 4), None, 0x8f979b, 0x6e4a30, (80, 66, 0, 50), None, 'col2: rust. Trapezoid sheet, 200 mm ribs.'),
 ('container', 'walls.container', W, (6.1, 2.6), None, 0x2f5f78, 0xe8e4da, (82, 84, 0, 50), None, 'col2: livery lettering. One container side per tile. For ends and tops use corrugated.'),
 ('rock', 'walls.rock', W, (8, 8), None, 0x9c5a3f, 0xc39a72, (82, 66, 0, 30), ('rock', 2, .7), 'col2: pale beds. Red sandstone, beds run along u.'),
 ('sand', 'ground.sand', G, (6, 6), None, 0xb09674, 0x77614a, (76, 60, 0, 40), ('sand', 1.5, .7), 'col2: damp patches and cracks, darker.'),
 ('grass', 'ground.grass', G, (6, 6), None, 0x7d6a4e, 0x566636, (76, 64, 0, 30), ('grass', 1.5, .7), 'col: bare earth. col2: the grass.'),
 ('planks', 'walls.planks', W, (4, 4), None, 0x86735c, 0x6d8480, (82, 76, 0, 40), None, 'col2: old peeling paint on about a third of the boards; use a colour close to col for plain wood. 14 cm boards along u.'),
 ('roof', 'ground.roof', G, (6, 6), None, 0x4a4b4c, 0x8a857c, (74, 60, 0, 50), ('asphaltNew', 1.5, .8), 'col2: loose gravel. A: puddles. Mineral felt in 1 m strips.'),
 ('shutter', 'walls.shutter', W, (3, 3), None, 0x8a9096, 0x3a5a78, (82, 84, 0, 50), None, 'col2: a sprayed tag; use a colour close to col for a clean door. One roller door per tile, rails included.'),
 ('shopNoodle', 'rooms:noodle', W, (6, 4), None, 0x5c5a57, 0xb0482c, (86, 84, 90, 70), None, 'col2: fascia, frames, stools, and it tints the inside light. SLURP STATION.'),
 ('shopArcade', 'rooms:arcade', W, (6, 4), None, 0x4a4a50, 0x7a4cc0, (86, 84, 90, 70), None, 'col2: fascia, frames, light tint. TILT CITY ARCADE.'),
 ('shopGarage', 'rooms:garage', W, (6, 4), None, 0x6a6a68, 0xd0902c, (86, 84, 90, 70), None, 'col2: fascia, door, light tint. GRIP HAPPENS TYRES.'),
 ('shopStore', 'rooms:store', W, (6, 4), None, 0x5c6466, 0x2c98a8, (86, 84, 90, 70), None, 'col2: fascia stripes, frames, light tint. NITE OWL.'),
 ('tunnel', 'walls.tunnel', W, (4, 4), None, 0xc4c5c0, 0x3f7a86, (78, 74, 82, 64), None, 'Glazed tile. col2: two stripe bands. B: a glowing chevron strip 2.2 m above the tile foot, pointing toward -u.'),
 ('billboards', 'signs.billboards', P, (1, 1), None, 0xffffff, 0xffffff, (89, 82, 82, 0), None, 'Kind.SCREEN. Eight adverts, 2 : 1.'),
 ('neon', 'signs.neon', P, (1, 1), None, 0xffffff, 0xffffff, (88, 82, 82, 88), None, 'Kind.SCREEN. Tubes with a white-hot core. A below 0.42 is a soft halo for blended use.'),
 ('posters', 'signs.posters', P, (1, 1), None, 0xffffff, 0xffffff, (88, 80, 80, 84), None, 'Kind.CUTOUT when lit by lamps, Kind.SCREEN with low glow when backlit. Road signs, plates, fly posters.'),
 ('hazard', 'walls.hazard', W, (4, 4), None, 0xe0aa22, 0x1c1c1e, (80, 82, 0, 50), None, 'Two strips, see rects. hazard: col = light stripe, col2 = dark stripe. tread: col = steel, col2 = rust.'),
 ('wires', 'cutouts.wires', P, (1, 1), None, 0xffffff, 0xffffff, (72, 60, 60, 84), None, 'Kind.CUTOUT. Fence strips that repeat along u, see rects.'),
 ('foliage', 'plants:foliage', P, (1, 1), None, 0xffffff, 0xffffff, (82, 74, 74, 86), None, 'Kind.CUTOUT. Leaves; put a little sway in aMat.y.'),
 ('boardwalk', 'walls.boardwalk', G, (4, 4), None, 0x9a7f62, 0xc6b48f, (82, 66, 0, 50), None, 'Two strips, see rects. planks: col2 = blown sand, boards run across u. cobbles: col2 = sand and moss in the joints.'),
 ('markings', 'signs.markings', P, (1, 1), None, 0xffffff, 0xffffff, (74, 64, 64, 86), None, 'Kind.CUTOUT, laid just above the road. v runs along the road. Worn white and yellow paint, 64 px per metre.'),
 # ---- new in v0.2
 ('plaster', 'walls.plaster', W, (3, 3), None, 0xc9c0b0, 0x8f867a, (82, 60, 0, 40), None, 'Fine painted render for coloured houses, no joints. col2: faint rain streaks.'),
 ('asphaltNew', 'ground.asphaltNew', G, (2, 2), None, 0x333436, 0x202122, (82, 60, 0, 40), None, 'The same road from close by, 4 mm per pixel: the detail over asphalt, or fresh road on its own.'),
 ('stone', 'walls.stone', W, (4, 4), None, 0xbdb3a2, 0x6d665b, (82, 66, 0, 50), ('plaster', 1.5, .5), 'Honed limestone cladding, slabs of 1.33 x 0.67 m. col2: open joints, dark veins.'),
 ('metalPanel', 'walls.metalPanel', W, (4, 4), None, 0x9fa4a8, 0x2a2c2f, (82, 70, 0, 50), None, 'Aluminium cassettes of 2 x 1 m. col2: shadow gaps.'),
 ('glassWall', 'rooms:glassWall', WIN, (12, 14), (4, 4), 0x5a666c, 0x2a2e33, (84, 78, 88, 66), None, 'col: the glass. col2: fins and slab edges. Storey-high panes of 3 x 3.5 m with a fin between: the newest towers.'),
 ('gravel', 'ground.gravel', G, (3, 3), None, 0x9a948a, 0x6e6250, (84, 60, 0, 40), None, 'Crushed stone, 2 to 5 cm. col2: earth between.'),
 ('bark', 'walls.bark', W, (1.5, 1.5), None, 0x6e6256, 0x5a6040, (82, 60, 0, 40), None, 'Rough bark, v along the trunk.'),
 ('leafAtlas', 'plants:leafAtlas', P, (1, 1), None, 0xffffff, 0xffffff, (84, 76, 76, 86), None, 'Kind.CUTOUT. Real leaves and twigs, see rects.'),
]
NAMES = [t[0] for t in T]
BANDS = {'hazard': dict(hazard=(0, 4, N, 252, (4, 2)), tread=(0, 260, N, 508, (4, 2))), 'boardwalk': dict(planks=(0, 4, N, 252, (4, 2)), cobbles=(0, 260, N, 508, (4, 2)))}
Q_ALB, Q_NRM = (86, 74), (88, 88, 78, 72)              # WebP quality: photo colour, height | normal x, y, roughness, shade

def plain(a): h = np.full((N, N, 4), .5); n = np.zeros((N, N, 4)); n[..., :2] = .5; n[..., 2] = .75; n[..., 3] = 1; return dict(tex=a, alb=h, nrm=n, relief=0.0)
def make(name):
    """draws one layer and keeps it in the cache: tex, alb, nrm (512 x 512 x 4, rows top to bottom) and the atlas places"""
    f = T[NAMES.index(name)][1]; t0 = time.time()
    if f is None: o = pack(np.full((N, N), .5))
    else: mod, fn = f.replace(':', '.').split('.'); o = getattr(importlib.import_module(mod), fn)()
    o, rects = o if isinstance(o, tuple) else (o, None); o = o if isinstance(o, dict) else plain(o)
    np.savez(f'{CACHE}/layer_{name}.npz', **{k: np.asarray(o[k], np.float32) for k in ('tex', 'alb', 'nrm')}, relief=o.get('relief', 0)); json.dump(rects, open(f'{CACHE}/layer_{name}.json', 'w')); return name, time.time() - t0
def load(name): z = np.load(f'{CACHE}/layer_{name}.npz'); return {k: z[k].astype(float) for k in ('tex', 'alb', 'nrm', 'relief')}, json.load(open(f'{CACHE}/layer_{name}.json'))

def webp(px, q):
    im = Image.fromarray(px); b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6); best = b.getvalue()
    if px.ndim == 2 and (px[1:] == px[:-1]).mean() > .80: b = io.BytesIO(); im.save(b, 'WEBP', lossless=True, quality=70, method=4); best = min(best, b.getvalue(), key=len)      # flat artwork may be smaller lossless
    return best
def ycc(a): r, g, b = a[..., 0], a[..., 1], a[..., 2]; y = .299 * r + .587 * g + .114 * b; return np.stack([y, .5 + (b - y) * .564, .5 + (r - y) * .713, a[..., 3]], -1)
def planes(a, w, q):
    """a [512, 512, 4] rows top to bottom -> {'w': weave, 'p': pictures or constants}"""
    a = a[::-1]
    if w == 'y': a = ycc(a)
    cs = [a[..., :3], a[..., 3]] if w == 'c' else [a[..., i] for i in range(4)]; out = []
    for c, qq in zip(cs, q):
        px = (sat(c) * 255 + .5).astype(np.uint8); lo, hi = int(px.min()), int(px.max()); out.append(round(float(px.mean() / 255), 5) if hi - lo < 2 else webp(px, qq or 60))
    return dict(w=w, p=out)
def encode(name):
    """the pictures of one layer, remembered until the drawing or its quality changes"""
    t = T[NAMES.index(name)]; o, _ = load(name); q = t[7] or (0, 0, 0, 0); key = hashlib.md5(b''.join(o[k].astype(np.float32).tobytes() for k in ('tex', 'alb', 'nrm')) + repr((t[2], q, Q_ALB, Q_NRM, 2)).encode()).hexdigest(); memo = f'{CACHE}/enc_{name}.pkl'
    if os.path.exists(memo):
        with open(memo, 'rb') as f: k, out = pickle.load(f)
        if k == key: return name, out
    out = dict(tex=planes(o['tex'], 'y' if t[2] == P else 'x', q), alb=planes(o['alb'], 'c', Q_ALB), nrm=planes(o['nrm'], 'x', Q_NRM))
    with open(memo, 'wb') as f: pickle.dump((key, out), f)
    return name, out
def write(file, sets):
    """sets: name -> list of plane records, one per layer"""
    blob, head = [], {'size': N, 'names': NAMES, 'sets': {}}; at = 0
    for s, L in sets.items():
        head['sets'][s] = []
        for l in L:
            pl = []
            for p in l['p']:
                if isinstance(p, bytes): pl.append([at, len(p)]); blob.append(p); at += len(p)
                else: pl.append(p)
            head['sets'][s].append(dict(w=l['w'], p=pl))
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-(8 + len(h)) % 4); os.makedirs(ROOT + '/public/assets/tex', exist_ok=True)
    with open(f'{ROOT}/public/assets/tex/{file}', 'wb') as f: f.write(b'WLT2' + len(h).to_bytes(4, 'little') + h + b''.join(blob))
    return (at + len(h) + 8) / 1024
def read(file):
    d = open(f'{ROOT}/public/assets/tex/{file}', 'rb').read(); n = int.from_bytes(d[4:8], 'little'); h = json.loads(d[8:8 + n]); b = 8 + n
    return h['names'], {s: [dict(w=l['w'], p=[d[b + p[0]:b + p[0] + p[1]] if isinstance(p, list) else p for p in l['p']]) for l in L] for s, L in h['sets'].items()}

# ------------------------------------------------------------------ tables
def rects_of(name):
    _, r = load(name)
    if name in BANDS: r = {k: dict(x0=q[0], y0=q[1], x1=q[2], y1=q[3], tileU=True, metres=q[4]) for k, q in BANDS[name].items()}
    if not r: return None
    f = lambda v: round(v / N, 6); o = {}
    for k, q in r.items():
        d = dict(u0=f(q['x0']), v0=f(N - q['y1']), u1=f(q['x1']), v1=f(N - q['y0'])); m = q.get('metres'); d['aspect'] = round(m[0] / m[1] if m else (q['x1'] - q['x0']) / (q['y1'] - q['y0']), 3)
        if m: d['metres'] = list(m)
        for e in ('tileU', 'tileV', 'strip', 'tint'):
            if q.get(e): d[e] = True
        o[k] = d
    return o
def tables():
    here = os.path.dirname(os.path.abspath(__file__)); j = {}
    for i, t in enumerate(T):
        d = dict(index=i, use=t[2], tile=list(t[3])); d.update(cells=list(t[4])) if t[4] else None; d.update(col=t[5], col2=t[6]); z = round(float(load(t[0])[0]['relief']), 4); d.update(relief=z) if z else None
        if t[8]: d['detail'] = [NAMES.index(t[8][0]), round(t[3][0] / t[8][1], 3), round(t[3][1] / t[8][1], 3), t[8][2]]
        r = rects_of(t[0]); d.update(rects=r) if r else None; j[t[0]] = d
    json.dump(j, open(here + '/layers.json', 'w'), indent=1); s = [open(here + '/layers.head.ts').read().rstrip(), '', 'export const LAYERS = {']
    js = lambda v: json.dumps(v).replace('"', '') if not isinstance(v, str) else f"'{v}'"
    for i, t in enumerate(T):
        d = j[t[0]]; s.append(f'  /** {t[9]} */'); c = f"cells: {js(d['cells'])}, " if t[4] else ''; line = f"  {t[0]}: {{ index: {i}, use: '{t[2]}', tile: {js(d['tile'])}, {c}col: 0x{t[5]:06x}, col2: 0x{t[6]:06x}"
        if 'relief' in d: line += f", relief: {d['relief']}"
        if 'detail' in d: line += f", detail: {js(d['detail'])}"
        if 'rects' in d:
            s.append(line + ', rects: {'); s += [f"    {k}: {{ " + ', '.join(f'{a}: {"true" if v is True else js(v)}' for a, v in q.items()) + ' },' for k, q in d['rects'].items()]; s.append('  } },')
        else: s.append(line + ' },')
    s += ['} as const satisfies Record<string, LayerDef>;', 'export type LayerName = keyof typeof LAYERS;', '', open(here + '/layers.tail.ts').read().rstrip(), '']; new = '\n'.join(s); p = ROOT + '/src/render/layers.ts'
    if open(p).read() != new: open(p, 'w').write(new)                                                       # unchanged tables keep the fingerprint of the baked island

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]; bad = [a for a in args if a not in NAMES]; assert not bad, bad; patch = '--patch' in sys.argv
    todo = args if patch else [n for n in NAMES if (n in args if args else '--encode' not in sys.argv) or not os.path.exists(f'{CACHE}/layer_{n}.npz')]
    with ProcessPoolExecutor(int(os.environ.get('WL_JOBS', 3))) as ex:
        for n, s in ex.map(make, todo): print(f'{n:12s} {s:5.1f}s', flush=True)
        enc = dict(ex.map(encode, args if patch else NAMES))
    if patch:
        n1, a = read('layers.bin'); n2, b = read('surface.bin'); assert n1 == n2 == NAMES
        for i, n in enumerate(NAMES): enc.setdefault(n, dict(tex=a['tex'][i], alb=b['alb'][i], nrm=b['nrm'][i]))
    k1 = write('layers.bin', dict(tex=[enc[n]['tex'] for n in NAMES])); k2 = write('surface.bin', dict(alb=[enc[n]['alb'] for n in NAMES], nrm=[enc[n]['nrm'] for n in NAMES]))
    if not patch: tables()
    z = lambda l: sum(len(p) for p in l['p'] if isinstance(p, bytes)) // 1024
    print(' '.join(f"{n}:{z(enc[n]['tex'])}+{z(enc[n]['alb'])}+{z(enc[n]['nrm'])}" for n in NAMES)); print(f'layers.bin {k1:.0f} KB, surface.bin {k2:.0f} KB, together {(k1 + k2) / 1024:.2f} MB')
