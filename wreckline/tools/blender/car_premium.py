"""PREMIUM, the player's fuel tanker: a polished steel tank and a modern cab on one frame, three axles (the last one lifted). Ten metres of unleaded. Please do not smoke.
  /opt/bvenv/bin/python tools/blender/car_premium.py out.bin [--nolo] [--ao0] [--count]"""
from car_heavy_common import *
import dummy

def face(c, s):
    """Panels, the light brackets in the corners, the funnel-shaped grille, bumper."""
    sk, X, Z, fr, sd, zn, L, W = (s[k] for k in ('sk', 'X', 'Z', 'fr', 'sd', 'zn', 'L', 'W'))
    s['grille'] = rounded(np.concatenate([fr([0, .655], [1.275, 1.275]), fr([.44, 0], [.725, .725])]), [0, .045, .05, 0], closed=False); s['mouth'] = rounded(np.concatenate([fr([0, .60], [.555, .555]), fr([.54, 0], [.445, .445])]), [0, .03, .03, 0], closed=False)
    s['rearwin'] = rounded([(L-.55, 1.62), (L-.001, 1.62), (L-.001, 2.16), (L-.55, 2.16)], [.05, 0, 0, .05])
    u0, u1 = X(.835), X(1.050); out = rounded([(u0+.02, .705), (u1, .705), (u1+.012, 1.300), (u0, 1.300)], .022, 4); st = steps(c, s, [(.735, 'shell'), (.462, 'bumperF')], -4.20, -4.00, .135)
    hd = handle(c, s, s['door'][1]-.17, 1.375); fog = rounded([(X(.72), .478), (X(.93), .478), (X(.95), .528), (X(.735), .528)], .012, 4); gz = (-2.72, -2.45); gill = [rounded(sd([gz[0], gz[1], gz[1], gz[0]+.02], [y, y+.035, y+.085, y+.05]), .010, 3) for y in (1.66, 1.78, 1.90, 2.02)]
    cab_body(c, s, dict(corner=[closed(out)]+[q for p, q in st if p == 'shell'], bumper=[q for p, q in st if p == 'bumperF']+[closed(fog)], door=hd, quarter=[closed(g) for g in gill]), dict(xt=.800, xb=.795, yt=1.350, yb=.64))
    for g in gill: c.recess(sk, closed(g, hole=False), .008, .035, SATIN, BLACK, 'shell', h=.2)
    m = lambda a: lerp(u0, u1, a); lamp(c, s, out, [rounded([(m(.16), 1.272), (m(.90), 1.272), (m(.86), .733), (m(.16), .733)], .02, 5, closed=False)], [(m(.47), y) for y in (1.135, 1.0, .865)], .042, amber=[[(m(.20), 1.232), (m(.62), 1.232)], [(m(.20), .772), (m(.62), .772)]])
    c.recess(sk, closed(fog, hole=False), .008, .03, GLOSSB, BLACK, 'lights'); c.bead(sk, [(X(.745), .503), (X(.90), .503)], .016, .012, .010, LED, 'lights')
    grille(c, s, s['grille'], [(y, lerp(.44, .655, (y-.725)/.55)-.012, .020, .012+.010*i) for i, y in enumerate((1.215, 1.115, 1.015, .915, .815))], edge=CHROME); grille(c, s, s['mouth'], [(.50, .565, .014, .025)], 'bumperF', .06)

def chin(c, s):
    sk, X, Z, zn = s['sk'], s['X'], s['Z'], s['zn']
    u = np.linspace(0, Z(zn+.62), 12); p = sk.P(u, sk.yb(u)); q = s['plan'].n_(u); blade(c, p-F((0, .012, 0)), np.stack([q[:, 0], 0*u, q[:, 1]], -1), np.interp(u, [0, X(.9), u[-1]], [.030, .034, .012]), SATIN, 'bumperF', back=.12, thick=.022); plate(c, (0, .600, float(sk.P(0, .60)[2])-.006), .46, .072, 'FU3L 95', 'bumperF', -1)

