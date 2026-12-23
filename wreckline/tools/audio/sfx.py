"""One-shot effects and noise loops: CC0 recordings (sources.py) layered with synthesis.
Every maker returns a mono array; `clips()` gives {name: array}. Same seeds, same sounds."""
import numpy as np
from functools import lru_cache
from dsp import *
from sources import path

@lru_cache(None)
def _raw(rel):
    x = load(path(rel)); e = np.abs(x); i = int(np.argmax(e > e.max() * .04)); x = x[max(0, i - 60):]
    return x - x.mean()
def S(rel, r=1.0, dur=None, lo=None, hi=None, at=0.0):
    """recording, normalised to its loudest 40 ms, optionally pitched, cut and filtered"""
    x = _raw(rel)[n(at):]; x = pitch(x, r) if r != 1 else x.copy()
    if dur: x = fade(x[:n(dur)], .0005, min(dur * .5, .25))
    if lo: x = hp(x, lo)
    if hi: x = lp(x, hi)
    return level(x)
def level(x, target=-11.0, ceil=.92):
    w = n(.04); e = np.sqrt(np.convolve(x ** 2, np.ones(w) / w, 'same').max() + 1e-12); return x * db(target) / e
def finish(x, a=.0008, b=.06, target=-9.5, drive=1.0, low=35):
    """last stage of every clip: tidy lows, glue, loudness, peak"""
    x = hp(x, low, 2); x = sat(level(x, -10) * drive, 1.0) if drive else x
    return fade(limit(level(x, target), .90), a, b)
def modal(freqs, decs, gains, exc):
    ln = len(exc); t = np.arange(ln) / SR; out = np.zeros(ln)
    ir_ = np.zeros(ln)
    for f, d, g in zip(freqs, decs, gains):
        if f < SR * .45: ir_ += g * np.exp(-t / d) * np.sin(TAU * f * t)
    from scipy.signal import fftconvolve
    return fftconvolve(exc, ir_)[:ln]
def crumple(dur, r, dens=160, bright=1.0, tau=.18, q=1.0):
    """sheet metal folding: a dying shower of clicks through the ringing modes of random panels"""
    ln = n(dur); t = 0.0; exc = np.zeros(ln)
    while t < dur * .95:
        d = dens * np.exp(-t / tau) + 6; t += r.exponential(1 / d); i = n(t)
        if i < ln - 40: exc[i:i + 24] += r.pareto(2.2) * .35 * np.exp(-t / (tau * 1.6)) * r.choice([-1, 1]) * np.hanning(24) * r.uniform(.4, 1)
    out = np.zeros(ln)
    for p in range(4):
        k = 30; f = np.sort(np.exp(r.uniform(np.log(190), np.log(5600 * bright), k))) * r.uniform(.8, 1.25); m = exc * (r.random(ln) < .8)
        out += modal(f, q * .07 * (300 / f) ** .45 * r.uniform(.5, 1.3, k), (500 / (f + 300)) ** .55 * r.uniform(.3, 1, k), m)
    out += hp(exc, 1800) * 2
    return fade(level(sat(level(out, -8), 1.8)), .0005, dur * .35)
def thump(f0=150, f1=48, dur=.28, tau=.09, click=.25, r=None):
    ln = n(dur); f = f1 + (f0 - f1) * exp_env(ln, tau * .35); x = osc(f) * ad(ln, .001, tau)
    if click: x[:n(.006)] += noise(n(.006), r or rng(1)) * exp_env(n(.006), .0015) * click
    return level(sat(x, 1.8))
def shards(dur, r, cnt=40, lo=2200, hi=9500, spread=.35, dec=.05, first=0.0):
    """individual bits of glass, each a few high inharmonic partials"""
    ln = n(dur); out = np.zeros(ln)
    for _ in range(cnt):
        at = first + min(dur * .9, r.exponential(spread)); f = np.exp(r.uniform(np.log(lo), np.log(hi))); m = n(dec * 6); t = np.arange(m) / SR
        s = sum(np.sin(TAU * f * k * t + r.uniform(0, 6)) * np.exp(-t / (dec * r.uniform(.4, 1.4) / k ** .7)) / k for k in (1, 1.47, 2.09, 2.83) if f * k < 17000)
        add(out, s, n(at), r.uniform(.15, 1) ** 1.5 * np.exp(-at / (spread * 2.2)))
    return level(out, -14)
def overtones(x, lo=170, hi=760):
    """what a small speaker needs to make you believe in a low note: its harmonics, without the note itself"""
    y = np.tanh(x / (np.abs(x).max() + 1e-9) * 3.2 + .45); return level(bp(y - y.mean(), lo, hi, 2))
def rumble(dur, r, lo=30, hi=160, tau=.5, a=.004):
    ln = n(dur); return level(bp(noise(ln, r), lo, hi, 2) * ad(ln, a, tau))
def blast(dur, r, tau=.25, f0=5200, f1=180, a=.002, q=.6):
    ln = n(dur); x = noise(ln, r); f = f1 + (f0 - f1) * exp_env(ln, tau * .6); return level(svf(x, f, q) * ad(ln, a, tau))
def room(x, wet=.18, sec=.7, bright=4500, seed=5): return verbm(x, wet, sec=sec, bright=bright, seed=seed)

M = 'metalwood100/'; F = 'sfx100/'; G = 'sfx100v2/sfx100v2_'; H = 'breaking75/bfh1_'; I = 'castiron/cast iron clangs - Marker #'; D = 'metal27/'
O = {}; LOOP = {}
def out(name, x): O[name] = x
def var(name, fs):
    for i, x in enumerate(fs): out(f'{name}_{i + 1}', x)

