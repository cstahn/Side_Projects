"""Makes public/assets/sky/sky.bin and src/render/skytable.ts.   WL_THREADS=2 /opt/bvenv/bin/python tools/sky/build.py [clouds] [shore] [table] [--look folder]

  sky.bin        five real cloud skies cut out of photographs (Poly Haven, CC0), the milky way, the far shore (far.py), all as grey WebP pictures. Same map for all of them:
                 u = direction from the sun to the right (0 = the sun), v = 1.7 s - .7 s*s with s = height above the horizon / 90 degrees
  skytable.ts    the colours of a cloudless sky for every height of the sun, clear and hazy air, from atmosphere.py

The photos (4k .hdr) are expected in $SKY_HDR: tools/sky/fetch.sh gets them; see SOURCES for their names."""
import os, sys
for k in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS'): os.environ.setdefault(k, os.environ.get('WL_THREADS', '2'))
import base64, io, json, struct, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
from scipy.ndimage import median_filter, minimum_filter, map_coordinates
import clouds as C
from hdr import LUM, read_hdr
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')); W, H = 4096, 640; TOP = 2.5
SOURCES = {  # what it is for: photo, darkest belly, brightest edge, then options
    'fair': ('kloofendal_48d_partly_cloudy', .25, 1.3, {}), 'evening': ('kloppenheim_06', .2, 2.5, dict(warm=9, faint=.12)), 'broken': ('sunflowers', .15, 1.3, {}), 'over': ('overcast_soil', 0, 0, {}), 'cirrus': ('rocky_ridge', 0, 0, {}), 'milky': ('rogland_clear_night', 0, 0, {}) }


TURN = {'fair': .14}  # turned a little, so that no cloud of it stands in the way of the sun


def webp(a, q): b = io.BytesIO(); Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)[::-1]).save(b, 'webp', quality=q, method=6); return b.getvalue()  # first row = horizon


def light(L, a, th):
    ok = (a > .7) & (th > .6); ref = np.percentile((L / C.near_sun(th))[ok], 88); return np.sqrt(np.clip(L / C.near_sun(th) / ref / TOP, 0, 1)), ref


def patch(a, l, th, by=.355):
    """The clouds right in front of the photo's sun are dark with a glowing rim, which only looks right there. In the game they may stand anywhere, so that piece of sky is covered with another piece of the same photo."""
    k = np.clip((np.radians(50) - th) / np.radians(12), 0, 1); k = k * k * (3 - 2 * k); n = int(W * by); return a * (1 - k) + np.roll(a, -n, 1) * k, l * (1 - k) + np.roll(l, -n, 1) * k


def clouds():
    P = []; put = lambda n, a, q, w=W, h=H: P.append((n, w, h, webp(a, q)))
    for n in ('fair', 'evening', 'broken'):
        s, lo, hi, o = SOURCES[n]; a, L, img, sky, c0, se = C.cut_out(s, lo, hi, W, H, **o); th, _, _ = C.angle(H, W, se); l, ref = light(L, a, th); a = np.clip(a - .015, 0, 1); a, l = patch(a, l, th) if n == 'fair' else (a, l); a, l = (np.roll(x, -int(W * TURN.get(n, 0)), 1) for x in (a, l)); put(n + 'A', a, 88); put(n + 'L', l, 88); print(n, 'sun', round(se, 1), 'covers', round(float(a.mean()), 3), 'white', ref, [len(p[3]) for p in P[-2:]], flush=True)
    img, _ = C.unwrap(SOURCES['over'][0], W, H); l = img @ LUM; el = C.row_height(H); row = C.blur(np.repeat(l.mean(1)[:, None], 8, 1), 40, 1)[:, :1]; l = l / row ** .75; l /= np.median(l); put('overL', np.sqrt(np.clip(l / TOP, 0, 1)), 92); print('over', len(P[-1][3]), np.percentile(l, [1, 10, 50, 90, 99]), flush=True)
    img, se = C.unwrap(SOURCES['cirrus'][0], W, H); l = np.log2(img @ LUM); el = C.row_height(H)[:, None]; base = C.blur(l, 34, 170); fine = C.blur(l, 1, 1) - base; dev = np.sqrt(C.blur(fine * fine, 40, 200)); a = np.clip(fine / (dev * 2.6 + .03) + .30, 0, 1) ** 1.4 * np.clip(dev / .10, 0, 1) * np.clip((el - 3) / 9, 0, 1) * np.clip((88 - el) / 12, 0, 1); put('cirrusA', a, 72); print('cirrus', len(P[-1][3]), a.mean(), flush=True)
    # the milky way without its stars (the shader draws sharper ones), without hills and without the glow of the towns
    img, _ = C.unwrap(SOURCES['milky'][0], 2048, 320, sun=(20, 45)); l = median_filter(img @ LUM, 7, mode='wrap'); el = C.row_height(320)[:, None]; hill = minimum_filter(l, 9) < .55 * np.median(l, 1, keepdims=True); lf = np.where(hill, np.median(l, 1, keepdims=True), l); base = C.blur(np.minimum(lf, C.blur(lf, 30, 90)), 34, 100); m = np.clip(lf / base - 1.02, 0, 2); k = C.blur(1 - np.clip(C.blur(hill * 1., 3, 3) * 4, 0, 1), 6, 6); m = C.blur(m * k, 1, 1) * np.clip((el - 8) / 16, 0, 1) * np.clip((86 - el) / 14, 0, 1); m = m / np.percentile(m, 99.7); put('milkyA', m[:, ::2] * .5 + m[:, 1::2] * .5, 82, 1024, 320); print('milky', len(P[-1][3]))
    return P


