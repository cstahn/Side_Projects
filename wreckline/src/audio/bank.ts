import { FILES, type FileId } from './files';
import { PULSE, type Slice } from './manifest';

/** A decoded file. `shift` corrects for the silence different decoders leave at the front of an MP3. */
export interface Loaded { buf: AudioBuffer; shift: number }
export interface Cut { buf: AudioBuffer; at: number; len: number; rpm: number }

/** Every sound file begins with a click at PULSE seconds. Where it really is tells us what this decoder did. */
export function findShift(d: Float32Array, rate: number): number {
  let best = 0, at = -1;
  for (let i = 0, m = Math.min(d.length, Math.floor(rate * 0.145)); i < m; i++) { const a = Math.abs(d[i]); if (a > best) { best = a; at = i; } }
  const s = at / rate - PULSE;
  return best > 0.2 && s > -0.03 && s < 0.09 ? s : 0;
}

/** Single-file builds inline the sounds as data: addresses, and some web views refuse to fetch() those. */
export async function bytes(url: string): Promise<ArrayBuffer> {
  if (url.startsWith('data:')) {
    const s = atob(url.slice(url.indexOf(',') + 1)), n = s.length, b = new Uint8Array(n);
    for (let i = 0; i < n; i++) b[i] = s.charCodeAt(i);
    return b.buffer;
  }
  const r = await fetch(url);
  if (!r.ok && r.status !== 0) throw new Error(`${r.status} ${url}`);
  return r.arrayBuffer();
}

/** The sample rate a file was made at (build.py). Decoded sound is big: at the 48 kHz of the phone the soundtrack, engines and explosions would take a third more memory and sound the same. */
export const rateOf = (f: string): number => (f === 'sfx' || f.endsWith('_drums') ? 0 : f.endsWith('_bass') || f === 'engines' ? 24000 : 32000);
/** A decoder that leaves the sound at that rate; the player takes care of the difference. The context itself when that is not possible. */
function decoder(ctx: BaseAudioContext, rate: number): BaseAudioContext {
  if (!rate || rate >= ctx.sampleRate || typeof OfflineAudioContext === 'undefined') return ctx;
  try { return new OfflineAudioContext(1, 1, rate); } catch { return ctx; }
}

/** Fetches and decodes on demand. A file that fails is simply silent. */
export class Bank {
  private raw = new Map<FileId, Promise<ArrayBuffer>>();
  private done = new Map<FileId, Loaded>();
  private busy = new Map<FileId, Promise<Loaded | null>>();
  failed: string[] = [];
  constructor(private ctx: () => BaseAudioContext | null) {}

  /** Start the download without decoding. */
  prefetch(f: FileId): Promise<ArrayBuffer> {
    let p = this.raw.get(f);
    if (!p) { p = bytes(FILES[f]); p.catch(() => this.raw.delete(f)); this.raw.set(f, p); }
    return p;
  }
  load(f: FileId): Promise<Loaded | null> {
    const have = this.done.get(f); if (have) return Promise.resolve(have);
    let p = this.busy.get(f);
    if (!p) {
      p = this.prefetch(f).then((raw) => new Promise<Loaded | null>((ok, no) => {
        const c = this.ctx(); if (!c) return ok(null);
        const got = (buf: AudioBuffer) => { const l = { buf, shift: findShift(buf.getChannelData(0), buf.sampleRate) }; this.done.set(f, l); ok(l); };
        const r = decoder(c, rateOf(f)).decodeAudioData(raw.slice(0), got, no); // the callback form also works in old web views
        if (r && typeof r.catch === 'function') r.catch(no);
      })).catch((e) => { this.failed.push(`${f}: ${e?.message ?? e}`); return null; }).finally(() => this.busy.delete(f));
      this.busy.set(f, p);
    }
    return p;
  }
  /** Forget the decoded samples (big), keep the small download. */
  drop(f: FileId): void { this.done.delete(f); }
  get(f: FileId): Loaded | undefined { return this.done.get(f); }
  /** Decoded sound data held in memory, in bytes. */
  get memory(): number { let n = 0; for (const l of this.done.values()) n += l.buf.length * l.buf.numberOfChannels * 4; return n; }

  cut(s: Slice): Cut | null {
    const l = this.done.get(s[0]); if (!l) return null;
    return { buf: l.buf, at: Math.max(0, s[1] + PULSE + l.shift), len: s[2], rpm: s[3] ?? 0 };
  }
}
