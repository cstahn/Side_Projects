"""Takes the clouds out of a photographed sky (Poly Haven 'pure sky' HDRI): how much they cover (alpha) and how bright they are (light),
so that the game can hang the same real clouds into its own sky at any hour. The cloudless sky behind them is estimated from the photo itself.

  unwrap(name)  -> photo with the sun at the left edge (u = 0), rows by row_height(): twice as fine at the horizon as overhead
  split(photo)  -> alpha, light, sky"""
import os, sys, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scipy.ndimage import map_coordinates, gaussian_filter, uniform_filter, minimum_filter
from hdr import read_hdr, LUM

SRC = os.environ.get('SKY_HDR', '/tmp/claude-0/s/826104784036/scratchpad/v2/sky/hdr'); BEND = .7


def row_height(H):
    """Height above the horizon in degrees for each row, first row = overhead. The shader does the same: v = s*(1.7-.7*s), s = height/90."""
    v = 1 - (np.arange(H) + .5) / H; k = 1 + BEND; return 90 * (k - np.sqrt(k * k - 4 * BEND * v)) / (2 * BEND)


def blur(a, sy, sx): return gaussian_filter(a, (sy, sx) + (0,) * (a.ndim - 2), mode=('nearest', 'wrap') + (('nearest',) if a.ndim > 2 else ()))


def unwrap(name, W=4096, H=640, res='4k', sun=None):
    a = read_hdr(f'{SRC}/{name}_{res}.hdr'); n = a.shape[0] // 2; a = a[:n + 4]; l = blur(a[..., :3] @ LUM, 2, 2); iy, ix = np.unravel_index(np.argmax(l[:n]), l[:n].shape)
    if sun is not None: ix = int((sun[0] / 360) * a.shape[1]); iy = int((1 - sun[1] / 90) * n)
    el = row_height(H); ry = (1 - el / 90) * n - .5; rx = (np.arange(W) + .5) / W * a.shape[1] - .5 + ix; X = np.broadcast_to(rx, (H, W)) % a.shape[1]; Y = np.broadcast_to(ry[:, None], (H, W))
    b = np.concatenate([a, a[:, :8]], 1); src = b if a.shape[1] <= W * 1.3 else gaussian_filter(b, (.5, .5, 0)); return np.stack([map_coordinates(src[..., c], [Y, X], order=1, mode='nearest') for c in range(3)], -1), 90 - iy / n * 90


def angle(H, W, sun_el):
    el = np.radians(row_height(H))[:, None]; az = (np.arange(W) + .5) / W * 2 * np.pi; s = np.radians(sun_el); return np.arccos(np.clip(np.sin(el) * np.sin(s) + np.cos(el) * np.cos(s) * np.cos(az), -1, 1)), el, az


