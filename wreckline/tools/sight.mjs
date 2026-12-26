#!/usr/bin/env node
/* SIGHT: how many seconds ahead can a driver read the road at night? Measured in the real picture (844x390, smoothing on), not in light values.

   node tools/sight.mjs [--d ring,hill] [--kmh 210,290] [--weather clear,rain,fog] [--hour 0] [--out file.json] [--shots dir] [--compare old.json] [--set '{"night":1}'] [--scale 1]

   The car stands on the lane at full boost speed (same camera as in play), without traffic, interface, pick-ups and mode markers. A second, invisible picture says which
   pixel is what and how far away it is. Then, for moments 0.5 .. 4 s ahead along the road:
     road    both edges of the carriageway show up as a line or a step (paint, kerb, barrier, posts, or darker land behind it). The profile across the road is
             averaged along the road, so only things that follow the road count, not a sign that happens to hang there.
             It must also beat four fifths of what lies beside the road there (or be three times SEE): a line lost among city lights does not count.
     bend    the same for the outer side of the next bend alone, with one and a half times the contrast.
     car     an oncoming car (closing speed: yours + 54 km/h): the change it makes in the picture, against the brightest things around that spot.
     +car    the road again, with that car 0.6 s away and its lamps in your eyes.
     body    the same car: does its body differ from what is behind it, and how many pixels near it are burnt out by its lamps.
   "Seen" = contrast (a-b)/(a+b+2f) of at least SEE. f is the light a phone screen reflects in a lit room (1 percent of white). SEE is about four times
   the smallest contrast an eye can find in a thin line, because at 290 km/h nobody searches.
   Where a hill, a building or the next bend itself hides the road, no lamp can help: the number then shows a * and counts as reached. */
import { open } from './lib/page.mjs'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1]; }; if (A.includes('--help')) { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]); process.exit(0); }
export const TARGET = 2.5;
/** district, road, where on it (0..1 of the whole road), direction */
const VIEWS = [
  ['ring', 'ring-north', .3, 1], ['ring', 'ring-skyline', .35, -1], ['ring', 'ring-hillcut', .1, 1], ['ring', 'ring-rush', .15, 1], ['ring', 'ring-south', .3, 1], ['ring', 'ring-toll', .7, -1],
  ['glasshouse', 'meridian', .95, -1], ['glasshouse', 'gh_fountain', .8, -1], ['glasshouse', 'gh_buffer', .35, 1], ['glasshouse', 'lumen', .95, -1],
  ['rustwater', 'longquay_s', .95, -1], ['rustwater', 'customs', .75, 1], ['rustwater', 'haddock', .05, 1],
  ['redrock', 'rk_canyon', .45, 1], ['redrock', 'rk_cliff', .3, 1], ['redrock', 'rk_cliff', .75, -1], ['redrock', 'rk_canyon', .85, -1],
  ['candy', 'cblvd', .5, 1], ['candy', 'cblvd', .95, -1], ['candy', 'cmarz', .55, 1],
  ['hill', 'hill-down', .12, 1], ['hill', 'hill-dam', .9, -1], ['hill', 'hill-flood', .05, 1],
];
const T = [.5, .75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.5, 4], TCAR = [.6, 1.5, 2.5, 3.5];

