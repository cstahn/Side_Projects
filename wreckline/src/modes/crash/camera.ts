/**
 * THE DIRECTOR: every picture of Crash Mode that is not plain driving. Guide shots from site data, the show after the first hit, and the
 * slow turn over the mess while the bill adds up.
 *
 * THE SHOW is one flight, hardly ever a cut: close behind the car at the first hit, then back and up to CLOSE. While the player steers it
 * goes no farther: from there the wreck is as large as a car should be (about a tenth of the picture), and what lies ahead of it is seen past
 * it, not by stepping back. It goes wide for a BOOM (recoil), from the last blast on (finale) and for the last look (wide). In the picture are
 * the player's wreck (always), the target of the plan (aim), the next car that arrives (interest), the nearest cars, what broke in the last
 * seconds (note) and set pieces until they lie still (piece, landed). frame.ts works out the distance; `sweep` tries places all round, a few
 * per frame, and the picture swings to the one that sees most of it. Rules: never behind a wall, never closer to the wreck than CLOSEST, never a
 * fast turn while the player steers, a cut only when the wreck cannot be seen any more.
 *
 * ROOFS: a deck with a collider keeps the camera below it when the wreck is below it (roof, lid). A thin one, as over the pumps of a petrol
 * station, only the veil knows (eaves): the lens comes down to it in time (sink), and while it is still higher the roof dissolves (glass, through).
 * Whatever comes nearer to the lens than LENS dissolves as well.
 *
 * A SET PIECE lets go: the picture turns at once to a place from which it falls behind the wreck, and looks up at it from low down (duo). Is
 * there none, it stays with the wreck and cuts to the place where the thing comes down LEAD seconds before it does, and back LINGER seconds after: two seconds, with the money in
 * the picture. It never does so while somebody steers (loose; a thumb that comes back brings the wreck back), or while something waits for the player: a loaded BOOM, or the target of an open step within REACH (waits). A piece of the plan is shown from its
 * place in stands.ts; for anything else a place that does not see the spot is no place (missing), and with no good one there is no cut (CLEAR); the big wheel wants its broad side. A BOOM ends such a cut. The stick works
 * all the time and keeps its meaning for as long as it is held where it was (hand, read).
 *
 * A HELD STICK holds the picture too: for as long as the thumb stays where it is, nothing turns the picture by more than TURN from where it was
 * when the thumb went down (tied, tries). Only when the wreck cannot be seen from any such place it cuts farther round, and then the push goes on
 * the way it went.
 *
 * THE LAST FALL: what comes down after the last blast gets a picture of its own until the bill, also behind it, from a place that was looked for
 * beforehand (stands.ts): there all of it is seen, from letting go to lying still, with nothing in front of it.
 */
import type { PerspectiveCamera } from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { ColliderRef, Game } from '../../core/contracts';
import { Layer } from '../../core/contracts';
import type { V3, Vehicle } from '../../core/types';
import { clamp, damp, headingOf, lerp, rotate, smooth, wrapPi } from '../../core/math';
import type { At, CrashSite } from '../../world/districts/data';
import { U } from '../../render/midnight';
import { FALLS } from '../../world/setpieces';
import { Dots, fit, FREE, inside, place, seat, thick, type Rig } from './frame';
import { standFor, type Stand } from './stands';
import { Veil } from './veil';

type Shot = CrashSite['shots'][number];
const ease = (t: number) => t * t * (3 - 2 * t), noise = (t: number, s: number) => Math.sin(t + s) * 0.5 + Math.sin(t * 2.3 + s * 1.7) * 0.3 + Math.sin(t * 4.1 + s * 2.9) * 0.2;
const v3 = (): V3 => ({ x: 0, y: 0, z: 0 }), rig = (): Rig => ({ r: 0, u: 0, d: NEAR });
const SOLID = Layer.WORLD | Layer.SETPIECE;
/** Metres. Things farther from the wreck than TOGETHER do not share a picture with it. NEAR is the first picture, CLOSE the longest distance while the player steers, BLAST the step back for a BOOM (PUFF for a tanker), FAR and WIDE the longest distances after the last blast and of the last look. */
const TOGETHER = 70, NEAR = 7.5, CLOSE = 17, PUFF = 24, BLAST = 34, FAR = 50, WIDE = 54, /** ... for a set piece while it falls: how far it may be from the wreck, and the camera from it in a picture of its own. */ APART = 130, FALL = 56;
/** Metres. A thin roof dissolves that far round the wreck when one looks at it from above; what comes nearer to the lens than LENS dissolves too; and nearer to the wreck than CLOSEST the camera does not step: there the wreck is a third of the picture. */
const ROUND = 15, LENS = 8, CLOSEST = 9, /** ... and what the picture dissolves reaches a little farther than what the camera counts as gone: a sign or a pole at the lens is gone altogether, not half (june 12). */ FADE = 11, /** ... and with SLOW held it comes nearer by this share. */ SNUG = 0.34;
/** Metres from the pile-up at which the last fall still counts as part of it. */ const HOME = 42; /** The lens stays so far above any water. */ const DRY = 1.1;
/** Seconds of real time a picture of its own begins before a set piece lands and ends after it. */
const LEAD = 1.1, LINGER = 0.9, /** ... and so long the picture stays with the wreck at least before the next one. */ REST = 1.8, /** ... and so long the thumb is off the stick before it leaves at all. */ HANDS = 0.7;

/** The big wheel, seconds of game time: the axle breaks at 0.4, it drops until 1.1 and then rolls, slowly at first. DROPS = from here on it moves fast enough for a picture, ROLLS = it has rolled through the picture and is paid. After the last blast nobody steers: then the picture is there from the moment the axle breaks (LOOSE). */ const DROPS = 1.5, ROLLS = 2.5, LOOSE = 0.3, /** ... and in the last picture of all. */ ROLLED = 2.7;
/** With the stick held the picture turns this far at most, radians, from where it was when the thumb went down, and in one go. */ const TURN = 0.98;
/** An open step this near to the wreck, metres, is still to be done: no cut to anything else. A picture of its own is worth this much at least (view). */ const REACH = 60, CLEAR = 4.4;
/** Ground that never dissolves. */ const soil = (R: ColliderRef | undefined): boolean => R?.kind === 'world' && (R.surface === 'dirt' || R.surface === 'sand' || R.surface === 'grass');
const kindOf = (id: string): string => id.split(/[-.]/)[0];
/** The scout tries headings all round at three heights (the last one looks down between walls and containers), and once from low down (under roofs), so many per frame. */
const TURNS = 16, TRIES = TURNS * 4, PER_FRAME = 4, LIFT = [0, 0.29, 0.68, -1] as const, LOW = 0.15;
interface Hot { x: number; y: number; z: number; w: number; t: number }
interface Rolling { pos: V3; s: number; path?: readonly { x: number; z: number }[] }
interface Piece { id: string; at: V3; t: number; /** Seconds since it landed, -1 = still falling. */ down: number; cols: RAPIER.Collider[]; /** Something that rolls on through the city: where it is now, how far along which way. */ roll: Rolling | null; /** Middle of its moving parts. */ mid: V3; /** How long the fall takes. */ T: number; /** It has had its picture. */ had: boolean }

/** SLOW held while the wreck flies or is close to its target: the camera goes in to this share of its distance. 1 = never. */ export const NEARER = 0.6;

