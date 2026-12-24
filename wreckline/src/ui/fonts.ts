/**
 * One typeface for the whole interface: Archivo, a variable font with an axis for weight and one for width. One file, three families:
 *   TLC Wide    a little wider than normal, for titles and big numbers
 *   TLC Text    normal width, for sentences
 *   TLC Narrow  for small labels and the instruments, where room is short
 * A face with a fixed `stretch` is always drawn at that width. That way CSS and canvas text only need a family name and a weight.
 * The file goes through Vite as a URL, so the single-file build inlines it and the game works offline.
 */
import archivo from '@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2?url';

/** Width in percent of the normal letters. */
const WIDTH: Record<string, number> = { 'TLC Wide': 110, 'TLC Text': 100, 'TLC Narrow': 88 };
let started: Promise<void> | null = null;
/** Resolves when all faces are usable (canvas text needs that). Never rejects: a missing font must not stop the game. */
export function loadFonts(): Promise<void> {
  return (started ??= Promise.all([
    ...Object.entries(WIDTH).map(([name, w]) => face(name, w)),
    face('Barlow Condensed', 80), // the clock on the bomb (src/powerups/bombclock.ts) still asks for this name
  ]).then(() => undefined));
}
async function face(name: string, width: number): Promise<void> {
  try {
    const f = new FontFace(name, `url(${archivo})`, { weight: '100 900', stretch: width + '%', style: 'normal', display: 'swap' });
    document.fonts.add(f);
    await f.load();
  } catch (e) { console.warn('font failed', name, e); }
}
/** For canvas: font('n', 700, 12). */
export const font = (kind: 'w' | 't' | 'n', weight: number, px: number): string => `${weight} ${px.toFixed(1)}px "${kind === 'w' ? 'TLC Wide' : kind === 't' ? 'TLC Text' : 'TLC Narrow'}", "Helvetica Neue", Arial, sans-serif`;
