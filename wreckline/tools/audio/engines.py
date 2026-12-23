"""Engine loops. Each cylinder firing is a pressure pulse sent through its own header length, a bank pipe (feedback
delay = standing wave), a silencer and a tail pipe; intake honk, valve train and gear whine sit on top.
Every loop is a whole number of engine cycles and is rendered three times round, keeping the middle, so it is exactly periodic."""
import numpy as np
from dsp import *

VOICES = {
    # rpm list for on-load loops, off-load loops
    'muscle': dict(on=[850, 1600, 2700, 4100, 5900], off=[1400, 2900, 4900], idle=800, red=6500),
    'tuner': dict(on=[1000, 2100, 3600, 5500, 7800], off=[1800, 3900, 6600], idle=950, red=8400),
    'diesel': dict(on=[620, 1050, 1650, 2500], off=[900, 1900], idle=580, red=3000),
    'buggy': dict(on=[1000, 2000, 3500, 5600], off=[1700, 4200], idle=950, red=6800),
    # v0.2: every hero car has an engine of its own
    'gt': dict(on=[1050, 2300, 4100, 6400, 8900], off=[2000, 5200], idle=1000, red=9200),             # VESPER: a twelve that howls
    'wedge': dict(on=[1300, 2700, 4700, 7200, 9900], off=[2400, 6400], idle=1250, red=10400),         # SWITCHBLADE: race engine, no silencer, gear whine
    'hauler': dict(on=[520, 880, 1380, 2050], off=[800, 1600], idle=490, red=2400),                   # BALLAST: slow, huge, with an engine brake
    'van': dict(on=[820, 1650, 2900, 4500], off=[1400, 3400], idle=760, red=5200),                    # LAST SUPPER: tired, rattling, brave
    # v0.3: the six that came later
    'rod': dict(on=[720, 1450, 2500, 4300], off=[1300, 3300], idle=620, red=5200),                    # OLD FLAME: flathead with open pipes, a lumpy cam and a blower
    'cab': dict(on=[860, 1750, 3000, 4800], off=[1500, 3500], idle=780, red=5600),                    # FARE ENOUGH: five uneven cylinders and three hundred thousand miles
    'wrecker': dict(on=[560, 950, 1450, 2100], off=[850, 1700], idle=520, red=2300),                  # FINAL NOTICE: two-stroke diesel, fires twice as often, screams
    'monster': dict(on=[860, 1900, 3500, 5900], off=[1600, 4300], idle=780, red=7000),                # HIGH CHAIR: alcohol V8, eight short open pipes
    'coach': dict(on=[580, 980, 1500, 2100], off=[900, 1700], idle=540, red=2300),                    # NIGHT SERVICE: engine far behind you, a gearbox that sings
    'rig': dict(on=[520, 820, 1250, 1800], off=[760, 1450], idle=480, red=2000),                      # PREMIUM: truck V8, a slow uneven gallop
}
# firing order as (crank degrees, bank, header delay ms)
FIRE = {
    # cross-plane V8: even 90 degree firings, but each bank hears an uneven L R L L R L R R pattern -> burble
    'muscle': [(0, 0, 0.0), (90, 1, .35), (180, 0, .62), (270, 0, .2), (360, 1, .9), (450, 0, 1.05), (540, 1, .5), (630, 1, 1.2)],
    'tuner': [(0, 0, 0.0), (180, 0, .28), (360, 0, .12), (540, 0, .4)],
    'diesel': [(0, 0, 0.0), (120, 1, .4), (240, 0, .3), (360, 1, .8), (480, 0, .7), (600, 1, .2)],
    'buggy': [(0, 0, 0.0), (180, 1, .9), (360, 0, 1.5), (540, 1, .5)],
    'gt': [(60 * i, i % 2, (.05, .16, .1, .02, .12, .08)[i % 6]) for i in range(12)],                  # even and close together: a chord, not a beat
    'wedge': [(90 * i, i % 2, (.0, .22, .06, .3, .1, .26, .04, .18)[i]) for i in range(8)],            # flat crank: each bank fires evenly, the banks do not quite agree
    'hauler': [(0, 0, 0.0), (120, 0, .5), (240, 0, .2), (360, 1, .9), (480, 1, .4), (600, 1, 1.1)],
    'van': [(0, 0, 0.0), (174, 0, .5), (360, 0, 1.6), (552, 0, .8)],                                  # a worn distributor
    'rod': [(0, 0, 0.0), (90, 1, .8), (180, 0, 1.3), (270, 0, .3), (360, 1, 1.9), (450, 0, 2.1), (540, 1, .9), (630, 1, 2.6)],     # muscle's order, but every pipe a different length
    'cab': [(144 * i, 0, (.0, .9, .2, 1.4, .5)[i]) for i in range(5)],                                 # five: neither four nor six, a warble
    'wrecker': [(45 * i, i % 2, (.0, .3, .1, .45, .2, .15, .35, .05)[i % 8]) for i in range(16)],      # two-stroke V8
    'monster': [(90 * i, i % 2, (.0, .5, .2, .9, .1, .7, .3, 1.1)[i]) for i in range(8)],
    'coach': [(120 * i, 0, (.0, .3, .15, .4, .1, .25)[i]) for i in range(6)],
    'rig': [(0, 0, 0.0), (90, 1, .9), (180, 0, 1.6), (270, 0, .4), (360, 1, 2.4), (450, 0, 2.8), (540, 1, 1.2), (630, 1, 3.4)],
}
SLOW = ('diesel', 'hauler', 'wrecker', 'coach', 'rig')                                                # these clatter instead of ticking
CH = {
    #          pulse ms, pipe ms (two banks), feedback, muffler Hz, resonances (Hz, q, gain), rasp, drive, intake Hz, body
    'muscle': dict(pw=2.6, pipe=(11.3, 12.9), fb=.52, muf=1700, res=[(92, 3, .9), (185, 3, .8), (410, 2.2, .5), (980, 2, .28)], rasp=.50, drive=2.3, intake=(230, 520), ik=.42, mech=.05, whine=0, cross=.35),
    'tuner': dict(pw=1.7, pipe=(8.1, 8.1), fb=.46, muf=2600, res=[(140, 3, .7), (320, 3, .7), (760, 2.4, .6), (1650, 2.2, .42)], rasp=.62, drive=2.6, intake=(380, 860), ik=.55, mech=.07, whine=.035, cross=1),
    'diesel': dict(pw=3.6, pipe=(14.5, 16.4), fb=.42, muf=950, res=[(62, 3, .9), (128, 3, .8), (290, 2, .5), (700, 2, .22)], rasp=.36, drive=1.9, intake=(140, 330), ik=.35, mech=.30, whine=.03, cross=.4),
    'buggy': dict(pw=1.9, pipe=(6.4, 7.0), fb=.33, muf=3600, res=[(165, 2.5, .7), (420, 2.4, .7), (1050, 2, .55), (2100, 1.8, .4)], rasp=.80, drive=3.0, intake=(300, 700), ik=.4, mech=.16, whine=.0, cross=.5),
    'gt': dict(pw=1.35, pipe=(5.2, 5.6), fb=.50, muf=3400, res=[(240, 2.6, .6), (610, 2.8, .9), (1230, 2.6, .8), (2500, 2.2, .45)], rasp=.42, drive=1.9, intake=(520, 1250), ik=.75, mech=.05, whine=.02, cross=.55),
    'wedge': dict(pw=1.2, pipe=(4.3, 4.9), fb=.42, muf=4600, res=[(330, 2.4, .6), (820, 2.6, .8), (1750, 2.4, .75), (3300, 2, .5)], rasp=.85, drive=3.2, intake=(640, 1500), ik=.45, mech=.08, whine=.16, wk=(2.27, 5.45), cross=.3),
    'hauler': dict(pw=4.6, pipe=(17.5, 19.6), fb=.44, muf=820, res=[(48, 3, .8), (104, 3, .9), (232, 2.2, .7), (560, 2, .35)], rasp=.42, drive=2.3, intake=(120, 280), ik=.4, mech=.34, whine=.05, cross=.25),
    'van': dict(pw=2.7, pipe=(9.6, 9.6), fb=.40, muf=1500, res=[(118, 3, .8), (265, 3, .7), (640, 3.2, .6), (1450, 3, .3)], rasp=.5, drive=1.7, intake=(260, 600), ik=.4, mech=.42, whine=.03, cross=1),
    'rod': dict(pw=2.9, pipe=(6.6, 7.4), fb=.30, muf=3200, res=[(110, 2.6, .8), (300, 2.4, .9), (720, 2, .7), (1500, 1.8, .4)], rasp=.95, drive=3.0, intake=(260, 620), ik=.3, mech=.10, whine=.22, wk=(2.0, 4.02), cross=.12, lump=.42),
    'cab': dict(pw=2.3, pipe=(10.2, 10.2), fb=.44, muf=1900, res=[(130, 3, .8), (360, 3.4, .8), (880, 3, .6), (1900, 2.6, .35)], rasp=.42, drive=2.0, intake=(330, 760), ik=.5, mech=.30, whine=.03, cross=1),
    'wrecker': dict(pw=2.4, pipe=(8.8, 9.7), fb=.46, muf=1700, res=[(120, 3, .7), (255, 3, .8), (520, 2.6, .8), (1150, 2.2, .5)], rasp=.7, drive=2.8, intake=(300, 720), ik=.45, mech=.24, whine=.11, wk=(1.5, 3.02), cross=.5),
    'monster': dict(pw=2.0, pipe=(3.6, 4.1), fb=.26, muf=4200, res=[(80, 2.2, .9), (210, 2.2, .8), (560, 1.9, .8), (1350, 1.7, .6)], rasp=1.15, drive=4.0, intake=(420, 980), ik=.35, mech=.05, whine=.17, wk=(2.55, 5.12), cross=.2, lump=.25),
    'coach': dict(pw=4.0, pipe=(15.8, 15.8), fb=.40, muf=700, res=[(74, 3, .8), (168, 3, .9), (330, 2.4, .5), (760, 2, .2)], rasp=.25, drive=1.6, intake=(150, 360), ik=.3, mech=.22, whine=.24, wk=(5.3, 10.55), cross=1),
    'rig': dict(pw=5.2, pipe=(19.0, 21.5), fb=.46, muf=1050, res=[(58, 3, .9), (122, 3, .9), (270, 2.2, .8), (640, 2, .45)], rasp=.6, drive=2.6, intake=(130, 300), ik=.35, mech=.26, whine=.03, cross=.15, lump=.2),
}

