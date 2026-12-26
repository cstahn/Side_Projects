"""Four-door bodies on kit_b: what FARE ENOUGH (car_meter.py) and the traffic saloon and cab (car_sedan.py, car_taxi.py) share.
A car gives its shape (feature lines, see kit_b) and a dict of cut lines in plain numbers; this file cuts, meshes and fits doors, lids, glass, wheel houses, floor and cabin.
Front doors are parts 5/6, the rear doors belong to the shell but have their own shut lines, handles and glass."""
from kit_b_rear import *

def lines(s):
    """Every cut on the chart (u, q) of the skin. s['cut'] holds: doorF, doorR, doorQ (points (z, y) from the sill to just under the belt, then where they meet the belt),
    val: upper edge of the dark part in the middle of the rear bumper; it starts BELOW the lower edge of the skin, beside it the painted bumper ends high, so that the tyres are seen;
    hood, boot (x, z) of the side shut lines from the glass to the ends, hoodR, bootF hinge lines, bcutF, bcutR bumper joints (z, y), front and rear: function(s, ln) that adds lamps and openings."""
    sk, cab, z, X, XT, L, A, C = (s[k] for k in ('sk', 'cab', 'z', 'X', 'XT', 'L', 'A', 'cut')); us = np.linspace(-.02, L+.02, 500); s['cu'] = cu = lambda *p, n=60: bend([(z(a), b) for a, b in p], n); s['lift'] = lift = lambda p: sk.at_top(*F(p).T)
    ln = s['ln'] = dict(sill=np.stack([us, sk.yb(sk.fold(us))], -1), **{n+h: side_circle(sk, *a, *r) for n, a in zip(('aF', 'aR'), A) for h, r in (('f', (88, 220)), ('r', (-40, 92)))}, c0=seg((0, 0), (0, 1.6), 60), cL=seg((L, 0), (L, 1.6), 60), skirt=np.stack([us, np.interp(us, *F(C['skirt'](s)).T) if callable(C.get('skirt')) else 0*us+C.get('skirt', .243)], -1), lipF=np.stack([us, 0*us+C.get('lip', .215)], -1))
    uc = np.linspace(0, cab.L, 400); b = cab.base(uc, cab.fo(uc)); belt = ln['belt'] = lift(b[:, [0, 2]]); ln['sail'] = lift(cab.base(uc, cab.fo(uc)-.35*np.clip(cab.fo(uc)-.012, 0, .025))[:, [0, 2]]); on = lambda zz: belt[80+np.argmin(np.abs(b[80:330, 2]-zz))]
    def side(p, zb, zc):      # up the side, over the edge, to the belt at zb
        p = list(p); e = p[-1]; y = float(sk.E(z(zc))[0][1]); return np.concatenate([cu(*p), bend([(z(e[0]), e[1]), (z(zc), y-.030), (z(lerp(zc, zb, .35)), y+.004), on(zb), on(zb)+[(z(zb)-z(zc))*.12, .04]])[1:]])
    for k in ('doorF', 'doorR', 'doorQ'): ln[k] = side(*C[k])
    t = lift(bend(C['hood'])); u1, q1 = C['hoodEnd']; ln['hoodS'] = np.concatenate([t[:-1], bend([t[-1], t[-1]*2-t[-4], (X(u1), q1+.10), (X(u1), q1)], 40)]); t = lift(bend(C['boot'])); u1, q1 = C['bootEnd']; ln['bootS'] = np.concatenate([t[:-1], bend([t[-1], t[-1]*2-t[-4], (XT(u1), q1+.12), (XT(u1), q1)], 40)])
    ln['hoodR'], ln['bootF'] = bend(C['hoodR']), bend(C['bootF']); ln['bcutF'], ln['bcutR'] = cu(*C['bcutF']), cu(*C['bcutR'])
    sd = lambda *p: [(z(a), q) for a, q in p]
    for k, (a, y) in dict(handF=C['handF'], handR=C['handR']).items(): d = C.get('rise', .02); ln[k] = rounded(sd((a, y), (a+.17, y+d), (a+.17, y+d+.028), (a, y+.028)), .012, 5)
    if 'flap' in C: a, y, w, h = C['flap']; ln['flap'] = rounded(sd((a, y), (a+w, y+.010), (a+w+.008, y+h+.010), (a+.008, y+h)), .020, 5)
    C['front'](s, ln); C['rear'](s, ln); return ln

