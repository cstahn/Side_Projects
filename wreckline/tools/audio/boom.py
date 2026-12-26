"""Sounds of v0.4, made from nothing but noise and sines (no recordings): blasts by size and distance, fireworks, what burns and hisses, alarms, falling houses, the pedals.
Made at 44.1 kHz, kept at 24 kHz (what a phone unpacks anyway) or 16 kHz (`far`). A phone gives back nothing under 250 Hz, so every low sound carries its own overtones.
clips() gives {name: array}, loops() the ones that go round. Same seeds, same sounds."""
import numpy as np
from dsp import *
from sfx import blast, crumple, finish, level, mkloop, modal, overtones, rumble, thump, flat
O = {}
def out(name, x): O[name] = x
def var(name, fs): [out(f'{name}_{i + 1}', x) for i, x in enumerate(fs)]
def slaps(x, *at):
    """the fronts across the street answer, duller every time"""
    y = x.copy()
    for d, g in at: k = n(d); y[k:] += lp(x, 3200 - 2600 * min(d, .8), 1)[:len(x) - k] * g
    return y
def snap(L, r, tau, at=0.0, hi=9000, lo=500): k = n(tau * 9); y = np.zeros(n(L)); add(y, hp(lp(noise(k, r), hi, 1), lo, 1) * exp_env(k, tau), n(at)); return y
def grains(L, r, cnt, t0, spread, lo, hi, tau=(.001, .004), q=0, cut=9000):
    """many small knocks: q = 0 dry pops, more = they ring (stone, tiles, wood)"""
    y = np.zeros(n(L))
    for _ in range(cnt):
        at = min(L * .94, t0 + r.exponential(spread)); f = np.exp(r.uniform(np.log(lo), np.log(hi))); k = n(.09 if q else .02); e = noise(k, r) * exp_env(k, r.uniform(*tau))
        s = modal(f * np.array([1, 1.59, 2.41, 3.3]), q / f * np.array([1, .7, .5, .35]), np.array([1, .7, .45, .25]), e) if q else bp(e, f * .5, min(f * 1.8, cut), 1)
        add(y, s / (np.abs(s).max() + 1e-9), n(at), r.uniform(.15, 1) ** 1.6 * np.exp(-(at - t0) / (spread * 3)))
    return level(y, -14)
def flick(k, r, hz, amt):
    """fire is never even"""
    w = lp(noise(k, r), hz, 1); return 1 + amt * np.clip(w / rms(w), -1.5, 1.7) * .6