export class Director {
  mode: 'off' | 'shot' | 'wreck' | 'orbit' | 'stand' = 'off'; /** Which way the picture looks, flat. */ yaw = 0;
  /** What the stick is read against: the picture, except that a held stick keeps its meaning when the picture jumps, and all of them while it shows something elsewhere. */ get hand(): number { return this.far ? this.kept : this.yaw + this.grip; } private grip = 0; private kept = 0; /** Where the thumb was when the picture jumped. */ private thumb = { x: 0, y: 0 };
  /** The picture has left the wreck, for something big that falls elsewhere. */ get away(): boolean { return !!this.far; }
  /** The last look at everything before the bill. */ all = false; /** The last blast has gone off: nothing left to aim at, only to look at. */ private ending = false;
  private p = v3(); private look = v3(); private pitch = 0.34; private fov = 52; private free = 1; private trauma = 0; private t = 0; private snap = true;
  private shot: Shot | null = null; private shotT = 0; private around = v3(); /** The middle of the site. */ private heart = v3(); private o = v3(); private c = v3(); private d = v3(); private v = v3();
  /** Something worth having in the picture: the next car that will hit. */ interest: V3 | null = null; /** What the plan is about. */ aim: V3 | null = null; /** Extra drama right after the first hit, 1 to 0. */ punch = 0;
  private hot: Hot[] = []; private pieces: Piece[] = []; private far: Piece | null = null; private parts = new Map<string, RAPIER.Collider[]>(); private dots = new Dots(); private keys = Array.from({ length: 8 }, () => ({ x: 0, y: 0, z: 0, w: 0 }));
  private rig = rig(); private want = rig(); private trial = rig(); private age = 0; private grown = 0; private back = 0; /** How far that step back goes. */ private step = BLAST; /** Seconds left of a quick turn. */ private rush = 0; /** Metres of free air over the wreck. */ private lid = 99; /** The same, but it comes down in half a second: the camera sinks, it does not fall. */ private sink = 99; private hid = 0; /** Seconds in which something has had half of the picture; below zero: it has just been looked for a better place. */ private screen = 0; private beat = 0; private farT = 0; /** Seconds since the last picture of its own ended: they do not follow each other. */ private rested = 9; private blind = 0; /** Seconds during which most of the fresh damage lay outside the picture. */ private away_ = 0; /** How much better the place is that the picture is turning to. */ private gain = 0; private cutAge = 9; private steering = false;
  /** Height of the lowest thin roof near the wreck (eaves), or far above everything, and how far its hole has opened. */ private shed = 1e9; private hole = 0; private floor = 0; private eye = v3();
  private goal = 0; private lift = 0; private i = 0; private base = 0; private top = -1e9; private topYaw = 0; private topLift = 0;
  /** Knows the things without colliders. */ readonly veil: Veil;
  constructor(private g: Game) {
    this.veil = new Veil(g);
    const hit = (k: number, at: V3) => { if (this.mode === 'off') return; const d = Math.hypot(at.x - this.p.x, at.z - this.p.z), f = clamp(1.25 - d / 70, 0, 1); this.trauma = Math.min(1, this.trauma + k * f); };
    g.events.on('explosion', (e) => hit(clamp(e.radius / 22, 0.25, 0.8), e.pos)); g.events.on('setPieceLanded', (e) => hit(1, e.pos)); g.events.on('wreck', (e) => hit(0.1 + 0.08 * e.force, e.pos)); g.events.on('impact', (e) => { const me = e.a.kind === 'player' || e.b?.kind === 'player'; if (e.speed > 6) hit((me ? 0.5 : 0.16) * clamp(e.speed / 26, 0, 1), e.point); });
  }
  off(): void { if (this.mode === 'off') return; this.mode = 'off'; this.shot = this.far = this.stand = this.star = null; this.trauma = 0; this.all = this.ending = this.tied = false; this.mirrors(0); this.glass(0, 0); this.pieces.length = this.hot.length = 0; if (this.g.playing) { this.g.camera.mode = 'chase'; this.g.camera.cut(); } }
  /** The mirror in the wet road costs a quarter of the draw calls: off from the first hit on (behind its flash) until somebody drives again. Before that off above 18 m, where it shows next to nothing, on again below 15 m. */
  private mirrors(up: number): void { if (this.mode !== 'shot' && this.mode !== 'off') up = 99; const G = this.g.gfx as unknown as { highUp?: boolean } | undefined; this.dull = up > (this.dull ? 15 : 18); if (G) G.highUp = this.dull; }
  private dull = false;
  private cut(): void { this.snap = true; this.cutAge = 0; this.g.camera.cut(); }
  /** One move of the guide. */
  play(s: Shot): void { this.mode = 'shot'; this.shot = s; this.shotT = 0; this.cut(); }
  /** The first hit: from here on the show, starting from where the driver was looking. */
  follow(heart: V3): void {
    Object.assign(this.heart, heart);
    const P = this.g.vehicles.player, f = Math.hypot(P.preVel.x, P.preVel.z) > 4 ? P.preVel : P.fwd; if (this.mode === 'wreck') return; this.yaw = this.goal = headingOf(f.x, f.z); this.pitch = 0.2; this.free = 1; this.fov = 60; this.extra = Math.max(0, P.def.half.z - 3) * 1.1; this.rig.d = NEAR + this.extra; this.rig.r = 0; this.rig.u = 1; this.lift = 0; this.i = 0;
    this.mode = 'wreck'; this.punch = 1; this.all = this.ending = false; this.far = this.duo = this.stand = this.star = null; this.hot.length = this.pieces.length = 0; this.heap = null; this.heapT = this.calm = 0; this.slow = this.close = false; this.zoom = 1; this.age = this.grown = this.back = this.blind = this.away_ = this.gain = this.grip = this.rush = this.hid = this.screen = 0; this.quest = null; this.tied = false; this.rested = 9; this.off_ = this.held = 0; this.lid = this.sink = 99; this.hole = 0; this.shed = 1e9; this.g.camera.cut(); this.cutAge = 0; this.snap = false;
  }
  /** The show is over: one wide look at all of it. */
  wide(centre: V3): void { if (this.mode !== 'wreck') return; const far = this.far; Object.assign(this.around, centre); this.all = true; this.far = null; this.back = 0; this.duo = this.quest = null; if (far) this.fresh(); else this.better(); }
  /** The last fall: from here on the picture belongs to this set piece. False when nobody knows a place for it. */
  watch(id: string, site: string): boolean {
    const S = this.mode === 'wreck' || this.mode === 'stand' ? standFor(id, site) : undefined, q = this.pieces.find((x) => x.id === id); if (!S || !q) return false; this.mode = 'stand'; this.stand = S; this.star = q; this.far = this.duo = this.quest = null; this.standT = this.end = 0; this.cut(); return true;
  }
  private stand: Stand | null = null; private star: Piece | null = null; private standT = 0;
  /** The set piece whose fall the picture shows, in a cut before the end or after the last blast; '' = none. */ get subject(): string { return this.mode === 'stand' ? this.star!.id : this.far && this.far.down < 0 ? this.far.id : ''; }
  /** ... and it is one that rolls on. */ get rolling(): boolean { return this.mode === 'stand' && !!this.star!.roll; }
  /** It stands still, follows the thing down and comes a little nearer all the time. */
  private stay(realDt: number, q: Piece): void {
    const S = this.stand!, k = q.down >= 0 ? 1 : ease(clamp(q.t / (q.roll ? ROLLED : q.T), 0, 1)), p = this.p; this.standT += realDt; this.end = Math.max(this.end, k); this.yaw = this.goal = S.yaw + (S.yaw1 - S.yaw) * this.end; this.pitch = S.pitch + (S.pitch1 - S.pitch) * this.end;
    const cp = Math.cos(this.pitch), fx = -Math.sin(this.yaw) * cp, fy = -Math.sin(this.pitch), fz = -Math.cos(this.yaw) * cp, on = 4 * (1 - Math.exp(-this.standT * 0.22)); p.x = S.from[0] + fx * on; p.y = S.from[1] + fy * on; p.z = S.from[2] + fz * on; this.look.x = p.x + fx * 10; this.look.y = p.y + fy * 10; this.look.z = p.z + fz * 10; this.floor = this.g.world.groundY(p.x, p.z); this.glass(0, FADE);
  }
  private end = 0; /** The lens of these pictures: as much from left to right on every screen. */ private get even(): number { return (Math.atan(Math.tan(0.419) * Math.max(1, 2.16 / this.aspect)) * 360) / Math.PI; } private get fixed(): boolean { return this.mode === 'stand' || (!!this.far && !!this.stand); }
  /** The bill is being added up: the same picture turns slowly round the mess. */
  orbit(centre: V3): void { if (this.mode === 'stand' && Math.hypot(centre.x - this.star!.at.x, centre.z - this.star!.at.z) < HOME) return; /* what fell lies beside the pile-up: one picture of both. Else back to the pile-up: nobody adds up a bill over an empty bridge */ const cold = this.mode !== 'wreck'; Object.assign(this.around, centre); this.mode = 'orbit'; this.all = true; this.far = null; if (cold) this.fresh(); }
  /** Something broke here and cost this many dollars, before the multiplier: the picture opens until it is in. */
  note(at: V3, dollars: number): void {
    if (this.mode !== 'wreck') return; const w = clamp(dollars / 60_000, 0, 4), H = this.hot; let old = 0; for (let i = 0; i < H.length; i++) { const h = H[i]; if (Math.hypot(h.x - at.x, h.z - at.z) < 5) { h.w = Math.min(4, h.w * Math.max(0, 1 - h.t / 3) + w); h.t = Math.min(h.t, 0.4); return; } if (h.t > H[old].t) old = i; }
    if (H.length >= 40) H.splice(old, 1); H.push({ x: at.x, y: at.y, z: at.z, w, t: 0 });
  }
  /** A set piece lets go: it stays in the picture until landed(), and a moment longer. */
  piece(id: string, at: V3): void {
    if ((this.mode !== 'wreck' && this.mode !== 'stand') || this.pieces.some((q) => q.id === id)) return; const F = this.g.physics; let cols = this.parts.get(id); if (!cols) { cols = []; F.world.forEachCollider((c) => { const r = F.ref(c.handle); if (r?.kind === 'setpiece' && r.id === id) cols!.push(c); }); this.parts.set(id, cols); }
    const q: Piece = { id, at: { ...at }, t: 0, down: -1, cols, roll: null, mid: { x: at.x, y: at.y + 20, z: at.z }, T: FALLS[kindOf(id)] ?? 3, had: false }, P = (this.g.setpieces as unknown as { find?(id: string): { state?: { pos?: V3; s?: number }; path?: Rolling['path'] } | undefined }).find?.(id); if (P?.state?.pos && P.state.s !== undefined) q.roll = { get pos() { return P.state!.pos!; }, get s() { return P.state!.s!; }, path: P.path }; this.pieces.push(q); if (this.mode === 'wreck' && !this.all && !this.far && !this.ending) this.swing(q);
  }
  landed(id: string, at: V3): void { const q = this.pieces.find((x) => x.id === id); if (!q) return; q.down = 0; Object.assign(q.at, at); if (this.mode === 'wreck' && !this.far && !this.all && !q.had && this.rested > REST && this.loose && !this.waits && !this.shows(q) && !this.pieces.some((w) => w.roll && w.down < 0 && !w.had)) this.leave(q); }
  /** Is there something for the player to do with this wreck, here and now? */
  private get waits(): boolean { const P = this.g.vehicles.player.pos, a = this.aim; return !this.ending && (!!this.g.modes.view.crash?.detonator.ready || (!!a && Math.hypot(a.x - P.x, a.z - P.z) < REACH)); }
  /** Nobody steers, and has not for a moment: only then the picture may leave the wreck. Whoever steers sees what they steer. */ private get loose(): boolean { return this.ending || this.off_ > HANDS; } private off_ = 0;
  /** A wheel that rolls through half the city is not waited for: it counts as down when it has been seen rolling for a while. */
  overdue(): { id: string; at: V3 } | null { for (const q of this.pieces) if (q.roll && q.down < 0 && q.t > (this.mode === 'stand' && this.star === q ? ROLLED : this.far === q ? ROLLS : 3)) return q; return null; }
  /** Which way it is about to roll. */
  private way(q: Piece): number { const P = q.roll!.path, i = Math.round(q.roll!.s); if (!P || P.length < 16) return 0; const a = P[Math.min(i, P.length - 13)], b = P[Math.min(i + 12, P.length - 1)]; return headingOf(b.x - a.x, b.z - a.z); }
  /** Is a set piece still coming down? */
  get falling(): boolean { return this.pieces.some((q) => q.down < 0); }
  /** The set piece that falls or rolls behind the wreck, in one picture with it. */ private duo: Piece | null = null;
  /** Turn round so that it falls behind the wreck, if there is a place that shows both. */
  private swing(q: Piece): void { const o = this.home(1); if (Math.hypot(q.at.x - o.x, q.at.z - o.z) > 72) return; this.quest = { q, duo: this.duo, now: 0 }; this.duo = q; this.i = 0; }
  /** A round of the scout for something special, spread over a few frames, because all of it costs some milliseconds. */ private quest: { q: Piece | null; duo: Piece | null; now: number } | null = null;
  private seek(o: V3): void {
    const Q = this.quest!; if (!this.tries(PER_FRAME * 4)) return; this.quest = null; const y = wrapPi(this.topYaw), l = this.topLift;
    if (Q.q) { // does it show both?
      const c = this.trial, M = this.g.vehicles.player.pos; fit(o, this.dots, y, this.tilt(this.rig.d, l), this.tan, this.aspect, this.least, this.most, c); const pit = this.tilt(c.d, l); this.sit(c, pit); const p = { ...place(o, y, pit, c, this.c) }, t = this.spot(Q.q);
      if (this.sees(p, M.x, M.y + 1, M.z) && inside(o, y, pit, c, this.tan, this.aspect, t.x, t.y, t.z) && this.sees(p, t.x, t.y, t.z)) { this.rush = 1.2; this.goal = y; this.lift = l; } else this.duo = Q.duo; return;
    }
    if (this.top < Q.now + 1.1) return; if (this.steering) this.grip = wrapPi(this.hand - y); this.goal = y; this.lift = l; this.yaw = y; this.duo = null; this.rush = 0; this.cut();
  }
  /** Where to look for a set piece: the place where it comes down, or the hub of a wheel. */
  private spot(q: Piece): V3 { return q.roll?.pos ?? { x: q.at.x, y: q.at.y + 3, z: q.at.z }; }
  /** Is it in the picture now, and nothing in front of it? */
  private shows(q: Piece): boolean { const t = this.spot(q); return inside(this.was, this.yaw, this.pitch, this.rig, this.tan, this.aspect, t.x, t.y, t.z) && this.sees(this.p, t.x, t.y, t.z) > 0; }
  /** Where the big wheel is about to roll through: the picture stands still and it crosses the middle. */ private stage = v3();
  /** Cut to a set piece, or (null) back to the wreck. */
  private leave(q: Piece | null): void { const was = this.hand, duo = this.duo; this.farT = 0; this.duo = null; this.rested = 0; if (q) { q.had = true; if (q.roll) { const h = this.way(q), S = this.stage, r = q.roll.pos; S.x = r.x - Math.sin(h) * 9; S.y = r.y - 7; S.z = r.z - Math.cos(h) * 9; } } if (this.far) this.yaw = this.goal = was; const back = { yaw: this.yaw, goal: this.goal, lift: this.lift, duo, rig: { ...this.rig } }; this.far = q; this.kept = was; this.stand = (q && standFor(q.id, this.g.modes.view.crash?.site?.id ?? '')) ?? null; if (this.stand) { this.standT = this.end = 0; this.quest = null; this.fov = this.even; this.cut(); return; }
    this.fresh(); if (q && this.top < CLEAR) { this.far = null; this.snap = false; Object.assign(this, back); return; } if (!q) this.grip = this.steering ? wrapPi(was - this.yaw) : 0; }
  /** Cut to the best place there is for what the picture belongs to now. */
  private fresh(): void { this.quest = null; this.i = this.rush = 0; this.rig.d = this.far || this.all ? 40 : CLOSE; this.gather(this.home(1)); this.round(); this.yaw = this.goal; this.cut(); }
  /** Step back quickly, to see everything fly. big = the player's own BOOM: that is seen, whatever the picture shows. */
  recoil(big = true): void { this.punch = 0; if (big) { this.back = 1.5; this.step = BLAST; if (this.far) this.leave(null); else this.better(); } else if (this.back <= 0) { this.back = 0.9; this.step = PUFF; } }
  /** The last blast: from here on the picture only opens. */
  finale(): void { this.ending = true; if (this.far && this.stand) { this.mode = 'stand'; this.star = this.far; this.far = null; } if (this.subject) this.punch = 0; else this.recoil(); }
  /** The picture opens wide now: if there is a clearly better place for that, cut to it behind the flash instead of flying into a wall. */
  private better(): void { if (this.mode !== 'wreck' || this.quest) return; const o = this.home(1); this.gather(o); const now = this.view(o, this.yaw, this.lift); if (now < 4.2) { this.quest = { q: null, duo: null, now }; this.i = 0; } }

