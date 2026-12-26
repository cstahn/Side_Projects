"""Small signal toolkit for WRECKLINE's offline sound rendering. numpy + scipy, numba when present (much faster)."""
import subprocess, pathlib
import numpy as np
from scipy import signal
try:
    from numba import njit
except ImportError:                                   # still correct, just slow
    def njit(*a, **k):
        if a and callable(a[0]): return a[0]
        return lambda f: f

SR = 44100
TAU = 2 * np.pi

# ------------------------------------------------------------------ basics
def n(sec): return int(round(sec * SR))
def t_(sec): return np.arange(n(sec)) / SR
def db(x): return 10 ** (x / 20)
def todb(x): return 20 * np.log10(np.maximum(x, 1e-9))
def rng(seed): return np.random.default_rng(seed)
def noise(ln, r): return r.standard_normal(ln)
def pad(x, ln): return x[:ln] if len(x) >= ln else np.concatenate([x, np.zeros((ln - len(x),) + x.shape[1:])])
def norm(x, peak=0.9):
    m = np.abs(x).max()
    return x * (peak / m) if m > 0 else x
def rms(x): return float(np.sqrt(np.mean(np.square(x)) + 1e-20))
def fade(x, a=0.002, b=0.01):
    x = x.copy(); i, o = max(1, n(a)), max(1, n(b))
    ra = np.sin(np.linspace(0, np.pi / 2, i)) ** 2; rb = np.cos(np.linspace(0, np.pi / 2, o)) ** 2
    if x.ndim == 2: ra, rb = ra[:, None], rb[:, None]
    x[:i] *= ra; x[-o:] *= rb
    return x
def mix(ln, *layers):
    """layers: (signal, start seconds, gain)"""
    out = np.zeros(ln)
    for s, at, g in layers:
        i = n(at)
        if i >= ln: continue
        m = min(len(s), ln - i); out[i:i + m] += s[:m] * g
    return out
def add(out, s, i, g=1.0):
    if i < 0: s = s[-i:]; i = 0
    m = min(len(s), len(out) - i)
    if m > 0: out[i:i + m] += s[:m] * g
def exp_env(ln, tau): return np.exp(-np.arange(ln) / (tau * SR))
def ad(ln, a, d, curve=1.0):
    """attack seconds, exponential decay time constant"""
    t = np.arange(ln) / SR
    return np.minimum(1, t / max(a, 1e-5)) ** curve * np.exp(-np.maximum(0, t - a) / d)
def seg(ln, pts, smooth=False):
    """piecewise linear envelope from [(sec, value)...]"""
    t = np.arange(ln) / SR; x, y = zip(*pts)
    e = np.interp(t, x, y)
    return e
def expseg(ln, pts):
    t = np.arange(ln) / SR; x, y = zip(*pts)
    return np.exp(np.interp(t, x, np.log(np.maximum(y, 1e-6))))
def osc(freq, ph=0.0): return np.sin(TAU * np.cumsum(freq) / SR + ph)

# ------------------------------------------------------------------ static filters
def bw(x, fc, kind='low', order=2, axis=0):
    fc = np.clip(fc, 8, SR * 0.49) if np.isscalar(fc) else [max(8, fc[0]), min(fc[1], SR * 0.49)]
    return signal.sosfilt(signal.butter(order, fc, kind, fs=SR, output='sos'), x, axis=axis)
def lp(x, fc, o=2): return bw(x, fc, 'low', o)
def hp(x, fc, o=2): return bw(x, fc, 'high', o)
def bp(x, lo, hi, o=2): return bw(x, [lo, hi], 'band', o)
def _bq(b0, b1, b2, a0, a1, a2): return np.array([[b0 / a0, b1 / a0, b2 / a0, 1, a1 / a0, a2 / a0]])
def peak(x, f, gain, q=1.0):
    A = 10 ** (gain / 40); w = TAU * f / SR; al = np.sin(w) / (2 * q); c = np.cos(w)
    return signal.sosfilt(_bq(1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A), x, axis=0)
def shelf(x, f, gain, high=True, s=0.8):
    A = 10 ** (gain / 40); w = TAU * f / SR; c = np.cos(w); al = np.sin(w) / 2 * np.sqrt((A + 1 / A) * (1 / s - 1) + 2); q = 2 * np.sqrt(A) * al
    if high: sos = _bq(A * ((A + 1) + (A - 1) * c + q), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - q), (A + 1) - (A - 1) * c + q, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - q)
    else: sos = _bq(A * ((A + 1) - (A - 1) * c + q), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - q), (A + 1) + (A - 1) * c + q, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - q)
    return signal.sosfilt(sos, x, axis=0)
