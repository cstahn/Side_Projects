/** Fonts go through Vite as URLs, so the single-file build inlines them and the game works offline. */
import anton from '@fontsource/anton/files/anton-latin-400-normal.woff2?url';
import b600 from '@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2?url';
import b700 from '@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2?url';
import b700i from '@fontsource/barlow-condensed/files/barlow-condensed-latin-700-italic.woff2?url';

let started: Promise<void> | null = null;
/** Resolves when all faces are usable (canvas text needs that). Never rejects: a missing font must not stop the game. */
export function loadFonts(): Promise<void> {
  return (started ??= Promise.all([
    face('Anton', anton, '400'), face('Barlow Condensed', b600, '600'), face('Barlow Condensed', b700, '700'), face('Barlow Condensed', b700i, '700', 'italic'),
  ]).then(() => undefined));
}
async function face(name: string, url: string, weight: string, style = 'normal'): Promise<void> {
  try {
    const f = new FontFace(name, `url(${url})`, { weight, style, display: 'swap' });
    document.fonts.add(f);
    await f.load();
  } catch (e) { console.warn('font failed', name, weight, e); }
}
