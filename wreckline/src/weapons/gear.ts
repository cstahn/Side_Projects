/** Which weapon may be chosen: by level or by its task, like the cars. Plain functions over the save, so that the garage, the title page and the launcher (weapons.ts) all say the same. */
import type { Game, ISave, SaveData, WeaponDef } from '../core/contracts';
import { WEAPONS } from './defs';

export const gearTask = (d: SaveData, w: WeaponDef): { have: number; need: number; text: string } | null => (w.task ? { have: Math.min(w.task.need, d.tally?.[w.task.key] ?? 0), need: w.task.need, text: w.task.text } : null);
export function gearOpen(d: SaveData | undefined, id: string): boolean { const w = WEAPONS.find((q) => q.id === id), t = d && w && gearTask(d, w); return !!w && !!d && (w.level <= 1 || d.level >= w.level || (!!t && t.have >= t.need)); }
/** What the car really carries: a weapon that is unknown (a broken save, a newer game) or not open yet counts as the rockets. */
export const gearOf = (d: SaveData | undefined): WeaponDef => WEAPONS.find((w) => w.id === d?.gear && gearOpen(d, w.id)) ?? WEAPONS[0];
export function chooseGear(save: ISave, id: string): boolean { if (!gearOpen(save.d, id)) return false; save.d.gear = id; save.touch(); return true; }
/** Weapons that are open and were never told about: each of them once. Kept with the words that have been explained (save.d.words). */
export function gearNews(save: ISave): WeaponDef[] { const d = save.d, L = WEAPONS.filter((w) => w.level > 1 && gearOpen(d, w.id) && !d.words?.includes('gear-' + w.id)); for (const w of L) (d.words ??= []).push('gear-' + w.id); if (L.length) save.touch(); return L; }
/** One more for the task of a weapon ('rocketed' = a car wrecked by a rocket, weapons.ts). When that opens it, the driver hears it at once; the results tell it again with a card. */
export function gearCount(g: Game, key: string): void {
  const s = g.save, d = s?.d; if (!d?.tally) return; const shut = WEAPONS.filter((w) => !gearOpen(d, w.id)); d.tally[key] = (d.tally[key] ?? 0) + 1; s.touch(); for (const w of shut) if (gearOpen(d, w.id)) g.events.emit('toast', { text: `NEW WEAPON: ${w.name}`, sub: 'Choose it in the garage', tone: 'good' });
}
