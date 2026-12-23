"""Original soundtrack. Four tracks, each rendered as four stems (drums, bass, chords, lead) that loop on the sample, and a daytime set of chords for free roam.
Everything is written into circular buffers: notes, delays and reverb tails that run past the end come back in at the start.
Tempos are chosen so that 16 bars are a whole number of samples at both 44.1 and 48 kHz."""
import numpy as np
from dsp import *
from dsp import _comb

# ------------------------------------------------------------------ circular helpers
def cput(buf, s, i, g=1.0, pan=0.0):
    """add mono or stereo note `s` at sample i, wrapping round. pan -1..1"""
    L = len(buf); i %= L
    if s.ndim == 1: s = np.stack([s * np.cos((pan + 1) * np.pi / 4) * 1.414, s * np.sin((pan + 1) * np.pi / 4) * 1.414], 1)
    s = s * g; k = 0
    while k < len(s):
        m = min(len(s) - k, L - i); buf[i:i + m] += s[k:k + m]; k += m; i = 0
def cconv(x, h):
    L = len(x); H = np.zeros((L, 2)); h = h if h.ndim == 2 else np.stack([h, h], 1)
    for k in range(0, len(h), L): q = h[k:k + L]; H[:len(q)] += q
    return np.fft.irfft(np.fft.rfft(x, axis=0) * np.fft.rfft(H, axis=0), L, axis=0)
def cverb(x, wet, **k): return x + cconv(x, ir(**k)) * wet
def cdelay(x, sec, fb=.5, wet=.4, tone_=(300, 3200), pp=True, reps=9):
    """dub delay: each repeat is darker, thinner and swaps sides"""
    h = np.zeros((n(sec * reps) + n(.05), 2)); g = 1.0; p = np.zeros(n(.04)); p[0] = 1
    for k in range(1, reps):
        p = lp(hp(p, tone_[0], 1), tone_[1], 1); c = (k % 2) if pp else None; i = n(sec * k)
        if c is None: h[i:i + len(p)] += p[:, None] * g
        else: h[i:i + len(p), c] += p * g * 1.25; h[i:i + len(p), 1 - c] += p * g * .3
        g *= fb
    return x + cconv(x, h) * wet
def cfx(x, f):
    """run any causal process on two laps and keep the second, so its state wraps too"""
    return f(np.concatenate([x, x]))[len(x):]
def widen(x, ms=11, g=.5):
    s = np.roll(x.mean(1), n(ms / 1000)) * g; return np.stack([x[:, 0] + s, x[:, 1] - s], 1)
def bass_mono(x, fc=160):
    m = x.mean(1); lo = cfx(m, lambda y: lp(lp(y, fc, 1), fc, 1)); hi = x - cfx(x, lambda y: lp(lp(y, fc, 1), fc, 1)); return hi + lo[:, None]

@njit(cache=True)
def _blep(fr, ph, pw, sq, sr):
    out = np.zeros(len(fr)); p = ph
    for i in range(len(fr)):
        d = fr[i] / sr; p += d
        if p >= 1: p -= 1
        def_ = 0.0
        if p < d: t = p / d; def_ = t + t - t * t - 1
        elif p > 1 - d: t = (p - 1) / d; def_ = t * t + t + t + 1
        v = 2 * p - 1 - def_
        if sq:
            q = p + pw
            if q >= 1: q -= 1
            e = 0.0
            if q < d: t = q / d; e = t + t - t * t - 1
            elif q > 1 - d: t = (q - 1) / d; e = t * t + t + t + 1
            v = v - (2 * q - 1 - e)
        out[i] = v
    return out
def saw(f, ln=None, ph=0.0):
    fr = np.full(ln, float(f)) if np.isscalar(f) else np.asarray(f, float); return _blep(fr, ph % 1.0, .5, False, SR)
def pulse(f, ln=None, ph=0.0, pw=.5):
    fr = np.full(ln, float(f)) if np.isscalar(f) else np.asarray(f, float); return _blep(fr, ph % 1.0, pw, True, SR)
def whole(fr):
    """nudge a two-lap pitch curve (by a few hundredths of a percent) so that a lap is a whole number of cycles and the wave meets itself"""
    L = len(fr) // 2; c = fr[L:].sum() / SR; return fr * (np.round(c) / c)
def hz(m): return 440.0 * 2 ** ((m - 69) / 12)

# ------------------------------------------------------------------ drum kit: synthesised, then dirtied like a sampler of the time
def kit(seed=1, tune=1.0, room_=.25):
    r = rng(seed); K = {}
    def kick(f0, f1, d, click, dr):
        ln = n(.42); f = f1 + (f0 - f1) * exp_env(ln, .016) + 28 * exp_env(ln, .07); x = osc(f) * ad(ln, .0008, d); x[:n(.012)] += (hp(noise(n(.012), r), 1800) * exp_env(n(.012), .0025)) * click
        x += peak(np.zeros(ln) + osc(np.full(ln, f1 * 3.1)) * exp_env(ln, .03), 200, 3) * .25; return fade(sat(x, dr), .0003, .08)
    K['k'] = kick(310 * tune, 50 * tune, .13, .9, 2.4); K['K'] = kick(230, 44, .24, .5, 2.8); K['kb'] = lp(kick(380 * tune, 66 * tune, .075, 1.1, 1.8), 5200)
    def snare(f, d, wire, body, br=1.0):
        ln = n(.34); t = np.arange(ln) / SR; b = sum(g * np.sin(TAU * f * k * t * (1 + .10 * np.exp(-t / .012)) + p) * np.exp(-t / (d * m)) for k, g, p, m in ((1, 1, 0, .6), (1.59, .6, 1, .45), (2.14, .35, 2, .35), (2.92, .2, .5, .25)))
        w = noise(ln, r); w = bp(w, 1400 * br, 9500, 1) * (ad(ln, .0008, d) + .5 * exp_env(ln, .008)); c = hp(noise(ln, r), 900, 1) * exp_env(ln, .0025); return fade(sat(b * body + w * wire * 1.6 + c * .8, 1.9), .0003, .06)
    K['s'] = snare(192 * tune, .085, .8, .85); K['S'] = snare(178, .14, 1.0, .9, .85); K['g'] = lp(snare(205 * tune, .045, .5, .5), 6500) * .8
    ln = n(.2); K['r'] = fade(sum(np.sin(TAU * f * np.arange(ln) / SR) * exp_env(ln, d) for f, d in ((1720, .012), (820, .02), (2650, .007))) + bp(noise(ln, r), 1500, 6000) * exp_env(ln, .004), .0003, .03)
    ln = n(.3); cl = np.zeros(ln)
    for k, a in enumerate((0, .011, .021, .031)): add(cl, noise(n(.25), r) * exp_env(n(.25), .006 if k < 3 else .075), n(a), .8 if k < 3 else 1)
    K['c'] = fade(sat(bp(cl, 850, 6500, 1), 1.6), .0003, .05)
    def hat(d, seed_, ln=.5):
        q = rng(seed_); m = n(ln); t = np.arange(m) / SR; x = sum(np.sign(np.sin(TAU * f * t + q.uniform(0, 6))) for f in (2 * 205.3, 2 * 304.4, 2 * 369.6, 2 * 522.7, 800, 2 * 540.5)) / 6; x = hp(x, 6800, 4) * 1.2 + hp(noise(m, q), 7200, 2) * .55; return fade(x * (ad(m, .0006, d) + .4 * exp_env(m, .004)), .0003, .03)
    K['h'] = hat(.022, 3, .12); K['H'] = hat(.03, 4, .14); K['o'] = hat(.16, 5, .5)
    ln = n(1.6); q = rng(9); t = np.arange(ln) / SR; ride = sum(np.sin(TAU * f * t + q.uniform(0, 6)) * np.exp(-t / d) for f, d in zip(q.uniform(2200, 9500, 26), q.uniform(.15, .8, 26))) / 9; K['R'] = fade(ride + hp(noise(ln, q), 6000) * exp_env(ln, .3) * .15 + np.sin(TAU * 3120 * t) * exp_env(ln, .05) * .4, .0005, .2)
    cr = sum(np.sin(TAU * f * t + q.uniform(0, 6)) * np.exp(-t / d) for f, d in zip(np.exp(q.uniform(np.log(700), np.log(13000), 60)), q.uniform(.1, .9, 60))) / 14; K['X'] = fade((cr + bp(noise(ln, q), 2500, 14000, 1) * (exp_env(ln, .38) + .5 * exp_env(ln, .04)) * .9) * ad(ln, .001, 2), .0005, .4)
    ln = n(.09); K['z'] = fade(hp(noise(ln, r), 5200) * seg(ln, [(0, 0), (.022, 1), (.05, .35), (.09, 0)]), .002, .01)        # shaker
    def tom(f, d=.16): m = n(.45); return fade(sat(osc(f * (1 + .7 * exp_env(m, .02))) * ad(m, .001, d) + lp(noise(m, r), 2500) * exp_env(m, .01) * .5, 1.8), .0003, .08)
    K['t'] = tom(92); K['T'] = tom(138); K['u'] = tom(190, .12)
    def conga(f, slap): m = n(.3); return fade(osc(f * (1 + .10 * exp_env(m, .015))) * ad(m, .0008, .07 if not slap else .035) + bp(noise(m, r), 900, 4500) * exp_env(m, .006) * (.25 + slap), .0003, .04)
    K['y'] = conga(228, 0); K['Y'] = conga(332, .5); K['b'] = fade(sat((pulse(562, n(.25)) + pulse(845, n(.25))) * exp_env(n(.25), .05), 1.5), .0003, .03)
    K['b'] = bp(K['b'], 500, 5000, 1)
    for k in K: K[k] = norm(K[k], .95)
    return K