# ------------------------------------------------------------------ crashes
def crashes():
    sm = [(M + 'metal_sheet_03.ogg', D + 'dull_metal_collision_05_44k_32bit_stereo.wav', 1.0), (M + 'metal_sheet_01.ogg', D + 'dull_metal_collision_04_44k_32bit_stereo.wav', .92), (F + 'slam_05.ogg', M + 'metal_hit_01.ogg', .9), (F + 'slam_07.ogg', D + 'dull_metal_collision_01_44k_32bit_stereo.wav', 1.05), (G + 'metal_05.ogg', D + 'dull_metal_collision_06_44k_32bit_stereo.wav', .85)]
    v = []
    for i, (a, b, p) in enumerate(sm):
        r = rng(100 + i); L = n(.62)
        v.append(finish(mix(L, (S(a, p), 0, .8), (S(b, p * .95), .004, .7), (thump(190, 70, .2, .05, .3, r), 0, .55), (crumple(.4, r, 90, 1, .07), .005, .45), (S(M + 'keys_02.ogg', .8), .06, .10)), b=.12, drive=1.15))
    var('crash_small', v)
    md = [(M + 'metal_slam_01.ogg', 'crunch5/impactcrunch01.mp3.flac', M + 'metal_sheet_06.ogg', 1.0), (F + 'slam_01.ogg', 'crunch5/impactcrunch03.mp3.flac', F + 'metal_06.ogg', .92), (F + 'slam_06.ogg', 'crunch5/impactcrunch04.mp3.flac', D + 'dull_metal_collision_11_44k_32bit_stereo.wav', 1.06), ('crash/qubodup-crash.ogg', 'crunch5/impactcrunch02.mp3.flac', M + 'metal_sheet_03.ogg', .85), (F + 'slam_04.ogg', 'crunch5/impactcrunch05.mp3.flac', G + 'metal_hit_01.ogg', .95)]
    v = []
    for i, (a, b, c, p) in enumerate(md):
        r = rng(200 + i); L = n(1.05)
        x = mix(L, (S(a, p), 0, .85), (S(b, p), .012, .7), (S(c, p * .9), .03, .5), (thump(150, 46, .32, .10, .4, r), 0, .75), (crumple(.8, r, 170, 1, .15), .004, .75), (blast(.3, r, .06, 6000, 400), 0, .3), (shards(.8, r, 22, 2500, 9000, .16), .05, .28))
        v.append(finish(room(x, .10, .5), b=.25, drive=1.35))
    var('crash_med', [x[:n(1.15)] for x in v])
    bg = [(F + 'slam_02.ogg', 'mechexp/mechanical_explosion.wav', 'crunch5/impactcrunch04.mp3.flac', 1.0), (M + 'metal_slam_01.ogg', 'crash/qubodup-crash.ogg', 'crunch5/impactcrunch05.mp3.flac', .8), (F + 'metal_08.ogg', 'mechexp/mechanical_explosion.wav', 'crunch5/impactcrunch01.mp3.flac', .84), (F + 'metal_09.ogg', 'crash/qubodup-crash.ogg', 'crunch5/impactcrunch03.mp3.flac', .7)]
    v = []
    for i, (a, b, c, p) in enumerate(bg):
        r = rng(300 + i); L = n(1.9)
        x = mix(L, (S(a, p), 0, .9), (S(b, p), .006, .8), (S(c, p * .9), .035, .7), (S(M + 'metal_sheet_06.ogg', .62), .02, .5), (S(F + 'slam_03.ogg', .7), .16 + .03 * i, .5),
                (thump(135, 38, .6, .17, .5, r), 0, 1.0), (thump(100, 42, .4, .1, 0, r), .17 + .03 * i, .55), (crumple(1.5, r, 230, 1, .30, 1.3), 0, .95), (blast(.6, r, .12, 7000, 250), 0, .45),
                (shards(1.5, r, 46, 2200, 9500, .32), .06, .36), (S(M + 'metal_falling_01.ogg', .8 + .08 * i), .55, .24), (S(H + 'metal_falling_01.ogg', .75), .8, .2))
        v.append(finish(room(x, .16, .9), b=.5, drive=1.7)[:n(2.0)])
    var('crash_big', [fade(x, .0008, .5) for x in v])
    v = []                                                       # loose bits landing after a wreck
    for i, (a, b) in enumerate([(M + 'metal_falling_01.ogg', H + 'metal_falling_02.ogg'), (H + 'metal_falling_01.ogg', M + 'metal_falling_02.ogg'), ('workshop68/workshop - loud clatter.wav', H + 'metal_falling_05.ogg')]):
        v.append(finish(mix(n(1.3), (S(a, .85), 0, .8), (S(b, .8), .3, .45), (S(M + 'metal_sheet_05.ogg', .8), .02, .3)), b=.3, target=-13, low=120))
    var('debris', v)
    # Layers the game puts together itself, by how hard the hit was (src/audio/hits.ts). Phone speakers give back nothing under 200 Hz, so every low sound carries its own overtones.
    v = []
    for i, (a, f0, f1) in enumerate([(F + 'slam_02.ogg', 165, 47), (F + 'slam_06.ogg', 150, 52), (F + 'slam_03.ogg', 185, 43)]):
        r = rng(330 + i); L = n(.46); t_ = thump(f0, f1, .45, .12, .5, r); v.append(finish(mix(L, (t_, 0, .85), (overtones(t_, 200, 950), 0, 1.5), (S(a, .62, .4, hi=1800), 0, .9), (blast(.3, r, .05, 2400, 160), 0, .45)), b=.2, drive=1.7, low=38))
    var('thud', v)
    v = []
    for i, (a, b, p) in enumerate([('crunch5/impactcrunch03.mp3.flac', M + 'metal_sheet_06.ogg', .9), ('crunch5/impactcrunch01.mp3.flac', D + 'dull_metal_collision_11_44k_32bit_stereo.wav', .78), ('crunch5/impactcrunch05.mp3.flac', M + 'metal_sheet_01.ogg', .86), ('crunch5/impactcrunch02.mp3.flac', G + 'metal_05.ogg', .72)]):
        r = rng(340 + i); L = n(.72); v.append(finish(mix(L, (crumple(.7, r, 260, 1.1, .13, .8), 0, 1.0), (S(a, p, .6, lo=300), .006, .6), (S(b, p, .6, lo=250), .02, .55), (blast(.2, r, .04, 9000, 900), 0, .3)), b=.3, drive=1.5, low=170))
    var('crunch', v)
    # THE hit: the one that ends the run-up in Crash Mode. A crack, the floor dropping out, glass, a second slam, and a long street-wide tail
    r = rng(350); L = n(3.0); t = np.arange(L) / SR; crack = np.r_[noise(n(.012), r) * exp_env(n(.012), .003), np.zeros(L - n(.012))]; drop = sat(osc(expseg(L, [(0, 190), (.05, 88), (.5, 44), (1.4, 29)])) * ad(L, .001, .42), 2.4)
    x = mix(L, (level(crack), 0, .9), (level(drop), 0, 1.15), (level(overtones(drop)), 0, .8), (S(F + 'slam_02.ogg', .7), 0, .9), (S('mechexp/mechanical_explosion.wav', .85), .004, .8), (S('crash/qubodup-crash.ogg', .72), .015, .8), (crumple(2.2, r, 330, 1.1, .34, 1.3), 0, 1.0), (S('glassbreak/glass_breaking.wav', .8), .02, .55), (shards(2.6, r, 90, 1900, 9500, .5), .05, .4),
            (S(M + 'metal_slam_01.ogg', .62), .21, .75), (thump(110, 38, .6, .2, .3, r), .21, .8), (S(F + 'metal_08.ogg', .6), .43, .45), (S(H + 'metal_falling_01.ogg', .8), 1.05, .28), (S(M + 'metal_falling_01.ogg', .72), 1.5, .24), (S(M + 'misc_15.ogg', .7), 2.0, .14))
    out('first_hit', fade(finish(room(x * seg(L, [(0, 1.5), (.1, 1.05), (.6, .8), (3.0, .5)]), .24, 1.9, 4200), b=1.4, drive=1.9, target=-8.5)[:n(3.3)], .0004, 1.3))

# ------------------------------------------------------------------ glass and props
def props():
    v = []
    for i, (a, b, p) in enumerate([(H + 'glass_breaking_01.ogg', H + 'glass_falling_02.ogg', .9), (H + 'glass_breaking_03.ogg', H + 'glass_falling_04.ogg', .85), (H + 'glass_breaking_04.ogg', H + 'glass_hit_01.ogg', .80), (F + 'glass_04.ogg', H + 'glass_falling_01.ogg', .9)]):
        r = rng(400 + i); v.append(finish(mix(n(.85), (S(a, p), 0, .9), (S(b, p), .10, .45), (S('glassbreak/glass_breaking.wav', 1.1 + .06 * i, .5), 0, .5), (shards(.8, r, 34, 2000, 9500, .14), .01, .55), (thump(420, 180, .06, .02, .6, r), 0, .25)), b=.25, low=150))
    var('glass', v)
    v = []
    for i in range(3):
        r = rng(440 + i); a = ['glassbreak/glass_breaking.wav', H + 'glass_breaking_04.ogg', F + 'glass_05.ogg'][i]
        x = mix(n(1.7), (S('glassbreak/glass_breaking.wav', .72 + .07 * i), 0, .9), (S(a, .75), .02, .6), (S(H + 'glass_falling_02.ogg', .7), .35, .4), (S(H + 'breaking_01.ogg', .8), .01, .5), (shards(1.6, r, 95, 1500, 8500, .38, .07), .01, .8), (thump(160, 60, .2, .06, .5, r), 0, .5), (blast(.25, r, .05, 9000, 1500), 0, .4))
        v.append(finish(room(x, .14, .8, 7000), b=.5, drive=1.2)[:n(1.75)])
    var('glass_big', [fade(x, .0008, .45) for x in v])
    v = []
    for i, (a, b, p) in enumerate([('wood35/crack01.mp3.flac', M + 'wood_breaking_01.ogg', 1.0), ('wood35/crack04.mp3.flac', M + 'wood_falling_05.ogg', .95), ('wood35/crack06.mp3.flac', H + 'wood_breaking_03.ogg', .9), ('wood35/crack03.mp3.flac', M + 'wood_slam_03.ogg', .92)]):
        r = rng(460 + i); v.append(finish(mix(n(.9), (S(a, p, .85) * exp_env(len(S(a, p, .85)), .32), 0, 1.0), (S(b, p), .008, .8), (S(M + 'wood_slam_01.ogg', .85), 0, .55), (S(H + 'wood_falling_01.ogg', .9 + .05 * i), .2, .3), (thump(210, 85, .15, .045, .2, r), 0, .45)), b=.25, drive=1.15, low=60))
    var('wood', v)
    v = []
    for i in range(3):
        r = rng(480 + i); ln = n(.5); f = r.uniform(230, 420, 7) * np.arange(1, 8) ** .8
        hit = modal(f, .017 * r.uniform(.6, 1.6, 7), r.uniform(.4, 1, 7), np.r_[noise(n(.004), r) * exp_env(n(.004), .001), np.zeros(ln - n(.004))]); v.append(finish(mix(ln, (level(hit), 0, .5), (S('workshop68/workshop - hammering on plastic.wav', 1.1 + .15 * i, .25), 0, .5), (S(F + ['other_04.ogg', 'other_05.ogg', 'other_03.ogg'][i], 1.0), .005, .8), (level(bp(noise(n(.12), r), 900, 5200, 1) * ad(n(.12), .0008, .018)), 0, .6), (level(hit), .11 + .03 * i, .35), (level(hit), .2 + .035 * i, .16)), b=.15, low=90))
    var('plastic', v)
    v = []                                                       # thin aluminium road sign: bright ring plus wobble
    for i, m in enumerate((13, 23, 26)):
        r = rng(500 + i); ln = n(1.0); f = np.array([310, 545, 812, 1240, 1735, 2390, 3320, 4410]) * r.uniform(.88, 1.15); e = np.r_[1, np.zeros(ln - 1)]
        ring = modal(f, np.array([.22, .3, .26, .2, .16, .12, .08, .05]) * 1.2, np.array([.5, 1, .8, .9, .6, .5, .4, .3]), e) * (1 + .35 * np.sin(TAU * (9 + 2 * i) * np.arange(ln) / SR) * exp_env(ln, .3)); v.append(finish(mix(ln, (level(ring), 0, .8), (S(I + f'{m}.wav', .8, .7), 0, .45), (S(M + 'metal_sheet_02.ogg', .95), 0, .7), (S(M + 'metal_hit_01.ogg'), 0, .4)), b=.35, low=120))
    var('sign_clang', v)
    v = []                                                       # hollow steel lamp post
    for i, m in enumerate((11, 21, 10)):
        r = rng(520 + i); ln = n(1.15); f0 = [118, 97, 134][i]; f = f0 * np.array([1, 2.76, 5.4, 8.93, 13.3, 18.6]); e = np.r_[1, np.zeros(ln - 1)]
        tube = modal(f, np.array([.28, .34, .26, .18, .1, .06]), np.array([1, 1, .75, .5, .35, .2]), e); v.append(finish(mix(ln, (level(tube), 0, .9), (S(I + f'{m}.wav', .55, .9), 0, .4), (S(F + 'slam_06.ogg', .9), 0, .75), (thump(170, 60, .2, .07, .4, r), 0, .6), (S(D + 'dull_metal_collision_08_44k_32bit_stereo.wav', .7), .02, .35)), b=.4, drive=1.2))
    var('pole', v)
    v = []
    for i, (a, b) in enumerate([(F + 'metal_07.ogg', M + 'metal_sheet_05.ogg'), (F + 'metal_05.ogg', M + 'metal_sheet_03.ogg'), (F + 'metal_04.ogg', H + 'metal_hit_02.ogg')]):
        v.append(finish(mix(n(.95), (S(a, .85 + .07 * i), 0, .9), (S(b, .85), 0, .6), (S(F + 'pot_02.ogg', .6), 0, .4), (S(a, 1.0), .24, .3), (S(M + 'misc_15.ogg', .8), .1, .3), (thump(180, 75, .15, .05), 0, .4)), b=.3, low=60))
    var('bin', v)
    v = []
    for i, (a, b) in enumerate([(H + 'rock_breaking_01.ogg', H + 'rock_falling_01.ogg'), (H + 'rock_breaking_02.ogg', H + 'rock_falling_03.ogg'), (H + 'rock_breaking_03.ogg', G + 'stones_01.ogg')]):
        r = rng(540 + i); v.append(finish(mix(n(1.05), (S(a, .75), 0, .9), (S(b, .7), .12, .5), (S('wood35/impactwood14.mp3.flac', .7, .5), 0, .5), (thump(130, 50, .3, .09, .4, r), 0, .8), (blast(.5, r, .1, 3500, 300), 0, .35), (S(G + 'stones_03.ogg', .8), .35, .25)), b=.35, drive=1.3))
    var('concrete', v)
    v = []
    for i, (a, b) in enumerate([(F + 'paper_02.ogg', F + 'hit_04.ogg'), (F + 'paper_01.ogg', F + 'hit_03.ogg')]):
        r = rng(560 + i); v.append(finish(mix(n(.5), (S(a, .8), 0, .9), (S(b, .7), 0, .6), (blast(.3, r, .07, 2600, 300), 0, .5), (S(F + 'paper_04.ogg', .8), .08, .35)), b=.15, low=80))
    var('cardboard', v)
    v = []
    for i in range(2):
        r = rng(570 + i); ln = n(.75); g = np.zeros(ln)
        for _ in range(130): k = n(r.uniform(.002, .012)); add(g, noise(k, r) * np.hanning(k), n(min(.7, r.exponential(.17))), r.uniform(.2, 1))
        v.append(finish(mix(ln, (level(bp(g, 1400, 9000, 1)), 0, .9), (S('wood35/crack02.mp3.flac', 1.2, .4), 0, .4), (thump(140, 60, .15, .05), 0, .35), (S(F + 'paper_03.ogg', .9), .1, .35)), b=.25, low=70, target=-12))
    var('foliage', v)
    r = rng(580); ln = n(2.0); jet = bp(noise(ln, r), 700, 7500, 1) * seg(ln, [(0, 0), (.03, 1), (.5, .8), (1.3, .4), (2, 0)]) * (1 + .35 * lp(noise(ln, r), 14) / .02 * .02); gush = bp(noise(ln, r), 120, 600, 1) * seg(ln, [(0, 0), (.02, 1), (.3, .5), (1.5, .15), (2, 0)])
    out('water_hydrant', finish(mix(ln, (level(jet), 0, .7), (level(gush), 0, .5), (S('water40/splash_01.ogg', .8), .05, .6), (S('water40/splash_07.ogg', .8), .5, .4), (S(I + '10.wav', .7, .6), 0, .55), (S(F + 'slam_06.ogg'), 0, .6)), b=.6, low=60))
    var('splash', [finish(mix(n(1.1), (S(f'water40/splash_0{a}.ogg', .85), 0, .9), (S(f'water40/splash_{b}.ogg', .7), .04, .5), (blast(.5, rng(590 + a), .1, 2500, 250), 0, .35)), b=.35, low=70) for a, b in ((1, 11), (5, 12))])
    v = []
    for i in range(3):
        r = rng(600 + i); ln = n(.28); g = np.zeros(ln)
        for _ in range(34): k = n(.003); add(g, noise(k, r) * exp_env(k, .0006), n(min(.25, r.exponential(.05))), r.uniform(.2, 1))
        v.append(finish(mix(ln, (level(bp(g, 2800, 12000, 1)), 0, .9), (S(M + f'metal_hit_0{[2, 4, 5][i]}.ogg', 1.1, .2), 0, .4)), b=.08, low=900, target=-13))
    var('spark', v)
    var('ball_hit', [finish(mix(n(1.2), (S(I + a + '.wav', .42, 1.1), 0, .75), (S(F + 'slam_02.ogg', .75), 0, .9), (S('metal27/dull_metal_collision_02_44k_32bit_stereo.wav', .7), 0, .6), (thump(110, 36, .5, .16, .5), 0, 1), (crumple(.7, rng(610 + int(a)), 130, .8, .12), .01, .5)), b=.45, drive=1.5) for a in ('24', '12')])

