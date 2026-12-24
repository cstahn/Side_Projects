import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import pkg from './package.json' with { type: 'json' };
// @ts-ignore plain script
import { mapHash } from './tools/lib/map-hash.mjs';
// @ts-ignore plain script
import { shrink, zip } from './tools/lib/shrink.mjs';

const single = !!process.env.SINGLE;
/** WEB=1: a small folder for hosting. Everything is inside the script except the sound files. */
const web = !!process.env.WEB;
/** Model packs are written small (tools/lib/shrink.mjs, src/render/unpack.ts) and zipped, in every build: together about a quarter of the plain files. src/render/assets.ts opens both. Dev mode reads the plain files. */
const PACK = 'data:application/gzip;base64,', ART = 'data:application/x-art;base64,';
const zipPacks: Plugin = {
  name: 'zip-packs', apply: 'build', enforce: 'pre',
  load(id) {
    if (single && /(layers|surface|books)\.bin\?url$/.test(id)) return `export default "${ART}${readFileSync(id.split('?')[0]).toString('base64')}"`; // pictures: packed already
    if (!/(cars|cars_mid|props|map|map_\w+)\.bin\?url$/.test(id)) return; const f = id.split('?')[0], z = zip(shrink(readFileSync(f), basename(f)));
    if (!single && !web) return `export default import.meta.ROLLUP_FILE_URL_${this.emitFile({ type: 'asset', name: basename(f), source: z })}`; // the app: files of their own, like the pictures. A string inside the program would stay in memory for ever
    return `export default "${PACK}${z.toString('base64')}"`;
  },
};
/** The single file: takes the packs out of the program and puts them beside it, as text nobody runs. src/render/inlined.ts reads each one and removes it, so the page does not keep 45 MB of letters twice. */
const packsBeside: Plugin = {
  name: 'packs-beside', apply: 'build', enforce: 'post',
  generateBundle: { order: 'post', handler(_o, bundle) {
    for (const f of Object.values(bundle)) if (f.type === 'asset' && f.fileName.endsWith('.html')) {
      let html = String(f.source), n = 0, beside = ''; for (const kind of [PACK, ART]) for (let at = html.indexOf(kind); at >= 0; at = html.indexOf(kind, at)) { const quote = html[at - 1], end = html.indexOf(quote, at), text = html.slice(at + kind.length, end), id = `pack-${n++}`; if (!/["'`]/.test(quote) || !text) throw new Error('packs-beside: this is not a string'); beside += `<script type="text/plain" id="${id}">${text}</script>\n`; html = `${html.slice(0, at)}#${id}${html.slice(end)}`; }
      const body = html.lastIndexOf('</body>'); if (!n || body < 0) throw new Error('packs-beside: no packs, or no page'); f.source = html.slice(0, body) + beside + html.slice(body);
    }
  } },
};
export default defineConfig(({ command }) => ({
  base: './',
  define: { __VERSION__: JSON.stringify(pkg.version), __MAP_HASH__: JSON.stringify(mapHash()) },
  publicDir: command === 'build' ? false : 'public', // everything the game needs is imported; public/ is for the dev pages
  plugins: [zipPacks, ...(single ? [viteSingleFile({ removeViteModuleLoader: true }), packsBeside] : [])],
  build: {
    target: 'es2022',
    outDir: single ? 'dist-single' : web ? 'dist-web' : 'dist',
    assetsInlineLimit: single ? 100_000_000 : web ? (f: string) => !f.endsWith('.mp3') : 4096,
    chunkSizeWarningLimit: 20_000,
    // hosting keeps files between versions, so names stay the same
    ...(web ? { rollupOptions: { output: { entryFileNames: 'assets/game.js', chunkFileNames: 'assets/[name].js', manualChunks: (id: string) => (/\.bin\?url$/.test(id) ? (/\/map/.test(id) ? 'packs-map' : /\/(tex|sky|fx)\//.test(id) ? 'packs-art' : 'packs-models') : undefined), assetFileNames: 'assets/[name][extname]' } } } : {}),
  },
}));
