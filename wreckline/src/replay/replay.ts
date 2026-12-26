/**
 * REPLAY AND PHOTO MODE. While it is open the simulation stands still and is not touched: no physics step, no system thinks. game.frame() hands every picture over to frame() here.
 *
 * What the tape (tape.ts) has written down is shown by the same code that draws the game. For the length of one picture `game.vehicles` is a cast of ghosts, `game.camera` a stand-in that
 * swallows shakes and `game.time.now` the time on the tape; view.ts, props.ts and the effects do their usual work and do not know. Ghosts borrow the bodies of the real cars (view.aside), dents are
 * pressed in again up to the moment that is shown, effects are fired again by the same events (fx.echo). close() puts back every single thing.
 *   still = photo mode without a tape: the real cars, no time, a free camera
 */
import * as THREE from 'three';
import type { EventMap, Q4, V3, Vehicle } from '../core/types';
import { Layer } from '../core/contracts';
import { clamp, damp, lerp, rotate, smooth } from '../core/math';
import { PARTS, U } from '../render/midnight';
import type { WreckGame } from '../game';
import type { Body } from '../vehicle/view';
import { AT, BALLS, CAMES, CARS, DENTS, FRAMES, GONES, HZ, LOOSE, MOVES, NONE, PIECES, RIGID, SPAWNS, Tape, type Actor, type Note, type Spawn } from './tape';
import { cut, frameOf, pace, shotAt, slope, type Fall, type Pose, type Shot, type Story } from './director';
import { Lens } from './lens';
import { Sight } from './sight';

/** Dents pressed into all bodies together in one picture: going back to the start of a pile-up takes a few pictures, not one long one. */ const PRESS = 60;
/** A falling house as the director sees it, by size: rank, half of the picture it needs and its middle, metres. */ const HOUSE = { S: { k: 1, r: 5.5, y: 1.4 }, M: { k: 2, r: 8, y: 1.8 }, L: { k: 3, r: 10.5, y: 2.2 }, XL: { k: 4, r: 13, y: 2.8 } } as const;
const TAU = Math.PI * 2, V = (): V3 => ({ x: 0, y: 0, z: 0 }), FWD = { x: 0, y: 0, z: -1 }, RIGHT = { x: 1, y: 0, z: 0 }, UP = { x: 0, y: 1, z: 0 };
type Ghost = Vehicle & { a: Actor; dents: number[]; done: number; stale: boolean; shell: Body | null; born: number; bend(b: Body): void; airTime: number; hit: Uint8Array };
type Any = Record<string, any>;
const last = (L: readonly { f: number }[], f: number): number => { let a = 0, b = L.length; while (a < b) { const m = (a + b) >> 1; if (L[m].f <= f) a = m + 1; else b = m; } return a - 1; };
/** Copies the plain numbers and typed arrays of an object. Returns the way back. */
function stash(o: object): () => void { const kept: [string, unknown][] = []; for (const [k, v] of Object.entries(o)) if (typeof v === 'number' || typeof v === 'boolean') kept.push([k, v]); else if (ArrayBuffer.isView(v)) kept.push([k, (v as unknown as Float32Array).slice()]); return () => { for (const [k, v] of kept) if (ArrayBuffer.isView(v)) ((o as Any)[k] as Float32Array).set(v as unknown as Float32Array); else (o as Any)[k] = v; }; }

export class Replay {
  readonly tape: Tape; on = false; /** With a tape, or a photograph of a moment that stands still. */ kind: 'replay' | 'still' = 'replay'; playing = false; /** 1 or a quarter. */ speed = 1; /** The director holds the camera. */ auto = true; /** In the hall of the garage. */ indoors = false;
  /** Photograph: picture angle in degrees (0 = as the camera wants), tilt of the horizon in radians, brightness. */ zoom = 0; tilt = 0; light = 1; readonly lens: Lens;
  /** Where the tape is, in notes. */ at = 0; start = 0; end = 0; /** Where the film begins by itself: two seconds before the biggest moment. */ best = 0; story: Story | null = null; shots: Shot[] = []; /** Seconds the tape has stood still at its end. */ private over = 0; private back: (() => void)[] = []; /** A finger holds the time bar. */ private held = false; private shot: Shot | null = null;
  // the free camera: a point, and from where it is looked at
  private c = { p: V(), yaw: 0, pitch: .3, dist: 8, to: 8, py: 0, pp: .3 }; private pose: Pose = { p: V(), at: V(), fov: 45 }; private fov = 45; private from = new THREE.Vector3(); private look = new THREE.Vector3();
  private ghosts = new Map<Actor, Ghost>(); private byUid = new Map<number, Ghost>(); private cast: Vehicle[] = []; private hero: Vehicle | null = null; private budget = 0; private drops: { f: number; slot: number; uid: number; part: number }[][] = []; private dropAt: (object | null)[] = []; private dropC: V3[] = [];
  private bits: Any[] = []; private bitsOf: Spawn[][] = []; private notes: Note[] = []; private heard = 0; private gone: { i: number; f: number }[] = []; /** Ruins and sagging roofs, and when they turned up. */ private came: { i: number; f: number }[] = []; private goneN = -1; private glassN = -1; private log: { f: number; m: number }[][] = []; private stand!: Any; private rig!: Any;

  /** What stands in front of the lens. */ private sight: Sight;
  constructor(private g: WreckGame) { this.tape = new Tape(g); this.sight = new Sight(g, this.tape, (f) => this.giants(f), (k) => !!this.log[k]?.length); this.lens = new Lens(g.gfx.renderer); (g.view as Any).tape = this.tape; (g.fx as Any).tape = this.tape; }
  /** Enough on the tape to be worth looking at. */ get ready(): boolean { return !this.tape.off && this.tape.seconds > 2.5; }
  step(): void { this.tape.step(); }
  /** 0..1 on the time bar. */ share(f: number): number { return clamp((f - this.start) / Math.max(1, this.end - this.start), 0, 1); }
  get seconds(): number { return (this.end - this.start) / HZ; }
  /** Cars wrecked so far. In a crash it is the number of the bill at that moment, elsewhere what the results count: wrecked by the player, their own car is none. */
  get wrecks(): number { if (this.g.modes.view.mode === 'pileup') return this.tape.pile[clamp(Math.floor(this.at), this.start, this.end) % FRAMES]; let n = 0; for (const q of this.notes) if (q.kind === 'wreck' && q.by === 1 && q.f <= this.at && this.byUid.get(q.a)?.kind !== 'player') n++; return n; }
  /** The moments worth a mark on the time bar. */ get marks(): number[] { const S = this.story; return S ? [S.hit?.f, S.blast?.f, S.giant?.to, ...(S.falls ?? []).map((F) => F.to)].filter((f): f is number => f !== undefined).map((f) => this.share(f)) : []; }

