"""Four shopfronts, one 6 x 4 m unit per tile. R holds the unlit picture, G everything painted in the second colour (frames, fascia), B the lit inside."""
from wltex import *
from facades import plant, shelf, cat, chair
W, H = 6, 4

def neon(s, pts, w, b=1.0, halo=.32, r=None):
    """glowing tube with a soft halo in B"""
    L = Sheet(W, H, 1024, base=(0, 0, 0, 0)); L.line(pts, w, r=1); _glow(s, L, b, halo)
def _glow(s, L, b=1.0, halo=.32, rad=9):
    m = np.asarray(L.im[0], float); k = s.px // L.px; h = blur(m, rad); h = h / (h.max() + 1e-6) * halo; f = np.maximum(m * b, h); f = np.repeat(np.repeat(f, k, 0), k, 1); s.im[2].paste(Image.fromarray(np.maximum(np.asarray(s.im[2], float), f).astype(np.float32), 'F'))
def neontext(s, txt, x0, y0, x1, y1, face='anton', slant=0, b=1.0, halo=.35, track=0, outline=False):
    L = Sheet(W, H, 1024, base=(0, 0, 0, 0)); L.text(txt, x0, y0, x1, y1, face, slant, track, fit='keep', r=1)
    if outline: m = np.asarray(L.im[0], float); L.im[0] = Image.fromarray(np.maximum(dilate(m, 3) - dilate(m, 1), m * .25).astype(np.float32), 'F')
    _glow(s, L, b, halo)
def shade(s, x0, y0, x1, y1, f): s.mul(x0, y0, x1, y1, f, 'b')
def room(s, x0, y0, x1, y1, wall=.52, floor=.26, ceil=.70, horizon=.22):
    """simple one-point perspective box"""
    w, h = x1 - x0, y1 - y0; s.rect(x0, y0, x1, y1, r=.13, g=0, a=.75, b=wall); a, b, c, d = x0 + w * .16, x1 - w * .16, y0 + h * horizon, y1 - h * .20
    s.poly([(x0, y0), (x1, y0), (b, c), (a, c)], b=floor); s.poly([(x0, y1), (x1, y1), (b, d), (a, d)], b=ceil); s.poly([(x0, y0), (a, c), (a, d), (x0, y1)], b=wall * .72); s.poly([(x1, y0), (b, c), (b, d), (x1, y1)], b=wall * .80); return a, c, b, d
def frame(s, x0, y0, x1, y1, t=.09, tone=.52): s.rect(x0 - t, y0 - t, x1 + t, y0, r=tone * .8, g=1, b=0, a=.35); s.rect(x0 - t, y1, x1 + t, y1 + t, r=tone * 1.15, g=1, b=0, a=.35); s.rect(x0 - t, y0, x0, y1, r=tone * 1.1, g=1, b=0, a=.35); s.rect(x1, y0, x1 + t, y1, r=tone * .75, g=1, b=0, a=.35)
def bar(s, x0, y0, x1, y1, tone=.52, g=1, a=.35): s.rect(x0, y0, x1, y1, r=tone, g=g, b=0, a=a)
def shell(tone=.5):
    """piers left and right, plinth, cornice"""
    s = Sheet(W, H, base=(tone, 0, 0, .12)); s.rect(0, 0, W, .16, r=.30, a=.3); s.rect(0, .16, W, .19, r=.62); s.rect(0, 3.86, W, 4, r=.66); s.rect(0, 3.80, W, 3.86, r=.22); s.rect(0, 0, .05, 3.8, r=.30); s.rect(5.95, 0, 6, 3.8, r=.36)
    for x in (.05, 5.65): s.rect(x, .19, x + .30, 3.8, r=.56); s.rect(x, .19, x + .03, 3.8, r=.72); s.rect(x + .27, .19, x + .30, 3.8, r=.32); [s.rect(x + .03, z, x + .27, z + .02, r=.38) for z in (.95, 1.9, 2.85)]
    return s
def fascia(s, y0=3.02, y1=3.72, tone=.40, x0=.36, x1=5.64):
    s.rect(x0, y0, x1, y1, r=tone, g=.92, a=.4); s.rect(x0, y1 - .04, x1, y1, r=tone * 1.5, g=1); s.rect(x0, y0, x1, y0 + .05, r=tone * .5, g=1); s.rect(x0, y0 - .07, x1, y0, r=.12, a=.1)
