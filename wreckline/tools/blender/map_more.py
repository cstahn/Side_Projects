"""Small things that several districts share, all of them breakable: the rail and the letters at the end of the pier, the pole that carries strings of
lights, a car under a cover, a brick wall that is not what it seems. A pack of its own, because map_candy.bin is full.
Usage: tools/lock.sh /opt/bvenv/bin/python tools/blender/map_more.py public/assets/map_more.bin
Names: 'p_*' breakable (src/world/propdefs-more.ts), '<name>_k*' the pieces, '<name>_lo' = far version. Front faces -z, foot at y = 0."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import props as PR
from props import *
def glow(c, k=.7): return S(c, GLOW, .5, k, smooth=180)
def low(): return PR.LOW
RAILW = tiled('#c9c6bc', 'plaster', 1.5, '#8f887a', .25); BULB = glow('#ffd8a0', .6); PINKN = glow('#ff7a8c', .7); MAST = tiled('#5f6466', 'plaster', 1.5, '#4c4640', .42); BOARD = S('#23282b', MATTE, .4)

def pier_rail():
    """4.5 m of the white railing with two bulbs on top: same heights as the fixed one along the sides (candy-pier.ts)."""
    p = Prop('pier_rail', .03); a, b, c, d, e = [p.k() for _ in range(5)]; W = 2.25
    a.box(W, .14, .14, RAILW, x=-W/2, y=1.03); b.box(W, .14, .14, RAILW, x=W/2, y=1.03); c.box(2*W, .09, .09, RAILW, y=.505)
    
    for m, x in ((d, -W/2), (e, W/2)): m.box(.13, 1.05, .13, RAILW, x=x); m.box(.16, .16, .16, BULB, x=x, y=1.26); m.box(.05, .12, .05, RAILW, x=x, y=1.15)
    return p

GL = dict(T='06 46|26 20', H='00 06|40 46|03 43', E='46 06 00 40|03 33', N='00 06 40 46', D='00 06 26 44 42 20 00')
def end_letter(ch):
    """One neon letter, 4.6 m high, on its own mast with a strut behind. Seen from the pier (-z), so left is +x."""
    p = Prop('end_'+ch.lower(), .05); post, bars, neon = p.k(), p.k(), p.k(); u = 4.6/6; y0 = 5.2
    post.box(.24, 9.9, .24, MAST, z=.22); post.bar((0, 6, .3), (0, 0, 1.0), .08, MAST); post.box(.27, .9, .27, STRIP, y=.5, z=.22); post.box(.7, .1, 1.3, MAST, z=.5)
    for y in (y0-.12, y0+4.72): bars.box(3.6, .16, .16, MAST, y=y, z=.14)
    for line in GL[ch].split('|'):
        P = [((2-int(q[0]))*u, y0+int(q[1])*u, 0) for q in line.split(' ')]
        for s, e in zip(P, P[1:]): neon.bar(s, e, .17, PINKN, seg=4)
    return p

FONT = dict(M='00 06 23 46 40', I='10 16', N='00 06 40 46', D='00 06 26 44 42 20 00', T='06 46|26 20', H='00 06|40 46|03 43', E='46 06 00 40|03 33', S='45 36 16 05 04 13 33 42 41 30 10 01', A='00 03 26 43 40|02 42')
def write(m, s, h, y, z, st, r):
    u = h/6; adv = lambda c: (3 if c == ' ' else 2.2 if c == 'I' else 5.4)*u; W = sum(adv(c) for c in s)-1.4*u; x = W/2
    for c in s:
        for line in (FONT[c].split('|') if c != ' ' else []):
            P = [(x-int(q[0])*u, y+int(q[1])*u, z) for q in line.split(' ')]
            for a, b in zip(P, P[1:]): m.bar(a, b, r, st, seg=4)
        x -= adv(c)
def end_board():
    """What the letters forgot to say. Two legs, two lines."""
    p = Prop('end_board', .05); l, r, t = [p.k() for _ in range(3)]
    for m, s in ((l, 1), (r, -1)): m.box(.16, 3.5, .16, MAST, x=s*1.9, z=.12); m.box(.5, .08, 1.0, MAST, x=s*1.9, z=.12); m.box(2.45, 2.3, .12, BOARD, x=s*1.225, y=1.2); m.box(2.45, .16, .14, STRIP if s > 0 else RSTRIP, x=s*1.225, y=1.2, z=-.01)
    write(l, 'MIND', .72, 2.56, -.1, BULB, .042); write(r, 'THE SEA', .72, 1.58, -.1, BULB, .042)
    t.box(4.9, .12, .2, RAILW, y=3.5); t.bulbs([(x, 3.68, 0) for x in ((-2, 0, 2) if low() else (-2.2, -1.1, 0, 1.1, 2.2))], BULB, .09)
    return p

def stringpole():
    """Timber pole, 6.6 m, takes the tint: old brown on the tracks, white on the beach. A string of lights hangs from its top."""
    p = Prop('stringpole', .02); a, b = p.k(), p.k(); T = S('#ffffff', PAINT, .12); n = 4 if low() else 5
    a.bar((0, -.4, 0), (0, 3.3, 0), .11, T, seg=n); b.bar((0, 3.3, 0), (0, 6.6, 0), .085, T, seg=n); a.box(.25, .5, .25, STRIP, y=.9); b.box(.5, .08, .08, T, y=6.35); b.ball(.12, BULB, 0, 6.7, 0, seg=5, rings=3)
    return p

def tarpcar():
    """Somebody's pride and joy under a cover, not driven since the warranty ran out. The cover takes the tint."""
    p = Prop('tarpcar', .06); C = S('#ffffff', PAINT, .12, smooth=62); L = 2.05; W = .92
    # cross sections along z: (z, half width at the hem, half width on top, height)
    R = [(-L, .78, .55, .62), (-L+.12, .88, .66, .82), (-.95, W, .74, .98), (-.42, W, .62, 1.46), (.75, W, .62, 1.48), (1.45, W, .7, 1.12), (L-.1, .88, .66, .98), (L, .8, .56, .7)]
    if low(): R = [R[1], R[2], R[3], R[4], R[6]]
    def tarp(m, rows, dx=0):
        ring = lambda q: [(q[1]+dx, .2, q[0]), (q[1]+.0+dx, .55, q[0]), (q[2]+dx, q[3], q[0]), (-q[2]+dx, q[3], q[0]), (-q[1]+dx, .55, q[0]), (-q[1]+dx, .2, q[0])]
        for A, B in zip(rows, rows[1:]):
            a, b = ring(A), ring(B)
            for i in range(5): m.poly([a[i], a[i+1], b[i+1], b[i]], C)
    tarp(p.w, R); e = R[0]; f = R[-1]
    for q, s in ((e, 1), (f, -1)): P = [(-q[1], .2, q[0]), (-q[1], .55, q[0]), (-q[2], q[3], q[0]), (q[2], q[3], q[0]), (q[1], .55, q[0]), (q[1], .2, q[0])]; p.w.poly(P[::s], C)
    ROPE = S('#b8ab90', MATTE, .1)
    for x, z in ((-.78, -1.3), (.78, -1.3), (-.78, 1.3), (.78, 1.3)): p.w.cyl(.31, .2, TYRE, x=x, y=.31, z=z, axis='x', seg=8 if low() else 10)
    if low(): return p
    for z in (-1.0, .2, 1.3): h = 1.0 if z < -.5 else 1.49 if z < 1 else 1.2; p.w.tube([(-.94, .5, z), (-.7 if h > 1.3 else -.76, h+.0, z), (.7 if h > 1.3 else .76, h+.0, z), (.94, .5, z)], .022, ROPE, seg=3, caps=False)
    a = p.k(whole=False, warp=.12); a.box(1.7, .05, 1.9, C, y=1.3, z=.2); a.box(1.6, .05, 1.2, C, y=.9, z=-1.4, rx=.15)                   # the cover, flying
    b = p.k(whole=False); b.box(1.55, .5, 3.9, S('#7a2a2c', PAINT, .7), y=.3, taper=(.92, .96)); b.box(1.3, .42, 1.7, GLASS_, y=.8, z=.2, taper=(.8, .7))      # what was under it
    c = p.k(whole=False); c.box(1.5, .06, 1.0, S('#7a2a2c', PAINT, .7), y=.82, z=-1.3); c.box(1.5, .16, .12, CHROME, y=.4, z=-2.0)
    for x, z in ((-.78, 1.3), (.78, -1.3)): k = p.k(whole=False); k.cyl(.31, .2, TYRE, x=x, y=.31, z=z, axis='x', seg=8); k.cyl(.16, .21, STEEL, x=x, y=.31, z=z, axis='x', seg=6)
    return p

