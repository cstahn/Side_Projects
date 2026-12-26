"""TOTAL LOSS CLUB, kit_b: what is seen from behind and from below. For car_rivet, car_meter, car_sedan and car_taxi; every car of kit_b can use it (from kit_b_rear import *).
The chase camera stands 1.95 m high and 5.7 m behind the middle of the car. For it:
  diffuser   dark channel low in the middle, with fins, end plates and a lower lip; beside it the body ends high, so that the tyres are seen
  tips       exhaust pipes: brushed grey tube, a flat lip 9 mm wide, 13 cm of soot inside
  underside  a floor in three greys with tunnel, exhaust line, gearbox, axle and arms: for jumps and roll-overs
  door_panel what a door shows when it hangs open: two colours, arm rest, handle, speaker
  glow_line  points along the lit lamps for the game (meta tailLine and lampLine)"""
from kit_b import *

TRAY = Style('#3d3f44', MATTE, .34); TRAY2 = Style('#222327', MATTE, .30); RIB = Style('#585b61', MATTE, .40); PIPE = Style('#a2a4a8', METAL, .55); CAST = Style('#75787d', METAL, .45)
DIFF = Style('#1c1d20', MATTE, .45); FIN = Style('#33353a', MATTE, .62); TIP = Style('#85888c', METAL, .50); RIM = Style('#a3a6aa', METAL, .56); SOOT = Style('#0a0908', MATTE, .08)

def along(P, t):
    """Points at the shares t (0..1) of the length of a polyline."""
    P = F(P); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; return np.stack([np.interp(F(t)*d[-1], d, P[:, k]) for k in range(3)], -1)