# ------------------------------------------------------------------ explosions and the big stuff
def booms():
    # v0.2: a crack that cuts through, two thumps instead of one, a roar that flickers like fire, the street answering, and bits raining down
    def fire(L, r, tau, f0, f1):
        x = blast(L, r, tau, f0, f1); k = n(L); fl = lp(noise(k, r), 34, 1); fl2 = lp(noise(k, r), 9, 1); return level(x * (1 + .55 * np.clip(fl / rms(fl), -1.4, 1.8) * seg(k, [(0, 0), (.15, 1), (L, 1)]) * .8) * (1 + .3 * np.clip(fl2 / rms(fl2), -1.5, 1.5)))
    def rain(L, r, at, cnt, spread):
        k = n(L); out_ = np.zeros(k)
        for _ in range(cnt): j = n(r.uniform(.02, .09)); f = np.exp(r.uniform(np.log(700), np.log(5200))); add(out_, modal(np.array([f, f * 1.83, f * 2.77]), np.array([.02, .014, .008]) * r.uniform(.5, 1.6), np.array([1, .7, .5]), np.r_[noise(20, r), np.zeros(j - 20)]), n(min(L * .93, at + r.exponential(spread))), r.uniform(.1, 1) ** 2)
        return level(out_, -14)
    def crack(L, r): return level(np.r_[noise(n(.02), r) * exp_env(n(.02), .004), np.zeros(n(L) - n(.02))])
    v = []
    for i, (a, b) in enumerate([('chunky/Chunky_Explosion.mp3', 'bang25/cannon_01.ogg'), ('expl4/explosion3.ogg', 'bang25/cannon_04.ogg'), ('expl4/explosion1_0.ogg', 'bang25/bang_03.ogg')]):
        r = rng(700 + i); L = n(2.8); low = mix(L, (thump(125, 33, 1.0, .26, .6, r), 0, 1.0), (thump(96, 30, .9, .22, 0, r), .075 + .012 * i, .8))
        x = mix(L, (crack(2.8, r), 0, .55), (S(a, 1.0, 2.2), 0, .85), (S(b, .8), 0, .7), (level(low), 0, 1.1), (overtones(low), 0, .9), (fire(2.6, r, .5, 8500, 210), .004, .95), (rumble(2.7, r, 36, 150, .8), .03, .7), (crumple(1.6, r, 70, .9, .4), .08, .4), (rain(2.8, r, .35, 60, .55), 0, .5), (S(H + 'rock_falling_01.ogg', .8), .7, .22), (S(M + 'metal_falling_01.ogg', .85), 1.0, .16))
        for d, g in ((.16, .26), (.31, .2), (.52, .13)): x = x + np.r_[np.zeros(n(d)), lp(x, 2600 - 1800 * d, 1)][:len(x)] * g                 # the fronts across the street
        x *= seg(L, [(0, 1.45), (.10, 1.0), (.6, .72), (2.8, .4)]); v.append(finish(room(x, .2, 1.5, 4200), b=1.1, drive=1.9, target=-9)[:n(2.8)])
    var('explosion', [fade(x, .0005, 1.1) for x in v])
    v = []
    for i in range(2):
        r = rng(720 + i); L = n(4.1); low = mix(L, (thump(110, 26, 1.8, .5, .6, r), 0, 1.1), (thump(82, 29, 1.0, .32, 0, r), .11, .85), (thump(70, 27, .9, .3, 0, r), .32, .5))
        x = mix(L, (crack(4.1, r), 0, .6), (S('chunky/Chunky_Explosion.mp3', .74 + .06 * i, 3.4), 0, .95), (S('mechexp/mechanical_explosion.wav', .7), 0, .6), (S('bang25/cannon_01.ogg', .6), 0, .8), (level(low), 0, 1.2), (overtones(low), 0, .95), (fire(4.0, r, .85, 9500, 190), 0, 1.05), (S('expl4/explosion1_0.ogg', .8, 2.4), .16, .6), (rumble(4.0, r, 32, 135, 1.25), .05, .85), (crumple(2.8, r, 90, .8, .7), .2, .4), (rain(4.1, r, .5, 110, .9), 0, .55), (S(H + 'rock_falling_03.ogg', .7), 1.0, .26), (S(M + 'metal_falling_01.ogg', .7), 1.5, .24), (S(H + 'metal_falling_02.ogg', .75), 2.1, .16))
        for d, g in ((.19, .28), (.38, .22), (.67, .15), (1.05, .09)): x = x + np.r_[np.zeros(n(d)), lp(x, 2400 - 1300 * d, 1)][:len(x)] * g
        x *= seg(L, [(0, 1.45), (.14, 1.0), (.9, .78), (4.1, .4)]); v.append(finish(room(x, .26, 2.2, 3600), b=1.8, drive=2.0, target=-8.5)[:n(4.1)])
    var('explosion_big', [fade(x, .0005, 1.8) for x in v])
    r = rng(740); L = n(1.7); t = np.arange(L) / SR                                  # slammer: inhale, thud, ring rushing outward
    suck = svf(noise(n(.16), r), expseg(n(.16), [(0, 300), (.16, 5000)]), 2, 'band') * seg(n(.16), [(0, 0), (.14, 1), (.16, 0)])
    ring = svf(noise(L, r), expseg(L, [(0, 6000), (.25, 1500), (1.6, 160)]), 2.2, 'band') * ad(L, .01, .35); wob = osc(expseg(L, [(0, 190), (.2, 70), (1.4, 32)])) * ad(L, .003, .45)
    out('shockwave', finish(room(mix(L, (level(suck), 0, .45), (level(ring), .15, .75), (level(sat(wob, 3)), .15, 1.0), (thump(160, 40, .5, .15, .8, r), .15, .9), (S('bang25/cannon_02.ogg', .7), .15, .5)), .22, 1.3), b=.7, drive=1.6)[:n(1.9)])
    v = []
    for i in range(2):                                           # tired steel: stick-slip tones that slide and buckle
        r = rng(750 + i); L = n(2.6); w = np.interp(np.arange(L) / SR, np.linspace(0, 2.6, 14), r.uniform(.82, 1.25, 14)); f0 = (74, 61)[i] * w * expseg(L, [(0, 1.25), (1.5, 1), (2.6, .72)])
        stick = np.sin(TAU * np.cumsum(f0) / SR); saw_ = 2 * ((np.cumsum(f0) / SR) % 1) - 1; am = np.clip(np.interp(np.arange(L) / SR, np.linspace(0, 2.6, 22), r.uniform(-.1, 1, 22)), 0, 1)
        e = sat(saw_ * am, 2.5) + .05 * noise(L, r) * am; f = np.array([148, 263, 371, 540, 790, 1130, 1610, 2240]) * (1, .88)[i]; g = sum(reson(e, a, 22, b) for a, b in zip(f, [1, .9, 1, .8, .9, .6, .5, .3]))
        x = mix(L, (level(g), 0, .9), (level(lp(e, 260)), 0, .4), (S('workshop68/workshop - dragging metal.wav', .5, 2.4, at=2 * i), 0, .45), (crumple(2.2, r, 9, .7, 1.4, 1.8), .1, .35))
        v.append(finish(room(x * seg(L, [(0, 0), (.12, 1), (2.0, .9), (2.6, 0)]), .25, 1.4, 3500), a=.03, b=.5, drive=1.4)[:n(2.7)])
    var('crane_groan', [fade(x, .02, .4) for x in v])
    v = []
    for i in range(2):                                           # whip crack plus a wire singing downwards
        r = rng(760 + i); L = n(1.15); f = expseg(L, [(0, (1900, 1500)[i]), (.12, 620), (.9, 240)]); w = sum(np.sin(TAU * np.cumsum(f * k) / SR) * exp_env(L, .30 / k) / k for k in (1, 2.02, 3.07, 4.2)); chirp = osc(expseg(n(.06), [(0, 9000), (.06, 700)])) * exp_env(n(.06), .02)
        v.append(finish(room(mix(L, (S('bang25/shot_02.ogg', .9), 0, .9), (level(chirp), 0, .7), (level(w), .008, .65), (comb(np.r_[noise(n(.01), r), np.zeros(L - n(.01))], .0071 + .001 * i, .985, .12) * 1.2, .01, .5), (S(F + 'spring_03.ogg', .7), .02, .3), (blast(.4, r, .08, 9000, 900), .0, .3)), .2, 1.0, 7000), b=.35, drive=1.3, low=90)[:n(1.25)])
    var('cable_snap', [fade(x, .0008, .35) for x in v])
    v = []
    for i in range(2):                                           # a structure coming down in stages
        r = rng(770 + i); L = n(3.7); lay = [(rumble(3.6, r, 30, 150, 1.2, .25), 0, .9), (blast(3.4, r, 1.0, 2600, 220, .3), 0, .5)]
        for k in range(9):
            at = .08 + k * .27 + r.uniform(0, .16); s = [F + 'slam_02.ogg', M + 'metal_slam_01.ogg', H + 'rock_breaking_01.ogg', 'crunch5/impactcrunch04.mp3.flac', 'wood35/impactwood24.mp3.flac', F + 'metal_08.ogg', H + 'rock_breaking_02.ogg', 'crash/qubodup-crash.ogg'][r.integers(8)]
            lay.append((S(s, r.uniform(.5, .85)), at, r.uniform(.5, .95) * (1 - k * .05)))
            if k % 3 == 0: lay.append((thump(110, 34, .7, .2, .3, r), at, .8))
        lay += [(crumple(3.0, r, 90, .8, 1.0, 1.5), .1, .65), (shards(3.0, r, 60, 1800, 8000, .9), .3, .25), (S(H + 'rock_falling_01.ogg', .7), 2.4, .3), (S(M + 'metal_falling_01.ogg', .75), 2.2, .3)]
        v.append(finish(room(mix(L, *lay), .22, 1.6, 3200), a=.004, b=1.2, drive=1.8)[:n(3.7)])
    var('collapse', [fade(x, .002, 1.1) for x in v])
    # thunder: a torn crackle close by, a slow roll far away
    v = []
    for i in range(2):
        r = rng(780 + i); L = n(3.6); g = np.zeros(L)
        for _ in range(70): k = n(r.uniform(.004, .03)); add(g, noise(k, r) * exp_env(k, .006), n(min(1.2, r.exponential(.22))), r.uniform(.2, 1) ** 2)
        roll = np.zeros(L)
        for _ in range(9): k = n(r.uniform(.4, 1.1)); add(roll, bp(noise(k, r), 32, 260, 1) * np.hanning(k), n(r.uniform(.05, 2.3)), r.uniform(.4, 1))
        v.append(finish(room(mix(L, (level(lp(g, 7000, 1)), 0, .85), (S('bang25/bang_10.ogg', .55), 0, .7), (thump(85, 30, .9, .3, .2, r), .02, .9), (level(roll), .1, .85), (blast(2.5, r, .5, 3500, 120), 0, .45)), .3, 2.0, 3000), b=1.4, drive=1.6)[:n(3.6)])
    var('thunder_near', [fade(x, .001, 1.4) for x in v])
    v = []
    for i in range(2):
        r = rng(790 + i); L = n(4.2); roll = np.zeros(L)
        for _ in range(12): k = n(r.uniform(.5, 1.3)); add(roll, bp(noise(k, r), 40, 330, 1) * np.hanning(k), n(r.uniform(0, 2.8)), r.uniform(.3, 1))
        rec = lp(_raw('rainthunder/rain-thunder.ogg')[n(1 + 9 * i):n(5.2 + 9 * i)], 380, 2); v.append(fade(finish(mix(L, (level(roll), 0, .9), (level(rec), 0, .35)), a=.25, b=1.5, target=-12, low=38), .25, 1.5))
    var('thunder_far', v)