def finish(s, seed, gl=.62):
    a = down(s.arr()); wall = 1 - ss(.5, .7, a[..., 3]); g = grain('ph_brushed_concrete', hp=10); st = equalise(fbm(seed, 6, 100, .5, stretch=(1, .03))); a[..., 0] = sharpen(a[..., 0], .5) + wall * g * .025; a[..., 0] *= 1 - .16 * wall * ss(.65, 1, st)
    a[..., 2] = sharpen(sat(a[..., 2]) ** 1.2, .6); a[..., 0] = np.clip(a[..., 0], .03, .97); return sat(a)

def bowl(s, x, y, k=1.0, b=.05, steam=True, lit=None):
    s.poly([(x - .16 * k, y + .15 * k), (x + .16 * k, y + .15 * k), (x + .09 * k, y), (x - .09 * k, y)], b=b if lit is None else lit); s.rect(x - .18 * k, y + .14 * k, x + .18 * k, y + .17 * k, b=b if lit is None else lit)
    if steam:
        for q in (-.07, .05): s.line([(x + q * k, y + .22 * k), (x + (q + .04) * k, y + .30 * k), (x + (q - .02) * k, y + .38 * k), (x + (q + .03) * k, y + .47 * k)], .022 * k, b=.92)

def noodle():
    s = shell(); x0, x1, y0, y1 = .46, 5.54, .92, 2.92; a, c, b, d = room(s, x0, y0, x1, y1, .60, .35, .62)
    # back wall: menu boards, shelves of bowls, pots, extractor hood
    for i in range(5): q = 1.42 + i * .64; s.rect(q, 2.06, q + .54, 2.44, b=.95); s.rect(q + .05, 2.10, q + .54 - .05, 2.40, b=.80); [s.rect(q + .08, 2.33 - .07 * k, q + .08 + (.36, .28, .33, .2)[(k + i) % 4], 2.355 - .07 * k, b=.18) for k in range(4)]
    s.rect(1.35, 1.88, 4.65, 1.93, b=.10); [bowl(s, q, 1.93, .75, .10, False) for q in np.arange(1.55, 4.6, .33)]
    for q, w, h in ((1.75, .46, .34), (2.45, .36, .44), (4.1, .5, .30)): s.rect(q - w / 2, 1.46, q + w / 2, 1.46 + h, b=.08); s.rect(q - w / 2 - .06, 1.46 + h - .1, q + w / 2 + .06, 1.46 + h - .06, b=.08); s.rect(q - .04, 1.46 + h, q + .04, 1.46 + h + .05, b=.08); [s.line([(q + e, 1.52 + h), (q + e + .05, 1.64 + h), (q + e - .01, 1.78 + h)], .035, b=.85) for e in (-.1, .06)]
    plant(s, np.random.default_rng(2), 5.12, 1.42, .75)
    # lanterns
    for i, q in enumerate((.98, 1.98, 3.0, 4.02, 5.02)):
        s.rect(q - .012, 2.72, q + .012, 2.92, b=.1); s.ellipse(q, 2.52, .27, .22, b=.55); s.ellipse(q, 2.52, .25, .205, b=1.0); [s.rect(q - .25, 2.52 + e, q + .25, 2.53 + e, b=.62) for e in (-.13, -.065, 0, .065, .13)]; s.rect(q - .09, 2.70, q + .09, 2.75, b=.08); s.rect(q - .09, 2.29, q + .09, 2.33, b=.08); s.line([(q, 2.3), (q, 2.16)], .03, b=.25)
    # counter with bowls and stools
    s.rect(x0, y0, x1, 1.36, b=.12, r=.20, a=.4); s.rect(x0, 1.36, x1, 1.46, b=.34, r=.4); s.rect(x0, 1.44, x1, 1.47, b=.75); [s.rect(q, y0, q + .05, 1.36, b=.06) for q in np.arange(.7, 5.5, .42)]
    [bowl(s, q, 1.47, 1.05, .05) for q in (1.15, 2.25, 3.4, 4.45)]; s.line([(2.18, 1.66), (2.52, 1.86)], .025, b=.05); s.line([(2.24, 1.66), (2.60, 1.82)], .025, b=.05); s.rect(2.86, 1.47, 2.95, 1.70, b=.05); s.rect(3.0, 1.47, 3.10, 1.62, b=.05); cat(s, 4.98, 1.47, .72)
    frame(s, x0, y0, x1, y1)
    # curtain strips over the opening, in the second colour with light leaking round them
    for i in range(6):
        q = x0 + .03 + i * .847; s.poly([(q, 2.92), (q + .80, 2.92), (q + .78 + .03 * (i % 2), 2.62), (q + .03, 2.60 + .02 * (i % 3))], r=.42 + .05 * (i % 2), g=1, b=.26, a=.1); s.rect(q + .80, 2.62, q + .815, 2.92, b=.7)
        if i % 2 == 0: s.ellipse(q + .40, 2.76, .10, .10, r=.8, g=0, b=.62)
        else: [s.line([(q + .24 + e, 2.70), (q + .31 + e, 2.80), (q + .38 + e, 2.70), (q + .45 + e, 2.80)], .03, r=.8, g=0, b=.6) for e in (.04,)]
    s.rect(.36, .19, 5.64, .83, r=.40, g=.75, a=.3); [s.rect(q, .24, q + .03, .78, r=.24) for q in np.arange(.5, 5.6, .30)]; [s.rect(q + .03, .24, q + .05, .78, r=.55) for q in np.arange(.5, 5.6, .30)]
    for q in (.95, 1.95, 2.95, 4.75):                                                                                                    # stools on the pavement
        s.ellipse(q, .98, .23, .07, r=.72, g=1, b=0, a=.4); s.rect(q - .23, .94, q + .23, .98, r=.42, g=1, b=0); s.rect(q - .035, .14, q + .035, .94, r=.60, g=0, b=0, a=.6); s.ellipse(q, .14, .17, .05, r=.5, b=0, a=.6); s.rect(q - .13, .44, q + .13, .475, r=.62, b=0)
    fascia(s, tone=.30); neontext(s, 'SLURP STATION', 1.38, 3.14, 4.72, 3.62, slant=.12)
    for q, f in ((.92, 1), (5.16, -1)):
        neon(s, [(q - .24, 3.42), (q + .24, 3.42), (q + .15, 3.17), (q - .15, 3.17), (q - .24, 3.42)], .045); neon(s, [(q - .04 * f, 3.44), (q + .22 * f, 3.66)], .03); neon(s, [(q + .05 * f, 3.44), (q + .28 * f, 3.60)], .03)
    return finish(s, 701)

