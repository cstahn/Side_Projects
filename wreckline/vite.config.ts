import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import pkg from './package.json' with { type: 'json' };
// @ts-ignore plain script
import { mapHash } from './tools/lib/map-hash.mjs';
// @ts-ignore plain script
import { shrink, zip } from './tools/lib/shrink.mjs';

const single = !!process.env.SINGLE;
/** WEB=1: a small folder for hosting: the program, the sound files and the packs in pieces. */
const web = !!process.env.WEB;
/**
 * Everything packed goes beside the program, never into it: text inside a program stays in memory for ever, and v0.3 held 33 MB of it twice (docs/PHONE-v0.3.1.md). src/render/packs.ts reads the pieces, and describes the address each import gives.
 * Model packs and the map are written small (tools/lib/shrink.mjs, src/render/unpack.ts) and zipped, together about a quarter of the plain files; pictures are packed already. Dev mode reads the plain files.
 *   the app       one file each, as it is
 *   hosted        files of 2 MB of base64 that are programs as well (pack-<name>-<n>.js): hosts serve those for certain, and if fetch() is forbidden the page can still import them
 *   single file   the same text in pieces of 1 MB, beside the program in the page
 */
const PIECE = single ? 3 << 18 : 3 << 19; /* bytes; as base64 a third more */ const beside: string[] = [];
type Emit = { emitFile(f: { type: 'asset'; name?: string; fileName?: string; source: Uint8Array | string }): string };
/** Packs a file and answers with its address, as an expression for the program. */
function pack(ctx: Emit, name: string, plain: Uint8Array, zipped: boolean): string {
  const z = zipped ? (zip(plain) as Buffer) : Buffer.from(plain), stamp = createHash('sha1').update(z).digest('hex').slice(0, 8), top = `pack:${plain.length}:${stamp}`; if (!single && !web) return `"${top}|"+import.meta.ROLLUP_FILE_URL_${ctx.emitFile({ type: 'asset', name: name + '.bin', source: z })}`;
  const at: string[] = []; for (let o = 0, k = 0; o < z.length; o += PIECE, k++) { const text = z.subarray(o, o + PIECE).toString('base64'); if (single) { at.push(`"|#pack-${name}-${k}"`); beside.push(`<script type="text/plain" id="pack-${name}-${k}">${text}</script>`); } else at.push(`"|"+import.meta.ROLLUP_FILE_URL_${ctx.emitFile({ type: 'asset', fileName: `assets/pack-${name}-${k}.js`, source: `export const stamp="${stamp}";export default"${text}"` })}`); }
  return `"${top}"+${at.join('+')}`;
}
const packs: Plugin = {
  name: 'packs', apply: 'build', enforce: 'pre', buildStart() { beside.length = 0; },
  load(id) {
    if (!/\.bin\?url$/.test(id)) return; const f = id.split('?')[0], name = basename(f, '.bin').replace(/_/g, '-'), art = /^(layers|surface|books|sky)$/.test(name), b = readFileSync(f); return 'export default ' + pack(this as unknown as Emit, name, art ? b : shrink(b, basename(f)), !art);
  },
  /** The physics engine brings its machine code as 4 MB of text inside its program, and the browser would keep two copies of that. It travels like the other packs. */
  transform(code, id) {
    if (!/rapier3d-compat[\\/].*\.mjs$/.test(id)) return; const m = /module_or_path:\w+\.toByteArray\("([A-Za-z0-9+/=]+)"\)\.buffer/.exec(code); if (!m) throw new Error('packs: the machine code of the physics engine is not where it was');
    return { code: `import{whole as wlWhole}from${JSON.stringify(fileURLToPath(new URL('./src/render/packs.ts', import.meta.url)))};` + code.replace(m[0], `module_or_path:(yield wlWhole(${pack(this as unknown as Emit, 'physics', Buffer.from(m[1], 'base64'), true)})).buffer`), map: null };
  },
};
/** Only plain letters in the program: a single one that is not (it was a minus sign) makes the browser keep all of it with two bytes per letter. */
const plain: Plugin = {
  name: 'plain-letters', apply: 'build', enforce: 'post', generateBundle: { order: 'post', handler(_o, bundle) { for (const f of Object.values(bundle)) if (f.type === 'chunk') { if (!single && /[A-Za-z0-9+/]{400000}/.test(f.code)) throw new Error(`${f.fileName} holds a file as text, and the browser would keep it for ever: let the plugin 'packs' put it beside the program`); f.code = f.code.replace(/[^\0-\x7f]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')); } } },
};
/** The single file: puts the pieces into the page. src/render/inlined.ts reads each one and removes it. */
const packsBeside: Plugin = {
  name: 'packs-beside', apply: 'build', enforce: 'post',
  generateBundle: { order: 'post', handler(_o, bundle) { for (const f of Object.values(bundle)) if (f.type === 'asset' && f.fileName.endsWith('.html')) { const html = String(f.source), body = html.lastIndexOf('</body>'); if (!beside.length || body < 0) throw new Error('packs-beside: no packs, or no page'); f.source = html.slice(0, body) + beside.join('\n') + '\n' + html.slice(body); } } },
};
export default defineConfig(({ command }) => ({
  base: './',
  define: { __VERSION__: JSON.stringify(pkg.version), __MAP_HASH__: JSON.stringify(mapHash()) },
  publicDir: command === 'build' ? false : 'public', // everything the game needs is imported; public/ is for the dev pages
  plugins: [packs, plain, ...(single ? [viteSingleFile({ removeViteModuleLoader: true }), packsBeside] : [])],
  build: {
    target: 'es2022',
    outDir: single ? 'dist-single' : web ? 'dist-web' : 'dist',
    assetsInlineLimit: single ? 100_000_000 : web ? (f: string) => !f.endsWith('.mp3') : 4096,
    chunkSizeWarningLimit: 20_000,
    // hosting keeps files between versions, so names stay the same
    ...(web ? { rollupOptions: { output: { entryFileNames: 'assets/game.js', chunkFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' } } } : {}),
  },
}));