# ------------------------------------------------------------------ driving
def driving():
    v = []
    for i in range(3):                                           # near miss: a wall of air, a tone that falls as it goes by, and the slap of its wake
        r = rng(800 + i); L = n(.6); c = .085 + .01 * i; t = np.arange(L) / SR; e = np.exp(-((t - c) / np.where(t < c, .034, .062)) ** 2) + .42 * np.exp(-np.maximum(0, t - c) / .13) * (t > c); f = 600 + 3400 * np.exp(-((t - c) / .07) ** 2)
        dop = 1 / (1 + .34 * np.tanh((t - c) / .045)); hum = sum(np.sin(TAU * np.cumsum((205, 176, 232)[i] * k * dop) / SR) / k ** .8 for k in (1, 2, 3, 4, 6)); buf = mix(L, (thump(150, 62, .3, .07, 0), c - .01, 1))
        v.append(finish(mix(L, (level(svf(noise(L, r), f, 1.5, 'band') * e), 0, 1), (level(svf(noise(L, r), f * .25, 1.1, 'band') * e), 0, .7), (level(sat(hum, 1.5) * e), 0, .5), (level(buf), 0, .55), (overtones(buf), 0, .45)), a=.012, b=.2, target=-9.5, low=70))
    var('whoosh_near', v)
    r = rng(810); L = n(1.3); f = expseg(L, [(0, 5000), (.7, 260), (1.3, 120)])                # time stretches: everything slides down
    dn = sum(np.sin(TAU * np.cumsum(expseg(L, [(0, 440 * k), (.8, 73 * k), (1.3, 55 * k)])) / SR) / k for k in (1, 1.5, 2, 3)); heart = mix(L, (thump(75, 42, .3, .08, 0), .62, 1), (thump(68, 40, .3, .07, 0), .84, .7))
    out('whoosh_slow', finish(room(mix(L, (level(svf(noise(L, r), f, 1.4, 'band') * seg(L, [(0, 0), (.05, 1), (.8, .4), (1.3, 0)])), 0, .8), (level(sat(dn, 1.6) * seg(L, [(0, 0), (.04, 1), (.9, .5), (1.3, 0)])), 0, .6), (heart, 0, .6)), .25, 1.4), a=.01, b=.4, drive=1.1)[:n(1.5)])
    # time snaps back: a short pull of air, then the punch that says "go"
    r = rng(812); L = n(1.05); c = .27; k = n(c); f = expseg(k, [(0, 260), (c, 8000)]); up = sum(np.sin(TAU * np.cumsum(expseg(k, [(0, 73.4 * q), (c, 293.7 * q)])) / SR) / q for q in (1, 1.5, 2, 3)); hit = mix(L, (thump(150, 44, .5, .15, .6, r), c, 1.0))
    out('slowmo_out', finish(room(mix(L, (level(svf(noise(k, r), f, 1.3, 'band') * np.linspace(0, 1, k) ** 1.8), 0, .7), (level(sat(up, 1.5) * np.linspace(0, 1, k) ** 1.5), 0, .45), (level(hit), 0, 1.0), (overtones(hit), 0, .7), (S('bang25/cannon_04.ogg', 1.0), c, .5), (level(hp(noise(n(.6), r), 3800) * ad(n(.6), .001, .13)), c, .3)), .16, .9, 6000), a=.01, b=.4, drive=1.4)[:n(1.05)])
    r = rng(820); L = n(1.1); t = np.arange(L) / SR                                        # nitro valve, ignition thud, then flame
    jet = svf(noise(L, r), expseg(L, [(0, 900), (.08, 7000), (1.1, 2200)]), .9, 'band') * seg(L, [(0, 0), (.03, 1), (.35, .7), (1.1, 0)]); low = svf(noise(L, r), expseg(L, [(0, 90), (.1, 420), (1.1, 160)]), 1.5) * seg(L, [(0, 0), (.05, 1), (.5, .6), (1.1, 0)]); hiss = hp(noise(n(.09), r), 4000) * seg(n(.09), [(0, 0), (.01, 1), (.09, .1)])
    out('boost_start', finish(mix(L, (level(hiss), 0, .5), (level(jet), .05, .8), (level(low), .05, .9), (thump(140, 45, .35, .1, .4, r), .055, .9), (S('bang25/bang_08.ogg', .8), .05, .5), (level(osc(expseg(L, [(0, 500), (.4, 2600), (1.1, 3000)])) * seg(L, [(0, 0), (.3, .6), (1.1, 0)])), 0, .10)), b=.5, drive=1.5))
    var('land', [finish(mix(n(.42), (S(a, .8), 0, .8), (thump(125, 52, .22, .06, .2, rng(830 + i)), 0, .9), (S(F + 'spring_05.ogg', 1.2 + .2 * i), .02, .35), (S('metal27/wobble_05_44k_32bit_stereo.wav', 1.1), .015, .35), (S(M + 'keys_03.ogg', .7), .05, .12)), b=.15, low=45) for i, a in enumerate((F + 'door_close_03.ogg', F + 'door_close_04.ogg', F + 'slam_03.ogg'))])
    var('land_hard', [finish(mix(n(.8), (S(a, .7), 0, .9), (S(F + 'slam_06.ogg', .7), .01, .7), (thump(120, 40, .45, .13, .4, rng(840 + i)), 0, 1), (crumple(.5, rng(845 + i), 80, .9, .1), .01, .5), (S('metal27/dull_metal_collision_12_44k_32bit_stereo.wav', .8), .06, .4), (S(M + 'metal_spring_01.ogg', .6), .05, .15)), b=.3, drive=1.5) for i, a in enumerate((F + 'slam_02.ogg', M + 'metal_slam_01.ogg'))])
    var('suspension', [finish(mix(n(.26), (S(a, p), 0, .8), (thump(105, 58, .14, .04, .05), 0, .7), (S(F + 'wooden_03.ogg', .8), .01, .2)), b=.1, target=-13, low=50) for a, p in ((F + 'spring_05.ogg', 1.3), ('metal27/wobble_09_44k_32bit_stereo.wav', 1.4), ('metal27/wobble_03_44k_32bit_stereo.wav', 1.2))])
    r = rng(850); L = n(.6); flap = np.zeros(L)
    for k in range(6): add(flap, bp(noise(n(.03), r), 150, 1400, 1) * exp_env(n(.03), .008), n(.09 + k * .072), .8 ** k)
    out('tyre_pop', finish(mix(L, (S('bang25/shot_01.ogg', .8), 0, .9), (thump(260, 80, .12, .035, .6, r), 0, .7), (level(hp(noise(L, r), 2500) * ad(L, .004, .12)), .01, .45), (level(flap), 0, .5)), b=.15, low=70))
    v = []
    for i in range(4):                                           # unburnt fuel going off in the pipe
        r = rng(860 + i); L = n(.24); e = np.zeros(L); add(e, noise(n(.012), r) * exp_env(n(.012), .003), 0)
        if i % 2: add(e, noise(n(.01), r) * exp_env(n(.01), .003), n(.055 + .01 * i), .7)
        x = comb(e, .0068 + .0012 * i, .72, .25); v.append(finish(mix(L, (level(bp(x, 130, 4200, 1)), 0, .9), (S('bang25/shot_03.ogg', .7 + .08 * i, .15), 0, .35), (thump(190, 80, .1, .03, .3, r), 0, .5)), b=.08, drive=2.0, low=70))
    var('backfire', v)
    v = []
    for i in range(2):                                           # blow-off: hiss with a flutter ("tu-tu-tu") on the second one
        r = rng(870 + i); L = n(.62); fl = 1 if i == 0 else .35 + .65 * (np.sin(TAU * np.cumsum(expseg(L, [(0, 34), (.6, 17)])) / SR) > -.2); x = svf(noise(L, r), expseg(L, [(0, 7000), (.15, 4200), (.6, 1800)]), 1.8, 'band') * seg(L, [(0, 0), (.012, 1), (.16, .7), (.6, 0)]) * lp(np.broadcast_to(np.asarray(fl, float), (L,)).copy(), 120, 1)
        v.append(finish(mix(L, (level(x), 0, 1), (level(osc(expseg(L, [(0, 3600), (.4, 900), (.62, 700)])) * seg(L, [(0, .6), (.3, .2), (.6, 0)])), 0, .12)), b=.15, low=400, target=-12))
    var('blowoff', v)
    var('gear', [finish(mix(n(.16), (S(a, p, .15), 0, .8), (thump(150, 80, .07, .02), 0, .6)), b=.05, target=-14, low=60) for a, p in ((F + 'switch_02.ogg', .7), (G + 'switch_01.ogg', .6))])
    # horns: two (or three) reed tones through a trumpet
    def horn(fs, dur, drv=2.5, lo=300, hi=3600, wob=0.0, a=.012):
        L = n(dur); t = np.arange(L) / SR; x = sum(sum(np.sin(TAU * f * k * t + k * .7) * (1 / k ** .75) for k in range(1, 22) if f * k < 14000) for f in fs); x = sat(x / len(fs) * (1 + wob * np.sin(TAU * 6 * t)), drv); x = x * .35 + bp(x, lo, hi, 1) + reson(x, hi * .55, 2, .5)
        return finish(x * seg(L, [(0, 0), (a, 1), (dur - .05, .95), (dur, 0)]), a=.004, b=.03, target=-12, low=120)
    out('horn_a', horn((415, 523), .5)); out('horn_b', horn((587, 740), .34, 2.0, 500, 5200)); out('horn_truck', horn((155, 196, 233), 1.05, 3.2, 180, 2400, .02, .05))
    r = rng(880); L = n(1.1); f = expseg(L, [(0, 180), (.09, 520), (.16, 330), (1.1, 300)]) * (1 + .10 * np.sin(TAU * 13 * np.arange(L) / SR) * np.exp(-np.arange(L) / SR / .35)); boing = sat(osc(f) + .4 * osc(f * 2.01), 1.4) * ad(L, .004, .3)
    out('eject', finish(room(mix(L, (level(blast(.35, r, .08, 6000, 500)), 0, .7), (S('bang25/bang_01.ogg', 1.2, .3), 0, .6), (level(boing), .03, .7), (S(F + 'spring_02.ogg', 1.2), .02, .4), (level(svf(noise(L, r), expseg(L, [(0, 600), (.5, 3000), (1.1, 900)]), 1.5, 'band') * seg(L, [(0, 0), (.3, .7), (1.1, 0)])), 0, .3)), .12, .6), b=.35)[:n(1.2)])

