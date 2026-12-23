#!/usr/bin/env python3
"""Builds the shared texture array of WRECKLINE.

    /opt/bvenv/bin/python -I tools/textures/fetch.py                      once: CC0 source photos into the cache
    tools/lock.sh /opt/bvenv/bin/python tools/textures/build.py            everything
    tools/lock.sh /opt/bvenv/bin/python tools/textures/build.py neon rock  only these layers, the rest from the cache
    ... --sheet                                                            also contact sheets into the cache folder
    ... --patch billboards                                                 redraws only these layers inside the existing layers.bin (no cache of the others needed; atlas places must not move)

Photos and half-finished layers live in $WLTEX_CACHE (default: the temp folder).

Writes public/assets/tex/layers.bin (all layers), src/render/layers.ts (names, sizes, atlas rects), tools/textures/layers.json (the same table for Blender scripts).

layers.bin: 'WLT1', uint32 header length, JSON header, then WebP images. Each layer has four greyscale planes stored apart, so alpha is never premultiplied and
colours never lose resolution. A plane is either a number (constant) or [offset, length]. Pictures are stored as Y, Cb, Cr, A. Rows run bottom to top, ready for v up.
"""
import hashlib, io, json, pickle, sys, time
from concurrent.futures import ProcessPoolExecutor
from wltex import *
import surfaces, facades, shops, signs, cutouts

