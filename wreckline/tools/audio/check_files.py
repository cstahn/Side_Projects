"""Decodes the finished MP3 files the way two different decoders would (with and without trimming the encoder's silence),
finds the click like the game does, and checks every loop's join and every clip's start and end."""
import json, os, pathlib, subprocess, numpy as np
ROOT = pathlib.Path(__file__).resolve().parents[2]; OUT = ROOT / 'public/assets/audio'; WORK = pathlib.Path(os.environ.get('WL_AUDIO_WORK', '/tmp/wreckline-audio-work')); man = json.loads((WORK / 'manifest.json').read_text()); R = 48000; PULSE = .05
def dec(f, raw):
    b = subprocess.run(['ffmpeg', '-v', 'error', *(['-flags2', '+skip_manual'] if raw else []), '-i', str(OUT / f'{f}.mp3'), '-ac', '2', '-ar', str(R), '-f', 'f32le', '-'], capture_output=True, check=True).stdout; return np.frombuffer(b, np.float32).reshape(-1, 2)
def shift(x): i = int(np.argmax(np.abs(x[:int(R * .145), 0]))); return i / R - PULSE, abs(x[i, 0])
def seam(x, a, l):
    i, j = int(round(a * R)), int(round((a + l) * R)); d = np.abs(np.diff(x[i:j], axis=0)).max(1); return float(np.abs(x[j - 1] - x[i]).max() / (np.quantile(d, .999) + 1e-9)), float(np.sqrt(np.mean((x[i:i + 960] - x[j:j + 960]) ** 2)) / (np.sqrt(np.mean(x[i:j] ** 2)) + 1e-9))
loops = [(k, *v[:3]) for g in ('loops', 'engines') for k, v in man[g].items()] + [(f'{t}.{s}' + ('' if k == 'stems' else ' side'), *v) for t, m in man['music'].items() for k in ('stems', 'wide') for s, v in m[k].items()]
files = {l[1] for l in loops} | {v[0] for v in man['clips'].values()}; X = {}
for f in sorted(files):
    a, b = dec(f, False), dec(f, True); sa, sb = shift(a), shift(b); X[f] = (a, sa[0], b, sb[0]); print(f'{f:14s} trimmed: click {sa[1]:.2f} shift {sa[0] * 1000:6.2f} ms   untrimmed: click {sb[1]:.2f} shift {sb[0] * 1000:6.2f} ms   peak {np.abs(a).max():.2f}')
bad = 0; worst = [0, 0]
for k, f, a, l in loops:
    for w in (0, 2):
        x, s = X[f][w], X[f][w + 1]; q, r = seam(x, a + PULSE + s, l); worst = [max(worst[0], q), max(worst[1], r)]
        if q > 1.6 or r > .30: bad += 1; print('  JOIN?', k, 'trimmed' if w == 0 else 'untrimmed', f'step {q:.2f}  difference after the join {r:.2f}')
print(f'{len(loops)} loops x 2 decoders: worst step {worst[0]:.2f} (1 = as big as the sound itself makes), worst lap difference {worst[1]:.2f} of the level, {bad} to look at')
quiet = 0
for k, (f, a, l) in man['clips'].items():
    x, s = X[f][0], X[f][1]; i = int((a + PULSE + s) * R); y = np.abs(x[i:i + int(l * R)]).max(1); at = np.argmax(y > y.max() * .1) / R; before = np.abs(x[i - 480:i - 48]).max(); after = y[-48:].max()
    if at > .012 and not k.startswith(('whoosh', 'slowmo', 'crane', 'thunder_far', 'finish', 'applause', 'magnet', 'mayhem', 'debris', 'giant', 'explosion', 'collapse')): quiet += 1; print(f'  {k} starts {at * 1000:.0f} ms late')
    if before > .05 or after > .03: print(f'  {k} leaks: before {before:.3f} after {after:.3f}')
print(len(man['clips']), 'clips,', quiet, 'slow to start')