# ------------------------------------------------------------------ interface and score. Notes are only D, G and A: they fit every track's key.
D4, G4, A4 = 293.66, 392.0, 440.0
def tone(f, dur, d=.12, a=.002, harm=(1, .5, .25, .12), det=.0025, fm=0.0):
    L = n(dur); t = np.arange(L) / SR; x = np.zeros(L)
    for s in (-1, 1): x += sum(g * np.sin(TAU * f * k * (1 + s * det) * t + fm * np.sin(TAU * f * 2 * t) * np.exp(-t / (d * .5))) for k, g in enumerate(harm, 1) if f * k < 18000)
    return fade(x * ad(L, a, d) / 2, .0004, min(.04, dur * .3))
def saws(fs, dur, cut, d=.3, a=.004, det=.006, q=1.2):
    L = n(dur); t = np.arange(L) / SR; x = np.zeros(L)
    for f in fs:
        for s in (-1, -.37, .41, 1):
            ff = f * (1 + s * det); K = int(min(60, 15000 / ff)); x += sum(np.sin(TAU * ff * k * t + k * s * 2) / k for k in range(1, K))
    x = x * ad(L, a, d); c = np.asarray(cut, float); return fade(level(svf(x, np.broadcast_to(c, x.shape) if c.ndim == 0 else pad(c, L), q)), .0005, min(.12, dur * .3))
