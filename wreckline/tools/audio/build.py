"""Builds every sound file of the game.

    python tools/audio/sources.py          once: fetch the CC0 recordings (needs py7zr)
    python tools/audio/music.py [track]    render the music stems (about a minute per track)
    python tools/audio/build.py            render engines and effects, encode everything, write src/audio/manifest.ts
    python tools/audio/build.py --music    only re-encode the music
    python tools/audio/build.py --new      only the sounds of v0.4 (boom.py: made from noise and sines alone, needs no recordings); the rest stays as it is

Needs numpy, scipy, ffmpeg with libmp3lame; numba makes it many times faster.

MP3 and loops: encoders add silence at the front and decoders disagree about removing it. So
  - every file starts with a short click at PULSE seconds; the game finds it after decoding and knows the true offset;
  - every loop is stored with a lap-over before and after (its own end and its own start), so the loop points may sit
    anywhere inside the lap-over and the join is still perfect.

Many small files instead of four big ones: the browser unpacks a file as a whole, to 30 to 50 times its size, and a phone
kills a page that takes too much (docs/PHONE-v0.3.1.md). What is needed together lies together, see GROUPS; src/audio/plan.ts says when.
Chords and lead are stored as middle (left + right) / 2 and side (left - right) / 2: a phone with little memory plays the middle alone."""
import os, sys, json, pathlib, subprocess, re
import numpy as np
from dsp import *
ROOT = pathlib.Path(__file__).resolve().parents[2]; OUT = ROOT / 'public/assets/audio'; WORK = pathlib.Path(os.environ.get('WL_AUDIO_WORK', '/tmp/wreckline-audio-work'))
PULSE, LEAD, LAP, GAP = .05, .16, .035, .04
# file: names of clips ("wood" = every wood_1, wood_2 ...; "wood_1-3" = only these; loops too). hit4, street2 and boom2 are more variations of what the ones before have
GROUPS = dict(
    ui='ui_tap ui_back ui_open ui_error ui_move ui_buy ui_star score_tick chain_up chain_bank mayhem_cell mayhem_ready countdown go',
    prize='stamp lap finish_win finish_lose task_start task_win task_fail applause chain_lost',
    sfx='whoosh_near whoosh_slow slowmo_out boost_start land land_hard suspension backfire blowoff gear horn_a horn_b horn_truck eject',
    hit1='crash_small_1-3 crash_med_1-3 thud crunch_1-3 spark tyre_pop', hit2='crash_big_1-3 first_hit', hit3='glass_1-3 glass_big_1-2 debris_1-2 concrete_1-2 sign_clang_1-2',
    hit4='crash_small_4-5 crash_med_4-5 crash_big_4 crunch_4 glass_4 glass_big_3 debris_3 concrete_3 sign_clang_3',
    street1='wood_1-3 pole_1-2 bin_1-2 plastic_1-2 cardboard foliage', street2='wood_4 pole_3 bin_3 plastic_3 water_hydrant splash musicbox zap cable_snap',
    booms='explosion_1-2 explosion_big_1 collapse_1', boom2='explosion_3 explosion_big_2 collapse_2 crane_groan', thunder='thunder_near thunder_far',
    toys='powerup_get powerup_use powerdown magnet giant shockwave ball_hit parcel_tick parcel_boom', jobs='bowl alarm hook siren',
    loops='skid skid_low scrape boost turbo', air='wind road stillness city', rain='rain gale skid_wet')
# v0.4, boom.py. What a drive cannot do without: blast (also the first rocket), far (what is low and long), pedal. Asked for when they come near: fall (houses), parked (alarms and gas flames)
NEW = dict(blast='pop crack whoomp fuse arc firework whistle loaded', far='roll boom_far slump ball_roll', pedal='turbo_end turbo_dry crackle brake', fall='groan timber bricks sheet breach', parked='alarm_a alarm_b gasjet')
NEW_RATE = dict(blast=(32, 24000), far=(16, 16000), pedal=(28, 24000), fall=(32, 24000), parked=(24, 24000))     # kbit/s and rate; a phone unpacks at 22050 anyway
LOW = {'booms', 'boom2', 'thunder', 'loops', 'air', 'rain'}   # nothing above 12 kHz worth the bytes
FAR = {'electric_on0', 'electric_on1', 'diesel_on1', 'diesel_on3'}  # the street: small cars hum, big ones are diesels (engine.ts). Always needed, one file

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

def grouped(names, groups=GROUPS):
    """the groups with the real names. Everything must be in exactly one group"""
    out = {}; left = list(names)
    for g, l in groups.items():
        out[g] = []
        for w in l.split():
            m = re.fullmatch(r'(.+)_(\d)(?:-(\d))?', w); q = [f'{m[1]}_{i}' for i in range(int(m[2]), int(m[3] or m[2]) + 1)] if m and w not in names else [k for k in names if k == w or re.fullmatch(re.escape(w) + r'_\d', k)]
            assert q and all(k in left for k in q), (g, w, q); out[g] += q; left = [k for k in left if k not in q]
    assert not left, left; return out
def build_sfx():
    import sfx, engines
    clips, loops = sfx.clips(); size = {}; man = dict(clips={}, loops={}, engines={}); al = {**clips, **loops}
    for g, l in grouped(al).items():
        a, w = sprite([(k, al[k], k in loops) for k in l]); size[g] = encode(g, a, 46 if g in LOW else 52, sr=32000 if g in LOW else 44100)
        for k in l: man['loops' if k in loops else 'clips'][k] = [g, *w[k]]
    # engines: a car far away makes do with every other loop (engine.ts, lite), so those have a file of their own
    e = engines.render(); files = {}
    for k in e: v, q = k.rsplit('_', 1); files.setdefault('engines' if k in FAR else f'far_{v}' if q in ('on1', 'on3') else f'car_{v}', []).append(k)
    for f, l in sorted(files.items()):
        a, w = sprite([(k, e[k][0] * .2, True) for k in l]); size[f] = encode(f, a, 28, sr=24000)
        for k in l: man['engines'][k] = [f, *w[k], e[k][1]]
    return {g: {k: man[g][k] for k in o} for g, o in (('clips', clips), ('loops', loops), ('engines', e))}, size
