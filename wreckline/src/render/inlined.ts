/**
 * The single file has its packs beside the program, as text nobody runs, in pieces of 1 MB (vite.config.ts, 'packs'). render/packs.ts asks for them one after the other:
 * a program with everything in it is slow to read, and the browser would keep every pack twice for as long as the game runs. Here each piece is taken out of the page when it is needed, and then it is gone.
 */
/** The base64 text of a piece (#id) or of a data: address, or null when it is an ordinary file that must be fetched. Works once per piece. */
export function inlined(url: string): string | null {
  if (url.startsWith('data:')) return url.slice(url.indexOf(',') + 1); if (!url.startsWith('#')) return null;
  const e = document.getElementById(url.slice(1)); if (!e) throw new Error(`Nothing inside the page is called ${url}`); const t = e.textContent ?? ''; e.remove(); return t;
}
export function bytesOf(t: string): Uint8Array<ArrayBuffer> {
  const quick = (Uint8Array as unknown as { fromBase64?(t: string): Uint8Array<ArrayBuffer> }).fromBase64; if (quick) return quick.call(Uint8Array, t);
  const s = atob(t), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b;
}