def cabinet(c):
    """Valve cabinet under the rear end of the tank; its door is the boot. Behind it: a steel manifold with three taps."""
    if c.lo: box(c, 0, .54, .60, 1.14, 4.12, 4.50, SATIN); return
    IN = CORE; box(c, .515, .54, .60, 1.14, 4.12, 4.50, SATIN); c.box((-.54, 1.12, 4.12), (.54, 1.145, 4.50), SATIN, 'shell', 0, mirror=False); c.box((-.54, .60, 4.12), (.54, .625, 4.50), SATIN, 'shell', 0, mirror=False); c.cap([(-.52, .62, 4.27), (.52, .62, 4.27), (.52, 1.12, 4.27), (-.52, 1.12, 4.27)], (0, 0, 1), IN, 'shell', False); c.cap([(.514, .62, 4.27), (.514, .62, 4.50), (.514, 1.12, 4.50), (.514, 1.12, 4.27)], (-1, 0, 0), IN, 'shell')
    c.tube([(-.50, 1.0, 4.34), (.50, 1.0, 4.34)], .045, INOX, 'shell', 8, mirror=False)
    for x, col in ((-.30, '#a31712'), (0, '#c9a014'), (.30, '#1d5a34')): c.tube([(x, 1.0, 4.34), (x, .84, 4.34), (x, .80, 4.40)], .032, INOX, 'shell', 6, mirror=False); coupling(c, x, .80, 4.44, .045, cap=Style(col, MATTE, .5), axis='z'); c.box((x-.045, .945, 4.395), (x+.045, .965, 4.41), Style(col, MATTE, .5), 'shell', 0, mirror=False)