def ui():
    r = rng(900)
    tick = lambda f, g=.5: mix(n(.09), (level(tone(f, .08, .018, .0006, (1, .6, .3), 0, 1.2)), 0, .8), (level(hp(noise(n(.012), r), 3500) * exp_env(n(.012), .002)), 0, g))
    out('ui_tap', finish(tick(1174.7), b=.03, target=-14, low=300)); out('ui_back', finish(mix(n(.15), (tick(880), 0, .8), (tick(587.3), .05, .8)), b=.04, target=-14, low=250))
    L = n(.38); sw = svf(noise(L, r), expseg(L, [(0, 700), (.2, 6500), (.38, 5000)]), 1.8, 'band') * seg(L, [(0, 0), (.16, 1), (.38, 0)])
    out('ui_open', finish(mix(L, (level(sw), 0, .5), (tone(587.3, .3, .09), .03, .35), (tone(880, .3, .1), .09, .35), (S(F + 'switch_01.ogg', 1.2), 0, .3)), b=.12, target=-14, low=200))
    out('ui_error', finish(mix(n(.3), (saws((146.8, 155.6), .11, 1500, .2), 0, .8), (saws((146.8, 155.6), .15, 1200, .2), .13, .8)), a=.003, b=.05, target=-14, low=100))
    out('score_tick', finish(mix(n(.12), (tone(1174.7, .12, .03, .0006, (1, .3, .35, .1), .001, 1.5), 0, .8), (tone(2349.3, .06, .012, .0005), 0, .25)), b=.04, target=-15, low=400))
    out('chain_up', finish(mix(n(.42), *[(tone(f, .3, .07, .001, (1, .5, .4, .2), .003, 1.0), k * .042, .6 + .1 * k) for k, f in enumerate((587.3, 784, 880, 1174.7))], (level(hp(noise(n(.2), r), 6000) * ad(n(.2), .08, .05)), .04, .15)), b=.12, target=-13, low=250))
    # bank: vault clunk, then a wide quartal chord that opens up
    L = n(1.35); ch = saws((146.83, 220, 293.66, 392, 440, 587.3), 1.3, expseg(n(1.3), [(0, 900), (.12, 6500), (1.3, 700)]), .42, .003)
    out('chain_bank', finish(room(mix(L, (S(F + 'slam_04.ogg', .9), 0, .6), (thump(130, 55, .3, .09, .3), 0, .8), (ch, .03, .65), *[(tone(f, .5, .16, .001, (1, .4, .3), .002, .8), .07 + .05 * k, .45) for k, f in enumerate((1174.7, 1568, 1760, 2349.3))], (S(M + 'keys_05.ogg', .9), .12, .10)), .2, 1.1, 8000), b=.5)[:n(1.5)])
    L = n(1.15); ch = saws((146.83, 220, 293.66), 1.1, 1800, .5); rate = np.interp(np.arange(L) / SR, [0, .12, 1.0], [1, 1, .12]); 
    out('chain_lost', finish(mix(L, (warp(ch, rate), 0, .9), (S(F + 'slam_02.ogg', .8), 0, .5), (level(svf(noise(L, r), expseg(L, [(0, 4000), (1, 150)]), 1.2, 'band') * seg(L, [(0, 0), (.05, .6), (1.1, 0)])), 0, .3), (thump(90, 34, .5, .15, 0), .62, .7)), b=.3, target=-11))
    L = n(.8); rise = saws((146.83, 293.66, 440), .3, expseg(n(.3), [(0, 500), (.15, 5000), (.3, 6500)]), 2.0, .1)
    out('mayhem_cell', finish(room(mix(L, (rise * seg(len(rise), [(0, .3), (.13, 1), (.17, 0), (.3, 0)]), 0, .7), (S(M + 'lock_open_01.ogg', .8, .3), .13, .4), (thump(170, 60, .25, .08, .5), .15, .8), (tone(880, .55, .16, .001, (1, .6, .5, .4), .004, 2), .15, .5), (tone(1174.7, .55, .18, .001, (1, .6, .5, .4), .004, 2), .16, .5)), .15, .7), a=.01, b=.25, target=-10)[:n(.85)])
    L = n(1.7); al = np.where((np.arange(L) / SR % .26) < .13, 1, .749); t = np.arange(L) / SR; sir = sat(np.sin(TAU * np.cumsum(880 * al) / SR) + .5 * np.sin(TAU * np.cumsum(1760 * al) / SR), 2) * seg(L, [(0, 0), (.02, 1), (.75, .8), (1.1, 0)])
    out('mayhem_ready', finish(room(mix(L, (thump(120, 38, .7, .2, .6), 0, 1), (S('bang25/cannon_02.ogg', .8), 0, .45), (saws((73.4, 110, 146.83, 220, 293.66), 1.6, expseg(n(1.6), [(0, 400), (.25, 5200), (1.6, 500)]), .6), 0, .9), (level(bp(sir, 500, 4500, 1)), .02, .32), (S(I + '32.wav', .75, 1.2), 0, .15)), .2, 1.3), b=.7, drive=1.4)[:n(1.8)])
    beep = lambda f, d, k: mix(n(d), (level(sat(tone(f, d, k, .002, (1, .55, .35, .25, .15), .003), 2)), 0, .8), (thump(150, 60, .12, .04, .3), 0, .45))
    out('countdown', finish(room(beep(440, .3, .10), .1, .5), b=.1, target=-11)[:n(.4)])
    L = n(.6); out('stamp', finish(room(mix(L, (S(F + 'slam_04.ogg', .8), 0, .9), (S(M + 'wood_slam_01.ogg', .7), 0, .8), (thump(170, 55, .3, .09, .5, r), 0, 1), (overtones(thump(170, 55, .3, .09, .5, r)), 0, .7), (S(I + '32.wav', 1.1, .5), .004, .28)), .14, .6, 6000), b=.2, drive=1.4)[:n(.62)])           # the medal comes down on the bill
    out('go', finish(room(mix(n(1.2), (beep(880, 1.0, .32), 0, .7), (saws((146.83, 220, 293.66, 440, 587.3), 1.1, expseg(n(1.1), [(0, 7000), (1.1, 500)]), .35), 0, .75), (S('bang25/cannon_02.ogg', .9), 0, .5), (thump(140, 40, .5, .15, .5), 0, .9)), .2, 1.1), b=.5, drive=1.3)[:n(1.3)])
    out('lap', finish(room(mix(n(.95), *[(level(tone(f, .8, .22, .001, (1, .3, .5, .15), .003, 1.8)), k * .09, .6) for k, f in enumerate((880, 1174.7, 1760))], (level(svf(noise(n(.4), r), expseg(n(.4), [(0, 700), (.4, 7000)]), 1.5, 'band') * np.hanning(n(.4))), 0, .3)), .2, .9, 8000), b=.35, target=-12)[:n(1.0)])
    # win: three rising stabs with a roll into a held chord. lose: the same idea running out of battery
    def stab(fs, d, c=6000, dec=.3): return saws(fs, d, expseg(n(d), [(0, c), (d, 500)]), dec, .003, .008)
    p5 = lambda f: (f / 2, f, f * 1.4983, f * 2, f * 2.9966)
    sn = lambda: level(mix(n(.2), (level(hp(noise(n(.2), r), 1200) * ad(n(.2), .001, .05)), 0, .7), (thump(260, 170, .12, .04, .4), 0, .7)))
    L = n(2.7); lay = [(stab(p5(146.83), .2, dec=.12), 0, .8), (stab(p5(196), .2, dec=.12), .22, .8), (stab(p5(146.83), .2, dec=.12), .44, .7), (stab(p5(220), 1.9, 7500, .7), .66, 1.0), (tone(880, 1.6, .5, .002, (1, .5, .4, .2), .004, 1), .66, .4), (tone(1174.7, 1.6, .55, .002, (1, .5, .4, .2), .004, 1), .72, .35), (tone(1760, 1.5, .5, .002, (1, .3), .003, .6), .78, .25), (thump(120, 40, .6, .18, .5), .66, 1), (S('bang25/fw_03.ogg', .8), .7, .25), (level(hp(noise(n(1.6), r), 5000) * ad(n(1.6), .002, .35)), .66, .25)]
    lay += [(thump(140, 50, .2, .07, .5), k, .8) for k in (0, .22, .44)] + [(sn(), k, .5) for k in (.11, .33, .495, .55, .605)]
    out('finish_win', finish(room(mix(L, *lay), .2, 1.3, 7000), b=.8, drive=1.25)[:n(2.8)])
    L = n(2.3); s = mix(L, (stab(p5(110), .26, 3500, .2), 0, .8), (stab(p5(98), .26, 3000, .2), .28, .8), (stab(p5(73.4), 1.7, 2600, .8), .56, 1), (tone(293.66, 1.6, .7), .56, .3), (thump(110, 40, .4, .12), 0, .6), (thump(100, 38, .4, .12), .28, .6), (thump(90, 34, .8, .25), .56, .9)); rt = np.interp(np.arange(L) / SR, [0, .9, 2.2], [1, 1, .35])
    out('finish_lose', finish(room(warp(s, rt), .2, 1.2, 3000), b=.7, target=-11)[:n(2.4)])
    L = n(.8); out('powerup_get', finish(room(mix(L, *[(level(tone(f, .4, .09, .001, (1, .7, .5, .35, .2), .006, 1.6)), k * .055, .55) for k, f in enumerate((440, 587.3, 784, 880, 1174.7, 1568))], (S(M + 'metal_open_01.ogg', 1.2, .3), 0, .3), (level(svf(noise(n(.5), r), expseg(n(.5), [(0, 800), (.5, 9000)]), 2, 'band') * seg(n(.5), [(0, 0), (.35, 1), (.5, 0)])), 0, .25)), .15, .7, 8000), b=.25, target=-11)[:n(.85)])
    L = n(.75); z = osc(expseg(L, [(0, 180), (.12, 1400), (.75, 90)])) ; out('powerup_use', finish(room(mix(L, (level(sat(z, 4) * ad(L, .004, .2)), 0, .6), (thump(170, 45, .4, .12, .6), .10, .9), (blast(.5, r, .12, 7000, 300), .1, .55), (S('bang25/bang_08.ogg', 1.0), .1, .5)), .15, .8), b=.3, drive=1.3)[:n(.85)])
    L = n(1.3); t = np.arange(L) / SR; f = expseg(L, [(0, 70), (.9, 150), (1.3, 60)]); hum = sat(osc(f) + .6 * osc(f * 2.01) + .5 * osc(f * 3.02) + .3 * osc(f * 7), 2) * (.55 + .45 * np.sin(TAU * np.cumsum(expseg(L, [(0, 6), (1, 26), (1.3, 30)])) / SR)) * seg(L, [(0, 0), (.15, 1), (1.0, 1), (1.3, 0)])
    out('magnet', finish(room(mix(L, (level(hum), 0, .9), (S(D + 'metal_grit_02_44k_32bit_stereo.wav', 1.1, 1.0), .1, .3), (S(I + '18.wav', .6, .8), .95, .3), (S(M + 'keys_04.ogg', .8), .6, .15)), .15, .8), a=.01, b=.25, low=45)[:n(1.35)])
    L = n(1.5); f = expseg(L, [(0, 220), (1.0, 48), (1.5, 44)]); g = sat(osc(f) + .7 * osc(f * 1.5) + .4 * osc(f * 2.02), 3) * seg(L, [(0, 0), (.05, .7), (1.0, 1), (1.5, 0)]) * (1 + .3 * np.sin(TAU * 11 * np.arange(L) / SR)); out('giant', finish(room(mix(L, (level(g), 0, .9), (thump(95, 28, .9, .3, .4), .95, 1), (S(F + 'slam_02.ogg', .6), .95, .7), (blast(.6, r, .15, 2500, 150), .95, .5), (level(svf(noise(L, r), expseg(L, [(0, 3000), (1, 200), (1.5, 150)]), 2, 'band') * seg(L, [(0, .3), (.9, 1), (1.0, 0)])), 0, .35)), .2, 1.1), a=.01, b=.4, drive=1.4)[:n(1.6)])
    out('parcel_tick', finish(mix(n(.1), (S(G + 'switch_02.ogg', 1.5, .08), 0, .7), (tone(1568, .08, .014, .0005, (1, .8, .6), 0, 2), 0, .6)), b=.03, target=-13, low=300))
    r = rng(950); L = n(1.9); f = expseg(n(.35), [(0, 330), (.09, 180), (.35, 520)])
    out('parcel_boom', finish(room(mix(L, (S('chunky/Chunky_Explosion.mp3', 1.15, 1.6), 0, .9), (S('bang25/fw_05.ogg', .9), 0, .5), (thump(150, 40, .6, .18, .7, r), 0, 1), (blast(1.2, r, .22, 7500, 200), 0, .7), (level(sat(osc(f), 2) * ad(n(.35), .003, .12)), .30, .25), (S(F + 'spring_01.ogg', 1.4, .7), .32, .3), (S(M + 'metal_falling_02.ogg', .9), .75, .3), (S(F + 'paper_04.ogg', .8), .4, .2)), .2, 1.1), b=.7, drive=1.8)[:n(2.0)])

