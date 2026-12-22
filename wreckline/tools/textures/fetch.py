"""Downloads the CC0 source photos (Poly Haven, ambientCG) into the cache. They are only raw material for masks and are never shipped.
   /opt/bvenv/bin/python -I tools/textures/fetch.py"""
import io, os, tempfile, zipfile
from concurrent.futures import ThreadPoolExecutor
import requests

CACHE = os.environ.get('WLTEX_CACHE') or os.path.join(tempfile.gettempdir(), 'wreckline-textures')     # same rule as wltex.py
D = CACHE + '/dl/'
POLYHAVEN = 'asphalt_02 brushed_concrete brick_wall_10 cliff_side dry_ground_rocks dark_wooden_planks rusty_metal_02 tarred_gravel'.split()
AMBIENTCG = 'Asphalt031 Concrete034 Ground080 Ground037 Gravel022'.split()

def polyhaven(s):
    j = requests.get(f'https://api.polyhaven.com/files/{s}', timeout=60).json()
    for k, n in (('Diffuse', 'diff'), ('Displacement', 'disp'), ('AO', 'ao')):
        if k in j:
            with open(D + f'ph_{s}_{n}.jpg', 'wb') as f: f.write(requests.get(j[k]['1k']['jpg']['url'], timeout=60).content)

def ambientcg(s):
    z = zipfile.ZipFile(io.BytesIO(requests.get(f'https://ambientcg.com/get?file={s}_1K-JPG.zip', timeout=90).content))
    for n in z.namelist():
        for k, o in (('Color', 'diff'), ('Displacement', 'disp'), ('AmbientOcclusion', 'ao')):
            if n.endswith(f'_{k}.jpg'):
                with open(D + f'ac_{s}_{o}.jpg', 'wb') as f: f.write(z.read(n))

if __name__ == '__main__':
    os.makedirs(D, exist_ok=True)
    with ThreadPoolExecutor(6) as p:
        for f in [p.submit(polyhaven, s) for s in POLYHAVEN] + [p.submit(ambientcg, s) for s in AMBIENTCG]: f.result()
    print('sources in', D)