G = 'ground'; W = 'wall'; WIN = 'window'; P = 'picture'
# index, name, source, use, metres per tile, cells, colour, colour 2, quality of planes [r, g, b, a], what the second colour (G), glow (B) and gloss (A) mean
T = [
 ('flat', None, W, (1, 1), None, 0x808080, 0x808080, 0, 'Nothing: tone 0.5, no second colour, no glow, no gloss.'),
 ('asphalt', surfaces.asphalt, G, (8, 8), None, 0x2b2d3a, 0x15161f, (74, 74, 0, 64), 'col2: tar snakes and patches, keep it darker than col. A: puddles (above 0.45 starts to pool on the road variant).'),
 ('pavement', surfaces.pavement, G, (4, 4), None, 0x5a5a68, 0x3a3440, (72, 50, 0, 40), 'col2: joints and stains, darker. 1 m slabs.'),
 ('concrete', surfaces.concrete, W, (4, 4), None, 0x77757c, 0x4a3a34, (74, 50, 0, 30), 'col2: water stains. 2 m panels with tie holes; v up is up.'),
 ('brick', surfaces.brick, W, (2, 2), None, 0x8a4030, 0x6a6068, (72, 62, 0, 30), 'col2: mortar. Oversized bricks, 8 x 24 per tile; fine at 2 to 3 m per tile.'),
 ('office', facades.office, WIN, (12, 14), (4, 4), 0x6a6470, 0x23232e, (84, 76, 88, 66), 'col2: window frames. 1970s concrete, 3 x 3.5 m per window.'),
 ('ribbon', facades.ribbon, WIN, (12, 14), (2, 4), 0x55607a, 0x23232e, (84, 76, 88, 66), 'col2: frames and trim lines. Strip windows, a whole 6 m bay lights at once.'),
 ('curtain', facades.curtain, WIN, (12, 28), (8, 8), 0x2c4a6a, 0x20242e, (84, 76, 88, 66), 'col: the glass itself. col2: mullions. One pane is 1.5 m x one 3.5 m storey.'),
 ('apartment', facades.apartment, WIN, (14, 12), (4, 4), 0x8a6a60, 0x2a6a70, (84, 80, 88, 66), 'col2: balcony rails and window frames. 3.5 x 3 m per flat.'),
 ('deco', facades.deco, WIN, (12, 14), (4, 4), 0x9a8a78, 0xc89a3c, (84, 80, 88, 66), 'col2: fins, sunbursts, glazing bars (gold, mint, pink). 3 x 3.5 m per window.'),
 ('warehouse', facades.warehouse, WIN, (12, 8), (4, 1), 0x7a3e30, 0x2c5a50, (68, 66, 80, 50), 'col2: steel window frames, drainpipes, painted plinth. One tile is one 8 m wall; do not repeat upwards more than needed.'),
 ('corrugated', surfaces.corrugated, W, (4, 4), None, 0x7d8c96, 0x8a4a22, (74, 62, 0, 40), 'col2: rust.'),
 ('container', facades.container, W, (6.1, 2.6), None, 0x2a6a8a, 0xf0ead8, (76, 82, 0, 44), 'col2: livery lettering. One container side per tile. For ends and tops use corrugated.'),
 ('rock', surfaces.rock, W, (8, 8), None, 0x9a4a34, 0xc07850, (76, 62, 0, 30), 'col2: pale strata. Beds run along u.'),
 ('sand', surfaces.sand, G, (6, 6), None, 0xa07850, 0x5a3a30, (60, 48, 0, 30), 'col2: damp patches and cracks, darker.'),
 ('grass', surfaces.grass, G, (6, 6), None, 0x7a5a3c, 0x5c7038, (58, 56, 0, 24), 'col: bare dirt. col2: the grass.'),
 ('planks', surfaces.planks, W, (4, 4), None, 0x7a5638, 0x3f8f8a, (76, 74, 0, 30), 'col2: old peeling paint on about a third of the boards; use a colour close to col for plain wood. Boards run along u.'),
 ('roof', surfaces.roof, G, (6, 6), None, 0x34343e, 0x6a6460, (60, 56, 0, 44), 'col2: loose gravel. A: puddles.'),
 ('shutter', facades.shutter, W, (3, 3), None, 0x6a7480, 0xff2e9a, (80, 84, 0, 36), 'col2: the sprayed NITRO tag. One roller shutter per tile, rails included.'),
 ('shopNoodle', shops.noodle, W, (6, 4), None, 0x4a3a44, 0xff4a30, (86, 84, 90, 66), 'col2: fascia, frames, stools, and it tints the inside light. SLURP STATION.'),
 ('shopArcade', shops.arcade, W, (6, 4), None, 0x3a3450, 0xff2e9a, (86, 84, 90, 66), 'col2: fascia, frames, light tint. TILT CITY ARCADE.'),
 ('shopGarage', shops.garage, W, (6, 4), None, 0x5a5a60, 0xffb020, (86, 84, 90, 66), 'col2: fascia, door, light tint. GRIP HAPPENS TYRES.'),
 ('shopStore', shops.store, W, (6, 4), None, 0x4a5a5a, 0x29e0ff, (86, 84, 90, 66), 'col2: fascia stripes, frames, light tint. NITE OWL.'),
 ('tunnel', surfaces.tunnel, W, (4, 4), None, 0xb0b4b0, 0x29a0b0, (70, 70, 78, 56), 'col2: two stripe bands. B: a glowing chevron strip 2.2 m above the tile foot, pointing toward -u.'),
 ('billboards', signs.billboards, P, (1, 1), None, 0xffffff, 0xffffff, (89, 82, 82, 0), 'Kind.SCREEN. Eight adverts, 2 : 1.'),
 ('neon', signs.neon, P, (1, 1), None, 0xffffff, 0xffffff, (88, 82, 82, 88), 'Kind.SCREEN. Tubes with a white-hot core. A below 0.42 is a soft halo for blended use.'),
 ('posters', signs.posters, P, (1, 1), None, 0xffffff, 0xffffff, (88, 80, 80, 84), 'Kind.CUTOUT when lit by lamps, Kind.SCREEN with low glow when backlit. Road signs, plates, fly posters.'),
 ('hazard', surfaces.hazard_tread, W, (4, 4), None, 0xf2b21c, 0x15151c, (76, 80, 0, 40), 'Two strips, see rects. hazard: col = light stripe, col2 = dark stripe. tread: col = steel, col2 = rust.'),
 ('wires', cutouts.wires, P, (1, 1), None, 0xffffff, 0xffffff, (66, 60, 60, 84), 'Kind.CUTOUT. Fence strips that repeat along u, see rects.'),
 ('foliage', cutouts.foliage, P, (1, 1), None, 0xffffff, 0xffffff, (80, 72, 72, 86), 'Kind.CUTOUT. Leaves; put a little sway in aMat.y.'),
 ('boardwalk', surfaces.boardwalk_cobbles, G, (4, 4), None, 0x8a6a4c, 0xc0a070, (74, 60, 0, 44), 'Two strips, see rects. planks: col2 = blown sand, boards run across u. cobbles: col2 = moss and odd stones.'),
 ('markings', signs.markings, P, (1, 1), None, 0xffffff, 0xffffff, (70, 64, 64, 86), 'Kind.CUTOUT, laid just above the road. v runs along the road. Worn white and yellow paint, 64 px per metre.'),
]
BANDS = {'hazard': dict(hazard=(0, 4, N, 252, (4, 2)), tread=(0, 260, N, 508, (4, 2))), 'boardwalk': dict(planks=(0, 4, N, 252, (4, 2)), cobbles=(0, 260, N, 508, (4, 2)))}

