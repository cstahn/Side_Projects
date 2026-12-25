/**
 * GULLIES: rain has run down every steep slope for a thousand years. Only light and colour, the land that wheels and trees stand on stays as it is (no triangle and no picture more).
 * Noise is smeared along the way the water takes (a few steps uphill and downhill from the place, each along the slope there): that gives furrows 5 to 12 m wide that follow the fall of the land wherever it turns.
 */
const hash = (i: number, j: number): number => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
const noise = (x: number, z: number): number => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v), a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return a + (b - a) * s + (c - a) * t + (a - b - c + d) * s * t; };
/** H = heights on a grid of N x N, `cell` metres apart, starting at T0. */
export class Gullies {
  constructor(private H: Float32Array, private N: number, private cell: number, private T0: number) {}
  /** What `cut` found: how much the slope across changes (metres per metre, x and z), and -1 (in the furrow) to 1 (on the ridge). */ readonly o = { x: 0, z: 0, high: 0 };
  private smear(x0: number, z0: number): number {
    const { H, N, cell, T0 } = this; let sum = noise(x0 / 8.5, z0 / 8.5) + 0.4 * noise(x0 / 3.9 + 9, z0 / 3.9), n = 1; for (const way of [6.5, -6.5]) { let x = x0, z = z0; for (let s = 0; s < 4; s++) {
      const i = Math.round((x - T0) / cell), j = Math.round((z - T0) / cell); if (i < 1 || j < 1 || i > N - 2 || j > N - 2) break; const k = j * N + i, gx = H[k + 1] - H[k - 1], gz = H[k + N] - H[k - N], l = Math.hypot(gx, gz); if (l < 0.2) break; x += (gx / l) * way; z += (gz / l) * way; sum += noise(x / 8.5, z / 8.5) + 0.4 * noise(x / 3.9 + 9, z / 3.9); n++; } }
    return Math.max(-1, Math.min(1, (sum / n) * 2.1));
  }
  /** Furrows at a place whose slope is (gx, gz) metres per metre. deep = metres from ridge to furrow, half of it to either side. */
  cut(x: number, z: number, gx: number, gz: number, deep: number): void {
    const l = Math.hypot(gx, gz) || 1, ax = -gz / l, az = gx / l, a = this.smear(x - ax * 2.6, z - az * 2.6), b = this.smear(x + ax * 2.6, z + az * 2.6), d = ((b - a) / 5.2) * deep * 0.5; this.o.x = ax * d; this.o.z = az * d; this.o.high = (a + b) / 2;
  }
}