def shore(): import far; F = far.planes(); P = [(k, 4096, 512, webp(np.asarray(v), q)) for (k, v), q in zip(F.items(), (90, 90, 92, 90))]; print('far', [len(p[3]) for p in P]); return P


def pack(new, look):
    """New pictures replace those of the same name, the others stay."""
    f = f'{ROOT}/public/assets/sky/sky.bin'; old = {}
    if os.path.exists(f): b = open(f, 'rb').read(); n = struct.unpack('<I', b[4:8])[0]; old = {p['n']: (p['n'], p['w'], p['h'], b[8 + n + p['at']:8 + n + p['at'] + p['len']]) for p in json.loads(b[8:8 + n])['planes']}
    for p in new: old[p[0]] = p
    head, body = [], b''
    for n, w, h, b in old.values(): head.append(dict(n=n, w=w, h=h, at=len(body), len=len(b))); body += b
    j = json.dumps(dict(top=TOP, planes=head), separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); os.makedirs(os.path.dirname(f), exist_ok=True); open(f, 'wb').write(struct.pack('<4sI', b'WLS1', len(j)) + j + body); print('sky.bin', 8 + len(j) + len(body), list(old))
    if look:
        for n, w, h, b in new: Image.open(io.BytesIO(b)).transpose(Image.FLIP_TOP_BOTTOM).resize((2048, h // 2)).save(f'{look}/{n}.png')


def table():
    import atmosphere as A; H2 = (.8, 5.); T = [A.Air(h, angstrom=a).table() for h, a in zip(H2, (1.3, .9))]
    R = np.stack([t['R'] for t in T]); M = np.stack([t['M'] for t in T]); S = np.stack([t['S'] for t in T]); q = lambda x: base64.b64encode(np.round((np.log2(np.clip(x, 2 ** -24, 16)) + 24) / 28 * 65535).astype('<u2').tobytes()).decode()
    open(f'{ROOT}/src/render/skytable.ts', 'w').write(f"""/** GENERATED by tools/sky/build.py from tools/sky/atmosphere.py. Do not edit by hand.
 *  Light of a cloudless sky: [air: 0 clear, 1 hazy][height of the sun][height above the horizon][direction from the sun][r g b], linear sRGB, camera set to daylight. */
export const HAZES = {json.dumps(H2)}, SUNS = {json.dumps(A.SUN.tolist())}, HEIGHTS = {json.dumps(A.HGT.tolist())}, TURNS = {json.dumps(A.AZI.tolist())};
const open = (s: string): Float32Array => {{ const b = atob(s), o = new Float32Array(b.length / 2); for (let i = 0; i < o.length; i++) o[i] = 2 ** (((b.charCodeAt(i * 2) + b.charCodeAt(i * 2 + 1) * 256) / 65535) * 28 - 24); return o; }};
/** The sky without the glare round the sun. */ export const SKY_R = open('{q(R)}');
/** Haze lit by the sun: times GLARE(angle to the sun). */ export const SKY_M = open('{q(M)}');
/** The sun itself on a white card that faces it: [air][height of the sun][r g b]. */ export const SKY_S = open('{q(S)}');
""")
    print('skytable.ts', os.path.getsize(f'{ROOT}/src/render/skytable.ts'))


if __name__ == '__main__':
    a = sys.argv[1:]; look = a[a.index('--look') + 1] if '--look' in a else None; want = [x for x in a if x in ('clouds', 'table', 'shore')] or ['clouds', 'table', 'shore']
    if 'table' in want: table()
    pack((clouds() if 'clouds' in want else []) + (shore() if 'shore' in want else []), look)