def make(name):
    f = next(t[1] for t in T if t[0] == name); t0 = time.time(); o = f() if f else pack(np.full((N, N), .5)); a, rects = o if isinstance(o, tuple) else (o, None)
    np.save(f'{CACHE}/layer_{name}.npy', a.astype(np.float32)); json.dump(rects, open(f'{CACHE}/layer_{name}.json', 'w')); return name, time.time() - t0
def load(name): return np.load(f'{CACHE}/layer_{name}.npy').astype(float), json.load(open(f'{CACHE}/layer_{name}.json'))

def webp(plane, q):
    px = (sat(plane) * 255 + .5).astype(np.uint8); im = Image.fromarray(px); b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=4); best = b.getvalue()
    if (px[1:] == px[:-1]).mean() > .80: b = io.BytesIO(); im.save(b, 'WEBP', lossless=True, quality=60, method=3); best = min(best, b.getvalue(), key=len)      # flat artwork may be smaller lossless
    return best
def ycc(a): r, g, b = a[..., 0], a[..., 1], a[..., 2]; y = .299 * r + .587 * g + .114 * b; return np.stack([y, .5 + (b - y) * .564, .5 + (r - y) * .713, a[..., 3]], -1)
def encode(name):
    """WebP planes of one layer, remembered until the drawing or its quality changes"""
    t = next(t for t in T if t[0] == name); a, _ = load(name); key = hashlib.md5(a.astype(np.float32).tobytes() + repr((t[2], t[7])).encode()).hexdigest(); memo = f'{CACHE}/enc_{name}.pkl'
    if os.path.exists(memo):
        with open(memo, 'rb') as f: k, out = pickle.load(f)
        if k == key: return name, out
    a = np.round(sat(a) * 255) / 255; out = []
    if t[2] == P:
        a = ycc(a)
    a = a[::-1]
    for i in range(4):
        p = a[..., i]; lo, hi = float(p.min()), float(p.max())
        out.append(round(lo, 4) if hi - lo < 1.5 / 255 else webp(p, t[7][i] or 60))
    with open(memo, 'wb') as f: pickle.dump((key, out), f)
    return name, out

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
    j = {}
    for i, t in enumerate(T):
        d = dict(index=i, use=t[2], tile=list(t[3])); d.update(cells=list(t[4])) if t[4] else None; d.update(col=t[5], col2=t[6]); r = rects_of(t[0]); d.update(rects=r) if r else None; j[t[0]] = d
    json.dump(j, open(os.path.dirname(os.path.abspath(__file__)) + '/layers.json', 'w'), indent=1); s = [open(os.path.dirname(os.path.abspath(__file__)) + '/layers.head.ts').read().rstrip(), '', 'export const LAYERS = {']
    js = lambda v: json.dumps(v).replace('"', '') if not isinstance(v, str) else f"'{v}'"
    for i, t in enumerate(T):
        d = j[t[0]]; s.append(f'  /** {t[8]} */'); c = f"cells: {js(d['cells'])}, " if t[4] else ''; line = f"  {t[0]}: {{ index: {i}, use: '{t[2]}', tile: {js(d['tile'])}, {c}col: 0x{t[5]:06x}, col2: 0x{t[6]:06x}"
        if 'rects' in d:
            s.append(line + ', rects: {'); s += [f"    {k}: {{ " + ', '.join(f'{a}: {"true" if v is True else js(v)}' for a, v in q.items()) + ' },' for k, q in d['rects'].items()]; s.append('  } },')
        else: s.append(line + ' },')
    s += ['} as const satisfies Record<string, LayerDef>;', 'export type LayerName = keyof typeof LAYERS;', '', open(os.path.dirname(os.path.abspath(__file__)) + '/layers.tail.ts').read().rstrip(), '']; open(ROOT + '/src/render/layers.ts', 'w').write('\n'.join(s))

