"""OLD FLAME: the engine is outside, and so is the noise. A hot rod as a workshop would build it today: boat-tailed speedster tub, polished V8 with eight trumpets, blued pipes, laced wheels.
  /opt/bvenv/bin/python tools/blender/car_oldflame.py out.bin [--nolo --ao0 --count --facing]
Parts: 0 tub, frame, axles, engine, radiator shell, cockpit, driver  1/2 nerf bars (tank in front)  3 cowl lid  4 rear deck with two head fairings  5/6 doors  7/8 mirrors  9 drag chute  10-13 wheels
14 low windscreen  15 wind stop between the hoops  16/17 wind wings  18 lamps  19 intake with the trumpets."""
from car_open_common import *
RAIL = Style('#ffffff', PAINT2, .72); TAN_ = Style('#6f3b1f', MATTE, .46); TAND = Style('#4f2a15', MATTE, .40); STRAP = Style('#c39a2a', MATTE, .25); CARPET = Style('#1a1613', MATTE, .08); TURNED = Style('#a8abb0', METAL, .72); TW = Style('#222223', RUBBER, .34, 1.0); TR = Style('#262627', RUBBER, .2, 0.0); SATN = Style('#9b9ea3', METAL, .58)
HEAT = lambda s: tuple(np.clip(np.array([np.interp(s, [0, .10, .22, .36, .52, 1], q) for q in ([120, 96, 118, 176, 206, 214], [112, 98, 84, 142, 196, 214], [112, 132, 128, 98, 176, 214])]), 0, 255))      # blue at the head, purple, straw, then bright
PIPE = Style('#d6d6d6', METAL, .96)

# ------------------------------------------------------------------ the tub
def tub_shape():
    plan = Plan([(0, -.500), (.20, -.500), (.345, -.496), (.400, -.44), (.420, -.26), (.452, .0), (.488, .30), (.503, .58), (.488, .85), (.425, 1.10), (.335, 1.35), (.230, 1.58), (.115, 1.715), (0, 1.735)]); z = lambda v: float(plan.at_z(v)); L = plan.L; e = (0, L)
    hump = lambda x, zz: .112*bell((np.abs(x)-.205)/.175)*(1-ramp(zz, .90, 1.66))*ramp(zz, .60, .84); dip = lambda x, zz: -.050*bell((zz-.38)/.46)*ramp(np.abs(x), .22, .42)
    top = crown(centre=[(-.60, .926), (-.30, .950), (0, .975), (.40, .985), (.85, .980), (1.10, .942), (1.35, .878), (1.60, .802), (1.80, .750)], drop=[(-.5, .062), (0, .085), (.4, .095), (.9, .085), (1.3, .075), (1.7, .05)], X=[(-.5, .37), (0, .43), (.5, .48), (.9, .46), (1.3, .335), (1.7, .15)], p=2.6, feats=[hump, dip])
    st = [0, z(-.46), z(-.2), z(.2), z(.6), z(1.0), z(1.35), z(1.6), L]; row = lambda *v: list(zip(st, [a/100 for a in v]))
    rows = [(0, row(1.0, 3.0, 5.5, 8.0, 8.5, 8.0, 7.5, 7.0, 8.0)), (.16, row(.5, 1.2, 2.6, 4.0, 4.4, 4.0, 3.8, 4.0, 4.6)), (.36, row(.3, .3, .9, 1.6, 1.8, 1.5, 1.6, 1.8, 2.0)), (.60, row(.8, .5, 0, 0, 0, 0, .2, .4, .5)), (.80, row(2.6, 1.8, .4, .2, .3, .2, 0, 0, 0)), (1, row(4.8, 3.6, 1.8, 2.0, 2.0, 1.8, 1.5, 1.2, 1.0))]
    hi = cf([(0, .770), (z(-.4), .772), (z(0), .770), (z(.5), .772), (z(.95), .782), (z(1.3), .768), (z(1.6), .744), (L, .736)], e); c1 = crease(hi, [(z(-.44), 0), (z(-.40), 0), (z(-.15), .52), (z(.4), .72), (z(1.0), .66), (z(1.45), .50), (z(1.66), .2), (L, .2)], .15, .006)
    lo = cf([(0, .50), (z(.3), .485), (z(.9), .52), (z(1.4), .64), (L, .69)], e); c2 = crease(lo, [(z(-.36), 0), (z(-.25), 0), (z(.1), .34), (z(.7), .34), (z(.98), 0), (z(1.05), 0)], .12, .010)
    sk = Skin(plan, bottom=[(0, .448), (z(-.46), .440), (z(-.28), .392), (z(-.02), .350), (z(.55), .352), (z(.85), .385), (z(1.1), .470), (z(1.4), .575), (z(1.62), .635), (L, .650)], rows=rows, top=top, ra=[(0, .022), (z(0), .026), (z(1), .03), (L, .02)], rb=[(0, .025), (z(0), .032), (z(1), .038), (L, .022)], feats=[c1, c2])
    return dict(sk=sk, top=top, plan=plan, z=z, L=L, hi=hi, lo=lo, creases=[c1, c2])

def tub_lines(s):
    sk, z, L = s['sk'], s['z'], s['L']; lift = lambda p: sk.at_top(*F(p).T); us = np.linspace(-.02, L+.02, 400); ln = dict(sill=np.stack([us, sk.yb(sk.fold(us))], -1), c0=seg((0, .2), (0, 1.6), 60), cL=seg((L, .2), (L, 1.4), 60))
    cx = bend([(-.03, .050), (.12, .050), (.26, .058), (.365, .085), (.405, .20), (.422, .44), (.412, .68), (.382, .845), (.27, .868), (.12, .872), (-.03, .872)], 120); hx = rounded([(-.03, -.398), (.308, -.398), (.366, -.092), (-.03, -.092)], [0, .045, .030, 0], 6, closed=False); tx = bend([(.36, .74), (.388, .90), (.345, 1.10), (.268, 1.33), (.180, 1.52), (.095, 1.612), (-.03, 1.618)], 80)
    s.update(cock=cx, hoodx=hx, trunkx=tx); ln['belt'], ln['hood'], ln['trunk'] = lift(cx), lift(np.concatenate([hx[:-1], hx[-2:-1]*[0, 1]+[.310, 0]])), lift(tx); sd = lambda *p: bend([(z(a), b) for a, b in p], 30)
    def door(a, zt): q = sd(*a); xs = np.linspace(.470, .325, 14); return np.concatenate([q, lift(np.stack([xs, 0*xs+zt], -1))[2:]])
    ln['doorF'] = door([(.115, .30), (.105, .45), (.080, .70), (.080, .84)], .082); ln['doorR'] = door([(.600, .30), (.640, .45), (.690, .66), (.700, .84)], .702); s['ln'] = ln; return ln

