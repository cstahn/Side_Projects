import { budget } from '../core/tier';
import { bytesOf as unpack } from '../render/inlined';
import { FILES, type FileId } from './files';
import { PULSE, type Slice } from './manifest';
import { bytesOf, rateOf, room } from './plan';

/** A decoded file. `shift` corrects for the silence different decoders leave at the front of an MP3. */
export interface Loaded { buf: AudioBuffer; shift: number }
export interface Cut { buf: AudioBuffer; at: number; len: number; rpm: number }

/** Every sound file begins with a click at PULSE seconds. Where it really is tells us what this decoder did. */
export function findShift(d: Float32Array, rate: number): number {
  let best = 0, at = -1; // the first loud place and its top within a thousandth of a second: before the click there is silence, after it the first sound may be louder
  for (let i = 0, m = Math.min(d.length, Math.floor(rate * 0.2)), end = m; i < end; i++) { const a = Math.abs(d[i]); if (a > best) { if (best <= 0.4 && a > 0.4) end = Math.min(m, i + Math.ceil(rate * 0.001) + 1); best = a; at = i; } }
  const s = at / rate - PULSE;
  return best > 0.2 && s > -0.03 && s < 0.13 ? s : 0;
}

/** Single-file builds inline the sounds as data: addresses, and some web views refuse to fetch() those. */
export async function bytes(url: string): Promise<ArrayBuffer> {
  if (url.startsWith('data:')) return unpack(url.slice(url.indexOf(',') + 1)).buffer;
  const r = await fetch(url);
  if (!r.ok && r.status !== 0) throw new Error(`${r.status} ${url}`);
  return r.arrayBuffer();
}

/** Seconds after which a decoder that says nothing is given up, times a file is tried in a row, seconds until it is tried again, seconds a file that was asked for by name stays, seconds it stays even when another one wants the room. */
const PATIENCE = 12, TRIES = 2, AGAIN = 30, STAY = 40, HOLD = 5;

/** Rings after so many seconds in which the page was awake: while the city is built nothing can answer, and that is not the decoder's fault. Gives back what stops it. */
function bell(secs: number, ring: () => void): () => void { let n = 0; const t = setInterval(() => { if (++n >= secs) { clearInterval(t); ring(); } }, 1000); return () => clearInterval(t); }

/**
 * Fetches and decodes, one file after the other: a browser needs several times the size of a file while it unpacks it, and v0.3 unpacked eight at the same time. A file that fails is simply silent.
 * plan() says what should be there, the most important first; load() and cut() ask for anything else by name.
 */
export class Bank {
  private raw = new Map<FileId, Promise<ArrayBuffer>>(); private done = new Map<FileId, Loaded>(); private tries = new Map<FileId, number>(); /** Files given up, and when. */ private lost = new Map<FileId, number>(); /** Files the special decoder refused. */ private plain = new Set<FileId>();
  /** Files somebody asked for by name: when that was last, and since when. */ private asked = new Map<FileId, { at: number; since: number }>();
  private must: FileId[] = []; private more: FileId[] = []; /** What should be in memory: must, asked for, and as much of `more` as there is room for. */ private list: FileId[] = [];
  private waits = new Map<FileId, ((l: Loaded | null) => void)[]>(); private busy: FileId | null = null; private machines = new Map<number, BaseAudioContext>(); private ahead = false;
  failed: string[] = []; /** The most that was ever held, in bytes, and how many files were unpacked. For tests. */ peak = 0; count = 0;
  /** ctx: null as long as there is no sound. Nothing is unpacked then. */
  constructor(private ctx: () => BaseAudioContext | null) {}

  private get now(): number { return performance.now() / 1000; }
  /** Start the download without decoding. */
  prefetch(f: FileId): Promise<ArrayBuffer> {
    let p = this.raw.get(f); if (p) return p; p = bytes(FILES[f]); p.catch(() => this.raw.delete(f));
    if (!FILES[f].startsWith('data:') && !budget.light) this.raw.set(f, p); // the packed files are small (5 MB), so that the next race needs no net. What travels inside the page is there already
    return p;
  }
  /** Fetch these one by one in the background, so that a sound is there when it is needed. */
  async fetchAhead(l: readonly FileId[]): Promise<void> { if (this.ahead || budget.light) return; this.ahead = true; for (const f of l) if (!FILES[f].startsWith('data:')) try { await this.prefetch(f); } catch { /* again when it is needed */ } }