def body(c, s, top=None, paint=PAINTS, sill=GLOSSB, inner=CLOTH, door=(Style('#5c5f66', CABIN_K, .3), Style('#3e4147', CABIN_K, .42)), us=None, h=.058, cowl=SATIN, sides=None, bump=PAINTS, border=.030, extraF=(), extraR=(), skip=(), boot=None):
    """Skin, lids and greenhouse. extraF, extraR: openings in the bumpers (closed loops); door: colours of the inner door panels, above and below the arm rest; boot: colour of the boot lid and the strip under the rear window."""
    sk, cab, z, X, XT, L, A, C = (s[k] for k in ('sk', 'cab', 'z', 'X', 'XT', 'L', 'A', 'cut')); ln = lines(s); mid = lambda u, a, b: seg((u, a), (u, b), 9); g = .066
    us = np.unique(np.r_[even(0, z(-1.85), g), even(z(-1.85), z(-1.0), .062), even(z(-1.0), z(.62), .070), even(z(.62), z(1.02), .05), even(z(1.02), z(1.85), .062), even(z(1.85), L, g)]) if us is None else us
    us, rows, fl = fw = flow(sk, us, s['guides'], s['creases'], h=h)
    if c.hi: fl += [q for a in A for q in arch_rows(sk, a, (.024, .029, .034, .078) if not c.mid else (.034,))]
    def pan(names, st, part, holes=(), **k):
        o = between([(ln[a] if isinstance(a, str) else a, b) for a, b in names]); c.panel(sk, [Loop(o)]+list(holes), st, part, *fw, band=.046*(1.5 if c.mid else 1), **k); return o
    s['pan'] = pan; hf, hr = flush(c, sk, ln['handF'], 'doorR'), flush(c, sk, ln['handR'], 'shell'); ff = flush(c, sk, ln['flap'], 'shell', mirror=False) if 'flap' in ln else []
    pan([('aFr', 'arch'), ('aFf', 'arch'), ('bcutF', 'gap')]+C['wingF']+[('hoodS', 'gap'), ('belt', 'gap'), ('doorF', 'gap'), ('skirt', 'gap')], paint, 'shell')
    jamb(c, sk, pan([('doorF', 'gap'), ('belt', 'gap'), ('doorR', 'gap'), ('skirt', 'gap')], paint, 'doorR', hf, back=door[0], thick=.055, lap=.008, card=[(np.stack([[z(-1.05), z(.35), z(.35), z(-1.05)], [.10, .10, .665, .640]], -1), door[1])]))
    pan([('doorR', 'gap'), ('belt', 'gap'), ('doorQ', 'gap'), ('skirt', 'gap')], paint, 'shell', hr, back=inner, thick=.055, lap=.008)
    pan([('aFr', 'arch'), ('skirt', 'gap'), ('aRf', 'arch'), ('sill', 'sill')], sill, 'shell')
    quarter = [('doorQ', 'gap'), ('sail', 'flat'), ('bootS', 'gap')]+C['wingR']+[('bcutR', 'gap'), ('aRr', 'arch'), ('aRf', 'arch'), ('skirt', 'gap')]
    for mir, q in ((False, ff), ('L', [])) if ff else ((True, []),): pan(quarter, paint, 'shell', q, mirror=mir)
    pan([('lipF', 'flat'), ('aFf', 'arch'), ('bcutF', 'gap')]+C['noseF'], bump, 'bumperF', [closed(o) for o in extraF] if c.hi else [])
    pan([('sill', 'sill'), ('aFf', 'arch'), ('lipF', 'flat'), ('c0', 'mid')], sill, 'bumperF')
    pan([('aRr', 'arch'), ('sill', 'sill'), ('val', 'gap')]+C['tailR']+[('bcutR', 'gap')], bump, 'bumperR', [closed(o) for o in extraR] if c.hi else [])
    pan([('val', 'gap'), ('sill', 'sill'), ('cL', 'mid')], C.get('valance', DIFF), 'bumperR')
    st = C.get('stripe'); fw2 = flow(sk, np.unique(np.r_[even(0, .90, .07), even(z(1.85), L, .07)]), s['guides'], [], over=(.05,)); zz = C.get('ridge')
    lid(c, sk, fw2, ln[C['hoodEdge']], ln['hoodS'], ln['hoodR'], np.linspace(-.02, .98, 80), ln['c0'], 'hood', lines=lines_of(s['hood'], *zz) if zz else (), stripe=st, back=None if c.mid else SATIN); lid(c, sk, fw2, ln[C['bootEdge']], ln['bootS'], ln['bootF'], np.linspace(L+.02, L-.98, 80), ln['cL'], 'trunk', st=boot or PAINTS, stripe=st, back=None if c.mid else SATIN)
    f = Field(s['top']); xz = lambda q: sk.P(*q.T)[:, [0, 2]]; X0 = seg((0, -3), (0, 3), 60); uc = np.linspace(-.02, cab.L+.02, 500); b = cab.base(uc, cab.fo(cab.fold(uc)))[:, [0, 2]]; zc = (ln['hoodR'][0, 1]+cab.base(0.0)[2])/2; zb = (ln['bootF'][0, 1]+cab.base(cab.L)[2])/2
    c.panel(Off(f, -.004), [Loop(between([(X0, 'mid'), (ln['hoodR'], 'gap'), (xz(ln['hoodS']), 'gap'), (b[:220], 'flat')]))], cowl, 'shell', even(0, .8, .09), [zc, zc+.06]); c.panel(f, [Loop(between([(X0, 'mid'), (ln['bootF'], 'gap'), (xz(ln['bootS']), 'gap'), (b[280:][::-1], 'flat')]))], boot or paint, 'shell', even(0, .7, .09), [zb])
    G = C['glass'](s); greenhouse(c, cab, top=top, inner=inner, border=border, stripe=st, **G)