# where the energy should sit, dB per band (centres below) at idle, middle and red line, on load
BANDS = np.array([55, 140, 450, 1400, 3900, 9800])
TARGET = {
    'muscle': ([-7, -3, -5, -13, -22, -32], [-13, -4, -4, -8.5, -17, -27], [-20, -6, -3.5, -6.5, -13, -22]),
    'tuner': ([-11, -4, -4.5, -11, -19, -29], [-20, -6, -4, -7, -13.5, -23], [-28, -11, -3.5, -5, -10.5, -19]),
    'diesel': ([-6, -4, -7, -10, -15, -26], [-8, -3, -5.5, -10, -16, -26], [-12, -3.5, -4.5, -9, -15, -25]),
    'buggy': ([-12, -4, -5, -10, -16, -25], [-20, -6, -4, -6.5, -12, -20], [-26, -9, -4, -5, -9.5, -17]),
    'gt': ([-14, -5, -4, -9, -17, -27], [-26, -10, -3, -5, -12, -23], [-34, -16, -5, -3, -8.5, -18]),
    'wedge': ([-16, -6, -4, -8, -14, -24], [-28, -11, -4, -4.5, -9.5, -19], [-36, -18, -6.5, -3.5, -6.5, -15]),
    'hauler': ([-5, -4, -6, -9, -14, -24], [-6, -3.5, -5, -9, -15, -25], [-9, -4, -4, -8, -14, -24]),
    'van': ([-10, -4, -5, -9, -13, -22], [-17, -5, -4, -7.5, -13, -22], [-22, -8, -4, -6, -11.5, -20]),
    'rod': ([-7, -4, -4, -9, -16, -26], [-14, -5, -4, -6.5, -12.5, -22], [-20, -8, -4, -5, -10, -18]),
    'cab': ([-12, -5, -4, -8.5, -14, -24], [-20, -7, -3.5, -7, -13, -23], [-26, -11, -4, -5, -11, -20]),
    'wrecker': ([-9, -4.5, -4, -9, -14, -24], [-14, -6, -3.5, -7.5, -13, -23], [-20, -8, -3.5, -6, -12, -22]),
    'monster': ([-6, -4, -5, -8, -13, -22], [-11, -5, -4.5, -6, -10, -18], [-16, -8, -5, -4.5, -7.5, -14]),
    'coach': ([-6, -3.5, -5, -11, -18, -28], [-9, -4, -4, -9.5, -17, -28], [-13, -5, -3.5, -7.5, -16, -27]),
    'rig': ([-4, -4, -6, -9.5, -15, -25], [-6, -4, -5, -8.5, -14.5, -24], [-9, -4.5, -4, -8, -13.5, -23]),
}
EDGE = [(20, 80), (80, 250), (250, 800), (800, 2500), (2500, 6000), (6000, 16000)]
def balance(z, voice, k01, load):
    """Smooth zero-phase EQ, done on the whole circle so the loop stays periodic, that moves the band energies to the target."""
    a, b, c = (np.array(v, float) for v in TARGET[voice]); want = a + (b - a) * min(1, k01 * 2) if k01 < .5 else b + (c - b) * (k01 * 2 - 1)
    if load < .5: want = want + np.array([1.5, 2, 0, -5, -9, -11])
    f = np.fft.rfftfreq(len(z), 1 / SR); Z = np.fft.rfft(z); lf = np.log(np.maximum(f, 20)); g = np.zeros(6)
    for _ in range(14):
        G = db(np.interp(lf, np.log(BANDS), g)); P = np.abs(Z * G) ** 2; tot = P.sum()
        have = np.array([10 * np.log10(P[(f >= lo) & (f < hi)].sum() / tot + 1e-9) for lo, hi in EDGE]); g += np.clip(want - have, -6, 6) * .6; g = np.clip(g - g.max(), -34, 0)
    G = db(np.interp(lf, np.log(BANDS), g)); G[f < 25] = 0
    return np.fft.irfft(Z * G, len(z))

