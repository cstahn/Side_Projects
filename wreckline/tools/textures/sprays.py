#!/usr/bin/env python3
"""Draws the sprays of leaves that broad trees are made of (map_nature.py) and puts them into layers.bin and surface.bin in the places of branch_broad and branch_oak of the layer leafAtlas.
Everything else in both files stays as it is, byte for byte, and no cache or scan is needed. All own work: every leaf is drawn here.
    /opt/bvenv/bin/python tools/textures/sprays.py [--look out.png]

A spray is a fan: its stem in the middle of the lower edge, the tips along the whole upper edge. So ONE triangle with the point down holds all of it and a card costs half of what a square costs.
1.35 m high, leaves of 8 to 11 cm with gaps between them that go all the way through; the lowest layer lies in the shade of the others. The two pictures: a lime tree in full sun, an evergreen oak."""
import io, math, sys
from synth import *
from build import *
from plants import bulge
from signs import bleed
from PIL import ImageDraw

def dec(rec):
    """one layer as it is in the file: [512, 512, 4], rows top to bottom"""
    pl = [np.full((N, N), float(p)) if not isinstance(p, bytes) else np.asarray(Image.open(io.BytesIO(p)).convert('L'), float) / 255 for p in rec['p']] if rec['w'] != 'c' else [np.asarray(Image.open(io.BytesIO(rec['p'][0])).convert('RGB'), float) / 255 if isinstance(rec['p'][0], bytes) else np.full((N, N, 3), float(rec['p'][0])), np.full((N, N), float(rec['p'][1])) if not isinstance(rec['p'][1], bytes) else np.asarray(Image.open(io.BytesIO(rec['p'][1])).convert('L'), float) / 255]
    a = np.dstack(pl)
    if rec['w'] == 'y': y, b, r = a[..., 0], (a[..., 1] - .5) / .564, (a[..., 2] - .5) / .713; R, B = r + y, b + y; a = np.dstack([R, (y - .299 * R - .114 * B) / .587, B, a[..., 3]])
    return np.clip(a, 0, 1)[::-1]