def reson(x, f, q, g=1.0):
    """two pole band pass with unity peak gain"""
    b, a = signal.iirpeak(f, q, fs=SR); return signal.lfilter(b, a, x) * g

# ------------------------------------------------------------------ time varying filters
@njit(cache=True)
def _svf(x, fc, res, sr):
    ln = len(x); lo = np.zeros(ln); ba = np.zeros(ln); hi = np.zeros(ln); s1 = 0.0; s2 = 0.0
    for i in range(ln):
        g = np.tan(np.pi * min(max(fc[i], 10.0), sr * 0.47) / sr); k = 1.0 / max(res[i], 0.05)
        h = (x[i] - (k + g) * s1 - s2) / (1 + g * (g + k))
        b = g * h + s1; l = g * b + s2; s1 = g * h + b; s2 = g * b + l
        lo[i] = l; ba[i] = b * k; hi[i] = h
    return lo, ba, hi
def svf(x, fc, q=0.707, out='low'):
    fc = np.broadcast_to(np.asarray(fc, float), x.shape).copy(); q = np.broadcast_to(np.asarray(q, float), x.shape).copy()
    l, b, h = _svf(np.asarray(x, float), fc, q, float(SR)); return {'low': l, 'band': b, 'high': h}[out]
@njit(cache=True)
def _ladder(x, fc, res, drive, sr):
    """4 pole low pass with saturating feedback: the squelchy one. 2x internal steps."""
    ln = len(x); out = np.zeros(ln); a = 0.0; b = 0.0; c = 0.0; d = 0.0; prev = 0.0
    for i in range(ln):
        f = 1.0 - np.exp(-2 * np.pi * min(max(fc[i], 10.0), sr * 0.45) / (2 * sr)); r = res[i] * 4.0
        for k in range(2):
            xi = prev + (x[i] - prev) * (0.5 + 0.5 * k)
            u = np.tanh((xi - r * d * 1.0) * drive)
            a += f * (u - np.tanh(a)); b += f * (np.tanh(a) - np.tanh(b)); c += f * (np.tanh(b) - np.tanh(c)); d += f * (np.tanh(c) - np.tanh(d))
        prev = x[i]; out[i] = d * (1 + res[i] * 1.6) / drive
    return out
def ladder(x, fc, res=0.5, drive=1.0):
    fc = np.broadcast_to(np.asarray(fc, float), x.shape).copy(); res = np.broadcast_to(np.asarray(res, float), x.shape).copy()
    return _ladder(np.asarray(x, float), fc, res, float(drive), float(SR))
@njit(cache=True)
def _comb(x, d, fb, damp):
    """feedback delay with a one pole low pass inside (pipe, string, spring)"""
    ln = len(x); buf = np.zeros(ln); z = 0.0; di = int(d); fr = d - di
    for i in range(ln):
        y = 0.0
        if i > di: y = buf[i - di] * (1 - fr) + buf[i - di - 1] * fr
        z += (y - z) * (1 - damp); buf[i] = x[i] + z * fb
    return buf
def comb(x, sec, fb, damp=0.3): return _comb(np.asarray(x, float), float(sec * SR), float(fb), float(damp))
@njit(cache=True)
def _follow(x, a, r):
    e = 0.0; out = np.zeros(len(x))
    for i in range(len(x)):
        v = abs(x[i]); e += (v - e) * (a if v > e else r); out[i] = e
    return out
def follow(x, att, rel): return _follow(np.asarray(x, float), 1 - np.exp(-1 / (att * SR)), 1 - np.exp(-1 / (rel * SR)))
def compress(x, thr=-18, ratio=4, att=0.004, rel=0.09, makeup=0.0, key=None, mixw=1.0):
    k = x if key is None else key
    k = np.abs(k).max(axis=1) if k.ndim == 2 else k
    e = todb(follow(k, att, rel)); g = db(-np.maximum(0, e - thr) * (1 - 1 / ratio) + makeup)
    g = g[:, None] if x.ndim == 2 else g
    return x * g * mixw + x * (1 - mixw)