def tub_body(c, s):
    sk, z, L = s['sk'], s['z'], s['L']; ln = tub_lines(s); f = Field(s['top']); X0 = seg((0, -3), (0, 3), 60)
    us, rows, fl = fw = mesh_flow(sk, np.unique(np.r_[even(0, z(-.46), .06), even(z(-.46), z(1.0), .062), even(z(1.0), L, .055)]), [s['lo'], s['hi']], s['creases'], h=.056, over=(.045, .10, .16, .23, .30, .37, .44)); pan = lambda names, st, part, holes=(), h=.065, **k: c.panel(sk, [Loop(between([(ln[a] if isinstance(a, str) else a, b) for a, b in names]), h=h)]+list(holes), st, part, *fw, band=.040, **k)
    mid = lambda u, a, b: seg((u, a), (u, b), 12)
    ha, _ = flush(c, sk, rounded([(z(.50), .808), (z(.640), .808), (z(.640), .830), (z(.50), .830)], .010, 4), 'doorR', st=POL), 0
    # skin up to a seam just inside the shoulder; the top round the cowl lid is a piece of its own, because the chart of the skin folds over at the front corners
    us_ = np.r_[-.03, 0, even(.06, z(-.46), .05), even(z(-.40), z(.02), .06), z(.055), z(.10), z(.15)]; sm = np.stack([us_, sk.qb(us_)+.010+.080*ramp(us_, z(-.30), z(.07))], -1); ck = s['cock']
    pan([('c0', 'mid'), ('sill', 'sill'), ('doorF', 'gap'), ('belt', 'hole'), (sm[::-1], 'seam*')], PAINTS, 'shell'); sx = sk.P(*sm.T)[:, [0, 2]]
    c.panel(f, [Loop(between([(seg((0, -.6), (0, -.25), 9), 'mid'), (s['hoodx'], 'gap'), (seg((0, -.25), (0, .3), 9), 'mid'), (ck[ck[:, 1] < .3], 'hole'), (sx[::-1], 'seam*')]))], PAINTS, 'shell', even(0, .42, .06), list(even(-.46, .06, .06)))
    pan([('doorF', 'gap'), ('sill', 'sill'), ('doorR', 'gap'), ('belt', 'hole')], PAINTS, 'doorR', ha, back=TAND, thick=.030)
    pan([('doorR', 'gap'), ('sill', 'sill'), ('cL', 'mid'), ('trunk', 'gap'), ('belt', 'hole')], PAINTS, 'shell')
    hq = [(s['hoodx'], 'gap'), (F([s['hoodx'][-1], s['hoodx'][0]]), 'mid')]; c.panel(f, [Loop(hq)], PAINTS, 'hood', even(0, .4, .06), list(even(-.40, -.08, .06)))
    if c.hi: c.panel(Inside(f, .016), [Loop([(q_[0], 'flat') for q_ in hq])], BLK, 'hood', even(0, .4, .065), list(even(-.40, -.08, .08)), edge=False)
    ck = s['cock']; q = between([(ck[ck[:, 1] > .70][::-1], 'gap'), (s['trunkx'], 'gap'), (seg((0, 1.8), (0, .5), 60), 'mid')]); c.panel(f, [Loop(q)], PAINTS, 'trunk', even(0, .42, .048), list(even(.86, 1.64, .055)))
    if c.hi: c.panel(Inside(f, .018), [Loop([(q_[0], 'flat') for q_ in q])], BLK, 'trunk', even(0, .42, .052), list(even(.86, 1.64, .075)), edge=False)
    for ln_, st in ((s['hoodx'], BLK), (s['trunkx'][s['trunkx'][:, 1] > .86], BLK)):      # black ledges under the lids, so that the gaps are dark and an open lid has a seat
        q = thin(ln_, .09, 20); m = F([.10, -.25 if ln_ is s['hoodx'] else 1.05]); d = np.stack([np.gradient(q[:, 1]), -np.gradient(q[:, 0])], -1); d = unit(d); d *= np.sign(dot(d, q-m))[:, None]; G = [np.stack([np.maximum(p_[:, 0], 0), s['top'](p_[:, 0], p_[:, 1])-h_, p_[:, 1]], -1) for p_, h_ in ((q+d*.015, .010), (q-d*.022, .016), (q-d*.022, .05))]; c.grid(np.stack(G), st, look=(0, 1, 0))
    if c.hi:      # louvres in the cowl, coachline along the shoulder
        for i in range(5):
            z0 = -.345+i*.048; w = .085; x = np.linspace(.075, .075+w*2, 5); e = np.r_[0, .8, 1, .8, 0]; G = np.stack([np.stack([x, s['top'](x, 0*x+z0)+.0022, 0*x+z0], -1), np.stack([x, s['top'](x, 0*x+z0+.024)+.0022+.011*e, 0*x+z0+.024], -1), np.stack([x, s['top'](x, 0*x+z0+.027)+.0010, 0*x+z0+.027], -1)]); c.grid(G[:2], PAINTS, 'hood', 50, look=(0, 1, 0)); c.grid(G[1:], INKK, 'hood', look=(0, 0, 1))
        for u0, u1, pt in ((z(-.47), float(np.interp(.75, ln['doorF'][:28, 1], ln['doorF'][:28, 0]))-.004, 'shell'), (float(np.interp(.75, ln['doorF'][:28, 1], ln['doorF'][:28, 0]))+.004, float(np.interp(.75, ln['doorR'][:28, 1], ln['doorR'][:28, 0]))-.004, 'doorR'), (float(np.interp(.75, ln['doorR'][:28, 1], ln['doorR'][:28, 0]))+.004, z(1.62), 'shell')):
            u = np.linspace(u0, u1, max(4, round((u1-u0)/.075))); w = np.interp(u, [z(-.47), z(1.0), z(1.62)], [.0050, .0042, .0010]); y = s['hi'](u)-.022; c.grid(np.stack([Off(sk, .0022).P(u, y-w), Off(sk, .0022).P(u, y+w)]), PAINT2S, pt, look=(1, 0, 0))

