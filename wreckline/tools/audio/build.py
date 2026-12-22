"""Builds every sound file of the game.

    python tools/audio/sources.py          once: fetch the CC0 recordings (needs py7zr)
    python tools/audio/music.py [track]    render the music stems (about a minute per track)
    python tools/audio/build.py            render engines and effects, encode everything, write src/audio/manifest.ts
    python tools/audio/build.py --music    only re-encode the music

Needs numpy, scipy, ffmpeg with libmp3lame; numba makes it many times faster.

MP3 and loops: encoders add silence at the front and decoders disagree about removing it. So
  - every file starts with a short click at PULSE seconds; the game finds it after decoding and knows the true offset;
  - every loop is stored with a lap-over before and after (its own end and its own start), so the loop points may sit
    anywhere inside the lap-over and the join is still perfect."""
import os, sys, json, pathlib, subprocess
import numpy as np
from dsp import *
ROOT = pathlib.Path(__file__).resolve().parents[2]; OUT = ROOT / 'public/assets/audio'; WORK = pathlib.Path(os.environ.get('WL_AUDIO_WORK', '/tmp/wreckline-audio-work'))
PULSE, LEAD, LAP, GAP = .05, .16, .035, .04

def head(ch=1):
    x = np.zeros(n(LEAD)); w = np.hanning(13); i = n(PULSE); x[i - 6:i + 7] = w * .9; return x if ch == 1 else np.stack([x] * ch, 1)
def lapped(x, lap=LAP):
    k = n(lap); return np.concatenate([x[-k:], x, x[:k]])
def encode(name, x, rate, ch=1, sr=44100, vbr=None, cut=None):
    wav = WORK / 'enc' / f'{name}.wav'; save(wav, x); OUT.mkdir(parents=True, exist_ok=True); mp3 = OUT / f'{name}.mp3'
    q = ['-abr', '1', '-b:a', f'{rate}k'] if vbr is None else ['-q:a', str(vbr)]
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(wav), '-ac', str(ch), '-ar', str(sr), '-c:a', 'libmp3lame', *q, '-compression_level', '0', *(['-cutoff', str(cut)] if cut else []), '-map_metadata', '-1', '-id3v2_version', '0', str(mp3)], check=True)
    return mp3.stat().st_size
def sprite(items):
    """items: [(name, mono array, is loop)] -> one long array and {name: (start, length)} in seconds, measured from the click"""
    parts = [head()]; pos = len(parts[0]); where = {}
    for name, x, loop in items:
        if loop: where[name] = (pos + n(LAP), len(x)); y = lapped(x)
        else: where[name] = (pos, len(x)); y = x
        y = np.concatenate([y, np.zeros(n(GAP))]); parts.append(y); pos += len(y)
    return np.concatenate(parts + [np.zeros(n(.06))]), {k: (round(a / SR - PULSE, 5), round(b / SR, 6)) for k, (a, b) in where.items()}

def build_sfx():
    import sfx, engines
    clips, loops = sfx.clips(); size = {}; man = {}
    low = [k for k in clips if k.rsplit('_', 1)[0] in ('thunder_near', 'thunder_far', 'collapse', 'crane_groan', 'explosion_big', 'explosion') or k in ('giant', 'magnet', 'powerdown', 'finish_lose', 'shockwave', 'chain_lost')]
    a, wa = sprite([(k, x, False) for k, x in clips.items() if k not in low]); size['sfx'] = encode('sfx', a, 56); b, wb = sprite([(k, clips[k], False) for k in low]); size['booms'] = encode('booms', b, 46, sr=32000)
    c, wc = sprite([(k, x, True) for k, x in loops.items()]); size['loops'] = encode('loops', c, 46, sr=32000)
    e = engines.render(); d, wd = sprite([(k, x * .2, True) for k, (x, _) in e.items()]); size['engines'] = encode('engines', d, 44, sr=32000)
    man['clips'] = {**{k: ['sfx', *v] for k, v in wa.items()}, **{k: ['booms', *v] for k, v in wb.items()}}; man['loops'] = {k: ['loops', *v] for k, v in wc.items()}; man['engines'] = {k: ['engines', *v, e[k][1]] for k, v in wd.items()}
    save(WORK / 'enc/_check_sfx.wav', a); return man, size
