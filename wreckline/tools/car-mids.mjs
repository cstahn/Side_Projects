#!/usr/bin/env node
/* A coarser list of triangles for every car body, between the same corners, so that dents, doors and paint stay where they are. The game draws it when the car is
   small in the picture and in the blurred mirror (src/vehicle/view.ts). Writes public/assets/cars_mid.bin. Run it after cars.bin has changed; until then the game
   notices that a list does not fit and draws the full body.
   node tools/car-mids.mjs [--check]     --check: only say whether the file is up to date (exit code 1 = stale) */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { MeshoptSimplifier as S } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/assets'), out = path.join(dir, 'cars_mid.bin'), check = process.argv.includes('--check'); await S.ready;
/** How far a corner may be from the real shape, as a share of the size of the car: about 4 cm. */ const ERROR = 0.01;
const d = fs.readFileSync(path.join(dir, 'cars.bin')), n = d.readUInt32LE(4), head = JSON.parse(d.toString('utf8', 8, 8 + n)), base = 8 + n, B = d.buffer.slice(d.byteOffset, d.byteOffset + d.length);
/* the same sum as in src/render/assets.ts */ const sum = (I) => { let h = 2166136261; for (let i = 0; i < I.length; i++) h = Math.imul(h ^ I[i], 16777619); return h >>> 0; };
if (check) { const b = fs.existsSync(out) ? fs.readFileSync(out) : null, h = b ? JSON.parse(b.toString('utf8', 8, 8 + b.readUInt32LE(4))) : {}, bad = Object.entries(head.meshes).filter(([k, e]) => !k.endsWith('_lo') && (!h[k] || h[k].vc !== e.vc || h[k].sum !== sum(new Uint16Array(B, base + e.idx, e.ic)))).map(([k]) => k); console.log(bad.length ? 'cars_mid.bin is stale for ' + bad.join(', ') + ': run node tools/car-mids.mjs' : 'cars_mid.bin is up to date'); process.exit(bad.length ? 1 : 0); }
const table = {}, lists = []; let at = 0, full = 0; for (const [name, e] of Object.entries(head.meshes)) {
  if (name.endsWith('_lo') || e.i32) continue; const v = e.vc, q = new Uint16Array(B, base + e.pos, v * 4), N = new Int8Array(B, base + e.nrm, v * 4), C = new Uint8Array(B, base + e.col, v * 4), M = new Uint8Array(B, base + e.mat, v * 4), src = new Uint16Array(B, base + e.idx, e.ic), P = new Float32Array(v * 3), A = new Float32Array(v * 7);
  for (let i = 0; i < v; i++) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = (q[i * 4 + k] / 65535) * e.ext[k] + e.lo[k]; A[i * 7 + k] = N[i * 4 + k] / 127; A[i * 7 + 3 + k] = C[i * 4 + k] / 255; } A[i * 7 + 6] = M[i * 4]; } // colour and material count, so paint does not run into glass
  // part by part: a door must not lean on a corner of the body
  const parts = new Map(); for (let i = 0; i < src.length; i += 3) { const p = M[src[i] * 4 + 3]; let l = parts.get(p); if (!l) parts.set(p, (l = [])); l.push(src[i], src[i + 1], src[i + 2]); } const I = []; const size = Math.max(...e.ext);
  for (const l of parts.values()) { const ix = Uint32Array.from(l), [r] = S.simplifyWithAttributes(ix, P, 3, A, 7, [0.25, 0.25, 0.25, 0.3, 0.3, 0.3, 0.5], new Uint8Array(v), 0, ERROR * size, ['Prune', 'Permissive', 'ErrorAbsolute']); for (const x of r) I.push(x); }
  const a = Uint16Array.from(I); table[name] = { vc: v, sum: sum(src), at, n: a.length }; lists.push(a); at += a.length * 2; full += e.ic; console.log(name.padEnd(12), e.ic / 3, '->', a.length / 3);
}
let h = Buffer.from(JSON.stringify(table)); if (h.length % 4) h = Buffer.concat([h, Buffer.alloc(4 - (h.length % 4), 32)]); const top = Buffer.alloc(8); top.write('WLM1'); top.writeUInt32LE(h.length, 4); fs.writeFileSync(out, Buffer.concat([top, h, ...lists.map((a) => Buffer.from(a.buffer))])); console.log(`cars_mid.bin ${((8 + h.length + at) / 1e3).toFixed(0)} KB, ${(at / 2 / full * 100).toFixed(0)}% of the triangles`);