def cockpit(c, s):
    top, cx = s['top'], s['cock']; i = slice(4, -4); p = cx[i]; p = thin(p, .054, 11); k = len(p); xi = lambda d: p-np.stack([np.gradient(p[:, 1]), -np.gradient(p[:, 0])], -1)/np.linalg.norm(np.gradient(p, axis=0), axis=1)[:, None]*-d*-1; yr = top(p[:, 0], p[:, 1]); FL = .385
    ring = lambda d, y: np.stack([xi(d)[:, 0].clip(0), y, xi(d)[:, 1]], -1)
    # padded roll round the opening, walls, floor
    P = np.stack([p[:, 0], yr+.004, p[:, 1]], -1); P[0, 0] = P[-1, 0] = 0; 
    if c.hi:      # the piece of the roll above the door belongs to the door
        i0 = int(np.argmax(P[:, 2] > .084)); i1 = len(P)-int(np.argmax(P[::-1, 2] < .700)); cut = lambda a, b, z: a+(b-a)*(z-a[2])/(b[2]-a[2]); A, B = cut(P[i0-1], P[i0], .084), cut(P[i1-1], P[i1], .700); e = F((0, 0, .003))
        c.rod(np.concatenate([P[:i0], [A-e]]), .0165, TAN_, bend=0, seg=6); c.rod(np.concatenate([[A+e], P[i0:i1], [B-e]]), .0165, TAN_, 'doorR', bend=0, seg=6, caps=True); c.rod(np.concatenate([[B+e], P[i1:]]), .0165, TAN_, bend=0, seg=6)
    c.grid(np.stack([ring(.012, yr-.004)]+([ring(.020, yr*0+.72)] if c.hi else [])+[ring(.050, yr*0+FL)]), TAN_, look=lambda q: np.stack([-q[..., 0], 0*q[..., 0], -(q[..., 2]-.46)], -1)); c.grid(F([[(0, FL, .02), (0, FL, .90)], [(.36, FL, .06), (.36, FL, .86)]]), CARPET, look=(0, 1, 0))
    c.grid(F([[(0, .47, -.43), (0, FL, .06)], [(.30, .47, -.43), (.335, FL, .06)], [(.300, .835, -.40), (.355, .860, .04)]]), CARPET, look=(-1, 1, 0)); c.cap([(0, .465, -.425), (.30, .465, -.425), (.30, .840, -.400), (0, .885, -.400)], (0, 0, 1), CARPET)
    # bench with pleats, one half drawn; back rest runs up into the head fairings
    n = 17 if c.hi else 3; x = np.linspace(0, .372, n); pl = .010*np.abs(np.sin(x/.372*math.pi*8))**.7 if c.hi else 0*x; ed = np.clip((x-.300)/.072, 0, 1)**2; ed2 = np.clip((.030-x)/.03, 0, 1)**2
    prof = [(.160, .400, 0, 0), (.150, .455, .3, 0), (.175, .490, 1, .010), (.32, .492, 1, .016), (.50, .470, 1, .014), (.585, .458, .6, 0)]; c.grid(F([np.stack([x, y+pl*k-(ed+ed2)*.022, 0*x+zz], -1) for zz, y, k, b in prof]), TAN_, ang=70, look=(0, 1, -.6))
    prof = [(.560, .455, .3), (.600, .500, 1), (.650, .640, 1), (.705, .790, 1), (.738, .890, 1), (.765, .930, .5), (.846, .946, 0)]; c.grid(F([np.stack([x*(1-.02*j), y+.0*pl, zz-pl*k*1.0+(ed+ed2)*.030], -1) for j, (zz, y, k) in enumerate(prof)]), TAN_, ang=70, look=(0, .3, -1))
    zb = .868; X = np.linspace(0, .392, 13 if c.hi else 5); yt = top(X, 0*X+zb+.012)-.004; c.grid(np.stack([np.stack([X, 0*X+.93, 0*X+.842], -1), np.stack([X, np.minimum(yt, .985), 0*X+.856], -1), np.stack([X, yt, 0*X+zb], -1)]), TAN_, ang=60, look=(0, .2, -1))
    # dashboard: turned metal under the padded edge, three small dials
    xs = np.linspace(-.375, .375, 9 if c.hi else 3); yd = top(xs, 0*xs+.05)-.022; zd = .052+.10*(xs/.4)**2; c.grid(np.stack([np.stack([xs, yd, zd], -1), np.stack([xs, yd-.115, zd-.012], -1), np.stack([xs, yd-.125, zd-.05], -1)]), TURNED, look=(0, 0, 1), mirror=False)
    if c.lo: c.driver((-.200, .455, .37), (-.200, .845, .045), s=.95); return
    for xx, r in ((-.290, .034), (-.200, .046), (-.110, .034), (.02, .024), (.09, .024)):
        q = F((xx, float(np.interp(xx, xs, yd))-.060, float(np.interp(xx, xs, zd))-.004)); c.lathe([(-.004, r*1.10), (.009, r*1.08), (.003, r*.93)], 12, POL, mirror=False, M=look(q, (0, .08, 1))); a = 2*math.pi*np.arange(12)/12; c.cap(q+np.stack([r*.93*np.cos(a), r*.93*np.sin(a), 0*a+.0035], -1), (0, 0, 1), Style('#0b0c0e', MATTE, .5), 'shell', False); c.cap(q+F([(-.0015, 0, .0045), (.0015, 0, .0045), (r*.55, r*.55, .0045), (r*.50, r*.60, .0045)]), (0, 0, 1), Style('#ffb36b', GLOW, .5, .35), 'shell', False)
    # wheel: leather rim on three drilled spokes; tall lever, belts, driver
    W = (-.200, .845, .045); M = mov(*W)@rot('x', -24); a = np.linspace(0, 2*math.pi, 25)[:-1]; R = np.stack([.165*np.sin(a), .165*np.cos(a), 0*a], -1); o = unit(R); q = np.linspace(0, 2*math.pi, 6, endpoint=False); c.grid(app(M, R[:, None]+(o[:, None]*np.cos(q)[None, :, None]+F((0, 0, 1))*np.sin(q)[None, :, None])*.0130), TAND, 'shell', 70, wu=True, wv=True, mirror=False); k8 = 2*math.pi*np.arange(6)/6
    with c.at(M):
        for t in (90, 210, 330): c.slab([(.03, -.016), (.160, -.010), (.160, .010), (.03, .016)], .005, POL, holes=[F([l+R_*np.cos(k8), R_*np.sin(k8)]).T for l, R_ in ((.070, .0085), (.098, .0070), (.124, .0058))], M=rot('z', t), mirror=False)
        c.lathe([(-.03, .038), (.012, .038), (.018, .030), (.018, 0)], 14, [POL, POL, BLK], mirror=False, M=rot('y', -90)); c.rod([(0, 0, -.02), (0, 0, -.30)], .017, POL, mirror=False)
    c.rod([(.015, FL, .06), (.015, .60, .02), (.030, .790, .055)], .0085, POL, bend=.10, mirror=False, seg=7); c.lathe([(-.018, .010), (-.010, .020), (.006, .026), (.020, .020), (.027, .008), (.028, 0)], 12, Style('#efe6d3', MATTE, .9), mirror=False, M=look((.031, .800, .057), (.1, 1, .15)), ang=70)
    c.driver((-.200, .455, .37), W, lean=18, s=.95, grip=.165, tilt=24, floor=FL+.01, reach=.74, boots=False, suit='#20242b', helmet='#ece7da', accent='#c39a2a')
    for sx in (1, -1): c.sweep([(.20+sx*.05, .975, .790), (.20+sx*.06, .90, .728), (.20+sx*.06, .74, .672), (.20+sx*.05, .60, .618), (.20+sx*.02, .505, .50), (.20-sx*.02, .500, .40)], [(1, 0, 0)]*6, [(-.020, .003), (.020, .003), (.020, -.001), (-.020, -.001)], STRAP, 'shell', ups=[(0, .4, -.9)]*4+[(0, 1, -.3), (0, 1, 0)], mirror=False)
    c.lathe([(0, .026), (.010, .026), (.013, .020), (.013, 0)], 10, POL, mirror=False, M=look((.20, .503, .44), (0, 1, -.1)))

def hoops(c):
    """Two polished hoops behind the heads, with a brace each."""
    c.rod([(.090, .90, .905), (.090, 1.225, .885), (.120, 1.300, .880), (.290, 1.300, .880), (.320, 1.225, .885), (.320, .90, .905)], .0165, POL, bend=[0, .07, .06, .06, .07, 0], seg=9 if c.hi else 7, da=26)
    if c.hi: c.rod([(.205, 1.296, .885), (.205, .98, 1.17)], .012, POL, seg=8); 0

