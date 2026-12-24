#!/usr/bin/env node
/* Two coarser lists of triangles for every car body, between the same corners, so that dents, doors and paint stay where they are (v0.2). The game draws them when the car is
   small in the picture (src/vehicle/view.ts: middle = about 30 %, far = about 12 %). Also one for the lattice of the big crane (src/world/setpieces.ts), for its shadow and its mirror picture.
   Writes public/assets/cars_mid.bin. Run it after cars.bin or props.bin has changed; until then the game notices that a list does not fit and draws the full body.
   Triangles nobody can see from any side, not even through the panes or after parts have come off, go first. Then edges are folded part by part: two colours or materials that meet keep their seam.
   Afterwards every list is laid over the full body in a picture as big as the car is where that list takes over (tools/lib/body-view.mjs); if it does not look the same, the next finer one is tried.
   node tools/car-mids.mjs [--check] [--only rivet,pico] [--pack file.bin (try out a pack, writes nothing)]     --check: only say whether the file is up to date (exit code 1 = stale) */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'; import { MeshoptSimplifier as S } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'; import { compare, FAR, MID, seen, wrong } from './lib/body-view.mjs';
const here = fileURLToPath(import.meta.url), dir = path.resolve(path.dirname(here), '../public/assets'), out = path.join(dir, 'cars_mid.bin'), arg = (k) => { const i = process.argv.indexOf('--' + k); return i < 0 ? null : process.argv[i + 1]; };
/** Tries, coarsest first: [share of the triangles, how far a corner may be from the real shape in metres]. */ const TRY = { mid: [[.26, .014], [.32, .010], [.40, .008], [.5, .006]], far: [[.12, .035], [.15, .028], [.19, .02], [.25, .015]] }; /** For the crane. */ const CRANE = 0.1;
/* the same sum as in src/render/assets.ts */ const sum = (I) => { let h = 2166136261; for (let i = 0; i < I.length; i++) h = Math.imul(h ^ I[i], 16777619); return h >>> 0; };
const open = (f) => { const d = fs.readFileSync(path.isAbsolute(f) ? f : path.join(dir, f)), n = d.readUInt32LE(4); return { head: JSON.parse(d.toString('utf8', 8, 8 + n)), base: 8 + n, B: d.buffer.slice(d.byteOffset, d.byteOffset + d.length) }; };
const jobs = (pack) => { const l = []; for (const f of pack ? [pack] : ['cars.bin', 'props.bin']) for (const [k, e] of Object.entries(open(f).head.meshes)) if (!e.i32 && (f === 'props.bin' ? /^sp_crane_(mast|top|jib|counter)$/.test(k) : !k.endsWith('_lo'))) l.push({ file: f, name: k, car: f !== 'props.bin' }); return l; };

