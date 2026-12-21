/**
 * Model viewer with the real game shader.
 *   viewer.html?pack=cars#rivet              one mesh
 *   viewer.html?pack=props#p_bin,p_bench     several side by side; #p_* takes everything with that prefix
 * Query: pack=cars|props|<any file in public/assets without .bin>, view=34f|34r|side|front|rear|top|low, paint=ff3b2f, paint2=f4f7ff, glow=29e0ff,
 *        light=night|studio|day, cols=5, spread=1.1, hide=3,4 (part numbers), wet=0.6
 * window.view(name) changes the angle, window.show('a,b') changes the meshes; both are awaitable.
 */
import * as THREE from 'three';
import { Gfx } from '../render/gfx';
import { Assets } from '../render/assets';
import { midnight, U, identityParts } from '../render/midnight';
import { Kind } from '../render/kinds';

declare global { interface Window { __ready?: boolean; view: (v: string) => Promise<void>; show: (n: string) => Promise<void> } }
window.__ready = false;
const Q = new URLSearchParams(location.search), q = (k: string, d: string) => Q.get(k) ?? d;
const canvas = document.querySelector('canvas')!, gfx = new Gfx(canvas); gfx.autoScale = false;
const assets = new Assets(); const wetness = +q('wet', '.55'); U.uWet.value = wetness;
const group = new THREE.Group(); gfx.scene.add(group); let R = 3, cy = .6;

