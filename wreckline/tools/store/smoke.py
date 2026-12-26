"""Real tyre smoke for the app icon: the game's own gas solver (tools/fx/gas.py) follows the two back wheels of a sliding car, and the cloud is written as an OpenVDB volume that icon.py puts behind the car.

  tools/lock.sh /opt/bvenv/bin/python tools/store/smoke.py OUT.vdb [--slip 32] [--turn -26] [--speed 11] [--secs 1.5] [--cell .055] [--seed 5] [--fat 1]
  slip = angle between where the car points and where it slides, turn = degrees per second of the bend, speed in m/s, fat = how much it billows. Two to five minutes.
The box is laid out in the car's own space in Blender axes: the nose looks along +y, x to its right, z up, metres, floor at 0."""
import sys, os, math, time
import numpy as np
from scipy import ndimage as nd
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '../fx'))
A = sys.argv; opt = lambda k, d: type(d)(A[A.index('--'+k)+1]) if '--'+k in A else d
SLIP, TURN, SPEED, SECS, H, SEED = opt('slip', 32.), opt('turn', -26.), opt('speed', 11.), opt('secs', 1.5), opt('cell', .055), opt('seed', 5); FAT = opt('fat', 1.)
LO, HI = (-6.2, -9.6, -.25), (6.2, 2.4, 4.4)                     # metres; a little below the road, so the road is inside the box
WHEELS = ((.82, -1.38), (-.82, -1.38)); FLOOR = int(round(-LO[2]/H))

def track(x, y, t):
    """Where a point of the car was t seconds ago, seen from the car as it stands now."""
    a = math.radians(TURN)*t; d = math.radians(SLIP); n = 24; px = py = 0.                          # the path of the centre, going back in time
    for i in range(n): s = t*(i+.5)/n; h = d+math.radians(TURN)*s*.9; px -= math.sin(h)*SPEED*t/n; py -= math.cos(h)*SPEED*t/n
    return px+x*math.cos(a)+y*math.sin(a), py-x*math.sin(a)+y*math.cos(a), d+a

def run():
    from gas import Gas, noise
    nx, ny, nz = (int(round((b-a)/H/8))*8 for a, b in zip(LO, HI)); g = Gas(nx, ny, nz, ground=FLOOR); dt = 1/60; k = dt/H; steps = int(SECS/dt); t0 = time.time(); Z, Y, X = np.ogrid[:nz, :ny, :nx]; r = np.random.default_rng(SEED)
    wob = [noise((8, 32, 32), 6, SEED+i, 3)[2] for i in range(8)]
    inside = lambda t: any(LO[0]-.5 < x < HI[0]+.5 and LO[1]-.5 < y < HI[1] for x, y, _ in (track(*w, t) for w in WHEELS))
    for i in range(steps):
        t = (steps-1-i)*dt
        if not g.time and not inside(t): continue                                                   # the car has not come into the box yet
        for w, (wx, wy) in enumerate(WHEELS):
            x, y, d = track(wx, wy, t); cx, cy, cz = (x-LO[0])/H, (y-LO[1])/H, FLOOR+.16/H; rad = .34/H; q = np.exp(-(((X-cx)**2+(Y-cy)**2)+((Z-cz)*1.25)**2)/(rad*rad)).astype(np.float32); q[q < .02] = 0
            gust = .75+.5*math.sin(i*.55+w*2.1+SEED)*math.sin(i*.17+w); q *= max(.25, gust); g.D += q*.20*(1+.35*r.standard_normal()); g.T += q*.10; g.F += q*.085*FAT*max(0, gust-.35)      # the hot gas swells as it leaves the tyre: that makes the cauliflower
            # rubber smoke is thrown off the tyre: against the way the wheel turns, outwards, and with a third of the car's own speed
            vx, vy = math.sin(d)*SPEED*.34, math.cos(d)*SPEED*.34; back = 2.6; out = (1.5 if wx > 0 else -1.5); m = np.clip(q*1.2, 0, 1)*.5
            for f, v in ((g.U, vx+out+r.normal(0, 1.1)), (g.V, vy-back+r.normal(0, 1.1)), (g.W, 2.6*FAT**.5+r.normal(0, .9))): f += (v*k-f)*m
        g.D = np.maximum(g.D, 0); g.step(1, lift=.075*FAT**.5*.055/H, curl=.38, rate=.14, heat=.55, soot=1.3, grow=.62, cool=.016, black=0, fade=.004, still=.012, ignite=.02)
        if i % 3 == 0: g.D = nd.gaussian_filter(g.D, .35)
        if i % 10 == 0: print(f'step {i}/{steps}  {time.time()-t0:.0f} s  density {g.D.max():.2f}', flush=True)
    return g, (nx, ny, nz)

def main():
    g, n = run(); D = g.D.copy(); edge = np.ones_like(D); Z, Y, X = np.ogrid[:n[2], :n[1], :n[0]]
    for q, m in ((X, n[0]), (Y, n[1])): e = np.clip((np.minimum(q, m-1-q)-2)/14., 0, 1); edge = edge*(e*e*(3-2*e))
    e = np.clip((n[2]-3-Z)/14., 0, 1); D = np.maximum(D*edge*e-.004, 0).astype(np.float32); D[:max(0, FLOOR-1)] = 0
    import bpy; bpy.utils.expose_bundled_modules(); import openvdb as vdb
    G = vdb.FloatGrid(); G.copyFromArray(np.ascontiguousarray(D.transpose(2, 1, 0)), tolerance=.002); G.name = 'density'; G.gridClass = vdb.GridClass.FOG_VOLUME; T = vdb.createLinearTransform(voxelSize=H); T.postTranslate(LO); G.transform = T; vdb.write(A[1], grids=[G])
    from PIL import Image
    im = lambda a: Image.fromarray((np.clip(1-np.exp(-a), 0, 1)*255).astype(np.uint8)); side = im(D.sum(1)[::-1]*.25); top = im(D.sum(0)[::-1]*.25); S = Image.new('L', (max(side.width, top.width), side.height+top.height+6), 90); S.paste(side, (0, 0)); S.paste(top, (0, side.height+6)); S.save(A[1][:-4]+'.png'); print('saved', A[1], n)
main()
