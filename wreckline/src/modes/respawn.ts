/**
 * RESPAWN: what happens around a player wreck, and getting back on the road within a breath. The mode decides WHERE you come back
 * (on the course, in a quiet corner of the Bowl, on the nearest road); in Pile-Up the wreck is the point, so nothing happens there.
 */
import type { Game } from '../core/contracts';
import type { GameSystem } from '../core/types';
import type { Modes } from './modes';

export class Respawn implements GameSystem {
  readonly id = 'respawn';
  /** The player is being shown his own wreck. */ wrecked = false;
  private real = 0; private settled = 0; private stuck = 0; private flipped = 0; private pinned = 0; private ax = 0; private az = 0;
  constructor(private g: Game) {
    // vehicles says who was wrecked; "the player is out" is announced here, once per wreck
    g.events.on('wreck', (e) => { if (e.victim.kind !== 'player' || this.wrecked) return; this.wrecked = true; this.real = this.settled = 0; if (g.playing) g.camera.mode = 'wreck'; g.events.emit('playerWrecked', { by: e.by }); });
    g.events.on('playerReset', () => { this.wrecked = false; this.stuck = this.flipped = this.pinned = 0; if (g.playing && g.camera.mode === 'wreck') g.camera.mode = 'chase'; });
  }
  private get m(): Modes { return this.g.modes as Modes; }
  reset(): void { this.wrecked = false; this.real = this.settled = this.stuck = this.flipped = this.pinned = 0; }
  update(_dt: number, realDt: number): void { if (this.wrecked && !this.g.paused) this.real += realDt; }

  fixedUpdate(dt: number): void {
    const g = this.g, v = g.vehicles.player, m = this.m; if (!v) return; const phase = m.view.phase;
    if (!g.playing) { if (this.wrecked && this.real > 2.5 && g.ui.screen === 'results' && m.wreckShow !== Infinity) this.back(); return; }
    if (phase === 'intro' || phase === 'countdown') return; const show = m.wreckShow;
    if (show === Infinity) { if (v.pos.y < -25) this.back(); return; } // Pile-Up looks after itself
    const I = g.input;
    if (this.wrecked) {
      this.settled = v.speed < 1.5 ? this.settled + dt : 0;
      if ((this.real > 0.25 && (I.pressed('reset') || I.pressed('confirm'))) || (this.real > 0.7 && I.pressed('bank')) || this.real > show || (this.settled > 0.7 && this.real > 1.2)) this.back(); return;
    }
    if (I.pressed('reset') || v.pos.y < -25) { this.back(); return; } if (phase !== 'play') return;
    // on its roof, wedged, or pushing against something that will not move
    this.flipped = v.up.y < 0.25 && v.speed < 9 ? this.flipped + dt : 0; const trying = v.input.throttle > 0.3 || v.input.brake > 0.3; this.stuck = trying && v.speed < 1.4 ? this.stuck + dt : 0; if (this.flipped > 1 || this.stuck > 1.6) { this.back(); return; }
    // wriggling on the spot is being stuck too: no more than a car length won in three seconds of trying
    if (Math.hypot(v.pos.x - this.ax, v.pos.z - this.az) > 6 || !trying) { this.ax = v.pos.x; this.az = v.pos.z; this.pinned = 0; } else if ((this.pinned += dt) > 3) { this.pinned = 0; this.back(); }
  }
  /** Back on the road, rolling, in one step. The vehicles module announces it with 'playerReset'. */
  back(): void {
    const g = this.g, v = g.vehicles.player, s = this.m.spot, boost = Math.max(v.boost, 0.3 * v.boostMax); this.wrecked = false;
    g.vehicles.place(v, s.pos, s.heading, s.speed, true); v.boost = Math.min(v.boostMax, boost); if (g.playing && this.m.view.phase === 'play') { g.camera.mode = 'chase'; } g.camera.cut(); g.gfx.post.fade = 0.55;
  }
}
export const createRespawn = (g: Game): Respawn => new Respawn(g);