class Song:
    def __init__(s, k, bars=16, swing=0.0, seed=1, long=1):
        """k = 1152000 / bpm, whole number"""
        s.bpm = 1152000 / k; s.bars = bars; s.step = 60 / s.bpm / 4 * SR; s.L = int(round(bars * 16 * s.step)); s.swing = swing; s.r = rng(seed); s.beat = 60 / s.bpm; s.kicks = []
    def at(s, bar, st=0.0):
        i = int(np.floor(st)); fr = st - i; off = s.swing * s.step if i % 2 else 0
        return int(round((bar * 16 + i + fr) * s.step + off))
    def sec(s, steps): return steps * s.step / SR
    def buf(s, laps=1): return np.zeros((s.L * laps, 2))
    def seq(s, buf, kit_, bars, rows, gain=1.0, human=.003, key=None):
        """rows: {drum: (pattern of 16 digits, level, pan)}; digit = strength"""
        for bar in bars:
            for d, (pat, g, pan) in rows.items():
                for st, ch in enumerate(pat):
                    if ch in '-. ': continue
                    v = int(ch) / 9; j = s.r.normal(0, human) if d not in 'kK' else s.r.normal(0, human * .3)
                    x = kit_[d]; x = pitch(x, 1 + s.r.normal(0, .012)) if d in 'sgSTtuyY' else x
                    if v < .6: x = lp(x, 2500 + 9000 * v, 1)
                    cput(buf, x, s.at(bar, st) + n(j), gain * g * v ** 1.35, pan)
                    if d in ('k', 'K') and v > .55: s.kicks.append(s.at(bar, st))
    def duck(s, depth=.6, hold=.03, rel=.16, laps=1):
        """sidechain curve from the kicks"""
        L = s.L; e = np.zeros(L); w = n(hold); m = n(rel * 3); sh = np.r_[np.ones(w), np.exp(-np.arange(m) / (rel * SR * .55))]
        for k in s.kicks:
            ix = (np.arange(len(sh)) + k) % L; e[ix] = np.maximum(e[ix], sh)
        g = 1 - depth * e; g = cfx(g, lambda y: lp(y, 60, 1)); return np.tile(g, laps)[:, None]
def dirty(x, drive=1.8, bits=12, rate=30000, mixv=.7, hpf=30):
    """the breakbeat chain: old sampler, hot desk, heavy parallel compression"""
    def f(y):
        c = np.stack([crush(np.clip(y[:, i], -1.6, 1.6) / 1.6, bits, rate) * 1.6 for i in (0, 1)], 1); y = y * (1 - mixv) + c * mixv
        q = compress(y, -22, 8, .003, .09, 9); y = y * .65 + sat(q * .5, drive) * .55; return hp(y, hpf)
    return cfx(x, f)

# ------------------------------------------------------------------ instruments (each returns one note)
def rel(ln, d): return fade(np.ones(ln), .0004, min(d, ln / SR * .9))
def rhodes(m, dur, v=.8):
    f = hz(m); ln = n(dur + .12); t = np.arange(ln) / SR; bark = v * 1.5 * np.exp(-t / .35)
    x = np.sin(TAU * f * t + 1.35 * bark * np.sin(TAU * f * t)) + .22 * v * np.sin(TAU * f * t + 1.1 * np.exp(-t / .05) * np.sin(TAU * f * 14 * t)) + .25 * np.sin(TAU * f * 2 * t) * np.exp(-t / .5)
    return sat(x * ad(ln, .002, 1.1 * (60 / m) ** 2 + .25) * v, 1.3) * rel(ln, .12)
def detuned(m, ln, cents=(-13, -6, 0, 7, 12), r=None, f=saw):
    r = r or rng(m); L = np.zeros(ln); R = np.zeros(ln)
    for i, c in enumerate(cents):
        x = f(hz(m + c / 100), ln, r.uniform()); p = (i / (len(cents) - 1)) if len(cents) > 1 else .5; L += x * np.cos(p * np.pi / 2); R += x * np.sin(p * np.pi / 2)
    return np.stack([L, R], 1) / len(cents) ** .6
def st(x, g): return np.stack([g(x[:, 0]), g(x[:, 1])], 1)
def supersaw(ms, dur, c0, c1, tau=.12, a=.004, d=9.0, q=1.0, r_=.08, cents=(-14, -7, 0, 6, 13)):
    ln = n(dur + r_); x = sum(detuned(m, ln, cents) for m in ms) / len(ms) ** .7; fc = c1 + (c0 - c1) * exp_env(ln, tau); e = ad(ln, a, d) * rel(ln, r_); return st(x, lambda y: svf(y, fc, q)) * e[:, None]
def padn(ms, dur, cut, a=.35, r_=.5, q=.8):
    ln = n(dur + r_); x = sum(detuned(m, ln, (-10, -3, 4, 11)) + .5 * detuned(m, ln, (-5, 6), f=lambda f, l, p: pulse(f, l, p, .42)) for m in ms) / len(ms) ** .7
    t = np.arange(ln) / SR; e = np.minimum(1, t / a) * np.minimum(1, np.maximum(0, (dur + r_ - t) / r_)); fc = cut * (1 + .25 * np.sin(TAU * .23 * t)); return st(x, lambda y: svf(y, fc, q)) * e[:, None]
def pluck(m, dur=.3, cut=4200, d=.09, res=.35, sq=False, v=1.0):
    ln = n(dur); f = hz(m); x = (pulse(f, ln, .1, .35) if sq else saw(f, ln)) * .7 + saw(f * 1.004, ln, .4) * .5; fc = 180 + f + cut * v * exp_env(ln, d); return ladder(x, fc, res, 1.2) * ad(ln, .001, d * 2.2) * rel(ln, .03) * v
def glide_line(song, notes, L, wave='saw', glide=.045, drift=0.0):
    """notes [(sample, length samples, midi, velocity, slide)] -> frequency, gate and accent curves over L samples"""
    fr = np.zeros(L); gate = np.zeros(L); acc = np.zeros(L); env = np.full(L, 1e3); last = hz(notes[0][2]) if notes else 100
    order = sorted(notes); cur = last; prev_end = 0
    fr[:] = np.nan
    for i, (a, d, m, v, sl) in enumerate(order):
        b = min(L, order[i + 1][0] if i + 1 < len(order) else L); fr[a:b] = hz(m); e = min(L, a + d); gate[a:e] = v; acc[a:b] = v
        if not sl: env[a:b] = np.arange(b - a)
        else: env[a:b] = env[a - 1] + 1 + np.arange(b - a) if a > 0 else np.arange(b - a)
    fr[np.isnan(fr)] = hz(order[0][2]); lf = np.log(fr); k = np.exp(-1 / (glide * SR * .35)); from scipy.signal import lfilter
    lf = lfilter([1 - k], [1, -k], lf - lf[0]) + lf[0]; return np.exp(lf), gate, acc, env / SR