function thin({ file, name, car }) {
  const { head, base, B } = open(file), e = head.meshes[name], v = e.vc, q = new Uint16Array(B, base + e.pos, v * 4), N = e.n16 ? new Int16Array(B, base + e.nrm, v * 4) : new Int8Array(B, base + e.nrm, v * 4), nk = e.n16 ? 32767 : 127, C = new Uint8Array(B, base + e.col, v * 4), M = new Uint8Array(B, base + e.mat, v * 4), src = new Uint16Array(B, base + e.idx, e.ic), P = new Float32Array(v * 3), A = new Float32Array(v * 7);
  for (let i = 0; i < v; i++) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = (q[i * 4 + k] / 65535) * e.ext[k] + e.lo[k]; A[i * 7 + k] = N[i * 4 + k] / nk; A[i * 7 + 3 + k] = C[i * 4 + k] / 255; } A[i * 7 + 6] = M[i * 4]; }
  const group = (I, ok) => { const parts = new Map(); for (let i = 0; i < I.length; i += 3) { if (ok && !ok(i)) continue; const g = M[I[i] * 4 + 3]; let l = parts.get(g); if (!l) parts.set(g, (l = [])); l.push(I[i], I[i + 1], I[i + 2]); } return parts; }, r = { name, vc: v, sum: sum(src), full: e.ic, lists: [], note: '' };
  if (!car) { const I = []; for (const l of group(src).values()) for (const x of S.simplifyWithAttributes(Uint32Array.from(l), P, 3, A, 7, [.05, .05, .05, 0, 0, 0, .5], new Uint8Array(v), 0, CRANE, ['Prune', 'Permissive', 'ErrorAbsolute'])[0]) I.push(x); r.lists.push(Uint16Array.from(I)); return r; }
  // corners at one place: two colours, parts or materials that meet there keep their seam
  const at = (i) => q[i * 4] + ',' + q[i * 4 + 1] + ',' + q[i * 4 + 2], meet = new Map(), lock = new Uint8Array(v); for (let i = 0; i < v; i++) { const o = i * 4, s = at(i), l = [M[o], M[o + 3], C[o] >> 4, C[o + 1] >> 4, C[o + 2] >> 4].join(), was = meet.get(s); if (was === undefined) meet.set(s, l); else if (was !== l) meet.set(s, ''); } for (let i = 0; i < v; i++) if (meet.get(at(i)) === '') lock[i] = 2;
  const dots = seen(P, N, C, M, src, MID.dist, MID.ppm);
  for (const [step, view] of [['mid', MID], ['far', FAR]]) {
    const lamp = (i) => { const k = M[src[i] * 4]; return k >= 5 && k <= 7; }, shown = group(src, (i) => !lamp(i) && (dots[i / 3] > 0 || M[src[i] * 4] === 17)), kept = []; for (let i = 0; i < src.length; i += 3) if (lamp(i) && dots[i / 3] > 0) kept.push(src[i], src[i + 1], src[i + 2]); let total = 0; for (const l of shown.values()) total += l.length; let best = null;
    for (const [share, error] of TRY[step]) {
      const I = [...kept], k = Math.max(share * .5, share - kept.length / src.length) * src.length / total; for (const l of shown.values()) { const goal = Math.max(24, Math.floor(l.length * k / 3) * 3); for (const x of S.simplifyWithAttributes(Uint32Array.from(l), P, 3, A, 7, step === 'mid' ? [.03, .03, .03, .2, .2, .2, .5] : [.03, .03, .03, .2, .2, .2, .5], lock, Math.min(goal, l.length), error, ['Prune', 'Permissive', 'ErrorAbsolute'])[0]) I.push(x); }
      const d = compare(P, N, C, M, src, I, view.dist, view.ppm), bad = I.length > src.length * .82 ? 'saves next to nothing' : wrong(d, step === 'far'); r.note += `\n     ${step} ${Math.round(share * 100)}% ${(error * 100).toFixed(1)} cm: ${I.length / 3} (${(I.length / src.length * 100).toFixed(0)}%), ` + Object.entries(d).map(([a, x]) => a + ' ' + (x * 100).toFixed(1)).join(' ') + (bad ? '  -> ' + bad : ''); if (!bad) { best = I; break; }
    }
    r.lists.push(Uint16Array.from(best ?? []));
  }
  return r;
}

if (!isMainThread) { await S.ready; parentPort.on('message', (j) => { const r = thin(j); parentPort.postMessage(r); }); } else {
  const pack = arg('pack') && path.resolve(arg('pack')), only = arg('only')?.split(','), wanted = jobs(pack).filter((j) => !only || only.includes(j.name));
  if (process.argv.includes('--check')) { const b = fs.existsSync(out) ? fs.readFileSync(out) : null, h = b ? JSON.parse(b.toString('utf8', 8, 8 + b.readUInt32LE(4))) : {}, bad = jobs().filter(({ file, name }) => { const p = open(file), e = p.head.meshes[name]; return !h[name] || h[name].vc !== e.vc || h[name].sum !== sum(new Uint16Array(p.B, p.base + e.idx, e.ic)); }).map((j) => j.name); console.log(bad.length ? 'cars_mid.bin is stale for ' + bad.join(', ') + ': run node tools/car-mids.mjs' : 'cars_mid.bin is up to date'); process.exit(bad.length ? 1 : 0); }
  const todo = [...wanted], done = []; await Promise.all(Array.from({ length: Math.min(3, todo.length) }, () => new Promise((ok, no) => { const w = new Worker(here), next = () => { const j = todo.shift(); if (!j) { void w.terminate(); ok(); } else w.postMessage(j); }; w.on('error', no); w.on('message', (r) => { done.push(r); console.log(r.name.padEnd(12), r.full / 3, '->', r.lists.map((l) => l.length / 3 || 'left out').join(' and '), r.note); next(); }); next(); })));
  if (pack || only) process.exit(0);
  const table = {}, lists = []; let pos = 0, full = 0; const put = (l) => { const a = pos; lists.push(l.length % 2 ? Uint16Array.from([...l, 0]) : l); pos += (l.length + (l.length % 2)) * 2; return a; };
  for (const j of wanted) { const r = done.find((x) => x.name === j.name); table[r.name] = { vc: r.vc, sum: r.sum, at: put(r.lists[0]), n: r.lists[0].length, ...(r.lists[1] ? { at2: put(r.lists[1]), n2: r.lists[1].length } : {}) }; full += r.full; }
  let h = Buffer.from(JSON.stringify(table)); if (h.length % 4) h = Buffer.concat([h, Buffer.alloc(4 - (h.length % 4), 32)]); const top = Buffer.alloc(8); top.write('WLM1'); top.writeUInt32LE(h.length, 4); fs.writeFileSync(out, Buffer.concat([top, h, ...lists.map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength))])); console.log(`cars_mid.bin ${((8 + h.length + pos) / 1e3).toFixed(0)} KB, ${full / 3} triangles in full`);
}
