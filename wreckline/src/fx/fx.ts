/**
 * EFFECTS: everything that flies, glows, shakes or slows down.
 *
 *   const fx = createFx(g)            register it after sky and vehicles, before gfx.render
 *   dt = realDt * fx.warp.scale       game.ts multiplies game time by this; fx.update() keeps it moving on real time
 *   fx.burst('sparks', pos, {...})    one-off effects for anybody
 *
 * Draw calls: sprites 1 (+1 in the wet-road mirror), chips 1, road marks 1, rain 1, light trails 1 (+1) = 7 at most.
 */
import type { Game, IFxSystem } from '../core/contracts';
import { PLAYER, type FxKind, type PropMaterial, type V3, type Vehicle } from '../core/types';
import { Layer } from '../core/contracts';
import { clamp, clamp01, smooth } from '../core/math';
import { Events } from '../core/events';
import { WIND } from '../render/sky';
import { U } from '../render/midnight';
import { Bursts, type BurstOpts } from './bursts';
import { Chips, C } from './chips';
import { Decals } from './decals';
import { Drama } from './drama';
import { Emitters } from './emitters';
import { Rain } from './rain';
import { T, Sprites } from './sprites';
import { TimeWarp } from './timewarp';
import { Trails } from './trails';
import { detail, flashBudget, rich, seaAt, sizeOf } from './shared';
import { loadBooks } from './atlas';

const MATERIAL: Record<PropMaterial, FxKind> = { wood: 'splinters', metal: 'metal', glass: 'glass', plastic: 'chunks' /* only for bursts by name, see smash below */, concrete: 'chunks', fabric: 'papers', plant: 'leaves', water: 'water', cardboard: 'papers' };
const MAT_COL: Partial<Record<PropMaterial, number>> = { fabric: 0xd6c9ae, cardboard: 0xb8905e };
export const LIMITS = { sprites: 1400, chips: 420, rain: 1500, skids: 700, marks: 84, /** of the marks: burnt places, which stay two minutes */ burns: 24, /** What blasts may shake a car that is being driven, together */ jolt: .6 };
/** What a blast does to the camera, by size, and how it burns on: seconds, how large. */
const FEEL = { S: [.25, 0, .5], M: [.55, 6, .75], L: [.9, 10, 1.25], XL: [1.3, 14, 1.7] } as const;

export class Fx implements IFxSystem {
  readonly id = 'fx';
  /** Slow motion. game.ts only reads `fx.warp.scale`; update() below moves it along. */
  readonly warp: TimeWarp; readonly drama: Drama;
  readonly sprites: Sprites; readonly chips: Chips; readonly decals: Decals; readonly rain: Rain; readonly trails: Trails; readonly bursts: Bursts; readonly emitters: Emitters;
  private flash = 0; private flashT = 0; private hit = 0; private lightRest = 0; /** A heavy landing: second thump, and the street lamps dip. */ private after = 0; private afterK = 0; private dip = 0; private lastBoom = { t: -9, x: 0, y: 0, z: 0 }; private roofAt = 0; private openTo = 1; private probe: V3 = { x: 0, y: 0, z: 0 }; private wake = { p: { x: 0, y: -99, z: 0 } as V3, v: { x: 0, y: 0, z: 0 } as V3 }; private up: V3 = { x: 0, y: 1, z: 0 };

  constructor(private g: Game) {
    const ground = (x: number, z: number): number => g.world.groundY(x, z); this.warp = new TimeWarp(g.settings);
    this.sprites = new Sprites(LIMITS.sprites, ground); this.chips = new Chips(LIMITS.chips, ground); this.decals = new Decals(LIMITS.skids, LIMITS.marks, ground, LIMITS.burns); this.rain = new Rain(LIMITS.rain, this.sprites.car); this.trails = new Trails();
    this.bursts = new Bursts(g, this.sprites, this.chips, this.decals, () => g.sky.w.wet); this.emitters = new Emitters(g, this.sprites, this.decals, this.bursts, this.trails); this.bursts.torch = (p, d, v, k, s) => this.emitters.jet(p, d, v, k, s);
    g.gfx.scene.add(this.sprites.mesh, this.chips.mesh, this.decals.mesh, this.rain.mesh, this.trails.mesh); g.gfx.reflect(this.sprites.mesh); g.gfx.reflect(this.trails.mesh); this.drama = new Drama(g, this, this.warp); this.listen(); const R = g.gfx.renderer; this.ready = R ? loadBooks(R, (g.gfx as { level?: string }).level === 'low') : Promise.resolve();
  }
  /** Done when the flip-books of smoke, fire and water are on the graphics chip. The game may wait for it behind its loading bar. */ readonly ready: Promise<void>;
  /** Particles alive right now (rain is free-standing and not counted). */
  get live(): number { return this.sprites.live + this.chips.live; }

