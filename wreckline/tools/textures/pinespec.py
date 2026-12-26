"""How the pines of the island are built up: one list of boughs, used by the photograph of a whole tree (plants3d.py) and by the model that carries one card per bough (tools/blender/map_nature.py),
so that the far picture and the near tree are the same tree. Only numbers here."""
import math, random

def boughs(H, R, seed, step=.80, per=5, bare=.17):
    """a list of (height, direction, length, rise, roll): whorls of boughs round a straight trunk H metres high, crown R metres wide at its widest.
    rise = angle at the trunk (below nought = hanging). Every tree has a few short boughs and a gap or two: nothing is as regular as a Christmas tree"""
    r = random.Random(seed); out = []; y = bare * H; t = 0
    while y < H * .965:
        u = (y / H - bare) / (1 - bare); w = R * ((1 - u) ** .78 * .93 + .07) * (.62 + .38 * min(1, u * 6 + .15)); n = max(3, round(per * (1 - .45 * u))); a0 = r.uniform(0, 6.283)
        for k in range(n):
            q = r.random(); l = w * (r.uniform(.86, 1.14) if q > .16 else r.uniform(.5, .75)); out.append((max(bare * H * .82, y + r.uniform(-.22, .22) * step - r.random() * .9 * max(0, 1 - u * 5)), a0 + 6.283 * k / n + r.uniform(-.28, .28), l, -.34 + .86 * u ** 1.15 + r.uniform(-.13, .13), r.uniform(-.35, .35)))
        t += 1; y += step * (1 - .42 * u) * r.uniform(.88, 1.12)
    return out