/** Runs in the page. */
const LIB = `(() => {
  const g = __wl.g, gfx = g.gfx, w = g.world, r = gfx.renderer, gl = r.getContext(), Mat = gfx.material('road').constructor, RT = gfx.pipe.scene.constructor, V3 = g.camera.target.constructor;
  const SEE = .10, FLARE = .01, CLASS = { road: 1, terrain: 2, world: 3, prop: 4, pod: 5, car: 6 };
  const mats = {}; for (const k in CLASS) mats[k] = new Mat({ side: 2, vertexShader: 'varying vec3 vP; void main(){ vec4 p=vec4(position,1.);\\n#ifdef USE_INSTANCING\\n p=instanceMatrix*p;\\n#endif\\n p=modelMatrix*p; vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }', fragmentShader: 'varying vec3 vP; void main(){ gl_FragColor=vec4(vP,' + CLASS[k] + '.); }' });
  const size = r.getDrawingBufferSize(new (r.getSize(new (gfx.pipe.final.uniforms.uPx.value.constructor)()).constructor)()), W = size.x, H = size.y, rt = new RT(W, H, { type: 1015, minFilter: 1003, magFilter: 1003, depthBuffer: true }), pos = new Float32Array(W * H * 4), rgba = new Uint8Array(W * H * 4);
  const LIN = new Float32Array(256); for (let i = 0; i < 256; i++) LIN[i] = Math.pow(i / 255, 2.2);
  function mask() {
    const keep = []; gfx.scene.traverseVisible((o) => { if (!o.isMesh) return; const n = o.material.name || '', k = /^midnight-(\\w+)/.exec(n); keep.push([o, o.material, o.visible]); if (k && CLASS[k[1]]) o.material = mats[k[1]]; else o.visible = false; });
    r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); r.render(gfx.scene, gfx.camera); r.readRenderTargetPixels(rt, 0, 0, W, H, pos); r.setRenderTarget(null); r.setClearColor(0x05060f, 1); for (const [o, m, v] of keep) { o.material = m; o.visible = v; }
  }
  function grab() { gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, rgba); const Y = new Float32Array(W * H); for (let i = 0; i < W * H; i++) Y[i] = .2126 * LIN[rgba[i * 4]] + .7152 * LIN[rgba[i * 4 + 1]] + .0722 * LIN[rgba[i * 4 + 2]]; return Y; }
  /** Draws the moment again without letting time pass, so two pictures differ only in what was added. */
  function draw() { g.paused = true; g.vehicles.player.boosting = true; g.camera.cut(); gfx.post.boost = 1; gfx.post.fade = 0; g.frame(1 / 60, false); gfx.scene.traverse((o) => { if (/^(columns|crash-marks|pickups)$/.test(o.name)) o.visible = false; }); gfx.post.boost = 1; gfx.pipe.cut = true; g.studs?.update(gfx.camera); gfx.render(1 / 60); g.paused = false; return grab(); }
  const laneOf = (road, way) => w.lanes.filter((l) => l.road === road && l.kind === 'road' && l.forward === (way > 0) && l.index === 0);
  /** The way ahead every 2 m: middle of the asphalt, direction, lean, the two edges, and how far out your lane is. */
  function route(lane, s0, len, along, lengthOf) {
    const out = []; let l = lane, s = s0; const seg = w.graph.segments, o = { pos: {}, dir: {} };
    while (out.length * 2 < len && l) {
      for (; s < l.len && out.length * 2 < len; s += 2) {
        if (l.kind === 'road') { const q = seg[l.segment], L = lengthOf(q.pts), f = l.forward ? 1 : -1, a = along(q.pts, f > 0 ? s / l.len * L : L - s / l.len * L), dv = q.divider * f, dl = Math.hypot(a.d.x, a.d.z) || 1; out.push({ x: a.p.x, y: a.p.y, z: a.p.z, dx: a.d.x * f / dl, dz: a.d.z * f / dl, b: a.b * f, L: q.median > .5 ? dv + q.median / 2 : -q.halfWidth, R: q.halfWidth, me: dv + q.median / 2 + (l.index + .5) * q.laneWidth, on: dv - q.median / 2 - q.laneWidth * .5, open: false }); }
        else { w.laneAt(l, s, o); const p = out[out.length - 1]; out.push({ x: o.pos.x, y: o.pos.y, z: o.pos.z, dx: o.dir.x, dz: o.dir.z, b: 0, L: -9, R: 9, me: 0, on: -4, open: true }); }
      }
      s -= l.len; const end = w.lanes[l.id], h = l.pts, d0 = Math.atan2(h[h.length - 1].x - h[h.length - 2].x, h[h.length - 1].z - h[h.length - 2].z); let best = null, bk = 9;
      for (const n of l.next) { const m = w.lanes[n], p = m.pts, a = Math.atan2(p[p.length - 1].x - p[0].x, p[p.length - 1].z - p[0].z), k = Math.abs(Math.atan2(Math.sin(a - d0), Math.cos(a - d0))); if (k < bk) { bk = k; best = m; } } l = best; }
    return out;
  }
  const at = (p, c, h) => ({ x: p.x - p.dz * c, y: p.y + p.b * c + h, z: p.z + p.dx * c }), tmp = new V3();
  function px(q) { tmp.set(q.x, q.y, q.z).applyMatrix4(gfx.camera.matrixWorldInverse); if (tmp.z > -1) return null; const d = tmp.length(); tmp.applyMatrix4(gfx.camera.projectionMatrix); return { x: (tmp.x * .5 + .5) * W - .5, y: (tmp.y * .5 + .5) * H - .5, d }; }
  const lum = (Y, x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, k = j * W + i; return Y[k] * (1 - u) * (1 - v) + Y[k + 1] * u * (1 - v) + Y[k + W] * (1 - u) * v + Y[k + W + 1] * u * v; };
  const cls = (x, y) => pos[(Math.round(y) * W + Math.round(x)) * 4 + 3], far = (x, y) => { const k = (Math.round(y) * W + Math.round(x)) * 4; if (!pos[k + 3]) return 1e9; const c = gfx.camera.position; return Math.hypot(pos[k] - c.x, pos[k + 1] - c.y, pos[k + 2] - c.z); }, inside = (p) => p && p.x > 2 && p.y > 2 && p.x < W - 3 && p.y < H - 3;
  const mine = (x, y) => cls(x, y) === 6 && far(x, y) < 14;
  const N = 20;
  /** One edge of the road at distance s0. side -1 left, 1 right. */
  function edge(Y, R, s0, side) {
    const S = []; let opened = 0; for (let i = 0; i < N; i++) { const p = R[Math.round(s0 * (.86 + .30 * i / (N - 1)) / 2)]; if (!p || p.open) { opened++; continue; } S.push(p); } if (S.length < 6) return { open: 1 };
    // can the asphalt next to that edge be seen at all?
    let hid = 0, out = 0, own = 0; for (const p of S) { const q = px(at(p, (side < 0 ? p.L : p.R) - side * 1.6, .05)); if (!inside(q)) { out++; continue; } if (mine(q.x, q.y)) { own++; continue; } if (far(q.x, q.y) < q.d * .93 - 1) hid++; } if (out > S.length * .5) return { out: 1 }; if (own > S.length * .5) return { own: 1 };
    const blocked = hid > (S.length - out) * .6; let best = 0, where = 0, noise = 0, at0 = 0; const perPx = (() => { const a = px(at(S[S.length >> 1], side < 0 ? S[S.length >> 1].L : S[S.length >> 1].R, 0)), b = px(at(S[S.length >> 1], (side < 0 ? S[S.length >> 1].L : S[S.length >> 1].R) + side, 0)); return a && b ? 1 / Math.max(.05, Math.hypot(a.x - b.x, a.y - b.y)) : 1; })(), win = Math.max(.35, perPx * .9), du = Math.min(.25, win / 2), n0 = Math.ceil(-9 / du), n1 = Math.ceil(14 / du), res = {}; let land = 0, ln = 0, road = 0, rn = 0;
    for (const h of [.03, .5, .95]) {
      const P = [], C = []; for (let i = n0; i <= n1; i++) { let s = 0, n = 0; const v = []; for (const p of S) { const q = px(at(p, (side < 0 ? p.L : p.R) + side * i * du, h)); if (!inside(q) || mine(q.x, q.y)) continue; const l = lum(Y, q.x, q.y); v.push(l); if (h < .1) { if (i * du > .8 && i * du < 5) { land += l; ln++; } else if (i * du < -2.6) { road += l; rn++; } } } if (v.length < 4) { P.push(NaN); continue; } // things on posts are there one moment in five: take the upper half
        v.sort((a, b) => b - a); const m = h < .1 ? v.length : Math.ceil(v.length / 2); for (let k = 0; k < m; k++) s += v[k]; P.push(s / m); }
      const k = Math.max(1, Math.round(win / du)), mean = (a, b) => { let s = 0, n = 0; for (let i = a; i <= b; i++) { const v = P[i]; if (v === v && v !== undefined) { s += v; n++; } } return n ? s / n : NaN; }, all = []; let mb = 0, mw = 0;
      for (let i = k; i < P.length - k; i++) { const u = (i + n0) * du, a = mean(i - k, i - 1), b = mean(i + 1, i + k), c = P[i], st = Math.abs(a - b) / (a + b + 2 * FLARE), e = (a + b) / 2, li = Math.abs(c - e) / (c + e + 2 * FLARE), v = Math.max(st, li); if (v !== v) continue; if (u > -2.5 && u < 2.4) { if (v > mb) { mb = v; mw = u; } } else if (u > 3) all.push(v); }
      all.sort((a, b) => a - b); const p80 = all.length ? all[Math.floor(all.length * .8)] : 0; res[h] = [mb, p80]; if (mb > best) { best = mb; where = mw; at0 = h; noise = p80; }
    }
    return { c: +best.toFixed(3), h: at0, u: +where.toFixed(1), noise: +noise.toFixed(3), strong: +Object.values(res).reduce((m, [a, b]) => (a >= .3 || a >= b ? Math.max(m, a) : m), 0).toFixed(3), blocked, land: ln ? +(land / ln).toFixed(4) : null, road: rn ? +(road / rn).toFixed(4) : null };
  }
  /** Which way the road turns within the next 4 seconds: 1 = to the right, so the outer side is the left one. */
  function bendOf(R, len) { const a = R[0], n = Math.min(R.length - 1, Math.round(len / 2)); let m = 0; for (let i = 0; i <= n; i++) { const k = Math.atan2(a.dx * R[i].dz - a.dz * R[i].dx, a.dx * R[i].dx + a.dz * R[i].dz); if (Math.abs(k) > Math.abs(m)) m = k; } return m; }
  function car(Y0, Y1, q, D) {
    const c = px({ x: q.x, y: q.y + .7, z: q.z }); if (!inside(c)) return { out: 1 }; const wide = Math.max(2.2, 1.9 / D * gfx.camera.projectionMatrix.elements[0] * W / 2), rad = Math.min(90, Math.max(12, wide * 2.2)), A = [], B = []; let burnt = 0, on = 0, bodyS = 0, bodyN = 0, backS = 0, backN = 0, veil = 0, vn = 0;
    for (let y = Math.max(0, Math.floor(c.y - rad)); y <= Math.min(H - 1, c.y + rad); y++) for (let x = Math.max(0, Math.floor(c.x - rad * 1.3)); x <= Math.min(W - 1, c.x + rad * 1.3); x++) { const k = y * W + x, a = Y0[k], b = Y1[k], d = Math.hypot(x - c.x, y - c.y); if (Math.abs(b - a) > .012 + .2 * a && !mine(x, y)) { A.push(b); on++; } B.push(a); if (b > .8 && a < .8) burnt++; const m = pos[k * 4 + 3]; if (m >= 5 && far(x, y) > 14) { if (b < .5) { bodyS += b; bodyN++; } } else if (d < wide * 1.6 + 6) { backS += a; backN++; } if (m === 1 && d < rad) { veil += (b - a); vn++; } }
    A.sort((a, b) => b - a); B.sort((a, b) => a - b); const n = Math.max(3, Math.min(6, A.length)), top = A.length >= 3 ? A.slice(0, n).reduce((s, v) => s + v, 0) / n : 0, m = B.reduce((s, v) => s + v, 0) / (B.length || 1), p95 = B[Math.floor(B.length * .95)] ?? 0, body = bodyN ? bodyS / bodyN : 0, back = backN ? backS / backN : 0;
    return { area: A.length, c: +((top - m) / (top + m + 2 * FLARE)).toFixed(3), over: +((top - p95) / (top + p95 + 2 * FLARE)).toFixed(3), body: +(Math.abs(body - back) / (body + back + 2 * FLARE)).toFixed(3), bodyPx: bodyN, burnt, veil: +(veil / (vn || 1)).toFixed(4) };
  }
  let ready = false;
  return window.sight = {
    SEE,
    async setup(o) { __wl.manual(); if (!ready) { ready = true; __wl.seed(5); __wl.play('roam', 'free'); g.settings.set({ flashes: false }); Object.assign(gfx, o.gfx ?? {}); g.traffic.setEnabled(false); g.traffic.fixedUpdate = () => {}; g.rivals.clear?.(); g.rivals.fixedUpdate = () => {}; for (const v of [...g.vehicles.list]) if (v !== g.vehicles.player) g.vehicles.despawn(v); g.sky.autoWeather = false; g.sky.clockSpeed = 0; gfx.pipe.final.uniforms.uGrain.value = 0; const R = await import('/src/world/roads.ts'); this.along = R.along; this.lengthOf = R.lengthOf; __wl.input({ throttle: 1, boost: true }); } if (o.settings) g.settings.set(o.settings); },
    /** One place, one speed, one weather. */
    look(road, f, way, kmh, weather, hour, T, TCAR, shot) {
      const v = kmh / 3.6, L = laneOf(road, way), total = L.reduce((s, l) => s + l.len, 0); let left = total * f, l = L[0]; for (const q of L) { l = q; if (left <= q.len) break; left -= q.len; } const s0 = Math.min(left, l.len - 2), R = route(l, s0, v * 5, this.along, this.lengthOf), p0 = R[0], P = at(p0, p0.me, .1), h = Math.atan2(-p0.dx, -p0.dz), pl = g.vehicles.player;
      const put = (sp) => { g.vehicles.place(pl, P, h, sp, true); pl.boost = 1; }; put(0); g.camera.cut(); if (g.sky.preset !== weather) __wl.weather(weather, 0); g.sky.setHour(hour); g.sky.w.hour = hour; __wl.step(40, 'none'); for (let i = 0; i < 4000 && w.pending; i++) __wl.step(1, 'none'); /* the far parts of the city are still coming in */ put(v); __wl.step(2, 'none'); put(v);
      const Y0 = draw(); mask(); const base = new Float32Array(pos), pic = shot ? r.domElement.toDataURL('image/png') : null; const o = { road, f, way, kmh, weather, bend: +bendOf(R, v * 3.5).toFixed(2), edges: [], cars: [] }; o.at = [Math.round(P.x), Math.round(P.y), Math.round(P.z)]; const real = pl.speed * 3.6; o.real = Math.round(real);
      { let hot = 0, n = 0; for (let k = 0; k < W * H; k++) if (pos[k * 4 + 3] === 1 && !mine(k % W, (k / W) | 0)) { n++; if (Y0[k] > .4) hot++; } o.hot = +(100 * hot / (n || 1)).toFixed(1); } // share of tarmac, paint and pavement that is burnt bright
      for (const t of T) o.edges.push([t, edge(Y0, R, v * t, -1), edge(Y0, R, v * t, 1)]); const marks = shot ? T.map((t) => { const p = R[Math.round(v * t / 2)]; return p ? [px(at(p, p.L, 0)), px(at(p, p.R, 0)), px(at(p, p.on, .7))].map((q) => q && [q.x, H - q.y]) : null; }) : null;
      const pics = []; for (const t of TCAR) { // the same moment again with one more car in it
        const D = (v + 15) * t, p = R[Math.round(D / 2)]; if (!p) { o.cars.push([t, { out: 1 }]); continue; } const q = at(p, p.on, .05), c = px({ ...q, y: q.y + .8 }); pos.set(base); if (!inside(c)) { o.cars.push([t, { out: 1 }]); continue; } if (mine(c.x, c.y)) { o.cars.push([t, { own: 1 }]); continue; } const blocked = far(c.x, c.y) < c.d * .95 - 2;
        const n = g.vehicles.spawn('sedan', 'traffic', q, Math.atan2(p.dx, p.dz), { speed: 15 }); put(v); const Y1 = draw(); if (t < 1) mask(); const s = car(Y0, Y1, q, D); s.blocked = blocked; if (t < 1) { s.with = T.filter((x) => x <= 2.5).map((x) => [x, edge(Y1, R, v * x, -1), edge(Y1, R, v * x, 1)]); } o.cars.push([t, s]); if (shot) pics.push([t, r.domElement.toDataURL('image/png')]); g.vehicles.despawn(n); }
      return { o, pic, pics, marks };
    },
  };
})()`;