# ------------------------------------------------------------------ blasts
def blasts():
    v = []
    for i in range(2):                                           # S, a gas bottle, a transformer: dry and quick
        r = rng(4000 + i); L = .52; t = thump(300 - 40 * i, 92, L, .055, .4, r); v.append(finish(slaps(mix(n(L), (level(snap(L, r, .0025)), 0, .6), (t, 0, 1.0), (overtones(t, 230, 900), 0, .7), (blast(.4, r, .07, 5200 - 700 * i, 330), .002, .85), (grains(L, r, 12, .07, .1, 700, 4200), 0, .3)), (.085, .22), (.16, .12)), b=.2, drive=1.5, target=-10.5, low=60))
    var('pop', v)
    v = []
    for i in range(2):                                           # the tear in front of a bang close by. Nothing low: that is the job of the body behind it
        r = rng(4010 + i); L = .40; x = snap(L, r, .004, 0, 8000, 600) * 1.5 + snap(L, r, .005, .009 + .004 * i, 7000, 600) * .85 + snap(L, r, .011, .021, 5200, 500) * .4 + snap(L, r, .035, .03, 3000, 400) * .13
        v.append(finish(slaps(level(x), (.047, .28), (.092 + .02 * i, .2), (.17, .1)), b=.16, drive=1.4, target=-12, low=330))
    var('crack', v)
    r = rng(4020); L = .78; k = n(L); f = expseg(k, [(0, 150), (.09, 1050), (.3, 420), (L, 130)]); x = level(svf(noise(k, r), f, .9) * seg(k, [(0, 0), (.055, 1), (.16, .75), (L, 0)]) * flick(k, r, 24, .5)); t = level(osc(expseg(k, [(0, 60), (.07, 104), (.5, 46)])) * seg(k, [(0, 0), (.06, 1), (.55, .12), (L, 0)]))
    out('whoomp', finish(mix(k, (x, 0, 1.0), (t, 0, .8), (overtones(t, 210, 700), 0, .75)), a=.004, b=.25, drive=1.4, target=-10.5, low=55))  # petrol takes fire: soft in front, all belly
    r = rng(4030); L = .92; k = n(L); u = np.arange(k) / k; h = svf(noise(k, r), 1500 * 3.4 ** u, 1.1 + .8 * u, 'band'); sp = np.zeros(k); t = 0.0
    while t < L - .03: add(sp, bp(noise(n(.005), r), 1500, 6500, 1) * exp_env(n(.005), .0012), n(t), r.uniform(.2, 1)); t += r.exponential(.035 - .026 * t / L)
    out('fuse', finish(lp(mix(k, (level(h), 0, .9), (level(sp), 0, .4)), 7500, 1) * (.16 + .84 * u ** 1.7) * flick(k, r, 30, .25), a=.05, b=.03, drive=1.1, target=-14, low=500))
    v = []
    for i in range(2):                                           # from pole to pole: a mains buzz torn to pieces
        r = rng(4040 + i); L = .44; k = n(L); f = 100 * (1 + .1 * i); gate = np.interp(np.arange(k) / SR, np.linspace(0, L, 15), np.r_[1, r.choice([.15, .5, 1], 13, p=[.3, .3, .4]), 0]); saw = 2 * ((np.arange(k) * f / SR) % 1) - 1; e = noise(k, r) * np.maximum(0, saw) ** 3
        v.append(finish(lp(mix(k, (level(hp(e, 1300)), 0, .8), (level(bp(sat(saw * 3, 2), 320, 2600, 1)), 0, .5)), 6500, 1) * gate, b=.06, drive=1.2, target=-13, low=220))
    var('arc', v)

def far():
    r = rng(4100); L = 3.5; k = n(L); g = np.zeros(k)          # XL: what rolls away through the streets after the bang, one block after the other
    for j, (at, d, a, hi) in enumerate(((0, .9, 1, 620), (.42, .9, .8, 500), (.95, 1.0, .62, 420), (1.55, 1.1, .45, 340), (2.2, 1.2, .3, 280))): m = n(d); add(g, bp(noise(m, r), 60, hi, 1) * np.hanning(m) ** .8, n(at), a)
    low = rumble(L, r, 38, 130, 1.1, .12); out('roll', finish(lp(mix(k, (level(g), 0, 1.0), (low, 0, .7), (overtones(low, 230, 620), 0, .8)) * flick(k, r, 5, .4), 850, 1), a=.08, b=1.5, drive=1.5, target=-11, low=45))
    r = rng(4110); L = 1.8; k = n(L); t = thump(88, 38, L, .28, 0, r); out('boom_far', finish(slaps(mix(k, (t, 0, 1.0), (overtones(t, 210, 620), 0, 1.3), (level(bp(noise(k, r), 70, 420, 1) * ad(k, .02, .3)), 0, .9)), (.21, .4), (.47, .25), (.8, .12)), a=.012, b=.8, drive=1.4, target=-10.5, low=45))
    r = rng(4120); L = 1.25; k = n(L); t = thump(96, 33, L, .24, .15, r); out('slump', finish(slaps(mix(k, (t, 0, 1.0), (overtones(t, 230, 800), 0, 1.5), (rumble(L, r, 90, 480, .3, .01), 0, .9), (grains(L, r, 16, .06, .2, 300, 1500, q=9), 0, .3)), (.13, .25)), b=.5, drive=1.7, target=-10, low=45))  # the last thump of a house

