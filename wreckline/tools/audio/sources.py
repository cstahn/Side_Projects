"""The CC0 recordings used as raw material, where they come from, and a loader. `python sources.py` downloads them.
Licence checked on each opengameart.org page on 2026-12-21: CC0."""
import os, sys, pathlib, subprocess, zipfile
CACHE = pathlib.Path(os.environ.get('WL_AUDIO_SRC', '/tmp/wreckline-audio-src'))
B = 'https://opengameart.org/sites/default/files/'
PACKS = {  # folder: (page, author, files)
    'metalwood100': ('100-cc0-metal-and-wood-sfx', 'rubberduck', ['100-CC0-wood-metal-SFX.zip']),
    'sfx100': ('100-cc0-sfx', 'rubberduck', ['100-CC0-SFX_0.zip']),
    'sfx100v2': ('100-cc0-sfx-2', 'rubberduck', ['sfx_100_v2.zip']),
    'breaking75': ('75-cc0-breaking-falling-hit-sfx', 'rubberduck', ['sfx_breaking_and_falling.zip']),
    'bang25': ('25-cc0-bang-firework-sfx', 'rubberduck', ['25-CC0-bang-sfx.zip']),
    'water40': ('40-cc0-water-splash-slime-sfx', 'rubberduck', ['water-splash-slime-sfx.zip']),
    'workshop68': ('68-workshop-sounds', 'bart', ['workshop.7z']),
    'castiron': ('33-metal-clang-sounds-cast-iron-pans', 'bart', ['cast_iron_clangs.7z']),
    'metal27': ('27-metal-audio-samples-sfx', 'blacklodgegames', ['27-Metal-Audio-Samples-blacklodgegames.com_.zip']),
    'glassbreak': ('glass-break', 'Till Behrend (submitted by TinyWorlds)', ['glass_breaking.wav']),
    'chunky': ('chunky-explosion', 'Joth', ['Chunky%20Explosion.mp3']),
    'expl4': ('explosions-4', 'EZduzziteh', ['explosion1_0.ogg', 'explosion3.ogg']),
    'crunch5': ('5-break-crunch-impacts', 'Independent.nu', ['independent_nu_ljudbank-break_crunch_impact.7z']),
    'wood35': ('35-wooden-crackshitsdestructions', 'Independent.nu', ['independent_nu_ljudbank-wood_crack_hit_destruction.7z']),
    'crash': ('crash-collision', 'qubodup', ['qubodup-crash.ogg']),
    'mechexp': ('mechanical-explosion', 'Spring Spring', ['mechanical_explosion.wav']),
    'rainloop': ('rain-loopable', 'Ylmir', ['Rain%20OGG.zip']),
    'rainthunder': ('rain-long-thunder', 'WuxiaScrub', ['rain-thunder.ogg']),
}
def path(rel):
    p = CACHE / rel
    if p.exists(): return p
    hits = list((CACHE / rel.split('/')[0]).rglob(rel.split('/')[-1])); assert hits, f'missing source {rel}: run python tools/audio/sources.py'
    return hits[0]
def fetch():
    for d, (page, who, files) in PACKS.items():
        out = CACHE / d
        if out.exists(): continue
        out.mkdir(parents=True)
        for f in files:
            tmp = CACHE / ('_' + d + '_' + f.replace('%20', '_')); subprocess.run(['curl', '-sSf', '-m', '300', '-o', str(tmp), B + f], check=True)
            if f.endswith('.zip'):
                with zipfile.ZipFile(tmp) as z:
                    for i in z.infolist():
                        nm = os.path.basename(i.filename)
                        if not i.is_dir() and nm.lower().endswith(('.wav', '.ogg', '.mp3', '.flac')) and not nm.startswith('._'): (out / nm).write_bytes(z.read(i))
            elif f.endswith('.7z'):
                import py7zr                                         # pip install py7zr
                with py7zr.SevenZipFile(tmp) as z: z.extract(path=out, targets=[x for x in z.getnames() if '..' not in x and not x.startswith('/')])
            else: (out / f.replace('%20', '_')).write_bytes(tmp.read_bytes())
            tmp.unlink()
        print('fetched', d)
if __name__ == '__main__': fetch()
