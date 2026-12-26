/** Which weapon may be chosen, what an old, a broken and a new save carry, and that it is told once (src/weapons/gear.ts). */
import { describe, expect, test } from 'vitest';
import { createSave, newSave, parseSave, SAVE_KEY, type Store } from '../src/core/save';
import { Events } from '../src/core/events';
import type { RunResult } from '../src/core/contracts';
import { WEAPONS } from '../src/weapons/defs';
import { chooseGear, gearCount, gearNews, gearOf, gearOpen, gearTask } from '../src/weapons/gear';
import { applyRun, levelAt } from '../src/tasks/economy';
import { prizes } from '../src/ui/hud/brought';
import { powerIcon, powerIcons, smallIcons } from '../src/ui/icons';

const store = (o: object | null): Store & { m: Map<string, string> } => { const m = new Map<string, string>(); if (o) m.set(SAVE_KEY, typeof o === 'string' ? o : JSON.stringify(o)); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } }; };
const run = (o: Partial<RunResult> = {}): RunResult => ({ mode: 'roam', title: '', place: 0, score: 1000, bestChain: 0, wrecks: 1, smashes: 1, scrap: 1, notoriety: 1, stars: 0, records: [], unlocked: [], headline: '', ...o });

describe('what opens a weapon', () => {
  test('the rockets from the first run, the ball at level 4 or after 20 cars wrecked with rockets', () => {
    const d = newSave(); expect(gearOf(d).id).toBe('rockets'); expect(gearOpen(d, 'rockets')).toBe(true); expect(gearOpen(d, 'ball')).toBe(false); expect(gearOpen(d, 'cannon')).toBe(false); expect(gearOpen(undefined, 'rockets')).toBe(false); expect(gearOf(undefined).id).toBe('rockets');
    d.level = 3; d.tally.rocketed = 19; expect(gearOpen(d, 'ball')).toBe(false); expect(gearTask(d, WEAPONS[1])).toMatchObject({ have: 19, need: 20 }); d.tally.rocketed = 20; expect(gearOpen(d, 'ball')).toBe(true); d.tally = {}; d.level = 4; expect(gearOpen(d, 'ball')).toBe(true);
  });
  test('what is shut cannot be chosen, what is open stays on the roof after a restart', () => { const s = store(null), a = createSave(s); expect(chooseGear(a, 'ball')).toBe(false); expect(a.d.gear).toBeUndefined(); a.d.level = 4; expect(chooseGear(a, 'ball')).toBe(true); a.flush(); expect(gearOf(createSave(s).d).id).toBe('ball'); a.reset(); expect(a.d.gear).toBeUndefined(); expect(gearOf(a.d).id).toBe('rockets'); });
  test('the twentieth car says so at once, and only then', () => { const s = createSave(null), events = new Events(), said: string[] = []; events.on('toast', (t) => said.push(t.text)); const g = { save: s, events } as never; for (let i = 0; i < 25; i++) { gearCount(g, 'rocketed'); if (i === 18) expect(said).toEqual([]); } expect(s.d.tally.rocketed).toBe(25); expect(said).toEqual(['NEW WEAPON: GUTTER BALL']); });
});
describe('saves', () => {
  test('an old one gets what its level allows, told once', () => { for (const [level, open] of [[3, false], [4, true], [18, true]] as const) { const s = store({ version: 3, notoriety: levelAt(level), level, owned: ['rivet'], stats: { runs: 20 } }), a = createSave(s); expect(gearOf(a.d).id).toBe('rockets'); expect(gearOpen(a.d, 'ball')).toBe(open); expect(gearNews(a).map((w) => w.id)).toEqual(open ? ['ball'] : []); expect(gearNews(a)).toEqual([]); a.flush(); expect(gearNews(createSave(s))).toEqual([]); } });
  test('a broken one falls back to the rockets', () => { for (const gear of [5, null, {}, '', 'BALL', 'ball ', '__proto__', 'x'.repeat(80), 'ball']) { const d = parseSave(JSON.stringify({ version: 4, notoriety: 0, level: 1, owned: ['rivet'], gear }))!; expect(gearOf(d).id).toBe('rockets'); } const d = parseSave(JSON.stringify({ version: 4, level: 9, owned: ['rivet'], gear: 'tuba', tally: { rocketed: 'many' } }))!; expect(gearOf(d).id).toBe('rockets'); expect(d.tally.rocketed).toBe(0); expect(gearOf(parseSave('{"version":4,"level":9,"owned":["rivet"],"gear":"ball"}')!).id).toBe('ball'); });
  test('level 4 brings it as a card in the results, once, beside the one thing of the ladder', () => { const s = createSave(null); s.d.level = 3; s.d.notoriety = levelAt(4) - 1; const r = run({ notoriety: 500 }); applyRun(s, r, { seconds: 60 }); expect(s.d.level).toBe(4); expect(r.unlocked.filter((t) => t === 'NEW WEAPON: GUTTER BALL').length).toBe(1); expect(prizes(r.unlocked, 9).cards.some((c) => c.small === 'New weapon' && /gutter ball/i.test(c.big))).toBe(true); const q = run(); applyRun(s, q, { seconds: 60 }); expect(q.unlocked.some((t) => /WEAPON/.test(t))).toBe(false); });
});
describe('pictures', () => { test('both weapons and the barrage have a drawing of their own, small and large', () => { for (const id of ['rocket', 'ball', 'finale']) expect(powerIcons).toContain(id); for (const w of WEAPONS) { expect(powerIcons).toContain(w.icon); expect(smallIcons).toContain(w.icon); } void powerIcon; }); });
