/**
 * The vehicles as the interface sees them: what each one can do, how to get it, its three goals. The one place that knows where this comes from.
 * The rules offer it as `g.garage`; without them the plain list of cars is shown, with no talents and no goals.
 */
import type { Game } from '../core/contracts';
import { commas, title } from './dom';
import { CARS, STARTER, carEarned, carHint, paintNumbers, selectCar } from '../tasks/economy';

export interface CarGoal { id: string; text: string; have: number; need: number; done: boolean; /** 0 = the paint is the reward. */ scrap: number }
export interface CarPaint { id: string; name: string; a: string; b: string; glow: string; earned: boolean }
export interface CarCard {
  id: string; name: string; blurb: string; level: number; owned: boolean;
  talent: { name: string; line: string } | null; best: string;
  /** The task that wins it. Reaching `level` always works as well. */ unlock: { text: string; have: number; need: number } | null;
  goals: CarGoal[]; paint: CarPaint | null;
}
export interface FleetSource { list(): CarCard[]; bestFor(event: string): string | null }

const source = (g: Game): FleetSource | null => { const s = (g as unknown as { garage?: Partial<FleetSource> }).garage; return s && typeof s.list === 'function' ? (s as FleetSource) : null; };
export function fleet(g: Game): CarCard[] {
  const s = source(g); if (s) { try { const L = s.list(); if (L.length) return L; } catch (e) { console.warn('garage list', e); } }
  const d = g.save.d; return CARS.map((c) => ({ id: c.id, name: c.name, blurb: '', level: c.level, owned: d.owned.includes(c.id), talent: null, best: '', unlock: d.owned.includes(c.id) || c.id === STARTER ? null : { text: carHint(d, c.id).replace(/ or reach level \d+$/, ''), have: carEarned(d, c) ? 1 : 0, need: 1 }, goals: [], paint: null }));
}
export const allDone = (c: CarCard): boolean => c.owned && c.goals.length > 0 && c.goals.every((q) => q.done);
/** How far on the way to it, 0..1: the task or the level, whichever is closer. */
export const share = (c: CarCard, level: number): number => Math.min(1, Math.max(c.unlock && c.unlock.need > 1 ? c.unlock.have / c.unlock.need : 0, c.level > 1 ? level / c.level : 1));

/** A vehicle whose model is not in the pack can be looked at in the list, never driven. */
export function built(g: Game, id: string): boolean { const d = g.vehicles.defs[id]; return !!d && (!g.assets?.has || g.assets.has(d.model)); }
/** Get in: it stands there in its own colours and is the one the next run starts with. */
export function getIn(g: Game, id: string): boolean { if (!built(g, id) || !g.save.d.owned.includes(id)) return false; selectCar(g.save, id); g.vehicles.setPlayerCar(id, paintNumbers(g.save.d, id)); return true; }
/** An owned vehicle that would suit this event better than the one you are in. */
export function goodChoice(g: Game, event: string): CarCard | null {
  const id = source(g)?.bestFor(event) ?? null; if (!id || id === g.save.d.car || !g.save.d.owned.includes(id) || !built(g, id)) return null; return fleet(g).find((c) => c.id === id) ?? null;
}
/**
 * How far the showroom camera has to stand back so the whole vehicle fits between list and panel, and how high its middle is.
 * `back`: 1 = the starter coupe. Long ones need width (seen at an angle), tall ones need height; a hatchback fills the picture as well as a bus.
 */
export function stand(g: Game): { back: number; mid: number } { const h = g.vehicles.player.def.half, tall = h.y * 2.5 + 0.3, wide = h.z * 1.114 + h.x * 1.66; return { back: Math.max(wide * 1.9, tall * 3.8) / 7.9, mid: tall / 2 }; }

