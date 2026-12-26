/** The faults that the code readers found in v0.4, one test each: every one of them failed before its repair. Weapons first, then bangs and holes. */
import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import type { Game } from '../src/core/contracts';
import { v3 } from '../src/core/math';
import { createSave } from '../src/core/save';
import { payNote, RUN } from '../src/core/lastrun';
import type { Vehicle } from '../src/core/types';
import { Arena, PAY } from '../src/modes/arena';
import { Modes } from '../src/modes/modes';
import { TUNE } from '../src/powerups/defs';
import type { GrandFinale } from '../src/powerups/effects/finale';
import { HZ, Tape } from '../src/replay/tape';
import { Replay } from '../src/replay/replay';
import { Sight } from '../src/replay/sight';
import { applyRun, levelAt, payHalfway } from '../src/tasks/economy';
import { RoadBoss } from '../src/tasks/roadboss';
import { COOK, isTanker } from '../src/vehicle/cookoff';
import { BALL, BALL_TAPE } from '../src/weapons/ball';
import { gearNews } from '../src/weapons/gear';
import { BOWL } from '../src/world/districts/redrock-roads';
import { SetPiece, SetPieces } from '../src/world/setpieces';
import { HOLE, ShopGlass, type Hole } from '../src/world/shopglass';
import { kit } from './bangs-kit';
import { yard } from './houses-kit';
import { car, fake } from './score-fake';
import { arms, type Arms } from './weapons-kit';

const Q = { x: 0, y: 0, z: 0, w: 1 }, race = (r: Arms, finish: number) => Object.assign(r.view, { mode: 'race', timeUsed: 99, race: { type: 'sprint', left: 1, checkpoints: [{ pos: { x: 0, y: 0, z: finish } }] } });

describe('rockets of the others', () => {
  test('one that is meant for the rival ahead flies past the player in between, who has not been warned, and hits the rival', async () => {
    for (const back of [20, 40]) {
      const r = await arms(45), gap = 8; race(r, -9000); const ahead = r.car('rivet', 'rival', 0, 300 - gap, 0, 45), him = r.car('rivet', 'rival', 0, 300 + back, 0, 45); r.cruise(ahead, 45); r.cruise(him, 45); r.put(r.me, 0, 300, 45); r.put(ahead, 0, 300 - gap, 45); r.put(him, 0, 300 + back, 45); r.w.reset(); (r.p as any).picked(); // eleven seconds of peace for the player
      let met: Vehicle | null = null, shot = false; const f = r.w.rockets.onHit; r.w.rockets.onHit = (s, v) => { met ??= v; f(s, v); }; r.g.events.on('shot', (e) => { if (e.v === him) shot = true; }); const L = r.g.vehicles.list, i = L.indexOf(ahead);
      r.run(9, () => { if (!shot) for (const [v, d] of [[ahead, -gap], [him, back]] as const) { const t = v.body.translation(); v.body.setTranslation({ x: t.x, y: t.y, z: r.me.pos.z + d }, true); } return met || (shot && !r.w.rockets.air.length); }); expect(i).toBeGreaterThan(0); expect(shot).toBe(true); expect(met, `${back} m behind`).toBe(ahead); expect(r.w.foes.log.length).toBe(0);
    }
  });
  test('nobody takes aim at the player when the shot itself would fall into the last 150 metres', async () => {
    const aim = async (left: number): Promise<number> => { const r = await arms(45); race(r, 300 - left); r.w.foes.reset(); return (r.w.foes as unknown as { fair(): boolean }).fair() ? 1 : 0; }; expect(await aim(200)).toBe(1); expect(await aim(165)).toBe(0); expect(await aim(140)).toBe(0);
  });
});