# ------------------------------------------------------------------ fireworks and the button
def arms():
    r = rng(4200); L = .95; k = n(L); u = np.arange(k) / k; f = 780 * 3.3 ** (u ** .7) * (1 + .012 * np.sin(TAU * 27 * u * L) * u); w = osc(f) + .3 * osc(f * 2.01) + .1 * osc(f * 3); fizz = svf(noise(k, r), 1700 + 2600 * u, .8, 'band')
    out('whistle', finish(lp(mix(k, (level(w * seg(k, [(0, 0), (.05, .7), (.35, 1), (L, .1)])), 0, .6), (level(fizz * seg(k, [(0, 1), (.12, .55), (L, .1)])), 0, .75), (snap(L, r, .012, 0, 3000, 200), 0, .6)), 7000, 1), b=.22, drive=1.1, target=-13, low=260))
    v = []
    for i in range(2):                                           # NOISE COMPLAINT: a round bang and a shower of crackle
        r = rng(4210 + i); L = 1.2; t = thump(210 + 30 * i, 66, .5, .09, .3, r); g = grains(L, r, 95, .16, .27, 1500, 6000, (.0008, .0022)); v.append(finish(slaps(mix(n(L), (level(snap(L, r, .003, 0, 6500, 400)), 0, .5), (t, 0, 1.0), (overtones(t, 220, 850), 0, .8), (blast(.5, r, .09, 4200, 260), .002, .85), (g, 0, .62 + .1 * i)), (.1, .2), (.19, .12)), b=.4, drive=1.5, target=-10.5, low=60))
    var('firework', v)
    r = rng(4220); L = .14; x = np.zeros(n(L))                 # cardboard and a latch: tick-tock
    for at, f, a in ((0, 1150, .7), (.052, 780, 1)): add(x, modal(np.array([f, f * 1.71, f * 2.6]), np.array([.012, .008, .005]), np.array([1, .6, .4]), np.r_[noise(30, r), np.zeros(n(.07) - 30)]), n(at), a)
    out('loaded', finish(x, b=.03, target=-14, low=300))
def alarms():
    """two cars, two characters, each a phrase that goes round: the first one complains, the second one is surprised"""
    L = 1.0; k = n(L); f = np.where((np.arange(k) / SR * 4 % 2) < 1, 640., 512.); ph = TAU * np.cumsum(f) / SR; a = sat(np.sin(ph) + .45 * np.sin(3 * ph) + .2 * np.sin(5 * ph), 1.6); e = np.interp((np.arange(k) / SR * 4) % 1, [0, .03, .9, 1], [0, 1, 1, 0])
    LP['alarm_a'] = bp(a * e, 420, 2600, 1)
    L = 1.2; k = n(L); y = np.zeros(k)
    for j in range(3): m = n(.17); g = osc(expseg(m, [(0, 760), (.17, 1520)])); add(y, sat(g + .3 * osc(expseg(m, [(0, 1520), (.17, 3040)])), 1.5) * np.interp(np.arange(m) / m, [0, .08, .8, 1], [0, 1, 1, 0]), n(.02 + .24 * j))
    LP['alarm_b'] = lp(y, 3200, 1)

