/**
 * Which sounds are unpacked when, and how finely. Unpacked sound is 30 to 50 times the size of the file: v0.3 held 60 MB of it from the title screen on, and a phone kills a page that takes too much (docs/PHONE-v0.3.1.md).
 * So the files are small and go together (GROUPS in tools/audio/build.py), they are unpacked one after the other in the order of this list, and what nobody needs is let go again.
 */
import { budget } from '../core/tier';
import type { FileId } from './files';
import { CLIPS, ENGINES, LOOPS, MUSIC, type Slice, type StemId } from './manifest';

/** Seconds of sound in each file, with the click and the silence around it. */
export const SECS = {} as Record<FileId, number>;
for (const T of [CLIPS, LOOPS, ENGINES, ...Object.values(MUSIC).flatMap((m) => [m.stems, m.wide])]) for (const s of Object.values(T) as Slice[]) SECS[s[0]] = Math.max(SECS[s[0]] ?? 0, s[1] + s[2] + 0.22);

/** Files with nothing above 11 kHz in them, and the ones the game plays dull anyway. */
const LOW = new Set(['booms', 'boom2', 'loops']), DARK = new Set(['air', 'thunder', 'rain']);
/** v0.4 (tools/audio/boom.py), kept at 24 kHz. The tear in front of a bang is in `blast`, so on a phone the old bangs behind it (booms, boom2) need nothing above 8 kHz: that pays for a third of the new files. */
const NEW = new Set(['blast', 'pedal', 'fall', 'parked']), /** After the page was killed once, and after the second time: what else comes a little duller, so that there is room for the new ones. */ PLAIN1 = new Set(['hit3', 'street1', ...NEW]), PLAIN2 = new Set(['hit2', ...PLAIN1]);
/**
 * The rate a file is unpacked at, 0 = that of the loudspeaker. Nothing is lost on a computer: these are the rates the files were made at. On a phone a file gets twice the highest tone that is in it and that a phone can play:
 * chords, lead and engines end at 8 kHz, the bass at 6, crashes and voices of the menu have next to nothing above 11.
 */
export function rateOf(f: string): number {
  const p = budget.phone; if (f.endsWith('_side')) return p ? 12000 : 16000; if (f.endsWith('_bass')) return p ? 12000 : 24000; if (f.endsWith('_drums')) return p ? 24000 : 32000; if (/_(chords|lead)$/.test(f)) return p ? (/^roam_(chords|lead)$/.test(f) ? 12000 /* measured: what these have above 6 kHz is 38 to 46 dB under the rest. It is the longest tune, and the mode with houses, storms and jobs at the same time */ : 16000) : 24000;
  if (/^(car_|far_|engines$)/.test(f)) return p ? 16000 : 24000; if (DARK.has(f)) return p ? 16000 : 32000; if (LOW.has(f)) return p ? (budget.light > 1 || f !== 'loops' ? 16000 : 22050) : 32000; if (f === 'far') return p ? 12000 : 16000; /* what is low and long */
  if (p && (budget.light > 1 ? PLAIN2 : budget.light ? PLAIN1 : NONE).has(f)) return 16000; if (NEW.has(f)) return p ? 22050 : 24000; return p ? 22050 : 0;
}
const NONE = new Set<string>();
/** Bytes a file takes when it is unpacked. All files are mono. */
export const bytesOf = (f: FileId, speaker = 48000): number => SECS[f] * (Math.min(rateOf(f) || speaker, speaker) || speaker) * 4;
/** What fits, in bytes. Files that are only nice to have fill it up to the first number, files somebody asked for by name to the second one: 25 MB on a phone, whatever happens. */
export const room = (): readonly [nice: number, asked: number] => (budget.phone ? ROOM[budget.light] : ROOM[3]);
const MB = 1048576, ROOM = [[23.5 * MB, 24.9 * MB], [14 * MB, 16 * MB], [9 * MB, 11 * MB], [200 * MB, 200 * MB]] as const;

/** The parts of the band that play. After the page was killed once two are left (a phone hardly plays the bass anyway), after the second time none. */
export const layers = (): StemId[] => (budget.light > 1 ? [] : budget.light ? ['drums', 'chords'] : ['drums', 'bass', 'chords', 'lead']);
/** Parts that also get their stereo side. The lead is nearly mono, so a phone does without. */
export const sides = (): StemId[] => (budget.light ? [] : budget.phone ? ['chords'] : ['chords', 'lead']);
/** Files of a tune, in the order they are unpacked. */
export function tuneFiles(track: string): FileId[] { const m = MUSIC[track], out: FileId[] = []; if (!m) return out; for (const s of layers()) out.push(m.stems[s][0]); for (const s of sides()) { const w = m.wide[s]; if (w) out.push(w[0]); } return out; }
/** Files of an engine. lite = far away: every other loop. */
export function engineLoops(voice: string, on: boolean, lite: boolean): Slice[] { const l: Slice[] = []; for (let i = 0; ENGINES[`${voice}_${on ? 'on' : 'off'}${i}`]; i++) l.push(ENGINES[`${voice}_${on ? 'on' : 'off'}${i}`]); return lite ? (on ? l.filter((_, i) => i % 2 === (l.length > 2 ? 1 : 0)) : []) : l; }
const enginesOf = new Map<string, FileId[]>();
export function engineFiles(voice: string, lite: boolean): FileId[] { const k = voice + (lite ? '~' : ''); let l = enginesOf.get(k); if (!l) enginesOf.set(k, (l = [...new Set([...engineLoops(voice, true, lite), ...engineLoops(voice, false, lite)].map((s) => s[0]))])); return l; }

/** Menus and score. The title needs nothing else but its tune. */
export const MENU: FileId[] = ['ui'];
/** At the wheel, what is heard first comes first. */
export const DRIVE: FileId[] = ['loops', 'sfx', 'pedal', 'hit1', 'engines', 'blast' /* also the first rocket */, 'air', 'far', 'hit2', 'hit3', 'booms', 'street1'];
/** More variations of the same, and what comes at the end of a run. On a phone only as far as there is room; what is asked for by name comes in any case, a moment late. */
export const MORE: FileId[] = ['fall' /* the first house: wiring.ts also asks for it when one is near */, 'parked', 'prize', 'hit4', 'boom2', 'street2', 'toys', 'jobs', 'rain', 'thunder'];
