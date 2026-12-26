"""The colours of a cloudless sky, worked out from physics: sunlight scattered by air and haze and dimmed by ozone, 40 wavelengths, round earth,
light that is scattered many times included. Gives for every height of the sun the light that arrives from every direction, and the light of the sun itself.

skies(turbidity) -> dict with
  R[sun, height, azimuth, 3]  linear sRGB: blue sky, everything but the glare round the sun
  M[sun, height, azimuth, 3]  haze lit by the sun, to be multiplied by the glare curve (phase function, two lobes) in the shader
  S[sun, 3]                   the sun on a surface that faces it, divided by pi (so a white card in the sun has this brightness)
Camera set to daylight (5600 K looks white)."""
import numpy as np

SUN = np.array([-14, -11, -9, -7.5, -6, -4.5, -3, -1.5, 0, 1.5, 3, 5, 8, 12, 18, 26, 38, 54], np.float64)   # degrees
HGT = np.array([0, .6, 1.6, 3.2, 5.5, 8.5, 12.5, 18, 26, 37, 52, 90], np.float64)                                # degrees above the horizon
AZI = np.array([0, 8, 20, 36, 56, 80, 108, 140, 180], np.float64)                                                 # degrees from the sun
G1, G2, W2 = .86, .35, .55                                                                                          # glare: a narrow and a wide lobe

L = np.arange(390, 710, 8.) ; N = len(L)
_l0 = np.arange(360, 831, 10.)
OZ = np.array([1.18e-27, 2.182e-28, 2.818e-28, 6.636e-28, 1.527e-27, 2.763e-27, 5.52e-27, 8.451e-27, 1.582e-26, 2.316e-26, 3.669e-26, 4.924e-26, 7.752e-26, 9.016e-26, 1.48e-25, 1.602e-25, 2.139e-25, 2.755e-25, 3.091e-25, 3.5e-25, 4.266e-25, 4.672e-25, 4.398e-25, 4.701e-25, 5.019e-25, 4.305e-25, 3.74e-25, 3.215e-25, 2.662e-25, 2.238e-25, 1.852e-25, 1.473e-25, 1.209e-25, 9.423e-26, 7.455e-26, 6.566e-26, 5.105e-26, 4.15e-26, 4.228e-26, 3.237e-26, 2.451e-26, 2.801e-26, 2.534e-26, 1.624e-26, 1.465e-26, 2.078e-26, 1.383e-26, 7.105e-27])
SO = np.array([1.11776, 1.14259, 1.01249, 1.14716, 1.72765, 1.73054, 1.6887, 1.61253, 1.91198, 2.03474, 2.02042, 2.02212, 1.93377, 1.95809, 1.91686, 1.8298, 1.8685, 1.8931, 1.85149, 1.8504, 1.8341, 1.8345, 1.8147, 1.78158, 1.7533, 1.6965, 1.68194, 1.64654, 1.6048, 1.52143, 1.55622, 1.5113, 1.474, 1.4482, 1.41018, 1.36775, 1.34188, 1.31429, 1.28303, 1.26758, 1.2367, 1.2082, 1.18737, 1.14683, 1.12362, 1.1058, 1.07124, 1.04992])
E0 = np.interp(L, _l0, SO); BO = np.interp(L, _l0, OZ) * 300 * 2.687e20 / 15e3 * 1e3                               # ozone, per km at the middle of its layer
BR = 5.802e-3 * 1.0 * (680. / L) ** 4.08 * 1.0                                                                      # air, per km at sea level
RE, RT = 6360., 6460.


def _g(x, m, a, b): s = np.where(x < m, a, b); return np.exp(-.5 * ((x - m) * s) ** 2)


XYZ = np.stack([1.056 * _g(L, 599.8, .0264, .0323) + .362 * _g(L, 442., .0624, .0374) - .065 * _g(L, 501.1, .0490, .0382),
                .821 * _g(L, 568.8, .0213, .0247) + .286 * _g(L, 530.9, .0613, .0322),
                1.217 * _g(L, 437., .0845, .0278) + .681 * _g(L, 459., .0385, .0725)])                              # Wyman, Sloan, Shirley 2013