describe('GRAND FINALE in the arena', () => {
  /** One show. The thrower stands `x` metres east of the middle of the Bowl and looks east. */
  const show = async (o: { me: number; speed?: number; him: [number, number]; drives?: number }) => {
    const r = await arms(0); r.auto.clear(); r.view.mode = 'arena'; const him = r.car('rivet', 'rival', 0, 0, 0, 0), E = -Math.PI / 2; r.put(r.me, BOWL.x + o.me, BOWL.z, o.speed ?? 0, E); r.put(him, BOWL.x + o.him[0], BOWL.z + o.him[1], o.drives ?? 0, Math.PI); if (o.speed) r.cruise(r.me, o.speed); if (o.drives) r.cruise(him, o.drives);
    const cam = r.g.gfx.camera.position, lens = (): void => { cam.set(r.me.pos.x - r.me.fwd.x * 6.5, 2.6, r.me.pos.z - r.me.fwd.z * 6.5); }, S: { u: number; him: number; lens: number }[] = []; lens(); r.run(0.3, () => { lens(); }); const at0 = Math.hypot(r.me.vel.x, r.me.vel.z);
    r.g.events.on('explosion', (e) => { if (e.kind === 'finale') { S.push({ u: Math.hypot((e.pos.x - BOWL.x) / BOWL.rx, (e.pos.z - BOWL.z) / BOWL.rz), him: Math.hypot(e.pos.x - him.pos.x, e.pos.z - him.pos.z), lens: Math.hypot(e.pos.x - cam.x, e.pos.z - cam.z) }); expect(e.spare).toBe(r.me.id); } });
    r.p.give(r.me, 'finale'); expect(r.p.use(r.me)).toBe(true); const f = r.p.effects.find((e) => e.id === 'finale') as GrandFinale; r.run(3.6, () => { lens(); }); expect(S.length).toBe(TUNE.finale.shells); expect(r.me.health).toBe(1); return { r, him, S, f, at0, hits: S.filter((s) => s.him < TUNE.finale.r).length };
  };
  test('all eight come down on the floor, and on the marked enemy, not far beyond the wall', async () => {
    for (const o of [{ me: -20, him: [2, 0] as [number, number] }, { me: -25, him: [0, 6] as [number, number], drives: 6 }, { me: 10, him: [45, 0] as [number, number] }]) { const { S, him, hits } = await show(o), t = JSON.stringify(o); for (const s of S) expect(s.u, t).toBeLessThan(1.001); expect(hits, t).toBeGreaterThanOrEqual(2); expect(him.health, t).toBeLessThan(0.95); }
  });
  test('an enemy right before the bonnet gets it as well, and nothing goes off in front of the lens', async () => { const { S, f, r, hits } = await show({ me: -20, him: [-12, 0] }); expect(Math.hypot(f.at.x - r.me.pos.x, f.at.z - r.me.pos.z)).toBeGreaterThan(13.9); for (const s of S) { expect(s.u).toBeLessThan(1.001); expect(s.lens).toBeGreaterThan(15); } expect(hits).toBeGreaterThanOrEqual(1); });
  test('whoever drives through his own show towards the wall is safe, and it stays inside', async () => { const { S, r } = await show({ me: -30, speed: 24, him: [10, 16] /* beside the way, or he is thrown before the bonnet */ }); for (const s of S) expect(s.u).toBeLessThan(1.001); expect(r.me.wrecked).toBe(false); });
});

