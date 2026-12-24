"""Cab pod: the electric saloon of car_sedan.py as a taxi. Second colour (PAINT2): roof skin, a thin checker belt under the shoulder line and the lower edge of the doors; on the roof a slim lit sign that carries the sensors.
  /opt/bvenv/bin/python tools/blender/car_taxi.py out.bin [--ao0] [--nolo] [--count] [--facing]"""
from car_saloon_common import *
import car_sedan as S
import kit_traffic as T
from car_meter import squares

def sign(c, s, top=1.695, w=.29, z0=.10, z1=.26):
    """Lit box with TAXI on both faces, on a dark foot, a sensor puck on top."""
    R = s['cab'].R; y0 = float(R(0, .18))+.022; H = top-y0-.055; GL = Style('#ffd98c', GLOW, .5, .42); c.piv['extra'] = [0, round(y0-.02, 3), .18]; zc = (z0+z1)/2; d = z1-z0
    if c.lo: return c.box((0, y0-.02, z0), (w, y0+H, z1), GL, 'extra', taper=(.92, .55))
    L = lambda kx, kz, h: np.stack([(q := rrect(2*w*kx, d*kz, .028, 2))[:, 0], np.full(len(q), y0+h), zc+q[:, 1]], -1)
    c.grid(np.stack([L(1.03, 1.10, -.030), L(1.03, 1.08, .008)]), GLOSSB, 'extra', 60, wv=True, mirror=False); c.grid(np.stack([L(1, 1, .008), L(.94, .62, H*.93)]), GL, 'extra', 60, wv=True, mirror=False); c.grid(np.stack([L(.945, .64, H*.93), L(.90, .50, H)]), GLOSSB, 'extra', 60, wv=True, mirror=False); c.cap(L(.90, .50, H), (0, 1, 0), GLOSSB, 'extra', False)
    for f in (-1, 1): a, b = F((0, y0+.008, zc+f*d/2)), F((0, y0+H*.93, zc+f*d*.31)); letters(c, 'TAXI', H*.52, (a+b)/2+F((0, 0, f*.0016)), Style('#141416', MATTE, .4), 'extra', right=(f, 0, 0), up=unit(b-a), wide=1.12, space=1.14, bold=.03)
    c.turn([(top-.055, .058), (top-.012, .055), (top, .040), (top, 0)][::-1], 6, [SATIN, SATIN, GLOSSB], 'extra', (0, 0, zc), 'y', mirror=False)

def belt(c, s):
    if c.lo: return
    letters(c, 'NO TIPS', .032, (0, .868, 0), Style('#e9ebee', MATTE, .5), 'lights', space=1.5, look=lambda p: s['sk'].P(s['L']-p[:, 0], p[:, 1])-s['sk'].N(s['L']-p[:, 0], p[:, 1])*.022)
    sk, z, ln, hi = s['sk'], s['z'], s['ln'], s['hi']; sq = .046; y = lambda u: hi(u)-.016
    at = lambda k, q: float(np.interp(q, *ln[k][np.argsort(ln[k][:, 1])][:, [1, 0]].T)); dF, dR, dQ = (at(k, .74) for k in ('doorF', 'doorR', 'doorQ')); n0 = 0
    for a, b, part in ((dF, dR, 'doorR'), (dR, dQ, 'shell')): k = int((b-a-.012)//sq); us = a+(b-a-k*sq)/2+sq*np.arange(k); squares(c, sk, y, us, PAINT2S, part, first=n0, size=sq, lift=.0045); n0 += k

def rims(c):
    """Six broad dark spokes in a bright ring: a rim for a hundred thousand kilometres."""
    k = dict(spokes=6, sw=(.058, .046), dish=.042, face=Style('#4b4e54', MATTE, .70), cap=Style('#c3c6ca', METAL, .8)); T.open_wheel(c, True, .240, .225, **k); c.tx = .775; T.open_wheel(c, False, .240, .255, **k); c.tx = .76
def taxi(lo=False): return S.sedan(lo, extra=sign, name='taxi', top=PAINT2S, more=belt, rims=rims, text='CAB 22')
if __name__ == '__main__': run(taxi)
