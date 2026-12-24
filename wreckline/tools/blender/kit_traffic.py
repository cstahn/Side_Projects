"""TOTAL LOSS CLUB: what makes a traffic car look like a real car, in few triangles. Shared by car_sedan, car_taxi, car_hatch, car_van, car_bus and the lorries.
  open_wheel   tyre, bright lip, dark barrel, five or six open spokes with sloping flanks, brake disc and caliper behind them        about 560 triangles
  driver       the crash-test dummy at the wheel, on the left seat only                                                             about 190
  chair        dark seat with bolsters and a head rest                                                                              about 90
  helm         steering wheel                                                                                                       about 60
  belly        what a car shows when it lies on its back: pressed floor, tunnel with the exhaust line, silencer, tank, subframes, arms, axles   about 420
  trim         a line of dark chrome round the side windows
  number       number plate with big letters. They are of the kind GLOW with no glow: those are never thinned out (tools/car-mids.mjs), so the plate can still be read from far away
Everything takes a Car of kit_b (tri, cap, grid, tube, turn, box); Soup is the same for a body of kit_a.   Space: x right, y up, front -z, metres."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wl import *
import numpy as np
import kit_b as KB
import dummy
F = lambda x: np.asarray(x, float)
unit, lerp = KB.unit, KB.lerp

RIMG = Style('#a4a8ad', MATTE, .80); LIPG = Style('#c3c6ca', METAL, .78); BARREL = Style('#131416', METAL, .35); TYRE = Style('#262627', RUBBER, .2, 0); WALL = Style('#2b2b2d', RUBBER, .34, 1.0); VOID = Style('#060607', MATTE, .1)
STEELR = Style('#8f9296', DISC_K, .7); HUBC = Style('#1a1b1e', MATTE, .7); CALIPER = Style('#3b3e42', MATTE, .5)
FLOORA, FLOORB, SWAGE = Style('#3f4247', MATTE, .30), Style('#2b2d31', MATTE, .28), Style('#5a5e64', MATTE, .36); SHIELD = Style('#8a8d91', METAL, .45); PIPEG = Style('#8d8478', METAL, .45); CASTG = Style('#74787d', METAL, .42); ARM = Style('#1d1e21', MATTE, .45); TANKP = Style('#1a1b1d', MATTE, .5); STRAP = Style('#9a9da1', METAL, .5); SPRING = Style('#6d2a22', MATTE, .5)
SEAT = Style('#1c1d21', CABIN_K, .30); SEATM = Style('#25272c', CABIN_K, .22); HELM = Style('#141519', CABIN_K, .4)

class Soup(KB.Car):
    """A plain kit_b Car used as a bag of triangles: draw into it with everything of this file, then hand each batch on with .out(fn)."""
    def __init__(c, name='soup', lo=False, **k): super().__init__(name, lo, mid=True, **dict(dict(track=1.5, r=.33, r2=.33, zF=-1.2, zR=1.2), **k))
    def out(c, fn):
        """fn(P, N, style, part, mirror) for every batch; P, N: (n, 3, 3)."""
        for P, N, st, part, mir, col in c.bag: fn(P, N, st, part, mir)

# ====================================================================== wheels
def open_wheel(c, front=True, R=.245, w=.225, spokes=5, twin=(0, 0), sw=(.060, .044), dish=.034, deep=.032, face=None, lip=None, edge=None, disc=.62, seg=20, cap=HUBC, part=None, wave=0.0, cal=CALIPER, ring=True, far=(8, 5)):
    """One pair of wheels (right one drawn). R: rim radius, w: tyre width; spokes: how many, twin: half the angle between the two blades of a spoke at hub and rim (degrees; 0 = one blade);
    sw: width at hub and rim, dish: how much deeper the hub lies than the rim, deep: thickness; face, lip, edge: colour of the front, of the outer ring, of the flanks (diamond cut wheels: dark flanks); wave: degrees the spokes lean; far: corners and spokes of the _lo wheel."""
    r = c.r if front else c.r2; z = c.zF if front else c.zR; pn = 'wheelFR' if front else 'wheelRR'; part = pn if part is None else part; O = F((c.tx, r, z)); c.piv[pn] = [c.tx, r, z]; c.piv[pn[:-1]+'L'] = [-c.tx, r, z]; h = w/2; a0 = math.pi/2; face = face or RIMG; lip = lip or LIPG; edge = edge or face
    if c.lo:
        c.turn([(h*.98, R), (h*.9, r), (-h*.9, r)], far[0], [WALL, TYRE], part, O, a0=a0); c.turn([(h*.70, 0), (h*.98, R)], far[0], Style('#1c1d20', MATTE, .45), part, O, a0=a0); n = min(spokes, far[1])
        for i in range(n): a = 2*math.pi*i/n+a0; e = F((0, math.cos(a), -math.sin(a))); u = F((0, math.sin(a), math.cos(a))); c.cap(O+np.stack([F((h*.84+.012*(q > 0), 0, 0))+e*b*R*.13+u*R*q for q, b in ((0, -1), (0, 1), (.98, 1), (.98, -1))][0:4]), (1, 0, 0), tint(face, MATTE), part)
        return
    g = lambda a: lerp(R, r, a); xr = h*.90
    c.turn([(xr, R-.002), (h*1.03, g(.36)), (h*.99, g(.76)), (h*.80, g(.985)), (h*.55, r), (-h*.88, r*.985)], seg, [WALL, WALL, WALL, TYRE, TYRE], part, O, ang=60, a0=a0); c.turn([(-h*.88, r*.985), (-h*.95, R)], seg//2, TYRE, part, O, a0=a0)
    c.turn([(xr+.002, R-.001), (xr+.005, R-.011), (xr-.020, R-.022)], seg, lip, part, O, flip=True, ang=30, a0=a0); c.turn([(xr-.020, R-.022), (-h*.62, R-.030)], seg//2, BARREL, part, O, flip=True, ang=30, a0=a0); b = 2*math.pi*np.arange(seg//2)/(seg//2)+a0; c.cap(O+np.stack([0*b-h*.62, np.sin(b)*(R-.030), np.cos(b)*(R-.030)], -1), (1, 0, 0), VOID, part)
    xh = xr-.006-dish; rh = .062; t = F([0, .45, 1])
    for i in range(spokes):
        for sd in ((-1, 1) if twin[0] or twin[1] else (0,)):
            a = 2*math.pi*i/spokes+a0+sd*np.radians(lerp(twin[0], twin[1], t))+np.radians(wave)*t; q = lerp(rh*.72, R-.014, t); x = xh+(xr-.010-xh)*t**1.7; wd = lerp(sw[0], sw[1], t)*.5; e = np.stack([0*a, np.cos(a), -np.sin(a)], -1); u = np.stack([0*a, np.sin(a), np.cos(a)], -1); C = O+u*q[:, None]+F((1, 0, 0))*x[:, None]
            G = np.stack([C+e*(wd*o)[:, None]+F((d, 0, 0)) for o, d in ((-1.06, -deep), (-1, -.007), (-.55, 0), (.55, 0), (1, -.007), (1.06, -deep))], 1); c.grid(G[:, 1:5], face, part, 22, look=(1, 0, 0)); [c.grid(G[::2, k:k+2], edge, part, 22, look=e.mean(0)*s) for k, s in ((0, -1), (4, 1))]
    c.turn([(xh-.030, rh*1.05), (xh, rh), (xh+.004, rh*.56)], 10, [edge, face], part, O, flip=True, ang=30); b = 2*math.pi*np.arange(8)/8; q = lambda k, x: O+np.stack([0*b+x, np.sin(b)*rh*k, np.cos(b)*rh*k], -1); c.grid(np.stack([q(.60, xh+.003), q(.50, xh+.010)]), cap, part, 20, wv=True); c.cap(q(.50, xh+.010), (1, 0, 0), cap, part)
    if ring:
        xd = xr-.092; D = R*disc; c.turn([(xd-.014, D), (xd, D*.985), (xd, D*.56), (xd+.030, D*.46)], 13, [CASTG, STEELR, CASTG], part, O, flip=True, ang=30)
        if cal: b = math.radians(20 if front else 160); s_, k_ = math.sin(b), math.cos(b); u = F((0, s_, k_)); e = F((0, k_, -s_)); G = [[O+F((xd+dx, 0, 0))+u*D*q+e*D*v for dx, q in ((-.01, .70), (.030, .70), (.030, 1.04), (-.01, 1.08))] for v in (-.42, .42)]; c.grid(F(G), cal, 'shell', 30); [c.cap(G[i], e*s, cal, 'shell') for i, s in ((0, -1), (1, 1))]
    c.tube([O+F((x, 0, 0)) for x in (-.36, -h*.6)], .035, ARM, 'shell', 5)

# ====================================================================== the cabin
def driver(c, seat, wheel, s=.96, lean=20, suit='#30343b', helmet='#d6b23a', accent='#141417', part='shell', **k):
    """seat: middle of the cushion's top, wheel: middle of the steering wheel. In traffic he wears a yellow test helmet."""
    if c.lo: return
    L = dummy.parts(seat, wheel, lean=lean, s=s, suit=suit, helmet=helmet, accent=accent, lo=True, legs=False, **k); H = L[-2][0].reshape(6, 8, 3)
    for P, N, I, st in L[:-1]: c.tri(P[I], N[I], st, part, mirror=False)
    m = H[2:4].mean((0, 1)); V = H[2:4][:, [6, 7, 0, 1, 2]]; o = unit((V-m)*F((1, 0, 1))); c.grid(V+o*.006, Style('#07080a', MATTE, .97), part, 60, look=o[0, 2], mirror=False)      # the visor follows the facets of the helmet
