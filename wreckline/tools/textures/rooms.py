"""Facades. The front is a height field in metres (piers, reveals, frames, rails: everything has its real depth), dressed with scans; behind the glass are
photographs: panoramas of real rooms (Poly Haven HDRIs, CC0), wrapped on the walls of a room of the right size and seen from the street below.

What goes where in the glass: tex.b x alb.rgb x 2 = the light that comes out, blinds and curtains included. tex.b alone already shows the room in shades of grey.
Nobody is home: rooms without people only. Shops are photographed in shops3d.py."""
import requests
from synth import *

# ------------------------------------------------------------------ rooms
HD = CACHE + '/hdri/'
def panorama(n, res='1k'):
    """a Poly Haven HDRI as float [h, w, 3], linear"""
    f = f'{HD}{n}_{res}.npy'
    if not os.path.exists(f):
        os.makedirs(HD, exist_ok=True); d = requests.get(f'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/{res}/{n}_{res}.hdr', timeout=120); d.raise_for_status(); np.save(f, rgbe(d.content))
    return np.load(f)
def rgbe(b):
    """Radiance .hdr, run-length coded"""
    o = 0; L = []
    while True:
        e = b.index(b'\n', o); l = b[o:e]; o = e + 1
        if not l: break
    e = b.index(b'\n', o); h, w = [int(x) for x in b[o:e].split()[1::2]]; o = e + 1; d = np.frombuffer(b, np.uint8); A = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        o += 4
        for c in range(4):
            x = 0
            while x < w:
                n = int(d[o]); o += 1
                if n > 128: A[y, x:x + n - 128, c] = d[o]; o += 1; x += n - 128
                else: A[y, x:x + n, c] = d[o:o + n]; o += n; x += n
    return (A[..., :3] * (2.0 ** (A[..., 3:].astype(float) - 136))).astype(np.float32)
# panorama, the direction (share of the circle) that becomes the back wall, height of the camera
HOMES = [('hotel_room', .31), ('hotel_room', .85), ('lythwood_lounge', .13), ('lythwood_room', .16), ('lythwood_room', .94), ('reading_room', .45), ('reading_room', .85), ('wooden_lounge', .36), ('kiara_interior', .12), ('relax_inn_seaview_suite', .34), ('relax_inn_seaview_suite', .86), ('small_empty_house', .10), ('small_empty_house', .36), ('blinds', .72), ('comfy_cafe', .52), ('cayley_interior', .06), ('childrens_hospital', .36), ('combination_room', .28), ('marry_hall', .28), ('decor_shop', .46)]
WORK_ = [('poly_haven_studio', .64), ('sculpture_exhibition', .80), ('newman_cafeteria', .70), ('newman_locker_room', .22), ('unfinished_office_night', .15), ('unfinished_office_night', .85), ('newman_cafeteria', .25), ('reading_room', .30), ('sculpture_exhibition', .30), ('entrance_hall', .33), ('childrens_hospital', .30), ('story_studio_01', .20), ('yoga_room', .62), ('cinema_lobby', .30), ('photo_studio_01', .30), ('hospital_room_2', .30)]
def look_in(pw, ph, w, h, spec, room=(4.4, 2.75, 5.0), at=(.5, .1), eye=(0.0, -6.0, 15.0), zoom=1.0):
    """the picture in a window of w x h metres (pw x ph pixels, rows down). room = width, height, depth; at = where the window sits in the room's front (share of the free width, metres above the floor);
    eye = the viewer: metres to the right of the window's middle, above it, in front of it. Every ray is followed to the wall, floor or ceiling it meets, and finds there what the panorama saw in that direction"""
    P = panorama(spec[0]); H, W = P.shape[:2]; RW, RH, RD = room; u, y = grid(ph, pw); x0 = (RW - w) * at[0]; X = x0 + u * w; Y = at[1] + (1 - y) * h; E = np.array([x0 + w / 2 + eye[0], at[1] + h / 2 + eye[1], eye[2]]); d = np.stack([X - E[0], Y - E[1], np.full_like(X, -E[2])], -1)
    with np.errstate(divide='ignore', invalid='ignore'): tx = np.where(d[..., 0] > 0, (RW - X) / d[..., 0], np.where(d[..., 0] < 0, -X / d[..., 0], 1e9)); ty = np.where(d[..., 1] > 0, (RH - Y) / d[..., 1], np.where(d[..., 1] < 0, -Y / d[..., 1], 1e9)); tz = RD / -d[..., 2]
    t = np.minimum(np.minimum(np.abs(tx), np.abs(ty)), tz); hit = np.stack([X, Y, np.zeros_like(X)], -1) + d * t[..., None]; v = hit - np.array([RW / 2, min(1.45, RH * .52), -RD * .42]); az = np.arctan2(v[..., 0], -v[..., 2]) / (2 * np.pi) * zoom + spec[1]; el = np.arctan2(v[..., 1], np.hypot(v[..., 0], v[..., 2])) / np.pi
    c = np.stack([ndi.map_coordinates(P[..., i], [(.5 - el) * H - .5, (az % 1) * W - .5], order=1, mode='grid-wrap') for i in range(3)], -1); fall = np.where(t < tz - 1e-6, 1, .92)[..., None]; return c * fall
def lit(c, mid=.27, gamma=.95):
    """evens out the exposure of a room: its middle grey lands at mid, lamps reach 1. Colours stay, but calmer"""
    L = np.maximum(lum(c), 1e-5); k = np.median(L) + .15 * L.mean(); x = L / k * mid; x = x ** gamma; x = x / (1 + np.maximum(0, x - .7) * .9); col = c / L[..., None]; col = mix(1.0, col, .62); return np.clip(x, .02, 1.3)[..., None] * col