def cabinet(s, x, y, k=1.0, pic=0, top='HI', dark=.04):
    w, h = .78 * k, 1.78 * k; s.poly([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], b=dark); s.rect(x + .05 * k, y + h - .28 * k, x + w - .05 * k, y + h - .05 * k, b=.92); s.text(top, x + .12 * k, y + h - .25 * k, x + w - .12 * k, y + h - .08 * k, b=.10)
    sx0, sx1, sy0, sy1 = x + .10 * k, x + w - .10 * k, y + .86 * k, y + 1.40 * k; s.rect(sx0, sy0, sx1, sy1, b=.22); X = lambda u: mix(sx0, sx1, u); Y = lambda v: mix(sy0, sy1, v)
    if pic == 0: [s.rect(X(.12 + .2 * i), Y(.66 + .14 * j), X(.24 + .2 * i), Y(.74 + .14 * j), b=.95) for i in range(4) for j in range(2)]; s.poly([(X(.5), Y(.24)), (X(.62), Y(.08)), (X(.38), Y(.08))], b=1); s.rect(X(.48), Y(.32), X(.52), Y(.50), b=1)                            # shooter
    if pic == 1: s.poly([(X(.05), Y(0)), (X(.95), Y(0)), (X(.56), Y(.55)), (X(.44), Y(.55))], b=.55); s.rect(X(0), Y(.55), X(1), Y(.58), b=.9); s.rect(X(.36), Y(.08), X(.64), Y(.24), b=1); s.rect(X(.49), Y(.26), X(.51), Y(.5), b=.95); s.ellipse(X(.72), Y(.78), .06 * k, b=1)            # racer
    if pic == 2: [s.rect(X(.08), Y(z), X(.92), Y(z + .05), b=.8) for z in (.12, .38, .64)]; s.rect(X(.2), Y(.17), X(.32), Y(.33), b=1); s.ellipse(X(.7), Y(.49), .04 * k, b=1); s.rect(X(.6), Y(.69), X(.8), Y(.92), b=.95)                                                       # platforms
    if pic == 3: s.rect(X(.05), Y(.3), X(.1), Y(.62), b=1); s.rect(X(.9), Y(.4), X(.95), Y(.72), b=1); s.rect(X(.46), Y(.52), X(.54), Y(.60), b=1); [s.rect(X(.49), Y(q), X(.51), Y(q + .06), b=.6) for q in np.arange(.03, .95, .13)]                                          # bat and ball
    s.poly([(x - .03 * k, y + .70 * k), (x + w + .03 * k, y + .70 * k), (x + w - .06 * k, y + .84 * k), (x + .06 * k, y + .84 * k)], b=.36); s.ellipse(x + .24 * k, y + .80 * k, .035 * k, b=.95); s.rect(x + .235 * k, y + .74 * k, x + .25 * k, y + .80 * k, b=.1); [s.ellipse(x + q * k, y + .77 * k, .028 * k, b=1) for q in (.46, .55, .64)]; s.rect(x + .28 * k, y + .30 * k, x + .50 * k, y + .50 * k, b=.16); [s.rect(x + q * k, y + .36 * k, x + (q + .03) * k, y + .44 * k, b=.9) for q in (.32, .42)]