  private q = v3();
  /** Share of the picture that something near stands in front of, 0..1: a few rays of L metres all over it; streets and squares do not count, roofs do. One ray to the middle does not see the edge of a house or a sign. near = what is closer than that has dissolved anyway (LENS), except for the land itself. */
  private cover(c: V3, yaw: number, pitch: number, L: number, near = 0): number {
    const q = this.q, sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch), t = this.tan; let n = 0; this.eye = c; for (let k = 0; k < 8; k++) {
      const a = ((k & 3) - 1.5) * 0.58 * t * this.aspect, b = (k < 4 ? -0.62 : 0.3) * t; q.x = -sy * cp + cy * a - sy * sp * b; q.y = -sp + cp * b; q.z = -cy * cp - sy * a - cy * sp * b; const l = Math.hypot(q.x, q.y, q.z); q.x /= l; q.y /= l; q.z /= l;
      const h = this.g.physics.ray(c, q, L, SOLID); if (h && (h.dist >= near || soil(h.ref)) && (Math.abs(h.normal.y) < 0.75 || h.point.y > this.g.world.groundY(h.point.x, h.point.z) + 2.4)) { n++; continue; } const v = this.veil.ray(c, q.x, q.y, q.z, L, this.through); if (v >= 0 && v >= near) n++;
    } return n / 8;
  }

  // ---------------------------------------------------------------- what is in the picture
  /** The thing the picture belongs to: the wreck, a set piece that falls elsewhere, or the middle of the mess at the end. */
  private home(alpha: number): V3 {
    const o = this.o, v = this.g.vehicles.player; if (this.far) { Object.assign(o, this.far.at); if (this.far.roll) Object.assign(o, this.stage); else o.y += 3; } else if (this.all) { Object.assign(o, this.around); o.y += 1; } else { o.x = lerp(v.prevPos.x, v.pos.x, alpha); o.y = lerp(v.prevPos.y, v.pos.y, alpha) + 1; o.z = lerp(v.prevPos.z, v.pos.z, alpha); } return o;
  }
  private put(o: V3, x: number, y: number, z: number, w: number, key = 0, reach = TOGETHER): void {
    const d = Math.hypot(x - o.x, z - o.z); if (d > reach) w *= clamp(1 - (d - reach) / 14, 0, 1); this.dots.add(o, x, y, z, w); if (!(key *= w)) return; let low = this.keys[0]; for (const k of this.keys) { if (k.w > 0 && Math.hypot(k.x - x, k.z - z) < 4) { k.w = Math.max(k.w, key); return; } if (k.w < low.w) low = k; } if (key > low.w) { low.x = x; low.y = y; low.z = z; low.w = key; }
  }
  private gather(o: V3): void {
    const me = this.g.vehicles.player, near = smooth(0.5, 2.6, this.age), M = me.pos, lean = this.far?.roll ? 0.12 : this.falling ? 0.45 : 1; /* while something big falls, everything else counts less, beside the big wheel next to nothing */ this.dots.clear(); for (const k of this.keys) k.w = 0;
    for (const q of this.pieces) { const w = q.down < 0 || this.far ? 1 : this.all ? 0.8 : clamp(1.9 - q.down / 1.1, 0, 1); if (!w || (this.far && q !== this.far)) continue; if (q.roll) { q.at.x = q.roll.pos.x; q.at.z = q.roll.pos.z; if (q === this.far) { const h = this.way(q); for (const s of [-19, 19]) this.put(o, q.at.x - Math.sin(h) * s, q.roll.pos.y, q.at.z - Math.cos(h) * s, 1, 1.5, APART); this.put(o, q.at.x, q.roll.pos.y - 19, q.at.z, 1, 1, APART); this.put(o, q.at.x, q.roll.pos.y + 8, q.at.z, 1, 1, APART); continue; } for (const s of [-13, 13]) this.put(o, q.at.x + s, q.roll.pos.y - 8, q.at.z + s, w, 1.5, APART); q.mid.y = q.roll.pos.y; } this.put(o, q.at.x, q.at.y + 2, q.at.z, w, 2, APART); if (q.down < 0 && !q.roll) { this.sum.x = this.sum.y = this.sum.z = this.sumN = 0; for (const c of q.cols) this.ends(o, c, q.at.y); if (this.sumN) { q.mid.x = this.sum.x / this.sumN; q.mid.y = this.sum.y / this.sumN; q.mid.z = this.sum.z / this.sumN; } } }
    for (const h of this.hot) this.put(o, h.x, h.y + 1, h.z, clamp(1.9 - h.t / 1.4, 0, 1) * clamp(h.w * 3, 0, 1) * (this.far?.roll ? lean : 1), (0.5 + h.w * 0.3) * (this.tight ? 0.55 : 1)); /* whoever steers looks for what still stands, not for what is broken already */
    let n = 0; for (const v of this.g.vehicles.list) if (v.wrecked && v !== me) { const d = Math.hypot(v.pos.x - o.x, v.pos.z - o.z); if (d < 40) n++; if (this.all) { this.put(o, v.pos.x, v.pos.y + 1, v.pos.z, clamp(2 - d / 26, 0, 1), d < 30 ? 0.6 : 0); } else this.put(o, v.pos.x, v.pos.y + 1, v.pos.z, 0.5 * near * lean * clamp(1.6 - d / 32, 0, 1)); } else if (v.kind === 'traffic' && !this.all) this.put(o, v.pos.x, v.pos.y + 1, v.pos.z, 0.45 * near * lean * clamp(1.7 - Math.min(Math.hypot(v.pos.x - o.x, v.pos.z - o.z) / 20, Math.hypot(v.pos.x - this.heart.x, v.pos.z - this.heart.z) / 24), 0, 1), Math.hypot(v.pos.x - o.x, v.pos.z - o.z) < 36 ? 1.1 : 0); this.grown = n;
    if (this.all) { if (Math.hypot(M.x - o.x, M.z - o.z) < 52) this.put(o, M.x, M.y + 1, M.z, 1, 1); return; } if (this.far) { if (!this.far.roll && Math.hypot(M.x - o.x, M.z - o.z) < 44) this.put(o, M.x, M.y + 1, M.z, 0.8, 0.8); return; }
    { const h = this.heap; if (h) { this.dots.add(o, h.x - 5, h.y + 1, h.z, 0.7 * near); this.dots.add(o, h.x + 5, h.y + 1, h.z, 0.7 * near); this.put(o, h.x, h.y + 1, h.z, 0.85 * near * lean, 1.3); } } /* the pile-up is the score: where it is thickest belongs in the picture */
    const i = this.interest, a = this.aim; if (i) this.put(o, i.x, i.y + 1, i.z, 0.75 * near, 0.9); if (a) this.put(o, a.x, a.y, a.z, 0.8 * near * lean, 1.8); this.put(o, M.x + me.vel.x * 0.45, M.y + 1, M.z + me.vel.z * 0.45, 0.8);
  }
  /** Where the pile-up is thickest right now, looked for a few times a second. */ private heap: V3 | null = null; private heapAt = v3(); private heapT = 0;
  /** The player holds SLOW: the picture comes nearer, turns less and stops shaking. */ slow = false; private calm = 0; /** ... and there is something to see up close: the wreck flies, or it is nearly at its target. */ close = false; private zoom = 1;
  private sum = v3(); private sumN = 0;
  /** Both ends of a falling beam, or the middle of anything else. Tall things count up to a third of a house: their feet matter more than their tops. */
  private ends(o: V3, c: RAPIER.Collider, floor: number): void {
    const b = c.parent(); if (!c.isEnabled() || (b && !b.isEnabled())) return; const p = c.translation(); if (b && !b.isFixed()) { this.sum.x += p.x; this.sum.y += p.y; this.sum.z += p.z; this.sumN++; } const h = (c.shape as { halfExtents?: V3 }).halfExtents, top = floor + 15; if (!h || Math.max(h.x, h.y, h.z) < 4) { this.put(o, p.x, Math.min(top, p.y), p.z, 1, 0, APART); return; }
    const q = this.q; q.x = q.y = q.z = 0; if (h.x > h.y && h.x > h.z) q.x = h.x; else if (h.y > h.z) q.y = h.y; else q.z = h.z; rotate(this.v, c.rotation(), q); for (const s of [-0.9, 0.9]) this.put(o, p.x + this.v.x * s, clamp(p.y + this.v.y * s, floor, top), p.z + this.v.z * s, 1, 0.8, APART);
  }
  private get tan(): number { return Math.tan((this.fov * this.squash * Math.PI) / 360); } private get aspect(): number { return (this.g.gfx.camera as PerspectiveCamera).aspect || 2; } private get squash(): number { return this.aspect > 1.9 ? 0.94 : 1; }
  /** The player steers and nothing else is going on: stay near. */ private get tight(): boolean { return !this.far && !this.all && !this.ending && this.back <= 0; }
  /** The step back for a bang: under a roof there is no room for a long one. */ private get room(): number { return this.lid < 14 ? Math.min(20, this.step) : this.step; }
  /** The shortest distance that is allowed now: it grows with the seconds and with the wrecks. */
  private get least(): number { return this.all ? 36 : this.far ? (this.far.roll ? 50 : 24) : this.ending ? 34 : this.back > 0 ? this.room - 4 : Math.min(this.near, NEAR + 5.5 * smooth(0.1, 1.6, this.age) + Math.min(2.5, this.grown * 0.2)) * (1 - SNUG * this.calm) + this.extra; }
  private get most(): number { return this.all ? WIDE : this.far ? (this.far.roll ? 72 : FALL) : this.ending ? FAR : (this.back > 0 ? this.room : this.near * (1 - SNUG * this.calm)) + this.extra; }
  /** The longest distance while the player steers. Right under a low roof it is shorter: from far back the lens would have to go through it. */ private get near(): number { return this.lid < 6 ? clamp(4 + this.lid * 2.3, CLOSEST + 0.5, CLOSE) : CLOSE; }
  /** Looking down a little more from farther away: past the wreck as far as the end of the street, but not over the whole city, which costs twenty draw calls and shows nothing to hit. Never from above the roof that the wreck lies under. */
  private tilt(d: number, lift: number): number { if (this.far?.roll) return lift < 0 ? -0.1 : lift * 0.5; /* a wheel stands against the sky, not against the sand */ const t = lift < 0 || this.under ? LOW : Math.min(1.25, 0.3 + 0.28 * Math.min(1, Math.max(0, d - 7) / 12) + (this.all ? 0.05 : 0) + lift * (this.tight ? 1 : 0.45)); if (this.all || this.far || this.ending) return t; const roof = this.lid > 30 ? 9 : Math.asin(clamp((this.lid - 2.2) / d, 0.12, 1)); return Math.min(t, roof, this.up(d)); }
  /** With a set piece behind the wreck: how far down the picture may look so that the falling thing is still below the bill. Below zero it looks up. */
  private up(d: number): number { const q = this.duo; if (!q) return 9; const o = this.o; return clamp(Math.atan(0.5 * this.tan) - Math.atan2(q.mid.y - o.y - 3, Math.hypot(q.mid.x - o.x, q.mid.z - o.z) + d), this.back > 0 ? 0.32 : -0.2, 9); }
  /** Metres of free air over the wreck: a canopy, a deck, the rails. */
  private roof(o: V3): number { const d = this.d; d.x = d.z = 0; d.y = 1; const h = this.g.physics.ray(o, d, 16, Layer.WORLD), v = this.veil.ray(o, 0, 1, 0, 16); this.beam = h && h.dist > 0.2 ? o.y + h.dist - 0.4 : 1e9; const l = Math.min(h && h.dist > 0.2 ? Math.max(2.6, h.dist) : 99, v > 2.4 ? v : 99); return l; /* cells close by belong to a wall it leans on, but a solid roof counts from any distance */ }

  /** Thin roofs that cars drive under (petrol stations): shed = the lowest one round the wreck or over the target of the plan. Who is below one now, will be within a second or is on the way to that target gets a camera that comes down to the eaves in time. */
  private eaves(o: V3): void {
    const V = this.veil, P = this.g.vehicles.player, v = P.vel, a = this.aim, G = this.g.physics.gravity; let y = 1e9, soon = 1e9; const look = (x: number, z: number): number => { const u = V.eaves(x, z); if (u < -1e8) return 1e9; if (u < y) y = u; return u; };
    this.floor = Math.min(o.y - 1, this.g.world.groundY(o.x, o.z)); for (let i = 0; i < 16; i++) { const k = i & 8 ? ROUND : ROUND * 0.5, t = (i & 7) * (Math.PI / 4); look(o.x + Math.cos(t) * k, o.z + Math.sin(t) * k); }
    for (let i = 0; i < 4; i++) { const t = this.far || this.all ? 0 : i * 0.35, u = look(o.x + v.x * t, o.z + v.z * t); if (Math.max(this.floor + 1, o.y + v.y * t - G * 0.5 * t * t) < u - 1) soon = Math.min(soon, u); }
    if (a && !this.far && !this.all) { const x = a.x - o.x, z = a.z - o.z, d = Math.hypot(x, z); if (d < ROUND * 2 && (d < ROUND || x * v.x + z * v.z > 0)) { const u = look(a.x, a.z); if (o.y < u + 2) soon = Math.min(soon, u); } }
    this.shed = y; if (soon < 1e8 && !this.far && !this.all) this.lid = Math.min(this.lid, Math.max(2.6, soon - o.y));
  }
  /** Is this point of a roof dissolved for somebody who looks from c (render/midnight.ts, uLid)? The roof itself 24 m round the wreck, and anything else that high in front of the ground round it. */
  private through = (x: number, y: number, z: number): boolean => { if (y < this.shed - 0.6 || this.shed > 1e8 || this.all) return false; const c = this.eye, o = this.was; if (y > c.y - 0.05) return false; if (y < this.shed + 4 && Math.hypot(x - o.x, z - o.z) * 0.62 < ROUND * 0.86) return true; const k = (this.floor - c.y) / (y - c.y); return Math.hypot(c.x + (x - c.x) * k - o.x, c.z + (z - c.z) * k - o.z) < ROUND * 0.86; };
  /** Tell the picture what to dissolve: the roof, r metres round the wreck, and what comes near the lens. */
  private glass(r: number, near: number): void { const o = this.was; U.uLid.value.set(o.x, this.shed - 0.35, o.z, r); U.uLens.value.set(this.floor, near); }

  // ---------------------------------------------------------------- where to stand
  private line(a: V3, x: number, y: number, z: number, short: number, layers: number): number { const d = this.d; d.x = x - a.x; d.y = y - a.y; d.z = z - a.z; const l = Math.hypot(d.x, d.y, d.z); if (l < short + 0.5) return 0; d.x /= l; d.y /= l; d.z /= l; const h = this.g.physics.ray(a, d, l - short, layers); return h ? l - h.dist : 0; }
  /** Can this place see that one? 1 = yes, 0.5 = past something that is only there for a while, 0 = no. near = what stands closer to the lens than that has dissolved (all but the land itself): for the picture as it is, not for places to go to. */
  private sees(c: V3, x: number, y: number, z: number, near = 0): number {
    const l = Math.hypot(x - c.x, y - c.y, z - c.z); let a = c; if (near && l > near + 4) { const d = this.d; d.x = (x - c.x) / l; d.y = (y - c.y) / l; d.z = (z - c.z) / l; const h = this.g.physics.ray(c, d, near, Layer.WORLD); if (h && soil(h.ref)) return 0; a = this.lens; a.x = c.x + d.x * near; a.y = c.y + d.y * near; a.z = c.z + d.z * near; }
    if (this.line(a, x, y, z, 2.2, Layer.WORLD)) return 0; const m = l - (a === c ? 0 : near); this.eye = c; if (l > 4 && this.veil.ray(a, (x - c.x) / l, (y - c.y) / l, (z - c.z) / l, m - 2.6, this.through) >= 0) return 0;
    if (!this.line(a, x, y, z, 2.6, Layer.SETPIECE)) return 1; const R = this.g.physics.ray(a, this.d, m, Layer.SETPIECE)?.ref; return R?.kind === 'setpiece' && R.id === this.far?.id ? 1 : 0.5; /* the thing that falls does not hide itself */
  } private lens = v3();
  /** Does another car or something else that is lying about stand between the lens and the wreck? */
  private behind(c: V3, M: V3): boolean { const d = this.d; d.x = M.x - c.x; d.y = M.y + 0.8 - c.y; d.z = M.z - c.z; const l = Math.hypot(d.x, d.y, d.z); if (l < 4) return false; d.x /= l; d.y /= l; d.z /= l; return !!this.g.physics.ray(c, d, l - 1.6, Layer.VEHICLE | Layer.PROP | Layer.DEBRIS, this.g.vehicles.player.body); }
  /** Where the wreck may be in the picture: while the player steers in the middle and a little below it, with what lies ahead above it; clear of thumbs and bill. */
  private sit(q: Rig, pitch: number, lid = this.lid): void { const F = this.tight ? FREE.steer : FREE.watch, S = this.g.settings.v; seat(q, this.tan, this.aspect, F.side, this.tight && this.duo ? -0.44 : F.low, F.high, S.leftHanded ? -FREE.shift : FREE.shift); if (lid < 30 && !this.ending) q.u = Math.min(q.u, Math.max(0.08 * this.tan * q.d, (lid - 1 - Math.sin(pitch) * q.d) / Math.cos(pitch))); /* and the lens stays below the eaves */ }
  /** For a place under the eaves the seat counts already when places are compared: a little higher up it would be on the roof. */ private low(q: Rig, lift: number): Rig { if (this.lid < 30 && !this.far && !this.all) this.sit(q, this.tilt(q.d, lift)); return q; }
  /** How good a place is. 5.5 = close, sees the wreck and everything that matters, hardly any turn. */
  private view(o: V3, yaw: number, lift: number): number {
    const d0 = this.rig.d, q = fit(o, this.dots, yaw, this.tilt(d0, lift), this.tan, this.aspect, this.least, this.most, this.trial), c = place(o, yaw, this.tilt(q.d, lift), this.low(q, lift), this.c), M = this.g.vehicles.player.pos, out = this.far || (this.all && Math.hypot(M.x - o.x, M.z - o.z) > 52);
    let s = 0, me = 1; if (!this.under && c.y < this.g.world.groundY(c.x, c.z) + 1.4 && c.y > this.g.world.groundY(c.x, c.z) - 6) s -= 2; if (this.veil.inside(c)) s -= 3; if (!out) { me = this.sees(c, M.x, M.y + 1, M.z); if (me === 0.5 && this.tight) me = 0.3; s += me ? 3.6 * me : this.all ? 0 : 1.8 * clamp((this.open(o, c, Math.hypot(c.x - o.x, c.y - o.y, c.z - o.z) || 1) - 1) / q.d, 0, 1); /* hidden: then at least where the camera can come closest to a free view */ if (me && q.d < 26 && this.behind(c, M)) s -= 1.4; if (me && this.tight && !this.soon(c, M)) s -= 1.6; } else s += 3.6;
    this.sight = me; if (this.far) s -= this.missing(c, this.far, yaw);
    let w = 0, k = 0; for (const e of this.keys) if (e.w > 0.05) { w += e.w; k += e.w * (me && inside(o, yaw, this.tilt(d0, lift), q, this.tan, this.aspect, e.x, e.y, e.z) ? this.sees(c, e.x, e.y + 0.6, e.z) : 0); } s += (this.tight ? 3.4 : 2.5) * (w ? k / w : 1); if (me) { const k = this.cover(c, yaw, this.tilt(q.d, lift), clamp(q.d * 0.86, 5, 44)); s -= k * 3.6 + Math.max(0, k - 0.35) * 5; /* a gate with the wreck in the gap is no picture either */ } for (const v of this.g.vehicles.list) if (Math.abs(v.pos.x - c.x) < 9 && Math.abs(v.pos.z - c.z) < 9 && Math.abs(v.pos.y - c.y) < 9) s -= 0.8;
    return s - q.d / 40 - Math.abs(wrapPi(yaw - this.yaw)) * (this.steering ? 0.5 : 0.24) - (lift < 0 ? 0.9 : lift * 1.1);
  }
  /** What a place lacks as the picture of something that falls: sight of the spot and of what lies left and right of it, the broad side of a wheel, and peace from the traffic that is about to pass the lens. */
  private missing(c: V3, q: Piece, yaw: number): number {
    const t = this.spot(q), x = t.x, y = t.y, z = t.z, w = q.roll ? 12 : 7, rx = Math.cos(yaw) * w, rz = -Math.sin(yaw) * w; let s = 3.2 - 1.6 * this.sees(c, x, y, z) - 0.8 * this.sees(c, x + rx, y, z + rz) - 0.8 * this.sees(c, x - rx, y, z - rz); if (q.roll) s += 6 * (1 - Math.min(1, Math.abs(Math.sin(yaw - this.way(q))) / 0.85));
    for (const v of this.g.vehicles.list) if (!v.wrecked && v.speed > 4) for (let i = 1; i < 5; i++) if (Math.hypot(v.pos.x + v.vel.x * i * 0.4 - c.x, v.pos.z + v.vel.z * i * 0.4 - c.z) < 9 && Math.abs(v.pos.y - c.y) < 7) { s += 0.7; break; } return s;
  }
  /** Half a second on, camera and wreck have both moved on: does this place still see it, or does it back into the house that the wreck flies at? */
  private soon(c: V3, M: V3): boolean { const v = this.g.vehicles.player.vel; if (Math.hypot(v.x, v.z) < 6) return true; const n = this.next; n.x = c.x + v.x * 0.5; n.y = c.y; n.z = c.z + v.z * 0.5; return !this.veil.inside(n) && this.sees(n, M.x + v.x * 0.5, M.y + 1, M.z + v.z * 0.5) > 0; } private next = v3();
  /** Try some more places; after a full round the picture heads for the best one, if it is clearly better than the one it has. */
  private sweep(now = false): void {
    if (!this.tries(now ? TRIES : this.blind > 0.03 ? PER_FRAME * 4 : PER_FRAME)) return; const was = this.view(this.o, this.goal, this.lift); if (now || this.top > was + (this.mode === 'orbit' ? 2 : this.steering ? 0.9 : 0.5)) { this.goal = wrapPi(this.topYaw); this.lift = this.topLift; this.gain = this.top - was; }
  }
  /** All places at once. hidden: when none that a held stick allows sees the wreck, all round. */
  private round(hidden = true): void {
    this.i = 0; this.sweep(true); if (!hidden || !this.leashed || this.clear === 1) return; const near = { goal: this.goal, lift: this.lift, top: this.top, gain: this.gain, clear: this.clear }; this.slip = true; this.i = 0; this.sweep(true); this.slip = false; if (this.clear <= near.clear) Object.assign(this, near);
  }
  private slip = false; /** Does the place that view() has just looked at see the wreck, and does the best one? 1 = yes, less = past something, 0 = no. */ private sight = 1; private clear = 1;
  /** The thumb is on the stick, and where the picture looked when it went down. */ private tied = false; private from = 0; private grasp = { x: 0, y: 0 };
  private get leashed(): boolean { return this.tied && !this.slip && !this.far && !this.all && this.mode === 'wreck'; }
  /** So many places more. True at the end of a round: then top, topYaw and topLift hold the best one. */
  private tries(n: number): boolean {
    while (n-- > 0) { if (this.i === 0) { this.top = -1e9; this.base = this.goal; } const yaw = this.base + ((this.i % TURNS) / TURNS) * Math.PI * 2, lift = LIFT[Math.floor(this.i / TURNS)], s = this.leashed && Math.max(Math.abs(wrapPi(yaw - this.from)), Math.abs(wrapPi(yaw - this.yaw))) > TURN ? (this.sight = 0) - 1e8 : this.view(this.o, yaw, lift); if (s > this.top) { this.top = s; this.topYaw = yaw; this.topLift = lift; this.clear = this.sight; } if (++this.i >= TRIES) { this.i = 0; return true; } } return false;
  }

  /** A held stick keeps its meaning only for as long as it is held: in the middle, on the other side or clearly elsewhere (more than sixty degrees) it is read fresh against the picture. */
  private read(stick: Readonly<{ steer: number; throttle: number; brake: number }>): void {
    const T = this.thumb, G = this.grasp, x = stick.steer, y = stick.brake > 0.1 ? -stick.brake : 0.3 * stick.throttle, l = Math.hypot(x, y); if (!x && stick.brake <= 0.1) this.tied = false; else if (!this.tied || x * G.x < -0.02 || x * G.x + y * G.y < 0.5 * l * Math.hypot(G.x, G.y)) { this.tied = true; G.x = x; G.y = y; this.from = this.yaw; this.goal = wrapPi(this.yaw + clamp(wrapPi(this.goal - this.yaw), -TURN, TURN)); }
    if (!this.grip) { T.x = x; T.y = y; return; } const a = Math.hypot(x, y), b = Math.hypot(T.x, T.y); if (x * T.x < -0.02 || (a > 0.1 && b > 0.1 && x * T.x + y * T.y < 0.5 * a * b)) this.grip = 0;
  }
  update(realDt: number, dt: number, alpha: number, steering: boolean, stick?: Readonly<{ steer: number; throttle: number; brake: number }>): void {
    const cam = this.g.gfx?.camera as PerspectiveCamera | undefined; if (this.mode === 'off' || !cam) return; this.g.camera.mode = 'free'; this.t += realDt; const snap = this.snap; this.snap = false; this.g.gfx.post.wreck = this.mode === 'wreck' ? 0.5 * this.calm : 0; /* SLOW: darker corners, the crash in the light */ if (stick) this.read(stick);
    const cdt = Math.min(0.05, lerp(dt, realDt, 0.5)); let fov = 50, roll = 0;
    if (this.mode === 'shot' && this.shot) {
      const s = this.shot; this.shotT = Math.min(1, this.shotT + realDt / s.seconds); const k = ease(clamp(this.shotT * 0.9 + 0.05, 0, 1)), L = s.lookTo ?? s.look, y = (a: At & { y: number }) => a.y;
      this.p.x = lerp(s.from.x, s.to.x, k); this.p.y = lerp(y(s.from), y(s.to), k); this.p.z = lerp(s.from.z, s.to.z, k); this.look.x = lerp(s.look.x, L.x, k); this.look.y = lerp(s.look.y, L.y, k); this.look.z = lerp(s.look.z, L.z, k); fov = 46; this.fov = fov; roll = Math.sin(this.shotT * 3) * 0.012;
    this.glass(0, 0); } else if (this.count(dt, realDt), this.mode === 'stand') { this.stay(realDt, this.star!); fov = this.even; } else { this.show(cdt, dt, realDt, alpha, steering, snap); fov = this.fixed ? this.even : this.mode === 'orbit' ? 48 : 52 + this.punch * 8; }
    this.fov = snap ? fov : damp(this.fov, fov, 4, realDt);
    // out of the ground
    const gy = this.g.world.groundY(this.p.x, this.p.z); if (!this.under && this.p.y < gy + 0.9 && this.p.y > gy - 5) this.p.y = gy + 0.9; { const w = (this.g.world as unknown as { horizon?: { waterAt?(x: number, z: number): number | null } }).horizon?.waterAt?.(this.p.x, this.p.z); if (w != null && this.p.y < w + DRY && this.p.y > w - 12) this.p.y = w + DRY; } /* ... and out of the water: from below there is nothing to see but blue */
    this.mirrors(this.mode === 'shot' ? 0 : this.p.y - gy); cam.position.set(this.p.x, this.p.y, this.p.z); cam.up.set(0, 1, 0); cam.lookAt(this.look.x, this.look.y, this.look.z);
    this.trauma = Math.max(0, this.trauma - realDt * 1.5); const q = this.trauma * this.trauma * this.g.settings.v.shake * (1 - 0.8 * this.calm), T = this.t * 22;
    if (q > 0.0005) { cam.position.x += noise(T, 1) * q * 0.35; cam.position.y += noise(T, 5) * q * 0.3; cam.position.z += noise(T, 9) * q * 0.35; cam.rotateX(noise(T, 13) * q * 0.03); cam.rotateY(noise(T, 17) * q * 0.03); roll += noise(T, 21) * q * 0.05; } if (roll) cam.rotateZ(roll);
    const f = this.fov * (cam.aspect > 1.9 && !this.fixed ? 0.94 : 1); if (Math.abs(cam.fov - f) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
  }
  /** How long everything that falls has been falling. */
  private count(dt: number, realDt: number): void { for (let i = this.pieces.length - 1; i >= 0; i--) { const q = this.pieces[i]; q.t += dt; if (q.down >= 0) q.down += realDt; else if (q.t > q.T + 2.5) q.down = 0; if (q === this.duo && (q.down > LINGER + 0.4 || this.all || this.ending)) this.duo = null; if (q.down > 2.2 && !this.all) this.pieces.splice(i, 1); } }
  private show(cdt: number, dt: number, realDt: number, alpha: number, steering: boolean, snap: boolean): void {
    if ((this.heapT -= realDt) <= 0) { this.heapT = 0.2; const H = this.g.vehicles.player.pos; this.heap = thick(this.g.vehicles.list, H, 42, this.heapAt); } this.calm = damp(this.calm, this.slow && this.tight ? 1 : 0, this.slow ? 5 : 3, realDt);
    this.steering = steering; this.off_ = steering ? 0 : this.off_ + realDt; this.age += realDt; this.cutAge += realDt; this.punch = Math.max(0, this.punch - realDt * 0.8); this.back = Math.max(0, this.back - realDt); this.rush = Math.max(0, this.rush - realDt); if (!steering) this.grip = 0;
    for (let i = this.hot.length - 1; i >= 0; i--) if ((this.hot[i].t += cdt) > 2.7) this.hot.splice(i, 1);
    const F = this.far; this.farT += realDt; if (!F) this.rested += realDt; if (F && ((!this.ending && (F.down > LINGER || this.farT > LEAD + LINGER + 0.5)) /* after the last blast there is nothing to go back to */ || (steering && !this.ending) /* the thumb is back: so is the wreck, at once */ || !this.pieces.includes(F))) { this.leave(null); snap = true; this.snap = false; }
    else if (!F && !this.all && this.rested > REST && this.loose && !this.waits) { const star = this.pieces.some((q) => q.roll && q.down < 0 && !q.had && q !== this.duo); /* the big wheel comes first */ for (const q of this.pieces) if (q.down < 0 && !q.had && (q.roll || !star) && (q.roll ? this.duo !== q && q.t > (this.ending ? LOOSE : DROPS) : q.T - q.t < LEAD * Math.max(0.35, this.g.time.scale) && !this.shows(q))) { this.leave(q); snap = this.snap; this.snap = false; break; } }
    if (this.far && this.stand) { this.stay(realDt, this.far); return; }
    // the picture may change hands (the wreck, the middle of it all): the camera itself does not jump
    const o = this.home(alpha), h = this.was; if (!snap && this.held !== this.kind) { const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), sp = Math.sin(this.pitch), cp = Math.cos(this.pitch), x = h.x - o.x, y = h.y - o.y, z = h.z - o.z, q = this.rig; q.r += x * cy - z * sy; q.u += -x * sy * sp + y * cp - z * cy * sp; q.d -= -x * sy * cp - y * sp - z * cy * cp; } this.held = this.kind; Object.assign(h, o);
    this.under = !this.far && !this.all && o.y - 1 < this.g.world.groundY(o.x, o.z) - 1; { const l = this.far || this.all ? 99 : this.roof(o); this.lid = l < this.lid ? l : Math.min(l, this.lid + 9 * realDt); } this.eaves(o); this.gather(o); if (this.quest) this.seek(o); else if (this.age > 0.35) this.sweep(); if (this.all) this.turn(o, realDt);
    // turn, gently; a hidden wreck is a reason to hurry, or to cut
    let e = wrapPi(this.goal - this.yaw), rate = (steering ? 0.5 : 0.8) + clamp(this.gain - 0.6, 0, 1.4) * (steering ? 0.3 : 0.5); if (this.blind > 0.08) rate = 1.9; if (this.punch > 0.55) rate = 0; if (this.blind <= 0.08) rate *= 1 - 0.6 * this.calm;
    if (snap) { this.yaw = this.goal; e = 0; } if (this.rush > 0) { const dy = clamp(e * 7, -3.4, 3.4) * realDt; this.yaw = wrapPi(this.yaw + dy); if (steering) this.grip -= dy; } else this.yaw = wrapPi(this.yaw + clamp(e * 1.8, -rate, rate) * cdt);
    const tan = this.tan, W = this.want, R = this.rig, pitch = this.tilt(R.d, this.lift); fit(o, this.dots, this.yaw, this.pitch, tan, this.aspect, this.least, this.most, W); if (this.all) W.d = Math.min(WIDE + 8, Math.max(W.d, R.d + 1.5)); // the last look only ever opens
    if (snap) { Object.assign(R, W); this.pitch = this.tilt(W.d, this.lift); this.free = 1; } else {
      this.pitch = damp(this.pitch, pitch, this.blind > 0.08 ? 6 : this.lid < 30 && pitch < this.pitch ? 4 : this.all || this.ending ? 3.5 : 2.2, cdt); const out = W.d > R.d, k = 1 - Math.exp(-(out ? (this.back > 0.3 ? 5 : this.all ? 1.7 : 2.3) : 1.7) * cdt), m = 1 - Math.exp(-2.6 * cdt); R.d += (W.d - R.d) * k; R.r += (W.r - R.r) * m; R.u += (W.u - R.u) * m;
    }
    if (!this.far && !this.all) { this.sink = snap || this.lid > 30 ? this.lid : Math.max(this.lid, Math.min(14, this.sink) - 11 * realDt); this.sit(R, this.pitch, this.sink); } place(o, this.yaw, this.pitch, R, this.p);
    { const T = this.far || this.all || this.ending ? 1e9 : this.beam; this.ceil = T > 1e8 ? 1e9 : snap ? T : Math.max(T, Math.min(this.ceil, this.p.y) - 14 * realDt); if (this.p.y > this.ceil) this.p.y = this.ceil; } /* a wreck that is thrown up under a solid deck does not push the lens through it */
    { this.zoom = snap ? 1 : damp(this.zoom, this.close && this.tight && !this.far && !this.all && !this.ending && this.blind < 0.05 ? NEARER : 1, this.close ? 4 : 2.2, realDt); const p = this.p, L = Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z) || 1, k = Math.min(1, Math.max(this.zoom, 8 / L)); /* along the line of sight, so what was seen is still seen, in the same place of the picture */ if (k < 0.999) { p.x = o.x + (p.x - o.x) * k; p.y = o.y + (p.y - o.y) * k; p.z = o.z + (p.z - o.z) * k; } }
    // something right in front of the lens, or a wall, a roof or a sign between it and the wreck: come forward past it at once, go back slowly
    const p = this.p, L = Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z) || 1, own = !this.far && !this.all && !this.ending, shut = own ? this.cover(p, this.yaw, this.pitch, 10, LENS * 0.65) >= 0.45 : this.veil.inside(p) || this.cover(p, this.yaw, this.pitch, 9) >= 0.45; this.hid = own && !this.sees(p, o.x, o.y, o.z, LENS * 0.65) ? this.hid + realDt : 0;
    let wall = 1, room = 99; if (shut || this.hid > 0.1 || this.free < 0.99) { const free = own ? this.open(o, p, L) : L - this.line(o, p.x, p.y, p.z, -0.8, Layer.WORLD); room = free - 1; if (free < L) wall = clamp((free - 1) / L, Math.min(1, (own ? CLOSEST : 6) / L), 1); else if (shut) wall = Math.min(1, Math.max(0.6, 8 / L)); }
    this.free = snap ? wall : damp(this.free, wall, wall < this.free ? 14 : 1.6, realDt); const k = own ? this.free : Math.min(this.free, wall); /* at the wreck in a tenth of a second and never in one jump: what is right at the lens has dissolved */ if (k < 1) { p.x = o.x + (p.x - o.x) * k; p.y = o.y + (p.y - o.y) * k; p.z = o.z + (p.z - o.z) * k; }
    const pit = own && k < 0.99 ? Math.max(this.pitch, Math.atan2(p.y - o.y + 0.8, Math.hypot(p.x - o.x, p.z - o.z)) - Math.atan(tan * 0.6)) : this.pitch; // squeezed against a wall: look down at the wreck, not over it
    const cp = Math.cos(pit); this.look.x = p.x - Math.sin(this.yaw) * cp * 10; this.look.y = p.y - Math.sin(pit) * 10; this.look.z = p.z - Math.cos(this.yaw) * cp * 10;
    { const want = this.shed < 1e8 && !this.all && p.y > this.shed ? ROUND : 0; this.hole = snap ? want : damp(this.hole, want, want ? 20 : 7, realDt); /* it opens in a tenth of a second: a white slab over half of the picture is no picture */ if (this.hole < 0.5) this.hole = 0; this.glass(this.hole, FADE); }
    // still nothing to see? Then somewhere else, at once, if there is such a place
    const over = own && this.lid < 14 && p.y > o.y + this.lid - 0.6 && !this.sees(p, o.x, o.y, o.z, LENS * 0.65); /* the wreck has slid under a deck, the camera hangs above it (a thin roof is seen through) */ const lost = over ? 3 : this.age < 0.6 ? 0 : Math.min(k * L, room) < Math.min(this.tight ? 7 : 11, L * 0.7) ? (this.all ? 1 : 2) : this.far || this.all ? 0 : 1 - this.sees(p, o.x, o.y, o.z, LENS * 0.65); /* past planks and beams that lie about: half as urgent */ if (lost && !this.blind) this.i = 0; this.blind = lost ? this.blind + realDt * lost : Math.max(0, this.blind - realDt * 2);
    // the wreck shows in a gap, but a sign, a gate or a house has half of the picture: swing to a clearly better place, or cut when that is far round
    if ((this.beat = (this.beat + 1) & 3) === 0) this.screen = own && this.tight && this.cover(p, this.yaw, pit, clamp(L * k * 0.86, 5, 44), LENS * 0.65) >= 0.5 ? this.screen + realDt * 4 : Math.min(0, this.screen + realDt * 4);
    if (this.screen > 0.26 && this.cutAge > 1.6 && this.rush <= 0) { this.screen = -1; const goal = this.goal, lift = this.lift, now = this.view(o, this.yaw, lift); this.round(false); const turn = Math.abs(wrapPi(this.goal - this.yaw)); if (this.top < now + 0.8 || turn < 0.15) { this.goal = goal; this.lift = lift; } else if (turn < 1.3) this.rush = 0.7; else { if (steering) this.grip = wrapPi(this.hand - this.goal); this.yaw = this.goal; this.cut(); return; } }
    // dear things break behind the camera: turn round with a cut, not with a long swing
    let miss = 0, have = 0; for (const x of this.hot) if (x.t < 1.8) { if (inside(o, this.yaw, this.pitch, R, tan, this.aspect, x.x, x.y + 1, x.z)) have += x.w; else miss += x.w; } this.away_ = !this.far && !this.all && miss > have * 1.4 + (steering ? 3 : 1.5) ? this.away_ + realDt : 0;
    if (this.away_ > 0.3 && this.cutAge > 2.4) { this.away_ = 0; const goal = this.goal, lift = this.lift, now = this.view(o, this.yaw, lift); this.round(false); if (this.top < now + 1 || Math.abs(wrapPi(this.goal - this.yaw)) < 0.6) { this.goal = goal; this.lift = lift; } else { if (steering) this.grip = wrapPi(this.hand - this.goal); this.yaw = this.goal; this.cut(); return; } }
    if (this.blind > 0.3 && this.cutAge > (over ? 0.5 : lost > 1 ? 0.9 : 1.6)) { this.blind = 0; const goal = this.goal, lift = this.lift; this.round(); if (this.top < this.view(o, this.yaw, lift) + 0.3 && lost < 2) { this.goal = goal; this.lift = lift; } else if (over || Math.abs(wrapPi(this.goal - this.yaw)) > 0.4 || k < 0.7) { if (steering) this.grip = wrapPi(this.hand - this.goal); this.yaw = this.goal; this.cut(); } }
  }
  /** Metres from the wreck towards the camera until the first thing that hides it. */
  private open(o: V3, p: V3, L: number): number { const d = this.d; d.x = (p.x - o.x) / L; d.y = (p.y - o.y) / L; d.z = (p.z - o.z) / L; const h = this.g.physics.ray(o, d, L + 0.8, Layer.WORLD); let v = -1; if (this.veil.ready) { const q = this.q; q.x = o.x + d.x * 2; q.y = o.y + d.y * 2; q.z = o.z + d.z * 2; this.eye = p; v = this.veil.ray(q, d.x, d.y, d.z, L - 1.4, this.through); if (v >= 0) v += 2; } return Math.min(h ? h.dist : 1e9, v >= 0 ? v : 1e9); }
  /** The slow turn at the end, away from walls: it goes the other way when the next few metres are not free, and stops between two of them. */
  private turn(o: V3, realDt: number): void {
    if ((this.probe -= realDt) <= 0) { this.probe = 0.25; const free = (s: number): boolean => { const y = this.yaw + s * 0.3, c = place(o, y, this.pitch, this.rig, this.c); return !this.veil.inside(c) && !this.line(o, c.x, c.y, c.z, -1.5, Layer.WORLD) && this.cover(c, y, this.pitch, 10) < 0.3; }; if (!this.spin || !free(this.spin)) { const other = this.spin ? -this.spin : 1; this.spin = free(other) ? other : this.spin ? 0 : free(-other) ? -other : 0; } }
    this.goal = wrapPi(this.goal + this.spin * realDt * 0.1);
  }
  /** Metres farther back for a bus or a tanker. */ private extra = 0; private probe = 0; private spin = 1; /** The wreck is below a pier or a deck: stay down there with it. */ private under = false;
  /** Height of the solid deck over the wreck, less a hand's breadth, and the height the lens may have because of it: that comes down smoothly. */ private beam = 1e9; private ceil = 1e9;
  private was = v3(); private held = 0; private get kind(): number { return this.far ? 2 : this.all ? 1 : 0; }
}
