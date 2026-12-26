/**
 * FORM: how well the others drive, from race to race. One number between 0 and 1 in the save. It goes up after wins, more after clear ones, and down after
 * bad places, so that whoever you are, somebody is beside you at the last corner. It is read once at the start. Inside a race they only look at you when you are far
 * behind or far in front (BAND in src/rivals/rivals.ts; a duel is different: there the two of you watch each other, see edgeOf), and the cars are the same as yours. What changes is how much of them the drivers use (levelAt in src/rivals/drivers.ts).
 */
import type { SaveData } from '../core/contracts';
import { clamp } from '../core/math';
import type { RivalKey } from '../rivals/drivers';

/** A new player, and every save from before there was a form. Lower than STREET since v0.4: a hand on the pedals is slower than the autopilot was. */ export const FORM = 0.12;
/** The form at which the others drive as street racers do: the bend in the line below. */ const STREET = 0.3;
export const formOf = (d: Pick<SaveData, 'form'>): number => (typeof d.form === 'number' && Number.isFinite(d.form) ? clamp(d.form, 0, 1) : FORM);
/** The three rungs of a duel ladder stay a ladder: a little under, at, and a little over what the player is used to. */
export const RUNG = [-0.07, 0, 0.05];
/** In a duel the rival looks at the other car (Rivals.duel): so many seconds in front they try to be at the flag. The first one lets the player win a little more often than not, the third is a fight. */
export const edgeOf = (form: number, wins: number): number => [-0.6, -0.2, 0.2][Math.min(2, wins)] + clamp((form - STREET) * 1.2, -0.6, 0.6);
/**
 * The same drivers are not equally hard to beat everywhere: they plan every bend of a road they know, a hand sees it on the sign. In plain streets that is nothing, on Switchback Road and behind the beach half a minute. So each race has its own number, measured
 * since v0.4 by hand: a decent driver with two thumbs (Hands in debug/bot.ts, three seeds) against the field at the form of a new player (tests/zz-driver-races.test.ts, tests/zz-car-field.test.ts). -0.7 makes them about an eighth slower. Seven were set again when the sign had learned to look one place ahead: until then the player drove up to a third further than they did.
 */
const TRACK: Record<string, number> = {
  'race-candy': -0.75, 'race-post': -0.35, 'race-lumen': -0.45, 'race-rust': -0.25, 'wreckline-lap': -0.2, 'candy-lost-property': -0.4, 'rw-inventory': -0.5, 'rw-bridge-too-short': 0.2, 'race-ring': -0.25, 'race-glass2': -0.4, 'city-4': -0.3, 'race-rust2': -0.8, 'race-red2': -0.7,
  'flash-flood': -0.9, 'wreckline-widdershins': -1, 'race-red': -1.05, 'candy-needlework': -2.2, 'city-1': -1.05, 'glass-curtain': -0.5, 'glass-errands': -1.6, 'hairpin-happiness': -1.1, 'city-2': -1.15, 'flood-warning': -1.7, 'city-3': -1.4,
};
/** How well they drive today, 0 = warm-up, 1 = street, 2 = midnight; below that for people who are still learning, a little beyond for those who win everything. */
export const paceOf = (form: number, duel: RivalKey | undefined, wins = 0, id = ''): number => { const f = form + (duel ? RUNG[Math.min(2, wins)] : 0); return (f < STREET ? 0.24 - (STREET - f) * 6 : 0.24 + (f - STREET) * 2.8) + (TRACK[id] ?? 0); }; // below that it goes down quickly: whoever is new and slow is to win a race soon
/** How much the others look at the player in this race: all of it in the first three of somebody new, half later. Duels have their own way, and the last events of the ladder are honest. */
export const bandOf = (done: number, level: number, duel = false): number => (duel || level >= HONEST ? 0 : done < 3 ? 1 : 0.5), /** From this level on. */ HONEST = 18;
/**
 * The form after a race. `gap` = seconds to the best of the others, + = won by so much, - = behind the winner; `time` = seconds the race took.
 * A win always counts a little, a lost race never makes them better, and one bad evening does not undo ten good ones.
 */
export function nextForm(form: number, r: { place: number; racers: number; gap: number; time: number; dnf?: boolean }): number {
  if (r.dnf) return clamp(form - 0.08, 0, 1); const by = clamp((r.gap / Math.max(40, r.time)), -0.08, 0.13); // share of the race time: two seconds in a sprint are more than in a long one
  return clamp(form + (r.place === 1 ? Math.max(0.02, by) : Math.min(r.place === 2 ? -0.005 : r.place >= r.racers ? -0.05 : -0.015, by)), 0, 1);
}
