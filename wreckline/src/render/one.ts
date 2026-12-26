/**
 * Things that borrow the shader of the street furniture (models, power-ups, the garage) used to leave out how it is blended. The picture is the same, but three.js then builds the whole program once more:
 * the biggest shader of the game stood on the graphics chip nine times. On a phone they take that over too, and share one. `own` = how much the thing goes with the blur of speed (post.ts reads it from
 * alpha); alpha is also what softens the edges of leaves, so it is put in by the blending here and not by the shader.
 */
import * as THREE from 'three';
import { budget } from '../core/tier';

export function oneProgram(m: THREE.ShaderMaterial, from: THREE.Material): THREE.ShaderMaterial {
  if (!budget.phone || !from.alphaToCoverage) return m; const was = m.uniforms.uOwn, dial = !!was && was !== (from as THREE.ShaderMaterial).uniforms.uOwn; m.alphaToCoverage = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.ZeroFactor;
  if (dial) { m.blendAlpha = was.value as number; m.blendSrcAlpha = THREE.ConstantAlphaFactor; m.blendDstAlpha = THREE.ZeroFactor; m.uniforms.uOwn = { get value() { return 1; }, set value(v: number) { m.blendAlpha = v; } } as THREE.IUniform; } else { m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneFactor; } return m;
}