# ------------------------------------------------------------------ frame, axles, springs
def chassis(c):
    r = c.rod; mz = c.zF; 
    # rails: a tapered box section, drawn in below the tub, kicked up over the rear axle
    P = route([(.225, .400, -1.66), (.262, .400, -1.30), (.310, .400, -.45), (.330, .385, .60), (.300, .395, .88), (.255, .560, 1.15), (.235, .575, 1.62)], [0, .2, .3, .3, .12, .15, 0], 22, c.lo); h = np.interp(P[:, 2], [-1.66, -1.25, -.4, .9, 1.62], [.030, .050, .056, .050, .034]); t = unit(np.gradient(P, axis=0)); o = unit(np.cross((0, 1, 0), t))*-1; b = .006
    pr = lambda w, a: F([(-w, -a), (-w, a), (w, a), (w, -a)]) if c.lo else F([(-w, -a+b), (-w, a-b), (-w+b, a), (w-b, a), (w, a-b), (w, -a+b), (w-b, -a), (-w+b, -a)]); G = np.stack([P[i]+o[i]*pr(.024, h[i])[:, :1]+F((0, 1, 0))*pr(.024, h[i])[:, 1:] for i in range(len(P))]); c.grid(G, RAIL, ang=50, wv=True); c.cap(G[0], (0, 0, -1), RAIL); c.cap(G[-1], (0, 0, 1), RAIL)
    for zz, y, R in () if c.lo else ((-1.60, .400, .022), (-.50, .385, .024), (.20, .375, .024), (1.60, .575, .018)): x = float(np.interp(zz, P[:, 2], P[:, 0])); r([(-x, y, zz), (x, y, zz)], R, RAIL, seg=8, mirror=False)
    c.hi and c.grid(F([[(0, y0, z0), (w, y0, z0)] for z0, w, y0 in ((-.48, .30, .452), (-.28, .33, .396), (-.02, .355, .346), (.20, .375, .345), (.60, .385, .345), (.88, .365, .375))]+[[(0, .46, 1.12), (.33, .46, 1.12)], [(0, .640, 1.60), (.17, .640, 1.60)]]), BLK, look=(0, -1, 0))
    # front: dropped forged beam with holes, long hairpin arms, thin spring dampers, steering
    if c.hi:
        y = lambda x: np.interp(x, [0, .36, .50, .56, .64], [.300, .300, .322, .356, .360]); xs = F([0, .20, .36, .44, .50, .56, .60, .625]); H = np.interp(xs, [0, .36, .56, .625], [.030, .030, .026, .030]); I_ = [(-1, 1), (-1, .62), (-.25, .52), (-.25, -.52), (-1, -.62), (-1, -1), (1, -1), (1, -.62), (.25, -.52), (.25, .52), (1, .62), (1, 1)]
        G = np.stack([np.stack([np.full(12, x), y(x)+F(I_)[:, 1]*hh, mz+F(I_)[:, 0]*.018], -1) for x, hh in zip(xs, H)]); c.grid(G, POL, ang=30, wv=True); c.cap(G[-1], (1, 0, 0), POL)
    else: r([(0, .30, mz), (.45, .30, mz), (.62, .36, mz)], .03, POL)
    hub = F((.640, c.r, mz)); c.hi and (c.lathe([(-.055, 0), (-.055, .021), (.055, .021), (.055, 0)], 10, POL, M=look(hub, (.08, 1, 0))), c.lathe([(-.03, .030), (.05, .036), (.05, 0)], 12, SATN, M=mov(*hub)))
    for a, b_ in (((.520, .350, mz+.02), (.335, .415, -.40)), ((.520, .285, mz+.02), (.335, .395, -.40)))[:1 if c.lo else 2]: r([a, b_], .0115, POL, seg=7)
    if c.hi:
        c.brick((.520, .318, mz+.012), (.022, .100, .040), POL, r=.005); c.lathe([(-.020, 0), (-.020, .024), (.020, .024), (.020, 0)], 10, POL, M=look((.345, .405, -.385), (1, 0, 0)))
        r([(-.590, .305, mz+.125), (.590, .305, mz+.125)], .010, POL, mirror=False, seg=7); r([(.640, .36, mz+.02), (.600, .305, mz+.125)], .012, SATN, seg=6)
        c.shock((.430, .335, mz-.035), (.300, .640, mz-.035), body=.021, spring=.036, wire=.0055, turns=7, st=PAINT2S, seg=8); c.brick((.285, .625, mz-.030), (.050, .040, .022), RAIL, r=.004); r([(.262, .430, mz-.03), (.285, .640, mz-.03)], .014, RAIL, seg=7); r([(-.285, .640, mz-.03), (.285, .640, mz-.03)], .012, RAIL, seg=7, mirror=False)
    # rear: polished centre with a ribbed cover, axle tubes, ladder bars, spring dampers leaning out
    y2, z2 = c.r2, c.zR; r([(.10, y2, z2), (.52, y2, z2)], .036, SATN, seg=12)
    if c.hi:
        c.lathe([(-.150, .060), (-.120, .085), (-.060, .128), (.0, .140), (.060, .128), (.080, .100), (.085, .0)], 16, POL, mirror=False, M=look((0, y2, z2), (0, 0, 1)), ang=50)
        for i in range(-3, 4): c.brick((i*.024, y2, z2+.092), (.006, .175-.012*abs(i)**1.4, .020), POL, r=0, mirror=False)
        for i in range(8): a = 2*math.pi*(i+.5)/8; c.bolt((.112*math.cos(a), y2+.112*math.sin(a), z2+.070), (0, 0, 1), .007, mirror=False)
        c.lathe([(0, .098), (.05, .060), (.09, .040)], 12, SATN, M=look((.07, y2, z2), (1, 0, 0))); r([(0, .44, z2-.14), (0, .43, .55)], .033, SATN, mirror=False, seg=10)
        for a, b_ in (((.430, .485, z2-.02), (.345, .420, .62)), ((.430, .390, z2-.02), (.345, .395, .62))): r([a, b_], .0125, POL, seg=7)
        c.brick((.430, .438, z2), (.020, .150, .050), POL, r=.005); c.shock((.385, .400, z2+.075), (.300, .800, z2+.015), body=.026, spring=.044, wire=.0070, turns=7, st=PAINT2S); r([(-.300, .800, z2+.015), (.300, .800, z2+.015)], .015, RAIL, mirror=False, seg=8); r([(.250, .570, z2+.02), (.262, .800, z2+.015)], .014, RAIL, seg=7)
        r([(-.35, .365, z2+.10), (.25, .520, z2+.12)], .009, POL, mirror=False, seg=6)
        # what the rear deck covers: tank with straps, battery, cloth
        c.lathe([(-.27, 0), (-.27, .085), (-.255, .115), (-.235, .125), (.235, .125), (.255, .115), (.27, .085), (.27, 0)], 18, SATN, mirror=False, M=mov(0, .765, 1.02), ang=50); [c.lathe([(-.012, .1268), (.012, .1268)], 18, TAND, M=mov(x, .765, 1.02)) for x in (.12,)]
    c.grid(F([[(0, .640, .885), (.40, .640, .885)], [(0, .640, 1.12), (.36, .640, 1.12)], [(0, .690, 1.58), (.14, .690, 1.58)]]), CARPET, look=(0, 1, 0)); c.cap([(0, .62, .886), (.41, .62, .886), (.37, .90, .886), (0, .93, .886)], (0, 0, 1), BLK)