def build_music():
    from scipy.io import wavfile; man = {}; size = {}
    spec = dict(drums=(1, 52, 44100), bass=(1, 32, 24000), chords=(2, 48, 32000), lead=(2, 36, 32000))                       # the folder has to stay under 5 MB; each step down costs about half a dB of noise against the mask
    for nm, k, bars in (('menu', 8229, 16), ('roam', 9216, 16), ('race', 8348, 16), ('arena', 8727, 16)):
        if not (WORK / f'music/{nm}_drums.wav').exists(): print('no stems for', nm); continue
        man[nm] = dict(bpm=round(1152000 / k, 5), bars=bars, stems={})
        for st, (ch, rate, sr) in spec.items():
            x = wavfile.read(WORK / f'music/{nm}_{st}.wav')[1].astype(float)
            if ch == 1: x = x.mean(1)
            y = np.concatenate([head(ch), lapped(x, .08), np.zeros((n(.06),) + x.shape[1:])]); size[f'{nm}_{st}'] = encode(f'{nm}_{st}', y, rate, ch, sr); man[nm]['stems'][st] = [f'{nm}_{st}', round(LEAD + .08 - PULSE, 5), round(len(x) / SR, 7)]
    # free roam by day: the drums, bass and lead of "roam" under a brighter set of chords
    f = WORK / 'music/day_chords.wav'
    if f.exists() and 'roam' in man:
        ch, rate, sr = spec['chords']; x = wavfile.read(f)[1].astype(float); y = np.concatenate([head(ch), lapped(x, .08), np.zeros((n(.06), 2))]); size['roam_day_chords'] = encode('roam_day_chords', y, rate, ch, sr)
        man['roam_day'] = dict(bpm=man['roam']['bpm'], bars=16, stems={**man['roam']['stems'], 'chords': ['roam_day_chords', *man['roam']['stems']['chords'][1:]]})
    return man, size
def write(man):
    files = sorted({v[0] for g in ('clips', 'loops', 'engines') for v in man[g].values()} | {s[0] for m in man['music'].values() for s in m['stems'].values()}); T = ROOT / 'src/audio'
    ident = lambda f: 'u_' + f
    (T / 'files.ts').write_text('// Generated by tools/audio/build.py. Do not edit.\n' + ''.join(f"import {ident(f)} from '../../public/assets/audio/{f}.mp3?url';\n" for f in files) + 'export const FILES = { ' + ', '.join(f'{f}: {ident(f)}' for f in files) + ' };\nexport type FileId = keyof typeof FILES;\n')
    row = lambda v: '[' + ', '.join(f"'{q}'" if isinstance(q, str) else f'{q:g}' if isinstance(q, int) else repr(q) for q in v) + ']'
    def table(d):
        o = '{\n'; line = ' '
        for k, v in d.items():
            c = f' {k}: {row(v)},'
            if len(line) + len(c) > 190: o += line + '\n'; line = ' '
            line += c
        return o + line + '\n}'
    s = f"""// Generated by tools/audio/build.py. Do not edit.
import type {{ FileId }} from './files';
/** [file, start, length] in seconds. Starts are measured from the click at the head of each file (see build.py). */
export type Slice = [file: FileId, start: number, length: number, rpm?: number];
/** Where the click sits in a perfectly decoded file. */
export const PULSE = {PULSE};
export const CLIPS: Record<string, Slice> = {table(man['clips'])};
export const LOOPS: Record<string, Slice> = {table(man['loops'])};
/** Fourth number: the engine speed the loop was rendered at. */
export const ENGINES: Record<string, Slice> = {table(man['engines'])};
export type StemId = 'drums' | 'bass' | 'chords' | 'lead';
export interface TrackInfo {{ bpm: number; bars: number; stems: Record<StemId, Slice> }}
export const MUSIC: Record<string, TrackInfo> = {{
""" + ''.join(f"  {k}: {{ bpm: {m['bpm']}, bars: {m['bars']}, stems: {{ " + ', '.join(f'{a}: {row(b)}' for a, b in m['stems'].items()) + ' } },\n' for k, m in man['music'].items()) + '};\n'
    (T / 'manifest.ts').write_text(s)
if __name__ == '__main__':
    J = WORK / 'manifest.json'; man = json.loads(J.read_text()) if J.exists() else {}; sizes = {}
    if '--music' not in sys.argv: m, z = build_sfx(); man.update(m); sizes.update(z)
    man['music'], z = build_music(); sizes.update(z); J.parent.mkdir(parents=True, exist_ok=True); J.write_text(json.dumps(man)); write(man)
    tot = sum(f.stat().st_size for f in OUT.glob('*.mp3')); print(json.dumps(sizes, indent=0)); print(f'total {tot / 1e6:.3f} MB in {len(list(OUT.glob("*.mp3")))} files')