def acid(song, notes, L, cut=300, envamt=2600, d=.13, res=.78, drive=2.2, sweep=None, sq=.0):
    """the squelch: one oscillator, 4 pole filter close to whistling, accents open it"""
    N2 = notes + [(a + L, dd, m, v, s) for a, dd, m, v, s in notes]; fr, g, ac, en = glide_line(song, N2, 2 * L, glide=.05); fr = whole(fr); x = saw(fr) * (1 - sq) + pulse(fr) * sq
    sw = np.ones(2 * L) if sweep is None else np.tile(sweep, 2); fc = sw * (cut + envamt * ac ** 2 * np.exp(-en / (d * (1.25 - .5 * ac)))); amp = lfgate(g, .003, .02) * (.55 + .45 * np.exp(-en / .25))
    y = ladder(x, fc, np.clip(res + .1 * (ac - .7), 0, .93), drive) * amp; return y[L:2 * L]
def lfgate(g, a, r): return follow(g, a, r)
def reese(song, notes, L, cut=420, q=1.3, sub=.8, drive=2.0, mv=.5, mvs=.9, glide=.03, dirt=0.35):
    N2 = notes + [(a + L, dd, m, v, s) for a, dd, m, v, s in notes]; fr, g, ac, en = glide_line(song, N2, 2 * L, glide=glide); t = np.arange(2 * L) / L
    fr = whole(fr); x = saw(whole(fr * 1.0065)) + saw(whole(fr * .9935), ph=.4) + .6 * saw(whole(fr * 2.004), ph=.2) * .5; a = lfgate(g, .004, .03) * (.75 + .25 * np.exp(-en / .18)); fc = cut * (1 + mv * np.sin(TAU * np.round(mvs * L / SR) * t)) * (1 + 1.6 * np.exp(-en / .05)) * (.6 + .5 * ac)
    y = svf(x, fc, q) * .5; y = sat(y, drive); y = y * (1 - dirt) + dirt * hp(sat(y * 3, 3), 260, 1); s = np.sin(TAU * np.cumsum(fr) / SR); y = hp(y, 90, 1) + sat(s, 1.5) * sub; return (y * a)[L:2 * L]
def fmbass(m, dur, v=1.0, idx=3.2, ratio=1.0, d=.12):
    ln = n(dur); f = hz(m); t = np.arange(ln) / SR; e = np.exp(-t / d); x = np.sin(TAU * f * t + idx * v * (e + .18) * np.sin(TAU * f * ratio * t + .3 * np.sin(TAU * f * 2 * t))); return sat(x * (.6 + .4 * np.exp(-t / .3)), 1.8 + v) * rel(ln, .02) * v
def guitar(ms, dur, mute=False, seed=0, gain=7.0):
    """plucked string model, twice, through a hot amp and a 4x12"""
    ln = n(dur + (.03 if mute else .08)); o = []
    for side in (0, 1):
        r = rng(seed * 31 + side + int(sum(ms))); x = np.zeros(ln)
        for k, m in enumerate(ms):
            f = hz(m) * (1 + r.normal(0, .0012)); p = 1 / f; e = np.zeros(ln); b = min(n(p), ln); e[:b] = lp(noise(b, r), 3800, 1); e = e - np.r_[np.zeros(n(p * .18)), e][:ln] * .8
            x += pad(np.r_[np.zeros(n(.0035 * k)), _comb(e, p * SR - .5, .90 if mute else .9965, .45 if mute else .16)], ln)
        x = x / (np.abs(x).max() + 1e-9); x = hp(x, 95 if mute else 80, 1); x = np.tanh(x * gain * (1 if mute else 1.3) + .15) - np.tanh(.15); x = np.tanh(hp(x, 60) * 1.8)
        x = lp(lp(hp(x, 85), 4600, 2), 5400, 2); x = peak(x, 125, 4, 1.1); x = peak(x, 480, -4, 1); x = peak(x, 2300, 5, 1.0); o.append(x * rel(ln, .02 if mute else .06))
    return np.stack(o, 1)
def leadline(song, notes, L, cut=3200, res=.25, glide=.05, vib=.18, sq=.5, drive=1.4, d=.5, det=1.006):
    N2 = notes + [(a + L, dd, m, v, s) for a, dd, m, v, s in notes]; fr, g, ac, en = glide_line(song, N2, 2 * L, glide=glide); t = np.arange(2 * L) / SR; v_ = vib * np.clip((en - .16) / .25, 0, 1); fr = fr * 2 ** (v_ * np.sin(TAU * 5.6 * t) / 12)
    fr = whole(fr); x = saw(fr) * (1 - sq) + pulse(fr, pw=.4) * sq + .7 * saw(whole(fr * det), ph=.3); y = ladder(x * .6, cut * (.6 + .5 * ac) * (1 + .8 * np.exp(-en / .1)), res, drive) * lfgate(g, .006, .05) * (.7 + .3 * np.exp(-en / d)); return y[L:2 * L]
def voice(m, dur, vow='a', v=1.0, seed=0, slide=0.0):
    """a chopped 'vocal' that is no word and no person: buzzy source through mouth resonances"""
    F = dict(a=(730, 1150, 2500), e=(480, 1850, 2550), o=(480, 830, 2450), i=(300, 2250, 3000), u=(320, 780, 2300))[vow]; ln = n(dur); r = rng(seed); t = np.arange(ln) / SR; f = hz(m) * 2 ** (slide * np.exp(-t / .05) / 12) * (1 + .008 * np.sin(TAU * 5 * t))
    s = saw(f) + .18 * noise(ln, r) * (1 + 3 * np.exp(-t / .012)); y = sum(reson(s, q, k, g) for q, k, g in zip(F, (7, 9, 10), (1, .75, .4))) + .08 * s; return sat(y * 1.6, 1.8) * seg(ln, [(0, 0), (.012, 1), (dur * .7, .8), (dur, 0)]) * v
def scratch(dur, moves, seed=0, base=60):
    """a record moved by hand: moves = [(time 0..1, position 0..1)...] over a short vowel-and-noise sample"""
    smp = np.concatenate([voice(base, .30, 'a', 1, seed), voice(base + 3, .22, 'e', 1, seed + 1)]); ln = n(dur); x, y = zip(*moves); p = np.interp(np.arange(ln) / ln, x, y); p = lp(np.r_[np.full(400, p[0]), p], 55, 1)[400:] * (len(smp) - 2); o = np.interp(p, np.arange(len(smp)), smp); sp = np.abs(np.gradient(p)); return fade(o * np.minimum(1, sp * 1.6) + bp(noise(ln, rng(seed)), 1500, 6000) * np.minimum(.25, sp * .10), .003, .02)
def riser(dur, r, f0=400, f1=9000):
    ln = n(dur); e = np.linspace(0, 1, ln) ** 2.2; return fade(svf(noise(ln, r), f0 * (f1 / f0) ** np.linspace(0, 1, ln), 2.2, 'band') * e, .01, .004)
def orch(ms, dur=.55, v=1.0):
    ln = n(dur); t = np.arange(ln) / SR; f = 1 + .02 * np.exp(-t / .02); x = np.zeros((ln, 2))
    for m in ms:
        for c in (-9, 8): y = saw(hz(m + c / 100) * f, ph=m * .13 + c); x[:, 0 if c < 0 else 1] += y; x[:, 1 if c < 0 else 0] += y * .4
    x = st(x, lambda y: svf(y, 900 + 5200 * np.exp(-t / .12), .8)); th = osc(75 * (1 + .6 * exp_env(ln, .03))) * exp_env(ln, .12) * 2; return sat((x / len(ms) + th[:, None] * .4) * ad(ln, .002, .17)[:, None] * 1.4, 1.5) * rel(ln, .05)[:, None] * v