describe('what a shot counts', () => {
  test('own rockets and one GRAND FINALE are no chain of bangs; the drums they light are, from one on, and never closer together than the beat', async () => {
    const r = await arms(30), said: number[] = []; r.g.events.on('chainBang', (e) => said.push(e.n)); r.harm.eye = () => r.me.pos; r.wall(0, 215, 20, 1); r.auto.clear(); r.put(r.me, 0, 300, 0); r.run(0.2); for (let i = 0; i < 4; i++) { r.w.launch(r.me, null); r.run(0.35); } r.run(3); r.put(r.me, 0, 100, 0); r.p.give(r.me, 'finale'); r.run(0.5); expect(r.p.use(r.me)).toBe(true); r.run(5);
    expect(r.of('explosion').map((e) => e.kind).filter((k) => k === 'rocket' || k === 'finale').length).toBe(12); expect(r.of('explosion').filter((e) => e.chain)).toEqual([]); expect(said).toEqual([]);
    const k = await kit(), P = k.props; for (let i = 0; i < 5; i++) P.add('barrel', v3(i * 7, 0, -30), 0); k.run(0.1); k.harm.blast(v3(-3, 1, -30), 6.5, 8.5, 1, { kind: 'rocket' }); k.run(4); const n = k.booms.map((b) => b.chain ?? 0); expect(n.slice(0, 4)).toEqual([0, 1, 2, 3]); expect(k.said[0]).toBe(3); for (let i = 1; i < k.booms.length; i++) expect(k.booms[i].t - k.booms[i - 1].t, `bang ${i}`).toBeGreaterThan(0.3);
  });
  test('the insurance pays half for whatever was shot: cars, lorries, rivals, one or many', () => {
    const go = (def: string, kind: Vehicle['kind'], weapon: boolean, n: number): number => {
      const f = fake() as any, g = f.g; g.ui.callout = () => {}; g.harm = { tool: '' }; f.step(); g.modes = { view: { mode: 'roam', timeLeft: 60, phase: 'play' } }; for (let i = 0; i < n; i++) { const v = f.add(car(100 + i, kind, def, 40, -40)); if (weapon) g.harm.tool = 'rocket'; g.events.emit('wreck', { victim: v, by: 1, cause: weapon ? 'weapon' : 'ram', force: 2, pos: v.pos }); g.harm.tool = ''; v.wrecked = true; f.secs(11); }
      f.me.speed = 40; let sum = 0; g.events.on('insured', (e: any) => { sum = e.sum; }); f.crash(); f.secs(0.6); return sum;
    };
    for (const [def, kind, each] of [['sedan', 'traffic', 2800], ['mixer', 'traffic', 6000], ['rivet', 'rival', 5000]] as const) for (const n of [1, 2]) { const v = go(def, kind, false, n), w = go(def, kind, true, n); expect(v - w, `${n} x ${def}`).toBeGreaterThanOrEqual(n * each * 0.5 - 50); expect(v - w, `${n} x ${def}`).toBeLessThanOrEqual(n * each * 0.5 * 1.25 + 50); }
    const all = go('tanker', 'rival', true, 1); expect(go('tanker', 'rival', false, 1) - all, 'a rival in a lorry is both').toBeGreaterThanOrEqual(5450);
  });
  test('the arena and ROAD BOSS as well', () => {
    const f = fake() as any, g = f.g, him = car(2, 'rival', 'rivet'), lorry = car(9, 'traffic', 'mixer'); f.add(him); f.add(lorry); const m = { g, live: true, event: { mode: 'arena' }, view: { phase: 'play' }, say: () => true }, A = new Arena(m as never) as any, F = (v: Vehicle, you: boolean) => { const q = { id: v.id, name: '', color: 0, v, score: 0, wrecks: 0, downs: 0, row: 0, rowT: 0, you, downT: 0, calm: 0, place_: 1 }; A.byId.set(v.id, q); return q; }, me = (A.me = F(f.me, true)); F(him, false);
    const pays = (victim: Vehicle, cause: string): number => { me.score = me.row = me.rowT = 0; g.events.emit('wreck', { victim, by: 1, cause, force: 1.4, pos: victim.pos }); return me.score; }; for (const v of [him, lorry]) { const ram = pays(v, 'ram'); expect(ram).toBeGreaterThan(100); expect(pays(v, 'weapon')).toBeCloseTo(ram * PAY.shot, 0); }
    const B = Object.create(RoadBoss.prototype); B.k = { g }; const bill = (cause: string): number => { B.bill = B.off = 0; B.wreck({ victim: lorry, by: 1, cause, force: 1.4, pos: lorry.pos }); return B.bill; }; expect(bill('ram')).toBeGreaterThan(0); expect(bill('weapon')).toBeCloseTo(bill('ram') / 2); const thing = (tool: string): number => { g.harm = { tool }; B.bill = 0; B.smash({ type: 'bin', value: 100, force: 1, instigator: 1 }); return B.bill; }; expect(thing('')).toBe(100); expect(thing('ball')).toBe(50);
  });
});