def loft(c, x, secs, st, part='shell', mirror=False, ang=50):
    """Cushion through sections (y, z, half width, half thickness, tilt): an eight-sided ring at each."""
    G = []
    for y, z, w, t, a in secs: q = F([(-1, -.35), (-.72, -1), (.72, -1), (1, -.35), (1, .35), (.72, 1), (-.72, 1), (-1, .35)]); sa, ca = math.sin(a), math.cos(a); G.append([(x+u*w, y+v*t*ca, z+v*t*sa) for u, v in q])
    G = F(G); c.grid(G, st, part, ang, wv=True, mirror=mirror); d = unit(G[-1].mean(0)-G[-2].mean(0)); c.cap(G[-1], d, st, part, mirror); d = unit(G[0].mean(0)-G[1].mean(0)); c.cap(G[0], d, st, part, mirror)
def chair(c, x, y, z, h=.62, w=.24, lean=.36, st=SEAT, mirror=True, part='shell', back=True):
    """Front seat. (x, y, z): front middle of the cushion, underside."""
    if c.lo: return
    loft(c, x, [(y+.07, z, w*.92, .055, math.pi/2), (y+.09, z+.44, w, .075, math.pi/2)], st, part, mirror); s, k = math.sin(lean), math.cos(lean); q = lambda l: (y+.10+k*l, z+.48+s*l)
    if back: loft(c, x, [(*q(0), w, .070, -lean+math.pi/2*1), (*q(h*.55), w*1.02, .075, -lean+math.pi/2), (*q(h*.86), w*.70, .055, -lean+math.pi/2)], st, part, mirror); loft(c, x, [(*q(h*.93), .105, .040, -lean+math.pi/2), (*q(h*1.20), .100, .040, -lean+math.pi/2)], SEATM, part, mirror)