  // ---------------------------------------------------------------- open and close
  open(kind: 'replay' | 'still', indoors = false): boolean {
    if (this.on) this.close(); if (kind === 'replay' && !this.ready) return false; const g = this.g, cam = g.gfx.camera, G = g.gfx as Any; this.kind = kind; this.on = true; this.indoors = indoors; this.zoom = this.tilt = 0; this.light = 1; this.over = 0; this.held = false; this.speed = 1; this.shot = null;
    { const view = cam.view?.enabled, e = cam.matrixWorld.elements, P = g.vehicles.player.pos; this.from.copy(cam.position); /* first the camera that is there: the picture goes on from it */ this.aim({ x: P.x, y: P.y + .6, z: P.z }, this.from); if (view) cam.clearViewOffset(); void e; }
    const near = cam.near, fov = cam.fov, up = cam.up.clone(), P = g.gfx.post, post = { ...P }, U4 = [U.uSee, U.uLid].map((u) => u.value.clone()), lens = U.uLens.value.clone(), F = G.pipe.final.uniforms, exp = F.uExp.value, mirror = G.mirrorY, high = G.highUp, auto = G.autoScale; G.highUp = false; /* the crash camera, far up, had switched the mirror of the wet road off */ G.autoScale = false; /* a jump of the tape says nothing about the speed of the phone */ cam.near = .15; G.pipe.lens = this.lens.draw; this.base = indoors ? 1.12 : 1; this.fov = fov;
    this.back.push(() => { cam.near = near; cam.fov = fov; cam.up.copy(up); cam.updateProjectionMatrix(); Object.assign(P, post); U.uSee.value.copy(U4[0]); U.uLid.value.copy(U4[1]); U.uLens.value.copy(lens); F.uExp.value = exp; G.mirrorY = mirror; G.highUp = high; if (G.keepDepth) { G.keepDepth = false; G.resize(); } G.autoScale = auto; G.pipe.lens = null; this.lens.drop(); g.camera.cut(); });
    const stand = (this.stand = Object.create(g.vehicles) as Any), rig = (this.rig = Object.create(g.camera) as Any); const real = g.vehicles; Object.defineProperty(stand, 'list', { get: () => (this.kind === 'still' ? real.list : this.cast) }); Object.defineProperty(stand, 'player', { get: () => this.hero }); rig.mode = 'free'; rig.addShake = rig.kick = rig.cut = () => {};
    { // what points the way for the player has no place in a picture; and things of power-ups are not on the tape, they would hang in the air where they are now
      const hid: THREE.Object3D[] = []; for (const o of g.gfx.scene.children) { const m = ((o as THREE.Mesh).material as THREE.Material | undefined)?.name ?? ''; if (o.visible && (/^(crash-(marks|road|signs|arrows).*|columns|route-help|task-beams)$/.test(o.name) || /^(crash-(marks|road|signs|arrows).*|columns|route-help)$/.test(m) || o.name === 'task-beams' || (kind === 'replay' && /^(powerups|sign_tanker|sign_lorry)$/.test(o.name)))) { o.visible = false; hid.push(o); } } this.back.push(() => { for (const o of hid) o.visible = true; }); }
    P.wreck = P.boost = 0; if (kind === 'still') { this.auto = false; this.playing = false; this.hero = g.vehicles.player; if (indoors) this.c.dist = this.c.to = clamp(this.c.dist, 4, 12); this.keepFx(false); return true; }
    this.auto = true; this.playing = true; this.nodes(); this.load(); /* the cut of the film moves the set pieces about already */ this.keepFx(true); this.back.push(g.view.aside()); this.back.push((g.props as Any).borrow(this.bits.slice(0, RIGID), this.bits.slice(RIGID))); this.back.push(() => this.city(Infinity)); this.back.push(() => { this.ball?.show(null); (g.weapons as Any)?.film?.(null); }); const best = this.best; this.at = this.start; this.jump(best, false); P.fade = .8; (G.pipe as { cut: boolean }).cut = true; return true;
  }
  close(): void { if (!this.on) return; this.on = false; while (this.back.length) this.back.pop()!(); this.sight.drop(); this.ghosts.clear(); this.byUid.clear(); this.cast.length = 0; this.notes = []; this.story = null; this.shots = []; this.hero = null; this.log = []; this.drops = []; this.bitsOf = []; this.gone = []; this.indoors = false; (this.g.gfx as Any).pipe.cut = true; }
  private base = 1; private bowls = new Float32Array(BALLS * 2); /** Draws the balls that are on the tape. */ private get ball(): { show(o: Float32Array | null, a?: number, b?: number, t?: number): void } | undefined { return (this.g.weapons as Any | undefined)?.ball; }
  /** Effects start empty and are put back as they were. */
  private keepFx(empty: boolean): void {
    const fx = this.g.fx as Any, back = [fx, fx.sprites, fx.chips].map(stash), D = fx.decals.a as THREE.InstancedBufferAttribute[], marks = D.map((a) => (a.array as Float32Array).slice()), ds = stash(fx.decals), src = (fx.emitters.src as object[]).map((s: Any) => ({ ...s, p: { ...s.p } })), warp = stash(fx.warp); if (empty) this.wipe(true);
    this.back.push(() => { this.wipe(false); D.forEach((a, i) => { (a.array as Float32Array).set(marks[i]); a.clearUpdateRanges(); a.needsUpdate = true; }); ds(); fx.decals.mesh.visible = true; back.forEach((f) => f()); warp(); (fx.emitters.src as Any[]).forEach((s, i) => Object.assign(s, src[i])); });
  }
  private wipe(marks: boolean): void { const fx = this.g.fx as Any; fx.sprites.clear(); fx.chips.clear(); fx.bursts.clear(); fx.emitters.clear(); fx.trails.clear(); if (marks) fx.decals.clear(); fx.flash = fx.flashT = fx.hit = fx.after = fx.dip = 0; const P = this.g.gfx.post; P.flash = P.hit = 0; for (const l of (this.g.gfx as Any).lights ?? []) if (l.alive && l.life !== Infinity) l.alive = false; }