def crackle(L, r, rate=11, lvl=1.0):
    x = np.zeros((L, 2))
    for _ in range(int(L / SR * rate)): k = n(r.uniform(.0004, .002)); cput(x, noise(k, r) * np.hanning(k) * r.pareto(2.6), int(r.uniform(0, L)), .10, r.uniform(-.8, .8))
    h = np.stack([noise(L, r), noise(L, r)], 1); h = np.fft.irfft(np.fft.rfft(h, axis=0) * (np.fft.rfftfreq(L, 1 / SR)[:, None] > 900) / (1 + (np.fft.rfftfreq(L, 1 / SR)[:, None] / 5000) ** 2), L, axis=0); return (np.clip(x, -1, 1) + h * .012) * lvl

NAT = {'Em': (4, [0, 2, 3, 5, 7, 8, 10]), 'Dm': (2, [0, 2, 3, 5, 7, 8, 10]), 'Am': (9, [0, 2, 3, 5, 7, 8, 10])}
def deg(key, root, d):
    """scale step d above chord root, staying in the key (used by bass lines)"""
    tonic, sc = NAT[key]; pcs = sorted((tonic + s) % 12 for s in sc); rp = root % 12; k = min(range(7), key=lambda i: min((pcs[i] - rp) % 12, (rp - pcs[i]) % 12)); o, i = divmod(k + d, 7); return root - rp + pcs[i] + 12 * o + (0 if pcs[k] == rp else rp - pcs[k] if d % 7 == 0 else 0)
def line(song, bar, pat, root, key, oct_=0, vel=.8, L=None):
    """pat: [(step, length in steps, scale step, velocity, slide)]"""
    return [(song.at(bar, a), int(l * song.step * .96), deg(key, root, d) + 12 * oct_, v, s) for a, l, d, v, s in pat]
def mel(song, bar, ns): return [(song.at(bar, a), int(l * song.step * .97), m, v, s) for a, l, m, v, s in ns]
def fit(x, target): return x * db(target - lufs(x))
FX = dict(sec=1.6, bright=7000, dark=2200)