def bench(c, y, z, w=.60, h=.52, lean=.34, heads=(.32,), st=SEAT, part='shell'):
    """Rear seat right across the car, head rests at +-x."""
    if c.lo: return
    c.box((0, y+.02, z), (w, y+.15, z+.46), st, part); s, k = math.sin(lean), math.cos(lean); G = F([[(x, y+.12, z+.36), (x, y+.12+h*k, z+.36+h*s), (x, y+.12+h*k, z+.48+h*s), (x, y+.12, z+.50)] for x in (0, w)]); c.grid(G, st, part, 30, wv=True); c.cap(G[1], (1, 0, 0), st, part)
    for x in heads: q = lambda l: (y+.12+k*l, z+.44+s*l); loft(c, x, [(*q(h*1.02), .125, .040, -lean+math.pi/2), (*q(h*1.27), .115, .036, -lean+math.pi/2)], SEATM, part, True)
def helm(c, x, y, z, r=.178, tilt=22, st=HELM, part='shell'):
    """Steering wheel round (x, y, z), its top leaning away from the driver."""
    if c.lo: return
    t = math.radians(tilt); U = F((0, math.cos(t), -math.sin(t))); A = F((0, math.sin(t), math.cos(t))); a = np.linspace(0, 2*math.pi, 12, endpoint=False); d = F((1, 0, 0))[None]*np.cos(a)[:, None]+U[None]*np.sin(a)[:, None]; O = F((x, y, z)); G = np.stack([O+d*(r+e)+A*f for e, f in ((.015, 0), (-.010, .012), (-.010, -.012))], 1); c.grid(G, st, part, 95, wu=True, wv=True, mirror=False)
    for k in (0, 6, 9): c.cap([O+d[k]*r*.98+np.cross(d[k], A)*.016, O+d[k]*r*.98-np.cross(d[k], A)*.016, O+d[k]*.03-np.cross(d[k], A)*.026, O+d[k]*.03+np.cross(d[k], A)*.026], A, st, part, False)
    c.cap([O+d[k]*.058+A*.010 for k in range(0, 12, 2)], A, SEATM, part, False); c.tube([O-A*.02, O-A*.17], .026, st, part, 5, mirror=False)