def limit(x, ceil=0.95, rel=0.05):
    """look-ahead peak limiter"""
    k = np.abs(x).max(axis=1) if x.ndim == 2 else np.abs(x)
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    w = n(0.003) * 2 + 1; m = maximum_filter1d(k, w); g = np.minimum(1, ceil / np.maximum(m, 1e-9))
    g = -_follow_hold(-g, 1 - np.exp(-1 / (rel * SR))); g = uniform_filter1d(g, w)
    return x * (g[:, None] if x.ndim == 2 else g)
@njit(cache=True)
def _follow_hold(x, r):
    e = x[0]; out = np.zeros(len(x))
    for i in range(len(x)):
        e = x[i] if x[i] > e else e + (x[i] - e) * r
        out[i] = e
    return out

# ------------------------------------------------------------------ colour
def sat(x, drive=1.0, bias=0.0): return (np.tanh(x * drive + bias) - np.tanh(bias)) / np.tanh(drive)
def crush(x, bits=12, rate=26000):
    """old sampler: sample-and-hold rate reduction plus quantising"""
    idx = (np.floor(np.arange(len(x)) * rate / SR) * SR / rate).astype(int); y = x[np.minimum(idx, len(x) - 1)]
    q = 2 ** (bits - 1); return np.round(y * q) / q
def warp(x, rate):
    """play x at a changing speed (rate array)"""
    pos = np.cumsum(rate) - rate[0]; return np.interp(pos, np.arange(len(x)), x, left=0, right=0)
def pitch(x, r):
    ln = int(len(x) / r); return np.interp(np.arange(ln) * r, np.arange(len(x)), lp(x, SR * 0.45 / max(1, r), 4) if r > 1.02 else x)

# ------------------------------------------------------------------ space
_ir = {}
def ir(sec=1.2, bright=6000, dark=1800, seed=5, pre=0.008, early=8, width=1.0, low=180):
    key = (sec, bright, dark, seed, pre, early, width, low)
    if key in _ir: return _ir[key]
    r = rng(seed); ln = n(sec * 1.3 + pre); out = np.zeros((ln, 2)); t = np.arange(ln) / SR
    com = noise(ln, r)
    for c in range(2):
        x = com * (1 - width) + noise(ln, r) * width
        a = lp(x, bright, 1) * np.exp(-t / (sec * 0.09)); b = lp(x, dark, 1) * np.exp(-t / (sec * 0.145)) * 1.3
        y = hp(a + b, low, 2) * np.minimum(1, t / 0.004)
        y = np.concatenate([np.zeros(n(pre)), y])[:ln]
        for k in range(early):
            i = n(pre * 0.6 + r.uniform(0.002, 0.045)); y[i] += r.uniform(-1, 1) * 9 * np.exp(-k / early)
        out[:, c] = y
    out /= np.sqrt((out ** 2).sum(axis=0)).mean(); _ir[key] = out
    return out
def verb(x, wet=0.25, tail=None, **k):
    """mono or stereo in, stereo out, longer by the tail"""
    i = ir(**k); s = x if x.ndim == 2 else np.stack([x, x], 1)
    w = np.stack([signal.fftconvolve(s[:, c], i[:, c]) for c in range(2)], 1); out = pad(s, len(w)) + w * wet
    return out
def verbm(x, wet=0.25, **k):
    i = ir(**k)[:, 0]; w = signal.fftconvolve(x, i); return pad(x, len(w)) + w * wet

# ------------------------------------------------------------------ files
def load(path, ch=1):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(b, np.float32).astype(float); return x if ch == 1 else x.reshape(-1, ch)
def save(path, x, sr=SR):
    from scipy.io import wavfile
    pathlib.Path(path).parent.mkdir(parents=True, exist_ok=True); wavfile.write(str(path), sr, np.asarray(x, np.float32))
def lufs(x):
    """EBU R128 integrated loudness via ffmpeg (short sounds are repeated so the gate has enough to work on)"""
    s = x if x.ndim == 2 else np.stack([x, x], 1) * db(-3.01)
    while len(s) < SR * 3: s = np.concatenate([s, s])
    p = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'ebur128', '-f', 'null', '-'], input=np.asarray(s, np.float32).tobytes(), capture_output=True).stderr.decode()
    import re; m = re.findall(r'I:\s+(-?[\d.]+|-inf) LUFS', p); return float(m[-1]) if m else -99.0
