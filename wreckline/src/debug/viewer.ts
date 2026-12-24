/**
 * Model viewer with the real game shader.
 *   viewer.html?pack=cars#rivet              one mesh
 *   viewer.html?pack=props#p_bin,p_bench     several side by side; #p_* takes everything with that prefix
 * Query: pack=cars|props|<any file in public/assets without .bin>, paint=b3122a, paint2=101014, finish=metallic|solid|satin|chrome, cols=5, spread=1.1, hide=3,4 (part numbers), wet=0.6, q=low|medium|high|ultra, lights=1 lamps on,
 *   light=studio|day|night|street   the same measured light as tools/blender/studio.py (public/assets/viewer_light.bin), so both pictures can be laid side by side
 *   light=lamps|sun                 a street of the game at night with lamps on both sides, or its sun
 *   view=34f|34r|side|front|rear|top|low|wheel|lamp|tail|cabin|chase for one car, exactly the cameras of studio.py; props and rows have 34f|34r|side|front|rear|top|low|sheet
 *   dent=0..1 crumpled front, soot=0..1, glow=29e0ff light under the car, ev=0 brighter or darker, plain=1 no post effects of motion
 * window.view(name) changes the angle, window.show('a,b') changes the meshes; both are awaitable.
 */
import * as THREE from 'three';
import { Gfx } from '../render/gfx';
import { Assets, grabPack, lists } from '../render/assets';
import { FINISH, fitCar, midnight, U, identityParts } from '../render/midnight';
import { Kind } from '../render/kinds';
import { applyDent } from '../vehicle/damage';

declare global { interface Window { __ready?: boolean; __gfx?: Gfx; __U?: typeof U; view: (v: string) => Promise<void>; show: (n: string) => Promise<void> } }
window.__ready = false;
const Q = new URLSearchParams(location.search), q = (k: string, d: string) => Q.get(k) ?? d, light = q('light', 'night'), photo = ['studio', 'day', 'night', 'street'].includes(light);
const canvas = document.querySelector('canvas')!, gfx = new Gfx(canvas); gfx.autoScale = false; if (Q.has('q')) gfx.setQuality(q('q', 'high') as never); window.__gfx = gfx; window.__U = U;
const assets = new Assets(); U.uWet.value = +q('wet', photo ? { studio: '.25', day: '0', night: '.9', street: '.9' }[light]! : '.55');
const group = new THREE.Group(); gfx.scene.add(group); let R = 3, cy = .6, single = false, shown = '';