# ------------------------------------------------------------------ the engine
EZ = -.905; EY = .500      # middle of the block, crank height
def engine(c):
    b, r = c.brick, c.rod
    if c.lo: b((0, .55, EZ), (.34, .36, .58), SATN, r=0, mirror=False); c.brick((.20, .72, EZ), (.13, .10, .54), PAINT2S, r=0, M=rot('z', -45)); [r([(.24, .64, EZ+z), (.42, .60, EZ+z+.04), (.60, .92, EZ+z+.16)], .024, PIPE, bend=0) for z in (-.20, -.06, .08, .22)]; return
    b((0, .420, EZ), (.225, .190, .560), CAST, r=.02, mirror=False); b((0, .310, EZ+.01), (.190, .070, .500), POL, r=.018, mirror=False)
    for i in range(6): b((0, .277, EZ-.19+i*.078), (.150, .016, .010), POL, r=0, mirror=False)
    H = mov(.135, .610, EZ)@rot('z', -45); cov = rounded([(-.066, 0), (.066, 0), (.058, .056), (-.058, .056)], [.004, .004, .018, .018], 4)
    with c.at(H):      # one bank: block side, head, ribbed cover
        b((0, -.085, 0), (.150, .130, .545), CAST, r=.008); b((0, .015, 0), (.165, .075, .560), SATN, r=.008); G = np.stack([np.stack([cov[:, 0]*k, .052+cov[:, 1]*k2, 0*cov[:, 0]+zz], -1) for zz, k, k2 in ((-.268, .90, .82), (-.260, 1, 1), (.260, 1, 1), (.268, .90, .82))]); c.grid(G, PAINT2S, ang=40, wv=True); c.cap(G[0], (0, 0, -1), PAINT2S); c.cap(G[-1], (0, 0, 1), PAINT2S)
        for i in range(-3, 4): b((i*.0155, .1105, 0), (.0050, .010, .460), POL, r=0)
        for zz in (-.17, .17): c.lathe([(0, .013), (.012, .012), (.016, .007), (.016, 0)], 10, POL, M=look((0, .114, zz), (0, 1, 0)))
        for i in range(4): zz = (i-1.5)*.138; b((.085, .010, zz), (.010, .052, .066), POL, r=0); c.lathe([(0, .011), (.030, .009), (.034, 0)], 6, PAINT2S, M=look((.088, .045, zz+.034), (1, .5, 0)))
    # pipes: four a side, out, back and up, each cut off square; blue and straw next to the head
    for i in range(4):
        zz = EZ+(i-1.5)*.138; p0 = app(H, (.088, .008, zz-EZ)); q = [p0, p0+F((.055, -.055, .0)), p0+F((.150, -.060, .050)), p0+F((.225, .035, .120)), p0+F((.302, .300, .215))]; P, t = r(q, .0235, PIPE, bend=[0, .055, .09, .15, 0], seg=9, da=24, col=HEAT); c.pipe_end(P[-1]+t[-1]*.014, t[-1], .0280, BRUSHED, seg=8, deep=.10, back=.030, lip=.008); c.lathe([(0, .031), (.012, .030), (.014, .0235)], 10, POL, M=look(p0, F((.707, -.707, 0))))
        if i == 0: tip = P[-1]
        ex = c.meta.setdefault('exhaust', []); [ex.append([round(s*P[-1][0], 3), round(P[-1][1]+.02, 3), round(P[-1][2]+.01, 3)]) for s in (-1, 1)] if i in (1, 3) else None
    # front: wheels and belt, pump, alternator, fan
    zf = EZ-.290
    for x, y, R, w in ((0, .425, .074, .030), (0, .610, .052, .026), (-.165, .730, .034, .026), (.165, .690, .040, .026)): c.lathe([(-.030, R*.9), (0, R), (w, R), (w, R*.80), (w-.010, R*.66), (w+.004, R*.24), (w+.004, 0)], 16, [SATN, BLK, POL, POL, SATN, POL], mirror=False, M=look((x, y, zf), (0, 0, -1)))
    c.lathe([(0, .056), (.10, .056), (.112, .046), (.112, 0)], 14, SATN, mirror=False, M=look((.165, .690, zf+.005), (0, 0, 1)))
    loop = F([(-.076, .40), (.076, .40), (.207, .680), (.180, .728), (-.150, .764), (-.200, .735)]); n = len(loop); B = np.concatenate([[loop[i], (loop[i]+loop[(i+1) % n])/2] for i in range(n)]); G = np.stack([np.stack([B[:, 0]*1, B[:, 1], 0*B[:, 0]+zf-z_], -1) for z_ in (.006, .022)]); cen = B.mean(0); c.grid(G, INKK, wv=True, mirror=False, look=lambda p: p-F((cen[0], cen[1], zf))); 
    fc = F((0, .610, zf-.055)); c.lathe([(0, .040), (.016, .040), (.020, .024), (.030, .020), (.030, 0)], 12, POL, mirror=False, M=look(fc, (0, 0, -1)))
    with c.at(look(fc, (0, 0, -1))), c.rep(ring_of(6)): u = F([.035, .10, .168]); c.grid(np.stack([np.stack([.004+.016*s*(1-.3*u/.17), u, s*np.interp(u, [.03, .168], [.020, .034])], -1) for s in (-1, 0, 1)], 1), POL, look=(1, 0, 0), mirror=False); c.grid(np.stack([np.stack([.0025+.016*s*(1-.3*u/.17), u, s*np.interp(u, [.03, .168], [.020, .034])], -1) for s in (-1, 0, 1)], 1), SATN, look=(-1, 0, 0), mirror=False)
    # ignition at the back, wires in looms, hoses to the radiator, coil on the firewall
    d = F((0, .700, EZ+.325)); c.lathe([(0, .030), (.06, .030), (.062, .044), (.100, .044), (.112, .036), (.115, 0)], 14, [POL, POL, BLK, BLK, BLK], mirror=False, M=look(d, (0, 1, .1)))
    for i in range(4): zz = EZ+(i-1.5)*.138+.034; e = app(H, (.120, .062, zz-EZ)); r([d+F((.020, .112, -.02+.012*i)), (.075+.006*i, .860-.006*i, EZ+.300-.012*i), app(H, (.010+.012*i, .135, .235)), app(H, (.085, .112, zz-EZ+.02)), e], .0042, PAINT2S, bend=.03, seg=4, da=50)
    r([(.090, .905, -1.400), (.090, .885, -1.30), (.060, .800, -1.22), (.040, .760, -1.185)], .020, HOSE, bend=.05, seg=9, mirror=False); r([(-.120, .470, -1.400), (-.130, .450, -1.28), (-.060, .520, zf+.02)], .020, HOSE, bend=.05, seg=9, mirror=False); r([(.110, .905, -1.350), (.270, .870, -.485)], .0080, POL, seg=6)
    c.lathe([(0, 0), (0, .115), (.03, .125), (.10, .085), (.16, .070)], 14, CAST, mirror=False, M=look((0, .440, EZ+.285), (0, -.03, 1)))
    c.lathe([(0, .028), (.085, .028), (.095, .012), (.110, .012), (.110, 0)], 10, [POL, BLK, BLK, BLK], mirror=False, M=look((-.235, .74, -.515), (0, 1, 0))); b((.225, .80, -.528), (.110, .075, .050), POL, r=0, mirror=False); c.lathe([(0, .027), (.016, .027), (.020, .020), (.020, 0)], 12, SATN, mirror=False, M=look((.225, .838, -.528), (0, 1, 0)))