def loop(voice, rpm, load, seconds=1.25, seed=0):
    c = CH[voice]; r = rng(seed * 7919 + int(rpm)); V = VOICES[voice]
    cyc = 120.0 / rpm                                     # seconds per 720 degrees
    K = max(4, int(round(seconds / cyc))); ln = n(K * cyc); spc = ln / K   # whole cycles, whole samples
    k01 = (rpm - V['idle']) / (V['red'] - V['idle']); k01 = min(1, max(0, k01))
    N = ln * 3; banks = [np.zeros(N), np.zeros(N)]; env = np.zeros(N); fire = FIRE[voice]
    pw = c['pw'] * (1 - .45 * k01) * (1.0 if load > .5 else 1.25)
    m = n(pw * 5 / 1000); tt = np.arange(m) / SR * 1000
    # blow-down: steep rise, quick fall, then a suction dip
    shape = np.minimum(1, tt / .22) * np.exp(-tt / (pw * .55)) - .42 * np.exp(-((tt - pw * 2.1) / (pw * .8)) ** 2)
    nz_shape = np.exp(-tt / (pw * .9)) * np.minimum(1, tt / .15)
    jit = .05 + .05 * (1 - k01); jit *= 1 if load > .5 else 2.2
    amps = 1 + r.normal(0, jit, (K, len(fire))); tj = r.normal(0, .011 if load > .5 else .02, (K, len(fire))) * (1 - .6 * k01)
    cylg = 1 + r.normal(0, .07, len(fire))
    if load < .5 and voice not in ('hauler', 'rig', 'coach', 'wrecker'):                    # overrun: some weak firings
        weak = r.random((K, len(fire))) < (.16 + .1 * k01); amps[weak] *= .35
    if voice == 'hauler' and load < .5: amps *= np.where(np.arange(len(fire)) % 2, .45, 1.25)      # the engine brake: every other cylinder lets go with a crack
    if c.get('lump'): amps *= 1 + c['lump'] * (1 - .8 * k01) * np.where(np.arange(len(fire)) % 4 == 0, 1, -.35) * (1 + .5 * np.where(np.arange(K) % 2, -1, 1))[:, None]    # a cam made for speed cannot idle
    nz = np.tile(noise(ln, r), 3)
    for rep in range(3):
        for q in range(K):
            for j, (deg, bank, dly) in enumerate(fire):
                at = rep * ln + (q + deg / 720 + tj[q, j] / len(fire)) * spc + dly * SR / 1000; i = int(at); f = at - i
                a = amps[q, j] * cylg[j]
                s = shape * a; s = s * (1 - f) + np.concatenate([[0], s[:-1]]) * f
                if i + m >= N or i < 0: continue
                banks[bank][i:i + m] += s; banks[1 - bank][i:i + m] += s * c['cross'] * (.5 if bank != 1 else .45)
                env[i:i + m] += nz_shape * a
    out = np.zeros(N)
    hiss = hp(nz, 500, 1) * env
    for b in (0, 1):
        x = banks[b] + hiss * c['rasp'] * (.30 if load > .5 else .10) * (.5 + .9 * k01)
        x = comb(x, c['pipe'][b] / 1000, c['fb'] * (1 if load > .5 else 1.12), .28)
        out += x
    out -= out.mean()
    out = out * .30 / rms(out) + hp(out, 420, 1) / rms(hp(out, 420, 1)) * .30 + hp(out, 1500, 1) / rms(hp(out, 1500, 1)) * .10   # an open pipe radiates the change in flow, not the flow
    y = sat(out / (rms(out) * 3.0), c['drive'] * ((.75 + .6 * k01) if load > .5 else .55), .22)      # hot gas is not linear
    body = lp(y, c['muf'] * (.8 + 1.0 * k01) * (1.0 if load > .5 else .55), 2)
    res = sum(reson(y, f, q, g) for f, q, g in c['res'])
    tail = hp(y, 900, 1) * (.20 if load > .5 else .06) * (.5 + .8 * k01) * c['rasp'] * 1.5            # tail pipe crackle
    z = body * .75 + res * .55 + tail
    # intake: the throttle-body honk that says "I am on it"
    f0 = (len(fire) / 2) * rpm / 60; lo, hi = c['intake']
    ph = np.arange(N) / spc * len(fire) * TAU; pulses = (.5 + .5 * np.cos(ph)) ** 3
    ink = (pulses - pulses.mean()) + nz * .35 * pulses
    ink = bp(ink, lo * (.8 + .5 * k01), hi * (.8 + .7 * k01), 1)
    ink = sat(ink / rms(ink) * .4, 1.6) * c['ik'] * (.25 + .9 * k01) * (1 if load > .5 else .12)
    # valve train and injectors
    ticks = np.zeros(N); nt = len(fire) * (2 if voice not in SLOW else 1)
    tk = noise(n(.004), r) * exp_env(n(.004), .0008)
    ga = 1 + r.normal(0, .3, (K, nt))
    for rep in range(3):
        for q in range(K):
            for j in range(nt): add(ticks, tk, int(rep * ln + (q + (j + .37) / nt) * spc), ga[q, j])
    ticks = bp(ticks, 2200, 7500, 1) if voice not in SLOW else bp(ticks, 1100, 4200, 1) + reson(ticks, 1850, 9, .9)
    ticks = ticks / (rms(ticks) + 1e-9) * .3 * c['mech'] * (1.0 if voice not in SLOW else 1.2 - .5 * k01)
    z = z / rms(z) * .3 + ink * .55 + ticks
    if c['whine']:
        k1, k2 = c.get('wk', (3.7, 6.1)); w = np.round(f0 * k1 * ln / SR) * SR / ln; w2 = np.round(f0 * k2 * ln / SR) * SR / ln; tn = np.arange(N) / SR
        z += (np.sin(TAU * w * tn) + .5 * np.sin(TAU * w2 * tn)) * c['whine'] * .3 * (.4 + k01)
    z = balance(z[ln:2 * ln], voice, k01, load)
    return z / rms(z)