# ------------------------------------------------------------------ side tasks, menus and one-offs other modules ask for
def extras():
    r = rng(960); L = n(.06)
    out('ui_move', finish(mix(L, (tone(1760, .05, .010, .0005, (1, .4), 0, .8), 0, .7), (level(hp(noise(n(.008), r), 4000) * exp_env(n(.008), .0015)), 0, .4)), b=.02, target=-16, low=400))
    out('ui_buy', finish(room(mix(n(.75), (S(M + 'lock_open_01.ogg', .95, .35), 0, .6), (S('workshop68/workshop - ratchet1.wav', .8, .22), .02, .35), (saws((293.66, 440, 587.3), .5, expseg(n(.5), [(0, 6000), (.5, 700)]), .18), .17, .7), (tone(1174.7, .5, .14, .001, (1, .5, .4, .2), .003, 1.5), .17, .4), (tone(1760, .45, .14, .001, (1, .5, .4), .003, 1.5), .23, .35), (thump(140, 60, .2, .06, .4), .17, .7)), .12, .7), b=.25, target=-11)[:n(.85)])
    out('ui_star', finish(room(mix(n(.6), (level(tone(1174.7, .55, .15, .0008, (1, .35, .55, .2, .15), .003, 2)), 0, .7), (level(tone(2349.3, .4, .09, .0008, (1, .3), .004, 1)), .015, .35), (S(F + 'bell_02.ogg', 1.0), 0, .15)), .2, .9, 9000), b=.25, target=-13, low=300)[:n(.7)])
    radio = lambda x: sat(bp(x, 500, 3200, 2), 2.0)
    out('task_start', finish(mix(n(.62), (level(bp(noise(n(.07), r), 900, 5000, 1) * ad(n(.07), .002, .03)), 0, .4), *[(level(radio(tone(f, d, .2, .003, (1, .7, .5, .3), .002))), a, .75) for f, d, a in ((587.3, .10, .05), (880, .10, .16), (587.3, .08, .27), (1174.7, .22, .36))], (level(bp(noise(n(.05), r), 900, 5000, 1) * ad(n(.05), .002, .02)), .56, .35)), b=.06, target=-12, low=250))
    out('task_win', finish(room(mix(n(1.0), *[(saws((f / 2, f), .4 if k == 3 else .12, 5500, .25 if k == 3 else .08), k * .085, .6) for k, f in enumerate((293.66, 440, 587.3, 880))], (tone(1760, .7, .22, .001, (1, .4, .3), .003, 1.2), .255, .4), (thump(140, 45, .35, .10, .5), .255, .9), (S(M + 'metal_hit_02.ogg', .8), .255, .12)), .18, .9, 8000), b=.35, target=-10.5, drive=1.2)[:n(1.1)])
    x = mix(n(.85), (saws((220, 293.66), .22, 2500, .15), 0, .8), (saws((146.83, 196), .6, expseg(n(.6), [(0, 2400), (.6, 250)]), .3), .2, .9), (thump(95, 38, .4, .12), .2, .7)); out('task_fail', finish(warp(x, np.interp(np.arange(len(x)) / SR, [0, .25, .85], [1, 1, .55])), b=.25, target=-12))
    L = n(1.9); g = np.zeros(L)                                              # canned applause: this is television
    for _ in range(520): k = n(.02); add(g, bp(noise(k, r), r.uniform(700, 1500), r.uniform(1800, 3800), 1) * exp_env(k, r.uniform(.002, .006)), n(np.clip(r.normal(.75, .5), 0, 1.85)), r.uniform(.2, 1))
    out('applause', finish(room(g, .35, .9, 5000), a=.05, b=.6, target=-13, low=250)[:n(2.0)])
    L = n(.5); e = np.zeros(L); t = 0
    while t < .42: add(e, noise(n(.004), r) * exp_env(n(.004), .0008), n(t), r.uniform(.3, 1)); t += r.exponential(.009)
    bz = sat(osc(np.full(L, 98.0)) * 3, 4) * (r.random(L) < .985) * seg(L, [(0, 1), (.12, .4), (.42, .3), (.5, 0)]); out('zap', finish(mix(L, (level(hp(e, 1800)), 0, .8), (level(bp(bz, 300, 6000, 1)), 0, .6), (thump(200, 70, .1, .03, .8, r), 0, .6)), b=.08, target=-11, low=100))
    out('hook', finish(mix(n(.8), (S(I + '16.wav', .7, .5), 0, .7), (S('workshop68/workshop - jingle.wav', .7, .5), .05, .5), (S(M + 'metal_close_01.ogg', .8), 0, .8), (S(F + 'slam_05.ogg', .8), .02, .5), (S(M + 'metal_spring_01.ogg', .7), .12, .3)), b=.25, drive=1.2))
    L = n(1.3); f = expseg(L, [(0, 330), (1.1, 38), (1.3, 32)]); x = sat(osc(f) + .6 * osc(f * 2) + .5 * osc(f * 3.01) + .3 * osc(f * 5), 2.2) * seg(L, [(0, 0), (.01, 1), (1.0, .7), (1.3, 0)]); out('powerdown', finish(room(mix(L, (level(svf(x, f * 7 + 100, 1.2)), 0, .9), (S(F + 'switch_02.ogg', .6), 0, .6), (S(F + 'slam_03.ogg', .6), 1.0, .4)), .2, 1.0), b=.3, target=-11)[:n(1.4)])
    out('bowl', finish(room(mix(n(.95), (S('workshop68/workshop - wood clap.wav', 1.0), 0, .9), *[(S(M + f'wood_{a}.ogg', p), t, g) for a, p, t, g in (('hammer_01', 1.2, .03, .7), ('hit_05', 1.3, .07, .7), ('hit_07', 1.15, .11, .6), ('misc_06', 1.2, .16, .6), ('hammer_02', 1.4, .2, .5), ('hit_05', 1.0, .29, .4), ('misc_07', 1.3, .4, .3))], (thump(130, 60, .2, .06), 0, .6)), .2, .8), b=.3, low=70)[:n(1.0)])
    L = n(1.75); t = np.arange(L) / SR; k = np.zeros(L)                          # quarry klaxon: three hoarse whoops before the hill comes down
    for j in range(3): m = n(.46); f = expseg(m, [(0, 210), (.10, 415), (.40, 440), (.46, 330)]); y = sat(sum(np.sin(TAU * np.cumsum(f * h) / SR + h) / h ** .7 for h in range(1, 14)) * .5 * (1 + .25 * np.sin(TAU * 31 * np.arange(m) / SR)), 2.6) * seg(m, [(0, 0), (.02, 1), (.42, .9), (.46, 0)]); add(k, y, n(.56 * j))
    out('alarm', finish(room(bp(k, 260, 3200, 1) + reson(k, 1150, 3, .5), .3, 1.4, 4000), b=.2, target=-11, low=180)[:n(1.95)])
    L = n(.9); t = np.arange(L) / SR; out('musicbox', finish(sum(g * np.sin(TAU * 587.33 * k * t) * np.exp(-t / d) for k, g, d in ((1, 1, .30), (2.0, .35, .2), (3.01, .25, .12), (6.27, .22, .05), (9.1, .08, .02))) + S(F + 'switch_01.ogg', 1.6, .05)[:1].sum() * 0, b=.3, target=-13, low=300, drive=0))