  // ---------------------------------------------------------------- the tape becomes a film
  private load(): void {
    const T = this.tape, g = this.g; this.start = T.start; this.end = T.n - 1; const ring = <X>(n: number, cap: number, f: (i: number) => X): X[] => { const o: X[] = []; for (let i = Math.max(0, n - cap); i < n; i++) o.push(f(i % cap)); return o; };
    this.ghosts.clear(); this.byUid.clear(); const dents = new Map<number, number[]>(); for (const i of ring(T.dents, DENTS, (i) => i)) { const l = dents.get(T.dentUid[i]); if (l) l.push(i); else dents.set(T.dentUid[i], [i]); }
    for (let f = this.start; f <= this.end; f++) for (let s = 0; s < CARS; s++) { const w = T.who[(f % FRAMES) * CARS + s], a = w === NONE ? null : T.actors[w]; if (a && !this.ghosts.has(a)) { const v = this.ghost(a, dents.get(a.uid) ?? []); this.ghosts.set(a, v); this.byUid.set(a.uid, v); } }
    this.notes = T.heard; { const late = this.notes.filter((q) => q.kind === 'houseDown').map((q): Note => ({ ...q, kind: 'rumble', f: q.f + Math.round(HZ * .57) })); if (late.length) this.notes = [...this.notes, ...late].sort((a, b) => a.f - b.f); } /* a house is heard coming down when it does, not when its joints crack */ this.gone = ring(T.gones, GONES, (i) => ({ i: T.gone[i], f: T.goneF[i] })); this.came = ring(T.cames, CAMES, (i) => ({ i: T.came[i], f: T.cameF[i] })); this.goneN = this.glassN = -1;
    this.bitsOf = Array.from({ length: LOOSE }, () => []); for (const e of ring(T.spawned, SPAWNS, (i) => T.spawns[i])) this.bitsOf[e.slot].push(e); this.drops = Array.from({ length: PARTS }, () => []); for (const e of ring(T.losses, PIECES, (i) => T.lost[i])) this.drops[e.slot].push(e); this.dropAt = new Array(PARTS).fill(null); this.dropC = this.drops.map(V);
    if (!this.bits.length) for (let i = 0; i < LOOSE; i++) this.bits.push({ i: i % 1000, on: false, mesh: null, piece: null, uid: 0, p: V(), q: { x: 0, y: 0, z: 0, w: 1 }, kind: -1, age: 1, life: 9, shrink: 0, glow: 1, scale: 1, r: 1, g: 1, b: 1, dx: 0, dy: 0, dz: 0, sleep: false, fine: true, see: 0, rest: false }); for (const b of this.bits) { b.pp = b.p; b.pq = b.q; b.on = false; }
    this.log = T.nodes.map(() => []); for (let i = Math.max(0, T.moves - MOVES); i < T.moves; i++) { const m = i % MOVES; this.log[T.moveN[m]]?.push({ f: T.moveF[m], m }); }
    this.sight.load(); this.story = this.tell(); this.shots = cut(this.story); this.hero = [...this.ghosts.values()].find((v) => v.kind === 'player') ?? g.vehicles.player;
  }
  /** What happened, for the director. */
  private tell(): Story {
    const g = this.g, L = this.notes, me = [...this.ghosts.values()].filter((v) => v.kind === 'player').map((v) => v.a.uid), mine = (n: Note): boolean => me.includes(n.a) || me.includes(n.b), T = this.tape, crash = g.modes.view.mode === 'pileup', o = V(), car = (f: number, o: V3): V3 => { const i = clamp(Math.floor(f), this.start, this.end), j = Math.min(this.end, i + 1), k = clamp(f - i, 0, 1), O = T.origin, a = (i % FRAMES) * 3, b = (j % FRAMES) * 3; o.x = lerp(O[a], O[b], k); o.y = lerp(O[a + 1], O[b + 1], k); o.z = lerp(O[a + 2], O[b + 2], k); return o; };
    let hit: Story['hit'] = null, blast: Story['blast'] = null, big = 0, top = 0; /** Something worth far more than a bump of the own car has happened: a house, a tanker, a long chain. */ let grand = false; const wrecked = L.find((n) => n.kind === 'wreck' && me.includes(n.a)), hard = L.filter((n) => n.kind === 'impact' && mine(n) && n.x > 9);
    if (crash) { const first = (wrecked && hard.find((n) => Math.abs(n.f - wrecked.f) < 9)) ?? wrecked ?? hard[0]; /* the blow that wrecked the car, not a rail that was scraped on the way there */ if (first) hit = { f: first.f, p: first.p, k: first.x }; } else for (const n of [...hard, ...(wrecked ? [wrecked] : [])]) { const k = n.kind === 'wreck' ? 40 : n.x + (L.some((q) => q.kind === 'wreck' && Math.abs(q.f - n.f) < 9 && Math.hypot(q.p.x - n.p.x, q.p.z - n.p.z) < 14) ? 18 : 0); if (k > big) { big = k; hit = { f: n.f, p: n.p, k }; } }
    let giant: Story['giant'] = null, worth = -1; for (const s of L) if (s.kind === 'setPieceFired') { /* the most expensive thing that falls: what the plan of this crash is about first, then one the player brought down (it pays in full), then the bigger one, then the last of several */ const n = L.find((q) => q.kind === 'setPieceLanded' && q.s === s.s && q.f >= s.f), to = n?.f ?? Math.min(this.end, s.f + HZ * 2.6), k = (crash && (g.modes as Any).rules?.pileup?.site?.plan?.some((q: Any) => q.kind === 'setpiece' && q.ref === s.s) ? 4 : 0) + (s.by === 1 ? 2 : 0) + (g.setpieces.list.find((q) => q.id === s.s)?.cost === 3 ? 1 : 0); car(to, o); if (k < worth || to - s.f < HZ * .6 || Math.hypot(s.p.x - o.x, s.p.z - o.z) > 170) continue; worth = k; giant = this.falling(s.s, Math.max(this.start, to - HZ * 3.2, s.f), to, n?.p ?? s.p); }
    /* next best: houses. One the player brought down before one that a chain of bangs took, then the bigger one. Three get a picture, if they do not fall over each other */
    const homes: (Fall & { k: number })[] = [], falls: Fall[] = []; for (const n of L) if (n.kind === 'houseDown' && this.end - n.f > HZ * .8) { car(Math.min(this.end, n.f + HZ * .7), o); const S = HOUSE[n.s as keyof typeof HOUSE] ?? HOUSE.M, k = S.k + (n.by === 1 ? 4 : 0); if (Math.hypot(n.p.x - o.x, n.p.z - o.z) < 110) homes.push({ k, id: 'house:' + n.k, from: n.f, to: Math.min(this.end, n.f + Math.round(HZ * 1.5)), p: { x: n.p.x, y: n.p.y + S.y, z: n.p.z }, r: S.r, house: true }); }
    for (const { k: _k, ...h } of homes.sort((a, b) => b.k - a.k || b.from - a.from)) if (falls.length < (giant && !giant.house ? 2 : 3) && [giant, ...falls].every((q) => !q || Math.abs(q.from - h.from) > HZ * 2.2)) { if (giant) falls.push(h); else giant = h; }
    for (const n of L) if (n.kind === 'explosion' && !(giant && n.f > giant.from - 5 && n.f < giant.to + 20) /* that is another shot */) { car(n.f, o); let k = 0; for (const q of L) if (q.kind === 'explosion' && q.f >= n.f && q.f - n.f < HZ * .5 && Math.hypot(q.p.x - n.p.x, q.p.z - n.p.z) < 24) k += q.x * q.x; let last = n.f, links = 1; if (!crash) for (const q of L) if (q.kind === 'explosion' && q !== n && q.f >= last && q.f - last < HZ * .6 && q.f - n.f < HZ * 3.4 && Math.hypot(q.p.x - n.p.x, q.p.z - n.p.z) < 30) { last = q.f; links++; k += q.x * q.x * .6; } /* one after the other: the whole chain is one moment, from its first bang on */ for (const q of L) if (q.kind === 'wreck' && Math.abs(q.f - n.f) < HZ * .7 && Math.hypot(q.p.x - n.p.x, q.p.z - n.p.z) < 16) k *= 1.3; k *= smooth(130, 40, Math.hypot(n.p.x - o.x, n.p.z - o.z)); if (k > top) { top = k; blast = { f: n.f, p: n.p, k, r: crash ? undefined : n.x, last: links > 2 ? last : undefined }; } }
    if (!crash) { grand = !!giant || (!!blast && (blast.k > 250 || !!blast.last)); if (grand && hit && hit.k < 30) hit = null; } /* a nudge at 40 mph is no story beside a filling station */
    const more: NonNullable<Story['more']> = []; for (const n of [...hard].sort((a, b) => b.x - a.x)) if (n.x > (grand ? 26 : 14) && more.length < 3 && [hit, ...more].every((q) => !q || Math.abs(q.f - n.f) > HZ * 2.6) && (!crash || n.f > (hit?.f ?? 0))) more.push({ f: n.f, p: n.p, k: n.x });
    // the wrecks at the end, those near the player first
    car(this.end, o); let x = o.x * 2, z = o.z * 2, n = 2; const W: V3[] = [], i = (this.end % FRAMES) * CARS; for (let s = 0; s < CARS; s++) { const at = i + s; if (T.who[at] === NONE || !(T.cu[at * AT.CU + 5] & 1)) continue; const p = { x: T.cf[at * AT.CF], y: T.cf[at * AT.CF + 1], z: T.cf[at * AT.CF + 2] }; if (Math.hypot(p.x - o.x, p.z - o.z) < 45) { W.push(p); x += p.x; z += p.z; n++; } } const pile = { x: x / n, y: o.y, z: z / n }; let spread = 4; for (const p of W) spread = Math.max(spread, Math.min(24, Math.hypot(p.x - pile.x, p.z - pile.z) * .8));
    const m = grand && giant ? { f: giant.from } : grand ? blast : hit ?? blast; /* in a crash the first hit: the blasts come by themselves after it */ this.best = clamp((m?.f ?? this.end - HZ * 4) - HZ * 2, this.start, this.end - HZ);
    const a = V(), b = V(), ray = V(), dir = V(); return { start: this.start, end: this.end, hz: HZ, hit, blast, more, giant, falls: falls.length ? falls : undefined, wrecks: L.filter((n) => { if (n.kind !== 'wreck' || me.includes(n.a) || !this.byUid.has(n.a) || n.f < (hit?.f ?? 0) - HZ * 2) return false; car(n.f, o); return Math.hypot(n.p.x - o.x, n.p.z - o.z) < (crash ? 105 : 60); }).map((n) => ({ f: n.f, p: n.p, k: 1 })), sees: (q, f, p, huge) => this.sees(q, f, p, huge), hid: (q, f) => this.hid(q, f), aspect: g.gfx.camera.aspect, rest: W, pile, spread, car, way: (f) => { for (const w of [6, 12, 24, 60, 200]) { car(f - w, a); car(f + w, b); if (Math.hypot(b.x - a.x, b.z - a.z) > 2.5) return Math.atan2(b.x - a.x, b.z - a.z); } return 0; }, open: (p, y, d, h) => { ray.x = p.x; ray.y = p.y + 1.1; ray.z = p.z; const c = Math.cos(h); dir.x = Math.sin(y) * c; dir.y = Math.sin(h); dir.z = Math.cos(y) * c; let k = 1; for (const s of [0, -1.1, 1.1]) { ray.x = p.x + Math.cos(y) * s; ray.z = p.z - Math.sin(y) * s; const r = g.physics.ray(ray, dir, d, Layer.WORLD | Layer.PROP | Layer.SETPIECE); /* a tree or a post in front of the lens spoils a shot as well */ if (r) k -= (1 - r.dist / d) * (s ? .35 : 1); } return Math.max(0, k); } };
  }
  /** The way a set piece takes on its way down: where its middle is, and how big a picture has to be to show all of it. */
  private falling(id: string, from: number, to: number, p: V3): NonNullable<Story['giant']> {
    const at: V3[] = []; let r = 0; for (let f = from; f <= to + 15; f += 5) { const q = this.sight.fall(id, Math.min(f, this.end), p); if (!q) break; at.push(q.p); if (f > to - HZ * 1.6) r = Math.max(r, q.r); } if (!at.length) return { id, from, to, p: { x: p.x, y: p.y + 9, z: p.z }, r: 17 };
    return { id, from, to, p: { ...at[Math.min(at.length - 1, Math.max(0, Math.round((to - from) / 5) - 4))] }, r: clamp(r, 8, 40), at: (f, o) => { const k = clamp((f - from) / 5, 0, at.length - 1), i = Math.floor(k), a = at[i], b = at[Math.min(at.length - 1, i + 1)], t = k - i; o.x = lerp(a.x, b.x, t); o.y = lerp(a.y, b.y, t); o.z = lerp(a.z, b.z, t); return o; } };
  }
  /** A car of the tape. What the tape does not know (geometry, data sheet) it finds in the real one behind it. */
  private ghost(a: Actor, dents: number[]): Ghost {
    const T = this.tape, self = this, v = Object.create(a.v) as Ghost, p = V(), q: Q4 = { x: 0, y: 0, z: 0, w: 1 }, fake = { wrecked: false, def: a.def } as unknown as Vehicle, d = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, r: 0, depth: 0 };
    const own: Any = { a, id: a.id, kind: a.kind, def: a.def, paint: a.paint, paint2: a.paint2, glow: a.glow, heavy: a.heavy, finish: a.finish, pos: p, prevPos: p, rot: q, prevRot: q, vel: V(), preVel: V(), ang: V(), fwd: { ...FWD }, right: { ...RIGHT }, up: { ...UP }, speed: 0, fwdSpeed: 0, latSpeed: 0, grounded: 4, airTime: 0, drifting: false, driftAngle: 0, boosting: false, health: 1, wrecked: false, wreckTime: 0, parts: new Uint8Array(20), mods: { ...a.v.mods, scale: 1 }, input: { ...a.v.input, brake: 0 }, hit: new Uint8Array(4), dents, done: 0, stale: true, shell: null, born: 0,
      rig: { ...a.v.rig, spin: new Float32Array(4), susp: new Float32Array(4), hinge: new Float32Array(20), dents: [], dentCount: 0, flat: 0, repaired: 0 },
      bend(b: Body): void {
        if (v.shell !== b || v.stale || b.fixed !== -2 - a.uid /* it was somebody else's in between */) { b.restore(); b.fixed = -2 - a.uid; v.shell = b; v.stale = false; v.done = 0; } const f = self.at; let burnt = 0, when = -1e9;
        for (; v.done < dents.length && T.dentF[dents[v.done]] <= f; v.done++) { const i = dents[v.done], k = T.dentK[i], o = i * 8, D = T.dent; if (k === 3) continue; if (k === 2) { b.restore(); continue; } if (self.budget <= 0) break; self.budget--; d.x = D[o]; d.y = D[o + 1]; d.z = D[o + 2]; d.dx = D[o + 3]; d.dy = D[o + 4]; d.dz = D[o + 5]; d.r = D[o + 6]; d.depth = D[o + 7]; fake.wrecked = k === 1; b.dent(d, fake); }
        let hot = 0; for (let k = 0; k < v.done; k++) { const i = dents[k]; if (T.dentK[i] === 2) burnt = hot = 0; else if (T.dentK[i] === 3) { const e = T.dent[i * 8]; burnt = Math.max(burnt, e); hot = Math.max(e, hot - (T.dentF[i] - when) / HZ * .11); when = T.dentF[i]; } } b.burnt = burnt; b.hot = Math.max(0, hot - (f - when) / HZ * .11);
      } }; for (const k of Object.keys(own)) Object.defineProperty(v, k, { value: own[k], writable: true, enumerable: true, configurable: true }); return v;
  }

  // ---------------------------------------------------------------- one moment of the tape
  /** Everything as it was at note `at`. */
  private show(): void {
    const T = this.tape, f = clamp(this.at, this.start, this.end), i0 = Math.min(this.end, Math.floor(f)), i1 = Math.min(this.end, i0 + 1), t = f - i0, a = i0 % FRAMES, b = i1 % FRAMES, L = this.cast; L.length = 0;
    for (let s = 0; s < CARS; s++) { const w = T.who[a * CARS + s], A = w === NONE ? null : T.actors[w], v = A && this.ghosts.get(A); if (!v) continue; const same = T.who[b * CARS + s] === w; this.car(v, a * CARS + s, same ? b * CARS + s : a * CARS + s, same ? t : 0, f); L.push(v); if (v.kind === 'player') this.hero = v; }
    for (let s = 0; s < LOOSE; s++) {
      const x = this.bits[s], p = a * LOOSE + s, q = b * LOOSE + s, u = T.lu[p]; if (u === 255) { x.on = false; continue; } const S = this.bitsOf[s], e = S[last(S, i0)]; if (!e?.piece) { x.on = false; continue; } const go = T.lu[q] !== 255 && S[last(S, i1)] === e ? t : 0, I = T.li, m = p * AT.LI, n = (go ? q : p) * AT.LI, O = T.origin, d = go ? b : a; x.on = true; x.uid = e.uid; if (s < RIGID) x.mesh = e.piece; else x.piece = e.piece;
      x.kind = e.kind; x.scale = e.scale; x.r = e.r; x.g = e.g; x.b = e.b; x.dx = e.dx; x.dy = e.dy; x.dz = e.dz; x.age = (f - e.f) / HZ; x.shrink = lerp(u, go ? T.lu[q] : u, go) / 254; if (s >= RIGID) { x.life = 9; x.age = 9 + x.shrink * .45; }
      x.p.x = lerp(O[a * 3] + I[m] / AT.POS, O[d * 3] + I[n] / AT.POS, go); x.p.y = lerp(O[a * 3 + 1] + I[m + 1] / AT.POS, O[d * 3 + 1] + I[n + 1] / AT.POS, go); x.p.z = lerp(O[a * 3 + 2] + I[m + 2] / AT.POS, O[d * 3 + 2] + I[n + 2] / AT.POS, go); turn(x.q, I, m + 3, n + 3, go, true);
    }
    for (let s = 0; s < PARTS; s++) {
      const p = a * PARTS + s, u = T.pu[p], S = this.drops[s], e = u === 255 ? null : S[last(S, i0)] ?? null; if (!e) { if (this.dropAt[s]) { this.dropAt[s] = null; this.g.view.part(s, null, this.dropC[s]); } continue; }
      const q = b * PARTS + s, go = T.pu[q] !== 255 && S[last(S, i1)] === e ? t : 0, I = T.pi, m = p * AT.PI, n = (go ? q : p) * AT.PI, O = T.origin, d = go ? b : a, c = this.at3; let fresh: { v: Vehicle; part: number } | undefined; if (this.dropAt[s] !== e) { const v = this.byUid.get(e.uid); if (!v || !L.includes(v)) continue; this.dropAt[s] = e; fresh = { v, part: e.part }; }
      c.p.x = lerp(O[a * 3] + I[m] / AT.POS, O[d * 3] + I[n] / AT.POS, go); c.p.y = lerp(O[a * 3 + 1] + I[m + 1] / AT.POS, O[d * 3 + 1] + I[n + 1] / AT.POS, go); c.p.z = lerp(O[a * 3 + 2] + I[m + 2] / AT.POS, O[d * 3 + 2] + I[n + 2] / AT.POS, go); turn(c.q, I, m + 3, n + 3, go, false); c.k = Math.max(.01, 1 - u / 254); this.g.view.part(s, c, this.dropC[s], fresh);
    }
    this.city(f); this.giants(f); { const W = this.ball, o = this.bowls; if (W) { T.bowled(a, o, 0); T.bowled(b, o, BALLS); W.show(o, 0, BALLS, t); } (this.g.weapons as Any)?.film?.(L); }
  }
  private at3 = { p: V(), q: { x: 0, y: 0, z: 0, w: 1 } as Q4, k: 1 };
  private car(v: Ghost, a: number, b: number, t: number, f: number): void {
    const T = this.tape, F = T.cf, I = T.ci, B = T.cb, X = T.cu, r = v.rig, step = 1 / HZ; let o = a * AT.CF, p = b * AT.CF; if (t && Math.abs(F[p] - F[o]) + Math.abs(F[p + 2] - F[o + 2]) > 9) t = 0; /* put down somewhere else */ v.pos.x = lerp(F[o], F[p], t); v.pos.y = lerp(F[o + 1], F[p + 1], t); v.pos.z = lerp(F[o + 2], F[p + 2], t); v.wreckTime = lerp(F[o + 3], Math.max(F[p + 3], F[o + 3]), t);
    o = a * AT.CI; p = b * AT.CI; turn(v.rot, I, o, p, t, false); rotate(v.fwd, v.rot, FWD); rotate(v.right, v.rot, RIGHT); rotate(v.up, v.rot, UP); v.vel.x = lerp(I[o + 4], I[p + 4], t) / 64; v.vel.y = lerp(I[o + 5], I[p + 5], t) / 64; v.vel.z = lerp(I[o + 6], I[p + 6], t) / 64; v.speed = Math.hypot(v.vel.x, v.vel.y, v.vel.z); v.fwdSpeed = v.vel.x * v.fwd.x + v.vel.y * v.fwd.y + v.vel.z * v.fwd.z; Object.assign(v.preVel, v.vel);
    const roll = v.wrecked ? 0 : v.fwdSpeed / Math.max(.2, v.def.wheelRadius) * step; for (let k = 0; k < 4; k++) { const s = I[o + 7 + k] / 5000; let d = I[p + 7 + k] / 5000 - s; d += Math.round((roll - d) / TAU) * TAU; r.spin[k] = s + d * t; } r.steer = lerp(I[o + 11], I[p + 11], t) / 10000; v.driftAngle = I[o + 12] / 5000; v.latSpeed = I[o + 13] / 100;
    o = a * AT.CB; p = b * AT.CB; for (let k = 0; k < 4; k++) r.susp[k] = lerp(B[o + k], B[p + k], t) / 250; for (let k = 0; k < 20; k++) r.hinge[k] = lerp(B[o + 4 + k], B[p + 4 + k], t) / 40;
    o = a * AT.CU; for (let k = 0; k < 20; k++) v.parts[k] = X[o + (k >> 2)] >> (k & 3) * 2 & 3; const g = X[o + 5]; v.wrecked = !!(g & 1); v.boosting = !!(g & 2); v.drifting = !!(g & 4); r.brakeLight = !!(g & 8); r.reverse = !!(g & 16); v.input.brake = g & 32 ? 1 : 0; v.grounded = X[o + 6] & 7; r.indicator = ((X[o + 6] >> 3 & 3) - 1) as -1 | 0 | 1 | 2; v.health = X[o + 7] / 255; r.flat = X[o + 8] / 255; v.mods.scale = X[o + 9] / 50;
    let n = 0; for (const i of v.dents) if (T.dentF[i] <= f) n++; r.dentCount = n;
  }
  /** Street furniture and shop windows as they were: standing until its time. Infinity = as they really are. */
  private city(f: number): void {
    const P = this.g.props as Any, X = this.g.gfx as Any, G = this.gone, seem = (i: number, stands: boolean): void => { P.seem(i, stands); if (stands) X.lampsOn(i); else X.lampsOff(i); }; /* only what changes, each with its own lamps: the bar may be dragged across it a hundred times */
    if (f === Infinity) { const broken = new Set(P.gone as number[]); for (const q of G) seem(q.i, !broken.has(q.i)); /* as the props say themselves, in case somebody has put the city in order meanwhile */ this.goneN = -1; const out = broken, C = new Set(P.came as number[] ?? []); for (const q of this.came ?? []) P.seem(q.i, C.has(q.i) && !out.has(q.i)); }
    else { const n = last(G, f) + 1, was = this.goneN; if (n !== was) { for (let k = was < 0 ? 0 : Math.min(n, was); k < (was < 0 ? G.length : Math.max(n, was)); k++) seem(G[k].i, k >= n); this.goneN = n; } for (const q of this.came ?? []) { const is = q.f <= f && !G.some((o) => o.i === q.i && o.f <= f); if (is !== (P.state[q.i] === 0)) P.seem(q.i, is); } }
    const W = P.glass; if (!W?.mesh) return; const F = this.tape.glassF; let w = this.tape.glassWas; if (f === Infinity) w = W.shown; else for (const q of F) if (q <= f) w++; if (w !== this.glassN) { this.glassN = w; W.mesh.geometry.instanceCount = w; W.mesh.visible = w > 0; }
  }
  /** Set pieces: every node where it was. */
  private giants(f: number): void {
    const N = this.tape.nodes, M = this.tape.move; for (let k = 0; k < N.length; k++) { const L = this.log[k]; if (!L?.length) continue; const i = last(L, f); if (i < 0) { const n = N[k], o = n.o as THREE.InstancedMesh, e = n.at < 0 ? o.matrix.elements : (o.instanceMatrix.array as Float32Array), w = n.at < 0 ? 0 : n.at * 16; for (let c = 0, q = 0; c < 4; c++) for (let r = 0; r < 3; r++, q++) e[w + c * 4 + r] = n.was[q]; if (n.at < 0) { o.visible = n.seen; o.matrixWorldNeedsUpdate = true; } else o.instanceMatrix.needsUpdate = true; continue; } const a = L[i], b = L[i + 1], t = b && b.f - a.f <= 3 ? clamp((f - a.f) / (b.f - a.f), 0, 1) : 0, o = N[k].o as THREE.InstancedMesh, e = N[k].at < 0 ? o.matrix.elements : (o.instanceMatrix.array as Float32Array), w = N[k].at < 0 ? 0 : N[k].at * 16; for (let c = 0, q = 0; c < 4; c++) for (let r = 0; r < 3; r++, q++) e[w + c * 4 + r] = t ? lerp(M[a.m * 12 + q], M[b.m * 12 + q], t) : M[a.m * 12 + q]; if (N[k].at < 0) { o.visible = !!this.tape.moveOn[a.m]; o.matrixWorldNeedsUpdate = true; } else o.instanceMatrix.needsUpdate = true; }
    if (this.riders.length) this.ride();
  }
  /** The gondolas of a ferris wheel are too many for the tape: they ride on the rim, which is on it, and hang upright. a = as they really are now, back = from the rim as it is now. */
  private riders: { o: THREE.InstancedMesh; rim: number; a: Float32Array; /** The simple gondolas are always up to date, the fine ones only while somebody is near. */ src: Float32Array; back: THREE.Matrix4 }[] = [];
  private mount(): void { const N = this.tape.nodes; this.riders = []; N.forEach((n) => { const o = n.o as THREE.InstancedMesh; if (!o.isInstancedMesh || n.at >= 0 || o.instanceMatrix.count <= 8 || !n.stage.p.info.id.startsWith('wheel')) return; const rim = N.findIndex((q) => q.stage === n.stage && q.at === 0); const lead = N.find((q) => q.stage === n.stage && q.at < 0 && q.o.name.endsWith('_lo') && (q.o as THREE.InstancedMesh).instanceMatrix?.count === o.instanceMatrix.count)?.o as THREE.InstancedMesh | undefined; if (rim >= 0) this.riders.push({ o, rim, a: (o.instanceMatrix.array as Float32Array).slice(), src: ((lead ?? o).instanceMatrix.array as Float32Array).slice(), back: new THREE.Matrix4().fromArray((N[rim].o as THREE.InstancedMesh).instanceMatrix.array as Float32Array).invert() }); }); this.back.push(() => { for (const r of this.riders) { (r.o.instanceMatrix.array as Float32Array).set(r.a); r.o.instanceMatrix.needsUpdate = true; } this.riders = []; }); }
  private ride(): void {
    for (const { o, rim, src: a, back } of this.riders) {
      const E = (this.tape.nodes[rim].o as THREE.InstancedMesh).instanceMatrix.array as Float32Array, e = o.instanceMatrix.array as Float32Array, m = this.m4.fromArray(E).multiply(back), l = Math.hypot(E[0], E[2]), up = l > .75, x = E[0] / l, z = E[2] / l; for (let i = 0; i < a.length; i += 16) { if (!a[i + 5] && !a[i] && !a[i + 10]) { for (let k = 0; k < 15; k++) e[i + k] = 0; continue; } /* lost on the way */ this.v4.set(a[i + 12], a[i + 13], a[i + 14]).applyMatrix4(m).toArray(e, i + 12); if (up) { e[i] = x; e[i + 1] = 0; e[i + 2] = z; e[i + 4] = 0; e[i + 5] = 1; e[i + 6] = 0; e[i + 8] = -z; e[i + 9] = 0; e[i + 10] = x; } else for (let k = 0; k < 11; k++) e[i + k] = a[i + k]; } o.instanceMatrix.needsUpdate = true;
    }
  }
  private m4 = new THREE.Matrix4(); private v4 = new THREE.Vector3();
  private nodes(): void { this.mount(); const kept = this.tape.nodes.map(({ o, at }) => { const m = o.matrix.clone(), on = o.visible, auto = o.matrixAutoUpdate, I = at === 0 ? ((o as THREE.InstancedMesh).instanceMatrix.array as Float32Array).slice() : null; return () => { o.matrix.copy(m); o.visible = on; o.matrixAutoUpdate = auto; o.matrixWorldNeedsUpdate = true; if (I) { ((o as THREE.InstancedMesh).instanceMatrix.array as Float32Array).set(I); (o as THREE.InstancedMesh).instanceMatrix.needsUpdate = true; } }; }); const cull = this.tape.nodes.map(({ o }) => o.frustumCulled); for (const { o } of this.tape.nodes) { o.matrixAutoUpdate = false; if ((o as THREE.InstancedMesh).isInstancedMesh) o.frustumCulled = false; /* its bounds lie where it ended: a ferris wheel that has rolled away was missing from its own fall */ } this.back.push(() => { kept.forEach((f) => f()); this.tape.nodes.forEach(({ o }, i) => { o.frustumCulled = cull[i]; }); }); }

  // ---------------------------------------------------------------- effects by their events
  private stranger(n: Note): Vehicle { return { ...(this.hero as object), id: 999, kind: 'traffic', def: this.hero!.def, vel: n.v, pos: n.p, fwd: FWD, paint: 0x8a8f96, paint2: 0x8a8f96, heavy: false, speed: 0 } as unknown as Vehicle; }
  /** Everything between the last moment and this one happens (again). */
  private hear(to: number, sound: boolean): void {
    const N = this.notes, E = (this.g.fx as Any).echo as { emit<K extends keyof EventMap>(k: K, e: EventMap[K]): void }, A = this.g.audio, rate = this.speed < 1 || this.slowed < .6 ? .62 : 1;
    for (; this.heard < N.length && N[this.heard].f <= to; this.heard++) {
      const n = N[this.heard], a = this.byUid.get(n.a) ?? this.stranger(n), b = n.b ? this.byUid.get(n.b) ?? null : null, say = (s: string, vol: number, r = 1): void => { if (sound && vol > .08) A.play(s, { pos: n.p, vol, rate: rate * r }); };
      switch (n.kind) {
        case 'impact': E.emit('impact', { a, b, point: n.p, normal: n.n, speed: n.x, force: n.y, instigator: n.by }); if (n.x > 5) say(n.x > 24 ? 'crash_big' : n.x > 12 ? 'crash_med' : 'crash_small', clamp(n.x / 30, .15, 1)); break;
        case 'scrape': E.emit('scrape', { v: a, point: n.p, speed: n.x }); break;
        case 'smash': E.emit('smash', { type: n.s, value: n.x, force: n.y, pos: n.p, vel: n.v, material: n.m as EventMap['smash']['material'], big: n.big, instigator: n.by }); if (n.big) say(n.m === 'glass' ? 'glass_big' : n.m === 'wood' || n.m === 'plant' ? 'wood' : 'pole', .5); break;
        case 'wreck': E.emit('wreck', { victim: a, by: n.by, cause: n.s as EventMap['wreck']['cause'], force: n.y, pos: n.p }); say('crash_big', .8, .94); break;
        case 'glass': E.emit('glass', { pos: n.p, vel: n.v, amount: n.x }); say('glass', .3); break;
        case 'explosion': E.emit('explosion', { pos: n.p, radius: n.x, power: n.y, instigator: n.by, size: (n.s || undefined) as EventMap['explosion']['size'], look: (n.m || undefined) as EventMap['explosion']['look'], kind: (n.w || undefined) as EventMap['explosion']['kind'], chain: n.k || undefined }); if (n.m !== 'none' || n.w === 'rocket') /* left out of the picture right before the lens of the drive, never out of the sound */ say(n.m === 'firework' || n.m === 'none' ? 'firework' : n.m === 'arc' ? 'arc' : n.s === 'S' ? 'pop' : n.x > 13 ? 'explosion_big' : 'explosion', clamp(.5 + n.x / 26, .6, 1.1), n.k > 1 ? 2 ** ((Math.min(n.k, 13) - 1) / 24) : 1); break; /* the sounds of audio/wiring.ts, without its fine tuning */
        case 'houseDown': E.emit('houseDown', { id: n.k, kind: n.w, name: n.m, size: n.s as EventMap['houseDown']['size'], pos: n.p, power: n.x, by: n.by }); say('groan', 1, n.s === 'S' ? 1.2 : n.s === 'M' ? 1 : .85); break; case 'rumble': say('collapse', clamp(.5 + .35 * n.x, .6, 1), n.s === 'S' ? 1.25 : 1); say('slump', .9, n.s === 'S' ? 1.25 : 1); break;
        case 'partGone': E.emit('partGone', { v: a, part: n.k, pos: n.p, vel: n.v }); break;
        case 'land': E.emit('land', { v: a, airTime: n.y, height: 0, impact: n.x, spin: 0, clean: true }); break; case 'boostStart': E.emit('boostStart', { v: a }); break;
        case 'setPieceLanded': E.emit('setPieceLanded', { id: n.s, pos: n.p, power: n.x, by: n.by }); say('collapse', 1); break; case 'setPieceFired': E.emit('setPieceFired', { id: n.s, name: n.m, by: n.by, pos: n.p, routeBreaker: false }); say('crane_groan', .9); break;
        case 'burst': (this.g.fx as Any).burst(n.s, n.p, n.o); break;
      } }
  }
  private slowed = 1; /** Just jumped: all dents at once. */ private rush = false;

  // ---------------------------------------------------------------- the time bar
  /** To another moment: 0..1 of the bar. hold = the finger is still on it, so smoke and fire are only sketched. */
  scrub(share: number, hold: boolean): void { this.held = hold; this.jump(this.start + share * (this.end - this.start), hold); }
  play(on = !this.playing): void { if (on && this.at >= this.end - .5) this.jump(this.start, false); this.playing = on; this.over = 0; }
  jump(f: number, sketch: boolean): void {
    if (this.kind !== 'replay') return; f = clamp(f, this.start, this.end); const was = this.at; for (const v of this.ghosts.values()) if (f < was - .01) { const d = v.dents; if (v.done && d.length && this.tape.dentF[d[v.done - 1]] > f) v.stale = true; if (v.shell && (v.shell as Any).gone + (v.shell.metal as Any).gone.length) v.stale = true; }
    this.over = 0; this.at = f; (this.g.gfx as Any).pipe.cut = true; this.tight = -1; const lead = sketch ? 14 : HZ * 7, from = Math.max(this.start, f - lead); this.heard = 0; while (this.heard < this.notes.length && this.notes[this.heard].f < from) this.heard++;
    // what burns and hangs in the air now was set off before: run up to it, in big steps first
    this.swap(() => { this.wipe(true); this.budget = 1e9; const B = (this.g.fx as Any).bursts; if (B) B.quiet = true; for (let t = from; t < f; ) { const d = Math.min(f - t, sketch ? 3.5 : f - t > HZ * 2 ? 8 : 2.5); t += d; this.at = t; this.show(); this.hear(t, false); this.g.fx.update!(d / HZ, d / HZ, 1); (this.g.gfx as Any).update(d / HZ, d / HZ); } if (B) B.quiet = false; this.at = f; this.g.gfx.post.flash = this.g.gfx.post.hit = 0; }); this.rush = !sketch;
  }

  // ---------------------------------------------------------------- every picture
  /** For as long as f runs the game believes in the cast of the replay. */
  private swap(f: () => void): void {
    const g = this.g as Any, k = [g.vehicles, g.camera, g.paused, g.time.now, g.time.scale], T = this.tape, i = clamp(Math.floor(this.at), this.start, this.end) % FRAMES; g.vehicles = this.stand; g.camera = this.rig; g.paused = true; if (this.kind === 'replay') g.time.now = T.time[i]; try { f(); } finally { [g.vehicles, g.camera, g.paused, g.time.now, g.time.scale] = k; }
  }
  frame(realDt: number, draw = true): void {
    const g = this.g, G = g.gfx as Any; realDt = Math.min(realDt, .1); g.time.real += realDt; g.time.frame++; let dt = 0; if (this.kind === 'replay') { const S = this.story!; this.slowed = this.auto && this.speed === 1 ? pace(S, this.at) : 1; if (this.playing && !this.held) { dt = realDt * this.speed * this.slowed; if (this.at + dt * HZ >= this.end) { dt = Math.max(0, (this.end - this.at) / HZ); this.over += realDt; } else this.over = 0; this.at = Math.min(this.end, this.at + dt * HZ); } }
    this.budget = this.rush ? 500 : PRESS; this.rush = false; this.swap(() => {
      G.begin(); const P = g.gfx.post; P.fade = damp(P.fade, 0, 9, realDt); P.wreck = P.boost = 0; G.enter(); if (this.kind === 'replay') { this.show(); this.hear(this.at, true); } this.film(realDt); g.world.update?.(0, realDt, 1); g.sky.update?.(0, realDt, 1); g.view.update(dt, realDt, 1); g.fx.update!(dt, realDt, 1); P.hit = 0; P.flash *= .5; /* the picture is there to be looked at */ g.audio.update?.(0, realDt, 1); G.update(dt, realDt);
      G.pipe.final.uniforms.uExp.value = this.base * this.light; const o = g.gfx.camera.position, h = this.hero, near = h && Math.hypot(h.pos.x - this.look.x, h.pos.y - this.look.y, h.pos.z - this.look.z) < 3, x = near ? h.pos.x - o.x : 0, y = near ? h.pos.y - o.y : 0, z = near ? h.pos.z - o.z : 0, l = Math.hypot(x, y, z) || 1; this.lens.focus = near ? Math.max(1, l - .7 * (Math.abs(x * h.fwd.x + y * h.fwd.y + z * h.fwd.z) * h.def.half.z + Math.abs(x * h.right.x + y * h.right.y + z * h.right.z) * h.def.half.x) / l) /* like a photographer: on the side of the car that is seen, not on its middle */ : this.look.distanceTo(o); g.time.scale = realDt ? dt / realDt : 0; if (draw) G.render(realDt);
    });
    g.ui.update?.(0, realDt, 1);
  }

  /** Blur before and behind the subject, 0..1. The lowest quality has no picture of the distances: it gets one while this is used. */
  soften(k: number): void { this.lens.blur = k; const G = this.g.gfx as Any; if (k > .01 && !G.keepDepth && !G.pipe.scene?.depthTexture) { G.keepDepth = true; G.resize(); } }

  // ---------------------------------------------------------------- the camera
  /** Turns round the point. In AUTO the free camera takes over from where the picture is. */
  orbit(dx: number, dy: number): void { this.take(); const c = this.c; c.yaw -= dx; c.pitch = clamp(c.pitch + dy, -.35, 1.5); }
  /** k > 1 = nearer. */ nearer(k: number): void { this.take(); this.c.to = clamp(this.c.to / k, 1.6, this.indoors ? 14 : 90); }
  /** Moves the point along the picture, in parts of its height. */
  slide(dx: number, dy: number): void { this.take(); const c = this.c, k = c.dist * 2 * Math.tan(this.fov * Math.PI / 360), s = Math.sin(c.yaw), q = Math.cos(c.yaw), e = Math.sin(c.pitch); c.p.x += (-q * dx - s * e * dy) * k; c.p.z += (s * dx - q * e * dy) * k; c.p.y += Math.cos(c.pitch) * dy * k; const gy = this.ground(c.p); c.p.y = clamp(c.p.y, gy + .15, gy + 60); if (this.indoors) { const h = this.g.vehicles.player.pos; c.p.x = clamp(c.p.x, h.x - 5, h.x + 5); c.p.z = clamp(c.p.z, h.z - 5, h.z + 5); c.p.y = Math.min(c.p.y, h.y + 3.5); } }
  direct(auto: boolean): void { if (auto && this.kind === 'replay') { this.auto = true; this.shot = null; } else this.take(); }
  /** The photographer begins: the car stands whole in the part of the picture above the tools, not behind them. */
  compose(): void { const mine = !this.auto && this.kind === 'replay'; this.take(); if (mine /* framed by hand already */ || this.indoors) return; /* the hall has room */ const c = this.c, h = this.hero; if (h && Math.hypot(h.pos.x - c.p.x, h.pos.y - c.p.y, h.pos.z - c.p.z) < 2) c.to = Math.max(c.to, Math.min(16, h.def.half.z * 3.4)); this.fov = 42; const d = c.dist; c.dist = c.to; this.slide(0, -.11); c.dist = d; }
  private take(): void { if (!this.auto) return; this.auto = false; const P = this.hero?.pos ?? this.g.vehicles.player.pos, q = this.shot, near = q && q.kind !== 'run' && q.kind !== 'follow' && q.kind !== 'hit' /* those are about the car */ ? this.pose.at : { x: P.x, y: P.y + .7, z: P.z }; this.aim(near, this.g.gfx.camera.position); }
  private aim(at: V3, from: V3): void { const c = this.c, x = from.x - at.x, y = from.y - at.y, z = from.z - at.z, d = Math.hypot(x, y, z) || 1; Object.assign(c.p, { x: at.x, y: at.y, z: at.z }); c.yaw = c.py = Math.atan2(x, z); c.pitch = c.pp = clamp(Math.asin(y / d), -.35, 1.5); c.dist = c.to = clamp(d, 2.2, 60); }
  /** The road or floor at a place, also on a bridge: the first thing below a point a little above it. */
  private ground(p: V3): number { const w = this.g.world.groundY(p.x, p.z); if (this.indoors) return this.g.world.groundY(this.g.vehicles.player.pos.x, this.g.vehicles.player.pos.z); return w > p.y + 3 ? p.y - 1.5 : w; }
  /** Never through the ground, never behind a wall: the camera comes nearer until it sees the point. */
  private safe(at: V3, p: THREE.Vector3, far = false): void {
    const w = this.g.world, dx = p.x - at.x, dy = p.y - at.y, dz = p.z - at.z, L = Math.hypot(dx, dy, dz) || 1; if (this.indoors) { const h = this.g.vehicles.player, x = p.x - h.pos.x, z = p.z - h.pos.z, a = x * h.right.x + z * h.right.z, b = x * h.fwd.x + z * h.fwd.z, A = clamp(a, -17.5, 17.5), B = clamp(b, -15.5, 15.5); p.x += h.right.x * (A - a) + h.fwd.x * (B - b); p.z += h.right.z * (A - a) + h.fwd.z * (B - b); p.y = clamp(p.y, h.pos.y + .22, h.pos.y + 5.2); return; }
    const k = far ? 1 /* a place chosen from afar, and the thing itself lies in the way now */ : this.reach(at, p), o = this.o, d = this.d; if (k < 1) { p.set(at.x + dx * k, at.y + dy * k, at.z + dz * k); const l = L * k; if (l < 3.2) { /* a wall right beside the car: over its roof instead of through its door */ o.x = p.x; o.y = p.y; o.z = p.z; d.x = d.z = 0; d.y = 1; const up = Math.sqrt(3.2 * 3.2 - l * l), r = this.g.physics.ray(o, d, up + .4, Layer.WORLD); p.y += r ? Math.max(0, r.dist - .4) : up; } }
    const gy = w.groundY(p.x, p.z); if (p.y < gy + .3 && at.y > gy - 1.4) p.y = gy + .3;
  }
  /** Where the camera of a shot really stands at a note, after everything that film() does to it: the place goes to v3. After the end of the tape the walk round the pile-up goes on. */
  private lensAt(q: Shot, f: number): Pose {
    const S = this.story!, e = Math.max(0, f - S.end); f = Math.min(f, S.end); let o = frameOf(S, q, f, e / HZ, this.pose); if (q.kind === 'run' || q.kind === 'follow') for (let k = 0; k <= 24 && f - k >= q.from; k += 6) { if (k) o = frameOf(S, q, f - k, 0, this.pose); if (this.cramped(q, f - k, o)) { o = this.behind(f); break; } if (k === 24 || f - k - 6 < q.from) o = frameOf(S, q, f, e / HZ, this.pose); }
    this.v3.set(o.p.x, o.p.y, o.p.z); this.safe(o.at, this.v3, q.kind === 'giant'); return o;
  }
  /** No room beside the car, or a ramp: the girders beside it are only painted, no ray meets them. */
  private cramped(q: Shot, f: number, o: Pose): boolean { return this.reach(o.at, o.p) < .7 || (q.kind === 'run' && Math.abs(slope(this.story!, f)) > .1); }
  private behind(f: number): Pose { const S = this.story!, up = slope(S, f), c = S.car(f, this.o2), w = S.way(f), o = this.pose; o.p.x = c.x - Math.sin(w) * 6.6; o.p.y = c.y + 2 + Math.max(0, -up) * 6.6; o.p.z = c.z - Math.cos(w) * 6.6; o.at.x = c.x + Math.sin(w) * 2; o.at.y = c.y + .9; o.at.z = c.z + Math.cos(w) * 2; o.fov = 50; return o; }
  /** Share of a picture that something near stands in front of. For the cut of the film as well. */
  private hid(q: Shot, f: number): number { const o = this.lensAt(q, f), a = this.g.gfx.camera.aspect; return this.sight.cover(this.v3, o.at, o.fov * (a < 1.5 ? 1.12 : 1), a, Math.min(f, this.end), q.kind === 'giant' ? (q.on ?? this.story!.giant)?.id : ''); }
  /** Would this place be in the picture of a shot, big enough and with no house in front of it? For the cut of the film. */
  private sees(q: Shot, f: number, p: V3, huge = false): boolean {
    const o = this.lensAt(q, f), v = this.v3, d = this.d, a = this.g.gfx.camera.aspect; let x = o.at.x - v.x, y = o.at.y - v.y, z = o.at.z - v.z; const l = Math.hypot(x, y, z) || 1, h = Math.hypot(x, z) || 1; x /= l; y /= l; z /= l; const ex = p.x - v.x, ey = p.y + .6 - v.y, ez = p.z - v.z, far = ex * x + ey * y + ez * z; if (far < 3 || far > (huge ? 130 : 62)) return false;
    const t = Math.tan(o.fov * (a < 1.5 ? 1.12 : 1) * Math.PI / 360) * far, hx = -z * l / h, hz = x * l / h, right = ex * hx + ez * hz, up = -ex * hz * y + ey * (hz * x - hx * z) + ez * hx * y; if (Math.abs(right) > t * a * .94 || up > t * .94 || up < -t * .7 /* under the time bar */) return false; const L = Math.hypot(ex, ey, ez); d.x = ex / L; d.y = (ey + .6) / L; d.z = ez / L; const to = L - 2.5; return to <= 0 || this.sight.ray(v, d, to, Math.min(f, this.end), p, q.kind === 'giant' ? (q.on ?? this.story!.giant)?.id : '', false) < 0;
  }
  private v3 = new THREE.Vector3();
  /** Which share of the way from a point to the lens is open, .06 .. 1: three rays, as wide as a small picture. */
  private reach(at: V3, p: V3): number {
    const dx = p.x - at.x, dy = p.y - at.y, dz = p.z - at.z, L = Math.hypot(dx, dy, dz) || 1;
    let k = 1; const o = this.o, d = this.d; for (const s of [0, -.35, .35]) { const h = Math.hypot(dx, dz) || 1; o.x = at.x - dz / h * s; o.y = at.y + .35; o.z = at.z + dx / h * s; d.x = dx / L; d.y = dy / L; d.z = dz / L; const r = this.g.physics.ray(o, d, L + .5, this.auto && !this.sight.fallen ? Layer.WORLD | Layer.SETPIECE : Layer.WORLD); /* the colliders of what has fallen lie where it is now, not where it is in the picture */ if (r) k = Math.min(k, clamp((r.dist - .45) / L, .06, 1)); } return k;
  }
  private o2 = V(); private o = V(); private d = V(); /** The run-up leads along a wall: until this note the camera stays behind the car. */ private tight = -1;
  private film(dt: number): void {
    const g = this.g, cam = g.gfx.camera, G = g.gfx as Any, p = this.from; let fov = 45; if (this.auto && this.story) {
      const q = shotAt(this.shots, this.at)!; if (q !== this.shot) { this.shot = q; G.pipe.cut = true; } let o = frameOf(this.story, q, this.at, this.over, this.pose);
      if (q.kind === 'run' || q.kind === 'follow') { const was = this.at < this.tight && this.at > this.tight - HZ * 1.5; if (this.cramped(q, this.at, o)) { if (!was) G.pipe.cut = true; this.tight = this.at + HZ; } else if (!was && this.tight > 0) { this.tight = -1; G.pipe.cut = true; } if (this.tight > 0) o = this.behind(this.at); }
      p.set(o.p.x, o.p.y, o.p.z); this.look.set(o.at.x, o.at.y, o.at.z); this.safe(this.look, p, q.kind === 'giant'); fov = o.fov;
    } else { const c = this.c, k = dt ? 1 - Math.exp(-16 * dt) : 1; c.py += (c.yaw - c.py) * k; c.pp += (c.pitch - c.pp) * k; c.dist += (c.to - c.dist) * k; const e = Math.cos(c.pp); p.set(c.p.x + Math.sin(c.py) * e * c.dist, c.p.y + Math.sin(c.pp) * c.dist, c.p.z + Math.cos(c.py) * e * c.dist); this.look.set(c.p.x, c.p.y, c.p.z); this.safe(this.look, p); fov = 42; }
    fov = (this.zoom || fov) * (cam.aspect < 1.5 ? 1.12 : 1); this.fov = this.auto && !this.zoom ? fov : dt ? damp(this.fov, fov, 14, dt) : fov; cam.position.copy(p); cam.up.set(0, 1, 0); cam.lookAt(this.look); if (this.tilt) cam.rotateZ(this.tilt); if (Math.abs(cam.fov - this.fov) > .01) { cam.fov = this.fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(true);
    U.uSee.value.set(this.look.x, this.look.y, this.look.z, 0); U.uLid.value.w = 0; U.uLens.value.y = 0; G.mirrorY = damp(G.mirrorY, this.indoors ? this.ground(this.c.p) : (() => { const v = this.hero; return v && v.grounded > 1 && Math.hypot(v.pos.x - this.look.x, v.pos.z - this.look.z) < 40 ? v.pos.y : g.world.groundY(this.look.x, this.look.z); })(), 8, dt || 1);
  }
  /** The picture without the interface: sharp, at full size, cut to a shape (width / height, 0 = as it is), with the name of the game in the corner. */
  shoot(shape = 0, mark: ((c: CanvasRenderingContext2D, w: number, h: number) => void) | null = null): HTMLCanvasElement | null {
    const G = this.g.gfx as Any, was = G.scale as number; if (was < 1) { G.scale = 1; G.resize(); this.frame(0); } this.frame(0); const el = G.renderer.domElement as HTMLCanvasElement, W = el.width, H = el.height, w = shape && shape < W / H ? Math.round(H * shape) : W, h = shape && shape > W / H ? Math.round(W / shape) : H, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); if (!x) return null;
    x.drawImage(el, (W - w) / 2, (H - h) / 2, w, h, 0, 0, w, h); mark?.(x, w, h); if (was < 1) { G.scale = was; G.resize(); this.frame(0); } return c;
  }
}
/** A turn between two notes. short = only x y z are written down, w is positive. */
function turn(o: Q4, I: Int16Array, a: number, b: number, t: number, short: boolean): void {
  const ax = I[a] / 32767, ay = I[a + 1] / 32767, az = I[a + 2] / 32767, aw = short ? Math.sqrt(Math.max(0, 1 - ax * ax - ay * ay - az * az)) : I[a + 3] / 32767, bx = I[b] / 32767, by = I[b + 1] / 32767, bz = I[b + 2] / 32767, bw = short ? Math.sqrt(Math.max(0, 1 - bx * bx - by * by - bz * bz)) : I[b + 3] / 32767, s = ax * bx + ay * by + az * bz + aw * bw < 0 ? -t : t, k = 1 - t, x = ax * k + bx * s, y = ay * k + by * s, z = az * k + bz * s, w = aw * k + bw * s, l = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1); o.x = x * l; o.y = y * l; o.z = z * l; o.w = w * l;
}
