"""Ears for the recordings of record.mjs: measures and draws them. python listen.py DIR [name ...]
For every scene: loudness (LUFS, as in ITU-R BS.1770), true peak, clipping, holes, clicks, the level of each part of the mix, how far each kind
of sound rises above what was playing just before it, the same again on a phone speaker (nothing useful below about 250 Hz), and a picture."""
import sys, json, pathlib, collections, numpy as np, matplotlib
matplotlib.use('Agg'); import matplotlib.pyplot as plt
from scipy import signal
from scipy.io import wavfile
R = 48000; NAMES = ['effects', 'engine', 'traffic', 'air', 'interface', 'music']; COL = ['#ff5a36', '#ffc21a', '#9a8cff', '#7fb5c8', '#ff4fc3', '#29d3a2']
K1 = ([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585]); K2 = ([1, -2, 1], [1, -1.99004745483398, .99007225036621])
def kw(x): return signal.lfilter(*K2, signal.lfilter(*K1, x, axis=0), axis=0)
PHONE = signal.butter(3, 260, 'high', fs=R, output='sos'); PEAK = signal.iirpeak(2300, .8, fs=R)
def phone(x):
    """roughly what a phone in landscape gives back: steep loss of bass, a little extra around 2 kHz, dull above 14 kHz"""
    y = signal.sosfilt(PHONE, x, axis=0); return signal.sosfilt(signal.butter(1, 14000, 'low', fs=R, output='sos'), y + .25 * signal.lfilter(*PEAK, y, axis=0), axis=0)
def power(y, win, hop):
    e = np.concatenate([[0], np.cumsum(np.sum(np.atleast_2d(y.T).T.reshape(len(y), -1) ** 2, 1))]); i = np.arange(0, len(y) - int(win * R), int(hop * R)); return (e[i + int(win * R)] - e[i]) / (win * R)
def lufs(p): return -.691 + 10 * np.log10(p + 1e-12)
def integrated(p):
    l = lufs(p); a = p[l > -70]
    if not len(a): return -99.
    b = a[lufs(a) > lufs(a.mean()) - 10]; return float(lufs(b.mean()))
def truepeak(x): return float(max(np.abs(signal.resample_poly(x[:, c], 4, 1)).max() for c in range(x.shape[1])))
def holes(x):
    """silent gaps of 3 to 400 ms inside sound"""
    q = np.abs(x).max(1) < 1.5e-4; d = np.flatnonzero(np.diff(np.r_[0, q.astype(int), 0])); g = [(a / R, (b - a) / R) for a, b in zip(d[::2], d[1::2]) if a > R * .5 and b < len(x) - R * .5]; return [(round(a, 2), round(l * 1000)) for a, l in g if .003 < l < .4]
def clicks(x, starts, floor=2e-4):
    """single samples that jump far out of what the sound around them does, away from the start of any effect"""
    d = np.abs(np.diff(x.mean(1), 3)); w = 480; n = len(d) // w; q = d[:n * w].reshape(n, w); top = q.max(1); base = np.quantile(q, .9, axis=1); lo = np.maximum(signal.medfilt(base, 9), floor); out = []
    for i in np.flatnonzero(top > lo * 14):
        t = (i * w + int(np.argmax(q[i]))) / R
        if not any(-.012 < t - s < .06 for s in starts): out.append((round(t, 3), round(float(top[i] / lo[i]))))
    return out
def rises(x, sounds, min_gap=.25):
    """dB by which the 150 ms after a sound's start exceed the 300 ms before it"""
    y = kw(x); e = np.concatenate([[0], np.cumsum(np.sum(y ** 2, 1))]); f = lambda a, b: (e[min(len(y), max(0, int(b * R)))] - e[min(len(y), max(0, int(a * R)))]) / max(1, int((b - a) * R)) + 1e-12; out = collections.defaultdict(list); last = -9
    for t, n in sounds:
        if t < .4 or t > len(y) / R - .3: continue
        out[n].append(10 * np.log10(f(t + .005, t + .155) / f(t - .3, t - .005)))
    return {k: (len(v), round(float(np.median(v)), 1), round(float(np.max(v)), 1)) for k, v in out.items()}
def bands(x, a=0, b=None):
    f, p = signal.welch(x.mean(1)[int(a * R):None if b is None else int(b * R)], R, nperseg=8192); E = [20, 60, 120, 250, 500, 1000, 2000, 4000, 8000, 16000]; t = p[(f > 20) & (f < 16000)].sum() + 1e-20; return [round(float(10 * np.log10(p[(f >= lo) & (f < hi)].sum() / t + 1e-9)), 1) for lo, hi in zip(E, E[1:])]
