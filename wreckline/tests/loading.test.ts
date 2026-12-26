/** Loading a piece at a time (src/render/packs.ts, vite.config.ts): what v0.3 did not do, and why a real iPhone threw it out (docs/PHONE-v0.3.1.md). */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Assets, grabPack } from '../src/render/assets';
import { address, feed, Feed, WAITS, whole } from '../src/render/packs';
import { decodeMap, decodeSteps, encodeMap, hashSteps } from '../src/world/bake';
import { buildMap, type BuiltMap } from '../src/world/world';
import { ring } from '../src/world/districts/ring';
// @ts-ignore plain script
import { shrink, zip } from '../tools/lib/shrink.mjs';

const read = (f: string): Buffer => fs.readFileSync(new URL('../public/assets/' + f, import.meta.url)), text = (stamp: string, b: Uint8Array): string => `export const stamp="${stamp}";export default"${Buffer.from(b).toString('base64')}"`;
/** Cuts bytes into piece files and answers for them like a server. `open` = how many pieces are asked for or on their way at once, at most. */
function host(b: Buffer, size: number, o: { stamp?: string; bad?: (url: string, how?: string, nth?: number) => string | number | null } = {}) {
  const files = new Map<string, string>(), asked: string[] = []; for (let at = 0, k = 0; at < b.length; at += size, k++) files.set(`http://x/pack-a-${k}.js`, text(o.stamp ?? 'aa', b.subarray(at, at + size)));
  vi.stubGlobal('fetch', async (url: string, q?: RequestInit) => { asked.push(url); const x = o.bad?.(url, q?.cache, asked.filter((u) => u === url).length); if (typeof x === 'number') return new Response('no', { status: x }); return new Response(x ?? files.get(url)!); }); return { files, asked, list: [...files.keys()].join('|') };
}
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules(); });
const noise = (n: number): Buffer => { const b = Buffer.alloc(n); let s = 1; for (let i = 0; i < n; i++) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; b[i] = s >>> 24; } return b; };

