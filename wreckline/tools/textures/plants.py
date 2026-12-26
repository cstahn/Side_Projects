"""Cutout atlases of plants, put together from the photographs of plants3d.py. Leaf cards get a normal picture too: every plant bulges, every leaf has an edge."""
from synth import *
from signs import bleed

def sprite(name, w, h):
    """[h, w, 4] sRGB + coverage"""
    p = np.load(f'{CACHE}/plant_{name}.npy').astype(float); a = sat(p[..., 3]); q = np.dstack([p[..., :3], a]); f = lambda z: np.asarray(Image.fromarray(z.astype(np.float32), 'F').resize((w, h), Image.BOX if z.shape[0] >= 2 * h else Image.LANCZOS), float); q = np.stack([f(q[..., i]) for i in range(4)], -1); c = q[..., :3] / np.maximum(q[..., 3:], 1e-3); B = ndi.gaussian_filter(q, (.8, .8, 0)); m = B[..., :3] / np.maximum(B[..., 3:], 1e-3); c = c + (c - m) * .35 * (q[..., 3:] > .5); a = sat(q[..., 3] * (.95 if name.startswith('pine') else 1.25))  # thin leaves are drawn a little fat, or they would be gone; the air between needles has to stay
    d = ndi.distance_transform_edt(a > .42); L = lum(np.clip(c, 0, None)); e, i = (d > 0) & (d < 1.6), (d > 3) & (d < 9); f = min(1, max(.62, (L[i].mean() / L[e].mean()) ** .85)) if i.sum() > 50 else 1; c = c * (1.55 if name.startswith('pine') else 1) * (1 - (1 - f) * ss(3.2, 1.2, d))[..., None]  # the outermost leaves have nothing behind them and came out as a bright outline. Needles shade each other in the photograph and once more in the game: a little light back
    return np.dstack([sat(srgb(np.clip(c, 0, 1))), a])
def bulge(a, k=.55, leaf=.5):
    """normals for a flat card: the whole plant is round, and light and dark of the leaves give the small relief. a [h, w, 4]"""
    m = a[..., 3]; h, w = m.shape; s = max(3.0, min(h, w) / 9); g = ndi.gaussian_filter(m, s, mode='constant'); L = lum(lin(a[..., :3])); L = (L / max(1e-4, (L * m).sum() / max(m.sum(), 1)))  * m; q = g * s * k * 1.6 + ndi.gaussian_filter(np.clip(L, 0, 2), .7) * leaf; sx = (np.roll(q, -1, 1) - np.roll(q, 1, 1)) / 2; sy = (np.roll(q, 1, 0) - np.roll(q, -1, 0)) / 2; sl = np.clip(np.stack([sx, sy], -1), -1, 1); nz = 1 / np.sqrt(1 + (sl ** 2).sum(-1)); return -sl * nz[..., None]
def atlas(places, ro=.62):
    """places: name -> (sprite, x, y, w, h, metres, more). x, y = upper left corner in pixels"""
    T = np.zeros((N, N, 4)); Nn = np.zeros((N, N, 2)); R = {}
    for n, (s, x, y, w, h, m, k) in places.items(): q = sprite(s, w - 2, h - 2); T[y + 1:y + h - 1, x + 1:x + w - 1] = q; Nn[y + 1:y + h - 1, x + 1:x + w - 1] = bulge(q); R[n] = dict(x0=x + 1, y0=y + 1, x1=x + w - 1, y1=y + h - 1, metres=list(m), **k)
    c = T[..., 3]; T = bleed(T, .25); alb = np.full((N, N, 4), .5); alb[..., 3] = .5; nrm = np.dstack([Nn * .5 + .5, np.full((N, N), ro), np.ones((N, N))]); return dict(tex=T, alb=alb, nrm=nrm, relief=0.0), R
def foliage():
    return atlas({'palm_frond_a': ('palm_frond_a', 0, 0, 256, 128, (4, 2), {}), 'palm_frond_b': ('palm_frond_b', 0, 128, 256, 128, (4, 2), {}), 'tree': ('tree', 256, 0, 256, 256, (5, 5), {}), 'bush': ('bush', 0, 256, 256, 128, (2.6, 1.3), {}), 'pine': ('pine', 256, 256, 128, 256, (5.9, 11.8), {}), 'agave': ('agave', 384, 256, 128, 128, (1.6, 1.6), {}),
                  'grass_tuft': ('grass_tuft', 0, 384, 128, 128, (1, 1), {}), 'ivy': ('ivy', 128, 384, 128, 128, (2, 2), {}), 'scrub': ('scrub', 384, 384, 128, 128, (1.6, 1.6), {})})
def leafAtlas():
    return atlas({'branch_broad': ('branch_broad', 0, 0, 256, 256, (1.4, 1.4), {}), 'pine_bough': ('pine_bough', 256, 256, 256, 128, (2.4, 1.2), {}), 'pine_bough_b': ('pine_bough_b', 256, 0, 256, 128, (2.4, 1.2), {}), 'pine_bough_c': ('pine_bough_c', 256, 128, 256, 128, (2.4, 1.2), {}), 'branch_flower': ('branch_flower', 0, 256, 128, 128, (1, 1), {}), 'branch_oak': ('branch_oak', 128, 256, 128, 128, (1, 1), {}),
                  'fern': ('fern', 0, 384, 128, 128, (1, 1), {}), 'leaf_ivy': ('leaf_ivy', 128, 384, 128, 128, (.25, .25), {}), 'blades': ('blades', 256, 384, 128, 128, (1, 1), {}), 'twig_dry': ('twig_dry', 384, 384, 128, 128, (1.25, 1.25), {})})