describe('GUTTER BALL', () => {
  test('opens with a run that was left half way or cut off: nobody reads those results, so the title page tells it. With results that are read it is told there, once', () => {
    const at3 = () => { const s = createSave(null), d = s.d; d.stats.runs = 20; d.level = 3; d.notoriety = levelAt(4) - 1; return s; }, run = () => ({ mode: 'race', title: 'x', place: 0, score: 60000, bestChain: 0, wrecks: 9, smashes: 80, scrap: 0, notoriety: 0, stars: 0, records: [], unlocked: [] as string[], headline: '' }) as never;
    const names = (s: ReturnType<typeof at3>) => gearNews(s).map((w) => w.name); for (const later of [false, true]) { const s = at3(); expect(payHalfway(s, run(), 70, { unread: true, later })).toBe(true); expect(s.d.level).toBeGreaterThanOrEqual(4); expect(names(s)).toEqual(['GUTTER BALL']); expect(names(s)).toEqual([]); }
    const s = at3(), note = new Map([[RUN, JSON.stringify({ at: 1, mode: 'race', title: 'x', score: 60000, had: 0, best: 0, wrecks: 9, smashes: 80, sec: 70, way: [0, 0, 0], runs: 20 })]]), store = { getItem: (k: string) => note.get(k) ?? null, setItem: (k: string, v: string) => void note.set(k, v), removeItem: (k: string) => void note.delete(k) }; expect(payNote(store as never, s)).not.toBeNull(); expect(names(s)).toEqual(['GUTTER BALL']);
    const t = at3(), r = run() as { unlocked: string[] }; applyRun(t, r as never, { seconds: 70 }); expect(r.unlocked).toContain('NEW WEAPON: GUTTER BALL'); expect(names(t)).toEqual([]);
  });
  test('and leaving a race, a Rush or an arena says so (modes.ts), while free roam shows its own results', () => {
    const said: unknown[] = []; for (const [id, mode] of [['x', 'race'], ['roam', 'roam'], ['rush', 'roam']]) { const M = Object.create(Modes.prototype); const save = createSave(null); save.d.stats.runs = 20; save.d.level = 3; save.d.notoriety = levelAt(4) - 1; Object.assign(M, { returning: true, event: { id, mode, name: 'x' }, view: { timeUsed: 70, phase: 'play', mode }, light: { leave() {} }, records: { leave() {}, won: [] }, cur: { clear() {} }, columns: { hide() {} }, tally: { wrecks: 9, smashes: 80, bestChain: 0, houses: 0 }, carried: 0, broken: [], roam: { where: () => ({ pos: v3(), heading: 0 }) }, count_: (r: { unlocked: string[] }) => { said.push(r.unlocked.some((t) => /GUTTER BALL/.test(t))); }, g: { save, tasks: {}, ui: { hint() {} }, score: { total: 60000, mayhem: 0, bank() {} } } }); M.leave(); said.push(gearNews(save).length); }
    expect(said, 'race: on the title page; free roam: on its results, not twice; Rush: on the title page').toEqual([1, true, 0, 1]);
  });
  test('three balls, the second ends early: both that still roll are on the tape', async () => {
    const r = await arms(20), F = new Float32Array(BALL_TAPE * BALL.most), B = r.w.ball; r.auto.clear(); r.put(r.me, 0, 380, 0); r.wall(12, 366, 4, 1); r.run(0.1); B.fire(r.me, null); r.run(0.2); r.put(r.me, 12, 380, 0); r.run(0.05); B.fire(r.me, null); /* into the wall */ r.run(1.6); r.put(r.me, 3, 380, 0); r.run(0.05); B.fire(r.me, null); r.run(0.3);
    B.note(F, 0); expect(B.balls.length).toBe(2); const x = [0, 1].filter((k) => F[k * BALL_TAPE + 3] > 0).map((k) => Math.round(F[k * BALL_TAPE])); expect(x.sort()).toEqual(B.balls.map((b) => Math.round(b.now.x)).sort());
  });
});