def sheets():
    from preview import lit, sheet, channels
    names = [t[0] for t in T]; k = 0
    for i in range(0, 32, 4):
        rows = []
        for t in T[i:i + 4]:
            a, _ = load(t[0]); 
            if t[2] == P: al = a[..., 3:]; pic = sat(np.where(al > .42, a[..., :3], .06)); rows.append([(pic, f'{names.index(t[0])} {t[0]}'), (channels(a), 'R|G / B|A')])
            else: rows.append([(lit(a, t[5], t[6], t[2], t[4], glow=.45), f'{names.index(t[0])} {t[0]}'), (channels(a), 'R|G / B|A')])
        sheet([rows[0] + rows[1], rows[2] + rows[3]], f'{CACHE}/contact_{i // 4}.png')

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]; todo = [t[0] for t in T if (t[0] in args if args else True) or not os.path.exists(f'{CACHE}/layer_{t[0]}.npy')]
    if '--patch' in sys.argv: todo = args
    bad = [a for a in args if a not in [t[0] for t in T]]; assert not bad, bad
    if '--encode' in sys.argv and not args: todo = []
    with ProcessPoolExecutor(3) as ex:
        for n, s in ex.map(make, todo): print(f'{n:12s} {s:5.1f}s', flush=True)
        enc = dict(ex.map(encode, args if '--patch' in sys.argv else [t[0] for t in T]))
    if '--patch' in sys.argv:
        old = open(ROOT + '/public/assets/tex/layers.bin', 'rb').read(); hl = int.from_bytes(old[4:8], 'little'); oh = json.loads(old[8:8 + hl]); base = 8 + hl
        for l in oh['layers']: enc.setdefault(l['n'], [old[base + p[0]:base + p[0] + p[1]] if isinstance(p, list) else p for p in l['p']])
    head, blob = {'size': N, 'layers': []}, b''
    for t in T:
        pl = []
        for p in enc[t[0]]:
            if isinstance(p, bytes): pl.append([len(blob), len(p)]); blob += p
            else: pl.append(p)
        head['layers'].append({'n': t[0], 'c': 1 if t[2] == P else 0, 'p': pl})
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-(8 + len(h)) % 4); os.makedirs(ROOT + '/public/assets/tex', exist_ok=True)
    with open(ROOT + '/public/assets/tex/layers.bin', 'wb') as f: f.write(b'WLT1' + len(h).to_bytes(4, 'little') + h + blob)
    if '--patch' not in sys.argv: tables()
    print(' '.join(f"{t[0]}:{sum(len(p) for p in enc[t[0]] if isinstance(p, bytes)) // 1024}" for t in T)); print('total KB', (len(blob) + len(h) + 8) // 1024)
    if '--sheet' in sys.argv: sheets()
