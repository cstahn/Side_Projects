/**
 * RESPAWN: what happens around a player wreck, and getting back on the road within a breath. The mode decides WHERE you come back
 * (on the course, in a quiet corner of the Bowl, on the nearest road); in Pile-Up the wreck is the point, so nothing happens there.
 */
import type { Game } from '../core/contracts';
import type { GameSystem, Vehicle } from '../core/types';
import { ghost } from '../powerups/kit';
import type { Car } from '../vehicle/sim';
import type { Modes, Spot } from './modes';

/** RESET is for a car that stands, lies on its side or roof, is a wreck, has not got anywhere for two seconds (trapped, even when it rocks), or has lost the race route. The button on the screen is grey for all others (ui/hud/hud.ts). One rule for the metal: only a wreck is replaced, everything else keeps its dents. */
let trapped = false; /** Seconds; in the arena, where somebody is always near, one less. */ const SAFE = 3;
export const canReset = (v: Vehicle, lost = false): boolean => v.wrecked || v.speed < 5 || (trapped && v.kind === 'player' && v.speed < 9) || (v.up.y < 0.5 && v.speed < 9) /* on its side or roof, not tumbling through the air */ || lost;

export class Respawn implements GameSystem {
  readonly id = 'respawn';
  /** The player is being shown his own wreck. */ wrecked = false;
  private real = 0; private settled = 0; private stuck = 0; private flipped = 0; private pinned = 0; private backing = false; private ax = 0; private az = 0; /** Where it was when it last got anywhere, and how long ago that is. */ private bx = 0; private bz = 0; private rock = 0;
  /** For a moment after coming back other cars pass through: nobody is wrecked again by the pack they were put into. */ private thin: Vehicle | null = null; private thinT = 0; /** And for a little longer nobody can write the car off, whoever hits it. Its lamps blink as long as that lasts. */ private safe: Car | null = null; private safeT = 0;
  constructor(private g: Game) {
    // vehicles says who was wrecked; "the player is out" is announced here, once per wreck
    g.events.on('wreck', (e) => { if (e.victim.kind !== 'player' || this.wrecked) return; this.wrecked = true; this.real = this.settled = 0; if (g.playing) g.camera.mode = 'wreck'; g.events.emit('playerWrecked', { by: e.by }); });
    g.events.on('playerReset', () => { this.wrecked = false; this.stuck = this.flipped = this.pinned = this.rock = 0; trapped = false; if (g.playing && g.camera.mode === 'wreck') g.camera.mode = 'chase'; const m = this.m.view; if (g.playing && m.phase === 'play' && m.mode !== 'pileup' && !g.settings.v.autoDrive && !g.input.override) { g.input.spent(); g.input.drive.boost = g.vehicles.player.input.boost = false; } /* by hand a turbo ends where it was lit: lifted off its roof or out of a hole the car rolls on, and what is held is gas */ });
  }
  private get m(): Modes { return this.g.modes as Modes; }
  /** Seconds nobody can wreck a car that has just been put back. */ private guard(v: Car, s: number): void { this.unguard(); this.safe = v; this.safeT = s; v.safe = true; }
  private unguard(): void { const v = this.safe; if (!v) return; this.safe = null; v.safe = false; if (v.rig.indicator === 2 && !v.wrecked) v.rig.indicator = 0; }
  private solid(): void { if (!this.thin) return; ghost(this.g, this.thin, false); this.thin = null; }
  reset(): void { this.solid(); this.unguard(); this.wrecked = false; this.real = this.settled = this.stuck = this.flipped = this.pinned = this.rock = 0; trapped = false; }
  update(_dt: number, realDt: number): void { if (this.wrecked && !this.g.paused) this.real += realDt; }

