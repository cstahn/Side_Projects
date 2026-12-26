"""Radiance .hdr reader (run-length coded RGBE) and the small picture tools shared by the scripts in this folder. numpy only."""
import numpy as np


def read_hdr(path):
    """Linear RGB, float32, [row, column, 3], first row = top of the sky (zenith)."""
    b = open(path, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); dims = b[i:j].split(); assert dims[0] == b'-Y' and dims[2] == b'+X', dims
    h, w = int(dims[1]), int(dims[3]); a = np.frombuffer(b, np.uint8, offset=j + 1); out = np.empty((h, w, 4), np.uint8); p = 0
    for y in range(h):
        if a[p] == 2 and a[p + 1] == 2 and (int(a[p + 2]) << 8 | int(a[p + 3])) == w:
            p += 4
            for c in range(4):
                x = 0
                while x < w:
                    n = int(a[p])
                    if n > 128: n -= 128; out[y, x:x + n, c] = a[p + 1]; p += 2
                    else: out[y, x:x + n, c] = a[p + 1:p + 1 + n]; p += 1 + n
                    x += n
        else: out[y] = a[p:p + w * 4].reshape(w, 4); p += w * 4
    e = np.ldexp(np.float32(1), out[..., 3].astype(np.int32) - 136); e[out[..., 3] == 0] = 0
    return out[..., :3].astype(np.float32) * e[..., None]


def aces(x):
    """The game's own tone curve (post.ts), to judge a sky the way the player sees it."""
    x = np.maximum(x, 0); return np.clip((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0, 1)


def srgb8(x): return (np.clip(np.where(x < .0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 1e-9), 1 / 2.4) - .055), 0, 1) * 255 + .5).astype(np.uint8)


LUM = np.array([.2126, .7152, .0722], np.float32)