# ================================================================== RACE: "Redline Ritual", E minor, 138
def race():
    s = Song(8348, swing=.06, seed=11); K = kit(1, 1.04); d = s.buf(); r = rng(12)
    A = dict(k=('9-----7---8-----', 1.0, 0), s=('----9--2-3--9--3', .82, 0), h=('6-4-7-4-6-4-7-45', .34, .25), g=('-------4-4-----4', .4, -.1))
    B = dict(k=('9-----7---8--6--', 1.0, 0), s=('----9--2-3--9-3-', .82, 0), h=('6-4-7-4-6-4---45', .34, .25), o=('------------7---'[::-1].replace('7', '-')[:12] + '--6-', .22, .25), g=('-3-----4-4------', .4, -.1))
    C = dict(k=('9--5--7---9-----', 1.0, 0), s=('----9--2-3--9--4', .82, 0), h=('6-4-7-4-6-4-7-45', .34, .25), g=('-------4-4----44', .4, -.1))
    for b in range(16): s.seq(d, K, [b], (A, B, A, C)[b % 4])
    s.seq(d, K, range(16), dict(H=('--7---7---7---7-', .30, -.3), z=('4364436443644364', .16, -.45)))
    s.seq(d, K, range(8, 16), dict(R=('7---7---7---7---', .13, .4)))
    s.seq(d, K, [0, 8], dict(X=('9---------------', .40, -.2)))
    s.seq(d, K, [7], dict(S=('--------5-6-7787', .5, 0), T=('------------7---', .5, -.3)))
    s.seq(d, K, [15], dict(S=('5-5-5-5-55666789', .5, 0), T=('--------7-7-----', .5, -.4), t=('------------8-8-', .6, .3)))
    s.seq(d, K, [3, 11], dict(K=('----------------', .8, 0), u=('-------------5-6', .4, .4)))
    drums = dirty(d * .8, 2.0, 12, 30000, .75); drums = cverb(drums, .05, sec=.5, bright=6500, dark=3000, seed=3, pre=.004)
    prog = [40, 40, 40, 40, 36, 36, 38, 38, 40, 40, 40, 40, 33, 33, 35, 35]      # E E C D E E A B
    P1 = [(0, 1, 0, .95, 0), (2, 1, 0, .6, 0), (3, 1, 0, .75, 0), (5, 1, 7, .9, 0), (7, 1, 0, .7, 0), (9, 1, 0, .6, 0), (10, 2, 2, .95, 0), (12, 1, 3, .8, 1), (14, 2, 2, .7, 1)]
    P2 = [(0, 1, 0, .95, 0), (2, 1, 0, .6, 0), (3, 1, 0, .75, 0), (5, 1, 7, .9, 0), (7, 1, 0, .7, 0), (9, 1, 0, .6, 0), (11, 1, 6, .95, 0), (13, 1, 4, .8, 0), (14, 1, 3, .8, 1), (15, 1, 2, .75, 1)]
    ac, sb = [], []
    for b, rt in enumerate(prog): ac += line(s, b, P2 if b % 2 else P1, rt, 'Em', 0); sb += line(s, b, [(0, 4, 0, .9, 0), (5, 2, 0, .7, 0), (8, 2, 0, .8, 0), (10, 5, 0, .85, 0)], rt, 'Em', 0)
    sw = np.interp(np.arange(s.L), np.linspace(0, s.L, 9), [.7, .9, 1.2, 1.7, .8, 1.0, 1.4, 2.0, .7]); a1 = acid(s, ac, s.L, 260, 2300, .11, .74, 2.6, sw, .25); r1 = reese(s, sb, s.L, 360, 1.2, .9, 2.0, .35, .55)
    bs = a1 / rms(a1) * .13 + hp(sat(a1 / rms(a1) * .5, 3), 500, 1) * .06 + r1 / rms(r1) * .13; bass = np.stack([bs, bs], 1); duck = s.duck(.62, .02, .11); bass = bass * duck
    CH = {40: (64, 67, 71, 74), 36: (64, 67, 71, 72), 38: (62, 66, 69, 74), 33: (60, 64, 67, 69), 35: (59, 64, 66, 69)}
    c = s.buf(); pads = s.buf(); arp = s.buf()
    for b in range(0, 16, 2):
        ch = CH[prog[b]]; cb = tuple(x if b < 14 else {64: 63}.get(x, x) for x in ch); cput(pads, padn([m - 12 for m in ch[:3]] + [ch[3]], s.sec(32), 900, .15, .3), s.at(b), .5)
        for q, (bb, sts) in enumerate(((b, ((0, 1.6, 1), (3, 1.4, .8), (6, 1.4, .85), (11, 1.2, .7))), (b + 1, ((0, 1.6, .9), (3, 1.4, .8), (6, 1.4, .85), (10, 1.2, .8), (13, 1.6, .9))))):
            for a, l, v in sts: cput(c, supersaw(ch if q == 0 else cb, s.sec(l), 6800 * v, 700, .07, .003, .25, 1.3), s.at(bb, a), .55 * v)
        for q in range(32):
            o = ch + tuple(x + 12 for x in ch[:2]); m = o[(q * 5) % 6] + 12; cput(arp, pluck(m, .22, 3600 + 1800 * np.sin(b / 16 * TAU), .06, .3, True, .55 + .35 * (q % 3 == 0)), s.at(b + q // 16, q % 16), .30, .55 * np.sin(q * 1.7))
    arp = cdelay(arp, s.beat * .75, .5, .45, (500, 4200)); c = cverb(cdelay(c, s.beat * .75, .4, .22, (400, 3500)), .12, **FX); chords = cfx((c + arp * .8 + pads * .55) * (1 - (1 - duck) * .85), lambda y: hp(y, 170, 2))
    # lead: 32 bars. 1-16 the hook, 17-32 squelch, chops and a climb
    H = [[(0, 3, 76, .9, 0), (3, 3, 74, .8, 0), (6, 2, 71, .8, 0), (8, 3, 74, .85, 0), (11, 5, 69, .9, 1)], [(0, 3, 67, .8, 0), (3, 3, 69, .8, 0), (6, 4, 71, .9, 1), (10, 2, 69, .7, 0), (12, 4, 67, .8, 1)], [(0, 3, 76, .9, 0), (3, 3, 74, .8, 0), (6, 2, 71, .8, 0), (8, 3, 74, .85, 0), (11, 5, 79, .95, 1)], [(0, 6, 78, .85, 1), (6, 2, 74, .8, 0), (8, 8, 71, .9, 1)],
         [(0, 3, 76, .9, 0), (3, 3, 74, .8, 0), (6, 2, 72, .8, 0), (8, 3, 74, .85, 0), (11, 5, 67, .9, 1)], [(0, 6, 72, .8, 0), (6, 10, 71, .85, 1)], [(0, 3, 78, .9, 0), (3, 3, 76, .8, 0), (6, 2, 74, .8, 0), (8, 3, 76, .85, 0), (11, 5, 69, .9, 1)], [(0, 4, 74, .85, 0), (4, 4, 76, .85, 1), (8, 8, 78, .95, 1)],
         [(0, 3, 79, .95, 0), (3, 3, 78, .8, 0), (6, 2, 74, .8, 0), (8, 3, 76, .85, 0), (11, 5, 71, .9, 1)], [(0, 3, 67, .8, 0), (3, 3, 69, .8, 0), (6, 4, 71, .9, 1), (10, 2, 74, .7, 0), (12, 4, 76, .85, 1)], [(0, 3, 79, .95, 0), (3, 3, 78, .8, 0), (6, 2, 74, .8, 0), (8, 3, 76, .85, 0), (11, 5, 83, 1.0, 1)], [(0, 10, 81, .9, 1), (10, 6, 79, .8, 1)],
         [(0, 3, 81, .95, 0), (3, 3, 79, .85, 0), (6, 2, 76, .8, 0), (8, 3, 79, .85, 0), (11, 5, 72, .9, 1)], [(0, 6, 76, .85, 0), (6, 10, 74, .85, 1)], [(0, 6, 78, .9, 0), (6, 2, 76, .8, 0), (8, 8, 71, .9, 1)], [(0, 4, 71, .8, 0), (4, 4, 75, .85, 1), (8, 8, 78, 1.0, 1)]]
    nt = [x for b, q in enumerate(H) for x in mel(s, b, q)]; LL = 2 * s.L; ld = leadline(s, nt, LL, 3600, .28, .045, .16, .35, 1.8); lead = s.buf(2); lead += np.stack([ld, ld], 1) / rms(ld[:s.L]) * .12
    # second half: high acid answering the vocal chops
    q2 = []
    for b in range(16, 32):
        rt = prog[b - 16] + 24; q2 += line(s, b, [(0, 1, 0, .9, 0), (3, 1, 2, .7, 0), (6, 1, 4, .95, 1), (7, 1, 3, .6, 1), (9, 1, 0, .6, 0), (11, 1, 7, .95, 0), (12, 2, 6, .8, 1), (14, 1, 4, .7, 0)] if b % 2 == 0 else [(0, 1, 0, .8, 0), (2, 1, 0, .6, 0), (3, 1, 7, .95, 0), (5, 1, 4, .7, 0), (6, 2, 6, .9, 1), (10, 1, 2, .8, 0), (12, 1, 3, .8, 1), (13, 1, 4, .9, 1)], rt, 'Em', 0)
    sw2 = np.interp(np.arange(LL) / s.L, [0, 1, 1.25, 1.5, 1.75, 1.95, 2], [.5, .5, 1.0, .8, 1.8, 3.0, .5]); a2 = acid(s, q2, LL, 420, 2600, .10, .82, 2.0, sw2, 0); lead += np.stack([a2, np.roll(a2, n(.012))], 1) / rms(a2[s.L:]) * .085
    for b in range(16, 32, 4):
        for bb, a, m, vw, v in ((0, 4, 64, 'e', .8), (0, 10, 67, 'a', 1), (1, 6, 64, 'o', .7), (2, 4, 64, 'e', .8), (2, 7, 64, 'e', .6), (2, 10, 71, 'a', 1), (3, 12, 62, 'a', .7), (3, 14, 64, 'e', .8)): cput(lead, voice(m - 12, .16, vw, v, bb, 3), s.at(b + bb, a), .34, .25 * (-1) ** bb)
        cput(lead, scratch(s.sec(4), [(0, 0), (.22, .6), (.4, .1), (.62, .8), (.75, .35), (1, .95)], b), s.at(b + 3, 4), .34, -.3)
    cput(lead, riser(s.sec(32), r), s.at(30), .5); cput(lead, riser(s.sec(16), r, 600, 7000), s.at(15), .28); cput(lead, K['X'], 0, .22, .3)
    lead = cverb(cdelay(lead, s.beat * .75, .45, .30, (450, 3800)), .14, **FX) * (1 - (1 - np.tile(duck, (2, 1))) * .45); lead = cfx(lead, lambda y: hp(y, 220, 2))
    return s, dict(drums=drums, bass=bass, chords=chords, lead=lead), dict(drums=-15.5, bass=-19.5, chords=-21.5, lead=-20.5)

# ================================================================== ROAM: "Sodium Drive", A minor, 125, lazy swung breaks
def roam():
    s = Song(9216, swing=.17, seed=21); K = kit(2, .96); d = s.buf(); r = rng(22)
    A = dict(k=('9------5--8-----', 1.0, 0), s=('----8--2----8--2', .72, 0), g=('-------4-3-----3', .4, -.1), h=('6-5-7-5-6-5-7-5-', .27, .2))
    B = dict(k=('9--4------8---5-', 1.0, 0), s=('----8--2-2--8---', .72, 0), g=('---------4----43', .4, -.1), h=('6-5-7-5-6-5---5-', .27, .2), o=('------------5---'.replace('5', '-')[:14] + '5-', .17, .2))
    for b in range(16): s.seq(d, K, [b], (A, B)[b % 2], human=.004)
    s.seq(d, K, range(16), dict(z=('5364536453645364', .15, -.5), r=('------5-------5-', .14, .45)))
    s.seq(d, K, range(4, 16), dict(y=('---5--5----5--5-', .22, -.4), Y=('----------5-----', .2, .5))); s.seq(d, K, [0], dict(X=('6---------------', .28, -.2)))
    s.seq(d, K, [7, 15], dict(g=('----------444567', .6, 0), t=('-------------6--', .4, .3))); s.seq(d, K, [11], dict(o=('--5-------------', .2, .2)))
    drums = cverb(dirty(d * .75, 1.6, 12, 27000, .85), .07, sec=.6, bright=5000, dark=2600, seed=3, pre=.006); drums = cfx(drums, lambda y: shelf(y, 9000, -2.5))
    prog = [45, 45, 41, 43, 45, 45, 38, 40]                                     # Am9 Am9 Fmaj9 G6/9 | Am9 Am9 Dm9 E7#9, two bars each
    V = {45: (60, 64, 67, 71), 41: (57, 60, 64, 67), 43: (59, 62, 64, 69), 38: (57, 60, 64, 65), 40: (56, 62, 67, 71)}
    bn = []
    for i, rt in enumerate(prog):
        b = i * 2; bn += line(s, b, [(0, 5, 0, .9, 0), (6, 1, 0, .55, 0), (7, 3, 0, .8, 0), (10, 3, 4, .8, 0), (14, 2, 6, .7, 1)], rt - (12 if rt >= 45 else 0), 'Am', 0); bn += line(s, b + 1, [(0, 3, 7, .8, 0), (3, 3, 0, .8, 1), (7, 2, 0, .65, 0), (10, 2, 2, .8, 0), (12, 2, 3, .75, 1), (14, 2, 4, .75, 1)], rt - (12 if rt >= 45 else 0), 'Am', 0)
    b1 = reese(s, bn, s.L, 760, 1.1, .85, 1.9, .4, .3, .035, .42); bass = np.stack([b1, b1], 1); duck = s.duck(.45, .02, .13); bass = bass * duck
    e = s.buf(); stb = s.buf(); pads = s.buf()
    for i, rt in enumerate(prog):
        b = i * 2; ch = V[rt]
        for bb, a, l, v in ((0, 0, 5, .8), (0, 7, 3, .55), (0, 14, 6, .7), (1, 6, 2, .5), (1, 10, 5, .65)):
            for j, m in enumerate(ch): cput(e, rhodes(m, s.sec(l), v * s.r.uniform(.85, 1)), s.at(b + bb, a) + n(.006 * j), .30, -.35 + .23 * j)
        cput(pads, padn([m for m in ch] + [ch[0] - 12], s.sec(32), 1050, .8, .9), s.at(b), .42)
        for bb, a, v in ((0, 4, .8), (1, 3, .6)): cput(stb, supersaw(ch, s.sec(1.2), 4200 * v, 700, .05, .003, .12, 2.6), s.at(b + bb, a), .42 * v, .1)
    t = np.arange(s.L) / s.L; tr = .22 * np.sin(TAU * np.round(s.L / SR * 4.4) * t); e = e * np.stack([1 + tr, 1 - tr], 1); stb = cdelay(stb, s.beat * .75, .62, .75, (450, 3200)); e = cdelay(e, s.beat * 1.5, .35, .15, (400, 2500))
    chords = cverb((e + stb * .8 + pads * .75) * (1 - (1 - duck) * .6), .16, **FX); chords = cfx(chords, lambda y: hp(y, 130, 2)) ; cr = crackle(s.L, r)
    M = [(0, [(4, 4, 76, .8, 0), (8, 3, 74, .75, 1), (11, 5, 72, .8, 1)]), (1, [(0, 6, 71, .8, 1), (6, 2, 69, .7, 0), (8, 8, 67, .8, 1)]), (2, [(4, 4, 69, .8, 0), (8, 8, 76, .85, 1)]), (3, [(0, 10, 74, .8, 1), (12, 2, 72, .65, 0), (14, 2, 74, .7, 0)]),
         (4, [(0, 6, 76, .85, 0), (6, 4, 72, .75, 1), (10, 6, 69, .8, 1)]), (5, [(0, 8, 67, .8, 1), (10, 2, 69, .7, 0), (12, 4, 72, .8, 0)]), (6, [(0, 6, 74, .85, 0), (6, 4, 71, .75, 1), (10, 6, 69, .8, 1)]), (7, [(0, 12, 71, .8, 1)]),
         (8, [(4, 4, 76, .8, 0), (8, 3, 79, .85, 1), (11, 5, 81, .9, 1)]), (9, [(0, 6, 79, .85, 1), (6, 2, 76, .7, 0), (8, 8, 74, .8, 1)]), (10, [(4, 4, 72, .8, 0), (8, 8, 76, .85, 1)]), (11, [(0, 6, 79, .8, 1), (8, 6, 74, .75, 1)]),
         (12, [(0, 6, 77, .85, 0), (6, 4, 76, .75, 1), (10, 6, 72, .8, 1)]), (13, [(0, 8, 69, .8, 1), (10, 2, 72, .7, 0), (12, 4, 74, .8, 0)]), (14, [(0, 6, 76, .85, 0), (6, 4, 74, .75, 1), (10, 6, 71, .8, 1)]), (15, [(0, 12, 68, .8, 1)])]
    LL = 2 * s.L; nt = [x for b, q in M for x in mel(s, b, q)]; ld = leadline(s, nt, LL, 2600, .18, .07, .22, .8, 1.1, .8, 1.003); lead = np.stack([ld, ld], 1) / rms(ld[:s.L]) * .10
    # second half: plucked figure passing between the speakers, wood-block echo, distant siren
    pl = s.buf(2)
    for i in range(8):
        rt = prog[i]; ch = V[rt]; o = [ch[0], ch[2], ch[3], ch[1] + 12, ch[2], ch[3] + 12]
        for q in range(32):
            if (q * 3) % 8 in (0, 3, 6): cput(pl, pluck(o[(q * 3) // 8 % 6] + 12, .3, 1800 + 1300 * np.sin((i + q / 32) / 8 * np.pi), .10, .25, False, .8), s.at(16 + i * 2 + q // 16, q % 16), .5, .5 * (-1) ** (q // 3))
    for b in (19, 27): ln = n(s.sec(12)); cput(pl, fade(osc(520 * 2 ** (.35 * np.sin(TAU * 3.1 * np.arange(ln) / SR))) * seg(ln, [(0, 0), (.1, 1), (s.sec(9), .6), (s.sec(12), 0)]), .01, .05), s.at(b, 4), .10, .4)
    lead = cverb(cdelay(lead + pl * .55, s.beat * .75, .5, .42, (400, 2800)), .22, **FX); lead = cfx(lead, lambda y: hp(y, 200, 2))
    return s, dict(drums=drums, bass=bass, chords=chords, lead=lead), dict(drums=-17.0, bass=-19.0, chords=-19.0, lead=-21.0), cr

# ================================================================== ROAM BY DAY: the same drums and bass as "Sodium Drive", windows down: guitar chops, brass, tambourine, a glass-bright electric piano
def day():
    s = Song(9216, swing=.17, seed=21); K = kit(2, 1.0); r = rng(72); prog = [45, 45, 41, 43, 45, 45, 38, 40]
    V = {45: (64, 67, 72, 76), 41: (64, 69, 72, 76), 43: (62, 67, 71, 76), 38: (65, 69, 72, 76), 40: (62, 68, 71, 76)}                                  # high and open: the same roots sound like C major up here
    e = s.buf(); gtr = s.buf(); br = s.buf(); pc = s.buf(); bell = s.buf()
    def clean(ms, dur, seed): return st(guitar(ms, dur, True, seed, gain=1.1), lambda y: hp(peak(y, 3000, 5, .8), 260, 1))
    for i, rt in enumerate(prog):
        b = i * 2; ch = V[rt]
        for bb, a, l, v in ((0, 0, 3, .95), (0, 6, 1.5, .7), (0, 10, 4, .85), (1, 0, 1.5, .8), (1, 3, 1.5, .65), (1, 7, 2, .85), (1, 12, 3, .75)):
            for j, m in enumerate(ch): cput(e, rhodes(m, s.sec(l), min(1, v * 1.1)), s.at(b + bb, a) + n(.004 * j), .30, -.3 + .2 * j)
        for bb in (0, 1):                                                            # sixteenth-note guitar, accents off the beat
            for a, v in ((2, .9), (3, .45), (5, .5), (6, .95), (8, .4), (10, .9), (11, .5), (13, .55), (14, 1.0)): cput(gtr, clean(ch[1:], s.sec(.8 if v < .8 else 1.3), i * 40 + bb * 16 + a), s.at(b + bb, a), .42 * v, .45)
        horns = ((0, 0, 1.2, 1.0), (0, 3, 1.0, .8), (0, 6, 3.4, .95)) if i % 2 == 0 else ((0, 4, 1.0, .8), (0, 7, 1.0, .85), (0, 10, 2.0, .9), (1, 10, 1.0, .8), (1, 12, 1.0, .85), (1, 14, 1.6, 1.0))
        for bb, a, l, v in horns: cput(br, supersaw([m for m in ch[1:]] + [ch[3] - 12], s.sec(l), 5200 * v, 1500, .10, .012, .5, .8, .05, (-7, 0, 6)), s.at(b + bb, a), .50 * v, -.15)
        for q in range(16):
            if q in (0, 3, 6, 9, 11, 14): m = ch[(q * 5 + i) % 4] + 12; ln = n(.5); t = np.arange(ln) / SR; cput(bell, np.sin(TAU * hz(m) * t + 1.4 * np.exp(-t / .06) * np.sin(TAU * hz(m) * 3 * t)) * ad(ln, .001, .16) * rel(ln, .03), s.at(b + 1, q), .16, .6 * (-1) ** q)
    cl = lambda: sum(np.r_[np.zeros(n(d)), bp(noise(n(.12), r), 900, 4200, 1) * exp_env(n(.12), .022 if d == .022 else .006), np.zeros(n(.03 - d))] for d in (0, .011, .022))
    for b in range(16):
        for a, v in ((4, .9), (12, 1.0)): cput(pc, norm(cl(), .9), s.at(b, a), .30 * v, .15)
        for a in range(0, 16): v = (.35, .2, .8, .25)[a % 4]; ln = n(.07); cput(pc, sum(reson(noise(ln, r), f, 18) for f in (5200, 7100, 9400)) * exp_env(ln, .016) * 1.6, s.at(b, a), .30 * v, -.4)
    br = cdelay(br, s.beat * .75, .25, .16, (500, 5000)); bell = cdelay(bell, s.beat * .75, .5, .5, (600, 6000)); s.kicks = [s.at(b, a) for b in range(16) for a in (0, 9)]; duck = s.duck(.28, .02, .12)
    chords = cverb((e + gtr * .85 + br * .72 + bell * .8 + pc * .8) * duck, .12, sec=1.1, bright=9000, dark=3500); return s, dict(chords=cfx(chords, lambda y: hp(y, 150, 2))), dict(chords=-18.0)

# ================================================================== ARENA: "Overkill Radio", D minor, 132, big beat with a loud guitar
def arena():
    s = Song(8727, swing=.10, seed=31); K = kit(5, .92); d = s.buf(); r = rng(32)
    A = dict(K=('9--6--8---9-----', 1.0, 0), S=('----9-------9---', .9, 0), g=('--3----4-4----4-', .45, .1), H=('8-6-8-6-8-6-8-6-', .32, .25)); B = dict(K=('9--6--8---9--7--', 1.0, 0), S=('----9-------9--5', .9, 0), g=('--3----4-4----4-', .45, .1), H=('8-6-8-6-8-6-8---', .32, .25), o=('--------------7-', .26, .25))
    for b in range(16): s.seq(d, K, [b], (A, B)[b % 2])
    s.seq(d, K, range(16), dict(b=('----5--5----5---', .10, -.5), z=('6464646464646464', .14, -.4))); s.seq(d, K, [0, 8], dict(X=('9---------------', .45, -.2)))
    s.seq(d, K, [7], dict(T=('--------8-8-----', .6, -.4), t=('------------8--8', .7, .3), S=('-------------777', .5, 0))); s.seq(d, K, [15], dict(S=('7-7-7-7-77777899', .55, 0), t=('8---8---8-8-8888', .5, .2)))
    drums = cverb(dirty(d * .95, 2.6, 11, 26000, .8), .10, sec=.7, bright=5500, dark=2800, seed=3, pre=.004)
    riff = [(0, 1.6, 0, 0), (2, .8, 0, 1), (4, 1.6, 3, 0), (6, .8, 0, 1), (7, .8, 0, 1), (9, 1.4, 0, 0), (10, 1.6, 5, 0), (12, .9, 6, 0), (13, .9, 5, 0), (14, 1.8, 3, 0)]; riff2 = [(0, 1.6, 0, 0), (2, .8, 0, 1), (4, 1.6, 3, 0), (6, .8, 0, 1), (7, .8, 0, 1), (9, 1.4, 0, 0), (10, 1.6, 10, 0), (12, 3.8, 7, 0)]
    prog = [38] * 8 + [34, 34, 36, 36] + [38, 38, 33, 32]; gt = s.buf(); bn = s.buf()
    for b, rt in enumerate(prog):
        rf = riff2 if b % 2 else riff
        if rt in (34, 36, 33, 32): rf = [(0, 3, 0, 0), (3, .8, 0, 1), (4, .8, 0, 1), (6, 3, 0, 0), (10, .8, 0, 1), (11, .8, 0, 1), (12, 3.6, 0 if rt != 32 else 0, 0)]
        for a, l, o, mu in rf:
            m = rt + o; cput(gt, guitar((m, m + 7, m + 12) if not mu else (m, m + 7), s.sec(l), bool(mu), b * 16 + int(a)), s.at(b, a), .55 if mu else .62); f = hp(sat(fmbass(m, s.sec(l), .75 if mu else 1.0, 4.2, 1.0 if not mu else 2.0) * 2.2, 2.5), 60) * .8; cput(bn, f + .7 * osc(np.full(len(f), hz(m))) * rel(len(f), .02), s.at(b, a), .6)
    duck = s.duck(.5, .02, .10); bass = bn + bass_mono(cfx(bn, lambda y: sat(y * 1.5, 2) * .3)); bass = bass * duck; org = s.buf()
    Vv = {38: (62, 65, 69, 72), 34: (62, 65, 69, 70), 36: (60, 64, 67, 72), 33: (61, 64, 67, 69), 32: (60, 63, 66, 68)}
    for b, rt in enumerate(prog):
        for a, v in (((6, .8), (14, .7)) if b % 2 == 0 else ((3, .7), (6, .9), (11, .7))): cput(org, orch([m - 12 for m in Vv[rt][:3]] + list(Vv[rt]), .34, v), s.at(b, a), .5)
    org = cverb(cdelay(org, s.beat * .75, .35, .2, (400, 3000)), .14, **FX); chords = (gt * .75 + org * .62) * (1 - (1 - duck) * .7); chords = cfx(chords, lambda y: hp(y, 110, 2))
    LL = 2 * s.L; lead = s.buf(2); nt = []
    H = [[(0, 2, 74, .95, 0), (2, 1, 72, .7, 0), (3, 3, 74, .9, 0), (6, 2, 77, .9, 1), (8, 6, 74, .9, 1)], [(4, 2, 72, .8, 0), (6, 2, 74, .85, 0), (8, 2, 69, .85, 0), (10, 6, 72, .9, 1)], [(0, 2, 74, .95, 0), (2, 1, 72, .7, 0), (3, 3, 74, .9, 0), (6, 2, 77, .9, 1), (8, 4, 79, .95, 1), (12, 1, 80, .9, 1), (13, 3, 79, .9, 1)], [(0, 4, 77, .9, 1), (4, 4, 74, .85, 1), (8, 8, 72, .9, 1)]]
    for b in range(8): nt += mel(s, b, H[b % 4])
    for b, q in ((8, [(0, 6, 77, .95, 0), (6, 6, 74, .85, 1), (12, 4, 70, .85, 1)]), (9, [(0, 8, 74, .9, 1), (8, 8, 77, .9, 1)]), (10, [(0, 6, 79, .95, 0), (6, 6, 76, .85, 1), (12, 4, 72, .85, 1)]), (11, [(0, 16, 79, .95, 1)]), (12, H[0]), (13, H[1]), (14, [(0, 6, 81, .95, 0), (6, 10, 76, .9, 1)]), (15, [(0, 8, 80, .95, 1), (8, 8, 75, .9, 1)])): nt += mel(s, b, q)
    ld = leadline(s, nt, LL, 3000, .35, .06, .3, .2, 2.6); lead += np.stack([ld, ld], 1) / rms(ld[:s.L]) * .11
    for b in range(16, 32, 2):                                              # second half: record scratching, shouts and an air-raid wobble
        cput(lead, scratch(s.sec(3), [(0, 0), (.3, .7), (.45, .2), (.7, .9), (1, .3)], b), s.at(b, 0), .55, -.25); cput(lead, scratch(s.sec(2), [(0, .2), (.5, .95), (1, .1)], b + 1), s.at(b, 6), .5, .25); cput(lead, voice(50, .20, 'e', 1, b, 5), s.at(b, 12), .55); cput(lead, voice(53, .22, 'a', 1, b, 4), s.at(b, 14), .55)
        cput(lead, scratch(s.sec(6), [(0, 0), (.15, .5), (.28, .1), (.42, .55), (.55, .1), (.7, .8), (.8, .4), (1, 1)], b + 2), s.at(b + 1, 4), .5, .1); cput(lead, voice((50, 57)[b // 2 % 2], .24, 'o', 1, b, 3), s.at(b + 1, 12), .55)
    for b in (18, 22, 26, 30): ln = n(s.sec(20)); t = np.arange(ln) / SR; w = pulse(hz(74) * 2 ** (np.sin(TAU * 1 / (s.beat * 1) * t) * 7 / 12)) * seg(ln, [(0, 0), (.05, 1), (s.sec(16), .7), (s.sec(20), 0)]); cput(lead, lp(w, 2200), s.at(b, 0), .16, .35)
    cput(lead, riser(s.sec(32), r), s.at(30), .45); lead = cverb(cdelay(lead, s.beat * .75, .42, .28, (450, 3200)), .12, **FX) * (1 - (1 - np.tile(duck, (2, 1))) * .4); lead = cfx(lead, lambda y: hp(y, 220, 2))
    return s, dict(drums=drums, bass=bass, chords=chords, lead=lead), dict(drums=-14.5, bass=-19.0, chords=-18.5, lead=-20.5)

# ================================================================== MENU: "Wet Concrete", D minor, 140 felt as 70: dub hip-hop
def menu():
    s = Song(8229, swing=0.0, seed=41); K = kit(7, .88); d = s.buf(); r = rng(42); sw = .30                                       # swing sits on the eighths here
    def hits(b, st_, dr, v, g, pan=0):
        off = sw if (st_ // 2) % 2 else 0; x = K[dr] if v > .55 else lp(K[dr], 3500, 1); cput(d, x, s.at(b, st_) + int(off * s.step) + n(s.r.normal(0, .004)), g * v, pan)
        if dr in 'kK' and v > .5: s.kicks.append(s.at(b, st_) + int(off * s.step))
    for b in range(0, 16, 2):                                                # two written bars = one slow bar
        for st_, v in ((0, 1), (6, .55), (14 if b % 4 == 0 else 12, .5)): hits(b, st_, 'K', v, 1.0)
        for st_, v in ((4, .9), (6, .7)) if b % 4 else ((4, .85),): hits(b + 1, st_, 'K', v, 1.0)
        hits(b, 8, 'S', 1, .72); hits(b + 1, 8, 'S', 1, .72)
        for st_, v in ((14, .35),): hits(b, st_, 'g', v, .6, .1)
        for st_, v in ((2, .3), (11, .35), (14, .4)): hits(b + 1, st_, 'g', v, .6, .1)
        for bb in (0, 1):
            for st_ in range(0, 16, 2): hits(b + bb, st_, 'h', (.75, .4, .6, .45)[st_ // 2 % 4], .22, .25)
        hits(b + 1, 14, 'o', .6, .16, .25); hits(b, 4, 'r', .7, .22, -.4); hits(b + 1, 2, 'r', .5, .2, -.4)
    for st_, dr, v in ((10, 'u', .6), (12, 'T', .7), (14, 't', .8)): hits(15, st_, dr, v, .45, (st_ - 12) * .2)
    drums = cverb(dirty(d * .8, 1.7, 12, 24000, .9), .10, sec=.8, bright=4200, dark=2000, seed=3, pre=.012); drums = cfx(drums, lambda y: shelf(y, 7000, -3.5))
    prog = [38, 34, 31, 33]; Vv = {38: (60, 64, 65, 69), 34: (57, 60, 62, 65), 31: (58, 62, 65, 69), 33: (58, 61, 64, 67)}; bn = []       # Dm9 Bbmaj9 Gm9 A7b9, four written bars each
    for i, rt in enumerate(prog):
        b = i * 4; bn += line(s, b, [(0, 12, 0, .95, 0), (14, 6, 0, .7, 0)], rt, 'Dm'); bn += line(s, b + 1, [(4, 4, 4, .8, 1), (8, 7, 7, .8, 1)], rt, 'Dm'); bn += line(s, b + 2, [(0, 10, 0, .95, 0), (12, 3, 2, .7, 0)], rt, 'Dm'); bn += line(s, b + 3, [(0, 4, 3, .75, 1), (4, 6, 4, .8, 1), (12, 4, -1, .8, 1)], rt, 'Dm')
    b1 = reese(s, bn, s.L, 520, 1.0, .95, 1.9, .5, .22, .06, .42); bass = np.stack([b1, b1], 1); duck = s.duck(.35, .02, .16); bass = bass * duck
    e = s.buf(); stb = s.buf(); pads = s.buf()
    for i, rt in enumerate(prog):
        b = i * 4; ch = Vv[rt]
        for bb, a, l, v in ((0, 0, 14, .75), (1, 6, 8, .5), (2, 0, 7, .7), (2, 14, 10, .6)):
            for j, m in enumerate(ch): cput(e, rhodes(m, s.sec(l), v * s.r.uniform(.85, 1)), s.at(b + bb, a) + n(.014 * j), .34, -.4 + .26 * j)
        cput(pads, padn(ch, s.sec(64), 820, 1.6, 1.6), s.at(b), .5)
        for bb, a, v in ((1, 4, .8), (3, 4, .7)): cput(stb, supersaw(ch, s.sec(1.4), 3400 * v, 600, .06, .003, .12, 3.0), s.at(b + bb, a), .5 * v, .1)
    stb = cdelay(stb, s.beat * 1.5, .66, .85, (420, 2600)); chords = cverb((e + stb * .85 + pads * .9) * (1 - (1 - duck) * .5), .24, sec=2.4, bright=5000, dark=1600); chords = cfx(chords, lambda y: hp(y, 120, 2)); cr = crackle(s.L, r, 14, 1.2)
    M = [(0, [(8, 6, 69, .8, 0), (14, 2, 72, .7, 0)]), (1, [(0, 10, 74, .85, 1), (12, 4, 72, .7, 1)]), (2, [(0, 12, 69, .8, 1)]), (3, [(8, 4, 65, .7, 0), (12, 4, 67, .75, 1)]), (4, [(0, 14, 69, .8, 1)]), (5, [(4, 4, 65, .7, 0), (8, 8, 62, .8, 1)]), (7, [(4, 4, 65, .7, 0), (8, 4, 67, .75, 1), (12, 4, 69, .8, 1)]),
         (8, [(0, 12, 70, .85, 1)]), (9, [(0, 6, 69, .75, 0), (6, 10, 67, .8, 1)]), (10, [(8, 8, 74, .85, 0)]), (11, [(0, 12, 72, .8, 1)]), (12, [(0, 6, 70, .8, 0), (6, 10, 69, .85, 1)]), (13, [(4, 4, 67, .7, 0), (8, 8, 64, .8, 1)]), (14, [(0, 16, 61, .8, 1)])]
    nt = [x for b, q in M for x in mel(s, b, q)]; ld = leadline(s, nt, s.L, 2300, .12, .09, .28, .9, 1.0, 1.2, 1.002); br = np.tile(noise(s.L, r), 1); ld = ld / rms(ld) * .10; lead = np.stack([ld, ld], 1)
    fl = s.buf()
    for b in range(0, 16, 2):
        ch = Vv[prog[b // 4]]
        for q, a in enumerate((2, 5, 8, 11, 14)): cput(fl, pluck(ch[(q * 3 + b) % 4] + 12, .35, 1500, .11, .2, True, .6), s.at(b + 1, a), .32, .6 * (-1) ** q)
    lead = cverb(cdelay(lead + fl * .7, s.beat * 1.5, .5, .5, (400, 2200)), .30, sec=2.4, bright=5000, dark=1600); lead = cfx(lead, lambda y: hp(y, 200, 2))
    return s, dict(drums=drums, bass=bass, chords=chords, lead=lead), dict(drums=-18.5, bass=-19.5, chords=-19.0, lead=-21.5), cr

def render(name):
    o = dict(race=race, roam=roam, arena=arena, menu=menu, day=day)[name](); s, stems, lv = o[:3]; out = {}
    for k, x in stems.items():
        if name in ('menu', 'roam') and k in ('chords', 'lead'): x = cfx(x, lambda y: shelf(peak(y, 1900, 3.0, .7), 1300, 3.5))      # these two are dark by nature; small speakers need the upper middle
        x = fit(x, lv[k])
        if k == 'chords' and len(o) > 3: x = x + o[3] * db(lv[k]) * 1.1                                                  # needle noise rides on the chords
        x = bass_mono(x) if k != 'bass' else np.stack([x.mean(1)] * 2, 1); out[k] = np.concatenate([x, x, x]); out[k] = limit(out[k], .93, .06)[len(x):2 * len(x)]
    return s, out
if __name__ == '__main__':
    import sys, time, os, pathlib
    W = pathlib.Path(os.environ.get('WL_AUDIO_WORK', '/tmp/wreckline-audio-work')) / 'music'
    for nm in (sys.argv[1:] or ['menu', 'roam', 'race', 'arena', 'day']):
        t0 = time.time(); s, st_ = render(nm); print(nm, round(s.bpm, 3), 'bpm', s.L / SR, 's', round(time.time() - t0, 1), 's to render')
        for k, x in st_.items(): save(W / f'{nm}_{k}.wav', x)