M_RGB = np.array([[3.2406, -1.5372, -.4986], [-.9689, 1.8758, .0415], [.0557, -.2040, 1.0570]]); BFD = np.array([[.8951, .2664, -.1614], [-.7502, 1.7135, .0367], [.0389, -.0685, 1.0296]])


def _planck(T): lm = L * 1e-9; return 1 / lm ** 5 / (np.exp(1.4388e-2 / (lm * T)) - 1)


def rgb_matrix(white=5600.):
    w = XYZ @ _planck(white); w = w / w[1]; d65 = np.array([.95047, 1, 1.08883]); A = np.linalg.inv(BFD) @ np.diag((BFD @ d65) / (BFD @ w)) @ BFD
    return M_RGB @ A @ XYZ * 8 / 106.857                                                                           # spectrum -> linear sRGB


class Air:
    def __init__(s, haze=1., angstrom=1.1, hm=1.2, ground=.25, oz=1.):
        """haze: 1 = clear country air (about 40 km view), 4 = a hazy city."""
        s.bm = .0060 * haze * (550. / L) ** angstrom; s.am = s.bm * .06 / .94; s.hm = hm; s.ground = ground; s.oz = oz; s._build()

    def dens(s, h): h = np.maximum(h, 0); return np.exp(-h / 8.), np.exp(-h / s.hm), np.maximum(0, 1 - np.abs(h - 25) / 15.) * s.oz

    def ext(s, h): a, m, o = s.dens(h); return a[..., None] * BR + m[..., None] * (s.bm + s.am) + o[..., None] * BO

    def _build(s):
        s.mu = np.linspace(-1, 1, 512) ** 3; s.hh = np.linspace(0, 1, 48) ** 2 * (RT - RE); MU, H = np.meshgrid(s.mu, s.hh, indexing='ij'); s.T = s._trans(H, MU)
        # light scattered twice and more: the same from every side (Hillaire 2020)
        s.smu = np.concatenate([np.linspace(-.45, .3, 40), np.linspace(.33, 1, 12)]); s.sh = np.linspace(0, 1, 14) ** 1.6 * 60; F = np.zeros((len(s.smu), len(s.sh), N)); k = 48; i = np.arange(k) + .5; ct = 1 - 2 * i / k; ph = i * 2.399963; st = np.sqrt(1 - ct ** 2)
        D = np.stack([st * np.cos(ph), ct, st * np.sin(ph)], -1)
        for a, m in enumerate(s.smu):
            sun = np.array([np.sqrt(1 - m * m), m, 0])
            for b, h in enumerate(s.sh):
                L2, fm = s._march(np.full(k, h), D, sun, iso=True); F[a, b] = L2.mean(0) / (1 - np.minimum(fm.mean(0), .97))
        s.F = F

    def _trans(s, h, mu):
        r = RE + h; disc = r * r * (mu * mu - 1) + RT * RT; d = np.maximum(0, -r * mu + np.sqrt(np.maximum(disc, 0))); hit = (mu < 0) & (r * r * (mu * mu - 1) + RE * RE >= 0); n = 60; tau = np.zeros(h.shape + (N,))
        for i in range(n): t = d * ((i + .5) / n); hh = np.sqrt(r * r + t * t + 2 * r * mu * t) - RE; tau += s.ext(hh) * (d / n)[..., None]
        T = np.exp(-tau); T[hit] = 0; return T

    def trans(s, h, mu):
        a = (np.sign(mu) * np.abs(mu) ** (1 / 3) + 1) / 2 * (len(s.mu) - 1); b = np.sqrt(np.clip(h / (RT - RE), 0, 1)) * (len(s.hh) - 1); i = np.clip(a.astype(int), 0, len(s.mu) - 2); j = np.clip(b.astype(int), 0, len(s.hh) - 2); u = (a - i)[..., None]; v = (b - j)[..., None]
        return (s.T[i, j] * (1 - u) + s.T[i + 1, j] * u) * (1 - v) + (s.T[i, j + 1] * (1 - u) + s.T[i + 1, j + 1] * u) * v

    def multi(s, h, mu):
        a = np.interp(mu, s.smu, np.arange(len(s.smu))); b = np.interp(h, s.sh, np.arange(len(s.sh))); i = np.clip(a.astype(int), 0, len(s.smu) - 2); j = np.clip(b.astype(int), 0, len(s.sh) - 2); u = (a - i)[..., None]; v = (b - j)[..., None]
        return (s.F[i, j] * (1 - u) + s.F[i + 1, j] * u) * (1 - v) + (s.F[i, j + 1] * (1 - u) + s.F[i + 1, j + 1] * u) * v

    def _march(s, h0, D, sun, iso=False, n=40):
        r0 = RE + h0; mu = D[:, 1]; dt = -r0 * mu + np.sqrt(np.maximum(r0 * r0 * (mu * mu - 1) + RT * RT, 0)); q = r0 * r0 * (mu * mu - 1) + RE * RE; hit = (mu < 0) & (q >= 0); dg = -r0 * mu - np.sqrt(np.maximum(q, 0)); d = np.where(hit, dg, dt); n = 20 if iso else n
        T = np.ones((len(D), N)); A = np.zeros((len(D), N)); B = np.zeros((len(D), N)); fm = np.zeros((len(D), N)); cs = D @ sun; pr = 3 / (16 * np.pi) * (1 + cs * cs); prev = np.zeros(len(D)); P0 = np.zeros((len(D), 3)); P0[:, 1] = r0
        for i in range(n):
            t1 = d * ((i + 1) / n) ** 2; t = (prev + t1) / 2; ds = (t1 - prev)[:, None]; prev = t1; P = P0 + D * t[:, None]; r = np.linalg.norm(P, axis=1); h = r - RE; ms = (P @ sun) / r; a, m, o = s.dens(h); e = s.ext(h); step = np.exp(-e * ds); w = T * (1 - step) / np.maximum(e, 1e-12); ts = s.trans(h, ms); sr = a[:, None] * BR; sm = m[:, None] * s.bm
            if iso: A += w * (sr + sm) * ts * E0 / (4 * np.pi); fm += w * (sr + sm)
            else: ps = s.multi(h, ms); A += w * (sr * ts * E0 * pr[:, None] + (sr + sm) * ps); B += w * sm * ts * E0
            T = T * step
        if iso: P = P0 + D * d[:, None]; nrm = P / RE; ng = np.maximum(nrm @ sun, 0); A += np.where(hit[:, None], T * s.trans(np.zeros(len(D)), nrm @ sun) * E0 * (ng * s.ground / np.pi)[:, None], 0); return A, fm
        return A, B

    def table(s, sun=SUN, hgt=HGT, azi=AZI, white=5600., eye=.03):
        C = rgb_matrix(white); H, A = np.meshgrid(np.radians(np.maximum(hgt, .05)), np.radians(azi), indexing='ij'); D = np.stack([np.cos(H) * np.cos(A), np.sin(H), np.cos(H) * np.sin(A)], -1).reshape(-1, 3); R, M, S = [], [], []
        for e in np.radians(sun):
            v = np.array([np.cos(e), np.sin(e), 0]); a, b = s._march(np.full(len(D), eye), D, v); R.append((a @ C.T).reshape(H.shape + (3,))); M.append((b @ C.T).reshape(H.shape + (3,)))
            S.append(C @ (s.trans(np.array([eye]), np.array([np.sin(e)]))[0] * E0) / np.pi)
        return dict(R=np.array(R), M=np.array(M), S=np.array(S))


def hg(c, g): return (1 - g * g) / (4 * np.pi * np.power(np.maximum(1 + g * g - 2 * g * c, 1e-4), 1.5))


def glare(c): return (1 - W2) * hg(c, G1) + W2 * hg(c, G2)


if __name__ == '__main__':
    import time; t = time.time(); a = Air(1.5); T = a.table(); print('seconds', time.time() - t); f = lambda x: ' '.join(f'{v:7.4f}' for v in x)
    for i, e in enumerate(SUN): print(f'{e:6.1f}  sun {f(T["S"][i])}   zenith {f(T["R"][i][-1, 0])}  horizon to the sun {f(T["R"][i][1, 1] + T["M"][i][1, 1] * glare(np.cos(np.radians(8))))}  away {f(T["R"][i][1, -1] + T["M"][i][1, -1] * glare(-1.))}')