# ------------------------------------------------------------------ houses
def houses():
    r = rng(4300); L = 1.45; k = n(L); t = np.arange(k) / SR; f = np.interp(t, np.linspace(0, L, 9), r.uniform(.8, 1.3, 9)) * 58 * expseg(k, [(0, 1.3), (L, .75)]); saw = 2 * ((np.cumsum(f) / SR) % 1) - 1; am = np.clip(np.interp(t, np.linspace(0, L, 13), r.uniform(-.1, 1, 13)), 0, 1); e = sat(saw * am, 2.2) + .06 * noise(k, r) * am
    g = sum(reson(e, a, 16, b) for a, b in ((171, 1), (287, 1), (432, .9), (655, .7), (980, .5), (1500, .3))); out('groan', finish(mix(k, (level(g), 0, 1.0), (level(lp(e, 300)), 0, .4), (grains(L, r, 14, .3, .5, 350, 1700, q=10), 0, .3)) * seg(k, [(0, 0), (.06, 1), (1.1, .9), (L, 0)]), a=.02, b=.3, drive=1.4, target=-11, low=70))
    r = rng(4310); L = 1.35; k = n(L); e = np.zeros(k); t = .0; gap = .034                                                                  # a beam creaks, faster and faster, and gives way
    while t < .46: e[n(t)] += r.uniform(.5, 1); t += gap * r.uniform(.8, 1.2); gap *= .93
    cr = modal(np.array([310, 520, 870, 1330, 2100]), np.array([.03, .024, .016, .01, .006]), np.array([1, .9, .8, .5, .3]), lp(e, 5000, 1)) * seg(k, [(0, .3), (.45, 1), (L, 1)]); br = mix(k, (level(snap(L, r, .005, .47, 6000, 300)), 0, .9), (level(snap(L, r, .009, .53, 4000, 250)), 0, .6), (thump(230, 90, .3, .05, .3, r), .47, .8))
    out('timber', finish(slaps(mix(k, (level(cr), 0, .55), (br, 0, 1.0), (grains(L, r, 34, .5, .17, 380, 2300, (.001, .003), q=11), 0, .8)), (.1, .15)), b=.35, drive=1.35, target=-10.5, low=80))
    v = []
    for i in range(2):                                           # a wall of bricks lets go
        r = rng(4320 + i); L = 1.25; k = n(L); v.append(finish(mix(k, (thump(150, 60, .35, .07, .5, r), 0, .7), (blast(.8, r, .16, 2600, 260, .006), 0, .7), (grains(L, r, 70, .02, .2 + .05 * i, 420, 2600, (.0006, .002), q=8), 0, 1.1), (grains(L, r, 9, .1, .25, 190, 420, (.002, .004), q=9), 0, .8)), b=.4, drive=1.5, target=-10.5, low=70))
    var('bricks', v)
    r = rng(4330); L = 1.3; k = n(L); t = np.arange(k) / SR; m = np.sort(r.uniform(150, 2400, 22)); wob = 1 + .03 * np.sin(TAU * (6.5 * t - 1.6 * t * t)) * np.exp(-t / .7); s = sum(np.sin(TAU * f * np.cumsum(wob) / SR + r.uniform(0, 6)) * np.exp(-t / (.42 * (300 / f) ** .4)) * (300 / f) ** .35 for f in m); s2 = np.zeros(k); add(s2, s, n(.34), .6); fl = 1 + .5 * np.sin(TAU * (8 * t - 1.8 * t * t))
    out('sheet', finish(lp(mix(k, (level((s + s2) * fl), 0, .8), (crumple(1.1, r, 120, .7, .25), 0, .55), (thump(180, 75, .3, .06, .5, r), 0, .6), (thump(150, 70, .3, .05, .3, r), .34, .4)), 6500, 1), b=.4, drive=1.35, target=-11, low=90))  # corrugated iron: it wobbles before it lies down
    r = rng(4340); L = .8; k = n(L); t = thump(190, 62, .4, .07, .6, r); out('breach', finish(slaps(mix(k, (t, 0, 1.0), (overtones(t, 220, 850), 0, .8), (level(snap(L, r, .006, 0, 5000, 300)), 0, .5), (blast(.5, r, .1, 3400, 420, .003), 0, .8), (grains(L, r, 26, .05, .15, 450, 2400, (.0006, .002), q=7), 0, .7)), (.09, .15)), b=.3, drive=1.6, target=-10, low=60))  # a hole in a wall

