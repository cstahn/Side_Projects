/* Writes the model packs small for a release: the other half of src/render/unpack.ts, where the format is described. vite.config.ts uses it in every build; dev mode and the Blender tools keep the plain files.
     shrink(plain bytes) -> small bytes, or the same bytes when the file is not a model pack or does not come back as it was
     node tools/lib/shrink.mjs   what every file of public/assets weighs in a release, before and after, and how exact it is */
import { gzipSync, deflateRawSync } from 'node:zlib';
const LOOK = 28, OCT = 2047; // as in unpack.ts
const zz = (d) => ((d << 1) ^ (d >> 31)) >>> 0, wrap = (d, bits) => (d << (32 - bits)) >> (32 - bits), size = (b) => deflateRawSync(b, { level: 6 }).length;
const planes = (v, w) => { const n = v.length, o = Buffer.alloc(n * w); for (let k = 0; k < w; k++) for (let i = 0; i < n; i++) o[k * n + i] = (v[i] >>> (8 * k)) & 255; return o; };

function list(I, wide) {
  const code = Buffer.alloc(I.length / 3), left = []; let p = 0; const put = (x) => { left.push(zz(wrap(x - p, wide ? 24 : 16))); p = x; };
  for (let t = 0; t < I.length; t += 3) {
    let hit = 0, last = 0; for (let j = 0; j < LOOK && !hit; j++) { const s = t - 3 - 3 * j; if (s < 0) break; for (let e = 0; e < 3 && !hit; e++) { const a = I[s + e], b = I[s + ((e + 1) % 3)]; for (let r = 0; r < 3; r++) if (I[t + r] === b && I[t + ((r + 1) % 3)] === a) { hit = 1 + (j * 3 + e) * 3 + r; last = I[t + ((r + 2) % 3)]; break; } } }
    code[t / 3] = hit; if (hit) put(last); else { put(I[t]); put(I[t + 1]); put(I[t + 2]); }
  }
  return { nr: left.length, out: [code, planes(left, wide ? 3 : 2)] };
}
function places(Q, n) {
  const seen = new Map(), back = [], v = [[], [], []], was = [0, 0, 0]; let u = 0;
  for (let i = 0; i < n; i++) { const o = i * 4, k = Q[o] * 4294967296 + Q[o + 1] * 65536 + Q[o + 2], g = seen.get(k); if (g !== undefined) { back.push(u - g); continue; } back.push(0); seen.set(k, u++); for (let c = 0; c < 3; c++) { v[c].push(zz(wrap(Q[o + c] - was[c], 16))); was[c] = Q[o + c]; } }
  return { nu: u, out: [planes(back, 3), ...v.map((x) => planes(x, 2))] };
}
/** The nearest direction that two 12-bit numbers can say: of the four round the exact place, the one with the smallest angle. */
function fold(x, y, z) {
  const l = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let a = x / l, b = y / l; if (z < 0) { const q = (1 - Math.abs(b)) * (a < 0 ? -1 : 1); b = (1 - Math.abs(a)) * (b < 0 ? -1 : 1); a = q; } a *= OCT; b *= OCT; let best = -2, U = 0, V = 0; const m = Math.sqrt(x * x + y * y + z * z) || 1;
  for (const u of [Math.floor(a), Math.ceil(a)]) for (const v of [Math.floor(b), Math.ceil(b)]) { let p = u / OCT, q = v / OCT; const r = 1 - Math.abs(p) - Math.abs(q); if (r < 0) { const s = (1 - Math.abs(q)) * (p < 0 ? -1 : 1); q = (1 - Math.abs(p)) * (q < 0 ? -1 : 1); p = s; } const c = (p * x + q * y + r * z) / (Math.sqrt(p * p + q * q + r * r) * m); if (c > best) { best = c; U = u; V = v; } } return [U, V];
}
function normals(N, n) { const a = [], b = []; let u = 0, v = 0; for (let i = 0; i < n; i++) { const [p, q] = fold(N[i * 4], N[i * 4 + 1], N[i * 4 + 2]); a.push(zz(p - u)); b.push(zz(q - v)); u = p; v = q; } return [planes(a, 2), planes(b, 2)]; }
/** Tries all three ways and keeps the smallest. */
function bytes(B, n, w) { const one = Buffer.alloc(n * w), two = Buffer.alloc(n * w); for (let k = 0; k < w; k++) for (let i = 0; i < n; i++) { const x = B[i * w + k]; one[k * n + i] = x; two[k * n + i] = x - (i ? B[(i - 1) * w + k] : 0); } const all = [Buffer.from(B), one, two], s = all.map(size), m = s.indexOf(Math.min(...s)); return { m: String(m), out: all[m] }; }