const SEE = .10, seen = (e, k) => (e.open || e.out || e.own ? null : e.strong >= SEE * k);
/** Seconds up to which every moment is seen. Gaps where nothing can be said (junction, behind your own car) are skipped; one dark spot of a quarter second is forgiven when the next moment is fine again. */
function reach(list, ok) { let last = 0, star = false; for (let i = 0; i < list.length; i++) { const [t, a] = list[i]; if (a === null) { continue; } if (a === 'hidden') { star = true; break; } if (a) { last = t; continue; } const nx = list.slice(i + 1).find((q) => q[1] !== null); if (nx && nx[1] === true && nx[0] - t <= .3 && last) continue; return { t: last, star: false }; } return { t: last, star: star || last < list.at(-1)[0] }; }
export function sum(o) {
  const side = (k, more = 1) => reach(o.edges.map((e) => { const a = e[k], s = seen(a, more); return [e[0], s === false && a.blocked ? 'hidden' : s]; })), L = side(1), R = side(2), pick = (a, b) => (val(a) <= val(b) ? a : b), B = side(o.bend > 0 ? 1 : 2, 1.5);
  const cars = o.cars.map(([t, c]) => [t, c.out || c.own ? null : c.area >= 3 && c.c >= .25 && c.over >= .05 ? true : c.blocked ? 'hidden' : false]), C = reach(cars), near = o.cars.find(([t, c]) => c.body !== undefined && !c.blocked)?.[1], w = o.cars[0][1].with; const withCar = w ? pick(reach(w.map((e) => [e[0], seen(e[1], 1) === false && e[1].blocked ? 'hidden' : seen(e[1], 1)])), reach(w.map((e) => [e[0], seen(e[2], 1) === false && e[2].blocked ? 'hidden' : seen(e[2], 1)]))) : null;
  const land = o.edges.filter((e) => e[0] <= 1.5).flatMap((e) => [e[1].land, e[2].land]).filter((x) => x > 0), dark = land.length ? Math.min(...land) : null; return { hot: o.hot, road: pick(L, R), bend: B, car: C, withCar, body: near ? near.body : null, burnt: near ? near.burnt : null, dark };
}
const val = (r) => (r.star ? 99 : r.t), show = (r) => (r ? (r.star ? `${r.t.toFixed(2)}*` : r.t.toFixed(2)) : '-').padStart(6);
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const G = await open('index.html?full&baked', { scale: +opt('scale', 1), timeout: 100 }), only = opt('d', '') ? opt('d').split(',') : null, speeds = opt('kmh', '210,290').split(',').map(Number), skies = opt('weather', 'clear,rain,fog').split(','), hour = +opt('hour', 0), dir = opt('shots', ''), road = opt('road', ''), rows = []; await G.ev(LIB); await G.ev(`sight.setup(${JSON.stringify({ settings: JSON.parse(opt('set', 'null')) })})`); if (dir) fs.mkdirSync(dir, { recursive: true });
  const old = opt('compare', '') ? JSON.parse(fs.readFileSync(opt('compare'), 'utf8')) : null; if (old) for (const o of old) o.sum = sum(o); if (opt('eval', '')) console.log(await G.ev(opt('eval'))); console.log('place'.padEnd(26), 'km/h sky      road   bend    car  +car   body burnt  land  hot%', old ? '   before: road bend car' : '');
  for (const weather of skies) for (const [d, rd, f, way] of VIEWS) { if (only && !only.includes(d) || road && !rd.includes(road)) continue; for (const kmh of speeds) {
    const { o, pic, pics, marks } = await G.ev(`sight.look('${rd}',${f},${way},${kmh},'${weather}',${hour},${JSON.stringify(T)},${JSON.stringify(TCAR)},${!!dir})`); o.d = d; o.sum = sum(o); rows.push(o); const s = o.sum, b = old?.find((q) => q.road === rd && q.f === f && q.way === way && q.kmh === kmh && q.weather === weather)?.sum;
    if (dir) { const n = `${d}_${rd}_${Math.round(f * 100)}_${kmh}_${weather}`; const put = (u, x) => fs.writeFileSync(path.join(dir, `${n}${x}.png`), Buffer.from(u.split(',')[1], 'base64')); put(pic, ''); for (const [t, u] of pics) if (t < 1 || t === 2.5) put(u, `_car${t}`); fs.writeFileSync(path.join(dir, n + '.json'), JSON.stringify(marks)); }
    console.log(`${(d + ' ' + rd + ' ' + f + (way < 0 ? ' back' : '')).padEnd(26)} ${kmh} ${weather.padEnd(6)}`, show(s.road), show(s.bend), show(s.car), show(s.withCar), String(s.body ?? '-').padStart(6), String(s.burnt ?? '-').padStart(5), String(s.dark ?? '-').padStart(6), String(s.hot).padStart(5), b ? `   ${show(b.road)} ${show(b.bend)} ${show(b.car)} ${b.hot}` : '');
  } }
  const n = rows.length, share = (k) => rows.filter((o) => o.sum[k] && val(o.sum[k]) >= TARGET).length; console.log(`\n${n} drives. At least ${TARGET} s (or as far as the land allows): road ${share('road')}, bend ${share('bend')}, oncoming car ${share('car')}, road with an oncoming car 0.6 s away ${share('withCar')}`);
  if (opt('out', '')) fs.writeFileSync(opt('out'), JSON.stringify(rows)); if (G.errors.length) console.log('ERRORS', G.errors.slice(0, 3)); await G.close(); process.exit(0);
}