def under(c, s, inner=(.55, .55), ground=.155, skirt=None, reach=.034, th=.018, tail=1.80, open_=5, w=.80, below=None):
    """Wheel housings, skirts, floor. open_: angle where the rear housing ends behind the wheel; tail: z where the diffuser begins; w: half width of the floor; below: draws the underside instead of underside()."""
    sk, z, A = s['sk'], s['z'], s['A']; (zf, yf, rf), (zr, yr, rr) = A
    housing(c, sk, A[0], inner[0]); housing(c, sk, A[1], inner[1], a0=open_)
    if skirt is not None: k = (9 if not c.mid else 5) if c.hi else 3; u = np.linspace(z(zf+rf-.01)+.02, z(zr-rr)-.01, k); p = sk.P(u, sk.yb(u)+.03); p[:, 1] = ground-.002; m = sk.M.n_(u); t = np.linspace(0, 1, k); blade(c, p, np.stack([m[:, 0], 0*u, m[:, 1]], -1), reach+.010*t**3, skirt, 'shell', thick=th, up=.014+.02*t**6)
    below(c) if below else underside(c, s, y=ground, w=w, inner=inner, tail=tail); v = np.linspace(z(zr+rr*.99), s['XT'](.62), (6 if not c.mid else 4) if c.hi else 3); p = sk.P(v, sk.yb(v)); n = sk.M.n_(v); p = p-np.stack([n[:, 0], 0*v, n[:, 1]], -1)*.004+F((0, .012, 0)); q = p.copy(); q[:, 0] = inner[1]; q[:, 1] += .09; c.grid(np.stack([p, q], 1), TRAY2, 'shell', look=(0, -1, 0))      # inside of the bumper, seen from below

def belt_seal(c, s, u0=3.05, u1=7.6, n=18, st=SEAL, high=.009):
    """Black strip along the foot of the side glass."""
    cab, sk = s['cab'], s['sk']; u = np.linspace(cab.ctl(u0), cab.ctl(u1), n if not c.mid else 8); b = cab.base(u, cab.fo(u)-.003); c.bead(sk, sk.at_top(b[:, 0], b[:, 2]), .004, .013, high, st, 'shell', flat=True)
def window_line(c, s, d, st, wide=.013, high=.007):
    """A line of dark chrome over the side windows. d: the outline of the glass (as given to greenhouse)."""
    if c.lo: return
    cab = s['cab']; q = F(d); k = np.concatenate([seg(a, b, max(2, int(np.linalg.norm(b-a)/.03)))[:-1] for a, b in zip(q, q[1:])]+[q[-1:]]); k = k[k[:, 1] > cab.q_lo(k[:, 0])+.004]; k = thin(k, .14, 15); c.bead(cab, k, .001, wide, high, st, 'shell', flat=True)
def wipers(c, s, arms=((-.10, .52), (-.58, -.06))):
    cab = s['cab']
    for u0, u1 in arms: t = np.linspace(0, 1, 9 if not c.mid else 4); c.bead(cab, np.stack([lerp(u0, u1, t), .030+.020*t+.012*np.sin(t*3)], -1), 0, .008, .009, PLASTIC, 'shell', mirror=False); p = cab.P(F([u0, u0+.22]), F([-.005, .045])); c.tube([p[0]+F((0, .012, -.03)), p[1]+F((0, .014, 0))], .005, PLASTIC, 'shell', 5 if not c.mid else 3, mirror=False)
def on_skin(sk, tail=False):
    """Function that lays flat letters (x, y) on the nose or the tail."""
    return (lambda p: sk.P(sk.L-p[:, 0], p[:, 1])+F((0, 0, .0012))) if tail else (lambda p: sk.P(p[:, 0], p[:, 1])+F((0, 0, -.0012)))
def number(c, sk, y, text, u0, tail=True, w=.46, h=.108, part='bumperR', deep=.022):
    """Plate: a thin board standing in its recess (or on the bumper), with printed letters. Returns the depth z of its face."""
    g = 1 if tail else -1; zz = float(sk.P(u0, y)[2])-g*deep; board(c, text, (0, y, zz+g*(.005 if c.hi else deep+.019)), w, h, g, part); return zz
