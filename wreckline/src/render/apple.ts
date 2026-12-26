import * as THREE from 'three';

/**
 * What Safari does behind our back on iPhones, iPads and Macs, and how the game keeps out of its way. There WebGL is translated to Apple's Metal by ANGLE. No other browser does the same, and none of our tools can show it (tools/phone.mjs runs
 * Safari's engine on Linux, which has no Metal). Found by reading the source of WebKit, branches 7615 to 7623 (Safari 16.4 to 26), after a tester's iPhone had thrown v0.3 out: docs/PHONE-v0.3.1.md. Everything ANGLE makes counts as memory of the page.
 */

/**
 * Metal takes a `flat` varying from the first corner of a triangle, WebGL from the last. So Safari turned the triangle list round for every draw call with such a shader (nearly all of ours, 750 in a picture), each time into a fresh buffer as big
 * as the biggest one so far: 300 MB per picture in v0.3 by our count. In this game all three corners carry the same flat value (tests/first-corner.test.ts), so nothing changes in the picture when WebGL is told to take the first one as well, and
 * Safari has nothing to turn. ContextMtl::requiresIndexRewrite, ProvokingVertexHelper::preconditionIndexBuffer. False = this browser does not know the extension.
 */
export function plainLists(gl: WebGL2RenderingContext): boolean { const x = gl.getExtension?.('WEBGL_provoking_vertex') as { provokingVertexWEBGL(mode: number): void } | null; x?.provokingVertexWEBGL(0x8e4d); return !!x; }

/** Safari on an Apple device, whatever name it goes by. */
export const isApple = (ua: string): boolean => /iPhone|iPad|iPod|Macintosh/.test(ua) && !/Chrome|Firefox/.test(ua);

/**
 * A buffer that the chip still reads cannot be changed in place. For every changed stretch Safari makes a new one of the full size and has the chip copy the rest: a dent with 30 stretches copied a car 30 times, 20 MB in one picture. A triangle list
 * that came about like this is then read back before it is drawn, and for that everything stands still until the chip has finished, in every second picture. (BufferMtl::putDataInNewBufferAndStartUsingNewBuffer, getIndexRange.)
 *   So there: all changes of one list are sent as one stretch, and triangle lists, big changes and odd lengths as a whole new list, which needs neither copy nor wait.
 * Only calls as three.js makes them are touched: the whole list, and the place in it is the place in the buffer.
 */
export function wholeLists(gl: WebGL2RenderingContext): void {
  const part = gl.bufferSubData as (...a: unknown[]) => void; (gl as unknown as { bufferSubData: unknown }).bufferSubData = function (kind: number, off: number, a: THREE.TypedArray, s?: number, n?: number): void {
    const E = a.BYTES_PER_ELEMENT, k = n ?? a.length - (s ?? 0); if (s === undefined ? off === 0 : off === s * E) if (kind === gl.ELEMENT_ARRAY_BUFFER || (kind === gl.ARRAY_BUFFER && ((off | (k * E)) & 3 || k * E * 2 > a.byteLength))) { gl.bufferData(kind, a, gl.DYNAMIC_DRAW); return; }
    if (s === undefined) part.call(gl, kind, off, a); else part.call(gl, kind, off, a, s, k);
  };
  THREE.BufferAttribute.prototype.addUpdateRange = oneStretch;
}
/** Every new stretch makes the first one longer. */
export function oneStretch(this: { updateRanges: { start: number; count: number }[] }, start: number, count: number): void { const r = this.updateRanges[0]; if (!r) { this.updateRanges.push({ start, count }); return; } const e = Math.max(r.start + r.count, start + count); r.start = Math.min(r.start, start); r.count = e - r.start; }