  /** What should be in memory from now on. The rest is let go, except what was asked for a moment ago. */
  plan(must: readonly FileId[], more: readonly FileId[] = []): void { this.must = [...must]; this.more = [...more]; this.sort(); this.next(); }
  private sort(): void {
    const t = this.now, rate = this.ctx()?.sampleRate ?? 48000, out = new Set<FileId>(); for (const [f, a] of this.asked) if (t - a.at > STAY && !this.waits.has(f)) this.asked.delete(f); for (const [f, at] of this.lost) if (t - at > AGAIN) { this.lost.delete(f); this.tries.delete(f); this.plain.delete(f); }
    const [nice, most] = room(); let held = 0; if (this.must.length) out.add(this.must[0]); for (const f of this.must) held += bytesOf(f, rate);
    const holds = (f: FileId, since: number): number => (t - since < HOLD && (this.busy === f || this.done.has(f)) ? 1 : 0); // two that want the same room every frame take turns, they do not push each other out sixty times a second
    for (const [f] of [...this.asked].sort(([f, a], [g, b]) => holds(g, b.since) - holds(f, a.since) || b.at - a.at)) { const n = bytesOf(f, rate); if (held + n > most) this.asked.delete(f); else if (!out.has(f)) { out.add(f); held += n; } } // the newest wish wins; one that finds no room stays silent
    for (const f of this.must) out.add(f); for (const f of this.more) if (!out.has(f) && held + bytesOf(f, rate) <= nice) { out.add(f); held += bytesOf(f, rate); }
    this.list = [...out]; for (const f of [...this.done.keys()]) if (!out.has(f)) this.drop(f); for (const f of [...this.waits.keys()]) if (!out.has(f)) this.tell(f, null);
  }
  /** Nothing that was asked for by name is needed any more. */
  calm(): void { this.asked.clear(); }
  /** Asks for a file by name: it comes next, and stays for a while after the last time. */
  ask(f: FileId): void { if (this.must.includes(f) || !this.ctx()) return; const t = this.now, a = this.asked.get(f); if (a) a.at = t; else this.asked.set(f, { at: t, since: t }); if (!this.done.has(f) && !this.list.includes(f)) { this.sort(); this.next(); } }
  load(f: FileId): Promise<Loaded | null> {
    const have = this.done.get(f); if (have) return Promise.resolve(have); if ((this.tries.get(f) ?? 0) >= TRIES) return Promise.resolve(null);
    return new Promise((ok) => { const l = this.waits.get(f); if (l) l.push(ok); else this.waits.set(f, [ok]); this.ask(f); this.next(); });
  }
  private tell(f: FileId, l: Loaded | null): void { const w = this.waits.get(f); this.waits.delete(f); if (w) for (const ok of w) ok(l); }
  private next(): void {
    if (this.busy || !this.ctx()) return; const f = this.list.find((f) => !this.done.has(f) && (this.tries.get(f) ?? 0) < TRIES); if (!f) return; this.busy = f;
    void this.decode(f).then((l) => { if (l && (this.list.includes(f) || this.waits.has(f))) { this.done.set(f, l); this.count++; this.peak = Math.max(this.peak, this.memory); } this.tries.delete(f); this.tell(f, l); },
      (e) => { const n = (this.tries.get(f) ?? 0) + 1; this.tries.set(f, n); this.failed.push(`${f}: ${e?.message ?? e}`); if (n >= TRIES) { this.lost.set(f, this.now); this.tell(f, null); } })
      .then(() => { this.busy = null; this.next(); });
    const at = this.list.indexOf(f); if (!budget.light) for (const g of this.list.slice(at + 1, at + 4)) if (!this.done.has(g) && !FILES[g].startsWith('data:')) this.prefetch(g).catch(() => {}); // the next ones come over the net meanwhile
  }
  /** A decoder that leaves the sound at the rate we want; the player takes care of the difference. The context itself when that is not possible. One for each rate: old browsers never let go of them. */
  private machine(rate: number): BaseAudioContext {
    const c = this.ctx()!; if (!rate || rate >= c.sampleRate || typeof OfflineAudioContext === 'undefined') return c; let m = this.machines.get(rate);
    if (!m) { try { m = new OfflineAudioContext(1, 1, rate); } catch { m = c; } this.machines.set(rate, m); } return m;
  }
  private async decode(f: FileId): Promise<Loaded | null> {
    let calm = () => {}; const late = new Promise<never>((_, no) => { calm = bell(2 * PATIENCE, () => { this.raw.delete(f); /* asked anew next time */ no(new Error('the net is too slow')); }); }), raw = await Promise.race([this.prefetch(f), late]).finally(() => calm()); // it goes on coming, but the others need not wait for it
    if (!this.ctx()) return null; const kept = this.raw.has(f);
    const go = (m: BaseAudioContext, data: ArrayBuffer) => new Promise<AudioBuffer>((ok, no) => { // the callback form also works in old web views
      const bad = (e: unknown) => { this.plain.add(f); no(e ?? new Error('cannot be unpacked')); }, stop = bell(PATIENCE, () => no(new Error('no answer'))), end = <T>(g: (x: T) => void) => (x: T) => { stop(); g(x); }, r = m.decodeAudioData(data, end(ok), end(bad)); if (r && typeof r.catch === 'function') r.catch(end(bad));
    });
    const buf = await go(this.machine(this.plain.has(f) ? 0 : rateOf(f)), kept ? raw.slice(0) : raw); // the second try goes without the special decoder
    return { buf, shift: findShift(buf.getChannelData(0), buf.sampleRate) };
  }
  /** Forget the decoded samples (big), keep the small download. */
  drop(f: FileId): void { this.done.delete(f); }
  get(f: FileId): Loaded | undefined { return this.done.get(f); }
  /** Are all of these there? Asks for the ones that are not. */
  has(l: readonly FileId[]): boolean { let all = true; for (const f of l) if (!this.done.has(f)) { this.ask(f); all = false; } return all; }
  /** Is everything that has to be there unpacked, or given up? */
  get settled(): boolean { return this.must.length > 0 && this.must.every((f) => this.done.has(f) || (this.tries.get(f) ?? 0) >= TRIES); }
  /** Decoded sound data held in memory, in bytes. */
  get memory(): number { let n = 0; for (const l of this.done.values()) n += l.buf.length * l.buf.numberOfChannels * 4; return n; }

  /** The place of a sound in its file. Null when it is not there (yet): then it is asked for. */
  cut(s: Slice): Cut | null {
    const l = this.done.get(s[0]); if (!l || this.asked.has(s[0])) this.ask(s[0]); if (!l) return null;
    return { buf: l.buf, at: Math.max(0, s[1] + PULSE + l.shift), len: s[2], rpm: s[3] ?? 0 };
  }
}