def arcade():
    s = shell(.46); x0, x1, y0, y1 = .46, 5.54, .36, 2.92; room(s, x0, y0, x1, y1, .20, .16, .12, .25)
    for k in range(6):                                                                                                                     # chequered floor in perspective
        for j in range(3):
            if (k + j) % 2: v0, v1 = [y0 + .64 * (1 - 1 / (1 + .8 * q)) * 1.7 for q in (j, j + 1)]; f = lambda u, v: 3 + (u - 3) * (1 - .32 * (v - y0) / .55); u0, u1 = x0 + k * .847, x0 + (k + 1) * .847; s.poly([(f(u0, v0), v0), (f(u1, v0), v0), (f(u1, v1), v1), (f(u0, v1), v1)], b=.34)
    for q in np.linspace(.6, 5.4, 25): s.ellipse(q, 2.80, .045, b=1.0)
    s.rect(x0, 2.68, x1, 2.71, b=.5); [s.line([(q, 2.68), (q + .25, 2.05)], .03, b=.30) for q in np.arange(.6, 5.4, .5)]
    neontext(s, 'HIGH SCORE 999,999', 2.32, 2.40, 3.68, 2.56, 'bc9', b=.9, halo=.2)
    for i, q in enumerate((1.34, 2.02, 2.70, 3.38, 4.06)): cabinet(s, q, .82, .80, (i * 3 + 1) % 4, ('ZAP', 'GRR', 'POW', 'VROOM', 'BONK')[i], .05)
    cabinet(s, .56, .42, 1.12, 1, 'RAM IT'); cabinet(s, 4.60, .42, 1.12, 0, 'SCRAP')
    s.rect(2.50, .44, 3.46, .60, b=.05); s.rect(2.55, .60, 3.41, 1.42, b=.45); s.rect(2.50, 1.42, 3.46, 1.66, b=.05); s.text('GRABBY', 2.62, 1.46, 3.34, 1.62, b=1)                    # claw machine full of plush
    r = np.random.default_rng(3)
    for q, z in ((2.68, .70), (2.90, .68), (3.12, .71), (3.30, .69), (2.80, .86), (3.02, .88), (3.22, .85)): t = r.choice([.12, .75, .22]); s.ellipse(q, z, .11, b=t); s.ellipse(q - .07, z + .09, .04, b=t); s.ellipse(q + .07, z + .09, .04, b=t)
    s.rect(2.97, 1.18, 2.99, 1.42, b=.05); s.line([(2.90, 1.04), (2.90, 1.13), (2.98, 1.19), (3.06, 1.13), (3.06, 1.04)], .025, b=.05); s.rect(2.96, .60, 2.985, 1.42, b=.7)
    frame(s, x0, y0, x1, y1, .10, .46); bar(s, 2.18, y0, 2.27, y1, .5); bar(s, 3.73, y0, 3.82, y1, .42); bar(s, 2.27, y1 - .60, 3.73, y1 - .54, .55)
    fascia(s, tone=.22); neontext(s, 'TILT CITY', 1.30, 3.10, 3.62, 3.66, slant=.16); neontext(s, 'ARCADE', 3.82, 3.16, 5.02, 3.60, slant=.16, outline=True)
    for z in (3.055, 3.685): [s.ellipse(q, z, .032, b=1.0 if i % 3 else .30) for i, q in enumerate(np.linspace(.44, 5.56, 42))]
    q, z = .86, 3.38; neon(s, [(q - .16, z - .16), (q + .16, z - .16)], .05); neon(s, [(q, z - .14), (q + .05, z + .10)], .04); L = Sheet(W, H, 1024, base=(0, 0, 0, 0)); L.ellipse(q + .06, z + .15, .09, .09, r=1); _glow(s, L)
    s.poly([(5.2, 3.20), (5.42, 3.20), (5.31, 3.55)], b=.0); neon(s, [(5.18, 3.40), (5.29, 3.58), (5.27, 3.44), (5.42, 3.44), (5.29, 3.18), (5.32, 3.36), (5.18, 3.40)], .035)
    return finish(s, 711)