# ------------------------------------------------------------------ the pedals
def pedals():
    r = rng(4400); L = .6; k = n(L); f = expseg(k, [(0, 2400), (.12, 1100), (L, 240)]); out('turbo_end', finish(mix(k, (level(svf(noise(k, r), f, .8) * ad(k, .004, .15) * flick(k, r, 26, .8)), 0, 1.0), (thump(170, 70, .3, .05, .1, r), 0, .35), (level(snap(L, r, .012, .16, 1700, 180)), 0, .22), (level(snap(L, r, .012, .27, 1400, 180)), 0, .14)), a=.004, b=.2, drive=1.2, target=-13, low=110))
    r = rng(4410); L = .5; k = n(L); x = np.zeros(k)                                                                                        # nothing left: two coughs, the second one lower
    for at, a, f0 in ((0, 1, 330), (.15, .8, 235)): m = n(.16); q = osc(expseg(m, [(0, f0), (.16, f0 * .62)])); add(x, sat(q + .5 * osc(expseg(m, [(0, f0 * 2), (.16, f0 * 1.24)])), 1.6) * ad(m, .006, .05) * .5 + lp(noise(m, r), 1900, 1) * ad(m, .004, .035) * .5, n(at), a)
    out('turbo_dry', finish(x, b=.12, drive=1.2, target=-13, low=150))
    v = []
    for i in range(2):                                           # gas away: petrol that burns in the pipe. Soft pops, no shots
        r = rng(4420 + i); L = .72; x = np.zeros(n(L)); t = .01
        while t < L - .12: m = n(.09); e = np.r_[noise(n(.007), r) * np.hanning(n(.007)), np.zeros(m - n(.007))]; add(x, modal(np.array([190, 320, 560, 900, 1500]) * r.uniform(.9, 1.1), np.array([.02, .018, .012, .007, .004]), np.array([1, 1, .9, .6, .3]), e), n(t), r.uniform(.25, 1) * np.exp(-t / .5)); t += r.exponential(.045) + .02
        v.append(finish(lp(x, 3000, 1), b=.12, drive=1.5, target=-13, low=100))
    var('crackle', v)

LP = {}
def goes_round():
    alarms(); r = rng(4500); N = n(1.8); w = noise(N, r); jet = bp(w, 500, 4200, 1); low = bp(noise(N, r), 90, 420, 1); LP['gasjet'] = mkloop((jet / rms(jet) * .75 + low / rms(low) * .7) * flick(N, r, 22, .45), 1.25, .4)
    N = n(1.8); w = noise(N, r); a, b, c = bp(w, 240, 820, 1), bp(w, 1500, 4200, 1), reson(w, 540, 7); LP['brake'] = mkloop(flat((a / rms(a) * .8 + b / rms(b) * .22 + c / rms(c) * .35) * flick(N, r, 14, .22), .2, .5), 1.25, .4)                 # pads on discs and rubber that takes the load
    L = n(1.2); y = np.zeros(2 * L)                            # a ball as wide as a car on tarmac: it hums and its three holes go round
    for j in range(8): add(y, thump(118, 62, .16, .03, .15, r), n(.15 * j * 2 if j < 8 else 0), 1 if j % 4 == 0 else .55)
    N = n(1.7); w = noise(N, r); hum_ = mkloop(flat(bp(w, 80, 460, 1) + reson(w, 215, 6, .8) + reson(w, 345, 6, .5), .3, .7), 1.2, .4); k = y[:L] + y[L:]; k = lp(k, 1500, 1); LP['ball_roll'] = hum_ / rms(hum_) + (k + overtones(k, 200, 700) * .7) / rms(k) * .55
def clips():
    if not O:
        blasts(); far(); arms(); houses(); pedals(); goes_round()
        for k, x in LP.items(): x = x / rms(x) * .16; LP[k] = x if np.abs(x).max() < .92 else x / np.abs(x).max() * .92
    return O, LP