# ------------------------------------------------------------------ the front
class Front(Mat):
    """a facade in metres, x to the right, y up, z out of the wall. Later things cover earlier ones."""
    def __init__(s, w, h, px=1536):
        super().__init__((round(px * h / w), px), w); s.hm = h; s.col[:] = 1; s.tone = np.full(s.shape, .5); s.wall = np.ones(s.shape); s.pic = np.full((*s.shape, 3), .5); s.gl = np.zeros(s.shape); s.ro[:] = .75; s.panes = []
    def at(s, x0, y0, x1, y1): p = s.ppm; H, W = s.shape; return slice(max(0, round(H - y1 * p)), max(0, min(H, round(H - y0 * p)))), slice(max(0, round(x0 * p)), max(0, min(W, round(x1 * p))))
    def rect(s, x0, y0, x1, y1, z=None, tone=None, g=None, a=None, ro=None, b=None, wall=0, bev=0, dz=None, glass=0):
        """any of the channels; bev = metres of rounded edge; dz = add to what is there"""
        q = s.at(x0, y0, x1, y1); n, m = q[0].stop - q[0].start, q[1].stop - q[1].start
        if n <= 0 or m <= 0: return
        if z is not None or dz is not None:
            f = 0
            if bev: yy, xx = np.mgrid[0:n, 0:m]; e = np.minimum(np.minimum(xx, m - 1 - xx), np.minimum(yy, n - 1 - yy)) / s.ppm; f = -bev * .6 * (1 - ss(0, bev, e))
            s.h[q] = (z if z is not None else s.h[q] + dz) + f
        for k, v in (('tone', tone), ('g', g), ('a', a), ('ro', ro), ('b', 0 if b is None and glass == 0 else b)):
            if v is not None: getattr(s, k)[q] = v
        if wall is not None: s.wall[q] = wall
        if glass is not None: s.gl[q] = glass
    def frame(s, x0, y0, x1, y1, t, **k): s.rect(x0, y0, x1, y0 + t, **k); s.rect(x0, y1 - t, x1, y1, **k); s.rect(x0, y0, x0 + t, y1, **k); s.rect(x1 - t, y0, x1, y1, **k)
    def rod(s, x0, y0, x1, y1, z, r=None, **k):
        """round bar, upright or level"""
        q = s.at(x0, y0, x1, y1); n, m = q[0].stop - q[0].start, q[1].stop - q[1].start; up = (y1 - y0) > (x1 - x0)
        if n <= 0 or m <= 0: return
        t = ((np.arange(m) + .5) / m * 2 - 1)[None] if up else ((np.arange(n) + .5) / n * 2 - 1)[:, None]; r = r or (min(x1 - x0, y1 - y0) / 2); s.rect(x0, y0, x1, y1, **k); s.h[q] = z + r * np.sqrt(1 - t ** 2 * .96)
    def glass(s, x0, y0, x1, y1, z, tone=.13, rgb=None, tilt=0, seed=0):
        """a pane; rgb = lit room behind it"""
        q = s.at(x0, y0, x1, y1); s.rect(x0, y0, x1, y1, z=z, tone=tone, g=0, a=.94, ro=.05, b=1, glass=1); s.panes.append((q, seed))
        if rgb is not None: n, m = q[0].stop - q[0].start, q[1].stop - q[1].start; s.pic[q] = resample_free(rgb, m, n)
    def blind(s, x0, y0, x1, y1, z, tone=.62, thru=.42, pitch=.05, seed=0):
        """slats behind the pane"""
        q = s.at(x0, y0, x1, y1); n = q[0].stop - q[0].start
        if n <= 0: return
        f = ((np.arange(n) + .5) / s.ppm / pitch % 1)[:, None]; k = ss(0, .25, f) * ss(1, .7, f); s.tone[q] = tone * (.72 + .36 * k); s.b[q] = thru * (.75 + .4 * k); s.gl[q] = .35; s.pic[q] = mix(s.pic[q], np.array([.52, .5, .46]), .75)
    def curtain(s, x0, y0, x1, y1, z, seed, tone=.6, thru=.5, col=(.56, .49, .40), folds=9):
        """cloth in folds; light shines through"""
        q = s.at(x0, y0, x1, y1); m = q[1].stop - q[1].start
        if m <= 0: return
        r = np.random.default_rng(seed); t = np.linspace(0, 1, m); p = t * folds + .5 * np.sin(t * 7 + r.uniform(0, 6)) * .6; k = (.5 + .5 * np.sin(2 * np.pi * p)) ** .8; k = (k * r.uniform(.8, 1) + .1 * np.sin(2 * np.pi * p * 2.3 + 1))[None]; s.tone[q] = tone * (.62 + .45 * k); s.b[q] = thru * (.55 + .55 * k); s.gl[q] = .3; s.pic[q] = np.array(col) * (.8 + .4 * k)[..., None]
    def plant(s, x, y, size, r):
        """a pot with a bushy plant: some eighty leaves, darker inside"""
        P = s.ppm; k = 3; w, h = int(1.1 * size * P * k), int(1.25 * size * P * k); T = Image.new('F', (w, h), 0.0); Z = Image.new('F', (w, h), -9.0); d, e = ImageDraw.Draw(T), ImageDraw.Draw(Z)
        for i in range(90):
            t = i / 90; a = r.normal(0, .62); l = r.uniform(.25, .92) * (.55 + .45 * t); cx, cy = w / 2 + np.sin(a) * l * w * .52, h * (.80 - np.cos(a) * l * .74); b = a + r.normal(0, .8); L = .10 * size * P * k * r.uniform(.8, 1.7); B = L * .30; ux, uy = np.sin(b), -np.cos(b); q = [(cx + ux * L * p + uy * B * o, cy + uy * L * p - ux * B * o) for p, o in ((-1, 0), (-.3, 1), (.3, .9), (1, 0), (.3, -.9), (-.3, -1))]; d.polygon(q, fill=.10 + .30 * t * r.uniform(.6, 1.2)); e.polygon(q, fill=-.95 + .25 * t)
        q = [(w * .36, h * .76), (w * .64, h * .76), (w * .60, h - 1), (w * .40, h - 1)]; c = r.uniform(.35, .75); d.polygon(q, fill=c); e.polygon(q, fill=-.72); t = np.asarray(T.resize((w // k, h // k), Image.BOX), float); z = np.asarray(Z.resize((w // k, h // k), Image.NEAREST), float); m = np.asarray(Image.fromarray((np.asarray(Z) > -5).astype(np.float32), 'F').resize((w // k, h // k), Image.BOX), float)
        H, W = s.shape; y0 = round(H - y * P) - h // k; x0 = round(x * P) - w // k // 2; q = slice(max(0, y0), y0 + h // k), slice(max(0, x0), min(W, x0 + w // k)); t, z, m = [v[max(0, -y0):, max(0, -x0):][:q[0].stop - q[0].start, :q[1].stop - q[1].start] for v in (t, z, m)]
        for n, v in (('tone', t / np.maximum(m, .05)), ('g', 0), ('b', 0), ('a', .1), ('ro', .7), ('wall', 0), ('gl', 0)): A = getattr(s, n); A[q] = mix(A[q], v, m)
        s.h[q] = np.where(m > .5, z, s.h[q]); s.col[q] = mix(s.col[q], np.array([.72, 1.12, .45]), (m * (t < .34) * .9)[..., None])
    def dress(s, M, k=1.0):
        """puts a scanned wall material on everything that is wall"""
        w = s.wall * k; L = M.col / M.col.mean((0, 1)); s.col = mix(s.col, L, w[..., None]); s.extra = M.sl * w[..., None]; s.ro = mix(s.ro, M.ro, w); s.ao = s.ao * mix(1, M.ao, w); return s
    def done(s, ao=(.05, .14, .40), k=.85, dirt=.12, seed=3, crisp=.45, wave=.004, share=True):
        P = s.ppm; h = s.h; r = np.random.default_rng(seed); sl = np.clip(slope(blur(h, .7), P), -1.1, 1.1); o = 1.0
        for q in ao: up = ndi.shift(h, (q * P * .35, 0), order=0, mode='wrap'); o = o * (1 - .42 * k * sat((blur(up, q * P * .6) - h) / (q * .8)))      # the sky is above: a ledge shades what is under it
        s.ao = s.ao * o; s.sl = sl + getattr(s, 'extra', 0)
        for (q, sd) in s.panes:                                                                                 # no two panes stand in quite the same plane, and float glass is never quite flat
            e = np.random.default_rng(1000 + sd); n, m = q[0].stop - q[0].start, q[1].stop - q[1].start; yy, xx = np.mgrid[0:n, 0:m]; g = (s.gl[q] > .2) | (s.a[q] > .9); bow = e.normal(0, 1); a, b = e.normal(0, wave, 2); s.sl[q][..., 0][g] = (a + wave * 1.6 * bow * (xx / m - .5) * 2)[g]; s.sl[q][..., 1][g] = (b + wave * 1.6 * bow * (yy / n - .5) * -2)[g]
        st = equalise(fbm(seed, 5, 120, .45, *s.shape, stretch=(1, .035))); d = dirt * ss(.55, 1, st) * s.wall * ss(-1.2, 1.2, fbm(seed + 1, 1, 9, .9, *s.shape)); under = sat((blur(ndi.shift(h, (.5 * P, 0), order=0, mode='wrap'), .1 * P) - h) / .06) * s.wall; t = s.tone * (1 - d - .10 * under * ss(.3, 1, st)); s.a = s.a * 1.0
        if share: f = mix(1, .5 + .5 * sat(lum(s.pic) / .42), sat(s.gl * 1.2)); s.b = s.b * f; s.pic = np.minimum(s.pic / f[..., None], 1.0)                                   # half of the light and dark of a room sits in tex.b, so a window has a room in it even where alb is not used
        F = finish(s, tone=t, crisp=crisp, level=False); g = half(s.gl)[..., None]; F['alb'][..., :3] = sat(mix(F['alb'][..., :3], resample(s.pic, N, N), sat(g))); return F
def resample_free(a, w, h): return np.stack([np.asarray(Image.fromarray(a[..., i].astype(np.float32), 'F').resize((w, h), Image.BICUBIC if w > a.shape[1] else Image.BOX), float) for i in range(3)], -1)
def wallmat(F, name, seed, m0=None, flat=.8, k=.85):
    """a scan spread over the whole front"""
    M = mat(spread(name, F.shape, F.m, seed, K=max(3, round(F.m / scans.SCANS[name][0] * 1.1))), F.shape, F.m, depth=.001); even(M, .06, flat); calm(M, k); return M
def joint(F, y=None, x=None, w=.012, d=.008, t=.62):
    """a joint right across the walls at height y or place x"""
    q = F.at(0, y - w / 2, F.m, y + w / 2) if y is not None else F.at(x - w / 2, 0, x + w / 2, F.hm); k = F.wall[q]; F.h[q] -= d * k; F.tone[q] *= mix(1, t, k)

# ------------------------------------------------------------------ the skins
def furnish(F, r, x0, y0, x1, y1, z, i, homes, eye=(0, -3.6, 13), room=(4.4, 2.75, 5.0), tone=.13, sill=.1):
    """glass with a room behind it"""
    w, h = x1 - x0, y1 - y0; P = F.ppm; k = homes[i % len(homes)]; rgb = lit(look_in(max(24, round(w * P / 2)), max(24, round(h * P / 2)), w, h, k, room=(max(room[0], w + .3), max(room[1], h + .15), room[2]), at=(r.uniform(.2, .8), sill), eye=(r.uniform(-5, 5), eye[1], eye[2]))); F.glass(x0, y0, x1, y1, z, tone=tone * r.uniform(.8, 1.3), rgb=rgb, seed=i)
def office():
    """12 x 14 m, 4 x 4 windows of 3 x 3.5 m. Pale stone grid, deep reveals, slim dark frames"""
    F = Front(12, 14); r = np.random.default_rng(12); n = 0
    for j in range(4):
        for i in range(4):
            X, Y = i * 3, j * 3.5; x0, x1, y0, y1 = X + .30, X + 2.70, Y + .62, Y + 3.18
            F.rect(x0 - .05, y0 - .05, x1 + .05, y1 + .05, z=-.04, wall=1, tone=.5); F.rect(x0, y0, x1, y1, z=-.36, tone=.30, wall=.4)                 # reveal
            fx = x0 + (.72 if r.random() < .5 else 1.62); furnish(F, r, x0 + .06, y0 + .06, x1 - .06, y1 - .06, -.40, n, WORK_)
            z = r.random()
            if z < .30: h = r.uniform(.25, .95); F.blind(x0 + .06, y1 - .06 - (y1 - y0) * h, x1 - .06, y1 - .06, -.41, tone=.62, thru=.45, pitch=.055)
            elif z < .40: F.blind(x0 + .06, y1 - (y1 - y0) * r.uniform(.4, .8), fx, y1 - .06, -.41, pitch=.055)
            k = dict(g=1, tone=.5, a=.42, ro=.42, z=-.34, bev=.012); F.frame(x0, y0, x1, y1, .06, **k); F.rect(fx - .035, y0, fx + .035, y1, **k); F.rect(fx + .035 if fx - x0 < 1 else x0, y0 + .55, x1 if fx - x0 < 1 else fx - .035, y0 + .60, **k); F.frame(fx + .05 if fx - x0 > 1 else x0 + .06, y0 + .06, x1 - .06 if fx - x0 > 1 else fx - .05, y1 - .06, .045, z=-.325, g=1, tone=.58, a=.42, ro=.42, bev=.01)
            F.rect(x0 - .06, y0 - .055, x1 + .06, y0 + .005, z=.05, tone=.56, wall=1, bev=.012); n += 1
    for j in range(4): joint(F, y=j * 3.5 + .30); joint(F, y=j * 3.5 + 3.40 - .0)
    for i in range(4): joint(F, x=i * 3 + .001 if i else .006, w=.012); 
    F.tone *= np.where(F.wall > .9, np.exp(np.random.default_rng(3).normal(0, .035, (9, 5)))[(F.xy()[1] / 3.5 * 2).astype(int) % 9, (F.xy()[0] / 3).astype(int) % 5], 1)
    return F.dress(wallmat(F, 'ph_sandstone_blocks_04', 5, k=.7)).done()
def ribbon():
    """12 x 14 m, two 6 m bays x 4 storeys. Bands of brushed metal cassettes between long strips of glass, a thin sun blade over every strip"""
    F = Front(12, 14); r = np.random.default_rng(21); FR = dict(g=1, tone=.48, a=.45, ro=.40)
    for j in range(4):
        Y = j * 3.5; F.rect(0, Y, 12, Y + 3.5, z=0, tone=.5, wall=1, a=.42, ro=.36)
        y0, y1 = Y + 1.05, Y + 3.28; F.rect(0, y0 - .05, 12, y1 + .05, z=-.22, tone=.18, wall=0)
        for b in range(2):
            X = b * 6; n = j * 2 + b; furnish(F, r, X + .04, y0, X + 5.96, y1, -.26, n * 3 + 1, WORK_, room=(8.0, 2.8, 6.0), eye=(0, -3.0, 13), sill=.35)
            for q in range(4):                                                                                  # four panes per bay; blinds hang at different heights
                z = r.random(); a0, a1 = X + q * 1.5 + .04, X + q * 1.5 + 1.46
                if z < .30: F.blind(a0, y1 - (y1 - y0) * r.uniform(.2, .75), a1, y1, -.27, tone=.60, thru=.40, pitch=.06)
        for q in range(9): x = q * 1.5; F.rect(x - .028, y0, x + .028, y1, z=-.13, bev=.012, **FR)
        F.rect(0, y0 - .06, 12, y0 + .01, z=.05, bev=.015, **FR); F.rect(0, y1 - .01, 12, y1 + .05, z=-.05, bev=.012, **FR); F.rect(0, y1 + .075, 12, y1 + .125, z=.42, tone=.62, g=0, a=.5, ro=.35, bev=.02)
        for q in range(9): x = q * 1.5; F.rect(x - .009, Y, x + .009, y0 - .06, z=-.03, tone=.22, g=.6, wall=0); F.rect(x - .009, y1 + .125, x + .009, Y + 3.5, z=-.03, tone=.22, g=.6, wall=0)
        F.rect(0, Y + .44, 12, Y + .456, z=-.03, tone=.22, g=.6, wall=0)
        for q in range(8):
            for (a, b) in ((Y, .44), (Y + .456, .55)): z = F.at(q * 1.5 + .009, a, q * 1.5 + 1.491, a + b); F.h[z] += r.normal(0, .002); F.sl[z] += r.normal(0, .006, 2); F.tone[z] *= np.exp(r.normal(0, .025))
    M = wallmat(F, 'ph_metal_plate_02', 5, k=.25); M.sl *= .06; M.ao = 1 - (1 - M.ao) * .1; M.ro = np.full(F.shape, .36) + .05 * fbm(4, 3, 60, .6, *F.shape) * .5; pre = F.sl.copy(); F.dress(M); F.extra = F.extra + pre * F.wall[..., None]; return F.done(dirt=.10, crisp=.4)
def curtain():
    """12 x 28 m, 8 x 8 panes of 1.5 x 3.5 m. Unit glazing: clear vision glass, a dark fritted band at every floor, slim caps"""
    F = Front(12, 28, 1024); r = np.random.default_rng(31); FR = dict(g=1, tone=.5, a=.5, ro=.35)
    F.rect(0, 0, 12, 28, z=0, tone=.44, wall=0, a=.94, ro=.06)
    for j in range(8):
        Y = j * 3.5; run = 0; big = r.integers(1, 4)
        for i in range(8):
            X = i * 1.5; furnish(F, r, X, Y + .85, X + 1.5, Y + 3.5, -.02, j * 8 + i, WORK_, room=(3.2, 2.8, 5.5), eye=(0, -5.5, 15), tone=.40, sill=.05); q = F.at(X, Y, X + 1.5, Y + .85); F.panes.append((q, 500 + j * 8 + i)); F.tone[q] = .33 * r.uniform(.92, 1.08); F.tone[F.at(X, Y + .85, X + 1.5, Y + 3.5)] = .46 * r.uniform(.88, 1.12)
            z = r.random()
            if z < .22: F.blind(X, Y + 3.5 - 2.65 * r.choice([.35, .55, 1.0]), X + 1.5, Y + 3.5, -.03, tone=.66, thru=.38, pitch=.09)
        F.rect(0, Y - .03, 12, Y + .03, z=.05, bev=.015, **FR); F.rect(0, Y + .835, 12, Y + .865, z=.03, bev=.01, **FR)
    F.rect(0, 27.97, 12, 28, z=.05, **FR)
    for i in range(9): F.rect(i * 1.5 - .032, 0, i * 1.5 + .032, 28, z=.11, bev=.02, **FR)
    return F.done(ao=(.05, .12), dirt=0, k=.6, wave=.0045)
def apartment():
    """14 x 12 m, 4 x 4 flats of 3.5 x 3 m. Coloured render, balconies with real depth, tall windows, linen curtains, lamps"""
    F = Front(14, 12); r = np.random.default_rng(41); FR = dict(g=1, tone=.55, a=.40, ro=.42)
    for j in range(4):
        for i in range(4):
            X, Y, n = i * 3.5, j * 3.0, j * 4 + i; left = (i + j) % 2 == 0; bx = X + .22 if left else X + 1.12; wx = X + 2.58 if left else X + .22
            # loggia: set back, with a door and a fixed pane
            F.rect(bx, Y + .14, bx + 2.16, Y + 2.62, z=-1.15, tone=.36, wall=.8); F.rect(bx, Y + 2.44, bx + 2.16, Y + 2.62, z=-1.1, tone=.27, wall=.5)
            furnish(F, r, bx + .16, Y + .24, bx + 2.0, Y + 2.40, -1.22, n, HOMES, sill=.0, eye=(0, -3.2, 13))
            z = r.random(); F.curtain(bx + .16, Y + .24, bx + .16 + r.uniform(.25, .6), Y + 2.40, -1.2, n + 50, col=[(.60, .52, .42), (.55, .53, .50), (.62, .48, .36), (.46, .52, .54)][n % 4])
            if z < .45: F.curtain(bx + 2.0 - r.uniform(.3, .9), Y + .24, bx + 2.0, Y + 2.40, -1.2, n + 90)
            F.frame(bx + .10, Y + .18, bx + 2.06, Y + 2.46, .06, z=-1.12, bev=.01, **FR); F.rect(bx + 1.05, Y + .2, bx + 1.12, Y + 2.44, z=-1.12, bev=.01, **FR)
            # chair, plants, a small table
            if r.random() < .75: F.plant(bx + r.uniform(.35, 1.8), Y + .14, r.uniform(.8, 1.5), r)
            # bedroom window with a slim surround
            F.rect(wx - .04, Y + .82, wx + .74, Y + 2.50, z=-.03, wall=1, tone=.55); F.rect(wx, Y + .86, wx + .70, Y + 2.46, z=-.20, tone=.3, wall=.4); furnish(F, r, wx + .04, Y + .90, wx + .66, Y + 2.42, -.24, n * 3 + 7, HOMES, sill=.8, eye=(0, -3.2, 13)); z = r.random()
            if z < .35: F.blind(wx + .04, Y + 2.42 - 1.52 * r.uniform(.3, 1), wx + .66, Y + 2.42, -.23, tone=.6, thru=.4, pitch=.05)
            elif z < .75: F.curtain(wx + .04, Y + .90, wx + .24, Y + 2.42, -.23, n + 130, folds=4); F.curtain(wx + .46, Y + .90, wx + .66, Y + 2.42, -.23, n + 131, folds=4)
            F.frame(wx, Y + .86, wx + .70, Y + 2.46, .05, z=-.17, bev=.01, **FR); F.rect(wx - .06, Y + .80, wx + .76, Y + .86, z=.05, tone=.58, wall=1, bev=.01)
            # slab edge and rail: glass in the odd rows, upright bars in the even ones
            F.rect(bx - .06, Y + .0, bx + 2.22, Y + .15, z=.10, tone=.56, wall=1, bev=.015); top = Y + 1.16
            if (i * 3 + j) % 3 == 0:
                q = F.at(bx, Y + .20, bx + 2.16, top); F.tone[q] = F.tone[q] * .62 + .10; F.b[q] *= .75; F.g[q] = F.g[q] * .3; F.a[q] = .9; F.ro[q] = .10; F.h[q] = np.maximum(F.h[q], .02); F.gl[q] *= .9
                for x in (bx + .72, bx + 1.44): F.rect(x - .006, Y + .2, x + .006, top, z=.0, tone=.4, g=.5, a=.6, ro=.3)
            else:
                for x in np.arange(bx + .03, bx + 2.16, .115): F.rod(x - .011, Y + .18, x + .011, top, .02, g=1, tone=.56, a=.4, ro=.4)
                F.rect(bx, Y + .20, bx + 2.16, Y + .235, z=.03, **FR)
            F.rod(bx - .03, top, bx + 2.19, top + .055, .04, **FR)
    joint(F, y=.004, w=.01); return F.dress(wallmat(F, 'ph_painted_plaster_wall', 5, k=.55, flat=.9)).done(ao=(.06, .2, .55), k=.95, dirt=.16)
def deco():
    """12 x 14 m, 4 x 4 windows of 3 x 3.5 m. Limestone piers that run all the way up, bronze between the windows: an old grand building, well kept"""
    F = Front(12, 14); r = np.random.default_rng(51); BR = dict(g=1, a=.55, ro=.36)
    for i in range(4):
        X = i * 3
        for x, w, z in ((X + .0, .34, .16), (X + 2.66, .34, .16)): F.rect(x, 0, x + w, 14, z=z, tone=.53, wall=1)
        for x in (X + .34, X + 2.60): F.rect(x, 0, x + .06, 14, z=.06, tone=.5, wall=1)
        F.rect(X + .15 if False else X + .0, 0, X + .03, 14, z=.12, wall=1, tone=.5)
        for q in (.10, .17, .24, 2.76, 2.83, 2.90): F.rod(X + q - .018, 0, X + q + .018, 14, .13, r=.018, tone=.48, wall=1)
        for j in range(4):
            Y, n = j * 3.5, j * 4 + i; x0, x1, y0, y1 = X + .42, X + 2.58, Y + .98, Y + 3.32
            F.rect(X + .40, Y, X + 2.60, Y + 3.5, z=-.10, tone=.5, wall=1); F.rect(x0, y0, x1, y1, z=-.30, tone=.25, wall=0); furnish(F, r, x0, y0, x1, y1, -.34, n * 2 + 3, HOMES if (i + j) % 3 else WORK_, sill=.7, eye=(0, -3.4, 13)); z = r.random()
            if z < .3: F.blind(x0, y1 - 2.3 * r.uniform(.2, .6), x1, y1, -.33, tone=.6, thru=.42, pitch=.055)
            elif z < .55: F.curtain(x0, y0, x0 + .45, y1, -.33, n, folds=5); F.curtain(x1 - .45, y0, x1, y1, -.33, n + 7, folds=5)
            k = dict(z=-.24, bev=.012, tone=.46, **BR); F.frame(x0, y0, x1, y1, .055, **k)
            for x in (X + 1.14, X + 1.86): F.rect(x - .024, y0, x + .024, y1, **k)
            for y in (y0 + .60, y1 - .55): F.rect(x0, y - .018, x1, y + .018, **k)
            # bronze apron: seven reeds under a small cornice
            F.rect(x0, Y + .06, x1, Y + .90, z=-.12, tone=.44, wall=0, **BR); F.rect(x0 + .06, Y + .12, x1 - .06, Y + .84, z=-.16, tone=.36, wall=0, **BR)
            for q in range(11): x = x0 + .17 + q * (x1 - x0 - .34) / 10; h = .60 - abs(q - 5) * .045; F.rod(x - .045, Y + .17, x + .045, Y + .17 + h, -.15, r=.045, tone=.50, wall=0, **BR)
            F.rect(x0 - .03, Y + .90, x1 + .03, Y + .98, z=.0, tone=.52, wall=0, bev=.02, **BR); F.rect(X + .34, Y + 3.36, X + 2.66, Y + 3.5, z=-.02, tone=.54, wall=1, bev=.015)
    for j in range(8): joint(F, y=j * 1.75 + .03, w=.010, d=.004, t=.8)
    pat = ss(.7, 1.9, fbm(7, 3, 60, .8, *F.shape)); F.tone *= 1 - .25 * pat * F.g; M = wallmat(F, 'ph_sandstone_blocks_04', 8, k=.55); F.dress(M); F.col *= mix(np.ones(3), np.array([1.0, 1.0, 1.0]), 1.0); return F.done(ao=(.03, .10, .30), dirt=.10)
def warehouse():
    """12 x 8 m, one storey with four tall steel windows of 3 m. True brick, soldier courses over the windows, painted plinth, drainpipe"""
    F = Front(12, 8); r = np.random.default_rng(61); FR = dict(g=1, tone=.52, a=.32, ro=.5); P = F.ppm
    F.rect(0, 0, 12, 8, z=0, tone=.5, wall=1)
    for i in range(5): F.rect(i * 3 - .26, 0, i * 3 + .26, 8, z=.12, tone=.52, wall=1)
    F.rect(0, 7.55, 12, 8, z=.12, tone=.52, wall=1); arch = np.zeros(F.shape)
    for i in range(4):
        x0, x1, y0, y1 = i * 3 + .55, i * 3 + 2.45, 3.35, 6.95; F.rect(x0 - .02, y0, x1 + .02, y1, z=-.24, tone=.28, wall=.5); furnish(F, r, x0, y0, x1, y1, -.28, [6, 2, 13, 9][i], [('machine_shop_02', .12), ('machine_shop_02', .60), ('auto_service', .30), ('auto_service', .72), ('machine_shop_02', .85), ('industrial_workshop_foundry', .3), ('small_workshop', .30), ('small_workshop', .75), ('machine_shop_01', .30), ('machine_shop_01', .6), ('workshop', .45), ('workshop', .8), ('university_workshop', .45), ('university_workshop', .2)], room=(9, 7, 12), eye=(0, -4, 14), sill=3.2)
        for a in range(4):
            for b in range(6):
                X0, Y0 = x0 + a * .475, y0 + b * .6; z = r.random(); q = F.at(X0, Y0, X0 + .475, Y0 + .6); F.panes.append((q, 700 + i * 24 + a * 6 + b))
                if z < .07: F.tone[q] = .62; F.g[q] = .9; F.b[q] = .25; F.gl[q] = .3; F.ro[q] = .6                                   # boarded or frosted
                elif z < .30: F.tone[q] *= 1.9; F.g[q] = .6; F.b[q] *= .72; F.ro[q] = .28                                       # dusty
        k = dict(z=-.20, bev=.008, **FR); F.frame(x0, y0, x1, y1, .05, **k)
        for a in (1, 2, 3): F.rect(x0 + a * .475 - .016, y0, x0 + a * .475 + .016, y1, **k)
        for b in range(1, 6): F.rect(x0, y0 + b * .6 - .016, x1, y0 + b * .6 + .016, **k)
        F.frame(x0 + .475, y0 + 1.8, x0 + 1.425, y0 + 3.0, .04, z=-.17, bev=.008, **FR); F.rect(x0 - .10, y0 - .11, x1 + .10, y0, z=.06, tone=.60, wall=0, g=.0, bev=.015); arch[F.at(x0 - .1, y1, x1 + .1, y1 + .24)] = 1
    o, idn, e, t = cells('ph_red_brick_03', F.shape, 12.0, (14, 5), (112, 60), 4, src0=(.1395, .43), tone=.11); B = mat(o, F.shape, 12.0, depth=.004); sat_ = 1 - B.col.min(-1) / B.col.max(-1); mo = ss(.016, .006, e) * ss(.62, .38, sat_); B.col = B.col / B.col.mean((0, 1)); x, y = F.xy(); sj = ss(.012, .005, np.abs((x / .075) % 1 - .5) * .075 * 2 * 0 + np.minimum((x / .075) % 1, 1 - (x / .075) % 1) * .075) * arch; B.col = mix(B.col, B.col.mean((0, 1)) * np.exp(.12 * np.random.default_rng(5).normal(0, 1, 400))[(x / .075).astype(int) % 400][..., None], (arch * .9)[..., None]); B.col *= (1 - .35 * sj)[..., None]
    pl = (y < 1.25) * F.wall; F.dress(B); F.g = np.maximum(F.g, .88 * pl * (1 - .8 * ss(.8, 1.7, fbm(9, 3, 90, .7, *F.shape) + .8 * ss(.25, 0, y)))); F.tone = np.where(pl > .5, F.tone * 1.0, F.tone); F.col = mix(F.col, lum(F.col)[..., None] ** .5 * np.ones(3), (pl * .7)[..., None]); F.rect(0, 1.22, 12, 1.27, z=F.h[10, 10] * 0 + .02, tone=.45, wall=None, glass=None, b=0)
    for x in (2.62,): F.rod(x, 1.0, x + .11, 7.6, .16, g=1, tone=.55, a=.35, ro=.5); [F.rect(x - .03, q, x + .14, q + .05, z=.24, g=1, tone=.5, a=.3, ro=.5) for q in (1.6, 3.4, 5.2, 7.0)]
    return F.done(ao=(.03, .10, .30), dirt=.20, k=.9)
def glassWall():
    """12 x 14 m, 4 x 4 panes of 3 x 3.5 m. The newest towers: glass from floor to floor, deep fins, thin slab edges"""
    F = Front(12, 14); r = np.random.default_rng(71); FR = dict(g=1, tone=.5, a=.5, ro=.34); F.rect(0, 0, 12, 14, z=0, tone=.42, wall=0, a=.94, ro=.05)
    for j in range(4):
        Y = j * 3.5
        for i in range(4):
            X, n = i * 3, j * 4 + i; furnish(F, r, X, Y + .30, X + 3, Y + 3.5, 0, n * 7 + 3, WORK_ if r.random() < .6 else HOMES, room=(4.6, 3.1, 6.5), eye=(0, -4.5, 15), tone=.42, sill=.0); F.tone[F.at(X, Y + .3, X + 3, Y + 3.5)] = .44 * r.uniform(.9, 1.1); z = r.random()
            if z < .18: F.blind(X, Y + 3.5 - 3.2 * r.uniform(.15, .5), X + 3, Y + 3.5, -.02, tone=.64, thru=.42, pitch=.08)
            elif z < .32: F.curtain(X, Y + .3, X + .7, Y + 3.5, -.02, n, folds=6, col=(.52, .5, .47))
            F.rect(X + 1.49, Y + .3, X + 1.51, Y + 3.5, z=-.01, tone=.2, g=.8, a=.3, ro=.6, wall=0)
        F.rect(0, Y - .0, 12, Y + .30, z=.06, bev=.02, **FR); F.rect(0, Y + .13, 12, Y + .15, z=.02, g=1, tone=.25, wall=0, a=.2, ro=.6)
    for i in range(5): F.rect(i * 3 - .06, 0, i * 3 + .06, 14, z=.42, g=1, tone=.56, a=.55, ro=.32, bev=.02); F.rect(i * 3 - .12, 0, i * 3 - .06, 14, z=.02, **FR); F.rect(i * 3 + .06, 0, i * 3 + .12, 14, z=.02, **FR)
    return F.done(ao=(.06, .2, .4), dirt=0, k=.8, wave=.004)
# ------------------------------------------------------------------ shops
def sign(F, txt, x0, y0, x1, y1, face='ar800w', z=.05, track=0, glow=1.0, halo=.20, slant=0):
    """raised letters lit from inside, in proportion, in the middle of the box; soft light on the board behind"""
    m = text_mask(txt, face, slant, track); asp = m.shape[1] / m.shape[0]; w, h = x1 - x0, y1 - y0
    if w / h > asp: d = (w - h * asp) / 2; x0 += d; x1 -= d
    else: d = (h - w / asp) / 2; y0 += d; y1 -= d
    q = F.at(x0, y0, x1, y1); m = resize(m, q[1].stop - q[1].start, q[0].stop - q[0].start); f = np.zeros(F.shape); f[q] = m; glowing(F, f, z, glow, halo); return x0, x1
# The painted names of the other two hundred shops are set in letters cut out of three of these boards (src/world/districts/glasshouse-shops.ts, table CUT). So on SLURP STATION, GRIP HAPPENS and
# TILT CITY every letter has a fixed box: foot and height of the line, how far it leans, and left and right edge of each letter at its foot, in metres. Do not move them; the board behind stays plain.
BOARDS = {
 'SLURP STATION': (3.14, .48, .12, ((1.54, 1.775), (1.805, 2.0), (2.015, 2.255), (2.275, 2.52), (2.54, 2.78), (2.93, 3.155), (3.17, 3.38), (3.395, 3.645), (3.655, 3.865), (3.88, 3.97), (3.985, 4.23), (4.255, 4.50))),
 'GRIP HAPPENS': (3.12, .52, .14, ((1.265, 1.52), (1.55, 1.805), (1.825, 1.925), (1.955, 2.21), (2.375, 2.625), (2.655, 2.92), (2.945, 3.20), (3.225, 3.48), (3.5, 3.712), (3.74, 3.99), (4.04, 4.29))),
 'TILT CITY': (3.10, .56, .16, ((1.415, 1.665), (1.69, 1.80), (1.83, 2.05), (2.065, 2.315), (2.42, 2.705), (2.75, 2.86), (2.88, 3.11), (3.125, 3.40))),
}
def board(F, txt, halo=.12):
    """the name, letter by letter in its boxes"""
    y0, h, lean, X = BOARDS[txt]; P = F.ppm; k = 2; H, W = round(h * P * k), F.shape[1] * k; f = np.zeros((H, W))
    for c, (a, b) in zip(txt.replace(' ', ''), X): m = resize(text_mask(c, 'ar800n'), round((b - a) * P * k), H); q = round(a * P * k); f[:, q:q + m.shape[1]] = m
    yy, xx = np.mgrid[0:H, 0:W].astype(float); f = down(ndi.map_coordinates(f, [yy, xx - lean * (H - 1 - yy)], order=1, mode='constant')[:H // k * k], k); g = np.zeros(F.shape); q = F.at(0, y0, F.m, y0 + h); n = min(q[0].stop - q[0].start, f.shape[0]); g[q[0].start:q[0].start + n] = f[:n]; glowing(F, g, .045, 1.0, halo)
def glowing(F, f, z, glow, halo):
    soft = blur(f, .07 * F.ppm) + .6 * blur(f, .02 * F.ppm); F.b = np.maximum(F.b, sat(soft) * halo); F.b = mix(F.b, glow, f); F.h += z * f; F.g *= 1 - f; F.tone = mix(F.tone, .92, f); F.a = mix(F.a, .3, f); F.pic = mix(F.pic, .5, f[..., None]); F.gl = np.maximum(F.gl, f)
def shopfront(name, seed, wall='ph_sandstone_blocks_04', bars=(1.68, 3.0, 4.32), door=None, plinth=.24, dark=.34, expo=.30, transom=2.42, paint=.36):
    """6 x 4 m. Stone piers, thin dark metal frame, one big window with the photographed shop behind it, a board for the name. Returns the unfinished front"""
    F = Front(6, 4, 2048); r = np.random.default_rng(seed); FR = dict(g=.10, tone=.17, a=.5, ro=.38); F.rect(0, 0, 6, 4, z=0, tone=.5, wall=1); F.rect(0, 0, 6, .15, z=.03, tone=.34, wall=1)
    P = np.load(f'{CACHE}/shop_{name}.npy').astype(float); L = np.maximum(lum(P), 1e-6); y = L[round(P.shape[0] * .28):round(P.shape[0] * .93), round(P.shape[1] * .08):round(P.shape[1] * .92)]; k = expo / np.exp(np.log(y).mean()); q = L * k; q = q / (1 + np.maximum(0, q - .45) * 1.3); q = np.minimum(q ** .92, .70); c = P / L[..., None]; c = mix(1.0, c, .9); c = c / np.maximum(1, c.max(-1, keepdims=True) / 2.0)
    x0, x1, y0, y1 = .38, 5.62, plinth, 2.92; F.rect(x0 - .03, .15, x1 + .03, y1 + .03, z=-.16, tone=.2, wall=0, a=.3); z = F.at(x0, y0, x1, y1); F.rect(x0, y0, x1, y1, z=-.20, tone=.15, wall=0, a=.94, ro=.05, b=1, glass=1); Q = resample_free(np.dstack([q, q, q]), 2048, F.shape[0])[..., 0]; C = resample_free(c, 2048, F.shape[0]); F.b[z] = Q[z]; F.pic[z] = C[z] * .5; F.tone[z] = .045 + .22 * Q[z]
    if plinth > .2: F.rect(x0, .15, x1, plinth, z=-.02, bev=.012, **{**FR, 'g': .35, 'tone': .24})
    F.frame(x0 - .03, plinth - .02, x1 + .03, y1 + .03, .055, z=-.06, bev=.012, **FR)
    for x in bars: F.rect(x - .026, y0, x + .026, y1, z=-.08, bev=.01, **FR)
    if transom: F.rect(x0, transom - .022, x1, transom + .022, z=-.08, bev=.01, **FR)
    ex = [x0, *bars, x1]
    for i, (a, b) in enumerate(zip(ex, ex[1:])): F.panes.append((F.at(a, y0, b, y1), 900 + seed * 10 + i))
    if door is not None: a, b, transom = ex[door], ex[door + 1], transom or y1; F.frame(a + .03, .15, b - .03, transom - .02, .07, z=-.05, bev=.012, **FR); F.rect(a + .10, .15, b - .10, .30, z=-.05, bev=.01, **FR); F.rod(a + .16, .85, a + .195, 1.95, .02, g=0, tone=.75, a=.8, ro=.22)
    # board for the name, cornice
    F.rect(.18, 2.98, 5.82, 3.74, z=.10, g=.92, tone=paint, a=.45, ro=.40, bev=.02); F.rect(.18, 3.74, 5.82, 3.80, z=.18, bev=.015, **FR); F.rect(0, 3.80, 6, 4.0, z=.10, tone=.56, wall=1, bev=.02); F.rect(.36, 2.955, 5.64, 2.985, z=.0, g=0, tone=.6, b=.55, wall=0)
    for x in (.0, 5.82): F.rect(x, 0, x + .18, 3.80, z=.05, tone=.52, wall=1, bev=.01)
    F.wm = wall; F.sd = seed; return F
def dressed(F, **k): M = wallmat(F, F.wm, F.sd, k=.6); F.dress(M); return F.done(ao=(.03, .09, .25), dirt=.12, seed=F.sd, share=False, **k)
def noodle():
    """SLURP STATION, a long bar under copper lamps"""
    F = shopfront('noodle', 3, bars=(1.40, 2.42, 4.02), door=1, expo=.17, transom=None)
    board(F, 'SLURP STATION'); return dressed(F)
def arcade():
    """TILT CITY ARCADE"""
    F = shopfront('arcade', 4, 'ph_concrete_floor_worn_001', bars=(2.05, 3.95), door=1, expo=.10, paint=.272); F.rect(.24, 3.0, 5.76, 3.016, z=.12, b=.95, g=.6, tone=.8, wall=0); F.rect(.24, 3.715, 5.76, 3.731, z=.12, b=.95, g=.6, tone=.8, wall=0); board(F, 'TILT CITY'); sign(F, 'ARCADE', 3.80, 3.16, 5.40, 3.44, 'ar500w', slant=.16); return dressed(F)
def garage():
    """GRIP HAPPENS TYRES. The roller door is half up, an office door beside it"""
    F = shopfront('garage', 5, 'ph_painted_plaster_wall', bars=(4.32,), door=1, plinth=.15, expo=.26, transom=2.30, paint=.324); z = F.at(.38, 2.32, 4.29, 2.95); yy = F.xy()[1][z]; f = (yy / .09) % 1; F.h[z] = -.10 + .012 * np.sqrt(sat(1 - ((f - .5) / .5) ** 2)); F.tone[z] = .5 * (.7 + .4 * ss(0, .3, f)); F.g[z] = .75; F.b[z] = 0; F.gl[z] = 0; F.a[z] = .35; F.ro[z] = .45; F.rect(.38, 2.24, 4.29, 2.34, z=-.06, g=.3, tone=.3, a=.4, ro=.45, bev=.015)
    board(F, 'GRIP HAPPENS'); sign(F, 'TYRES', 4.52, 3.16, 5.50, 3.40, 'ar500w', slant=.14); return dressed(F)
def store():
    """NITE OWL, always open, sorry"""
    F = shopfront('store', 6, bars=(1.72, 3.0, 4.28), door=2, expo=.24); F.rect(.18, 2.98, 5.82, 3.06, z=.11, g=0, tone=.85, a=.3); F.rect(.18, 3.66, 5.82, 3.74, z=.11, g=0, tone=.85, a=.3); sign(F, 'NITE OWL', 1.42, 3.20, 3.95, 3.52, 'ar900w'); sign(F, 'OPEN. SORRY.', 4.20, 3.29, 5.45, 3.44, 'ar500w')
    q = [(.92 + .15 * np.cos(t), 3.36 + .15 * np.sin(t)) for t in (0,)]; x, y = F.xy()
    for cx in (.80, 1.10): d = np.hypot(x - cx, y - 3.36); f = ss(.125, .118, d) * ss(.080, .087, d) + ss(.040, .034, np.hypot(x - cx - .02 * (1 if cx < 1 else -1), y - 3.36)); F.b = np.maximum(F.b, f); F.tone = mix(F.tone, .9, f); F.g *= 1 - f; F.h += .04 * f; F.gl = np.maximum(F.gl, f); F.pic = mix(F.pic, .5, f[..., None])
    return dressed(F)
