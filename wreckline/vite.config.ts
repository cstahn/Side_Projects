import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import pkg from './package.json' with { type: 'json' };
// @ts-ignore plain script
import { mapHash } from './tools/lib/map-hash.mjs';

const single = !!process.env.SINGLE;
/** WEB=1: a small folder for hosting. Everything is inside the script except the sound files. */
const web = !!process.env.WEB;
/** Model packs shrink to about 40% when zipped. src/render/assets.ts unzips them. */
const zipPacks: Plugin = {
  name: 'zip-packs', apply: 'build', enforce: 'pre',
  load(id) { if (!/(cars|cars_mid|props|map|map_\w+)\.bin\?url$/.test(id)) return; return `export default "data:application/gzip;base64,${gzipSync(readFileSync(id.split('?')[0]), { level: 9 }).toString('base64')}"`; },
};
export default defineConfig(({ command }) => ({
  base: './',
  define: { __VERSION__: JSON.stringify(pkg.version), __MAP_HASH__: JSON.stringify(mapHash()) },
  publicDir: command === 'build' ? false : 'public', // everything the game needs is imported; public/ is for the dev pages
  plugins: [zipPacks, ...(single ? [viteSingleFile({ removeViteModuleLoader: true })] : [])],
  build: {
    target: 'es2022',
    outDir: single ? 'dist-single' : web ? 'dist-web' : 'dist',
    assetsInlineLimit: single ? 100_000_000 : web ? (f: string) => !f.endsWith('.mp3') : 4096,
    chunkSizeWarningLimit: 20_000,
    // hosting keeps files between versions, so names stay the same
    ...(web ? { rollupOptions: { output: { entryFileNames: 'assets/game.js', chunkFileNames: 'assets/[name].js', manualChunks: (id: string) => (/\.bin\?url$/.test(id) ? (/\/map/.test(id) ? 'packs-map' : /\/(tex|sky|fx)\//.test(id) ? 'packs-art' : 'packs-models') : undefined), assetFileNames: 'assets/[name][extname]' } } } : {}),
  },
}));
