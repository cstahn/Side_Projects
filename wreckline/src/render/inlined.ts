/**
 * Packs that travel inside the page. In most builds they are data: addresses in the program. In the single file they stand beside the program as text nobody runs (vite.config.ts, 'packs-beside'):
 * a program of 45 MB is slow to read, and the browser would keep every pack twice for as long as the game runs. Here each one is taken out of the page when it is needed, and then it is gone.
 */
/** The base64 text of a pack, or null when it is an ordinary file that must be fetched. Works once per pack. */
export function inlined(url: string): string | null {
  if (url.startsWith('data:')) return url.slice(url.indexOf(',') + 1); if (!url.startsWith('#')) return null;
  const e = document.getElementById(url.slice(1)); if (!e) throw new Error(`Nothing inside the page is called ${url}`); const t = e.textContent ?? ''; e.remove(); return t;
}
export function bytesOf(t: string): Uint8Array<ArrayBuffer> {
  const quick = (Uint8Array as unknown as { fromBase64?(t: string): Uint8Array<ArrayBuffer> }).fromBase64; if (quick) return quick.call(Uint8Array, t);
  const s = atob(t), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b;
}
