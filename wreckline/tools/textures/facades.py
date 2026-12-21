"""Building skins. Windows sit in a cell grid; the shader lights each cell by a hash, so nothing glowing may cross a cell edge.
B is one lit room per window: ceiling, lamps, blinds, furniture. Nobody is ever home (the city is evacuated), but somebody left the cat."""
from wltex import *

def finish(s, seed, amt=.030, streak=.16, sharp=.5, hp=14, dirt=.0):
    """down-sample, then age the wall parts (not the glass) with photo grain and rain streaks"""
    a = down(s.arr(), s.px // N); wall = 1 - ss(.45, .7, a[..., 3]); g = grain('ph_brushed_concrete', hp=hp) * .6 + grain('ac_Asphalt031', hp=5) * .4
    st = equalise(fbm(seed, 6, 110, .45, stretch=(1, .03))); big = fbm(seed + 1, 1, 6, 1.1)
    a[..., 0] = sharpen(a[..., 0], sharp, .8) + wall * (g * amt + big * .012); a[..., 0] *= 1 - wall * streak * ss(.6, 1, st) * ss(-1, 1, fbm(seed + 2, 1, 8, 1, stretch=(1, .4)))
    a[..., 1] = sat(a[..., 1] + wall * dirt * ss(.7, 1, st)); a[..., 2] = sharpen(sat(a[..., 2]) ** 1.45, .55, .8); a[..., 3] += wall * g * .012
    a[..., 0] = np.clip(a[..., 0], .03, .97); return sat(a)

def glass(s, r, x0, y0, x1, y1, base=.16):
    """unlit glass: dark, with a soft diagonal sheen"""
    k, t = r.uniform(-.6, .6), r.uniform(.8, 1.25); s.rect(x0, y0, x1, y1, r=base * t, g=0, b=0, a=.92)
    s.blend(x0, y0, x1, y1, lambda u, v: .55 * ss(.12, .0, np.abs((u * .6 - v + k) % 1 - .5)) + .5 * v ** 3, r=base * 2.3)

# ------------------------------------------------------------------ rooms
def clipped(f):
    """rooms may draw furniture past the window; only the part inside the glass survives"""
    def g(s, r, x0, y0, x1, y1, *k):
        old = s.im[2].copy(); f(s, r, x0, y0, x1, y1, *k); box = (round(s.X(x0)), round(s.Y(y1)), round(s.X(x1)), round(s.Y(y0))); new = s.im[2].crop(box); s.im[2].paste(old); s.im[2].paste(new, box[:2])
    return g
def ceiling(s, r, x0, y0, x1, y1, wall=.60, floor=.36, n=None, ceil=.74, lamp=1.0):
    w, h = x1 - x0, y1 - y0; s.rect(x0, y0, x1, y1, b=wall); s.blend(x0, y0, x1, y1, lambda u, v: 1 - ss(0, .75, v), b=floor)
    cy = y1 - h * .24; vx = (x0 + x1) / 2 + r.uniform(-.25, .25) * w; s.poly([(x0, y1), (x1, y1), (x1 - w * .06, cy), (x0 + w * .06, cy)], b=ceil * .82); n = n or r.integers(2, 4)
    for i in range(n):                                                                                   # strip lights running to the back
        fx = x0 + w * (i + .5) / n; bx = mix(fx, vx, .30); hw = w * .075; s.poly([(fx - hw, y1), (fx + hw, y1), (bx + hw * .55, cy + h * .035), (bx - hw * .55, cy + h * .035)], b=lamp)
    s.rect(x0, cy - h * .012, x1, cy, b=wall * .72)
def blinds(s, x0, y0, x1, y1, lo=.20, hi=.62, pitch=.105):
    y = y1; s.rect(x0, y0, x1, y1, b=lo)
    while y > y0 + .01: s.rect(x0, max(y0, y - pitch * .60), x1, y, b=hi); y -= pitch
    s.rect(x0, y0 - .02, x1, y0 + .05, b=.10)
def desk(s, r, x, y, w=1.0):
    k = .10; s.rect(x, y + .52, x + w, y + .60, b=k); s.rect(x + .05, y, x + .11, y + .55, b=k); s.rect(x + w - .11, y, x + w - .05, y + .55, b=k)
    m = x + w * r.uniform(.25, .55); s.rect(m, y + .70, m + .46, y + 1.02, b=k); s.rect(m + .04, y + .74, m + .42, y + .98, b=r.choice([.16, .92, .92])); s.rect(m + .19, y + .58, m + .27, y + .72, b=k)
def chair(s, x, y): s.round(x, y + .42, x + .42, y + 1.05, .08, b=.08); s.rect(x + .18, y, x + .24, y + .45, b=.08); s.rect(x + .04, y, x + .38, y + .05, b=.08)
def plant(s, r, x, y, h=1.1, b=.09):
    s.poly([(x - .14, y + .34), (x + .14, y + .34), (x + .10, y), (x - .10, y)], b=b)
    for a in np.linspace(-1.1, 1.1, 8):
        a += r.normal(0, .1); L = h * r.uniform(.5, .75); m = (x + np.sin(a) * L * .55, y + .34 + np.cos(a) * L * .6); e = (x + np.sin(a * 1.25) * L, y + .34 + np.cos(a * 1.25) * L * .85); s.poly([(x, y + .3), (m[0] - .055, m[1]), e, (m[0] + .055, m[1])], b=b)
def shelf(s, r, x, y, w=.9, h=1.5):
    s.rect(x, y, x + w, y + h, b=.13); n = max(2, int(h / .36))
    for i in range(n):
        by = y + .06 + i * (h - .06) / n; s.rect(x + .05, by, x + w - .05, by + (h - .06) / n - .06, b=.42); cx = x + .07
        while cx < x + w - .16:
            bw = r.uniform(.05, .13)
            if r.random() < .8: s.rect(cx, by, cx + bw - .015, by + r.uniform(.14, .25), b=r.choice([.08, .16, .28, .7]))
            cx += bw
def cat(s, x, y, k=1.0, b=.05):
    """sitting on the sill, looking out at the wreckage"""
    s.ellipse(x, y + .20 * k, .15 * k, .21 * k, b=b); s.ellipse(x + .02 * k, y + .46 * k, .115 * k, .10 * k, b=b)
    s.poly([(x - .09 * k, y + .50 * k), (x - .075 * k, y + .65 * k), (x + .0 * k, y + .55 * k)], b=b); s.poly([(x + .13 * k, y + .50 * k), (x + .12 * k, y + .65 * k), (x + .04 * k, y + .55 * k)], b=b)
    s.line([(x - .12 * k, y + .05 * k), (x - .30 * k, y + .03 * k), (x - .36 * k, y + .14 * k)], .055 * k, b=b)
def lampglow(s, x0, y0, x1, y1, cx, cy, rad, top, base=.10):
    w, h = x1 - x0, y1 - y0; s.rect(x0, y0, x1, y1, b=base); s.blend(x0, y0, x1, y1, lambda u, v: np.exp(-(((u * w + x0 - cx) ** 2 + (v * h + y0 - cy) ** 2) / rad ** 2)), b=top)

@clipped
def office_room(s, r, x0, y0, x1, y1, kind):
    w, h = x1 - x0, y1 - y0
    if kind == 'dim': lampglow(s, x0, y0, x1, y1, x0 + w * .75, y0 + h * .4, .9, .55, .12); s.rect(x0 + w * .62, y0, x0 + w * .90, y0 + h * .72, b=.80); s.rect(x0 + w * .66, y0, x0 + w * .69, y0 + h * .72, b=.3); chair(s, x0 + w * .2, y0 - .1); return
    ceiling(s, r, x0, y0, x1, y1)
    if kind == 'desks': desk(s, r, x0 + .08, y0 - .06, 1.0); chair(s, x0 + 1.15, y0 - .1); plant(s, r, x1 - .25, y0, .95)
    elif kind == 'shelf': shelf(s, r, x0 + .12, y0, 1.0, min(1.45, h * .76)); desk(s, r, x1 - 1.05, y0 - .12, .95)
    elif kind == 'board':
        s.rect(x0 + w * .18, y0 + h * .34, x0 + w * .82, y0 + h * .74, b=.14); s.rect(x0 + w * .20, y0 + h * .36, x0 + w * .80, y0 + h * .72, b=.95); p = np.cumsum(r.normal(.03, .09, 7)); p = (p - p.min()) / (np.ptp(p) + .01)
        s.line([(x0 + w * (.25 + .08 * i), y0 + h * (.42 + .22 * v)) for i, v in enumerate(p)], .035, b=.25); [chair(s, x0 + w * k, y0 - .30) for k in (.10, .42, .72)]
    elif kind == 'boxes':
        for x, y, bw, bh in ((.1, 0, .55, .42), (.7, 0, .6, .5), (.25, .42, .5, .38), (1.4, 0, .5, .36)): s.rect(x0 + x, y0 + y, min(x1, x0 + x + bw), y0 + y + bh, b=.12); s.rect(x0 + x + bw * .4, y0 + y, x0 + x + bw * .52, y0 + y + bh, b=.32)
    elif kind == 'blind_low': desk(s, r, x0 + w * .3, y0 - .1); blinds(s, x0, y0 + h * r.uniform(.40, .55), x1, y1)
    elif kind == 'blind_high': desk(s, r, x0 + .2, y0 - .05); chair(s, x0 + w * .7, y0 - .05); blinds(s, x0, y0 + h * r.uniform(.68, .8), x1, y1)
    elif kind == 'blind_shut': blinds(s, x0, y0 + .06, x1, y1, .16, .50)
    elif kind == 'plants': [plant(s, r, x0 + w * k, y0 - .02, q) for k, q in ((.16, 1.3), (.5, .8), (.84, 1.2))]
    elif kind == 'servers':
        s.rect(x0, y0, x1, y1, b=.22)
        for i in range(3):
            q = x0 + w * (.06 + .32 * i); s.rect(q, y0, q + w * .25, y0 + h * .88, b=.07)
            for j in range(9): s.rect(q + .05, y0 + h * (.06 + .09 * j), q + w * .25 - .05, y0 + h * (.06 + .09 * j) + .035, b=r.choice([.15, .9, .55]))
    elif kind == 'cat': desk(s, r, x0 + w * .5, y0 - .1, .9); blinds(s, x0, y0 + h * .78, x1, y1); cat(s, x0 + w * .22, y0, 1.25)

def office():
    """1970s concrete office block. 12 x 14 m, 4 x 4 windows."""
    W, H, r = 12, 14, np.random.default_rng(501); s = Sheet(W, H, base=(.52, 0, 0, .12)); cw, ch = W / 4, H / 4
    kinds = 'desks blind_high shelf blind_shut board blind_low plants dim boxes servers desks cat blind_low shelf dim desks'.split()
    for j in range(4):
        y = j * ch; s.rect(0, y, W, y + .12, r=.36); s.rect(0, y + .12, W, y + .17, r=.62); s.rect(0, y + ch - .16, W, y + ch, r=.58)                    # floor slab edge
        for i in range(4):
            x = i * cw; s.rect(x, y + .17, x + .20, y + ch - .16, r=.57); s.rect(x + .20, y + .17, x + .26, y + ch - .16, r=.34); s.rect(x + cw - .20, y + .17, x + cw, y + ch - .16, r=.55); s.rect(x + cw - .26, y + .17, x + cw - .20, y + ch - .16, r=.63)
            for k in range(5): s.rect(x + .42 + k * .46, y + .28, x + .46 + k * .46, y + .78, r=.38); s.rect(x + .46 + k * .46, y + .28, x + .485 + k * .46, y + .78, r=.62)   # ribbed spandrel
            wx0, wx1, wy0, wy1 = x + .34, x + cw - .34, y + 1.02, y + 3.20
            s.rect(wx0 - .08, wy0 - .08, wx1 + .08, wy1 + .10, r=.30); s.rect(wx0 - .10, wy0 - .16, wx1 + .10, wy0 - .06, r=.72); s.rect(wx0 - .10, wy0 - .21, wx1 + .10, wy0 - .16, r=.30)      # recess and sill
            s.rect(wx0, wy0, wx1, wy1, r=.44, g=1, a=.35); a, b, c, d = wx0 + .07, wy0 + .07, wx1 - .07, wy1 - .07; glass(s, r, a, b, c, d); office_room(s, r, a, b, c, d, kinds[j * 4 + i])
            mx = x + cw * (.36 if (i + j) % 2 else .64); s.rect(mx - .035, b, mx + .035, d, r=.44, g=1, b=0, a=.35); s.mul(a, d - .34, c, d, lambda u, v: 1 - .55 * v, 'r'); s.mul(a, b, a + .16, d, .7, 'r')
            if (i * 7 + j * 3) % 5 == 1:                                                                                                         # air conditioner in the lower corner
                q = x + cw * .56; s.rect(q, b - .10, q + .72, b + .42, r=.66, g=0, b=0, a=.2); s.rect(q, b - .16, q + .72, b - .10, r=.25)
                for k in range(5): s.rect(q + .06, b + .0 + k * .075, q + .44, b + .035 + k * .075, r=.40)
                s.ellipse(q + .57, b + .16, .10, .12, r=.36)
    return finish(s, 510, streak=.22)

def ribbon():
    """Long strip windows between metal bands. 12 x 14 m, 2 x 4 cells of 6 x 3.5 m."""
    W, H, r = 12, 14, np.random.default_rng(521); s = Sheet(W, H, base=(.55, 0, 0, .34)); cw, ch = 6, 3.5
    kinds = [['desks', 'blind_high', 'board'], ['blind_shut', 'dim', 'shelf'], ['servers', 'servers', 'desks'], ['plants', 'desks', 'blind_low'], ['shelf', 'boxes', 'cat'], ['blind_high', 'desks', 'desks'], ['board', 'blind_low', 'plants'], ['dim', 'desks', 'blind_shut']]
    for j in range(4):
        y = j * ch
        for k in range(8): x = k * 1.5; s.mul(x, y, x + 1.5, y + 1.25, float(r.uniform(.94, 1.06)), 'r'); s.rect(x - .02, y, x + .03, y + 1.25, r=.32); s.rect(x + .03, y, x + .055, y + 1.25, r=.68); [s.ellipse(x + q, y + p, .03, r=.35) for q in (.14, 1.36) for p in (.14, 1.1)]
        s.rect(0, y + 1.25, W, y + 1.36, r=.74, g=1); s.rect(0, y + 1.19, W, y + 1.25, r=.30); s.rect(0, y + 3.36, W, y + 3.5, r=.62, g=1); s.rect(0, y + 3.28, W, y + 3.36, r=.22); s.blend(0, y, W, y + 1.19, lambda u, v: .5 * ss(.55, 1, v), r=.63)
        for i in range(2):
            x = i * cw; a, c, b, d = x + .09, x + cw - .09, y + 1.38, y + 3.28; s.rect(x, b - .02, x + cw, d, r=.26, g=1, a=.4)
            ks = kinds[j * 2 + i]
            for k in range(4):
                p0, p1 = a + k * (c - a) / 4, a + (k + 1) * (c - a) / 4; glass(s, r, p0, b, p1, d, .15)
            ceiling(s, r, a, b, c, d, n=5)
            for k in range(3):
                p0, p1 = a + k * (c - a) / 3, a + (k + 1) * (c - a) / 3; office_room(s, r, p0, b, p1, d, ks[k]); 
                if k and ks[k] not in ('dim', 'servers') : s.rect(p0 - .05, b, p0 + .05, d - .46, b=.30)
            for k in range(1, 4): p = a + k * (c - a) / 4; s.rect(p - .035, b, p + .035, d, r=.42, g=1, b=0, a=.4)
            s.rect(x, b, x + .09, d, r=.5, g=1, b=0); s.rect(x + cw - .09, b, x + cw, d, r=.36, g=1, b=0); s.mul(a, d - .3, c, d, lambda u, v: 1 - .6 * v, 'r')
    return finish(s, 530, amt=.016, streak=.20)

def curtain():
    """Glass tower: 8 x 8 panes, each one storey (1.5 x 3.5 m). R varies per pane as if each sheet of glass leans a little."""
    W, H, r = 12, 28, np.random.default_rng(541); s = Sheet(W, H, base=(.4, 0, 0, .95)); cw, ch = 1.5, 3.5; tilt = fbm(542, 1, 3, 1, 8, 8)
    for j in range(8):
        for i in range(8):
            x, y = i * cw, j * ch; t = float(.40 + .085 * tilt[j, i] + r.normal(0, .035)); a, c, b, d = x + .07, x + cw - .07, y + .62, y + ch - .06
            s.rect(x, y, x + cw, y + ch, r=t, g=0, a=.95); s.blend(x, b, x + cw, y + ch, lambda u, v: .75 * v ** 1.5, r=t * 1.55); k = r.uniform(0, 1); s.blend(x, b, x + cw, y + ch, lambda u, v: .45 * ss(.16, .05, np.abs((u * .35 - v + k) % 1 - .5)), r=.8)
            s.rect(x, y, x + cw, y + .56, r=t * .62, a=.78); s.rect(x, y + .56, x + cw, y + .62, r=.30, g=.6, a=.5)                                     # spandrel panel
            keep = s.im[2].copy(); q = r.random(); cy = d - (d - b) * .30; bright = r.uniform(.42, .62); s.rect(a, b, c, d, b=bright); s.blend(a, b, c, d, lambda u, v: 1 - ss(0, .7, v), b=bright * .45); s.rect(a, cy, c, d, b=.52)
            vx = W / 2; off = (vx - x - cw / 2) * .035
            for f in (.30, .78): fx = x + cw * f; s.poly([(fx - .10, d), (fx + .10, d), (fx + off + .055, cy + .10), (fx + off - .055, cy + .10)], b=1.0)
            s.rect(a, cy - .05, c, cy, b=.30)
            if q < .22: s.rect(a, b + (d - b) * r.uniform(.25, .6), c, d, b=.40); [s.rect(a, z, c, z + .07, b=.22) for z in np.arange(b + (d - b) * .45, d, .19)]
            elif q < .50: s.rect(x + .18, b + .62, x + 1.05, b + .74, b=.10); s.rect(x + .42, b + .86, x + .86, b + 1.22, b=.10); s.rect(x + .47, b + .91, x + .81, b + 1.17, b=.95); s.rect(x + .25, b, x + .32, b + .7, b=.1); s.rect(x + .92, b, x + .99, b + .7, b=.1)
            elif q < .64: plant(s, r, x + .6, b, 1.5)
            elif q < .76: s.rect(x + .25, b, x + 1.1, b + 1.6, b=.12); [s.rect(x + .30, b + .1 + .36 * z, x + 1.05, b + .38 + .36 * z, b=.36) for z in range(4)]
            elif q < .84: s.rect(a, b, c, d, b=.14); s.rect(x + .5, b, x + 1.0, b + 1.7, b=.7)
            box = (round(s.X(a)), round(s.Y(d)), round(s.X(c)), round(s.Y(b))); new = s.im[2].crop(box); s.im[2].paste(keep); s.im[2].paste(new, box[:2])
            s.rect(x + cw - .065, y, x + cw, y + ch, r=.62, g=1, b=0, a=.6); s.rect(x, y, x + .055, y + ch, r=.24, g=1, b=0, a=.6); s.rect(x, y + ch - .06, x + cw, y + ch, r=.52, g=1, b=0, a=.6)
    a = down(s.arr(), SS); a[..., 0] = np.clip(sharpen(a[..., 0], .45) + fbm(545, 1, 8, 1) * .012, .04, .95); a[..., 2] = sharpen(sat(a[..., 2]) ** 1.45, .6); return sat(a)

@clipped
def flat_room(s, r, x0, y0, x1, y1, kind):
    w, h = x1 - x0, y1 - y0; X = lambda k: x0 + w * k; Y = lambda k: y0 + h * k
    def curt(k0, k1, lo=.34, hi=.56): s.blend(X(k0), y0, X(k1), y1, lambda u, v: 1, b=lo); s.blend(X(k0), y0, X(k1), y1, lambda u, v: .5 + .5 * np.sin(u * (k1 - k0) * w * 34 + 1.4 * np.sin(v * 2)), b=hi)
    if kind == 'drawn': curt(0, 1, .36, .62); s.blend(x0, y0, x1, y1, lambda u, v: .6 * np.exp(-((u - .6) ** 2 + (v - .55) ** 2) * 9), b=.9); return
    if kind == 'tv': lampglow(s, x0, y0, x1, y1, X(.68), Y(.42), 1.0, .62, .10); s.rect(X(.48), Y(.30), X(.90), Y(.60), b=.07); s.rect(X(.505), Y(.33), X(.875), Y(.57), b=1); s.rect(X(.40), y0, X(.98), Y(.20), b=.05); s.round(X(-.02), y0 - .1, X(.30), Y(.36), .14, b=.05); return
    if kind == 'lamp':
        lampglow(s, x0, y0, x1, y1, X(.72), Y(.66), .95, .92, .16); s.poly([(X(.62), Y(.60)), (X(.82), Y(.60)), (X(.77), Y(.80)), (X(.67), Y(.80))], b=1); s.rect(X(.71), y0, X(.73), Y(.60), b=.1); s.round(X(.05), y0 - .1, X(.55), Y(.30), .16, b=.09); s.rect(X(.14), Y(.52), X(.42), Y(.82), b=.12); s.rect(X(.17), Y(.55), X(.39), Y(.79), b=.40); return
    s.rect(x0, y0, x1, y1, b=.62); s.blend(x0, y0, x1, y1, lambda u, v: 1 - ss(0, .8, v), b=.42)
    if kind == 'kitchen':
        s.rect(x0, y0, x1, Y(.36), b=.20); s.rect(x0, Y(.36), x1, Y(.40), b=.09); s.rect(x0, Y(.80), X(.60), y1, b=.24); [s.rect(X(.2 * k), Y(.80), X(.2 * k) + .02, y1, b=.1) for k in range(4)]
        for k in (.72, .90): s.line([(X(k), y1), (X(k), Y(.80))], .02, b=.1); s.poly([(X(k - .07), Y(.72)), (X(k + .07), Y(.72)), (X(k + .02), Y(.82)), (X(k - .02), Y(.82))], b=1.0)
        s.rect(X(.12), Y(.40), X(.30), Y(.52), b=.08); s.rect(X(.20), Y(.52), X(.22), Y(.58), b=.08); plant(s, r, X(.55), Y(.30), .5)
    if kind == 'shelf': shelf(s, r, X(.08), y0, w * .42, h * .82); plant(s, r, X(.76), y0, 1.1); s.ellipse(X(.76), Y(.93), .16, .10, b=1)
    if kind == 'cat': s.ellipse(X(.5), Y(.92), .22, .09, b=1); curt(0, .20); curt(.80, 1); cat(s, X(.44), y0, 1.15)
    if kind == 'curtains': s.ellipse(X(.5), Y(.86), .20, .13, b=1); s.line([(X(.5), y1), (X(.5), Y(.9))], .025, b=.2); s.rect(X(.36), Y(.34), X(.64), Y(.60), b=.18); s.rect(X(.38), Y(.37), X(.62), Y(.57), b=.5); curt(0, .27); curt(.73, 1)
    if kind == 'fairy':
        s.rect(x0, y0, x1, y1, b=.22); curt(0, .16, .16, .3)
        for k in np.linspace(.04, .96, 12): s.ellipse(X(k), Y(.86 - .10 * np.sin(k * np.pi * 3) ** 2), .04, b=1.0); s.ellipse(X(k), Y(.52 - .10 * np.sin(k * np.pi * 2) ** 2), .04, b=.95)
        s.round(X(.3), y0 - .1, X(.9), Y(.26), .15, b=.07)
def railing(s, x0, x1, y0, y1, style):
    s.rect(x0, y1 - .07, x1, y1, r=.70, g=1, b=0, a=.35); s.rect(x0, y0, x1, y0 + .05, r=.45, g=1, b=0, a=.3); s.rect(x0, y0, x0 + .06, y1, r=.6, g=1, b=0, a=.3); s.rect(x1 - .06, y0, x1, y1, r=.5, g=1, b=0, a=.3)
    if style == 0: [s.rect(q, y0, q + .035, y1, r=.52, g=1, b=0, a=.3) for q in np.arange(x0 + .16, x1 - .08, .15)]
    elif style == 1: s.rect(x0 + .06, y0 + .08, x1 - .06, y1 - .12, r=.50, g=.85, b=.0, a=.5); s.blend(x0 + .06, y0 + .08, x1 - .06, y1 - .12, lambda u, v: .5 * v, r=.66)
    else: [s.rect(x0, q, x1, q + .04, r=.55, g=1, b=0, a=.3) for q in np.arange(y0 + .16, y1 - .1, .16)]
def apartment():
    """Housing block with balconies. 14 x 12 m, 4 x 4 flats of 3.5 x 3 m."""
    W, H, r = 14, 12, np.random.default_rng(561); s = Sheet(W, H, base=(.54, 0, 0, .10)); cw, ch = 3.5, 3.0
    kinds = 'curtains tv shelf drawn kitchen lamp cat curtains tv drawn fairy kitchen lamp shelf curtains tv'.split()
    for j in range(4):
        for i in range(4):
            x, y = i * cw, j * ch; k = kinds[j * 4 + i]; s.rect(x, y, x + cw, y + ch, r=.54 + .03 * ((i + j) % 2)); s.rect(x, y, x + .03, y + ch, r=.38); s.rect(x, y + ch - .05, x + cw, y + ch, r=.40)
            if i % 2 == 0: bx0, bx1, wx0, wx1 = x + .16, x + 2.30, x + 2.58, x + 3.28
            else: bx0, bx1, wx0, wx1 = x + 1.20, x + 3.34, x + .22, x + .92
            # recessed balcony with door and window, then a small bathroom window
            s.rect(bx0, y + .20, bx1, y + 2.74, r=.26, a=.08); s.mul(bx0, y + 2.1, bx1, y + 2.74, lambda u, v: 1 - .6 * v, 'r'); a, c, b, d = bx0 + .16, bx1 - .16, y + .26, y + 2.42; s.rect(a - .05, b, c + .05, d + .05, r=.60, g=.9, a=.25); glass(s, r, a, b, c, d); flat_room(s, r, a, b, c, d, k)
            dv = a + (c - a) * (.40 if i % 2 else .62); s.rect(dv - .04, b, dv + .04, d, r=.56, g=.9, b=0, a=.2); s.rect(dv + .10, b + .9, dv + .13, b + 1.15, r=.7, b=.0)
            s.rect(wx0 - .06, y + 1.22, wx1 + .06, y + 2.38, r=.68, g=.9); s.rect(wx0 - .10, y + 1.12, wx1 + .10, y + 1.22, r=.74); glass(s, r, wx0, y + 1.28, wx1, y + 2.32); s.rect(wx0, y + 1.28, wx1, y + 2.32, b=.30 + .35 * r.random()); s.blend(wx0, y + 1.28, wx1, y + 2.32, lambda u, v: .8 * v, b=.62)
            if r.random() < .6: [s.rect(wx0, z, wx1, z + .045, b=.12) for z in np.arange(y + 1.28 + r.uniform(.1, .5), y + 2.32, .10)]
            s.rect((wx0 + wx1) / 2 - .025, y + 1.28, (wx0 + wx1) / 2 + .025, y + 2.32, r=.6, g=.9, b=0, a=.2)
            # things people left out
            q = (i * 5 + j * 3) % 7; fl = y + .22
            if q == 1: plant(s, r, bx0 + .36, fl, 1.1, b=0); s.poly([(bx0 + .22, fl), (bx0 + .50, fl), (bx0 + .54, fl + .34), (bx0 + .18, fl + .34)], r=.42)
            if q == 2:
                s.line([(bx0, y + 2.2), (bx1, y + 2.12)], .025, r=.6, b=0)
                for z, hh, t in ((.18, .62, .85), (.62, .42, .45), (.98, .70, .72), (1.45, .5, .9)): s.rect(bx0 + z, y + 2.16 - hh, bx0 + z + .34, y + 2.16, r=t, g=.0, b=.0, a=.05)
            if q == 4: s.ellipse(bx1 - .55, fl + .32, .30, .30, r=.62, b=0, a=.2); s.ellipse(bx1 - .55, fl + .32, .24, .24, r=.2, b=.0); s.rect(bx1 - .56, fl + .3, bx1 - .54, fl + .6, r=.6)
            if q == 5: s.rect(bx0 + .1, y + 2.30, bx0 + .62, y + 2.66, r=.66, a=.2, b=0); [s.rect(bx0 + .14, y + 2.36 + z * .07, bx0 + .44, y + 2.39 + z * .07, r=.4) for z in range(4)]
            # slab and railing in front
            s.rect(bx0 - .10, y + .02, bx1 + .10, y + .22, r=.74, b=0, a=.1); s.rect(bx0 - .10, y + .0, bx1 + .10, y + .05, r=.34, b=0); railing(s, bx0 - .06, bx1 + .06, y + .22, y + 1.16, (j + i // 2) % 3)
            if q == 3: # satellite dish on the rail
                s.ellipse(bx0 + .45, y + 1.36, .26, .28, r=.76, g=0, b=0, a=.3); s.ellipse(bx0 + .47, y + 1.38, .19, .21, r=.62); s.line([(bx0 + .45, y + 1.36), (bx0 + .68, y + 1.50)], .03, r=.35, b=0)
    return finish(s, 570, streak=.20, dirt=.12)

def sunburst(s, cx, y0, w, h, n=9, **c):
    for k in range(n):
        a0, a1 = np.pi * (k + .18) / n, np.pi * (k + .82) / n; s.poly([(cx + np.cos(a0) * w * .16, y0 + np.sin(a0) * h * .16), (cx + np.cos(a0) * w * .5, y0 + np.sin(a0) * h), (cx + np.cos(a1) * w * .5, y0 + np.sin(a1) * h), (cx + np.cos(a1) * w * .16, y0 + np.sin(a1) * h * .16)], **c)
    s.ellipse(cx, y0, w * .11, h * .13, **c)
def deco():
    """Art-deco tower: tall fins in the second colour, stepped piers, ornamented spandrels. 12 x 14 m, 4 x 4 cells."""
    W, H, r = 12, 14, np.random.default_rng(581); s = Sheet(W, H, base=(.54, 0, 0, .14)); cw, ch = 3, 3.5
    kinds = 'desks blind_low curtains shelf lamp blind_high desks drawn board curtains blind_shut plants cat desks lamp blind_low'.split()
    for i in range(4):
        x = i * cw
        for k, (q, t) in enumerate(((.0, .70), (.10, .62), (.20, .55), (.30, .47))): s.rect(x + q, 0, x + q + .10, H, r=t); s.rect(x + cw - q - .10, 0, x + cw - q, H, r=t - .16)                     # stepped pier, lit from the left
        s.rect(x + .40, 0, x + .44, H, r=.24); s.rect(x + cw - .44, 0, x + cw - .40, H, r=.62)
        for j in range(4):
            y = j * ch; a, c, b, d = x + .50, x + cw - .50, y + 1.02, y + 3.36; s.rect(x + .44, y, x + cw - .44, y + 1.0, r=.46); s.rect(a - .06, b - .06, c + .06, d + .08, r=.24); s.rect(a - .06, b - .12, c + .06, b - .04, r=.72, g=.5)
            if (i + j) % 2 == 0: sunburst(s, x + cw / 2, y + .16, 1.9, .70, r=.62, g=1, a=.55)
            else:
                for k in range(4):
                    e = .13 * k; s.poly([(x + .55, y + .12 + e), (x + cw / 2, y + .42 + e), (x + cw - .55, y + .12 + e), (x + cw - .55, y + .19 + e), (x + cw / 2, y + .49 + e), (x + .55, y + .19 + e)], r=.62, g=1, a=.55)
            glass(s, r, a, b, c, d, .15); (flat_room if kinds[j * 4 + i] in ('curtains', 'lamp', 'drawn', 'tv', 'fairy') else office_room)(s, r, a, b, c, d, kinds[j * 4 + i])
            for k in (1, 2): q = a + (c - a) * k / 3; s.rect(q - .05, b, q + .05, d, r=.58, g=1, b=0, a=.5); s.rect(q + .02, b, q + .05, d, r=.34, b=0)
            for k in (.36, .72): q = b + (d - b) * k; s.rect(a, q - .025, c, q + .025, r=.5, g=1, b=0, a=.5)
            for e in range(3): q = .20 - .07 * e; z = d - .07 * (e + 1); s.rect(a, z, a + q, z + .07, r=.5, b=0, a=.14); s.rect(c - q, z, c, z + .07, r=.42, b=0, a=.14)                                    # stepped lintel
            s.mul(a, d - .35, c, d, lambda u, v: 1 - .55 * v, 'r')
    for i in range(4):                                                                                                                                                                   # the fins stand proud, on the cell edges
        x = i * cw; s.rect(x, 0, x + .07, H, r=.40, g=1, b=0, a=.6); s.rect(x + cw - .10, 0, x + cw - .04, H, r=.86, g=1, b=0, a=.6); s.rect(x + cw - .04, 0, x + cw, H, r=.62, g=1, b=0, a=.6)
        for z in np.arange(.0, H, 1.75): s.rect(x + cw - .18, z, x + cw, z + .10, r=.80, g=1); s.rect(x, z, x + .14, z + .10, r=.55, g=1); s.rect(x + cw - .18, z - .05, x + cw, z, r=.2, b=0); s.rect(x, z - .05, x + .14, z, r=.2, b=0)
    return finish(s, 590, amt=.022, streak=.16)

def warehouse():
    """Brick piers, steel windows up high, a painted plinth. 12 x 8 m, 4 x 1 cells."""
    from surfaces import brick
    W, H, r = 12, 8, np.random.default_rng(601); s = Sheet(W, H, base=(.5, 0, 0, .1)); cw = 3
    bk = brick(); br = resize(bk[..., 0], 341, 256, Image.BOX); bg = resize(bk[..., 1], 341, 256, Image.BOX)              # 2 m tile scaled to 12 x 8 m
    tr = np.tile(br, (2, 2))[:512, :][:, np.linspace(0, 340.99, 512).astype(int)]
    from surfaces import bond
    d, q, (lx, ly) = bond(28, 56, .5, .6, .6, .5, 602, wob=.25); ins = ss(-.4, .5, d); R = .50 + (q[..., 0] - .5) * .19 - (q[..., 1] > .92) * .14 + grain('ph_rusty_metal_02', hp=5) * .03; R = mix(.40, R, ins); G = .35 * (1 - ins)
    for i, m in ((0, R), (1, G)): s.im[i].paste(Image.fromarray(np.repeat(np.repeat(m, SS, 0), SS, 1).astype(np.float32), 'F'))
    for i in range(4):
        x = i * cw; s.mul(x, 0, x + .40, H, 1.14, 'r'); s.mul(x + .40, 0, x + .50, H, .5, 'r'); s.mul(x + cw - .40, 0, x + cw, H, 1.10, 'r'); s.mul(x + cw - .44, 0, x + cw - .40, H, 1.3, 'r')
        a, c, b, d2 = x + .66, x + cw - .66, 4.35, 6.95; s.rect(a - .16, d2, c + .16, d2 + .36, r=.62); [s.rect(z, d2, z + .03, d2 + .36, r=.34) for z in np.arange(a - .16, c + .16, .19)]; s.rect(a - .18, b - .20, c + .18, b, r=.70); s.rect(a - .18, b - .26, c + .18, b - .20, r=.24)
        s.rect(a - .05, b, c + .05, d2, r=.22, a=.2); s.rect(a, b, c, d2, r=.34, g=1, a=.3); nx, ny = 4, 5; pw, ph = (c - a) / nx, (d2 - b) / ny
        lampglow(s, a, b, c, d2, (a + c) / 2 + r.uniform(-.4, .4), d2 - .5, 1.6, .82, .26)
        lx0 = (a + c) / 2 + (-.35, .3, 0, .45)[i]; s.line([(lx0, d2), (lx0, d2 - .4)], .03, b=.1); s.poly([(lx0 - .30, d2 - .72), (lx0 + .30, d2 - .72), (lx0 + .09, d2 - .42), (lx0 - .09, d2 - .42)], b=.15); s.ellipse(lx0, d2 - .74, .22, .09, b=1)
        if i % 2: s.line([(a, b + 1.9), (c, b + .5)], .16, b=.10); s.line([(a, b + .4), (c, b + .4)], .10, b=.12)                 # roof truss and stacked crates
        else: s.rect(a + .1, b, a + .7, b + .8, b=.10); s.rect(a + .5, b, a + 1.2, b + .5, b=.13); s.rect(a + .2, b + .8, a + .6, b + 1.2, b=.12)
        for z in (a - 1, c): s.rect(z, b - .5, z + 1, d2 + .3, b=0)
        s.rect(a - .5, b - .5, c + .5, b, b=0)
        for n in range(nx):
            for m in range(ny):
                p, z = a + n * pw, b + m * ph; e = r.random(); s.rect(p + .035, z + .035, p + pw - .035, z + ph - .035, r=.15 * r.uniform(.7, 1.5), g=0, a=.85 if e > .16 else .3)
                if e < .07: s.rect(p + .035, z + .035, p + pw - .035, z + ph - .035, r=.44, g=.0, b=.0, a=.1)                          # boarded
                elif e < .14: s.poly([(p + .06, z + .05), (p + pw * .7, z + .10), (p + pw * .45, z + ph * .5), (p + pw - .06, z + ph - .08), (p + pw * .3, z + ph * .75)], r=.04, a=.0); s.mul(p, z, p + pw, z + ph, 1.35, 'b')
                elif e < .30: s.mul(p, z, p + pw, z + ph, .55, 'b')                                                                    # grimy
                s.rect(p, z, p + pw, z + .035, b=0); s.rect(p, z, p + .035, z + ph, b=0)
        s.rect(c - .03, b, c, d2, b=0); s.rect(a, d2 - .035, c, d2, b=0); s.rect(a, b + 2 * ph - .02, c, b + 2 * ph + .05, r=.42, g=1, b=0, a=.3)
    s.mul(0, 0, W, 1.1, .80, 'r'); s.blend(0, 0, W, 1.05, lambda u, v: .75, g=.9); s.rect(0, 1.05, W, 1.10, r=.62, g=1); s.rect(0, H - .30, W, H, r=.60); s.rect(0, H - .36, W, H - .30, r=.24); s.rect(0, H - .06, W, H, r=.72)
    for x in (.18, 9.18): s.rect(x, 0, x + .13, H - .36, r=.52, g=1, a=.35); s.rect(x + .13, 0, x + .19, H - .36, r=.26, g=0); [s.rect(x - .04, z, x + .17, z + .10, r=.62, g=1) for z in (1.4, 3.4, 5.4)]         # drainpipes
    return finish(s, 610, amt=.02, streak=.26, dirt=.1)

def container():
    """One 6.1 x 2.6 m container side. G paints the shipping line's livery in the second colour."""
    W, H = 6.1, 2.6; s = Sheet(W, H, base=(.5, 0, 0, .36)); r = np.random.default_rng(621); n = 22; x0, x1 = .16, W - .16; p = (x1 - x0) / n
    for k in range(n): x = x0 + k * p; s.rect(x, 0, x + p * .34, H, r=.56); s.rect(x + p * .34, 0, x + p * .50, H, r=.33); s.rect(x + p * .50, 0, x + p * .84, H, r=.47); s.rect(x + p * .84, 0, x + p, H, r=.74)
    live = Image.new('F', (s.px, s.py), 0.0); L = Sheet(W, H, base=(0, 0, 0, 0))
    L.text('SLOWBOAT', 1.55, 1.02, 5.62, 1.98, slant=.14, g=1); L.rect(1.42, .84, 5.50, .91, g=1); L.text("IT'LL GET THERE.", 1.40, .56, 3.60, .76, face='bc9i', g=1)
    L.text('SLBU 204913 7', 4.20, 2.14, 5.66, 2.34, face='bc', g=1); L.text('22G1', 5.22, .54, 5.62, .72, face='bc', g=1)
    cx, cy = .80, 1.30                                                                                                    # logo: a snail with a container for a shell
    L.poly([(cx - .52, cy - .34), (cx + .30, cy - .34), (cx + .44, cy - .24), (cx + .50, cy + .02), (cx + .50, cy + .22), (cx + .36, cy + .22), (cx + .32, cy + .02), (cx + .22, cy - .16), (cx - .34, cy - .18)], g=1)
    L.rect(cx - .38, cy - .10, cx + .24, cy + .46, g=1); [L.rect(cx - .30 + .15 * k, cy - .02, cx - .24 + .15 * k, cy + .38, g=0) for k in range(4)]
    for q, z in ((.38, .50), (.50, .54)): L.line([(cx + q, cy + .18), (cx + q + .02, cy + z)], .045, g=1); L.ellipse(cx + q + .02, cy + z, .05, g=1)
    L.rect(cx - .70, cy - .06, cx - .46, cy - .02, g=1); L.rect(cx - .64, cy + .12, cx - .46, cy + .16, g=1); L.rect(cx - .68, cy + .30, cx - .46, cy + .34, g=1)
    m = np.asarray(L.im[1], float); jig = np.roll(m, 6, 0) * 0 + m
    a = s.arr(); u, y = grid(s.py); prof = (((u * W - x0) / p) % 1); sh = np.where((prof > .34) & (prof < .84), 5, 0); Y, X = np.mgrid[0:s.py, 0:s.px]; jig = m[(Y - sh) % s.py, X]        # lettering steps with the ribs
    a[..., 1] = jig; a = down(a, SS); u, y = grid(); xm, ym = u * W, (1 - y) * H
    rust = ss(1.75, 2.3, fbm(622, 4, 110, .6) + 1.5 * np.exp(-ym / .20) + 1.0 * np.exp(-(H - ym) / .12) + .7 * ss(.8, 1, equalise(fbm(623, 4, 90, .5, stretch=(1, .04))))); chip = ss(2.2, 2.5, fbm(624, 10, 120, .5)); wear = np.maximum(rust, chip * .8)
    dent = blur(ss(1.2, 2.2, fbm(625, 3, 9, 1)), 3); R = a[..., 0] * (1 - .20 * dent) * (1 - .10 * a[..., 1]); R = mix(R, .20 + .05 * norm(fbm(626, 8, 200, .3)), wear * .85); G = a[..., 1] * (1 - wear * .9); A = mix(.42, .08, wear)
    def bar(x0, y0, x1, y1, t, hi=1):
        nonlocal R, G, A
        d = np.minimum.reduce([xm - x0, x1 - xm, (ym - y0), (y1 - ym)]); k = d > 0; e = ss(.045, .0, d) * hi; R = np.where(k, t * (1 - .45 * wear) + e * np.where((ym - y0 > (y1 - y0) * .5) | (xm - x0 < .04), .14, -.14), R); G = np.where(k, 0, G); A = np.where(k, .35 * (1 - wear), A)
    bar(0, 0, W, .15, .44); bar(0, H - .13, W, H, .60); bar(0, 0, .15, H, .56); bar(W - .15, 0, W, H, .48)
    for q in (0, W - .22): bar(q, 0, q + .22, .19, .66); bar(q, H - .19, q + .22, H, .72)
    for q in (.11, W - .11):
        for z in (.095, H - .095): R = mix(R, .06, ss(1, .8, np.hypot((xm - q) / .055, (ym - z) / .035)))
    for q in (1.75, 3.85): R = np.where((np.abs(xm - q - .25) < .19) & (ym < .115) & (ym > .02), .08, R)                      # fork pockets
    return pack(tone(sharpen(R + white(627) * .02 - .01, .4)), G, 0, A)

def shutter():
    """Roller shutter, 3 x 3 m unit with side rails. G is a crew tag sprayed in the second colour."""
    W, H = 3, 3; s = Sheet(W, H, base=(.5, 0, 0, .3)); n = 24; p = (H - .30) / n
    for k in range(n): y = .16 + k * p; s.blend(0, y, W, y + p, 1.0, r=.5); s.blend(0, y, W, y + p, lambda u, v: ss(.35, .95, v), r=.70); s.blend(0, y, W, y + p, lambda u, v: ss(.45, .0, v), r=.34); s.rect(0, y, W, y + p * .10, r=.15); s.rect(0, y + p * .10, W, y + p * .18, r=.62)
    for k in range(3, n - 5, 4):
        y = .16 + k * p
        for x in np.arange(.42, 2.6, .24): s.rect(x, y + p * .32, x + .12, y + p * .68, r=.20)                       # letterbox slots
    # the tag
    T = Sheet(W, H, base=(0, 0, 0, 0)); f = T.text('NITRO', .34, 1.02, 2.68, 1.86, slant=.22, r=1); D = np.asarray(T.im[0], float); D = resize(D, 1024, 1024, Image.BOX); wd = lambda m, sx, seed: warp(m, fbm(seed, 1, 5, 1.2, 1024) * sx, fbm(seed + 1, 1, 5, 1.2, 1024) * sx)
    D = wd(D, 9, 631); yy, xx = np.mgrid[0:1024, 0:1024]; D = warp(D, 0, np.sin(xx / 1024 * 6.3) * 26); edt = ndi.distance_transform_edt(D < .5); inn = ndi.distance_transform_edt(D > .5); body = ss(4, 6, inn); out = ss(17, 14, edt) * (1 - ss(8, 5, edt)); drop = ss(17, 14, edt); drop = np.maximum(drop, np.roll(drop, (16, 14), (0, 1))) - drop
    hatch = (((xx + yy) / 22) % 1 < .5) * 1.0; tag = np.maximum.reduce([body * (.55 + .45 * ss(420, 700, yy)), out, drop * .9 * hatch]); 
    cr = Sheet(W, H, 1024, base=(0, 0, 0, 0)); cr.line([(1.10, 2.10), (1.02, 2.46), (1.24, 2.30), (1.42, 2.56), (1.60, 2.30), (1.84, 2.48), (1.76, 2.12), (1.10, 2.10)], .05, r=1); cr.line([(.50, .80), (1.2, .74), (2.62, .84)], .045, r=1); [cr.ellipse(q, z, .035, r=1) for q, z in ((1.02, 2.52), (1.42, 2.62), (1.84, 2.54))]
    crown = np.asarray(cr.im[0], float); spray = ss(1.5, 2.6, norm(white(633, 1024) - .5) + 2.2 * blur(np.maximum(tag, crown), 10)) * .35 * (blur(np.maximum(tag, crown), 14) > .06); drips = np.zeros((1024, 1024))
    r = np.random.default_rng(634)
    for q in r.integers(140, 900, 9):
        col = np.nonzero(out[:, q] > .5)[0]
        if len(col): y0 = col.max(); L = r.integers(30, 120); drips[y0:y0 + L, q - 2:q + 2] = .9
    tag = np.maximum.reduce([tag, crown, spray, drips]); tag = np.repeat(np.repeat(tag, 2, 0), 2, 1); a = s.arr(); a[..., 1] = np.maximum(a[..., 1], tag * np.where(a[..., 0] < .22, .5, .95)); a = down(a, SS); u, y = grid(); xm, ym = u * W, (1 - y) * H
    R, G, A = a[..., 0], a[..., 1], a[..., 3]; g = grain('ph_rusty_metal_02', hp=5); wear = ss(1.5, 2.4, fbm(635, 6, 90, .6) + 1.4 * np.exp(-ym / .2)); R = R + g * .014 - .06 * wear; G = G * (1 - .7 * wear); A = mix(A, .2, wear)
    st = equalise(fbm(636, 5, 100, .5, stretch=(1, .03))); R *= 1 - .16 * ss(.7, 1, st)
    foot = ym < .16; R = np.where(foot, .40 + ss(.05, 0, np.abs(ym - .13)) * .22 - ss(.04, 0, ym) * .25, R); G = np.where(foot, 0, G); hs = np.hypot((xm - 1.5) / .13, (ym - .085) / .05); R = mix(R, .12, ss(1.1, .9, hs)); R = mix(R, .7, ss(.55, .4, np.hypot((xm - 1.5) / .10, (ym - .07) / .045)))
    e = np.minimum(xm, W - xm); rail = e < .13; R = np.where(rail, .46 + ss(.03, 0, np.abs(e - .11)) * .2 - ss(.02, 0, e) * .25, R); R = np.where((e > .13) & (e < .17), R * .5, R); G = np.where(rail, 0, G); top = ym > H - .14; R = np.where(top, .52 + ss(.04, 0, H - ym) * .18 - ss(.03, 0, ym - (H - .14)) * .3, R); G = np.where(top, 0, G)
    return pack(tone(sharpen(R, .4)), G, 0, A)

LAYERS = dict(office=office, ribbon=ribbon, curtain=curtain, apartment=apartment, deco=deco, warehouse=warehouse, container=container, shutter=shutter)
