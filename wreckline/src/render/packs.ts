/**
 * How the packed files of the game come in: a piece at a time, so that hardly anything is ever in memory twice. v0.3 kept all of them as text inside the program and opened them at the same time: that alone was 300 MB in Safari (docs/PHONE-v0.3.1.md).
 *
 *   feed(address)          a pack as a stream: `await f.take(n)` = the next n bytes, unzipped. What was taken is let go of
 *   whole(address)         all of it in one array of the right size
 *   soon(address)          starts to fetch the first piece now, because it is wanted next
 *
 * An address is one of:
 *   an ordinary one                            dev mode: the plain file
 *   pack:<bytes>:<stamp>|piece|piece|...       a build (vite.config.ts, 'packs'). bytes = its length unzipped. A piece is
 *       a file with the zipped bytes themselves            the app
 *       a file .js with 2 MB of base64 in it               hosted: it is fetched and read as text. Where fetch() is forbidden or fails, the same file is loaded as a module instead. That costs more memory, but it works
 *       #id, the same text beside the program              the single file (inlined.ts)
 */
import { bytesOf, inlined } from './inlined';

type Bytes = Uint8Array<ArrayBuffer>;
export interface Address { /** Length unzipped, 0 = not known. */ size: number; /** First letters of the content, so that an old copy in the browser's store is noticed. */ stamp: string; pieces: string[] }
export function address(url: string): Address { if (!url.startsWith('pack:')) return { size: 0, stamp: '', pieces: [url] }; const [head, ...pieces] = url.split('|'), [, size, stamp] = head.split(':'); return { size: +size, stamp, pieces }; }
const nap = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms)), isText = (piece: string): boolean => /\.js$/.test(piece);

/** What a piece file looks like: export const stamp="..";export default"<base64>" */
export const HEAD = /^export const stamp="(\w*)";export default"/;
/** ms between further tries when the net is gone. */ export const WAITS = [1000, 2000, 4000, 8000, 15000]; let once = 0;
/** fetch() did not work here, but the second way did: the others go that way at once. */ let second = false;
const asModule = async (url: string): Promise<string> => ((await import(/* @vite-ignore */ url)) as { default: string }).default;
async function letters(url: string, stamp: string): Promise<string> {
  let last: unknown; if (second) try { return await asModule(url); } catch (e) { last = e; }
  for (const how of ['default', 'default', 'reload'] as const) try {
    const r = await fetch(url, { cache: how }); if (!r.ok && r.status !== 0) throw new Error(`answer ${r.status}`); const t = await r.text(), h = HEAD.exec(t); if (!h) throw new Error('not a piece of a pack'); if (h[1] !== stamp && how !== 'reload') { last = new Error('an old copy'); continue; }
    return t.slice(h[0].length, t.lastIndexOf('"'));
  } catch (e) { last = e; await nap(250); }
  console.warn(`${url}: ${(last as Error)?.message}. Second way`);
  for (const ms of WAITS) { // a tunnel, from wifi to mobile, a phone that slept: about half a minute is waited for the net
    try { const t = await asModule(once ? `${url}?${once}` : url); second = true; return t; } catch (e) { last ??= e; once++; /* a browser remembers that an import failed */ }
    await nap(ms); try { const r = await fetch(url, { cache: 'reload' }), t = await r.text(), h = HEAD.exec(t); if (h) return t.slice(h[0].length, t.lastIndexOf('"')); } catch { /* still nothing */ }
  }
  throw new Error(`a part of the game did not arrive (${url.split('/').pop()}: ${(last as Error)?.message}). Check the connection`);
}
/** Pieces that are on their way already. */
const early = new Map<string, Promise<string>>();
function call(piece: string, stamp: string): void { if (!isText(piece) || early.has(piece)) return; const p = letters(piece, stamp); p.catch(() => {}); /* told to whoever reads it */ early.set(piece, p); }
export function soon(url: string | undefined): void { if (url) { const a = address(url); call(a.pieces[0], a.stamp); } }