def glow_line(c, key, P, n=7):
    """n points, evenly spread, along the lit graphics P (right half, from the middle of the car outwards), both sides together, from left to right. A line that reaches the middle runs across the whole car."""
    P = F(P); flip = F((-1, 1, 1))
    if P[0, 0] < .06: q = along(np.concatenate([P[::-1]*flip, P]), (np.arange(n)+.5)/n)
    else: q = along(P, (np.arange(n//2)+.5)/(n//2)); q = np.concatenate([q[::-1]*flip, q])
    c.meta[key] = [[round(float(v), 3) for v in p] for p in q]

def diffuser(c, w, z0, z1, y0, y1, fins=(.12, .24), lip=.158, plate_=True, part='bumperR', lipz=.0, st=DIFF, fin=FIN, reach=.075, high=None):
    """w: half width; the roof of the channel climbs from (z0, y0) to (z1, y1); fins: their x; lip: height of the lower lip (None: no lip); high: how far up the end plates reach (they hide the pipes from the side)."""
    x = np.linspace(0, w, (3 if c.mid else 5) if c.hi else 2); zm = lerp(z0, z1, .52); c.grid(np.stack([np.stack([x, 0*x+y, 0*x+z], -1) for z, y in ((z0, y0), (zm, lerp(y0, y1, .30)), (z1-.012, y1))]), st, part, 60, look=(0, -1, .3))
    low = lip if lip is not None else y0+.02
    def blade_(x, e, st):
        T = lambda q: F([(q, y0+.01, z0+.05), (q, lerp(y0, y1, .30), zm), (q, lerp(y0, y1, .82), lerp(z0, z1, .88)), (q, y1+.004, z1-.006)]); G = lambda q: F([(q, y0-.002, z0+.05), (q, lerp(y0, low, .55)-.003, zm), (q, low, z1-.030), (q, lerp(low, y1, .72), z1+.004)]); c.grid(np.stack([T(x-e), G(x-e), G(x+e), T(x+e)], 1), st, part, 30)
    if c.lo:      # far away: the end plates and one lip carry the shape
        if plate_: c.grid(F([[(w, y0, z0-.03), (w, high or y1, z0-.03)], [(w, low, z1), (w, high or y1, z1)]]), st, part, look=(1, 0, 0))
        return c.grid(F([[(a, low, z1-reach), (a, low+.02, z1)] for a in (0, w)]), fin, part, look=(0, .5, 1)) if lip is not None else None
    for q in fins if not c.mid else fins[-1:]: blade_(q, .0045, fin)
    if plate_: blade_(w-.006, .006, fin)
    if high: h = float(high); c.grid(F([[(w+e, y0+.005, z0-.03), (w+e, h, z0-.03)] if i == 0 else [(w+e, lerp(y0, y1, .30), zm), (w+e, h, zm)] if i == 1 else [(w+e, y1, z1-.012), (w+e, h, z1+.01)] for i in range(3) for e in (0,)]), st, part, look=(1, 0, 0))
    if lip is not None:      # a flat blade across the lower ends of the fins, with a lit upper edge
        t = np.linspace(0, 1, 3 if c.mid else 5); p = np.stack([t*w, 0*t+low-.008, z1-.03-.03*t**3+lipz], -1); c.sweep(p, (0, 0, 1), [(-reach, 0), (.030, 0), (.034, .004), (.032, .014), (.026, .018), (-reach, .012)], fin, part, ang=30)

def tips(c, spots, y, z, r=.056, part='shell', deep=.26, seg=16, sq=None):
    """Exhaust tips. spots: x; z: how far back they reach (number or function of x). sq = (half width, half height): flat pipes with round corners instead of round ones."""
    for x in spots:
        zz = float(z(x) if callable(z) else z); e = 1-.0092/(r if sq is None else sq[1]+.012); P = [(zz-deep, .88), (zz-.060, .97), (zz-.006, 1), (zz, .972), (zz, e), (zz-.007, e-.02), (zz-.135, e-.06)]; st = [CAST, TIP, TIP, RIM, RIM, SOOT]; c.meta.setdefault('exhaust', []); c.meta['exhaust'] += [[round(x, 3), y, round(zz+.018, 3)], [round(-x, 3), y, round(zz+.018, 3)]]
        if c.lo: P, st = [P[i] for i in (0, 2, 5)], [CAST, RIM]
        a = np.linspace(0, 2*math.pi, 6 if c.lo else seg, endpoint=False)+math.pi/8; ca, sa = np.cos(a), np.sin(a); k = 1 if sq is None else (np.abs(ca)**4+np.abs(sa)**4)**-.25; hx, hy = sq or (r, r); ring = lambda d, q: np.stack([x+ca*k*hx*q, y+sa*k*hy*q, 0*a+d], -1)
        for i, s in enumerate(st): m = 3 if c.hi else 1; c.grid(np.stack([ring(*P[i]), ring(*P[i+1])]), s, part, 60, wv=True, look=(0, 0, 1) if i == m else lambda p, g=1 if i < m else -1: (p-F((x, y, 0)))*[g, g, 0])
        c.cap(ring(P[-1][0], P[-1][1]*1.0), (0, 0, 1), SOOT, part)

def underside(c, s, y=.152, w=.82, inner=(.55, .55), tail=None, tunnel=.17):
    """Floor pan between the wheels in three greys. s: the car's shape (arches in s['A']); w: half width of the floor beside the cabin; tail: z where the diffuser takes over."""
    (zf, yf, rf), (zr, yr, rr) = s['A']; a, b = zf+rf+.02, zr-rr-.03; tail = tail or zr+.26; q = lambda x0, x1, z0, z1, h0, h1, st: c.grid(F([[(x0, h0, z0), (x0, h1, z1)], [(x1, h0, z0), (x1, h1, z1)]]), st, 'shell', look=(0, -1, 0))
    if c.lo: return q(0, .56, zf-.62, tail, y, y, TRAY2), q(.54, w, a, b, y, y, TRAY)
    i0, i1 = inner; q(0, i0, zf-rf+.02, a, y, y, TRAY2); q(0, .70, zf-.70, zf-rf+.02, y+.012, y, TRAY); q(tunnel, w, a, b, y, y, TRAY); q(0, tunnel, a, b, y+.055, y+.055, BLACK); c.grid(F([[(tunnel, y, a), (tunnel, y, b)], [(tunnel, y+.055, a), (tunnel, y+.055, b)]]), TRAY2, 'shell', look=(-1, 0, 0))
    q(0, i1, b, tail, .36, .36, BLACK); c.grid(F([[(0, y, b), (0, .362, b)], [(w, y, b), (w, .362, b)]]), TRAY2, 'shell', look=(0, 0, 1))      # over the rear axle
    if c.mid: return q(tunnel+.10, w-.12, a+.10, b-.10, y-.004, y-.004, RIB), c.box((0, .20, zr-.13), (.14, .33, zr+.13), CAST, 'shell'), c.tube([(.12, .24, zr-.03), (.62, .27, zr)], .030, CAST, 'shell', 4)
    for x0, x1 in ((.27, .295), (.50, .525), (.73, .755)): q(x0, x1, a+.06, b-.06, y-.004, y-.004, RIB)      # pressed ribs
    for z in (lerp(a, b, .30), lerp(a, b, .66)): c.box((tunnel-.005, y-.012, z), (w-.05, y-.001, z+.045), TRAY2, 'shell')      # cross bars
    c.box((0, y+.008, a+.02), (.125, y+.075, a+.44), CAST, 'shell'); c.tube([(.060, y+.026, a+.42), (.062, y+.024, lerp(a, b, .6)), (.065, y+.030, b-.02), (.20, .235, b+.10), (.33, .265, zr-.10), (.36, .285, zr+.16), (.36, .30, tail+.10)], [.030]*3+[.032]*4, PIPE, 'shell', 7)
    c.box((0, y-.004, zf-.05), (.50, y+.03, zf+.06), CAST, 'shell'); c.box((0, .205, zr-.15), (.135, .345, zr+.13), CAST, 'shell')
    for z in (-.21, .20): c.tube([(.10, .225, zr+z), (.60, .245, zr+z*.25)], .020, RIB, 'shell', 5)
    c.tube([(.10, .27, zr), (.60, .30, zr)], .030, IRON, 'shell', 6)

@inner
def door_panel(c, sk, z0, z1, y0=.60, inset=.055, part='doorR', st=None, low=None):
    """Arm rest, handle, speaker and a pocket on the inner skin of the right front door (the skin itself gets its two colours with panel(card=...)). z0..z1: front and rear end of the arm rest, y0 its height."""
    if c.lo: return
    st = st or Style('#74767c', CABIN_K, .3); X = lambda z, y: sk.P(*sk.at_side(z, y).T)[:, 0]-inset; n = 4 if c.mid else 6; z = np.linspace(z0, z1, n); t = np.linspace(0, 1, n); x = X(z, 0*z+y0); y = y0+.018*np.sin(t*2.6); d = .062*np.clip(np.sin((.10+.80*t)*math.pi)*1.6, .2, 1)
    G = np.stack([np.stack([x+.012, y-.070, z], -1), np.stack([x-d*.75, y-.045, z], -1), np.stack([x-d, y-.006, z], -1), np.stack([x-d*.8, y+.012, z], -1), np.stack([x+.012, y+.014, z], -1)], 1); c.grid(G, st, part, 50, look=(-1, .3, 0)); c.cap(G[0], (0, 0, -1), st, part); c.cap(G[-1], (0, 0, 1), st, part)
    zs, ys = lerp(z0, z1, -.02), y0-.215; x0 = float(X(zs, ys)[0]); k = 8 if c.mid else 12
    for r0, r1, h0, h1, s_ in ((.092, .080, .002, .012, RIB), (.080, .0, .012, .006, Style('#0e0e10', MATTE, .3)))[c.mid:]: a = np.linspace(0, 2*math.pi, k, endpoint=False); e = lambda r, h: np.stack([0*a+x0-h, ys+r*np.sin(a), zs+r*np.cos(a)], -1); (c.grid(np.stack([e(r0, h0), e(r1, h1)]), s_, part, 40, wv=True, look=(-1, 0, 0)) if r1 else c.cap(e(r0, h0), (-1, 0, 0), s_, part))
    h = lerp(z0, z1, .24); x1 = float(X(h, y0+.13)[0]); c.box((x1-.030, y0+.118, h-.02), (x1-.012, y0+.140, h+.11), Style('#c4c7cb', METAL, .7), part)
