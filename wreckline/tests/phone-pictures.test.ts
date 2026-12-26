import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { budget } from '../src/core/tier';
import { chip } from '../src/render/gfx';
import { midnight } from '../src/render/midnight';
import { oneProgram } from '../src/render/one';
import { packed, tables } from '../src/render/squeeze';
import { dots } from '../src/render/textures';
import { skySize } from '../src/render/skydome';
import { LAYER_COUNT } from '../src/render/layers';

const was = { ...budget }; afterEach(() => { Object.assign(budget, was); });
const MB = 1048576, sizes = (s: number): number => Math.floor(Math.log2(s)) + 1;
/** Bytes of the pictures one draws into, at w x h dots: the smoothed one and what it melts down to, depth of both, two shadow maps and the spare one, mirror with depth and its two blurs, steps of the glow. */
const targets = (c: ReturnType<typeof chip>, w: number, h: number): number => w * h * ((8 + 4) * (c.samples || 1) * (c.samples ? 1 : 0) + 8 + 4 + 1 / 4 + 3 * 8 / 16) + c.near ** 2 * 2 + 2 * c.wide ** 2 * 2 + w * h * c.mirror ** 2 * (12 + 2 * 8 / 4);

describe('what a phone spends on pictures (docs/PHONE-v0.3.1.md)', () => {
  it('a computer gets what it always had', () => {
    expect(dots(false, 0, false)).toEqual([512, 512, 512]); expect(dots(false, 0, false, 256)).toEqual([384, 256, 256]);
    expect(chip('high', false, 0)).toEqual({ cap: 2, dots: Infinity, samples: 4, near: 2048, wide: 1024, mirror: .5, sides: 128 }); expect(chip('ultra', false, 0)).toMatchObject({ near: 4096, mirror: .75, sides: 256 }); expect(chip('low', false, 0)).toMatchObject({ cap: 1.25, samples: 2, near: 1024, sides: 0 });
  });
  it('surfaces: 113 MB in v0.3, packed under 30, and less every time the page was killed', () => {
    const all = (l: 0 | 1 | 2, tight: boolean): number => dots(true, l, tight).reduce((a, s) => a + (tight ? packed(s, s, sizes(s), LAYER_COUNT) : s * s * 4 * LAYER_COUNT * 4 / 3), 0) / MB;
    expect(all(0, true)).toBeLessThan(30); expect(all(1, true)).toBeLessThan(15); expect(all(2, true)).toBeLessThan(8); expect(all(0, false)).toBeLessThan(60); expect(all(1, false)).toBeLessThan(35); expect(all(2, false)).toBeLessThan(21);
    for (const k of ['clouds', 'far'] as const) { expect(skySize(1)[k]).toBeLessThan(skySize(0)[k]); expect(skySize(2)[k]).toBeLessThan(skySize(1)[k]); }
  });
  it('targets of an iPhone 15 Pro (852 x 393 points at 2): under 65 MB, 102 in v0.3; 35 and 23 when the page was killed', () => {
    const at = (l: 0 | 1 | 2): number => { const c = chip('high', true, l); return targets(c, 852 * c.cap, 393 * c.cap) / MB; }; expect(targets(chip('high', false, 0), 1704, 786) / MB).toBeGreaterThan(90); expect(at(0)).toBeLessThan(65); expect(at(1)).toBeLessThan(36); expect(at(2)).toBeLessThan(23);
    for (const q of ['low', 'medium', 'high'] as const) for (const l of [0, 1, 2] as const) { const c = chip(q, true, l), d = chip(q, false, 0); for (const k of ['cap', 'dots', 'samples', 'near', 'wide', 'mirror', 'sides'] as const) expect(c[k]).toBeLessThanOrEqual(d[k]); }
  });
  it('an iPad draws at most as many dots as fit, an iPhone all it asks for', () => { const c = chip('high', true, 0); expect(932 * 430 * c.cap ** 2).toBeLessThan(c.dots); expect(targets(c, 1180 * Math.sqrt(c.dots / (1180 * 820)), 820 * Math.sqrt(c.dots / (1180 * 820))) / MB).toBeLessThan(100); });
});
describe('packing (render/squeeze.ts)', () => {
  it('knows the steps of the format: every brightness has a neighbour close by, and the ends are the ends', () => {
    const T = tables(), row = (r: number): number[] => Array.from({ length: 256 }, (_, v) => T[(r * 256 + v) * 4 + 2]); const a = row(0), b = row(1); expect([a[0], a[255], b[0], b[255]]).toEqual([0, 255, 0, 255]);
    expect(Math.max(...a.map((x, v) => Math.abs(x - v)))).toBeLessThanOrEqual(1); expect(Math.max(...b.map((x, v) => Math.abs(x - v)))).toBeLessThanOrEqual(3); expect(new Set(a).size).toBe(192); expect(new Set(b).size).toBe(48);
    for (let v = 0; v < 256; v++) { expect(T[v * 4]).toBeLessThan(64); expect(T[v * 4 + 1]).toBeLessThan(3); expect(T[(256 + v) * 4]).toBeLessThan(16); }
    const five = Array.from({ length: 243 }, (_, k) => T[(512 + k) * 4]); expect(new Set(five).size).toBe(243); for (let k = 0; k < 27; k++) expect(five[k]).toBeLessThan(32); // three digits alone fit into five bits
  });
  it('16 bytes for 4 x 4 dots, also for the smallest sizes', () => { expect(packed(512, 512, 1)).toBe(512 * 512); expect(packed(4, 4, 3)).toBe(48); expect(packed(3072, 480, 1)).toBe(3072 * 480); });
});
describe('one program for the street furniture and what borrows it', () => {
  const borrow = (own?: number): THREE.ShaderMaterial => { const b = midnight('prop'); return new THREE.ShaderMaterial({ name: b.name, vertexShader: b.vertexShader, fragmentShader: b.fragmentShader, defines: b.defines, uniforms: { ...b.uniforms, ...(own === undefined ? {} : { uOwn: { value: own } }) } }); };
  /** What three.js looks at (WebGLPrograms.js: opaque, alphaToCoverage). */ const key = (m: THREE.Material): string => `${m.transparent === false && m.blending === THREE.NormalBlending && m.alphaToCoverage === false}|${m.alphaToCoverage}`;
  it('on a phone they count as the same, and the dial for the blur of speed still turns', () => {
    budget.phone = true; const b = midnight('prop'), a = oneProgram(borrow(), b), c = oneProgram(borrow(.5), b); expect(key(a)).toBe(key(b)); expect(key(c)).toBe(key(b)); expect(c.blendAlpha).toBe(.5); c.uniforms.uOwn.value = 0; expect(c.blendAlpha).toBe(0); expect(c.uniforms.uOwn.value).toBe(1); expect(c.blendSrcAlpha).toBe(THREE.ConstantAlphaFactor);
  });
  it('on a computer nothing changes', () => { budget.phone = false; const m = borrow(.5); oneProgram(m, midnight('prop')); expect(m.alphaToCoverage).toBe(false); m.uniforms.uOwn.value = 0; expect(m.uniforms.uOwn.value).toBe(0); });
});