describe('holes in the walls', () => {
  /** The same thing three.js does with an attribute that needs an update (WebGLAttributes.js, updateBuffer). */
  const upload = (a: THREE.InstancedBufferAttribute, chip: Float32Array): void => { const R = a.updateRanges; if (!R.length) chip.set(a.array as Float32Array); else { for (const r of R) chip.set((a.array as Float32Array).subarray(r.start, r.start + r.count), r.start); a.clearUpdateRanges(); } };
  const street = () => {
    const pos = v3(), g = { gfx: { scene: new THREE.Scene(), reflect() {}, camera: { position: new THREE.Vector3() } }, vehicles: { player: { pos } }, world: { groundY: () => 0 }, props: {} } as any, G = new ShopGlass(g, [], [], [{ k: 0, col: 0x884433, col2: 0 }]) as any, A = G.A as THREE.InstancedBufferAttribute[], chip = A.map((a) => new Float32Array(a.array.length)), seen = A.map((a) => a.version);
    const frame = (): void => A.forEach((a, i) => { if (a.version !== seen[i]) { upload(a, chip[i]); seen[i] = a.version; } }), tear = (x: number): void => { pos.x = x; G.open_({ id: 0, x, y: 0, z: 0, heading: 0, w: 2.4, h: 1.7, up: false, look: 1 }, 20, v3(), 1); }; return { G, g, chip, frame, tear, drawn: (): number[] => Array.from({ length: G.shown }, (_, k) => chip[0][k * 4]), listed: (): number[] => (G.holes as Hole[]).map((h) => h.x) };
  };
  test('when the 97th makes the oldest one go, the graphics chip hears of all that moved, also when a blast tears three at once', () => {
    const w = street(); for (let i = 1; i <= HOLE.most; i++) { w.tear(i * 10); w.frame(); } expect(w.drawn()).toEqual(w.listed()); for (let i = 1; i <= 6; i++) { w.tear(960 + i * 10); w.frame(); expect(w.drawn(), `hole ${96 + i}`).toEqual(w.listed()); } for (let i = 7; i <= 9; i++) w.tear(960 + i * 10); w.frame(); expect(w.drawn()).toEqual(w.listed()); w.chip.forEach((c, i) => expect(Array.from(c.subarray(0, w.G.shown * 4))).toEqual(Array.from(w.G.A[i].array.subarray(0, w.G.shown * 4))));
  });
  test('and free roam remembers the newest ones over a race, although the list is no longer than before', () => {
    const w = street(), M = Object.create(Modes.prototype); let both: number[] = []; const P = (w.g.props = { get broken() { if (both.length !== w.G.gone.length) both = [...w.G.gone]; return both; }, set both(b: number[]) { both = b; } }); Object.assign(M, { g: { props: P }, broken: [], street: null }); for (let i = 1; i <= HOLE.most; i++) w.tear(i * 10); M.noteStreet(); expect(M.broken).toEqual(w.G.gone); const n = M.broken.length; w.tear(2000); M.noteStreet(); expect(M.broken.length).toBe(n); expect(M.broken).toEqual(w.G.gone); const was = M.broken; M.noteStreet(); expect(M.broken, 'nothing new: no new list').toBe(was);
  });
});

