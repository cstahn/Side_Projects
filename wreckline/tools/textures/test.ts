/** Test page for the texture layers with the real game shader. tools/textures/test.html?view=sheet&from=0 | street | far | road, light=day */
import * as THREE from 'three';
import { Gfx } from '../../src/render/gfx';
import { midnight, U, type Variant } from '../../src/render/midnight';
import { Kind } from '../../src/render/kinds';
import { LAYERS, LAYER_NAMES, layerRect, rectNames, type LayerDef, type LayerName } from '../../src/render/layers';
import { loadTextureArray } from '../../src/render/textures';

const W = window as any; W.__ready = false; const Q = new URLSearchParams(location.search), q = (k: string, d: string) => Q.get(k) ?? d;
const gfx = new Gfx(document.querySelector('canvas')!); gfx.autoScale = false;
type P3 = [number, number, number];
const batch = new Map<Variant, { p: number[]; n: number[]; c: number[]; m: number[]; uv: number[]; c2: number[]; i: number[] }>();
const hex = (h: number) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
/** corners: bottom left, bottom right, top right, top left as seen from the front */
function quad(v: Variant, a: P3, b: P3, c: P3, d: P3, r: { u0: number; v0: number; u1: number; v1: number }, layer: number, kind: number, col: number, col2: number, gloss = 0, glow = 0): void {
  let g = batch.get(v); if (!g) batch.set(v, (g = { p: [], n: [], c: [], m: [], uv: [], c2: [], i: [] })); const k = g.p.length / 3, A = new THREE.Vector3(...a), n = new THREE.Vector3(...b).sub(A).cross(new THREE.Vector3(...d).sub(A)).normalize();
  g.p.push(...a, ...b, ...c, ...d); g.uv.push(r.u0, r.v0, r.u1, r.v0, r.u1, r.v1, r.u0, r.v1); for (let i = 0; i < 4; i++) { g.n.push(n.x, n.y, n.z); g.c.push(...hex(col), 255); g.m.push(kind, gloss * 255, glow * 255, 0); g.c2.push(...hex(col2), layer); } g.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
}
function wall(name: LayerName, x: number, y: number, z: number, w: number, h: number, o: { col?: number; col2?: number; glow?: number; ry?: number; v?: Variant } = {}): void {
  const L = LAYERS[name] as LayerDef, s = Math.sin(o.ry ?? 0), c = Math.cos(o.ry ?? 0), k = L.use === 'window' ? Kind.WINDOW : Kind.MATTE;
  quad(o.v ?? 'world', [x, y, z], [x + w * c, y, z - w * s], [x + w * c, y + h, z - w * s], [x, y + h, z], { u0: 0, v0: 0, u1: w / L.tile[0], v1: h / L.tile[1] }, L.index, k, o.col ?? L.col, o.col2 ?? L.col2, 0, o.glow ?? .45);
}
function pic(name: 'billboards' | 'neon' | 'posters' | 'wires' | 'foliage' | 'markings', r: string, x: number, y: number, z: number, w: number, h: number, o: { kind?: number; glow?: number; col?: number; flat?: boolean; reps?: number; ry?: number; v?: Variant } = {}): void {
  const R = { ...(layerRect as any)(name, r) }; if (o.reps) { if (R.tileU) R.u1 = R.u0 + o.reps; else R.v1 = R.v0 + o.reps; } const s = Math.sin(o.ry ?? 0), c = Math.cos(o.ry ?? 0);
  if (o.flat) quad(o.v ?? 'road', [x, y, z], [x + w, y, z], [x + w, y, z - h], [x, y, z - h], R, LAYERS[name].index, Kind.CUTOUT, o.col ?? 0xffffff, 0);
  else quad(o.v ?? 'world', [x, y, z], [x + w * c, y, z - w * s], [x + w * c, y + h, z - w * s], [x, y + h, z], R, LAYERS[name].index, o.kind ?? Kind.SCREEN, o.col ?? 0xffffff, 0, 0, o.glow ?? .5);
}
function ground(name: LayerName, x: number, z: number, w: number, d: number, v: Variant = 'road'): void { const L = LAYERS[name] as LayerDef; quad(v, [x, 0, z], [x + w, 0, z], [x + w, 0, z - d], [x, 0, z - d], { u0: x / L.tile[0], v0: 0, u1: (x + w) / L.tile[0], v1: d / L.tile[1] }, L.index, Kind.MATTE, L.col, L.col2, .3); }
const lamps: any[] = [], lamp = (x: number, z: number, color: number, intensity = 1.4, radius = 15, y = 7.5) => lamps.push({ x, y, z, color, intensity, radius, halo: 1.8 });
const cam = gfx.camera; let at: P3 = [0, 1.4, 6], look: P3 = [0, 3, -20];