def brickwall():
    """2.6 m of a wall that was put up in one night: bricks, a crack from top to bottom, and an arrow in chalk for those who look twice."""
    p = Prop('brickwall', .04); B = tiled('#8c5442', 'brick', 2.0, '#857b6e', .05); K = S('#241f1c', MATTE, .05); CH = S('#d6d0c2', MATTE, .1); W, H, D = 2.6, 3.4, .34
    for r in range(3):
        y, h = r*H/3, H/3; cut = (.55, -.35, .3)[r]
        for x0, x1 in ((-W/2, cut), (cut, W/2)): m = p.k(warp=.03); m.box(x1-x0, h, D, B, x=(x0+x1)/2, y=y)
        if not low():
            for z in (-D/2-.006, D/2+.006): m.box(.05, h, .012, K, x=cut, y=y, z=z)
    if not low():
        c = p.k()
        for (x0, y0), (x1, y1) in (((.0, .75), (.0, 2.05)), ((.0, 2.05), (-.38, 1.62)), ((.0, 2.05), (.38, 1.62))): c.bar((x0, y0, -D/2-.012), (x1, y1, -D/2-.012), .04, CH, seg=4)
    return p

MORE = dict(pier_rail=pier_rail, **{'end_'+c.lower(): (lambda c=c: end_letter(c)) for c in 'THEND'}, end_board=end_board, stringpole=stringpole, tarpcar=tarpcar, brickwall=brickwall)
if __name__ == '__main__':
    items = []
    for n, f in MORE.items():
        PR.LOW = False; it, t = f().out(); PR.LOW = True; q, lo_ = f().low(); PR.LOW = False; items += it + [q]; lo, hi = it[0]['P'].min(0), it[0]['P'].max(0); print(f'p_{n:12s} {t:5d} tris  far {lo_:4d}  size {hi[0]-lo[0]:.2f} x {hi[1]-lo[1]:.2f} x {hi[2]-lo[2]:.2f}  y0 {lo[1]:.2f}')
    write_pack(sys.argv[1], items)