def tyre(s, x, y, rx, ry=None, b=.05, hub=.34):
    ry = ry or rx; s.ellipse(x, y, rx, ry, b=b); s.ellipse(x, y, rx * .60, ry * .60, b=hub); s.ellipse(x, y, rx * .50, ry * .50, b=b + .03); [s.poly([(x, y), (x + np.cos(t - .16) * rx * .52, y + np.sin(t - .16) * ry * .52), (x + np.cos(t + .16) * rx * .52, y + np.sin(t + .16) * ry * .52)], b=hub) for t in np.linspace(0, 2 * np.pi, 6)[:-1]]
def garage():
    s = shell(.48); x0, x1, y0, y1 = .46, 4.16, .22, 2.92; room(s, x0, y0, x1, y1, .56, .32, .42, .20)
    for q in (1.05, 2.31, 3.57): s.poly([(q - .24, 2.92), (q + .24, 2.92), (q * .8 + .46 + .13, 2.52), (q * .8 + .46 - .13, 2.52)], b=1.0)
    s.rect(1.10, 1.52, 2.02, 2.22, b=.24)                                                                                                    # tool wall
    for i in range(6): q = 1.17 + i * .14; s.rect(q, 1.74 + .05 * (i % 2), q + .035, 2.12, b=.04); s.ellipse(q + .017, 2.13, .045, .04, b=.04); s.ellipse(q + .017, 2.13, .02, .02, b=.24)
    s.rect(1.12, 1.44, 2.05, 1.50, b=.06); s.rect(1.12, .92, 2.05, 1.44, b=.10); [s.rect(1.18, .98 + .15 * k, 1.98, 1.08 + .15 * k, b=.30) for k in range(3)]; [s.rect(1.5, 1.02 + .15 * k, 1.66, 1.035 + .15 * k, b=.05) for k in range(3)]
    # chunky original coupe on a two-post lift
    cx, cy = 2.92, 1.42; car = [(-1.02, .10), (-1.04, .34), (-.92, .46), (-.52, .50), (-.24, .78), (.34, .80), (.66, .54), (.98, .50), (1.06, .40), (1.05, .10)]; s.poly([(cx + q * .98, cy + z) for q, z in car], b=.05); s.poly([(cx - .42, cy + .51), (cx - .20, cy + .71), (cx + .03, cy + .72), (cx + .03, cy + .51)], b=.40); s.poly([(cx + .09, cy + .51), (cx + .09, cy + .72), (cx + .31, cy + .73), (cx + .52, cy + .53)], b=.40)
    s.rect(cx + .80, cy + .54, cx + 1.14, cy + .74, b=.05); s.rect(cx + .84, cy + .50, cx + .90, cy + .60, b=.05); tyre(s, cx - .60, cy + .10, .22); tyre(s, cx + .64, cy + .10, .22); s.ellipse(cx - .98, cy + .34, .06, .05, b=.95); s.rect(cx + .96, cy + .33, cx + 1.03, cy + .41, b=.8)
    s.rect(cx - .86, cy - .08, cx + .86, cy - .02, b=.10); [s.rect(cx + q, .62, cx + q + .10, cy + .5, b=.09) for q in (-.24, .18)]; s.rect(cx - .5, .56, cx + .5, .64, b=.08)
    for q in range(4): tyre(s, .80, .40 + q * .20, .28, .12, .04, .16)
    tyre(s, 3.80, .52, .29); tyre(s, 3.46, .50, .27); s.rect(1.35, .30, 1.62, .78, b=.08); s.rect(1.35, .46, 1.62, .50, b=.5); s.rect(1.35, .60, 1.62, .64, b=.5)
    frame(s, x0, y0, x1, y1, .10, .55)
    for k in range(4): z = 2.92 - .13 * (k + 1); s.rect(x0, z, x1, z + .13, r=.5, g=.9, b=0, a=.3); s.rect(x0, z, x1, z + .03, r=.22, g=.9); s.rect(x0, z + .08, x1, z + .11, r=.7, g=.9)                             # half-raised door
    # small office window with a poster, then the wall rack
    a, c = 4.56, 5.48; s.rect(a, 1.32, c, 2.74, r=.13, b=.48, a=.75); s.blend(a, 1.32, c, 2.74, lambda u, v: 1 - ss(0, .7, v), b=.26); s.text('OPEN', a + .10, 2.32, c - .10, 2.62, b=1); s.rect(a + .06, 2.27, c - .06, 2.29, b=.8); s.rect(a, 1.32, c, 1.58, b=.05); s.rect(a + .5, 1.58, a + .80, 1.84, b=.05); s.rect(a + .53, 1.61, a + .77, 1.81, b=.9); plant(s, np.random.default_rng(4), a + .22, 1.52, .6); frame(s, a, 1.32, c, 2.74, .07, .55)
    s.rect(4.40, .19, 5.62, 1.18, r=.42, g=.65); [tyre_r(s, q, .62) for q in (4.70, 5.02, 5.34)]
    fascia(s, tone=.26); neontext(s, 'GRIP HAPPENS', 1.28, 3.12, 4.32, 3.64, slant=.14); neontext(s, 'TYRES', 4.48, 3.20, 5.44, 3.56, slant=.14, outline=True)
    L = Sheet(W, H, 1024, base=(0, 0, 0, 0)); L.ellipse(.82, 3.37, .28, .26, r=1); L.ellipse(.82, 3.37, .20, .185, r=0); L.ellipse(.82, 3.37, .09, .085, r=1); [L.line([(.82 + np.cos(t) * .09, 3.37 + np.sin(t) * .085), (.82 + np.cos(t) * .21, 3.37 + np.sin(t) * .195)], .035, r=1) for t in np.linspace(.3, .3 + 2 * np.pi, 6)[:-1]]; _glow(s, L)
    return finish(s, 721)