function street(): void {
  const D = 200; ground('asphalt', -7, 10, 14, D); ground('pavement', -12, 10, 5, D); ground('pavement', 7, 10, 5, D);
  for (let z = 10; z > -D; z -= 8) { pic('markings', 'solid', -6.7, .02, z, .375, 8, { flat: true, reps: 1 }); pic('markings', 'solid', 6.3, .02, z, .375, 8, { flat: true, reps: 1 }); pic('markings', 'double_yellow', -.31, .02, z, .625, 8, { flat: true, reps: 1 }); pic('markings', 'dash', -3.6, .02, z, .375, 8, { flat: true, reps: 1 }); pic('markings', 'dash', 3.2, .02, z, .375, 8, { flat: true, reps: 1 }); }
  pic('markings', 'slow', .6, .021, -3, 3, 2.6, { flat: true }); pic('markings', 'arrow_right', 4.2, .021, -9, 1.6, 4.2, { flat: true }); pic('markings', 'arrow_left', 1.0, .021, -9, 1.6, 4.2, { flat: true }); pic('markings', 'manhole', -2.6, .021, -2, 1, 1, { flat: true }); pic('markings', 'drain', 5.4, .021, -1, .9, .9, { flat: true });
  for (let i = 0; i < 2; i++) pic('markings', 'zebra', -6 + i * 5, .021, -18, 5, 3, { flat: true }); for (let i = 0; i < 2; i++) pic('markings', 'checker', -6 + i * 6, .021, -26, 6, 1.1, { flat: true });
  const shops: LayerName[] = ['shopNoodle', 'shopArcade', 'shopGarage', 'shopStore'], up: LayerName[] = ['office', 'deco', 'apartment', 'brick', 'ribbon', 'curtain', 'warehouse'];
  let k = 0; for (const [x, s] of [[-12, 1], [12, -1]] as const) for (let b = 0; b < 9; b++) {
    const z0 = 10 - b * 24, n = up[(b * 2 + (s > 0 ? 0 : 3)) % up.length], H = [28, 42, 24, 12, 35, 84, 16][(b * 2 + (s > 0 ? 0 : 3)) % up.length], ry = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    for (let i = 0; i < 4; i++) wall(k % 5 === 4 ? 'shutter' : shops[k % 4], x, 0, s > 0 ? z0 - i * 6 : z0 - 24 + i * 6, 6, 4, { ry, glow: .35 }), k++; wall(n, x, 4, s > 0 ? z0 : z0 - 24, 24, H, { ry, glow: .4 });
    const signs = rectNames('neon'), sg = signs[(b * 3 + (s > 0 ? 0 : 5)) % signs.length], R = layerRect('neon', sg), h = R.aspect > 3 ? 1.6 : R.aspect < 1 ? 4 : 2.2; pic('neon', sg, x + s * 1.9 - h * R.aspect / 2, 5.2, z0 - 9, h * R.aspect, h, { glow: .55 }); lamp(x + s * 4.5, z0 - 6, b % 2 ? 0xff9a3c : 0xff8424); lamp(x + s * 2, z0 - 15, [0x29e0ff, 0xff2e9a, 0x4dffa6][b % 3], .9, 10, 4);
  }
  pic('billboards', 'overkill', -11.8, 14, -30, 14, 7, { glow: .42 }); pic('billboards', 'wreckline', 1, 17, -58, 14, 7, { glow: .42 }); pic('posters', 'sign_dontstop', 7.6, 2.2, -8, 1.3, 1.3, { kind: Kind.CUTOUT, v: 'prop' }); pic('posters', 'guide_candy', 7.2, 5, -20, 6, 1.5, { glow: .25 });
  pic('foliage', 'palm_frond_a', 8, 5, -12, 4, 2, { kind: Kind.CUTOUT, v: 'prop' }); at = [1.8, 1.7, 8]; look = [-.6, 3.2, -20];
}
function sheet(from: number): void {
  const cols = 4; for (let i = 0; i < 8; i++) {
    const n = LAYER_NAMES[from + i], L = LAYERS[n] as LayerDef, x = (i % cols) * 11 - 22, y = i < cols ? 11 : 0; lamp(x + 5, 5, i % 2 ? 0xffe0c0 : 0xffb070, 1.5, 14);
    if (L.use === 'picture') { quad('world', [x, y, -.05], [x + 10.4, y, -.05], [x + 10.4, y + 10.4, -.05], [x, y + 10.4, -.05], { u0: 0, v0: 0, u1: 1, v1: 1 }, 0, Kind.MATTE, 0x1a1c28, 0); quad('world', [x, y, 0], [x + 10.4, y, 0], [x + 10.4, y + 10.4, 0], [x, y + 10.4, 0], { u0: 0, v0: 0, u1: 1, v1: 1 }, L.index, n === 'neon' || n === 'billboards' ? Kind.SCREEN : Kind.CUTOUT, 0xffffff, 0, 0, n === 'neon' || n === 'billboards' ? .3 : 0); }
    else quad('world', [x, y, 0], [x + 10.4, y, 0], [x + 10.4, y + 10.4, 0], [x, y + 10.4, 0], { u0: 0, v0: 0, u1: 1, v1: 1 }, L.index, L.use === 'window' ? Kind.WINDOW : Kind.MATTE, L.col, L.col2, 0, .5);
  }
  U.uAmbUp.value.set(0xaab0ff).multiplyScalar(.5); U.uAmbDn.value.set(0xaab0ff).multiplyScalar(.5); at = [0 - .2, 10.7, 34]; look = [-.2, 10.7, 0];
}
function far(): void {
  ground('asphalt', -40, 10, 80, 300); ['motel', 'open', 'wheel', 'cat', 'hotel', 'arrow'].forEach((n, i) => [12, 30, 60, 120].forEach((z, j) => { const R = layerRect('neon', n as any), h = 2.6; pic('neon', n, -16 + i * 5 + j * -5 + j * j * -1.5, 1 + j * 3.4, -z, h * R.aspect, h, { glow: .5 }); }));
  [6, 18, 40, 90].forEach((z, j) => { pic('wires', 'chainlink', 13 + j * 9, 0, -z, 10, 2.5, { kind: Kind.CUTOUT, reps: 2, v: 'prop' }); pic('foliage', 'tree', 14 + j * 9, 3 + j * 2, -z - 1, 5, 5, { kind: Kind.CUTOUT, v: 'prop' }); lamp(15 + j * 9, -z + 3, 0xff9a3c); }); at = [6, 2.2, 6]; look = [8, 4, -30];
}
function band(name: 'hazard' | 'boardwalk', r: string, x: number, y: number, z: number, w: number, h: number, flat: boolean, v: Variant = 'world'): void {
  const L = LAYERS[name] as LayerDef, R = L.rects![r], rows = Math.round(h / 2); for (let i = 0; i < rows; i++) { const q0 = { u0: x / 4, u1: (x + w) / 4, v0: R.v0, v1: R.v1 }; if (flat) quad('road', [x, .01, z - i * 2], [x + w, .01, z - i * 2], [x + w, .01, z - i * 2 - 2], [x, .01, z - i * 2 - 2], q0, L.index, Kind.MATTE, L.col, L.col2, .2); else quad(v, [x, y + i * 2, z], [x + w, y + i * 2, z], [x + w, y + i * 2 + 2, z], [x, y + i * 2 + 2, z], q0, L.index, Kind.MATTE, L.col, L.col2, 0); }
}
/** Rows of walls with the ground that goes with them, 30 m apart in x. Camera stops: __go(0..5) */
function yard(): void {
  const st = (i: number) => i * 60; let x = st(0); const pool = (x0: number) => { lamp(x0 + 4, 2, 0xff9a3c, 1.3, 14); lamp(x0 + 15, 1, 0x29e0ff, .8, 10, 5); lamp(x0 + 22, 3, 0xff8424, 1.2, 14); };
  ground('asphalt', x, 12, 28, 24); [0x2a6a8a, 0xa03a2c, 0x3f7a4a, 0xb8842a].forEach((c, i) => wall('container', x + 1 + (i % 2) * 6.4, i > 1 ? 2.6 : 0, -6, 6.1, 2.6, { col: c })); wall('corrugated', x + 14, 0, -6, 6, 6); wall('shutter', x + 20.4, 0, -6, 3, 3); wall('shutter', x + 23.4, 0, -6, 3, 3, { col2: 0x4dffa6 }); pic('wires', 'chainlink', x + 1, 0, -1.5, 10, 2.5, { kind: Kind.CUTOUT, glow: 0, reps: 2, v: 'prop' }); pic('wires', 'razorwire', x + 1, 2.5, -1.5, 10, .65, { kind: Kind.CUTOUT, glow: 0, reps: 2, v: 'prop' }); pool(x);
  x = st(1); ground('concrete', x, 12, 28, 24); wall('warehouse', x, 0, -6, 24, 8, { glow: .7 }); band('hazard', 'hazard', x + 24, 0, -6, 4, 2, false); band('hazard', 'tread', x + 24, 2, -6, 4, 4, false); pool(x);
  x = st(2); ground('sand', x, 12, 14, 24); ground('grass', x + 14, 12, 14, 24); wall('rock', x, 0, -6, 16, 8); wall('planks', x + 16, 0, -6, 6, 4); pic('foliage', 'agave', x + 6, 0, -3, 1.6, 1.6, { kind: Kind.CUTOUT, glow: 0, v: 'prop' }); pic('foliage', 'scrub', x + 9, 0, -2, 1.6, 1.6, { kind: Kind.CUTOUT, glow: 0, v: 'prop' }); pic('foliage', 'grass_tuft', x + 18, 0, -2, 1, 1, { kind: Kind.CUTOUT, glow: 0, v: 'prop' }); pic('foliage', 'bush', x + 20, 0, -3, 2.6, 1.3, { kind: Kind.CUTOUT, glow: 0, v: 'prop' }); pic('foliage', 'cypress', x + 23, 0, -4, 2.4, 4.8, { kind: Kind.CUTOUT, glow: 0, v: 'prop' }); pool(x);
  x = st(3); band('boardwalk', 'planks', x, 0, 12, 14, 24, true); band('boardwalk', 'cobbles', x + 14, 0, 12, 14, 24, true); wall('tunnel', x, 0, -6, 12, 4); wall('brick', x + 12, 0, -6, 6, 6); wall('shopNoodle', x + 18, 0, -6, 6, 4, { glow: .3 }); wall('deco', x, 4, -6.1, 24, 14, { glow: .4 }); pic('wires', 'railing', x, 0, -2, 8, 1, { kind: Kind.CUTOUT, glow: 0, reps: 1, v: 'prop' }); pool(x);
  x = st(4); ground('roof', x, 12, 28, 24); wall('concrete', x, 0, -6, 12, 4); ['poster_show', 'poster_bumper', 'poster_notice', 'poster_crew', 'poster_ices'].forEach((n, i) => pic('posters', n, x + .6 + i * 1.6, .7, -5.95, 1.4, 1.8, { kind: Kind.CUTOUT, glow: 0 })); ['sign_crash', 'sign_speed', 'sign_danger', 'sign_turn'].forEach((n, i) => pic('posters', n, x + 13 + i * 1.7, 1, -5, 1.5, 1.5, { kind: Kind.CUTOUT, glow: 0, v: 'prop' })); pic('posters', 'chevrons', x + 13, 3, -5, 4, 1, { glow: .1 }); pic('posters', 'guide_redrock', x + 18, 3, -5, 4, 1, { glow: .25 }); pic('billboards', 'nope', x + 12, 5, -6, 8, 4, { glow: .3 }); pic('billboards', 'visit', x + 20.5, 5, -6, 8, 4, { glow: .3 }); pic('billboards', 'noodles', x + 3, 5, -6, 8, 4, { glow: .3 }); pool(x);
  W.stop = (i: number) => W.go([st(i) + 13, 2.6, 7.5], [st(i) + 13, 2.5, -6], 66); at = [13, 2.6, 7.5]; look = [13, 2.5, -6];
}
(async () => {
  const t0 = performance.now(), tex = await loadTextureArray(gfx.renderer, (p) => { W.__p = p; }); W.__ms = Math.round(performance.now() - t0); U.uTex.value = tex; for (const l of Object.values(LAYERS) as LayerDef[]) if (l.cells) U.uCells.value[l.index].set(l.cells[0], l.cells[1]);
  const d = tex.image.data as unknown as Uint8Array; W.__mean = LAYER_NAMES.map((n, i) => [0, 1, 2, 3].map((k) => { let s = 0; const o = i * 512 * 512 * 4; for (let j = k; j < 512 * 512 * 4; j += 4) s += d[o + j]; return +(s / 262144 / 255).toFixed(3); }));
  W.__px = (i: number, x: number, y: number) => Array.from(d.subarray((i * 262144 + y * 512 + x) * 4, (i * 262144 + y * 512 + x) * 4 + 4)); W.__err = gfx.renderer.getContext().getError();
  const v = q('view', 'street'); if (v === 'sheet') sheet(+q('from', '0')); else if (v === 'far') far(); else if (v === 'yard') yard(); else street();
  for (const [name, g] of batch) { const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2)); b.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(g.c), 4, true)); b.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(g.m), 4)); b.setAttribute('aCol2', new THREE.BufferAttribute(new Uint8Array(g.c2), 4)); b.setIndex(g.i); const m = new THREE.Mesh(b, midnight(name, name === 'prop' ? { side: THREE.DoubleSide } : {})); m.frustumCulled = false; if (name === 'road') m.renderOrder = 1; gfx.scene.add(m); if (name !== 'road') gfx.reflect(m); }
  gfx.setLamps(lamps, { minX: -120, maxX: v === 'yard' ? 300 : 120, minZ: -260, maxZ: 60 }, () => 0);
  if (q('light', '') === 'day') { U.uNight.value = 0; U.uSunCol.value.set(0xffc98a).multiplyScalar(2.6); U.uSunDir.value.set(.5, .45, .6).normalize(); U.uAmbUp.value.set(0x7f9fd8).multiplyScalar(.8); U.uAmbDn.value.set(0x9a6a5a).multiplyScalar(.5); U.uSkyTop.value.set(0x2f6f9f); U.uSkyHor.value.set(0xe8b27a); }
  U.uWet.value = +q('wet', '.55'); const go = (p: P3 = at, l: P3 = look, fov = v === 'sheet' ? 36 : 60) => { cam.fov = fov; cam.updateProjectionMatrix(); cam.position.set(...p); cam.lookAt(...l); gfx.pipe.cut = true; for (let i = 0; i < 2; i++) { gfx.begin(); gfx.update(.016, .016); gfx.render(.016); } }; W.go = go; go(); W.__ready = true;
})().catch((e) => { console.error(e); W.__ready = true; });