def spectro(ax, x, vmax=-20):
    f, t, s = signal.stft(x.mean(1), R, nperseg=2048, noverlap=2048 - 512); s = 20 * np.log10(np.abs(s) + 1e-7); fr = np.geomspace(40, 18000, 260); i = np.clip(np.searchsorted(f, fr), 1, len(f) - 1); st = max(1, s.shape[1] // 1800); ax.imshow(s[i][:, ::st], origin='lower', aspect='auto', extent=[0, len(x) / R, 0, 260], cmap='magma', vmin=-95, vmax=vmax)
    k = [50, 100, 200, 500, 1000, 2000, 5000, 10000]; ax.set_yticks([np.searchsorted(fr, v) for v in k]); ax.set_yticklabels([str(v) if v < 1000 else f'{v // 1000}k' for v in k], fontsize=7)
def report(f):
    x = wavfile.read(f)[1].astype(float) / 32768; j = json.loads(f.with_suffix('.json').read_text()) if f.with_suffix('.json').exists() else {}; S = j.get('sounds', []); sf = f.with_name(f.stem + '.stems.wav'); st = wavfile.read(sf)[1].astype(float) / 32768 * 4 if sf.exists() else None
    y = kw(x); M = lufs(power(y, .4, .1)); sh = lufs(power(y, 3, .1)); I = integrated(power(y, .4, .1)); ph = integrated(power(kw(phone(x)), .4, .1)); tp = truepeak(x); r = dict(name=f.stem, lufs=round(I, 1), loudest=round(float(M.max()), 1), quiet10=round(float(np.quantile(M, .1)), 1), phone=round(ph, 1), truepeak=round(tp, 3), over=int((np.abs(x) > .985).sum()), phone_max=round(float(lufs(power(kw(phone(x)), .4, .1)).max()), 1), steps=[round(float(v), 1) for v in np.quantile(M, [.1, .5, .95])], holes=holes(x)[:8], clicks=clicks(x, [s[0] for s in S])[:12] if st is None else {n: c for n, c in ((n, clicks(st[:, i:i + 1], [s[0] for s in S], 1e-3)[:9]) for i, n in enumerate(NAMES) if n != 'music') if c}, voices=j.get('voices'), limiter=j.get('squash'), stats=j.get('stats'), bands=bands(x), rises=rises(x, S), rises_phone=rises(phone(x), S))
    j['squash'] = j.get('squash') and round(j['squash'], 1)
    if st is not None: r['parts'] = {n: round(integrated(power(kw(st[:, i:i + 1]), .4, .1)), 1) for i, n in enumerate(NAMES)}
    if '--fast' in sys.argv: return r
    fig, a = plt.subplots(4, 1, figsize=(15, 9), gridspec_kw=dict(height_ratios=[1, 1.7, 3, .9]), sharex=True); T = len(x) / R
    q = x[:len(x) // 240 * 240].reshape(-1, 240, 2); a[0].fill_between(np.arange(len(q)) * 240 / R, q.min((1, 2)), q.max((1, 2)), color='#334'); a[0].set_ylim(-1, 1); a[0].set_title(f"{f.stem}   {r['lufs']} LUFS, loudest 0.4 s {r['loudest']}, on a phone {r['phone']}, true peak {r['truepeak']}, limiter {r['limiter']} dB, voices {r['voices']}", fontsize=10)
    if st is not None:
        for i, n in enumerate(NAMES): l = lufs(power(kw(st[:, i:i + 1]), .2, .05)); a[1].plot(np.arange(len(l)) * .05 + .1, np.where(l > -60, l, np.nan), color=COL[i], lw=1.1, label=n)
    a[1].plot(np.arange(len(M)) * .1 + .2, M, 'k', lw=1.8, label='mix'); a[1].set_ylim(-52, 0); a[1].grid(alpha=.3); a[1].legend(fontsize=7, ncol=7, loc='lower right'); a[1].set_ylabel('LUFS', fontsize=8)
    spectro(a[2], x); last = -9; row = 0
    for t, n in S:
        a[2].plot([t, t], [0, 6], color='w', lw=.6)
        if t - last < T / 90: row = (row + 1) % 7
        else: row = 0
        last = t; a[2].text(t, 256 - row * 9, n, fontsize=5, color='w', va='top')
    tr = j.get('trace', [])
    if tr: c = list(zip(*tr)); a[3].plot(c[0], np.array(c[1], float) / 90, label='speed /90', lw=1); a[3].plot(c[0], c[2], label='time scale', lw=1); a[3].plot(c[0], c[5], label='music energy', lw=1); a[3].plot(c[0], np.array(c[3], float) / 24, label='voices /24', lw=.7); a[3].plot(c[0], c[6], label='rpm', lw=.6)
    for b in j.get('buzz', []): a[3].plot([b[0]] * 2, [0, b[1] if isinstance(b[1], (int, float)) else .9], 'k', lw=1)
    if tr: a[3].legend(fontsize=6, ncol=6, loc='upper right')
    a[3].set_ylim(0, 1.25); a[3].set_xlim(0, T); fig.tight_layout(); fig.savefig(f.with_suffix('.png'), dpi=80); plt.close(fig); return r
if __name__ == '__main__':
    D = pathlib.Path(sys.argv[1]); out = []; want = [a for a in sys.argv[2:] if a[0] != '-']
    for f in sorted(D.glob('*.wav')):
        if f.stem.endswith('.stems') or want and f.stem not in want: continue
        r = report(f); out.append(r); print(f"{r['name']:24s} {r['lufs']:6.1f} LUFS  loudest {r['loudest']:6.1f}  quiet / middle / loud {r['steps']}  phone {r['phone']:6.1f} loudest {r['phone_max']}  true peak {r['truepeak']:.3f}  over {r['over']}  limiter {r['limiter']} voices {r['voices']} {r['stats']}\n    parts {r.get('parts')}\n    bands {r['bands']}  holes {r['holes']} clicks { {k: [(float(a), b) for a, b in v] for k, v in r['clicks'].items()} if isinstance(r['clicks'], dict) else r['clicks']}"); '--fast' in sys.argv or print('    rises above the mix, dB (count, median, best): ' + ', '.join(f'{k} {v[0]}x {v[1]}/{v[2]} phone {r["rises_phone"][k][1]}' for k, v in r['rises'].items()))
    (D / 'listen.json').write_text(json.dumps(out, indent=1, default=str))