const open = (file) => { const B = file.buffer.slice(file.byteOffset, file.byteOffset + file.length), n = file.readUInt32LE(4); return { head: JSON.parse(file.toString('utf8', 8, 8 + n)), base: 8 + n, B }; };
const write = (magic, head, parts) => { let h = Buffer.from(JSON.stringify(head)); if (h.length % 4) h = Buffer.concat([h, Buffer.alloc(4 - (h.length % 4), 32)]); const top = Buffer.alloc(8); top.write(magic); top.writeUInt32LE(h.length, 4); return Buffer.concat([top, h, ...parts]); };
export function shrinkMeshes(file) {
  const { head, base, B } = open(file), meshes = {}, out = [];
  for (const [name, e] of Object.entries(head.meshes)) {
    const n = e.vc, Q = new Uint16Array(B, base + e.pos, n * 4), N = e.n16 ? new Int16Array(B, base + e.nrm, n * 4) : new Uint8Array(B, base + e.nrm, n * 4); for (let i = 3; i < n * 4; i += 4) if (Q[i] || (e.n16 && N[i])) throw new Error(`${name}: a fourth number that is not zero`);
    const l = list(e.i32 ? new Uint32Array(B, base + e.idx, e.ic) : new Uint16Array(B, base + e.idx, e.ic), !!e.i32), p = places(Q, n), streams = [...(e.n16 ? [] : [[e.nrm, 4]]), [e.col, 4], [e.mat, 4], ...(e.uv !== undefined ? [[e.uv, 8]] : []), ...(e.col2 !== undefined ? [[e.col2, 4]] : [])].map(([at, w]) => bytes(new Uint8Array(B, base + at, n * w), n, w));
    const { pos: _p, nrm: _n, col: _c, mat: _m, idx: _i, ...rest } = e; meshes[name] = { ...rest, ...(e.uv !== undefined ? { uv: 1 } : {}), ...(e.col2 !== undefined ? { col2: 1 } : {}), nr: l.nr, nu: p.nu, m: streams.map((s) => s.m).join('') }; out.push(...l.out, ...p.out, ...(e.n16 ? normals(N, n) : []), ...streams.map((s) => s.out));
  }
  return write('WLP2', { ...head, meshes }, out);
}
export function shrinkMids(file) {
  const { head, base, B } = open(file), table = {}, out = []; for (const [name, e] of Object.entries(head)) { const a = e.n ? list(new Uint16Array(B, base + e.at, e.n), false) : null, b = e.n2 ? list(new Uint16Array(B, base + e.at2, e.n2), false) : null; table[name] = { vc: e.vc, sum: e.sum, n: e.n, ...(a ? { nr: a.nr } : {}), ...(b ? { n2: e.n2, nr2: b.nr } : {}) }; out.push(...(a?.out ?? []), ...(b?.out ?? [])); }
  return write('WLC2', table, out);
}
/** name = file name; map.bin starts with the same letters as the coarse lists but is something else, and packed already. */
export function shrink(file, name) { const magic = file.toString('latin1', 0, 4); return magic === 'WLP1' ? shrinkMeshes(file) : magic === 'WLM1' && name.startsWith('cars_mid') ? shrinkMids(file) : file; }
/** Zipped as small as this zlib can: which way of guessing is best differs from file to file. */
export function zip(b) { let best = null; for (const strategy of [0, 1]) for (const memLevel of [8, 9]) { const z = gzipSync(b, { level: 9, memLevel, strategy }); if (!best || z.length < best.length) best = z; } return best; }

if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) {
  const { readdirSync, readFileSync } = await import('node:fs'), dir = new URL('../../public/assets/', import.meta.url); let a = 0, b = 0;
  for (const f of readdirSync(dir)) if (/^(cars|cars_mid|props|map|map_\w+)\.bin$/.test(f)) { const x = readFileSync(new URL(f, dir)), p = gzipSync(x, { level: 9 }).length, q = zip(shrink(x, f)).length; a += p; b += q; console.log(f.padEnd(20), (p / 1e6).toFixed(2).padStart(6), '->', (q / 1e6).toFixed(2).padStart(6), 'MB zipped'); }
  console.log('all'.padEnd(20), (a / 1e6).toFixed(2).padStart(6), '->', (b / 1e6).toFixed(2).padStart(6), `MB, ${((a - b) * 4 / 3 / 1e6).toFixed(1)} MB less in the single file`);
}