/** The measured light: a picture all round, and the sun taken out of it so that it can cast a shadow. */
interface Look { w: number; h: number; at: number; rot: number; sun: number[]; sunCol: number[]; up: number[]; side: number[] }
async function measured(): Promise<void> {
  const b = await grabPack('./assets/viewer_light.bin'), dv = new DataView(b), n = dv.getUint32(4, true), L = (JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, n))) as Record<string, Look>)[light], px = new Uint8Array(b, 8 + n + L.at, L.w * L.h * 4), F = new Uint16Array(L.w * L.h * 4), H = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < L.w * L.h; i++) { const e = 2 ** (px[i * 4 + 3] - 128) / 255; for (let k = 0; k < 3; k++) F[i * 4 + k] = H(Math.min(60000, px[i * 4 + k] * e)); F[i * 4 + 3] = H(1); }
  const t = new THREE.DataTexture(F, L.w, L.h, THREE.RGBAFormat, THREE.HalfFloatType); t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  gfx.dome.material = new THREE.ShaderMaterial({ name: 'measured-sky', side: THREE.BackSide, depthWrite: false, uniforms: { tSky: { value: t }, uRot: { value: THREE.MathUtils.degToRad(L.rot) } },
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: 'precision highp float; varying vec3 vD; uniform sampler2D tSky; uniform float uRot; void main(){ vec3 d=normalize(vD); vec2 b=vec2(d.x,-d.z); float c=cos(uRot), s=sin(uRot); b=vec2(c*b.x-s*b.y,s*b.x+c*b.y); vec2 u=vec2(.5-atan(b.y,b.x)/6.2831853,acos(clamp(d.y,-1.,1.))/3.14159265); gl_FragColor=vec4(textureLod(tSky,u,0.).rgb,1.); }' });
  const S = (c: THREE.Color, a: number[], k = 1): void => { c.setRGB(a[0] * k, a[1] * k, a[2] * k); }; U.uNight.value = 0; U.uLit.value = +q('lights', '0'); U.uFogDen.value = 0; S(U.uAmbUp.value, L.up); S(U.uAmbDn.value, L.side, .25); S(U.uSkyTop.value, L.up); S(U.uSkyHor.value, L.side); U.uGlowCol.value.setRGB(0, 0, 0); S(U.uSunCol.value, L.sunCol); U.uSunDir.value.set(L.sun[0], L.sun[1], L.sun[2]).normalize();
  gfx.pipe.final.uniforms.uAuto.value = 0; gfx.pipe.final.uniforms.uExp.value = 2 ** +q('ev', '0'); gfx.probe.ground.value.setScalar({ studio: .16, day: .10, night: .022, street: .022 }[light]!);
}
async function floor(): Promise<void> {
  const mods = import.meta.glob('../render/textures.ts'); const load = Object.values(mods)[0];
  if (load) try { const m = (await load()) as any; if (m.loadSurface) { const s = await m.loadSurface(gfx.renderer); U.uTex.value = s.tex; U.uAlb.value = s.alb; U.uNrm.value = s.nrm; } else U.uTex.value = await m.loadTextureArray(gfx.renderer); } catch (e) { console.warn('texture array failed', (e as Error).message); }
  const g = new THREE.PlaneGeometry(240, 240, 1, 1); g.rotateX(-Math.PI / 2); const n = 4, col = new Uint8Array(n * 4), mat = new Uint8Array(n * 4), c2 = new Uint8Array(n * 4), grey = photo ? { studio: 111, day: 89, night: 40, street: 40 }[light]! : 0;
  for (let i = 0; i < n; i++) { col.set(grey ? [grey, grey, grey, 255] : [62, 60, 74, 255], i * 4); mat.set([Kind.MATTE, 60, 0, 0], i * 4); c2.set([20, 20, 30, light === 'studio' ? 0 : 1], i * 4); }
  const uv = g.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < n; i++) uv.setXY(i, uv.getX(i) * 30, uv.getY(i) * 30);
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(mat, 4)); g.setAttribute('aCol2', new THREE.BufferAttribute(c2, 4));
  const o = new THREE.Mesh(g, midnight('road')); gfx.scene.add(o);
}
function lamps(): void {
  const L = []; for (let i = -4; i <= 4; i++) L.push({ x: i * 16 + 6, y: 7.5, z: -9, color: 0xffd2a0, intensity: 1.5, radius: 15, halo: 2.2 }, { x: i * 16 - 2, y: 6.5, z: 10, color: i % 2 ? 0xfff0dd : 0xffc27a, intensity: 1.1, radius: 13, halo: 1.8 });
  if (light === 'lamps') gfx.setLamps(L as any, { minX: -120, maxX: 120, minZ: -120, maxZ: 120 }, () => 0);
  if (light === 'sun') { U.uNight.value = 0; U.uLit.value = 0; U.uSunCol.value.set(0xffe2bc).multiplyScalar(2.2); U.uSunDir.value.set(-.5, .6, -.6).normalize(); U.uAmbUp.value.set(0x9cb6e4).multiplyScalar(.9); U.uAmbDn.value.set(0xa09888).multiplyScalar(.5); U.uSkyTop.value.set(0x2f72d8); U.uSkyHor.value.set(0xb8d4ea); }
}
async function show(list: string): Promise<void> {
  group.clear(); const names = list.split(',').flatMap((n) => (n.endsWith('*') ? assets.names(n.slice(0, -1)) : [n])), cols = Math.min(names.length, +q('cols', String(Math.ceil(Math.sqrt(names.length * 1.8))))), hide = q('hide', '').split(',').filter(Boolean).map(Number);
  const cell = Math.max(...names.map((n) => { const m = assets.mesh(n); return Math.max(m.hi.x - m.lo.x, m.hi.z - m.lo.z, (m.hi.y - m.lo.y) * .7); })) * +q('spread', '1.15'), rows = Math.ceil(names.length / cols); let top = 0; U.uBlobN.value = 0;
  names.forEach((n, i) => {
    const m = assets.mesh(n), car = !!m.meta.piv, x = ((i % cols) - (cols - 1) / 2) * cell, z = (Math.floor(i / cols) - (rows - 1) / 2) * cell; let mat: THREE.ShaderMaterial, o: THREE.Mesh, panes: THREE.Mesh | null = null;
    if (car) {
      mat = midnight('car'); const u = mat.uniforms; u.uPaintA.value.set('#' + q('paint', 'b3122a')); u.uPaintB.value.set('#' + q('paint2', '101014')); u.uFinish.value.set(...(FINISH[q('finish', 'metallic') as keyof typeof FINISH] ?? FINISH.metallic)); u.uState.value.x = photo ? +q('lights', '0') : 1; u.uOwn.value = 0; u.uChar.value.set(+q('soot', '0'), 0, 0);
      const P = identityParts(); hide.forEach((h) => { P[h * 16] = P[h * 16 + 5] = P[h * 16 + 10] = 0; }); u.uPart.value = P; const L = lists(m), s = m.geometry, g = new THREE.BufferGeometry(), d = +q('dent', '0'), pos = d ? (s.attributes.position.array as Float32Array).slice() : null, nrm = d ? (s.attributes.normal.array as Int16Array).slice() : null, dmg = new Uint8Array(s.attributes.position.count);
      if (d && pos && nrm) { const rest = s.attributes.position.array as Float32Array; for (const [px, py, pz, dx, dz, r] of [[.5, .6, -2.2, 0, 1, 1.1], [-.3, .9, -1.4, 0, 1, .9], [.9, .7, -.2, -1, 0, .8]]) { const t = applyDent(pos, rest, { x: px, y: py, z: pz, dx, dy: -.1, dz, r, depth: .36 * d }, s.attributes.aMat.array as Uint8Array, { partStride: 4, partOffset: 3, normals: nrm, restNormals: s.attributes.normal.array as Int16Array, normalStride: 4 }); for (let k = 0; k < t.n; k++) for (let v = t.ranges[k * 2]; v < t.ranges[k * 2] + t.ranges[k * 2 + 1]; v++) { const f = 1 - Math.hypot(rest[v * 3] - px, rest[v * 3 + 1] - py, rest[v * 3 + 2] - pz) / r; if (f > 0) dmg[v] = Math.min(255, dmg[v] + f * 300 * d); } } }
      for (const k of ['position', 'normal', 'aCol', 'aMat']) g.setAttribute(k, s.attributes[k]); if (pos && nrm) { g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true)); } g.setAttribute('aDmg', new THREE.BufferAttribute(dmg, 1, true)); g.setIndex(L.index); g.boundingSphere = s.boundingSphere; fitCar(mat, s, m.meta.piv);
      const near = names.length < 4 && q('panes', '1') === '1', st = +q('step', '0'); o = new THREE.Mesh(g, mat); o.onBeforeRender = (_r, _s, cam, geo) => { const e = (cam.layers.mask & 9) === 1, k = L.step[st]; geo.setDrawRange(k[0], k[1] + (e && near ? 0 : k[2])); };
      if (near && L.step[st][2]) { const pg = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) pg.setAttribute(k, g.attributes[k]); pg.setIndex(L.index); pg.boundingSphere = g.boundingSphere; pg.setDrawRange(L.step[st][0] + L.step[st][1], L.step[st][2]); panes = new THREE.Mesh(pg, midnight('car', { glass: mat })); panes.renderOrder = 11; }
      if (i < 8) { U.uBlobA.value[i].set(x, z, 1, 0); U.uBlobB.value[i].set(m.hi.x - .1, (m.hi.z - m.lo.z) / 2 - .12, 0, .92); U.uBlobN.value = i + 1; }
    } else { mat = midnight('prop', { side: THREE.DoubleSide }); const im = new THREE.InstancedMesh(m.geometry, mat, 1); im.setMatrixAt(0, new THREE.Matrix4()); im.setColorAt(0, new THREE.Color('#' + q('paint', 'ffffff'))); im.frustumCulled = false; o = im; }
    const centred = m.lo.y > -.02 ? 0 : -m.lo.y; o.position.set(x, car ? 0 : centred, z); group.add(o); if (panes) { panes.position.copy(o.position); group.add(panes); } gfx.castShadow(o); gfx.reflect(o); top = Math.max(top, m.hi.y - m.lo.y);
  });
  shown = names[0]; single = names.length === 1 && !!assets.mesh(names[0]).meta.piv; R = names.length === 1 ? Math.hypot(assets.mesh(names[0]).hi.x - assets.mesh(names[0]).lo.x, top, assets.mesh(names[0]).hi.z - assets.mesh(names[0]).lo.z) / 2 : Math.max(cols * cell * .5, rows * cell * .9); cy = names.length === 1 ? top * .45 : top * .3; gfx.focus = new THREE.Vector3(0, Math.max(.7, cy), 0);
  await view(q('view', names.length === 1 ? '34f' : 'sheet'));
}
const DIR: Record<string, [number, number, number]> = { '34f': [-.72, .30, -1], '34r': [.75, .36, 1], side: [-1, .10, .001], front: [0, .14, -1], rear: [0, .16, 1], top: [.001, 1, .02], low: [-.55, .07, -1], sheet: [-.12, .55, -1] };
/** The cameras of tools/blender/studio.py: place, what it looks at, lens in millimetres on a 36 mm wide picture. */
/** The same framing as fit() in tools/blender/cams.py: bigger and smaller bodies fill the picture alike. &true=1 switches it off. */
function fit(v: string): [number[], number[], number] {
  const [p, t, l] = SHOT[v], e = assets.mesh(shown), m = e.meta as { zF?: number; wheelR?: (number | number[])[]; lamps?: number[][]; tails?: number[][] }, lo = e.lo, hi = e.hi, L = hi.z - lo.z, H = hi.y, w = m.wheelR?.[0] ?? .39, r = typeof w === 'number' ? w : w[0], end = v === 'tail' ? hi.z - 2.32 : lo.z + 2.32;
  const near = (d: number[], k: number): [number[], number[], number] => [t.map((x, i) => x + d[i] + (p[i] - x) * k), t.map((x, i) => x + d[i]), l]; if (v === 'cabin') return [p, t, l];
  if (v === 'wheel') return near([hi.x - .87, r - .4, (m.zF ?? -1.4) + 1.35], Math.max(1, r / .42));
  if (v === 'lamp' || v === 'tail') return near([0, Math.max(...((v === 'tail' ? m.tails : m.lamps) ?? [[.5, .65, 0]]).map((q) => q[1])) - .66, end], Math.max(1, (hi.x - lo.x) / 2.2));
  const flat = v === 'front' || v === 'rear' || v === 'chase', k = Math.max(.86, (hi.x - lo.x) / 2.04, H / (flat ? 1.62 : 2.1), flat ? 1 : v === 'side' ? L / 4.5 : (L / 4.65) ** .92), up = Math.max(0, H * .45 - .6 * k), dz = flat || v === 'low' ? (p[2] < 0 ? lo.z + 2.32 : hi.z - 2.32) : 0;
  return [[p[0] * k, p[1] * k + up, p[2] * k + dz], [t[0] * k, t[1] * k + up, t[2] * k + (v === 'low' ? (lo.z + 2.32) * .6 : 0)], l];
}
const SHOT: Record<string, [number[], number[], number]> = { '34f': [[4.5, 1.35, -5.7], [0, .55, .05], 50], '34r': [[-4.5, 1.55, 5.7], [0, .55, 0], 50], side: [[8.2, 1.0, 0], [0, .60, 0], 58], front: [[0, 1.0, -7.5], [0, .60, 0], 62], rear: [[0, 1.0, 7.5], [0, .62, 0], 62], top: [[0, 9.5, .01], [0, 0, 0], 50], low: [[2.6, .35, -4.6], [0, .55, -.3], 35], wheel: [[2.9, .75, -2.6], [.75, .40, -1.35], 60], lamp: [[1.9, .95, -4.1], [.45, .62, -2.0], 65], tail: [[-1.7, 1.05, 4.2], [-.35, .68, 2.0], 65], cabin: [[2.5, 1.55, -1.4], [0, .85, .15], 45], chase: [[0, 2.15, 6.6], [0, .9, -2], 30] };
async function view(v: string): Promise<void> {
  const cam = gfx.camera, S = single && SHOT[v] ? (Q.has('true') ? SHOT[v] : fit(v)) : undefined; if (S) { cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(18 / S[2] / cam.aspect)); cam.updateProjectionMatrix(); cam.position.set(S[0][0], S[0][1], S[0][2]); cam.lookAt(S[1][0], S[1][1], S[1][2]); }
  else { const d = new THREE.Vector3(...(DIR[v] ?? DIR['34f'])).normalize(); cam.fov = 32; cam.updateProjectionMatrix(); const k = R / Math.sin(THREE.MathUtils.degToRad(16)) * (v === 'sheet' ? .82 : v === 'side' || v === 'top' ? .74 : .80); cam.position.set(d.x * k, cy + d.y * k, d.z * k); cam.lookAt(0, cy, 0); }
  gfx.pipe.cut = true; frame(); frame(); await new Promise((r) => requestAnimationFrame(r));
}
function frame(): void { gfx.begin(); gfx.update(.016, .016); if (Q.has('glow')) gfx.glow.pool(0, .03, 0, 0, 1.35, 2.7, parseInt(q('glow', '29e0ff'), 16), 1.6, 2); gfx.render(.016); }
(async () => {
  assets.addPack(await grabPack(`./assets/${q('pack', 'cars')}.bin`)); await floor(); if (photo) await measured(); else lamps(); await show(decodeURIComponent(location.hash.slice(1)) || assets.names()[0]);
  window.view = view; window.show = show; window.__ready = true;
})();