describe('packs come in a piece at a time', () => {
  it('reads across the borders of pieces, zipped or not, and asks for one piece ahead at most', async () => {
    const plain = noise(500_000); for (const zipped of [false, true]) {
      const z = zipped ? (zip(plain) as Buffer) : plain, h = host(z, 90_000), f = feed(`pack:${plain.length}:aa|${h.list}`); expect(h.files.size).toBeGreaterThan(4);
      expect(Buffer.from(await f.take(10)).equals(plain.subarray(0, 10))).toBe(true); if (!zipped) expect(h.asked.length).toBeLessThanOrEqual(2); /* the unzipper of Node reads ahead by itself, those of browsers wait until somebody wants more */ let at = 10; for (const n of [1, 89_989, 7, 120_000, 0, 33]) { expect(Buffer.from(await f.take(n)).equals(plain.subarray(at, at + n))).toBe(true); at += n; }
      expect(Buffer.from(await f.rest()).equals(plain.subarray(at))).toBe(true); expect(await f.ended()).toBe(true); expect(h.asked.length).toBe(h.files.size);
    }
  });
  it('fills one array of the right size and tells how far it is', async () => { const b = noise(200_000), h = host(b, 60_000), p: number[] = [], out = await whole(`pack:200000:aa|${h.list}`, (x) => p.push(x)); expect(out.byteLength).toBe(out.buffer.byteLength); expect(Buffer.from(out).equals(b)).toBe(true); expect(p.length).toBeGreaterThan(3); expect(p.at(-1)).toBe(1); });
  it('asks again when the connection stumbles or an old copy comes', async () => {
    const b = noise(50_000), h = host(b, 30_000, { bad: (u, _how, nth) => (u.endsWith('-1.js') && nth === 1 ? 503 : null) }); expect(Buffer.from(await whole(`pack:50000:aa|${h.list}`)).equals(b)).toBe(true); expect(h.asked.length).toBe(3);
    const old = host(b, 60_000, { bad: (_u, how) => (how === 'reload' ? null : text('zz', noise(10))) }); expect(Buffer.from(await whole(`pack:50000:aa|${old.list}`)).equals(b)).toBe(true);
  });
  it('where fetch() is forbidden the same file is loaded as a module; if that fails too, the player reads what is wrong', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {}); const waits = WAITS.splice(0, WAITS.length, 1, 1); let tries = 0; vi.stubGlobal('fetch', async () => { tries++; throw new TypeError('Load failed'); }); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wl-pack-')), f = path.join(dir, 'pack-a-0.js'), b = noise(3000); fs.writeFileSync(f, text('aa', b));
    expect(Buffer.from(await whole(`pack:3000:aa|${f}`)).equals(b)).toBe(true); expect(Buffer.from(await whole(`pack:3000:aa|${f}`)).equals(b)).toBe(true); expect(tries).toBe(3); /* once is enough to learn it */ await expect(whole(`pack:3000:aa|${dir}/pack-b-0.js`)).rejects.toThrow(/did not arrive \(pack-b-0\.js: Load failed\)\. Check the connection/); WAITS.splice(0, WAITS.length, ...waits);
  });
  it('a net that is gone for a few seconds (a tunnel, from wifi to mobile): loading waits and goes on', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.resetModules(); const P = await import('../src/render/packs'); P.WAITS.fill(1); const b = noise(50_000), h = host(b, 30_000), real = globalThis.fetch; let n = 0; vi.stubGlobal('fetch', async (...a: Parameters<typeof fetch>) => { if (++n < 6) throw new TypeError('Load failed'); return real(...a); });
    expect(Buffer.from(await P.whole(`pack:50000:aa|${h.list}`)).equals(b)).toBe(true); expect(n).toBeGreaterThan(5);
  });
  it('says so when a pack ends too early', async () => { const b = noise(1000), h = host(b, 5000); await expect(feed(`pack:2000:aa|${h.list}`).take(1500)).rejects.toThrow('incomplete'); });
});

describe('models and map from a stream are the same as from memory', () => {
  it.each(['map_items.bin', 'props.bin'])('%s, a mesh at a time', async (f) => {
    const small = shrink(read(f), f) as Buffer, z = zip(small) as Buffer, h = host(z, 150_000), a = new Assets(), b = new Assets(); await a.load([`pack:${small.length}:aa|${h.list}`]); b.addPack(read(f).buffer.slice(read(f).byteOffset, read(f).byteOffset + read(f).length) as ArrayBuffer); expect(a.names()).toEqual(b.names());
    for (const n of b.names()) { const A = a.mesh(n), B = b.mesh(n); expect(JSON.stringify([A.tris, A.lo, A.hi, A.meta])).toBe(JSON.stringify([B.tris, B.lo, B.hi, B.meta])); for (const k of ['position', 'aCol', 'aMat', 'uv', 'aCol2']) expect(Buffer.from(A.geometry.attributes[k].array.buffer as ArrayBuffer, A.geometry.attributes[k].array.byteOffset, A.geometry.attributes[k].array.byteLength).equals(Buffer.from(B.geometry.attributes[k].array.buffer as ArrayBuffer, B.geometry.attributes[k].array.byteOffset, B.geometry.attributes[k].array.byteLength)), `${n} ${k}`).toBe(true); }
  }, 60_000);
  let bytes: Uint8Array, all: BuiltMap; beforeAll(() => { bytes = encodeMap(buildMap(1203, [ring]), 'abc'); all = decodeMap(bytes); }, 120_000);
  /** Turns the crank like createWorldAsync(): waits when the stream says so. */
  const run = async <T>(g: Generator<unknown, T>): Promise<T> => { for (;;) { const r = g.next(); if (r.done) return r.value; await r.value; } };
  it('the island: never more than a piece and one square in memory', async () => {
    let given = 0; const drip = (async function* () { for (let o = 0; o < bytes.length; o += 20_000) { given = Math.min(bytes.length, o + 20_000); yield bytes.slice(o, o + 20_000); } })(), f = new Feed(drip, bytes.length); expect(await run(hashSteps(f))).toBe('abc'); const m = await run(decodeSteps(f)); expect(m.b.colliderDefs).toEqual(all.b.colliderDefs); expect(m.b.props.length).toBe(all.b.props.length); expect(given).toBeLessThan(bytes.length * .9);
    const chunks = all.b.finish(); for (let k = 0; k < chunks.length; k++) { const c = await run(m.b.baked!.read(k)); expect(given - f.taken).toBeLessThan(20_001); expect(c.geometry.attributes.position.array).toEqual(chunks[k].geometry.attributes.position.array); expect(c.geometry.index!.array).toEqual(chunks[k].geometry.index!.array); } expect(f.taken).toBe(bytes.length); expect(await f.ended()).toBe(true);
  });
  it('a file of another version is refused before anything is built', async () => { const b = bytes.slice(); b[4] = 7; expect(await run(hashSteps(new Feed((async function* () { yield b; })())))).toBe(null); });
});