export interface FleetNews {
  /** A goal of the vehicle you drive, or the task for the next one, is a good step further. */ moved(c: CarCard, text: string, have: number, need: number): void;
  goal(c: CarCard, q: CarGoal, last: boolean): void; won(c: CarCard): void;
}
/** Watches the list and says what changed. Looks once a second, so it costs nothing, and it needs no events from the rules. */
export class FleetWatch {
  private seen = new Map<string, number>(); private own = new Set<string>(); private ready = false; private t = 0;
  constructor(private g: Game, private news: FleetNews) {}
  /** What is true now is not news. */ forget(): void { this.ready = false; }
  update(dt: number): void { if ((this.t -= dt) > 0) return; this.t = 1; this.look(); }
  look(): void {
    const L = fleet(this.g), first = !this.ready, car = this.g.save.d.car; this.ready = true;
    for (const c of L) {
      if (c.owned && !this.own.has(c.id)) { this.own.add(c.id); if (!first) this.news.won(c); }
      c.goals.forEach((q, i) => { const k = `${c.id} ${q.id}`, was = this.seen.get(k), now = q.done ? 1e9 : step(q.have, q.need); if (was === now) return; this.seen.set(k, now); if (first || was === undefined || now < was || !c.owned) return; if (q.done) this.news.goal(c, q, c.goals.every((x) => x.done) && i >= 0); else if (c.id === car) this.news.moved(c, q.text, q.have, q.need); });
      if (!c.owned && c.unlock && c.unlock.need > 1) { const k = c.id + ' key', was = this.seen.get(k), f = c.unlock.have / c.unlock.need, now = f >= 0.8 ? 2 : f >= 0.5 ? 1 : 0; if (was !== now) { this.seen.set(k, now); if (!first && was !== undefined && now > was) this.news.moved(c, c.unlock.text, c.unlock.have, c.unlock.need); } }
    }
  }
}
/** Few steps count one by one, many only at every quarter: a note, not a ticker. */
/** "3 / 5", and "1.5 / 2.5" where the goal is not a whole number. */ export const qty = (n: number, need: number): string => (Number.isInteger(need) ? commas(Math.floor(n)) : n.toFixed(1));
export const step = (have: number, need: number): number => (need <= 6 ? Math.floor(have) : Math.floor((4 * have) / Math.max(1, need)));

/** What is still missing, one and many. The tasks are in src/tasks/goals.ts; one that is not in here is told in its own words. */
const MORE: Record<string, [string, string]> = {
  tusk: ['MORE WRECK', 'MORE WRECKS'], dunerat: ['MORE BIG JUMP', 'MORE BIG JUMPS'], oldflame: ['MORE DUEL WON', 'MORE DUELS WON'], meter: ['MORE SIDE JOB', 'MORE SIDE JOBS'], vesper: ['MORE RACE WON', 'MORE RACES WON'], towtruck: ['MORE REPO MEN JOB WON', 'MORE REPO MEN JOBS WON'],
  ballast: ['MORE ARENA EVENT WITH 2 STARS', 'MORE ARENA EVENTS WITH 2 STARS'], highchair: ['MORE DIRT TRACK GATE', 'MORE DIRT TRACK GATES'], lastsupper: ['MORE FIND', 'MORE FINDS'], nightbus: ['MORE SITE WITH SILVER', 'MORE SITES WITH SILVER'], switchblade: ['MORE EVENT WITH 3 STARS', 'MORE EVENTS WITH 3 STARS'], premium: ['MORE SITE WITH GOLD', 'MORE SITES WITH GOLD'],
};
/** "6 MORE WRECKS: TUSK IS YOURS": the vehicle that is nearest, by its task or by the level, whichever is closer. '' = all of them are yours. */
export function nextCar(g: Game): string {
  const lv = g.save.d.level; let b: CarCard | null = null, bs = -1; for (const c of fleet(g)) if (!c.owned && built(g, c.id)) { const s = share(c, lv); if (s > bs) { bs = s; b = c; } } if (!b) return '';
  const u = b.unlock, task = u && !/^reach level/i.test(u.text) && u.have / u.need >= lv / b.level, n = Math.max(1, Math.ceil(task ? u!.need - u!.have : b.level - lv)), w = task ? MORE[b.id] : (['more level', 'more levels'] as [string, string]);
  return w ? `${commas(n)} ${w[n === 1 ? 0 : 1]}: ${title(b.name)} is yours` : `${u!.text}: ${title(b.name)} is yours`;
}