  /** The replay: writes down what others ask for, and sets the same events off again for the effects alone (src/replay). */ tape: { burst(kind: string, p: V3, o?: BurstOpts): void } | null = null; readonly echo = new Events();
  // ---------------------------------------------------------------- what others call
  burst(kind: FxKind, pos: V3, opts?: BurstOpts): void { this.tape?.burst(kind, pos, opts); if (this.far(pos) > 220 || (kind === 'explosion' && this.again(pos))) return; this.bursts.burst(kind, pos, opts); }
  /** The same blast is often reported twice (physics event and a direct burst): show it once. */
  private again(p: V3): boolean { const l = this.lastBoom, t = this.g.time.real; if (t - l.t < .2 && Math.hypot(p.x - l.x, p.y - l.y, p.z - l.z) < 5) return true; l.t = t; l.x = p.x; l.y = p.y; l.z = p.z; return false; }
  shake(amount: number, at?: V3): void { const k = this.g.settings.v.shake; if (k <= 0) return; const f = at ? smooth(75, 6, this.far(at)) : 1; if (amount * f > .01) this.g.camera.addShake(amount * f * k); }
  /** What blasts have shaken lately; it dies away as fast as the camera's own (render/camera.ts). */ private jolt = 0;
  /** The shake of a blast. Whoever still drives must be able to: all blasts together never shake more than LIMITS.jolt then, however many go off. */
  private boom(amount: number, at: V3): void { const k = this.g.settings.v.shake, p = this.g.vehicles.player, drives = this.g.playing !== false && !!p && !p.wrecked && this.g.modes?.view?.mode !== 'pileup'; let a = amount * smooth(75, 6, this.far(at)); if (drives) a = Math.min(a, LIMITS.jolt - this.jolt); if (k <= 0 || a < .01) return; this.jolt += a; this.g.camera.addShake(a * k); }
  /** The 45 metres one is about to drive into: kept clear of smoke and fire (sprites.ts). Only for the eye behind the wheel: a camera beside the car (replay, a set piece) sees the whole blast. */
  private road(dt: number): void {
    const p = this.g.vehicles.player, L = this.sprites.lane.value, K = this.sprites.laneK.value, on = p && !p.wrecked && this.g.playing !== false ? smooth(4, 12, p.speed) : 0; K.y = 0; if (!p || !on) { K.x = this.sprites.hurry.value = 0; return; } const v = Math.hypot(p.vel.x, p.vel.z) || 1, c = this.g.gfx.camera.position, cx = p.pos.x - c.x, cz = p.pos.z - c.z, cd = Math.hypot(cx, cz); K.y = on * (cd < 2.5 ? 1 : smooth(.5, .8, (cx * p.vel.x + cz * p.vel.z) / (v * cd)) * smooth(26, 18, cd)); const turn = clamp(-(p.ang?.y ?? 0) / (2 * Math.max(v, 8)), -.012, .012);
    const H = this.sprites.hurry; H.value += ((this.needs(p) ? 1 : 0) - H.value) * Math.min(1, dt * 9); L.set(p.pos.x, p.pos.z, p.vel.x / v, p.vel.z / v); K.x += (turn - K.x) * Math.min(1, dt * 6); K.z = p.pos.y; K.w = clamp(p.vel.y / v, -.3, .3);
  }
  /** Does the driver have to see through what burns ahead? A corner of the way nearer than 100 m, or somebody coming towards them. */
  private needs(p: Vehicle): boolean {
    const t = this.g.modes?.view?.turn; if (t && t.dist < 100) return true; const u = Math.hypot(p.vel.x, p.vel.z) || 1, x = p.vel.x / u, z = p.vel.z / u;
    for (const v of this.g.vehicles.list) { if (v === p || v.wrecked) continue; const a = v.pos.x - p.pos.x, b = v.pos.z - p.pos.z, on = a * x + b * z; if (on > 0 && on < 130 && Math.abs(b * x - a * z) < 7 && v.vel.x * x + v.vel.z * z < -3) return true; } return false;
  }
  slowmo(scale: number, seconds: number, ease?: number): void { this.warp.request(scale, seconds, ease); }
  rush(scale: number, seconds: number): void { this.warp.rush(scale, seconds); }
  /** 2 to 3 frames of contrast pop with radial streaks, then a short zoom blur. */
  impactFrame(strength: number, asked?: boolean): void { const s = this.g.settings.v, free = !this.g.vehicles.player?.wrecked && this.g.playing, k = clamp01(strength) * (free ? .4 : 1); /* whoever still has the wheel must see the road */ this.hit = Math.max(this.hit, k * (s.motionBlur ? 1 : .25) * (s.flashes ? 1 : .6)); if (s.flashes && k > .3 && (asked ?? flashBudget.ask(this.g.time.real)) /* a blast that began white has asked already */) { this.flash = k; this.flashT = .055; } }

