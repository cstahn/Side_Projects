"""CC0 source material from Poly Haven and ambientCG: what is used, where it comes from, how it is read.

    /opt/bvenv/bin/python -I tools/textures/scans.py             downloads what is missing into the cache
    /opt/bvenv/bin/python -I tools/textures/scans.py --credits   one credit row per source, with the author from the site's own API

The files stay in the cache ($WLTEX_CACHE, default the temp folder) and are never shipped as they are."""
import io, json, os, sys, tempfile, zipfile
import numpy as np
from PIL import Image

CACHE = os.environ.get('WLTEX_CACHE') or os.path.join(tempfile.gettempdir(), 'wreckline-textures')
DL = CACHE + '/scans/'
# name: (metres the picture covers, what it is used for). ph_ = Poly Haven, ac_ = ambientCG (its sizes are measured from known things in the picture)
SCANS = {
 'ph_asphalt_pit_lane': (2.0, 'asphalt, asphaltNew: aggregate'), 'ph_clean_asphalt': (2.1, 'asphalt, asphaltNew'), 'ph_aerial_asphalt_01': (30.0, 'asphalt: large wear'),
 'ph_concrete_floor_worn_001': (3.0, 'pavement, curtain: stone'), 'ph_concrete_pavement': (1.8, 'pavement'), 'ph_concrete_wall_008': (2.7, 'concrete'),
 'ph_red_brick_03': (1.0, 'brick, warehouse'), 'ph_cliff_side': (1.8, 'rock'), 'ph_dry_riverbed_rock': (2.0, 'rock'), 'ph_rock_face_03': (2.7, 'rock'),
 'ph_dense_sand': (1.8, 'sand'), 'ph_dry_ground_rocks': (4.0, 'sand'), 'ph_gravelly_sand': (2.5, 'sand'), 'ph_mud_cracked_dry_03': (1.5, 'sand: dry cracks'),
 'ac_Grass004': (1.5, 'grass'), 'ph_withered_grass': (2.0, 'grass'), 'ph_leafy_grass': (2.0, 'grass'), 'ph_wood_planks_grey': (1.5, 'planks'),
 'ph_brown_planks_03': (1.0, 'planks'), 'ph_wooden_planks': (2.0, 'boardwalk'), 'ph_green_rough_planks': (1.5, 'planks: old paint'),
 'ph_gravel_floor_02': (2.0, 'roof, gravel'), 'ph_rocks_ground_01': (2.0, 'gravel'), 'ph_rusty_metal_02': (1.0, 'corrugated, container: rust'),
 'ph_metal_plate_02': (2.0, 'metalPanel, tread'), 'ph_blue_metal_plate': (2.5, 'container, hazard: worn paint'), 'ph_white_stucco': (2.0, 'plaster'),
 'ph_white_stucco_02': (1.8, 'stone'), 'ph_sandstone_blocks_04': (3.0, 'stone'), 'ph_painted_plaster_wall': (2.0, 'plaster'),
 'ph_cobblestone_floor_08': (2.0, 'boardwalk: cobbles'), 'ac_GraffitiSet001': (4.0, 'shutter: sprayed tag'), 'ac_Bark004': (.8, 'bark'),
}
def fetch_ph(s):
    import requests
    j = requests.get(f'https://api.polyhaven.com/files/{s}', timeout=60).json()
    for keys, n in ((('Diffuse', 'diff', 'col_01', 'Color'), 'col'), (('Displacement', 'disp'), 'hgt'), (('nor_gl', 'Normal'), 'nrm'), (('Rough', 'rough'), 'rgh'), (('AO', 'ao'), 'ao')):
        k = next((k for k in keys if k in j), None); f = f'{DL}ph_{s}_{n}'
        if k is None: continue
        q = j[k]['1k']; e = 'png' if n == 'hgt' and 'png' in q else 'jpg' if 'jpg' in q else 'png'; r = requests.get(q[e]['url'], timeout=120); r.raise_for_status(); open(f + '.' + e, 'wb').write(r.content)
def fetch_ac(s):
    import requests
    r = requests.get(f'https://ambientcg.com/get?file={s}_1K-JPG.zip', timeout=120); r.raise_for_status(); z = zipfile.ZipFile(io.BytesIO(r.content))
    for m in z.namelist():
        for k, n in (('_Color', 'col'), ('_Displacement', 'hgt'), ('_NormalGL', 'nrm'), ('_Roughness', 'rgh'), ('_AmbientOcclusion', 'ao'), ('_Opacity', 'opa')):
            if k + '.' in m: open(f'{DL}ac_{s}_{n}.' + m.rsplit('.', 1)[1], 'wb').write(z.read(m))
def path(name, kind):
    for e in ('png', 'jpg'):
        if os.path.exists(f'{DL}{name}_{kind}.{e}'): return f'{DL}{name}_{kind}.{e}'
def need(names=None):
    os.makedirs(DL, exist_ok=True); todo = [n for n in (names or SCANS) if not path(n, 'col')]
    if todo:
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(6) as p: list(p.map(lambda n: (fetch_ph if n[:3] == 'ph_' else fetch_ac)(n[3:]), todo))
def raw(name, kind):
    p = path(name, kind)
    if p is None: return None
    im = Image.open(p); a = np.asarray(im, float); a = a / (65535 if a.max() > 255 else 255)
    return a if a.ndim == 2 else a[..., :3]

def used():
    """every source file name that the drawing scripts really mention, with the layers it ends up in"""
    import re
    here = os.path.dirname(os.path.abspath(__file__)); src = {f: open(f'{here}/{f}').read() for f in ('ground.py', 'walls.py', 'rooms.py', 'signs.py', 'shops3d.py', 'plants3d.py', 'ads3d.py')}; out = {}
    for n, (_, use) in SCANS.items():
        w = [f for f, t in src.items() if n in t]
        if w: out[n] = use
    for f in ('rooms.py', 'signs.py'):
        for n in re.findall(r"\('([a-z0-9_]{5,})', \.\d+\)", src[f]) + re.findall(r"view\(a, '([a-z0-9_]+)'", src[f]): out.setdefault('ph_' + n, 'windows: the rooms behind the glass' if f == 'rooms.py' else 'billboards: Splinter Bay')
    for f in ('shops3d.py',):
        for n in re.findall(r"model\('([A-Za-z0-9_]+)'", src[f]) + re.findall(r"'([a-z_]+_\d\d)', \d\.\d\)", src[f]): out.setdefault('ph_' + n, 'shops: things in the shop windows')
    for k, n in re.findall(r"'(\w+)': '((?:LeafSet|Foliage)\d+)'", src['plants3d.py']): out.setdefault('ac_' + n, 'foliage, leafAtlas: leaves')
    return out
def credits():
    """asset | author | licence | address | used for. The author comes from the site's own API"""
    import requests
    out = []
    for n, use in sorted(used().items()):
        if n[:3] == 'ph_':
            q = requests.get(f'https://api.polyhaven.com/info/{n[3:]}', timeout=60); j = q.json() if q.ok else {}
            if 'authors' not in j: print('unknown at Poly Haven:', n, file=sys.stderr); continue
            out.append(f"{j['name']} | {', '.join(j['authors'])} | CC0 | https://polyhaven.com/a/{n[3:]} | {use}")
        else: out.append(f'{n[3:]} | ambientCG (Lennart Demes) | CC0 | https://ambientcg.com/a/{n[3:]} | {use}')
    return out
if __name__ == '__main__':
    if '--credits' in sys.argv: print('\n'.join(credits()))
    else: need(); print(DL, len(os.listdir(DL)), 'files')