def premium(lo=False):
    c = Car('premium_lo' if lo else 'premium', lo, r=.54, r2=.54, track=2.02, zF=-3.30, zR=2.60, ls=16); s = cab_shape(W=1.145, zn=-4.485, zb=-2.33, yb=.40, yr=2.64); s['h'] = .125; sk, X, Z, fr, sd, zn, L, W = (s[k] for k in ('sk', 'X', 'Z', 'fr', 'sd', 'zn', 'L', 'W'))
    # ---- cab
    if lo: cab_lo(c, s, True, (.44, .655, .725, 1.275), (.84, 1.045, .71, 1.295), rearwin=True)
    else: face(c, s)
    visor(c, s); truck_mirror(c, s, 1.255, 1.985, zn+.26); cab_inside(c, s, col=Style('#6b5646', CABIN_K, .42)); engine_bay(c, s); wipers(c, s)
    if lo: pass
    else: chin(c, s)
    deflector(c, s, -3.98, -2.36, 2.98); stack(c, .955, -2.20, .95, 2.98)
    if not lo: dummy.put(c, 'shell', (-.52, 1.43, -3.10), (-.52, 1.535, -3.72), lean=10, floor=1.0, grip=.20, legs=False)
    # ---- wheels, frame
    steer(c, seg=36); duals(c, seg=34); tag(c, 3.80, seg=28)
    S = Tank(-2.10, 4.50, 1.89, 1.17, .97, 2.35, .22); TK = tint(INOX, '#d9dce1'); tank(c, S, TK, 11 if lo else 19, .245, () if lo else (-1.45, .25, 2.98))
    rails(c, -2.6, 4.40, cross=(-1.6, -.4, 1.9, 3.3)); running_gear(c, 2.60, prop=-1.4); running_gear(c, 3.80, .615, False)
    coaming(c, S, .44, -1.70, 4.10, .15, n=6); [manlid(c, S.cy+S.ry, z, .20, clamps=0, seg=9) for z in (-1.05, -.10, 1.95, 3.0)]
    fender(c, 2.60, .54, .64, .60, 1.225, st=PAINTS, a0=20, a1=172, n=13); fender(c, 3.80, .615, .60, .60, 1.225, st=PAINTS, a0=8, a1=150, n=13, flap=False)
    fueltank(c, .62, 1.13, .42, .92, -2.10, -1.00); skirt(c, 1.155, .42, .90, -.92, .78, line=(.78, .018, PAINT2S)); manifold(c, .84, 1.84)
    # flanks: name, stripes, warning signs
    PT = tint(PAINTS, smooth=60); stripe(c, S, 1.40, 1.475, -1.62, 4.05, PT, tip=.07); stripe(c, S, 1.365, 1.385, -1.60, 4.03, PAINT2S, tip=.02); tank_text(c, S, 'PREMIUM', .58, 1.98, 1.615, PT, face='BoldItalic', res=2, cuts=3, lift=.005)
    diamond(c, (1.176, 1.80, -1.02), (0, 0, -1), (0, 1, 0), .36)
    # rear: valve cabinet (its door is the boot), lamps in a beam, bar, ladder
    card(c, 'doorR', 1.080, -4.05, -2.93, 1.02, 1.60); c.meta['bays'] = [(1.05, .5, 1.5, -4.40, -2.4, 115)]
    cabinet(c); c.part('trunk'); c.box((-.52, .625, 4.505), (.52, 1.125, 4.535), PAINTS, 'trunk', 0 if lo else .012, mirror=False); c.box((-.10, 1.02, 4.535), (.10, 1.045, 4.552), CHROME, 'trunk', 0, mirror=False)
    box(c, .54, 1.14, .66, .93, 4.42, 4.50, SATIN); el = [(REDL, .08, .92, .84, .93), (REDL, .84, .92, .08, .93), (REDL, .08, .92, .08, .17), (REDL, .16, .52, .30, .70), (AMB, .57, .76, .30, .70)]; rearlamp(c, .92, .795, 4.53, .43, .235, el); c.signs = [TK.col]
    if not lo: [marker(c, (x, S.cy+S.ry+.095, 4.108), (0, 0, 1), Style('#ff1a16', TAIL, .7, .4), .11, .026) for x in (.10, .36)]
    underrun(c, 4.57, .50, .60, arms=.46); ladder(c, -.74, .34, .95, 2.55, 4.62, 7, top=((.40, -.28), (.40, -.66)), S=S); None if lo else plate(c, (0, .725, 4.544), .56, .145, 'TLC 0N3', 'trunk')
    diamond(c, (.52, 2.02, 4.515), (1, 0, 0), (0, 1, 0), .36, mirror=False); adr(c, .52, 1.52, 4.50); None if lo else no_smoking(c, (0, 2.36, 4.515), (1, 0, 0), (0, 1, 0), .15)
    # the hatch in the middle: a neck full of petrol, the lid is part 'extra'
    c.piv.update(doorR=[1.13, 1.2, -4.13], doorL=[-1.13, 1.2, -4.13], bumperF=[-1.08, .52, -4.06], hood=[0, 1.35, -4.47], lights=[0, .96, -4.45], extra=[-.46, 2.94, .95], trunk=[0, 1.12, 4.52], bumperR=[-1.14, .52, 4.5])
    y = S.cy+S.ry; None if lo else c.turn([(y-.02, .30), (y+.10, .30), (y+.10, .27), (y+.0, .27), (y+.0, 0)], 24, [GALV, INOX, IRON, Style('#8a4f10', MATTE, .95)], 'shell', (0, 0, .95), 'y', mirror=False, flip=True, ang=30); manlid(c, y+.10, .95, .33, PAINT2S, 'extra', 8, .02, cap=INOX, seg=28)
    for x in (.44,): pipe(c, [(x, y+.14, -1.60), (x, y+.27, -1.50), (x, y+.27, 3.95), (x, y+.14, 4.05)], .014, CHROME, seg=6, mirror=True)
    if not lo: [marker(c, (1.156, .50, z), (1, 0, 0), AMB) for z in (-.78, .62)]
    c.meta['tailbox'] = (.6, 1.0); c.meta.update(lamps=[[-.93, 1.0, -4.50], [.93, 1.0, -4.50]], tails=[[-.92, .78, 4.53], [.92, .78, 4.53]], exhaust=[[-.99, 3.0, -2.08], [.99, 3.0, -2.08]])
    return c

if __name__ == '__main__': run(premium)