# ------------------------------------------------------------------ loops
def mkloop(x, L, xf=.25):
    """cut `L` seconds and cross-fade its tail into its head, equal power"""
    a, b = n(L), n(xf); assert len(x) >= a + b, (len(x) / SR, L, xf); y = x[:a].copy(); w = np.linspace(0, np.pi / 2, b)
    y[:b] = x[:b] * np.sin(w) + x[a:a + b] * np.cos(w); return y
def flat(x, tau=.35, k=.8):
    """even out slow level changes so the loop does not pump"""
    e = follow(x, tau * .3, tau); return x / (e + .15 * e.mean()) ** k
def loops():
    r = rng(1000); N = n(3.2); t = np.arange(N) / SR
    def squeal(fs, jit, br, seed):
        q = rng(seed); y = np.zeros(N)
        for f in fs:
            w = lp(noise(N, q), 7, 1); w /= rms(w); w2 = lp(noise(N, q), 45, 1); w2 /= rms(w2); ff = f * (1 + jit * w + jit * .6 * w2); am = .6 + .4 * np.clip(lp(noise(N, q), 9, 1) / .012, -1, 1)
            ph = TAU * np.cumsum(ff) / SR; y += am * (np.sin(ph) + .55 * np.sin(2 * ph + 1) + .3 * np.sin(3 * ph) + .15 * np.sin(4 * ph))
        rub = bp(noise(N, q), 500, 3500, 1); return y / rms(y) + rub / rms(rub) * br
    LOOP['skid'] = mkloop(sat(squeal((790, 905, 1130, 1420), .022, .55, 1001) * .4, 1.6), 2.3, .5)
    rub = bp(noise(N, r), 180, 1500, 1); LOOP['skid_low'] = mkloop(sat(rub / rms(rub) * .4 * (1 + .4 * np.clip(lp(noise(N, r), 25, 1) / .02, -1, 1)), 1.5) + squeal((420, 505), .03, .2, 1002) * .10, 2.1, .5)     # tyre just past its limit
    wet = bp(noise(N, r), 900, 9000, 1); drip = np.zeros(N)
    for _ in range(500): k = n(.006); add(drip, noise(k, r) * np.hanning(k), int(r.uniform(0, N - k)), r.uniform(.1, 1) ** 2)
    LOOP['skid_wet'] = mkloop(wet / rms(wet) + hp(drip, 1500) / rms(drip) * .7, 2.2, .5)
    a = flat(_raw('workshop68/workshop - dragging metal.wav')[n(.6):n(5.0)]); b = flat(_raw('metal27/metal_grit_02_44k_32bit_stereo.wav')); b = np.tile(b, 5)[:len(a)]; c = np.zeros(len(a))
    e = np.zeros(len(a)); 
    for _ in range(900): e[int(r.uniform(0, len(a) - 1))] += r.pareto(2.5) * r.choice([-1, 1])
    f = np.sort(r.uniform(400, 6500, 40)); c = modal(f, .03 * (1000 / f) ** .3 * r.uniform(.5, 2, 40), r.uniform(.3, 1, 40), e); g = bp(noise(len(a), r), 1500, 7000, 1)
    LOOP['scrape'] = mkloop(flat(sat(level(a, -14) * 1.0 + level(b, -14) * .9 + level(flat(c), -14) * 1.0 + g / rms(g) * .07, 1.6), .12, .85), 2.9, .5)
    N = n(3.3); g = noise(N, r); jet = svf(g, 1500 * (1 + .25 * lp(noise(N, r), 6, 1) / .012 * .5), .8, 'band'); low = bp(noise(N, r), 60, 240, 1); fl = 1 + .5 * np.clip(lp(noise(N, r), 30, 1) / .03, -1, 1)
    LOOP['boost'] = mkloop(sat((jet / rms(jet) * .8 + low / rms(low) * .8 * fl + bp(g, 3500, 9000, 1) / rms(bp(g, 3500, 9000, 1)) * .28) * .4, 1.7), 2.5, .6)
    L = n(1.6); t = np.arange(L) / SR; q = lambda f: np.round(f * 1.6) / 1.6; air = np.tile(noise(L, r), 3); air = bp(air, 5200, 7600, 2)[L:2 * L]
    LOOP['turbo'] = np.sin(TAU * q(6200) * t + .8 * np.sin(TAU * q(43) * t)) + .35 * np.sin(TAU * q(6420) * t + .5 * np.sin(TAU * q(31) * t)) + air / rms(air) * .5
    N = n(4.4); w = noise(N, r); LOOP['wind'] = mkloop(bp(w, 250, 2200, 1) / .3 * (1 + .18 * np.clip(lp(noise(N, r), 3, 1) / .008, -1, 1)) + lp(w, 200, 1) * 2.2, 3.4, .9)
    N = n(6.6); g = np.interp(np.arange(N) / SR, np.linspace(0, 6.6, 12), r.uniform(-1, 1, 12)); g = lp(g, 1.5, 1); w = noise(N, r); LOOP['gale'] = mkloop(svf(w, 480 * 2 ** (g * .8), 3.2, 'band') * (1 + .45 * g) + svf(w, 230 * 2 ** (g * .6), 2, 'band') * .9 + svf(w, 1500 * 2 ** (g * .5), 1.2, 'band') * .35, 5.2, 1.3)
    N = n(3.4); w = noise(N, r); hum_ = bp(w, 150, 1100, 1); LOOP['road'] = mkloop(flat(hum_ / rms(hum_) + reson(w, 235, 5) / rms(reson(w, 235, 5)) * .5 + reson(w, 620, 4) / rms(reson(w, 620, 4)) * .45 + bp(w, 1500, 5000, 1) / rms(bp(w, 1500, 5000, 1)) * .22, .2, .6), 2.4, .8)                 # tyres on tarmac at speed
    # what is left when time nearly stops: a heartbeat with overtones, breathing air, a far-off hum. Two beats to the loop
    L = n(3.2); N = n(4.4); w = noise(N, r); air = svf(w, 900 * 2 ** (.8 * np.sin(TAU * np.arange(N) / SR / 1.6)), 2.4, 'band') * (1 + .6 * np.sin(TAU * np.arange(N) / SR / 1.6 + 1)); hum_ = sum(reson(w, f, 30) / rms(reson(w, f, 30)) * g for f, g in ((73.4, 1), (110, .8), (220.2, .75), (330, .4))); bed = mkloop(air / rms(air) * .6 + hum_ * .7, 3.2, 1.0); beat = np.zeros(L)
    for at, g in ((.02, 1), (.30, .7), (1.62, 1), (1.90, .7)): h = thump(92, 48, .34, .085, .05, r); add(beat, h, n(at), g * 1.6); add(beat, overtones(h, 150, 420), n(at), g * 1.0)
    LOOP['stillness'] = bed / rms(bed) * .16 + beat * .42
    LOOP['rain'] = mkloop(hp(_raw('rainloop/3.ogg')[n(4):n(11)], 160, 1), 5.4, 1.2)
    LOOP['city'] = mkloop(flat(bp(_raw('sfx100v2/sfx100v2_loop_highway.ogg')[n(1):n(9)], 70, 1500, 1), .35, 1.0), 6.0, 1.5)
    L = n(2.4); t = np.arange(L) / SR; f = np.where(t < 1.2, 520 * 2 ** (t / 1.2 * 1.15), 520 * 2 ** ((2.4 - t) / 1.2 * 1.15)); f *= np.round(np.sum(f) / SR) / (np.sum(f) / SR)          # tow-truck wail; whole number of cycles
    ph = TAU * np.cumsum(f) / SR; s = np.tile(sat(np.sin(ph) + .4 * np.sin(2 * ph) + .3 * np.sin(3 * ph), 2.6), 3); LOOP['siren'] = (bp(s, 600, 3400, 1) + reson(s, 1500, 3, .5))[L:2 * L]
    for k, x in LOOP.items(): LOOP[k] = x / rms(x) * .16 if np.abs(x).max() / rms(x) * .16 < .92 else x / np.abs(x).max() * .92

def clips():
    if not O: crashes(); props(); booms(); driving(); ui(); extras(); loops()
    return O, LOOP
if __name__ == '__main__':
    import time; t0 = time.time(); a, b = clips(); print(len(a), 'clips', round(sum(map(len, a.values())) / SR, 1), 's;', len(b), 'loops', round(sum(map(len, b.values())) / SR, 1), 's; took', round(time.time() - t0, 1))