async function floor(): Promise<void> {
  const mods = import.meta.glob('../render/textures.ts'); const load = Object.values(mods)[0];
  if (load) try { U.uTex.value = await ((await load()) as any).loadTextureArray(gfx.renderer); } catch (e) { console.warn('texture array failed', (e as Error).message); }
  const g = new THREE.PlaneGeometry(240, 240, 1, 1); g.rotateX(-Math.PI / 2); const n = 4, col = new Uint8Array(n * 4), mat = new Uint8Array(n * 4), c2 = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { col.set([62, 60, 74, 255], i * 4); mat.set([Kind.MATTE, 60, 0, 0], i * 4); c2.set([20, 20, 30, 1], i * 4); }
  const uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < n; i++) uv.setXY(i, uv.getX(i) * 30, uv.getY(i) * 30);
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4)); g.setAttribute('aCol2', new THREE.BufferAttribute(c2, 4));
  gfx.scene.add(new THREE.Mesh(g, midnight('road')));
}
function lights(): void {
  const L = q('light', 'night'), lamps = [];
  for (let i = -4; i <= 4; i++) { lamps.push({ x: i * 16 + 6, y: 7.5, z: -9, color: 0xff9a3c, intensity: 1.5, radius: 15, halo: 2.2 }, { x: i * 16 - 2, y: 6.5, z: 10, color: i % 2 ? 0x29e0ff : 0xff2e9a, intensity: 1.1, radius: 13, halo: 1.8 }); }
  if (L !== 'day') gfx.setLamps(lamps as any, { minX: -120, maxX: 120, minZ: -120, maxZ: 120 }, () => 0);
  if (L === 'studio') { U.uAmbUp.value.set(0xaab0ff).multiplyScalar(.6); U.uSunCol.value.set(0xffe0c0).multiplyScalar(1.6); }
  if (L === 'day') { U.uNight.value = 0; U.uSunCol.value.set(0xffc98a).multiplyScalar(2.6); U.uSunDir.value.set(-.5, .45, -.6).normalize(); U.uAmbUp.value.set(0x7f9fd8).multiplyScalar(.8); U.uAmbDn.value.set(0x9a6a5a).multiplyScalar(.5); U.uSkyTop.value.set(0x2f6f9f); U.uSkyHor.value.set(0xe8b27a); }
}
async function show(list: string): Promise<void> {
  group.clear(); const names = list.split(',').flatMap((n) => (n.endsWith('*') ? assets.names(n.slice(0, -1)) : [n])), cols = Math.min(names.length, +q('cols', String(Math.ceil(Math.sqrt(names.length * 1.8))))), hide = q('hide', '').split(',').filter(Boolean).map(Number);
  const cell = Math.max(...names.map((n) => { const m = assets.mesh(n); return Math.max(m.hi.x - m.lo.x, m.hi.z - m.lo.z, (m.hi.y - m.lo.y) * .7); })) * +q('spread', '1.15'), rows = Math.ceil(names.length / cols); let top = 0;
  names.forEach((n, i) => {
    const m = assets.mesh(n), car = !!m.meta.piv; let mat: THREE.ShaderMaterial, o: THREE.Mesh;
    if (car) { mat = midnight('car'); mat.uniforms.uPaintA.value.set('#' + q('paint', 'ff3b2f')); mat.uniforms.uPaintB.value.set('#' + q('paint2', 'f4f7ff')); const P = identityParts(); hide.forEach((h) => { P[h * 16] = P[h * 16 + 5] = P[h * 16 + 10] = 0; }); mat.uniforms.uPart.value = P; const g = m.geometry; if (!g.attributes.aDmg) g.setAttribute('aDmg', new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count), 1, true)); o = new THREE.Mesh(g, mat); }
    else { mat = midnight('prop', { side: THREE.DoubleSide }); const im = new THREE.InstancedMesh(m.geometry, mat, 1); im.setMatrixAt(0, new THREE.Matrix4()); im.setColorAt(0, new THREE.Color('#' + q('paint', 'ffffff'))); im.frustumCulled = false; o = im; }
    const centred = m.lo.y > -.02 ? 0 : -m.lo.y; o.position.set(((i % cols) - (cols - 1) / 2) * cell, centred, (Math.floor(i / cols) - (rows - 1) / 2) * cell); group.add(o); gfx.castShadow(o); gfx.reflect(o); top = Math.max(top, m.hi.y - m.lo.y);
  });
  R = names.length === 1 ? Math.hypot(assets.mesh(names[0]).hi.x - assets.mesh(names[0]).lo.x, top, assets.mesh(names[0]).hi.z - assets.mesh(names[0]).lo.z) / 2 : Math.max(cols * cell * .5, rows * cell * .9); cy = names.length === 1 ? top * .45 : top * .3;
  await view(q('view', names.length === 1 ? '34f' : 'sheet'));
}
const DIR: Record<string, [number, number, number]> = { '34f': [-.72, .30, -1], '34r': [.75, .36, 1], side: [-1, .10, .001], front: [0, .14, -1], rear: [0, .16, 1], top: [.001, 1, .02], low: [-.55, .07, -1], sheet: [-.12, .55, -1] };
async function view(v: string): Promise<void> {
  const d = new THREE.Vector3(...(DIR[v] ?? DIR['34f'])).normalize(), cam = gfx.camera; cam.fov = 32; cam.updateProjectionMatrix(); const k = R / Math.sin(THREE.MathUtils.degToRad(16)) * (v === 'sheet' ? .82 : v === 'side' || v === 'top' ? .74 : .80); cam.position.set(d.x * k, cy + d.y * k, d.z * k); cam.lookAt(0, cy, 0); gfx.pipe.cut = true; frame(); frame(); await new Promise((r) => requestAnimationFrame(r));
}
function frame(): void { gfx.begin(); gfx.update(.016, .016); if (Q.has('glow')) gfx.glow.pool(0, .03, 0, 0, 1.35, 2.7, parseInt(q('glow', '29e0ff'), 16), 1.6, 2); gfx.render(.016); }
(async () => {
  const f = await fetch(`./assets/${q('pack', 'cars')}.bin`); assets.addPack(await f.arrayBuffer()); await floor(); lights(); await show(decodeURIComponent(location.hash.slice(1)) || assets.names()[0]);
  window.view = view; window.show = show; window.__ready = true;
})();
