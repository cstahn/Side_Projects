"""Measures rendered stems: loudness, peak, loop seam, onset-vs-grid timing, chroma (is it in key?), and draws a sheet per track."""
import sys, os, pathlib, numpy as np
from scipy.io import wavfile
from dsp import *
import plots
W = pathlib.Path(os.environ.get('WL_AUDIO_WORK', '/tmp/wreckline-audio-work')) / 'music'
BPM = dict(race=1152000 / 8348, roam=1152000 / 9216, arena=1152000 / 8727, menu=1152000 / 8229); KEY = dict(race=(4, 'E minor'), roam=(9, 'A minor'), arena=(2, 'D minor'), menu=(2, 'D minor')); PC = 'C C# D D# E F F# G G# A A# B'.split()
def bands(x):
    P = np.abs(np.fft.rfft(x.mean(1))) ** 2; f = np.fft.rfftfreq(len(x), 1 / SR); return [10 * np.log10(P[(f >= a) & (f < c)].sum() / P.sum() + 1e-9) for a, c in [(20, 80), (80, 250), (250, 800), (800, 2500), (2500, 6000), (6000, 16000)]]
def seam(x):
    """biggest sample step across the loop point, against the 99.9th percentile step elsewhere"""
    d = np.abs(np.diff(x, axis=0)).max(1); return np.abs(x[0] - x[-1]).max() / (np.quantile(d, .999) + 1e-9)
def onsets(x):
    m = x.mean(1); h = 256; e = np.array([rms(m[i:i + 512]) for i in range(0, len(m) - 512, h)]); d = np.maximum(0, np.diff(np.log(e + 1e-3))); k = np.where((d[1:-1] > d[:-2]) & (d[1:-1] >= d[2:]) & (d[1:-1] > .35))[0] + 1; return (k + 1) * h / SR + 256 / SR
if __name__ == '__main__':
    for nm in sys.argv[1:] or ['menu', 'roam', 'race', 'arena']:
        st = {k: wavfile.read(W / f'{nm}_{k}.wav')[1].astype(float) for k in ('drums', 'bass', 'chords', 'lead')}; L = len(st['drums']); step = 60 / BPM[nm] / 4
        full = st['drums'] + st['bass'] + st['chords'] + st['lead'][:L]; full2 = st['drums'] + st['bass'] + st['chords'] + (st['lead'][L:] if len(st['lead']) > L else st['lead'])
        print(f'== {nm} {BPM[nm]:.2f} bpm, {L / SR:.3f} s, 48k samples {L / SR * 48000:.3f}')
        for k, x in list(st.items()) + [('MIX 1', full), ('MIX 2', full2)]:
            print(f'  {k:7s} LUFS {lufs(x):6.1f}  peak {np.abs(x).max():.2f}  seam {seam(x):.2f}  len/L {len(x) / L:.0f}  bands ' + ' '.join(f'{b:4.0f}' for b in bands(x)))
        on = onsets(st['drums']); err = (on / step + .5) % 1 - .5; print(f'  drum onsets {len(on)}, distance to 16th grid: median {np.median(np.abs(err)) * step * 1000:.1f} ms, 90% under {np.quantile(np.abs(err), .9) * step * 1000:.1f} ms (16th = {step * 1000:.0f} ms)')
        for k in ('bass', 'chords', 'lead'):
            m = st[k].mean(1); ch = np.zeros(12)
            for i in range(0, len(m) - 16384, 16384):
                P = np.abs(np.fft.rfft(m[i:i + 16384] * np.hanning(16384))); f = np.fft.rfftfreq(16384, 1 / SR); u = (f > 60) & (f < 1500); pc = np.round(12 * np.log2(f[u] / 440) + 69).astype(int) % 12; np.add.at(ch, pc, P[u] ** 2)
            ch /= ch.sum(); t = KEY[nm][0]; ins = sum(ch[(t + s) % 12] for s in (0, 2, 3, 5, 7, 8, 10)); print(f'  {k:7s} in {KEY[nm][1]}: {ins * 100:.0f}%  top ' + ' '.join(f'{PC[i]}{ch[i] * 100:.0f}' for i in np.argsort(-ch)[:7]))
        plots.sheet(W / f'{nm}.png', [(k, x if len(x) == L else x) for k, x in st.items()] + [('mix, lead half 1', full), ('mix, lead half 2', full2)], cols=2, nper=4096)