async function arrived(piece: string): Promise<Bytes> { const t = await early.get(piece)!; early.delete(piece); return bytesOf(t); }
/** The bytes as they were stored: from the page, from files of text (one on its way while one is read), or from an ordinary file, as they arrive. */
async function* stored(url: string): AsyncGenerator<Bytes> {
  const a = address(url); for (let k = 0; k < a.pieces.length; k++) {
    const p = a.pieces[k]; if (isText(p)) { call(p, a.stamp); if (k + 1 < a.pieces.length) call(a.pieces[k + 1], a.stamp); yield await arrived(p); continue; }
    if (p.startsWith('#') || p.startsWith('data:')) { yield bytesOf(inlined(p)!); await nap(0); continue; }
    const r = await fetch(p); if (!r.ok && r.status !== 0) throw new Error(`a part of the game did not arrive (${p.split('/').pop()}: answer ${r.status}). Load the page again`);
    if (!r.body) { yield new Uint8Array(await r.arrayBuffer()); continue; } const rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; yield value as Bytes; }
  }
}
/** Small steps through the unzipper: it answers with everything a step makes at once. */ const STEP = 1 << 16;
async function* opened(from: AsyncGenerator<Bytes>): AsyncGenerator<Bytes> {
  let v = new Uint8Array(0), at = 0; while (v.length < 2) { const r = await from.next(); if (r.done) { if (v.length) yield v; return; } if (!v.length) v = r.value; else { const b = new Uint8Array(v.length + r.value.length); b.set(v); b.set(r.value, v.length); v = b; } }
  if (v[0] !== 0x1f || v[1] !== 0x8b) { yield v; v = new Uint8Array(0); yield* from; return; }
  if (typeof DecompressionStream === 'undefined') throw new Error('this browser is too old for the game. It needs iOS 16.4 or newer');
  const zipped = new ReadableStream<Bytes>({ async pull(c) { while (at >= v.length) { v = new Uint8Array(0); const r = await from.next(); if (r.done) { c.close(); return; } v = r.value; at = 0; } c.enqueue(v.slice(at, (at += STEP))); } }, { highWaterMark: 0 }), rd = zipped.pipeThrough(new DecompressionStream('gzip')).getReader();
  for (;;) { const { done, value } = await rd.read(); if (done) return; yield value as Bytes; }
}

/** A pack, read from front to back. */
export class Feed {
  private parts: Bytes[] = []; private have = 0; private over = false; /** Bytes taken so far. */ taken = 0; constructor(private from: AsyncGenerator<Bytes>, /** Length of everything, 0 = not known. */ readonly size = 0) {}
  /** Waits until n bytes are here. false = the file ends before that. */
  async fill(n: number): Promise<boolean> { while (this.have < n && !this.over) { const r = await this.from.next(); if (r.done) this.over = true; else if (r.value.length) { this.parts.push(r.value); this.have += r.value.length; } } return this.have >= n; }
  /** The next n bytes if they are here already, otherwise a promise to wait for before asking again. */
  next(n: number): Bytes | Promise<void> { return this.have >= n ? this.cut(n) : this.fill(n).then((ok) => { if (!ok) throw new Error('a part of the game arrived incomplete. Load the page again'); }); }
  async take(n: number): Promise<Bytes> { const b = this.next(n); if (b instanceof Uint8Array) return b; await b; return this.cut(n); }
  /** Everything that is left. */
  async rest(): Promise<Bytes> { if (this.size) return this.into(new Uint8Array(this.size - this.taken)); while (!this.over) await this.fill(this.have + 1); return this.cut(this.have); }
  /** Fills an array of the right size as the bytes come in. */
  async into(out: Bytes, progress?: (p: number) => void): Promise<Bytes> { let o = 0; while (o < out.length) { if (!this.have) await this.next(1); const p = this.parts[0], n = Math.min(p.length, out.length - o); out.set(this.cut(n), o); o += n; progress?.(o / out.length); } return out; }
  async ended(): Promise<boolean> { return !(await this.fill(1)); }
  private cut(n: number): Bytes {
    this.have -= n; this.taken += n; const f = this.parts[0]; if (!n) return new Uint8Array(0); if (f.length === n) { this.parts.shift(); return f; } if (f.length > n) { this.parts[0] = f.subarray(n); return f.subarray(0, n); }
    const out = new Uint8Array(n); let o = 0; while (o < n) { const p = this.parts[0], k = Math.min(p.length, n - o); out.set(k === p.length ? p : p.subarray(0, k), o); o += k; if (k === p.length) this.parts.shift(); else this.parts[0] = p.subarray(k); } return out;
  }
}
export const feed = (url: string): Feed => new Feed(opened(stored(url)), address(url).size);
export async function whole(url: string, progress?: (p: number) => void): Promise<Bytes> { const f = feed(url), b = f.size ? await f.into(new Uint8Array(f.size), progress) : await f.rest(); progress?.(1); return b; }
/** Lets go of the main thread for a moment, so that the browser can draw the loading bar and throw away what nobody needs any more. */
export const breath = (ms = 0): Promise<void> => nap(ms);
