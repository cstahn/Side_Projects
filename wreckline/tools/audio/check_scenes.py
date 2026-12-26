"""Reads the WAV files from render.mjs and draws / measures them. python check_scenes.py DIR [name ...]"""
import sys, json, pathlib, numpy as np, matplotlib
matplotlib.use('Agg'); import matplotlib.pyplot as plt
from scipy.io import wavfile
from plots import spec
D = pathlib.Path(sys.argv[1]); R = 48000
def st(x, win=.4, hop=.1):
    """loudness over time, dB RMS of the K-weighted-ish signal"""
    from scipy import signal
    y = signal.sosfilt(signal.butter(2, 100, 'high', fs=R, output='sos'), x, axis=0); w = int(win * R); h = int(hop * R); return np.array([10 * np.log10(np.mean(y[i:i + w] ** 2) * 2 + 1e-9) for i in range(0, len(y) - w, h)])
for f in sorted(D.glob('*.wav')):
    if len(sys.argv) > 2 and f.stem not in sys.argv[2:]: continue
    x = wavfile.read(f)[1].astype(float) / 32768; L = st(x); j = json.loads(f.with_suffix('.json').read_text()); d = np.abs(np.diff(x, axis=0)).max(1); pk = np.abs(x).max()
    fig, a = plt.subplots(3, 1, figsize=(13, 7), gridspec_kw=dict(height_ratios=[1, 1, 3])); q = x[:len(x) // 200 * 200, 0].reshape(-1, 200); a[0].fill_between(np.arange(len(q)) * 200 / R, q.min(1), q.max(1)); a[0].set_xlim(0, len(x) / R); a[0].set_ylim(-1, 1)
    a[1].plot(np.arange(len(L)) * .1 + .2, L); a[1].set_xlim(0, len(x) / R); a[1].set_ylim(max(-70, L.min() - 3), max(-5, L.max() + 3)); a[1].grid(alpha=.3)
    if 'trace' in j: T = np.array(j['trace']); b = a[1].twinx(); b.plot(T[:, 0], T[:, 1], 'r', lw=.8); b.plot(T[:, 0], T[:, 3] / 6, 'g', lw=.6); b.set_ylim(0, 1.1)
    spec(a[2], x, nper=4096, sr=R); a[0].set_title(f.stem, fontsize=9); fig.tight_layout(); fig.savefig(D / (f.stem + '.png'), dpi=75); plt.close(fig)
    print(f'{f.stem:22s} peak {pk:.3f} clipped {int((np.abs(x) > .985).sum())} loudest {L.max():.1f} median {np.median(L):.1f} quietest {L.min():.1f} dB  voices {j.get("voices")} limiter {j.get("squash", 0):.1f} dB {j.get("stats", "")} mem {j.get("memory", 0) / 1e6:.0f} MB {j.get("failed", "")} {j.get("state")}')