def electric(kind, seconds=1.4):
    ln = n(seconds); t = np.arange(ln) / SR; fq = lambda f: np.round(f * seconds) / seconds; r = rng(3)
    base = 210 if kind == 0 else 520
    x = sum(g * np.sin(TAU * fq(base * h) * t + p) for h, g, p in [(1, 1, 0), (2, .55, 1), (3, .28, 2), (6, .22, .4), (8.02, .16, 2.2), (12, .1, 1.1), (18.04, .05, .2)])
    x *= 1 + .10 * np.sin(TAU * fq(11) * t); road = np.tile(noise(ln, r), 3); road = bp(road, 120, 900, 1)[ln:2 * ln]; road /= rms(road)
    x = x / rms(x) + road * .45
    return x / rms(x)

def render():
    out = {}
    for v, d in VOICES.items():
        for i, rpm in enumerate(d['on']): out[f'{v}_on{i}'] = (loop(v, rpm, 1, 1.15 if rpm < 1500 else .9, i + 1), rpm)
        for i, rpm in enumerate(d['off']): out[f'{v}_off{i}'] = (loop(v, rpm, 0, .9, i + 11), rpm)
    out['electric_on0'] = (electric(0), 2100); out['electric_on1'] = (electric(1), 5200)
    return out

if __name__ == '__main__':
    import sys, time
    t0 = time.time(); o = render(); print(len(o), 'loops', sum(len(x) for x, _ in o.values()) / SR, 's audio', time.time() - t0)