def spray(px, seed, leaf, slim, n, tone, k=8):
    """[px, px, 4] colour (linear) + coverage. leaf = its length as a share of the height, slim = its width, tone = darkest and brightest green (linear)"""
    r = np.random.default_rng(seed); S = px * k; col = np.zeros((S, S, 3)); cov = np.zeros((S, S)); U = lambda p: (p[0] * S, (1 - p[1]) * S)
    def paint(poly, c, w=None):
        m = Image.new('L', (S, S)); d = ImageDraw.Draw(m); (d.polygon([U(p) for p in poly], fill=255) if w is None else d.line([U(p) for p in poly], fill=255, width=max(1, int(w * S)), joint='curve')); b = m.getbbox()
        if not b: return
        s = (slice(b[1], b[3]), slice(b[0], b[2])); q = np.asarray(m.crop(b), float)[..., None] / 255; col[s] = col[s] * (1 - q) + np.array(c) * q; cov[s] = np.maximum(cov[s], q[..., 0])
    def shade(f, blur):
        """what is there already lies in the shade of what comes now"""
        nonlocal col; col = col * f
    def one(p, a, l, z):
        """a leaf from p in the direction a (0 = up); z 0 = in the shade below, 1 = on top"""
        d = np.array([math.sin(a), math.cos(a)]); s = np.array([d[1], -d[0]]); w = l * slim * r.uniform(.62, 1.0); t = np.linspace(0, 1, 9); out = np.sin(math.pi * t ** .80) ** .85 * (1 - .22 * t); mid = [p + d * l * x + s * l * .05 * math.sin(x * 3) for x in t]; g = r.random() ** 1.3; base = np.array(tone[0]) * (1 - g) + np.array(tone[1]) * g; base = base * (.50 + .55 * z) * r.uniform(.84, 1.16); side = r.choice((-1, 1)); f = r.uniform(.06, .22)
        for e in (-1, 1): paint([*mid, *[m + s * e * w * .5 * o for m, o in list(zip(mid, out))[::-1]]], base * (1 + f * e * side))
        paint(mid[:-1], base * 1.35 + np.array([.012, .014, .002]), l * .035)
    # the wood: a stem and side twigs that open like a fan; every twig has its leaves on both sides and one at the tip
    wood = (.070, .056, .040); root = np.array([.5, 0.]); places = []; at = lambda a, m, b, t: a * (1 - t) ** 2 + 2 * m * t * (1 - t) + b * t * t; inside = lambda e: .02 < e[1] < .985 and abs(e[0] - .5) < e[1] * .5 - .006
    def twig(a, b, w, more):
        m = (a + b) / 2 + r.normal(0, .016, 2); paint([at(a, m, b, t) for t in np.linspace(0, 1, 9)], wood, w); d = math.atan2(b[0] - a[0], b[1] - a[1]); L = np.linalg.norm(b - a); side = r.choice((-1, 1))
        for j, t in enumerate(np.arange(.30 if more else .16, 1.0, leaf * .50 / L)): places.append((at(a, m, b, t), d + side * (1 if j % 2 else -1) * r.uniform(.45, 1.25), leaf * r.uniform(.66, 1.12), r.random()))
        places.append((b, d + r.normal(0, .15), leaf, .9))
        for t in more: c = at(a, m, b, t); e = d + side * r.uniform(.35, .75); side = -side; l = r.uniform(.16, .27) * (1.15 - .4 * t); q = c + np.array([math.sin(e), math.cos(e)]) * l; twig(c, q, w * .62, ()) if inside(q) else None
    for i in r.permutation(n): a = ((i + .5) / n * 2 - 1) * .47 + r.normal(0, .015); h = (r.uniform(.62, .74) if i % 2 else r.uniform(.84, .92)) * (1 - .06 * abs(a)); twig(root + np.array([a * .08, r.uniform(.0, .16)]), np.array([.5 + a * h * 1.0, h]), .0065, (.38, .52, .66, .80))
    def held(p, a, l): e = p + np.array([math.sin(a), math.cos(a)]) * l; return .012 < e[1] < .988 and inside(e)
    places = [p for p in places if held(*p[:3])]; places.sort(key=lambda p: p[3])
    for i, (p, a, l, z) in enumerate(places):
        if i in (len(places) // 3, len(places) * 2 // 3): col = col * .74 # each layer throws its shade on the one below
        one(p, a, l, z)
    q = np.dstack([col * cov[..., None], cov]).reshape(px, k, px, k, 4).mean((1, 3)); return np.dstack([q[..., :3] / np.maximum(q[..., 3:], 1e-3), np.clip(q[..., 3] * 1.12, 0, 1)])

if __name__ == '__main__':
    names, t = read('layers.bin'); names2, s = read('surface.bin'); assert names == names2 == NAMES; i = NAMES.index('leafAtlas'); T = dec(t['tex'][i]); Q = dec(s['nrm'][i])
    J = json.load(open(os.path.dirname(os.path.abspath(__file__)) + '/layers.json'))['leafAtlas']['rects']
    for name, art in {'branch_broad': dict(px=254, seed=5, leaf=.082, slim=.68, n=7, tone=((.062, .125, .016), (.215, .310, .040))), 'branch_oak': dict(px=126, seed=8, leaf=.095, slim=.56, n=6, tone=((.042, .080, .020), (.130, .185, .046)))}.items():
        q = spray(**art); r = J[name]; x0, y1 = round(r['u0'] * N), N - round(r['v0'] * N); y0 = y1 - q.shape[0]; box = (slice(y0, y1), slice(x0, x0 + q.shape[1])); im = np.dstack([sat(srgb(np.clip(q[..., :3], 0, 1))), q[..., 3]]); T[box] = im; Q[box][..., :2] = bulge(im) * .5 + .5; Q[box] = np.dstack([bulge(im) * .5 + .5, np.full(im.shape[:2], .62), np.ones(im.shape[:2])]); print(name, 'covered', round(float((im[..., 3] > .42).mean()), 3), 'colour', [round(float(v), 3) for v in (q[..., :3] * q[..., 3:]).sum((0, 1)) / q[..., 3].sum()])
    if '--look' in sys.argv: c = T[..., 3:]; Image.fromarray((np.clip(T[..., :3] * c + np.array([.45, .60, .85]) * (1 - c), 0, 1) * 255).astype(np.uint8)).resize((1536, 1536), 1).crop((0, 0, 768, 1152)).save(sys.argv[sys.argv.index('--look') + 1])
    if '--dry' not in sys.argv:
        q = T_ = bleed(T, .25); w = T_[..., 3] <= 0; t['tex'][i] = planes(T_, 'y', (90, 76, 76, 88)); s['nrm'][i] = planes(Q, 'x', Q_NRM); a, b = write('layers.bin', t), write('surface.bin', s); print(f'layers.bin {a:.0f} KB, surface.bin {b:.0f} KB')