describe('the build puts packs beside the program', () => {
  type Hook = (this: unknown, id: string) => string | undefined; const plugin = async (env: string): Promise<{ load: Hook; files: { fileName?: string; name?: string; source: Uint8Array | string }[] }> => { vi.stubEnv('WEB', ''); vi.stubEnv('SINGLE', ''); if (env) vi.stubEnv(env, '1'); vi.resetModules(); const c = (await import('../vite.config')).default as unknown as (e: object) => { plugins: { name: string; load: Hook }[] }, files: { source: string }[] = [], p = c({ command: 'build', mode: 'production' }).plugins.find((q) => q?.name === 'packs')!, ctx = { emitFile: (f: { source: string }) => { files.push(f); return 'f' + (files.length - 1); } }; return { load: (id) => p.load.call(ctx, id), files }; };
  const dir = path.resolve('public/assets'), run = (code: string, at: (k: number) => string): string => new Function('at', code.replace('export default ', 'return ').replace(/import\.meta\.ROLLUP_FILE_URL_f(\d+)/g, 'at($1)'))(at) as string;
  it('hosted: small files that are text and program at once, an address in the program, and the game reads them', async () => {
    const { load, files } = await plugin('WEB'), code = load(`${dir}/map_canyon.bin?url`)!; expect(code.length).toBeLessThan(500); expect(files.map((f) => f.fileName)).toEqual(files.map((_f, k) => `assets/pack-map-canyon-${k}.js`)); for (const f of files) { expect(f.source.length).toBeLessThan(2.2e6); expect(/^[\x20-\x7e]+$/.test(f.source as string)).toBe(true); }
    const url = run(code, (k) => `http://x/${files[k].fileName}`), a = address(url); expect(a.pieces.length).toBe(files.length); vi.stubGlobal('fetch', async (u: string) => new Response(files.find((f) => u.endsWith(f.fileName!))!.source as string)); expect(Buffer.from(await grabPack(url)).equals(shrink(read('map_canyon.bin'), 'map_canyon.bin') as Buffer)).toBe(true);
  }, 60_000);
  it('the app: the zipped bytes as a file of their own', async () => { const { load, files } = await plugin(''), code = load(`${dir}/map_items.bin?url`)!; expect(code.length).toBeLessThan(200); expect(files[0].name).toBe('map-items.bin'); vi.stubGlobal('fetch', async () => new Response(files[0].source as BodyInit)); expect(Buffer.from(await grabPack(run(code, () => 'http://x/map.bin'))).equals(shrink(read('map_items.bin'), 'map_items.bin') as Buffer)).toBe(true); }, 60_000);
});