# ====================================================================== under the floor
def _q(c, x0, x1, z0, z1, h0, h1, st, part='shell', mirror=True): c.grid(F([[(x0, h0, z0), (x0, h1, z1)], [(x1, h0, z0), (x1, h1, z1)]]), st, part, look=(0, -1, 0), mirror=mirror)
def swage(c, x0, x1, z0, z1, y, st=SWAGE, d=.014, along='z', mirror=True):
    """A pressed rib that hangs d below the sheet at height y, with sloping flanks: it shows a light and a dark side in every light."""
    if along == 'z': G = F([[(x0, y-.0005, z), (lerp(x0, x1, .28), y-d, z), (lerp(x0, x1, .72), y-d, z), (x1, y-.0005, z)] for z in (z0, z1)])
    else: G = F([[(x, y-.0005, z0), (x, y-d, lerp(z0, z1, .28)), (x, y-d, lerp(z0, z1, .72)), (x, y-.0005, z1)] for x in (x0, x1)])
    c.grid(G, st, 'shell', 20, look=(0, -1, 0), mirror=mirror)
def belly(c, y, w, zF, zR, rF, rR, nose, tail, tracks=.74, tunnel=.15, inner=.54, axle=None, exhaust=True, tank=True, pipe_x=.40, tail_y=.36):
    """The underside. y: height of the floor, w: its half width between the wheels; zF, zR, rF, rR: axles and arch radii; nose, tail: z where the bumpers begin; tracks: x of the wheels' inner face; inner: half width between the wheel houses."""
    a, b = zF+rF+.02, zR-rR-.03; ax = axle or .30
    if c.lo: return _q(c, 0, inner, nose, b, y, y, FLOORB), _q(c, 0, inner, b, tail, tail_y, tail_y, FLOORB), _q(c, inner, w, a, b, y, y, FLOORA)      # as deep as in the near body: it throws the shadow for it
    # front: a tray with slots under the engine, a bright subframe behind it, arms, steering rod
    _q(c, 0, inner+.10, nose, zF-rF+.02, y+.02, y, FLOORB); _q(c, 0, inner, zF-rF+.02, a, y, y, FLOORB)
    for z in (nose+.16, nose+.28): c.cap([(.08, y+.004, z), (inner-.08, y+.004, z), (inner-.08, y-.003, z+.045), (.08, y-.003, z+.045)], (0, -1, .2), VOID, 'shell')
    c.box((0, y-.030, zF+.02), (inner-.02, y+.02, zF+.13), CASTG, 'shell', taper=(1, .8)); c.box((inner-.16, y-.022, zF-.22), (inner-.09, y+.01, zF+.04), CASTG, 'shell')
    for z in (-.14, .10): c.tube([(inner-.14, y+.02, zF+z), (tracks, ax-.06, zF+z*.15)], .022, ARM, 'shell', 4)
    # floor: two sheets a side with pressed ribs, cross member, jacking rails
    _q(c, tunnel, w, a, b, y, y, FLOORA); m = lerp(a, b, .48)
    for x0, x1 in ((tunnel+.07, tunnel+.15), (lerp(tunnel, w, .60), lerp(tunnel, w, .60)+.08)): swage(c, x0, x1, a+.10, m-.05, y); swage(c, x0, x1, m+.09, b-.08, y)
    swage(c, tunnel+.01, w-.02, m-.02, m+.06, y, FLOORB, .020, 'x'); c.box((w-.055, y-.028, a+.05), (w-.015, y+.01, b-.05), FLOORB, 'shell')
    # tunnel: bright heat shield above the exhaust line
    c.grid(F([[(0, y+.075, z), (tunnel*.72, y+.070, z), (tunnel, y, z)] for z in (a-.02, b)]), SHIELD if exhaust else FLOORB, 'shell', 60, look=(0, -1, 0))
    if exhaust:
        c.tube([(0, y+.03, a-.10), (.02, y+.026, a+.25), (.02, y+.026, b-.10), (.10, y+.06, b+.08)], .029, PIPEG, 'shell', 6, mirror=False); c.turn([(m-.32, .030), (m-.27, .062), (m-.02, .062), (m+.03, .030)][::-1], 7, PIPEG, 'shell', (.02, y+.028, 0), 'z', mirror=False, ang=50)
    # behind: well above the axle, tank ahead of it, beam, coil springs, silencer
    _q(c, 0, inner, b, tail, tail_y, tail_y, VOID); c.grid(F([[(0, y, b), (0, tail_y+.002, b)], [(w, y, b), (w, tail_y+.002, b)]]), FLOORB, 'shell', look=(0, 0, 1))
    if tank: c.box((-inner+.04, y-.006, b-.30), (inner-.04, y+.10, b+.05), TANKP, 'shell', .030, mirror=False, taper=(1.0, .96)); [c.box((x-.016, y-.012, b-.305), (x+.016, y-.004, b+.055), STRAP, 'shell') for x in (inner*.55,)]
    c.tube([(0, ax-.04, zR), (tracks, ax-.02, zR)], .034, CASTG, 'shell', 5); c.turn([(zR-.12, .02), (zR-.07, .095), (zR+.07, .095), (zR+.13, .02)][::-1], 8, CASTG, 'shell', (0, ax-.02, 0), 'z', mirror=False, ang=50)
    for z in (-.20,): c.tube([(inner-.12, y+.05, zR+z-.10), (tracks-.04, ax-.08, zR)], .022, ARM, 'shell', 4)
    c.turn([(ax-.01, .050), (tail_y+.02, .050)][::-1], 7, SPRING, 'shell', (inner-.07, 0, zR+.02), 'y', ang=60)
    if exhaust and tail-zR > .30: c.box((-.02, tail_y-.155, zR+.17), (inner-.10, tail_y-.03, tail-.02), PIPEG, 'shell', .035, mirror=False, taper=(.94, .94)); c.tube([(.10, y+.06, b+.08), (.16, ax-.13, zR-.10), (.20, tail_y-.09, zR+.18)], .027, PIPEG, 'shell', 6, mirror=False)