def trumpets(c):
    """The intake: eight throttle bodies with flared trumpets, fuel rails and the shaft that opens them. Torn off, the valley of the block stays behind."""
    c.piv['extra'] = [0, .76, EZ]; b = c.brick
    if not c.lo: b((0, .690, EZ), (.170, .035, .500), CAST, r=.006, mirror=False); k_ = 2*math.pi*np.arange(8)/8; [c.cap([(.046+.022*math.cos(a_), .7085, EZ+(i-1.5)*.138+.026*math.sin(a_)) for a_ in k_], (0, 1, 0), INKK, 'shell') for i in range(4)]      # stays with the engine, with its open ports
    with c.at():
        c.part = 'extra'; b((0, .735, EZ), (.150, .055, .540), SATN, 'extra', r=.012 if c.hi else 0, mirror=False)
        for i in range(4):
            zz = EZ+(i-1.5)*.138; M = look((.058, .755, zz), (.20, 1, 0)); 
            if c.lo: c.lathe([(0, .032), (.26, .046)], 10, POL, 'extra', M=M); continue
            c.lathe([(.016, .040), (.018, .033), (.066, .033), (.072, .0305), (.150, .0302), (.205, .0335), (.240, .0430), (.262, .0560), (.264, .0535), (.240, .0385), (.195, .0290), (.110, .0265), (.110, 0)], 16, [SATN]*2+[POL]*8+[INKK, Style('#8f7a52', METAL, .6)], 'extra', M=M, ang=50)
            c.brick(app(M, (.045, -.037, 0)), (.012, .030, .030), SATN, 'extra', r=0); c.rod([app(M, (.040, -.040, .012)), app(M, (.075, -.052, .012)), app(M, (.095, -.062, .012))], .006, BLK, 'extra', seg=5, bend=0)
        if c.hi: M = look((.058, .755, EZ), (.20, 1, 0)); p = app(M, (.100, -.064, 0)); c.rod([(p[0], p[1], EZ-.25), (p[0], p[1], EZ+.25)], .0085, POL, 'extra', seg=8, caps=True); q = app(M, (.040, .044, 0)); c.rod([(q[0], q[1], EZ-.25), (q[0], q[1], EZ+.25)], .0045, POL, 'extra', seg=6, caps=True)
        c.part = 'shell'

# ------------------------------------------------------------------ radiator shell: a flame, pointed above, round below
def flame(w, h0, h1, n=22, tip=.018):
    """Outline (x, y) of the car's own sign, half: from the bottom middle up to the point."""
    p = bend([(0, h0), (w*.62, h0), (w*.98, h0+(h1-h0)*.10), (w*1.10, h0+(h1-h0)*.38), (w*.96, h0+(h1-h0)*.68), (w*.50, h0+(h1-h0)*.88), (tip, h1-.004), (0, h1)], n*4); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; t = np.linspace(0, s[-1], n); return np.stack([np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])], -1)
