"""Contact sheets: waveform + log-frequency spectrogram + average spectrum for a set of named sounds."""
import numpy as np, matplotlib
matplotlib.use('Agg'); import matplotlib.pyplot as plt
from scipy import signal
SR = 44100
def spec(ax, x, fmin=30, fmax=18000, nper=2048, title='', sr=SR):
    if x.ndim == 2: x = x.mean(1)
    if len(x) < nper: x = np.pad(x, (0, nper - len(x)))
    f, t, S = signal.spectrogram(x, sr, nperseg=nper, noverlap=nper * 7 // 8 if len(x) < sr * 6 else nper // 2, mode='magnitude')
    S = 20 * np.log10(S + 1e-7); fi = np.geomspace(fmin, min(fmax, sr / 2.05), 180); ix = np.searchsorted(f, fi).clip(0, len(f) - 1)
    ax.imshow(S[ix], origin='lower', aspect='auto', extent=[0, len(x) / sr, 0, 180], cmap='magma', vmin=S.max() - 75, vmax=S.max())
    tk = [50, 100, 200, 500, 1000, 2000, 5000, 10000]; ax.set_yticks([np.searchsorted(fi, k) for k in tk if k < fi[-1]]); ax.set_yticklabels([str(k) if k < 1000 else f'{k//1000}k' for k in tk if k < fi[-1]], fontsize=5)
    ax.tick_params(axis='x', labelsize=5); ax.set_title(title, fontsize=7, pad=2)
def sheet(path, items, cols=5, wave=True, nper=1024):
    rows = -(-len(items) // cols); k = 2 if wave else 1
    fig, ax = plt.subplots(rows * k, cols, figsize=(cols * 2.7, rows * (2.6 if wave else 1.8)), squeeze=False, gridspec_kw=dict(height_ratios=([1, 2] if wave else [1]) * rows))
    for a in ax.flat: a.axis('off')
    for i, (name, x) in enumerate(items):
        r, c = divmod(i, cols)
        if wave:
            a = ax[r * 2][c]; a.axis('on'); y = x if x.ndim == 1 else x[:, 0]; st = max(1, len(y) // 4000); q = y[:len(y) // st * st].reshape(-1, st)
            a.fill_between(np.arange(len(q)) * st / SR, q.min(1), q.max(1), lw=.3); a.set_ylim(-1, 1); a.set_xlim(0, len(y) / SR); a.tick_params(labelsize=4); a.set_xticks([]); a.set_title(name, fontsize=7, pad=2)
            b = ax[r * 2 + 1][c]; b.axis('on'); spec(b, x, nper=nper)
        else: b = ax[r][c]; b.axis('on'); spec(b, x, title=name, nper=nper)
    fig.tight_layout(pad=.4); fig.savefig(path, dpi=105); plt.close(fig)