# ====================================================================== outside
GROOVE = dict(off=.0030, r=.0062)      # half the gap and the width of its rounded lip, metres: a shut line of traffic is a groove with a lit and a dark edge, not a drawn line
REDC = Style('#c0140f', TAIL, .7, .16); CHROMED = Style('#aeb2b7', METAL, .82); PLATE = Style('#e4e7ea', MATTE, .5); INKG = Style('#101114', GLOW, .5, 0.0)
def number(c, text, at, w=.50, h=.125, face=1, part='bumperR', frame=Style('#141517', MATTE, .5), high=.64, nx=5):
    """Plate in a dark frame. at: middle of its front; face: 1 looks back, -1 looks forward."""
    x, y, z = at; q = lambda a, b, d: [(x+i*a/2, y+j*b/2, z+face*d) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    if c.lo: return c.cap(q(w, h, 0), (0, 0, face), PLATE, part, False)
    A, B = F(q(w+.022, h+.020, -.012)), F(q(w+.016, h+.014, .002)); c.grid(np.stack([A, B]), frame, part, 20, wv=True, mirror=False); xs = np.linspace(-w/2, w/2, nx+1); G = np.stack([np.stack([x+xs, 0*xs+y+j*h/2, 0*xs+z+face*.003], -1) for j in (-1, 1)]); c.cap(B, (0, 0, face), frame, part, False); c.grid(G, PLATE, part, look=(0, 0, face), mirror=False)
    KB.letters(c, text, h*high, (x, y, z+face*.0044), INKG, part, right=(face, 0, 0), space=1.08, fit=w*.90, bold=.012, res=2)
def tint(st, kind): return Style('#%02x%02x%02x' % tuple(int(v) for v in st.col), kind, min(st.gloss, .55), 0)
def hand_over(soup, c):
    """Everything in a Soup into a Car of kit_a: parts, pivots, mirrored halves."""
    old = c.p, c.sides, c.mat; c.mat = None
    for k, v in soup.piv.items(): c.piv[k] = v
    for P, N, st, part, mir, col in soup.bag:
        c.p = part; c.sides = (1, -1) if mir else (1,)
        for p, n in zip(P.tolist(), N.tolist()): c.tri(p, n, st)
    c.p, c.sides, c.mat = old; soup.bag = []