  fixedUpdate(dt: number): void {
    const g = this.g, v = g.vehicles.player, m = this.m; if (!v) return; const phase = m.view.phase; if (this.safe) { if ((this.safeT -= dt) <= 0 || v !== this.safe || v.wrecked) this.unguard(); else v.rig.indicator = 2; } if (this.thin && ((this.thinT -= dt) <= 0 || v !== this.thin || v.wrecked) && (this.thinT < -2 || v !== this.thin || v.wrecked || !g.vehicles.list.some((o) => o !== v && Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z) < 4.6 + Math.max(0, v.def.half.z - 2.75) && Math.abs(o.pos.y - v.pos.y) < 3))) this.solid();
    if (!g.playing) { if (this.wrecked && this.real > 2.5 && g.ui.screen === 'results' && m.wreckShow !== Infinity) this.back(); return; }
    if (phase === 'intro' || phase === 'countdown') return; const show = m.wreckShow;
    if (show === Infinity) { if (v.pos.y < -25) this.back(); return; } // Pile-Up looks after itself
    const I = g.input; if (v.wrecked || Math.hypot(v.pos.x - this.bx, v.pos.z - this.bz) > 5) { this.bx = v.pos.x; this.bz = v.pos.z; this.rock = 0; } else this.rock += dt; trapped = this.rock > 2;
    if (this.wrecked) {
      this.settled = v.speed < 1.5 ? this.settled + dt : 0;
      if ((this.real > 0.25 && (I.pressed('reset') || I.pressed('confirm'))) || (this.real > 0.7 && I.pressed('bank')) || this.real > show || (this.settled > 0.7 && this.real > 1.2)) this.back(); return;
    }
    if (I.pressed('reset')) { const still = canReset(v, m.view.lost), n = still && m.view.mode === 'race' ? 0 /* back to the race in one piece: the chain simply goes on, multiplier and all */ : (g.score as unknown as { fumble?: (still: boolean) => number }).fumble?.(still) ?? 0; this.back(false); if (still && m.view.mode === 'roam') g.ui.callout('BACK ON THE ROAD', n > 0 ? `${n.toLocaleString('en-US')} points banked. The dents stay` : 'Same car, same dents', 'cool'); return; } if (v.pos.y < -25 || (v as { fallen?: boolean }).fallen /* through the ground: vehicles.ts */) { this.back(); return; } if (phase !== 'play') return;
    // on its roof, wedged, or pushing against something that will not move
    this.flipped = (v.up.y < 0.25 && v.speed < 9) || (v.up.y < (m.view.mode === 'arena' && (v as Car).hand ? 0.35 : 0.7) && v.grounded < 3 && v.speed < 5) ? this.flipped + dt : 0; /* on its roof, or leaning against a rock with wheels in the air. The bank of the Bowl is as steep as that: who stands on it with his nose up is not stuck */ const back = v.input.brake > 0.3, trying = back || v.input.throttle > 0.3; if (back !== this.backing) { this.backing = back; this.stuck = 0; } /* trying the other way gets its own time */ this.stuck = trying && v.speed < 1.4 ? this.stuck + dt : 0; const hand = !!(v as Car).hand; /* by hand a car on its wheels is never moved after a moment: gas against a wall may slide and stop, the button is lit, and the driver decides */ if (this.flipped > 1.4 || (this.stuck > 2.4 && !hand)) { this.free(); return; }
    // wriggling on the spot is being stuck too: no more than a car length won in six seconds of trying
    if (Math.hypot(v.pos.x - this.ax, v.pos.z - this.az) > 6 || !trying) { this.ax = v.pos.x; this.az = v.pos.z; this.pinned = 0; } else if ((this.pinned += dt) > (hand ? 8 : 6)) { this.pinned = 0; this.free(); }
  }
  /** Lifted out by hand, said out loud, and nothing mended. */
  private free(): void { const s = this.m.spot; this.back(false, (this.g.vehicles.player as Car).hand ? { ...s, speed: Math.min(s.speed, 4) } /* hardly rolling: nobody asked for it, so nobody is sent off */ : s); this.g.ui.callout(this.m.view.mode === 'arena' ? 'BACK ON THE FLOOR' : 'BACK ON THE ROAD', 'You were stuck', 'cool'); }
  /** Back on the road, rolling, in one step. A RESET by hand mends nothing. The vehicles module announces it with 'playerReset'. */
  back(repair = true, s = this.m.spot): void {
    const g = this.g, v = g.vehicles.player, boost = Math.max(v.boost, 0.3 * v.boostMax); this.wrecked = false;
    g.vehicles.place(v, s.pos, s.heading, s.speed, repair); v.boost = Math.min(v.boostMax, boost); if (g.playing && this.m.view.phase === 'play') { g.camera.mode = 'chase'; } g.camera.cut(); g.gfx.post.fade = 0.55;
    if (g.playing && (this.m.view.mode === 'race' || this.m.view.mode === 'roam')) { this.sweep(v, s); this.solid(); this.thin = v; this.thinT = 1.4; ghost(g, v, true); this.guard(v as Car, SAFE); } else if (g.playing && this.m.view.mode === 'arena') this.guard(v as Car, SAFE - 1);
  }
  /** The wrecks on the next hundred metres of that road are gone, the one the player hit first of all: coming back at speed in front of the same burning bus is no second try. So is every lorry that comes the other way within 150 m. The cut hides it. (Recovery trucks: Pursuit.hush.) */
  private sweep(v: Vehicle, s: Spot): void {
    const g = this.g, L = g.vehicles.list, fx = -Math.sin(s.heading), fz = -Math.cos(s.heading); for (let i = L.length - 1; i >= 0; i--) { const q = L[i]; if (q.kind === 'traffic' && q.heavy && !q.wrecked && q !== v) { const x = q.pos.x - s.pos.x, z = q.pos.z - s.pos.z, on = x * fx + z * fz; if (on > 0 && on < 150 && Math.abs(x * fz - z * fx) < 13 && q.vel.x * fx + q.vel.z * fz < -2 && Math.abs(q.pos.y - s.pos.y) < 6 + on * 0.1) { g.vehicles.despawn(q); continue; } } if (q.kind !== 'traffic' || !(q.wrecked || (q.loose && q.speed < 16) /* knocked across the road and still in one piece: just as much in the way, and so is one that still slides and will lie there in a second */)) continue; const x = q.pos.x - s.pos.x, z = q.pos.z - s.pos.z, on = x * fx + z * fz, side = Math.abs(x * fz - z * fx); if (on > -8 && on < 110 && side < 7 + on * 0.08 && q !== v && Math.abs(q.pos.y - s.pos.y) < 6 + on * 0.1) g.vehicles.despawn(q); }
  }
}
export const createRespawn = (g: Game): Respawn => new Respawn(g);