  /** 0..1.1: smoke between the lens and the player's own car steps back, from any distance. Crash Mode asks for it while the wreck can be steered. */ clear = 0; /** 1..2: how wide the clear view round the car is (sprites.ts, uCarS). */ private view = 1;
  // ---------------------------------------------------------------- the frame
  update(dt: number, realDt: number, alpha: number): void {
    const g = this.g, cam = g.gfx.camera, P = g.gfx.post, w = g.sky.w; cam.updateMatrixWorld(); this.lightRest -= realDt; if (!g.paused) { this.warp.update(realDt); this.drama.update(realDt); }
    const pl = g.vehicles.player; if (pl) { this.wake.p = pl.pos; this.wake.v = pl.vel; const c = this.sprites.car.value; c.set(pl.pos.x, pl.pos.y + .6, pl.pos.z, Math.max(this.clear, smooth(26, 14, this.far(pl.pos)))); const h = pl.def.half, l = Math.hypot(pl.fwd.x, pl.fwd.z) || 1; this.sprites.carF.value.set(pl.fwd.x / l, 0, pl.fwd.z / l, h.z * 1.05); this.sprites.carS.value.set(h.x * 1.08, h.y * 1.25, this.view); }
    { const C = g.modes?.view?.crash, show = C?.phase === 'crash' && this.clear <= 0 || C?.phase === 'bill' || C?.phase === 'done'; this.view += (1 + (this.clear > 1 ? 1 : 0) - this.view) * Math.min(1, realDt * 5); if (this.view < 1.02 && this.clear <= 1) this.view = 1; this.sprites.airy = clamp01(this.sprites.airy + (show ? realDt * 1.6 : -realDt * 4)); }
    this.road(dt); this.jolt = Math.max(0, this.jolt - dt * 1.5); this.sprites.sim(dt, WIND.x * .45, WIND.z * .45, pl ? this.wake : undefined, realDt); if (dt > 0) this.chips.sim(dt, WIND.x * .6, WIND.z * .6, g.time.now);
    if (this.after > 0 && (this.after -= realDt) <= 0) g.camera.addShake(this.afterK * g.settings.v.shake);
    if (this.dip > 0) { this.dip = Math.max(0, this.dip - realDt); U.uLampK.value *= 1 - .45 * smooth(0, .5, this.dip) * (.6 + .4 * Math.sin(this.dip * 47)); } // sky.ts sets it fresh every frame
    this.bursts.update(dt, realDt); this.trails.tick(dt); this.emitters.update(dt, alpha); this.trails.flush(cam);
    // are we under a bridge? then it does not rain on the lens
    if (w.rain > .02) {
      if ((this.roofAt -= realDt) <= 0) { this.roofAt = .12; const e = cam.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1, roof = (d: number): boolean => { this.probe.x = cam.position.x - e[8] / l * d; this.probe.y = cam.position.y; this.probe.z = cam.position.z - e[10] / l * d; const h = g.physics?.ray?.(this.probe, this.up, 40, Layer.WORLD); return !!h && h.dist > .5; }; this.openTo = roof(0) ? (roof(14) ? 0 : .3) : 1; }
      this.rain.open += (this.openTo - this.rain.open) * Math.min(1, realDt * 7); if (this.rain.open < .01) this.rain.open = 0;
    }
    U.uRain.value = w.rain * this.rain.open; // the rings on the road stop at the tunnel mouth too
    const el = g.gfx.renderer?.domElement, H = el?.height || 800; this.rain.update(dt, cam, w.rain, WIND.x, WIND.z, H, detail(g)); this.sprites.ration = true; this.sprites.watch = g.modes?.view?.mode === 'pileup'; { const G = g.gfx as { level?: string; pipe?: { scene?: { samples: number; depthTexture: import('three').DepthTexture | null } } }, S = G.pipe?.scene; this.sprites.behind(cam, S && S.samples > 0 ? S.depthTexture : null, G.level === 'high' || G.level === 'ultra'); } /* only a smoothed picture keeps its depth in a second place, which may be read while this one is drawn */ this.sprites.flush(cam, H); this.chips.flush(); this.decals.flush();
    if (this.flashT > 0) { P.flash = this.flash; this.flashT -= realDt; } else P.flash = P.flash > .02 ? P.flash * Math.exp(-realDt * 45) : 0; this.hit = Math.max(0, this.hit - realDt * 3.2); P.hit = this.hit * this.hit;
  }
  reset(): void { this.sprites.clear(); this.chips.clear(); this.decals.clear(); this.bursts.clear(); this.emitters.clear(); this.trails.clear(); this.emitters.rescan(); this.warp.cancel(); this.warp.total = 0; this.drama.reset(); this.flash = this.flashT = this.hit = this.after = this.dip = this.jolt = 0; const P = this.g.gfx.post; P.flash = P.hit = 0; }