def tyre_r(s, x, y):
    s.ellipse(x, y, .17, .40, r=.14, g=0, a=.2); s.ellipse(x, y, .10, .24, r=.55, g=0, a=.6); s.ellipse(x, y, .075, .18, r=.10); s.ellipse(x, y, .04, .09, r=.6); [s.line([(x - .15, y + q), (x - .10, y + q + .02)], .015, r=.32) for q in np.arange(-.22, .24, .07)]

def store():
    s = shell(.52); x0, x1, y0, y1 = .46, 5.54, .50, 2.92; room(s, x0, y0, x1, y1, .78, .52, .60, .20); r = np.random.default_rng(5)
    for q in (1.2, 2.4, 3.6, 4.8): s.poly([(q - .30, 2.92), (q + .30, 2.92), (q * .72 + .84 + .15, 2.50), (q * .72 + .84 - .15, 2.50)], b=1.0)
    for i in range(4):                                                                                                                         # fridge wall
        q = 1.42 + i * .80; s.rect(q, 1.02, q + .74, 2.36, b=.18); s.rect(q + .04, 1.06, q + .70, 2.32, b=1.0)
        for k in range(5):
            z = 1.08 + k * .245; s.rect(q + .04, z, q + .70, z + .02, b=.20); u = q + .06
            while u < q + .66: w = r.choice([.06, .08, .10]); s.rect(u, z + .02, u + w * .82, z + r.uniform(.12, .19), b=r.choice([.10, .30, .48, .66])); u += w
        s.rect(q + .64, 1.55, q + .665, 1.85, b=.06)
    for a0, a1, h0 in ((.52, 1.62, 1.42), (1.95, 3.35, 1.18)):                                                                                   # gondola shelves in front
        s.rect(a0, y0, a1, h0, b=.07)
        for k in range(3):
            z = y0 + .06 + k * (h0 - y0) / 3; s.rect(a0 + .03, z, a1 - .03, z + (h0 - y0) / 3 - .06, b=.44); u = a0 + .05
            while u < a1 - .12: w = r.uniform(.07, .14); s.rect(u, z, u + w * .86, z + r.uniform(.12, .22), b=r.choice([.05, .16, .74, .30, .92])); u += w
    s.rect(4.42, y0, 5.54, 1.36, b=.10); s.rect(4.38, 1.36, 5.54, 1.42, b=.04); s.rect(4.60, 1.42, 4.98, 1.66, b=.05); s.rect(4.64, 1.56, 4.94, 1.80, b=.05); s.rect(4.67, 1.60, 4.91, 1.77, b=.95); cat(s, 5.22, 1.42, .78); s.text('PLEASE RAM', 4.52, .92, 5.44, 1.06, 'bc9', b=.9); s.text('RESPONSIBLY', 4.52, .74, 5.44, .88, 'bc9', b=.9)
    frame(s, x0, y0, x1, y1, .09, .56); bar(s, 1.72, y0, 1.79, y1, .5); bar(s, 4.24, y0, 4.31, y1, .44); bar(s, 2.98, y0, 3.05, 2.52, .42); bar(s, 1.79, 2.50, 4.24, 2.56, .5); s.rect(1.79, 1.38, 4.24, 1.44, r=.75, g=1, b=.10, a=.4)
    for q, w, z, h, t in ((.56, .46, 2.10, .62, '2 FOR 3'), (1.10, .52, 2.18, .52, 'ICE'), (4.42, .52, 2.14, .60, 'HOT*'), (4.98, .50, 2.22, .50, 'SOON')): s.rect(q, z, q + w, z + h, r=.80, g=.0, b=.30, a=.1); s.text(t, q + .05, z + h * .42, q + w - .05, z + h * .88, r=.2, g=1, b=.02); s.rect(q + .06, z + h * .16, q + w - .06, z + h * .24, r=.3, b=.05); s.rect(q + .06, z + h * .30, q + w * .7, z + h * .35, r=.3, b=.05)
    s.rect(.36, .19, 5.64, .42, r=.40, g=.7)
    s.rect(.36, 3.0, 5.64, 3.74, r=.62, g=.35, a=.5, b=.0); s.blend(.40, 3.05, 5.60, 3.70, 1.0, b=.34); [s.rect(.40, z, 5.60, z + .07, r=.6, g=1, b=t) for z, t in ((3.05, .75), (3.16, .5), (3.62, .75))]                 # lit sign box
    s.text('NITE OWL', 1.44, 3.27, 3.52, 3.60, slant=.10, b=1.0, r=.9, g=0); s.text('ALWAYS OPEN. SORRY.', 3.72, 3.34, 5.44, 3.53, 'bc9i', b=.95, r=.9, g=0)
    q, z = .90, 3.38; s.ellipse(q, z, .32, .30, b=1.0, r=.9, g=0); [s.ellipse(q + e, z + .04, .115, .11, b=.06) for e in (-.125, .125)]; [s.ellipse(q + e + .02, z + .05, .06, .058, b=1.0) for e in (-.125, .125)]; [s.ellipse(q + e + .02, z + .05, .028, .027, b=.0) for e in (-.125, .125)]; s.poly([(q - .045, z - .02), (q + .045, z - .02), (q, z - .13)], b=.06); [s.poly([(q + .30 * f, z + .32), (q + .10 * f, z + .22), (q + .27 * f, z + .10)], b=1.0, r=.9, g=0) for f in (-1, 1)]; s.line([(q - .15, z - .17), (q, z - .21), (q + .15, z - .17)], .02, b=.3)
    return finish(s, 731)

LAYERS = dict(noodle=noodle, arcade=arcade, garage=garage, store=store)