describe('bangs', () => {
  test('heavy things clang after a restart as they did before it', async () => {
    const k = await kit(), P = k.props as any, drop = (): number => { k.fx.length = 0; for (let i = 0; i < 4; i++) k.props.debris('nothing', v3(20 + i * 3, 6, -20), Q, v3(0, -8, 0), v3(), 1, { mass: 400, half: v3(0.6, 0.4, 0.6) }); k.run(2); return k.fx.filter((s) => s === 'snd debris').length; };
    expect(drop()).toBe(4); P.clock += 600; /* ten minutes of free roam */ expect(drop()).toBeGreaterThan(0); P.restore(); for (const s of [k.props, k.harm]) (s as any).reset?.(); k.g.time.now = 0; expect(drop()).toBe(4);
  });
  class Giant extends SetPiece { hits: string[] = []; constructor(g: Game) { super(g, { id: 'bridge-x', name: 'x', pos: v3(0, 0, -30), radius: 90, cost: 3, armed: false, fired: false, routeBreaker: true }); } override boom(p: { x: number; z: number }, r: number, power: number, by: number): void { if (power >= 9 && Math.hypot(p.x, p.z + 30) < r + 4) this.hits.push(`${power} by ${by}`); } protected onWarn(): void {} protected onAction(): void {} protected move(): void {} protected onRestore(): void {} draw(): void {} }
  test('a burnt-out car brings no giant down; in a race no stranger closes the course with a tanker or a drum, and no weapon, not even through the drums it has lit. The bumper of the player still can', async () => {
    expect(COOK.power).toBeLessThan(9); const run = async (mode: string, how: 'rival' | 'rocket' | 'ram' | 'tanker'): Promise<number> => {
      const k = await kit(), S = new SetPieces(k.g), G = S.register((g) => new Giant(g)) as Giant; (k.g as any).setpieces = S; k.view.mode = mode; for (const x of [-9, 0, 5]) k.props.add('barrel', v3(x, 0, -33), 0); k.run(0.1);
      if (how === 'rocket') k.harm.blast(v3(-12, 1, -33), 6.5, 8.5, 1, { kind: 'rocket' }); else if (how === 'tanker') k.vs.wreck(k.car('tanker', 6, -40), 3, 'ram', 2); else k.props.smash(0, v3(0, 0, -20), 1, how === 'ram' ? 1 : 3); k.run(4); expect(k.booms.filter((b) => b.kind === 'prop' || b.kind === 'tanker').length).toBeGreaterThan(0); return G.hits.length; };
    for (const how of ['rival', 'rocket', 'tanker'] as const) { expect(await run('race', how), how).toBe(0); expect(await run('roam', how), how).toBeGreaterThan(0); } expect(await run('race', 'ram')).toBeGreaterThan(0);
  });
  test('the orange boards go with the tanker, in free roam and in a crash', async () => {
    for (const mode of ['roam', 'pileup']) { const k = await kit(), G = k.g as any, mesh: any = { visible: false, position: {}, quaternion: {}, scale: { setScalar() {} }, updateMatrix() {} }; k.view.mode = mode; k.view.crash = { phase: 'crash' }; G.view = { pose() {} }; (k.harm as any).plates = [{ mesh, is: isTanker }]; const t = k.car('tanker', 0, -45); k.run(0.2); k.harm.update(); expect(mesh.visible).toBe(true); k.vs.wreck(t, 1, 'ram', 2); k.run(0.8); if (mode === 'pileup') G.physics.explode(v3(t.pos.x, 1, t.pos.z), 17, 20, 1); /* run.ts: the crash has a fuse of its own */ k.run(2); k.harm.update(); expect(mesh.visible, mode).toBe(false); }
  });
  test('a transformer and a cage of bottles do all they can, also beside a burning gas main', async () => {
    const go = async (main: boolean): Promise<[number, number, number]> => { const k = await kit(), P = k.props; for (let i = 0; i < 30; i++) P.add('lamp', v3(-30 + i * 2, 0, -60), 0); if (main) P.add('gas_main', v3(60, 0, -40), 0); const t = P.add('transformer', v3(0, 0, -50), 0), c = P.add('gas_cage', v3(20, 0, -45), 0); k.run(0.1); if (main) P.smash(P.total - 3, v3(0, 0, -10), 1, 1); k.run(1.5); k.lamps.length = 0; const n = k.fx.length; P.smash(t, v3(0, 0, -10), 1, 1); P.smash(c, v3(0, 0, -10), 1, 1); k.run(4); const out = [new Set(k.lamps.filter((i) => i < 30)).size, k.fx.slice(n).filter((s) => s === 'snd whistle').length] as const; if (main) k.run(9); return [...out, k.fx.filter((s) => s === 'gasjet').length]; };
    const [a, b] = [await go(false), await go(true)]; expect(b.slice(0, 2)).toEqual(a.slice(0, 2)); expect(a[0]).toBe(24); expect(a[2]).toBe(0); expect(b[2], 'it burns its twelve seconds').toBeGreaterThan(80); expect(b[2]).toBeLessThan(90);
  });
  test('a balcony that has come off costs no car any speed', async () => {
    const k = await kit(), P = k.props as any, i = P.add('balcony', v3(0, 0.3, -20), 0); k.run(0.1); P.fell(i, v3(0, 0, 0.1), 8, 1, false); const body = P.rigid.find((r: any) => r.on && r.prop === i); expect(body.mass).toBeGreaterThan(300); const kicks: number[] = [], kick = k.vs.kick.bind(k.vs); k.vs.kick = (v, i2, at) => { if (v === k.me) kicks.push(Math.hypot(i2.x, i2.z)); kick(v, i2, at); }; k.run(0.6); k.vs.place(k.me, v3(body.p.x, 0, body.p.z + 14), 0, 30, true); const was = { ...body.p }; k.run(0.7); expect(Math.hypot(body.p.x - was.x, body.p.z - was.z), 'the car did reach it').toBeGreaterThan(1); expect(kicks).toEqual([]);
  });
});