  private far(p: V3): number { const c = this.g.gfx.camera.position; return Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z); }
  /** Lights are few: do not spend one on every spark. */
  private lit(p: V3, up: number, col: number, k: number, r: number, s: number): void { if (this.lightRest > 0 && k < 3) return; this.lightRest = .05; this.bursts.light(p, up, col, k, r, s); }

  // ---------------------------------------------------------------- events
  private listen(): void {
    const g = this.g, e = { on: ((k, f) => { this.echo.on(k, f); return g.events.on(k, f); }) as Events['on'] }, b = this.bursts, N: V3 = { x: 0, y: 0, z: 0 }, V: V3 = { x: 0, y: 0, z: 0 }, wet = (): number => g.sky.w.wet;
    e.on('impact', (i) => {
      if (this.far(i.point) > 150) return; const mine = i.a.id === PLAYER || i.b?.id === PLAYER, f = clamp(i.force, 0, 3), k = clamp01(i.speed / 32), p = i.point, bv = i.b ? i.b.vel : null;
      V.x = (i.a.vel.x + (bv ? bv.x : 0)) * (bv ? .4 : .55); V.y = 1; V.z = (i.a.vel.z + (bv ? bv.z : 0)) * (bv ? .4 : .55); N.x = i.normal.x * .45; N.y = .55; N.z = i.normal.z * .45;
      if (i.speed < 2.5) return; b.sparks(p, N, V, 5 + f * 26 + k * 16, 6 + 9 * k + f * 2, .8, .45 + f * .22, 1); this.sprites.add(T.FLASH, p.x, p.y, p.z, V.x * .5, 0, V.z * .5, .08, .20 + f * .28, .35 + f * .45, 7, 4.6, 2.4, 1, 0, 0, 1); this.lit(p, .5, 0xffb05a, 1.8 + f * 2.4, 6 + f * 4, .16 + f * .04);
      if (f > .7) { b.chips(C.METAL, p, N, V, 3 + f * 6, 5 + f * 2, .8, .04, .14, 2.4, [i.a.paint, i.b ? i.b.paint : i.a.paint, 0x8a8a8e]); b.chips(C.PLASTIC, p, N, V, 2 + f * 5, 4 + f * 2, .9, .03, .10, 2.6, [0x141416, 0x1c1c1e, 0x26262a]); if (f > 1.2) b.chips(C.CARBON, p, N, V, f * 2, 4 + f * 2, .9, .05, .15, 2.6, [0x101012]); b.smoke(p, 1 + f * 2, .9 + f * .3, 1.0, .42, .40, .38, .26, V, 1.3 + f * .5, .9); }
      if (f > 1.5) { b.glassy(p, V, 10 + f * 9, 1 + f * .25); b.ring(p, 3 + f * 1.8, .28, 0, 1, .4); if (wet() > .45) b.spray(p, 12 + f * 8, 5 + f * 1.5); }
      if (mine) { this.shake(.12 + f * .34 + k * .2); if (f > 1.9) this.impactFrame(.35 + f * .2); } else this.shake(f * .22, p);
    });
    e.on('scrape', (s) => { const d = this.far(s.point); if (d > 90 || s.speed < 3) return; const k = clamp01(s.speed / 40), l = Math.max(s.v.speed, 1); N.x = -s.v.vel.x / l * .5; N.y = .38; N.z = -s.v.vel.z / l * .5; V.x = s.v.vel.x * .62; V.y = 0; V.z = s.v.vel.z * .62; b.sparks(s.point, N, V, 2 + 7 * k, 5 + 7 * k, .5, .55, 1); this.lit(s.point, .3, 0xffa24a, 1.2 + 1.3 * k, 5.5, .12); if (s.v.id === PLAYER) this.shake(.03 + .05 * k); });
    e.on('smash', (s) => {
      if (this.far(s.pos) > 150) return; const f = clamp(s.force, .15, 3), o: BurstOpts = { vel: { x: s.vel.x * .5, y: Math.min(3, Math.abs(s.vel.y)), z: s.vel.z * .5 }, power: (s.big ? 1.2 : .45) + f * .45, color: MAT_COL[s.material], size: s.big ? 1.35 : 1 }; if (s.material === 'plastic') b.plastic(s.type, s.pos, this.up, o.vel!, o.power!, o.size!); else if (s.material === 'fabric') { const T = (g.props?.defs?.[s.type] as { tints?: readonly number[] } | undefined)?.tints ?? []; b.cloth(s.pos, o.vel!, o.power!, o.size!, T.length ? T[Math.abs(Math.round(s.pos.x * 7.3 + s.pos.z * 13.7)) % T.length] : o.color!); /* the same choice props.ts makes: rags in the colour of the thing that stood there */ } else b.burst(MATERIAL[s.material], s.pos, o); if (s.material === 'metal' || s.big) b.smoke(s.pos, s.big ? 4 : 1.5, s.big ? 1.7 : .9, 1.3, .46, .43, .39, .24, o.vel!, 1.6, .9);
      const x = g.props?.defs?.[s.type]?.effect; if (x === 'hydrant') { this.emitters.start('geyser', s.pos, 8); b.spray(s.pos, 30, 7); } else if (x === 'explode') { /* props sets it off itself: see the explosion event */ } else if (x === 'sparks') { this.emitters.start('arc', { x: s.pos.x, y: s.pos.y + 1.2, z: s.pos.z }, 1.9); b.sparks(s.pos, this.up, o.vel!, 16, 7, .8, .7, 1, 0xbfe0ff); this.lit(s.pos, 1, 0xa8d4ff, 3.2, 10, .16); } else if (x) b.burst(x, s.pos, { vel: o.vel, power: o.power });
      if (s.instigator === PLAYER) this.shake((s.big ? .22 : .06) + f * .06, s.pos);
    });
    e.on('wreck', (w) => { if (this.far(w.pos) > 170) return; const sea = seaAt(g, w.pos); if (sea !== null) { const q: V3 = { x: w.pos.x, y: sea + .2, z: w.pos.z }; V.x = w.victim.vel.x * .3; V.y = 9; V.z = w.victim.vel.z * .3; b.burst('splash', q, { power: 2, count: 60, vel: V }); V.y = 2; b.smoke(q, 7, 1.5, 2.4, .84, .87, .89, .42, V, 2.2, 2); if (w.victim.id === PLAYER) this.shake(.4); return; } /* in the water nothing burns */ const p = w.pos, vel = w.victim.vel, f = clamp(w.force, .5, 3), at: V3 = { x: p.x, y: p.y + .6, z: p.z }; V.x = vel.x * .5; V.y = 2; V.z = vel.z * .5; b.sparks(at, this.up, V, 34 + 22 * f, 11 + 3 * f, .9, 1.0, 1.15); b.glassy(at, V, 20 + 12 * f, 1.3); b.chips(C.METAL, at, this.up, V, 9 + 6 * f, 8, .9, .05, .19, 2.8, [w.victim.paint, w.victim.paint2, 0x7a7a7e]); b.chips(C.PLASTIC, at, this.up, V, 7 + 5 * f, 7, .9, .04, .16, 3, [0x141416, 0x1c1c1e, 0x2a2a2e]); b.chips(C.CARBON, at, this.up, V, 3 + 2 * f, 7, .9, .06, .2, 3, [0x101012]); const you = w.victim.id === PLAYER; b.burst('fire', at, { vel: V, power: you ? .5 : .9 + f * .5, size: w.victim.heavy ? 1.8 : you ? .8 : 1.1 }); b.smoke(at, you ? 3 : 6, 1.7, 2.6, .11, .105, .10, .60, V, 2.4, 2.2); b.ring(at, 5 + 2 * f, .36, 0, 1, .6); this.lit(at, .8, 0xff9a48, 5 + 1.5 * f, 16, .42); this.sprites.add(T.FLASH, at.x, at.y, at.z, 0, 0, 0, .11, 1.1 + f * .4, 1.9 + f * .7, 9, 6, 3.4, 1, 0, 0, 1); if (w.victim.id === PLAYER || w.by === PLAYER) this.shake(.55 + .15 * f); else this.shake(.4, p); });
    e.on('glass', (q) => { if (this.far(q.pos) < 110) b.glassy(q.pos, q.vel, 8 + 26 * clamp(q.amount, 0, 2), 1); });
    e.on('explosion', (x) => {
      const d = this.far(x.pos); if (d > 420 || x.look === 'none' || this.again(x.pos)) return; const size = x.size ?? sizeOf(x.radius), F = FEEL[size]; this.boom(F[0], x.pos);
      if (x.look === 'firework') { b.firework(x.pos, x.radius); return; } if (x.look === 'arc') { b.zap(x.pos, x.radius); this.emitters.start('arc', { x: x.pos.x, y: Math.max(x.pos.y, g.world.groundY(x.pos.x, x.pos.z) + .8), z: x.pos.z }, 1.6); return; }
      let paint: number | undefined; if (x.kind === 'car' || x.kind === 'crash') { let m = 5; for (const v of g.vehicles.list) { const l = Math.hypot(v.pos.x - x.pos.x, v.pos.y - x.pos.y, v.pos.z - x.pos.z); if (l < m) { m = l; paint = v.paint; } } }
      const white = b.explosion(x.pos, x.radius, clamp(x.power > 4 ? 1.2 : .7 + x.power * .15, .6, 1.4), { size, kind: x.kind, chain: x.chain, paint }); if (d < x.radius * 3 && size !== 'S') this.impactFrame(size === 'M' ? .5 : .7, white);
      if (F[1] && seaAt(g, x.pos) === null && x.pos.y - g.world.groundY(x.pos.x, x.pos.z) < x.radius) { const p = { x: x.pos.x, y: g.world.groundY(x.pos.x, x.pos.z), z: x.pos.z }; this.emitters.start('burn', p, F[1], F[2]); if (size === 'XL') this.emitters.start('column', p, rich(g) ? 20 : 14, x.radius / 18); }
    });
    e.on('houseDown', (h) => { if (this.far(h.pos) > 300) return; const k = { S: .6, M: 1, L: 1.35, XL: 1.35 }[h.size], w = { S: 3.5, M: 6, L: 9, XL: 11 }[h.size]; b.house(h.pos, w, k); this.boom(.35 * k, h.pos); this.after = .95; this.afterK = .6 * k * smooth(160, 20, this.far(h.pos)) * (g.vehicles.player?.wrecked ? 1 : .7); });
    e.on('partGone', (p) => { if (this.far(p.pos) > 100) return; V.x = p.vel.x * .6; V.y = 1; V.z = p.vel.z * .6; b.sparks(p.pos, this.up, V, 14, 7, .7, .6); b.chips(C.METAL, p.pos, this.up, V, 4, 4, .8, .04, .11, 2.2, [p.v.paint, 0x6a6a6e]); });
    e.on('land', (l) => { const v = l.v; if (this.far(v.pos) > 110) return; const k = clamp01(l.impact / 14) * (l.airTime > .35 ? 1 : .5); if (k < .08) return; const p: V3 = { x: v.pos.x, y: v.pos.y + .15, z: v.pos.z }; V.x = v.vel.x * .6; V.y = 0; V.z = v.vel.z * .6; if (wet() > .4) b.spray(p, 16 + 34 * k, 4 + 5 * k, undefined, V); else b.smoke(p, 4 + 6 * k, 1.3, 1.3, .48, .45, .41, .32, V, 3 + 2 * k, .5); if (k > .3) { b.sparks(p, this.up, V, 34 * k, 8, .8, .7); this.lit(p, .3, 0xffa24a, 3 * k, 8, .16); } if (k > .55) b.ring(p, 4 + 3 * k, .3, 0, 1, .5); if (v.id === PLAYER) this.shake(.1 + .45 * k); });
    e.on('boostStart', (q) => { const v = q.v; if (this.far(v.pos) > 90) return; const p: V3 = { x: v.pos.x - v.fwd.x * v.def.half.z, y: v.pos.y + .4, z: v.pos.z - v.fwd.z * v.def.half.z }; b.burst('boostflame', p, { dir: { x: -v.fwd.x, y: .1, z: -v.fwd.z }, vel: v.vel, power: 1 }); if (v.id === PLAYER) this.shake(.10); });
    e.on('setPieceLanded', (s) => {
      if (this.far(s.pos) > 420) return; const q = Math.sqrt(clamp(s.power, .5, 3)), p = s.pos, y = g.world.groundY(p.x, p.z); b.landing(p, q);
      for (const [x, z, t] of [[5, 2, 2.6], [-4, 5, 1.7], [1, -6, 3.2]]) this.emitters.start('arc', { x: p.x + x * q, y: Math.max(y, p.y - 1) + .8, z: p.z + z * q }, t); // torn cables
      this.shake(1.15 * q, p); this.after = .30; this.afterK = .55 * q * smooth(260, 30, this.far(p)); this.dip = Math.max(this.dip, .8 * smooth(220, 50, this.far(p))); g.camera.kick({ x: 0, y: -.35 * q * smooth(130, 20, this.far(p)), z: 0 });
    });
    e.on('setPieceFired', (s) => { if (this.far(s.pos) < 260) { b.burst('shockwave', s.pos, { color: 0xffe2c0, power: 1.3 }); } });
    e.on('thunder', (t) => { if (t.dist < 700) this.shake(.22 * smooth(700, 150, t.dist)); });
    e.on('chainBank', (c) => { const v = g.vehicles.player; if (v && c.pot > 0 && !c.auto) { const p: V3 = { x: v.pos.x, y: v.pos.y + .5, z: v.pos.z }; b.ring(p, 5, .45, 0xa6dc92, .35, 0); this.lit(p, .6, 0xa6dc92, 1, 6, .25); } });
  }
}
const V0: V3 = { x: 0, y: 0, z: 0 };
export const createFx = (g: Game): Fx => new Fx(g);
