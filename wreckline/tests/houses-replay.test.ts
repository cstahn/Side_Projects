import { expect, test } from 'vitest';
import { build, yard, type Yard } from './houses-kit';
import { drive } from '../tools/telemetry/harness';
import { CAMES, FRAMES, GONES, LOOSE, RIGID, Tape } from '../src/replay/tape';
import { Replay } from '../src/replay/replay';
import { LIGHT, RIGID as BODIES } from '../src/world/props';

const states = (L: Yard): string => { const P = L.props as any; return Array.from(P.state.slice(0, P.n)).join(''); };
test('the tape knows the size of the pools', () => { expect(RIGID).toBe(BODIES); expect(LOOSE).toBe(BODIES + LIGHT); });
test('a house that comes down in a replay: at every note each part stands, flies or is gone just as it was, the ruin is not there before its time, and afterwards nothing has changed', async () => {
  const L = await yard(), g = L.g as any; const H = build(L, 'diner'); build(L, 'greenhouse', 30, 0); L.props.smash(L.houses.all[1].parts.find((p) => p.role === 'wall')!.i, { x: 0, y: 0, z: 3 }, 1, 1); L.run(.5); // one was wounded before the tape began
  g.view = {}; const tape = new Tape(L.g); tape.clear(); const truth = new Map<number, [string, number]>(), P = L.props as any; L.vs.place(L.car, { x: 1.7, y: 0, z: -24 }, Math.PI, 40, true); let n = tape.n; const loose = (): number => [...P.rigid, ...P.light].filter((r: any) => r.on).length;
  L.run(5, () => { drive(L.car, { throttle: 1 }); tape.step(); if (tape.n !== n) { truth.set(n, [states(L), loose()]); n = tape.n; } }); expect(H.info.stage).toBe(3); expect(tape.cames).toBeGreaterThan(2); expect(tape.bytes / 1e6).toBeLessThan(4);
  const now = states(L), ring = (n: number, cap: number, a: Int32Array, f: Int32Array) => { const o: { i: number; f: number }[] = []; for (let i = Math.max(0, n - cap); i < n; i++) o.push({ i: a[i % cap], f: f[i % cap] }); return o; };
  const r = Object.assign(Object.create(Replay.prototype), { g: { props: L.props, gfx: { lampsOn() {}, lampsOff() {} } }, tape, gone: ring(tape.gones, GONES, tape.gone, tape.goneF), came: ring(tape.cames, CAMES, tape.came, tape.cameF), goneN: -1, glassN: -1 });
  const order = [...truth.keys()]; for (const f of [...order, ...order.slice().reverse(), order[70], order[3], order[140], order[20]]) { r.city(f); const [want, count] = truth.get(f)!; expect(states(L), `note ${f}`).toBe(want); const at = (f % FRAMES) * LOOSE; let c = 0; for (let s = 0; s < LOOSE; s++) if (tape.lu[at + s] !== 255) c++; expect(c, `pieces at ${f}`).toBe(count); }
  r.city(order[0]); expect(L.props.isStanding(H.ruin)).toBe(false); expect(L.props.isStanding(H.floor)).toBe(true); expect(H.parts.filter((p) => p.role !== 'in').every((p) => L.props.isStanding(p.i))).toBe(true); r.city(Infinity); expect(states(L)).toBe(now); expect(H.info.stage).toBe(3);
}, 60_000);
test('a ruin that is rebuilt far away does not wipe the tape', async () => {
  const L = await yard(), g = L.g as any; const A = build(L, 'cabin'); const B = build(L, 'noodle', 500, 0); L.vs.place(L.car, { x: 500, y: 0, z: 40 }, 0, 0, true); const hit = (h: typeof A): void => { for (let i = 0; i < 3; i++) L.houses.strike(h.info.pos, { x: 0, y: 0, z: 0 }, 9, 30, 1, 'blast'); }; hit(A); L.run(3); g.view = {}; const tape = new Tape(L.g); g.replay = { tape }; tape.clear(); L.run(1, () => tape.step()); hit(B); L.run(2.5, () => tape.step()); const n = tape.length, gone = tape.gones; expect(gone).toBeGreaterThan(20); A.since = 1e4; L.run(1.5, () => tape.step()); expect(A.info.stage).toBe(0); expect(tape.length).toBeGreaterThan(n); expect(tape.gones).toBe(gone);
}, 60_000);