def clear_sky(img, sun_el, warm=0.):
    """The sky without clouds: a smooth surface through the bluest pixels. warm: height in degrees below which the sky itself is yellow (low sun): there the middle pixels count, not the bluest."""
    H, W, _ = img.shape; h, w = 80, 256; I = img.reshape(h, H // h, w, W // w, 3); q = np.log2(np.maximum(I[..., 0], 1e-6) / np.maximum(I[..., 2], 1e-6)).transpose(0, 2, 1, 3).reshape(h, w, -1); pix = I.transpose(0, 2, 1, 3, 4).reshape(h, w, -1, 3)
    n = q.shape[2]; k = max(1, int(n * .12)); idx = np.argsort(q, axis=2); pick = lambda i0: np.take_along_axis(pix, idx[..., i0:i0 + k, None], 2).mean(2); m = np.clip(1.5 - row_height(h) / max(warm, 1e-3), 0, 1)[:, None, None] if warm else 0; low = pick(0) * (1 - m) + pick(int(n * .5)) * m; rb = np.log2(low[..., 0] / np.maximum(low[..., 2], 1e-6))
    th, el, az = angle(h, w, sun_el); e = np.sin(np.broadcast_to(el, (h, w))); c, c2, s1 = np.cos(az) * np.ones((h, 1)), np.cos(2 * az) * np.ones((h, 1)), np.sin(az) * np.ones((h, 1)); g = lambda r: np.log2(1 + (r / np.maximum(th, .12)) ** 1.5)
    ex = np.exp(-e / .06); ex2 = np.exp(-e / .2); F = np.stack([np.ones_like(e), e, e * e, ex, ex2, c, c * e, c * ex2, c2, c2 * e, s1 * .5, s1 * e * .5, g(.15), g(.5), g(1.2)], -1).reshape(-1, 15); Y = np.log2(np.maximum(low, 1e-6)).reshape(-1, 3); far = (th.reshape(-1) > .12) * 1.; wgt = far + 1e-4; r = rb.reshape(-1); tol = (4 * np.broadcast_to(m, (h, w, 1)).reshape(-1) if warm else 0) + 1
    for it in range(14):
        A = F * wgt[:, None]; co = np.linalg.solve(A.T @ A + 1e-3 * len(F) * np.diag([0, 1, 1, .2, .2, .2, .5, .5, .5, .5, .5, .5, .2, .2, .2]) * .02, A.T @ (Y * wgt[:, None])); fit = F @ co; d = r - (fit[:, 0] - fit[:, 2]); dl = (Y - fit) @ LUM
        wgt = np.where(d > 0, np.exp(-(d / (tol * max(.04, .5 * .8 ** it))) ** 2), 1) * far * np.exp(-(np.maximum(0, np.abs(dl) - .1) / max(.15, 1. * .8 ** it)) ** 2) + 1e-4
    out = np.exp2(fit).reshape(h, w, 3); ys = (np.arange(H) + .5) * h / H - .5; xs = (np.arange(W) + .5) * w / W - .5; pad = np.concatenate([out[:, -4:], out, out[:, :4]], 1)
    return np.stack([map_coordinates(pad[..., c], np.meshgrid(ys, xs + 4, indexing='ij'), order=1, mode='nearest') for c in range(3)], -1), wgt.reshape(h, w)


def cloud_white(img, sky, sun_el):
    """Colour of the brightest clouds away from the sun, brightness 1."""
    th, _, _ = angle(img.shape[0], img.shape[1], sun_el); r = (img @ LUM) / (sky @ LUM); ok = (th > .45) & (row_height(img.shape[0])[:, None] > 3); c = img[ok & (r > np.percentile(r[ok], 97))]; c = c / (c @ LUM)[:, None]; return np.median(c, 0)


def split(img, sky, c0, lo, hi, mu=.02, cut=.04, steps=40):
    """Every pixel = (1 - alpha) * sky + alpha * cloud, cloud = brightness between lo and hi times one colour. Tries a range of brightnesses and keeps the one that explains the pixel best, the most solid cloud if several do."""
    n = np.maximum(sky @ LUM, 1e-6)[..., None]; I = (img / n).astype(np.float32); S = (sky / n).astype(np.float32); D = I - S; best = np.full(I.shape[:2], 1e9, np.float32); A = np.zeros_like(best); P = np.zeros_like(best)
    lo, hi = np.broadcast_to(lo, best.shape), np.broadcast_to(hi, best.shape)
    for q in np.linspace(0, 1, steps):
        C = (lo * (hi / lo) ** q).astype(np.float32); V = C[..., None] * c0.astype(np.float32) - S; a = np.clip((D * V).sum(-1) / np.maximum((V * V).sum(-1), 1e-4), 0, 1); e = ((D - a[..., None] * V) ** 2).sum(-1) / (1 + (I @ LUM) ** 2) + mu * (1 - a) * np.minimum(1, a * 8) * .02
        k = e < best; best = np.where(k, e, best); A = np.where(k, a, A); P = np.where(k, a * C, P)
    A2 = np.clip((A - cut) / (1 - 2 * cut), 0, 1); return A2, P * n[..., 0], np.sqrt(best)


def fill(p, a, eps=.02):
    """Brightness of the cloud alone; between the clouds the brightness of the nearest ones, so edges stay clean."""
    num, den = p.copy(), a.copy(); out = np.where(a > eps, p / np.maximum(a, eps), 0); w = np.clip(a / .35, 0, 1); acc = out * w; W = w.copy()
    for s in (2, 5, 12, 30, 80): bn, bd = blur(p * a, s, s), blur(a * a, s, s); v = bn / np.maximum(bd, 1e-5); k = np.clip(bd / .02, 0, 1) * (1 - W); acc += v * k; W += k
    return acc / np.maximum(W, 1e-4)


def near_sun(th):
    """Clouds next to the sun are brighter, because they pass its light on. Taken out here, put back in by the shader for the place where the game's sun stands."""
    return 1 + 2.5 * np.exp(-(th / .35) ** 1.2)


def cut_out(name, lo, hi, W=4096, H=640, res='4k', warm=0., sun=None, faint=0.):
    """lo, hi: darkest belly and brightest edge of its clouds, in units of the photo. faint: contrast below which a cloud does not count (skies with a bright, uneven horizon).
    -> alpha, light, and for looking at: photo, sky, white, height of the sun"""
    img, se = unwrap(name, W, H, res, sun); sky, _ = clear_sky(img, se, warm); c0 = cloud_white(img, sky, se); n = sky @ LUM; th, _, _ = angle(H, W, se); near = near_sun(th)
    a, p, _ = split(img, sky, c0, np.minimum(lo / n, .9), np.maximum(hi * near / n, 1.1))
    if faint: # what looks like the sky behind it is no cloud
        x = np.log2((img @ LUM) / n); con = np.abs(x) + .8 * np.abs(np.log2(img[..., 0] / img[..., 2]) - np.log2(sky[..., 0] / sky[..., 2])); low = np.clip(1 - row_height(H) / 7, 0, 1)[:, None]; k = np.clip((blur(con, 1, 1) - faint * (.5 + 2 * low)) / (faint * 2), 0, 1); k = k * np.where(x > 0, 1 - np.clip(low * 1.6 - .1, 0, 1), 1); a, p = a * k, p * k
        # low over the horizon the sky of an evening has the colour of its clouds: there only the brightness counts. Darker = cloud in its own shade, brighter = lit edge
        i = blur((img @ LUM) / n, .6, .6); dark, lit = .30, 1.9; b = np.where(i < 1, np.clip((1 - i - .03) / (1 - dark), 0, 1), np.clip((i - 1.08) / (lit - 1), 0, 1)); q = b * np.where(i < 1, dark, np.maximum(lit, i)) * n; g = np.clip((13 - row_height(H)) / 6, 0, 1)[:, None]; g = g * g * (3 - 2 * g); sm = np.clip((row_height(H) - .6) / 2.5, 0, 1)[:, None]; a, p = a * (1 - g) + b * g * sm, p * (1 - g) + q * g * sm; so = lambda v: v * (1 - g) + blur(v, 1.3, 1.5) * g; a, p = so(a), so(p)
    return a, fill(p, a), img, sky, c0, se