def build_new():
    import boom
    clips, loops = boom.clips(); size = {}; man = dict(clips={}, loops={}); al = {**clips, **loops}
    for g, l in grouped(al, NEW).items():
        a, w = sprite([(k, al[k], k in loops) for k in l]); size[g] = encode(g, a, NEW_RATE[g][0], sr=NEW_RATE[g][1])
        for k in l: man['loops' if k in loops else 'clips'][k] = [g, *w[k]]
    return man, size
def read():
    """manifest.ts back as numbers, so that a part can be made anew without the rest"""
    s = (ROOT / 'src/audio/manifest.ts').read_text(); man = {}
    for g, n in (('clips', 'CLIPS'), ('loops', 'LOOPS'), ('engines', 'ENGINES'), ('music', 'MUSIC')): b = re.search(r'export const ' + n + r':.*?= (\{.*?\n\});', s, re.S)[1]; man[g] = json.loads(re.sub(r',(\s*[}\]])', r'\1', re.sub(r'(\w+):', r'"\1":', b).replace("'", '"')))
    return man
def build_music():
    from scipy.io import wavfile; man = {}; size = {}
    spec = dict(drums=(46, 32000), bass=(32, 24000), chords=(32, 24000), lead=(28, 24000)); side = dict(chords=(16, 16000), lead=(8, 16000))      # the folder has to stay under 5 MB: v0.4 took 66 KB from the drums (52 kbit/s at 44.1 kHz before): at 32 kHz they have no more noise in them, only the air above 12 kHz is gone
    def enc(f, x, rate, sr): y = np.concatenate([head(), lapped(x, .08), np.zeros(n(.06))]); size[f] = encode(f, y, rate, 1, sr, cut=12500 if sr == 32000 else None); return [f, round(LEAD + .08 - PULSE, 5), round(len(x) / SR, 7)]
    def stem(f, wav, st, m):
        x = wavfile.read(WORK / f'music/{wav}.wav')[1].astype(float); m['stems'][st] = enc(f, x.mean(1), *spec[st])
        if st in side: S = (x[:, 0] - x[:, 1]) / 2; m['wide'][st] = enc(f + '_side', S, *side[st]); m['alone'][st] = round(float(np.sqrt(1 + (S ** 2).mean() / (x.mean(1) ** 2).mean())), 3)
    for nm, k, bars in (('menu', 8229, 16), ('roam', 9216, 16), ('race', 8348, 16), ('arena', 8727, 16)):
        if not (WORK / f'music/{nm}_drums.wav').exists(): print('no stems for', nm); continue
        man[nm] = dict(bpm=round(1152000 / k, 5), bars=bars, stems={}, wide={}, alone={})
        for st in spec: stem(f'{nm}_{st}', f'{nm}_{st}', st, man[nm])
    # free roam by day: the drums, bass and lead of "roam" under a brighter set of chords
    if (WORK / 'music/day_chords.wav').exists() and 'roam' in man:
        r = man['roam']; d = man['roam_day'] = dict(bpm=r['bpm'], bars=16, **{k: dict(r[k]) for k in ('stems', 'wide', 'alone')}); stem('roam_day_chords', 'day_chords', 'chords', d)
    return man, size
def write(man):
    files = sorted({v[0] for g in ('clips', 'loops', 'engines') for v in man[g].values()} | {s[0] for m in man['music'].values() for k in ('stems', 'wide') for s in m[k].values()}); T = ROOT / 'src/audio'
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
/** stems: the middle of each part, mono. wide: what makes chords and lead stereo, left = middle + side, right = middle - side. alone: how much louder the middle must be when it plays without its side. */
export interface TrackInfo {{ bpm: number; bars: number; stems: Record<StemId, Slice>; wide: Partial<Record<StemId, Slice>>; alone: Partial<Record<StemId, number>> }}
export const MUSIC: Record<string, TrackInfo> = {{
""" + ''.join(f"  {k}: {{ bpm: {m['bpm']}, bars: {m['bars']}, stems: {{ " + ', '.join(f'{a}: {row(b)}' for a, b in m['stems'].items()) + ' }, wide: { ' + ', '.join(f'{a}: {row(b)}' for a, b in m['wide'].items()) + ' }, alone: { ' + ', '.join(f'{a}: {b}' for a, b in m['alone'].items()) + ' } },\n' for k, m in man['music'].items()) + '};\n'
    (T / 'manifest.ts').write_text(s)
if __name__ == '__main__':
    J = WORK / 'manifest.json'; new = '--new' in sys.argv; man = read() if new else json.loads(J.read_text()) if J.exists() else {}; sizes = {}
    if '--music' not in sys.argv and not new: m, z = build_sfx(); man.update(m); sizes.update(z)
    if '--music' not in sys.argv:
        m, z = build_new(); sizes.update(z)
        for g in m: man[g] = {**{k: v for k, v in man[g].items() if v[0] not in NEW}, **m[g]}
    if not new: man['music'], z = build_music(); sizes.update(z)
    J.parent.mkdir(parents=True, exist_ok=True); J.write_text(json.dumps(man)); write(man)
    tot = sum(f.stat().st_size for f in OUT.glob('*.mp3')); print(json.dumps(sizes, indent=0)); print(f'total {tot / 1e6:.3f} MB in {len(list(OUT.glob("*.mp3")))} files')
