"""The same cameras for studio.py (path tracer), peek.py (quick look) and, copied by hand, src/debug/viewer.ts. Made for a car of 4.65 x 1.35 m; bigger and smaller bodies are framed alike."""
VIEW = {'34f': ((4.5, 1.35, -5.7), (0, .55, .05), 50), '34r': ((-4.5, 1.55, 5.7), (0, .55, 0), 50), 'side': ((8.2, 1.0, 0), (0, .60, 0), 58), 'front': ((0, 1.0, -7.5), (0, .60, 0), 62), 'rear': ((0, 1.0, 7.5), (0, .62, 0), 62),
        'top': ((0, 9.5, .01), (0, 0, 0), 50), 'low': ((2.6, .35, -4.6), (0, .55, -.3), 35), 'wheel': ((2.9, .75, -2.6), (.75, .40, -1.35), 60), 'lamp': ((1.9, .95, -4.1), (.45, .62, -2.0), 65), 'tail': ((-1.7, 1.05, 4.2), (-.35, .68, 2.0), 65),
        'cabin': ((2.5, 1.55, -1.4), (0, .85, .15), 45), 'chase': ((0, 2.15, 6.6), (0, .9, -2), 30), 'over': ((3.2, 3.0, -3.6), (0, .6, 0), 45), 'hip': ((3.6, 1.5, 3.6), (.6, .7, 1.0), 70), 'nose': ((2.2, 1.7, -4.4), (0, .7, -1.6), 50), 'in': ((0, 1.05, .75), (-.1, .85, -.6), 22)}
def fit(view, meta, lo, hi):
    """Camera, target, lens for a body whose box is lo..hi."""
    p, t, l = VIEW[view]; p, t = list(p), list(t); L, H = hi[2]-lo[2], hi[1]; zF = meta.get('zF', -1.4); r = (meta.get('wheelR') or [.39])[0]; r = r if isinstance(r, (int, float)) else r[0]
    if view in ('cabin', 'in', 'hip'): return p, t, l
    if view == 'wheel': d = (hi[0]-.12-.75, r-.40, zF+1.35); k = max(1, r/.42); return [t[i]+d[i]+(p[i]-t[i])*k for i in range(3)], [t[i]+d[i] for i in range(3)], l
    if view in ('lamp', 'tail', 'nose'):
        e = meta.get('lamps' if view != 'tail' else 'tails') or [[.5, .65, 0]]; y = max(q[1] for q in e); d = (0, y-.66, (lo[2]+2.32) if view != 'tail' else (hi[2]-2.32)); k = max(1, (hi[0]-lo[0])/2.2); return [t[i]+d[i]+(p[i]-t[i])*k for i in range(3)], [t[i]+d[i] for i in range(3)], l
    k = max(.86, (hi[0]-lo[0])/2.04, H/1.62 if view in ('front', 'rear', 'chase') else H/2.1, 1 if view in ('front', 'rear', 'chase') else (L/4.5 if view == 'side' else (L/4.65)**.92)); up = max(0, H*.45-.6*k)
    return [p[0]*k, p[1]*k+up, p[2]*k+(0 if view not in ('front', 'rear', 'chase', 'low') else (lo[2]+2.32 if p[2] < 0 else hi[2]-2.32))], [t[0]*k, t[1]*k+up, t[2]*k+(0 if view != 'low' else (lo[2]+2.32)*.6)], l