def radiator(c):
    n = 20 if c.hi else 7; O = flame(.232, .345, .990, n); C = F((0, .64)); zf = lambda y: -1.505+.135*(y-.35)      # leans back a little
    def ring(k, d, dy=0): q = C+(O-C)*k; return np.stack([q[:, 0], q[:, 1]+dy, zf(q[:, 1])+d], -1)
    lev = [(.985, .200), (1.0, .185), (1.0, .060), (.985, .024), (.945, .004), (.895, .000), (.868, .006), (.860, .020), (.855, .060)] if c.hi else [(1, .19), (1, .03), (.90, 0), (.855, .05)]; G = np.stack([ring(*l) for l in lev]); o = lambda p: np.concatenate([(p-F((0, .64, 0)))[..., :2], 0*p[..., :1]], -1)
    k = 5 if c.hi else 2; c.grid(G[:k+1], PAINTS, ang=60, look=lambda p: o(p)+F((0, 0, -.12))); c.grid(G[k:], POL, ang=60, look=lambda p: -o(p)+F((0, 0, -.16)))
    B = ring(.855, .055); c.grid(np.stack([B*F([0, 1, 1]), B]), GRILL, look=(0, 0, -1)); A = ring(.985, .198); c.grid(np.stack([A*F([0, 1, 1]), A]), BLK, look=(0, 0, 1))
    if c.lo: return
    q = C+(O-C)*.860      # blades: thin, bright, vertical
    for i in range(0, 8):
        x = i*.0250; ys = np.interp(x, q[:n//2, 0], q[:n//2, 1]) if x > 1e-6 else q[0, 1]; j = np.argmax(q[:, 0]); yb = float(np.interp(x, q[:j+1, 0], q[:j+1, 1])); yt = float(np.interp(-x, -q[j:, 0], q[j:, 1])); y = np.linspace(yb-.004, yt+.002, 4); w = .0030; e = F([.004, .012, .004]) if 0 else 0; G = np.stack([np.stack([x+0*y+a*w, y, zf(y)+b], -1) for a, b in ((-1, .046), (-1, .005), (1, .005), (1, .046))], 1); c.grid(G, POL, ang=30, look=lambda p, x=x: np.stack([np.sign(p[..., 0]-x)*(np.abs(p[..., 0]-x) > .001), 0*p[..., 0], -1.*(np.abs(p[..., 0]-x) < .001)], -1), mirror=x > 0)
    c.brick((0, .610, -1.345), (.370, .440, .055), GUN, r=0, taper=(.80, 1), mirror=False); c.lathe([(0, .024), (.012, .026), (.020, .026), (.024, .018), (.024, 0)], 12, POL, mirror=False, M=look((0, .972, -1.365), (0, 1, .1)))
    # its sign on the point of the shell: a small bright flame
    c.slab(np.concatenate([flame(.010, -.014, .020, 7, .001), (flame(.010, -.014, .020, 7, .001)*[-1, 1])[::-1][1:-1]]), .004, PAINT2S, M=mov(0, .943, float(zf(.943))-.001)@rot('x', 8)@rot('y', 180), mirror=False, bev=.001)

# ------------------------------------------------------------------ outside
def lamps(c):
    """Two candle flames in front, two small ones behind: pointed drops of light in slim polished shells."""
    c.piv['lights'] = [0, .80, -1.48]
    def pod(M, w, h, deep, st, body, big):
        n = 9 if c.hi else 4; H_ = flame(w, -h*.42, h*.58, n, .002); O = np.concatenate([H_, (H_*[-1, 1])[::-1][1:-1]]); ring = lambda k, z: np.stack([O[:, 0]*k, O[:, 1]*k, 0*O[:, 0]+z], -1); T = lambda G: app(M, G); fw = M[:3, 2]
        lev = [(1, 0), (1.04, .010), (1.02, deep*.30), (.84, deep*.62), (.50, deep*.90), (.04, deep)] if c.hi else [(1, 0), (.8, deep*.6), (.05, deep)]; G = np.stack([T(ring(*l)) for l in lev]); c.grid(G, body, 'lights', 60, wv=True)
        if c.lo: c.cap(T(ring(.92, -.001)), -fw, st, 'lights'); return
        c.grid(np.stack([T(ring(1, 0)), T(ring(.95, -.004)), T(ring(.90, .004))]), POL, 'lights', 50, wv=True, look=lambda p: -fw+0*p); c.cap(T(ring(.90, .004)), -fw, GLOSSB, 'lights')
        c.grid(np.stack([T(ring(.84, .001)), T(ring(.70, .001))]), st, 'lights', wv=True, look=-fw)
        if big: c.projector(app(M, (0, -h*.10, -.004)), -fw, .024, seg=14); c.cap(T(ring(.93, -.0055)), -fw, CLEAR, 'lights')
        else: c.cap(T(ring(.93, -.0050)), -fw, tint(CLEAR, '#ffb0a8'), 'lights')
    M = mov(.440, .755, -1.560)@rot('y', -4); pod(M, .056, .195, .165, LED, POL, True); pod(mov(.310, .690, 1.745)@rot('y', 180), .034, .128, .105, REDL, POL, False)
    if c.hi: c.rod([(.445, .680, -1.500), (.430, .590, -1.500), (.262, .470, -1.500)], .0110, POL, 'lights', bend=.06, seg=8); c.rod([(.310, .645, 1.700), (.300, .600, 1.690), (.236, .578, 1.600)], .0085, POL, 'lights', bend=.03, seg=7)
    c.meta.update(lamps=[[-.44, .76, -1.60], [.44, .76, -1.60]], tails=[[-.31, .69, 1.78], [.31, .69, 1.78]])

def bars(c):
    c.piv['bumperF'] = [-.24, .42, -1.66]; c.piv['bumperR'] = [-.24, .57, 1.62]; m = lambda p: np.concatenate([F(p), (F(p)*[-1, 1, 1])[::-1]]); r = lambda p, R, part, b, **k: c.rod(m(p), R, POL, part, b, 9 if c.hi else 6, mirror=False, da=22, **k)
    r([(.225, .405, -1.650), (.232, .430, -1.810), (.355, .500, -1.915), (.200, .560, -1.985)], .0150, 'bumperF', .07)
    T = mov(0, .505, -1.790); c.lathe([(-.205, 0), (-.205, .050), (-.196, .080), (-.176, .094), (-.155, .097), (.155, .097), (.176, .094), (.196, .080), (.205, .050), (.205, 0)] if c.hi else [(-.2, 0), (-.18, .095), (.18, .095), (.2, 0)], 22, POL, 'bumperF', mirror=False, M=T, ang=50)
    if c.hi:
        c.lathe([(-.014, .0990), (.014, .0990)], 22, TAND, 'bumperF', M=T@mov(.105)); c.brick((.105, .505, -1.8915), (.034, .030, .006), POL, 'bumperF', r=0); c.lathe([(0, .022), (.014, .024), (.018, .024), (.022, .014), (.022, 0)], 12, POL, 'bumperF', mirror=False, M=look((0, .598, -1.775), (0, 1, .15))); c.rod([(.105, .415, -1.79), (.220, .402, -1.70)], .010, POL, 'bumperF', seg=6)
    r([(.236, .575, 1.610), (.245, .575, 1.760), (.390, .600, 1.860), (.300, .650, 1.950)], .0135, 'bumperR', .07)
    if c.hi:
        c.rod([(.100, .575, 1.60), (.100, .520, 1.80), (.100, .500, 1.880)], .008, POL, 'bumperR', bend=.05, seg=6); c.slab(rounded([(-.165, -.052), (.165, -.052), (.165, .052), (-.165, .052)], .012, 2), .005, BLK, 'bumperR', M=mov(0, .500, 1.892)@rot('x', -8), mirror=False)
        plate(c, (0, .500, 1.8985), .290, .080, 'FL4ME')

def chute(c):
    """Drag chute in its pack, strapped to a bracket under the tail, with the red ribbon one pulls."""
    c.piv['spoiler'] = [0, .72, 1.70]; M = mov(0, .735, 1.835)@rot('x', 6)
    if c.lo: c.brick((0, .735, 1.835), (.24, .13, .15), FAB_, 'spoiler', r=0, mirror=False); return
    c.lathe([(-.132, 0), (-.132, .050), (-.122, .066), (-.100, .072), (.100, .072), (.122, .066), (.132, .050), (.132, 0)], 18, FAB_, 'spoiler', mirror=False, M=M, ang=60)
    for x in (.065,): c.lathe([(-.013, .0745), (.013, .0745)], 18, Style('#5a5d61', MATTE, .2), 'spoiler', M=M@mov(x)); c.brick(app(M, (x, .035, .064)), (.034, .022, .006), POL, 'spoiler', r=0, M=rot('x', 32))
    c.rod([(.070, .705, 1.70), (.070, .665, 1.790), (.070, .672, 1.880)], .011, POL, 'spoiler', bend=.03, seg=7); c.sweep([(0, .805, 1.850), (.004, .800, 1.905), (.010, .730, 1.922), (.004, .660, 1.915)], [(1, 0, 0)]*4, [(-.011, .001), (.011, .001), (.011, -.001), (-.011, -.001)], Style('#c21a12', MATTE, .25), 'spoiler', ups=[(0, 1, 0), (0, .8, .6), (0, 0, 1), (0, 0, 1)], mirror=False)
FAB_ = Style('#1f2023', MATTE, .12)

def screens(c, s):
    """A low raked screen in a polished frame, two wind wings, a wind stop between the hoops."""
    top = s['top']
    def pane(P, part, nu, nv, look, mirror=False, b=.03, frame=None):
        u, v = np.linspace(0, 1, nu+1), np.linspace(0, 1, nv+1); c.grid(np.stack([P(np.full(nv+1, a), v) for a in u]), CLEAR, part, look=look, mirror=mirror)
        if c.lo: return
        for k in ((0, b), (1-b, 1)):
            for o, st, sg in ((.0010, GLOSSB, 1), (-.0010, INKK, -1)): D = unit(F(look))*o; c.grid(np.stack([P(np.full(nv+1, a), v) for a in k])+D, st, part, look=F(look)*sg, mirror=mirror); c.grid(np.stack([P(u, np.full(nu+1, a*(1) if a in (0, 1) else (b*2.6 if a == b else 1-b*2.6))) for a in k])+D, st, part, look=F(look)*sg, mirror=mirror)
    W = lambda u, v: (lambda x: np.stack([x*lerp(1, .955, v), lerp(top(x, -.020+.11*(x/.36)**2)+.008, 1.165-.020*(x/.36)**2, v), -.020+.11*(x/.36)**2+.105*v], -1))((2*np.broadcast_to(F(u), np.shape(F(u)+F(v)))-1)*.362); n = 12 if c.hi else 2; pane(W, 'glassF', n, 2 if c.hi else 1, (0, .4, -1), b=.020)
    if c.hi:
        u = np.linspace(0, 1, 15); ed = np.concatenate([W(F([0, 0]), F([0, .6])), W(u, 0*u+1)[1:-1], W(F([1, 1]), F([.6, 0]))]); c.rod(ed, .0072, POL, bend=0, seg=6, mirror=False); c.rod(W(u, 0*u), .0068, POL, bend=0, seg=5, mirror=False)
        for q in (.03,): p = W(F([1-q]), F([0]))[0]; c.brick(p+F((0, .004, .012)), (.030, .030, .050), POL, r=.006)
        c.rod([W(F([.985]), F([.72]))[0], (.392, .930, .235)], .0062, POL, seg=6)
    D = lambda u, v: np.stack([lerp(.372, .405, u)-.018*v, lerp(lerp(.955, .925, u), lerp(1.110, 1.000, u), v), lerp(.105+.055*v, .270, u)], -1); pane(D, 'glassRt', 2, 1, (1, 0, 0), True, .06)
    R = lambda u, v: np.stack([lerp(-1, 1, u)*lerp(.078, .078, v), lerp(1.000, 1.215, v), lerp(.900, .888, v)], -1); pane(R, 'glassR', 2, 1, (0, 0, 1), b=.06)
    if c.hi: q = F((-.2, 1.0, .0)); c.cap([(-.204, float(top(-.2, .03))-.078, .0535), (-.196, float(top(-.2, .03))-.078, .0535), (-.196, float(top(-.2, .03))-.072, .0535), (-.204, float(top(-.2, .03))-.072, .0535)], (0, 0, 1), GLASSS, 'glassF', False)      # the only pane of the GLASS kind, 8 mm: the game measures the dark cabin of a closed car by it, and this car has none

def mirrors(c):
    c.piv['mirrorR'] = [.40, .94, .06]; c.piv['mirrorL'] = [-.40, .94, .06]; at = F((.560, 1.083, .040)); c.hi and c.rod([(.398, .930, .075), (.440, 1.020, .060), (.530, 1.080, .030)], .0070, POL, 'mirrorR', .05, 7 if c.hi else 4); M = look(at, (-.18, .04, 1)); a = 14 if c.hi else 7
    c.lathe([(-.050, 0), (-.046, .016), (-.026, .042), (-.004, .054), (.006, .055), (.006, .050), (.002, .048)] if c.hi else [(-.05, 0), (0, .052), (.004, .05)], a, POL, 'mirrorR', M=M@scl(1, .82, 1.25), ang=60); q = 2*math.pi*np.arange(a)/a; c.cap(app(M@scl(1, .82, 1.25), np.stack([0*q+.003, .0485*np.cos(q), .0485*np.sin(q)], -1)), M[:3, 0], Style('#b9c6cc', METAL, 1.0), 'mirrorR')

# ------------------------------------------------------------------ wheels: laced thin spokes, a deep polished dish behind
def wheel_set(c, front):
    M0, pn, r = place_wheels(c, front); w = .170 if front else .420; h = w/2; R = .252 if front else .292; sg = 42 if c.hi else 14; dish = .035 if front else .150; xr = h*.90
    with c.at(M0):
        g = lambda a: lerp(R, r, a)
        if c.lo: c.lathe([(-h*.90, R), (-h*.86, r), (h*.84, r), (h*.90, R), (xr-dish-.01, R*.95), (xr-dish-.01, 0)], 26, [TW, TR, TW, POL, Style('#8b8e92', MATTE, .5)], pn, a0=math.pi); return
        b = .014 if front else .030; c.lathe([(-h*.92, R-.002), (-h, g(.50)), (-h+b, r-.005), (h-b*2, r), (h-b*.8, r-.007), (h*.98, g(.76)), (h*1.0, g(.46)), (h*.90, R-.002)], sg, [TW, TW, TR, TR, TW, TW, TW], pn, 70)
        # rim: polished lip, stepped dish, barrel; the back is closed by the drum
        xf = xr-dish; c.lathe([(xr+.004, R+.002), (xr+.008, R-.008), (xr-.004, R-.016), (xf+.002, R-.021), (xf-.004, R-.026), (xf-.006, R-.043), (xf-.030, R-.045)], sg, [POL]*5+[SATN], pn, 40); c.lathe([(xf-.030, R-.045), (-h*.84, R-.030), (-h*.92, R+.004)], sg//2, [Style('#1c1d20', METAL, .5), SATN], pn)
        xh = xr-dish-.012; rh = .052; n = 12; R1 = R-.036; tw = math.radians(17)      # two crossing layers of blades
        for lay, sd in ((0, 1), (1, -1)):
            with c.rep(ring_of(n, 15*lay)):
                a = F([0, 1])*tw*sd; u = F([rh*.92, R1]); x = xh+F([.020-.026*lay, .004]); P = np.stack([x, u*np.cos(a), u*np.sin(a)], -1); P = F([P[0], P[0]*.45+P[1]*.55, P[1]]); t = unit(P[-1]-P[0]); sd_ = unit(np.cross((1, 0, 0), t)); wd = F([.0062, .0048, .0066]); G = np.stack([P-sd_*wd[:, None], P+F((.0045, 0, 0)), P+sd_*wd[:, None], P-F((.0045, 0, 0))], 1); c.grid(G, POL, pn, 20, wv=True)
        c.lathe([(xh-.022, rh*1.10), (xh-.016, rh*.86), (xh+.016, rh*.86), (xh+.022, rh*1.0), (xh+.030, rh*.98), (xh+.046, rh*.60)], 16, [SATN]*3+[POL]*2, pn, 40); c.lathe([(xh+.046, rh*.62), (xh+.068, rh*.56), (xh+.070, rh*.40), (xh+.066, rh*.34), (xh+.066, 0)], 6, [PAINT2S, PAINT2S, PAINT2S, POL], pn, 20)
        dr = R*.70; xd = -h*.18 if front else -h*.10; c.lathe([(xd-.012, dr), (xd+.012, dr), (xd+.012, dr*.60), (xd+.030, dr*.40)], 22, [IRON, Style('#8b8d90', DISC_K, .7), SATN], pn, 30); q = 2*math.pi*np.arange(16)/16; c.cap(np.stack([0*q+min(xd-.016, xh-.05), (R-.032)*np.cos(q), (R-.032)*np.sin(q)], -1), (-1, 0, 0), GUN, pn)
        with c.at(rot('x', 20 if front else 200)): c.brick((xd, 0, dr*.86), (.072, .120, .056), PAINT2S, 'shell', r=.012); c.brick((xd, 0, dr*.86), (.022, .080, .064), POL, 'shell', r=0)

def oldflame(lo=False):
    c = Open('oldflame_lo' if lo else 'oldflame', lo, r=.36, r2=.44, track=1.44, zF=-1.35, zR=1.30); s = tub_shape(); tub_body(c, s); cockpit(c, s); hoops(c); chassis(c); engine(c); trumpets(c); radiator(c); lamps(c); bars(c); chute(c); screens(c, s); mirrors(c); wheel_set(c, True); wheel_set(c, False)
    c.piv.update(doorR=[.485, .68, .085], doorL=[-.485, .68, .085], hood=[0, 1.01, -.092], trunk=[0, 1.00, .88]); return c

if __name__ == '__main__': build(oldflame, 'oldflame', sys.argv)