describe('the replay', () => {
  const film = async () => { const L = await yard(), g = L.g as any; g.view = {}; const tape = new Tape(L.g), sounds: string[] = [], quiet: boolean[] = [], bursts = { quiet: false }, G = Object.create(g); Object.assign(G, { fx: { echo: { emit() {} }, burst() {}, bursts, update() { quiet.push(bursts.quiet); } }, audio: { play: (s: string) => { sounds.push(s); } }, gfx: { camera: { aspect: 2.16 }, post: {}, pipe: {}, update() {}, lampsOn() {}, lampsOff() {}, scene: null }, setpieces: { list: [] } }); const r = new Replay(G) as any; r.tape = tape; r.sight = new Sight(G, tape, () => {}, () => false); return { L, tape, r, sounds, quiet, bursts }; };
  test('a rocket that went off right before the lens is left out of the picture and heard all the same', async () => {
    const { L, tape, r, sounds } = await film(); L.run(0.2, () => tape.step()); L.ev.emit('explosion', { pos: v3(2, 1, -6), radius: 6.5, power: 8.5, instigator: 1, size: 'M', look: 'none', kind: 'rocket' }); L.run(0.2, () => tape.step()); L.ev.emit('explosion', { pos: v3(2, 1, -6), radius: 6.5, power: 8.5, instigator: 1, size: 'M', look: 'none', kind: 'crash' }); L.run(0.2, () => tape.step()); r.load(); r.hero = L.car; r.heard = 0; r.hear(r.end, true); expect(sounds).toEqual(['firework']);
  });
  test('a jump runs the pictures up to the moment without the bangs that belong to them, and then they sound again', async () => { const { L, tape, r, quiet, bursts } = await film(); L.run(3, () => tape.step()); r.load(); r.kind = 'replay'; r.wipe = r.show = () => {}; r.jump(r.end - HZ * 0.2, false); expect(quiet.length).toBeGreaterThan(5); expect(quiet.every(Boolean)).toBe(true); expect(bursts.quiet).toBe(false); });
});
